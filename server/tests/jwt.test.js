// server/tests/jwt.test.js
// Unit tests for JWKS CryptoKey caching, concurrent refresh deduplication, and token verification.

import test from "node:test";
import assert from "node:assert/strict";
import { verifyFirebaseIdToken, _resetJwtKeyCache } from "../src/auth/jwt.js";

const PROJECT_ID = "mission-control-test";
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

function base64UrlEncode(input) {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : Buffer.from(input);
  return buf.toString("base64url");
}

async function generateRsaKeyPair(kid) {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true,
    ["sign", "verify"]
  );
  const jwk = await crypto.subtle.exportKey("jwk", publicKey);
  jwk.kid = kid;
  jwk.alg = "RS256";
  jwk.use = "sig";
  return { kid, jwk, publicKey, privateKey };
}

async function signJwt(
  privateKey,
  { kid, headerOverrides = {}, payloadOverrides = {}, nowSec = Math.floor(Date.now() / 1000) } = {}
) {
  const header = {
    alg: "RS256",
    typ: "JWT",
    kid,
    ...headerOverrides
  };
  const payload = {
    sub: "uid_ops_1",
    user_id: "uid_ops_1",
    email: "ops@example.com",
    name: "Ops Lead",
    picture: "https://example.com/avatar.png",
    email_verified: true,
    aud: PROJECT_ID,
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    iat: nowSec - 30,
    exp: nowSec + 3600,
    firebase: { sign_in_provider: "google.com" },
    ...payloadOverrides
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const unsigned = `${encodedHeader}.${encodedPayload}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64UrlEncode(sig)}`;
}

function jwksResponse(keys) {
  return new Response(JSON.stringify({ keys }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}

test("Auth JWT: caches imported CryptoKey per kid across repeated verifications", async () => {
  const origFetch = globalThis.fetch;
  const origImportKey = crypto.subtle.importKey.bind(crypto.subtle);
  _resetJwtKeyCache();

  const key1 = await generateRsaKeyPair("kid-alpha");
  const key2 = await generateRsaKeyPair("kid-beta");
  const token1 = await signJwt(key1.privateKey, { kid: key1.kid });
  const token2 = await signJwt(key2.privateKey, {
    kid: key2.kid,
    payloadOverrides: { sub: "uid_ops_2", user_id: "uid_ops_2", email: "ops2@example.com" }
  });

  let fetchCalls = 0;
  let importKeyCalls = 0;

  try {
    globalThis.fetch = async (url) => {
      assert.equal(String(url), JWKS_URL);
      fetchCalls += 1;
      return jwksResponse([key1.jwk, key2.jwk]);
    };
    crypto.subtle.importKey = async (...args) => {
      importKeyCalls += 1;
      return origImportKey(...args);
    };

    const user1a = await verifyFirebaseIdToken(token1, PROJECT_ID);
    const user1b = await verifyFirebaseIdToken(token1, PROJECT_ID);
    const user1c = await verifyFirebaseIdToken(token1, PROJECT_ID);

    assert.equal(fetchCalls, 1, "JWKS should be fetched once");
    assert.equal(importKeyCalls, 1, "importKey should be called once for kid-alpha");
    assert.deepEqual(user1a, {
      uid: "uid_ops_1",
      email: "ops@example.com",
      name: "Ops Lead",
      picture: "https://example.com/avatar.png",
      emailVerified: true,
      signInProvider: "google.com"
    });
    assert.deepEqual(user1b, user1a);
    assert.deepEqual(user1c, user1a);

    // Second distinct kid in the same JWKS imports once and is then cached
    const user2a = await verifyFirebaseIdToken(token2, PROJECT_ID);
    const user2b = await verifyFirebaseIdToken(token2, PROJECT_ID);

    assert.equal(fetchCalls, 1, "JWKS should still be served from cache");
    assert.equal(importKeyCalls, 2, "importKey should be called once per distinct kid");
    assert.equal(user2a.uid, "uid_ops_2");
    assert.deepEqual(user2b, user2a);
  } finally {
    _resetJwtKeyCache();
    crypto.subtle.importKey = origImportKey;
    globalThis.fetch = origFetch;
  }
});

test("Auth JWT: evicts cached CryptoKey on JWKS TTL expiry and handles key rotation", async () => {
  const origFetch = globalThis.fetch;
  const origImportKey = crypto.subtle.importKey.bind(crypto.subtle);
  const origDateNow = Date.now;
  _resetJwtKeyCache();

  let fakeNow = 1_750_000_000_000;
  const nowSec = Math.floor(fakeNow / 1000);

  // Two distinct keypairs sharing the same kid to prove stale CryptoKey is evicted on rotation
  const keyOld = await generateRsaKeyPair("kid-rotate");
  const keyNew = await generateRsaKeyPair("kid-rotate");

  const tokenOld = await signJwt(keyOld.privateKey, {
    kid: "kid-rotate",
    nowSec,
    payloadOverrides: { exp: nowSec + 10_000 }
  });
  const tokenNew = await signJwt(keyNew.privateKey, {
    kid: "kid-rotate",
    nowSec,
    payloadOverrides: { exp: nowSec + 10_000 }
  });

  let activeKeys = [keyOld.jwk];
  let fetchCalls = 0;
  let importKeyCalls = 0;

  try {
    Date.now = () => fakeNow;
    globalThis.fetch = async () => {
      fetchCalls += 1;
      return jwksResponse(activeKeys);
    };
    crypto.subtle.importKey = async (...args) => {
      importKeyCalls += 1;
      return origImportKey(...args);
    };

    const first = await verifyFirebaseIdToken(tokenOld, PROJECT_ID);
    assert.equal(first.uid, "uid_ops_1");
    assert.equal(fetchCalls, 1);
    assert.equal(importKeyCalls, 1);

    // Advance past the 1-hour JWKS TTL and rotate key material under the same kid
    fakeNow += 3600 * 1000 + 1;
    activeKeys = [keyNew.jwk];

    const second = await verifyFirebaseIdToken(tokenNew, PROJECT_ID);
    assert.equal(second.uid, "uid_ops_1");
    assert.equal(fetchCalls, 2, "JWKS should re-fetch after 1-hour TTL expiry");
    assert.equal(importKeyCalls, 2, "Cached CryptoKey should be evicted on JWKS refresh");

    // Token signed by the old key must now fail cryptographic verification
    await assert.rejects(
      async () => verifyFirebaseIdToken(tokenOld, PROJECT_ID),
      /Cryptographic signature verification failed/
    );
    assert.equal(importKeyCalls, 2, "Verification failure should still reuse the freshly cached CryptoKey");
  } finally {
    _resetJwtKeyCache();
    Date.now = origDateNow;
    crypto.subtle.importKey = origImportKey;
    globalThis.fetch = origFetch;
  }
});

test("Auth JWT: deduplicates concurrent JWKS refreshes and recovers cleanly after fetch failure", async () => {
  const origFetch = globalThis.fetch;
  const origImportKey = crypto.subtle.importKey.bind(crypto.subtle);
  _resetJwtKeyCache();

  const key = await generateRsaKeyPair("kid-concurrent");
  const token = await signJwt(key.privateKey, { kid: key.kid });

  let fetchCalls = 0;
  let importKeyCalls = 0;
  let shouldFailFetch = false;

  try {
    globalThis.fetch = async () => {
      fetchCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      if (shouldFailFetch) {
        return new Response("upstream unavailable", { status: 503 });
      }
      return jwksResponse([key.jwk]);
    };
    crypto.subtle.importKey = async (...args) => {
      importKeyCalls += 1;
      return origImportKey(...args);
    };

    // 1. Cold start: 10 concurrent verifications share 1 JWKS fetch and 1 importKey
    const results = await Promise.all(Array.from({ length: 10 }, () => verifyFirebaseIdToken(token, PROJECT_ID)));
    assert.equal(fetchCalls, 1, "10 concurrent cold callers should perform exactly 1 JWKS fetch");
    assert.equal(importKeyCalls, 1, "10 concurrent cold callers should perform exactly 1 importKey");
    assert.ok(results.every((u) => u.uid === "uid_ops_1"));

    // 2. Failed JWKS fetch: concurrent callers share 1 failing fetch, inflight promise resets in finally
    _resetJwtKeyCache();
    shouldFailFetch = true;
    const failed = await Promise.allSettled([
      verifyFirebaseIdToken(token, PROJECT_ID),
      verifyFirebaseIdToken(token, PROJECT_ID),
      verifyFirebaseIdToken(token, PROJECT_ID)
    ]);
    assert.ok(failed.every((r) => r.status === "rejected" && /HTTP 503/.test(r.reason.message)));
    assert.equal(fetchCalls, 2, "Concurrent callers during failure should still share 1 JWKS fetch");

    // 3. Subsequent call after failure retries cleanly and succeeds
    shouldFailFetch = false;
    const recovered = await verifyFirebaseIdToken(token, PROJECT_ID);
    assert.equal(recovered.uid, "uid_ops_1");
    assert.equal(fetchCalls, 3, "Next caller after rejection should retry JWKS fetch cleanly");
    assert.equal(importKeyCalls, 2);
  } finally {
    _resetJwtKeyCache();
    crypto.subtle.importKey = origImportKey;
    globalThis.fetch = origFetch;
  }
});

test("Auth JWT: preserves invalid signature, unknown kid, and claim validation errors", async () => {
  const origFetch = globalThis.fetch;
  _resetJwtKeyCache();

  const key = await generateRsaKeyPair("kid-valid");
  const wrongKey = await generateRsaKeyPair("kid-valid");
  const validToken = await signJwt(key.privateKey, { kid: "kid-valid" });
  const badSigToken = await signJwt(wrongKey.privateKey, { kid: "kid-valid" });
  const unknownKidToken = await signJwt(key.privateKey, { kid: "kid-missing" });
  const expiredToken = await signJwt(key.privateKey, {
    kid: "kid-valid",
    payloadOverrides: { exp: Math.floor(Date.now() / 1000) - 60 }
  });

  try {
    globalThis.fetch = async () => jwksResponse([key.jwk]);

    // Warm the cache first
    const okUser = await verifyFirebaseIdToken(validToken, PROJECT_ID);
    assert.equal(okUser.uid, "uid_ops_1");

    // Invalid signature against cached CryptoKey
    await assert.rejects(
      async () => verifyFirebaseIdToken(badSigToken, PROJECT_ID),
      /Cryptographic signature verification failed/
    );

    // Unknown kid
    await assert.rejects(
      async () => verifyFirebaseIdToken(unknownKidToken, PROJECT_ID),
      /Public key not found for kid: kid-missing/
    );

    // Expired token
    await assert.rejects(async () => verifyFirebaseIdToken(expiredToken, PROJECT_ID), /Token has expired/);
  } finally {
    _resetJwtKeyCache();
    globalThis.fetch = origFetch;
  }
});

test("Auth JWT: stalled JWKS fetch rejects with TimeoutError, clears inflightJwksPromise, and allows next verification to succeed", async () => {
  const origFetch = globalThis.fetch;
  const origTimeoutOverride = globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;
  _resetJwtKeyCache();

  const key = await generateRsaKeyPair("kid-timeout");
  const token = await signJwt(key.privateKey, { kid: key.kid });

  let fetchCalls = 0;
  let shouldStall = true;

  try {
    globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = 40;
    globalThis.fetch = async (url, init = {}) => {
      assert.equal(String(url), JWKS_URL);
      assert.ok(init?.signal, "Expected AbortSignal to be passed to Google JWKS fetch");
      fetchCalls += 1;
      if (shouldStall) {
        return await new Promise((resolve, reject) => {
          const socketTimer = setTimeout(() => resolve(jwksResponse([key.jwk])), 60000);
          if (init.signal.aborted) {
            clearTimeout(socketTimer);
            return reject(init.signal.reason || new DOMException("Timed out", "TimeoutError"));
          }
          init.signal.addEventListener(
            "abort",
            () => {
              clearTimeout(socketTimer);
              reject(init.signal.reason || new DOMException("Timed out", "TimeoutError"));
            },
            { once: true }
          );
        });
      }
      return jwksResponse([key.jwk]);
    };

    // Concurrent logins during a stall share 1 timed fetch and all reject with TimeoutError
    const settled = await Promise.allSettled([
      verifyFirebaseIdToken(token, PROJECT_ID),
      verifyFirebaseIdToken(token, PROJECT_ID)
    ]);
    assert.equal(fetchCalls, 1, "Concurrent callers during stall should share 1 JWKS fetch");
    for (const outcome of settled) {
      assert.equal(outcome.status, "rejected");
      assert.equal(outcome.reason?.name, "TimeoutError");
      assert.match(outcome.reason?.message || "", /timed out/i);
    }

    // inflightJwksPromise was cleared in finally, so the next verification retries and succeeds
    shouldStall = false;
    const recovered = await verifyFirebaseIdToken(token, PROJECT_ID);
    assert.equal(recovered.uid, "uid_ops_1");
    assert.equal(fetchCalls, 2, "Subsequent verification after timeout should retry JWKS fetch");
  } finally {
    _resetJwtKeyCache();
    globalThis.fetch = origFetch;
    if (origTimeoutOverride === undefined) {
      delete globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;
    } else {
      globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = origTimeoutOverride;
    }
  }
});

test("Auth JWT: sign-ins recover when the request fetching the keys was cancelled and never finishes", async () => {
  const origFetch = globalThis.fetch;
  _resetJwtKeyCache();
  const key = await generateRsaKeyPair("kid-cancelled");
  const token = await signJwt(key.privateKey, { kid: key.kid });
  let fetchCalls = 0;

  try {
    // Like a cancelled Workers request: neither resolves nor rejects, not even on its timeout
    globalThis.fetch = () => {
      fetchCalls += 1;
      return fetchCalls === 1 ? new Promise(() => {}) : Promise.resolve(jwksResponse([key.jwk]));
    };
    verifyFirebaseIdToken(token, PROJECT_ID);

    const users = await Promise.all(Array.from({ length: 5 }, () => verifyFirebaseIdToken(token, PROJECT_ID)));
    assert.ok(users.every((u) => u.uid === "uid_ops_1"));
    assert.equal(fetchCalls, 2, "Waiting sign-ins should share one replacement fetch");
  } finally {
    _resetJwtKeyCache();
    globalThis.fetch = origFetch;
  }
});

test("Auth JWT: sign-ins recover when the request importing the key was cancelled and never finishes", async () => {
  const origFetch = globalThis.fetch;
  const origImportKey = crypto.subtle.importKey.bind(crypto.subtle);
  _resetJwtKeyCache();
  const key = await generateRsaKeyPair("kid-import-cancelled");
  const token = await signJwt(key.privateKey, { kid: key.kid });
  let importCalls = 0;

  try {
    globalThis.fetch = async () => jwksResponse([key.jwk]);
    crypto.subtle.importKey = (...args) => {
      importCalls += 1;
      return importCalls === 1 ? new Promise(() => {}) : origImportKey(...args);
    };
    const users = Array.from({ length: 4 }, () => verifyFirebaseIdToken(token, PROJECT_ID)).slice(1);
    assert.ok((await Promise.all(users)).every((u) => u.uid === "uid_ops_1"));
    assert.equal(importCalls, 2, "Waiting sign-ins should share one replacement import");
  } finally {
    _resetJwtKeyCache();
    crypto.subtle.importKey = origImportKey;
    globalThis.fetch = origFetch;
  }
});
