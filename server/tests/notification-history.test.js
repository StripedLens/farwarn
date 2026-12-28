// server/tests/notification-history.test.js
// Tests for persistent 7-day notification delivery history across SQLite, KV,
// dispatcher outcomes (sent/failed/suppressed), secret scrubbing, and GET /api/notifications/history.

import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

import worker from "../src/index.js";
import { SqliteStorageAdapter } from "../src/storage/sqlite.js";
import { KvStorageAdapter } from "../src/storage/kv.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";
import { dispatchMultiChannel, dispatchBatchMultiChannel } from "../src/dispatch/dispatcher.js";
import {
  NOTIFICATION_HISTORY_KEY,
  HISTORY_MAX_ENTRIES,
  HISTORY_RETENTION_MS,
  sanitizeHistoryError,
  buildDispatchHistoryEntry,
  buildResolutionHistoryEntry,
  appendNotificationHistory,
  readNotificationHistoryEntries,
  queryNotificationHistory
} from "../src/dispatch/history.js";

function createMockKvBinding() {
  const store = new Map();
  const puts = [];
  return {
    store,
    puts,
    async get(key, type = "text") {
      const entry = store.get(key);
      if (!entry) return null;
      if (type === "json") return JSON.parse(entry.value);
      return entry.value;
    },
    async put(key, value, options = {}) {
      puts.push({ key, value, options });
      store.set(key, { value, options });
    },
    async delete(key) {
      store.delete(key);
    },
    async list({ prefix = "" } = {}) {
      const keys = [];
      for (const k of store.keys()) {
        if (k.startsWith(prefix)) keys.push({ name: k });
      }
      return { keys };
    }
  };
}

test("sanitizeHistoryError strips secrets, tokens, emails, phone numbers, and truncates long errors", () => {
  const raw = [
    "Telegram API HTTP 401: https://api.telegram.org/bot123456789:AAH_secret_bot_token_12345/sendMessage",
    "Authorization: Bearer ya29.super-secret-oauth-token-99999",
    "jwt=eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyMSJ9.signaturepart12345",
    "smtp://ops_user:SuperSecretPass@relay.example.com",
    "api_key=sk_live_1234567890abcdef",
    "recipient operator.team@example.org phone +1 (512) 555-0199"
  ].join(" | ");

  const clean = sanitizeHistoryError(raw, 400);
  assert.ok(clean, "sanitized error should be non-empty");
  assert.ok(!clean.includes("AAH_secret_bot_token"), "must strip Telegram bot token");
  assert.ok(!clean.includes("ya29.super-secret"), "must strip Bearer token");
  assert.ok(!clean.includes("eyJhbGciOiJSUzI1NiJ9"), "must strip JWT");
  assert.ok(!clean.includes("SuperSecretPass"), "must strip URL password");
  assert.ok(!clean.includes("sk_live_1234567890"), "must strip api_key");
  assert.ok(!clean.includes("operator.team@example.org"), "must strip email address");
  assert.ok(!clean.includes("555-0199"), "must strip phone number");

  const truncated = sanitizeHistoryError(`SMTP 535 ${"x".repeat(300)}`, 80);
  assert.ok(truncated.length <= 80, "must enforce max length");
  assert.ok(truncated.endsWith("…"), "truncated error should end with ellipsis");
});

test("Bounded ring buffer enforces 500-entry cap and 7-day retention on both SqliteStorageAdapter and KvStorageAdapter", async () => {
  const now = Date.UTC(2026, 11, 23, 18, 0, 0);

  // 1. SQLite adapter
  const db = new DatabaseSync(":memory:");
  const sqlite = new SqliteStorageAdapter(db);

  const expiredEntry = buildResolutionHistoryEntry({
    alertId: "old-1",
    event: "Old Wind Advisory",
    resolutionType: "expired",
    resolvedAt: now - HISTORY_RETENTION_MS - 60_000,
    locationIds: ["fac-1"]
  });

  const bulkEntries = [expiredEntry];
  for (let i = 0; i < 525; i++) {
    bulkEntries.push(
      buildDispatchHistoryEntry({
        channelResults: [{ channel: "telegram", status: "sent", durationMs: 120 }],
        alertId: `alert-${i}`,
        event: `Event ${i}`,
        locationIds: ["fac-1"],
        timestamp: now - i * 1000
      })
    );
  }

  await appendNotificationHistory(sqlite, bulkEntries, { now });
  const sqliteStored = await readNotificationHistoryEntries(sqlite, { now });
  assert.equal(sqliteStored.length, HISTORY_MAX_ENTRIES, "SQLite ring buffer must cap at 500 entries");
  assert.ok(!sqliteStored.some((e) => e.alertId === "old-1"), "SQLite must prune entries older than 7 days");
  assert.equal(sqliteStored[0].alertId, "alert-0", "newest entry must be first");

  // 2. Cloudflare KV adapter
  const mockKv = createMockKvBinding();
  const kvAdapter = new KvStorageAdapter(mockKv);

  await appendNotificationHistory(kvAdapter, bulkEntries, { now });
  const kvStored = await readNotificationHistoryEntries(kvAdapter, { now });
  assert.equal(kvStored.length, HISTORY_MAX_ENTRIES, "KV ring buffer must cap at 500 entries");
  assert.ok(!kvStored.some((e) => e.alertId === "old-1"), "KV must prune entries older than 7 days");

  const lastPut = mockKv.puts[mockKv.puts.length - 1];
  assert.equal(lastPut.key, NOTIFICATION_HISTORY_KEY);
  assert.equal(lastPut.options.expirationTtl, 7 * 24 * 60 * 60, "KV put must set 7-day expirationTtl");
  assert.equal(mockKv.puts.length, 1, "batched append must perform only 1 KV write");
});

