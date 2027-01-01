// web/src/alerts/alerts.js
// Active hazard alerts polling, sidebar cards, feed diagnostics, SitRep emails & modals

import { state } from "../core/state.js";
import { renderIcon } from "../core/icons.js";
import {
  escapeHtml,
  sanitizeHttpUrl,
  showToast,
  showCopyTextDialog,
  formatAbbreviatedTimeWindow,
  formatTimeWithZone,
  formatDateTimeWithZone,
  getDegradedFeedSummary
} from "../core/utils.js";
import {
  parseTropicalDisturbanceProbabilities,
  truncateTropicalSummary,
  sanitizeTropicalDomKey
} from "../core/tropical_format.js";
import { apiRequest, formatApiError } from "../core/api.js";
import { renderInlineError } from "../core/errorBanner.js";
import { logDiagnostic } from "../core/diagnostics.js";
import { openModal, closeModal } from "../core/modal.js";
import { clearFieldError, clearFormErrors, setFieldError } from "../core/formValidation.js";
import { isAlertDisabledOnMap, isTropicalDisabledOnMap } from "../map/map.js";
import { focusAlert, handleMapPointClick, renderHazardPolygons } from "../map/polygons.js";
import { renderFacilityMarkers } from "../map/facilities.js";
import { loadTropicalModule, getLoadedTropicalModule } from "../core/lazy.js";
import { getAlertTierInfo as getSharedAlertTierInfo } from "../core/alert_tiers.js";
import { renderTelemetrySectionsHtml } from "./telemetry.js";

import { inlineCanonicalCssTokens } from "../core/theme-tokens.js";

let lastAlertsEtag = null;
let lastAlertsUserKey = null;

export function resetAlertsEtag() {
  lastAlertsEtag = null;
  lastAlertsUserKey = null;
  lastPollFailed = false;
}

let lastAlertsFingerprint = null;
let lastTropicalFingerprint = null;
let lastResolutionsFingerprint = null;
let lastFeedStatusSignature = null;
let lastFeedDegradedSignature = null;
let lastPollFailed = false;

export function resetAlertRenderState() {
  lastAlertsFingerprint = null;
  lastTropicalFingerprint = null;
  lastResolutionsFingerprint = null;
  lastFeedStatusSignature = null;
  lastFeedDegradedSignature = null;
  lastPollFailed = false;
  lastFacilitySelectSignature = null;
}

function computeResolutionsFingerprint(resolutions) {
  if (!Array.isArray(resolutions) || resolutions.length === 0) return "[]";
  return resolutions
    .map(
      (r) =>
        `${r?.id ?? ""}\x1f${r?.event ?? ""}\x1f${r?.resolutionType ?? ""}\x1f${r?.resolvedAt ?? ""}\x1f${r?.areaDesc ?? ""}\x1f${Array.isArray(r?.affectedFacilityIds) ? r.affectedFacilityIds.join(",") : ""}`
    )
    .join("\x1e");
}

function getTornadoVerificationInfo(alert) {
  if (!alert) return null;
  const telem = alert.telemetry || {};
  const damageThreat = String(telem.damageThreat || "").toUpperCase();
  const eventStr = String(alert.event || "").toLowerCase();
  const headlineStr = String(alert.headline || "").toLowerCase();
  const isTornadoEvent = eventStr.includes("tornado");
  if (
    (isTornadoEvent && damageThreat === "CATASTROPHIC") ||
    eventStr.includes("tornado emergency") ||
    headlineStr.includes("tornado emergency")
  ) {
    return {
      tier: "emergency",
      label: "TORNADO EMERGENCY",
      shortLabel: "TORNADO EMERGENCY",
      cls: "is-verified",
      tagCls: "is-extreme"
    };
  }
  if (telem.tornadoClassification === "Verified") {
    return {
      tier: "verified",
      label: "VERIFIED: SPOTTED ON GROUND",
      shortLabel: "VERIFIED: Spotted on Ground",
      cls: "is-verified",
      tagCls: "is-extreme"
    };
  }
  if (telem.tornadoClassification === "Radar") {
    return {
      tier: "radar",
      label: "RADAR: ROTATION INDICATED",
      shortLabel: "RADAR: Rotation Indicated",
      cls: "is-radar",
      tagCls: "is-urgent"
    };
  }
  return null;
}

function stableJson(value) {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return String(Date.now());
  }
}

function formatCoord(pt) {
  if (!Array.isArray(pt) || pt.length < 2) return "";
  return `${pt[0]},${pt[1]}`;
}

function summarizeCoordSequence(coords) {
  if (!Array.isArray(coords)) return "0";
  const n = coords.length;
  if (n === 0) return "0";
  const first = formatCoord(coords[0]);
  if (n === 1) return `1:${first}`;
  const mid = formatCoord(coords[n >> 1]);
  const last = formatCoord(coords[n - 1]);
  return `${n}:${first}|${mid}|${last}`;
}

function summarizePolygonRings(rings) {
  if (!Array.isArray(rings)) return "0";
  const ringCount = rings.length;
  if (ringCount === 0) return "0";
  if (ringCount === 1) return `1:${summarizeCoordSequence(rings[0])}`;
  return `${ringCount}:${summarizeCoordSequence(rings[0])}|${summarizeCoordSequence(rings[ringCount >> 1])}|${summarizeCoordSequence(rings[ringCount - 1])}`;
}

export function summarizeGeometry(geom, depth = 0) {
  if (!geom || typeof geom !== "object" || !geom.type) return "";
  const type = String(geom.type);
  const bbox = Array.isArray(geom.bbox) ? `|b:${geom.bbox.join(",")}` : "";
  const coords = geom.coordinates;

  if (type === "Point") {
    return `Point:${formatCoord(coords)}${bbox}`;
  }
  if (type === "MultiPoint" || type === "LineString") {
    return `${type}:${summarizeCoordSequence(coords)}${bbox}`;
  }
  if (type === "MultiLineString") {
    if (!Array.isArray(coords) || coords.length === 0) return `MultiLineString:0${bbox}`;
    const count = coords.length;
    if (count === 1) return `MultiLineString:1:${summarizeCoordSequence(coords[0])}${bbox}`;
    return `MultiLineString:${count}:${summarizeCoordSequence(coords[0])}|${summarizeCoordSequence(coords[count >> 1])}|${summarizeCoordSequence(coords[count - 1])}${bbox}`;
  }
  if (type === "Polygon") {
    return `Polygon:${summarizePolygonRings(coords)}${bbox}`;
  }
  if (type === "MultiPolygon") {
    if (!Array.isArray(coords) || coords.length === 0) return `MultiPolygon:0${bbox}`;
    const polyCount = coords.length;
    if (polyCount === 1) return `MultiPolygon:1:${summarizePolygonRings(coords[0])}${bbox}`;
    return `MultiPolygon:${polyCount}:${summarizePolygonRings(coords[0])}|${summarizePolygonRings(coords[polyCount >> 1])}|${summarizePolygonRings(coords[polyCount - 1])}${bbox}`;
  }
  if (type === "GeometryCollection") {
    const geoms = geom.geometries;
    if (!Array.isArray(geoms) || geoms.length === 0) return `GeometryCollection:0${bbox}`;
    const count = geoms.length;
    if (depth >= 4) return `GeometryCollection:${count}${bbox}`;
    if (count === 1) return `GeometryCollection:1:${summarizeGeometry(geoms[0], depth + 1)}${bbox}`;
    return `GeometryCollection:${count}:${summarizeGeometry(geoms[0], depth + 1)}|${summarizeGeometry(geoms[count >> 1], depth + 1)}|${summarizeGeometry(geoms[count - 1], depth + 1)}${bbox}`;
  }
  return `${type}:${Array.isArray(coords) ? coords.length : 0}${bbox}`;
}

export function computeAlertsFingerprint(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) return "[]";
  const parts = new Array(alerts.length);
  for (let i = 0; i < alerts.length; i++) {
    const a = alerts[i];
    if (!a) {
      parts[i] = "";
      continue;
    }
    const refs = Array.isArray(a.referencedIds) && a.referencedIds.length > 0 ? a.referencedIds.join(",") : "";
    const facs =
      Array.isArray(a.affectedFacilityIds) && a.affectedFacilityIds.length > 0 ? a.affectedFacilityIds.join(",") : "";
    const telem = a.telemetry != null ? stableJson(a.telemetry) : "";
    const geom = summarizeGeometry(a.geometry);
    parts[i] =
      `${a.id ?? ""}\x1f${a.rawId ?? ""}\x1f${a.eventKey ?? ""}\x1f${a.productId ?? ""}\x1f${a.seriesKey ?? ""}\x1f${refs}` +
      `\x1f${a.source ?? ""}\x1f${a.sourceFeed ?? ""}\x1f${a.event ?? ""}\x1f${a.severity ?? ""}\x1f${a.certainty ?? ""}\x1f${a.urgency ?? ""}` +
      `\x1f${a.headline ?? ""}\x1f${a.areaDesc ?? ""}\x1f${a.effective ?? ""}\x1f${a.onset ?? ""}\x1f${a.sent ?? ""}\x1f${a.time ?? ""}` +
      `\x1f${a.issued ?? ""}\x1f${a.updated ?? ""}\x1f${a.expires ?? ""}\x1f${a.ends ?? ""}` +
      `\x1f${a.isBasinWide ?? ""}\x1f${a.feedStale ?? ""}\x1f${a.feedUnreachableMins ?? ""}` +
      `\x1f${a.magnitude ?? ""}\x1f${a.place ?? ""}\x1f${a.depthKm ?? ""}` +
      `\x1f${facs}\x1f${telem}\x1f${geom}`;
  }
  return parts.join("\x1e");
}

function summarizePointSample(pt) {
  if (!pt || typeof pt !== "object") return "";
  return `${pt.lat ?? ""},${pt.lon ?? ""},${pt.time ?? pt.validTime ?? ""},${pt.stage ?? ""},${pt.category ?? ""},${pt.maxWind ?? pt.wind ?? ""},${pt.pressure ?? ""}`;
}

function summarizePointList(points) {
  if (!Array.isArray(points) || points.length === 0) return "0";
  const n = points.length;
  if (n === 1) return `1:${summarizePointSample(points[0])}`;
  return `${n}:${summarizePointSample(points[0])}|${summarizePointSample(points[n - 1])}`;
}

function summarizeWindRadii(windRadii) {
  if (!windRadii) return "";
  if (Array.isArray(windRadii)) {
    if (windRadii.length === 0) return "";
    const out = new Array(windRadii.length);
    for (let i = 0; i < windRadii.length; i++) {
      const wr = windRadii[i];
      out[i] = wr ? `${wr.speedKts ?? ""}:${summarizeGeometry(wr.geometry)}` : "";
    }
    return out.join(";");
  }
  return summarizeGeometry(windRadii);
}

export function computeTropicalFingerprint(storms) {
  if (!Array.isArray(storms) || storms.length === 0) return "[]";
  const parts = new Array(storms.length);
  for (let i = 0; i < storms.length; i++) {
    const s = storms[i];
    if (!s) {
      parts[i] = "";
      continue;
    }
    const lat = s.position?.lat ?? s.lat ?? "";
    const lon = s.position?.lon ?? s.lon ?? "";
    const investCenter = s.investCenter ? `${s.investCenter.lat ?? ""},${s.investCenter.lon ?? ""}` : "";
    parts[i] =
      `${s.isDisturbance ? 1 : 0}\x1f${s.id ?? ""}\x1f${s.name ?? ""}\x1f${s.displayName ?? ""}\x1f${s.disturbanceNumber ?? ""}` +
      `\x1f${s.basin ?? ""}\x1f${s.category ?? ""}\x1f${lat}\x1f${lon}\x1f${investCenter}` +
      `\x1f${s.intensityMph ?? ""}\x1f${s.speedMph ?? ""}\x1f${s.headingDeg ?? ""}` +
      `\x1f${s.genesisPercent48h ?? ""}\x1f${s.genesisPercent7d ?? ""}\x1f${s.genesisPercent ?? ""}\x1f${s.prob48h ?? ""}\x1f${s.prob7d ?? ""}` +
      `\x1f${s.summary ?? ""}\x1f${s.advisoryUrl ?? ""}\x1f${s.updated ?? ""}\x1f${s.advisoryNumber ?? ""}` +
      `\x1f${summarizePointList(s.waypoints)}\x1f${summarizePointList(s.pastPoints)}` +
      `\x1f${summarizeGeometry(s.geometry)}\x1f${summarizeGeometry(s.coneGeometry)}` +
      `\x1f${summarizeGeometry(s.trackLine)}\x1f${summarizeGeometry(s.pastTrackLine)}\x1f${summarizeWindRadii(s.windRadii)}`;
  }
  return parts.join("\x1e");
}

