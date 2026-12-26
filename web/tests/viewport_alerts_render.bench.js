// web/tests/viewport_alerts_render.bench.js
// Before-and-after benchmark comparing legacy viewport alert rendering
// (uncached coordinate walk + clearLayers + 3x lon-offset cloning/L.geoJSON)
// against the optimized cached + diffed + single-world renderViewportAlerts().
// Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";

class BenchLayerGroup {
  constructor() {
    this._layers = new Set();
  }
  addLayer(l) {
    this._layers.add(l);
    return this;
  }
  removeLayer(l) {
    this._layers.delete(l);
    return this;
  }
  clearLayers() {
    this._layers.clear();
    return this;
  }
  hasLayer(l) {
    return this._layers.has(l);
  }
  getLayers() {
    return Array.from(this._layers);
  }
}

function makeBounds(south, west, north, east) {
  return {
    getSouth: () => south,
    getNorth: () => north,
    getWest: () => west,
    getEast: () => east,
    pad(ratio) {
      const latPad = (north - south) * ratio;
      const lonPad = (east - west) * ratio;
      return makeBounds(south - latPad, west - lonPad, north + latPad, east + lonPad);
    }
  };
}

let benchGeoJsonBuilds = 0;

globalThis.window = {
  location: { origin: "http://localhost:8787" },
  addEventListener() {},
  removeEventListener() {}
};
globalThis.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => []
};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.L = {
  circleMarker: (latlng, opts) => ({ latlng, opts }),
  geoJSON(geometry, opts) {
    benchGeoJsonBuilds++;
    // Simulate lightweight Leaflet coordinate traversal when building vector paths
    const ring = geometry?.coordinates?.[0];
    let checksum = 0;
    if (Array.isArray(ring)) {
      for (let i = 0; i < ring.length; i++) {
        checksum += ring[i][0] + ring[i][1];
      }
    }
    const layer = {
      checksum,
      addTo(grp) {
        grp.addLayer(this);
        return this;
      }
    };
    if (typeof opts?.onEachFeature === "function") {
      opts.onEachFeature({ type: "Feature", geometry }, layer);
    }
    return layer;
  }
};

const { state } = await import("../src/core/state.js");
const { cloneGeometryWithLonOffset } = await import("../src/core/utils.js");
const { renderViewportAlerts, clearViewportAlerts, registerHazardLayer } = await import("../src/map/polygons.js");

function makeDensePolygon(centerLat, centerLon, vertices = 64, radiusDeg = 0.25) {
  const ring = [];
  for (let i = 0; i <= vertices; i++) {
    const theta = (i / vertices) * Math.PI * 2;
    ring.push([centerLon + Math.cos(theta) * radiusDeg, centerLat + Math.sin(theta) * radiusDeg]);
  }
  return { type: "Polygon", coordinates: [ring] };
}

function buildMultiAlertFixture(totalAlerts = 250, vertices = 64) {
  const features = [];
  const ends = new Date(Date.now() + 3600_000).toISOString();
  for (let i = 0; i < totalAlerts; i++) {
    // Spread 60 alerts in/around the southeast US viewport and 190 nationwide
    const inRegion = i < 60;
    const lat = inRegion ? 32.5 + (i % 10) * 0.45 : 26.0 + ((i * 7) % 22);
    const lon = inRegion ? -86.5 + Math.floor(i / 10) * 0.75 : -122.0 + ((i * 11) % 50);
    features.push({
      id: `bench-alert-${i}`,
      type: "Feature",
      geometry: makeDensePolygon(lat, lon, vertices),
      properties: {
        id: `bench-alert-${i}`,
        event: i % 5 === 0 ? "Tornado Warning" : "Severe Thunderstorm Warning",
        severity: i % 5 === 0 ? "Extreme" : "Severe",
        status: "Actual",
        messageType: "Alert",
        ends
      }
    });
  }
  return features;
}

