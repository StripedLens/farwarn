// web/tests/layer_dock.test.js
// Regression tests for split-action icon rail, standardized flyout master switches,
// direct provider filter jumps, alert filter persistence copy, and mobile map click handling.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const MAP_JS_PATH = path.join(ROOT, "web", "src", "map", "map.js");
const STYLE_CSS_PATH = path.join(ROOT, "web", "style.css");

// ---------------------------------------------------------------------------
// Minimal DOM & Leaflet mocks to run renderLayerDock() and toggleMapLayer()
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
  toggle(c, force) {
    const next = force !== undefined ? Boolean(force) : !this._set.has(c);
    if (next) this._set.add(c);
    else this._set.delete(c);
    return next;
  }
}

function createMockElement(id = "", tagName = "div") {
  return {
    id,
    tagName: tagName.toUpperCase(),
    classList: new MockClassList(),
    style: {
      setProperty(k, v) {
        this[k] = v;
      }
    },
    checked: false,
    disabled: false,
    innerHTML: "",
    textContent: "",
    offsetHeight: 240,
    offsetWidth: 320,
    getBoundingClientRect: () => ({ top: 120, right: 76, left: 0, height: 44, width: 22 }),
    querySelector: () => null,
    querySelectorAll: () => []
  };
}

function setupMockEnv(zoom = 5, innerWidth = 1280) {
  const elements = new Map();
  const storage = new Map();
  const addedLayers = new Set();

  const dockContainer = createMockElement("map-layer-dock");
  elements.set("map-layer-dock", dockContainer);

  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  };

  globalThis.window = {
    innerWidth,
    innerHeight: 800,
    location: { origin: "http://127.0.0.1:8787", hostname: "127.0.0.1", pathname: "/" },
    addEventListener: () => {}
  };

  globalThis.document = {
    getElementById: (id) => elements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };

  globalThis.requestAnimationFrame = (cb) => cb();

  const mockMap = {
    getZoom: () => zoom,
    hasLayer: (grp) => addedLayers.has(grp),
    addLayer: (grp) => addedLayers.add(grp),
    removeLayer: (grp) => addedLayers.delete(grp)
  };

  return { elements, storage, addedLayers, dockContainer, mockMap };
}

test("CSS defines 76px .layer-dock-rail and >=24px .rail-split-action target", () => {
  const css = fs.readFileSync(STYLE_CSS_PATH, "utf8");
  const railBlock = css.match(/\.layer-dock-rail\s*\{[^}]+\}/);
  assert.ok(railBlock, ".layer-dock-rail rule should exist");
  assert.match(railBlock[0], /width:\s*76px;/, ".layer-dock-rail should be 76px wide");

  const actionBlock = css.match(/\.rail-split-action\s*\{[^}]+\}/);
  assert.ok(actionBlock, ".rail-split-action rule should exist");
  assert.match(
    actionBlock[0],
    /width:\s*var\(--control-min-pointer-target\);/,
    ".rail-split-action should use var(--control-min-pointer-target) (24px) width"
  );
  assert.match(
    actionBlock[0],
    /min-width:\s*var\(--control-min-pointer-target\);/,
    ".rail-split-action should enforce min-width: var(--control-min-pointer-target)"
  );
});

test("renderLayerDock icon-rail renders split-action toggles for all 15 layers, 5 master-switch flyouts, 5 filter jumps, and removes orphaned flyouts", async () => {
  const { dockContainer, mockMap } = setupMockEnv(6, 1280);
  const { state } = await import("../src/core/state.js");
  const { renderLayerDock } = await import("../src/map/map.js");

  state.mapInstance = mockMap;
  state.layerDockMode = "icon-rail";
  state.mobileLayerSheetOpen = false;
  state.layerGroups = {
    facilities: { id: "facilities" },
    severe: { id: "severe" },
    pastTornadoes: { id: "pastTornadoes" },
    earthquake: { id: "earthquake" },
    wildfire: { id: "wildfire" },
    thermalHotspots: { id: "thermalHotspots" },
    river: { id: "river" },
    wpc: { id: "wpc" },
    flights: { id: "flights" },
    radar: { id: "radar" },
    tropicalStorms: { id: "tropicalStorms" },
    tropicalDisturbances: { id: "tropicalDisturbances" },
    tides: { id: "tides" },
    buoy: { id: "buoy", clearLayers: () => {} },
    viewportAlerts: { id: "viewportAlerts" },
    spaghetti: { id: "spaghetti" }
  };

  renderLayerDock();
  const html = dockContainer.innerHTML;

  // All 15 map layers wire their primary button to toggleMapLayer('<key>')
  const all15Layers = [
    "facilities",
    "viewportAlerts",
    "severe",
    "pastTornadoes",
    "earthquakes",
    "wildfires",
    "thermalHotspots",
    "rivers",
    "wpc",
    "flights",
    "radar",
    "tropical",
    "disturbances",
    "tides",
    "buoys"
  ];
  for (const key of all15Layers) {
    assert.ok(
      html.includes(`id="rail-btn-${key}"`) &&
        html.includes(`data-click-action="toggleMapLayer" data-action-arg="${key}"`),
      `Expected collapsed rail to wire ${key} primary button to toggleMapLayer('${key}')`
    );
  }

  // Standalone rail-btn for buoys (not a split filter item)
  assert.match(
    html,
    /<button type="button" class="rail-btn\s*" id="rail-btn-buoys" data-click-action="toggleMapLayer" data-action-arg="buoys" title="Toggle Ocean Buoys \(NDBC\)"><span class="rail-btn-icon"><svg class="ui-icon"[^>]*>[\s\S]*?<\/svg><\/span><span class="rail-btn-label">Buoys<\/span><\/button>/,
    "Expected buoys to render as a standalone rail-btn toggling Ocean Buoys (NDBC) with a monochrome SVG icon"
  );

  // Split flyout item for map-only tides
  assert.ok(
    html.includes('id="rail-btn-tides"') &&
      html.includes('title="Toggle Coastal Tides (CO-OPS · Map Only)"') &&
      html.includes('title="Coastal Tides (CO-OPS · Map Only) Info"'),
    "Expected tides to render as a split flyout item in collapsed icon-rail mode"
  );

  // 8 configurable/map-only layers wire right secondary button to toggleDockFlyout
  const flyoutLayers = [
    "facilities",
    "pastTornadoes",
    "earthquakes",
    "thermalHotspots",
    "rivers",
    "tides",
    "radar",
    "tropical"
  ];
  for (const key of flyoutLayers) {
    assert.ok(
      html.includes(`data-click-action="toggleDockFlyout" data-action-arg="${key}"`),
      `Expected ${key} secondary button to call toggleDockFlyout('${key}', this)`
    );
    assert.ok(html.includes(`id="flyout-${key}"`), `Expected #flyout-${key} to be present`);
    assert.ok(
      html.includes(`id="flyout-toggle-${key}"`),
      `Expected #flyout-${key} to include master toggle #flyout-toggle-${key}`
    );
  }

  // 3 hazard-filter layers wire right secondary button directly to openAlertFiltersForProvider
  const filterJumps = [
    ["severe", "nws"],
    ["wildfires", "nifc"],
    ["wpc", "wpc"]
  ];
  for (const [key, provider] of filterJumps) {
    assert.ok(
      html.includes(`data-click-action="openAlertFiltersForProvider" data-action-arg="${provider}"`),
      `Expected ${key} secondary button to call openAlertFiltersForProvider('${provider}', this)`
    );
    assert.ok(!html.includes(`id="flyout-${key}"`), `Expected stub flyout #flyout-${key} to be removed`);
  }

  // Orphaned flyout popovers must not be rendered
  assert.ok(!html.includes('id="flyout-basemap"'), "Expected orphaned #flyout-basemap to be removed");
  assert.ok(!html.includes('id="flyout-buoys"'), "Expected non-existent #flyout-buoys to remain absent");

  // Alert filter persistence subtitle
  assert.ok(
    html.includes("Saved to this browser &bull; Reset restores Settings defaults"),
    "Expected #flyout-alert-filters subtitle to reflect browser persistence"
  );
  assert.ok(!html.includes("Reverts on reload"), "Old inaccurate subtitle should be removed");

  // viewportAlerts remains disabled below zoom 8
  assert.match(
    html,
    /class="rail-btn\s+disabled"\s+id="rail-btn-viewportAlerts"/,
    "viewportAlerts rail button should stay disabled below zoom 8"
  );
});

