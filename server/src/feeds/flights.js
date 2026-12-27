// server/src/feeds/flights.js
// Ponytail: Live ADS-B aircraft multi-provider engine (OpenSky, Flightradar24, adsb.lol, adsb.fi). Free, no API key.

import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";

const MAX_RADIUS_NM = 250;
const MAX_LOOKUPS = 10;
const CACHE_TTL_MS = 8000;
const CACHE_MAX_ENTRIES = 200;

// Whitelisted lookup fields -> upstream path segment per provider
const LOOKUP_PATHS = {
  callsign: { lol: "callsign", fi: "callsign" },
  reg: { lol: "reg", fi: "registration" },
  hex: { lol: "hex", fi: "hex" },
  squawk: { lol: "sqk", fi: "sqk" },
  type: { lol: "type", fi: "type" },
  airline: { lol: "callsign", fi: "callsign" }
};

const SAFE_VALUE = /^[A-Za-z0-9*?-]{1,16}$/;

/**
 * Parses "callsign:AAL123,reg:N123AB" into validated [{ field, value }].
 * Throws on unknown fields or unsafe values (prevents upstream path injection).
 */
export function parseLookups(raw) {
  if (!raw) return [];
  const items = String(raw)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length > MAX_LOOKUPS) throw new Error(`Too many lookups (max ${MAX_LOOKUPS})`);
  return items.map((item) => {
    const idx = item.indexOf(":");
    const field = item.slice(0, idx).toLowerCase();
    const value = item.slice(idx + 1).trim();
    if (idx < 1 || !LOOKUP_PATHS[field] || !SAFE_VALUE.test(value)) {
      throw new Error(`Invalid lookup "${item}"`);
    }
    return { field, value: field === "hex" ? value.toLowerCase() : value.toUpperCase() };
  });
}

/** Normalizes a readsb/tar1090 aircraft record into the app's flight schema. */
export function normalizeAircraft(ac) {
  const lat = Number(ac.lat ?? ac.lastPosition?.lat);
  const lon = Number(ac.lon ?? ac.lastPosition?.lon);
  if (!ac.hex || Number.isNaN(lat) || Number.isNaN(lon)) return null;
  const callsign = String(ac.flight || "")
    .trim()
    .toUpperCase();
  const onGround = ac.alt_baro === "ground";
  const altitude = onGround ? 0 : Number(ac.alt_baro ?? ac.alt_geom);
  const airlineMatch = callsign.match(/^([A-Z]{3})\d/);
  return {
    hex: String(ac.hex).toLowerCase().replace(/^~/, ""),
    callsign,
    registration: String(ac.r || "").toUpperCase(),
    type: String(ac.t || "").toUpperCase(),
    typeDesc: ac.desc || "",
    operator: ac.ownOp || "",
    airline: airlineMatch ? airlineMatch[1] : "",
    lat,
    lon,
    altitude: Number.isNaN(altitude) ? null : altitude,
    onGround,
    speedKts: ac.gs != null ? Math.round(Number(ac.gs)) : null,
    track: ac.track != null ? Number(ac.track) : ac.true_heading != null ? Number(ac.true_heading) : null,
    verticalRate: ac.baro_rate != null ? Number(ac.baro_rate) : ac.geom_rate != null ? Number(ac.geom_rate) : null,
    squawk: ac.squawk || "",
    emergency: ["7500", "7600", "7700"].includes(ac.squawk) || (ac.emergency && ac.emergency !== "none") ? true : false,
    category: ac.category || "",
    military: Boolean(Number(ac.dbFlags) & 1),
    seen: ac.seen != null ? Number(ac.seen) : null
  };
}

/** Normalizes an OpenSky Network state vector into the app's flight schema. */
export function normalizeOpenSkyState(state) {
  if (!Array.isArray(state) || !state[0]) return null;
  const hex = String(state[0]).toLowerCase();
  const lon = Number(state[5]);
  const lat = Number(state[6]);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return null;

  const callsign = String(state[1] || "")
    .trim()
    .toUpperCase();
  const onGround = Boolean(state[8]);
  const altitudeM = state[7] != null ? Number(state[7]) : null;
  const altitude = onGround ? 0 : altitudeM != null ? Math.round(altitudeM * 3.28084) : null;
  const speedKts = state[9] != null ? Math.round(Number(state[9]) * 1.94384) : null;
  const track = state[10] != null ? Math.round(Number(state[10])) : null;
  const verticalRate = state[11] != null ? Math.round(Number(state[11]) * 196.85) : null;
  const squawk = String(state[14] || "").trim();
  const airlineMatch = callsign.match(/^([A-Z]{3})\d/);

  return {
    hex,
    callsign,
    registration: "",
    type: "",
    typeDesc: "",
    operator: state[2] || "",
    airline: airlineMatch ? airlineMatch[1] : "",
    lat,
    lon,
    altitude,
    onGround,
    speedKts,
    track,
    verticalRate,
    squawk,
    emergency: ["7500", "7600", "7700"].includes(squawk),
    category: "",
    military: false,
    seen: state[4] != null ? Math.max(0, Math.round(Date.now() / 1000 - Number(state[4]))) : null
  };
}

