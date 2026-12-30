import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import {
  addToInbox,
  appStore,
  buildNotice,
  dueNotices,
  freshState,
  mergeTotals,
  objectStore,
  PROBLEMS,
  recordCheck,
  totalsFor
} from "../src/health.js";
import worker, { WeatherCheck } from "../src/index.js";
import { collectInto, newCollector, reportFixed, reportIssue } from "../src/issues.js";
import { KvStorageAdapter } from "../src/storage/kv.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 30, 12);

/** Runs checks one after another against real rules, collecting the notices that would be sent. */
function installation({ store = appStore(new MemoryStorageAdapter()), reachable = true } = {}) {
  const box = { notices: [], state: null, reachable, store };
  box.check = async (minute, { issues = [], fixed = [], ...rest } = {}, options = {}) => {
    const now = T0 + minute * MIN;
    const checkup = {
      ...newCollector(),
      ranIn: "object",
      ms: 2000,
      startedAt: now,
      sources: {},
      newAlerts: [],
      sends: []
    };
    Object.assign(checkup, rest);
    checkup.issues = issues.map((i) => ({ subject: "", count: 1, at: now, ...i }));
    checkup.fixed = fixed;
    const before = box.notices.length;
    box.state = await recordCheck({
      checkup,
      store,
      now,
      // Most tests jump ahead in time, so only the missed check tests use the real interval
      checkEveryMs: 1000 * 24 * 60 * MIN,
      sendNotices: async (due) => {
        if (!box.reachable) return { started: false, fixed: false };
        for (const group of ["started", "fixed"]) {
          if (due[group].length > 0) {
            box.notices.push({ group, ...buildNotice(due[group], (p) => p.subject || "", group === "fixed") });
          }
        }
        return { started: true, fixed: true };
      },
      ...options
    });
    return box.notices.slice(before).map((n) => `${n.group}: ${n.event}`);
  };
  return box;
}

const range = (from, to, step = 5) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

// Each row: what the check reports, which minutes stay silent, when the notice comes, and what ends it
const RIGHT_AWAY = [
  ["check_failed", { error: "boom" }, "Weather Check Failed"],
  ["check_cut_off", { issues: [{ kind: "check_cut_off" }] }, "Weather Check Cut Off"],
  ["alert_not_delivered", { issues: [{ kind: "alert_not_delivered", subject: "u1" }] }, "Alert Not Delivered"],
  ["save_failed", { issues: [{ kind: "save_failed" }] }, "FarWarn Can't Save Data"]
];

for (const [kind, report, event] of RIGHT_AWAY) {
  test(`notices: ${kind} is told right away, once, and again when it's over`, async () => {
    const app = installation();
    assert.deepEqual(await app.check(0), []);
    assert.deepEqual(await app.check(5, report), [`started: ${event}`]);
    assert.deepEqual(await app.check(10, report), [], "no repeat while it lasts");
    for (const m of range(15, 35)) assert.deepEqual(await app.check(m), [], `minute ${m}`);
    assert.deepEqual(await app.check(40), [`fixed: Fixed: ${event}`]);
    assert.deepEqual(await app.check(45), []);
  });
}

test("notices: a rejected messaging key and a lost last phone last until a message gets through", async () => {
  for (const [kind, subject, event] of [
    ["push_key_rejected", "", "Phone Messaging Key Rejected"],
    ["last_phone_lost", "u1", "Phone Stopped Receiving"]
  ]) {
    const app = installation();
    assert.deepEqual(await app.check(0, { issues: [{ kind, subject }] }), [`started: ${event}`]);
    for (const m of range(5, 120)) assert.deepEqual(await app.check(m), []);
    assert.deepEqual(await app.check(125, { fixed: [{ kind, subject }] }), [`fixed: Fixed: ${event}`]);
  }
});

test("notices: the backup running checks and slow checks are told after 3 in a row, not 2", async () => {
  for (const [report, event] of [
    [{ ranIn: "worker", objectError: "HTTP 500" }, "Backup Checks In Use"],
    [{ ms: 61000 }, "Weather Checks Slow"]
  ]) {
    const app = installation();
    assert.deepEqual(await app.check(0, report), []);
    assert.deepEqual(await app.check(5, report), []);
    assert.deepEqual(await app.check(10), [], "a good check starts the count again");
    assert.deepEqual(await app.check(15, report), []);
    assert.deepEqual(await app.check(20, report), []);
    assert.deepEqual(await app.check(25, report), [`started: ${event}`]);
    assert.deepEqual(await app.check(30, report), []);
    assert.deepEqual(await app.check(35), [`fixed: Fixed: ${event}`]);
  }
});