test("drawer mode wires valid hazard rows to openAlertFiltersForProvider and rivers to toggleDockFlyout", async () => {
  const { dockContainer, mockMap } = setupMockEnv(8, 1280);
  const { state } = await import("../src/core/state.js");
  const { renderLayerDock } = await import("../src/map/map.js");

  state.mapInstance = mockMap;
  state.layerDockMode = "drawer";
  renderLayerDock();
  const html = dockContainer.innerHTML;

  for (const provider of ["nws", "nifc", "wpc"]) {
    assert.ok(
      html.includes(
        `<button type="button" class="btn-reset dock-layer-trigger" data-click-action="openAlertFiltersForProvider" data-action-arg="${provider}" aria-expanded="false" aria-controls="flyout-alert-filters">`
      ),
      `Expected drawer row trigger for provider '${provider}' to call openAlertFiltersForProvider`
    );
  }

  // Ocean Buoys drawer row should be a plain toggle row without has-flyout, chevron, or toggleDockFlyout
  assert.ok(
    html.includes(
      '<button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleMapLayer" data-action-arg="buoys">'
    ),
    "Expected Ocean Buoys drawer row trigger to wire directly to toggleMapLayer('buoys')"
  );
  assert.ok(
    !html.includes('data-click-action="toggleDockFlyout" data-action-arg="buoys"'),
    "Ocean Buoys drawer row should not wire to toggleDockFlyout('buoys')"
  );
  const buoysRowMatch = html.match(
    /<div class="dock-layer-row">\s*<button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleMapLayer" data-action-arg="buoys">[\s\S]*?<\/label>\s*<\/div>/
  );
  assert.ok(buoysRowMatch, "Expected Ocean Buoys drawer row markup to be present");
  assert.ok(!buoysRowMatch[0].includes("has-flyout"), "Ocean Buoys drawer row should not have has-flyout class");
  assert.ok(!buoysRowMatch[0].includes("dock-layer-chevron"), "Ocean Buoys drawer row should not render a chevron");

  // Orphaned flyouts are also absent in drawer mode
  assert.ok(!html.includes('id="flyout-basemap"'), "Expected orphaned #flyout-basemap to be removed in drawer mode");
  assert.ok(html.includes('id="flyout-tides"'), "Expected map-only #flyout-tides to be rendered in drawer mode");
  assert.ok(
    html.includes(
      `<button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="tides" aria-expanded="false" aria-controls="flyout-tides">`
    ),
    "Expected tides drawer row trigger to open the map-only coastal tides flyout"
  );
  assert.ok(
    !html.includes('data-click-action="openAlertFiltersForProvider" data-action-arg="tides"'),
    "openAlertFiltersForProvider('tides') jump should be removed"
  );
  assert.ok(
    html.includes(
      `<button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="rivers" aria-expanded="false" aria-controls="flyout-rivers">`
    ),
    "Expected rivers drawer row trigger to open the map-only river gauges flyout"
  );
  assert.ok(
    !html.includes('data-click-action="openAlertFiltersForProvider" data-action-arg="rivers"'),
    "Broken openAlertFiltersForProvider('rivers') jump should be removed"
  );
  assert.ok(
    !html.includes('data-click-action="openAlertFiltersForProvider" data-action-arg="usgs"'),
    "Broken openAlertFiltersForProvider('usgs') jump should be removed"
  );
});

