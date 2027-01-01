// server/src/index.js
// Ponytail: Cloudflare Worker Entrypoint & API Router with embedded UI & WhatsApp Webhook.

import { listReach, sendAdminNotices } from "./admin-notices.js";
import {
  bumpAlertsCacheTelemetryVersion,
  bumpAlertsCacheWorkspaceVersion,
  computeAlertsSig,
  computeFeedStatusSig,
  computeNextAlertExpiryMs,
  computeStormsSig,
  computeTelemetryVersion,
  getAlertsCacheScope,
  getAlertsCacheVersions,
  getCachedAlertsEntry,
  setCachedAlertsEntry
} from "./alerts-cache.js";
import { AUTH_ERROR_MESSAGES, authenticateAndAuthorize, constantTimeCompare } from "./auth/gate.js";
import { parseConcurrencyLimit, runWithConcurrency } from "./concurrency.js";
import {
  buildFourSliceScopeConfig,
  buildUserEffectiveConfig,
  computeUnionIngestionConfig,
  DEFAULT_CONFIG,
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
import {
  isKeyRejection,
  parseFirebaseServiceAccount,
  sanitizeAndroidChannels,
  sendFcmTieredDeviceNotification
} from "./dispatch/fcm.js";
import {
  appendNotificationHistory,
  buildDispatchHistoryEntry,
  buildResolutionHistoryEntry,
  queryNotificationHistory,
  readNotificationHistoryEntries
} from "./dispatch/history.js";
import {
  catchUpMessage,
  choosePhones,
  clearCaughtUp,
  hasNoPhone,
  holdAlerts,
  markRefused,
  noteRefusals,
  phoneMark,
  phoneState,
  phoneSummary,
  releaseAlerts,
  settleHeld,
  WAITING_REASON
} from "./dispatch/held-alerts.js";
import { sendTelegramMessage } from "./dispatch/telegram.js";
import { cleanCountyName, isCountyCode, lookupCountyNameFromCode } from "./engine/county.js";
import {
  evaluateAlertLifecycle,
  getAirNowCategoryRank,
  getSwpcScaleRank,
  getTsunamiTierRank,
  mergeAlertRecords
} from "./engine/lifecycle.js";
import { classifyTornadoDetection, normalizeHazardType } from "./engine/physics.js";
import {
  buildHierarchyIndex,
  detectHierarchyCycles,
  formatGroupedDispatchSummary,
  validateGroupHierarchy
} from "./engine/rollup.js";
import { extractFacilityState, getFacilityCoords } from "./engine/spatial.js";
import { formatAbbreviatedTimeWindow, resolveSimulatedPeriodTimestamp } from "./engine/time.js";
import { fetchAirNowAqi } from "./feeds/airnow.js";
import { fetchAircraft, getFlightUsage, parseLookups } from "./feeds/flights.js";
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
import { isFeedResultEnvelope } from "./feeds/result.js";
import { fetchUsgsMapRiverGauges, parseViewportBbox } from "./feeds/rivers.js";
import { buildStormModelFeatures, refreshStormModels } from "./feeds/storm-models.js";
import { StormRotation } from "./feeds/storm-rotation.js";
import { isDue, START_MINUTES } from "./feeds/schedule.js";
import { fetchSpaceWeather } from "./feeds/space.js";
import { fetchSpcOutlooks } from "./feeds/spc.js";
import { fetchCoOpsMapTides } from "./feeds/tides.js";
import { fetchTsunamiAlerts } from "./feeds/tsunami.js";
import { fetchUsgsEarthquakes } from "./feeds/usgs.js";
import { fetchWpcOutlooks } from "./feeds/wpc.js";
import { ALERT_SOUND_CATALOG, ALERTING_FEED_IDS, HAZARD_CATALOG } from "./hazard-catalog.js";
import { addToInbox, appStore, buildNotice, KV_SAVE_EVERY_MS, objectStore, readHealth, recordCheck } from "./health.js";
import { buildHealthView, publicStatus } from "./health-page.js";
import { FETCH_TIMEOUTS, fetchWithTimeout } from "./http.js";
import { collectInto, newCollector, noteLeadTime, notePhones, reportFixed, reportIssue } from "./issues.js";
import { latestAppRelease } from "./mobile-release.js";
import { KV_KEYS } from "./pipeline-metadata.js";
import { newerList, objectSentLists } from "./sent-lists.js";
import { validateAwsRegion, validateOutboundHostSyntax, validateOutboundUrlSyntax } from "./security/outbound.js";
import {
  defaultUserAlerts,
  getSystemDispatchers,
  effectiveFlightSettings,
  getSystemFeeds,
  getUserAlerts,
  cleanDeviceName,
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
import { getSqliteStorageAdapter, SqliteStorageAdapter } from "./storage/sqlite.js";
import {
  cloudflareMetrics,
  fetchCloudflareAllowances,
  fetchCloudflareRuns,
  fetchLiveCloudflareUsage,
  getTelemetrySnapshot
} from "./telemetry.js";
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
  filterTropicalStormsForVisibleFacilities,
  getDefaultGroupIdForUser,
  getRootGroupIdForUser,
  getUsersRegistry,
  getVisibleFacilitiesForUser,
  hydrateUserFromStorage,
  isGroupEffectivelySilenced,
  normalizeUserRole,
  sanitizeIncomingUserPrefs,
  saveUserRecord
} from "./users.js";
import {
  askMapObjectForStorms,
  hasWeatherCheckObject,
  startWeatherCheck,
  tellObject,
  WeatherCheckObject
} from "./weather-check.js";
import {
  applyZoneLookup,
  buildNwsUserAgent,
  FACILITY_ZONE_FIELDS,
  getBoundedCacheEntry,
  getFacilityZoneStatus,
  lookupStatusOf,
  lookupZoneCodes,
  lookupZoneCodesForSave,
  resolveSubmittedZoneFields,
  retryMissingZoneCodes,
  zoneCoordKey
} from "./zones.js";

let pastTornadoesCache = { timestamp: 0, data: null };
let inflightPastTornadoesPromise = null;

export function _resetPastTornadoesCache() {
  pastTornadoesCache = { timestamp: 0, data: null };
  inflightPastTornadoesPromise = null;
}

export const MAX_GEOCODE_BATCH_SIZE = 500;
export const MAX_ZONE_RESOLVE_BATCH_SIZE = 50;
export { computeAlertsSig, computeFeedStatusSig, computeStormsSig };
export {
  COUNTY_NAME_CACHE_MAX_ENTRIES,
  getBoundedCacheEntry,
  setBoundedCacheEntry,
  ZONE_CACHE_MAX_ENTRIES,
  ZONE_CACHE_TTL_MS
} from "./zones.js";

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
    return getSqliteStorageAdapter(env.DB || env.SQLITE_DB);
  }
  if (env.HAZARD_KV) {
    return new KvStorageAdapter(env.HAZARD_KV);
  }
  if (!globalThis.__memStorage) {
    globalThis.__memStorage = new MemoryStorageAdapter();
  }
  return globalThis.__memStorage;
}

/** Stays the same between requests, unlike the adapter made for each one. */
function storageIdentity(env, storage) {
  return [env.HAZARD_STORAGE, env.DB, env.SQLITE_DB, env.HAZARD_KV].find((s) => s && typeof s === "object") || storage;
}

/** Storm map data kept between checks when there is no object to hold it. */
const keptInMemory = new WeakMap();
function keepInMemory(identity) {
  return {
    load: async () => JSON.parse(keptInMemory.get(identity) || "null"),
    save: async (value) => void keptInMemory.set(identity, JSON.stringify(value))
  };
}

function stripEphemeralAuthFlags(user) {
  if (!user || typeof user !== "object") return user;
  const { isSysAdmin: _ignoredSysAdmin, ...rest } = user;
  return rest;
}

const HSTS_HEADER_VALUE = "max-age=31536000; includeSubDomains";

export const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' https://unpkg.com https://www.gstatic.com https://apis.google.com; style-src 'self' 'unsafe-inline' https://unpkg.com; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://appleid.apple.com https://login.microsoftonline.com https://github.com https://www.facebook.com; connect-src 'self' https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.googleapis.com https://tiles.openfreemap.org https://opengeo.ncep.noaa.gov https://mapservices.weather.noaa.gov https://services.dat.noaa.gov https://www.ncei.noaa.gov https://iem.weather.im https://hazards.fema.gov https://nominatim.openstreetmap.org https://geocoding.geo.census.gov https://api.weather.gov https://photon.komoot.io https://api.telegram.org; worker-src 'self' blob:; img-src 'self' data: blob: https://*.googleusercontent.com https://basemap.nationalmap.gov https://unpkg.com https://tiles.openfreemap.org https://hazards.fema.gov; font-src 'self' data: https://unpkg.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self';"
};

export const MOBILE_AUTH_CSP = `${[
  "default-src 'self'",
  "script-src 'self' https://www.gstatic.com https://apis.google.com",
  "style-src 'self' 'unsafe-inline'",
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://appleid.apple.com https://login.microsoftonline.com https://github.com https://www.facebook.com",
  "connect-src 'self' https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.googleapis.com",
  "img-src 'self' data: https://*.googleusercontent.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join("; ")};`;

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

const utf8Encoder = new TextEncoder();

