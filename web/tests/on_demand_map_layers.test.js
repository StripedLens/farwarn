// web/tests/on_demand_map_layers.test.js
// Unit tests for on-demand map layer renderers (buoys, rivers, thermalHotspots):
// bbox formatting, marker & sanitized popup rendering, zoomRequired guidance,
// resilience bar error reporting/clearing, thermal window switching, debounced refresh,
// out-of-order request deduplication, and valid provider filter keys.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// Minimal DOM & Leaflet mocks
// ---------------------------------------------------------------------------
class MockClassList {
  constructor() {
    this._set = new Set();
  }
  add(...cls) {
    cls.forEach((c) => {
      if (c) this._set.add(c);
    });
  }
  remove(...cls) {
    cls.forEach((c) => {
      if (c) this._set.delete(c);
    });
  }
  contains(c) {
    return this._set.has(c);
  }
  toggle(c, force) {
    const next = force !== undefined ? Boolean(force) : !this._set.has(c);
    if (next) this._set.add(c);
    else this._set.delete(c);
    return next;
  }
}

class MockElement {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.className = "";
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.classList = new MockClassList();
    this.attributes = new Map();
    this.listeners = new Map();
    this.value = "";
    this.textContent = "";
    this.innerHTML = "";
    this.disabled = false;
    this.isConnected = true;
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k) {
    return this.attributes.get(k) ?? null;
  }
  appendChild(child) {
    child.parentNode = this;
    child.isConnected = true;
    this.children.push(child);
    if (child.id) mockDomById.set(child.id, child);
    return child;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
}

const mockDomById = new Map();

function registerElement(tag, id) {
  const el = new MockElement(tag, id);
  mockDomById.set(id, el);
  return el;
}

function createMockLayerGroup() {
  const layers = [];
  return {
    layers,
    addLayer(l) {
      layers.push(l);
    },
    clearLayers() {
      layers.length = 0;
    }
  };
}

function createMockMarker(type, latlng, opts) {
  return {
    type,
    latlng,
    opts,
    popupHtml: null,
    bindPopup(html) {
      this.popupHtml = html;
      return this;
    }
  };
}

globalThis.document = {
  hidden: false,
  getElementById(id) {
    return mockDomById.get(id) || null;
  },
  createElement(tag) {
    return new MockElement(tag);
  },
  querySelectorAll() {
    return [];
  }
};

globalThis.localStorage = {
  _map: new Map(),
  getItem(k) {
    return this._map.has(k) ? this._map.get(k) : null;
  },
  setItem(k, v) {
    this._map.set(k, String(v));
  },
  removeItem(k) {
    this._map.delete(k);
  }
};

let savedSettingsCount = 0;
globalThis.window = {
  innerWidth: 1280,
  location: { origin: "http://127.0.0.1:8787", hostname: "127.0.0.1", pathname: "/" },
  saveUserMapSettings() {
    savedSettingsCount += 1;
  }
};

globalThis.L = {
  divIcon(opts) {
    return { _kind: "divIcon", ...opts };
  },
  marker(latlng, opts) {
    return createMockMarker("marker", latlng, opts);
  },
  circleMarker(latlng, opts) {
    return createMockMarker("circleMarker", latlng, opts);
  }
};

const { state } = await import("../src/core/state.js");
const { ALERT_TYPE_DEFINITIONS } = await import("../src/constants.js");
const { clearAllMapLayerErrors, getMapLayerErrors, clearAllMapLayerStatuses, getMapLayerStatuses } = await import(
  "../src/map/resilience.js"
);
const {
  getMapViewportBbox,
  loadAndRenderMapBuoys,
  loadAndRenderMapRivers,
  loadAndRenderMapTides,
  loadAndRenderMapThermalHotspots,
  setThermalHotspotsHours,
  scheduleOnDemandMapLayersRefresh,
  cancelScheduledOnDemandMapLayersRefresh,
  clearOnDemandLayerState
} = await import("../src/map/on-demand-layers.js");
const { toggleMapLayer } = await import("../src/map/map.js");