test("toggleMapLayer synchronizes flyout-toggle-<key>, drawer-toggle-<key>, and rail-btn-<key> active highlight", async () => {
  const { elements, mockMap } = setupMockEnv(8, 1280);
  const { state } = await import("../src/core/state.js");
  const { toggleMapLayer } = await import("../src/map/map.js");

  state.mapInstance = mockMap;
  const radarGroup = { id: "radar" };
  const thermalHotspotsGroup = { id: "thermalHotspots" };
  const tidesGroup = { id: "tides" };
  const buoyGroup = { id: "buoy", clearLayers: () => {} };
  state.layerGroups.radar = radarGroup;
  state.layerGroups.thermalHotspots = thermalHotspotsGroup;
  state.layerGroups.tides = tidesGroup;
  state.layerGroups.buoy = buoyGroup;

  const railPill = createMockElement("rail-btn-radar");
  const flyoutSwitch = createMockElement("flyout-toggle-radar", "input");
  const drawerSwitch = createMockElement("drawer-toggle-radar", "input");
  elements.set("rail-btn-radar", railPill);
  elements.set("flyout-toggle-radar", flyoutSwitch);
  elements.set("drawer-toggle-radar", drawerSwitch);

  toggleMapLayer("radar", true);
  assert.equal(flyoutSwitch.checked, true);
  assert.equal(drawerSwitch.checked, true);
  assert.equal(railPill.classList.contains("active"), true);
  assert.equal(state.radarEnabled, true);

  toggleMapLayer("radar", false);
  assert.equal(flyoutSwitch.checked, false);
  assert.equal(drawerSwitch.checked, false);
  assert.equal(railPill.classList.contains("active"), false);
  assert.equal(state.radarEnabled, false);

  // Verify thermalHotspots, tides, and buoys synchronization across flyout/drawer toggles and rail buttons
  for (const key of ["thermalHotspots", "tides", "buoys"]) {
    const railEl = createMockElement(`rail-btn-${key}`);
    const drawerEl = createMockElement(`drawer-toggle-${key}`, "input");
    const flyoutEl = key === "buoys" ? null : createMockElement(`flyout-toggle-${key}`, "input");
    elements.set(`rail-btn-${key}`, railEl);
    elements.set(`drawer-toggle-${key}`, drawerEl);
    if (flyoutEl) elements.set(`flyout-toggle-${key}`, flyoutEl);

    toggleMapLayer(key, true);
    assert.equal(drawerEl.checked, true, `Expected #drawer-toggle-${key} to be checked when enabled`);
    if (flyoutEl) {
      assert.equal(flyoutEl.checked, true, `Expected #flyout-toggle-${key} to be checked when enabled`);
    }
    assert.equal(railEl.classList.contains("active"), true, `Expected #rail-btn-${key} to be active when enabled`);

    toggleMapLayer(key, false);
    assert.equal(drawerEl.checked, false, `Expected #drawer-toggle-${key} to be unchecked when disabled`);
    if (flyoutEl) {
      assert.equal(flyoutEl.checked, false, `Expected #flyout-toggle-${key} to be unchecked when disabled`);
    }
    assert.equal(railEl.classList.contains("active"), false, `Expected #rail-btn-${key} to be inactive when disabled`);
  }
});

test("mobile map click closes mobile sheet without overwriting saved desktop layer_dock_mode", () => {
  const src = fs.readFileSync(MAP_JS_PATH, "utf8").replace(/\r\n/g, "\n");
  assert.ok(
    !src.includes('if (window.innerWidth <= 768 && state.layerDockMode === "drawer")'),
    "Mobile map click should not call setLayerDockMode('icon-rail')"
  );
  assert.ok(
    src.includes("if (isMobileViewport() && state.mobileLayerSheetOpen) {\n      toggleMobileLayerSheet(false);"),
    "Mobile map click should call toggleMobileLayerSheet(false)"
  );
});

test("all nine flyouts include Back and Close controls and mobile sheet renders flyouts inline", async () => {
  const { elements, dockContainer, mockMap } = setupMockEnv(8, 390);
  const { state } = await import("../src/core/state.js");
  const { renderLayerDock, toggleDockFlyout, hideFlyouts } = await import("../src/map/map.js");

  state.mapInstance = mockMap;
  state.mobileLayerSheetOpen = true;
  renderLayerDock();

  const html = dockContainer.innerHTML;
  assert.ok(
    html.includes('<div class="mobile-sheet-drilldown-host">'),
    "Mobile sheet should host flyouts inline inside #mobile-layer-sheet"
  );

  const activeFlyouts = [
    "alert-filters",
    "radar",
    "tropical",
    "facilities",
    "thermalHotspots",
    "rivers",
    "tides",
    "earthquakes",
    "pastTornadoes"
  ];
  const renderedFlyoutMatches = [...html.matchAll(/<div\s+id="flyout-([^"]+)"\s+class="dock-flyout-popover"/g)];
  const renderedFlyoutKeys = renderedFlyoutMatches.map((m) => m[1]);
  assert.deepEqual(
    [...renderedFlyoutKeys].sort(),
    [...activeFlyouts].sort(),
    "Expected activeFlyouts to cover every rendered .dock-flyout-popover"
  );

  for (let i = 0; i < renderedFlyoutMatches.length; i++) {
    const match = renderedFlyoutMatches[i];
    const key = match[1];
    const startIdx = match.index;
    const endIdx = i + 1 < renderedFlyoutMatches.length ? renderedFlyoutMatches[i + 1].index : html.length;
    const slice = html.slice(startIdx, endIdx);
    assert.match(
      slice,
      /class="[^"]*\bdock-flyout-header\b[^"]*"/,
      `Expected #flyout-${key} to use standard .dock-flyout-header`
    );
    assert.ok(
      slice.includes('data-click-action="hideFlyouts"'),
      `Expected #flyout-${key} to include Back button wired to hideFlyouts`
    );
    assert.ok(
      slice.includes('data-click-action="closeDockFlyout"'),
      `Expected #flyout-${key} to include Close button wired to closeDockFlyout`
    );
  }

  // Simulate inline drill-down toggle & back return on mobile
  const sheet = createMockElement("mobile-layer-sheet");
  const radarFlyout = createMockElement("flyout-radar");
  elements.set("mobile-layer-sheet", sheet);
  elements.set("flyout-radar", radarFlyout);
  globalThis.document.querySelectorAll = (sel) => (sel === ".dock-flyout-popover" ? [radarFlyout] : []);

  toggleDockFlyout("radar");
  assert.equal(state.activeFlyout, "radar");
  assert.equal(sheet.classList.contains("drilldown-active"), true);
  assert.equal(radarFlyout.classList.contains("open"), true);

  hideFlyouts();
  assert.equal(state.activeFlyout, null);
  assert.equal(sheet.classList.contains("drilldown-active"), false);
  assert.equal(radarFlyout.classList.contains("open"), false);
  assert.equal(state.mobileLayerSheetOpen, true, "Returning from drill-down must keep mobile sheet open");
});

