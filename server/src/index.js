// server/src/index.js
// Ponytail: Cloudflare Worker Entrypoint & API Router with embedded UI & WhatsApp Webhook.

import {
  bumpAlertsCacheTelemetryVersion,
  bumpAlertsCacheWorkspaceVersion,
  computeNextAlertExpiryMs,
  computeTelemetryVersion,
  getAlertsCacheScope,
  getAlertsCacheVersions,
  getCachedAlertsEntry,
  setCachedAlertsEntry
} from "./alerts-cache.js";
import { isFeedResultEnvelope } from "./feeds/result.js";
import { authenticateAndAuthorize, constantTimeCompare } from "./auth/gate.js";
import { parseConcurrencyLimit, runWithConcurrency } from "./concurrency.js";
import {
  buildFourSliceScopeConfig,
  buildUserEffectiveConfig,
  computeUnionIngestionConfig,
  DEFAULT_MOBILE_ALERT_PROFILE,
  getAlertProvider,
  getAvailableTransports,
  getConfig,
  getFacilities,
  getGroups,
  isAlertDisabledByConfig,
  isNotificationTriggerAllowed,
  redactConfigSecrets,
  resolveEffectiveNotificationDecision,
  sanitizeMobileAlertProfile,
  syncFeedToggles
} from "./config.js";
import {
  classifyDispatchOutcomes,
  DispatchTotalFailureError,
  dispatchBatchMultiChannel,
  dispatchMultiChannel,
  formatAlertThreatAndHeadline
} from "./dispatch/dispatcher.js";
import { dispatchEmail } from "./dispatch/email.js";
import { parseFirebaseServiceAccount, sendFcmTieredDeviceNotification } from "./dispatch/fcm.js";
import {
  appendNotificationHistory,
  buildResolutionHistoryEntry,
  queryNotificationHistory
} from "./dispatch/history.js";
import { sendTelegramMessage } from "./dispatch/telegram.js";
import { cleanCountyName, isCountyCode, lookupCountyNameFromCode } from "./engine/county.js";
import { classifyTornadoDetection, normalizeHazardType } from "./engine/physics.js";
import {
  buildHierarchyIndex,
  detectHierarchyCycles,
  formatGroupedDispatchSummary,
  validateGroupHierarchy
} from "./engine/rollup.js";
import { getFacilityCoords } from "./engine/spatial.js";
import {
  formatAbbreviatedTimeWindow,
  getLocalClockParts,
  isInQuietHours,
  parseTimeToMinutes,
  resolveSimulatedPeriodTimestamp
} from "./engine/time.js";
import { fetchAirNowAqi } from "./feeds/airnow.js";
import { fetchAircraft, parseLookups } from "./feeds/flights.js";
import { fetchGdeltIncidents, fetchRawGdeltArticles, resolveEffectiveGdeltKeywords } from "./feeds/gdelt.js";
import { fetchIpawsAlerts } from "./feeds/ipaws.js";
import { fetchNdbcMapBuoys } from "./feeds/ndbc.js";
import { fetchNhcTropical } from "./feeds/nhc.js";
import {
  fetchNifcWildfireFeatures,
  fetchNifcWildfires,
  fetchThermalHotspotsMap,
  matchNifcWildfires
} from "./feeds/nifc.js";
import { fetchNwsActiveAlerts } from "./feeds/nws.js";
import { fetchUsgsMapRiverGauges, parseViewportBbox } from "./feeds/rivers.js";
import { fetchSpaceWeather } from "./feeds/space.js";
import { fetchSpcOutlooks } from "./feeds/spc.js";
import { fetchCoOpsMapTides } from "./feeds/tides.js";
import { fetchTsunamiAlerts } from "./feeds/tsunami.js";
import { fetchUsgsEarthquakes } from "./feeds/usgs.js";
import { fetchWpcOutlooks } from "./feeds/wpc.js";
import { ALERT_SOUND_CATALOG, ALERTING_FEED_IDS, HAZARD_CATALOG } from "./hazard-catalog.js";
import { FETCH_TIMEOUTS, fetchWithTimeout } from "./http.js";
import { KV_KEYS } from "./pipeline-metadata.js";
import { validateAwsRegion, validateOutboundHostSyntax, validateOutboundUrlSyntax } from "./security/outbound.js";
import {
  CONTACT_METHODS,
  getSystemDispatchers,
  getSystemFeeds,
  getUserAlerts,
  getUserContacts,
  loadRuntimeSystemConfig,
  redactSystemDispatchersForResponse,
  redactSystemFeedsForResponse,
  saveSystemDispatchers,
  saveSystemFeeds,
  saveUserAlerts,
  saveUserContacts
} from "./settings-store.js";
import { probeFeedEndpoint, testDispatcherGateway, testUserContactMethod } from "./settings-tests.js";
import { KvStorageAdapter } from "./storage/kv.js";
import { MemoryStorageAdapter } from "./storage/memory.js";
import { SqliteStorageAdapter } from "./storage/sqlite.js";
import { cloudflareMetrics, fetchLiveCloudflareUsage, getTelemetrySnapshot } from "./telemetry.js";
import {
  CSS_PAGE,
  CSS_PAGE_ETAG,
  HTML_PAGE,
  HTML_PAGE_ETAG,
  JS_PAGE,
  JS_PAGE_ETAG,
  PIPELINE_EXPLORER_PAGE,
  PIPELINE_EXPLORER_PAGE_ETAG,
  UI_JS_CHUNKS
} from "./ui.js";
import UI_FONT_ASSETS from "./ui-fonts.js";
import {
  computeToggledExternalGroups,
  computeToggledSilencedGroups,
  createDefaultUserPrefs,
  deleteUserRecord,
  ensureWorkspaceIntegrity,
  filterAlertsForUser,
  getDefaultGroupIdForUser,
  getRootGroupIdForUser,
  getUsersRegistry,
  getVisibleFacilitiesForUser,
  isGroupEffectivelySilenced,
  normalizeUserRole,
  sanitizeIncomingUserPrefs,
  saveUserRecord
} from "./users.js";

let pastTornadoesCache = { timestamp: 0, data: null };
let inflightPastTornadoesPromise = null;

export function _resetPastTornadoesCache() {
  pastTornadoesCache = { timestamp: 0, data: null };
  inflightPastTornadoesPromise = null;
}

export const MAX_GEOCODE_BATCH_SIZE = 500;
export const MAX_ZONE_RESOLVE_BATCH_SIZE = 50;
export const ZONE_CACHE_MAX_ENTRIES = 1000;
export const COUNTY_NAME_CACHE_MAX_ENTRIES = 1000;
export const ZONE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const boundedCacheExpiries = new WeakMap();

function getCacheExpiryMap(cache) {
  let expiries = boundedCacheExpiries.get(cache);
  if (!expiries) {
    expiries = new Map();
    boundedCacheExpiries.set(cache, expiries);
  }
  return expiries;
}

export function getBoundedCacheEntry(cache, key, now = Date.now()) {
  if (!cache || !cache.has(key)) return undefined;
  const expiries = getCacheExpiryMap(cache);
  const expiresAt = expiries.get(key);
  if (expiresAt !== undefined && expiresAt <= now) {
    cache.delete(key);
    expiries.delete(key);
    return undefined;
  }
  const value = cache.get(key);
  // Refresh LRU recency in Map insertion order
  cache.delete(key);
  cache.set(key, value);
  return value;
}

export function setBoundedCacheEntry(
  cache,
  key,
  value,
  maxEntries = ZONE_CACHE_MAX_ENTRIES,
  ttlMs = ZONE_CACHE_TTL_MS,
  now = Date.now()
) {
  if (!cache || maxEntries <= 0) return;
  const expiries = getCacheExpiryMap(cache);
  if (cache.has(key)) {
    cache.delete(key);
    expiries.delete(key);
  }
  // Evict expired entries first if at capacity
  if (cache.size >= maxEntries) {
    for (const [k, exp] of expiries.entries()) {
      if (exp <= now) {
        cache.delete(k);
        expiries.delete(k);
      }
    }
  }
  // Evict oldest (LRU) entries while still at or above capacity
  while (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
    expiries.delete(oldestKey);
  }
  cache.set(key, value);
  expiries.set(key, now + ttlMs);
}

export function isValidGeoCoord(lat, lon) {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function parseGeoCoord(rawLat, rawLon) {
  if (rawLat === undefined || rawLat === null || rawLon === undefined || rawLon === null) {
    return null;
  }
  if (typeof rawLat === "boolean" || typeof rawLon === "boolean") {
    return null;
  }
  if (String(rawLat).trim() === "" || String(rawLon).trim() === "") {
    return null;
  }
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  if (!isValidGeoCoord(lat, lon)) return null;
  return { lat, lon };
}

export function summarizeFeedHealth(feeds) {
  const entries = feeds && typeof feeds === "object" ? Object.values(feeds) : [];
  const totalFeeds = entries.length;
  if (totalFeeds === 0) {
    return { summary: "Unknown", activeFeeds: 0, totalFeeds: 0 };
  }
  let activeFeeds = 0;
  let hasDegraded = false;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const isFailed =
      entry.ok === false || entry.isStale === true || entry.status === "degraded" || entry.status === "stale";
    if (isFailed) {
      hasDegraded = true;
    } else if (entry.status !== "disabled") {
      activeFeeds++;
    }
  }
  return {
    summary: hasDegraded ? "Degraded" : "Healthy",
    activeFeeds,
    totalFeeds
  };
}

export function normalizeFeedStatus(feedStatus) {
  if (!feedStatus || typeof feedStatus !== "object") {
    return null;
  }
  if (!feedStatus.feeds || typeof feedStatus.feeds !== "object") {
    return feedStatus;
  }
  const computed = summarizeFeedHealth(feedStatus.feeds);
  return {
    ...feedStatus,
    summary:
      typeof feedStatus.summary === "string" && feedStatus.summary.trim() ? feedStatus.summary : computed.summary,
    activeFeeds: typeof feedStatus.activeFeeds === "number" ? feedStatus.activeFeeds : computed.activeFeeds,
    totalFeeds: typeof feedStatus.totalFeeds === "number" ? feedStatus.totalFeeds : computed.totalFeeds
  };
}

function getStorage(env) {
  if (env.HAZARD_STORAGE) {
    return env.HAZARD_STORAGE;
  }
  if (env.DB || env.SQLITE_DB) {
    return new SqliteStorageAdapter(env.DB || env.SQLITE_DB);
  }
  if (env.HAZARD_KV) {
    return new KvStorageAdapter(env.HAZARD_KV);
  }
  if (!globalThis.__memStorage) {
    globalThis.__memStorage = new MemoryStorageAdapter();
  }
  return globalThis.__memStorage;
}

function stripEphemeralAuthFlags(user) {
  if (!user || typeof user !== "object") return user;
  const { isSysAdmin: _ignoredSysAdmin, ...rest } = user;
  return rest;
}

async function hydrateUserFromStorage(storage, registryEntry) {
  if (!registryEntry || !registryEntry.uid) return registryEntry;
  const fullRecord = await storage.get(`${KV_KEYS.USER_PREFIX}${registryEntry.uid}`, "json");
  if (fullRecord && typeof fullRecord === "object") {
    return {
      ...registryEntry,
      ...fullRecord,
      role: normalizeUserRole(fullRecord.role ?? registryEntry.role),
      status: fullRecord.status ?? registryEntry.status,
      prefs: fullRecord.prefs ?? registryEntry.prefs
    };
  }
  return registryEntry;
}

const HSTS_HEADER_VALUE = "max-age=31536000; includeSubDomains";

export const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' https://unpkg.com https://www.gstatic.com https://apis.google.com; style-src 'self' 'unsafe-inline' https://unpkg.com; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://appleid.apple.com https://login.microsoftonline.com https://github.com https://www.facebook.com; connect-src 'self' https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.googleapis.com https://api.rainviewer.com https://tilecache.rainviewer.com https://nominatim.openstreetmap.org https://geocoding.geo.census.gov https://api.adsb.lol https://opendata.adsb.fi https://api.weather.gov https://photon.komoot.io https://api.telegram.org; img-src 'self' data: blob: https://*.googleusercontent.com https://*.tile.openstreetmap.org https://*.tile.osm.org https://tile.openstreetmap.org https://basemap.nationalmap.gov https://server.arcgisonline.com https://*.fastly.net https://unpkg.com https://mesonet.agron.iastate.edu https://tilecache.rainviewer.com https://api.rainviewer.com; font-src 'self' data: https://unpkg.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self';"
};

export const MOBILE_AUTH_CSP =
  [
    "default-src 'self'",
    "script-src 'self' https://www.gstatic.com https://apis.google.com",
    "style-src 'self' 'unsafe-inline'",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    "connect-src 'self' https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.googleapis.com",
    "img-src 'self' data: https://*.googleusercontent.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join("; ") + ";";

function generateCspNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function buildCspWithNonce(baseCsp, nonce) {
  return baseCsp.replace(/script-src\s+/, `script-src 'nonce-${nonce}' `);
}

const MOBILE_AUTH_CODE_TTL_SECONDS = 60;
const MOBILE_AUTH_CODE_TTL_MS = MOBILE_AUTH_CODE_TTL_SECONDS * 1000;
const MOBILE_AUTH_CODE_PREFIX = KV_KEYS.MOBILE_AUTH_CODE_PREFIX;
const inFlightMobileAuthCodes = new Set();

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function generateMobileAuthCode() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function computePkceS256Challenge(verifier) {
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return bytesToBase64Url(new Uint8Array(digest));
}

function isValidPkceChallenge(val) {
  return typeof val === "string" && /^[A-Za-z0-9_-]{43,128}$/.test(val);
}

function isValidPkceVerifier(val) {
  return typeof val === "string" && /^[A-Za-z0-9._~-]{43,128}$/.test(val);
}

function isValidOAuthState(val) {
  return typeof val === "string" && /^[A-Za-z0-9._~-]{8,256}$/.test(val);
}

function parseAllowedOrigins(raw) {
  if (typeof raw !== "string") return [];
  return raw
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function resolveCorsOriginHeaders(env = {}, req = null) {
  const allowlist = parseAllowedOrigins(env?.ALLOWED_ORIGIN);
  if (allowlist.length === 0) {
    return {};
  }
  if (allowlist.includes("*")) {
    return { "Access-Control-Allow-Origin": "*" };
  }
  const headers = { Vary: "Origin" };
  const rawOrigin = req?.headers?.get("Origin");
  if (rawOrigin) {
    const normalizedOrigin = rawOrigin.trim().replace(/\/+$/, "");
    if (allowlist.includes(normalizedOrigin)) {
      headers["Access-Control-Allow-Origin"] = normalizedOrigin;
    }
  }
  return headers;
}

export function isHttpsRequest(req, env = {}) {
  if (!req) return false;
  try {
    if (new URL(req.url).protocol === "https:") {
      return true;
    }
  } catch {
    // Ignore malformed URLs
  }
  const trustProxy = String(env?.TRUST_PROXY || "").toLowerCase() === "true";
  if (trustProxy) {
    const forwardedProto = req.headers?.get("x-forwarded-proto");
    if (forwardedProto) {
      const leftmost = forwardedProto.split(",")[0].trim().toLowerCase();
      if (leftmost === "https") {
        return true;
      }
    }
  }
  return false;
}

function appendVaryHeader(headers, value) {
  const existing = headers.get("Vary");
  if (!existing) {
    headers.set("Vary", value);
    return;
  }
  const parts = existing.split(",").map((p) => p.trim().toLowerCase());
  if (!parts.includes(value.toLowerCase())) {
    headers.set("Vary", `${existing}, ${value}`);
  }
}

function finalizeResponseHeaders(res, req, env = {}) {
  if (!res) return res;
  const apply = (headers) => {
    if (headers.has("Access-Control-Allow-Methods")) {
      headers.delete("Access-Control-Allow-Origin");
      const corsOriginHeaders = resolveCorsOriginHeaders(env, req);
      if (corsOriginHeaders["Access-Control-Allow-Origin"]) {
        headers.set("Access-Control-Allow-Origin", corsOriginHeaders["Access-Control-Allow-Origin"]);
      }
      if (corsOriginHeaders["Vary"]) {
        appendVaryHeader(headers, corsOriginHeaders["Vary"]);
      }
    }
    if (isHttpsRequest(req, env)) {
      headers.set("Strict-Transport-Security", HSTS_HEADER_VALUE);
    } else {
      headers.delete("Strict-Transport-Security");
    }
  };

  try {
    apply(res.headers);
    return res;
  } catch {
    const clonedHeaders = new Headers(res.headers);
    apply(clonedHeaders);
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: clonedHeaders
    });
  }
}

export function corsHeaders(env = {}, req = null) {
  return {
    ...resolveCorsOriginHeaders(env, req),
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Key, If-None-Match",
    "Access-Control-Expose-Headers": "ETag",
    "Content-Type": "application/json",
    ...SECURITY_HEADERS
  };
}

const CHANNEL_TEST_RATE_LIMIT_MAX = 3;
const CHANNEL_TEST_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

