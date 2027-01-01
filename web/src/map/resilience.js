// web/src/map/resilience.js
// Map Resilience Status Bar, debounced tile error tracker, and Leaflet CDN fallback banner.

import { escapeHtml } from "../core/utils.js";
import { uiIcon } from "../core/hazard_icons.js";
import { logDiagnostic } from "../core/diagnostics.js";

const layerErrors = new Map();
const layerStatuses = new Map();
let barCollapsed = false;

const LEAFLET_JS_URL = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const LEAFLET_JS_INTEGRITY = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";

/**
 * Report or update a genuine degraded/failing map layer in the Map Resilience Status Bar.
 * Never use for routine loading, zoom guidance, or empty viewports; use reportMapLayerStatus instead.
 * Plain user-facing copy only (never raw stack traces).
 */
export function reportMapLayerError(
  layerKey,
  {
    label = "Map Layer",
    statusText = "Unavailable",
    severity = "error", // "warning" | "error"
    onRetry = null,
    secondaryAction = null
  } = {}
) {
  if (!layerKey) return;
  layerErrors.set(layerKey, {
    key: layerKey,
    label: String(label),
    statusText: String(statusText),
    severity: severity === "warning" ? "warning" : "error",
    onRetry: typeof onRetry === "function" ? onRetry : null,
    secondaryAction:
      secondaryAction && typeof secondaryAction.onClick === "function"
        ? { label: String(secondaryAction.label || "Action"), onClick: secondaryAction.onClick }
        : null,
    updatedAt: Date.now()
  });
  renderMapResilienceBar();
}

/**
 * Clear a single layer's error chip when it recovers or is disabled.
 */
export function clearMapLayerError(layerKey) {
  if (!layerKey) return;
  if (layerErrors.delete(layerKey)) {
    renderMapResilienceBar();
  }
}

/**
 * Clear all layer error chips (e.g. on reset or tests).
 */
export function clearAllMapLayerErrors() {
  layerErrors.clear();
  barCollapsed = false;
  renderMapResilienceBar();
}

/**
 * Return a snapshot array of currently active map layer errors.
 */
export function getMapLayerErrors() {
  return Array.from(layerErrors.values());
}

/**
 * Report or update a neutral, non-warning map layer status chip (e.g. active loading,
 * zoom-in guidance, or viewport truncation) outside the Map Issue collapse counter.
 */
export function reportMapLayerStatus(layerKey, { label = "Map Layer", statusText = "", kind = "info" } = {}) {
  if (!layerKey) return;
  const text = String(statusText || "").trim();
  if (!text) {
    clearMapLayerStatus(layerKey);
    return;
  }
  layerStatuses.set(layerKey, {
    key: layerKey,
    label: String(label),
    statusText: text,
    kind: kind === "loading" ? "loading" : "info",
    updatedAt: Date.now()
  });
  renderMapStatusStrip();
}

/**
 * Clear a single layer's neutral status chip.
 */
export function clearMapLayerStatus(layerKey) {
  if (!layerKey) return;
  if (layerStatuses.delete(layerKey)) {
    renderMapStatusStrip();
  }
}

/**
 * Clear all neutral map layer status chips (e.g. on reset or tests).
 */
export function clearAllMapLayerStatuses() {
  layerStatuses.clear();
  renderMapStatusStrip();
}

/**
 * Return a snapshot array of currently active neutral map layer status chips.
 */
export function getMapLayerStatuses() {
  return Array.from(layerStatuses.values());
}

/**
 * Ensure #map-status-strip exists inside #map-overlay-top-bar (or #map-container)
 * and render subtle neutral status chips outside #map-resilience-bar.
 * Stays completely hidden when idle or when the Leaflet engine banner is active.
 */
