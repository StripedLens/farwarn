// web/tests/alert_overlap_fast_reject.test.js
// Unit & regression tests for alert bounding-box caching, O(1) fast-reject,
// Set-indexed affectedFacilityIds, facility pre-filtering, and slider rAF coalescing.

import test from "node:test";
import assert from "node:assert/strict";

// ---------------------------------------------------------------------------
// Minimal DOM, localStorage, and Leaflet mocks for Node-native ESM imports
// ---------------------------------------------------------------------------
const elementsById = new Map();
const storageData = new Map();

function createMockElement(id, initial = {}) {
  const el = {
    id,
    textContent: initial.textContent ?? "",
    value: initial.value ?? "",
    style: {},
    classList: {
      add() {},
      remove() {},
      contains() {
        return false;
      }
    }
  };
  elementsById.set(id, el);
  return el;
}

globalThis.window = globalThis;
globalThis.location = { origin: "http://localhost:3000" };
globalThis.localStorage = {
  getItem: (k) => (storageData.has(k) ? storageData.get(k) : null),
  setItem: (k, v) => {
    storageData.set(k, String(v));
  },
  removeItem: (k) => {
    storageData.delete(k);
  },
  clear: () => {
    storageData.clear();
  }
};
globalThis.document = {
  getElementById: (id) => elementsById.get(id) ?? null,
  querySelectorAll: () => [],
  querySelector: () => null,
  addEventListener: () => {}
};
globalThis.L = {
  latLng: (lat, lng) => ({ lat, lng })
};

const { state } = await import("../src/core/state.js");
const { haversineDistance, pointInGeoJsonGeometry } = await import("../src/core/utils.js");
const { alertOverlapsFacilityRadius, getGeometryBBox, getActiveFacilitiesForOverlap } = await import(
  "../src/map/polygons.js"
);
const { setFacilityRadius } = await import("../src/map/map.js");

