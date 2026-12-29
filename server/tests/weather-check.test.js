import assert from "node:assert/strict";
import test from "node:test";
import worker, { WeatherCheck } from "../src/index.js";
import { KvStorageAdapter } from "../src/storage/kv.js";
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

test("weather check: a stuck object restarts itself and the Worker takes over", async () => {
  let aborted = 0;
  const object = makeObject(never, { abort: () => aborted++ });
  object.startedAt = Date.now() - STUCK_CHECK_MS - 1;
  let runs = 0;
  const res = await startWeatherCheck({}, { WEATHER_CHECK: bind(object) }, async () => {
    runs++;
  });
  assert.equal(aborted, 1);
  assert.equal(runs, 1);
  assert.equal(res.ranIn, "worker");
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