test("desktop toggleDockFlyout clears outer dock edge, search bar, attribution, and footer", async () => {
  const { elements, mockMap } = setupMockEnv(8, 1280);
  const { state } = await import("../src/core/state.js");
  const { toggleDockFlyout, hideFlyouts } = await import("../src/map/map.js");

  state.mapInstance = mockMap;
  state.layerDockMode = "drawer";

  const mapEl = createMockElement("map-container");
  mapEl.getBoundingClientRect = () => ({ top: 52, left: 0, right: 900, bottom: 766, width: 900, height: 714 });
  const searchEl = createMockElement("map-top-search-wrapper");
  searchEl.getBoundingClientRect = () => ({ top: 64, left: 292, right: 330, bottom: 102, width: 38, height: 38 });
  const footerEl = createMockElement("app-footer");
  footerEl.getBoundingClientRect = () => ({ top: 766, left: 0, right: 1280, bottom: 800, width: 1280, height: 34 });
  const attrEl = createMockElement("attr");
  attrEl.getBoundingClientRect = () => ({ top: 744, left: 700, right: 900, bottom: 766, width: 200, height: 22 });
  const drawerEl = createMockElement("drawer");
  drawerEl.getBoundingClientRect = () => ({ top: 52, left: 0, right: 280, bottom: 766, width: 280, height: 714 });
  const flyout = createMockElement("flyout-facilities");
  flyout.offsetWidth = 310;
  flyout.offsetHeight = 320;
  const triggerEl = createMockElement("trigger");
  triggerEl.getBoundingClientRect = () => ({ top: 80, left: 12, right: 267, bottom: 112, width: 255, height: 32 });

  elements.set("map-container", mapEl);
  elements.set("map-top-search-wrapper", searchEl);
  elements.set("app-footer", footerEl);
  elements.set("flyout-facilities", flyout);
  globalThis.document.querySelector = (sel) => {
    if (sel.includes("layer-dock-drawer")) return drawerEl;
    if (sel.includes("leaflet-control-attribution")) return attrEl;
    return null;
  };
  globalThis.document.querySelectorAll = (sel) => (sel === ".dock-flyout-popover" ? [flyout] : []);

  toggleDockFlyout("facilities", triggerEl);
  const leftPx = Number.parseFloat(flyout.style.left);
  const topPx = Number.parseFloat(flyout.style.top);
  const maxHeightPx = Number.parseFloat(flyout.style.maxHeight);

  assert.ok(leftPx >= 292, `Desktop flyout left (${leftPx}px) must clear 280px drawer by >=12px`);
  assert.ok(topPx >= 112, `Desktop flyout top (${topPx}px) must clear top search bar`);
  assert.ok(
    topPx + Math.min(flyout.offsetHeight, maxHeightPx) <= 734,
    "Desktop flyout must clear attribution & footer"
  );
  hideFlyouts();
});

test("toggleMapLayer updates #layer-dock-badge text with live active layer count", async () => {
  const { elements, mockMap } = setupMockEnv(9, 1280);
  const { state } = await import("../src/core/state.js");
  const { toggleMapLayer } = await import("../src/map/map.js");

  state.mapInstance = mockMap;
  state.layerGroups = {
    radar: { id: "radar" },
    severe: { id: "severe" },
    viewportAlerts: { id: "viewportAlerts" }
  };
  state.viewportAlertsUserEnabled = false;

  const badge = createMockElement("layer-dock-badge", "span");
  badge.textContent = "0 active";
  elements.set("layer-dock-badge", badge);

  toggleMapLayer("radar", true);
  assert.equal(badge.textContent, "1 active");

  toggleMapLayer("severe", true);
  assert.equal(badge.textContent, "2 active");

  toggleMapLayer("radar", false);
  assert.equal(badge.textContent, "1 active");
});

