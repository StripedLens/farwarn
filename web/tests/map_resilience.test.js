// web/tests/map_resilience.test.js
// Unit tests for Map Resilience Status Bar, debounced tile error tracker,
// honest radar fallback controls, live flights inline errors, overlay API errors,
// and Leaflet CDN unavailable fallback banner.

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
    if (force === undefined) {
      if (this._set.has(c)) {
        this._set.delete(c);
        return false;
      }
      this._set.add(c);
      return true;
    }
    if (force) this._set.add(c);
    else this._set.delete(c);
    return Boolean(force);
  }
  toString() {
    return Array.from(this._set).join(" ");
  }
}

class MockElement {
  constructor(tagName = "div", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.className = "";
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.style = {};
    this.classList = new MockClassList();
    this.listeners = new Map();
    this.disabled = false;
    this.value = "";
    this.max = "";
    this.title = "";
    this._innerHTML = "";
    this._textContent = "";
    this.isConnected = true;
  }

  get textContent() {
    if (this._textContent) return this._textContent;
    if (this.children.length > 0) return this.children.map((c) => c.textContent).join(" ");
    return this._innerHTML
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  set textContent(v) {
    this._textContent = String(v);
  }

  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(html) {
    this._innerHTML = String(html);
    this.children = [];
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

  remove() {
    this.isConnected = false;
    if (this.id && mockDomById.get(this.id) === this) mockDomById.delete(this.id);
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }

  click() {
    const fns = this.listeners.get("click") || [];
    for (const fn of fns) {
      fn({ preventDefault() {}, stopPropagation() {} });
    }
  }

  querySelector(selector) {
    const match = (el) => {
      if (selector.startsWith(".")) {
        const cls = selector.slice(1);
        return (
          String(el.className || "")
            .split(/\s+/)
            .includes(cls) || el.classList.contains(cls)
        );
      }
      if (selector.startsWith("#")) return el.id === selector.slice(1);
      return el.tagName.toLowerCase() === selector.toLowerCase();
    };
    const walk = (node) => {
      for (const ch of node.children) {
        if (match(ch)) return ch;
        const found = walk(ch);
        if (found) return found;
      }
      return null;
    };
    return walk(this);
  }

  querySelectorAll(selector) {
    const out = [];
    const match = (el) => {
      if (selector.startsWith(".")) {
        const cls = selector.slice(1);
        return (
          String(el.className || "")
            .split(/\s+/)
            .includes(cls) || el.classList.contains(cls)
        );
      }
      if (selector.startsWith("#")) return el.id === selector.slice(1);
      return el.tagName.toLowerCase() === selector.toLowerCase();
    };
    const walk = (node) => {
      for (const ch of node.children) {
        if (match(ch)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
}

const mockDomById = new Map();

function registerElement(tag, id) {
  const el = new MockElement(tag, id);
  mockDomById.set(id, el);
  return el;
}

const mockDocumentListeners = new Map();

globalThis.document = {
  hidden: false,
  head: new MockElement("head"),
  body: new MockElement("body"),
  getElementById(id) {
    return mockDomById.get(id) || null;
  },
  createElement(tag) {
    return new MockElement(tag);
  },
  createElementNS(_ns, tag) {
    return new MockElement(tag);
  },
  querySelector() {
    return null;
  },
  querySelectorAll() {
    return [];
  },
  addEventListener(type, fn) {
    if (!mockDocumentListeners.has(type)) mockDocumentListeners.set(type, new Set());
    mockDocumentListeners.get(type).add(fn);
  },
  removeEventListener(type, fn) {
    if (mockDocumentListeners.has(type)) mockDocumentListeners.get(type).delete(fn);
  },
  dispatchEvent(evt) {
    const type = typeof evt === "string" ? evt : evt?.type;
    for (const fn of mockDocumentListeners.get(type) || []) {
      fn(evt);
    }
  }
};

globalThis.window = {
  innerWidth: 1280,
  location: { origin: "http://127.0.0.1:8787" },
  saveUserMapSettings() {}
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

function createMockTileLayer(url, opts = {}) {
  const handlers = new Map();
  return {
    url,
    options: opts,
    _opacity: opts.opacity ?? 1,
    _addedTo: null,
    _setUrlCalls: 0,
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, new Set());
      handlers.get(evt).add(fn);
    },
    off(evt, fn) {
      if (!evt) {
        handlers.clear();
        return;
      }
      if (handlers.has(evt)) handlers.get(evt).delete(fn);
    },
    listenerCount(evt) {
      if (evt) return (handlers.get(evt) || new Set()).size;
      let total = 0;
      for (const set of handlers.values()) total += set.size;
      return total;
    },
    fire(evt, payload) {
      for (const fn of handlers.get(evt) || []) fn(payload);
    },
    setUrl(nextUrl) {
      this._setUrlCalls += 1;
      this.url = nextUrl;
    },
    setOpacity(op) {
      this._opacity = op;
    },
    redraw() {
      this._redrawn = (this._redrawn || 0) + 1;
    },
    addTo(m) {
      this._addedTo = m;
      if (m && typeof m.addLayer === "function") m.addLayer(this);
      return this;
    }
  };
}

function createMockLayerGroup() {
  const layers = new Set();
  const group = {
    layers,
    addLayer(l) {
      layers.add(l);
    },
    removeLayer(l) {
      layers.delete(l);
    },
    clearLayers() {
      layers.clear();
    },
    hasLayer(l) {
      return layers.has(l);
    },
    addTo(m) {
      if (m && typeof m.addLayer === "function") m.addLayer(group);
      return group;
    }
  };
  return group;
}

function createMockLeafletMap() {
  const layers = new Set();
  const panes = new Map();
  const handlers = new Map();
  let center = { lat: 39.8283, lng: -98.5795 };
  return {
    _layers: layers,
    addLayer(l) {
      layers.add(l);
      return this;
    },
    removeLayer(l) {
      layers.delete(l);
      return this;
    },
    hasLayer(l) {
      return layers.has(l);
    },
    getPane(name) {
      return panes.get(name) || null;
    },
    createPane(name) {
      const p = { style: {} };
      panes.set(name, p);
      return p;
    },
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, new Set());
      handlers.get(evt).add(fn);
      return this;
    },
    off(evt, fn) {
      if (!evt) {
        handlers.clear();
        return this;
      }
      if (handlers.has(evt)) {
        if (fn) handlers.get(evt).delete(fn);
        else handlers.get(evt).clear();
      }
      return this;
    },
    fire(evt, payload) {
      for (const fn of [...(handlers.get(evt) || [])]) fn(payload);
      return this;
    },
    listenerCount(evt) {
      if (evt) return (handlers.get(evt) || new Set()).size;
      let total = 0;
      for (const set of handlers.values()) total += set.size;
      return total;
    },
    getZoom() {
      return 8;
    },
    getCenter() {
      return center;
    },
    setCenter(nextCenter) {
      center = nextCenter;
      return this;
    },
    setView(nextCenter, zoom, opts) {
      this._setViewCalls.push({ center: nextCenter, zoom, opts });
      return this;
    },
    fitBounds(bounds, opts) {
      this._fitBoundsCalls.push({ bounds, opts });
      return this;
    },
    _setViewCalls: [],
    _fitBoundsCalls: [],
    invalidateSize() {}
  };
}

let lastInitMapOptions = null;
const registeredControls = [];

function installMockLeaflet() {
  lastInitMapOptions = null;
  registeredControls.length = 0;
  globalThis.L = {
    map(_id, opts) {
      lastInitMapOptions = opts;
      return createMockLeafletMap();
    },
    control: {
      zoom() {
        return { addTo() {} };
      }
    },
    Control: {
      extend(def) {
        return function MockControl() {
          this.addTo = (m) => {
            const el = typeof def.onAdd === "function" ? def.onAdd(m) : null;
            registeredControls.push({ options: def.options, el });
            return this;
          };
        };
      }
    },
    DomUtil: {
      create(tag, className = "", parent = null) {
        const el = new MockElement(tag);
        el.className = className;
        if (parent && typeof parent.appendChild === "function") parent.appendChild(el);
        return el;
      }
    },
    DomEvent: {
      disableClickPropagation() {},
      disableScrollPropagation() {},
      preventDefault() {},
      on() {}
    },
    tileLayer(url, opts) {
      return createMockTileLayer(url, opts);
    },
    layerGroup() {
      return createMockLayerGroup();
    }
  };
}

const { state } = await import("../src/core/state.js");
const {
  createTileErrorTracker,
  reportMapLayerError,
  clearMapLayerError,
  clearAllMapLayerErrors,
  getMapLayerErrors,
  reportMapLayerStatus,
  clearMapLayerStatus,
  clearAllMapLayerStatuses,
  getMapLayerStatuses,
  renderMapStatusStrip,
  toggleMapResilienceBarCollapse,
  renderMapResilienceBar,
  renderMapEngineUnavailableBanner,
  clearMapEngineUnavailableBanner
} = await import("../src/map/resilience.js");
const {
  IEM_RADAR_REGIONS,
  detectIemRadarRegion,
  formatRadarFallbackNotice,
  initAnimatedRadar,
  initIemFallbackRadar,
  retryAnimatedRadar,
  showRadarFrame,
  setRadarOpacity,
  toggleRadarAnimation,
  toggleRadarLayer,
  onRadarTimeSlider,
  advanceRadarPlayback,
  stopRadarTimers
} = await import("../src/radar/radar.js");
const {
  applyAccountMapSettings,
  initMap,
  isLayerActive,
  toggleMapLayer,
  selectBasemap,
  getMapSettingsStorageKey,
  DEFAULT_US_VIEW,
  US_REGION_PRESETS,
  frameMapRegion,
  toggleRegionFrameControlMenu
} = await import("../src/map/map.js");
const { getActiveControllerCount } = await import("../src/core/polling.js");
const { loadPastTornadoes, focusAlert } = await import("../src/map/polygons.js");
const { loadFacilitiesOnMap } = await import("../src/map/facilities.js");
const { fetchLiveFlights, updateFlightPanelUI } = await import("../src/radar/flights.js");

function resetTestEnv() {
  mockDomById.clear();
  registerElement("div", "map-container");
  const bar = registerElement("div", "map-resilience-bar");
  bar.style.display = "none";
  mockDomById.get("map-container").appendChild(bar);

  clearAllMapLayerErrors();
  clearAllMapLayerStatuses();
  clearMapEngineUnavailableBanner();

  stopRadarTimers();
  if (state.radarRefreshInterval) {
    clearInterval(state.radarRefreshInterval);
    state.radarRefreshInterval = null;
  }
  if (state.radarCountdownTimer) {
    clearInterval(state.radarCountdownTimer);
    state.radarCountdownTimer = null;
  }
  if (state.radarAnimationTimer) {
    clearInterval(state.radarAnimationTimer);
    state.radarAnimationTimer = null;
  }
  globalThis.document.hidden = false;
  globalThis.localStorage._map.clear();
  delete globalThis.window.initAnimatedRadar;
  state.radarMode = "animated";
  state.radarFallbackRegion = null;
  state.radarFrames = [];
  state.radarFrameIndex = 0;
  state.radarIsPlaying = false;
  state.radarNextRetryAt = null;
  state.radarLayer = null;
  state.radarEnabled = true;
  state.radarOpacity = 0.55;
  state.baseMaps = {};
  state.activeBaseMapLayer = null;
  state.mapInstance = null;
  state.pastTornadoesData = null;
  state.currentFacilities = [];
  state.facilitiesLoaded = false;
  state.flights.error = null;
  state.flights.data = [];
  state.flights.rawCount = 0;
  state.flights.loading = false;
  state.layerGroups.radar = createMockLayerGroup();
  state.layerGroups.pastTornadoes = createMockLayerGroup();
  state.layerGroups.flights = createMockLayerGroup();
}

// ---------------------------------------------------------------------------
// 1. Debounced Tile Error Tracker
// ---------------------------------------------------------------------------
test("createTileErrorTracker: ignores 1-2 isolated errors, fires at >=3 within 4s, and recovers only on clean load", () => {
  let nowMs = 10000;
  const degradedCounts = [];
  let recoveredCount = 0;

  const tracker = createTileErrorTracker({
    threshold: 3,
    windowMs: 4000,
    now: () => nowMs,
    onDegraded: (n) => degradedCounts.push(n),
    onRecovered: () => {
      recoveredCount += 1;
    }
  });

  const layer = createMockTileLayer("https://tiles.example/{z}/{x}/{y}.png");
  tracker.attach(layer);

  // 1-2 errors should NOT trigger false alarm
  layer.fire("loading");
  layer.fire("tileerror");
  nowMs += 500;
  layer.fire("tileerror");
  assert.equal(degradedCounts.length, 0);
  assert.equal(tracker.isDegraded(), false);

  // 3rd error within 4s triggers degraded
  nowMs += 500;
  layer.fire("tileerror");
  assert.deepEqual(degradedCounts, [3]);
  assert.equal(tracker.isDegraded(), true);

  // Leaflet fires `load` even when all tiles errored — must NOT recover
  layer.fire("load");
  assert.equal(recoveredCount, 0);
  assert.equal(tracker.isDegraded(), true);

  // Clean load cycle with successful tiles recovers
  nowMs += 1000;
  layer.fire("loading");
  layer.fire("tileload");
  layer.fire("tileload");
  layer.fire("load");
  assert.equal(recoveredCount, 1);
  assert.equal(tracker.isDegraded(), false);
});

// ---------------------------------------------------------------------------
// 2. Map Resilience Status Bar visibility & collapse
// ---------------------------------------------------------------------------
test("Map Resilience Status Bar stays hidden when healthy, renders chips on errors, and collapses cleanly", () => {
  resetTestEnv();
  const bar = document.getElementById("map-resilience-bar");

  renderMapResilienceBar();
  assert.equal(bar.style.display, "none");
  assert.equal(getMapLayerErrors().length, 0);

  let retried = false;
  let switched = false;
  reportMapLayerError("basemap", {
    label: "Basemap Tiles",
    statusText: "4 failed",
    severity: "warning",
    onRetry: () => {
      retried = true;
    },
    secondaryAction: {
      label: "Switch Basemap",
      onClick: () => {
        switched = true;
      }
    }
  });

  assert.equal(bar.style.display, "flex");
  const chips = bar.querySelectorAll(".map-resilience-chip");
  assert.equal(chips.length, 1);
  assert.match(chips[0].textContent, /Basemap Tiles: 4 failed/);

  const buttons = chips[0].querySelectorAll(".map-resilience-btn");
  assert.equal(buttons.length, 2);
  buttons[0].click();
  buttons[1].click();
  assert.equal(retried, true);
  assert.equal(switched, true);

  // Collapse & expand
  toggleMapResilienceBarCollapse();
  assert.equal(bar.classList.contains("collapsed"), true);
  assert.match(bar.textContent, /1 Map Issue/);

  // Clearing all errors hides bar again
  clearMapLayerError("basemap");
  assert.equal(bar.style.display, "none");
});

// ---------------------------------------------------------------------------
// 3. Honest Radar Fallback on empty frames & HTTP error + Retry Animated recovery
// ---------------------------------------------------------------------------
test("initAnimatedRadar falls back to static IEM on empty frames, disables playback controls, schedules refresh, and recovers on retryAnimatedRadar", async () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = {
    hasLayer: () => true,
    addLayer() {},
    removeLayer() {}
  };

  const badge = registerElement("span", "radar-mode-badge");
  const notice = registerElement("p", "radar-fallback-notice");
  const controlsWrap = registerElement("div", "radar-playback-controls");
  const playBtn = registerElement("button", "radar-play-btn");
  const slider = registerElement("input", "radar-time-slider");
  const tsEl = registerElement("span", "radar-timestamp");
  const retryBtn = registerElement("button", "radar-retry-btn");

  const origFetch = globalThis.fetch;
  try {
    // Empty radar.past array should trigger IEM fallback instead of returning early
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ host: "https://tilecache.rainviewer.com", radar: { past: [] } })
    });

