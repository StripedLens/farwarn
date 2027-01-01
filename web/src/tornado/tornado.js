// web/src/tornado/tornado.js
// Runs the live tornado layers and the map's History. Nothing loads unless its layer is on and the map is on screen.

import { apiRequest } from "../core/api.js";
import { state } from "../core/state.js";
import { escapeHtml, showToast } from "../core/utils.js";
import { isLayerActive, pauseLiveLayers } from "../map/map.js";
import { clearMapLayerError, reportMapLayerError } from "../map/resilience.js";
import { createPanes, drawItems, MAX_SHOWN } from "./draw.js";
import { createFloodLayer } from "./flood.js";
import { refreshTornadoPanel, setTornadoStatus } from "./panel.js";
import { mapPreference, onMapPreferenceChange } from "./preferences.js";
import * as sources from "./sources.js";

const view = state.tornado;
const MINUTE = 60_000;
const ROTATION_MIN_ZOOM = 7;
export const MAX_HISTORY_DAYS = 31;

const clock = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const storms = (json) => json.storms.map((s) => ({ ...s, kind: "storm" }));

/** Each live layer is made of one or more parts that refresh on their own. */
const LIVE = {
  tornadoAlerts: {
    name: "Tornado warnings",
    empty: "No tornado warnings or watches right now.",
    parts: [{ every: MINUTE, load: (signal) => sources.loadLiveAlerts(signal) }]
  },
  stormRotation: {
    name: "Storm rotation",
    empty: "No rotating storms right now.",
    parts: [{ every: 2 * MINUTE, load: async () => storms(await apiRequest("/api/map/storms", { logErrors: false })) }],
    keep: (storm) => storm.level >= { all: 0, rotating: 1, strong: 2 }[mapPreference("stormStrength")]
  },
  tornadoReports: {
    name: "Tornado reports",
    empty: "No reports in the last 24 hours, and no surveyed paths in the last 7 days.",
    parts: [
      { every: 5 * MINUTE, load: (signal) => sources.loadReports(signal) },
      {
        every: 30 * MINUTE,
        load: (signal) => sources.loadSurveyedPaths(Date.now() - 7 * sources.DAY, Date.now(), signal)
      }
    ]
  },
  tornadoOutlook: {
    name: "Tornado outlook",
    empty: "No area has a 2% or higher tornado chance.",
    parts: [{ every: 30 * MINUTE, load: (signal) => sources.loadOutlook(view.outlookDay, signal) }]
  }
};

const live = {}; // layer -> one { items, at, failed, busy } per part
let flood = null;
let started = false;

const onScreen = () => !document.hidden && state.mapInstance?.getContainer().offsetParent !== null;

function start() {
  if (started) return;
  started = true;
  const map = state.mapInstance;
  createPanes(map);
  flood = createFloodLayer(map, { onStatus: (text) => setTornadoStatus("floodZones", text) });
  flood.setOpacity(view.floodOpacity);
  map.on("moveend", onMapMoved);
  document.addEventListener("visibilitychange", tick);
  setInterval(tick, 15_000);
  onMapPreferenceChange((name) => {
    if (name === "stormStrength") drawLive("stormRotation");
    refreshTornadoPanel();
  });
}

function tick() {
  if (!onScreen()) return;
  for (const key of Object.keys(LIVE)) if (isLayerActive(key)) void refreshLive(key);
  const { on, range, loadedAt } = view.history;
  if (on && range !== "custom" && loadedAt && Date.now() - loadedAt > 10 * MINUTE) void loadHistory();
}