test("notices: a cut-off check covered by the backup is told as cut off, not as a failed object", async () => {
  const app = installation();
  const cut = { ranIn: "worker", objectError: "HTTP 500", cutOff: true, issues: [{ kind: "check_cut_off" }] };
  assert.deepEqual(await app.check(0, cut), ["started: Weather Check Cut Off"]);
  for (const m of [5, 10, 15]) assert.deepEqual(await app.check(m, cut), []);
});

test("notices: sources, incomplete data and missing zone codes wait for their time limit", async () => {
  for (const [kind, subject, after, event] of [
    ["source_down", "nws", 10, "Weather Source Down: NWS"],
    ["source_down", "usgs", 20, "Weather Source Down: USGS"],
    ["source_partial", "nhc", 30, "Weather Source Incomplete: NHC"],
    ["zone_missing", "fac1", 0, "Location Missing Weather Zone"]
  ]) {
    const app = installation();
    const limit = after || 24 * 60;
    const issue = { kind, subject, ...(after ? { after: after * MIN } : {}) };
    for (const m of range(0, limit - 5)) assert.deepEqual(await app.check(m, { issues: [issue] }), [], `${kind} ${m}`);
    assert.deepEqual(await app.check(limit, { issues: [issue] }), [`started: ${event}`]);
    const end = kind === "zone_missing" ? {} : { fixed: [{ kind, subject }] };
    assert.deepEqual(await app.check(limit + 5, end), [`fixed: Fixed: ${event}`]);
  }
});

test("notices: website errors, sign-ins and storage need enough failures close together", async () => {
  for (const [kind, needed, spreadMinutes, event] of [
    ["site_error", 5, 15, "Website Errors"],
    ["auth_rejected", 20, 60, "Many Rejected Sign-ins"],
    ["save_throttled", 3, 15, "Saves Being Refused"],
    ["read_failed", 5, 15, "FarWarn Can't Read Data"]
  ]) {
    const app = installation();
    assert.deepEqual(await app.check(0, { issues: [{ kind, count: needed - 1 }] }), []);
    assert.deepEqual(await app.check(spreadMinutes, { issues: [{ kind, count: 1 }] }), [], "too far apart");
    assert.deepEqual(await app.check(spreadMinutes + 5, { issues: [{ kind, count: needed - 1 }] }), [
      `started: ${event}`
    ]);
    const quietFrom = spreadMinutes + 10;
    let ended = [];
    for (const m of range(quietFrom, quietFrom + spreadMinutes + 5)) ended = ended.concat(await app.check(m));
    assert.deepEqual(ended, [`fixed: Fixed: ${event}`]);
  }
});

test("notices: 39 web requests in a check is fine and 40 is told", async () => {
  const app = installation();
  assert.deepEqual(await app.check(0, { webRequests: 39 }), []);
  assert.deepEqual(await app.check(5, { webRequests: 40 }), ["started: Web Request Limit Close"]);
  assert.deepEqual(await app.check(10, { webRequests: 12 }), ["fixed: Fixed: Web Request Limit Close"]);
});

test("notices: a Cloudflare allowance is told at 80%, by name, and read only every 30 minutes", async () => {
  const app = installation();
  let used = 799;
  let reads = 0;
  const options = {
    readAllowances: async () => {
      reads++;
      return [
        { name: "saves", used, limit: 1000 },
        { name: "reads", used: 5, limit: 100000 }
      ];
    }
  };
  assert.deepEqual(await app.check(0, {}, options), []);
  used = 800;
  assert.deepEqual(await app.check(5, {}, options), []);
  assert.equal(reads, 1);
  assert.deepEqual(await app.check(30, {}, options), ["started: Cloudflare Allowance Low: saves"]);
  used = 3;
  assert.deepEqual(await app.check(60, {}, options), ["fixed: Fixed: Cloudflare Allowance Low: saves"]);
  const failing = { readAllowances: async () => Promise.reject(new Error("offline")) };
  assert.deepEqual(await app.check(90, {}, failing), [], "not being able to read them is harmless");
});

