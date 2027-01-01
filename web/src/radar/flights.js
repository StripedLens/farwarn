// web/src/radar/flights.js
// Live ADS-B Flight Tracking Subsystem & Multi-Search Filter Engine

import { state } from "../core/state.js";
import { escapeHtml, showToast, haversineDistance } from "../core/utils.js";
import { ApiError, apiRequest } from "../core/api.js";
import { renderInlineError } from "../core/errorBanner.js";
import { renderSwitchToggle, renderIconButton } from "../core/a11yControls.js";
import { registerFlightsModule } from "../core/lazy.js";
import { isLayerActive } from "../map/map.js";
import { reportMapLayerError, clearMapLayerError } from "../map/resilience.js";

import { getCssToken } from "../core/theme-tokens.js";
import { uiIcon } from "../core/hazard_icons.js";
import { FLIGHT_SOURCE_NAMES, flightUsageText } from "./flight-usage.js";

const fState = state.flights;
/** Until the server says which source is used: adsb.lol, every 30 seconds. */
const refreshMs = () => (fState.refreshSeconds || 30) * 1000;
/** Moving to a new area loads it sooner, but never faster than this. */
const NEW_AREA_WAIT_MS = 5000;
const IDLE_MS = 10 * 60 * 1000;
const BLEND_DURATION_MS = 4000;
/** Planes are moved along their last heading for this long without news. */
const MAX_DEAD_RECKON_SEC = 90;
const FRAME_INTERVAL_MS = 33; // 30 frames a second

const FLIGHT_CREDITS = {
  adsblol:
    'Flights: <a href="https://www.adsb.lol/" target="_blank" rel="noopener">adsb.lol</a> ' +
    '(<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a>)',
  flyitaly:
    'Flight data: <a href="https://flyitalyadsb.com" target="_blank" rel="noopener">FlyItalyADSB (flyitalyadsb.com)</a>, CC BY-SA 4.0'
};

const lastRequest = { at: 0, lat: 0, lon: 0, radius: 0, lookup: "" };
let waitTimer = null;
let lastTouched = Date.now();

const flightKinematics = new Map(); // hex -> kinematic interpolation state
const spriteCache = new Map(); // color -> offscreen canvas
let flightCanvasLayer = null;
let flightPopup = null;
let rafHandle = null;
let lastFrameDrawTs = 0;
let lastRenderedScreenPts = [];
let visibilityListenerAttached = false;
let mapClickListenerAttached = false;
let isProgrammaticFollowPan = false;
let savedScrollWheelZoom = null;

function getAircraftSprite(color) {
  const key = color || getCssToken("--accent-cyan");
  if (spriteCache.has(key)) return spriteCache.get(key);
  // 64x64 supersampled sprite (drawn at 22x22) for razor-sharp heading orientation
  const size = 64;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.translate(size / 2, size / 2);
    ctx.scale(2.4, 2.4);
    ctx.fillStyle = key;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
    ctx.lineWidth = 1.2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(0, -11.5); // sharp nose pointing strictly North (-Y)
    ctx.lineTo(1.8, -5.0);
    ctx.lineTo(10.5, 1.5); // swept right main wing
    ctx.lineTo(10.5, 3.6);
    ctx.lineTo(1.8, 1.2);
    ctx.lineTo(1.4, 6.8);
    ctx.lineTo(4.4, 9.2); // smaller right tailplane
    ctx.lineTo(4.4, 10.6);
    ctx.lineTo(0, 9.2);
    ctx.lineTo(-4.4, 10.6); // smaller left tailplane
    ctx.lineTo(-4.4, 9.2);
    ctx.lineTo(-1.4, 6.8);
    ctx.lineTo(-1.8, 1.2);
    ctx.lineTo(-10.5, 3.6); // swept left main wing
    ctx.lineTo(-10.5, 1.5);
    ctx.lineTo(-1.8, -5.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  spriteCache.set(key, c);
  return c;
}

function normalizeTrackAngle(deg) {
  return ((deg % 360) + 360) % 360;
}

function lerpTrackAngle(a, b, t) {
  let diff = normalizeTrackAngle(b) - normalizeTrackAngle(a);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return normalizeTrackAngle(a + diff * t);
}

function computeDeadReckonedPosition(lat, lon, speedKts, trackDeg, dtSec) {
  if (!speedKts || speedKts < 5 || trackDeg == null || Number.isNaN(Number(trackDeg)) || dtSec <= 0) {
    return { lat, lon };
  }
  const cappedDt = Math.min(MAX_DEAD_RECKON_SEC, dtSec);
  const mph = speedKts * 1.15078;
  const distMiles = (mph * cappedDt) / 3600;
  const rad = (trackDeg * Math.PI) / 180;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return {
    lat: lat + (distMiles * Math.cos(rad)) / 69.0,
    lon: lon + (distMiles * Math.sin(rad)) / (69.172 * cosLat)
  };
}

function getInterpolatedAircraftPose(kin, nowMs) {
  const dtTargetSec = Math.max(0, (nowMs - kin.updatedAtMs) / 1000);
  const targetPos = computeDeadReckonedPosition(
    kin.targetLat,
    kin.targetLon,
    kin.ac.speedKts,
    kin.targetTrack,
    dtTargetSec
  );
  if (nowMs >= kin.blendEndMs || kin.blendEndMs <= kin.updatedAtMs) {
    return { lat: targetPos.lat, lon: targetPos.lon, track: kin.targetTrack };
  }
  const p = Math.max(0, Math.min(1, (nowMs - kin.updatedAtMs) / (kin.blendEndMs - kin.updatedAtMs)));
  // Smooth ease-in-out prevents sudden velocity reversals when ADS-B packets arrive with receiver lag
  const ease = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
  // Advance startPos along previous velocity too so position blends between two parallel moving tracks
  const startPos = computeDeadReckonedPosition(
    kin.startLat,
    kin.startLon,
    kin.startSpeedKts ?? kin.ac.speedKts,
    kin.startTrack,
    dtTargetSec
  );
  return {
    lat: startPos.lat + (targetPos.lat - startPos.lat) * ease,
    lon: startPos.lon + (targetPos.lon - startPos.lon) * ease,
    track: lerpTrackAngle(kin.startTrack, kin.targetTrack, ease)
  };
}

let FlightCanvasLayer = null;

function getFlightCanvasLayerClass() {
  if (FlightCanvasLayer) return FlightCanvasLayer;
  if (typeof L !== "undefined" && L.Layer) {
    FlightCanvasLayer = L.Layer.extend({
      getAttribution: () => FLIGHT_CREDITS[fState.source] || FLIGHT_CREDITS.adsblol,
      onAdd: function (map) {
        this._map = map;
        if (!this._canvas) {
          this._canvas = L.DomUtil.create("canvas", "leaflet-flight-canvas-layer leaflet-zoom-animated");
          this._canvas.style.position = "absolute";
          this._canvas.style.top = "0";
          this._canvas.style.left = "0";
          this._canvas.style.pointerEvents = "none";
        }
        let pane = typeof map.getPane === "function" ? map.getPane("flightsPane") : null;
        if (!pane && typeof map.createPane === "function") {
          pane = map.createPane("flightsPane");
          pane.style.zIndex = "470";
          pane.style.pointerEvents = "none";
        }
        if (!pane && typeof map.getPane === "function") {
          pane = map.getPane("overlayPane");
        }
        if (pane && !this._canvas.parentNode) {
          pane.appendChild(this._canvas);
        }
        map.on("move", this.redraw, this);
        map.on("resize", this.redraw, this);
        map.on("zoom", this.redraw, this);
        map.on("viewreset", this.redraw, this);
        map.on("zoomanim", this._onZoomAnim, this);
        this.redraw();
      },
      onRemove: function (map) {
        if (this._canvas?.parentNode) {
          this._canvas.parentNode.removeChild(this._canvas);
        }
        map.off("move", this.redraw, this);
        map.off("resize", this.redraw, this);
        map.off("zoom", this.redraw, this);
        map.off("viewreset", this.redraw, this);
        map.off("zoomanim", this._onZoomAnim, this);
      },
      _onZoomAnim: function (e) {
        if (!this._canvas || !this._map) return;
        const scale = this._map.getZoomScale(e.zoom);
        const offset = this._map._getCenterOffset(e.center)._multiplyBy(-scale).add(this._map._getMapPanePos());
        if (L.DomUtil.setTransform) {
          L.DomUtil.setTransform(this._canvas, offset, scale);
        }
      },
      redraw: function () {
        if (!this._canvas || !this._map || !isLayerActive("flights")) return;
        const size = this._map.getSize();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
        if (L.DomUtil.setTransform) {
          L.DomUtil.setTransform(this._canvas, topLeft, 1);
        } else {
          L.DomUtil.setPosition(this._canvas, topLeft);
        }
        if (this._canvas.width !== Math.round(size.x * dpr) || this._canvas.height !== Math.round(size.y * dpr)) {
          this._canvas.width = Math.round(size.x * dpr);
          this._canvas.height = Math.round(size.y * dpr);
          this._canvas.style.width = `${size.x}px`;
          this._canvas.style.height = `${size.y}px`;
        }
        const ctx = this._canvas.getContext("2d");
        if (!ctx) return;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size.x, size.y);

        const list = getFilteredFlights();
        const nowMs = performance.now();
        const nextScreenPts = [];
        const margin = 28;

        for (const ac of list) {
          const kin = flightKinematics.get(ac.hex);
          const pose = kin
            ? getInterpolatedAircraftPose(kin, nowMs)
            : { lat: ac.lat, lon: ac.lon, track: ac.track || 0 };
          const pt = this._map.latLngToContainerPoint([pose.lat, pose.lon]);
          if (pt.x < -margin || pt.x > size.x + margin || pt.y < -margin || pt.y > size.y + margin) {
            continue;
          }
          const isSelected = fState.selectedHex === ac.hex;
          const color = getAltitudeColor(ac);
          const sprite = getAircraftSprite(color);
          const rad = (pose.track * Math.PI) / 180;

          ctx.save();
          ctx.translate(pt.x, pt.y);
          if (isSelected) {
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.strokeStyle = getCssToken("--accent-cyan");
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.rotate(rad);
          ctx.drawImage(sprite, -11, -11, 22, 22);
          ctx.restore();

          nextScreenPts.push({ ac, x: pt.x, y: pt.y, lat: pose.lat, lon: pose.lon });
        }
        lastRenderedScreenPts = nextScreenPts;
        ctx.restore();
      }
    });
  }
  return FlightCanvasLayer;
}

export function createFlightCanvasLayer() {
  const LayerClass = getFlightCanvasLayerClass();
  return LayerClass ? new LayerClass() : null;
}

function ensureFlightCanvasAttached() {
  const grp = state.layerGroups.flights;
  if (!grp) return;
  if (!flightCanvasLayer) {
    flightCanvasLayer = createFlightCanvasLayer();
  }
  if (!flightCanvasLayer) return;
  if (!grp.hasLayer(flightCanvasLayer)) {
    grp.addLayer(flightCanvasLayer);
  }
}

export function startFollowingFlight(ac, initialLatLng = null) {
  if (!state.mapInstance || !ac) return;
  const map = state.mapInstance;
  const kin = flightKinematics.get(ac.hex);
  const pose = kin
    ? getInterpolatedAircraftPose(kin, performance.now())
    : { lat: initialLatLng?.[0] ?? ac.lat, lon: initialLatLng?.[1] ?? ac.lon };

  if (savedScrollWheelZoom === null) {
    savedScrollWheelZoom = map.options.scrollWheelZoom ?? true;
  }
  map.options.scrollWheelZoom = "center";
  fState.followHex = ac.hex;
  fState.selectedHex = ac.hex;

  isProgrammaticFollowPan = true;
  try {
    map.setView([pose.lat, pose.lon], map.getZoom(), { animate: false });
  } finally {
    isProgrammaticFollowPan = false;
  }
  openFlightPopupForAircraft(ac, [pose.lat, pose.lon]);
  if (flightCanvasLayer) flightCanvasLayer.redraw();
  updateFlightPanelUI();
}

export function startFollowingFlightByHex(hex) {
  if (!hex) return false;
  const targetHex = String(hex).toLowerCase();
  const rendered = lastRenderedScreenPts.find((item) => String(item.ac?.hex || "").toLowerCase() === targetHex);
  if (rendered) {
    startFollowingFlight(rendered.ac, [rendered.lat, rendered.lon]);
    return true;
  }
  const ac = (fState.data || []).find((item) => String(item?.hex || "").toLowerCase() === targetHex);
  if (ac) {
    startFollowingFlight(ac, [ac.lat, ac.lon]);
    return true;
  }
  return false;
}

export function isFollowingFlight() {
  return Boolean(fState.followHex);
}

export function stopFollowingFlight(closePopup = true) {
  const map = state.mapInstance;
  const wasFollowing = Boolean(fState.followHex);
  fState.followHex = null;
  if (map && savedScrollWheelZoom !== null) {
    map.options.scrollWheelZoom = savedScrollWheelZoom;
    savedScrollWheelZoom = null;
  }
  if (closePopup && flightPopup && map?.hasLayer(flightPopup)) {
    map.closePopup(flightPopup);
  }
  if (wasFollowing) {
    fState.selectedHex = null;
    if (flightCanvasLayer) flightCanvasLayer.redraw();
    updateFlightPanelUI();
  }
}

export function findIntersectingFlights(latlng, containerPoint = null) {
  if (!isLayerActive("flights") || !state.mapInstance || !latlng) return [];
  const clickPt = containerPoint || state.mapInstance.latLngToContainerPoint(latlng);
  if (!clickPt) return [];

  const maxDistSq = 18 * 18;
  const hits = [];

  if (lastRenderedScreenPts.length > 0) {
    for (const item of lastRenderedScreenPts) {
      const dx = item.x - clickPt.x;
      const dy = item.y - clickPt.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < maxDistSq) {
        hits.push({ ac: item.ac, x: item.x, y: item.y, lat: item.lat, lon: item.lon, distSq });
      }
    }
  } else {
    const list = getFilteredFlights();
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    for (const ac of list) {
      const kin = flightKinematics.get(ac.hex);
      const pose = kin ? getInterpolatedAircraftPose(kin, nowMs) : { lat: ac.lat, lon: ac.lon };
      if (pose.lat == null || pose.lon == null) continue;
      const pt = state.mapInstance.latLngToContainerPoint([pose.lat, pose.lon]);
      const dx = pt.x - clickPt.x;
      const dy = pt.y - clickPt.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < maxDistSq) {
        hits.push({ ac, x: pt.x, y: pt.y, lat: pose.lat, lon: pose.lon, distSq });
      }
    }
  }

  hits.sort((a, b) => a.distSq - b.distSq);
  return hits;
}

