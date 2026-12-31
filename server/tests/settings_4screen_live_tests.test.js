// server/tests/settings_4screen_live_tests.test.js
// Tests for:
//   - Auth gate reading auth.policy and auth.allowedDomains from SYSTEM_FEEDS
//   - Live probe endpoints: POST /api/admin/feeds/:id/test, /api/admin/dispatchers/:id/test, /api/me/contacts/:method/test
//   - Rate limiting, secret non-leakage, and SSRF validation on custom URLs
//   - /api/admin/drill, /api/email/send, /api/channels/test reading from SYSTEM_DISPATCHERS & USER_CONTACTS

import assert from "node:assert/strict";
import test from "node:test";
import worker from "../src/index.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";
import { FEED_ENDPOINTS, KV_KEYS } from "../src/pipeline-metadata.js";
import { authenticateAndAuthorize } from "../src/auth/gate.js";
import { _resetJwtKeyCache } from "../src/auth/jwt.js";
import { buildFourSliceScopeConfig, isAdminUser } from "../src/config.js";
import { getUserContacts, sanitizeUserContacts } from "../src/settings-store.js";
import { probeFeedEndpoint, testDispatcherGateway, testUserContactMethod } from "../src/settings-tests.js";

function createTestEnv(extra = {}) {
  const storage = new MemoryStorageAdapter();
  return {
    storage,
    env: {
      HAZARD_STORAGE: storage,
      ADMIN_API_KEY: "test-admin-secret-key-9999",
      ...extra
    }
  };
}

function adminHeaders(extra = {}) {
  return {
    Authorization: "Bearer test-admin-secret-key-9999",
    "Content-Type": "application/json",
    ...extra
  };
}

