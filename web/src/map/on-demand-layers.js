// web/src/map/on-demand-layers.js
// Client renderers for on-demand, map-only environmental overlays:
// - Ocean Buoys (NOAA NDBC): GET /api/map/buoys?bbox=...
// - River Height Gauges (USGS NWIS): GET /api/map/rivers?bbox=...
// - Coastal Tides (NOAA CO-OPS): GET /api/map/tides?bbox=...
// - Thermal Hotspots (NASA FIRMS / VIIRS): GET /api/map/thermal-hotspots?bbox=...&hours=...

import { state } from "../core/state.js";
import { apiRequest, formatApiError } from "../core/api.js";
import { escapeHtml, sanitizeHttpUrl, formatFeedTimeAgo } from "../core/utils.js";
import { logDiagnostic } from "../core/diagnostics.js";
import { reportMapLayerError, clearMapLayerError } from "./resilience.js";

import { getCssToken } from "../core/theme-tokens.js";

const VALID_THERMAL_HOURS = [24, 48, 168];
const DEFAULT_DEBOUNCE_MS = 350;

const controllers = {
  buoys: null,
  rivers: null,
  tides: null,
  thermalHotspots: null
};

let refreshDebounceTimer = null;

/**
 * Compute clamped "west,south,east,north" viewport bbox string from a Leaflet map instance.
 * Matches server-side parseViewportBbox() expectations.
 */
export function getMapViewportBbox(mapInstance = state.mapInstance) {
  if (!mapInstance || typeof mapInstance.getBounds !== "function") return null;
  const bounds = mapInstance.getBounds();
  if (!bounds || typeof bounds.getWest !== "function") return null;

  const rawWest = Number(bounds.getWest());
  const rawSouth = Number(bounds.getSouth());
  const rawEast = Number(bounds.getEast());
  const rawNorth = Number(bounds.getNorth());

  if (![rawWest, rawSouth, rawEast, rawNorth].every(Number.isFinite)) return null;

  const west = Math.max(-180, Math.min(180, rawWest));
  const east = Math.max(-180, Math.min(180, rawEast));
  const south = Math.max(-90, Math.min(90, rawSouth));
  const north = Math.max(-90, Math.min(90, rawNorth));

  if (east <= west || north <= south) return null;

  return `${west.toFixed(4)},${south.toFixed(4)},${east.toFixed(4)},${north.toFixed(4)}`;
}

function getLayerGroup(layerKey) {
  if (layerKey === "buoys") return state.layerGroups?.buoy || null;
  if (layerKey === "rivers") return state.layerGroups?.river || null;
  if (layerKey === "tides") return state.layerGroups?.tides || null;
  if (layerKey === "thermalHotspots") return state.layerGroups?.thermalHotspots || null;
  return null;
}

function isOnDemandLayerActive(layerKey) {
  const grp = getLayerGroup(layerKey);
  if (!state.mapInstance || !grp || typeof state.mapInstance.hasLayer !== "function") return false;
  return Boolean(state.mapInstance.hasLayer(grp));
}

function abortLayerRequest(layerKey) {
  const existing = controllers[layerKey];
  if (existing) {
    try {
      existing.abort();
    } catch {}
    controllers[layerKey] = null;
  }
}

function createAbortControllerForLayer(layerKey) {
  abortLayerRequest(layerKey);
  if (typeof AbortController === "function") {
    const ctrl = new AbortController();
    controllers[layerKey] = ctrl;
    return ctrl;
  }
  return null;
}

function updateElementText(id, text) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function formatThermalWindowLabel(hours) {
  if (hours === 168) return "7d";
  return `${hours}h`;
}

function formatWindDirection(deg) {
  if (!Number.isFinite(deg)) return null;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return `${dirs[idx]} (${Math.round(deg)}°)`;
}

function getBuoyWaveColor(waveHeightFt) {
  if (!Number.isFinite(waveHeightFt)) return getCssToken("--accent-cyan");
  if (waveHeightFt >= 12) return getCssToken("--accent-orange");
  if (waveHeightFt >= 6) return getCssToken("--accent-yellow-light");
  return getCssToken("--accent-cyan");
}

