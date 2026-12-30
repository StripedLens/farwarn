import assert from "node:assert/strict";
import test from "node:test";
import worker, { WeatherCheck } from "../src/index.js";
import { collectInto, newCollector } from "../src/issues.js";
import { newerList, objectSentLists } from "../src/sent-lists.js";

const HOUR = 3600000;
const LIST = "USER_DISPATCH_STATE:u1";

function memoryBox(values = new Map()) {
  return {
    values,
    broken: false,
    async get(key) {
      if (this.broken) throw new Error("storage broken");
      return structuredClone(values.get(key));
    },
    async put(key, value) {
      if (this.broken) throw new Error("storage broken");
      values.set(key, structuredClone(value));
    },
    async delete(key) {
      return values.delete(key);
    }
  };
}

/** One person, one location and the National Weather Service, with KV and the object both under the test's control. */
function setUp(t, { registry = true, hurricanes = false } = {}) {
  const kv = new Map();
  const box = memoryBox();
  const world = { kv, box, kvFull: false, objectDown: false, warnings: [], sent: [] };
  const only = Object.fromEntries(
    ["usgs", "nhc", "nifc", "spc", "airnow", "space", "tides", "ipaws", "wpc", "tsunami", "ndbc"].map((id) => [
      id,
      { enabled: false }
    ])
  );
  const channels = Object.fromEntries(
    ["push", "telegram", "whatsapp", "signal"]
      .map((id) => [id, { enabled: false }])
      .concat([
        [
          "email",
          { enabled: true, provider: "resend", from: "a@example.com", apiKey: "re_test", recipients: "p@example.com" }
        ]
      ])
  );
  if (hurricanes) only.nhc = { enabled: true, intervalMinutes: 5 };
  const save = (key, value) => kv.set(key, JSON.stringify(value));
  save("SYSTEM_CONFIG", { feeds: { nws: { enabled: true }, ...only }, quietHours: { enabled: false }, channels });
  if (registry) {
    const prefs = {
      quietHours: { enabled: false },
      feeds: { nws: { enabled: true } },
      channels: { ...channels, email: { enabled: true, recipients: "p@example.com" } }
    };
    const user = { uid: "u1", email: "p@example.com", role: "user", status: "approved", prefs };
    save("USERS_REGISTRY", { u1: user });
    save("USER:u1", user);
  }
  const place = {
    id: "F1",
    name: "Site",
    state: "SC",
    zoneUgc: "SCZ007",
    countyFips: "SCC083",
    lat: 34.95,
    lon: -81.93
  };
  save("FACILITY_REGISTRY", [registry ? { ...place, ownerUid: "u1", groupId: "default:u1" } : place]);

  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "log", () => {});
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const address = String(url);
    if (address.includes("api.weather.gov")) {
      const features = world.warnings.map((n) => ({
        id: `https://api.weather.gov/alerts/urn:oid:TEST${n}`,
        properties: {
          id: `urn:oid:TEST${n}`,
          event: n % 2 ? "Tornado Warning" : "Flash Flood Warning",
          severity: "Extreme",
          headline: `Warning ${n}`,
          expires: new Date(Date.now() + 2 * HOUR).toISOString(),
          geocode: { UGC: ["SCZ007"] },
          parameters: { VTEC: [`/O.NEW.KGSP.${n % 2 ? "TO" : "FF"}.W.00${n}.261119T1200Z-261119T1400Z/`] }
        }
      }));
      return Response.json({ features });
    }
    if (address.includes("nhc.noaa.gov")) {
      if (world.nhcDown) return new Response("", { status: 503 });
      if (!address.includes("CurrentStorms")) return new Response("<rss></rss>");
      const storm = { id: "al052027", name: "Test", classification: "HU", intensity: "90", latitudeNumeric: 33.5 };
      return Response.json({
        activeStorms: world.storm ? [{ ...storm, longitudeNumeric: -79.5, movementDir: 315 }] : []
      });
    }
    if (address.includes("api.resend.com")) {
      world.sent.push(JSON.parse(options.body).subject);
      return Response.json({ id: "ok" });
    }
    return Response.json({});
  });

  const env = {
    APP_URL: "https://alerts.example.com",
    HAZARD_KV: {
      get: async (key, type) => {
        const value = kv.get(key);
        return value === undefined ? null : type === "json" ? JSON.parse(value) : value;
      },
      put: async (key, value) => {
        if (world.kvFull) throw new Error("KV put() limit exceeded for the day.");
        kv.set(key, String(value));
      },
      delete: async (key) => void kv.delete(key),
      list: async () => ({ keys: [], list_complete: true })
    }
  };
  // A new object for every check, so only what was saved is remembered
  world.fresh = true;
  let object = null;
  env.WEATHER_CHECK = {
    idFromName: (name) => name,
    get: () => ({
      fetch: async (url, init) => {
        if (world.objectDown) throw new Error("object down");
        if (!object || world.fresh) object = new WeatherCheck({ storage: box, abort() {} }, env);
        return object.fetch(new Request(url, init));
      }
    })
  };
  /** Runs a check and returns the subjects of the weather messages it sent. */
  world.check = async (...warnings) => {
    world.warnings = warnings;
    world.sent = [];
    await worker.scheduled({}, env, {});
    return world.sent.filter((subject) => /Tornado|Flood|Hurricane/.test(subject));
  };
  return world;
}