    const okEmpty = await initAnimatedRadar();
    assert.equal(okEmpty, false);
    assert.equal(state.radarMode, "static_fallback");
    assert.ok(state.radarRefreshInterval, "radarRefreshInterval must be scheduled in fallback mode");
    assert.ok(state.radarNextRetryAt > Date.now(), "radarNextRetryAt should be set for countdown");
    assert.equal(badge.textContent, "Static Fallback (IEM)");
    assert.equal(playBtn.disabled, true);
    assert.equal(slider.disabled, true);
    assert.equal(controlsWrap.classList.contains("radar-playback-disabled"), true);
    assert.equal(tsEl.textContent, "PAUSED (STATIC)");
    assert.equal(retryBtn.style.display, "block");
    assert.match(notice.textContent, /Animated RainViewer unavailable/);

    // Clicking play or scrubbing in static fallback stays safely disabled
    toggleRadarAnimation();
    assert.equal(state.radarIsPlaying, false);
    onRadarTimeSlider("3");
    assert.equal(state.radarFrameIndex, 0);

    // Restore RainViewer and click Retry Animated
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        host: "https://tilecache.rainviewer.com",
        radar: {
          past: [
            { time: 1700000000, path: "/v2/radar/1700000000" },
            { time: 1700000600, path: "/v2/radar/1700000600" }
          ]
        }
      })
    });

    const recovered = await retryAnimatedRadar();
    assert.equal(recovered, true);
    assert.equal(state.radarMode, "animated");
    assert.equal(state.radarFrames.length, 2);
    assert.equal(playBtn.disabled, false);
    assert.equal(slider.disabled, false);
    assert.equal(slider.max, "1");
    assert.equal(badge.style.display, "none");
    assert.equal(retryBtn.style.display, "none");
    assert.match(tsEl.textContent, /^Live:/);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 4. Live Flights HTTP 500 -> state.flights.error + renderInlineError + chip
