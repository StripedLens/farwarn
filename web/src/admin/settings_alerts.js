// web/src/admin/settings_alerts.js
// Screen 1: Alerts (User), one sub-page at a time: Alert types (presets, search, feeds grouped by
// hazard), Levels & sounds, Quiet hours & snooze (with per-level bypass), and All-clear.

import { ALERT_TIER_ORDER, ALERT_TIERS } from "../core/alert_tiers.js";
import {
  categoryIconName,
  feedIconName,
  groupCategoryEvents,
  groupFeedsBySection,
  hazardIcon
} from "../core/hazard_icons.js";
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

/** Joins a screen's sub-pages: the chosen one, or every one in order when none is named. */
export function renderSubPages(pages, subPage) {
  return `<section class="s4-section">${subPage && pages[subPage] !== undefined ? pages[subPage] : Object.values(pages).join("")}</section>`;
}

/** Technical details live in a feed's help pop-up, so its row can stay short. */
export function feedHelpDetails(feed) {
  const interval = `Polled every ${feed.cadenceMinutes} minutes.`;
  const text = String(feed.helpText || "");
  return `${/polled every/i.test(text) ? text : `${text} ${interval}`.trim()} Feed ID: ${feed.id}.`;
}

export const CHEVRON_ICON = `<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;

const PICKABLE_LEVELS = [...LEVEL_ORDER, "off"];

function renderLevelOptions(selected) {
  return PICKABLE_LEVELS.map(
    (l) => `<option value="${l}" ${selected === l ? "selected" : ""}>${LEVEL_META[l].label}</option>`
  ).join("");
}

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

const countLabel = (count) => `${count} alert${count === 1 ? "" : "s"}`;

function renderThreshold(t, feed, userAlerts) {
  let val = userAlerts;
  for (const p of t.path.split(".")) val = val?.[p];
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
      <div class="s4-param-row">
        <label class="s4-check" for="${inputId}">
          <input type="checkbox" id="${inputId}" ${val ? "checked" : ""} data-action="s4-update-threshold-bool" data-threshold-path="${escapeHtml(t.path)}">
          <span>${escapeHtml(t.label)}</span>
        </label>
        ${helpBtn}
      </div>
    `;
  }
  const control =
    t.type === "select"
      ? `<select id="${inputId}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${escapeHtml(t.path)}">
          ${(t.options || []).map((o) => `<option value="${escapeHtml(o.value)}" ${String(val) === String(o.value) ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
        </select>`
      : `<input type="number" id="${inputId}" class="s4-mono-input" min="${t.min}" max="${t.max}" step="${t.step}" value="${escapeHtml(val)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${escapeHtml(t.path)}">`;
  return `
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${inputId}">${escapeHtml(t.label)}${t.type !== "select" && t.unit ? ` (${escapeHtml(t.unit)})` : ""}</label>
        ${helpBtn}
      </div>
      ${control}
    </div>
  `;
}

function renderEventRow(ev, feed, catLevel, profile, userAlerts) {
  const cur = profile.eventOverrides?.[ev.key] || "";
  const effMeta = LEVEL_META[cur || catLevel] || LEVEL_META.standard;
  const rule = userAlerts?.notificationRules?.[ev.key] || {};
  const lifecycleBox = (field, text, title, ariaLabel) => `
    <label class="s4-check" title="${title}">
      <input type="checkbox" ${rule[field] === undefined || rule[field] ? "checked" : ""} aria-label="${ariaLabel} ${escapeHtml(ev.label)}" data-action="s4-update-lifecycle" data-event-key="${escapeHtml(ev.key)}" data-lifecycle-field="${field}"> ${text}
    </label>`;
  return `
    <div class="s4-event-row ${cur === "off" ? "is-muted" : ""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${escapeHtml(ev.label)}</span>
        ${renderHelpTrigger({
          id: `event:${ev.key}`,
          title: ev.plainLabel || ev.label,
          description: ev.description || `${ev.label} alerts from ${feed.label}.`,
          helpText: ev.helpText || ""
        })}
      </div>
      <div class="s4-event-controls">
        ${lifecycleBox("extended", "Updates", "Notify when this alert is updated or extended", "Notify on updates for")}
        ${lifecycleBox("ended", "Ended", "Notify when this alert ends (All-Clear)", "Notify when ended for")}
        <select class="s4-level-select ${effMeta.cls}" aria-label="Alert level for ${escapeHtml(ev.label)}" data-action="s4-set-event-override" data-event-key="${escapeHtml(ev.key)}">
          <option value="" ${!cur ? "selected" : ""}>Inherit (${LEVEL_META[catLevel]?.label || "Standard"})</option>
          ${renderLevelOptions(cur)}
        </select>
      </div>
    </div>
  `;
}

/**
 * Works out what a search or level filter leaves of one feed, or null when nothing matches.
 * The most specific match wins: naming an alert shows that alert, naming a category shows all of it.
 */
function narrowFeed(feed, { q, filterLevel, profile }) {
  const has = (...texts) => texts.some((text) => text && String(text).toLowerCase().includes(q));
  const overrides = new Map(getFeedOverrideEntries(feed, profile.eventOverrides));
  const levelMatches = (level, isCustom) =>
    filterLevel === "all" || (filterLevel === "customized" ? isCustom : level === filterLevel);

  const categories = (feed.categories?.length ? feed.categories : [{ id: feed.id, label: feed.label, events: [] }]).map(
    (cat) => {
      const catLevel = getFeedCategoryDefault(cat, feed, profile.categoryDefaults);
      const all = groupCategoryEvents(cat, feed.id).flatMap((group) =>
        group.events.map((ev) => ({ ev, named: Boolean(q) && has(ev.label, ev.plainLabel, group.label) }))
      );
      const allowed = all.filter(({ ev }) => {
        const override = overrides.get(ev.key) || overrides.get(String(ev.key).replace(/^wpc:/, "wpc_ero:"));
        return levelMatches(override || catLevel, Boolean(override));
      });
      const passes = all.length > 0 ? allowed.length > 0 : levelMatches(catLevel, overrides.size > 0);
      return { cat, passes, allowed, named: allowed.filter((e) => e.named), catNamed: Boolean(q) && has(cat.label) };
    }
  );

  const pick = (list, choose) =>
    new Map(list.map((entry) => [entry.cat.id, new Set(choose(entry).map(({ ev }) => ev.key))]));
  const passing = categories.filter((entry) => entry.passes);
  if (passing.length === 0) return null;
  if (!q) return { shown: pick(passing, (e) => e.allowed), open: true };

  const specific = passing.filter((entry) => entry.named.length > 0 || entry.catNamed);
  if (specific.length > 0) {
    return { shown: pick(specific, (e) => (e.named.length > 0 ? e.named : e.allowed)), open: true };
  }
  return has(feed.label, feed.plainLabel, feed.id) ? { shown: pick(passing, (e) => e.allowed), open: false } : null;
}

export function renderAlertsFeedList({
  userAlerts,
  catalog,
  feedStatus,
  search = "",
  filterLevel = "all",
  expandedFeedIds = new Set(),
  narrowToggledIds = new Set()
}) {
  const profile = userAlerts?.mobileAlertProfile || { tiers: {}, categoryDefaults: {}, eventOverrides: {} };
  const q = search.trim().toLowerCase();
  const isNarrowed = Boolean(q) || filterLevel !== "all";
  // While narrowed, matches open by themselves and clicks flip that; the usual open groups come back afterwards
  const isOpen = (id, narrowed) => (isNarrowed ? narrowed.open !== narrowToggledIds.has(id) : expandedFeedIds.has(id));

  const activeFeedCount = (catalog || []).filter(
    (feed) => userAlerts?.feeds?.[feed.id]?.enabled !== false && feedStatus?.[feed.id]?.enabled !== false
  ).length;

  const renderEvents = (cat, feed, shownKeys) => {
    const catLevel = getFeedCategoryDefault(cat, feed, profile.categoryDefaults);
    return groupCategoryEvents(cat, feed.id)
      .map((group) => {
        const events = shownKeys ? group.events.filter((ev) => shownKeys.has(ev.key)) : group.events;
        if (events.length === 0) return "";
        return `
          ${group.label ? `<h5 class="s4-hazard-title">${hazardIcon(group.icon)}<span>${escapeHtml(group.label)}</span></h5>` : ""}
          <div class="s4-event-list">${events.map((ev) => renderEventRow(ev, feed, catLevel, profile, userAlerts)).join("")}</div>
        `;
      })
      .join("");
  };

  const renderCategory = (cat, feed, narrowed) => {
    const id = `cat:${cat.id}`;
    const open = isOpen(id, narrowed);
    const total = (cat.events || []).length;
    const shownKeys = narrowed?.shown.get(cat.id);
    const level = getFeedCategoryDefault(cat, feed, profile.categoryDefaults);
    const customCount = (cat.events || []).filter((ev) => profile.eventOverrides?.[ev.key]).length;
    const count = shownKeys && shownKeys.size < total ? `${shownKeys.size} of ${countLabel(total)}` : countLabel(total);
    return `
      <div class="s4-category ${open ? "is-expanded" : ""}" data-category-id="${escapeHtml(cat.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${escapeHtml(id)}" aria-expanded="${open}">
            ${CHEVRON_ICON}${hazardIcon(categoryIconName(cat, feed.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${escapeHtml(cat.label)}</span>
            <span class="s4-muted-inline">${count}${customCount > 0 ? ` · ${customCount} custom` : ""}</span></span>
          </button>
          <select class="s4-level-select ${(LEVEL_META[level] || LEVEL_META.standard).cls}" aria-label="Default level for ${escapeHtml(cat.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${escapeHtml(cat.id)}">
            ${renderLevelOptions(level)}
          </select>
        </div>
        ${open ? `<div class="s4-category-body">${renderEvents(cat, feed, shownKeys)}</div>` : ""}
      </div>
    `;
  };

  const renderFeed = ({ feed, narrowed }) => {
    const isAdminDisabled = feedStatus?.[feed.id]?.enabled === false;
    const isEnabled = userAlerts?.feeds?.[feed.id]?.enabled !== false;
    const { level, isMixed } = getFeedDefaultState(feed, profile.categoryDefaults);
    const meta = isMixed ? { label: "Mixed", cls: "s4-lvl-mixed" } : LEVEL_META[level] || LEVEL_META.standard;
    const open = isOpen(feed.id, narrowed);
    const customCount = getFeedOverrideEntries(feed, profile.eventOverrides).length;
    const categories = (feed.categories || []).filter((cat) => !narrowed || narrowed.shown.has(cat.id));
    const total = (feed.categories || []).reduce((sum, cat) => sum + (cat.events || []).length, 0);
    const details = [total > 0 ? countLabel(total) : "", customCount > 0 ? `${customCount} custom` : ""].filter(
      Boolean
    );
    const thresholds = feed.thresholds || [];

    let bodyHtml = "";
    if (open) {
      const alertsHtml =
        (feed.categories || []).length > 1
          ? categories.map((cat) => renderCategory(cat, feed, narrowed)).join("")
          : categories.map((cat) => renderEvents(cat, feed, narrowed?.shown.get(cat.id))).join("");
      const thresholdsHtml =
        thresholds.length > 0
          ? `
        <div class="s4-detection">
          <h5 class="s4-block-heading">Detection settings</h5>
          <div class="s4-param-grid">${thresholds.map((t) => renderThreshold(t, feed, userAlerts)).join("")}</div>
        </div>`
          : "";
      bodyHtml = `
        <div class="s4-feed-expand">
          ${alertsHtml.trim() || thresholdsHtml ? alertsHtml + thresholdsHtml : `<div class="s4-muted-note">Every alert from this feed uses its ${meta.label} level.</div>`}
        </div>`;
    }

    return `
      <div class="s4-feed-row ${!isEnabled || isAdminDisabled ? "is-off" : ""} ${open ? "is-expanded" : ""}" data-feed-id="${escapeHtml(feed.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${escapeHtml(feed.id)}" aria-expanded="${open}">
            ${CHEVRON_ICON}${hazardIcon(feedIconName(feed.id), 18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${escapeHtml(feed.label)}</span>
            ${details.length > 0 ? `<span class="s4-muted-inline">${details.join(" · ")}</span>` : ""}
            ${isAdminDisabled ? `<span class="s4-warn-pill">Feed off</span>` : ""}</span>
          </button>
          <div class="s4-feed-controls">
            ${renderHelpTrigger({
              id: `feed:${feed.id}`,
              title: feed.plainLabel || feed.label,
              description:
                feed.description || `${feed.label} location alerts checked every ${feed.cadenceMinutes} minutes.`,
              helpText: feedHelpDetails(feed)
            })}
            <select class="s4-level-select ${meta.cls}" aria-label="Default level for ${escapeHtml(feed.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${escapeHtml(feed.id)}">
              ${isMixed ? `<option value="mixed" selected disabled>Mixed</option>` : ""}
              ${renderLevelOptions(isMixed ? "" : level)}
            </select>
            <label class="switch-toggle" title="Enable ${escapeHtml(feed.label)}">
              <input type="checkbox" aria-label="Enable ${escapeHtml(feed.label)}" ${isEnabled ? "checked" : ""} data-change-action="s4ToggleUserFeed" data-action-arg="${escapeHtml(feed.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
  };

  let filteredCount = 0;
  const html = groupFeedsBySection(catalog)
    .map((section) => {
      const rows = section.feeds
        .map((feed) => ({ feed, narrowed: isNarrowed ? narrowFeed(feed, { q, filterLevel, profile }) : null }))
        .filter(({ narrowed }) => !isNarrowed || narrowed);
      if (rows.length === 0) return "";
      filteredCount += rows.length;
      return `
        <section class="s4-feed-section">
          <h4 class="s4-feed-section-title">${escapeHtml(section.label)}</h4>
          ${rows.map(renderFeed).join("")}
        </section>
      `;
    })
    .join("");

  return {
    html: html || `<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>`,
    filteredCount,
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
  expandedFeedIds = new Set(),
  narrowToggledIds = new Set(),
  subPage = null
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

  const levelEditorHtml = `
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
  `;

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
    expandedFeedIds,
    narrowToggledIds
  });

  const typesPage = `
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h3>Alert Types (<span data-s4-feed-count>${filteredCount}</span>)</h3>
            <span class="s4-muted-inline">${activeFeedCount} active</span>
            ${renderHelpTrigger({
              id: "section:alert-feeds",
              title: "Alert Types",
              description:
                "Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",
              helpText:
                "Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."
            })}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${expandedFeedIds.size > 0 ? "Collapse All" : "Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset…</option>
              ${Object.entries(POSTURE_PRESETS)
                .map(([k, p]) => `<option value="${k}">${escapeHtml(p.label)}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types…" value="${escapeHtml(search)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all", ...PICKABLE_LEVELS, "customized"]
              .map(
                (f) => `
              <button type="button" class="s4-chip ${filterLevel === f ? "active" : ""}" aria-pressed="${filterLevel === f}" data-click-action="s4SetFilter" data-action-arg="${f}">${f === "all" ? "All" : f === "customized" ? "Custom" : LEVEL_META[f].label}</button>
            `
              )
              .join("")}
          </div>
        </div>
        <div class="s4-feed-list">${feedListHtml}</div>
      </div>
  `;

  const levelsPage = `
      <div class="s4-card">
        <div class="s4-card-head">
          <h3>Levels &amp; Sounds</h3>
        </div>
        <p class="s4-muted">How each alert level reaches you on your signed-in devices.</p>
        ${levelEditorHtml}
      </div>
  `;

  const quietPage = `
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
          <div class="s4-mt-md">${buildQuietTimelineHtml(qh)}</div>
          <div class="s4-qh-grid s4-mt-md">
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
  `;

  const allClearPage = `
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
            <label class="s4-field s4-field-short s4-mt-md">
              <span>All-Clear Level</span>
              <select data-change-action="s4UpdateAllClearValue" data-action-arg="defaultLevel">
                ${renderLevelOptions(ac.defaultLevel || "subtle")}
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
                    ${renderLevelOptions(ac.perLevel?.[srcLvl] || ac.defaultLevel || "subtle")}
                  </select>
                </div>
              `
              ).join("")}
            </div>
          `
          }
        </div>
  `;

  return renderSubPages({ types: typesPage, levels: levelsPage, quiet: quietPage, allclear: allClearPage }, subPage);
}
