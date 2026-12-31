// web/src/map/map.js
// Leaflet Map Initialization, Base Maps, Layer Dock, and Spotlight Mask

import { ALERT_TYPE_DEFINITIONS, DROPDOWN_ALERT_CONFIG } from "../constants.js";
import { renderIconButton, renderSwitchToggle } from "../core/a11yControls.js";
import { bindDelegatedContainer } from "../core/delegation.js";
import { renderIcon } from "../core/icons.js";
import { uiIcon } from "../core/hazard_icons.js";
import { closePopover, openPopover } from "../core/modal.js";
import { state } from "../core/state.js";
import { getEffectiveTheme, onThemeChange } from "../core/theme.js";
import { getCssToken } from "../core/theme-tokens.js";
import { escapeHtml, getFacilityCoords, isFeedMasterDisabled, showToast } from "../core/utils.js";
import { formatRadarFallbackNotice, syncRadarControllers } from "../radar/radar.js";
import { clearOnDemandLayerState } from "./on-demand-layers.js";
import {
  clearMapEngineUnavailableBanner,
  clearMapLayerError,
  clearMapLayerStatus,
  createTileErrorTracker,
  renderMapEngineUnavailableBanner,
  reportMapLayerError
} from "./resilience.js";

const basemapTileTrackers = new Map();

export const DEFAULT_US_VIEW = Object.freeze({
  center: [39.8283, -98.5795],
  zoom: 4
});

export const US_REGION_PRESETS = Object.freeze({
  all: {
    id: "all",
    label: "Fit All",
    description: "All active facilities"
  },
  conus: {
    id: "conus",
    label: "CONUS",
    description: "Contiguous US",
    bounds: [
      [24.396308, -124.848974],
      [49.384358, -66.885444]
    ]
  },
  alaska: {
    id: "alaska",
    label: "Alaska",
    description: "Alaska region",
    bounds: [
      [51.2, -172.5],
      [71.5, -129.9]
    ]
  },
  hawaii: {
    id: "hawaii",
    label: "Hawaii",
    description: "Hawaiian Islands",
    bounds: [
      [18.85, -160.35],
      [22.3, -154.75]
    ]
  }
});

export const MAP_LAYERS = {
  facilities: {
    name: "Registered Facilities",
    icon: "mapPin",
    group: () => state.layerGroups.facility,
    category: "assets",
    default: true
  },
  spotlight: {
    name: "Spotlight",
    icon: "target",
    group: () => state.layerGroups.facilitySpotlight,
    category: "assets",
    default: false
  },
  flights: {
    name: "Live Flights (ADS-B)",
    icon: "plane",
    group: () => state.layerGroups.flights,
    category: "aviation",
    default: false
  },
  radar: {
    name: "Animated Doppler Radar",
    icon: "radar",
    group: () => state.layerGroups.radar,
    category: "radar",
    default: true
  },
  tropical: {
    name: "Tropical Storms & Tracks (NHC)",
    icon: "cyclone",
    group: () => state.layerGroups.tropicalStorms,
    category: "tropical",
    default: true
  },
  disturbances: {
    name: "7-Day Disturbances (TWO)",
    icon: "alertTriangle",
    group: () => state.layerGroups.tropicalDisturbances,
    category: "tropical",
    default: true
  },
  spaghetti: {
    name: "Hurricane Model Tracks (NHC)",
    icon: "waypoints",
    group: () => state.layerGroups.spaghetti,
    category: "tropical",
    default: true
  },
  tides: {
    name: "Coastal Tides (CO-OPS · Map Only)",
    icon: "waves",
    group: () => state.layerGroups.tides,
    category: "tropical",
    default: false
  },
  buoys: {
    name: "Ocean Buoys (NDBC)",
    icon: "anchor",
    group: () => state.layerGroups.buoy,
    category: "tropical",
    default: false
  },
  severe: {
    name: "Severe Warnings (TOR / SVR / FFW)",
    icon: "tornado",
    group: () => state.layerGroups.severe,
    category: "inland",
    default: true
  },
  viewportAlerts: {
    name: "All Alerts in Viewport (Zoom 8+)",
    icon: "globe",
    group: () => state.layerGroups.viewportAlerts,
    category: "assets",
    default: false
  },
  pastTornadoes: {
    name: "Tornados (Past)",
    icon: "tornado",
    group: () => state.layerGroups.pastTornadoes,
    category: "inland",
    default: false
  },
  earthquakes: {
    name: "Earthquakes (USGS GMPE)",
    icon: "activity",
    group: () => state.layerGroups.earthquake,
    category: "inland",
    default: true
  },
  wildfires: {
    name: "Wildfires & Red Flag (NIFC)",
    icon: "flame",
    group: () => state.layerGroups.wildfire,
    category: "inland",
    default: true
  },
  thermalHotspots: {
    name: "Thermal Hotspots (VIIRS)",
    icon: "satellite",
    group: () => state.layerGroups.thermalHotspots,
    category: "inland",
    default: false
  },
  rivers: {
    name: "River Height Gauges (USGS)",
    icon: "waves",
    group: () => state.layerGroups.river,
    category: "inland",
    default: false
  },
  wpc: {
    name: "Excessive Rainfall (WPC ERO)",
    icon: "cloudRain",
    group: () => state.layerGroups.wpc,
    category: "inland",
    default: true
  }
};

function inferSpsCategoryClient(alert) {
  const existing = String(alert.spsCategory || alert.telemetry?.spsCategory || "")
    .toLowerCase()
    .trim();
  if (existing) return existing;
  const ev = String(alert.event || "")
    .toLowerCase()
    .trim();
  if (!ev.startsWith("special weather statement")) return "";
  const text =
    `${alert.event || ""} ${alert.headline || ""} ${alert.description || ""} ${alert.instruction || ""}`.toLowerCase();
  if (/\b(snow squall|whiteout|blowing snow)\b/.test(text)) return "snow squalls";
  if (/\b(black ice|freezing drizzle|freezing fog|icy|slick roads|slippery)\b/.test(text))
    return "freezing drizzle & black ice";
  if (/\b(waterspout|funnel cloud|landspout)\b/.test(text)) return "funnel clouds & waterspouts";
  if (/\b(tropical|subtropical|remnants of)\b/.test(text)) return "tropical system hazards";
  if (
    /\b(thunderstorm|t-storm|gusty winds|pea size|half inch hail|marble size|frequent lightning|cloud to ground lightning|cloud-to-ground lightning|downpour|torrential|heavy rain|brief tornado|spin-up|spin up|weak rotation)\b/.test(
      text
    )
  )
    return "strong thunderstorms";
  if (/\b(fire danger|fire weather|wildfire|red flag|burn ban|brush fire|low relative humidity|dry fuels)\b/.test(text))
    return "elevated fire danger";
  if (/\b(dense fog|patchy fog|freezing fog|low visibility|visibility below)\b/.test(text)) return "patchy dense fog";
  if (/\b(heat index|hot temperatures|oppressive humidity|cold wind chill|frost|freeze)\b/.test(text))
    return "heat & cold advisories";
  if (/\b(rip current|high surf|sneaker wave|marine|coastal|beach)\b/.test(text)) return "coastal & marine statements";
  return "other statements";
}

export function isAlertDisabledOnMap(alert) {
  if (!alert) return false;
  const src = (alert.sourceFeed || alert.source || "").toLowerCase().trim();
  let provider = src;
  if (src === "usgs") provider = "usgs";
  else if (src === "nifc") provider = "nifc";
  else if (src === "wpc") provider = "wpc";
  else if (src === "spc") provider = "spc";
  else if (src === "nhc") provider = "nhc";
  else if (src === "airnow") provider = "airnow";
  else if (src === "ipaws") provider = "ipaws";
  else if (src === "tsunami") provider = "tsunami";
  else if (src === "space") provider = "space";
  else if (src === "nws" || !provider) provider = "nws";

  // Note: An endpoint disabled in settings applies to NOTIFICATIONS.
  // On the map, sessionDisabledAlertTypes controls what is displayed for this session.
  const disabledList = state.sessionDisabledAlertTypes?.[provider];
  if (!Array.isArray(disabledList) || disabledList.length === 0) return false;

  const eventName = (alert.event || alert.name || alert.headline || alert.hazard || "").toLowerCase().trim();
  const spsCat = inferSpsCategoryClient(alert);
  return disabledList.some((item) => {
    const dt = String(item || "")
      .toLowerCase()
      .trim();
    if (!dt) return false;
    if (eventName === dt) return true;

    if (dt.startsWith("sps:")) {
      const spsKey = dt.slice(4).trim();
      if (spsCat && spsCat === spsKey) return true;
      if (spsKey === "other statements" && (spsCat === "other statements" || eventName.includes("general notice")))
        return true;
      if (eventName.startsWith("special weather statement") && eventName.includes(spsKey)) return true;
      return false;
    }

    if (dt === "wind advisory" && eventName.includes("lake wind")) return false;
    if (dt === "flood warning") {
      if (
        eventName.includes("flash flood") ||
        eventName.includes("coastal flood") ||
        eventName.includes("lakeshore flood")
      )
        return false;
      return eventName.includes("flood warning");
    }
    if (dt === "flood watch") {
      if (
        eventName.includes("flash flood") ||
        eventName.includes("coastal flood") ||
        eventName.includes("lakeshore flood")
      )
        return false;
      return eventName.includes("flood watch");
    }
    if (dt === "flood advisory") {
      if (
        eventName.includes("coastal flood") ||
        eventName.includes("lakeshore flood") ||
        eventName.includes("flash flood")
      )
        return false;
      return (
        eventName.includes("flood advisory") ||
        eventName.includes("flood watch") ||
        eventName.includes("urban and small stream") ||
        eventName.includes("hydrologic")
      );
    }
    if (dt === "coastal flood advisory") {
      return (
        eventName.includes("coastal flood advisory") ||
        eventName.includes("coastal flood watch") ||
        eventName.includes("coastal flood statement") ||
        eventName.includes("lakeshore flood advisory")
      );
    }
    if (dt === "freeze warning") {
      return eventName.includes("freeze warning") || eventName.includes("freeze watch");
    }
    if (dt === "hurricane warning") {
      return eventName.includes("hurricane warning") || eventName.includes("hurricane watch");
    }
    if (dt === "storm surge warning") {
      return eventName.includes("storm surge warning") || eventName.includes("storm surge watch");
    }
    return eventName.includes(dt);
  });
}

export function isTropicalDisabledOnMap(s) {
  if (!s) return false;
  // Note: An endpoint disabled in settings applies to NOTIFICATIONS.
  // On the map, sessionDisabledAlertTypes controls what is displayed for this session.
  const disabledList = state.sessionDisabledAlertTypes?.nhc;
  if (!Array.isArray(disabledList) || disabledList.length === 0) return false;

  const type = s.isDisturbance ? "Formation Area" : s.classification || s.category || "Tropical Storm";
  const lowerType = type.toLowerCase().trim();

  return disabledList.some((item) => {
    const dt = item.toLowerCase().trim();
    if (lowerType === dt) return true;
    return lowerType.includes(dt);
  });
}

export function isLayerActive(key) {
  if (!state.mapInstance) return false;
  if (key === "spotlight") return state.spotlightMaskEnabled;
  if (key === "viewportAlerts") return Boolean(state.viewportAlertsUserEnabled);
  const grp = MAP_LAYERS[key]?.group();
  return grp ? state.mapInstance.hasLayer(grp) : false;
}

export const MAP_SETTINGS_STORAGE_KEY = "mission_control_map_settings";
const MAP_SETTINGS_VERSION = 2;
// Layers that fetch their own data when shown. They wait until the account's saved choices are known.
const ON_DEMAND_LAYER_KEYS = [
  "buoys",
  "rivers",
  "tides",
  "thermalHotspots",
  "pastTornadoes",
  "flights",
  "viewportAlerts"
];
let isApplyingMapSettings = false;
let appliedMapSettingsKey = null; // Storage key whose settings are on the map; only that key may be written

export function getMapSettingsStorageKey() {
  return state.currentUser?.uid ? `${MAP_SETTINGS_STORAGE_KEY}_${state.currentUser.uid}` : MAP_SETTINGS_STORAGE_KEY;
}

export function hasUserStoredMapSettings() {
  try {
    return localStorage.getItem(getMapSettingsStorageKey()) !== null;
  } catch {
    return false;
  }
}

export const LIGHT_DEFAULT_BASEMAP = "Street Map (OpenStreetMap)";
export const DARK_DEFAULT_BASEMAP = "Dark Mode (OpenStreetMap)";
export const BASEMAP_PINNED_STORAGE_KEY = "preferred_basemap_pinned";

const BASEMAP_ICON_NAMES = Object.freeze({
  "Street Map (OpenStreetMap)": "map",
  "Dark Mode (OpenStreetMap)": "moon",
  "Satellite Imagery (ESRI)": "satellite",
  "Topographic Relief (USGS)": "mountain",
  "World Topographic (ESRI)": "compass"
});

