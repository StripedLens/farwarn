// server/tests/map-data.test.js
// Map data the server works on: the two flight sources, rotating storms, and the 1950 and later tornado lists.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { fetchAircraft, readFlightUsage, sharedFlightArea } from "../src/feeds/flights.js";
import { fileTime, MAX_AGE_MS, rotationLevel, shortenStorms, StormRotation } from "../src/feeds/storm-rotation.js";
import { effectiveFlightSettings, normalizeFlightSettings } from "../src/settings-store.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";
import { serveTornadoList } from "../src/standalone.js";
import worker from "../src/index.js";
import { parseTornadoList } from "../../scripts/build-tornado-history.mjs";

const LISTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../web/public/tornadoes");
const MINUTE = 60_000;
const PLANE = { hex: "a1b2c3", flight: "AAL123 ", lat: 34, lon: -81, alt_baro: 32000, gs: 440, track: 90 };

async function withFetch(fake, fn) {
  const original = globalThis.fetch;
  globalThis.__flightCache?.clear();
  globalThis.__flightRateLimit?.clear();
  globalThis.fetch = fake;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
    globalThis.__flightCache?.clear();
    globalThis.__flightRateLimit?.clear();
  }
}

test("flight settings allow one source at a time, and need a key for FlyItalyADSB", () => {
  assert.deepEqual(normalizeFlightSettings({ source: "opensky", refreshSeconds: 3 }), {
    source: "adsblol",
    refreshSeconds: 15,
    apiKey: ""
  });
  const noKey = effectiveFlightSettings({ source: "flyitaly", refreshSeconds: 10 });
  assert.deepEqual(noKey, { source: "adsblol", refreshSeconds: 30, apiKey: "" });
  const withKey = effectiveFlightSettings({ source: "flyitaly", refreshSeconds: 10, apiKey: "k" });
  assert.deepEqual(withKey, { source: "flyitaly", refreshSeconds: 10, apiKey: "k" });
  const back = effectiveFlightSettings({ source: "adsblol", refreshSeconds: 10, apiKey: "k" });
  assert.equal(back.refreshSeconds, 30, "adsb.lol is never asked more than every 30 seconds");
  assert.equal(back.apiKey, "", "its key isn't used for another source");
});

test("request allowances are read from each source's headers", () => {
  const monthly = new Headers({ "X-FIA-Quota-Month": "300000", "X-FIA-Used-Month": "12000" });
  const month = readFlightUsage("flyitaly", monthly, 1);
  assert.deepEqual(month, { used: 12000, limit: 300000, remaining: 288000, period: "month", at: 1 });
  const daily = new Headers({ "x-ratelimit-limit": "500", "x-ratelimit-remaining": "490" });
  const day = readFlightUsage("adsblol", daily, 1);
  assert.deepEqual(day, { used: 10, limit: 500, remaining: 490, period: "day", at: 1 });
  assert.equal(readFlightUsage("adsblol", new Headers()), null);
});