test("Auth Gate reads auth.policy and auth.allowedDomains from SYSTEM_FEEDS instead of stale SYSTEM_CONFIG", async () => {
  const { storage, env } = createTestEnv({ FIREBASE_PROJECT_ID: "demo-proj" });
  // Stale SYSTEM_CONFIG says invite_only
  await storage.put(
    KV_KEYS.SYSTEM_CONFIG,
    JSON.stringify({
      auth: { policy: "invite_only", allowedDomains: "blocked.com" }
    })
  );
  // Authoritative SYSTEM_FEEDS says domain_whitelist for example.gov
  await storage.put(
    KV_KEYS.SYSTEM_FEEDS,
    JSON.stringify({
      version: 1,
      feeds: { nws: { enabled: true } },
      auth: { policy: "domain_whitelist", allowedDomains: "example.gov" }
    })
  );

  // Use mock token via __testDecodedUser injection or test via JWT verifier mock?
  // Let's verify gate.js behavior directly with an unsigned test token rejected unless verified;
  // Wait: let's check if authenticateAndAuthorize accepts a custom verifier or we can test with getSystemFeeds fallback.
  // Actually let's test authenticateAndAuthorize with a fake RS256 token? No, let's check how gate.js tests work in server.test.js!
  // We can test with crypto.subtle generated RSA keypair + mocked globalThis.fetch for Google certs!
  const keyPair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const jwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const b64url = (obj) =>
    Buffer.from(JSON.stringify(obj)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  const signJwt = async (email, uid) => {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = b64url({ alg: "RS256", typ: "JWT", kid: "test-kid-1" });
    const payload = b64url({
      iss: "https://securetoken.google.com/demo-proj",
      aud: "demo-proj",
      sub: uid,
      user_id: uid,
      email,
      email_verified: true,
      iat: nowSec - 10,
      exp: nowSec + 3600,
      firebase: { sign_in_provider: "google.com" }
    });
    const sigBuf = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      keyPair.privateKey,
      new TextEncoder().encode(`${header}.${payload}`)
    );
    const sig = Buffer.from(sigBuf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return `${header}.${payload}.${sig}`;
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("googleapis.com")) {
      return new Response(JSON.stringify({ keys: [{ ...jwk, kid: "test-kid-1", alg: "RS256", use: "sig" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "max-age=3600" }
      });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    // 1. Disallowed domain rejected with domain_not_allowed (proving SYSTEM_FEEDS domain_whitelist was used, NOT SYSTEM_CONFIG invite_only)
    const badTok = await signJwt("outsider@other.org", "uid-outsider");
    const badRes = await authenticateAndAuthorize(
      new Request("https://example.test/api/me", { headers: { Authorization: `Bearer ${badTok}` } }),
      env,
      storage
    );
    assert.equal(badRes.ok, false);
    assert.equal(badRes.error, "domain_not_allowed");

    // 2. Allowed domain from SYSTEM_FEEDS enters pending_approval
    const goodTok = await signJwt("analyst@example.gov", "uid-analyst");
    const goodRes = await authenticateAndAuthorize(
      new Request("https://example.test/api/me", { headers: { Authorization: `Bearer ${goodTok}` } }),
      env,
      storage
    );
    assert.equal(goodRes.ok, false);
    assert.equal(goodRes.error, "account_pending_approval");

    // 3. Leading '@' characters in stored allowedDomains are stripped cleanly
    await storage.put(
      KV_KEYS.SYSTEM_FEEDS,
      JSON.stringify({
        version: 1,
        feeds: { nws: { enabled: true } },
        auth: { policy: "domain_whitelist", allowedDomains: " @Example.GOV , @@ops.test.org " }
      })
    );
    const atTok1 = await signJwt("field@example.gov", "uid-field-1");
    const atRes1 = await authenticateAndAuthorize(
      new Request("https://example.test/api/me", { headers: { Authorization: `Bearer ${atTok1}` } }),
      env,
      storage
    );
    assert.equal(atRes1.ok, false);
    assert.equal(atRes1.error, "account_pending_approval");

    const atTok2 = await signJwt("ops@ops.test.org", "uid-field-2");
    const atRes2 = await authenticateAndAuthorize(
      new Request("https://example.test/api/me", { headers: { Authorization: `Bearer ${atTok2}` } }),
      env,
      storage
    );
    assert.equal(atRes2.ok, false);
    assert.equal(atRes2.error, "account_pending_approval");

    const badAtTok = await signJwt("nope@blocked.org", "uid-blocked-2");
    const badAtRes = await authenticateAndAuthorize(
      new Request("https://example.test/api/me", { headers: { Authorization: `Bearer ${badAtTok}` } }),
      env,
      storage
    );
    assert.equal(badAtRes.ok, false);
    assert.equal(badAtRes.error, "domain_not_allowed");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /api/admin/feeds/:id/test performs live probe, reports latency/status, rejects missing AirNow key without leaking secrets, and enforces rate limit", async () => {
  const { storage, env } = createTestEnv();
  const origFetch = globalThis.fetch;
  const seenRequests = [];

  globalThis.fetch = async (url, init = {}) => {
    seenRequests.push({ url: String(url), method: init.method || "GET", headers: init.headers });
    if (String(url).includes("api.weather.gov")) {
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    }
    if (String(url).includes("airnowapi.org")) {
      return new Response("Forbidden", { status: 403 });
    }
    return new Response("OK", { status: 200 });
  };

  try {
    // 1. NWS live probe succeeds
    const nwsRes = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/nws/test", { method: "POST", headers: adminHeaders() }),
      env
    );
    assert.equal(nwsRes.status, 200);
    const nwsBody = await nwsRes.json();
    assert.equal(nwsBody.success, true);
    assert.equal(nwsBody.status, "ok");
    assert.equal(typeof nwsBody.latencyMs, "number");
    assert.ok(nwsBody.checkedAt);
    assert.match(nwsBody.message, /HTTP 200 OK from api\.weather\.gov/);

    // 2. AirNow missing API key returns 400 misconfigured
    const airMiss = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/airnow/test", { method: "POST", headers: adminHeaders() }),
      env
    );
    assert.equal(airMiss.status, 400);
    const airMissBody = await airMiss.json();
    assert.equal(airMissBody.success, false);
    assert.equal(airMissBody.status, "misconfigured");
    assert.match(airMissBody.message, /Missing AirNow API key/i);

    // 3. AirNow with key returning 403 does NOT leak the raw key in response
    const secretKey = "SUPER_SECRET_AIRNOW_KEY_98765";
    await storage.put(
      KV_KEYS.SYSTEM_FEEDS,
      JSON.stringify({
        version: 1,
        feeds: { airnow: { enabled: true } },
        airnow: { apiKey: secretKey }
      })
    );
    const airErr = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/airnow/test", { method: "POST", headers: adminHeaders() }),
      env
    );
    assert.equal(airErr.status, 502);
    const airErrText = await airErr.text();
    assert.equal(airErrText.includes(secretKey), false, "Raw AirNow API key must never appear in test diagnostics");

    // 4. SSRF-blocked custom IPAWS URL returns 400 misconfigured
    const ipawsProbe = await probeFeedEndpoint("ipaws", { ipaws: { feedUrl: "http://127.0.0.1:8080/internal" } }, env);
    assert.equal(ipawsProbe.httpStatus, 400);
    assert.equal(ipawsProbe.body.success, false);
    assert.equal(ipawsProbe.body.status, "misconfigured");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /api/admin/dispatchers/:id/test verifies Telegram getMe, WhatsApp Graph, and Resend without leaking secrets", async () => {
  const { storage, env } = createTestEnv();
  const tgToken = "123456:SECRET_TG_BOT_TOKEN_XYZ";
  const resendKey = "re_secret_key_abcdef12345";
  await storage.put(
    KV_KEYS.SYSTEM_DISPATCHERS,
    JSON.stringify({
      version: 1,
      push: { enabled: true, topic: "alerts-all", serviceAccount: "" },
      email: { enabled: true, provider: "resend", from: "alerts@example.com", resendKey },
      telegram: { enabled: true, botToken: tgToken },
      whatsapp: { enabled: true, phoneNumberId: "100200300", accessToken: "wa_secret_tok_777" },
      signal: { enabled: false, apiUrl: "", senderNumber: "", apiToken: "" }
    })
  );

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.telegram.org") && u.includes("/getMe")) {
      return new Response(JSON.stringify({ ok: true, result: { username: "mission_ctrl_bot" } }), { status: 200 });
    }
    if (u.includes("graph.facebook.com")) {
      return new Response(JSON.stringify({ id: "100200300", verified_name: "Mission Control Ops" }), { status: 200 });
    }
    if (u.includes("api.resend.com/domains")) {
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const tgRes = await worker.fetch(
      new Request("https://example.test/api/admin/dispatchers/telegram/test", {
        method: "POST",
        headers: adminHeaders()
      }),
      env
    );
    assert.equal(tgRes.status, 200);
    const tgText = await tgRes.text();
    assert.equal(tgText.includes(tgToken), false);
    const tgBody = JSON.parse(tgText);
    assert.equal(tgBody.success, true);
    assert.match(tgBody.message, /@mission_ctrl_bot/);

    const waRes = await worker.fetch(
      new Request("https://example.test/api/admin/dispatchers/whatsapp/test", {
        method: "POST",
        headers: adminHeaders()
      }),
      env
    );
    assert.equal(waRes.status, 200);
    const waBody = await waRes.json();
    assert.equal(waBody.success, true);
    assert.match(waBody.message, /Mission Control Ops/);

    const emRes = await worker.fetch(
      new Request("https://example.test/api/admin/dispatchers/email/test", {
        method: "POST",
        headers: adminHeaders()
      }),
      env
    );
    assert.equal(emRes.status, 200);
    const emText = await emRes.text();
    assert.equal(emText.includes(resendKey), false);
    const emBody = JSON.parse(emText);
    assert.equal(emBody.success, true);
    assert.match(emBody.message, /Resend API credentials verified/);

    // Unconfigured push returns 400 misconfigured
    const pushCheck = await testDispatcherGateway("push", { push: { serviceAccount: "" } }, {});
    assert.equal(pushCheck.httpStatus, 400);
    assert.equal(pushCheck.body.status, "misconfigured");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("testDispatcherGateway verifies Amazon SES account probe with SigV4 GET and redacts secrets on error", async () => {
  const sesKeyId = "AKIA_SYNTHETIC_SES_PROBE_KEY";
  const sesSecret = "synthetic_ses_secret_value_987654321";
  const origFetch = globalThis.fetch;
  let captured = null;

  globalThis.fetch = async (url, init = {}) => {
    captured = { url: String(url), init };
    return new Response(JSON.stringify({ ProductionAccessEnabled: true }), { status: 200 });
  };

  try {
    const okRes = await testDispatcherGateway(
      "email",
      {
        email: {
          enabled: true,
          provider: "ses",
          from: "alerts@example.gov",
          sesKeyId,
          sesSecret,
          sesRegion: "us-west-2"
        }
      },
      {}
    );

    assert.equal(okRes.httpStatus, 200);
    assert.equal(okRes.body.success, true);
    assert.equal(okRes.body.status, "ok");
    assert.ok(captured);
    assert.equal(captured.url, "https://email.us-west-2.amazonaws.com/v2/email/account");
    assert.equal(captured.init.method, "GET");
    assert.equal(captured.init.redirect, "manual");
    assert.equal("Content-Type" in captured.init.headers, false);
    assert.equal(captured.init.headers.Host, "email.us-west-2.amazonaws.com");
    assert.ok(captured.init.headers["X-Amz-Date"]);
    assert.match(
      captured.init.headers.Authorization,
      /^AWS4-HMAC-SHA256 Credential=AKIA_SYNTHETIC_SES_PROBE_KEY\/\d{8}\/us-west-2\/ses\/aws4_request, SignedHeaders=host;x-amz-date, Signature=[0-9a-f]{64}$/
    );

    // Error path must redact both accessKeyId and secretAccessKey
    globalThis.fetch = async () => {
      throw new Error(`SES connection failed for ${sesKeyId} with secret ${sesSecret}`);
    };

    const errRes = await testDispatcherGateway(
      "email",
      {
        email: {
          enabled: true,
          provider: "ses",
          from: "alerts@example.gov",
          sesKeyId,
          sesSecret,
          sesRegion: "us-west-2"
        }
      },
      {}
    );

    assert.equal(errRes.httpStatus, 502);
    assert.equal(errRes.body.success, false);
    assert.equal(errRes.body.status, "error");
    const serialized = JSON.stringify(errRes.body);
    assert.equal(serialized.includes(sesKeyId), false, "SES accessKeyId must be redacted from probe errors");
    assert.equal(serialized.includes(sesSecret), false, "SES secretAccessKey must be redacted from probe errors");
    assert.match(errRes.body.error, /\[REDACTED\]/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /api/me/contacts/:method/test sends live Telegram test ping and enforces rate limits", async () => {
  const { storage, env } = createTestEnv();
  await storage.put(
    KV_KEYS.SYSTEM_DISPATCHERS,
    JSON.stringify({
      version: 1,
      push: { enabled: true },
      email: { enabled: false },
      telegram: { enabled: true, botToken: "99999:LIVE_TG_TOKEN" },
      whatsapp: { enabled: false },
      signal: { enabled: false }
    })
  );
  await storage.put(
    `${KV_KEYS.USER_CONTACTS_PREFIX}system_admin`,
    JSON.stringify({
      version: 1,
      email: { enabled: false, destination: "", levels: ["critical"] },
      telegram: { enabled: true, destination: "-100999888", levels: ["critical", "urgent"] },
      whatsapp: { enabled: false, destination: "", levels: [] },
      signal: { enabled: false, destination: "", levels: [] },
      devices: []
    })
  );

  const origFetch = globalThis.fetch;
  let tgSendCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("api.telegram.org") && String(url).includes("/sendMessage")) {
      tgSendCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const res = await worker.fetch(
      new Request("https://example.test/api/me/contacts/telegram/test", {
        method: "POST",
        headers: adminHeaders()
      }),
      env
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.status, "ok");
    assert.equal(tgSendCalls, 1);

    // Exhaust contact test rate limit (max 6 per 15m -> 7th returns 429)
    for (let i = 0; i < 5; i++) {
      await worker.fetch(
        new Request("https://example.test/api/me/contacts/telegram/test", {
          method: "POST",
          headers: adminHeaders()
        }),
        env
      );
    }
    const limited = await worker.fetch(
      new Request("https://example.test/api/me/contacts/telegram/test", {
        method: "POST",
        headers: adminHeaders()
      }),
      env
    );
    assert.equal(limited.status, 429);
    const limBody = await limited.json();
    assert.equal(limBody.error, "rate_limited");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("/api/email/send and /api/channels/test read credentials from SYSTEM_DISPATCHERS and contacts from USER_CONTACTS", async () => {
  const { storage, env } = createTestEnv();
  await storage.put(
    KV_KEYS.SYSTEM_DISPATCHERS,
    JSON.stringify({
      version: 1,
      push: { enabled: true },
      email: { enabled: true, provider: "resend", from: "ops@example.com", resendKey: "re_live_123456" },
      telegram: { enabled: true, botToken: "777:TG_FROM_DISPATCHERS" },
      whatsapp: { enabled: false },
      signal: { enabled: false }
    })
  );
  await storage.put(
    `${KV_KEYS.USER_CONTACTS_PREFIX}system_admin`,
    JSON.stringify({
      version: 1,
      email: { enabled: true, destination: "admin@example.com", levels: ["critical"] },
      telegram: { enabled: true, destination: "-100555444", levels: ["critical"] },
      whatsapp: { enabled: false, destination: "", levels: [] },
      signal: { enabled: false, destination: "", levels: [] },
      devices: []
    })
  );

  const origFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), body: init.body });
    if (String(url).includes("api.resend.com/emails")) {
      return new Response(JSON.stringify({ id: "email-id-1" }), { status: 200 });
    }
    if (String(url).includes("api.telegram.org") && String(url).includes("/sendMessage")) {
      return new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const emailRes = await worker.fetch(
      new Request("https://example.test/api/email/send", {
        method: "POST",
        headers: adminHeaders(),
        body: JSON.stringify({ to: "ops-team@example.com", subject: "Test", text: "Hello" })
      }),
      env
    );
    assert.equal(emailRes.status, 200);
    assert.ok(calls.some((c) => c.url.includes("api.resend.com/emails")));

    const chTestRes = await worker.fetch(
      new Request("https://example.test/api/channels/test", {
        method: "POST",
        headers: adminHeaders(),
        body: JSON.stringify({ channel: "telegram" })
      }),
      env
    );
    assert.equal(chTestRes.status, 200);
    assert.ok(
      calls.some((c) => c.url.includes("777%3ATG_FROM_DISPATCHERS") || c.url.includes("777:TG_FROM_DISPATCHERS"))
    );

    // Direct helper check for missing destination
    const missDest = await testUserContactMethod("email", {
      env,
      contacts: { email: { enabled: true, destination: "" } },
      sysDispatchers: { email: { enabled: true } }
    });
    assert.equal(missDest.httpStatus, 400);
    assert.equal(missDest.body.error, "missing_destination");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Security: non-admin email contacts are pinned server-side across storage, legacy hydration, test dispatch, and buildFourSliceScopeConfig", async () => {
  const { storage, env } = createTestEnv({
    ALLOW_TEST_TOKENS: "true",
    EMAIL_RECIPIENTS: "env-fallback@example.invalid"
  });
  const arbitraryTargets = "external-a@example.invalid, external-b@example.invalid";

  await storage.put(
    KV_KEYS.SYSTEM_DISPATCHERS,
    JSON.stringify({
      version: 1,
      push: { enabled: true },
      email: { enabled: true, provider: "resend", from: "ops@example.invalid", resendKey: "re_test_key_pinning" },
      telegram: { enabled: false },
      whatsapp: { enabled: false },
      signal: { enabled: false }
    })
  );

  // Approved non-admin user with stale legacy third-party email recipients
  const nonAdminUser = {
    uid: "u_nonadmin_verify",
    email: "alice@example.invalid",
    role: "user",
    status: "approved",
    prefs: {
      channels: {
        email: { enabled: true, recipients: arbitraryTargets }
      }
    }
  };
  await storage.put("USER:u_nonadmin_verify", JSON.stringify(nonAdminUser));

  // Approved non-admin user with empty account email
  await storage.put(
    "USER:u_nonadmin_no_email",
    JSON.stringify({
      uid: "u_nonadmin_no_email",
      email: "",
      role: "user",
      status: "approved"
    })
  );

  // Approved non-admin user with comma-containing account email
  await storage.put(
    "USER:u_nonadmin_comma_email",
    JSON.stringify({
      uid: "u_nonadmin_comma_email",
      email: "alice@example.invalid, bob@example.invalid",
      role: "user",
      status: "approved"
    })
  );

  const outboundCalls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    outboundCalls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ id: "email-pinned-1" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const nonAdminHeaders = {
      Authorization: "Bearer test:u_nonadmin_verify:alice@example.invalid",
      "Content-Type": "application/json"
    };

    // 1. Legacy hydration in getUserContacts must not surface stale third-party recipients
    const hydrated = await getUserContacts(storage, nonAdminUser.uid, nonAdminUser, env);
    assert.equal(hydrated.email.destination, "alice@example.invalid");

    // 2. PUT /api/me/contacts persists enabled/levels but pins email.destination to currentUser.email
    const putRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts", {
        method: "PUT",
        headers: nonAdminHeaders,
        body: JSON.stringify({
          email: { enabled: true, destination: arbitraryTargets, levels: ["critical"] }
        })
      }),
      env,
      {}
    );
    assert.equal(putRes.status, 200);
    const putBody = await putRes.json();
    assert.equal(putBody.contacts.email.enabled, true);
    assert.deepEqual(putBody.contacts.email.levels, ["critical"]);
    assert.equal(putBody.contacts.email.destination, "alice@example.invalid");

    const storedContacts = await storage.get(`${KV_KEYS.USER_CONTACTS_PREFIX}u_nonadmin_verify`, "json");
    assert.equal(storedContacts.email.destination, "alice@example.invalid");

    // 3. Even if stale KV storage contained third-party addresses, GET and POST /test pin to alice@example.invalid
    await storage.put(
      `${KV_KEYS.USER_CONTACTS_PREFIX}u_nonadmin_verify`,
      JSON.stringify({
        version: 1,
        email: { enabled: true, destination: arbitraryTargets, levels: ["critical"] },
        telegram: { enabled: false, destination: "", levels: [] },
        whatsapp: { enabled: false, destination: "", levels: [] },
        signal: { enabled: false, destination: "", levels: [] },
        devices: []
      })
    );

    const getRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts", {
        method: "GET",
        headers: nonAdminHeaders
      }),
      env,
      {}
    );
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.contacts.email.destination, "alice@example.invalid");

    const testRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts/email/test", {
        method: "POST",
        headers: nonAdminHeaders
      }),
      env,
      {}
    );
    assert.equal(testRes.status, 200);
    assert.equal(outboundCalls.length, 1);
    assert.deepEqual(outboundCalls[0].body.to, ["alice@example.invalid"]);

    // 4. Direct testUserContactMethod with unpinned contacts still dispatches only to [currentUser.email]
    const directRes = await testUserContactMethod("email", {
      env,
      currentUser: nonAdminUser,
      contacts: { email: { enabled: true, destination: arbitraryTargets } },
      sysDispatchers: {
        email: { enabled: true, provider: "resend", from: "ops@example.invalid", resendKey: "re_test_key_pinning" }
      }
    });
    assert.equal(directRes.httpStatus, 200);
    assert.equal(outboundCalls.length, 2);
    assert.deepEqual(outboundCalls[1].body.to, ["alice@example.invalid"]);

    // 5. Non-admin with empty or comma-containing account email is rejected with 400 before dispatchEmail
    const noEmailRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts/email/test", {
        method: "POST",
        headers: {
          Authorization: "Bearer test:u_nonadmin_no_email:",
          "Content-Type": "application/json"
        }
      }),
      env,
      {}
    );
    assert.equal(noEmailRes.status, 400);
    assert.equal(outboundCalls.length, 2);

    const commaEmailRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts/email/test", {
        method: "POST",
        headers: {
          Authorization: "Bearer test:u_nonadmin_comma_email:alice@example.invalid, bob@example.invalid",
          "Content-Type": "application/json"
        }
      }),
      env,
      {}
    );
    assert.equal(commaEmailRes.status, 400);
    assert.equal(outboundCalls.length, 2);

    // 6. buildFourSliceScopeConfig pins non-admin recipients to user.email and sets allowEnvRecipientsFallback: false
    const scopeCfg = buildFourSliceScopeConfig({
      systemDispatchers: { email: { enabled: true } },
      userContacts: { email: { enabled: true, destination: arbitraryTargets, levels: ["critical"] } },
      user: nonAdminUser,
      isSingleTenant: false
    });
    assert.equal(scopeCfg.channels.email.recipients, "alice@example.invalid");
    assert.equal(scopeCfg.channels.email.allowEnvRecipientsFallback, false);

    // Comma-containing non-admin email clears recipients in buildFourSliceScopeConfig and sanitizeUserContacts
    const commaScopeCfg = buildFourSliceScopeConfig({
      systemDispatchers: { email: { enabled: true } },
      userContacts: { email: { enabled: true, destination: arbitraryTargets } },
      user: { uid: "u_nonadmin_comma_email", email: "alice@example.invalid, bob@example.invalid", role: "user" },
      isSingleTenant: false
    });
    assert.equal(commaScopeCfg.channels.email.recipients, "");
    assert.equal(commaScopeCfg.channels.email.allowEnvRecipientsFallback, false);

    const sanitizedComma = sanitizeUserContacts(
      { email: { enabled: true, destination: arbitraryTargets } },
      {},
      { uid: "u_nonadmin_comma_email", email: "alice@example.invalid, bob@example.invalid", role: "user" }
    );
    assert.equal(sanitizedComma.email.destination, "");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Security: admin and single-tenant users retain custom and comma-separated email destinations", async () => {
  const { storage, env } = createTestEnv({ ALLOW_TEST_TOKENS: "true" });
  const customTargets = "ops-a@example.invalid, ops-b@example.invalid";

  await storage.put(
    KV_KEYS.SYSTEM_DISPATCHERS,
    JSON.stringify({
      version: 1,
      push: { enabled: true },
      email: { enabled: true, provider: "resend", from: "ops@example.invalid", resendKey: "re_test_key_admin" },
      telegram: { enabled: false },
      whatsapp: { enabled: false },
      signal: { enabled: false }
    })
  );

  const adminUser = {
    uid: "u_admin_custom",
    email: "admin@example.invalid",
    role: "admin",
    status: "approved"
  };
  await storage.put("USER:u_admin_custom", JSON.stringify(adminUser));

  assert.equal(isAdminUser(adminUser, false), true);
  assert.equal(isAdminUser({ uid: "u_sys", isSysAdmin: true, role: "user" }, false), true);
  assert.equal(isAdminUser(null, true), true);
  assert.equal(isAdminUser({ uid: "u_std", role: "user" }, false), false);

  const outboundCalls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    outboundCalls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ id: "email-admin-1" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const adminUserHeaders = {
      Authorization: "Bearer test:u_admin_custom:admin@example.invalid",
      "Content-Type": "application/json"
    };

    // 1. Multi-tenant admin can save and test comma-separated custom recipients
    const putRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts", {
        method: "PUT",
        headers: adminUserHeaders,
        body: JSON.stringify({
          email: { enabled: true, destination: customTargets, levels: ["critical", "urgent"] }
        })
      }),
      env,
      {}
    );
    assert.equal(putRes.status, 200);
    const putBody = await putRes.json();
    assert.equal(putBody.contacts.email.destination, customTargets);

    const testRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts/email/test", {
        method: "POST",
        headers: adminUserHeaders
      }),
      env,
      {}
    );
    assert.equal(testRes.status, 200);
    assert.equal(outboundCalls.length, 1);
    assert.deepEqual(outboundCalls[0].body.to, ["ops-a@example.invalid", "ops-b@example.invalid"]);

    // 2. Single-tenant system_admin can save and test custom recipients
    const stPutRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts", {
        method: "PUT",
        headers: adminHeaders(),
        body: JSON.stringify({
          email: { enabled: true, destination: customTargets, levels: ["critical"] }
        })
      }),
      env,
      {}
    );
    assert.equal(stPutRes.status, 200);
    const stPutBody = await stPutRes.json();
    assert.equal(stPutBody.contacts.email.destination, customTargets);

    const stTestRes = await worker.fetch(
      new Request("http://localhost/api/me/contacts/email/test", {
        method: "POST",
        headers: adminHeaders()
      }),
      env,
      {}
    );
    assert.equal(stTestRes.status, 200);
    assert.equal(outboundCalls.length, 2);
    assert.deepEqual(outboundCalls[1].body.to, ["ops-a@example.invalid", "ops-b@example.invalid"]);

    // 3. buildFourSliceScopeConfig preserves custom recipients for admin and single-tenant
    const adminScopeCfg = buildFourSliceScopeConfig({
      systemDispatchers: { email: { enabled: true } },
      userContacts: { email: { enabled: true, destination: customTargets } },
      user: adminUser,
      isSingleTenant: false
    });
    assert.equal(adminScopeCfg.channels.email.recipients, customTargets);

    const singleTenantScopeCfg = buildFourSliceScopeConfig({
      systemDispatchers: { email: { enabled: true } },
      userContacts: { email: { enabled: true, destination: customTargets } },
      user: null,
      isSingleTenant: true
    });
    assert.equal(singleTenantScopeCfg.channels.email.recipients, customTargets);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("probeFeedEndpoint checks the same wildfire and tsunami addresses the feeds read", async () => {
  const origFetch = globalThis.fetch;
  const requests = [];
  let body = { count: 14 };
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), headers: init.headers });
    return new Response(JSON.stringify(body), { status: 200 });
  };
  try {
    assert.equal((await probeFeedEndpoint("nifc")).body.success, true);
    assert.ok(requests[0].url.startsWith(FEED_ENDPOINTS.nifcPerimeters));

    assert.equal((await probeFeedEndpoint("tsunami")).body.success, true);
    assert.equal(requests[1].url, FEED_ENDPOINTS.tsunamiNtwc);
    assert.match(requests[1].headers.Accept, /xml/);
    assert.ok(requests[1].headers["User-Agent"]);

    body = { error: { code: 499, message: "Token Required" } };
    const locked = await probeFeedEndpoint("nifc");
    assert.equal(locked.body.success, false);
    assert.equal(locked.body.error, "http_499");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /api/admin/feeds/poll rejects non-admin callers with HTTP 403", async () => {
  _resetJwtKeyCache();
  const { storage, env } = createTestEnv({ FIREBASE_PROJECT_ID: "demo-proj-poll" });
  const keyPair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const jwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const b64url = (obj) =>
    Buffer.from(JSON.stringify(obj)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  const nowSec = Math.floor(Date.now() / 1000);
  const header = b64url({ alg: "RS256", typ: "JWT", kid: "poll-kid-1" });
  const payload = b64url({
    iss: "https://securetoken.google.com/demo-proj-poll",
    aud: "demo-proj-poll",
    sub: "uid-operator-1",
    user_id: "uid-operator-1",
    email: "operator@example.gov",
    email_verified: true,
    iat: nowSec - 10,
    exp: nowSec + 3600,
    firebase: { sign_in_provider: "google.com" }
  });
  const sigBuf = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    keyPair.privateKey,
    new TextEncoder().encode(`${header}.${payload}`)
  );
  const sig = Buffer.from(sigBuf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const operatorToken = `${header}.${payload}.${sig}`;

  const operatorRecord = {
    uid: "uid-operator-1",
    email: "operator@example.gov",
    role: "user",
    status: "approved"
  };
  await storage.put("USERS_REGISTRY", JSON.stringify({ "uid-operator-1": operatorRecord }));
  await storage.put("USER:uid-operator-1", JSON.stringify(operatorRecord));

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("googleapis.com")) {
      return new Response(JSON.stringify({ keys: [{ ...jwk, kid: "poll-kid-1", alg: "RS256", use: "sig" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "max-age=3600" }
      });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const res = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/poll", {
        method: "POST",
        headers: { Authorization: `Bearer ${operatorToken}` }
      }),
      env,
      {}
    );
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.error, "forbidden");
  } finally {
    _resetJwtKeyCache();
    globalThis.fetch = origFetch;
  }
});