test("notices: missed checks are told once, after the fact, with no fixed notice", async () => {
  const app = installation();
  const often = { checkEveryMs: 5 * MIN };
  await app.check(0, {}, often);
  assert.deepEqual(await app.check(12, {}, often), [], "12 minutes is one late check");
  assert.deepEqual(await app.check(52, {}, often), ["started: Weather Checks Stopped"]);
  assert.match(app.notices[0].summaryText, /40 minutes/);
  for (const m of [57, 62]) assert.deepEqual(await app.check(m, {}, often), []);
});

test("notices: a longer check interval isn't mistaken for missed checks", async () => {
  const app = installation();
  await app.check(0, {}, { checkEveryMs: 15 * MIN });
  assert.deepEqual(await app.check(15, {}, { checkEveryMs: 15 * MIN }), []);
});

test("notices: a lasting problem gets one reminder a day", async () => {
  const app = installation();
  const report = { issues: [{ kind: "source_down", subject: "nws" }] };
  const sent = [];
  for (const m of range(0, 49 * 60)) sent.push(...(await app.check(m, report)));
  assert.equal(sent.length, 3);
  assert.match(app.notices[0].title, /^⚠️ Weather Source Down: NWS$/);
  assert.match(app.notices[1].title, /Still happening/);
});

test("notices: several problems become one message", async () => {
  const app = installation();
  const issues = [
    { kind: "save_failed", detail: "disk full" },
    { kind: "alert_not_delivered", subject: "u1" }
  ];
  assert.deepEqual(await app.check(0, { issues }), ["started: Several FarWarn Problems"]);
  assert.match(app.notices[0].summaryText, /^• .*\n• /);
});

test("notices: one that reaches nobody is tried again, then only hourly", async () => {
  const app = installation({ reachable: false });
  const report = { issues: [{ kind: "push_key_rejected" }] };
  for (const m of [0, 5, 10]) await app.check(m, report);
  assert.equal(app.state.problems[0].tries, 3);
  app.reachable = true;
  assert.deepEqual(await app.check(15, report), []);
  assert.deepEqual(await app.check(70, report), ["started: Phone Messaging Key Rejected"]);
});

test("notices: a check that stopped early doesn't clear what it never looked at", async () => {
  const app = installation();
  const zone = { issues: [{ kind: "zone_missing", subject: "fac1" }] };
  await app.check(0, zone);
  await app.check(5, { error: "stopped" });
  assert.ok(app.state.tracks["zone_missing|fac1"]);
  await app.check(10);
  assert.equal(app.state.tracks["zone_missing|fac1"], undefined);
});

test("notices: turning a source off closes its problem without a message", async () => {
  const app = installation();
  await app.check(0, { issues: [{ kind: "source_down", subject: "usgs" }] });
  assert.deepEqual(await app.check(5, { fixed: [{ kind: "source_down", subject: "usgs", quietly: true }] }), []);
  assert.ok(app.state.problems[0].closedAt);
});

test("notices: a replaced phone closes the lost phone problem", async () => {
  const app = installation();
  await app.check(0, { issues: [{ kind: "last_phone_lost", subject: "u1", mark: "abc" }] });
  assert.deepEqual(await app.check(5, {}, { stillApplies: async (p) => p.mark === "abc" }), []);
  assert.deepEqual(await app.check(10, {}, { stillApplies: async () => false }), [
    "fixed: Fixed: Phone Stopped Receiving"
  ]);
});

test("notices: every kind of problem has its own name and complete wording", () => {
  const seen = new Set();
  for (const [kind, rule] of Object.entries(PROBLEMS)) {
    const p = { kind, subject: "nws", detail: "5", count: 3 };
    const event = rule.event(p);
    assert.ok(!seen.has(event), event);
    seen.add(event);
    for (const text of [rule.text(p, "Sam"), rule.once ? "Fine." : rule.fixed(p, "Sam")]) {
      assert.ok(text.endsWith(".") || text.endsWith("5"), text);
      assert.doesNotMatch(text, /undefined|null/);
    }
  }
});

// --- Privacy ---

