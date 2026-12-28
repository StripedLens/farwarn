// web/tests/viewport_alerts_render.test.js
// Regression tests for debounced viewport alert rendering, geometryBBoxCache reuse,
// incremental viewportAlertRegistry layer diffing, and viewport-scoped antimeridian copies.

import test from "node:test";
import assert from "node:assert/strict";

// ---------------------------------------------------------------------------
// Minimal DOM & Leaflet mocks for Node-native testing
// ---------------------------------------------------------------------------
class MockClassList {
  constructor() {
    this._set = new Set();
  }
  add(...cls) {
    for (const c of cls) if (c) this._set.add(c);
  }
  remove(...cls) {
    for (const c of cls) if (c) this._set.delete(c);
  }
  contains(c) {
    return this._set.has(c);
  }
}

class MockElement {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.style = {};
    this.classList = new MockClassList();
    this.disabled = false;
    this.checked = false;
  }
}

class MockLayerGroup {
  constructor(name) {
    this.name = name;
    this._layers = new Set();
    this.clearCount = 0;
    this.addCount = 0;
    this.removeCount = 0;
  }
  addLayer(layer) {
    this._layers.add(layer);
    this.addCount++;
    return this;
  }
  removeLayer(layer) {
    if (this._layers.delete(layer)) {
      this.removeCount++;
    }
    return this;
  }
  clearLayers() {
    this.clearCount++;
    this._layers.clear();
    return this;
  }
  getLayers() {
    return Array.from(this._layers);
  }
  hasLayer(layer) {
    return this._layers.has(layer);
  }
  resetStats() {
    this.clearCount = 0;
    this.addCount = 0;
    this.removeCount = 0;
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

let geoJsonCreateCount = 0;
let layerSeq = 0;

function createMockLeaflet() {
  return {
    circleMarker(latlng, options = {}) {
      return {
        _id: ++layerSeq,
        _type: "circleMarker",
        _latlng: latlng,
        options: { ...options },
        _el: new MockElement("path"),
        getElement() {
          return this._el;
        },
        bringToFront() {}
      };
    },
    geoJSON(geometry, options = {}) {
      geoJsonCreateCount++;
      const childEl = new MockElement("path");
      const childLayer = {
        _id: ++layerSeq,
        _type: "featureLayer",
        _geometry: geometry,
        options: { ...(options.style || {}) },
        getElement() {
          return childEl;
        },
        bringToFront() {}
      };
      const geoLayer = {
        _id: ++layerSeq,
        _type: "geoJSON",
        _geometry: geometry,
        _childLayer: childLayer,
        options: { ...options },
        addTo(group) {
          group.addLayer(this);
          return this;
        }
      };
      if (typeof options.onEachFeature === "function") {
        options.onEachFeature({ type: "Feature", geometry }, childLayer);
      }
      return geoLayer;
    }
  };
}

const mockDom = new Map();
const mockMapLayers = new Set();
let mockZoom = 9;
let mockBounds = makeBounds(33.0, -85.0, 35.0, -83.0);

globalThis.window = {
  location: { origin: "http://localhost:8787" },
  addEventListener() {},
  removeEventListener() {}
};

globalThis.document = {
  getElementById(id) {
    return mockDom.get(id) || null;
  },
  querySelector() {
    return null;
  },
  querySelectorAll() {
    return [];
  },
  createElement(tag) {
    return new MockElement(tag);
  }
};

globalThis.localStorage = {
  _data: new Map(),
  getItem(k) {
    return this._data.has(k) ? this._data.get(k) : null;
  },
  setItem(k, v) {
    this._data.set(k, String(v));
  },
  removeItem(k) {
    this._data.delete(k);
  }
};

globalThis.L = createMockLeaflet();

const { state } = await import("../src/core/state.js");
const {
  getGeometryBBox,
  getViewportLonOffsets,
  geometryIntersectsBounds,
  fetchViewportAllAlerts,
  renderViewportAlerts,
  scheduleViewportAlertsRender,
  cancelScheduledViewportAlertsRender,
  clearViewportAlerts,
  viewportAlertRegistry,
  hazardLayersById,
  renderedFacilityAlertIds
} = await import("../src/map/polygons.js");
const { clearAllMapLayerErrors, getMapLayerErrors, clearAllMapLayerStatuses, getMapLayerStatuses } = await import(
  "../src/map/resilience.js"
);
const { updateViewportAlertsZoomState } = await import("../src/map/map.js");

function makeSquarePolygon(centerLat, centerLon, halfDeg = 0.25) {
  return {
    type: "Polygon",
    coordinates: [
      [
        [centerLon - halfDeg, centerLat - halfDeg],
        [centerLon + halfDeg, centerLat - halfDeg],
        [centerLon + halfDeg, centerLat + halfDeg],
        [centerLon - halfDeg, centerLat + halfDeg],
        [centerLon - halfDeg, centerLat - halfDeg]
      ]
    ]
  };
}

function makeAlertFeature(id, centerLat, centerLon, extraProps = {}) {
  return {
    id,
    type: "Feature",
    geometry: makeSquarePolygon(centerLat, centerLon),
    properties: {
      id,
      event: "Severe Thunderstorm Warning",
      severity: "Severe",
      status: "Actual",
      messageType: "Alert",
      ends: new Date(Date.now() + 3600_000).toISOString(),
      ...extraProps
    }
  };
}

function resetTestEnv(features = []) {
  cancelScheduledViewportAlertsRender();
  const vpGroup = new MockLayerGroup("viewportAlerts");
  state.layerGroups.viewportAlerts = vpGroup;
  state.showViewportAllAlerts = true;
  state.viewportAlertsUserEnabled = true;
  state.disabledMapAlertTypes = new Set();
  state.disabledAlertFeeds = new Set();
  state.viewportAlertsCache = {
    timestamp: Date.now(),
    features,
    inFlight: null
  };
  mockZoom = 9;
  mockBounds = makeBounds(33.0, -85.0, 35.0, -83.0);
  mockMapLayers.clear();
  mockMapLayers.add(vpGroup);
  state.mapInstance = {
    getZoom: () => mockZoom,
    getBounds: () => mockBounds,
    hasLayer: (l) => mockMapLayers.has(l),
    addLayer: (l) => mockMapLayers.add(l),
    removeLayer: (l) => mockMapLayers.delete(l)
  };
  renderedFacilityAlertIds.clear();
  clearViewportAlerts();
  clearAllMapLayerErrors();
  clearAllMapLayerStatuses();
  vpGroup.resetStats();
  geoJsonCreateCount = 0;
  return vpGroup;
}

// ---------------------------------------------------------------------------
// 1. geometryBBoxCache & GeoJSON type coverage
// ---------------------------------------------------------------------------
test("getGeometryBBox handles LineString, MultiLineString, MultiPoint, and GeometryCollection with WeakMap caching", () => {
  const line = {
    type: "LineString",
    coordinates: [
      [-84.5, 33.5],
      [-83.2, 34.8]
    ]
  };
  const lineBox = getGeometryBBox(line);
  assert.deepEqual(lineBox, { minLat: 33.5, maxLat: 34.8, minLon: -84.5, maxLon: -83.2 });
  assert.strictEqual(getGeometryBBox(line), lineBox, "cached WeakMap reference must be returned");

  const multiLine = {
    type: "MultiLineString",
    coordinates: [
      [
        [-90.0, 30.0],
        [-89.0, 31.0]
      ],
      [
        [-85.0, 35.0],
        [-84.0, 36.0]
      ]
    ]
  };
  assert.deepEqual(getGeometryBBox(multiLine), { minLat: 30.0, maxLat: 36.0, minLon: -90.0, maxLon: -84.0 });

  const collection = {
    type: "GeometryCollection",
    geometries: [
      { type: "Point", coordinates: [-82.0, 32.0] },
      {
        type: "Polygon",
        coordinates: [
          [
            [-86.0, 34.0],
            [-85.0, 34.0],
            [-85.0, 35.5],
            [-86.0, 35.5],
            [-86.0, 34.0]
          ]
        ]
      }
    ]
  };
  const colBox = getGeometryBBox(collection);
  assert.deepEqual(colBox, { minLat: 32.0, maxLat: 35.5, minLon: -86.0, maxLon: -82.0 });
  assert.strictEqual(getGeometryBBox(collection), colBox);
});

test("geometryIntersectsBounds reuses geometryBBoxCache without re-walking coordinates across pans", () => {
  let coordReads = 0;
  const rawRing = [
    [-84.2, 33.8],
    [-83.8, 33.8],
    [-83.8, 34.2],
    [-84.2, 34.2],
    [-84.2, 33.8]
  ];
  const trackedRing = new Proxy(rawRing, {
    get(target, prop, receiver) {
      if (prop === "0") coordReads++;
      return Reflect.get(target, prop, receiver);
    }
  });
  const geom = { type: "Polygon", coordinates: [trackedRing] };

  const b1 = makeBounds(33.0, -85.0, 35.0, -83.0);
  const b2 = makeBounds(33.5, -84.5, 35.5, -82.5);
  const b3 = makeBounds(40.0, -75.0, 42.0, -73.0);

  assert.equal(geometryIntersectsBounds(geom, b1), true);
  assert.equal(coordReads, 1, "first call should walk coordinates once to populate WeakMap");

  assert.equal(geometryIntersectsBounds(geom, b2), true);
  assert.equal(geometryIntersectsBounds(geom, b3), false);
  assert.equal(coordReads, 1, "subsequent pans must hit geometryBBoxCache without re-walking vertices");
});

// ---------------------------------------------------------------------------
// 2. Debounced pan/zoom collapse & cancellation
// ---------------------------------------------------------------------------
test("scheduleViewportAlertsRender collapses overlapping zoomend and moveend bursts into a single render", async () => {
  const f1 = makeAlertFeature("alert-debounce-1", 34.0, -84.0);
  const vpGroup = resetTestEnv([f1]);

  // Simulate rapid overlapping calls (e.g. zoomend -> updateViewportAlertsZoomState + moveend bursts)
  scheduleViewportAlertsRender(25);
  scheduleViewportAlertsRender(25);
  scheduleViewportAlertsRender(25);

  assert.equal(geoJsonCreateCount, 0, "render must not execute synchronously before debounce window");

  await new Promise((resolve) => setTimeout(resolve, 60));

  assert.equal(geoJsonCreateCount, 1, "overlapping burst should collapse into a single render pass");
  assert.equal(vpGroup.getLayers().length, 1);
  assert.equal(viewportAlertRegistry.size, 1);
});

test("updateViewportAlertsZoomState delegates to window.scheduleViewportAlertsRender and clearViewportAlerts cancels pending timers", async () => {
  const f1 = makeAlertFeature("alert-cancel-1", 34.0, -84.0);
  const vpGroup = resetTestEnv([f1]);

  let scheduleCalls = 0;
  window.scheduleViewportAlertsRender = () => {
    scheduleCalls++;
    scheduleViewportAlertsRender(35);
  };
  window.clearViewportAlerts = clearViewportAlerts;

  // Zoomed in >= 8: triggers scheduled render
  updateViewportAlertsZoomState(true);
  assert.equal(scheduleCalls, 1, "updateViewportAlertsZoomState should invoke scheduleViewportAlertsRender");
  assert.equal(geoJsonCreateCount, 0, "should wait for debounce timer");

  // Immediately zoom out below 8 before debounce fires -> cancels pending timer
  mockZoom = 6;
  updateViewportAlertsZoomState(true);

  await new Promise((resolve) => setTimeout(resolve, 70));

  assert.equal(geoJsonCreateCount, 0, "pending debounced render must be cancelled when zoom drops below 8");
  assert.equal(vpGroup.getLayers().length, 0);
  assert.equal(viewportAlertRegistry.size, 0);

  delete window.scheduleViewportAlertsRender;
  delete window.clearViewportAlerts;
});

// ---------------------------------------------------------------------------
// 3. Incremental layer diffing, retention, replacement, and cleanup
// ---------------------------------------------------------------------------
test("renderViewportAlerts incrementally retains unchanged layers, removes exited entries, and cleans up hazardLayersById", async () => {
  const a1 = makeAlertFeature("vp-1", 34.0, -84.0);
  const a2 = makeAlertFeature("vp-2", 34.4, -83.6);
  const a3 = makeAlertFeature("vp-3", 36.2, -83.6); // initially outside [33..35] padded to [32.3..35.7]
  const vpGroup = resetTestEnv([a1, a2, a3]);

  // Initial render: a1 and a2 are in viewport
  await renderViewportAlerts();
  assert.equal(vpGroup.clearCount, 0, "must not call grp.clearLayers() during normal render");
  assert.equal(viewportAlertRegistry.size, 2);
  assert.equal(vpGroup.getLayers().length, 2);
  assert.ok(hazardLayersById.has("vp-1"));
  assert.ok(hazardLayersById.has("vp-2"));
  assert.equal(hazardLayersById.has("vp-3"), false);

  const retainedLayerA2 = viewportAlertRegistry.get("vp-2").layers[0];
  vpGroup.resetStats();
  geoJsonCreateCount = 0;

  // Pan north so a1 exits, a2 stays, and a3 enters
  mockBounds = makeBounds(35.0, -85.0, 37.0, -83.0);
  await renderViewportAlerts();

  assert.equal(vpGroup.clearCount, 0, "pan must not call grp.clearLayers()");
  assert.equal(geoJsonCreateCount, 1, "only newly entering alert a3 should create a GeoJSON layer");
  assert.equal(vpGroup.addCount, 1, "only a3 should be added to layer group");
  assert.equal(vpGroup.removeCount, 1, "only exited alert a1 should be removed from layer group");
  assert.strictEqual(
    viewportAlertRegistry.get("vp-2").layers[0],
    retainedLayerA2,
    "unchanged alert a2 must retain its exact Leaflet layer instance"
  );
  assert.equal(viewportAlertRegistry.has("vp-1"), false);
  assert.equal(hazardLayersById.has("vp-1"), false, "exited alert must be unregistered from hazardLayersById");
  assert.ok(hazardLayersById.has("vp-2"));
  assert.ok(hazardLayersById.has("vp-3"));

  // clearViewportAlerts removes all layers and unregisters hazardLayersById
  clearViewportAlerts();
  assert.equal(viewportAlertRegistry.size, 0);
  assert.equal(vpGroup.getLayers().length, 0);
  assert.equal(hazardLayersById.has("vp-2"), false);
  assert.equal(hazardLayersById.has("vp-3"), false);
});

test("renderViewportAlerts recreates cached entry when geometry, style colors, or lonOffsets change", async () => {
  const a1 = makeAlertFeature("vp-update-1", 34.0, -84.0, {
    event: "Wind Advisory",
    severity: "Moderate"
  });
  const vpGroup = resetTestEnv([a1]);

  await renderViewportAlerts();
  const layerV1 = viewportAlertRegistry.get("vp-update-1").layers[0];
  assert.equal(viewportAlertRegistry.get("vp-update-1").strokeColor, "#d97706");

  // 1. Style color change (severity upgraded to Extreme / Tornado Warning)
  a1.properties.event = "Tornado Warning";
  a1.properties.severity = "Extreme";
  await renderViewportAlerts();
  const layerV2 = viewportAlertRegistry.get("vp-update-1").layers[0];
  assert.notStrictEqual(layerV2, layerV1, "color change must recreate layer");
  assert.equal(viewportAlertRegistry.get("vp-update-1").strokeColor, "#dc2626");
  assert.equal(vpGroup.getLayers().length, 1);

  // 2. Geometry reference change
  a1.geometry = makeSquarePolygon(34.05, -84.05);
  await renderViewportAlerts();
  const layerV3 = viewportAlertRegistry.get("vp-update-1").layers[0];
  assert.notStrictEqual(layerV3, layerV2, "geometry change must recreate layer");
  assert.equal(vpGroup.getLayers().length, 1);
});

test("renderViewportAlerts preserves VTEC filtering, renderedFacilityAlertIds deduplication, and lazy pendingZoneFeatures", async () => {
  const cancelledVtec = makeAlertFeature("vtec-can", 34.0, -84.0, {
    parameters: { VTEC: ["/O.CAN.KFFC.TO.W.0001.260101T0000Z-260101T0100Z/"] }
  });
  const facilityDup = makeAlertFeature("fac-dup", 34.0, -84.0);
  const zoneAlert = {
    id: "zone-only-1",
    type: "Feature",
    geometry: null,
    properties: {
      id: "zone-only-1",
      event: "Flood Watch",
      severity: "Moderate",
      ends: new Date(Date.now() + 3600_000).toISOString(),
      geocode: { UGC: ["GAZ033"] },
      affectedZones: ["https://api.weather.gov/zones/forecast/GAZ033"]
    }
  };

  const vpGroup = resetTestEnv([cancelledVtec, facilityDup, zoneAlert]);
  renderedFacilityAlertIds.add("fac-dup");

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async json() {
      return { geometry: makeSquarePolygon(34.0, -84.0) };
    }
  });

  try {
    await renderViewportAlerts();
    assert.equal(viewportAlertRegistry.has("vtec-can"), false, "CAN VTEC action must be skipped");
    assert.equal(viewportAlertRegistry.has("fac-dup"), false, "renderedFacilityAlertIds must be deduplicated");
    assert.equal(viewportAlertRegistry.has("zone-only-1"), true, "lazy zone feature should resolve and register");
    assert.equal(vpGroup.getLayers().length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 4. Antimeridian world copy scoping
// ---------------------------------------------------------------------------
test("getViewportLonOffsets and renderViewportAlerts limit world copies to [0] inside [-180, 180] and add -360/360 across antimeridian", async () => {
  assert.deepEqual(getViewportLonOffsets({ south: 30, north: 40, west: -100, east: -80 }), [0]);
  assert.deepEqual(getViewportLonOffsets({ south: 50, north: 55, west: -185, east: -175 }), [0, -360]);
  assert.deepEqual(getViewportLonOffsets({ south: 50, north: 55, west: 175, east: 185 }), [0, 360]);
  assert.deepEqual(getViewportLonOffsets({ south: -10, north: 10, west: -190, east: 190 }), [0, -360, 360]);

  // Inside [-180, 180]: only 1 L.geoJSON layer per alert
  const conusAlert = makeAlertFeature("conus-1", 34.0, -84.0);
  resetTestEnv([conusAlert]);
  await renderViewportAlerts();
  assert.equal(geoJsonCreateCount, 1, "CONUS viewport should build only 1 GeoJSON layer (offset 0)");
  assert.equal(viewportAlertRegistry.get("conus-1").lonOffsetsKey, "0");

  // Crossing western antimeridian (padded west < -180): alert at +178 lon matches via -360 offset
  const aleutianAlert = makeAlertFeature("aleutian-east-1", 52.0, 178.0);
  resetTestEnv([aleutianAlert]);
  mockBounds = makeBounds(51.0, -183.0, 53.0, -177.0);
  await renderViewportAlerts();
  assert.equal(viewportAlertRegistry.has("aleutian-east-1"), true, "alert at +178 should intersect via -360 offset");
  assert.equal(viewportAlertRegistry.get("aleutian-east-1").lonOffsetsKey, "0,-360");
  assert.equal(geoJsonCreateCount, 2, "western antimeridian viewport should create 2 world copies (0 and -360)");

  // Crossing eastern antimeridian (padded east > 180): alert at -178 lon matches via +360 offset
  const aleutianWestAlert = makeAlertFeature("aleutian-west-1", 52.0, -178.0);
  resetTestEnv([aleutianWestAlert]);
  mockBounds = makeBounds(51.0, 177.0, 53.0, 183.0);
  await renderViewportAlerts();
  assert.equal(viewportAlertRegistry.has("aleutian-west-1"), true, "alert at -178 should intersect via +360 offset");
  assert.equal(viewportAlertRegistry.get("aleutian-west-1").lonOffsetsKey, "0,360");
  assert.equal(geoJsonCreateCount, 2, "eastern antimeridian viewport should create 2 world copies (0 and 360)");
});

// ---------------------------------------------------------------------------
// 5. Viewport alerts loading chip, NWS error + Retry, and >20 zone truncation
// ---------------------------------------------------------------------------
test("fetchViewportAllAlerts surfaces NWS nationwide + fallback failures to #map-resilience-bar with working Retry and clears on recovery or disable", async () => {
  resetTestEnv([]);
  state.viewportAlertsCache = { timestamp: 0, features: [], inFlight: null };

  const origFetch = globalThis.fetch;
  let mode = "fail";
  try {
    let sawLoadingStatus = false;
    globalThis.fetch = async (url) => {
      if (String(url) === "https://api.weather.gov/alerts/active") {
        const loading = getMapLayerStatuses().find((s) => s.key === "viewportAlerts");
        if (loading && loading.kind === "loading" && loading.statusText === "Loading...") {
          sawLoadingStatus = true;
        }
      }
      if (mode === "fail") {
        return {
          ok: false,
          status: 500,
          async json() {
            return {};
          }
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            features: [makeAlertFeature("recovered-vp-1", 34.0, -84.0)]
          };
        }
      };
    };

    await renderViewportAlerts();
    assert.equal(sawLoadingStatus, true, "Expected neutral loading status during NWS fetch");
    assert.equal(getMapLayerStatuses().length, 0, "Loading status must clear after failure");

    const errChip = getMapLayerErrors().find((e) => e.key === "viewportAlerts");
    assert.ok(errChip, "Expected viewportAlerts error chip when nationwide and state fallback fail");
    assert.equal(errChip.severity, "error");
    assert.equal(errChip.statusText, "HTTP 500");
    assert.equal(typeof errChip.onRetry, "function");

    // Trigger Retry after NWS recovers
    mode = "ok";
    await errChip.onRetry();
    assert.equal(getMapLayerErrors().length, 0, "Error chip must clear on recovery");
    assert.equal(viewportAlertRegistry.has("recovered-vp-1"), true, "Recovered alert should render");

    // Simulate another failure and verify disabling clears the error immediately
    mode = "fail";
    state.viewportAlertsCache = { timestamp: 0, features: [], inFlight: null };
    await fetchViewportAllAlerts();
    assert.equal(getMapLayerErrors().length, 1);

    state.viewportAlertsUserEnabled = false;
    updateViewportAlertsZoomState(true);
    assert.equal(getMapLayerErrors().length, 0, "Disabling viewportAlerts must clear error chip");
    assert.equal(getMapLayerStatuses().length, 0, "Disabling viewportAlerts must clear status chip");
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv([]);
  }
});

test("renderViewportAlerts displays neutral truncation chip when pendingZoneFeatures exceeds 20 and clears on zoom-out or disable", async () => {
  const zoneAlerts = Array.from({ length: 24 }, (_, idx) => ({
    id: `zone-trunc-${idx + 1}`,
    type: "Feature",
    geometry: null,
    properties: {
      id: `zone-trunc-${idx + 1}`,
      event: "Flood Watch",
      severity: "Moderate",
      ends: new Date(Date.now() + 3600_000).toISOString(),
      geocode: { UGC: ["GAZ033"] },
      affectedZones: [`https://api.weather.gov/zones/forecast/GAZ${String(idx + 1).padStart(3, "0")}`]
    }
  }));

  resetTestEnv(zoneAlerts);

  const origFetch = globalThis.fetch;
  let zoneFetchCount = 0;
  globalThis.fetch = async () => {
    zoneFetchCount += 1;
    return {
      ok: true,
      async json() {
        return { geometry: makeSquarePolygon(34.0, -84.0) };
      }
    };
  };

  try {
    await renderViewportAlerts();
    assert.equal(zoneFetchCount, 20, "Lazy zone geometry cap must remain 20");
    assert.equal(getMapLayerErrors().length, 0, "Zone truncation must not create a Map Issue error");

    const truncChip = getMapLayerStatuses().find((s) => s.key === "viewportAlerts");
    assert.ok(truncChip, "Expected neutral truncation chip when >20 zone alerts match");
    assert.equal(truncChip.kind, "info");
    assert.equal(truncChip.statusText, "Showing 20 of 24 zone alerts");

    // Zooming out below 8 clears the truncation chip
    mockZoom = 6;
    updateViewportAlertsZoomState(true);
    assert.equal(getMapLayerStatuses().length, 0, "Zooming out must clear neutral truncation chip");
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv([]);
  }
});
