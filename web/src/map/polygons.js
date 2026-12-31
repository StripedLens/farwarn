// web/src/map/polygons.js
// Hazard polygons rendering, multi-alert intersection detection, and click popups

import { state } from "../core/state.js";
import { apiRequest } from "../core/api.js";
import {
  escapeHtml,
  sanitizeHttpUrl,
  haversineDistance,
  formatAbbreviatedTimeWindow,
  formatTimeWithZone,
  cloneGeometryWithLonOffset,
  pointInGeoJsonGeometry,
  getDegradedFeedSummary,
  resolveFacilityGroup
} from "../core/utils.js";
import { getLoadedFlightsModule } from "../core/lazy.js";
import {
  parseTropicalDisturbanceProbabilities,
  truncateTropicalSummary,
  sanitizeTropicalDomKey
} from "../core/tropical_format.js";
import {
  isAlertDisabledOnMap,
  isTropicalDisabledOnMap,
  isLayerActive,
  frameActiveFacilitiesOrDefault,
  getMapPopupOptions
} from "./map.js";
import { reportMapLayerError, clearMapLayerError, reportMapLayerStatus, clearMapLayerStatus } from "./resilience.js";
import { formatFacilityFullAddress } from "./facilities.js";

import { getCssToken } from "../core/theme-tokens.js";
import { uiIcon } from "../core/hazard_icons.js";

// Interactive hazard geometry registry for map pulsing on popup hover/touch
export const hazardLayersById = new Map();

export function registerHazardLayer(id, layer) {
  if (!id || !layer) return;
  const strId = String(id);
  if (!hazardLayersById.has(strId)) {
    hazardLayersById.set(strId, []);
  }
  hazardLayersById.get(strId).push(layer);
}

export function unregisterHazardLayer(id) {
  if (!id) return;
  hazardLayersById.delete(String(id));
}

export function highlightHazardGeometry(id) {
  unhighlightHazardGeometry();
  if (!id) return;
  const layers = hazardLayersById.get(String(id));
  if (!layers || layers.length === 0) return;
  for (const layer of layers) {
    const el = layer.getElement ? layer.getElement() : layer._path;
    if (el) {
      el.classList.add("geometry-pulse-highlight");
    }
    if (typeof layer.bringToFront === "function") {
      try {
        layer.bringToFront();
      } catch (_) {}
    }
  }
}

export function unhighlightHazardGeometry() {
  const pulsing = document.querySelectorAll(".geometry-pulse-highlight");
  pulsing.forEach((el) => {
    el.classList.remove("geometry-pulse-highlight");
  });
}

function formatPopupStatusBadges(alert) {
  const badges = [];
  const telem = alert?.telemetry || {};
  const damageThreat = String(telem.damageThreat || "").toUpperCase();
  const evLower = String(alert?.event || "").toLowerCase();
  const hlLower = String(alert?.headline || "").toLowerCase();
  const isTornadoEmergency =
    (evLower.includes("tornado") && damageThreat === "CATASTROPHIC") ||
    evLower.includes("tornado emergency") ||
    hlLower.includes("tornado emergency");

  if (isTornadoEmergency) {
    badges.push(`<span class="popup-verify-badge is-verified">TORNADO EMERGENCY</span>`);
  } else if (telem.tornadoClassification === "Verified") {
    badges.push(`<span class="popup-verify-badge is-verified">Verified: Spotted on Ground</span>`);
  } else if (telem.tornadoClassification === "Radar") {
    badges.push(`<span class="popup-verify-badge is-radar">Radar: Rotation Indicated</span>`);
  }

  if (alert?.feedStale) {
    badges.push(
      `<span class="popup-stale-badge">Cached (${escapeHtml(String(alert.feedUnreachableMins || 10))}m offline)</span>`
    );
  }

  return badges.length > 0 ? `<div class="popup-badge-row">${badges.join("")}</div>` : "";
}

const geometryBBoxCache = new WeakMap();
const affectedFacilitySetCache = new WeakMap();

