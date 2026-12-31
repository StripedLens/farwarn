// server/tests/web-requests.test.js
// How many web requests a check makes, and that making fewer doesn't change what is found.

import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { fetchNhcTropical } from "../src/feeds/nhc.js";
import { fetchNwsActiveAlerts } from "../src/feeds/nws.js";
import { isDue } from "../src/feeds/schedule.js";
import worker from "../src/index.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";

const MINUTE = 60_000;
const START = Date.parse("2027-09-01T12:00:05Z");
const SITE = { id: "F1", name: "Site", state: "SC", zoneUgc: "SCZ007", countyFips: "SCC083", lat: 34.95, lon: -81.93 };

/** A zip holding one file, as the hurricane center publishes its map files. */
function kmz(kml) {
  const name = Buffer.from("doc.kml");
  const data = Buffer.from(kml);
  const packed = deflateRawSync(data);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(packed.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(name.length, 26);
  return new Response(Buffer.concat([header, name, packed]));
}

const coneKml = (lon) =>
  `<kml><Placemark><name>Cone</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${lon},30,0 ${lon + 1},30,0 ${lon + 1},31,0 ${lon},30,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`;

/** Storm n is n × 2 degrees out to sea. Its file details change with each advisory, as in CurrentStorms.json. */
function storm(n, advisory) {
  const id = `al0${n}2027`;
  const file = (name) => ({
    advNum: String(advisory).padStart(3, "0"),
    issuance: "2027-09-01T09:00:00.000Z",
    kmzFile: `https://www.nhc.noaa.gov/storm_graphics/api/${id}_${name}.kmz`
  });
  return {
    id,
    name: `Storm${n}`,
    classification: "HU",
    intensity: "90",
    latitudeNumeric: 30,
    longitudeNumeric: -78 + n * 2,
    trackCone: file("cone"),
    forecastTrack: file("track"),
    bestTrackGIS: file("best_track"),
    initialWindExtent: file("wind")
  };
}

function setUp(t) {
  t.mock.timers.enable({ apis: ["Date"], now: START });
  for (const method of ["log", "warn", "error"]) t.mock.method(console, method, () => {});
  const world = { storms: [], broken: () => false, asked: [], coneLon: -80 };
  t.mock.method(globalThis, "fetch", async (url) => {
    const address = String(url);
    world.asked.push(address);
    if (world.broken(address)) return new Response("", { status: 503 });
    if (address.includes("CurrentStorms")) return Response.json({ activeStorms: world.storms });
    if (address.includes("_cone")) return kmz(coneKml(world.coneLon));
    if (address.endsWith(".kmz")) return kmz("<kml></kml>");
    if (address.includes("tsunami.gov")) return new Response("<feed></feed>");
    if (address.includes("swpc")) return Response.json([]);
    if (address.includes("fema.gov")) return Response.json({ DisasterDeclarationsSummaries: [] });
    return Response.json({ type: "FeatureCollection", features: [] });
  });
  world.count = (part) => world.asked.filter((address) => address.includes(part)).length;
  world.next = (minutes = 5) => {
    world.asked = [];
    t.mock.timers.tick(minutes * MINUTE);
  };
  return world;
}

/** Keeps map data the way the weather check object does: as text. */
function keep() {
  let text = "null";
  return {
    load: async () => JSON.parse(text),
    save: async (value) => {
      text = JSON.stringify(value);
    }
  };
}

test("web requests: sources with only on/off saved keep their usual times, spread over different checks", async (t) => {
  const world = setUp(t);
  const storage = new MemoryStorageAdapter();
  const sources = ["nws", "usgs", "nhc", "nifc", "spc", "airnow", "space", "ipaws", "wpc", "tsunami"];
  const feeds = Object.fromEntries(sources.map((key) => [key, { enabled: true }]));
  await storage.put("SYSTEM_CONFIG", JSON.stringify({ feeds }));
  await storage.put("FACILITY_REGISTRY", JSON.stringify([SITE]));
  const parts = { nws: "api.weather.gov", storms: "CurrentStorms", tsunami: "tsunami.gov", space: "swpc" };
  const slow = { fires: "arcgis", outlooks: "xgtwo", spc: "spc.noaa.gov", rain: "mapservices", fema: "fema.gov" };
  const seen = Object.fromEntries(Object.keys(slow).map((name) => [name, []]));
  for (let check = 0; check < 25; check++) {
    await worker.scheduled({}, { HAZARD_STORAGE: storage }, {});
    for (const [name, part] of Object.entries(parts)) assert.ok(world.count(part) > 0, `${name} at check ${check}`);
    for (const [name, part] of Object.entries(slow)) if (world.count(part) > 0) seen[name].push(check * 5);
    if (check > 0) assert.ok(world.asked.length <= 11, `check ${check} made ${world.asked.length} requests`);
    world.next();
  }
  assert.deepEqual(seen.fema, [0, 60, 120]);
  for (const name of ["fires", "outlooks", "spc", "rain"]) {
    const gaps = seen[name].slice(1).map((minute, i) => minute - seen[name][i]);
    assert.ok(Math.max(...gaps) <= 15, `${name} waited ${Math.max(...gaps)} minutes`);
    assert.ok(seen[name].length <= 10, `${name} was fetched ${seen[name].length} times`);
  }
  const settled = (name) => seen[name].at(-1) % 15;
  assert.deepEqual([settled("fires"), settled("outlooks"), settled("spc"), settled("rain")], [0, 5, 10, 10]);
});

test("web requests: a source that failed is tried again at the next check", async (t) => {
  const world = setUp(t);
  const storage = new MemoryStorageAdapter();
  await storage.put("FACILITY_REGISTRY", JSON.stringify([SITE]));
  world.broken = (address) => address.includes("arcgis");
  await worker.scheduled({}, { HAZARD_STORAGE: storage }, {});
  world.next();
  await worker.scheduled({}, { HAZARD_STORAGE: storage }, {});
  assert.equal(world.count("arcgis"), 1);
});

test("web requests: a FEMA alert feed someone added is read at every check", async (t) => {
  const world = setUp(t);
  const storage = new MemoryStorageAdapter();
  await storage.put("FACILITY_REGISTRY", JSON.stringify([SITE]));
  const env = { HAZARD_STORAGE: storage, IPAWS_OPEN_URL: "https://203.0.113.7/cap.xml" };
  await worker.scheduled({}, env, {});
  world.next();
  await worker.scheduled({}, env, {});
  assert.equal(world.count("fema.gov"), 1);
});

test("web requests: eight storms with new advisories never need more than 12 map files in one check", async (t) => {
  const world = setUp(t);
  const kept = keep();
  const check = async () => (await fetchNhcTropical({}, [SITE], { kept })).filter((s) => !s.isDisturbance);
  const files = () => world.count("storm_graphics");
  world.storms = Array.from({ length: 8 }, (_, i) => storm(i + 1, 1));

  let storms = await check();
  assert.equal(files(), 12);
  assert.equal(storms.length, 8, "every storm is listed, with or without its map files");
  assert.ok(storms.find((s) => s.name === "Storm1").coneGeometry, "the nearest storm comes first");
  assert.equal(storms.find((s) => s.name === "Storm8").coneGeometry, null);
  const fetched = [];
  for (let i = 0; i < 3; i++) {
    world.next();
    storms = await check();
    fetched.push(files());
  }
  assert.deepEqual(fetched, [12, 8, 0]);
  assert.ok(storms.every((s) => s.coneGeometry));

  world.next();
  world.coneLon = -70;
  world.storms = Array.from({ length: 8 }, (_, i) => storm(i + 1, 2));
  storms = await check();
  assert.equal(files(), 12, "a new advisory is noticed though the addresses are the same");
  const lon = (name) => storms.find((s) => s.name === name).coneGeometry.coordinates.flat(3)[0];
  assert.equal(lon("Storm1"), -70);
  assert.equal(lon("Storm8"), -80, "the previous map is shown until the new one is fetched");
});

test("web requests: storm files that fail keep their last copy and don't hold up the others", async (t) => {
  const world = setUp(t);
  const kept = keep();
  const check = async () => (await fetchNhcTropical({}, [SITE], { kept })).filter((s) => !s.isDisturbance);
  world.storms = [storm(1, 1)];
  await check();
  world.broken = (address) => /al0[1-7]2027/.test(address);
  world.storms = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => storm(n, 2));
  world.next();
  let storms = await check();
  assert.ok(storms[0].coneGeometry, "the last copy is still shown");
  assert.equal(storms[7].coneGeometry, null);
  world.next();
  storms = await check();
  assert.ok(storms[7].coneGeometry, "storm 8 gets its turn");
  world.next(13 * 60);
  storms = await check();
  assert.equal(storms[0].coneGeometry, null, "a copy older than 12 hours isn't shown");
  world.storms = [];
  world.next();
  await check();
  assert.deepEqual((await kept.load()).files, {}, "files of storms that ended are dropped");
});