export function normalizeBasemapName(name) {
  const raw = String(name || "").trim();
  if (!raw) return raw;
  const cleaned = raw.replace(/^[^\p{L}\p{N}(]+/u, "").trim();
  return Object.hasOwn(BASEMAP_ICON_NAMES, cleaned) ? cleaned : raw;
}

let themeBasemapUnsubscribe = null;

export function getDefaultBasemapForTheme(theme = getEffectiveTheme()) {
  return theme === "light" ? LIGHT_DEFAULT_BASEMAP : DARK_DEFAULT_BASEMAP;
}

export function isBasemapManuallyPinned() {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(BASEMAP_PINNED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function getResolvedBasemapName(theme = getEffectiveTheme()) {
  if (isBasemapManuallyPinned() && typeof localStorage !== "undefined") {
    const pinned = localStorage.getItem("preferred_basemap");
    if (pinned) return normalizeBasemapName(pinned);
  }
  return getDefaultBasemapForTheme(theme);
}

export function syncBasemapWithTheme(effectiveTheme = getEffectiveTheme()) {
  if (isBasemapManuallyPinned()) return false;
  const targetName = getDefaultBasemapForTheme(effectiveTheme);
  if (!state.mapInstance || !state.baseMaps?.[targetName]) return false;
  if (state.activeBaseMapLayer === state.baseMaps[targetName]) return false;
  selectBasemap(targetName, { manual: false });
  return true;
}

export function getDefaultMapSettingsFromConfig(cfg) {
  const feeds = cfg?.feeds || {};
  const disabledMap = JSON.parse(JSON.stringify(cfg?.disabledAlertTypes || {}));

  const spcVal = cfg?.spc?.minRiskLevel !== undefined ? cfg.spc.minRiskLevel : 2;
  if (!disabledMap.spc && DROPDOWN_ALERT_CONFIG.spc) {
    disabledMap.spc = DROPDOWN_ALERT_CONFIG.spc.orderedTiers.filter((t) => t.level < Number(spcVal)).map((t) => t.key);
  }

  const wpcVal = cfg?.wpc?.minRiskLevel !== undefined ? cfg.wpc.minRiskLevel : 2;
  if (!disabledMap.wpc && DROPDOWN_ALERT_CONFIG.wpc) {
    disabledMap.wpc = DROPDOWN_ALERT_CONFIG.wpc.orderedTiers.filter((t) => t.level < Number(wpcVal)).map((t) => t.key);
  }

  const isFeedEnabled = (provKey) => {
    if (feeds[provKey] !== undefined) return feeds[provKey].enabled !== false;
    if (cfg?.[provKey]?.enabled !== undefined) return cfg[provKey].enabled !== false;
    return true;
  };

  // If an endpoint is disabled in settings (notifications disabled), disable all its alert types on the map BY DEFAULT.
  // The user can still check them or toggle the layer anytime to view them on the map.
  ALERT_TYPE_DEFINITIONS.forEach((def) => {
    if (!isFeedEnabled(def.provider)) {
      if (!Array.isArray(disabledMap[def.provider]) || disabledMap[def.provider].length === 0) {
        const allKeys = [];
        def.categories.forEach((cat) => {
          cat.types.forEach((t) => {
            allKeys.push(t.key);
          });
        });
        disabledMap[def.provider] = allKeys;
      }
    }
  });

  return {
    version: MAP_SETTINGS_VERSION,
    activeLayers: {
      facilities: true,
      spotlight: false,
      flights: false,
      radar: true,
      tropical: isFeedEnabled("nhc"),
      disturbances: isFeedEnabled("nhc"),
      tides: false,
      buoys: false,
      severe: isFeedEnabled("nws"),
      viewportAlerts: false,
      pastTornadoes: false,
      earthquakes: isFeedEnabled("usgs"),
      wildfires: isFeedEnabled("nifc"),
      thermalHotspots: false,
      rivers: false,
      wpc: isFeedEnabled("wpc")
    },
    radarOpacity: 0.55,
    spotlightOpacity: 0.65,
    spotlightMaskEnabled: false,
    facilityRadiusMiles: cfg?.facilities?.radiusMiles ?? 1.0,
    facilityDotRadius: 7,
    mapEarthquakeMinMag: cfg?.earthquakes?.minMagnitude ?? 2.8,
    tropicalPastEnabled: true,
    tropicalPastDays: 10,
    pastTornadoesHours: 24,
    pastTornadoesShowRadar: true,
    pastTornadoesShowVerified: true,
    thermalHotspotsHours: 24,
    preferredBasemap: getResolvedBasemapName(),
    layerDockMode:
      typeof localStorage !== "undefined" && localStorage.getItem("layer_dock_mode")
        ? localStorage.getItem("layer_dock_mode") === "icon-rail"
          ? "icon-rail"
          : "drawer"
        : typeof window !== "undefined" && window.innerWidth <= 768
          ? "icon-rail"
          : "drawer",
    sessionDisabledAlertTypes: disabledMap
  };
}

export function getUserMapSettings() {
  const activeLayers = {};
  for (const k of Object.keys(MAP_LAYERS)) {
    activeLayers[k] = isLayerActive(k);
  }

  return {
    version: MAP_SETTINGS_VERSION,
    activeLayers,
    radarOpacity: state.radarOpacity,
    spotlightOpacity: state.spotlightOpacity,
    spotlightMaskEnabled: state.spotlightMaskEnabled,
    facilityRadiusMiles: state.facilityRadiusMiles,
    facilityDotRadius: state.facilityDotRadius,
    mapEarthquakeMinMag: state.mapEarthquakeMinMag,
    tropicalPastEnabled: state.tropicalPastEnabled,
    tropicalPastDays: state.tropicalPastDays,
    pastTornadoesHours: state.pastTornadoesHours,
    pastTornadoesShowRadar: state.pastTornadoesShowRadar,
    pastTornadoesShowVerified: state.pastTornadoesShowVerified,
    thermalHotspotsHours: state.thermalHotspotsHours,
    preferredBasemap: getResolvedBasemapName(),
    layerDockMode:
      state.layerDockMode || (typeof window !== "undefined" && window.innerWidth <= 768 ? "icon-rail" : "drawer")
  };
}

export function saveUserMapSettings() {
  if (isApplyingMapSettings) return;
  const storageKey = getMapSettingsStorageKey();
  // Before an account's own settings are applied, the map still shows someone else's (or the defaults).
  if (!state.mapInstance || storageKey !== appliedMapSettingsKey) return;
  try {
    const settings = getUserMapSettings();
    localStorage.setItem(storageKey, JSON.stringify(settings));
  } catch (err) {
    console.warn("Failed to persist user map settings:", err);
  }
}

export function applyMapSettings(settings) {
  if (!settings) return;
  isApplyingMapSettings = true;
  try {
    // 1. Active layers
    if (settings.activeLayers && typeof settings.activeLayers === "object") {
      for (const [key, shouldBeActive] of Object.entries(settings.activeLayers)) {
        if (MAP_LAYERS[key]) {
          toggleMapLayer(key, Boolean(shouldBeActive));
        }
      }
    }

    // 2. Basemap (respect manual pin; otherwise follow active theme brightness)
    const desiredBasemap =
      isBasemapManuallyPinned() && settings.preferredBasemap && state.baseMaps?.[settings.preferredBasemap]
        ? settings.preferredBasemap
        : getDefaultBasemapForTheme();
    if (desiredBasemap && state.baseMaps?.[desiredBasemap]) {
      selectBasemap(desiredBasemap, { manual: false });
    }

    // 3. Layer Dock Mode
    if (settings.layerDockMode) {
      setLayerDockMode(settings.layerDockMode);
    }

    // 4. Radar opacity
    if (typeof settings.radarOpacity === "number") {
      if (typeof window.setRadarOpacity === "function") {
        window.setRadarOpacity(Math.round(settings.radarOpacity * 100));
      } else {
        state.radarOpacity = settings.radarOpacity;
      }
    }

    // 5. Spotlight opacity & mask
    if (typeof settings.spotlightOpacity === "number") {
      setSpotlightOpacity(Math.round(settings.spotlightOpacity * 100));
    }
    if (typeof settings.spotlightMaskEnabled === "boolean") {
      toggleSpotlightMask(settings.spotlightMaskEnabled);
    }

    // 6. Facility radius & dot radius
    if (typeof settings.facilityRadiusMiles === "number") {
      setFacilityRadius(settings.facilityRadiusMiles);
    }
    if (typeof settings.facilityDotRadius === "number" && typeof window.setFacilityDotRadius === "function") {
      window.setFacilityDotRadius(settings.facilityDotRadius);
    }

    // 7. Earthquake minimum magnitude
    if (typeof settings.mapEarthquakeMinMag === "number") {
      setMapEarthquakeMinMag(settings.mapEarthquakeMinMag);
    }

    // 8. Tropical history settings
    if (typeof settings.tropicalPastEnabled === "boolean") {
      toggleTropicalPast(settings.tropicalPastEnabled);
    }
    if (typeof settings.tropicalPastDays === "number") {
      setTropicalPastDays(settings.tropicalPastDays);
    }

    // 9. Past tornadoes settings
    if (typeof settings.pastTornadoesHours === "number" && typeof window.setPastTornadoesHours === "function") {
      window.setPastTornadoesHours(settings.pastTornadoesHours);
    }
    if (typeof settings.pastTornadoesShowRadar === "boolean") {
      state.pastTornadoesShowRadar = settings.pastTornadoesShowRadar;
      const chkR = document.getElementById("chk-past-tornadoes-radar");
      if (chkR) chkR.checked = settings.pastTornadoesShowRadar;
    }
    if (typeof settings.pastTornadoesShowVerified === "boolean") {
      state.pastTornadoesShowVerified = settings.pastTornadoesShowVerified;
      const chkV = document.getElementById("chk-past-tornadoes-verified");
      if (chkV) chkV.checked = settings.pastTornadoesShowVerified;
    }
    if (typeof settings.thermalHotspotsHours === "number") {
      state.thermalHotspotsHours = [24, 48, 168].includes(settings.thermalHotspotsHours)
        ? settings.thermalHotspotsHours
        : 24;
    }
  } finally {
    isApplyingMapSettings = false;
  }
}

export function loadAndApplyMapSettings() {
  let settings = null;
  const storageKey = getMapSettingsStorageKey();
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      settings = JSON.parse(raw);
    }
  } catch (err) {
    console.warn("Failed to parse stored map settings:", err);
  }

  if (!settings) {
    settings = getDefaultMapSettingsFromConfig(state.systemConfig);
  } else if (
    !(Number(settings.version) >= MAP_SETTINGS_VERSION) &&
    settings.activeLayers &&
    typeof settings.activeLayers === "object"
  ) {
    // Version 1 -> 2: buoys go off once; later choices are remembered.
    settings.activeLayers.buoys = false;
    // Version 1 could be saved before its layers existed, leaving every primary layer off. Later versions
    // can't, so all-off there is a deliberate choice.
    const anyPrimaryActive = Boolean(
      settings.activeLayers.facilities ||
        settings.activeLayers.severe ||
        settings.activeLayers.radar ||
        settings.activeLayers.tropical ||
        settings.activeLayers.earthquakes ||
        settings.activeLayers.wildfires ||
        settings.activeLayers.rivers ||
        settings.activeLayers.wpc ||
        settings.activeLayers.tides
    );
    if (!anyPrimaryActive) {
      try {
        localStorage.removeItem(storageKey);
      } catch {}
      settings = getDefaultMapSettingsFromConfig(state.systemConfig);
    }
  }

  if (!state.currentUser && settings.activeLayers) {
    settings = { ...settings, activeLayers: { ...settings.activeLayers } };
    for (const key of ON_DEMAND_LAYER_KEYS) settings.activeLayers[key] = false;
  }

  applyMapSettings(settings);
  if (state.mapInstance) appliedMapSettingsKey = storageKey;

  if (state.mapInstance && state.radarEnabled && !state.radarLayer && typeof window.initAnimatedRadar === "function") {
    window.initAnimatedRadar();
  }
}

/** The map starts before sign-in, so the account's saved layers are applied once the account is known. */
export function applyAccountMapSettings() {
  if (!state.mapInstance || appliedMapSettingsKey === getMapSettingsStorageKey()) return;
  loadAndApplyMapSettings();
}

const LAYER_PROVIDER_MAP = {
  severe: ["nws", "spc"],
  viewportAlerts: ["nws"],
  wildfires: ["nifc"],
  earthquakes: ["usgs"],
  wpc: ["wpc"],
  tropical: ["nhc"],
  disturbances: ["nhc"]
};

function ensureProviderAlertTypesEnabledOnManualToggle(layerKey) {
  if (isApplyingMapSettings) return;
  const providers = LAYER_PROVIDER_MAP[layerKey];
  if (!providers || !state.sessionDisabledAlertTypes) return;
  let changed = false;
  for (const prov of providers) {
    const def = ALERT_TYPE_DEFINITIONS.find((d) => d.provider === prov);
    const disabledList = state.sessionDisabledAlertTypes[prov];
    if (def && Array.isArray(disabledList) && disabledList.length > 0) {
      let totalTypes = 0;
      def.categories.forEach((c) => {
        totalTypes += (c.types || []).length;
      });
      if (disabledList.length >= totalTypes && totalTypes > 0) {
        state.sessionDisabledAlertTypes[prov] = [];
        changed = true;
      }
    }
  }
  if (changed) {
    syncAllMapFilterCheckboxes();
    updateMapAlertFilterCountBadge();
    refreshMapAlertLayers();
  }
}

export function toggleMapLayer(key, forceState) {
  if (!state.mapInstance || !MAP_LAYERS[key]) return;
  const grp = MAP_LAYERS[key].group();
  const currentState = isLayerActive(key);
  const nextState = forceState !== undefined ? Boolean(forceState) : !currentState;

  if (nextState) {
    ensureProviderAlertTypesEnabledOnManualToggle(key);
  }

  if (key === "spotlight") {
    toggleSpotlightMask(nextState);
  } else if (key === "flights") {
    if (nextState) {
      if (grp && !state.mapInstance.hasLayer(grp)) state.mapInstance.addLayer(grp);
      if (typeof window.enableFlightTrackingLayer === "function") {
        window.enableFlightTrackingLayer();
      } else {
        import("../radar/flights.js")
          .then((mod) => {
            if (isLayerActive("flights")) {
              mod?.enableFlightTrackingLayer?.();
            }
          })
          .catch(() => {
            // Non-blocking lazy chunk load failure
          });
      }
    } else {
      if (grp && state.mapInstance.hasLayer(grp)) state.mapInstance.removeLayer(grp);
      if (typeof window.disableFlightTrackingLayer === "function") window.disableFlightTrackingLayer();
    }
  } else if (key === "pastTornadoes") {
    if (nextState) {
      if (!state.pastTornadoesShowRadar && !state.pastTornadoesShowVerified) {
        state.pastTornadoesShowRadar = true;
        state.pastTornadoesShowVerified = true;
        const chkR = document.getElementById("chk-past-tornadoes-radar");
        const chkV = document.getElementById("chk-past-tornadoes-verified");
        if (chkR) chkR.checked = true;
        if (chkV) chkV.checked = true;
      }
      if (grp && !state.mapInstance.hasLayer(grp)) state.mapInstance.addLayer(grp);
      if (typeof window.loadPastTornadoes === "function") window.loadPastTornadoes();
    } else {
      if (grp && state.mapInstance.hasLayer(grp)) state.mapInstance.removeLayer(grp);
    }
  } else if (key === "viewportAlerts") {
    const nextBool = forceState !== undefined ? Boolean(forceState) : !state.viewportAlertsUserEnabled;
    state.viewportAlertsUserEnabled = nextBool;
    const currentZoom = state.mapInstance.getZoom ? state.mapInstance.getZoom() : 8;
    if (currentZoom < 8 && nextBool && !isApplyingMapSettings && typeof showToast === "function") {
      showToast("Viewport alerts will display when zoomed into Level 8+", "info");
    }
    updateViewportAlertsZoomState(true);
    updateLayerDockActiveBadge();
    saveUserMapSettings();
    return;
  } else if (key === "buoys") {
    if (nextState) {
      if (grp && !state.mapInstance.hasLayer(grp)) state.mapInstance.addLayer(grp);
      if (typeof window.loadAndRenderMapBuoys === "function") window.loadAndRenderMapBuoys(true);
    } else {
      if (grp && state.mapInstance.hasLayer(grp)) state.mapInstance.removeLayer(grp);
      clearOnDemandLayerState("buoys");
    }
  } else if (key === "rivers") {
    if (nextState) {
      if (grp && !state.mapInstance.hasLayer(grp)) state.mapInstance.addLayer(grp);
      if (typeof window.loadAndRenderMapRivers === "function") window.loadAndRenderMapRivers(true);
    } else {
      if (grp && state.mapInstance.hasLayer(grp)) state.mapInstance.removeLayer(grp);
      clearOnDemandLayerState("rivers");
    }
  } else if (key === "tides") {
    if (nextState) {
      if (grp && !state.mapInstance.hasLayer(grp)) state.mapInstance.addLayer(grp);
      if (typeof window.loadAndRenderMapTides === "function") window.loadAndRenderMapTides(true);
    } else {
      if (grp && state.mapInstance.hasLayer(grp)) state.mapInstance.removeLayer(grp);
      clearOnDemandLayerState("tides");
    }
  } else if (key === "thermalHotspots") {
    if (nextState) {
      if (grp && !state.mapInstance.hasLayer(grp)) state.mapInstance.addLayer(grp);
      if (typeof window.loadAndRenderMapThermalHotspots === "function") window.loadAndRenderMapThermalHotspots(true);
    } else {
      if (grp && state.mapInstance.hasLayer(grp)) state.mapInstance.removeLayer(grp);
      clearOnDemandLayerState("thermalHotspots");
    }
  } else if (grp) {
    if (nextState) {
      if (!state.mapInstance.hasLayer(grp)) state.mapInstance.addLayer(grp);
    } else {
      if (state.mapInstance.hasLayer(grp)) state.mapInstance.removeLayer(grp);
    }
  }

  if (key === "spaghetti") {
    if (nextState) {
      window.fetchAndRenderSpaghettiModels?.();
    } else {
      window.stopSpaghettiModels?.();
    }
  }

  if (key === "radar") {
    state.radarEnabled = nextState;
    if (!nextState) {
      clearMapLayerError("radar");
    } else if (!isApplyingMapSettings && !state.radarLayer && typeof window.initAnimatedRadar === "function") {
      window.initAnimatedRadar();
    }
    syncRadarControllers();
  }

  // Synchronize UI Checkboxes, Switch Toggles, and Rail Buttons
  const ids = [`drawer-toggle-${key}`, `flyout-toggle-${key}`, `layer-chk-${key}`, `sidebar-toggle-${key}`];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.checked = nextState;
  });

  const railBtn = document.getElementById(`rail-btn-${key}`);
  if (railBtn) {
    if (nextState) railBtn.classList.add("active");
    else railBtn.classList.remove("active");
  }

  updateLayerDockActiveBadge();
  saveUserMapSettings();
}

function updateLayerDockActiveBadge() {
  const badge = document.getElementById("layer-dock-badge");
  if (!badge) return;
  let activeCount = 0;
  for (const k of Object.keys(MAP_LAYERS)) {
    if (isLayerActive(k)) activeCount++;
  }
  badge.textContent = `${activeCount} active`;
}

export function isMobileViewport() {
  return typeof window !== "undefined" && window.innerWidth <= 768;
}

export function setLayerDockMode(mode) {
  if (mode !== "drawer" && mode !== "icon-rail") mode = "drawer";
  state.layerDockMode = mode;
  localStorage.setItem("layer_dock_mode", mode);
  hideFlyouts();
  renderLayerDock();
  saveUserMapSettings();
  if (typeof window !== "undefined" && window.innerWidth > 900) {
    const headerToggle = document.getElementById("btn-toggle-layer-dock");
    if (headerToggle) {
      headerToggle.setAttribute("aria-expanded", mode === "drawer" ? "true" : "false");
    }
  }
}

export function toggleMobileLayerSheet(forceState, { restoreFocus } = {}) {
  const next = forceState !== undefined ? Boolean(forceState) : !state.mobileLayerSheetOpen;
  if (state.mobileLayerSheetOpen === next && !state.activeFlyout) return;
  const prevSheet = typeof document !== "undefined" ? document.getElementById("mobile-layer-sheet") : null;
  const activeEl = typeof document !== "undefined" ? document.activeElement : null;
  const wasInsideSheet = Boolean(
    prevSheet && activeEl && typeof prevSheet.contains === "function" && prevSheet.contains(activeEl)
  );
  const launcherEl = typeof document !== "undefined" ? document.getElementById("btn-mobile-layer-launcher") : null;

  if (next) {
    dismissMapOverlays({ keepMobileSheet: true });
  }
  state.mobileLayerSheetOpen = next;
  if (!next) {
    hideFlyouts({ restoreFocus: false });
  }
  renderLayerDock();

  if (next) {
    const sheet = typeof document !== "undefined" ? document.getElementById("mobile-layer-sheet") : null;
    if (sheet) {
      openPopover(sheet, {
        triggerEl: launcherEl,
        initialFocus: "#btn-mobile-layer-sheet-close",
        restoreFocusTarget: () => document.getElementById("btn-mobile-layer-launcher"),
        role: "dialog",
        ariaModal: true,
        ariaLabel: "Map Layers",
        onClose: () => {
          if (state.mobileLayerSheetOpen) {
            toggleMobileLayerSheet(false, { restoreFocus: false });
          }
        }
      });
    }
  } else if (prevSheet) {
    const shouldRestore = restoreFocus !== undefined ? Boolean(restoreFocus) : wasInsideSheet;
    closePopover(prevSheet, { restoreFocus: shouldRestore, invokeOnClose: false });
  }
}