async function refreshLive(key, force = false) {
  const layer = LIVE[key];
  live[key] ||= layer.parts.map(() => ({ items: null, at: 0, tried: 0, failed: false, busy: null }));
  const now = Date.now();
  await Promise.all(
    layer.parts.map(async ({ every, load }, i) => {
      const part = live[key][i];
      if (part.busy && !force) return;
      // After a failure, try again sooner
      if (!force && now - part.tried < (part.failed ? MINUTE : every) - 2000) return;
      part.busy?.abort();
      const control = new AbortController();
      Object.assign(part, { busy: control, tried: now });
      if (!part.items) setTornadoStatus(key, "Loading…");
      try {
        const items = await load(control.signal);
        if (part.busy !== control) return;
        Object.assign(part, { items, at: Date.now(), failed: false });
      } catch (err) {
        if (part.busy !== control) return;
        part.failed = true;
        console.warn(`[${layer.name}]`, err?.message || err);
      }
      part.busy = null;
      if (isLayerActive(key)) drawLive(key);
    })
  );
}

function drawLive(key) {
  const layer = LIVE[key];
  const parts = live[key];
  if (!parts || !isLayerActive(key)) return;
  const now = Date.now();
  const items = parts
    .flatMap((part) => part.items || [])
    .filter((item) => (!item.expires || item.expires > now) && (!layer.keep || layer.keep(item)));
  const hidden = drawItems(state.mapInstance, state.layerGroups[key], items);

  const failed = parts.some((part) => part.failed);
  const at = Math.max(...parts.map((part) => part.at));
  const waiting = parts.some((part) => !part.items && !part.failed);
  if (failed) {
    const text = at ? `Couldn't update. Showing ${clock(at)}.` : "Not available right now.";
    setTornadoStatus(key, text);
    reportMapLayerError(key, {
      label: layer.name,
      statusText: text,
      severity: "warning",
      onRetry: () => refreshLive(key, true)
    });
    return;
  }
  clearMapLayerError(key);
  const more = hidden ? ` Showing the strongest ${MAX_SHOWN} here. Zoom in for more.` : "";
  setTornadoStatus(key, waiting ? "Loading…" : `${items.length ? "" : `${layer.empty} `}Updated ${clock(at)}.${more}`);
}

/** Called after any tornado layer is switched on or off. */
export function syncTornadoLayers() {
  if (!state.mapInstance) return;
  start();
  for (const key of Object.keys(LIVE)) {
    if (!isLayerActive(key)) {
      clearMapLayerError(key);
      continue;
    }
    drawLive(key);
    if (onScreen()) void refreshLive(key);
  }
  if (isLayerActive("floodZones")) flood.refresh();
  else flood.clear();
  refreshTornadoPanel();
}

let moveTimer = null;
function onMapMoved() {
  clearTimeout(moveTimer);
  moveTimer = setTimeout(() => {
    for (const key of Object.keys(LIVE)) if (isLayerActive(key)) drawLive(key);
    if (isLayerActive("floodZones")) flood.refresh();
    if (view.history.on) {
      drawHistory();
      if (view.history.show.rotation) void loadRotation();
    }
  }, 250);
}

export function setOutlookDay(day) {
  view.outlookDay = Number(day) === 2 ? 2 : 1;
  for (const part of live.tornadoOutlook || []) part.items = null;
  refreshTornadoPanel();
  void refreshLive("tornadoOutlook", true);
}

export function setFloodOpacity(value) {
  view.floodOpacity = Math.max(0.2, Math.min(1, Number(value) || 0.6));
  flood?.setOpacity(view.floodOpacity);
}

/** Tapping the map explains the flood zone there, when nothing else was tapped. */
export async function showFloodZone(latLng) {
  if (!flood || !isLayerActive("floodZones")) return;
  try {
    await flood.identify(latLng);
  } catch {
    showToast("FEMA didn't answer. Tap again to try once more.", "warning");
  }
}

// --- History ---

const past = { items: {}, control: null, rotationControl: null, rotationFor: "" };

/** The time shown: whole local days for chosen dates, or up to now. */
export function historyWindow(history, now = Date.now()) {
  if (history.range !== "custom") return { start: now - history.range * 60 * MINUTE, end: now };
  const end = new Date(`${history.to}T00:00`);
  end.setDate(end.getDate() + 1);
  return { start: new Date(`${history.from}T00:00`).getTime(), end: Math.min(now, end.getTime()) };
}