function openFlightPopupForAircraft(ac, latLng) {
  if (!state.mapInstance || typeof L === "undefined") return;
  if (!flightPopup) {
    flightPopup = L.popup({
      className: "flight-custom-popup",
      closeButton: true,
      autoPan: false
    });
  }
  flightPopup
    .setLatLng(latLng || [ac.lat, ac.lon])
    .setContent(buildFlightPopupContent(ac))
    .openOn(state.mapInstance);
}

function startFlightAnimationLoop() {
  stopFlightAnimationLoop();
  if (typeof requestAnimationFrame === "undefined") return;
  const tick = (ts) => {
    if (!isLayerActive("flights") || (typeof document !== "undefined" && document.hidden)) {
      rafHandle = null;
      return;
    }
    if (ts - lastFrameDrawTs >= FRAME_INTERVAL_MS && flightKinematics.size > 0) {
      lastFrameDrawTs = ts;
      if (fState.followHex && state.mapInstance && flightKinematics.has(fState.followHex)) {
        const kin = flightKinematics.get(fState.followHex);
        const followPose = getInterpolatedAircraftPose(kin, performance.now());
        isProgrammaticFollowPan = true;
        try {
          state.mapInstance.setView([followPose.lat, followPose.lon], state.mapInstance.getZoom(), { animate: false });
        } finally {
          isProgrammaticFollowPan = false;
        }
        if (flightPopup && state.mapInstance.hasLayer(flightPopup)) {
          flightPopup.setLatLng([followPose.lat, followPose.lon]);
        }
      }
      if (flightCanvasLayer) flightCanvasLayer.redraw();
    }
    rafHandle = requestAnimationFrame(tick);
  };
  rafHandle = requestAnimationFrame(tick);
}

function stopFlightAnimationLoop() {
  if (rafHandle !== null && typeof cancelAnimationFrame !== "undefined") {
    cancelAnimationFrame(rafHandle);
    rafHandle = null;
  }
}

function hasActiveFlightFilters() {
  const hasChips = Array.isArray(fState.searchChips) && fState.searchChips.length > 0;
  const hasTextFilter = Boolean(String(fState.textFilter || "").trim());
  const hasPresets = Boolean(fState.emergencyOnly || fState.militaryOnly || fState.airborneOnly || fState.groundOnly);
  return hasChips || hasTextFilter || hasPresets;
}

export function shouldPollLiveFlights() {
  if (hasActiveFlightFilters()) return true;
  const currentZoom = typeof state.mapInstance?.getZoom === "function" ? state.mapInstance.getZoom() : 8;
  return Boolean(fState.showAll) && currentZoom >= 8;
}

function isFlightDataEmptyOrStale() {
  if (!Array.isArray(fState.data) || fState.data.length === 0) return true;
  if (!fState.lastFetched) return true;
  const fetchedMs = fState.lastFetched instanceof Date ? fState.lastFetched.getTime() : Number(fState.lastFetched);
  if (!Number.isFinite(fetchedMs)) return true;
  return Date.now() - fetchedMs >= refreshMs();
}

