// web/src/map/facilities.js
// Facility markers on Leaflet map, cluster pins, top search bar, and searched location map pin

import { state } from "../core/state.js";
import { apiRequest } from "../core/api.js";
import { escapeHtml, getFacilityCoords, getDegradedFeedSummary } from "../core/utils.js";
import { uiIcon } from "../core/hazard_icons.js";
import { loadFacilitiesModule } from "../core/lazy.js";
import { logDiagnostic } from "../core/diagnostics.js";
import { isAlertDisabledOnMap, renderSpotlightMask, getMapFitPadding, getMapPopupOptions } from "./map.js";
import { reportMapLayerError, clearMapLayerError } from "./resilience.js";
import { renderHazardPolygons, handleMapPointClick } from "./polygons.js";
import { searchAddressCandidates, isAbortError } from "../core/geocoder.js";

import { getCssToken } from "../core/theme-tokens.js";

export async function loadFacilitiesOnMap(shouldFit = false, options = {}) {
  try {
    const [facilities, grps] = await Promise.all([
      apiRequest("/api/facilities"),
      !state.groupsLoaded && (!Array.isArray(state.currentGroups) || state.currentGroups.length === 0)
        ? apiRequest("/api/groups", { logErrors: false }).catch(() => null)
        : Promise.resolve(null)
    ]);
    if (options?.beforeRender) {
      await Promise.resolve(options.beforeRender).catch(() => {});
    }
    if (Array.isArray(grps)) {
      state.currentGroups = grps;
      state.groupsLoaded = true;
      if (typeof window !== "undefined" && typeof window.populateGroupSelect === "function") {
        window.populateGroupSelect("fac-group");
      }
    }
    state.currentFacilities = facilities;
    state.facilitiesLoaded = true;
    clearMapLayerError("facilities");
    logDiagnostic("api", "FAC", `Loaded ${state.currentFacilities.length} facilities from database`);
    renderFacilityMarkers();
    renderSpotlightMask();
    renderHazardPolygons(state.currentAlerts);

    if (
      shouldFit &&
      state.mapInstance &&
      Array.isArray(state.currentFacilities) &&
      state.currentFacilities.length > 0
    ) {
      const visibleFacs = state.currentFacilities.filter((f) => !f.isSilenced);
      const fitSource = visibleFacs.length > 0 ? visibleFacs : state.currentFacilities;
      const validPoints = fitSource
        .map(getFacilityCoords)
        .filter(Boolean)
        .map((c) => [c.lat, c.lon]);
      if (validPoints.length > 0) {
        state.mapInstance.fitBounds(validPoints, { ...getMapFitPadding(40), maxZoom: 12 });
        logDiagnostic("info", "MAP", `Zoomed map viewport to fit ${validPoints.length} facility pins`);
      }
    }
  } catch (err) {
    const statusText = err?.status ? `HTTP ${err.status}` : "Offline";
    logDiagnostic(
      "error",
      "MAP",
      `Failed to load facilities on map: ${err?.status ? `HTTP ${err.status}` : err.message}`
    );
    if (!err?.status) console.error("Failed to load facilities on map:", err);
    reportMapLayerError("facilities", {
      label: "Facilities",
      statusText,
      severity: "error",
      onRetry: () => loadFacilitiesOnMap(shouldFit, options)
    });
  }
}

const EMPTY_ALERTS = [];
export const facilityMarkerRegistry = new Map();

export function resetFacilityMarkerRegistry() {
  for (const entry of facilityMarkerRegistry.values()) {
    if (entry.targetContainer && typeof entry.targetContainer.removeLayer === "function") {
      for (const layer of entry.layers) {
        entry.targetContainer.removeLayer(layer);
      }
    }
  }
  facilityMarkerRegistry.clear();
  state.facilityMarkers = [];
}

/**
 * Single-pass O(A) index mapping facilityId -> active (non-disabled) alerts.
 */
export function buildFacilityAlertsIndex(alerts) {
  const index = new Map();
  for (const a of alerts || []) {
    if (!a || !Array.isArray(a.affectedFacilityIds) || a.affectedFacilityIds.length === 0) continue;
    if (isAlertDisabledOnMap(a)) continue;
    for (const fid of a.affectedFacilityIds) {
      const key = String(fid);
      let list = index.get(key);
      if (!list) {
        list = [];
        index.set(key, list);
      }
      list.push(a);
    }
  }
  return index;
}

/**
 * O(F) pixel-space spatial hash grid clustering with cell size `clusterPx`.
 * Checks only the current cell (cx, cy) and its 8 neighboring cells.
 */
export function clusterFacilityItems(items, clusterPx, latLngToLayerPoint) {
  const clusters = [];
  if (!Array.isArray(items) || items.length === 0) return clusters;

  if (!clusterPx || clusterPx <= 0) {
    for (const item of items) {
      clusters.push({
        items: [item],
        latSum: item.lat,
        lonSum: item.lon,
        avgLat: item.lat,
        avgLon: item.lon,
        centerPt: item.pt,
        maxSevRank: item.sevRank,
        color: item.pinColor,
        pulseClass: item.pulseClass
      });
    }
    return clusters;
  }

  const clusterPxSq = clusterPx * clusterPx;
  const grid = new Map();

  const cellKeyOf = (cx, cy) => `${cx},${cy}`;
  const addToCell = (key, cluster) => {
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(cluster);
  };
  const removeFromCell = (key, cluster) => {
    const bucket = grid.get(key);
    if (!bucket) return;
    const idx = bucket.indexOf(cluster);
    if (idx !== -1) bucket.splice(idx, 1);
    if (bucket.length === 0) grid.delete(key);
  };

  for (const item of items) {
    const cx = Math.floor(item.pt.x / clusterPx);
    const cy = Math.floor(item.pt.y / clusterPx);

    let matched = null;
    let bestDistSq = Infinity;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(cellKeyOf(cx + dx, cy + dy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          const pxDx = c.centerPt.x - item.pt.x;
          const pxDy = c.centerPt.y - item.pt.y;
          const distSq = pxDx * pxDx + pxDy * pxDy;
          if (distSq <= clusterPxSq && distSq < bestDistSq) {
            bestDistSq = distSq;
            matched = c;
          }
        }
      }
    }

    if (matched) {
      const oldCellKey = matched._cellKey;
      matched.items.push(item);
      const n = matched.items.length;
      matched.latSum += item.lat;
      matched.lonSum += item.lon;
      matched.avgLat = matched.latSum / n;
      matched.avgLon = matched.lonSum / n;
      matched.centerPt = latLngToLayerPoint([matched.avgLat, matched.avgLon]);
      if (item.sevRank > matched.maxSevRank) {
        matched.maxSevRank = item.sevRank;
        matched.color = item.pinColor;
        matched.pulseClass = item.pulseClass;
      }
      const newCx = Math.floor(matched.centerPt.x / clusterPx);
      const newCy = Math.floor(matched.centerPt.y / clusterPx);
      const newCellKey = cellKeyOf(newCx, newCy);
      if (newCellKey !== oldCellKey) {
        removeFromCell(oldCellKey, matched);
        addToCell(newCellKey, matched);
        matched._cellKey = newCellKey;
      }
    } else {
      const key = cellKeyOf(cx, cy);
      const cluster = {
        items: [item],
        latSum: item.lat,
        lonSum: item.lon,
        avgLat: item.lat,
        avgLon: item.lon,
        centerPt: item.pt,
        maxSevRank: item.sevRank,
        color: item.pinColor,
        pulseClass: item.pulseClass,
        _cellKey: key
      };
      clusters.push(cluster);
      addToCell(key, cluster);
    }
  }

  return clusters;
}