/** What's wrong with the chosen dates, or "". */
export function checkHistoryDates(from, to, now = Date.now()) {
  const [start, end] = [from, to].map((d) => new Date(`${d}T00:00`).getTime());
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "Choose both dates.";
  if (start > now || end > now) return "Dates can't be in the future.";
  if (new Date(start).getFullYear() < 1950) return "The earliest date is January 1, 1950.";
  if (end < start) return "The last date comes before the first.";
  if (Math.round((end - start) / sources.DAY) + 1 > MAX_HISTORY_DAYS)
    return `Choose ${MAX_HISTORY_DAYS} days or fewer.`;
  return "";
}

export function historyTitle(history, now = Date.now()) {
  if (history.range !== "custom") {
    return { 12: "the last 12 hours", 24: "the last 24 hours", 168: "the last week" }[history.range];
  }
  const { start, end } = historyWindow(history, now);
  const format = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });
  return format.formatRange(start, end - 1000);
}

function renderBanner() {
  const box = state.mapInstance.getContainer();
  let banner = document.getElementById("map-history-banner");
  box.parentElement.classList.toggle("is-map-history", view.history.on);
  if (!view.history.on) {
    banner?.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "map-history-banner";
    banner.setAttribute("role", "status");
    L.DomEvent.disableClickPropagation(banner);
    box.parentElement.appendChild(banner);
  }
  banner.innerHTML = `<span>Viewing ${escapeHtml(historyTitle(view.history))}</span>
    <button type="button" data-click-action="setMapTime" data-action-arg="live">Back to live</button>`;
}

export function setMapTime(mode) {
  const { history } = view;
  const on = mode === "history";
  if (history.on === on || !state.mapInstance) return;
  start();
  state.mapInstance.closePopup();
  if (on) {
    history.range = history.range || mapPreference("historyHours");
    pauseLiveLayers(true);
    history.on = true;
    state.layerGroups.tornadoHistory.addTo(state.mapInstance);
    void loadHistory();
  } else {
    past.control?.abort();
    past.rotationControl?.abort();
    past.items = {};
    past.rotationFor = "";
    history.on = false;
    state.layerGroups.tornadoHistory.clearLayers().remove();
    pauseLiveLayers(false);
    syncTornadoLayers();
  }
  renderBanner();
  refreshTornadoPanel();
}

export function setHistoryRange(value) {
  const { history } = view;
  history.error = "";
  if (value === "custom") {
    history.range = "custom";
    const day = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * MINUTE).toISOString().slice(0, 10);
    history.from ||= day(Date.now() - sources.DAY);
    history.to ||= day(Date.now());
  } else {
    history.range = Number(value);
  }
  refreshTornadoPanel();
  renderBanner();
  void loadHistory();
}

export function applyHistoryDates() {
  const { history } = view;
  const from = document.getElementById("history-from")?.value || "";
  const to = document.getElementById("history-to")?.value || "";
  history.error = checkHistoryDates(from, to);
  if (!history.error) Object.assign(history, { from, to });
  refreshTornadoPanel();
  if (history.error) return;
  renderBanner();
  void loadHistory();
}

export function toggleHistoryLayer(key, on) {
  view.history.show[key] = Boolean(on);
  refreshTornadoPanel();
  if (on && !past.items[key]) void loadHistory([key]);
  else drawHistory();
}

const EMPTY = {
  warnings: "No tornado warnings ended in this time.",
  watches: "No tornado watches ended in this time.",
  paths: "No tornado paths in this time.",
  damage: "No damage areas match a surveyed path."
};