function maybeFetchFlightsIfStale() {
  if (isLayerActive("flights") && !fState.loading && isFlightDataEmptyOrStale()) {
    refreshFlights();
  }
}

/** Why flights aren't refreshing, or "" when they are. */
export function flightPauseReason(now = Date.now()) {
  if (typeof document === "undefined") return "";
  if (document.hidden) return "hidden";
  if (typeof document.hasFocus === "function" && !document.hasFocus()) return "unfocused";
  return now - lastTouched > IDLE_MS ? "idle" : "";
}

/** Asks for flights when it's time. Too early, it waits and then asks, so the source's limit is respected. */
function refreshFlights() {
  clearTimeout(waitTimer);
  waitTimer = null;
  if (!isLayerActive("flights") || !shouldPollLiveFlights() || fState.loading) return;
  if (flightPauseReason()) {
    updateFlightSourceNote();
    return;
  }
  const query = flightQuery();
  const movedMiles = haversineDistance(lastRequest.lat, lastRequest.lon, query.lat, query.lon);
  const sameArea =
    lastRequest.at > 0 &&
    query.radius === lastRequest.radius &&
    query.lookup === lastRequest.lookup &&
    movedMiles < query.radius * 0.25;
  // Timers can fire a little early, which shouldn't skip a whole round
  const wait = lastRequest.at + (sameArea ? refreshMs() - 500 : NEW_AREA_WAIT_MS) - Date.now();
  if (wait > 0) waitTimer = setTimeout(refreshFlights, wait);
  else fetchLiveFlights();
}

function handleFlightVisibilityChange() {
  if (typeof document === "undefined" || !isLayerActive("flights")) return;
  if (document.hidden) {
    stopFlightRefresh();
    stopFlightAnimationLoop();
  } else {
    lastTouched = Date.now();
    if (fState.autoRefresh) refreshFlights();
    startFlightRefresh();
    startFlightAnimationLoop();
  }
  updateFlightSourceNote();
}

/** Any use of the page ends a pause. */
function handleFlightActivity() {
  const wasPaused = Boolean(flightPauseReason());
  lastTouched = Date.now();
  if (wasPaused && fState.autoRefresh) refreshFlights();
  if (wasPaused) updateFlightSourceNote();
}

/** The line under the flight options: source, pause, and how much of the free requests is left. */
export function flightSourceNote() {
  const source = FLIGHT_SOURCE_NAMES[fState.source] || FLIGHT_SOURCE_NAMES.adsblol;
  const paused = { idle: "Paused. Move the mouse or tap to resume.", unfocused: "Paused. Click the page to resume." };
  const parts = [
    paused[flightPauseReason()] || "",
    `Source: ${source}, every ${refreshMs() / 1000} seconds.`,
    flightUsageText(fState.usage, refreshMs() / 1000)
  ];
  return parts.filter(Boolean).join(" ");
}

function updateFlightSourceNote() {
  const note = typeof document !== "undefined" ? document.getElementById("flight-source-note") : null;
  if (note) note.textContent = flightSourceNote();
}

export function enableFlightTrackingLayer() {
  const panel = document.getElementById("flight-radar-panel");
  if (panel) {
    panel.style.display = "flex";
  }
  ensureFlightCanvasAttached();
  if (state.mapInstance && !fState.zoomListenerAttached) {
    state.mapInstance.on("zoomend", onFlightMapZoomChange);
    state.mapInstance.on("moveend", onFlightMapMoveEnd);
    fState.zoomListenerAttached = true;
  }
  if (state.mapInstance && !mapClickListenerAttached) {
    state.mapInstance.on("dragstart", () => stopFollowingFlight(true));
    state.mapInstance.on("popupclose", (ev) => {
      if (ev.popup === flightPopup) {
        stopFollowingFlight(false);
      }
    });
    mapClickListenerAttached = true;
  }
  if (typeof document !== "undefined" && !visibilityListenerAttached) {
    document.addEventListener("visibilitychange", handleFlightVisibilityChange);
    for (const type of ["pointerdown", "pointermove", "keydown", "wheel"]) {
      document.addEventListener(type, handleFlightActivity, { passive: true });
    }
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("focus", handleFlightActivity);
      window.addEventListener("blur", updateFlightSourceNote);
    }
    visibilityListenerAttached = true;
  }
  const currentZoom = typeof state.mapInstance?.getZoom === "function" ? state.mapInstance.getZoom() : 8;
  if (!hasActiveFlightFilters()) {
    if (currentZoom >= 8) {
      fState.showAll = true;
      fState.showAllPausedByZoom = false;
    } else {
      fState.showAll = false;
      fState.showAllPausedByZoom = true;
    }
  } else {
    fState.showAllPausedByZoom = false;
  }
  updateFlightPanelUI();
  refreshFlights();
  startFlightRefresh();
  startFlightAnimationLoop();
}

export function onFlightMapZoomChange() {
  if (!state.mapInstance || !isLayerActive("flights")) return;
  const currentZoom = state.mapInstance.getZoom();
  if (currentZoom < 8 && fState.showAll) {
    fState.showAll = false;
    fState.showAllPausedByZoom = true;
    showToast("Show All Flights disabled (zoom is wider than level 8)", "warning", 3500);
    renderFlightMarkers();
  } else if (currentZoom >= 8 && fState.showAllPausedByZoom && !hasActiveFlightFilters()) {
    fState.showAll = true;
    fState.showAllPausedByZoom = false;
    renderFlightMarkers();
    updateFlightPanelUI();
    maybeFetchFlightsIfStale();
    return;
  }
  updateFlightPanelUI();
}

export function onFlightMapMoveEnd() {
  if (!state.mapInstance || !isLayerActive("flights") || isProgrammaticFollowPan) return;
  onFlightMapZoomChange();

  if (fState.moveDebounceTimer) {
    clearTimeout(fState.moveDebounceTimer);
  }
  fState.moveDebounceTimer = setTimeout(() => {
    fState.moveDebounceTimer = null;
    if (isLayerActive("flights")) {
      refreshFlights();
      startFlightRefresh();
    }
  }, 400);
}

export function toggleFlightShowAll(enabled) {
  fState.showAllPausedByZoom = false;
  const currentZoom = typeof state.mapInstance?.getZoom === "function" ? state.mapInstance.getZoom() : 8;
  if (enabled && currentZoom < 8) {
    fState.showAll = false;
    showToast("Cannot show all flights at zoom wider than 8. Please zoom in closer first.", "warning", 4000);
    updateFlightPanelUI();
    return;
  }
  fState.showAll = Boolean(enabled);
  renderFlightMarkers();
  updateFlightPanelUI();
  if (fState.showAll) {
    maybeFetchFlightsIfStale();
  }
}

export function disableFlightTrackingLayer() {
  fState.showAllPausedByZoom = false;
  const panel = document.getElementById("flight-radar-panel");
  if (panel) {
    panel.style.display = "none";
  }
  stopFollowingFlight(true);
  stopFlightRefresh();
  stopFlightAnimationLoop();
  if (flightPopup && state.mapInstance) {
    state.mapInstance.closePopup(flightPopup);
  }
  const grp = state.layerGroups.flights;
  if (grp) {
    grp.clearLayers();
  }
  fState.markersMap.clear();
  fState.error = null;
  clearMapLayerError("flights");
  flightKinematics.clear();
  lastRenderedScreenPts = [];
}

export function startFlightRefresh() {
  stopFlightRefresh();
  if (!fState.autoRefresh) return;
  fState.timer = setInterval(() => {
    if (isLayerActive("flights")) refreshFlights();
    else stopFlightRefresh();
  }, refreshMs());
}

export function stopFlightRefresh() {
  if (fState.timer) {
    clearInterval(fState.timer);
    fState.timer = null;
  }
  clearTimeout(waitTimer);
  waitTimer = null;
  if (fState.moveDebounceTimer) {
    clearTimeout(fState.moveDebounceTimer);
    fState.moveDebounceTimer = null;
  }
}

export function toggleFlightAutoRefresh(enabled) {
  fState.autoRefresh = enabled === undefined ? !fState.autoRefresh : Boolean(enabled);
  localStorage.setItem("flight_auto_refresh", String(fState.autoRefresh));
  const panelRefreshChk = document.getElementById("chk-flight-panel-refresh");
  if (panelRefreshChk) panelRefreshChk.checked = fState.autoRefresh;
  const headerBtn = document.getElementById("btn-flight-refresh-toggle");
  if (headerBtn) headerBtn.classList.toggle("active", fState.autoRefresh);

  if (fState.autoRefresh && isLayerActive("flights")) {
    startFlightRefresh();
  } else {
    stopFlightRefresh();
  }
  updateFlightPanelUI();
}

export function toggleFlightSettingsTray() {
  fState.settingsOpen = !fState.settingsOpen;
  updateFlightPanelUI();
}