/** Normalizes a Flightradar24 feed vector into the app's flight schema. */
export function normalizeFlightradar(id, val) {
  if (!Array.isArray(val) || val.length < 10) return null;
  const lat = Number(val[1]);
  const lon = Number(val[2]);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return null;

  const hex = String(val[0] || id).toLowerCase();
  const track = val[3] != null ? Number(val[3]) : null;
  const altitude = val[4] != null ? Number(val[4]) : null;
  const speedKts = val[5] != null ? Number(val[5]) : null;
  const type = String(val[8] || "").toUpperCase();
  const registration = String(val[9] || "").toUpperCase();
  const callsign = String(val[16] || val[13] || id)
    .trim()
    .toUpperCase();
  const airlineMatch = callsign.match(/^([A-Z]{3})\d/);

  return {
    hex,
    callsign,
    registration,
    type,
    typeDesc: "",
    operator: "",
    airline: airlineMatch ? airlineMatch[1] : "",
    lat,
    lon,
    altitude,
    onGround: altitude === 0,
    speedKts,
    track,
    verticalRate: null,
    squawk: "",
    emergency: false,
    category: "",
    military: false,
    seen: null
  };
}

function matchWildcardPattern(str, pattern) {
  if (!str) return false;
  if (!pattern || pattern === "*") return true;
  const s = String(str).toUpperCase().trim();
  const p = String(pattern).toUpperCase().trim();
  if (s === p) return true;
  if (p.includes("*") || p.includes("?")) {
    const rx =
      "^" +
      p
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".") +
      "$";
    try {
      return new RegExp(rx, "i").test(s);
    } catch {
      return s.includes(p.replace(/[*?]/g, ""));
    }
  }
  return s.includes(p);
}

async function fetchJsonCached(url, timeoutMs = FETCH_TIMEOUTS.flights) {
  if (!globalThis.__flightCache) globalThis.__flightCache = new Map();
  const cache = globalThis.__flightCache;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < CACHE_TTL_MS) {
    // Refresh recency for LRU eviction
    cache.delete(url);
    cache.set(url, hit);
    return hit.data;
  }
  if (hit) {
    cache.delete(url);
  }

  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        Accept: "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
      }
    },
    timeoutMs
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 100)}`);
  }
  const data = await res.json();
  if (cache.has(url)) {
    cache.delete(url);
  } else {
    while (cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
  }
  cache.set(url, { t: Date.now(), data });
  return data;
}

// Point-based query trying Flightradar24 first (fast path <250ms), then OpenSky Network, then adsb.lol / adsb.fi
async function fetchPointAircraft(lat, lon, radiusNm) {
  const qLat = Math.round(lat * 100) / 100 || 0;
  const qLon = Math.round(lon * 100) / 100 || 0;
  const r = Math.max(1, Math.min(MAX_RADIUS_NM, Math.round(radiusNm || MAX_RADIUS_NM)));
  const deltaLat = r / 60;
  const cosLat = Math.max(0.01, Math.cos((qLat * Math.PI) / 180));
  const deltaLon = r / (60 * cosLat);
  const lamin = Math.max(-90, qLat - deltaLat).toFixed(2);
  const lamax = Math.min(90, qLat + deltaLat).toFixed(2);
  const lomin = Math.max(-180, qLon - deltaLon).toFixed(2);
  const lomax = Math.min(180, qLon + deltaLon).toFixed(2);

  // 1. Try Flightradar24 Public Feed (fast global CDN, <250ms latency)
  try {
    const frUrl = `https://data-cloud.flightradar24.com/zones/fcgi/feed.js?bounds=${lamax},${lamin},${lomin},${lomax}`;
    const data = await fetchJsonCached(frUrl, 3000);
    if (data && typeof data === "object") {
      const list = [];
      for (const [k, v] of Object.entries(data)) {
        if (Array.isArray(v)) {
          const ac = normalizeFlightradar(k, v);
          if (ac) list.push(ac);
        }
      }
      if (list.length > 0) return { list, provider: "flightradar24" };
    }
  } catch (err) {
    // try next provider
  }

  // 2. Try OpenSky Network (official academic open ADS-B API, bounded 2.5s timeout)
  try {
    const osUrl = `https://opensky-network.org/api/states/all?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`;
    const data = await fetchJsonCached(osUrl, 2500);
    if (Array.isArray(data.states)) {
      const list = data.states.map(normalizeOpenSkyState).filter(Boolean);
      if (list.length > 0) return { list, provider: "opensky" };
    }
  } catch (err) {
    // try next provider
  }

  // 3. Fall back to readsb/tar1090 endpoints (adsb.lol / adsb.fi)
  const la = qLat.toFixed(2);
  const lo = qLon.toFixed(2);
  return await fetchWithFallback(`point/${la}/${lo}/${r}`, `lat/${la}/lon/${lo}/dist/${r}`);
}

