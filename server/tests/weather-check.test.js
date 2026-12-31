import assert from "node:assert/strict";
import test from "node:test";
import { getAlertsCacheVersions } from "../src/alerts-cache.js";
import { fetchIpawsAlerts, parseCapXmlAlerts } from "../src/feeds/ipaws.js";
import { matchNifcWildfires } from "../src/feeds/nifc.js";
import { fetchTsunamiAlerts, parseTsunamiAtomXml } from "../src/feeds/tsunami.js";
import { fetchUsgsEarthquakes } from "../src/feeds/usgs.js";
import { fetchWpcOutlooks } from "../src/feeds/wpc.js";
import worker, { computeAlertsSig, computeFeedStatusSig, computeStormsSig, WeatherCheck } from "../src/index.js";
import { KvStorageAdapter } from "../src/storage/kv.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";
import { STUCK_CHECK_MS, startWeatherCheck, WeatherCheckObject } from "../src/weather-check.js";

/** Minimal stand-in for a Durable Object namespace holding one instance. */
function bind(instance) {
  const calls = [];
  return {
    calls,
    idFromName: (name) => name,
    get: (id, options) => ({
      fetch: (url, init) => {
        calls.push({ id, options, body: init.body });
        return instance.fetch(new Request(url, init));
      }
    })
  };
}

function makeObject(runCheck, ctx = {}) {
  const object = new WeatherCheckObject(ctx, {});
  object.runCheck = runCheck;
  return object;
}

const never = () => assert.fail("the check must not run in the Worker");

test("weather check: runs in the Worker when no Durable Object is bound", async () => {
  let runs = 0;
  const res = await startWeatherCheck({}, {}, async () => {
    runs++;
  });
  assert.equal(runs, 1);
  assert.equal(res.ranIn, "worker");
});

test("weather check: runs once, in the object, and passes on a manual refresh", async () => {
  const events = [];
  const ns = bind(
    makeObject(async (event) => {
      events.push(event);
      return { feedStatus: { nws: "ok" } };
    })
  );
  const res = await startWeatherCheck({ forcePoll: true }, { WEATHER_CHECK: ns }, never);
  assert.deepEqual(events, [{ forcePoll: true }]);
  assert.deepEqual(res, { status: "done", result: { feedStatus: { nws: "ok" } }, ranIn: "object" });
  await startWeatherCheck({ cron: "*/5 * * * *" }, { WEATHER_CHECK: ns }, never);
  assert.deepEqual(events[1], { forcePoll: false });
});

test("weather check: a second check is refused while one is running, then allowed", async () => {
  let release;
  let runs = 0;
  const object = makeObject(() => {
    runs++;
    return new Promise((resolve) => {
      release = resolve;
    });
  });
  const env = { WEATHER_CHECK: bind(object) };
  const first = startWeatherCheck({}, env, never);
  while (!release) await new Promise((resolve) => setImmediate(resolve));
  assert.equal((await startWeatherCheck({}, env, never)).status, "busy");
  assert.equal(runs, 1);
  release();
  assert.equal((await first).status, "done");
  const third = startWeatherCheck({}, env, never);
  while (runs < 2) await new Promise((resolve) => setImmediate(resolve));
  release();
  assert.equal((await third).status, "done");
});

test("weather check: falls back to the Worker when the object throws, returns an error or doesn't answer", async () => {
  const broken = {
    throws: async () => {
      throw new Error("Exceeded CPU limit");
    },
    "returns an error": async () => new Response("nope", { status: 500 }),
    "doesn't answer": () => new Promise(() => {})
  };
  for (const [name, fetch] of Object.entries(broken)) {
    let runs = 0;
    const res = await startWeatherCheck(
      {},
      { WEATHER_CHECK: bind({ fetch }) },
      async () => {
        runs++;
      },
      { timeoutMs: 20 }
    );
    assert.equal(runs, 1, name);
    assert.equal(res.ranIn, "worker", name);
  }
});

test("weather check: a stuck object restarts itself and its fresh copy does the check", async () => {
  let runs = 0;
  const object = makeObject(
    async () => {
      runs++;
    },
    {
      abort: () => {
        object.startedAt = 0;
      }
    }
  );
  object.startedAt = Date.now() - STUCK_CHECK_MS - 1;
  const res = await startWeatherCheck({}, { WEATHER_CHECK: bind(object) }, never);
  assert.equal(runs, 1);
  assert.equal(res.ranIn, "object");
});

