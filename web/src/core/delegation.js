// web/src/core/delegation.js
// Declarative delegated DOM event bindings replacing inline HTML event handler attributes
// across web/index.html and web/src/ so the SPA operates under a strict CSP without 'unsafe-inline'.

const boundTargets = new WeakSet();
const handledEvents = new WeakSet();

function isEventHandled(event) {
  return Boolean(event && typeof event === "object" && handledEvents.has(event));
}

function markEventHandled(event) {
  if (event && typeof event === "object") {
    handledEvents.add(event);
  }
}

function parseBoolArg(val) {
  return val === "true";
}

function parseMaybeNumber(val) {
  if (val === "" || val === null || val === undefined) return val;
  const n = Number(val);
  return Number.isNaN(n) ? val : n;
}

const CLICK_ACTIONS = {
  // Static web/index.html & Auth actions
  toggleHeaderMenu: () => window.toggleHeaderMenu?.(),
  closeMobileNavDrawer: () => window.closeMobileNavDrawer?.(),
  toggleLayerDockMode: () => window.toggleLayerDockMode?.(),
  switchMobileMapView: (el) => window.switchMobileMapView?.(el.dataset.actionArg),
  expandMapTopSearch: () => window.expandMapTopSearch?.(),
  clearMapTopSearch: () => window.clearMapTopSearch?.(),
  showFeedDiagnosticsModal: () => window.showFeedDiagnosticsModal?.(),
  filterAlertScope: (el) => window.filterAlertScope?.(el.dataset.actionArg, el),
  clearAlertSearch: () => window.clearAlertSearch?.(),
  setAlertSeverityFilter: (el) => window.setAlertSeverityFilter?.(el.dataset.actionArg),
  resetAlertFilters: () => window.resetAlertFilters?.(),
  focusFacilityFromDetailModal: (el) => window.focusFacilityFromDetailModal?.(el.dataset.actionArg),
  toggleGroupEditMode: () => window.toggleGroupEditMode?.(),
  saveStagedGroups: () => window.saveStagedGroups?.(),
  cancelGroupEditMode: () => window.cancelGroupEditMode?.(),
  openAddGroupModal: (el) => {
    const arg = el.dataset.actionArg;
    const arg2 = el.dataset.actionArg2;
    if (arg2 !== undefined) {
      window.openAddGroupModal?.(arg === "null" ? null : arg, arg2);
    } else {
      window.openAddGroupModal?.(arg === undefined || arg === "null" ? null : arg);
    }
  },
  openAddFacilityModal: () => window.openAddFacilityModal?.(),
  toggleFacilityGridEditMode: () => window.toggleFacilityGridEditMode?.(),
  cancelFacilityGridEditMode: () => window.cancelFacilityGridEditMode?.(),
  deleteSelectedFacilities: () => window.deleteSelectedFacilities?.(),
  enrichAllFacilitiesNow: () => window.enrichAllFacilitiesNow?.(),
  downloadCsvTemplate: () => window.downloadCsvTemplate?.(),
  triggerCsvImport: (_el, _event, doc) => {
    const fi = doc.getElementById("csv-file-input");
    if (fi) {
      fi.value = "";
      fi.click();
    }
  },
  exportCsv: () => window.exportCsv?.(),
  saveAuthPolicyFromDirectory: () => window.saveAuthPolicyFromDirectory?.(),
  openExportSettingsModal: () => window.openExportSettingsModal?.(),
  triggerEmergencyDrill: () => window.triggerEmergencyDrill?.(),
  openDiagnosticsModal: () => window.openDiagnosticsModal?.(),
  switchLoginTab: (el) => window.switchLoginTab?.(el.dataset.actionArg),
  historyNextPage: () => window.historyNextPage?.(),
  historyPrevPage: () => window.historyPrevPage?.(),
  handleOAuthSignIn: (el) => window.handleOAuthSignIn?.(el.dataset.actionArg),
  retryAuthConnection: () => window.retryAuthConnection?.(),
  reloadPage: () => window.location.reload(),
  signOut: () => window.signOut?.(),
  toggleUserDropdown: (_el, event) => window.toggleUserDropdown?.(event),
  toggleThemeMenu: (_el, event) => window.toggleThemeMenu?.(event),
  setThemeMode: (el) => window.setThemeMode?.(el.dataset.actionArg),
  showLoginModal: (el) => window.showLoginModal?.(el.dataset.actionArg),
  closeFacilityModal: () => window.closeFacilityModal?.(),
  clearFacilityAddressInput: () => window.clearFacilityAddressInput?.(),
  closeAlertDetailModal: () => window.closeAlertDetailModal?.(),
  copyAlertSitRep: (el) => window.copyAlertSitRep?.(el.dataset.actionArg),
  toggleRecentResolutions: () => window.toggleRecentResolutions?.(),
  copySitRep: () => window.copySitRep?.(),
  toggleSitRepMenu: (_el, event) => window.toggleSitRepMenu?.(event),
  emailSitRep: () => window.emailSitRep?.(),
  closeSitRepModal: () => window.closeSitRepModal?.(),
  submitSitRepEmail: () => window.submitSitRepEmail?.(),
  closeAddGroupModal: () => window.closeAddGroupModal?.(),
  closeMoveHierarchyModal: () => window.closeMoveHierarchyModal?.(),
  closeDiagnosticsModal: () => window.closeDiagnosticsModal?.(),
  filterDiagLogs: (el) => window.filterDiagLogs?.(el.dataset.actionArg, el),
  copyDiagnosticsLogs: () => window.copyDiagnosticsLogs?.(),
  clearDiagnosticsLogs: () => window.clearDiagnosticsLogs?.(),
  downloadFailedImportRowsCsv: () => window.downloadFailedImportRowsCsv?.(),
  closeImportProgressModal: () => window.closeImportProgressModal?.(),
  closeCsvImportPreviewModal: () => window.closeCsvImportPreviewModal?.(),
  confirmCsvImport: () => window.confirmCsvImport?.(),
  closeFeedDiagnosticsModal: () => window.closeFeedDiagnosticsModal?.(),
  forcePollFeedsFromDiagnostics: () => window.forcePollFeedsFromDiagnostics?.(),
  openFeedSettingsFromDiagnostics: () => window.openFeedSettingsFromDiagnostics?.(),
  closeZoneDetailModal: () => window.closeZoneDetailModal?.(),
  closeExportSettingsModal: () => window.closeExportSettingsModal?.(),
  exportAllSystemData: () => window.exportAllSystemData?.(),
  toggleHistoryRow: (el) => window.toggleHistoryRow?.(el.dataset.actionArg, el),

  // Admin: Facilities
  openZoneCodeDetail: (el, event) =>
    window.openZoneCodeDetail?.(event, el.dataset.actionArg, el.dataset.actionArg2, el.dataset.actionArg3),
  editFacility: (el) => window.editFacility?.(el.dataset.actionArg),
  deleteFacility: (el) => window.deleteFacility?.(el.dataset.actionArg),
  selectAddressSuggestion: (el) => window.selectAddressSuggestion?.(Number(el.dataset.actionArg)),
  copyZoneCodeToClipboard: (el) => window.copyZoneCodeToClipboard?.(el.dataset.actionArg),

  // Admin: Groups
  toggleUserRootCollapse: (el) => window.toggleUserRootCollapse?.(el.dataset.actionArg),
  toggleGroupSilence: (el) => window.toggleGroupSilence?.(el.dataset.actionArg, parseBoolArg(el.dataset.actionArg2)),
  toggleGroupMenu: (el, event) => window.toggleGroupMenu?.(event, el.dataset.actionArg),
  openAddFacilityToGroup: (el) => window.openAddFacilityToGroup?.(el.dataset.actionArg),
  moveGroupToRoot: (el) => window.moveGroupToRoot?.(el.dataset.actionArg),
  renameGroupPrompt: (el) => window.renameGroupPrompt?.(el.dataset.actionArg, el.dataset.actionArg2),
  deleteGroupPrompt: (el) => window.deleteGroupPrompt?.(el.dataset.actionArg, el.dataset.actionArg2),
  toggleOtherUsersSection: () => window.toggleOtherUsersSection?.(),

  // Admin: Users & Invites
  revokeInvite: (el) => window.revokeInvite?.(el.dataset.actionArg),
  approveUser: (el) => window.approveUser?.(el.dataset.actionArg, el.dataset.actionArg2),
  deleteUser: (el) => window.deleteUser?.(el.dataset.actionArg),
  disableUser: (el) => window.disableUser?.(el.dataset.actionArg),

  // Admin: Unified 4-Screen Settings
  s4DiscardAll: () => window.s4DiscardAll?.(),
  s4SaveAll: () => window.s4SaveAll?.(),
  s4RetryLoadSlice: (el) => window.s4RetryLoadSlice?.(el.dataset.actionArg),
  s4OpenUsersAccessPolicy: () => window.s4OpenUsersAccessPolicy?.(),
  s4SwitchTab: (el) => window.s4SwitchTab?.(el.dataset.actionArg, el.dataset.actionArg2),
  s4PreviewTone: (el) => window.s4PreviewTone?.(el.dataset.actionArg),
  s4ToggleExpandFeed: (el) => window.s4ToggleExpandFeed?.(el.dataset.actionArg),
  s4ToggleAllFeeds: () => window.s4ToggleAllFeeds?.(),
  s4SetFilter: (el) => window.s4SetFilter?.(el.dataset.actionArg),
  s4SetSnooze: (el) => window.s4SetSnooze?.(Number(el.dataset.actionArg)),
  s4RenameDevice: (el) => window.s4RenameDevice?.(el.dataset.actionArg),
  openMyDevices: () => {
    document.getElementById("user-profile-dropdown")?.classList.remove("show");
    window.activateTab?.("view-settings", true, { settingsTab: "contacts", settingsPage: "app" });
  },
  s4TestContactMethod: (el) => window.s4TestContactMethod?.(el.dataset.actionArg),
  s4SaveSecret: (el) => window.s4SaveSecret?.(el.dataset.actionArg, el.dataset.actionArg2, el.dataset.actionArg3),
  s4SaveSesSecrets: () => window.s4SaveSesSecrets?.(),
  s4ClearSecret: (el) => window.s4ClearSecret?.(el.dataset.actionArg, el.dataset.actionArg2),
  setMapTime: (el) => window.setMapTime?.(el.dataset.actionArg),
  setOutlookDay: (el) => window.setOutlookDay?.(el.dataset.actionArg),
  applyHistoryDates: () => window.applyHistoryDates?.(),
  s4TestFlights: () => window.s4TestFlights?.(),
  s4TestAdminFeed: (el) => window.s4TestAdminFeed?.(el.dataset.actionArg),
  s4ForcePollAllFeeds: () => window.s4ForcePollAllFeeds?.(),
  s4ToggleAdminFeedConfig: (el) => window.s4ToggleAdminFeedConfig?.(el.dataset.actionArg),
  s4TestDispatcher: (el) => window.s4TestDispatcher?.(el.dataset.actionArg),
  s4ToggleDispatcherConfig: (el) => window.s4ToggleDispatcherConfig?.(el.dataset.actionArg),

  // Alerts, Map, Polygons, Resilience, Radar & Flights
  focusAlert: (el) => window.focusAlert?.(el.dataset.actionArg),
  focusAlertFromDetailModal: (el) => window.focusAlertFromDetailModal?.(el.dataset.actionArg),
  showAlertDetailModal: (el) => window.showAlertDetailModal?.(el.dataset.actionArg),
  focusTropicalSystem: (el) =>
    window.focusTropicalSystem?.(el.dataset.actionArg, Number(el.dataset.actionArg2), Number(el.dataset.actionArg3)),
  toggleTropicalDesc: (el) => window.toggleTropicalDesc?.(el.dataset.actionArg),
  selectMapTopSearchResult: (el) => window.selectMapTopSearchResult?.(Number(el.dataset.actionArg)),
  openFacilityModalFromMapPin: () => window.openFacilityModalFromMapPin?.(),
  reloadLeafletMapEngine: () => window.reloadLeafletMapEngine?.(),
  toggleFacilityDrawer: (el) => window.toggleFacilityDrawer?.(el.dataset.actionArg),
  selectBasemap: (el) => window.selectBasemap?.(el.dataset.actionArg),
  frameMapRegion: (el) => window.frameMapRegion?.(el.dataset.actionArg),
  resetMapAlertFiltersToSettings: () => window.resetMapAlertFiltersToSettings?.(),
  setAllMapAlertTypesForProvider: (el) =>
    window.setAllMapAlertTypesForProvider?.(el.dataset.actionArg, parseBoolArg(el.dataset.actionArg2)),
  toggleRadarAnimation: () => window.toggleRadarAnimation?.(),
  retryAnimatedRadar: () => window.retryAnimatedRadar?.(),
  openAlertFiltersForProvider: (el) => window.openAlertFiltersForProvider?.(el.dataset.actionArg, el),
  refreshThermalHotspotsInView: () => {
    if (!window.isLayerActive?.("thermalHotspots")) {
      window.toggleMapLayer?.("thermalHotspots", true);
    } else {
      window.loadAndRenderMapThermalHotspots?.(true);
    }
  },
  refreshRiversInView: () => {
    if (!window.isLayerActive?.("rivers")) {
      window.toggleMapLayer?.("rivers", true);
    } else {
      window.loadAndRenderMapRivers?.(true);
    }
  },
  refreshTidesInView: () => {
    if (!window.isLayerActive?.("tides")) {
      window.toggleMapLayer?.("tides", true);
    } else {
      window.loadAndRenderMapTides?.(true);
    }
  },
  toggleDockFlyout: (el) => window.toggleDockFlyout?.(el.dataset.actionArg, el),
  hideFlyouts: () => window.hideFlyouts?.(),
  closeDockFlyout: () => window.closeDockFlyout?.(),
  toggleMapLayer: (el) => {
    if (el.dataset.actionArg2 !== undefined) {
      window.toggleMapLayer?.(el.dataset.actionArg, parseBoolArg(el.dataset.actionArg2));
    } else {
      window.toggleMapLayer?.(el.dataset.actionArg);
    }
  },
  toggleMobileLayerSheet: (el) => window.toggleMobileLayerSheet?.(parseBoolArg(el.dataset.actionArg)),
  addFlightFilterChip: (el) => window.addFlightFilterChip?.(el.dataset.actionArg, el.dataset.actionArg2),
  toggleFlightBoxCollapse: () => window.toggleFlightBoxCollapse?.(),
  fetchLiveFlights: () => window.fetchLiveFlights?.(),
  removeFlightFilterChip: (el) => window.removeFlightFilterChip?.(el.dataset.actionArg),
  focusFlightOnMap: (el) => window.focusFlightOnMap?.(el.dataset.actionArg),
  resetFlightFilters: () => {
    window.clearAllFlightChips?.();
    window.setFlightTextFilter?.("");
  },
  toggleFlightAutoRefresh: (el) => {
    if (el.dataset.actionArg !== undefined) {
      window.toggleFlightAutoRefresh?.(parseBoolArg(el.dataset.actionArg));
    } else {
      window.toggleFlightAutoRefresh?.();
    }
  },
  toggleFlightSettingsTray: () => window.toggleFlightSettingsTray?.(),
  addFlightFilterFromInput: () => window.addFlightFilterFromInput?.(),
  toggleFlightMatchMode: () => window.toggleFlightMatchMode?.(),
  clearAllFlightChips: () => window.clearAllFlightChips?.(),
  addFlightTextFilterAsChip: () => window.addFlightTextFilterAsChip?.(),
  toggleFlightEmergencyFilter: () => window.toggleFlightEmergencyFilter?.(),
  toggleFlightMilitaryFilter: () => window.toggleFlightMilitaryFilter?.(),
  toggleFlightAirborneFilter: () => window.toggleFlightAirborneFilter?.(),
  toggleFlightGroundFilter: () => window.toggleFlightGroundFilter?.()
};