function computeFeedStatusSignature(feedStatus) {
  if (!feedStatus?.feeds) return "standby";
  const feedEntries = Object.entries(feedStatus.feeds);
  const total = feedEntries.length;
  const healthy = feedEntries.filter(([, s]) => s.ok).length;
  const staleEntries = feedEntries.filter(([, s]) => s.isStale || s.status === "stale");
  if (staleEntries.length > 0) {
    const staleNames = staleEntries.map(([k]) => k.toUpperCase()).join(", ");
    const maxMins = Math.max(...staleEntries.map(([, s]) => s.unreachableMins || 20));
    return `stale:${staleNames}:${maxMins}`;
  }
  const degradedEntries = feedEntries.filter(([, s]) => !s.ok);
  if (degradedEntries.length > 0) {
    const degradedNames = degradedEntries.map(([k]) => k.toUpperCase()).join(", ");
    const maxMins = Math.max(...degradedEntries.map(([, s]) => s.unreachableMins || 0));
    return `degraded:${healthy}/${total}:${degradedNames}:${maxMins}`;
  }
  return `ok:${healthy}/${total}`;
}

let loadActiveAlertsInFlight = null;

export async function loadActiveAlerts(options = {}) {
  if (loadActiveAlertsInFlight) return loadActiveAlertsInFlight;

  loadActiveAlertsInFlight = (async () => {
    try {
      const userKey = `${state.currentUser?.uid || ""}:${state.authToken || ""}`;
      if (lastAlertsUserKey !== null && lastAlertsUserKey !== userKey) {
        lastAlertsEtag = null;
      }
      lastAlertsUserKey = userKey;

      const headers = {};
      if (lastAlertsEtag) {
        headers["If-None-Match"] = lastAlertsEtag;
      }

      const res = await apiRequest("/api/alerts", {
        headers,
        responseType: "raw",
        acceptedStatuses: [304]
      });
      if (res.status === 304) {
        const etag = res.headers?.get?.("ETag");
        if (etag) lastAlertsEtag = etag;
        if (lastPollFailed) {
          lastPollFailed = false;
          renderFeedStatusBar(state.currentFeedStatus);
          renderAlertSidebar(state.currentAlerts);
        }
        return;
      }
      lastPollFailed = false;
      const etag = res.headers?.get?.("ETag");
      lastAlertsEtag = etag || null;

      const alertData = await res.json();
      if (options?.beforeRender) {
        await Promise.resolve(options.beforeRender).catch(() => {});
      }
      const { alerts, tropicalStorms, feedStatus, recentResolutions, lastLoopCpuMs, lastLoopTotalMs } = alertData || {};
      if (lastLoopCpuMs !== undefined && typeof window.updateFooterTelemetry === "function") {
        window.updateFooterTelemetry({ runtimeMs: lastLoopCpuMs, loopTotalMs: lastLoopTotalMs });
      }
      const now = Date.now();
      const activeAlerts = (alerts || []).filter((a) => !a.expires || new Date(a.expires).getTime() > now);
      const activeTropicalStorms = tropicalStorms || [];

      state.currentFeedStatus = feedStatus || null;

      const activeResolutions = Array.isArray(recentResolutions) ? recentResolutions : [];
      if (activeResolutions.length > 0) {
        if (!window._loggedResolutionIds) window._loggedResolutionIds = new Set();
        for (const r of activeResolutions) {
          const key = `${r.id}_${r.resolvedAt}`;
          if (!window._loggedResolutionIds.has(key)) {
            window._loggedResolutionIds.add(key);
            const isCancelled = r.resolutionType === "cancelled";
            const tag = isCancelled ? "Cancelled Early by Issuing Agency" : "Scheduled Expiration";
            logDiagnostic(
              "info",
              "ALL-CLEAR",
              `[${isCancelled ? "CANCELLED" : "EXPIRED"}] ${r.event} for ${r.areaDesc || "facilities"} ended (${tag}).`
            );
          }
        }
      }

      const alertsFingerprint = computeAlertsFingerprint(activeAlerts);
      const tropicalFingerprint = computeTropicalFingerprint(activeTropicalStorms);
      const resolutionsFingerprint = computeResolutionsFingerprint(activeResolutions);
      const feedDegradedSignature = getDegradedFeedSummary(state.currentFeedStatus).signature;
      const alertsChanged = alertsFingerprint !== lastAlertsFingerprint;
      const tropicalChanged = tropicalFingerprint !== lastTropicalFingerprint;
      const resolutionsChanged = resolutionsFingerprint !== lastResolutionsFingerprint;
      const feedDegradedChanged = feedDegradedSignature !== lastFeedDegradedSignature;

      renderFeedStatusBar(feedStatus);

      if (resolutionsChanged) {
        lastResolutionsFingerprint = resolutionsFingerprint;
        state.currentRecentResolutions = activeResolutions;
        renderRecentResolutions(state.currentRecentResolutions);
      }

      if (!alertsChanged && !tropicalChanged && !feedDegradedChanged) {
        return;
      }

      lastFeedDegradedSignature = feedDegradedSignature;
      if (alertsChanged) {
        lastAlertsFingerprint = alertsFingerprint;
        state.currentAlerts = activeAlerts;
      }
      if (tropicalChanged) {
        lastTropicalFingerprint = tropicalFingerprint;
        state.currentTropicalStorms = activeTropicalStorms;
      }

      renderAlertSidebar(state.currentAlerts);

      if (alertsChanged) {
        renderHazardPolygons(state.currentAlerts);
      }
      if ((alertsChanged || feedDegradedChanged) && state.currentFacilities && state.currentFacilities.length > 0) {
        renderFacilityMarkers();
      }

      if (tropicalChanged) {
        const hasActiveTropical = Array.isArray(state.currentTropicalStorms) && state.currentTropicalStorms.length > 0;
        const loadedTropical = getLoadedTropicalModule();
        if (loadedTropical && typeof loadedTropical.renderTropicalOnMap === "function") {
          loadedTropical.renderTropicalOnMap(state.currentTropicalStorms);
        } else if (hasActiveTropical) {
          loadTropicalModule({ silent: true }).then((mod) => {
            if (mod && typeof mod.renderTropicalOnMap === "function") {
              mod.renderTropicalOnMap(state.currentTropicalStorms);
            }
          });
        }
      }
    } catch (err) {
      lastPollFailed = true;
      console.error("Failed to load alerts:", err);
      if (err?.status === 401) {
        renderStaleFeedStatus("auth_expired");
        logDiagnostic("error", "ALERTS", "Alert feed poll failed (HTTP 401): session expired or unauthorized.");
      } else if (err?.status === 403) {
        renderStaleFeedStatus("forbidden");
        logDiagnostic("error", "ALERTS", "Alert feed poll forbidden (HTTP 403): access denied.");
      } else if (err?.status) {
        renderStaleFeedStatus("server_error", `HTTP ${err.status}`);
        logDiagnostic(
          "error",
          "ALERTS",
          `Alert feed poll failed (HTTP ${err.status}): displaying last known alerts as stale.`
        );
      } else {
        renderStaleFeedStatus("network_error", err?.message || "Network error");
        logDiagnostic(
          "error",
          "ALERTS",
          `Alert feed poll network error: ${err?.message || err}. Displaying last known alerts as stale.`
        );
      }
      if (!state.currentAlerts || state.currentAlerts.length === 0) {
        const listEl = document.getElementById("alert-list");
        if (listEl) {
          renderInlineError(listEl, {
            title: "Could not load active alerts",
            error: err,
            variant: "block",
            onRetry: loadActiveAlerts
          });
        }
      }
    } finally {
      loadActiveAlertsInFlight = null;
    }
  })();

  return loadActiveAlertsInFlight;
}

export function renderStaleFeedStatus(kind, detail = "") {
  const el = document.getElementById("feed-status-bar");
  if (!el) return;
  lastFeedStatusSignature = null;

  if (kind === "auth_expired") {
    if (el.dataset) el.dataset.feedState = "auth-expired";
    el.innerHTML = `<span class="feed-status-icon" style="color: var(--accent-red-light);">${renderIcon("alertTriangle", { size: 13 })}</span> <span style="color: var(--urgency-extreme-soft-fg); font-weight: 600;">Session expired — live updates paused</span> • <button type="button" class="btn-link-reset" data-click-action="showLoginModal" data-action-arg="Your session has expired. Please sign in again to resume live hazard updates.">Sign in to resume</button>`;
    return;
  }

  if (kind === "forbidden") {
    if (el.dataset) el.dataset.feedState = "forbidden";
    el.innerHTML = `<span class="feed-status-icon" style="color: var(--accent-red-light);">${renderIcon("ban", { size: 13 })}</span> <span style="color: var(--urgency-extreme-soft-fg); font-weight: 600;">Access denied (HTTP 403) — feed stale</span> • Showing last known alerts <button type="button" class="btn-link-reset feed-status-details-btn" data-click-action="showFeedDiagnosticsModal">(details)</button>`;
    return;
  }

  if (kind === "network_error") {
    if (el.dataset) el.dataset.feedState = "stale";
    el.innerHTML = `<span class="feed-status-icon" style="color: var(--accent-yellow, var(--accent-amber));">${renderIcon("alertTriangle", { size: 13 })}</span> <span style="color: var(--accent-amber-light); font-weight: 600;">Feed stale (Connection lost)</span> • Showing last known alerts <button type="button" class="btn-link-reset feed-status-details-btn" data-click-action="showFeedDiagnosticsModal">(details)</button>`;
    return;
  }

  if (el.dataset) el.dataset.feedState = "stale";
  const reasonLabel = detail ? escapeHtml(detail) : "Server error";
  el.innerHTML = `<span class="feed-status-icon" style="color: var(--accent-yellow, var(--accent-amber));">${renderIcon("alertTriangle", { size: 13 })}</span> <span style="color: var(--accent-amber-light); font-weight: 600;">Feed stale (${reasonLabel})</span> • Showing last known alerts <button type="button" class="btn-link-reset feed-status-details-btn" data-click-action="showFeedDiagnosticsModal">(details)</button>`;
}

