// web/src/core/geocoder.js
// Shared frontend geocoding client with parallel US Census + Photon lookups,
// zero-match Nominatim fallback through a serialized rate-limited queue,
// AbortSignal cancellation, in-flight promise deduplication, and bounded LRU cache.

import { normalizeStateCode, isUsJurisdiction } from "./utils.js";

export const DEFAULT_CACHE_MAX_SIZE = 256;
export const DEFAULT_NOMINATIM_MIN_INTERVAL_MS = 1000;

let cacheMaxSize = DEFAULT_CACHE_MAX_SIZE;
let nominatimMinIntervalMs = DEFAULT_NOMINATIM_MIN_INTERVAL_MS;

// Bounded LRU cache (Map preserves insertion order; oldest entry is first)
const geocodeCache = new Map();

// In-flight deduplication map: cacheKey -> { controller, promise, activeCallers, nonAbortable }
const inFlightRequests = new Map();

// Serialized Nominatim queue state (max 1 concurrent request)
const nominatimQueue = [];
let nominatimQueueRunning = false;
let lastNominatimRequestAt = 0;

// Lightweight telemetry counters for diagnostics & tests
const geocoderStats = {
  cacheHits: 0,
  cacheMisses: 0,
  inFlightDedupHits: 0,
  nominatimQueued: 0,
  nominatimActive: 0,
  nominatimMaxConcurrent: 0
};