// ---------------------------------------------------------------------------
test("fetchLiveFlights records HTTP 500 in state.flights.error, renders inline error in #flight-radar-panel, and clears on recovery", async () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = {
    getCenter: () => ({ lat: 33.8, lng: -81.1 }),
    getZoom: () => 9,
    hasLayer: (g) => g === state.layerGroups.flights
  };

  const panel = registerElement("div", "flight-radar-panel");
  const tableContainer = new MockElement("div");
  tableContainer.className = "flight-table-container";
  const body = new MockElement("div");
  body.className = "flight-panel-body";
  body.appendChild(tableContainer);
  panel.appendChild(body);

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      headers: { get: () => "application/json" },
      text: async () => JSON.stringify({ error: "ADS-B upstream unavailable" })
    });

    await fetchLiveFlights();

    assert.ok(state.flights.error, "state.flights.error must be set on HTTP 500");
    assert.equal(state.flights.error.status, 500);
    assert.ok(getMapLayerErrors().some((e) => e.key === "flights"));

    const errBanner = tableContainer.querySelector(".api-inline-error");
    assert.ok(errBanner, "renderInlineError banner should be rendered inside .flight-table-container");
    assert.match(errBanner.innerHTML, /Live Flights Unavailable/);
    assert.match(errBanner.innerHTML, /ADS-B upstream unavailable/);
    assert.doesNotMatch(tableContainer.innerHTML, /No aircraft match active criteria/);

    // Recovery clears state.flights.error and resilience chip
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ aircraft: [] })
    });

    await fetchLiveFlights();
    assert.equal(state.flights.error, null);
    assert.equal(
      getMapLayerErrors().some((e) => e.key === "flights"),
      false
    );
    updateFlightPanelUI();
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 5. Past Tornadoes & Facilities HTTP 500 -> resilience chips with Retry
// ---------------------------------------------------------------------------
test("loadPastTornadoes and loadFacilitiesOnMap surface HTTP 500 as Map Resilience chips and clear on retry", async () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = {
    getPane: () => ({ style: {} }),
    createPane: () => ({ style: {} }),
    fitBounds() {},
    hasLayer: () => false
  };

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: false,
      status: 500,
      statusText: "Internal Server Error"
    });

    await loadPastTornadoes(true);
    await loadFacilitiesOnMap(false);

    const errors = getMapLayerErrors();
    const torErr = errors.find((e) => e.key === "pastTornadoes");
    const facErr = errors.find((e) => e.key === "facilities");
    assert.ok(torErr, "pastTornadoes chip should be reported");
    assert.equal(torErr.statusText, "HTTP 500");
    assert.equal(typeof torErr.onRetry, "function");

    assert.ok(facErr, "facilities chip should be reported");
    assert.equal(facErr.statusText, "HTTP 500");
    assert.equal(typeof facErr.onRetry, "function");

    // Retry both with 200 responses
    globalThis.fetch = async (url) => ({
      ok: true,
      status: 200,
      json: async () => (String(url).includes("/api/tornadoes/past") ? { features: [] } : [])
    });

    await torErr.onRetry();
    await facErr.onRetry();
    assert.equal(getMapLayerErrors().length, 0);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 6. Leaflet CDN failure -> Map Engine Unavailable banner
