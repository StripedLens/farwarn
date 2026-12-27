// web/tests/alert_overlap_fast_reject.bench.js
// Wall-clock microbenchmark for 200 alerts x 500 facilities (32-vertex polygons, 5-mile radius).
// Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis;
globalThis.location = { origin: "http://localhost:3000" };
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};
globalThis.document = {
  getElementById: () => null,
  querySelectorAll: () => [],
  querySelector: () => null,
  addEventListener: () => {}
};
globalThis.L = {
  latLng: (lat, lng) => ({ lat, lng })
};

const { state } = await import("../src/core/state.js");
const { haversineDistance, pointInGeoJsonGeometry } = await import("../src/core/utils.js");
const { alertOverlapsFacilityRadius, getActiveFacilitiesForOverlap } = await import("../src/map/polygons.js");

function baselineAlertOverlapsFacilityRadius(alert, radiusMiles) {
  if (!state.currentFacilities || state.currentFacilities.length === 0) return true;
  if (!alert) return false;
  const activeFacilities = state.currentFacilities.filter((f) => !f.isSilenced);
  if (activeFacilities.length === 0) return false;
  if (alert.isBasinWide && !alert.geometry) return true;

  for (const fac of activeFacilities) {
    const fLat = Number(fac.lat ?? fac.latitude);
    const fLon = Number(fac.lon ?? fac.longitude);
    if (Number.isNaN(fLat) || Number.isNaN(fLon)) continue;

    if (alert.affectedFacilityIds && alert.affectedFacilityIds.includes(fac.id)) return true;

    const geom = alert.geometry;
    if (geom) {
      if (typeof L !== "undefined" && pointInGeoJsonGeometry(L.latLng(fLat, fLon), geom)) return true;
      const polygons =
        geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
      for (const poly of polygons) {
        for (const ring of poly) {
          if (!Array.isArray(ring)) continue;
          for (let i = 0; i < ring.length; i++) {
            const ptLon = ring[i][0];
            const ptLat = ring[i][1];
            if (haversineDistance(fLat, fLon, ptLat, ptLon) <= radiusMiles) return true;
            if (i > 0) {
              const prevLon = ring[i - 1][0];
              const prevLat = ring[i - 1][1];
              const minSegLat = Math.min(prevLat, ptLat) - radiusMiles / 69.0;
              const maxSegLat = Math.max(prevLat, ptLat) + radiusMiles / 69.0;
              const minSegLon = Math.min(prevLon, ptLon) - radiusMiles / 53.0;
              const maxSegLon = Math.max(prevLon, ptLon) + radiusMiles / 53.0;
              if (fLat >= minSegLat && fLat <= maxSegLat && fLon >= minSegLon && fLon <= maxSegLon) {
                const l2 = (ptLon - prevLon) ** 2 + (ptLat - prevLat) ** 2;
                if (l2 > 0) {
                  let t = ((fLon - prevLon) * (ptLon - prevLon) + (fLat - prevLat) * (ptLat - prevLat)) / l2;
                  t = Math.max(0, Math.min(1, t));
                  const projLon = prevLon + t * (ptLon - prevLon);
                  const projLat = prevLat + t * (ptLat - prevLat);
                  if (haversineDistance(fLat, fLon, projLat, projLon) <= radiusMiles) return true;
                }
              }
            }
          }
        }
      }
    }
  }
  return false;
}

function makeDeterministicDataset(numAlerts = 200, numFacilities = 500, vertices = 32) {
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  const facilities = [];
  for (let i = 0; i < numFacilities; i++) {
    facilities.push({
      id: `fac-${i}`,
      lat: 25 + rand() * 24,
      lon: -124 + rand() * 56,
      isSilenced: i % 25 === 0
    });
  }

  const makeAlerts = () => {
    const list = [];
    for (let a = 0; a < numAlerts; a++) {
      const cLat = 25 + rand() * 24;
      const cLon = -124 + rand() * 56;
      const rad = 0.15 + rand() * 0.25;
      const ring = [];
      for (let v = 0; v < vertices; v++) {
        const angle = (2 * Math.PI * v) / vertices;
        ring.push([cLon + rad * Math.cos(angle), cLat + rad * Math.sin(angle)]);
      }
      ring.push([ring[0][0], ring[0][1]]);
      list.push({
        id: `alert-${a}`,
        source: "nws",
        geometry: { type: "Polygon", coordinates: [ring] }
      });
    }
    return list;
  };

  return { facilities, alerts: makeAlerts() };
}

test("Benchmark: 200 alerts x 500 facilities (32-vertex polygons, 5mi radius) finishes under 2.0ms with 0 mismatches", () => {
  const { facilities, alerts } = makeDeterministicDataset(200, 500, 32);
  state.currentFacilities = facilities;
  state.systemConfig = null;
  state.mapInstance = null;
  const radiusMiles = 5.0;

  // Verify 0 mismatches against baseline
  const baselineResults = alerts.map((a) => baselineAlertOverlapsFacilityRadius(a, radiusMiles));
  const activeFacilities = getActiveFacilitiesForOverlap(facilities);
  const optResults = alerts.map((a) => alertOverlapsFacilityRadius(a, radiusMiles, activeFacilities));

  let mismatches = 0;
  for (let i = 0; i < alerts.length; i++) {
    if (baselineResults[i] !== optResults[i]) mismatches++;
  }
  assert.equal(mismatches, 0, `expected 0 equivalence mismatches, got ${mismatches}`);

  // Measure baseline (5 runs median)
  const baseTimes = [];
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    for (let i = 0; i < alerts.length; i++) {
      baselineAlertOverlapsFacilityRadius(alerts[i], radiusMiles);
    }
    baseTimes.push(performance.now() - t0);
  }
  baseTimes.sort((a, b) => a - b);
  const baseMedianMs = baseTimes[Math.floor(baseTimes.length / 2)];

  // Warmup JIT
  for (let w = 0; w < 10; w++) {
    const pre = getActiveFacilitiesForOverlap(facilities);
    for (let i = 0; i < alerts.length; i++) {
      alertOverlapsFacilityRadius(alerts[i], radiusMiles, pre);
    }
  }

  // Measure cached optimized (25 runs median)
  const optTimes = [];
  for (let r = 0; r < 25; r++) {
    const t0 = performance.now();
    const pre = getActiveFacilitiesForOverlap(facilities);
    for (let i = 0; i < alerts.length; i++) {
      alertOverlapsFacilityRadius(alerts[i], radiusMiles, pre);
    }
    optTimes.push(performance.now() - t0);
  }
  optTimes.sort((a, b) => a - b);
  const optMedianMs = optTimes[Math.floor(optTimes.length / 2)];
  const speedup = baseMedianMs / Math.max(optMedianMs, 0.001);

  console.log(
    `[Overlap Benchmark 200A/500F/32V] baseline=${baseMedianMs.toFixed(2)}ms, optimized=${optMedianMs.toFixed(2)}ms (${speedup.toFixed(1)}x faster), mismatches=${mismatches}`
  );

  assert.ok(optMedianMs < 2.0, `expected median overlap filtering latency < 2.0ms, got ${optMedianMs.toFixed(2)}ms`);
});