export function createAbortError() {
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

export function isAbortError(err) {
  return Boolean(err && (err.name === "AbortError" || err.code === 20));
}

export function normalizeCacheQuery(query) {
  return String(query || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function buildCacheKey(mode, query) {
  return `${mode}::${normalizeCacheQuery(query)}`;
}

function getFromCache(key) {
  if (!geocodeCache.has(key)) return undefined;
  const val = geocodeCache.get(key);
  // Refresh recency for LRU
  geocodeCache.delete(key);
  geocodeCache.set(key, val);
  return val;
}

function setInCache(key, value) {
  if (cacheMaxSize <= 0) return;
  if (geocodeCache.has(key)) {
    geocodeCache.delete(key);
  }
  geocodeCache.set(key, value);
  while (geocodeCache.size > cacheMaxSize) {
    const oldestKey = geocodeCache.keys().next().value;
    geocodeCache.delete(oldestKey);
  }
}

const PHOTON_US_BBOX = "-179.15,17.67,-64.56,71.39";
const PHOTON_US_BIAS_LAT = 39.8283;
const PHOTON_US_BIAS_LON = -98.5795;
const PHOTON_SUGGESTIONS_LIMIT = 15;

export function normalizeCandidateExtent(provider, item, stateCode = "") {
  if (!item) return null;
  let south = NaN;
  let west = NaN;
  let north = NaN;
  let east = NaN;

  if (provider === "photon") {
    const ext = item.properties?.extent;
    if (!Array.isArray(ext) || ext.length !== 4) return null;
    const lonA = Number(ext[0]);
    const latA = Number(ext[1]);
    const lonB = Number(ext[2]);
    const latB = Number(ext[3]);
    south = Math.min(latA, latB);
    north = Math.max(latA, latB);
    west = Math.min(lonA, lonB);
    east = Math.max(lonA, lonB);
  } else if (provider === "nominatim") {
    const bb = item.boundingbox;
    if (!Array.isArray(bb) || bb.length !== 4) return null;
    const latA = Number(bb[0]);
    const latB = Number(bb[1]);
    const lonA = Number(bb[2]);
    const lonB = Number(bb[3]);
    south = Math.min(latA, latB);
    north = Math.max(latA, latB);
    west = Math.min(lonA, lonB);
    east = Math.max(lonA, lonB);
  } else {
    return null;
  }

  if (!Number.isFinite(south) || !Number.isFinite(west) || !Number.isFinite(north) || !Number.isFinite(east)) {
    return null;
  }
  if (south < -90 || north > 90 || west < -180 || east > 180 || south > north || west > east) {
    return null;
  }
  if (south === north && west === east) {
    return null;
  }
  if (east - west > 180) {
    if (String(stateCode || "").toUpperCase() === "AK") {
      west = -172.5;
      east = -129.9;
    } else {
      return null;
    }
  }

  return { south, west, north, east };
}

function inferPlaceType(provider, item, fields) {
  const { street, city, county, stateCode } = fields;
  if (provider === "photon") {
    const p = item?.properties || {};
    const pType = String(p.type || "").toLowerCase();
    const osmVal = String(p.osm_value || "").toLowerCase();
    if (pType === "state" || osmVal === "state") return "state";
    if (pType === "county" || osmVal === "county") return "county";
    if (pType === "island" || osmVal === "island" || osmVal === "islet" || osmVal === "archipelago") return "island";
    if (
      pType === "city" ||
      pType === "town" ||
      pType === "village" ||
      pType === "municipality" ||
      pType === "district" ||
      pType === "locality" ||
      osmVal === "city" ||
      osmVal === "town" ||
      osmVal === "village" ||
      osmVal === "hamlet" ||
      osmVal === "suburb"
    ) {
      return "city";
    }
    if (pType === "house" || pType === "street" || street) return "street";
  } else if (provider === "nominatim") {
    const addrType = String(item?.addresstype || item?.type || "").toLowerCase();
    if (addrType === "state") return "state";
    if (addrType === "county") return "county";
    if (addrType === "island" || addrType === "islet" || addrType === "archipelago") return "island";
    if (
      addrType === "city" ||
      addrType === "town" ||
      addrType === "village" ||
      addrType === "municipality" ||
      addrType === "hamlet" ||
      addrType === "suburb"
    ) {
      return "city";
    }
    if (addrType === "house" || addrType === "building" || addrType === "road" || addrType === "street" || street) {
      return "street";
    }
  }

  if (street) return "street";
  if (city) return "city";
  if (county) return "county";
  if (stateCode) return "state";
  return "";
}

export function normalizeAddressCandidate(provider, item, overrideHouseNum = "") {
  if (!item) return null;
  let lat = 0,
    lon = 0,
    street = "",
    city = "",
    stateCode = "",
    zip = "",
    county = "",
    fallbackDisplayName = "";

  if (provider === "census") {
    const coords = item.coordinates || {};
    lon = Number(coords.x);
    lat = Number(coords.y);
    const comps = item.addressComponents || {};
    street = [overrideHouseNum || comps.fromAddress || "", comps.preDirection, comps.streetName, comps.suffixType]
      .filter(Boolean)
      .join(" ");
    city = comps.city || "";
    stateCode = comps.state || "";
    zip = comps.zip || "";
  } else if (provider === "nominatim") {
    lat = parseFloat(item.lat);
    lon = parseFloat(item.lon);
    const addr = item.address || {};
    const house = overrideHouseNum || addr.house_number || "";
    const road = addr.road || addr.street || addr.pedestrian || addr.footway || "";
    street = [house, road].filter(Boolean).join(" ");
    city = addr.city || addr.town || addr.village || addr.municipality || "";
    stateCode = normalizeStateCode(addr.state || "");
    zip = addr.postcode || "";
    county = addr.county || "";
    if (!street && !city && !county && (item.name || addr.state)) {
      fallbackDisplayName = item.name || addr.state || "";
    }
  } else if (provider === "photon") {
    const coords = item.geometry?.coordinates || [];
    lon = coords[0];
    lat = coords[1];
    const p = item.properties || {};
    const pType = String(p.type || "").toLowerCase();
    const osmVal = String(p.osm_value || "").toLowerCase();
    const isStateFeature = pType === "state" || osmVal === "state";
    const isCountyFeature = pType === "county" || osmVal === "county";

    const house = overrideHouseNum || p.housenumber || "";
    let streetName = p.street || "";
    let cityName = p.city || p.town || p.village || "";
    if (
      !cityName &&
      (pType === "city" ||
        pType === "town" ||
        pType === "village" ||
        osmVal === "village" ||
        osmVal === "town" ||
        osmVal === "city")
    ) {
      cityName = p.name || "";
    } else if (!streetName && p.name && p.name !== cityName && !isStateFeature && !isCountyFeature) {
      streetName = p.name;
    }
    street = [house, streetName].filter(Boolean).join(" ");
    city = cityName;
    stateCode = normalizeStateCode(p.state || (isStateFeature ? p.name || "" : ""));
    zip = p.postcode || "";
    county = p.county || (isCountyFeature ? p.name || "" : "");
    if (isStateFeature && p.name) {
      fallbackDisplayName = p.name;
    }
  }

  const placeType = inferPlaceType(provider, item, { street, city, county, stateCode });
  const extent = normalizeCandidateExtent(provider, item, stateCode);
  const primaryParts =
    !street && !city && county
      ? [county, stateCode]
      : !street && !city && fallbackDisplayName
        ? [fallbackDisplayName]
        : [street, city, stateCode];
  const primaryDisplay = primaryParts.filter(Boolean).join(", ");
  return {
    source: provider,
    lat,
    lon,
    street,
    city,
    state: stateCode,
    zip,
    county,
    placeType,
    extent,
    primaryDisplay,
    raw: item
  };
}

function applyHouseNumOverride(candidates, queryHouseNum, overrideHouseNum) {
  if (!Array.isArray(candidates)) return [];
  const effectiveOverride = String(overrideHouseNum || "").trim();
  if (!effectiveOverride || effectiveOverride === queryHouseNum) {
    return candidates.map((c) => ({ ...c }));
  }
  return candidates
    .map((c) => {
      if (c && c.raw && c.source) {
        return normalizeAddressCandidate(c.source, c.raw, effectiveOverride);
      }
      return { ...c };
    })
    .filter(Boolean);
}

function abortableSleep(ms, signal) {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.reject(createAbortError());

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(createAbortError());
    }

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

function enqueueNominatimTask(taskFn, { signal, minIntervalMs } = {}) {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  const interval = typeof minIntervalMs === "number" ? minIntervalMs : nominatimMinIntervalMs;
  geocoderStats.nominatimQueued++;

  return new Promise((resolve, reject) => {
    const entry = {
      taskFn,
      signal,
      minIntervalMs: interval,
      resolve,
      reject,
      started: false,
      cancelled: false,
      cleanupAbort: null
    };

    if (signal) {
      const onAbort = () => {
        if (entry.started || entry.cancelled) return;
        entry.cancelled = true;
        const idx = nominatimQueue.indexOf(entry);
        if (idx !== -1) nominatimQueue.splice(idx, 1);
        reject(createAbortError());
      };
      signal.addEventListener("abort", onAbort, { once: true });
      entry.cleanupAbort = () => signal.removeEventListener("abort", onAbort);
    }

    nominatimQueue.push(entry);
    drainNominatimQueue();
  });
}

async function drainNominatimQueue() {
  if (nominatimQueueRunning) return;
  nominatimQueueRunning = true;

  try {
    while (nominatimQueue.length > 0) {
      const entry = nominatimQueue.shift();
      if (!entry || entry.cancelled) continue;

      if (entry.cleanupAbort) {
        entry.cleanupAbort();
        entry.cleanupAbort = null;
      }

      if (entry.signal?.aborted) {
        entry.reject(createAbortError());
        continue;
      }

      const elapsed = lastNominatimRequestAt > 0 ? Date.now() - lastNominatimRequestAt : Infinity;
      const waitMs = entry.minIntervalMs > 0 ? Math.max(0, entry.minIntervalMs - elapsed) : 0;

      if (waitMs > 0) {
        try {
          await abortableSleep(waitMs, entry.signal);
        } catch (err) {
          entry.reject(err);
          continue;
        }
      }

      if (entry.signal?.aborted) {
        entry.reject(createAbortError());
        continue;
      }

      entry.started = true;
      geocoderStats.nominatimActive++;
      if (geocoderStats.nominatimActive > geocoderStats.nominatimMaxConcurrent) {
        geocoderStats.nominatimMaxConcurrent = geocoderStats.nominatimActive;
      }

      try {
        lastNominatimRequestAt = Date.now();
        const result = await entry.taskFn();
        entry.resolve(result);
      } catch (err) {
        entry.reject(err);
      } finally {
        geocoderStats.nominatimActive = Math.max(0, geocoderStats.nominatimActive - 1);
      }
    }
  } finally {
    nominatimQueueRunning = false;
    if (nominatimQueue.length > 0) {
      drainNominatimQueue();
    }
  }
}

async function fetchCensusCandidates(query, houseNum, { signal, limit = 5 } = {}) {
  if (signal?.aborted) throw createAbortError();
  const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(query)}&benchmark=Public_AR_Current&format=json`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return { ok: false, candidates: [] };
    const data = await res.json();
    const matches = data?.result?.addressMatches || [];
    const candidates = [];
    for (const m of matches.slice(0, limit)) {
      const norm = normalizeAddressCandidate("census", m, houseNum);
      if (norm && isUsJurisdiction(norm)) {
        candidates.push(norm);
      }
    }
    return { ok: true, candidates };
  } catch (err) {
    if (isAbortError(err) || signal?.aborted) throw createAbortError();
    return { ok: false, candidates: [] };
  }
}

async function fetchPhotonCandidates(query, houseNum, { signal, mode = "suggestions" } = {}) {
  if (signal?.aborted) throw createAbortError();
  const url =
    mode === "geocode"
      ? `https://photon.komoot.io/api/?limit=5&countrycode=US&q=${encodeURIComponent(query)}`
      : `https://photon.komoot.io/api/?limit=${PHOTON_SUGGESTIONS_LIMIT}&bbox=${PHOTON_US_BBOX}&lat=${PHOTON_US_BIAS_LAT}&lon=${PHOTON_US_BIAS_LON}&q=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return { ok: false, candidates: [] };
    const data = await res.json();
    const candidates = [];
    for (const f of data?.features || []) {
      const norm = normalizeAddressCandidate("photon", f, houseNum);
      if (norm && isUsJurisdiction(norm)) {
        candidates.push(norm);
      }
    }
    return { ok: true, candidates };
  } catch (err) {
    if (isAbortError(err) || signal?.aborted) throw createAbortError();
    return { ok: false, candidates: [] };
  }
}

async function fetchNominatimCandidates(query, houseNum, { signal, minIntervalMs } = {}) {
  return enqueueNominatimTask(
    async () => {
      if (signal?.aborted) throw createAbortError();
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=us,pr,vi,gu,mp,as&q=${encodeURIComponent(query)}`;
      try {
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
          signal
        });
        if (!res.ok) return { ok: false, candidates: [] };
        const data = await res.json();
        const candidates = [];
        for (const d of Array.isArray(data) ? data : []) {
          const norm = normalizeAddressCandidate("nominatim", d, houseNum);
          if (norm && isUsJurisdiction(norm)) {
            candidates.push(norm);
          }
        }
        return { ok: true, candidates };
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) throw createAbortError();
        return { ok: false, candidates: [] };
      }
    },
    { signal, minIntervalMs }
  );
}