// ---------------------------------------------------------------------------
test("initMap renders Map Engine Unavailable banner inside #map-container when L is undefined", () => {
  resetTestEnv();
  const prevL = globalThis.L;
  delete globalThis.L;
  try {
    initMap();
    const banner = document.getElementById("map-engine-unavailable-banner");
    assert.ok(banner, "#map-engine-unavailable-banner should be rendered when L is undefined");
    assert.match(banner.innerHTML, /Map Engine Unavailable/);
    assert.match(banner.innerHTML, /Reload Map/);
  } finally {
    if (prevL !== undefined) globalThis.L = prevL;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 7. Buffered radar frame layers without setUrl, opacity isolation, and pruning
// ---------------------------------------------------------------------------
test("showRadarFrame caches per-frame layers without setUrl, swaps opacity, updates active opacity only, and prunes stale frames on refresh", async () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = createMockLeafletMap();
  state.radarOpacity = 0.6;

  const origFetch = globalThis.fetch;
  try {
    let frames = [
      { time: 1700000000, path: "/v2/radar/frame-a" },
      { time: 1700000600, path: "/v2/radar/frame-b" }
    ];
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ host: "https://tilecache.rainviewer.com", radar: { past: frames } })
    });

    await initAnimatedRadar();
    const layerB = state.radarLayer;
    assert.ok(layerB, "initial active frame layer should be created");
    assert.equal(layerB._opacity, 0.6);
    assert.equal(layerB._setUrlCalls, 0);
    assert.equal(state.layerGroups.radar.layers.size, 1);

    // Step to frame A: new layer created at opacity 0 then activated; layerB muted to 0
    showRadarFrame(0);
    const layerA = state.radarLayer;
    assert.notEqual(layerA, layerB, "each frame.path should have its own buffered L.tileLayer");
    assert.equal(layerA._opacity, 0.6);
    assert.equal(layerB._opacity, 0);
    assert.equal(layerA._setUrlCalls, 0);
    assert.equal(layerB._setUrlCalls, 0);
    assert.equal(state.layerGroups.radar.layers.size, 2);

    // Step back to frame B: reuses cached layerB with zero setUrl calls
    showRadarFrame(1);
    assert.equal(state.radarLayer, layerB);
    assert.equal(layerB._opacity, 0.6);
    assert.equal(layerA._opacity, 0);
    assert.equal(layerB._setUrlCalls, 0);
    assert.equal(state.layerGroups.radar.layers.size, 2);

    // setRadarOpacity adjusts only the active frame, leaving inactive buffered frames at 0
    setRadarOpacity(80);
    assert.equal(layerB._opacity, 0.8);
    assert.equal(layerA._opacity, 0);

    // 5-minute refresh rotates out frame-a and adds frame-c -> frame-a pruned, frame-b retained
    frames = [
      { time: 1700000600, path: "/v2/radar/frame-b" },
      { time: 1700001200, path: "/v2/radar/frame-c" }
    ];
    await initAnimatedRadar();
    const layerC = state.radarLayer;
    assert.notEqual(layerC, layerB);
    assert.equal(state.layerGroups.radar.hasLayer(layerA), false, "stale frame-a must be pruned from radar group");
    assert.equal(state.layerGroups.radar.hasLayer(layerB), true, "retained frame-b must remain cached");
    assert.equal(state.layerGroups.radar.hasLayer(layerC), true, "new frame-c must be added");
    assert.equal(layerB._opacity, 0);
    assert.equal(layerC._opacity, 0.8);

    // Switching to retained frame-b reuses the same instance without setUrl
    showRadarFrame(0);
    assert.equal(state.radarLayer, layerB);
    assert.equal(layerB._setUrlCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 8. Previous-layer listener detachment in attachRadarTileResilience
// ---------------------------------------------------------------------------
test("attachRadarTileResilience detaches tile listeners from the previous layer on frame swap and IEM fallback", async () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = createMockLeafletMap();

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        host: "https://tilecache.rainviewer.com",
        radar: {
          past: [
            { time: 1700000000, path: "/v2/radar/detach-1" },
            { time: 1700000600, path: "/v2/radar/detach-2" }
          ]
        }
      })
    });

    await initAnimatedRadar();
    const layer2 = state.radarLayer;
    // Every frame also keeps one listener that counts requests
    assert.equal(layer2.listenerCount(), 5, "active frame layer should have 4 tile tracker listeners");

    showRadarFrame(0);
    const layer1 = state.radarLayer;
    assert.equal(layer2.listenerCount(), 1, "previous frame layer must have all tile listeners detached");
    assert.equal(layer1.listenerCount(), 5, "new active frame layer should have 4 tile tracker listeners");

    // Transition to IEM fallback must detach listeners and remove all buffered RainViewer layers
    initIemFallbackRadar();
    const iemLayer = state.radarLayer;
    assert.equal(layer1.listenerCount(), 1, "RainViewer layer listeners must be detached on IEM fallback");
    assert.equal(state.layerGroups.radar.hasLayer(layer1), false);
    assert.equal(state.layerGroups.radar.hasLayer(layer2), false);
    assert.equal(state.layerGroups.radar.hasLayer(iemLayer), true);
    assert.equal(iemLayer.listenerCount(), 4);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 8b. Radar holds the current image until the next one has loaded
