// web/tests/incremental_render.test.js
// Regression tests for incremental Leaflet layer diffing, keyed sidebar
// reconciliation, payload fingerprinting, and O(F) grid clustering.
// Wall-clock timing benchmarks live in web/tests/incremental_render.bench.js.

import test from "node:test";
import assert from "node:assert/strict";
import {
  generateFacilityAlertDataset,
  runBaselineFacilityClustering,
  runOptimizedFacilityClustering,
  makeBenchAlerts,
  legacyAlertsFingerprint
} from "./incremental_render.helpers.js";

// ---------------------------------------------------------------------------
// Minimal DOM & Leaflet mocks for Node-native testing of web/src modules
// ---------------------------------------------------------------------------
class MockClassList {
  constructor(initial = "") {
    this._set = new Set(String(initial).split(/\s+/).filter(Boolean));
  }
  add(...cls) {
    cls.forEach((c) => {
      if (c) this._set.add(c);
    });
  }
  remove(...cls) {
    cls.forEach((c) => {
      this._set.delete(c);
    });
  }
  contains(c) {
    return this._set.has(c);
  }
  toString() {
    return Array.from(this._set).join(" ");
  }
}

class MockElement {
  constructor(tagName = "div", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this.classList = new MockClassList();
    this._innerHTML = "";
    this._textContent = "";
    this._innerText = "";
    this._innerHTMLWrites = 0;
  }