function mergeCandidatesCensusFirst(censusCandidates, photonCandidates, nominatimCandidates = []) {
  const merged = [];
  const seen = new Set();

  const appendUnique = (list) => {
    for (const cand of list || []) {
      if (!cand || !isUsJurisdiction(cand)) continue;
      const key = String(cand.primaryDisplay || "")
        .trim()
        .toLowerCase();
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      merged.push(cand);
    }
  };

  appendUnique(censusCandidates);
  appendUnique(photonCandidates);
  appendUnique(nominatimCandidates);
  return merged;
}

function attachCallerSignal(entry, signal) {
  if (!signal) {
    entry.nonAbortable++;
    return entry.promise;
  }
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }

  entry.activeCallers++;

  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      entry.activeCallers = Math.max(0, entry.activeCallers - 1);
      if (entry.activeCallers === 0 && entry.nonAbortable === 0) {
        entry.controller.abort();
      }
      reject(createAbortError());
    };

    signal.addEventListener("abort", onAbort, { once: true });

    entry.promise.then(
      (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
}

/**
 * Search for normalized US address candidates using parallel US Census + Photon lookups,
 * falling back to serialized rate-limited Nominatim only when primary providers return
 * zero valid US matches.
 *
 * @param {string} query
 * @param {object} [options]
 * @param {AbortSignal} [options.signal]
 * @param {"suggestions"|"geocode"} [options.mode="suggestions"]
 * @param {number} [options.limit=5]
 * @param {string} [options.overrideHouseNum=""]
 * @param {boolean} [options.allowNominatimFallback=true]
 * @param {number} [options.nominatimMinIntervalMs]
 * @returns {Promise<Array<object>>}
 */
export async function searchAddressCandidates(query, options = {}) {
  const {
    signal,
    mode = "suggestions",
    limit = 5,
    overrideHouseNum = "",
    allowNominatimFallback = true,
    nominatimMinIntervalMs: callMinIntervalMs
  } = options;

  if (signal?.aborted) {
    throw createAbortError();
  }

  const q = String(query || "").trim();
  if (q.length < 2) return [];

  const houseNumMatch = q.match(/^(\d+[\w-]*)\s+/);
  const queryHouseNum = houseNumMatch ? houseNumMatch[1] : "";
  const cacheKey = buildCacheKey(mode, q);

  const cached = getFromCache(cacheKey);
  if (cached !== undefined) {
    geocoderStats.cacheHits++;
    return applyHouseNumOverride(cached, queryHouseNum, overrideHouseNum);
  }

  let entry = inFlightRequests.get(cacheKey);
  if (entry) {
    geocoderStats.inFlightDedupHits++;
    const sharedCandidates = await attachCallerSignal(entry, signal);
    return applyHouseNumOverride(sharedCandidates, queryHouseNum, overrideHouseNum);
  }

  geocoderStats.cacheMisses++;

  const internalController = new AbortController();
  const internalSignal = internalController.signal;

  const executionPromise = (async () => {
    try {
      // 1. Query US Census and Photon in parallel
      const [censusSettled, photonSettled] = await Promise.allSettled([
        fetchCensusCandidates(q, queryHouseNum, { signal: internalSignal, limit }),
        fetchPhotonCandidates(q, queryHouseNum, { signal: internalSignal, mode })
      ]);

      if (internalSignal.aborted) {
        throw createAbortError();
      }

      const censusResult =
        censusSettled.status === "fulfilled"
          ? censusSettled.value
          : isAbortError(censusSettled.reason)
            ? (() => {
                throw createAbortError();
              })()
            : { ok: false, candidates: [] };

      const photonResult =
        photonSettled.status === "fulfilled"
          ? photonSettled.value
          : isAbortError(photonSettled.reason)
            ? (() => {
                throw createAbortError();
              })()
            : { ok: false, candidates: [] };

      let merged = mergeCandidatesCensusFirst(censusResult.candidates, photonResult.candidates);
      let anyProviderSucceeded = Boolean(censusResult.ok || photonResult.ok);

      // 2. Call Nominatim ONLY when both Census and Photon returned zero valid US matches
      if (merged.length === 0 && allowNominatimFallback) {
        if (internalSignal.aborted) {
          throw createAbortError();
        }
        const nomResult = await fetchNominatimCandidates(q, queryHouseNum, {
          signal: internalSignal,
          minIntervalMs: callMinIntervalMs
        });
        if (internalSignal.aborted) {
          throw createAbortError();
        }
        anyProviderSucceeded = anyProviderSucceeded || Boolean(nomResult.ok);
        if (nomResult.candidates.length > 0) {
          merged = mergeCandidatesCensusFirst(censusResult.candidates, photonResult.candidates, nomResult.candidates);
        }
      }

      // Never pollute the cache with failed network/HTTP errors or aborted lookups
      if (anyProviderSucceeded && !internalSignal.aborted) {
        setInCache(cacheKey, merged);
      }

      return merged;
    } finally {
      if (inFlightRequests.get(cacheKey) === entry) {
        inFlightRequests.delete(cacheKey);
      }
    }
  })();

  entry = {
    controller: internalController,
    promise: executionPromise,
    activeCallers: 0,
    nonAbortable: 0
  };
  inFlightRequests.set(cacheKey, entry);

  // Prevent unhandled rejection if all abortable callers detach before settlement
  executionPromise.catch(() => {});

  const resolvedCandidates = await attachCallerSignal(entry, signal);
  return applyHouseNumOverride(resolvedCandidates, queryHouseNum, overrideHouseNum);
}

/**
 * Progressive 3-tier US address geocoder:
 * 1. Exact full address query
 * 2. Street without house number + remaining parts (when 3+ comma-separated parts and house number present)
 * 3. City, State (last 2 comma-separated parts)
 *
 * Each tier uses the shared parallel Census+Photon helper, zero-match Nominatim queue, and LRU cache.
 *
 * @param {string} query
 * @param {object} [options]
 * @param {AbortSignal} [options.signal]
 * @param {number} [options.nominatimMinIntervalMs]
 * @returns {Promise<object|null>}
 */
export async function geocodeAddressWithFallbacks(query, options = {}) {
  if (!query || typeof query !== "string") return null;
  const q = query.trim();
  if (q.length < 3) return null;

  const { signal, nominatimMinIntervalMs: callMinIntervalMs } = options;
  if (signal?.aborted) {
    throw createAbortError();
  }

  const houseNumMatch = q.match(/^(\d+[\w-]*)\s+/);
  const houseNum = houseNumMatch ? houseNumMatch[1] : "";

  async function attemptGeocode(searchStr) {
    if (signal?.aborted) throw createAbortError();
    if (!searchStr || searchStr.trim().length < 3) return null;
    const candidates = await searchAddressCandidates(searchStr.trim(), {
      signal,
      mode: "geocode",
      limit: 5,
      overrideHouseNum: houseNum,
      allowNominatimFallback: true,
      nominatimMinIntervalMs: callMinIntervalMs
    });
    return candidates.length > 0 ? candidates[0] : null;
  }

  // 1. First attempt: exact full address query
  let result = await attemptGeocode(q);
  if (result) return result;

  // 2. Progressive Fallback: strip house number or fallback to City, State
  const parts = q
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    if (parts.length >= 3 && houseNum) {
      const streetWithoutNum = parts[0].replace(/^(\d+[\w-]*)\s+/, "");
      if (streetWithoutNum && streetWithoutNum !== parts[0]) {
        const streetCityState = [streetWithoutNum, ...parts.slice(1)].join(", ");
        result = await attemptGeocode(streetCityState);
        if (result) return result;
      }
    }

    const cityStateQuery = parts.slice(-2).join(", ");
    if (cityStateQuery.toLowerCase() !== q.toLowerCase()) {
      result = await attemptGeocode(cityStateQuery);
      if (result) return result;
    }
  }

  return null;
}

