// server/src/zones.js
// NWS county/zone code lookup, stale-code detection, and background retry for monitored facilities.
// Most NWS watches and advisories carry no polygon, so a facility without current codes silently misses them.

import { runWithConcurrency } from "./concurrency.js";
import { cleanCountyName, isCountyCode, lookupCountyNameFromCode } from "./engine/county.js";
import { getFacilityCoords } from "./engine/spatial.js";
import { US_STATE_NAMES } from "./engine/states.js";
import { FETCH_TIMEOUTS, fetchWithTimeout } from "./http.js";
import { KV_KEYS } from "./pipeline-metadata.js";

export const ZONE_CACHE_MAX_ENTRIES = 1000;
export const COUNTY_NAME_CACHE_MAX_ENTRIES = 1000;
export const ZONE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const FACILITY_ZONE_FIELDS = Object.freeze(["wfo", "countyFips", "zoneUgc", "fireZone", "radarStation"]);

/** Coordinate change (degrees) treated as a move; the web grid rounds to 4 decimals, so smaller shifts are noise. */
export const FACILITY_MOVE_THRESHOLD_DEG = 0.0001;
export const MAX_ZONE_LOOKUPS_PER_SAVE = 20;
export const MAX_ZONE_LOOKUPS_PER_POLL = 5;
const ZONE_LOOKUP_CONCURRENCY = 5;
const ZONE_LOOKUP_TIMEOUT_MS = 6000;
const ZONE_SAVE_BUDGET_MS = 8000;
const PENDING_RETRY_MS = 10 * 60 * 1000;
const UNAVAILABLE_RETRY_MS = 24 * 60 * 60 * 1000;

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