export function renderFeedStatusBar(feedStatus) {
  const el = document.getElementById("feed-status-bar");
  if (!el) return;
  const sig = computeFeedStatusSignature(feedStatus);

  if (!feedStatus?.feeds) {
    if (el.dataset) el.dataset.feedState = "ok";
    if (lastFeedStatusSignature !== sig || !el.textContent) {
      el.innerHTML = `<button type="button" class="btn-reset feed-status-trigger" data-click-action="showFeedDiagnosticsModal" title="Click to view feed telemetry diagnostics"><span class="feed-status-icon">${renderIcon("check", { size: 12 })}</span> Feeds standby • Polling every 5m</button>`;
      lastFeedStatusSignature = sig;
    }
    return;
  }
  const feedEntries = Object.entries(feedStatus.feeds);
  const total = feedEntries.length;
  const healthy = feedEntries.filter(([, s]) => s.ok).length;
  const timeDiffMins = feedStatus.lastRun
    ? Math.round((Date.now() - new Date(feedStatus.lastRun).getTime()) / 60000)
    : 0;
  const timeLabel = timeDiffMins <= 1 ? "just now" : `${timeDiffMins}m ago`;

  const staleEntries = feedEntries.filter(([, s]) => s.isStale || s.status === "stale");
  if (staleEntries.length > 0) {
    if (el.dataset) el.dataset.feedState = "stale";
    if (lastFeedStatusSignature !== sig) {
      const staleNames = staleEntries.map(([k]) => k.toUpperCase()).join(", ");
      const maxMins = Math.max(...staleEntries.map(([, s]) => s.unreachableMins || 20));
      el.innerHTML = `<span class="feed-status-icon" style="color: var(--accent-red-light);">${renderIcon("alertTriangle", { size: 13 })}</span> <span style="color: var(--urgency-extreme-soft-fg); font-weight: 600;">${escapeHtml(staleNames)} unreachable (${maxMins}m)</span> • Showing cached alerts <button type="button" class="btn-link-reset feed-status-details-btn" data-click-action="showFeedDiagnosticsModal">(details)</button>`;
      lastFeedStatusSignature = sig;
    }
    return;
  }

  const degradedEntries = feedEntries.filter(([, s]) => !s.ok);
  const syncTimeEl = el.querySelector
    ? el.querySelector("#feed-status-sync-time")
    : document.getElementById("feed-status-sync-time");

  if (degradedEntries.length > 0) {
    if (el.dataset) el.dataset.feedState = "degraded";
    if (lastFeedStatusSignature === sig && syncTimeEl) {
      if (syncTimeEl.textContent !== timeLabel) {
        syncTimeEl.textContent = timeLabel;
      }
      return;
    }
    const degradedNames = degradedEntries.map(([k]) => k.toUpperCase()).join(", ");
    const maxMins = Math.max(...degradedEntries.map(([, s]) => s.unreachableMins || 0));
    const durationSuffix = maxMins > 0 ? ` (${maxMins}m)` : "";
    el.innerHTML = `<span class="feed-status-icon" style="color: var(--accent-yellow, var(--accent-amber));">${renderIcon("alertTriangle", { size: 13 })}</span> <span style="color: var(--accent-amber-light); font-weight: 600;">${healthy}/${total} feeds active • ${escapeHtml(degradedNames)} degraded${durationSuffix}</span> • Synced <span id="feed-status-sync-time">${timeLabel}</span> <button type="button" class="btn-link-reset feed-status-details-btn" data-click-action="showFeedDiagnosticsModal">(details)</button>`;
    lastFeedStatusSignature = sig;
    return;
  }

  if (lastFeedStatusSignature === sig && syncTimeEl) {
    if (syncTimeEl.textContent !== timeLabel) {
      syncTimeEl.textContent = timeLabel;
    }
    return;
  }

  if (el.dataset) el.dataset.feedState = "ok";
  el.innerHTML = `<span style="color: var(--accent-green);">●</span> ${healthy}/${total} feeds active • Synced <span id="feed-status-sync-time">${timeLabel}</span> <button type="button" class="btn-link-reset feed-status-details-btn" data-click-action="showFeedDiagnosticsModal">(details)</button>`;
  lastFeedStatusSignature = sig;
}

let feedDiagForcePollInFlight = false;
let feedDiagFeedback = null;

function isAdminOperator() {
  const user = state.currentUser;
  if (!user) return false;
  const role = String(user.role || "").toLowerCase();
  return role === "admin" || Boolean(user.isSysAdmin) || user.uid === "system_admin";
}

function syncFeedDiagnosticsAdminControls() {
  if (typeof document === "undefined") return;
  const isAdmin = isAdminOperator();
  const settingsBtn = document.getElementById("btn-feed-diag-settings");
  const pollBtn = document.getElementById("btn-feed-diag-force-poll");
  const pollLabel = document.getElementById("btn-feed-diag-force-poll-label");

  if (settingsBtn) {
    if (settingsBtn.style) settingsBtn.style.display = isAdmin ? "" : "none";
    settingsBtn.hidden = !isAdmin;
  }
  if (pollBtn) {
    if (pollBtn.style) pollBtn.style.display = isAdmin ? "" : "none";
    pollBtn.hidden = !isAdmin;
    pollBtn.disabled = !isAdmin || feedDiagForcePollInFlight;
    pollBtn.classList?.toggle?.("is-polling", feedDiagForcePollInFlight);
    if (typeof pollBtn.setAttribute === "function") {
      pollBtn.setAttribute("aria-busy", feedDiagForcePollInFlight ? "true" : "false");
    }
  }
  if (pollLabel) {
    pollLabel.textContent = feedDiagForcePollInFlight ? "Polling…" : "Force Poll Now";
  }
}

function renderFeedDiagnosticsFeedbackHtml() {
  if (!feedDiagFeedback?.message) return "";
  const isError = feedDiagFeedback.type === "error";
  const cls = isError ? "feed-diag-feedback is-error" : "feed-diag-feedback is-success";
  const role = isError ? "alert" : "status";
  return `<div id="feed-diag-feedback" class="${cls}" role="${role}" aria-live="polite">${escapeHtml(feedDiagFeedback.message)}</div>`;
}