export function toggleDockFlyout(name, triggerEl) {
  const flyout = document.getElementById(`flyout-${name}`);
  if (!flyout) return;
  const resolvedTrigger =
    triggerEl ||
    document.querySelector?.(`#map-layer-dock [data-click-action="toggleDockFlyout"][data-action-arg="${name}"]`) ||
    null;
  const wasOpen = flyout.classList.contains("open") && state.activeFlyout === name;
  hideFlyouts({ restoreFocus: wasOpen });
  if (!wasOpen) {
    dismissMapOverlays({ keepFlyouts: true, keepMobileSheet: true });
    if (isMobileViewport()) {
      flyout.style.display = "flex";
      flyout.style.top = "";
      flyout.style.left = "";
      flyout.style.maxHeight = "";
      flyout.style.maxWidth = "";
      const sheet = document.getElementById("mobile-layer-sheet");
      if (sheet) {
        sheet.classList.add("drilldown-active");
      }
    } else if (resolvedTrigger) {
      flyout.style.display = "flex";
      const rect = resolvedTrigger.getBoundingClientRect();
      const mapEl = document.getElementById("map-container");
      const mapRect = mapEl
        ? mapEl.getBoundingClientRect()
        : { top: 52, left: 0, right: window.innerWidth, bottom: window.innerHeight - 34 };
      const dockEl = document.querySelector("#map-layer-dock .layer-dock-drawer, #map-layer-dock .layer-dock-rail");
      const dockRect = dockEl ? dockEl.getBoundingClientRect() : null;
      const searchEl = document.getElementById("map-top-search-wrapper");
      const searchRect = searchEl ? searchEl.getBoundingClientRect() : null;
      const attrEl = document.querySelector("#map-container .leaflet-control-attribution");
      const attrRect = attrEl ? attrEl.getBoundingClientRect() : null;
      const footerEl = document.getElementById("app-footer");
      const footerRect = footerEl ? footerEl.getBoundingClientRect() : null;

      const dockEdge = dockRect && dockRect.width > 0 ? Math.max(rect.right, dockRect.right) : rect.right;
      const minLeft = dockEdge + 12;
      const rightBound = Math.min(mapRect.right - 56, window.innerWidth - 12);
      const availableWidth = Math.max(240, rightBound - minLeft);

      const topBound = Math.max(
        mapRect.top + 12,
        searchRect && searchRect.height > 0 ? searchRect.bottom + 10 : mapRect.top + 12
      );
      const bottomCandidates = [mapRect.bottom - 38, window.innerHeight - 48];
      if (attrRect && attrRect.height > 0 && attrRect.top > topBound) {
        bottomCandidates.push(attrRect.top - 10);
      }
      if (footerRect && footerRect.height > 0 && footerRect.top > topBound) {
        bottomCandidates.push(footerRect.top - 10);
      }
      const bottomBound = Math.min(...bottomCandidates);
      const maxPopoverHeight = Math.max(180, bottomBound - topBound);

      flyout.style.maxHeight = `${maxPopoverHeight}px`;
      flyout.style.maxWidth = `${availableWidth}px`;

      const popoverHeight = Math.min(flyout.offsetHeight || 200, maxPopoverHeight);
      const targetTop = Math.max(topBound, Math.min(bottomBound - popoverHeight, rect.top));
      flyout.style.top = `${targetTop}px`;

      const popoverWidth = Math.min(flyout.offsetWidth || 360, availableWidth);
      let targetLeft = minLeft;
      if (targetLeft + popoverWidth > rightBound) {
        targetLeft = Math.max(minLeft, rightBound - popoverWidth);
      }
      flyout.style.left = `${targetLeft}px`;

      const arrowOffset = Math.max(14, Math.min(popoverHeight - 14, rect.top - targetTop + rect.height / 2 - 5));
      flyout.style.setProperty("--flyout-arrow-top", `${arrowOffset}px`);
    }
    flyout.classList.add("open");
    state.activeFlyout = name;
    openPopover(flyout, {
      triggerEl: resolvedTrigger,
      onClose: () => {
        hideFlyouts({ restoreFocus: false });
      }
    });
  }
}

export function hideFlyouts({ restoreFocus } = {}) {
  const allFlyouts = Array.from(document.querySelectorAll(".dock-flyout-popover"));
  const activeEl = typeof document !== "undefined" ? document.activeElement : null;
  const activeInsideFlyout = allFlyouts.some(
    (el) => el.classList?.contains("open") && activeEl && typeof el.contains === "function" && el.contains(activeEl)
  );
  const shouldRestore = restoreFocus !== undefined ? Boolean(restoreFocus) : activeInsideFlyout;

  allFlyouts.forEach((el) => {
    el.classList.remove("open");
    el.style.display = "";
    el.style.maxHeight = "";
    el.style.maxWidth = "";
    closePopover(el, { restoreFocus: shouldRestore, invokeOnClose: false });
  });
  document.querySelectorAll?.('#map-layer-dock [aria-controls^="flyout-"]').forEach((trigger) => {
    if (typeof trigger.setAttribute === "function") {
      trigger.setAttribute("aria-expanded", "false");
    }
  });
  const sheet = document.getElementById("mobile-layer-sheet");
  if (sheet) {
    sheet.classList.remove("drilldown-active");
  }
  state.activeFlyout = null;
}

export function closeDockFlyout() {
  if (typeof isMobileViewport === "function" && isMobileViewport()) {
    if (typeof toggleMobileLayerSheet === "function") toggleMobileLayerSheet(false, { restoreFocus: true });
    return;
  }
  hideFlyouts({ restoreFocus: true });
}

export function openAlertFiltersForProvider(provider, triggerEl = null) {
  const anchorEl =
    document.getElementById("rail-btn-alert-filters") ||
    document.querySelector(
      '#map-layer-dock .dock-layer-row[data-click-action="toggleDockFlyout"][data-action-arg="alert-filters"]'
    ) ||
    triggerEl;

  const flyout = document.getElementById("flyout-alert-filters");
  if (!flyout) return;

  if (!(flyout.classList.contains("open") && state.activeFlyout === "alert-filters")) {
    toggleDockFlyout("alert-filters", anchorEl);
  }

  const searchInput = flyout.querySelector('input[type="text"]');
  if (searchInput?.value) {
    searchInput.value = "";
    filterMapAlertTypeList("");
  }

  if (provider) {
    const targetBlock = document.getElementById(`map-filter-provider-${provider}`);
    if (targetBlock) {
      requestAnimationFrame(() => {
        targetBlock.scrollIntoView({ behavior: "smooth", block: "start" });
        targetBlock.classList.remove("map-filter-provider-highlight");
        void targetBlock.offsetWidth;
        targetBlock.classList.add("map-filter-provider-highlight");
        setTimeout(() => targetBlock.classList.remove("map-filter-provider-highlight"), 1400);
      });
    }
  }
}

export function selectBasemap(name, options = {}) {
  const resolvedName = normalizeBasemapName(name);
  if (!state.mapInstance || !state.baseMaps[resolvedName]) return;
  const isManual = options?.manual !== false && !isApplyingMapSettings;
  if (state.activeBaseMapLayer && state.mapInstance.hasLayer(state.activeBaseMapLayer)) {
    state.mapInstance.removeLayer(state.activeBaseMapLayer);
  }
  state.activeBaseMapLayer = state.baseMaps[resolvedName];
  const tracker = basemapTileTrackers.get(state.activeBaseMapLayer);
  if (tracker) tracker.reset();
  clearMapLayerError("basemap");
  state.activeBaseMapLayer.addTo(state.mapInstance);
  if (typeof localStorage !== "undefined") {
    if (isManual) {
      localStorage.setItem(BASEMAP_PINNED_STORAGE_KEY, "true");
      localStorage.setItem("preferred_basemap", resolvedName);
    } else if (!isBasemapManuallyPinned()) {
      localStorage.setItem("preferred_basemap", resolvedName);
    }
  }

  document.querySelectorAll(".basemap-radio-option").forEach((el) => {
    const isSelected = el.getAttribute("data-basemap") === resolvedName;
    if (isSelected) {
      el.classList.add("selected");
    } else {
      el.classList.remove("selected");
    }
    el.setAttribute("aria-checked", isSelected ? "true" : "false");
  });

  const basemapPopover = document.getElementById("basemap-control-popover");
  if (basemapPopover) basemapPopover.classList.remove("open");
  hideFlyouts();
  saveUserMapSettings();
}

export function toggleLayerDockMode() {
  if (isMobileViewport()) {
    return;
  }
  const next = state.layerDockMode === "drawer" ? "icon-rail" : "drawer";
  if (typeof window.setLayerDockMode === "function") {
    window.setLayerDockMode(next);
  }
}

export function getMapFitPadding(basePadding = 40) {
  const pad = typeof basePadding === "number" && Number.isFinite(basePadding) ? basePadding : 40;
  let leftInset = 0;
  if (typeof document !== "undefined" && typeof document.querySelector === "function") {
    const mapEl = document.getElementById("map-container");
    const dockEl = document.querySelector(".layer-dock-drawer") || document.querySelector(".layer-dock-rail");
    if (
      mapEl &&
      dockEl &&
      typeof mapEl.getBoundingClientRect === "function" &&
      typeof dockEl.getBoundingClientRect === "function"
    ) {
      const mapRect = mapEl.getBoundingClientRect();
      const dockRect = dockEl.getBoundingClientRect();
      if (
        dockRect.width > 0 &&
        dockRect.height > 0 &&
        dockRect.right > mapRect.left &&
        dockRect.left <= mapRect.left + 20
      ) {
        leftInset = Math.min(Math.round(dockRect.right - mapRect.left), Math.floor(mapRect.width * 0.45));
      }
    }
  }
  if (leftInset > 0) {
    return {
      paddingTopLeft: [leftInset + pad, pad],
      paddingBottomRight: [pad, pad]
    };
  }
  return { padding: [pad, pad] };
}