export function getGeometryBBox(geometry) {
  if (!geometry || typeof geometry !== "object") return null;
  if (geometryBBoxCache.has(geometry)) {
    return geometryBBoxCache.get(geometry);
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  const extendCoord = (coord) => {
    if (!Array.isArray(coord) || coord.length < 2) return;
    const lon = Number(coord[0]);
    const lat = Number(coord[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  };

  const walkCoords = (coords) => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      extendCoord(coords);
      return;
    }
    for (let i = 0; i < coords.length; i++) {
      walkCoords(coords[i]);
    }
  };

  if (geometry.type === "Point" && Array.isArray(geometry.coordinates)) {
    extendCoord(geometry.coordinates);
  } else if (geometry.type === "Polygon" && Array.isArray(geometry.coordinates)) {
    for (const ring of geometry.coordinates) {
      if (!Array.isArray(ring)) continue;
      for (let i = 0; i < ring.length; i++) {
        extendCoord(ring[i]);
      }
    }
  } else if (geometry.type === "MultiPolygon" && Array.isArray(geometry.coordinates)) {
    for (const poly of geometry.coordinates) {
      if (!Array.isArray(poly)) continue;
      for (const ring of poly) {
        if (!Array.isArray(ring)) continue;
        for (let i = 0; i < ring.length; i++) {
          extendCoord(ring[i]);
        }
      }
    }
  } else if (geometry.type === "GeometryCollection" && Array.isArray(geometry.geometries)) {
    for (const sub of geometry.geometries) {
      const subBox = getGeometryBBox(sub);
      if (!subBox) continue;
      if (subBox.minLat < minLat) minLat = subBox.minLat;
      if (subBox.maxLat > maxLat) maxLat = subBox.maxLat;
      if (subBox.minLon < minLon) minLon = subBox.minLon;
      if (subBox.maxLon > maxLon) maxLon = subBox.maxLon;
    }
  } else if (Array.isArray(geometry.coordinates)) {
    walkCoords(geometry.coordinates);
  } else {
    return null;
  }

  const bbox = minLat === Infinity ? null : { minLat, maxLat, minLon, maxLon };
  geometryBBoxCache.set(geometry, bbox);
  return bbox;
}

function getAffectedFacilityIdSet(affectedFacilityIds) {
  if (!affectedFacilityIds) return null;
  if (affectedFacilityIds instanceof Set) {
    return affectedFacilityIds.size > 0 ? affectedFacilityIds : null;
  }
  if (!Array.isArray(affectedFacilityIds) || affectedFacilityIds.length === 0) return null;
  let idSet = affectedFacilitySetCache.get(affectedFacilityIds);
  if (!idSet) {
    idSet = new Set(affectedFacilityIds);
    affectedFacilitySetCache.set(affectedFacilityIds, idSet);
  }
  return idSet;
}

export function getActiveFacilitiesForOverlap(facilities = state.currentFacilities) {
  if (!Array.isArray(facilities) || facilities.length === 0) return [];
  const active = [];
  for (let i = 0; i < facilities.length; i++) {
    const fac = facilities[i];
    if (!fac || fac.isSilenced) continue;
    const lat = Number(fac.lat ?? fac.latitude);
    const lon = Number(fac.lon ?? fac.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
    active.push({ id: fac.id, lat, lon });
  }
  return active;
}

export function alertOverlapsFacilityRadius(alert, radiusMiles, prefilteredFacilities) {
  if (!state.currentFacilities || state.currentFacilities.length === 0) return true;
  if (!alert) return false;
  const activeFacilities = Array.isArray(prefilteredFacilities)
    ? prefilteredFacilities
    : getActiveFacilitiesForOverlap(state.currentFacilities);
  if (activeFacilities.length === 0) {
    if (alert.isBasinWide && !alert.geometry && state.currentFacilities.some((f) => f && !f.isSilenced)) {
      return true;
    }
    return false;
  }

  // Enterprise / basin-wide threats without geometry
  if (alert.isBasinWide && !alert.geometry) return true;

  // 1. Direct facility link (O(1) Set membership)
  const affectedIdSet = getAffectedFacilityIdSet(alert.affectedFacilityIds);
  if (affectedIdSet) {
    for (let i = 0; i < activeFacilities.length; i++) {
      if (affectedIdSet.has(activeFacilities[i].id)) {
        return true;
      }
    }
  }

  // 2. Geometry check
  const geom = alert.geometry;
  if (!geom) return false;

  // Determine effective buffer: provider configured buffer takes precedence if defined
  let effectiveRadius = typeof radiusMiles === "number" ? radiusMiles : state.facilityRadiusMiles || 1.0;
  const src = (alert.sourceFeed || alert.source || "").toLowerCase().trim();
  const cfg = state.systemConfig;

  if (cfg) {
    if (src.includes("nws") && cfg.nws?.bufferMiles !== undefined) effectiveRadius = Number(cfg.nws.bufferMiles);
    else if (src.includes("spc") && cfg.spc?.bufferMiles !== undefined) effectiveRadius = Number(cfg.spc.bufferMiles);
    else if (src.includes("wpc") && cfg.wpc?.bufferMiles !== undefined) effectiveRadius = Number(cfg.wpc.bufferMiles);
    else if (src.includes("tsunami") && cfg.tsunami?.bufferMiles !== undefined)
      effectiveRadius = Number(cfg.tsunami.bufferMiles);
    else if (src.includes("nhc") && cfg.nhc?.bufferMiles !== undefined) effectiveRadius = Number(cfg.nhc.bufferMiles);
    else if (src.includes("ipaws") && cfg.ipaws?.bufferMiles !== undefined)
      effectiveRadius = Number(cfg.ipaws.bufferMiles);
  }
  radiusMiles = Math.max(0, effectiveRadius);

  const bbox = getGeometryBBox(geom);
  if (!bbox) return false;

  const isPoint = geom.type === "Point" && Array.isArray(geom.coordinates);
  const feltRad = isPoint && alert.magnitude ? (alert.magnitude >= 3 ? 15 : 5) : 0;
  const searchRadius = radiusMiles + feltRad;

  let latBufferDeg = (searchRadius / 69.0) * 1.01;
  const maxAbsLat = Math.max(Math.abs(bbox.minLat), Math.abs(bbox.maxLat));
  const cosLat = Math.cos((Math.min(89.9, maxAbsLat + latBufferDeg) * Math.PI) / 180);
  let lonBufferDeg = latBufferDeg / Math.max(cosLat, 0.01);

  // Preserve exact parity with pointInGeoJsonGeometry fallback for Point when Leaflet is present without mapInstance
  if (isPoint && typeof L !== "undefined" && !state.mapInstance) {
    if (latBufferDeg < 0.283) latBufferDeg = 0.283;
    if (lonBufferDeg < 0.283) lonBufferDeg = 0.283;
  }

  const minLatBuf = bbox.minLat - latBufferDeg;
  const maxLatBuf = bbox.maxLat + latBufferDeg;
  const minLonBuf = bbox.minLon - lonBufferDeg;
  const maxLonBuf = bbox.maxLon + lonBufferDeg;
  const skipLonReject = bbox.maxLon - bbox.minLon > 180 || maxAbsLat >= 85 || minLonBuf < -180 || maxLonBuf > 180;

  const hasLeaflet = typeof L !== "undefined";
  const polygons =
    geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : null;

  for (let fIdx = 0; fIdx < activeFacilities.length; fIdx++) {
    const fac = activeFacilities[fIdx];
    const fLat = typeof fac.lat === "number" ? fac.lat : Number(fac.lat ?? fac.latitude);
    const fLon = typeof fac.lon === "number" ? fac.lon : Number(fac.lon ?? fac.longitude);
    if (Number.isNaN(fLat) || Number.isNaN(fLon)) continue;

    // O(1) buffered bounding-box fast-reject
    if (fLat < minLatBuf || fLat > maxLatBuf) continue;
    if (!skipLonReject && (fLon < minLonBuf || fLon > maxLonBuf)) continue;

    if (hasLeaflet && pointInGeoJsonGeometry(L.latLng(fLat, fLon), geom)) {
      return true;
    }

    if (isPoint) {
      const ptLon = geom.coordinates[0];
      const ptLat = geom.coordinates[1];
      const dist = haversineDistance(fLat, fLon, ptLat, ptLon);
      if (dist <= searchRadius) {
        return true;
      }
    }

    if (polygons) {
      for (const poly of polygons) {
        for (const ring of poly) {
          if (!Array.isArray(ring)) continue;
          for (let i = 0; i < ring.length; i++) {
            const ptLon = ring[i][0];
            const ptLat = ring[i][1];
            if (haversineDistance(fLat, fLon, ptLat, ptLon) <= radiusMiles) {
              return true;
            }
            if (i > 0) {
              const prevLon = ring[i - 1][0];
              const prevLat = ring[i - 1][1];
              const minSegLat = Math.min(prevLat, ptLat) - radiusMiles / 69.0;
              const maxSegLat = Math.max(prevLat, ptLat) + radiusMiles / 69.0;
              const minSegLon = Math.min(prevLon, ptLon) - radiusMiles / 53.0;
              const maxSegLon = Math.max(prevLon, ptLon) + radiusMiles / 53.0;
              if (fLat >= minSegLat && fLat <= maxSegLat && fLon >= minSegLon && fLon <= maxSegLon) {
                const l2 = (ptLon - prevLon) ** 2 + (ptLat - prevLat) ** 2;
                if (l2 > 0) {
                  let t = ((fLon - prevLon) * (ptLon - prevLon) + (fLat - prevLat) * (ptLat - prevLat)) / l2;
                  t = Math.max(0, Math.min(1, t));
                  const projLon = prevLon + t * (ptLon - prevLon);
                  const projLat = prevLat + t * (ptLat - prevLat);
                  if (haversineDistance(fLat, fLon, projLat, projLon) <= radiusMiles) {
                    return true;
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  return false;
}

function isPointGeometryHit(normalizedLatLng, geometry, radiusPx = 18) {
  if (geometry?.type !== "Point" || !Array.isArray(geometry.coordinates) || !state.mapInstance) {
    return false;
  }
  const ptLon = Number(geometry.coordinates[0]);
  const ptLat = Number(geometry.coordinates[1]);
  if (Number.isNaN(ptLat) || Number.isNaN(ptLon)) return false;
  const p1 = state.mapInstance.latLngToLayerPoint(normalizedLatLng);
  const p2 = state.mapInstance.latLngToLayerPoint([ptLat, ptLon]);
  return Math.hypot(p1.x - p2.x, p1.y - p2.y) <= radiusPx;
}

export function findIntersectingMapItems(latlng, clickEvent = null) {
  if (typeof L === "undefined") {
    return { alerts: [], pastTornadoes: [], disturbances: [], storms: [], facilities: [], flights: [] };
  }
  const normLng = ((((latlng.lng + 180) % 360) + 360) % 360) - 180;
  const normalizedLatLng = L.latLng(latlng.lat, normLng);

  const matches = {
    alerts: [],
    pastTornadoes: [],
    disturbances: [],
    storms: [],
    facilities: [],
    flights: []
  };

  // 1. Registered Facilities (24px hit radius)
  for (const f of state.currentFacilities || []) {
    if (f.isSilenced) continue;
    const fLat = Number(f.lat ?? f.latitude);
    const fLon = Number(f.lon ?? f.longitude);
    if (!Number.isNaN(fLat) && !Number.isNaN(fLon) && state.mapInstance) {
      const p1 = state.mapInstance.latLngToLayerPoint(normalizedLatLng);
      const p2 = state.mapInstance.latLngToLayerPoint([fLat, fLon]);
      if (Math.hypot(p1.x - p2.x, p1.y - p2.y) <= 24) {
        matches.facilities.push(f);
      }
    }
  }

  // 2. Active hazard alerts
  const alertIdsAdded = new Set();
  for (const alert of state.currentAlerts || []) {
    if (isAlertDisabledOnMap(alert)) continue;
    let isHit = false;

    if (
      alert.geometry &&
      (pointInGeoJsonGeometry(normalizedLatLng, alert.geometry) || isPointGeometryHit(normalizedLatLng, alert.geometry))
    ) {
      isHit = true;
    }

    if (!isHit && matches.facilities.length > 0) {
      for (const f of matches.facilities) {
        const facIdStr = String(f.id);
        if (
          alert.affectedFacilityIds &&
          (alert.affectedFacilityIds.includes(f.id) || alert.affectedFacilityIds.includes(facIdStr))
        ) {
          isHit = true;
          break;
        }
        if (f.county && alert.county && f.county.toLowerCase() === alert.county.toLowerCase()) {
          isHit = true;
          break;
        }
        if (alert.ugcCodes && Array.isArray(alert.ugcCodes)) {
          if (
            (f.zoneUgc && alert.ugcCodes.includes(f.zoneUgc)) ||
            (f.countyFips && alert.ugcCodes.includes(f.countyFips)) ||
            (f.fireZone && alert.ugcCodes.includes(f.fireZone))
          ) {
            isHit = true;
            break;
          }
        }
      }
    }

    if (!isHit && alert.coordinates && Array.isArray(alert.coordinates) && alert.coordinates.length >= 2) {
      const aLat = Number(alert.coordinates[1]);
      const aLon = Number(alert.coordinates[0]);
      if (!Number.isNaN(aLat) && !Number.isNaN(aLon)) {
        const radMiles = alert.radiusMiles || state.facilityRadiusMiles || 5.0;
        if (haversineDistance(normalizedLatLng.lat, normalizedLatLng.lng, aLat, aLon) <= radMiles) {
          isHit = true;
        }
      }
    }

    if (isHit && !alertIdsAdded.has(String(alert.id))) {
      alertIdsAdded.add(String(alert.id));
      matches.alerts.push(alert);
    }
  }

  // 2b. Viewport All-Alerts (when active on map and point intersects)
  if (
    (state.showViewportAllAlerts || state.viewportAlertsUserEnabled) &&
    Array.isArray(state.viewportAlertsCache?.features)
  ) {
    const nowMs = Date.now();
    for (const feat of state.viewportAlertsCache.features) {
      if (!feat.geometry) continue;
      const props = feat.properties || {};
      const featId = String(props.id || feat.id);
      if (alertIdsAdded.has(featId)) continue;

      const endTs = props.ends || props.expires;
      if (endTs && new Date(endTs).getTime() <= nowMs) continue;

      const nwsHeadline = Array.isArray(props.parameters?.NWSheadline)
        ? props.parameters.NWSheadline[0]
        : props.parameters?.NWSheadline || "";

      const adaptedAlert = {
        id: featId,
        source: "nws",
        event: props.event || "Weather Alert",
        severity: props.severity || "Moderate",
        certainty: props.certainty || "Observed",
        urgency: props.urgency || "Expected",
        areaDesc: props.areaDesc || "",
        headline: props.headline || nwsHeadline || "",
        description: props.description || "",
        instruction: props.instruction || "",
        expires: props.ends || props.expires || "",
        effective: props.effective || props.onset || props.sent || "",
        affectedFacilityIds: [],
        ugcCodes: props.geocode?.UGC || [],
        isViewportOnly: true
      };

      if (isAlertDisabledOnMap(adaptedAlert)) continue;

      if (
        pointInGeoJsonGeometry(normalizedLatLng, feat.geometry) ||
        isPointGeometryHit(normalizedLatLng, feat.geometry)
      ) {
        alertIdsAdded.add(featId);
        matches.alerts.push(adaptedAlert);
      }
    }
  }

  // 3. Past Tornado Warnings (if layer is enabled and active)
  if (isLayerActive("pastTornadoes") && state.pastTornadoesData?.features) {
    const cutoffTime = Date.now() - (state.pastTornadoesHours || 24) * 60 * 60 * 1000;
    const seenTorIds = new Set();
    for (const feat of state.pastTornadoesData.features) {
      if (!feat.geometry) continue;
      const props = feat.properties || {};
      const featId = props.id || feat.id;
      if (seenTorIds.has(featId)) continue;

      const isVerified = Boolean(props.isVerified);
      if (isVerified && !state.pastTornadoesShowVerified) continue;
      if (!isVerified && !state.pastTornadoesShowRadar) continue;

      const eff = props.effective ? new Date(props.effective).getTime() : 0;
      if (eff > 0 && eff < cutoffTime) continue;

      if (pointInGeoJsonGeometry(normalizedLatLng, feat.geometry)) {
        seenTorIds.add(featId);
        matches.pastTornadoes.push(feat);
      }
    }
  }

  // 4. Tropical disturbances & active cyclones
  for (const storm of state.currentTropicalStorms || []) {
    if (isTropicalDisabledOnMap(storm)) continue;
    if (storm.isDisturbance) {
      if (storm.geometry && pointInGeoJsonGeometry(normalizedLatLng, storm.geometry)) {
        matches.disturbances.push(storm);
      } else {
        const sLat = Number(storm.position?.lat ?? storm.lat);
        const sLon = Number(storm.position?.lon ?? storm.lon);
        if (!Number.isNaN(sLat) && !Number.isNaN(sLon) && state.mapInstance) {
          const p1 = state.mapInstance.latLngToLayerPoint(normalizedLatLng);
          const p2 = state.mapInstance.latLngToLayerPoint([sLat, sLon]);
          if (Math.hypot(p1.x - p2.x, p1.y - p2.y) <= 28) {
            matches.disturbances.push(storm);
          }
        }
      }
    } else {
      let isHit = false;
      if (storm.coneGeometry && pointInGeoJsonGeometry(normalizedLatLng, storm.coneGeometry)) {
        matches.storms.push(storm);
        isHit = true;
      }
      if (!isHit && Array.isArray(storm.windRadii)) {
        for (const wr of storm.windRadii) {
          if (wr.geometry && pointInGeoJsonGeometry(normalizedLatLng, wr.geometry)) {
            matches.storms.push(storm);
            isHit = true;
            break;
          }
        }
      }
      if (!isHit) {
        const sLat = Number(storm.position?.lat ?? storm.lat);
        const sLon = Number(storm.position?.lon ?? storm.lon);
        if (!Number.isNaN(sLat) && !Number.isNaN(sLon) && state.mapInstance) {
          const p1 = state.mapInstance.latLngToLayerPoint(normalizedLatLng);
          const p2 = state.mapInstance.latLngToLayerPoint([sLat, sLon]);
          if (Math.hypot(p1.x - p2.x, p1.y - p2.y) <= 28) {
            matches.storms.push(storm);
          }
        }
      }
    }
  }

  // 5. Live Aircraft within 18px canvas hit radius (only when flights module is loaded)
  const flightsMod = getLoadedFlightsModule();
  matches.flights =
    flightsMod && typeof flightsMod.findIntersectingFlights === "function"
      ? flightsMod.findIntersectingFlights(normalizedLatLng, clickEvent?.containerPoint || null)
      : [];

  return matches;
}

function buildUnifiedFlightCardsHtml(flightHits) {
  let html = "";
  for (const hit of flightHits) {
    const ac = hit?.ac || hit;
    if (!ac) continue;
    const altText = ac.onGround ? "On Ground" : ac.altitude != null ? `${ac.altitude.toLocaleString()} ft` : "Unknown";
    const vRateHtml =
      ac.verticalRate != null
        ? ac.verticalRate > 100
          ? ` ${uiIcon("arrowUpRight", 11)} +${escapeHtml(String(ac.verticalRate))}`
          : ac.verticalRate < -100
            ? ` ${uiIcon("arrowDownRight", 11)} ${escapeHtml(String(ac.verticalRate))}`
            : ` ${uiIcon("arrowLeftRight", 11)}`
        : "";
    const spdText = ac.speedKts != null ? `${ac.speedKts} kts` : "Unknown";
    const trackText = ac.track != null ? `${Math.round(ac.track)}°` : "N/A";
    const callsign = ac.callsign || ac.hex || "Unknown";
    const operatorText = ac.operator || ac.airline || "Private / Unlisted";
    const modelText = [ac.type || "Unknown", ac.typeDesc ? `(${ac.typeDesc})` : ""].filter(Boolean).join(" ");
    const squawkText = ac.squawk || "1200";

    html += `
      <div class="multi-alert-card flight-overlap-card">
        <div class="card-top">
          <span class="badge flight-badge">${uiIcon("plane", 12)} FLIGHT</span>
          <strong class="item-name">${escapeHtml(callsign)}</strong>
          ${ac.military ? '<span class="badge severe">MIL</span>' : ""}
          ${ac.emergency ? '<span class="badge extreme">EMERG</span>' : ""}
        </div>
        <div class="card-headline">${escapeHtml(operatorText)} &bull; ${escapeHtml(modelText)}</div>
        <div class="unified-flight-metrics">
          <span><strong>Alt:</strong> ${escapeHtml(altText)}${vRateHtml}</span>
          <span><strong>Spd:</strong> ${escapeHtml(spdText)}</span>
          <span><strong>Hdg:</strong> ${escapeHtml(trackText)}</span>
          <span><strong>Sqwk:</strong> ${escapeHtml(squawkText)}</span>
        </div>
        <div class="card-actions unified-flight-actions">
          <button type="button" class="btn-detail-sm btn-follow-flight" data-action="follow-flight" data-flight-hex="${escapeHtml(ac.hex)}">${uiIcon("target", 12)} Follow Aircraft</button>
          <button type="button" class="btn-detail-sm" data-action="add-flight-filter-chip" data-filter-field="callsign" data-filter-value="${escapeHtml(callsign)}">${uiIcon("plus", 12)} Filter</button>
          <a class="btn-detail-sm" href="https://globe.adsbexchange.com/?icao=${encodeURIComponent(ac.hex || "")}" target="_blank" rel="noopener noreferrer">ADS-B &#8599;</a>
        </div>
      </div>
    `;
  }
  return html;
}

export function buildMultiAlertPopupHtml(matches, latlng) {
  const matchedFacilities = Array.isArray(matches.facilities) ? matches.facilities : [];
  const matchedAlerts = Array.isArray(matches.alerts) ? matches.alerts : [];
  const matchedPastTornadoes = Array.isArray(matches.pastTornadoes) ? matches.pastTornadoes : [];
  const matchedDisturbances = Array.isArray(matches.disturbances) ? matches.disturbances : [];
  const matchedStorms = Array.isArray(matches.storms) ? matches.storms : [];
  const matchedFlights = Array.isArray(matches.flights) ? matches.flights : [];

  const facilityCount = matchedFacilities.length;
  const latStr = `${Math.abs(latlng.lat).toFixed(3)}°${latlng.lat >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(latlng.lng).toFixed(3)}°${latlng.lng >= 0 ? "E" : "W"}`;

  // 1. Build Facilities HTML and track active alerts already displayed inside matched facility cards
  let facsHtml = "";
  const shownFacilityAlertIds = new Set();
  if (facilityCount > 0) {
    for (const f of matchedFacilities) {
      const facAlerts = (state.currentAlerts || []).filter(
        (a) =>
          !isAlertDisabledOnMap(a) &&
          a.affectedFacilityIds &&
          (a.affectedFacilityIds.includes(f.id) || a.affectedFacilityIds.includes(String(f.id)))
      );
      for (const a of facAlerts) {
        if (a.id != null) shownFacilityAlertIds.add(String(a.id));
      }
      const hasThreats = facAlerts.length > 0;

      let extremeCount = 0;
      let severeCount = 0;
      let moderateCount = 0;

      for (const a of facAlerts) {
        const s = (a.severity || "").toLowerCase();
        if (s === "extreme") extremeCount++;
        else if (s === "severe") severeCount++;
        else moderateCount++;
      }

      let badgeStripHtml = "";
      const feedSummary = getDegradedFeedSummary(state.currentFeedStatus);
      if (hasThreats) {
        badgeStripHtml =
          `<div class="facility-badge-strip">` +
          (extremeCount > 0
            ? `<span class="facility-pill-badge extreme" title="${extremeCount} Extreme Threat${extremeCount > 1 ? "s" : ""}">${extremeCount}</span>`
            : "") +
          (severeCount > 0
            ? `<span class="facility-pill-badge severe" title="${severeCount} Severe Threat${severeCount > 1 ? "s" : ""}">${severeCount}</span>`
            : "") +
          (moderateCount > 0
            ? `<span class="facility-pill-badge moderate" title="${moderateCount} Moderate / Advisory Alert${moderateCount > 1 ? "s" : ""}">${moderateCount}</span>`
            : "") +
          `</div>`;
      } else if (feedSummary.isDegraded) {
        badgeStripHtml = `<div class="facility-badge-strip"><span class="facility-pill-badge degraded" title="Unverified — ${escapeHtml(feedSummary.namesText)} feed(s) degraded">${uiIcon("alert", 12)}</span></div>`;
      } else {
        badgeStripHtml = `<div class="facility-badge-strip"><span class="facility-pill-badge nominal" title="Nominal — No Active Threats">✓</span></div>`;
      }

      let alertsListHtml = "";
      if (!hasThreats && feedSummary.isDegraded) {
        alertsListHtml = `<div style="margin: 4px 0 6px; padding: 5px 8px; border-radius: 5px; background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.45); color: var(--accent-amber-light); font-size: var(--font-size-xs);">${uiIcon("alert", 13)} Status unverified — ${escapeHtml(feedSummary.namesText)} feed(s) degraded</div>`;
      } else if (hasThreats) {
        alertsListHtml = `
          <div class="facility-alerts-compact-list">
            ${facAlerts
              .map((a) => {
                const sevClass = (a.severity || "moderate").toLowerCase();
                const tw = formatAbbreviatedTimeWindow(a);
                return `
                <div class="multi-alert-card ${sevClass}" style="margin: 0;"
                     data-mouseenter-action="highlightHazardGeometry" data-mouseleave-action="unhighlightHazardGeometry" data-touchstart-action="highlightHazardGeometry" data-hover-arg="${escapeHtml(a.id)}">
                  <div class="card-top">
                    <span class="badge ${sevClass}">${escapeHtml((a.severity || "Warning").toUpperCase())}</span>
                    <strong class="item-name">${escapeHtml(a.event)}</strong>
                  </div>
                  ${a.headline ? `<div class="card-headline">${escapeHtml(a.headline)}</div>` : ""}
                  ${formatPopupStatusBadges(a)}
                  ${tw ? `<div class="card-meta"><span>${uiIcon("clock", 12)} ${escapeHtml(tw)}</span></div>` : ""}
                  ${a.telemetry?.maxHailSize ? `<div class="card-meta"><span style="color: var(--accent-cyan-dark); font-weight: 600;">${uiIcon("snowflake", 12)} Hail: ${escapeHtml(a.telemetry.maxHailSize)}${a.telemetry.hailLabel ? ` (${escapeHtml(a.telemetry.hailLabel)})` : ""}</span></div>` : ""}
                  ${a.telemetry?.maxWindGust ? `<div class="card-meta"><span style="color: var(--accent-amber); font-weight: 600;">${uiIcon("wind", 12)} Wind: ${escapeHtml(a.telemetry.maxWindGust)}</span></div>` : ""}
                  <div class="card-actions">
                    <button type="button" class="btn-detail-sm" data-click-action="showAlertDetailModal" data-action-arg="${escapeHtml(a.id)}" data-alert-id="${escapeHtml(a.id)}">Telemetry & Safety &raquo;</button>
                  </div>
                </div>
              `;
              })
              .join("")}
          </div>
        `;
      }

      const formattedAddr =
        formatFacilityFullAddress(f) ||
        (f.address
          ? f.city
            ? `${f.address}, ${f.city}, ${f.state || "SC"}`
            : f.address
          : f.city
            ? `${f.city}, ${f.state || "SC"}`
            : "Coordinates on Map");
      const assignedGroup = resolveFacilityGroup(f);
      const groupDisplayHtml = assignedGroup
        ? `<strong style="color: var(--accent-blue-light);">${uiIcon("folder", 12)} ${escapeHtml(assignedGroup.name)}</strong>`
        : `<strong>${escapeHtml(f.groupId || f.group || "Default Group")}</strong>`;

      facsHtml += `
        <div class="facility-simple-popup">
          <div class="facility-simple-header">
            <div class="facility-simple-name">${escapeHtml(f.name)}</div>
            ${badgeStripHtml}
          </div>
          <div class="facility-simple-addr">${escapeHtml(formattedAddr)}</div>
          <div class="facility-simple-group">Group: ${groupDisplayHtml}</div>
          ${alertsListHtml}
          <div class="facility-drawer-toggle">
            <button type="button" class="facility-drawer-btn" data-click-action="toggleFacilityDrawer" data-action-arg="${escapeHtml(f.id)}">
              <span id="drawer-arrow-${escapeHtml(f.id)}">${uiIcon("chevronRight", 12)}</span> View Remaining Facility Details
            </button>
            <div id="drawer-content-${escapeHtml(f.id)}" class="facility-drawer-content" style="display: none;">
              <div><strong>Facility ID:</strong> ${escapeHtml(f.id)}</div>
              ${f.county ? `<div><strong>County:</strong> ${escapeHtml(f.county)}</div>` : ""}
              ${f.wfo ? `<div><strong>NWS Office (WFO):</strong> ${escapeHtml(f.wfo)}</div>` : ""}
              ${f.zoneUgc ? `<div><strong>Forecast Zone:</strong> ${escapeHtml(f.zoneUgc)}</div>` : ""}
              ${f.countyFips ? `<div><strong>County FIPS:</strong> ${escapeHtml(f.countyFips)}</div>` : ""}
              ${f.fireZone ? `<div><strong>Fire Zone:</strong> ${escapeHtml(f.fireZone)}</div>` : ""}
              ${f.radarStation ? `<div><strong>NEXRAD Radar:</strong> ${escapeHtml(f.radarStation)}</div>` : ""}
              <div><strong>Coordinates:</strong> ${f.lat}, ${f.lon}</div>
            </div>
          </div>
        </div>
      `;
    }
  }

  // 2. Deduplicate active alerts already rendered inside a matched facility card & filter muted alerts
  const deduplicatedAlerts = matchedAlerts.filter(
    (a) => !isAlertDisabledOnMap(a) && !shownFacilityAlertIds.has(String(a.id))
  );
  const hazardCount =
    deduplicatedAlerts.length + matchedPastTornadoes.length + matchedDisturbances.length + matchedStorms.length;
  const flightsCount = matchedFlights.length;

  let threatsListHtml = "";
  for (const a of deduplicatedAlerts) {
    const sevClass = (a.severity || "moderate").toLowerCase();
    const facCount = a.affectedFacilityIds?.length || 0;
    const exp = a.expires ? formatTimeWithZone(a.expires) : null;
    threatsListHtml += `
      <div class="multi-alert-card ${sevClass}"
           data-mouseenter-action="highlightHazardGeometry" data-mouseleave-action="unhighlightHazardGeometry" data-touchstart-action="highlightHazardGeometry" data-hover-arg="${escapeHtml(a.id)}">
        <div class="card-top">
          <span class="badge ${sevClass}">${escapeHtml((a.severity || "Warning").toUpperCase())}</span>
          <strong class="item-name">${escapeHtml(a.event)}</strong>
        </div>
        ${a.headline ? `<div class="card-headline">${escapeHtml(a.headline)}</div>` : ""}
        ${formatPopupStatusBadges(a)}
        <div class="card-meta">
          <span>${uiIcon("mapPin", 12)} ${a.isBasinWide ? "All Facilities (Basin-Wide)" : `${facCount} Facilities Impacted`}</span>
          ${exp ? `<span>${uiIcon("clock", 12)} Exp: ${escapeHtml(exp)}</span>` : ""}
        </div>
        ${a.telemetry?.maxHailSize ? `<div class="card-meta"><span style="color: var(--accent-cyan-dark); font-weight: 600;">${uiIcon("snowflake", 12)} Hail: ${escapeHtml(a.telemetry.maxHailSize)}${a.telemetry.hailLabel ? ` (${escapeHtml(a.telemetry.hailLabel)})` : ""}</span></div>` : ""}
        ${a.telemetry?.maxWindGust ? `<div class="card-meta"><span style="color: var(--accent-amber); font-weight: 600;">${uiIcon("wind", 12)} Wind: ${escapeHtml(a.telemetry.maxWindGust)}</span></div>` : ""}
        <div class="card-actions">
          <button type="button" class="btn-detail-sm" data-click-action="showAlertDetailModal" data-action-arg="${escapeHtml(a.id)}" data-alert-id="${escapeHtml(a.id)}">Telemetry & Safety &raquo;</button>
        </div>
      </div>
    `;
  }

  // Render matching Past Tornado Warnings in the popup
  if (matchedPastTornadoes.length > 0) {
    for (const t of matchedPastTornadoes) {
      const props = t.properties || {};
      const isVerified = Boolean(props.isVerified);
      const color = isVerified ? getCssToken("--accent-orange") : getCssToken("--accent-yellow-light");
      const title = props.event || (isVerified ? "Tornado Warning - Verified" : "Tornado Warning - Radar");
      const statusLabel = isVerified ? "Confirmed / Spotted on Ground" : "Radar Indicated Rotation";
      const timeStr = props.effective
        ? new Date(props.effective).toLocaleString([], {
            month: "numeric",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit"
          })
        : "";
      const expStr = props.expires
        ? new Date(props.expires).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
        : "";
      const featId = props.id || t.id;

      threatsListHtml += `
        <div class="multi-alert-card ${isVerified ? "severe" : "moderate"}"
             data-mouseenter-action="highlightHazardGeometry" data-mouseleave-action="unhighlightHazardGeometry" data-touchstart-action="highlightHazardGeometry" data-hover-arg="${escapeHtml(featId)}">
          <div class="card-top">
            <span class="badge ${isVerified ? "severe" : "moderate"}" style="background: ${color}; color: var(--bg-primary); font-weight: 700;">${isVerified ? "VERIFIED" : "RADAR"}</span>
            <strong class="item-name">${uiIcon("tornado", 13)} ${escapeHtml(title)}</strong>
          </div>
          <div class="card-headline">${escapeHtml(props.headline || statusLabel)}</div>
          <div class="card-meta">
            <span style="color: ${color}; font-weight: 600;">Status: ${escapeHtml(statusLabel)}</span>
            ${props.areaDesc ? `<span>${uiIcon("mapPin", 12)} Area: ${escapeHtml(props.areaDesc)}</span>` : ""}
            <span>${uiIcon("clock", 12)} Issued: ${escapeHtml(timeStr)}${expStr ? ` | Expired: ${escapeHtml(expStr)}` : ""}</span>
          </div>
          ${
            props.description
              ? `
            <div style="margin-top: 4px; font-size: var(--font-size-xs); color: var(--text-muted); max-height: 90px; overflow-y: auto; white-space: pre-wrap; background: rgba(0,0,0,0.25); padding: 5px 7px; border-radius: 4px;">
              ${escapeHtml(props.description)}
            </div>
          `
              : ""
          }
        </div>
      `;
    }
  }

  for (let dIdx = 0; dIdx < matchedDisturbances.length; dIdx++) {
    const d = matchedDisturbances[dIdx];
    const { badgeClass, badgeText } = parseTropicalDisturbanceProbabilities(d);
    const { fullText, shortText, isLong } = truncateTropicalSummary(d.summary, "NOAA NHC Formation Zone");
    const domKey = sanitizeTropicalDomKey(d.id || `dist_${dIdx}`);

    threatsListHtml += `
      <div class="multi-alert-card tropical"
           data-mouseenter-action="highlightHazardGeometry" data-mouseleave-action="unhighlightHazardGeometry" data-touchstart-action="highlightHazardGeometry" data-hover-arg="${escapeHtml(d.id || d.name)}">
        <div class="card-top">
          <span class="badge ${badgeClass}">${badgeText}</span>
          <strong class="item-name">${uiIcon("hurricane", 13)} ${escapeHtml(d.name)}</strong>
        </div>
        <div class="card-headline">
          <span id="trop-short-${domKey}">${escapeHtml(shortText)}</span>
          ${isLong ? `<div id="trop-full-${domKey}" style="display: none; max-height: 200px; overflow-y: auto; padding: 6px 8px; background: rgba(0,0,0,0.3); border-radius: 4px; white-space: pre-wrap; font-size: var(--font-size-xs); line-height: 1.45; margin-top: 5px; color: var(--text-light); border: 1px solid rgba(255,255,255,0.08);">${escapeHtml(fullText)}</div>` : ""}
        </div>
        <div class="card-meta">
          <span>Basin: <strong>${escapeHtml(d.basin)}</strong></span>
          <span>48h: <strong>${escapeHtml(d.prob48h || "—")}</strong> &bull; 7d: <strong>${escapeHtml(d.prob7d || "—")}</strong></span>
        </div>
        ${
          isLong
            ? `
        <div class="card-actions">
          <button type="button" id="trop-btn-${domKey}" class="btn-detail-sm" data-click-action="toggleTropicalDesc" data-action-arg="${escapeHtml(domKey)}" data-stop-propagation="true">${uiIcon("fileText", 12)} Read Full Outlook ▾</button>
        </div>`
            : ""
        }
      </div>
    `;
  }

  for (const s of matchedStorms) {
    const winds = s.intensityMph || 45;
    const isHu = winds >= 74;
    const safeAdvisoryUrl = sanitizeHttpUrl(s.advisoryUrl);
    threatsListHtml += `
      <div class="multi-alert-card tropical"
           data-mouseenter-action="highlightHazardGeometry" data-mouseleave-action="unhighlightHazardGeometry" data-touchstart-action="highlightHazardGeometry" data-hover-arg="${escapeHtml(s.id || s.name)}">
        <div class="card-top">
          <span class="badge extreme">${isHu ? `${uiIcon("hurricane", 12)} HURRICANE` : `${uiIcon("tornado", 12)} TROPICAL STORM`}</span>
          <strong class="item-name">${escapeHtml(s.name)}</strong>
        </div>
        <div class="card-headline">Max Winds: ${winds} mph &bull; Heading ${s.headingDeg ?? 0}° at ${s.speedMph ?? 10} mph</div>
        <div class="card-meta">
          <span>Basin: <strong>${escapeHtml(s.basin)}</strong></span>
          <span>Movement: <strong>${s.headingDeg ?? 0}° @ ${s.speedMph ?? 10} mph</strong></span>
        </div>
        ${safeAdvisoryUrl ? `<div class="card-actions"><a href="${escapeHtml(safeAdvisoryUrl)}" target="_blank" rel="noopener noreferrer" class="btn-detail-sm" title="Opens official NOAA National Hurricane Center advisory in a new tab">View NOAA Advisory &#8599;</a></div>` : ""}
      </div>
    `;
  }

  const flightsHtml = flightsCount > 0 ? buildUnifiedFlightCardsHtml(matchedFlights) : "";

  const categories = [];
  if (facilityCount > 0) {
    categories.push({ id: "facilities", label: "Facilities", count: facilityCount, html: facsHtml });
  }
  if (hazardCount > 0) {
    categories.push({
      id: "hazards",
      label: "Hazards",
      count: hazardCount,
      html: `<div class="multi-alert-items-list unified-tab-list">${threatsListHtml}</div>`
    });
  }
  if (flightsCount > 0) {
    categories.push({
      id: "flights",
      label: "Flights",
      count: flightsCount,
      html: `<div class="multi-alert-items-list unified-tab-list">${flightsHtml}</div>`
    });
  }

  // Multi-category unified tabbed popup
  if (categories.length > 1) {
    const defaultTabId = categories[0].id;
    const tabsHtml = categories
      .map((cat, idx) => {
        const isActive = idx === 0;
        return `
          <button type="button"
                  role="tab"
                  class="unified-popup-tab${isActive ? " active" : ""}"
                  aria-selected="${isActive ? "true" : "false"}"
                  data-action="switch-popup-tab"
                  data-popup-tab="${cat.id}">
            <span>${cat.label}</span>
            <span class="unified-tab-count">${cat.count}</span>
          </button>
        `;
      })
      .join("");

    const panelsHtml = categories
      .map((cat, idx) => {
        const isActive = idx === 0;
        return `
          <div class="unified-popup-panel${isActive ? " active" : ""}"
               role="tabpanel"
               data-popup-panel="${cat.id}"
               ${isActive ? "" : 'style="display: none;"'}>
            ${cat.html}
          </div>
        `;
      })
      .join("");

    const summaryParts = [];
    if (deduplicatedAlerts.length > 0) {
      summaryParts.push(
        deduplicatedAlerts.length === 1
          ? `1 ${deduplicatedAlerts[0].event || "Hazard Alert"}`
          : `${deduplicatedAlerts.length} Hazard Alerts`
      );
    }
    if (matchedPastTornadoes.length > 0) {
      summaryParts.push(`${matchedPastTornadoes.length} Past Tornado${matchedPastTornadoes.length > 1 ? "es" : ""}`);
    }
    if (matchedDisturbances.length > 0) {
      summaryParts.push(
        `${matchedDisturbances.length} Tropical Disturbance${matchedDisturbances.length > 1 ? "s" : ""}`
      );
    }
    if (matchedStorms.length > 0) {
      summaryParts.push(`${matchedStorms.length} Tropical Storm${matchedStorms.length > 1 ? "s" : ""}`);
    }
    if (flightsCount > 0) {
      const firstAc = matchedFlights[0]?.ac || matchedFlights[0];
      const firstCs = firstAc?.callsign || firstAc?.hex;
      summaryParts.push(flightsCount === 1 && firstCs ? `1 Live Flight (${firstCs})` : `${flightsCount} Live Flights`);
    }
    const footerHtml =
      summaryParts.length > 0
        ? `<div class="unified-popup-footer">Also at this point: ${escapeHtml(summaryParts.join(", "))}</div>`
        : "";

    return `
      <div class="multi-alert-popup unified-intersection-popup" data-active-tab="${defaultTabId}">
        <div class="multi-alert-header unified-popup-header">
          <div class="multi-alert-title">Map Intersection</div>
          <div class="multi-alert-subtitle unified-popup-coords">${latStr}, ${lonStr}</div>
        </div>
        <div class="unified-popup-tabs" role="tablist" aria-label="Map intersection categories">
          ${tabsHtml}
        </div>
        <div class="unified-popup-body">
          ${panelsHtml}
        </div>
        ${footerHtml}
      </div>
    `;
  }

  // Single-category: Facilities only
  if (facilityCount > 0) {
    return `
      <div class="multi-alert-popup">
        <div class="unified-single-scroll">${facsHtml}</div>
      </div>
    `;
  }

  // Single-category: Flights only (direct call fallback)
  if (flightsCount > 0 && hazardCount === 0) {
    return `
      <div class="multi-alert-popup">
        <div class="multi-alert-header">
          <div class="multi-alert-title">${flightsCount > 1 ? `${flightsCount} Live Flights` : "Live Flight"}</div>
          <div class="multi-alert-subtitle unified-popup-coords">${latStr}, ${lonStr}</div>
        </div>
        <div class="multi-alert-items-list">
          ${flightsHtml}
        </div>
      </div>
    `;
  }

  // Single-category: Hazards only
  const headerTitle = hazardCount > 1 ? `${hazardCount} Active Threat Bulletins` : `Active Threat Bulletin`;

  return `
    <div class="multi-alert-popup">
      <div class="multi-alert-header">
        <div class="multi-alert-title">${headerTitle}</div>
        <div class="multi-alert-subtitle">${uiIcon("mapPin", 12)} ${latStr}, ${lonStr}</div>
      </div>
      <div class="multi-alert-items-list">
        ${threatsListHtml}
      </div>
    </div>
  `;
}

export function toggleTropicalDesc(domKey) {
  const shortEl = document.getElementById(`trop-short-${domKey}`);
  const fullEl = document.getElementById(`trop-full-${domKey}`);
  const btnEl = document.getElementById(`trop-btn-${domKey}`);
  if (!shortEl || !fullEl) return;
  const isExpanding = fullEl.style.display === "none";
  shortEl.style.display = isExpanding ? "none" : "inline";
  fullEl.style.display = isExpanding ? "block" : "none";
  if (btnEl) {
    btnEl.innerHTML = isExpanding
      ? `${uiIcon("fileText", 12)} Show Less ▴`
      : `${uiIcon("fileText", 12)} Read Full Outlook ▾`;
  }
}

export function toggleFacilityDrawer(id) {
  const content = document.getElementById(`drawer-content-${id}`);
  const arrow = document.getElementById(`drawer-arrow-${id}`);
  if (!content) return;
  const isHidden = content.style.display === "none";
  content.style.display = isHidden ? "flex" : "none";
  if (arrow) arrow.innerHTML = isHidden ? uiIcon("chevronDown", 12) : uiIcon("chevronRight", 12);
}

export function handleMapPointClick(latlng, directAlert = null, clickEvent = null) {
  if (!state.mapInstance || typeof L === "undefined" || !latlng) return;
  const matches = findIntersectingMapItems(latlng, clickEvent);
  if (directAlert?.id && !isAlertDisabledOnMap(directAlert)) {
    const alreadyIn = matches.alerts.some((a) => String(a.id) === String(directAlert.id));
    if (!alreadyIn) {
      matches.alerts.unshift(directAlert);
    }
  }
  const hazardTotal =
    matches.alerts.length +
    (matches.pastTornadoes ? matches.pastTornadoes.length : 0) +
    matches.disturbances.length +
    matches.storms.length;
  const facilityTotal = matches.facilities.length;
  const flightTotal = matches.flights ? matches.flights.length : 0;
  const total = hazardTotal + facilityTotal + flightTotal;

  const flightsMod = getLoadedFlightsModule();
  if (total === 0) {
    if (flightsMod?.isFollowingFlight?.()) {
      flightsMod.stopFollowingFlight?.(true);
    }
    return;
  }

  // Requirement 5: Flight-only hit opens the live flight popup and starts follow mode directly
  if (flightTotal > 0 && facilityTotal === 0 && hazardTotal === 0) {
    const best = matches.flights[0];
    flightsMod?.startFollowingFlight?.(best.ac, [best.lat, best.lon]);
    return;
  }

  if (flightsMod?.isFollowingFlight?.()) {
    flightsMod.stopFollowingFlight?.(false);
  }

  const html = buildMultiAlertPopupHtml(matches, latlng);
  L.popup(
    getMapPopupOptions({
      maxWidth: 360,
      className: "multi-alert-map-popup",
      autoPan: true
    })
  )
    .setLatLng(latlng)
    .setContent(html)
    .openOn(state.mapInstance);
}

export const renderedFacilityAlertIds = new Set();
const renderedFacilityAlertIdCounts = new Map();
export const hazardPolygonRegistry = new Map();

export function resetHazardPolygonRegistry() {
  for (const entry of hazardPolygonRegistry.values()) {
    if (entry.targetGroup && typeof entry.targetGroup.removeLayer === "function") {
      for (const layer of entry.layers) {
        entry.targetGroup.removeLayer(layer);
      }
    }
    unregisterHazardLayer(entry.alertId);
  }
  hazardPolygonRegistry.clear();
  renderedFacilityAlertIds.clear();
  renderedFacilityAlertIdCounts.clear();
}

function collectFacilityAlertIds(alert) {
  const ids = new Set();
  if (alert.id) ids.add(String(alert.id));
  if (alert.rawId) ids.add(String(alert.rawId));
  if (alert.eventKey) ids.add(String(alert.eventKey));
  if (alert.productId) ids.add(String(alert.productId));
  if (alert.seriesKey) ids.add(String(alert.seriesKey));
  if (Array.isArray(alert.referencedIds)) {
    for (const ref of alert.referencedIds) {
      if (ref) ids.add(String(ref));
    }
  }
  return Array.from(ids);
}

function retainFacilityAlertIds(ids) {
  for (const id of ids) {
    const next = (renderedFacilityAlertIdCounts.get(id) || 0) + 1;
    renderedFacilityAlertIdCounts.set(id, next);
    renderedFacilityAlertIds.add(id);
  }
}

function releaseFacilityAlertIds(ids) {
  for (const id of ids) {
    const prev = renderedFacilityAlertIdCounts.get(id) || 0;
    if (prev <= 1) {
      renderedFacilityAlertIdCounts.delete(id);
      renderedFacilityAlertIds.delete(id);
    } else {
      renderedFacilityAlertIdCounts.set(id, prev - 1);
    }
  }
}

function removeHazardEntry(key, entry) {
  if (entry.targetGroup && typeof entry.targetGroup.removeLayer === "function") {
    for (const layer of entry.layers) {
      entry.targetGroup.removeLayer(layer);
    }
  }
  unregisterHazardLayer(entry.alertId);
  releaseFacilityAlertIds(entry.facilityAlertIds);
  hazardPolygonRegistry.delete(key);
}

function computeHazardSignature(alert, groupKey, color, src) {
  const geomStr = JSON.stringify(alert.geometry);
  if (src === "usgs") {
    return JSON.stringify([
      groupKey,
      color,
      Number(alert.magnitude ?? 0),
      alert.place || alert.event || "Earthquake",
      alert.depthKm || "",
      alert.time || "",
      geomStr
    ]);
  }
  return JSON.stringify([groupKey, color, geomStr]);
}

export function renderHazardPolygons(alerts) {
  if (typeof L === "undefined") return;
  const lg = state.layerGroups;

  const now = Date.now();
  const desired = new Map();
  const activeFacilities =
    state.currentFacilities && state.currentFacilities.length > 0
      ? getActiveFacilitiesForOverlap(state.currentFacilities)
      : undefined;

  for (const alert of alerts || []) {
    if (!alert?.geometry) continue;
    if (alert.expires && new Date(alert.expires).getTime() <= now) continue;
    if (isAlertDisabledOnMap(alert)) continue;

    const src = (alert.source || "").toLowerCase();

    if (src === "usgs") {
      const mag = Number(alert.magnitude ?? 0);
      if (mag < state.mapEarthquakeMinMag) continue;
    } else {
      if (!alertOverlapsFacilityRadius(alert, state.facilityRadiusMiles, activeFacilities)) continue;
    }

    const color =
      alert.severity === "Extreme"
        ? getCssToken("--accent-red")
        : alert.severity === "Severe"
          ? getCssToken("--accent-orange")
          : getCssToken("--accent-yellow");

    let groupKey = "severe";
    let targetGroup = lg.severe;
    if (src === "usgs") {
      groupKey = "earthquake";
      targetGroup = lg.earthquake;
    } else if (src === "nifc") {
      groupKey = "wildfire";
      targetGroup = lg.wildfire;
    } else if (src === "wpc") {
      groupKey = "wpc";
      targetGroup = lg.wpc;
    }

    if (!targetGroup) continue;

    const alertKey = String(alert.id || alert.rawId || alert.eventKey || `${groupKey}:${desired.size}`);
    const signature = computeHazardSignature(alert, groupKey, color, src);
    const facilityAlertIds = collectFacilityAlertIds(alert);

    desired.set(alertKey, {
      alert,
      src,
      color,
      groupKey,
      targetGroup,
      signature,
      facilityAlertIds
    });
  }

  let changed = false;

  // 1. Remove alerts no longer active or filtered out
  for (const [key, entry] of Array.from(hazardPolygonRegistry.entries())) {
    if (!desired.has(key)) {
      removeHazardEntry(key, entry);
      changed = true;
    }
  }

  // 2. Add new alerts or update changed alerts across [0, -360, 360] world copies
  const lonOffsets = [0, -360, 360];
  for (const [key, spec] of desired.entries()) {
    const existing = hazardPolygonRegistry.get(key);
    if (existing && existing.signature === spec.signature && existing.targetGroup === spec.targetGroup) {
      existing.alert = spec.alert;
      // Keep facilityAlertIds in sync if referencedIds changed without visual change
      if (existing.facilityAlertIds.join("|") !== spec.facilityAlertIds.join("|")) {
        releaseFacilityAlertIds(existing.facilityAlertIds);
        retainFacilityAlertIds(spec.facilityAlertIds);
        existing.facilityAlertIds = spec.facilityAlertIds;
      }
      continue;
    }

    if (existing) {
      removeHazardEntry(key, existing);
    }

    const entry = {
      signature: spec.signature,
      groupKey: spec.groupKey,
      targetGroup: spec.targetGroup,
      layers: [],
      facilityAlertIds: spec.facilityAlertIds,
      alertId: String(spec.alert.id || key),
      alert: spec.alert
    };

    for (const off of lonOffsets) {
      const shiftedGeom = cloneGeometryWithLonOffset(spec.alert.geometry, off);
      const geoLayer = L.geoJSON(shiftedGeom, {
        pointToLayer: (_feature, latlng) => {
          if (spec.src === "usgs") {
            const mag = Number(spec.alert.magnitude ?? 3.0);
            const r = Math.max(7, Math.min(22, 6 + (mag - 2) * 3));
            const quakeColor =
              mag >= 5.0
                ? getCssToken("--accent-red")
                : mag >= 4.0
                  ? getCssToken("--accent-orange")
                  : getCssToken("--accent-yellow");
            return L.circleMarker(latlng, {
              radius: r,
              fillColor: quakeColor,
              color: getCssToken("--text-white"),
              weight: 1.5,
              opacity: 1,
              fillOpacity: 0.85
            });
          }
          return L.circleMarker(latlng, {
            radius: 8,
            fillColor: spec.color,
            color: getCssToken("--text-white"),
            weight: 1.5,
            opacity: 1,
            fillOpacity: 0.85
          });
        },
        style: {
          color: spec.color,
          weight: 2,
          opacity: 0.8,
          fillColor: spec.color,
          fillOpacity: 0.25
        },
        onEachFeature: (_feature, layer) => {
          registerHazardLayer(entry.alertId, layer);
          if (spec.src === "usgs") {
            const mag = Number(spec.alert.magnitude ?? 0);
            const place = spec.alert.place || spec.alert.event || "Earthquake";
            const depth = spec.alert.depthKm ? ` &bull; Depth: ${spec.alert.depthKm} km` : "";
            const timeStr = spec.alert.time ? new Date(spec.alert.time).toLocaleTimeString() : "";
            layer.bindTooltip(
              `<strong>M${mag.toFixed(1)} Earthquake</strong><br>${escapeHtml(place)}<br><span style="color:var(--text-muted);font-size: var(--font-size-xs);">${timeStr}${depth}</span>`,
              { sticky: true }
            );
          }
        }
      }).addTo(spec.targetGroup);

      entry.layers.push(geoLayer);
    }

    retainFacilityAlertIds(spec.facilityAlertIds);
    hazardPolygonRegistry.set(key, entry);
    changed = true;
  }

  // Render viewport-wide alerts if enabled
  if (state.showViewportAllAlerts || state.viewportAlertsUserEnabled) {
    const vpGrp = lg.viewportAlerts;
    const vpEmpty = vpGrp && typeof vpGrp.getLayers === "function" ? vpGrp.getLayers().length === 0 : false;
    if (changed || vpEmpty) {
      renderViewportAlerts();
    }
  }
}

// Bounding boxes [south, west, north, east] for US states & territories to scope viewport fallback and zone geometry resolution
const US_STATE_BBOXES = {
  AL: [30.1, -88.5, 35.0, -84.8],
  AK: [51.2, -179.9, 71.4, -129.9],
  AZ: [31.3, -114.8, 37.0, -109.0],
  AR: [33.0, -94.6, 36.5, -89.6],
  CA: [32.5, -124.5, 42.0, -114.1],
  CO: [37.0, -109.1, 41.0, -102.0],
  CT: [40.9, -73.7, 42.1, -71.8],
  DE: [38.4, -75.8, 39.8, -75.0],
  DC: [38.8, -77.1, 39.0, -76.9],
  FL: [24.4, -87.6, 31.0, -80.0],
  GA: [30.3, -85.6, 35.0, -80.8],
  HI: [18.9, -160.3, 22.3, -154.8],
  ID: [42.0, -117.2, 49.0, -111.0],
  IL: [37.0, -91.5, 42.5, -87.5],
  IN: [37.8, -88.1, 41.8, -84.8],
  IA: [40.4, -96.6, 43.5, -90.1],
  KS: [37.0, -102.1, 40.0, -94.6],
  KY: [36.5, -89.6, 39.1, -81.9],
  LA: [28.9, -94.0, 33.0, -88.8],
  ME: [43.0, -71.1, 47.5, -66.9],
  MD: [37.9, -79.5, 39.7, -75.0],
  MA: [41.2, -73.5, 42.9, -69.9],
  MI: [41.7, -90.4, 48.3, -82.4],
  MN: [43.5, -97.2, 49.4, -89.5],
  MS: [30.1, -91.7, 35.0, -88.1],
  MO: [36.0, -95.8, 40.6, -89.1],
  MT: [44.4, -116.1, 49.0, -104.0],
  NE: [40.0, -104.1, 43.0, -95.3],
  NV: [35.0, -120.0, 42.0, -114.0],
  NH: [42.7, -72.6, 45.3, -70.6],
  NJ: [38.9, -75.6, 41.4, -73.9],
  NM: [31.3, -109.1, 37.0, -103.0],
  NY: [40.5, -79.8, 45.0, -71.8],
  NC: [33.8, -84.3, 36.6, -75.4],
  ND: [45.9, -104.1, 49.0, -96.6],
  OH: [38.4, -84.8, 42.0, -80.5],
  OK: [33.6, -103.0, 37.0, -94.4],
  OR: [42.0, -124.6, 46.3, -116.5],
  PA: [39.7, -80.5, 42.3, -74.7],
  RI: [41.1, -71.9, 42.0, -71.1],
  SC: [32.0, -83.4, 35.2, -78.5],
  SD: [42.5, -104.1, 45.9, -96.4],
  TN: [35.0, -90.3, 36.7, -81.6],
  TX: [25.8, -106.7, 36.5, -93.5],
  UT: [37.0, -114.1, 42.0, -109.0],
  VT: [42.7, -73.4, 45.0, -71.5],
  VA: [36.5, -83.7, 39.5, -75.2],
  WA: [45.5, -124.8, 49.0, -116.9],
  WV: [37.2, -82.6, 40.6, -77.7],
  WI: [42.5, -92.9, 47.1, -86.8],
  WY: [41.0, -111.1, 45.0, -104.0],
  PR: [17.8, -67.3, 18.6, -65.2],
  VI: [17.6, -65.1, 18.5, -64.5],
  GU: [13.2, 144.6, 13.7, 145.0]
};

const nwsZoneGeometryCache = new Map();
let viewportRenderSeq = 0;
const VIEWPORT_ALERTS_DEBOUNCE_MS = 150;
let viewportAlertsDebounceTimer = null;
export const viewportAlertRegistry = new Map();

export function cancelScheduledViewportAlertsRender() {
  if (viewportAlertsDebounceTimer) {
    clearTimeout(viewportAlertsDebounceTimer);
    viewportAlertsDebounceTimer = null;
  }
}

export function scheduleViewportAlertsRender(delayMs = VIEWPORT_ALERTS_DEBOUNCE_MS) {
  cancelScheduledViewportAlertsRender();

  if (!state.showViewportAllAlerts && !state.viewportAlertsUserEnabled) {
    return;
  }
  if (state.mapInstance && typeof state.mapInstance.getZoom === "function" && state.mapInstance.getZoom() < 8) {
    return;
  }

  viewportAlertsDebounceTimer = setTimeout(() => {
    viewportAlertsDebounceTimer = null;
    renderViewportAlerts();
  }, delayMs);
}

function getPaddedBoundsRect(bounds, padRatio = 0.35) {
  if (!bounds) return null;
  const padBounds = typeof bounds.pad === "function" ? bounds.pad(padRatio) : bounds;
  if (
    typeof padBounds.getSouth !== "function" ||
    typeof padBounds.getNorth !== "function" ||
    typeof padBounds.getWest !== "function" ||
    typeof padBounds.getEast !== "function"
  ) {
    return null;
  }
  return {
    south: padBounds.getSouth(),
    north: padBounds.getNorth(),
    west: padBounds.getWest(),
    east: padBounds.getEast()
  };
}

export function getViewportLonOffsets(paddedRect) {
  if (!paddedRect) return [0];
  const offsets = [0];
  if (paddedRect.west < -180) offsets.push(-360);
  if (paddedRect.east > 180) offsets.push(360);
  return offsets;
}

function getStatesIntersectingBounds(bounds) {
  if (!bounds) return [];
  const s = bounds.getSouth();
  const n = bounds.getNorth();
  const w = bounds.getWest();
  const e = bounds.getEast();
  const matched = [];
  for (const [st, box] of Object.entries(US_STATE_BBOXES)) {
    const [bs, bw, bn, be] = box;
    if (n >= bs && s <= bn && e >= bw && w <= be) {
      matched.push(st);
    }
  }
  return matched;
}

export function geometryIntersectsBounds(geometry, boundsOrRect, lonOffsets = null) {
  if (!geometry || !boundsOrRect) return false;
  const bbox = getGeometryBBox(geometry);
  if (!bbox) return false;
  const rect =
    typeof boundsOrRect.south === "number" &&
    typeof boundsOrRect.north === "number" &&
    typeof boundsOrRect.west === "number" &&
    typeof boundsOrRect.east === "number"
      ? boundsOrRect
      : getPaddedBoundsRect(boundsOrRect);
  if (!rect) return false;
  if (bbox.maxLat < rect.south || bbox.minLat > rect.north) return false;
  const offsets = Array.isArray(lonOffsets) && lonOffsets.length > 0 ? lonOffsets : getViewportLonOffsets(rect);
  for (let i = 0; i < offsets.length; i++) {
    const off = offsets[i];
    if (bbox.maxLon + off >= rect.west && bbox.minLon + off <= rect.east) {
      return true;
    }
  }
  return false;
}

async function resolveAlertZoneGeometry(feat) {
  if (!feat) return null;
  if (feat.geometry) return feat.geometry;
  const zones = feat.properties?.affectedZones;
  if (!Array.isArray(zones) || zones.length === 0) return null;

  // Cap at 16 zones per alert to avoid excessive requests on huge multi-county watches
  const targetZones = zones.slice(0, 16);
  const geomResults = await Promise.all(
    targetZones.map(async (zoneUrl) => {
      if (nwsZoneGeometryCache.has(zoneUrl)) {
        return nwsZoneGeometryCache.get(zoneUrl);
      }
      try {
        const res = await fetch(zoneUrl, { headers: { Accept: "application/geo+json" } });
        if (!res.ok) {
          nwsZoneGeometryCache.set(zoneUrl, null);
          return null;
        }
        const json = await res.json();
        const geom = json?.geometry || null;
        nwsZoneGeometryCache.set(zoneUrl, geom);
        return geom;
      } catch {
        return null;
      }
    })
  );

  const validGeoms = geomResults.filter((g) => g?.type && Array.isArray(g.coordinates));
  if (validGeoms.length === 0) return null;

  const multiCoords = [];
  for (const g of validGeoms) {
    if (g.type === "Polygon") {
      multiCoords.push(g.coordinates);
    } else if (g.type === "MultiPolygon") {
      multiCoords.push(...g.coordinates);
    }
  }
  if (multiCoords.length === 0) return null;

  const combined =
    multiCoords.length === 1
      ? { type: "Polygon", coordinates: multiCoords[0] }
      : { type: "MultiPolygon", coordinates: multiCoords };
  feat.geometry = combined;
  return combined;
}

const VIEWPORT_ALERTS_LAYER_KEY = "viewportAlerts";
const VIEWPORT_ALERTS_LABEL = "All Alerts in Viewport";
const MAX_VIEWPORT_ZONE_ALERTS = 20;

function isViewportAlertsEnabledAtZoom() {
  if (!state.mapInstance) return false;
  const zoom = state.mapInstance.getZoom ? state.mapInstance.getZoom() : 8;
  return zoom >= 8 && Boolean(state.showViewportAllAlerts || state.viewportAlertsUserEnabled);
}

function formatViewportAlertsError(err) {
  const raw = String(err?.message || "").trim();
  const httpMatch = raw.match(/HTTP\s+(\d{3})/i);
  if (httpMatch) return `HTTP ${httpMatch[1]}`;
  return "NWS unavailable";
}

function clearViewportAlertLayersOnly() {
  const grp = state.layerGroups.viewportAlerts;
  for (const [key, entry] of Array.from(viewportAlertRegistry.entries())) {
    removeViewportAlertEntry(key, entry);
  }
  viewportAlertRegistry.clear();
  if (grp) grp.clearLayers();
}

export async function fetchViewportAllAlerts() {
  if (typeof L === "undefined" || !state.mapInstance) return [];
  const zoom = state.mapInstance.getZoom ? state.mapInstance.getZoom() : 8;
  if (zoom < 8) return [];

  const now = Date.now();
  if (
    state.viewportAlertsCache?.timestamp &&
    now - state.viewportAlertsCache.timestamp < 60000 &&
    Array.isArray(state.viewportAlertsCache.features) &&
    state.viewportAlertsCache.features.length > 0
  ) {
    return state.viewportAlertsCache.features;
  }

  if (state.viewportAlertsCache?.inFlight) {
    return state.viewportAlertsCache.inFlight;
  }

  if (isViewportAlertsEnabledAtZoom()) {
    reportMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY, {
      label: VIEWPORT_ALERTS_LABEL,
      statusText: "Loading...",
      kind: "loading"
    });
  }

  state.viewportAlertsCache.inFlight = (async () => {
    try {
      // Use the edge-cached /alerts/active endpoint (without query params that bypass Akamai cache and trigger NWS HTTP 500)
      const res = await fetch("https://api.weather.gov/alerts/active", {
        headers: { Accept: "application/geo+json" }
      });
      if (!res.ok) throw new Error(`NWS API HTTP ${res.status}`);
      const json = await res.json();
      const rawFeatures = Array.isArray(json.features) ? json.features : [];
      const features = rawFeatures.filter((f) => {
        const p = f?.properties || {};
        const status = String(p.status || "Actual").toLowerCase();
        const msgType = String(p.messageType || "Alert").toLowerCase();
        return status === "actual" && msgType !== "cancel";
      });
      state.viewportAlertsCache = {
        timestamp: Date.now(),
        features,
        inFlight: null
      };
      clearMapLayerError(VIEWPORT_ALERTS_LAYER_KEY);
      clearMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY);
      return features;
    } catch (err) {
      console.warn("Nationwide viewport alerts fetch failed, trying state fallback:", err);
      let fallbackError = err;
      try {
        const states = state.mapInstance ? getStatesIntersectingBounds(state.mapInstance.getBounds()) : [];
        if (states.length > 0) {
          const settled = await Promise.allSettled(
            states.slice(0, 6).map(async (st) => {
              const r = await fetch(`https://api.weather.gov/alerts/active?area=${st}`, {
                headers: { Accept: "application/geo+json" }
              });
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return r.json();
            })
          );
          const mergedMap = new Map();
          let fulfilledCount = 0;
          for (const item of settled) {
            if (item.status === "fulfilled") {
              fulfilledCount += 1;
              if (Array.isArray(item.value?.features)) {
                for (const f of item.value.features) {
                  const fid = f?.properties?.id || f?.id;
                  if (fid && !mergedMap.has(fid)) mergedMap.set(fid, f);
                }
              }
            } else if (item.reason) {
              fallbackError = item.reason;
            }
          }
          const fallbackFeatures = Array.from(mergedMap.values());
          if (fallbackFeatures.length > 0 || fulfilledCount === settled.length) {
            state.viewportAlertsCache = {
              timestamp: fallbackFeatures.length > 0 ? Date.now() : 0,
              features: fallbackFeatures,
              inFlight: null
            };
            clearMapLayerError(VIEWPORT_ALERTS_LAYER_KEY);
            clearMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY);
            return fallbackFeatures;
          }
        }
      } catch (fallbackErr) {
        console.warn("Viewport alerts state fallback error:", fallbackErr);
        fallbackError = fallbackErr;
      }
      state.viewportAlertsCache.inFlight = null;
      clearMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY);
      if (isViewportAlertsEnabledAtZoom()) {
        reportMapLayerError(VIEWPORT_ALERTS_LAYER_KEY, {
          label: VIEWPORT_ALERTS_LABEL,
          statusText: formatViewportAlertsError(fallbackError),
          severity: "error",
          onRetry: () => {
            if (state.viewportAlertsCache) {
              state.viewportAlertsCache.timestamp = 0;
            }
            return renderViewportAlerts();
          }
        });
      }
      return state.viewportAlertsCache.features || [];
    }
  })();

  return state.viewportAlertsCache.inFlight;
}

