// web/tests/map_click_unified_popup.test.js
// Regression & unit tests for centralized map click hit-testing, unified tabbed multi-layer popups,
// muted alert filtering, single-aircraft follow ergonomics, and focusAlert popup opening.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webSrcDir = path.resolve(__dirname, "../src");

// Minimal browser globals & Leaflet stub
const openedPopups = [];
const mapClickListeners = [];

function createMockElement(tagName, { dataset = {}, attrs = {} } = {}) {
  const listeners = new Map();
  const classes = new Set();
  const children = [];
  const el = {
    tagName: String(tagName || "DIV").toUpperCase(),
    dataset: { ...dataset },
    style: {},
    children,
    parentNode: null,
    attributes: { ...attrs },
    classList: {
      add(...cls) {
        for (const c of cls) classes.add(c);
      },
      remove(...cls) {
        for (const c of cls) classes.delete(c);
      },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) {
          classes.add(c);
        } else {
          classes.delete(c);
        }
      },
      contains(c) {
        return classes.has(c);
      }
    },
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    getAttribute(k) {
      return this.attributes[k] ?? null;
    },
    appendChild(child) {
      child.parentNode = this;
      children.push(child);
      return child;
    },
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (selector === "[data-action]" && cur.dataset?.action) return cur;
        if (selector === ".unified-intersection-popup" && cur.classList.contains("unified-intersection-popup")) {
          return cur;
        }
        cur = cur.parentNode;
      }
      return null;
    },
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (selector === "[data-popup-tab]" && ch.dataset?.popupTab) out.push(ch);
          if (selector === "[data-popup-panel]" && ch.dataset?.popupPanel) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      for (const fn of listeners.get(event.type) || []) {
        fn(event);
      }
    }
  };
  return el;
}

function projectPoint(latlng) {
  const lat = Array.isArray(latlng) ? latlng[0] : latlng.lat;
  const lng = Array.isArray(latlng) ? latlng[1] : latlng.lng;
  return { x: (lng + 180) * 1000, y: (90 - lat) * 1000 };
}

function createPopupStub(opts = {}) {
  const popup = {
    _opts: opts,
    _latlng: null,
    _content: "",
    _open: false,
    setLatLng(ll) {
      this._latlng = Array.isArray(ll) ? { lat: ll[0], lng: ll[1] } : ll;
      return this;
    },
    setContent(html) {
      this._content = html;
      return this;
    },
    openOn(map) {
      this._open = true;
      map._activePopup = this;
      openedPopups.push(this);
      return this;
    }
  };
  return popup;
}