test("weather check: one failure is retried in the object, and a slow check isn't started twice", async () => {
  let calls = 0;
  const flaky = makeObject(async () => {
    if (++calls === 1) throw new Error("reset");
  });
  assert.equal((await startWeatherCheck({}, { WEATHER_CHECK: bind(flaky) }, never)).ranIn, "object");
  assert.equal(calls, 2);

  let starts = 0;
  const slow = makeObject(() => {
    starts++;
    return new Promise(() => {});
  });
  const res = await startWeatherCheck({}, { WEATHER_CHECK: bind(slow) }, never, { timeoutMs: 20 });
  assert.equal(res.status, "busy");
  assert.equal(starts, 1);
});

test("weather check: the object saves again after the website changed the same record", async () => {
  const data = new Map();
  const kv = new KvStorageAdapter({
    get: async (k) => data.get(k) ?? null,
    put: async (k, v) => void data.set(k, v)
  });
  const object = makeObject(() => kv.put("WEATHER_CHECK_TEST", "a"));
  const env = { WEATHER_CHECK: bind(object) };
  await startWeatherCheck({}, env, never);
  data.set("WEATHER_CHECK_TEST", "b");
  await startWeatherCheck({}, env, never);
  assert.equal(data.get("WEATHER_CHECK_TEST"), "a");
});

test("weather check: scheduled() hands the real check to the exported Durable Object", async (t) => {
  let runs = 0;
  const real = worker.runWeatherCheck;
  t.after(() => {
    worker.runWeatherCheck = real;
  });
  worker.runWeatherCheck = async () => {
    runs++;
  };
  const ns = bind(new WeatherCheck({}, {}));
  const res = await worker.scheduled({ cron: "*/5 * * * *" }, { WEATHER_CHECK: ns }, {});
  assert.equal(runs, 1);
  assert.equal(res.ranIn, "object");
  assert.equal(ns.calls.length, 1);
});

test("weather check: a manual refresh reports the object's result, clears cached answers, and is refused while busy", async (t) => {
  const realNow = Date.now;
  t.after(() => {
    Date.now = realNow;
  });
  // Two minutes after a 5-minute mark, when manual refreshes are allowed
  const offset = 120_000 - (realNow() % 300_000);
  Date.now = () => realNow() + offset;

  const storage = new MemoryStorageAdapter();
  const old = { lastRun: "2026-01-01T00:00:00.000Z", feeds: { nws: { ok: false } } };
  await storage.put("HAZARD_TELEMETRY", JSON.stringify({ alerts: [], feedStatus: old }));
  const fresh = { lastRun: "2026-01-02T00:00:00.000Z", feeds: { nws: { ok: true, count: 0 } } };
  const object = makeObject(async () => ({ feedStatus: fresh }));
  const env = {
    ADMIN_API_KEY: "test-admin-key",
    HAZARD_STORAGE: storage,
    WEATHER_CHECK: bind(object)
  };
  const poll = () =>
    worker.fetch(
      new Request("https://example.test/api/admin/feeds/poll", {
        method: "POST",
        headers: { Authorization: "Bearer test-admin-key" }
      }),
      env,
      {}
    );

  const before = getAlertsCacheVersions().telemetryRevision;
  const ok = await poll();
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.polledAt, fresh.lastRun);
  assert.equal(body.feedStatus.feeds.nws.ok, true);
  assert.ok(getAlertsCacheVersions().telemetryRevision > before);

  object.startedAt = Date.now();
  const busy = await poll();
  assert.equal(busy.status, 429);
  assert.equal((await busy.json()).error, "sweep_in_progress");
});