test("openAlertFiltersForProvider and syncAllMapFilterCheckboxes use data-click-action selectors", async () => {
  const { elements, mockMap } = setupMockEnv(8, 1280);
  const { state } = await import("../src/core/state.js");
  const { openAlertFiltersForProvider, syncAllMapFilterCheckboxes } = await import("../src/map/map.js");

  state.mapInstance = mockMap;
  state.activeFlyout = null;
  state.systemConfig = {
    feeds: { nws: { enabled: false } }
  };

  const flyout = createMockElement("flyout-alert-filters");
  elements.set("flyout-alert-filters", flyout);

  const anchorRow = createMockElement("drawer-alert-filters-row");
  let queriedAnchorSelector = null;
  globalThis.document.querySelector = (sel) => {
    if (sel.includes('data-click-action="toggleDockFlyout"') && sel.includes('data-action-arg="alert-filters"')) {
      queriedAnchorSelector = sel;
      return anchorRow;
    }
    return null;
  };

  openAlertFiltersForProvider("nws");
  assert.match(queriedAnchorSelector, /data-click-action="toggleDockFlyout"/);
  assert.match(queriedAnchorSelector, /data-action-arg="alert-filters"/);
  assert.equal(flyout.classList.contains("open"), true);

  // Verify syncAllMapFilterCheckboxes finds button[data-click-action="setAllMapAlertTypesForProvider"] and appends muted badge
  const createdBadges = [];
  const headerSpan = {
    querySelector: () => null,
    appendChild(child) {
      createdBadges.push(child);
    }
  };
  const allBtn = {
    dataset: { clickAction: "setAllMapAlertTypesForProvider", actionArg: "nws" },
    getAttribute(name) {
      return name === "data-action-arg" ? "nws" : null;
    },
    disabled: true,
    style: {}
  };
  const providerBlock = {
    querySelector(sel) {
      if (sel === 'button[data-click-action="setAllMapAlertTypesForProvider"]') return allBtn;
      if (sel === "span") return headerSpan;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === "button") return [allBtn];
      return [];
    }
  };

  globalThis.document.createElement = (tag) => ({
    tagName: tag.toUpperCase(),
    className: "",
    style: { cssText: "" },
    title: "",
    textContent: ""
  });
  globalThis.document.querySelectorAll = (sel) => {
    if (sel === ".map-filter-provider-block") return [providerBlock];
    return [];
  };

  syncAllMapFilterCheckboxes();
  assert.equal(allBtn.disabled, false);
  assert.equal(createdBadges.length, 1);
  assert.equal(createdBadges[0].className, "endpoint-muted-badge");
  assert.match(createdBadges[0].textContent, /Alerts Muted/);
});

test("flight panel renders 10s auto-refresh without inline handlers, toggles no-arg autoRefresh, and syncs Match: ANY/ALL on fast path", async () => {
  const { elements, mockMap } = setupMockEnv(9, 1280);
  const { state } = await import("../src/core/state.js");
  const { updateFlightPanelUI, toggleFlightAutoRefresh, toggleFlightMatchMode } = await import(
    "../src/radar/flights.js"
  );

  const flightsGroup = { id: "flights" };
  state.mapInstance = mockMap;
  state.layerGroups.flights = flightsGroup;
  mockMap.addLayer(flightsGroup);

  const fState = state.flights;
  fState.boxCollapsed = false;
  fState.autoRefresh = false;
  fState.matchMode = "or";
  fState.rawCount = 0;
  fState.allFlights = [];
  fState.searchChips = [];
  fState.textFilter = "";
  fState.error = null;

  const matchBtn = createMockElement("match-btn", "button");
  matchBtn.textContent = "Match: ANY (OR)";
  const panel = createMockElement("flight-radar-panel");
  let existingBody = null;
  panel.querySelector = (sel) => {
    if (sel === ".flight-panel-body") return existingBody;
    if (sel === ".flight-match-mode-btn") return matchBtn;
    return null;
  };
  elements.set("flight-radar-panel", panel);

  // Initial full render
  updateFlightPanelUI();
  assert.match(panel.innerHTML, /⏱️ 10s/);
  assert.doesNotMatch(panel.innerHTML, /⏱️ 6s/);
  assert.match(panel.innerHTML, /data-click-action="toggleFlightAutoRefresh"/);
  assert.doesNotMatch(panel.innerHTML, /\bon(?:click|change|input|keydown)=/i);

  // No-arg toggleFlightAutoRefresh inverts autoRefresh cleanly
  toggleFlightAutoRefresh();
  assert.equal(fState.autoRefresh, true);
  toggleFlightAutoRefresh();
  assert.equal(fState.autoRefresh, false);

  // Fast-path updater syncs Match: ANY (OR) <-> Match: ALL (AND)
  existingBody = createMockElement("flight-panel-body");
  toggleFlightMatchMode();
  assert.equal(fState.matchMode, "and");
  assert.equal(matchBtn.textContent, "Match: ALL (AND)");

  toggleFlightMatchMode();
  assert.equal(fState.matchMode, "or");
  assert.equal(matchBtn.textContent, "Match: ANY (OR)");
});

function createNavMockElement(id = "", attrs = {}) {
  const listeners = new Map();
  const attrMap = new Map(Object.entries(attrs));
  const scrollIntoViewCalls = [];
  const scrollToCalls = [];
  return {
    id,
    hidden: false,
    focused: false,
    scrollLeft: 0,
    clientWidth: 366,
    scrollWidth: 460,
    style: {},
    classList: new MockClassList(attrs.class || ""),
    scrollIntoViewCalls,
    scrollToCalls,
    getAttribute(k) {
      return attrMap.has(k) ? attrMap.get(k) : null;
    },
    setAttribute(k, v) {
      attrMap.set(k, String(v));
    },
    removeAttribute(k) {
      attrMap.delete(k);
    },
    addEventListener(type, fn, opts) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({ fn, opts });
    },
    hasListener(type) {
      return (listeners.get(type) || []).length > 0;
    },
    getListeners(type) {
      return listeners.get(type) || [];
    },
    dispatch(type, event = {}) {
      for (const entry of listeners.get(type) || []) {
        entry.fn(event);
      }
    },
    scrollIntoView(opts) {
      scrollIntoViewCalls.push(opts);
    },
    scrollTo(opts) {
      scrollToCalls.push(opts);
      if (opts && typeof opts.left === "number") {
        this.scrollLeft = opts.left;
      }
    },
    focus() {
      this.focused = true;
    },
    querySelector() {
      return null;
    }
  };
}