const CHANGE_ACTIONS = {
  onHistoryFilterChange: () => window.onHistoryFilterChange?.(),
  importCsv: (_el, event) => window.importCsv?.(event),
  toggleSelectAllFacilities: (el) => window.toggleSelectAllFacilities?.(el.checked),
  updateSelectedFacilitiesCount: () => window.updateSelectedFacilitiesCount?.(),
  toggleDomainFieldVisibility: () => window.toggleDomainFieldVisibility?.(),

  // Unified 4-Screen Settings
  s4UpdateContactFieldChecked: (el) =>
    window.s4UpdateContactField?.(el.dataset.actionArg, el.dataset.actionArg2, el.checked),
  s4UpdateContactFieldValue: (el) =>
    window.s4UpdateContactField?.(el.dataset.actionArg, el.dataset.actionArg2, el.value),
  s4ToggleContactLevel: (el) => window.s4ToggleContactLevel?.(el.dataset.actionArg, el.dataset.actionArg2, el.checked),
  s4UpdateAdminFeedFieldValue: (el) => window.s4UpdateAdminFeedField?.(el.dataset.actionArg, el.value),
  s4UpdateAdminFeedFieldNumber: (el) => window.s4UpdateAdminFeedField?.(el.dataset.actionArg, Number(el.value)),
  s4UpdateAdminFeedFieldChecked: (el) => window.s4UpdateAdminFeedField?.(el.dataset.actionArg, el.checked),
  s4SetFlightSource: (el) => window.s4SetFlightSource?.(el.value),
  setMapPreference: (el) => window.setMapPreference?.(el.dataset.actionArg, el.value),
  s4ToggleAdminFeed: (el) => window.s4ToggleAdminFeed?.(el.dataset.actionArg, el.checked),
  s4UpdateTierFieldValue: (el) => window.s4UpdateTierField?.(el.dataset.actionArg, el.dataset.actionArg2, el.value),
  s4UpdateTierFieldChecked: (el) => window.s4UpdateTierField?.(el.dataset.actionArg, el.dataset.actionArg2, el.checked),
  s4UpdateThresholdChecked: (el) => window.s4UpdateThreshold?.(el.dataset.actionArg, el.checked),
  s4UpdateThresholdAuto: (el) => window.s4UpdateThreshold?.(el.dataset.actionArg, parseMaybeNumber(el.value)),
  s4UpdateThresholdNumber: (el) => window.s4UpdateThreshold?.(el.dataset.actionArg, Number(el.value)),
  s4UpdateLifecycleRule: (el) =>
    window.s4UpdateLifecycleRule?.(el.dataset.actionArg, el.dataset.actionArg2, el.checked),
  s4SetEventOverride: (el) => window.s4SetEventOverride?.(el.dataset.actionArg, el.value),
  s4ToggleUserFeed: (el) => window.s4ToggleUserFeed?.(el.dataset.actionArg, el.checked),
  s4SetFeedDefaultLevel: (el) => window.s4SetFeedDefaultLevel?.(el.dataset.actionArg, el.value),
  s4SetCategoryDefaultLevel: (el) => window.s4SetCategoryDefaultLevel?.(el.dataset.actionArg, el.value),
  s4ApplyPosturePreset: (el) => window.s4ApplyPosturePreset?.(el.value),
  s4UpdateSimpleFieldChecked: (el) => window.s4UpdateSimpleField?.(el.dataset.actionArg, el.checked),
  s4UpdateSimpleFieldValue: (el) => window.s4UpdateSimpleField?.(el.dataset.actionArg, el.value),
  s4UpdateQuietHoursChecked: (el) => window.s4UpdateQuietHours?.(el.dataset.actionArg, el.checked),
  s4UpdateQuietHoursValue: (el) => window.s4UpdateQuietHours?.(el.dataset.actionArg, el.value),
  s4ToggleQuietBypass: (el) => window.s4ToggleQuietBypass?.(el.dataset.actionArg, el.checked),
  s4UpdateAllClearValue: (el) => window.s4UpdateAllClear?.(el.dataset.actionArg, el.value),
  s4UpdateAllClearPerLevel: (el) => window.s4UpdateAllClearPerLevel?.(el.dataset.actionArg, el.value),
  s4UpdateDispatcherFieldChecked: (el) => window.s4UpdateDispatcherField?.(el.dataset.actionArg, el.checked),
  s4UpdateDispatcherFieldValue: (el) => window.s4UpdateDispatcherField?.(el.dataset.actionArg, el.value),
  s4UpdateDispatcherFieldNumber: (el) => window.s4UpdateDispatcherField?.(el.dataset.actionArg, Number(el.value)),

  // Map & Flights
  setMapAlertThreshold: (el) => window.setMapAlertThreshold?.(el.dataset.actionArg, el.value),
  toggleMapAlertType: (el) => window.toggleMapAlertType?.(el.dataset.actionArg, el.dataset.actionArg2, el.checked),
  toggleMapLayerChecked: (el) => window.toggleMapLayer?.(el.dataset.actionArg, el.checked),
  toggleTropicalPast: (el) => window.toggleTropicalPast?.(el.checked),
  toggleSpotlightMask: (el) => window.toggleSpotlightMask?.(el.checked),
  setThermalHotspotsHours: (el) => window.setThermalHotspotsHours?.(el.value),
  toggleHistoryLayer: (el) => window.toggleHistoryLayer?.(el.dataset.actionArg, el.checked),
  setHistoryRange: (el) => window.setHistoryRange?.(el.value),
  toggleFlightShowAll: (el) => window.toggleFlightShowAll?.(el.checked),
  toggleFlightAutoRefreshChecked: (el) => window.toggleFlightAutoRefresh?.(el.checked),
  setFlightSort: (el) => window.setFlightSort?.(el.value),
  setAlertFacilityFilter: (el) => window.setAlertFacilityFilter?.(el.value)
};

