// web/src/admin/settings_alerts.js
// Screen 1: Alerts (User) — Posture Presets, 4-Level Profiles with Web Audio preview,
// 12-Feed Collapsible Hazard Cards (no map-only layers, no reminders),
// Quiet Hours 24h timeline + per-level bypass toggles, Snooze, and Uniform/Per-Level All-Clear.

import { ALERT_TIER_ORDER, ALERT_TIERS } from "../core/alert_tiers.js";
import { escapeHtml, showToast } from "../core/utils.js";

export const LEVEL_META = Object.freeze({
  critical: {
    label: ALERT_TIERS.critical.label,
    color: ALERT_TIERS.critical.color,
    cls: ALERT_TIERS.critical.settingsCls
  },
  urgent: { label: ALERT_TIERS.urgent.label, color: ALERT_TIERS.urgent.color, cls: ALERT_TIERS.urgent.settingsCls },
  standard: {
    label: ALERT_TIERS.standard.label,
    color: ALERT_TIERS.standard.color,
    cls: ALERT_TIERS.standard.settingsCls
  },
  subtle: { label: ALERT_TIERS.subtle.label, color: ALERT_TIERS.subtle.color, cls: ALERT_TIERS.subtle.settingsCls },
  off: { label: "Off", color: "var(--urgency-off)", cls: "s4-lvl-off" }
});

export const LEVEL_ORDER = [...ALERT_TIER_ORDER];

export const DEFAULT_SOUND_CATALOG = Object.freeze([
  { id: "eas_attention", label: "Attention Tone" },
  { id: "klaxon_pulse", label: "Pulsing Tone" },
  { id: "high_low_siren", label: "High-Low Tone" },
  { id: "classic_bell", label: "Classic Bell" },
  { id: "urgent_triad", label: "Ascending Triad" },
  { id: "double_ping", label: "Double Ping" },
  { id: "radar_blip", label: "Radar Ping" },
  { id: "soft_chime", label: "Soft Chime" },
  { id: "none", label: "Silent (No Sound)" }
]);

export function renderHelpTrigger({ id, title, description, helpText = "" }) {
  if (!title || !description) return "";
  return `<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${escapeHtml(id || title)}" data-help-title="${escapeHtml(title)}" data-help-desc="${escapeHtml(description)}" data-help-extra="${escapeHtml(helpText)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${escapeHtml(title)}">i</button>`;
}

const FEED_ICONS = Object.freeze({
  nws: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  spc: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  wpc: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 17.5 8h-1.8A7 7 0 1 0 4 14.9"/><path d="M8 19v2"/><path d="M12 17v4"/><path d="M16 19v2"/></svg>`,
  usgs: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  nifc: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  nhc: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2a10 10 0 0 1 9.5 6.8"/><path d="M12 22a10 10 0 0 1-9.5-6.8"/></svg>`,
  tsunami: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 16c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 11c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/></svg>`,
  airnow: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/></svg>`,
  space: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/></svg>`,
  ipaws: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  gdelt: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`
});