test("nearby viewers share one request, and only the chosen source is asked", async () => {
  const asked = [];
  const fake = async (url, options) => {
    asked.push({ url: String(url), key: options.headers["X-Api-Key"] });
    return Response.json({ ac: [PLANE] });
  };
  await withFetch(fake, async () => {
    await Promise.all([
      fetchAircraft({ lat: 34.01, lon: -81.01, radiusNm: 50 }),
      fetchAircraft({ lat: 34.05, lon: -80.95, radiusNm: 50 })
    ]);
    assert.equal(asked.length, 1);
    assert.match(asked[0].url, /^https:\/\/api\.adsb\.lol\//);
    assert.equal(asked[0].key, undefined);
    const other = await fetchAircraft({ lat: 34, lon: -81, radiusNm: 50, source: "flyitaly", apiKey: "team-key" });
    assert.equal(asked.length, 2);
    assert.match(asked[1].url, /^https:\/\/api\.flyitalyadsb\.com\//);
    assert.equal(asked[1].key, "team-key");
    assert.equal(other.aircraft[0].callsign, "AAL123");
  });
  const area = sharedFlightArea(34.1, -81.1, 50);
  assert.ok(area.radius > 50, "the shared circle still covers the whole view");
});

test("the map's flight answer names its source but never its key, and a used-up allowance is explained", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "test-admin-key" };
  const headers = { "X-Admin-Key": "test-admin-key", "Content-Type": "application/json" };
  const call = async (route, options = {}) => {
    const res = await worker.fetch(new Request(`http://localhost${route}`, { headers, ...options }), env, {});
    return { status: res.status, text: await res.text(), headers: res.headers };
  };
  let status = 200;
  const asked = [];
  const fake = async (url) => {
    asked.push(String(url));
    return Response.json({ ac: [PLANE] }, { status, headers: { "Retry-After": "120" } });
  };
  const log = console.error;
  console.error = () => {};
  try {
    await withFetch(fake, async () => {
      const saved = await call("/api/admin/feeds", {
        method: "PATCH",
        body: JSON.stringify({ flights: { source: "flyitaly", refreshSeconds: 10, apiKey: "team-secret-key" } })
      });
      assert.equal(saved.status, 200, saved.text);
      assert.doesNotMatch(saved.text, /team-secret-key/);

      const settings = await call("/api/map/settings");
      assert.equal(JSON.parse(settings.text).flights.source, "flyitaly");
      assert.equal(JSON.parse(settings.text).flights.refreshSeconds, 10);
      const flights = await call("/api/flights?lat=34&lon=-81&radius=50");
      assert.equal(JSON.parse(flights.text).source, "flyitaly");
      for (const answer of [settings, flights]) assert.doesNotMatch(answer.text, /team-secret-key/);
      assert.ok(asked.every((url) => url.includes("flyitalyadsb.com")));

      status = 429;
      const limited = await call("/api/flights?lat=45&lon=-100&radius=50");
      assert.equal(limited.status, 429);
      assert.equal(JSON.parse(limited.text).error, "flight_limit");
      assert.equal(limited.headers.get("Retry-After"), "120");
    });
  } finally {
    console.error = log;
  }
});

const ring = (lon, lat) => [
  [lon, lat],
  [lon + 0.2, lat],
  [lon + 0.2, lat + 0.2],
  [lon, lat]
];
const storm = (ID, lon, tornado, more = {}) => ({
  geometry: { type: "Polygon", coordinates: [ring(lon, 36)] },
  models: { probtor: { PROB: String(tornado) }, probsevere: { PROB: "60" } },
  properties: { ID, MAXLLAZ: "0.004", MOTION_EAST: "15", MOTION_SOUTH: "-15", MESH: "1.25", ...more }
});

test("storms are shortened to what the map shows, strongest first", () => {
  const storms = shortenStorms({
    features: [storm("weak", -97, 1), storm("strong", -96, 35), storm("spin", -95, 2, { MAXLLAZ: "0.011" }), {}]
  });
  assert.deepEqual(
    storms.map((s) => [s.id, s.level]),
    [
      ["strong", 2],
      ["spin", 1],
      ["weak", 0]
    ]
  );
  const s = storms[0];
  assert.equal(s.toward, 45, "moving east and north");
  assert.equal(s.mph, 47);
  assert.equal(s.tornado, 35);
  assert.equal(rotationLevel(5, 0), 1);
  assert.ok(JSON.stringify(s).length < 450);
});