async function computePkceS256Challenge(verifier) {
  const encoded = utf8Encoder.encode(verifier);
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

export function isHttpsRequest(req, env = {}, parsedUrl = null) {
  if (!req) return false;
  if (parsedUrl && typeof parsedUrl.protocol === "string") {
    if (parsedUrl.protocol === "https:") {
      return true;
    }
  } else {
    try {
      if (new URL(req.url).protocol === "https:") {
        return true;
      }
    } catch {
      // Ignore malformed URLs
    }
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

const finalizedCorsResponses = new WeakSet();

function markCorsFinalized(res) {
  if (res) finalizedCorsResponses.add(res);
  return res;
}

export function finalizeResponseHeaders(res, req, env = {}, parsedUrl = null) {
  if (!res) return res;
  const corsAlreadyFinalized = finalizedCorsResponses.has(res);
  const apply = (headers) => {
    if (!corsAlreadyFinalized && headers.has("Access-Control-Allow-Methods")) {
      headers.delete("Access-Control-Allow-Origin");
      const corsOriginHeaders = resolveCorsOriginHeaders(env, req);
      if (corsOriginHeaders["Access-Control-Allow-Origin"]) {
        headers.set("Access-Control-Allow-Origin", corsOriginHeaders["Access-Control-Allow-Origin"]);
      }
      if (corsOriginHeaders.Vary) {
        appendVaryHeader(headers, corsOriginHeaders.Vary);
      }
    }
    if (isHttpsRequest(req, env, parsedUrl)) {
      headers.set("Strict-Transport-Security", HSTS_HEADER_VALUE);
    } else {
      headers.delete("Strict-Transport-Security");
    }
  };

  try {
    apply(res.headers);
    return markCorsFinalized(res);
  } catch {
    const clonedHeaders = new Headers(res.headers);
    apply(clonedHeaders);
    return markCorsFinalized(
      new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers: clonedHeaders
      })
    );
  }
}

export function corsHeaders(env = {}, req = null) {
  return {
    ...resolveCorsOriginHeaders(env, req),
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Key, If-None-Match",
    "Access-Control-Expose-Headers": "ETag",
    "Content-Type": "application/json",
    ...SECURITY_HEADERS
  };
}

// A forced feed sweep sends alerts too, so it must never overlap the scheduled one: both would see a new alert as
// unsent and send it twice. KV has no locks, but cron always fires on 5-minute marks, so stay clear of those instead.
const SCHEDULED_SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const FORCE_POLL_CLEAR_AFTER_MS = 60 * 1000;
const FORCE_POLL_CLEAR_BEFORE_MS = 45 * 1000;
let forcedSweepRunning = false;

/** Seconds until a forced sweep is safe to start, or 0 when it can start now. */
export function getForcePollWaitSeconds(nowMs = Date.now()) {
  const intoSlot = nowMs % SCHEDULED_SWEEP_INTERVAL_MS;
  if (intoSlot < FORCE_POLL_CLEAR_AFTER_MS) return Math.ceil((FORCE_POLL_CLEAR_AFTER_MS - intoSlot) / 1000);
  const untilNext = SCHEDULED_SWEEP_INTERVAL_MS - intoSlot;
  if (untilNext <= FORCE_POLL_CLEAR_BEFORE_MS) return Math.ceil((untilNext + FORCE_POLL_CLEAR_AFTER_MS) / 1000);
  return 0;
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

const stormRotation = new StormRotation();
const STORMS_CACHE_SECONDS = 100;

/** Shares one answer among everyone near the same Cloudflare location, so most requests don't reach the object. */
async function getStormRotation(env, ctx) {
  const cache = globalThis.caches?.default;
  const key = "https://map-data.internal/storm-rotation";
  const hit = await cache?.match(key).catch(() => null);
  if (hit) return hit.json();
  const answer = hasWeatherCheckObject(env) ? await askMapObjectForStorms(env) : await stormRotation.get();
  if (cache) {
    const saved = Response.json(answer, { headers: { "Cache-Control": `public, max-age=${STORMS_CACHE_SECONDS}` } });
    const saving = cache.put(key, saved).catch(() => {});
    if (typeof ctx?.waitUntil === "function") ctx.waitUntil(saving);
  }
  return answer;
}

const FLIGHT_SETTINGS_CACHE_MS = 60 * 1000;
let flightSettingsCache = { at: 0, storage: null, settings: null };

/** The flight source in use. Kept a minute, because flights refresh far more often than this changes. */
async function getFlightSettings(storage, env) {
  const now = Date.now();
  const store = env?.HAZARD_KV || storage;
  if (flightSettingsCache.storage !== store || now - flightSettingsCache.at > FLIGHT_SETTINGS_CACHE_MS) {
    const settings = effectiveFlightSettings((await getSystemFeeds(storage, env)).flights);
    flightSettingsCache = { at: now, storage: store, settings };
  }
  return flightSettingsCache.settings;
}

/** What browsers and phones may know about the flight source. Never includes the key. */
const describeFlightSource = (flights) => ({
  source: flights.source,
  refreshSeconds: flights.refreshSeconds,
  usage: getFlightUsage(flights.source)
});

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

async function encodePayloadWithEtag(bodyStr) {
  const bodyBytes = utf8Encoder.encode(bodyStr);
  const hashBuffer = await crypto.subtle.digest("SHA-256", bodyBytes);
  const bytes = new Uint8Array(hashBuffer);
  let hex = "";
  for (let i = 0; i < 16; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return { bodyBytes, etag: `"${hex}"` };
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
    return markCorsFinalized(new Response(null, { status: 304, headers }));
  }
  return markCorsFinalized(new Response(body, { status: 200, headers }));
}

export function scopeAlertsPayloadForUser({
  alerts = [],
  recentResolutions = [],
  tropicalStorms = [],
  user,
  facilities = [],
  groups = [],
  userAlerts = null,
  isDisabledFn = isAlertDisabledByConfig,
  getVisibleFacilities = getVisibleFacilitiesForUser
}) {
  const userWithAlerts = userAlerts ? { ...user, prefs: { ...(user.prefs || {}), ...userAlerts } } : user;
  const visibleFacs = getVisibleFacilities(userWithAlerts, facilities, groups, {
    excludeSilenced: true
  });
  const visibleFacilityIds = new Set(visibleFacs.map((f) => f.id));
  const scopedAlerts = filterAlertsForUser(
    alerts,
    userWithAlerts,
    facilities,
    groups,
    userAlerts || null,
    isDisabledFn,
    null,
    visibleFacilityIds
  );

  let scopedResolutions = recentResolutions;
  let scopedStorms = tropicalStorms;
  if (user?.role !== "admin") {
    scopedStorms = filterTropicalStormsForVisibleFacilities(tropicalStorms, visibleFacilityIds);
    scopedResolutions = (recentResolutions || [])
      .filter((r) => {
        if (!r) return false;
        if (r.isBasinWide) return true;
        return Array.isArray(r.affectedFacilityIds) && r.affectedFacilityIds.some((fid) => visibleFacilityIds.has(fid));
      })
      .map((r) => {
        const { affectedFacilityIds, ...rest } = r;
        if (Array.isArray(affectedFacilityIds)) {
          return {
            ...rest,
            affectedFacilityIds: affectedFacilityIds.filter((fid) => visibleFacilityIds.has(fid))
          };
        }
        return rest;
      });
  }

  return { alerts: scopedAlerts, recentResolutions: scopedResolutions, tropicalStorms: scopedStorms };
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
    if (!active || isAlertDisabledByConfig(active, scopeConfig)) continue;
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

function pruneDispatchRecords(records, now) {
  const pruned = {};
  for (const [k, rec] of Object.entries(records || {})) {
    if (!rec || typeof rec !== "object") continue;
    const parsedExp = rec.expiresAt ? new Date(rec.expiresAt).getTime() : 0;
    const expTs = Number.isFinite(parsedExp) ? parsedExp : 0;
    const staleAge = now - (rec.lastSentAt || rec.firstSentAt || now);
    if (staleAge < 24 * 3600 * 1000 || expTs > now - 3600 * 1000) {
      pruned[k] = rec;
    }
  }
  return pruned;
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
  saveRecordsToKv = persistRecordsToKv,
  phones = phoneState(),
  scopeUid = null
}) {
  const urgentItems = [];
  const localEndedAlerts = [...scopeEndedAlerts];
  const chosen = await choosePhones(phones, scopeConfig.channels?.push?.devices, now);
  if (chosen.devices.length > 0) {
    const push = { ...scopeConfig.channels.push, devices: chosen.devices };
    scopeConfig = { ...scopeConfig, channels: { ...scopeConfig.channels, push } };
  }
  settleHeld(phones, scopeAlerts, scopeConfig, scopeFacilityMap, now);
  const storageConcurrency = parseConcurrencyLimit(env.DISPATCH_STORAGE_CONCURRENCY, 5);

  // Per-user deduplication: suppress tsunami_gov only for facilities already covered by an active,
  // enabled NWS tsunami alert for this user (after isAlertDisabledByConfig filtering).
  const nwsTsunamiCoveredFacilities = new Set();
  for (const alert of scopeAlerts) {
    if (!alert || isAlertDisabledByConfig(alert, scopeConfig)) continue;
    if (getAlertProvider(alert) === "nws" && normalizeHazardType(alert) === "tsunami") {
      for (const fid of alert.affectedFacilityIds || []) {
        nwsTsunamiCoveredFacilities.add(fid);
      }
    }
  }

  const effectiveScopeAlerts = [];
  for (const alert of scopeAlerts) {
    if (!alert || isAlertDisabledByConfig(alert, scopeConfig)) continue;
    if (getAlertProvider(alert) === "tsunami" && nwsTsunamiCoveredFacilities.size > 0 && !alert.isBasinWide) {
      const uncoveredIds = (alert.affectedFacilityIds || []).filter((fid) => !nwsTsunamiCoveredFacilities.has(fid));
      if (uncoveredIds.length === 0) continue;
      if (uncoveredIds.length < (alert.affectedFacilityIds || []).length) {
        effectiveScopeAlerts.push({ ...alert, affectedFacilityIds: uncoveredIds });
        continue;
      }
    }
    effectiveScopeAlerts.push(alert);
  }

  const prefetchedRecords = new Map();
  if (persistRecordsToKv) {
    const missingKeysToPrefetch = new Set();

    for (const alert of effectiveScopeAlerts) {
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
        if (recordsMap[k] && recordsMap[k].status !== "resolved") break;
        if (!recordsMap[k]) missingKeysToPrefetch.add(k);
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
  const suppressedRecordAlerts = new Map();

  for (const alert of effectiveScopeAlerts) {
    const affectedIds = alert.affectedFacilityIds || [];
    if (affectedIds.length === 0 && !alert.isBasinWide) continue;

    const recordKey = `ALERT_RECORD:${alert.id}`;
    let record = recordsMap[alert.id] || (persistRecordsToKv ? (prefetchedRecords.get(alert.id) ?? null) : null);
    let matchedViaAlias = false;

    if (!record) {
      const potentialKeys = [
        alert.rawId,
        alert.productId,
        alert.seriesKey,
        ...(Array.isArray(alert.referencedIds) ? alert.referencedIds : [])
      ].filter(Boolean);
      for (const k of potentialKeys) {
        const rec = recordsMap[k] || (persistRecordsToKv ? (prefetchedRecords.get(k) ?? null) : null);
        if (rec && rec.status !== "resolved") {
          record = rec;
          matchedViaAlias = true;
          break;
        }
      }
    }

    const { dispatchItems, endedAlerts, recordMutation, suppressed } = evaluateAlertLifecycle({
      alert,
      record,
      scopeConfig,
      scopeActiveHazardsByFac,
      now,
      recordKey
    });

    for (const entry of suppressed) {
      if (entry.reason === "disturbance_quiet_hours") {
        console.log(
          `[DISTURBANCE SUPPRESSED] ${entry.alert.name} brand new notice muted during nighttime quiet hours.`
        );
      }
    }

    if (dispatchItems.length > 0) {
      urgentItems.push(...dispatchItems);
    }

    if (endedAlerts.length > 0) {
      localEndedAlerts.push(...endedAlerts);
    }

    if (recordMutation) {
      suppressedRecordWrites.set(recordKey, recordMutation);
      suppressedRecordAlerts.set(recordKey, alert);
    } else if (
      matchedViaAlias &&
      dispatchItems.length === 0 &&
      record &&
      record.status !== "resolved" &&
      getAlertProvider(alert) === "space"
    ) {
      suppressedRecordWrites.set(recordKey, { ...record });
      suppressedRecordAlerts.set(recordKey, alert);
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
      const matchReasons =
        alert.matchReasonsByFacility && typeof alert.matchReasonsByFacility === "object"
          ? alert.matchReasonsByFacility
          : Array.isArray(alert.affectedFacilities)
            ? Object.fromEntries(
                alert.affectedFacilities
                  .filter((f) => f && (f.facilityId ?? f.id) && f.matchReason)
                  .map((f) => [f.facilityId ?? f.id, f.matchReason])
              )
            : null;
      summaryLines = formatGroupedDispatchSummary(idsToFormat, scopeHierarchyIndex, scopeFacilityMap, matchReasons);
      const lines = summaryLines.split("\n");
      if (lines.length > 35) {
        summaryLines =
          lines.slice(0, 30).join("\n") +
          `\n  • ... and ${lines.length - 30} additional facilities. See FarWarn Mission Control for full roster.`;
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
      status: "active",
      resolvedAt: null,
      resolutionType: null,
      notifiedFacilityIds: allNotified,
      tornadoClassification: currentTorClass,
      prob48h: alert.prob48h !== undefined ? alert.prob48h : (record?.prob48h ?? null),
      prob7d: alert.prob7d !== undefined ? alert.prob7d : (record?.prob7d ?? null),
      genesisPercent: alert.genesisPercent !== undefined ? alert.genesisPercent : (record?.genesisPercent ?? null)
    };
    const provider = getAlertProvider(alert);
    if (provider === "airnow") {
      const aqiRank = getAirNowCategoryRank(alert) ?? getAirNowCategoryRank(record);
      if (aqiRank !== null) updatedRecord.aqiRank = aqiRank;
    } else if (provider === "space") {
      const scaleRank = getSwpcScaleRank(alert) ?? getSwpcScaleRank(record);
      if (scaleRank !== null) updatedRecord.scaleRank = scaleRank;
    } else if (provider === "tsunami") {
      const tsunamiTierRank = getTsunamiTierRank(alert) ?? getTsunamiTierRank(record);
      if (tsunamiTierRank !== null) updatedRecord.tsunamiTierRank = tsunamiTierRank;
      if (alert.event) updatedRecord.event = alert.event;
      updatedRecord.isPreliminary = Boolean(alert.isPreliminary);
    }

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

  const setAlertRecordInMap = (alert, rec) => {
    if (alert?.id) recordsMap[alert.id] = rec;
    if (alert?.rawId) recordsMap[alert.rawId] = rec;
    if (alert?.productId) recordsMap[alert.productId] = rec;
    if (alert?.seriesKey) recordsMap[alert.seriesKey] = rec;
  };

  let didDispatch = false;
  let recordsMutated = false;

  /** Sends a batch. When nobody's phone could get it, holds it for later. */
  const sendOrHold = async (items, batchType) => {
    const locationIds = Array.from(new Set(items.flatMap((i) => i.affectedFacilityIds || [])));
    const entries = [];
    const outcomes = await dispatchBatchMultiChannel(env, scopeConfig, items, deepLinkUrl, {
      collector: entries,
      scopeUid,
      locationIds,
      locationNames: locationIds.map((id) => scopeFacilityMap.get(id)?.name || id),
      now
    });
    noteRefusals(phones, outcomes, chosen.marks, now);
    await noteDelivery(scopeUid, outcomes, chosen.devices);
    const summary = classifyDispatchOutcomes(outcomes);
    const waiting = hasNoPhone(outcomes);
    const othersFailed = summary.failedChannels.some((channel) => channel !== "fcm");
    if (waiting) {
      const added = new Set(holdAlerts(phones, items, scopeFacilityMap, now));
      if (!othersFailed) {
        for (const { alert, dispatchType, affectedFacilityIds } of items.filter((i) => added.has(i.alert.id))) {
          pendingHistoryEntries.push(
            buildDispatchHistoryEntry({
              channelResults: [{ channel: "fcm", status: "suppressed", reason: WAITING_REASON }],
              alertId: alert.id,
              event: alert.event,
              severity: alert.severity,
              source: alert.source || alert.sourceFeed,
              dispatchType,
              locationIds: affectedFacilityIds,
              locationNames: (affectedFacilityIds || []).map((id) => scopeFacilityMap.get(id)?.name || id),
              areaDesc: alert.areaDesc,
              scopeUid,
              timestamp: now
            })
          );
        }
        return { held: true, summary };
      }
    }
    pendingHistoryEntries.push(...entries);
    if (summary.isTotalFailure) {
      throw new DispatchTotalFailureError(
        `All ${summary.attemptedCount} attempted notification channel(s) failed for ${batchType} batch` +
          (summary.failedChannels.length > 0 ? ` (${summary.failedChannels.join(", ")})` : ""),
        {
          batchType: batchType === "all-clear" ? "all-clear" : "active",
          attemptedCount: summary.attemptedCount,
          failedChannels: summary.failedChannels,
          scopeUid
        }
      );
    }
    releaseAlerts(phones, items);
    return { held: false, summary };
  };

  const sentActive = alertsToDispatch.length > 0 ? await sendOrHold(alertsToDispatch, "active alert") : null;
  if (sentActive?.held) {
    // Tried again at the next check, with whatever has changed by then
    for (const item of alertsToDispatch) suppressedRecordWrites.delete(item.recordKey);
  }

  if (sentActive && !sentActive.held) {
    didDispatch = true;
    if (sentActive.summary.succeededCount > 0) {
      for (const item of alertsToDispatch) if (item.dispatchType === "new") noteLeadTime(item.alert.sent);
    }

    const mergedRecordWrites = new Map();
    for (const [k, rec] of suppressedRecordWrites.entries()) {
      mergedRecordWrites.set(k, rec);
    }
    for (const item of alertsToDispatch) {
      const prev = mergedRecordWrites.get(item.recordKey);
      mergedRecordWrites.set(item.recordKey, prev ? mergeAlertRecords(prev, item.updatedRecord) : item.updatedRecord);
    }

    if (saveRecordsToKv && mergedRecordWrites.size > 0) {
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

    for (const [k, rec] of suppressedRecordWrites.entries()) {
      setAlertRecordInMap(suppressedRecordAlerts.get(k), mergedRecordWrites.get(k) || rec);
      recordsMutated = true;
    }

    for (const item of alertsToDispatch) {
      setAlertRecordInMap(item.alert, mergedRecordWrites.get(item.recordKey) || item.updatedRecord);
    }
  } else if (suppressedRecordWrites.size > 0) {
    if (saveRecordsToKv) {
      const writeEntries = Array.from(suppressedRecordWrites.entries());
      const putResults = await runWithConcurrency(writeEntries, storageConcurrency, ([k, rec]) =>
        storage.put(k, JSON.stringify(rec), { expirationTtl: 86400 })
      );
      for (let i = 0; i < putResults.length; i++) {
        if (putResults[i].status === "rejected") {
          console.error(`[ALERT_RECORD Write Error] key=${writeEntries[i]?.[0]}:`, putResults[i].reason);
        }
      }
    }
    for (const [k, rec] of suppressedRecordWrites.entries()) {
      setAlertRecordInMap(suppressedRecordAlerts.get(k), rec);
    }
    recordsMutated = true;
  }

  const cooldownSuppressedEndedIds = new Set();
  const neverNotifiedTsunamiIds = new Set();

  if (localEndedAlerts.length > 0) {
    // Unconditionally resolve every fully ended alert record before All-Clear gating and delivery,
    // skipping partial cancellations, ongoing/superseded alerts, and alerts currently held for phones.
    const resolvedKvWrites = new Map();
    for (const ended of localEndedAlerts) {
      const {
        alert,
        resolutionType,
        affectedFacilityIds,
        originalFacilityIds,
        isCompletelyOngoing,
        isPartialCancellation
      } = ended;
      if (!alert?.id || isPartialCancellation || isCompletelyOngoing || phones.held[alert.id]) continue;

      const existingRecord =
        recordsMap[alert.id] ||
        (alert.rawId ? recordsMap[alert.rawId] : null) ||
        (alert.productId ? recordsMap[alert.productId] : null) ||
        (alert.seriesKey ? recordsMap[alert.seriesKey] : null) ||
        null;

      // Nobody was told about this one, so its end must not start the AirNow quiet period
      if (!existingRecord && getAlertProvider(alert) === "airnow") continue;
      if (!existingRecord && getAlertProvider(alert) === "tsunami") {
        neverNotifiedTsunamiIds.add(alert.id);
      }

      if (existingRecord?.suppressedByCooldown) {
        cooldownSuppressedEndedIds.add(alert.id);
      }

      const keepExistingResolution = existingRecord?.status === "resolved" && Boolean(existingRecord?.resolvedAt);
      const resolvedRecord = {
        ...(existingRecord || {}),
        firstSentAt: existingRecord?.firstSentAt || (alert.sent ? new Date(alert.sent).getTime() : now),
        lastSentAt: existingRecord?.lastSentAt || now,
        expiresAt: alert.expires || existingRecord?.expiresAt || null,
        status: "resolved",
        resolvedAt: keepExistingResolution ? existingRecord.resolvedAt : now,
        resolutionType:
          keepExistingResolution && existingRecord.resolutionType ? existingRecord.resolutionType : resolutionType,
        notifiedFacilityIds:
          existingRecord?.notifiedFacilityIds !== undefined
            ? existingRecord.notifiedFacilityIds
            : Array.isArray(originalFacilityIds)
              ? originalFacilityIds
              : affectedFacilityIds || []
      };

      const endedProvider = getAlertProvider(alert);
      if (endedProvider === "airnow") {
        const aqiRank = getAirNowCategoryRank(existingRecord) ?? getAirNowCategoryRank(alert);
        if (aqiRank !== null) resolvedRecord.aqiRank = aqiRank;
      } else if (endedProvider === "space") {
        const scaleRank = getSwpcScaleRank(existingRecord) ?? getSwpcScaleRank(alert);
        if (scaleRank !== null) resolvedRecord.scaleRank = scaleRank;
      }

      setAlertRecordInMap(alert, resolvedRecord);
      recordsMutated = true;

      const aliasKeys = new Set([alert.id, alert.rawId, alert.productId, alert.seriesKey].filter(Boolean));
      for (const k of aliasKeys) {
        resolvedKvWrites.set(`${KV_KEYS.ALERT_RECORD_PREFIX}${k}`, resolvedRecord);
      }
    }

    if (saveRecordsToKv && resolvedKvWrites.size > 0) {
      const writeEntries = Array.from(resolvedKvWrites.entries());
      const putResults = await runWithConcurrency(writeEntries, storageConcurrency, ([k, rec]) =>
        storage.put(k, JSON.stringify(rec), { expirationTtl: 86400 })
      );
      for (let i = 0; i < putResults.length; i++) {
        if (putResults[i].status === "rejected") {
          console.error(`[ALERT_RECORD Resolution Write Error] key=${writeEntries[i]?.[0]}:`, putResults[i].reason);
        }
      }
    }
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

    const endedNwsTsunamiFacilities = new Set();
    for (const ended of localEndedAlerts) {
      if (
        ended?.alert &&
        !ended.isCompletelyOngoing &&
        !isAlertDisabledByConfig(ended.alert, scopeConfig) &&
        getAlertProvider(ended.alert) === "nws" &&
        normalizeHazardType(ended.alert) === "tsunami"
      ) {
        for (const fid of ended.affectedFacilityIds || []) endedNwsTsunamiFacilities.add(fid);
      }
    }

    const allClearDispatches = [];
    for (const ended of localEndedAlerts) {
      const { alert, resolutionType, affectedFacilityIds, isCompletelyOngoing, isPreliminaryCorrection } = ended;
      if (isAlertDisabledByConfig(alert, scopeConfig)) continue;
      if (!isNotificationTriggerAllowed(alert, "ended", scopeConfig)) continue;
      if (isCompletelyOngoing) continue;
      // Never sent, so it belongs in the catch-up message
      if (phones.held[alert.id]) continue;
      // Occurrence was suppressed by AirNow cooldown, so skip All-Clear
      if (cooldownSuppressedEndedIds.has(alert.id)) continue;

      const hazardKey = normalizeHazardType(alert);
      let safeSubsidedFacilityIds = (affectedFacilityIds || []).filter(
        (fid) => !newlyAlertingHazardsByFacility.get(fid)?.has(hazardKey)
      );
      if (neverNotifiedTsunamiIds.has(alert.id) && endedNwsTsunamiFacilities.size > 0) {
        safeSubsidedFacilityIds = safeSubsidedFacilityIds.filter((fid) => !endedNwsTsunamiFacilities.has(fid));
      }
      if (safeSubsidedFacilityIds.length === 0 && !alert.isBasinWide) continue;

      const isCorrection = resolutionType === "correction" || Boolean(isPreliminaryCorrection);
      const isCancelled = resolutionType === "cancelled";
      const statusLabel = isCorrection
        ? "CORRECTION — OFFICIAL BULLETIN AREA NARROWED"
        : isCancelled
          ? "CANCELLED EARLY BY ISSUING AGENCY"
          : "NATURAL EXPIRATION / ALL-CLEAR";
      const titlePrefix = isCorrection ? "ℹ️ [CORRECTION]" : isCancelled ? "🟢 [CANCELLED EARLY]" : "🟢 [ALL-CLEAR]";

      let summaryLines = "";
      if (alert.isBasinWide && safeSubsidedFacilityIds.length === 0) {
        summaryLines = `• [All Facilities - Enterprise Wide]: Hazard conditions for ${alert.event} have subsided.`;
      } else {
        summaryLines = formatGroupedDispatchSummary(safeSubsidedFacilityIds, scopeHierarchyIndex, scopeFacilityMap);
        const lines = summaryLines.split("\n");
        if (lines.length > 35) {
          summaryLines = `${lines.slice(0, 30).join("\n")}\n  • ... and ${lines.length - 30} additional facilities. Threat cleared.`;
        }
      }

      const summaryText = isCorrection
        ? `An earlier preliminary ${alert.event} notice has been corrected after receiving the official bulletin:\n\n` +
          `• Event: ${alert.event}\n` +
          `• Status: ${statusLabel}\n` +
          `• Official Area: ${alert.areaDesc || "Monitored Region"}\n\n` +
          `The following monitored facilities are outside the official warning area:\n${summaryLines}`
        : `The following hazard alert has officially ended:\n\n` +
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
        recordKey: `ALERT_RECORD:${alert.id}`
      });
    }

    if (allClearDispatches.length > 0) {
      try {
        await sendOrHold(allClearDispatches, "all-clear");
        didDispatch = true;
      } catch (err) {
        if (err?.retryable) {
          throw err;
        }
        console.error("Failed to dispatch All-Clear notifications:", err);
        reportIssue("alert_not_delivered", { subject: scopeUid || "", detail: err?.message });
      }
    }
  }

  await sendCatchUp({ env, scopeConfig, phones, chosen, pendingHistoryEntries, scopeUid, now });
  return { didDispatch, recordsMutated };
}

/** Tells someone whose phone is back what they missed: one quiet message, after any alerts that are still active. */
async function sendCatchUp({ env, scopeConfig, phones, chosen, pendingHistoryEntries, scopeUid, now }) {
  const push = scopeConfig.channels?.push;
  const devices = chosen.devices.filter((d) => d.enabled !== false && !d.notReceiving);
  if (devices.length === 0 || push?.enabled === false) return;
  const message = catchUpMessage(phones, scopeConfig.timeZone);
  const serviceAccount = parseFirebaseServiceAccount(push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT);
  if (!message || !serviceAccount) return;
  const dataTokens = {
    alertId: `catch-up-${now}`,
    event: message.title,
    headline: message.body,
    severity: "Minor",
    source: "system",
    // Installed apps keep "ended" messages quiet while they are open
    dispatchType: "ended",
    tag: "catch_up"
  };
  // Low-priority messages wait until a sleeping phone wakes, so this one lasts a day
  const tier = {
    tierKey: "subtle",
    tierConfig: {
      mode: "silent",
      soundType: "none",
      vibrate: "none",
      overrideSilent: false,
      bypassDnd: false
    },
    ttlSeconds: 24 * 60 * 60
  };
  const settled = await runWithConcurrency(devices, 5, (device) =>
    sendFcmTieredDeviceNotification(serviceAccount, device, message, dataTokens, tier)
  );
  const results = settled.map((r, i) =>
    r.status === "fulfilled" ? r.value : { success: false, token: devices[i].token, error: String(r.reason) }
  );
  const outcome = { channel: "fcm", success: results.some((r) => r.success), results };
  noteRefusals(phones, [outcome], chosen.marks, now);
  await noteDelivery(scopeUid, [outcome], chosen.devices);
  // Tried again at the next check
  if (!outcome.success) return;
  clearCaughtUp(phones);
  pendingHistoryEntries.push(
    buildDispatchHistoryEntry({
      channelResults: [outcome],
      alertId: dataTokens.alertId,
      event: message.title,
      severity: "Minor",
      source: "system",
      dispatchType: "catch-up",
      locationIds: message.facilityIds,
      batchCount: message.count,
      scopeUid,
      timestamp: now
    })
  );
}

/** Identifies someone's set of phones without keeping the phone tokens, so a replaced phone can be noticed. */
async function phonesMark(devices) {
  const tokens = (devices || [])
    .filter((d) => d?.token && d.enabled !== false)
    .map((d) => d.token)
    .sort();
  if (tokens.length === 0) return "";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tokens.join("\n")));
  return Array.from(new Uint8Array(hash).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Reports what a send says about someone's phones and about the messaging key. */
async function noteDelivery(uid, outcomes, devices = null) {
  const pushes = (outcomes || []).filter((o) => o?.channel === "fcm" && !o.skipped && !o.waiting);
  // A message to a topic says nothing about phones
  const phones = pushes.flatMap((o) => o.results || []);
  if (phones.some((r) => r.success)) reportFixed("last_phone_lost", uid || "");
  if (phones.length > 0 && phones.every((r) => r.invalidToken)) {
    reportIssue("last_phone_lost", { subject: uid || "", mark: await phonesMark(devices || phones) });
    return;
  }
  const results = pushes.flatMap((o) => o.results || [o]);
  if (results.some((r) => r.success)) {
    reportFixed("push_key_rejected");
    return;
  }
  const refusal = results.map((r) => String(r.error || "")).find(isKeyRejection);
  if (refusal) reportIssue("push_key_rejected", { detail: refusal });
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
  pendingHistoryEntries = [],
  sentLists = null
}) {
  // Load isolated per-user dispatch state key concurrently with alerts/contacts,
  // lazily migrating legacy HAZARD_DISPATCH_STATE on first read
  const userStateKey = getUserDispatchStateKey(user.uid);
  const [resolvedUserAlerts, resolvedUserContacts, savedState, objectState] = await Promise.all([
    userAlerts ? Promise.resolve(userAlerts) : getUserAlerts(storage, user.uid, user.prefs || systemConfig),
    userContacts ? Promise.resolve(userContacts) : getUserContacts(storage, user.uid, user, env, systemConfig),
    storage.get(userStateKey, "json"),
    sentLists?.load(`user:${user.uid}`)
  ]);
  const storedUserState = newerList(objectState, savedState);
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
  const phones = phoneState(storedUserState?.phones);
  const phonesBefore = JSON.stringify(phones);

  const scopeFilterAlerts = (list, filterByPreviousRecords = false) => {
    const out = [];
    for (const a of list || []) {
      if (a.isDisturbance || a.isGlobal || a.isBasinWide) {
        const prevRec = userRecords[a.id] || (a.seriesKey ? userRecords[a.seriesKey] : null);
        if (filterByPreviousRecords && (!prevRec || (prevRec.status === "resolved" && prevRec.resolvedAt !== now)))
          continue;
        const matched = (a.affectedFacilityIds || []).filter((fid) => userFacSet.has(fid));
        const scoped = { ...a, affectedFacilityIds: matched };
        if (Array.isArray(a.affectedFacilities)) {
          scoped.affectedFacilities = a.affectedFacilities.filter((f) => f && userFacSet.has(f.facilityId ?? f.id));
        }
        if (a.matchReasonsByFacility && typeof a.matchReasonsByFacility === "object") {
          const scopedReasons = {};
          for (const fid of Object.keys(a.matchReasonsByFacility)) {
            if (userFacSet.has(fid)) scopedReasons[fid] = a.matchReasonsByFacility[fid];
          }
          scoped.matchReasonsByFacility = scopedReasons;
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
      if (a.matchReasonsByFacility && typeof a.matchReasonsByFacility === "object") {
        const scopedReasons = {};
        for (const fid of Object.keys(a.matchReasonsByFacility)) {
          if (userFacSet.has(fid)) scopedReasons[fid] = a.matchReasonsByFacility[fid];
        }
        scoped.matchReasonsByFacility = scopedReasons;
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
      phones,
      scopeUid: user.uid
    });
  } catch (err) {
    if (!err?.retryable) throw err;
    dispatchError = err;
  } finally {
    notePhones(user.uid, phoneSummary(phones));
  }

  // Prune records expired >24h to keep per-user dispatch state compact
  const pruned = pruneDispatchRecords(userRecords, now);

  const recordsChanged = JSON.stringify(pruned) !== initialRecordsSnapshot;
  const phonesChanged = JSON.stringify(phones) !== phonesBefore;
  const wroteState = migratedFromLegacy || userRes.didDispatch || recordsChanged || phonesChanged;
  if (wroteState) {
    const state = { records: pruned, phones, lastUpdated: now };
    if (sentLists) await sentLists.save(`user:${user.uid}`, state);
    else await storage.put(userStateKey, JSON.stringify(state));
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

const worker = {
  async fetch(req, rawEnv, ctx) {
    const env = rawEnv || {};
    const collector = newCollector();
    try {
      return await collectInto(collector, () => worker.answerRequest(req, env, ctx));
    } finally {
      passOnIssues(env, collector.issues, ctx);
    }
  },

  async answerRequest(req, env, ctx) {
    let parsedUrl = null;
    const res = await (async () => {
      try {
        const startReqTime = Date.now();
        if (req.method === "OPTIONS") {
          return markCorsFinalized(new Response(null, { status: 204, headers: corsHeaders(env, req) }));
        }

        const url = new URL(req.url);
        parsedUrl = url;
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
          const chunk = path.endsWith(".js") && Object.hasOwn(UI_JS_CHUNKS, chunkKey) ? UI_JS_CHUNKS[chunkKey] : null;
          if (!chunk) {
            return new Response("Not Found", {
              status: 404,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                ...SECURITY_HEADERS
              }
            });
          }
          return staticAssetResponse(req, chunk.body, "application/javascript; charset=utf-8", chunk.etag, {
            "Cache-Control": "public, max-age=31536000, immutable"
          });
        }

        if (req.method === "GET" && path.startsWith("/fonts/")) {
          const fontKey = path.slice(1);
          const fontAsset =
            path.endsWith(".woff2") && Object.hasOwn(UI_FONT_ASSETS, fontKey) ? UI_FONT_ASSETS[fontKey] : null;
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
          const pipelineHtmlWithNonce = PIPELINE_EXPLORER_PAGE.replace(/<script>/gi, `<script nonce="${nonce}">`);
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

        // --- PUBLIC STATUS FOR OUTSIDE MONITORS (/api/health/status) ---
        if (path === "/api/health/status" && req.method === "GET") {
          return jsonResponse(await getPublicStatus(env), 200, env, { "Cache-Control": "public, max-age=60" });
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
          const found = await latestAppRelease(
            storage,
            storageIdentity(env, storage),
            env.GITHUB_REPO || "StripedLens/farwarn"
          );
          if (found.release) return jsonResponse(found.release, 200, env);
          return found.failed
            ? jsonResponse({ error: "release_lookup_failed", message: "GitHub can't be reached right now." }, 503, env)
            : jsonResponse({ error: "no_release", message: "No published APK release found yet." }, 404, env);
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

        // --- MOBILE MULTI-PROVIDER OAUTH BRIDGE (/auth/mobile) ---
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
  <title>FarWarn Mobile Sign-In</title>
  <style>
    *,*::before,*::after{box-sizing:border-box}
    body{margin:0;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#080e1d;color:#dde2f8;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;justify-content:space-between;-webkit-font-smoothing:antialiased}
    main{flex:1;display:flex;align-items:center;justify-content:center;padding:32px 24px}
    .card{max-width:400px;width:100%;background:#151b2b;border:1px solid rgba(68,71,72,0.35);border-radius:12px;padding:24px;text-align:left}
    header{margin-bottom:24px}
    h1{font-size:20px;line-height:28px;letter-spacing:-0.01em;font-weight:600;color:#dde2f8;margin:0 0 8px}
    #status{font-size:14px;line-height:20px;color:#c4c7c8;margin:0}
    .providers{display:flex;flex-direction:column;gap:12px}
    .btn{display:inline-flex;align-items:center;justify-content:center;gap:12px;width:100%;min-height:52px;padding:12px 16px;border-radius:8px;font-size:14px;line-height:20px;letter-spacing:0.01em;font-weight:600;cursor:pointer;text-decoration:none;transition:background-color 150ms ease,transform 100ms ease,opacity 150ms ease}
    .btn:active:not(:disabled){transform:scale(0.99)}
    .btn:focus-visible{outline:2px solid rgba(255,255,255,0.45);outline-offset:2px}
    .btn:disabled{opacity:0.55;cursor:not-allowed}
    .btn svg{width:20px;height:20px;flex-shrink:0}
    .btn-google{background:#ffffff;color:#2f3131;border:none}
    .btn-google:hover:not(:disabled){background:#e2e2e2}
    .btn-provider{background:#242a3a;color:#dde2f8;border:1px solid rgba(68,71,72,0.35)}
    .coming-soon{display:flex;flex-direction:column;gap:12px;margin-top:12px}
    .coming-soon h2{font-size:12px;line-height:16px;font-weight:600;color:#c4c7c8;margin:0}
    .coming-soon .btn svg{filter:grayscale(1)}
    .btn-return{background:#2563eb;color:#ffffff;border:none;margin-top:16px;display:none}
    .btn-return:hover{background:#1d4ed8}
    .err{color:#ffb4ab;font-size:13px;line-height:18px;margin-top:16px;display:none;text-align:left;background:#2b1115;border:1px solid rgba(255,180,171,0.25);padding:10px 12px;border-radius:8px}
    .ok{color:#34d399;font-size:13px;line-height:18px;margin-top:16px;display:none;text-align:center}
    .pkce-note{border-top:1px solid rgba(68,71,72,0.25);margin-top:24px;padding-top:16px;text-align:center}
    .pkce-note p{font-size:12px;line-height:16px;color:#c4c7c8;margin:0}
    footer{width:100%;display:flex;justify-content:center;align-items:center;padding:16px 24px}
    footer p{font-size:12px;line-height:16px;color:#c4c7c8;margin:0}
  </style>
</head>
<body>
  <main>
    <section class="card">
      <header>
        <h1>FarWarn Mobile Sign-In</h1>
        <p id="status">Sign in with your authorized Google account to connect the mobile app.</p>
      </header>
      <div id="providerList" class="providers" role="group" aria-label="Sign-in providers">
        <button id="signInBtn" class="btn btn-google" data-provider="google" type="button">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          <span>Continue with Google</span>
        </button>
        <div class="coming-soon" role="group" aria-labelledby="comingSoonHeading">
          <h2 id="comingSoonHeading">Coming Soon</h2>
          <button class="btn btn-provider" data-coming-soon="microsoft" type="button" disabled>
            <svg aria-hidden="true" viewBox="0 0 21 21">
              <rect fill="#F25022" height="9" width="9" x="1" y="1"/>
              <rect fill="#7FBA00" height="9" width="9" x="11" y="1"/>
              <rect fill="#00A4EF" height="9" width="9" x="1" y="11"/>
              <rect fill="#FFB900" height="9" width="9" x="11" y="11"/>
            </svg>
            <span>Continue with Microsoft</span>
          </button>
          <button class="btn btn-provider" data-coming-soon="apple" type="button" disabled>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
            </svg>
            <span>Continue with Apple</span>
          </button>
          <button class="btn btn-provider" data-coming-soon="github" type="button" disabled>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
              <path clip-rule="evenodd" fill-rule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
            </svg>
            <span>Continue with GitHub</span>
          </button>
          <button class="btn btn-provider" data-coming-soon="facebook" type="button" disabled>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" fill="#1877F2"/>
            </svg>
            <span>Continue with Facebook</span>
          </button>
        </div>
      </div>
      <a id="returnBtn" class="btn btn-return" href="#">Return to FarWarn App</a>
      <div id="okBox" class="ok"></div>
      <div id="errBox" class="err"></div>
      <div class="pkce-note">
        <p>Secured with PKCE &middot; Returns automatically to FarWarn</p>
      </div>
    </section>
  </main>
  <footer>
    <p>FarWarn Mission Control</p>
  </footer>
  <script type="module" nonce="${nonce}">
    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import {
      getAuth,
      GoogleAuthProvider,
      OAuthProvider,
      GithubAuthProvider,
      FacebookAuthProvider,
      signInWithPopup,
      signInWithRedirect,
      getRedirectResult
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

    const fbConfig = ${fbConfigJson};
    const statusEl = document.getElementById("status");
    const errBox = document.getElementById("errBox");
    const okBox = document.getElementById("okBox");
    const providerList = document.getElementById("providerList");
    const providerButtons = Array.from(document.querySelectorAll("[data-provider]"));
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

    function setButtonsDisabled(disabled) {
      for (const btn of providerButtons) {
        btn.disabled = disabled;
      }
    }

    function showErr(msg) {
      errBox.textContent = msg;
      errBox.style.display = "block";
    }

    function buildOAuthProvider(providerKey) {
      const key = String(providerKey || "google").toLowerCase();
      if (key === "google") {
        const p = new GoogleAuthProvider();
        p.setCustomParameters({ prompt: "select_account" });
        return p;
      }
      if (key === "microsoft") {
        const p = new OAuthProvider("microsoft.com");
        p.setCustomParameters({ prompt: "select_account" });
        return p;
      }
      if (key === "apple") {
        const p = new OAuthProvider("apple.com");
        p.addScope("email");
        p.addScope("name");
        return p;
      }
      if (key === "github") {
        const p = new GithubAuthProvider();
        p.addScope("user:email");
        return p;
      }
      if (key === "facebook") {
        const p = new FacebookAuthProvider();
        p.addScope("email");
        return p;
      }
      throw new Error("Unsupported OAuth provider: " + providerKey);
    }

    async function completeWithUser(user) {
      try {
        if (!hasValidPkce) {
          showErr(${JSON.stringify(AUTH_ERROR_MESSAGES.mobileSessionInvalid)});
          statusEl.textContent = "Sign-in session invalid.";
          setButtonsDisabled(false);
          return;
        }
        statusEl.textContent = "Verifying authorization with Mission Control...";
        const idToken = await user.getIdToken(true);
        const meRes = await fetch("/api/me", { headers: { Authorization: "Bearer " + idToken } });
        const meData = await meRes.json().catch(() => ({}));
        if (!meRes.ok) {
          showErr(meData.message || ("Access denied (" + meRes.status + ")"));
          statusEl.textContent = "Authorization failed.";
          setButtonsDisabled(false);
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
          setButtonsDisabled(false);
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
        providerList.style.display = "none";
        returnBtn.href = appLink;
        returnBtn.style.display = "inline-flex";
        window.location.href = appLink;
      } catch (e) {
        showErr(e?.message || String(e));
        setButtonsDisabled(false);
      }
    }

    if (!fbConfig.apiKey || !fbConfig.projectId) {
      showErr(${JSON.stringify(AUTH_ERROR_MESSAGES.mobileGoogleNotConfigured)});
      setButtonsDisabled(true);
    } else if (!hasValidPkce) {
      showErr(${JSON.stringify(AUTH_ERROR_MESSAGES.mobileSessionInvalid)});
      setButtonsDisabled(true);
    } else {
      const app = initializeApp(fbConfig);
      const auth = getAuth(app);

      getRedirectResult(auth).then((res) => {
        if (res && res.user) {
          setButtonsDisabled(true);
          completeWithUser(res.user);
        }
      }).catch((e) => {
        showErr(e?.message || String(e));
        setButtonsDisabled(false);
      });

      for (const btn of providerButtons) {
        btn.addEventListener("click", async () => {
          errBox.style.display = "none";
          setButtonsDisabled(true);
          let provider;
          try {
            provider = buildOAuthProvider(btn.dataset.provider);
          } catch (e) {
            showErr(e?.message || String(e));
            setButtonsDisabled(false);
            return;
          }
          try {
            const res = await signInWithPopup(auth, provider);
            if (res && res.user) {
              await completeWithUser(res.user);
            } else {
              setButtonsDisabled(false);
            }
          } catch (e) {
            if (e?.code === "auth/popup-blocked" || e?.code === "auth/operation-not-supported-in-this-environment") {
              await signInWithRedirect(auth, provider);
            } else {
              showErr(e?.message || String(e));
              setButtonsDisabled(false);
            }
          }
        });
      }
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
  <title>FarWarn Mission Control — Return to App</title>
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
    <h1>Returning to FarWarn</h1>
    <p>${hasParams ? "Sign-in complete. Tap the button below if the app does not open automatically." : "Missing sign-in parameters. Please start sign-in again from the FarWarn app."}</p>
    ${hasParams ? `<a id="openAppBtn" class="btn" href="${escapedDeepLink}">Open FarWarn App</a>` : ""}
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
            return jsonResponse(
              { error: "bad_request", message: AUTH_ERROR_MESSAGES.mobileBadRequest },
              400,
              env,
              noStoreHeaders
            );
          }
          const code = typeof body.code === "string" ? body.code.trim() : "";
          const codeVerifier = typeof body.code_verifier === "string" ? body.code_verifier.trim() : "";
          const providedState = typeof body.state === "string" ? body.state.trim() : "";

          if (!code || !isValidPkceVerifier(codeVerifier)) {
            console.warn(
              "[auth/mobile/exchange] Rejected request: missing authorization code or invalid PKCE code_verifier"
            );
            return jsonResponse(
              { error: "invalid_grant", message: AUTH_ERROR_MESSAGES.mobileHandshakeFailed },
              400,
              env,
              noStoreHeaders
            );
          }

          if (inFlightMobileAuthCodes.has(code)) {
            return jsonResponse(
              { error: "invalid_grant", message: AUTH_ERROR_MESSAGES.mobileCodeInFlight },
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
                { error: "invalid_grant", message: AUTH_ERROR_MESSAGES.mobileCodeUsedOrInvalid },
                400,
                env,
                noStoreHeaders
              );
            }

            if (!record.expiresAt || Date.now() > Number(record.expiresAt)) {
              await storage.delete(key);
              return jsonResponse(
                { error: "expired_code", message: AUTH_ERROR_MESSAGES.mobileCodeExpired },
                400,
                env,
                noStoreHeaders
              );
            }

            if (providedState && !constantTimeCompare(providedState, String(record.state || ""))) {
              console.warn("[auth/mobile/exchange] Rejected request: OAuth state mismatch");
              return jsonResponse(
                { error: "invalid_state", message: AUTH_ERROR_MESSAGES.mobileStateMismatch },
                400,
                env,
                noStoreHeaders
              );
            }

            const expectedChallenge = await computePkceS256Challenge(codeVerifier);
            if (!constantTimeCompare(expectedChallenge, String(record.codeChallenge || ""))) {
              console.warn("[auth/mobile/exchange] Rejected request: PKCE code_verifier verification failed");
              return jsonResponse(
                { error: "invalid_grant", message: AUTH_ERROR_MESSAGES.mobileVerifierFailed },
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

        // Every page and file was answered above, so anything else outside /api/ doesn't exist. Bots often ask for these.
        if (!path.startsWith("/api/")) {
          return jsonResponse({ error: "not_found" }, 404, env);
        }

        // --- AUTHENTICATION & APPROVAL GATE ---
        const authResult = await authenticateAndAuthorize(req, env, storage, ctx);

        // If unauthorized or pending approval, block all data endpoints
        if (!authResult.ok) {
          return jsonResponse({ error: authResult.error, message: authResult.message }, authResult.status, env);
        }

        const currentUser = {
          ...authResult.user,
          role: normalizeUserRole(authResult.user.role)
        };

        // --- LIVE ADS-B FLIGHT TRACKING PROXY (/api/flights) ---
        // Signed-in viewers share answers from one flight source (kept in memory, limited per user, 0 KV writes)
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
          if (hasPoint && (Number.isNaN(lat) || Number.isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)) {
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
            const flights = await getFlightSettings(storage, env);
            const result = await fetchAircraft({
              lat,
              lon,
              radiusNm: Number(url.searchParams.get("radius")) || 250,
              lookups,
              ...flights
            });
            return jsonResponse(
              { ...result, ...describeFlightSource(flights), fetchedAt: new Date().toISOString() },
              200,
              env
            );
          } catch (err) {
            if (err?.code === "flight_limit") {
              return jsonResponse({ error: err.code, message: err.message, retryAfter: err.retryAfter }, 429, env, {
                "Retry-After": String(err.retryAfter)
              });
            }
            return jsonResponse({ error: "upstream_unavailable", message: err.message }, 502, env);
          }
        }

        // --- FLIGHT SOURCE IN USE, FOR THE MAP (/api/map/settings) ---
        if (path === "/api/map/settings" && req.method === "GET") {
          return jsonResponse({ flights: describeFlightSource(await getFlightSettings(storage, env)) }, 200, env);
        }

        // --- LIVE ROTATING STORMS FROM NOAA PROBSEVERE (/api/map/storms) ---
        if (path === "/api/map/storms" && req.method === "GET") {
          try {
            return jsonResponse({ provider: "probsevere", ...(await getStormRotation(env, ctx)) }, 200, env);
          } catch (err) {
            console.error("Failed to load rotating storms:", err);
            reportIssue("map_error", { detail: err?.message });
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

        // --- ADMINISTRATOR HEALTH PAGE (/api/admin/health) ---
        if (path === "/api/admin/health" && req.method === "GET") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin access required." }, 403, env);
          }
          return jsonResponse(await getHealthPage(env), 200, env, { "Cache-Control": "no-store" });
        }

        // --- TELEMETRY STATS & CLOUDFLARE METERED LIMITS (/api/telemetry/stats) ---
        if (path === "/api/telemetry/stats" && req.method === "GET") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin access required." }, 403, env);
          }
          const [liveUsage, runs] = await Promise.all([fetchLiveCloudflareUsage(env), fetchCloudflareRuns(env)]);
          const storageMode =
            storage instanceof SqliteStorageAdapter ? "sqlite" : storage instanceof KvStorageAdapter ? "kv" : "memory";
          return jsonResponse(getTelemetrySnapshot(liveUsage, { storageMode, runs }), 200, env);
        }

        // --- ISSUE SINGLE-USE MOBILE PKCE AUTHORIZATION CODE (/api/auth/mobile/code) ---
        if (path === "/api/auth/mobile/code" && req.method === "POST") {
          const noStoreHeaders = { "Cache-Control": "no-store", Pragma: "no-cache" };
          const authHeader = req.headers.get("authorization") || "";
          const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
          const bearerToken = bearerMatch ? bearerMatch[1].trim() : "";
          if (!bearerToken) {
            return jsonResponse(
              { error: "missing_bearer_token", message: AUTH_ERROR_MESSAGES.mobileSetupSignInRequired },
              400,
              env,
              noStoreHeaders
            );
          }

          const body = await req.json().catch(() => null);
          if (!body || typeof body !== "object") {
            return jsonResponse(
              { error: "bad_request", message: AUTH_ERROR_MESSAGES.mobileBadRequest },
              400,
              env,
              noStoreHeaders
            );
          }

          const codeChallenge = typeof body.code_challenge === "string" ? body.code_challenge.trim() : "";
          const codeChallengeMethod =
            typeof body.code_challenge_method === "string" ? body.code_challenge_method.trim() : "";
          const state = typeof body.state === "string" ? body.state.trim() : "";
          const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";

          if (codeChallengeMethod !== "S256" || !isValidPkceChallenge(codeChallenge)) {
            console.warn("[auth/mobile/code] Rejected request: invalid S256 PKCE code_challenge");
            return jsonResponse(
              { error: "invalid_request", message: AUTH_ERROR_MESSAGES.mobileSetupInvalid },
              400,
              env,
              noStoreHeaders
            );
          }
          if (!isValidOAuthState(state)) {
            console.warn("[auth/mobile/code] Rejected request: invalid OAuth state parameter");
            return jsonResponse(
              { error: "invalid_request", message: AUTH_ERROR_MESSAGES.mobileSetupInvalid },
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

        // --- CANONICAL 10-FEED HAZARD CATALOG (/api/catalog/hazards) ---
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
          if (req.method === "PUT" || req.method === "POST" || req.method === "PATCH") {
            const body = await req.json().catch(() => ({}));
            const baseUser = uid !== "system_admin" ? stripEphemeralAuthFlags(currentUser) : null;
            const saved = await saveUserAlerts(storage, uid, body.alerts || body, baseUser?.prefs || null, {
              mergePatch: req.method === "PATCH"
            });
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
            return jsonResponse({ contacts: await showRefused(env, uid, contacts), dispatcherAvailability }, 200, env);
          }
          if (req.method === "PUT" || req.method === "POST" || req.method === "PATCH") {
            const body = await req.json().catch(() => ({}));
            const saved = await saveUserContacts(storage, uid, body.contacts || body, currentUser, {
              mergePatch: req.method === "PATCH"
            });
            return jsonResponse(
              { success: true, contacts: await showRefused(env, uid, saved), dispatcherAvailability },
              200,
              env
            );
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
          const userRec = uid !== "system_admin" ? stripEphemeralAuthFlags(currentUser) : null;
          const [runtime, contacts] = await Promise.all([
            loadRuntimeSystemConfig(storage, env),
            getUserContacts(storage, uid, currentUser, env)
          ]);
          const userAlerts =
            method === "push" ? await getUserAlerts(storage, uid, userRec?.prefs || runtime.systemConfig) : null;
          const testRes = await testUserContactMethod(method, {
            env,
            currentUser,
            runtimeConfig: runtime.systemConfig,
            contacts,
            userAlerts,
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
          if (req.method === "PUT" || req.method === "POST" || req.method === "PATCH") {
            const body = await req.json().catch(() => ({}));
            const saved = await saveSystemFeeds(storage, body, env, { mergePatch: req.method === "PATCH" });
            flightSettingsCache.at = 0;
            return jsonResponse({ success: true, feeds: redactSystemFeedsForResponse(saved, env) }, 200, env);
          }
        }

        // Makes one real request with the saved key, which also shows this month's use
        if (path === "/api/admin/flights/test" && req.method === "POST") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const rateLimit = checkAndRecordFlightRateLimit(currentUser.uid || currentUser.email || "admin");
          if (!rateLimit.allowed) {
            return jsonResponse({ error: "rate_limited", retryAfter: rateLimit.retryAfter }, 429, env, {
              "Retry-After": String(rateLimit.retryAfter)
            });
          }
          const flights = effectiveFlightSettings((await getSystemFeeds(storage, env)).flights);
          try {
            await fetchAircraft({ lat: 39, lon: -77, radiusNm: 25, ...flights, refreshSeconds: 1 });
            return jsonResponse({ success: true, ...describeFlightSource(flights) }, 200, env);
          } catch (err) {
            return jsonResponse({ success: false, ...describeFlightSource(flights), message: err.message }, 200, env);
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

        if (path === "/api/admin/feeds/poll" && req.method === "POST") {
          if (currentUser.role !== "admin") {
            return jsonResponse({ error: "forbidden", message: "Admin role required" }, 403, env);
          }
          const waitSeconds = forcedSweepRunning ? 30 : getForcePollWaitSeconds();
          if (waitSeconds > 0) {
            return jsonResponse(
              {
                success: false,
                status: "error",
                error: "sweep_in_progress",
                message: `A feed check is running or about to start. Try again in ${waitSeconds}s.`,
                retryAfter: waitSeconds
              },
              429,
              env,
              { "Retry-After": String(waitSeconds) }
            );
          }
          const rateLimitUserKey = currentUser.uid || currentUser.email || "admin";
          const rateLimit = await checkAndRecordChannelTestRateLimit(
            storage,
            rateLimitUserKey,
            Date.now(),
            KV_KEYS.FEED_POLL_RL_PREFIX,
            CHANNEL_TEST_RATE_LIMIT_MAX
          );
          if (!rateLimit.allowed) {
            return jsonResponse(
              {
                success: false,
                status: "error",
                error: "rate_limited",
                message: `Too many force-poll requests. Please wait ${rateLimit.retryAfter}s before retrying.`,
                retryAfter: rateLimit.retryAfter
              },
              429,
              env,
              { "Retry-After": String(rateLimit.retryAfter) }
            );
          }
          forcedSweepRunning = true;
          let check;
          try {
            check = await worker.scheduled({ forcePoll: true }, env, ctx);
          } finally {
            forcedSweepRunning = false;
          }
          if (check?.status === "busy") {
            return jsonResponse(
              {
                success: false,
                status: "error",
                error: "sweep_in_progress",
                message: "A feed check is already running. Try again in 30s.",
                retryAfter: 30
              },
              429,
              env,
              { "Retry-After": "30" }
            );
          }
          // The object can't clear this Worker's cached /api/alerts answers
          bumpAlertsCacheTelemetryVersion();
          // KV can take a minute to show the object's save here, so prefer the status it returned
          const rawFeedStatus =
            check?.result?.feedStatus || (await storage.get(KV_KEYS.HAZARD_TELEMETRY, "json"))?.feedStatus;
          const feedStatus = normalizeFeedStatus(rawFeedStatus || null);
          const polledAt = feedStatus?.lastRun || new Date().toISOString();
          return jsonResponse({ success: true, feedStatus, polledAt }, 200, env);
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
          if (req.method === "PUT" || req.method === "POST" || req.method === "PATCH") {
            const body = await req.json().catch(() => ({}));
            const saved = await saveSystemDispatchers(storage, body, { mergePatch: req.method === "PATCH" });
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
          // Older app versions send only one name. Newer ones also send the name chosen on the phone.
          const chosenName = cleanDeviceName(body.name);
          const contacts = await getUserContacts(storage, uid, currentUser);
          const everRefused = (await loadPhones(env))?.[uid]?.refused;
          const existing = await markRefused(contacts.devices, everRefused);
          const marks = new Map();
          for (const d of existing) if (d?.token) marks.set(d.token, await phoneMark(d.token));
          // The app can ask Google for a new registration when this one was refused
          const refused = existing.some((d) => d?.token === token && d.notReceiving);
          // A phone that comes back with a new registration replaces its old entry, even one it just registered again
          const isOldEntry = (d) =>
            everRefused?.[marks.get(d.token)] &&
            d.platform === platform &&
            (d.deviceName === deviceName || (chosenName && d.deviceName === chosenName));
          const previous = existing.find((d) => d?.token === token) || existing.find((d) => d?.token && isOldEntry(d));
          // The saved name wins, as it may have been changed on the website. The phone's own is used for a new entry,
          // and once for one saved by an older app version, which registered the chosen name as the device's.
          const name = !previous || previous.deviceName === chosenName ? previous?.name || chosenName : previous.name;
          const entry = { token, platform, deviceName, updatedAt: new Date().toISOString() };
          if (name && name !== deviceName) entry.name = name;
          if (previous?.enabled === false) entry.enabled = false;
          if (platform === "android") {
            const incomingChannels = sanitizeAndroidChannels(body.androidChannels);
            const preservedChannels =
              body.androidChannels === undefined ? sanitizeAndroidChannels(previous?.androidChannels) : null;
            const resolvedChannels = incomingChannels || preservedChannels;
            if (resolvedChannels) entry.androidChannels = resolvedChannels;
          }
          const filtered = existing
            .filter((d) => d && d.token !== token && !isOldEntry(d))
            .map(({ notReceiving: _shownOnly, ...d }) => d);
          filtered.unshift(entry);
          const nextDevices = filtered.slice(0, 15);
          const saved = await saveUserContacts(storage, uid, { ...contacts, devices: nextDevices }, currentUser, {
            allowDevicesUpdate: true
          });
          // An empty name tells the app it was cleared on the website
          const device = { ...entry, name: entry.name || "" };
          return jsonResponse({ success: true, device, count: saved.devices.length, refused }, 200, env);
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

          // A refused phone that got the test works again, so alerts needn't wait for tomorrow's try
          const worked = new Set(devices.filter((_, i) => results[i].success).map((d) => d.token));
          const shown = await showRefused(env, uid, { devices });
          if (shown.devices.some((d) => d.notReceiving && worked.has(d.token))) {
            const updatedAt = new Date().toISOString();
            const nextDevices = devices
              .filter((d) => d && !invalidTokens.has(d.token))
              .map((d) => (worked.has(d.token) ? { ...d, updatedAt } : d));
            await saveUserContacts(storage, uid, { ...contacts, devices: nextDevices }, currentUser, {
              allowDevicesUpdate: true
            });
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
          const hasEnabled = body?.enabled !== undefined;
          const hasName = body?.name !== undefined;
          if (
            !body ||
            typeof body !== "object" ||
            (!hasEnabled && !hasName) ||
            (hasEnabled && typeof body.enabled !== "boolean") ||
            (hasName && typeof body.name !== "string")
          ) {
            return jsonResponse(
              { error: "invalid_payload", message: "Send a boolean 'enabled', a text 'name', or both." },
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

          const updatedDevice = { ...currentDevices[idx] };
          if (hasEnabled) {
            updatedDevice.enabled = body.enabled;
            updatedDevice.updatedAt = new Date().toISOString();
          }
          // Renaming leaves updatedAt alone: it says when the phone last connected
          if (hasName) {
            const name = cleanDeviceName(body.name);
            if (name && name !== updatedDevice.deviceName) updatedDevice.name = name;
            else delete updatedDevice.name;
          }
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
            let storms = telemetry.tropicalStorms || [];
            let recentResolutions = telemetry.recentResolutions || [];

            if (!currentUser.isSysAdmin && currentUser.uid !== "system_admin") {
              const [{ facilities, groups }, userAlerts] = await Promise.all([
                loadWorkspace({ repair: false, includeRegistry: false }),
                getUserAlerts(storage, currentUser.uid, currentUser.prefs || null)
              ]);
              const scoped = scopeAlertsPayloadForUser({
                alerts: unexpiredAlerts,
                recentResolutions,
                tropicalStorms: storms,
                user: currentUser,
                facilities,
                groups,
                userAlerts,
                isDisabledFn: isAlertDisabledByConfig
              });
              unexpiredAlerts = scoped.alerts;
              recentResolutions = scoped.recentResolutions;
              storms = scoped.tropicalStorms;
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
            const { bodyBytes, etag } = await encodePayloadWithEtag(body);
            const versions = getAlertsCacheVersions();
            if (versions.telemetryRevision === startTelemetryRevision) {
              setCachedAlertsEntry(env, scope, {
                body: bodyBytes,
                etag,
                telemetryVersion: telemetry.version ?? String(telemetry.lastUpdated ?? "telemetry"),
                telemetryRevision: startTelemetryRevision,
                workspaceRevision: versions.workspaceRevision,
                nextExpiryMs: computeNextAlertExpiryMs(unexpiredAlerts),
                cachedAt: now
              });
            }
            return conditionalCachedResponse(req, bodyBytes, etag, env);
          }
          // Backward compatibility fallback for legacy keys
          const rawActiveAlerts = (await storage.get("ACTIVE_ALERTS", "json")) || [];
          let storms = (await storage.get("ACTIVE_TROPICAL_STORMS", "json")) || [];
          const feedStatus = normalizeFeedStatus((await storage.get("FEED_STATUS", "json")) || null);
          let activeAlerts = rawActiveAlerts.filter((a) => !a.expires || new Date(a.expires).getTime() > now);
          if (!currentUser.isSysAdmin && currentUser.uid !== "system_admin") {
            const { facilities, groups } = await loadWorkspace({ repair: false, includeRegistry: false });
            activeAlerts = filterAlertsForUser(activeAlerts, currentUser, facilities, groups, null, null);
            if (currentUser.role !== "admin") {
              const visibleFacs = getVisibleFacilitiesForUser(currentUser, facilities, groups, {
                excludeSilenced: true
              });
              const visibleSet = new Set(visibleFacs.map((f) => f.id));
              storms = filterTropicalStormsForVisibleFacilities(storms, visibleSet);
            }
          }
          const legacyBody = JSON.stringify({ alerts: activeAlerts, tropicalStorms: storms, feedStatus });
          const { bodyBytes: legacyBodyBytes, etag: legacyEtag } = await encodePayloadWithEtag(legacyBody);
          const versions = getAlertsCacheVersions();
          if (versions.telemetryRevision === startTelemetryRevision) {
            setCachedAlertsEntry(env, scope, {
              body: legacyBodyBytes,
              etag: legacyEtag,
              telemetryVersion: "legacy",
              telemetryRevision: startTelemetryRevision,
              workspaceRevision: versions.workspaceRevision,
              nextExpiryMs: computeNextAlertExpiryMs(activeAlerts),
              cachedAt: now
            });
          }
          return conditionalCachedResponse(req, legacyBodyBytes, legacyEtag, env);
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
                const res = await fetchTsunamiAlerts(config, facilities, env);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "ipaws") {
                const res = await fetchIpawsAlerts(env, config, facilities);
                records = Array.isArray(res) ? res : res.items || [];
              } else if (provider === "flights") {
                let centerLat = 33.8,
                  centerLon = -81.0;
                if (facilities.length > 0) {
                  centerLat = Number(facilities[0].lat || 33.8);
                  centerLon = Number(facilities[0].lon || -81.0);
                }
                const res = await fetchAircraft({
                  lat: centerLat,
                  lon: centerLon,
                  radiusNm: 60,
                  ...(await getFlightSettings(storage, env))
                });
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
                records = filterTropicalStormsForVisibleFacilities(rawStorms, visibleSet);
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
          const parsedHours = parseInt(url.searchParams.get("hours"), 10);
          const hoursParam = !Number.isNaN(parsedHours) ? Math.max(1, Math.min(72, parsedHours)) : 72;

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
            reportIssue("map_error", { detail: err?.message });
            if (pastTornadoesCache.data) {
              return jsonResponse(pastTornadoesCache.data, 200, env);
            }
            return jsonResponse({ success: false, error: err.message, features: [] }, 502, env);
          }
        }

        // --- HURRICANE MODEL TRACKS FROM THE NATIONAL HURRICANE CENTER (/api/storms/spaghetti) ---
        if (path === "/api/storms/spaghetti" && req.method === "GET") {
          const now = Date.now();
          const wanted = (url.searchParams.get("storm") || "").toUpperCase().trim();
          const [telemetry, saved] = await Promise.all([
            storage.get(KV_KEYS.HAZARD_TELEMETRY, "json"),
            storage.get(KV_KEYS.STORM_MODELS, "json")
          ]);
          const storms = (telemetry?.tropicalStorms || []).filter(
            (s) => !s.isDisturbance && (!wanted || `${s.id || ""}\n${s.name || ""}`.toUpperCase().includes(wanted))
          );
          return jsonResponse(
            {
              type: "FeatureCollection",
              provider: "nhc",
              endpoint: "/api/storms/spaghetti",
              generatedAt: new Date(now).toISOString(),
              stormCount: storms.length,
              features: buildStormModelFeatures(storms, saved, now)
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
            reportIssue("map_error", { detail: err?.message });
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
            reportIssue("map_error", { detail: err?.message });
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
            reportIssue("map_error", { detail: err?.message });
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
            reportIssue("map_error", { detail: err?.message });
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
                zoneCodesStatus: getFacilityZoneStatus({ ...f, countyFips }),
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
            let { facilities: currentFacilities, groups: currentGroups } = await loadWorkspace();

            // Look up missing or outdated NWS codes first, then reload so the network wait
            // does not widen the window for overwriting someone else's save.
            const canEditFacility = (existing) =>
              !existing || currentUser.isSysAdmin || existing.ownerUid === currentUser.uid;
            const currentById = new Map(currentFacilities.map((f) => [f.id, f]));
            const coordsToLookUp = [];
            for (const f of incoming) {
              if (!f || typeof f !== "object" || !f.id) continue;
              const existing = currentById.get(f.id) || null;
              const coords = getFacilityCoords(f) || (existing ? getFacilityCoords(existing) : null);
              if (!coords || !canEditFacility(existing)) continue;
              const planned = resolveSubmittedZoneFields(f, existing, coords);
              const isKnownUnavailable = planned.zoneCodesStatus === "unavailable";
              if (planned.zoneCodesStatus === "pending" || (planned.moved && !planned.county && !isKnownUnavailable)) {
                coordsToLookUp.push(coords);
              }
            }
            let zoneLookups = new Map();
            if (coordsToLookUp.length > 0) {
              zoneLookups = await lookupZoneCodesForSave(coordsToLookUp, {
                userAgent: buildNwsUserAgent(await getConfig(storage), env)
              });
              ({ facilities: currentFacilities, groups: currentGroups } = await loadWorkspace());
            }

            const facilityMap = new Map(currentFacilities.map((f) => [f.id, f]));
            const missingZoneCodes = [];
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
              if (!canEditFacility(existing)) {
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
              delete cleanFac.zoneCodesStatus;
              delete cleanFac.zoneCodesCheckedAt;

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
              for (const fieldName of FACILITY_ZONE_FIELDS) {
                const check = validateZoneCodeField(f[fieldName], fieldName);
                if (!check.valid) {
                  return jsonResponse({ error: "bad_request", message: check.message }, 400, env);
                }
                validatedZoneFields[fieldName] = check.value;
              }

              const coordKey = zoneCoordKey(coords.lat, coords.lon);
              const cachedCodes = getBoundedCacheEntry(globalThis.__zoneCache, coordKey);
              const zoneLookup =
                zoneLookups.get(coordKey) ||
                (cachedCodes ? { status: lookupStatusOf(cachedCodes), codes: cachedCodes } : null);
              const submittedZone = resolveSubmittedZoneFields({ ...f, ...validatedZoneFields }, existing, coords);
              const { moved, ...zoneFields } = zoneLookup
                ? applyZoneLookup(submittedZone, zoneLookup, {
                    refreshState:
                      submittedZone.moved &&
                      (!f.state || String(f.state).toUpperCase() === String(existing?.state || "").toUpperCase())
                  })
                : submittedZone;
              if (!zoneFields.county && zoneFields.countyFips) {
                zoneFields.county =
                  lookupCountyNameFromCode(zoneFields.countyFips) ||
                  getBoundedCacheEntry(globalThis.__countyNameCache, zoneFields.countyFips) ||
                  "";
              }
              if (zoneFields.zoneCodesStatus !== "ok") missingZoneCodes.push(f.id);

              facilityMap.set(f.id, {
                ...(existing || {}),
                ...cleanFac,
                ownerUid,
                name,
                lat: coords.lat,
                lon: coords.lon,
                address: f.address || existing?.address || "",
                city: f.city || existing?.city || "",
                zip: f.zip || existing?.zip || "",
                groupId: finalGroupId,
                ...zoneFields,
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
                skipped,
                missingZoneCodes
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
          const rawId = path.slice("/api/facilities/".length);
          if (!rawId) {
            return jsonResponse({ error: "bad_request", message: "Facility ID is required." }, 400, env);
          }
          let targetId;
          try {
            targetId = decodeURIComponent(rawId);
          } catch {
            return jsonResponse({ error: "bad_request", message: "Malformed facility ID encoding." }, 400, env);
          }
          if (!targetId.trim()) {
            return jsonResponse({ error: "bad_request", message: "Facility ID is required." }, 400, env);
          }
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
          const userAgent = buildNwsUserAgent(config, env);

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
            const { codes, cached } = await lookupZoneCodes(lLat, lLon, { userAgent, trackIo });
            return codes && cached ? { ...codes, cached: true } : codes;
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
              subject: body.subject || "FarWarn Mission Control Operational Dispatch",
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
                "🚨 [PING TEST] FarWarn Mission Control — Telegram Bot API verified."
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
                subject: "🚨 [PING TEST] FarWarn Mission Control — Email Delivery Verified",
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
        reportIssue("site_error", { detail: err?.message });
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
    return finalizeResponseHeaders(res, req, env, parsedUrl);
  },

  // --- CRON ORCHESTRATOR (Every 5 minutes) ---
  async scheduled(event, env, _ctx) {
    return startWeatherCheck(event, env, runCheckInWorker);
  },

  // The check itself, called by the Durable Object (which passes its own sentLists) or directly by scheduled()
  async runWeatherCheck(event, env, checkup = newCollector(), sentLists = null) {
    const loopStartTime = Date.now();
    // Kept outside the try block so messages already sent are counted even if the check fails later
    const pendingHistoryEntries = [];
    try {
      const storage = getStorage(env);
      const [runtime, rawFacilities, rawGroups, usersRegistry, currentTelemetry, currentDispatchState, objectAlerts] =
        await Promise.all([
          loadRuntimeSystemConfig(storage, env),
          getFacilities(storage),
          getGroups(storage),
          getUsersRegistry(storage),
          storage.get(KV_KEYS.HAZARD_TELEMETRY, "json"),
          storage.get(KV_KEYS.HAZARD_DISPATCH_STATE, "json"),
          sentLists?.load("alerts")
        ]);
      const last = newerList(objectAlerts, currentTelemetry);
      const lastAlerts = last?.alerts || [];
      const { systemConfig, systemFeeds, systemDispatchers, adaptedChannels } = runtime;
      const approvedRegistryUsers = Object.values(usersRegistry).filter((u) => u && u.status === "approved");
      const userHydrateConcurrency = parseConcurrencyLimit(env.DISPATCH_USER_CONCURRENCY, 8);
      const hydratedUserResults = await runWithConcurrency(
        approvedRegistryUsers,
        userHydrateConcurrency,
        async (registryUser) => {
          let user = registryUser;
          try {
            const hydrated = await hydrateUserFromStorage(storage, registryUser);
            if (hydrated) user = hydrated;
          } catch (err) {
            console.warn(`[Worker Scheduled User Hydration Error] uid=${registryUser?.uid}:`, err);
          }
          let userAlerts = null;
          try {
            userAlerts = await getUserAlerts(storage, user.uid, user.prefs || systemConfig);
          } catch (err) {
            console.warn(`[Worker Scheduled User Alerts Error] uid=${user?.uid}:`, err);
            userAlerts = defaultUserAlerts(user.prefs || systemConfig);
          }
          return { user, userAlerts };
        }
      );
      const approvedUsers = [];
      const userAlertsByUid = {};
      for (let i = 0; i < approvedRegistryUsers.length; i++) {
        const res = hydratedUserResults[i];
        const fallbackUser = approvedRegistryUsers[i];
        const user = res?.status === "fulfilled" && res.value?.user ? res.value.user : fallbackUser;
        approvedUsers.push(user);
        userAlertsByUid[user.uid] =
          res?.status === "fulfilled" && res.value?.userAlerts
            ? res.value.userAlerts
            : defaultUserAlerts(user.prefs || systemConfig);
      }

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

      let singleTenantScopeConfig = null;
      if (approvedUsers.length === 0) {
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
      const initialFeedState =
        currentTelemetry?.feedState ?? newerList(objectAlerts, currentDispatchState)?.feedState ?? null;
      let feedState;
      if (initialFeedState) {
        feedState = structuredClone(initialFeedState);
      } else {
        globalThis.__feedState = globalThis.__feedState || {};
        feedState = globalThis.__feedState;
      }
      // Forget outage state saved for sources that no longer exist, so they can't trigger a notice
      for (const key of Object.keys(feedState)) {
        if (!ALERTING_FEED_IDS.includes(key)) delete feedState[key];
      }
      const objectRecords = approvedUsers.length === 0 ? await sentLists?.load("everyone") : null;
      const initialDispatchRecords =
        currentTelemetry?.dispatchRecords ??
        newerList(objectRecords && { ...objectRecords, dispatchRecords: objectRecords.records }, currentDispatchState)
          ?.dispatchRecords ??
        {};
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

      const stormMaps = sentLists
        ? { load: () => sentLists.load("storm-maps"), save: (value) => sentLists.save("storm-maps", value) }
        : keepInMemory(storageIdentity(env, storage));

      const isFeedEnabled = (name) => {
        if (config.feeds?.[name]?.enabled === false) return false;
        if (config[name]?.enabled === false) return false;
        return true;
      };

      const feedMinutes = (key) => {
        // Declarations change slowly, but an alert feed someone added must be read at every check
        if (key === "ipaws" && (env.IPAWS_OPEN_URL || config.ipaws?.feedUrl)) return 5;
        return Number(config.feeds?.[key]?.intervalMinutes ?? config[key]?.intervalMinutes ?? 5) || 5;
      };

      const isFeedDue = (key) => {
        if (!isFeedEnabled(key)) return false;
        if (event?.forcePoll) return true;
        const intervalMins = feedMinutes(key);
        if (intervalMins <= 5) return true;
        const last = initialFeedState?.[key];
        if (Number(last?.consecutiveFailures) > 0) return true;
        const lastOk = Number(last?.lastSuccessTime || 0);
        const usual = intervalMins === DEFAULT_CONFIG.feeds[key]?.intervalMinutes;
        return isDue(lastOk, intervalMins, usual ? (START_MINUTES[key] ?? null) : null);
      };

      const runFeedIfDue = (key, fn) => {
        if (!isFeedEnabled(key)) return Promise.resolve({ skippedDisabled: true });
        if (!isFeedDue(key)) return Promise.resolve({ skippedInterval: true });
        const startedAt = Date.now();
        return fn().finally(() => {
          checkup.sources[key] = { ms: Date.now() - startedAt };
        });
      };

      // Notes how a source did. How long it may be down before administrators hear about it depends on the source.
      const reportSource = (key, state, { since = 0, detail = "" } = {}) => {
        checkup.sources[key] = { ...checkup.sources[key], state };
        if (state === "ok" || state === "off") {
          reportFixed("source_down", key, state === "off");
          reportFixed("source_partial", key, state === "off");
          return;
        }
        const everyMins = feedMinutes(key);
        const setting = Number(config.feedStaleThresholdMinutes || 20);
        const limit = state === "partial" ? 30 : key === "nws" ? Math.min(10, setting) : setting;
        if (state === "partial") reportFixed("source_down", key);
        reportIssue(state === "partial" ? "source_partial" : "source_down", {
          subject: key,
          since,
          after: Math.max(limit, everyMins) * 60000,
          detail
        });
      };

      const isAlertIgnored = (alert, provider) => isAlertDisabledByConfig(alert, config, provider);

      const facilityMatchesNwsPartitions = (fac, partitionSet) => {
        if (!fac || !partitionSet || partitionSet.size === 0) return false;
        if (partitionSet.has("nationwide")) return true;
        for (const part of partitionSet) {
          if (part.startsWith("state:")) {
            const stateCode = part.slice(6).toUpperCase();
            if (extractFacilityState(fac) === stateCode) {
              return true;
            }
          } else if (part.startsWith("marine:")) {
            const marinePrefix = part.slice(7).toUpperCase().trim();
            if (!marinePrefix) continue;
            const facState = (fac.state || "").toUpperCase().trim();
            if (facState === marinePrefix) return true;
            const facZoneUgc = typeof fac.zoneUgc === "string" ? fac.zoneUgc.trim() : "";
            if (facZoneUgc.length >= 2 && facZoneUgc.substring(0, 2).toUpperCase() === marinePrefix) {
              return true;
            }
          } else if (part.startsWith("point:")) {
            const coordKey = part.slice(6);
            const coords = getFacilityCoords(fac);
            if (coordKey && coords && `${coords.lat.toFixed(4)},${coords.lon.toFixed(4)}` === coordKey) {
              return true;
            }
          }
        }
        return false;
      };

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
          return affectedFacIds.some((fid) => facilityMatchesNwsPartitions(facMap.get(fid), failedSet));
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

        return false;
      };

      const retainUnexpiredForFeed = (key, markStale = false, unreachableMins = 0, failedPartitions = null) => {
        const retained = [];
        const nowMs = Date.now();
        for (const prev of lastAlerts) {
          if (getAlertProvider(prev) === key) {
            const expiresTs = prev.expires ? new Date(prev.expires).getTime() : 0;
            if ((!expiresTs || expiresTs > nowMs) && !isAlertIgnored(prev, key)) {
              if (failedPartitions && !alertMatchesFailedPartitions(key, prev, failedPartitions, facilityMap)) {
                continue;
              }
              let nextAlert = prev;
              if (
                key === "nws" &&
                failedPartitions &&
                !failedPartitions.has("nationwide") &&
                Array.isArray(prev.affectedFacilityIds) &&
                prev.affectedFacilityIds.length > 0
              ) {
                const unknownIds = prev.affectedFacilityIds.filter((fid) =>
                  facilityMatchesNwsPartitions(facilityMap.get(fid), failedPartitions)
                );
                if (unknownIds.length > 0 && unknownIds.length < prev.affectedFacilityIds.length) {
                  nextAlert = { ...prev, affectedFacilityIds: unknownIds };
                }
              }
              retained.push(
                markStale ? { ...nextAlert, feedStale: true, feedUnreachableMins: unreachableMins } : nextAlert
              );
            }
          }
        }
        return retained;
      };

      const netFetchStart = Date.now();
      const [nwsRes, usgsRes, nhcRes, nifcRes, spcRes, aqiRes, spaceRes, ipawsRes, wpcRes, tsunamiRes] =
        await Promise.allSettled([
          runFeedIfDue("nws", () =>
            fetchNwsActiveAlerts(env, config, facilities, {
              pointState: feedState.nws?.pointState ?? { seq: 0, points: {} }
            })
          ),
          runFeedIfDue("usgs", () => fetchUsgsEarthquakes(config, facilities)),
          runFeedIfDue("nhc", () =>
            fetchNhcTropical(config, facilities, { kept: stormMaps, forceOutlooks: Boolean(event?.forcePoll) })
          ),
          runFeedIfDue("nifc", () => fetchNifcWildfireFeatures(env, config, facilities)),
          runFeedIfDue("spc", () => fetchSpcOutlooks(config, facilities)),
          runFeedIfDue("airnow", () => fetchAirNowAqi(env, config, facilities)),
          runFeedIfDue("space", () => fetchSpaceWeather(config)),
          runFeedIfDue("ipaws", () => fetchIpawsAlerts(env, config, facilities)),
          runFeedIfDue("wpc", () => fetchWpcOutlooks(config, facilities)),
          runFeedIfDue("tsunami", () => fetchTsunamiAlerts(config, facilities, env, { previousAlerts: lastAlerts }))
        ]);
      const netFetchDuration = Date.now() - netFetchStart;

      // Resilient Feed Ingestion Helper with Unexpired Stale Alert Retention
      const stampSourceFeed = (items, key) =>
        Array.isArray(items)
          ? items.map((item) =>
              item && typeof item === "object" && !Array.isArray(item) ? { ...item, sourceFeed: key } : item
            )
          : [];

      const computeFeedFailureStaleness = (key, prevState, nowTs = Date.now()) => {
        const prevSuccessTime = prevState?.lastSuccessTime || currentTelemetry?.lastUpdated || nowTs;
        const prevFailures = prevState?.consecutiveFailures || 0;
        const failures = prevFailures + 1;
        const firstFailureAt = prevState?.firstFailureAt || (prevFailures > 0 ? prevSuccessTime : nowTs);
        const unreachableMins = Math.max(0, Math.round((nowTs - firstFailureAt) / 60000));
        const baseStaleThreshold = Number(config.feedStaleThresholdMinutes || 20);
        const feedIntervalMins = feedMinutes(key);
        const staleThreshold = Math.max(
          baseStaleThreshold,
          Number.isFinite(feedIntervalMins) && feedIntervalMins > 0 ? feedIntervalMins : 5
        );
        const isStale = unreachableMins >= staleThreshold;
        return { nowTs, prevSuccessTime, failures, firstFailureAt, unreachableMins, staleThreshold, isStale };
      };

      const processFeedResult = (
        key,
        res,
        parseItemsFn,
        retainFn = (markStale, unreachableMins = 0, failedPartitions = null) =>
          retainUnexpiredForFeed(key, markStale, unreachableMins, failedPartitions)
      ) => {
        if (res.status === "fulfilled" && res.value?.skippedDisabled) {
          reportSource(key, "off");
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

        const mergeRetainedAlerts = (baseItems, retainedItems) => {
          if (!Array.isArray(retainedItems) || retainedItems.length === 0) return baseItems;
          const merged = [...baseItems];
          const byId = new Map();
          for (const item of merged) {
            if (item?.id) byId.set(item.id, item);
          }
          for (const ret of retainedItems) {
            if (ret?.id && byId.has(ret.id)) {
              const existing = byId.get(ret.id);
              if (Array.isArray(ret.affectedFacilityIds) && ret.affectedFacilityIds.length > 0) {
                existing.affectedFacilityIds = Array.from(
                  new Set([...(existing.affectedFacilityIds || []), ...ret.affectedFacilityIds])
                );
              }
              continue;
            }
            if (ret?.id) byId.set(ret.id, ret);
            merged.push(ret);
          }
          return merged;
        };

        const isEnvelope = res.status === "fulfilled" && isFeedResultEnvelope(res.value);
        const envelopeStatus = isEnvelope ? res.value.status : "ok";
        const nextPointState =
          res.status === "fulfilled" && res.value?.pointState !== undefined
            ? res.value.pointState
            : feedState[key]?.pointState;

        if (res.status === "fulfilled" && !res.value?.disabled && envelopeStatus === "ok") {
          const rawItems = parseItemsFn
            ? parseItemsFn(res.value)
            : isEnvelope
              ? res.value.items
              : Array.isArray(res.value)
                ? res.value
                : [];
          let items = stampSourceFeed(rawItems, key);
          const deferredPartitions = Array.isArray(res.value?.deferredPartitions) ? res.value.deferredPartitions : [];
          if (deferredPartitions.length > 0) {
            const retainedDeferred = stampSourceFeed(retainFn(false, 0, new Set(deferredPartitions)), key);
            items = mergeRetainedAlerts(items, retainedDeferred);
          }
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
            ...(nextPointState ? { pointState: nextPointState } : {})
          };
          reportSource(key, "ok");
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

          const { nowTs, prevSuccessTime, failures, firstFailureAt, unreachableMins, isStale } =
            computeFeedFailureStaleness(key, feedState[key]);

          feedState[key] = {
            ...feedState[key],
            consecutiveFailures: failures,
            firstFailureAt,
            lastError: errMsg,
            lastSuccessTime: prevSuccessTime,
            isStale,
            unreachableMins,
            failedPartitions,
            downSince: null,
            ...(nextPointState ? { pointState: nextPointState } : {})
          };
          reportSource(key, "partial", { since: firstFailureAt, detail: errMsg });

          const rawFresh = parseItemsFn ? parseItemsFn(res.value) : res.value.items;
          const freshItems = stampSourceFeed(rawFresh, key);
          const retainedItems = stampSourceFeed(retainFn(true, unreachableMins, failedSet), key);
          let merged = mergeRetainedAlerts(freshItems, retainedItems);

          const nonFailedDeferred = (
            Array.isArray(res.value?.deferredPartitions) ? res.value.deferredPartitions : []
          ).filter((p) => !failedSet.has(p));
          if (nonFailedDeferred.length > 0) {
            const retainedDeferred = stampSourceFeed(retainFn(false, 0, new Set(nonFailedDeferred)), key);
            merged = mergeRetainedAlerts(merged, retainedDeferred);
          }

          feedHealth.feeds[key] = {
            ok: false,
            count: merged.length,
            error: errMsg,
            status: isStale ? "stale" : "degraded",
            lastCheck: nowTs,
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

        const { nowTs, prevSuccessTime, failures, firstFailureAt, unreachableMins, isStale } =
          computeFeedFailureStaleness(key, feedState[key]);
        // Time spent giving only part of its data doesn't count as being down
        const downSince = feedState[key]?.downSince || (feedState[key]?.failedPartitions ? nowTs : firstFailureAt);

        feedState[key] = {
          ...feedState[key],
          consecutiveFailures: failures,
          firstFailureAt,
          lastError: errMsg,
          lastSuccessTime: prevSuccessTime,
          isStale,
          unreachableMins,
          downSince,
          ...(nextPointState ? { pointState: nextPointState } : {})
        };
        reportSource(key, "down", { since: downSince, detail: errMsg });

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
          const prevStorms = (last?.tropicalStorms || []).filter((s) => {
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

      // Compute aggregate feedStatus summary metrics across all 10 scheduled feeds
      Object.assign(feedHealth, summarizeFeedHealth(feedHealth.feeds));

      // --- ALERT LIFECYCLE RESOLUTION DETECTION (Cancellation vs Expiration) ---
      const now = Date.now();
      // Saved alerts from a source that no longer exists are dropped quietly, not reported as ended
      const prevAlerts = lastAlerts.filter((a) => !a?.sourceFeed || ALERTING_FEED_IDS.includes(a.sourceFeed));
      const knownIds = new Set(prevAlerts.map((a) => a?.id));
      checkup.seen = Number(nwsRes.value?.seen) || 0;
      checkup.active = activeAlerts.length;
      checkup.newAlerts = activeAlerts
        .filter((a) => a?.id && !knownIds.has(a.id))
        .map((a) => ({ event: a.event || "Unknown", places: a.affectedFacilityIds || [] }));
      const strongest = activeAlerts.reduce(
        (top, a) => (Number(a?.magnitude) > (Number(top?.magnitude) || 0) ? a : top),
        null
      );
      if (strongest) checkup.quake = { magnitude: Number(strongest.magnitude), place: String(strongest.place || "") };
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

      const everyonePhones = phoneState(newerList(objectRecords, currentDispatchState)?.phones);
      const everyonePhonesBefore = JSON.stringify(everyonePhones);
      const dispatchStatePayload = {
        feedState,
        dispatchRecords: { ...initialDispatchRecords },
        userDispatchRecords: { ...initialUserDispatchRecords },
        phones: everyonePhones,
        lastUpdated: now
      };

      const computeFeedStateSig = (fs) => {
        if (!fs || typeof fs !== "object") return "";
        return Object.entries(fs)
          .map(([k, v]) => {
            const intervalMins = feedMinutes(k);
            const trackSuccessTime = intervalMins > 5 ? v?.lastSuccessTime || 0 : 0;
            const pointSig =
              v?.pointState?.points && Object.keys(v.pointState.points).length > 0
                ? `:pts=${v.pointState.seq || 0}:${Object.keys(v.pointState.points).sort().join(",")}`
                : "";
            return `${k}:${v?.consecutiveFailures || 0}:${v?.firstFailureAt || 0}:${v?.isStale ? 1 : 0}:${v?.lastError || ""}:${trackSuccessTime}${pointSig}`;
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
        event?.forcePoll ||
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

      await sentLists?.save("alerts", { alerts: activeAlerts, tropicalStorms, feedState, lastUpdated: now });
      const saveFeedStateToKv = feedStateChanged && !sentLists;

      // Deduplication & Dispatching with Multi-Dimensional State Tracking
      const deepLinkUrl = env.APP_URL || env.ORIGIN || "";
      let dispatchRecordsChanged = false;

      if (approvedUsers.length === 0) {
        // Legacy / headless single-tenant dispatch path (4-slice aware via system_admin)
        const dispatchRecordsBefore = JSON.stringify(dispatchStatePayload.dispatchRecords);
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
            persistRecordsToKv: true,
            saveRecordsToKv: !sentLists,
            phones: everyonePhones
          });
          if (scopeRes.didDispatch || scopeRes.recordsMutated) {
            dispatchRecordsChanged = true;
          }
        } catch (err) {
          if (err?.retryable) {
            console.error("[Worker Scheduled Single-Tenant Dispatch Error]", err);
            reportIssue("alert_not_delivered", { detail: err?.message });
          } else {
            throw err;
          }
        }

        if (JSON.stringify(dispatchStatePayload.dispatchRecords) !== dispatchRecordsBefore) {
          dispatchRecordsChanged = true;
        }

        notePhones("system_admin", phoneSummary(everyonePhones));
        if (JSON.stringify(everyonePhones) !== everyonePhonesBefore) dispatchRecordsChanged = true;

        const beforePruneCount = Object.keys(dispatchStatePayload.dispatchRecords).length;
        dispatchStatePayload.dispatchRecords = pruneDispatchRecords(dispatchStatePayload.dispatchRecords, now);
        if (Object.keys(dispatchStatePayload.dispatchRecords).length !== beforePruneCount) {
          dispatchRecordsChanged = true;
        }

        if (sentLists && dispatchRecordsChanged) {
          await sentLists.save("everyone", {
            records: dispatchStatePayload.dispatchRecords,
            phones: everyonePhones,
            lastUpdated: now
          });
          dispatchRecordsChanged = false;
        }
        if (!currentDispatchState || hasLegacyDispatchFields || saveFeedStateToKv || dispatchRecordsChanged) {
          await storage.put(KV_KEYS.HAZARD_DISPATCH_STATE, JSON.stringify(dispatchStatePayload));
        }
      } else {
        // Persist shared cron feedState separately from per-user dispatch records before fan-out
        if (!currentDispatchState || hasLegacyDispatchFields || saveFeedStateToKv) {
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
              pendingHistoryEntries,
              sentLists
            })
          );

          for (let i = 0; i < userResults.length; i++) {
            const res = userResults[i];
            if (res.status === "rejected") {
              console.error(`[Worker Scheduled Multi-User Dispatch Error] uid=${approvedUsers[i]?.uid}:`, res.reason);
              reportIssue("alert_not_delivered", { subject: approvedUsers[i]?.uid, detail: res.reason?.message });
            }
          }
        }
      }

      if (pendingHistoryEntries.length > 0) {
        await appendNotificationHistory(storage, pendingHistoryEntries, { now });
      }

      for (const f of facilities) {
        if (getFacilityCoords(f) && getFacilityZoneStatus(f) === "pending") {
          reportIssue("zone_missing", { subject: f.id });
        }
      }

      // Runs last so a slow lookup never delays alerts; found codes apply from the next poll
      if (config?.feeds?.nws?.enabled !== false && config?.nws?.enabled !== false) {
        try {
          const attempted = await retryMissingZoneCodes(storage, facilities, {
            userAgent: buildNwsUserAgent(config, env)
          });
          if (attempted > 0) bumpAlertsCacheWorkspaceVersion();
        } catch (err) {
          console.warn("[ZONE_CODES] Retry failed:", err?.message || err);
        }
      }

      // Also last. Reading these files takes more processing than a free Cloudflare request allows, but the object has
      // plenty, as does a server of your own.
      if (isFeedEnabled("nhc") && (sentLists || !(storage instanceof KvStorageAdapter))) {
        try {
          await refreshStormModels({
            storms: tropicalStorms,
            storage,
            kept: sentLists
              ? { load: () => sentLists.load("storm-models"), save: (value) => sentLists.save("storm-models", value) }
              : keepInMemory(`${storageIdentity(env, storage)}:storm-models`)
          });
        } catch (err) {
          console.warn("[STORM_MODELS] Update failed:", err?.message || err);
        }
      }
    } catch (err) {
      console.error("[Worker Scheduled Cron Error]", err);
      checkup.error = err?.message || String(err);
    }
    checkup.sends = pendingHistoryEntries
      .filter((e) => e?.type === "dispatch")
      .map((e) => ({ notice: e.dispatchType === "system", channels: e.channels }));
    checkup.startedAt = loopStartTime;
    checkup.ms = Date.now() - loopStartTime;
  },

  // --- CLOUDFLARE QUEUES CONSUMER (Per-User Isolated Dispatch) ---
  async queue(batch, rawEnv, ctx) {
    const env = rawEnv || {};
    const collector = newCollector();
    try {
      await collectInto(collector, () => worker.sendQueuedAlerts(batch, env));
    } finally {
      passOnIssues(env, collector.issues, ctx);
    }
  },

  async sendQueuedAlerts(batch, env) {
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
        if (registryUser?.status !== "approved") {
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
            reportIssue("alert_not_delivered", { subject: uid, detail: err?.message });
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

/** Runs a check while collecting everything it reports. Never throws. */
async function runCollectedCheck(event, env, extra, sentLists) {
  const checkup = newCollector({ sources: {}, newAlerts: [], sends: [], ...extra });
  await collectInto(checkup, () => worker.runWeatherCheck(event, env, checkup, sentLists));
  return checkup;
}

/** Keeps what the check learned about each person's phones, for the website. */
async function savePhones(store, latest) {
  try {
    const known = await store.load("phones");
    if (latest && JSON.stringify(latest) !== JSON.stringify(known)) await store.save("phones", latest);
    return latest || known;
  } catch (err) {
    console.warn("[PHONES] Couldn't save which phones are receiving:", err?.message || err);
    return latest;
  }
}

/** Adds phones that refused an administrator notice to what each person's next weather alert goes by. */
async function keepNoticeRefusals(storage, sentLists, store, phones, refusedBy) {
  for (const [uid, refused] of Object.entries(refusedBy)) {
    const single = uid === "system_admin";
    const name = single ? "everyone" : `user:${uid}`;
    const key = single ? KV_KEYS.HAZARD_DISPATCH_STATE : getUserDispatchStateKey(uid);
    const saved = newerList(await sentLists?.load(name), await storage.get(key, "json"));
    if (!saved?.phones) continue;
    const next = {
      ...saved,
      phones: { ...saved.phones, refused: { ...saved.phones.refused, ...refused } },
      lastUpdated: Date.now()
    };
    if (sentLists) await sentLists.save(name, next);
    else await storage.put(key, JSON.stringify(next));
    phones = { ...phones, [uid]: phoneSummary(phoneState(next.phones)) };
  }
  await savePhones(store, phones);
}

/** Decides what a finished check means and tells administrators. A failure here is logged and never affects alerts. */
async function finishCheck(env, checkup, store, { sentLists = null, ...options } = {}) {
  const storage = getStorage(env);
  const refusedBy = {};
  try {
    // Reports made while sending notices belong to the next check
    const later = newCollector();
    const phones = await savePhones(store, checkup.phones);
    await collectInto(later, () =>
      recordCheck({
        checkup,
        store,
        checkEveryMs: Number(env.CRON_INTERVAL_MS) || undefined,
        readAllowances: () => fetchCloudflareAllowances(env),
        stillApplies: async (problem) => {
          if (problem.kind !== "last_phone_lost") return true;
          const contacts = await getUserContacts(storage, problem.subject || "system_admin", null, env);
          const mark = await phonesMark(contacts?.devices);
          return !mark || mark === problem.mark;
        },
        sendNotices: async (due) => {
          const [registry, facilities] = await Promise.all([getUsersRegistry(storage), getFacilities(storage)]);
          const nameOf = ({ kind, subject }) =>
            kind === "zone_missing" ? facilities.find((f) => f.id === subject)?.name : registry[subject]?.name;
          const groups = ["started", "fixed"].filter((g) => due[g].length > 0);
          const told = await sendAdminNotices(
            env,
            storage,
            groups.map((g) => buildNotice(due[g], nameOf, g === "fixed")),
            async (uid, outcomes, devices) => {
              const found = { refused: {} };
              const tokens = (devices || []).map((d) => d.token);
              const marks = new Map(await Promise.all(tokens.map(async (token) => [token, await phoneMark(token)])));
              noteRefusals(found, outcomes, marks, Date.now());
              if (Object.keys(found.refused).length > 0) {
                refusedBy[uid] = { ...refusedBy[uid], ...found.refused };
              }
              await noteDelivery(uid, outcomes, devices);
            },
            phones
          );
          return Object.fromEntries(groups.map((g, i) => [g, told[i]]));
        },
        ...options
      })
    );
    if (Object.keys(refusedBy).length > 0) {
      await keepNoticeRefusals(storage, sentLists, store, phones, refusedBy).catch((err) =>
        console.warn("[PHONES] Couldn't save which phones refused a notice:", err?.message || err)
      );
    }
    return later.issues;
  } catch (err) {
    console.error("[HEALTH] Couldn't record a check:", err?.message || err);
    return [];
  }
}

const waitingIssues = new WeakMap();
const PASS_ON_EVERY_MS = 10 * 1000;

function waitingFor(env) {
  const key = env.WEATHER_CHECK || env.HAZARD_KV || getStorage(env);
  if (!waitingIssues.has(key)) waitingIssues.set(key, { issues: [], sentAt: 0 });
  return waitingIssues.get(key);
}

/** Keeps issues from website requests for the next check, in the object when there is one. */
function passOnIssues(env, issues, ctx) {
  if (issues.length === 0) return;
  try {
    const waiting = waitingFor(env);
    waiting.issues = addToInbox(waiting.issues, issues);
    // One request at most every 10 seconds, so a flood of failures can't use up the object's allowance
    if (!hasWeatherCheckObject(env) || Date.now() - waiting.sentAt < PASS_ON_EVERY_MS) return;
    const batch = waiting.issues;
    waiting.issues = [];
    waiting.sentAt = Date.now();
    const sending = tellObject(env, "issues", batch).catch(() => {
      waiting.issues = addToInbox(waiting.issues, batch);
    });
    ctx?.waitUntil?.(sending);
  } catch (err) {
    console.warn("[HEALTH] Couldn't keep an issue:", err?.message || err);
  }
}

/** The saved check records, from the object when there is one. */
async function loadHealth(env) {
  const storage = getStorage(env);
  const isKv = storage instanceof KvStorageAdapter;
  const saveDelayMs = isKv && !hasWeatherCheckObject(env) ? KV_SAVE_EVERY_MS : 0;
  if (hasWeatherCheckObject(env)) {
    try {
      return { ...(await tellObject(env, "health", {})), saveDelayMs };
    } catch (err) {
      console.warn("[HEALTH] The object didn't answer, using the backup records:", err?.message || err);
    }
  }
  return { ...(await readHealth(appStore(storage, { isKv }), env.HAZARD_KV || storage)), saveDelayMs };
}

/** What is known about each person's phones, or null if it can't be read. A phone never waits long for this. */
async function loadPhones(env) {
  try {
    if (hasWeatherCheckObject(env)) return await tellObject(env, "phones", {}, 5000);
    return await appStore(getStorage(env)).load("phones");
  } catch (err) {
    console.warn("[PHONES] Couldn't read which phones are receiving:", err?.message || err);
    return null;
  }
}

async function showRefused(env, uid, contacts) {
  if (!contacts?.devices?.length) return contacts;
  const phones = await loadPhones(env);
  return { ...contacts, devices: await markRefused(contacts.devices, phones?.[uid]?.refused) };
}

/** Keeps an answer for a while, so page views and outside monitors can't use up the daily allowances. */
function keepFor(ms, load) {
  const kept = new WeakMap();
  return (env) => {
    const key = env.WEATHER_CHECK || env.HAZARD_KV || getStorage(env);
    const last = kept.get(key);
    if (last && Date.now() - last.at < ms) return last.answer;
    const answer = load(env);
    kept.set(key, { at: Date.now(), answer });
    answer.catch(() => kept.delete(key));
    return answer;
  };
}

const getPublicStatus = keepFor(60 * 1000, async (env) => {
  const { state, saveDelayMs } = await loadHealth(env);
  return publicStatus(state, { saveDelayMs });
});

/** The parts of the Health page that need many reads and change slowly. */
const getHealthDetails = keepFor(5 * 60 * 1000, async (env) => {
  const storage = getStorage(env);
  const [reach, facilities, history] = await Promise.all([
    loadPhones(env).then((phones) => listReach(env, storage, phones)),
    getFacilities(storage),
    readNotificationHistoryEntries(storage)
  ]);
  return {
    people: reach.people,
    pushReady: reach.pushReady,
    names: { people: reach.names, places: Object.fromEntries(facilities.map((f) => [f.id, f.name || f.id])) },
    history
  };
});

async function getHealthPage(env) {
  const [health, details, runs] = await Promise.all([loadHealth(env), getHealthDetails(env), fetchCloudflareRuns(env)]);
  return buildHealthView({ ...health, ...details, runs, checkEveryMs: Number(env.CRON_INTERVAL_MS) || undefined });
}

/** Runs the check here when there is no object, or as the backup when the object failed. */
async function runCheckInWorker(event, env, objectError = "") {
  const checkup = await runCollectedCheck(event, env, { ranIn: "worker", objectError });
  if (objectError) {
    try {
      await tellObject(env, "record", checkup);
      return;
    } catch (err) {
      console.warn("[HEALTH] The object couldn't take the check's record:", err?.message || err);
    }
  }
  const waiting = waitingFor(env);
  checkup.issues.push(...waiting.issues.splice(0));
  const storage = getStorage(env);
  const isKv = storage instanceof KvStorageAdapter;
  const later = await finishCheck(env, checkup, appStore(storage, { isKv }), { key: env.HAZARD_KV || storage });
  waiting.issues = addToInbox(waiting.issues, later);
}

/** Cloudflare Durable Object that runs the weather check (binding WEATHER_CHECK in wrangler.toml). */
export class WeatherCheck extends WeatherCheckObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = objectStore(ctx.storage);
    this.sentLists = objectSentLists(ctx.storage);
    this.recording = Promise.resolve();
  }

  async runCheck(event, env) {
    const cutOff = await this.wasCutOff();
    await this.quietly(() => this.store.save("running", Date.now()));
    const checkup = await runCollectedCheck(event, env, { ranIn: "object", cutOff }, this.sentLists);
    await this.record(checkup);
    await this.quietly(() => this.store.remove("running"));
    if (!event?.forcePoll) return null;
    const telemetry = await getStorage(env).get(KV_KEYS.HAZARD_TELEMETRY, "json");
    return { feedStatus: telemetry?.feedStatus || null };
  }

  /** A mark left by an earlier check means it was stopped before it finished. */
  async wasCutOff() {
    return Boolean(await this.quietly(() => this.store.load("running")));
  }

  async quietly(fn) {
    try {
      return await fn();
    } catch (err) {
      console.warn("[HEALTH] Storage problem:", err?.message || err);
      return null;
    }
  }

  /** Records one at a time, so two can't overwrite each other. */
  record(checkup) {
    this.recording = this.recording.then(async () => {
      const inbox = (await this.quietly(() => this.store.load("inbox"))) || [];
      if (inbox.length > 0) await this.quietly(() => this.store.remove("inbox"));
      checkup.issues.push(...inbox);
      if (checkup.cutOff) checkup.issues.push({ kind: "check_cut_off", subject: "", count: 1, at: Date.now() });
      const later = await finishCheck(this.env, checkup, this.store, {
        leftBehind: appStore(getStorage(this.env)),
        sentLists: this.sentLists
      });
      if (later.length > 0) await this.keepForLater(later);
    });
    return this.recording;
  }

  async keepForLater(issues) {
    await this.quietly(async () => this.store.save("inbox", addToInbox(await this.store.load("inbox"), issues)));
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/storms") {
      try {
        return Response.json(await stormRotation.get());
      } catch (err) {
        return Response.json({ error: err?.message || "No storm data" }, { status: 502 });
      }
    }
    if (path === "/issues") {
      await this.keepForLater(await request.json());
      return Response.json({ ok: true });
    }
    if (path === "/health") return Response.json(await readHealth(this.store));
    if (path === "/phones") return Response.json(await this.store.load("phones"));
    if (path === "/record") {
      const checkup = await request.json();
      // The mark belongs to the check that failed, unless one is running now
      if (!this.startedAt && (await this.wasCutOff())) {
        checkup.cutOff = true;
        await this.quietly(() => this.store.remove("running"));
      }
      await this.record(checkup);
      return Response.json({ ok: true });
    }
    return super.fetch(request);
  }
}

export default worker;
