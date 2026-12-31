import assert from "node:assert/strict";
import test from "node:test";
import {
  catchUpMessage,
  hasNoPhone,
  holdAlerts,
  markRefused,
  noteRefusals,
  phoneMark,
  phoneState
} from "../src/dispatch/held-alerts.js";
import { sendFcmTieredDeviceNotification } from "../src/dispatch/fcm.js";
import { addSends } from "../src/health.js";
import worker, { WeatherCheck } from "../src/index.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Phone tokens shorter than real ones are refused by the website. */
const OLD = "old".padEnd(40, "-");
const NEW = "new".padEnd(40, "-");
const PHONE_A = "a".padEnd(40, "-");
const PHONE_B = "b".padEnd(40, "-");
const START = Date.parse("2026-12-30T12:00:00Z");
const EVENTS = { 1: "Tornado Warning", 2: "Flash Flood Warning", 3: "Severe Thunderstorm Warning", 4: "Flood Warning" };

let account;
async function serviceAccount() {
  if (account) return account;
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const key = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  const label = "PRIVATE KEY";
  account = JSON.stringify({
    project_id: "held-test",
    client_email: "test@held-test.iam.gserviceaccount.com",
    private_key: `-----BEGIN ${label}-----\n${key.match(/.{1,64}/g).join("\n")}\n-----END ${label}-----\n`
  });
  return account;
}

/** One person with a location, checks run in the object, and a Google that can refuse phones. */
async function setUp(t, { email = false, role = "user" } = {}) {
  const kv = new Map();
  const values = new Map();
  const world = {
    kv,
    values,
    warnings: [],
    refuse: new Set(),
    broken: false,
    sent: [],
    emails: 0,
    tries: [],
    now: START
  };
  t.mock.timers.enable({ apis: ["Date"], now: START });
  const off = ["usgs", "nhc", "nifc", "spc", "airnow", "space", "tides", "ipaws", "wpc", "tsunami", "ndbc"];
  const channels = {
    push: { enabled: true },
    telegram: { enabled: false },
    whatsapp: { enabled: false },
    signal: { enabled: false },
    email: email
      ? { enabled: true, provider: "resend", from: "a@example.com", apiKey: "re_test", recipients: "p@example.com" }
      : { enabled: false }
  };
  const save = (key, value) => kv.set(key, JSON.stringify(value));
  save("SYSTEM_CONFIG", {
    feeds: { nws: { enabled: true }, ...Object.fromEntries(off.map((id) => [id, { enabled: false }])) },
    quietHours: { enabled: false },
    channels
  });
  const user = {
    uid: "u1",
    email: "p@example.com",
    role,
    status: "approved",
    prefs: { quietHours: { enabled: false }, feeds: { nws: { enabled: true } }, channels }
  };
  save("USERS_REGISTRY", { u1: user });
  save("USER:u1", user);
  save("FACILITY_REGISTRY", [
    {
      id: "F1",
      name: "Main Office",
      state: "SC",
      zoneUgc: "SCZ007",
      countyFips: "SCC083",
      lat: 34.95,
      lon: -81.93,
      ownerUid: "u1",
      groupId: "default:u1"
    }
  ]);

  for (const level of ["warn", "error", "log"]) t.mock.method(console, level, () => {});
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const address = String(url);
    if (address.includes("api.weather.gov")) {
      const features = world.warnings.map((n) => ({
        id: `https://api.weather.gov/alerts/urn:oid:TEST${n}`,
        properties: {
          id: `urn:oid:TEST${n}`,
          event: EVENTS[n],
          severity: "Extreme",
          headline: `Warning ${n}`,
          effective: new Date(START).toISOString(),
          expires: new Date(START + 48 * HOUR).toISOString(),
          geocode: { UGC: ["SCZ007"] },
          parameters: { VTEC: [`/O.NEW.KGSP.${["TO", "FF", "SV", "FL"][n - 1]}.W.00${n}.261230T1200Z-270101T1200Z/`] }
        }
      }));
      return Response.json({ features });
    }
    if (address.includes("oauth2.googleapis.com")) return Response.json({ access_token: "t", expires_in: 3600 });
    if (address.includes("api.resend.com")) {
      world.emails++;
      return Response.json({ id: "ok" });
    }
    if (address.includes("fcm.googleapis.com")) {
      const { message } = JSON.parse(options.body);
      world.tries.push(message.token || `topic:${message.topic}`);
      if (world.broken) return Response.json({ error: { status: "NOT_FOUND", message: "Project" } }, { status: 404 });
      if (world.refuse.has(message.token)) {
        return Response.json({ error: { details: [{ errorCode: "UNREGISTERED" }] } }, { status: 404 });
      }
      world.sent.push(message);
      return Response.json({ name: "ok" });
    }
    return Response.json({});
  });

  const env = {
    APP_URL: "https://alerts.example.com",
    ALLOW_TEST_TOKENS: "true",
    FIREBASE_SERVICE_ACCOUNT: await serviceAccount(),
    HAZARD_KV: {
      get: async (key, type) => {
        const value = kv.get(key);
        return value === undefined ? null : type === "json" ? JSON.parse(value) : value;
      },
      put: async (key, value) => void kv.set(key, String(value)),
      delete: async (key) => void kv.delete(key),
      list: async () => ({ keys: [], list_complete: true })
    }
  };
  const storage = {
    get: async (key) => structuredClone(values.get(key)),
    put: async (key, value) => void values.set(key, structuredClone(value)),
    delete: async (key) => values.delete(key)
  };
  // A new object every time, so only what was saved is remembered
  env.WEATHER_CHECK = {
    idFromName: (name) => name,
    get: () => ({
      fetch: async (url, init) => new WeatherCheck({ storage, abort() {} }, env).fetch(new Request(url, init))
    })
  };

  world.request = async (method, path, body, status = 200) => {
    const headers = { Authorization: "Bearer test:u1:p@example.com", "Content-Type": "application/json" };
    const init = { method, headers, body: body && JSON.stringify(body) };
    const res = await worker.fetch(new Request(`https://alerts.example.com${path}`, init), env, { waitUntil() {} });
    assert.equal(res.status, status, `${method} ${path}`);
    return res.json();
  };
  world.connect = (token, deviceName = "Pixel") =>
    world.request("POST", "/api/devices/register", { token, platform: "android", deviceName });
  /** Runs a check five minutes later and returns the titles sent to phones. */
  world.check = async (warnings, later = 5 * MINUTE) => {
    world.now += later;
    t.mock.timers.setTime(world.now);
    Object.assign(world, { warnings, sent: [], tries: [], emails: 0 });
    await worker.scheduled({}, env, {});
    return world.sent.map((m) => m.notification?.title || m.data.title);
  };
  world.history = () => JSON.parse(kv.get("NOTIFICATION_HISTORY") || "{}").entries || [];
  world.waiting = () => world.history().filter((e) => e.channels.some((c) => c.reason === "Waiting for a phone"));
  world.phones = async () => (await world.request("GET", "/api/me/contacts")).contacts.devices;
  return world;
}