// ---------------------------------------------------------------------------
// Reference baseline implementation (exact pre-optimization behavior)
// ---------------------------------------------------------------------------
function baselineAlertOverlapsFacilityRadius(alert, radiusMiles) {
  if (!state.currentFacilities || state.currentFacilities.length === 0) return true;
  if (!alert) return false;
  const activeFacilities = state.currentFacilities.filter((f) => !f.isSilenced);
  if (activeFacilities.length === 0) return false;

  if (alert.isBasinWide && !alert.geometry) return true;

  let effectiveRadius = typeof radiusMiles === "number" ? radiusMiles : state.facilityRadiusMiles || 1.0;
  const src = (alert.sourceFeed || alert.source || "").toLowerCase().trim();
  const cfg = state.systemConfig;

  if (cfg) {
    if (src.includes("nws") && cfg.nws?.bufferMiles !== undefined) effectiveRadius = Number(cfg.nws.bufferMiles);
    else if (src.includes("spc") && cfg.spc?.bufferMiles !== undefined) effectiveRadius = Number(cfg.spc.bufferMiles);
    else if (src.includes("wpc") && cfg.wpc?.bufferMiles !== undefined) effectiveRadius = Number(cfg.wpc.bufferMiles);
    else if (src.includes("tsunami") && cfg.tsunami?.bufferMiles !== undefined)
      effectiveRadius = Number(cfg.tsunami.bufferMiles);
    else if (src.includes("nhc") && cfg.nhc?.bufferMiles !== undefined) effectiveRadius = Number(cfg.nhc.bufferMiles);
    else if (src.includes("ipaws") && cfg.ipaws?.bufferMiles !== undefined)
      effectiveRadius = Number(cfg.ipaws.bufferMiles);
  }
  radiusMiles = Math.max(0, effectiveRadius);

  for (const fac of activeFacilities) {
    const fLat = Number(fac.lat ?? fac.latitude);
    const fLon = Number(fac.lon ?? fac.longitude);
    if (Number.isNaN(fLat) || Number.isNaN(fLon)) continue;

    if (alert.affectedFacilityIds && alert.affectedFacilityIds.includes(fac.id)) {
      return true;
    }

    const geom = alert.geometry;
    if (geom) {
      if (typeof L !== "undefined" && pointInGeoJsonGeometry(L.latLng(fLat, fLon), geom)) {
        return true;
      }

      if (geom.type === "Point" && Array.isArray(geom.coordinates)) {
        const ptLon = geom.coordinates[0];
        const ptLat = geom.coordinates[1];
        const dist = haversineDistance(fLat, fLon, ptLat, ptLon);
        const feltRad = alert.magnitude ? (alert.magnitude >= 3 ? 15 : 5) : 0;
        if (dist <= feltRad + radiusMiles) {
          return true;
        }
      }

      const polygons =
        geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
      for (const poly of polygons) {
        for (const ring of poly) {
          if (!Array.isArray(ring)) continue;
          for (let i = 0; i < ring.length; i++) {
            const ptLon = ring[i][0];
            const ptLat = ring[i][1];
            if (haversineDistance(fLat, fLon, ptLat, ptLon) <= radiusMiles) {
              return true;
            }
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
                  if (haversineDistance(fLat, fLon, projLat, projLon) <= radiusMiles) {
                    return true;
                  }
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

function makeCirclePolygon(centerLat, centerLon, radiusDeg, vertices = 32) {
  const ring = [];
  for (let i = 0; i < vertices; i++) {
    const angle = (2 * Math.PI * i) / vertices;
    ring.push([centerLon + radiusDeg * Math.cos(angle), centerLat + radiusDeg * Math.sin(angle)]);
  }
  ring.push([ring[0][0], ring[0][1]]);
  return { type: "Polygon", coordinates: [ring] };
}

function resetState() {
  state.currentFacilities = [];
  state.currentAlerts = [];
  state.systemConfig = null;
  state.facilityRadiusMiles = 5.0;
  state.mapInstance = null;
  state.layerGroups = {};
  state.spotlightMaskEnabled = false;
  elementsById.clear();
  storageData.clear();
}

test("getGeometryBBox computes and caches bounding boxes via WeakMap for Point, Polygon, and MultiPolygon", () => {
  const pt = { type: "Point", coordinates: [-81.03, 34.0] };
  const bbox1 = getGeometryBBox(pt);
  assert.deepEqual(bbox1, { minLat: 34.0, maxLat: 34.0, minLon: -81.03, maxLon: -81.03 });
  assert.strictEqual(getGeometryBBox(pt), bbox1, "subsequent call must return cached WeakMap reference");

  const poly = {
    type: "Polygon",
    coordinates: [
      [
        [-82.0, 33.5],
        [-80.5, 33.5],
        [-80.5, 34.5],
        [-82.0, 34.5],
        [-82.0, 33.5]
      ]
    ]
  };
  const polyBox = getGeometryBBox(poly);
  assert.deepEqual(polyBox, { minLat: 33.5, maxLat: 34.5, minLon: -82.0, maxLon: -80.5 });
  assert.strictEqual(getGeometryBBox(poly), polyBox);

  const multi = {
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [-90.0, 30.0],
          [-89.0, 30.0],
          [-89.0, 31.0],
          [-90.0, 30.0]
        ]
      ],
      [
        [
          [-85.0, 35.0],
          [-84.0, 35.0],
          [-84.0, 36.0],
          [-85.0, 35.0]
        ]
      ]
    ]
  };
  assert.deepEqual(getGeometryBBox(multi), { minLat: 30.0, maxLat: 36.0, minLon: -90.0, maxLon: -84.0 });
  assert.equal(getGeometryBBox(null), null);
  assert.equal(getGeometryBBox({ type: "Polygon", coordinates: [] }), null);
});

test("100% equivalence across polygons, multipolygons, points with magnitude, high-latitude, antimeridian, silenced facilities, and affectedFacilityIds", () => {
  resetState();

  const facilities = [
    { id: "fac-sc", lat: 34.0, lon: -81.0, isSilenced: false },
    { id: "fac-silenced", lat: 34.0, lon: -81.0, isSilenced: true },
    { id: "fac-tx", latitude: 30.27, longitude: -97.74, isSilenced: false },
    { id: "fac-ak-high", lat: 64.84, lon: -147.72, isSilenced: false },
    { id: "fac-polar-n", lat: 86.2, lon: 120.0, isSilenced: false },
    { id: "fac-polar-s", lat: -86.5, lon: -45.0, isSilenced: false },
    { id: "fac-antimeridian-w", lat: 52.0, lon: 179.95, isSilenced: false },
    { id: "fac-antimeridian-e", lat: 52.0, lon: -179.95, isSilenced: false },
    { id: "fac-invalid", lat: "not-a-number", lon: -80.0, isSilenced: false }
  ];

  const alerts = [
    // Polygon containing fac-sc
    { id: "poly-inside", source: "nws", geometry: makeCirclePolygon(34.0, -81.0, 0.2, 32) },
    // Polygon just within 5-mile buffer of fac-sc (0.06 deg ~ 4.1 mi away from edge)
    { id: "poly-near-buffer", source: "nws", geometry: makeCirclePolygon(34.26, -81.0, 0.2, 32) },
    // Polygon just outside 5-mile buffer of fac-sc
    { id: "poly-outside-buffer", source: "nws", geometry: makeCirclePolygon(34.4, -81.0, 0.2, 32) },
    // Polygon with hole where facility sits in the hole (not inside, >5 mi from inner ring)
    {
      id: "poly-hole",
      source: "nws",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-82.0, 33.0],
            [-80.0, 33.0],
            [-80.0, 35.0],
            [-82.0, 35.0],
            [-82.0, 33.0]
          ],
          [
            [-81.3, 33.7],
            [-80.7, 33.7],
            [-80.7, 34.3],
            [-81.3, 34.3],
            [-81.3, 33.7]
          ]
        ]
      }
    },
    // MultiPolygon matching fac-tx on second polygon
    {
      id: "multipoly-hit",
      source: "spc",
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          makeCirclePolygon(42.0, -71.0, 0.1, 16).coordinates,
          makeCirclePolygon(30.27, -97.74, 0.1, 16).coordinates
        ]
      }
    },
    // MultiPolygon far from all facilities
    {
      id: "multipoly-miss",
      source: "spc",
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          makeCirclePolygon(42.0, -71.0, 0.1, 16).coordinates,
          makeCirclePolygon(44.0, -73.0, 0.1, 16).coordinates
        ]
      }
    },
    // Point with magnitude >= 3 (feltRad = 15) within 18 mi of fac-tx
    { id: "pt-mag4-hit", source: "usgs", magnitude: 4.2, geometry: { type: "Point", coordinates: [-97.74, 30.52] } },
    // Point with magnitude < 3 (feltRad = 5) outside radius
    { id: "pt-mag2-miss", source: "usgs", magnitude: 2.1, geometry: { type: "Point", coordinates: [-97.74, 30.8] } },
    // Point without magnitude
    { id: "pt-nomag-hit", source: "nws", geometry: { type: "Point", coordinates: [-81.02, 34.01] } },
    // High-latitude polygon near Fairbanks (64.84N, large longitude degree compression)
    { id: "high-lat-hit", source: "nws", geometry: makeCirclePolygon(64.84, -147.6, 0.05, 24) },
    { id: "high-lat-miss", source: "nws", geometry: makeCirclePolygon(64.84, -146.5, 0.05, 24) },
    // Polar polygon (>= 85N) where longitude collapses
    { id: "polar-n-hit", source: "nws", geometry: makeCirclePolygon(86.2, 121.0, 0.05, 16) },
    { id: "polar-n-miss", source: "nws", geometry: makeCirclePolygon(86.2, -60.0, 0.05, 16) },
    // South polar polygon (<= -85S)
    { id: "polar-s-hit", source: "nws", geometry: makeCirclePolygon(-86.5, -44.0, 0.05, 16) },
    // Antimeridian-crossing polygon (maxLon - minLon > 180)
    {
      id: "antimeridian-cross-hit",
      source: "tsunami",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [179.9, 51.9],
            [-179.9, 51.9],
            [-179.9, 52.1],
            [179.9, 52.1],
            [179.9, 51.9]
          ]
        ]
      }
    },
    // Non-crossing polygon near +179.99 whose buffer wraps across +180 to hit fac-antimeridian-e (-179.95)
    {
      id: "antimeridian-edge-wrap",
      source: "tsunami",
      geometry: makeCirclePolygon(52.0, 179.98, 0.01, 16)
    },
    // Direct affectedFacilityIds match on distant geometry
    {
      id: "direct-id-hit",
      source: "nws",
      affectedFacilityIds: ["fac-tx"],
      geometry: makeCirclePolygon(10.0, 10.0, 0.1, 16)
    },
    // Direct affectedFacilityIds match ONLY on silenced facility (must NOT match)
    {
      id: "direct-id-silenced-miss",
      source: "nws",
      affectedFacilityIds: ["fac-silenced"],
      geometry: makeCirclePolygon(10.0, 10.0, 0.1, 16)
    },
    // Basin-wide without geometry
    { id: "basin-wide", source: "nhc", isBasinWide: true, geometry: null },
    // No geometry, not basin-wide
    { id: "no-geom", source: "nws", geometry: null }
  ];

  state.currentFacilities = facilities;
  const prefiltered = getActiveFacilitiesForOverlap(facilities);

  for (const radius of [0.5, 5.0, 20.0]) {
    for (const alert of alerts) {
      const expected = baselineAlertOverlapsFacilityRadius(alert, radius);
      const actual2Arg = alertOverlapsFacilityRadius(alert, radius);
      const actual3Arg = alertOverlapsFacilityRadius(alert, radius, prefiltered);
      assert.equal(actual2Arg, expected, `2-arg mismatch for ${alert.id} at radius ${radius}`);
      assert.equal(actual3Arg, expected, `3-arg mismatch for ${alert.id} at radius ${radius}`);
    }
  }

  // Provider-specific bufferMiles override
  state.systemConfig = { nws: { bufferMiles: 25 }, spc: { bufferMiles: 0 } };
  for (const alert of alerts) {
    const expected = baselineAlertOverlapsFacilityRadius(alert, 1.0);
    const actual = alertOverlapsFacilityRadius(alert, 1.0, prefiltered);
    assert.equal(actual, expected, `systemConfig override mismatch for ${alert.id}`);
  }

  // Empty facilities -> returns true
  state.currentFacilities = [];
  assert.equal(alertOverlapsFacilityRadius(alerts[2], 5.0), true);

  // All facilities silenced -> returns false
  state.currentFacilities = [{ id: "only-silenced", lat: 34.0, lon: -81.0, isSilenced: true }];
  assert.equal(alertOverlapsFacilityRadius(alerts[0], 5.0), false);
  assert.equal(alertOverlapsFacilityRadius(alerts[0], 5.0, getActiveFacilitiesForOverlap()), false);
});