function createMockMap({ west = -82.5, south = 27.0, east = -79.5, north = 30.0, zoom = 8 } = {}) {
  const activeLayers = new Set();
  return {
    activeLayers,
    getZoom: () => zoom,
    getBounds: () => ({
      getWest: () => west,
      getSouth: () => south,
      getEast: () => east,
      getNorth: () => north
    }),
    hasLayer: (grp) => activeLayers.has(grp),
    addLayer: (grp) => activeLayers.add(grp),
    removeLayer: (grp) => activeLayers.delete(grp)
  };
}

function resetTestEnv(boundsOpts = {}) {
  cancelScheduledOnDemandMapLayersRefresh();
  mockDomById.clear();
  savedSettingsCount = 0;
  registerElement("div", "map-container");
  const overlayTopBar = registerElement("div", "map-overlay-top-bar");
  mockDomById.get("map-container").appendChild(overlayTopBar);
  const statusStrip = registerElement("div", "map-status-strip");
  statusStrip.style.display = "none";
  overlayTopBar.appendChild(statusStrip);
  const bar = registerElement("div", "map-resilience-bar");
  bar.style.display = "none";
  overlayTopBar.appendChild(bar);
  registerElement("div", "thermal-map-status");
  registerElement("div", "rivers-map-status");
  registerElement("div", "tides-map-status");
  const select = registerElement("select", "thermal-hotspots-hours-select");
  select.value = "24";

  clearAllMapLayerErrors();
  clearAllMapLayerStatuses();

  state.mapInstance = createMockMap(boundsOpts);
  state.layerGroups.buoy = createMockLayerGroup();
  state.layerGroups.river = createMockLayerGroup();
  state.layerGroups.tides = createMockLayerGroup();
  state.layerGroups.thermalHotspots = createMockLayerGroup();
  state.thermalHotspotsHours = 24;
  state.mapBuoysState = { loading: false, count: 0, lastFetched: 0, requestSeq: 0 };
  state.mapRiversState = { loading: false, count: 0, zoomRequired: false, lastFetched: 0, requestSeq: 0 };
  state.mapTidesState = { loading: false, count: 0, lastFetched: 0, requestSeq: 0 };
  state.mapThermalState = { loading: false, count: 0, hours: 24, lastFetched: 0, timer: null, requestSeq: 0 };
}

// ---------------------------------------------------------------------------
// 1. Viewport bbox formatting & clamping
// ---------------------------------------------------------------------------
test("getMapViewportBbox formats clamped west,south,east,north and rejects invalid bounds", () => {
  const map = createMockMap({ west: -195.12345, south: -95.5, east: 185.67891, north: 92.25 });
  assert.equal(getMapViewportBbox(map), "-180.0000,-90.0000,180.0000,90.0000");

  const normalMap = createMockMap({ west: -81.45678, south: 28.12344, east: -79.2, north: 29.8 });
  assert.equal(getMapViewportBbox(normalMap), "-81.4568,28.1234,-79.2000,29.8000");

  const invertedMap = createMockMap({ west: -75, south: 35, east: -80, north: 30 });
  assert.equal(getMapViewportBbox(invertedMap), null);
  assert.equal(getMapViewportBbox(null), null);
});