function setupMobileNavTestEnv(innerWidth = 390, { reducedMotion = false, includeHealth = false } = {}) {
  const views = includeHealth
    ? ["view-map", "view-groups", "view-users", "view-history", "view-health", "view-settings"]
    : ["view-map", "view-groups", "view-users", "view-history", "view-settings"];
  const navTabs = views.map((v, i) => {
    const cls = v === "view-health" ? "nav-tab admin-only" : i === 0 ? "nav-tab active" : "nav-tab";
    return createNavMockElement(`tab-${v}`, { "data-view": v, class: cls });
  });
  const drawerItems = views.map((v, i) =>
    createNavMockElement(`drawer-${v}`, {
      "data-view": v,
      class: i === 0 ? "mobile-nav-item active" : "mobile-nav-item"
    })
  );
  const panels = views.map((v, i) => createNavMockElement(v, { class: i === 0 ? "view-panel active" : "view-panel" }));

  const btnToggle = createNavMockElement("btn-toggle-layer-dock", {
    "aria-expanded": "false",
    "aria-controls": "map-layer-dock"
  });
  const drawer = createNavMockElement("mobile-nav-drawer", { "aria-hidden": "true" });
  const backdrop = createNavMockElement("mobile-nav-backdrop", { "aria-hidden": "true" });
  const closeBtn = createNavMockElement("btn-close-mobile-nav-drawer");
  const navShell = createNavMockElement("nav-scroll-shell");
  const primaryNav = createNavMockElement("primary-nav");

  const byId = new Map([
    ["btn-toggle-layer-dock", btnToggle],
    ["mobile-nav-drawer", drawer],
    ["mobile-nav-backdrop", backdrop],
    ["btn-close-mobile-nav-drawer", closeBtn],
    ["nav-scroll-shell", navShell],
    ["primary-nav", primaryNav],
    ...panels.map((p) => [p.id, p])
  ]);

  const docListeners = new Map();
  let mobileLayerSheetOpenCalls = 0;
  let desktopDockToggleCalls = 0;

  globalThis.window = {
    innerWidth,
    innerHeight: 844,
    location: new URL("http://127.0.0.1:8787/?tab=map"),
    history: {
      replaceState: () => {},
      pushState: () => {}
    },
    matchMedia: (query) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? reducedMotion : false
    }),
    addEventListener: () => {},
    toggleMobileLayerSheet: (val) => {
      if (val !== false) mobileLayerSheetOpenCalls += 1;
    },
    toggleLayerDockMode: () => {
      desktopDockToggleCalls += 1;
    }
  };

  globalThis.document = {
    getElementById: (id) => byId.get(id) || null,
    querySelector: (sel) => {
      const tabMatch = sel.match(/^\.nav-tab\[data-view="([^"]+)"\]$/);
      if (tabMatch) return navTabs.find((t) => t.getAttribute("data-view") === tabMatch[1]) || null;
      if (sel === ".view-panel.active") return panels.find((p) => p.classList.contains("active")) || null;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === ".nav-tab") return navTabs;
      if (sel === ".mobile-nav-item") return drawerItems;
      if (sel === ".view-panel") return panels;
      return [];
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of docListeners.get(type) || []) {
        fn(event);
      }
    }
  };

  return {
    btnToggle,
    drawer,
    backdrop,
    navShell,
    primaryNav,
    navTabs,
    getTab: (view) => navTabs.find((t) => t.getAttribute("data-view") === view) || null,
    getMobileLayerSheetOpenCalls: () => mobileLayerSheetOpenCalls,
    getDesktopDockToggleCalls: () => desktopDockToggleCalls
  };
}

