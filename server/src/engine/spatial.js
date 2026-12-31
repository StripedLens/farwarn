// server/src/engine/spatial.js
// Ponytail: stdlib math only. No turf.js, no gis bloat.

import { STATE_FIPS_TO_CODE } from "./states.js";

const EARTH_RADIUS_MILES = 3958.8;
const EARTH_RADIUS_KM = 6371.0;
const MILES_PER_DEGREE_LAT = 68.7;
const MIN_COS_LAT = 0.01;

export function haversineDistance(lat1, lon1, lat2, lon2, unit = "miles") {
  const R = unit === "km" ? EARTH_RADIUS_KM : EARTH_RADIUS_MILES;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function pointInPolygon(lat, lon, polygon) {
  // Ray-casting algorithm: polygon is array of [lon, lat] pairs.
  // Unwrap ring longitudes continuously so antimeridian-crossing edges (|dx| > 180) stay local.
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let prevX = polygon[0][0];
  let minX = prevX;
  let maxX = prevX;
  const xs = new Array(polygon.length);
  xs[0] = prevX;
  for (let i = 1; i < polygon.length; i++) {
    let x = polygon[i][0];
    while (x - prevX > 180) x -= 360;
    while (x - prevX < -180) x += 360;
    xs[i] = x;
    prevX = x;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }

  const midX = (minX + maxX) / 2;
  let testLon = lon;
  while (testLon - midX > 180) testLon -= 360;
  while (testLon - midX < -180) testLon += 360;
  if (testLon < minX || testLon > maxX) return false;

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = xs[i],
      yi = polygon[i][1];
    const xj = xs[j],
      yj = polygon[j][1];
    const intersect = yi > lat !== yj > lat && testLon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInGeometry(latOrCoords, lonOrGeom, geometryOrBbox, maybeBbox = null) {
  let lat, lon, geometry, bbox;
  if (Array.isArray(latOrCoords)) {
    lat = latOrCoords[0];
    lon = latOrCoords[1];
    geometry = lonOrGeom;
    bbox = geometryOrBbox;
  } else {
    lat = latOrCoords;
    lon = lonOrGeom;
    geometry = geometryOrBbox;
    bbox = maybeBbox;
  }

  if (!geometry?.type) return false;
  if (bbox) {
    const minLat = bbox.minLat !== undefined ? bbox.minLat : bbox[1];
    const maxLat = bbox.maxLat !== undefined ? bbox.maxLat : bbox[3];
    const minLon = bbox.minLon !== undefined ? bbox.minLon : bbox[0];
    const maxLon = bbox.maxLon !== undefined ? bbox.maxLon : bbox[2];
    if (lat < minLat || lat > maxLat) {
      return false;
    }
    if (minLon >= -180 && maxLon <= 180 && maxLon - minLon <= 180 && (lon < minLon || lon > maxLon)) {
      return false;
    }
  }
  const { type, coordinates, geometries } = geometry;

  if (type === "GeometryCollection") {
    if (!Array.isArray(geometries)) return false;
    return geometries.some((geom) => pointInGeometry(lat, lon, geom));
  }

  if (!coordinates) return false;

  if (type === "Polygon") {
    // Outer ring is coordinates[0], holes are coordinates[1..N]
    if (!pointInPolygon(lat, lon, coordinates[0])) return false;
    for (let i = 1; i < coordinates.length; i++) {
      if (pointInPolygon(lat, lon, coordinates[i])) return false; // in a hole
    }
    return true;
  }

  if (type === "MultiPolygon") {
    for (const polygon of coordinates) {
      if (pointInPolygon(lat, lon, polygon[0])) {
        let inHole = false;
        for (let i = 1; i < polygon.length; i++) {
          if (pointInPolygon(lat, lon, polygon[i])) {
            inHole = true;
            break;
          }
        }
        if (!inHole) return true;
      }
    }
    return false;
  }

  if (type === "Point") {
    return haversineDistance(lat, lon, coordinates[1], coordinates[0]) <= 0.5;
  }

  return false;
}

/**
 * Expands a geometry bounding box by bufferMiles using conservative latitude scaling
 * and cosine-adjusted longitude scaling.
 * Returns { minLat, maxLat, minLon, maxLon, crossesAntimeridian } or null.
 */
export function expandBoundingBox(bbox, bufferMiles = 0) {
  if (!bbox) return null;
  const minLat = bbox.minLat !== undefined ? bbox.minLat : bbox[1];
  const maxLat = bbox.maxLat !== undefined ? bbox.maxLat : bbox[3];
  const minLon = bbox.minLon !== undefined ? bbox.minLon : bbox[0];
  const maxLon = bbox.maxLon !== undefined ? bbox.maxLon : bbox[2];

  if (!Number.isFinite(minLat) || !Number.isFinite(maxLat) || !Number.isFinite(minLon) || !Number.isFinite(maxLon)) {
    return null;
  }

  const safeBuffer = Math.max(0, Number(bufferMiles) || 0);
  if (safeBuffer === 0) {
    const crossesAntimeridian = minLon < -180 || maxLon > 180;
    return {
      minLat: Math.max(-90, minLat),
      maxLat: Math.min(90, maxLat),
      minLon: crossesAntimeridian ? -180 : minLon,
      maxLon: crossesAntimeridian ? 180 : maxLon,
      crossesAntimeridian
    };
  }

  const latPad = safeBuffer / MILES_PER_DEGREE_LAT;
  const bufferedMinLat = Math.max(-90, minLat - latPad);
  const bufferedMaxLat = Math.min(90, maxLat + latPad);

  const touchesPole = bufferedMinLat <= -90 || bufferedMaxLat >= 90;
  const maxAbsLat = Math.max(Math.abs(bufferedMinLat), Math.abs(bufferedMaxLat));
  const cosLat = Math.max(Math.cos((maxAbsLat * Math.PI) / 180), MIN_COS_LAT);
  const lonPad = latPad / cosLat;

  const rawMinLon = minLon - lonPad;
  const rawMaxLon = maxLon + lonPad;
  const crossesAntimeridian = touchesPole || rawMinLon < -180 || rawMaxLon > 180;

  return {
    minLat: bufferedMinLat,
    maxLat: bufferedMaxLat,
    minLon: crossesAntimeridian ? -180 : rawMinLon,
    maxLon: crossesAntimeridian ? 180 : rawMaxLon,
    crossesAntimeridian
  };
}

/**
 * Checks if a point (lat, lon) is inside or within bufferMiles of a GeoJSON geometry.
 */
export function pointNearGeometry(lat, lon, geometry, bufferMiles = 0, bbox = null) {
  if (!geometry?.type) return false;

  const type = geometry.type;
  const safeBuffer = bufferMiles > 0 ? Number(bufferMiles) : 0;

  if (bbox) {
    const minLat = bbox.minLat !== undefined ? bbox.minLat : bbox[1];
    const maxLat = bbox.maxLat !== undefined ? bbox.maxLat : bbox[3];
    const minLon = bbox.minLon !== undefined ? bbox.minLon : bbox[0];
    const maxLon = bbox.maxLon !== undefined ? bbox.maxLon : bbox[2];

    if (Number.isFinite(minLat) && Number.isFinite(maxLat) && Number.isFinite(minLon) && Number.isFinite(maxLon)) {
      // Point and GeometryCollection can match within 0.5 miles via pointInGeometry even when bufferMiles is 0.
      const effectiveBuffer =
        type === "Point" || type === "GeometryCollection" ? Math.max(safeBuffer, 0.5) : safeBuffer;

      if (effectiveBuffer === 0) {
        if (lat < minLat || lat > maxLat) return false;
        if (minLon >= -180 && maxLon <= 180 && maxLon - minLon <= 180 && (lon < minLon || lon > maxLon)) {
          return false;
        }
      } else {
        const latPad = effectiveBuffer / MILES_PER_DEGREE_LAT;
        const bufferedMinLat = minLat - latPad;
        const bufferedMaxLat = maxLat + latPad;
        if (lat < bufferedMinLat || lat > bufferedMaxLat) {
          return false;
        }
        if (bufferedMinLat > -90 && bufferedMaxLat < 90) {
          const absMin = bufferedMinLat < 0 ? -bufferedMinLat : bufferedMinLat;
          const absMax = bufferedMaxLat < 0 ? -bufferedMaxLat : bufferedMaxLat;
          const maxAbsLat = Math.max(absMin, absMax);
          const cosLat = Math.max(Math.cos((maxAbsLat * Math.PI) / 180), MIN_COS_LAT);
          const lonPad = latPad / cosLat;
          const rawMinLon = minLon - lonPad;
          const rawMaxLon = maxLon + lonPad;
          if (rawMinLon >= -180 && rawMaxLon <= 180 && maxLon - minLon <= 180 && (lon < rawMinLon || lon > rawMaxLon)) {
            return false;
          }
        }
      }
    }
  }

  const innerBbox = type === "Point" || type === "GeometryCollection" ? null : bbox;
  if (pointInGeometry(lat, lon, geometry, innerBbox)) return true;
  if (safeBuffer <= 0) return false;

  const { coordinates, geometries } = geometry;

  if (type === "GeometryCollection") {
    if (!Array.isArray(geometries)) return false;
    return geometries.some((geom) => pointNearGeometry(lat, lon, geom, safeBuffer));
  }

  if (type === "Point" && Array.isArray(coordinates)) {
    return haversineDistance(lat, lon, coordinates[1], coordinates[0]) <= safeBuffer;
  }

  const polygons = type === "Polygon" ? [coordinates] : type === "MultiPolygon" ? coordinates : [];
  const latBuffer = safeBuffer / MILES_PER_DEGREE_LAT;
  const minQueryLat = lat - latBuffer;
  const maxQueryLat = lat + latBuffer;
  const clampedMinQueryLat = Math.max(-90, minQueryLat);
  const clampedMaxQueryLat = Math.min(90, maxQueryLat);
  const maxQueryAbsLat = Math.max(Math.abs(clampedMinQueryLat), Math.abs(clampedMaxQueryLat));
  const rawQueryCosLat = Math.cos((maxQueryAbsLat * Math.PI) / 180);
  const queryTouchesPole = clampedMinQueryLat <= -90 || clampedMaxQueryLat >= 90 || rawQueryCosLat <= MIN_COS_LAT;
  const queryLonBuffer = queryTouchesPole ? 360 : latBuffer / rawQueryCosLat;
  const minQueryLon = lon - queryLonBuffer;
  const maxQueryLon = lon + queryLonBuffer;
  const skipQueryLonFilter = queryTouchesPole || minQueryLon < -180 || maxQueryLon > 180;

  for (const poly of polygons) {
    for (const ring of poly) {
      if (!Array.isArray(ring)) continue;
      for (let i = 0; i < ring.length; i++) {
        const ptLon = ring[i][0];
        const ptLat = ring[i][1];
        if (
          ptLat >= minQueryLat &&
          ptLat <= maxQueryLat &&
          (skipQueryLonFilter || ptLon < -180 || ptLon > 180 || (ptLon >= minQueryLon && ptLon <= maxQueryLon)) &&
          haversineDistance(lat, lon, ptLat, ptLon) <= safeBuffer
        ) {
          return true;
        }
        if (i > 0) {
          const prevLon = ring[i - 1][0];
          const prevLat = ring[i - 1][1];
          const minSegLat = Math.min(prevLat, ptLat) - latBuffer;
          const maxSegLat = Math.max(prevLat, ptLat) + latBuffer;
          if (lat < minSegLat || lat > maxSegLat) continue;

          const clampedMinLat = Math.max(-90, minSegLat);
          const clampedMaxLat = Math.min(90, maxSegLat);
          const touchesPole = clampedMinLat <= -90 || clampedMaxLat >= 90;
          const maxAbsLat = Math.max(Math.abs(clampedMinLat), Math.abs(clampedMaxLat));
          const cosLat = Math.max(Math.cos((maxAbsLat * Math.PI) / 180), MIN_COS_LAT);
          const lonBuffer = latBuffer / cosLat;

          const segCrossesAntimeridian = Math.abs(ptLon - prevLon) > 180;
          const minSegLon = Math.min(prevLon, ptLon) - lonBuffer;
          const maxSegLon = Math.max(prevLon, ptLon) + lonBuffer;
          const skipLonFilter =
            touchesPole ||
            segCrossesAntimeridian ||
            prevLon < -180 ||
            prevLon > 180 ||
            ptLon < -180 ||
            ptLon > 180 ||
            minSegLon < -180 ||
            maxSegLon > 180;

          if (skipLonFilter || (lon >= minSegLon && lon <= maxSegLon)) {
            const midLatRad = (((prevLat + ptLat) / 2) * Math.PI) / 180;
            const segCosLat = Math.max(Math.cos(midLatRad), MIN_COS_LAT);
            let segDLon = ptLon - prevLon;
            if (segDLon > 180) segDLon -= 360;
            else if (segDLon < -180) segDLon += 360;
            let pointDLon = lon - prevLon;
            if (pointDLon > 180) pointDLon -= 360;
            else if (pointDLon < -180) pointDLon += 360;

            const segDLat = ptLat - prevLat;
            const pointDLat = lat - prevLat;
            const scaledSegDLon = segDLon * segCosLat;
            const scaledPointDLon = pointDLon * segCosLat;
            const l2 = scaledSegDLon * scaledSegDLon + segDLat * segDLat;
            if (l2 > 0) {
              let t = (scaledPointDLon * scaledSegDLon + pointDLat * segDLat) / l2;
              t = Math.max(0, Math.min(1, t));
              const projLon = prevLon + t * segDLon;
              const projLat = prevLat + t * segDLat;
              if (haversineDistance(lat, lon, projLat, projLon) <= safeBuffer) {
                return true;
              }
            }
          }
        }
      }
    }
  }

  return false;
}

/**
 * Matches facilities whose coordinates fall inside or within bufferMiles of a GeoJSON geometry.
 * Computes the geometry bounding box once so distant facilities fast-reject via pointNearGeometry.
 */
export function matchFacilitiesToGeometry(facilities, geometry, bufferMiles = 0) {
  if (!Array.isArray(facilities) || facilities.length === 0 || !geometry || !geometry.type) {
    return [];
  }

  const parsedBuffer = Number(bufferMiles);
  const safeBuffer = Number.isFinite(parsedBuffer) && parsedBuffer > 0 ? parsedBuffer : 0;
  const bbox = getGeometryBoundingBox(geometry);
  const matched = [];

  for (const fac of facilities) {
    const coords = getFacilityCoords(fac);
    if (!coords) continue;
    if (pointNearGeometry(coords.lat, coords.lon, geometry, safeBuffer, bbox)) {
      matched.push(fac);
    }
  }

  return matched;
}

/**
 * Returns numeric { lat, lon } or null if invalid or out of bounds.
 */
export function getFacilityCoords(facility) {
  if (!facility) return null;
  const lat = Number(facility.lat ?? facility.latitude);
  const lon = Number(facility.lon ?? facility.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat === 0 && lon === 0) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

/**
 * Computes Axis-Aligned Bounding Box (AABB) for a GeoJSON geometry.
 * Returns { minLat, maxLat, minLon, maxLon } or null.
 */
export function getGeometryBoundingBox(geometry) {
  if (!geometry) return null;
  let minLat = 90,
    maxLat = -90,
    minLon = 180,
    maxLon = -180;

  function traverse(coords) {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const lon = coords[0];
      const lat = coords[1];
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      return;
    }
    for (const c of coords) {
      traverse(c);
    }
  }

  if (geometry.type === "GeometryCollection") {
    for (const g of geometry.geometries || []) {
      const bbox = getGeometryBoundingBox(g);
      if (bbox) {
        if (bbox.minLat < minLat) minLat = bbox.minLat;
        if (bbox.maxLat > maxLat) maxLat = bbox.maxLat;
        if (bbox.minLon < minLon) minLon = bbox.minLon;
        if (bbox.maxLon > maxLon) maxLon = bbox.maxLon;
      }
    }
  } else if (geometry.coordinates) {
    traverse(geometry.coordinates);
  }

  if (minLat > maxLat) return null;
  const box = [minLon, minLat, maxLon, maxLat];
  box.minLon = minLon;
  box.minLat = minLat;
  box.maxLon = maxLon;
  box.maxLat = maxLat;
  return box;
}

/**
 * Extracts a normalized 2-letter state/territory/marine code from a single facility,
 * checking f.state, f.zoneUgc, and f.countyFips (5-digit FIPS, 6-digit SAME, 6-char UGC).
 */
export function extractFacilityState(facility) {
  if (!facility || typeof facility !== "object") return null;

  const rawState = typeof facility.state === "string" ? facility.state.trim().toUpperCase() : "";
  if (rawState) return rawState;

  const rawZoneUgc = typeof facility.zoneUgc === "string" ? facility.zoneUgc.trim().toUpperCase() : "";
  if (rawZoneUgc.length >= 2) return rawZoneUgc.substring(0, 2);

  const rawCountyFips = facility.countyFips != null ? String(facility.countyFips).trim().toUpperCase() : "";
  if (rawCountyFips) {
    // 5-digit FIPS: e.g. "45083" -> "SC"
    const fips5Match = rawCountyFips.match(/^(\d{2})\d{3}$/);
    if (fips5Match) return STATE_FIPS_TO_CODE[fips5Match[1]] || null;

    // 6-digit SAME / FIPS6: e.g. "045083" -> "SC"
    const sameMatch = rawCountyFips.match(/^\d(\d{2})\d{3}$/);
    if (sameMatch) return STATE_FIPS_TO_CODE[sameMatch[1]] || null;

    // 6-char UGC county code: e.g. "SCC083" -> "SC"
    const ugcCountyMatch = rawCountyFips.match(/^([A-Z]{2})C\d{3}$/);
    if (ugcCountyMatch) return ugcCountyMatch[1];
  }

  return null;
}

/**
 * Extracts normalized unique 2-letter state codes from facility list.
 */
export function extractFacilityStates(facilities = [], defaultState = "SC") {
  const states = new Set();
  for (const f of facilities) {
    const state = extractFacilityState(f);
    if (state) states.add(state);
  }
  if (states.size === 0 && defaultState) states.add(defaultState.toUpperCase().trim());
  return Array.from(states);
}

export function calculateBoundingBox(facilities, bufferMiles = 0) {
  if (!facilities || facilities.length === 0) return null;
  let minLat = 90,
    maxLat = -90,
    minLon = 180,
    maxLon = -180;
  for (const f of facilities) {
    const coords = getFacilityCoords(f);
    if (coords) {
      if (coords.lat < minLat) minLat = coords.lat;
      if (coords.lat > maxLat) maxLat = coords.lat;
      if (coords.lon < minLon) minLon = coords.lon;
      if (coords.lon > maxLon) maxLon = coords.lon;
    }
  }
  if (minLat > maxLat) return null;

  const expanded = expandBoundingBox({ minLat, maxLat, minLon, maxLon }, bufferMiles);
  if (!expanded) return null;

  return {
    minLat: expanded.minLat,
    maxLat: expanded.maxLat,
    minLon: expanded.minLon,
    maxLon: expanded.maxLon
  };
}

/**
 * Clusters facilities based on proximity (default max distance 150 miles).
 * Returns array of facility arrays: [ [facA, facB], [facC] ]
 */
export function clusterFacilities(facilities = [], maxDistanceMiles = 150) {
  const valid = (facilities || [])
    .map((f) => ({ fac: f, coords: getFacilityCoords(f) }))
    .filter((item) => item.coords !== null);
  if (valid.length === 0) return [];

  const visited = new Set();
  const clusters = [];

  for (let i = 0; i < valid.length; i++) {
    if (visited.has(i)) continue;
    const currentCluster = [valid[i].fac];
    visited.add(i);
    const queue = [valid[i]];

    while (queue.length > 0) {
      const curr = queue.shift();
      for (let j = 0; j < valid.length; j++) {
        if (visited.has(j)) continue;
        const dist = haversineDistance(curr.coords.lat, curr.coords.lon, valid[j].coords.lat, valid[j].coords.lon);
        if (dist <= maxDistanceMiles) {
          visited.add(j);
          currentCluster.push(valid[j].fac);
          queue.push(valid[j]);
        }
      }
    }
    clusters.push(currentCluster);
  }

  return clusters;
}

/**
 * Calculates bounding boxes for each cluster of facilities.
 * Returns array of { clusterIndex, bbox, facilities }
 */
export function calculateClusterBoundingBoxes(facilities = [], bufferMiles = 35, maxClusterDistanceMiles = 150) {
  const clusters = clusterFacilities(facilities, maxClusterDistanceMiles);
  return clusters.map((clusterFacs, idx) => ({
    clusterIndex: idx,
    bbox: calculateBoundingBox(clusterFacs, bufferMiles),
    facilities: clusterFacs
  }));
}
