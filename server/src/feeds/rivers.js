// server/src/feeds/rivers.js
// On-demand river height gauge map layer from the USGS Water Data API, which replaces WaterServices (off in 2027).
// Map-only browsable layer — never polled by cron or used for alerting.

import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";

const riversMapCache = new Map(); // cacheKey -> { timestamp, payload }
const MAX_CACHE_ENTRIES = 40;
/** The service also lists sensors that stopped years ago. */
const MAX_READING_AGE_MS = 24 * 3_600_000;
const siteNames = new Map(); // site id -> name. Names don't change.
const MAX_SITE_NAMES = 5000;

async function fetchUsgs(path) {
  const res = await fetchWithTimeout(
    `${FEED_ENDPOINTS.rivers}${path}`,
    { headers: { Accept: "application/json" } },
    FETCH_TIMEOUTS.rivers
  );
  if (!res.ok) throw new Error(`USGS Water Data API error HTTP ${res.status}`);
  return res.json();
}

/** Looks up names that aren't known yet. Gauges are still shown if this fails. */
async function loadSiteNames(siteIds) {
  const missing = siteIds.filter((id) => !siteNames.has(id));
  if (missing.length === 0) return;
  try {
    const query = new URLSearchParams({
      f: "json",
      id: missing.join(","),
      properties: "monitoring_location_name",
      skipGeometry: "true",
      limit: String(missing.length)
    });
    const data = await fetchUsgs(`monitoring-locations/items?${query}`);
    if (siteNames.size + missing.length > MAX_SITE_NAMES) siteNames.clear();
    for (const site of data?.features || []) {
      const name = String(site?.properties?.monitoring_location_name || "").trim();
      if (name) siteNames.set(site.id, name);
    }
  } catch (err) {
    console.warn("[RIVERS] Names unavailable:", err?.message || err);
  }
}

export function _resetRiversMapCache() {
  riversMapCache.clear();
  siteNames.clear();
}

/**
 * Parses a "west,south,east,north" query string into a validated numeric bbox object.
 */
export function parseViewportBbox(rawBbox) {
  if (!rawBbox || typeof rawBbox !== "string") return null;
  const parts = rawBbox.split(",").map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  let [west, south, east, north] = parts;
  west = Math.max(-180, Math.min(180, west));
  east = Math.max(-180, Math.min(180, east));
  south = Math.max(-90, Math.min(90, south));
  north = Math.max(-90, Math.min(90, north));
  if (east <= west || north <= south) return null;
  return {
    west: Number(west.toFixed(4)),
    south: Number(south.toFixed(4)),
    east: Number(east.toFixed(4)),
    north: Number(north.toFixed(4)),
    areaDeg2: Number(((east - west) * (north - south)).toFixed(3))
  };
}

/**
 * Fetches live USGS NWIS river height gauges (parameterCd=00065) for the requested
 * map viewport bounding box. Enforces USGS's 25 deg^2 bBox area limit.
 */
export async function fetchUsgsMapRiverGauges(bbox) {
  const now = Date.now();
  const maxArea = FEED_DEFAULTS.rivers.maxBboxAreaDeg2;

  if (!bbox || !Number.isFinite(bbox.areaDeg2)) {
    return {
      type: "FeatureCollection",
      provider: "rivers",
      mapOnly: true,
      zoomRequired: true,
      minZoom: FEED_DEFAULTS.rivers.minZoom,
      count: 0,
      features: []
    };
  }

  if (bbox.areaDeg2 > maxArea) {
    return {
      type: "FeatureCollection",
      provider: "rivers",
      mapOnly: true,
      zoomRequired: true,
      minZoom: FEED_DEFAULTS.rivers.minZoom,
      maxBboxAreaDeg2: maxArea,
      count: 0,
      features: []
    };
  }

  // Round bbox to 0.1 deg for high cache reuse during minor pans
  const rW = (Math.floor(bbox.west * 10) / 10).toFixed(1);
  const rS = (Math.floor(bbox.south * 10) / 10).toFixed(1);
  const rE = (Math.ceil(bbox.east * 10) / 10).toFixed(1);
  const rN = (Math.ceil(bbox.north * 10) / 10).toFixed(1);
  // Ensure rounded bbox still respects USGS 25 deg^2 cap
  const roundedArea = (Number(rE) - Number(rW)) * (Number(rN) - Number(rS));
  const qW = roundedArea <= 24.5 ? rW : bbox.west.toFixed(4);
  const qS = roundedArea <= 24.5 ? rS : bbox.south.toFixed(4);
  const qE = roundedArea <= 24.5 ? rE : bbox.east.toFixed(4);
  const qN = roundedArea <= 24.5 ? rN : bbox.north.toFixed(4);

  const cacheKey = `${qW},${qS},${qE},${qN}`;
  const cached = riversMapCache.get(cacheKey);
  if (cached && now - cached.timestamp < FEED_DEFAULTS.rivers.cacheTtlMs) {
    return cached.payload;
  }

  const since = new Date(now - MAX_READING_AGE_MS).toISOString().slice(0, 19);
  const query = new URLSearchParams({
    f: "json",
    parameter_code: "00065",
    bbox: `${qW},${qS},${qE},${qN}`,
    time: `${since}Z/..`,
    properties: "monitoring_location_id,value,time",
    limit: "2000"
  });
  let data;
  try {
    data = await fetchUsgs(`latest-continuous/items?${query}`);
  } catch (err) {
    if (cached) return cached.payload;
    throw err;
  }

  const newest = new Map(); // site id -> its newest reading, as a site can have more than one sensor
  for (const feature of Array.isArray(data?.features) ? data.features : []) {
    const { monitoring_location_id: siteId, value, time } = feature?.properties || {};
    const [lon, lat] = feature?.geometry?.coordinates || [];
    const gaugeHeightFt = value === null || value === "" ? Number.NaN : Number(value);
    const observed = Date.parse(time);
    if (!siteId || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(gaugeHeightFt)) continue;
    if (gaugeHeightFt < -100 || !(now - observed <= MAX_READING_AGE_MS)) continue;
    if (!newest.has(siteId) || newest.get(siteId).observed < observed) {
      newest.set(siteId, { lat, lon, gaugeHeightFt, observed });
    }
  }

  const maxFeatures = FEED_DEFAULTS.rivers.maxFeatures;
  const shown = [...newest].slice(0, maxFeatures);
  await loadSiteNames(shown.map(([siteId]) => siteId));
  const features = shown.map(([siteId, { lat, lon, gaugeHeightFt, observed }]) => {
    const siteCode = siteId.replace(/^USGS-/, "");
    return {
      type: "Feature",
      id: `usgs:gauge:${siteCode}`,
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: {
        siteCode,
        siteName: siteNames.get(siteId) || "USGS River Gauge",
        gaugeHeightFt: Number(gaugeHeightFt.toFixed(2)),
        observedAt: new Date(observed).toISOString(),
        usgsUrl: `https://waterdata.usgs.gov/monitoring-location/${encodeURIComponent(siteId)}/`
      }
    };
  });

  const payload = {
    type: "FeatureCollection",
    provider: "rivers",
    mapOnly: true,
    zoomRequired: false,
    generatedAt: new Date(now).toISOString(),
    totalInViewport: newest.size,
    count: features.length,
    truncated: newest.size > maxFeatures,
    features
  };

  if (riversMapCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = riversMapCache.keys().next().value;
    riversMapCache.delete(oldestKey);
  }
  riversMapCache.set(cacheKey, { timestamp: now, payload });

  return payload;
}
