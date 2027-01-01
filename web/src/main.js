// web/src/main.js
// FarWarn Mission Control — Application Entry Point
// Version 2.0 (Modular Architecture)

import {
  filterDiagLogs,
  copyDiagnosticsLogs,
  clearDiagnosticsLogs,
  openDiagnosticsModal,
  closeDiagnosticsModal,
  initDiagnostics
} from "./core/diagnostics.js";
import { populateGroupSelect } from "./core/utils.js";

import { loadTornadoModule } from "./core/lazy.js";
import { state } from "./core/state.js";
import { setMapPreference } from "./tornado/preferences.js";
// Auth
import {
  switchLoginTab,
  showLoginModal,
  handleOAuthSignIn,
  submitAdminKey,
  submitAuthToken,
  retryAuthConnection,
  signOut,
  checkAuthAndLoad
} from "./auth/auth.js";

// Admin (settings.js remains statically imported; secondary tabs load lazily via core/lazy.js)
import {
  saveAuthPolicyFromDirectory,
  toggleDomainFieldVisibility,
  openExportSettingsModal,
  closeExportSettingsModal,
  exportAllSystemData,
  triggerEmergencyDrill
} from "./admin/settings.js";

// Map
import {
  initMap,
  isLayerActive,
  toggleMapLayer,
  setLayerDockMode,
  toggleLayerDockMode,
  toggleMobileLayerSheet,
  toggleDockFlyout,
  hideFlyouts,
  closeDockFlyout,
  openAlertFiltersForProvider,
  selectBasemap,
  frameMapRegion,
  setTropicalPastDays,
  toggleTropicalPast,
  setMapEarthquakeMinMag,
  setSpotlightOpacity,
  setFacilityRadius,
  toggleSpotlightMask,
  setMapAlertThreshold,
  toggleMapAlertType,
  resetMapAlertFiltersToSettings,
  setAllMapAlertTypesForProvider,
  filterMapAlertTypeList,
  updateMapAlertFilterCountBadge,
  syncAllMapFilterCheckboxes,
  hasUserStoredMapSettings,
  saveUserMapSettings,
  loadAndApplyMapSettings,
  updateViewportAlertsZoomState
} from "./map/map.js";

import {
  toggleFacilityDrawer,
  handleMapPointClick,
  renderHazardPolygons,
  focusAlert,
  highlightHazardGeometry,
  unhighlightHazardGeometry,
  registerHazardLayer,
  renderViewportAlerts,
  scheduleViewportAlertsRender,
  clearViewportAlerts,
  toggleTropicalDesc
} from "./map/polygons.js";

import {
  loadFacilitiesOnMap,
  renderFacilityMarkers,
  setFacilityDotRadius,
  expandMapTopSearch,
  handleMapTopSearchInput,
  handleMapTopSearchFocus,
  handleMapTopSearchKeydown,
  selectMapTopSearchResult,
  clearMapTopSearch,
  removeSearchedAddressPin,
  placeContextMenuPin,
  openFacilityModalFromMapPin
} from "./map/facilities.js";

import { reloadLeafletMapEngine } from "./map/resilience.js";
import {
  loadAndRenderMapBuoys,
  loadAndRenderMapRivers,
  loadAndRenderMapTides,
  loadAndRenderMapThermalHotspots,
  setThermalHotspotsHours,
  scheduleOnDemandMapLayersRefresh
} from "./map/on-demand-layers.js";

// Radar
import {
  initAnimatedRadar,
  retryAnimatedRadar,
  toggleRadarAnimation,
  onRadarTimeSlider,
  setRadarOpacity
} from "./radar/radar.js";

// Alerts
import {
  loadActiveAlerts,
  renderFeedStatusBar,
  showFeedDiagnosticsModal,
  closeFeedDiagnosticsModal,
  forcePollFeedsFromDiagnostics,
  openFeedSettingsFromDiagnostics,
  filterAlertScope,
  setAlertSearchQuery,
  clearAlertSearch,
  setAlertSeverityFilter,
  setAlertFacilityFilter,
  resetAlertFilters,
  renderAlertSidebar,
  showAlertDetailModal,
  focusAlertFromDetailModal,
  focusFacilityFromDetailModal,
  closeAlertDetailModal,
  copyAlertSitRep,
  toggleRecentResolutions,
  copySitRep,
  toggleSitRepMenu,
  emailSitRep,
  closeSitRepModal,
  submitSitRepEmail
} from "./alerts/alerts.js";