test("computeAlertsSig: hashes authoritative expires, instruction, headline, geometry, threat metrics, and telemetry while ignoring description and effective", () => {
  const baseAlert = {
    id: "nws:KCAE:TOR:0001",
    event: "Tornado Warning",
    severity: "Extreme",
    affectedFacilityIds: ["fac-b", "fac-a"],
    headline: "Tornado Warning issued for Richland County",
    description: "Initial radar narrative.",
    instruction: "Take cover now in an interior room.",
    hailSize: '1.00"',
    maxWindGust: 60,
    acres: null,
    magnitude: null,
    telemetry: { tornadoClassification: "Radar", hailSizeInches: 1.0, maxWindGust: 60 },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [-81.1, 34.0],
          [-80.9, 34.0],
          [-80.9, 34.2],
          [-81.1, 34.2],
          [-81.1, 34.0]
        ]
      ]
    },
    effective: "2026-06-01T18:00:00.000Z",
    expires: "2026-06-01T18:45:00.000Z"
  };

  const baseSig = computeAlertsSig([baseAlert]);

  // Description-only edits, effective timestamp shifts, facility order, and telemetry key order must not change signature
  assert.equal(
    computeAlertsSig([
      {
        ...baseAlert,
        description: "Updated radar narrative with minor wording tweak.",
        effective: "2026-06-01T18:05:00.000Z",
        affectedFacilityIds: ["fac-a", "fac-b"],
        telemetry: { maxWindGust: 60, hailSizeInches: 1.0, tornadoClassification: "Radar" }
      }
    ]),
    baseSig,
    "description-only edits, effective changes, facility reordering, and telemetry key order must not change computeAlertsSig"
  );

  // Authoritative expires extension, instruction, headline, geometry, hailSize, maxWindGust, acres, magnitude, telemetry must change signature
  const mutations = [
    ["expires extension", { expires: "2026-06-01T19:15:00.000Z" }],
    ["instruction update", { instruction: "Move immediately to a basement or storm shelter." }],
    ["headline update", { headline: "Tornado Emergency issued for Richland County" }],
    [
      "geometry shift",
      {
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-81.0, 34.05],
              [-80.8, 34.05],
              [-80.8, 34.25],
              [-81.0, 34.25],
              [-81.0, 34.05]
            ]
          ]
        }
      }
    ],
    ["hailSize escalation", { hailSize: '2.50"' }],
    ["maxWindGust escalation", { maxWindGust: 80 }],
    ["acres update", { acres: 1200 }],
    ["magnitude update", { magnitude: 5.4 }],
    ["telemetry escalation", { telemetry: { tornadoClassification: "Verified", hailSizeInches: 1.0, maxWindGust: 60 } }]
  ];

  for (const [label, patch] of mutations) {
    assert.notEqual(computeAlertsSig([{ ...baseAlert, ...patch }]), baseSig, `${label} must change computeAlertsSig`);
  }

  // Synthetic expires must be excluded from computeAlertsSig
  const synthA = { ...baseAlert, expiresIsSynthetic: true, expires: "2026-06-01T22:00:00.000Z" };
  const synthB = { ...baseAlert, expiresIsSynthetic: true, expires: "2026-06-01T22:05:00.000Z" };
  assert.equal(
    computeAlertsSig([synthA]),
    computeAlertsSig([synthB]),
    "synthetic expires changes must not change computeAlertsSig"
  );
});