export function configureGeocoder(opts = {}) {
  if (typeof opts.cacheMaxSize === "number" && opts.cacheMaxSize >= 0) {
    cacheMaxSize = opts.cacheMaxSize;
    while (geocodeCache.size > cacheMaxSize) {
      const oldestKey = geocodeCache.keys().next().value;
      geocodeCache.delete(oldestKey);
    }
  }
  if (typeof opts.nominatimMinIntervalMs === "number" && opts.nominatimMinIntervalMs >= 0) {
    nominatimMinIntervalMs = opts.nominatimMinIntervalMs;
  }
}

export function resetGeocoderState(opts = {}) {
  for (const entry of inFlightRequests.values()) {
    try {
      entry.controller.abort();
    } catch {}
  }
  inFlightRequests.clear();
  geocodeCache.clear();
  while (nominatimQueue.length > 0) {
    const item = nominatimQueue.shift();
    if (item?.cleanupAbort) item.cleanupAbort();
    if (item && !item.cancelled) {
      item.cancelled = true;
      item.reject(createAbortError());
    }
  }
  lastNominatimRequestAt = 0;
  cacheMaxSize = typeof opts.cacheMaxSize === "number" ? opts.cacheMaxSize : DEFAULT_CACHE_MAX_SIZE;
  nominatimMinIntervalMs =
    typeof opts.nominatimMinIntervalMs === "number" ? opts.nominatimMinIntervalMs : DEFAULT_NOMINATIM_MIN_INTERVAL_MS;
  geocoderStats.cacheHits = 0;
  geocoderStats.cacheMisses = 0;
  geocoderStats.inFlightDedupHits = 0;
  geocoderStats.nominatimQueued = 0;
  geocoderStats.nominatimActive = 0;
  geocoderStats.nominatimMaxConcurrent = 0;
}

export function getGeocoderStats() {
  return {
    ...geocoderStats,
    cacheSize: geocodeCache.size,
    cacheMaxSize,
    inFlightSize: inFlightRequests.size,
    nominatimQueueLength: nominatimQueue.length,
    nominatimMinIntervalMs
  };
}