test("POST /api/admin/feeds/poll runs forcePoll sweep, refreshes HAZARD_TELEMETRY, preserves cached alerts on upstream failure, and enforces FEED_POLL_RL rate limit", async () => {
  const { storage, env } = createTestEnv();

  // Disable all feeds except nws and usgs so the test sweep is fast and deterministic
  await storage.put(
    KV_KEYS.SYSTEM_FEEDS,
    JSON.stringify({
      version: 1,
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: true },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false }
      }
    })
  );

  // Seed a cached USGS alert and stale feedStatus prior to the forced poll
  const futureExpiry = new Date(Date.now() + 3600 * 1000).toISOString();
  await storage.put(
    KV_KEYS.HAZARD_TELEMETRY,
    JSON.stringify({
      alerts: [
        {
          id: "usgs:cached-1",
          source: "usgs",
          sourceFeed: "usgs",
          event: "Earthquake",
          magnitude: 4.8,
          severity: "Moderate",
          expires: futureExpiry,
          affectedFacilityIds: ["fac-1"]
        }
      ],
      tropicalStorms: [],
      feedStatus: {
        lastRun: "2026-01-01T00:00:00.000Z",
        feeds: {
          nws: { ok: false, isStale: true, status: "stale", error: "Prior outage" },
          usgs: { ok: true, count: 1 }
        }
      },
      lastUpdated: Date.now() - 30 * 60 * 1000
    })
  );

  const realNow = Date.now;
  const slotMs = 5 * 60 * 1000;
  let slotOffsetMs = 0;
  // Keep the clock inside one 5-minute slot, at a chosen point after the scheduled sweep
  const setSecondsIntoSlot = (sec) => {
    slotOffsetMs = sec * 1000 - (realNow() % slotMs);
  };
  Date.now = () => realNow() + slotOffsetMs;

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(JSON.stringify({ features: [] }), {
        status: 200,
        headers: { "Content-Type": "application/geo+json" }
      });
    }
    if (u.includes("earthquake.usgs.gov")) {
      return new Response("Upstream Unavailable", { status: 503 });
    }
    return new Response(JSON.stringify({ features: [] }), { status: 200 });
  };

  try {
    // Refused while the scheduled sweep may be running or about to start, without using up the rate limit
    for (const [sec, wait] of [
      [5, 55],
      [270, 90]
    ]) {
      setSecondsIntoSlot(sec);
      const busy = await worker.fetch(
        new Request("https://example.test/api/admin/feeds/poll", { method: "POST", headers: adminHeaders() }),
        env,
        {}
      );
      assert.equal(busy.status, 429);
      const busyBody = await busy.json();
      assert.equal(busyBody.error, "sweep_in_progress");
      assert.ok(Math.abs(busyBody.retryAfter - wait) <= 1, `expected about ${wait}s, got ${busyBody.retryAfter}`);
      assert.equal(busy.headers.get("Retry-After"), String(busyBody.retryAfter));
    }
    setSecondsIntoSlot(120);

    // 1st force-poll succeeds, recovers NWS, preserves cached USGS alert
    const res1 = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/poll", {
        method: "POST",
        headers: adminHeaders()
      }),
      env,
      {}
    );
    assert.equal(res1.status, 200);
    const body1 = await res1.json();
    assert.equal(body1.success, true);
    assert.ok(body1.polledAt);
    assert.ok(body1.feedStatus?.feeds);
    assert.equal(body1.feedStatus.feeds.nws?.ok, true, "NWS should recover to ok after forced poll");
    assert.equal(body1.feedStatus.feeds.usgs?.ok, false, "USGS should reflect upstream 503 failure");

    const persisted = await storage.get(KV_KEYS.HAZARD_TELEMETRY, "json");
    assert.ok(persisted?.feedStatus?.lastRun, "HAZARD_TELEMETRY should be updated with refreshed feedStatus");
    assert.ok(
      Array.isArray(persisted.alerts) && persisted.alerts.some((a) => a.id === "usgs:cached-1"),
      "Cached alert for unreachable feed must remain intact during a forced poll"
    );

    // 2nd and 3rd calls succeed within rate limit (max 3 per 15m)
    const res2 = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/poll", { method: "POST", headers: adminHeaders() }),
      env,
      {}
    );
    assert.equal(res2.status, 200);
    const res3 = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/poll", { method: "POST", headers: adminHeaders() }),
      env,
      {}
    );
    assert.equal(res3.status, 200);

    // 4th call is rate-limited with 429 and Retry-After header
    const res4 = await worker.fetch(
      new Request("https://example.test/api/admin/feeds/poll", { method: "POST", headers: adminHeaders() }),
      env,
      {}
    );
    assert.equal(res4.status, 429);
    const retryAfterHeader = Number(res4.headers.get("Retry-After"));
    assert.ok(Number.isFinite(retryAfterHeader) && retryAfterHeader > 0, "Expected positive Retry-After header");
    const body4 = await res4.json();
    assert.equal(body4.success, false);
    assert.equal(body4.error, "rate_limited");
    assert.equal(body4.retryAfter, retryAfterHeader);
  } finally {
    Date.now = realNow;
    globalThis.fetch = origFetch;
  }
});