  get firstElementChild() {
    return this.children[0] || null;
  }
  get nextElementSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.children.indexOf(this);
    return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null;
  }

  get textContent() {
    return this._textContent;
  }
  set textContent(v) {
    this._textContent = String(v);
  }

  get innerText() {
    return this._innerText;
  }
  set innerText(v) {
    this._innerText = String(v);
  }

  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(html) {
    this._innerHTMLWrites++;
    this._innerHTML = String(html);
    this.children = [];
    // Parse top-level element with optional nested span/id for sidebar cards & feed bar
    const trimmed = this._innerHTML.trim();
    if (trimmed.startsWith("<")) {
      const child = new MockElement("div");
      child._innerHTML = trimmed;
      child._textContent = trimmed
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      // Extract any nested element with id="feed-status-sync-time" or id="trop-full-..."
      const idMatches = [...trimmed.matchAll(/<([a-z0-9]+)[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/gi)];
      for (const m of idMatches) {
        const sub = new MockElement(m[1], m[2]);
        sub._textContent = m[3].replace(/<[^>]+>/g, "");
        sub.parentNode = child;
        child.children.push(sub);
      }
      // If first element is a category header with <span>...</span>
      const headerSpan = trimmed.match(/^<div class="sidebar-category-header[^"]*"><span>([\s\S]*?)<\/span><\/div>$/i);
      if (headerSpan) {
        const sp = new MockElement("span");
        sp._textContent = headerSpan[1];
        sp.parentNode = child;
        child.children.push(sp);
      }
      child.parentNode = this;
      this.children.push(child);
    } else {
      this._textContent = trimmed;
    }
  }

  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === "data-card-key") this.dataset.cardKey = String(v);
    if (k === "data-card-sig") this.dataset.cardSig = String(v);
  }
  getAttribute(k) {
    return this.attributes.get(k) ?? null;
  }

  insertBefore(node, refNode) {
    if (node.parentNode) {
      const oldIdx = node.parentNode.children.indexOf(node);
      if (oldIdx !== -1) node.parentNode.children.splice(oldIdx, 1);
    }
    node.parentNode = this;
    if (!refNode) {
      this.children.push(node);
      return node;
    }
    const idx = this.children.indexOf(refNode);
    if (idx === -1) this.children.push(node);
    else this.children.splice(idx, 0, node);
    return node;
  }

  appendChild(node) {
    return this.insertBefore(node, null);
  }

  replaceChild(newNode, oldNode) {
    const idx = this.children.indexOf(oldNode);
    if (idx === -1) throw new Error("replaceChild target not found");
    oldNode.parentNode = null;
    newNode.parentNode = this;
    this.children[idx] = newNode;
    return oldNode;
  }

  removeChild(node) {
    const idx = this.children.indexOf(node);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      node.parentNode = null;
    }
    return node;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  querySelector(selector) {
    if (selector.startsWith("#")) {
      const targetId = selector.slice(1);
      const stack = [...this.children];
      while (stack.length > 0) {
        const cur = stack.shift();
        if (cur.id === targetId) return cur;
        if (cur.children?.length) stack.push(...cur.children);
      }
    }
    return null;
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

function createMockLeaflet() {
  let layerSeq = 0;
  const makeLayer = (type, payload, options = {}) => {
    const el = new MockElement("path");
    if (options.className) el.classList.add(options.className);
    const layer = {
      _id: ++layerSeq,
      _type: type,
      _payload: payload,
      options: { ...options },
      _handlers: {},
      _latLng: Array.isArray(payload) ? { lat: payload[0], lng: payload[1] } : null,
      _popupHtml: null,
      _icon: options.icon || null,
      _zIndexOffset: options.zIndexOffset || 0,
      _styleCalls: 0,
      _iconCalls: 0,
      _popupCalls: 0,
      _latLngCalls: 0,
      addTo(group) {
        group.addLayer(this);
        return this;
      },
      on(ev, fn) {
        this._handlers[ev] = fn;
        return this;
      },
      bindTooltip() {
        return this;
      },
      bindPopup(html) {
        this._popupHtml = html;
        this._popupCalls++;
        return this;
      },
      setPopupContent(html) {
        this._popupHtml = html;
        this._popupCalls++;
        return this;
      },
      openPopup() {
        return this;
      },
      getLatLng() {
        return this._latLng;
      },
      setLatLng(ll) {
        this._latLng = Array.isArray(ll) ? { lat: ll[0], lng: ll[1] } : ll;
        this._latLngCalls++;
        return this;
      },
      setStyle(style) {
        Object.assign(this.options, style);
        this._styleCalls++;
        return this;
      },
      setRadius(r) {
        this.options.radius = r;
        return this;
      },
      setIcon(icon) {
        this._icon = icon;
        this._iconCalls++;
        return this;
      },
      setZIndexOffset(z) {
        this._zIndexOffset = z;
        return this;
      },
      getElement() {
        return el;
      }
    };
    return layer;
  };

  return {
    geoJSON(geom, opts = {}) {
      const layer = makeLayer("geoJSON", geom, opts);
      if (typeof opts.onEachFeature === "function") {
        opts.onEachFeature({ type: "Feature", geometry: geom, properties: {} }, layer);
      }
      return layer;
    },
    circleMarker(latlng, opts = {}) {
      return makeLayer("circleMarker", latlng, opts);
    },
    marker(latlng, opts = {}) {
      return makeLayer("marker", latlng, opts);
    },
    polyline(coords, opts = {}) {
      return makeLayer("polyline", coords, opts);
    },
    divIcon(opts = {}) {
      return { _type: "divIcon", ...opts };
    },
    latLng(lat, lng) {
      return { lat, lng };
    },
    DomEvent: {
      stopPropagation() {}
    }
  };
}

// Install globals before dynamically importing web/src modules
const elementsById = new Map();
function resetDom() {
  elementsById.clear();
  for (const id of [
    "feed-status-bar",
    "alert-list",
    "count-all-threats",
    "count-inland-threats",
    "count-marine-threats",
    "mobile-alert-count"
  ]) {
    elementsById.set(id, new MockElement("div", id));
  }
}

resetDom();

globalThis.document = {
  getElementById(id) {
    return elementsById.get(id) || null;
  },
  createElement(tag) {
    return new MockElement(tag);
  },
  querySelectorAll() {
    return [];
  },
  querySelector() {
    return null;
  },
  addEventListener() {}
};

globalThis.window = {
  location: { origin: "http://localhost:8787", hostname: "localhost" },
  innerWidth: 1280
};

globalThis.localStorage = {
  _map: new Map(),
  getItem(k) {
    return this._map.get(k) ?? null;
  },
  setItem(k, v) {
    this._map.set(k, String(v));
  },
  removeItem(k) {
    this._map.delete(k);
  }
};

globalThis.L = createMockLeaflet();

const { state } = await import("../src/core/state.js");
const {
  loadActiveAlerts,
  renderAlertSidebar,
  renderFeedStatusBar,
  showFeedDiagnosticsModal,
  resetAlertRenderState,
  resetAlertsEtag,
  summarizeGeometry,
  computeAlertsFingerprint,
  computeTropicalFingerprint
} = await import("../src/alerts/alerts.js");
const {
  renderHazardPolygons,
  buildMultiAlertPopupHtml,
  renderedFacilityAlertIds,
  hazardPolygonRegistry,
  hazardLayersById,
  registerHazardLayer,
  resetHazardPolygonRegistry
} = await import("../src/map/polygons.js");
const { renderTropicalOnMap, tropicalLayerRegistry, resetTropicalLayerRegistry } = await import(
  "../src/radar/tropical.js"
);
const {
  renderFacilityMarkers,
  buildClusterPopupHtml,
  buildFacilityAlertsIndex,
  clusterFacilityItems,
  facilityMarkerRegistry,
  resetFacilityMarkerRegistry
} = await import("../src/map/facilities.js");

globalThis.window.registerHazardLayer = registerHazardLayer;

function setupMapAndGroups(zoom = 8) {
  const groups = {
    facility: new MockLayerGroup("facility"),
    facilitySpotlight: new MockLayerGroup("facilitySpotlight"),
    viewportAlerts: new MockLayerGroup("viewportAlerts"),
    severe: new MockLayerGroup("severe"),
    pastTornadoes: new MockLayerGroup("pastTornadoes"),
    earthquake: new MockLayerGroup("earthquake"),
    wildfire: new MockLayerGroup("wildfire"),
    river: new MockLayerGroup("river"),
    buoy: new MockLayerGroup("buoy"),
    wpc: new MockLayerGroup("wpc"),
    radar: new MockLayerGroup("radar"),
    tropicalStorms: new MockLayerGroup("tropicalStorms"),
    tropicalDisturbances: new MockLayerGroup("tropicalDisturbances"),
    spaghetti: new MockLayerGroup("spaghetti"),
    flights: new MockLayerGroup("flights")
  };
  Object.assign(state.layerGroups, groups);

  // Simple equirectangular projection scaled by 2^zoom for deterministic pixel coordinates
  state.mapInstance = {
    _zoom: zoom,
    getZoom() {
      return this._zoom;
    },
    setZoom(z) {
      this._zoom = z;
    },
    hasLayer() {
      return true;
    },
    latLngToLayerPoint(ll) {
      const lat = Array.isArray(ll) ? ll[0] : ll.lat;
      const lon = Array.isArray(ll) ? ll[1] : ll.lng;
      const s = Math.pow(2, this._zoom) * 0.5;
      return { x: (lon + 180) * s, y: (90 - lat) * s };
    },
    removeLayer() {}
  };

  return groups;
}

function resetAllState(zoom = 8) {
  resetDom();
  resetAlertRenderState();
  resetHazardPolygonRegistry();
  resetTropicalLayerRegistry();
  resetFacilityMarkerRegistry();
  state.currentAlerts = [];
  state.currentTropicalStorms = [];
  state.currentFacilities = [];
  state.currentFeedStatus = null;
  state.activeAlertScope = "all";
  state.sessionDisabledAlertTypes = {};
  state.showViewportAllAlerts = false;
  state.viewportAlertsUserEnabled = false;
  state.facilityDotRadius = 7;
  state.facilityRadiusMiles = 5;
  return setupMapAndGroups(zoom);
}

function makePolygonAlert(
  id,
  { severity = "Severe", event = "Severe Thunderstorm Warning", lat = 34.0, lon = -81.0, facilityIds = ["f1"] } = {}
) {
  return {
    id,
    rawId: `raw-${id}`,
    seriesKey: `series-${id}`,
    source: "nws",
    event,
    severity,
    expires: new Date(Date.now() + 3600_000).toISOString(),
    affectedFacilityIds: facilityIds,
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lon - 0.1, lat - 0.1],
          [lon + 0.1, lat - 0.1],
          [lon + 0.1, lat + 0.1],
          [lon - 0.1, lat + 0.1],
          [lon - 0.1, lat - 0.1]
        ]
      ]
    }
  };
}

