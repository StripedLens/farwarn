// web/src/tornado/panel.js
// The Tornado part of the Layers panel: the Live / History switch, each layer's options, legend and status.

import { renderSwitchToggle } from "../core/a11yControls.js";
import { renderIcon } from "../core/icons.js";
import { state } from "../core/state.js";
import { escapeHtml } from "../core/utils.js";
import { isLayerActive } from "../map/map.js";
import { HISTORY_RANGES, mapPreference, STORM_STRENGTHS } from "./preferences.js";

const view = state.tornado;

const mark = (style, text) => `<li><span class="tornado-key" style="${style}" aria-hidden="true"></span>${text}</li>`;
const line = (color, width, dashed = false) => `border-top: ${width}px ${dashed ? "dashed" : "solid"} ${color};`;
const EF_KEY = [
  ["0", "EF0"],
  ["1", "EF1"],
  ["2", "EF2"],
  ["3", "EF3"],
  ["4", "EF4"],
  ["5", "EF5"],
  ["unknown", "Unknown"]
]
  .map(([ef, text]) => mark(line(`var(--tornado-ef-${ef})`, 4), text))
  .join("");

const ALERT_KEY =
  mark(line("var(--accent-yellow)", 2), "Watch: tornadoes possible") +
  mark(line("var(--accent-red)", 3), "Warning: take shelter") +
  mark(line("var(--accent-red)", 6), "PDS: particularly dangerous") +
  mark(line("var(--accent-purple-vivid)", 6), "Emergency");

const LIVE_LAYERS = [
  { key: "tornadoAlerts", name: "Warnings and watches", legend: () => ALERT_KEY },
  {
    key: "stormRotation",
    name: "Storm rotation",
    options: () => `
      <label class="tornado-field"><span>Show</span>
        <select data-change-action="setMapPreference" data-action-arg="stormStrength">${choices(STORM_STRENGTHS, mapPreference("stormStrength"))}</select>
      </label>`,
    legend: () =>
      mark(line("var(--accent-rose)", 5), "Strong rotation") +
      mark(line("var(--accent-orange)", 3), "Rotating") +
      (mapPreference("stormStrength") === "all" ? mark(line("var(--accent-cyan)", 2), "Little or none") : "") +
      `<li>Arrow: where it may be in 30 minutes</li>`,
    note: "Computer estimate from radar, not a warning."
  },
  {
    key: "tornadoReports",
    name: "Reports and paths",
    legend: () =>
      `<li><span class="tornado-mark is-report" aria-hidden="true">▼</span>Report, last 24 hours</li>${EF_KEY}`,
    note: "Surveyed paths from the last 7 days. Surveys often take a few days."
  },
  {
    key: "tornadoOutlook",
    name: "Tornado outlook",
    options: () => `
      <div class="tornado-segments" role="group" aria-label="Outlook day">
        ${[
          [1, "Today"],
          [2, "Tomorrow"]
        ]
          .map(
            ([day, text]) =>
              `<button type="button" aria-pressed="${view.outlookDay === day}" data-click-action="setOutlookDay" data-action-arg="${day}">${text}</button>`
          )
          .join("")}
      </div>`,
    note: "Chance of a tornado within 25 miles of a point."
  },
  {
    key: "floodZones",
    name: "Flood zones (FEMA)",
    options: () => `
      <label class="tornado-field"><span>Opacity</span>
        <input type="range" min="0.2" max="1" step="0.1" value="${view.floodOpacity}" class="mini-slider" data-input-action="setFloodOpacity">
      </label>`,
    legend: () =>
      mark("background: var(--flood-high); height: 12px;", "High risk") +
      mark(
        "background: repeating-linear-gradient(45deg, var(--floodway) 0 3px, var(--flood-high) 3px 8px); height: 12px;",
        "Floodway"
      ) +
      mark("background: var(--flood-moderate); height: 12px;", "Moderate risk"),
    note: "Not for insurance decisions. Tap the map for a zone's meaning."
  }
];

const HISTORY_LAYERS = [
  { key: "warnings", name: "Warnings and emergencies" },
  { key: "watches", name: "Watches", note: "Approximate outlines, not exact counties." },
  {
    key: "paths",
    name: "Tornado paths",
    legend: () => `${EF_KEY}${mark(line("var(--text-muted)", 3, true), "Straight line, start to end")}`
  },
  { key: "damage", name: "Damage areas", note: "May be incomplete." },
  {
    key: "rotation",
    name: "Radar rotation",
    legend: () => `<li><span class="tornado-ring" aria-hidden="true"></span>Strong rotation</li>`,
    note: "Seen by radar. Doesn't mean there was a tornado."
  }
];