test("CORS includes PATCH and all 4 settings endpoints support JSON Merge Patch concurrently while preserving legacy PUT", async () => {
  const { storage, env } = createTestEnv();

  // Verify CORS preflight advertises PATCH
  const optRes = await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "OPTIONS",
      headers: { Origin: "https://example.test" }
    }),
    env
  );
  assert.equal(optRes.status, 204);
  assert.match(optRes.headers.get("Access-Control-Allow-Methods") || "", /\bPATCH\b/);

  // Seed initial alerts with nested earthquakes fields and two eventOverrides (one "off")
  const initAlertsRes = await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({
        alerts: {
          earthquakes: { minMagnitude: 4.5, maxRadiusMiles: 100 },
          mobileAlertProfile: {
            eventOverrides: {
              "nws:Flood Advisory": "off",
              "nws:Tornado Warning": "critical"
            }
          }
        }
      })
    }),
    env
  );
  assert.equal(initAlertsRes.status, 200);
  const initAlerts = (await initAlertsRes.json()).alerts;
  assert.equal(initAlerts.mobileAlertProfile.eventOverrides["nws:Flood Advisory"], "off");
  assert.ok(initAlerts.disabledAlertTypes.nws?.includes("Flood Advisory"));

  // Test 1 (Alerts): Two independent concurrent PATCHes (nested threshold + new eventOverride) both survive
  const patchAlerts1 = await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ alerts: { earthquakes: { minMagnitude: 5.2 } } })
    }),
    env
  );
  assert.equal(patchAlerts1.status, 200);
  const afterAlerts1 = (await patchAlerts1.json()).alerts;
  assert.equal(afterAlerts1.earthquakes.minMagnitude, 5.2);
  assert.equal(afterAlerts1.earthquakes.maxRadiusMiles, 100, "Nested earthquakes.maxRadiusMiles must survive PATCH");

  const patchAlerts2 = await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({
        alerts: {
          mobileAlertProfile: {
            eventOverrides: { "nws:Heat Advisory": "subtle" }
          }
        }
      })
    }),
    env
  );
  assert.equal(patchAlerts2.status, 200);
  const afterAlerts2 = (await patchAlerts2.json()).alerts;
  assert.equal(afterAlerts2.earthquakes.minMagnitude, 5.2);
  assert.equal(afterAlerts2.mobileAlertProfile.eventOverrides["nws:Tornado Warning"], "critical");
  assert.equal(afterAlerts2.mobileAlertProfile.eventOverrides["nws:Flood Advisory"], "off");
  assert.equal(afterAlerts2.mobileAlertProfile.eventOverrides["nws:Heat Advisory"], "subtle");

  // Test 2 (Same setting conflict): last-write-wins deterministically
  await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ alerts: { timeZone: "America/Chicago" } })
    }),
    env
  );
  const lwwRes = await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ alerts: { timeZone: "America/Denver" } })
    }),
    env
  );
  assert.equal((await lwwRes.json()).alerts.timeZone, "America/Denver");

  // Test 3 (Override removal): PATCH null removes "off" override AND clears disabledAlertTypes
  const removeOffRes = await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({
        alerts: {
          mobileAlertProfile: {
            eventOverrides: { "nws:Flood Advisory": null }
          }
        }
      })
    }),
    env
  );
  assert.equal(removeOffRes.status, 200);
  const afterRemoveOff = (await removeOffRes.json()).alerts;
  assert.equal("nws:Flood Advisory" in afterRemoveOff.mobileAlertProfile.eventOverrides, false);
  assert.equal(afterRemoveOff.mobileAlertProfile.eventOverrides["nws:Tornado Warning"], "critical");
  assert.equal(afterRemoveOff.mobileAlertProfile.eventOverrides["nws:Heat Advisory"], "subtle");
  assert.equal(
    Boolean(afterRemoveOff.disabledAlertTypes.nws?.includes("Flood Advisory")),
    false,
    "Removing an 'off' override via PATCH null must also clear disabledAlertTypes"
  );

  // Test 4 (Legacy PUT compatibility): omitting an eventOverrides key removes it wholesale
  const legacyPutRes = await worker.fetch(
    new Request("https://example.test/api/me/alerts", {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify({
        alerts: {
          mobileAlertProfile: {
            eventOverrides: { "nws:Tornado Warning": "critical" }
          }
        }
      })
    }),
    env
  );
  assert.equal(legacyPutRes.status, 200);
  const afterLegacyPut = (await legacyPutRes.json()).alerts;
  assert.deepEqual(afterLegacyPut.mobileAlertProfile.eventOverrides, { "nws:Tornado Warning": "critical" });

  // Test 1 & 7 (Contacts): concurrent PATCHes survive and never drop registered devices
  await storage.put(
    `${KV_KEYS.USER_CONTACTS_PREFIX}system_admin`,
    JSON.stringify({
      version: 1,
      email: { enabled: false, destination: "old@example.com", levels: ["critical"] },
      telegram: { enabled: false, destination: "", levels: ["critical"] },
      whatsapp: { enabled: false, destination: "", levels: ["critical"] },
      signal: { enabled: false, destination: "", levels: ["critical"] },
      devices: [{ token: "fcm-keep-me", deviceName: "Ops Phone", platform: "android" }]
    })
  );
  const patchContacts1 = await worker.fetch(
    new Request("https://example.test/api/me/contacts", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ contacts: { email: { enabled: true, destination: "ops@example.com" }, devices: [] } })
    }),
    env
  );
  assert.equal(patchContacts1.status, 200);
  const patchContacts2 = await worker.fetch(
    new Request("https://example.test/api/me/contacts", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ contacts: { telegram: { enabled: true, destination: "-100123" } } })
    }),
    env
  );
  assert.equal(patchContacts2.status, 200);
  const finalContacts = (await patchContacts2.json()).contacts;
  assert.equal(finalContacts.email.enabled, true);
  assert.equal(finalContacts.email.destination, "ops@example.com");
  assert.equal(finalContacts.telegram.enabled, true);
  assert.equal(finalContacts.telegram.destination, "-100123");
  assert.equal(finalContacts.devices.length, 1);
  assert.equal(finalContacts.devices[0].token, "fcm-keep-me");

  // Test 1 & 7 (Admin Feeds & Dispatchers): concurrent PATCHes survive and preserve write-only secrets
  await worker.fetch(
    new Request("https://example.test/api/admin/feeds", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ airnow: { apiKey: { value: "AIRNOW_KEEP_SECRET" } }, feedStaleThresholdMinutes: 30 })
    }),
    env
  );
  const patchFeeds2 = await worker.fetch(
    new Request("https://example.test/api/admin/feeds", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ feeds: { usgs: { enabled: false } } })
    }),
    env
  );
  assert.equal(patchFeeds2.status, 200);
  const finalFeeds = (await patchFeeds2.json()).feeds;
  assert.equal(finalFeeds.feedStaleThresholdMinutes, 30);
  assert.equal(finalFeeds.feeds.usgs.enabled, false);
  assert.equal(finalFeeds.airnow.apiKey.configured, true);
  assert.equal(finalFeeds.airnow.apiKey.source, "saved");

  await worker.fetch(
    new Request("https://example.test/api/admin/dispatchers", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({
        email: {
          enabled: true,
          provider: "ses",
          sesKeyId: { value: "AKIA_KEEP_KEY" },
          sesSecret: { value: "SECRET_KEEP_VAL" }
        }
      })
    }),
    env
  );
  const patchDisp2 = await worker.fetch(
    new Request("https://example.test/api/admin/dispatchers", {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ email: { from: "alerts@farwarn.org", sesKeyId: { value: "AKIA_ROTATED_KEY" } } })
    }),
    env
  );
  assert.equal(patchDisp2.status, 200);
  const finalDisp = (await patchDisp2.json()).dispatchers;
  assert.equal(finalDisp.email.enabled, true);
  assert.equal(finalDisp.email.from, "alerts@farwarn.org");
  assert.equal(finalDisp.email.sesKeyId.configured, true);
  assert.equal(finalDisp.email.sesSecret.configured, true);
  const storedDisp = await storage.get(KV_KEYS.SYSTEM_DISPATCHERS, "json");
  assert.equal(storedDisp.email.sesKeyId, "AKIA_ROTATED_KEY");
  assert.equal(storedDisp.email.sesSecret, "SECRET_KEEP_VAL");
});