function getRiverGaugeColor(gaugeHeightFt) {
  if (!Number.isFinite(gaugeHeightFt)) return getCssToken("--accent-cyan");
  if (gaugeHeightFt >= 25) return getCssToken("--accent-orange");
  if (gaugeHeightFt >= 15) return getCssToken("--accent-yellow-light");
  return getCssToken("--accent-cyan");
}

function getHotspotStyle(frp) {
  const val = Number.isFinite(frp) ? frp : 0;
  if (val >= 100) return { color: getCssToken("--accent-red-dark"), fillColor: getCssToken("--accent-red"), radius: 8 };
  if (val >= 35)
    return { color: getCssToken("--urgency-high"), fillColor: getCssToken("--accent-orange"), radius: 6.5 };
  if (val >= 10)
    return { color: getCssToken("--accent-amber-dark"), fillColor: getCssToken("--accent-orange-light"), radius: 5.5 };
  return { color: getCssToken("--accent-yellow-dark"), fillColor: getCssToken("--accent-yellow-light"), radius: 4.5 };
}

function buildBuoyPopupHtml(props) {
  const stationId = escapeHtml(props.stationId || "Unknown");
  const waveText = Number.isFinite(props.waveHeightFt)
    ? `${escapeHtml(props.waveHeightFt.toFixed(1))} ft${Number.isFinite(props.dominantWavePeriodSec) ? ` @ ${escapeHtml(Math.round(props.dominantWavePeriodSec))}s` : ""}`
    : "N/A";

  let windText = "N/A";
  if (Number.isFinite(props.windSpeedKts) || Number.isFinite(props.windSpeedMph)) {
    const parts = [];
    const dir = formatWindDirection(props.windDirDeg);
    if (dir) parts.push(dir);
    if (Number.isFinite(props.windSpeedKts)) {
      parts.push(`${props.windSpeedKts.toFixed(1)} kt`);
    } else if (Number.isFinite(props.windSpeedMph)) {
      parts.push(`${props.windSpeedMph.toFixed(1)} mph`);
    }
    if (Number.isFinite(props.windGustKts)) {
      parts.push(`gust ${props.windGustKts.toFixed(1)} kt`);
    }
    windText = escapeHtml(parts.join(" "));
  }

  const waterTempText = Number.isFinite(props.waterTempF)
    ? `${escapeHtml(props.waterTempF.toFixed(1))}°F${Number.isFinite(props.waterTempC) ? ` (${escapeHtml(props.waterTempC.toFixed(1))}°C)` : ""}`
    : "N/A";
  const airTempText = Number.isFinite(props.airTempF) ? `${escapeHtml(props.airTempF.toFixed(1))}°F` : null;
  const pressureText = Number.isFinite(props.pressureMb) ? `${escapeHtml(props.pressureMb.toFixed(1))} mb` : null;
  const observedText = props.observedAt ? escapeHtml(formatFeedTimeAgo(props.observedAt)) : "Unknown";
  const safeUrl = sanitizeHttpUrl(props.ndbcUrl);

  return `
    <div style="min-width: 210px; font-size: 11.5px; line-height: 1.45; color: var(--text-light);">
      <div style="font-weight: 700; color: var(--accent-cyan); margin-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">
        ⚓ NDBC Buoy ${stationId}
      </div>
      <div style="display: grid; grid-template-columns: auto 1fr; gap: 3px 10px;">
        <span style="color: var(--text-muted);">Wave Height:</span><strong>${waveText}</strong>
        <span style="color: var(--text-muted);">Wind:</span><strong>${windText}</strong>
        <span style="color: var(--text-muted);">Water Temp:</span><strong>${waterTempText}</strong>
        ${airTempText ? `<span style="color: var(--text-muted);">Air Temp:</span><strong>${airTempText}</strong>` : ""}
        ${pressureText ? `<span style="color: var(--text-muted);">Pressure:</span><strong>${pressureText}</strong>` : ""}
        <span style="color: var(--text-muted);">Observed:</span><span>${observedText}</span>
      </div>
      ${
        safeUrl
          ? `<div style="margin-top: 7px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,0.08);">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-cyan); text-decoration: none; font-weight: 600;">View NOAA NDBC Station ↗</a>
            </div>`
          : ""
      }
    </div>
  `;
}