// ---------------------------------------------------------------------------
test("radar keeps the visible image until the next one loads, skips stuck frames, and honours the newest scrub", async () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = createMockLeafletMap();
  const slider = registerElement("input", "radar-time-slider");
  const stamp = registerElement("span", "radar-timestamp");

  // Layers stay "loading" until finish() is called, like real tiles on a slow connection
  const layers = new Map();
  const makeLayer = globalThis.L.tileLayer;
  globalThis.L.tileLayer = (url, opts) => {
    const layer = makeLayer(url, opts);
    let loading = true;
    const loadHandlers = new Set();
    const { on, off } = layer;
    layer.isLoading = () => loading;
    layer.on = (evt, fn) => void (evt === "load" ? loadHandlers.add(fn) : on.call(layer, evt, fn));
    layer.off = (evt, fn) => void (evt === "load" ? loadHandlers.delete(fn) : off.call(layer, evt, fn));
    layer.finish = () => {
      loading = false;
      for (const fn of [...loadHandlers]) fn();
    };
    layers.set(url.match(/frame-\w/)[0], layer);
    return layer;
  };

  const origFetch = globalThis.fetch;
  const origNow = Date.now;
  let clock = origNow();
  Date.now = () => clock;
  let ids = ["a", "b", "c", "d"];
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      host: "https://tilecache.rainviewer.com",
      radar: { past: ids.map((id) => ({ time: 1700000000 + id.charCodeAt(0) * 600, path: `/v2/radar/frame-${id}` })) }
    })
  });

  try {
    await initAnimatedRadar();
    const d = layers.get("frame-d");
    assert.equal(state.radarLayer, d, "the first image has nothing to wait behind");
    d.finish();
    const liveLabel = stamp.textContent;

    // Fast scrubbing: only the last choice is ever shown
    onRadarTimeSlider("0");
    onRadarTimeSlider("1");
    assert.equal(state.radarLayer, d);
    assert.equal(d._opacity, state.radarOpacity, "old image stays fully visible while the next loads");
    assert.equal(layers.get("frame-b")._opacity, 0);
    assert.equal(stamp.textContent, liveLabel, "the time label belongs to the visible image");
    layers.get("frame-a").finish();
    assert.equal(state.radarLayer, d, "an abandoned scrub position must not appear");
    layers.get("frame-b").finish();
    assert.equal(state.radarLayer, layers.get("frame-b"));
    assert.equal(d._opacity, 0);
    assert.notEqual(stamp.textContent, liveLabel);

    // Playback waits for a loading frame and preloads only one ahead
    state.radarIsPlaying = true;
    advanceRadarPlayback(); // -> c, still loading
    assert.equal(state.radarLayer, layers.get("frame-b"));
    clock += 700;
    advanceRadarPlayback();
    assert.equal(state.radarFrameIndex, 2, "playback must not move on while a frame is loading");
    clock += 8000;
    advanceRadarPlayback(); // c is stuck -> d is already loaded
    assert.equal(state.radarLayer, d);
    assert.equal(slider.value, "3");
    state.radarIsPlaying = false;

    // Refresh: the visible image leaves the feed but stays on the map until its replacement is ready
    ids = ["e", "f"];
    await initAnimatedRadar();
    const f = layers.get("frame-f");
    assert.equal(state.radarLayer, d);
    assert.equal(state.layerGroups.radar.hasLayer(d), true);
    assert.equal(d._opacity, state.radarOpacity);
    f.finish();
    assert.equal(state.radarLayer, f);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(state.layerGroups.radar.hasLayer(d), false, "the replaced image is removed after the crossfade");
  } finally {
    Date.now = origNow;
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 9. Deferred radar startup when saved off & lazy load on toggle-on
// ---------------------------------------------------------------------------
test("initMap skips initAnimatedRadar when saved settings disable radar, and lazily initializes once on toggle-on", async () => {
  resetTestEnv();
  installMockLeaflet();

  // Save map settings with radar disabled (and facilities active so self-heal keeps settings)
  localStorage.setItem(
    getMapSettingsStorageKey(),
    JSON.stringify({
      version: 1,
      activeLayers: { facilities: true, radar: false }
    })
  );

  let fetchCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        host: "https://tilecache.rainviewer.com",
        radar: { past: [{ time: 1700000000, path: "/v2/radar/lazy-1" }] }
      })
    };
  };
  globalThis.window.initAnimatedRadar = initAnimatedRadar;

  try {
    initMap();
    assert.equal(state.radarEnabled, false, "saved settings should disable radar during initMap");
    assert.equal(fetchCalls, 0, "initMap must not fetch RainViewer metadata when radar is saved off");
    assert.equal(state.radarLayer, null);
    assert.equal(state.radarRefreshInterval, null);

    // Lazily enable via toggleMapLayer
    toggleMapLayer("radar", true);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(state.radarEnabled, true);
    assert.equal(fetchCalls, 1, "toggling radar on should lazily fetch RainViewer metadata once");
    assert.ok(state.radarLayer, "radar layer should be loaded after lazy toggle-on");
    const firstIntervalId = state.radarRefreshInterval;
    assert.ok(firstIntervalId, "refresh interval should be started on lazy init");

    // Toggling off and back on when already loaded does not refetch or duplicate intervals
    toggleMapLayer("radar", false);
    toggleMapLayer("radar", true);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(fetchCalls, 1);

    // Also test toggleRadarLayer lazy load when radar starts unloaded
    stopRadarTimers();
    state.radarLayer = null;
    state.mapInstance.removeLayer(state.layerGroups.radar);
    state.radarEnabled = false;
    toggleRadarLayer();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(state.radarEnabled, true);
    assert.equal(fetchCalls, 2, "toggleRadarLayer should lazily call initAnimatedRadar when radarLayer is null");
    assert.ok(state.radarLayer);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 9b. Saved layers belong to the account and are applied after sign-in
// ---------------------------------------------------------------------------
test("saved map layers are applied after sign-in, buoys go off once, and all-off is respected", () => {
  const origUser = state.currentUser;
  const origFetch = globalThis.fetch;
  let buoyLoads = 0;
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  const save = (key, version, activeLayers) =>
    localStorage.setItem(key, JSON.stringify({ version, activeLayers: { radar: false, ...activeLayers } }));
  const stored = () => JSON.parse(localStorage.getItem(getMapSettingsStorageKey()));
  const startPage = () => {
    const saved = [...localStorage._map];
    resetTestEnv();
    for (const [key, value] of saved) localStorage.setItem(key, value);
    installMockLeaflet();
    globalThis.window.loadAndRenderMapBuoys = () => void buoyLoads++;
    state.currentUser = null;
    initMap(); // The map starts before the account is known
  };

  try {
    state.currentUser = null;
    save(getMapSettingsStorageKey(), 1, { facilities: true, buoys: true, rivers: true });
    save("mission_control_map_settings_u1", 1, { facilities: true, buoys: true, earthquakes: false, rivers: true });

    startPage();
    assert.equal(buoyLoads, 0, "on-demand layers must not load before sign-in");
    assert.equal(isLayerActive("rivers"), false);

    // Version 1 -> 2: only buoys change
    state.currentUser = { uid: "u1" };
    applyAccountMapSettings();
    assert.equal(isLayerActive("buoys"), false);
    assert.equal(isLayerActive("earthquakes"), false);
    assert.equal(isLayerActive("rivers"), true);

    // Turning buoys back on is remembered across a reload and sign-in
    toggleMapLayer("buoys", true);
    assert.equal(stored().version, 2);
    startPage();
    toggleMapLayer("facilities", false);
    state.currentUser = { uid: "u1" };
    toggleMapLayer("wpc", false); // Anything toggled before the account's layers are applied must not overwrite them
    assert.equal(stored().activeLayers.buoys, true);
    applyAccountMapSettings();
    assert.equal(isLayerActive("buoys"), true);
    assert.equal(isLayerActive("facilities"), true);

    // A repeated sign-in check leaves the current map alone
    toggleMapLayer("buoys", false);
    buoyLoads = 0;
    applyAccountMapSettings();
    assert.equal(isLayerActive("buoys"), false);

    // Everything off on purpose stays off
    for (const key of Object.keys(stored().activeLayers)) toggleMapLayer(key, false);
    startPage();
    state.currentUser = { uid: "u1" };
    applyAccountMapSettings();
    for (const key of Object.keys(stored().activeLayers)) assert.equal(isLayerActive(key), false, key);
  } finally {
    state.currentUser = origUser;
    globalThis.fetch = origFetch;
    delete globalThis.window.loadAndRenderMapBuoys;
    localStorage._map.clear();
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 10. Basemap tile error trackers in initMap & recovery / basemap switch
// ---------------------------------------------------------------------------
test("initMap attaches tile error trackers to all five basemaps, reports active outages, recovers, and resets on selectBasemap", () => {
  resetTestEnv();
  installMockLeaflet();
  localStorage.setItem(
    getMapSettingsStorageKey(),
    JSON.stringify({ version: 1, activeLayers: { facilities: true, radar: false } })
  );

  try {
    initMap();
    const basemapLayers = Object.values(state.baseMaps);
    assert.equal(basemapLayers.length, 5, "all five basemap layers should be registered");
    for (const layer of basemapLayers) {
      assert.equal(layer.listenerCount(), 4, "every basemap tile layer should have a tile error tracker attached");
    }

    const activeLayer = state.activeBaseMapLayer;
    const inactiveLayer = basemapLayers.find((l) => l !== activeLayer);
    assert.ok(activeLayer && inactiveLayer);

    // Errors on an inactive basemap must NOT report a basemap outage
    inactiveLayer.fire("loading");
    inactiveLayer.fire("tileerror");
    inactiveLayer.fire("tileerror");
    inactiveLayer.fire("tileerror");
    assert.equal(getMapLayerErrors().length, 0, "inactive basemap errors must be ignored");

    // >=3 errors on active basemap reports basemap chip in #map-resilience-bar
    activeLayer.fire("loading");
    activeLayer.fire("tileerror");
    activeLayer.fire("tileerror");
    activeLayer.fire("tileerror");
    const err = getMapLayerErrors().find((e) => e.key === "basemap");
    assert.ok(err, "active basemap outage should report a basemap chip");
    assert.equal(err.label, "Basemap Tiles");
    assert.equal(err.statusText, "3 failed");

    // Retry button resets tracker and redraws active layer
    err.onRetry();
    assert.equal(activeLayer._redrawn, 1);

    // Trigger outage again, then recover via clean load cycle
    activeLayer.fire("loading");
    activeLayer.fire("tileerror");
    activeLayer.fire("tileerror");
    activeLayer.fire("tileerror");
    assert.ok(getMapLayerErrors().some((e) => e.key === "basemap"));

    activeLayer.fire("loading");
    activeLayer.fire("tileload");
    activeLayer.fire("load");
    assert.equal(
      getMapLayerErrors().some((e) => e.key === "basemap"),
      false,
      "clean basemap load cycle must clear the basemap chip"
    );

    // Switching basemap clears outage chip and activates tracker on the new basemap
    activeLayer.fire("loading");
    activeLayer.fire("tileerror");
    activeLayer.fire("tileerror");
    activeLayer.fire("tileerror");
    assert.ok(getMapLayerErrors().some((e) => e.key === "basemap"));

    selectBasemap("🗺️ Street Map (OpenStreetMap)");
    assert.equal(
      getMapLayerErrors().some((e) => e.key === "basemap"),
      false,
      "selectBasemap must clear basemap error chip"
    );
  } finally {
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 11. toggleMapLayer clears stale radar error chip when disabling radar
// ---------------------------------------------------------------------------
test("toggleMapLayer clears stale radar resilience chip when disabling radar", () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = createMockLeafletMap();
  state.mapInstance.addLayer(state.layerGroups.radar);
  state.radarEnabled = true;

  try {
    reportMapLayerError("radar", {
      label: "Radar Tiles",
      statusText: "3 failed",
      severity: "error"
    });
    assert.ok(getMapLayerErrors().some((e) => e.key === "radar"));

    toggleMapLayer("radar", false);
    assert.equal(state.radarEnabled, false);
    assert.equal(
      getMapLayerErrors().some((e) => e.key === "radar"),
      false,
      "disabling radar via toggleMapLayer must clear the radar error chip"
    );
  } finally {
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 12. initIemFallbackRadar stops radarAnimationController & stopRadarTimers clears countdown
// ---------------------------------------------------------------------------
test("initIemFallbackRadar stops radarAnimationController and stopRadarTimers clears radarCountdownTimer", async () => {
  resetTestEnv();
  installMockLeaflet();
  state.mapInstance = createMockLeafletMap();

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        host: "https://tilecache.rainviewer.com",
        radar: {
          past: [
            { time: 1700000000, path: "/v2/radar/anim-1" },
            { time: 1700000600, path: "/v2/radar/anim-2" }
          ]
        }
      })
    });

    await initAnimatedRadar();
    toggleRadarAnimation();
    assert.equal(state.radarIsPlaying, true);
    assert.ok(state.radarAnimationTimer, "animation timer should be running");
    const countWithAnim = getActiveControllerCount();
    assert.ok(countWithAnim >= 2, "refresh and animation controllers should both be active");

    // Falling back to IEM must stop radarAnimationController so visibility resume cannot revive it
    initIemFallbackRadar();
    assert.equal(state.radarIsPlaying, false);
    assert.equal(state.radarAnimationTimer, null);
    assert.equal(
      getActiveControllerCount(),
      countWithAnim - 1,
      "radarAnimationController must be stopped and unregistered on IEM fallback"
    );
    assert.ok(state.radarCountdownTimer, "IEM fallback should start the 1-second countdown timer");

    // Simulating visibilitychange resume must NOT restart animation timer
    document.hidden = true;
    document.dispatchEvent({ type: "visibilitychange" });
    document.hidden = false;
    document.dispatchEvent({ type: "visibilitychange" });
    assert.equal(state.radarAnimationTimer, null);

    // stopRadarTimers must stop refresh controller AND clear radarCountdownTimer
    stopRadarTimers();
    assert.equal(state.radarRefreshInterval, null);
    assert.equal(state.radarCountdownTimer, null, "stopRadarTimers must clear radarCountdownTimer");
    assert.equal(getActiveControllerCount(), 0);
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 13. Basemap zoom configuration (usgsTopo maxNativeZoom & high-zoom coverage)
// ---------------------------------------------------------------------------
test("initMap configures usgsTopo with maxNativeZoom 16 and maxZoom 19, and all basemaps support maxZoom >= 19", () => {
  resetTestEnv();
  installMockLeaflet();
  localStorage.setItem(
    getMapSettingsStorageKey(),
    JSON.stringify({ version: 1, activeLayers: { facilities: true, radar: false } })
  );

  try {
    initMap();
    const usgsTopo = state.baseMaps["🏔️ Topographic Relief (USGS)"];
    assert.ok(usgsTopo, "USGS Topographic Relief basemap should be registered");
    assert.equal(usgsTopo.options.maxNativeZoom, 16, "usgsTopo should cap native tile requests at zoom 16");
    assert.equal(usgsTopo.options.maxZoom, 19, "usgsTopo should upscale tiles up to map maxZoom 19");

    for (const [name, layer] of Object.entries(state.baseMaps)) {
      assert.ok(
        layer.options.maxZoom >= 19,
        `basemap "${name}" must support maxZoom >= 19 to avoid high-zoom dead zones (got ${layer.options.maxZoom})`
      );
    }
  } finally {
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 14. Neutral Map Status Strip separation & telemetryMarkerPane z-index
// ---------------------------------------------------------------------------
test("neutral #map-status-strip renders with aria-live=polite outside #map-resilience-bar collapse counter", () => {
  resetTestEnv();
  const bar = document.getElementById("map-resilience-bar");

  renderMapStatusStrip();
  const strip = document.getElementById("map-status-strip");
  assert.ok(strip, "Expected #map-status-strip to be created");
  assert.equal(strip.getAttribute("aria-live"), "polite");
  assert.equal(strip.style.display, "none");

  reportMapLayerStatus("buoys", {
    label: "Ocean Buoys (NDBC)",
    statusText: "Loading...",
    kind: "loading"
  });
  assert.equal(strip.style.display, "flex");
  assert.equal(bar.style.display, "none", "Neutral status must not show #map-resilience-bar");
  assert.equal(getMapLayerErrors().length, 0);
  assert.equal(getMapLayerStatuses().length, 1);

  // Add a genuine error and collapse #map-resilience-bar -> Map Issue count must exclude neutral status chips
  reportMapLayerError("radar", {
    label: "Doppler Radar",
    statusText: "HTTP 503",
    severity: "error"
  });
  toggleMapResilienceBarCollapse();
  assert.match(bar.textContent, /1 Map Issue/);
  assert.equal(strip.style.display, "flex");

  // Engine unavailable banner hides both #map-resilience-bar and #map-status-strip
  renderMapEngineUnavailableBanner("Offline");
  assert.equal(bar.style.display, "none");
  assert.equal(strip.style.display, "none");
  clearMapEngineUnavailableBanner();
  assert.equal(bar.style.display, "flex");
  assert.equal(strip.style.display, "flex");

  // Clearing neutral status hides strip again without disturbing errors
  clearMapLayerStatus("buoys");
  assert.equal(strip.style.display, "none");
  assert.equal(getMapLayerStatuses().length, 0);
  assert.equal(getMapLayerErrors().length, 1);
});

test("initMap creates telemetryMarkerPane at z-index 580 above tornado/flights panes and below facilityPane (650)", () => {
  resetTestEnv();
  installMockLeaflet();
  localStorage.setItem(
    getMapSettingsStorageKey(),
    JSON.stringify({ version: 1, activeLayers: { facilities: true, radar: false } })
  );

  try {
    initMap();
    const map = state.mapInstance;
    const telemetryPane = map.getPane("telemetryMarkerPane");
    const verifiedPane = map.getPane("pastTornadoesVerifiedPane");
    const flightsPane = map.getPane("flightsPane");
    const facilityPane = map.getPane("facilityPane");

    assert.ok(telemetryPane, "telemetryMarkerPane must be created during initMap");
    assert.equal(telemetryPane.style.zIndex, "580");
    assert.ok(Number(telemetryPane.style.zIndex) > Number(verifiedPane.style.zIndex));
    assert.ok(Number(telemetryPane.style.zIndex) > Number(flightsPane.style.zIndex));
    assert.ok(Number(telemetryPane.style.zIndex) < 600, "telemetryMarkerPane must stay below default markerPane (600)");
    assert.ok(Number(telemetryPane.style.zIndex) < Number(facilityPane.style.zIndex));
  } finally {
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 14. US region framing controls, minZoom 2, neutral default view, and
//     basin-wide focusAlert fallback
// ---------------------------------------------------------------------------
test("initMap uses minZoom 2, neutral US default view, safe bounds, and registers RegionFrameControl with presets", () => {
  resetTestEnv();
  installMockLeaflet();
  localStorage.setItem(
    getMapSettingsStorageKey(),
    JSON.stringify({ version: 1, activeLayers: { facilities: true, radar: false } })
  );

  try {
    initMap();
    assert.ok(lastInitMapOptions, "L.map should receive options");
    assert.equal(lastInitMapOptions.minZoom, 2, "minZoom must be 2 so CONUS, Alaska, and Hawaii fit together");
    assert.deepEqual(lastInitMapOptions.center, DEFAULT_US_VIEW.center);
    assert.equal(lastInitMapOptions.zoom, DEFAULT_US_VIEW.zoom);
    assert.notDeepEqual(lastInitMapOptions.center, [33.8361, -81.1637]);
    assert.equal(lastInitMapOptions.worldCopyJump, false);
    assert.deepEqual(lastInitMapOptions.maxBounds, [
      [-85, -Infinity],
      [85, Infinity]
    ]);

    const regionCtrl = registeredControls.find((c) => c.el?.className?.includes("leaflet-control-region-frame"));
    assert.ok(regionCtrl, "RegionFrameControl must be registered on the map");
    assert.equal(regionCtrl.options.position, "topright");

    const triggerBtn = regionCtrl.el.children.find((ch) => ch.className.includes("leaflet-control-region-frame-btn"));
    assert.ok(triggerBtn, "RegionFrameControl must render a trigger button");
    assert.equal(triggerBtn.getAttribute("role"), "button");
    assert.ok(triggerBtn.getAttribute("aria-label"), "Trigger button must declare aria-label");

    const pop = regionCtrl.el.children.find((ch) => ch.id === "region-frame-control-popover");
    assert.ok(pop, "Region framing popover must be mounted");
    mockDomById.set(pop.id, pop);
    assert.match(pop.innerHTML, /Fit All/);
    assert.match(pop.innerHTML, /CONUS/);
    assert.match(pop.innerHTML, /Alaska/);
    assert.match(pop.innerHTML, /Hawaii/);

    toggleRegionFrameControlMenu();
    assert.equal(pop.classList.contains("open"), true);
    toggleRegionFrameControlMenu();
    assert.equal(pop.classList.contains("open"), false);
  } finally {
    resetTestEnv();
  }
});

test("frameMapRegion and basin-wide focusAlert frame active facilities or US region presets instead of Columbia, SC", () => {
  resetTestEnv();
  installMockLeaflet();
  localStorage.setItem(
    getMapSettingsStorageKey(),
    JSON.stringify({ version: 1, activeLayers: { facilities: true, radar: false } })
  );

  try {
    initMap();
    const map = state.mapInstance;

    state.currentFacilities = [
      { id: "ak1", name: "Anchorage", lat: 61.2181, lon: -149.9003, isSilenced: false },
      { id: "hi1", name: "Honolulu", lat: 21.3069, lon: -157.8583, isSilenced: false },
      { id: "ny1", name: "New York", lat: 40.7128, lon: -74.006, isSilenced: false }
    ];

    assert.equal(frameMapRegion("all"), true);
    assert.deepEqual(map._fitBoundsCalls.at(-1).bounds, [
      [61.2181, -149.9003],
      [21.3069, -157.8583],
      [40.7128, -74.006]
    ]);

    assert.equal(frameMapRegion("conus"), true);
    assert.deepEqual(map._fitBoundsCalls.at(-1).bounds, US_REGION_PRESETS.conus.bounds);

    assert.equal(frameMapRegion("alaska"), true);
    assert.deepEqual(map._fitBoundsCalls.at(-1).bounds, US_REGION_PRESETS.alaska.bounds);

    assert.equal(frameMapRegion("hawaii"), true);
    assert.deepEqual(map._fitBoundsCalls.at(-1).bounds, US_REGION_PRESETS.hawaii.bounds);

    // Basin-wide alert without geometry frames active facilities when present
    state.currentAlerts = [
      {
        id: "basin-alert-1",
        isBasinWide: true,
        geometry: null,
        affectedFacilityIds: []
      }
    ];
    const fitCountBefore = map._fitBoundsCalls.length;
    focusAlert("basin-alert-1");
    assert.equal(map._fitBoundsCalls.length, fitCountBefore + 1);
    assert.deepEqual(map._fitBoundsCalls.at(-1).bounds, [
      [61.2181, -149.9003],
      [21.3069, -157.8583],
      [40.7128, -74.006]
    ]);

    // Basin-wide alert with zero facilities falls back to neutral US default view (never Columbia, SC)
    state.currentFacilities = [];
    focusAlert("basin-alert-1");
    assert.equal(map._setViewCalls.length, 1);
    assert.deepEqual(map._setViewCalls[0].center, DEFAULT_US_VIEW.center);
    assert.equal(map._setViewCalls[0].zoom, DEFAULT_US_VIEW.zoom);
    assert.notDeepEqual(map._setViewCalls[0].center, [33.8361, -81.1637]);
  } finally {
    state.currentFacilities = [];
    state.currentAlerts = [];
    resetTestEnv();
  }
});

// ---------------------------------------------------------------------------
// 15. Regional IEM fallback radar: viewport selection, maxNativeZoom,
//     moveend switching, resilience bar warning chip, and cleanup
// ---------------------------------------------------------------------------
test("detectIemRadarRegion maps CONUS, Alaska (including antimeridian), and Hawaii viewports accurately", () => {
  assert.equal(detectIemRadarRegion({ lat: 39.8283, lng: -98.5795 }), "conus");
  assert.equal(detectIemRadarRegion({ lat: 47.6062, lng: -122.3321 }), "conus");
  assert.equal(detectIemRadarRegion({ lat: 61.2181, lng: -149.9003 }), "alaska");
  assert.equal(detectIemRadarRegion({ lat: 58.3019, lng: -134.4197 }), "alaska");
  assert.equal(detectIemRadarRegion({ lat: 52.8, lng: 173.0 }), "alaska");
  assert.equal(detectIemRadarRegion({ lat: 52.8, lng: -187.0 }), "alaska");
  assert.equal(detectIemRadarRegion({ lat: 21.3069, lng: -157.8583 }), "hawaii");
  assert.equal(detectIemRadarRegion({ lat: 19.7297, lng: -155.09 }), "hawaii");
  assert.equal(detectIemRadarRegion(null), "conus");
});

test("IEM fallback loads regional product with maxNativeZoom, swaps on moveend only on region change, preserves opacity, and keeps tile resilience", () => {
  resetTestEnv();
  installMockLeaflet();
  const map = createMockLeafletMap();
  state.mapInstance = map;
  state.radarOpacity = 0.72;

  const badge = registerElement("span", "radar-mode-badge");
  const notice = registerElement("p", "radar-fallback-notice");

  try {
    // Start in Alaska
    map.setCenter({ lat: 61.2181, lng: -149.9003 });
    initIemFallbackRadar("RainViewer radar tiles failed");

    const akLayer = state.radarLayer;
    assert.ok(akLayer, "Alaska IEM layer should be mounted");
    assert.equal(state.radarFallbackRegion, "alaska");
    assert.equal(akLayer.url, IEM_RADAR_REGIONS.alaska.url);
    assert.equal(akLayer.options.maxNativeZoom, IEM_RADAR_REGIONS.alaska.maxNativeZoom);
    assert.equal(akLayer.options.maxZoom, 19);
    assert.equal(akLayer._opacity, 0.72);
    assert.equal(state.layerGroups.radar.layers.size, 1);
    assert.equal(map.listenerCount("moveend"), 1);
    assert.equal(badge.textContent, "Static Fallback (IEM)");
    assert.match(notice.textContent, /Alaska/);

    // Panning within Alaska must NOT swap the layer
    map.setCenter({ lat: 64.8378, lng: -147.7164 });
    map.fire("moveend");
    assert.equal(state.radarLayer, akLayer, "same-region moveend must not recreate the IEM layer");
    assert.equal(state.layerGroups.radar.layers.size, 1);

    // Panning to Hawaii swaps to Hawaii product, preserves opacity, detaches old layer listeners
    map.setCenter({ lat: 21.3069, lng: -157.8583 });
    map.fire("moveend");
    const hiLayer = state.radarLayer;
    assert.notEqual(hiLayer, akLayer);
    assert.equal(state.radarFallbackRegion, "hawaii");
    assert.equal(hiLayer.url, IEM_RADAR_REGIONS.hawaii.url);
    assert.equal(hiLayer.options.maxNativeZoom, IEM_RADAR_REGIONS.hawaii.maxNativeZoom);
    assert.equal(hiLayer.options.maxZoom, 19);
    assert.equal(hiLayer._opacity, 0.72);
    assert.equal(state.layerGroups.radar.layers.size, 1, "only one active IEM layer may remain mounted");
    assert.equal(state.layerGroups.radar.hasLayer(akLayer), false);
    assert.equal(state.layerGroups.radar.hasLayer(hiLayer), true);
    assert.equal(akLayer.listenerCount(), 0, "old regional IEM layer must have tile listeners detached");
    assert.equal(hiLayer.listenerCount(), 4, "new regional IEM layer must have tile resilience attached");
    assert.match(notice.textContent, /Hawaii/);

    // Panning to CONUS swaps to CONUS product
    map.setCenter({ lat: 39.8283, lng: -98.5795 });
    map.fire("moveend");
    const conusLayer = state.radarLayer;
    assert.equal(state.radarFallbackRegion, "conus");
    assert.equal(conusLayer.url, IEM_RADAR_REGIONS.conus.url);
    assert.equal(conusLayer.options.maxNativeZoom, IEM_RADAR_REGIONS.conus.maxNativeZoom);
    assert.equal(conusLayer.options.maxZoom, 19);
    assert.equal(conusLayer._opacity, 0.72);
    assert.equal(state.layerGroups.radar.layers.size, 1);
    assert.match(notice.textContent, /CONUS/);

    // Genuine IEM outage (>=3 tile errors) still transitions to unavailable error chip
    conusLayer.fire("loading");
    conusLayer.fire("tileerror");
    conusLayer.fire("tileerror");
    conusLayer.fire("tileerror");
    assert.equal(state.radarMode, "unavailable");
    const outageChip = getMapLayerErrors().find((e) => e.key === "radar");
    assert.ok(outageChip);
    assert.equal(outageChip.severity, "error");
    assert.match(notice.textContent, /Radar tile feeds unavailable \(CONUS\)/);

    // Clean IEM tile load recovers back to static_fallback warning chip (not healthy animated)
    conusLayer.fire("loading");
    conusLayer.fire("tileload");
    conusLayer.fire("load");
    assert.equal(state.radarMode, "static_fallback");
    const warningChip = getMapLayerErrors().find((e) => e.key === "radar");
    assert.ok(warningChip);
    assert.equal(warningChip.severity, "warning");
    assert.match(warningChip.statusText, /CONUS/);
  } finally {
    resetTestEnv();
  }
});

test("IEM fallback reports warning chip with Retry in #map-resilience-bar and cleans up on recovery or layer disable", async () => {
  resetTestEnv();
  installMockLeaflet();
  const map = createMockLeafletMap();
  state.mapInstance = map;
  map.addLayer(state.layerGroups.radar);
  map.setCenter({ lat: 21.3069, lng: -157.8583 });

  const bar = document.getElementById("map-resilience-bar");
  const origFetch = globalThis.fetch;

  try {
    // 1. Trigger fallback via RainViewer failure -> warning chip appears in #map-resilience-bar
    globalThis.fetch = async () => ({
      ok: false,
      status: 503
    });
    const ok = await initAnimatedRadar();
    assert.equal(ok, false);
    assert.equal(state.radarMode, "static_fallback");
    assert.equal(state.radarFallbackRegion, "hawaii");
    assert.equal(map.listenerCount("moveend"), 1);

    assert.equal(bar.style.display, "flex");
    const radarErr = getMapLayerErrors().find((e) => e.key === "radar");
    assert.ok(radarErr, "radar warning chip must be reported in #map-resilience-bar");
    assert.equal(radarErr.severity, "warning");
    assert.match(radarErr.statusText, /Hawaii/);
    assert.match(radarErr.statusText, /RainViewer HTTP 503/);
    assert.equal(typeof radarErr.onRetry, "function");

    const retryBtn = bar.querySelector(".map-resilience-btn");
    assert.ok(retryBtn, "Retry button should render inside #map-resilience-bar chip");

    // 2. Disabling radar via toggleMapLayer clears chip and detaches moveend listener
    toggleMapLayer("radar", false);
    assert.equal(state.radarEnabled, false);
    assert.equal(bar.style.display, "none");
    assert.equal(
      getMapLayerErrors().some((e) => e.key === "radar"),
      false
    );
    assert.equal(map.listenerCount("moveend"), 0, "disabling radar must detach viewport moveend listener");

    // Panning to Alaska while radar is disabled must NOT swap layer
    const layerBeforePan = state.radarLayer;
    map.setCenter({ lat: 61.2181, lng: -149.9003 });
    map.fire("moveend");
    assert.equal(state.radarLayer, layerBeforePan);

    // Re-enabling radar re-attaches listener, syncs region to Alaska, and restores warning chip
    toggleMapLayer("radar", true);
    assert.equal(state.radarEnabled, true);
    assert.equal(state.radarFallbackRegion, "alaska");
    assert.equal(state.radarLayer.url, IEM_RADAR_REGIONS.alaska.url);
    assert.equal(map.listenerCount("moveend"), 1);
    assert.ok(getMapLayerErrors().some((e) => e.key === "radar" && e.severity === "warning"));

    // Disabling via toggleRadarLayer also clears chip and detaches listener
    toggleRadarLayer();
    assert.equal(state.radarEnabled, false);
    assert.equal(map.listenerCount("moveend"), 0);
    assert.equal(
      getMapLayerErrors().some((e) => e.key === "radar"),
      false
    );

    // Re-enable and recover animated RainViewer via resilience bar Retry button
    toggleRadarLayer();
    assert.equal(state.radarEnabled, true);
    assert.equal(map.listenerCount("moveend"), 1);

    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        host: "https://tilecache.rainviewer.com",
        radar: { past: [{ time: 1700000000, path: "/v2/radar/recovered-1" }] }
      })
    });

    const recovered = await getMapLayerErrors()
      .find((e) => e.key === "radar")
      .onRetry();
    assert.equal(recovered, true);
    assert.equal(state.radarMode, "animated");
    assert.equal(state.radarFallbackRegion, null);
    assert.equal(map.listenerCount("moveend"), 0, "animated recovery must detach viewport moveend listener");
    assert.equal(
      getMapLayerErrors().some((e) => e.key === "radar"),
      false
    );
    assert.equal(bar.style.display, "none");
    assert.equal(formatRadarFallbackNotice("animated", null, null), "");
  } finally {
    globalThis.fetch = origFetch;
    resetTestEnv();
  }
});