async function fetchWithFallback(lolPath, fiPath) {
  let lolErr = null;
  try {
    const data = await fetchJsonCached(`https://api.adsb.lol/v2/${lolPath}`, 2500);
    return { list: data.ac || data.aircraft || [], provider: "adsb.lol" };
  } catch (err) {
    lolErr = err.message;
  }

  try {
    const data = await fetchJsonCached(`https://opendata.adsb.fi/api/v2/${fiPath}`, 2500);
    return { list: data.ac || data.aircraft || [], provider: "adsb.fi" };
  } catch (fiErr) {
    throw new Error(`[adsb.lol: ${lolErr}; adsb.fi: ${fiErr.message}]`);
  }
}

/**
 * Fetches aircraft around a point and/or by explicit global lookups, merged and deduped by hex.
 * @param {{ lat?: number, lon?: number, radiusNm?: number, lookups?: Array<{field,value}> }} opts
 */
export async function fetchAircraft({ lat, lon, radiusNm, lookups = [] } = {}) {
  const tasks = [];
  if (typeof lat === "number" && typeof lon === "number") {
    tasks.push(fetchPointAircraft(lat, lon, radiusNm));
  }

  const wildcardLookups = [];
  for (const { field, value } of lookups) {
    if (value.includes("*") || value.includes("?")) {
      wildcardLookups.push({ field, value });
    } else {
      const p = LOOKUP_PATHS[field];
      if (p) {
        const v = encodeURIComponent(value);
        tasks.push(fetchWithFallback(`${p.lol}/${v}`, `${p.fi}/${v}`));
      }
    }
  }

  const results = await Promise.allSettled(tasks);
  const byHex = new Map();
  const providers = new Set();
  let failures = 0;
  for (const r of results) {
    if (r.status !== "fulfilled") {
      failures++;
      continue;
    }
    providers.add(r.value.provider);
    for (const raw of r.value.list) {
      // Could already be normalized if from OpenSky/Flightradar
      const ac = raw.hex && raw.lat != null ? raw : normalizeAircraft(raw);
      if (ac && ac.hex) byHex.set(ac.hex, ac);
    }
  }
  if (tasks.length > 0 && failures === tasks.length) {
    const reasons = results.map((r) => r.reason?.message || String(r.reason)).join(", ");
    throw new Error(`All ADS-B upstream providers failed: ${reasons}`);
  }

  let list = Array.from(byHex.values());
  if (wildcardLookups.length > 0) {
    list = list.filter((ac) => {
      return wildcardLookups.some(({ field, value }) => {
        if (field === "callsign") return matchWildcardPattern(ac.callsign, value);
        if (field === "reg") return matchWildcardPattern(ac.registration, value);
        if (field === "hex") return matchWildcardPattern(ac.hex, value);
        if (field === "type") return matchWildcardPattern(ac.type, value) || matchWildcardPattern(ac.typeDesc, value);
        if (field === "airline")
          return matchWildcardPattern(ac.airline, value) || matchWildcardPattern(ac.operator, value);
        if (field === "squawk") return matchWildcardPattern(ac.squawk, value);
        return false;
      });
    });
  }

  return { aircraft: list, providers: Array.from(providers), failures };
}