test("web requests: files are fetched again after an hour, and a check someone asks for refreshes the outlooks", async (t) => {
  const world = setUp(t);
  const kept = keep();
  world.storms = [storm(1, 1)];
  await fetchNhcTropical({}, [SITE], { kept });
  world.next();
  await fetchNhcTropical({}, [SITE], { kept, forceOutlooks: true });
  assert.equal(world.count("storm_graphics"), 0);
  assert.equal(world.count("xgtwo"), 3);
  world.next(55);
  await fetchNhcTropical({}, [SITE], { kept });
  assert.equal(world.count("storm_graphics"), 4);
});

test("web requests: several states are asked for together, and one by one if that fails", async (t) => {
  const world = setUp(t);
  const places = [SITE, { ...SITE, id: "F2", state: "NC" }];
  let found = await fetchNwsActiveAlerts({}, {}, places);
  assert.deepEqual([found.status, world.asked.length], ["ok", 1]);
  assert.match(world.asked[0], /area=(SC,NC|NC,SC)&/);
  world.next();
  world.broken = (address) => /area=\w\w,/.test(address) || address.includes("area=NC&");
  found = await fetchNwsActiveAlerts({}, {}, places);
  assert.equal(world.asked.length, 3);
  assert.deepEqual([found.status, found.failedPartitions], ["partial", ["state:NC"]]);
});

