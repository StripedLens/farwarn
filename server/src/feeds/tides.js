// server/src/feeds/tides.js
// On-demand NOAA CO-OPS (Center for Operational Oceanographic Products and Services)
// coastal water level map layer.
// Map-only browsable layer — never polled by cron or used for alerting.

import { runWithConcurrency } from "../concurrency.js";
import { FETCH_TIMEOUTS, fetchWithTimeout } from "../http.js";
import { FEED_DEFAULTS, FEED_ENDPOINTS } from "../pipeline-metadata.js";

// Curated reference stations across Atlantic, Gulf, Pacific, Alaska, Hawaii, and Caribbean
// (Supplemented dynamically via NOAA mdapi when reachable)
export const CORE_COASTAL_STATIONS = [
  // Atlantic
  { id: "8443970", name: "Boston, MA", lat: 42.3539, lon: -71.0503 },
  { id: "8518750", name: "The Battery, NY", lat: 40.7006, lon: -74.0142 },
  { id: "8534720", name: "Atlantic City, NJ", lat: 39.3567, lon: -74.4183 },
  { id: "8638863", name: "CBBT, VA", lat: 36.9667, lon: -76.1133 },
  { id: "8658120", name: "Wilmington, NC", lat: 34.2267, lon: -77.9533 },
  { id: "8665530", name: "Charleston, SC", lat: 32.7817, lon: -79.925 },
  { id: "8670870", name: "Fort Pulaski, GA", lat: 32.0333, lon: -80.9017 },
  { id: "8720030", name: "Fernandina Beach, FL", lat: 30.6717, lon: -81.465 },
  { id: "8723214", name: "Virginia Key, FL", lat: 25.7317, lon: -80.1617 },
  { id: "8724580", name: "Key West, FL", lat: 24.555, lon: -81.8067 },
  // Gulf of Mexico
  { id: "8726520", name: "St. Petersburg, FL", lat: 27.76, lon: -82.6267 },
  { id: "8729840", name: "Pensacola, FL", lat: 30.4044, lon: -87.2111 },
  { id: "8735180", name: "Dauphin Island, AL", lat: 30.25, lon: -88.075 },
  { id: "8761724", name: "Grand Isle, LA", lat: 29.2633, lon: -89.9567 },
  { id: "8771450", name: "Galveston Pier 21, TX", lat: 29.31, lon: -94.7933 },
  { id: "8779770", name: "Padre Island, TX", lat: 26.06, lon: -97.1683 },
  // Pacific
  { id: "9410170", name: "San Diego, CA", lat: 32.7142, lon: -117.1736 },
  { id: "9410660", name: "Los Angeles, CA", lat: 33.72, lon: -118.2717 },
  { id: "9414290", name: "San Francisco, CA", lat: 37.8067, lon: -122.465 },
  { id: "9447130", name: "Seattle, WA", lat: 47.6017, lon: -122.3383 },
  // Alaska & Hawaii
  { id: "9455920", name: "Anchorage, AK", lat: 61.2383, lon: -149.89 },
  { id: "1612340", name: "Honolulu, HI", lat: 21.3067, lon: -157.8667 },
  // Caribbean / Territories
  { id: "9755371", name: "San Juan, PR", lat: 18.46, lon: -66.1167 },
  { id: "9751639", name: "Charlotte Amalie, VI", lat: 18.335, lon: -64.92 },
  { id: "1630000", name: "Apra Harbor, Guam", lat: 13.4433, lon: 144.655 }
];

const CORE_STATION_IDS = new Set(CORE_COASTAL_STATIONS.map((s) => s.id));
const MAX_OBS_CACHE_ENTRIES = 200;

let cachedDynamicStations = null;
let lastStationFetch = 0;
let inflightStationFetch = null;
const tidesObsCache = new Map(); // stationId -> { timestamp, feature }

export function _resetTidesStationCache() {
  cachedDynamicStations = null;
  lastStationFetch = 0;
  inflightStationFetch = null;
  tidesObsCache.clear();
}

export function _resetTidesMapCache() {
  _resetTidesStationCache();
}

/**
 * Discovers NOAA CO-OPS active water level stations (cached 24h in memory).
 */
async function getStations() {
  const now = Date.now();
  if (cachedDynamicStations && now - lastStationFetch < 24 * 3600 * 1000) {
    return cachedDynamicStations;
  }

  if (inflightStationFetch) {
    return inflightStationFetch;
  }

  const fetchPromise = (async () => {
    try {
      const res = await fetchWithTimeout(
        FEED_ENDPOINTS.tidesStations,
        {
          headers: { Accept: "application/json" }
        },
        FETCH_TIMEOUTS.tidesStations
      );
      if (res.ok) {
        const data = await res.json();
        const stations = (data.stations || [])
          .map((s) => ({
            id: String(s.id || "").trim(),
            name: String(s.name || "CO-OPS Station").trim(),
            lat: Number(s.lat),
            lon: Number(s.lng)
          }))
          .filter((s) => s.id && Number.isFinite(s.lat) && Number.isFinite(s.lon));

        if (stations.length > 50) {
          cachedDynamicStations = stations;
          lastStationFetch = Date.now();
          return stations;
        }
      }
    } catch {
      // Fall back gracefully to core reference stations
    } finally {
      if (inflightStationFetch === fetchPromise) {
        inflightStationFetch = null;
      }
    }

    return CORE_COASTAL_STATIONS;
  })();

  inflightStationFetch = fetchPromise;
  return fetchPromise;
}