test("Feed adapters: IPAWS (custom CAP & OpenFEMA), NIFC, USGS, Tsunami, and WPC flag synthetic expirations and keep computeAlertsSig stable across polls", async (t) => {
  const realNow = Date.now;
  const realFetch = globalThis.fetch;
  let fakeNow = Date.parse("2026-06-15T12:00:00.000Z");
  Date.now = () => fakeNow;
  t.after(() => {
    Date.now = realNow;
    globalThis.fetch = realFetch;
  });

  const facilities = [
    { id: "fac-sc", name: "Charleston Site", state: "SC", county: "Charleston", lat: 32.78, lon: -79.93 }
  ];

  // 1a. IPAWS custom CAP without <expires> -> synthetic; with <expires> -> authoritative
  const capNoExpires = `<alert><identifier>CAP-1</identifier><info><event>Civil Danger Warning</event><headline>Shelter in place</headline><area><areaDesc>Charleston, SC</areaDesc></area></info></alert>`;
  const capWithExpires = `<alert><identifier>CAP-2</identifier><info><event>Civil Danger Warning</event><headline>Shelter in place</headline><expires>2026-06-15T18:00:00Z</expires><area><areaDesc>Charleston, SC</areaDesc></area></info></alert>`;
  const capPoll1 = parseCapXmlAlerts(capNoExpires);
  assert.equal(capPoll1[0].expiresIsSynthetic, true);
  assert.equal(parseCapXmlAlerts(capWithExpires)[0].expiresIsSynthetic, undefined);
  fakeNow += 5 * 60 * 1000;
  const capPoll2 = parseCapXmlAlerts(capNoExpires);
  assert.notEqual(capPoll1[0].expires, capPoll2[0].expires);
  assert.equal(
    computeAlertsSig(capPoll1),
    computeAlertsSig(capPoll2),
    "IPAWS custom CAP synthetic expiry must be stable"
  );

  // 1b. IPAWS OpenFEMA
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        DisasterDeclarationsSummaries: [
          {
            disasterNumber: 4801,
            state: "SC",
            declarationType: "DR",
            declarationDate: "2026-06-14T00:00:00.000Z",
            declarationTitle: "SEVERE STORMS",
            incidentType: "Severe Storm",
            designatedArea: "Charleston (County)"
          }
        ]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  const openFemaPoll1 = (await fetchIpawsAlerts({}, { ipaws: { enabled: true, includeOpenFema: true } }, facilities))
    .items;
  assert.equal(openFemaPoll1[0].expiresIsSynthetic, true);
  fakeNow += 5 * 60 * 1000;
  const openFemaPoll2 = (await fetchIpawsAlerts({}, { ipaws: { enabled: true, includeOpenFema: true } }, facilities))
    .items;
  assert.notEqual(openFemaPoll1[0].expires, openFemaPoll2[0].expires);
  assert.equal(
    computeAlertsSig(openFemaPoll1),
    computeAlertsSig(openFemaPoll2),
    "OpenFEMA synthetic expiry must be stable"
  );

  // 2. NIFC Wildfire
  const nifcFeatures = [
    {
      properties: { IRWINID: "FIRE-1", IncidentName: "Pine Ridge Fire", DailyAcres: 250 },
      geometry: { type: "Point", coordinates: [-79.93, 32.78] }
    }
  ];
  const nifcPoll1 = matchNifcWildfires(nifcFeatures, {}, facilities);
  assert.equal(nifcPoll1[0].expiresIsSynthetic, true);
  fakeNow += 5 * 60 * 1000;
  const nifcPoll2 = matchNifcWildfires(nifcFeatures, {}, facilities);
  assert.notEqual(nifcPoll1[0].expires, nifcPoll2[0].expires);
  assert.equal(computeAlertsSig(nifcPoll1), computeAlertsSig(nifcPoll2), "NIFC synthetic expiry must be stable");

  // 3. USGS Earthquake
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        features: [
          {
            id: "us7000abcd",
            properties: {
              mag: 5.2,
              place: "10 km E of Charleston, SC",
              time: Date.parse("2026-06-15T11:30:00.000Z"),
              url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000abcd"
            },
            geometry: { type: "Point", coordinates: [-79.9, 32.78, 10] }
          }
        ]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  const usgsPoll1 = await fetchUsgsEarthquakes({}, facilities);
  assert.equal(usgsPoll1[0].expiresIsSynthetic, true);
  fakeNow += 5 * 60 * 1000;
  const usgsPoll2 = await fetchUsgsEarthquakes({}, facilities);
  assert.notEqual(usgsPoll1[0].expires, usgsPoll2[0].expires);
  assert.equal(computeAlertsSig(usgsPoll1), computeAlertsSig(usgsPoll2), "USGS synthetic expiry must be stable");

  // 4. Tsunami (Atom XML without <expires> -> synthetic & propagated; with <expires> -> authoritative)
  const tsunamiXmlNoExpires = `<?xml version="1.0"?><feed><entry><id>urn:tsunami:WEXX20</id><title>Tsunami Warning - South Carolina Coast</title><areaDesc>South Carolina Coast</areaDesc><summary>Tsunami Warning for South Carolina</summary><updated>2026-06-15T11:50:00Z</updated></entry></feed>`;
  const tsunamiXmlWithExpires = `<?xml version="1.0"?><feed><entry><id>urn:tsunami:WEXX21</id><title>Tsunami Advisory - South Carolina Coast</title><areaDesc>South Carolina Coast</areaDesc><summary>Tsunami Advisory for South Carolina</summary><updated>2026-06-15T11:50:00Z</updated><expires>2026-06-15T18:00:00Z</expires></entry></feed>`;
  assert.equal(parseTsunamiAtomXml(tsunamiXmlWithExpires)[0].expiresIsSynthetic, undefined);
  globalThis.fetch = async (url) => {
    const body = String(url).includes("PAAQ") ? tsunamiXmlNoExpires : `<?xml version="1.0"?><feed></feed>`;
    return new Response(body, { status: 200, headers: { "Content-Type": "application/xml" } });
  };
  const tsunamiPoll1 = (await fetchTsunamiAlerts({}, facilities, {})).items;
  assert.equal(tsunamiPoll1[0].expiresIsSynthetic, true);
  assert.equal(tsunamiPoll1[0].expires, "2026-06-15T17:50:00.000Z");
  fakeNow += 5 * 60 * 1000;
  const tsunamiPoll2 = (await fetchTsunamiAlerts({}, facilities, {})).items;
  assert.equal(tsunamiPoll1[0].expires, tsunamiPoll2[0].expires);
  assert.equal(
    computeAlertsSig(tsunamiPoll1),
    computeAlertsSig(tsunamiPoll2),
    "Tsunami synthetic expiry must be stable"
  );

  // 5. WPC Excessive Rainfall Outlook (missing end_time -> synthetic; explicit end_time -> authoritative)
  const wpcPolygon = {
    type: "Polygon",
    coordinates: [
      [
        [-80.2, 32.5],
        [-79.6, 32.5],
        [-79.6, 33.0],
        [-80.2, 33.0],
        [-80.2, 32.5]
      ]
    ]
  };
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        features: [
          {
            properties: { OUTLOOK: "SLGT", start_time: "202606151200" },
            geometry: wpcPolygon
          }
        ]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  const wpcPoll1 = await fetchWpcOutlooks({}, facilities);
  assert.equal(wpcPoll1[0].expiresIsSynthetic, true);
  fakeNow += 5 * 60 * 1000;
  const wpcPoll2 = await fetchWpcOutlooks({}, facilities);
  assert.notEqual(wpcPoll1[0].expires, wpcPoll2[0].expires);
  assert.equal(computeAlertsSig(wpcPoll1), computeAlertsSig(wpcPoll2), "WPC synthetic expiry must be stable");

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        features: [
          {
            properties: { OUTLOOK: "SLGT", start_time: "2026-06-15 12:00:00", end_time: "2026-06-16 12:00:00" },
            geometry: wpcPolygon
          }
        ]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  const wpcAuth = await fetchWpcOutlooks({}, facilities);
  assert.equal(wpcAuth[0].expiresIsSynthetic, undefined);
});

