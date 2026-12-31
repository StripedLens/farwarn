// web/src/radar/radar.js
// RainViewer Doppler Radar Animation, time scrubbing, IEM fallback, and tile resilience

import { state } from "../core/state.js";
import { uiIcon } from "../core/hazard_icons.js";
import { createManagedInterval } from "../core/polling.js";
import { createTileErrorTracker, reportMapLayerError, clearMapLayerError } from "../map/resilience.js";

const RADAR_REFRESH_MS = 5 * 60 * 1000;
const IEM_TILE_BASE_URL = "https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0";
export const IEM_RADAR_REGIONS = Object.freeze({
  conus: Object.freeze({
    id: "conus",
    label: "CONUS",
    product: "nexrad-n0q-900913",
    url: `${IEM_TILE_BASE_URL}/nexrad-n0q-900913/{z}/{x}/{y}.png`,
    maxNativeZoom: 9
  }),
  alaska: Object.freeze({
    id: "alaska",
    label: "Alaska",
    product: "ridge::AKCOMP-N0Q-0",
    url: `${IEM_TILE_BASE_URL}/ridge::AKCOMP-N0Q-0/{z}/{x}/{y}.png`,
    maxNativeZoom: 9
  }),
  hawaii: Object.freeze({
    id: "hawaii",
    label: "Hawaii",
    product: "ridge::HICOMP-N0Q-0",
    url: `${IEM_TILE_BASE_URL}/ridge::HICOMP-N0Q-0/{z}/{x}/{y}.png`,
    maxNativeZoom: 9
  })
});

let activeRadarTileTracker = null;
let activeRadarTrackedLayer = null;
let radarLayerSource = null; // "rainviewer" | "iem" | null
let radarFallbackReason = "";
let iemViewportListenerMap = null;
let radarInitInFlight = null;
const radarFrameLayers = new Map(); // host + frame path -> buffered tile layer
const failedRadarPreloads = new WeakSet();
let pendingRadarFrame = null; // { layer, onLoad, since } while a requested frame loads behind the visible one
const RADAR_CROSSFADE_MS = 250; // Matches .radar-frame-layer in style.css
const RADAR_FRAME_MAX_WAIT_MS = 8000;
const RADAR_TILE_SIZE = 512;
/** RainViewer allows 100 requests a minute. Playback slows down before that, which leaves room for moving the map. */
const RADAR_REQUESTS_PER_MINUTE = 80;
let radarTileRequests = []; // times of the last minute's requests
let radarMoveListenerMap = null;

/** Whether a frame that isn't loaded yet can be loaded for playback without going over the limit. */
function canLoadRadarFrame(frame) {
  if (radarFrameLayers.has(radarFrameKey(frame, state.radarHost))) return true;
  const now = Date.now();
  radarTileRequests = radarTileRequests.filter((at) => now - at < 60_000);
  const size = state.mapInstance?.getSize?.() || { x: 0, y: 0 };
  const tiles = (Math.ceil(size.x / RADAR_TILE_SIZE) + 1) * (Math.ceil(size.y / RADAR_TILE_SIZE) + 1);
  // A quiet minute always allows one frame, however large the screen is
  return radarTileRequests.length === 0 || radarTileRequests.length + tiles <= RADAR_REQUESTS_PER_MINUTE;
}

/** Hidden frames would each load tiles for the new view, so they're dropped and loaded again when needed. */
function dropHiddenRadarFrames() {
  for (const [key, layer] of radarFrameLayers.entries()) {
    if (layer === state.radarLayer || layer === pendingRadarFrame?.layer) continue;
    radarFrameLayers.delete(key);
    removeRadarLayerFromMap(layer);
  }
}