test("Regression: distant non-overlapping alerts do not invoke per-vertex haversineDistance", () => {
  resetState();
  state.currentFacilities = Array.from({ length: 100 }, (_, i) => ({
    id: `fac-${i}`,
    lat: 33.5 + (i % 10) * 0.05,
    lon: -81.5 + Math.floor(i / 10) * 0.05,
    isSilenced: false
  }));
  const prefiltered = getActiveFacilitiesForOverlap(state.currentFacilities);

  // Alert far away in California (~2000 miles from South Carolina facilities)
  const distantAlert = {
    id: "distant-ca",
    source: "nws",
    geometry: makeCirclePolygon(37.77, -122.42, 0.25, 64)
  };

  // Warm bbox cache
  getGeometryBBox(distantAlert.geometry);

  // haversineDistance calls Math.atan2 once per invocation; bbox fast-reject never calls Math.atan2.
  const origAtan2 = Math.atan2;
  let atan2Calls = 0;
  Math.atan2 = (...args) => {
    atan2Calls++;
    return origAtan2(...args);
  };

  try {
    const overlaps = alertOverlapsFacilityRadius(distantAlert, 5.0, prefiltered);
    assert.equal(overlaps, false);
    assert.equal(atan2Calls, 0, "distant alert must reject all facilities via bbox without calling haversineDistance");
  } finally {
    Math.atan2 = origAtan2;
  }
});