export function renderMapStatusStrip() {
  if (typeof document === "undefined") return;
  const parent = document.getElementById("map-overlay-top-bar") || document.getElementById("map-container");
  let strip = document.getElementById("map-status-strip");

  if (!strip && parent) {
    strip = document.createElement("div");
    strip.id = "map-status-strip";
    strip.className = "map-status-strip";
    if (typeof strip.setAttribute === "function") {
      strip.setAttribute("role", "status");
      strip.setAttribute("aria-live", "polite");
      strip.setAttribute("aria-label", "Map layer activity");
    }
    parent.appendChild(strip);
  }
  if (!strip) return;

  const engineBanner = document.getElementById("map-engine-unavailable-banner");
  if (layerStatuses.size === 0 || engineBanner) {
    strip.style.display = "none";
    strip.innerHTML = "";
    return;
  }

  strip.style.display = "flex";
  strip.innerHTML = "";

  const chipsWrap = document.createElement("div");
  chipsWrap.className = "map-status-chips";

  for (const entry of layerStatuses.values()) {
    const chip = document.createElement("div");
    chip.className = `map-status-chip ${entry.kind}`;
    if (typeof chip.setAttribute === "function") {
      chip.setAttribute("data-layer-key", entry.key);
    }

    const dot = document.createElement("span");
    dot.className = "map-status-dot";
    if (typeof dot.setAttribute === "function") dot.setAttribute("aria-hidden", "true");
    chip.appendChild(dot);

    const text = document.createElement("span");
    text.className = "map-status-text";
    text.textContent = `${entry.label}: ${entry.statusText}`;
    chip.appendChild(text);

    chipsWrap.appendChild(chip);
  }

  strip.appendChild(chipsWrap);
}

/**
 * Toggle collapsed/expanded state of the Map Resilience Status Bar.
 */
export function toggleMapResilienceBarCollapse() {
  barCollapsed = !barCollapsed;
  renderMapResilienceBar();
}

/**
 * Ensure #map-resilience-bar exists inside #map-container and render active chips.
 * Stays completely hidden when all layers are healthy (zero visual clutter).
 */
export function renderMapResilienceBar() {
  if (typeof document === "undefined") return;
  const mapContainer = document.getElementById("map-container");
  let bar = document.getElementById("map-resilience-bar");

  if (!bar && mapContainer) {
    bar = document.createElement("div");
    bar.id = "map-resilience-bar";
    bar.className = "map-resilience-bar";
    if (typeof bar.setAttribute === "function") {
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Map layer status");
    }
    mapContainer.appendChild(bar);
  }
  if (!bar) return;

  // Hide resilience bar if Leaflet engine banner is currently covering the map canvas
  const engineBanner = document.getElementById("map-engine-unavailable-banner");
  if (layerErrors.size === 0 || engineBanner) {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }

  bar.style.display = "flex";
  bar.classList.toggle("collapsed", barCollapsed);

  const entries = Array.from(layerErrors.values());
  const issueCount = entries.length;

  if (barCollapsed) {
    bar.innerHTML = "";
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "map-resilience-collapsed-pill";
    pill.innerHTML = `${uiIcon("alert", 13)} ${issueCount} Map ${issueCount === 1 ? "Issue" : "Issues"} ▾`;
    if (typeof pill.addEventListener === "function") {
      pill.addEventListener("click", (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        toggleMapResilienceBarCollapse();
      });
    }
    bar.appendChild(pill);
    return;
  }

  bar.innerHTML = "";
  const chipsWrap = document.createElement("div");
  chipsWrap.className = "map-resilience-chips";

  for (const entry of entries) {
    const chip = document.createElement("div");
    chip.className = `map-resilience-chip ${entry.severity}`;
    if (typeof chip.setAttribute === "function") {
      chip.setAttribute("data-layer-key", entry.key);
    }

    const dot = document.createElement("span");
    dot.className = "map-resilience-dot";
    if (typeof dot.setAttribute === "function") dot.setAttribute("aria-hidden", "true");
    chip.appendChild(dot);

    const text = document.createElement("span");
    text.className = "map-resilience-text";
    text.textContent = `${entry.label}: ${entry.statusText}`;
    chip.appendChild(text);

    if (entry.onRetry) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "map-resilience-btn";
      retryBtn.textContent = "Retry";
      if (typeof retryBtn.addEventListener === "function") {
        retryBtn.addEventListener("click", (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          retryBtn.disabled = true;
          retryBtn.textContent = "Retrying...";
          Promise.resolve(entry.onRetry()).finally(() => {
            if (retryBtn.isConnected) {
              retryBtn.disabled = false;
              retryBtn.textContent = "Retry";
            }
          });
        });
      }
      chip.appendChild(retryBtn);
    }

    if (entry.secondaryAction) {
      const secBtn = document.createElement("button");
      secBtn.type = "button";
      secBtn.className = "map-resilience-btn";
      secBtn.textContent = entry.secondaryAction.label;
      if (typeof secBtn.addEventListener === "function") {
        secBtn.addEventListener("click", (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          entry.secondaryAction.onClick();
        });
      }
      chip.appendChild(secBtn);
    }

    chipsWrap.appendChild(chip);
  }

  bar.appendChild(chipsWrap);

  const collapseBtn = document.createElement("button");
  collapseBtn.type = "button";
  collapseBtn.className = "map-resilience-collapse-btn";
  collapseBtn.title = "Collapse status bar";
  collapseBtn.textContent = "▴";
  if (typeof collapseBtn.setAttribute === "function") {
    collapseBtn.setAttribute("aria-label", "Collapse map resilience status bar");
  }
  if (typeof collapseBtn.addEventListener === "function") {
    collapseBtn.addEventListener("click", (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      toggleMapResilienceBarCollapse();
    });
  }
  bar.appendChild(collapseBtn);
}