function getViewportAlertColors(adaptedAlert) {
  const sev = (adaptedAlert.severity || "").toLowerCase();
  const ev = (adaptedAlert.event || "").toLowerCase();

  let strokeColor = getCssToken("--accent-amber-dark");
  let fillColor = getCssToken("--accent-yellow");
  if (ev.includes("tornado warning") || ev.includes("flash flood warning") || sev === "extreme") {
    strokeColor = getCssToken("--accent-red-dark");
    fillColor = getCssToken("--accent-red");
  } else if (ev.includes("flood warning")) {
    strokeColor = getCssToken("--accent-green-dark");
    fillColor = getCssToken("--accent-green");
  } else if (ev.includes("flood advisory") || ev.includes("flood watch")) {
    strokeColor = getCssToken("--accent-healthy");
    fillColor = getCssToken("--accent-healthy");
  } else if (sev === "severe" || ev.includes("severe thunderstorm warning")) {
    strokeColor = getCssToken("--urgency-high");
    fillColor = getCssToken("--accent-orange");
  }

  return { strokeColor, fillColor };
}

function removeViewportAlertEntry(key, entry) {
  if (!entry) return;
  const targetGrp = entry.targetGroup || state.layerGroups.viewportAlerts;
  if (targetGrp && typeof targetGrp.removeLayer === "function") {
    for (const layer of entry.layers) {
      targetGrp.removeLayer(layer);
    }
  }
  if (!renderedFacilityAlertIds.has(entry.featId)) {
    unregisterHazardLayer(entry.featId);
  } else if (entry.registeredLayers && entry.registeredLayers.size > 0) {
    const existingLayers = hazardLayersById.get(String(entry.featId));
    if (Array.isArray(existingLayers)) {
      const remaining = existingLayers.filter((l) => !entry.registeredLayers.has(l));
      if (remaining.length > 0) {
        hazardLayersById.set(String(entry.featId), remaining);
      } else {
        unregisterHazardLayer(entry.featId);
      }
    }
  }
  viewportAlertRegistry.delete(key);
}