test("a storm refresh only loads new files, shares one answer, and refuses old data", async () => {
  const name = (t) => {
    const s = new Date(t).toISOString().replace(/[-:]/g, "");
    return `ProbSevere/${s.slice(0, 8)}/MRMS_PROBSEVERE_${s.slice(0, 8)}_${s.slice(9, 15)}.json`;
  };
  const start = Date.UTC(2026, 4, 7, 12, 0);
  const times = Array.from({ length: 31 }, (_, i) => start + i * 2 * MINUTE);
  const files = [];
  const fake = async (url) => {
    if (String(url).includes("list-type")) {
      return new Response(times.map((t) => `<Key>${name(t)}</Key>`).join(""));
    }
    const t = fileTime(String(url));
    files.push(t);
    return Response.json({ features: [storm("a", -97 + (t - start) / (100 * MINUTE), 10)] });
  };
  await withFetch(fake, async () => {
    const rotation = new StormRotation();
    const now = start + 61 * MINUTE;
    const [one, two] = await Promise.all([rotation.get(now), rotation.get(now)]);
    assert.equal(one, two);
    assert.equal(files.length, 6, "the newest file and five for the trail");
    assert.deepEqual(
      one.storms[0].trail.map((p) => p[2]),
      [10, 20, 30, 40, 50]
    );
    assert.ok(one.storms[0].trail[0][0] < one.storms[0].center[0], "the trail is behind the storm");

    await rotation.get(now + MINUTE);
    assert.equal(files.length, 6, "nothing new within 2 minutes");
    await assert.rejects(new StormRotation().get(start + 60 * MINUTE + MAX_AGE_MS + MINUTE), /no current storm file/);
  });
});

test("the tornado list script reads times, ratings and missing ends, and sorts by UTC year", () => {
  const years = parseTornadoList(
    [
      "om,yr,date,time,tz,st,mag,inj,fat,slat,slon,elat,elon,len,wid",
      "1,2024,2024-05-06,21:12:00,3,OK,4,33,2,36.60,-96.50,36.80,-96.00,40.8,1700",
      "2,2024,2024-12-31,22:00:00,3,TX,-9,0,0,32.00,-97.00,0,0,0.1,50",
      "3,2024,2024-06-01,00:00:00,3,TX,1,0,0,0,0,0,0,0.1,50"
    ].join("\n")
  );
  assert.deepEqual([...years.keys()], [2024, 2025]);
  const [big] = years.get(2024);
  assert.equal(big[0] * 1000, Date.UTC(2024, 4, 7, 3, 12));
  assert.deepEqual(big.slice(1), ["OK", 4, 36.6, -96.5, 36.8, -96, 40.8, 1700, 33, 2]);
  const [late] = years.get(2025);
  assert.equal(late[2], -1, "no rating");
  assert.deepEqual(late.slice(5, 7), [32, -97], "no end point: it ends where it starts");
});

test("there is a tornado list for every year, with known totals", () => {
  const read = (year) => JSON.parse(fs.readFileSync(path.join(LISTS, `${year}.json`), "utf8"));
  let total = 0;
  for (let year = 1950; year <= 2025; year++) {
    const rows = read(year);
    total += rows.length;
    assert.ok(
      rows.every((row) => row.length === 11 && new Date(row[0] * 1000).getUTCFullYear() === year),
      `${year} holds only its own rows`
    );
  }
  assert.ok(total > 73_000, `got ${total}`);
  const joplin = read(2011).find((row) => row[10] === 158);
  assert.equal(joplin[2], 5);
  assert.equal(joplin[1], "MO");
});

test("the standalone server sends tornado lists and nothing else from that folder", async () => {
  const ask = (url, method = "GET") =>
    new Promise((resolve) => {
      const headers = {};
      const res = {
        setHeader: (k, v) => (headers[k] = v),
        end: (body) => resolve({ status: res.statusCode, headers, body })
      };
      if (!serveTornadoList({ url, method }, res)) resolve(null);
    });
  const good = await ask("/tornadoes/2011.json");
  assert.equal(good.status, 200);
  assert.match(good.headers["Cache-Control"], /max-age/);
  assert.ok(JSON.parse(good.body).length > 1000);
  assert.equal((await ask("/tornadoes/1949.json")).status, 404);
  for (const url of ["/tornadoes/../../index.html", "/tornadoes/2011.json/x", "/api/health"]) {
    assert.equal(await ask(url), null);
  }
  assert.equal(await ask("/tornadoes/2011.json", "POST"), null);
});