// ---------------------------------------------------------------------------
// 2. Buoys renderer: fetches /api/map/buoys, renders markers & escapes HTML
// ---------------------------------------------------------------------------
test("loadAndRenderMapBuoys fetches viewport buoys, renders sanitized telemetry popups, and clears resilience bar", async () => {
  resetTestEnv();
  state.mapInstance.addLayer(state.layerGroups.buoy);

  const requestedUrls = [];
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      requestedUrls.push(String(url));
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            provider: "ndbc",
            features: [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [-80.18, 28.51] },
                properties: {
                  stationId: '41009<script>alert("x")</script>',
                  waveHeightFt: 6.2,
                  dominantWavePeriodSec: 9,
                  windDirDeg: 90,
                  windSpeedKts: 15.4,
                  windGustKts: 19.8,
                  waterTempF: 78.4,
                  waterTempC: 25.8,
                  pressureMb: 1014.2,
                  observedAt: new Date().toISOString(),
                  ndbcUrl: "javascript:alert(1)"
                }
              }
            ]
          })
      };
    };

    await loadAndRenderMapBuoys(true);

    assert.equal(requestedUrls.length, 1);
    assert.match(requestedUrls[0], /\/api\/map\/buoys\?bbox=-82\.5000%2C27\.0000%2C-79\.5000%2C30\.0000$/);
    assert.equal(state.layerGroups.buoy.layers.length, 1);
    const marker = state.layerGroups.buoy.layers[0];
    assert.deepEqual(marker.latlng, [28.51, -80.18]);
    assert.match(marker.popupHtml, /41009&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
    assert.doesNotMatch(marker.popupHtml, /<script>/);
    assert.doesNotMatch(marker.popupHtml, /javascript:/);
    assert.match(marker.popupHtml, /6\.2 ft @ 9s/);
    assert.match(marker.popupHtml, /E \(90°\) 15\.4 kt gust 19\.8 kt/);
    assert.match(marker.popupHtml, /78\.4°F/);
    assert.equal(getMapLayerErrors().length, 0);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 3. Rivers renderer: handles zoomRequired: true and live gauges + XSS escape
// ---------------------------------------------------------------------------
test("loadAndRenderMapRivers surfaces zoomRequired guidance chip and clears it once zoomed in with gauges", async () => {
  resetTestEnv();
  state.mapInstance.addLayer(state.layerGroups.river);

  const origFetch = globalThis.fetch;
  try {
    // Zoomed out -> zoomRequired: true
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          provider: "rivers",
          zoomRequired: true,
          minZoom: 7,
          count: 0,
          features: []
        })
    });

    await loadAndRenderMapRivers(true);

    assert.equal(state.layerGroups.river.layers.length, 0);
    assert.equal(state.mapRiversState.zoomRequired, true);
    assert.equal(getMapLayerErrors().length, 0, "zoomRequired must not report an error in #map-resilience-bar");
    const chip = getMapLayerStatuses().find((e) => e.key === "rivers");
    assert.ok(chip, "Expected zoom guidance chip in neutral #map-status-strip");
    assert.equal(chip.kind, "info");
    assert.match(chip.statusText, /Zoom in closer to load gauges \(zoom 7\+\)/);
    assert.match(document.getElementById("rivers-map-status").textContent, /Zoom in closer/);

    // Zoomed in -> returns live gauge
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          provider: "rivers",
          zoomRequired: false,
          count: 1,
          totalInViewport: 1,
          features: [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [-81.04, 33.99] },
              properties: {
                siteCode: "02169500",
                siteName: "CONGAREE RIVER <img src=x onerror=alert(1)>",
                gaugeHeightFt: 12.45,
                observedAt: new Date().toISOString(),
                usgsUrl: "https://waterdata.usgs.gov/monitoring-location/02169500/"
              }
            }
          ]
        })
    });

    await loadAndRenderMapRivers(true);

    assert.equal(state.layerGroups.river.layers.length, 1);
    assert.equal(state.mapRiversState.zoomRequired, false);
    assert.equal(getMapLayerErrors().length, 0);
    assert.equal(getMapLayerStatuses().length, 0);
    assert.equal(document.getElementById("rivers-map-status").textContent, "1 gauge in view");
    const popup = state.layerGroups.river.layers[0].popupHtml;
    assert.match(popup, /CONGAREE RIVER &lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(popup, /<img/);
    assert.match(popup, /12\.45 ft/);
    assert.match(popup, /https:\/\/waterdata\.usgs\.gov\/monitoring-location\/02169500\//);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 4. Thermal hotspots: setThermalHotspotsHours, status update, and error retry
// ---------------------------------------------------------------------------
test("setThermalHotspotsHours refetches with updated hours, updates #thermal-map-status, and surfaces/recovers HTTP 502 errors", async () => {
  resetTestEnv();
  state.mapInstance.addLayer(state.layerGroups.thermalHotspots);

  const requestedUrls = [];
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      requestedUrls.push(String(url));
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            provider: "thermal_hotspots",
            hours: 48,
            count: 2,
            features: [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [-81.2, 28.8] },
                properties: { frp: 45.2, confidence: "high", satellite: "NOAA-20", daynight: "Day", hoursOld: 3.5 }
              },
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [-81.1, 28.9] },
                properties: { frp: 8.1, confidence: "nominal", satellite: "S-NPP", daynight: "Night", hoursOld: 12.0 }
              }
            ]
          })
      };
    };

    await setThermalHotspotsHours("48");

    assert.equal(state.thermalHotspotsHours, 48);
    assert.equal(savedSettingsCount, 1);
    assert.equal(requestedUrls.length, 1);
    assert.match(requestedUrls[0], /\/api\/map\/thermal-hotspots\?bbox=.*&hours=48$/);
    assert.equal(state.layerGroups.thermalHotspots.layers.length, 2);
    assert.equal(document.getElementById("thermal-map-status").textContent, "2 hotspots in view (48h)");
    assert.match(state.layerGroups.thermalHotspots.layers[0].popupHtml, /45\.2 MW/);
    assert.match(state.layerGroups.thermalHotspots.layers[0].popupHtml, /HIGH/);
    assert.equal(getMapLayerErrors().length, 0);

    // Upstream 502 error reports resilience chip with Retry
    globalThis.fetch = async () => ({
      ok: false,
      status: 502,
      statusText: "Bad Gateway",
      headers: { get: () => "application/json" },
      text: async () => JSON.stringify({ error: "VIIRS upstream error" })
    });

    await loadAndRenderMapThermalHotspots(true);
    const errChip = getMapLayerErrors().find((e) => e.key === "thermalHotspots");
    assert.ok(errChip, "Expected thermalHotspots error chip on HTTP 502");
    assert.equal(errChip.severity, "error");
    assert.equal(errChip.statusText, "HTTP 502");
    assert.equal(typeof errChip.onRetry, "function");

    // Disabling layer clears markers and resilience chip
    toggleMapLayer("thermalHotspots", false);
    assert.equal(state.layerGroups.thermalHotspots.layers.length, 0);
    assert.equal(getMapLayerErrors().length, 0);
    assert.equal(
      document.getElementById("thermal-map-status").textContent,
      "Toggle layer on to browse thermal hotspots"
    );
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 5. Request deduplication (stale out-of-order response never overwrites newer)
// ---------------------------------------------------------------------------
test("out-of-order responses are ignored via AbortController and sequence guard", async () => {
  resetTestEnv();
  state.mapInstance.addLayer(state.layerGroups.buoy);

  let resolveFirst;
  let resolveSecond;
  let callIndex = 0;
  let firstSignal = null;
  const origFetch = globalThis.fetch;

  try {
    globalThis.fetch = (_url, opts) => {
      callIndex += 1;
      if (callIndex === 1) {
        firstSignal = opts?.signal || null;
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveSecond = resolve;
      });
    };

    const p1 = loadAndRenderMapBuoys(true);
    const p2 = loadAndRenderMapBuoys(true);

    assert.equal(firstSignal?.aborted, true, "First in-flight request should be aborted when superseded");

    // Second request resolves first with newer station "NEW_BUOY"
    resolveSecond({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          features: [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [-80.0, 28.0] },
              properties: { stationId: "NEW_BUOY", waveHeightFt: 3.0 }
            }
          ]
        })
    });
    await p2;
    assert.equal(state.layerGroups.buoy.layers.length, 1);
    assert.match(state.layerGroups.buoy.layers[0].popupHtml, /NEW_BUOY/);

    // Stale first request resolves late with "STALE_BUOY" -> must be ignored
    resolveFirst({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          features: [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [-80.5, 28.5] },
              properties: { stationId: "STALE_BUOY", waveHeightFt: 9.0 }
            }
          ]
        })
    });
    await p1;

    assert.equal(state.layerGroups.buoy.layers.length, 1);
    assert.match(state.layerGroups.buoy.layers[0].popupHtml, /NEW_BUOY/);
    assert.doesNotMatch(state.layerGroups.buoy.layers[0].popupHtml, /STALE_BUOY/);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 6. Debounced viewport refresh on moveend