export function buildClusterPopupHtml(cluster, sortedClusterItems) {
  const count = cluster.items.length;
  const alertedTotal = sortedClusterItems.filter((i) => (i.activeThreats?.length || 0) > 0).length;
  const feedSummary = getDegradedFeedSummary(state.currentFeedStatus);
  const rowsHtml = sortedClusterItems
    .map((item) => {
      const fac = item.f;
      const threats = item.activeThreats || [];
      const locStr = [fac.city, fac.state].filter(Boolean).join(", ");
      const clearLabel = feedSummary.isDegraded
        ? `<span style="color: var(--accent-amber-light);">Unverified</span>`
        : "Clear";
      const threatsHtml =
        threats.length > 0
          ? threats
              .slice(0, 3)
              .map(
                (a) => `
          <button type="button" class="btn-reset facility-cluster-threat-btn" data-click-action="showAlertDetailModal" data-action-arg="${escapeHtml(a.id)}">
            ${uiIcon("alert", 13)} ${escapeHtml(a.event || "Active Alert")} <span style="color: var(--text-dim);">(${escapeHtml(a.severity || "Alert")})</span>
          </button>
        `
              )
              .join("") +
            (threats.length > 3
              ? `<div style="font-size: var(--font-size-xs); color: var(--text-muted);">+${threats.length - 3} more alert(s)</div>`
              : "")
          : `<div style="font-size: var(--font-size-xs); color: var(--text-muted);">${locStr ? `${escapeHtml(locStr)} • ` : ""}${clearLabel}</div>`;
      return `
      <div style="padding: 6px 4px; border-bottom: 1px solid rgba(255,255,255,0.08);">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="width: 8px; height: 8px; border-radius: 999px; background: ${item.pinColor}; flex-shrink: 0;"></span>
          <strong style="font-size: 12px; color: var(--text-bright);">${escapeHtml(fac.name || fac.id)}</strong>
        </div>
        <div style="padding-left: 14px;">${threatsHtml}</div>
      </div>
    `;
    })
    .join("");

  const headerStatusHtml =
    alertedTotal > 0
      ? `<span class="cluster-popup-status" style="font-size: var(--font-size-xs); font-weight: 700; color: var(--urgency-extreme-soft-fg); background: rgba(239,68,68,0.2); padding: 1px 6px; border-radius: 999px;">${alertedTotal} Alerted</span>`
      : feedSummary.isDegraded
        ? `<span class="cluster-popup-status" style="font-size: var(--font-size-xs); font-weight: 700; color: var(--accent-amber-light); background: rgba(245,158,11,0.2); padding: 1px 6px; border-radius: 999px;">${uiIcon("alert", 12)} Unverified</span>`
        : `<span class="cluster-popup-status" style="font-size: var(--font-size-xs); color: var(--accent-green-light);">All Clear</span>`;

  const degradedNoticeHtml = feedSummary.isDegraded
    ? `<div style="font-size: var(--font-size-xs); color: var(--accent-amber-light); background: rgba(245,158,11,0.12); border: 1px solid rgba(245,158,11,0.4); border-radius: 4px; padding: 4px 6px; margin-bottom: 6px;">${uiIcon("alert", 12)} Coverage degraded (${escapeHtml(feedSummary.namesText)} unreachable)</div>`
    : "";

  return `
    <div class="cluster-popup">
      <div class="cluster-popup-header">
        <strong style="font-size: 12.5px; color: var(--accent-cyan); min-width: 0;">${uiIcon("mapPin", 13)} ${count} Clustered Locations</strong>
        ${headerStatusHtml}
      </div>
      <div class="cluster-popup-body">
        ${degradedNoticeHtml}
        ${rowsHtml}
      </div>
    </div>
  `;
}