function makeDisturbance(id, { p48 = 30, p7d = 50, name = "Invest 91L", lat = 20.0, lon = -60.0 } = {}) {
  return {
    id,
    name,
    isDisturbance: true,
    basin: "Atlantic",
    lat,
    lon,
    genesisPercent48h: p48,
    genesisPercent7d: p7d,
    prob48h: `${p48}%`,
    prob7d: `${p7d}%`,
    summary:
      "A broad area of low pressure located over the central tropical Atlantic is producing disorganized showers and thunderstorms with gradual development expected over the next several days.",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [-62, 18],
          [-58, 18],
          [-58, 22],
          [-62, 22],
          [-62, 18]
        ]
      ]
    }
  };
}

// ---------------------------------------------------------------------------
// 1. Unchanged 60-second poll performs zero clearLayers, zero card replacements,
//    zero spaghetti refetches, and updates only #feed-status-sync-time
// ---------------------------------------------------------------------------
test("Unchanged 60-second polls skip rebuilds and update only sync timestamp", async () => {
  const groups = resetAllState(8);
  state.currentFacilities = [{ id: "f1", name: "HQ", lat: 34.0, lon: -81.0 }];

  const alert1 = makePolygonAlert("a1");
  const dist1 = makeDisturbance("dist-91L");
  let lastRunIso = new Date(Date.now() - 30_000).toISOString();
  let spaghettiFetchCount = 0;

  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/storms/spaghetti")) {
      spaghettiFetchCount++;
      return { ok: true, json: async () => ({ type: "FeatureCollection", features: [] }) };
    }
    return {
      ok: true,
      json: async () => ({
        alerts: [alert1],
        tropicalStorms: [dist1],
        feedStatus: { lastRun: lastRunIso, feeds: { nws: { ok: true, count: 1 }, nhc: { ok: true, count: 1 } } }
      })
    };
  };

  // First poll populates everything
  await loadActiveAlerts();
  assert.equal(groups.severe.getLayers().length, 3, "3 world copies added for alert1");
  assert.equal(groups.tropicalDisturbances.getLayers().length, 9, "3 polygons + 3 dots + 3 badges for dist1");
  assert.equal(spaghettiFetchCount, 1, "spaghetti fetched once on initial storm load");

  const alertListEl = document.getElementById("alert-list");
  const feedBarEl = document.getElementById("feed-status-bar");
  const initialNodes = [...alertListEl.children];
  const initialFeedBarWrites = feedBarEl._innerHTMLWrites;

  // Reset counters before unchanged second poll (2 minutes later)
  Object.values(groups).forEach((g) => {
    g.resetStats();
  });
  lastRunIso = new Date(Date.now() - 180_000).toISOString();

  await loadActiveAlerts();

  for (const g of Object.values(groups)) {
    assert.equal(g.clearCount, 0, `${g.name} should have 0 clearLayers calls`);
    assert.equal(g.addCount, 0, `${g.name} should have 0 addLayer calls`);
    assert.equal(g.removeCount, 0, `${g.name} should have 0 removeLayer calls`);
  }
  assert.equal(spaghettiFetchCount, 1, "spaghetti must not be refetched on unchanged poll");
  assert.equal(alertListEl.children.length, initialNodes.length);
  for (let i = 0; i < initialNodes.length; i++) {
    assert.strictEqual(alertListEl.children[i], initialNodes[i], `card node ${i} must be exact same DOM instance`);
  }
  assert.equal(feedBarEl._innerHTMLWrites, initialFeedBarWrites, "feed-status-bar innerHTML must not be rewritten");
  const syncEl = feedBarEl.querySelector("#feed-status-sync-time");
  assert.ok(syncEl, "sync time span must exist");
  assert.equal(syncEl.textContent, "3m ago", "only sync timestamp text should update");
});