export function setFlightRadius(val) {
  const num = Number(val);
  fState.radiusNm = Number.isNaN(num) ? 150 : Math.max(25, Math.min(250, num));
  localStorage.setItem("flight_radius_nm", String(fState.radiusNm));
  const panelBadge = document.getElementById("flight-panel-radius-badge");
  if (panelBadge) panelBadge.textContent = `${fState.radiusNm} NM`;
  const modeRadiusBtn = document.getElementById("btn-flight-mode-radius");
  if (modeRadiusBtn) modeRadiusBtn.innerHTML = `${uiIcon("settings", 12)} ${fState.radiusNm} NM`;
  if (isLayerActive("flights")) {
    fetchLiveFlights();
  }
}

export function toggleFlightBoxCollapse() {
  fState.boxCollapsed = !fState.boxCollapsed;
  const panel = document.getElementById("flight-radar-panel");
  if (panel) {
    if (fState.boxCollapsed) panel.classList.add("collapsed");
    else panel.classList.remove("collapsed");
  }
  updateFlightPanelUI();
}

export function addFlightFilterFromInput() {
  const fieldSelect = document.getElementById("flight-field-input");
  const textInput = document.getElementById("flight-multi-input");
  if (!textInput?.value.trim()) return;

  const field = fieldSelect ? fieldSelect.value : "callsign";
  const raw = textInput.value.trim();

  const tokens = raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const token of tokens) {
    const cleanVal = token.toUpperCase();
    if (!fState.searchChips.some((c) => c.field === field && c.value === cleanVal)) {
      fState.searchChips.push({
        id: `chip_${Math.random().toString(36).slice(2, 9)}`,
        field,
        value: cleanVal
      });
    }
  }

  textInput.value = "";
  fState.showAll = false;
  fState.showAllPausedByZoom = false;
  renderFlightMarkers();
  updateFlightPanelUI();

  const needsLookupFetch = tokens.some(
    (t) => ["callsign", "reg", "hex", "squawk"].includes(field) && !t.includes("*") && !t.includes("?")
  );
  if (needsLookupFetch) {
    fetchLiveFlights();
  } else {
    maybeFetchFlightsIfStale();
  }
}

export function addFlightTextFilterAsChip() {
  const textInput = document.getElementById("flight-text-filter-input");
  const raw = (textInput ? textInput.value : fState.textFilter).trim();
  if (!raw) return;

  const tokens = raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const token of tokens) {
    const cleanVal = token.toUpperCase();
    if (!fState.searchChips.some((c) => c.field === "any" && c.value === cleanVal)) {
      fState.searchChips.push({
        id: `chip_${Math.random().toString(36).slice(2, 9)}`,
        field: "any",
        value: cleanVal
      });
    }
  }

  fState.textFilter = "";
  if (textInput) textInput.value = "";
  fState.showAll = false;
  fState.showAllPausedByZoom = false;
  renderFlightMarkers();
  updateFlightPanelUI();
  maybeFetchFlightsIfStale();
}

export function addFlightFilterChip(field, value) {
  if (!value) return;
  const cleanVal = String(value).toUpperCase().trim();
  if (!fState.searchChips.some((c) => c.field === field && c.value === cleanVal)) {
    fState.searchChips.push({
      id: `chip_${Math.random().toString(36).slice(2, 9)}`,
      field,
      value: cleanVal
    });
  }
  fState.showAll = false;
  fState.showAllPausedByZoom = false;
  renderFlightMarkers();
  updateFlightPanelUI();
  const needsLookupFetch =
    ["callsign", "reg", "hex", "squawk"].includes(field) && !cleanVal.includes("*") && !cleanVal.includes("?");
  if (needsLookupFetch) {
    fetchLiveFlights();
  } else {
    maybeFetchFlightsIfStale();
  }
}

export function removeFlightFilterChip(id) {
  fState.searchChips = fState.searchChips.filter((c) => c.id !== id);
  renderFlightMarkers();
  updateFlightPanelUI();
}

export function clearAllFlightChips() {
  fState.searchChips = [];
  renderFlightMarkers();
  updateFlightPanelUI();
}

export function toggleFlightMatchMode() {
  fState.matchMode = fState.matchMode === "or" ? "and" : "or";
  renderFlightMarkers();
  updateFlightPanelUI();
}

export function setFlightTextFilter(val) {
  fState.textFilter = String(val || "");
  if (fState.textFilter.trim()) {
    fState.showAll = false;
    fState.showAllPausedByZoom = false;
  }
  renderFlightMarkers();
  updateFlightPanelUI();
  if (fState.textFilter.trim()) {
    maybeFetchFlightsIfStale();
  }
}

export function toggleFlightEmergencyFilter() {
  fState.emergencyOnly = !fState.emergencyOnly;
  if (fState.emergencyOnly) {
    fState.showAll = false;
    fState.showAllPausedByZoom = false;
  }
  renderFlightMarkers();
  updateFlightPanelUI();
  if (fState.emergencyOnly) {
    maybeFetchFlightsIfStale();
  }
}

export function toggleFlightMilitaryFilter() {
  fState.militaryOnly = !fState.militaryOnly;
  if (fState.militaryOnly) {
    fState.showAll = false;
    fState.showAllPausedByZoom = false;
  }
  renderFlightMarkers();
  updateFlightPanelUI();
  if (fState.militaryOnly) {
    maybeFetchFlightsIfStale();
  }
}

export function toggleFlightAirborneFilter() {
  fState.airborneOnly = !fState.airborneOnly;
  if (fState.airborneOnly) {
    fState.groundOnly = false;
    fState.showAll = false;
    fState.showAllPausedByZoom = false;
  }
  renderFlightMarkers();
  updateFlightPanelUI();
  if (fState.airborneOnly) {
    maybeFetchFlightsIfStale();
  }
}

export function toggleFlightGroundFilter() {
  fState.groundOnly = !fState.groundOnly;
  if (fState.groundOnly) {
    fState.airborneOnly = false;
    fState.showAll = false;
    fState.showAllPausedByZoom = false;
  }
  renderFlightMarkers();
  updateFlightPanelUI();
  if (fState.groundOnly) {
    maybeFetchFlightsIfStale();
  }
}

export function setFlightSort(val) {
  fState.sortBy = val || "callsign";
  renderFlightMarkers();
  updateFlightPanelUI();
}

function computeCourseBearing(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return normalizeTrackAngle((Math.atan2(y, x) * 180) / Math.PI);
}

function updateFlightKinematics(aircraftList) {
  const nowMs = performance.now();
  const seenHex = new Set();
  for (const ac of aircraftList) {
    seenHex.add(ac.hex);
    const prev = flightKinematics.get(ac.hex);
    if (prev) {
      const currPose = getInterpolatedAircraftPose(prev, nowMs);
      let resolvedTrack = ac.track;
      if ((resolvedTrack == null || resolvedTrack === 0) && prev.rawLat != null && prev.rawLon != null) {
        const movedMiles = haversineDistance(prev.rawLat, prev.rawLon, ac.lat, ac.lon);
        if (movedMiles > 0.05) {
          resolvedTrack = Math.round(computeCourseBearing(prev.rawLat, prev.rawLon, ac.lat, ac.lon));
        }
      }
      flightKinematics.set(ac.hex, {
        ac,
        rawLat: ac.lat,
        rawLon: ac.lon,
        startLat: currPose.lat,
        startLon: currPose.lon,
        startTrack: currPose.track,
        startSpeedKts: prev.ac?.speedKts ?? ac.speedKts,
        targetLat: ac.lat,
        targetLon: ac.lon,
        targetTrack: resolvedTrack ?? prev.targetTrack ?? 0,
        updatedAtMs: nowMs,
        blendEndMs: nowMs + BLEND_DURATION_MS
      });
    } else {
      flightKinematics.set(ac.hex, {
        ac,
        rawLat: ac.lat,
        rawLon: ac.lon,
        startLat: ac.lat,
        startLon: ac.lon,
        startTrack: ac.track || 0,
        startSpeedKts: ac.speedKts,
        targetLat: ac.lat,
        targetLon: ac.lon,
        targetTrack: ac.track || 0,
        updatedAtMs: nowMs,
        blendEndMs: nowMs
      });
    }
  }
  for (const hex of flightKinematics.keys()) {
    if (!seenHex.has(hex)) {
      flightKinematics.delete(hex);
    }
  }
  if (fState.followHex && flightPopup && state.mapInstance?.hasLayer(flightPopup)) {
    const followed = flightKinematics.get(fState.followHex)?.ac;
    if (followed) flightPopup.setContent(buildFlightPopupContent(followed));
  }
}

export function focusFlightOnMap(hex) {
  const kin = flightKinematics.get(hex);
  const ac = kin?.ac || fState.data.find((a) => a.hex === hex);
  if (ac && state.mapInstance) {
    startFollowingFlight(ac);
  }
}