test("privacy: keys, phone tokens, emails and phone numbers are never saved", async () => {
  const mem = new MemoryStorageAdapter();
  const app = installation({ store: appStore(mem) });
  const token = `${"a".repeat(30)}:${"b".repeat(80)}`;
  const detail = `failed for sam@example.com +1 (555) 123-4567 Bearer abcdef1234567890 password=hunter2 ${token}`;
  const issues = addToInbox([], [{ kind: "alert_not_delivered", subject: "u1", detail }]);
  await app.check(0, { issues: [...issues, { kind: "save_failed", detail }] });
  const saved = JSON.stringify([...mem.store.values()]);
  assert.doesNotMatch(saved, /sam@example|123-4567|abcdef123|hunter2|bbbbbb/);
});

test("inbox: unknown kinds are dropped, repeats are added together and the size is limited", () => {
  let inbox = addToInbox([], [{ kind: "nonsense" }, null, { kind: "site_error" }, { kind: "site_error", count: 4 }]);
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].count, 5);
  inbox = addToInbox(
    [],
    range(1, 500, 1).map((n) => ({ kind: "alert_not_delivered", subject: `u${n}` }))
  );
  assert.equal(inbox.length, 100);
});

// --- Totals ---

test("totals: checks add up, and 'max' numbers keep the largest", () => {
  const merged = mergeTotals({ a: 1, maxMs: 9, x: { ok: 1 } }, { a: 2, maxMs: 4, x: { ok: 1, down: 1 } });
  assert.deepEqual(merged, { a: 3, maxMs: 9, x: { ok: 2, down: 1 } });
  const t = totalsFor({
    ranIn: "object",
    ms: 1500,
    leadMs: [90 * 1000],
    newAlerts: [{ event: "Flood Warning", places: ["f1", "f2"] }],
    sends: [
      { channels: [{ channel: "push", status: "sent" }] },
      { channels: [{ channel: "push", status: "failed", error: "HTTP 500" }] },
      { channels: [{ channel: "push", status: "suppressed" }] },
      { notice: true, channels: [{ channel: "push", status: "sent" }] }
    ]
  });
  assert.deepEqual(t.messages, {
    wanted: 3,
    blocked: 1,
    sent: 1,
    failed: 1,
    notices: 1,
    channels: { push: { sent: 1, failed: 1 } }
  });
  assert.deepEqual(t.lead, { 2: 1 });
  assert.deepEqual(t.places, { f1: 1, f2: 1 });
});

test("totals: old checks, hours and days are dropped", async () => {
  const store = appStore(new MemoryStorageAdapter());
  const app = installation({ store });
  await app.check(0);
  await app.check(3 * 24 * 60);
  let log = await store.load("log");
  assert.equal(log.checks.length, 1);
  assert.equal(Object.keys(log.hours).length, 2);
  await app.check(400 * 24 * 60);
  log = await store.load("log");
  assert.equal(Object.keys(log.hours).length, 1);
  assert.equal(Object.keys(log.days).length, 1);
});

test("totals: a year of busy days fits the object's 2 MB limit for one value", () => {
  const names = range(1, 60, 1).map((n) => `${n} ${"x".repeat(200)}`);
  const busy = {
    ranIn: "object",
    issues: Object.keys(PROBLEMS).map((kind) => ({ kind })),
    sources: Object.fromEntries(range(1, 10, 1).map((n) => [`source${n}`, { state: "ok", ms: 12345 }])),
    newAlerts: names.map((n) => ({ event: n, places: [n] })),
    sends: names.map((n) => ({ channels: [{ channel: "push", status: "failed", error: n }] }))
  };
  const day = mergeTotals(mergeTotals({}, totalsFor(busy)), totalsFor(busy));
  const days = Object.fromEntries(range(1, 366, 1).map((n) => [`2026-${1000 + n}`, day]));
  assert.ok(JSON.stringify(days).length < 1.9e6, `${JSON.stringify(days).length} bytes`);
});

test("storage: Cloudflare KV is saved to every 30 minutes, or at once when a problem starts or ends", async () => {
  const writes = [];
  const data = new Map();
  const kv = {
    get: async (k, type) => (data.has(k) ? (type === "json" ? JSON.parse(data.get(k)) : data.get(k)) : null),
    put: async (k, v) => {
      writes.push(k);
      data.set(k, v);
    },
    delete: async (k) => data.delete(k)
  };
  const app = installation({ store: appStore(new KvStorageAdapter(kv), { isKv: true }) });
  const options = { key: kv };
  await app.check(0, {}, options);
  assert.equal(writes.length, 2);
  for (const m of [5, 10, 15, 20, 25]) await app.check(m, {}, options);
  assert.equal(writes.length, 2);
  await app.check(30, {}, options);
  assert.equal(writes.length, 4);
  assert.equal(JSON.parse(data.get("HEALTH:log")).checks.length, 7, "checks between saves are kept");
  await app.check(35, { issues: [{ kind: "save_failed" }] }, options);
  assert.equal(writes.length, 6);
});