// ---------------------------------------------------------------------------
// 2. Keyed sidebar reconciliation preserves expanded tropical card on inland alert add
// ---------------------------------------------------------------------------
test("Keyed sidebar reconciliation inserts only new inland card and preserves expanded tropical DOM node", () => {
  resetAllState(8);
  const alert1 = makePolygonAlert("a1", { event: "Flood Warning" });
  const dist1 = makeDisturbance("dist-91L");
  state.currentTropicalStorms = [dist1];
  state.currentAlerts = [alert1];

  renderAlertSidebar(state.currentAlerts);
  const alertListEl = document.getElementById("alert-list");
  const tropicalNodeBefore = alertListEl.children.find((c) => c.dataset.cardKey === "tropical:dist-91L");
  const alert1NodeBefore = alertListEl.children.find((c) => c.dataset.cardKey === "alert:a1");
  const inlandHeaderBefore = alertListEl.children.find((c) => c.dataset.cardKey === "__header_inland__");
  assert.ok(tropicalNodeBefore, "tropical card should exist");
  assert.ok(alert1NodeBefore, "alert1 card should exist");

  // Simulate operator expanding the tropical card description
  tropicalNodeBefore._userExpandedMarker = true;

  // New inland alert arrives
  const alert2 = makePolygonAlert("a2", { event: "Tornado Warning", severity: "Extreme" });
  state.currentAlerts = [alert1, alert2];
  renderAlertSidebar(state.currentAlerts);

  const tropicalNodeAfter = alertListEl.children.find((c) => c.dataset.cardKey === "tropical:dist-91L");
  const alert1NodeAfter = alertListEl.children.find((c) => c.dataset.cardKey === "alert:a1");
  const alert2NodeAfter = alertListEl.children.find((c) => c.dataset.cardKey === "alert:a2");
  const inlandHeaderAfter = alertListEl.children.find((c) => c.dataset.cardKey === "__header_inland__");

  assert.strictEqual(tropicalNodeAfter, tropicalNodeBefore, "tropical card DOM node must be preserved");
  assert.equal(tropicalNodeAfter._userExpandedMarker, true, "expanded state on tropical card must remain intact");
  assert.strictEqual(alert1NodeAfter, alert1NodeBefore, "unchanged inland card DOM node must be preserved");
  assert.strictEqual(inlandHeaderAfter, inlandHeaderBefore, "inland header node should be updated in place");
  assert.match(inlandHeaderAfter.firstElementChild.textContent, /\(2\)/, "inland header count updated to 2");
  assert.ok(alert2NodeAfter, "new alert2 card inserted");
  assert.equal(document.getElementById("count-inland-threats").innerText, "2");
});

// ---------------------------------------------------------------------------
// 3. Keyed hazard polygon diffing: add, update, remove across [0, -360, 360]
//    and clean up renderedFacilityAlertIds
// ---------------------------------------------------------------------------
test("Hazard polygon registry diffs add, update, and remove across 3 world copies and cleans renderedFacilityAlertIds", () => {
  const groups = resetAllState(8);
  state.currentFacilities = [{ id: "f1", name: "HQ", lat: 34.0, lon: -81.0 }];

  const a1 = makePolygonAlert("a1", { severity: "Severe" });
  const a2 = makePolygonAlert("a2", { severity: "Moderate", lat: 34.02, lon: -81.02 });

  renderHazardPolygons([a1, a2]);
  assert.equal(groups.severe.clearCount, 0, "must never call clearLayers()");
  assert.equal(groups.severe.getLayers().length, 6, "3 world copies x 2 alerts");
  assert.equal(renderedFacilityAlertIds.has("a1"), true);
  assert.equal(renderedFacilityAlertIds.has("raw-a1"), true);
  assert.equal(renderedFacilityAlertIds.has("series-a1"), true);
  assert.equal(renderedFacilityAlertIds.has("a2"), true);

  const a1LayersBefore = [...hazardPolygonRegistry.get("a1").layers];
  groups.severe.resetStats();

  // Update a2 severity only; a1 must remain untouched
  const a2Updated = makePolygonAlert("a2", { severity: "Extreme", lat: 34.02, lon: -81.02 });
  renderHazardPolygons([a1, a2Updated]);
  assert.equal(groups.severe.clearCount, 0);
  assert.equal(groups.severe.removeCount, 3, "only a2's 3 old copies removed");
  assert.equal(groups.severe.addCount, 3, "only a2's 3 new copies added");
  assert.deepEqual(hazardPolygonRegistry.get("a1").layers, a1LayersBefore, "a1 layers unchanged");

  // Remove a1; all 3 world copies and renderedFacilityAlertIds entries must be removed
  groups.severe.resetStats();
  renderHazardPolygons([a2Updated]);
  assert.equal(groups.severe.removeCount, 3, "a1's 3 world copies removed");
  assert.equal(groups.severe.addCount, 0);
  assert.equal(groups.severe.getLayers().length, 3, "only a2's 3 copies remain");
  assert.equal(renderedFacilityAlertIds.has("a1"), false, "a1 cleared from renderedFacilityAlertIds");
  assert.equal(renderedFacilityAlertIds.has("raw-a1"), false, "raw-a1 cleared from renderedFacilityAlertIds");
  assert.equal(renderedFacilityAlertIds.has("series-a1"), false, "series-a1 cleared from renderedFacilityAlertIds");
  assert.equal(renderedFacilityAlertIds.has("a2"), true, "a2 still in renderedFacilityAlertIds");
  assert.equal(hazardLayersById.has("a1"), false, "a1 unregistered from hazardLayersById");
});

// ---------------------------------------------------------------------------
// 4. Tropical layer diffing removes all 3 world copies and skips spaghetti refetch
// ---------------------------------------------------------------------------
test("Tropical layer diffing adds, updates, removes 3 world copies and gates spaghetti fetches", () => {
  const groups = resetAllState(8);
  let spaghettiFetches = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/storms/spaghetti")) spaghettiFetches++;
    return { ok: true, json: async () => ({ type: "FeatureCollection", features: [] }) };
  };

  const d1 = makeDisturbance("dist-1", { p48: 20, p7d: 40 });
  const d2 = makeDisturbance("dist-2", { p48: 60, p7d: 80, lat: 15, lon: -50 });

  renderTropicalOnMap([d1, d2]);
  assert.equal(groups.tropicalDisturbances.clearCount, 0);
  assert.equal(groups.tropicalDisturbances.getLayers().length, 18, "9 layers per disturbance x 2");
  assert.equal(spaghettiFetches, 1);

  const d1LayersBefore = [...tropicalLayerRegistry.get("dist-1").layers];
  groups.tropicalDisturbances.resetStats();

  // Unchanged re-render: zero mutations, zero spaghetti refetch
  renderTropicalOnMap([d1, d2]);
  assert.equal(groups.tropicalDisturbances.addCount, 0);
  assert.equal(groups.tropicalDisturbances.removeCount, 0);
  assert.equal(spaghettiFetches, 1);

  // Remove dist-2: only dist-2's 9 layers (3x poly, 3x dot, 3x badge) are removed
  renderTropicalOnMap([d1]);
  assert.equal(groups.tropicalDisturbances.removeCount, 9);
  assert.equal(groups.tropicalDisturbances.addCount, 0);
  assert.deepEqual(tropicalLayerRegistry.get("dist-1").layers, d1LayersBefore);
});

