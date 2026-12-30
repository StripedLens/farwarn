// server/tests/storm-models.test.js
// Hurricane model tracks must be exactly what the National Hurricane Center's files say, or absent.

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { gzipSync } from "node:zlib";
import {
  buildStormModelFeatures,
  createModelReader,
  refreshStormModels,
  stormFileId
} from "../src/feeds/storm-models.js";
import worker from "../src/index.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";

const NOW = Date.UTC(2026, 8, 24, 21);
const MINUTE = 60_000;
const STORM = { id: "nhc:al092026", name: "Test", basin: "Atlantic", isDisturbance: false };
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

/** A line in the format of NHC's files. */
const line = (run, code, hour, lat, lon, knots, radius = 34) =>
  `AL, 09, ${run}, 03, ${code.padStart(4)}, ${String(hour).padStart(3)}, ${lat}, ${lon}, ${knots}, 1000, XX, ${radius}, NEQ,    0,    0,    0,    0,\n`;

const FILE = [
  line("2026092412", "AVNI", 0, " 250N", " 850W", " 90"),
  line("2026092412", "AVNI", 12, " 260N", " 852W", " 95"),
  line("2026092418", "OFCL", 0, " 255N", " 851W", "100"),
  line("2026092418", "AVNO", 0, " 254N", " 850W", " 80"),
  line("2026092418", "AVNO", 12, " 264N", " 853W", " 85"),
  line("2026092418", "AVNI", 0, " 255N", " 851W", "100"),
  line("2026092418", "AVNI", 0, " 255N", " 851W", "100", 50),
  line("2026092418", "AVNI", 12, " 266N", " 854W", "110"),
  line("2026092418", "AVNI", 24, "   0N", "   0W", "  0"),
  line("2026092418", "AVNI", 36, " 291N", " 849W", "  0"),
  line("2026092418", "HFAI", 0, " 255N", " 851W", "100"),
  line("2026092406", "TVCN", 0, " 240N", " 849W", " 85"),
  line("2026092406", "TVCN", 12, " 250N", " 850W", " 90")
].join("");

const read = (...pieces) => {
  const reader = createModelReader();
  for (const piece of pieces) reader.add(piece);
  return reader.tracks();
};

const memory = () => {
  let value = null;
  return {
    load: async () => structuredClone(value),
    save: async (next) => {
      value = structuredClone(next);
    }
  };
};

test("each model's newest run is read exactly, preferring NHC's adjusted run", () => {
  assert.deepEqual(read(FILE), [
    {
      model: "GFS",
      runAt: Date.UTC(2026, 8, 24, 18),
      points: [
        [0, 25.5, -85.1, 100],
        [12, 26.6, -85.4, 110],
        [36, 29.1, -84.9, null]
      ]
    },
    {
      model: "TVCN",
      runAt: Date.UTC(2026, 8, 24, 6),
      points: [
        [0, 24, -84.9, 85],
        [12, 25, -85, 90]
      ]
    }
  ]);
});

test("reading in pieces gives the same result, and a line without its end is never used", () => {
  const whole = read(FILE);
  for (const size of [1, 7, 100]) {
    const pieces = FILE.match(new RegExp(`[\\s\\S]{1,${size}}`, "g"));
    assert.deepEqual(read(...pieces), whole);
  }
  // Cut inside a longitude: "854W" must not become another position
  const cut = FILE.slice(0, FILE.indexOf(" 854W") + 3);
  assert.deepEqual(read(cut).find((t) => t.model === "GFS")?.runAt, Date.UTC(2026, 8, 24, 18));
  assert.deepEqual(read(cut).find((t) => t.model === "GFS")?.points[0], [0, 25.4, -85, 80]);
});

test("old runs are hidden, and models without data are not made up", () => {
  const saved = { al092026: read(FILE) };
  const features = buildStormModelFeatures([STORM], saved, NOW);
  assert.deepEqual(
    features.map((f) => f.properties.model),
    ["GFS"]
  );
  assert.equal(features[0].properties.cycleTime, "2026-09-24T18:00:00.000Z");
  assert.deepEqual(features[0].geometry.coordinates, [
    [-85.1, 25.5],
    [-85.4, 26.6],
    [-84.9, 29.1]
  ]);
  assert.equal(features[0].properties.points[1].windMph, 127);
  assert.equal(features[0].properties.points[2].windMph, null);
  assert.deepEqual(buildStormModelFeatures([STORM], null, NOW), []);
  assert.deepEqual(buildStormModelFeatures([{ ...STORM, id: "nhc:al102026" }], saved, NOW), []);
});

