// server/src/feeds/nifc.js
// Ponytail: ArcGIS REST query for NIFC Wildfire perimeters with dynamic proximity buffer.

import {
  getGeometryBoundingBox,
  pointNearGeometry,
  calculateBoundingBox,
  calculateClusterBoundingBoxes,
  getFacilityCoords
} from "../engine/spatial.js";
import { calculateWildfireBuffer } from "../engine/physics.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS, NIFC_QUERY_FIELDS } from "../pipeline-metadata.js";
import { createFeedResult, summarizePartitionedResult } from "./result.js";

const thermalHotspotsCache = new Map(); // cacheKey -> { timestamp, payload }
const MAX_THERMAL_CACHE_ENTRIES = 40;

export function _resetThermalHotspotsCache() {
  thermalHotspotsCache.clear();
}

/**
 * Fetches live NASA FIRMS / Esri VIIRS 375m Satellite Thermal Hotspots on demand
 * for the requested map viewport bounding box and lookback window (24h, 48h, or 168h).
 * Map-only browsable layer — never polled by cron or used for alerting.
 */
export async function fetchThermalHotspotsMap(bbox = null, hoursParam = 24) {
  const now = Date.now();
  const allowedHours = [24, 48, 168];
  const parsedHours = Number(hoursParam);
  const hours = allowedHours.includes(parsedHours)
    ? parsedHours
    : Number.isFinite(parsedHours) && parsedHours > 0
      ? Math.min(FEED_DEFAULTS.thermalHotspots.maxHours, Math.max(1, Math.round(parsedHours)))
      : FEED_DEFAULTS.thermalHotspots.defaultHours;

  let envBox = "";
  let cacheKey = `global:${hours}`;
  if (
    bbox &&
    Number.isFinite(bbox.west) &&
    Number.isFinite(bbox.south) &&
    Number.isFinite(bbox.east) &&
    Number.isFinite(bbox.north)
  ) {
    const rW = (Math.floor(bbox.west * 2) / 2).toFixed(1);
    const rS = (Math.floor(bbox.south * 2) / 2).toFixed(1);
    const rE = (Math.ceil(bbox.east * 2) / 2).toFixed(1);
    const rN = (Math.ceil(bbox.north * 2) / 2).toFixed(1);
    envBox = `${rW},${rS},${rE},${rN}`;
    cacheKey = `${envBox}:${hours}`;
  }

  const cached = thermalHotspotsCache.get(cacheKey);
  if (cached && now - cached.timestamp < FEED_DEFAULTS.thermalHotspots.cacheTtlMs) {
    return cached.payload;
  }

  const params = new URLSearchParams({
    where: `hours_old<=${hours}`,
    outFields: "OBJECTID,latitude,longitude,bright_ti4,frp,confidence,satellite,daynight,acq_time,hours_old",
    orderByFields: "frp DESC",
    resultRecordCount: String(FEED_DEFAULTS.thermalHotspots.maxFeatures),
    f: "geojson"
  });
  if (envBox) {
    params.set("geometry", envBox);
    params.set("geometryType", "esriGeometryEnvelope");
    params.set("inSR", "4326");
    params.set("spatialRel", "esriSpatialRelIntersects");
  }

  const url = `${FEED_ENDPOINTS.thermalHotspots}?${params.toString()}`;
  const res = await fetchWithTimeout(
    url,
    { headers: { Accept: "application/geo+json, application/json" } },
    FETCH_TIMEOUTS.thermalHotspots
  );
  if (!res.ok) {
    if (cached) return cached.payload;
    throw new Error(`VIIRS Thermal Hotspots API error HTTP ${res.status}`);
  }

  const data = await res.json();
  const rawFeatures = Array.isArray(data?.features) ? data.features : [];
  const features = [];

  for (const feat of rawFeatures) {
    const props = feat?.properties || {};
    const coords = feat?.geometry?.coordinates;
    const lon = Number(coords?.[0] ?? props.longitude);
    const lat = Number(coords?.[1] ?? props.latitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const frp = props.frp !== undefined && props.frp !== null ? Number(Number(props.frp).toFixed(1)) : null;
    const brightTi4K =
      props.bright_ti4 !== undefined && props.bright_ti4 !== null ? Number(Number(props.bright_ti4).toFixed(1)) : null;
    const brightTi4F = brightTi4K !== null ? Number((((brightTi4K - 273.15) * 9) / 5 + 32).toFixed(0)) : null;
    // The service also has esritimeutc, but that is hours off
    const detectedAt = props.acq_time ? new Date(props.acq_time).toISOString() : null;
    const hoursOld = props.hours_old !== undefined && props.hours_old !== null ? Number(props.hours_old) : null;
    const confRaw = String(props.confidence || "nominal")
      .toLowerCase()
      .trim();
    const confidence =
      confRaw === "h" || confRaw === "high" ? "high" : confRaw === "l" || confRaw === "low" ? "low" : "nominal";

    features.push({
      type: "Feature",
      id: `viirs:${props.OBJECTID ?? `${lat.toFixed(4)},${lon.toFixed(4)}`}`,
      geometry: {
        type: "Point",
        coordinates: [lon, lat]
      },
      properties: {
        id: props.OBJECTID ?? null,
        lat,
        lon,
        frp,
        brightTi4K,
        brightTi4F,
        confidence,
        satellite: String(props.satellite || "VIIRS"),
        daynight: props.daynight === "N" ? "Night" : "Day",
        hoursOld,
        detectedAt
      }
    });
  }

  const payload = {
    type: "FeatureCollection",
    provider: "thermal_hotspots",
    mapOnly: true,
    hours,
    generatedAt: new Date(now).toISOString(),
    count: features.length,
    truncated: features.length >= FEED_DEFAULTS.thermalHotspots.maxFeatures,
    features
  };

  if (thermalHotspotsCache.size >= MAX_THERMAL_CACHE_ENTRIES) {
    const oldestKey = thermalHotspotsCache.keys().next().value;
    thermalHotspotsCache.delete(oldestKey);
  }
  thermalHotspotsCache.set(cacheKey, { timestamp: now, payload });

  return payload;
}

// Everything except prescribed burns: wildfires (WF), multi-fire complexes (CX), and unlabelled perimeters.
const NIFC_PERIMETERS_WHERE = "attr_IncidentTypeCategory IS NULL OR attr_IncidentTypeCategory<>'RX'";
// Degrees (~100 m). Full-detail perimeters exceed 2 MB nationally; proximity buffers are measured in miles.
const NIFC_PERIMETERS_MAX_OFFSET_DEG = 0.001;

/** Maps the WFIGS layer's prefixed attributes to the names used by matching, alert IDs, and alert text. */
function normalizeNifcFeature(feat) {
  const p = feat?.properties || {};
  return {
    ...feat,
    properties: {
      ...p,
      UniqueFireIdentifier: p.attr_UniqueFireIdentifier ?? p.UniqueFireIdentifier,
      IncidentName: p.attr_IncidentName ?? p.IncidentName,
      DailyAcres: p.attr_IncidentSize ?? p.poly_GISAcres ?? p.DailyAcres
    }
  };
}

function formatNifcEnvelope(bbox) {
  return `${bbox.minLon.toFixed(4)},${bbox.minLat.toFixed(4)},${bbox.maxLon.toFixed(4)},${bbox.maxLat.toFixed(4)}`;
}

async function fetchNifcPerimeterFeatures(bbox, { partition = null, throwOnHttpError = true } = {}) {
  const bboxParam = bbox
    ? `&geometry=${encodeURIComponent(formatNifcEnvelope(bbox))}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects`
    : "";
  const url = `${FEED_ENDPOINTS.nifcPerimeters}?where=${encodeURIComponent(NIFC_PERIMETERS_WHERE)}${bboxParam}&outFields=${NIFC_QUERY_FIELDS.join(",")}&maxAllowableOffset=${NIFC_PERIMETERS_MAX_OFFSET_DEG}&f=geojson`;
  const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, FETCH_TIMEOUTS.nifc);
  const data = res.ok ? await res.json() : null;
  // ArcGIS reports failures such as "Token Required" as an error object inside an HTTP 200 reply.
  const status = res.ok ? Number(data?.error?.code) || (Array.isArray(data?.features) ? 200 : 502) : res.status;
  if (status !== 200) {
    const message = partition ? `NIFC API error HTTP ${status} (${partition})` : `NIFC API error HTTP ${status}`;
    if (throwOnHttpError) {
      throw new Error(message);
    }
    return { ok: false, status, error: message, features: [] };
  }
  return { ok: true, status, features: data.features.map(normalizeNifcFeature) };
}