/** Loads the switched-on history layers. Each shows as soon as it arrives. */
async function loadHistory(only = null) {
  const { history } = view;
  const wanted = (only || ["warnings", "watches", "paths", "damage", "rotation"]).filter((key) => history.show[key]);
  if (!only) {
    past.control?.abort();
    past.control = new AbortController();
    past.items = {};
    past.rotationFor = "";
    history.loadedAt = Date.now();
    drawHistory();
  }
  const { signal } = past.control;
  const { start: from, end: to } = historyWindow(history);
  const year = new Date(from).getFullYear();

  const load = {
    warnings: () => sources.loadPastWarnings(from, to, signal),
    watches: () => sources.loadPastWatches(from, to, signal),
    paths: () => sources.loadPastPaths(from, to, signal),
    damage: async () => sources.loadDamageAreas(from, to, await sources.loadSurveyedPaths(from, to, signal), signal)
  };
  await Promise.all(
    wanted.map(async (key) => {
      if (key === "rotation") return loadRotation();
      const status = `history-${key}`;
      setTornadoStatus(status, "Loading…");
      try {
        const items = await load[key]();
        if (signal.aborted) return;
        past.items[key] = items;
        const early = key === "warnings" && year < 2002 ? "Warning outlines start in 2002. " : "";
        setTornadoStatus(
          status,
          early + (items.length ? `${items.length.toLocaleString("en-US")} in the US.` : EMPTY[key])
        );
        clearMapLayerError(status);
        drawHistory();
      } catch (err) {
        if (signal.aborted) return;
        console.warn(`[History ${key}]`, err?.message || err);
        setTornadoStatus(status, "Not available right now.");
        reportMapLayerError(status, {
          label: `Past ${key}`,
          statusText: "Didn't load",
          severity: "warning",
          onRetry: () => loadHistory([key])
        });
      }
    })
  );
}

/** Rotation is loaded only for the area on screen, because the whole country would be far too much. */
async function loadRotation() {
  const say = (text) => setTornadoStatus("history-rotation", text);
  const map = state.mapInstance;
  const now = Date.now();
  const window = historyWindow(view.history, now);
  const ends = now - sources.ROTATION_DELAY_MS;
  if (window.start >= ends) {
    say("Rotation not available yet. NOAA adds it about 4 days later.");
    return;
  }
  if (map.getZoom() < ROTATION_MIN_ZOOM) {
    past.rotationControl?.abort();
    past.items.rotation = [];
    past.rotationFor = "";
    say("Zoom in to see rotation.");
    drawHistory();
    return;
  }
  const b = map.getBounds();
  const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((v) => v.toFixed(2)).join(",");
  const end = Math.min(window.end, ends);
  if (past.rotationFor === bbox) return;
  past.rotationFor = bbox;
  past.rotationControl?.abort();
  const control = new AbortController();
  past.rotationControl = control;
  say("Loading…");
  try {
    const items = await sources.loadPastRotation(window.start, end, bbox, control.signal);
    if (control.signal.aborted) return;
    past.items.rotation = items;
    const upTo =
      end < window.end
        ? ` Data ends about ${new Date(end).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.`
        : "";
    say(`${items.length ? `${items.length.toLocaleString("en-US")} in this area.` : "None in this area."}${upTo}`);
    drawHistory();
  } catch (err) {
    if (control.signal.aborted) return;
    past.rotationFor = "";
    console.warn("[History rotation]", err?.message || err);
    say("Not available right now. Move the map to try again.");
  }
}

function drawHistory() {
  const group = state.layerGroups.tornadoHistory;
  if (!group || !view.history.on) return;
  group.clearLayers();
  for (const key of ["watches", "warnings", "damage", "paths", "rotation"]) {
    if (!view.history.show[key] || !past.items[key]?.length) continue;
    const part = L.layerGroup();
    const hidden = drawItems(state.mapInstance, part, past.items[key]);
    group.addLayer(part);
    if (hidden) setTornadoStatus(`history-${key}`, `Showing the strongest ${MAX_SHOWN} here. Zoom in for more.`);
  }
}