export const POSTURE_PRESETS = Object.freeze({
  critical_24x7: {
    label: "High-Alert (24/7)",
    bypassLevels: ["critical", "urgent"],
    allClearDefault: "standard",
    categoryDefaults: {
      nws_severe: "critical",
      nws_tropical: "critical",
      nws_flood: "urgent",
      nws_winter: "standard",
      nws_fire_wind: "urgent",
      nws_marine_other: "standard",
      spc: "standard",
      wpc: "standard",
      usgs: "urgent",
      nifc: "urgent",
      nhc: "critical",
      tsunami: "critical",
      airnow: "subtle",
      space: "subtle",
      ipaws: "critical",
      gdelt: "subtle"
    }
  },
  balanced: {
    label: "Balanced",
    bypassLevels: ["critical"],
    allClearDefault: "subtle",
    categoryDefaults: {
      nws_severe: "urgent",
      nws_tropical: "urgent",
      nws_flood: "urgent",
      nws_winter: "standard",
      nws_fire_wind: "standard",
      nws_marine_other: "subtle",
      spc: "subtle",
      wpc: "subtle",
      usgs: "urgent",
      nifc: "urgent",
      nhc: "urgent",
      tsunami: "critical",
      airnow: "subtle",
      space: "subtle",
      ipaws: "critical",
      gdelt: "subtle"
    }
  },
  emergency_only: {
    label: "Critical Only",
    bypassLevels: ["critical"],
    allClearDefault: "off",
    categoryDefaults: {
      nws_severe: "urgent",
      nws_tropical: "urgent",
      nws_flood: "standard",
      nws_winter: "off",
      nws_fire_wind: "off",
      nws_marine_other: "off",
      spc: "off",
      wpc: "off",
      usgs: "urgent",
      nifc: "urgent",
      nhc: "urgent",
      tsunami: "critical",
      airnow: "off",
      space: "off",
      ipaws: "critical",
      gdelt: "off"
    }
  }
});