function normalizeLongitude(lng) {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

export function getIemRadarRegionConfig(regionId = state.radarFallbackRegion) {
  return IEM_RADAR_REGIONS[regionId] || IEM_RADAR_REGIONS.conus;
}

export function detectIemRadarRegion(mapOrCenter = state.mapInstance) {
  let center = mapOrCenter;
  if (mapOrCenter && typeof mapOrCenter.getCenter === "function") {
    center = mapOrCenter.getCenter();
  }
  const lat = Number(center?.lat);
  const rawLng = Number(center?.lng ?? center?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(rawLng)) {
    return "conus";
  }
  const lon = normalizeLongitude(rawLng);
  if (lat >= 50 && (lon <= -129 || lon >= 170)) {
    return "alaska";
  }
  if (lat >= 15 && lat <= 28 && lon >= -165 && lon <= -150) {
    return "hawaii";
  }
  return "conus";
}

export function formatRadarFallbackNotice(
  mode = state.radarMode,
  regionId = state.radarFallbackRegion,
  nextRetryAt = state.radarNextRetryAt
) {
  if (mode === "animated") return "";
  const regionLabel = getIemRadarRegionConfig(regionId).label;
  const countdown = formatRadarRetryCountdown(nextRetryAt);
  const suffix = countdown ? ` Retrying in ${countdown}.` : "";
  if (mode === "unavailable") {
    return `Radar tile feeds unavailable (${regionLabel}).${suffix}`;
  }
  return `Animated RainViewer unavailable. Showing static IEM radar (${regionLabel}).${suffix}`;
}

function reportIemFallbackWarning(regionId = state.radarFallbackRegion, reason = radarFallbackReason) {
  if (state.radarEnabled === false) return;
  const regionCfg = getIemRadarRegionConfig(regionId);
  const cleanReason = String(reason || "").trim();
  const statusText = cleanReason
    ? `Static IEM (${regionCfg.label}) — ${cleanReason}`
    : `Static IEM (${regionCfg.label})`;
  reportMapLayerError("radar", {
    label: "Radar",
    statusText,
    severity: "warning",
    onRetry: () => retryAnimatedRadar()
  });
}

function handleIemViewportMoveEnd() {
  if (state.radarEnabled === false || radarLayerSource !== "iem") return;
  if (state.radarMode !== "static_fallback" && state.radarMode !== "unavailable") return;
  const nextRegion = detectIemRadarRegion(state.mapInstance);
  if (nextRegion === state.radarFallbackRegion && state.radarLayer) return;
  mountIemFallbackLayer(nextRegion);
  if (state.radarMode === "unavailable") {
    state.radarMode = "static_fallback";
  }
  reportIemFallbackWarning(nextRegion, radarFallbackReason);
  syncRadarControlsUI();
}

function attachIemViewportRegionListener() {
  const map = state.mapInstance;
  if (!map || typeof map.on !== "function") return;
  if (iemViewportListenerMap === map) return;
  detachIemViewportRegionListener();
  map.on("moveend", handleIemViewportMoveEnd);
  iemViewportListenerMap = map;
}

function detachIemViewportRegionListener() {
  if (iemViewportListenerMap && typeof iemViewportListenerMap.off === "function") {
    iemViewportListenerMap.off("moveend", handleIemViewportMoveEnd);
  }
  iemViewportListenerMap = null;
}

function mountIemFallbackLayer(regionId) {
  const regionCfg = getIemRadarRegionConfig(regionId);
  state.radarFallbackRegion = regionCfg.id;
  if (typeof L === "undefined") return;
  detachRadarLayer();
  state.radarLayer = L.tileLayer(regionCfg.url, {
    format: "image/png",
    transparent: true,
    opacity: state.radarOpacity,
    attribution: "NOAA NEXRAD / IEM",
    zIndex: 200,
    maxNativeZoom: regionCfg.maxNativeZoom,
    maxZoom: 19
  });
  radarLayerSource = "iem";
  attachRadarTileResilience(state.radarLayer, "iem");
  const grp = state.layerGroups.radar;
  if (grp) {
    grp.addLayer(state.radarLayer);
  } else if (state.radarEnabled && state.mapInstance) {
    state.radarLayer.addTo(state.mapInstance);
  }
}

function radarFrameKey(frame, hostUrl) {
  return `${hostUrl}${frame.path}`;
}

function ensureRadarRefreshInterval() {
  if (!radarRefreshController) {
    radarRefreshController = createManagedInterval(() => initAnimatedRadar(), RADAR_REFRESH_MS, {
      shouldRun: () => state.radarEnabled !== false,
      onTimerChange: (id) => {
        state.radarRefreshInterval = id;
      }
    });
    radarRefreshController.start();
  } else {
    radarRefreshController.sync();
  }
}

function stopRadarCountdownTimer() {
  if (state.radarCountdownTimer) {
    clearInterval(state.radarCountdownTimer);
    state.radarCountdownTimer = null;
  }
}

function startRadarCountdownTimer() {
  stopRadarCountdownTimer();
  if (!state.radarNextRetryAt) return;
  state.radarCountdownTimer = setInterval(() => {
    if (state.radarMode === "animated" || !state.radarNextRetryAt) {
      stopRadarCountdownTimer();
      return;
    }
    updateRadarCountdownText();
  }, 1000);
}

export function formatRadarRetryCountdown(nextRetryAt = state.radarNextRetryAt, nowMs = Date.now()) {
  if (!nextRetryAt) return "";
  const remainingSec = Math.max(0, Math.ceil((nextRetryAt - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, "0")}s`;
  }
  return `${secs}s`;
}

function updateRadarCountdownText() {
  if (typeof document === "undefined") return;
  const noticeEl = document.getElementById("radar-fallback-notice");
  if (!noticeEl) return;
  if (state.radarMode === "animated") {
    noticeEl.style.display = "none";
    return;
  }
  noticeEl.textContent = formatRadarFallbackNotice(state.radarMode, state.radarFallbackRegion, state.radarNextRetryAt);
  noticeEl.style.display = "block";
}

function detachRadarTileResilience() {
  if (activeRadarTileTracker && activeRadarTrackedLayer) {
    activeRadarTileTracker.detach(activeRadarTrackedLayer);
  }
  activeRadarTileTracker = null;
  activeRadarTrackedLayer = null;
}

function removeRadarLayerFromMap(layer) {
  if (!layer) return;
  const grp = state.layerGroups.radar;
  if (grp && typeof grp.removeLayer === "function") {
    grp.removeLayer(layer);
  } else if (state.mapInstance && typeof state.mapInstance.removeLayer === "function") {
    state.mapInstance.removeLayer(layer);
  }
}

/** Drops frames that left the feed. The visible image is only forgotten here; it leaves the map when replaced. */
function pruneStaleRadarFrameLayers(frames, hostUrl) {
  const validKeys = new Set((frames || []).filter((f) => f?.path).map((f) => radarFrameKey(f, hostUrl)));
  for (const [key, layer] of radarFrameLayers.entries()) {
    if (validKeys.has(key)) continue;
    radarFrameLayers.delete(key);
    if (pendingRadarFrame?.layer === layer) cancelPendingRadarFrame();
    if (layer === state.radarLayer) continue;
    if (activeRadarTrackedLayer === layer) detachRadarTileResilience();
    removeRadarLayerFromMap(layer);
  }
}

function detachRadarLayer() {
  cancelPendingRadarFrame();
  detachRadarTileResilience();
  for (const layer of radarFrameLayers.values()) {
    removeRadarLayerFromMap(layer);
  }
  radarFrameLayers.clear();
  if (state.radarLayer) {
    removeRadarLayerFromMap(state.radarLayer);
  }
  state.radarLayer = null;
  radarLayerSource = null;
}

function attachRadarTileResilience(layer, sourceType) {
  if (!layer) return;
  detachRadarTileResilience();
  activeRadarTileTracker = createTileErrorTracker({
    threshold: 3,
    windowMs: 4000,
    isActive: () => (state.radarLayer === layer || pendingRadarFrame?.layer === layer) && state.radarEnabled,
    onDegraded: (failedCount) => {
      if (sourceType === "rainviewer") {
        initIemFallbackRadar("RainViewer radar tiles failed");
        return;
      }
      state.radarMode = "unavailable";
      syncRadarControlsUI();
      reportMapLayerError("radar", {
        label: "Radar Tiles",
        statusText: `${failedCount} failed`,
        severity: "error",
        onRetry: () => retryAnimatedRadar()
      });
    },
    onRecovered: () => {
      if (sourceType === "iem") {
        if (state.radarMode === "unavailable") {
          state.radarMode = "static_fallback";
          syncRadarControlsUI();
        }
        reportIemFallbackWarning(state.radarFallbackRegion, radarFallbackReason);
        return;
      }
      clearMapLayerError("radar");
    }
  });
  activeRadarTileTracker.attach(layer);
  activeRadarTrackedLayer = layer;
}

export function syncRadarControlsUI() {
  if (typeof document === "undefined") return;
  const isAnimated = state.radarMode === "animated" && Array.isArray(state.radarFrames) && state.radarFrames.length > 0;
  const isFallback = state.radarMode === "static_fallback";
  const isUnavailable = state.radarMode === "unavailable";

  const badgeEl = document.getElementById("radar-mode-badge");
  if (badgeEl) {
    if (isFallback) {
      badgeEl.textContent = "Static Fallback (IEM)";
      badgeEl.className = "radar-mode-badge static-fallback";
      badgeEl.style.display = "inline-flex";
    } else if (isUnavailable) {
      badgeEl.textContent = "Radar Unavailable";
      badgeEl.className = "radar-mode-badge unavailable";
      badgeEl.style.display = "inline-flex";
    } else {
      badgeEl.textContent = "";
      badgeEl.className = "radar-mode-badge";
      badgeEl.style.display = "none";
    }
  }

  updateRadarCountdownText();

  const controlsWrap = document.getElementById("radar-playback-controls");
  if (controlsWrap) {
    if (controlsWrap?.classList && typeof controlsWrap.classList.toggle === "function") {
      controlsWrap.classList.toggle("radar-playback-disabled", !isAnimated);
    }
  }

  const playBtn = document.getElementById("radar-play-btn");
  if (playBtn) {
    playBtn.disabled = !isAnimated;
    if (!isAnimated) {
      playBtn.innerHTML = uiIcon("play", 13);
      playBtn.title = "Playback unavailable in static fallback mode";
      playBtn.setAttribute?.("aria-label", "Radar playback unavailable in static fallback mode");
    } else {
      playBtn.innerHTML = uiIcon(state.radarIsPlaying ? "pause" : "play", 13);
      playBtn.title = "Play/Pause";
      playBtn.setAttribute?.("aria-label", state.radarIsPlaying ? "Pause radar animation" : "Play radar animation");
    }
  }

  const timeSlider = document.getElementById("radar-time-slider");
  if (timeSlider) {
    timeSlider.disabled = !isAnimated;
    if (isAnimated) {
      timeSlider.max = String(state.radarFrames.length - 1);
      timeSlider.value = String(state.radarFrameIndex);
    } else {
      timeSlider.max = "0";
      timeSlider.value = "0";
    }
  }

  const tsEl = document.getElementById("radar-timestamp");
  if (tsEl && !isAnimated) {
    tsEl.textContent = isUnavailable ? "UNAVAILABLE" : "PAUSED (STATIC)";
  }

  const retryBtn = document.getElementById("radar-retry-btn");
  if (retryBtn) {
    retryBtn.style.display = isAnimated ? "none" : "block";
  }
}

export async function initAnimatedRadar() {
  ensureRadarRefreshInterval();
  if (radarInitInFlight) {
    return radarInitInFlight;
  }
  radarInitInFlight = (async () => {
    try {
      const res = await fetch("https://api.rainviewer.com/public/weather-maps.json");
      if (!res.ok) throw new Error(`RainViewer HTTP ${res.status}`);
      const data = await res.json();
      const host = data.host || "https://tilecache.rainviewer.com";
      const pastFrames = Array.isArray(data?.radar?.past) ? data.radar.past : [];
      if (pastFrames.length === 0) {
        initIemFallbackRadar("RainViewer returned no radar frames");
        return false;
      }

      pruneStaleRadarFrameLayers(pastFrames, host);

      state.radarHost = host;
      state.radarFrames = pastFrames;
      state.radarFrameIndex = pastFrames.length - 1; // Start at latest scan
      state.radarMode = "animated";
      state.radarFallbackRegion = null;
      radarFallbackReason = "";
      state.radarNextRetryAt = null;
      stopRadarCountdownTimer();
      detachIemViewportRegionListener();
      clearMapLayerError("radar");

      showRadarFrame(state.radarFrameIndex, host);
      syncRadarControlsUI();
      return true;
    } catch (err) {
      console.warn("RainViewer animated radar load fallback to IEM:", err?.message || err);
      initIemFallbackRadar(err?.message || "RainViewer unavailable");
      return false;
    } finally {
      radarInitInFlight = null;
    }
  })();
  return radarInitInFlight;
}

export async function retryAnimatedRadar() {
  const retryBtn = typeof document !== "undefined" ? document.getElementById("radar-retry-btn") : null;
  if (retryBtn) {
    retryBtn.disabled = true;
    retryBtn.textContent = "Retrying...";
  }
  try {
    return await initAnimatedRadar();
  } finally {
    const btn = typeof document !== "undefined" ? document.getElementById("radar-retry-btn") : null;
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Retry Animated";
    }
  }
}

function cancelPendingRadarFrame() {
  if (!pendingRadarFrame) return;
  pendingRadarFrame.layer.off?.("load", pendingRadarFrame.onLoad);
  pendingRadarFrame = null;
}

function getOrCreateRadarFrameLayer(frame, hostUrl) {
  const grp = state.layerGroups.radar;
  const key = radarFrameKey(frame, hostUrl);
  let layer = radarFrameLayers.get(key);
  if (!layer) {
    layer = L.tileLayer(`${key}/${RADAR_TILE_SIZE}/{z}/{x}/{y}/2/1_1.png`, {
      // Each tile covers four usual ones, so the feed's last level (7) is the map's level 8
      tileSize: RADAR_TILE_SIZE,
      zoomOffset: -1,
      minNativeZoom: 1,
      opacity: 0,
      zIndex: 200,
      maxNativeZoom: 8,
      maxZoom: 19,
      attribution: "Radar: RainViewer",
      className: "radar-frame-layer"
    });
    layer.on?.("tileloadstart", () => radarTileRequests.push(Date.now()));
    if (radarMoveListenerMap !== state.mapInstance) {
      radarMoveListenerMap = state.mapInstance;
      radarMoveListenerMap?.on?.("movestart", dropHiddenRadarFrames);
    }
    radarFrameLayers.set(key, layer);
    if (grp && typeof grp.addLayer === "function") {
      grp.addLayer(layer);
    } else if (state.radarEnabled) {
      layer.addTo(state.mapInstance);
    }
  } else if (grp && typeof grp.hasLayer === "function" && !grp.hasLayer(layer)) {
    grp.addLayer(layer);
  }
  return layer;
}

/** Loads the next playback frame behind the visible one, so playback rarely has to wait. */
function preloadNextRadarFrame() {
  if (!state.radarIsPlaying || state.radarFrames.length < 2) return;
  const frame = state.radarFrames[(state.radarFrameIndex + 1) % state.radarFrames.length];
  if (radarFrameLayers.has(radarFrameKey(frame, state.radarHost)) || !canLoadRadarFrame(frame)) return;
  const layer = getOrCreateRadarFrameLayer(frame, state.radarHost);
  layer.on?.("tileerror", () => {
    // Shown frames have their own error tracking; one that failed while hidden is loaded afresh when shown.
    if (layer !== state.radarLayer && layer !== pendingRadarFrame?.layer) failedRadarPreloads.add(layer);
  });
}

/** Swaps the visible radar image. The outgoing image stays on the map until the crossfade ends. */
function activateRadarFrame(layer, frame) {
  cancelPendingRadarFrame();
  const outgoing = state.radarLayer;
  state.radarLayer = layer;
  layer.setOpacity?.(state.radarOpacity);
  if (outgoing && outgoing !== layer) {
    outgoing.setOpacity?.(0);
    const isBuffered = Array.from(radarFrameLayers.values()).includes(outgoing);
    if (!isBuffered) setTimeout(() => removeRadarLayerFromMap(outgoing), RADAR_CROSSFADE_MS);
  }

  if (typeof document !== "undefined") {
    const index = state.radarFrames.indexOf(frame);
    const timeSlider = document.getElementById("radar-time-slider");
    if (timeSlider) {
      timeSlider.disabled = false;
      timeSlider.max = String(state.radarFrames.length - 1);
      timeSlider.value = String(index);
    }
    const tsEl = document.getElementById("radar-timestamp");
    if (tsEl) {
      const scanDate = new Date(frame.time * 1000);
      const isLatest = index === state.radarFrames.length - 1;
      tsEl.textContent = `${isLatest ? "Live: " : "Loop: "}${scanDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    }
  }
  preloadNextRadarFrame();
}

/**
 * Requests a radar frame. The image already on the map stays until the requested one has fully loaded;
 * a newer request replaces one that is still loading.
 */
export function showRadarFrame(index, hostUrl = state.radarHost || "https://tilecache.rainviewer.com") {
  if (!state.radarFrames || state.radarFrames.length === 0 || !state.mapInstance || typeof L === "undefined") return;
  const frame = state.radarFrames[index];
  if (!frame) return;

  radarLayerSource = "rainviewer";
  cancelPendingRadarFrame();

  const cached = radarFrameLayers.get(radarFrameKey(frame, hostUrl));
  if (cached && failedRadarPreloads.has(cached)) {
    failedRadarPreloads.delete(cached);
    removeRadarLayerFromMap(cached);
    radarFrameLayers.delete(radarFrameKey(frame, hostUrl));
  }

  const layer = getOrCreateRadarFrameLayer(frame, hostUrl);
  if (activeRadarTrackedLayer !== layer) {
    attachRadarTileResilience(layer, "rainviewer");
  }

  // With nothing on the map yet there is no image to hold, so tiles appear as they arrive.
  if (!state.radarLayer || layer === state.radarLayer || !layer.isLoading?.()) {
    activateRadarFrame(layer, frame);
    return;
  }
  const onLoad = () => activateRadarFrame(layer, frame);
  pendingRadarFrame = { layer, onLoad, since: Date.now() };
  layer.on("load", onLoad);
}

/**
 * One playback tick: waits for the frame still loading, but skips it after RADAR_FRAME_MAX_WAIT_MS. Frames that would
 * go over the feed's request limit are left out until there is room, so playback keeps moving with the loaded ones.
 */
export function advanceRadarPlayback() {
  if (pendingRadarFrame && Date.now() - pendingRadarFrame.since < RADAR_FRAME_MAX_WAIT_MS) return;
  const count = state.radarFrames.length;
  for (let step = 1; step < count; step++) {
    const next = (state.radarFrameIndex + step) % count;
    if (!canLoadRadarFrame(state.radarFrames[next])) continue;
    state.radarFrameIndex = next;
    showRadarFrame(next);
    return;
  }
}

export function initIemFallbackRadar(reason = "") {
  if (radarAnimationController) {
    radarAnimationController.stop();
    radarAnimationController = null;
  }
  if (state.radarAnimationTimer) {
    clearInterval(state.radarAnimationTimer);
    state.radarAnimationTimer = null;
  }
  state.radarIsPlaying = false;
  state.radarFrames = [];
  state.radarFrameIndex = 0;
  state.radarMode = "static_fallback";
  radarFallbackReason = String(reason || "").trim();
  state.radarNextRetryAt = Date.now() + RADAR_REFRESH_MS;
  ensureRadarRefreshInterval();
  startRadarCountdownTimer();

  const targetRegion = detectIemRadarRegion(state.mapInstance);
  if (
    typeof L !== "undefined" &&
    (radarLayerSource !== "iem" || state.radarFallbackRegion !== targetRegion || !state.radarLayer)
  ) {
    mountIemFallbackLayer(targetRegion);
  } else {
    state.radarFallbackRegion = targetRegion;
  }

  if (state.radarEnabled !== false) {
    attachIemViewportRegionListener();
    reportIemFallbackWarning(targetRegion, radarFallbackReason);
  } else {
    detachIemViewportRegionListener();
  }

  syncRadarControlsUI();
}

export function toggleRadarAnimation() {
  const btn = typeof document !== "undefined" ? document.getElementById("radar-play-btn") : null;
  if (state.radarMode !== "animated" || !state.radarFrames || state.radarFrames.length === 0) {
    if (radarAnimationController) {
      radarAnimationController.stop();
      radarAnimationController = null;
    }
    if (state.radarIsPlaying) {
      state.radarIsPlaying = false;
      if (state.radarAnimationTimer) {
        clearInterval(state.radarAnimationTimer);
        state.radarAnimationTimer = null;
      }
    }
    syncRadarControlsUI();
    return;
  }
  if (state.radarIsPlaying) {
    state.radarIsPlaying = false;
    if (radarAnimationController) {
      radarAnimationController.stop();
      radarAnimationController = null;
    }
    if (state.radarAnimationTimer) {
      clearInterval(state.radarAnimationTimer);
      state.radarAnimationTimer = null;
    }
    if (btn) {
      btn.innerHTML = uiIcon("play", 13);
      btn.setAttribute?.("aria-label", "Play radar animation");
    }
  } else {
    state.radarIsPlaying = true;
    if (btn) {
      btn.innerHTML = uiIcon("pause", 13);
      btn.setAttribute?.("aria-label", "Pause radar animation");
    }

    if (radarAnimationController) radarAnimationController.stop();
    radarAnimationController = createManagedInterval(advanceRadarPlayback, 700, {
      shouldRun: () => Boolean(state.radarEnabled && state.radarIsPlaying && state.radarMode === "animated"),
      onTimerChange: (id) => {
        state.radarAnimationTimer = id;
      }
    });
    radarAnimationController.start();
    preloadNextRadarFrame();
  }
}

export function onRadarTimeSlider(val) {
  if (state.radarMode !== "animated" || !state.radarFrames || state.radarFrames.length === 0) return;
  const idx = Number(val);
  state.radarFrameIndex = idx;
  if (state.radarIsPlaying) {
    toggleRadarAnimation(); // Pause on manual scrub
  }
  showRadarFrame(idx);
}

export function toggleRadarLayer() {
  if (!state.mapInstance) return;
  const target = state.layerGroups.radar || state.radarLayer;
  if (!target) return;

  if (state.mapInstance.hasLayer(target)) {
    state.mapInstance.removeLayer(target);
    state.radarEnabled = false;
    detachIemViewportRegionListener();
    clearMapLayerError("radar");
  } else {
    state.mapInstance.addLayer(target);
    state.radarEnabled = true;
    if (!state.radarLayer) {
      initAnimatedRadar();
    }
  }
  syncRadarControllers();
  if (typeof window !== "undefined" && typeof window.saveUserMapSettings === "function") window.saveUserMapSettings();
}

export function setRadarOpacity(val) {
  const num = Number(val);
  state.radarOpacity = num / 100;
  for (const layer of radarFrameLayers.values()) {
    if (layer !== state.radarLayer && typeof layer.setOpacity === "function") {
      layer.setOpacity(0);
    }
  }
  if (state.radarLayer && typeof state.radarLayer.setOpacity === "function") {
    state.radarLayer.setOpacity(state.radarOpacity);
  }
  if (typeof document !== "undefined") {
    const label = document.getElementById("radar-opacity-val");
    if (label) label.textContent = `${num}%`;
    const slider = document.getElementById("radar-opacity-slider");
    if (slider) slider.value = String(num);
  }
  syncRadarControllers();
  if (typeof window !== "undefined" && typeof window.saveUserMapSettings === "function") window.saveUserMapSettings();
}

// Compatibility hooks for visibility-aware polling controller (PR #54)
let radarRefreshController = null;
let radarAnimationController = null;

export function syncRadarControllers() {
  if (radarRefreshController) radarRefreshController.sync();
  if (radarAnimationController) radarAnimationController.sync();
  if (state.radarEnabled === false) {
    detachIemViewportRegionListener();
  } else if (
    radarLayerSource === "iem" &&
    (state.radarMode === "static_fallback" || state.radarMode === "unavailable")
  ) {
    attachIemViewportRegionListener();
    const targetRegion = detectIemRadarRegion(state.mapInstance);
    if (targetRegion !== state.radarFallbackRegion || !state.radarLayer) {
      mountIemFallbackLayer(targetRegion);
      if (state.radarMode === "unavailable") {
        state.radarMode = "static_fallback";
      }
      syncRadarControlsUI();
    }
    if (state.radarMode === "static_fallback") {
      reportIemFallbackWarning(state.radarFallbackRegion, radarFallbackReason);
    }
  }
}

export function stopRadarTimers() {
  if (radarRefreshController) {
    radarRefreshController.stop();
    radarRefreshController = null;
  }
  if (radarAnimationController) {
    radarAnimationController.stop();
    radarAnimationController = null;
  }
  stopRadarCountdownTimer();
  detachIemViewportRegionListener();
  state.radarIsPlaying = false;
  if (typeof document !== "undefined") {
    const btn = document.getElementById("radar-play-btn");
    if (btn) {
      btn.innerHTML = uiIcon("play", 13);
      btn.setAttribute?.("aria-label", "Play radar animation");
    }
  }
}