// --- The real check ---

function fakeObjectStorage(data = new Map()) {
  return {
    data,
    get: async (k) => structuredClone(data.get(k)),
    put: async (k, v) => void data.set(k, structuredClone(v)),
    delete: async (k) => data.delete(k)
  };
}

function bind(object) {
  const paths = [];
  return {
    paths,
    idFromName: (n) => n,
    get: () => ({
      fetch: async (url, init) => {
        paths.push(new URL(url).pathname);
        return object.fetch(new Request(url, init));
      }
    })
  };
}

async function withQuietSources(fn) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ features: [] }), { status: 200 });
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("object: a check leaves a record, and a leftover mark is reported as cut off", async () => {
  await withQuietSources(async () => {
    const storage = fakeObjectStorage();
    const env = { HAZARD_STORAGE: new MemoryStorageAdapter() };
    env.WEATHER_CHECK = bind(new WeatherCheck({ storage }, env));
    await worker.scheduled({}, env, {});
    assert.equal(storage.data.has("health:running"), false);
    assert.equal(storage.data.get("health:checks").length, 1);
    assert.equal(storage.data.get("health:checks")[0].in, "object");
    assert.equal(storage.data.get("health:state").problems.length, 0);

    storage.data.set("health:running", Date.now() - 5 * MIN);
    await worker.scheduled({}, env, {});
    assert.equal(storage.data.get("health:state").problems[0].kind, "check_cut_off");
    assert.equal(storage.data.has("health:running"), false);
  });
});

test("object: a check the backup ran is recorded there, and as cut off when one was left unfinished", async () => {
  await withQuietSources(async () => {
    const storage = fakeObjectStorage();
    const env = { HAZARD_STORAGE: new MemoryStorageAdapter() };
    const object = new WeatherCheck({ storage }, env);
    let killed = false;
    env.WEATHER_CHECK = bind({
      fetch: async (request) => {
        if (new URL(request.url).pathname !== "/run") return object.fetch(request);
        if (killed) storage.data.set("health:running", Date.now());
        throw new Error("exceeded CPU");
      }
    });
    await worker.scheduled({}, env, {});
    assert.deepEqual(env.WEATHER_CHECK.paths, ["/run", "/run", "/record"]);
    assert.equal(storage.data.get("health:checks")[0].in, "worker");
    assert.equal(storage.data.get("health:state").tracks.object_failed.row, 1);
    killed = true;
    await worker.scheduled({}, env, {});
    assert.equal(storage.data.get("health:state").problems[0].kind, "check_cut_off");
  });
});

test("object: what the Worker saved while the object was gone is taken over when it's back", async () => {
  await withQuietSources(async () => {
    const mem = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: mem };
    env.WEATHER_CHECK = bind({ fetch: async () => Promise.reject(new Error("gone")) });
    for (let i = 0; i < 3; i++) await worker.scheduled({}, env, {});
    assert.equal((await mem.get("HEALTH:state", "json")).problems[0].kind, "object_failed");

    const storage = fakeObjectStorage();
    env.WEATHER_CHECK = bind(new WeatherCheck({ storage }, env));
    await worker.scheduled({}, env, {});
    assert.equal(await mem.get("HEALTH:state"), null);
    assert.equal(storage.data.get("health:checks").length, 4);
    const [problem] = storage.data.get("health:state").problems;
    assert.equal(problem.kind, "object_failed");
    assert.ok(problem.closedAt, "one good check in the object ends it");
  });
});