// ---------------------------------------------------------------------------
// 5. Facility alert indexing, spatial hash grid clustering & in-place marker reconciliation
// ---------------------------------------------------------------------------
test("Facility indexing, grid clustering correctness across zoom levels, and in-place marker updates", () => {
  const groups = resetAllState(8);

  // Two close facilities (cluster at zoom 8, separate at zoom 14) + one distant facility
  state.currentFacilities = [
    { id: "f1", name: "Plant Alpha", lat: 34.0, lon: -81.0, city: "Columbia", state: "SC" },
    { id: "f2", name: "Plant Beta", lat: 34.01, lon: -81.01, city: "Columbia", state: "SC" },
    { id: "f3", name: "Plant Gamma", lat: 38.0, lon: -77.0, city: "Richmond", state: "VA" }
  ];
  state.currentAlerts = [makePolygonAlert("a1", { severity: "Severe", facilityIds: ["f1"] })];

  // Verify single-pass index
  const idx = buildFacilityAlertsIndex(state.currentAlerts);
  assert.equal(idx.get("f1")?.length, 1);
  assert.equal(idx.get("f2"), undefined);

  // Render at zoom 8 -> f1 & f2 cluster together (3 world copies), f3 is single (3 world copies)
  renderFacilityMarkers();
  assert.equal(groups.facility.clearCount, 0);
  assert.equal(groups.facility.getLayers().length, 6, "3 copies for cluster(f1,f2) + 3 copies for fac:f3");
  assert.equal(facilityMarkerRegistry.has("cluster:f1,f2"), true);
  assert.equal(facilityMarkerRegistry.has("fac:f3"), true);

  const clusterLayersBefore = [...facilityMarkerRegistry.get("cluster:f1,f2").layers];
  const f3LayersBefore = [...facilityMarkerRegistry.get("fac:f3").layers];
  groups.facility.resetStats();

  // Escalate f1 alert to Extreme and add Moderate alert to f3 -> both update IN PLACE!
  state.currentAlerts = [
    makePolygonAlert("a1", { severity: "Extreme", facilityIds: ["f1"] }),
    makePolygonAlert("a2", { severity: "Moderate", facilityIds: ["f3"] })
  ];
  renderFacilityMarkers();

  assert.equal(groups.facility.clearCount, 0);
  assert.equal(groups.facility.addCount, 0, "no new markers created when membership is unchanged");
  assert.equal(groups.facility.removeCount, 0, "no markers removed when membership is unchanged");
  assert.deepEqual(
    facilityMarkerRegistry.get("cluster:f1,f2").layers,
    clusterLayersBefore,
    "cluster marker instances reused"
  );
  assert.deepEqual(
    facilityMarkerRegistry.get("fac:f3").layers,
    f3LayersBefore,
    "single facility marker instances reused"
  );
  assert.equal(clusterLayersBefore[0]._iconCalls, 1, "cluster icon updated in place");
  assert.equal(clusterLayersBefore[0]._popupCalls, 2, "cluster popup updated in place");
  assert.equal(f3LayersBefore[0]._styleCalls, 1, "single facility style updated in place");
  assert.equal(f3LayersBefore[0].options.fillColor, "#eab308", "f3 updated to Moderate color");

  // Zoom in to 14 (>= 13 disables clustering) -> cluster splits into fac:f1 and fac:f2
  state.mapInstance.setZoom(14);
  groups.facility.resetStats();
  renderFacilityMarkers();
  assert.equal(facilityMarkerRegistry.has("cluster:f1,f2"), false);
  assert.equal(facilityMarkerRegistry.has("fac:f1"), true);
  assert.equal(facilityMarkerRegistry.has("fac:f2"), true);
  assert.equal(facilityMarkerRegistry.has("fac:f3"), true);
  assert.equal(groups.facility.removeCount, 3, "old cluster 3 copies removed");
  assert.equal(groups.facility.addCount, 6, "fac:f1 and fac:f2 (3 copies each) added");
  assert.equal(groups.facility.getLayers().length, 9, "3 single facilities x 3 world copies");
});

// ---------------------------------------------------------------------------
// 6. Cluster completeness on 500 facilities & 200 alerts (wall-clock timing
//    benchmark lives in web/tests/incremental_render.bench.js)
// ---------------------------------------------------------------------------
test("500 facilities and 200 alerts clustering accounts for all facilities in non-empty clusters", () => {
  const clusterPx = 24;
  const ds500 = generateFacilityAlertDataset(500, 200);
  const baseClusters500 = runBaselineFacilityClustering(ds500.facilities, ds500.alerts, clusterPx);
  const optClusters500 = runOptimizedFacilityClustering(ds500.facilities, ds500.alerts, clusterPx, {
    buildFacilityAlertsIndex,
    clusterFacilityItems
  });

  // Verify every facility is accounted for in clusters
  const totalClusteredFacs = optClusters500.reduce((sum, c) => sum + c.items.length, 0);
  assert.equal(totalClusteredFacs, 500, "all 500 facilities must be accounted for");
  assert.ok(baseClusters500.length > 0 && optClusters500.length > 0);
});

