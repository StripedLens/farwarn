// web/src/radar/tropical.js
// Merged Tropical radar tracks, cones of uncertainty, and NHC disturbance polygons

import { state } from "../core/state.js";
import { apiRequest } from "../core/api.js";
import { escapeHtml, smoothGeoJsonGeometry, cloneGeometryWithLonOffset, formatWaypointTimeTag } from "../core/utils.js";
import { uiIcon } from "../core/hazard_icons.js";
import { registerTropicalModule } from "../core/lazy.js";
import { createManagedInterval } from "../core/polling.js";
import { parseTropicalDisturbanceProbabilities, getTropicalPctTier } from "../core/tropical_format.js";
import { isTropicalDisabledOnMap, isLayerActive } from "../map/map.js";
import { handleMapPointClick, unregisterHazardLayer } from "../map/polygons.js";
import { clearMapLayerStatus, reportMapLayerStatus } from "../map/resilience.js";

import { getCssToken } from "../core/theme-tokens.js";

export const tropicalLayerRegistry = new Map();
const smoothedGeometryCache = new Map();
const spaghettiLayerRegistry = new Map();
let lastSpaghettiStormsSignature = null;
const MODEL_TRACKS_REFRESH_MS = 30 * 60 * 1000;
let namedStormCount = 0;
let modelTracksRefresh = null;

export function resetTropicalLayerRegistry() {
  for (const entry of tropicalLayerRegistry.values()) {
    if (entry.targetGroup && typeof entry.targetGroup.removeLayer === "function") {
      for (const layer of entry.layers) {
        entry.targetGroup.removeLayer(layer);
      }
    }
    unregisterHazardLayer(entry.hazardKey);
  }
  tropicalLayerRegistry.clear();
  smoothedGeometryCache.clear();

  for (const entry of spaghettiLayerRegistry.values()) {
    if (entry.targetGroup && typeof entry.targetGroup.removeLayer === "function") {
      for (const layer of entry.layers) {
        entry.targetGroup.removeLayer(layer);
      }
    }
  }
  spaghettiLayerRegistry.clear();
  lastSpaghettiStormsSignature = null;
}

function getCachedSmoothedGeometry(stormKey, geometry) {
  if (!geometry) return null;
  const rawSig = JSON.stringify(geometry);
  const cached = smoothedGeometryCache.get(stormKey);
  if (cached && cached.rawSig === rawSig) {
    return cached.smoothedGeom;
  }
  const smoothedGeom = smoothGeoJsonGeometry(geometry);
  smoothedGeometryCache.set(stormKey, { rawSig, smoothedGeom });
  return smoothedGeom;
}

function computeTropicalSystemSignature(s, lat, lon) {
  if (s.isDisturbance) {
    return JSON.stringify([
      "dist",
      s.id || s.name,
      s.name,
      s.displayName,
      s.disturbanceNumber,
      lat,
      lon,
      s.investCenter || null,
      s.genesisPercent48h ?? null,
      s.genesisPercent7d ?? null,
      s.genesisPercent ?? null,
      s.prob48h || null,
      s.prob7d || null,
      s.geometry || null
    ]);
  }
  return JSON.stringify([
    "storm",
    s.id || s.name,
    s.name,
    lat,
    lon,
    Number(s.intensityMph ?? 45),
    Number(s.headingDeg ?? 0),
    Number(s.speedMph ?? 12),
    s.category || "",
    s.coneGeometry || null,
    s.windRadii || null,
    s.trackLine || null,
    s.waypoints || null,
    Boolean(state.tropicalPastEnabled),
    state.tropicalPastEnabled ? state.tropicalPastDays : 0,
    state.tropicalPastEnabled ? s.pastPoints || null : null,
    state.tropicalPastEnabled ? s.pastTrackLine || null : null
  ]);
}

function removeTropicalEntry(key, entry) {
  if (entry.targetGroup && typeof entry.targetGroup.removeLayer === "function") {
    for (const layer of entry.layers) {
      entry.targetGroup.removeLayer(layer);
    }
  }
  unregisterHazardLayer(entry.hazardKey);
  tropicalLayerRegistry.delete(key);
  smoothedGeometryCache.delete(key);
}