/**
 * Debounced tile error aggregator for Leaflet L.tileLayer instances.
 * Prevents a single missing edge tile from triggering false alarms by requiring
 * at least `threshold` errors (default: 3) within `windowMs` (default: 4000ms).
 * Clears on recovery only when tiles actually load without errors in a cycle.
 */
export function createTileErrorTracker({
  threshold = 3,
  windowMs = 4000,
  isActive = () => true,
  now = () => Date.now(),
  onDegraded = () => {},
  onRecovered = () => {}
} = {}) {
  let errorTimestamps = [];
  let degraded = false;
  let cycleErrors = 0;
  let cycleLoaded = 0;

  const prune = (ts) => {
    const cutoff = ts - windowMs;
    errorTimestamps = errorTimestamps.filter((t) => t >= cutoff);
  };

  const handleLoading = () => {
    cycleErrors = 0;
    cycleLoaded = 0;
  };

  const handleTileLoad = () => {
    if (!isActive()) return;
    cycleLoaded += 1;
  };

  const handleTileError = () => {
    if (!isActive()) return;
    const ts = now();
    cycleErrors += 1;
    errorTimestamps.push(ts);
    prune(ts);
    if (errorTimestamps.length >= threshold) {
      degraded = true;
      onDegraded(errorTimestamps.length);
    }
  };

  const handleLoad = () => {
    if (!isActive()) return;
    if (degraded && cycleErrors === 0 && cycleLoaded > 0) {
      degraded = false;
      errorTimestamps = [];
      onRecovered();
    }
  };

  const reset = () => {
    errorTimestamps = [];
    degraded = false;
    cycleErrors = 0;
    cycleLoaded = 0;
  };

  const attach = (tileLayer) => {
    if (!tileLayer || typeof tileLayer.on !== "function") return;
    tileLayer.on("loading", handleLoading);
    tileLayer.on("tileload", handleTileLoad);
    tileLayer.on("tileerror", handleTileError);
    tileLayer.on("load", handleLoad);
  };

  const detach = (tileLayer) => {
    if (!tileLayer || typeof tileLayer.off !== "function") return;
    tileLayer.off("loading", handleLoading);
    tileLayer.off("tileload", handleTileLoad);
    tileLayer.off("tileerror", handleTileError);
    tileLayer.off("load", handleLoad);
  };

  return {
    attach,
    detach,
    reset,
    isDegraded: () => degraded,
    getRecentErrorCount: () => {
      prune(now());
      return errorTimestamps.length;
    },
    // Exposed for direct unit testing
    handleLoading,
    handleTileLoad,
    handleTileError,
    handleLoad
  };
}