// ---------------------------------------------------------------------------
// 7. Feed Health Contract Propagation & 304 Recovery
// ---------------------------------------------------------------------------
test("renderFeedStatusBar sets dataset.feedState='degraded' immediately when healthy < total (<20m) and diagnostics modal shows unreachableMins", () => {
  resetDom();
  resetAlertRenderState();
  const modalEl = new MockElement("div", "modal-feed-diagnostics");
  const contentEl = new MockElement("div", "feed-diagnostics-content");
  elementsById.set("modal-feed-diagnostics", modalEl);
  elementsById.set("feed-diagnostics-content", contentEl);

  const degradedStatus = {
    lastRun: new Date().toISOString(),
    feeds: {
      nws: { ok: false, count: 0, status: "degraded", error: "HTTP 503", unreachableMins: 5, isStale: false },
      usgs: { ok: true, count: 2, status: "active" },
      nhc: { ok: true, count: 0, status: "active" }
    }
  };

  state.currentFeedStatus = degradedStatus;
  renderFeedStatusBar(degradedStatus);

  const bar = elementsById.get("feed-status-bar");
  assert.equal(bar.dataset.feedState, "degraded", "degraded feed must transition out of ok immediately");
  assert.ok(bar.innerHTML.includes("2/3 feeds active"), "status bar should show healthy/total count");
  assert.ok(bar.innerHTML.includes("NWS degraded (5m)"), "status bar should name degraded feed and duration");

  showFeedDiagnosticsModal();
  assert.equal(modalEl.style.display, "flex");
  assert.ok(contentEl.innerHTML.includes("Degraded (5m)"), "diagnostics modal should show Degraded (5m) pill");
  assert.ok(
    contentEl.innerHTML.includes("Unreachable 5m"),
    "diagnostics modal should include unreachableMins in notes"
  );
});

test("loadActiveAlerts recovers feed status bar and clears inline error on 304 Not Modified after transient poll failure", async () => {
  resetDom();
  resetAlertRenderState();
  resetAlertsEtag();
  setupMapAndGroups(8);

  state.authToken = "test-token";
  state.currentUser = { uid: "op-1", role: "user" };
  state.currentAlerts = [];
  state.currentTropicalStorms = [];
  state.currentFacilities = [];

  const healthyFeedStatus = {
    lastRun: new Date().toISOString(),
    feeds: {
      nws: { ok: true, count: 0, status: "active" },
      usgs: { ok: true, count: 0, status: "active" }
    }
  };

  let alertsCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (!String(url).includes("/api/alerts")) {
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({}) };
    }
    alertsCalls++;
    if (alertsCalls === 1) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ ETag: '"v1"' }),
        json: async () => ({ alerts: [], tropicalStorms: [], feedStatus: healthyFeedStatus, recentResolutions: [] })
      };
    }
    if (alertsCalls === 2) {
      return {
        ok: false,
        status: 503,
        headers: new Headers(),
        json: async () => ({ error: "upstream error" })
      };
    }
    return {
      ok: false,
      status: 304,
      headers: new Headers({ ETag: '"v1"' }),
      json: async () => {
        throw new Error("Should not parse JSON on 304");
      }
    };
  };

  try {
    // Poll 1: healthy 200
    await loadActiveAlerts();
    const bar = elementsById.get("feed-status-bar");
    assert.equal(bar.dataset.feedState, "ok");

    // Poll 2: transient 503 error -> stale status bar + inline error in empty alert list
    await loadActiveAlerts();
    assert.equal(bar.dataset.feedState, "stale");
    assert.ok(bar.innerHTML.includes("HTTP 503"));
    const listEl = elementsById.get("alert-list");
    const errorHtml = listEl.children.map((c) => c.innerHTML).join("");
    assert.ok(errorHtml.includes("Could not load active alerts"), "503 error should render inline error block");

    // Poll 3: 304 Not Modified -> restores feed status bar and clears inline error
    await loadActiveAlerts();
    assert.equal(bar.dataset.feedState, "ok", "304 recovery should restore feed status bar to ok");
    assert.ok(bar.innerHTML.includes("2/2 feeds active"));
    const recoveredHtml = listEl.children.map((c) => c.innerHTML).join("");
    assert.ok(!recoveredHtml.includes("Could not load active alerts"), "304 recovery should clear stale inline error");
    assert.ok(
      recoveredHtml.includes("No active hazard alerts matching facilities"),
      "304 recovery should restore sidebar empty state"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Empty web sidebar, hazard map popups, and facility cluster popups display degraded coverage warnings instead of nominal/all-clear", () => {
  resetDom();
  resetAlertRenderState();

  state.currentAlerts = [];
  state.currentTropicalStorms = [];
  state.currentGroups = [];
  state.currentFeedStatus = {
    lastRun: new Date().toISOString(),
    feeds: {
      nws: { ok: false, count: 0, status: "degraded", error: "Timeout", unreachableMins: 7, isStale: false },
      usgs: { ok: true, count: 0, status: "active" }
    }
  };

  // 1. Empty sidebar
  renderAlertSidebar([]);
  const listEl = elementsById.get("alert-list");
  const sidebarHtml = listEl.children.map((c) => c.innerHTML).join("");
  assert.ok(sidebarHtml.includes("Status Unverified"), "empty sidebar should show Status Unverified when degraded");
  assert.ok(sidebarHtml.includes("NWS"), "empty sidebar should name degraded feed");

  // 2. Hazard map facility popup
  const fac = { id: "fac-1", name: "HQ Plant", city: "Columbia", state: "SC", lat: 34.0, lon: -81.0 };
  const mapPopupHtml = buildMultiAlertPopupHtml(
    { alerts: [], pastTornadoes: [], disturbances: [], storms: [], facilities: [fac] },
    { lat: 34.0, lng: -81.0 }
  );
  assert.ok(
    mapPopupHtml.includes("facility-pill-badge degraded"),
    "facility popup should use degraded badge instead of nominal"
  );
  assert.ok(!mapPopupHtml.includes("facility-pill-badge nominal"), "facility popup must not show green nominal badge");
  assert.ok(mapPopupHtml.includes("Status unverified"), "facility popup should include unverified notice");

  // 3. Facility cluster popup
  const clusterItem = { f: fac, pinColor: "#f59e0b", activeThreats: [] };
  const clusterPopupHtml = buildClusterPopupHtml({ items: [clusterItem, clusterItem] }, [clusterItem, clusterItem]);
  assert.ok(clusterPopupHtml.includes("Unverified"), "cluster popup should show Unverified");
  assert.ok(!clusterPopupHtml.includes("All Clear"), "cluster popup must not show All Clear when feeds are degraded");
  assert.ok(clusterPopupHtml.includes("NWS unreachable"), "cluster popup should list degraded feeds");
});