test("web requests: isDue never waits longer than the usual time", () => {
  const at = (minutes) => START + minutes * MINUTE;
  assert.equal(isDue(0, 15, 0, START), true);
  assert.equal(isDue(START, 15, null, at(10)), false);
  assert.equal(isDue(START, 15, null, at(15)), true);
  assert.equal(isDue(START, 15, 5, at(1)), false);
  assert.equal(isDue(START, 15, 5, at(5)), true, "goes early once to reach its own turn");
  assert.equal(isDue(at(5), 15, 5, at(15)), false);
  assert.equal(isDue(at(5), 15, 5, at(20)), true);
});

test("app version: GitHub's last good answer is remembered and used when GitHub refuses", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: START });
  for (const method of ["log", "warn", "error"]) t.mock.method(console, method, () => {});
  let reply = () => new Response("", { status: 403 });
  let asked = 0;
  t.mock.method(globalThis, "fetch", async () => {
    asked++;
    return reply();
  });
  const storage = new MemoryStorageAdapter();
  // A new object for each process, as Cloudflare starts many
  const processEnv = () => ({ HAZARD_STORAGE: { get: storage.get.bind(storage), put: storage.put.bind(storage) } });
  const ask = async (env) => {
    const res = await worker.fetch(new Request("https://alerts.example.org/api/mobile/version"), env);
    return { status: res.status, body: await res.json() };
  };
  const release = (tag) =>
    Response.json({ tag_name: tag, assets: [{ name: "app.apk", browser_download_url: `https://x/${tag}` }] });

  let env = processEnv();
  assert.equal((await ask(env)).status, 503, "an honest error instead of an old version");
  assert.equal((await ask(env)).status, 503);
  assert.equal(asked, 1);
  t.mock.timers.tick(MINUTE);
  reply = () => release("v2.126.0");
  assert.equal((await ask(env)).body.version, "2.126.0");
  await ask(env);
  assert.equal(asked, 2, "not asked again within 10 minutes");

  reply = () => new Response("", { status: 403 });
  env = processEnv();
  const refused = await ask(env);
  assert.deepEqual([refused.status, refused.body.version], [200, "2.126.0"]);
  t.mock.timers.tick(10 * MINUTE);
  reply = () => Response.json({ tag_name: "v2.127.0", assets: [] });
  assert.equal((await ask(env)).body.version, "2.126.0", "a release without its file yet isn't offered");
  t.mock.timers.tick(10 * MINUTE);
  reply = () => release("v2.127.0");
  assert.equal((await ask(env)).body.version, "2.127.0");
  assert.equal((await ask({ HAZARD_STORAGE: new MemoryStorageAdapter(), GITHUB_REPO: "a/b" })).body.version, "2.127.0");
  reply = () => new Response("", { status: 404 });
  assert.equal((await ask({ HAZARD_STORAGE: new MemoryStorageAdapter() })).status, 404);
});