// Nav & Core
import { initDomEventDelegation } from "./core/delegation.js";
import { createManagedInterval } from "./core/polling.js";
import { initTheme, setThemeMode, toggleThemeMenu } from "./core/theme.js";
import {
  initNav,
  restoreUrlTab,
  updateFooterClock,
  updateFooterTelemetry,
  renderDiagnosticsTelemetry,
  fetchTelemetryStats,
  toggleHeaderMenu,
  closeMobileNavDrawer
} from "./core/nav.js";

// ==========================================================================
// WINDOW BRIDGES FOR INLINE HTML ATTRIBUTES & EXPLICIT GLOBAL LOOKUPS
// ==========================================================================

// Utilities
window.populateGroupSelect = populateGroupSelect;

// Diagnostics
window.filterDiagLogs = filterDiagLogs;
window.copyDiagnosticsLogs = copyDiagnosticsLogs;
window.clearDiagnosticsLogs = clearDiagnosticsLogs;
window.openDiagnosticsModal = openDiagnosticsModal;
window.closeDiagnosticsModal = closeDiagnosticsModal;

// Auth
window.switchLoginTab = switchLoginTab;
window.showLoginModal = showLoginModal;
window.handleOAuthSignIn = handleOAuthSignIn;
window.submitAdminKey = submitAdminKey;
window.submitAuthToken = submitAuthToken;
window.retryAuthConnection = retryAuthConnection;
window.signOut = signOut;
window.saveAuthPolicyFromDirectory = saveAuthPolicyFromDirectory;
window.toggleDomainFieldVisibility = toggleDomainFieldVisibility;
// Settings
window.openExportSettingsModal = openExportSettingsModal;
window.closeExportSettingsModal = closeExportSettingsModal;
window.exportAllSystemData = exportAllSystemData;
window.triggerEmergencyDrill = triggerEmergencyDrill;

// Map & Layer Dock
window.initMap = initMap;
window.isLayerActive = isLayerActive;
window.toggleMapLayer = toggleMapLayer;
window.setLayerDockMode = setLayerDockMode;
window.toggleLayerDockMode = toggleLayerDockMode;
window.toggleMobileLayerSheet = toggleMobileLayerSheet;
window.toggleDockFlyout = toggleDockFlyout;
window.hideFlyouts = hideFlyouts;
window.closeDockFlyout = closeDockFlyout;
window.openAlertFiltersForProvider = openAlertFiltersForProvider;
window.selectBasemap = selectBasemap;
window.frameMapRegion = frameMapRegion;
window.setTropicalPastDays = setTropicalPastDays;
window.toggleTropicalPast = toggleTropicalPast;
window.setMapEarthquakeMinMag = setMapEarthquakeMinMag;
window.setSpotlightOpacity = setSpotlightOpacity;
window.setFacilityRadius = setFacilityRadius;
window.toggleSpotlightMask = toggleSpotlightMask;
window.setMapAlertThreshold = setMapAlertThreshold;
window.toggleMapAlertType = toggleMapAlertType;
window.resetMapAlertFiltersToSettings = resetMapAlertFiltersToSettings;
window.setAllMapAlertTypesForProvider = setAllMapAlertTypesForProvider;
window.filterMapAlertTypeList = filterMapAlertTypeList;
window.updateMapAlertFilterCountBadge = updateMapAlertFilterCountBadge;
window.syncAllMapFilterCheckboxes = syncAllMapFilterCheckboxes;
window.hasUserStoredMapSettings = hasUserStoredMapSettings;
window.saveUserMapSettings = saveUserMapSettings;
window.loadAndApplyMapSettings = loadAndApplyMapSettings;
window.updateViewportAlertsZoomState = updateViewportAlertsZoomState;

// Polygons & Facility Map Markers
window.renderHazardPolygons = renderHazardPolygons;
window.focusAlert = focusAlert;
window.toggleFacilityDrawer = toggleFacilityDrawer;
window.toggleTropicalDesc = toggleTropicalDesc;
window.handleMapPointClick = handleMapPointClick;
window.loadFacilitiesOnMap = loadFacilitiesOnMap;
window.renderFacilityMarkers = renderFacilityMarkers;
window.setFacilityDotRadius = setFacilityDotRadius;
window.expandMapTopSearch = expandMapTopSearch;
window.handleMapTopSearchInput = handleMapTopSearchInput;
window.handleMapTopSearchFocus = handleMapTopSearchFocus;
window.handleMapTopSearchKeydown = handleMapTopSearchKeydown;
window.selectMapTopSearchResult = selectMapTopSearchResult;
window.clearMapTopSearch = clearMapTopSearch;
window.removeSearchedAddressPin = removeSearchedAddressPin;
window.placeContextMenuPin = placeContextMenuPin;
window.openFacilityModalFromMapPin = openFacilityModalFromMapPin;
// The tornado layers and History load the first time they're used
const withTornado = (name) => (window[name] = async (...args) => (await loadTornadoModule())?.[name](...args));
for (const name of ["setHistoryRange", "toggleHistoryLayer", "applyHistoryDates", "setOutlookDay", "setFloodOpacity"]) {
  withTornado(name);
}
window.setMapTime = async (mode) => {
  // Going back to live needs nothing when History was never opened
  if (mode === "history" || state.tornado.history.on) (await loadTornadoModule())?.setMapTime(mode);
};
window.setMapPreference = setMapPreference;
window.highlightHazardGeometry = highlightHazardGeometry;
window.unhighlightHazardGeometry = unhighlightHazardGeometry;
window.registerHazardLayer = registerHazardLayer;
window.renderViewportAlerts = renderViewportAlerts;
window.scheduleViewportAlertsRender = scheduleViewportAlertsRender;
window.clearViewportAlerts = clearViewportAlerts;