test("website: errors reach the object, and a flood is held back", async () => {
  const storage = fakeObjectStorage();
  const env = { ADMIN_API_KEY: "right-key", HAZARD_STORAGE: new MemoryStorageAdapter() };
  env.WEATHER_CHECK = bind(new WeatherCheck({ storage }, env));
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  for (let i = 0; i < 4; i++) {
    const res = await worker.fetch(
      new Request("https://x.test/api/config", {
        headers: { "X-Admin-Key": "wrong-key", "CF-Connecting-IP": `10.0.0.${i}` }
      }),
      env,
      ctx
    );
    assert.equal(res.status, 401);
  }
  await Promise.all(waits);
  assert.deepEqual(env.WEATHER_CHECK.paths, ["/issues"]);
  assert.equal(storage.data.get("health:inbox")[0].kind, "auth_rejected");
  assert.doesNotMatch(JSON.stringify([...storage.data]), /wrong-key|10\.0\.0/);
});

test("alerts still go out when every part of the health storage is broken", async () => {
  const realFetch = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.telegram.org")) {
      sent.push(JSON.parse(init.body).text);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    const features = String(url).includes("api.weather.gov/alerts")
      ? [
          {
            id: "urn:oid:1",
            properties: {
              id: "urn:oid:1",
              event: "Tornado Warning",
              severity: "Extreme",
              sent: new Date(Date.now() - 90000).toISOString(),
              expires: new Date(Date.now() + 3600000).toISOString(),
              geocode: { SAME: ["048453"], UGC: ["TXC453"] }
            }
          }
        ]
      : [];
    return new Response(JSON.stringify({ features }), { status: 200 });
  };
  const install = () => {
    const mem = new MemoryStorageAdapter({
      SYSTEM_DISPATCHERS: JSON.stringify({ version: 1, telegram: { enabled: true, botToken: "123:abc" } }),
      "USER_CONTACTS:system_admin": JSON.stringify({ telegram: { enabled: true, destination: "chat" } }),
      FACILITY_REGISTRY: JSON.stringify([
        { id: "f1", name: "Austin", state: "TX", lat: 30.27, lon: -97.74, countyFips: "TXC453", zoneUgc: "TXZ192" }
      ])
    });
    return { HAZARD_STORAGE: mem };
  };
  try {
    const broken = async () => Promise.reject(new Error("storage is broken"));
    const env = install();
    env.WEATHER_CHECK = bind(new WeatherCheck({ storage: { get: broken, put: broken, delete: broken } }, env));
    await worker.scheduled({}, env, {});
    assert.equal(sent.filter((t) => t.includes("Tornado Warning")).length, 1);
    assert.deepEqual(env.WEATHER_CHECK.paths, ["/run"], "a broken record must not run the check twice");

    sent.length = 0;
    const plain = install();
    const put = plain.HAZARD_STORAGE.put.bind(plain.HAZARD_STORAGE);
    plain.HAZARD_STORAGE.put = (k, v) => (k.startsWith("HEALTH:") ? broken() : put(k, v));
    await worker.scheduled({}, plain, {});
    assert.equal(sent.filter((t) => t.includes("Tornado Warning")).length, 1);

    sent.length = 0;
    const working = install();
    const storage = fakeObjectStorage();
    working.WEATHER_CHECK = bind(new WeatherCheck({ storage }, working));
    await worker.scheduled({}, working, {});
    const [day] = Object.values(storage.data.get("health:days"));
    assert.equal(day.near, 1);
    assert.equal(day.messages.sent, 1);
    assert.equal(day.hazards["Tornado Warning"] ?? day.hazards["Tornado Warning - Radar"], 1);
    assert.equal(day.leadCount, 1);
    assert.ok(day.webRequests > 0 && day.maxWebRequests < 50);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("reports made outside a check or request are ignored, and repeats are counted", () => {
  reportIssue("site_error");
  const collector = newCollector();
  collectInto(collector, () => {
    reportIssue("site_error");
    reportIssue("site_error");
    reportFixed("source_down", "nws");
  });
  assert.equal(collector.issues[0].count, 2);
  assert.equal(collector.fixed.length, 1);
  assert.deepEqual(dueNotices(freshState(T0), T0), { started: [], fixed: [] });
});

test("object storage: totals are saved in separate parts", async () => {
  const storage = fakeObjectStorage();
  const store = objectStore(storage);
  await store.save("log", { checks: [{ at: 1 }], hours: { a: { n: 1 } }, days: {} });
  assert.deepEqual([...storage.data.keys()], ["health:checks", "health:hours", "health:days"]);
  assert.deepEqual(await store.load("log"), { checks: [{ at: 1 }], hours: { a: { n: 1 } }, days: {} });
});

/** One administrator with a phone, a tornado warning at their location, and a pretend Google that answers `reply`. */
async function checkWithPhone(reply, { token = "t".repeat(40), quietHours = { enabled: false }, storage } = {}) {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" }
  });
  const admin = { uid: "a1", name: "Sam", email: "sam@example.com", role: "admin", status: "approved" };
  const mem = new MemoryStorageAdapter({
    USERS_REGISTRY: JSON.stringify({ a1: admin }),
    "USER:a1": JSON.stringify(admin),
    "USER_ALERTS:a1": JSON.stringify({ quietHours }),
    "USER_CONTACTS:a1": JSON.stringify({ devices: [{ token, platform: "android" }] }),
    FACILITY_REGISTRY: JSON.stringify([
      { id: "f1", name: "Austin", state: "TX", lat: 30.27, lon: -97.74, countyFips: "TXC453", zoneUgc: "TXZ192" }
    ])
  });
  const env = {
    HAZARD_STORAGE: mem,
    FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: "p", client_email: "c@p.test", private_key: privateKey })
  };
  env.WEATHER_CHECK = bind(new WeatherCheck({ storage }, env));
  const messages = [];
  const realFetch = globalThis.fetch;
  globalThis.__DISPATCH_RETRY_BACKOFF_MS = 0;
  globalThis.fetch = async (url, init) => {
    const address = String(url);
    if (address.includes("oauth2.googleapis.com")) {
      return reply.token ? reply.token() : Response.json({ access_token: "x" });
    }
    if (address.includes("fcm.googleapis.com")) {
      messages.push(JSON.parse(init.body).message);
      return reply.send();
    }
    const now = Date.now();
    const properties = {
      id: "urn:oid:1",
      event: "Tornado Warning",
      severity: "Extreme",
      sent: new Date(now).toISOString(),
      expires: new Date(now + 3600000).toISOString(),
      geocode: { SAME: ["048453"], UGC: ["TXC453"] }
    };
    const features = address.includes("api.weather.gov/alerts") ? [{ id: "urn:oid:1", properties }] : [];
    return Response.json({ features });
  };
  try {
    await worker.scheduled({}, env, {});
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.__DISPATCH_RETRY_BACKOFF_MS;
  }
  return { messages, kinds: storage.data.get("health:state").problems.map((p) => p.kind), saved: storage.data };
}