function parseCoOpsTimestamp(rawTime) {
  if (!rawTime || typeof rawTime !== "string") return null;
  const trimmed = rawTime.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const withZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : `${normalized}Z`;
  const parsed = Date.parse(withZone);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function buildStationFeature(station, waterLevelFt, observedAt) {
  return {
    type: "Feature",
    id: `coops:station:${station.id}`,
    geometry: {
      type: "Point",
      coordinates: [station.lon, station.lat]
    },
    properties: {
      stationId: station.id,
      stationName: station.name,
      waterLevelFt: Number(waterLevelFt.toFixed(2)),
      datum: FEED_DEFAULTS.tides.datum,
      observedAt,
      coopsUrl: `https://tidesandcurrents.noaa.gov/stationhome.html?id=${encodeURIComponent(station.id)}`
    }
  };
}

/**
 * Fetches live NOAA CO-OPS coastal water level observations on demand for the
 * requested map viewport bounding box (short-TTL per-station cache in memory).
 * Returns a GeoJSON FeatureCollection with mapOnly: true and no flood-stage alerts.
 */
export async function fetchCoOpsMapTides(bbox = null) {
  const now = Date.now();
  const cacheTtlMs = FEED_DEFAULTS.tides.cacheTtlMs;
  const maxFeatures = FEED_DEFAULTS.tides.maxFeatures;
  const stations = await getStations();

  const hasBbox =
    bbox &&
    Number.isFinite(bbox.west) &&
    Number.isFinite(bbox.south) &&
    Number.isFinite(bbox.east) &&
    Number.isFinite(bbox.north);

  let filtered = stations;
  if (hasBbox) {
    filtered = stations.filter(
      (s) => s.lat >= bbox.south && s.lat <= bbox.north && s.lon >= bbox.west && s.lon <= bbox.east
    );
  }

  const totalInViewport = filtered.length;
  if (totalInViewport === 0) {
    return {
      type: "FeatureCollection",
      provider: "tides",
      mapOnly: true,
      generatedAt: new Date(now).toISOString(),
      totalInViewport: 0,
      count: 0,
      truncated: false,
      features: []
    };
  }

  // Prioritize core reference stations and stations closest to viewport center
  const centerLat = hasBbox ? (bbox.south + bbox.north) / 2 : 37.5;
  const centerLon = hasBbox ? (bbox.west + bbox.east) / 2 : -95.0;
  const selected = [...filtered]
    .sort((a, b) => {
      const aCore = CORE_STATION_IDS.has(a.id) ? 0 : 1;
      const bCore = CORE_STATION_IDS.has(b.id) ? 0 : 1;
      if (aCore !== bCore) return aCore - bCore;
      const da = (a.lat - centerLat) ** 2 + (a.lon - centerLon) ** 2;
      const db = (b.lat - centerLat) ** 2 + (b.lon - centerLon) ** 2;
      return da - db;
    })
    .slice(0, maxFeatures);

  const features = [];
  const toFetch = [];

  for (const station of selected) {
    const cached = tidesObsCache.get(station.id);
    if (cached && now - cached.timestamp < cacheTtlMs) {
      if (cached.feature) features.push(cached.feature);
    } else {
      toFetch.push(station);
    }
  }

  let fetchFailures = 0;
  let lastError = null;

  if (toFetch.length > 0) {
    const results = await runWithConcurrency(toFetch, 6, async (station) => {
      const url = `${FEED_ENDPOINTS.tidesData}?station=${encodeURIComponent(station.id)}&product=water_level&datum=${FEED_DEFAULTS.tides.datum}&units=english&time_zone=gmt&application=RegionAlerts&format=json&date=latest`;
      const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, FETCH_TIMEOUTS.tides);
      if (!res.ok) {
        throw new Error(`NOAA CO-OPS API error HTTP ${res.status} (station:${station.id})`);
      }
      const data = await res.json();
      if (data.error || !Array.isArray(data.data) || data.data.length === 0) {
        return { station, feature: null };
      }
      const latestObs = data.data[0];
      const waterLevelFt = Number(latestObs?.v);
      if (!Number.isFinite(waterLevelFt)) {
        return { station, feature: null };
      }
      const observedAt = parseCoOpsTimestamp(latestObs.t) || new Date(now).toISOString();
      return {
        station,
        feature: buildStationFeature(station, waterLevelFt, observedAt)
      };
    });

    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const station = toFetch[i];
      if (r.status === "fulfilled") {
        const { feature } = r.value;
        if (tidesObsCache.size >= MAX_OBS_CACHE_ENTRIES) {
          const oldestKey = tidesObsCache.keys().next().value;
          tidesObsCache.delete(oldestKey);
        }
        tidesObsCache.set(station.id, { timestamp: now, feature });
        if (feature) features.push(feature);
      } else {
        fetchFailures++;
        lastError = r.reason;
        const stale = tidesObsCache.get(station.id);
        if (stale?.feature) {
          features.push(stale.feature);
        }
      }
    }
  }

  if (toFetch.length > 0 && fetchFailures === toFetch.length && features.length === 0) {
    throw lastError || new Error("NOAA CO-OPS API unavailable");
  }

  return {
    type: "FeatureCollection",
    provider: "tides",
    mapOnly: true,
    generatedAt: new Date(now).toISOString(),
    totalInViewport,
    count: features.length,
    truncated: totalInViewport > maxFeatures,
    features
  };
}