function drawViewportAlertFeatureOnGroup(feat, featId, adaptedAlert, grp, lonOffsets = [0], colors = null) {
  const { strokeColor, fillColor } = colors || getViewportAlertColors(adaptedAlert);
  const activeOffsets = Array.isArray(lonOffsets) && lonOffsets.length > 0 ? lonOffsets : [0];
  const layers = [];
  const registeredLayers = new Set();

  for (const off of activeOffsets) {
    const shiftedGeom = cloneGeometryWithLonOffset(feat.geometry, off);
    const geoLayer = L.geoJSON(shiftedGeom, {
      interactive: true,
      pointToLayer: (_feature, latlng) => {
        return L.circleMarker(latlng, {
          radius: 7,
          fillColor: fillColor,
          color: getCssToken("--text-white"),
          weight: 1.5,
          dashArray: "3, 3",
          opacity: 0.9,
          fillOpacity: 0.65
        });
      },
      style: {
        color: strokeColor,
        weight: 2.5,
        dashArray: "5, 4",
        opacity: 0.95,
        fillColor: fillColor,
        fillOpacity: 0.34
      },
      onEachFeature: (_feature, layer) => {
        registerHazardLayer(featId, layer);
        registeredLayers.add(layer);
      }
    }).addTo(grp);
    layers.push(geoLayer);
  }

  return { layers, registeredLayers, strokeColor, fillColor };
}