test("held alerts: a refused phone isn't sent to, and gets every active alert when it reconnects", async (t) => {
  const world = await setUp(t);
  await world.connect(OLD);
  await world.check([]);
  world.refuse.add(OLD);
  assert.deepEqual(await world.check([1]), []);
  assert.deepEqual(world.tries, [OLD]);
  assert.equal((await world.phones())[0].notReceiving, true);
  await world.check([1, 2]);
  await world.check([1, 2]);
  assert.deepEqual(world.tries, [], "a refused phone isn't tried at every check");
  assert.equal(world.waiting().length, 2, "history shows each held alert once");

  const answer = await world.connect(NEW);
  assert.equal(answer.count, 1, "the old entry is replaced");
  await world.check([1, 2]);
  assert.equal(world.sent.length, 1);
  assert.match(JSON.stringify(world.sent[0]), /TEST1.*TEST2|Tornado.*Flood/);
  assert.deepEqual(await world.check([1, 2]), [], "and they are sent once");
});

test("device names: a chosen name is kept apart from the registered one", async (t) => {
  const world = await setUp(t);
  const register = (token, deviceName, name) =>
    world.request("POST", "/api/devices/register", { token, platform: "android", deviceName, name });
  const patch = (token, body, status) =>
    world.request("PATCH", `/api/devices/${encodeURIComponent(token)}`, body, status);
  const only = async () => (await world.phones())[0];

  await register(PHONE_A, "samsung SM-S918U");
  const { updatedAt } = await only();
  t.mock.timers.setTime(START + MINUTE);
  assert.equal((await patch(PHONE_A, { name: "  Truck\n phone " })).device.name, "Truck phone");
  assert.deepEqual(await only(), {
    token: PHONE_A,
    platform: "android",
    deviceName: "samsung SM-S918U",
    name: "Truck phone",
    enabled: true,
    updatedAt
  });

  // Connecting again, from an old or new app version, keeps the name and a muted phone stays muted
  await patch(PHONE_A, { enabled: false });
  await register(PHONE_A, "samsung SM-S918U");
  await register(PHONE_A, "samsung SM-S918U", "Name still on the phone");
  assert.equal((await only()).name, "Truck phone");
  assert.equal((await only()).enabled, false);

  assert.equal((await patch(PHONE_A, { name: "x".repeat(80), enabled: true })).device.name.length, 64);
  assert.equal((await only()).enabled, true);
  await patch(PHONE_A, { name: " " });
  assert.equal("name" in (await only()), false);
  await register(PHONE_A, "samsung SM-S918U", "Name still on the phone");
  assert.equal("name" in (await only()), false, "a name cleared on the website stays cleared");

  assert.equal((await patch(PHONE_A, {}, 400)).error, "invalid_payload");
  assert.equal((await patch(PHONE_A, { name: 5 }, 400)).error, "invalid_payload");
  assert.equal((await patch(PHONE_B, { name: "Someone else's" }, 404)).error, "device_not_found");
});