function buildRiverPopupHtml(props) {
  const siteName = escapeHtml(props.siteName || "USGS River Gauge");
  const siteCode = escapeHtml(props.siteCode || "Unknown");
  const gaugeText = Number.isFinite(props.gaugeHeightFt) ? `${escapeHtml(props.gaugeHeightFt.toFixed(2))} ft` : "N/A";
  const observedText = props.observedAt ? escapeHtml(formatFeedTimeAgo(props.observedAt)) : "Unknown";
  const safeUrl = sanitizeHttpUrl(props.usgsUrl);

  return `
    <div style="min-width: 215px; font-size: 11.5px; line-height: 1.45; color: var(--text-light);">
      <div style="font-weight: 700; color: var(--accent-cyan); margin-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">
        🌊 ${siteName}
      </div>
      <div style="display: grid; grid-template-columns: auto 1fr; gap: 3px 10px;">
        <span style="color: var(--text-muted);">Site ID:</span><span>${siteCode}</span>
        <span style="color: var(--text-muted);">Gauge Height:</span><strong>${gaugeText}</strong>
        <span style="color: var(--text-muted);">Observed:</span><span>${observedText}</span>
      </div>
      ${
        safeUrl
          ? `<div style="margin-top: 7px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,0.08);">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-cyan); text-decoration: none; font-weight: 600;">Open USGS Water Data ↗</a>
            </div>`
          : ""
      }
    </div>
  `;
}

function buildThermalHotspotPopupHtml(props) {
  const frpText = Number.isFinite(props.frp) ? `${escapeHtml(props.frp.toFixed(1))} MW` : "N/A";
  const confidence = escapeHtml(String(props.confidence || "nominal").toUpperCase());
  const satellite = escapeHtml(props.satellite || "VIIRS");
  const daynight = escapeHtml(props.daynight || "Day");
  const ageText = Number.isFinite(props.hoursOld)
    ? `${escapeHtml(props.hoursOld.toFixed(1))}h ago`
    : props.detectedAt
      ? escapeHtml(formatFeedTimeAgo(props.detectedAt))
      : "Unknown";
  const tempText = Number.isFinite(props.brightTi4F)
    ? `${escapeHtml(String(props.brightTi4F))}°F${Number.isFinite(props.brightTi4K) ? ` (${escapeHtml(props.brightTi4K.toFixed(1))} K)` : ""}`
    : null;

  return `
    <div style="min-width: 205px; font-size: 11.5px; line-height: 1.45; color: var(--text-light);">
      <div style="font-weight: 700; color: var(--accent-orange-light); margin-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">
        🛰️ VIIRS Thermal Hotspot
      </div>
      <div style="display: grid; grid-template-columns: auto 1fr; gap: 3px 10px;">
        <span style="color: var(--text-muted);">Fire Power (FRP):</span><strong>${frpText}</strong>
        <span style="color: var(--text-muted);">Confidence:</span><strong>${confidence}</strong>
        <span style="color: var(--text-muted);">Age:</span><span>${ageText}</span>
        <span style="color: var(--text-muted);">Sensor:</span><span>${satellite} (${daynight})</span>
        ${tempText ? `<span style="color: var(--text-muted);">Brightness:</span><span>${tempText}</span>` : ""}
      </div>
    </div>
  `;
}

function buildTidePopupHtml(props) {
  const stationId = escapeHtml(props.stationId || "Unknown");
  const stationName = escapeHtml(props.stationName || "CO-OPS Station");
  const datum = escapeHtml(props.datum || "MLLW");
  const levelText = Number.isFinite(props.waterLevelFt)
    ? `${escapeHtml(props.waterLevelFt.toFixed(1))} ft ${datum}`
    : "N/A";
  const observedText = props.observedAt ? escapeHtml(formatFeedTimeAgo(props.observedAt)) : "Unknown";
  const safeUrl = sanitizeHttpUrl(props.coopsUrl);

  return `
    <div style="min-width: 225px; font-size: 11.5px; line-height: 1.45; color: var(--text-light);">
      <div style="font-weight: 700; color: var(--text-light); margin-bottom: 2px;">
        ${stationId} ${stationName}
      </div>
      <div style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; font-weight: 600; color: var(--accent-green-light); margin-bottom: 8px;">
        ${levelText}
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.1);">
        <span style="font-size: 10.5px; color: var(--text-muted);">Observed &bull; ${observedText}</span>
        <span style="font-size: 10px; font-weight: 600; color: var(--accent-green-light); background: rgba(0,165,114,0.18); border: 1px solid rgba(78,222,163,0.35); padding: 2px 6px; border-radius: 4px; white-space: nowrap;">Map-only telemetry</span>
      </div>
      ${
        safeUrl
          ? `<div style="margin-top: 7px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,0.08);">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-green-light); text-decoration: none; font-weight: 600;">View NOAA CO-OPS Station ↗</a>
            </div>`
          : ""
      }
    </div>
  `;
}