for (const registry of [true, false]) {
  const who = registry ? "a signed-in person" : "an install without accounts";
  test(`sent lists: with KV out of saves, each alert and each ending is sent once (${who})`, async (t) => {
    const world = setUp(t, { registry });
    assert.deepEqual(await world.check(), []);
    world.kvFull = true;

    assert.equal((await world.check(1)).length, 1, "a new alert goes out");
    for (let i = 0; i < 3; i++) assert.deepEqual(await world.check(1), [], "and isn't repeated");
    const second = await world.check(1, 2);
    assert.equal(second.length, 1, "only the second alert is new");
    assert.match(second[0], /Flood/);
    const ended = await world.check(2);
    assert.equal(ended.length, 1, "the first alert's ending goes out");
    assert.match(ended[0], /CANCELLED|ALL-CLEAR/);
    for (let i = 0; i < 3; i++) assert.deepEqual(await world.check(2), [], "and isn't repeated");

    world.kvFull = false;
    assert.deepEqual(await world.check(2), [], "nothing repeats when saves work again");
  });
}

test("sent lists: with KV out of saves, a storm doesn't end and start again when its source is down", async (t) => {
  const world = setUp(t, { hurricanes: true });
  assert.deepEqual(await world.check(), []);
  world.kvFull = true;
  world.storm = true;
  assert.equal((await world.check()).length, 1);
  world.nhcDown = true;
  assert.deepEqual(await world.check(), []);
  assert.deepEqual(await world.check(), []);
  assert.equal(world.box.values.get("sent:alerts:0").includes('"consecutiveFailures":2'), true, "failures are counted");
  world.nhcDown = false;
  assert.deepEqual(await world.check(), []);
  world.storm = false;
  assert.equal((await world.check()).length, 1, "the real ending goes out");
});

test("sent lists: the object saves nobody's list to KV", async (t) => {
  const world = setUp(t);
  await world.check(1);
  await world.check();
  assert.equal(world.kv.has(LIST), false);
  assert.ok(world.box.values.get("sent:user:u1") >= 1);
});

test("sent lists: the first check after the update uses the lists already in KV", async (t) => {
  const world = setUp(t);
  world.objectDown = true;
  assert.equal((await world.check(1)).length, 1);
  assert.ok(world.kv.has(LIST), "the Worker saves to KV");
  world.objectDown = false;
  assert.deepEqual(await world.check(1), []);
  assert.equal((await world.check()).length, 1, "and the ending still goes out");
  assert.deepEqual(await world.check(), []);
});

test("sent lists: an install without accounts still uses its older per-alert records", async (t) => {
  const world = setUp(t, { registry: false });
  world.objectDown = true;
  assert.equal((await world.check(1)).length, 1);
  const recordKeys = () => [...world.kv.keys()].filter((key) => key.startsWith("ALERT_RECORD:"));
  assert.ok(recordKeys().length > 0);
  // Only the per-alert records are left, as in versions that saved nothing else
  world.kv.delete("HAZARD_DISPATCH_STATE");
  world.objectDown = false;
  assert.deepEqual(await world.check(1), []);
  const before = recordKeys().length;
  assert.equal((await world.check(1, 2)).length, 1);
  assert.equal(recordKeys().length, before, "the object adds none");
});

test("sent lists: the object uses what the backup sent while it was down", async (t) => {
  const world = setUp(t);
  assert.equal((await world.check(1)).length, 1);
  world.objectDown = true;
  // The backup can't see the object's list, so it may repeat an active alert, but only once
  assert.equal((await world.check(1)).length, 1);
  assert.deepEqual(await world.check(1), []);
  assert.equal((await world.check(1, 2)).length, 1);
  world.objectDown = false;
  assert.deepEqual(await world.check(1, 2), []);
  assert.equal((await world.check(2)).length, 1, "the ending goes out once");
  assert.deepEqual(await world.check(2), []);
});

test("sent lists: broken object storage never stops an alert, and doesn't repeat it while the object stays up", async (t) => {
  const world = setUp(t);
  await world.check();
  world.fresh = false;
  await world.check();
  world.box.broken = true;
  assert.equal((await world.check(1)).length, 1);
  assert.deepEqual(await world.check(1), []);
  world.box.broken = false;
  assert.deepEqual(await world.check(1), []);
});

test("sent lists: large lists are split, shrink cleanly, and problems are reported", async () => {
  const box = memoryBox();
  const lists = objectSentLists(box);
  const big = { alerts: ["é".repeat(2_000_000)], lastUpdated: 1 };
  await lists.save("alerts", big);
  assert.equal(box.values.get("sent:alerts"), 3);
  for (const value of box.values.values()) assert.ok(String(value).length * 2 < 2 * 1024 * 1024);
  assert.deepEqual(await objectSentLists(box).load("alerts"), big);
  await lists.save("alerts", { alerts: [], lastUpdated: 2 });
  assert.deepEqual(await objectSentLists(box).load("alerts"), { alerts: [], lastUpdated: 2 });
  assert.equal(await lists.load("user:nobody"), null);

  box.broken = true;
  const collector = newCollector();
  const warn = console.warn;
  console.warn = () => {};
  try {
    await collectInto(collector, async () => {
      assert.equal(await objectSentLists(box).load("alerts"), null);
      await lists.save("alerts", { alerts: [1], lastUpdated: 3 });
    });
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(collector.issues.map((i) => i.kind).sort(), ["read_failed", "save_failed"]);
  assert.deepEqual(await lists.load("alerts"), { alerts: [1], lastUpdated: 3 });
});

test("sent lists: the newer copy wins, and the object's wins a tie", () => {
  const at = (lastUpdated) => ({ lastUpdated });
  const [older, newer] = [at(1), at(2)];
  assert.equal(newerList(older, newer), newer);
  assert.equal(newerList(newer, older), newer);
  assert.equal(newerList(older, at(1)), older);
  assert.equal(newerList(older, {}), older);
  assert.equal(newerList(null, older), older);
  assert.equal(newerList(undefined, null), null);
});