globalThis.document = {
  hidden: false,
  getElementById() {
    return null;
  },
  querySelector() {
    return null;
  },
  querySelectorAll() {
    return [];
  },
  createElement() {
    return createMockElement("DIV");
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

globalThis.L = {
  latLng(lat, lng) {
    return { lat, lng };
  },
  latLngBounds(coords) {
    return {
      isValid: () => Array.isArray(coords) && coords.length > 0
    };
  },
  popup(opts) {
    return createPopupStub(opts);
  },
  geoJSON() {
    return {
      getBounds: () => ({ isValid: () => true }),
      addTo() {
        return this;
      }
    };
  },
  circleMarker(latlng, opts) {
    return {
      _latlng: Array.isArray(latlng) ? { lat: latlng[0], lng: latlng[1] } : latlng,
      options: opts,
      getLatLng() {
        return this._latlng;
      },
      on() {},
      addTo() {
        return this;
      }
    };
  },
  divIcon(opts) {
    return { ...opts };
  },
  DomEvent: {
    stopPropagation() {}
  }
};

const { state } = await import("../src/core/state.js");
const {
  bindPopupDelegation,
  dismissMapOverlays,
  getMapPopupOptions,
  toggleBasemapControlMenu,
  toggleMobileLayerSheet
} = await import("../src/map/map.js");
const { findIntersectingMapItems, buildMultiAlertPopupHtml, handleMapPointClick, focusAlert } = await import(
  "../src/map/polygons.js"
);
const { isFollowingFlight, stopFollowingFlight } = await import("../src/radar/flights.js");

function createMockMap() {
  const activeLayers = new Set();
  return {
    options: { scrollWheelZoom: true },
    _activePopup: null,
    _viewCalls: [],
    getZoom: () => 10,
    setView(center, zoom, opts) {
      this._viewCalls.push({ center, zoom, opts });
    },
    fitBounds() {},
    latLngToLayerPoint: projectPoint,
    latLngToContainerPoint: projectPoint,
    hasLayer(layer) {
      return activeLayers.has(layer) || layer === this._activePopup;
    },
    addLayer(layer) {
      activeLayers.add(layer);
    },
    closePopup(p) {
      if (!p || this._activePopup === p) {
        this._activePopup = null;
      }
    },
    on(evt, fn) {
      if (evt === "click") mapClickListeners.push(fn);
    }
  };
}

function squarePolygon(lat, lon, halfDeg = 0.2) {
  return {
    type: "Polygon",
    coordinates: [
      [
        [lon - halfDeg, lat - halfDeg],
        [lon + halfDeg, lat - halfDeg],
        [lon + halfDeg, lat + halfDeg],
        [lon - halfDeg, lat + halfDeg],
        [lon - halfDeg, lat - halfDeg]
      ]
    ]
  };
}

function resetFixtureState() {
  openedPopups.length = 0;
  mapClickListeners.length = 0;
  const map = createMockMap();
  state.mapInstance = map;
  state.layerGroups = {
    flights: { _id: "flights" },
    pastTornadoes: { _id: "pastTornadoes" }
  };
  map.addLayer(state.layerGroups.flights);
  map.addLayer(state.layerGroups.pastTornadoes);

  state.currentFacilities = [];
  state.facilityMarkers = [];
  state.currentAlerts = [];
  state.currentTropicalStorms = [];
  state.currentGroups = [];
  state.currentFeedStatus = null;
  state.sessionDisabledAlertTypes = {};
  state.showViewportAllAlerts = false;
  state.viewportAlertsUserEnabled = false;
  state.viewportAlertsCache = { timestamp: 0, features: [], inFlight: null };
  state.pastTornadoesData = null;
  state.pastTornadoesHours = 24;
  state.pastTornadoesShowRadar = true;
  state.pastTornadoesShowVerified = true;

  state.flights.data = [];
  state.flights.showAll = true;
  state.flights.textFilter = "";
  state.flights.searchChips = [];
  state.flights.emergencyOnly = false;
  state.flights.militaryOnly = false;
  state.flights.airborneOnly = false;
  state.flights.groundOnly = false;
  state.flights.followHex = null;
  state.flights.selectedHex = null;

  stopFollowingFlight(true);
  return map;
}

// ---------------------------------------------------------------------------
// 1. Source audit: no stopPropagation on weather polygons, tropical overlays,
//    or single facility markers, while preserving cluster markers
// ---------------------------------------------------------------------------
test("Requirement 1: weather polygons, tropical overlays, and single facility markers do not call stopPropagation", () => {
  const polygonsSrc = fs.readFileSync(path.join(webSrcDir, "map/polygons.js"), "utf8");
  const tropicalSrc = fs.readFileSync(path.join(webSrcDir, "radar/tropical.js"), "utf8");
  const facilitiesSrc = fs.readFileSync(path.join(webSrcDir, "map/facilities.js"), "utf8");
  const flightsSrc = fs.readFileSync(path.join(webSrcDir, "radar/flights.js"), "utf8");

  assert.equal(
    polygonsSrc.includes("L.DomEvent.stopPropagation"),
    false,
    "polygons.js must not call L.DomEvent.stopPropagation"
  );
  // tropical.js may keep stopPropagation only for waypoint popups (dotMarker/wpMarker), not disturbance/cone/stormMarker
  assert.equal(
    /stormMarker\.on\("click"/.test(tropicalSrc),
    false,
    "tropical.js stormMarker must not attach a click stopPropagation listener"
  );
  // facilities.js single circleMarker must not call stopPropagation, while cluster cMarker preserves it
  const singleMarkerBlock = facilitiesSrc.slice(
    facilitiesSrc.indexOf("L.circleMarker([spec.lat"),
    facilitiesSrc.indexOf("facilityMarkerRegistry.set(key")
  );
  assert.equal(
    singleMarkerBlock.includes("L.DomEvent.stopPropagation"),
    false,
    "single facility circleMarker must not call L.DomEvent.stopPropagation"
  );
  assert.equal(facilitiesSrc.includes("cMarker.openPopup()"), true, "cluster marker expansion popup must be preserved");
  assert.equal(
    flightsSrc.includes('state.mapInstance.on("click", handleFlightCanvasMapClick)'),
    false,
    "flights.js must not register a duplicate map click listener"
  );
});

// ---------------------------------------------------------------------------
// 2. Single-pass hit-testing across all overlapping entity types + deduplication
// ---------------------------------------------------------------------------
test("Requirements 2 & 4: overlapping facility, alerts, viewport alert, past tornado, tropical overlay, and flight produce a unified tabbed popup without duplicate alerts", () => {
  resetFixtureState();
  const lat = 35.227;
  const lon = -80.843;

  state.currentFacilities = [
    {
      id: "fac-clt",
      name: "Charlotte Distribution Hub",
      address: "1420 Freedom Dr",
      city: "Charlotte",
      state: "NC",
      lat,
      lon
    }
  ];

  state.currentAlerts = [
    {
      id: "nws-svr-1",
      source: "nws",
      event: "Severe Thunderstorm Warning",
      severity: "Severe",
      headline: "60 mph wind gusts and quarter-size hail",
      affectedFacilityIds: ["fac-clt"],
      geometry: squarePolygon(lat, lon)
    }
  ];

  state.showViewportAllAlerts = true;
  state.viewportAlertsCache = {
    timestamp: Date.now(),
    features: [
      {
        id: "vp-flood-1",
        geometry: squarePolygon(lat, lon),
        properties: {
          id: "vp-flood-1",
          event: "Flood Advisory",
          severity: "Moderate",
          headline: "Regional Flood Advisory",
          expires: new Date(Date.now() + 3600_000).toISOString()
        }
      }
    ]
  };

  state.pastTornadoesData = {
    features: [
      {
        id: "tor-past-1",
        geometry: squarePolygon(lat, lon),
        properties: {
          id: "tor-past-1",
          event: "Tornado Warning - Verified",
          isVerified: true,
          effective: new Date(Date.now() - 3600_000).toISOString()
        }
      }
    ]
  };

  state.currentTropicalStorms = [
    {
      id: "dist-1",
      name: "Invest 92L",
      basin: "Atlantic",
      isDisturbance: true,
      genesisPercent48h: 40,
      genesisPercent7d: 70,
      geometry: squarePolygon(lat, lon)
    }
  ];

  state.flights.data = [
    {
      hex: "a1b2c3",
      callsign: "UAL482",
      operator: "United Airlines",
      type: "B738",
      lat: lat + 0.002,
      lon: lon + 0.002,
      altitude: 14500,
      speedKts: 310,
      track: 85,
      squawk: "2412"
    }
  ];

  const matches = findIntersectingMapItems(L.latLng(lat, lon));
  assert.equal(matches.facilities.length, 1);
  assert.equal(matches.alerts.length, 2, "should include both active facility alert and viewport alert");
  assert.equal(matches.pastTornadoes.length, 1);
  assert.equal(matches.disturbances.length, 1);
  assert.equal(matches.flights.length, 1);

  const html = buildMultiAlertPopupHtml(matches, L.latLng(lat, lon));
  assert.ok(html.includes("Map Intersection"), "multi-category popup should show Map Intersection header");
  assert.ok(html.includes('data-popup-tab="facilities"'), "should include Facilities tab");
  assert.ok(html.includes('data-popup-tab="hazards"'), "should include Hazards tab");
  assert.ok(html.includes('data-popup-tab="flights"'), "should include Flights tab");
  assert.ok(html.includes("Charlotte Distribution Hub"), "should include facility details");
  assert.ok(html.includes("Flood Advisory"), "should include overlapping viewport alert");
  assert.ok(html.includes("Tornado Warning - Verified"), "should include overlapping past tornado");
  assert.ok(html.includes("Invest 92L"), "should include overlapping tropical disturbance");
  assert.ok(html.includes("UAL482"), "should include overlapping aircraft");
  assert.ok(html.includes('data-action="follow-flight"'), "should include Follow Aircraft button");

  // Deduplication check: nws-svr-1 appears under facility card only once, not duplicated in Hazards tab
  const svrMatches = html.match(/data-alert-id="nws-svr-1"/g) || [];
  assert.equal(svrMatches.length, 1, "active alert already shown under facility card must be deduplicated");

  // Security & guardrail checks: zero inline handlers and no acknowledgment controls
  assert.equal((html.match(/\bon[a-z]+\s*=/gi) || []).length, 0, "must emit zero inline event handlers");
  assert.equal(/acknowledge/i.test(html), false, "must include no alert acknowledgment controls");
});

// ---------------------------------------------------------------------------
// 3. Muted alert filtering in facility badges and popup cards
// ---------------------------------------------------------------------------
test("Requirement 3: muted alert types are hidden from both facility badges and popup card lists", () => {
  resetFixtureState();
  const lat = 34.0;
  const lon = -81.0;

  state.currentFacilities = [{ id: "fac-1", name: "Columbia Ops", lat, lon }];
  state.currentAlerts = [
    {
      id: "alert-muted",
      source: "nws",
      event: "Wind Advisory",
      severity: "Moderate",
      affectedFacilityIds: ["fac-1"],
      geometry: squarePolygon(lat, lon)
    },
    {
      id: "alert-visible",
      source: "nws",
      event: "Tornado Warning",
      severity: "Extreme",
      affectedFacilityIds: ["fac-1"],
      geometry: squarePolygon(lat, lon)
    }
  ];

  // Mute Wind Advisory on the map
  state.sessionDisabledAlertTypes = { nws: ["Wind Advisory"] };

  const matches = findIntersectingMapItems(L.latLng(lat, lon));
  assert.equal(matches.alerts.length, 1);
  assert.equal(matches.alerts[0].id, "alert-visible");

  const html = buildMultiAlertPopupHtml(matches, L.latLng(lat, lon));
  assert.ok(html.includes("Tornado Warning"), "non-muted alert should appear");
  assert.equal(html.includes("Wind Advisory"), false, "muted alert must not appear in facility popup");
  assert.equal(
    html.includes("facility-pill-badge moderate"),
    false,
    "muted alert must not contribute to facility badges"
  );
  assert.ok(html.includes("facility-pill-badge extreme"), "non-muted extreme alert badge should appear");
});

// ---------------------------------------------------------------------------
// 4. Single-aircraft click starts follow mode directly; overlapping opens tabbed popup
// ---------------------------------------------------------------------------
test("Requirement 5: flight-only click starts follow mode directly without unified popup, while overlapping click opens unified popup", () => {
  resetFixtureState();
  const lat = 35.0;
  const lon = -80.0;

  state.flights.data = [
    {
      hex: "ff0011",
      callsign: "DAL901",
      lat,
      lon,
      altitude: 22000,
      speedKts: 410,
      track: 180
    }
  ];

  // Click on aircraft with no overlapping facilities or hazards
  handleMapPointClick(L.latLng(lat, lon));
  assert.equal(isFollowingFlight(), true, "flight-only click must start follow mode directly");
  assert.equal(openedPopups.length, 1, "exactly one popup (flight popup) should open");
  assert.equal(openedPopups[0]._opts.className, "flight-custom-popup");

  // Click empty space stops follow mode
  handleMapPointClick(L.latLng(lat + 2, lon + 2));
  assert.equal(isFollowingFlight(), false, "empty click must stop follow mode");

  // Now add overlapping hazard polygon and click aircraft again
  openedPopups.length = 0;
  state.currentAlerts = [
    {
      id: "nws-ovr-1",
      source: "nws",
      event: "Severe Thunderstorm Warning",
      severity: "Severe",
      affectedFacilityIds: [],
      geometry: squarePolygon(lat, lon)
    }
  ];

  handleMapPointClick(L.latLng(lat, lon));
  assert.equal(isFollowingFlight(), false, "overlapping click must not immediately hijack into follow mode");
  assert.equal(openedPopups.length, 1, "exactly one unified popup should open");
  assert.equal(openedPopups[0]._opts.className, "multi-alert-map-popup");
  assert.ok(openedPopups[0]._content.includes('data-popup-tab="hazards"'));
  assert.ok(openedPopups[0]._content.includes('data-popup-tab="flights"'));
  assert.ok(openedPopups[0]._content.includes('data-flight-hex="ff0011"'));
});

// ---------------------------------------------------------------------------
// 5. focusAlert opens the unified popup at the first affected facility coordinate
// ---------------------------------------------------------------------------
test("Requirement 6: focusAlert opens the unified popup via handleMapPointClick on single unbound facility markers", async () => {
  resetFixtureState();
  const lat = 33.95;
  const lon = -81.05;

  state.currentFacilities = [{ id: "fac-99", name: "Lexington Hub", lat, lon }];
  state.currentAlerts = [
    {
      id: "alert-focus-1",
      source: "nws",
      event: "Flash Flood Warning",
      severity: "Severe",
      affectedFacilityIds: ["fac-99"],
      geometry: squarePolygon(lat, lon)
    }
  ];

  // Unbound circle marker (no bindPopup)
  state.facilityMarkers = [{ _facilityId: "fac-99", getLatLng: () => L.latLng(lat, lon) }];

  focusAlert("alert-focus-1");
  await new Promise((r) => setTimeout(r, 300));

  assert.equal(openedPopups.length, 1, "focusAlert must open the unified popup after pan completes");
  assert.equal(openedPopups[0]._opts.className, "multi-alert-map-popup");
  assert.ok(openedPopups[0]._content.includes("Lexington Hub"));
  assert.ok(openedPopups[0]._content.includes("Flash Flood Warning"));
});

// ---------------------------------------------------------------------------
// 6. Delegated tab switching and Follow Aircraft button in bindPopupDelegation
// ---------------------------------------------------------------------------
test("bindPopupDelegation switches unified popup tabs and triggers follow-flight action", () => {
  const popup = createMockElement("DIV");
  const root = createMockElement("DIV", { dataset: { activeTab: "facilities" } });
  root.classList.add("unified-intersection-popup");

  const facTab = createMockElement("BUTTON", { dataset: { action: "switch-popup-tab", popupTab: "facilities" } });
  facTab.classList.add("active");
  const fltTab = createMockElement("BUTTON", { dataset: { action: "switch-popup-tab", popupTab: "flights" } });

  const facPanel = createMockElement("DIV", { dataset: { popupPanel: "facilities" } });
  facPanel.classList.add("active");
  const fltPanel = createMockElement("DIV", { dataset: { popupPanel: "flights" } });
  fltPanel.style.display = "none";

  const followBtn = createMockElement("BUTTON", { dataset: { action: "follow-flight", flightHex: "a1b2c3" } });
  fltPanel.appendChild(followBtn);

  root.appendChild(facTab);
  root.appendChild(fltTab);
  root.appendChild(facPanel);
  root.appendChild(fltPanel);
  popup.appendChild(root);

  const followedHexes = [];
  window.startFollowingFlightByHex = (hex) => followedHexes.push(hex);

  bindPopupDelegation(popup);

  // Switch to Flights tab
  popup.dispatchEvent({ type: "click", target: fltTab, stopPropagation() {} });
  assert.equal(root.dataset.activeTab, "flights");
  assert.equal(fltTab.classList.contains("active"), true);
  assert.equal(fltTab.getAttribute("aria-selected"), "true");
  assert.equal(facTab.classList.contains("active"), false);
  assert.equal(facPanel.style.display, "none");
  assert.equal(fltPanel.style.display, "");

  // Click Follow Aircraft button
  popup.dispatchEvent({ type: "click", target: followBtn, stopPropagation() {} });
  assert.deepEqual(followedHexes, ["a1b2c3"]);
});

// ---------------------------------------------------------------------------
// 7. Responsive popup clearance, stacking z-index, and overlay mutual exclusion
// ---------------------------------------------------------------------------
test("getMapPopupOptions computes responsive autoPan clearance and constrains narrow-viewport maxWidth", () => {
  resetFixtureState();

  // Mobile 390x844
  window.innerWidth = 390;
  state.mapInstance.getSize = () => ({ x: 390, y: 760 });
  const mobileOpts = getMapPopupOptions({ maxWidth: 360 });
  assert.equal(mobileOpts.autoPan, true);
  assert.ok(Array.isArray(mobileOpts.autoPanPaddingTopLeft));
  assert.ok(Array.isArray(mobileOpts.autoPanPaddingBottomRight));
  assert.ok(mobileOpts.autoPanPaddingTopLeft[1] >= 64, "Mobile top clearance must clear search bar");
  assert.ok(mobileOpts.autoPanPaddingBottomRight[0] >= 66, "Mobile right clearance must clear right controls");
  assert.ok(mobileOpts.autoPanPaddingBottomRight[1] >= 92, "Mobile bottom clearance must clear layer launcher");
  assert.ok(
    mobileOpts.maxWidth <= 390 - mobileOpts.autoPanPaddingTopLeft[0] - mobileOpts.autoPanPaddingBottomRight[0],
    "Mobile popup maxWidth must fit inside horizontal safe zone"
  );

  // Desktop 1280x800
  window.innerWidth = 1280;
  state.mapInstance.getSize = () => ({ x: 1280, y: 740 });
  const desktopOpts = getMapPopupOptions({ maxWidth: 360 });
  assert.equal(desktopOpts.maxWidth, 360);
  assert.ok(desktopOpts.autoPanPaddingBottomRight[0] >= 64, "Desktop right clearance must clear right controls");
  assert.ok(desktopOpts.autoPanPaddingBottomRight[1] >= 46, "Desktop bottom clearance must clear attribution");
});

test("overlay mutual exclusion coordinates Leaflet popups, basemap popover, flyouts, and mobile layer sheet", () => {
  const map = resetFixtureState();
  const prevGetById = document.getElementById;
  const prevQueryAll = document.querySelectorAll;

  const basemapPopover = createMockElement("DIV");
  const regionPopover = createMockElement("DIV");
  const flyoutEl = createMockElement("DIV");
  flyoutEl.classList.add("open");

  let closePopupCalls = 0;
  map.closePopup = () => {
    closePopupCalls++;
    map._activePopup = null;
  };

  document.getElementById = (id) => {
    if (id === "basemap-control-popover") return basemapPopover;
    if (id === "region-frame-control-popover") return regionPopover;
    return null;
  };
  document.querySelectorAll = (sel) => {
    if (sel === ".dock-flyout-popover") return [flyoutEl];
    return [];
  };

  try {
    // 1. Opening basemap popover closes active popup and mobile layer sheet
    map._activePopup = { id: "active-popup" };
    state.mobileLayerSheetOpen = true;
    state.activeFlyout = "radar";
    toggleBasemapControlMenu({ preventDefault() {}, stopPropagation() {} });
    assert.equal(basemapPopover.classList.contains("open"), true);
    assert.equal(closePopupCalls, 1, "Opening basemap popover must call map.closePopup()");
    assert.equal(state.mobileLayerSheetOpen, false, "Opening basemap popover must close mobile layer sheet");
    assert.equal(state.activeFlyout, null, "Opening basemap popover must hide active flyouts");

    // 2. Opening mobile layer sheet closes active popup and basemap popover
    map._activePopup = { id: "active-popup-2" };
    toggleMobileLayerSheet(true);
    assert.equal(state.mobileLayerSheetOpen, true);
    assert.equal(
      basemapPopover.classList.contains("open"),
      false,
      "Opening mobile layer sheet must close basemap popover"
    );
    assert.equal(closePopupCalls, 2, "Opening mobile layer sheet must call map.closePopup()");

    // 3. Popup open dismissal closes basemap popover, region popover, flyouts, and mobile sheet while keeping popup
    basemapPopover.classList.add("open");
    regionPopover.classList.add("open");
    flyoutEl.classList.add("open");
    state.activeFlyout = "radar";
    state.mobileLayerSheetOpen = true;
    map._activePopup = { id: "active-popup-3" };
    dismissMapOverlays({ keepPopup: true });
    assert.equal(basemapPopover.classList.contains("open"), false);
    assert.equal(regionPopover.classList.contains("open"), false);
    assert.equal(flyoutEl.classList.contains("open"), false);
    assert.equal(state.activeFlyout, null);
    assert.equal(state.mobileLayerSheetOpen, false);
    assert.equal(closePopupCalls, 2, "keepPopup: true must not close the active popup");
  } finally {
    document.getElementById = prevGetById;
    document.querySelectorAll = prevQueryAll;
    state.mobileLayerSheetOpen = false;
    state.activeFlyout = null;
  }
});

test("CSS and cluster popup markup enforce popup pane stacking and close-button header clearance", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../style.css"), "utf8");
  const facilitiesSrc = fs.readFileSync(path.join(webSrcDir, "map/facilities.js"), "utf8");
  const mapSrc = fs.readFileSync(path.join(webSrcDir, "map/map.js"), "utf8");

  assert.match(css, /\.leaflet-popup-pane\s*\{[^}]*z-index:\s*900;/, ".leaflet-popup-pane must sit at z-index 900");
  assert.match(
    css,
    /\.cluster-popup-header\s*\{[^}]*padding:\s*10px\s+32px\s+8px\s+12px;/,
    ".cluster-popup-header must reserve 32px right padding for the close button"
  );
  assert.ok(
    facilitiesSrc.includes('class="cluster-popup-header"'),
    "buildClusterPopupHtml must use .cluster-popup-header"
  );
  assert.ok(
    mapSrc.includes("dismissMapOverlays({ keepPopup: true })"),
    "popupopen must dismiss competing map overlays"
  );
});