function createTideMarker(lat, lon, props) {
  const stationId = escapeHtml(props.stationId || "");
  const shortName = escapeHtml(String(props.stationName || "Station").split(",")[0]);
  const datum = escapeHtml(props.datum || "MLLW");
  const levelText = Number.isFinite(props.waterLevelFt) ? `${props.waterLevelFt.toFixed(1)} ft ${datum}` : "N/A";
  if (typeof L !== "undefined" && typeof L.divIcon === "function" && typeof L.marker === "function") {
    const icon = L.divIcon({
      className: "coops-tide-marker-icon",
      html: `<div style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;background:rgba(25,31,47,0.94);border:1px solid rgba(78,222,163,0.65);border-radius:999px;padding:2px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;color:var(--text-light);box-shadow:0 2px 6px rgba(0,0,0,0.45);transform:translate(-50%,-50%);"><span style="width:7px;height:7px;border-radius:50%;background:var(--accent-green-light);display:inline-block;flex-shrink:0;"></span><span>${stationId} ${shortName}: <strong style="color:var(--accent-green-light);">${escapeHtml(levelText)}</strong></span></div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
    return L.marker([lat, lon], { icon });
  }
  if (typeof L !== "undefined" && typeof L.circleMarker === "function") {
    return L.circleMarker([lat, lon], {
      radius: 6,
      color: getCssToken("--bg-slate-deep"),
      weight: 1.5,
      fillColor: getCssToken("--accent-green-light"),
      fillOpacity: 0.9
    });
  }
  return null;
}

function createBuoyMarker(lat, lon, props) {
  const color = getBuoyWaveColor(props.waveHeightFt);
  if (typeof L !== "undefined" && typeof L.divIcon === "function" && typeof L.marker === "function") {
    const icon = L.divIcon({
      className: "ndbc-buoy-marker-icon",
      html: `<div style="width:12px;height:12px;transform:rotate(45deg);background:${color};border:2px solid var(--bg-slate-deep);box-shadow:0 0 6px rgba(34,211,238,0.65);border-radius:2px;"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7]
    });
    return L.marker([lat, lon], { icon });
  }
  if (typeof L !== "undefined" && typeof L.circleMarker === "function") {
    return L.circleMarker([lat, lon], {
      radius: 6,
      color: getCssToken("--bg-slate-deep"),
      weight: 1.5,
      fillColor: color,
      fillOpacity: 0.9
    });
  }
  return null;
}

function createRiverMarker(lat, lon, props) {
  const color = getRiverGaugeColor(props.gaugeHeightFt);
  if (typeof L !== "undefined" && typeof L.circleMarker === "function") {
    return L.circleMarker([lat, lon], {
      radius: 6,
      color: getCssToken("--bg-slate-deep"),
      weight: 1.5,
      fillColor: color,
      fillOpacity: 0.88
    });
  }
  if (typeof L !== "undefined" && typeof L.marker === "function") {
    return L.marker([lat, lon]);
  }
  return null;
}

function createHotspotMarker(lat, lon, props) {
  const style = getHotspotStyle(props.frp);
  if (typeof L !== "undefined" && typeof L.circleMarker === "function") {
    return L.circleMarker([lat, lon], {
      radius: style.radius,
      color: style.color,
      weight: 1.5,
      fillColor: style.fillColor,
      fillOpacity: 0.82
    });
  }
  if (typeof L !== "undefined" && typeof L.marker === "function") {
    return L.marker([lat, lon]);
  }
  return null;
}