function closeRegionFrameControlMenu() {
  const pop = document.getElementById("region-frame-control-popover");
  if (pop) pop.classList.remove("open");
  const btn = document.querySelector(".leaflet-control-region-frame-btn");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

export function frameActiveFacilitiesOrDefault(options = {}) {
  if (!state.mapInstance) return false;
  const animate = options.animate !== false;
  const paddingOpts = Array.isArray(options.padding) ? { padding: options.padding } : getMapFitPadding(40);
  const maxZoom = typeof options.maxZoom === "number" ? options.maxZoom : 12;

  const facilities = Array.isArray(state.currentFacilities) ? state.currentFacilities : [];
  const visibleFacs = facilities.filter((f) => !f.isSilenced);
  const fitSource = visibleFacs.length > 0 ? visibleFacs : facilities;
  const validPoints = fitSource
    .map(getFacilityCoords)
    .filter(Boolean)
    .map((c) => [c.lat, c.lon]);

  if (validPoints.length > 0 && typeof state.mapInstance.fitBounds === "function") {
    state.mapInstance.fitBounds(validPoints, { ...paddingOpts, maxZoom, animate });
    return true;
  }

  if (typeof state.mapInstance.setView === "function") {
    state.mapInstance.setView(DEFAULT_US_VIEW.center, DEFAULT_US_VIEW.zoom, { animate });
  }
  return false;
}

export function frameMapRegion(regionKey, options = {}) {
  if (!state.mapInstance) return false;
  const key = String(regionKey || "all")
    .trim()
    .toLowerCase();
  const animate = options.animate !== false;

  let handled = false;
  if (key === "all") {
    frameActiveFacilitiesOrDefault({ animate });
    handled = true;
  } else {
    const preset = US_REGION_PRESETS[key];
    if (preset && Array.isArray(preset.bounds) && typeof state.mapInstance.fitBounds === "function") {
      state.mapInstance.fitBounds(preset.bounds, { ...getMapFitPadding(32), animate });
      handled = true;
    }
  }

  if (handled) {
    document.querySelectorAll(".region-frame-option").forEach((el) => {
      if (el.getAttribute("data-region") === key) {
        el.classList.add("selected");
      } else {
        el.classList.remove("selected");
      }
    });
    closeRegionFrameControlMenu();
    hideFlyouts();
  }
  return handled;
}

export function dismissMapOverlays({
  keepPopup = false,
  keepBasemap = false,
  keepRegionFrame = false,
  keepFlyouts = false,
  keepMobileSheet = false
} = {}) {
  if (!keepPopup && state.mapInstance && typeof state.mapInstance.closePopup === "function") {
    state.mapInstance.closePopup();
  }
  if (!keepBasemap && typeof document !== "undefined" && typeof document.getElementById === "function") {
    const basemapPopover = document.getElementById("basemap-control-popover");
    if (basemapPopover) basemapPopover.classList.remove("open");
  }
  if (!keepRegionFrame) {
    closeRegionFrameControlMenu();
  }
  if (!keepFlyouts && state.activeFlyout) {
    hideFlyouts();
  }
  if (!keepMobileSheet && state.mobileLayerSheetOpen) {
    toggleMobileLayerSheet(false);
  }
}

function readCssPxVar(el, varName, fallback) {
  if (el && typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    try {
      const raw = window.getComputedStyle(el).getPropertyValue(varName);
      const parsed = Number.parseFloat(raw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.round(parsed);
      }
    } catch {}
  }
  return fallback;
}

export function getMapPopupOptions(overrides = {}) {
  const mobile = isMobileViewport();
  const mapEl =
    typeof document !== "undefined" && typeof document.getElementById === "function"
      ? document.getElementById("map-container")
      : null;
  const viewMapEl =
    typeof document !== "undefined" && typeof document.getElementById === "function"
      ? document.getElementById("view-map")
      : null;
  const styleSource = mapEl || viewMapEl;

  const mapSize =
    state.mapInstance && typeof state.mapInstance.getSize === "function" ? state.mapInstance.getSize() : null;
  const mapRect = mapEl && typeof mapEl.getBoundingClientRect === "function" ? mapEl.getBoundingClientRect() : null;
  const mapWidth =
    (mapSize && Number.isFinite(mapSize.x) && mapSize.x > 0 ? mapSize.x : 0) ||
    (mapRect && Number.isFinite(mapRect.width) && mapRect.width > 0 ? mapRect.width : 0) ||
    (typeof window !== "undefined" && Number.isFinite(window.innerWidth) && window.innerWidth > 0
      ? window.innerWidth
      : 1280);

  const rightControlsWidth = readCssPxVar(styleSource, "--map-right-controls-width", mobile ? 58 : 56);
  const bottomSafeClearance = readCssPxVar(styleSource, "--map-bottom-safe-clearance", mobile ? 84 : 38);

  let topPad = mobile ? 64 : 68;
  if (mapRect && typeof document !== "undefined") {
    const topCandidates = [];
    if (typeof document.getElementById === "function") {
      const searchEl = document.getElementById("map-top-search-wrapper");
      if (searchEl) topCandidates.push(searchEl);
      const topBarEl = document.getElementById("map-overlay-top-bar");
      if (topBarEl && topBarEl.children) {
        for (const child of topBarEl.children) {
          topCandidates.push(child);
        }
      }
    }
    for (const el of topCandidates) {
      if (typeof el.getBoundingClientRect !== "function") continue;
      const rect = el.getBoundingClientRect();
      if (rect.height > 0 && rect.width > 0 && rect.bottom > mapRect.top) {
        topPad = Math.max(topPad, Math.min(180, Math.ceil(rect.bottom - mapRect.top + 10)));
      }
    }
  }

  let leftPad = 12;
  if (!mobile && mapRect && typeof document !== "undefined" && typeof document.querySelector === "function") {
    const dockEl = document.querySelector(".layer-dock-drawer") || document.querySelector(".layer-dock-rail");
    if (dockEl && typeof dockEl.getBoundingClientRect === "function") {
      const dockRect = dockEl.getBoundingClientRect();
      if (
        dockRect.width > 0 &&
        dockRect.height > 0 &&
        dockRect.right > mapRect.left &&
        dockRect.left <= mapRect.left + 20
      ) {
        const dockInset = Math.min(Math.round(dockRect.right - mapRect.left), Math.floor(mapWidth * 0.4));
        leftPad = Math.max(leftPad, dockInset + 12);
      }
    }
  }

  const rightPad = rightControlsWidth + 8;
  const bottomPad = bottomSafeClearance + 8;

  const requestedMaxWidth =
    typeof overrides.maxWidth === "number" && Number.isFinite(overrides.maxWidth) ? overrides.maxWidth : 340;
  const availableWidth = Math.max(220, Math.floor(mapWidth - leftPad - rightPad));
  const maxWidth = Math.min(requestedMaxWidth, availableWidth);

  return {
    autoPan: true,
    ...overrides,
    maxWidth,
    autoPanPaddingTopLeft: overrides.autoPanPaddingTopLeft ?? [leftPad, topPad],
    autoPanPaddingBottomRight: overrides.autoPanPaddingBottomRight ?? [rightPad, bottomPad]
  };
}

export function toggleRegionFrameControlMenu(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const pop = document.getElementById("region-frame-control-popover");
  if (!pop) return;
  const willOpen = !pop.classList.contains("open");
  if (willOpen) {
    dismissMapOverlays({ keepRegionFrame: true });
    pop.classList.add("open");
  } else {
    pop.classList.remove("open");
  }
  const btn = document.querySelector(".leaflet-control-region-frame-btn");
  if (btn) btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
}

export function toggleBasemapControlMenu(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const pop = document.getElementById("basemap-control-popover");
  if (!pop) return;
  const willOpen = !pop.classList.contains("open");
  if (willOpen) {
    dismissMapOverlays({ keepBasemap: true });
    pop.classList.add("open");
  } else {
    pop.classList.remove("open");
  }
}

export function setTropicalPastDays(val) {
  const days = Number(val);
  state.tropicalPastDays = Number.isNaN(days) ? 10 : Math.max(1, Math.min(10, days));
  const text =
    state.tropicalPastDays === 10
      ? "ALL (Full History)"
      : `${state.tropicalPastDays} ${state.tropicalPastDays === 1 ? "Day" : "Days"}`;

  const badge = document.getElementById("tropical-past-days-badge");
  if (badge) badge.textContent = text;
  const slider = document.getElementById("tropical-past-days-slider");
  if (slider) slider.value = String(state.tropicalPastDays);

  if (typeof window.renderTropicalOnMap === "function") {
    window.renderTropicalOnMap(state.currentTropicalStorms);
  }
  saveUserMapSettings();
}

export function toggleTropicalPast(checked) {
  state.tropicalPastEnabled = Boolean(checked);
  const chk = document.getElementById("chk-tropical-past");
  if (chk) chk.checked = state.tropicalPastEnabled;
  if (typeof window.renderTropicalOnMap === "function") {
    window.renderTropicalOnMap(state.currentTropicalStorms);
  }
  saveUserMapSettings();
}

export function setMapEarthquakeMinMag(val) {
  const m = Number(val);
  state.mapEarthquakeMinMag = Number.isNaN(m) ? 2.5 : Math.max(2.0, Math.min(7.0, m));
  localStorage.setItem("map_eq_min_mag", String(state.mapEarthquakeMinMag));
  const badge = document.getElementById("map-eq-mag-badge");
  if (badge) badge.textContent = `M${state.mapEarthquakeMinMag.toFixed(1)}+`;
  const slider = document.getElementById("map-eq-mag-slider");
  if (slider) slider.value = String(state.mapEarthquakeMinMag);

  if (typeof window.renderHazardPolygons === "function") {
    window.renderHazardPolygons(state.currentAlerts);
  }
  saveUserMapSettings();
}

export function updateViewportAlertsZoomState(shouldRender = true) {
  if (!state.mapInstance) return;
  const zoom = state.mapInstance.getZoom ? state.mapInstance.getZoom() : 8;
  const isZoomSufficient = zoom >= 8;

  const row = document.getElementById("dock-row-viewportAlerts");
  const rowBtn = row?.querySelector?.("button.dock-layer-trigger") || null;
  const toggle = document.getElementById("drawer-toggle-viewportAlerts");
  const badge = document.getElementById("viewport-alerts-zoom-hint");
  const railBtn = document.getElementById("rail-btn-viewportAlerts");
  const grp = state.layerGroups.viewportAlerts;

  if (isZoomSufficient) {
    if (row) row.classList.remove("dock-row-disabled");
    if (rowBtn) rowBtn.disabled = false;
    if (toggle) {
      toggle.disabled = false;
      toggle.checked = Boolean(state.viewportAlertsUserEnabled);
    }
    if (badge) {
      badge.style.display = "none";
    }
    if (railBtn) {
      railBtn.classList.remove("disabled");
      if (state.viewportAlertsUserEnabled) railBtn.classList.add("active");
      else railBtn.classList.remove("active");
    }

    if (state.viewportAlertsUserEnabled) {
      state.showViewportAllAlerts = true;
      if (grp && state.mapInstance && !state.mapInstance.hasLayer(grp)) {
        state.mapInstance.addLayer(grp);
      }
      if (shouldRender) {
        if (typeof window.scheduleViewportAlertsRender === "function") {
          window.scheduleViewportAlertsRender();
        } else if (typeof window.renderViewportAlerts === "function") {
          window.renderViewportAlerts();
        }
      }
    } else {
      state.showViewportAllAlerts = false;
      if (grp && state.mapInstance?.hasLayer(grp)) {
        state.mapInstance.removeLayer(grp);
      }
      if (typeof window.clearViewportAlerts === "function") {
        window.clearViewportAlerts();
      }
      clearMapLayerError("viewportAlerts");
      clearMapLayerStatus("viewportAlerts");
    }
  } else {
    // Zoom < 8: Disable toggle, grey it out, uncheck, and remove layer while preserving state.viewportAlertsUserEnabled
    if (row) row.classList.add("dock-row-disabled");
    if (rowBtn) rowBtn.disabled = true;
    if (toggle) {
      toggle.disabled = true;
      toggle.checked = false;
    }
    if (badge) {
      badge.style.display = "inline-flex";
    }
    if (railBtn) {
      railBtn.classList.add("disabled");
      railBtn.classList.remove("active");
    }
    state.showViewportAllAlerts = false;
    if (grp && state.mapInstance?.hasLayer(grp)) {
      state.mapInstance.removeLayer(grp);
    }
    if (typeof window.clearViewportAlerts === "function") {
      window.clearViewportAlerts();
    }
    clearMapLayerError("viewportAlerts");
    clearMapLayerStatus("viewportAlerts");
  }
}

export function buildAlertDropdownHtml(provider, category) {
  const conf = DROPDOWN_ALERT_CONFIG[provider];
  if (!conf) return "";
  const isMasterDisabled = isFeedMasterDisabled(provider);
  const currentVal = conf.getCurrentValue();
  const labelText = conf.label || category?.label || "Threshold:";

  return `
    <div style="margin-bottom: 7px;" class="map-filter-category-group map-filter-dropdown-group" data-provider="${provider}">
      <div style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-muted); margin-bottom: 3px; display: flex; justify-content: space-between; align-items: center;">
        <span class="map-filter-dropdown-title">${escapeHtml(labelText)}</span>
        ${isMasterDisabled ? '<span class="endpoint-muted-badge" title="Notifications are disabled in Settings. This threshold controls Command Map display only." style="font-size: var(--font-size-xs); color: var(--accent-cyan); font-weight: 600; cursor: help; background: rgba(56, 189, 248, 0.12); padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(56, 189, 248, 0.25);">(Map Only &bull; Alerts Muted)</span>' : ""}
      </div>
      <div style="margin-top: 3px;">
        <select class="map-alert-threshold-select mini-select" aria-label="${escapeHtml(labelText.replace(/:$/, ""))}" data-provider="${provider}" data-change-action="setMapAlertThreshold" data-action-arg="${provider}" style="cursor: pointer;">
          ${conf.options
            .map(
              (opt) => `
            <option value="${escapeHtml(opt.value)}" ${String(opt.value) === String(currentVal) ? "selected" : ""}>${escapeHtml(opt.label)}</option>
          `
            )
            .join("")}
        </select>
      </div>
    </div>
  `;
}

export function buildAlertCategoryCheckboxesHtml(provider, category) {
  if (DROPDOWN_ALERT_CONFIG[provider]) {
    return buildAlertDropdownHtml(provider, category);
  }
  const isMasterDisabled = isFeedMasterDisabled(provider);
  const disabledList = state.sessionDisabledAlertTypes?.[provider] || [];

  // Determine optimal layout: single column if <=3 items or if any label is long / descriptive (e.g. statements, wildfire, buoy hazards)
  const isLongCategory = category.types.some((t) => t.label.length > 24 || t.key.startsWith("sps:"));
  const useSingleColumn = category.types.length <= 3 || isLongCategory;
  const layoutStyle = useSingleColumn
    ? "display: flex; flex-direction: column; gap: 3px;"
    : "display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 6px;";

  return `
    <div style="margin-bottom: 7px;" class="map-filter-category-group">
      <div style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-muted); margin-bottom: 3px; display: flex; justify-content: space-between; align-items: center;">
        <span style="display: inline-flex; align-items: center; gap: 5px;">${category.icon ? uiIcon(category.icon, 13) : ""}<span>${escapeHtml(category.label)}</span></span>
        ${isMasterDisabled ? '<span class="endpoint-muted-badge" title="Notifications are disabled in Settings. Checking this box shows active hazards on the map only." style="font-size: var(--font-size-xs); color: var(--accent-cyan); font-weight: 600; cursor: help; background: rgba(56, 189, 248, 0.12); padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(56, 189, 248, 0.25);">(Map Only &bull; Alerts Muted)</span>' : ""}
      </div>
      <div style="${layoutStyle} width: 100%; box-sizing: border-box;">
        ${category.types
          .map((t) => {
            const isDisabled = disabledList.some((dt) => dt.toLowerCase() === t.key.toLowerCase());
            return `
            <label class="alert-type-label" title="${escapeHtml(t.label)}" style="font-size: var(--font-size-xs); padding: 2px 4px; display: flex; align-items: center; gap: 5px; min-width: 0; box-sizing: border-box; cursor: pointer;">
              <input type="checkbox" class="map-alert-type-cb" data-provider="${provider}" data-alert-type="${escapeHtml(t.key)}" ${!isDisabled ? "checked" : ""} data-change-action="toggleMapAlertType" data-action-arg="${provider}" data-action-arg2="${escapeHtml(t.key)}">
              <span style="min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(t.label)}</span>
            </label>
          `;
          })
          .join("")}
      </div>
    </div>
  `;
}

export function renderLayerDock() {
  const container = document.getElementById("map-layer-dock");
  if (!container) return;

  const mapEl = document.getElementById("map-container");
  const viewMapEl = document.getElementById("view-map");
  const isMobile = isMobileViewport();

  if (mapEl) {
    mapEl.classList.toggle("dock-mode-drawer", !isMobile && state.layerDockMode !== "icon-rail");
    mapEl.classList.toggle("dock-mode-rail", !isMobile && state.layerDockMode === "icon-rail");
    mapEl.classList.toggle("dock-mode-mobile-sheet", isMobile);
  }
  if (viewMapEl) {
    viewMapEl.classList.toggle("dock-mode-drawer", !isMobile && state.layerDockMode !== "icon-rail");
    viewMapEl.classList.toggle("dock-mode-rail", !isMobile && state.layerDockMode === "icon-rail");
  }
  container.classList.toggle("mobile-sheet-mode", isMobile);
  container.classList.toggle("mobile-sheet-open", isMobile && Boolean(state.mobileLayerSheetOpen));

  try {
    let activeCount = 0;
    for (const k of Object.keys(MAP_LAYERS)) {
      if (isLayerActive(k)) activeCount++;
    }

    const pastText =
      state.tropicalPastDays === 10
        ? "ALL (Full History)"
        : `${state.tropicalPastDays} ${state.tropicalPastDays === 1 ? "Day" : "Days"}`;
    const maxRadarFrame = state.radarFrames && state.radarFrames.length > 0 ? state.radarFrames.length - 1 : 0;
    const isRadarAnimated =
      state.radarMode === "animated" && Array.isArray(state.radarFrames) && state.radarFrames.length > 0;
    const isRadarFallback = state.radarMode === "static_fallback";
    const isRadarUnavailable = state.radarMode === "unavailable";
    const radarBadgeText = isRadarFallback ? "Static Fallback (IEM)" : isRadarUnavailable ? "Radar Unavailable" : "";
    const radarBadgeClass = isRadarFallback
      ? "radar-mode-badge static-fallback"
      : isRadarUnavailable
        ? "radar-mode-badge unavailable"
        : "radar-mode-badge";
    const radarNoticeText = formatRadarFallbackNotice(
      state.radarMode,
      state.radarFallbackRegion,
      state.radarNextRetryAt
    );
    const radarTimestampText = isRadarAnimated ? "Live Radar" : isRadarUnavailable ? "UNAVAILABLE" : "PAUSED (STATIC)";

    const flyoutBackBtn = `<button type="button" class="btn-flyout-back" data-click-action="hideFlyouts" data-stop-propagation="true" aria-label="Back to Layers">‹ Layers</button>`;
    const flyoutCloseBtn = `<button type="button" class="btn-flyout-close" data-click-action="closeDockFlyout" data-stop-propagation="true" title="Close" aria-label="Close panel">✕</button>`;

    const flyoutsHtml = `
    <!-- FLYOUT: MASTER ALERT & EVENT FILTERS -->
    <div id="flyout-alert-filters" class="dock-flyout-popover" style="width: 370px; max-width: calc(100vw - 24px); max-height: 80vh;">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <div class="dock-flyout-title-stack">
          <div class="dock-flyout-title" style="color: var(--accent-cyan); display: inline-flex; align-items: center; gap: 6px;">${uiIcon("zap", 14)}<span>Alert &amp; Event Types</span></div>
          <div style="font-size: var(--font-size-xs); color: var(--text-muted);">Saved to this browser &bull; Reset restores Settings defaults</div>
        </div>
        <span class="dock-flyout-header-actions">
          <button type="button" class="btn-dock-mode" data-click-action="resetMapAlertFiltersToSettings" title="Revert to Settings page saved configuration" style="font-size: var(--font-size-xs); color: var(--accent-cyan);">↺ Reset</button>
          ${flyoutCloseBtn}
        </span>
      </div>
      <input type="text" placeholder="Search alert types..." aria-label="Search alert types" class="grid-edit-input" style="font-size: var(--font-size-xs); padding: 4px 8px; margin-bottom: 8px;" data-input-action="filterMapAlertTypeList">
      <div class="map-filters-scroll-body" style="display: flex; flex-direction: column; gap: 8px;">
        ${ALERT_TYPE_DEFINITIONS.map(
          (def) => `
          <div id="map-filter-provider-${escapeHtml(def.provider)}" data-provider="${escapeHtml(def.provider)}" class="map-filter-provider-block" style="background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px; padding: 6px 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-light); display: inline-flex; align-items: center; gap: 6px;">${uiIcon(def.icon, 14)}<span>${escapeHtml(def.name)}</span></span>
              <div style="display: flex; gap: 3px;">
                <button type="button" class="btn-dock-mode" style="font-size: var(--font-size-xs); padding: 1px 4px;" data-click-action="setAllMapAlertTypesForProvider" data-action-arg="${def.provider}" data-action-arg2="true">All</button>
                <button type="button" class="btn-dock-mode" style="font-size: var(--font-size-xs); padding: 1px 4px;" data-click-action="setAllMapAlertTypesForProvider" data-action-arg="${def.provider}" data-action-arg2="false">None</button>
              </div>
            </div>
            ${def.categories.map((c) => buildAlertCategoryCheckboxesHtml(def.provider, c)).join("")}
          </div>
        `
        ).join("")}
      </div>
    </div>

    <!-- FLYOUT 3: DOPPLER RADAR PLAYBACK -->
    <div id="flyout-radar" class="dock-flyout-popover">
      <div class="dock-flyout-header radar-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title radar-flyout-title" style="display: inline-flex; align-items: center; gap: 6px;">${uiIcon("radar", 14)}<span>Doppler Radar Controls</span></span>
        <span class="dock-flyout-header-actions">
          <span id="radar-mode-badge" class="${radarBadgeClass}" style="display: ${radarBadgeText ? "inline-flex" : "none"};">${escapeHtml(radarBadgeText)}</span>
          ${renderSwitchToggle({
            id: "flyout-toggle-radar",
            label: "Toggle Doppler Radar layer",
            title: "Toggle Radar Layer",
            checked: isLayerActive("radar"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "radar" }
          })}
          ${flyoutCloseBtn}
        </span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <p id="radar-fallback-notice" class="radar-fallback-notice" style="display: ${radarNoticeText ? "block" : "none"};">${escapeHtml(radarNoticeText)}</p>
        <div id="radar-playback-controls" class="${isRadarAnimated ? "" : "radar-playback-disabled"}">
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">Playback Timeline:</span>
            <span id="radar-timestamp" class="panel-badge radar-ts-badge">${escapeHtml(radarTimestampText)}</span>
          </div>
          <div class="radar-playback-compact-row" style="display: flex; align-items: center; gap: 8px;">
            ${renderIconButton({
              id: "radar-play-btn",
              label: isRadarAnimated
                ? state.radarIsPlaying
                  ? "Pause radar animation"
                  : "Play radar animation"
                : "Radar playback unavailable in static fallback mode",
              title: isRadarAnimated ? "Play/Pause" : "Playback unavailable in static fallback mode",
              className: "btn-radar-mini",
              iconHtml: uiIcon(state.radarIsPlaying && isRadarAnimated ? "pause" : "play", 13),
              disabled: !isRadarAnimated,
              attrs: { "data-click-action": "toggleRadarAnimation" }
            })}
            <input type="range" id="radar-time-slider" aria-label="Radar playback timeline" min="0" max="${maxRadarFrame}" value="${isRadarAnimated ? state.radarFrameIndex : 0}" step="1" data-input-action="onRadarTimeSlider" class="mini-slider" style="flex: 1;" ${isRadarAnimated ? "" : "disabled"}>
          </div>
        </div>
        <button type="button" id="radar-retry-btn" class="btn-primary radar-retry-btn" style="display: ${isRadarAnimated ? "none" : "block"};" data-click-action="retryAnimatedRadar">Retry Animated</button>
        <div class="radar-opacity-section">
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">Radar Opacity:</span>
            <span id="radar-opacity-val" class="panel-badge">${Math.round(state.radarOpacity * 100)}%</span>
          </div>
          <input type="range" id="radar-opacity-slider" aria-label="Radar opacity" min="10" max="100" value="${Math.round(state.radarOpacity * 100)}" data-input-action="setRadarOpacity" class="mini-slider" style="width: 100%;">
        </div>
      </div>
    </div>

    <!-- FLYOUT 4: TROPICAL THREATS & NHC HAZARD TYPES -->
    <div id="flyout-tropical" class="dock-flyout-popover" style="width: 350px; max-width: calc(100vw - 24px); max-height: 75vh;">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title" style="display: inline-flex; align-items: center; gap: 6px;">${uiIcon("hurricane", 14)}<span>Tropical Track Options</span></span>
        <span class="dock-flyout-header-actions">
          ${renderSwitchToggle({
            id: "flyout-toggle-tropical",
            label: "Toggle Tropical Storms and Tracks layer",
            title: "Toggle Tropical Layer",
            checked: isLayerActive("tropical"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "tropical" }
          })}
          ${flyoutCloseBtn}
        </span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 0;">
          <div>
            <div style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-light); display: inline-flex; align-items: center; gap: 5px;">${uiIcon("waypoints", 13)}<span>Model Tracks (Spaghetti):</span></div>
            <div style="font-size: var(--font-size-xs); color: var(--text-muted);">Single models are often wrong. Rely on the official track and cone.</div>
          </div>
          ${renderSwitchToggle({
            id: "flyout-toggle-spaghetti",
            label: "Toggle Hurricane Model Tracks layer",
            checked: isLayerActive("spaghetti"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "spaghetti" }
          })}
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 0; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 8px;">
          <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-light);">Past Track Positions:</span>
          ${renderSwitchToggle({
            id: "chk-tropical-past",
            label: "Show tropical past track positions",
            checked: Boolean(state.tropicalPastEnabled),
            attrs: { "data-change-action": "toggleTropicalPast" }
          })}
        </div>
        <div>
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">History Window:</span>
            <span id="tropical-past-days-badge" class="panel-badge" style="background: rgba(249, 115, 22, 0.2); color: var(--accent-orange-light); border-color: rgba(249, 115, 22, 0.4);">${pastText}</span>
          </div>
          <input type="range" id="tropical-past-days-slider" aria-label="Tropical past track history window" min="1" max="10" step="1" value="${state.tropicalPastDays}" data-input-action="setTropicalPastDays" class="mini-slider" style="width: 100%; accent-color: var(--accent-orange);">
        </div>
        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
          <button type="button" class="btn-secondary" style="width: 100%; font-size: var(--font-size-xs); padding: 6px 10px;" data-click-action="openAlertFiltersForProvider" data-action-arg="nhc" data-stop-propagation="true">${uiIcon("zap", 13)} Filter alert types</button>
        </div>
      </div>
    </div>

    <!-- FLYOUT 5: FACILITY DISPLAY OPTIONS & SPOTLIGHT -->
    <div id="flyout-facilities" class="dock-flyout-popover" style="width: 310px;">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title" style="display: inline-flex; align-items: center; gap: 6px;">${uiIcon("mapPin", 14)}<span>Facility Markers &amp; Spotlight</span></span>
        <span class="dock-flyout-header-actions">
          ${renderSwitchToggle({
            id: "flyout-toggle-facilities",
            label: "Toggle Registered Facilities layer",
            title: "Toggle Facilities Layer",
            checked: isLayerActive("facilities"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "facilities" }
          })}
          ${flyoutCloseBtn}
        </span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div>
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">Location Dot Size:</span>
            <span id="dot-size-val-badge" class="panel-badge">${state.facilityDotRadius} px</span>
          </div>
          <input type="range" id="facility-dot-slider" aria-label="Facility location dot size" min="3" max="20" step="1" value="${state.facilityDotRadius}" data-input-action="setFacilityDotRadius" class="mini-slider" style="width: 100%;">
          <div style="display: flex; justify-content: space-between; font-size: var(--font-size-xs); color: var(--text-dim); margin-top: 2px;">
            <span>Small (3px)</span>
            <span>Default (7px)</span>
            <span>Large (20px)</span>
          </div>
        </div>

        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-light); display: inline-flex; align-items: center; gap: 5px;">${uiIcon("target", 13)}<span>Asset Spotlight Mask:</span></span>
            ${renderSwitchToggle({
              id: "flyout-toggle-spotlight",
              label: "Toggle Asset Spotlight Mask",
              checked: Boolean(state.spotlightMaskEnabled),
              stopPropagation: true,
              attrs: { "data-change-action": "toggleSpotlightMask" }
            })}
          </div>
          <div>
            <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">Asset Radius:</span>
              <span id="radius-val-badge" class="panel-badge">${state.facilityRadiusMiles.toFixed(1)} mi</span>
            </div>
            <input type="range" id="facility-radius-slider" aria-label="Asset spotlight radius" min="0.5" max="20" step="0.5" value="${state.facilityRadiusMiles}" data-input-action="setFacilityRadius" class="mini-slider" style="width: 100%;">
          </div>
          <div style="margin-top: 6px;">
            <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">Spotlight Opacity:</span>
              <span id="spotlight-opacity-badge" class="panel-badge spotlight-opacity-badge">${Math.round(state.spotlightOpacity * 100)}%</span>
            </div>
            <input type="range" id="spotlight-opacity-slider" aria-label="Spotlight opacity" class="spotlight-opacity-slider mini-slider" min="10" max="100" step="5" value="${Math.round(state.spotlightOpacity * 100)}" data-input-action="setSpotlightOpacity" style="width: 100%;">
          </div>
        </div>
      </div>
    </div>

    <!-- FLYOUT 10B: SATELLITE THERMAL HOTSPOTS (VIIRS 375M · MAP-ONLY) -->
    <div id="flyout-thermalHotspots" class="dock-flyout-popover" style="width: 280px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title" style="color: var(--accent-orange-light); display: inline-flex; align-items: center; gap: 6px;">${uiIcon("satellite", 14)}<span>Thermal Hotspots (VIIRS · Map Only)</span></span>
        <span class="dock-flyout-header-actions">
          ${renderSwitchToggle({
            id: "flyout-toggle-thermalHotspots",
            label: "Toggle Thermal Hotspots layer",
            title: "Toggle Thermal Hotspots Layer",
            checked: isLayerActive("thermalHotspots"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "thermalHotspots" }
          })}
          ${flyoutCloseBtn}
        </span>
      </div>
      <div style="font-size: var(--font-size-xs); color: var(--text-muted); line-height: 1.4;">Live NASA FIRMS / VIIRS 375m satellite thermal anomalies colored by Fire Radiative Power (MW). Map browsing only; does not generate alerts.</div>
      <div style="margin-top: 8px;">
        <label for="thermal-hotspots-hours-select" style="font-size: var(--font-size-xs); color: var(--text-muted); display: block; margin-bottom: 4px;">Detection Window:</label>
        <select id="thermal-hotspots-hours-select" style="width: 100%; font-size: var(--font-size-xs); padding: 4px 6px;" data-change-action="setThermalHotspotsHours" data-stop-propagation="true">
          <option value="24" ${state.thermalHotspotsHours === 24 ? "selected" : ""}>Last 24 Hours</option>
          <option value="48" ${state.thermalHotspotsHours === 48 ? "selected" : ""}>Last 48 Hours</option>
          <option value="168" ${state.thermalHotspotsHours === 168 ? "selected" : ""}>Last 7 Days</option>
        </select>
      </div>
      <div id="thermal-map-status" style="font-size: var(--font-size-xs); color: var(--text-slate-light); margin-top: 6px; padding: 4px 6px; background: rgba(249,115,22,0.12); border-radius: 4px;">${isLayerActive("thermalHotspots") ? `${state.mapThermalState?.count || 0} hotspots in view` : "Toggle layer on to browse thermal hotspots"}</div>
      <button type="button" class="btn-secondary" style="width: 100%; font-size: var(--font-size-xs); padding: 6px 10px; margin-top: 6px;" data-click-action="refreshThermalHotspotsInView" data-stop-propagation="true">↻ Refresh Hotspots in View</button>
    </div>

    <!-- FLYOUT 10C: USGS RIVER HEIGHT GAUGES (MAP-ONLY) -->
    <div id="flyout-rivers" class="dock-flyout-popover" style="width: 280px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title" style="color: var(--accent-cyan); display: inline-flex; align-items: center; gap: 6px;">${uiIcon("waves", 14)}<span>River Gauges (USGS · Map Only)</span></span>
        <span class="dock-flyout-header-actions">
          ${renderSwitchToggle({
            id: "flyout-toggle-rivers",
            label: "Toggle River Gauges layer",
            title: "Toggle River Gauges Layer",
            checked: isLayerActive("rivers"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "rivers" }
          })}
          ${flyoutCloseBtn}
        </span>
      </div>
      <div style="font-size: var(--font-size-xs); color: var(--text-muted); line-height: 1.4;">Live USGS NWIS stream gauge heights (ft) for the current viewport. Zoom in (area &le; 25 deg&sup2;) to load gauges. Map browsing only; does not generate alerts.</div>
      <div id="rivers-map-status" style="font-size: var(--font-size-xs); color: var(--text-slate-light); margin-top: 6px; padding: 4px 6px; background: rgba(56,189,248,0.12); border-radius: 4px;">${isLayerActive("rivers") ? (state.mapRiversState?.zoomRequired ? "Zoom in closer to load gauges" : `${state.mapRiversState?.count || 0} gauges in view`) : "Toggle layer on to browse USGS river gauges"}</div>
      <button type="button" class="btn-secondary" style="width: 100%; font-size: var(--font-size-xs); padding: 6px 10px; margin-top: 6px;" data-click-action="refreshRiversInView" data-stop-propagation="true">↻ Refresh Gauges in View</button>
    </div>

    <!-- FLYOUT 10D: NOAA CO-OPS COASTAL TIDES (MAP-ONLY) -->
    <div id="flyout-tides" class="dock-flyout-popover" style="width: 280px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title" style="color: var(--accent-green-light); display: inline-flex; align-items: center; gap: 6px;">${uiIcon("waves", 14)}<span>Coastal Tides (CO-OPS · Map Only)</span></span>
        <span class="dock-flyout-header-actions">
          ${renderSwitchToggle({
            id: "flyout-toggle-tides",
            label: "Toggle Coastal Tides layer",
            title: "Toggle Coastal Tides Layer",
            checked: isLayerActive("tides"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "tides" }
          })}
          ${flyoutCloseBtn}
        </span>
      </div>
      <div style="font-size: var(--font-size-xs); color: var(--text-muted); line-height: 1.4;">On-demand coastal water level stations for map browsing only; does not generate alerts or notifications.</div>
      <div id="tides-map-status" style="font-size: var(--font-size-xs); color: var(--text-slate-light); margin-top: 6px; padding: 4px 6px; background: rgba(0,165,114,0.14); border-radius: 4px;">${isLayerActive("tides") ? `${state.mapTidesState?.count || 0} ${(state.mapTidesState?.count || 0) === 1 ? "station" : "stations"} in view` : "Toggle layer on to browse NOAA CO-OPS stations"}</div>
      <button type="button" class="btn-secondary" style="width: 100%; font-size: var(--font-size-xs); padding: 6px 10px; margin-top: 6px;" data-click-action="refreshTidesInView" data-stop-propagation="true">↻ Refresh Stations in View</button>
    </div>

    <!-- FLYOUT 9: USGS EARTHQUAKES HAZARDS -->
    <div id="flyout-earthquakes" class="dock-flyout-popover" style="width: 310px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title" style="color: var(--accent-red-light); display: inline-flex; align-items: center; gap: 6px;">${uiIcon("earthquake", 14)}<span>USGS Seismic Hazards</span></span>
        <span class="dock-flyout-header-actions">
          ${renderSwitchToggle({
            id: "flyout-toggle-earthquakes",
            label: "Toggle Earthquakes layer",
            title: "Toggle Earthquakes Layer",
            checked: isLayerActive("earthquakes"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "earthquakes" }
          })}
          ${flyoutCloseBtn}
        </span>
      </div>
      <div>
        <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">Min Display Magnitude:</span>
          <span id="map-eq-mag-badge" class="panel-badge" style="background: rgba(239, 68, 68, 0.2); color: var(--accent-red-light); border-color: rgba(239, 68, 68, 0.4);">M${state.mapEarthquakeMinMag.toFixed(1)}+</span>
        </div>
        <input type="range" id="map-eq-mag-slider" aria-label="Minimum earthquake display magnitude" min="2.0" max="7.0" step="0.1" value="${state.mapEarthquakeMinMag}" data-input-action="setMapEarthquakeMinMag" class="mini-slider" style="width: 100%; accent-color: var(--accent-red);">
        <div style="display: flex; justify-content: space-between; font-size: var(--font-size-xs); color: var(--text-dim); margin-top: 2px;">
          <span>M2.0 (All US)</span>
          <span>M4.0 (Moderate)</span>
          <span>M7.0 (Major)</span>
        </div>
      </div>
    </div>

    <!-- FLYOUT 12: PAST TORNADO WARNINGS (HISTORICAL) -->
    <div id="flyout-pastTornadoes" class="dock-flyout-popover" style="min-width: 290px; max-width: 330px;">
      <div class="dock-flyout-header">
        ${flyoutBackBtn}
        <span class="dock-flyout-title" style="color: var(--accent-yellow-light); display: inline-flex; align-items: center; gap: 6px;">${uiIcon("tornado", 14)}<span>Historical Tornado Warnings</span></span>
        <span class="dock-flyout-header-actions">${flyoutCloseBtn}</span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(255,255,255,0.03); padding: 6px 8px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.05);">
          <div>
            <div style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-main);">Tornado Layer Active</div>
            <div style="font-size: var(--font-size-xs); color: var(--text-muted);">Show past tracks on map</div>
          </div>
          ${renderSwitchToggle({
            id: "flyout-toggle-pastTornadoes",
            label: "Toggle Historical Tornado Warnings layer",
            checked: isLayerActive("pastTornadoes"),
            stopPropagation: true,
            attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "pastTornadoes" }
          })}
        </div>
        <div>
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-muted);">History Window:</span>
            <span id="past-tornadoes-hours-badge" class="panel-badge" style="background: rgba(250, 204, 21, 0.2); color: var(--accent-yellow-light); border-color: rgba(250, 204, 21, 0.4);">${state.pastTornadoesHours} Hours</span>
          </div>
          <input type="range" id="past-tornadoes-hours-slider" aria-label="Historical tornado warnings history window" min="1" max="72" step="1" value="${state.pastTornadoesHours}" data-input-action="setPastTornadoesHours" class="mini-slider" style="width: 100%; accent-color: var(--accent-yellow-light);">
          <div style="display: flex; justify-content: space-between; font-size: var(--font-size-xs); color: var(--text-dim); margin-top: 2px;">
            <span>1 hr</span>
            <span>24 hrs</span>
            <span>48 hrs</span>
            <span>72 hrs</span>
          </div>
        </div>
        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
          <div style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-light); margin-bottom: 6px;">Detection Types:</div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="display: flex; align-items: center; gap: 8px; font-size: var(--font-size-xs); color: var(--text-slate-light); cursor: pointer;">
              <input type="checkbox" id="chk-past-tornadoes-radar" ${state.pastTornadoesShowRadar ? "checked" : ""} data-change-action="togglePastTornadoesFilter" data-action-arg="radar">
              <span style="display: inline-block; width: 10px; height: 10px; border-radius: 2px; background: var(--accent-yellow-light); border: 1px dashed var(--accent-yellow-dark);"></span>
              <span>Radar-Indicated Rotation</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: var(--font-size-xs); color: var(--text-slate-light); cursor: pointer;">
              <input type="checkbox" id="chk-past-tornadoes-verified" ${state.pastTornadoesShowVerified ? "checked" : ""} data-change-action="togglePastTornadoesFilter" data-action-arg="verified">
              <span style="display: inline-block; width: 10px; height: 10px; border-radius: 2px; background: var(--accent-orange); border: 1px dashed var(--urgency-high);"></span>
              <span>Confirmed / Verified on Ground</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  `;

    const drawerSectionsHtml = `
          <!-- 1. ASSETS & VIEWPORT OVERLAYS (TOP OPTION) -->
          <div class="dock-section">
            <div class="dock-section-title assets">${renderIcon("mapPin", { size: 13 })}<span>ASSETS &amp; VIEWPORT OVERLAYS</span></div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="facilities" aria-expanded="false" aria-controls="flyout-facilities">
                <span class="dock-layer-info">
                  ${renderIcon("mapPin", { size: 15 })}
                  <span>Registered Facilities</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-facilities",
                label: "Toggle Registered Facilities layer",
                checked: isLayerActive("facilities"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "facilities" }
              })}
            </div>
            <div class="dock-layer-row ${state.mapInstance && state.mapInstance.getZoom() < 8 ? "dock-row-disabled" : ""}" id="dock-row-viewportAlerts">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleMapLayer" data-action-arg="viewportAlerts" ${state.mapInstance && state.mapInstance.getZoom() < 8 ? "disabled" : ""}>
                <span class="dock-layer-info">
                  ${renderIcon("globe", { size: 15 })}
                  <span>All Alerts in Viewport</span>
                  <span id="viewport-alerts-zoom-hint" class="zoom-requirement-badge" style="${state.mapInstance && state.mapInstance.getZoom() >= 8 ? "display: none;" : ""}">Zoom 8+</span>
                </span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-viewportAlerts",
                label: "Toggle All Alerts in Viewport layer",
                checked: isLayerActive("viewportAlerts"),
                disabled: Boolean(state.mapInstance && state.mapInstance.getZoom() < 8),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "viewportAlerts" }
              })}
            </div>
            <button type="button" class="btn-reset dock-layer-row has-flyout dock-layer-row-btn" data-click-action="toggleDockFlyout" data-action-arg="alert-filters" aria-expanded="false" aria-controls="flyout-alert-filters">
              <span class="dock-layer-info">
                ${renderIcon("zap", { size: 15 })}
                <span>Filter Hazard Types</span>
              </span>
              <span class="dock-layer-row-end">
                <span class="panel-badge" id="map-alert-filter-count-badge" style="font-size: var(--font-size-xs); margin-right: 4px;">All Active</span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </span>
            </button>
          </div>

          <!-- 2. INLAND HAZARDS -->
          <div class="dock-section">
            <div class="dock-section-title inland">${renderIcon("mountain", { size: 13 })}<span>INLAND HAZARDS</span></div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="openAlertFiltersForProvider" data-action-arg="nws" aria-expanded="false" aria-controls="flyout-alert-filters">
                <span class="dock-layer-info">
                  ${renderIcon("tornado", { size: 15 })}
                  <span>Severe Warnings (TOR/SVR)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-severe",
                label: "Toggle Severe Warnings (TOR/SVR) layer",
                checked: isLayerActive("severe"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "severe" }
              })}
            </div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="pastTornadoes" aria-expanded="false" aria-controls="flyout-pastTornadoes">
                <span class="dock-layer-info">
                  ${renderIcon("tornado", { size: 15 })}
                  <span>Tornados (Past)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-pastTornadoes",
                label: "Toggle Tornados (Past) layer",
                checked: isLayerActive("pastTornadoes"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "pastTornadoes" }
              })}
            </div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="earthquakes" aria-expanded="false" aria-controls="flyout-earthquakes">
                <span class="dock-layer-info">
                  ${renderIcon("activity", { size: 15 })}
                  <span>Earthquakes (USGS GMPE)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-earthquakes",
                label: "Toggle Earthquakes (USGS GMPE) layer",
                checked: isLayerActive("earthquakes"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "earthquakes" }
              })}
            </div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="openAlertFiltersForProvider" data-action-arg="nifc" aria-expanded="false" aria-controls="flyout-alert-filters">
                <span class="dock-layer-info">
                  ${renderIcon("flame", { size: 15 })}
                  <span>Wildfires &amp; Red Flag (NIFC)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-wildfires",
                label: "Toggle Wildfires & Red Flag (NIFC) layer",
                checked: isLayerActive("wildfires"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "wildfires" }
              })}
            </div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="thermalHotspots" aria-expanded="false" aria-controls="flyout-thermalHotspots">
                <span class="dock-layer-info">
                  ${renderIcon("satellite", { size: 15 })}
                  <span>Thermal Hotspots (VIIRS)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-thermalHotspots",
                label: "Toggle Thermal Hotspots (VIIRS) layer",
                checked: isLayerActive("thermalHotspots"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "thermalHotspots" }
              })}
            </div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="rivers" aria-expanded="false" aria-controls="flyout-rivers">
                <span class="dock-layer-info">
                  ${renderIcon("waves", { size: 15 })}
                  <span>River Height Gauges (USGS)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-rivers",
                label: "Toggle River Height Gauges (USGS) layer",
                checked: isLayerActive("rivers"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "rivers" }
              })}
            </div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="openAlertFiltersForProvider" data-action-arg="wpc" aria-expanded="false" aria-controls="flyout-alert-filters">
                <span class="dock-layer-info">
                  ${renderIcon("cloudRain", { size: 15 })}
                  <span>Excessive Rainfall (WPC)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-wpc",
                label: "Toggle Excessive Rainfall (WPC) layer",
                checked: isLayerActive("wpc"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "wpc" }
              })}
            </div>
          </div>

          <!-- 3. AVIATION & AIRSPACE -->
          <div class="dock-section">
            <div class="dock-section-title aviation">${renderIcon("plane", { size: 13 })}<span>AVIATION &amp; AIRSPACE</span></div>
            <div class="dock-layer-row">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleMapLayer" data-action-arg="flights">
                <span class="dock-layer-info">
                  ${renderIcon("plane", { size: 15 })}
                  <span>Live Flights (ADS-B)</span>
                </span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-flights",
                label: "Toggle Live Flights (ADS-B) layer",
                checked: isLayerActive("flights"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "flights" }
              })}
            </div>
          </div>

          <!-- 4. ANIMATED DOPPLER RADAR -->
          <div class="dock-section">
            <div class="dock-section-title radar">${renderIcon("radar", { size: 13 })}<span>DOPPLER RADAR</span></div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="radar" aria-expanded="false" aria-controls="flyout-radar">
                <span class="dock-layer-info">
                  ${renderIcon("radar", { size: 15 })}
                  <span>Animated Doppler Radar</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-radar",
                label: "Toggle Animated Doppler Radar layer",
                checked: isLayerActive("radar"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "radar" }
              })}
            </div>
          </div>

          <!-- 5. MARINE & TROPICAL THREATS (LAST SECTION) -->
          <div class="dock-section">
            <div class="dock-section-title tropical">${renderIcon("waves", { size: 13 })}<span>MARINE &amp; TROPICAL THREATS</span></div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="tropical" aria-expanded="false" aria-controls="flyout-tropical">
                <span class="dock-layer-info">
                  ${renderIcon("cyclone", { size: 15 })}
                  <span>Tropical Storms &amp; Tracks (NHC)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-tropical",
                label: "Toggle Tropical Storms & Tracks (NHC) layer",
                checked: isLayerActive("tropical"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "tropical" }
              })}
            </div>
            <div class="dock-layer-row">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleMapLayer" data-action-arg="disturbances">
                <span class="dock-layer-info">
                  ${renderIcon("alertTriangle", { size: 15 })}
                  <span>7-Day Disturbances (TWO)</span>
                </span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-disturbances",
                label: "Toggle 7-Day Disturbances (TWO) layer",
                checked: isLayerActive("disturbances"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "disturbances" }
              })}
            </div>
            <div class="dock-layer-row has-flyout">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleDockFlyout" data-action-arg="tides" aria-expanded="false" aria-controls="flyout-tides">
                <span class="dock-layer-info">
                  ${renderIcon("waves", { size: 15 })}
                  <span>Coastal Tides (CO-OPS · Map Only)</span>
                </span>
                <span class="dock-layer-chevron" aria-hidden="true">›</span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-tides",
                label: "Toggle Coastal Tides (CO-OPS) layer",
                checked: isLayerActive("tides"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "tides" }
              })}
            </div>
            <div class="dock-layer-row">
              <button type="button" class="btn-reset dock-layer-trigger" data-click-action="toggleMapLayer" data-action-arg="buoys">
                <span class="dock-layer-info">
                  ${renderIcon("anchor", { size: 15 })}
                  <span>Ocean Buoys (NDBC)</span>
                </span>
              </button>
              ${renderSwitchToggle({
                id: "drawer-toggle-buoys",
                label: "Toggle Ocean Buoys (NDBC) layer",
                checked: isLayerActive("buoys"),
                attrs: { "data-change-action": "toggleMapLayerChecked", "data-action-arg": "buoys" }
              })}
            </div>
          </div>
  `;

    if (isMobile) {
      if (!state.mobileLayerSheetOpen) {
        container.innerHTML = `
        <button type="button" id="btn-mobile-layer-launcher" class="mobile-layer-sheet-launcher" data-click-action="toggleMobileLayerSheet" data-action-arg="true" data-stop-propagation="true" aria-expanded="false" aria-controls="mobile-layer-sheet">
          <span class="mobile-launcher-icon">${renderIcon("layers", { size: 15 })}</span>
          <span class="mobile-launcher-label">Map Layers</span>
          <span class="layer-dock-active-badge" id="layer-dock-badge">${activeCount} active</span>
          <span class="mobile-launcher-chevron">▲</span>
        </button>
      `;
      } else {
        container.innerHTML = `
        <div id="mobile-layer-sheet" class="mobile-layer-sheet" role="region" aria-label="Map Layers">
          <button type="button" class="btn-reset mobile-layer-sheet-handle-bar" data-click-action="toggleMobileLayerSheet" data-action-arg="false" data-stop-propagation="true" aria-label="Collapse map layers">
            <span class="mobile-layer-sheet-grabber" aria-hidden="true"></span>
          </button>
          <div class="mobile-layer-sheet-header">
            <div class="layer-dock-title">
              <span class="layer-dock-title-label">${renderIcon("layers", { size: 15 })}<span>Map Layers</span></span>
              <span class="layer-dock-active-badge" id="layer-dock-badge">${activeCount} active</span>
            </div>
            <button type="button" id="btn-mobile-layer-sheet-close" class="btn-dock-mode" data-click-action="toggleMobileLayerSheet" data-action-arg="false" data-stop-propagation="true" aria-label="Collapse map layers">✕ Close</button>
          </div>
          <div class="layer-dock-scroll">
            ${drawerSectionsHtml}
          </div>
          <div class="mobile-sheet-drilldown-host">
            ${flyoutsHtml}
          </div>
        </div>
      `;
        updateMapAlertFilterCountBadge();
        syncAllMapFilterCheckboxes();
        updateViewportAlertsZoomState(false);
      }
      return;
    }

    if (state.layerDockMode === "drawer") {
      container.innerHTML = `
      <div class="layer-dock-drawer">
        <div class="layer-dock-scroll">
          ${drawerSectionsHtml}
        </div>
      </div>
      ${flyoutsHtml}
    `;
      updateMapAlertFilterCountBadge();
      syncAllMapFilterCheckboxes();
      updateViewportAlertsZoomState(false);
      return;
    }

    // 2. COLLAPSED ICON RAIL MODE
    if (state.layerDockMode === "icon-rail") {
      const flyoutArrowIcon = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
      const filterJumpIcon = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`;
      const renderSplitFlyoutItem = (key, icon, label, toggleTitle, actionTitle) => `
      <div class="rail-split-item ${isLayerActive(key) ? "active" : ""}" id="rail-btn-${key}">
        <button type="button" class="rail-split-main" data-click-action="toggleMapLayer" data-action-arg="${key}" title="${toggleTitle}"><span class="rail-btn-icon">${icon}</span><span class="rail-btn-label">${label}</span></button>
        <button type="button" class="rail-split-action" data-click-action="toggleDockFlyout" data-action-arg="${key}" aria-expanded="false" aria-controls="flyout-${key}" title="${actionTitle}" aria-label="${actionTitle}">${flyoutArrowIcon}</button>
      </div>
    `;
      const renderSplitFilterItem = (key, provider, icon, label, toggleTitle, actionTitle) => `
      <div class="rail-split-item ${isLayerActive(key) ? "active" : ""}" id="rail-btn-${key}">
        <button type="button" class="rail-split-main" data-click-action="toggleMapLayer" data-action-arg="${key}" title="${toggleTitle}"><span class="rail-btn-icon">${icon}</span><span class="rail-btn-label">${label}</span></button>
        <button type="button" class="rail-split-action rail-split-action-filter" data-click-action="openAlertFiltersForProvider" data-action-arg="${provider}" aria-expanded="false" aria-controls="flyout-alert-filters" title="${actionTitle}" aria-label="${actionTitle}">${filterJumpIcon}</button>
      </div>
    `;

      container.innerHTML = `
      <div class="layer-dock-rail">
        ${renderSplitFlyoutItem("facilities", renderIcon("mapPin", { size: 16 }), "Sites", "Toggle Registered Facilities", "Facility Markers &amp; Spotlight Controls")}
        <button type="button" class="rail-btn ${isLayerActive("viewportAlerts") ? "active" : ""} ${state.mapInstance && state.mapInstance.getZoom() < 8 ? "disabled" : ""}" id="rail-btn-viewportAlerts" data-click-action="toggleMapLayer" data-action-arg="viewportAlerts" title="All Alerts in Viewport (Zoom 8+)"><span class="rail-btn-icon">${renderIcon("globe", { size: 16 })}</span><span class="rail-btn-label">Area</span></button>
        <button type="button" class="rail-btn has-chevron" id="rail-btn-alert-filters" data-click-action="toggleDockFlyout" data-action-arg="alert-filters" aria-expanded="false" aria-controls="flyout-alert-filters" title="Filter Alert &amp; Hazard Types ›"><span class="rail-btn-icon">${renderIcon("zap", { size: 16 })}</span><span class="rail-btn-label">Filters</span></button>
        <div class="rail-divider"></div>
        ${renderSplitFilterItem("severe", "nws", renderIcon("tornado", { size: 16 }), "Severe", "Toggle Severe Warnings", "Filter NWS Severe Alert Types")}
        ${renderSplitFlyoutItem("pastTornadoes", renderIcon("clock", { size: 16 }), "Past", "Toggle Historical Tornado Warnings", "Historical Tornado Warning Controls")}
        ${renderSplitFlyoutItem("earthquakes", renderIcon("activity", { size: 16 }), "Quakes", "Toggle Earthquakes", "USGS Seismic Controls")}
        ${renderSplitFilterItem("wildfires", "nifc", renderIcon("flame", { size: 16 }), "Fires", "Toggle Wildfires", "Filter NIFC Wildfire Alert Types")}
        ${renderSplitFlyoutItem("thermalHotspots", renderIcon("satellite", { size: 16 }), "Thermal", "Toggle Thermal Hotspots (VIIRS)", "Thermal Hotspots Controls")}
        ${renderSplitFlyoutItem("rivers", renderIcon("waves", { size: 16 }), "Rivers", "Toggle River Gauges", "USGS River Gauge Controls")}
        ${renderSplitFilterItem("wpc", "wpc", renderIcon("cloudRain", { size: 16 }), "Rain", "Toggle Excessive Rainfall", "Filter WPC Excessive Rainfall Tiers")}
        <div class="rail-divider"></div>
        <button type="button" class="rail-btn ${isLayerActive("flights") ? "active" : ""}" id="rail-btn-flights" data-click-action="toggleMapLayer" data-action-arg="flights" title="Live Flights (ADS-B)"><span class="rail-btn-icon">${renderIcon("plane", { size: 16 })}</span><span class="rail-btn-label">Flights</span></button>
        <div class="rail-divider"></div>
        ${renderSplitFlyoutItem("radar", renderIcon("radar", { size: 16 }), "Radar", "Toggle Doppler Radar", "Doppler Radar Controls")}
        <div class="rail-divider"></div>
        ${renderSplitFlyoutItem("tropical", renderIcon("cyclone", { size: 16 }), "Storms", "Toggle Tropical Threats", "Tropical Track Options")}
        <button type="button" class="rail-btn ${isLayerActive("disturbances") ? "active" : ""}" id="rail-btn-disturbances" data-click-action="toggleMapLayer" data-action-arg="disturbances" title="7-Day Disturbances"><span class="rail-btn-icon">${renderIcon("alertTriangle", { size: 16 })}</span><span class="rail-btn-label">7-Day</span></button>
        ${renderSplitFlyoutItem("tides", renderIcon("waves", { size: 16 }), "Tides", "Toggle Coastal Tides (CO-OPS · Map Only)", "Coastal Tides (CO-OPS · Map Only) Info")}
        <button type="button" class="rail-btn ${isLayerActive("buoys") ? "active" : ""}" id="rail-btn-buoys" data-click-action="toggleMapLayer" data-action-arg="buoys" title="Toggle Ocean Buoys (NDBC)"><span class="rail-btn-icon">${renderIcon("anchor", { size: 16 })}</span><span class="rail-btn-label">Buoys</span></button>
      </div>
      ${flyoutsHtml}
    `;
      updateMapAlertFilterCountBadge();
      syncAllMapFilterCheckboxes();
      updateViewportAlertsZoomState(false);
    }
  } catch (err) {
    console.error("Failed to render layer dock:", err);
  }
}

export function initLayerDock() {
  const container = document.getElementById("map-layer-dock");
  if (!container || typeof L === "undefined") return;

  L.DomEvent.disableClickPropagation(container);
  L.DomEvent.disableScrollPropagation(container);
  bindDelegatedContainer(container);

  document.addEventListener("click", (e) => {
    if (!e.target?.isConnected) return;
    if (state.activeFlyout && !e.target.closest("#map-layer-dock")) {
      hideFlyouts({ restoreFocus: false });
    }
    if (isMobileViewport() && state.mobileLayerSheetOpen && !e.target.closest("#map-layer-dock")) {
      toggleMobileLayerSheet(false);
    }
  });

  let lastIsMobile = isMobileViewport();
  window.addEventListener("resize", () => {
    const nowIsMobile = isMobileViewport();
    if (nowIsMobile !== lastIsMobile) {
      lastIsMobile = nowIsMobile;
      if (nowIsMobile) {
        state.mobileLayerSheetOpen = false;
      }
      hideFlyouts();
      renderLayerDock();
      if (state.mapInstance) {
        setTimeout(() => state.mapInstance?.invalidateSize(), 100);
      }
    }
  });

  renderLayerDock();
}

// User Geolocation
export function locateUserOnMap() {
  if (!navigator.geolocation) {
    showToast("Geolocation is not supported by your browser.", "error");
    return;
  }
  showToast("Locating your position...", "info");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      if (!state.mapInstance) return;
      state.mapInstance.flyTo([latitude, longitude], Math.max(state.mapInstance.getZoom(), 13), { duration: 1.2 });
      updateUserLocationMarker(latitude, longitude, accuracy);
      showToast(`Location found (±${Math.round(accuracy)}m)`, "success");
    },
    (err) => {
      showToast(`Unable to retrieve location: ${err.message}`, "error");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
}

export function updateUserLocationMarker(lat, lng, accuracy) {
  if (typeof L === "undefined" || !state.mapInstance) return;
  if (!state.userLocationLayerGroup) {
    state.userLocationLayerGroup = L.layerGroup().addTo(state.mapInstance);
  }
  state.userLocationLayerGroup.clearLayers();

  const userIcon = L.divIcon({
    className: "user-location-marker",
    html: `<div class="user-location-pulse"></div><div class="user-location-dot"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  });

  const marker = L.marker([lat, lng], { icon: userIcon, zIndexOffset: 2000 });
  const circle = L.circle([lat, lng], {
    radius: Math.max(accuracy || 30, 25),
    color: getCssToken("--accent-cyan"),
    weight: 1.5,
    fillColor: getCssToken("--accent-cyan"),
    fillOpacity: 0.12
  });

  marker.bindPopup(
    `
    <div style="font-family: var(--font-sans); padding: 4px 6px;">
      <strong style="color: var(--accent-cyan); font-size: 13px; display: inline-flex; align-items: center; gap: 5px;">${uiIcon("mapPin", 13)} My Location</strong>
      <div style="font-size: var(--font-size-xs); color: var(--text-muted); margin-top: 3px;">
        Lat: ${lat.toFixed(4)}, Lon: ${lng.toFixed(4)}<br>
        Accuracy: ±${Math.round(accuracy || 0)}m
      </div>
    </div>
  `,
    getMapPopupOptions({ maxWidth: 260 })
  );

  state.userLocationLayerGroup.addLayer(circle);
  state.userLocationLayerGroup.addLayer(marker);
}

// Tactical Spotlight Canvas Layer
export const SpotlightCanvasLayer =
  typeof L !== "undefined" && L.Layer
    ? L.Layer.extend({
        onAdd: function (map) {
          this._cancelScheduledRedraw();
          this._map = map;
          this._rafId = null;
          if (!this._canvas) {
            this._canvas = L.DomUtil.create("canvas", "leaflet-spotlight-layer");
            this._canvas.style.position = "absolute";
            this._canvas.style.top = "0";
            this._canvas.style.left = "0";
            this._canvas.style.pointerEvents = "none";
            this._canvas.style.zIndex = "350";
          }
          const pane = map.getPane("overlayPane");
          if (pane && !this._canvas.parentNode) {
            pane.appendChild(this._canvas);
          }
          map.on("move", this._redraw, this);
          map.on("resize", this._redraw, this);
          map.on("zoom", this._redraw, this);
          this._redraw();
        },
        onRemove: function (map) {
          this._cancelScheduledRedraw();
          if (this._canvas?.parentNode) {
            this._canvas.parentNode.removeChild(this._canvas);
          }
          map.off("move", this._redraw, this);
          map.off("resize", this._redraw, this);
          map.off("zoom", this._redraw, this);
          this._map = null;
        },
        _scheduleRedraw: function () {
          if (!this._canvas || !this._map) return;
          if (typeof requestAnimationFrame !== "function") {
            this._redraw();
            return;
          }
          if (this._rafId !== null && this._rafId !== undefined) return;
          this._rafId = requestAnimationFrame(() => {
            this._rafId = null;
            this._redraw();
          });
        },
        _cancelScheduledRedraw: function () {
          if (this._rafId !== null && this._rafId !== undefined) {
            if (typeof cancelAnimationFrame === "function") {
              cancelAnimationFrame(this._rafId);
            }
            this._rafId = null;
          }
        },
        _redraw: function () {
          this._cancelScheduledRedraw();
          if (!this._canvas || !this._map) return;
          const size = this._map.getSize();
          const topLeft = this._map.containerPointToLayerPoint([0, 0]);
          L.DomUtil.setPosition(this._canvas, topLeft);
          if (this._canvas.width !== size.x || this._canvas.height !== size.y) {
            this._canvas.width = size.x;
            this._canvas.height = size.y;
          }

          const ctx = this._canvas.getContext("2d");
          if (!ctx) return;
          ctx.clearRect(0, 0, size.x, size.y);

          if (!state.spotlightMaskEnabled || !state.currentFacilities || state.currentFacilities.length === 0) return;
          const currentZoom = this._map.getZoom ? this._map.getZoom() : 7;
          if (currentZoom < 4) return;

          const zoomScale = currentZoom <= 5 ? 0.6 : 1.0;
          const maskOpacity = Math.min(0.95, Math.max(0.05, state.spotlightOpacity * zoomScale));

          ctx.save();
          ctx.fillStyle = `rgba(5, 8, 17, ${maskOpacity})`;
          ctx.fillRect(0, 0, size.x, size.y);

          ctx.globalCompositeOperation = "destination-out";

          const radiusMiles = state.facilityRadiusMiles || 1.0;
          const radiusLatDeg = radiusMiles / 69.0;
          const bounds = typeof this._map.getBounds === "function" ? this._map.getBounds() : null;
          const south = bounds ? bounds.getSouth() : -90;
          const north = bounds ? bounds.getNorth() : 90;
          const west = bounds ? bounds.getWest() : -Infinity;
          const east = bounds ? bounds.getEast() : Infinity;
          const minLatPad = bounds ? (2 * Math.max(0, north - south)) / Math.max(1, size.y) : 0;
          const minLonPad = bounds ? (2 * Math.max(0, east - west)) / Math.max(1, size.x) : 0;
          const minLat = south - radiusLatDeg - minLatPad;
          const maxLat = north + radiusLatDeg + minLatPad;
          const lonOffsets = [0, -360, 360];

          ctx.beginPath();
          let hasCutouts = false;

          for (const f of state.currentFacilities) {
            if (f.isSilenced) continue;
            const lat = Number(f.lat ?? f.latitude);
            const lon = Number(f.lon ?? f.longitude);
            if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
            if (bounds && (lat < minLat || lat > maxLat)) continue;

            const lonPad = bounds
              ? radiusMiles / (69.0 * Math.max(0.01, Math.cos((lat * Math.PI) / 180))) + minLonPad
              : 0;
            const minLon = west - lonPad;
            const maxLon = east + lonPad;

            for (const off of lonOffsets) {
              const shiftedLon = lon + off;
              if (bounds && (shiftedLon < minLon || shiftedLon > maxLon)) continue;

              const centerPt = this._map.latLngToContainerPoint([lat, shiftedLon]);
              const northPt = this._map.latLngToContainerPoint([lat + radiusLatDeg, shiftedLon]);
              const radiusPx = Math.max(2, Math.abs(northPt.y - centerPt.y));

              ctx.moveTo(centerPt.x + radiusPx, centerPt.y);
              ctx.arc(centerPt.x, centerPt.y, radiusPx, 0, Math.PI * 2);
              hasCutouts = true;
            }
          }

          if (hasCutouts) {
            ctx.fill();
          }
          ctx.restore();
        }
      })
    : null;

function getSpotlightLayer(grp) {
  if (!grp) return null;
  if (typeof grp.getLayers === "function") {
    const existing = grp.getLayers().find((layer) => layer && typeof layer._redraw === "function");
    if (existing) return existing;
  }
  if (Array.isArray(grp._layers)) {
    const existing = grp._layers.find((layer) => layer && typeof layer._redraw === "function");
    if (existing) return existing;
  }
  return null;
}

export function renderSpotlightMask({ coalesce = false } = {}) {
  const grp = state.layerGroups.facilitySpotlight;
  if (!grp || !state.mapInstance) return;

  let canvasLayer = getSpotlightLayer(grp);

  if (!state.spotlightMaskEnabled) {
    if (canvasLayer) {
      if (typeof canvasLayer._cancelScheduledRedraw === "function") {
        canvasLayer._cancelScheduledRedraw();
      }
      canvasLayer._redraw();
    }
    return;
  }

  if (!canvasLayer) {
    if (!SpotlightCanvasLayer) return;
    canvasLayer = new SpotlightCanvasLayer();
    grp.addLayer(canvasLayer);
    return;
  }

  if (coalesce && typeof canvasLayer._scheduleRedraw === "function") {
    canvasLayer._scheduleRedraw();
  } else {
    canvasLayer._redraw();
  }
}

export function setSpotlightOpacity(val) {
  let pct = Number(val);
  if (Number.isNaN(pct)) pct = 65;
  pct = Math.max(10, Math.min(100, pct));
  state.spotlightOpacity = pct / 100;
  localStorage.setItem("spotlight_opacity", String(state.spotlightOpacity));

  const badges = document.querySelectorAll(".spotlight-opacity-badge");
  badges.forEach((b) => {
    b.textContent = `${pct}%`;
  });
  const sliders = document.querySelectorAll(".spotlight-opacity-slider");
  sliders.forEach((s) => {
    s.value = String(pct);
  });

  renderSpotlightMask({ coalesce: true });
  saveUserMapSettings();
}

let facilityRadiusRenderPending = false;
let facilityRadiusShouldSave = false;

export function setFacilityRadius(val) {
  let miles = Number(val);
  if (Number.isNaN(miles)) miles = 1.0;
  miles = Math.max(0.5, Math.min(20.0, miles));
  state.facilityRadiusMiles = miles;
  localStorage.setItem("facility_radius_miles", String(miles));

  const badge = document.getElementById("radius-val-badge");
  if (badge) badge.textContent = `${miles.toFixed(1)} mi`;
  const slider = document.getElementById("facility-radius-slider");
  if (slider) slider.value = String(miles);

  if (!isApplyingMapSettings) {
    facilityRadiusShouldSave = true;
  }

  const flushRadiusUpdate = () => {
    facilityRadiusRenderPending = false;
    const shouldSave = facilityRadiusShouldSave;
    facilityRadiusShouldSave = false;
    renderSpotlightMask();
    if (typeof window.renderHazardPolygons === "function") {
      window.renderHazardPolygons(state.currentAlerts);
    }
    if (shouldSave) {
      saveUserMapSettings();
    }
  };

  if (typeof requestAnimationFrame === "function") {
    if (!facilityRadiusRenderPending) {
      facilityRadiusRenderPending = true;
      requestAnimationFrame(flushRadiusUpdate);
    }
  } else {
    flushRadiusUpdate();
  }
}

export function toggleSpotlightMask(checked) {
  state.spotlightMaskEnabled = Boolean(checked);
  localStorage.setItem("spotlight_mask_enabled", String(state.spotlightMaskEnabled));

  const flyoutToggle = document.getElementById("flyout-toggle-spotlight");
  if (flyoutToggle) flyoutToggle.checked = state.spotlightMaskEnabled;

  const grp = state.layerGroups.facilitySpotlight;
  if (grp && state.mapInstance) {
    if (state.spotlightMaskEnabled) {
      if (!state.mapInstance.hasLayer(grp)) {
        state.mapInstance.addLayer(grp);
      }
    } else {
      if (state.mapInstance.hasLayer(grp)) {
        state.mapInstance.removeLayer(grp);
      }
    }
  }

  renderSpotlightMask();
  saveUserMapSettings();
}

export function toggleMapAlertType(provider, alertType, checked) {
  if (!state.sessionDisabledAlertTypes[provider]) {
    state.sessionDisabledAlertTypes[provider] = [];
  }
  const list = state.sessionDisabledAlertTypes[provider];
  const idx = list.findIndex((t) => t.toLowerCase() === alertType.toLowerCase());

  if (!checked) {
    if (idx === -1) list.push(alertType);
  } else {
    if (idx !== -1) list.splice(idx, 1);
  }

  document
    .querySelectorAll(`.map-alert-type-cb[data-provider="${provider}"][data-alert-type="${alertType}"]`)
    .forEach((cb) => {
      cb.checked = checked;
    });

  updateMapAlertFilterCountBadge();
  refreshMapAlertLayers();
  saveUserMapSettings();
}

export function setMapAlertThreshold(provider, val) {
  const conf = DROPDOWN_ALERT_CONFIG[provider];
  if (!conf) return;

  const disabledTypes = conf.getDisabledTypes(val);
  state.sessionDisabledAlertTypes[provider] = disabledTypes;

  document.querySelectorAll(`.map-alert-threshold-select[data-provider="${provider}"]`).forEach((sel) => {
    sel.value = String(val);
  });

  updateMapAlertFilterCountBadge();
  refreshMapAlertLayers();
  saveUserMapSettings();
}

export function resetMapAlertFiltersToSettings() {
  state.sessionDisabledAlertTypes = JSON.parse(JSON.stringify(state.systemConfig?.disabledAlertTypes || {}));

  const spcVal = state.systemConfig?.spc?.minRiskLevel !== undefined ? state.systemConfig.spc.minRiskLevel : 2;
  state.sessionDisabledAlertTypes.spc = DROPDOWN_ALERT_CONFIG.spc.getDisabledTypes(spcVal);

  const wpcVal = state.systemConfig?.wpc?.minRiskLevel !== undefined ? state.systemConfig.wpc.minRiskLevel : 2;
  state.sessionDisabledAlertTypes.wpc = DROPDOWN_ALERT_CONFIG.wpc.getDisabledTypes(wpcVal);

  syncAllMapFilterCheckboxes();
  updateMapAlertFilterCountBadge();
  refreshMapAlertLayers();
  saveUserMapSettings();
  showToast("Alert types reset to Settings page defaults", "info");
}

export function setAllMapAlertTypesForProvider(provider, enable) {
  const conf = DROPDOWN_ALERT_CONFIG[provider];
  if (conf) {
    if (enable) {
      const minVal = conf.options[0].value;
      setMapAlertThreshold(provider, minVal);
    } else {
      const def = ALERT_TYPE_DEFINITIONS.find((d) => d.provider === provider);
      const allTypes = def ? def.categories.flatMap((c) => c.types.map((t) => t.key)) : [];
      state.sessionDisabledAlertTypes[provider] = [...allTypes];
      const maxVal = conf.options[conf.options.length - 1].value;
      document.querySelectorAll(`.map-alert-threshold-select[data-provider="${provider}"]`).forEach((sel) => {
        sel.value = String(maxVal);
      });
      updateMapAlertFilterCountBadge();
      refreshMapAlertLayers();
      saveUserMapSettings();
    }
    return;
  }

  const def = ALERT_TYPE_DEFINITIONS.find((d) => d.provider === provider);
  if (!def) return;
  const allTypes = def.categories.flatMap((c) => c.types.map((t) => t.key));

  if (!state.sessionDisabledAlertTypes[provider]) {
    state.sessionDisabledAlertTypes[provider] = [];
  }

  if (enable) {
    state.sessionDisabledAlertTypes[provider] = [];
  } else {
    state.sessionDisabledAlertTypes[provider] = [...allTypes];
  }

  syncAllMapFilterCheckboxes();
  updateMapAlertFilterCountBadge();
  refreshMapAlertLayers();
  saveUserMapSettings();
}

export function filterMapAlertTypeList(query) {
  const q = (query || "").toLowerCase().trim();
  document.querySelectorAll("#flyout-alert-filters .map-filter-category-group").forEach((grp) => {
    if (grp.classList.contains("map-filter-dropdown-group")) {
      const text = grp.textContent.toLowerCase();
      grp.style.display = !q || text.includes(q) ? "" : "none";
      return;
    }
    let hasVisibleItem = false;
    grp.querySelectorAll(".alert-type-label").forEach((item) => {
      const text = item.textContent.toLowerCase();
      if (!q || text.includes(q)) {
        item.style.display = "";
        hasVisibleItem = true;
      } else {
        item.style.display = "none";
      }
    });
    grp.style.display = !q || hasVisibleItem ? "" : "none";
  });
}

export function updateMapAlertFilterCountBadge() {
  const badge = document.getElementById("map-alert-filter-count-badge");
  if (!badge) return;
  let disabledCount = 0;
  for (const arr of Object.values(state.sessionDisabledAlertTypes || {})) {
    if (Array.isArray(arr)) disabledCount += arr.length;
  }
  if (disabledCount === 0) {
    badge.textContent = "All Active";
    badge.style.background = "var(--accent-healthy-soft)";
    badge.style.color = "var(--accent-healthy-soft-fg)";
    badge.style.borderColor = "var(--tint-green-border)";
  } else {
    badge.textContent = `${disabledCount} Disabled`;
    badge.style.background = "var(--urgency-high-soft)";
    badge.style.color = "var(--urgency-high-soft-fg)";
    badge.style.borderColor = "var(--tint-orange-border)";
  }
}

export function syncAllMapFilterCheckboxes() {
  document.querySelectorAll(".map-alert-type-cb").forEach((cb) => {
    const provider = cb.dataset.provider;
    const alertType = cb.dataset.alertType;
    const disabledList = state.sessionDisabledAlertTypes[provider] || [];
    const isDisabled = disabledList.some((t) => t.toLowerCase() === alertType.toLowerCase());
    cb.checked = !isDisabled;
    cb.disabled = false;
    const label = cb.closest(".alert-type-label");
    if (label) {
      label.style.opacity = "1";
      label.style.cursor = "pointer";
      label.style.pointerEvents = "auto";
    }
  });

  Object.keys(DROPDOWN_ALERT_CONFIG).forEach((prov) => {
    const conf = DROPDOWN_ALERT_CONFIG[prov];
    const currentVal = conf.getCurrentValue();
    document.querySelectorAll(`.map-alert-threshold-select[data-provider="${prov}"]`).forEach((sel) => {
      sel.value = String(currentVal);
      sel.disabled = false;
      sel.style.opacity = "1";
      sel.style.cursor = "pointer";
      sel.style.pointerEvents = "auto";
    });

    document.querySelectorAll(`.map-filter-dropdown-group[data-provider="${prov}"]`).forEach((grp) => {
      grp.style.opacity = "1";
    });
  });

  document.querySelectorAll(".map-filter-provider-block").forEach((block) => {
    const allBtn = block.querySelector('button[data-click-action="setAllMapAlertTypesForProvider"]');
    if (allBtn) {
      const prov = allBtn.dataset?.actionArg || allBtn.getAttribute("data-action-arg");
      if (prov) {
        const isMasterDisabled = isFeedMasterDisabled(prov);
        block.querySelectorAll("button").forEach((b) => {
          b.disabled = false;
          b.style.opacity = "1";
          b.style.pointerEvents = "auto";
        });
        const headerTitleSpan = block.querySelector("span");
        if (headerTitleSpan) {
          let headerBadge = headerTitleSpan.querySelector(".endpoint-muted-badge");
          if (isMasterDisabled) {
            if (!headerBadge) {
              headerBadge = document.createElement("span");
              headerBadge.className = "endpoint-muted-badge";
              headerBadge.style.cssText =
                "font-size: var(--font-size-xs); color: var(--accent-cyan); font-weight: 600; margin-left: 6px; cursor: help; background: rgba(56, 189, 248, 0.12); padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(56, 189, 248, 0.25);";
              headerBadge.title =
                "Notifications are disabled in Settings. Toggling this displays active hazards on the map only.";
              headerBadge.textContent = "(Map Only • Alerts Muted)";
              headerTitleSpan.appendChild(headerBadge);
            }
          } else if (headerBadge) {
            headerBadge.remove();
          }
        }
      }
    }
  });
}

export function refreshMapAlertLayers() {
  if (typeof window.renderHazardPolygons === "function") {
    window.renderHazardPolygons(state.currentAlerts);
  }
  if (typeof window.renderTropicalOnMap === "function") {
    window.renderTropicalOnMap(state.currentTropicalStorms);
  }
  if (typeof window.renderAlertSidebar === "function") {
    window.renderAlertSidebar(state.currentAlerts);
  }
  if (
    state.currentFacilities &&
    state.currentFacilities.length > 0 &&
    typeof window.renderFacilityMarkers === "function"
  ) {
    window.renderFacilityMarkers();
  }
}

export function initMap() {
  if (state.mapInstance) return;
  if (typeof L === "undefined") {
    renderMapEngineUnavailableBanner();
    return;
  }
  clearMapEngineUnavailableBanner();

  const map = L.map("map-container", {
    center: DEFAULT_US_VIEW.center,
    zoom: DEFAULT_US_VIEW.zoom,
    minZoom: 2,
    maxZoom: 19,
    maxBounds: [
      [-85, -Infinity],
      [85, Infinity]
    ],
    maxBoundsViscosity: 0.9,
    worldCopyJump: false,
    zoomControl: false
  });
  state.mapInstance = map;

  L.control.zoom({ position: "topright" }).addTo(map);

  const LocateControl = L.Control.extend({
    options: { position: "topright" },
    onAdd: () => {
      const container = L.DomUtil.create("div", "leaflet-bar leaflet-control leaflet-control-locate");
      const btn = L.DomUtil.create("a", "leaflet-control-locate-btn", container);
      btn.href = "#";
      btn.title = "My Location";
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="8" stroke-opacity="0.45"/></svg>`;
      btn.setAttribute("role", "button");
      btn.setAttribute("aria-label", "My Location");
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, "click", (e) => {
        L.DomEvent.preventDefault(e);
        locateUserOnMap();
      });
      return container;
    }
  });
  new LocateControl().addTo(map);

  const RegionFrameControl = L.Control.extend({
    options: { position: "topright" },
    onAdd: () => {
      const container = L.DomUtil.create("div", "leaflet-bar leaflet-control leaflet-control-region-frame");
      const btn = L.DomUtil.create("a", "leaflet-control-region-frame-btn", container);
      btn.href = "#";
      btn.title = "Frame US Region";
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/><circle cx="12" cy="12" r="3"/></svg>`;
      btn.setAttribute("role", "button");
      btn.setAttribute("aria-label", "Frame US Region");
      btn.setAttribute("aria-haspopup", "menu");
      btn.setAttribute("aria-expanded", "false");

      const pop = L.DomUtil.create("div", "region-frame-control-popover", container);
      pop.id = "region-frame-control-popover";
      pop.setAttribute("role", "menu");
      pop.setAttribute("aria-label", "US Region Framing Presets");
      pop.innerHTML = `
        <div class="region-frame-popover-header">US Region Framing</div>
        <div class="region-frame-options-list">
          ${Object.values(US_REGION_PRESETS)
            .map(
              (preset) => `
            <button type="button" class="region-frame-option" role="menuitem" data-region="${escapeHtml(preset.id)}" data-click-action="frameMapRegion" data-action-arg="${escapeHtml(preset.id)}">
              <span class="region-frame-option-label">${escapeHtml(preset.label)}</span>
              <span class="region-frame-option-desc">${escapeHtml(preset.description)}</span>
            </button>
          `
            )
            .join("")}
        </div>
      `;

      L.DomEvent.disableClickPropagation(container);
      bindDelegatedContainer(pop);
      L.DomEvent.on(btn, "click", (e) => {
        L.DomEvent.preventDefault(e);
        toggleRegionFrameControlMenu(e);
      });
      return container;
    }
  });
  new RegionFrameControl().addTo(map);

  const BasemapControl = L.Control.extend({
    options: { position: "topright" },
    onAdd: () => {
      const container = L.DomUtil.create("div", "leaflet-bar leaflet-control leaflet-control-basemap");
      const btn = L.DomUtil.create("a", "leaflet-control-basemap-btn", container);
      btn.href = "#";
      btn.title = "Switch Basemap";
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`;
      btn.setAttribute("role", "button");
      btn.setAttribute("aria-label", "Switch Basemap");

      const pop = L.DomUtil.create("div", "basemap-control-popover", container);
      pop.id = "basemap-control-popover";
      const preferredBasemap = getResolvedBasemapName();
      pop.innerHTML = `
        <div style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.08); display: flex; align-items: center; gap: 5px;">${uiIcon("map", 13)}<span>Basemap</span></div>
        <div role="radiogroup" aria-label="Basemap style" style="display: flex; flex-direction: column; gap: 4px;">
          ${Object.keys(state.baseMaps || {})
            .map(
              (bName) => `
            <button type="button" class="btn-reset basemap-radio-option ${bName === preferredBasemap ? "selected" : ""}" role="radio" aria-checked="${bName === preferredBasemap ? "true" : "false"}" data-basemap="${escapeHtml(bName)}" data-click-action="selectBasemap" data-action-arg="${escapeHtml(bName)}">
              <span class="basemap-radio-circle" aria-hidden="true"></span>
              ${uiIcon(BASEMAP_ICON_NAMES[bName] || "map", 13)}
              <span>${escapeHtml(bName)}</span>
            </button>
          `
            )
            .join("")}
        </div>
      `;

      L.DomEvent.disableClickPropagation(container);
      bindDelegatedContainer(pop);
      L.DomEvent.on(btn, "click", (e) => {
        L.DomEvent.preventDefault(e);
        toggleBasemapControlMenu(e);
      });
      return container;
    }
  });
  // BasemapControl added right after state.baseMaps is populated below

  const osmStandard = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19
  });

  const osmDark = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    className: "leaflet-osm-dark"
  });

  const usgsTopo = L.tileLayer(
    "https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}",
    {
      attribution: '&copy; <a href="https://www.usgs.gov/">USGS</a> The National Map',
      maxNativeZoom: 16,
      maxZoom: 19
    }
  );

  const esriImagery = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      attribution:
        "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community",
      maxZoom: 19
    }
  );

  const esriTopo = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    {
      attribution:
        "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), and the GIS User Community",
      maxZoom: 19
    }
  );

  state.baseMaps = {
    "Street Map (OpenStreetMap)": osmStandard,
    "Dark Mode (OpenStreetMap)": osmDark,
    "Satellite Imagery (ESRI)": esriImagery,
    "Topographic Relief (USGS)": usgsTopo,
    "World Topographic (ESRI)": esriTopo
  };

  for (const [prevLayer, prevTracker] of basemapTileTrackers.entries()) {
    prevTracker.detach(prevLayer);
  }
  basemapTileTrackers.clear();
  for (const tileLayer of Object.values(state.baseMaps)) {
    const tracker = createTileErrorTracker({
      threshold: 3,
      windowMs: 4000,
      isActive: () => state.activeBaseMapLayer === tileLayer,
      onDegraded: (failedCount) => {
        reportMapLayerError("basemap", {
          label: "Basemap Tiles",
          statusText: `${failedCount} failed`,
          severity: "warning",
          onRetry: () => {
            tracker.reset();
            if (typeof tileLayer.redraw === "function") {
              tileLayer.redraw();
            }
          },
          secondaryAction: {
            label: "Switch Basemap",
            onClick: () => {
              toggleBasemapControlMenu();
            }
          }
        });
      },
      onRecovered: () => {
        clearMapLayerError("basemap");
      }
    });
    tracker.attach(tileLayer);
    basemapTileTrackers.set(tileLayer, tracker);
  }

  new BasemapControl().addTo(map);

  const savedBasemapName = getResolvedBasemapName();
  state.activeBaseMapLayer = state.baseMaps[savedBasemapName] || state.baseMaps[getDefaultBasemapForTheme()] || osmDark;
  state.activeBaseMapLayer.addTo(map);

  if (themeBasemapUnsubscribe) {
    themeBasemapUnsubscribe();
  }
  themeBasemapUnsubscribe = onThemeChange((effectiveTheme) => {
    syncBasemapWithTheme(effectiveTheme);
  });

  // SVG hatch patterns for NOAA NHC Genesis polygons
  if (!document.getElementById("noaa-map-patterns")) {
    const svgDefs = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svgDefs.id = "noaa-map-patterns";
    svgDefs.setAttribute("style", "position: absolute; width: 0; height: 0; pointer-events: none; overflow: hidden;");
    svgDefs.setAttribute("aria-hidden", "true");
    svgDefs.innerHTML = `
      <defs>
        <pattern id="noaa-hatch-yellow" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="var(--accent-yellow)" stroke-width="1.8" />
        </pattern>
        <pattern id="noaa-hatch-orange" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="var(--accent-orange)" stroke-width="1.8" />
        </pattern>
        <pattern id="noaa-hatch-red" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="var(--accent-red)" stroke-width="1.8" />
        </pattern>
      </defs>
    `;
    document.body.appendChild(svgDefs);
  }

  // Dedicated panes for past tornadoes to control z-axis layering:
  // Both panes sit above standard overlayPane (400), with Verified (460) layered above Radar (450)
  if (!map.getPane("pastTornadoesRadarPane")) {
    const radarPane = map.createPane("pastTornadoesRadarPane");
    radarPane.style.zIndex = "450";
  }
  if (!map.getPane("pastTornadoesVerifiedPane")) {
    const verifiedPane = map.createPane("pastTornadoesVerifiedPane");
    verifiedPane.style.zIndex = "460";
  }

  // Dedicated pane for Live Flights canvas so aircraft render above tornado overlays (450/460)
  // while remaining below facility markers (650) and passing pointer events through
  if (!map.getPane("flightsPane")) {
    const flightsPane = map.createPane("flightsPane");
    flightsPane.style.zIndex = "470";
    flightsPane.style.pointerEvents = "none";
  }

  // Dedicated pane for on-demand telemetry markers (buoys, rivers, tides, thermal hotspots)
  // Positioned above hazard polygons (400), tornado panes (450/460), and flights (470),
  // and below default markerPane (600) and facilityPane (650).
  if (!map.getPane("telemetryMarkerPane")) {
    const telemetryPane = map.createPane("telemetryMarkerPane");
    telemetryPane.style.zIndex = "580";
  }

  // Dedicated top-level pane for Facility location dots so they remain strictly ABOVE all other dot/polygon layers
  if (!map.getPane("facilityPane")) {
    const facPane = map.createPane("facilityPane");
    facPane.style.zIndex = "650";
  }

  // Create layer groups (initial layer activation is controlled dynamically by loadAndApplyMapSettings)
  state.layerGroups.facilitySpotlight = L.layerGroup();
  state.layerGroups.facility = L.layerGroup().addTo(map);
  state.layerGroups.viewportAlerts = L.layerGroup();
  state.layerGroups.radar = L.layerGroup().addTo(map);
  state.layerGroups.severe = L.layerGroup().addTo(map);
  state.layerGroups.earthquake = L.layerGroup().addTo(map);
  state.layerGroups.wildfire = L.layerGroup().addTo(map);
  state.layerGroups.thermalHotspots = L.layerGroup();
  state.layerGroups.river = L.layerGroup();
  state.layerGroups.buoy = L.layerGroup();
  state.layerGroups.tides = L.layerGroup();
  state.layerGroups.wpc = L.layerGroup().addTo(map);
  state.layerGroups.tropicalStorms = L.layerGroup().addTo(map);
  state.layerGroups.tropicalDisturbances = L.layerGroup().addTo(map);
  state.layerGroups.spaghetti = L.layerGroup().addTo(map);
  state.layerGroups.flights = L.layerGroup();
  state.layerGroups.pastTornadoes = L.layerGroup();

  loadAndApplyMapSettings();

  initLayerDock();

  const mapContainer = typeof map.getContainer === "function" ? map.getContainer() : null;
  const mapPane = typeof map.getPane === "function" ? map.getPane("mapPane") : null;
  const popupPane = typeof map.getPane === "function" ? map.getPane("popupPane") : null;
  if (
    mapContainer &&
    mapPane &&
    popupPane &&
    popupPane.parentNode === mapPane &&
    typeof mapContainer.appendChild === "function"
  ) {
    // Lift popupPane above .leaflet-map-pane's transform stacking context so
    // .leaflet-popup-pane (z-index: 900) paints above static .leaflet-control
    // buttons (800) while tiles/markers (400) remain underneath controls.
    mapContainer.appendChild(popupPane);
    const syncPopupPaneTransform = () => {
      popupPane.style.transform = mapPane.style.transform || "";
    };
    const showPopupPane = () => {
      popupPane.style.visibility = "";
      syncPopupPaneTransform();
    };
    syncPopupPaneTransform();
    map.on("move", syncPopupPaneTransform);
    map.on("moveend", syncPopupPaneTransform);
    map.on("popupopen", syncPopupPaneTransform);
    map.on("zoomanim", () => {
      popupPane.style.visibility = "hidden";
    });
    map.on("zoomend", showPopupPane);
    map.on("viewreset", showPopupPane);
  }
  if (popupPane) {
    bindDelegatedContainer(popupPane);
  }

  map.on("popupopen", (e) => {
    dismissMapOverlays({ keepPopup: true });
    const popup = e?.popup;
    if (popup?.options && popup.options.autoPan !== false) {
      const liveOpts = getMapPopupOptions({ maxWidth: popup.options.maxWidth });
      popup.options.autoPanPaddingTopLeft = liveOpts.autoPanPaddingTopLeft;
      popup.options.autoPanPaddingBottomRight = liveOpts.autoPanPaddingBottomRight;
      if (typeof popup._adjustPan === "function") {
        popup._autopanning = false;
        popup._adjustPan();
      }
    }
    const popupEl = popup?.getElement?.();
    if (!popupEl) return;
    const wrapper = popupEl.querySelector?.(".leaflet-popup-content-wrapper");
    if (wrapper) bindDelegatedContainer(wrapper);
    bindDelegatedContainer(popupEl);
  });

  map.on("click", (e) => {
    dismissMapOverlays({ keepPopup: true, keepMobileSheet: true });
    if (isMobileViewport() && state.mobileLayerSheetOpen) {
      toggleMobileLayerSheet(false);
    }
    if (typeof window.handleMapPointClick === "function") {
      window.handleMapPointClick(e.latlng, null, e);
    }
  });

  map.on("popupopen", (ev) => {
    const popupEl = ev?.popup?.getElement?.();
    if (popupEl) {
      bindPopupDelegation(popupEl);
    }
  });

  map.on("contextmenu", (e) => {
    if (e.originalEvent && typeof e.originalEvent.preventDefault === "function") {
      e.originalEvent.preventDefault();
    }
    dismissMapOverlays({ keepPopup: true });
    if (typeof window.placeContextMenuPin === "function" && e.latlng) {
      window.placeContextMenuPin(e.latlng);
    }
  });

  map.on("popupclose", () => {
    if (typeof window.unhighlightHazardGeometry === "function") {
      window.unhighlightHazardGeometry();
    }
  });

  map.on("zoomend", () => {
    if (typeof window.renderFacilityMarkers === "function") {
      window.renderFacilityMarkers();
    }
    updateViewportAlertsZoomState();
  });

  map.on("moveend", () => {
    if (state.viewportAlertsUserEnabled && map.getZoom() >= 8) {
      if (typeof window.scheduleViewportAlertsRender === "function") {
        window.scheduleViewportAlertsRender();
      } else if (typeof window.renderViewportAlerts === "function") {
        window.renderViewportAlerts();
      }
    }
    if (typeof window.scheduleOnDemandMapLayersRefresh === "function") {
      window.scheduleOnDemandMapLayersRefresh();
    }
  });
}

const boundMapContainers = new WeakSet();

export function bindPopupDelegation(popupEl) {
  if (!popupEl || boundMapContainers.has(popupEl) || typeof popupEl.addEventListener !== "function") return;
  boundMapContainers.add(popupEl);

  popupEl.addEventListener("click", (e) => {
    const el = e.target?.closest?.("[data-action]");
    if (!el || !popupEl.contains(el)) return;
    const action = el.dataset.action;
    if (action === "show-alert-detail") {
      if (typeof window.showAlertDetailModal === "function") {
        window.showAlertDetailModal(el.dataset.alertId);
      }
    } else if (action === "toggle-facility-drawer") {
      if (typeof window.toggleFacilityDrawer === "function") {
        window.toggleFacilityDrawer(el.dataset.facilityId);
      }
    } else if (action === "toggle-tropical-desc") {
      e.stopPropagation();
      if (typeof window.toggleTropicalDesc === "function") {
        window.toggleTropicalDesc(el.dataset.domKey);
      }
    } else if (action === "add-flight-filter-chip") {
      if (typeof window.addFlightFilterChip === "function") {
        window.addFlightFilterChip(el.dataset.filterField, el.dataset.filterValue);
      }
    } else if (action === "follow-flight") {
      e.stopPropagation();
      if (typeof window.startFollowingFlightByHex === "function") {
        window.startFollowingFlightByHex(el.dataset.flightHex);
      }
    } else if (action === "switch-popup-tab") {
      e.stopPropagation();
      const targetTab = el.dataset.popupTab;
      const root = el.closest?.(".unified-intersection-popup") || popupEl;
      if (!targetTab || !root || typeof root.querySelectorAll !== "function") return;
      root.dataset.activeTab = targetTab;
      for (const tabBtn of root.querySelectorAll("[data-popup-tab]")) {
        const isSelected = tabBtn.dataset.popupTab === targetTab;
        tabBtn.classList.toggle("active", isSelected);
        tabBtn.setAttribute("aria-selected", isSelected ? "true" : "false");
      }
      for (const panel of root.querySelectorAll("[data-popup-panel]")) {
        const isSelected = panel.dataset.popupPanel === targetTab;
        panel.classList.toggle("active", isSelected);
        panel.style.display = isSelected ? "" : "none";
      }
    }
  });

  popupEl.addEventListener("mouseover", (e) => {
    const card = e.target?.closest?.("[data-highlight-hazard-id]");
    if (!card || !popupEl.contains(card) || card.contains(e.relatedTarget)) return;
    if (typeof window.highlightHazardGeometry === "function") {
      window.highlightHazardGeometry(card.dataset.highlightHazardId);
    }
  });

  popupEl.addEventListener("mouseout", (e) => {
    const card = e.target?.closest?.("[data-highlight-hazard-id]");
    if (!card || !popupEl.contains(card) || card.contains(e.relatedTarget)) return;
    if (typeof window.unhighlightHazardGeometry === "function") {
      window.unhighlightHazardGeometry();
    }
  });

  popupEl.addEventListener(
    "touchstart",
    (e) => {
      const card = e.target?.closest?.("[data-highlight-hazard-id]");
      if (!card || !popupEl.contains(card)) return;
      if (typeof window.highlightHazardGeometry === "function") {
        window.highlightHazardGeometry(card.dataset.highlightHazardId);
      }
    },
    { passive: true }
  );
}