const INPUT_ACTIONS = {
  handleMapTopSearchInput: (el) => window.handleMapTopSearchInput?.(el.value),
  s4UpdateTierFieldNumber: (el) =>
    window.s4UpdateTierField?.(el.dataset.actionArg, el.dataset.actionArg2, Number(el.value)),
  s4SetSearch: (el) => window.s4SetSearch?.(el.value),
  filterMapAlertTypeList: (el) => window.filterMapAlertTypeList?.(el.value),
  onRadarTimeSlider: (el) => window.onRadarTimeSlider?.(el.value),
  setRadarOpacity: (el) => window.setRadarOpacity?.(el.value),
  setTropicalPastDays: (el) => window.setTropicalPastDays?.(el.value),
  setFacilityDotRadius: (el) => window.setFacilityDotRadius?.(el.value),
  setFacilityRadius: (el) => window.setFacilityRadius?.(el.value),
  setSpotlightOpacity: (el) => window.setSpotlightOpacity?.(el.value),
  setMapEarthquakeMinMag: (el) => window.setMapEarthquakeMinMag?.(el.value),
  setFloodOpacity: (el) => window.setFloodOpacity?.(el.value),
  setFlightRadius: (el) => window.setFlightRadius?.(el.value),
  setFlightTextFilter: (el) => window.setFlightTextFilter?.(el.value),
  setAlertSearchQuery: (el) => window.setAlertSearchQuery?.(el.value)
};

