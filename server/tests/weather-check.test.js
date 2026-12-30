import assert from "node:assert/strict";
import test from "node:test";
import { getAlertsCacheVersions } from "../src/alerts-cache.js";
import worker, { WeatherCheck } from "../src/index.js";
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
