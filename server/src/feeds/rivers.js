// server/src/feeds/rivers.js
// On-demand USGS National Water Information System (NWIS) river height gauge map layer.
// Map-only browsable layer — never polled by cron or used for alerting.

import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";

const riversMapCache = new Map(); // cacheKey -> { timestamp, payload }
const MAX_CACHE_ENTRIES = 40;

export function _resetRiversMapCache() {
  riversMapCache.clear();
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

  const url = `${FEED_ENDPOINTS.rivers}?format=json&bBox=${qW},${qS},${qE},${qN}&parameterCd=00065&siteStatus=active`;
  const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, FETCH_TIMEOUTS.rivers);
  if (!res.ok) {
    if (cached) return cached.payload;
    throw new Error(`USGS NWIS IV error HTTP ${res.status}`);
  }

  const data = await res.json();
  const timeSeries = data?.value?.timeSeries || [];
  const seenSites = new Map();

  for (const series of timeSeries) {
    const sourceInfo = series.sourceInfo || {};
    const siteCode = sourceInfo.siteCode?.[0]?.value || "";
    const siteName = sourceInfo.siteName || "USGS River Gauge";
    const geo = sourceInfo.geoLocation?.geogLocation || {};
    const lat = Number(geo.latitude);
    const lon = Number(geo.longitude);
    if (!siteCode || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const latestVal = series.values?.[0]?.value?.slice(-1)[0];
    const gaugeHeightFt = Number(latestVal?.value);
    if (!Number.isFinite(gaugeHeightFt) || gaugeHeightFt < -100 || gaugeHeightFt <= -99999) continue;

    const observedAt = latestVal?.dateTime ? new Date(latestVal.dateTime).toISOString() : null;
    if (!seenSites.has(siteCode)) {
      seenSites.set(siteCode, {
        type: "Feature",
        id: `usgs:gauge:${siteCode}`,
        geometry: {
          type: "Point",
          coordinates: [lon, lat]
        },
        properties: {
          siteCode,
          siteName,
          gaugeHeightFt: Number(gaugeHeightFt.toFixed(2)),
          observedAt,
          usgsUrl: `https://waterdata.usgs.gov/monitoring-location/${encodeURIComponent(siteCode)}/`
        }
      });
    }
  }

  const allFeatures = Array.from(seenSites.values());
  const maxFeatures = FEED_DEFAULTS.rivers.maxFeatures;
  const features = allFeatures.length > maxFeatures ? allFeatures.slice(0, maxFeatures) : allFeatures;

  const payload = {
    type: "FeatureCollection",
    provider: "rivers",
    mapOnly: true,
    zoomRequired: false,
    generatedAt: new Date(now).toISOString(),
    totalInViewport: allFeatures.length,
    count: features.length,
    truncated: allFeatures.length > maxFeatures,
    features
  };

  if (riversMapCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = riversMapCache.keys().next().value;
    riversMapCache.delete(oldestKey);
  }
  riversMapCache.set(cacheKey, { timestamp: now, payload });

  return payload;
}