export async function fetchNifcWildfireFeatures(_env, config, facilities = []) {
  if (config?.feeds?.nifc?.enabled === false || !facilities || facilities.length === 0) {
    return createFeedResult([], { status: "ok" });
  }

  // Adaptive Multi-Cluster Bounding Box Strategy:
  // If <= 5 clusters (e.g. Puget Sound WA + SE Florida), query tight regional envelopes in parallel.
  // If > 5 clusters, query single batch to protect Cloudflare 50-subrequest limit.
  const clusterBoxes = calculateClusterBoundingBoxes(facilities, 35, 150);
  const features = [];

  if (clusterBoxes.length > 0 && clusterBoxes.length <= 5) {
    const validClusters = clusterBoxes
      .filter((cb) => Boolean(cb.bbox))
      .map((cb) => ({ cb, partition: `cluster:${formatNifcEnvelope(cb.bbox)}` }));

    if (validClusters.length === 0) {
      return createFeedResult([], { status: "ok" });
    }

    const queries = await Promise.allSettled(
      validClusters.map(async ({ cb, partition }) => {
        const result = await fetchNifcPerimeterFeatures(cb.bbox, { partition, throwOnHttpError: true });
        return { partition, features: result.features };
      })
    );

    let succeededCount = 0;
    const failedPartitions = [];
    const errors = [];
    const seenById = new Map();

    for (let i = 0; i < queries.length; i++) {
      const r = queries[i];
      const spec = validClusters[i];
      if (r.status === "fulfilled" && Array.isArray(r.value?.features)) {
        succeededCount++;
        const partition = r.value.partition;
        for (const feat of r.value.features) {
          const fid = feat.properties?.UniqueFireIdentifier || feat.id;
          if (fid && seenById.has(fid)) {
            const existing = seenById.get(fid);
            if (!existing._feedPartitions.includes(partition)) {
              existing._feedPartitions.push(partition);
            }
          } else {
            const tagged = { ...feat, _feedPartition: partition, _feedPartitions: [partition] };
            if (fid) seenById.set(fid, tagged);
            features.push(tagged);
          }
        }
      } else if (r.status === "rejected") {
        failedPartitions.push(spec.partition);
        errors.push(r.reason?.message || `NIFC cluster ${spec.partition} failed`);
      }
    }

    return summarizePartitionedResult(features, { succeededCount, failedPartitions, errors });
  }

  // Single batch for > 5 clusters or fallback
  const bbox = calculateBoundingBox(facilities, 35);
  try {
    const result = await fetchNifcPerimeterFeatures(bbox, { throwOnHttpError: false });
    if (!result.ok) {
      return createFeedResult([], {
        status: "failed",
        failedPartitions: ["all"],
        errors: [result.error]
      });
    }
    const tagged = result.features.map((feat) => ({ ...feat, _feedPartition: "all", _feedPartitions: ["all"] }));
    return createFeedResult(tagged, { status: "ok" });
  } catch (err) {
    return createFeedResult([], {
      status: "failed",
      failedPartitions: ["all"],
      errors: [err?.message || "NIFC wildfire fetch failed"]
    });
  }
}