/** What to ask for: the middle of the map, the chosen radius and any exact searches. */
function flightQuery() {
  const center = state.mapInstance.getCenter();
  const lookups = fState.searchChips
    .filter((c) => ["callsign", "reg", "hex", "squawk"].includes(c.field) && c.value && !/[*?]/.test(c.value))
    .map((c) => `${c.field}:${encodeURIComponent(c.value)}`);
  return {
    lat: Number(center.lat.toFixed(3)),
    lon: Number(center.lng.toFixed(3)),
    radius: fState.radiusNm,
    lookup: lookups.slice(0, 10).join(",")
  };
}

export async function fetchLiveFlights() {
  if (!state.mapInstance || !isLayerActive("flights")) return;
  fState.loading = true;
  updateFlightPanelUI();

  try {
    const query = flightQuery();
    Object.assign(lastRequest, query, { at: Date.now() });
    // The flight services don't answer browsers directly, so the server asks them
    let path = `/api/flights?lat=${query.lat}&lon=${query.lon}&radius=${query.radius}`;
    if (query.lookup) path += `&lookup=${query.lookup}`;

    const headers = {};
    const adminKey = localStorage.getItem("admin_key") || localStorage.getItem("admin_api_key") || "";
    if (adminKey) headers["X-Admin-Key"] = adminKey;

    const data = await apiRequest(path, { headers });
    const aircraftList = Array.isArray(data?.aircraft) ? data.aircraft : [];

    fState.error = null;
    clearMapLayerError("flights");
    fState.data = aircraftList;
    fState.rawCount = fState.data.length;
    fState.lastFetched = new Date();
    const source = data?.source || "adsblol";
    if (source !== fState.source) {
      fState.source = source;
      // Adding the layer again shows the new source's credit
      if (flightCanvasLayer && state.mapInstance?.hasLayer(flightCanvasLayer)) {
        state.mapInstance.removeLayer(flightCanvasLayer).addLayer(flightCanvasLayer);
      }
    }
    fState.usage = data?.usage || null;
    if (data?.refreshSeconds > 0 && data.refreshSeconds !== fState.refreshSeconds) {
      fState.refreshSeconds = data.refreshSeconds;
      if (fState.timer) startFlightRefresh();
    }
    updateFlightKinematics(fState.data);
  } catch (err) {
    const apiErr =
      err instanceof ApiError
        ? err
        : new ApiError(err?.message || "Unable to reach live flights feed", {
            status: 0,
            code: "NETWORK_ERROR",
            endpoint: "/api/flights",
            method: "GET",
            isNetworkError: true
          });
    if (apiErr.status) {
      console.warn("Live flights API error:", apiErr.status, apiErr.message);
    } else {
      console.error("Failed to query live flights:", err);
    }
    fState.error = apiErr;
    reportMapLayerError("flights", {
      label: "Live Flights",
      statusText: apiErr.status ? `HTTP ${apiErr.status}` : "API Error",
      severity: "error",
      onRetry: () => fetchLiveFlights()
    });
  } finally {
    fState.loading = false;
    renderFlightMarkers();
    updateFlightPanelUI();
  }
}

const WILDCARD_REGEX_CACHE_MAX = 256;
const wildcardRegexCache = new Map(); // normalized pattern -> RegExp | null

let filteredFlightsCache = {
  dataRef: null,
  dataLength: -1,
  filterKey: "",
  result: []
};

function getCompiledWildcardRegex(normalizedPattern) {
  if (wildcardRegexCache.has(normalizedPattern)) {
    return wildcardRegexCache.get(normalizedPattern);
  }
  const regexPattern =
    "^" +
    normalizedPattern
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".") +
    "$";
  let compiled = null;
  try {
    compiled = new RegExp(regexPattern, "i");
  } catch {
    compiled = null;
  }
  if (wildcardRegexCache.size >= WILDCARD_REGEX_CACHE_MAX) {
    const oldestKey = wildcardRegexCache.keys().next().value;
    wildcardRegexCache.delete(oldestKey);
  }
  wildcardRegexCache.set(normalizedPattern, compiled);
  return compiled;
}

function buildChipsSignature(chips) {
  if (!Array.isArray(chips) || chips.length === 0) return "";
  let sig = "";
  for (let i = 0; i < chips.length; i++) {
    const chip = chips[i];
    const field = chip?.field == null ? "" : String(chip.field);
    const value = chip?.value == null ? "" : String(chip.value);
    sig += `${field.length}:${field}|${value.length}:${value};`;
  }
  return sig;
}

export function matchWildcard(str, pattern) {
  if (!str) return false;
  if (!pattern || pattern === "*") return true;
  const s = String(str).toUpperCase().trim();
  const p = String(pattern).toUpperCase().trim();
  if (s === p) return true;

  if (p.includes("*") || p.includes("?")) {
    const regex = getCompiledWildcardRegex(p);
    if (regex) {
      return regex.test(s);
    }
    return s.includes(p.replace(/[*?]/g, ""));
  }

  return s.includes(p);
}

export function matchAircraftField(ac, field, value) {
  if (!value) return true;
  const val = String(value).trim();
  switch (field) {
    case "callsign":
      return matchWildcard(ac.callsign, val);
    case "reg":
      return matchWildcard(ac.registration || ac.reg, val);
    case "hex":
      return matchWildcard(ac.hex, val);
    case "type":
      return matchWildcard(ac.type, val) || matchWildcard(ac.typeDesc, val);
    case "airline":
      return matchWildcard(ac.airline, val) || matchWildcard(ac.operator, val);
    case "squawk":
      return matchWildcard(ac.squawk, val);
    case "any":
      return (
        matchWildcard(ac.callsign, val) ||
        matchWildcard(ac.hex, val) ||
        matchWildcard(ac.registration || ac.reg, val) ||
        matchWildcard(ac.type, val) ||
        matchWildcard(ac.typeDesc, val) ||
        matchWildcard(ac.airline, val) ||
        matchWildcard(ac.operator, val) ||
        matchWildcard(ac.squawk, val)
      );
    default:
      return matchWildcard(ac.callsign, val) || matchWildcard(ac.hex, val);
  }
}

export function applyFlightSorting(list) {
  if (fState.sortBy === "callsign") {
    list.sort((a, b) => (a.callsign || a.hex).localeCompare(b.callsign || b.hex));
  } else if (fState.sortBy === "alt_desc") {
    list.sort((a, b) => (b.altitude || 0) - (a.altitude || 0));
  } else if (fState.sortBy === "alt_asc") {
    list.sort((a, b) => (a.altitude || 0) - (b.altitude || 0));
  } else if (fState.sortBy === "speed_desc") {
    list.sort((a, b) => (b.speedKts || 0) - (a.speedKts || 0));
  } else if (fState.sortBy === "nearest" && state.mapInstance) {
    const c = state.mapInstance.getCenter();
    list.sort((a, b) => {
      const distA = Math.hypot(a.lat - c.lat, a.lon - c.lng);
      const distB = Math.hypot(b.lat - c.lat, b.lon - c.lng);
      return distA - distB;
    });
  }
}

export function getFilteredFlights() {
  const data = Array.isArray(fState.data) ? fState.data : [];
  const showAll = Boolean(fState.showAll);
  const textFilter = String(fState.textFilter || "").trim();
  const emergencyOnly = Boolean(fState.emergencyOnly);
  const militaryOnly = Boolean(fState.militaryOnly);
  const airborneOnly = Boolean(fState.airborneOnly);
  const groundOnly = Boolean(fState.groundOnly);
  const matchMode = fState.matchMode || "or";
  const chips = Array.isArray(fState.searchChips) ? fState.searchChips : [];
  const chipsSig = buildChipsSignature(chips);

  const filterKey = `${showAll ? 1 : 0}|${emergencyOnly ? 1 : 0}|${militaryOnly ? 1 : 0}|${airborneOnly ? 1 : 0}|${groundOnly ? 1 : 0}|${matchMode}|${textFilter.length}:${textFilter}|${chipsSig}`;

  if (
    filteredFlightsCache.dataRef === data &&
    filteredFlightsCache.dataLength === data.length &&
    filteredFlightsCache.filterKey === filterKey
  ) {
    return filteredFlightsCache.result;
  }

  let result;
  if (showAll) {
    result = data.slice();
  } else {
    const hasChips = chips.length > 0;
    const hasTextFilter = Boolean(textFilter);
    const hasPresets = emergencyOnly || militaryOnly || airborneOnly || groundOnly;

    if (!hasChips && !hasTextFilter && !hasPresets) {
      result = [];
    } else {
      const useOrMode = matchMode === "or";
      result = [];
      for (let i = 0; i < data.length; i++) {
        const ac = data[i];
        if (emergencyOnly && !ac.emergency) continue;
        if (militaryOnly && !ac.military) continue;
        if (airborneOnly && ac.onGround) continue;
        if (groundOnly && !ac.onGround) continue;
        if (hasTextFilter && !matchAircraftField(ac, "any", textFilter)) continue;
        if (hasChips) {
          let matched = !useOrMode;
          for (let j = 0; j < chips.length; j++) {
            const chip = chips[j];
            const hit = matchAircraftField(ac, chip.field, chip.value);
            if (useOrMode) {
              if (hit) {
                matched = true;
                break;
              }
            } else if (!hit) {
              matched = false;
              break;
            }
          }
          if (!matched) continue;
        }
        result.push(ac);
      }
    }
  }

  filteredFlightsCache = {
    dataRef: data,
    dataLength: data.length,
    filterKey,
    result
  };
  return result;
}