test("device names: a name set in an older app version carries over once, and to a new registration", async (t) => {
  const world = await setUp(t);
  const register = (token, deviceName, name) =>
    world.request("POST", "/api/devices/register", { token, platform: "android", deviceName, name });
  await register(OLD, "Truck phone");
  await register(OLD, "samsung SM-S918U", "Truck phone");
  assert.equal((await world.phones())[0].name, "Truck phone");
  assert.equal((await world.phones())[0].deviceName, "samsung SM-S918U");

  await world.request("PATCH", `/api/devices/${OLD}`, { name: "Work truck" });
  await world.check([]);
  world.refuse.add(OLD);
  await world.check([1]);
  await register(NEW, "samsung SM-S918U", "Truck phone");
  const phones = await world.phones();
  assert.equal(phones.length, 1);
  assert.equal(phones[0].token, NEW);
  assert.equal(phones[0].name, "Work truck");
});

test("held alerts: ones that ended come in a single quiet message, after active alerts", async (t) => {
  const world = await setUp(t);
  await world.connect(OLD);
  await world.check([]);
  world.refuse.add(OLD);
  await world.check([1, 2, 3]);
  await world.check([3]);
  await world.check([3]);
  await world.connect(NEW);
  const titles = await world.check([3]);
  assert.equal(titles.length, 2);
  assert.match(titles[0], /Severe Thunderstorm/);
  assert.equal(titles[1], "2 alerts ended while your phone was disconnected");
  const { notification, android, data } = world.sent[1];
  assert.match(notification.body, /Tornado Warning.* \(Main Office, /);
  assert.match(notification.body, /Flash Flood Warning/);
  assert.equal(android.notification.channel_id, "tier_subtle_silent_none_0_none_0_0");
  assert.equal(android.priority, "NORMAL");
  assert.equal(android.ttl, "86400s");
  assert.equal(data.dtype, "ended");
  assert.deepEqual(await world.check([3]), [], "sent once");
  const ending = await world.check([]);
  assert.equal(ending.length, 1, "an alert that was delivered still gets its own ending");
  assert.doesNotMatch(ending[0], /disconnected/);
});

test("held alerts: a catch-up message that fails is tried again", async (t) => {
  const world = await setUp(t);
  await world.connect(OLD);
  await world.check([]);
  world.refuse.add(OLD);
  await world.check([1]);
  await world.check([]);
  await world.connect(NEW);
  world.broken = true;
  assert.deepEqual(await world.check([]), []);
  assert.deepEqual(world.tries, [NEW]);
  world.broken = false;
  assert.deepEqual(await world.check([]), ["1 alert ended while your phone was disconnected"]);
  assert.deepEqual(await world.check([]), []);
});

test("held alerts: the ending of a delivered alert waits too", async (t) => {
  const world = await setUp(t);
  await world.connect(OLD);
  await world.check([]);
  assert.equal((await world.check([1])).length, 1);
  world.refuse.add(OLD);
  await world.check([]);
  await world.check([]);
  await world.connect(NEW);
  assert.deepEqual(await world.check([]), ["1 alert ended while your phone was disconnected"]);
});

test("held alerts: a refused phone is tried again after a day, in case Google was wrong", async (t) => {
  const world = await setUp(t);
  await world.connect(OLD);
  await world.check([]);
  world.refuse.add(OLD);
  await world.check([1]);
  world.refuse.clear();
  assert.deepEqual(await world.check([1], 23 * HOUR), []);
  assert.equal((await world.check([1], 2 * HOUR)).length, 1);
  assert.equal((await world.phones())[0].notReceiving, undefined);
});

test("held alerts: a general Google error marks nobody's phone, and the alert is retried", async (t) => {
  const world = await setUp(t);
  await world.connect(NEW);
  await world.check([]);
  world.broken = true;
  await world.check([1]);
  assert.equal((await world.phones())[0].notReceiving, undefined);
  assert.equal(world.waiting().length, 0);
  world.broken = false;
  assert.equal((await world.check([1])).length, 1);
});

test("held alerts: with one working phone, nothing is held", async (t) => {
  const world = await setUp(t);
  await world.connect(PHONE_A, "Phone A");
  await world.connect(PHONE_B, "Phone B");
  await world.check([]);
  world.refuse.add(PHONE_A);
  assert.equal((await world.check([1])).length, 1);
  await world.check([1, 2]);
  assert.deepEqual(world.tries, [PHONE_B]);
  assert.equal(world.waiting().length, 0);
  await world.connect(NEW, "Phone A");
  assert.deepEqual(await world.check([1, 2]), [], "a phone that missed nothing the other got isn't sent repeats");
});

test("held alerts: an email that got through means the alert isn't held", async (t) => {
  const world = await setUp(t, { email: true });
  await world.check([1]);
  assert.equal(world.emails, 1);
  assert.deepEqual(world.tries, [], "nothing goes to a channel no phone listens to");
  const [entry] = world.history().filter((e) => e.type === "dispatch");
  assert.equal(entry.status, "sent");
  await world.connect(NEW);
  assert.deepEqual(await world.check([1]), []);
});

test("held alerts: someone's first phone gets what is active, without a catch-up message", async (t) => {
  const world = await setUp(t);
  await world.check([1, 2]);
  await world.check([2]);
  await world.connect(NEW);
  const titles = await world.check([2]);
  assert.equal(titles.length, 1);
  assert.match(titles[0], /Flood/);
  assert.deepEqual(await world.check([2]), []);
});

test("held alerts: the app is told when its registration was refused", async (t) => {
  const world = await setUp(t);
  assert.equal((await world.connect(OLD)).refused, false);
  await world.check([]);
  world.refuse.add(OLD);
  await world.check([1]);
  assert.equal((await world.connect(OLD)).refused, true);
  const saved = JSON.parse(world.kv.get("USER_CONTACTS:u1")).devices;
  assert.equal(JSON.stringify(saved).includes("notReceiving"), false, "refusals aren't saved in contact settings");
  const answer = await world.connect(NEW);
  assert.deepEqual([answer.count, answer.refused], [1, false], "its new registration replaces the refused one");
});

test("held alerts: a phone that refuses an administrator notice isn't tried again", async (t) => {
  const world = await setUp(t, { role: "admin" });
  await world.connect(PHONE_A, "Phone A");
  await world.connect(PHONE_B, "Phone B");
  await world.check([]);
  world.refuse.add(PHONE_A);
  world.values.set("health:running", 1);
  assert.deepEqual(await world.check([]), ["Weather Check Cut Off"]);
  assert.deepEqual(world.tries.sort(), [PHONE_A, PHONE_B].sort());
  const off = (await world.phones()).filter((d) => d.notReceiving).map((d) => d.deviceName);
  assert.deepEqual(off, ["Phone A"]);
  assert.equal((await world.check([1])).length, 1);
  assert.deepEqual(world.tries, [PHONE_B]);
});

test("held alerts: only a refusal of the phone itself counts", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    String(url).includes("oauth2")
      ? Response.json({ access_token: "t", expires_in: 3600 })
      : Response.json({ error: { status: "NOT_FOUND" } }, { status: 404 })
  );
  const result = await sendFcmTieredDeviceNotification(JSON.parse(await serviceAccount()), { token: "x" }, {}, {});
  assert.equal(result.unregistered, false);
  assert.equal(hasNoPhone([{ channel: "fcm", success: false, results: [result] }]), false);
  assert.equal(hasNoPhone([{ channel: "fcm", waiting: true }]), true);
  assert.equal(
    hasNoPhone([
      { channel: "fcm", waiting: true },
      { channel: "email", success: true }
    ]),
    false
  );
  assert.equal(hasNoPhone([{ channel: "email", success: false }]), false);
  assert.equal(hasNoPhone([{ channel: "fcm", skipped: true }]), false);
});