// Legacy baseline matching pre-optimization polygons.js behavior:
// uncached recursive walk + grp.clearLayers() + unconditional [0, -360, 360] clones/L.geoJSON
function legacyGeometryIntersectsBounds(geometry, bounds) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  const walk = (coords) => {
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
    for (const c of coords) walk(c);
  };
  walk(geometry.coordinates);
  const padBounds = bounds.pad(0.35);
  return (
    maxLat >= padBounds.getSouth() &&
    minLat <= padBounds.getNorth() &&
    maxLon >= padBounds.getWest() &&
    minLon <= padBounds.getEast()
  );
}

function runLegacyViewportRender(features, bounds, grp) {
  grp.clearLayers();
  for (const feat of features) {
    if (!legacyGeometryIntersectsBounds(feat.geometry, bounds)) continue;
    for (const off of [0, -360, 360]) {
      const shifted = cloneGeometryWithLonOffset(feat.geometry, off);
      L.geoJSON(shifted, {
        onEachFeature: (_f, layer) => registerHazardLayer(feat.id, layer)
      }).addTo(grp);
    }
  }
}

test("Benchmark: optimized cached+diffed renderViewportAlerts outperforms legacy full-rebuild across pans", async () => {
  const features = buildMultiAlertFixture(250, 64);
  const panSequence = [
    makeBounds(33.0, -85.5, 35.0, -83.0),
    makeBounds(33.2, -85.3, 35.2, -82.8),
    makeBounds(33.4, -85.1, 35.4, -82.6),
    makeBounds(33.6, -84.9, 35.6, -82.4),
    makeBounds(33.4, -85.1, 35.4, -82.6)
  ];

  // Legacy timing
  const legacyGrp = new BenchLayerGroup();
  for (let w = 0; w < 3; w++) {
    for (const b of panSequence) runLegacyViewportRender(features, b, legacyGrp);
  }
  benchGeoJsonBuilds = 0;
  const legacyRuns = 25;
  const t0 = performance.now();
  for (let r = 0; r < legacyRuns; r++) {
    for (const b of panSequence) {
      runLegacyViewportRender(features, b, legacyGrp);
    }
  }
  const legacyMs = (performance.now() - t0) / legacyRuns;
  const legacyBuildsPerSeq = benchGeoJsonBuilds / legacyRuns;

  // Optimized timing
  const optGrp = new BenchLayerGroup();
  let currentBounds = panSequence[0];
  state.layerGroups.viewportAlerts = optGrp;
  state.showViewportAllAlerts = true;
  state.viewportAlertsUserEnabled = true;
  state.disabledMapAlertTypes = new Set();
  state.disabledAlertFeeds = new Set();
  state.viewportAlertsCache = { timestamp: Date.now(), features, inFlight: null };
  state.mapInstance = {
    getZoom: () => 9,
    getBounds: () => currentBounds,
    hasLayer: () => true,
    addLayer() {},
    removeLayer() {}
  };

  // Warmup
  for (let w = 0; w < 3; w++) {
    clearViewportAlerts();
    for (const b of panSequence) {
      currentBounds = b;
      await renderViewportAlerts();
    }
  }

  benchGeoJsonBuilds = 0;
  const optRuns = 25;
  const t1 = performance.now();
  for (let r = 0; r < optRuns; r++) {
    clearViewportAlerts();
    for (const b of panSequence) {
      currentBounds = b;
      await renderViewportAlerts();
    }
  }
  const optMs = (performance.now() - t1) / optRuns;
  const optBuildsPerSeq = benchGeoJsonBuilds / optRuns;

  const speedup = legacyMs / Math.max(optMs, 0.001);
  console.log(
    `[Viewport Alerts Pan Benchmark 250A/64V x5 pans] legacy=${legacyMs.toFixed(3)}ms (${legacyBuildsPerSeq} geoJSON builds), ` +
      `optimized=${optMs.toFixed(3)}ms (${optBuildsPerSeq} geoJSON builds) => ${speedup.toFixed(1)}x faster`
  );

  assert.ok(
    optBuildsPerSeq < legacyBuildsPerSeq * 0.2,
    `expected >5x fewer GeoJSON builds (${optBuildsPerSeq} vs ${legacyBuildsPerSeq})`
  );
  assert.ok(
    optMs < legacyMs * 0.35,
    `expected >=3x speedup over legacy (${optMs.toFixed(3)}ms vs ${legacyMs.toFixed(3)}ms)`
  );
});