let audioCtx = null;
export function previewLevelTone(soundId = "double_ping") {
  if (soundId === "none") {
    showToast("Notice level is silent (no audio preview).");
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const freqMap = {
      eas_attention: [853, "square", 0.35],
      klaxon_pulse: [660, "sawtooth", 0.3],
      high_low_siren: [740, "triangle", 0.3],
      classic_bell: [980, "sine", 0.25],
      urgent_triad: [660, "triangle", 0.25],
      double_ping: [523, "sine", 0.2],
      radar_blip: [784, "sine", 0.18],
      soft_chime: [440, "sine", 0.16]
    };
    const [freq, type, dur] = freqMap[soundId] || [523, "sine", 0.2];
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch {
    showToast("Audio preview unavailable in this browser.");
  }
}

function buildQuietTimelineHtml(qh = {}) {
  const toPct = (hhmm, fallback) => {
    const m = String(hhmm || fallback).match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return 0;
    return Math.min(100, Math.max(0, ((Number(m[1]) * 60 + Number(m[2])) / 1440) * 100));
  };
  const enabled = qh.enabled !== false;
  const start = toPct(qh.startTime, "20:00");
  const end = toPct(qh.endTime, "08:00");
  const spans = !enabled
    ? []
    : start > end
      ? [
          [start, 100 - start],
          [0, end]
        ]
      : [[start, Math.max(0, end - start)]];
  const bars = spans
    .map(([l, w]) => `<div class="s4-qh-band" style="left:${l.toFixed(2)}%;width:${w.toFixed(2)}%;"></div>`)
    .join("");
  return `
    <div class="s4-qh-track" aria-label="24-hour quiet hours timeline">
      ${bars}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `;
}

const IANA_TIMEZONES = Object.freeze([
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Chicago", label: "America/Chicago (CT)" },
  { value: "America/Denver", label: "America/Denver (MT)" },
  { value: "America/Phoenix", label: "America/Phoenix (MST)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "America/Anchorage", label: "America/Anchorage (AKT)" },
  { value: "America/Adak", label: "America/Adak (HST/HDT)" },
  { value: "Pacific/Honolulu", label: "Pacific/Honolulu (HST)" },
  { value: "America/Puerto_Rico", label: "America/Puerto_Rico (AST)" },
  { value: "UTC", label: "UTC" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Europe/Berlin", label: "Europe/Berlin (CET)" },
  { value: "Asia/Tokyo", label: "Asia/Tokyo (JST)" },
  { value: "Australia/Sydney", label: "Australia/Sydney (AET)" }
]);

function getFeedCategoryDefault(cat, feed, categoryDefaults = {}) {
  const catId = cat?.id || feed.id;
  if (categoryDefaults?.[catId]) return categoryDefaults[catId];
  if (catId === "wpc" && categoryDefaults?.wpc_ero) return categoryDefaults.wpc_ero;
  return cat?.defaultLevel || feed.defaultLevel || "standard";
}

function getFeedDefaultState(feed, categoryDefaults = {}) {
  const cats = Array.isArray(feed.categories) && feed.categories.length > 0 ? feed.categories : null;
  if (!cats) {
    const lvl =
      categoryDefaults?.[feed.id] ||
      (feed.id === "wpc" ? categoryDefaults?.wpc_ero : null) ||
      feed.defaultLevel ||
      "standard";
    return { level: lvl, isMixed: false, categoryLevels: [lvl] };
  }
  const categoryLevels = cats.map((cat) => getFeedCategoryDefault(cat, feed, categoryDefaults));
  const unique = new Set(categoryLevels);
  if (unique.size > 1) {
    return { level: "mixed", isMixed: true, categoryLevels };
  }
  return { level: categoryLevels[0], isMixed: false, categoryLevels };
}

function getFeedEventKeys(feed) {
  const keys = new Set();
  for (const cat of feed.categories || []) {
    for (const ev of cat.events || []) {
      if (ev?.key) keys.add(ev.key);
    }
  }
  return keys;
}

function getFeedOverrideEntries(feed, eventOverrides = {}) {
  const keySet = getFeedEventKeys(feed);
  const entries = Object.entries(eventOverrides || {});
  if (keySet.size > 0) {
    return entries.filter(([k]) => {
      if (keySet.has(k)) return true;
      if (feed.id === "wpc" && k.startsWith("wpc_ero:")) {
        return keySet.has(`wpc:${k.slice("wpc_ero:".length)}`);
      }
      return false;
    });
  }
  return entries.filter(([k]) => k.startsWith(`${feed.id}:`));
}

export function renderAlertsFeedList({
  userAlerts,
  catalog,
  feedStatus,
  search = "",
  filterLevel = "all",
  expandedFeedId = null,
  expandedFeedIds = null
}) {
  const profile = userAlerts?.mobileAlertProfile || { tiers: {}, categoryDefaults: {}, eventOverrides: {} };
  const q = search.trim().toLowerCase();
  const expandedSet =
    expandedFeedIds instanceof Set ? expandedFeedIds : expandedFeedId ? new Set([expandedFeedId]) : new Set();

  const filteredFeeds = (catalog || []).filter((feed) => {
    const { categoryLevels } = getFeedDefaultState(feed, profile.categoryDefaults);
    const feedOverrides = getFeedOverrideEntries(feed, profile.eventOverrides);
    const matchesQ =
      !q ||
      feed.label.toLowerCase().includes(q) ||
      feed.id.toLowerCase().includes(q) ||
      (feed.categories || []).some(
        (c) =>
          (c.label && c.label.toLowerCase().includes(q)) ||
          (c.events || []).some((e) => e.label.toLowerCase().includes(q))
      );
    if (!matchesQ) return false;
    if (filterLevel === "all") return true;
    if (filterLevel === "customized") {
      return feedOverrides.length > 0;
    }
    return categoryLevels.includes(filterLevel) || feedOverrides.some(([, v]) => v === filterLevel);
  });

  const activeFeedCount = (catalog || []).filter(
    (feed) => userAlerts?.feeds?.[feed.id]?.enabled !== false && feedStatus?.[feed.id]?.enabled !== false
  ).length;

  const feedRowsHtml = filteredFeeds
    .map((feed, idx) => {
      const isAdminDisabled = feedStatus?.[feed.id]?.enabled === false;
      const isEnabled = userAlerts?.feeds?.[feed.id]?.enabled !== false;
      const { level: defLvl, isMixed } = getFeedDefaultState(feed, profile.categoryDefaults);
      const meta = isMixed ? { label: "Mixed", cls: "s4-lvl-mixed" } : LEVEL_META[defLvl] || LEVEL_META.standard;
      const isExpanded = expandedSet.has(feed.id);
      const overrideCount = getFeedOverrideEntries(feed, profile.eventOverrides).length;
      const iconSvg = FEED_ICONS[feed.id] || FEED_ICONS.nws;
      const hasThresholds = (feed.thresholds || []).length > 0;
      const hasEvents = (feed.categories || []).some((c) => (c.events || []).length > 0);
      const hasSubcategories = (feed.categories || []).length > 1;

      const subcategoriesBlock = hasSubcategories
        ? `
          <div class="s4-subcat-box">
            <div class="s4-subhead">Subcategory Defaults</div>
            <div class="s4-subcat-grid">
              ${feed.categories
                .map((cat) => {
                  const catLvl = getFeedCategoryDefault(cat, feed, profile.categoryDefaults);
                  const catMeta = LEVEL_META[catLvl] || LEVEL_META.standard;
                  return `
                    <div class="s4-subcat-row">
                      <span class="s4-subcat-name">${escapeHtml(cat.label)}</span>
                      <select class="s4-level-select ${catMeta.cls}" aria-label="Default level for ${escapeHtml(cat.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${escapeHtml(cat.id)}">
                        ${["critical", "urgent", "standard", "subtle", "off"].map((l) => `<option value="${l}" ${catLvl === l ? "selected" : ""}>${LEVEL_META[l].label}</option>`).join("")}
                      </select>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `
        : "";

      const thresholdsBlock = hasThresholds
        ? `
          <div class="s4-feed-col">
            <div class="s4-subhead">Detection Parameters</div>
            <div class="s4-param-grid">
              ${feed.thresholds
                .map((t) => {
                  const parts = t.path.split(".");
                  let val = userAlerts;
                  for (const p of parts) val = val?.[p];
                  if (val === undefined) val = t.default;
                  const inputId = `s4-thresh-${feed.id}-${t.key}`.replace(/[^a-zA-Z0-9_-]/g, "_");
                  const helpBtn = renderHelpTrigger({
                    id: `thresh:${feed.id}:${t.key}`,
                    title: t.plainLabel || t.label,
                    description: t.description || `Configures ${t.label} for ${feed.label}.`,
                    helpText: t.helpText || ""
                  });
                  if (t.type === "boolean") {
                    return `
                      <div class="s4-param-tile s4-param-tile-bool">
                        <label class="s4-check" for="${inputId}">
                          <input type="checkbox" id="${inputId}" ${val ? "checked" : ""} data-action="s4-update-threshold-bool" data-threshold-path="${escapeHtml(t.path)}">
                          <span>${escapeHtml(t.label)}</span>
                        </label>
                        ${helpBtn}
                      </div>
                    `;
                  }
                  if (t.type === "select") {
                    return `
                      <div class="s4-param-tile s4-field">
                        <div class="s4-field-label-row">
                          <label for="${inputId}">${escapeHtml(t.label)}</label>
                          ${helpBtn}
                        </div>
                        <select id="${inputId}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${escapeHtml(t.path)}">
                          ${(t.options || []).map((o) => `<option value="${escapeHtml(o.value)}" ${String(val) === String(o.value) ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
                        </select>
                      </div>
                    `;
                  }
                  return `
                    <div class="s4-param-tile s4-field">
                      <div class="s4-field-label-row">
                        <label for="${inputId}">${escapeHtml(t.label)}${t.unit ? ` (${escapeHtml(t.unit)})` : ""}</label>
                        ${helpBtn}
                      </div>
                      <input type="number" id="${inputId}" class="s4-mono-input" min="${t.min}" max="${t.max}" step="${t.step}" value="${escapeHtml(val)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${escapeHtml(t.path)}">
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `
        : "";

      const eventsBlock = hasEvents
        ? `
          <div class="s4-feed-col">
            <div class="s4-subhead">Severity Tiers &amp; Lifecycle Rules</div>
            <div class="s4-event-list">
              ${feed.categories
                .map((cat) => {
                  const catDefLvl = getFeedCategoryDefault(cat, feed, profile.categoryDefaults);
                  return (cat.events || [])
                    .map((ev) => {
                      const cur = profile.eventOverrides?.[ev.key] || "";
                      const effLvl = cur || catDefLvl;
                      const effMeta = LEVEL_META[effLvl] || LEVEL_META.standard;
                      const rule = userAlerts?.notificationRules?.[ev.key] || {};
                      const extOn = rule.extended !== undefined ? Boolean(rule.extended) : true;
                      const endOn = rule.ended !== undefined ? Boolean(rule.ended) : true;
                      const evHelpBtn = renderHelpTrigger({
                        id: `event:${ev.key}`,
                        title: ev.plainLabel || ev.label,
                        description: ev.description || `${ev.label} alerts from ${feed.label}.`,
                        helpText: ev.helpText || ""
                      });
                      return `
                        <div class="s4-event-row ${cur === "off" ? "is-muted" : ""}">
                          <div class="s4-event-name-wrap">
                            <span class="s4-event-name">${escapeHtml(ev.label)}</span>
                            ${evHelpBtn}
                          </div>
                          <div class="s4-event-controls">
                            <label class="s4-mini-pill ${extOn ? "active" : ""}" title="Notify when this alert is updated or extended">
                              <input type="checkbox" ${extOn ? "checked" : ""} aria-label="Notify on updates for ${escapeHtml(ev.label)}" data-action="s4-update-lifecycle" data-event-key="${escapeHtml(ev.key)}" data-lifecycle-field="extended"> Updates
                            </label>
                            <label class="s4-mini-pill ${endOn ? "active" : ""}" title="Notify when this alert ends (All-Clear)">
                              <input type="checkbox" ${endOn ? "checked" : ""} aria-label="Notify when ended for ${escapeHtml(ev.label)}" data-action="s4-update-lifecycle" data-event-key="${escapeHtml(ev.key)}" data-lifecycle-field="ended"> Ended
                            </label>
                            <select class="s4-level-select ${effMeta.cls}" aria-label="Alert level for ${escapeHtml(ev.label)}" data-action="s4-set-event-override" data-event-key="${escapeHtml(ev.key)}">
                              <option value="" ${!cur ? "selected" : ""}>Inherit (${LEVEL_META[catDefLvl]?.label || "Standard"})</option>
                              ${["critical", "urgent", "standard", "subtle", "off"].map((l) => `<option value="${l}" ${cur === l ? "selected" : ""}>${LEVEL_META[l].label}</option>`).join("")}
                            </select>
                          </div>
                        </div>
                      `;
                    })
                    .join("");
                })
                .join("")}
            </div>
          </div>
        `
        : "";

      const expandedHtml = isExpanded
        ? `
      <div class="s4-feed-expand">
        ${subcategoriesBlock}
        ${
          hasEvents || hasThresholds
            ? `<div class="s4-feed-body-grid ${hasEvents && hasThresholds ? "is-two-col" : ""}">${eventsBlock}${thresholdsBlock}</div>`
            : `<div class="s4-muted-note">Uses feed-level default (${meta.label}) across all monitored locations.</div>`
        }
      </div>
        `
        : "";

      const feedHelpBtn = renderHelpTrigger({
        id: `feed:${feed.id}`,
        title: feed.plainLabel || feed.label,
        description: feed.description || `${feed.label} location alerts checked every ${feed.cadenceMinutes} minutes.`,
        helpText: feed.helpText || `Polled every ${feed.cadenceMinutes} minutes.`
      });

      return `
      <div class="s4-feed-row s4-feed-card ${!isEnabled || isAdminDisabled ? "is-off" : ""} ${isExpanded ? "is-expanded" : ""}" data-feed-id="${escapeHtml(feed.id)}">
        <div class="s4-feed-head">
          <label class="switch-toggle" title="Enable ${escapeHtml(feed.label)}">
            <input type="checkbox" aria-label="Enable ${escapeHtml(feed.label)}" ${isEnabled ? "checked" : ""} data-change-action="s4ToggleUserFeed" data-action-arg="${escapeHtml(feed.id)}">
            <span class="switch-slider"></span>
          </label>
          <span class="s4-feed-icon ${meta.cls}">${iconSvg}</span>
          <button type="button" class="s4-feed-title-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${escapeHtml(feed.id)}">
            <span class="s4-feed-name">${idx + 1}. ${escapeHtml(feed.label)}</span>
            <span class="s4-mono-pill">${escapeHtml(feed.id)} · every ${feed.cadenceMinutes}m</span>
            ${isAdminDisabled ? `<span class="s4-warn-pill">Feed off</span>` : ""}
            ${overrideCount > 0 ? `<span class="s4-subtle-pill">${overrideCount} custom</span>` : ""}
          </button>
          ${feedHelpBtn}
          <select class="s4-level-select ${meta.cls}" aria-label="Default level for ${escapeHtml(feed.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${escapeHtml(feed.id)}">
            ${isMixed ? `<option value="mixed" selected disabled>Mixed</option>` : ""}
            ${["critical", "urgent", "standard", "subtle", "off"].map((l) => `<option value="${l}" ${!isMixed && defLvl === l ? "selected" : ""}>${LEVEL_META[l].label}</option>`).join("")}
          </select>
          <button type="button" class="s4-btn-icon" data-action="s4-toggle-expand-feed" data-feed-id="${escapeHtml(feed.id)}" aria-expanded="${isExpanded ? "true" : "false"}" aria-label="${isExpanded ? "Collapse" : "Expand"} ${escapeHtml(feed.label)}">${isExpanded ? "▴" : "▾"}</button>
        </div>
        ${expandedHtml}
      </div>
    `;
    })
    .join("");

  return {
    html: feedRowsHtml || `<div class="s4-muted-note">No feeds match your filter.</div>`,
    filteredCount: filteredFeeds.length,
    activeFeedCount
  };
}

export function renderAlertsScreen({
  userAlerts,
  catalog,
  soundCatalog = null,
  feedStatus,
  search = "",
  filterLevel = "all",
  expandedFeedId = null,
  expandedFeedIds = null,
  showLevelEditor = false
}) {
  const soundOptions = Array.isArray(soundCatalog) && soundCatalog.length > 0 ? soundCatalog : DEFAULT_SOUND_CATALOG;
  const profile = userAlerts?.mobileAlertProfile || { tiers: {}, categoryDefaults: {}, eventOverrides: {} };
  const qh = userAlerts?.quietHours || {
    enabled: true,
    startTime: "20:00",
    endTime: "08:00",
    bypassLevels: ["critical"]
  };
  const currentTz = userAlerts?.timeZone || "America/New_York";
  const tzOptions = IANA_TIMEZONES.some((t) => t.value === currentTz)
    ? IANA_TIMEZONES
    : [{ value: currentTz, label: currentTz }, ...IANA_TIMEZONES];
  const ac = userAlerts?.allClear || { mode: "uniform", defaultLevel: "subtle", perLevel: {} };
  const snooze = userAlerts?.snooze || { untilIso: null, criticalBypass: true };
  const snoozeActive = snooze.untilIso && new Date(snooze.untilIso).getTime() > Date.now();

  const expandedSet =
    expandedFeedIds instanceof Set ? expandedFeedIds : expandedFeedId ? new Set([expandedFeedId]) : new Set();
  const anyExpanded = expandedSet.size > 0;

  const levelEditorHtml = showLevelEditor
    ? `
    <div class="s4-level-editor">
      ${LEVEL_ORDER.map((lvl) => {
        const meta = LEVEL_META[lvl];
        const cfg = profile.tiers?.[lvl] || {};
        return `
          <div class="s4-tier-card" data-level="${lvl}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${meta.cls}">
                <span class="s4-level-dot ${meta.cls}"></span>
                ${meta.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${escapeHtml(cfg.soundId || "double_ping")}">Preview Sound</button>
            </div>
            <div class="s4-tier-grid">
              <label class="s4-field">
                <span>Delivery Mode</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${lvl}" data-action-arg2="mode">
                  <option value="alarm" ${cfg.mode === "alarm" ? "selected" : ""}>Full-Screen Alarm</option>
                  <option value="notification" ${cfg.mode === "notification" ? "selected" : ""}>Notification Banner</option>
                  <option value="silent" ${cfg.mode === "silent" ? "selected" : ""}>Silent Shade Only</option>
                </select>
              </label>
              <label class="s4-field">
                <span>Alert Sound</span>
                <select aria-label="${meta.label} Alert Sound" data-change-action="s4UpdateTierFieldValue" data-action-arg="${lvl}" data-action-arg2="soundId">
                  ${soundOptions
                    .map(
                      (s) => `
                    <option value="${escapeHtml(s.id)}" ${(cfg.soundId || "double_ping") === s.id ? "selected" : ""}>${escapeHtml(s.label)}</option>
                  `
                    )
                    .join("")}
                </select>
              </label>
              <label class="s4-field">
                <span>Vibration</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${lvl}" data-action-arg2="vibrate">
                  <option value="constant" ${cfg.vibrate === "constant" ? "selected" : ""}>Constant</option>
                  <option value="once" ${cfg.vibrate === "once" ? "selected" : ""}>Once</option>
                  <option value="none" ${cfg.vibrate === "none" ? "selected" : ""}>None</option>
                </select>
              </label>
              <label class="s4-field">
                <span data-s4-volume-label="${lvl}">Volume (${Math.round((cfg.overrideVolume ?? 0.8) * 100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${cfg.overrideVolume ?? 0.8}" data-input-action="s4UpdateTierFieldNumber" data-action-arg="${lvl}" data-action-arg2="overrideVolume">
              </label>
            </div>
            <div class="s4-tier-checks">
              <label class="s4-check"><input type="checkbox" ${cfg.overrideSilent ? "checked" : ""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${lvl}" data-action-arg2="overrideSilent"> Override Silent Mode</label>
              <label class="s4-check"><input type="checkbox" ${cfg.bypassDnd ? "checked" : ""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${lvl}" data-action-arg2="bypassDnd"> Bypass Do Not Disturb</label>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `
    : "";

  const {
    html: feedListHtml,
    filteredCount,
    activeFeedCount
  } = renderAlertsFeedList({
    userAlerts,
    catalog,
    feedStatus,
    search,
    filterLevel,
    expandedFeedId,
    expandedFeedIds
  });

  return `
    <section class="s4-section">
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h3>Alert Feeds &amp; Rules (<span data-s4-feed-count>${filteredCount}</span>)</h3>
            <span class="s4-healthy-pill">${activeFeedCount} active</span>
            ${renderHelpTrigger({
              id: "section:alert-feeds",
              title: "Alert Feeds & Rules",
              description:
                "Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",
              helpText:
                "Updates = notify when an active alert expands or changes. Ended = notify when an alert expires."
            })}
          </div>
          <div class="s4-row-actions-inline">
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset…</option>
              ${Object.entries(POSTURE_PRESETS)
                .map(([k, p]) => `<option value="${k}">${escapeHtml(p.label)}</option>`)
                .join("")}
            </select>
            <button type="button" class="s4-btn-secondary" data-click-action="s4ToggleLevelEditor">${showLevelEditor ? "Hide Levels" : "Customize 4 Levels"}</button>
            <span class="s4-muted">Map-only layers live in the Map dock.</span>
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds">${anyExpanded ? "Collapse All" : "Expand All"}</button>
          </div>
        </div>
        ${levelEditorHtml}
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types…" value="${escapeHtml(search)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all", "critical", "urgent", "standard", "subtle", "off", "customized"]
              .map(
                (f) => `
              <button type="button" class="s4-chip ${filterLevel === f ? "active" : ""}" data-click-action="s4SetFilter" data-action-arg="${f}">${f === "all" ? "All" : f === "customized" ? "Custom" : LEVEL_META[f].label}</button>
            `
              )
              .join("")}
          </div>
        </div>
        <div class="s4-feed-list">${feedListHtml}</div>
      </div>

      <div class="s4-two-col">
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>Quiet Hours &amp; Snooze</h3>
              ${renderHelpTrigger({
                id: "section:quiet-hours",
                title: "Quiet Hours & Snooze",
                description:
                  "Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",
                helpText: "By default, Critical alerts bypass Quiet Hours."
              })}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${qh.enabled !== false ? "checked" : ""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          ${buildQuietTimelineHtml(qh)}
          <div class="s4-qh-grid s4-mt-sm">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${escapeHtml(qh.startTime || "20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${escapeHtml(qh.endTime || "08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${tzOptions.map((tz) => `<option value="${escapeHtml(tz.value)}" ${currentTz === tz.value ? "selected" : ""}>${escapeHtml(tz.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${LEVEL_ORDER.map((lvl) => {
              const checked = (qh.bypassLevels || ["critical"]).includes(lvl);
              return `<label class="s4-check"><input type="checkbox" ${checked ? "checked" : ""} data-change-action="s4ToggleQuietBypass" data-action-arg="${lvl}"> ${LEVEL_META[lvl].label}</label>`;
            }).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${snoozeActive ? "Clear Snooze" : "Off"}</button>
          </div>
          ${snoozeActive ? `<p class="s4-muted s4-mt-xs">Snoozed until ${escapeHtml(new Date(snooze.untilIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))}.</p>` : ""}
        </div>

        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>All-Clear Notifications</h3>
              ${renderHelpTrigger({
                id: "section:all-clear",
                title: "All-Clear Notifications",
                description:
                  "Choose how you are notified when an active alert affecting a tracked location ends or expires.",
                helpText: "Use Uniform for one shared level, or Customize per level to vary by original alert severity."
              })}
            </div>
            <select class="s4-level-select" aria-label="All-Clear mode" data-change-action="s4UpdateAllClearValue" data-action-arg="mode">
              <option value="uniform" ${ac.mode !== "per_level" ? "selected" : ""}>Same for all levels</option>
              <option value="per_level" ${ac.mode === "per_level" ? "selected" : ""}>Customize per level</option>
            </select>
          </div>
          ${
            ac.mode !== "per_level"
              ? `
            <label class="s4-field">
              <span>All-Clear Level</span>
              <select data-change-action="s4UpdateAllClearValue" data-action-arg="defaultLevel">
                ${["critical", "urgent", "standard", "subtle", "off"].map((l) => `<option value="${l}" ${(ac.defaultLevel || "subtle") === l ? "selected" : ""}>${LEVEL_META[l].label}</option>`).join("")}
              </select>
            </label>
          `
              : `
            <div class="s4-event-list">
              ${LEVEL_ORDER.map(
                (srcLvl) => `
                <div class="s4-event-row">
                  <span>When a <strong>${LEVEL_META[srcLvl].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${LEVEL_META[srcLvl].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${srcLvl}">
                    ${["critical", "urgent", "standard", "subtle", "off"].map((l) => `<option value="${l}" ${(ac.perLevel?.[srcLvl] || ac.defaultLevel || "subtle") === l ? "selected" : ""}>${LEVEL_META[l].label}</option>`).join("")}
                  </select>
                </div>
              `
              ).join("")}
            </div>
          `
          }
        </div>
      </div>
    </section>
  `;
}