export function renderFacilityMarkers() {
  if (!state.mapInstance || typeof L === "undefined") return;
  const grp = state.layerGroups.facility;
  const targetContainer = grp || state.mapInstance;

  const zoom = state.mapInstance.getZoom ? state.mapInstance.getZoom() : 8;
  const clusterPx = zoom >= 13 ? 0 : Math.max(24, state.facilityDotRadius * 3.2);

  // Build single-pass O(A) lookup index once per render
  const facilityAlertsIndex = buildFacilityAlertsIndex(state.currentAlerts);
  const feedSummary = getDegradedFeedSummary(state.currentFeedStatus);

  const items = [];
  for (const f of state.currentFacilities || []) {
    if (f.isSilenced) continue;
    const lat = Number(f.lat ?? f.latitude);
    const lon = Number(f.lon ?? f.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

    const activeThreats = facilityAlertsIndex.get(String(f.id)) || EMPTY_ALERTS;

    let sevRank = 0;
    let pinColor = feedSummary.isDegraded ? getCssToken("--accent-amber") : getCssToken("--accent-green");
    let pulseClass = "";
    for (let i = 0; i < activeThreats.length; i++) {
      const s = (activeThreats[i].severity || "").toLowerCase();
      if (s === "extreme") {
        sevRank = 3;
        pinColor = getCssToken("--accent-red");
        pulseClass = "pulse-extreme";
        break;
      } else if (s === "severe" && sevRank < 2) {
        sevRank = 2;
        pinColor = getCssToken("--accent-orange");
        pulseClass = "pulse-severe";
      } else if (s === "moderate" && sevRank < 1) {
        sevRank = 1;
        pinColor = getCssToken("--accent-yellow");
      }
    }

    const pt = state.mapInstance.latLngToLayerPoint([lat, lon]);
    items.push({ f, lat, lon, pt, sevRank, pinColor, pulseClass, activeThreats });
  }

  // O(F) spatial hash grid clustering
  const clusters = clusterFacilityItems(items, clusterPx, (latLng) => state.mapInstance.latLngToLayerPoint(latLng));

  const lonOffsets = [0, -360, 360];
  const desired = new Map();

  for (const cluster of clusters) {
    if (cluster.items.length === 1) {
      const { f, lat, lon, pinColor, pulseClass } = cluster.items[0];
      const key = `fac:${String(f.id)}`;
      const radius = state.facilityDotRadius;
      const signature = `${lat}|${lon}|${radius}|${pinColor}|${pulseClass}`;
      desired.set(key, {
        type: "single",
        f,
        lat,
        lon,
        radius,
        fillColor: pinColor,
        pulseClass,
        signature
      });
    } else {
      const sortedIds = cluster.items.map((i) => String(i.f.id)).sort();
      const key = `cluster:${sortedIds.join(",")}`;
      const count = cluster.items.length;
      const sevClass =
        cluster.maxSevRank === 3
          ? "extreme"
          : cluster.maxSevRank === 2
            ? "severe"
            : cluster.maxSevRank === 1
              ? "moderate"
              : feedSummary.isDegraded
                ? "degraded"
                : "clear";
      const iconHtml = `<div class="facility-cluster-badge ${sevClass} ${cluster.pulseClass}" title="${count} monitored facilities — click to view list">${count}</div>`;
      const zIndexOffset = 500 + cluster.maxSevRank * 100;

      const sortedClusterItems = [...cluster.items].sort((a, b) => {
        if (b.sevRank !== a.sevRank) return b.sevRank - a.sevRank;
        const bCount = b.activeThreats?.length || 0;
        const aCount = a.activeThreats?.length || 0;
        if (bCount !== aCount) return bCount - aCount;
        return String(a.f.name || "").localeCompare(String(b.f.name || ""), undefined, { sensitivity: "base" });
      });

      const popupSigParts = sortedClusterItems.map((item) => {
        const threatSig = (item.activeThreats || [])
          .slice(0, 3)
          .map((a) => `${a.id}:${a.event}:${a.severity}`)
          .join(",");
        return `${item.f.id}:${item.f.name || ""}:${item.pinColor}:${item.activeThreats?.length || 0}:${threatSig}`;
      });
      const popupSig = `${feedSummary.signature}|${popupSigParts.join(";")}`;
      const signature = `${cluster.avgLat}|${cluster.avgLon}|${iconHtml}|${zIndexOffset}|${popupSig}`;

      desired.set(key, {
        type: "cluster",
        cluster,
        sortedClusterItems,
        avgLat: cluster.avgLat,
        avgLon: cluster.avgLon,
        iconHtml,
        zIndexOffset,
        popupSig,
        signature
      });
    }
  }

  // 1. Remove obsolete facility/cluster markers across all 3 world copies
  for (const [key, entry] of Array.from(facilityMarkerRegistry.entries())) {
    const nextSpec = desired.get(key);
    if (!nextSpec || nextSpec.type !== entry.type || entry.targetContainer !== targetContainer) {
      if (entry.targetContainer && typeof entry.targetContainer.removeLayer === "function") {
        for (const layer of entry.layers) {
          entry.targetContainer.removeLayer(layer);
        }
      }
      facilityMarkerRegistry.delete(key);
    }
  }

  // 2. Reconcile desired markers (update in place when key & membership match, create only new ones)
  const activeMarkers = [];
  for (const [key, spec] of desired.entries()) {
    const existing = facilityMarkerRegistry.get(key);

    if (spec.type === "single") {
      if (existing) {
        if (existing.signature !== spec.signature) {
          for (let idx = 0; idx < existing.layers.length; idx++) {
            const marker = existing.layers[idx];
            const off = lonOffsets[idx];
            if (existing.lat !== spec.lat || existing.lon !== spec.lon) {
              if (typeof marker.setLatLng === "function") {
                marker.setLatLng([spec.lat, spec.lon + off]);
              }
            }
            if (existing.radius !== spec.radius || existing.fillColor !== spec.fillColor) {
              if (typeof marker.setStyle === "function") {
                marker.setStyle({ radius: spec.radius, fillColor: spec.fillColor });
              }
              if (typeof marker.setRadius === "function") {
                marker.setRadius(spec.radius);
              }
            }
            if (existing.pulseClass !== spec.pulseClass) {
              const el = typeof marker.getElement === "function" ? marker.getElement() : marker._path;
              if (el?.classList) {
                if (existing.pulseClass) el.classList.remove(existing.pulseClass);
                if (spec.pulseClass) el.classList.add(spec.pulseClass);
              }
              if (marker.options) marker.options.className = spec.pulseClass;
            }
          }
          existing.lat = spec.lat;
          existing.lon = spec.lon;
          existing.radius = spec.radius;
          existing.fillColor = spec.fillColor;
          existing.pulseClass = spec.pulseClass;
          existing.signature = spec.signature;
        }
        for (const m of existing.layers) activeMarkers.push(m);
      } else {
        const layers = [];
        for (const off of lonOffsets) {
          const marker = L.circleMarker([spec.lat, spec.lon + off], {
            pane: "facilityPane",
            radius: spec.radius,
            fillColor: spec.fillColor,
            color: getCssToken("--text-white"),
            weight: 1.5,
            opacity: 1,
            fillOpacity: 0.9,
            className: spec.pulseClass
          }).addTo(targetContainer);

          marker._facilityId = spec.f.id;
          layers.push(marker);
          activeMarkers.push(marker);
        }
        facilityMarkerRegistry.set(key, {
          type: "single",
          targetContainer,
          layers,
          lat: spec.lat,
          lon: spec.lon,
          radius: spec.radius,
          fillColor: spec.fillColor,
          pulseClass: spec.pulseClass,
          signature: spec.signature
        });
      }
    } else {
      if (existing) {
        if (existing.signature !== spec.signature) {
          const iconChanged = existing.iconHtml !== spec.iconHtml;
          const nextIcon = iconChanged
            ? L.divIcon({
                className: "facility-cluster-wrap",
                html: spec.iconHtml,
                iconSize: [28, 28],
                iconAnchor: [14, 14]
              })
            : null;
          const popupChanged = existing.popupSig !== spec.popupSig;
          const nextPopupHtml = popupChanged ? buildClusterPopupHtml(spec.cluster, spec.sortedClusterItems) : null;

          for (let idx = 0; idx < existing.layers.length; idx++) {
            const cMarker = existing.layers[idx];
            const off = lonOffsets[idx];
            if (existing.avgLat !== spec.avgLat || existing.avgLon !== spec.avgLon) {
              if (typeof cMarker.setLatLng === "function") {
                cMarker.setLatLng([spec.avgLat, spec.avgLon + off]);
              }
            }
            if (iconChanged && typeof cMarker.setIcon === "function") {
              cMarker.setIcon(nextIcon);
            }
            if (existing.zIndexOffset !== spec.zIndexOffset && typeof cMarker.setZIndexOffset === "function") {
              cMarker.setZIndexOffset(spec.zIndexOffset);
            }
            if (popupChanged) {
              if (typeof cMarker.setPopupContent === "function") {
                cMarker.setPopupContent(nextPopupHtml);
              } else if (typeof cMarker.bindPopup === "function") {
                cMarker.bindPopup(nextPopupHtml, getMapPopupOptions({ maxWidth: 340 }));
              }
            }
          }
          existing.avgLat = spec.avgLat;
          existing.avgLon = spec.avgLon;
          existing.iconHtml = spec.iconHtml;
          existing.zIndexOffset = spec.zIndexOffset;
          existing.popupSig = spec.popupSig;
          existing.signature = spec.signature;
        }
        for (const m of existing.layers) activeMarkers.push(m);
      } else {
        const icon = L.divIcon({
          className: "facility-cluster-wrap",
          html: spec.iconHtml,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        const clusterPopupHtml = buildClusterPopupHtml(spec.cluster, spec.sortedClusterItems);
        const layers = [];

        for (const off of lonOffsets) {
          const cMarker = L.marker([spec.avgLat, spec.avgLon + off], {
            pane: "facilityPane",
            icon,
            zIndexOffset: spec.zIndexOffset
          }).addTo(targetContainer);

          cMarker.bindPopup(clusterPopupHtml, getMapPopupOptions({ maxWidth: 340 }));
          cMarker.on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            const boundPopup = typeof cMarker.getPopup === "function" ? cMarker.getPopup() : null;
            if (boundPopup?.options) {
              Object.assign(boundPopup.options, getMapPopupOptions({ maxWidth: 340 }));
            }
            cMarker.openPopup();
          });
          layers.push(cMarker);
          activeMarkers.push(cMarker);
        }

        facilityMarkerRegistry.set(key, {
          type: "cluster",
          targetContainer,
          layers,
          avgLat: spec.avgLat,
          avgLon: spec.avgLon,
          iconHtml: spec.iconHtml,
          zIndexOffset: spec.zIndexOffset,
          popupSig: spec.popupSig,
          signature: spec.signature
        });
      }
    }
  }

  state.facilityMarkers = activeMarkers;
}

export function setFacilityDotRadius(val) {
  let r = Number(val);
  if (Number.isNaN(r)) r = 7;
  r = Math.max(3, Math.min(24, r));
  state.facilityDotRadius = r;
  localStorage.setItem("facility_dot_radius", String(r));

  const badge = document.getElementById("dot-size-val-badge");
  if (badge) badge.textContent = `${r} px`;
  const slider = document.getElementById("facility-dot-slider");
  if (slider) slider.value = String(r);

  renderFacilityMarkers();
  if (typeof window.saveUserMapSettings === "function") window.saveUserMapSettings();
}

// ============================================================================
// TOP MAP SEARCH BAR (FACILITIES + ADDRESSES)
// ============================================================================
let mapTopSearchDebounceTimer = null;
let mapTopSearchItems = [];
let mapTopSearchSelectedIndex = -1;
let mapTopSearchActiveRequestId = 0;
let mapTopSearchAbortController = null;
let searchedAddressMarker = null;
let pendingMapPinPrefill = null;
let mapTopSearchClickOutsideBound = false;

function abortMapTopSearchRequest() {
  if (mapTopSearchAbortController) {
    try {
      mapTopSearchAbortController.abort();
    } catch {}
    mapTopSearchAbortController = null;
  }
}

const ADDRESS_ABBREV_MAP = {
  street: "st",
  st: "st",
  drive: "dr",
  dr: "dr",
  avenue: "ave",
  ave: "ave",
  road: "rd",
  rd: "rd",
  boulevard: "blvd",
  blvd: "blvd",
  lane: "ln",
  ln: "ln",
  court: "ct",
  ct: "ct",
  circle: "cir",
  cir: "cir",
  parkway: "pkwy",
  pkwy: "pkwy",
  highway: "hwy",
  hwy: "hwy",
  place: "pl",
  pl: "pl",
  terrace: "ter",
  ter: "ter",
  trail: "trl",
  trl: "trl",
  way: "way",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  northeast: "ne",
  northwest: "nw",
  southeast: "se",
  southwest: "sw"
};

export function formatFacilityFullAddress(fac) {
  if (!fac) return "";
  const rawAddr = String(fac.address || "").trim();
  const city = String(fac.city || "").trim();
  const st = String(fac.state || "").trim();
  const zip = String(fac.zip || "")
    .trim()
    .slice(0, 5);
  const stateZip = [st, zip].filter(Boolean).join(" ");

  if (!rawAddr) {
    return [city, stateZip].filter(Boolean).join(", ");
  }
  const lowerRaw = rawAddr.toLowerCase();
  const parts = [rawAddr];
  if (city && !lowerRaw.includes(city.toLowerCase())) {
    parts.push(city);
  }
  if (stateZip && !lowerRaw.includes(st.toLowerCase())) {
    parts.push(stateZip);
  } else if (zip && !lowerRaw.includes(zip)) {
    parts[parts.length - 1] = `${parts[parts.length - 1]} ${zip}`.trim();
  }
  return parts.filter(Boolean).join(", ");
}

export function formatAddressCandidateDisplay(cand) {
  if (!cand) return "";
  const street = String(cand.street || "").trim();
  const city = String(cand.city || "").trim();
  const county = String(cand.county || "").trim();
  const st = String(cand.state || "").trim();
  const zip = String(cand.zip || "")
    .trim()
    .slice(0, 5);
  const stateZip = [st, zip].filter(Boolean).join(" ");
  if (!street && !city) {
    if (county) {
      return [county, stateZip].filter(Boolean).join(", ");
    }
    if (!zip && cand.primaryDisplay) {
      return String(cand.primaryDisplay).trim();
    }
  }
  const joined = [street, city, stateZip].filter(Boolean).join(", ");
  return joined || String(cand.primaryDisplay || "").trim();
}

export function normalizeAddressForComparison(raw) {
  if (!raw) return "";
  const tokens = String(raw)
    .toLowerCase()
    .replace(/\bunited states of america\b|\bunited states\b|\busa\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => ADDRESS_ABBREV_MAP[tok] || tok);
  return tokens.join(" ");
}

export function findFacilityMatchingAddressCandidate(cand) {
  if (!cand) return null;
  const candFullNorm = normalizeAddressForComparison(formatAddressCandidateDisplay(cand));
  const candPrimaryNorm = normalizeAddressForComparison(cand.primaryDisplay || "");
  const candStreetNorm = normalizeAddressForComparison(cand.street || "");
  const candCityNorm = normalizeAddressForComparison(cand.city || "");
  const candStateNorm = String(cand.state || "")
    .trim()
    .toLowerCase();
  const candZip5 = String(cand.zip || "")
    .trim()
    .slice(0, 5);
  const candHouseMatch = candStreetNorm.match(/^(\d+[a-z]?)\b/);
  const candHouse = candHouseMatch ? candHouseMatch[1] : "";

  for (const fac of state.currentFacilities || []) {
    const facFull = formatFacilityFullAddress(fac);
    const facFullNorm = normalizeAddressForComparison(facFull);
    const facStreetNorm = normalizeAddressForComparison(fac.address || "");
    const facCityNorm = normalizeAddressForComparison(fac.city || "");
    const facStateNorm = String(fac.state || "")
      .trim()
      .toLowerCase();
    const facZip5 = String(fac.zip || "")
      .trim()
      .slice(0, 5);

    if (facFullNorm && (facFullNorm === candFullNorm || facFullNorm === candPrimaryNorm)) {
      return fac;
    }

    if (facStreetNorm && candStreetNorm && facStreetNorm === candStreetNorm) {
      if (facZip5 && candZip5 && facZip5 === candZip5) {
        return fac;
      }
      if (
        facCityNorm &&
        candCityNorm &&
        facCityNorm === candCityNorm &&
        (!facStateNorm || !candStateNorm || facStateNorm === candStateNorm)
      ) {
        return fac;
      }
    }

    // Also check if facility's raw address contains city/state inline and matches candidate
    if (facStreetNorm && candPrimaryNorm && facStreetNorm === candPrimaryNorm) {
      return fac;
    }

    // Coordinate + house number identity check (~40m tolerance)
    const fCoords = getFacilityCoords(fac);
    if (fCoords && !Number.isNaN(Number(cand.lat)) && !Number.isNaN(Number(cand.lon))) {
      const dLat = Math.abs(fCoords.lat - Number(cand.lat));
      const dLon = Math.abs(fCoords.lon - Number(cand.lon));
      if (dLat < 0.0004 && dLon < 0.0004) {
        const facHouseMatch = facStreetNorm.match(/^(\d+[a-z]?)\b/);
        const facHouse = facHouseMatch ? facHouseMatch[1] : "";
        if (
          (facHouse && candHouse && facHouse === candHouse) ||
          (facStreetNorm && candStreetNorm && facStreetNorm === candStreetNorm)
        ) {
          return fac;
        }
      }
    }
  }
  return null;
}

export function findMatchingFacilitiesForTopSearch(query) {
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return [];
  const qNorm = normalizeAddressForComparison(q);
  const qTokens = qNorm.split(/\s+/).filter(Boolean);

  const scored = [];
  for (const fac of state.currentFacilities || []) {
    const coords = getFacilityCoords(fac);
    if (!coords) continue;

    const name = String(fac.name || "").trim();
    const nameLower = name.toLowerCase();
    const fullAddr = formatFacilityFullAddress(fac);
    const fullAddrLower = fullAddr.toLowerCase();
    const combinedNorm = normalizeAddressForComparison(`${name} ${fullAddr}`);

    let matchScore = 0;
    if (nameLower === q) {
      matchScore = 100;
    } else if (nameLower.startsWith(q)) {
      matchScore = 90;
    } else if (nameLower.includes(q)) {
      matchScore = 80;
    } else if (fullAddrLower.startsWith(q)) {
      matchScore = 70;
    } else if (fullAddrLower.includes(q)) {
      matchScore = 65;
    } else if (qTokens.length > 0 && qTokens.every((t) => combinedNorm.includes(t))) {
      const nameNorm = normalizeAddressForComparison(name);
      const anyNameToken = qTokens.some((t) => nameNorm.includes(t));
      matchScore = anyNameToken ? 75 : 60;
    }

    if (matchScore > 0) {
      scored.push({
        score: matchScore,
        item: {
          type: "facility",
          id: fac.id,
          name: name || fac.id,
          addressDisplay: fullAddr,
          lat: coords.lat,
          lon: coords.lon,
          facility: fac
        }
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return scored.slice(0, 8).map((s) => s.item);
}

async function queryAddressCandidatesForTopSearch(query, options = {}) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const rawItems = await searchAddressCandidates(q, {
    signal: options.signal,
    mode: "suggestions",
    limit: 5,
    allowNominatimFallback: true
  });
  const deduped = [];
  const seen = new Set();
  for (const cand of rawItems) {
    const normDisp = normalizeAddressForComparison(formatAddressCandidateDisplay(cand));
    if (!normDisp || seen.has(normDisp)) continue;
    seen.add(normDisp);
    deduped.push(cand);
  }
  return deduped;
}

export function buildMergedTopSearchList(facilityItems, addressCandidates) {
  const facilitiesOut = [...facilityItems];
  const facilityIdSet = new Set(facilitiesOut.map((f) => f.id));
  const addressesOut = [];
  const seenAddressNorms = new Set();

  for (const cand of addressCandidates || []) {
    const addrDisplay = formatAddressCandidateDisplay(cand);
    const addrNorm = normalizeAddressForComparison(addrDisplay);
    if (!addrDisplay || !addrNorm) continue;
    if (seenAddressNorms.has(addrNorm)) continue;

    // Check if this geocoded address is identical to any registered facility
    const matchedFac = findFacilityMatchingAddressCandidate(cand);
    if (matchedFac) {
      // Ensure the facility is shown in the facility section, and do NOT show the duplicate address
      if (!facilityIdSet.has(matchedFac.id)) {
        const coords = getFacilityCoords(matchedFac);
        if (coords) {
          facilityIdSet.add(matchedFac.id);
          facilitiesOut.push({
            type: "facility",
            id: matchedFac.id,
            name: matchedFac.name || matchedFac.id,
            addressDisplay: formatFacilityFullAddress(matchedFac),
            lat: coords.lat,
            lon: coords.lon,
            facility: matchedFac
          });
        }
      }
      continue;
    }

    seenAddressNorms.add(addrNorm);
    addressesOut.push({
      type: "address",
      addressDisplay: addrDisplay,
      street: cand.street || "",
      city: cand.city || "",
      state: cand.state || "",
      zip: cand.zip || "",
      county: cand.county || "",
      placeType: cand.placeType || "",
      extent: cand.extent || null,
      lat: Number(cand.lat),
      lon: Number(cand.lon)
    });
  }

  // Matching facilities ALWAYS display first, followed by deduplicated addresses
  return [...facilitiesOut, ...addressesOut.slice(0, 6)];
}

export function expandMapTopSearch() {
  ensureTopSearchClickOutsideListener();
  const wrapper = document.getElementById("map-top-search-wrapper");
  const input = document.getElementById("map-top-search-input");
  const clearBtn = document.getElementById("map-top-search-clear");
  const viewMap = document.getElementById("view-map");
  const mapContainer = document.getElementById("map-container");
  if (wrapper && !wrapper.classList.contains("expanded")) {
    wrapper.classList.add("expanded");
  }
  if (viewMap) viewMap.classList.add("search-expanded");
  if (mapContainer) mapContainer.classList.add("search-expanded");
  if (clearBtn) {
    clearBtn.style.display = "inline-flex";
  }
  if (input) {
    setTimeout(() => {
      input.focus();
      if (input.value?.trim()) {
        handleMapTopSearchFocus();
      }
    }, 60);
  }
}

export function collapseMapTopSearch() {
  const wrapper = document.getElementById("map-top-search-wrapper");
  const resultsEl = document.getElementById("map-top-search-results");
  const input = document.getElementById("map-top-search-input");
  const clearBtn = document.getElementById("map-top-search-clear");
  const viewMap = document.getElementById("view-map");
  const mapContainer = document.getElementById("map-container");
  if (resultsEl) resultsEl.style.display = "none";
  if (wrapper) wrapper.classList.remove("expanded");
  if (viewMap) viewMap.classList.remove("search-expanded");
  if (mapContainer) mapContainer.classList.remove("search-expanded");
  if (clearBtn && !input?.value && !searchedAddressMarker) {
    clearBtn.style.display = "none";
  }
  if (input) input.blur();
}

function ensureTopSearchClickOutsideListener() {
  if (mapTopSearchClickOutsideBound || typeof document === "undefined") return;
  mapTopSearchClickOutsideBound = true;
  document.addEventListener("mousedown", (e) => {
    const wrapper = document.getElementById("map-top-search-wrapper");
    if (wrapper && !wrapper.contains(e.target)) {
      collapseMapTopSearch();
    }
  });
}

export function renderMapTopSearchResults(items, query, isLoadingAddresses = false) {
  const resultsEl = document.getElementById("map-top-search-results");
  if (!resultsEl) return;

  mapTopSearchItems = items || [];
  if (mapTopSearchSelectedIndex >= mapTopSearchItems.length) {
    mapTopSearchSelectedIndex = -1;
  }

  if (mapTopSearchItems.length === 0) {
    if (isLoadingAddresses) {
      resultsEl.innerHTML = `<div style="padding: 10px 12px; font-size: 12px; color: var(--text-dim); text-align: center;">Searching facilities and addresses...</div>`;
    } else {
      resultsEl.innerHTML = `<div style="padding: 10px 12px; font-size: 12px; color: var(--text-dim); text-align: center;">No matching facilities or addresses for "${escapeHtml(query)}"</div>`;
    }
    resultsEl.style.display = "block";
    return;
  }

  resultsEl.innerHTML = mapTopSearchItems
    .map((item, idx) => {
      const activeClass = idx === mapTopSearchSelectedIndex ? " active" : "";
      if (item.type === "facility") {
        // Facilities show name and address
        return `
        <button type="button" class="btn-reset map-top-search-item${activeClass}" data-idx="${idx}" data-type="facility" data-click-action="selectMapTopSearchResult" data-action-arg="${idx}">
          <span class="map-top-search-item-facility-name">${escapeHtml(item.name)}</span>
          <span class="map-top-search-item-facility-addr">${escapeHtml(item.addressDisplay || "No street address")}</span>
        </button>
      `;
      }
      // Addresses ONLY show address
      return `
      <button type="button" class="btn-reset map-top-search-item${activeClass}" data-idx="${idx}" data-type="address" data-click-action="selectMapTopSearchResult" data-action-arg="${idx}">
        <span class="map-top-search-item-address-only">${escapeHtml(item.addressDisplay)}</span>
      </button>
    `;
    })
    .join("");

  resultsEl.style.display = "block";
}

export function handleMapTopSearchInput(rawVal) {
  ensureTopSearchClickOutsideListener();
  const val = String(rawVal || "");
  const trimmed = val.trim();
  const clearBtn = document.getElementById("map-top-search-clear");
  const spinner = document.getElementById("map-top-search-spinner");
  const resultsEl = document.getElementById("map-top-search-results");

  if (clearBtn) {
    const wrapper = document.getElementById("map-top-search-wrapper");
    const isExpanded = Boolean(wrapper?.classList.contains("expanded"));
    clearBtn.style.display = isExpanded || val.length > 0 || searchedAddressMarker ? "inline-flex" : "none";
  }

  if (mapTopSearchDebounceTimer) {
    clearTimeout(mapTopSearchDebounceTimer);
    mapTopSearchDebounceTimer = null;
  }
  abortMapTopSearchRequest();

  if (!trimmed) {
    mapTopSearchActiveRequestId++;
    if (spinner) spinner.style.display = "none";
    if (resultsEl) resultsEl.style.display = "none";
    mapTopSearchItems = [];
    mapTopSearchSelectedIndex = -1;
    return;
  }

  // 1. Immediately match registered facilities (by name AND address) and display them first
  const facilityMatches = findMatchingFacilitiesForTopSearch(trimmed);
  mapTopSearchSelectedIndex = -1;
  renderMapTopSearchResults(facilityMatches, trimmed, trimmed.length >= 3);

  if (trimmed.length < 3) {
    mapTopSearchActiveRequestId++;
    if (spinner) spinner.style.display = "none";
    return;
  }

  // 2. Debounce external address geocoding and merge below matching facilities
  const reqId = ++mapTopSearchActiveRequestId;
  if (spinner) spinner.style.display = "inline-block";

  mapTopSearchDebounceTimer = setTimeout(async () => {
    mapTopSearchDebounceTimer = null;
    if (reqId !== mapTopSearchActiveRequestId) return;
    const controller = new AbortController();
    mapTopSearchAbortController = controller;
    try {
      const addrCandidates = await queryAddressCandidatesForTopSearch(trimmed, {
        signal: controller.signal
      });
      if (reqId !== mapTopSearchActiveRequestId || controller.signal.aborted) return;
      const latestFacilities = findMatchingFacilitiesForTopSearch(trimmed);
      const merged = buildMergedTopSearchList(latestFacilities, addrCandidates);
      renderMapTopSearchResults(merged, trimmed, false);
    } catch (err) {
      if (isAbortError(err)) return;
    } finally {
      if (mapTopSearchAbortController === controller) {
        mapTopSearchAbortController = null;
      }
      if (reqId === mapTopSearchActiveRequestId && spinner) {
        spinner.style.display = "none";
      }
    }
  }, 240);
}

export function handleMapTopSearchFocus() {
  ensureTopSearchClickOutsideListener();
  if (typeof window !== "undefined" && window.innerWidth <= 768 && state.mobileLayerSheetOpen) {
    if (typeof window.toggleMobileLayerSheet === "function") {
      window.toggleMobileLayerSheet(false);
    }
  }
  const input = document.getElementById("map-top-search-input");
  const resultsEl = document.getElementById("map-top-search-results");
  if (input?.value.trim() && mapTopSearchItems.length > 0 && resultsEl) {
    resultsEl.style.display = "block";
  }
}

export function handleMapTopSearchKeydown(event) {
  const resultsEl = document.getElementById("map-top-search-results");
  if (!resultsEl || resultsEl.style.display === "none" || mapTopSearchItems.length === 0) {
    if (event.key === "Escape") {
      if (resultsEl) resultsEl.style.display = "none";
    }
    return;
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    mapTopSearchSelectedIndex = (mapTopSearchSelectedIndex + 1) % mapTopSearchItems.length;
    updateMapTopSearchActiveHighlight();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    mapTopSearchSelectedIndex = (mapTopSearchSelectedIndex - 1 + mapTopSearchItems.length) % mapTopSearchItems.length;
    updateMapTopSearchActiveHighlight();
  } else if (event.key === "Enter") {
    event.preventDefault();
    const targetIdx = Math.max(mapTopSearchSelectedIndex, 0);
    selectMapTopSearchResult(targetIdx);
  } else if (event.key === "Escape") {
    event.preventDefault();
    collapseMapTopSearch();
  }
}

function updateMapTopSearchActiveHighlight() {
  const resultsEl = document.getElementById("map-top-search-results");
  if (!resultsEl) return;
  const rows = resultsEl.querySelectorAll(".map-top-search-item");
  rows.forEach((row, i) => {
    if (i === mapTopSearchSelectedIndex) {
      row.classList.add("active");
      row.scrollIntoView({ block: "nearest" });
    } else {
      row.classList.remove("active");
    }
  });
}

function createSearchedAddressPinIcon() {
  return L.divIcon({
    className: "searched-address-pin-icon",
    iconSize: [30, 42],
    iconAnchor: [15, 40],
    popupAnchor: [0, -36],
    html: `
      <svg class="searched-address-pin-svg" width="30" height="42" viewBox="0 0 30 42" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M15 1.5C7.54416 1.5 1.5 7.54416 1.5 15C1.5 24.75 15 39.75 15 39.75C15 39.75 28.5 24.75 28.5 15C28.5 7.54416 22.4558 1.5 15 1.5Z" fill="var(--accent-blue)" stroke="var(--text-white)" stroke-width="2.2"/>
        <circle cx="15" cy="15" r="5.5" fill="var(--text-white)"/>
      </svg>
    `
  });
}

export function removeSearchedAddressPin() {
  if (searchedAddressMarker && state.mapInstance) {
    try {
      state.mapInstance.removeLayer(searchedAddressMarker);
    } catch {}
  }
  searchedAddressMarker = null;
  pendingMapPinPrefill = null;
}

export function openFacilityModalFromMapPin() {
  const prefill = pendingMapPinPrefill ? { ...pendingMapPinPrefill } : null;
  if (searchedAddressMarker && typeof searchedAddressMarker.closePopup === "function") {
    try {
      searchedAddressMarker.closePopup();
    } catch {}
  }
  if (typeof window !== "undefined" && typeof window.openAddFacilityModal === "function") {
    window.openAddFacilityModal("", prefill);
    return;
  }
  loadFacilitiesModule().then((mod) => {
    if (mod && typeof mod.openAddFacilityModal === "function") {
      mod.openAddFacilityModal("", prefill);
    }
  });
}

export function placeContextMenuPin(latlng) {
  if (!latlng || !state.mapInstance || typeof L === "undefined") return;
  const lat = Number(latlng.lat);
  const lon = Number(latlng.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

  removeSearchedAddressPin();
  pendingMapPinPrefill = { lat, lon };

  searchedAddressMarker = L.marker([lat, lon], {
    icon: createSearchedAddressPinIcon(),
    pane: "facilityPane",
    zIndexOffset: 2000
  }).addTo(state.mapInstance);

  const popupHtml = `
    <div style="font-family: Inter, system-ui, sans-serif; min-width: 190px; max-width: 260px; padding: 2px;">
      <div style="font-size: var(--font-size-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent-blue-light); margin-bottom: 3px;">${uiIcon("mapPin", 12)} Selected Location</div>
      <div style="font-size: var(--font-size-xs); font-family: var(--font-mono, monospace); color: var(--text-main, var(--text-bright));">${lat.toFixed(5)}, ${lon.toFixed(5)}</div>
      <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(148, 163, 184, 0.2);">
        <button type="button" class="btn-primary map-pin-add-btn" data-click-action="openFacilityModalFromMapPin" style="width: 100%; padding: 6px 10px; font-size: var(--font-size-xs); font-weight: 600; border-radius: 6px; background: var(--accent-blue, var(--accent-blue)); color: var(--text-white); border: none; cursor: pointer;">Add Location Here</button>
      </div>
    </div>
  `;
  searchedAddressMarker.bindPopup(popupHtml, getMapPopupOptions({ closeButton: true, autoPan: true, maxWidth: 280 }));
  searchedAddressMarker.openPopup();
}

export function resolveSearchFallbackZoom(item) {
  if (!item || typeof item !== "object") return 15;
  const placeType = String(item.placeType || "")
    .trim()
    .toLowerCase();
  if (placeType === "street") return 15;
  if (placeType === "city") return 11;
  if (placeType === "island") return 10;
  if (placeType === "county") return 9;
  if (placeType === "state") return 6;

  if (String(item.street || "").trim()) return 15;
  if (String(item.city || "").trim()) return 11;
  if (String(item.county || "").trim()) return 9;
  if (String(item.state || "").trim()) return 6;
  return 15;
}

function isUsableSearchExtent(extent) {
  if (!extent || typeof extent !== "object") return false;
  const { south, west, north, east } = extent;
  if (!Number.isFinite(south) || !Number.isFinite(west) || !Number.isFinite(north) || !Number.isFinite(east)) {
    return false;
  }
  if (south < -90 || north > 90 || west < -180 || east > 180 || south > north || west > east) {
    return false;
  }
  if (south === north && west === east) return false;
  if (east - west > 180) return false;
  return true;
}

export function selectMapTopSearchResult(idx) {
  const item = mapTopSearchItems[idx];
  if (!item || !state.mapInstance || typeof L === "undefined") return;

  if (mapTopSearchDebounceTimer) {
    clearTimeout(mapTopSearchDebounceTimer);
    mapTopSearchDebounceTimer = null;
  }
  abortMapTopSearchRequest();
  mapTopSearchActiveRequestId++;
  const spinner = document.getElementById("map-top-search-spinner");
  if (spinner) spinner.style.display = "none";

  const input = document.getElementById("map-top-search-input");
  const resultsEl = document.getElementById("map-top-search-results");
  const clearBtn = document.getElementById("map-top-search-clear");

  if (resultsEl) resultsEl.style.display = "none";

  const lat = Number(item.lat);
  const lon = Number(item.lon);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return;

  if (item.type === "facility") {
    if (input) input.value = item.name;
    if (clearBtn) clearBtn.style.display = "inline-flex";
    removeSearchedAddressPin();
    state.mapInstance.setView([lat, lon], 15, { animate: true });
    setTimeout(() => {
      handleMapPointClick(L.latLng(lat, lon));
    }, 150);
  } else {
    if (input) input.value = item.addressDisplay;
    if (clearBtn) clearBtn.style.display = "inline-flex";
    removeSearchedAddressPin();

    // Place a map pin (not a circle dot) indicating a searched location rather than a facility
    pendingMapPinPrefill = {
      lat,
      lon,
      address: item.street || (!item.city && !item.state && !item.zip ? item.addressDisplay || "" : ""),
      city: item.city || "",
      state: item.state || "",
      zip: item.zip || "",
      county: item.county || ""
    };

    searchedAddressMarker = L.marker([lat, lon], {
      icon: createSearchedAddressPinIcon(),
      pane: "facilityPane",
      zIndexOffset: 2000
    }).addTo(state.mapInstance);

    const popupHtml = `
      <div style="font-family: Inter, system-ui, sans-serif; min-width: 190px; max-width: 260px; padding: 2px;">
        <div style="font-size: var(--font-size-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent-blue-light); margin-bottom: 3px;">${uiIcon("mapPin", 12)} Searched Location</div>
        <div style="font-size: 12.5px; font-weight: 600; color: var(--text-main, var(--text-bright)); line-height: 1.35;">${escapeHtml(item.addressDisplay)}</div>
        <div style="font-size: var(--font-size-xs); color: var(--text-dim, var(--text-muted)); margin-top: 4px;">${lat.toFixed(5)}, ${lon.toFixed(5)}</div>
        <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(148, 163, 184, 0.2);">
          <button type="button" class="btn-primary map-pin-add-btn" data-click-action="openFacilityModalFromMapPin" style="width: 100%; padding: 6px 10px; font-size: var(--font-size-xs); font-weight: 600; border-radius: 6px; background: var(--accent-blue, var(--accent-blue)); color: var(--text-white); border: none; cursor: pointer;">Add as Location</button>
        </div>
      </div>
    `;
    searchedAddressMarker.bindPopup(
      popupHtml,
      getMapPopupOptions({ closeButton: true, autoPan: false, maxWidth: 280 })
    );

    // Fit geographic extent when available; otherwise fall back to granularity-based zoom
    if (isUsableSearchExtent(item.extent) && typeof state.mapInstance.fitBounds === "function") {
      state.mapInstance.fitBounds(
        [
          [item.extent.south, item.extent.west],
          [item.extent.north, item.extent.east]
        ],
        { ...getMapFitPadding(40), maxZoom: 15, animate: true }
      );
    } else {
      state.mapInstance.setView([lat, lon], resolveSearchFallbackZoom(item), { animate: true });
    }
    searchedAddressMarker.openPopup();
  }
}

export function clearMapTopSearch() {
  if (mapTopSearchDebounceTimer) {
    clearTimeout(mapTopSearchDebounceTimer);
    mapTopSearchDebounceTimer = null;
  }
  abortMapTopSearchRequest();
  mapTopSearchActiveRequestId++;
  mapTopSearchItems = [];
  mapTopSearchSelectedIndex = -1;

  const input = document.getElementById("map-top-search-input");
  const resultsEl = document.getElementById("map-top-search-results");
  const clearBtn = document.getElementById("map-top-search-clear");
  const spinner = document.getElementById("map-top-search-spinner");
  const wasEmpty = !input?.value.trim();
  const hadPin = Boolean(searchedAddressMarker);

  if (input) input.value = "";
  if (resultsEl) {
    resultsEl.innerHTML = "";
    resultsEl.style.display = "none";
  }
  if (spinner) spinner.style.display = "none";

  removeSearchedAddressPin();

  const isMobile = typeof window !== "undefined" && window.innerWidth <= 768;
  if (isMobile || (wasEmpty && !hadPin)) {
    collapseMapTopSearch();
  } else if (clearBtn) {
    const wrapper = document.getElementById("map-top-search-wrapper");
    clearBtn.style.display = wrapper?.classList.contains("expanded") ? "inline-flex" : "none";
  }
}