test("Mobile nav drawer (<=900px) toggles via #btn-toggle-layer-dock with scroll cues and desktop hides toggle off view-map", async () => {
  const html = fs.readFileSync(path.join(ROOT, "web", "index.html"), "utf8");
  const css = fs.readFileSync(STYLE_CSS_PATH, "utf8");

  assert.ok(html.includes('id="nav-scroll-shell"'), "Expected #nav-scroll-shell wrapper");
  assert.ok(html.includes('id="nav-scroll-cue-right"'), "Expected right scroll indicator cue");
  assert.ok(html.includes('id="mobile-nav-drawer"'), "Expected #mobile-nav-drawer");
  assert.ok(html.includes('id="mobile-nav-backdrop"'), "Expected #mobile-nav-backdrop");
  assert.ok(css.includes(".nav-scroll-shell::before"), "Expected left edge fade mask in CSS");
  assert.ok(css.includes(".nav-scroll-cue-right"), "Expected right scroll cue style in CSS");
  assert.match(
    css,
    /@media\s*\(max-width:\s*900px\)\s*\{[\s\S]*?header\s+nav\s*\{[^}]*scroll-padding-left:\s*32px;[^}]*scroll-padding-right:\s*48px;/,
    "Expected mobile header nav to define scroll-padding-left: 32px and scroll-padding-right: 48px"
  );

  const mobileEnv = setupMobileNavTestEnv(390);
  const { state } = await import("../src/core/state.js");
  state.mapInstance = null;
  const { initNav, toggleHeaderMenu, closeMobileNavDrawer, activateTab, syncHeaderMenuButton } = await import(
    "../src/core/nav.js"
  );

  initNav();
  assert.equal(mobileEnv.btnToggle.hidden, false);
  assert.equal(mobileEnv.btnToggle.getAttribute("aria-controls"), "mobile-nav-drawer");
  assert.equal(mobileEnv.navShell.classList.contains("can-scroll-right"), true);
  assert.equal(
    mobileEnv.primaryNav.getListeners("scrollend").some((entry) => entry.opts?.passive === true),
    true,
    "initNav must register a passive scrollend listener on #primary-nav"
  );

  toggleHeaderMenu();
  assert.equal(mobileEnv.drawer.classList.contains("open"), true);
  assert.equal(mobileEnv.backdrop.classList.contains("open"), true);
  assert.equal(mobileEnv.btnToggle.getAttribute("aria-expanded"), "true");
  assert.equal(mobileEnv.getMobileLayerSheetOpenCalls(), 0, "Header menu must not open mobile map layer sheet");

  // Middle tabs center via inline: "center"
  activateTab("view-history", false);
  assert.equal(mobileEnv.drawer.classList.contains("open"), false, "Selecting tab should close mobile nav drawer");
  assert.equal(mobileEnv.btnToggle.hidden, false, "Header menu stays visible on mobile History tab");
  assert.deepEqual(mobileEnv.getTab("view-history").scrollIntoViewCalls.at(-1), {
    behavior: "smooth",
    block: "nearest",
    inline: "center"
  });

  // Rightmost visible tab scrolls #primary-nav to maxScrollLeft and sets .at-scroll-end
  activateTab("view-settings", false);
  assert.deepEqual(mobileEnv.primaryNav.scrollToCalls.at(-1), { left: 94, behavior: "smooth" });
  assert.equal(mobileEnv.primaryNav.scrollLeft, 94);
  assert.equal(mobileEnv.navShell.classList.contains("can-scroll-left"), true);
  assert.equal(mobileEnv.navShell.classList.contains("at-scroll-end"), true);

  // scrollend refreshes cues after scroll settles
  mobileEnv.primaryNav.scrollLeft = 40;
  mobileEnv.primaryNav.dispatch("scrollend");
  assert.equal(mobileEnv.navShell.classList.contains("can-scroll-left"), true);
  assert.equal(mobileEnv.navShell.classList.contains("can-scroll-right"), true);
  assert.equal(mobileEnv.navShell.classList.contains("at-scroll-end"), false);

  // Fallback timer refreshes cues when scrollend does not fire, and rapid switches replace pending timers
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const scheduled = [];
  const cleared = [];
  let nextTimerId = 100;
  globalThis.setTimeout = (fn, ms) => {
    const id = ++nextTimerId;
    scheduled.push({ id, fn, ms });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    cleared.push(id);
  };
  try {
    activateTab("view-users", false);
    const firstTimerId = scheduled.at(-1)?.id;
    activateTab("view-groups", false);
    assert.ok(cleared.includes(firstTimerId), "Rapid tab switch must cancel prior scroll cue fallback timer");
    mobileEnv.primaryNav.scrollLeft = 0;
    scheduled.at(-1).fn();
    assert.equal(mobileEnv.navShell.classList.contains("can-scroll-left"), false);
    assert.equal(mobileEnv.navShell.classList.contains("can-scroll-right"), true);
  } finally {
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  }

  // Respects prefers-reduced-motion and dynamically detects rightmost visible tab when trailing tab is hidden
  const reducedEnv = setupMobileNavTestEnv(390, { reducedMotion: true, includeHealth: true });
  state.currentUser = { role: "admin" };
  reducedEnv.getTab("view-settings").style.display = "none";
  activateTab("view-users", false);
  assert.deepEqual(reducedEnv.getTab("view-users").scrollIntoViewCalls.at(-1), {
    behavior: "instant",
    block: "nearest",
    inline: "center"
  });
  activateTab("view-health", false);
  assert.deepEqual(
    reducedEnv.primaryNav.scrollToCalls.at(-1),
    { left: 94, behavior: "instant" },
    "When Settings is hidden, Health is dynamically treated as the rightmost visible tab"
  );
  state.currentUser = null;
  closeMobileNavDrawer();

  // Desktop (>900px) hides #btn-toggle-layer-dock on non-map tabs
  const desktopEnv = setupMobileNavTestEnv(1280);
  syncHeaderMenuButton("view-map");
  assert.equal(desktopEnv.btnToggle.hidden, false);
  assert.equal(desktopEnv.btnToggle.style.display, "");
  toggleHeaderMenu();
  assert.equal(desktopEnv.getDesktopDockToggleCalls(), 1);

  for (const nonMapView of ["view-groups", "view-users", "view-history", "view-settings"]) {
    activateTab(nonMapView, false);
    assert.equal(desktopEnv.btnToggle.hidden, true, `Desktop toggle must hide on ${nonMapView}`);
    assert.equal(desktopEnv.btnToggle.style.display, "none");
  }
  activateTab("view-map", false);
  assert.equal(desktopEnv.btnToggle.hidden, false);
  assert.equal(desktopEnv.btnToggle.style.display, "");
});

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