test("phones: a dead last phone, a rejected key and a Google outage are told apart", async () => {
  const dead = () => new Response("UNREGISTERED", { status: 404 });
  const lost = await checkWithPhone({ send: dead }, { storage: fakeObjectStorage() });
  // The alert is held until a phone works again, so it isn't also reported as undelivered
  assert.deepEqual(lost.kinds, ["last_phone_lost"]);
  assert.doesNotMatch(JSON.stringify([...lost.saved]), /tttttttt|sam@example/);

  const refused = { token: () => new Response("invalid_grant", { status: 400 }), send: dead };
  const key = await checkWithPhone(refused, { storage: fakeObjectStorage() });
  assert.deepEqual(key.kinds.sort(), ["alert_not_delivered", "push_key_rejected"]);

  const outage = await checkWithPhone(
    { send: () => new Response("busy", { status: 503 }) },
    { storage: fakeObjectStorage() }
  );
  assert.deepEqual(outage.kinds, ["alert_not_delivered"]);

  const fine = await checkWithPhone({ send: () => Response.json({ name: "ok" }) }, { storage: fakeObjectStorage() });
  assert.deepEqual(fine.kinds, []);
  assert.equal(fine.messages.length, 1);
});

test("phones: notices use the standard level and say what is wrong, and quiet hours still make them silent", async () => {
  const allDay = { enabled: true, startTime: "00:00", endTime: "23:59", bypassLevels: ["critical"] };
  for (const [quietHours, level] of [
    [{ enabled: false }, "standard"],
    [allDay, "subtle"]
  ]) {
    const storage = fakeObjectStorage(new Map([["health:running", 1]]));
    const { messages } = await checkWithPhone({ send: () => Response.json({ name: "ok" }) }, { storage, quietHours });
    const notice = messages.find((m) => m.data.src === "system");
    assert.equal(notice.data.tier, level);
    assert.equal(notice.notification.title, "Weather Check Cut Off");
    assert.match(notice.notification.body, /^A weather check was cut off/);
  }
});
