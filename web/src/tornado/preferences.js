// web/src/tornado/preferences.js
// Map choices saved in this browser.

export const STORM_STRENGTHS = [
  ["all", "All storms"],
  ["rotating", "Rotating storms"],
  ["strong", "Strong rotation only"]
];
export const HISTORY_RANGES = [
  [12, "Last 12 hours"],
  [24, "Last 24 hours"],
  [168, "Last week"]
];

const PREFERENCES = {
  stormStrength: { key: "map_storm_strength", choices: STORM_STRENGTHS, fallback: "rotating" },
  historyHours: { key: "map_history_hours", choices: HISTORY_RANGES, fallback: 24 }
};

const listeners = new Set();

/** The saved choice, or the default when nothing valid is saved. */
export function mapPreference(name) {
  const { key, choices, fallback } = PREFERENCES[name];
  const saved = localStorage.getItem(key);
  return choices.find(([value]) => String(value) === saved)?.[0] ?? fallback;
}

export function setMapPreference(name, value) {
  if (!PREFERENCES[name]) return;
  localStorage.setItem(PREFERENCES[name].key, String(value));
  for (const listener of listeners) listener(name);
}

export function onMapPreferenceChange(listener) {
  listeners.add(listener);
}
