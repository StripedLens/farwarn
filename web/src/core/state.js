// web/src/core/state.js
// Central reactive in-memory state store for Mission Control.
// Ponytail: Plain JS object, zero external state library overhead.

export function getDefaultLayerDockMode() {
  return typeof window !== "undefined" && window.innerWidth <= 1024 ? "icon-rail" : "drawer";
}

export const state = {
  // Authentication & session
  authToken:
    typeof localStorage !== "undefined" &&
    localStorage.getItem("auth_token") &&
    localStorage.getItem("auth_token") !== "undefined" &&
    localStorage.getItem("auth_token") !== "null"
      ? localStorage.getItem("auth_token").trim()
      : "",
  currentUser: null,

  // Configuration
  systemConfig: null,
  sessionDisabledAlertTypes: {},
  userToggleMemory: {},

  // Operational telemetry and data caches
  currentAlerts: [],
  currentFacilities: [],
  currentGroups: [],
  facilitiesLoaded: false,
  groupsLoaded: false,
  isGroupEditMode: false,
  isFacilityGridEditMode: false,
  currentTropicalStorms: [],
  currentRecentResolutions: [],
  recentResolutionsExpanded: true,
  currentFeedStatus: null,
  // Tornado layers and the map's History, which always starts off
  tornado: {
    status: {},
    outlookDay: 1,
    floodOpacity: 0.6,
    history: {
      on: false,
      range: null, // hours, or "custom" with from and to
      from: "",
      to: "",
      error: "",
      loadedAt: 0,
      show: { warnings: true, watches: true, paths: true, damage: false, rotation: false }
    }
  },
  thermalHotspotsHours: 24,
  activeAlertScope: "all", // "all" | "inland" | "marine"
  alertSearchQuery: "",
  alertSeverityFilter: "all", // "all" | "extreme" | "severe" | "moderate" | "minor"
  alertFacilityFilter: "all", // "all" | facility id

  // Facility map styling & spotlight
  facilityRadiusMiles: 1.0,
  facilityDotRadius: 7,
  spotlightMaskEnabled: false,
  spotlightOpacity: 0.65,

  // Tropical radar history
  tropicalPastEnabled: true,
  tropicalPastDays: 10,

  // Seismic filter
  mapEarthquakeMinMag: 2.5,

  // Layer Dock & Basemap
  layerDockMode:
    typeof localStorage !== "undefined" && localStorage.getItem("layer_dock_mode")
      ? localStorage.getItem("layer_dock_mode") === "icon-rail"
        ? "icon-rail"
        : "drawer"
      : getDefaultLayerDockMode(),
  mobileLayerSheetOpen: false,
  activeFlyout: null,
  baseMaps: {},
  activeBaseMapLayer: null,

  // Doppler Radar state
  radarEnabled: true,
  radarOpacity: 0.55,
  radarFrames: [],
  radarFrameIndex: 0,
  radarAnimationTimer: null,
  radarIsPlaying: false,
  radarRefreshInterval: null,
  radarLayer: null,
  radarMode: "animated", // "animated" | "unavailable" | "outside" (no US radar here)

  // Leaflet map instance and layer groups
  mapInstance: null,
  facilityMarkers: [],
  userLocationLayerGroup: null,

  layerGroups: {
    facility: null,
    facilitySpotlight: null,
    viewportAlerts: null,
    severe: null,
    earthquake: null,
    wildfire: null,
    thermalHotspots: null,
    river: null,
    buoy: null,
    tides: null,
    wpc: null,
    radar: null,
    tropicalStorms: null,
    tropicalDisturbances: null,
    spaghetti: null,
    flights: null
  },

  // Viewport-wide alerts toggle (client-side zero-cost)
  showViewportAllAlerts: false,
  viewportAlertsUserEnabled: false,
  viewportAlertsCache: {
    timestamp: 0,
    features: [],
    inFlight: null
  },

  // On-demand browsable map layer state (never polled by cron or alerted)
  mapBuoysState: { loading: false, count: 0, lastFetched: 0, requestSeq: 0 },
  mapRiversState: { loading: false, count: 0, zoomRequired: false, lastFetched: 0, requestSeq: 0 },
  mapTidesState: { loading: false, count: 0, lastFetched: 0, requestSeq: 0 },
  mapThermalState: { loading: false, count: 0, hours: 24, lastFetched: 0, timer: null, requestSeq: 0 },

  // Live ADS-B Flight Tracking State
  flights: {
    data: [],
    rawCount: 0,
    loading: false,
    error: null,
    lastFetched: null,
    timer: null,
    autoRefresh: true,
    source: "adsblol",
    refreshSeconds: 30,
    usage: null,
    radiusNm: 150,
    searchChips: [],
    matchMode: "or",
    textFilter: "",
    emergencyOnly: false,
    militaryOnly: false,
    airborneOnly: false,
    groundOnly: false,
    sortBy: "callsign",
    boxCollapsed: false,
    showAll: false,
    showAllPausedByZoom: false,
    zoomListenerAttached: false,
    markersMap: new Map(),
    selectedHex: null,
    moveDebounceTimer: null,
    settingsOpen: false
  }
};

// Initialize persistent user preferences from localStorage
if (typeof localStorage !== "undefined") {
  const rad = Number(localStorage.getItem("facility_radius_miles") || 1.0);
  if (!Number.isNaN(rad) && rad >= 0.5 && rad <= 20.0) {
    state.facilityRadiusMiles = rad;
  }

  const dot = Number(localStorage.getItem("facility_dot_radius") || 7);
  if (!Number.isNaN(dot) && dot >= 3 && dot <= 24) {
    state.facilityDotRadius = dot;
  }

  state.spotlightMaskEnabled = localStorage.getItem("spotlight_mask_enabled") === "true";

  const spotOp = Number(localStorage.getItem("spotlight_opacity"));
  if (!Number.isNaN(spotOp) && spotOp >= 0.1 && spotOp <= 1.0) {
    state.spotlightOpacity = spotOp;
  }

  const eqMag = Number(localStorage.getItem("map_eq_min_mag"));
  if (!Number.isNaN(eqMag) && eqMag >= 2.0 && eqMag <= 7.0) {
    state.mapEarthquakeMinMag = eqMag;
  }

  const savedDockMode = localStorage.getItem("layer_dock_mode");
  let dockMode = savedDockMode || getDefaultLayerDockMode();
  if (dockMode !== "drawer" && dockMode !== "icon-rail") dockMode = getDefaultLayerDockMode();
  state.layerDockMode = dockMode;

  const flRadius = Number(localStorage.getItem("flight_radius_nm"));
  if (!Number.isNaN(flRadius) && flRadius >= 25 && flRadius <= 250) {
    state.flights.radiusNm = flRadius;
  }
  state.flights.autoRefresh = localStorage.getItem("flight_auto_refresh") !== "false";
}