/**
 * Render the fallback banner inside #map-container when Leaflet (window.L) failed to load.
 * Keeps #map-sidebar (Active Hazard Feed) completely usable.
 */
export function renderMapEngineUnavailableBanner(reason = "") {
  if (typeof document === "undefined") return null;
  const container = document.getElementById("map-container");
  if (!container) return null;

  let banner = document.getElementById("map-engine-unavailable-banner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "map-engine-unavailable-banner";
    banner.className = "map-engine-unavailable-banner";
    if (typeof banner.setAttribute === "function") {
      banner.setAttribute("role", "alert");
    }
    container.appendChild(banner);
  }

  const detail = reason
    ? escapeHtml(reason)
    : "The Leaflet mapping engine could not be loaded from the CDN. Active hazard alerts remain available in the sidebar.";

  banner.innerHTML = `
    <div class="map-engine-unavailable-card">
      <div class="map-engine-unavailable-badge">Map Engine Unavailable</div>
      <h3 class="map-engine-unavailable-title">Interactive Command Map Offline</h3>
      <p class="map-engine-unavailable-message">${detail}</p>
      <div class="map-engine-unavailable-actions">
        <button type="button" id="btn-reload-map-engine" class="btn-primary map-engine-reload-btn" data-click-action="reloadLeafletMapEngine">Reload Map</button>
      </div>
    </div>
  `;

  // Hide resilience bar and neutral status strip while engine banner is shown
  renderMapResilienceBar();
  renderMapStatusStrip();
  return banner;
}

/**
 * Remove the Map Engine Unavailable banner once Leaflet initializes.
 */
export function clearMapEngineUnavailableBanner() {
  if (typeof document === "undefined") return;
  const banner = document.getElementById("map-engine-unavailable-banner");
  if (banner) banner.remove();
  renderMapResilienceBar();
  renderMapStatusStrip();
}

/**
 * Attempt to dynamically load Leaflet from CDN without a full page reload,
 * then initialize the map and active overlays if successful.
 */
export function reloadLeafletMapEngine() {
  if (typeof document === "undefined") return;
  const btn = document.getElementById("btn-reload-map-engine");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Reloading Map...";
  }

  const finishRecovery = () => {
    clearMapEngineUnavailableBanner();
    if (typeof window !== "undefined") {
      window.__leafletLoadError = false;
      if (typeof window.initMap === "function") window.initMap();
      if (typeof window.loadFacilitiesOnMap === "function") window.loadFacilitiesOnMap(false);
      if (typeof window.loadActiveAlerts === "function") window.loadActiveAlerts(true);
    }
  };

  if (typeof L !== "undefined") {
    finishRecovery();
    return;
  }

  const script = document.createElement("script");
  script.src = LEAFLET_JS_URL;
  script.integrity = LEAFLET_JS_INTEGRITY;
  script.crossOrigin = "";
  script.onload = () => {
    if (typeof L !== "undefined") {
      logDiagnostic("info", "MAP", "Leaflet map engine reloaded successfully");
      finishRecovery();
    } else {
      renderMapEngineUnavailableBanner(
        "Leaflet script loaded but map engine did not initialize. Check network access to unpkg.com and retry."
      );
    }
  };
  script.onerror = () => {
    logDiagnostic("error", "MAP", "Leaflet map engine reload failed");
    renderMapEngineUnavailableBanner(
      "Still unable to reach unpkg.com for the Leaflet map library. Active hazard alerts remain available in the sidebar."
    );
  };
  document.head.appendChild(script);
}
