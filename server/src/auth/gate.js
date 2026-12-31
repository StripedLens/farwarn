// server/src/auth/gate.js
// Ponytail: Approval Gate & RBAC check with timing-safe comparison and brute-force protection.

import { verifyFirebaseIdToken } from "./jwt.js";
import { getConfig } from "../config.js";
import { getSystemFeeds } from "../settings-store.js";
import { reportIssue } from "../issues.js";
import { AUTH_POLICY, KV_KEYS } from "../pipeline-metadata.js";
import {
  normalizeUserRole,
  saveUserRecord,
  createDefaultUserPrefs,
  getUsersRegistry,
  getUsersRegistryMutationVersion,
  reconcileBootstrapAdminWorkspace
} from "../users.js";

const SYS_ADMIN_UID_CACHE_TTL_MS = 60_000;
const kvSysAdminUidCache = new Map();
let storageSysAdminUidCaches = new WeakMap();

function getSysAdminCacheBucket(storage) {
  if (!storage || typeof storage !== "object") return kvSysAdminUidCache;
  if (storage.kv) return kvSysAdminUidCache;
  const scopeKey = storage.db || storage;
  let bucket = storageSysAdminUidCaches.get(scopeKey);
  if (!bucket) {
    bucket = new Map();
    storageSysAdminUidCaches.set(scopeKey, bucket);
  }
  return bucket;
}

export function _resetSysAdminIdentityCache() {
  kvSysAdminUidCache.clear();
  storageSysAdminUidCaches = new WeakMap();
}

async function resolveSysAdminIdentity(env, storage) {
  const bootstrapEmail = (env.BOOTSTRAP_ADMIN_EMAIL || "").toLowerCase().trim();
  if (bootstrapEmail && storage) {
    const now = Date.now();
    const version = getUsersRegistryMutationVersion();
    const cache = getSysAdminCacheBucket(storage);
    const cached = cache.get(bootstrapEmail);

    if (cached && cached.expiresAt > now && cached.version === version) {
      if (cached.uid === null) {
        return {
          uid: "system_admin",
          email: env.BOOTSTRAP_ADMIN_EMAIL || "admin@system.local",
          name: "System Administrator",
          role: "admin",
          isSysAdmin: true
        };
      }
      const directRecord = await storage.get(`${KV_KEYS.USER_PREFIX}${cached.uid}`, "json");
      if (
        directRecord &&
        directRecord.uid === cached.uid &&
        (directRecord.email || "").toLowerCase().trim() === bootstrapEmail
      ) {
        return {
          ...directRecord,
          role: "admin",
          isSysAdmin: true
        };
      }
      cache.delete(bootstrapEmail);
    }

    const registry = await getUsersRegistry(storage);
    const matched = Object.values(registry || {}).find(
      (u) => u?.uid && u.uid !== "system_admin" && (u.email || "").toLowerCase().trim() === bootstrapEmail
    );
    if (matched) {
      const fullRecord = await storage.get(`${KV_KEYS.USER_PREFIX}${matched.uid}`, "json");
      const hydrated =
        fullRecord && typeof fullRecord === "object"
          ? {
              ...matched,
              ...fullRecord,
              prefs: fullRecord.prefs ?? matched.prefs
            }
          : matched;
      cache.set(bootstrapEmail, {
        uid: matched.uid,
        expiresAt: now + SYS_ADMIN_UID_CACHE_TTL_MS,
        version: getUsersRegistryMutationVersion()
      });
      return {
        ...hydrated,
        role: "admin",
        isSysAdmin: true
      };
    }

    cache.set(bootstrapEmail, {
      uid: null,
      expiresAt: now + SYS_ADMIN_UID_CACHE_TTL_MS,
      version: getUsersRegistryMutationVersion()
    });
  }
  return {
    uid: "system_admin",
    email: env.BOOTSTRAP_ADMIN_EMAIL || "admin@system.local",
    name: "System Administrator",
    role: "admin",
    isSysAdmin: true
  };
}

/**
 * Constant-time string comparison to prevent timing side-channel attacks against secrets.
 */
export function constantTimeCompare(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const aLen = a.length;
  const bLen = b.length;
  let result = aLen ^ bLen;
  for (let i = 0; i < Math.max(aLen, bLen); i++) {
    const charA = i < aLen ? a.charCodeAt(i) : 0;
    const charB = i < bLen ? b.charCodeAt(i) : 0;
    result |= charA ^ charB;
  }
  return result === 0;
}

