// web/src/admin/settings_map.js
// Map data: storm and history defaults for this browser, the team's flight source and key, and credits.

import { escapeHtml } from "../core/utils.js";
import { getFieldErrorAttrs, renderFieldErrorHtml } from "../core/formValidation.js";
import { flightUsageText, monthlyEstimateText } from "../radar/flight-usage.js";
import { HISTORY_RANGES, mapPreference, STORM_STRENGTHS } from "../tornado/preferences.js";

const FIELD_ID = "s4-secret-flyitaly";
const REFRESH_CHOICES = { adsblol: [30, 60], flyitaly: [10, 15, 30, 60] };

const CREDITS = [
  [
    "Weather data, radar, storm data, tornado surveys and outlooks",
    "NOAA / National Weather Service",
    "https://www.weather.gov/"
  ],
  [
    "Past warnings, watches and tornado reports",
    "Iowa State University, Iowa Environmental Mesonet",
    "https://mesonet.agron.iastate.edu/"
  ],
  ["Flood zones", "FEMA National Flood Hazard Layer", "https://www.fema.gov/flood-maps/national-flood-hazard-layer"],
  ["Street and dark maps", "OpenFreeMap © OpenMapTiles, data from OpenStreetMap", "https://openfreemap.org"],
  [
    "Satellite and terrain maps",
    "U.S. Geological Survey",
    "https://www.usgs.gov/programs/national-geospatial-program/national-map"
  ],
  ["Flights (default)", "adsb.lol, Open Database License", "https://www.adsb.lol/"],
  ["Flights (with a key)", "FlyItalyADSB, CC BY-SA 4.0", "https://flyitalyadsb.com"]
];

const options = (choices, selected) =>
  choices
    .map(
      ([value, label]) =>
        `<option value="${value}" ${String(value) === String(selected) ? "selected" : ""}>${escapeHtml(label)}</option>`
    )
    .join("");

function renderFlights({ flights, usage, isTesting, testMessage, busy, fieldErrors }) {
  const hasKey = Boolean(flights.apiKey?.configured);
  const source = flights.source === "flyitaly" ? "flyitaly" : "adsblol";
  const refresh = REFRESH_CHOICES[source].includes(Number(flights.refreshSeconds))
    ? Number(flights.refreshSeconds)
    : source === "flyitaly"
      ? 15
      : 30;
  const label = (seconds) => (source === "flyitaly" ? monthlyEstimateText(seconds) : `${seconds} seconds`);
  const sourceButton = (id, name, note) => `
    <label class="s4-check">
      <input type="radio" name="s4-flight-source" value="${id}" ${source === id ? "checked" : ""} data-change-action="s4SetFlightSource">
      <span><strong>${name}</strong><br><span class="s4-muted">${note}</span></span>
    </label>`;
  return `
    <div class="s4-card">
      <div class="s4-card-head">
        <h2>Flight source</h2>
        <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestFlights" ${isTesting ? "disabled" : ""}>${isTesting ? "Testing…" : "Test"}</button>
      </div>
      <p class="s4-muted">Used by everyone on this server. Only one source is on at a time.</p>
      ${sourceButton("adsblol", "adsb.lol", "No key. 500 requests a day, updated every 30 seconds or slower.")}
      ${sourceButton("flyitaly", "FlyItalyADSB", "Needs your free key. 300,000 requests a month, updated as often as every 10 seconds.")}
      ${
        source === "flyitaly" && !hasKey
          ? `<p class="s4-muted-note" role="status">Add a key below. Until then, flights keep coming from adsb.lol.</p>`
          : ""
      }
      <label class="s4-field s4-mt-sm">
        <span>Refresh flights every</span>
        <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="flights.refreshSeconds">
          ${options(
            REFRESH_CHOICES[source].map((s) => [s, label(s)]),
            refresh
          )}
        </select>
      </label>
      ${source === "flyitaly" ? `<p class="s4-muted">Viewing hours are shared by everyone. The free plan also allows 30 requests a minute.</p>` : ""}
      ${usage ? `<p class="s4-muted" id="s4-flight-usage">${escapeHtml(flightUsageText(usage, usage.period === "day" ? Math.max(30, refresh) : refresh))}</p>` : ""}
      ${testMessage ? `<p class="s4-muted-note" role="status">${escapeHtml(testMessage)}</p>` : ""}
      <div class="s4-secret-box s4-mt-md">
        <div class="s4-secret-row">
          <label for="${FIELD_ID}">FlyItalyADSB key</label>
          <span class="${hasKey ? "s4-ok-pill" : "s4-warn-pill"}">${hasKey ? "Saved (••••••••)" : "Not added"}</span>
        </div>
        <div class="s4-secret-controls">
          <input type="password" id="${FIELD_ID}" class="s4-input-mono ${fieldErrors[FIELD_ID] ? "field-invalid" : ""}" ${getFieldErrorAttrs(FIELD_ID, fieldErrors[FIELD_ID])} placeholder="${hasKey ? "Paste a new key to replace it" : "Paste your key"}" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="flights.apiKey" data-action-arg3="${FIELD_ID}" ${busy ? "disabled" : ""}>${hasKey ? "Replace" : "Save key"}</button>
          ${hasKey ? `<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="flights.apiKey" ${busy ? "disabled" : ""}>Remove</button>` : ""}
        </div>
        ${renderFieldErrorHtml(FIELD_ID, fieldErrors[FIELD_ID])}
        <p class="s4-muted">The key stays on the server and is never shown again. Get one at <a href="https://flyitalyadsb.com" target="_blank" rel="noopener">flyitalyadsb.com</a>.</p>
      </div>
    </div>`;
}

export function renderMapDataScreen({
  systemFeeds,
  isAdmin,
  usage,
  testMessage = "",
  testingKeys = new Set(),
  pendingMutations = new Set(),
  fieldErrors = {}
}) {
  const busy = pendingMutations.has("save:feed:flights.apiKey") || pendingMutations.has("clear:feed:flights.apiKey");
  return `
    <section class="s4-section">
      <div class="s4-card">
        <div class="s4-card-head"><h2>Tornado layers</h2></div>
        <p class="s4-muted">Saved in this browser.</p>
        <label class="s4-field">
          <span>Storms to show</span>
          <select data-change-action="setMapPreference" data-action-arg="stormStrength">${options(STORM_STRENGTHS, mapPreference("stormStrength"))}</select>
        </label>
        <label class="s4-field s4-mt-sm">
          <span>History opens with</span>
          <select data-change-action="setMapPreference" data-action-arg="historyHours">${options(HISTORY_RANGES, mapPreference("historyHours"))}</select>
        </label>
      </div>
      ${
        isAdmin && systemFeeds
          ? renderFlights({
              flights: systemFeeds.flights || {},
              usage,
              testMessage,
              isTesting: testingKeys.has("flights"),
              busy,
              fieldErrors
            })
          : ""
      }
      <div class="s4-card">
        <div class="s4-card-head"><h2>Where map data comes from</h2></div>
        <dl class="s4-credits">
          ${CREDITS.map(
            ([what, who, url]) =>
              `<div><dt>${escapeHtml(what)}</dt><dd><a href="${url}" target="_blank" rel="noopener">${escapeHtml(who)}</a></dd></div>`
          ).join("")}
        </dl>
        <p class="s4-muted">NOAA, the National Weather Service, FEMA and the other sources don't endorse FarWarn. Flood zones are not for insurance decisions.</p>
      </div>
    </section>`;
}