test("Mobile nav browser layout keeps every active tab clear of left fade and #nav-scroll-cue-right at 390x844 and 414x896", async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin || typeof globalThis.WebSocket !== "function") {
    t.skip("Headless Chrome binary or WebSocket unavailable");
    return;
  }

  const webDir = path.join(ROOT, "web");
  const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2"
  };

  let currentRole = "admin";
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || "/").split("?")[0];
    const sendJson = (obj) => {
      const body = JSON.stringify(obj);
      res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
      res.end(body);
    };
    if (reqPath === "/api/auth/config") return sendJson({ authRequired: false, oauthEnabled: false });
    if (reqPath === "/api/me") {
      return sendJson({
        authenticated: true,
        user: { id: "u-1", email: "ops@farwarn.test", name: "Ops Lead", role: currentRole }
      });
    }
    if (reqPath === "/api/facilities") return sendJson([]);
    if (reqPath === "/api/alerts") return sendJson({ alerts: [], meta: { lastPoll: "2026-12-30T19:00:00Z" } });
    if (reqPath === "/api/groups") return sendJson({ groups: [] });
    if (reqPath === "/api/config") return sendJson({ quietHours: { enabled: false }, feeds: {} });
    if (reqPath === "/api/user/preferences") return sendJson({ preferences: {} });
    if (reqPath === "/api/users") return sendJson({ users: [] });
    if (reqPath === "/api/invites") return sendJson({ invites: [] });
    if (reqPath === "/api/history") return sendJson({ items: [], total: 0, page: 1, pageSize: 25 });
    if (reqPath === "/api/health") return sendJson({ status: "ok", feeds: {}, kv: {}, worker: {} });
    if (reqPath.startsWith("/api/")) return sendJson({});

    const rel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
    const filePath = path.resolve(webDir, rel);
    if (!filePath.startsWith(webDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "farwarn-nav-cdp-"));

  const chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank"
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let ws = null;
  try {
    const wsEndpoint = await new Promise((resolve, reject) => {
      let stderrBuf = "";
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for Chrome DevTools: ${stderrBuf}`)), 15000);
      chrome.stderr.on("data", (chunk) => {
        stderrBuf += chunk.toString();
        const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
      chrome.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited early (${code}): ${stderrBuf}`));
      });
    });

    const debugPort = new URL(wsEndpoint).port;
    const targetsRes = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((item) => item.type === "page");
    assert.ok(pageTarget?.webSocketDebuggerUrl, "Expected a Chrome page target");

    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    let cdpId = 0;
    const pending = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });

    const sendCdp = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++cdpId;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });

    const evalJs = async (expression) => {
      const res = await sendCdp("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      }
      return res.result?.value;
    };

    await sendCdp("Page.enable");
    await sendCdp("Runtime.enable");
    await sendCdp("Page.addScriptToEvaluateOnNewDocument", {
      source: "localStorage.setItem('auth_token', 'test-token');"
    });

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const measureExpr = `(() => {
      const shell = document.getElementById('nav-scroll-shell');
      const nav = document.getElementById('primary-nav');
      const cue = document.getElementById('nav-scroll-cue-right');
      const activeTab = document.querySelector('.nav-tab.active');
      if (!shell || !nav || !cue || !activeTab) return null;
      const shellRect = shell.getBoundingClientRect();
      const tabRect = activeTab.getBoundingClientRect();
      const cueRect = cue.getBoundingClientRect();
      const canScrollLeft = shell.classList.contains('can-scroll-left');
      const atScrollEnd = shell.classList.contains('at-scroll-end');
      const cueOpacity = parseFloat(getComputedStyle(cue).opacity || '0');
      const leftFadeOpacity = parseFloat(getComputedStyle(shell, '::before').opacity || '0');
      const leftOverlap = canScrollLeft && leftFadeOpacity > 0.01
        ? Math.max(0, Math.min(tabRect.right, shellRect.left + 28) - Math.max(tabRect.left, shellRect.left))
        : 0;
      const rightOverlap = (!atScrollEnd || cueOpacity > 0.01)
        ? Math.max(0, Math.min(tabRect.right, cueRect.right) - Math.max(tabRect.left, cueRect.left))
        : 0;
      const clipLeft = Math.max(0, shellRect.left - tabRect.left);
      const clipRight = Math.max(0, tabRect.right - shellRect.right);
      return {
        view: activeTab.getAttribute('data-view'),
        atScrollEnd,
        leftOverlap,
        rightOverlap,
        clipLeft,
        clipRight
      };
    })()`;

    for (const vp of [
      { width: 390, height: 844 },
      { width: 414, height: 896 }
    ]) {
      currentRole = "admin";
      await sendCdp("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: true
      });
      await sendCdp("Page.navigate", { url: `${baseUrl}/` });
      await sleep(700);

      const visibleViews = await evalJs(`Array.from(document.querySelectorAll('#primary-nav .nav-tab'))
        .filter((el) => getComputedStyle(el).display !== 'none' && !el.hidden)
        .map((el) => el.getAttribute('data-view'))`);
      assert.equal(visibleViews.length, 6, `Expected 6 visible admin tabs at ${vp.width}x${vp.height}`);

      for (const view of visibleViews) {
        await evalJs(`document.querySelector('.nav-tab[data-view="${view}"]')?.click()`);
        await sleep(550);
        const m = await evalJs(measureExpr);
        assert.equal(m.view, view);
        assert.equal(m.leftOverlap, 0, `${view} overlapped 28px left fade at ${vp.width}x${vp.height}`);
        assert.equal(m.rightOverlap, 0, `${view} overlapped #nav-scroll-cue-right at ${vp.width}x${vp.height}`);
        assert.ok(m.clipLeft <= 0.5 && m.clipRight <= 0.5, `${view} clipped at ${vp.width}x${vp.height}`);
        if (view === visibleViews[visibleViews.length - 1]) {
          assert.equal(m.atScrollEnd, true, `Rightmost tab ${view} must trigger .at-scroll-end`);
        }
      }

      // Verify ?tab=health deep link settles clear of both scroll cues
      await sendCdp("Page.navigate", { url: `${baseUrl}/?tab=health` });
      await sleep(700);
      const deepLinkMetrics = await evalJs(measureExpr);
      assert.equal(deepLinkMetrics.view, "view-health");
      assert.equal(deepLinkMetrics.leftOverlap, 0, `?tab=health overlapped left fade at ${vp.width}x${vp.height}`);
      assert.equal(deepLinkMetrics.rightOverlap, 0, `?tab=health overlapped right cue at ${vp.width}x${vp.height}`);
    }
  } finally {
    try {
      ws?.close();
    } catch (_) {}
    if (chrome.exitCode === null && chrome.signalCode === null) {
      await new Promise((resolve) => {
        const exitTimer = setTimeout(resolve, 2000);
        chrome.once("exit", () => {
          clearTimeout(exitTimer);
          resolve();
        });
        try {
          chrome.kill("SIGKILL");
        } catch (_) {
          clearTimeout(exitTimer);
          resolve();
        }
      });
    }
    await new Promise((resolve) => server.close(resolve));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (_) {}
  }
});

test("Pipeline Explorer has collapsible 260px sidebar, nowrap header buttons, zero inline handlers, and byte-for-byte sync", () => {
  const docsHtml = fs.readFileSync(path.join(ROOT, "docs", "pipeline_explorer.html"), "utf8");
  const webHtml = fs.readFileSync(path.join(ROOT, "web", "pipeline_explorer.html"), "utf8");

  assert.equal(
    docsHtml,
    webHtml,
    "docs/pipeline_explorer.html and web/pipeline_explorer.html must match byte-for-byte"
  );
  assert.doesNotMatch(docsHtml, /\bon[a-z]+\s*=/i, "Pipeline explorer must have zero inline event handlers");
  assert.ok(docsHtml.includes('id="btn-toggle-sidebar"'));
  assert.ok(docsHtml.includes('id="utility-sidebar"'));
  assert.ok(docsHtml.includes("width: 260px;"));
  assert.ok(docsHtml.includes("white-space: nowrap;"));
  assert.ok(docsHtml.includes("SIDEBAR_COLLAPSE_BREAKPOINT = 1280"));
  assert.ok(docsHtml.includes("computeHorizontalFit("));
});