test("computeStormsSig: detects all real NHC active cyclone and disturbance updates", () => {
  const baseCyclone = {
    id: "nhc:al052026",
    name: "Erin",
    classification: "HU",
    severity: "Extreme",
    lat: 26.5,
    lon: -75.2,
    intensityMph: 115,
    pressureMb: 962,
    headingDeg: 310,
    speedMph: 12,
    affectedFacilityIds: ["fac-2", "fac-1"],
    advisoryUrl: "https://www.nhc.noaa.gov/text/refresh/MIATCPAT5+shtml/151500.shtml",
    coneGeometry: {
      type: "Polygon",
      coordinates: [
        [
          [-76, 26],
          [-74, 26],
          [-74, 29],
          [-76, 29],
          [-76, 26]
        ]
      ]
    },
    trackLine: {
      type: "LineString",
      coordinates: [
        [-75.2, 26.5],
        [-76.5, 28.0]
      ]
    },
    pastTrackLine: {
      type: "LineString",
      coordinates: [
        [-73.0, 24.5],
        [-75.2, 26.5]
      ]
    },
    pastPoints: [{ lat: 24.5, lon: -73.0, time: "1200 UTC", wind: "100 mph", pressure: "970 mb" }],
    waypoints: [{ lat: 28.0, lon: -76.5, validTime: "1800 UTC", stage: "HU", category: 3, maxWind: "120 mph" }],
    windRadii: [
      {
        speedKts: 64,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-75.5, 26.2],
              [-74.9, 26.2],
              [-74.9, 26.8],
              [-75.5, 26.8],
              [-75.5, 26.2]
            ]
          ]
        }
      },
      {
        speedKts: 34,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-76.2, 25.5],
              [-74.2, 25.5],
              [-74.2, 27.5],
              [-76.2, 27.5],
              [-76.2, 25.5]
            ]
          ]
        }
      }
    ]
  };

  const baseSig = computeStormsSig([baseCyclone]);

  // Reordering affectedFacilityIds or windRadii must not change signature
  assert.equal(
    computeStormsSig([
      {
        ...baseCyclone,
        affectedFacilityIds: ["fac-1", "fac-2"],
        windRadii: [...baseCyclone.windRadii].reverse()
      }
    ]),
    baseSig
  );

  const cycloneMutations = [
    ["lat", { lat: 26.8 }],
    ["lon", { lon: -75.6 }],
    ["intensityMph", { intensityMph: 125 }],
    ["pressureMb", { pressureMb: 954 }],
    ["headingDeg", { headingDeg: 320 }],
    ["speedMph", { speedMph: 15 }],
    [
      "coneGeometry",
      {
        coneGeometry: {
          type: "Polygon",
          coordinates: [
            [
              [-77, 26],
              [-74, 26],
              [-74, 30],
              [-77, 30],
              [-77, 26]
            ]
          ]
        }
      }
    ],
    [
      "trackLine",
      {
        trackLine: {
          type: "LineString",
          coordinates: [
            [-75.2, 26.5],
            [-77.1, 28.4]
          ]
        }
      }
    ],
    [
      "pastTrackLine",
      {
        pastTrackLine: {
          type: "LineString",
          coordinates: [
            [-72.8, 24.4],
            [-75.2, 26.5]
          ]
        }
      }
    ],
    [
      "pastPoints",
      {
        pastPoints: [
          ...baseCyclone.pastPoints,
          { lat: 26.5, lon: -75.2, time: "1500 UTC", wind: "115 mph", pressure: "962 mb" }
        ]
      }
    ],
    [
      "waypoints",
      {
        waypoints: [{ lat: 28.5, lon: -77.0, validTime: "1800 UTC", stage: "HU", category: 4, maxWind: "135 mph" }]
      }
    ],
    [
      "windRadii",
      {
        windRadii: [
          {
            speedKts: 64,
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [-75.8, 26.0],
                  [-74.6, 26.0],
                  [-74.6, 27.0],
                  [-75.8, 27.0],
                  [-75.8, 26.0]
                ]
              ]
            }
          }
        ]
      }
    ]
  ];

  for (const [label, patch] of cycloneMutations) {
    assert.notEqual(
      computeStormsSig([{ ...baseCyclone, ...patch }]),
      baseSig,
      `NHC cyclone ${label} update must change computeStormsSig`
    );
  }

  // Disturbance fields
  const baseDisturbance = {
    id: "nhc:two:at:1",
    name: "Formation Area: Central Tropical Atlantic",
    classification: "Disturbance / Outlook",
    severity: "Moderate",
    genesisPercent48h: 30,
    genesisPercent7d: 60,
    summary: "A tropical wave is producing disorganized showers.",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [-45, 12],
          [-40, 12],
          [-40, 16],
          [-45, 16],
          [-45, 12]
        ]
      ]
    }
  };
  const distSig = computeStormsSig([baseDisturbance]);
  assert.notEqual(computeStormsSig([{ ...baseDisturbance, genesisPercent48h: 50 }]), distSig);
  assert.notEqual(computeStormsSig([{ ...baseDisturbance, genesisPercent7d: 80 }]), distSig);
  assert.notEqual(computeStormsSig([{ ...baseDisturbance, summary: "Development is now likely." }]), distSig);
  assert.notEqual(
    computeStormsSig([
      {
        ...baseDisturbance,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-48, 13],
              [-42, 13],
              [-42, 17],
              [-48, 17],
              [-48, 13]
            ]
          ]
        }
      }
    ]),
    distSig
  );
});