function bindReadOnlyPopup(marker, html) {
  if (marker && typeof marker.bindPopup === "function") {
    marker.bindPopup(html, { maxWidth: 280 });
  }
}

/**
 * Clear markers, abort in-flight request, reset status text, and clear resilience chip
 * when an on-demand map layer is disabled.
 */
export function clearOnDemandLayerState(layerKey) {
  abortLayerRequest(layerKey);
  const grp = getLayerGroup(layerKey);
  if (grp && typeof grp.clearLayers === "function") {
    grp.clearLayers();
  }
  clearMapLayerError(layerKey);

  if (layerKey === "buoys" && state.mapBuoysState) {
    state.mapBuoysState.loading = false;
    state.mapBuoysState.count = 0;
  } else if (layerKey === "rivers" && state.mapRiversState) {
    state.mapRiversState.loading = false;
    state.mapRiversState.count = 0;
    state.mapRiversState.zoomRequired = false;
    updateElementText("rivers-map-status", "Toggle layer on to browse USGS river gauges");
  } else if (layerKey === "tides" && state.mapTidesState) {
    state.mapTidesState.loading = false;
    state.mapTidesState.count = 0;
    updateElementText("tides-map-status", "Toggle layer on to browse NOAA CO-OPS stations");
  } else if (layerKey === "thermalHotspots" && state.mapThermalState) {
    state.mapThermalState.loading = false;
    state.mapThermalState.count = 0;
    updateElementText("thermal-map-status", "Toggle layer on to browse thermal hotspots");
  }
}

/**
 * Fetch and render NOAA NDBC Ocean Buoys for the active map viewport.
 */
export async function loadAndRenderMapBuoys(_force = false) {
  const grp = getLayerGroup("buoys");
  if (!grp || !isOnDemandLayerActive("buoys")) {
    clearOnDemandLayerState("buoys");
    return null;
  }

  const bbox = getMapViewportBbox();
  if (!bbox) return null;

  const layerState = state.mapBuoysState;
  const seq = ++layerState.requestSeq;
  layerState.loading = true;
  const ctrl = createAbortControllerForLayer("buoys");

  reportMapLayerError("buoys", {
    label: "Ocean Buoys (NDBC)",
    statusText: "Loading...",
    severity: "warning"
  });

  try {
    const payload = await apiRequest(`/api/map/buoys?bbox=${encodeURIComponent(bbox)}`, {
      signal: ctrl?.signal,
      logErrors: false
    });

    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("buoys")) {
      return null;
    }

    const features = Array.isArray(payload?.features) ? payload.features : [];
    if (typeof grp.clearLayers === "function") grp.clearLayers();

    for (const feat of features) {
      const coords = feat?.geometry?.coordinates;
      const lon = Number(coords?.[0]);
      const lat = Number(coords?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const props = feat?.properties || {};
      const marker = createBuoyMarker(lat, lon, props);
      if (!marker) continue;
      bindReadOnlyPopup(marker, buildBuoyPopupHtml(props));
      if (typeof grp.addLayer === "function") grp.addLayer(marker);
    }

    layerState.loading = false;
    layerState.count = features.length;
    layerState.lastFetched = Date.now();

    if (features.length === 0) {
      reportMapLayerError("buoys", {
        label: "Ocean Buoys (NDBC)",
        statusText: "No buoys in view",
        severity: "warning"
      });
    } else {
      clearMapLayerError("buoys");
    }

    return payload;
  } catch (err) {
    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("buoys")) {
      return null;
    }
    layerState.loading = false;
    const msg = err?.status ? `HTTP ${err.status}` : formatApiError(err, "Unavailable");
    logDiagnostic("error", "MAP", `Failed to load NDBC map buoys: ${msg}`);
    reportMapLayerError("buoys", {
      label: "Ocean Buoys (NDBC)",
      statusText: msg,
      severity: "error",
      onRetry: () => loadAndRenderMapBuoys(true)
    });
    return null;
  } finally {
    if (controllers.buoys === ctrl) {
      controllers.buoys = null;
    }
  }
}

/**
 * Fetch and render USGS River Height Gauges for the active map viewport.
 */
