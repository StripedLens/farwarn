// server/src/feeds/flights.js
// Live aircraft for the map, from one source at a time: adsb.lol (default, no key) or FlyItalyADSB (the team's key).

import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";

const MAX_RADIUS_NM = 250;
const MAX_LOOKUPS = 10;
const CACHE_MAX_ENTRIES = 200;

const AREA_STEP_DEG = 0.25;
const RADIUS_STEPS_NM = [25, 50, 100, 150, 200, 250];

export const FLIGHT_SOURCES = Object.freeze({
  adsblol: Object.freeze({
    name: "adsb.lol",
    base: "https://api.adsb.lol/v2",
    refreshSeconds: Object.freeze([30, 60])
  }),
  flyitaly: Object.freeze({
    name: "FlyItalyADSB",
    base: "https://api.flyitalyadsb.com/api/aircraft/v2",
    refreshSeconds: Object.freeze([10, 15, 30, 60])
  })
});

// Lookup fields people may search by, and the path both sources use for them
const LOOKUP_PATHS = {
  callsign: "callsign",
  reg: "reg",
  hex: "hex",
  squawk: "sqk",
  type: "type",
  airline: "callsign"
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
    emergency: !!(["7500", "7600", "7700"].includes(ac.squawk) || (ac.emergency && ac.emergency !== "none")),
    category: ac.category || "",
    military: Boolean(Number(ac.dbFlags) & 1),
    seen: ac.seen != null ? Number(ac.seen) : null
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

const usageBySource = new Map(); // source -> { used, limit, remaining, period, at }

/** What the flight service last said about its request allowance, or null before the first answer. */
export function getFlightUsage(source) {
  return usageBySource.get(source) || null;
}

const headerNumber = (headers, name) => {
  const raw = headers?.get?.(name);
  const n = raw === null || raw === undefined || raw === "" ? Number.NaN : Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
};

/** Reads the allowance from the answer's headers: a month for FlyItalyADSB, a day for adsb.lol. */
export function readFlightUsage(source, headers, now = Date.now()) {
  const monthly = source === "flyitaly";
  const limit = headerNumber(headers, monthly ? "X-FIA-Quota-Month" : "x-ratelimit-limit");
  const used = monthly ? headerNumber(headers, "X-FIA-Used-Month") : null;
  const left = monthly ? null : headerNumber(headers, "x-ratelimit-remaining");
  if (limit === null || (used === null && left === null)) return null;
  const remaining = Math.max(0, left ?? limit - used);
  return { used: used ?? limit - remaining, limit, remaining, period: monthly ? "month" : "day", at: now };
}

/** The flight service refused because its request allowance is used up. */
export class FlightLimitError extends Error {
  constructor(source, retryAfter) {
    super(
      source === "flyitaly"
        ? "FlyItalyADSB's request limit has been reached."
        : "adsb.lol's free daily requests are used up. Switch to FlyItalyADSB in Settings > Map data, or try again later."
    );
    this.code = "flight_limit";
    this.retryAfter = Math.max(1, Math.min(86400, Number(retryAfter) || 60));
  }
}

async function fetchFlights(source, path, apiKey, ttlMs) {
  const provider = FLIGHT_SOURCES[source];
  const url = `${provider.base}/${path}`;
  if (!globalThis.__flightCache) globalThis.__flightCache = new Map();
  const cache = globalThis.__flightCache;
  const hit = cache.get(url);
  if (hit) cache.delete(url);
  if (hit && Date.now() - hit.t < ttlMs) {
    cache.set(url, hit); // most recently used
    return hit.data;
  }

  // Viewers of the same area share one request, also while it is still loading
  const data = (async () => {
    const headers = { Accept: "application/json", "User-Agent": "FarWarn flight map" };
    if (source === "flyitaly") headers["X-Api-Key"] = apiKey;
    const res = await fetchWithTimeout(url, { headers }, FETCH_TIMEOUTS.flights);
    const usage = readFlightUsage(source, res.headers);
    if (usage) usageBySource.set(source, usage);
    if (res.status === 429) throw new FlightLimitError(source, res.headers?.get?.("Retry-After"));
    if (source === "flyitaly" && res.status === 401) throw new Error("FlyItalyADSB didn't accept the saved key.");
    if (!res.ok) throw new Error(`${provider.name} answered HTTP ${res.status}`);
    const body = await res.json();
    return body.ac || body.aircraft || [];
  })();
  while (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
  const entry = { t: Date.now(), data };
  cache.set(url, entry);
  data.catch(() => {
    if (cache.get(url) === entry) cache.delete(url);
  });
  return data;
}

/** Rounds the area so people looking at nearly the same place share one request. The circle still covers the view. */
export function sharedFlightArea(lat, lon, radiusNm) {
  const snap = (v) => Math.round(v / AREA_STEP_DEG) * AREA_STEP_DEG || 0;
  const qLat = snap(lat);
  const qLon = snap(lon);
  const kLon = Math.cos((lat * Math.PI) / 180);
  const moved = Math.hypot(lat - qLat, (lon - qLon) * kLon) * 60;
  const wanted = Math.max(1, Math.min(MAX_RADIUS_NM, Number(radiusNm) || MAX_RADIUS_NM)) + moved;
  return {
    lat: qLat.toFixed(2),
    lon: qLon.toFixed(2),
    radius: RADIUS_STEPS_NM.find((r) => r >= wanted) || MAX_RADIUS_NM
  };
}

/**
 * Fetches aircraft around a point and/or by explicit global lookups, merged and deduped by hex.
 * @param {{ lat?: number, lon?: number, radiusNm?: number, lookups?: Array<{field,value}>,
 *   source?: "adsblol"|"flyitaly", apiKey?: string, refreshSeconds?: number }} opts
 */
export async function fetchAircraft({
  lat,
  lon,
  radiusNm,
  lookups = [],
  source = "adsblol",
  apiKey = "",
  refreshSeconds = 30
} = {}) {
  // A second less than the refresh, so the next refresh always gets new positions
  const ttlMs = Math.max(5, refreshSeconds - 1) * 1000;
  const ask = (path) => fetchFlights(source, path, apiKey, ttlMs);
  const tasks = [];
  if (typeof lat === "number" && typeof lon === "number") {
    const area = sharedFlightArea(lat, lon, radiusNm);
    tasks.push(ask(`point/${area.lat}/${area.lon}/${area.radius}`));
  }

  const wildcardLookups = [];
  for (const { field, value } of lookups) {
    if (value.includes("*") || value.includes("?")) {
      wildcardLookups.push({ field, value });
    } else {
      const p = LOOKUP_PATHS[field];
      if (p) {
        tasks.push(ask(`${p}/${encodeURIComponent(value)}`));
      }
    }
  }

  const results = await Promise.allSettled(tasks);
  const byHex = new Map();
  let failures = 0;
  for (const r of results) {
    if (r.status !== "fulfilled") {
      failures++;
      continue;
    }
    for (const raw of r.value) {
      const ac = normalizeAircraft(raw);
      if (ac?.hex) byHex.set(ac.hex, ac);
    }
  }
  if (tasks.length > 0 && failures === tasks.length) {
    throw results.find((r) => r.reason instanceof FlightLimitError)?.reason || results[0].reason;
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

  return { aircraft: list, source, providers: [FLIGHT_SOURCES[source].name], failures };
}
