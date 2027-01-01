// web/src/admin/settings_unified.js
// Unified 4-Screen Settings Orchestrator (Web):
//   1. Alerts (User)         -> GET/PUT /api/me/alerts
//   2. Dispatch (User)       -> GET/PUT /api/me/contacts + POST /api/me/contacts/:method/test
//   3. Feed Endpoints (Admin)-> GET/PUT /api/admin/feeds + POST /api/admin/feeds/:id/test
//   4. Dispatchers (Admin)   -> GET/PUT /api/admin/dispatchers + POST /api/admin/dispatchers/:id/test

import { apiRequest } from "../core/api.js";
import { showConfirmDialog, showPromptDialog } from "../core/dialogs.js";
import { state } from "../core/state.js";
import { escapeHtml, showToast } from "../core/utils.js";
import { clearFieldError } from "../core/formValidation.js";
import { POSTURE_PRESETS, previewLevelTone, renderAlertsFeedList, renderAlertsScreen } from "./settings_alerts.js";
import { renderContactsScreen } from "./settings_contacts.js";
import { renderDispatchersScreen } from "./settings_dispatchers.js";
import { renderFeedsScreen } from "./settings_feeds.js";
import { FLIGHT_SOURCE_NAMES } from "../radar/flight-usage.js";
import { renderMapDataScreen } from "./settings_map.js";

const s4 = {
  loaded: false,
  activeTab: "alerts", // alerts | contacts | map | feeds | dispatchers
  subPages: { alerts: "types", contacts: "app", feeds: "feeds", dispatchers: "push" },
  userAlerts: null,
  origUserAlerts: null,
  userContacts: null,
  origUserContacts: null,
  systemFeeds: null,
  origSystemFeeds: null,
  systemDispatchers: null,
  origSystemDispatchers: null,
  dispatcherAvailability: {},
  feedStatus: null,
  catalog: [],
  soundCatalog: [],
  search: "",
  filterLevel: "all",
  expandedFeedIds: new Set(), // feed ids, plus `cat:<id>` for hazard categories
  narrowToggledIds: new Set(), // groups opened or closed by hand during the current search or filter
  expandedFeedConfigId: null,
  expandedDispatcherId: null,
  dirtySlices: new Set(),
  testResults: {},
  testingKeys: new Set(),
  loadErrors: { feeds: null, dispatchers: null },
  retryingSlices: new Set(),
  savingAll: false,
  pendingMutations: new Set(),
  fieldErrors: {},
  formError: "",
  flightUsage: null,
  flightTestMessage: ""
};

const boundSettingsInputRoots = new WeakSet();

const SLICE_LABELS = Object.freeze({
  alerts: "Alerts",
  contacts: "Dispatch",
  feeds: "Feed Endpoints",
  dispatchers: "Dispatchers"
});

export function hasUnsavedSettingsChanges() {
  return s4.dirtySlices.size > 0;
}

export function getDirtySettingsSlices() {
  return Array.from(s4.dirtySlices);
}

export function getDirtySettingsLabels() {
  return Array.from(s4.dirtySlices).map((slice) => SLICE_LABELS[slice] || slice);
}

const SUB_PAGES = Object.freeze({
  map: [],
  alerts: [
    { id: "types", label: "Alert types" },
    { id: "levels", label: "Levels & sounds" },
    { id: "quiet", label: "Quiet hours & snooze" },
    { id: "allclear", label: "All-clear" }
  ],
  contacts: [
    { id: "app", label: "Connected app" },
    { id: "places", label: "Monitored places" },
    { id: "methods", label: "Other contact methods" }
  ],
  feeds: [
    { id: "feeds", label: "Feeds" },
    { id: "policy", label: "Outage limit & export" }
  ],
  dispatchers: [
    { id: "push", label: "Mobile push" },
    { id: "gateways", label: "Email & messaging gateways" },
    { id: "drills", label: "Test drills" }
  ]
});

const TAB_META = Object.freeze({
  map: {
    scopeLabel: "Map settings",
    saveLabel: "Save Map data",
    railTitle: "Map data",
    railNote: "Free public sources. Most are loaded by your browser directly from the source."
  },
  alerts: {
    scopeLabel: "Personal settings",
    saveLabel: "Save Alerts",
    railTitle: "Independent Saving",
    railNote: "Changes to Alerts save on their own without affecting Dispatch or System settings."
  },
  contacts: {
    scopeLabel: "Personal settings",
    saveLabel: "Save Dispatch",
    railTitle: "Personal Routing",
    railNote: "Controls where matching alerts are delivered outside the app."
  },
  feeds: {
    scopeLabel: "System settings",
    saveLabel: "Save Feed Endpoints",
    railTitle: "Protected Credentials",
    railNote: "Saved credentials are hidden and never shown again after saving."
  },
  dispatchers: {
    scopeLabel: "System settings",
    saveLabel: "Save Dispatchers",
    railTitle: "Outbound Security",
    railNote: "Only verified secure web addresses are allowed; private network links and redirects are blocked."
  }
});