/**
 * Rate-limiting on failed authentication attempts per IP address.
 */
const CLEAN_IP_CACHE_TTL_MS = 20_000;
const MAX_RATE_LIMIT_CACHE_ENTRIES = 1000;

const failedAuthIps = new Set();
const ipFailureCounts = new Map();
const ipBlockedUntil = new Map();
const ipCleanUntil = new Map();

function evictOldestToLimit(collection, maxEntries) {
  while (collection.size >= maxEntries) {
    const oldestKey = collection.keys().next().value;
    if (oldestKey === undefined) break;
    collection.delete(oldestKey);
  }
}

function pruneRateLimitCaches(now) {
  if (
    ipBlockedUntil.size < MAX_RATE_LIMIT_CACHE_ENTRIES &&
    ipFailureCounts.size < MAX_RATE_LIMIT_CACHE_ENTRIES &&
    ipCleanUntil.size < MAX_RATE_LIMIT_CACHE_ENTRIES &&
    failedAuthIps.size < MAX_RATE_LIMIT_CACHE_ENTRIES
  ) {
    return;
  }

  for (const [ip, blockedUntil] of ipBlockedUntil.entries()) {
    if (blockedUntil <= now) {
      ipBlockedUntil.delete(ip);
    }
  }
  for (const [ip, cleanUntil] of ipCleanUntil.entries()) {
    if (cleanUntil <= now) {
      ipCleanUntil.delete(ip);
    }
  }
  for (const [ip, entry] of ipFailureCounts.entries()) {
    if (!entry || entry.expiresAt <= now) {
      ipFailureCounts.delete(ip);
      if (!ipBlockedUntil.has(ip)) {
        failedAuthIps.delete(ip);
      }
    }
  }

  evictOldestToLimit(ipBlockedUntil, MAX_RATE_LIMIT_CACHE_ENTRIES);
  evictOldestToLimit(ipCleanUntil, MAX_RATE_LIMIT_CACHE_ENTRIES);
  evictOldestToLimit(ipFailureCounts, MAX_RATE_LIMIT_CACHE_ENTRIES);
  evictOldestToLimit(failedAuthIps, MAX_RATE_LIMIT_CACHE_ENTRIES);
}

function parseAuthFailRecord(rawRecord) {
  if (!rawRecord || typeof rawRecord !== "object" || Array.isArray(rawRecord)) {
    return { count: 0, blockedUntil: 0 };
  }
  const count = typeof rawRecord.count === "number" && Number.isFinite(rawRecord.count) ? rawRecord.count : 0;
  const blockedUntil =
    typeof rawRecord.blockedUntil === "number" && Number.isFinite(rawRecord.blockedUntil) ? rawRecord.blockedUntil : 0;
  return { count, blockedUntil };
}

export async function checkAuthRateLimit(storage, clientIp) {
  if (!clientIp || !storage) return { allowed: true };
  const now = Date.now();

  // Check fast in-memory ban cache first (0 KV operations)
  const memoryBan = ipBlockedUntil.get(clientIp);
  if (memoryBan !== undefined) {
    if (memoryBan > now) {
      const retryAfter = Math.ceil((memoryBan - now) / 1000);
      return { allowed: false, retryAfter };
    }
    ipBlockedUntil.delete(clientIp);
  }

  // Check short-lived clean-IP cache to reduce KV reads for normal traffic
  const cleanUntil = ipCleanUntil.get(clientIp);
  if (cleanUntil !== undefined) {
    if (cleanUntil > now) {
      return { allowed: true };
    }
    ipCleanUntil.delete(clientIp);
  }

  const key = `${KV_KEYS.AUTH_FAIL_PREFIX}${clientIp}`;
  let rawRecord = null;
  try {
    rawRecord = await storage.get(key, "json");
  } catch {
    rawRecord = null;
  }
  const record = parseAuthFailRecord(rawRecord);

  if (record.blockedUntil > now) {
    ipCleanUntil.delete(clientIp);
    pruneRateLimitCaches(now);
    ipBlockedUntil.set(clientIp, record.blockedUntil);
    const retryAfter = Math.ceil((record.blockedUntil - now) / 1000);
    return { allowed: false, retryAfter };
  }

  ipBlockedUntil.delete(clientIp);
  pruneRateLimitCaches(now);
  ipCleanUntil.set(clientIp, now + CLEAN_IP_CACHE_TTL_MS);
  return { allowed: true };
}