export function getFilteredAndSortedFlights() {
  const list = getFilteredFlights().slice();
  applyFlightSorting(list);
  return list;
}

export function getAltitudeColor(ac) {
  if (ac.emergency) return getCssToken("--accent-red");
  if (ac.military) return getCssToken("--accent-amber");
  if (ac.onGround) return getCssToken("--text-muted");
  const alt = ac.altitude || 0;
  if (alt < 10000) return getCssToken("--accent-cyan");
  if (alt < 25000) return getCssToken("--accent-blue");
  return getCssToken("--accent-purple");
}

export function buildFlightPopupContent(ac) {
  const altText = ac.onGround ? "On Ground" : ac.altitude != null ? `${ac.altitude.toLocaleString()} ft` : "Unknown";
  const vRate =
    ac.verticalRate != null
      ? ac.verticalRate > 100
        ? ` ${uiIcon("arrowUpRight", 12)} +${ac.verticalRate} fpm`
        : ac.verticalRate < -100
          ? ` ${uiIcon("arrowDownRight", 12)} ${ac.verticalRate} fpm`
          : ` ${uiIcon("arrowLeftRight", 12)} level`
      : "";
  const spdText = ac.speedKts != null ? `${ac.speedKts} kts (${Math.round(ac.speedKts * 1.15078)} mph)` : "Unknown";
  const trackText = ac.track != null ? `${ac.track}°` : "N/A";
  const squawkHtml = ac.emergency
    ? `<span style="color: var(--accent-red-light); font-weight: 700;">${uiIcon("alert", 12)} ${escapeHtml(ac.squawk)} (EMERGENCY)</span>`
    : escapeHtml(ac.squawk || "1200");

  let nearestFacHtml = "";
  if (Array.isArray(state.currentFacilities) && state.currentFacilities.length > 0) {
    let minMiles = Infinity;
    let closestFac = null;
    for (const fac of state.currentFacilities) {
      const lat = fac.lat || fac.latitude;
      const lon = fac.lon || fac.longitude;
      if (lat != null && lon != null) {
        const d = haversineDistance(ac.lat, ac.lon, Number(lat), Number(lon));
        if (d < minMiles) {
          minMiles = d;
          closestFac = fac;
        }
      }
    }
    if (closestFac && minMiles < 100) {
      nearestFacHtml = `
        <div style="grid-column: span 2; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255,255,255,0.12); font-size: var(--font-size-xs); color: var(--text-muted);">
          ${uiIcon("mapPin", 12)} <strong>${minMiles.toFixed(1)} mi</strong> from <span style="color: var(--accent-cyan);">${escapeHtml(closestFac.name)}</span>
        </div>
      `;
    }
  }

  return `
    <div class="flight-popup">
      <div class="flight-popup-header">
        <div>
          <div class="flight-popup-label" style="margin-bottom: 2px;">Flight / Callsign</div>
          <div class="flight-popup-callsign">${escapeHtml(ac.callsign || ac.hex)}</div>
        </div>
        ${ac.military ? '<span class="panel-badge" style="background: rgba(245, 158, 11, 0.2); color: var(--accent-amber); border-color: rgba(245, 158, 11, 0.4);">MILITARY</span>' : ""}
        ${ac.emergency ? '<span class="panel-badge" style="background: rgba(239, 68, 68, 0.25); color: var(--accent-red-light); border-color: var(--accent-red);">EMERGENCY</span>' : ""}
      </div>
      <div class="flight-popup-grid">
        <div>
          <div class="flight-popup-label">Airline / Operator</div>
          <div class="flight-popup-val">${escapeHtml(ac.operator || ac.airline || "Private / Unlisted")}</div>
        </div>
        <div>
          <div class="flight-popup-label">Tail / Registration</div>
          <div class="flight-popup-val">${escapeHtml(ac.reg || ac.registration || "N/A")}</div>
        </div>
        <div>
          <div class="flight-popup-label">Aircraft Model</div>
          <div class="flight-popup-val">${escapeHtml(ac.type || "Unknown")} ${ac.typeDesc ? `(${escapeHtml(ac.typeDesc)})` : ""}</div>
        </div>
        <div>
          <div class="flight-popup-label">Altitude</div>
          <div class="flight-popup-val">${altText}${vRate}</div>
        </div>
        <div>
          <div class="flight-popup-label">Ground Speed</div>
          <div class="flight-popup-val">${spdText}</div>
        </div>
        <div>
          <div class="flight-popup-label">Heading / Track</div>
          <div class="flight-popup-val">${trackText}</div>
        </div>
        <div>
          <div class="flight-popup-label">Squawk</div>
          <div class="flight-popup-val">${squawkHtml}</div>
        </div>
        <div>
          <div class="flight-popup-label">ICAO Hex</div>
          <div class="flight-popup-val" style="font-family: monospace;">${escapeHtml(ac.hex)}</div>
        </div>
        ${nearestFacHtml}
      </div>
      <div style="margin-top: 14px; padding-top: 6px; display: flex; gap: 8px; justify-content: flex-end;">
        <button type="button" class="btn-flight-action" data-click-action="addFlightFilterChip" data-action-arg="callsign" data-action-arg2="${escapeHtml(ac.callsign || ac.hex)}">${uiIcon("plus", 12)} Filter Only This</button>
        <a class="btn-flight-action" href="https://adsb.lol/?icao=${encodeURIComponent(ac.hex)}" target="_blank" rel="noopener noreferrer">${uiIcon("globe", 12)} ADS-B View</a>
      </div>
    </div>
  `;
}

export function renderFlightMarkers() {
  const grp = state.layerGroups.flights;
  if (!grp || !state.mapInstance || !isLayerActive("flights") || typeof L === "undefined") return;
  ensureFlightCanvasAttached();
  if (flightCanvasLayer) {
    flightCanvasLayer.redraw();
  }
}