// ---------------------------------------------------------------------------
test("scheduleOnDemandMapLayersRefresh debounces rapid moveend calls into a single refresh per active layer", async () => {
  resetTestEnv();
  state.mapInstance.addLayer(state.layerGroups.buoy);

  let fetchCount = 0;
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      fetchCount += 1;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: true, features: [] })
      };
    };

    scheduleOnDemandMapLayersRefresh(25);
    scheduleOnDemandMapLayersRefresh(25);
    scheduleOnDemandMapLayersRefresh(25);

    await new Promise((r) => setTimeout(r, 60));
    assert.equal(fetchCount, 1, "Rapid moveend calls should coalesce into 1 fetch");
  } finally {
    globalThis.fetch = origFetch;
    clearOnDemandLayerState("buoys");
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 7. Every openAlertFiltersForProvider trigger in map.js targets a real provider
// ---------------------------------------------------------------------------
test("every openAlertFiltersForProvider trigger in web/src/map/map.js targets an existing ALERT_TYPE_DEFINITIONS provider", () => {
  const mapSrc = fs.readFileSync(path.join(process.cwd(), "web", "src", "map", "map.js"), "utf8");
  const validProviders = new Set(ALERT_TYPE_DEFINITIONS.map((d) => d.provider));
  const matches = [
    ...mapSrc.matchAll(/data-click-action="openAlertFiltersForProvider"\s+data-action-arg="([^"${}]+)"/g)
  ];

  assert.ok(matches.length > 0, "Expected at least one static openAlertFiltersForProvider trigger in map.js");
  for (const m of matches) {
    const provider = m[1];
    assert.ok(
      validProviders.has(provider),
      `openAlertFiltersForProvider('${provider}') does not match any provider in ALERT_TYPE_DEFINITIONS`
    );
  }

  // Also check icon-rail renderSplitFilterItem(..., "<provider>", ...) calls
  const railMatches = [...mapSrc.matchAll(/renderSplitFilterItem\(\s*"[^"]+"\s*,\s*"([^"]+)"/g)];
  assert.ok(railMatches.length > 0, "Expected renderSplitFilterItem calls in map.js");
  for (const m of railMatches) {
    const provider = m[1];
    assert.ok(
      validProviders.has(provider),
      `renderSplitFilterItem provider '${provider}' does not match any provider in ALERT_TYPE_DEFINITIONS`
    );
  }
});

// ---------------------------------------------------------------------------
// 8. Coastal Tides (CO-OPS · Map Only)
// ---------------------------------------------------------------------------
test("loadAndRenderMapTides fetches /api/map/tides, renders observed MLLW popups with Map-only telemetry badge, and clears on disable", async () => {
  resetTestEnv({ west: -76.0, south: 34.0, east: -70.0, north: 43.0, zoom: 6 });
  state.mapInstance.addLayer(state.layerGroups.tides);

  const requestedUrls = [];
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      requestedUrls.push(String(url));
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            provider: "tides",
            mapOnly: true,
            count: 2,
            totalInViewport: 2,
            truncated: false,
            features: [
              {
                type: "Feature",
                id: "coops:station:8518750",
                geometry: { type: "Point", coordinates: [-74.0142, 40.7006] },
                properties: {
                  stationId: "8518750",
                  stationName: "The Battery, NY",
                  waterLevelFt: 4.8,
                  datum: "MLLW",
                  observedAt: new Date(Date.now() - 120000).toISOString(),
                  coopsUrl: "https://tidesandcurrents.noaa.gov/stationhome.html?id=8518750"
                }
              },
              {
                type: "Feature",
                id: "coops:station:8443970",
                geometry: { type: "Point", coordinates: [-71.0503, 42.3539] },
                properties: {
                  stationId: "8443970",
                  stationName: "Boston, MA",
                  waterLevelFt: 9.2,
                  datum: "MLLW",
                  observedAt: new Date(Date.now() - 180000).toISOString(),
                  coopsUrl: "javascript:alert(1)"
                }
              }
            ]
          })
      };
    };

    await loadAndRenderMapTides(true);

    assert.equal(requestedUrls.length, 1);
    assert.match(requestedUrls[0], /\/api\/map\/tides\?bbox=-76\.0000%2C34\.0000%2C-70\.0000%2C43\.0000/);
    assert.equal(state.layerGroups.tides.layers.length, 2);
    assert.equal(state.mapTidesState.count, 2);
    assert.equal(mockDomById.get("tides-map-status").textContent, "2 stations in view");
    assert.equal(getMapLayerErrors().length, 0);

    const batteryPopup = state.layerGroups.tides.layers[0].popupHtml;
    assert.match(batteryPopup, /8518750 The Battery, NY/);
    assert.match(batteryPopup, /4\.8 ft MLLW/);
    assert.match(batteryPopup, /Map-only telemetry/);
    assert.match(batteryPopup, /https:\/\/tidesandcurrents\.noaa\.gov\/stationhome\.html\?id=8518750/);

    const bostonPopup = state.layerGroups.tides.layers[1].popupHtml;
    assert.match(bostonPopup, /8443970 Boston, MA/);
    assert.match(bostonPopup, /9\.2 ft MLLW/);
    assert.doesNotMatch(bostonPopup, /javascript:/i);

    // Toggling off clears markers and resets status
    toggleMapLayer("tides", false);
    assert.equal(state.layerGroups.tides.layers.length, 0);
    assert.equal(state.mapTidesState.count, 0);
    assert.equal(mockDomById.get("tides-map-status").textContent, "Toggle layer on to browse NOAA CO-OPS stations");
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 9. Consolidated helper: error retry callbacks across all four loaders
// ---------------------------------------------------------------------------
test("error retry callbacks recover buoys, rivers, tides, and thermalHotspots through the shared helper", async () => {
  const cases = [
    {
      key: "buoys",
      groupKey: "buoy",
      stateKey: "mapBuoysState",
      statusElId: null,
      loader: loadAndRenderMapBuoys,
      urlPattern: /\/api\/map\/buoys\?bbox=/,
      successPayload: {
        success: true,
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [-80.2, 28.5] },
            properties: { stationId: "41009", waveHeightFt: 4.1 }
          }
        ]
      }
    },
    {
      key: "rivers",
      groupKey: "river",
      stateKey: "mapRiversState",
      statusElId: "rivers-map-status",
      loader: loadAndRenderMapRivers,
      urlPattern: /\/api\/map\/rivers\?bbox=/,
      successPayload: {
        success: true,
        zoomRequired: false,
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [-81.0, 33.9] },
            properties: { siteCode: "02169500", siteName: "Congaree River", gaugeHeightFt: 8.2 }
          }
        ]
      }
    },
    {
      key: "tides",
      groupKey: "tides",
      stateKey: "mapTidesState",
      statusElId: "tides-map-status",
      loader: loadAndRenderMapTides,
      urlPattern: /\/api\/map\/tides\?bbox=/,
      successPayload: {
        success: true,
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [-74.0, 40.7] },
            properties: { stationId: "8518750", stationName: "The Battery, NY", waterLevelFt: 3.4, datum: "MLLW" }
          }
        ]
      }
    },
    {
      key: "thermalHotspots",
      groupKey: "thermalHotspots",
      stateKey: "mapThermalState",
      statusElId: "thermal-map-status",
      loader: loadAndRenderMapThermalHotspots,
      urlPattern: /\/api\/map\/thermal-hotspots\?bbox=.*&hours=24$/,
      successPayload: {
        success: true,
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [-81.2, 28.8] },
            properties: { frp: 22.5, confidence: "nominal", satellite: "VIIRS", daynight: "Day" }
          }
        ]
      }
    }
  ];

  const origFetch = globalThis.fetch;
  try {
    for (const c of cases) {
      resetTestEnv();
      state.mapInstance.addLayer(state.layerGroups[c.groupKey]);

      let attempts = 0;
      const requestedUrls = [];
      globalThis.fetch = async (url) => {
        attempts += 1;
        requestedUrls.push(String(url));
        if (attempts === 1) {
          return {
            ok: false,
            status: 503,
            statusText: "Service Unavailable",
            headers: { get: () => "application/json" },
            text: async () => JSON.stringify({ error: "Upstream unavailable" })
          };
        }
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify(c.successPayload)
        };
      };

      await c.loader(true);
      const errChip = getMapLayerErrors().find((e) => e.key === c.key);
      assert.ok(errChip, `Expected error chip for ${c.key}`);
      assert.equal(errChip.severity, "error");
      assert.equal(errChip.statusText, "HTTP 503");
      assert.equal(typeof errChip.onRetry, "function");
      assert.equal(state[c.stateKey].loading, false);
      if (c.statusElId) {
        assert.equal(document.getElementById(c.statusElId).textContent, "Unavailable (HTTP 503)");
      }

      // Trigger retry callback and verify recovery
      await errChip.onRetry();
      assert.equal(attempts, 2, `Expected ${c.key} retry callback to re-fetch`);
      assert.match(requestedUrls[1], c.urlPattern);
      assert.equal(state.layerGroups[c.groupKey].layers.length, 1);
      assert.equal(state[c.stateKey].count, 1);
      assert.equal(state[c.stateKey].loading, false);
      assert.equal(
        getMapLayerErrors().find((e) => e.key === c.key),
        undefined
      );
    }
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 10. Consolidated helper: stale-response guards on error/deactivation & rivers zoom-out clear
// ---------------------------------------------------------------------------
test("stale errors and responses after superseding or deactivation are ignored, and rivers zoomRequired clears old markers", async () => {
  resetTestEnv();
  state.mapInstance.addLayer(state.layerGroups.river);
  state.mapInstance.addLayer(state.layerGroups.tides);

  const origFetch = globalThis.fetch;
  try {
    // 1. Rivers: render a gauge, then zoom out (zoomRequired: true) -> stale gauge marker must be cleared
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          zoomRequired: false,
          features: [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [-81.04, 33.99] },
              properties: { siteCode: "02169500", siteName: "Congaree", gaugeHeightFt: 10.0 }
            }
          ]
        })
    });
    await loadAndRenderMapRivers(true);
    assert.equal(state.layerGroups.river.layers.length, 1);

    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true, zoomRequired: true, minZoom: 8, features: [] })
    });
    await loadAndRenderMapRivers(true);
    assert.equal(state.layerGroups.river.layers.length, 0, "Old river markers must be cleared on zoomRequired");
    assert.equal(state.mapRiversState.zoomRequired, true);

    // 2. Stale rejection after superseding request must not overwrite newer success state or report error
    let rejectFirst;
    let resolveSecond;
    let callIndex = 0;
    globalThis.fetch = () => {
      callIndex += 1;
      if (callIndex === 1) {
        return new Promise((_resolve, reject) => {
          rejectFirst = reject;
        });
      }
      return new Promise((resolve) => {
        resolveSecond = resolve;
      });
    };

    const p1 = loadAndRenderMapTides(true);
    const p2 = loadAndRenderMapTides(true);

    resolveSecond({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          features: [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [-74.01, 40.7] },
              properties: { stationId: "8518750", stationName: "The Battery, NY", waterLevelFt: 4.2, datum: "MLLW" }
            }
          ]
        })
    });
    await p2;
    assert.equal(state.layerGroups.tides.layers.length, 1);
    assert.equal(document.getElementById("tides-map-status").textContent, "1 station in view");
    assert.equal(
      getMapLayerErrors().find((e) => e.key === "tides"),
      undefined
    );

    // First request rejects late -> must be ignored
    rejectFirst(new Error("Network timeout"));
    await p1;
    assert.equal(state.layerGroups.tides.layers.length, 1);
    assert.equal(document.getElementById("tides-map-status").textContent, "1 station in view");
    assert.equal(
      getMapLayerErrors().find((e) => e.key === "tides"),
      undefined
    );

    // 3. Response resolving after layer is deactivated must be ignored
    let resolveInactive;
    globalThis.fetch = () =>
      new Promise((resolve) => {
        resolveInactive = resolve;
      });
    const pInactive = loadAndRenderMapTides(true);
    toggleMapLayer("tides", false);
    resolveInactive({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          features: [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [-71.05, 42.35] },
              properties: { stationId: "8443970", stationName: "Boston, MA", waterLevelFt: 9.1, datum: "MLLW" }
            }
          ]
        })
    });
    const result = await pInactive;
    assert.equal(result, null);
    assert.equal(state.layerGroups.tides.layers.length, 0);
    assert.equal(state.mapTidesState.count, 0);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 11. Neutral loading/empty-viewport handling & telemetryMarkerPane assignment