function reconcileViewportAlertEntry(dedupKey, feat, featId, adaptedAlert, grp, lonOffsets, lonOffsetsKey) {
  const colors = getViewportAlertColors(adaptedAlert);
  const existing = viewportAlertRegistry.get(dedupKey);
  const layersStillAttached =
    existing &&
    existing.targetGroup === grp &&
    (typeof grp.hasLayer !== "function" || existing.layers.every((l) => grp.hasLayer(l)));

  if (
    existing &&
    layersStillAttached &&
    existing.featId === featId &&
    existing.geometry === feat.geometry &&
    existing.strokeColor === colors.strokeColor &&
    existing.fillColor === colors.fillColor &&
    existing.lonOffsetsKey === lonOffsetsKey
  ) {
    return existing;
  }

  if (existing) {
    removeViewportAlertEntry(dedupKey, existing);
  }

  const created = drawViewportAlertFeatureOnGroup(feat, featId, adaptedAlert, grp, lonOffsets, colors);
  const entry = {
    featId,
    geometry: feat.geometry,
    strokeColor: created.strokeColor,
    fillColor: created.fillColor,
    lonOffsetsKey,
    layers: created.layers,
    registeredLayers: created.registeredLayers,
    targetGroup: grp
  };
  viewportAlertRegistry.set(dedupKey, entry);
  return entry;
}

