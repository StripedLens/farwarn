import assert from "node:assert/strict";
import test from "node:test";
import { appStore, freshState, objectStore, readHealth, recordCheck } from "../src/health.js";
import { buildHealthView, publicStatus, verdictFor } from "../src/health-page.js";
import worker, { WeatherCheck } from "../src/index.js";
import { newCollector } from "../src/issues.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";
import { fetchCloudflareRuns, resetCloudflareRunsCache } from "../src/telemetry.js";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const NOW = Date.UTC(2026, 11, 30, 12);
const working = (changes = {}) => ({ ...freshState(NOW - 48 * HOUR), lastCheckAt: NOW - 3 * MIN, ...changes });
const open = (kind, subject = "") => ({ kind, subject, openedAt: NOW - HOUR, lastAt: NOW });
const sam = { uid: "u1", name: "Sam", role: "admin", ways: ["phone"], phones: 1 };
const alex = { uid: "u2", name: "Alex", role: "user", ways: [], phones: 0 };
const page = (options) => buildHealthView({ state: working(), people: [sam], pushReady: true, now: NOW, ...options });

test("public status: ok or problem, and minutes since the last check, and nothing else", () => {
  assert.deepEqual(publicStatus(working(), { now: NOW }), { status: "ok", minutesSinceLastCheck: 3 });
  assert.equal(publicStatus(working({ lastCheckAt: NOW - 20 * MIN }), { now: NOW }).status, "ok");
  assert.equal(publicStatus(working({ lastCheckAt: NOW - 21 * MIN }), { now: NOW }).status, "problem");
  for (const kind of ["push_key_rejected", "alert_not_delivered"]) {
    assert.equal(publicStatus(working({ problems: [open(kind, "u1")] }), { now: NOW }).status, "problem");
    assert.equal(publicStatus(working({ problems: [{ ...open(kind), closedAt: NOW }] }), { now: NOW }).status, "ok");
  }
  assert.equal(publicStatus(working({ problems: [open("slow_check")] }), { now: NOW }).status, "ok");
  assert.deepEqual(publicStatus(null, { now: NOW }), { status: "problem", minutesSinceLastCheck: null });
});

test("public status: saving every 30 minutes isn't mistaken for a stop", () => {
  const state = working({ lastCheckAt: NOW - 45 * MIN });
  assert.equal(publicStatus(state, { now: NOW, saveDelayMs: 30 * MIN }).status, "ok");
  assert.equal(publicStatus(state, { now: NOW }).status, "problem");
});

test("verdict: yes, partly, no and not known, with the reason", () => {
  const ask = (state, people = [sam], pushReady = true) => page({ state, people, pushReady }).verdict;
  assert.equal(ask(working()).answer, "yes");
  assert.equal(ask(null).answer, "unknown");
  assert.equal(ask(working({ lastCheckAt: NOW - HOUR })).answer, "no");
  assert.equal(ask(working({ lastCheckAt: 0 })).answer, "no");
  assert.equal(ask(working({ problems: [open("source_down", "nws")] })).answer, "no");
  assert.equal(ask(working({ problems: [open("push_key_rejected")] })).answer, "no");
  assert.equal(ask(working(), [{ ...sam, ways: [] }], false).answer, "no");
  assert.equal(ask(working(), []).answer, "no");
  assert.equal(ask(working({ problems: [open("last_phone_lost", "u1")] })).answer, "no");

  const partly = ask(working({ problems: [open("source_down", "usgs")] }), [sam, alex]);
  assert.equal(partly.answer, "partly");
  assert.match(partly.reasons.join(" "), /Alex has no working way.*USGS/);
  assert.equal(verdictFor({ state: working(), people: [{ reach: "ok" }], pushReady: true, now: NOW }).answer, "yes");
});

test("people: someone whose last phone stopped can still be reached by email", () => {
  const state = working({ problems: [open("last_phone_lost", "u1")] });
  const [person] = page({ state, people: [{ ...sam, ways: ["phone", "email"] }] }).people;
  assert.deepEqual([person.reach, person.phoneLost], ["ok", true]);
});

test("messages: history from before counting started is included once", () => {
  const at = (hoursAgo, status = "sent", extra = {}) => ({
    type: "dispatch",
    timestamp: NOW - hoursAgo * HOUR,
    scopeUid: "u1",
    channels: [{ channel: "push", status, error: status === "failed" ? "Unregistered" : null }],
    ...extra
  });
  const history = [at(1), at(60), at(70, "failed"), at(80, "sent", { dispatchType: "system" }), at(90, "suppressed")];
  const log = { checks: [], hours: {}, days: { "2026-12-30": { messages: { wanted: 1, sent: 1 } } } };
  const view = page({ history, log });
  const { messages, reasons, series } = view.ranges.week;
  assert.deepEqual([messages.sent, messages.failed, messages.notices, messages.blocked], [2, 1, 1, 1]);
  assert.deepEqual(reasons, { Unregistered: 1 });
  assert.equal(series.length, 7);
  assert.equal(
    series.reduce((sum, s) => sum + s.sent, 0),
    2
  );
  assert.equal(view.people[0].lastSentAt, NOW - HOUR);
});

test("checks: the share finished counts only the time since counting started", () => {
  const state = working({ startedAt: NOW - 10 * HOUR });
  const log = { checks: [], hours: {}, days: { "2026-12-30": { checks: 118, failed: 1 } } };
  const [week] = page({ state, log }).checks.shares;
  assert.deepEqual([week.finished, week.expected], [117, 120]);
  assert.equal(page({ state: null }).checks.shares[0].share, null);
});