export function getHurricaneCategoryNumber(wp) {
  if (!wp) return "";
  if (wp.category) {
    const numMatch = String(wp.category).match(/\d+/);
    if (numMatch) return numMatch[0];
  }
  const windStr = String(wp.maxWind || "");
  const windMatch = windStr.match(/(\d+)\s*(?:mph|kts|kt)/i);
  if (windMatch) {
    const w = parseInt(windMatch[1], 10);
    const isKt = /kt/i.test(windStr);
    const mph = isKt ? Math.round(w * 1.15078) : w;
    if (mph >= 157) return "5";
    if (mph >= 130) return "4";
    if (mph >= 111) return "3";
    if (mph >= 96) return "2";
    if (mph >= 74) return "1";
  }
  if (wp.stage === "M") return "3";
  if (wp.stage === "H") return "1";
  return "";
}

export function getHurricaneCategoryStyles(catNum) {
  const cat = String(catNum);
  if (cat === "5") {
    return {
      color: getCssToken("--accent-purple-vivid"),
      badgeBg: getCssToken("--accent-purple-vivid"),
      glow: "rgba(168, 85, 247, 0.75)"
    };
  } else if (cat === "4") {
    return {
      color: getCssToken("--accent-red"),
      badgeBg: getCssToken("--accent-red-dark"),
      glow: "rgba(239, 68, 68, 0.75)"
    };
  } else if (cat === "3") {
    return {
      color: getCssToken("--accent-red-light"),
      badgeBg: getCssToken("--urgency-high"),
      glow: "rgba(248, 113, 113, 0.7)"
    };
  } else if (cat === "2") {
    return {
      color: getCssToken("--urgency-high"),
      badgeBg: getCssToken("--urgency-high"),
      glow: "rgba(234, 88, 12, 0.65)"
    };
  } else {
    return {
      color: getCssToken("--accent-orange"),
      badgeBg: getCssToken("--accent-orange"),
      glow: "rgba(249, 115, 22, 0.6)"
    };
  }
}

export function focusTropicalSystem(_id, lat, lon) {
  if (!state.mapInstance) return;
  if (!Number.isNaN(Number(lat)) && !Number.isNaN(Number(lon))) {
    state.mapInstance.flyTo([lat, lon], 6, { duration: 1.2 });
    setTimeout(() => {
      handleMapPointClick(L.latLng(lat, lon));
    }, 600);
  }
}