export async function renderViewportAlerts() {
  try {
    cancelScheduledViewportAlertsRender();
    if (typeof L === "undefined" || !state.mapInstance) return;
    const grp = state.layerGroups.viewportAlerts;
    if (!grp) return;

    if (!state.showViewportAllAlerts && !state.viewportAlertsUserEnabled) {
      clearViewportAlerts();
      return;
    }

    const zoom = state.mapInstance.getZoom ? state.mapInstance.getZoom() : 8;
    if (zoom < 8) {
      clearViewportAlerts();
      if (typeof window.updateViewportAlertsZoomState === "function") {
        window.updateViewportAlertsZoomState(false);
      }
      return;
    }

    state.showViewportAllAlerts = true;
    if (!state.mapInstance.hasLayer(grp)) {
      state.mapInstance.addLayer(grp);
    }

    const seq = ++viewportRenderSeq;
    const features = await fetchViewportAllAlerts();
    if (seq !== viewportRenderSeq) return;
    if (!state.showViewportAllAlerts && !state.viewportAlertsUserEnabled) {
      clearViewportAlerts();
      return;
    }
    if (!features || features.length === 0) {
      clearViewportAlertLayersOnly();
      clearMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY);
      return;
    }

    const bounds = state.mapInstance.getBounds();
    const paddedRect = getPaddedBoundsRect(bounds, 0.35);
    const lonOffsets = getViewportLonOffsets(paddedRect);
    const lonOffsetsKey = lonOffsets.join(",");
    const viewportStates = new Set(getStatesIntersectingBounds(bounds));
    const nowMs = Date.now();
    const seenVtecOrIds = new Set();
    const desiredKeys = new Set();
    const pendingZoneKeys = new Set();
    const pendingZoneFeatures = [];

    for (const feat of features) {
      try {
        const props = feat.properties || {};
        const featId = String(props.id || feat.id);

        // Check VTEC action & deduplicate by VTEC event key when present
        let vtecKey = null;
        const vtecList = props.parameters?.VTEC;
        if (Array.isArray(vtecList) && vtecList.length > 0) {
          const m = String(vtecList[0]).match(/\/O\.([A-Z]+)\.([A-Z]+)\.([A-Z]+)\.([A-Z])\.([0-9]+)\./);
          if (m) {
            const action = m[1];
            if (action === "CAN" || action === "EXP" || action === "UPG") continue;
            vtecKey = `nws:${m[2]}:${m[3]}:${m[4]}:${m[5]}`;
          }
        }

        const dedupKey = vtecKey || featId;
        if (seenVtecOrIds.has(dedupKey)) continue;

        // Skip if already rendered on the map by facility hazard polygons
        if (renderedFacilityAlertIds.has(featId) || (vtecKey && renderedFacilityAlertIds.has(vtecKey))) continue;

        // Use ends || expires so multi-day flood warnings/advisories with past statement expiration remain visible
        const endTs = props.ends || props.expires;
        if (endTs && new Date(endTs).getTime() <= nowMs) continue;

        const adaptedAlert = {
          id: featId,
          source: "nws",
          event: props.event || "Weather Alert",
          severity: props.severity || "Moderate",
          headline: props.headline || "",
          description: props.description || "",
          instruction: props.instruction || "",
          expires: props.ends || props.expires || "",
          effective: props.onset || props.effective || props.sent || "",
          affectedFacilityIds: [],
          ugcCodes: props.geocode?.UGC || []
        };

        if (isAlertDisabledOnMap(adaptedAlert)) continue;

        if (feat.geometry) {
          if (!geometryIntersectsBounds(feat.geometry, paddedRect, lonOffsets)) continue;
          seenVtecOrIds.add(dedupKey);
          desiredKeys.add(dedupKey);
          reconcileViewportAlertEntry(dedupKey, feat, featId, adaptedAlert, grp, lonOffsets, lonOffsetsKey);
        } else if (Array.isArray(props.affectedZones) && props.affectedZones.length > 0 && viewportStates.size > 0) {
          // Check if any UGC or zone URL belongs to a state intersecting the current viewport
          const ugcs = props.geocode?.UGC || [];
          const inViewportState =
            ugcs.some((u) => viewportStates.has(String(u).slice(0, 2).toUpperCase())) ||
            props.affectedZones.some((z) => {
              const code = String(z).split("/").pop() || "";
              return viewportStates.has(code.slice(0, 2).toUpperCase());
            });
          if (inViewportState) {
            seenVtecOrIds.add(dedupKey);
            pendingZoneKeys.add(dedupKey);
            pendingZoneFeatures.push({ dedupKey, feat, featId, adaptedAlert });
          }
        }
      } catch (featErr) {
        console.warn("Skipping malformed viewport alert feature:", featErr);
      }
    }

    // Prune exited or filtered-out viewport alerts without tearing down retained layers
    for (const [key, entry] of Array.from(viewportAlertRegistry.entries())) {
      if (!desiredKeys.has(key) && !pendingZoneKeys.has(key)) {
        removeViewportAlertEntry(key, entry);
      }
    }

    // Surface explicit neutral truncation notice when zone-based alerts exceed the lazy cap
    if (pendingZoneFeatures.length > MAX_VIEWPORT_ZONE_ALERTS) {
      reportMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY, {
        label: VIEWPORT_ALERTS_LABEL,
        statusText: `Showing ${MAX_VIEWPORT_ZONE_ALERTS} of ${pendingZoneFeatures.length} zone alerts`,
        kind: "info"
      });
    } else {
      clearMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY);
    }

    // Lazily resolve zone geometries for zone-based alerts in the current viewport
    if (pendingZoneFeatures.length > 0) {
      await Promise.all(
        pendingZoneFeatures.slice(0, MAX_VIEWPORT_ZONE_ALERTS).map(async ({ dedupKey, feat, featId, adaptedAlert }) => {
          try {
            const geom = await resolveAlertZoneGeometry(feat);
            if (seq !== viewportRenderSeq) return;
            if (!state.showViewportAllAlerts && !state.viewportAlertsUserEnabled) return;
            if (geom && geometryIntersectsBounds(geom, paddedRect, lonOffsets)) {
              reconcileViewportAlertEntry(dedupKey, feat, featId, adaptedAlert, grp, lonOffsets, lonOffsetsKey);
            } else if (viewportAlertRegistry.has(dedupKey)) {
              removeViewportAlertEntry(dedupKey, viewportAlertRegistry.get(dedupKey));
            }
          } catch (zoneErr) {
            console.warn("Zone geometry resolution error:", zoneErr);
          }
        })
      );
    }
  } catch (err) {
    console.error("renderViewportAlerts failed:", err);
  }
}