export async function loadAndRenderMapRivers(_force = false) {
  const grp = getLayerGroup("rivers");
  if (!grp || !isOnDemandLayerActive("rivers")) {
    clearOnDemandLayerState("rivers");
    return null;
  }

  const bbox = getMapViewportBbox();
  if (!bbox) return null;

  const layerState = state.mapRiversState;
  const seq = ++layerState.requestSeq;
  layerState.loading = true;
  const ctrl = createAbortControllerForLayer("rivers");

  updateElementText("rivers-map-status", "Loading USGS river gauges...");
  reportMapLayerError("rivers", {
    label: "River Gauges (USGS)",
    statusText: "Loading...",
    severity: "warning"
  });

  try {
    const payload = await apiRequest(`/api/map/rivers?bbox=${encodeURIComponent(bbox)}`, {
      signal: ctrl?.signal,
      logErrors: false
    });

    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("rivers")) {
      return null;
    }

    if (typeof grp.clearLayers === "function") grp.clearLayers();

    if (payload?.zoomRequired) {
      layerState.loading = false;
      layerState.count = 0;
      layerState.zoomRequired = true;
      const minZoomText = Number.isFinite(payload.minZoom) ? ` (zoom ${payload.minZoom}+)` : "";
      const guidance = `Zoom in closer to load gauges${minZoomText}`;
      updateElementText("rivers-map-status", guidance);
      reportMapLayerError("rivers", {
        label: "River Gauges (USGS)",
        statusText: guidance,
        severity: "warning"
      });
      return payload;
    }

    const features = Array.isArray(payload?.features) ? payload.features : [];
    for (const feat of features) {
      const coords = feat?.geometry?.coordinates;
      const lon = Number(coords?.[0]);
      const lat = Number(coords?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const props = feat?.properties || {};
      const marker = createRiverMarker(lat, lon, props);
      if (!marker) continue;
      bindReadOnlyPopup(marker, buildRiverPopupHtml(props));
      if (typeof grp.addLayer === "function") grp.addLayer(marker);
    }

    layerState.loading = false;
    layerState.count = features.length;
    layerState.zoomRequired = false;
    layerState.lastFetched = Date.now();

    if (features.length === 0) {
      updateElementText("rivers-map-status", "No river gauges in view");
      reportMapLayerError("rivers", {
        label: "River Gauges (USGS)",
        statusText: "No river gauges in view",
        severity: "warning"
      });
    } else {
      const suffix = payload?.truncated
        ? ` (showing ${features.length} of ${payload.totalInViewport || features.length})`
        : "";
      updateElementText(
        "rivers-map-status",
        `${features.length} ${features.length === 1 ? "gauge" : "gauges"} in view${suffix}`
      );
      clearMapLayerError("rivers");
    }

    return payload;
  } catch (err) {
    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("rivers")) {
      return null;
    }
    layerState.loading = false;
    const msg = err?.status ? `HTTP ${err.status}` : formatApiError(err, "Unavailable");
    logDiagnostic("error", "MAP", `Failed to load USGS river gauges: ${msg}`);
    updateElementText("rivers-map-status", `Unavailable (${msg})`);
    reportMapLayerError("rivers", {
      label: "River Gauges (USGS)",
      statusText: msg,
      severity: "error",
      onRetry: () => loadAndRenderMapRivers(true)
    });
    return null;
  } finally {
    if (controllers.rivers === ctrl) {
      controllers.rivers = null;
    }
  }
}

/**
 * Fetch and render NOAA CO-OPS Coastal Tide stations for the active map viewport.
 */