// ---------------------------------------------------------------------------
// 8. O(1) Geometry Summarization & Payload Fingerprinting Regression Tests
// ---------------------------------------------------------------------------
test("summarizeGeometry handles all GeoJSON types, bbox, and malformed inputs safely in O(1)", () => {
  // Null / malformed / empty inputs must never throw
  assert.equal(summarizeGeometry(null), "");
  assert.equal(summarizeGeometry(undefined), "");
  assert.equal(summarizeGeometry({}), "");
  assert.equal(summarizeGeometry("not-an-object"), "");
  assert.equal(summarizeGeometry({ type: "Polygon" }), "Polygon:0");
  assert.equal(summarizeGeometry({ type: "Polygon", coordinates: [] }), "Polygon:0");
  assert.equal(summarizeGeometry({ type: "Polygon", coordinates: [[]] }), "Polygon:1:0");
  assert.equal(summarizeGeometry({ type: "MultiPolygon", coordinates: null }), "MultiPolygon:0");
  assert.equal(summarizeGeometry({ type: "MultiLineString", coordinates: [] }), "MultiLineString:0");
  assert.equal(summarizeGeometry({ type: "GeometryCollection", geometries: [] }), "GeometryCollection:0");

  // Point & bbox
  const pt1 = { type: "Point", coordinates: [-81.0, 34.0] };
  const pt2 = { type: "Point", coordinates: [-81.5, 34.0] };
  const ptBbox = { type: "Point", coordinates: [-81.0, 34.0], bbox: [-82, 33, -80, 35] };
  assert.notEqual(summarizeGeometry(pt1), summarizeGeometry(pt2));
  assert.notEqual(summarizeGeometry(pt1), summarizeGeometry(ptBbox));

  // LineString & MultiLineString
  const line1 = {
    type: "LineString",
    coordinates: [
      [-80, 30],
      [-79, 31],
      [-78, 32]
    ]
  };
  const line2 = {
    type: "LineString",
    coordinates: [
      [-80, 30],
      [-79, 31.5],
      [-78, 32]
    ]
  };
  assert.notEqual(summarizeGeometry(line1), summarizeGeometry(line2));

  const mline1 = {
    type: "MultiLineString",
    coordinates: [
      [
        [-80, 30],
        [-79, 31]
      ]
    ]
  };
  const mline2 = {
    type: "MultiLineString",
    coordinates: [
      [
        [-80, 30],
        [-79, 31]
      ],
      [
        [-78, 32],
        [-77, 33]
      ]
    ]
  };
  assert.notEqual(summarizeGeometry(mline1), summarizeGeometry(mline2));

  // Polygon: ring count change (hole added) & vertex count change
  const outer = [
    [-82, 33],
    [-80, 33],
    [-80, 35],
    [-82, 35],
    [-82, 33]
  ];
  const hole = [
    [-81.5, 33.5],
    [-80.5, 33.5],
    [-80.5, 34.5],
    [-81.5, 34.5],
    [-81.5, 33.5]
  ];
  const polyNoHole = { type: "Polygon", coordinates: [outer] };
  const polyWithHole = { type: "Polygon", coordinates: [outer, hole] };
  assert.notEqual(summarizeGeometry(polyNoHole), summarizeGeometry(polyWithHole));

  // MultiPolygon
  const mp1 = { type: "MultiPolygon", coordinates: [[outer]] };
  const mp2 = { type: "MultiPolygon", coordinates: [[outer], [hole]] };
  assert.notEqual(summarizeGeometry(mp1), summarizeGeometry(mp2));

  // GeometryCollection
  const gc1 = { type: "GeometryCollection", geometries: [pt1, line1] };
  const gc2 = { type: "GeometryCollection", geometries: [pt1, line2] };
  assert.notEqual(summarizeGeometry(gc1), summarizeGeometry(gc2));
});