// ---------------------------------------------------------------------------
test("empty inland viewports emit neutral loading chips, clear silently with zero Map Issue errors, and preserve flyout text", async () => {
  const cases = [
    { key: "buoys", groupKey: "buoy", loader: loadAndRenderMapBuoys, statusElId: null, expectedEmptyText: null },
    {
      key: "rivers",
      groupKey: "river",
      loader: loadAndRenderMapRivers,
      statusElId: "rivers-map-status",
      expectedEmptyText: "No river gauges in view"
    },
    {
      key: "tides",
      groupKey: "tides",
      loader: loadAndRenderMapTides,
      statusElId: "tides-map-status",
      expectedEmptyText: "No CO-OPS stations in view"
    },
    {
      key: "thermalHotspots",
      groupKey: "thermalHotspots",
      loader: loadAndRenderMapThermalHotspots,
      statusElId: "thermal-map-status",
      expectedEmptyText: "0 hotspots in view (24h)"
    }
  ];

  const origFetch = globalThis.fetch;
  try {
    for (const c of cases) {
      resetTestEnv();
      state.mapInstance.addLayer(state.layerGroups[c.groupKey]);

      let resolveFetch;
      globalThis.fetch = () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        });

      const pending = c.loader(true);
      assert.equal(getMapLayerErrors().length, 0, `${c.key} loading must not add entries to getMapLayerErrors()`);
      const loadingChip = getMapLayerStatuses().find((s) => s.key === c.key);
      assert.ok(loadingChip, `${c.key} loading must emit a neutral status chip`);
      assert.equal(loadingChip.kind, "loading");
      assert.equal(loadingChip.statusText, "Loading...");

      resolveFetch({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: true, features: [] })
      });
      await pending;

      assert.equal(getMapLayerErrors().length, 0, `${c.key} empty viewport must produce zero error entries`);
      assert.equal(getMapLayerStatuses().length, 0, `${c.key} empty viewport must clear neutral loading chip`);
      if (c.statusElId) {
        assert.equal(document.getElementById(c.statusElId).textContent, c.expectedEmptyText);
      }
    }
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