test("computeFeedStatusSig: tracks ok, status, error, partial, failedPartitions while ignoring volatile outage counters and timestamps", () => {
  const baseFs = {
    feeds: {
      nws: {
        ok: false,
        status: "degraded",
        isStale: false,
        truncated: false,
        omittedCount: 0,
        error: "HTTP 503 for TX",
        partial: true,
        failedPartitions: ["state:TX", "state:FL"],
        unreachableMins: 5,
        feedUnreachableMins: 5,
        lastCheck: 1700000000000,
        lastSuccessTime: 1699999700000
      }
    }
  };
  const baseSig = computeFeedStatusSig(baseFs);

  // Volatile outage counters, timestamps, and failedPartitions order must not change signature
  assert.equal(
    computeFeedStatusSig({
      feeds: {
        nws: {
          ...baseFs.feeds.nws,
          failedPartitions: ["state:FL", "state:TX"],
          unreachableMins: 35,
          feedUnreachableMins: 35,
          lastCheck: 1700001800000,
          lastSuccessTime: 1699999700001
        }
      }
    }),
    baseSig
  );

  const feedMutations = [
    ["ok", { ok: true }],
    ["status", { status: "stale" }],
    ["error", { error: "HTTP 500 for TX" }],
    ["partial", { partial: false }],
    ["failedPartitions", { failedPartitions: ["state:TX"] }],
    ["isStale", { isStale: true }],
    ["truncated", { truncated: true }],
    ["omittedCount", { omittedCount: 4 }]
  ];

  for (const [label, patch] of feedMutations) {
    assert.notEqual(
      computeFeedStatusSig({ feeds: { nws: { ...baseFs.feeds.nws, ...patch } } }),
      baseSig,
      `feedStatus ${label} change must change computeFeedStatusSig`
    );
  }
});