// Radar
window.initAnimatedRadar = initAnimatedRadar;
window.retryAnimatedRadar = retryAnimatedRadar;
window.toggleRadarAnimation = toggleRadarAnimation;
window.onRadarTimeSlider = onRadarTimeSlider;
window.setRadarOpacity = setRadarOpacity;

// Map Resilience
window.reloadLeafletMapEngine = reloadLeafletMapEngine;

// On-Demand Map Layers (Buoys, Rivers, Coastal Tides, VIIRS Thermal Hotspots)
window.loadAndRenderMapBuoys = loadAndRenderMapBuoys;
window.loadAndRenderMapRivers = loadAndRenderMapRivers;
window.loadAndRenderMapTides = loadAndRenderMapTides;
window.loadAndRenderMapThermalHotspots = loadAndRenderMapThermalHotspots;
window.setThermalHotspotsHours = setThermalHotspotsHours;
window.scheduleOnDemandMapLayersRefresh = scheduleOnDemandMapLayersRefresh;

// Alerts & SitRep
window.loadActiveAlerts = loadActiveAlerts;
window.renderFeedStatusBar = renderFeedStatusBar;
window.showFeedDiagnosticsModal = showFeedDiagnosticsModal;
window.closeFeedDiagnosticsModal = closeFeedDiagnosticsModal;
window.forcePollFeedsFromDiagnostics = forcePollFeedsFromDiagnostics;
window.openFeedSettingsFromDiagnostics = openFeedSettingsFromDiagnostics;
window.filterAlertScope = filterAlertScope;
window.setAlertSearchQuery = setAlertSearchQuery;
window.clearAlertSearch = clearAlertSearch;
window.setAlertSeverityFilter = setAlertSeverityFilter;
window.setAlertFacilityFilter = setAlertFacilityFilter;
window.resetAlertFilters = resetAlertFilters;
window.renderAlertSidebar = renderAlertSidebar;
window.showAlertDetailModal = showAlertDetailModal;
window.focusAlertFromDetailModal = focusAlertFromDetailModal;
window.focusFacilityFromDetailModal = focusFacilityFromDetailModal;
window.closeAlertDetailModal = closeAlertDetailModal;
window.copyAlertSitRep = copyAlertSitRep;
window.toggleRecentResolutions = toggleRecentResolutions;
window.copySitRep = copySitRep;
window.toggleSitRepMenu = toggleSitRepMenu;
window.emailSitRep = emailSitRep;
window.closeSitRepModal = closeSitRepModal;
window.submitSitRepEmail = submitSitRepEmail;

// Navigation & Theme
window.toggleHeaderMenu = toggleHeaderMenu;
window.closeMobileNavDrawer = closeMobileNavDrawer;
window.toggleThemeMenu = toggleThemeMenu;
window.setThemeMode = setThemeMode;
window.updateFooterTelemetry = updateFooterTelemetry;
window.renderDiagnosticsTelemetry = renderDiagnosticsTelemetry;
window.fetchTelemetryStats = fetchTelemetryStats;

// ==========================================================================
// APPLICATION LIFECYCLE BOOTSTRAP
// ==========================================================================
initTheme();
initDiagnostics();

export async function bootstrapApp() {
  initTheme();
  initDomEventDelegation();
  initNav();
  initMap();
  await checkAuthAndLoad();
  restoreUrlTab();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapApp);
} else {
  // DOM is already interactive or complete
  bootstrapApp();
}

const footerClockController = createManagedInterval(updateFooterClock, 1000, {
  runImmediatelyOnResume: true
});
footerClockController.start();
if (typeof document === "undefined" || !document.hidden) {
  updateFooterClock();
}