function renderFeedDiagnosticsContent() {
  const content = document.getElementById("feed-diagnostics-content");
  if (!content) return;

  const FEED_LABELS = {
    nws: "NOAA National Weather Service (Active Hazards)",
    usgs: "USGS Earthquake Hazards Program (GMPE)",
    nhc: "NOAA National Hurricane Center (Cyclones)",
    nifc: "National Interagency Fire Center (Perimeters)",
    spc: "NOAA Storm Prediction Center (Day 1-3 Convective)",
    airnow: "EPA AirNow (Air Quality AQI Index)",
    space: "NOAA Space Weather Prediction Center (K-index)",
    ipaws: "FEMA IPAWS-OPEN (Civil Emergency Declarations)",
    wpc: "NOAA Weather Prediction Center (Excessive Rainfall)",
    tsunami: "NOAA / USGS Tsunami Warning Centers (NTWC & PTWC)"
  };

  const feedbackHtml = renderFeedDiagnosticsFeedbackHtml();

  if (!state.currentFeedStatus?.feeds) {
    content.innerHTML = `${feedbackHtml}<p style="color: var(--text-dim);">No feed telemetry available yet. Feeds update every 5 minutes.</p>`;
    return;
  }

  const feeds = state.currentFeedStatus.feeds;
  const lastRunStr = state.currentFeedStatus.lastRun
    ? new Date(state.currentFeedStatus.lastRun).toLocaleString()
    : "Recently";

  const entries = Object.entries(FEED_LABELS);
  let activeCount = 0;
  let staleCount = 0;
  let degradedCount = 0;

  let rowsHtml = "";
  for (const [key, label] of entries) {
    const info = feeds[key];
    const isOk = info?.ok === true;
    const count = info?.count ?? 0;
    const isStale = !isOk && Boolean(info?.isStale || info?.status === "stale");
    if (isOk) {
      activeCount++;
    } else if (isStale) {
      staleCount++;
    } else {
      degradedCount++;
    }

    const unreachableMins = typeof info?.unreachableMins === "number" ? info.unreachableMins : null;
    const durationTag = unreachableMins !== null ? ` (${unreachableMins}m)` : "";
    const statusPill = isOk
      ? `<span class="feed-diag-status-pill is-active">Active</span>`
      : isStale
        ? `<span class="feed-diag-status-pill is-stale">Stale${durationTag}</span>`
        : `<span class="feed-diag-status-pill is-degraded">Degraded${durationTag}</span>`;
    let notes = "Operational";
    if (!isOk) {
      const errText = info?.error ? escapeHtml(info.error) : "Unreachable";
      notes = unreachableMins !== null ? `Unreachable ${unreachableMins}m — ${errText}` : errText;
    }
    const notesStyle = !isOk
      ? isStale
        ? "font-size: var(--font-size-xs); color: var(--urgency-extreme-soft-fg);"
        : "font-size: var(--font-size-xs); color: var(--accent-amber-light, var(--accent-yellow));"
      : "font-size: var(--font-size-xs); color: var(--text-dim);";

    rowsHtml += `
      <tr>
        <td><strong>${escapeHtml(label)}</strong></td>
        <td>${statusPill}</td>
        <td class="col-num">${count}</td>
        <td style="${notesStyle}">${notes}</td>
      </tr>
    `;
  }

  const issues = [];
  if (staleCount > 0) issues.push(`${staleCount} stale`);
  if (degradedCount > 0) issues.push(`${degradedCount} degraded`);
  const summaryText = `${activeCount}/${entries.length} feeds operational${issues.length > 0 ? ` • ${issues.join(", ")}` : ""}`;

  content.innerHTML = `
    ${feedbackHtml}
    <div class="feed-telemetry-meta">
      <span>Last Scheduled Sweep: <strong>${escapeHtml(lastRunStr)}</strong></span>
      <span>${escapeHtml(summaryText)}</span>
    </div>
    <table class="feed-telemetry-table">
      <caption class="sr-only">Operational Hazard Feed Telemetry</caption>
      <thead>
        <tr>
          <th scope="col">Data Source &amp; Feed</th>
          <th scope="col">Status</th>
          <th scope="col" class="col-num">Items Active</th>
          <th scope="col">Telemetry Notes</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;
}

export function showFeedDiagnosticsModal() {
  const modal = document.getElementById("modal-feed-diagnostics");
  const content = document.getElementById("feed-diagnostics-content");
  if (!modal || !content) return;

  if (!feedDiagForcePollInFlight) {
    feedDiagFeedback = null;
  }
  syncFeedDiagnosticsAdminControls();
  renderFeedDiagnosticsContent();
  openModal(modal);
}

export async function forcePollFeedsFromDiagnostics() {
  if (!isAdminOperator() || feedDiagForcePollInFlight) return false;
  feedDiagForcePollInFlight = true;
  feedDiagFeedback = null;
  syncFeedDiagnosticsAdminControls();
  renderFeedDiagnosticsContent();

  try {
    const res = await apiRequest("/api/admin/feeds/poll", { method: "POST" });
    if (res?.feedStatus) {
      state.currentFeedStatus = res.feedStatus;
      renderFeedStatusBar(state.currentFeedStatus);
    }
    resetAlertsEtag();
    try {
      await loadActiveAlerts();
    } catch {
      // Keep refreshed feed status even if alerts list refresh fails
    }
    const active = state.currentFeedStatus?.activeFeeds;
    const total = state.currentFeedStatus?.totalFeeds;
    const summary =
      typeof active === "number" && typeof total === "number"
        ? `Force poll complete — ${active}/${total} feeds operational.`
        : "Force poll complete — feed telemetry refreshed.";
    feedDiagFeedback = { type: "success", message: summary };
    showToast(summary);
    return true;
  } catch (err) {
    const retryAfter = Number(err?.details?.retryAfter);
    const msg =
      err?.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0
        ? err?.details?.error === "sweep_in_progress"
          ? `A feed check is running or about to start. Try again in ${retryAfter}s.`
          : `Rate limited — please wait ${retryAfter}s before forcing another feed poll.`
        : formatApiError(err, "Failed to force-poll feeds.");
    feedDiagFeedback = { type: "error", message: msg };
    showToast(msg, "error");
    return false;
  } finally {
    feedDiagForcePollInFlight = false;
    syncFeedDiagnosticsAdminControls();
    renderFeedDiagnosticsContent();
  }
}

export function openFeedSettingsFromDiagnostics() {
  if (!isAdminOperator()) return false;
  closeFeedDiagnosticsModal();
  if (typeof window !== "undefined" && typeof window.activateTab === "function") {
    window.activateTab("view-settings", true, { settingsTab: "feeds" });
    return true;
  }
  return false;
}

export function closeFeedDiagnosticsModal() {
  closeModal("modal-feed-diagnostics");
}

const SEVERITY_PRIORITY = {
  extreme: 0,
  severe: 1,
  moderate: 2,
  minor: 3,
  unknown: 4
};

const VALID_SEVERITY_FILTERS = new Set(["all", "extreme", "severe", "moderate", "minor"]);
let lastFacilitySelectSignature = null;

export function getSeverityRank(severity) {
  const key = String(severity || "unknown")
    .trim()
    .toLowerCase();
  return Object.hasOwn(SEVERITY_PRIORITY, key) ? SEVERITY_PRIORITY[key] : 4;
}

function getEffectiveTimestampMs(alert) {
  const raw = alert?.effective || alert?.onset || alert?.sent || alert?.updated || "";
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function sortAlertsBySeverity(alerts) {
  return [...(alerts || [])].sort((a, b) => {
    const rankDiff = getSeverityRank(a?.severity) - getSeverityRank(b?.severity);
    if (rankDiff !== 0) return rankDiff;
    return getEffectiveTimestampMs(b) - getEffectiveTimestampMs(a);
  });
}

function getTropicalSeverityKey(system) {
  if (!system) return "unknown";
  if (system.isDisturbance) {
    const p48 = system.genesisPercent48h ?? (system.prob48h ? parseInt(String(system.prob48h), 10) : null);
    const p7d =
      system.genesisPercent7d ?? (system.prob7d ? parseInt(String(system.prob7d), 10) : (system.genesisPercent ?? 10));
    const maxPct = Math.max(p48 !== null && !Number.isNaN(p48) ? p48 : 0, p7d ?? 0);
    return maxPct > 60 ? "extreme" : maxPct >= 40 ? "severe" : "moderate";
  }
  const winds = Number(system.intensityMph ?? 45);
  return winds >= 74 ? "extreme" : "severe";
}

function buildFacilitiesByIdMap() {
  const map = new Map();
  for (const fac of state.currentFacilities || []) {
    if (fac && fac.id !== undefined && fac.id !== null) {
      map.set(String(fac.id), fac);
    }
  }
  return map;
}

export function matchesAlertTriageFilters(
  alert,
  { query = "", severity = "all", facilityId = "all", facilitiesById = null } = {}
) {
  const sevFilter = String(severity || "all")
    .trim()
    .toLowerCase();
  if (sevFilter !== "all") {
    const alertSev = String(alert?.severity || "unknown")
      .trim()
      .toLowerCase();
    if (alertSev !== sevFilter) return false;
  }

  const facFilter = String(facilityId || "all").trim();
  if (facFilter !== "all") {
    const ids = Array.isArray(alert?.affectedFacilityIds) ? alert.affectedFacilityIds.map((id) => String(id)) : [];
    if (!ids.includes(facFilter)) return false;
  }

  const normalizedQuery = String(query || "")
    .trim()
    .toLowerCase();
  if (normalizedQuery) {
    const facMap = facilitiesById || buildFacilitiesByIdMap();
    const facNames = (alert?.affectedFacilityIds || [])
      .map((fid) => {
        const key = String(fid);
        const fac = facMap.get(key);
        return fac ? `${fac.name || ""} ${key}` : key;
      })
      .join(" ");

    const haystack = [
      alert?.event || "",
      alert?.headline || "",
      alert?.areaDesc || "",
      alert?.source || "",
      getAlertSourceLabel(alert?.source),
      alert?.severity || "",
      facNames
    ]
      .join(" ")
      .toLowerCase();

    if (!haystack.includes(normalizedQuery)) return false;
  }

  return true;
}

function matchesTropicalTriageFilters(system, { query = "", severity = "all", facilityId = "all" } = {}) {
  const facFilter = String(facilityId || "all").trim();
  if (facFilter !== "all") return false;

  const sevFilter = String(severity || "all")
    .trim()
    .toLowerCase();
  const sysSev = getTropicalSeverityKey(system);
  if (sevFilter !== "all" && sysSev !== sevFilter) return false;

  const normalizedQuery = String(query || "")
    .trim()
    .toLowerCase();
  if (normalizedQuery) {
    const kind = system?.isDisturbance
      ? "disturbance tropical"
      : Number(system?.intensityMph ?? 45) >= 74
        ? "hurricane tropical"
        : "tropical storm";
    const haystack = [system?.name || "", system?.basin || "", system?.summary || "", "nhc", kind, sysSev]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(normalizedQuery)) return false;
  }

  return true;
}

function hasActiveTriageFilters() {
  return (
    String(state.alertSearchQuery || "").trim() !== "" ||
    String(state.alertSeverityFilter || "all") !== "all" ||
    String(state.alertFacilityFilter || "all") !== "all"
  );
}

function syncAlertTriageControls(rawAlerts, matchedCount, scopedTotal) {
  if (typeof document === "undefined") return;

  const searchInput = document.getElementById("alert-search-input");
  const query = String(state.alertSearchQuery || "");
  if (searchInput && searchInput.value !== query) {
    searchInput.value = query;
  }

  const clearBtn = document.getElementById("alert-search-clear");
  if (clearBtn) {
    clearBtn.style.display = query.length > 0 ? "inline-flex" : "none";
  }

  const activeSev = String(state.alertSeverityFilter || "all").toLowerCase();
  if (typeof document.querySelectorAll === "function") {
    document.querySelectorAll("#alert-severity-filter-row .severity-chip").forEach((chip) => {
      const chipSev = String(chip.dataset?.severity || chip.dataset?.actionArg || "all").toLowerCase();
      const isActive = chipSev === activeSev;
      chip.classList?.toggle?.("active", isActive);
      chip.setAttribute?.("aria-pressed", isActive ? "true" : "false");
    });
  }

  const facSelect = document.getElementById("alert-facility-filter");
  if (facSelect) {
    const facMap = buildFacilitiesByIdMap();
    const countsByFacId = new Map();
    for (const a of rawAlerts || []) {
      const seenForAlert = new Set();
      for (const rawId of a.affectedFacilityIds || []) {
        const fid = String(rawId);
        if (seenForAlert.has(fid)) continue;
        seenForAlert.add(fid);
        countsByFacId.set(fid, (countsByFacId.get(fid) || 0) + 1);
      }
    }

    const selectedFac = String(state.alertFacilityFilter || "all");
    const options = [];
    for (const [fid, count] of countsByFacId.entries()) {
      const fac = facMap.get(fid);
      options.push({
        id: fid,
        name: fac?.name || fid,
        count
      });
    }
    if (selectedFac !== "all" && !countsByFacId.has(selectedFac)) {
      const fac = facMap.get(selectedFac);
      options.push({
        id: selectedFac,
        name: fac?.name || selectedFac,
        count: 0
      });
    }

    options.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

    const selectSig = stableJson({
      total: options.length,
      opts: options.map((o) => [o.id, o.name, o.count])
    });

    if (selectSig !== lastFacilitySelectSignature) {
      lastFacilitySelectSignature = selectSig;
      const defaultLabel = options.length > 0 ? `All Tracked Facilities (${options.length})` : "All Tracked Facilities";
      const htmlParts = [`<option value="all">${escapeHtml(defaultLabel)}</option>`];
      for (const opt of options) {
        htmlParts.push(`<option value="${escapeHtml(opt.id)}">${escapeHtml(opt.name)} (${opt.count})</option>`);
      }
      facSelect.innerHTML = htmlParts.join("");
    }
    if (facSelect.value !== selectedFac) {
      facSelect.value = selectedFac;
    }
  }

  const summaryEl = document.getElementById("alert-filter-summary");
  if (summaryEl) {
    if (hasActiveTriageFilters()) {
      summaryEl.textContent = `Showing ${matchedCount} of ${scopedTotal}`;
      summaryEl.style.display = "inline-flex";
    } else {
      summaryEl.textContent = "";
      summaryEl.style.display = "none";
    }
  }
}

export function setAlertSearchQuery(query) {
  state.alertSearchQuery = String(query ?? "");
  renderAlertSidebar(state.currentAlerts);
}

export function clearAlertSearch() {
  state.alertSearchQuery = "";
  const input = typeof document !== "undefined" ? document.getElementById("alert-search-input") : null;
  if (input) {
    input.value = "";
    input.focus?.();
  }
  renderAlertSidebar(state.currentAlerts);
}

export function setAlertSeverityFilter(severity) {
  const normalized = String(severity || "all")
    .trim()
    .toLowerCase();
  state.alertSeverityFilter = VALID_SEVERITY_FILTERS.has(normalized) ? normalized : "all";
  renderAlertSidebar(state.currentAlerts);
}

export function setAlertFacilityFilter(facilityId) {
  state.alertFacilityFilter = String(facilityId || "all").trim() || "all";
  renderAlertSidebar(state.currentAlerts);
}

export function resetAlertFilters() {
  state.alertSearchQuery = "";
  state.alertSeverityFilter = "all";
  state.alertFacilityFilter = "all";
  const input = typeof document !== "undefined" ? document.getElementById("alert-search-input") : null;
  if (input) input.value = "";
  const facSelect = typeof document !== "undefined" ? document.getElementById("alert-facility-filter") : null;
  if (facSelect) facSelect.value = "all";
  renderAlertSidebar(state.currentAlerts);
}

export function filterAlertScope(scope, btn) {
  state.activeAlertScope = scope;
  document.querySelectorAll(".scope-filter-pill").forEach((p) => {
    p.classList.remove("active");
  });
  if (btn) btn.classList.add("active");
  renderAlertSidebar(state.currentAlerts);
}

function createSidebarNode(html, key, signature) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = html.trim();
  const el = wrapper.firstElementChild;
  if (!el) return null;
  if (el.setAttribute) {
    el.setAttribute("data-card-key", key);
    el.setAttribute("data-card-sig", signature);
  }
  if (el.dataset) {
    el.dataset.cardKey = key;
    el.dataset.cardSig = signature;
  }
  return el;
}

function getNodeAttr(el, attrName, datasetKey) {
  if (!el) return null;
  if (el.dataset && el.dataset[datasetKey] !== undefined) return el.dataset[datasetKey];
  if (typeof el.getAttribute === "function") return el.getAttribute(attrName);
  return null;
}

function setNodeAttr(el, attrName, datasetKey, val) {
  if (!el) return;
  if (typeof el.setAttribute === "function") el.setAttribute(attrName, val);
  if (el.dataset) el.dataset[datasetKey] = val;
}

function reconcileSidebarNodes(container, descriptors) {
  const existingByKey = new Map();
  const untracked = [];
  const children = Array.from(container.children || []);

  for (const child of children) {
    const key = getNodeAttr(child, "data-card-key", "cardKey");
    if (key) {
      existingByKey.set(key, child);
    } else {
      untracked.push(child);
    }
  }

  for (const node of untracked) {
    if (typeof node.remove === "function") node.remove();
    else container.removeChild(node);
  }

  const desiredKeys = new Set(descriptors.map((d) => d.key));
  for (const [key, node] of existingByKey.entries()) {
    if (!desiredKeys.has(key)) {
      if (typeof node.remove === "function") node.remove();
      else container.removeChild(node);
      existingByKey.delete(key);
    }
  }

  let cursor = container.firstElementChild || null;

  for (const desc of descriptors) {
    let node = existingByKey.get(desc.key);

    if (!node) {
      node = createSidebarNode(desc.html, desc.key, desc.signature);
      if (!node) continue;
      container.insertBefore(node, cursor);
      continue;
    }

    const prevSig = getNodeAttr(node, "data-card-sig", "cardSig");
    if (prevSig !== desc.signature) {
      if (desc.isHeader && node.firstElementChild) {
        const labelEl = node.firstElementChild.lastElementChild;
        if (labelEl) {
          labelEl.textContent = desc.headerText;
        } else {
          node.firstElementChild.textContent = desc.headerText;
        }
        setNodeAttr(node, "data-card-sig", "cardSig", desc.signature);
      } else {
        const replacement = createSidebarNode(desc.html, desc.key, desc.signature);
        if (replacement) {
          const wasCursor = node === cursor;
          container.replaceChild(replacement, node);
          node = replacement;
          if (wasCursor) cursor = node;
        }
      }
    }

    if (node !== cursor) {
      container.insertBefore(node, cursor);
    } else {
      cursor = cursor ? cursor.nextElementSibling : null;
    }
  }
}

const boundAlertContainers = new WeakSet();

export function bindAlertSidebarDelegation(container) {
  if (!container || boundAlertContainers.has(container) || typeof container.addEventListener !== "function") return;
  boundAlertContainers.add(container);
  container.addEventListener("click", (e) => {
    const el = e.target?.closest?.("[data-action], [data-stop-card-click]");
    if (!el || !container.contains(el)) return;
    if (el.hasAttribute("data-stop-card-click")) {
      e.stopPropagation();
      return;
    }
    const action = el.dataset.action;
    if (action === "show-alert-detail") {
      e.stopPropagation();
      showAlertDetailModal(el.dataset.alertId);
    } else if (action === "toggle-tropical-desc") {
      e.stopPropagation();
      if (typeof window.toggleTropicalDesc === "function") {
        window.toggleTropicalDesc(el.dataset.domKey);
      }
    } else if (action === "focus-alert") {
      if (typeof window.focusAlert === "function") {
        window.focusAlert(el.dataset.alertId);
      }
    } else if (action === "focus-tropical-system") {
      if (typeof window.focusTropicalSystem === "function") {
        window.focusTropicalSystem(el.dataset.systemId, Number(el.dataset.lat), Number(el.dataset.lon));
      }
    }
  });
}

function getAlertTierInfo(severity) {
  return getSharedAlertTierInfo(severity);
}

function getAlertSourceLabel(source) {
  const map = {
    nws: "NWS",
    nhc: "NHC",
    spc: "SPC",
    wpc: "WPC",
    wpc_ero: "WPC",
    tsunami: "TSUNAMI",
    tsunami_gov: "TSUNAMI",
    space: "SWPC",
    usgs: "USGS",
    nifc: "NIFC",
    airnow: "AIRNOW",
    ipaws: "IPAWS"
  };
  const k = String(source || "nws").toLowerCase();
  return map[k] || k.toUpperCase();
}

function getAlertHazardIconSvg(alert) {
  const src = String(alert?.source || "").toLowerCase();
  const ev = String(alert?.event || "").toLowerCase();
  if (src === "usgs" || ev.includes("earthquake")) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`;
  }
  if (src === "nifc" || ev.includes("fire") || ev.includes("red flag")) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`;
  }
  if (src === "nhc" || ev.includes("hurricane") || ev.includes("tropical")) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2a10 10 0 0 1 9.5 6.8"/><path d="M12 22a10 10 0 0 1-9.5-6.8"/></svg>`;
  }
  if (src === "tsunami" || src === "tsunami_gov" || ev.includes("flood")) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 16c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 11c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/></svg>`;
  }
  if (ev.includes("tornado") || ev.includes("thunderstorm") || src === "spc") {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
  }
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
}

function formatShortAlertTime(alert) {
  const raw = alert?.updated || alert?.sent || alert?.effective;
  if (!raw) return "";
  return formatTimeWithZone(raw);
}

function formatResolutionLocation(resolution) {
  const facIds = Array.isArray(resolution?.affectedFacilityIds) ? resolution.affectedFacilityIds : [];
  if (facIds.length > 0) {
    const names = facIds.map((fid) => {
      const fac = (state.currentFacilities || []).find((f) => f.id === fid);
      return fac ? fac.name : fid;
    });
    if (names.length <= 2) return names.join(", ");
    return `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
  }
  if (resolution?.areaDesc) return resolution.areaDesc;
  if (resolution?.isBasinWide) return "All Monitored Facilities";
  return "Monitored Facilities";
}