test("dispatchMultiChannel and dispatchBatchMultiChannel record sent, failed, and suppressed outcomes without blocking delivery", async () => {
  const origFetch = globalThis.fetch;
  const storage = new MemoryStorageAdapter();

  try {
    // Generate a valid minimal fake service account object so parseFirebaseServiceAccount succeeds
    const fakeServiceAccount = {
      project_id: "test-proj",
      client_email: "svc@test-proj.iam.gserviceaccount.com",
      private_key: "-----BEGIN " + "PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC\n-----END PRIVATE KEY-----"
    };

    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("api.telegram.org")) {
        return new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), { status: 200 });
      }
      if (urlStr.includes("api.resend.com")) {
        return new Response("Invalid API key re_secret_12345 for ops@company.com", { status: 401 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const env = {
      HAZARD_STORAGE: storage,
      TELEGRAM_BOT_TOKEN: "123456:SECRET_TG_TOKEN",
      TELEGRAM_CHAT_ID: "987654",
      RESEND_API_KEY: "re_secret_12345"
    };

    const config = {
      timeZone: "America/New_York",
      mobileAlertProfile: {
        tiers: {},
        categoryDefaults: { advisory: "standard", watch: "standard", warning: "standard", emergency: "standard" },
        eventOverrides: {}
      },
      channels: {
        push: { enabled: true, serviceAccount: fakeServiceAccount, topic: "alerts-all", levels: ["critical"] },
        telegram: { enabled: true, levels: ["standard", "critical"] },
        email: {
          enabled: true,
          provider: "resend",
          fromAddress: "alerts@example.com",
          recipients: ["ops@company.com"],
          levels: ["standard", "critical"]
        }
      }
    };

    // 1. Single dispatch: Push suppressed, Telegram sent, Email failed
    const singleRes = await dispatchMultiChannel(env, config, {
      title: "Coastal Flood Advisory",
      summaryText: "• [Miami Coastal Station]: Minor coastal flooding expected.",
      affectedFacilityIds: ["fac-miami"],
      dataTokens: {
        alertId: "nws-coastal-1",
        event: "Coastal Flood Advisory",
        severity: "Minor",
        source: "nws",
        facilityIds: "fac-miami"
      }
    });

    assert.ok(Array.isArray(singleRes), "dispatchMultiChannel returns channel array");

    // 2. Batch dispatch (2 items)
    await dispatchBatchMultiChannel(
      env,
      config,
      [
        {
          title: "Tornado Warning",
          summaryText: "• [Austin North Hub]: Take shelter.",
          affectedFacilityIds: ["fac-austin"],
          dispatchType: "new",
          alert: { id: "nws-tor-1", event: "Tornado Warning", severity: "Severe", source: "nws" }
        },
        {
          title: "Flash Flood Warning",
          summaryText: "• [Houston Port Depot]: Flooding ongoing.",
          affectedFacilityIds: ["fac-houston"],
          dispatchType: "new",
          alert: { id: "nws-ffw-1", event: "Flash Flood Warning", severity: "Severe", source: "nws" }
        }
      ],
      "https://alerts.local/"
    );

    const history = await readNotificationHistoryEntries(storage);
    assert.equal(history.length, 2, "both dispatchMultiChannel and dispatchBatchMultiChannel must record history");

    const singleEntry = history.find((e) => e.alertId === "nws-coastal-1");
    assert.ok(singleEntry, "single dispatch entry persisted");
    assert.equal(singleEntry.status, "partial", "mixed sent + failed should be partial");
    const pushOutcome = singleEntry.channels.find((c) => c.channel === "push");
    const tgOutcome = singleEntry.channels.find((c) => c.channel === "telegram");
    const emailOutcome = singleEntry.channels.find((c) => c.channel === "email");
    assert.equal(pushOutcome?.status, "failed");
    assert.equal(tgOutcome?.status, "sent");
    assert.equal(emailOutcome?.status, "failed");
    assert.ok(
      emailOutcome?.error && !emailOutcome.error.includes("ops@company.com"),
      "email error must scrub recipient email"
    );

    // 3. Failing storage must NEVER block or throw from dispatchMultiChannel
    const brokenStorage = {
      async get() {
        throw new Error("KV unavailable");
      },
      async put() {
        throw new Error("KV quota exceeded");
      }
    };
    const resWithBrokenStorage = await dispatchMultiChannel(
      { ...env, HAZARD_STORAGE: brokenStorage },
      { ...config, channels: { telegram: { enabled: true } } },
      {
        title: "Non-blocking Test",
        summaryText: "Delivery must succeed even if history storage fails.",
        dataTokens: { alertId: "nws-nb-1", event: "Wind Advisory" }
      }
    );
    assert.equal(resWithBrokenStorage[0].success, true, "delivery must succeed even when storage fails");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("GET /api/notifications/history supports filtering, cursor pagination, user location scoping, and omits acknowledgments", async () => {
  const now = Date.now();
  const facilities = [
    { id: "fac-austin", name: "Austin North Hub", ownerUid: "user-a", groupId: "grp-a", lat: 30.26, lon: -97.74 },
    { id: "fac-miami", name: "Miami Coastal Station", ownerUid: "user-b", groupId: "grp-b", lat: 25.76, lon: -80.19 }
  ];
  const groups = [
    { id: "root:user-a", name: "User A Root", ownerUid: "user-a", parentId: null, isUserRoot: true },
    { id: "grp-a", name: "Austin Ops", ownerUid: "user-a", parentId: "root:user-a" },
    { id: "root:user-b", name: "User B Root", ownerUid: "user-b", parentId: null, isUserRoot: true },
    { id: "grp-b", name: "Miami Ops", ownerUid: "user-b", parentId: "root:user-b" }
  ];
  const usersRegistry = {
    "user-a": { uid: "user-a", email: "a@example.com", role: "user", status: "approved", prefs: {} },
    "user-b": { uid: "user-b", email: "b@example.com", role: "user", status: "approved", prefs: {} }
  };

  const storage = new MemoryStorageAdapter({
    FACILITY_REGISTRY: JSON.stringify(facilities),
    GROUPS: JSON.stringify(groups),
    USERS_REGISTRY: JSON.stringify(usersRegistry)
  });

  const entries = [
    buildDispatchHistoryEntry({
      channelResults: [
        { channel: "fcm", status: "sent", durationMs: 180 },
        { channel: "email", status: "failed", durationMs: 420, error: "SMTP 535 Auth failed" }
      ],
      alertId: "a1",
      event: "Tornado Warning",
      severity: "Severe",
      locationIds: ["fac-austin"],
      timestamp: now - 1000
    }),
    buildDispatchHistoryEntry({
      channelResults: [
        {
          channel: "fcm",
          status: "suppressed",
          reason: "Suppressed by active mobile alert profile (tier off)",
          durationMs: 0
        },
        { channel: "email", status: "sent", durationMs: 210 }
      ],
      alertId: "a2",
      event: "Coastal Flood Advisory",
      severity: "Minor",
      locationIds: ["fac-miami"],
      timestamp: now - 2000
    }),
    buildResolutionHistoryEntry({
      alertId: "a3",
      event: "Wind Advisory",
      severity: "Minor",
      resolutionType: "cancelled",
      resolvedAt: now - 3000,
      locationIds: ["fac-austin"]
    })
  ];

  await appendNotificationHistory(storage, entries, { now });

  const env = {
    HAZARD_STORAGE: storage,
    ADMIN_API_KEY: "test-admin-secret"
  };

  // Admin request: sees all 3 entries newest-first, paginated with limit=2
  const page1Res = await worker.fetch(
    new Request("http://localhost/api/notifications/history?limit=2", {
      headers: { "X-Admin-Key": "test-admin-secret" }
    }),
    env
  );
  assert.equal(page1Res.status, 200);
  const page1 = await page1Res.json();
  assert.equal(page1.total, 3);
  assert.equal(page1.items.length, 2);
  assert.equal(page1.hasMore, true);
  assert.ok(page1.nextCursor, "must return nextCursor when more items exist");
  assert.equal(page1.items[0].event, "Tornado Warning");
  assert.deepEqual(page1.items[0].locationNames, ["Austin North Hub"]);

  // Ensure no acknowledgment fields exist anywhere in payload
  const serialized = JSON.stringify(page1).toLowerCase();
  assert.ok(!serialized.includes("acknowledg"), "response must not include any acknowledgment fields");

  // Page 2 using cursor
  const page2Res = await worker.fetch(
    new Request(`http://localhost/api/notifications/history?limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`, {
      headers: { "X-Admin-Key": "test-admin-secret" }
    }),
    env
  );
  const page2 = await page2Res.json();
  assert.equal(page2.items.length, 1);
  assert.equal(page2.hasMore, false);
  assert.equal(page2.items[0].event, "Wind Advisory");
  assert.equal(page2.items[0].type, "resolution");

  // Filter by status=failed & channel=email & locationId=fac-austin
  const failedRes = await worker.fetch(
    new Request("http://localhost/api/notifications/history?status=failed&channel=email&locationId=fac-austin", {
      headers: { "X-Admin-Key": "test-admin-secret" }
    }),
    env
  );
  const failedJson = await failedRes.json();
  assert.equal(failedJson.total, 1);
  assert.equal(failedJson.items[0].alertId, "a1");

  // Filter by type=resolution
  const resOnly = await worker.fetch(
    new Request("http://localhost/api/notifications/history?type=resolution", {
      headers: { "X-Admin-Key": "test-admin-secret" }
    }),
    env
  );
  const resJson = await resOnly.json();
  assert.equal(resJson.total, 1);
  assert.equal(resJson.items[0].resolutionType, "cancelled");

  // Non-admin user scoping via queryNotificationHistory (enforcing filterAlertsForUser)
  const userAResult = await queryNotificationHistory(storage, {
    user: usersRegistry["user-a"],
    facilities,
    groups,
    now
  });
  assert.equal(userAResult.total, 2, "user-a must only see Austin entries (a1 and a3), never Miami (a2)");
  assert.ok(userAResult.items.every((e) => e.locationIds.includes("fac-austin")));
  assert.ok(!userAResult.items.some((e) => e.alertId === "a2"), "user-a must not see user-b's facility history");

  const userBResult = await queryNotificationHistory(storage, {
    user: usersRegistry["user-b"],
    facilities,
    groups,
    now
  });
  assert.equal(userBResult.total, 1, "user-b must only see Miami entry (a2)");
  assert.equal(userBResult.items[0].alertId, "a2");
});

test("resolveHistoryStorage reuses WeakMap-cached SqliteStorageAdapter across worker and dispatcher calls", async () => {
  const db = new DatabaseSync(":memory:");
  let prepareCalls = 0;
  let execCalls = 0;
  const origPrepare = db.prepare.bind(db);
  const origExec = db.exec.bind(db);
  db.prepare = (...args) => {
    prepareCalls += 1;
    return origPrepare(...args);
  };
  db.exec = (...args) => {
    execCalls += 1;
    return origExec(...args);
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("api.telegram.org")) {
      return new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), { status: 200 });
    }
    return new Response("ok", { status: 200 });
  };

  try {
    const env = { DB: db, TELEGRAM_BOT_TOKEN: "tg-token", TELEGRAM_CHAT_ID: "12345" };
    const config = {
      channels: { telegram: { enabled: true } },
      telegramBotToken: "tg-token",
      telegramChatId: "12345"
    };

    await dispatchMultiChannel(env, config, {
      title: "Cache Check 1",
      summaryText: "First dispatch initializes SQLite adapter once.",
      dataTokens: { alertId: "nws-cache-1", event: "Wind Advisory" }
    });
    const prepareAfterFirst = prepareCalls;
    const execAfterFirst = execCalls;
    assert.ok(prepareAfterFirst > 0);
    assert.equal(execAfterFirst, 1);

    await dispatchMultiChannel({ SQLITE_DB: db, TELEGRAM_BOT_TOKEN: "tg-token", TELEGRAM_CHAT_ID: "12345" }, config, {
      title: "Cache Check 2",
      summaryText: "Second dispatch reuses cached SQLite adapter.",
      dataTokens: { alertId: "nws-cache-2", event: "Wind Advisory" }
    });

    // Worker fetch with the same db handle also reuses the exact same cached adapter
    const statsRes = await worker.fetch(
      new Request("https://alerts.local/api/telemetry/stats", {
        method: "GET",
        headers: { "X-Admin-Key": "admin-secret" }
      }),
      { ADMIN_API_KEY: "admin-secret", DB: db }
    );
    assert.equal(statsRes.status, 200);
    const statsData = await statsRes.json();
    assert.equal(statsData.storageMode, "sqlite");

    assert.equal(prepareCalls, prepareAfterFirst);
    assert.equal(execCalls, execAfterFirst);

    const history = await readNotificationHistoryEntries(new SqliteStorageAdapter(db));
    assert.equal(history.length, 2);
  } finally {
    globalThis.fetch = origFetch;
    db.close();
  }
});