test("runWeatherCheck KV gate: persists NWS expiry/instruction/telemetry updates, skips description-only edits, transitions legacy synthetic alerts cleanly, and saves NHC cyclone updates", async (t) => {
  const realNow = Date.now;
  const realFetch = globalThis.fetch;
  let fakeNow = Date.parse("2026-07-10T15:00:00.000Z");
  Date.now = () => fakeNow;
  t.after(() => {
    Date.now = realNow;
    globalThis.fetch = realFetch;
  });

  const mem = new MemoryStorageAdapter();
  let telemetryPuts = 0;
  const trackedStorage = {
    get: (...args) => mem.get(...args),
    put: async (key, value, ...rest) => {
      if (key === "HAZARD_TELEMETRY") telemetryPuts += 1;
      return mem.put(key, value, ...rest);
    },
    delete: (...args) => mem.delete(...args),
    list: (...args) => mem.list(...args)
  };

  const facility = {
    id: "fac-1",
    name: "Columbia Ops",
    state: "SC",
    county: "Richland",
    lat: 34.0,
    lon: -81.0,
    ugcCounty: "SCC079",
    ugcZone: "SCZ028"
  };

  await mem.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      quietHours: { enabled: false },
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: true },
        nhc: { enabled: true },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false }
      }
    })
  );
  await mem.put("FACILITY_REGISTRY", JSON.stringify([facility]));
  await mem.put("GROUPS", JSON.stringify([]));
  await mem.put("USERS_REGISTRY", JSON.stringify([]));

  // Seed legacy HAZARD_TELEMETRY containing a USGS alert WITHOUT expiresIsSynthetic
  const legacyUsgsAlert = {
    id: "usgs:us7000legacy",
    source: "usgs",
    sourceFeed: "usgs",
    event: "M5.1 Earthquake",
    severity: "Severe",
    magnitude: 5.1,
    depthKm: 10,
    place: "5 km E of Columbia, SC",
    time: "2026-07-10T14:00:00.000Z",
    effective: "2026-07-10T14:00:00.000Z",
    expires: "2026-07-11T14:00:00.000Z",
    geometry: { type: "Point", coordinates: [-81.0, 34.0] },
    affectedFacilityIds: ["fac-1"]
  };
  await mem.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [legacyUsgsAlert],
      tropicalStorms: [],
      feedStatus: { feeds: {} },
      recentResolutions: [],
      lastUpdated: fakeNow - 5 * 60 * 1000
    })
  );

  let nwsExpires = "2026-07-10T15:45:00.000Z";
  let nwsInstruction = "Take cover now.";
  let nwsDescription = "Initial tornado warning text.";
  let nwsTornadoTag = "RADAR INDICATED";
  let nhcWindKts = 80;
  let nhcPressureMb = 980;
  let nhcLat = 28.0;
  let nhcLon = -76.0;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.weather.gov/alerts")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.tor1",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.tor1",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning issued for Richland County",
                description: nwsDescription,
                instruction: nwsInstruction,
                effective: "2026-07-10T15:00:00.000Z",
                expires: nwsExpires,
                ends: nwsExpires,
                geocode: { UGC: ["SCC079"] },
                parameters: {
                  VTEC: ["/O.NEW.KCAE.TO.W.0001.260710T1500Z-260710T1545Z/"],
                  tornadoDetection: [nwsTornadoTag]
                }
              },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [-81.1, 33.9],
                    [-80.9, 33.9],
                    [-80.9, 34.1],
                    [-81.1, 34.1],
                    [-81.1, 33.9]
                  ]
                ]
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.includes("earthquake.usgs.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "us7000legacy",
              properties: {
                mag: 5.1,
                place: "5 km E of Columbia, SC",
                time: Date.parse("2026-07-10T14:00:00.000Z"),
                url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000legacy"
              },
              geometry: { type: "Point", coordinates: [-81.0, 34.0, 10] }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.includes("CurrentStorms.json")) {
      return new Response(
        JSON.stringify({
          activeStorms: [
            {
              id: "al022026",
              name: "Beryl",
              classification: "HU",
              intensity: String(nhcWindKts),
              pressure: String(nhcPressureMb),
              latitudeNumeric: nhcLat,
              longitudeNumeric: nhcLon,
              movementDir: 300,
              movementSpeed: 12,
              basin: "Atlantic"
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.includes("nhc.noaa.gov") && u.includes(".xml")) {
      return new Response("<rss><channel></channel></rss>", {
        status: 200,
        headers: { "Content-Type": "application/xml" }
      });
    }
    // Empty responses for other optional assets
    return new Response("", { status: 404 });
  };

  const env = { HAZARD_STORAGE: trackedStorage };
  const runPoll = () => worker.scheduled({ cron: "*/5 * * * *" }, env, {});

  // Poll 1: initial NWS + NHC + legacy USGS transition write
  await runPoll();
  assert.equal(telemetryPuts, 1, "first check must write HAZARD_TELEMETRY");
  const afterPoll1 = await mem.get("HAZARD_TELEMETRY", "json");
  assert.equal(afterPoll1.alerts.find((a) => a.id === "usgs:us7000legacy")?.expiresIsSynthetic, true);

  // Poll 2 (+5 min): unchanged alerts (including synthetic USGS expiry advancing by 5 min) + description-only NWS edit -> 0 KV writes
  fakeNow += 5 * 60 * 1000;
  nwsDescription = "Minor narrative wording change only.";
  await runPoll();
  assert.equal(
    telemetryPuts,
    1,
    "unchanged synthetic-expiry alerts and description-only edits must cause zero extra KV writes"
  );

  // Poll 3 (+5 min): NWS agency extends expires -> must write HAZARD_TELEMETRY
  fakeNow += 5 * 60 * 1000;
  nwsExpires = "2026-07-10T16:15:00.000Z";
  await runPoll();
  assert.equal(telemetryPuts, 2, "extending authoritative NWS expires must trigger a HAZARD_TELEMETRY write");
  const afterPoll3 = await mem.get("HAZARD_TELEMETRY", "json");
  assert.equal(afterPoll3.alerts.find((a) => a.source === "nws")?.expires, "2026-07-10T16:15:00.000Z");

  // Poll 4 (+5 min): NWS updates instruction and escalates tornadoDetection telemetry -> must write HAZARD_TELEMETRY
  fakeNow += 5 * 60 * 1000;
  nwsInstruction = "Move immediately to a basement or interior shelter!";
  nwsTornadoTag = "OBSERVED";
  await runPoll();
  assert.equal(telemetryPuts, 3, "updating instruction and telemetry must trigger a HAZARD_TELEMETRY write");

  // Poll 5 (+5 min): NHC cyclone intensifies and shifts position -> must write HAZARD_TELEMETRY
  fakeNow += 5 * 60 * 1000;
  nhcWindKts = 100;
  nhcPressureMb = 965;
  nhcLat = 28.5;
  nhcLon = -76.8;
  await runPoll();
  assert.equal(telemetryPuts, 4, "NHC active cyclone intensity/position update must trigger a HAZARD_TELEMETRY write");
  const afterPoll5 = await mem.get("HAZARD_TELEMETRY", "json");
  assert.equal(afterPoll5.tropicalStorms[0].pressureMb, "965");

  // Poll 6 (+5 min): everything unchanged again -> 0 extra KV writes
  fakeNow += 5 * 60 * 1000;
  await runPoll();
  assert.equal(telemetryPuts, 4, "subsequent unchanged poll must cause zero extra KV writes");
});