export function renderRecentResolutions(resolutions) {
  const container = document.getElementById("recent-resolutions-section");
  if (!container) return;

  const list = Array.isArray(resolutions) ? resolutions : [];
  if (list.length === 0) {
    container.style.display = "none";
    container.innerHTML = "";
    return;
  }

  const expanded = state.recentResolutionsExpanded !== false;
  container.style.display = "block";

  const cardsHtml = expanded
    ? `
      <div class="resolution-list">
        ${list
          .map((r) => {
            const isCancelled = r.resolutionType === "cancelled";
            const badgeText = isCancelled ? "Cancelled Early by Issuing Agency" : "Scheduled Expiration";
            const badgeCls = isCancelled ? "is-cancelled" : "is-expired";
            const locationText = formatResolutionLocation(r);
            const endedAt = r.resolvedAt ? formatTimeWithZone(r.resolvedAt) : "";
            return `
              <div class="resolution-card">
                <div class="resolution-card-head">
                  <span class="resolution-event">${escapeHtml(r.event || "Weather Alert")}</span>
                  <span class="resolution-badge ${badgeCls}">${escapeHtml(badgeText)}</span>
                </div>
                <div class="resolution-card-meta">
                  <span class="resolution-location">${escapeHtml(locationText)}</span>
                  ${endedAt ? `<span class="resolution-time">Ended ${escapeHtml(endedAt)}</span>` : ""}
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `
    : "";

  container.innerHTML = `
    <button type="button"
            class="resolutions-toggle-btn"
            data-click-action="toggleRecentResolutions"
            aria-expanded="${expanded ? "true" : "false"}">
      <span class="resolutions-toggle-left">
        <svg class="resolutions-check-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
          <polyline points="22 4 12 14.01 9 11.01"></polyline>
        </svg>
        <span class="resolutions-toggle-title">Recent All-Clear Resolutions (${list.length})</span>
      </span>
      <span class="resolutions-chevron" aria-hidden="true">${expanded ? "▾" : "▸"}</span>
    </button>
    ${cardsHtml}
  `;
}

export function toggleRecentResolutions() {
  state.recentResolutionsExpanded = state.recentResolutionsExpanded === false;
  renderRecentResolutions(state.currentRecentResolutions || []);
}

export function renderAlertSidebar(alerts) {
  const container = document.getElementById("alert-list");
  if (!container) return;
  bindAlertSidebarDelegation(container);

  const rawAlerts = (alerts || []).filter((a) => !isAlertDisabledOnMap(a));
  const inlandAlertsAll = sortAlertsBySeverity(
    rawAlerts.filter((a) => !["nhc", "tsunami", "tsunami_gov"].includes((a.source || "").toLowerCase()))
  );
  const marineAlertsAll = sortAlertsBySeverity(
    rawAlerts.filter((a) => ["nhc", "tsunami", "tsunami_gov"].includes((a.source || "").toLowerCase()))
  );
  const tropicalSystemsAll = (state.currentTropicalStorms || []).filter((s) => !isTropicalDisabledOnMap(s));

  const totalInland = inlandAlertsAll.length;
  const totalMarine = marineAlertsAll.length + tropicalSystemsAll.length;
  const totalThreats = totalInland + totalMarine;

  const countAllEl = document.getElementById("count-all-threats");
  const countInlandEl = document.getElementById("count-inland-threats");
  const countMarineEl = document.getElementById("count-marine-threats");
  const countMobileEl = document.getElementById("mobile-alert-count");
  if (countAllEl && String(countAllEl.textContent) !== String(totalThreats)) countAllEl.textContent = totalThreats;
  if (countInlandEl && String(countInlandEl.textContent) !== String(totalInland))
    countInlandEl.textContent = totalInland;
  if (countMarineEl && String(countMarineEl.textContent) !== String(totalMarine))
    countMarineEl.textContent = totalMarine;
  if (countMobileEl && String(countMobileEl.textContent) !== String(totalThreats))
    countMobileEl.textContent = totalThreats;

  syncSitRepControlsUI();
  const facilitiesById = buildFacilitiesByIdMap();
  const filterCriteria = {
    query: state.alertSearchQuery || "",
    severity: state.alertSeverityFilter || "all",
    facilityId: state.alertFacilityFilter || "all",
    facilitiesById
  };

  const inlandAlerts = inlandAlertsAll.filter((a) => matchesAlertTriageFilters(a, filterCriteria));
  const marineAlerts = marineAlertsAll.filter((a) => matchesAlertTriageFilters(a, filterCriteria));
  const tropicalSystems = tropicalSystemsAll.filter((s) => matchesTropicalTriageFilters(s, filterCriteria));

  const filteredInland = inlandAlerts.length;
  const filteredMarine = marineAlerts.length + tropicalSystems.length;
  const scopedTotal =
    state.activeAlertScope === "inland"
      ? totalInland
      : state.activeAlertScope === "marine"
        ? totalMarine
        : totalThreats;
  const scopedMatched =
    state.activeAlertScope === "inland"
      ? filteredInland
      : state.activeAlertScope === "marine"
        ? filteredMarine
        : filteredInland + filteredMarine;

  syncAlertTriageControls(rawAlerts, scopedMatched, scopedTotal);

  if (totalThreats === 0) {
    const feedSummary = getDegradedFeedSummary(state.currentFeedStatus);
    if (feedSummary.isDegraded) {
      reconcileSidebarNodes(container, [
        {
          key: "__empty_all__",
          signature: `empty_degraded:${feedSummary.signature}`,
          html: `
            <div style="margin: 12px 8px; padding: 14px; border-radius: 8px; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.55); text-align: center;">
              <div style="color: var(--accent-amber-light); font-weight: 700; font-size: 13px; margin-bottom: 4px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">${renderIcon("alertTriangle", { size: 14 })}<span>Status Unverified — Coverage Degraded</span></div>
              <div style="color: var(--text-muted); font-size: 12px; line-height: 1.4;">
                No active alerts from healthy feeds. Coverage for <strong>${escapeHtml(feedSummary.namesText)}</strong> is currently degraded.
              </div>
              <div style="margin-top: 8px;">
                <button type="button" class="btn-link-reset" style="color: var(--accent-amber-light); font-size: var(--font-size-xs);" data-click-action="showFeedDiagnosticsModal">View Feed Diagnostics</button>
              </div>
            </div>
          `
        }
      ]);
      return;
    }
    reconcileSidebarNodes(container, [
      {
        key: "__empty_all__",
        signature: "empty_all",
        html: `<div style="color: var(--text-dim); text-align: center; padding: 24px;">No active hazard alerts matching facilities.</div>`
      }
    ]);
    return;
  }

  if (scopedTotal > 0 && scopedMatched === 0 && hasActiveTriageFilters()) {
    reconcileSidebarNodes(container, [
      {
        key: "__empty_filtered__",
        signature: `empty_filtered:${scopedTotal}`,
        html: `
          <div class="sidebar-filtered-empty">
            <div class="sidebar-filtered-empty-title">No alerts match your current filters</div>
            <div class="sidebar-filtered-empty-sub">Active filters hid all ${scopedTotal} active ${scopedTotal === 1 ? "alert" : "alerts"} in this view.</div>
            <button type="button" class="sidebar-reset-filters-btn" data-click-action="resetAlertFilters">Reset Filters</button>
          </div>
        `
      }
    ]);
    return;
  }

  const descriptors = [];

  if (state.activeAlertScope === "all" || state.activeAlertScope === "inland") {
    if (inlandAlerts.length > 0) {
      if (state.activeAlertScope === "all") {
        const headerText = `INLAND HAZARDS (${filteredInland})`;
        descriptors.push({
          key: "__header_inland__",
          signature: String(filteredInland),
          isHeader: true,
          headerText,
          html: `<div class="sidebar-category-header inland"><span>${renderIcon("mountain", { size: 13 })}<span>${headerText}</span></span></div>`
        });
      }
      for (const a of inlandAlerts) {
        const tierInfo = getAlertTierInfo(a.severity);
        const sevClass = tierInfo.cls;
        const sourceLabel = getAlertSourceLabel(a.source);
        const facilityCount = a.affectedFacilityIds?.length || 0;
        const impactShort = a.isBasinWide
          ? "All Facilities"
          : `${facilityCount} ${facilityCount === 1 ? "Facility" : "Facilities"}`;
        const impactLabel = a.isBasinWide
          ? "All Facilities (Basin-Wide)"
          : `${facilityCount} ${facilityCount === 1 ? "Facility" : "Facilities"} Impacted`;
        const timeTag = formatAbbreviatedTimeWindow(a);
        const shortTime = formatShortAlertTime(a);
        const iconSvg = getAlertHazardIconSvg(a);
        const staleBadge = a.feedStale
          ? `<span class="alert-stale-pill">Cached (${a.feedUnreachableMins || 10}m offline)</span>`
          : "";

        const tornadoInfo = getTornadoVerificationInfo(a);
        const signature = stableJson([
          a.event,
          a.severity,
          a.source,
          facilityCount,
          Boolean(a.isBasinWide),
          timeTag,
          shortTime,
          Boolean(a.feedStale),
          a.feedUnreachableMins || 10,
          tornadoInfo?.label || "",
          a.telemetry?.maxHailSize || "",
          a.telemetry?.hailLabel || "",
          a.telemetry?.maxWindGust || ""
        ]);

        descriptors.push({
          key: `alert:${String(a.id)}`,
          signature,
          html: `
            <div class="alert-card ${escapeHtml(sevClass)}">
              <button type="button" class="btn-reset alert-card-focus-btn" data-action="focus-alert" data-alert-id="${escapeHtml(a.id)}">
                <span class="alert-card-top">
                  <span class="alert-card-icon ${escapeHtml(sevClass)}">${iconSvg}</span>
                  <span class="alert-card-body">
                    <span class="alert-card-eyebrow">
                      <span class="alert-tier-label ${escapeHtml(sevClass)}">${tierInfo.tier}</span>
                      <span>·</span>
                      <span>${escapeHtml(sourceLabel)}</span>
                      <span>·</span>
                      <span>${escapeHtml(impactShort)}</span>
                      ${shortTime ? `<span>·</span><span>${escapeHtml(shortTime)}</span>` : ""}
                    </span>
                    <span class="alert-card-title">
                      <span class="alert-card-heading">${escapeHtml(a.event)}${staleBadge}</span>
                    </span>
                    <span class="alert-card-meta">
                      <span>${escapeHtml(impactLabel)}</span>
                      ${timeTag ? `<span class="alert-card-time">${escapeHtml(timeTag)}</span>` : ""}
                      ${tornadoInfo ? `<span class="alert-telem-tag ${tornadoInfo.tagCls}">${escapeHtml(tornadoInfo.shortLabel)}</span>` : ""}
                      ${a.telemetry?.maxHailSize ? `<span class="alert-telem-tag is-hail">Hail: ${escapeHtml(a.telemetry.maxHailSize)}${a.telemetry.hailLabel ? ` (${escapeHtml(a.telemetry.hailLabel)})` : ""}</span>` : ""}
                      ${a.telemetry?.maxWindGust ? `<span class="alert-telem-tag is-wind">Max Wind: ${escapeHtml(a.telemetry.maxWindGust)}</span>` : ""}
                    </span>
                  </span>
                </span>
              </button>
              <div class="alert-card-footer">
                <button type="button" class="alert-card-detail-btn" data-action="show-alert-detail" data-alert-id="${escapeHtml(a.id)}">View Details &raquo;</button>
              </div>
            </div>
          `
        });
      }
    } else if (state.activeAlertScope === "inland") {
      descriptors.push({
        key: "__empty_inland__",
        signature: "empty_inland",
        html: `<div style="color: var(--text-dim); text-align: center; padding: 20px; font-size: 12px;">No active inland alerts currently in effect.</div>`
      });
    }
  }

  if (state.activeAlertScope === "all" || state.activeAlertScope === "marine") {
    if (filteredMarine > 0) {
      if (state.activeAlertScope === "all") {
        const headerText = `MARINE & TROPICAL THREATS (${filteredMarine})`;
        descriptors.push({
          key: "__header_marine__",
          signature: String(filteredMarine),
          isHeader: true,
          headerText,
          html: `<div class="sidebar-category-header marine"><span>${renderIcon("waves", { size: 13 })}<span>${headerText}</span></span></div>`
        });
      }

      for (let sIdx = 0; sIdx < tropicalSystems.length; sIdx++) {
        const s = tropicalSystems[sIdx];
        const isDist = s.isDisturbance;
        const lat = Number(s.position?.lat ?? s.lat);
        const lon = Number(s.position?.lon ?? s.lon);
        const systemKey = `tropical:${String(s.id || s.name || sIdx)}`;

        if (isDist) {
          const { p48, p7d, badgeClass, badgeText } = parseTropicalDisturbanceProbabilities(s);
          const { fullText, shortText, isLong } = truncateTropicalSummary(s.summary, "NOAA NHC Formation Area");
          const sideDomKey = sanitizeTropicalDomKey(s.id || sIdx, "side_");

          const safeAdvisoryUrl = sanitizeHttpUrl(s.advisoryUrl);
          const signature = stableJson([
            "dist",
            s.id,
            s.name,
            lat,
            lon,
            p48,
            p7d,
            fullText,
            s.basin,
            s.prob48h,
            s.prob7d,
            safeAdvisoryUrl
          ]);

          descriptors.push({
            key: systemKey,
            signature,
            html: `
              <div class="alert-card ${badgeClass}">
                <button type="button" class="btn-reset alert-card-focus-btn" data-action="focus-tropical-system" data-system-id="${escapeHtml(s.id)}" data-lat="${lat}" data-lon="${lon}">
                  <span class="alert-card-title">
                    <span class="btn-icon-inline">${renderIcon("cyclone", { size: 14 })}<span>${escapeHtml(s.name)}</span></span>
                    <span style="font-size: var(--font-size-xs); text-transform: uppercase; font-weight: 800;">${badgeText}</span>
                  </span>
                </button>
                <p style="font-size: var(--font-size-xs); color: var(--text-muted); line-height: 1.35; margin: 4px 0;">
                  <span id="trop-short-${sideDomKey}">${escapeHtml(shortText)}</span>
                  ${
                    isLong
                      ? `<span id="trop-full-${sideDomKey}" style="display: none;">${escapeHtml(fullText)}</span>
                  <button type="button" id="trop-btn-${sideDomKey}" data-action="toggle-tropical-desc" data-dom-key="${escapeHtml(sideDomKey)}" style="background: none; border: none; color: var(--accent-cyan); font-size: var(--font-size-xs); font-weight: 600; cursor: pointer; padding: 0 0 0 4px; text-decoration: underline;">Read More ▾</button>`
                      : ""
                  }
                </p>
                <div class="alert-card-meta">
                  <span>Basin: <strong>${escapeHtml(s.basin)}</strong> &bull; 48h: <strong>${escapeHtml(s.prob48h || "—")}</strong> &bull; 7d: <strong>${escapeHtml(s.prob7d || "—")}</strong></span>
                </div>
                ${
                  safeAdvisoryUrl
                    ? `
                  <div style="margin-top: 6px; display: flex; justify-content: flex-end;">
                    <a href="${escapeHtml(safeAdvisoryUrl)}" target="_blank" rel="noopener noreferrer" class="s4-btn-secondary" style="font-size: var(--font-size-xs); padding: 2px 6px; text-decoration: none;" data-stop-card-click="1" title="Opens official NOAA National Hurricane Center website in a new tab">View on NOAA NHC &#8599;</a>
                  </div>
                `
                    : ""
                }
              </div>
            `
          });
        } else {
          const winds = Number(s.intensityMph ?? 45);
          const isHu = winds >= 74;
          const speed = Number(s.speedMph ?? 10);
          const heading = Number(s.headingDeg ?? 0);
          const sevClass = isHu ? "extreme" : "severe";
          const safeAdvisoryUrl = sanitizeHttpUrl(s.advisoryUrl);

          const signature = stableJson([
            "storm",
            s.id,
            s.name,
            lat,
            lon,
            winds,
            speed,
            heading,
            s.basin,
            safeAdvisoryUrl
          ]);

          descriptors.push({
            key: systemKey,
            signature,
            html: `
              <div class="alert-card ${sevClass}">
                <button type="button" class="btn-reset alert-card-focus-btn" data-action="focus-tropical-system" data-system-id="${escapeHtml(s.id)}" data-lat="${lat}" data-lon="${lon}">
                  <span class="alert-card-title">
                    <span class="btn-icon-inline">${renderIcon(isHu ? "cyclone" : "tornado", { size: 14 })}<span>${escapeHtml(s.name)}</span></span>
                    <span style="font-size: var(--font-size-xs); text-transform: uppercase; font-weight: 800;">${isHu ? "HURRICANE" : "TROPICAL STORM"}</span>
                  </span>
                  <span class="alert-card-meta" style="margin: 4px 0;">
                    <span>Max Winds: <strong>${winds} mph</strong> &bull; Movement: <strong>${heading}° @ ${speed} mph</strong></span>
                    <span>Basin: <strong>${escapeHtml(s.basin)}</strong> &bull; Status: <strong>Active</strong></span>
                  </span>
                </button>
                ${
                  safeAdvisoryUrl
                    ? `
                  <div style="margin-top: 6px; display: flex; justify-content: flex-end;">
                    <a href="${escapeHtml(safeAdvisoryUrl)}" target="_blank" rel="noopener noreferrer" class="s4-btn-secondary" style="font-size: var(--font-size-xs); padding: 2px 6px; text-decoration: none;" data-stop-card-click="1" title="Opens official NOAA National Hurricane Center advisory in a new tab">View on NOAA NHC &#8599;</a>
                  </div>
                `
                    : ""
                }
              </div>
            `
          });
        }
      }

      for (const a of marineAlerts) {
        const tierInfo = getAlertTierInfo(a.severity);
        const sevClass = tierInfo.cls;
        const sourceLabel = getAlertSourceLabel(a.source);
        const timeTag = formatAbbreviatedTimeWindow(a);
        const shortTime = formatShortAlertTime(a);
        const iconSvg = getAlertHazardIconSvg(a);
        const staleBadge = a.feedStale
          ? `<span class="alert-stale-pill">Cached (${a.feedUnreachableMins || 10}m offline)</span>`
          : "";

        const signature = stableJson([
          "marine",
          a.event,
          a.severity,
          a.source,
          timeTag,
          shortTime,
          Boolean(a.feedStale),
          a.feedUnreachableMins || 10
        ]);

        descriptors.push({
          key: `marine:${String(a.id)}`,
          signature,
          html: `
            <div class="alert-card ${escapeHtml(sevClass)}">
              <button type="button" class="btn-reset alert-card-focus-btn" data-action="focus-alert" data-alert-id="${escapeHtml(a.id)}">
                <span class="alert-card-top">
                  <span class="alert-card-icon ${escapeHtml(sevClass)}">${iconSvg}</span>
                  <span class="alert-card-body">
                    <span class="alert-card-eyebrow">
                      <span class="alert-tier-label ${escapeHtml(sevClass)}">${tierInfo.tier}</span>
                      <span>·</span>
                      <span>${escapeHtml(sourceLabel)}</span>
                      ${shortTime ? `<span>·</span><span>${escapeHtml(shortTime)}</span>` : ""}
                    </span>
                    <span class="alert-card-title">
                      <span class="alert-card-heading">${escapeHtml(a.event)}${staleBadge}</span>
                    </span>
                    <span class="alert-card-meta">
                      <span>Marine Station Alert</span>
                      ${timeTag ? `<span class="alert-card-time">${escapeHtml(timeTag)}</span>` : ""}
                    </span>
                  </span>
                </span>
              </button>
              <div class="alert-card-footer">
                <button type="button" class="alert-card-detail-btn" data-action="show-alert-detail" data-alert-id="${escapeHtml(a.id)}">View Details &raquo;</button>
              </div>
            </div>
          `
        });
      }
    } else if (state.activeAlertScope === "marine") {
      descriptors.push({
        key: "__empty_marine__",
        signature: "empty_marine",
        html: `<div style="color: var(--text-dim); text-align: center; padding: 20px; font-size: 12px;">No active marine or tropical threats in effect.</div>`
      });
    }
  }

  reconcileSidebarNodes(container, descriptors);
}

export function showAlertDetailModal(alertId) {
  let alert = (state.currentAlerts || []).find((a) => String(a.id) === String(alertId));
  if (!alert && Array.isArray(state.viewportAlertsCache?.features)) {
    const feat = state.viewportAlertsCache.features.find((f) => {
      const fid = String(f?.properties?.id || f?.id || "");
      return fid === String(alertId);
    });
    if (feat) {
      const props = feat.properties || {};
      const nwsHeadline = Array.isArray(props.parameters?.NWSheadline)
        ? props.parameters.NWSheadline[0]
        : props.parameters?.NWSheadline || "";
      alert = {
        id: String(props.id || feat.id),
        source: "nws",
        event: props.event || "Weather Alert",
        severity: props.severity || "Moderate",
        certainty: props.certainty || "Observed",
        urgency: props.urgency || "Expected",
        areaDesc: props.areaDesc || "",
        headline: props.headline || nwsHeadline || "",
        description: props.description || "",
        instruction: props.instruction || "",
        effective: props.effective || props.onset || props.sent || "",
        expires: props.ends || props.expires || "",
        affectedFacilityIds: []
      };
    }
  }
  const modal = document.getElementById("modal-alert-detail");
  const titleEl = document.getElementById("alert-detail-title");
  const contentEl = document.getElementById("alert-detail-content");
  if (!modal || !contentEl || !alert) return;

  const tierInfo = getAlertTierInfo(alert.severity);
  const sevClass = tierInfo.cls;
  const sourceLabel = getAlertSourceLabel(alert.source);
  const iconSvg = getAlertHazardIconSvg(alert);
  const updatedTime = formatShortAlertTime(alert);

  if (titleEl) {
    titleEl.textContent = `${alert.event}`;
  }

  const seenFacIds = new Set();
  const affectedFacs = [];
  for (const rawFid of alert.affectedFacilityIds || []) {
    const fid = String(rawFid);
    if (seenFacIds.has(fid)) continue;
    seenFacIds.add(fid);
    const fac = (state.currentFacilities || []).find((f) => String(f.id) === fid);
    const lat = fac ? Number(fac.lat ?? fac.latitude) : NaN;
    const lon = fac ? Number(fac.lon ?? fac.longitude) : NaN;
    affectedFacs.push({
      id: fid,
      name: fac?.name || fid,
      hasCoords: Number.isFinite(lat) && Number.isFinite(lon)
    });
  }

  const tornadoInfo = getTornadoVerificationInfo(alert);
  const effectiveStr = alert.effective ? formatDateTimeWithZone(alert.effective) : "Immediate";
  const expiresStr = alert.expires ? formatDateTimeWithZone(alert.expires) : "Until Notice";
  const windowStr = `${effectiveStr} → ${expiresStr}`;
  const staleMins = alert.feedUnreachableMins || 10;

  const scopeLabel = alert.isBasinWide
    ? "All Facilities (Basin-Wide)"
    : `${affectedFacs.length} Impacted ${affectedFacs.length === 1 ? "Facility" : "Facilities"}`;

  const highlightChipsHtml = `
    <div class="alert-telem-chips">
      ${
        alert.telemetry?.maxHailSize
          ? `<div class="alert-telem-chip is-hail"><span class="alert-telem-chip-k">Max Hail</span><strong class="alert-telem-chip-v">${escapeHtml(String(alert.telemetry.maxHailSize))}${alert.telemetry.hailLabel ? ` (${escapeHtml(String(alert.telemetry.hailLabel))})` : ""}</strong></div>`
          : ""
      }
      ${
        alert.telemetry?.maxWindGust
          ? `<div class="alert-telem-chip is-wind"><span class="alert-telem-chip-k">Max Wind</span><strong class="alert-telem-chip-v">${escapeHtml(String(alert.telemetry.maxWindGust))}</strong></div>`
          : ""
      }
      <div class="alert-telem-chip is-scope"><span class="alert-telem-chip-k">Scope</span><strong class="alert-telem-chip-v">${escapeHtml(scopeLabel)}</strong></div>
    </div>
  `;
  const telemetryHtml = renderTelemetrySectionsHtml(alert.telemetry);
  const pinSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;

  contentEl.innerHTML = `
    <div class="alert-detail-shell">
      <div class="alert-detail-hero ${escapeHtml(sevClass)}">
        <div class="alert-card-icon lg ${escapeHtml(sevClass)}">${iconSvg}</div>
        <div class="alert-detail-hero-body">
          <div class="alert-card-eyebrow">
            <span class="alert-tier-label ${escapeHtml(sevClass)}">${tierInfo.tier}</span>
            <span>·</span>
            <span>${escapeHtml(sourceLabel)}</span>
            ${updatedTime ? `<span>·</span><span>Updated ${escapeHtml(updatedTime)}</span>` : ""}
          </div>
          <div class="alert-detail-event">${escapeHtml(alert.event)}</div>
          ${
            tornadoInfo
              ? `<div class="alert-detail-status-row"><span class="alert-verify-badge ${escapeHtml(tornadoInfo.cls)}">${escapeHtml(tornadoInfo.label)}</span></div>`
              : ""
          }
          ${alert.headline ? `<p class="alert-detail-headline">${escapeHtml(alert.headline)}</p>` : ""}
          <div class="alert-detail-chips">
            <span class="alert-meta-chip">CAP Severity: <strong>${escapeHtml(alert.severity || "Unknown")}</strong></span>
            <span class="alert-meta-chip">Certainty: <strong>${escapeHtml(alert.certainty || "Unknown")}</strong></span>
            <span class="alert-meta-chip">Urgency: <strong>${escapeHtml(alert.urgency || "Unknown")}</strong></span>
          </div>
        </div>
      </div>

      ${
        alert.feedStale
          ? `
        <div class="alert-stale-banner" role="status">
          <div class="alert-stale-banner-head">Cached Feed · ${escapeHtml(String(staleMins))}m offline</div>
          <div class="alert-stale-banner-body">Live ${escapeHtml(sourceLabel)} feed is currently unreachable. Displayed alert data may be outdated — confirm threat status with local emergency management.</div>
        </div>
      `
          : ""
      }

      <div class="alert-detail-section">
        <div class="alert-detail-section-label">Impacted Facilities (${affectedFacs.length})</div>
        ${
          affectedFacs.length > 0
            ? `<div class="alert-detail-fac-chips">${affectedFacs
                .map((fac) =>
                  fac.hasCoords
                    ? `<button type="button" class="alert-detail-fac-chip" data-click-action="focusFacilityFromDetailModal" data-action-arg="${escapeHtml(fac.id)}" title="Focus map on ${escapeHtml(fac.name)}">${pinSvg}<span>${escapeHtml(fac.name)}</span><span class="alert-detail-fac-chip-cue">· Focus on map</span></button>`
                    : `<span class="alert-detail-fac-chip is-static">${pinSvg}<span>${escapeHtml(fac.name)}</span></span>`
                )
                .join("")}</div>`
            : `<p class="alert-detail-muted">${alert.isBasinWide ? "All monitored facilities (Basin-Wide)" : "No facilities inside alert polygon"}</p>`
        }
      </div>

      <div class="alert-detail-divider"></div>

      <div class="alert-detail-kv">
        <div class="alert-detail-kv-row">
          <span class="alert-detail-k">Window</span>
          <span class="alert-detail-v is-mono">${escapeHtml(windowStr)}</span>
        </div>
        ${
          alert.areaDesc
            ? `
          <div class="alert-detail-kv-row">
            <span class="alert-detail-k">Area</span>
            <span class="alert-detail-v">${escapeHtml(alert.areaDesc)}</span>
          </div>
        `
            : ""
        }
        ${
          alert.instruction
            ? `
          <div class="alert-detail-kv-row">
            <span class="alert-detail-k">Safety Instructions</span>
            <span class="alert-detail-v alert-detail-guidance">${escapeHtml(alert.instruction)}</span>
          </div>
        `
            : ""
        }
      </div>

      ${
        alert.description
          ? `
        <div class="alert-detail-section">
          <div class="alert-detail-section-label">Official Bulletin</div>
          <pre class="alert-detail-bulletin" tabindex="0" role="region" aria-label="Official alert bulletin">${escapeHtml(alert.description)}</pre>
        </div>
      `
          : ""
      }

      ${highlightChipsHtml}
      ${telemetryHtml}

      <div class="alert-detail-actions">
        <button type="button" class="s4-btn-secondary" data-click-action="copyAlertSitRep" data-action-arg="${escapeHtml(alert.id)}">Copy SitRep</button>
        <button type="button" class="s4-btn-primary" data-click-action="focusAlertFromDetailModal" data-action-arg="${escapeHtml(alert.id)}">View on Map</button>
        <button type="button" class="s4-btn-secondary" data-click-action="closeAlertDetailModal">Dismiss</button>
      </div>
    </div>
  `;

  openModal(modal);
}

export async function copyAlertSitRep(alertId) {
  const alert = (state.currentAlerts || []).find((a) => String(a.id) === String(alertId));
  if (!alert) return "";

  const affectedFacs = (alert.affectedFacilityIds || []).map((fid) => {
    const fac = (state.currentFacilities || []).find((f) => f.id === fid);
    return fac ? `${fac.name} (${fac.id})` : fid;
  });
  const tornadoInfo = getTornadoVerificationInfo(alert);
  const effectiveStr = alert.effective ? formatDateTimeWithZone(alert.effective) : "Immediate";
  const expiresStr = alert.expires ? formatDateTimeWithZone(alert.expires) : "Until Further Notice";

  const lines = [
    `ALERT SITREP: ${alert.event || "Weather Alert"}`,
    `Severity: ${alert.severity || "Unknown"} | Certainty: ${alert.certainty || "Unknown"} | Urgency: ${alert.urgency || "Unknown"}`
  ];
  if (tornadoInfo) {
    lines.push(`Tornado Verification: ${tornadoInfo.label}`);
  }
  if (alert.feedStale) {
    lines.push(`Feed Status: Cached (${alert.feedUnreachableMins || 10}m offline) — Live feed unreachable`);
  }
  lines.push(`Effective: ${effectiveStr}`);
  lines.push(`Expires: ${expiresStr}`);
  if (alert.isBasinWide) {
    lines.push("Scope: All Monitored Facilities (Basin-Wide)");
  } else if (affectedFacs.length > 0) {
    lines.push(`Affected Facilities (${affectedFacs.length}): ${affectedFacs.join(", ")}`);
  }
  if (alert.areaDesc) {
    lines.push(`Area: ${alert.areaDesc}`);
  }
  if (alert.telemetry?.maxHailSize) {
    lines.push(
      `Max Hail: ${alert.telemetry.maxHailSize}${alert.telemetry.hailLabel ? ` (${alert.telemetry.hailLabel})` : ""}`
    );
  }
  if (alert.telemetry?.maxWindGust) {
    lines.push(`Max Wind: ${alert.telemetry.maxWindGust}`);
  }
  if (alert.headline) {
    lines.push(`Summary: ${alert.headline}`);
  }
  if (alert.instruction) {
    lines.push(`Safety Instructions: ${alert.instruction}`);
  }

  const sitRep = lines.join("\n");
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(sitRep);
      showToast("Alert SitRep copied to clipboard.", "success");
    } else {
      showCopyTextDialog("Copy Alert SitRep", sitRep);
    }
  } catch {
    showCopyTextDialog("Copy Alert SitRep", sitRep);
  }
  return sitRep;
}

export function focusFacilityFromDetailModal(facilityId) {
  closeAlertDetailModal();
  if (!facilityId) return;
  const fac = (state.currentFacilities || []).find((f) => String(f.id) === String(facilityId));
  if (!fac) return;
  const lat = Number(fac.lat ?? fac.latitude);
  const lon = Number(fac.lon ?? fac.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

  if (typeof window !== "undefined" && typeof window.switchMobileMapView === "function") {
    window.switchMobileMapView("map");
  }
  if (state.mapInstance && typeof state.mapInstance.setView === "function") {
    state.mapInstance.setView([lat, lon], 15, { animate: true });
    if (typeof L !== "undefined" && typeof L.latLng === "function") {
      setTimeout(() => {
        handleMapPointClick(L.latLng(lat, lon));
      }, 150);
    }
  }
}

export function focusAlertFromDetailModal(alertId) {
  closeAlertDetailModal();
  if (alertId) focusAlert(alertId);
}

export function closeAlertDetailModal() {
  closeModal("modal-alert-detail");
}

let sitRepMenuListenersBound = false;

function ensureSitRepMenuListeners() {
  if (sitRepMenuListenersBound || typeof document === "undefined") return;
  sitRepMenuListenersBound = true;

  document.addEventListener("click", (event) => {
    const menu = document.getElementById("sitrep-action-menu");
    if (!menu || menu.hidden) return;
    const wrap = document.getElementById("sitrep-split-wrap");
    if (wrap && typeof wrap.contains === "function" && wrap.contains(event.target)) return;
    closeSitRepMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const menu = document.getElementById("sitrep-action-menu");
    if (!menu || menu.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    closeSitRepMenu({ restoreFocus: true });
  });
}

function setClassFlag(el, cls, enabled) {
  if (!el?.classList) return;
  if (typeof el.classList.toggle === "function") {
    el.classList.toggle(cls, enabled);
  } else if (enabled && typeof el.classList.add === "function") {
    el.classList.add(cls);
  } else if (!enabled && typeof el.classList.remove === "function") {
    el.classList.remove(cls);
  }
}

export function syncSitRepControlsUI() {
  if (typeof document === "undefined") return;
  const hasAlerts = Array.isArray(state.currentAlerts) && state.currentAlerts.length > 0;
  const isAdmin = state.currentUser?.role === "admin";

  const copyBtn = document.getElementById("btn-copy-sitrep");
  const toggleBtn = document.getElementById("btn-sitrep-menu");
  const emailBtn = document.getElementById("btn-email-sitrep");
  const badgeEl = document.getElementById("sitrep-email-admin-badge");
  const hintEl = document.getElementById("sitrep-email-admin-hint");

  if (copyBtn) {
    setClassFlag(copyBtn, "is-empty", !hasAlerts);
    if (typeof copyBtn.setAttribute === "function") {
      copyBtn.setAttribute("aria-disabled", hasAlerts ? "false" : "true");
    }
    copyBtn.title = hasAlerts ? "Copy formatted Situation Report to clipboard" : "No active alerts currently in effect";
  }

  if (toggleBtn) {
    setClassFlag(toggleBtn, "is-empty", !hasAlerts);
  }

  if (emailBtn) {
    setClassFlag(emailBtn, "is-restricted", !isAdmin);
    if (typeof emailBtn.setAttribute === "function") {
      emailBtn.setAttribute("aria-disabled", isAdmin && hasAlerts ? "false" : "true");
    }
    if (!isAdmin) {
      emailBtn.title = "Administrator role required. Use Copy SitRep instead.";
    } else if (!hasAlerts) {
      emailBtn.title = "No active alerts currently in effect to report.";
    } else {
      emailBtn.title = "Open Situation Report email composer";
    }
  }

  if (badgeEl) {
    badgeEl.textContent = isAdmin ? "Admin" : "Admin Only";
  }

  if (hintEl) {
    hintEl.hidden = isAdmin;
  }
}

export function closeSitRepMenu({ restoreFocus = false } = {}) {
  if (typeof document === "undefined") return;
  const menu = document.getElementById("sitrep-action-menu");
  const toggleBtn = document.getElementById("btn-sitrep-menu");
  if (menu) {
    menu.hidden = true;
  }
  if (toggleBtn) {
    toggleBtn.setAttribute("aria-expanded", "false");
    if (restoreFocus && typeof toggleBtn.focus === "function") {
      toggleBtn.focus();
    }
  }
}

export function toggleSitRepMenu(event) {
  if (event && typeof event.stopPropagation === "function") {
    event.stopPropagation();
  }
  if (typeof document === "undefined") return;
  const menu = document.getElementById("sitrep-action-menu");
  const toggleBtn = document.getElementById("btn-sitrep-menu");
  if (!menu || !toggleBtn) return;

  ensureSitRepMenuListeners();
  const willOpen = Boolean(menu.hidden);
  if (willOpen) {
    syncSitRepControlsUI();
    menu.hidden = false;
    toggleBtn.setAttribute("aria-expanded", "true");
  } else {
    closeSitRepMenu();
  }
}

export function formatSitRepText({
  alerts = state.currentAlerts || [],
  facilities = state.currentFacilities || [],
  notes = "",
  issuedAt = new Date(),
  origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : ""
} = {}) {
  const alertList = Array.isArray(alerts) ? alerts : [];
  const facilityList = Array.isArray(facilities) ? facilities : [];
  const nowStr = issuedAt instanceof Date ? formatDateTimeWithZone(issuedAt) : String(issuedAt);
  const trimmedNotes = String(notes || "").trim();

  // emoji-guard-allow-start: outbound SitRep notification payload
  let text = "🚨 FARWARN MISSION CONTROL - SITUATION REPORT\n";
  text += `📅 Issued: ${nowStr}\n`;
  text += `📊 Active Threats: ${alertList.length}\n`;
  text += `🏢 Monitored Facilities: ${facilityList.length}\n`;
  if (trimmedNotes) text += `📝 Commander Notes: ${trimmedNotes}\n`;
  text += "--------------------------------------------------\n\n";

  alertList.forEach((a, idx) => {
    const facCount = a.affectedFacilityIds?.length || 0;
    const exp = a.expires ? formatDateTimeWithZone(a.expires) : "Until Further Notice";
    const sev = (a.severity || "MODERATE").toUpperCase();
    const tornadoInfo = getTornadoVerificationInfo(a);

    text += `${idx + 1}. ${a.event} [${sev}]\n`;
    if (tornadoInfo) text += `   • Verification: ${tornadoInfo.label}\n`;
    if (a.feedStale) text += `   • Feed Status: Cached (${a.feedUnreachableMins || 10}m offline)\n`;
    text += `   • Scope: ${a.isBasinWide ? "🌐 Enterprise-Wide" : `📍 ${facCount} Facility/Facilities Impacted`}\n`;
    text += `   • Expires: ${exp}\n`;
    if (a.telemetry?.maxHailSize) {
      text += `   • Hail: ${a.telemetry.maxHailSize}${a.telemetry.hailLabel ? ` (${a.telemetry.hailLabel})` : ""}\n`;
    }
    if (a.telemetry?.maxWindGust) {
      text += `   • Max Wind: ${a.telemetry.maxWindGust}\n`;
    }
    if (a.headline) {
      text += `   • Summary: ${a.headline}\n`;
    }
    text += "\n";
  });

  if (origin) {
    text += `🔗 Live Command Map: ${origin}/\n`;
  }
  // emoji-guard-allow-end

  return text;
}

export async function copySitRep() {
  closeSitRepMenu();
  if (!state.currentAlerts || state.currentAlerts.length === 0) {
    showToast("No active alerts currently in effect.", "info");
    return;
  }

  const text = formatSitRepText();

  try {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      throw new Error("Clipboard API unavailable");
    }
    await navigator.clipboard.writeText(text);
    showToast("Situation Report copied to clipboard!", "success");
  } catch {
    await showCopyTextDialog({
      title: "Copy Situation Report",
      message: "Direct clipboard access is unavailable. Select and copy the Situation Report below:",
      text,
      confirmLabel: "Copy Report",
      cancelLabel: "Close"
    });
  }
}

export function emailSitRep() {
  closeSitRepMenu();
  if (!state.currentAlerts || state.currentAlerts.length === 0) {
    showToast("No active alerts currently in effect to report.", "info");
    return;
  }

  if (state.currentUser?.role !== "admin") {
    showToast(
      "Direct SitRep email dispatch is restricted to Administrator accounts. Use 'Copy SitRep' instead.",
      "warning"
    );
    return;
  }

  const recipInput = document.getElementById("sitrep-recipient-input");
  const summaryEl = document.getElementById("sitrep-preview-summary");
  const facilitiesCount = Array.isArray(state.currentFacilities) ? state.currentFacilities.length : 0;

  if (recipInput) recipInput.value = state.currentUser?.email || "";
  if (summaryEl) {
    summaryEl.textContent = `Active Threats: ${state.currentAlerts.length} | Monitored Facilities: ${facilitiesCount}`;
  }
  clearFormErrors(document.getElementById("modal-sitrep"));
  openModal("modal-sitrep", {
    initialFocus: recipInput,
    onClose: () => {
      clearFormErrors(document.getElementById("modal-sitrep"));
    }
  });
}

export function closeSitRepModal() {
  clearFormErrors(document.getElementById("modal-sitrep"));
  closeModal("modal-sitrep");
}

const SITREP_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submitSitRepEmail() {
  const recipInput = document.getElementById("sitrep-recipient-input");
  const recipient = recipInput?.value?.trim();
  const notes = document.getElementById("sitrep-notes-input")?.value?.trim();
  const btn = document.getElementById("btn-submit-sitrep");

  if (!recipient) {
    setFieldError(
      recipInput,
      "Enter at least one recipient email address (for example, ops@company.com), separated by commas.",
      { focus: true }
    );
    return;
  }

  const invalidRecipients = recipient
    .split(/[,;\r\n]+/)
    .map((part) => part.trim())
    .filter((part) => Boolean(part) && !SITREP_EMAIL_PATTERN.test(part));

  if (invalidRecipients.length > 0) {
    setFieldError(
      recipInput,
      `Invalid email address${invalidRecipients.length > 1 ? "es" : ""}: ${invalidRecipients.join(", ")}. Use the format name@domain.com, separated by commas.`,
      { focus: true }
    );
    return;
  }

  clearFieldError(recipInput);

  if (btn) btn.disabled = true;

  const issuedAt = new Date();
  const nowStr = formatDateTimeWithZone(issuedAt);
  const facilities = Array.isArray(state.currentFacilities) ? state.currentFacilities : [];
  const origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : "";
  const text = formatSitRepText({
    alerts: state.currentAlerts,
    facilities,
    notes,
    issuedAt,
    origin
  });

  // emoji-guard-allow-start: outbound SitRep HTML email payload
  let htmlBody = `
    <div style="font-family: Arial, sans-serif; color: var(--bg-slate); max-width: 650px; margin: 0 auto; line-height: 1.5;">
      <h2 style="color: var(--accent-red); border-bottom: 2px solid var(--accent-red); padding-bottom: 8px;">🚨 FARWARN MISSION CONTROL - SITUATION REPORT</h2>
      <p style="font-size: 13px; color: var(--text-dim);">Issued: <strong>${escapeHtml(nowStr)}</strong> | Threats: <strong>${state.currentAlerts.length}</strong> | Facilities: <strong>${facilities.length}</strong></p>
      ${notes ? `<div style="background: var(--text-main); border-left: 4px solid var(--accent-blue); padding: 10px; border-radius: 4px; margin-bottom: 14px; font-size: 13px;"><strong>Commander Notes:</strong> ${escapeHtml(notes)}</div>` : ""}
      <div style="margin: 16px 0;">
  `;

  state.currentAlerts.forEach((a, idx) => {
    const facCount = a.affectedFacilityIds?.length || 0;
    const exp = a.expires ? formatDateTimeWithZone(a.expires) : "Until Further Notice";
    const sev = (a.severity || "MODERATE").toUpperCase();
    const tornadoInfo = getTornadoVerificationInfo(a);

    htmlBody += `
      <div style="border: 1px solid var(--text-light); border-left: 4px solid var(--accent-red); border-radius: 6px; padding: 12px; margin-bottom: 10px; background: var(--text-bright);">
        <h4 style="margin: 0 0 6px 0; color: var(--bg-slate-deep);">${idx + 1}. ${escapeHtml(a.event)} <span style="font-size: 12px; background: var(--urgency-extreme-soft-fg); color: var(--accent-red-dark); padding: 2px 6px; border-radius: 4px;">${sev}</span></h4>
        <div style="font-size: 12px; color: var(--border-light);">
          ${tornadoInfo ? `<div style="color: ${tornadoInfo.cls === "is-verified" ? "var(--accent-red-dark)" : "var(--urgency-high)"}; font-weight: 700;">${escapeHtml(tornadoInfo.label)}</div>` : ""}
          ${a.feedStale ? `<div style="color: var(--accent-amber-dark); font-weight: 600;">Cached Feed (${escapeHtml(String(a.feedUnreachableMins || 10))}m offline)</div>` : ""}
          <div>Scope: <strong>${a.isBasinWide ? "Enterprise-Wide" : `${facCount} Facility/Facilities Impacted`}</strong></div>
          <div>Expires: <strong>${escapeHtml(exp)}</strong></div>
          ${a.telemetry?.maxHailSize ? `<div style="color: var(--accent-cyan-dark); font-weight: 600;">🧊 Hail: ${escapeHtml(a.telemetry.maxHailSize)}${a.telemetry.hailLabel ? ` (${escapeHtml(a.telemetry.hailLabel)})` : ""}</div>` : ""}
          ${a.telemetry?.maxWindGust ? `<div style="color: var(--accent-amber-dark); font-weight: 600;">💨 Max Wind: ${escapeHtml(a.telemetry.maxWindGust)}</div>` : ""}
          ${a.headline ? `<div style="margin-top: 4px; color: var(--border-muted);">${escapeHtml(a.headline)}</div>` : ""}
        </div>
      </div>
    `;
  });

  htmlBody += `
      </div>
      <p style="font-size: 12px; color: var(--text-dim); border-top: 1px solid var(--text-light); padding-top: 10px;">
        Live Command Map: <a href="${origin}/">${origin}/</a>
      </p>
    </div>
  `;

  try {
    const data = await apiRequest("/api/email/send", {
      method: "POST",
      body: {
        to: recipient,
        subject: `🚨 [SITREP] FarWarn Mission Control - ${state.currentAlerts.length} Active Threat(s)`,
        html: inlineCanonicalCssTokens(htmlBody),
        text
      }
    });
    // emoji-guard-allow-end
    if (data?.success) {
      showToast("Situation Report dispatched successfully via email!", "success");
      const notesEl = document.getElementById("sitrep-notes-input");
      if (notesEl) notesEl.value = "";
      closeSitRepModal();
    } else {
      const errMsg = `Email dispatch failed: ${data?.error || JSON.stringify(data)}`;
      setFieldError(recipInput, errMsg, { focus: true });
      showToast(errMsg, "error");
    }
  } catch (err) {
    const errMsg = `Failed to send Situation Report: ${formatApiError(err)}`;
    setFieldError(recipInput, errMsg, { focus: true });
    showToast(errMsg, "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}