export function renderTropicalOnMap(storms) {
  if (typeof L === "undefined") return;
  const stormsGroup = state.layerGroups.tropicalStorms;
  const distGroup = state.layerGroups.tropicalDisturbances;
  if (!stormsGroup || !distGroup) return;

  const lonOffsets = [0, -360, 360];
  const desired = new Map();
  const activeStormSigs = [];

  for (const s of storms || []) {
    if (!s || isTropicalDisabledOnMap(s)) continue;
    const lat = Number(s.position?.lat ?? s.lat);
    const lon = Number(s.position?.lon ?? s.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

    const stormKey = String(s.id || s.name || `tropical_${desired.size}`);
    const targetGroup = s.isDisturbance ? distGroup : stormsGroup;
    const signature = computeTropicalSystemSignature(s, lat, lon);

    desired.set(stormKey, {
      storm: s,
      lat,
      lon,
      targetGroup,
      signature,
      hazardKey: String(s.id || s.name || stormKey)
    });

    if (!s.isDisturbance) {
      activeStormSigs.push(`${stormKey}:${signature}`);
    }
  }

  let changed = false;

  // 1. Remove storms/disturbances no longer active or filtered out
  for (const [key, entry] of Array.from(tropicalLayerRegistry.entries())) {
    if (!desired.has(key)) {
      removeTropicalEntry(key, entry);
      changed = true;
    }
  }

  // 2. Add new or update changed storms/disturbances across [0, -360, 360] world copies
  for (const [stormKey, spec] of desired.entries()) {
    const existing = tropicalLayerRegistry.get(stormKey);
    if (existing && existing.signature === spec.signature && existing.targetGroup === spec.targetGroup) {
      continue;
    }

    if (existing) {
      // Preserve smoothed geometry cache across metadata-only updates; remove old layers only
      if (existing.targetGroup && typeof existing.targetGroup.removeLayer === "function") {
        for (const layer of existing.layers) {
          existing.targetGroup.removeLayer(layer);
        }
      }
      unregisterHazardLayer(existing.hazardKey);
      tropicalLayerRegistry.delete(stormKey);
    }

    const s = spec.storm;
    const lat = spec.lat;
    const lon = spec.lon;
    const layers = [];

    if (s.isDisturbance) {
      const {
        p48,
        p7d,
        hasDual,
        severityTier,
        fillColor: color,
        strokeColor
      } = parseTropicalDisturbanceProbabilities(s);

      if (s.geometry) {
        const smoothedGeom = getCachedSmoothedGeometry(stormKey, s.geometry);
        for (const offset of lonOffsets) {
          const shiftedGeom = cloneGeometryWithLonOffset(smoothedGeom, offset);
          const geoLayer = L.geoJSON(shiftedGeom, {
            style: {
              color: strokeColor,
              weight: 2.2,
              opacity: 0.95,
              fillColor: color,
              fillOpacity: 0.32,
              lineCap: "round",
              lineJoin: "round"
            },
            onEachFeature: (_feature, layer) => {
              if (typeof window !== "undefined" && typeof window.registerHazardLayer === "function") {
                window.registerHazardLayer(spec.hazardKey, layer);
              }
            }
          }).addTo(distGroup);
          layers.push(geoLayer);
        }
      }

      // Compute bounding box midpoint so the badge sits in the exact visual center of the polygon
      let polyCenter = null;
      if (s.geometry) {
        let minLat = Infinity,
          maxLat = -Infinity,
          minLon = Infinity,
          maxLon = -Infinity;
        const scanCoords = (coords) => {
          if (!Array.isArray(coords)) return;
          for (const pt of coords) {
            if (Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === "number" && typeof pt[1] === "number") {
              const pLon = pt[0];
              const pLat = pt[1];
              if (pLat < minLat) minLat = pLat;
              if (pLat > maxLat) maxLat = pLat;
              if (pLon < minLon) minLon = pLon;
              if (pLon > maxLon) maxLon = pLon;
            }
          }
        };
        if (s.geometry.type === "Polygon" && Array.isArray(s.geometry.coordinates)) {
          scanCoords(s.geometry.coordinates[0]);
        } else if (s.geometry.type === "MultiPolygon" && Array.isArray(s.geometry.coordinates)) {
          for (const poly of s.geometry.coordinates) {
            scanCoords(poly[0]);
          }
        }
        if (minLat !== Infinity && maxLat !== -Infinity) {
          polyCenter = {
            lat: (minLat + maxLat) / 2,
            lon: (minLon + maxLon) / 2
          };
        }
      }
      if (!polyCenter) {
        polyCenter = s.investCenter || { lat, lon };
      }

      const investCenter = s.investCenter || { lat, lon };
      const distLabel =
        s.displayName ||
        s.disturbanceNumber ||
        (s.name ? s.name.replace(/^Formation Area:\s*/i, "").trim() : "Disturbance");

      const badgeHtml = `
        <div class="noaa-genesis-badge center-badge ${severityTier}">
          <div class="genesis-badge-title">${escapeHtml(distLabel)}</div>
          ${
            hasDual
              ? `
            <div class="genesis-stack-row">
              <span class="genesis-pct genesis-tier-${getTropicalPctTier(p48)}">${p48}%</span>
              <span class="genesis-period">48H</span>
            </div>
            <div class="genesis-stack-row">
              <span class="genesis-pct genesis-tier-${getTropicalPctTier(p7d)}">${p7d}%</span>
              <span class="genesis-period">7D</span>
            </div>
          `
              : `
            <div class="genesis-stack-row">
              <span class="genesis-pct genesis-tier-${severityTier}">${p7d}%</span>
              <span class="genesis-period">7-DAY</span>
            </div>
          `
          }
        </div>
      `;

      const badgeIcon = L.divIcon({
        className: "noaa-genesis-marker-wrap",
        html: badgeHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });

      const dotIcon = L.divIcon({
        className: "noaa-invest-dot-wrap",
        html: `<div class="invest-dot-marker" style="--dot-color: ${color};" title="${escapeHtml(distLabel)} Center"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });

      for (const offset of lonOffsets) {
        // 1. Disturbance Center Dot (investCenter, matching the official NOAA "X" marker)
        const dotMarker = L.marker([investCenter.lat, investCenter.lon + offset], {
          icon: dotIcon,
          interactive: false,
          zIndexOffset: 760
        }).addTo(distGroup);
        layers.push(dotMarker);

        // 2. Centered Formation Percentages Badge (polyCenter, 80% transparent)
        const badgeMarker = L.marker([polyCenter.lat, polyCenter.lon + offset], {
          icon: badgeIcon,
          interactive: false,
          zIndexOffset: 750
        }).addTo(distGroup);
        layers.push(badgeMarker);
      }
    } else {
      const winds = Number(s.intensityMph ?? 45);
      const isHu = winds >= 74;
      const heading = Number(s.headingDeg ?? 0);
      const speed = Number(s.speedMph ?? 12);

      // 1. Official 5-Day Cone of Uncertainty
      if (s.coneGeometry) {
        for (const offset of lonOffsets) {
          const shiftedCone = cloneGeometryWithLonOffset(s.coneGeometry, offset);
          const coneLayer = L.geoJSON(shiftedCone, {
            style: {
              color: getCssToken("--accent-amber-dark"),
              weight: 2.4,
              opacity: 0.95,
              dashArray: "6, 4",
              fillColor: getCssToken("--accent-amber"),
              fillOpacity: 0.28,
              lineCap: "round",
              lineJoin: "round"
            },
            onEachFeature: (_feature, layer) => {
              if (typeof window !== "undefined" && typeof window.registerHazardLayer === "function") {
                window.registerHazardLayer(spec.hazardKey, layer);
              }
              layer.bindTooltip(
                `<strong>${escapeHtml(s.name)} — 5-Day Cone of Uncertainty</strong><br><span style="color:var(--text-muted);font-size: var(--font-size-xs);">Official NOAA NHC probable path of center</span>`,
                { sticky: true }
              );
            }
          }).addTo(stormsGroup);
          layers.push(coneLayer);
        }
      }

      // 2. Surface wind field radii extents
      if (Array.isArray(s.windRadii) && s.windRadii.length > 0) {
        const sortedRadii = [...s.windRadii].sort((a, b) => a.speedKts - b.speedKts);
        for (const wr of sortedRadii) {
          const is64 = wr.speedKts >= 64;
          const is50 = wr.speedKts === 50;
          const fillColor = is64
            ? getCssToken("--accent-red-dark")
            : is50
              ? getCssToken("--urgency-high")
              : getCssToken("--accent-yellow");
          const strokeColor = is64
            ? getCssToken("--accent-red-dark")
            : is50
              ? getCssToken("--accent-orange")
              : getCssToken("--accent-yellow-light");
          const fillOp = is64 ? 0.36 : is50 ? 0.28 : 0.22;
          const label = is64
            ? "Hurricane Force Winds (64+ kts / 74+ mph)"
            : is50
              ? "Severe Storm Winds (50+ kts / 58+ mph)"
              : "Tropical Storm Winds (34+ kts / 39+ mph)";

          for (const offset of lonOffsets) {
            const shiftedWr = cloneGeometryWithLonOffset(wr.geometry, offset);
            const wrLayer = L.geoJSON(shiftedWr, {
              style: {
                color: strokeColor,
                weight: 1.5,
                opacity: 0.85,
                fillColor,
                fillOpacity: fillOp,
                lineCap: "round",
                lineJoin: "round"
              },
              onEachFeature: (_feature, layer) => {
                layer.bindTooltip(`<strong>${escapeHtml(s.name)} — ${label}</strong>`, { sticky: true });
              }
            }).addTo(stormsGroup);
            layers.push(wrLayer);
          }
        }
      }

      // 3. Past track positions & breadcrumbs
      if (state.tropicalPastEnabled) {
        let pointsToShow = [];
        if (Array.isArray(s.pastPoints) && s.pastPoints.length > 0) {
          if (state.tropicalPastDays === 10) {
            pointsToShow = s.pastPoints;
          } else {
            const maxPoints = Math.max(1, Math.round(state.tropicalPastDays * 4));
            pointsToShow = s.pastPoints.slice(-maxPoints);
          }
        }

        let trackLineToRender = null;
        if (state.tropicalPastDays === 10 && s.pastTrackLine) {
          trackLineToRender = s.pastTrackLine;
        } else if (pointsToShow.length > 0) {
          const coords = [...pointsToShow.map((pt) => [Number(pt.lon), Number(pt.lat)]), [lon, lat]];
          if (coords.length > 1) {
            trackLineToRender = { type: "LineString", coordinates: coords };
          }
        }

        if (trackLineToRender) {
          for (const offset of lonOffsets) {
            const shiftedPastLine = cloneGeometryWithLonOffset(trackLineToRender, offset);
            const pastLineLayer = L.geoJSON(shiftedPastLine, {
              style: {
                color: getCssToken("--urgency-high"),
                weight: 2.2,
                dashArray: "3, 4",
                opacity: 0.75
              }
            }).addTo(stormsGroup);
            layers.push(pastLineLayer);
          }
        }

        for (const pt of pointsToShow) {
          const pLat = Number(pt.lat);
          const pLon = Number(pt.lon);
          if (Number.isNaN(pLat) || Number.isNaN(pLon)) continue;
          const pastDotIcon = L.divIcon({
            className: "tropical-past-dot-marker",
            html: '<div class="past-track-dot"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          });

          const timeText = pt.time || pt.summary || "Past Position";
          const pastTitle = `${escapeHtml(s.name)} — Past Position`;

          for (const offset of lonOffsets) {
            const dotMarker = L.marker([pLat, pLon + offset], { icon: pastDotIcon, zIndexOffset: 600 }).addTo(
              stormsGroup
            );

            dotMarker.bindTooltip(
              `<strong>${pastTitle}</strong><br>${uiIcon("calendar", 12)} ${escapeHtml(timeText)}${pt.wind ? `<br>${uiIcon("wind", 12)} ${escapeHtml(pt.wind)}` : ""}`,
              { sticky: true }
            );

            dotMarker.bindPopup(
              `
              <div class="tropical-waypoint-popup">
                <div class="wp-head">
                  <span class="wp-badge" style="background:var(--urgency-high);">Past</span>
                  <strong>${pastTitle}</strong>
                </div>
                <div class="wp-time">${uiIcon("calendar", 12)} ${escapeHtml(timeText)}</div>
                ${pt.wind ? `<div class="wp-winds">${uiIcon("wind", 12)} <strong>${escapeHtml(pt.wind)}</strong></div>` : ""}
                ${pt.pressure ? `<div class="wp-gusts">${uiIcon("compass", 12)} Pressure: <strong>${escapeHtml(pt.pressure)}</strong></div>` : ""}
                <div class="wp-loc">${uiIcon("mapPin", 12)} ${pLat.toFixed(2)}°N, ${pLon.toFixed(2)}°W</div>
              </div>
            `,
              { autoPan: true }
            );

            dotMarker.on("click", (e) => {
              L.DomEvent.stopPropagation(e);
            });
            layers.push(dotMarker);
          }
        }
      }

      // 4. Forecast Centerline Track
      if (s.trackLine) {
        for (const offset of lonOffsets) {
          const shiftedTrack = cloneGeometryWithLonOffset(s.trackLine, offset);
          const trackLayer = L.geoJSON(shiftedTrack, {
            style: {
              color: getCssToken("--accent-yellow-light"),
              weight: 3.5,
              opacity: 0.95,
              lineCap: "round",
              lineJoin: "round"
            }
          })
            .bindTooltip(`<strong>${escapeHtml(s.name)} — Forecast Centerline Track</strong>`, { sticky: true })
            .addTo(stormsGroup);
          layers.push(trackLayer);
        }
      }

      // 5. Forecast Waypoint Badges
      if (Array.isArray(s.waypoints)) {
        for (let i = 0; i < s.waypoints.length; i++) {
          const wp = s.waypoints[i];
          const wpLat = Number(wp.lat);
          const wpLon = Number(wp.lon);
          if (Number.isNaN(wpLat) || Number.isNaN(wpLon)) continue;

          const isInitial = wp.stage === "X" || (Math.abs(wpLat - lat) < 0.15 && Math.abs(wpLon - lon) < 0.15);
          if (isInitial && i === 0) continue;

          const isHurricane = wp.stage === "H" || wp.stage === "M";
          const catNum = isHurricane ? getHurricaneCategoryNumber(wp) || "1" : "";
          const catStyles = isHurricane ? getHurricaneCategoryStyles(catNum) : null;

          let stageColor = getCssToken("--border-light");
          let stageBadgeBg = getCssToken("--border-light");
          let stageGlow = "rgba(71, 85, 105, 0.4)";
          if (isHurricane) {
            stageColor = catStyles.color;
            stageBadgeBg = catStyles.badgeBg;
            stageGlow = catStyles.glow;
          } else if (wp.stage === "S") {
            stageColor = getCssToken("--accent-yellow");
            stageBadgeBg = getCssToken("--accent-yellow");
            stageGlow = "rgba(234, 179, 8, 0.55)";
          } else if (wp.stage === "D") {
            stageColor = getCssToken("--accent-cyan-dark");
            stageBadgeBg = getCssToken("--accent-cyan-dark");
            stageGlow = "rgba(2, 132, 199, 0.5)";
          } else if (wp.stage === "L") {
            stageColor = getCssToken("--urgency-subtle");
            stageBadgeBg = getCssToken("--urgency-subtle");
            stageGlow = "rgba(100, 116, 139, 0.4)";
          }

          const timeShort = formatWaypointTimeTag(wp);
          const stageTitle = wp.category
            ? `${wp.stageName || (wp.stage === "M" ? "Major Hurricane" : "Hurricane")} (${wp.category})`
            : wp.stageName ||
              (isHurricane
                ? `Hurricane (Cat ${catNum})`
                : wp.stage === "S"
                  ? "Tropical Storm"
                  : wp.stage === "D"
                    ? "Tropical Depression"
                    : wp.stage === "L"
                      ? "Remnant Low"
                      : "Forecast Node");

          const wpIcon = isHurricane
            ? L.divIcon({
                className: "tropical-waypoint-marker hurricane",
                html: `
                  <div class="hurricane-node-wrap" style="--cat-color: ${stageColor}; --cat-glow: ${stageGlow};">
                    <svg class="hurricane-arms-svg" viewBox="0 0 16 16" width="34" height="34">
                      <g class="hurricane-spinning-arms" style="transform-origin: 8px 7.5px; transform-box: view-box;">
                        <path d="M6.999 2.6A5.5 5.5 0 0 1 15 7.5a.5.5 0 0 0 1 0 6.5 6.5 0 1 0-13 0 5 5 0 0 0 6.001 4.9A5.5 5.5 0 0 1 1 7.5a.5.5 0 0 0-1 0 6.5 6.5 0 1 0 13 0 5 5 0 0 0-6.001-4.9" fill="${stageColor}"/>
                      </g>
                      <circle cx="8" cy="7.5" r="4.3" fill="var(--bg-slate-deep)" stroke="${stageColor}" stroke-width="0.9"/>
                      <text x="8" y="7.5" text-anchor="middle" dominant-baseline="central" font-size="5.2" font-weight="900" fill="var(--text-white)" stroke="rgba(0,0,0,0.5)" stroke-width="0.3" paint-order="stroke fill" font-family="system-ui, -apple-system, sans-serif">${escapeHtml(catNum)}</text>
                    </svg>
                    ${timeShort ? `<span class="wp-time-tag">${escapeHtml(timeShort)}</span>` : ""}
                  </div>
                `,
                iconSize: [34, 34],
                iconAnchor: [17, 17]
              })
            : L.divIcon({
                className: "tropical-waypoint-marker",
                html: `
                  <div class="tropical-wp-node" style="border-color: ${stageColor}; box-shadow: 0 0 10px ${stageGlow};">
                    <span class="wp-stage-letter" style="color: var(--text-white); font-weight: 800;">${escapeHtml(wp.stage || "•")}</span>
                    ${timeShort ? `<span class="wp-time-tag">${escapeHtml(timeShort)}</span>` : ""}
                  </div>
                `,
                iconSize: [24, 24],
                iconAnchor: [12, 12]
              });

          for (const offset of lonOffsets) {
            const wpMarker = L.marker([wpLat, wpLon + offset], { icon: wpIcon, zIndexOffset: 850 }).addTo(stormsGroup);
            const badgeHtml = isHurricane
              ? `<span class="wp-badge-hurricane" style="background:${stageBadgeBg};">Cat ${escapeHtml(catNum)}</span>`
              : `<span class="wp-badge" style="background:${stageBadgeBg};">${escapeHtml(wp.stage || "•")}</span>`;

            wpMarker.bindPopup(
              `
              <div class="tropical-waypoint-popup">
                <div class="wp-head">
                  ${badgeHtml}
                  <strong>${escapeHtml(stageTitle)}</strong>
                </div>
                <div class="wp-time">${uiIcon("calendar", 12)} ${escapeHtml(wp.validTime || wp.timeLabel || "Advisory Waypoint")}</div>
                <div class="wp-winds">${uiIcon("wind", 12)} <strong>${escapeHtml(wp.maxWind || "N/A")}</strong></div>
                ${wp.gusts ? `<div class="wp-gusts">${uiIcon("tornado", 12)} Gusts: <strong>${escapeHtml(wp.gusts)}</strong></div>` : ""}
                <div class="wp-loc">${uiIcon("mapPin", 12)} ${wpLat.toFixed(2)}°N, ${wpLon.toFixed(2)}°W</div>
              </div>
            `,
              { autoPan: true }
            );

            wpMarker.bindTooltip(
              `<strong>${escapeHtml(stageTitle)}</strong><br>${uiIcon("calendar", 12)} ${escapeHtml(wp.timeLabel || wp.validTime || "")}<br>${uiIcon("wind", 12)} ${escapeHtml(wp.maxWind || "")}`,
              { sticky: true }
            );

            wpMarker.on("click", (e) => {
              L.DomEvent.stopPropagation(e);
            });
            layers.push(wpMarker);
          }
        }
      }

      // 6. True movement direction arrow & speed badge
      if (heading > 0 || speed > 0) {
        const rad = (heading * Math.PI) / 180;
        const arrowDistMiles = Math.max(35, Math.min(speed * 12, 110));
        const dLat = (arrowDistMiles * Math.cos(rad)) / 69.0;
        const dLon = (arrowDistMiles * Math.sin(rad)) / (69.0 * Math.cos((lat * Math.PI) / 180));
        const arrowTip = [lat + dLat, lon + dLon];

        const arrowIcon = L.divIcon({
          className: "tropical-movement-arrow-icon",
          html: `
            <div class="tropical-motion-badge" style="transform: rotate(${heading}deg);">
              ▲
            </div>
            <div class="tropical-motion-pill">
              ${uiIcon("compass", 12)} ${heading}° @ ${speed} mph
            </div>
          `,
          iconSize: [90, 26],
          iconAnchor: [45, 13]
        });

        for (const offset of lonOffsets) {
          const arrowLine = L.polyline(
            [
              [lat, lon + offset],
              [arrowTip[0], arrowTip[1] + offset]
            ],
            {
              color: getCssToken("--accent-cyan"),
              weight: 3,
              dashArray: "4, 4",
              opacity: 0.95
            }
          ).addTo(stormsGroup);
          layers.push(arrowLine);

          const arrowMarker = L.marker([arrowTip[0], arrowTip[1] + offset], {
            icon: arrowIcon,
            zIndexOffset: 910
          }).addTo(stormsGroup);
          layers.push(arrowMarker);
        }
      }

      // 7. Active cyclone eye marker
      const currentCatNum = isHu
        ? getHurricaneCategoryNumber({
            category: s.category,
            maxWind: `${winds} mph`,
            stage: "H"
          }) || "1"
        : "";
      const currentCatStyles = isHu ? getHurricaneCategoryStyles(currentCatNum) : null;

      const cycloneSymbolHtml = isHu
        ? `
          <div class="hurricane-pin-symbol" style="--cat-color: ${currentCatStyles.color};">
            <svg class="hurricane-arms-svg-mini" viewBox="0 0 16 16" width="20" height="20">
              <g class="hurricane-spinning-arms" style="transform-origin: 8px 7.5px; transform-box: view-box;">
                <path d="M6.999 2.6A5.5 5.5 0 0 1 15 7.5a.5.5 0 0 0 1 0 6.5 6.5 0 1 0-13 0 5 5 0 0 0 6.001 4.9A5.5 5.5 0 0 1 1 7.5a.5.5 0 0 0-1 0 6.5 6.5 0 1 0 13 0 5 5 0 0 0-6.001-4.9" fill="${currentCatStyles.color}"/>
              </g>
              <circle cx="8" cy="7.5" r="4.3" fill="var(--bg-slate-deep)" stroke="${currentCatStyles.color}" stroke-width="0.9"/>
              <text x="8" y="7.5" text-anchor="middle" dominant-baseline="central" font-size="5.2" font-weight="900" fill="var(--text-white)" stroke="rgba(0,0,0,0.5)" stroke-width="0.3" paint-order="stroke fill" font-family="system-ui, -apple-system, sans-serif">${escapeHtml(currentCatNum)}</text>
            </svg>
          </div>
        `
        : `<span class="cyclone-spin">${uiIcon("hurricane", 16)}</span>`;

      const stormIcon = L.divIcon({
        className: "tropical-storm-marker-icon",
        html: `
          <div class="tropical-storm-pin ${isHu ? "hurricane" : "ts"}">
            ${cycloneSymbolHtml}
            <span class="storm-name-text">${escapeHtml(s.name)}</span>
            <span class="storm-wind-tag">${winds} mph</span>
          </div>
        `,
        iconSize: [115, 32],
        iconAnchor: [57, 16]
      });

      for (const offset of lonOffsets) {
        const stormMarker = L.marker([lat, lon + offset], { icon: stormIcon, zIndexOffset: 920 }).addTo(stormsGroup);
        layers.push(stormMarker);
      }
    }

    tropicalLayerRegistry.set(stormKey, {
      signature: spec.signature,
      targetGroup: spec.targetGroup,
      layers,
      hazardKey: spec.hazardKey
    });
    changed = true;
  }

  // Model tracks load when storm data changes. They also refresh by themselves while a storm is active.
  namedStormCount = activeStormSigs.length;
  const stormsSig = activeStormSigs.join("|");
  if (typeof isLayerActive === "function" && isLayerActive("spaghetti")) {
    if (changed || lastSpaghettiStormsSignature !== stormsSig) {
      lastSpaghettiStormsSignature = stormsSig;
      fetchAndRenderSpaghettiModels();
    }
  }
}

/** Model tracks change a few times a day, so while a storm is active and the layer is on they're asked for again. */
function keepModelTracksFresh() {
  modelTracksRefresh ??= createManagedInterval(() => fetchAndRenderSpaghettiModels(), MODEL_TRACKS_REFRESH_MS, {
    shouldRun: () => namedStormCount > 0 && isLayerActive("spaghetti")
  });
  modelTracksRefresh.start();
}

function reportModelTracks(available) {
  if (available) {
    clearMapLayerStatus("spaghetti");
  } else {
    reportMapLayerStatus("spaghetti", { label: "Hurricane model tracks", statusText: "Unavailable" });
  }
}

export function stopSpaghettiModels() {
  modelTracksRefresh?.stop();
  clearMapLayerStatus("spaghetti");
}

export async function fetchAndRenderSpaghettiModels() {
  if (typeof L === "undefined") return;
  const spGroup = state.layerGroups.spaghetti;
  if (!spGroup) return;

  try {
    // Without a named storm there is nothing to ask for
    const data = namedStormCount > 0 ? await apiRequest("/api/storms/spaghetti", { logErrors: false }) : {};
    if (!data) return;
    const features = data?.features || [];
    if (namedStormCount > 0) {
      reportModelTracks(features.length > 0);
      keepModelTracksFresh();
    } else {
      stopSpaghettiModels();
    }
    const desired = new Map();

    if (Array.isArray(features)) {
      for (let i = 0; i < features.length; i++) {
        const feat = features[i];
        if (feat?.geometry?.type !== "LineString") continue;
        const props = feat.properties || {};
        const color = props.color || getCssToken("--accent-cyan");
        const model = props.model || "MODEL";
        const modelName = props.modelName || model;
        const stormName = props.stormName || "Storm";
        const key = `${stormName}|${model}|${props.stormId || i}`;
        const runAt = new Date(props.cycleTime);
        const runTime = Number.isNaN(runAt.getTime())
          ? "time unknown"
          : runAt.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
        const signature = JSON.stringify([color, model, modelName, stormName, runTime, feat.geometry]);
        desired.set(key, { feat, color, model, modelName, stormName, runTime, signature });
      }
    }

    // Remove stale spaghetti tracks
    for (const [key, entry] of Array.from(spaghettiLayerRegistry.entries())) {
      if (!desired.has(key) || entry.targetGroup !== spGroup) {
        if (entry.targetGroup && typeof entry.targetGroup.removeLayer === "function") {
          for (const layer of entry.layers) {
            entry.targetGroup.removeLayer(layer);
          }
        }
        spaghettiLayerRegistry.delete(key);
      }
    }

    const lonOffsets = [0, -360, 360];

    for (const [key, spec] of desired.entries()) {
      const existing = spaghettiLayerRegistry.get(key);
      if (existing && existing.signature === spec.signature && existing.targetGroup === spGroup) {
        continue;
      }

      if (existing) {
        if (existing.targetGroup && typeof existing.targetGroup.removeLayer === "function") {
          for (const layer of existing.layers) {
            existing.targetGroup.removeLayer(layer);
          }
        }
        spaghettiLayerRegistry.delete(key);
      }

      const layers = [];
      for (const offset of lonOffsets) {
        const shiftedGeom = cloneGeometryWithLonOffset(spec.feat.geometry, offset);
        const layer = L.geoJSON(shiftedGeom, {
          style: {
            color: spec.color,
            weight: 2.2,
            opacity: 0.85,
            dashArray: "4, 4"
          }
        }).addTo(spGroup);

        layer.bindTooltip(
          `<strong>${uiIcon("waypoints", 12)} ${escapeHtml(spec.modelName)}</strong> &bull; ${escapeHtml(spec.stormName)}<br><span style="font-size: var(--font-size-xs); color: var(--text-muted);">Run ${escapeHtml(spec.runTime)} &bull; National Hurricane Center</span>`,
          { sticky: true }
        );
        layers.push(layer);
      }

      spaghettiLayerRegistry.set(key, {
        signature: spec.signature,
        targetGroup: spGroup,
        layers
      });
    }
  } catch (err) {
    console.warn("Failed to load hurricane model tracks:", err);
    reportModelTracks(spaghettiLayerRegistry.size > 0);
    keepModelTracksFresh();
  }
}

registerTropicalModule({
  focusTropicalSystem,
  renderTropicalOnMap,
  fetchAndRenderSpaghettiModels,
  stopSpaghettiModels,
  resetTropicalLayerRegistry
});

if (typeof window !== "undefined") {
  window.focusTropicalSystem = focusTropicalSystem;
  window.renderTropicalOnMap = renderTropicalOnMap;
  window.fetchAndRenderSpaghettiModels = fetchAndRenderSpaghettiModels;
  window.stopSpaghettiModels = stopSpaghettiModels;
}