test("computeAlertsFingerprint detects metadata updates and geometry edits while staying stable on identical payloads", () => {
  assert.equal(computeAlertsFingerprint([]), "[]");
  assert.equal(computeAlertsFingerprint(null), "[]");

  const base = makePolygonAlert("a1");
  const clone = structuredClone(base);
  assert.equal(
    computeAlertsFingerprint([base]),
    computeAlertsFingerprint([clone]),
    "identical payloads must produce identical fingerprints"
  );

  // Metadata edits
  const sevChanged = structuredClone(base);
  sevChanged.severity = "Extreme";
  assert.notEqual(
    computeAlertsFingerprint([base]),
    computeAlertsFingerprint([sevChanged]),
    "severity change must alter fingerprint"
  );

  const facChanged = structuredClone(base);
  facChanged.affectedFacilityIds = ["f1", "f2"];
  assert.notEqual(
    computeAlertsFingerprint([base]),
    computeAlertsFingerprint([facChanged]),
    "affectedFacilityIds change must alter fingerprint"
  );

  const telemChanged = structuredClone(base);
  telemChanged.telemetry = { value: 12.4, unit: "ft" };
  assert.notEqual(
    computeAlertsFingerprint([base]),
    computeAlertsFingerprint([telemChanged]),
    "telemetry change must alter fingerprint"
  );

  // Geometry edit: shifted sampled coordinate (midpoint vertex)
  const shifted = structuredClone(base);
  shifted.geometry.coordinates[0][2] = [-80.5, 34.5];
  assert.notEqual(
    computeAlertsFingerprint([base]),
    computeAlertsFingerprint([shifted]),
    "shifted sampled vertex must alter fingerprint"
  );

  // Geometry edit: changed vertex count
  const extraVertex = structuredClone(base);
  extraVertex.geometry.coordinates[0].splice(1, 0, [-81.0, 33.95]);
  assert.notEqual(
    computeAlertsFingerprint([base]),
    computeAlertsFingerprint([extraVertex]),
    "vertex count change must alter fingerprint"
  );

  // Geometry edit: changed ring count (hole ring added)
  const extraRing = structuredClone(base);
  extraRing.geometry.coordinates.push([
    [-81.05, 33.95],
    [-80.95, 33.95],
    [-80.95, 34.05],
    [-81.05, 33.95]
  ]);
  assert.notEqual(
    computeAlertsFingerprint([base]),
    computeAlertsFingerprint([extraRing]),
    "ring count change must alter fingerprint"
  );
});

test("computeTropicalFingerprint detects metadata, waypoint, and geometry updates across storms and disturbances", () => {
  assert.equal(computeTropicalFingerprint([]), "[]");
  assert.equal(computeTropicalFingerprint(null), "[]");

  const storm = {
    id: "al052026",
    name: "Hurricane Epsilon",
    isDisturbance: false,
    basin: "Atlantic",
    category: "Category 2",
    lat: 24.5,
    lon: -71.2,
    intensityMph: 105,
    speedMph: 14,
    headingDeg: 315,
    advisoryUrl: "https://www.nhc.noaa.gov/example",
    waypoints: [
      { lat: 25.0, lon: -72.0, time: "12H", stage: "H", maxWind: "110 mph" },
      { lat: 26.5, lon: -73.5, time: "24H", stage: "M", maxWind: "120 mph" }
    ],
    pastPoints: [{ lat: 23.0, lon: -69.5, time: "-12H", wind: "90 mph" }],
    coneGeometry: {
      type: "Polygon",
      coordinates: [
        [
          [-72, 24],
          [-70, 24],
          [-70, 27],
          [-74, 27],
          [-72, 24]
        ]
      ]
    },
    trackLine: {
      type: "LineString",
      coordinates: [
        [-71.2, 24.5],
        [-72.0, 25.0],
        [-73.5, 26.5]
      ]
    },
    pastTrackLine: {
      type: "LineString",
      coordinates: [
        [-69.5, 23.0],
        [-71.2, 24.5]
      ]
    },
    windRadii: [
      {
        speedKts: 34,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-72, 23.5],
              [-70, 23.5],
              [-70, 25.5],
              [-72, 25.5],
              [-72, 23.5]
            ]
          ]
        }
      }
    ]
  };
  const dist = makeDisturbance("dist-91L");

  const baseFp = computeTropicalFingerprint([storm, dist]);
  assert.equal(baseFp, computeTropicalFingerprint([structuredClone(storm), structuredClone(dist)]));

  // Metadata update
  const windUp = structuredClone(storm);
  windUp.intensityMph = 115;
  assert.notEqual(baseFp, computeTropicalFingerprint([windUp, dist]));

  // Waypoint update
  const wpChanged = structuredClone(storm);
  wpChanged.waypoints.push({ lat: 28.0, lon: -75.0, time: "36H", stage: "M", maxWind: "125 mph" });
  assert.notEqual(baseFp, computeTropicalFingerprint([wpChanged, dist]));

  // Cone geometry edit
  const coneChanged = structuredClone(storm);
  coneChanged.coneGeometry.coordinates[0][2] = [-69.2, 27.8];
  assert.notEqual(baseFp, computeTropicalFingerprint([coneChanged, dist]));

  // Wind radii geometry edit
  const radiiChanged = structuredClone(storm);
  radiiChanged.windRadii[0].geometry.coordinates[0][2] = [-69.0, 26.0];
  assert.notEqual(baseFp, computeTropicalFingerprint([radiiChanged, dist]));

  // Disturbance geometry edit
  const distChanged = structuredClone(dist);
  distChanged.geometry.coordinates[0][2] = [-57.0, 23.0];
  assert.notEqual(baseFp, computeTropicalFingerprint([storm, distChanged]));
});

test("computeAlertsFingerprint keeps fingerprint byte size bounded and constant across 32..128 vertices at 200 alerts", () => {
  const alerts32 = makeBenchAlerts(200, 32);
  const alerts128 = makeBenchAlerts(200, 128);

  const legacy128Bytes = Buffer.byteLength(legacyAlertsFingerprint(alerts128), "utf8");
  const opt32Bytes = Buffer.byteLength(computeAlertsFingerprint(alerts32), "utf8");
  const opt128Bytes = Buffer.byteLength(computeAlertsFingerprint(alerts128), "utf8");

  // O(1) geometry summary must keep fingerprint size nearly constant across 4x vertex growth
  assert.ok(
    opt128Bytes < legacy128Bytes * 0.25,
    `expected >4x smaller fingerprint, got ${opt128Bytes} vs ${legacy128Bytes}`
  );
  assert.ok(
    Math.abs(opt128Bytes - opt32Bytes) / opt32Bytes < 0.05,
    "fingerprint size should stay constant across 32..128 vertices"
  );
});
