// server/src/feeds/ndbc.js
// On-demand NOAA National Data Buoy Center (NDBC) map layer parser.
// Map-only browsable layer — never polled by cron or used for alerting.

import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";

const MISSING_TOKENS = new Set(["MM", "99", "99.0", "99.00", "999", "999.0", "9999", "9999.0"]);

let ndbcMapCache = { timestamp: 0, features: null };

export function _resetNdbcMapCache() {
  ndbcMapCache = { timestamp: 0, features: null };
}

function parseNum(val) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s || MISSING_TOKENS.has(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function cToF(c) {
  return c === null ? null : Number(((c * 9) / 5 + 32).toFixed(1));
}

/**
 * Parses NOAA NDBC single-file global latest observations table (latest_obs.txt)
 * into GeoJSON Point features for on-demand map browsing.
 */
export function parseNdbcLatestObsTable(rawText) {
  if (!rawText || typeof rawText !== "string") return [];
  const lines = rawText.trim().split(/\r?\n/);
  if (lines.length < 3) return [];

  const headers = lines[0].replace(/^#/, "").trim().split(/\s+/);
  const idx = {};
  for (let i = 0; i < headers.length; i++) {
    idx[headers[i]] = i;
  }

  const features = [];
  for (let li = 2; li < lines.length; li++) {
    const line = lines[li].trim();
    if (!line || line.startsWith("#")) continue;
    const cols = line.split(/\s+/);
    const stn = cols[idx.STN];
    const lat = parseNum(cols[idx.LAT]);
    const lon = parseNum(cols[idx.LON]);
    if (!stn || lat === null || lon === null) continue;

    const yyyy = cols[idx.YYYY];
    const mm = cols[idx.MM];
    const dd = cols[idx.DD];
    const hh = cols[idx.hh];
    const mn = cols[idx.mm];
    let observedAt = null;
    if (yyyy && mm && dd && hh && mn) {
      const iso = `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}T${hh.padStart(2, "0")}:${mn.padStart(2, "0")}:00Z`;
      if (!Number.isNaN(Date.parse(iso))) observedAt = iso;
    }

    const wdirDeg = parseNum(cols[idx.WDIR]);
    const wspdMps = parseNum(cols[idx.WSPD]);
    const gstMps = parseNum(cols[idx.GST]);
    const wvhtM = parseNum(cols[idx.WVHT]);
    const dpdSec = parseNum(cols[idx.DPD]);
    const presMb = parseNum(cols[idx.PRES]);
    const ptdyMb = parseNum(cols[idx.PTDY]);
    const atmpC = parseNum(cols[idx.ATMP]);
    const wtmpC = parseNum(cols[idx.WTMP]);
    const visNmi = parseNum(cols[idx.VIS]);
    const tideFt = parseNum(cols[idx.TIDE]);

    const waveHeightFt = wvhtM !== null ? Number((wvhtM * 3.28084).toFixed(1)) : null;
    const windSpeedKts = wspdMps !== null ? Number((wspdMps * 1.94384).toFixed(1)) : null;
    const windSpeedMph = wspdMps !== null ? Number((wspdMps * 2.23694).toFixed(1)) : null;
    const windGustKts = gstMps !== null ? Number((gstMps * 1.94384).toFixed(1)) : null;
    const windGustMph = gstMps !== null ? Number((gstMps * 2.23694).toFixed(1)) : null;

    // Skip stations with no telemetry at all
    if (
      waveHeightFt === null &&
      windSpeedKts === null &&
      windGustKts === null &&
      presMb === null &&
      wtmpC === null &&
      atmpC === null &&
      tideFt === null
    ) {
      continue;
    }

    features.push({
      type: "Feature",
      id: `ndbc:${stn}`,
      geometry: {
        type: "Point",
        coordinates: [lon, lat]
      },
      properties: {
        stationId: stn,
        lat,
        lon,
        observedAt,
        windDirDeg: wdirDeg,
        windSpeedKts,
        windSpeedMph,
        windGustKts,
        windGustMph,
        waveHeightFt,
        waveHeightMeters: wvhtM,
        dominantWavePeriodSec: dpdSec,
        pressureMb: presMb,
        pressureTendencyMb: ptdyMb,
        airTempC: atmpC,
        airTempF: cToF(atmpC),
        waterTempC: wtmpC,
        waterTempF: cToF(wtmpC),
        visibilityNmi: visNmi,
        tideFt,
        ndbcUrl: `https://www.ndbc.noaa.gov/station_page.php?station=${encodeURIComponent(stn)}`
      }
    });
  }

  return features;
}

/**
 * Fetches live NDBC buoy observations on demand (cached 5 minutes in memory)
 * and filters to optional [west, south, east, north] viewport bounding box.
 */
export async function fetchNdbcMapBuoys(bbox = null) {
  const now = Date.now();
  let allFeatures = ndbcMapCache.features;

  if (!allFeatures || now - ndbcMapCache.timestamp >= FEED_DEFAULTS.ndbc.cacheTtlMs) {
    const res = await fetchWithTimeout(
      FEED_ENDPOINTS.ndbcLatestObs,
      { headers: { Accept: "text/plain" } },
      FETCH_TIMEOUTS.ndbc
    );
    if (!res.ok) {
      if (allFeatures) {
        // Serve stale cache on transient upstream failure
      } else {
        throw new Error(`NDBC latest_obs API error HTTP ${res.status}`);
      }
    } else {
      const text = await res.text();
      allFeatures = parseNdbcLatestObsTable(text);
      ndbcMapCache = { timestamp: now, features: allFeatures };
    }
  }

  let filtered = allFeatures || [];
  if (
    bbox &&
    Number.isFinite(bbox.west) &&
    Number.isFinite(bbox.south) &&
    Number.isFinite(bbox.east) &&
    Number.isFinite(bbox.north)
  ) {
    filtered = filtered.filter((f) => {
      const [lon, lat] = f.geometry.coordinates;
      return lat >= bbox.south && lat <= bbox.north && lon >= bbox.west && lon <= bbox.east;
    });
  }

  const maxFeatures = FEED_DEFAULTS.ndbc.maxFeatures;
  const totalInViewport = filtered.length;
  const features = totalInViewport > maxFeatures ? filtered.slice(0, maxFeatures) : filtered;

  return {
    type: "FeatureCollection",
    provider: "ndbc",
    mapOnly: true,
    generatedAt: new Date(ndbcMapCache.timestamp || now).toISOString(),
    totalInViewport,
    count: features.length,
    truncated: totalInViewport > maxFeatures,
    features
  };
}