test("details by hour are kept for two days, then only the numbers", async () => {
  const store = appStore(new MemoryStorageAdapter());
  const check = (now) =>
    recordCheck({
      checkup: {
        ...newCollector(),
        ranIn: "object",
        ms: 1000,
        startedAt: now,
        sources: { nws: { state: "ok", ms: 5 }, usgs: { state: "down", ms: 5 }, wpc: { ms: 0 } },
        newAlerts: [{ event: "Flood Watch", places: ["a"] }],
        sends: []
      },
      store,
      now,
      sendNotices: async () => ({})
    });
  await check(NOW - 50 * HOUR);
  await check(NOW);
  const { state, log } = await readHealth(store, store, NOW);
  assert.equal(log.hours["2026-12-28T10"].hazards, undefined);
  assert.equal(log.hours["2026-12-28T10"].near, 1);
  assert.deepEqual(log.hours["2026-12-30T12"].hazards, { "Flood Watch": 1 });
  assert.deepEqual(state.sources, { nws: { state: "ok", okAt: NOW }, usgs: { state: "down", okAt: 0 } });
});

function installation({ object = true } = {}) {
  const data = new Map();
  const storage = {
    get: async (k) => structuredClone(data.get(k)),
    put: async (k, v) => void data.set(k, structuredClone(v)),
    delete: async (k) => data.delete(k)
  };
  const env = {
    HAZARD_STORAGE: new MemoryStorageAdapter(),
    ADMIN_API_KEY: "health-page-admin-key",
    calls: []
  };
  const weather = new WeatherCheck({ storage, abort() {} }, env);
  if (object) {
    env.WEATHER_CHECK = {
      idFromName: () => "id",
      get: () => ({
        fetch: (url, init) => {
          env.calls.push(new URL(url).pathname);
          if (env.broken) throw new Error("gone");
          return weather.fetch(new Request(url, init));
        }
      })
    };
  }
  const ask = (path, headers = {}) => worker.fetch(new Request(`https://farwarn.test${path}`, { headers }), env, {});
  return { env, ask, store: objectStore(storage) };
}

test("GET /api/health/status is public, shows two facts, and asks the object once a minute", async () => {
  const { env, ask, store } = installation();
  await store.save("state", { ...freshState(Date.now() - HOUR), lastCheckAt: Date.now() - 2 * MIN });
  const answers = await Promise.all([ask("/api/health/status"), ask("/api/health/status"), ask("/api/health/status")]);
  for (const res of answers) {
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok", minutesSinceLastCheck: 2 });
  }
  assert.deepEqual(env.calls, ["/health"]);
});

test("GET /api/health/status reports a problem when the object is gone and nothing else was saved", async () => {
  const { env, ask } = installation();
  env.broken = true;
  assert.equal((await (await ask("/api/health/status")).json()).status, "problem");
});

test("GET /api/admin/health refuses everyone who isn't an administrator", async () => {
  const { env, ask } = installation();
  assert.ok([401, 403].includes((await ask("/api/admin/health")).status));
  assert.ok([401, 403].includes((await ask("/api/admin/health", { "X-Admin-Key": "wrong" })).status));
  assert.ok(!env.calls.includes("/health"));
});

test("GET /api/admin/health answers administrators, with no addresses, phone numbers or phone tokens", async () => {
  const { env, ask, store } = installation();
  const phone = "secret-phone-token-1234567890";
  await env.HAZARD_STORAGE.put(
    "USER_CONTACTS:system_admin",
    JSON.stringify({ devices: [{ token: phone }], email: { enabled: true, destination: "someone@example.com" } })
  );
  await store.save("state", { ...freshState(Date.now() - HOUR), lastCheckAt: Date.now() - MIN });
  const res = await ask("/api/admin/health", { "X-Admin-Key": env.ADMIN_API_KEY });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.doesNotMatch(text, /secret-phone-token|example\.com/);
  const view = JSON.parse(text);
  assert.equal(view.verdict.answer, "no");
  assert.equal(view.people[0].phones, 1);
  assert.equal(Object.keys(view.ranges).length, 3);
});

test("Cloudflare's run records are added up for FarWarn only, and kept for 5 minutes", async (t) => {
  resetCloudflareRunsCache();
  const account = {
    object: [{ sum: { cpuTime: 50000, exceededCpuErrors: 1, exceededMemoryErrors: 0 } }],
    timer: [
      { scriptName: "region-alerts-worker", status: "success" },
      { scriptName: "other", status: "success" }
    ],
    worker: [
      {
        sum: { requests: 10 },
        quantiles: { cpuTimeP50: 3000 },
        dimensions: { scriptName: "region-alerts-worker", status: "success" }
      },
      {
        sum: { requests: 2 },
        quantiles: { cpuTimeP50: 9000 },
        dimensions: { scriptName: "region-alerts-worker", status: "exceededResources" }
      },
      { sum: { requests: 99 }, quantiles: {}, dimensions: { scriptName: "other", status: "exceededResources" } }
    ]
  };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ data: { viewer: { accounts: [account] } } });
  });
  const env = { CLOUDFLARE_API_TOKEN: "t", CLOUDFLARE_ACCOUNT_ID: "a" };
  const expected = { checks: 1, checkMs: 50, checksCutOff: 1, siteRuns: 12, siteMs: 3, siteCutOff: 2 };
  assert.deepEqual(await fetchCloudflareRuns(env, NOW), expected);
  assert.deepEqual(await fetchCloudflareRuns(env, NOW + MIN), expected);
  assert.equal(calls, 1);
  assert.equal(await fetchCloudflareRuns({}, NOW), null);
  resetCloudflareRunsCache();
});
