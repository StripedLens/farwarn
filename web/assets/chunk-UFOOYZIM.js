// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{O as ce,W as Ye,X as Je,a,b as P,c as ee,q as u,r as xe,s as B,u as Ae,w as de}from"./chunk-KZOPSPOI.js";var Qe=new WeakSet,Ke=new WeakSet;function R(e){return!!(e&&typeof e=="object"&&Ke.has(e))}function I(e){e&&typeof e=="object"&&Ke.add(e)}function pe(e){return e==="true"}function bt(e){if(e===""||e===null||e===void 0)return e;let t=Number(e);return Number.isNaN(t)?e:t}var vt={toggleHeaderMenu:()=>window.toggleHeaderMenu?.(),closeMobileNavDrawer:()=>window.closeMobileNavDrawer?.(),toggleLayerDockMode:()=>window.toggleLayerDockMode?.(),switchMobileMapView:e=>window.switchMobileMapView?.(e.dataset.actionArg),expandMapTopSearch:()=>window.expandMapTopSearch?.(),clearMapTopSearch:()=>window.clearMapTopSearch?.(),showFeedDiagnosticsModal:()=>window.showFeedDiagnosticsModal?.(),filterAlertScope:e=>window.filterAlertScope?.(e.dataset.actionArg,e),clearAlertSearch:()=>window.clearAlertSearch?.(),setAlertSeverityFilter:e=>window.setAlertSeverityFilter?.(e.dataset.actionArg),resetAlertFilters:()=>window.resetAlertFilters?.(),focusFacilityFromDetailModal:e=>window.focusFacilityFromDetailModal?.(e.dataset.actionArg),toggleGroupEditMode:()=>window.toggleGroupEditMode?.(),saveStagedGroups:()=>window.saveStagedGroups?.(),cancelGroupEditMode:()=>window.cancelGroupEditMode?.(),openAddGroupModal:e=>{let t=e.dataset.actionArg,o=e.dataset.actionArg2;o!==void 0?window.openAddGroupModal?.(t==="null"?null:t,o):window.openAddGroupModal?.(t===void 0||t==="null"?null:t)},openAddFacilityModal:()=>window.openAddFacilityModal?.(),toggleFacilityGridEditMode:()=>window.toggleFacilityGridEditMode?.(),cancelFacilityGridEditMode:()=>window.cancelFacilityGridEditMode?.(),deleteSelectedFacilities:()=>window.deleteSelectedFacilities?.(),enrichAllFacilitiesNow:()=>window.enrichAllFacilitiesNow?.(),downloadCsvTemplate:()=>window.downloadCsvTemplate?.(),triggerCsvImport:(e,t,o)=>{let i=o.getElementById("csv-file-input");i&&(i.value="",i.click())},exportCsv:()=>window.exportCsv?.(),saveAuthPolicyFromDirectory:()=>window.saveAuthPolicyFromDirectory?.(),openExportSettingsModal:()=>window.openExportSettingsModal?.(),triggerEmergencyDrill:()=>window.triggerEmergencyDrill?.(),openDiagnosticsModal:()=>window.openDiagnosticsModal?.(),switchLoginTab:e=>window.switchLoginTab?.(e.dataset.actionArg),historyNextPage:()=>window.historyNextPage?.(),historyPrevPage:()=>window.historyPrevPage?.(),handleOAuthSignIn:e=>window.handleOAuthSignIn?.(e.dataset.actionArg),retryAuthConnection:()=>window.retryAuthConnection?.(),reloadPage:()=>window.location.reload(),signOut:()=>window.signOut?.(),toggleUserDropdown:(e,t)=>window.toggleUserDropdown?.(t),showLoginModal:e=>window.showLoginModal?.(e.dataset.actionArg),closeFacilityModal:()=>window.closeFacilityModal?.(),clearFacilityAddressInput:()=>window.clearFacilityAddressInput?.(),closeAlertDetailModal:()=>window.closeAlertDetailModal?.(),copyAlertSitRep:e=>window.copyAlertSitRep?.(e.dataset.actionArg),toggleRecentResolutions:()=>window.toggleRecentResolutions?.(),copySitRep:()=>window.copySitRep?.(),toggleSitRepMenu:(e,t)=>window.toggleSitRepMenu?.(t),emailSitRep:()=>window.emailSitRep?.(),closeSitRepModal:()=>window.closeSitRepModal?.(),submitSitRepEmail:()=>window.submitSitRepEmail?.(),closeAddGroupModal:()=>window.closeAddGroupModal?.(),closeDiagnosticsModal:()=>window.closeDiagnosticsModal?.(),filterDiagLogs:e=>window.filterDiagLogs?.(e.dataset.actionArg,e),copyDiagnosticsLogs:()=>window.copyDiagnosticsLogs?.(),clearDiagnosticsLogs:()=>window.clearDiagnosticsLogs?.(),downloadFailedImportRowsCsv:()=>window.downloadFailedImportRowsCsv?.(),closeImportProgressModal:()=>window.closeImportProgressModal?.(),closeCsvImportPreviewModal:()=>window.closeCsvImportPreviewModal?.(),confirmCsvImport:()=>window.confirmCsvImport?.(),closeFeedDiagnosticsModal:()=>window.closeFeedDiagnosticsModal?.(),closeZoneDetailModal:()=>window.closeZoneDetailModal?.(),closeExportSettingsModal:()=>window.closeExportSettingsModal?.(),exportAllSystemData:()=>window.exportAllSystemData?.(),openZoneCodeDetail:(e,t)=>window.openZoneCodeDetail?.(t,e.dataset.actionArg,e.dataset.actionArg2,e.dataset.actionArg3),editFacility:e=>window.editFacility?.(e.dataset.actionArg),deleteFacility:e=>window.deleteFacility?.(e.dataset.actionArg),selectAddressSuggestion:e=>window.selectAddressSuggestion?.(Number(e.dataset.actionArg)),copyZoneCodeToClipboard:e=>window.copyZoneCodeToClipboard?.(e.dataset.actionArg),toggleUserRootCollapse:e=>window.toggleUserRootCollapse?.(e.dataset.actionArg),toggleGroupSilence:e=>window.toggleGroupSilence?.(e.dataset.actionArg,pe(e.dataset.actionArg2)),toggleGroupMenu:(e,t)=>window.toggleGroupMenu?.(t,e.dataset.actionArg),openAddFacilityToGroup:e=>window.openAddFacilityToGroup?.(e.dataset.actionArg),moveGroupToRoot:e=>window.moveGroupToRoot?.(e.dataset.actionArg),renameGroupPrompt:e=>window.renameGroupPrompt?.(e.dataset.actionArg,e.dataset.actionArg2),deleteGroupPrompt:e=>window.deleteGroupPrompt?.(e.dataset.actionArg,e.dataset.actionArg2),toggleOtherUsersSection:()=>window.toggleOtherUsersSection?.(),revokeInvite:e=>window.revokeInvite?.(e.dataset.actionArg),approveUser:e=>window.approveUser?.(e.dataset.actionArg,e.dataset.actionArg2),deleteUser:e=>window.deleteUser?.(e.dataset.actionArg),disableUser:e=>window.disableUser?.(e.dataset.actionArg),s4DiscardAll:()=>window.s4DiscardAll?.(),s4SaveAll:()=>window.s4SaveAll?.(),s4RetryLoadSlice:e=>window.s4RetryLoadSlice?.(e.dataset.actionArg),s4OpenUsersAccessPolicy:()=>window.s4OpenUsersAccessPolicy?.(),s4SwitchTab:e=>window.s4SwitchTab?.(e.dataset.actionArg),s4SwitchTabAndOpenLevels:()=>{window.s4SwitchTab?.("alerts"),window.s4ToggleLevelEditor?.(!0)},s4PreviewTone:e=>window.s4PreviewTone?.(e.dataset.actionArg),s4ToggleExpandFeed:e=>window.s4ToggleExpandFeed?.(e.dataset.actionArg),s4ToggleAllFeeds:()=>window.s4ToggleAllFeeds?.(),s4ToggleLevelEditor:()=>window.s4ToggleLevelEditor?.(),s4SetFilter:e=>window.s4SetFilter?.(e.dataset.actionArg),s4SetSnooze:e=>window.s4SetSnooze?.(Number(e.dataset.actionArg)),s4TestContactMethod:e=>window.s4TestContactMethod?.(e.dataset.actionArg),s4SaveSecret:e=>window.s4SaveSecret?.(e.dataset.actionArg,e.dataset.actionArg2,e.dataset.actionArg3),s4SaveSesSecrets:()=>window.s4SaveSesSecrets?.(),s4ClearSecret:e=>window.s4ClearSecret?.(e.dataset.actionArg,e.dataset.actionArg2),s4TestAdminFeed:e=>window.s4TestAdminFeed?.(e.dataset.actionArg),s4ToggleAdminFeedConfig:e=>window.s4ToggleAdminFeedConfig?.(e.dataset.actionArg),s4TestDispatcher:e=>window.s4TestDispatcher?.(e.dataset.actionArg),s4ToggleDispatcherConfig:e=>window.s4ToggleDispatcherConfig?.(e.dataset.actionArg),focusAlert:e=>window.focusAlert?.(e.dataset.actionArg),focusAlertFromDetailModal:e=>window.focusAlertFromDetailModal?.(e.dataset.actionArg),showAlertDetailModal:e=>window.showAlertDetailModal?.(e.dataset.actionArg),focusTropicalSystem:e=>window.focusTropicalSystem?.(e.dataset.actionArg,Number(e.dataset.actionArg2),Number(e.dataset.actionArg3)),toggleTropicalDesc:e=>window.toggleTropicalDesc?.(e.dataset.actionArg),selectMapTopSearchResult:e=>window.selectMapTopSearchResult?.(Number(e.dataset.actionArg)),openFacilityModalFromMapPin:()=>window.openFacilityModalFromMapPin?.(),reloadLeafletMapEngine:()=>window.reloadLeafletMapEngine?.(),toggleFacilityDrawer:e=>window.toggleFacilityDrawer?.(e.dataset.actionArg),selectBasemap:e=>window.selectBasemap?.(e.dataset.actionArg),resetMapAlertFiltersToSettings:()=>window.resetMapAlertFiltersToSettings?.(),setAllMapAlertTypesForProvider:e=>window.setAllMapAlertTypesForProvider?.(e.dataset.actionArg,pe(e.dataset.actionArg2)),toggleRadarAnimation:()=>window.toggleRadarAnimation?.(),retryAnimatedRadar:()=>window.retryAnimatedRadar?.(),openAlertFiltersForProvider:e=>window.openAlertFiltersForProvider?.(e.dataset.actionArg,e),refreshThermalHotspotsInView:()=>{window.isLayerActive?.("thermalHotspots")?window.loadAndRenderMapThermalHotspots?.(!0):window.toggleMapLayer?.("thermalHotspots",!0)},refreshRiversInView:()=>{window.isLayerActive?.("rivers")?window.loadAndRenderMapRivers?.(!0):window.toggleMapLayer?.("rivers",!0)},refreshTidesInView:()=>{window.isLayerActive?.("tides")?window.loadAndRenderMapTides?.(!0):window.toggleMapLayer?.("tides",!0)},toggleDockFlyout:e=>window.toggleDockFlyout?.(e.dataset.actionArg,e),hideFlyouts:()=>window.hideFlyouts?.(),closeDockFlyout:()=>window.closeDockFlyout?.(),toggleMapLayer:e=>{e.dataset.actionArg2!==void 0?window.toggleMapLayer?.(e.dataset.actionArg,pe(e.dataset.actionArg2)):window.toggleMapLayer?.(e.dataset.actionArg)},toggleMobileLayerSheet:e=>window.toggleMobileLayerSheet?.(pe(e.dataset.actionArg)),addFlightFilterChip:e=>window.addFlightFilterChip?.(e.dataset.actionArg,e.dataset.actionArg2),toggleFlightBoxCollapse:()=>window.toggleFlightBoxCollapse?.(),fetchLiveFlights:()=>window.fetchLiveFlights?.(),removeFlightFilterChip:e=>window.removeFlightFilterChip?.(e.dataset.actionArg),focusFlightOnMap:e=>window.focusFlightOnMap?.(e.dataset.actionArg),resetFlightFilters:()=>{window.clearAllFlightChips?.(),window.setFlightTextFilter?.("")},toggleFlightAutoRefresh:e=>{e.dataset.actionArg!==void 0?window.toggleFlightAutoRefresh?.(pe(e.dataset.actionArg)):window.toggleFlightAutoRefresh?.()},toggleFlightSettingsTray:()=>window.toggleFlightSettingsTray?.(),addFlightFilterFromInput:()=>window.addFlightFilterFromInput?.(),toggleFlightMatchMode:()=>window.toggleFlightMatchMode?.(),clearAllFlightChips:()=>window.clearAllFlightChips?.(),addFlightTextFilterAsChip:()=>window.addFlightTextFilterAsChip?.(),toggleFlightEmergencyFilter:()=>window.toggleFlightEmergencyFilter?.(),toggleFlightMilitaryFilter:()=>window.toggleFlightMilitaryFilter?.(),toggleFlightAirborneFilter:()=>window.toggleFlightAirborneFilter?.(),toggleFlightGroundFilter:()=>window.toggleFlightGroundFilter?.()},xt={toggleShowGroupFacilities:e=>window.toggleShowGroupFacilities?.(e.checked),onHistoryFilterChange:()=>window.onHistoryFilterChange?.(),importCsv:(e,t)=>window.importCsv?.(t),toggleSelectAllFacilities:e=>window.toggleSelectAllFacilities?.(e.checked),updateSelectedFacilitiesCount:()=>window.updateSelectedFacilitiesCount?.(),toggleDomainFieldVisibility:()=>window.toggleDomainFieldVisibility?.(),s4UpdateContactFieldChecked:e=>window.s4UpdateContactField?.(e.dataset.actionArg,e.dataset.actionArg2,e.checked),s4UpdateContactFieldValue:e=>window.s4UpdateContactField?.(e.dataset.actionArg,e.dataset.actionArg2,e.value),s4ToggleContactLevel:e=>window.s4ToggleContactLevel?.(e.dataset.actionArg,e.dataset.actionArg2,e.checked),s4UpdateAdminFeedFieldValue:e=>window.s4UpdateAdminFeedField?.(e.dataset.actionArg,e.value),s4UpdateAdminFeedFieldNumber:e=>window.s4UpdateAdminFeedField?.(e.dataset.actionArg,Number(e.value)),s4UpdateAdminFeedFieldChecked:e=>window.s4UpdateAdminFeedField?.(e.dataset.actionArg,e.checked),s4ToggleAdminFeed:e=>window.s4ToggleAdminFeed?.(e.dataset.actionArg,e.checked),s4UpdateTierFieldValue:e=>window.s4UpdateTierField?.(e.dataset.actionArg,e.dataset.actionArg2,e.value),s4UpdateTierFieldChecked:e=>window.s4UpdateTierField?.(e.dataset.actionArg,e.dataset.actionArg2,e.checked),s4UpdateThresholdChecked:e=>window.s4UpdateThreshold?.(e.dataset.actionArg,e.checked),s4UpdateThresholdAuto:e=>window.s4UpdateThreshold?.(e.dataset.actionArg,bt(e.value)),s4UpdateThresholdNumber:e=>window.s4UpdateThreshold?.(e.dataset.actionArg,Number(e.value)),s4UpdateLifecycleRule:e=>window.s4UpdateLifecycleRule?.(e.dataset.actionArg,e.dataset.actionArg2,e.checked),s4SetEventOverride:e=>window.s4SetEventOverride?.(e.dataset.actionArg,e.value),s4ToggleUserFeed:e=>window.s4ToggleUserFeed?.(e.dataset.actionArg,e.checked),s4SetFeedDefaultLevel:e=>window.s4SetFeedDefaultLevel?.(e.dataset.actionArg,e.value),s4SetCategoryDefaultLevel:e=>window.s4SetCategoryDefaultLevel?.(e.dataset.actionArg,e.value),s4ApplyPosturePreset:e=>window.s4ApplyPosturePreset?.(e.value),s4UpdateSimpleFieldChecked:e=>window.s4UpdateSimpleField?.(e.dataset.actionArg,e.checked),s4UpdateSimpleFieldValue:e=>window.s4UpdateSimpleField?.(e.dataset.actionArg,e.value),s4UpdateQuietHoursChecked:e=>window.s4UpdateQuietHours?.(e.dataset.actionArg,e.checked),s4UpdateQuietHoursValue:e=>window.s4UpdateQuietHours?.(e.dataset.actionArg,e.value),s4ToggleQuietBypass:e=>window.s4ToggleQuietBypass?.(e.dataset.actionArg,e.checked),s4UpdateAllClearValue:e=>window.s4UpdateAllClear?.(e.dataset.actionArg,e.value),s4UpdateAllClearPerLevel:e=>window.s4UpdateAllClearPerLevel?.(e.dataset.actionArg,e.value),s4UpdateDispatcherFieldChecked:e=>window.s4UpdateDispatcherField?.(e.dataset.actionArg,e.checked),s4UpdateDispatcherFieldValue:e=>window.s4UpdateDispatcherField?.(e.dataset.actionArg,e.value),s4UpdateDispatcherFieldNumber:e=>window.s4UpdateDispatcherField?.(e.dataset.actionArg,Number(e.value)),setMapAlertThreshold:e=>window.setMapAlertThreshold?.(e.dataset.actionArg,e.value),toggleMapAlertType:e=>window.toggleMapAlertType?.(e.dataset.actionArg,e.dataset.actionArg2,e.checked),toggleMapLayerChecked:e=>window.toggleMapLayer?.(e.dataset.actionArg,e.checked),toggleTropicalPast:e=>window.toggleTropicalPast?.(e.checked),toggleSpotlightMask:e=>window.toggleSpotlightMask?.(e.checked),setThermalHotspotsHours:e=>window.setThermalHotspotsHours?.(e.value),togglePastTornadoesFilter:e=>window.togglePastTornadoesFilter?.(e.dataset.actionArg,e.checked),toggleFlightShowAll:e=>window.toggleFlightShowAll?.(e.checked),toggleFlightAutoRefreshChecked:e=>window.toggleFlightAutoRefresh?.(e.checked),setFlightSort:e=>window.setFlightSort?.(e.value),setAlertFacilityFilter:e=>window.setAlertFacilityFilter?.(e.value)},At={handleMapTopSearchInput:e=>window.handleMapTopSearchInput?.(e.value),s4UpdateTierFieldNumber:e=>window.s4UpdateTierField?.(e.dataset.actionArg,e.dataset.actionArg2,Number(e.value)),s4SetSearch:e=>window.s4SetSearch?.(e.value),filterMapAlertTypeList:e=>window.filterMapAlertTypeList?.(e.value),onRadarTimeSlider:e=>window.onRadarTimeSlider?.(e.value),setRadarOpacity:e=>window.setRadarOpacity?.(e.value),setTropicalPastDays:e=>window.setTropicalPastDays?.(e.value),setFacilityDotRadius:e=>window.setFacilityDotRadius?.(e.value),setFacilityRadius:e=>window.setFacilityRadius?.(e.value),setSpotlightOpacity:e=>window.setSpotlightOpacity?.(e.value),setMapEarthquakeMinMag:e=>window.setMapEarthquakeMinMag?.(e.value),setPastTornadoesHours:e=>window.setPastTornadoesHours?.(e.value),setFlightRadius:e=>window.setFlightRadius?.(e.value),setFlightTextFilter:e=>window.setFlightTextFilter?.(e.value),setAlertSearchQuery:e=>window.setAlertSearchQuery?.(e.value)},Lt={},kt={createAdminInvite:(e,t)=>window.createAdminInvite?.(t),submitAuthToken:(e,t)=>window.submitAuthToken?.(t),submitAdminKey:(e,t)=>window.submitAdminKey?.(t),addFacility:(e,t)=>window.addFacility?.(t),submitAddGroupModal:(e,t)=>window.submitAddGroupModal?.(t)},Tt={handleMapTopSearchKeydown:(e,t)=>window.handleMapTopSearchKeydown?.(t),flightMultiInputKeydown:(e,t)=>{t.key==="Enter"&&window.addFlightFilterFromInput?.()},flightTextFilterKeydown:(e,t)=>{t.key==="Enter"&&window.addFlightTextFilterAsChip?.()}},Mt={handleMapTopSearchFocus:()=>window.handleMapTopSearchFocus?.()},St={showZoneBadgeHover:(e,t)=>window.showZoneBadgeHover?.(t,e.dataset.hoverArg,e.dataset.hoverArg2,e.dataset.hoverArg3),highlightHazardGeometry:e=>window.highlightHazardGeometry?.(e.dataset.hoverArg)},Ft={hideZoneBadgeHover:()=>window.hideZoneBadgeHover?.(),unhighlightHazardGeometry:()=>window.unhighlightHazardGeometry?.()},It={onFacilityDragStart:(e,t)=>window.onFacilityDragStart?.(t,e.dataset.dragArg),onGroupDragStart:(e,t)=>window.onGroupDragStart?.(t,e.dataset.dragArg)},Rt={onGroupDragOver:(e,t)=>window.onGroupDragOver?.(t)},Et={onGroupDragLeave:(e,t)=>window.onGroupDragLeave?.(t)},Ct={onGroupDrop:(e,t)=>window.onGroupDrop?.(t,e.dataset.dropArg)},$t={onTouchDragStart:(e,t)=>window.onTouchDragStart?.(t,e.dataset.touchArg,e.dataset.touchArg2),highlightHazardGeometry:e=>window.highlightHazardGeometry?.(e.dataset.hoverArg||e.dataset.touchArg)},Dt={onTouchDragEnd:(e,t)=>window.onTouchDragEnd?.(t)};function E(e,t,o){return t?o?!0:typeof e.contains=="function"?e.contains(t):!0:!1}function Xe(e,t,{isDocument:o=!1}={}){!e||typeof e.addEventListener!="function"||Qe.has(e)||(Qe.add(e),e.addEventListener("click",i=>{if(R(i))return;let n=i.target?.closest?.("[data-click-action]"),r=E(e,n,o)?n:null,s=i.target?.closest?.("[data-stop-propagation]"),l=E(e,s,o)?s:null;if(l&&(!r||r.contains(l)&&l!==r)){I(i);return}if(!r)return;I(i),r.dataset.stopPropagation==="true"&&i.stopPropagation();let d=vt[r.dataset.clickAction];typeof d=="function"&&d(r,i,t)}),e.addEventListener("change",i=>{if(R(i))return;let n=i.target?.closest?.("[data-change-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i),r.dataset.stopPropagation==="true"&&i.stopPropagation();let s=xt[r.dataset.changeAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("input",i=>{if(R(i))return;let n=i.target?.closest?.("[data-input-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=At[r.dataset.inputAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("submit",i=>{if(R(i))return;let n=i.target?.closest?.("form[data-submit-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=kt[r.dataset.submitAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("keydown",i=>{if(R(i))return;let n=i.target?.closest?.("[data-keydown-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=Tt[r.dataset.keydownAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("blur",i=>{if(R(i))return;let n=i.target;if(!n||typeof n.matches!="function"||!n.matches("[data-blur-action]")||!E(e,n,o))return;I(i);let r=Lt[n.dataset.blurAction];typeof r=="function"&&r(n,i,t)},!0),e.addEventListener("focus",i=>{if(R(i))return;let n=i.target;if(!n||typeof n.matches!="function"||!n.matches("[data-focus-action]")||!E(e,n,o))return;I(i);let r=Mt[n.dataset.focusAction];typeof r=="function"&&r(n,i,t)},!0),e.addEventListener("mouseenter",i=>{if(R(i))return;let n=i.target;if(!n||typeof n.matches!="function"||!n.matches("[data-mouseenter-action]")||!E(e,n,o))return;I(i);let r=St[n.dataset.mouseenterAction];typeof r=="function"&&r(n,i,t)},!0),e.addEventListener("mouseleave",i=>{if(R(i))return;let n=i.target;if(!n||typeof n.matches!="function"||!n.matches("[data-mouseleave-action]")||!E(e,n,o))return;I(i);let r=Ft[n.dataset.mouseleaveAction];typeof r=="function"&&r(n,i,t)},!0),e.addEventListener("dragstart",i=>{if(R(i))return;let n=i.target?.closest?.("[data-dragstart-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=It[r.dataset.dragstartAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("dragover",i=>{if(R(i))return;let n=i.target?.closest?.("[data-dragover-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=Rt[r.dataset.dragoverAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("dragleave",i=>{if(R(i))return;let n=i.target?.closest?.("[data-dragleave-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=Et[r.dataset.dragleaveAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("drop",i=>{if(R(i))return;let n=i.target?.closest?.("[data-drop-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=Ct[r.dataset.dropAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("touchstart",i=>{if(R(i))return;let n=i.target?.closest?.("[data-touchstart-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=$t[r.dataset.touchstartAction];typeof s=="function"&&s(r,i,t)}),e.addEventListener("touchend",i=>{if(R(i))return;let n=i.target?.closest?.("[data-touchend-action]"),r=E(e,n,o)?n:null;if(!r)return;I(i);let s=Dt[r.dataset.touchendAction];typeof s=="function"&&s(r,i,t)}),o&&e.addEventListener("error",i=>{if(R(i))return;let n=i.target;if(!n||typeof n.matches!="function"||!n.matches("img[data-avatar-fallback]"))return;I(i);let r=t.createElement("span");r.className="user-avatar-icon",r.textContent="\u{1F464}",n.replaceWith(r)},!0))}function te(e,t=e?.ownerDocument||(typeof document<"u"?document:null)){Xe(e,t,{isDocument:!1})}function Ra(e=document){Xe(e,e,{isDocument:!0})}var Le=new Set,ue=!1,_=null;function et(){return typeof document<"u"&&!!document.hidden}function De(){let e=!et();for(let t of Array.from(Le))t.sync({fromVisibilityResume:e})}function Pt(){typeof document>"u"||typeof document.addEventListener!="function"||ue&&_===document||(ue&&_&&typeof _.removeEventListener=="function"&&_.removeEventListener("visibilitychange",De),document.addEventListener("visibilitychange",De),ue=!0,_=document)}function Ot(){Le.size>0||(ue&&_&&typeof _.removeEventListener=="function"&&_.removeEventListener("visibilitychange",De),ue=!1,_=null)}function Pe(e,t,o={}){let{shouldRun:i=()=>!0,pauseWhenHidden:n=!0,runOnResumeIfStale:r=!0,runImmediatelyOnResume:s=!1,immediate:l=!1,onTimerChange:d=null,now:f=()=>Date.now()}=o,p=!1,c=null,y=!1,v=0;function b(w){c=w,typeof d=="function"&&d(c)}function M(){c!==null&&(clearInterval(c),b(null))}function x(){if(!p||n&&et())return!1;try{return!!i()}catch{return!1}}function S(){if(!x()||y)return null;y=!0,v=f();try{let w=e();if(w&&typeof w.then=="function"){let A=Promise.resolve(w).finally(()=>{y=!1});return A.catch(()=>{}),A}return y=!1,w}catch{return y=!1,null}}function h(){if(c!==null)return;let w=setInterval(()=>{if(!x()){M();return}S()},t);b(w)}let g={start(){return p||(p=!0,v=f(),Le.add(g),Pt(),l&&x()&&S()),g.sync(),g},stop(){return p=!1,M(),Le.delete(g),Ot(),g},sync({fromVisibilityResume:w=!1}={}){if(!p||!x())return M(),g;if(c===null){let k=f()-v>=t;(w&&s||r&&k)&&S(),h()}return g},markRun(){return v=f(),g},isActive(){return p},isRunning(){return c!==null},isInFlight(){return y},getTimerId(){return c}};return g}var ke=new Map,Te=!1,Nt="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",Ht="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";function z(e,{label:t="Map Layer",statusText:o="Unavailable",severity:i="error",onRetry:n=null,secondaryAction:r=null}={}){e&&(ke.set(e,{key:e,label:String(t),statusText:String(o),severity:i==="warning"?"warning":"error",onRetry:typeof n=="function"?n:null,secondaryAction:r&&typeof r.onClick=="function"?{label:String(r.label||"Action"),onClick:r.onClick}:null,updatedAt:Date.now()}),fe())}function G(e){e&&ke.delete(e)&&fe()}function tt(){Te=!Te,fe()}function fe(){if(typeof document>"u")return;let e=document.getElementById("map-container"),t=document.getElementById("map-resilience-bar");if(!t&&e&&(t=document.createElement("div"),t.id="map-resilience-bar",t.className="map-resilience-bar",typeof t.setAttribute=="function"&&(t.setAttribute("role","region"),t.setAttribute("aria-label","Map layer status")),e.appendChild(t)),!t)return;let o=document.getElementById("map-engine-unavailable-banner");if(ke.size===0||o){t.style.display="none",t.innerHTML="";return}t.style.display="flex",t.classList.toggle("collapsed",Te);let i=Array.from(ke.values()),n=i.length;if(Te){t.innerHTML="";let l=document.createElement("button");l.type="button",l.className="map-resilience-collapsed-pill",l.textContent=`\u26A0 ${n} Map ${n===1?"Issue":"Issues"} \u25BE`,typeof l.addEventListener=="function"&&l.addEventListener("click",d=>{d.preventDefault(),d.stopPropagation(),tt()}),t.appendChild(l);return}t.innerHTML="";let r=document.createElement("div");r.className="map-resilience-chips";for(let l of i){let d=document.createElement("div");d.className=`map-resilience-chip ${l.severity}`,typeof d.setAttribute=="function"&&d.setAttribute("data-layer-key",l.key);let f=document.createElement("span");f.className="map-resilience-dot",typeof f.setAttribute=="function"&&f.setAttribute("aria-hidden","true"),d.appendChild(f);let p=document.createElement("span");if(p.className="map-resilience-text",p.textContent=`${l.label}: ${l.statusText}`,d.appendChild(p),l.onRetry){let c=document.createElement("button");c.type="button",c.className="map-resilience-btn",c.textContent="Retry",typeof c.addEventListener=="function"&&c.addEventListener("click",y=>{y.preventDefault(),y.stopPropagation(),c.disabled=!0,c.textContent="Retrying...",Promise.resolve(l.onRetry()).finally(()=>{c.isConnected&&(c.disabled=!1,c.textContent="Retry")})}),d.appendChild(c)}if(l.secondaryAction){let c=document.createElement("button");c.type="button",c.className="map-resilience-btn",c.textContent=l.secondaryAction.label,typeof c.addEventListener=="function"&&c.addEventListener("click",y=>{y.preventDefault(),y.stopPropagation(),l.secondaryAction.onClick()}),d.appendChild(c)}r.appendChild(d)}t.appendChild(r);let s=document.createElement("button");s.type="button",s.className="map-resilience-collapse-btn",s.title="Collapse status bar",s.textContent="\u25B4",typeof s.setAttribute=="function"&&s.setAttribute("aria-label","Collapse map resilience status bar"),typeof s.addEventListener=="function"&&s.addEventListener("click",l=>{l.preventDefault(),l.stopPropagation(),tt()}),t.appendChild(s)}function Se({threshold:e=3,windowMs:t=4e3,isActive:o=()=>!0,now:i=()=>Date.now(),onDegraded:n=()=>{},onRecovered:r=()=>{}}={}){let s=[],l=!1,d=0,f=0,p=h=>{let g=h-t;s=s.filter(w=>w>=g)},c=()=>{d=0,f=0},y=()=>{o()&&(f+=1)},v=()=>{if(!o())return;let h=i();d+=1,s.push(h),p(h),s.length>=e&&(l=!0,n(s.length))},b=()=>{o()&&l&&d===0&&f>0&&(l=!1,s=[],r())};return{attach:h=>{!h||typeof h.on!="function"||(h.on("loading",c),h.on("tileload",y),h.on("tileerror",v),h.on("load",b))},detach:h=>{!h||typeof h.off!="function"||(h.off("loading",c),h.off("tileload",y),h.off("tileerror",v),h.off("load",b))},reset:()=>{s=[],l=!1,d=0,f=0},isDegraded:()=>l,getRecentErrorCount:()=>(p(i()),s.length),handleLoading:c,handleTileLoad:y,handleTileError:v,handleLoad:b}}function Me(e=""){if(typeof document>"u")return null;let t=document.getElementById("map-container");if(!t)return null;let o=document.getElementById("map-engine-unavailable-banner");o||(o=document.createElement("div"),o.id="map-engine-unavailable-banner",o.className="map-engine-unavailable-banner",typeof o.setAttribute=="function"&&o.setAttribute("role","alert"),t.appendChild(o));let i=e?u(e):"The Leaflet mapping engine could not be loaded from the CDN. Active hazard alerts remain available in the sidebar.";return o.innerHTML=`
    <div class="map-engine-unavailable-card">
      <div class="map-engine-unavailable-badge">Map Engine Unavailable</div>
      <h3 class="map-engine-unavailable-title">Interactive Command Map Offline</h3>
      <p class="map-engine-unavailable-message">${i}</p>
      <div class="map-engine-unavailable-actions">
        <button type="button" id="btn-reload-map-engine" class="btn-primary map-engine-reload-btn" data-click-action="reloadLeafletMapEngine">Reload Map</button>
      </div>
    </div>
  `,fe(),o}function Oe(){if(typeof document>"u")return;let e=document.getElementById("map-engine-unavailable-banner");e&&e.remove(),fe()}function Pa(){if(typeof document>"u")return;let e=document.getElementById("btn-reload-map-engine");e&&(e.disabled=!0,e.textContent="Reloading Map...");let t=()=>{Oe(),typeof window<"u"&&(window.__leafletLoadError=!1,typeof window.initMap=="function"&&window.initMap(),typeof window.loadFacilitiesOnMap=="function"&&window.loadFacilitiesOnMap(!1),typeof window.loadActiveAlerts=="function"&&window.loadActiveAlerts(!0))};if(typeof L<"u"){t();return}let o=document.createElement("script");o.src=Nt,o.integrity=Ht,o.crossOrigin="",o.onload=()=>{typeof L<"u"?(ce("info","MAP","Leaflet map engine reloaded successfully"),t()):Me("Leaflet script loaded but map engine did not initialize. Check network access to unpkg.com and retry.")},o.onerror=()=>{ce("error","MAP","Leaflet map engine reload failed"),Me("Still unable to reach unpkg.com for the Leaflet map library. Active hazard alerts remain available in the sidebar.")},document.head.appendChild(o)}var at=300*1e3,ye=null,ae=null,ie=null,oe=null,ge=null,J=new Map;function ot(){V?V.sync():(V=Pe(()=>rt(),at,{shouldRun:()=>a.radarEnabled!==!1,onTimerChange:e=>{a.radarRefreshInterval=e}}),V.start())}function Fe(){a.radarCountdownTimer&&(clearInterval(a.radarCountdownTimer),a.radarCountdownTimer=null)}function Bt(){Fe(),a.radarNextRetryAt&&(a.radarCountdownTimer=setInterval(()=>{if(a.radarMode==="animated"||!a.radarNextRetryAt){Fe();return}it()},1e3))}function Be(e=a.radarNextRetryAt,t=Date.now()){if(!e)return"";let o=Math.max(0,Math.ceil((e-t)/1e3)),i=Math.floor(o/60),n=o%60;return i>0?`${i}m ${String(n).padStart(2,"0")}s`:`${n}s`}function it(){if(typeof document>"u")return;let e=document.getElementById("radar-fallback-notice");if(!e)return;if(a.radarMode==="animated"){e.style.display="none";return}let t=Be(),o=t?` Retrying in ${t}.`:"";e.textContent=a.radarMode==="unavailable"?`Radar tile feeds unavailable.${o}`:`Animated RainViewer unavailable.${o}`,e.style.display="block"}function Ge(){ye&&ae&&ye.detach(ae),ye=null,ae=null}function Ne(e){if(!e)return;let t=a.layerGroups.radar;t&&typeof t.removeLayer=="function"?t.removeLayer(e):a.mapInstance&&typeof a.mapInstance.removeLayer=="function"&&a.mapInstance.removeLayer(e)}function Gt(e,t){if(oe&&oe!==t){Ie();return}let o=new Set((e||[]).map(i=>i?.path).filter(Boolean));for(let[i,n]of J.entries())o.has(i)||(ae===n&&Ge(),Ne(n),J.delete(i),a.radarLayer===n&&(a.radarLayer=null))}function Ie(){Ge();for(let e of J.values())Ne(e);J.clear(),a.radarLayer&&Ne(a.radarLayer),a.radarLayer=null,ie=null,oe=null}function nt(e,t){e&&(Ge(),ye=Se({threshold:3,windowMs:4e3,isActive:()=>a.radarLayer===e&&a.radarEnabled,onDegraded:o=>{if(t==="rainviewer"){He("RainViewer radar tiles failed");return}a.radarMode="unavailable",me(),z("radar",{label:"Radar Tiles",statusText:`${o} failed`,severity:"error",onRetry:()=>Ut()})},onRecovered:()=>{G("radar"),t==="iem"&&a.radarMode==="unavailable"&&(a.radarMode="static_fallback",me())}}),ye.attach(e),ae=e)}function me(){if(typeof document>"u")return;let e=a.radarMode==="animated"&&Array.isArray(a.radarFrames)&&a.radarFrames.length>0,t=a.radarMode==="static_fallback",o=a.radarMode==="unavailable",i=document.getElementById("radar-mode-badge");i&&(t?(i.textContent="Static Fallback (IEM)",i.className="radar-mode-badge static-fallback",i.style.display="inline-flex"):o?(i.textContent="Radar Unavailable",i.className="radar-mode-badge unavailable",i.style.display="inline-flex"):(i.textContent="",i.className="radar-mode-badge",i.style.display="none")),it();let n=document.getElementById("radar-playback-controls");n&&n?.classList&&typeof n.classList.toggle=="function"&&n.classList.toggle("radar-playback-disabled",!e);let r=document.getElementById("radar-play-btn");r&&(r.disabled=!e,e?(r.innerText=a.radarIsPlaying?"\u23F8":"\u25B6",r.title="Play/Pause"):(r.innerText="\u25B6",r.title="Playback unavailable in static fallback mode"));let s=document.getElementById("radar-time-slider");s&&(s.disabled=!e,e?(s.max=String(a.radarFrames.length-1),s.value=String(a.radarFrameIndex)):(s.max="0",s.value="0"));let l=document.getElementById("radar-timestamp");l&&!e&&(l.innerText=o?"UNAVAILABLE":"PAUSED (STATIC)");let d=document.getElementById("radar-retry-btn");d&&(d.style.display=e?"none":"block")}async function rt(){return ot(),ge||(ge=(async()=>{try{let e=await fetch("https://api.rainviewer.com/public/weather-maps.json");if(!e.ok)throw new Error(`RainViewer HTTP ${e.status}`);let t=await e.json(),o=t.host||"https://tilecache.rainviewer.com",i=Array.isArray(t?.radar?.past)?t.radar.past:[];return i.length===0?(He("RainViewer returned no radar frames"),!1):(ie!=="rainviewer"?Ie():Gt(i,o),a.radarHost=o,a.radarFrames=i,a.radarFrameIndex=i.length-1,a.radarMode="animated",a.radarNextRetryAt=null,Fe(),G("radar"),Ue(a.radarFrameIndex,o),me(),!0)}catch(e){return console.warn("RainViewer animated radar load fallback to IEM:",e?.message||e),He(e?.message||"RainViewer unavailable"),!1}finally{ge=null}})(),ge)}async function Ut(){let e=typeof document<"u"?document.getElementById("radar-retry-btn"):null;e&&(e.disabled=!0,e.textContent="Retrying...");try{return await rt()}finally{let t=typeof document<"u"?document.getElementById("radar-retry-btn"):null;t&&(t.disabled=!1,t.textContent="Retry Animated")}}function Ue(e,t=a.radarHost||"https://tilecache.rainviewer.com"){if(!a.radarFrames||a.radarFrames.length===0||!a.mapInstance||typeof L>"u")return;let o=a.radarFrames[e];if(!o)return;(ie!=="rainviewer"||oe&&oe!==t)&&Ie(),ie="rainviewer",oe=t;let i=a.layerGroups.radar,n=J.get(o.path);if(n)i&&typeof i.hasLayer=="function"&&!i.hasLayer(n)&&i.addLayer(n);else{let l=`${t}${o.path}/256/{z}/{x}/{y}/2/1_1.png`;n=L.tileLayer(l,{opacity:0,zIndex:200,maxNativeZoom:7,maxZoom:19,attribution:"Radar: RainViewer",fadeAnimation:!1}),J.set(o.path,n),i&&typeof i.addLayer=="function"?i.addLayer(n):a.radarEnabled&&n.addTo(a.mapInstance)}a.radarLayer&&a.radarLayer!==n&&typeof a.radarLayer.setOpacity=="function"&&a.radarLayer.setOpacity(0),a.radarLayer=n,typeof n.setOpacity=="function"&&n.setOpacity(a.radarOpacity),ae!==n&&nt(n,"rainviewer");let r=typeof document<"u"?document.getElementById("radar-time-slider"):null;r&&(r.disabled=!1,r.max=String(a.radarFrames.length-1),r.value=String(e));let s=typeof document<"u"?document.getElementById("radar-timestamp"):null;if(s){let l=new Date(o.time*1e3),d=e===a.radarFrames.length-1;s.innerText=`${d?"Live: ":"Loop: "}${l.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}`}}function He(){if(F&&(F.stop(),F=null),a.radarAnimationTimer&&(clearInterval(a.radarAnimationTimer),a.radarAnimationTimer=null),a.radarIsPlaying=!1,a.radarFrames=[],a.radarFrameIndex=0,a.radarMode="static_fallback",a.radarNextRetryAt=Date.now()+at,ot(),Bt(),typeof L<"u"&&ie!=="iem"){Ie(),a.radarLayer=L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png",{format:"image/png",transparent:!0,opacity:a.radarOpacity,attribution:"NOAA NEXRAD / IEM",zIndex:200,maxZoom:19}),ie="iem",nt(a.radarLayer,"iem");let e=a.layerGroups.radar;e?e.addLayer(a.radarLayer):a.radarEnabled&&a.mapInstance&&a.radarLayer.addTo(a.mapInstance)}me()}function _t(){let e=typeof document<"u"?document.getElementById("radar-play-btn"):null;if(a.radarMode!=="animated"||!a.radarFrames||a.radarFrames.length===0){F&&(F.stop(),F=null),a.radarIsPlaying&&(a.radarIsPlaying=!1,a.radarAnimationTimer&&(clearInterval(a.radarAnimationTimer),a.radarAnimationTimer=null)),me();return}a.radarIsPlaying?(a.radarIsPlaying=!1,F&&(F.stop(),F=null),a.radarAnimationTimer&&(clearInterval(a.radarAnimationTimer),a.radarAnimationTimer=null),e&&(e.innerText="\u25B6")):(a.radarIsPlaying=!0,e&&(e.innerText="\u23F8"),F&&F.stop(),F=Pe(()=>{a.radarFrameIndex=(a.radarFrameIndex+1)%a.radarFrames.length,Ue(a.radarFrameIndex)},700,{shouldRun:()=>!!(a.radarEnabled&&a.radarIsPlaying&&a.radarMode==="animated"),onTimerChange:t=>{a.radarAnimationTimer=t}}),F.start())}function Ga(e){if(a.radarMode!=="animated"||!a.radarFrames||a.radarFrames.length===0)return;let t=Number(e);a.radarFrameIndex=t,a.radarIsPlaying&&_t(),Ue(t)}function Ua(e){let t=Number(e);a.radarOpacity=t/100;for(let o of J.values())o!==a.radarLayer&&typeof o.setOpacity=="function"&&o.setOpacity(0);if(a.radarLayer&&typeof a.radarLayer.setOpacity=="function"&&a.radarLayer.setOpacity(a.radarOpacity),typeof document<"u"){let o=document.getElementById("radar-opacity-val");o&&(o.innerText=`${t}%`);let i=document.getElementById("radar-opacity-slider");i&&(i.value=String(t))}_e(),typeof window<"u"&&typeof window.saveUserMapSettings=="function"&&window.saveUserMapSettings()}var V=null,F=null;function _e(){V&&V.sync(),F&&F.sync()}function _a(){if(V&&(V.stop(),V=null),F&&(F.stop(),F=null),Fe(),a.radarIsPlaying=!1,typeof document<"u"){let e=document.getElementById("radar-play-btn");e&&(e.innerText="\u25B6")}}var st=[24,48,168],zt=350,we={buoys:null,rivers:null,tides:null,thermalHotspots:null},he=null;function Vt(e=a.mapInstance){if(!e||typeof e.getBounds!="function")return null;let t=e.getBounds();if(!t||typeof t.getWest!="function")return null;let o=Number(t.getWest()),i=Number(t.getSouth()),n=Number(t.getEast()),r=Number(t.getNorth());if(![o,i,n,r].every(Number.isFinite))return null;let s=Math.max(-180,Math.min(180,o)),l=Math.max(-180,Math.min(180,n)),d=Math.max(-90,Math.min(90,i)),f=Math.max(-90,Math.min(90,r));return l<=s||f<=d?null:`${s.toFixed(4)},${d.toFixed(4)},${l.toFixed(4)},${f.toFixed(4)}`}function ze(e){return e==="buoys"?a.layerGroups?.buoy||null:e==="rivers"?a.layerGroups?.river||null:e==="tides"?a.layerGroups?.tides||null:e==="thermalHotspots"&&a.layerGroups?.thermalHotspots||null}function O(e){let t=ze(e);return!a.mapInstance||!t||typeof a.mapInstance.hasLayer!="function"?!1:!!a.mapInstance.hasLayer(t)}function lt(e){let t=we[e];if(t){try{t.abort()}catch{}we[e]=null}}function qt(e){if(lt(e),typeof AbortController=="function"){let t=new AbortController;return we[e]=t,t}return null}function W(e,t){if(typeof document>"u")return;let o=document.getElementById(e);o&&(o.textContent=t)}function Wt(e){return e===168?"7d":`${e}h`}function Zt(e){if(!Number.isFinite(e))return null;let t=["N","NE","E","SE","S","SW","W","NW"],o=Math.round((e%360+360)%360/45)%8;return`${t[o]} (${Math.round(e)}\xB0)`}function jt(e){return Number.isFinite(e)?e>=12?"#f97316":e>=6?"#facc15":"#22d3ee":"#22d3ee"}function Yt(e){return Number.isFinite(e)?e>=25?"#f97316":e>=15?"#facc15":"#38bdf8":"#38bdf8"}function Jt(e){let t=Number.isFinite(e)?e:0;return t>=100?{color:"#dc2626",fillColor:"#ef4444",radius:8}:t>=35?{color:"#ea580c",fillColor:"#f97316",radius:6.5}:t>=10?{color:"#d97706",fillColor:"#fb923c",radius:5.5}:{color:"#ca8a04",fillColor:"#facc15",radius:4.5}}function Qt(e){let t=u(e.stationId||"Unknown"),o=Number.isFinite(e.waveHeightFt)?`${u(e.waveHeightFt.toFixed(1))} ft${Number.isFinite(e.dominantWavePeriodSec)?` @ ${u(Math.round(e.dominantWavePeriodSec))}s`:""}`:"N/A",i="N/A";if(Number.isFinite(e.windSpeedKts)||Number.isFinite(e.windSpeedMph)){let f=[],p=Zt(e.windDirDeg);p&&f.push(p),Number.isFinite(e.windSpeedKts)?f.push(`${e.windSpeedKts.toFixed(1)} kt`):Number.isFinite(e.windSpeedMph)&&f.push(`${e.windSpeedMph.toFixed(1)} mph`),Number.isFinite(e.windGustKts)&&f.push(`gust ${e.windGustKts.toFixed(1)} kt`),i=u(f.join(" "))}let n=Number.isFinite(e.waterTempF)?`${u(e.waterTempF.toFixed(1))}\xB0F${Number.isFinite(e.waterTempC)?` (${u(e.waterTempC.toFixed(1))}\xB0C)`:""}`:"N/A",r=Number.isFinite(e.airTempF)?`${u(e.airTempF.toFixed(1))}\xB0F`:null,s=Number.isFinite(e.pressureMb)?`${u(e.pressureMb.toFixed(1))} mb`:null,l=e.observedAt?u(de(e.observedAt)):"Unknown",d=xe(e.ndbcUrl);return`
    <div style="min-width: 210px; font-size: 11.5px; line-height: 1.45; color: #e2e8f0;">
      <div style="font-weight: 700; color: #22d3ee; margin-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">
        \u2693 NDBC Buoy ${t}
      </div>
      <div style="display: grid; grid-template-columns: auto 1fr; gap: 3px 10px;">
        <span style="color: #94a3b8;">Wave Height:</span><strong>${o}</strong>
        <span style="color: #94a3b8;">Wind:</span><strong>${i}</strong>
        <span style="color: #94a3b8;">Water Temp:</span><strong>${n}</strong>
        ${r?`<span style="color: #94a3b8;">Air Temp:</span><strong>${r}</strong>`:""}
        ${s?`<span style="color: #94a3b8;">Pressure:</span><strong>${s}</strong>`:""}
        <span style="color: #94a3b8;">Observed:</span><span>${l}</span>
      </div>
      ${d?`<div style="margin-top: 7px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,0.08);">
              <a href="${u(d)}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; text-decoration: none; font-weight: 600;">View NOAA NDBC Station \u2197</a>
            </div>`:""}
    </div>
  `}function Kt(e){let t=u(e.siteName||"USGS River Gauge"),o=u(e.siteCode||"Unknown"),i=Number.isFinite(e.gaugeHeightFt)?`${u(e.gaugeHeightFt.toFixed(2))} ft`:"N/A",n=e.observedAt?u(de(e.observedAt)):"Unknown",r=xe(e.usgsUrl);return`
    <div style="min-width: 215px; font-size: 11.5px; line-height: 1.45; color: #e2e8f0;">
      <div style="font-weight: 700; color: #38bdf8; margin-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">
        \u{1F30A} ${t}
      </div>
      <div style="display: grid; grid-template-columns: auto 1fr; gap: 3px 10px;">
        <span style="color: #94a3b8;">Site ID:</span><span>${o}</span>
        <span style="color: #94a3b8;">Gauge Height:</span><strong>${i}</strong>
        <span style="color: #94a3b8;">Observed:</span><span>${n}</span>
      </div>
      ${r?`<div style="margin-top: 7px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,0.08);">
              <a href="${u(r)}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; text-decoration: none; font-weight: 600;">Open USGS Water Data \u2197</a>
            </div>`:""}
    </div>
  `}function Xt(e){let t=Number.isFinite(e.frp)?`${u(e.frp.toFixed(1))} MW`:"N/A",o=u(String(e.confidence||"nominal").toUpperCase()),i=u(e.satellite||"VIIRS"),n=u(e.daynight||"Day"),r=Number.isFinite(e.hoursOld)?`${u(e.hoursOld.toFixed(1))}h ago`:e.detectedAt?u(de(e.detectedAt)):"Unknown",s=Number.isFinite(e.brightTi4F)?`${u(String(e.brightTi4F))}\xB0F${Number.isFinite(e.brightTi4K)?` (${u(e.brightTi4K.toFixed(1))} K)`:""}`:null;return`
    <div style="min-width: 205px; font-size: 11.5px; line-height: 1.45; color: #e2e8f0;">
      <div style="font-weight: 700; color: #fb923c; margin-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">
        \u{1F6F0}\uFE0F VIIRS Thermal Hotspot
      </div>
      <div style="display: grid; grid-template-columns: auto 1fr; gap: 3px 10px;">
        <span style="color: #94a3b8;">Fire Power (FRP):</span><strong>${t}</strong>
        <span style="color: #94a3b8;">Confidence:</span><strong>${o}</strong>
        <span style="color: #94a3b8;">Age:</span><span>${r}</span>
        <span style="color: #94a3b8;">Sensor:</span><span>${i} (${n})</span>
        ${s?`<span style="color: #94a3b8;">Brightness:</span><span>${s}</span>`:""}
      </div>
    </div>
  `}function ea(e){let t=u(e.stationId||"Unknown"),o=u(e.stationName||"CO-OPS Station"),i=u(e.datum||"MLLW"),n=Number.isFinite(e.waterLevelFt)?`${u(e.waterLevelFt.toFixed(1))} ft ${i}`:"N/A",r=e.observedAt?u(de(e.observedAt)):"Unknown",s=xe(e.coopsUrl);return`
    <div style="min-width: 225px; font-size: 11.5px; line-height: 1.45; color: #e2e8f0;">
      <div style="font-weight: 700; color: #e2e8f0; margin-bottom: 2px;">
        ${t} ${o}
      </div>
      <div style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; font-weight: 600; color: #4edea3; margin-bottom: 8px;">
        ${n}
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.1);">
        <span style="font-size: 10.5px; color: #94a3b8;">Observed &bull; ${r}</span>
        <span style="font-size: 10px; font-weight: 600; color: #4edea3; background: rgba(0,165,114,0.18); border: 1px solid rgba(78,222,163,0.35); padding: 2px 6px; border-radius: 4px; white-space: nowrap;">Map-only telemetry</span>
      </div>
      ${s?`<div style="margin-top: 7px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,0.08);">
              <a href="${u(s)}" target="_blank" rel="noopener noreferrer" style="color: #4edea3; text-decoration: none; font-weight: 600;">View NOAA CO-OPS Station \u2197</a>
            </div>`:""}
    </div>
  `}function ta(e,t,o){let i=u(o.stationId||""),n=u(String(o.stationName||"Station").split(",")[0]),r=u(o.datum||"MLLW"),s=Number.isFinite(o.waterLevelFt)?`${o.waterLevelFt.toFixed(1)} ft ${r}`:"N/A";if(typeof L<"u"&&typeof L.divIcon=="function"&&typeof L.marker=="function"){let l=L.divIcon({className:"coops-tide-marker-icon",html:`<div style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;background:rgba(25,31,47,0.94);border:1px solid rgba(78,222,163,0.65);border-radius:999px;padding:2px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;color:#e2e8f0;box-shadow:0 2px 6px rgba(0,0,0,0.45);transform:translate(-50%,-50%);"><span style="width:7px;height:7px;border-radius:50%;background:#4edea3;display:inline-block;flex-shrink:0;"></span><span>${i} ${n}: <strong style="color:#4edea3;">${u(s)}</strong></span></div>`,iconSize:[0,0],iconAnchor:[0,0]});return L.marker([e,t],{icon:l})}return typeof L<"u"&&typeof L.circleMarker=="function"?L.circleMarker([e,t],{radius:6,color:"#0f172a",weight:1.5,fillColor:"#4edea3",fillOpacity:.9}):null}function aa(e,t,o){let i=jt(o.waveHeightFt);if(typeof L<"u"&&typeof L.divIcon=="function"&&typeof L.marker=="function"){let n=L.divIcon({className:"ndbc-buoy-marker-icon",html:`<div style="width:12px;height:12px;transform:rotate(45deg);background:${i};border:2px solid #0f172a;box-shadow:0 0 6px rgba(34,211,238,0.65);border-radius:2px;"></div>`,iconSize:[14,14],iconAnchor:[7,7]});return L.marker([e,t],{icon:n})}return typeof L<"u"&&typeof L.circleMarker=="function"?L.circleMarker([e,t],{radius:6,color:"#0f172a",weight:1.5,fillColor:i,fillOpacity:.9}):null}function oa(e,t,o){let i=Yt(o.gaugeHeightFt);return typeof L<"u"&&typeof L.circleMarker=="function"?L.circleMarker([e,t],{radius:6,color:"#0f172a",weight:1.5,fillColor:i,fillOpacity:.88}):typeof L<"u"&&typeof L.marker=="function"?L.marker([e,t]):null}function ia(e,t,o){let i=Jt(o.frp);return typeof L<"u"&&typeof L.circleMarker=="function"?L.circleMarker([e,t],{radius:i.radius,color:i.color,weight:1.5,fillColor:i.fillColor,fillOpacity:.82}):typeof L<"u"&&typeof L.marker=="function"?L.marker([e,t]):null}function na(e,t){e&&typeof e.bindPopup=="function"&&e.bindPopup(t,{maxWidth:280})}function ne(e){lt(e);let t=ze(e);t&&typeof t.clearLayers=="function"&&t.clearLayers(),G(e),e==="buoys"&&a.mapBuoysState?(a.mapBuoysState.loading=!1,a.mapBuoysState.count=0):e==="rivers"&&a.mapRiversState?(a.mapRiversState.loading=!1,a.mapRiversState.count=0,a.mapRiversState.zoomRequired=!1,W("rivers-map-status","Toggle layer on to browse USGS river gauges")):e==="tides"&&a.mapTidesState?(a.mapTidesState.loading=!1,a.mapTidesState.count=0,W("tides-map-status","Toggle layer on to browse NOAA CO-OPS stations")):e==="thermalHotspots"&&a.mapThermalState&&(a.mapThermalState.loading=!1,a.mapThermalState.count=0,W("thermal-map-status","Toggle layer on to browse thermal hotspots"))}async function Re({layerKey:e,layerState:t,label:o,statusElementId:i=null,prepareContext:n=null,onRequestStart:r=null,getLoadingStatusText:s=null,buildUrl:l,handlePayload:d=null,createMarker:f,buildPopupHtml:p,onLoadedState:c=null,getEmptyStatusText:y=null,getEmptyErrorText:v,getLoadedStatusText:b=null,errorLogPrefix:M,onRetry:x}){let S=ze(e);if(!S||!O(e))return ne(e),null;let h=Vt();if(!h)return null;let g=typeof n=="function"?n(t):null,w=++t.requestSeq;t.loading=!0,typeof r=="function"&&r(t,g);let A=qt(e);i&&typeof s=="function"&&W(i,s(g)),z(e,{label:o,statusText:"Loading...",severity:"warning"});try{let k=await Je(l(h,g),{signal:A?.signal,logErrors:!1});if(w!==t.requestSeq||A?.signal?.aborted||!O(e))return null;if(typeof S.clearLayers=="function"&&S.clearLayers(),typeof d=="function"&&d(k,{layerState:t,context:g}))return k;let T=Array.isArray(k?.features)?k.features:[];for(let N of T){let H=N?.geometry?.coordinates,C=Number(H?.[0]),$=Number(H?.[1]);if(!Number.isFinite($)||!Number.isFinite(C))continue;let Y=N?.properties||{},X=f($,C,Y);X&&(na(X,p(Y)),typeof S.addLayer=="function"&&S.addLayer(X))}return t.loading=!1,t.count=T.length,typeof c=="function"&&c(t,g),t.lastFetched=Date.now(),T.length===0?(i&&typeof y=="function"&&W(i,y(g)),z(e,{label:o,statusText:typeof v=="function"?v(g):v,severity:"warning"})):(i&&typeof b=="function"&&W(i,b(T,k,g)),G(e)),k}catch(k){if(w!==t.requestSeq||A?.signal?.aborted||!O(e))return null;t.loading=!1;let T=k?.status?`HTTP ${k.status}`:Ye(k,"Unavailable");return ce("error","MAP",`${M}: ${T}`),i&&W(i,`Unavailable (${T})`),z(e,{label:o,statusText:T,severity:"error",onRetry:x}),null}finally{we[e]===A&&(we[e]=null)}}async function dt(e=!1){return Re({layerKey:"buoys",layerState:a.mapBuoysState,label:"Ocean Buoys (NDBC)",buildUrl:t=>`/api/map/buoys?bbox=${encodeURIComponent(t)}`,createMarker:aa,buildPopupHtml:Qt,getEmptyErrorText:"No buoys in view",errorLogPrefix:"Failed to load NDBC map buoys",onRetry:()=>dt(!0)})}async function ct(e=!1){return Re({layerKey:"rivers",layerState:a.mapRiversState,label:"River Gauges (USGS)",statusElementId:"rivers-map-status",getLoadingStatusText:()=>"Loading USGS river gauges...",buildUrl:t=>`/api/map/rivers?bbox=${encodeURIComponent(t)}`,handlePayload:(t,{layerState:o})=>{if(!t?.zoomRequired)return!1;o.loading=!1,o.count=0,o.zoomRequired=!0;let n=`Zoom in closer to load gauges${Number.isFinite(t.minZoom)?` (zoom ${t.minZoom}+)`:""}`;return W("rivers-map-status",n),z("rivers",{label:"River Gauges (USGS)",statusText:n,severity:"warning"}),!0},createMarker:oa,buildPopupHtml:Kt,onLoadedState:t=>{t.zoomRequired=!1},getEmptyStatusText:()=>"No river gauges in view",getEmptyErrorText:"No river gauges in view",getLoadedStatusText:(t,o)=>{let i=o?.truncated?` (showing ${t.length} of ${o.totalInViewport||t.length})`:"";return`${t.length} ${t.length===1?"gauge":"gauges"} in view${i}`},errorLogPrefix:"Failed to load USGS river gauges",onRetry:()=>ct(!0)})}async function pt(e=!1){return Re({layerKey:"tides",layerState:a.mapTidesState,label:"Coastal Tides (CO-OPS)",statusElementId:"tides-map-status",getLoadingStatusText:()=>"Loading NOAA CO-OPS stations...",buildUrl:t=>`/api/map/tides?bbox=${encodeURIComponent(t)}`,createMarker:ta,buildPopupHtml:ea,getEmptyStatusText:()=>"No CO-OPS stations in view",getEmptyErrorText:"No tide stations in view",getLoadedStatusText:(t,o)=>{let i=o?.truncated?` (showing ${t.length} of ${o.totalInViewport||t.length})`:"";return`${t.length} ${t.length===1?"station":"stations"} in view${i}`},errorLogPrefix:"Failed to load CO-OPS map tides",onRetry:()=>pt(!0)})}async function Ve(e=!1){return Re({layerKey:"thermalHotspots",layerState:a.mapThermalState,label:"Thermal Hotspots (VIIRS)",statusElementId:"thermal-map-status",prepareContext:()=>{let t=st.includes(Number(a.thermalHotspotsHours))?Number(a.thermalHotspotsHours):24;return{hours:t,windowLabel:Wt(t)}},onRequestStart:(t,{hours:o})=>{t.hours=o},getLoadingStatusText:({windowLabel:t})=>`Loading hotspots (${t})...`,buildUrl:(t,{hours:o})=>`/api/map/thermal-hotspots?bbox=${encodeURIComponent(t)}&hours=${encodeURIComponent(String(o))}`,createMarker:ia,buildPopupHtml:Xt,onLoadedState:(t,{hours:o})=>{t.hours=o},getEmptyStatusText:({windowLabel:t})=>`0 hotspots in view (${t})`,getEmptyErrorText:({windowLabel:t})=>`No hotspots in view (${t})`,getLoadedStatusText:(t,o,{windowLabel:i})=>{let n=t.length===1?"hotspot":"hotspots",r=o?.truncated?"+":"";return`${t.length}${r} ${n} in view (${i})`},errorLogPrefix:"Failed to load VIIRS thermal hotspots",onRetry:()=>Ve(!0)})}function Ya(e){let t=Number(e),o=st.includes(t)?t:24;if(a.thermalHotspotsHours=o,a.mapThermalState&&(a.mapThermalState.hours=o),typeof document<"u"){let i=document.getElementById("thermal-hotspots-hours-select");i&&String(i.value)!==String(o)&&(i.value=String(o))}return typeof window<"u"&&typeof window.saveUserMapSettings=="function"&&window.saveUserMapSettings(),O("thermalHotspots")?Ve(!0):null}function Ja(e=zt){he&&(clearTimeout(he),he=null);let t=O("buoys"),o=O("rivers"),i=O("tides"),n=O("thermalHotspots");!t&&!o&&!i&&!n||(he=setTimeout(()=>{he=null,O("buoys")&&dt(!1),O("rivers")&&ct(!1),O("tides")&&pt(!1),O("thermalHotspots")&&Ve(!1)},e))}var Z=new Map,Ee=new Map;async function re(e,t,o,{silent:i=!1}={}){if(Z.has(e))return Z.get(e);if(Ee.has(e))return Ee.get(e);let n=Promise.resolve().then(()=>o()).then(r=>(Z.set(e,r),r)).catch(r=>(console.error(`Failed to load ${t} module:`,r),i||B(`Failed to load ${t}. Please check your connection and try again.`,"error"),null)).finally(()=>{Ee.delete(e)});return Ee.set(e,n),n}function Xa(){return re("groups","Locations & Groups",()=>import("./groups-XDVO23TT.js"))}function eo(){return re("facilities","Facilities",()=>import("./facilities-UIH3PTZB.js"))}function to(){return re("users","Users & Access",()=>import("./users-VDB53F5J.js"))}function ao(){return re("settings_unified","Settings",()=>import("./settings_unified-7MAYJIEW.js"))}function oo(){return Z.get("settings_unified")||null}function io(){return re("history","Notification History",()=>import("./history-QZE3AJJ5.js"))}function no({silent:e=!1}={}){return re("tropical","Tropical Storm Overlay",()=>import("./tropical-YKLC4Z2M.js"),{silent:e})}function ro(e){e&&Z.set("flights",e)}function so(){return Z.get("flights")||null}function lo(e){e&&Z.set("tropical",e)}function co(){return Z.get("tropical")||null}var Ce=new Map,Q={facilities:{name:"\u{1F4CD} Registered Facilities",icon:"\u{1F4CD}",group:()=>a.layerGroups.facility,category:"assets",default:!0},spotlight:{name:"\u{1F3AF} Spotlight",icon:"\u{1F3AF}",group:()=>a.layerGroups.facilitySpotlight,category:"assets",default:!1},flights:{name:"\u2708\uFE0F Live Flights (ADS-B)",icon:"\u2708\uFE0F",group:()=>a.layerGroups.flights,category:"aviation",default:!1},radar:{name:"\u{1F4E1} Animated Doppler Radar",icon:"\u{1F4E1}",group:()=>a.layerGroups.radar,category:"radar",default:!0},tropical:{name:"\u{1F300} Tropical Storms & Tracks (NHC)",icon:"\u{1F300}",group:()=>a.layerGroups.tropicalStorms,category:"tropical",default:!0},disturbances:{name:"\u26A0\uFE0F 7-Day Disturbances (TWO)",icon:"\u26A0\uFE0F",group:()=>a.layerGroups.tropicalDisturbances,category:"tropical",default:!0},spaghetti:{name:"\u{1F35D} Spaghetti Models (IEM ATCF)",icon:"\u{1F35D}",group:()=>a.layerGroups.spaghetti,category:"tropical",default:!0},tides:{name:"\u{1F30A} Coastal Tides (CO-OPS \xB7 Map Only)",icon:"\u{1F30A}",group:()=>a.layerGroups.tides,category:"tropical",default:!1},buoys:{name:"\u2693 Ocean Buoys (NDBC)",icon:"\u2693",group:()=>a.layerGroups.buoy,category:"tropical",default:!1},severe:{name:"\u{1F32A}\uFE0F Severe Warnings (TOR / SVR / FFW)",icon:"\u{1F32A}\uFE0F",group:()=>a.layerGroups.severe,category:"inland",default:!0},viewportAlerts:{name:"\u{1F310} All Alerts in Viewport (Zoom 8+)",icon:"\u{1F310}",group:()=>a.layerGroups.viewportAlerts,category:"assets",default:!1},pastTornadoes:{name:"\u{1F32A}\uFE0F Tornados (Past)",icon:"\u{1F32A}\uFE0F",group:()=>a.layerGroups.pastTornadoes,category:"inland",default:!1},earthquakes:{name:"\u{1F30B} Earthquakes (USGS GMPE)",icon:"\u{1F30B}",group:()=>a.layerGroups.earthquake,category:"inland",default:!0},wildfires:{name:"\u{1F525} Wildfires & Red Flag (NIFC)",icon:"\u{1F525}",group:()=>a.layerGroups.wildfire,category:"inland",default:!0},thermalHotspots:{name:"\u{1F6F0}\uFE0F Thermal Hotspots (VIIRS)",icon:"\u{1F6F0}\uFE0F",group:()=>a.layerGroups.thermalHotspots,category:"inland",default:!1},rivers:{name:"\u{1F30A} River Height Gauges (USGS)",icon:"\u{1F30A}",group:()=>a.layerGroups.river,category:"inland",default:!1},wpc:{name:"\u{1F327}\uFE0F Excessive Rainfall (WPC ERO)",icon:"\u{1F327}\uFE0F",group:()=>a.layerGroups.wpc,category:"inland",default:!0}};function ra(e){let t=String(e.spsCategory||e.telemetry?.spsCategory||"").toLowerCase().trim();if(t)return t;if(!String(e.event||"").toLowerCase().trim().startsWith("special weather statement"))return"";let i=`${e.event||""} ${e.headline||""} ${e.description||""} ${e.instruction||""}`.toLowerCase();return/\b(snow squall|whiteout|blowing snow)\b/.test(i)?"snow squalls":/\b(black ice|freezing drizzle|freezing fog|icy|slick roads|slippery)\b/.test(i)?"freezing drizzle & black ice":/\b(waterspout|funnel cloud|landspout)\b/.test(i)?"funnel clouds & waterspouts":/\b(tropical|subtropical|remnants of)\b/.test(i)?"tropical system hazards":/\b(thunderstorm|t-storm|gusty winds|pea size|half inch hail|marble size|frequent lightning|cloud to ground lightning|cloud-to-ground lightning|downpour|torrential|heavy rain|brief tornado|spin-up|spin up|weak rotation)\b/.test(i)?"strong thunderstorms":/\b(fire danger|fire weather|wildfire|red flag|burn ban|brush fire|low relative humidity|dry fuels)\b/.test(i)?"elevated fire danger":/\b(dense fog|patchy fog|freezing fog|low visibility|visibility below)\b/.test(i)?"patchy dense fog":/\b(heat index|hot temperatures|oppressive humidity|cold wind chill|frost|freeze)\b/.test(i)?"heat & cold advisories":/\b(rip current|high surf|sneaker wave|marine|coastal|beach)\b/.test(i)?"coastal & marine statements":"other statements"}function bo(e){if(!e)return!1;let t=(e.sourceFeed||e.source||"").toLowerCase().trim(),o=t;t==="usgs"?o="usgs":t==="nifc"?o="nifc":t==="wpc"?o="wpc":t==="spc"?o="spc":t==="nhc"?o="nhc":t==="airnow"?o="airnow":t==="ipaws"?o="ipaws":t==="gdelt"?o="gdelt":t==="tsunami"?o="tsunami":t==="space"?o="space":(t==="nws"||!o)&&(o="nws");let i=a.sessionDisabledAlertTypes?.[o];if(!Array.isArray(i)||i.length===0)return!1;let n=(e.event||e.name||e.headline||e.hazard||"").toLowerCase().trim(),r=ra(e);return i.some(s=>{let l=String(s||"").toLowerCase().trim();if(!l)return!1;if(n===l)return!0;if(l.startsWith("sps:")){let d=l.slice(4).trim();return!!(r&&r===d||d==="other statements"&&(r==="other statements"||n.includes("general notice"))||n.startsWith("special weather statement")&&n.includes(d))}return l==="wind advisory"&&n.includes("lake wind")?!1:l==="flood warning"?n.includes("flash flood")||n.includes("coastal flood")||n.includes("lakeshore flood")?!1:n.includes("flood warning"):l==="flood watch"?n.includes("flash flood")||n.includes("coastal flood")||n.includes("lakeshore flood")?!1:n.includes("flood watch"):l==="flood advisory"?n.includes("coastal flood")||n.includes("lakeshore flood")||n.includes("flash flood")?!1:n.includes("flood advisory")||n.includes("flood watch")||n.includes("urban and small stream")||n.includes("hydrologic"):l==="coastal flood advisory"?n.includes("coastal flood advisory")||n.includes("coastal flood watch")||n.includes("coastal flood statement")||n.includes("lakeshore flood advisory"):l==="freeze warning"?n.includes("freeze warning")||n.includes("freeze watch"):l==="hurricane warning"?n.includes("hurricane warning")||n.includes("hurricane watch"):l==="storm surge warning"?n.includes("storm surge warning")||n.includes("storm surge watch"):n.includes(l)})}function vo(e){if(!e)return!1;let t=a.sessionDisabledAlertTypes?.nhc;if(!Array.isArray(t)||t.length===0)return!1;let i=(e.isDisturbance?"Formation Area":e.classification||e.category||"Tropical Storm").toLowerCase().trim();return t.some(n=>{let r=n.toLowerCase().trim();return i===r?!0:i.includes(r)})}function m(e){if(!a.mapInstance)return!1;if(e==="spotlight")return a.spotlightMaskEnabled;if(e==="viewportAlerts")return!!a.viewportAlertsUserEnabled;let t=Q[e]?.group();return t?a.mapInstance.hasLayer(t):!1}var ut="mission_control_map_settings",K=!1;function Ze(){return a.currentUser?.uid?`${ut}_${a.currentUser.uid}`:ut}function xo(){try{return localStorage.getItem(Ze())!==null}catch{return!1}}function ft(e){let t=e?.feeds||{},o=JSON.parse(JSON.stringify(e?.disabledAlertTypes||{})),i=e?.spc?.minRiskLevel!==void 0?e.spc.minRiskLevel:2;!o.spc&&P.spc&&(o.spc=P.spc.orderedTiers.filter(s=>s.level<Number(i)).map(s=>s.key));let n=e?.wpc?.minRiskLevel!==void 0?e.wpc.minRiskLevel:2;!o.wpc&&P.wpc&&(o.wpc=P.wpc.orderedTiers.filter(s=>s.level<Number(n)).map(s=>s.key));let r=s=>t[s]!==void 0?t[s].enabled!==!1:e?.[s]?.enabled!==void 0?e[s].enabled!==!1:!0;return ee.forEach(s=>{if(!r(s.provider)&&(!Array.isArray(o[s.provider])||o[s.provider].length===0)){let l=[];s.categories.forEach(d=>{d.types.forEach(f=>{l.push(f.key)})}),o[s.provider]=l}}),{version:1,activeLayers:{facilities:!0,spotlight:!1,flights:!1,radar:!0,tropical:r("nhc"),disturbances:r("nhc"),tides:!1,buoys:!1,severe:r("nws"),viewportAlerts:!1,pastTornadoes:!1,earthquakes:r("usgs"),wildfires:r("nifc"),thermalHotspots:!1,rivers:!1,wpc:r("wpc")},radarOpacity:.55,spotlightOpacity:.65,spotlightMaskEnabled:!1,facilityRadiusMiles:e?.facilities?.radiusMiles??1,facilityDotRadius:7,mapEarthquakeMinMag:e?.earthquakes?.minMagnitude??2.8,tropicalPastEnabled:!0,tropicalPastDays:10,pastTornadoesHours:24,pastTornadoesShowRadar:!0,pastTornadoesShowVerified:!0,thermalHotspotsHours:24,preferredBasemap:typeof localStorage<"u"&&localStorage.getItem("preferred_basemap")||"\u{1F311} Dark Mode (OpenStreetMap)",layerDockMode:typeof localStorage<"u"&&localStorage.getItem("layer_dock_mode")?localStorage.getItem("layer_dock_mode")==="icon-rail"?"icon-rail":"drawer":typeof window<"u"&&window.innerWidth<=768?"icon-rail":"drawer",sessionDisabledAlertTypes:o}}function sa(){let e={};for(let t of Object.keys(Q))e[t]=m(t);return{version:1,activeLayers:e,radarOpacity:a.radarOpacity,spotlightOpacity:a.spotlightOpacity,spotlightMaskEnabled:a.spotlightMaskEnabled,facilityRadiusMiles:a.facilityRadiusMiles,facilityDotRadius:a.facilityDotRadius,mapEarthquakeMinMag:a.mapEarthquakeMinMag,tropicalPastEnabled:a.tropicalPastEnabled,tropicalPastDays:a.tropicalPastDays,pastTornadoesHours:a.pastTornadoesHours,pastTornadoesShowRadar:a.pastTornadoesShowRadar,pastTornadoesShowVerified:a.pastTornadoesShowVerified,thermalHotspotsHours:a.thermalHotspotsHours,preferredBasemap:typeof localStorage<"u"&&localStorage.getItem("preferred_basemap")||"\u{1F311} Dark Mode (OpenStreetMap)",layerDockMode:a.layerDockMode||(typeof window<"u"&&window.innerWidth<=768?"icon-rail":"drawer")}}function D(){if(!K)try{let e=sa();localStorage.setItem(Ze(),JSON.stringify(e))}catch(e){console.warn("Failed to persist user map settings:",e)}}function la(e){if(e){K=!0;try{if(e.activeLayers&&typeof e.activeLayers=="object")for(let[t,o]of Object.entries(e.activeLayers))Q[t]&&ua(t,!!o);if(e.preferredBasemap&&a.baseMaps&&a.baseMaps[e.preferredBasemap]&&ya(e.preferredBasemap),e.layerDockMode&&fa(e.layerDockMode),typeof e.radarOpacity=="number"&&(typeof window.setRadarOpacity=="function"?window.setRadarOpacity(Math.round(e.radarOpacity*100)):a.radarOpacity=e.radarOpacity),typeof e.spotlightOpacity=="number"&&Ta(Math.round(e.spotlightOpacity*100)),typeof e.spotlightMaskEnabled=="boolean"&&wt(e.spotlightMaskEnabled),typeof e.facilityRadiusMiles=="number"&&Ma(e.facilityRadiusMiles),typeof e.facilityDotRadius=="number"&&typeof window.setFacilityDotRadius=="function"&&window.setFacilityDotRadius(e.facilityDotRadius),typeof e.mapEarthquakeMinMag=="number"&&wa(e.mapEarthquakeMinMag),typeof e.tropicalPastEnabled=="boolean"&&ha(e.tropicalPastEnabled),typeof e.tropicalPastDays=="number"&&ma(e.tropicalPastDays),typeof e.pastTornadoesHours=="number"&&typeof window.setPastTornadoesHours=="function"&&window.setPastTornadoesHours(e.pastTornadoesHours),typeof e.pastTornadoesShowRadar=="boolean"){a.pastTornadoesShowRadar=e.pastTornadoesShowRadar;let t=document.getElementById("chk-past-tornadoes-radar");t&&(t.checked=e.pastTornadoesShowRadar)}if(typeof e.pastTornadoesShowVerified=="boolean"){a.pastTornadoesShowVerified=e.pastTornadoesShowVerified;let t=document.getElementById("chk-past-tornadoes-verified");t&&(t.checked=e.pastTornadoesShowVerified)}typeof e.thermalHotspotsHours=="number"&&(a.thermalHotspotsHours=[24,48,168].includes(e.thermalHotspotsHours)?e.thermalHotspotsHours:24)}finally{K=!1}}}function da(){let e=null,t=Ze();try{let o=localStorage.getItem(t);o&&(e=JSON.parse(o))}catch(o){console.warn("Failed to parse stored map settings:",o)}if(!e)e=ft(a.systemConfig);else if(e.activeLayers&&typeof e.activeLayers=="object"&&!!!(e.activeLayers.facilities||e.activeLayers.severe||e.activeLayers.radar||e.activeLayers.tropical||e.activeLayers.earthquakes||e.activeLayers.wildfires||e.activeLayers.rivers||e.activeLayers.wpc||e.activeLayers.tides||e.activeLayers.buoys)){try{localStorage.removeItem(t)}catch{}e=ft(a.systemConfig)}la(e)}var ca={severe:["nws","spc"],viewportAlerts:["nws"],wildfires:["nifc"],earthquakes:["usgs"],wpc:["wpc"],tropical:["nhc"],disturbances:["nhc"]};function pa(e){if(K)return;let t=ca[e];if(!t||!a.sessionDisabledAlertTypes)return;let o=!1;for(let i of t){let n=ee.find(s=>s.provider===i),r=a.sessionDisabledAlertTypes[i];if(n&&Array.isArray(r)&&r.length>0){let s=0;n.categories.forEach(l=>{s+=(l.types||[]).length}),r.length>=s&&s>0&&(a.sessionDisabledAlertTypes[i]=[],o=!0)}}o&&(se(),q(),le())}function ua(e,t){if(!a.mapInstance||!Q[e])return;let o=Q[e].group(),i=m(e),n=t!==void 0?!!t:!i;if(n&&pa(e),e==="spotlight")wt(n);else if(e==="flights")n?(o&&!a.mapInstance.hasLayer(o)&&a.mapInstance.addLayer(o),typeof window.enableFlightTrackingLayer=="function"?window.enableFlightTrackingLayer():import("./flights-IQXGJLGV.js").then(l=>{m("flights")&&l?.enableFlightTrackingLayer?.()}).catch(()=>{})):(o&&a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o),typeof window.disableFlightTrackingLayer=="function"&&window.disableFlightTrackingLayer());else if(e==="pastTornadoes")if(n){if(!a.pastTornadoesShowRadar&&!a.pastTornadoesShowVerified){a.pastTornadoesShowRadar=!0,a.pastTornadoesShowVerified=!0;let l=document.getElementById("chk-past-tornadoes-radar"),d=document.getElementById("chk-past-tornadoes-verified");l&&(l.checked=!0),d&&(d.checked=!0)}o&&!a.mapInstance.hasLayer(o)&&a.mapInstance.addLayer(o),typeof window.loadPastTornadoes=="function"&&window.loadPastTornadoes()}else o&&a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o);else if(e==="viewportAlerts"){let l=t!==void 0?!!t:!a.viewportAlertsUserEnabled;a.viewportAlertsUserEnabled=l,(a.mapInstance.getZoom?a.mapInstance.getZoom():8)<8&&l&&!K&&typeof B=="function"&&B("\u2139\uFE0F Viewport alerts will display when zoomed into Level 8+","info"),be(!0),gt(),D();return}else e==="buoys"?n?(o&&!a.mapInstance.hasLayer(o)&&a.mapInstance.addLayer(o),typeof window.loadAndRenderMapBuoys=="function"&&window.loadAndRenderMapBuoys(!0)):(o&&a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o),ne("buoys")):e==="rivers"?n?(o&&!a.mapInstance.hasLayer(o)&&a.mapInstance.addLayer(o),typeof window.loadAndRenderMapRivers=="function"&&window.loadAndRenderMapRivers(!0)):(o&&a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o),ne("rivers")):e==="tides"?n?(o&&!a.mapInstance.hasLayer(o)&&a.mapInstance.addLayer(o),typeof window.loadAndRenderMapTides=="function"&&window.loadAndRenderMapTides(!0)):(o&&a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o),ne("tides")):e==="thermalHotspots"?n?(o&&!a.mapInstance.hasLayer(o)&&a.mapInstance.addLayer(o),typeof window.loadAndRenderMapThermalHotspots=="function"&&window.loadAndRenderMapThermalHotspots(!0)):(o&&a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o),ne("thermalHotspots")):o&&(n?a.mapInstance.hasLayer(o)||a.mapInstance.addLayer(o):a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o));e==="spaghetti"&&n&&typeof window.fetchAndRenderSpaghettiModels=="function"&&window.fetchAndRenderSpaghettiModels(),e==="radar"&&(a.radarEnabled=n,n?!K&&!a.radarLayer&&typeof window.initAnimatedRadar=="function"&&window.initAnimatedRadar():G("radar"),_e()),[`drawer-toggle-${e}`,`flyout-toggle-${e}`,`layer-chk-${e}`,`sidebar-toggle-${e}`].forEach(l=>{let d=document.getElementById(l);d&&(d.checked=n)});let s=document.getElementById(`rail-btn-${e}`);s&&(n?s.classList.add("active"):s.classList.remove("active")),gt(),D()}function gt(){let e=document.getElementById("layer-dock-badge");if(!e)return;let t=0;for(let o of Object.keys(Q))m(o)&&t++;e.textContent=`${t} active`}function U(){return typeof window<"u"&&window.innerWidth<=768}function fa(e){if(e!=="drawer"&&e!=="icon-rail"&&(e="drawer"),a.layerDockMode=e,localStorage.setItem("layer_dock_mode",e),j(),$e(),D(),typeof window<"u"&&window.innerWidth>900){let t=document.getElementById("btn-toggle-layer-dock");t&&t.setAttribute("aria-expanded",e==="drawer"?"true":"false")}}function ve(e){let t=e!==void 0?!!e:!a.mobileLayerSheetOpen;a.mobileLayerSheetOpen===t&&!a.activeFlyout||(a.mobileLayerSheetOpen=t,t||j(),$e())}function ga(e,t){let o=document.getElementById(`flyout-${e}`);if(!o)return;let i=o.classList.contains("open")&&a.activeFlyout===e;if(j(),!i){if(U()){o.style.display="flex",o.style.top="",o.style.left="",o.style.maxHeight="",o.style.maxWidth="";let n=document.getElementById("mobile-layer-sheet");n&&n.classList.add("drilldown-active")}else if(t){o.style.display="flex";let n=t.getBoundingClientRect(),r=document.getElementById("map-container"),s=r?r.getBoundingClientRect():{top:52,left:0,right:window.innerWidth,bottom:window.innerHeight-34},l=document.querySelector("#map-layer-dock .layer-dock-drawer, #map-layer-dock .layer-dock-rail"),d=l?l.getBoundingClientRect():null,f=document.getElementById("map-top-search-wrapper"),p=f?f.getBoundingClientRect():null,c=document.querySelector("#map-container .leaflet-control-attribution"),y=c?c.getBoundingClientRect():null,v=document.getElementById("app-footer"),b=v?v.getBoundingClientRect():null,x=(d&&d.width>0?Math.max(n.right,d.right):n.right)+12,S=Math.min(s.right-56,window.innerWidth-12),h=Math.max(240,S-x),g=Math.max(s.top+12,p&&p.height>0?p.bottom+10:s.top+12),w=[s.bottom-38,window.innerHeight-48];y&&y.height>0&&y.top>g&&w.push(y.top-10),b&&b.height>0&&b.top>g&&w.push(b.top-10);let A=Math.min(...w),k=Math.max(180,A-g);o.style.maxHeight=`${k}px`,o.style.maxWidth=`${h}px`;let T=Math.min(o.offsetHeight||200,k),N=Math.max(g,Math.min(A-T,n.top));o.style.top=`${N}px`;let H=Math.min(o.offsetWidth||360,h),C=x;C+H>S&&(C=Math.max(x,S-H)),o.style.left=`${C}px`;let $=Math.max(14,Math.min(T-14,n.top-N+n.height/2-5));o.style.setProperty("--flyout-arrow-top",`${$}px`)}o.classList.add("open"),a.activeFlyout=e}}function j(){document.querySelectorAll(".dock-flyout-popover").forEach(t=>{t.classList.remove("open"),t.style.display="",t.style.maxHeight="",t.style.maxWidth=""});let e=document.getElementById("mobile-layer-sheet");e&&e.classList.remove("drilldown-active"),a.activeFlyout=null}function Ao(){if(typeof U=="function"&&U()){typeof ve=="function"&&ve(!1);return}j()}function Lo(e,t=null){let o=document.getElementById("rail-btn-alert-filters")||document.querySelector('#map-layer-dock .dock-layer-row[data-click-action="toggleDockFlyout"][data-action-arg="alert-filters"]')||t,i=document.getElementById("flyout-alert-filters");if(!i)return;i.classList.contains("open")&&a.activeFlyout==="alert-filters"||ga("alert-filters",o);let n=i.querySelector('input[type="text"]');if(n&&n.value&&(n.value="",Fa("")),e){let r=document.getElementById(`map-filter-provider-${e}`);r&&requestAnimationFrame(()=>{r.scrollIntoView({behavior:"smooth",block:"start"}),r.classList.remove("map-filter-provider-highlight"),r.offsetWidth,r.classList.add("map-filter-provider-highlight"),setTimeout(()=>r.classList.remove("map-filter-provider-highlight"),1400)})}}function ya(e){if(!a.mapInstance||!a.baseMaps[e])return;a.activeBaseMapLayer&&a.mapInstance.hasLayer(a.activeBaseMapLayer)&&a.mapInstance.removeLayer(a.activeBaseMapLayer),a.activeBaseMapLayer=a.baseMaps[e];let t=Ce.get(a.activeBaseMapLayer);t&&t.reset(),G("basemap"),a.activeBaseMapLayer.addTo(a.mapInstance),localStorage.setItem("preferred_basemap",e),document.querySelectorAll(".basemap-radio-option").forEach(i=>{i.getAttribute("data-basemap")===e?i.classList.add("selected"):i.classList.remove("selected")});let o=document.getElementById("basemap-control-popover");o&&o.classList.remove("open"),j(),D()}function ko(){if(U())return;let e=a.layerDockMode==="drawer"?"icon-rail":"drawer";typeof window.setLayerDockMode=="function"&&window.setLayerDockMode(e)}function yt(e){e&&(e.preventDefault(),e.stopPropagation());let t=document.getElementById("basemap-control-popover");t&&t.classList.toggle("open")}function ma(e){let t=Number(e);a.tropicalPastDays=Number.isNaN(t)?10:Math.max(1,Math.min(10,t));let o=a.tropicalPastDays===10?"ALL (Full History)":`${a.tropicalPastDays} ${a.tropicalPastDays===1?"Day":"Days"}`,i=document.getElementById("tropical-past-days-badge");i&&(i.innerText=o);let n=document.getElementById("tropical-past-days-slider");n&&(n.value=String(a.tropicalPastDays)),typeof window.renderTropicalOnMap=="function"&&window.renderTropicalOnMap(a.currentTropicalStorms),D()}function ha(e){a.tropicalPastEnabled=!!e;let t=document.getElementById("chk-tropical-past");t&&(t.checked=a.tropicalPastEnabled),typeof window.renderTropicalOnMap=="function"&&window.renderTropicalOnMap(a.currentTropicalStorms),D()}function wa(e){let t=Number(e);a.mapEarthquakeMinMag=Number.isNaN(t)?2.5:Math.max(2,Math.min(7,t)),localStorage.setItem("map_eq_min_mag",String(a.mapEarthquakeMinMag));let o=document.getElementById("map-eq-mag-badge");o&&(o.innerText=`M${a.mapEarthquakeMinMag.toFixed(1)}+`);let i=document.getElementById("map-eq-mag-slider");i&&(i.value=String(a.mapEarthquakeMinMag)),typeof window.renderHazardPolygons=="function"&&window.renderHazardPolygons(a.currentAlerts),D()}function be(e=!0){if(!a.mapInstance)return;let o=(a.mapInstance.getZoom?a.mapInstance.getZoom():8)>=8,i=document.getElementById("dock-row-viewportAlerts"),n=document.getElementById("drawer-toggle-viewportAlerts"),r=document.getElementById("viewport-alerts-zoom-hint"),s=document.getElementById("rail-btn-viewportAlerts"),l=a.layerGroups.viewportAlerts;o?(i&&i.classList.remove("dock-row-disabled"),n&&(n.disabled=!1,n.checked=!!a.viewportAlertsUserEnabled),r&&(r.style.display="none"),s&&(s.classList.remove("disabled"),a.viewportAlertsUserEnabled?s.classList.add("active"):s.classList.remove("active")),a.viewportAlertsUserEnabled?(a.showViewportAllAlerts=!0,l&&a.mapInstance&&!a.mapInstance.hasLayer(l)&&a.mapInstance.addLayer(l),e&&(typeof window.scheduleViewportAlertsRender=="function"?window.scheduleViewportAlertsRender():typeof window.renderViewportAlerts=="function"&&window.renderViewportAlerts())):(a.showViewportAllAlerts=!1,l&&a.mapInstance&&a.mapInstance.hasLayer(l)&&a.mapInstance.removeLayer(l),typeof window.clearViewportAlerts=="function"&&window.clearViewportAlerts())):(i&&i.classList.add("dock-row-disabled"),n&&(n.disabled=!0,n.checked=!1),r&&(r.style.display="inline-flex"),s&&(s.classList.add("disabled"),s.classList.remove("active")),a.showViewportAllAlerts=!1,l&&a.mapInstance&&a.mapInstance.hasLayer(l)&&a.mapInstance.removeLayer(l),typeof window.clearViewportAlerts=="function"&&window.clearViewportAlerts())}function ba(e,t){let o=P[e];if(!o)return"";let i=Ae(e),n=o.getCurrentValue(),r=o.label||t?.label||"Threshold:";return`
    <div style="margin-bottom: 7px;" class="map-filter-category-group map-filter-dropdown-group" data-provider="${e}">
      <div style="font-size: 10.5px; font-weight: 700; color: #94a3b8; margin-bottom: 3px; display: flex; justify-content: space-between; align-items: center;">
        <span class="map-filter-dropdown-title">${u(r)}</span>
        ${i?'<span class="endpoint-muted-badge" title="Notifications are disabled in Settings. This threshold controls Command Map display only." style="font-size: 9px; color: #38bdf8; font-weight: 600; cursor: help; background: rgba(56, 189, 248, 0.12); padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(56, 189, 248, 0.25);">(Map Only &bull; Alerts Muted)</span>':""}
      </div>
      <div style="margin-top: 3px;">
        <select class="map-alert-threshold-select mini-select" data-provider="${e}" data-change-action="setMapAlertThreshold" data-action-arg="${e}" style="cursor: pointer;">
          ${o.options.map(s=>`
            <option value="${u(s.value)}" ${String(s.value)===String(n)?"selected":""}>${u(s.label)}</option>
          `).join("")}
        </select>
      </div>
    </div>
  `}function va(e,t){if(P[e])return ba(e,t);let o=Ae(e),i=a.sessionDisabledAlertTypes?.[e]||[],n=t.types.some(l=>l.label.length>24||l.key.startsWith("sps:")),s=t.types.length<=3||n?"display: flex; flex-direction: column; gap: 3px;":"display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 6px;";return`
    <div style="margin-bottom: 7px;" class="map-filter-category-group">
      <div style="font-size: 10.5px; font-weight: 700; color: #94a3b8; margin-bottom: 3px; display: flex; justify-content: space-between; align-items: center;">
        <span>${t.label}</span>
        ${o?'<span class="endpoint-muted-badge" title="Notifications are disabled in Settings. Checking this box shows active hazards on the map only." style="font-size: 9px; color: #38bdf8; font-weight: 600; cursor: help; background: rgba(56, 189, 248, 0.12); padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(56, 189, 248, 0.25);">(Map Only &bull; Alerts Muted)</span>':""}
      </div>
      <div style="${s} width: 100%; box-sizing: border-box;">
        ${t.types.map(l=>{let d=i.some(f=>f.toLowerCase()===l.key.toLowerCase());return`
            <label class="alert-type-label" title="${u(l.label)}" style="font-size: 10px; padding: 2px 4px; display: flex; align-items: center; gap: 5px; min-width: 0; box-sizing: border-box; cursor: pointer;">
              <input type="checkbox" class="map-alert-type-cb" data-provider="${e}" data-alert-type="${u(l.key)}" ${d?"":"checked"} data-change-action="toggleMapAlertType" data-action-arg="${e}" data-action-arg2="${u(l.key)}">
              <span style="min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${u(l.label)}</span>
            </label>
          `}).join("")}
      </div>
    </div>
  `}function $e(){let e=document.getElementById("map-layer-dock");if(!e)return;let t=document.getElementById("map-container"),o=document.getElementById("view-map"),i=U();t&&(t.classList.toggle("dock-mode-drawer",!i&&a.layerDockMode!=="icon-rail"),t.classList.toggle("dock-mode-rail",!i&&a.layerDockMode==="icon-rail"),t.classList.toggle("dock-mode-mobile-sheet",i)),o&&(o.classList.toggle("dock-mode-drawer",!i&&a.layerDockMode!=="icon-rail"),o.classList.toggle("dock-mode-rail",!i&&a.layerDockMode==="icon-rail")),e.classList.toggle("mobile-sheet-mode",i),e.classList.toggle("mobile-sheet-open",i&&!!a.mobileLayerSheetOpen);try{let n=0;for(let g of Object.keys(Q))m(g)&&n++;let r=a.tropicalPastDays===10?"ALL (Full History)":`${a.tropicalPastDays} ${a.tropicalPastDays===1?"Day":"Days"}`,s=a.radarFrames&&a.radarFrames.length>0?a.radarFrames.length-1:0,l=a.radarMode==="animated"&&Array.isArray(a.radarFrames)&&a.radarFrames.length>0,d=a.radarMode==="static_fallback",f=a.radarMode==="unavailable",p=d?"Static Fallback (IEM)":f?"Radar Unavailable":"",c=d?"radar-mode-badge static-fallback":f?"radar-mode-badge unavailable":"radar-mode-badge",y=Be(a.radarNextRetryAt),v=f?`Radar tile feeds unavailable.${y?` Retrying in ${y}.`:""}`:d?`Animated RainViewer unavailable.${y?` Retrying in ${y}.`:""}`:"",b=l?"Live Radar":f?"UNAVAILABLE":"PAUSED (STATIC)",M='<button type="button" class="btn-flyout-back" data-click-action="hideFlyouts" data-stop-propagation="true" aria-label="Back to Layers">\u2039 Layers</button>',x='<button type="button" class="btn-flyout-close" data-click-action="closeDockFlyout" data-stop-propagation="true" title="Close" aria-label="Close panel">\u2715</button>',S=`
    <!-- FLYOUT: MASTER ALERT & EVENT FILTERS -->
    <div id="flyout-alert-filters" class="dock-flyout-popover" style="width: 370px; max-width: calc(100vw - 24px); max-height: 80vh;">
      <div class="dock-flyout-header">
        ${M}
        <div class="dock-flyout-title-stack">
          <div class="dock-flyout-title" style="color: #38bdf8;">\u26A1 Alert &amp; Event Types</div>
          <div style="font-size: 9.5px; color: #94a3b8;">Saved to this browser &bull; Reset restores Settings defaults</div>
        </div>
        <span class="dock-flyout-header-actions">
          <button type="button" class="btn-dock-mode" data-click-action="resetMapAlertFiltersToSettings" title="Revert to Settings page saved configuration" style="font-size: 10px; color: #38bdf8;">\u21BA Reset</button>
          ${x}
        </span>
      </div>
      <input type="text" placeholder="Search alert types..." class="grid-edit-input" style="font-size: 11px; padding: 4px 8px; margin-bottom: 8px;" data-input-action="filterMapAlertTypeList">
      <div class="map-filters-scroll-body" style="display: flex; flex-direction: column; gap: 8px;">
        ${ee.map(g=>`
          <div id="map-filter-provider-${u(g.provider)}" data-provider="${u(g.provider)}" class="map-filter-provider-block" style="background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px; padding: 6px 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-size: 11px; font-weight: 700; color: #e2e8f0;">${g.icon} ${g.name}</span>
              <div style="display: flex; gap: 3px;">
                <button type="button" class="btn-dock-mode" style="font-size: 9px; padding: 1px 4px;" data-click-action="setAllMapAlertTypesForProvider" data-action-arg="${g.provider}" data-action-arg2="true">All</button>
                <button type="button" class="btn-dock-mode" style="font-size: 9px; padding: 1px 4px;" data-click-action="setAllMapAlertTypesForProvider" data-action-arg="${g.provider}" data-action-arg2="false">None</button>
              </div>
            </div>
            ${g.categories.map(w=>va(g.provider,w)).join("")}
          </div>
        `).join("")}
      </div>
    </div>

    <!-- FLYOUT 3: DOPPLER RADAR PLAYBACK -->
    <div id="flyout-radar" class="dock-flyout-popover">
      <div class="dock-flyout-header radar-flyout-header">
        ${M}
        <span class="dock-flyout-title radar-flyout-title">\u{1F4E1} Doppler Radar Controls</span>
        <span class="dock-flyout-header-actions">
          <span id="radar-mode-badge" class="${c}" style="display: ${p?"inline-flex":"none"};">${u(p)}</span>
          <label class="switch-toggle" data-stop-propagation="true" title="Toggle Radar Layer">
            <input type="checkbox" id="flyout-toggle-radar" ${m("radar")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="radar">
            <span class="switch-slider"></span>
          </label>
          ${x}
        </span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <p id="radar-fallback-notice" class="radar-fallback-notice" style="display: ${v?"block":"none"};">${u(v)}</p>
        <div id="radar-playback-controls" class="${l?"":"radar-playback-disabled"}">
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Playback Timeline:</span>
            <span id="radar-timestamp" class="panel-badge radar-ts-badge">${u(b)}</span>
          </div>
          <div class="radar-playback-compact-row" style="display: flex; align-items: center; gap: 8px;">
            <button type="button" id="radar-play-btn" class="btn-radar-mini" data-click-action="toggleRadarAnimation" title="${l?"Play/Pause":"Playback unavailable in static fallback mode"}" ${l?"":"disabled"}>${a.radarIsPlaying&&l?"\u23F8":"\u25B6"}</button>
            <input type="range" id="radar-time-slider" min="0" max="${s}" value="${l?a.radarFrameIndex:0}" step="1" data-input-action="onRadarTimeSlider" class="mini-slider" style="flex: 1;" ${l?"":"disabled"}>
          </div>
        </div>
        <button type="button" id="radar-retry-btn" class="btn-primary radar-retry-btn" style="display: ${l?"none":"block"};" data-click-action="retryAnimatedRadar">Retry Animated</button>
        <div class="radar-opacity-section">
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 11px; font-weight: 600; color: var(--text-muted);">Radar Opacity:</span>
            <span id="radar-opacity-val" class="panel-badge">${Math.round(a.radarOpacity*100)}%</span>
          </div>
          <input type="range" id="radar-opacity-slider" min="10" max="100" value="${Math.round(a.radarOpacity*100)}" data-input-action="setRadarOpacity" class="mini-slider" style="width: 100%;">
        </div>
      </div>
    </div>

    <!-- FLYOUT 4: TROPICAL THREATS & NHC HAZARD TYPES -->
    <div id="flyout-tropical" class="dock-flyout-popover" style="width: 350px; max-width: calc(100vw - 24px); max-height: 75vh;">
      <div class="dock-flyout-header">
        ${M}
        <span class="dock-flyout-title">\u{1F300} Tropical Track Options</span>
        <span class="dock-flyout-header-actions">
          <label class="switch-toggle" data-stop-propagation="true" title="Toggle Tropical Layer">
            <input type="checkbox" id="flyout-toggle-tropical" ${m("tropical")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="tropical">
            <span class="switch-slider"></span>
          </label>
          ${x}
        </span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 0;">
          <div>
            <div style="font-size: 11.5px; font-weight: 600; color: #e2e8f0;">\u{1F35D} Spaghetti Models:</div>
            <div style="font-size: 9.5px; color: #94a3b8;">ATCF ensemble tracks (IEM)</div>
          </div>
          <label class="switch-toggle" data-stop-propagation="true">
            <input type="checkbox" id="flyout-toggle-spaghetti" ${m("spaghetti")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="spaghetti">
            <span class="switch-slider"></span>
          </label>
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 0; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 8px;">
          <span style="font-size: 11.5px; font-weight: 600; color: #e2e8f0;">Past Track Positions:</span>
          <label class="switch-toggle">
            <input type="checkbox" id="chk-tropical-past" ${a.tropicalPastEnabled?"checked":""} data-change-action="toggleTropicalPast">
            <span class="switch-slider"></span>
          </label>
        </div>
        <div>
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 11px; font-weight: 600; color: #94a3b8;">History Window:</span>
            <span id="tropical-past-days-badge" class="panel-badge" style="background: rgba(249, 115, 22, 0.2); color: #fb923c; border-color: rgba(249, 115, 22, 0.4);">${r}</span>
          </div>
          <input type="range" id="tropical-past-days-slider" min="1" max="10" step="1" value="${a.tropicalPastDays}" data-input-action="setTropicalPastDays" class="mini-slider" style="width: 100%; accent-color: #f97316;">
        </div>
        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
          <button type="button" class="btn-secondary" style="width: 100%; font-size: 11px; padding: 6px 10px;" data-click-action="openAlertFiltersForProvider" data-action-arg="nhc" data-stop-propagation="true">\u26A1 Filter alert types</button>
        </div>
      </div>
    </div>

    <!-- FLYOUT 5: FACILITY DISPLAY OPTIONS & SPOTLIGHT -->
    <div id="flyout-facilities" class="dock-flyout-popover" style="width: 310px;">
      <div class="dock-flyout-header">
        ${M}
        <span class="dock-flyout-title">\u{1F4CD} Facility Markers &amp; Spotlight</span>
        <span class="dock-flyout-header-actions">
          <label class="switch-toggle" data-stop-propagation="true" title="Toggle Facilities Layer">
            <input type="checkbox" id="flyout-toggle-facilities" ${m("facilities")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="facilities">
            <span class="switch-slider"></span>
          </label>
          ${x}
        </span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div>
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 11px; font-weight: 600; color: #94a3b8;">Location Dot Size:</span>
            <span id="dot-size-val-badge" class="panel-badge">${a.facilityDotRadius} px</span>
          </div>
          <input type="range" id="facility-dot-slider" min="3" max="20" step="1" value="${a.facilityDotRadius}" data-input-action="setFacilityDotRadius" class="mini-slider" style="width: 100%;">
          <div style="display: flex; justify-content: space-between; font-size: 10px; color: var(--text-dim); margin-top: 2px;">
            <span>Small (3px)</span>
            <span>Default (7px)</span>
            <span>Large (20px)</span>
          </div>
        </div>

        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span style="font-size: 11.5px; font-weight: 600; color: #e2e8f0;">\u{1F3AF} Asset Spotlight Mask:</span>
            <label class="switch-toggle" data-stop-propagation="true">
              <input type="checkbox" id="flyout-toggle-spotlight" ${a.spotlightMaskEnabled?"checked":""} data-change-action="toggleSpotlightMask">
              <span class="switch-slider"></span>
            </label>
          </div>
          <div>
            <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-size: 11px; font-weight: 600; color: #94a3b8;">Asset Radius:</span>
              <span id="radius-val-badge" class="panel-badge">${a.facilityRadiusMiles.toFixed(1)} mi</span>
            </div>
            <input type="range" id="facility-radius-slider" min="0.5" max="20" step="0.5" value="${a.facilityRadiusMiles}" data-input-action="setFacilityRadius" class="mini-slider" style="width: 100%;">
          </div>
          <div style="margin-top: 6px;">
            <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-size: 11px; font-weight: 600; color: #94a3b8;">Spotlight Opacity:</span>
              <span id="spotlight-opacity-badge" class="panel-badge spotlight-opacity-badge">${Math.round(a.spotlightOpacity*100)}%</span>
            </div>
            <input type="range" id="spotlight-opacity-slider" class="spotlight-opacity-slider mini-slider" min="10" max="100" step="5" value="${Math.round(a.spotlightOpacity*100)}" data-input-action="setSpotlightOpacity" style="width: 100%;">
          </div>
        </div>
      </div>
    </div>

    <!-- FLYOUT 10B: SATELLITE THERMAL HOTSPOTS (VIIRS 375M \xB7 MAP-ONLY) -->
    <div id="flyout-thermalHotspots" class="dock-flyout-popover" style="width: 280px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${M}
        <span class="dock-flyout-title" style="color: #fb923c;">\u{1F6F0}\uFE0F Thermal Hotspots (VIIRS \xB7 Map Only)</span>
        <span class="dock-flyout-header-actions">
          <label class="switch-toggle" data-stop-propagation="true" title="Toggle Thermal Hotspots Layer">
            <input type="checkbox" id="flyout-toggle-thermalHotspots" ${m("thermalHotspots")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="thermalHotspots">
            <span class="switch-slider"></span>
          </label>
          ${x}
        </span>
      </div>
      <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Live NASA FIRMS / VIIRS 375m satellite thermal anomalies colored by Fire Radiative Power (MW). Map browsing only; does not generate alerts.</div>
      <div style="margin-top: 8px;">
        <label style="font-size: 10.5px; color: #94a3b8; display: block; margin-bottom: 4px;">Detection Window:</label>
        <select id="thermal-hotspots-hours-select" style="width: 100%; font-size: 11px; padding: 4px 6px;" data-change-action="setThermalHotspotsHours" data-stop-propagation="true">
          <option value="24" ${a.thermalHotspotsHours===24?"selected":""}>Last 24 Hours</option>
          <option value="48" ${a.thermalHotspotsHours===48?"selected":""}>Last 48 Hours</option>
          <option value="168" ${a.thermalHotspotsHours===168?"selected":""}>Last 7 Days</option>
        </select>
      </div>
      <div id="thermal-map-status" style="font-size: 10.5px; color: #cbd5e1; margin-top: 6px; padding: 4px 6px; background: rgba(249,115,22,0.12); border-radius: 4px;">${m("thermalHotspots")?`${a.mapThermalState?.count||0} hotspots in view`:"Toggle layer on to browse thermal hotspots"}</div>
      <button type="button" class="btn-secondary" style="width: 100%; font-size: 11px; padding: 6px 10px; margin-top: 6px;" data-click-action="refreshThermalHotspotsInView" data-stop-propagation="true">\u21BB Refresh Hotspots in View</button>
    </div>

    <!-- FLYOUT 10C: USGS RIVER HEIGHT GAUGES (MAP-ONLY) -->
    <div id="flyout-rivers" class="dock-flyout-popover" style="width: 280px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${M}
        <span class="dock-flyout-title" style="color: #38bdf8;">\u{1F30A} River Gauges (USGS \xB7 Map Only)</span>
        <span class="dock-flyout-header-actions">
          <label class="switch-toggle" data-stop-propagation="true" title="Toggle River Gauges Layer">
            <input type="checkbox" id="flyout-toggle-rivers" ${m("rivers")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="rivers">
            <span class="switch-slider"></span>
          </label>
          ${x}
        </span>
      </div>
      <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Live USGS NWIS stream gauge heights (ft) for the current viewport. Zoom in (area &le; 25 deg&sup2;) to load gauges. Map browsing only; does not generate alerts.</div>
      <div id="rivers-map-status" style="font-size: 10.5px; color: #cbd5e1; margin-top: 6px; padding: 4px 6px; background: rgba(56,189,248,0.12); border-radius: 4px;">${m("rivers")?a.mapRiversState?.zoomRequired?"Zoom in closer to load gauges":`${a.mapRiversState?.count||0} gauges in view`:"Toggle layer on to browse USGS river gauges"}</div>
      <button type="button" class="btn-secondary" style="width: 100%; font-size: 11px; padding: 6px 10px; margin-top: 6px;" data-click-action="refreshRiversInView" data-stop-propagation="true">\u21BB Refresh Gauges in View</button>
    </div>

    <!-- FLYOUT 10D: NOAA CO-OPS COASTAL TIDES (MAP-ONLY) -->
    <div id="flyout-tides" class="dock-flyout-popover" style="width: 280px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${M}
        <span class="dock-flyout-title" style="color: #4edea3;">\u{1F30A} Coastal Tides (CO-OPS \xB7 Map Only)</span>
        <span class="dock-flyout-header-actions">
          <label class="switch-toggle" data-stop-propagation="true" title="Toggle Coastal Tides Layer">
            <input type="checkbox" id="flyout-toggle-tides" ${m("tides")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="tides">
            <span class="switch-slider"></span>
          </label>
          ${x}
        </span>
      </div>
      <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">On-demand coastal water level stations for map browsing only; does not generate alerts or notifications.</div>
      <div id="tides-map-status" style="font-size: 10.5px; color: #cbd5e1; margin-top: 6px; padding: 4px 6px; background: rgba(0,165,114,0.14); border-radius: 4px;">${m("tides")?`${a.mapTidesState?.count||0} ${(a.mapTidesState?.count||0)===1?"station":"stations"} in view`:"Toggle layer on to browse NOAA CO-OPS stations"}</div>
      <button type="button" class="btn-secondary" style="width: 100%; font-size: 11px; padding: 6px 10px; margin-top: 6px;" data-click-action="refreshTidesInView" data-stop-propagation="true">\u21BB Refresh Stations in View</button>
    </div>

    <!-- FLYOUT 9: USGS EARTHQUAKES HAZARDS -->
    <div id="flyout-earthquakes" class="dock-flyout-popover" style="width: 310px; max-width: calc(100vw - 24px);">
      <div class="dock-flyout-header">
        ${M}
        <span class="dock-flyout-title" style="color: #f87171;">\u{1F30B} USGS Seismic Hazards</span>
        <span class="dock-flyout-header-actions">
          <label class="switch-toggle" data-stop-propagation="true" title="Toggle Earthquakes Layer">
            <input type="checkbox" id="flyout-toggle-earthquakes" ${m("earthquakes")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="earthquakes">
            <span class="switch-slider"></span>
          </label>
          ${x}
        </span>
      </div>
      <div>
        <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <span style="font-size: 11px; font-weight: 600; color: #94a3b8;">Min Display Magnitude:</span>
          <span id="map-eq-mag-badge" class="panel-badge" style="background: rgba(239, 68, 68, 0.2); color: #f87171; border-color: rgba(239, 68, 68, 0.4);">M${a.mapEarthquakeMinMag.toFixed(1)}+</span>
        </div>
        <input type="range" id="map-eq-mag-slider" min="2.0" max="7.0" step="0.1" value="${a.mapEarthquakeMinMag}" data-input-action="setMapEarthquakeMinMag" class="mini-slider" style="width: 100%; accent-color: #ef4444;">
        <div style="display: flex; justify-content: space-between; font-size: 9.5px; color: var(--text-dim); margin-top: 2px;">
          <span>M2.0 (All US)</span>
          <span>M4.0 (Moderate)</span>
          <span>M7.0 (Major)</span>
        </div>
      </div>
    </div>

    <!-- FLYOUT 12: PAST TORNADO WARNINGS (HISTORICAL) -->
    <div id="flyout-pastTornadoes" class="dock-flyout-popover" style="min-width: 290px; max-width: 330px;">
      <div class="dock-flyout-header">
        ${M}
        <span class="dock-flyout-title" style="color: #facc15;">\u{1F32A}\uFE0F Historical Tornado Warnings</span>
        <span class="dock-flyout-header-actions">${x}</span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(255,255,255,0.03); padding: 6px 8px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.05);">
          <div>
            <div style="font-size: 11px; font-weight: 600; color: #f1f5f9;">Tornado Layer Active</div>
            <div style="font-size: 9.5px; color: #94a3b8;">Show past tracks on map</div>
          </div>
          <label class="switch-toggle" data-stop-propagation="true">
            <input type="checkbox" id="flyout-toggle-pastTornadoes" ${m("pastTornadoes")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="pastTornadoes">
            <span class="switch-slider"></span>
          </label>
        </div>
        <div>
          <div class="panel-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 11px; font-weight: 600; color: #94a3b8;">History Window:</span>
            <span id="past-tornadoes-hours-badge" class="panel-badge" style="background: rgba(250, 204, 21, 0.2); color: #facc15; border-color: rgba(250, 204, 21, 0.4);">${a.pastTornadoesHours} Hours</span>
          </div>
          <input type="range" id="past-tornadoes-hours-slider" min="1" max="72" step="1" value="${a.pastTornadoesHours}" data-input-action="setPastTornadoesHours" class="mini-slider" style="width: 100%; accent-color: #facc15;">
          <div style="display: flex; justify-content: space-between; font-size: 9.5px; color: var(--text-dim); margin-top: 2px;">
            <span>1 hr</span>
            <span>24 hrs</span>
            <span>48 hrs</span>
            <span>72 hrs</span>
          </div>
        </div>
        <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 8px;">
          <div style="font-size: 11px; font-weight: 700; color: #e2e8f0; margin-bottom: 6px;">Detection Types:</div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="display: flex; align-items: center; gap: 8px; font-size: 11px; color: #cbd5e1; cursor: pointer;">
              <input type="checkbox" id="chk-past-tornadoes-radar" ${a.pastTornadoesShowRadar?"checked":""} data-change-action="togglePastTornadoesFilter" data-action-arg="radar">
              <span style="display: inline-block; width: 10px; height: 10px; border-radius: 2px; background: #facc15; border: 1px dashed #ca8a04;"></span>
              <span>Radar-Indicated Rotation</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: 11px; color: #cbd5e1; cursor: pointer;">
              <input type="checkbox" id="chk-past-tornadoes-verified" ${a.pastTornadoesShowVerified?"checked":""} data-change-action="togglePastTornadoesFilter" data-action-arg="verified">
              <span style="display: inline-block; width: 10px; height: 10px; border-radius: 2px; background: #f97316; border: 1px dashed #ea580c;"></span>
              <span>Confirmed / Verified on Ground</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  `,h=`
          <!-- 1. ASSETS & VIEWPORT OVERLAYS (TOP OPTION) -->
          <div class="dock-section">
            <div class="dock-section-title assets">\u{1F4CD} ASSETS &amp; VIEWPORT OVERLAYS</div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="facilities">
              <div class="dock-layer-info">
                <span>\u{1F4CD}</span>
                <span>Registered Facilities</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-facilities" ${m("facilities")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="facilities">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row ${a.mapInstance&&a.mapInstance.getZoom()<8?"dock-row-disabled":""}" id="dock-row-viewportAlerts" data-click-action="toggleMapLayer" data-action-arg="viewportAlerts">
              <div class="dock-layer-info">
                <span>\u{1F310}</span>
                <span>All Alerts in Viewport</span>
                <span id="viewport-alerts-zoom-hint" class="zoom-requirement-badge" style="${a.mapInstance&&a.mapInstance.getZoom()>=8?"display: none;":""}">Zoom 8+</span>
              </div>
              <label class="switch-toggle" data-stop-propagation="true">
                <input type="checkbox" id="drawer-toggle-viewportAlerts" ${m("viewportAlerts")?"checked":""} ${a.mapInstance&&a.mapInstance.getZoom()<8?"disabled":""} data-change-action="toggleMapLayerChecked" data-action-arg="viewportAlerts">
                <span class="switch-slider"></span>
              </label>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="alert-filters">
              <div class="dock-layer-info">
                <span>\u26A1</span>
                <span>Filter Hazard Types</span>
              </div>
              <span class="panel-badge" id="map-alert-filter-count-badge" style="font-size: 10px; margin-right: 4px;">All Active</span>
              <span class="dock-layer-chevron">\u203A</span>
            </div>
          </div>

          <!-- 2. INLAND HAZARDS -->
          <div class="dock-section">
            <div class="dock-section-title inland">\u{1F3D4}\uFE0F INLAND HAZARDS</div>
            <div class="dock-layer-row has-flyout" data-click-action="openAlertFiltersForProvider" data-action-arg="nws">
              <div class="dock-layer-info">
                <span>\u{1F32A}\uFE0F</span>
                <span>Severe Warnings (TOR/SVR)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-severe" ${m("severe")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="severe">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="pastTornadoes">
              <div class="dock-layer-info">
                <span>\u{1F32A}\uFE0F</span>
                <span>Tornados (Past)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-pastTornadoes" ${m("pastTornadoes")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="pastTornadoes">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="earthquakes">
              <div class="dock-layer-info">
                <span>\u{1F30B}</span>
                <span>Earthquakes (USGS GMPE)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-earthquakes" ${m("earthquakes")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="earthquakes">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="openAlertFiltersForProvider" data-action-arg="nifc">
              <div class="dock-layer-info">
                <span>\u{1F525}</span>
                <span>Wildfires &amp; Red Flag (NIFC)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-wildfires" ${m("wildfires")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="wildfires">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="thermalHotspots">
              <div class="dock-layer-info">
                <span>\u{1F6F0}\uFE0F</span>
                <span>Thermal Hotspots (VIIRS)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-thermalHotspots" ${m("thermalHotspots")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="thermalHotspots">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="rivers">
              <div class="dock-layer-info">
                <span>\u{1F30A}</span>
                <span>River Height Gauges (USGS)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-rivers" ${m("rivers")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="rivers">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="openAlertFiltersForProvider" data-action-arg="wpc">
              <div class="dock-layer-info">
                <span>\u{1F327}\uFE0F</span>
                <span>Excessive Rainfall (WPC)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-wpc" ${m("wpc")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="wpc">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
          </div>

          <!-- 3. AVIATION & AIRSPACE -->
          <div class="dock-section">
            <div class="dock-section-title aviation">\u2708\uFE0F AVIATION &amp; AIRSPACE</div>
            <div class="dock-layer-row" data-click-action="toggleMapLayer" data-action-arg="flights">
              <div class="dock-layer-info">
                <span>\u2708\uFE0F</span>
                <span>Live Flights (ADS-B)</span>
              </div>
              <label class="switch-toggle" data-stop-propagation="true">
                <input type="checkbox" id="drawer-toggle-flights" ${m("flights")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="flights">
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>

          <!-- 4. ANIMATED DOPPLER RADAR -->
          <div class="dock-section">
            <div class="dock-section-title radar">\u{1F4E1} DOPPLER RADAR</div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="radar">
              <div class="dock-layer-info">
                <span>\u{1F4E1}</span>
                <span>Animated Doppler Radar</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-radar" ${m("radar")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="radar">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
          </div>

          <!-- 5. MARINE & TROPICAL THREATS (LAST SECTION) -->
          <div class="dock-section">
            <div class="dock-section-title tropical">\u{1F30A} MARINE &amp; TROPICAL THREATS</div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="tropical">
              <div class="dock-layer-info">
                <span>\u{1F300}</span>
                <span>Tropical Storms &amp; Tracks (NHC)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-tropical" ${m("tropical")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="tropical">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row" data-click-action="toggleMapLayer" data-action-arg="disturbances">
              <div class="dock-layer-info">
                <span>\u26A0\uFE0F</span>
                <span>7-Day Disturbances (TWO)</span>
              </div>
              <label class="switch-toggle" data-stop-propagation="true">
                <input type="checkbox" id="drawer-toggle-disturbances" ${m("disturbances")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="disturbances">
                <span class="switch-slider"></span>
              </label>
            </div>
            <div class="dock-layer-row has-flyout" data-click-action="toggleDockFlyout" data-action-arg="tides">
              <div class="dock-layer-info">
                <span>\u{1F30A}</span>
                <span>Coastal Tides (CO-OPS \xB7 Map Only)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <label class="switch-toggle" data-stop-propagation="true">
                  <input type="checkbox" id="drawer-toggle-tides" ${m("tides")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="tides">
                  <span class="switch-slider"></span>
                </label>
                <span class="dock-layer-chevron">\u203A</span>
              </div>
            </div>
            <div class="dock-layer-row" data-click-action="toggleMapLayer" data-action-arg="buoys">
              <div class="dock-layer-info">
                <span>\u2693</span>
                <span>Ocean Buoys (NDBC)</span>
              </div>
              <label class="switch-toggle" data-stop-propagation="true">
                <input type="checkbox" id="drawer-toggle-buoys" ${m("buoys")?"checked":""} data-change-action="toggleMapLayerChecked" data-action-arg="buoys">
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
  `;if(i){a.mobileLayerSheetOpen?(e.innerHTML=`
        <div id="mobile-layer-sheet" class="mobile-layer-sheet" role="region" aria-label="Map Layers">
          <div class="mobile-layer-sheet-handle-bar" data-click-action="toggleMobileLayerSheet" data-action-arg="false" data-stop-propagation="true">
            <span class="mobile-layer-sheet-grabber"></span>
          </div>
          <div class="mobile-layer-sheet-header">
            <div class="layer-dock-title">
              <span>\u{1F5C2}\uFE0F Map Layers</span>
              <span class="layer-dock-active-badge" id="layer-dock-badge">${n} active</span>
            </div>
            <button type="button" id="btn-mobile-layer-sheet-close" class="btn-dock-mode" data-click-action="toggleMobileLayerSheet" data-action-arg="false" data-stop-propagation="true" aria-label="Collapse map layers">\u2715 Close</button>
          </div>
          <div class="layer-dock-scroll">
            ${h}
          </div>
          <div class="mobile-sheet-drilldown-host">
            ${S}
          </div>
        </div>
      `,q(),se(),be(!1)):e.innerHTML=`
        <button type="button" id="btn-mobile-layer-launcher" class="mobile-layer-sheet-launcher" data-click-action="toggleMobileLayerSheet" data-action-arg="true" data-stop-propagation="true" aria-expanded="false" aria-controls="mobile-layer-sheet">
          <span class="mobile-launcher-icon">\u{1F5C2}\uFE0F</span>
          <span class="mobile-launcher-label">Map Layers</span>
          <span class="layer-dock-active-badge" id="layer-dock-badge">${n} active</span>
          <span class="mobile-launcher-chevron">\u25B2</span>
        </button>
      `;return}if(a.layerDockMode==="drawer"){e.innerHTML=`
      <div class="layer-dock-drawer">
        <div class="layer-dock-scroll">
          ${h}
        </div>
      </div>
      ${S}
    `,q(),se(),be(!1);return}if(a.layerDockMode==="icon-rail"){let g='<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',w='<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',A=(T,N,H,C,$)=>`
      <div class="rail-split-item ${m(T)?"active":""}" id="rail-btn-${T}">
        <button type="button" class="rail-split-main" data-click-action="toggleMapLayer" data-action-arg="${T}" title="${C}"><span class="rail-btn-icon">${N}</span><span class="rail-btn-label">${H}</span></button>
        <button type="button" class="rail-split-action" data-click-action="toggleDockFlyout" data-action-arg="${T}" title="${$}" aria-label="${$}">${g}</button>
      </div>
    `,k=(T,N,H,C,$,Y)=>`
      <div class="rail-split-item ${m(T)?"active":""}" id="rail-btn-${T}">
        <button type="button" class="rail-split-main" data-click-action="toggleMapLayer" data-action-arg="${T}" title="${$}"><span class="rail-btn-icon">${H}</span><span class="rail-btn-label">${C}</span></button>
        <button type="button" class="rail-split-action rail-split-action-filter" data-click-action="openAlertFiltersForProvider" data-action-arg="${N}" title="${Y}" aria-label="${Y}">${w}</button>
      </div>
    `;e.innerHTML=`
      <div class="layer-dock-rail">
        ${A("facilities","\u{1F4CD}","Sites","Toggle Registered Facilities","Facility Markers &amp; Spotlight Controls")}
        <button type="button" class="rail-btn ${m("viewportAlerts")?"active":""} ${a.mapInstance&&a.mapInstance.getZoom()<8?"disabled":""}" id="rail-btn-viewportAlerts" data-click-action="toggleMapLayer" data-action-arg="viewportAlerts" title="All Alerts in Viewport (Zoom 8+)"><span class="rail-btn-icon">\u{1F310}</span><span class="rail-btn-label">Area</span></button>
        <button type="button" class="rail-btn has-chevron" id="rail-btn-alert-filters" data-click-action="toggleDockFlyout" data-action-arg="alert-filters" title="Filter Alert &amp; Hazard Types \u203A"><span class="rail-btn-icon">\u26A1</span><span class="rail-btn-label">Filters</span></button>
        <div class="rail-divider"></div>
        ${k("severe","nws","\u{1F32A}\uFE0F","Severe","Toggle Severe Warnings","Filter NWS Severe Alert Types")}
        ${A("pastTornadoes","\u{1F552}","Past","Toggle Historical Tornado Warnings","Historical Tornado Warning Controls")}
        ${A("earthquakes","\u{1F30B}","Quakes","Toggle Earthquakes","USGS Seismic Controls")}
        ${k("wildfires","nifc","\u{1F525}","Fires","Toggle Wildfires","Filter NIFC Wildfire Alert Types")}
        ${A("thermalHotspots","\u{1F6F0}\uFE0F","Thermal","Toggle Thermal Hotspots (VIIRS)","Thermal Hotspots Controls")}
        ${A("rivers","\u{1F30A}","Rivers","Toggle River Gauges","USGS River Gauge Controls")}
        ${k("wpc","wpc","\u{1F327}\uFE0F","Rain","Toggle Excessive Rainfall","Filter WPC Excessive Rainfall Tiers")}
        <div class="rail-divider"></div>
        <button type="button" class="rail-btn ${m("flights")?"active":""}" id="rail-btn-flights" data-click-action="toggleMapLayer" data-action-arg="flights" title="Live Flights (ADS-B)"><span class="rail-btn-icon">\u2708\uFE0F</span><span class="rail-btn-label">Flights</span></button>
        <div class="rail-divider"></div>
        ${A("radar","\u{1F4E1}","Radar","Toggle Doppler Radar","Doppler Radar Controls")}
        <div class="rail-divider"></div>
        ${A("tropical","\u{1F300}","Storms","Toggle Tropical Threats","Tropical Track Options")}
        <button type="button" class="rail-btn ${m("disturbances")?"active":""}" id="rail-btn-disturbances" data-click-action="toggleMapLayer" data-action-arg="disturbances" title="7-Day Disturbances"><span class="rail-btn-icon">\u26A0\uFE0F</span><span class="rail-btn-label">7-Day</span></button>
        ${A("tides","\u{1F30A}","Tides","Toggle Coastal Tides (CO-OPS \xB7 Map Only)","Coastal Tides (CO-OPS \xB7 Map Only) Info")}
        <button type="button" class="rail-btn ${m("buoys")?"active":""}" id="rail-btn-buoys" data-click-action="toggleMapLayer" data-action-arg="buoys" title="Toggle Ocean Buoys (NDBC)"><span class="rail-btn-icon">\u2693</span><span class="rail-btn-label">Buoys</span></button>
      </div>
      ${S}
    `,q(),se(),be(!1)}}catch(n){console.error("Failed to render layer dock:",n)}}function xa(){let e=document.getElementById("map-layer-dock");if(!e||typeof L>"u")return;L.DomEvent.disableClickPropagation(e),L.DomEvent.disableScrollPropagation(e),te(e),document.addEventListener("click",o=>{!o.target||!o.target.isConnected||(a.activeFlyout&&!o.target.closest("#map-layer-dock")&&j(),U()&&a.mobileLayerSheetOpen&&!o.target.closest("#map-layer-dock")&&ve(!1))});let t=U();window.addEventListener("resize",()=>{let o=U();o!==t&&(t=o,o&&(a.mobileLayerSheetOpen=!1),j(),$e(),a.mapInstance&&setTimeout(()=>a.mapInstance&&a.mapInstance.invalidateSize(),100))}),$e()}function Aa(){if(!navigator.geolocation){B("Geolocation is not supported by your browser.","error");return}B("Locating your position...","info"),navigator.geolocation.getCurrentPosition(e=>{let{latitude:t,longitude:o,accuracy:i}=e.coords;a.mapInstance&&(a.mapInstance.flyTo([t,o],Math.max(a.mapInstance.getZoom(),13),{duration:1.2}),La(t,o,i),B(`Location found (\xB1${Math.round(i)}m)`,"success"))},e=>{B(`Unable to retrieve location: ${e.message}`,"error")},{enableHighAccuracy:!0,timeout:1e4,maximumAge:3e4})}function La(e,t,o){if(typeof L>"u"||!a.mapInstance)return;a.userLocationLayerGroup||(a.userLocationLayerGroup=L.layerGroup().addTo(a.mapInstance)),a.userLocationLayerGroup.clearLayers();let i=L.divIcon({className:"user-location-marker",html:'<div class="user-location-pulse"></div><div class="user-location-dot"></div>',iconSize:[24,24],iconAnchor:[12,12]}),n=L.marker([e,t],{icon:i,zIndexOffset:2e3}),r=L.circle([e,t],{radius:Math.max(o||30,25),color:"#38bdf8",weight:1.5,fillColor:"#38bdf8",fillOpacity:.12});n.bindPopup(`
    <div style="font-family: var(--font-sans); padding: 4px 6px;">
      <strong style="color: #38bdf8; font-size: 13px;">\u{1F4CD} My Location</strong>
      <div style="font-size: 11px; color: #94a3b8; margin-top: 3px;">
        Lat: ${e.toFixed(4)}, Lon: ${t.toFixed(4)}<br>
        Accuracy: \xB1${Math.round(o||0)}m
      </div>
    </div>
  `),a.userLocationLayerGroup.addLayer(r),a.userLocationLayerGroup.addLayer(n)}var mt=typeof L<"u"&&L.Layer?L.Layer.extend({onAdd:function(e){this._cancelScheduledRedraw(),this._map=e,this._rafId=null,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-spotlight-layer"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none",this._canvas.style.zIndex="350");let t=e.getPane("overlayPane");t&&!this._canvas.parentNode&&t.appendChild(this._canvas),e.on("move",this._redraw,this),e.on("resize",this._redraw,this),e.on("zoom",this._redraw,this),this._redraw()},onRemove:function(e){this._cancelScheduledRedraw(),this._canvas&&this._canvas.parentNode&&this._canvas.parentNode.removeChild(this._canvas),e.off("move",this._redraw,this),e.off("resize",this._redraw,this),e.off("zoom",this._redraw,this),this._map=null},_scheduleRedraw:function(){if(!(!this._canvas||!this._map)){if(typeof requestAnimationFrame!="function"){this._redraw();return}this._rafId!==null&&this._rafId!==void 0||(this._rafId=requestAnimationFrame(()=>{this._rafId=null,this._redraw()}))}},_cancelScheduledRedraw:function(){this._rafId!==null&&this._rafId!==void 0&&(typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(this._rafId),this._rafId=null)},_redraw:function(){if(this._cancelScheduledRedraw(),!this._canvas||!this._map)return;let e=this._map.getSize(),t=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setPosition(this._canvas,t),(this._canvas.width!==e.x||this._canvas.height!==e.y)&&(this._canvas.width=e.x,this._canvas.height=e.y);let o=this._canvas.getContext("2d");if(!o||(o.clearRect(0,0,e.x,e.y),!a.spotlightMaskEnabled||!a.currentFacilities||a.currentFacilities.length===0))return;let i=this._map.getZoom?this._map.getZoom():7;if(i<4)return;let n=i<=5?.6:1,r=Math.min(.95,Math.max(.05,a.spotlightOpacity*n));o.save(),o.fillStyle=`rgba(5, 8, 17, ${r})`,o.fillRect(0,0,e.x,e.y),o.globalCompositeOperation="destination-out";let s=a.facilityRadiusMiles||1,l=s/69,d=typeof this._map.getBounds=="function"?this._map.getBounds():null,f=d?d.getSouth():-90,p=d?d.getNorth():90,c=d?d.getWest():-1/0,y=d?d.getEast():1/0,v=d?2*Math.max(0,p-f)/Math.max(1,e.y):0,b=d?2*Math.max(0,y-c)/Math.max(1,e.x):0,M=f-l-v,x=p+l+v,S=[0,-360,360];o.beginPath();let h=!1;for(let g of a.currentFacilities){if(g.isSilenced)continue;let w=Number(g.lat??g.latitude),A=Number(g.lon??g.longitude);if(Number.isNaN(w)||Number.isNaN(A)||d&&(w<M||w>x))continue;let k=d?s/(69*Math.max(.01,Math.cos(w*Math.PI/180)))+b:0,T=c-k,N=y+k;for(let H of S){let C=A+H;if(d&&(C<T||C>N))continue;let $=this._map.latLngToContainerPoint([w,C]),Y=this._map.latLngToContainerPoint([w+l,C]),X=Math.max(2,Math.abs(Y.y-$.y));o.moveTo($.x+X,$.y),o.arc($.x,$.y,X,0,Math.PI*2),h=!0}}h&&o.fill(),o.restore()}}):null;function ka(e){if(!e)return null;if(typeof e.getLayers=="function"){let t=e.getLayers().find(o=>o&&typeof o._redraw=="function");if(t)return t}if(Array.isArray(e._layers)){let t=e._layers.find(o=>o&&typeof o._redraw=="function");if(t)return t}return null}function je({coalesce:e=!1}={}){let t=a.layerGroups.facilitySpotlight;if(!t||!a.mapInstance)return;let o=ka(t);if(!a.spotlightMaskEnabled){o&&(typeof o._cancelScheduledRedraw=="function"&&o._cancelScheduledRedraw(),o._redraw());return}if(!o){if(!mt)return;o=new mt,t.addLayer(o);return}e&&typeof o._scheduleRedraw=="function"?o._scheduleRedraw():o._redraw()}function Ta(e){let t=Number(e);Number.isNaN(t)&&(t=65),t=Math.max(10,Math.min(100,t)),a.spotlightOpacity=t/100,localStorage.setItem("spotlight_opacity",String(a.spotlightOpacity)),document.querySelectorAll(".spotlight-opacity-badge").forEach(n=>{n.innerText=`${t}%`}),document.querySelectorAll(".spotlight-opacity-slider").forEach(n=>{n.value=String(t)}),je({coalesce:!0}),D()}var qe=!1,We=!1;function Ma(e){let t=Number(e);Number.isNaN(t)&&(t=1),t=Math.max(.5,Math.min(20,t)),a.facilityRadiusMiles=t,localStorage.setItem("facility_radius_miles",String(t));let o=document.getElementById("radius-val-badge");o&&(o.innerText=`${t.toFixed(1)} mi`);let i=document.getElementById("facility-radius-slider");i&&(i.value=String(t)),K||(We=!0);let n=()=>{qe=!1;let r=We;We=!1,je(),typeof window.renderHazardPolygons=="function"&&window.renderHazardPolygons(a.currentAlerts),r&&D()};typeof requestAnimationFrame=="function"?qe||(qe=!0,requestAnimationFrame(n)):n()}function wt(e){a.spotlightMaskEnabled=!!e,localStorage.setItem("spotlight_mask_enabled",String(a.spotlightMaskEnabled));let t=document.getElementById("flyout-toggle-spotlight");t&&(t.checked=a.spotlightMaskEnabled);let o=a.layerGroups.facilitySpotlight;o&&a.mapInstance&&(a.spotlightMaskEnabled?a.mapInstance.hasLayer(o)||a.mapInstance.addLayer(o):a.mapInstance.hasLayer(o)&&a.mapInstance.removeLayer(o)),je(),D()}function To(e,t,o){a.sessionDisabledAlertTypes[e]||(a.sessionDisabledAlertTypes[e]=[]);let i=a.sessionDisabledAlertTypes[e],n=i.findIndex(r=>r.toLowerCase()===t.toLowerCase());o?n!==-1&&i.splice(n,1):n===-1&&i.push(t),document.querySelectorAll(`.map-alert-type-cb[data-provider="${e}"][data-alert-type="${t}"]`).forEach(r=>{r.checked=o}),q(),le(),D()}function Sa(e,t){let o=P[e];if(!o)return;let i=o.getDisabledTypes(t);a.sessionDisabledAlertTypes[e]=i,document.querySelectorAll(`.map-alert-threshold-select[data-provider="${e}"]`).forEach(n=>{n.value=String(t)}),q(),le(),D()}function Mo(){a.sessionDisabledAlertTypes=JSON.parse(JSON.stringify(a.systemConfig?.disabledAlertTypes||{}));let e=a.systemConfig?.spc?.minRiskLevel!==void 0?a.systemConfig.spc.minRiskLevel:2;a.sessionDisabledAlertTypes.spc=P.spc.getDisabledTypes(e);let t=a.systemConfig?.wpc?.minRiskLevel!==void 0?a.systemConfig.wpc.minRiskLevel:2;a.sessionDisabledAlertTypes.wpc=P.wpc.getDisabledTypes(t),se(),q(),le(),D(),B("Alert types reset to Settings page defaults","info")}function So(e,t){let o=P[e];if(o){if(t){let r=o.options[0].value;Sa(e,r)}else{let r=ee.find(d=>d.provider===e),s=r?r.categories.flatMap(d=>d.types.map(f=>f.key)):[];a.sessionDisabledAlertTypes[e]=[...s];let l=o.options[o.options.length-1].value;document.querySelectorAll(`.map-alert-threshold-select[data-provider="${e}"]`).forEach(d=>{d.value=String(l)}),q(),le(),D()}return}let i=ee.find(r=>r.provider===e);if(!i)return;let n=i.categories.flatMap(r=>r.types.map(s=>s.key));a.sessionDisabledAlertTypes[e]||(a.sessionDisabledAlertTypes[e]=[]),t?a.sessionDisabledAlertTypes[e]=[]:a.sessionDisabledAlertTypes[e]=[...n],se(),q(),le(),D()}function Fa(e){let t=(e||"").toLowerCase().trim();document.querySelectorAll("#flyout-alert-filters .map-filter-category-group").forEach(o=>{if(o.classList.contains("map-filter-dropdown-group")){let n=o.textContent.toLowerCase();o.style.display=!t||n.includes(t)?"":"none";return}let i=!1;o.querySelectorAll(".alert-type-label").forEach(n=>{let r=n.textContent.toLowerCase();!t||r.includes(t)?(n.style.display="",i=!0):n.style.display="none"}),o.style.display=!t||i?"":"none"})}function q(){let e=document.getElementById("map-alert-filter-count-badge");if(!e)return;let t=0;for(let o of Object.values(a.sessionDisabledAlertTypes||{}))Array.isArray(o)&&(t+=o.length);t===0?(e.innerText="All Active",e.style.background="rgba(34, 197, 94, 0.15)",e.style.color="#4ade80",e.style.borderColor="rgba(34, 197, 94, 0.3)"):(e.innerText=`${t} Disabled`,e.style.background="rgba(249, 115, 22, 0.18)",e.style.color="#fb923c",e.style.borderColor="rgba(249, 115, 22, 0.4)")}function se(){document.querySelectorAll(".map-alert-type-cb").forEach(e=>{let t=e.dataset.provider,o=e.dataset.alertType,n=(a.sessionDisabledAlertTypes[t]||[]).some(s=>s.toLowerCase()===o.toLowerCase());e.checked=!n,e.disabled=!1;let r=e.closest(".alert-type-label");r&&(r.style.opacity="1",r.style.cursor="pointer",r.style.pointerEvents="auto")}),Object.keys(P).forEach(e=>{let o=P[e].getCurrentValue();document.querySelectorAll(`.map-alert-threshold-select[data-provider="${e}"]`).forEach(i=>{i.value=String(o),i.disabled=!1,i.style.opacity="1",i.style.cursor="pointer",i.style.pointerEvents="auto"}),document.querySelectorAll(`.map-filter-dropdown-group[data-provider="${e}"]`).forEach(i=>{i.style.opacity="1"})}),document.querySelectorAll(".map-filter-provider-block").forEach(e=>{let t=e.querySelector('button[data-click-action="setAllMapAlertTypesForProvider"]');if(t){let o=t.dataset?.actionArg||t.getAttribute("data-action-arg");if(o){let i=Ae(o);e.querySelectorAll("button").forEach(r=>{r.disabled=!1,r.style.opacity="1",r.style.pointerEvents="auto"});let n=e.querySelector("span");if(n){let r=n.querySelector(".endpoint-muted-badge");i?r||(r=document.createElement("span"),r.className="endpoint-muted-badge",r.style.cssText="font-size: 9px; color: #38bdf8; font-weight: 600; margin-left: 6px; cursor: help; background: rgba(56, 189, 248, 0.12); padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(56, 189, 248, 0.25);",r.title="Notifications are disabled in Settings. Toggling this displays active hazards on the map only.",r.textContent="(Map Only \u2022 Alerts Muted)",n.appendChild(r)):r&&r.remove()}}}})}function le(){typeof window.renderHazardPolygons=="function"&&window.renderHazardPolygons(a.currentAlerts),typeof window.renderTropicalOnMap=="function"&&window.renderTropicalOnMap(a.currentTropicalStorms),typeof window.renderAlertSidebar=="function"&&window.renderAlertSidebar(a.currentAlerts),a.currentFacilities&&a.currentFacilities.length>0&&typeof window.renderFacilityMarkers=="function"&&window.renderFacilityMarkers()}function Fo(){if(a.mapInstance)return;if(typeof L>"u"){Me();return}Oe();let e=L.map("map-container",{center:[33.8361,-81.1637],zoom:8,minZoom:4,maxZoom:19,maxBounds:[[-85,-1/0],[85,1/0]],maxBoundsViscosity:.9,worldCopyJump:!1,zoomControl:!1});a.mapInstance=e,L.control.zoom({position:"topright"}).addTo(e);let t=L.Control.extend({options:{position:"topright"},onAdd:function(){let p=L.DomUtil.create("div","leaflet-bar leaflet-control leaflet-control-locate"),c=L.DomUtil.create("a","leaflet-control-locate-btn",p);return c.href="#",c.title="My Location",c.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="8" stroke-opacity="0.45"/></svg>',c.setAttribute("role","button"),c.setAttribute("aria-label","My Location"),L.DomEvent.disableClickPropagation(p),L.DomEvent.on(c,"click",y=>{L.DomEvent.preventDefault(y),Aa()}),p}});new t().addTo(e);let o=L.Control.extend({options:{position:"topright"},onAdd:function(){let p=L.DomUtil.create("div","leaflet-bar leaflet-control leaflet-control-basemap"),c=L.DomUtil.create("a","leaflet-control-basemap-btn",p);c.href="#",c.title="Switch Basemap",c.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',c.setAttribute("role","button"),c.setAttribute("aria-label","Switch Basemap");let y=L.DomUtil.create("div","basemap-control-popover",p);y.id="basemap-control-popover";let v=localStorage.getItem("preferred_basemap")||"\u{1F311} Dark Mode (OpenStreetMap)";return y.innerHTML=`
        <div style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.08);">\u{1F5FA}\uFE0F Basemap</div>
        <div style="display: flex; flex-direction: column; gap: 4px;">
          ${Object.keys(a.baseMaps||{}).map(b=>`
            <div class="basemap-radio-option ${b===v?"selected":""}" data-basemap="${u(b)}" data-click-action="selectBasemap" data-action-arg="${u(b)}">
              <div class="basemap-radio-circle"></div>
              <span>${u(b)}</span>
            </div>
          `).join("")}
        </div>
      `,L.DomEvent.disableClickPropagation(p),te(y),L.DomEvent.on(c,"click",b=>{L.DomEvent.preventDefault(b),yt(b)}),p}}),i=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19}),n=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19,className:"leaflet-osm-dark"}),r=L.tileLayer("https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}",{attribution:'&copy; <a href="https://www.usgs.gov/">USGS</a> The National Map',maxNativeZoom:16,maxZoom:19}),s=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{attribution:"Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community",maxZoom:19}),l=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",{attribution:"Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), and the GIS User Community",maxZoom:19});a.baseMaps={"\u{1F5FA}\uFE0F Street Map (OpenStreetMap)":i,"\u{1F311} Dark Mode (OpenStreetMap)":n,"\u{1F6F0}\uFE0F Satellite Imagery (ESRI)":s,"\u{1F3D4}\uFE0F Topographic Relief (USGS)":r,"\u{1F9ED} World Topographic (ESRI)":l};for(let[p,c]of Ce.entries())c.detach(p);Ce.clear();for(let p of Object.values(a.baseMaps)){let c=Se({threshold:3,windowMs:4e3,isActive:()=>a.activeBaseMapLayer===p,onDegraded:y=>{z("basemap",{label:"Basemap Tiles",statusText:`${y} failed`,severity:"warning",onRetry:()=>{c.reset(),typeof p.redraw=="function"&&p.redraw()},secondaryAction:{label:"Switch Basemap",onClick:()=>{yt()}}})},onRecovered:()=>{G("basemap")}});c.attach(p),Ce.set(p,c)}new o().addTo(e);let d=localStorage.getItem("preferred_basemap")||"\u{1F311} Dark Mode (OpenStreetMap)";if(a.activeBaseMapLayer=a.baseMaps[d]||n,a.activeBaseMapLayer.addTo(e),!document.getElementById("noaa-map-patterns")){let p=document.createElementNS("http://www.w3.org/2000/svg","svg");p.id="noaa-map-patterns",p.setAttribute("style","position: absolute; width: 0; height: 0; pointer-events: none; overflow: hidden;"),p.setAttribute("aria-hidden","true"),p.innerHTML=`
      <defs>
        <pattern id="noaa-hatch-yellow" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#eab308" stroke-width="1.8" />
        </pattern>
        <pattern id="noaa-hatch-orange" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#f97316" stroke-width="1.8" />
        </pattern>
        <pattern id="noaa-hatch-red" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#ef4444" stroke-width="1.8" />
        </pattern>
      </defs>
    `,document.body.appendChild(p)}if(!e.getPane("pastTornadoesRadarPane")){let p=e.createPane("pastTornadoesRadarPane");p.style.zIndex="450"}if(!e.getPane("pastTornadoesVerifiedPane")){let p=e.createPane("pastTornadoesVerifiedPane");p.style.zIndex="460"}if(!e.getPane("flightsPane")){let p=e.createPane("flightsPane");p.style.zIndex="470",p.style.pointerEvents="none"}if(!e.getPane("facilityPane")){let p=e.createPane("facilityPane");p.style.zIndex="650"}a.layerGroups.facilitySpotlight=L.layerGroup(),a.layerGroups.facility=L.layerGroup().addTo(e),a.layerGroups.viewportAlerts=L.layerGroup(),a.layerGroups.radar=L.layerGroup().addTo(e),a.layerGroups.severe=L.layerGroup().addTo(e),a.layerGroups.earthquake=L.layerGroup().addTo(e),a.layerGroups.wildfire=L.layerGroup().addTo(e),a.layerGroups.thermalHotspots=L.layerGroup(),a.layerGroups.river=L.layerGroup(),a.layerGroups.buoy=L.layerGroup(),a.layerGroups.tides=L.layerGroup(),a.layerGroups.wpc=L.layerGroup().addTo(e),a.layerGroups.tropicalStorms=L.layerGroup().addTo(e),a.layerGroups.tropicalDisturbances=L.layerGroup().addTo(e),a.layerGroups.spaghetti=L.layerGroup().addTo(e),a.layerGroups.flights=L.layerGroup(),a.layerGroups.pastTornadoes=L.layerGroup(),da(),a.radarEnabled&&!a.radarLayer&&typeof window.initAnimatedRadar=="function"&&window.initAnimatedRadar(),xa();let f=typeof e.getPane=="function"?e.getPane("popupPane"):null;f&&te(f),e.on("popupopen",p=>{let c=p?.popup?.getElement?.();if(!c)return;let y=c.querySelector?.(".leaflet-popup-content-wrapper");y&&te(y),te(c)}),e.on("click",p=>{let c=document.getElementById("basemap-control-popover");c&&c.classList.remove("open"),a.activeFlyout&&j(),U()&&a.mobileLayerSheetOpen&&ve(!1),typeof window.handleMapPointClick=="function"&&window.handleMapPointClick(p.latlng,null,p)}),e.on("popupopen",p=>{let c=p?.popup?.getElement?.();c&&Ia(c)}),e.on("contextmenu",p=>{p.originalEvent&&typeof p.originalEvent.preventDefault=="function"&&p.originalEvent.preventDefault();let c=document.getElementById("basemap-control-popover");c&&c.classList.remove("open"),U()&&a.mobileLayerSheetOpen&&ve(!1),typeof window.placeContextMenuPin=="function"&&p.latlng&&window.placeContextMenuPin(p.latlng)}),e.on("popupclose",()=>{typeof window.unhighlightHazardGeometry=="function"&&window.unhighlightHazardGeometry()}),e.on("zoomend",()=>{typeof window.renderFacilityMarkers=="function"&&window.renderFacilityMarkers(),be()}),e.on("moveend",()=>{a.viewportAlertsUserEnabled&&e.getZoom()>=8&&(typeof window.scheduleViewportAlertsRender=="function"?window.scheduleViewportAlertsRender():typeof window.renderViewportAlerts=="function"&&window.renderViewportAlerts()),typeof window.scheduleOnDemandMapLayersRefresh=="function"&&window.scheduleOnDemandMapLayersRefresh()})}var ht=new WeakSet;function Ia(e){!e||ht.has(e)||typeof e.addEventListener!="function"||(ht.add(e),e.addEventListener("click",t=>{let o=t.target?.closest?.("[data-action]");if(!o||!e.contains(o))return;let i=o.dataset.action;if(i==="show-alert-detail")typeof window.showAlertDetailModal=="function"&&window.showAlertDetailModal(o.dataset.alertId);else if(i==="toggle-facility-drawer")typeof window.toggleFacilityDrawer=="function"&&window.toggleFacilityDrawer(o.dataset.facilityId);else if(i==="toggle-tropical-desc")t.stopPropagation(),typeof window.toggleTropicalDesc=="function"&&window.toggleTropicalDesc(o.dataset.domKey);else if(i==="add-flight-filter-chip")typeof window.addFlightFilterChip=="function"&&window.addFlightFilterChip(o.dataset.filterField,o.dataset.filterValue);else if(i==="follow-flight")t.stopPropagation(),typeof window.startFollowingFlightByHex=="function"&&window.startFollowingFlightByHex(o.dataset.flightHex);else if(i==="switch-popup-tab"){t.stopPropagation();let n=o.dataset.popupTab,r=o.closest?.(".unified-intersection-popup")||e;if(!n||!r||typeof r.querySelectorAll!="function")return;r.dataset.activeTab=n;for(let s of r.querySelectorAll("[data-popup-tab]")){let l=s.dataset.popupTab===n;s.classList.toggle("active",l),s.setAttribute("aria-selected",l?"true":"false")}for(let s of r.querySelectorAll("[data-popup-panel]")){let l=s.dataset.popupPanel===n;s.classList.toggle("active",l),s.style.display=l?"":"none"}}}),e.addEventListener("mouseover",t=>{let o=t.target?.closest?.("[data-highlight-hazard-id]");!o||!e.contains(o)||o.contains(t.relatedTarget)||typeof window.highlightHazardGeometry=="function"&&window.highlightHazardGeometry(o.dataset.highlightHazardId)}),e.addEventListener("mouseout",t=>{let o=t.target?.closest?.("[data-highlight-hazard-id]");!o||!e.contains(o)||o.contains(t.relatedTarget)||typeof window.unhighlightHazardGeometry=="function"&&window.unhighlightHazardGeometry()}),e.addEventListener("touchstart",t=>{let o=t.target?.closest?.("[data-highlight-hazard-id]");!o||!e.contains(o)||typeof window.highlightHazardGeometry=="function"&&window.highlightHazardGeometry(o.dataset.highlightHazardId)},{passive:!0}))}export{Ra as a,Pe as b,z as c,G as d,Pa as e,rt as f,Ut as g,_t as h,Ga as i,Ua as j,_a as k,dt as l,ct as m,pt as n,Ve as o,Ya as p,Ja as q,Xa as r,eo as s,to as t,ao as u,oo as v,io as w,no as x,ro as y,so as z,lo as A,co as B,bo as C,vo as D,m as E,xo as F,D as G,da as H,ua as I,fa as J,ve as K,ga as L,j as M,Ao as N,Lo as O,ya as P,ko as Q,ma as R,ha as S,wa as T,be as U,je as V,Ta as W,Ma as X,wt as Y,To as Z,Sa as _,Mo as $,So as aa,Fa as ba,q as ca,se as da,Fo as ea};