export function clearViewportAlerts() {
  cancelScheduledViewportAlertsRender();
  viewportRenderSeq++;
  clearViewportAlertLayersOnly();
  clearMapLayerError(VIEWPORT_ALERTS_LAYER_KEY);
  clearMapLayerStatus(VIEWPORT_ALERTS_LAYER_KEY);
}

export function focusAlert(alertId) {
  if (!state.mapInstance || typeof L === "undefined") return;

  const mapTab = document.querySelector('.nav-tab[data-view="view-map"]');
  if (mapTab && !mapTab.classList.contains("active")) {
    mapTab.click();
  }

  const alert = (state.currentAlerts || []).find((a) => a.id === alertId);
  if (!alert) return;

  if (alert.isBasinWide && !alert.geometry && (!alert.affectedFacilityIds || alert.affectedFacilityIds.length === 0)) {
    frameActiveFacilitiesOrDefault({ animate: true });
    return;
  }

  if (alert.geometry) {
    try {
      const geoLayer = L.geoJSON(alert.geometry);
      const bounds = geoLayer.getBounds();
      if (bounds.isValid()) {
        state.mapInstance.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
      }
    } catch (err) {
      console.warn("Could not fit alert geometry bounds:", err);
    }
  } else if (alert.affectedFacilityIds && alert.affectedFacilityIds.length > 0) {
    const targetFacilities = state.currentFacilities.filter((f) => alert.affectedFacilityIds.includes(f.id));
    const coords = targetFacilities
      .map((f) => [Number(f.lat ?? f.latitude), Number(f.lon ?? f.longitude)])
      .filter(([lat, lon]) => !Number.isNaN(lat) && !Number.isNaN(lon));

    if (coords.length === 1) {
      state.mapInstance.setView(coords[0], 12);
    } else if (coords.length > 1) {
      state.mapInstance.fitBounds(L.latLngBounds(coords), { padding: [50, 50] });
    }
  }

  if (alert.affectedFacilityIds && alert.affectedFacilityIds.length > 0) {
    const firstFid = alert.affectedFacilityIds[0];
    const firstFacility = (state.currentFacilities || []).find((f) => String(f.id) === String(firstFid));
    let targetLatLng = null;
    if (firstFacility) {
      const fLat = Number(firstFacility.lat ?? firstFacility.latitude);
      const fLon = Number(firstFacility.lon ?? firstFacility.longitude);
      if (!Number.isNaN(fLat) && !Number.isNaN(fLon)) {
        targetLatLng = L.latLng(fLat, fLon);
      }
    }
    if (!targetLatLng) {
      const marker = (state.facilityMarkers || []).find((m) => String(m._facilityId) === String(firstFid));
      if (marker && typeof marker.getLatLng === "function") {
        targetLatLng = marker.getLatLng();
      }
    }
    if (targetLatLng) {
      const directAlert = isAlertDisabledOnMap(alert) ? null : alert;
      setTimeout(() => handleMapPointClick(targetLatLng, directAlert), 250);
    }
  }
}

