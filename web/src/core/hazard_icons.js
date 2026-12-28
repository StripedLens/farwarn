// web/src/core/hazard_icons.js
// Line icons for hazards, and how Settings groups feeds and alerts.
// Icons always sit beside text and stay neutral: color is reserved for alert levels.

const ICON_PATHS = Object.freeze({
  alert: `<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>`,
  weather: `<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.95 12.65a4 4 0 0 0-5.93-4.13"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>`,
  tornado: `<path d="M21 4H3"/><path d="M18 8H6"/><path d="M19 12H9"/><path d="M16 16h-6"/><path d="M11 20H9"/>`,
  storm: `<path d="M6 16.33A6 6 0 0 1 7 4.5h.79a7 7 0 0 1 12.95 4A4.5 4.5 0 0 1 18.5 16.4"/><path d="m13 11-4 6h6l-4 6"/>`,
  hurricane: `<circle cx="12" cy="12" r="3"/><path d="M20 3c-3-1-9-1.5-12.5 2.5C4.5 9 4.7 14 8 17"/><path d="M4 21c3 1 9 1.5 12.5-2.5 3-3.5 2.8-8.5-.5-11.5"/>`,
  flood: `<path d="M20 15.2A4.5 4.5 0 0 0 17.5 7h-1.8A7 7 0 1 0 4 13.9"/><path d="M8 15v3"/><path d="M12 13v5"/><path d="M16 15v3"/><path d="M5 22h14"/>`,
  snowflake: `<path d="M12 2v20"/><path d="m4 7 16 10"/><path d="m20 7-16 10"/><path d="m9 4 3 3 3-3"/><path d="m9 20 3-3 3 3"/>`,
  ice: `<path d="M3 4h18"/><path d="M5 4l2 9 2-9"/><path d="m10 4 2 16 2-16"/><path d="m15 4 2 11 2-11"/>`,
  flame: `<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>`,
  wind: `<path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>`,
  fog: `<path d="M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24"/><path d="M16 17H7"/><path d="M17 21H9"/>`,
  waves: `<path d="M2 7c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 12c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 17c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/>`,
  earthquake: `<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>`,
  air: `<circle cx="7" cy="8" r="3"/><circle cx="16" cy="6" r="2"/><circle cx="17" cy="15" r="4"/><circle cx="7" cy="17" r="2"/>`,
  solar: `<circle cx="8" cy="12" r="4"/><path d="M8 3v2"/><path d="M8 19v2"/><path d="M15 6c2 4 2 8 0 12"/><path d="M19 4c3 5 3 11 0 16"/>`,
  publicAlert: `<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>`,
  news: `<path d="M4 4h13v16H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2h-1"/><path d="M8 8h5"/><path d="M8 12h5"/><path d="M8 16h5"/>`
});

export function hazardIcon(name, size = 16) {
  return `<svg class="s4-hazard-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.alert}</svg>`;
}

const FEED_ICON_NAMES = Object.freeze({
  nws: "weather",
  spc: "storm",
  wpc: "flood",
  nhc: "hurricane",
  usgs: "earthquake",
  tsunami: "waves",
  nifc: "flame",
  airnow: "air",
  space: "solar",
  ipaws: "publicAlert",
  gdelt: "news"
});

export const feedIconName = (feedId) => FEED_ICON_NAMES[feedId] || "alert";

const FEED_SECTIONS = Object.freeze([
  { label: "Weather", feedIds: ["nws", "spc", "wpc", "nhc"] },
  { label: "Earth, water & fire", feedIds: ["usgs", "tsunami", "nifc"] },
  { label: "Air & space", feedIds: ["airnow", "space"] },
  { label: "Public safety & news", feedIds: ["ipaws", "gdelt"] }
]);

/** Splits feeds under the Settings headings. Feeds no heading names go last, under "Other sources". */
export function groupFeedsBySection(feeds) {
  const byId = new Map((feeds || []).map((feed) => [feed.id, feed]));
  const sections = FEED_SECTIONS.map(({ label, feedIds }) => {
    const members = feedIds.map((id) => byId.get(id)).filter(Boolean);
    for (const { id } of members) byId.delete(id);
    return { label, feeds: members };
  });
  sections.push({ label: "Other sources", feeds: [...byId.values()] });
  return sections.filter((section) => section.feeds.length > 0);
}

const CATEGORY_ICON_NAMES = Object.freeze({
  nws_severe: "storm",
  nws_tropical: "hurricane",
  nws_flood: "flood",
  nws_winter: "snowflake",
  nws_fire_wind: "flame",
  nws_marine_other: "waves"
});

export const categoryIconName = (category, feedId) => CATEGORY_ICON_NAMES[category.id] || feedIconName(feedId);

// Only the categories that mix different hazards are split further
const CATEGORY_HAZARDS = Object.freeze({
  nws_severe: [
    { label: "Tornado", icon: "tornado", events: ["Tornado Emergency", "Tornado Warning", "Tornado Watch"] },
    {
      label: "Thunderstorm & wind",
      icon: "storm",
      events: ["Severe Thunderstorm Warning", "Severe Thunderstorm Watch", "Extreme Wind Warning"]
    },
    { label: "Dust & other", icon: "alert", events: ["Dust Storm Warning", "Special Weather Statement"] }
  ],
  nws_winter: [
    {
      label: "Snow & blizzard",
      icon: "snowflake",
      events: ["Blizzard Warning", "Winter Storm Warning", "Winter Weather Advisory"]
    },
    { label: "Ice & freeze", icon: "ice", events: ["Ice Storm Warning", "Freeze Warning"] }
  ],
  nws_fire_wind: [
    { label: "Fire", icon: "flame", events: ["Red Flag Warning"] },
    { label: "Wind", icon: "wind", events: ["High Wind Warning", "Wind Advisory", "Lake Wind Advisory"] },
    { label: "Heat", icon: "sun", events: ["Excessive Heat Warning"] }
  ],
  nws_marine_other: [
    { label: "Marine", icon: "waves", events: ["Special Marine Warning"] },
    { label: "Fog", icon: "fog", events: ["Dense Fog Advisory"] }
  ]
});

/**
 * Splits a category's alerts by hazard: [{ label, icon, events }].
 * A category about one hazard comes back as a single group with no label.
 * An alert the split does not name yet lands in "Other".
 */
export function groupCategoryEvents(category, feedId) {
  const events = category.events || [];
  const hazards = CATEGORY_HAZARDS[category.id];
  if (!hazards) return [{ label: "", icon: categoryIconName(category, feedId), events }];
  const remaining = new Set(events);
  const groups = hazards.map(({ label, icon, events: names }) => {
    const members = events.filter((ev) => names.includes(String(ev.key).replace(/^nws:/, "")));
    for (const ev of members) remaining.delete(ev);
    return { label, icon, events: members };
  });
  groups.push({ label: "Other", icon: "alert", events: [...remaining] });
  return groups.filter((group) => group.events.length > 0);
}