test("all four on-demand telemetry marker builders assign markers to telemetryMarkerPane", async () => {
  resetTestEnv();
  state.mapInstance.addLayer(state.layerGroups.buoy);
  state.mapInstance.addLayer(state.layerGroups.river);
  state.mapInstance.addLayer(state.layerGroups.tides);
  state.mapInstance.addLayer(state.layerGroups.thermalHotspots);

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const u = String(url);
      let feature;
      if (u.includes("/api/map/buoys")) {
        feature = {
          type: "Feature",
          geometry: { type: "Point", coordinates: [-80.2, 28.5] },
          properties: { stationId: "41009", waveHeightFt: 5.0 }
        };
      } else if (u.includes("/api/map/rivers")) {
        feature = {
          type: "Feature",
          geometry: { type: "Point", coordinates: [-81.0, 33.9] },
          properties: { siteCode: "02169500", siteName: "Congaree", gaugeHeightFt: 11.2 }
        };
      } else if (u.includes("/api/map/tides")) {
        feature = {
          type: "Feature",
          geometry: { type: "Point", coordinates: [-74.0, 40.7] },
          properties: { stationId: "8518750", stationName: "The Battery, NY", waterLevelFt: 4.1, datum: "MLLW" }
        };
      } else {
        feature = {
          type: "Feature",
          geometry: { type: "Point", coordinates: [-81.2, 28.8] },
          properties: { frp: 38.0, confidence: "high", satellite: "VIIRS", daynight: "Day" }
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: true, features: [feature] })
      };
    };

    await loadAndRenderMapBuoys(true);
    await loadAndRenderMapRivers(true);
    await loadAndRenderMapTides(true);
    await loadAndRenderMapThermalHotspots(true);

    for (const groupKey of ["buoy", "river", "tides", "thermalHotspots"]) {
      assert.equal(state.layerGroups[groupKey].layers.length, 1, `Expected 1 marker for ${groupKey}`);
      assert.equal(
        state.layerGroups[groupKey].layers[0].opts?.pane,
        "telemetryMarkerPane",
        `${groupKey} marker must render in telemetryMarkerPane`
      );
    }
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});