function choices(list, selected) {
  return list
    .map(
      ([value, text]) =>
        `<option value="${value}" ${String(value) === String(selected) ? "selected" : ""}>${escapeHtml(text)}</option>`
    )
    .join("");
}

function renderRow({ id, name, on, attrs, options, legend, note, status }) {
  return `
    <div class="tornado-layer">
      <div class="dock-layer-row">
        <span class="dock-layer-info"><span>${escapeHtml(name)}</span></span>
        ${renderSwitchToggle({ id, label: name, checked: on, attrs })}
      </div>
      ${
        on
          ? `<div class="tornado-options">
              ${options?.() || ""}
              ${legend ? `<ul class="tornado-legend">${legend()}</ul>` : ""}
              ${note ? `<p>${escapeHtml(note)}</p>` : ""}
              <p class="tornado-status" role="status">${escapeHtml(status || "")}</p>
            </div>`
          : ""
      }
    </div>`;
}

const renderLive = () =>
  LIVE_LAYERS.map((layer) =>
    renderRow({
      ...layer,
      id: `drawer-toggle-${layer.key}`,
      on: isLayerActive(layer.key),
      attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": layer.key },
      status: view.status[layer.key]
    })
  ).join("");

const dateValue = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function renderHistory() {
  const { range, from, to, show, error } = view.history;
  const today = dateValue(Date.now());
  const rows = HISTORY_LAYERS.map((layer) =>
    renderRow({
      ...layer,
      id: `history-toggle-${layer.key}`,
      on: show[layer.key],
      attrs: { "data-change-action": "toggleHistoryLayer", "data-action-arg": layer.key },
      status: view.status[`history-${layer.key}`]
    })
  ).join("");
  return `
    <label class="tornado-field"><span>Show</span>
      <select data-change-action="setHistoryRange">${choices([...HISTORY_RANGES, ["custom", "Choose dates"]], range)}</select>
    </label>
    ${
      range === "custom"
        ? `<div class="tornado-dates">
            <label><span>From</span><input type="date" id="history-from" min="1950-01-01" max="${today}" value="${from}"></label>
            <label><span>To</span><input type="date" id="history-to" min="1950-01-01" max="${today}" value="${to}"></label>
            <button type="button" class="tornado-apply" data-click-action="applyHistoryDates">Show</button>
          </div>
          <p class="tornado-status ${error ? "is-error" : ""}" role="status">${escapeHtml(error || "Up to 31 days. Paths go back to 1950.")}</p>`
        : ""
    }
    ${rows}`;
}

export function renderTornadoSection() {
  const past = view.history.on;
  const tab = (mode, text, on) =>
    `<button type="button" aria-pressed="${on}" data-click-action="setMapTime" data-action-arg="${mode}">${text}</button>`;
  return `
    <div class="tornado-segments" role="group" aria-label="Live or past data">${tab("live", "Live", !past)}${tab("history", "History", past)}</div>
    <div class="dock-section-title inland">${renderIcon("tornado", { size: 13 })}<span>${past ? "TORNADO HISTORY" : "TORNADO"}</span></div>
    ${past ? renderHistory() : renderLive()}`;
}

/** Redraws the section in place, keeping the keyboard where it was. */
export function refreshTornadoPanel() {
  const section = document.getElementById("tornado-section");
  if (!section) return;
  const active = section.contains(document.activeElement) ? document.activeElement : null;
  const find = (el) =>
    el.id ? `#${el.id}` : `[data-click-action="${el.dataset.clickAction}"][data-action-arg="${el.dataset.actionArg}"]`;
  const selector = active && (active.id || active.dataset.clickAction) ? find(active) : active?.tagName.toLowerCase();
  section.innerHTML = renderTornadoSection();
  if (selector) section.querySelector(selector)?.focus({ preventScroll: true });
}

/** Changes only a status line while the rest of the panel stays as it is. */
export function setTornadoStatus(key, text) {
  if (view.status[key] === text) return;
  view.status[key] = text;
  const id = key.startsWith("history-") ? `history-toggle-${key.slice(8)}` : `drawer-toggle-${key}`;
  const line = document.getElementById(id)?.closest(".tornado-layer")?.querySelector(".tornado-status");
  if (line) line.textContent = text;
}