const BLUR_ACTIONS = {};

const SUBMIT_ACTIONS = {
  createAdminInvite: (_el, event) => window.createAdminInvite?.(event),
  submitAuthToken: (_el, event) => window.submitAuthToken?.(event),
  submitAdminKey: (_el, event) => window.submitAdminKey?.(event),
  addFacility: (_el, event) => window.addFacility?.(event),
  submitAddGroupModal: (_el, event) => window.submitAddGroupModal?.(event),
  submitMoveHierarchyModal: (_el, event) => window.submitMoveHierarchyModal?.(event)
};

const KEYDOWN_ACTIONS = {
  handleMapTopSearchKeydown: (_el, event) => window.handleMapTopSearchKeydown?.(event),
  flightMultiInputKeydown: (_el, event) => {
    if (event.key === "Enter") {
      window.addFlightFilterFromInput?.();
    }
  },
  flightTextFilterKeydown: (_el, event) => {
    if (event.key === "Enter") {
      window.addFlightTextFilterAsChip?.();
    }
  }
};

const FOCUS_ACTIONS = {
  handleMapTopSearchFocus: () => window.handleMapTopSearchFocus?.()
};

const MOUSEENTER_ACTIONS = {
  showZoneBadgeHover: (el, event) =>
    window.showZoneBadgeHover?.(event, el.dataset.hoverArg, el.dataset.hoverArg2, el.dataset.hoverArg3),
  highlightHazardGeometry: (el) => window.highlightHazardGeometry?.(el.dataset.hoverArg)
};