export function updateFlightPanelUI() {
  const panel = document.getElementById("flight-radar-panel");
  if (!panel || !isLayerActive("flights")) return;

  const currentZoom = state.mapInstance ? state.mapInstance.getZoom() : 8;
  const isZoomPast8 = currentZoom < 8;
  const filtered = getFilteredAndSortedFlights();
  const spinInlineStyle = fState.loading ? "animation: spin 1s linear infinite; display: inline-block;" : "";

  if (fState.boxCollapsed) {
    panel.innerHTML = `
      <div class="flight-panel-header">
        <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="false">
          <span class="flight-live-dot"></span>
          <span>${uiIcon("plane", 13)} LIVE FLIGHTS (${filtered.length}/${fState.rawCount})</span>
        </button>
        <div class="flight-panel-actions">
          ${renderIconButton({
            label: "Refresh flights",
            title: "Refresh Flights",
            className: "btn-flight-action",
            iconHtml: uiIcon("refresh", 13),
            iconStyle: spinInlineStyle,
            attrs: { "data-click-action": "fetchLiveFlights" }
          })}
          <button type="button" class="btn-flight-action" data-click-action="toggleFlightBoxCollapse" title="Expand Flights Panel">▾ Expand</button>
        </div>
      </div>
    `;
    return;
  }

  const chipsHtml = fState.searchChips
    .map((c) => {
      const fieldLabel = c.field === "any" ? "Any" : escapeHtml(c.field);
      return `
      <span class="flight-chip">
        <span>${fieldLabel}: <strong>${escapeHtml(c.value)}</strong></span>
        <button type="button" class="btn-reset chip-remove" data-click-action="removeFlightFilterChip" data-action-arg="${escapeHtml(c.id)}" title="Remove filter" aria-label="Remove filter ${escapeHtml(c.value)}">✕</button>
      </span>
    `;
    })
    .join("");

  let emptyMsg = "No aircraft match active criteria.";
  if (fState.loading) {
    emptyMsg = "Scanning airspace...";
  } else if (
    !fState.showAll &&
    fState.searchChips.length === 0 &&
    !fState.textFilter &&
    !fState.emergencyOnly &&
    !fState.militaryOnly &&
    !fState.airborneOnly &&
    !fState.groundOnly
  ) {
    emptyMsg = "Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.";
  }

  const listRowsHtml =
    filtered.length > 0
      ? filtered
          .slice(0, 50)
          .map((ac) => {
            const altStr = ac.onGround ? "GND" : `${Math.round((ac.altitude || 0) / 1000)}k ft`;
            const trend =
              ac.verticalRate > 100
                ? uiIcon("arrowUpRight", 11)
                : ac.verticalRate < -100
                  ? uiIcon("arrowDownRight", 11)
                  : uiIcon("arrowLeftRight", 11);
            const altColor = getAltitudeColor(ac);
            const isSelected = fState.selectedHex === ac.hex ? "selected" : "";
            return `
          <button type="button" class="btn-reset flight-item-row ${isSelected}" data-click-action="focusFlightOnMap" data-action-arg="${escapeHtml(ac.hex)}">
            <span class="flight-item-callsign">
              <span style="color: ${altColor}; font-size: 12px;">${uiIcon("plane", 12)}</span>
              <span>${escapeHtml(ac.callsign || ac.hex)}</span>
              ${ac.type ? `<span class="flight-item-type">${escapeHtml(ac.type)}</span>` : ""}
              ${ac.emergency ? `<span style="color: var(--accent-red-light); font-weight: 800; font-size: var(--font-size-xs);">${uiIcon("alert", 11)} 7700</span>` : ""}
              ${ac.military ? '<span style="color: var(--accent-amber); font-weight: 800; font-size: var(--font-size-xs);">MIL</span>' : ""}
            </span>
            <span style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${altColor};">
                <span>${trend}</span>
                <span>${altStr}</span>
              </span>
              <span class="flight-item-spd">${ac.speedKts != null ? `${ac.speedKts}kt` : ""}</span>
            </span>
          </button>
        `;
          })
          .join("")
      : `
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: var(--font-size-xs);">
        ${emptyMsg}
        ${!fState.showAll && (fState.searchChips.length > 0 || fState.textFilter) ? '<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>' : ""}
      </div>
    `;

  const existingBody = panel.querySelector(".flight-panel-body");
  if (existingBody) {
    const countBadge = panel.querySelector(".flight-panel-count-badge");
    if (countBadge) {
      countBadge.textContent = fState.showAll
        ? `${filtered.length} all / ${fState.rawCount} tracked`
        : `${filtered.length} matching / ${fState.rawCount} tracked`;
    }
    const spinSpan = panel.querySelector(".flight-refresh-spin");
    if (spinSpan) {
      spinSpan.style.animation = fState.loading ? "spin 1s linear infinite" : "none";
      spinSpan.style.display = fState.loading ? "inline-block" : "";
    }

    const showAllCb = document.getElementById("chk-flight-show-all");
    const zoomHint = document.getElementById("flight-zoom-hint");
    if (showAllCb) {
      showAllCb.checked = fState.showAll;
      showAllCb.disabled = isZoomPast8;
    }
    if (zoomHint) {
      zoomHint.style.display = isZoomPast8 ? "inline" : "none";
    }

    const searchSection = document.getElementById("flight-search-section");
    const allModeBanner = document.getElementById("flight-all-mode-banner");
    if (searchSection) {
      searchSection.style.display = fState.showAll ? "none" : "flex";
    }
    if (allModeBanner) {
      allModeBanner.style.display = fState.showAll ? "block" : "none";
    }

    const settingsTray = document.getElementById("flight-settings-tray");
    if (settingsTray) {
      settingsTray.style.display = fState.settingsOpen ? "flex" : "none";
    }
    const settingsBtn = document.getElementById("btn-flight-settings-toggle");
    if (settingsBtn) {
      settingsBtn.classList.toggle("active", fState.settingsOpen);
    }
    const modeRadiusBtn = document.getElementById("btn-flight-mode-radius");
    if (modeRadiusBtn) {
      modeRadiusBtn.innerHTML = `${uiIcon("settings", 12)} ${fState.radiusNm} NM`;
      modeRadiusBtn.classList.toggle("active", fState.settingsOpen);
    }
    const headerRefreshBtn = document.getElementById("btn-flight-refresh-toggle");
    if (headerRefreshBtn) {
      headerRefreshBtn.classList.toggle("active", fState.autoRefresh);
    }
    const panelRadiusSlider = document.getElementById("flight-panel-radius-slider");
    if (panelRadiusSlider) {
      panelRadiusSlider.value = fState.radiusNm;
    }
    const panelRadiusBadge = document.getElementById("flight-panel-radius-badge");
    if (panelRadiusBadge) {
      panelRadiusBadge.textContent = `${fState.radiusNm} NM`;
    }
    const panelRefreshChk = document.getElementById("chk-flight-panel-refresh");
    if (panelRefreshChk) {
      panelRefreshChk.checked = fState.autoRefresh;
    }

    updateFlightSourceNote();

    const matchModeBtn = panel.querySelector(".flight-match-mode-btn");
    if (matchModeBtn) {
      matchModeBtn.textContent = fState.matchMode === "or" ? "Match: ANY (OR)" : "Match: ALL (AND)";
    }
    const chipsContainer = document.getElementById("flight-chips-list");
    if (chipsContainer) {
      chipsContainer.innerHTML = chipsHtml;
    }
    const clearBtn = document.getElementById("flight-chips-clear-btn");
    if (clearBtn) {
      clearBtn.style.display = fState.searchChips.length > 0 ? "inline" : "none";
    }

    const tableContainer = panel.querySelector(".flight-table-container");
    if (tableContainer) {
      if (fState.error) {
        renderInlineError(tableContainer, {
          title: "Live Flights Unavailable",
          error: fState.error,
          variant: "block",
          retryLabel: "Retry",
          onRetry: () => fetchLiveFlights()
        });
      } else {
        tableContainer.innerHTML = listRowsHtml;
      }
    }

    panel.querySelector("#pill-flight-emergency")?.classList.toggle("active", fState.emergencyOnly);
    panel.querySelector("#pill-flight-military")?.classList.toggle("active", fState.militaryOnly);
    panel.querySelector("#pill-flight-airborne")?.classList.toggle("active", fState.airborneOnly);
    panel.querySelector("#pill-flight-ground")?.classList.toggle("active", fState.groundOnly);

    return;
  }

  panel.innerHTML = `
    <!-- Header -->
    <div class="flight-panel-header">
      <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="true">
        <span class="flight-live-dot"></span>
        <span>LIVE FLIGHT RADAR</span>
        <span class="panel-badge flight-panel-count-badge" style="background: rgba(56, 189, 248, 0.15); color: var(--accent-cyan); border-color: rgba(56, 189, 248, 0.35);">
          ${fState.showAll ? `${filtered.length} all / ${fState.rawCount} tracked` : `${filtered.length} matching / ${fState.rawCount} tracked`}
        </span>
      </button>
      <div class="flight-panel-actions">
        ${renderIconButton({
          label: "Refresh flights",
          title: "Refresh Now",
          className: "btn-flight-action",
          iconHtml: uiIcon("refresh", 13),
          iconClassName: "flight-refresh-spin",
          iconStyle: spinInlineStyle,
          attrs: { "data-click-action": "fetchLiveFlights" }
        })}
        <button type="button" class="btn-flight-action ${fState.autoRefresh ? "active" : ""}" id="btn-flight-refresh-toggle" data-click-action="toggleFlightAutoRefresh" title="Turn automatic refresh on or off">
          ${uiIcon("clock", 12)} Auto
        </button>
        ${renderIconButton({
          id: "btn-flight-settings-toggle",
          label: "Flight options and coverage radius",
          title: "Flight Options & Coverage Radius",
          className: `btn-flight-action ${fState.settingsOpen ? "active" : ""}`.trim(),
          iconHtml: uiIcon("settings", 13),
          attrs: { "data-click-action": "toggleFlightSettingsTray" }
        })}
        ${renderIconButton({
          label: "Minimize flights panel",
          title: "Minimize Panel",
          className: "btn-flight-action",
          iconHtml: uiIcon("minus", 13),
          attrs: { "data-click-action": "toggleFlightBoxCollapse" }
        })}
        ${renderIconButton({
          label: "Disable flights layer",
          title: "Disable Flights Layer",
          className: "btn-flight-action",
          iconHtml: uiIcon("x", 13),
          attrs: {
            "data-click-action": "toggleMapLayer",
            "data-action-arg": "flights",
            "data-action-arg2": "false"
          }
        })}
      </div>
    </div>

    <!-- Body -->
    <div class="flight-panel-body">
      <div class="flight-mode-bar" style="background: rgba(15, 23, 42, 0.6); padding: 7px 10px; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.15); margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <label style="display: flex; align-items: center; gap: 7px; cursor: ${isZoomPast8 ? "not-allowed" : "pointer"}; font-size: var(--font-size-xs); font-weight: 700; color: var(--text-main); user-select: none;">
          <input type="checkbox" id="chk-flight-show-all" ${fState.showAll ? "checked" : ""} ${isZoomPast8 ? "disabled" : ""} data-change-action="toggleFlightShowAll" style="cursor: pointer; width: 15px; height: 15px; accent-color: var(--accent-cyan);">
          <span>${uiIcon("globe", 13)} Show All Flights</span>
        </label>
        <div style="display: flex; align-items: center; gap: 6px;">
          <span id="flight-zoom-hint" style="font-size: var(--font-size-xs); color: var(--accent-amber); display: ${isZoomPast8 ? "inline" : "none"}; font-weight: 600;" title="Zoom into level 8 or closer to view all flights">
            ${uiIcon("alert", 12)} Zoom in to level 8+
          </span>
          <button type="button" class="btn-flight-action ${fState.settingsOpen ? "active" : ""}" id="btn-flight-mode-radius" data-click-action="toggleFlightSettingsTray" title="Configure coverage radius and display settings" style="padding: 2px 6px; font-size: var(--font-size-xs);">
            ${uiIcon("settings", 12)} ${fState.radiusNm} NM
          </button>
        </div>
      </div>

      <div id="flight-settings-tray" style="display: ${fState.settingsOpen ? "flex" : "none"}; flex-direction: column; gap: 9px; background: rgba(8, 14, 26, 0.9); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 6px; padding: 10px 12px; margin-bottom: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.08);">
          <span style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;">${uiIcon("settings", 13)} Flight Layer Settings</span>
          <button type="button" class="btn-reset flight-settings-close-btn" data-click-action="toggleFlightSettingsTray">✕ Close</button>
        </div>
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-slate-light);">Coverage Radius:</span>
            <span id="flight-panel-radius-badge" class="panel-badge" style="background: rgba(56, 189, 248, 0.15); color: var(--accent-cyan);">${fState.radiusNm} NM</span>
          </div>
          <input type="range" id="flight-panel-radius-slider" aria-label="Flight coverage radius" min="25" max="250" step="25" value="${fState.radiusNm}" data-input-action="setFlightRadius" class="mini-slider" style="width: 100%; accent-color: var(--accent-cyan);">
          <div style="display: flex; justify-content: space-between; font-size: var(--font-size-xs); color: var(--text-dim); margin-top: 2px;">
            <span>25 NM (Local)</span>
            <span>150 NM (Standard)</span>
            <span>250 NM (Max)</span>
          </div>
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06);">
          <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-light);">Refresh automatically</span>
          ${renderSwitchToggle({
            id: "chk-flight-panel-refresh",
            label: "Refresh flights automatically",
            checked: Boolean(fState.autoRefresh),
            attrs: { "data-change-action": "toggleFlightAutoRefreshChecked" }
          })}
        </div>
        <p id="flight-source-note" style="margin: 0; font-size: var(--font-size-xs); line-height: 1.4; color: var(--text-muted);">${escapeHtml(flightSourceNote())}</p>
      </div>

      <div id="flight-all-mode-banner" style="display: ${fState.showAll ? "block" : "none"}; padding: 6px 10px; border-radius: 6px; background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); font-size: var(--font-size-xs); color: var(--accent-cyan); margin-bottom: 8px;">
        <span>${uiIcon("globe", 13)} <strong>Show All Active:</strong> Displaying all flights in viewport. Uncheck above to search or filter specific flights.</span>
      </div>

      <div id="flight-search-section" style="display: ${fState.showAll ? "none" : "flex"}; flex-direction: column; gap: 8px;">
        <div class="flight-add-bar">
          <select id="flight-field-input" class="flight-field-select" aria-label="Flight search field">
            <option value="callsign">Flight / Callsign</option>
            <option value="any">Any Field / Text</option>
            <option value="reg">Tail / Reg</option>
            <option value="type">Type (e.g. B738, *73*)</option>
            <option value="airline">Airline (e.g. AAL, DAL*)</option>
            <option value="hex">ICAO Hex</option>
            <option value="squawk">Squawk (e.g. 7700)</option>
          </select>
          <input type="text" id="flight-multi-input" class="flight-search-input" aria-label="Search flights" placeholder="Search (supports * wildcard, e.g. AA*, *738*)..." data-keydown-action="flightMultiInputKeydown">
          <button type="button" class="btn-flight-add" data-click-action="addFlightFilterFromInput">+ Add</button>
        </div>

        <div class="flight-chips-container" id="flight-chips-container">
          <button type="button" class="flight-match-mode-btn" data-click-action="toggleFlightMatchMode" title="Toggle OR vs AND logic">
            ${fState.matchMode === "or" ? "Match: ANY (OR)" : "Match: ALL (AND)"}
          </button>
          <span id="flight-chips-list" style="display: inline-flex; flex-wrap: wrap; gap: 4px;">${chipsHtml}</span>
          <button type="button" id="flight-chips-clear-btn" class="btn-link-reset flight-chips-clear" data-click-action="clearAllFlightChips" style="display: ${fState.searchChips.length > 0 ? "inline" : "none"};">Clear All</button>
        </div>

        <div class="flight-controls-row">
          <div style="display: flex; flex: 1; gap: 4px;">
            <input type="text" id="flight-text-filter-input" class="flight-search-input" aria-label="Filter flights by text" placeholder="Filter any text (* wildcard supported)..." value="${escapeHtml(fState.textFilter)}" data-input-action="setFlightTextFilter" data-keydown-action="flightTextFilterKeydown">
            <button type="button" class="btn-flight-add" data-click-action="addFlightTextFilterAsChip" title="Add as active filter chip">+ Add</button>
          </div>
          <select class="flight-sort-select" aria-label="Sort flights" data-change-action="setFlightSort">
            <option value="callsign" ${fState.sortBy === "callsign" ? "selected" : ""}>Sort: Callsign</option>
            <option value="alt_desc" ${fState.sortBy === "alt_desc" ? "selected" : ""}>Sort: Alt (High-Low)</option>
            <option value="alt_asc" ${fState.sortBy === "alt_asc" ? "selected" : ""}>Sort: Alt (Low-High)</option>
            <option value="speed_desc" ${fState.sortBy === "speed_desc" ? "selected" : ""}>Sort: Speed</option>
            <option value="nearest" ${fState.sortBy === "nearest" ? "selected" : ""}>Sort: Nearest Center</option>
          </select>
        </div>

        <div class="flight-controls-row" style="gap: 4px;">
          <button id="pill-flight-emergency" class="flight-filter-pill ${fState.emergencyOnly ? "active emergency" : ""}" data-click-action="toggleFlightEmergencyFilter">${uiIcon("alert", 12)} Emergency</button>
          <button id="pill-flight-military" class="flight-filter-pill ${fState.militaryOnly ? "active" : ""}" data-click-action="toggleFlightMilitaryFilter">${uiIcon("award", 12)} Military</button>
          <button id="pill-flight-airborne" class="flight-filter-pill ${fState.airborneOnly ? "active" : ""}" data-click-action="toggleFlightAirborneFilter">${uiIcon("planeTakeoff", 12)} Airborne</button>
          <button id="pill-flight-ground" class="flight-filter-pill ${fState.groundOnly ? "active" : ""}" data-click-action="toggleFlightGroundFilter">${uiIcon("planeLanding", 12)} Ground</button>
        </div>
      </div>

      <div class="flight-table-container">
        ${listRowsHtml}
      </div>
    </div>
  `;

  if (fState.error) {
    const tableContainer = panel.querySelector(".flight-table-container");
    if (tableContainer) {
      renderInlineError(tableContainer, {
        title: "Live Flights Unavailable",
        error: fState.error,
        variant: "block",
        retryLabel: "Retry",
        onRetry: () => fetchLiveFlights()
      });
    }
  }
}