test("a track over the date line stays in one piece", () => {
  const file = [
    line("2026092418", "AVNI", 0, " 200N", "1790W", "100"),
    line("2026092418", "AVNI", 12, " 210N", "1795E", "100"),
    line("2026092418", "AVNI", 24, " 220N", "1770E", "100")
  ].join("");
  const [feature] = buildStormModelFeatures([STORM], { al092026: read(file) }, NOW);
  assert.deepEqual(
    feature.geometry.coordinates.map(([lon]) => lon),
    [-179, -180.5, -183]
  );
});

test("only named storms from NHC have a file", () => {
  assert.equal(stormFileId(STORM), "al092026");
  assert.equal(stormFileId({ id: "nhc:EP052026" }), "ep052026");
  assert.equal(stormFileId({ ...STORM, isDisturbance: true }), null);
  assert.equal(stormFileId({ id: "nhc:../../x" }), null);
  assert.equal(stormFileId(null), null);
});

test("files are read every 30 minutes only if changed, and a bad reply keeps the last good tracks", async () => {
  const storage = new MemoryStorageAdapter();
  const kept = memory();
  const asked = [];
  let reply = () => new Response(gzipSync(FILE), { headers: { etag: '"one"' } });
  globalThis.fetch = async (url, options) => {
    asked.push({ url: String(url), version: new Headers(options?.headers).get("if-none-match") });
    return reply();
  };
  const refresh = (minutes, storms = [STORM]) =>
    refreshStormModels({ storms, storage, kept, now: NOW + minutes * MINUTE });
  const saved = () => storage.get("STORM_MODELS", "json");

  await refresh(0, []);
  assert.equal(asked.length, 0, "Nothing is requested without a storm");
  assert.equal(await saved(), null);

  await refresh(0);
  assert.equal(asked[0].url, "https://ftp.nhc.noaa.gov/atcf/aid_public/aal092026.dat.gz");
  const good = await saved();
  assert.deepEqual(good, { al092026: read(FILE) });

  await refresh(5);
  assert.equal(asked.length, 1, "Not asked again within 30 minutes");

  reply = () => new Response(null, { status: 304 });
  await refresh(30);
  assert.equal(asked[1].version, '"one"');

  const half = gzipSync(FILE);
  const bad = [
    () => new Response("busy", { status: 503 }),
    () => new Response(half.subarray(0, half.length / 2), { headers: { etag: '"two"' } }),
    () => new Response("<html>not a file</html>", { headers: { etag: '"three"' } }),
    () => Promise.reject(new Error("offline"))
  ];
  for (const [i, broken] of bad.entries()) {
    reply = broken;
    await refresh(60 + i * 30);
    assert.deepEqual(await saved(), good, `Bad reply ${i + 1} changes nothing`);
    assert.equal(asked.at(-1).version, '"one"', "A bad reply is not remembered as a version");
  }

  await refresh(300, []);
  assert.deepEqual(await saved(), {}, "Tracks go when the storm does");
});

test("at most two files are read in one check, and the rest follow", async () => {
  const storage = new MemoryStorageAdapter();
  const kept = memory();
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url).match(/a(al\d+)\.dat/)[1]);
    return new Response(gzipSync(FILE));
  };
  const storms = [1, 2, 3, 4, 5].map((n) => ({ ...STORM, id: `nhc:al0${n}2026` }));
  for (const [i, total] of [2, 4, 5, 5].entries()) {
    await refreshStormModels({ storms, storage, kept, now: NOW + i * 5 * MINUTE });
    assert.equal(asked.length, total);
  }
  assert.equal(new Set(asked).size, 5);
});

test("GET /api/storms/spaghetti sends what was saved and asks no one else", async () => {
  const storage = new MemoryStorageAdapter();
  const recent = new Date(Date.now() - 3 * 60 * MINUTE).toISOString().replace(/\D/g, "").slice(0, 10);
  const file = line(recent, "HCCA", 0, " 250N", " 850W", "100") + line(recent, "HCCA", 12, " 260N", " 851W", "100");
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({ tropicalStorms: [STORM, { id: "nhc:two:at:al90", isDisturbance: true }] })
  );
  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "test_admin_key" };
  globalThis.fetch = async (url) => assert.fail(`Unexpected request to ${url}`);
  const get = async (query = "") => {
    const request = new Request(`http://localhost/api/storms/spaghetti${query}`, {
      headers: { "x-admin-key": "test_admin_key" }
    });
    return (await worker.fetch(request, env, {})).json();
  };

  const empty = await get();
  assert.equal(empty.stormCount, 1);
  assert.deepEqual(empty.features, [], "No lines are made up when there is no data");

  await storage.put("STORM_MODELS", JSON.stringify({ al092026: read(file) }));
  const body = await get();
  assert.equal(body.provider, "nhc");
  assert.equal(body.features.length, 1);
  assert.equal(body.features[0].properties.model, "HCCA");
  assert.equal(body.features[0].properties.stormName, "Test");
  assert.equal((await get("?storm=test")).features.length, 1);
  assert.equal((await get("?storm=other")).features.length, 0);
});