const MOUSELEAVE_ACTIONS = {
  hideZoneBadgeHover: () => window.hideZoneBadgeHover?.(),
  unhighlightHazardGeometry: () => window.unhighlightHazardGeometry?.()
};

const DRAGSTART_ACTIONS = {
  onFacilityDragStart: (el, event) => window.onFacilityDragStart?.(event, el.dataset.dragArg),
  onGroupDragStart: (el, event) => window.onGroupDragStart?.(event, el.dataset.dragArg)
};

const DRAGOVER_ACTIONS = {
  onGroupDragOver: (_el, event) => window.onGroupDragOver?.(event)
};

const DRAGLEAVE_ACTIONS = {
  onGroupDragLeave: (_el, event) => window.onGroupDragLeave?.(event)
};

const DROP_ACTIONS = {
  onGroupDrop: (el, event) => window.onGroupDrop?.(event, el.dataset.dropArg)
};

const TOUCHSTART_ACTIONS = {
  onTouchDragStart: (el, event) => window.onTouchDragStart?.(event, el.dataset.touchArg, el.dataset.touchArg2),
  highlightHazardGeometry: (el) => window.highlightHazardGeometry?.(el.dataset.hoverArg || el.dataset.touchArg)
};

const TOUCHEND_ACTIONS = {
  onTouchDragEnd: (_el, event) => window.onTouchDragEnd?.(event)
};