export function setPastTornadoesHours(val) {
  const hours = Number(val);
  state.pastTornadoesHours = Number.isNaN(hours) ? 24 : Math.max(1, Math.min(72, Math.round(hours)));
  const text = `${state.pastTornadoesHours} ${state.pastTornadoesHours === 1 ? "Hour" : "Hours"}`;

  const badge = document.getElementById("past-tornadoes-hours-badge");
  if (badge) badge.textContent = text;
  const slider = document.getElementById("past-tornadoes-hours-slider");
  if (slider) slider.value = String(state.pastTornadoesHours);

  if (state.pastTornadoesData) {
    renderPastTornadoes(state.pastTornadoesData);
  }
  if (typeof window.saveUserMapSettings === "function") window.saveUserMapSettings();
}

export function togglePastTornadoesFilter(type, checked) {
  if (type === "radar") {
    state.pastTornadoesShowRadar = Boolean(checked);
  } else if (type === "verified") {
    state.pastTornadoesShowVerified = Boolean(checked);
  }

  // If both are disabled, then the tornado layer as a whole should also disable
  if (!state.pastTornadoesShowRadar && !state.pastTornadoesShowVerified) {
    if (typeof window.toggleMapLayer === "function") {
      window.toggleMapLayer("pastTornadoes", false);
    }
  } else {
    // If at least one is enabled, ensure the layer is active on the map
    if (typeof window.isLayerActive === "function" && !window.isLayerActive("pastTornadoes")) {
      if (typeof window.toggleMapLayer === "function") {
        window.toggleMapLayer("pastTornadoes", true);
      }
    }
  }

  if (state.pastTornadoesData) {
    renderPastTornadoes(state.pastTornadoesData);
  }
  if (typeof window.saveUserMapSettings === "function") window.saveUserMapSettings();
}

export async function loadPastTornadoes(force = false) {
  if (!state.mapInstance) return;
  if (!force && state.pastTornadoesData) {
    clearMapLayerError("pastTornadoes");
    renderPastTornadoes(state.pastTornadoesData);
    return;
  }
  try {
    const data = await apiRequest("/api/tornadoes/past?hours=72", { logErrors: false });
    state.pastTornadoesData = data;
    clearMapLayerError("pastTornadoes");
    renderPastTornadoes(data);
  } catch (err) {
    if (!err?.status) console.warn("Failed to load past tornado warnings:", err);
    reportMapLayerError("pastTornadoes", {
      label: "Past Tornadoes",
      statusText: err?.status ? `HTTP ${err.status}` : "Offline",
      severity: "error",
      onRetry: () => loadPastTornadoes(true)
    });
  }
}

export function renderPastTornadoes(data) {
  if (typeof L === "undefined" || !state.mapInstance) return;
  const grp = state.layerGroups.pastTornadoes;
  if (!grp) return;
  grp.clearLayers();

  const rawFeatures = data?.features || [];
  if (!Array.isArray(rawFeatures) || rawFeatures.length === 0) return;

  // Unregister previous past tornado layer elements
  for (const f of rawFeatures) {
    const id = f.properties?.id || f.id;
    unregisterHazardLayer(id);
  }

  // Ensure dedicated z-index panes exist so past tornadoes sit strictly above other polygons
  // and verified (460) sits strictly above radar-indicated (450)
  if (!state.mapInstance.getPane("pastTornadoesRadarPane")) {
    const radarPane = state.mapInstance.createPane("pastTornadoesRadarPane");
    radarPane.style.zIndex = "450";
  }
  if (!state.mapInstance.getPane("pastTornadoesVerifiedPane")) {
    const verifiedPane = state.mapInstance.createPane("pastTornadoesVerifiedPane");
    verifiedPane.style.zIndex = "460";
  }

  const cutoffTime = Date.now() - (state.pastTornadoesHours || 24) * 60 * 60 * 1000;

  // Filter features based on radar/verified toggles and history slider
  const features = rawFeatures.filter((feat) => {
    const props = feat.properties || {};
    const isVerified = Boolean(props.isVerified);
    if (isVerified && !state.pastTornadoesShowVerified) return false;
    if (!isVerified && !state.pastTornadoesShowRadar) return false;

    const eff = props.effective ? new Date(props.effective).getTime() : 0;
    if (eff > 0 && eff < cutoffTime) return false;
    return true;
  });

  // Sort so radar-indicated are added to the DOM first and verified are added on top
  features.sort((a, b) => {
    const aVer = a.properties?.isVerified ? 1 : 0;
    const bVer = b.properties?.isVerified ? 1 : 0;
    return aVer - bVer;
  });

  for (const feat of features) {
    if (!feat.geometry) continue;
    const props = feat.properties || {};
    const isVerified = Boolean(props.isVerified);
    const featId = props.id || feat.id;

    // Color scheme: Confirmed/Verified is Orange (--accent-orange), Radar indicated is Yellow (--accent-yellow-light)
    // "make the historical tornado tracks like all other polygons, filled, but with dotted line border, thinner like it was before."
    const color = isVerified ? getCssToken("--accent-orange") : getCssToken("--accent-yellow-light");
    const targetPane = isVerified ? "pastTornadoesVerifiedPane" : "pastTornadoesRadarPane";

    const lonOffsets = [0, -360, 360];
    for (const off of lonOffsets) {
      const shiftedGeom = cloneGeometryWithLonOffset(feat.geometry, off);
      L.geoJSON(shiftedGeom, {
        pane: targetPane,
        interactive: true,
        style: {
          color: color,
          weight: 2,
          dashArray: "4, 5",
          opacity: 0.9,
          fill: true,
          fillColor: color,
          fillOpacity: 0.25
        },
        onEachFeature: (_f, layer) => {
          registerHazardLayer(featId, layer);
        }
      }).addTo(grp);
    }
  }
}