registerFlightsModule({
  enableFlightTrackingLayer,
  disableFlightTrackingLayer,
  stopFlightRefresh,
  findIntersectingFlights,
  startFollowingFlight,
  stopFollowingFlight,
  isFollowingFlight
});

if (typeof window !== "undefined") {
  window.enableFlightTrackingLayer = enableFlightTrackingLayer;
  window.disableFlightTrackingLayer = disableFlightTrackingLayer;
  window.toggleFlightShowAll = toggleFlightShowAll;
  window.stopFlightRefresh = stopFlightRefresh;
  window.toggleFlightAutoRefresh = toggleFlightAutoRefresh;
  window.toggleFlightSettingsTray = toggleFlightSettingsTray;
  window.setFlightRadius = setFlightRadius;
  window.toggleFlightBoxCollapse = toggleFlightBoxCollapse;
  window.addFlightFilterFromInput = addFlightFilterFromInput;
  window.addFlightTextFilterAsChip = addFlightTextFilterAsChip;
  window.addFlightFilterChip = addFlightFilterChip;
  window.removeFlightFilterChip = removeFlightFilterChip;
  window.clearAllFlightChips = clearAllFlightChips;
  window.toggleFlightMatchMode = toggleFlightMatchMode;
  window.setFlightTextFilter = setFlightTextFilter;
  window.toggleFlightEmergencyFilter = toggleFlightEmergencyFilter;
  window.toggleFlightMilitaryFilter = toggleFlightMilitaryFilter;
  window.toggleFlightAirborneFilter = toggleFlightAirborneFilter;
  window.toggleFlightGroundFilter = toggleFlightGroundFilter;
  window.setFlightSort = setFlightSort;
  window.focusFlightOnMap = focusFlightOnMap;
  window.fetchLiveFlights = fetchLiveFlights;
}