export async function recordAuthFailure(storage, clientIp) {
  reportIssue("auth_rejected");
  if (!clientIp || !storage) return;
  const now = Date.now();
  const lockoutMs = AUTH_POLICY.lockoutDurationSeconds * 1000;
  ipCleanUntil.delete(clientIp);
  pruneRateLimitCaches(now);
  failedAuthIps.add(clientIp);

  // Track failed attempts in memory to shield Cloudflare KV from burning write quotas
  const existing = ipFailureCounts.get(clientIp);
  const prevCount = existing && existing.expiresAt > now ? existing.count : 0;
  const currentCount = prevCount + 1;
  ipFailureCounts.set(clientIp, { count: currentCount, expiresAt: now + lockoutMs });

  // If under threshold, do NOT write to KV (saves KV writes on typos & casual probes)
  if (currentCount < AUTH_POLICY.lockoutThresholdAttempts) {
    return;
  }

  // Threshold reached: enforce fixed 15-minute ban in memory and persist 1 single ban record to KV
  const blockedUntil = now + lockoutMs;
  ipBlockedUntil.set(clientIp, blockedUntil);

  const key = `${KV_KEYS.AUTH_FAIL_PREFIX}${clientIp}`;
  const record = { count: currentCount, blockedUntil };
  await storage.put(key, JSON.stringify(record), { expirationTtl: AUTH_POLICY.lockoutDurationSeconds });
}

export async function clearAuthFailure(storage, clientIp) {
  if (!clientIp || !storage) return;
  ipFailureCounts.delete(clientIp);
  ipBlockedUntil.delete(clientIp);
  if (!failedAuthIps.has(clientIp)) return;
  failedAuthIps.delete(clientIp);
  await storage.delete(`${KV_KEYS.AUTH_FAIL_PREFIX}${clientIp}`);
}

/**
 * Normalizes an IP address string by trimming whitespace and stripping IPv4-mapped IPv6 prefixes (::ffff:).
 */
export function normalizeClientIp(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  return trimmed.replace(/^::ffff:/i, "");
}

function parseRightmostForwardedIp(headerValue) {
  if (!headerValue) return null;
  const parts = String(headerValue)
    .split(",")
    .map((part) => normalizeClientIp(part))
    .filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : null;
}

/**
 * Resolves the trusted client IP for auth rate limiting.
 * - Standalone mode: keys on the TCP peer socket IP by default; only trusts X-Forwarded-For (rightmost hop)
 *   or CF-Connecting-IP when env.TRUST_PROXY === "true".
 * - Cloudflare Workers mode: continues prioritizing CF-Connecting-IP (overwritten by Cloudflare at the edge).
 */
export function resolveClientIp(req, env = {}, ctx = {}) {
  const peerIp = normalizeClientIp(ctx?.peerIp) || normalizeClientIp(req.socket?.remoteAddress);
  const isStandalone = env?.RUNTIME_MODE === "standalone";
  const trustProxy = String(env?.TRUST_PROXY || "").toLowerCase() === "true";

  if (isStandalone) {
    if (trustProxy) {
      return (
        parseRightmostForwardedIp(req.headers.get("x-forwarded-for")) ||
        normalizeClientIp(req.headers.get("cf-connecting-ip")) ||
        peerIp ||
        "127.0.0.1"
      );
    }
    return peerIp || "127.0.0.1";
  }

  return (
    normalizeClientIp(req.headers.get("cf-connecting-ip")) ||
    peerIp ||
    (trustProxy ? parseRightmostForwardedIp(req.headers.get("x-forwarded-for")) : null) ||
    "127.0.0.1"
  );
}