test("web requests: NWS point queries cap at 5 per check, rotate across checks, keep status ok under 30m, and report partial over 30m", async (t) => {
  const world = setUp(t);
  const pointState = { seq: 0, points: {} };
  const unenriched = Array.from({ length: 8 }, (_, idx) => ({
    id: `U${idx + 1}`,
    name: `Unenriched ${idx + 1}`,
    lat: 35.0 + idx * 0.1,
    lon: -80.0 - idx * 0.1
  }));
  // Add an unavailable site (must be skipped) and a duplicate rounded point (must be deduplicated)
  const places = [
    ...unenriched,
    { id: "U1_DUP", name: "Same Point", lat: 35.00001, lon: -80.00001 },
    { id: "OOB", name: "Outside NWS", lat: 51.5074, lon: -0.1278, zoneCodesStatus: "unavailable" }
  ];

  // Check 1 (t=0): nationwide + 5 point queries, 3 deferred, status remains "ok"
  let found = await fetchNwsActiveAlerts({}, {}, places, { pointState });
  const check1Points = world.asked.filter((u) => u.includes("point="));
  assert.equal(found.status, "ok");
  assert.equal(check1Points.length, 5, "Must cap point queries at 5 per check");
  assert.equal(found.uncheckedCount, 3);
  assert.equal(found.deferredPartitions.length, 3);
  assert.ok(!world.asked.some((u) => u.includes("51.5074")), "Unavailable facility must not be queried");

  // Check 2 (t=5m): rotates to cover the remaining 3 deferred points + 2 oldest points
  world.next(5);
  found = await fetchNwsActiveAlerts({}, {}, places, { pointState });
  const check2Points = world.asked.filter((u) => u.includes("point="));
  assert.equal(found.status, "ok");
  assert.equal(check2Points.length, 5);
  assert.equal(found.uncheckedCount, 3);
  const allQueried = new Set([
    ...check1Points.map((u) => u.match(/point=([^&]+)/)[1]),
    ...check2Points.map((u) => u.match(/point=([^&]+)/)[1])
  ]);
  assert.equal(allQueried.size, 8, "Two checks must cover all 8 unique points via rotation");

  // Check 3 (t=36m, >30m elapsed since deferred points were last checked): reports partial
  world.next(31);
  found = await fetchNwsActiveAlerts({}, {}, places, { pointState });
  assert.equal(found.status, "partial", "Must report partial when a deferred point has waited over 30 minutes");
  assert.ok(found.failedPartitions.some((p) => p.startsWith("point:")));
  assert.ok(found.errors.some((e) => e.includes("30 minutes")));
});

test("web requests: cap-deferred NWS point retains prior unexpired alert on status ok without feedStale or All Clear", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: START });
  for (const method of ["log", "warn", "error"]) t.mock.method(console, method, () => {});
  const futureIso = new Date(START + 4 * 3600_000).toISOString();

  // 6 unique code-less points: point #6 (35.5000,-80.5000) will be deferred on check 1
  const places = Array.from({ length: 6 }, (_, idx) => ({
    id: `P${idx + 1}`,
    name: `Site ${idx + 1}`,
    lat: 35.0 + idx * 0.1,
    lon: -80.0 - idx * 0.1
  }));

  t.mock.method(globalThis, "fetch", async () => Response.json({ type: "FeatureCollection", features: [] }));

  const mem = new MemoryStorageAdapter();
  await mem.put("FACILITY_REGISTRY", JSON.stringify(places));
  await mem.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false }
      }
    })
  );
  await mem.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      lastUpdated: START - 5 * MINUTE,
      alerts: [
        {
          id: "nws:deferred-point-alert",
          source: "nws",
          sourceFeed: "nws",
          feedPartition: "point:35.5000,-80.5000",
          event: "Flood Advisory",
          severity: "Minor",
          expires: futureIso,
          affectedFacilityIds: ["P6"]
        }
      ],
      recentResolutions: []
    })
  );

  await worker.scheduled({ forcePoll: true }, { HAZARD_STORAGE: mem }, {});
  const updated = await mem.get("HAZARD_TELEMETRY", "json");

  assert.equal(updated.feedStatus.feeds.nws.ok, true);
  assert.equal(updated.feedStatus.feeds.nws.status, "active");
  const retained = updated.alerts.find((a) => a.id === "nws:deferred-point-alert");
  assert.ok(retained, "Deferred point alert must be retained on status ok");
  assert.equal(retained.feedStale, undefined, "Cap-deferred alert must not be marked feedStale");
  assert.equal((updated.recentResolutions || []).length, 0, "Must not emit false All Clear for cap-deferred point");
});