const NAV_ICONS = Object.freeze({
  map: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14"/><path d="M15 6v14"/></svg>`,
  radar: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>`,
  alerts: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  contacts: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  feeds: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>`,
  dispatchers: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>`
});

function isAdminUser() {
  const role = String(state.currentUser?.role || "").toLowerCase();
  return (
    role === "admin" ||
    Boolean(state.currentUser?.isSysAdmin) ||
    !state.currentUser?.uid ||
    state.currentUser?.uid === "system_admin"
  );
}

function getNested(obj, path) {
  const parts = String(path).split(".");
  let cur = obj;
  for (const part of parts) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return cur;
}

function setNested(obj, path, val) {
  const parts = String(path).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = val;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function deepClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function computeSparseDiff(base, current, { omitKeys = [] } = {}) {
  const skip = new Set(omitKeys);
  const diff = {};
  const baseObj = isPlainObject(base) ? base : {};
  const curObj = isPlainObject(current) ? current : {};

  for (const [key, curVal] of Object.entries(curObj)) {
    if (skip.has(key)) continue;
    if (!Object.hasOwn(baseObj, key)) {
      diff[key] = deepClone(curVal);
      continue;
    }
    const baseVal = baseObj[key];
    if (Array.isArray(curVal) && Array.isArray(baseVal)) {
      if (JSON.stringify(baseVal) !== JSON.stringify(curVal)) {
        diff[key] = deepClone(curVal);
      }
    } else if (isPlainObject(curVal) && isPlainObject(baseVal)) {
      const nested = computeSparseDiff(baseVal, curVal);
      if (Object.keys(nested).length > 0) {
        diff[key] = nested;
      }
    } else if (baseVal !== curVal) {
      diff[key] = deepClone(curVal);
    }
  }

  for (const key of Object.keys(baseObj)) {
    if (skip.has(key)) continue;
    if (!Object.hasOwn(curObj, key)) {
      diff[key] = null;
    }
  }

  return diff;
}

export function applyJsonMergePatch(target, patch) {
  if (!isPlainObject(patch)) {
    return Array.isArray(patch) ? deepClone(patch) : patch;
  }
  const result = isPlainObject(target) ? deepClone(target) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (value === null) {
      delete result[key];
    } else if (isPlainObject(value)) {
      result[key] = applyJsonMergePatch(isPlainObject(result[key]) ? result[key] : {}, value);
    } else if (Array.isArray(value)) {
      result[key] = deepClone(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function isPatchRefusedError(err) {
  const status = Number(err?.status || 0);
  return status === 404 || status === 405 || status === 501;
}

async function patchSliceWithFallback({ endpoint, wrapKey = null, sliceKey, patch, omitPutKeys = [] }) {
  const bodyObj = wrapKey ? { [wrapKey]: patch } : patch;
  try {
    return await apiRequest(endpoint, { method: "PATCH", body: JSON.stringify(bodyObj) });
  } catch (err) {
    if (!isPatchRefusedError(err)) throw err;
    const freshRes = await apiRequest(endpoint, { method: "GET" });
    const freshSlice = sliceKey && isPlainObject(freshRes?.[sliceKey]) ? freshRes[sliceKey] : freshRes || {};
    const merged = applyJsonMergePatch(freshSlice, patch);
    for (const k of omitPutKeys) {
      if (isPlainObject(merged)) delete merged[k];
    }
    const putBody = wrapKey ? { [wrapKey]: merged } : merged;
    return await apiRequest(endpoint, { method: "PUT", body: JSON.stringify(putBody) });
  }
}

function getEffectiveFeedStatus() {
  return s4.feedStatus || s4.systemFeeds?.feeds || {};
}

function buildStickyBarHtml(dirtyCount) {
  if (dirtyCount <= 0) return "";
  const disabledAttr = s4.savingAll ? "disabled" : "";
  return `
    <div class="s4-sticky-bar" role="status">
      <span><strong>${dirtyCount}</strong> section${dirtyCount > 1 ? "s" : ""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${disabledAttr}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${disabledAttr}>${s4.savingAll ? "Saving…" : "Save Changes"}</button>
      </div>
    </div>
  `;
}

function buildHeaderActionsHtml(dirtyCount, meta) {
  const disabledAttr = s4.savingAll ? "disabled" : "";
  return `
    ${dirtyCount > 0 ? `<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${disabledAttr}>Discard</button>` : ""}
    <button type="button" class="s4-btn-primary ${dirtyCount > 0 ? "is-dirty" : ""}" data-click-action="s4SaveAll" ${disabledAttr}>
      ${dirtyCount > 0 ? `<span class="s4-dirty-dot" aria-hidden="true"></span>` : ""}${s4.savingAll ? "Saving…" : meta.saveLabel}
    </button>
  `;
}

function buildAdminLoadErrorBannersHtml() {
  const entries = [
    { key: "feeds", label: "Feed Endpoints", err: s4.loadErrors.feeds },
    { key: "dispatchers", label: "Dispatchers", err: s4.loadErrors.dispatchers }
  ].filter((item) => Boolean(item.err));
  if (entries.length === 0) return "";
  return entries
    .map((item) => {
      const retrying = s4.retryingSlices.has(item.key);
      return `
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${item.key}">
          <span class="s4-load-error-copy">Unable to load ${escapeHtml(item.label)}: ${escapeHtml(item.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${item.key}" ${retrying ? "disabled" : ""}>${retrying ? "Retrying…" : "Retry"}</button>
        </div>
      `;
    })
    .join("");
}

function patchDirtyChrome() {
  const root = document.getElementById("settings-4screen-root");
  if (!root) return false;
  const dirtyCount = s4.dirtySlices.size;
  const meta = TAB_META[s4.activeTab] || TAB_META.alerts;

  const headerActions = root.querySelector?.(".s4-header-actions");
  if (headerActions) {
    headerActions.innerHTML = buildHeaderActionsHtml(dirtyCount, meta);
  }

  const existingBar = root.querySelector?.(".s4-sticky-bar");
  if (dirtyCount > 0) {
    const barHtml = buildStickyBarHtml(dirtyCount).trim();
    if (existingBar) {
      const span = existingBar.querySelector?.("span");
      if (span) {
        span.innerHTML = `<strong>${dirtyCount}</strong> section${dirtyCount > 1 ? "s" : ""} modified`;
      }
    } else if (typeof root.insertAdjacentHTML === "function") {
      root.insertAdjacentHTML("beforeend", barHtml);
    }
  } else if (existingBar && typeof existingBar.remove === "function") {
    existingBar.remove();
  }
  return true;
}

const FOCUS_KEY_FIELDS = ["clickAction", "changeAction", "action", "actionArg", "actionArg2"].concat([
  "eventKey",
  "lifecycleField",
  "helpId",
  "soundId"
]);

/** Redrawing replaces every control, so put keyboard focus back on the new copy of the one in use. */
function keepingFocus(root, redraw) {
  const keyOf = (el) => el.id || [el.tagName, ...FOCUS_KEY_FIELDS.map((k) => el.dataset?.[k] || "")].join("|");
  const active = document.activeElement;
  const key = active && active !== root && root.contains?.(active) ? keyOf(active) : null;
  redraw();
  if (!key || root.contains(document.activeElement)) return;
  Array.from(root.querySelectorAll("button, input, select, textarea"))
    .find((el) => keyOf(el) === key)
    ?.focus({ preventScroll: true });
}

function patchAlertsFeedList() {
  const root = document.getElementById("settings-4screen-root");
  const listEl = root?.querySelector?.(".s4-feed-list");
  if (!listEl) return false;
  const { html, filteredCount } = renderAlertsFeedList({
    userAlerts: s4.userAlerts,
    catalog: s4.catalog,
    feedStatus: getEffectiveFeedStatus(),
    search: s4.search,
    filterLevel: s4.filterLevel,
    expandedFeedIds: s4.expandedFeedIds,
    narrowToggledIds: s4.narrowToggledIds
  });
  keepingFocus(root, () => {
    listEl.innerHTML = html;
  });
  const expandAllBtn = root.querySelector?.("[data-s4-expand-all]");
  if (expandAllBtn) expandAllBtn.textContent = s4.expandedFeedIds.size > 0 ? "Collapse All" : "Expand All";
  const countEl = root.querySelector?.("[data-s4-feed-count]");
  if (countEl) countEl.textContent = String(filteredCount);
  return true;
}

function patchTierVolumeUi(level, value) {
  const root = document.getElementById("settings-4screen-root");
  const labelEl = root?.querySelector?.(`[data-s4-volume-label="${level}"]`);
  if (!labelEl) return false;
  labelEl.textContent = `Volume (${Math.round(Number(value) * 100)}%)`;
  patchDirtyChrome();
  return true;
}

function mergeSecretStatusIntoSlice(scope, serverSlice, fieldPaths) {
  const liveTarget = scope === "feed" ? s4.systemFeeds : s4.systemDispatchers;
  const origTarget = scope === "feed" ? s4.origSystemFeeds : s4.origSystemDispatchers;
  if (!serverSlice || typeof serverSlice !== "object") return;
  for (const fieldPath of fieldPaths) {
    const returnedMeta = getNested(serverSlice, fieldPath);
    if (returnedMeta !== undefined) {
      if (liveTarget) setNested(liveTarget, fieldPath, JSON.parse(JSON.stringify(returnedMeta)));
      if (origTarget) setNested(origTarget, fieldPath, JSON.parse(JSON.stringify(returnedMeta)));
    }
    if (scope === "dispatcher") {
      const topKey = String(fieldPath).split(".")[0];
      if (topKey && serverSlice[topKey] && typeof serverSlice[topKey].configured === "boolean") {
        if (liveTarget) setNested(liveTarget, `${topKey}.configured`, serverSlice[topKey].configured);
        if (origTarget) setNested(origTarget, `${topKey}.configured`, serverSlice[topKey].configured);
      }
    }
  }
}

function markDirty(slice) {
  s4.dirtySlices.add(slice);
  render4ScreenSettings();
}

export async function load4ScreenSettings({ force = false } = {}) {
  const root = document.getElementById("settings-4screen-root");
  if (!root) return;
  try {
    const admin = isAdminUser();
    const fetchOptionalAdminSlice = async (url) => {
      try {
        const data = await apiRequest(url);
        return { data, error: null };
      } catch (err) {
        return { data: null, error: String(err?.message || err || "Request failed") };
      }
    };

    const [alertsRes, contactsRes, feedsOutcome, dispOutcome] = await Promise.all([
      apiRequest("/api/me/alerts"),
      apiRequest("/api/me/contacts"),
      admin ? fetchOptionalAdminSlice("/api/admin/feeds") : Promise.resolve({ data: null, error: null }),
      admin ? fetchOptionalAdminSlice("/api/admin/dispatchers") : Promise.resolve({ data: null, error: null })
    ]);

    if (force || !s4.dirtySlices.has("alerts") || !s4.userAlerts) {
      s4.userAlerts = alertsRes?.alerts || {};
      s4.origUserAlerts = JSON.parse(JSON.stringify(s4.userAlerts));
    }
    s4.feedStatus = alertsRes?.feedStatus || null;
    s4.catalog = Array.isArray(alertsRes?.feedCatalog) ? alertsRes.feedCatalog : [];
    s4.soundCatalog = Array.isArray(alertsRes?.soundCatalog) ? alertsRes.soundCatalog : [];

    if (force || !s4.dirtySlices.has("contacts") || !s4.userContacts) {
      s4.userContacts = contactsRes?.contacts || {};
      s4.origUserContacts = JSON.parse(JSON.stringify(s4.userContacts));
    }
    s4.dispatcherAvailability = contactsRes?.dispatcherAvailability || {};

    if (admin) {
      s4.loadErrors.feeds = feedsOutcome.error;
      if (feedsOutcome.data?.feeds && (force || !s4.dirtySlices.has("feeds") || !s4.systemFeeds)) {
        s4.systemFeeds = feedsOutcome.data.feeds;
        s4.origSystemFeeds = JSON.parse(JSON.stringify(feedsOutcome.data.feeds));
      }

      s4.loadErrors.dispatchers = dispOutcome.error;
      if (dispOutcome.data?.dispatchers && (force || !s4.dirtySlices.has("dispatchers") || !s4.systemDispatchers)) {
        s4.systemDispatchers = dispOutcome.data.dispatchers;
        s4.origSystemDispatchers = JSON.parse(JSON.stringify(dispOutcome.data.dispatchers));
      }
    } else {
      s4.loadErrors.feeds = null;
      s4.loadErrors.dispatchers = null;
    }

    if (force) {
      s4.dirtySlices.clear();
    }
    s4.loaded = true;
    render4ScreenSettings();
  } catch (err) {
    const banner = document.createElement("div");
    banner.className = "s4-banner-warn";
    banner.setAttribute?.("role", "alert");
    banner.textContent = `Unable to load unified settings: ${String(err?.message || err)}`;
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "s4-btn-secondary s4-btn-compact s4-banner-retry-btn";
    retryBtn.textContent = "Retry";
    retryBtn.addEventListener?.("click", () => {
      retryBtn.disabled = true;
      retryBtn.textContent = "Retrying…";
      load4ScreenSettings({ force });
    });
    banner.appendChild(retryBtn);
    root.textContent = "";
    root.appendChild(banner);
  }
}

export async function s4RetryLoadSlice(slice) {
  if (slice !== "feeds" && slice !== "dispatchers") {
    return load4ScreenSettings();
  }
  if (s4.retryingSlices.has(slice)) return;
  s4.retryingSlices.add(slice);
  render4ScreenSettings();
  try {
    if (slice === "feeds") {
      const res = await apiRequest("/api/admin/feeds");
      s4.loadErrors.feeds = null;
      if (res?.feeds && (!s4.dirtySlices.has("feeds") || !s4.systemFeeds)) {
        s4.systemFeeds = res.feeds;
        s4.origSystemFeeds = JSON.parse(JSON.stringify(res.feeds));
      }
      showToast("Feed Endpoints loaded.");
    } else {
      const res = await apiRequest("/api/admin/dispatchers");
      s4.loadErrors.dispatchers = null;
      if (res?.dispatchers && (!s4.dirtySlices.has("dispatchers") || !s4.systemDispatchers)) {
        s4.systemDispatchers = res.dispatchers;
        s4.origSystemDispatchers = JSON.parse(JSON.stringify(res.dispatchers));
      }
      showToast("Dispatchers loaded.");
    }
  } catch (err) {
    s4.loadErrors[slice] = String(err?.message || err || "Request failed");
    showToast(`Failed to reload ${SLICE_LABELS[slice] || slice}: ${s4.loadErrors[slice]}`);
  } finally {
    s4.retryingSlices.delete(slice);
    render4ScreenSettings();
  }
}

const boundSettings4Roots = new WeakSet();
const activeHelpTriggers = new WeakMap();

export function closeSettingsHelpPopover(root, { restoreFocus = false } = {}) {
  if (!root) return;
  const popover = root.querySelector?.("#s4-help-popover");
  const prevTrigger = activeHelpTriggers.get(root) || null;
  if (popover) {
    popover.hidden = true;
    popover.innerHTML = "";
  }
  if (prevTrigger) {
    prevTrigger.setAttribute("aria-expanded", "false");
    prevTrigger.classList?.remove?.("is-active");
    activeHelpTriggers.delete(root);
    if (restoreFocus && typeof prevTrigger.focus === "function") {
      prevTrigger.focus();
    }
  }
}

export function openSettingsHelpPopover(trigger, root) {
  if (!trigger || !root) return;
  const popover = root.querySelector?.("#s4-help-popover");
  if (!popover) return;

  const currentTrigger = activeHelpTriggers.get(root) || null;
  if (currentTrigger === trigger && !popover.hidden) {
    closeSettingsHelpPopover(root, { restoreFocus: true });
    return;
  }

  closeSettingsHelpPopover(root, { restoreFocus: false });

  const title = trigger.dataset?.helpTitle || "Alert Guide";
  const desc = trigger.dataset?.helpDesc || "";
  const extra = trigger.dataset?.helpExtra || "";

  popover.innerHTML = `
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${escapeHtml(title)}</h4>
    <p class="s4-help-popover-desc">${escapeHtml(desc)}</p>
    ${
      extra
        ? `<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${escapeHtml(extra)}</span></div>`
        : ""
    }
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `;
  popover.hidden = false;
  trigger.setAttribute("aria-expanded", "true");
  trigger.classList?.add?.("is-active");
  activeHelpTriggers.set(root, trigger);
}

export function bindSettings4ScreenDelegation(root) {
  if (!root || boundSettings4Roots.has(root) || typeof root.addEventListener !== "function") return;
  boundSettings4Roots.add(root);

  root.addEventListener("click", (e) => {
    const btn = e.target?.closest?.("[data-action]");
    if (!btn || !root.contains(btn)) {
      const popover = root.querySelector?.("#s4-help-popover");
      if (popover && !popover.hidden && !popover.contains(e.target)) {
        closeSettingsHelpPopover(root, { restoreFocus: false });
      }
      return;
    }
    const action = btn.dataset.action;
    if (action === "s4-preview-tone") {
      if (typeof window.s4PreviewTone === "function") {
        window.s4PreviewTone(btn.dataset.soundId);
      }
    } else if (action === "s4-toggle-help") {
      e.stopPropagation?.();
      openSettingsHelpPopover(btn, root);
    } else if (action === "s4-close-help") {
      e.stopPropagation?.();
      closeSettingsHelpPopover(root, { restoreFocus: true });
    }
  });

  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const popover = root.querySelector?.("#s4-help-popover");
      if (popover && !popover.hidden) {
        e.preventDefault?.();
        closeSettingsHelpPopover(root, { restoreFocus: true });
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      const btn = e.target?.closest?.('[data-action="s4-toggle-help"]');
      if (btn && root.contains(btn)) {
        e.preventDefault?.();
        openSettingsHelpPopover(btn, root);
      }
    }
  });

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const popover = root.querySelector?.("#s4-help-popover");
      if (popover && !popover.hidden) {
        e.preventDefault?.();
        closeSettingsHelpPopover(root, { restoreFocus: true });
      }
    });
  }

  root.addEventListener("change", (e) => {
    const input = e.target?.closest?.("[data-action]");
    if (!input || !root.contains(input)) return;
    const action = input.dataset.action;
    if (action === "s4-update-threshold-bool") {
      s4UpdateThreshold(input.dataset.thresholdPath, input.checked);
    } else if (action === "s4-update-lifecycle") {
      s4UpdateLifecycleRule(input.dataset.eventKey, input.dataset.lifecycleField, input.checked);
    } else if (action === "s4-set-event-override") {
      s4SetEventOverride(input.dataset.eventKey, input.value);
    }
  });
}

let renderedPageKey = null;

export function render4ScreenSettings() {
  const root = document.getElementById("settings-4screen-root");
  if (!root) return;
  bindSettings4ScreenDelegation(root);
  if (!s4.loaded) {
    root.innerHTML = `<div class="s4-muted-note">Loading settings…</div>`;
    return;
  }

  const admin = isAdminUser();
  if (!admin && (s4.activeTab === "feeds" || s4.activeTab === "dispatchers")) {
    s4.activeTab = "alerts";
  }

  const meta = TAB_META[s4.activeTab] || TAB_META.alerts;
  const subPages = SUB_PAGES[s4.activeTab] || SUB_PAGES.alerts;
  const subPage = s4.subPages[s4.activeTab];

  const userNavItems = [
    { id: "alerts", label: "Alerts", shortLabel: "Alerts", icon: NAV_ICONS.alerts },
    { id: "contacts", label: "Dispatch", shortLabel: "Dispatch", icon: NAV_ICONS.contacts },
    { id: "map", label: "Map data", shortLabel: "Map", icon: NAV_ICONS.map }
  ];
  const adminNavItems = admin
    ? [
        { id: "feeds", label: "Feed Endpoints", shortLabel: "Feeds", icon: NAV_ICONS.feeds },
        { id: "dispatchers", label: "Dispatchers", shortLabel: "Dispatchers", icon: NAV_ICONS.dispatchers }
      ]
    : [];
  const allNavItems = [...userNavItems, ...adminNavItems];

  let bodyHtml = "";
  if (s4.activeTab === "alerts") {
    bodyHtml = renderAlertsScreen({
      userAlerts: s4.userAlerts,
      catalog: s4.catalog,
      soundCatalog: s4.soundCatalog,
      feedStatus: getEffectiveFeedStatus(),
      search: s4.search,
      filterLevel: s4.filterLevel,
      expandedFeedIds: s4.expandedFeedIds,
      narrowToggledIds: s4.narrowToggledIds,
      subPage
    });
  } else if (s4.activeTab === "contacts") {
    bodyHtml = renderContactsScreen({
      userContacts: s4.userContacts,
      dispatcherAvailability: s4.dispatcherAvailability,
      isAdmin: admin,
      displayRollup: s4.userAlerts?.displayRollup !== false,
      testResults: s4.testResults,
      testingKeys: s4.testingKeys,
      subPage
    });
  } else if (s4.activeTab === "map") {
    bodyHtml = renderMapDataScreen({
      systemFeeds: s4.systemFeeds,
      isAdmin: admin,
      usage: s4.flightUsage,
      testMessage: s4.flightTestMessage,
      testingKeys: s4.testingKeys,
      pendingMutations: s4.pendingMutations,
      fieldErrors: s4.fieldErrors
    });
  } else if (s4.activeTab === "feeds") {
    bodyHtml = renderFeedsScreen({
      systemFeeds: s4.systemFeeds,
      catalog: s4.catalog,
      expandedFeedConfigId: s4.expandedFeedConfigId,
      liveFeedStatus: state.currentFeedStatus?.feeds || null,
      testResults: s4.testResults,
      testingKeys: s4.testingKeys,
      pendingMutations: s4.pendingMutations,
      fieldErrors: s4.fieldErrors,
      subPage
    });
  } else if (s4.activeTab === "dispatchers") {
    bodyHtml = renderDispatchersScreen({
      systemDispatchers: s4.systemDispatchers,
      expandedDispatcherId: s4.expandedDispatcherId,
      testResults: s4.testResults,
      testingKeys: s4.testingKeys,
      pendingMutations: s4.pendingMutations,
      fieldErrors: s4.fieldErrors,
      subPage
    });
  }

  const adminErrorBanners = admin ? buildAdminLoadErrorBannersHtml() : "";
  const saveErrorBanner = s4.formError
    ? `<div id="s4-save-error-summary" class="form-error-summary" role="alert"><div class="form-error-summary-title">Unable to save settings</div><div>${escapeHtml(s4.formError)}</div></div>`
    : "";

  const dirtyCount = s4.dirtySlices.size;
  const stickyBar = buildStickyBarHtml(dirtyCount);

  const renderSubNav = (className) => `
    <div class="${className}">
      ${subPages
        .map(
          (page) =>
            `<button type="button" class="s4-subnav-item ${page.id === subPage ? "active" : ""}" ${page.id === subPage ? `aria-current="page"` : ""} data-click-action="s4SwitchTab" data-action-arg="${s4.activeTab}" data-action-arg2="${page.id}">${escapeHtml(page.label)}</button>`
        )
        .join("")}
    </div>
  `;

  const renderNavBtn = (item) => `
    <button type="button" class="s4-nav-item ${s4.activeTab === item.id ? "active" : ""}" ${s4.activeTab === item.id ? `aria-current="page"` : ""} data-click-action="s4SwitchTab" data-action-arg="${item.id}">
      <span class="s4-nav-icon">${item.icon}</span>
      <span class="s4-nav-label">${item.label}</span>
    </button>
    ${s4.activeTab === item.id ? renderSubNav("s4-subnav") : ""}
  `;

  const pageKey = `${s4.activeTab}/${subPage}`;
  const scroller = root.closest?.(".view-panel");
  const scrollTop = pageKey === renderedPageKey ? scroller?.scrollTop : 0;
  renderedPageKey = pageKey;

  const pageHtml = `
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${NAV_ICONS.radar}</span>
          <h1 class="s4-header-title">Settings</h1>
          <span class="s4-scope-label">${meta.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${buildHeaderActionsHtml(dirtyCount, meta)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections" data-tab-count="${allNavItems.length}">
        ${allNavItems
          .map(
            (item) => `
          <button type="button" role="tab" aria-selected="${s4.activeTab === item.id ? "true" : "false"}" class="s4-mobile-seg ${s4.activeTab === item.id ? "active" : ""}" data-click-action="s4SwitchTab" data-action-arg="${item.id}">
            ${item.shortLabel}
          </button>
        `
          )
          .join("")}
      </div>
      ${renderSubNav("s4-mobile-subnav")}

      <div class="s4-shell">
        <aside class="s4-nav" aria-label="Settings sections">
          <div class="s4-nav-group">
            <div class="s4-nav-group-title">Your Settings</div>
            ${userNavItems.map(renderNavBtn).join("")}
          </div>
          ${
            adminNavItems.length > 0
              ? `
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${adminNavItems.map(renderNavBtn).join("")}
            </div>
          `
              : ""
          }
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${meta.railTitle}</div>
            <p class="s4-rail-info-note">${meta.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${adminErrorBanners}${saveErrorBanner}${bodyHtml}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${stickyBar}
  `;
  keepingFocus(root, () => {
    root.innerHTML = pageHtml;
  });
  if (!boundSettingsInputRoots.has(root) && typeof root.addEventListener === "function") {
    boundSettingsInputRoots.add(root);
    root.addEventListener("input", (evt) => {
      const target = evt?.target;
      if (target?.id && s4.fieldErrors[target.id]) {
        delete s4.fieldErrors[target.id];
        clearFieldError(target);
      }
      if (s4.formError) {
        s4.formError = "";
        const summary = document.getElementById("s4-save-error-summary");
        if (summary && typeof summary.remove === "function") {
          summary.remove();
        }
      }
    });
  }
  if (scroller) scroller.scrollTop = scrollTop;
}

export function s4ClearFieldError(inputId) {
  if (!inputId) return;
  delete s4.fieldErrors[inputId];
  clearFieldError(document.getElementById(inputId));
}

// --- Window-bound handlers ---
export function s4SwitchTab(tab, subPage = null) {
  s4.activeTab = tab;
  if (SUB_PAGES[tab]?.some((page) => page.id === subPage)) s4.subPages[tab] = subPage;
  s4.fieldErrors = {};
  s4.formError = "";
  render4ScreenSettings();
  if (tab === "map" && isAdminUser()) void loadFlightUsage();
}

/** What the server last heard from the flight source about its free requests. */
async function loadFlightUsage() {
  try {
    const res = await apiRequest("/api/map/settings", { logErrors: false });
    s4.flightUsage = res?.flights?.usage || null;
    if (s4.activeTab === "map") render4ScreenSettings();
  } catch {}
}

/** Switching the source also picks a refresh rate that source allows. */
export function s4SetFlightSource(source) {
  setNested(s4.systemFeeds, "flights.source", source);
  setNested(s4.systemFeeds, "flights.refreshSeconds", source === "flyitaly" ? 15 : 30);
  s4.flightUsage = null;
  s4.flightTestMessage = "";
  markDirty("feeds");
}

export async function s4TestFlights() {
  if (s4.testingKeys.has("flights")) return;
  s4.testingKeys.add("flights");
  s4.flightTestMessage = "";
  render4ScreenSettings();
  try {
    const res = await apiRequest("/api/admin/flights/test", { method: "POST" });
    const name = FLIGHT_SOURCE_NAMES[res.source] || "The flight source";
    s4.flightUsage = res.usage || null;
    s4.flightTestMessage = res.success ? `${name} is working.` : `${name} didn't answer: ${res.message}`;
  } catch (err) {
    s4.flightTestMessage = `The test didn't finish: ${err.message}`;
  } finally {
    s4.testingKeys.delete("flights");
    render4ScreenSettings();
  }
}

export function s4SetSearch(val) {
  s4.search = String(val || "");
  s4.narrowToggledIds.clear();
  if (!patchAlertsFeedList()) {
    render4ScreenSettings();
  }
}

export function s4SetFilter(val) {
  s4.filterLevel = String(val || "all");
  s4.narrowToggledIds.clear();
  render4ScreenSettings();
}

/** Opens or closes a feed, or a hazard category when given `cat:<id>`. */
export function s4ToggleExpandFeed(id) {
  if (!id) return;
  const toggled = s4.search.trim() || s4.filterLevel !== "all" ? s4.narrowToggledIds : s4.expandedFeedIds;
  if (!toggled.delete(id)) toggled.add(id);
  if (!patchAlertsFeedList()) render4ScreenSettings();
}

export function s4ToggleAllFeeds() {
  if (s4.expandedFeedIds.size > 0) {
    s4.expandedFeedIds.clear();
  } else {
    for (const feed of s4.catalog || []) {
      s4.expandedFeedIds.add(feed.id);
      for (const cat of feed.categories || []) s4.expandedFeedIds.add(`cat:${cat.id}`);
    }
  }
  render4ScreenSettings();
}

export function s4ToggleUserFeed(feedId, checked) {
  setNested(s4.userAlerts, `feeds.${feedId}.enabled`, Boolean(checked));
  markDirty("alerts");
}

export function s4SetFeedDefaultLevel(feedId, level) {
  if (!level || level === "mixed") return;
  const feed = (s4.catalog || []).find((f) => f.id === feedId);
  const cats = Array.isArray(feed?.categories) && feed.categories.length > 0 ? feed.categories : null;
  if (cats) {
    for (const cat of cats) {
      if (cat?.id) {
        setNested(s4.userAlerts, `mobileAlertProfile.categoryDefaults.${cat.id}`, level);
      }
    }
    if (cats.length > 1 && s4.userAlerts?.mobileAlertProfile?.categoryDefaults?.[feedId] !== undefined) {
      delete s4.userAlerts.mobileAlertProfile.categoryDefaults[feedId];
    }
  } else {
    setNested(s4.userAlerts, `mobileAlertProfile.categoryDefaults.${feedId}`, level);
  }
  markDirty("alerts");
}

export function s4SetCategoryDefaultLevel(categoryId, level) {
  if (!categoryId || !level) return;
  setNested(s4.userAlerts, `mobileAlertProfile.categoryDefaults.${categoryId}`, level);
  markDirty("alerts");
}

export function s4SetEventOverride(eventKey, level) {
  if (!s4.userAlerts.mobileAlertProfile) s4.userAlerts.mobileAlertProfile = {};
  if (!s4.userAlerts.mobileAlertProfile.eventOverrides) s4.userAlerts.mobileAlertProfile.eventOverrides = {};
  if (!level) {
    delete s4.userAlerts.mobileAlertProfile.eventOverrides[eventKey];
  } else {
    s4.userAlerts.mobileAlertProfile.eventOverrides[eventKey] = level;
  }
  markDirty("alerts");
}

export function s4UpdateThreshold(path, val) {
  setNested(s4.userAlerts, path, val);
  markDirty("alerts");
}

export function s4UpdateLifecycleRule(eventKey, trigger, checked) {
  setNested(s4.userAlerts, `notificationRules.${eventKey}.${trigger}`, Boolean(checked));
  markDirty("alerts");
}

export function s4UpdateTierField(level, field, value) {
  setNested(s4.userAlerts, `mobileAlertProfile.tiers.${level}.${field}`, value);
  if (field === "overrideVolume") {
    s4.dirtySlices.add("alerts");
    if (!patchTierVolumeUi(level, value)) {
      render4ScreenSettings();
    }
    return;
  }
  markDirty("alerts");
}

export function s4UpdateSimpleField(field, value) {
  s4.userAlerts[field] = value;
  markDirty("alerts");
}

export function s4UpdateQuietHours(field, value) {
  setNested(s4.userAlerts, `quietHours.${field}`, value);
  markDirty("alerts");
}

export function s4ToggleQuietBypass(level, checked) {
  const cur = new Set(s4.userAlerts?.quietHours?.bypassLevels || ["critical"]);
  if (checked) cur.add(level);
  else cur.delete(level);
  setNested(s4.userAlerts, "quietHours.bypassLevels", Array.from(cur));
  markDirty("alerts");
}

export function s4SetSnooze(hours) {
  const h = Number(hours || 0);
  setNested(s4.userAlerts, "snooze.untilIso", h > 0 ? new Date(Date.now() + h * 3600000).toISOString() : null);
  markDirty("alerts");
}

export function s4UpdateAllClear(field, value) {
  setNested(s4.userAlerts, `allClear.${field}`, value);
  markDirty("alerts");
}

export function s4UpdateAllClearPerLevel(srcLevel, targetLevel) {
  setNested(s4.userAlerts, `allClear.perLevel.${srcLevel}`, targetLevel);
  markDirty("alerts");
}

export function s4ApplyPosturePreset(presetKey) {
  const preset = POSTURE_PRESETS[presetKey];
  if (!preset) return;
  setNested(s4.userAlerts, "quietHours.bypassLevels", [...preset.bypassLevels]);
  setNested(s4.userAlerts, "allClear.defaultLevel", preset.allClearDefault);
  setNested(s4.userAlerts, "mobileAlertProfile.categoryDefaults", { ...preset.categoryDefaults });
  showToast(`Applied "${preset.label}" preset (unsaved).`);
  markDirty("alerts");
}

export function s4UpdateContactField(method, field, value) {
  setNested(s4.userContacts, `${method}.${field}`, value);
  markDirty("contacts");
}

export function s4ToggleContactLevel(method, level, checked) {
  const cur = new Set(s4.userContacts?.[method]?.levels || []);
  if (checked) cur.add(level);
  else cur.delete(level);
  setNested(s4.userContacts, `${method}.levels`, Array.from(cur));
  markDirty("contacts");
}

function normalizeTestDiagnostic(res, err = null, startedAt = Date.now()) {
  const details = err?.details && typeof err.details === "object" ? err.details : null;
  const src = res && typeof res === "object" ? res : details || {};
  const success = err ? false : Boolean(src.success !== false);
  const latencyMs = Number.isFinite(Number(src.latencyMs))
    ? Math.max(0, Math.round(Number(src.latencyMs)))
    : Math.max(0, Date.now() - startedAt);
  return {
    success,
    status: src.status || (success ? "ok" : "error"),
    latencyMs,
    checkedAt: src.checkedAt || new Date().toISOString(),
    message: src.message || (err ? err.message : "") || (success ? "Verified." : "Test failed."),
    error: src.error || (err ? err.message : null)
  };
}

export async function s4TestContactMethod(method) {
  const key = `contact:${method}`;
  const startedAt = Date.now();
  s4.testingKeys.add(key);
  render4ScreenSettings();
  try {
    const res = await apiRequest(`/api/me/contacts/${method}/test`, { method: "POST" });
    const diag = normalizeTestDiagnostic(res, null, startedAt);
    s4.testResults[key] = diag;
    showToast(diag.message || `Test triggered for ${method}.`);
  } catch (err) {
    const diag = normalizeTestDiagnostic(null, err, startedAt);
    s4.testResults[key] = diag;
    showToast(`Test failed: ${diag.message}`);
  } finally {
    s4.testingKeys.delete(key);
    render4ScreenSettings();
  }
}

/** Renames one of the person's own phones. It saves at once, apart from the other settings. */
export async function s4RenameDevice(index) {
  const device = s4.userContacts?.devices?.[Number(index)];
  if (!device?.token) return;
  const registered = device.deviceName || "Connected Device";
  const name = await showPromptDialog({
    title: "Rename Device",
    message: `Registered as "${registered}". Leave the name empty to show that instead.`,
    defaultValue: device.name || "",
    placeholder: registered,
    inputLabel: "Device name",
    confirmLabel: "Rename",
    validate: (val) => (String(val || "").trim().length > 64 ? "Use 64 characters or fewer." : null)
  });
  if (typeof name !== "string" || name.trim() === (device.name || "")) return;
  try {
    const res = await apiRequest(`/api/devices/${encodeURIComponent(device.token)}`, {
      method: "PATCH",
      body: JSON.stringify({ name })
    });
    for (const contacts of [s4.userContacts, s4.origUserContacts]) {
      const saved = contacts?.devices?.find((d) => d.token === device.token);
      if (!saved) continue;
      if (res?.device?.name) saved.name = res.device.name;
      else delete saved.name;
    }
    showToast(`Device renamed to "${res?.device?.name || registered}".`);
    render4ScreenSettings();
  } catch (err) {
    showToast(`Could not rename the device: ${err.message}`);
  }
}

export function s4ToggleAdminFeed(feedId, checked) {
  setNested(s4.systemFeeds, `feeds.${feedId}.enabled`, Boolean(checked));
  markDirty("feeds");
}

export function s4ToggleAdminFeedConfig(feedId) {
  s4.expandedFeedConfigId = s4.expandedFeedConfigId === feedId ? null : feedId;
  render4ScreenSettings();
}

export function s4UpdateAdminFeedField(path, value) {
  setNested(s4.systemFeeds, path, value);
  markDirty("feeds");
}

export async function s4TestAdminFeed(feedId) {
  const key = `feed:${feedId}`;
  const startedAt = Date.now();
  s4.testingKeys.add(key);
  render4ScreenSettings();
  try {
    const res = await apiRequest(`/api/admin/feeds/${feedId}/test`, { method: "POST" });
    const diag = normalizeTestDiagnostic(res, null, startedAt);
    s4.testResults[key] = diag;
    showToast(diag.message || `${feedId.toUpperCase()} verified.`);
  } catch (err) {
    const diag = normalizeTestDiagnostic(null, err, startedAt);
    s4.testResults[key] = diag;
    showToast(`Feed test failed: ${diag.message}`);
  } finally {
    s4.testingKeys.delete(key);
    render4ScreenSettings();
  }
}

export async function s4ForcePollAllFeeds() {
  const key = "feed:poll_all";
  if (s4.testingKeys.has(key)) return false;
  const startedAt = Date.now();
  s4.testingKeys.add(key);
  render4ScreenSettings();
  try {
    const res = await apiRequest("/api/admin/feeds/poll", { method: "POST" });
    if (res?.feedStatus) {
      state.currentFeedStatus = res.feedStatus;
      window.renderFeedStatusBar?.(state.currentFeedStatus);
    }
    const active = res?.feedStatus?.activeFeeds;
    const total = res?.feedStatus?.totalFeeds;
    const summaryMsg =
      typeof active === "number" && typeof total === "number"
        ? `All feeds polled (${active}/${total} operational).`
        : "All feeds polled.";
    s4.testResults[key] = {
      success: true,
      status: "ok",
      latencyMs: Date.now() - startedAt,
      checkedAt: res?.polledAt || new Date().toISOString(),
      message: summaryMsg,
      error: null
    };
    showToast(summaryMsg);
    if (typeof window !== "undefined" && typeof window.loadActiveAlerts === "function") {
      Promise.resolve(window.loadActiveAlerts()).catch(() => {});
    }
    return true;
  } catch (err) {
    const retryAfter = Number(err?.details?.retryAfter);
    const isRateLimited = err?.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0;
    const diag = normalizeTestDiagnostic(null, err, startedAt);
    if (isRateLimited) {
      diag.message =
        err?.details?.error === "sweep_in_progress"
          ? `A feed check is running or about to start. Try again in ${retryAfter}s.`
          : `Rate limited — wait ${retryAfter}s before forcing another poll.`;
    }
    s4.testResults[key] = diag;
    showToast(`Force poll failed: ${diag.message}`, "error");
    return false;
  } finally {
    s4.testingKeys.delete(key);
    render4ScreenSettings();
  }
}

export function s4ToggleDispatcherConfig(id) {
  s4.expandedDispatcherId = s4.expandedDispatcherId === id ? null : id;
  render4ScreenSettings();
}

export function s4UpdateDispatcherField(path, value) {
  setNested(s4.systemDispatchers, path, value);
  markDirty("dispatchers");
}

export async function s4TestDispatcher(id) {
  const key = `dispatcher:${id}`;
  const startedAt = Date.now();
  s4.testingKeys.add(key);
  render4ScreenSettings();
  try {
    const res = await apiRequest(`/api/admin/dispatchers/${id}/test`, { method: "POST" });
    const diag = normalizeTestDiagnostic(res, null, startedAt);
    s4.testResults[key] = diag;
    showToast(diag.message || `${id} gateway ready.`);
  } catch (err) {
    const diag = normalizeTestDiagnostic(null, err, startedAt);
    s4.testResults[key] = diag;
    showToast(`Dispatcher test failed: ${diag.message}`);
  } finally {
    s4.testingKeys.delete(key);
    render4ScreenSettings();
  }
}

export async function s4SaveSecret(scope, fieldPath, inputId) {
  const saveKey = `save:${scope}:${fieldPath}`;
  const clearKey = `clear:${scope}:${fieldPath}`;
  if (s4.pendingMutations.has(saveKey) || s4.pendingMutations.has(clearKey)) return;

  const el = document.getElementById(inputId);
  const val = el?.value?.trim();
  if (!val) {
    s4.fieldErrors[inputId] = "Enter or paste a credential value before saving.";
    render4ScreenSettings();
    document.getElementById(inputId)?.focus?.();
    return;
  }
  delete s4.fieldErrors[inputId];
  const payload = {};
  setNested(payload, fieldPath, { value: val });
  s4.pendingMutations.add(saveKey);
  render4ScreenSettings();
  let hadError = false;
  try {
    const endpoint = scope === "feed" ? "/api/admin/feeds" : "/api/admin/dispatchers";
    const res = await apiRequest(endpoint, { method: "PUT", body: JSON.stringify(payload) });
    const serverSlice = scope === "feed" ? res?.feeds : res?.dispatchers;
    mergeSecretStatusIntoSlice(scope, serverSlice, [fieldPath]);
    if (el) el.value = "";
    showToast("Credential saved securely (write-only).");
  } catch (err) {
    hadError = true;
    const msg = `Failed to save credential: ${err.message}. Check the value and try again.`;
    s4.fieldErrors[inputId] = msg;
    showToast(`Failed to save credential: ${err.message}`);
  } finally {
    s4.pendingMutations.delete(saveKey);
    render4ScreenSettings();
    if (hadError) {
      document.getElementById(inputId)?.focus?.();
    }
  }
}

const SECRET_CREDENTIAL_LABELS = Object.freeze({
  "push.serviceAccount": "Mobile Push Service Account JSON",
  "email.resendKey": "Resend API Key",
  "email.sendgridKey": "SendGrid API Key",
  "email.postmarkKey": "Postmark API Key",
  "telegram.botToken": "Telegram Bot Token",
  "whatsapp.accessToken": "WhatsApp Cloud API Token",
  "signal.apiToken": "Signal API Token",
  "airnow.apiKey": "AirNow API Key",
  "flights.apiKey": "FlyItalyADSB key"
});

export async function s4SaveSesSecrets() {
  const saveKey = "save:dispatcher:email.ses";
  if (s4.pendingMutations.has(saveKey)) return;

  const keyEl = document.getElementById("s4-secret-ses-key");
  const secEl = document.getElementById("s4-secret-ses-sec");
  const keyVal = keyEl?.value?.trim();
  const secVal = secEl?.value?.trim();
  if (!keyVal && !secVal) {
    const msg = "Enter an AWS Access Key ID or Secret Access Key before saving.";
    s4.fieldErrors["s4-secret-ses-key"] = msg;
    s4.fieldErrors["s4-secret-ses-sec"] = msg;
    render4ScreenSettings();
    document.getElementById("s4-secret-ses-key")?.focus?.();
    return;
  }
  delete s4.fieldErrors["s4-secret-ses-key"];
  delete s4.fieldErrors["s4-secret-ses-sec"];
  const emailPayload = {};
  const submittedPaths = [];
  if (keyVal) {
    emailPayload.sesKeyId = { value: keyVal };
    submittedPaths.push("email.sesKeyId");
  }
  if (secVal) {
    emailPayload.sesSecret = { value: secVal };
    submittedPaths.push("email.sesSecret");
  }
  s4.pendingMutations.add(saveKey);
  render4ScreenSettings();
  let focusErrorId = "";
  try {
    const res = await patchSliceWithFallback({
      endpoint: "/api/admin/dispatchers",
      sliceKey: "dispatchers",
      patch: { email: emailPayload }
    });
    mergeSecretStatusIntoSlice("dispatcher", res?.dispatchers, submittedPaths);
    if (keyEl && keyVal) keyEl.value = "";
    if (secEl && secVal) secEl.value = "";
    showToast("SES credentials saved securely (write-only).");
  } catch (err) {
    const msg = `Failed to save SES credentials: ${err.message}. Check the AWS credentials and try again.`;
    if (keyVal) {
      s4.fieldErrors["s4-secret-ses-key"] = msg;
      focusErrorId = "s4-secret-ses-key";
    }
    if (secVal) {
      s4.fieldErrors["s4-secret-ses-sec"] = msg;
      if (!focusErrorId) focusErrorId = "s4-secret-ses-sec";
    }
    showToast(`Failed to save SES credentials: ${err.message}`);
  } finally {
    s4.pendingMutations.delete(saveKey);
    render4ScreenSettings();
    if (focusErrorId) {
      document.getElementById(focusErrorId)?.focus?.();
    }
  }
}

export async function s4SaveSecretBatch(scope, entries = []) {
  const payload = {};
  const submittedInputs = [];
  const submittedInputIds = [];
  const submittedPaths = [];
  for (const entry of entries || []) {
    if (!entry?.fieldPath || !entry?.inputId) continue;
    const el = document.getElementById(entry.inputId);
    const val = el?.value?.trim();
    if (!val) continue;
    setNested(payload, entry.fieldPath, { value: val });
    submittedInputs.push(el);
    submittedInputIds.push(entry.inputId);
    submittedPaths.push(entry.fieldPath);
  }
  if (submittedPaths.length === 0) {
    const targetIds = (entries || []).map((entry) => entry?.inputId).filter(Boolean);
    for (const id of targetIds) {
      s4.fieldErrors[id] = "Enter or paste a credential value before saving.";
    }
    render4ScreenSettings();
    if (targetIds[0]) {
      document.getElementById(targetIds[0])?.focus?.();
    }
    return;
  }
  const keys = submittedPaths.map((p) => `save:${scope}:${p}`);
  if (
    keys.some((k) => s4.pendingMutations.has(k)) ||
    submittedPaths.some((p) => s4.pendingMutations.has(`clear:${scope}:${p}`))
  ) {
    return;
  }
  for (const entry of entries || []) {
    if (entry?.inputId) delete s4.fieldErrors[entry.inputId];
  }
  for (const k of keys) s4.pendingMutations.add(k);
  render4ScreenSettings();
  let hadError = false;
  try {
    const endpoint = scope === "feed" ? "/api/admin/feeds" : "/api/admin/dispatchers";
    const res = await apiRequest(endpoint, { method: "PUT", body: JSON.stringify(payload) });
    const serverSlice = scope === "feed" ? res?.feeds : res?.dispatchers;
    mergeSecretStatusIntoSlice(scope, serverSlice, submittedPaths);
    for (const el of submittedInputs) {
      if (el) el.value = "";
    }
    showToast("Credentials saved securely (write-only).");
  } catch (err) {
    hadError = true;
    const msg = `Failed to save credentials: ${err.message}. Check the values and try again.`;
    for (const id of submittedInputIds) {
      s4.fieldErrors[id] = msg;
    }
    showToast(`Failed to save credentials: ${err.message}`);
  } finally {
    for (const k of keys) s4.pendingMutations.delete(k);
    render4ScreenSettings();
    if (hadError && submittedInputIds[0]) {
      document.getElementById(submittedInputIds[0])?.focus?.();
    }
  }
}

export async function s4ClearSecret(scope, fieldPath) {
  const saveKey = `save:${scope}:${fieldPath}`;
  const clearKey = `clear:${scope}:${fieldPath}`;
  if (s4.pendingMutations.has(saveKey) || s4.pendingMutations.has(clearKey)) return false;

  const credentialLabel = SECRET_CREDENTIAL_LABELS[fieldPath] || "Saved Credential";
  const impactTarget = scope === "feed" ? "feed polling" : "live alert delivery";
  const confirmed = await showConfirmDialog({
    title: `Clear ${credentialLabel}`,
    message: `Remove the saved ${credentialLabel}? Write-only credentials cannot be recovered after clearing, and ${impactTarget} may stop until a new key is saved.`,
    confirmLabel: "Clear Credential",
    cancelLabel: "Cancel",
    danger: true
  });
  if (!confirmed) return false;
  if (s4.pendingMutations.has(saveKey) || s4.pendingMutations.has(clearKey)) return false;

  const payload = {};
  setNested(payload, fieldPath, { clear: true });
  s4.pendingMutations.add(clearKey);
  render4ScreenSettings();
  try {
    const endpoint = scope === "feed" ? "/api/admin/feeds" : "/api/admin/dispatchers";
    const res = await apiRequest(endpoint, { method: "PUT", body: JSON.stringify(payload) });
    const serverSlice = scope === "feed" ? res?.feeds : res?.dispatchers;
    mergeSecretStatusIntoSlice(scope, serverSlice, [fieldPath]);
    showToast("Saved credential cleared.");
    return true;
  } catch (err) {
    showToast(`Failed to clear credential: ${err.message}`);
    return false;
  } finally {
    s4.pendingMutations.delete(clearKey);
    render4ScreenSettings();
  }
}

export function s4DiscardAll() {
  if (s4.savingAll) return;
  if (s4.origUserAlerts) s4.userAlerts = JSON.parse(JSON.stringify(s4.origUserAlerts));
  if (s4.origUserContacts) s4.userContacts = JSON.parse(JSON.stringify(s4.origUserContacts));
  if (s4.origSystemFeeds) s4.systemFeeds = JSON.parse(JSON.stringify(s4.origSystemFeeds));
  if (s4.origSystemDispatchers) s4.systemDispatchers = JSON.parse(JSON.stringify(s4.origSystemDispatchers));
  s4.dirtySlices.clear();
  s4.fieldErrors = {};
  s4.formError = "";
  showToast("Discarded unsaved changes.");
  render4ScreenSettings();
}

export async function s4SaveAll() {
  if (s4.savingAll) return false;
  s4.savingAll = true;
  s4.formError = "";
  render4ScreenSettings();
  try {
    const saves = [
      {
        slice: "alerts",
        key: "userAlerts",
        origKey: "origUserAlerts",
        endpoint: "/api/me/alerts",
        wrapKey: "alerts",
        sliceKey: "alerts"
      },
      {
        slice: "contacts",
        key: "userContacts",
        origKey: "origUserContacts",
        endpoint: "/api/me/contacts",
        wrapKey: "contacts",
        sliceKey: "contacts",
        omitKeys: ["devices"]
      },
      {
        slice: "feeds",
        key: "systemFeeds",
        origKey: "origSystemFeeds",
        endpoint: "/api/admin/feeds",
        sliceKey: "feeds",
        omitKeys: ["auth"]
      },
      {
        slice: "dispatchers",
        key: "systemDispatchers",
        origKey: "origSystemDispatchers",
        endpoint: "/api/admin/dispatchers",
        sliceKey: "dispatchers"
      }
    ].filter((save) => s4.dirtySlices.has(save.slice));

    const outcomes = await Promise.allSettled(
      saves.map(async (save) => {
        const omitKeys = save.omitKeys || [];
        const sent = deepClone(s4[save.key] || {});
        const patch = computeSparseDiff(s4[save.origKey] || {}, sent, { omitKeys });
        if (Object.keys(patch).length > 0) {
          const res = await patchSliceWithFallback({ ...save, patch, omitPutKeys: omitKeys });
          // Edits made while this was saving stay on the page, unsaved.
          const newer = computeSparseDiff(sent, s4[save.key] || {}, { omitKeys });
          const saved = isPlainObject(res?.[save.sliceKey]) ? res[save.sliceKey] : sent;
          s4[save.origKey] = deepClone(saved);
          s4[save.key] = applyJsonMergePatch(saved, newer);
          if (res?.dispatcherAvailability) s4.dispatcherAvailability = deepClone(res.dispatcherAvailability);
          if (Object.keys(newer).length > 0) return;
        }
        s4.dirtySlices.delete(save.slice);
      })
    );
    const failed = outcomes.find((outcome) => outcome.status === "rejected");
    if (failed) throw failed.reason;

    s4.savingAll = false;
    if (saves.some((save) => save.slice === "feeds" || save.slice === "dispatchers")) {
      // These decide which sources and contact methods show as available.
      await load4ScreenSettings();
    } else {
      render4ScreenSettings();
    }
    showToast("Settings saved.");
    return true;
  } catch (err) {
    s4.formError = `Save failed: ${err.message}. Review your settings and try again.`;
    showToast(`Save failed: ${err.message}`, "error");
    return false;
  } finally {
    if (s4.savingAll) {
      s4.savingAll = false;
      render4ScreenSettings();
    }
  }
}

export async function s4OpenUsersAccessPolicy() {
  if (s4.dirtySlices.size > 0) {
    const confirmed = await showConfirmDialog({
      title: "Unsaved Settings Changes",
      message: "You have unsaved changes in Settings. Leave without saving and open the Users tab?",
      confirmLabel: "Leave Without Saving",
      cancelLabel: "Stay Here",
      danger: true
    });
    if (!confirmed) return false;
  }
  window.activateTab?.("view-users", true);
  return true;
}

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("beforeunload", (e) => {
    if (s4.dirtySlices.size > 0) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

if (typeof window !== "undefined") {
  window.s4SwitchTab = s4SwitchTab;
  window.s4SetSearch = s4SetSearch;
  window.s4SetFilter = s4SetFilter;
  window.s4ToggleExpandFeed = s4ToggleExpandFeed;
  window.s4ToggleAllFeeds = s4ToggleAllFeeds;
  window.s4ToggleUserFeed = s4ToggleUserFeed;
  window.s4SetFeedDefaultLevel = s4SetFeedDefaultLevel;
  window.s4SetCategoryDefaultLevel = s4SetCategoryDefaultLevel;
  window.s4UpdateThreshold = s4UpdateThreshold;
  window.s4UpdateTierField = s4UpdateTierField;
  window.s4UpdateSimpleField = s4UpdateSimpleField;
  window.s4UpdateQuietHours = s4UpdateQuietHours;
  window.s4ToggleQuietBypass = s4ToggleQuietBypass;
  window.s4SetSnooze = s4SetSnooze;
  window.s4UpdateAllClear = s4UpdateAllClear;
  window.s4UpdateAllClearPerLevel = s4UpdateAllClearPerLevel;
  window.s4ApplyPosturePreset = s4ApplyPosturePreset;
  window.s4PreviewTone = previewLevelTone;
  window.s4UpdateContactField = s4UpdateContactField;
  window.s4ToggleContactLevel = s4ToggleContactLevel;
  window.s4TestContactMethod = s4TestContactMethod;
  window.s4RenameDevice = s4RenameDevice;
  window.s4ToggleAdminFeed = s4ToggleAdminFeed;
  window.s4ToggleAdminFeedConfig = s4ToggleAdminFeedConfig;
  window.s4UpdateAdminFeedField = s4UpdateAdminFeedField;
  window.s4TestAdminFeed = s4TestAdminFeed;
  window.s4SetFlightSource = s4SetFlightSource;
  window.s4TestFlights = s4TestFlights;
  window.s4ForcePollAllFeeds = s4ForcePollAllFeeds;
  window.s4ToggleDispatcherConfig = s4ToggleDispatcherConfig;
  window.s4UpdateDispatcherField = s4UpdateDispatcherField;
  window.s4TestDispatcher = s4TestDispatcher;
  window.s4SaveSecret = s4SaveSecret;
  window.s4SaveSesSecrets = s4SaveSesSecrets;
  window.s4ClearSecret = s4ClearSecret;
  window.s4DiscardAll = s4DiscardAll;
  window.s4SaveAll = s4SaveAll;
  window.s4RetryLoadSlice = s4RetryLoadSlice;
  window.s4OpenUsersAccessPolicy = s4OpenUsersAccessPolicy;
}