export const AUTH_ERROR_MESSAGES = Object.freeze({
  invalidAdminKey: "The administrator key was not recognized. Check the key and try again.",
  unauthorized: "Sign-in is required to continue. Please sign in and try again.",
  sessionExpired: "Your sign-in session has expired. Please sign in again.",
  invalidToken: "Your sign-in token is not valid. Please sign in again.",
  clockSkew:
    "Your sign-in session could not be verified because the device clock may be out of sync. Check your clock and sign in again.",
  verificationUnavailable:
    "Sign-in verification is temporarily unavailable. Please try again shortly or contact your administrator.",
  mobileBadRequest: "The sign-in request could not be read. Please start sign-in again from the app.",
  mobileSessionInvalid:
    "Your mobile sign-in session is missing or expired. Please start sign-in again from the FarWarn app.",
  mobileGoogleNotConfigured:
    "Team sign-in is not configured on this server. Contact your administrator or sign in with an administrator key.",
  mobileHandshakeFailed: "Sign-in could not be completed. Please return to the app and sign in again.",
  mobileCodeInFlight: "This sign-in attempt is already being completed. Please wait a moment or try signing in again.",
  mobileCodeUsedOrInvalid:
    "This sign-in session is invalid or has already been used. Please sign in again from the app.",
  mobileCodeExpired: "Your sign-in session has expired. Please sign in again from the app.",
  mobileStateMismatch: "Sign-in verification did not match your session. Please sign in again from the app.",
  mobileVerifierFailed: "Sign-in verification failed. Please return to the app and sign in again.",
  mobileSetupSignInRequired: "Please sign in again before completing mobile setup.",
  mobileSetupInvalid: "Sign-in setup details were invalid. Please start sign-in again from the app."
});

export function translateTokenVerifierError(err) {
  const raw = String(err?.message || "");
  if (raw.includes("Token has expired")) {
    return AUTH_ERROR_MESSAGES.sessionExpired;
  }
  if (raw.includes("FIREBASE_PROJECT_ID") || raw.includes("Failed to fetch Google JWKS")) {
    return AUTH_ERROR_MESSAGES.verificationUnavailable;
  }
  if (raw.includes("issued-at timestamp")) {
    return AUTH_ERROR_MESSAGES.clockSkew;
  }
  return AUTH_ERROR_MESSAGES.invalidToken;
}

/**
 * Authenticates request and enforces the Admin Approval Gate.
 * Returns { ok: true, user } or { ok: false, status, error, message }.
 */