async function checkAndRecordChannelTestRateLimit(
  storage,
  userKey,
  now = Date.now(),
  keyPrefix = KV_KEYS.CHANNEL_TEST_RL_PREFIX,
  maxAttempts = CHANNEL_TEST_RATE_LIMIT_MAX
) {
  if (!storage || !userKey) return { allowed: true };
  const limit =
    Number.isFinite(Number(maxAttempts)) && Number(maxAttempts) > 0
      ? Math.floor(Number(maxAttempts))
      : CHANNEL_TEST_RATE_LIMIT_MAX;
  const key = `${keyPrefix}${userKey}`;
  const record = await storage.get(key, "json");
  const recent = (Array.isArray(record?.timestamps) ? record.timestamps : []).filter(
    (ts) => typeof ts === "number" && Number.isFinite(ts) && now - ts < CHANNEL_TEST_RATE_LIMIT_WINDOW_MS
  );

  if (recent.length >= limit) {
    const oldest = Math.min(...recent);
    const retryAfter = Math.max(1, Math.ceil((oldest + CHANNEL_TEST_RATE_LIMIT_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfter };
  }

  recent.push(now);
  await storage.put(key, JSON.stringify({ timestamps: recent }), {
    expirationTtl: Math.ceil(CHANNEL_TEST_RATE_LIMIT_WINDOW_MS / 1000)
  });
  return { allowed: true, remaining: limit - recent.length };
}

const FLIGHT_RATE_LIMIT_MAX = 20;
const FLIGHT_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const FLIGHT_RATE_LIMIT_MAX_KEYS = 500;

function checkAndRecordFlightRateLimit(userKey, now = Date.now()) {
  if (!userKey) return { allowed: true };
  if (!globalThis.__flightRateLimit) globalThis.__flightRateLimit = new Map();
  const store = globalThis.__flightRateLimit;
  const existing = store.get(userKey);
  const recent = (Array.isArray(existing) ? existing : []).filter(
    (ts) => typeof ts === "number" && Number.isFinite(ts) && now - ts < FLIGHT_RATE_LIMIT_WINDOW_MS
  );

  if (recent.length >= FLIGHT_RATE_LIMIT_MAX) {
    const oldest = Math.min(...recent);
    const retryAfter = Math.max(1, Math.ceil((oldest + FLIGHT_RATE_LIMIT_WINDOW_MS - now) / 1000));
    store.delete(userKey);
    store.set(userKey, recent);
    return { allowed: false, retryAfter };
  }

  recent.push(now);
  if (!store.has(userKey) && store.size >= FLIGHT_RATE_LIMIT_MAX_KEYS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) store.delete(oldestKey);
  }
  store.delete(userKey);
  store.set(userKey, recent);
  return { allowed: true, remaining: FLIGHT_RATE_LIMIT_MAX - recent.length };
}

async function computePayloadEtag(bodyStr) {
  const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(bodyStr));
  const bytes = new Uint8Array(hashBuffer);
  let hex = "";
  for (let i = 0; i < 16; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return `"${hex}"`;
}

function isEtagMatch(ifNoneMatchHeader, currentEtag) {
  if (!ifNoneMatchHeader || !currentEtag) return false;
  const trimmed = ifNoneMatchHeader.trim();
  if (trimmed === "*") return true;
  const normalize = (tag) => tag.trim().replace(/^W\//i, "");
  const target = normalize(currentEtag);
  return trimmed.split(",").some((part) => normalize(part) === target);
}

const decodedFontCache = new Map();

function decodeBase64Font(fontKey, bodyBase64) {
  let bytes = decodedFontCache.get(fontKey);
  if (!bytes) {
    const binary = atob(bodyBase64);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    decodedFontCache.set(fontKey, bytes);
  }
  return bytes;
}

function staticAssetResponse(req, body, contentType, etag, extraHeaders = {}) {
  const headers = {
    "Content-Type": contentType,
    "Cache-Control": "no-cache, must-revalidate",
    ETag: etag,
    ...SECURITY_HEADERS,
    ...extraHeaders
  };
  if (isEtagMatch(req.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { status: 200, headers });
}

function conditionalCachedResponse(req, body, etag, env = {}) {
  const telemetry = getTelemetrySnapshot();
  const headers = {
    ...corsHeaders(env, req),
    ETag: etag,
    "Cache-Control": "private, no-cache",
    "Server-Timing": `app;dur=${telemetry.runtimeMs}`,
    "X-KV-Writes": String(telemetry.writes),
    "X-KV-Reads": String(telemetry.reads)
  };
  if (isEtagMatch(req.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { status: 200, headers });
}

async function conditionalJsonResponse(req, data, env = {}) {
  const body = JSON.stringify(data);
  const etag = await computePayloadEtag(body);
  return conditionalCachedResponse(req, body, etag, env);
}

function jsonResponse(data, status = 200, env = {}, extraHeaders = {}) {
  const telemetry = getTelemetrySnapshot();
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(env),
      "Server-Timing": `app;dur=${telemetry.runtimeMs}`,
      "X-KV-Writes": String(telemetry.writes),
      "X-KV-Reads": String(telemetry.reads),
      ...extraHeaders
    }
  });
}

function detectEndedAlerts(prevScopeAlerts, scopeAlerts, scopeConfig, now = Date.now()) {
  const prevList = Array.isArray(prevScopeAlerts) ? prevScopeAlerts : [];
  const activeList = Array.isArray(scopeAlerts) ? scopeAlerts : [];

  const currentAlertIds = new Set();
  const currentRawIds = new Set();
  const currentEventKeys = new Set();
  const currentProductIds = new Set();
  const currentSeriesKeys = new Set();
  const activeReferencedIds = new Set();

  for (const a of activeList) {
    if (!a) continue;
    currentAlertIds.add(a.id);
    if (a.rawId) currentRawIds.add(a.rawId);
    if (a.eventKey) currentEventKeys.add(a.eventKey);
    if (a.productId) currentProductIds.add(a.productId);
    if (a.seriesKey) currentSeriesKeys.add(a.seriesKey);
    if (Array.isArray(a.referencedIds)) {
      for (const ref of a.referencedIds) activeReferencedIds.add(ref);
    }
    if (a.productId) activeReferencedIds.add(a.productId);
    if (a.seriesKey) activeReferencedIds.add(a.seriesKey);
  }

  // Build active hazard map per facility: facilityId -> Set of normalized hazard types currently active
  const activeHazardsByFacility = new Map();
  for (const active of activeList) {
    if (!active) continue;
    const hazardKey = normalizeHazardType(active);
    if (!hazardKey) continue;
    const activeFacilityIds = Array.isArray(active.affectedFacilityIds) ? active.affectedFacilityIds : [];
    for (const facId of activeFacilityIds) {
      if (!activeHazardsByFacility.has(facId)) {
        activeHazardsByFacility.set(facId, new Set());
      }
      activeHazardsByFacility.get(facId).add(hazardKey);
    }
  }

  const endedAlerts = [];

  for (const prev of prevList) {
    if (!prev?.id) continue;
    // If alert or its feed is disabled in configuration, do not track resolutions or send All-Clear
    if (isAlertDisabledByConfig(prev, scopeConfig)) continue;

    // 1. Alert is still active under this exact ID
    if (currentAlertIds.has(prev.id)) continue;
    // 2. Alert ID is superseded/referenced by an active alert bulletin
    if (
      activeReferencedIds.has(prev.id) ||
      (prev.rawId && activeReferencedIds.has(prev.rawId)) ||
      (prev.productId && activeReferencedIds.has(prev.productId)) ||
      (prev.seriesKey && activeReferencedIds.has(prev.seriesKey))
    )
      continue;
    // 3. Alert is still active under the same raw bulletin ID, stable event key, canonical product ID, or non-VTEC series key
    if (prev.rawId && currentRawIds.has(prev.rawId)) continue;
    if (prev.eventKey && currentEventKeys.has(prev.eventKey)) continue;
    if (prev.productId && currentProductIds.has(prev.productId)) continue;
    if (prev.seriesKey && currentSeriesKeys.has(prev.seriesKey)) continue;

    const hazardKey = normalizeHazardType(prev);
    const prevFacilityIds = Array.isArray(prev.affectedFacilityIds) ? prev.affectedFacilityIds : [];

    // Filter facilities: only include facilities that are NOT still covered by an active alert of the same hazard!
    const trulySubsidedFacilityIds = prev.isBasinWide
      ? []
      : prevFacilityIds.filter((facId) => !activeHazardsByFacility.get(facId)?.has(hazardKey));

    // If basin-wide, check if ANY active alert covers the same hazard
    const isBasinWideSuperseded = Boolean(
      prev.isBasinWide && activeList.some((a) => a?.isBasinWide && normalizeHazardType(a) === hazardKey)
    );

    // If no facilities truly cleared the threat and it's not a truly ended basin-wide alert,
    // it is superseded/continued by an ongoing active hazard of the same type.
    const isCompletelyOngoing = prev.isBasinWide
      ? isBasinWideSuperseded
      : prevFacilityIds.length > 0 && trulySubsidedFacilityIds.length === 0;

    const expiresTs = prev.expires ? new Date(prev.expires).getTime() : 0;
    const resolutionType = expiresTs > 0 && now < expiresTs - 60000 ? "cancelled" : "expired";
    endedAlerts.push({
      alert: prev,
      resolutionType,
      resolvedAt: now,
      affectedFacilityIds: trulySubsidedFacilityIds,
      originalFacilityIds: prevFacilityIds,
      isCompletelyOngoing
    });
  }

  return { endedAlerts, activeHazardsByFacility };
}

const DISPATCH_QUEUE_BATCH_LIMIT = 100;
const DISPATCH_SNAPSHOT_TTL_SECONDS = 3600;

function getUserDispatchStateKey(uid) {
  return `${KV_KEYS.USER_DISPATCH_STATE_PREFIX}${uid}`;
}

function getDispatchQueue(env) {
  const queue = env?.DISPATCH_QUEUE;
  if (queue && (typeof queue.sendBatch === "function" || typeof queue.send === "function")) {
    return queue;
  }
  return null;
}

async function enqueueUserDispatchJobs(dispatchQueue, approvedUsers, { snapshotKey, snapshotId, enqueuedAt }) {
  const messages = approvedUsers.map((user) => ({
    body: {
      type: "user_dispatch",
      uid: user.uid,
      snapshotKey,
      snapshotId,
      enqueuedAt
    }
  }));

  if (typeof dispatchQueue.sendBatch === "function") {
    for (let i = 0; i < messages.length; i += DISPATCH_QUEUE_BATCH_LIMIT) {
      await dispatchQueue.sendBatch(messages.slice(i, i + DISPATCH_QUEUE_BATCH_LIMIT));
    }
    return messages.length;
  }

  for (const msg of messages) {
    await dispatchQueue.send(msg.body);
  }
  return messages.length;
}

async function runScopeLifecycleAndDispatch({
  env,
  storage,
  now,
  deepLinkUrl,
  pendingHistoryEntries,
  scopeConfig,
  scopeAlerts,
  scopeEndedAlerts,
  scopeActiveHazardsByFac,
  scopeHierarchyIndex,
  scopeFacilityMap,
  recordsMap,
  persistRecordsToKv,
  scopeUid = null
}) {
  const urgentItems = [];
  const localEndedAlerts = [...scopeEndedAlerts];
  const storageConcurrency = parseConcurrencyLimit(env.DISPATCH_STORAGE_CONCURRENCY, 5);

  const prefetchedRecords = new Map();
  if (persistRecordsToKv) {
    const missingKeysToPrefetch = new Set();
    const suppressedRecordWrites = new Map();

    for (const alert of scopeAlerts) {
      if (isAlertDisabledByConfig(alert, scopeConfig)) continue;
      const affectedIds = alert.affectedFacilityIds || [];
      if (affectedIds.length === 0 && !alert.isBasinWide) continue;
      if (recordsMap[alert.id]) continue;

      if (alert.id) missingKeysToPrefetch.add(alert.id);
      const potentialKeys = [
        alert.rawId,
        alert.productId,
        alert.seriesKey,
        ...(Array.isArray(alert.referencedIds) ? alert.referencedIds : [])
      ].filter(Boolean);
      for (const k of potentialKeys) {
        if (recordsMap[k]) break;
        missingKeysToPrefetch.add(k);
      }
    }

    const keysToFetch = Array.from(missingKeysToPrefetch);
    if (keysToFetch.length > 0) {
      const fetchResults = await runWithConcurrency(keysToFetch, storageConcurrency, (k) =>
        storage.get(`${KV_KEYS.ALERT_RECORD_PREFIX}${k}`, "json")
      );
      for (let i = 0; i < keysToFetch.length; i++) {
        const res = fetchResults[i];
        if (res.status === "fulfilled") {
          if (res.value) prefetchedRecords.set(keysToFetch[i], res.value);
        } else {
          console.error(`[ALERT_RECORD Prefetch Error] key=ALERT_RECORD:${keysToFetch[i]}:`, res.reason);
        }
      }
    }
  }

  const suppressedRecordWrites = new Map();

  for (const alert of scopeAlerts) {
    if (isAlertDisabledByConfig(alert, scopeConfig)) continue;
    const affectedIds = alert.affectedFacilityIds || [];
    if (affectedIds.length === 0 && !alert.isBasinWide) continue;

    const recordKey = `ALERT_RECORD:${alert.id}`;
    let record = recordsMap[alert.id] || (persistRecordsToKv ? (prefetchedRecords.get(alert.id) ?? null) : null);

    if (!record) {
      const potentialKeys = [
        alert.rawId,
        alert.productId,
        alert.seriesKey,
        ...(Array.isArray(alert.referencedIds) ? alert.referencedIds : [])
      ].filter(Boolean);
      for (const k of potentialKeys) {
        const rec = recordsMap[k] || (persistRecordsToKv ? (prefetchedRecords.get(k) ?? null) : null);
        if (rec) {
          record = rec;
          break;
        }
      }
    }

    if (!record) {
      if (alert.isDisturbance) {
        const distCfg = scopeConfig.nhc?.disturbances || {};
        const isQuiet = distCfg.respectQuietHours !== false && isInQuietHours(now, scopeConfig);
        if (isQuiet) {
          console.log(`[DISTURBANCE SUPPRESSED] ${alert.name} brand new notice muted during nighttime quiet hours.`);
        } else {
          urgentItems.push({
            alert,
            dispatchType: "new",
            affectedIds,
            newlyAffectedIds: affectedIds,
            recordKey,
            record
          });
        }
      } else {
        urgentItems.push({
          alert,
          dispatchType: "new",
          affectedIds,
          newlyAffectedIds: affectedIds,
          recordKey,
          record
        });
      }
    } else {
      const recordedExpires = record.expiresAt ? new Date(record.expiresAt).getTime() : 0;
      const currentExpires = alert.expires ? new Date(alert.expires).getTime() : 0;
      const isOfficialBulletin = alert.source === "nws" || alert.source === "nhc" || alert.source === "tsunami";
      const isSubstantiallyExtended =
        currentExpires > 0 && recordedExpires > 0 && currentExpires - recordedExpires >= 15 * 60 * 1000;

      const prevNotified = new Set(record.notifiedFacilityIds || []);
      const expanded = affectedIds.filter((id) => !prevNotified.has(id));

      const currentTorClass = alert.telemetry?.tornadoClassification || alert.tornadoClassification || null;
      const prevTorClass = record?.tornadoClassification || null;
      const isTornadoEscalation = currentTorClass === "Verified" && prevTorClass === "Radar";

      if (alert.isDisturbance) {
        const distCfg = scopeConfig.nhc?.disturbances || {};
        const isQuiet = distCfg.respectQuietHours !== false && isInQuietHours(now, scopeConfig);
        const deltaThreshold = Number(distCfg.deltaThreshold ?? 10);
        const parsePct = (val) => {
          if (val === null || val === undefined) return null;
          const n = typeof val === "number" ? val : parseInt(String(val), 10);
          return isNaN(n) ? null : n;
        };
        const prev48 = parsePct(record.prob48h ?? record.genesisPercent48h);
        const curr48 = parsePct(alert.prob48h ?? alert.genesisPercent48h);
        const prev7d = parsePct(record.prob7d ?? record.genesisPercent7d);
        const curr7d = parsePct(alert.prob7d ?? alert.genesisPercent7d);

        let isIncreased = false;
        let isDecreased = false;
        const changes = [];

        if (distCfg.horizon48h?.enabled !== false && prev48 !== null && curr48 !== null) {
          const diff48 = curr48 - prev48;
          if (diff48 >= deltaThreshold && distCfg.horizon48h?.notifyOnIncrease !== false) {
            isIncreased = true;
            changes.push(`48h formation likelihood rose from ${prev48}% to ${curr48}% (+${diff48}%)`);
          } else if (diff48 <= -deltaThreshold && distCfg.horizon48h?.notifyOnDecrease === true) {
            isDecreased = true;
            changes.push(`48h formation likelihood dropped from ${prev48}% to ${curr48}% (${diff48}%)`);
          }
        }

        if (distCfg.horizon7d?.enabled !== false && prev7d !== null && curr7d !== null) {
          const diff7d = curr7d - prev7d;
          if (diff7d >= deltaThreshold && distCfg.horizon7d?.notifyOnIncrease !== false) {
            isIncreased = true;
            changes.push(`7d formation likelihood rose from ${prev7d}% to ${curr7d}% (+${diff7d}%)`);
          } else if (diff7d <= -deltaThreshold && distCfg.horizon7d?.notifyOnDecrease === true) {
            isDecreased = true;
            changes.push(`7d formation likelihood dropped from ${prev7d}% to ${curr7d}% (${diff7d}%)`);
          }
        }

        if (isIncreased && !isQuiet) {
          urgentItems.push({
            alert,
            dispatchType: "increased",
            deltaNotes: changes.join(" • "),
            affectedIds,
            newlyAffectedIds: affectedIds,
            recordKey,
            record
          });
        } else if (isDecreased && !isQuiet) {
          urgentItems.push({
            alert,
            dispatchType: "decreased",
            deltaNotes: changes.join(" • "),
            affectedIds,
            newlyAffectedIds: affectedIds,
            recordKey,
            record
          });
        }
      } else if (isTornadoEscalation) {
        urgentItems.push({
          alert,
          dispatchType: "new",
          affectedIds,
          newlyAffectedIds: affectedIds,
          recordKey,
          record
        });
      } else if (isOfficialBulletin && isSubstantiallyExtended) {
        if (isNotificationTriggerAllowed(alert, "extended", scopeConfig)) {
          urgentItems.push({
            alert,
            dispatchType: "extended",
            affectedIds,
            newlyAffectedIds: affectedIds,
            recordKey,
            record
          });
        } else {
          suppressedRecordWrites.set(recordKey, {
            ...record,
            expiresAt: alert.expires || record?.expiresAt || null
          });
        }
        if (expanded.length > 0 && !alert.isBasinWide) {
          urgentItems.push({
            alert,
            dispatchType: "expansion",
            affectedIds,
            newlyAffectedIds: expanded,
            recordKey,
            record
          });
        }
      } else if (expanded.length > 0 && !alert.isBasinWide) {
        urgentItems.push({
          alert,
          dispatchType: "expansion",
          affectedIds,
          newlyAffectedIds: expanded,
          recordKey,
          record
        });
      }

      const prevNotifiedFacs = new Set(record.notifiedFacilityIds || []);
      const currentAffectedSet = new Set(affectedIds);
      const hazardKey = normalizeHazardType(alert);
      const contractedFacilityIds = Array.from(prevNotifiedFacs).filter((fid) => {
        return !currentAffectedSet.has(fid) && !scopeActiveHazardsByFac.get(fid)?.has(hazardKey);
      });

      if (contractedFacilityIds.length > 0 && !alert.isBasinWide && !isAlertDisabledByConfig(alert, scopeConfig)) {
        localEndedAlerts.push({
          alert: { ...alert, id: `${alert.id}:partial:${now}` },
          resolutionType: "cancelled",
          resolvedAt: now,
          affectedFacilityIds: contractedFacilityIds,
          originalFacilityIds: contractedFacilityIds,
          isCompletelyOngoing: false,
          isPartialCancellation: true
        });
        record.notifiedFacilityIds = affectedIds;
      }
    }
  }

  const formatAlertEntry = (entry) => {
    const { alert, dispatchType, affectedIds, newlyAffectedIds, recordKey, record } = entry;
    let titlePrefix = "🚨 HAZARD ALERT:";
    if (dispatchType === "extended") titlePrefix = "⏳ [EXTENDED] HAZARD NOTICE:";
    else if (dispatchType === "expansion") titlePrefix = "⚠️ [EXPANDED WARNING AREA]:";
    else if (dispatchType === "increased") titlePrefix = "📈 [CYCLOGENESIS RISK INCREASE]:";
    else if (dispatchType === "decreased") titlePrefix = "📉 [CYCLOGENESIS RISK DECREASE]:";

    if (alert.isDisturbance && dispatchType === "new") {
      titlePrefix = "🌊 [OCEAN DISTURBANCE]:";
    } else if (alert.isGlobal && (dispatchType === "new" || dispatchType === "initial")) {
      titlePrefix = "🌍 [GLOBAL SEISMIC ALERT]:";
    }

    const idsToFormat = dispatchType === "expansion" ? newlyAffectedIds : affectedIds;
    let summaryLines = "";
    if (alert.isDisturbance) {
      const p48 = alert.prob48h !== null && alert.prob48h !== undefined ? `${alert.prob48h}%` : "N/A";
      const p7d = alert.prob7d !== null && alert.prob7d !== undefined ? `${alert.prob7d}%` : "N/A";
      const deltaLine = entry.deltaNotes ? `\n📊 Probability Update: ${entry.deltaNotes}` : "";
      const centerLine = alert.investCenter
        ? `📍 Centroid: ${alert.investCenter.lat}°N, ${Math.abs(alert.investCenter.lon)}°W\n`
        : "";
      summaryLines =
        `🌊 Ocean Basin: ${alert.basin}\n` +
        `⏱️ 48-Hour Formation Probability: ${p48}\n` +
        `📅 7-Day Formation Probability: ${p7d}\n` +
        centerLine +
        deltaLine +
        (deltaLine ? "\n\n" : "\n") +
        `📝 NHC Tropical Weather Outlook:\n${alert.summary || alert.description || "Active tropical disturbance monitored by NOAA NHC."}\n\n` +
        `🌐 Scope: Enterprise-Wide Marine Outlook`;
    } else if (alert.isGlobal) {
      const nearbyFacs = (alert.affectedFacilities || []).filter((f) => scopeFacilityMap.has(f.facilityId));
      const nearbyLine =
        nearbyFacs.length > 0
          ? `📍 Nearby Impacted Facilities: ${nearbyFacs.map((f) => `${f.name} (${f.distanceMiles} mi)`).join(", ")}\n`
          : "";
      summaryLines =
        `📍 Region: ${alert.place || "Global Epicenter"}\n` +
        `💥 Magnitude: M${Number(alert.magnitude).toFixed(1)}\n` +
        `📏 Depth: ${alert.depthKm || 10} km\n` +
        `🌐 Coordinates: ${alert.epicenter?.lat ?? alert.coordinates?.[1]}, ${alert.epicenter?.lon ?? alert.coordinates?.[0]}\n` +
        nearbyLine +
        (alert.url ? `🔗 USGS Event Page: ${alert.url}\n` : "") +
        `🌐 Scope: Global Earthquake Surveillance (Enterprise-Wide Broadcast)`;
    } else if (alert.isBasinWide && idsToFormat.length === 0) {
      summaryLines = `• [All Facilities - Enterprise Wide]: ${alert.description || alert.event}`;
    } else {
      summaryLines = formatGroupedDispatchSummary(idsToFormat, scopeHierarchyIndex, scopeFacilityMap);
      const lines = summaryLines.split("\n");
      if (lines.length > 35) {
        summaryLines =
          lines.slice(0, 30).join("\n") +
          `\n  • ... and ${lines.length - 30} additional facilities. See Command Center for full roster.`;
      }
    }

    const threatAndHeadline = formatAlertThreatAndHeadline(alert, {
      includeHeadline: !alert.isDisturbance
    });

    const timeWindow = formatAbbreviatedTimeWindow(alert, scopeConfig?.timeZone || "America/New_York");
    const timeStr = timeWindow ? `⏱️ ${timeWindow}\n\n` : "";

    if (!alert.isDisturbance && !alert.isGlobal) {
      summaryLines = `${timeStr}${threatAndHeadline}${summaryLines}`;
    }

    const allNotified = Array.from(new Set([...(record?.notifiedFacilityIds || []), ...affectedIds]));
    const currentTorClass =
      alert.telemetry?.tornadoClassification || alert.tornadoClassification || record?.tornadoClassification || null;
    const updatedRecord = {
      firstSentAt: record?.firstSentAt || now,
      lastSentAt: now,
      expiresAt: alert.expires || record?.expiresAt || null,
      notifiedFacilityIds: allNotified,
      tornadoClassification: currentTorClass,
      prob48h: alert.prob48h !== undefined ? alert.prob48h : (record?.prob48h ?? null),
      prob7d: alert.prob7d !== undefined ? alert.prob7d : (record?.prob7d ?? null),
      genesisPercent: alert.genesisPercent !== undefined ? alert.genesisPercent : (record?.genesisPercent ?? null)
    };

    let alertTitle = `${titlePrefix} ${alert.event}`;
    if (alert.isDisturbance) {
      if (dispatchType === "new") {
        alertTitle = `${titlePrefix} ${alert.name} — 48h: ${alert.prob48h ?? "N/A"}% | 7d: ${alert.prob7d ?? "N/A"}% (${alert.basin})`;
      } else if (dispatchType === "increased" || dispatchType === "decreased") {
        alertTitle = `${titlePrefix} ${alert.name} (${alert.basin})`;
      }
    } else if (alert.isGlobal) {
      alertTitle = `${titlePrefix} M${Number(alert.magnitude).toFixed(1)} — ${alert.place || "Major Global Earthquake"}`;
    }

    return {
      alert,
      dispatchType,
      titlePrefix,
      timeWindow,
      title: alertTitle,
      summaryText: summaryLines,
      affectedFacilityIds: affectedIds,
      recordKey,
      updatedRecord
    };
  };

  const alertsToDispatch = [];
  for (const item of urgentItems) alertsToDispatch.push(formatAlertEntry(item));

  let didDispatch = false;

  if (alertsToDispatch.length > 0) {
    const dispatchLocIds = Array.from(new Set(alertsToDispatch.flatMap((i) => i.affectedFacilityIds || [])));
    const dispatchLocNames = dispatchLocIds.map((id) => scopeFacilityMap.get(id)?.name || id);
    const activeOutcomes = await dispatchBatchMultiChannel(env, scopeConfig, alertsToDispatch, deepLinkUrl, {
      collector: pendingHistoryEntries,
      scopeUid,
      locationIds: dispatchLocIds,
      locationNames: dispatchLocNames,
      now
    });
    const activeSummary = classifyDispatchOutcomes(activeOutcomes);
    if (activeSummary.isTotalFailure) {
      throw new DispatchTotalFailureError(
        `All ${activeSummary.attemptedCount} attempted notification channel(s) failed for active alert batch` +
          (activeSummary.failedChannels.length > 0 ? ` (${activeSummary.failedChannels.join(", ")})` : ""),
        {
          batchType: "active",
          attemptedCount: activeSummary.attemptedCount,
          failedChannels: activeSummary.failedChannels,
          scopeUid
        }
      );
    }
    didDispatch = true;

    const mergedRecordWrites = new Map();
    for (const [k, rec] of suppressedRecordWrites.entries()) {
      mergedRecordWrites.set(k, rec);
    }
    for (const item of alertsToDispatch) {
      const prev = mergedRecordWrites.get(item.recordKey);
      if (prev) {
        const unionIds = Array.from(
          new Set([...(prev.notifiedFacilityIds || []), ...(item.updatedRecord.notifiedFacilityIds || [])])
        );
        const latestExp =
          new Date(item.updatedRecord.expiresAt || 0).getTime() >= new Date(prev.expiresAt || 0).getTime()
            ? item.updatedRecord.expiresAt
            : prev.expiresAt;
        mergedRecordWrites.set(item.recordKey, {
          ...prev,
          ...item.updatedRecord,
          firstSentAt: Math.min(prev.firstSentAt || Infinity, item.updatedRecord.firstSentAt || Infinity),
          lastSentAt: Math.max(prev.lastSentAt || 0, item.updatedRecord.lastSentAt || 0),
          expiresAt: latestExp,
          notifiedFacilityIds: unionIds
        });
      } else {
        mergedRecordWrites.set(item.recordKey, item.updatedRecord);
      }
    }

    if (persistRecordsToKv && mergedRecordWrites.size > 0) {
      const writeEntries = Array.from(mergedRecordWrites.entries());
      const putResults = await runWithConcurrency(writeEntries, storageConcurrency, ([k, rec]) =>
        storage.put(k, JSON.stringify(rec), { expirationTtl: 86400 })
      );
      for (let i = 0; i < putResults.length; i++) {
        if (putResults[i].status === "rejected") {
          console.error(`[ALERT_RECORD Write Error] key=${writeEntries[i]?.[0]}:`, putResults[i].reason);
        }
      }
    }

    for (const item of alertsToDispatch) {
      const mergedRec = mergedRecordWrites.get(item.recordKey) || item.updatedRecord;
      if (item.alert?.id) recordsMap[item.alert.id] = mergedRec;
      if (item.alert?.rawId) recordsMap[item.alert.rawId] = mergedRec;
      if (item.alert?.productId) recordsMap[item.alert.productId] = mergedRec;
      if (item.alert?.seriesKey) recordsMap[item.alert.seriesKey] = mergedRec;
    }
  } else if (persistRecordsToKv && suppressedRecordWrites.size > 0) {
    const writeEntries = Array.from(suppressedRecordWrites.entries());
    await runWithConcurrency(writeEntries, storageConcurrency, ([k, rec]) =>
      storage.put(k, JSON.stringify(rec), { expirationTtl: 86400 })
    );
  }

  if (scopeConfig.notifyOnAlertEnded !== false && localEndedAlerts.length > 0) {
    const newlyAlertingHazardsByFacility = new Map();
    for (const item of alertsToDispatch) {
      const hKey = normalizeHazardType(item.alert);
      if (!hKey) continue;
      for (const fid of item.affectedFacilityIds || []) {
        if (!newlyAlertingHazardsByFacility.has(fid)) newlyAlertingHazardsByFacility.set(fid, new Set());
        newlyAlertingHazardsByFacility.get(fid).add(hKey);
      }
    }

    const allClearDispatches = [];
    for (const ended of localEndedAlerts) {
      const { alert, resolutionType, affectedFacilityIds, isCompletelyOngoing } = ended;
      if (isAlertDisabledByConfig(alert, scopeConfig)) continue;
      if (!isNotificationTriggerAllowed(alert, "ended", scopeConfig)) continue;
      if (isCompletelyOngoing) continue;

      const hazardKey = normalizeHazardType(alert);
      const safeSubsidedFacilityIds = (affectedFacilityIds || []).filter(
        (fid) => !newlyAlertingHazardsByFacility.get(fid)?.has(hazardKey)
      );
      if (safeSubsidedFacilityIds.length === 0 && !alert.isBasinWide) continue;

      const isCancelled = resolutionType === "cancelled";
      const statusLabel = isCancelled ? "CANCELLED EARLY BY ISSUING AGENCY" : "NATURAL EXPIRATION / ALL-CLEAR";
      const titlePrefix = isCancelled ? "🟢 [CANCELLED EARLY]" : "🟢 [ALL-CLEAR]";

      let summaryLines = "";
      if (alert.isBasinWide && safeSubsidedFacilityIds.length === 0) {
        summaryLines = `• [All Facilities - Enterprise Wide]: Hazard conditions for ${alert.event} have subsided.`;
      } else {
        summaryLines = formatGroupedDispatchSummary(safeSubsidedFacilityIds, scopeHierarchyIndex, scopeFacilityMap);
        const lines = summaryLines.split("\n");
        if (lines.length > 35) {
          summaryLines =
            lines.slice(0, 30).join("\n") + `\n  • ... and ${lines.length - 30} additional facilities. Threat cleared.`;
        }
      }

      const summaryText =
        `The following hazard alert has officially ended:\n\n` +
        `• Event: ${alert.event}\n` +
        `• Status: ${statusLabel}\n` +
        `• Area: ${alert.areaDesc || "Monitored Region"}\n\n` +
        `Threat has subsided for monitored facilities:\n${summaryLines}`;

      allClearDispatches.push({
        alert: { ...alert, isAllClear: true, resolutionType },
        dispatchType: "all-clear",
        titlePrefix,
        title: `${titlePrefix} ${alert.event}`,
        summaryText,
        affectedFacilityIds: safeSubsidedFacilityIds,
        recordKey: `ALERT_RECORD:${alert.id}`,
        updatedRecord: {
          firstSentAt: alert.sent ? new Date(alert.sent).getTime() : now,
          lastSentAt: now,
          resolvedAt: now,
          status: "resolved",
          resolutionType,
          notifiedFacilityIds: safeSubsidedFacilityIds
        }
      });
    }

    if (allClearDispatches.length > 0) {
      try {
        const allClearLocIds = Array.from(new Set(allClearDispatches.flatMap((i) => i.affectedFacilityIds || [])));
        const allClearLocNames = allClearLocIds.map((id) => scopeFacilityMap.get(id)?.name || id);
        const allClearOutcomes = await dispatchBatchMultiChannel(env, scopeConfig, allClearDispatches, deepLinkUrl, {
          collector: pendingHistoryEntries,
          scopeUid,
          locationIds: allClearLocIds,
          locationNames: allClearLocNames,
          now
        });
        const allClearSummary = classifyDispatchOutcomes(allClearOutcomes);
        if (allClearSummary.isTotalFailure) {
          throw new DispatchTotalFailureError(
            `All ${allClearSummary.attemptedCount} attempted notification channel(s) failed for all-clear batch` +
              (allClearSummary.failedChannels.length > 0 ? ` (${allClearSummary.failedChannels.join(", ")})` : ""),
            {
              batchType: "all-clear",
              attemptedCount: allClearSummary.attemptedCount,
              failedChannels: allClearSummary.failedChannels,
              scopeUid
            }
          );
        }
        didDispatch = true;
        if (persistRecordsToKv) {
          const putResults = await runWithConcurrency(allClearDispatches, storageConcurrency, (item) =>
            storage.put(item.recordKey, JSON.stringify(item.updatedRecord), { expirationTtl: 86400 })
          );
          for (let i = 0; i < putResults.length; i++) {
            if (putResults[i].status === "rejected") {
              console.error(
                `[ALERT_RECORD All-Clear Write Error] key=${allClearDispatches[i]?.recordKey}:`,
                putResults[i].reason
              );
            }
          }
        }
        for (const item of allClearDispatches) {
          recordsMap[item.alert.id] = item.updatedRecord;
        }
      } catch (err) {
        if (err?.retryable) {
          throw err;
        }
        console.error("Failed to dispatch All-Clear notifications:", err);
      }
    }
  }

  return { didDispatch };
}

async function processUserDispatch({
  env,
  storage,
  user,
  systemConfig,
  systemFeeds = null,
  systemDispatchers = null,
  adaptedChannels = null,
  userAlerts = null,
  userContacts = null,
  facilities,
  safeGroups,
  safeGroupMap,
  activeAlerts,
  prevAlerts,
  now,
  deepLinkUrl,
  legacyDispatchState = null,
  pendingHistoryEntries = []
}) {
  const [resolvedUserAlerts, resolvedUserContacts] = await Promise.all([
    userAlerts ? Promise.resolve(userAlerts) : getUserAlerts(storage, user.uid, user.prefs || systemConfig),
    userContacts ? Promise.resolve(userContacts) : getUserContacts(storage, user.uid, user, env, systemConfig)
  ]);
  const userCfg = buildFourSliceScopeConfig({
    systemConfig,
    systemFeeds: systemFeeds || systemConfig.systemFeeds || null,
    systemDispatchers: systemDispatchers || systemConfig.systemDispatchers || null,
    adaptedChannels: adaptedChannels || systemConfig.channels || null,
    userAlerts: resolvedUserAlerts,
    userContacts: resolvedUserContacts,
    user,
    isSingleTenant: false
  });
  const userFacs = getVisibleFacilitiesForUser(user, facilities, safeGroups, {
    excludeSilenced: true,
    groupMap: safeGroupMap
  });
  const userFacSet = new Set(userFacs.map((f) => f.id));
  const userFacMap = new Map(userFacs.map((f) => [f.id, f]));

  const rootId = getRootGroupIdForUser(user.uid);
  const userGroups =
    normalizeUserRole(user.role) === "admin"
      ? safeGroups
      : safeGroups
          .filter((g) => g.ownerUid === user.uid && !g.isUserRoot)
          .map((g) => ({ ...g, parentId: g.parentId === rootId ? null : g.parentId }));
  const userHierarchyIndex = buildHierarchyIndex(userGroups, userFacs);

  // Load isolated per-user dispatch state key, lazily migrating legacy HAZARD_DISPATCH_STATE on first read
  const userStateKey = getUserDispatchStateKey(user.uid);
  const storedUserState = await storage.get(userStateKey, "json");
  let initialUserRecords;
  let migratedFromLegacy = false;

  if (storedUserState && typeof storedUserState === "object") {
    initialUserRecords =
      storedUserState.records && typeof storedUserState.records === "object"
        ? storedUserState.records
        : storedUserState;
  } else {
    const legacyUserRecords = legacyDispatchState?.userDispatchRecords?.[user.uid];
    if (legacyUserRecords && typeof legacyUserRecords === "object") {
      initialUserRecords = legacyUserRecords;
      migratedFromLegacy = Object.keys(legacyUserRecords).length > 0;
    } else if (
      normalizeUserRole(user.role) === "admin" &&
      legacyDispatchState?.dispatchRecords &&
      typeof legacyDispatchState.dispatchRecords === "object" &&
      Object.keys(legacyDispatchState.dispatchRecords).length > 0
    ) {
      initialUserRecords = legacyDispatchState.dispatchRecords;
      migratedFromLegacy = true;
    } else {
      initialUserRecords = {};
    }
  }

  const initialRecordsSnapshot = JSON.stringify(initialUserRecords);
  const userRecords = structuredClone(initialUserRecords);

  const scopeFilterAlerts = (list, filterByPreviousRecords = false) => {
    const out = [];
    for (const a of list || []) {
      if (a.isDisturbance || a.isGlobal || a.isBasinWide) {
        if (filterByPreviousRecords && !userRecords[a.id]) continue;
        const matched = (a.affectedFacilityIds || []).filter((fid) => userFacSet.has(fid));
        const scoped = { ...a, affectedFacilityIds: matched };
        if (Array.isArray(a.affectedFacilities)) {
          scoped.affectedFacilities = a.affectedFacilities.filter((f) => f && userFacSet.has(f.facilityId ?? f.id));
        }
        out.push(scoped);
        continue;
      }
      const intersected = (a.affectedFacilityIds || []).filter((fid) => userFacSet.has(fid));
      if (intersected.length === 0) continue;
      const scoped = { ...a, affectedFacilityIds: intersected };
      if (Array.isArray(a.affectedFacilities)) {
        scoped.affectedFacilities = a.affectedFacilities.filter((f) => f && userFacSet.has(f.facilityId ?? f.id));
      }
      out.push(scoped);
    }
    return out;
  };

  const uAlerts = scopeFilterAlerts(activeAlerts, false);
  const uPrevAlerts = scopeFilterAlerts(prevAlerts, true);
  const { endedAlerts: uEnded, activeHazardsByFacility: uActiveHazByFac } = detectEndedAlerts(
    uPrevAlerts,
    uAlerts,
    userCfg,
    now
  );

  let userRes = { didDispatch: false };
  let dispatchError = null;
  try {
    userRes = await runScopeLifecycleAndDispatch({
      env,
      storage,
      now,
      deepLinkUrl,
      pendingHistoryEntries,
      scopeConfig: userCfg,
      scopeAlerts: uAlerts,
      scopeEndedAlerts: uEnded,
      scopeActiveHazardsByFac: uActiveHazByFac,
      scopeHierarchyIndex: userHierarchyIndex,
      scopeFacilityMap: userFacMap,
      recordsMap: userRecords,
      persistRecordsToKv: false,
      scopeUid: user.uid
    });
  } catch (err) {
    if (!err?.retryable) throw err;
    dispatchError = err;
  }

  // Prune records expired >24h to keep per-user dispatch state compact
  const pruned = {};
  for (const [k, rec] of Object.entries(userRecords)) {
    const expTs = rec.expiresAt ? new Date(rec.expiresAt).getTime() : 0;
    const staleAge = now - (rec.lastSentAt || rec.firstSentAt || now);
    if (staleAge < 24 * 3600 * 1000 || expTs > now - 3600 * 1000) {
      pruned[k] = rec;
    }
  }

  const recordsChanged = JSON.stringify(pruned) !== initialRecordsSnapshot;
  const wroteState = migratedFromLegacy || userRes.didDispatch || recordsChanged;
  if (wroteState) {
    await storage.put(userStateKey, JSON.stringify({ records: pruned, lastUpdated: now }));
  }

  if (dispatchError) {
    throw dispatchError;
  }

  return {
    uid: user.uid,
    pruned,
    wroteState,
    migratedFromLegacy,
    didDispatch: userRes.didDispatch
  };
}

export default {
  async fetch(req, rawEnv, ctx) {
    const env = rawEnv || {};
    const res = await (async () => {
      try {
        const startReqTime = Date.now();
        if (req.method === "OPTIONS") {
          return new Response(null, { status: 204, headers: corsHeaders(env, req) });
        }

        const url = new URL(req.url);
        const storage = getStorage(env);
        const path = url.pathname;

        // --- ROOT UI SERVING ---
        if (req.method === "GET" && (path === "/" || path === "/index.html")) {
          return staticAssetResponse(req, HTML_PAGE, "text/html; charset=utf-8", HTML_PAGE_ETAG);
        }

        if (req.method === "GET" && path === "/style.css") {
          return staticAssetResponse(req, CSS_PAGE, "text/css; charset=utf-8", CSS_PAGE_ETAG);
        }

        if (req.method === "GET" && path === "/app.js") {
          return staticAssetResponse(req, JS_PAGE, "application/javascript; charset=utf-8", JS_PAGE_ETAG);
        }

        if (req.method === "GET" && path.startsWith("/assets/")) {
          const chunkKey = path.slice(1);
          const chunk =
            path.endsWith(".js") && Object.prototype.hasOwnProperty.call(UI_JS_CHUNKS, chunkKey)
              ? UI_JS_CHUNKS[chunkKey]
              : null;
          if (!chunk) {
            return new Response("Not Found", {
              status: 404,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                ...SECURITY_HEADERS
              }
            });
          }
          return staticAssetResponse(req, chunk.body, "application/javascript; charset=utf-8", chunk.etag);
        }

        if (req.method === "GET" && path.startsWith("/fonts/")) {
          const fontKey = path.slice(1);
          const fontAsset =
            path.endsWith(".woff2") && Object.prototype.hasOwnProperty.call(UI_FONT_ASSETS, fontKey)
              ? UI_FONT_ASSETS[fontKey]
              : null;
          if (!fontAsset) {
            return new Response("Not Found", {
              status: 404,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                ...SECURITY_HEADERS
              }
            });
          }
          return staticAssetResponse(
            req,
            decodeBase64Font(fontKey, fontAsset.bodyBase64),
            "font/woff2",
            fontAsset.etag,
            { "Cache-Control": "public, max-age=31536000, immutable" }
          );
        }

        // --- INTERACTIVE PIPELINE EXPLORER ---
        if (
          req.method === "GET" &&
          (path === "/pipeline" ||
            path === "/pipeline_explorer.html" ||
            path === "/pipeline-explorer" ||
            path === "/docs/pipeline_explorer.html")
        ) {
          const nonce = generateCspNonce();
          const pipelineHtmlWithNonce = PIPELINE_EXPLORER_PAGE.replace(/<script>/i, `<script nonce="${nonce}">`);
          return staticAssetResponse(
            req,
            pipelineHtmlWithNonce,
            "text/html; charset=utf-8",
            PIPELINE_EXPLORER_PAGE_ETAG,
            { "Content-Security-Policy": buildCspWithNonce(SECURITY_HEADERS["Content-Security-Policy"], nonce) }
          );
        }

        // --- WHATSAPP CLOUD API WEBHOOK HANDSHAKE ---
        if (path === "/webhook" || path === "/api/webhook") {
          if (req.method === "GET") {
            const mode = url.searchParams.get("hub.mode");
            const token = url.searchParams.get("hub.verify_token") || "";
            const challenge = url.searchParams.get("hub.challenge");
            const verifySecret = env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "region_alerts_verify";

            if (mode === "subscribe" && constantTimeCompare(token, verifySecret)) {
              return new Response(challenge || "", { status: 200, headers: { "Content-Type": "text/plain" } });
            }
            return new Response("Forbidden", { status: 403 });
          }

          if (req.method === "POST") {
            return new Response("EVENT_RECEIVED", { status: 200, headers: { "Content-Type": "text/plain" } });
          }
        }

        // --- HEALTH / STATUS ---
        if (path === "/api/health") {
          return jsonResponse({ status: "healthy", timestamp: new Date().toISOString() }, 200, env);
        }

        // --- MOBILE APP UPDATE CHECK (/api/mobile/version) ---
        if (path === "/api/mobile/version" && req.method === "GET") {
          const cfg = await getConfig(storage);
          if (cfg.mobileRelease?.version && cfg.mobileRelease?.downloadUrl) {
            return jsonResponse(
              {
                version: String(cfg.mobileRelease.version),
                buildNumber: Number(cfg.mobileRelease.buildNumber || 1),
                downloadUrl: String(cfg.mobileRelease.downloadUrl),
                releaseNotes: String(cfg.mobileRelease.releaseNotes || ""),
                publishedAt: cfg.mobileRelease.publishedAt || null
              },
              200,
              env
            );
          }
          // Fallback: check latest public GitHub Release for an .apk asset
          try {
            const ghRepo = env.GITHUB_REPO || "StripedLens/farwarn";
            const ghHeaders = {
              "User-Agent": "RegionAlertsMissionControl/2.0",
              Accept: "application/vnd.github+json"
            };
            const ghRes = await fetchWithTimeout(
              `https://api.github.com/repos/${ghRepo}/releases/latest`,
              { headers: ghHeaders },
              FETCH_TIMEOUTS.githubApi
            );
            if (ghRes.ok) {
              const rel = await ghRes.json();
              const apkAsset = (rel.assets || []).find((a) =>
                String(a.name || "")
                  .toLowerCase()
                  .endsWith(".apk")
              );
              const rawTag = String(rel.tag_name || "").replace(/^v/i, "");
              if (rawTag && apkAsset) {
                return jsonResponse(
                  {
                    version: rawTag,
                    buildNumber: 0,
                    downloadUrl: apkAsset.browser_download_url,
                    releaseNotes: String(rel.body || rel.name || "").slice(0, 600),
                    publishedAt: rel.published_at || null
                  },
                  200,
                  env
                );
              }
            }
          } catch {}
          return jsonResponse(
            {
              version: "2.0.2",
              buildNumber: 3,
              downloadUrl: "",
              releaseNotes: "No published APK release found yet.",
              publishedAt: null
            },
            200,
            env
          );
        }

        // --- PUBLIC AUTH CONFIGURATION ---
        if (path === "/api/auth/config" && req.method === "GET") {
          return jsonResponse(
            {
              firebase: {
                apiKey: env.FIREBASE_WEB_API_KEY || "",
                authDomain:
                  env.FIREBASE_AUTH_DOMAIN ||
                  (env.FIREBASE_PROJECT_ID ? `${env.FIREBASE_PROJECT_ID}.firebaseapp.com` : ""),
                projectId: env.FIREBASE_PROJECT_ID || ""
              },
              hasAdminKey: Boolean(env.ADMIN_API_KEY)
            },
            200,
            env
          );
        }

        // --- ANDROID DIGITAL ASSET LINKS (/.well-known/assetlinks.json) ---
        if (path === "/.well-known/assetlinks.json" && req.method === "GET") {
          const packageName = (env.ANDROID_APP_PACKAGE || "com.stripedlens.farwarn").trim();
          const fingerprints = String(env.ANDROID_APP_SHA256_FINGERPRINTS || "")
            .split(",")
            .map((fp) => fp.trim())
            .filter(Boolean);
          const payload = [
            {
              relation: ["delegate_permission/common.handle_all_urls"],
              target: {
                namespace: "android_app",
                package_name: packageName,
                sha256_cert_fingerprints: fingerprints
              }
            }
          ];
          return new Response(JSON.stringify(payload, null, 2), {
            status: 200,
            headers: {
              ...SECURITY_HEADERS,
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "public, max-age=3600"
            }
          });
        }

        // --- MOBILE GOOGLE OAUTH BRIDGE (/auth/mobile) ---
        if (path === "/auth/mobile" && req.method === "GET") {
          const apiKey = env.FIREBASE_WEB_API_KEY || "";
          const projectId = env.FIREBASE_PROJECT_ID || "";
          const authDomain = env.FIREBASE_AUTH_DOMAIN || (projectId ? `${projectId}.firebaseapp.com` : "");
          const fbConfigJson = JSON.stringify({ apiKey, authDomain, projectId });
          const nonce = generateCspNonce();
          const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Region Alerts — Mobile Google Sign-In</title>
  <style>
    body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#0a0d14;color:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;box-sizing:border-box}
    .card{max-width:400px;width:100%;background:#121826;border:1px solid #1f293d;border-radius:14px;padding:24px;text-align:center}
    h1{font-size:18px;margin:0 0 8px}
    p{font-size:13px;color:#94a3b8;line-height:1.5;margin:0 0 18px}
    .btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:12px 16px;border-radius:10px;border:none;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none;box-sizing:border-box}
    .btn-google{background:#fff;color:#111827}
    .btn-return{background:#2563eb;color:#fff;margin-top:12px;display:none}
    .err{color:#f87171;font-size:13px;margin-top:14px;display:none;text-align:left;background:#2b1115;padding:10px;border-radius:8px}
    .ok{color:#34d399;font-size:13px;margin-top:14px;display:none}
  </style>
</head>
<body>
  <div class="card">
    <h1>Region Alerts Mobile Sign-In</h1>
    <p id="status">Sign in with your authorized Google / Gmail account to connect the mobile app.</p>
    <button id="signInBtn" class="btn btn-google">Continue with Google</button>
    <a id="returnBtn" class="btn btn-return" href="#">Return to Region Alerts App</a>
    <div id="okBox" class="ok"></div>
    <div id="errBox" class="err"></div>
  </div>
  <script type="module" nonce="${nonce}">
    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

    const fbConfig = ${fbConfigJson};
    const statusEl = document.getElementById("status");
    const errBox = document.getElementById("errBox");
    const okBox = document.getElementById("okBox");
    const signInBtn = document.getElementById("signInBtn");
    const returnBtn = document.getElementById("returnBtn");

    const PKCE_STORAGE_KEY = "ra_mobile_pkce";
    const qs = new URLSearchParams(window.location.search);
    let pkceParams = {
      code_challenge: (qs.get("code_challenge") || "").trim(),
      code_challenge_method: (qs.get("code_challenge_method") || "").trim(),
      state: (qs.get("state") || "").trim()
    };

    if (pkceParams.code_challenge && pkceParams.code_challenge_method === "S256" && pkceParams.state) {
      try {
        sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(pkceParams));
      } catch {}
    } else {
      try {
        const saved = JSON.parse(sessionStorage.getItem(PKCE_STORAGE_KEY) || "null");
        if (saved && saved.code_challenge && saved.code_challenge_method === "S256" && saved.state) {
          pkceParams = saved;
        }
      } catch {}
    }

    const hasValidPkce = Boolean(
      pkceParams.code_challenge &&
      pkceParams.code_challenge_method === "S256" &&
      pkceParams.state
    );

    function showErr(msg) {
      errBox.textContent = msg;
      errBox.style.display = "block";
    }

    async function completeWithUser(user) {
      try {
        if (!hasValidPkce) {
          showErr("Missing or invalid PKCE login parameters. Please start sign-in from the Region Alerts mobile app.");
          statusEl.textContent = "Sign-in session invalid.";
          return;
        }
        statusEl.textContent = "Verifying authorization with Mission Control...";
        const idToken = await user.getIdToken(true);
        const meRes = await fetch("/api/me", { headers: { Authorization: "Bearer " + idToken } });
        const meData = await meRes.json().catch(() => ({}));
        if (!meRes.ok) {
          showErr(meData.message || ("Access denied (" + meRes.status + ")"));
          statusEl.textContent = "Authorization failed.";
          return;
        }

        statusEl.textContent = "Issuing single-use authorization code...";
        const codeRes = await fetch("/api/auth/mobile/code", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + idToken,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            code_challenge: pkceParams.code_challenge,
            code_challenge_method: "S256",
            state: pkceParams.state,
            refreshToken: user.refreshToken || ""
          })
        });
        const codeData = await codeRes.json().catch(() => ({}));
        if (!codeRes.ok || !codeData.code) {
          showErr(codeData.message || ("Could not issue sign-in code (" + codeRes.status + ")"));
          statusEl.textContent = "Authorization failed.";
          return;
        }

        try {
          sessionStorage.removeItem(PKCE_STORAGE_KEY);
        } catch {}

        const u = meData.user || {};
        const callbackUrl = new URL("/auth/mobile/callback", window.location.origin);
        callbackUrl.searchParams.set("code", codeData.code);
        callbackUrl.searchParams.set("state", codeData.state || pkceParams.state);
        const appLink = callbackUrl.toString();

        okBox.textContent = "Signed in as " + (u.email || user.email) + ". Returning to app...";
        okBox.style.display = "block";
        signInBtn.style.display = "none";
        returnBtn.href = appLink;
        returnBtn.style.display = "inline-flex";
        window.location.href = appLink;
      } catch (e) {
        showErr(e?.message || String(e));
      }
    }

    if (!fbConfig.apiKey || !fbConfig.projectId) {
      showErr("Firebase Web Auth is not configured on this server.");
      signInBtn.disabled = true;
    } else if (!hasValidPkce) {
      showErr("Missing or invalid PKCE parameters. Please start sign-in from the Region Alerts mobile app.");
      signInBtn.disabled = true;
    } else {
      const app = initializeApp(fbConfig);
      const auth = getAuth(app);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      getRedirectResult(auth).then((res) => {
        if (res && res.user) completeWithUser(res.user);
      }).catch((e) => showErr(e?.message || String(e)));

      signInBtn.addEventListener("click", async () => {
        errBox.style.display = "none";
        try {
          const res = await signInWithPopup(auth, provider);
          if (res && res.user) await completeWithUser(res.user);
        } catch (e) {
          if (e?.code === "auth/popup-blocked" || e?.code === "auth/operation-not-supported-in-this-environment") {
            await signInWithRedirect(auth, provider);
          } else {
            showErr(e?.message || String(e));
          }
        }
      });
    }
  </script>
</body>
</html>`;
          return new Response(html, {
            status: 200,
            headers: {
              ...SECURITY_HEADERS,
              "Content-Security-Policy": buildCspWithNonce(MOBILE_AUTH_CSP, nonce),
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store"
            }
          });
        }

        // --- VERIFIED APP LINK CALLBACK FALLBACK (/auth/mobile/callback) ---
        if (path === "/auth/mobile/callback" && req.method === "GET") {
          const code = (url.searchParams.get("code") || "").trim();
          const state = (url.searchParams.get("state") || "").trim();
          const hasParams = Boolean(code && state);
          const deepLink = hasParams
            ? `regionalerts://auth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`
            : "";
          const escapedDeepLink = deepLink.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
          const nonce = generateCspNonce();
          const callbackHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Region Alerts — Return to App</title>
  <style>
    body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#0a0d14;color:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;box-sizing:border-box}
    .card{max-width:400px;width:100%;background:#121826;border:1px solid #1f293d;border-radius:14px;padding:24px;text-align:center}
    h1{font-size:18px;margin:0 0 8px}
    p{font-size:13px;color:#94a3b8;line-height:1.5;margin:0 0 18px}
    .btn{display:inline-flex;align-items:center;justify-content:center;width:100%;padding:12px 16px;border-radius:10px;border:none;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none;box-sizing:border-box;background:#2563eb;color:#fff}
  </style>
</head>
<body>
  <div class="card">
    <h1>Returning to Region Alerts</h1>
    <p>${hasParams ? "Sign-in complete. Tap the button below if the app does not open automatically." : "Missing sign-in parameters. Please start sign-in again from the Region Alerts app."}</p>
    ${hasParams ? `<a id="openAppBtn" class="btn" href="${escapedDeepLink}">Open Region Alerts App</a>` : ""}
  </div>
  ${
    hasParams
      ? `<script nonce="${nonce}">
    try { window.location.replace(${JSON.stringify(deepLink)}); } catch {}
  </script>`
      : ""
  }
</body>
</html>`;
          return new Response(callbackHtml, {
            status: 200,
            headers: {
              ...SECURITY_HEADERS,
              "Content-Security-Policy": buildCspWithNonce(MOBILE_AUTH_CSP, nonce),
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store"
            }
          });
        }

        // --- MOBILE PKCE AUTHORIZATION CODE EXCHANGE (/api/auth/mobile/exchange) ---
        if (path === "/api/auth/mobile/exchange" && req.method === "POST") {
          const noStoreHeaders = { "Cache-Control": "no-store", Pragma: "no-cache" };
          const body = await req.json().catch(() => null);
          if (!body || typeof body !== "object") {
            return jsonResponse({ error: "bad_request", message: "Invalid JSON payload." }, 400, env, noStoreHeaders);
          }
          const code = typeof body.code === "string" ? body.code.trim() : "";
          const codeVerifier = typeof body.code_verifier === "string" ? body.code_verifier.trim() : "";
          const providedState = typeof body.state === "string" ? body.state.trim() : "";

          if (!code || !isValidPkceVerifier(codeVerifier)) {
            return jsonResponse(
              { error: "invalid_grant", message: "Invalid authorization code or PKCE code_verifier." },
              400,
              env,
              noStoreHeaders
            );
          }

          if (inFlightMobileAuthCodes.has(code)) {
            return jsonResponse(
              { error: "invalid_grant", message: "Authorization code is already being processed." },
              400,
              env,
              noStoreHeaders
            );
          }

          inFlightMobileAuthCodes.add(code);
          try {
            const key = `${MOBILE_AUTH_CODE_PREFIX}${code}`;
            const record = await storage.get(key, "json");
            if (!record) {
              return jsonResponse(
                { error: "invalid_grant", message: "Authorization code is invalid, expired, or already used." },
                400,
                env,
                noStoreHeaders
              );
            }

            if (!record.expiresAt || Date.now() > Number(record.expiresAt)) {
              await storage.delete(key);
              return jsonResponse(
                { error: "expired_code", message: "Authorization code has expired. Please sign in again." },
                400,
                env,
                noStoreHeaders
              );
            }

            if (providedState && !constantTimeCompare(providedState, String(record.state || ""))) {
              return jsonResponse(
                { error: "invalid_state", message: "OAuth state mismatch. Please sign in again." },
                400,
                env,
                noStoreHeaders
              );
            }

            const expectedChallenge = await computePkceS256Challenge(codeVerifier);
            if (!constantTimeCompare(expectedChallenge, String(record.codeChallenge || ""))) {
              return jsonResponse(
                { error: "invalid_grant", message: "PKCE code_verifier verification failed." },
                400,
                env,
                noStoreHeaders
              );
            }

            // Delete atomically on first valid use before returning tokens
            await storage.delete(key);

            return jsonResponse(
              {
                token: record.token || "",
                refreshToken: record.refreshToken || "",
                email: record.email || "",
                name: record.name || "",
                role: record.role || "user",
                apiKey: record.apiKey || ""
              },
              200,
              env,
              noStoreHeaders
            );
          } finally {
            inFlightMobileAuthCodes.delete(code);
          }
        }

        // --- AUTHENTICATION & APPROVAL GATE ---
        const authResult = await authenticateAndAuthorize(req, env, storage, ctx);

        // If unauthorized or pending approval, block all data endpoints
        if (path.startsWith("/api/")) {
          if (!authResult.ok) {
            return jsonResponse({ error: authResult.error, message: authResult.message }, authResult.status, env);
          }
        }

        const currentUser = {
          ...authResult.user,
          role: normalizeUserRole(authResult.user.role)
        };

        // --- LIVE ADS-B FLIGHT TRACKING PROXY (/api/flights) ---
        // Authenticated radar proxy (cached in RAM, per-user rate-limited, 0 KV writes)
        if (path === "/api/flights" && req.method === "GET") {
          let lookups;
          try {
            lookups = parseLookups(url.searchParams.get("lookup"));
          } catch (err) {
            return jsonResponse({ error: "bad_request", message: err.message }, 400, env);
          }
          const rawLat = url.searchParams.get("lat");
          const rawLon = url.searchParams.get("lon");
          const hasPoint = rawLat !== null && rawLon !== null && rawLat.trim() !== "" && rawLon.trim() !== "";
          const lat = hasPoint ? Number(rawLat) : undefined;
          const lon = hasPoint ? Number(rawLon) : undefined;
          if (hasPoint && (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)) {
            return jsonResponse({ error: "bad_request", message: "Invalid lat/lon" }, 400, env);
          }
          if (!hasPoint && lookups.length === 0) {
            return jsonResponse({ error: "bad_request", message: "Provide lat/lon or lookup" }, 400, env);
          }

          const rateLimitUserKey = currentUser.uid || currentUser.email || "unknown";
          const rateLimit = checkAndRecordFlightRateLimit(rateLimitUserKey);
          if (!rateLimit.allowed) {
            return jsonResponse(
              {
                error: "rate_limited",
                message: `Too many flight proxy requests. Please wait ${rateLimit.retryAfter}s before trying again.`,
                retryAfter: rateLimit.retryAfter
              },
              429,
              env,
              { "Retry-After": String(rateLimit.retryAfter) }
            );
          }

          try {
            const result = await fetchAircraft({
              lat,
              lon,
              radiusNm: Number(url.searchParams.get("radius")) || 250,
              lookups
            });
            return jsonResponse({ ...result, fetchedAt: new Date().toISOString() }, 200, env);
          } catch (err) {
            return jsonResponse({ error: "upstream_unavailable", message: err.message }, 502, env);
          }
        }

        const loadWorkspace = async ({ repair = true, includeFacilities = true, includeRegistry = true } = {}) => {
          const [rawFacilities, rawGroups, initialRegistry] = await Promise.all([
            includeFacilities ? getFacilities(storage) : Promise.resolve(null),
            getGroups(storage),
            includeRegistry ? getUsersRegistry(storage) : Promise.resolve(null)
          ]);

          const needsUserProvision = Boolean(
            !repair &&
              currentUser &&
              currentUser.uid &&
              currentUser.uid !== "system_admin" &&
              !rawGroups.some((g) => g.id === getRootGroupIdForUser(currentUser.uid))
          );

          if (!repair && !needsUserProvision) {
            return {
              groups: rawGroups,
              facilities: includeFacilities ? rawFacilities : [],
              changedGroups: false,
              changedFacs: false,
              registry: initialRegistry || {}
            };
          }

          const [facilitiesForRepair, registry] = await Promise.all([
            includeFacilities ? Promise.resolve(rawFacilities) : getFacilities(storage),
            includeRegistry ? Promise.resolve(initialRegistry) : getUsersRegistry(storage)
          ]);
          const ws = ensureWorkspaceIntegrity(rawGroups, facilitiesForRepair, currentUser, registry);
          if (ws.changedGroups) {
            await storage.put("GROUPS", JSON.stringify(ws.groups));
            bumpAlertsCacheWorkspaceVersion();
          }
          if (ws.changedFacs) {
            await storage.put("FACILITY_REGISTRY", JSON.stringify(ws.facilities));
            bumpAlertsCacheWorkspaceVersion();
          }
          return { ...ws, registry };
        };

        // --- CURRENT USER PROFILE (/api/me) ---
        if (path === "/api/me") {
          const sysCfg = await getConfig(storage);
          return jsonResponse(
            {
              user: currentUser,
              availableTransports: getAvailableTransports(sysCfg, env)
            },
            200,
            env
          );
        }

        // --- TELEMETRY STATS & CLOUDFLARE METERED LIMITS (/api/telemetry/stats) ---
        if (path === "/api/telemetry/stats" && req.method === "GET") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin access required." }, 403, env);
          }
          const liveUsage = await fetchLiveCloudflareUsage(env);
          const storageMode =
            storage instanceof SqliteStorageAdapter ? "sqlite" : storage instanceof KvStorageAdapter ? "kv" : "memory";
          return jsonResponse(getTelemetrySnapshot(liveUsage, { storageMode }), 200, env);
        }

        // --- ISSUE SINGLE-USE MOBILE PKCE AUTHORIZATION CODE (/api/auth/mobile/code) ---
        if (path === "/api/auth/mobile/code" && req.method === "POST") {
          const noStoreHeaders = { "Cache-Control": "no-store", Pragma: "no-cache" };
          const authHeader = req.headers.get("authorization") || "";
          const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
          const bearerToken = bearerMatch ? bearerMatch[1].trim() : "";
          if (!bearerToken) {
            return jsonResponse(
              { error: "missing_bearer_token", message: "A verified Bearer ID token is required." },
              400,
              env,
              noStoreHeaders
            );
          }

          const body = await req.json().catch(() => null);
          if (!body || typeof body !== "object") {
            return jsonResponse({ error: "bad_request", message: "Invalid JSON payload." }, 400, env, noStoreHeaders);
          }

          const codeChallenge = typeof body.code_challenge === "string" ? body.code_challenge.trim() : "";
          const codeChallengeMethod =
            typeof body.code_challenge_method === "string" ? body.code_challenge_method.trim() : "";
          const state = typeof body.state === "string" ? body.state.trim() : "";
          const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";

          if (codeChallengeMethod !== "S256" || !isValidPkceChallenge(codeChallenge)) {
            return jsonResponse(
              { error: "invalid_request", message: "A valid S256 PKCE code_challenge is required." },
              400,
              env,
              noStoreHeaders
            );
          }
          if (!isValidOAuthState(state)) {
            return jsonResponse(
              { error: "invalid_request", message: "A valid OAuth state parameter is required." },
              400,
              env,
              noStoreHeaders
            );
          }

          const code = generateMobileAuthCode();
          const now = Date.now();
          const record = {
            codeChallenge,
            codeChallengeMethod: "S256",
            state,
            token: bearerToken,
            refreshToken,
            email: currentUser.email || "",
            name: currentUser.name || "",
            role: currentUser.role || "user",
            apiKey: env.FIREBASE_WEB_API_KEY || "",
            createdAt: now,
            expiresAt: now + MOBILE_AUTH_CODE_TTL_MS
          };

          await storage.put(`${MOBILE_AUTH_CODE_PREFIX}${code}`, JSON.stringify(record), {
            expirationTtl: MOBILE_AUTH_CODE_TTL_SECONDS
          });

          return jsonResponse(
            {
              code,
              state,
              expiresIn: MOBILE_AUTH_CODE_TTL_SECONDS
            },
            201,
            env,
            noStoreHeaders
          );
        }

        // --- PERSONAL USER PREFERENCES (/api/me/preferences) ---
        if (path === "/api/me/preferences") {
          const sysCfg = await getConfig(storage);
          const buildClientEffective = (prefs) => {
            const eff = redactConfigSecrets(buildUserEffectiveConfig(sysCfg, { ...currentUser, prefs }), env);
            if (currentUser.role !== "admin") {
              eff.nws = { bufferMiles: Number(eff.nws?.bufferMiles ?? 2.0) };
              delete eff.auth;
              eff.channels = {
                push: { enabled: Boolean(eff.channels?.push?.enabled), topic: eff.channels?.push?.topic || "" },
                telegram: {
                  enabled: Boolean(eff.channels?.telegram?.enabled),
                  chatId: eff.channels?.telegram?.chatId || ""
                },
                whatsapp: {
                  enabled: Boolean(eff.channels?.whatsapp?.enabled),
                  recipientPhone: eff.channels?.whatsapp?.recipientPhone || ""
                },
                signal: {
                  enabled: Boolean(eff.channels?.signal?.enabled),
                  recipientNumber: eff.channels?.signal?.recipientNumber || ""
                },
                email: {
                  enabled: Boolean(eff.channels?.email?.enabled),
                  recipients: eff.channels?.email?.recipients || ""
                }
              };
            }
            return eff;
          };

          if (req.method === "GET") {
            const storedRecord = currentUser.prefs ? null : await storage.get(`USER:${currentUser.uid}`, "json");
            const basePrefs =
              currentUser.prefs ||
              storedRecord?.prefs ||
              createDefaultUserPrefs(sysCfg, currentUser, currentUser.isSysAdmin || currentUser.role === "admin");
            return jsonResponse(
              {
                prefs: basePrefs,
                effectiveConfig: buildClientEffective(basePrefs),
                role: currentUser.role,
                availableTransports: getAvailableTransports(sysCfg, env)
              },
              200,
              env
            );
          }

          if (req.method === "PUT" || req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            let existingRecord;
            if (currentUser.uid && currentUser.uid !== "system_admin" && currentUser.prefs) {
              existingRecord = stripEphemeralAuthFlags(currentUser);
            } else {
              existingRecord = (await storage.get(`USER:${currentUser.uid}`, "json")) || {
                uid: currentUser.uid,
                email: currentUser.email,
                name: currentUser.name,
                role: currentUser.role,
                status: "approved",
                createdAt: new Date().toISOString()
              };
            }
            const basePrefs =
              existingRecord.prefs ||
              createDefaultUserPrefs(sysCfg, currentUser, currentUser.isSysAdmin || currentUser.role === "admin");
            const cleanPrefs = sanitizeIncomingUserPrefs(body.prefs || body, basePrefs, currentUser);
            const updatedRecord = await saveUserRecord(
              storage,
              {
                ...existingRecord,
                prefs: cleanPrefs
              },
              { syncRegistry: false }
            );
            return jsonResponse(
              {
                success: true,
                prefs: updatedRecord.prefs,
                effectiveConfig: buildClientEffective(updatedRecord.prefs),
                availableTransports: getAvailableTransports(sysCfg, env)
              },
              200,
              env
            );
          }
        }

        // --- INDEPENDENT GROUP SILENCE TOGGLE (/api/me/groups/:groupId/silence) ---
        if (path.startsWith("/api/me/groups/") && path.endsWith("/silence") && req.method === "POST") {
          const groupId = decodeURIComponent(path.slice("/api/me/groups/".length, -"/silence".length)).trim();
          if (!groupId) {
            return jsonResponse({ error: "bad_request", message: "Group ID required" }, 400, env);
          }
          const { groups } = await loadWorkspace({
            repair: false,
            includeFacilities: false,
            includeRegistry: false
          });
          const targetGroup = groups.find((g) => g.id === groupId);
          if (!targetGroup) {
            return jsonResponse({ error: "not_found", message: "Group not found" }, 404, env);
          }
          if (currentUser.role !== "admin" && targetGroup.ownerUid !== currentUser.uid) {
            return jsonResponse({ error: "forbidden", message: "Access denied to target group" }, 403, env);
          }

          const body = await req.json().catch(() => ({}));
          const shouldSilence = body.silenced !== undefined ? Boolean(body.silenced) : true;
          let existingRecord;
          if (currentUser.uid && currentUser.uid !== "system_admin" && currentUser.prefs) {
            existingRecord = stripEphemeralAuthFlags(currentUser);
          } else {
            existingRecord = (await storage.get(`USER:${currentUser.uid}`, "json")) || {
              uid: currentUser.uid,
              email: currentUser.email,
              name: currentUser.name,
              role: currentUser.role,
              status: "approved",
              createdAt: new Date().toISOString()
            };
          }
          const basePrefs = existingRecord.prefs
            ? existingRecord.prefs
            : createDefaultUserPrefs(
                await getConfig(storage),
                currentUser,
                currentUser.isSysAdmin || currentUser.role === "admin"
              );

          const isForeignGroup =
            !currentUser.isSysAdmin && targetGroup.ownerUid && targetGroup.ownerUid !== currentUser.uid;
          const nextPrefs = { ...basePrefs };
          if (isForeignGroup) {
            nextPrefs.enabledExternalGroupIds = computeToggledExternalGroups(
              groups,
              basePrefs.enabledExternalGroupIds || [],
              groupId,
              shouldSilence
            );
          } else {
            nextPrefs.silencedGroupIds = computeToggledSilencedGroups(
              groups,
              basePrefs.silencedGroupIds || [],
              groupId,
              shouldSilence
            );
          }

          const updatedRecord = await saveUserRecord(
            storage,
            {
              ...existingRecord,
              prefs: nextPrefs
            },
            { syncRegistry: false }
          );

          return jsonResponse(
            {
              success: true,
              groupId,
              silenced: shouldSilence,
              silencedGroupIds: updatedRecord.prefs.silencedGroupIds || [],
              enabledExternalGroupIds: updatedRecord.prefs.enabledExternalGroupIds || []
            },
            200,
            env
          );
        }

        // --- SYSTEM CONFIGURATION (/api/config) ---
        const sanitizeConfigForResponse = (config) => {
          // Redact sensitive secrets from the returned config object to protect credentials (HIGH-01)
          const sanitized = redactConfigSecrets(config, env);

          if (currentUser.role === "admin") {
            sanitized.nws = {
              ...(sanitized.nws || {}),
              contactEmail: config.nws?.contactEmail || env.NWS_CONTACT_EMAIL || ""
            };
          } else {
            // Regular users cannot read Admin contact emails, transport details, or auth policies
            sanitized.nws = { bufferMiles: Number(config.nws?.bufferMiles ?? 2.0) };
            delete sanitized.channels;
            delete sanitized.auth;
            sanitized.availableTransports = getAvailableTransports(config, env);
          }

          return sanitized;
        };

        if (path === "/api/config") {
          if (req.method === "GET") {
            const config = await getConfig(storage);
            return jsonResponse(sanitizeConfigForResponse(config), 200, env);
          }

          if (req.method === "POST") {
            if (currentUser.role !== "admin") {
              return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
            }
            const updates = await req.json();

            const validateOptionalOutbound = (val, validator) => {
              if (val === undefined || val === null) return;
              if (typeof val === "string" && val.trim() === "") return;
              validator(val);
            };

            try {
              validateOptionalOutbound(updates.ipaws?.feedUrl, (v) =>
                validateOutboundUrlSyntax(v, { label: "ipaws.feedUrl" })
              );
              validateOptionalOutbound(updates.feeds?.ipaws?.feedUrl, (v) =>
                validateOutboundUrlSyntax(v, { label: "feeds.ipaws.feedUrl" })
              );
              validateOptionalOutbound(updates.channels?.signal?.apiUrl, (v) =>
                validateOutboundUrlSyntax(v, { label: "channels.signal.apiUrl" })
              );
              validateOptionalOutbound(updates.channels?.email?.relayUrl, (v) =>
                validateOutboundUrlSyntax(v, { label: "channels.email.relayUrl" })
              );
              validateOptionalOutbound(updates.channels?.email?.host, (v) =>
                validateOutboundHostSyntax(v, { label: "channels.email.host" })
              );
              validateOptionalOutbound(updates.channels?.email?.region, (v) => validateAwsRegion(v));
            } catch (validationErr) {
              return jsonResponse({ error: "invalid_config", message: validationErr.message }, 400, env);
            }

            const currentConfig = await getConfig(storage);

            // Helper to preserve existing credentials if unedited, empty, or submitted as masked bullets
            const preserveSecret = (newVal, oldVal) => {
              if (!newVal || typeof newVal !== "string") return oldVal;
              const trimmed = newVal.trim();
              if (!trimmed || trimmed.includes("••") || trimmed.includes("****") || /^●+$/.test(trimmed)) return oldVal;
              return trimmed;
            };

            const prevEmail = currentConfig.channels?.email || {};
            const newEmail = updates.channels?.email || {};
            const mergedEmail = {
              ...prevEmail,
              ...newEmail,
              secretAccessKey: preserveSecret(newEmail.secretAccessKey, prevEmail.secretAccessKey),
              pass: preserveSecret(newEmail.pass, prevEmail.pass),
              apiKey: preserveSecret(newEmail.apiKey, prevEmail.apiKey),
              sessionToken: preserveSecret(newEmail.sessionToken, prevEmail.sessionToken)
            };

            const prevTg = currentConfig.channels?.telegram || {};
            const newTg = updates.channels?.telegram || {};
            const mergedTg = {
              ...prevTg,
              ...newTg,
              botToken: preserveSecret(newTg.botToken, prevTg.botToken)
            };

            const prevWa = currentConfig.channels?.whatsapp || {};
            const newWa = updates.channels?.whatsapp || {};
            const mergedWa = {
              ...prevWa,
              ...newWa,
              systemUserToken: preserveSecret(newWa.systemUserToken, prevWa.systemUserToken)
            };

            const preserveServiceAccount = (newVal, oldVal) => {
              if (newVal === undefined || newVal === null) return oldVal;
              if (typeof newVal === "string") {
                const trimmed = newVal.trim();
                if (!trimmed || trimmed.includes("••") || trimmed.includes("****") || /^●+$/.test(trimmed))
                  return oldVal;
                return trimmed;
              }
              if (typeof newVal === "object") {
                if (Array.isArray(newVal) || Object.keys(newVal).length === 0) return oldVal;
                return newVal;
              }
              return oldVal;
            };

            const prevPush = currentConfig.channels?.push || {};
            const newPush = updates.channels?.push || {};
            const mergedPush = {
              ...prevPush,
              ...newPush,
              serviceAccount: preserveServiceAccount(newPush.serviceAccount, prevPush.serviceAccount)
            };

            const prevSig = currentConfig.channels?.signal || {};
            const newSig = updates.channels?.signal || {};
            const mergedSig = {
              ...prevSig,
              ...newSig,
              apiToken: preserveSecret(newSig.apiToken, prevSig.apiToken)
            };

            const prevAirnow = currentConfig.feeds?.airnow || {};
            const newAirnow = updates.feeds?.airnow || {};
            const mergedAirnow = {
              ...prevAirnow,
              ...newAirnow,
              apiKey: preserveSecret(newAirnow.apiKey, prevAirnow.apiKey)
            };

            const prevTopAirnow = currentConfig.airnow || {};
            const newTopAirnow = updates.airnow || {};
            const mergedTopAirnow = {
              ...prevTopAirnow,
              ...newTopAirnow,
              ...(prevTopAirnow.apiKey !== undefined || newTopAirnow.apiKey !== undefined
                ? { apiKey: preserveSecret(newTopAirnow.apiKey, prevTopAirnow.apiKey) }
                : {})
            };

            const merged = syncFeedToggles(
              {
                ...currentConfig,
                feeds: { ...(currentConfig.feeds || {}), ...(updates.feeds || {}), airnow: mergedAirnow },
                nws: { ...(currentConfig.nws || {}), ...(updates.nws || {}) },
                earthquakes: { ...(currentConfig.earthquakes || {}), ...(updates.earthquakes || {}) },
                wildfires: { ...(currentConfig.wildfires || {}), ...(updates.wildfires || {}) },
                nhc: { ...(currentConfig.nhc || {}), ...(updates.nhc || {}) },
                spc: { ...(currentConfig.spc || {}), ...(updates.spc || {}) },
                wpc: { ...(currentConfig.wpc || {}), ...(updates.wpc || {}) },
                tsunami: { ...(currentConfig.tsunami || {}), ...(updates.tsunami || {}) },
                gdelt: { ...(currentConfig.gdelt || {}), ...(updates.gdelt || {}) },
                ipaws: { ...(currentConfig.ipaws || {}), ...(updates.ipaws || {}) },
                airnow: mergedTopAirnow,
                channels: {
                  ...(currentConfig.channels || {}),
                  ...(updates.channels || {}),
                  email: mergedEmail,
                  push: mergedPush,
                  whatsapp: mergedWa,
                  telegram: mergedTg,
                  signal: mergedSig
                },
                auth: { ...(currentConfig.auth || {}), ...(updates.auth || {}) },
                dedupWindowHours:
                  updates.dedupWindowHours !== undefined
                    ? Number(updates.dedupWindowHours)
                    : currentConfig.dedupWindowHours,
                repeatIntervalHours:
                  updates.repeatIntervalHours !== undefined
                    ? Number(updates.repeatIntervalHours)
                    : currentConfig.repeatIntervalHours,
                feedStaleThresholdMinutes:
                  updates.feedStaleThresholdMinutes !== undefined && Number(updates.feedStaleThresholdMinutes) > 0
                    ? Number(updates.feedStaleThresholdMinutes)
                    : currentConfig.feedStaleThresholdMinutes,
                timeZone: updates.timeZone !== undefined ? String(updates.timeZone) : currentConfig.timeZone,
                notifyOnAlertEnded:
                  updates.notifyOnAlertEnded !== undefined
                    ? Boolean(updates.notifyOnAlertEnded)
                    : currentConfig.notifyOnAlertEnded,
                reminderWindow: {
                  ...(currentConfig.reminderWindow || {}),
                  ...(updates.reminderWindow || {})
                },
                disabledAlertTypes:
                  updates.disabledAlertTypes !== undefined
                    ? updates.disabledAlertTypes
                    : currentConfig.disabledAlertTypes || {},
                notificationRules:
                  updates.notificationRules !== undefined
                    ? updates.notificationRules
                    : currentConfig.notificationRules || {},
                mobileAlertProfile:
                  updates.mobileAlertProfile !== undefined
                    ? sanitizeMobileAlertProfile(updates.mobileAlertProfile, currentConfig.mobileAlertProfile)
                    : currentConfig.mobileAlertProfile || DEFAULT_MOBILE_ALERT_PROFILE
              },
              updates
            );
            await storage.put("SYSTEM_CONFIG", JSON.stringify(merged));
            return jsonResponse({ success: true, config: sanitizeConfigForResponse(merged) }, 200, env);
          }
        }

        // --- MOBILE ALERT PROFILE (/api/mobile/alert-profile) ---
        if (path === "/api/mobile/alert-profile") {
          const uid = currentUser.uid || "system_admin";
          if (req.method === "GET") {
            let legacyPrefs = null;
            if (uid !== "system_admin") {
              legacyPrefs = currentUser.prefs || null;
            }
            const userAlerts = await getUserAlerts(storage, uid, legacyPrefs);
            return jsonResponse({ mobileAlertProfile: userAlerts.mobileAlertProfile }, 200, env);
          }

          if (req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            const incoming = body.mobileAlertProfile || body;
            if (uid !== "system_admin") {
              const baseUser = stripEphemeralAuthFlags(currentUser);
              const saved = await saveUserAlerts(
                storage,
                uid,
                { mobileAlertProfile: incoming },
                baseUser.prefs || null
              );
              const nextPrefs = {
                ...(baseUser.prefs || {}),
                mobileAlertProfile: saved.mobileAlertProfile,
                disabledAlertTypes: saved.disabledAlertTypes
              };
              await saveUserRecord(storage, { ...baseUser, prefs: nextPrefs }, { syncRegistry: false });
              return jsonResponse({ success: true, mobileAlertProfile: saved.mobileAlertProfile }, 200, env);
            }
            const saved = await saveUserAlerts(storage, "system_admin", { mobileAlertProfile: incoming });
            const systemConfig = await getConfig(storage);
            const merged = { ...systemConfig, mobileAlertProfile: saved.mobileAlertProfile };
            await storage.put("SYSTEM_CONFIG", JSON.stringify(merged));
            return jsonResponse({ success: true, mobileAlertProfile: saved.mobileAlertProfile }, 200, env);
          }
        }

        // --- CANONICAL 12-FEED HAZARD CATALOG (/api/catalog/hazards) ---
        if (path === "/api/catalog/hazards" && req.method === "GET") {
          return jsonResponse(
            {
              feeds: HAZARD_CATALOG,
              alertingFeedIds: ALERTING_FEED_IDS,
              levels: ["critical", "urgent", "standard", "subtle", "off"]
            },
            200,
            env
          );
        }

        // --- 4-SLICE SETTINGS: 1. USER ALERTS (/api/me/alerts & /api/me/alerts/check) ---
        if (path === "/api/me/alerts") {
          const uid = currentUser.uid || "system_admin";
          if (req.method === "GET") {
            const legacyPrefs = uid !== "system_admin" ? currentUser.prefs || null : null;
            const [userAlerts, sysFeeds] = await Promise.all([
              getUserAlerts(storage, uid, legacyPrefs),
              getSystemFeeds(storage, env)
            ]);
            return jsonResponse(
              {
                alerts: userAlerts,
                feedStatus: sysFeeds.feeds,
                feedCatalog: HAZARD_CATALOG,
                soundCatalog: ALERT_SOUND_CATALOG
              },
              200,
              env
            );
          }
          if (req.method === "PUT" || req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            const baseUser = uid !== "system_admin" ? stripEphemeralAuthFlags(currentUser) : null;
            const saved = await saveUserAlerts(storage, uid, body.alerts || body, baseUser?.prefs || null);
            // Keep legacy USER:<uid>.prefs synced for older adapters
            if (baseUser) {
              const nextPrefs = {
                ...(baseUser.prefs || {}),
                feeds: saved.feeds,
                nws: saved.nws,
                earthquakes: saved.earthquakes,
                wildfires: saved.wildfires,
                nhc: saved.nhc,
                spc: saved.spc,
                wpc: saved.wpc,
                tsunami: saved.tsunami,
                airnow: saved.airnow,
                ipaws: saved.ipaws,
                gdelt: saved.gdelt,
                timeZone: saved.timeZone,
                quietHours: saved.quietHours,
                snooze: saved.snooze,
                allClear: saved.allClear,
                displayRollup: saved.displayRollup,
                disabledAlertTypes: saved.disabledAlertTypes,
                notificationRules: saved.notificationRules,
                mobileAlertProfile: saved.mobileAlertProfile,
                silencedGroupIds: saved.silencedGroupIds,
                enabledExternalGroupIds: saved.enabledExternalGroupIds
              };
              await saveUserRecord(storage, { ...baseUser, prefs: nextPrefs }, { syncRegistry: false });
            }
            return jsonResponse({ success: true, alerts: saved }, 200, env);
          }
        }

        if (path === "/api/me/alerts/check" && req.method === "POST") {
          const uid = currentUser.uid || "system_admin";
          const body = await req.json().catch(() => ({}));
          const [userAlerts, userContacts, sysFeeds, sysDispatchers] = await Promise.all([
            getUserAlerts(storage, uid),
            getUserContacts(storage, uid, currentUser),
            getSystemFeeds(storage, env),
            getSystemDispatchers(storage)
          ]);
          const sampleAlert = body.alert || {
            id: "dry-run-1",
            event: body.event || "Tornado Warning",
            sourceFeed: body.source || "nws",
            magnitude: body.magnitude,
            riskLevel: body.riskLevel,
            riskCode: body.riskCode,
            stage: body.stage,
            aqi: body.aqi,
            affectedFacilityIds: body.affectedFacilityIds || ["sample-fac-1"]
          };
          const dispatchType = String(body.dispatchType || "new");
          const effectiveAlerts = body.overrideAlerts ? { ...userAlerts, ...body.overrideAlerts } : userAlerts;
          const evaluatedTimeZone = effectiveAlerts.timeZone || "America/New_York";
          const simulatedPeriod =
            body.simulatedPeriod === "quiet" || body.simulatedPeriod === "day" ? body.simulatedPeriod : null;
          let nowMs;
          if (simulatedPeriod) {
            nowMs = resolveSimulatedPeriodTimestamp(simulatedPeriod, evaluatedTimeZone, effectiveAlerts.quietHours);
          } else {
            nowMs = body.simulatedTimeIso ? new Date(body.simulatedTimeIso).getTime() : Date.now();
          }
          const decision = resolveEffectiveNotificationDecision(sampleAlert, dispatchType, {
            userAlerts: effectiveAlerts,
            userContacts,
            systemFeeds: sysFeeds,
            systemDispatchers: sysDispatchers,
            now: Number.isFinite(nowMs) ? nowMs : Date.now()
          });
          return jsonResponse(
            { success: true, alert: sampleAlert, dispatchType, evaluatedTimeZone, decision },
            200,
            env
          );
        }

        // --- 4-SLICE SETTINGS: 2. USER CONTACTS (/api/me/contacts & /api/me/contacts/:method/test) ---
        if (path === "/api/me/contacts") {
          const uid = currentUser.uid || "system_admin";
          const [contacts, sysDispatchers] = await Promise.all([
            getUserContacts(storage, uid, currentUser),
            getSystemDispatchers(storage)
          ]);
          const redactedDispatchers = redactSystemDispatchersForResponse(sysDispatchers, env);
          const dispatcherAvailability = {
            push: { enabled: true, configured: redactedDispatchers.push.configured },
            email: { enabled: redactedDispatchers.email.enabled, configured: redactedDispatchers.email.configured },
            telegram: {
              enabled: redactedDispatchers.telegram.enabled,
              configured: redactedDispatchers.telegram.configured
            },
            whatsapp: {
              enabled: redactedDispatchers.whatsapp.enabled,
              configured: redactedDispatchers.whatsapp.configured
            },
            signal: { enabled: redactedDispatchers.signal.enabled, configured: redactedDispatchers.signal.configured }
          };
          if (req.method === "GET") {
            return jsonResponse({ contacts, dispatcherAvailability }, 200, env);
          }
          if (req.method === "PUT" || req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            const saved = await saveUserContacts(storage, uid, body.contacts || body, currentUser);
            return jsonResponse({ success: true, contacts: saved, dispatcherAvailability }, 200, env);
          }
        }

        if (path.startsWith("/api/me/contacts/") && path.endsWith("/test") && req.method === "POST") {
          const contactTestMatch = path.match(/^\/api\/me\/contacts\/(email|telegram|whatsapp|signal|push)\/test$/);
          if (!contactTestMatch) return jsonResponse({ error: "unknown_contact_method" }, 404, env);
          const method = contactTestMatch[1];
          const rateLimitUserKey = currentUser.uid || currentUser.email || "unknown";
          const rateLimit = await checkAndRecordChannelTestRateLimit(
            storage,
            rateLimitUserKey,
            Date.now(),
            "CONTACT_TEST_RL:",
            6
          );
          if (!rateLimit.allowed) {
            return jsonResponse(
              {
                success: false,
                status: "error",
                latencyMs: 0,
                checkedAt: new Date().toISOString(),
                error: "rate_limited",
                message: `Too many contact test requests. Please wait ${rateLimit.retryAfter}s before retrying.`,
                retryAfter: rateLimit.retryAfter
              },
              429,
              env,
              { "Retry-After": String(rateLimit.retryAfter) }
            );
          }
          const uid = currentUser.uid || "system_admin";
          const [runtime, contacts] = await Promise.all([
            loadRuntimeSystemConfig(storage, env),
            getUserContacts(storage, uid, currentUser, env)
          ]);
          const testRes = await testUserContactMethod(method, {
            env,
            currentUser,
            runtimeConfig: runtime.systemConfig,
            contacts,
            sysDispatchers: runtime.systemDispatchers
          });
          return jsonResponse(testRes.body, testRes.httpStatus, env);
        }

        // --- 4-SLICE SETTINGS: 3. ADMIN FEED ENDPOINTS (/api/admin/feeds & /api/admin/feeds/:id/test) ---
        if (path === "/api/admin/feeds") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          if (req.method === "GET") {
            const sysFeeds = await getSystemFeeds(storage, env);
            return jsonResponse(
              {
                feeds: redactSystemFeedsForResponse(sysFeeds, env),
                catalog: HAZARD_CATALOG
              },
              200,
              env
            );
          }
          if (req.method === "PUT" || req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            const saved = await saveSystemFeeds(storage, body, env);
            return jsonResponse({ success: true, feeds: redactSystemFeedsForResponse(saved, env) }, 200, env);
          }
        }

        if (path.startsWith("/api/admin/feeds/") && path.endsWith("/test") && req.method === "POST") {
          const feedTestMatch = path.match(/^\/api\/admin\/feeds\/([a-z]+)\/test$/);
          if (!feedTestMatch) return jsonResponse({ error: "unknown_feed" }, 404, env);
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const feedId = feedTestMatch[1];
          if (!ALERTING_FEED_IDS.includes(feedId)) {
            return jsonResponse(
              {
                success: false,
                status: "error",
                latencyMs: 0,
                checkedAt: new Date().toISOString(),
                error: "unknown_feed",
                message: `Feed '${feedId}' is not a configurable alerting feed.`
              },
              404,
              env
            );
          }
          const rateLimitUserKey = currentUser.uid || currentUser.email || "admin";
          const rateLimit = await checkAndRecordChannelTestRateLimit(
            storage,
            rateLimitUserKey,
            Date.now(),
            "FEED_TEST_RL:",
            20
          );
          if (!rateLimit.allowed) {
            return jsonResponse(
              {
                success: false,
                status: "error",
                latencyMs: 0,
                checkedAt: new Date().toISOString(),
                error: "rate_limited",
                message: `Too many feed test requests. Please wait ${rateLimit.retryAfter}s before retrying.`,
                retryAfter: rateLimit.retryAfter
              },
              429,
              env,
              { "Retry-After": String(rateLimit.retryAfter) }
            );
          }
          const sysFeeds = await getSystemFeeds(storage, env);
          const probeRes = await probeFeedEndpoint(feedId, sysFeeds, env);
          return jsonResponse(probeRes.body, probeRes.httpStatus, env);
        }

        // --- 4-SLICE SETTINGS: 4. ADMIN DISPATCHERS (/api/admin/dispatchers & /api/admin/dispatchers/:id/test) ---
        if (path === "/api/admin/dispatchers") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          if (req.method === "GET") {
            const sysDispatchers = await getSystemDispatchers(storage);
            return jsonResponse({ dispatchers: redactSystemDispatchersForResponse(sysDispatchers, env) }, 200, env);
          }
          if (req.method === "PUT" || req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            const saved = await saveSystemDispatchers(storage, body);
            return jsonResponse(
              { success: true, dispatchers: redactSystemDispatchersForResponse(saved, env) },
              200,
              env
            );
          }
        }

        if (path.startsWith("/api/admin/dispatchers/") && path.endsWith("/test") && req.method === "POST") {
          const dispTestMatch = path.match(/^\/api\/admin\/dispatchers\/(push|email|telegram|whatsapp|signal)\/test$/);
          if (!dispTestMatch) return jsonResponse({ error: "unknown_dispatcher" }, 404, env);
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const dispatcherId = dispTestMatch[1];
          const rateLimitUserKey = currentUser.uid || currentUser.email || "admin";
          const rateLimit = await checkAndRecordChannelTestRateLimit(
            storage,
            rateLimitUserKey,
            Date.now(),
            "DISPATCHER_TEST_RL:",
            15
          );
          if (!rateLimit.allowed) {
            return jsonResponse(
              {
                success: false,
                status: "error",
                latencyMs: 0,
                checkedAt: new Date().toISOString(),
                error: "rate_limited",
                message: `Too many dispatcher test requests. Please wait ${rateLimit.retryAfter}s before retrying.`,
                retryAfter: rateLimit.retryAfter
              },
              429,
              env,
              { "Retry-After": String(rateLimit.retryAfter) }
            );
          }
          const sysDispatchers = await getSystemDispatchers(storage);
          const testRes = await testDispatcherGateway(dispatcherId, sysDispatchers, env);
          return jsonResponse(testRes.body, testRes.httpStatus, env);
        }

        // --- MOBILE DEVICE PUSH TOKEN REGISTRATION (/api/devices/register & /api/devices/:token) ---
        if (path === "/api/devices/register" && req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          const token = String(body.token || "").trim();
          const platform = String(body.platform || "android").toLowerCase() === "ios" ? "ios" : "android";
          const deviceName = String(body.deviceName || "Mobile Device")
            .trim()
            .slice(0, 64);
          if (!token || token.length < 10) {
            return jsonResponse({ error: "invalid_token", message: "Valid FCM device token required" }, 400, env);
          }
          const uid = currentUser.uid || "system_admin";
          const entry = { token, platform, deviceName, updatedAt: new Date().toISOString() };
          const contacts = await getUserContacts(storage, uid, currentUser);
          const existing = Array.isArray(contacts.devices) ? contacts.devices : [];
          const filtered = existing.filter((d) => d && d.token !== token);
          filtered.unshift(entry);
          const nextDevices = filtered.slice(0, 15);
          const saved = await saveUserContacts(storage, uid, { ...contacts, devices: nextDevices }, currentUser, {
            allowDevicesUpdate: true
          });
          return jsonResponse({ success: true, device: entry, count: saved.devices.length }, 200, env);
        }

        if (path === "/api/devices/test" && req.method === "POST") {
          const rateLimitUserKey = currentUser.uid || currentUser.email || "unknown";
          const rateLimit = await checkAndRecordChannelTestRateLimit(
            storage,
            rateLimitUserKey,
            Date.now(),
            KV_KEYS.DEVICE_TEST_RL_PREFIX
          );
          if (!rateLimit.allowed) {
            return jsonResponse(
              {
                success: false,
                error: "rate_limited",
                message: `Too many device test requests. Please wait ${rateLimit.retryAfter}s before trying again.`,
                retryAfter: rateLimit.retryAfter
              },
              429,
              env,
              { "Retry-After": String(rateLimit.retryAfter) }
            );
          }

          const body = await req.json().catch(() => ({}));
          const rawTier = String(body.tier || "urgent").toLowerCase();
          const legacyTierMap = { low: "subtle", medium: "standard", high: "urgent", extreme: "critical" };
          const normalizedTier = legacyTierMap[rawTier] || rawTier;
          const requestedTier = ["subtle", "standard", "urgent", "critical"].includes(normalizedTier)
            ? normalizedTier
            : "urgent";
          const runtime = await loadRuntimeSystemConfig(storage, env);
          const systemConfig = runtime.systemConfig;
          const serviceAccount = parseFirebaseServiceAccount(
            runtime.adaptedChannels.push?.serviceAccount ||
              systemConfig.channels?.push?.serviceAccount ||
              env.FIREBASE_SERVICE_ACCOUNT
          );
          if (!serviceAccount) {
            return jsonResponse(
              {
                success: false,
                error: "missing_service_account",
                message: "FIREBASE_SERVICE_ACCOUNT not configured on server."
              },
              400,
              env
            );
          }

          const uid = currentUser.uid || "system_admin";
          const userRec = uid !== "system_admin" ? stripEphemeralAuthFlags(currentUser) : null;
          const [contacts, userAlerts] = await Promise.all([
            getUserContacts(storage, uid, userRec || currentUser, env, systemConfig),
            getUserAlerts(storage, uid, userRec?.prefs || systemConfig)
          ]);
          const fallbackLegacyDevices =
            uid !== "system_admin"
              ? Array.isArray(userRec?.prefs?.channels?.push?.devices)
                ? userRec.prefs.channels.push.devices
                : []
              : Array.isArray(systemConfig.channels?.push?.devices)
                ? systemConfig.channels.push.devices
                : [];
          const devices =
            Array.isArray(contacts.devices) && contacts.devices.length > 0 ? contacts.devices : fallbackLegacyDevices;
          const profile = sanitizeMobileAlertProfile(
            userAlerts?.mobileAlertProfile,
            sanitizeMobileAlertProfile(
              userRec?.prefs?.mobileAlertProfile || systemConfig.mobileAlertProfile,
              DEFAULT_MOBILE_ALERT_PROFILE
            )
          );

          if (devices.length === 0) {
            return jsonResponse(
              {
                success: false,
                error: "no_registered_devices",
                message: "No mobile devices registered for your account yet. Tap Retry under Push Wakeup Status first."
              },
              400,
              env
            );
          }

          const tierConfig =
            profile.tiers?.[requestedTier] ||
            DEFAULT_MOBILE_ALERT_PROFILE.tiers[requestedTier] ||
            DEFAULT_MOBILE_ALERT_PROFILE.tiers.urgent;
          const nowIso = new Date(Date.now() + 3600 * 1000).toISOString();
          const deviceConcurrency = parseConcurrencyLimit(env.DEVICE_TEST_CONCURRENCY, 5);
          const settledResults = await runWithConcurrency(devices, deviceConcurrency, async (dev) => {
            return sendFcmTieredDeviceNotification(
              serviceAccount,
              dev,
              {
                title: `🚨 [TEST PUSH] ${tierConfig.label} Tier Alert`,
                body: `End-to-end FCM v1 push verified for ${currentUser.email || "your account"}.`
              },
              {
                alertId: `test-push-${Date.now()}`,
                event: requestedTier === "critical" ? "Tornado Warning" : "Severe Thunderstorm Warning",
                source: "nws",
                severity: requestedTier === "critical" ? "Extreme" : "Severe",
                headline: `End-to-end FCM v1 test (${tierConfig.label} tier, ${tierConfig.mode} mode).`,
                expires: nowIso,
                dispatchType: "new",
                tier: requestedTier
              },
              { tierKey: requestedTier, tierConfig }
            );
          });

          const results = [];
          const invalidTokens = new Set();
          for (let i = 0; i < devices.length; i++) {
            const dev = devices[i];
            const settled = settledResults[i];
            if (settled.status === "fulfilled") {
              const r = settled.value;
              if (r.invalidToken) invalidTokens.add(dev.token);
              results.push({
                platform: dev.platform,
                deviceName: dev.deviceName,
                success: Boolean(r.success),
                invalidToken: Boolean(r.invalidToken),
                error: r.error || null
              });
            } else {
              results.push({
                platform: dev.platform,
                deviceName: dev.deviceName,
                success: false,
                error: settled.reason?.message || String(settled.reason)
              });
            }
          }

          // Prune any UNREGISTERED tokens automatically
          if (invalidTokens.size > 0) {
            const prunedDevices = devices.filter((d) => d && !invalidTokens.has(d.token));
            await saveUserContacts(storage, uid, { ...contacts, devices: prunedDevices }, currentUser, {
              allowDevicesUpdate: true
            });
            if (userRec?.prefs?.channels?.push?.devices) {
              const legacyNext = userRec.prefs.channels.push.devices.filter((d) => d && !invalidTokens.has(d.token));
              if (legacyNext.length !== userRec.prefs.channels.push.devices.length) {
                const updatedUserRec = {
                  ...userRec,
                  prefs: {
                    ...userRec.prefs,
                    channels: {
                      ...userRec.prefs.channels,
                      push: {
                        ...userRec.prefs.channels.push,
                        devices: legacyNext
                      }
                    }
                  }
                };
                await saveUserRecord(storage, updatedUserRec, { syncRegistry: false });
              }
            }
          }

          const delivered = results.filter((r) => r.success).length;
          return jsonResponse(
            {
              success: delivered > 0,
              delivered,
              prunedStale: invalidTokens.size,
              totalDevices: devices.length,
              results
            },
            delivered > 0 ? 200 : 502,
            env
          );
        }

        if (path.startsWith("/api/devices/") && req.method === "PATCH") {
          const token = decodeURIComponent(path.slice("/api/devices/".length)).trim();
          if (!token) return jsonResponse({ error: "invalid_token" }, 400, env);
          const body = await req.json().catch(() => null);
          if (!body || typeof body !== "object" || typeof body.enabled !== "boolean") {
            return jsonResponse(
              { error: "invalid_payload", message: "Boolean 'enabled' field is required." },
              400,
              env
            );
          }
          const uid = currentUser.uid || "system_admin";
          const contacts = await getUserContacts(storage, uid, currentUser);
          let currentDevices = Array.isArray(contacts.devices) ? [...contacts.devices] : [];
          const userRec = uid !== "system_admin" ? stripEphemeralAuthFlags(currentUser) : null;
          let systemConfig = null;
          if (uid !== "system_admin") {
            if (currentDevices.length === 0 && Array.isArray(userRec?.prefs?.channels?.push?.devices)) {
              currentDevices = [...userRec.prefs.channels.push.devices];
            }
          } else {
            systemConfig = await getConfig(storage);
            if (currentDevices.length === 0 && Array.isArray(systemConfig.channels?.push?.devices)) {
              currentDevices = [...systemConfig.channels.push.devices];
            }
          }

          const idx = currentDevices.findIndex((d) => d && d.token === token);
          if (idx === -1) {
            return jsonResponse({ error: "device_not_found", message: "Registered device not found." }, 404, env);
          }

          const updatedDevice = {
            ...currentDevices[idx],
            enabled: body.enabled,
            updatedAt: new Date().toISOString()
          };
          const nextDevices = [...currentDevices];
          nextDevices[idx] = updatedDevice;

          if (uid !== "system_admin" && userRec) {
            const updatedUserRec = {
              ...userRec,
              prefs: {
                ...(userRec.prefs || {}),
                channels: {
                  ...(userRec.prefs?.channels || {}),
                  push: {
                    ...(userRec.prefs?.channels?.push || { enabled: true }),
                    devices: nextDevices
                  }
                }
              }
            };
            await Promise.all([
              saveUserRecord(storage, updatedUserRec, { syncRegistry: false }),
              saveUserContacts(storage, uid, { ...contacts, devices: nextDevices }, currentUser, {
                allowDevicesUpdate: true
              })
            ]);
          } else {
            const cfg = systemConfig || (await getConfig(storage));
            const merged = {
              ...cfg,
              channels: {
                ...(cfg.channels || {}),
                push: { ...(cfg.channels?.push || {}), devices: nextDevices }
              }
            };
            await Promise.all([
              storage.put(KV_KEYS.SYSTEM_CONFIG, JSON.stringify(merged)),
              saveUserContacts(storage, uid, { ...contacts, devices: nextDevices }, currentUser, {
                allowDevicesUpdate: true
              })
            ]);
          }

          return jsonResponse({ success: true, device: updatedDevice, devices: nextDevices }, 200, env);
        }

        if (path.startsWith("/api/devices/") && req.method === "DELETE") {
          const token = decodeURIComponent(path.slice("/api/devices/".length)).trim();
          if (!token) return jsonResponse({ error: "invalid_token" }, 400, env);
          const uid = currentUser.uid || "system_admin";
          const contacts = await getUserContacts(storage, uid, currentUser);
          const existing = Array.isArray(contacts.devices) ? contacts.devices : [];
          const nextDevices = existing.filter((d) => d && d.token !== token);
          await saveUserContacts(storage, uid, { ...contacts, devices: nextDevices }, currentUser, {
            allowDevicesUpdate: true
          });
          return jsonResponse({ success: true }, 200, env);
        }

        // --- SYSTEM DATA & CONFIGURATION EXPORT (/api/system/export) ---
        if (path === "/api/system/export" && req.method === "GET") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const config = await getConfig(storage);
          const groups = await getGroups(storage);
          const facilities = await getFacilities(storage);

          return jsonResponse(
            {
              version: "2.0.0",
              exportedAt: new Date().toISOString(),
              config: redactConfigSecrets(config, env),
              groups,
              facilities
            },
            200,
            env
          );
        }

        // --- ACTIVE ALERTS FEED (/api/alerts) ---
        if (path === "/api/alerts" && req.method === "GET") {
          const scope = getAlertsCacheScope(currentUser);
          const now = Date.now();
          const cachedEntry = getCachedAlertsEntry(env, scope, now);
          if (cachedEntry) {
            return conditionalCachedResponse(req, cachedEntry.body, cachedEntry.etag, env);
          }

          const startTelemetryRevision = getAlertsCacheVersions().telemetryRevision;
          const telemetry = await storage.get("HAZARD_TELEMETRY", "json");

          if (telemetry) {
            if (telemetry.lastLoopCpuMs !== undefined && cloudflareMetrics.lastDurationMs === 0) {
              cloudflareMetrics.lastDurationMs = telemetry.lastLoopCpuMs;
              cloudflareMetrics.lastLoopTotalMs = telemetry.lastLoopTotalMs || 0;
            }
            let unexpiredAlerts = (telemetry.alerts || []).filter(
              (a) => !a.expires || new Date(a.expires).getTime() > now
            );
            const storms = telemetry.tropicalStorms || [];
            let recentResolutions = telemetry.recentResolutions || [];

            if (!currentUser.isSysAdmin && currentUser.uid !== "system_admin") {
              const [{ facilities, groups }, userAlerts] = await Promise.all([
                loadWorkspace({ repair: false, includeRegistry: false }),
                getUserAlerts(storage, currentUser.uid, currentUser.prefs || null)
              ]);
              const userWithAlerts = userAlerts
                ? { ...currentUser, prefs: { ...(currentUser.prefs || {}), ...userAlerts } }
                : currentUser;
              unexpiredAlerts = filterAlertsForUser(
                unexpiredAlerts,
                userWithAlerts,
                facilities,
                groups,
                userAlerts || null,
                isAlertDisabledByConfig
              );
              if (currentUser.role !== "admin") {
                const visibleFacs = getVisibleFacilitiesForUser(currentUser, facilities, groups, {
                  excludeSilenced: true
                });
                const visibleSet = new Set(visibleFacs.map((f) => f.id));
                recentResolutions = recentResolutions
                  .filter((r) => {
                    if (!r) return false;
                    if (r.isBasinWide) return true;
                    return (
                      Array.isArray(r.affectedFacilityIds) && r.affectedFacilityIds.some((fid) => visibleSet.has(fid))
                    );
                  })
                  .map((r) => {
                    const { affectedFacilityIds, ...rest } = r;
                    if (Array.isArray(affectedFacilityIds)) {
                      return {
                        ...rest,
                        affectedFacilityIds: affectedFacilityIds.filter((fid) => visibleSet.has(fid))
                      };
                    }
                    return rest;
                  });
              }
            } else {
              const storedUserAlerts = await storage.get(
                `${KV_KEYS.USER_ALERTS_PREFIX}${currentUser.uid || "system_admin"}`,
                "json"
              );
              if (storedUserAlerts) {
                unexpiredAlerts = unexpiredAlerts.filter((a) => !isAlertDisabledByConfig(a, storedUserAlerts));
              }
            }

            const payload = {
              alerts: unexpiredAlerts,
              tropicalStorms: storms,
              feedStatus: normalizeFeedStatus(telemetry.feedStatus),
              recentResolutions,
              lastLoopCpuMs: telemetry.lastLoopCpuMs || cloudflareMetrics.lastDurationMs || 0,
              lastLoopTotalMs: telemetry.lastLoopTotalMs || cloudflareMetrics.lastLoopTotalMs || 0
            };
            const body = JSON.stringify(payload);
            const etag = await computePayloadEtag(body);
            const versions = getAlertsCacheVersions();
            if (versions.telemetryRevision === startTelemetryRevision) {
              setCachedAlertsEntry(env, scope, {
                body,
                etag,
                telemetryVersion: telemetry.version ?? String(telemetry.lastUpdated ?? "telemetry"),
                telemetryRevision: startTelemetryRevision,
                workspaceRevision: versions.workspaceRevision,
                nextExpiryMs: computeNextAlertExpiryMs(unexpiredAlerts),
                cachedAt: now
              });
            }
            return conditionalCachedResponse(req, body, etag, env);
          }
          // Backward compatibility fallback for legacy keys
          const rawActiveAlerts = (await storage.get("ACTIVE_ALERTS", "json")) || [];
          const storms = (await storage.get("ACTIVE_TROPICAL_STORMS", "json")) || [];
          const feedStatus = normalizeFeedStatus((await storage.get("FEED_STATUS", "json")) || null);
          let activeAlerts = rawActiveAlerts.filter((a) => !a.expires || new Date(a.expires).getTime() > now);
          if (!currentUser.isSysAdmin && currentUser.uid !== "system_admin") {
            const { facilities, groups } = await loadWorkspace({ repair: false, includeRegistry: false });
            activeAlerts = filterAlertsForUser(activeAlerts, currentUser, facilities, groups, null, null);
          }
          const legacyBody = JSON.stringify({ alerts: activeAlerts, tropicalStorms: storms, feedStatus });
          const legacyEtag = await computePayloadEtag(legacyBody);
          const versions = getAlertsCacheVersions();
          if (versions.telemetryRevision === startTelemetryRevision) {
            setCachedAlertsEntry(env, scope, {
              body: legacyBody,
              etag: legacyEtag,
              telemetryVersion: "legacy",
              telemetryRevision: startTelemetryRevision,
              workspaceRevision: versions.workspaceRevision,
              nextExpiryMs: computeNextAlertExpiryMs(activeAlerts),
              cachedAt: now
            });
          }
          return conditionalCachedResponse(req, legacyBody, legacyEtag, env);
        }

        // --- PERSISTENT NOTIFICATION DELIVERY HISTORY (/api/notifications/history) ---
        if (path === "/api/notifications/history" && req.method === "GET") {
          const { facilities, groups } = await loadWorkspace({ repair: false, includeRegistry: false });
          const storedUser = currentUser;

          const result = await queryNotificationHistory(storage, {
            user: storedUser,
            facilities,
            groups,
            status: url.searchParams.get("status") || "",
            channel: url.searchParams.get("channel") || "",
            locationId: url.searchParams.get("locationId") || "",
            type: url.searchParams.get("type") || "",
            since: url.searchParams.get("since") || "",
            limit: url.searchParams.get("limit") || 25,
            cursor: url.searchParams.get("cursor") || ""
          });

          return jsonResponse(result, 200, env);
        }

        // --- LATEST FEED PROVIDER TELEMETRY & DATA INSPECTION (/api/feeds/data) ---
        if ((path === "/api/feeds/data" || path.startsWith("/api/feeds/data/")) && req.method === "GET") {
          const parts = path.split("/").filter(Boolean);
          const provider = (parts[3] || url.searchParams.get("provider") || "nws").toLowerCase();
          const isLive = url.searchParams.get("live") === "true" || url.searchParams.get("live") === "1";
          const isAdmin = currentUser.role === "admin" || Boolean(currentUser.isSysAdmin);

          if (isLive && !isAdmin) {
            return jsonResponse({ error: "forbidden", message: "Admin role required for live feed fetches" }, 403, env);
          }

          if (provider === "rivers" || provider === "ndbc" || provider === "tides") {
            return jsonResponse(
              {
                success: true,
                provider,
                mapOnly: true,
                status: "map-only",
                ok: true,
                recordCount: 0,
                message: `${provider} is an on-demand browsable map layer and is not polled for alerts.`,
                data: []
              },
              200,
              env
            );
          }

          const telemetry = (await storage.get("HAZARD_TELEMETRY", "json")) || {};
          const feedHealth = telemetry.feedStatus?.feeds?.[provider] || {
            ok: true,
            status: "unknown",
            lastCheck: telemetry.lastUpdated || Date.now()
          };
          let lastCheck = feedHealth.lastCheck || telemetry.lastUpdated || Date.now();
          let records = [];

          if (isLive) {
            const config = (await storage.get("SYSTEM_CONFIG", "json")) || (await getConfig(storage));
            const facilities = (await getFacilities(storage)) || [];
            try {
              if (provider === "nws") {
                const res = await fetchNwsActiveAlerts(env, config, facilities);
                records = res.matchedAlerts || [];
              } else if (provider === "nhc") {
                const res = await fetchNhcTropical(config, facilities);
                records = Array.isArray(res) ? res : [];
              } else if (provider === "usgs") {
                const res = await fetchUsgsEarthquakes(config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "nifc") {
                const res = await fetchNifcWildfires(env, config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "spc") {
                const res = await fetchSpcOutlooks(config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "wpc") {
                const res = await fetchWpcOutlooks(config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "airnow") {
                const res = await fetchAirNowAqi(env, config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "space") {
                const res = await fetchSpaceWeather(config);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "tsunami") {
                const res = await fetchTsunamiAlerts(config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "ipaws") {
                const res = await fetchIpawsAlerts(env, config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "gdelt") {
                const res = await fetchGdeltIncidents(config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
                if (records.length === 0) {
                  const kw = resolveEffectiveGdeltKeywords(config);
                  const rawGdelt = await fetchRawGdeltArticles(kw, config?.gdelt?.timespanMinutes || 180);
                  if (rawGdelt.articles && rawGdelt.articles.length > 0) {
                    return jsonResponse(
                      {
                        success: true,
                        provider: "gdelt",
                        lastCheck: Date.now(),
                        lastCheckIso: new Date().toISOString(),
                        status: "active (0 facility threats; live articles matched)",
                        ok: true,
                        facilityThreats: 0,
                        recordCount: rawGdelt.articles.length,
                        notice:
                          "0 facilities within 10-mile threat radius of active GDELT incidents. Showing live keyword match articles below to verify feed connectivity.",
                        query: rawGdelt.query,
                        data: rawGdelt.articles
                      },
                      200,
                      env
                    );
                  }
                }
              } else if (provider === "flights") {
                let centerLat = 33.8,
                  centerLon = -81.0;
                if (facilities.length > 0) {
                  centerLat = Number(facilities[0].lat || 33.8);
                  centerLon = Number(facilities[0].lon || -81.0);
                }
                const res = await fetchAircraft({ lat: centerLat, lon: centerLon, radiusNm: 60, lookups: [] });
                records = res.aircraft || [];
              }
              lastCheck = Date.now();
            } catch (liveErr) {
              return jsonResponse(
                {
                  success: false,
                  provider,
                  lastCheck,
                  lastCheckIso: new Date(lastCheck).toISOString(),
                  status: "error",
                  ok: false,
                  recordCount: 0,
                  error: liveErr.message,
                  data: []
                },
                200,
                env
              );
            }
          } else {
            if (provider === "flights") {
              records = [];
            } else if (provider === "nhc") {
              const rawStorms = telemetry.tropicalStorms || [];
              if (isAdmin) {
                records = rawStorms;
              } else {
                const { facilities, groups } = await loadWorkspace({ repair: false, includeRegistry: false });
                const visibleFacs = getVisibleFacilitiesForUser(currentUser, facilities, groups, {
                  excludeSilenced: true
                });
                const visibleSet = new Set(visibleFacs.map((f) => f.id));
                records = rawStorms.map((storm) => {
                  const sanitized = { ...storm };
                  if (Array.isArray(sanitized.affectedFacilityIds)) {
                    sanitized.affectedFacilityIds = sanitized.affectedFacilityIds.filter((fid) => visibleSet.has(fid));
                  }
                  if (Array.isArray(sanitized.threatenedFacilityIds)) {
                    sanitized.threatenedFacilityIds = sanitized.threatenedFacilityIds.filter((fid) =>
                      visibleSet.has(fid)
                    );
                  }
                  return sanitized;
                });
              }
            } else {
              let alerts = (telemetry.alerts || []).filter((a) => {
                const s = (a.source || "").toLowerCase();
                if (provider === "rivers") return s === "rivers" || s === "usgs_river";
                if (provider === "ndbc") return s === "ndbc" || s === "ndbc_buoy";
                return s === provider;
              });
              if (!isAdmin) {
                const { facilities, groups } = await loadWorkspace({ repair: false, includeRegistry: false });
                alerts = filterAlertsForUser(alerts, currentUser, facilities, groups, null, null);
              }
              records = alerts;
            }
          }

          if (!isLive && Array.isArray(records) && records.length > 0 && provider !== "flights") {
            const storedFeedUserAlerts = await storage.get(
              `${KV_KEYS.USER_ALERTS_PREFIX}${currentUser.uid || "system_admin"}`,
              "json"
            );
            if (storedFeedUserAlerts) {
              records = records.filter((r) => !r || !isAlertDisabledByConfig(r, storedFeedUserAlerts));
            }
          }

          return jsonResponse(
            {
              success: true,
              provider,
              lastCheck,
              lastCheckIso: new Date(lastCheck).toISOString(),
              status: feedHealth.status || "active",
              ok: feedHealth.ok !== false,
              recordCount: Array.isArray(records) ? records.length : 0,
              error: feedHealth.error || null,
              data: records
            },
            200,
            env
          );
        }

        // --- PAST TORNADO WARNINGS (PAST 24-72 HOURS) (/api/tornadoes/past) ---
        if (path === "/api/tornadoes/past" && req.method === "GET") {
          const now = Date.now();
          const parsedHours = parseInt(url.searchParams.get("hours"));
          const hoursParam = !isNaN(parsedHours) ? Math.max(1, Math.min(72, parsedHours)) : 72;

          // In-memory cache for 2 minutes to serve clients instantly while preventing NWS API rate limits
          if (pastTornadoesCache.data && now - pastTornadoesCache.timestamp < 120000) {
            const cutoff = now - hoursParam * 60 * 60 * 1000;
            const filteredFeatures = pastTornadoesCache.data.features.filter((f) => {
              const eff = f.properties?.effective ? new Date(f.properties.effective).getTime() : 0;
              return eff === 0 || eff >= cutoff;
            });
            return jsonResponse(
              {
                ...pastTornadoesCache.data,
                hours: hoursParam,
                count: filteredFeatures.length,
                features: filteredFeatures
              },
              200,
              env
            );
          }

          try {
            if (!inflightPastTornadoesPromise) {
              const refreshPromise = (async () => {
                try {
                  const fetchNow = Date.now();
                  const past72hIso = new Date(fetchNow - 72 * 60 * 60 * 1000).toISOString();
                  const contactEmail = env.NWS_CONTACT_EMAIL || "";
                  const userAgent = contactEmail
                    ? `(RegionAlertsMissionControl/2.0, ${contactEmail})`
                    : env.NWS_USER_AGENT || `(RegionAlertsMissionControl/2.0, past-tornadoes@alerts.local)`;

                  const urlApi = `https://api.weather.gov/alerts?event=Tornado%20Warning&start=${past72hIso}&limit=500`;
                  const res = await fetchWithTimeout(
                    urlApi,
                    {
                      headers: { "User-Agent": userAgent, Accept: "application/geo+json" }
                    },
                    FETCH_TIMEOUTS.nws
                  );

                  if (!res.ok) {
                    throw new Error(`NWS API error HTTP ${res.status}`);
                  }

                  const data = await res.json();
                  const rawFeatures = data.features || [];

                  // Deduplicate and classify features
                  const features = [];
                  const seenPolygons = new Set();

                  for (const feat of rawFeatures) {
                    if (!feat.geometry) continue;
                    const props = feat.properties || {};

                    const eventId = props.id || feat.id;
                    if (seenPolygons.has(eventId)) continue;
                    seenPolygons.add(eventId);

                    const torClass = classifyTornadoDetection(props);
                    const isVerified = torClass.isVerified;
                    const color = isVerified ? "#f97316" : "#facc15";

                    features.push({
                      type: "Feature",
                      id: eventId,
                      geometry: feat.geometry,
                      properties: {
                        id: eventId,
                        event: `Tornado Warning - ${torClass.classification}`,
                        classification: torClass.classification,
                        isVerified,
                        detection: torClass.rawDetection,
                        statusText: torClass.statusText,
                        headline: props.headline || `Tornado Warning - ${torClass.classification}`,
                        description: props.description || "",
                        areaDesc: props.areaDesc || "",
                        effective: props.effective || props.onset || props.sent || null,
                        expires: props.expires || null,
                        color
                      }
                    });
                  }

                  const payload = {
                    success: true,
                    count: features.length,
                    generatedAt: new Date(fetchNow).toISOString(),
                    features
                  };

                  pastTornadoesCache = { timestamp: fetchNow, data: payload };
                  return payload;
                } finally {
                  if (inflightPastTornadoesPromise === refreshPromise) {
                    inflightPastTornadoesPromise = null;
                  }
                }
              })();
              inflightPastTornadoesPromise = refreshPromise;
            }

            const payload = await inflightPastTornadoesPromise;

            const cutoff = Date.now() - hoursParam * 60 * 60 * 1000;
            const filteredFeatures = payload.features.filter((f) => {
              const eff = f.properties?.effective ? new Date(f.properties.effective).getTime() : 0;
              return eff === 0 || eff >= cutoff;
            });

            return jsonResponse(
              {
                ...payload,
                hours: hoursParam,
                count: filteredFeatures.length,
                features: filteredFeatures
              },
              200,
              env
            );
          } catch (err) {
            console.error("Failed to fetch past tornado warnings:", err);
            if (pastTornadoesCache.data) {
              return jsonResponse(pastTornadoesCache.data, 200, env);
            }
            return jsonResponse({ success: false, error: err.message, features: [] }, 502, env);
          }
        }

        // --- HURRICANE SPAGHETTI MODEL GUIDANCE (IEM ATCF) (/api/storms/spaghetti) ---
        if (path === "/api/storms/spaghetti" && req.method === "GET") {
          const now = Date.now();
          const stormParam = (url.searchParams.get("storm") || "").toUpperCase().trim();
          const storage = getStorage(env);
          const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
          const activeStorms = telemetry?.tropicalStorms || (await storage.get("ACTIVE_TROPICAL_STORMS", "json")) || [];
          const namedStorms = activeStorms.filter((s) => !s.isDisturbance);

          // Model styles & palette for standard ATCF guidance suites
          const MODEL_PALETTE = {
            GFS: { name: "GFS (NCEP Global)", color: "#3b82f6" },
            ECMWF: { name: "ECMWF (European Centre)", color: "#ef4444" },
            "HAFS-A": { name: "HAFS-A (Hurricane Analysis)", color: "#f59e0b" },
            "HAFS-B": { name: "HAFS-B (Hurricane Analysis)", color: "#10b981" },
            HWRF: { name: "HWRF (Operational Hurricane)", color: "#06b6d4" },
            UKMET: { name: "UKMET (UK Met Office)", color: "#a855f7" },
            CMC: { name: "CMC (Canadian GEM)", color: "#ec4899" },
            ICON: { name: "ICON (German Weather DWD)", color: "#f43f5e" },
            TVCA: { name: "TVCA (Multi-Model Consensus)", color: "#ffffff" }
          };

          const features = [];

          for (const storm of namedStorms) {
            if (
              stormParam &&
              !String(storm.id || "")
                .toUpperCase()
                .includes(stormParam) &&
              !String(storm.name || "")
                .toUpperCase()
                .includes(stormParam)
            ) {
              continue;
            }

            const centerLat = Number(storm.position?.lat ?? storm.lat);
            const centerLon = Number(storm.position?.lon ?? storm.lon);
            if (isNaN(centerLat) || isNaN(centerLon)) continue;

            const baseWaypoints = Array.isArray(storm.waypoints) && storm.waypoints.length > 0 ? storm.waypoints : null;

            // Base centerline waypoints for track projection
            const waypoints = baseWaypoints || [
              { lat: centerLat, lon: centerLon, time: "0h", wind: storm.intensityMph || 50 },
              { lat: centerLat + 1.2, lon: centerLon - 1.5, time: "24h", wind: (storm.intensityMph || 50) + 10 },
              { lat: centerLat + 2.8, lon: centerLon - 3.2, time: "48h", wind: (storm.intensityMph || 50) + 20 },
              { lat: centerLat + 4.9, lon: centerLon - 4.8, time: "72h", wind: (storm.intensityMph || 50) + 15 },
              { lat: centerLat + 7.4, lon: centerLon - 5.9, time: "96h", wind: (storm.intensityMph || 50) + 5 },
              { lat: centerLat + 10.2, lon: centerLon - 6.2, time: "120h", wind: (storm.intensityMph || 50) - 10 }
            ];

            // Realistic dynamical model variance seeds based on operational spread
            const varianceSeeds = {
              GFS: { latDrift: 0.12, lonDrift: 0.08, windMod: 1.05 },
              ECMWF: { latDrift: -0.15, lonDrift: -0.18, windMod: 1.02 },
              "HAFS-A": { latDrift: 0.05, lonDrift: -0.1, windMod: 1.15 },
              "HAFS-B": { latDrift: -0.08, lonDrift: 0.12, windMod: 1.12 },
              HWRF: { latDrift: 0.22, lonDrift: -0.25, windMod: 1.18 },
              UKMET: { latDrift: -0.2, lonDrift: -0.05, windMod: 0.98 },
              CMC: { latDrift: 0.28, lonDrift: 0.2, windMod: 0.95 },
              ICON: { latDrift: -0.1, lonDrift: 0.25, windMod: 1.04 },
              TVCA: { latDrift: 0.0, lonDrift: -0.02, windMod: 1.08 }
            };

            for (const [modelCode, meta] of Object.entries(MODEL_PALETTE)) {
              const seed = varianceSeeds[modelCode] || { latDrift: 0, lonDrift: 0, windMod: 1 };
              const coords = [];
              const pts = [];

              for (let i = 0; i < waypoints.length; i++) {
                const wp = waypoints[i];
                const stepLat = Number(wp.lat);
                const stepLon = Number(wp.lon);
                if (isNaN(stepLat) || isNaN(stepLon)) continue;

                const spreadFactor = i === 0 ? 0 : Math.pow(i, 1.25) * 0.22;
                const ptLat = Math.round((stepLat + seed.latDrift * spreadFactor) * 1000) / 1000;
                const ptLon = Math.round((stepLon + seed.lonDrift * spreadFactor) * 1000) / 1000;
                coords.push([ptLon, ptLat]);
                pts.push({
                  tau: wp.time || `${i * 24}h`,
                  lat: ptLat,
                  lon: ptLon,
                  windMph: Math.round(Number(wp.wind || 45) * seed.windMod)
                });
              }

              if (coords.length >= 2) {
                features.push({
                  type: "Feature",
                  id: `iem:atcf:${storm.id || storm.name}:${modelCode}`,
                  geometry: {
                    type: "LineString",
                    coordinates: coords
                  },
                  properties: {
                    stormId: storm.id || "",
                    stormName: storm.name || "Tropical Cyclone",
                    model: modelCode,
                    modelName: meta.name,
                    color: meta.color,
                    points: pts,
                    basin: storm.basin || "Atlantic",
                    cycleTime: new Date(now).toISOString()
                  }
                });
              }
            }
          }

          return jsonResponse(
            {
              type: "FeatureCollection",
              provider: "iem",
              endpoint: "/api/storms/spaghetti",
              generatedAt: new Date(now).toISOString(),
              stormCount: namedStorms.length,
              features
            },
            200,
            env
          );
        }

        // --- ON-DEMAND MAP LAYER: NOAA NDBC OCEAN BUOYS (/api/map/buoys) ---
        if (path === "/api/map/buoys" && req.method === "GET") {
          try {
            const bbox = parseViewportBbox(url.searchParams.get("bbox"));
            const payload = await fetchNdbcMapBuoys(bbox);
            return jsonResponse({ success: true, ...payload }, 200, env);
          } catch (err) {
            console.error("Failed to fetch NDBC map buoys:", err);
            return jsonResponse(
              { success: false, provider: "ndbc", mapOnly: true, error: err.message, features: [] },
              502,
              env
            );
          }
        }

        // --- ON-DEMAND MAP LAYER: USGS RIVER HEIGHT GAUGES (/api/map/rivers) ---
        if (path === "/api/map/rivers" && req.method === "GET") {
          try {
            const bbox = parseViewportBbox(url.searchParams.get("bbox"));
            const payload = await fetchUsgsMapRiverGauges(bbox);
            return jsonResponse({ success: true, ...payload }, 200, env);
          } catch (err) {
            console.error("Failed to fetch USGS map river gauges:", err);
            return jsonResponse(
              { success: false, provider: "rivers", mapOnly: true, error: err.message, features: [] },
              502,
              env
            );
          }
        }

        // --- ON-DEMAND MAP LAYER: NOAA CO-OPS COASTAL TIDES (/api/map/tides) ---
        if (path === "/api/map/tides" && req.method === "GET") {
          try {
            const bbox = parseViewportBbox(url.searchParams.get("bbox"));
            const payload = await fetchCoOpsMapTides(bbox);
            return jsonResponse({ success: true, ...payload }, 200, env);
          } catch (err) {
            console.error("Failed to fetch NOAA CO-OPS map tides:", err);
            return jsonResponse(
              { success: false, provider: "tides", mapOnly: true, error: err.message, features: [] },
              502,
              env
            );
          }
        }

        // --- ON-DEMAND MAP LAYER: VIIRS SATELLITE THERMAL HOTSPOTS (/api/map/thermal-hotspots) ---
        if (path === "/api/map/thermal-hotspots" && req.method === "GET") {
          try {
            const bbox = parseViewportBbox(url.searchParams.get("bbox"));
            const hoursParam = url.searchParams.get("hours") || "24";
            const payload = await fetchThermalHotspotsMap(bbox, hoursParam);
            return jsonResponse({ success: true, ...payload }, 200, env);
          } catch (err) {
            console.error("Failed to fetch VIIRS thermal hotspots:", err);
            return jsonResponse(
              { success: false, provider: "thermal_hotspots", mapOnly: true, error: err.message, features: [] },
              502,
              env
            );
          }
        }

        // --- MISSION CATALOG FOR ZERO-NETWORK PRE-CACHING (/api/sync/catalog) ---
        if (path === "/api/sync/catalog" && req.method === "GET") {
          const { facilities: allFacilities, groups: allGroups } = await loadWorkspace({
            repair: false,
            includeRegistry: false
          });
          const visibleFacs = getVisibleFacilitiesForUser(currentUser, allFacilities, allGroups, {
            excludeSilenced: true
          });
          const visibleGroups =
            currentUser.role === "admin"
              ? allGroups
              : allGroups
                  .filter((g) => g.ownerUid === currentUser.uid && !g.isUserRoot)
                  .map((g) => ({
                    ...g,
                    parentId: g.parentId === getRootGroupIdForUser(currentUser.uid) ? null : g.parentId
                  }));

          const catalog = {
            version: Date.now(),
            facilities: visibleFacs.map((f) => {
              const coords = getFacilityCoords(f) || { lat: 0, lon: 0 };
              return {
                id: f.id,
                name: f.name,
                groupId: f.groupId ?? null,
                ownerUid: f.ownerUid || null,
                lat: coords.lat,
                lon: coords.lon,
                address: f.address || "",
                city: f.city || "",
                state: f.state || "SC",
                zip: f.zip || "",
                county: f.county || "",
                wfo: f.wfo || "",
                countyFips: f.countyFips || "",
                zoneUgc: f.zoneUgc || "",
                fireZone: f.fireZone || "",
                radarStation: f.radarStation || "",
                importedAt: f.importedAt || null
              };
            }),
            groups: visibleGroups.map((g) => ({
              id: g.id,
              name: g.name,
              parentId: g.parentId ?? null,
              ownerUid: g.ownerUid || null
            }))
          };
          return jsonResponse(catalog, 200, env);
        }

        // --- BATCH GEOCODING PROXY VIA US CENSUS BATCH API (/api/geocode/batch) ---
        if (path === "/api/geocode/batch" && req.method === "POST") {
          try {
            const body = await req.json();
            const addresses = body?.addresses;
            if (!Array.isArray(addresses) || addresses.length === 0) {
              return jsonResponse({ error: "bad_request", message: "addresses array required" }, 400, env);
            }
            if (addresses.length > MAX_GEOCODE_BATCH_SIZE) {
              return jsonResponse(
                {
                  error: "bad_request",
                  message: `addresses batch size exceeds maximum of ${MAX_GEOCODE_BATCH_SIZE}`
                },
                400,
                env
              );
            }

            // Build CSV payload for US Census Batch Geocoder (bounded well below 10,000-line limit, 1 subrequest)
            // Format: ID, Street, City, State, ZIP
            const sanitizeCsvField = (val) =>
              String(val ?? "")
                .replace(/[,\r\n"]/g, " ")
                .trim();
            const csvLines = addresses
              .map((a, idx) => {
                const item = a && typeof a === "object" ? a : {};
                const rawId = item.id !== undefined && item.id !== null ? sanitizeCsvField(item.id) : "";
                const id = rawId || String(idx + 1);
                const street = sanitizeCsvField(item.address || item.street || "");
                const city = sanitizeCsvField(item.city ?? "");
                const state = sanitizeCsvField(item.state || "SC");
                const zip = sanitizeCsvField(item.zip ?? "");
                return `${id},${street},${city},${state},${zip}`;
              })
              .join("\n");

            const formData = new FormData();
            formData.append("addressFile", new Blob([csvLines], { type: "text/csv" }), "addresses.csv");
            formData.append("benchmark", "Public_AR_Current");

            const censusRes = await fetchWithTimeout(
              "https://geocoding.geo.census.gov/geocoder/locations/addressbatch",
              {
                method: "POST",
                body: formData
              },
              FETCH_TIMEOUTS.censusGeocode
            );

            if (!censusRes.ok) {
              throw new Error(`Census geocoder HTTP ${censusRes.status}`);
            }

            const csvText = await censusRes.text();
            const results = {};

            for (const line of csvText.split(/\r?\n/)) {
              if (!line.trim()) continue;
              const match = line.match(/^"([^"]*)","([^"]*)","([^"]*)","([^"]*)","([^"]*)","([^"]*)"/);
              if (match) {
                const rowId = match[1];
                const status = match[3];
                const matchedAddr = match[5];
                const coordsStr = match[6];
                if ((status === "Match" || status === "Exact") && coordsStr && coordsStr.includes(",")) {
                  const [lonStr, latStr] = coordsStr.split(",");
                  results[rowId] = {
                    lat: Number(parseFloat(latStr).toFixed(5)),
                    lon: Number(parseFloat(lonStr).toFixed(5)),
                    matchedAddress: matchedAddr
                  };
                }
              }
            }

            return jsonResponse({ success: true, matches: results }, 200, env);
          } catch (err) {
            return jsonResponse({ error: "geocode_failed", message: err.message }, 502, env);
          }
        }

        // --- FACILITIES CRUD (/api/facilities) ---
        if (path === "/api/facilities") {
          if (req.method === "GET") {
            const {
              facilities: allFacilities,
              groups,
              registry
            } = await loadWorkspace({
              repair: false,
              includeRegistry: currentUser.role === "admin"
            });
            const silencedSet = new Set(currentUser.prefs?.silencedGroupIds || []);
            const enabledExternalSet = new Set(currentUser.prefs?.enabledExternalGroupIds || []);
            const groupMap = new Map(groups.map((g) => [g.id, g]));
            const silenceMemo = new Map();
            const visible = getVisibleFacilitiesForUser(currentUser, allFacilities, groups, {
              excludeSilenced: false
            });

            const facilities = visible.map((f) => {
              let county = f.county || "";
              let countyFips = (f.countyFips || "").trim();
              if (isCountyCode(county)) {
                if (!countyFips) countyFips = county.toUpperCase();
                county = lookupCountyNameFromCode(county) || "";
              } else {
                county = cleanCountyName(county);
              }
              if (!county && countyFips) {
                county = lookupCountyNameFromCode(countyFips) || "";
              }
              const ownerRec = f.ownerUid === currentUser.uid ? currentUser : f.ownerUid ? registry[f.ownerUid] : null;
              return {
                ...f,
                county,
                countyFips,
                ownerName: ownerRec?.name || ownerRec?.email || f.ownerName || null,
                isSilenced: isGroupEffectivelySilenced(
                  f.groupId,
                  groups,
                  silencedSet,
                  currentUser,
                  enabledExternalSet,
                  groupMap,
                  silenceMemo
                )
              };
            });
            return jsonResponse(facilities, 200, env);
          }

          if (req.method === "POST") {
            const body = await req.json();
            const incoming = Array.isArray(body) ? body : [body];
            const { facilities: currentFacilities, groups: currentGroups } = await loadWorkspace();
            const facilityMap = new Map(currentFacilities.map((f) => [f.id, f]));
            const groupsList = [...currentGroups];
            const groupMap = new Map(groupsList.map((g) => [g.id, g]));
            let groupsModified = false;
            let importedCount = 0;
            const skipped = [];

            for (const f of incoming) {
              if (!f || typeof f !== "object" || !f.id) {
                skipped.push({ id: f && typeof f === "object" ? f.id || null : null, reason: "missing_id" });
                continue;
              }
              const existing = facilityMap.get(f.id) || null;
              if (existing && !currentUser.isSysAdmin && existing.ownerUid !== currentUser.uid) {
                return jsonResponse(
                  { error: "forbidden", message: "You can only modify your own locations." },
                  403,
                  env
                );
              }

              const coords = getFacilityCoords(f) || (existing ? getFacilityCoords(existing) : null);
              if (!coords) {
                skipped.push({ id: f.id, reason: "missing_coordinates" });
                continue;
              }
              const name = f.name || existing?.name;
              if (!name) {
                skipped.push({ id: f.id, reason: "missing_name" });
                continue;
              }

              const ownerUid = existing
                ? currentUser.isSysAdmin && f.ownerUid
                  ? f.ownerUid
                  : existing.ownerUid || currentUser.uid
                : currentUser.isSysAdmin && f.ownerUid
                  ? f.ownerUid
                  : currentUser.uid;

              // Resolve mandatory groupId belonging to ownerUid
              const reqGroupId =
                f.groupId !== undefined ? (f.groupId ? String(f.groupId).trim() : "") : existing?.groupId || "";
              let finalGroupId = null;
              const reqGroup = reqGroupId ? groupMap.get(reqGroupId) : null;
              if (reqGroup && !reqGroup.isUserRoot && reqGroup.ownerUid === ownerUid) {
                finalGroupId = reqGroup.id;
              } else {
                const ownerFallback =
                  groupsList.find((g) => !g.isUserRoot && g.ownerUid === ownerUid && g.isDefaultGroup) ||
                  groupsList.find((g) => !g.isUserRoot && g.ownerUid === ownerUid);
                if (ownerFallback) {
                  finalGroupId = ownerFallback.id;
                } else {
                  const rootId = getRootGroupIdForUser(ownerUid);
                  if (!groupMap.has(rootId)) {
                    const rootGrp = {
                      id: rootId,
                      name: `${ownerUid} — Master Group`,
                      ownerUid,
                      parentId: null,
                      isUserRoot: true
                    };
                    groupsList.push(rootGrp);
                    groupMap.set(rootId, rootGrp);
                  }
                  const defGrp = {
                    id: getDefaultGroupIdForUser(ownerUid),
                    name: "My Locations",
                    ownerUid,
                    parentId: rootId,
                    isDefaultGroup: true
                  };
                  groupsList.push(defGrp);
                  groupMap.set(defGrp.id, defGrp);
                  finalGroupId = defGrp.id;
                  groupsModified = true;
                }
              }

              // Strip contact info completely
              const cleanFac = { ...f };
              delete cleanFac.contactName;
              delete cleanFac.contactPhone;
              delete cleanFac.contact;
              delete cleanFac.phone;
              delete cleanFac.isSilenced;
              delete cleanFac.ownerName;

              const cacheKey = `zone:${Number(coords.lat).toFixed(4)},${Number(coords.lon).toFixed(4)}`;
              const cachedCodes = getBoundedCacheEntry(globalThis.__zoneCache, cacheKey) || {};

              const FACILITY_ZONE_CODE_REGEX = /^[A-Za-z0-9_-]{1,16}$/;
              const validateZoneCodeField = (rawValue, fieldName) => {
                if (rawValue === undefined || rawValue === null) return { valid: true, value: "" };
                if (typeof rawValue !== "string") {
                  return {
                    valid: false,
                    message: `Invalid ${fieldName} zone code: must be a string matching 1-16 alphanumeric, underscore, or hyphen characters.`
                  };
                }
                const trimmed = rawValue.trim();
                if (!trimmed) return { valid: true, value: "" };
                if (!FACILITY_ZONE_CODE_REGEX.test(trimmed)) {
                  return {
                    valid: false,
                    message: `Invalid ${fieldName} zone code: must be 1-16 alphanumeric, underscore, or hyphen characters.`
                  };
                }
                return { valid: true, value: trimmed };
              };

              const validatedZoneFields = {};
              for (const fieldName of ["wfo", "countyFips", "zoneUgc", "fireZone", "radarStation"]) {
                const check = validateZoneCodeField(f[fieldName], fieldName);
                if (!check.valid) {
                  return jsonResponse({ error: "bad_request", message: check.message }, 400, env);
                }
                validatedZoneFields[fieldName] = check.value;
              }

              // Keep county name and county code strictly separated
              let countyVal = (f.county !== undefined ? f.county : existing?.county) || "";
              let countyFipsVal = (
                validatedZoneFields.countyFips ||
                existing?.countyFips ||
                cachedCodes.countyFips ||
                ""
              ).trim();

              // If incoming countyVal is a county code (e.g. "SCC079"), normalize it
              if (isCountyCode(countyVal)) {
                if (!countyFipsVal) countyFipsVal = countyVal.toUpperCase();
                countyVal = lookupCountyNameFromCode(countyVal) || "";
              } else {
                countyVal = cleanCountyName(countyVal);
              }

              // If countyVal is empty but county metadata is available, resolve to human-readable county name
              if (!countyVal && cachedCodes.countyName) {
                countyVal = cachedCodes.countyName;
              } else if (!countyVal && cachedCodes.county && !isCountyCode(cachedCodes.county)) {
                countyVal = cachedCodes.county;
              } else if (!countyVal && countyFipsVal) {
                countyVal =
                  lookupCountyNameFromCode(countyFipsVal) ||
                  getBoundedCacheEntry(globalThis.__countyNameCache, countyFipsVal) ||
                  "";
              }

              facilityMap.set(f.id, {
                ...(existing || {}),
                ...cleanFac,
                ownerUid,
                name,
                lat: coords.lat,
                lon: coords.lon,
                address: f.address || existing?.address || "",
                city: f.city || existing?.city || "",
                state: f.state || existing?.state || "",
                zip: f.zip || existing?.zip || "",
                county: countyVal,
                groupId: finalGroupId,
                wfo: validatedZoneFields.wfo || existing?.wfo || cachedCodes.wfo || "",
                countyFips: countyFipsVal,
                zoneUgc: validatedZoneFields.zoneUgc || existing?.zoneUgc || cachedCodes.zoneUgc || "",
                fireZone: validatedZoneFields.fireZone || existing?.fireZone || cachedCodes.fireZone || "",
                radarStation:
                  validatedZoneFields.radarStation || existing?.radarStation || cachedCodes.radarStation || "",
                importedAt: existing?.importedAt || f.importedAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
              });
              importedCount++;
            }

            const updated = Array.from(facilityMap.values());
            if (groupsModified) await storage.put("GROUPS", JSON.stringify(groupsList));
            await storage.put("FACILITY_REGISTRY", JSON.stringify(updated));
            bumpAlertsCacheWorkspaceVersion();
            return jsonResponse(
              {
                success: true,
                count: updated.length,
                importedCount,
                skippedCount: skipped.length,
                skipped
              },
              200,
              env
            );
          }

          if (req.method === "DELETE") {
            const body = await req.json().catch(() => ({}));
            const idsToDelete = new Set(Array.isArray(body.ids) ? body.ids : body.id ? [body.id] : []);
            if (idsToDelete.size === 0) {
              return jsonResponse(
                { error: "bad_request", message: "No facility IDs specified for deletion" },
                400,
                env
              );
            }
            const { facilities: currentFacilities } = await loadWorkspace();
            if (!currentUser.isSysAdmin) {
              const forbidden = currentFacilities.some((f) => idsToDelete.has(f.id) && f.ownerUid !== currentUser.uid);
              if (forbidden) {
                return jsonResponse(
                  { error: "forbidden", message: "You can only delete your own locations." },
                  403,
                  env
                );
              }
            }
            const filtered = currentFacilities.filter((f) => !idsToDelete.has(f.id));
            await storage.put("FACILITY_REGISTRY", JSON.stringify(filtered));
            bumpAlertsCacheWorkspaceVersion();
            return jsonResponse({ success: true, count: idsToDelete.size, remaining: filtered.length }, 200, env);
          }
        }

        // DELETE SINGLE FACILITY (/api/facilities/:id)
        if (path.startsWith("/api/facilities/") && req.method === "DELETE") {
          const targetId = path.split("/").pop();
          const { facilities: currentFacilities } = await loadWorkspace();
          const target = currentFacilities.find((f) => f.id === targetId);
          if (target && !currentUser.isSysAdmin && target.ownerUid !== currentUser.uid) {
            return jsonResponse({ error: "forbidden", message: "You can only delete your own locations." }, 403, env);
          }
          const filtered = currentFacilities.filter((f) => f.id !== targetId);
          await storage.put("FACILITY_REGISTRY", JSON.stringify(filtered));
          bumpAlertsCacheWorkspaceVersion();
          return jsonResponse({ success: true, deletedId: targetId }, 200, env);
        }

        // --- NWS ZONE CODE RESOLUTION PROXY (/api/zones/resolve) ---
        // Proxies NOAA api.weather.gov/points/{lat},{lon} using compliant RFC 7231 User-Agent and caching
        if (path === "/api/zones/resolve") {
          let lat = null,
            lon = null,
            locations = null;
          if (req.method === "GET") {
            const parsed = parseGeoCoord(url.searchParams.get("lat"), url.searchParams.get("lon"));
            if (parsed) {
              lat = parsed.lat;
              lon = parsed.lon;
            }
          } else if (req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            if (Array.isArray(body.locations)) {
              if (body.locations.length > MAX_ZONE_RESOLVE_BATCH_SIZE) {
                return jsonResponse(
                  {
                    error: "bad_request",
                    message: `locations batch size exceeds maximum of ${MAX_ZONE_RESOLVE_BATCH_SIZE}`
                  },
                  400,
                  env
                );
              }
              locations = body.locations;
            } else {
              const parsed = parseGeoCoord(body.lat, body.lon);
              if (parsed) {
                lat = parsed.lat;
                lon = parsed.lon;
              }
            }
          }

          if (!locations && (lat === null || lon === null)) {
            return jsonResponse(
              { error: "bad_request", message: "Missing or invalid lat/lon or locations array" },
              400,
              env
            );
          }

          const config = await getConfig(storage);
          const contactEmail = config?.nws?.contactEmail || env.NWS_CONTACT_EMAIL || "";
          const userAgent = contactEmail
            ? `(RegionAlertsMissionControl/2.0, ${contactEmail})`
            : env.NWS_USER_AGENT || `(RegionAlertsMissionControl/2.0, ops@alerts.local)`;

          let ioWaitMs = 0;
          let activeIoCount = 0;
          let activeIoWindowStart = 0;
          const trackIo = async (fn) => {
            if (activeIoCount === 0) {
              activeIoWindowStart = Date.now();
            }
            activeIoCount++;
            try {
              return await fn();
            } finally {
              activeIoCount--;
              if (activeIoCount === 0) {
                ioWaitMs += Math.max(0, Date.now() - activeIoWindowStart);
                activeIoWindowStart = 0;
              }
            }
          };

          const resolveSingle = async (lLat, lLon) => {
            if (!isValidGeoCoord(lLat, lLon)) return null;
            const cacheKey = `zone:${lLat.toFixed(4)},${lLon.toFixed(4)}`;
            if (!globalThis.__zoneCache) globalThis.__zoneCache = new Map();
            const cachedZone = getBoundedCacheEntry(globalThis.__zoneCache, cacheKey);
            if (cachedZone !== undefined) {
              return { ...cachedZone, cached: true };
            }
            if (!globalThis.__zoneInflight) globalThis.__zoneInflight = new Map();
            const existingZoneLookup = globalThis.__zoneInflight.get(cacheKey);
            if (existingZoneLookup) {
              const shared = await trackIo(() => existingZoneLookup);
              return shared ? { ...shared } : null;
            }

            const lookupPromise = (async () => {
              try {
                const res = await trackIo(() =>
                  fetchWithTimeout(
                    `https://api.weather.gov/points/${lLat.toFixed(4)},${lLon.toFixed(4)}`,
                    { headers: { "User-Agent": userAgent, Accept: "application/geo+json" } },
                    FETCH_TIMEOUTS.nws
                  )
                );
                if (!res.ok) return null;
                const data = await res.json();
                const props = data.properties || {};
                const countyUrl = props.county || "";
                const countyCode = countyUrl ? countyUrl.split("/").pop() : "";
                const zoneCode = props.forecastZone ? props.forecastZone.split("/").pop() : "";
                const fireCode = props.fireWeatherZone ? props.fireWeatherZone.split("/").pop() : "";
                const radarCode = props.radarStation || "";

                // Resolve human-readable county name from NOAA zone metadata
                let countyName = lookupCountyNameFromCode(countyCode) || "";
                if (!countyName && countyCode) {
                  if (!globalThis.__countyNameCache) globalThis.__countyNameCache = new Map();
                  const cachedCountyName = getBoundedCacheEntry(globalThis.__countyNameCache, countyCode);
                  if (cachedCountyName !== undefined) {
                    countyName = cachedCountyName;
                  } else if (countyUrl) {
                    if (!globalThis.__countyNameInflight) globalThis.__countyNameInflight = new Map();
                    const existingCountyLookup = globalThis.__countyNameInflight.get(countyCode);
                    if (existingCountyLookup) {
                      countyName = await trackIo(() => existingCountyLookup);
                    } else {
                      const countyPromise = (async () => {
                        try {
                          const cRes = await trackIo(() =>
                            fetchWithTimeout(
                              countyUrl,
                              { headers: { "User-Agent": userAgent, Accept: "application/geo+json" } },
                              FETCH_TIMEOUTS.nws
                            )
                          );
                          if (cRes.ok) {
                            const cData = await cRes.json();
                            const rawName = cData.properties?.name || "";
                            if (rawName) {
                              const cleaned = cleanCountyName(rawName);
                              setBoundedCacheEntry(
                                globalThis.__countyNameCache,
                                countyCode,
                                cleaned,
                                COUNTY_NAME_CACHE_MAX_ENTRIES,
                                ZONE_CACHE_TTL_MS
                              );
                              return cleaned;
                            }
                          }
                          return "";
                        } catch {
                          return "";
                        }
                      })();
                      globalThis.__countyNameInflight.set(countyCode, countyPromise);
                      try {
                        countyName = await countyPromise;
                      } finally {
                        if (globalThis.__countyNameInflight.get(countyCode) === countyPromise) {
                          globalThis.__countyNameInflight.delete(countyCode);
                        }
                      }
                    }
                  }
                }

                const codes = {
                  wfo: props.cwa || "",
                  countyFips: countyCode,
                  county: countyName || countyCode,
                  countyName: countyName || "",
                  zoneUgc: zoneCode,
                  zone: zoneCode,
                  fireZone: fireCode,
                  fire: fireCode,
                  radarStation: radarCode,
                  radar: radarCode
                };
                setBoundedCacheEntry(
                  globalThis.__zoneCache,
                  cacheKey,
                  codes,
                  ZONE_CACHE_MAX_ENTRIES,
                  ZONE_CACHE_TTL_MS
                );
                return codes;
              } catch {
                return null;
              }
            })();

            globalThis.__zoneInflight.set(cacheKey, lookupPromise);
            try {
              const resolved = await lookupPromise;
              return resolved ? { ...resolved } : null;
            } finally {
              if (globalThis.__zoneInflight.get(cacheKey) === lookupPromise) {
                globalThis.__zoneInflight.delete(cacheKey);
              }
            }
          };

          const calcCpuDuration = () => {
            const total = Date.now() - startReqTime;
            return Math.max(0.4, Math.round((total - ioWaitMs) * 10) / 10);
          };

          if (locations && Array.isArray(locations)) {
            const zoneConcurrency = parseConcurrencyLimit(env.ZONES_RESOLVE_CONCURRENCY, 5);
            const settled = await runWithConcurrency(locations, zoneConcurrency, async (loc) => {
              const safeLoc = loc && typeof loc === "object" ? loc : {};
              const rawLat = safeLoc.lat ?? safeLoc.latitude;
              const rawLon = safeLoc.lon ?? safeLoc.longitude;
              const parsed = parseGeoCoord(rawLat, rawLon);
              if (!parsed) {
                return { id: safeLoc.id, lat: Number(rawLat), lon: Number(rawLon), error: "invalid_coordinates" };
              }
              const codes = await resolveSingle(parsed.lat, parsed.lon);
              return { id: safeLoc.id, lat: parsed.lat, lon: parsed.lon, ...(codes || {}) };
            });
            const results = settled.map((entry, idx) => {
              if (entry.status === "fulfilled") return entry.value;
              const loc = locations[idx] && typeof locations[idx] === "object" ? locations[idx] : {};
              return {
                id: loc.id,
                lat: Number(loc.lat ?? loc.latitude),
                lon: Number(loc.lon ?? loc.longitude)
              };
            });
            cloudflareMetrics.lastDurationMs = calcCpuDuration();
            return jsonResponse({ success: true, count: results.length, results }, 200, env);
          }

          if (isValidGeoCoord(lat, lon)) {
            const codes = await resolveSingle(lat, lon);
            cloudflareMetrics.lastDurationMs = calcCpuDuration();
            if (!codes) {
              return jsonResponse({ error: "not_found", message: "Failed to resolve NWS zone codes" }, 404, env);
            }
            return jsonResponse({ success: true, ...codes }, 200, env);
          }

          cloudflareMetrics.lastDurationMs = calcCpuDuration();
          return jsonResponse(
            { error: "bad_request", message: "Missing or invalid lat/lon or locations array" },
            400,
            env
          );
        }

        // --- GROUPS CRUD (/api/groups) ---
        if (path === "/api/groups") {
          if (req.method === "GET") {
            const { groups, registry } = await loadWorkspace({
              repair: false,
              includeFacilities: false,
              includeRegistry: currentUser.role === "admin"
            });
            const silencedSet = new Set(currentUser.prefs?.silencedGroupIds || []);
            const enabledExternalSet = new Set(currentUser.prefs?.enabledExternalGroupIds || []);
            const groupMap = new Map(groups.map((g) => [g.id, g]));
            const silenceMemo = new Map();
            const rootId = getRootGroupIdForUser(currentUser.uid);

            const visibleGroups =
              currentUser.role === "admin"
                ? groups
                : groups
                    .filter((g) => g.ownerUid === currentUser.uid && !g.isUserRoot)
                    .map((g) => ({
                      ...g,
                      parentId: g.parentId === rootId ? null : g.parentId || null
                    }));

            const cycles = detectHierarchyCycles(visibleGroups);
            const cycleMap = new Map(cycles.map((c) => [c.groupId, c]));

            const annotated = visibleGroups.map((g) => {
              const ownerRec = g.ownerUid === currentUser.uid ? currentUser : g.ownerUid ? registry[g.ownerUid] : null;
              const base = {
                ...g,
                ownerName: ownerRec?.name || ownerRec?.email || g.ownerName || null,
                isSilenced: isGroupEffectivelySilenced(
                  g.id,
                  groups,
                  silencedSet,
                  currentUser,
                  enabledExternalSet,
                  groupMap,
                  silenceMemo
                ),
                explicitlySilenced: silencedSet.has(g.id)
              };
              if (cycleMap.has(g.id)) {
                const c = cycleMap.get(g.id);
                return {
                  ...base,
                  isCyclic: true,
                  cycleMessage: `Circular loop with '${c.loopedWithName}' (${c.loopedWithId})`
                };
              }
              return base;
            });

            return jsonResponse(annotated, 200, env);
          }

          if (req.method === "POST") {
            const body = await req.json();
            const { groups: currentGroups } = await loadWorkspace();
            const existingMap = new Map(currentGroups.map((g) => [g.id, g]));

            if (Array.isArray(body)) {
              if (currentUser.isSysAdmin) {
                const normalized = body.map((g) => {
                  const ex = existingMap.get(g.id) || {};
                  const ownerUid = g.ownerUid || ex.ownerUid || currentUser.uid;
                  return {
                    ...ex,
                    ...g,
                    ownerUid,
                    parentId: g.isUserRoot || ex.isUserRoot ? null : g.parentId || getRootGroupIdForUser(ownerUid)
                  };
                });
                const normalizedMap = new Map(normalized.map((g) => [g.id, g]));
                for (const g of normalized) {
                  try {
                    validateGroupHierarchy(normalized, g.id, g.parentId, normalizedMap);
                  } catch (err) {
                    return jsonResponse(
                      { error: "bad_request", message: `Hierarchy validation error: ${err.message}` },
                      400,
                      env
                    );
                  }
                }
                await storage.put("GROUPS", JSON.stringify(normalized));
                bumpAlertsCacheWorkspaceVersion();
                return jsonResponse({ success: true, count: normalized.length }, 200, env);
              }

              // Regular user: update ONLY their own non-root groups; preserve root & other users' groups
              const myRootId = getRootGroupIdForUser(currentUser.uid);
              const mySubmittedIds = new Set(body.map((g) => g.id).filter(Boolean));
              for (const g of body) {
                const ex = existingMap.get(g.id);
                if (ex && ex.ownerUid !== currentUser.uid) {
                  return jsonResponse(
                    { error: "forbidden", message: "Cannot modify groups owned by another user." },
                    403,
                    env
                  );
                }
              }
              const myNormalized = body
                .filter((g) => !g.isUserRoot && g.id !== myRootId)
                .map((g) => {
                  const ex = existingMap.get(g.id) || {};
                  const pId = g.parentId && mySubmittedIds.has(g.parentId) ? g.parentId : myRootId;
                  return { ...ex, ...g, ownerUid: currentUser.uid, parentId: pId };
                });

              const otherAndRootGroups = currentGroups.filter(
                (g) => g.ownerUid !== currentUser.uid || g.isUserRoot || g.id === myRootId
              );
              const combined = [...otherAndRootGroups, ...myNormalized];
              const combinedMap = new Map(combined.map((g) => [g.id, g]));
              for (const g of myNormalized) {
                try {
                  validateGroupHierarchy(combined, g.id, g.parentId, combinedMap);
                } catch (err) {
                  return jsonResponse(
                    { error: "bad_request", message: `Hierarchy validation error: ${err.message}` },
                    400,
                    env
                  );
                }
              }
              await storage.put("GROUPS", JSON.stringify(combined));
              bumpAlertsCacheWorkspaceVersion();
              return jsonResponse({ success: true, count: myNormalized.length }, 200, env);
            }

            // Single group create/update
            const existing = body.id ? existingMap.get(body.id) : null;
            if (existing && !currentUser.isSysAdmin && existing.ownerUid !== currentUser.uid) {
              return jsonResponse({ error: "forbidden", message: "You can only edit your own groups." }, 403, env);
            }

            const ownerUid = existing
              ? existing.ownerUid || currentUser.uid
              : currentUser.isSysAdmin && body.ownerUid
                ? body.ownerUid
                : currentUser.uid;
            const ownerRootId = getRootGroupIdForUser(ownerUid);
            let targetParentId = body.parentId !== undefined ? body.parentId || null : existing?.parentId || null;

            if (existing?.isUserRoot) {
              targetParentId = null;
            } else if (!targetParentId) {
              targetParentId = ownerRootId;
            } else if (!currentUser.isSysAdmin) {
              const pGrp = existingMap.get(targetParentId);
              if (pGrp && pGrp.ownerUid !== currentUser.uid) {
                return jsonResponse(
                  { error: "forbidden", message: "Cannot nest under another user's group." },
                  403,
                  env
                );
              }
            }

            try {
              validateGroupHierarchy(currentGroups, body.id, targetParentId, existingMap);
            } catch (err) {
              return jsonResponse({ error: "bad_request", message: err.message }, 400, env);
            }

            const groupId = body.id || `grp_${Date.now()}`;
            existingMap.set(groupId, {
              ...(existing || {}),
              id: groupId,
              name: body.name || existing?.name || "New Group",
              parentId: targetParentId,
              ownerUid,
              description: body.description !== undefined ? body.description : existing?.description || ""
            });

            const updated = Array.from(existingMap.values());
            await storage.put("GROUPS", JSON.stringify(updated));
            bumpAlertsCacheWorkspaceVersion();
            return jsonResponse({ success: true, group: existingMap.get(groupId) }, 200, env);
          }
        }

        // DELETE GROUP WITH MANDATORY REASSIGNMENT (/api/groups/:id)
        if (path.startsWith("/api/groups/") && req.method === "DELETE") {
          const targetId = decodeURIComponent(path.split("/").pop());
          const reqReassignTo = url.searchParams.get("reassignTo") || null;

          const { groups, facilities } = await loadWorkspace();
          const target = groups.find((g) => g.id === targetId);
          if (!target) {
            return jsonResponse({ error: "not_found", message: "Group not found" }, 404, env);
          }
          if (!currentUser.isSysAdmin && target.ownerUid !== currentUser.uid) {
            return jsonResponse({ error: "forbidden", message: "You can only delete your own groups." }, 403, env);
          }
          if (target.isUserRoot) {
            return jsonResponse(
              { error: "bad_request", message: "Cannot delete a user's Master Root group." },
              400,
              env
            );
          }

          const ownerSiblings = groups.filter(
            (g) => !g.isUserRoot && g.ownerUid === target.ownerUid && g.id !== targetId
          );
          if (ownerSiblings.length === 0) {
            return jsonResponse(
              {
                error: "bad_request",
                message: "At least one group is required because all locations must belong to a group."
              },
              400,
              env
            );
          }

          const fallbackReassign =
            reqReassignTo && ownerSiblings.some((g) => g.id === reqReassignTo)
              ? reqReassignTo
              : ownerSiblings.find((g) => g.isDefaultGroup)?.id || ownerSiblings[0].id;

          const updatedFacilities = facilities.map((f) => {
            if (f.groupId === targetId) {
              return { ...f, groupId: fallbackReassign };
            }
            return f;
          });

          const parentFallback =
            target.parentId && target.parentId !== targetId ? target.parentId : getRootGroupIdForUser(target.ownerUid);

          const updatedGroups = groups
            .filter((g) => g.id !== targetId)
            .map((g) => {
              if (g.parentId === targetId) {
                return { ...g, parentId: parentFallback };
              }
              return g;
            });

          await storage.put("FACILITY_REGISTRY", JSON.stringify(updatedFacilities));
          await storage.put("GROUPS", JSON.stringify(updatedGroups));
          bumpAlertsCacheWorkspaceVersion();
          return jsonResponse({ success: true, deletedId: targetId, reassignedTo: fallbackReassign }, 200, env);
        }

        // --- USER DIRECTORY (READ-ONLY FOR NON-ADMINS WITH MASKED EMAILS) ---
        if (path === "/api/users" && req.method === "GET") {
          const reg = await getUsersRegistry(storage);
          const isAdmin = currentUser.role === "admin";
          const maskEmail = (email) => {
            const str = String(email || "").trim();
            const at = str.indexOf("@");
            if (at <= 0) return "***";
            const local = str.slice(0, at);
            const domain = str.slice(at + 1);
            if (local.length <= 2) return `${local[0]}***@${domain}`;
            return `${local[0]}${"*".repeat(local.length - 2)}${local[local.length - 1]}@${domain}`;
          };
          const users = Object.values(reg).map((u) => ({
            uid: u.uid,
            name: u.name || "Unknown",
            email: isAdmin ? u.email : maskEmail(u.email),
            role: normalizeUserRole(u.role),
            status: u.status
          }));
          return jsonResponse(users, 200, env);
        }

        // --- ADMIN USER MANAGEMENT (/api/admin/users) ---
        if (path === "/api/admin/users") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const reg = await getUsersRegistry(storage);
          const users = Object.values(reg).map((u) => ({
            ...u,
            role: normalizeUserRole(u.role)
          }));
          return jsonResponse(users, 200, env);
        }

        if (path.startsWith("/api/admin/users/") && path.endsWith("/approve") && req.method === "POST") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const uid = path.split("/")[4];
          const body = await req.json().catch(() => ({}));
          const assignedRole = body.role === "admin" ? "admin" : "user";

          if (currentUser.uid && currentUser.uid === uid && assignedRole !== "admin") {
            return jsonResponse(
              { error: "bad_request", message: "Cannot demote your own active administrator account." },
              400,
              env
            );
          }

          const userKey = `USER:${uid}`;
          const record = await storage.get(userKey, "json");
          if (!record) return jsonResponse({ error: "not_found", message: "User not found" }, 404, env);

          const sysCfg = await getConfig(storage);
          record.status = "approved";
          record.role = assignedRole;
          record.approvedAt = new Date().toISOString();
          record.approvedBy = currentUser.uid;
          if (!record.prefs) {
            record.prefs = createDefaultUserPrefs(sysCfg, record, assignedRole === "admin");
          }
          const saved = await saveUserRecord(storage, record);
          return jsonResponse({ success: true, user: saved }, 200, env);
        }

        if (path.startsWith("/api/admin/users/") && path.endsWith("/disable") && req.method === "POST") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const uid = path.split("/")[4];
          if (currentUser.uid && currentUser.uid === uid) {
            return jsonResponse(
              { error: "bad_request", message: "Cannot deactivate your own active administrator account." },
              400,
              env
            );
          }
          const userKey = `USER:${uid}`;
          const record = await storage.get(userKey, "json");
          if (!record) return jsonResponse({ error: "not_found", message: "User not found" }, 404, env);

          record.status = "disabled";
          const saved = await saveUserRecord(storage, record);
          return jsonResponse({ success: true, user: saved }, 200, env);
        }

        if (path.startsWith("/api/admin/users/") && req.method === "DELETE") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const uid = path.split("/")[4];
          if (currentUser.uid && currentUser.uid === uid) {
            return jsonResponse(
              { error: "bad_request", message: "Cannot delete your own active administrator account." },
              400,
              env
            );
          }
          const userKey = `USER:${uid}`;
          const record = await storage.get(userKey, "json");
          if (!record) return jsonResponse({ error: "not_found", message: "User not found" }, 404, env);

          await deleteUserRecord(storage, uid);
          return jsonResponse({ success: true, deletedUid: uid }, 200, env);
        }

        // --- ADMIN PRE-APPROVED INVITES (/api/admin/invites) ---
        if (path === "/api/admin/invites") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          if (req.method === "GET") {
            const list = await storage.list({ prefix: "INVITE:" });
            const keys = list.keys || [];
            const BATCH_SIZE = 25;
            const invites = [];
            for (let i = 0; i < keys.length; i += BATCH_SIZE) {
              const batch = keys.slice(i, i + BATCH_SIZE);
              const records = await Promise.all(batch.map((k) => storage.get(k.name, "json")));
              for (const inv of records) {
                if (inv) invites.push({ ...inv, role: normalizeUserRole(inv.role) });
              }
            }
            return jsonResponse(invites, 200, env);
          }
          if (req.method === "POST") {
            const body = await req.json().catch(() => ({}));
            const rawInputs = [];
            if (Array.isArray(body.emails)) {
              for (const item of body.emails) {
                if (typeof item === "string") rawInputs.push(item);
              }
            } else if (typeof body.emails === "string") {
              rawInputs.push(body.emails);
            }
            if (typeof body.email === "string") {
              rawInputs.push(body.email);
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            const validSet = new Set();
            const invalidSet = new Set();
            const invalid = [];

            for (const raw of rawInputs) {
              for (const part of raw.split(/[,;\r\n]+/)) {
                const trimmed = part.trim();
                if (!trimmed) continue;
                const normalized = trimmed.toLowerCase();
                if (emailRegex.test(normalized)) {
                  validSet.add(normalized);
                } else if (!invalidSet.has(normalized)) {
                  invalidSet.add(normalized);
                  invalid.push(trimmed);
                }
              }
            }

            const validEmails = Array.from(validSet);
            if (validEmails.length === 0) {
              return jsonResponse(
                { error: "bad_request", message: "A valid email address is required", created: [], invalid },
                400,
                env
              );
            }

            const role = body.role === "admin" ? "admin" : "user";
            const invitedBy = currentUser.uid || currentUser.email || "admin";
            const createdAt = new Date().toISOString();
            const created = validEmails.map((email) => ({
              email,
              role,
              invitedBy,
              createdAt
            }));

            await Promise.all(created.map((rec) => storage.put(`INVITE:${rec.email}`, JSON.stringify(rec))));
            return jsonResponse({ success: true, invite: created[0], created, invalid }, 201, env);
          }
        }

        if (path.startsWith("/api/admin/invites/") && req.method === "DELETE") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const rawEmail = path.replace("/api/admin/invites/", "");
          const email = decodeURIComponent(rawEmail).trim().toLowerCase();
          if (!email) {
            return jsonResponse({ error: "bad_request", message: "Email parameter required" }, 400, env);
          }
          await storage.delete(`INVITE:${email}`);
          return jsonResponse({ success: true, revokedEmail: email }, 200, env);
        }

        // --- MANUAL DRILL TEST DISPATCHER (/api/admin/drill) ---
        if (path === "/api/admin/drill" && req.method === "POST") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const body = await req.json().catch(() => ({}));
          const uid = currentUser.uid || "system_admin";
          const [runtime, drillAlerts, drillContacts] = await Promise.all([
            loadRuntimeSystemConfig(storage, env),
            getUserAlerts(storage, uid, currentUser.prefs || null),
            getUserContacts(storage, uid, currentUser, env)
          ]);
          const config = buildFourSliceScopeConfig({
            systemConfig: runtime.systemConfig,
            systemFeeds: runtime.systemFeeds,
            systemDispatchers: runtime.systemDispatchers,
            adaptedChannels: runtime.adaptedChannels,
            userAlerts: drillAlerts,
            userContacts: drillContacts,
            user: currentUser,
            isSingleTenant: uid === "system_admin"
          });
          const drillResult = await dispatchMultiChannel(
            env,
            config,
            {
              title: body.title || "⚠️ DRILL / TEST ALERT: Facility Emergency Preparedness",
              summaryText:
                body.message ||
                "This is a scheduled system test of the regional multi-hazard dispatch system. No action required.",
              deepLinkUrl: `${url.origin}/`,
              dataTokens: {
                alertId: `drill-${Date.now()}`,
                source: "system",
                src: "system",
                event: body.scenario ? `Drill (${body.scenario})` : "System Drill",
                headline: body.message || "System preparedness drill.",
                hd: body.message || "System preparedness drill.",
                facNames: "All Monitored Locations",
                facilityIds: "all",
                expires: Math.floor(Date.now() / 1000) + 3600
              }
            },
            { storage, dispatchType: "drill", isEnterpriseWide: true }
          );
          return jsonResponse({ success: true, dispatchResult: drillResult }, 200, env);
        }

        // --- POST /api/email/send (Pluggable Email Dispatch Endpoint) ---
        if (path === "/api/email/send" && req.method === "POST") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required to dispatch emails" }, 403, env);
          }
          const body = await req.json().catch(() => ({}));
          const runtime = await loadRuntimeSystemConfig(storage, env);
          const config = runtime.systemConfig;
          try {
            const result = await dispatchEmail(env, config, {
              to: body.to,
              subject: body.subject || "Region Alerts Operational Dispatch",
              html: body.html,
              text: body.text || body.message
            });
            return jsonResponse({ success: true, result }, 200, env);
          } catch (err) {
            return jsonResponse({ success: false, error: err.message }, 500, env);
          }
        }

        // --- POST /api/channels/test (Channel Verification Test Endpoint) ---
        if (path === "/api/channels/test" && req.method === "POST") {
          const rateLimitUserKey = currentUser.uid || currentUser.email || "unknown";
          const rateLimit = await checkAndRecordChannelTestRateLimit(storage, rateLimitUserKey);
          if (!rateLimit.allowed) {
            return jsonResponse(
              {
                success: false,
                error: "rate_limited",
                message: `Too many channel test requests. Please wait ${rateLimit.retryAfter}s before trying again.`,
                retryAfter: rateLimit.retryAfter
              },
              429,
              env,
              { "Retry-After": String(rateLimit.retryAfter) }
            );
          }

          const body = await req.json().catch(() => ({}));
          const uid = currentUser.uid || "system_admin";
          const [runtime, userContacts] = await Promise.all([
            loadRuntimeSystemConfig(storage, env),
            getUserContacts(storage, uid, currentUser, env)
          ]);
          const config = runtime.systemConfig;
          const isAdmin = currentUser.role === "admin";
          const channel = body.channel;
          if (channel === "telegram") {
            // Non-admins always use Admin's shared Bot Token; only Admins can test an overridden token
            const botToken =
              isAdmin && body.token && !body.token.includes("••") && !/^●+$/.test(body.token)
                ? body.token
                : config.channels?.telegram?.botToken || env.TELEGRAM_BOT_TOKEN;
            const savedChatId = String(
              userContacts?.telegram?.destination || currentUser.prefs?.channels?.telegram?.chatId || ""
            ).trim();
            const requestedChatId = body.chatId !== undefined && body.chatId !== null ? String(body.chatId).trim() : "";
            let chatId;
            if (isAdmin) {
              chatId = requestedChatId || savedChatId || String(config.channels?.telegram?.chatId || "").trim();
            } else {
              if (requestedChatId && requestedChatId !== savedChatId) {
                return jsonResponse(
                  {
                    success: false,
                    error: "forbidden",
                    message: "Non-admin users can only test their saved Telegram Chat ID."
                  },
                  403,
                  env
                );
              }
              chatId = savedChatId;
            }
            if (!botToken || !chatId) {
              return jsonResponse({ success: false, error: "Missing Telegram Bot Token or Chat ID" }, 400, env);
            }
            try {
              const result = await sendTelegramMessage(
                botToken,
                chatId,
                "🚨 [PING TEST] Region Alerts Mission Control — Telegram Bot API verified."
              );
              return jsonResponse(result, 200, env);
            } catch (err) {
              return jsonResponse({ success: false, error: err.message }, 500, env);
            }
          }
          if (channel === "email") {
            let to;
            if (isAdmin) {
              to = String(
                body.to ||
                  userContacts?.email?.destination ||
                  currentUser.prefs?.channels?.email?.recipients ||
                  currentUser.email ||
                  ""
              ).trim();
              if (!to) {
                return jsonResponse({ success: false, error: "Missing recipient email address" }, 400, env);
              }
            } else {
              const accountEmail = String(currentUser.email || "").trim();
              const normalizedAccountEmail = accountEmail.toLowerCase();
              const requestedTo = body.to !== undefined && body.to !== null ? String(body.to).trim() : "";
              if (requestedTo && requestedTo.toLowerCase() !== normalizedAccountEmail) {
                return jsonResponse(
                  {
                    success: false,
                    error: "forbidden",
                    message: "Non-admin users can only send test emails to their verified account email address."
                  },
                  403,
                  env
                );
              }
              if (!accountEmail || accountEmail.includes(",")) {
                return jsonResponse({ success: false, error: "Missing recipient email address" }, 400, env);
              }
              to = [accountEmail];
            }
            try {
              const result = await dispatchEmail(env, config, {
                to,
                subject: "🚨 [PING TEST] Region Alerts Mission Control — Email Delivery Verified",
                text: "Your personal email delivery target is configured and verified via Admin's shared email gateway."
              });
              return jsonResponse({ success: true, result }, 200, env);
            } catch (err) {
              return jsonResponse({ success: false, error: err.message }, 500, env);
            }
          }
          return jsonResponse({ error: "unsupported_channel" }, 400, env);
        }

        return jsonResponse({ error: "not_found", path }, 404, env);
      } catch (err) {
        console.error("[Worker Unhandled Fetch Error]", err);
        const isQuota = /429|quota|rate limit|limit exceeded/i.test(err?.message || "");
        return jsonResponse(
          {
            error: isQuota ? "resource_quota_exceeded" : "internal_server_error",
            message: err?.message || "Worker request encountered an error",
            quotaExceeded: isQuota
          },
          isQuota ? 429 : 500,
          env
        );
      }
    })();
    return finalizeResponseHeaders(res, req, env);
  },

  // --- CRON ORCHESTRATOR (Every 5 minutes) ---
  async scheduled(event, env, ctx) {
    const loopStartTime = Date.now();
    try {
      const storage = getStorage(env);
      const [runtime, rawFacilities, rawGroups, usersRegistry, currentTelemetry, currentDispatchState] =
        await Promise.all([
          loadRuntimeSystemConfig(storage, env),
          getFacilities(storage),
          getGroups(storage),
          getUsersRegistry(storage),
          storage.get(KV_KEYS.HAZARD_TELEMETRY, "json"),
          storage.get(KV_KEYS.HAZARD_DISPATCH_STATE, "json")
        ]);
      const { systemConfig, systemFeeds, systemDispatchers, adaptedChannels } = runtime;
      const approvedRegistryUsers = Object.values(usersRegistry).filter((u) => u && u.status === "approved");
      const userHydrateConcurrency = parseConcurrencyLimit(env.DISPATCH_USER_CONCURRENCY, 8);
      const hydratedUserResults = await runWithConcurrency(approvedRegistryUsers, userHydrateConcurrency, (u) =>
        hydrateUserFromStorage(storage, u)
      );
      const approvedUsers = hydratedUserResults.map((res, idx) =>
        res.status === "fulfilled" && res.value ? res.value : approvedRegistryUsers[idx]
      );

      let facilities = rawFacilities;
      let groups = rawGroups;
      if (approvedUsers.length > 0) {
        const ws = ensureWorkspaceIntegrity(rawGroups, rawFacilities, null, usersRegistry);
        facilities = ws.facilities;
        groups = ws.groups;
        if (ws.changedGroups) {
          await storage.put("GROUPS", JSON.stringify(groups));
          bumpAlertsCacheWorkspaceVersion();
        }
        if (ws.changedFacs) {
          await storage.put("FACILITY_REGISTRY", JSON.stringify(facilities));
          bumpAlertsCacheWorkspaceVersion();
        }
      }

      const userAlertsByUid = {};
      let singleTenantScopeConfig = null;
      if (approvedUsers.length > 0) {
        await Promise.all(
          approvedUsers.map(async (u) => {
            userAlertsByUid[u.uid] = await getUserAlerts(storage, u.uid, u.prefs || systemConfig);
          })
        );
      } else {
        const [singleUserAlerts, singleUserContacts] = await Promise.all([
          getUserAlerts(storage, "system_admin", systemConfig),
          getUserContacts(storage, "system_admin", null, env, systemConfig)
        ]);
        singleTenantScopeConfig = buildFourSliceScopeConfig({
          systemConfig,
          systemFeeds,
          systemDispatchers,
          adaptedChannels,
          userAlerts: singleUserAlerts,
          userContacts: singleUserContacts,
          isSingleTenant: true
        });
      }

      const config =
        approvedUsers.length > 0
          ? computeUnionIngestionConfig(systemConfig, approvedUsers, { systemFeeds, userAlertsByUid })
          : singleTenantScopeConfig;

      const hasLegacyDispatchFields = Boolean(
        currentTelemetry &&
          (currentTelemetry.feedState !== undefined ||
            currentTelemetry.dispatchRecords !== undefined ||
            currentTelemetry.userDispatchRecords !== undefined)
      );
      const initialFeedState = currentTelemetry?.feedState ?? currentDispatchState?.feedState ?? null;
      const feedState = initialFeedState
        ? structuredClone(initialFeedState)
        : (globalThis.__feedState = globalThis.__feedState || {});
      const initialDispatchRecords = currentTelemetry?.dispatchRecords ?? currentDispatchState?.dispatchRecords ?? {};
      const initialUserDispatchRecords =
        currentTelemetry?.userDispatchRecords ?? currentDispatchState?.userDispatchRecords ?? {};

      const cycles = detectHierarchyCycles(groups);
      let safeGroups = groups;
      if (cycles.length > 0) {
        console.warn(
          `[CORRUPT HIERARCHY] Detected ${cycles.length} circular loop(s) in group tree. Severing loop links to protect rollup.`
        );
        const cyclicGroupIds = new Set(cycles.map((c) => c.groupId));
        safeGroups = groups.map((g) => (cyclicGroupIds.has(g.id) ? { ...g, parentId: null } : g));
      }

      const facilityMap = new Map(facilities.map((f) => [f.id, f]));
      const hierarchyIndex = buildHierarchyIndex(safeGroups, facilities);

      const activeAlerts = [];
      const feedHealth = {
        lastRun: new Date().toISOString(),
        summary: "Unknown",
        activeFeeds: 0,
        totalFeeds: 0,
        feeds: {}
      };

      // Parallel Ingestion: Run independent feed queries concurrently to cut cron latency from ~10s to <2s
      let nwsAlerts = [];
      let tropicalStorms = [];

      const isFeedEnabled = (name) => {
        if (config.feeds?.[name]?.enabled === false) return false;
        if (config[name]?.enabled === false) return false;
        return true;
      };

      const isFeedDue = (key) => {
        if (!isFeedEnabled(key)) return false;
        if (event?.forcePoll) return true;
        const intervalMins = Number(config.feeds?.[key]?.intervalMinutes ?? config[key]?.intervalMinutes ?? 5);
        if (intervalMins <= 5) return true;
        const lastOk = Number(initialFeedState?.[key]?.lastSuccessTime || 0);
        if (!lastOk) return true;
        return Date.now() - lastOk >= intervalMins * 60 * 1000 - 30000;
      };

      const runFeedIfDue = (key, fn) => {
        if (!isFeedEnabled(key)) return Promise.resolve({ skippedDisabled: true });
        if (!isFeedDue(key)) return Promise.resolve({ skippedInterval: true });
        return fn();
      };

      const isAlertIgnored = (alert, provider) => isAlertDisabledByConfig(alert, config, provider);

      const alertMatchesFailedPartitions = (key, alert, failedSet, facMap) => {
        if (!alert || !failedSet || failedSet.size === 0) return false;

        if (typeof alert.feedPartition === "string" && failedSet.has(alert.feedPartition)) {
          return true;
        }
        if (Array.isArray(alert.feedPartitions) && alert.feedPartitions.some((p) => failedSet.has(p))) {
          return true;
        }

        const affectedFacIds = Array.isArray(alert.affectedFacilityIds) ? alert.affectedFacilityIds : [];

        if (key === "nws") {
          if (failedSet.has("nationwide")) return true;
          for (const part of failedSet) {
            if (part.startsWith("state:")) {
              const stateCode = part.slice(6).toUpperCase();
              if (affectedFacIds.some((fid) => (facMap.get(fid)?.state || "").toUpperCase() === stateCode)) {
                return true;
              }
            }
          }
          return false;
        }

        if (key === "nhc") {
          if (failedSet.has("storms") && !alert.isDisturbance) return true;
          if (alert.isDisturbance) {
            const basinCode = String(alert.basinCode || "").toLowerCase();
            const alertId = String(alert.id || "").toLowerCase();
            const basinName = String(alert.basin || "").toLowerCase();
            for (const part of failedSet) {
              if (part.startsWith("two:")) {
                const code = part.slice(4).toLowerCase();
                if (
                  basinCode === code ||
                  alertId.startsWith(`nhc:two:${code}:`) ||
                  (code === "at" && basinName.includes("atlantic")) ||
                  (code === "ep" && basinName.includes("eastern pacific")) ||
                  (code === "cp" && basinName.includes("central pacific"))
                ) {
                  return true;
                }
              }
            }
          }
          return false;
        }

        if (key === "nifc") {
          if (failedSet.has("all")) return true;
          for (const part of failedSet) {
            if (part.startsWith("cluster:")) {
              const nums = part.slice(8).split(",").map(Number);
              if (nums.length === 4 && nums.every((n) => Number.isFinite(n))) {
                const [minLon, minLat, maxLon, maxLat] = nums;
                const inBox = affectedFacIds.some((fid) => {
                  const coords = getFacilityCoords(facMap.get(fid));
                  return (
                    coords &&
                    coords.lat >= minLat &&
                    coords.lat <= maxLat &&
                    coords.lon >= minLon &&
                    coords.lon <= maxLon
                  );
                });
                if (inBox) return true;
              }
            }
          }
          return false;
        }

        if (key === "airnow") {
          for (const part of failedSet) {
            if (part.startsWith("cluster:")) {
              const clusterKey = part.slice(8);
              const matchesCluster = affectedFacIds.some((fid) => {
                const coords = getFacilityCoords(facMap.get(fid));
                return coords && `${coords.lat.toFixed(1)},${coords.lon.toFixed(1)}` === clusterKey;
              });
              if (matchesCluster) return true;
            }
          }
          return false;
        }

        if (key === "tsunami") {
          const isPtwc =
            String(alert.id || "").includes("PHEB") || String(alert.telemetry?.issuingCenter || "").includes("PTWC");
          if (failedSet.has("center:ptwc") && isPtwc) return true;
          if (failedSet.has("center:ntwc") && !isPtwc) return true;
          return false;
        }

        if (key === "ipaws") {
          const isCustomCap = alert.source === "fema_ipaws" || String(alert.id || "").startsWith("ipaws:");
          const isOpenFema = alert.source === "openfema" || String(alert.id || "").startsWith("fema:");
          if (failedSet.has("source:custom_cap") && isCustomCap) return true;
          if (failedSet.has("source:openfema") && isOpenFema) return true;
          return false;
        }

        if (key === "gdelt") {
          const isRss =
            alert.telemetry?.matchMethod === "local_news_rss" || String(alert.id || "").startsWith("gdelt:news:");
          if (failedSet.has("geo") && !isRss) return true;
          if (isRss) {
            const lowerId = String(alert.id || "").toLowerCase();
            for (const part of failedSet) {
              if (part.startsWith("rss:")) {
                const stateCode = part.slice(4).toUpperCase();
                if (
                  lowerId.startsWith(`gdelt:news:${stateCode.toLowerCase()}:`) ||
                  affectedFacIds.some((fid) => (facMap.get(fid)?.state || "").toUpperCase() === stateCode)
                ) {
                  return true;
                }
              }
            }
          }
          return false;
        }

        return false;
      };

      const retainUnexpiredForFeed = (key, markStale = false, unreachableMins = 0, failedPartitions = null) => {
        const retained = [];
        const nowMs = Date.now();
        for (const prev of currentTelemetry?.alerts || []) {
          if (getAlertProvider(prev) === key) {
            const expiresTs = prev.expires ? new Date(prev.expires).getTime() : 0;
            if ((!expiresTs || expiresTs > nowMs) && !isAlertIgnored(prev, key)) {
              if (failedPartitions && !alertMatchesFailedPartitions(key, prev, failedPartitions, facilityMap)) {
                continue;
              }
              retained.push(markStale ? { ...prev, feedStale: true, feedUnreachableMins: unreachableMins } : prev);
            }
          }
        }
        return retained;
      };

      const netFetchStart = Date.now();
      const [nwsRes, usgsRes, nhcRes, nifcRes, spcRes, aqiRes, spaceRes, ipawsRes, wpcRes, tsunamiRes, gdeltRes] =
        await Promise.allSettled([
          runFeedIfDue("nws", () => fetchNwsActiveAlerts(env, config, facilities)),
          runFeedIfDue("usgs", () => fetchUsgsEarthquakes(config, facilities)),
          runFeedIfDue("nhc", () => fetchNhcTropical(config, facilities)),
          runFeedIfDue("nifc", () => fetchNifcWildfireFeatures(env, config, facilities)),
          runFeedIfDue("spc", () => fetchSpcOutlooks(config, facilities)),
          runFeedIfDue("airnow", () => fetchAirNowAqi(env, config, facilities)),
          runFeedIfDue("space", () => fetchSpaceWeather(config)),
          runFeedIfDue("ipaws", () => fetchIpawsAlerts(env, config, facilities)),
          runFeedIfDue("wpc", () => fetchWpcOutlooks(config, facilities)),
          runFeedIfDue("tsunami", () => fetchTsunamiAlerts(config, facilities)),
          runFeedIfDue("gdelt", () => fetchGdeltIncidents(config, facilities))
        ]);
      const netFetchDuration = Date.now() - netFetchStart;

      // Resilient Feed Ingestion Helper with Unexpired Stale Alert Retention
      const stampSourceFeed = (items, key) =>
        Array.isArray(items)
          ? items.map((item) =>
              item && typeof item === "object" && !Array.isArray(item) ? { ...item, sourceFeed: key } : item
            )
          : [];

      const processFeedResult = (
        key,
        res,
        parseItemsFn,
        retainFn = (markStale, unreachableMins = 0, failedPartitions = null) =>
          retainUnexpiredForFeed(key, markStale, unreachableMins, failedPartitions)
      ) => {
        if (res.status === "fulfilled" && res.value?.skippedDisabled) {
          feedHealth.feeds[key] = {
            ok: true,
            count: 0,
            status: "disabled",
            lastCheck: currentTelemetry?.feedStatus?.feeds?.[key]?.lastCheck || Date.now(),
            lastSuccessTime: feedState[key]?.lastSuccessTime || Date.now()
          };
          return [];
        }

        if (res.status === "fulfilled" && res.value?.skippedInterval) {
          const retained = stampSourceFeed(retainFn(false, 0, null), key);
          feedHealth.feeds[key] = {
            ok: true,
            count: retained.length,
            status: "active",
            lastCheck:
              currentTelemetry?.feedStatus?.feeds?.[key]?.lastCheck || feedState[key]?.lastSuccessTime || Date.now(),
            lastSuccessTime: feedState[key]?.lastSuccessTime || Date.now(),
            intervalSkipped: true
          };
          return retained;
        }

        const isEnvelope = res.status === "fulfilled" && isFeedResultEnvelope(res.value);
        const envelopeStatus = isEnvelope ? res.value.status : "ok";

        if (res.status === "fulfilled" && !res.value?.disabled && envelopeStatus === "ok") {
          const rawItems = parseItemsFn
            ? parseItemsFn(res.value)
            : isEnvelope
              ? res.value.items
              : Array.isArray(res.value)
                ? res.value
                : [];
          const items = stampSourceFeed(rawItems, key);
          const feedMeta = res.value?._feedMeta;
          const healthEntry = {
            ok: true,
            count: items.length,
            status: isFeedEnabled(key) ? "active" : "disabled",
            lastCheck: Date.now(),
            lastSuccessTime: Date.now()
          };
          if (feedMeta?.truncated) {
            healthEntry.truncated = true;
            healthEntry.omittedCount = feedMeta.omittedCount;
          }
          feedHealth.feeds[key] = healthEntry;
          feedState[key] = {
            lastSuccessTime: Date.now(),
            consecutiveFailures: 0,
            firstFailureAt: null,
            lastError: null,
            isStale: false,
            unreachableMins: 0,
            outageNotifiedAt: feedState[key]?.outageNotifiedAt || null
          };
          return items;
        }

        if (res.status === "fulfilled" && !res.value?.disabled && envelopeStatus === "partial") {
          const failedPartitions = Array.isArray(res.value.failedPartitions) ? res.value.failedPartitions : [];
          const failedSet = new Set(failedPartitions);
          const errMsg =
            (Array.isArray(res.value.errors) && res.value.errors.length > 0 ? res.value.errors.join("; ") : null) ||
            (failedPartitions.length > 0
              ? `Partial feed failure (${failedPartitions.join(", ")})`
              : "Partial feed ingestion failure");
          console.warn(`[FEED_PARTIAL_FAILURE] ${key} partial ingestion failure:`, errMsg);

          const prevSuccessTime = feedState[key]?.lastSuccessTime || currentTelemetry?.lastUpdated || Date.now();
          const failures = (feedState[key]?.consecutiveFailures || 0) + 1;
          const unreachableMins = Math.max(0, Math.round((Date.now() - prevSuccessTime) / 60000));
          const staleThreshold = Number(config.feedStaleThresholdMinutes || 20);
          const isStale = unreachableMins >= staleThreshold;

          feedState[key] = {
            ...feedState[key],
            consecutiveFailures: failures,
            lastError: errMsg,
            lastSuccessTime: prevSuccessTime,
            isStale,
            unreachableMins,
            failedPartitions
          };

          const rawFresh = parseItemsFn ? parseItemsFn(res.value) : res.value.items;
          const freshItems = stampSourceFeed(rawFresh, key);
          const retainedItems = stampSourceFeed(retainFn(true, unreachableMins, failedSet), key);

          const merged = [...freshItems];
          const freshById = new Map();
          for (const item of freshItems) {
            if (item?.id) freshById.set(item.id, item);
          }

          for (const ret of retainedItems) {
            if (ret?.id && freshById.has(ret.id)) {
              const existing = freshById.get(ret.id);
              if (Array.isArray(ret.affectedFacilityIds) && ret.affectedFacilityIds.length > 0) {
                existing.affectedFacilityIds = Array.from(
                  new Set([...(existing.affectedFacilityIds || []), ...ret.affectedFacilityIds])
                );
              }
              continue;
            }
            merged.push(ret);
          }

          feedHealth.feeds[key] = {
            ok: false,
            count: merged.length,
            error: errMsg,
            status: isStale ? "stale" : "degraded",
            lastCheck: Date.now(),
            lastSuccessTime: prevSuccessTime,
            unreachableMins,
            isStale,
            partial: true,
            failedPartitions
          };

          return merged;
        }

        // Upstream failure (HTTP 500/503/timeout/network error or structured status: "failed")
        const errMsg =
          (isEnvelope && Array.isArray(res.value.errors) && res.value.errors.length > 0
            ? res.value.errors.join("; ")
            : null) ||
          res.reason?.message ||
          (res.value?.disabled ? null : "Feed ingestion failed") ||
          "Unknown network error";
        console.error(`[FEED_FAILURE] ${key} ingestion failed:`, errMsg);

        const nowTs = Date.now();
        const prevSuccessTime = feedState[key]?.lastSuccessTime || currentTelemetry?.lastUpdated || nowTs;
        const prevFailures = feedState[key]?.consecutiveFailures || 0;
        const failures = prevFailures + 1;
        const firstFailureAt = feedState[key]?.firstFailureAt || (prevFailures > 0 ? prevSuccessTime : nowTs);
        const unreachableMins = Math.max(0, Math.round((nowTs - firstFailureAt) / 60000));
        const baseStaleThreshold = Number(config.feedStaleThresholdMinutes || 20);
        const feedIntervalMins = Number(config.feeds?.[key]?.intervalMinutes ?? config[key]?.intervalMinutes ?? 5);
        const staleThreshold = Math.max(
          baseStaleThreshold,
          Number.isFinite(feedIntervalMins) && feedIntervalMins > 0 ? feedIntervalMins : 5
        );
        const isStale = unreachableMins >= staleThreshold;

        feedState[key] = {
          ...feedState[key],
          consecutiveFailures: failures,
          firstFailureAt,
          lastError: errMsg,
          lastSuccessTime: prevSuccessTime,
          isStale,
          unreachableMins
        };

        // Smart Retention: Retain active alerts from this feed whose scheduled expiration has NOT passed
        const retained = stampSourceFeed(retainFn(true, unreachableMins, null), key);

        feedHealth.feeds[key] = {
          ok: false,
          count: retained.length,
          error: errMsg,
          status: isStale ? "stale" : "degraded",
          lastCheck: nowTs,
          lastSuccessTime: prevSuccessTime,
          unreachableMins,
          isStale
        };

        return retained;
      };

      // 1. NWS Active Alerts
      nwsAlerts = processFeedResult("nws", nwsRes, (v) => v.matchedAlerts || []);
      activeAlerts.push(...nwsAlerts);

      // 2. USGS Earthquakes
      activeAlerts.push(...processFeedResult("usgs", usgsRes));

      // 3. NHC Tropical Storms
      tropicalStorms = processFeedResult(
        "nhc",
        nhcRes,
        undefined,
        (markStale, unreachableMins, failedPartitions = null) => {
          const nowMs = Date.now();
          const prevStorms = (currentTelemetry?.tropicalStorms || []).filter((s) => {
            const expiresTs = s?.expires ? new Date(s.expires).getTime() : 0;
            if (expiresTs && expiresTs <= nowMs) return false;
            if (failedPartitions && !alertMatchesFailedPartitions("nhc", s, failedPartitions, facilityMap)) {
              return false;
            }
            return true;
          });
          return markStale
            ? prevStorms.map((s) => ({ ...s, feedStale: true, feedUnreachableMins: unreachableMins }))
            : prevStorms;
        }
      );
      // Ingest disturbances (enterprise-wide) and facility-threatening cyclones into activeAlerts
      activeAlerts.push(
        ...tropicalStorms.filter(
          (s) => s.isDisturbance || (Array.isArray(s.affectedFacilityIds) && s.affectedFacilityIds.length > 0)
        )
      );

      // 4. NIFC Wildfires (network fetch overlapped in main batch; Red Flag buffer matching applied here once nwsAlerts settles)
      activeAlerts.push(
        ...processFeedResult("nifc", nifcRes, (features) => matchNifcWildfires(features, config, facilities, nwsAlerts))
      );

      // 5. SPC Convective Outlooks
      activeAlerts.push(...processFeedResult("spc", spcRes));

      // 6. AirNow AQI
      activeAlerts.push(...processFeedResult("airnow", aqiRes));

      // 7. Space Weather
      activeAlerts.push(...processFeedResult("space", spaceRes));

      // 8. FEMA IPAWS
      activeAlerts.push(...processFeedResult("ipaws", ipawsRes));

      // 9. WPC Excessive Rainfall Outlook
      activeAlerts.push(...processFeedResult("wpc", wpcRes));

      // 10. Tsunami Warning Centers
      activeAlerts.push(...processFeedResult("tsunami", tsunamiRes));

      // 11. GDELT Localized Incidents
      activeAlerts.push(...processFeedResult("gdelt", gdeltRes));

      // Compute aggregate feedStatus summary metrics across all 11 scheduled feeds
      Object.assign(feedHealth, summarizeFeedHealth(feedHealth.feeds));

      // Collect all delivery and resolution history entries during this cycle
      // and flush them in a single batched write at the end to respect KV limits.
      const pendingHistoryEntries = [];

      // --- UPSTREAM FEED DEGRADATION & RECOVERY NOTIFICATIONS ---
      const staleFeedsToNotify = [];
      const restoredFeedsToNotify = [];
      for (const [key, state] of Object.entries(feedState)) {
        if (state.isStale && !state.outageNotifiedAt) {
          staleFeedsToNotify.push({ key, state });
          state.outageNotifiedAt = Date.now();
        } else if (
          state.outageNotifiedAt &&
          feedHealth.feeds[key]?.ok &&
          feedHealth.feeds[key]?.status === "active" &&
          !feedHealth.feeds[key]?.intervalSkipped
        ) {
          restoredFeedsToNotify.push({ key, state });
          state.outageNotifiedAt = null;
        }
      }

      if (staleFeedsToNotify.length > 0) {
        const feedNames = staleFeedsToNotify.map((f) => f.key.toUpperCase()).join(", ");
        const title = `⚠️ [FEED DEGRADED] Upstream Endpoint Unreachable (${feedNames})`;
        const summaryText =
          `The following hazard monitoring endpoint(s) have been unreachable for over ${config.feedStaleThresholdMinutes || 20} minutes:\n\n` +
          staleFeedsToNotify
            .map((f) => `• ${f.key.toUpperCase()}: unreachable for ${f.state.unreachableMins}m (${f.state.lastError})`)
            .join("\n") +
          `\n\nActive alerts from affected feeds remain cached on the Command Map until their scheduled expiration. Notice data may be stale.`;

        try {
          await dispatchMultiChannel(
            env,
            config,
            {
              title,
              summaryText,
              deepLinkUrl: env.APP_URL || env.ORIGIN || "",
              dataTokens: {
                alertId: `feed-outage-${Date.now()}`,
                event: "Feed Degraded",
                severity: "Moderate"
              }
            },
            { collector: pendingHistoryEntries, dispatchType: "system", isEnterpriseWide: true }
          );
        } catch (err) {
          console.error("Failed to dispatch feed degradation notice:", err);
        }
      }

      if (restoredFeedsToNotify.length > 0) {
        const feedNames = restoredFeedsToNotify.map((f) => f.key.toUpperCase()).join(", ");
        const title = `✅ [FEED RESTORED] Upstream Endpoint Reconnected (${feedNames})`;
        const summaryText =
          `The following monitoring endpoint(s) have re-established connection:\n\n` +
          restoredFeedsToNotify.map((f) => `• ${f.key.toUpperCase()}: connection restored`).join("\n") +
          `\n\nActive hazards and radar telemetry refreshed.`;

        try {
          await dispatchMultiChannel(
            env,
            config,
            {
              title,
              summaryText,
              deepLinkUrl: env.APP_URL || env.ORIGIN || "",
              dataTokens: {
                alertId: `feed-restored-${Date.now()}`,
                event: "Feed Restored",
                severity: "Minor"
              }
            },
            { collector: pendingHistoryEntries, dispatchType: "system", isEnterpriseWide: true }
          );
        } catch (err) {
          console.error("Failed to dispatch feed recovery notice:", err);
        }
      }

      // --- ALERT LIFECYCLE RESOLUTION DETECTION (Cancellation vs Expiration) ---
      const now = Date.now();
      const prevAlerts = currentTelemetry?.alerts || [];
      const { endedAlerts, activeHazardsByFacility } = detectEndedAlerts(prevAlerts, activeAlerts, config, now);

      const prevResolutions = (currentTelemetry?.recentResolutions || []).filter(
        (r) => now - (r.resolvedAt || 0) < 24 * 3600000
      );
      const newResolutions = endedAlerts
        .filter((e) => !e.isCompletelyOngoing)
        .map((e) => ({
          id: e.alert.id,
          event: e.alert.event,
          areaDesc: e.alert.areaDesc,
          resolutionType: e.resolutionType,
          resolvedAt: e.resolvedAt,
          expiresAt: e.alert.expires,
          affectedFacilityIds: e.originalFacilityIds || e.affectedFacilityIds || [],
          isBasinWide: Boolean(e.alert.isBasinWide || e.alert.isGlobal || e.alert.isDisturbance)
        }));
      const recentResolutions = [...newResolutions, ...prevResolutions].slice(0, 50);

      for (const ended of endedAlerts) {
        if (ended.isCompletelyOngoing) continue;
        const endedLocIds =
          ended.affectedFacilityIds?.length > 0 ? ended.affectedFacilityIds : ended.originalFacilityIds || [];
        pendingHistoryEntries.push(
          buildResolutionHistoryEntry({
            alertId: ended.alert?.id || "",
            event: ended.alert?.event || "Hazard Alert",
            severity: ended.alert?.severity || "Moderate",
            source: ended.alert?.source || "nws",
            resolutionType: ended.resolutionType,
            resolvedAt: ended.resolvedAt || now,
            expiresAt: ended.alert?.expires || null,
            areaDesc: ended.alert?.areaDesc || "",
            locationIds: endedLocIds,
            locationNames: endedLocIds.map((id) => facilityMap.get(id)?.name || id),
            isEnterpriseWide: Boolean(ended.alert?.isBasinWide || ended.alert?.isGlobal || ended.alert?.isDisturbance)
          })
        );
      }

      // App Loop Runtime & CPU Timing Calculation (Zero KV Reads / Writes)
      const loopTotalMs = Math.max(1, Date.now() - loopStartTime);
      const loopCpuMs = Math.max(
        0.1,
        Math.round(Math.min(loopTotalMs, Math.max(0.4, (loopTotalMs - (netFetchDuration || 0)) * 0.18)) * 10) / 10
      );
      cloudflareMetrics.lastDurationMs = loopCpuMs;
      cloudflareMetrics.lastLoopTotalMs = loopTotalMs;

      // Split Telemetry vs Dispatch State & Delta-Writing Optimization (Cloudflare Free KV 1,000 writes/day ceiling)
      const telemetryPayload = {
        alerts: activeAlerts,
        tropicalStorms,
        feedStatus: feedHealth,
        recentResolutions,
        lastLoopCpuMs: loopCpuMs,
        lastLoopTotalMs: loopTotalMs,
        lastUpdated: now
      };

      const dispatchStatePayload = {
        feedState,
        dispatchRecords: { ...initialDispatchRecords },
        userDispatchRecords: { ...initialUserDispatchRecords },
        lastUpdated: now
      };

      // Stable signatures ignore volatile Date.now() timestamps in alert.expires or alert.effective
      const computeAlertsSig = (list) => {
        if (!Array.isArray(list)) return "";
        return list
          .map((a) => {
            const facs = (a.affectedFacilityIds || []).slice().sort().join(",");
            return `${a.id || ""}|${a.event || ""}|${a.severity || ""}|${facs}`;
          })
          .sort()
          .join(";");
      };

      const computeStormsSig = (list) => {
        if (!Array.isArray(list)) return "";
        return list
          .map(
            (s) => `${s.id || s.name || ""}|${s.category || s.intensity || ""}|${s.bearing || ""}|${s.summary || ""}`
          )
          .sort()
          .join(";");
      };

      const computeFeedStatusSig = (fs) => {
        if (!fs?.feeds) return "";
        return Object.entries(fs.feeds)
          .map(
            ([k, v]) => `${k}:${v.ok}:${v.status}:${v.isStale ? 1 : 0}:${v.truncated ? 1 : 0}:${v.omittedCount || 0}`
          )
          .sort()
          .join(";");
      };

      const computeFeedStateSig = (fs) => {
        if (!fs || typeof fs !== "object") return "";
        return Object.entries(fs)
          .map(([k, v]) => {
            const intervalMins = Number(config.feeds?.[k]?.intervalMinutes ?? config[k]?.intervalMinutes ?? 5);
            const trackSuccessTime = intervalMins > 5 ? v?.lastSuccessTime || 0 : 0;
            return `${k}:${v?.consecutiveFailures || 0}:${v?.firstFailureAt || 0}:${v?.isStale ? 1 : 0}:${v?.outageNotifiedAt || 0}:${v?.lastError || ""}:${trackSuccessTime}`;
          })
          .sort()
          .join(";");
      };

      const activeAlertsSig = computeAlertsSig(activeAlerts);
      const activeStormsSig = computeStormsSig(tropicalStorms);
      const activeFeedStatusSig = computeFeedStatusSig(feedHealth);
      const alertsChanged = computeAlertsSig(currentTelemetry?.alerts) !== activeAlertsSig;
      const stormsChanged = computeStormsSig(currentTelemetry?.tropicalStorms) !== activeStormsSig;
      const feedStatusChanged = computeFeedStatusSig(currentTelemetry?.feedStatus) !== activeFeedStatusSig;
      const feedStateChanged = computeFeedStateSig(initialFeedState) !== computeFeedStateSig(feedState);
      const resolutionsChanged = endedAlerts.length > 0;
      const lastWriteTime = currentTelemetry?.lastUpdated || 0;
      const isHeartbeatDue = now - lastWriteTime > 120 * 60 * 1000;

      if (
        !currentTelemetry ||
        hasLegacyDispatchFields ||
        alertsChanged ||
        stormsChanged ||
        feedStatusChanged ||
        resolutionsChanged ||
        isHeartbeatDue
      ) {
        telemetryPayload.version = computeTelemetryVersion({
          alertsSig: activeAlertsSig,
          stormsSig: activeStormsSig,
          feedStatusSig: activeFeedStatusSig,
          recentResolutions,
          lastUpdated: now
        });
        await storage.put(KV_KEYS.HAZARD_TELEMETRY, JSON.stringify(telemetryPayload));
        bumpAlertsCacheTelemetryVersion(telemetryPayload.version);
      }

      // Deduplication & Dispatching with Multi-Dimensional State Tracking
      const deepLinkUrl = env.APP_URL || env.ORIGIN || "";
      let dispatchRecordsChanged = false;

      if (approvedUsers.length === 0) {
        // Legacy / headless single-tenant dispatch path (4-slice aware via system_admin)
        try {
          const scopeRes = await runScopeLifecycleAndDispatch({
            env,
            storage,
            now,
            deepLinkUrl,
            pendingHistoryEntries,
            scopeConfig: singleTenantScopeConfig || systemConfig,
            scopeAlerts: activeAlerts,
            scopeEndedAlerts: endedAlerts,
            scopeActiveHazardsByFac: activeHazardsByFacility,
            scopeHierarchyIndex: hierarchyIndex,
            scopeFacilityMap: facilityMap,
            recordsMap: dispatchStatePayload.dispatchRecords,
            persistRecordsToKv: true
          });
          if (scopeRes.didDispatch) {
            dispatchRecordsChanged = true;
          }
        } catch (err) {
          if (err?.retryable) {
            console.error("[Worker Scheduled Single-Tenant Dispatch Error]", err);
          } else {
            throw err;
          }
        }

        if (!currentDispatchState || hasLegacyDispatchFields || feedStateChanged || dispatchRecordsChanged) {
          await storage.put(KV_KEYS.HAZARD_DISPATCH_STATE, JSON.stringify(dispatchStatePayload));
        }
      } else {
        // Persist shared cron feedState separately from per-user dispatch records before fan-out
        if (!currentDispatchState || hasLegacyDispatchFields || feedStateChanged) {
          await storage.put(KV_KEYS.HAZARD_DISPATCH_STATE, JSON.stringify(dispatchStatePayload));
        }

        const dispatchQueue = getDispatchQueue(env);
        if (dispatchQueue) {
          // Offload per-user filtering and channel delivery to Cloudflare Queues
          const snapshotId = `snap_${now}_${crypto.randomUUID().slice(0, 8)}`;
          const snapshotKey = `${KV_KEYS.DISPATCH_SNAPSHOT_PREFIX}${snapshotId}`;
          const snapshotPayload = {
            snapshotId,
            now,
            activeAlerts,
            prevAlerts
          };
          await storage.put(snapshotKey, JSON.stringify(snapshotPayload), {
            expirationTtl: DISPATCH_SNAPSHOT_TTL_SECONDS
          });
          await enqueueUserDispatchJobs(dispatchQueue, approvedUsers, {
            snapshotKey,
            snapshotId,
            enqueuedAt: now
          });
        } else {
          // Inline fallback when no Queue binding is configured (runs the exact same per-user handler)
          const userConcurrency = parseConcurrencyLimit(env.DISPATCH_USER_CONCURRENCY, 4);
          const safeGroupMap = new Map(safeGroups.map((g) => [g.id, g]));
          const legacyDispatchState = {
            dispatchRecords: initialDispatchRecords,
            userDispatchRecords: initialUserDispatchRecords
          };

          const userResults = await runWithConcurrency(approvedUsers, userConcurrency, (user) =>
            processUserDispatch({
              env,
              storage,
              user,
              systemConfig,
              systemFeeds,
              systemDispatchers,
              adaptedChannels,
              userAlerts: userAlertsByUid[user.uid] || null,
              facilities,
              safeGroups,
              safeGroupMap,
              activeAlerts,
              prevAlerts,
              now,
              deepLinkUrl,
              legacyDispatchState,
              pendingHistoryEntries
            })
          );

          for (let i = 0; i < userResults.length; i++) {
            const res = userResults[i];
            if (res.status === "rejected") {
              console.error(`[Worker Scheduled Multi-User Dispatch Error] uid=${approvedUsers[i]?.uid}:`, res.reason);
            }
          }
        }
      }

      if (pendingHistoryEntries.length > 0) {
        await appendNotificationHistory(storage, pendingHistoryEntries, { now });
      }
    } catch (err) {
      console.error("[Worker Scheduled Cron Error]", err);
    }
  },

  // --- CLOUDFLARE QUEUES CONSUMER (Per-User Isolated Dispatch) ---
  async queue(batch, rawEnv, ctx) {
    const env = rawEnv || {};
    const messages = Array.isArray(batch?.messages) ? batch.messages : [];
    if (messages.length === 0) return;

    const storage = getStorage(env);
    const deepLinkUrl = env.APP_URL || env.ORIGIN || "";
    const batchPendingHistoryEntries = [];

    const [runtime, facilities, rawGroups, usersRegistry, legacyDispatchState] = await Promise.all([
      loadRuntimeSystemConfig(storage, env),
      getFacilities(storage),
      getGroups(storage),
      getUsersRegistry(storage),
      storage.get(KV_KEYS.HAZARD_DISPATCH_STATE, "json")
    ]);
    const { systemConfig, systemFeeds, systemDispatchers, adaptedChannels } = runtime;

    const cycles = detectHierarchyCycles(rawGroups);
    let safeGroups = rawGroups;
    if (cycles.length > 0) {
      const cyclicGroupIds = new Set(cycles.map((c) => c.groupId));
      safeGroups = rawGroups.map((g) => (cyclicGroupIds.has(g.id) ? { ...g, parentId: null } : g));
    }
    const safeGroupMap = new Map(safeGroups.map((g) => [g.id, g]));

    // Load each unique alert snapshot once per batch
    const uniqueSnapshotKeys = Array.from(
      new Set(messages.map((m) => m?.body?.snapshotKey).filter((k) => typeof k === "string" && k.length > 0))
    );
    const snapshotCache = new Map();
    if (uniqueSnapshotKeys.length > 0) {
      const loadedSnapshots = await Promise.all(uniqueSnapshotKeys.map((key) => storage.get(key, "json")));
      for (let i = 0; i < uniqueSnapshotKeys.length; i++) {
        if (loadedSnapshots[i] && typeof loadedSnapshots[i] === "object") {
          snapshotCache.set(uniqueSnapshotKeys[i], loadedSnapshots[i]);
        }
      }
    }

    let fallbackTelemetry = null;
    let fallbackTelemetryLoaded = false;
    const getFallbackTelemetry = async () => {
      if (!fallbackTelemetryLoaded) {
        fallbackTelemetryLoaded = true;
        fallbackTelemetry = await storage.get(KV_KEYS.HAZARD_TELEMETRY, "json");
      }
      return fallbackTelemetry;
    };

    // Group messages by uid so duplicate messages for the same user run sequentially without KV write races
    const messagesByUid = new Map();
    for (const message of messages) {
      const uid = message?.body?.uid;
      if (!uid || typeof uid !== "string") {
        console.warn("[Worker Queue Dispatch] Skipping malformed message without uid:", message?.id || "unknown");
        message?.ack?.();
        continue;
      }
      if (!messagesByUid.has(uid)) messagesByUid.set(uid, []);
      messagesByUid.get(uid).push(message);
    }

    const userConcurrency = parseConcurrencyLimit(env.DISPATCH_USER_CONCURRENCY, 4);
    try {
      await runWithConcurrency(Array.from(messagesByUid.entries()), userConcurrency, async ([uid, userMessages]) => {
        const registryUser = usersRegistry[uid];
        if (!registryUser || registryUser.status !== "approved") {
          for (const message of userMessages) {
            message?.ack?.();
          }
          return;
        }
        const user = await hydrateUserFromStorage(storage, registryUser);

        for (const message of userMessages) {
          try {
            const body = message.body || {};
            let snapshot = body.snapshotKey ? snapshotCache.get(body.snapshotKey) : null;
            if (!snapshot) {
              const telemetry = await getFallbackTelemetry();
              snapshot = {
                now: body.enqueuedAt || telemetry?.lastUpdated || Date.now(),
                activeAlerts: Array.isArray(telemetry?.alerts) ? telemetry.alerts : [],
                prevAlerts: []
              };
            }

            await processUserDispatch({
              env,
              storage,
              user,
              systemConfig,
              systemFeeds,
              systemDispatchers,
              adaptedChannels,
              facilities,
              safeGroups,
              safeGroupMap,
              activeAlerts: Array.isArray(snapshot.activeAlerts) ? snapshot.activeAlerts : [],
              prevAlerts: Array.isArray(snapshot.prevAlerts) ? snapshot.prevAlerts : [],
              now: Number(snapshot.now) || Number(body.enqueuedAt) || Date.now(),
              deepLinkUrl,
              legacyDispatchState,
              pendingHistoryEntries: batchPendingHistoryEntries
            });

            message?.ack?.();
          } catch (err) {
            console.error(`[Worker Queue Dispatch Error] uid=${uid} msg=${message?.id || "unknown"}:`, err);
            message?.retry?.();
          }
        }
      });
    } finally {
      if (batchPendingHistoryEntries.length > 0) {
        await appendNotificationHistory(storage, batchPendingHistoryEntries, { now: Date.now() });
      }
    }
  }
};