test("setFacilityRadius updates badge/slider/state synchronously and coalesces renderHazardPolygons to once per animation frame", () => {
  resetState();
  const badge = createMockElement("radius-val-badge", { textContent: "5.0 mi" });
  const slider = createMockElement("facility-radius-slider", { value: "5" });

  let renderHazardCalls = 0;
  let lastRenderedRadius = null;
  const origRenderHazard = globalThis.window.renderHazardPolygons;
  globalThis.window.renderHazardPolygons = () => {
    renderHazardCalls++;
    lastRenderedRadius = state.facilityRadiusMiles;
  };

  const rafQueue = [];
  const origRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  };

  try {
    // Simulate rapid slider drag events within a single frame
    setFacilityRadius("2.5");
    assert.equal(state.facilityRadiusMiles, 2.5);
    assert.equal(badge.textContent, "2.5 mi");
    assert.equal(slider.value, "2.5");

    setFacilityRadius("7.0");
    setFacilityRadius("12.5");
    setFacilityRadius("15.0");

    assert.equal(state.facilityRadiusMiles, 15.0);
    assert.equal(badge.textContent, "15.0 mi");
    assert.equal(slider.value, "15");
    assert.equal(renderHazardCalls, 0, "renderHazardPolygons must not run synchronously during slider drag");
    assert.equal(rafQueue.length, 1, "multiple drag events in one frame must coalesce into one rAF callback");

    // Flush frame 1
    const frame1 = rafQueue.shift();
    frame1();
    assert.equal(renderHazardCalls, 1, "renderHazardPolygons must run exactly once when frame flushes");
    assert.equal(lastRenderedRadius, 15.0, "flushed render must observe the latest radius value");

    // Drag again in frame 2
    setFacilityRadius("18.5");
    setFacilityRadius("20.0");
    assert.equal(badge.textContent, "20.0 mi");
    assert.equal(rafQueue.length, 1, "next frame drag schedules one new rAF callback");
    assert.equal(renderHazardCalls, 1);

    const frame2 = rafQueue.shift();
    frame2();
    assert.equal(renderHazardCalls, 2);
    assert.equal(lastRenderedRadius, 20.0);
  } finally {
    globalThis.requestAnimationFrame = origRaf;
    globalThis.window.renderHazardPolygons = origRenderHazard;
  }
});