export async function authenticateAndAuthorize(req, env, storage, ctx = {}) {
  const clientIp = resolveClientIp(req, env, ctx);

  // Check brute-force lockout
  const rateLimit = await checkAuthRateLimit(storage, clientIp);
  if (!rateLimit.allowed) {
    return {
      ok: false,
      status: 429,
      error: "rate_limited",
      message: `Too many failed authentication attempts. Temporarily blocked for ${rateLimit.retryAfter}s.`
    };
  }

  // 1. Sys Admin / CLI Bypass via ADMIN_API_KEY (Constant-time comparison)
  const explicitAdminKey = req.headers.get("x-admin-key");
  const authHeader = req.headers.get("authorization");
  const configuredAdminKey = typeof env.ADMIN_API_KEY === "string" ? env.ADMIN_API_KEY.trim() : "";

  if (configuredAdminKey) {
    if (explicitAdminKey) {
      const match = constantTimeCompare(explicitAdminKey.trim(), configuredAdminKey);
      if (match) {
        await clearAuthFailure(storage, clientIp);
        return {
          ok: true,
          user: await resolveSysAdminIdentity(env, storage)
        };
      } else {
        await recordAuthFailure(storage, clientIp);
        return {
          ok: false,
          status: 401,
          error: "invalid_admin_key",
          message: AUTH_ERROR_MESSAGES.invalidAdminKey
        };
      }
    }

    if (authHeader) {
      const rawKey = authHeader.replace(/^Bearer\s+/i, "").trim();
      const match = constantTimeCompare(rawKey, configuredAdminKey);
      if (match) {
        await clearAuthFailure(storage, clientIp);
        return {
          ok: true,
          user: await resolveSysAdminIdentity(env, storage)
        };
      }
    }
  } else if (explicitAdminKey) {
    await recordAuthFailure(storage, clientIp);
    return {
      ok: false,
      status: 401,
      error: "invalid_admin_key",
      message: AUTH_ERROR_MESSAGES.invalidAdminKey
    };
  }

  // 2. Firebase Bearer Token Authentication
  if (!authHeader?.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "unauthorized",
      message: AUTH_ERROR_MESSAGES.unauthorized
    };
  }

  const idToken = authHeader.substring(7).trim();
  const isProduction =
    (typeof process !== "undefined" && process?.env?.NODE_ENV === "production") || env.NODE_ENV === "production";
  const allowTestTokens = env.ALLOW_TEST_TOKENS === "true" && !isProduction;
  let decodedUser;
  if (allowTestTokens && idToken.startsWith("test:")) {
    const parts = idToken.split(":");
    decodedUser = {
      uid: parts[1] || "test_uid",
      email: parts[2] || "test@example.com",
      name: "Test User",
      emailVerified: true
    };
  } else {
    try {
      const projectId = env.FIREBASE_PROJECT_ID;
      decodedUser = await verifyFirebaseIdToken(idToken, projectId);
    } catch (err) {
      const rawMessage = String(err?.message || "");
      console.warn("[auth] Token verification failed:", rawMessage || err);
      // Do not count normal 1-hour JWT expiration from background tabs/apps as brute-force
      if (!rawMessage.includes("Token has expired")) {
        await recordAuthFailure(storage, clientIp);
      } else {
        reportIssue("sign_in_expired");
      }
      return {
        ok: false,
        status: 401,
        error: "invalid_token",
        message: translateTokenVerifierError(err)
      };
    }
  }

  // Enforce email verification to prevent unverified email account takeover
  if (!decodedUser.emailVerified || !decodedUser.email) {
    return {
      ok: false,
      status: 403,
      error: "email_unverified",
      message:
        "Access restricted: Email address must be verified with authentication provider before accessing Mission Control."
    };
  }

  // Disable email/password Firebase tokens in favor of verified OAuth providers
  if (decodedUser.signInProvider === AUTH_POLICY.disabledSignInProvider) {
    return {
      ok: false,
      status: 403,
      error: AUTH_POLICY.disabledSignInErrorCode,
      message: "Email/password login is disabled. Please use Google sign-in."
    };
  }

  // 3. User Record & Approval Check in Storage
  const userKey = `${KV_KEYS.USER_PREFIX}${decodedUser.uid}`;
  let userRecord = await storage.get(userKey, "json");

  // Bootstrap Admin Check
  const bootstrapEmail = (env.BOOTSTRAP_ADMIN_EMAIL || "").toLowerCase().trim();
  const userEmail = (decodedUser.email || "").toLowerCase().trim();
  const isBootstrapMatch = bootstrapEmail && userEmail === bootstrapEmail;

  if (!userRecord) {
    if (isBootstrapMatch) {
      const sysCfg = await getConfig(storage);
      const { sysPrefs } = await reconcileBootstrapAdminWorkspace(
        storage,
        decodedUser.uid,
        decodedUser.email,
        decodedUser.name || "Bootstrap Admin"
      );
      const defaultPrefs = createDefaultUserPrefs(sysCfg, { uid: decodedUser.uid, email: decodedUser.email }, true);
      userRecord = {
        uid: decodedUser.uid,
        email: decodedUser.email,
        name: decodedUser.name || "Bootstrap Admin",
        picture: decodedUser.picture || null,
        role: "admin",
        status: "approved",
        createdAt: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
        approvedBy: "system:bootstrap",
        systemAdminMerged: true,
        prefs: sysPrefs ? { ...defaultPrefs, ...sysPrefs } : defaultPrefs
      };
      await saveUserRecord(storage, userRecord);
      await clearAuthFailure(storage, clientIp);
      return { ok: true, user: userRecord };
    }

    // Check Pre-Approved Invite in Storage (Option 2)
    const inviteKey = `${KV_KEYS.INVITE_PREFIX}${userEmail}`;
    const inviteRecord = await storage.get(inviteKey, "json");
    if (inviteRecord) {
      const sysCfg = await getConfig(storage);
      const assignedRole = normalizeUserRole(inviteRecord.role || "user");
      userRecord = {
        uid: decodedUser.uid,
        email: decodedUser.email,
        name: decodedUser.name || inviteRecord.name || "",
        picture: decodedUser.picture || null,
        role: assignedRole,
        status: "approved",
        createdAt: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
        approvedBy: inviteRecord.invitedBy || "admin:invite",
        prefs: createDefaultUserPrefs(
          sysCfg,
          { uid: decodedUser.uid, email: decodedUser.email },
          assignedRole === "admin"
        )
      };
      await saveUserRecord(storage, userRecord);
      await storage.delete(inviteKey); // Consume invite
      await clearAuthFailure(storage, clientIp);
      return { ok: true, user: userRecord };
    }

    // Evaluate Registration Policy (stored in SYSTEM_FEEDS with lazy fallback to SYSTEM_CONFIG)
    const systemFeeds = await getSystemFeeds(storage, env);
    const policy = systemFeeds.auth?.policy || AUTH_POLICY.defaultRegistrationPolicy;

    if (policy === "invite_only") {
      return {
        ok: false,
        status: 403,
        error: "account_not_invited",
        message:
          "Access restricted: An administrator must add your email address to Mission Control before you can sign in."
      };
    }

    if (policy === "domain_whitelist") {
      const allowedDomains = (systemFeeds.auth?.allowedDomains || env.ALLOWED_EMAIL_DOMAINS || "")
        .split(",")
        .map((d) => d.trim().toLowerCase().replace(/^@+/, "").trim())
        .filter(Boolean);
      const domain = userEmail.split("@")[1];
      if (!domain || !allowedDomains.includes(domain)) {
        return {
          ok: false,
          status: 403,
          error: "domain_not_allowed",
          message: `Access restricted: Email domain '@${domain || "unknown"}' is not authorized for sign in or registration.`
        };
      }
    }

    // Allowed to enter pending approval queue (domain_whitelist match or open policy)
    userRecord = {
      uid: decodedUser.uid,
      email: decodedUser.email,
      name: decodedUser.name || "",
      picture: decodedUser.picture || null,
      role: "none",
      status: "pending_approval",
      createdAt: new Date().toISOString(),
      approvedAt: null,
      approvedBy: null
    };
    await saveUserRecord(storage, userRecord);
    return {
      ok: false,
      status: 403,
      error: "account_pending_approval",
      message: "Your account is awaiting administrator approval. Zero view access is granted until verified."
    };
  }

  // Check Account Status
  if (userRecord.status === "disabled") {
    return {
      ok: false,
      status: 403,
      error: "account_disabled",
      message: "Your account has been deactivated by an administrator."
    };
  }

  if (userRecord.status === "pending_approval") {
    return {
      ok: false,
      status: 403,
      error: "account_pending_approval",
      message: "Your account is awaiting administrator approval."
    };
  }

  // Normalize legacy roles, hydrate missing prefs, sync Google profile avatar, and merge any system_admin workspace
  const normalizedRole = normalizeUserRole(userRecord.role);
  const pictureChanged = Boolean(decodedUser.picture && userRecord.picture !== decodedUser.picture);
  const needsSysAdminMerge = isBootstrapMatch && !userRecord.systemAdminMerged;
  if (userRecord.role !== normalizedRole || !userRecord.prefs || pictureChanged || needsSysAdminMerge) {
    const sysCfg = await getConfig(storage);
    let mergedPrefs = userRecord.prefs || createDefaultUserPrefs(sysCfg, userRecord, normalizedRole === "admin");
    if (needsSysAdminMerge) {
      const { sysPrefs } = await reconcileBootstrapAdminWorkspace(
        storage,
        userRecord.uid,
        userRecord.email,
        decodedUser.name || userRecord.name || "Bootstrap Admin"
      );
      if (sysPrefs) {
        mergedPrefs = {
          ...mergedPrefs,
          silencedGroupIds: Array.from(
            new Set([...(mergedPrefs.silencedGroupIds || []), ...(sysPrefs.silencedGroupIds || [])])
          ),
          enabledExternalGroupIds: Array.from(
            new Set([...(mergedPrefs.enabledExternalGroupIds || []), ...(sysPrefs.enabledExternalGroupIds || [])])
          )
        };
      }
    }
    const registryMetadataChanged = userRecord.role !== normalizedRole || pictureChanged || needsSysAdminMerge;
    userRecord = {
      ...userRecord,
      picture: decodedUser.picture || userRecord.picture || null,
      role: normalizedRole,
      ...(isBootstrapMatch ? { systemAdminMerged: true } : {}),
      prefs: mergedPrefs
    };
    await saveUserRecord(storage, userRecord, { syncRegistry: registryMetadataChanged });
  }

  await clearAuthFailure(storage, clientIp);
  return {
    ok: true,
    user: userRecord
  };
}