function isWithinRoot(root, el, isDocument) {
  if (!el) return false;
  if (isDocument) return true;
  if (typeof root.contains === "function") return root.contains(el);
  return true;
}

function attachDelegatedListeners(root, doc, { isDocument = false } = {}) {
  if (!root || typeof root.addEventListener !== "function") return;
  if (boundTargets.has(root)) return;
  boundTargets.add(root);

  root.addEventListener("click", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-click-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    const rawStopEl = event.target?.closest?.("[data-stop-propagation]");
    const stopEl = isWithinRoot(root, rawStopEl, isDocument) ? rawStopEl : null;
    if (stopEl && (!target || (target.contains(stopEl) && stopEl !== target))) {
      markEventHandled(event);
      return;
    }
    if (!target) return;
    markEventHandled(event);
    if (target.dataset.stopPropagation === "true") {
      event.stopPropagation();
    }
    const fn = CLICK_ACTIONS[target.dataset.clickAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("change", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-change-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    if (target.dataset.stopPropagation === "true") {
      event.stopPropagation();
    }
    const fn = CHANGE_ACTIONS[target.dataset.changeAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("input", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-input-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = INPUT_ACTIONS[target.dataset.inputAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("submit", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("form[data-submit-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = SUBMIT_ACTIONS[target.dataset.submitAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("keydown", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-keydown-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = KEYDOWN_ACTIONS[target.dataset.keydownAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  // blur, focus, mouseenter, mouseleave, and error do not bubble -> capture phase
  root.addEventListener(
    "blur",
    (event) => {
      if (isEventHandled(event)) return;
      const target = event.target;
      if (
        !target ||
        typeof target.matches !== "function" ||
        !target.matches("[data-blur-action]") ||
        !isWithinRoot(root, target, isDocument)
      ) {
        return;
      }
      markEventHandled(event);
      const fn = BLUR_ACTIONS[target.dataset.blurAction];
      if (typeof fn === "function") {
        fn(target, event, doc);
      }
    },
    true
  );

  root.addEventListener(
    "focus",
    (event) => {
      if (isEventHandled(event)) return;
      const target = event.target;
      if (
        !target ||
        typeof target.matches !== "function" ||
        !target.matches("[data-focus-action]") ||
        !isWithinRoot(root, target, isDocument)
      ) {
        return;
      }
      markEventHandled(event);
      const fn = FOCUS_ACTIONS[target.dataset.focusAction];
      if (typeof fn === "function") {
        fn(target, event, doc);
      }
    },
    true
  );

  root.addEventListener(
    "mouseenter",
    (event) => {
      if (isEventHandled(event)) return;
      const target = event.target;
      if (
        !target ||
        typeof target.matches !== "function" ||
        !target.matches("[data-mouseenter-action]") ||
        !isWithinRoot(root, target, isDocument)
      ) {
        return;
      }
      markEventHandled(event);
      const fn = MOUSEENTER_ACTIONS[target.dataset.mouseenterAction];
      if (typeof fn === "function") {
        fn(target, event, doc);
      }
    },
    true
  );

  root.addEventListener(
    "mouseleave",
    (event) => {
      if (isEventHandled(event)) return;
      const target = event.target;
      if (
        !target ||
        typeof target.matches !== "function" ||
        !target.matches("[data-mouseleave-action]") ||
        !isWithinRoot(root, target, isDocument)
      ) {
        return;
      }
      markEventHandled(event);
      const fn = MOUSELEAVE_ACTIONS[target.dataset.mouseleaveAction];
      if (typeof fn === "function") {
        fn(target, event, doc);
      }
    },
    true
  );

  root.addEventListener("dragstart", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-dragstart-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = DRAGSTART_ACTIONS[target.dataset.dragstartAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("dragover", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-dragover-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = DRAGOVER_ACTIONS[target.dataset.dragoverAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("dragleave", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-dragleave-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = DRAGLEAVE_ACTIONS[target.dataset.dragleaveAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("drop", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-drop-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = DROP_ACTIONS[target.dataset.dropAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("touchstart", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-touchstart-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = TOUCHSTART_ACTIONS[target.dataset.touchstartAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  root.addEventListener("touchend", (event) => {
    if (isEventHandled(event)) return;
    const rawTarget = event.target?.closest?.("[data-touchend-action]");
    const target = isWithinRoot(root, rawTarget, isDocument) ? rawTarget : null;
    if (!target) return;
    markEventHandled(event);
    const fn = TOUCHEND_ACTIONS[target.dataset.touchendAction];
    if (typeof fn === "function") {
      fn(target, event, doc);
    }
  });

  if (isDocument) {
    root.addEventListener(
      "error",
      (event) => {
        if (isEventHandled(event)) return;
        const target = event.target;
        if (!target || typeof target.matches !== "function" || !target.matches("img[data-avatar-fallback]")) return;
        markEventHandled(event);
        const span = doc.createElement("span");
        span.className = "user-avatar-icon";
        span.style.display = "inline-flex";
        span.style.alignItems = "center";
        span.innerHTML = `<svg class="ui-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
        target.replaceWith(span);
      },
      true
    );
  }
}

export function bindDelegatedContainer(
  container,
  doc = container?.ownerDocument || (typeof document !== "undefined" ? document : null)
) {
  attachDelegatedListeners(container, doc, { isDocument: false });
}

export function initDomEventDelegation(doc = document) {
  attachDelegatedListeners(doc, doc, { isDocument: true });
}