export function zoneCoordKey(lat, lon) {
  return `zone:${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;
}

export function buildNwsUserAgent(config, env) {
  const contactEmail = config?.nws?.contactEmail || env?.NWS_CONTACT_EMAIL || "";
  return contactEmail
    ? `(RegionAlertsMissionControl/2.0, ${contactEmail})`
    : env?.NWS_USER_AGENT || `(RegionAlertsMissionControl/2.0, ops@alerts.local)`;
}

/** A lookup only helps matching if it produced a county or forecast zone. */
export function lookupStatusOf(codes) {
  return codes?.countyFips || codes?.zoneUgc ? "ok" : "unavailable";
}

async function fetchCountyName(countyUrl, countyCode, { userAgent, timeoutMs, trackIo }) {
  if (!globalThis.__countyNameCache) globalThis.__countyNameCache = new Map();
  const cached = getBoundedCacheEntry(globalThis.__countyNameCache, countyCode);
  if (cached !== undefined) return cached;

  if (!globalThis.__countyNameInflight) globalThis.__countyNameInflight = new Map();
  const existing = globalThis.__countyNameInflight.get(countyCode);
  if (existing) return trackIo(() => existing);

  const promise = (async () => {
    try {
      const res = await trackIo(() =>
        fetchWithTimeout(countyUrl, { headers: { "User-Agent": userAgent, Accept: "application/geo+json" } }, timeoutMs)
      );
      if (!res.ok) return "";
      const data = await res.json();
      const rawName = data.properties?.name || "";
      if (!rawName) return "";
      const cleaned = cleanCountyName(rawName);
      setBoundedCacheEntry(
        globalThis.__countyNameCache,
        countyCode,
        cleaned,
        COUNTY_NAME_CACHE_MAX_ENTRIES,
        ZONE_CACHE_TTL_MS
      );
      return cleaned;
    } catch {
      return "";
    }
  })();
  globalThis.__countyNameInflight.set(countyCode, promise);
  try {
    return await promise;
  } finally {
    if (globalThis.__countyNameInflight.get(countyCode) === promise) {
      globalThis.__countyNameInflight.delete(countyCode);
    }
  }
}

/**
 * Looks up NWS codes for a coordinate via api.weather.gov/points, with in-isolate caching and request coalescing.
 *
 * @returns {Promise<{status: "ok"|"unavailable"|"failed", codes: object|null, cached?: boolean}>}
 *   "unavailable" means NWS answered but does not cover the point; "failed" is worth retrying soon.
 */
export async function lookupZoneCodes(
  lat,
  lon,
  { userAgent, timeoutMs = FETCH_TIMEOUTS.nws, trackIo = (fn) => fn() } = {}
) {
  const cacheKey = zoneCoordKey(lat, lon);
  if (!globalThis.__zoneCache) globalThis.__zoneCache = new Map();
  const cachedZone = getBoundedCacheEntry(globalThis.__zoneCache, cacheKey);
  if (cachedZone !== undefined) return { status: lookupStatusOf(cachedZone), codes: { ...cachedZone }, cached: true };

  if (!globalThis.__zoneInflight) globalThis.__zoneInflight = new Map();
  const existing = globalThis.__zoneInflight.get(cacheKey);
  if (existing) {
    const shared = await trackIo(() => existing);
    return { ...shared, codes: shared.codes ? { ...shared.codes } : null };
  }

  const promise = (async () => {
    try {
      const res = await trackIo(() =>
        fetchWithTimeout(
          `https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`,
          { headers: { "User-Agent": userAgent, Accept: "application/geo+json" } },
          timeoutMs
        )
      );
      if (!res.ok) return { status: res.status === 404 ? "unavailable" : "failed", codes: null };
      const data = await res.json();
      const props = data.properties || {};
      const countyUrl = props.county || "";
      const countyCode = countyUrl ? countyUrl.split("/").pop() : "";
      const zoneCode = props.forecastZone ? props.forecastZone.split("/").pop() : "";
      const fireCode = props.fireWeatherZone ? props.fireWeatherZone.split("/").pop() : "";
      const radarCode = props.radarStation || "";

      let countyName = lookupCountyNameFromCode(countyCode) || "";
      if (!countyName && countyCode) {
        countyName = await fetchCountyName(countyUrl, countyCode, { userAgent, timeoutMs, trackIo });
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
      setBoundedCacheEntry(globalThis.__zoneCache, cacheKey, codes, ZONE_CACHE_MAX_ENTRIES, ZONE_CACHE_TTL_MS);
      return { status: lookupStatusOf(codes), codes };
    } catch {
      return { status: "failed", codes: null };
    }
  })();

  globalThis.__zoneInflight.set(cacheKey, promise);
  try {
    const result = await promise;
    return { ...result, codes: result.codes ? { ...result.codes } : null };
  } finally {
    if (globalThis.__zoneInflight.get(cacheKey) === promise) {
      globalThis.__zoneInflight.delete(cacheKey);
    }
  }
}

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function sameText(a, b) {
  return clean(a).toUpperCase() === clean(b).toUpperCase();
}

function stateFromCodes(codes) {
  const match = clean(codes.countyFips)
    .toUpperCase()
    .match(/^([A-Z]{2})C\d{3}$/);
  return match && US_STATE_NAMES[match[1]] ? match[1] : "";
}

/**
 * "ok" when alerts can be matched by code, "pending" when a lookup is still owed,
 * "unavailable" when NWS does not cover the location.
 */
export function getFacilityZoneStatus(facility) {
  if (clean(facility?.countyFips) && clean(facility?.zoneUgc)) return "ok";
  const stored = facility?.zoneCodesStatus;
  if (stored === "unavailable") return "unavailable";
  if (stored === "ok" && (clean(facility?.countyFips) || clean(facility?.zoneUgc))) return "ok";
  return "pending";
}

/**
 * Decides which county, state and zone codes a save should keep.
 * When coordinates move, codes identical to the stored ones describe the old place and are dropped:
 * clients routinely echo them back unchanged.
 */
export function resolveSubmittedZoneFields(submitted, existing, coords) {
  const oldCoords = existing ? getFacilityCoords(existing) : null;
  const moved = Boolean(
    oldCoords &&
      (Math.abs(oldCoords.lat - coords.lat) > FACILITY_MOVE_THRESHOLD_DEG ||
        Math.abs(oldCoords.lon - coords.lon) > FACILITY_MOVE_THRESHOLD_DEG)
  );
  const isFresh = FACILITY_ZONE_FIELDS.some((k) => clean(submitted[k]) && !sameText(submitted[k], existing?.[k]));

  const fields = {};
  for (const key of FACILITY_ZONE_FIELDS) {
    if (!moved) fields[key] = clean(submitted[key]) || clean(existing?.[key]);
    else fields[key] = isFresh ? clean(submitted[key]) : "";
  }

  let county = clean(submitted.county !== undefined ? submitted.county : existing?.county);
  if (isCountyCode(county)) {
    if (!fields.countyFips && !(moved && sameText(county, existing?.county))) fields.countyFips = county.toUpperCase();
    county = lookupCountyNameFromCode(county) || "";
  } else {
    county = cleanCountyName(county);
  }
  if (
    moved &&
    sameText(county, cleanCountyName(clean(existing?.county))) &&
    !(fields.countyFips && sameText(fields.countyFips, existing?.countyFips))
  ) {
    county = "";
  }

  let state = clean(submitted.state) || clean(existing?.state);
  if (moved && sameText(state, existing?.state)) state = "";
  state = state || stateFromCodes(fields) || clean(submitted.state) || clean(existing?.state);

  const status = getFacilityZoneStatus({
    ...fields,
    zoneCodesStatus: moved ? undefined : existing?.zoneCodesStatus
  });
  return {
    ...fields,
    county,
    state,
    moved,
    zoneCodesStatus: status,
    zoneCodesCheckedAt: moved ? null : existing?.zoneCodesCheckedAt || null
  };
}

/** Fills blank zone fields (never overwriting supplied ones) from a lookup result and records the outcome. */
export function applyZoneLookup(facility, lookup, { checkedAt = new Date().toISOString(), refreshState = false } = {}) {
  const next = { ...facility };
  const codes = lookup?.codes || {};
  for (const key of FACILITY_ZONE_FIELDS) {
    if (!clean(next[key])) next[key] = clean(codes[key]);
  }
  if (!clean(next.county)) {
    const lookedUpName = sameText(next.countyFips, codes.countyFips) ? clean(codes.countyName) : "";
    next.county = lookedUpName || lookupCountyNameFromCode(next.countyFips) || "";
  }
  const state = clean(next.state).toUpperCase();
  if (refreshState || !state || state === "US") next.state = stateFromCodes(next) || next.state || "";
  next.zoneCodesStatus = getFacilityZoneStatus({
    ...next,
    zoneCodesStatus: lookup?.status === "failed" ? "pending" : lookup?.status
  });
  next.zoneCodesCheckedAt = checkedAt;
  return next;
}

/**
 * Looks up codes for the given coordinates within a fixed time budget so a slow NWS API cannot stall a save.
 * Coordinates left over (cap or budget reached) are simply absent from the result and stay pending.
 *
 * @returns {Promise<Map<string, object>>} lookup results by zoneCoordKey
 */
export async function lookupZoneCodesForSave(coordsList, { userAgent, now = Date.now } = {}) {
  const unique = new Map();
  for (const c of coordsList) unique.set(zoneCoordKey(c.lat, c.lon), c);
  const entries = Array.from(unique.entries()).slice(0, MAX_ZONE_LOOKUPS_PER_SAVE);
  const deadline = now() + ZONE_SAVE_BUDGET_MS;
  const results = new Map();
  await runWithConcurrency(entries, ZONE_LOOKUP_CONCURRENCY, async ([key, c]) => {
    const remaining = deadline - now();
    if (remaining <= 0) return;
    results.set(
      key,
      await lookupZoneCodes(c.lat, c.lon, { userAgent, timeoutMs: Math.min(ZONE_LOOKUP_TIMEOUT_MS, remaining) })
    );
  });
  return results;
}

/**
 * Applies background lookup results onto facilities that still lack codes.
 * Results live in their own KV key so the cron never rewrites FACILITY_REGISTRY over a concurrent user edit;
 * they are folded into the registry the next time a user saves.
 */
export async function overlayFacilityZoneCodes(storage, facilities) {
  if (!facilities.some((f) => f && getFacilityZoneStatus(f) !== "ok")) return facilities;
  const stored = await storage.get(KV_KEYS.FACILITY_ZONE_CODES, "json");
  if (!stored || typeof stored !== "object") return facilities;
  return facilities.map((f) => {
    if (!f || getFacilityZoneStatus(f) === "ok") return f;
    const entry = stored[f.id];
    const coords = getFacilityCoords(f);
    if (!entry || !coords || entry.key !== zoneCoordKey(coords.lat, coords.lon)) return f;
    return applyZoneLookup(f, entry, { checkedAt: entry.checkedAt });
  });
}

/**
 * Retries lookups for facilities that still lack codes (a few per poll, least recently tried first).
 *
 * @returns {Promise<number>} how many facilities were looked up
 */
export async function retryMissingZoneCodes(storage, facilities, { userAgent, now = Date.now() } = {}) {
  const due = facilities
    .map((f) => ({ f, coords: getFacilityCoords(f), status: getFacilityZoneStatus(f) }))
    .filter(({ coords, status }) => coords && status !== "ok")
    .map((item) => ({ ...item, last: Date.parse(item.f.zoneCodesCheckedAt || "") || 0 }))
    .filter(({ status, last }) => now - last >= (status === "unavailable" ? UNAVAILABLE_RETRY_MS : PENDING_RETRY_MS))
    .sort((a, b) => a.last - b.last)
    .slice(0, MAX_ZONE_LOOKUPS_PER_POLL);
  if (due.length === 0) return 0;

  const checkedAt = new Date(now).toISOString();
  const found = {};
  await runWithConcurrency(due, ZONE_LOOKUP_CONCURRENCY, async ({ f, coords }) => {
    const { status, codes } = await lookupZoneCodes(coords.lat, coords.lon, {
      userAgent,
      timeoutMs: ZONE_LOOKUP_TIMEOUT_MS
    });
    found[f.id] = { key: zoneCoordKey(coords.lat, coords.lon), status, codes, checkedAt };
  });

  const stored = (await storage.get(KV_KEYS.FACILITY_ZONE_CODES, "json")) || {};
  const next = {};
  for (const f of facilities) {
    const entry = found[f.id] || stored[f.id];
    const coords = getFacilityCoords(f);
    if (entry && coords && entry.key === zoneCoordKey(coords.lat, coords.lon)) next[f.id] = entry;
  }
  await storage.put(KV_KEYS.FACILITY_ZONE_CODES, JSON.stringify(next));
  return due.length;
}
