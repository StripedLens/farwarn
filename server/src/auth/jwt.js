// server/src/auth/jwt.js
// Ponytail: Native Web Crypto RS256 JWT verifier. Zero dependencies.

import { waitForSharedWork } from "../concurrency.js";
import { FETCH_TIMEOUTS, fetchWithTimeout } from "../http.js";

const JWKS_CACHE_TTL_MS = 3600 * 1000;
// How long to wait on another request's key fetch or import before doing it ourselves
const SHARED_WORK_WAIT_MS = 2000;
const MAX_CRYPTO_KEY_CACHE_SIZE = 32;

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

let cachedJwks = null;
let jwksExpiresAt = 0;
let inflightJwksPromise = null;
let jwksGeneration = 0;
const cryptoKeyCache = new Map();
const inflightKeyImports = new Map();

export function _resetJwtKeyCache({ clearCryptoKey = true } = {}) {
  cachedJwks = null;
  jwksExpiresAt = 0;
  inflightJwksPromise = null;
  jwksGeneration += 1;
  inflightKeyImports.clear();
  if (clearCryptoKey) {
    cryptoKeyCache.clear();
  }
}

async function getGooglePublicKeys() {
  const now = Date.now();
  if (cachedJwks && now < jwksExpiresAt) {
    return cachedJwks;
  }

  while (inflightJwksPromise) {
    const shared = inflightJwksPromise;
    const outcome = await waitForSharedWork(shared, SHARED_WORK_WAIT_MS);
    if (outcome.settled) return outcome.value;
    // Abandoned by a cancelled request. The first to notice clears it; the rest join the replacement.
    if (inflightJwksPromise === shared) inflightJwksPromise = null;
  }
  if (cachedJwks && Date.now() < jwksExpiresAt) {
    return cachedJwks;
  }

  const refreshPromise = (async () => {
    try {
      const res = await fetchWithTimeout(
        "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
        {},
        FETCH_TIMEOUTS.authJwks
      );
      if (!res.ok) throw new Error(`Failed to fetch Google JWKS: HTTP ${res.status}`);
      const data = await res.json();

      // Cache for 1 hour and evict previously imported CryptoKey instances
      cachedJwks = Array.isArray(data?.keys) ? data.keys : [];
      jwksExpiresAt = Date.now() + JWKS_CACHE_TTL_MS;
      jwksGeneration += 1;
      cryptoKeyCache.clear();
      inflightKeyImports.clear();
      return cachedJwks;
    } finally {
      if (inflightJwksPromise === refreshPromise) {
        inflightJwksPromise = null;
      }
    }
  })();

  inflightJwksPromise = refreshPromise;
  return refreshPromise;
}

function base64UrlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart(part) {
  try {
    const bytes = base64UrlDecode(part);
    const text = textDecoder.decode(bytes);
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`Invalid JWT segment encoding: ${err.message}`);
  }
}

/**
 * Verifies a Firebase ID token (JWT) using Google's public keys.
 * Returns the decoded token payload if valid, throws on invalid signature/expiry.
 */
export async function verifyFirebaseIdToken(token, expectedProjectId) {
  if (!token || typeof token !== "string") {
    throw new Error("Missing or invalid token format");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid JWT format (expected 3 parts)");
  }

  const [rawHeader, rawPayload, rawSignature] = parts;
  const header = decodeJwtPart(rawHeader);
  const payload = decodeJwtPart(rawPayload);

  if (header.alg !== "RS256") {
    throw new Error(`Unsupported JWT algorithm: ${header.alg}`);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < nowSec) {
    throw new Error("Token has expired");
  }
  if (payload.iat && payload.iat > nowSec + 300) {
    throw new Error("Token issued-at timestamp is invalid");
  }
  if (!payload.sub || typeof payload.sub !== "string") {
    throw new Error("Missing token subject (sub)");
  }

  if (!expectedProjectId || typeof expectedProjectId !== "string") {
    throw new Error("Server misconfiguration: FIREBASE_PROJECT_ID is required to verify tokens.");
  }
  if (payload.aud !== expectedProjectId) {
    throw new Error(`Invalid token audience (aud=${payload.aud}, expected=${expectedProjectId})`);
  }
  if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) {
    throw new Error(`Invalid token issuer (iss=${payload.iss})`);
  }

  // Verify cryptographic signature with Google's public key
  const keys = await getGooglePublicKeys();
  const keysGeneration = jwksGeneration;
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    throw new Error(`Public key not found for kid: ${header.kid}`);
  }

  const cacheKey = typeof header.kid === "string" && header.kid.length > 0 ? header.kid : null;
  let cryptoKey = cacheKey ? cryptoKeyCache.get(cacheKey) : null;
  if (!cryptoKey) {
    const inflightKey = cacheKey ? `${keysGeneration}:${cacheKey}` : null;
    while (!cryptoKey && inflightKey && inflightKeyImports.has(inflightKey)) {
      const shared = inflightKeyImports.get(inflightKey);
      const outcome = await waitForSharedWork(shared, SHARED_WORK_WAIT_MS);
      if (outcome.settled) cryptoKey = outcome.value;
      else {
        if (inflightKeyImports.get(inflightKey) === shared) inflightKeyImports.delete(inflightKey);
        cryptoKey = cryptoKeyCache.get(cacheKey);
      }
    }
    if (!cryptoKey) {
      const importPromise = (async () => {
        try {
          const imported = await crypto.subtle.importKey(
            "jwk",
            jwk,
            { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
            false,
            ["verify"]
          );
          if (cacheKey && keysGeneration === jwksGeneration) {
            if (cryptoKeyCache.size >= MAX_CRYPTO_KEY_CACHE_SIZE) {
              cryptoKeyCache.clear();
            }
            cryptoKeyCache.set(cacheKey, imported);
          }
          return imported;
        } finally {
          if (inflightKey && inflightKeyImports.get(inflightKey) === importPromise) {
            inflightKeyImports.delete(inflightKey);
          }
        }
      })();
      if (inflightKey) {
        inflightKeyImports.set(inflightKey, importPromise);
      }
      cryptoKey = await importPromise;
    }
  }

  const signedData = textEncoder.encode(`${rawHeader}.${rawPayload}`);
  const signature = base64UrlDecode(rawSignature);

  const isValid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, signature, signedData);

  if (!isValid) {
    throw new Error("Cryptographic signature verification failed");
  }

  return {
    uid: payload.user_id || payload.sub,
    email: payload.email || null,
    name: payload.name || payload.email || "User",
    picture: payload.picture || null,
    emailVerified: Boolean(payload.email_verified),
    signInProvider: payload.firebase?.sign_in_provider || null
  };
}