export function matchNifcWildfires(features = [], config = {}, facilities = [], activeNwsAlerts = []) {
  if (config?.feeds?.nifc?.enabled === false || !facilities || facilities.length === 0) return [];
  if (!Array.isArray(features) || features.length === 0) return [];

  // Determine if any facility currently has an active Red Flag Warning or Fire Weather Watch
  const redFlagFacilityIds = new Set();
  for (const alert of activeNwsAlerts || []) {
    const ev = (alert.event || "").toLowerCase();
    if (ev.includes("red flag") || ev.includes("fire weather")) {
      for (const fid of alert.affectedFacilityIds || []) {
        redFlagFacilityIds.add(fid);
      }
    }
  }

  const standardBufferMiles = config?.wildfires?.standardBufferMiles ?? 5.0;
  const escalatedBufferMiles = config?.wildfires?.escalatedBufferMiles ?? 15.0;

  const preparedFacilities = [];
  for (const fac of facilities) {
    const coords = getFacilityCoords(fac);
    if (!coords) continue;

    const isRedFlag = redFlagFacilityIds.has(fac.id);
    const effectiveBufferMiles = calculateWildfireBuffer({
      standardBufferMiles,
      escalatedBufferMiles,
      isRedFlagWarning: isRedFlag
    });

    preparedFacilities.push({
      id: fac.id,
      name: fac.name,
      lat: coords.lat,
      lon: coords.lon,
      isRedFlag,
      effectiveBufferMiles
    });
  }

  if (preparedFacilities.length === 0) return [];

  const matchedFires = [];

  for (const feat of features) {
    if (!feat?.geometry) continue;
    const props = feat.properties || {};
    const fireId = `nifc:${props.UniqueFireIdentifier || feat.id || "unknown"}`;
    const fireName = props.IncidentName || "Active Wildfire";
    const acres = props.DailyAcres ? Math.round(props.DailyAcres) : null;
    const featBbox = getGeometryBoundingBox(feat.geometry);

    const impactedFacilities = [];

    for (const fac of preparedFacilities) {
      if (pointNearGeometry(fac.lat, fac.lon, feat.geometry, fac.effectiveBufferMiles, featBbox)) {
        impactedFacilities.push({
          facilityId: fac.id,
          name: fac.name,
          bufferUsedMiles: fac.effectiveBufferMiles,
          isRedFlagExpanded: fac.isRedFlag
        });
      }
    }

    if (impactedFacilities.length > 0) {
      const fireAlert = {
        id: fireId,
        source: "nifc",
        event: `Wildfire: ${fireName}`,
        fireName,
        acres,
        severity: acres && acres > 500 ? "Extreme" : "Severe",
        effective: new Date().toISOString(),
        expires: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
        expiresIsSynthetic: true,
        geometry: feat.geometry,
        affectedFacilities: impactedFacilities,
        affectedFacilityIds: impactedFacilities.map((f) => f.facilityId)
      };
      if (feat._feedPartition) fireAlert.feedPartition = feat._feedPartition;
      if (Array.isArray(feat._feedPartitions) && feat._feedPartitions.length > 0) {
        fireAlert.feedPartitions = [...feat._feedPartitions];
      }
      matchedFires.push(fireAlert);
    }
  }

  return matchedFires;
}

export async function fetchNifcWildfires(env, config, facilities = [], activeNwsAlerts = []) {
  if (config?.feeds?.nifc?.enabled === false || !facilities || facilities.length === 0) {
    return createFeedResult([], { status: "ok" });
  }
  const features = await fetchNifcWildfireFeatures(env, config, facilities);
  const matched = matchNifcWildfires(features, config, facilities, activeNwsAlerts);
  return createFeedResult(matched, {
    status: features.status || "ok",
    failedPartitions: features.failedPartitions || [],
    errors: features.errors || []
  });
}