export async function loadAndRenderMapTides(_force = false) {
  const grp = getLayerGroup("tides");
  if (!grp || !isOnDemandLayerActive("tides")) {
    clearOnDemandLayerState("tides");
    return null;
  }

  const bbox = getMapViewportBbox();
  if (!bbox) return null;

  const layerState = state.mapTidesState;
  const seq = ++layerState.requestSeq;
  layerState.loading = true;
  const ctrl = createAbortControllerForLayer("tides");

  updateElementText("tides-map-status", "Loading NOAA CO-OPS stations...");
  reportMapLayerError("tides", {
    label: "Coastal Tides (CO-OPS)",
    statusText: "Loading...",
    severity: "warning"
  });

  try {
    const payload = await apiRequest(`/api/map/tides?bbox=${encodeURIComponent(bbox)}`, {
      signal: ctrl?.signal,
      logErrors: false
    });

    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("tides")) {
      return null;
    }

    const features = Array.isArray(payload?.features) ? payload.features : [];
    if (typeof grp.clearLayers === "function") grp.clearLayers();

    for (const feat of features) {
      const coords = feat?.geometry?.coordinates;
      const lon = Number(coords?.[0]);
      const lat = Number(coords?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const props = feat?.properties || {};
      const marker = createTideMarker(lat, lon, props);
      if (!marker) continue;
      bindReadOnlyPopup(marker, buildTidePopupHtml(props));
      if (typeof grp.addLayer === "function") grp.addLayer(marker);
    }

    layerState.loading = false;
    layerState.count = features.length;
    layerState.lastFetched = Date.now();

    if (features.length === 0) {
      updateElementText("tides-map-status", "No CO-OPS stations in view");
      reportMapLayerError("tides", {
        label: "Coastal Tides (CO-OPS)",
        statusText: "No tide stations in view",
        severity: "warning"
      });
    } else {
      const suffix = payload?.truncated
        ? ` (showing ${features.length} of ${payload.totalInViewport || features.length})`
        : "";
      updateElementText(
        "tides-map-status",
        `${features.length} ${features.length === 1 ? "station" : "stations"} in view${suffix}`
      );
      clearMapLayerError("tides");
    }

    return payload;
  } catch (err) {
    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("tides")) {
      return null;
    }
    layerState.loading = false;
    const msg = err?.status ? `HTTP ${err.status}` : formatApiError(err, "Unavailable");
    logDiagnostic("error", "MAP", `Failed to load CO-OPS map tides: ${msg}`);
    updateElementText("tides-map-status", `Unavailable (${msg})`);
    reportMapLayerError("tides", {
      label: "Coastal Tides (CO-OPS)",
      statusText: msg,
      severity: "error",
      onRetry: () => loadAndRenderMapTides(true)
    });
    return null;
  } finally {
    if (controllers.tides === ctrl) {
      controllers.tides = null;
    }
  }
}

/**
 * Fetch and render VIIRS Satellite Thermal Hotspots for the active map viewport.
 */
export async function loadAndRenderMapThermalHotspots(_force = false) {
  const grp = getLayerGroup("thermalHotspots");
  if (!grp || !isOnDemandLayerActive("thermalHotspots")) {
    clearOnDemandLayerState("thermalHotspots");
    return null;
  }

  const bbox = getMapViewportBbox();
  if (!bbox) return null;

  const hours = VALID_THERMAL_HOURS.includes(Number(state.thermalHotspotsHours))
    ? Number(state.thermalHotspotsHours)
    : 24;
  const windowLabel = formatThermalWindowLabel(hours);

  const layerState = state.mapThermalState;
  const seq = ++layerState.requestSeq;
  layerState.loading = true;
  layerState.hours = hours;
  const ctrl = createAbortControllerForLayer("thermalHotspots");

  updateElementText("thermal-map-status", `Loading hotspots (${windowLabel})...`);
  reportMapLayerError("thermalHotspots", {
    label: "Thermal Hotspots (VIIRS)",
    statusText: "Loading...",
    severity: "warning"
  });

  try {
    const payload = await apiRequest(
      `/api/map/thermal-hotspots?bbox=${encodeURIComponent(bbox)}&hours=${encodeURIComponent(String(hours))}`,
      {
        signal: ctrl?.signal,
        logErrors: false
      }
    );

    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("thermalHotspots")) {
      return null;
    }

    const features = Array.isArray(payload?.features) ? payload.features : [];
    if (typeof grp.clearLayers === "function") grp.clearLayers();

    for (const feat of features) {
      const coords = feat?.geometry?.coordinates;
      const lon = Number(coords?.[0]);
      const lat = Number(coords?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const props = feat?.properties || {};
      const marker = createHotspotMarker(lat, lon, props);
      if (!marker) continue;
      bindReadOnlyPopup(marker, buildThermalHotspotPopupHtml(props));
      if (typeof grp.addLayer === "function") grp.addLayer(marker);
    }

    layerState.loading = false;
    layerState.count = features.length;
    layerState.hours = hours;
    layerState.lastFetched = Date.now();

    if (features.length === 0) {
      updateElementText("thermal-map-status", `0 hotspots in view (${windowLabel})`);
      reportMapLayerError("thermalHotspots", {
        label: "Thermal Hotspots (VIIRS)",
        statusText: `No hotspots in view (${windowLabel})`,
        severity: "warning"
      });
    } else {
      const unit = features.length === 1 ? "hotspot" : "hotspots";
      const truncatedSuffix = payload?.truncated ? "+" : "";
      updateElementText("thermal-map-status", `${features.length}${truncatedSuffix} ${unit} in view (${windowLabel})`);
      clearMapLayerError("thermalHotspots");
    }

    return payload;
  } catch (err) {
    if (seq !== layerState.requestSeq || ctrl?.signal?.aborted || !isOnDemandLayerActive("thermalHotspots")) {
      return null;
    }
    layerState.loading = false;
    const msg = err?.status ? `HTTP ${err.status}` : formatApiError(err, "Unavailable");
    logDiagnostic("error", "MAP", `Failed to load VIIRS thermal hotspots: ${msg}`);
    updateElementText("thermal-map-status", `Unavailable (${msg})`);
    reportMapLayerError("thermalHotspots", {
      label: "Thermal Hotspots (VIIRS)",
      statusText: msg,
      severity: "error",
      onRetry: () => loadAndRenderMapThermalHotspots(true)
    });
    return null;
  } finally {
    if (controllers.thermalHotspots === ctrl) {
      controllers.thermalHotspots = null;
    }
  }
}