test("held alerts: registering again clears a refusal", async () => {
  const state = phoneState();
  const mark = await phoneMark("x");
  noteRefusals(
    state,
    [{ channel: "fcm", results: [{ token: "x", unregistered: true }] }],
    new Map([["x", mark]]),
    START
  );
  const at = (ms) => [{ token: "x", updatedAt: new Date(ms).toISOString() }];
  assert.equal((await markRefused(at(START - 1), state.refused))[0].notReceiving, true);
  assert.equal((await markRefused(at(START + 1), state.refused))[0].notReceiving, undefined);
});

test("held alerts: the catch-up message names the five most serious and stays short", () => {
  const state = phoneState();
  const places = new Map(Array.from({ length: 9 }, (_, i) => [`F${i}`, { name: `Location ${i}` }]));
  const item = (i, severity, name = "Alert") => ({
    alert: { id: `a${i}`, event: `${name} ${i}`, severity, effective: new Date(START).toISOString() },
    affectedFacilityIds: [`F${i}`],
    dispatchType: "all-clear"
  });
  holdAlerts(
    state,
    Array.from({ length: 9 }, (_, i) => item(i, i > 6 ? "Extreme" : "Minor")),
    places,
    START + HOUR
  );
  const short = catchUpMessage(state, "America/New_York");
  assert.equal(short.title, "9 alerts ended while your phone was disconnected");
  assert.match(short.body, /^Alert [78] \(Location [78]/);
  assert.match(short.body, /and \d more$/);
  assert.ok(short.body.length <= 300);

  const long = phoneState();
  const wordy = Array.from({ length: 9 }, (_, i) => item(i, "Severe", "Hazardous Seas Warning ".repeat(3)));
  holdAlerts(long, wordy, places, START + HOUR);
  const { body } = catchUpMessage(long, "America/New_York");
  assert.ok(body.length <= 300);
  assert.match(body, /and \d more$/);
});

test("held alerts: waiting isn't counted as sent or held by settings, but an email beside it is", () => {
  const waiting = { channel: "push", status: "suppressed", reason: "Waiting for a phone" };
  const totals = { reasons: {} };
  addSends(totals, [{ channels: [waiting] }, { channels: [waiting, { channel: "email", status: "sent" }] }]);
  assert.deepEqual([totals.messages.wanted, totals.messages.blocked, totals.messages.sent], [1, 0, 1]);
});

test("held alerts: alert ending while in phones.held writes no spurious record, sends no All-Clear, appears in catch-up, and is never sent as active", async (t) => {
  const world = await setUp(t);
  await world.connect(OLD);
  await world.check([]);
  world.refuse.add(OLD);

  // Check 1: Warning starts while phone is refused -> held, no active record written
  assert.deepEqual(await world.check([1]), []);
  const stateWhileHeld = world.values.get("user:u1") || JSON.parse(world.kv.get("USER_DISPATCH_STATE:u1") || "{}");
  assert.equal(Object.keys(stateWhileHeld.records || {}).length, 0, "Held alert must not write an active record");

  // Check 2: Warning ends while still held -> no spurious resolved record, no All-Clear
  assert.deepEqual(await world.check([], 10 * MINUTE), [], "Ended held alert must send no All-Clear");
  const stateAfterEnd = world.values.get("user:u1") || JSON.parse(world.kv.get("USER_DISPATCH_STATE:u1") || "{}");
  assert.equal(
    Object.keys(stateAfterEnd.records || {}).length,
    0,
    "Ended held alert must not write a spurious resolved record"
  );

  // Check 3: Phone returns -> delivers quiet catch-up message only, never sends the ended alert as active
  await world.connect(NEW);
  const catchUpTitles = await world.check([], 10 * MINUTE);
  assert.equal(catchUpTitles.length, 1);
  assert.equal(world.sent[0].data.tag, "catch_up");
  assert.match(world.sent[0].notification.body, /Tornado Warning/);

  // Check 4: Subsequent poll sends nothing
  assert.deepEqual(await world.check([], 10 * MINUTE), [], "Ended held alert must never be sent later as active");
});