/**
 * Change the VIIRS thermal hotspot lookback window (24h, 48h, or 168h / 7d)
 * and refresh immediately when the layer is active.
 */
export function setThermalHotspotsHours(hoursValue) {
  const parsed = Number(hoursValue);
  const nextHours = VALID_THERMAL_HOURS.includes(parsed) ? parsed : 24;
  state.thermalHotspotsHours = nextHours;
  if (state.mapThermalState) {
    state.mapThermalState.hours = nextHours;
  }

  if (typeof document !== "undefined") {
    const selectEl = document.getElementById("thermal-hotspots-hours-select");
    if (selectEl && String(selectEl.value) !== String(nextHours)) {
      selectEl.value = String(nextHours);
    }
  }

  if (typeof window !== "undefined" && typeof window.saveUserMapSettings === "function") {
    window.saveUserMapSettings();
  }

  if (isOnDemandLayerActive("thermalHotspots")) {
    return loadAndRenderMapThermalHotspots(true);
  }
  return null;
}

/**
 * Debounce viewport refreshes for whichever on-demand layers are currently active.
 * Invoked from Leaflet's moveend listener.
 */
export function scheduleOnDemandMapLayersRefresh(delayMs = DEFAULT_DEBOUNCE_MS) {
  if (refreshDebounceTimer) {
    clearTimeout(refreshDebounceTimer);
    refreshDebounceTimer = null;
  }

  const buoysActive = isOnDemandLayerActive("buoys");
  const riversActive = isOnDemandLayerActive("rivers");
  const tidesActive = isOnDemandLayerActive("tides");
  const thermalActive = isOnDemandLayerActive("thermalHotspots");

  if (!buoysActive && !riversActive && !tidesActive && !thermalActive) {
    return;
  }

  refreshDebounceTimer = setTimeout(() => {
    refreshDebounceTimer = null;
    if (isOnDemandLayerActive("buoys")) {
      loadAndRenderMapBuoys(false);
    }
    if (isOnDemandLayerActive("rivers")) {
      loadAndRenderMapRivers(false);
    }
    if (isOnDemandLayerActive("tides")) {
      loadAndRenderMapTides(false);
    }
    if (isOnDemandLayerActive("thermalHotspots")) {
      loadAndRenderMapThermalHotspots(false);
    }
  }, delayMs);
}

/**
 * Cancel any pending debounced refresh timer (used by tests and cleanup).
 */
export function cancelScheduledOnDemandMapLayersRefresh() {
  if (refreshDebounceTimer) {
    clearTimeout(refreshDebounceTimer);
    refreshDebounceTimer = null;
  }
}
