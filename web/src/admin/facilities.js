// web/src/admin/facilities.js
// Facility management, interactive grid editing, batch NWS zone resolution, and CSV tools.

import { state } from "../core/state.js";
import {
  escapeHtml,
  sanitizeHttpUrl,
  showToast,
  showConfirmDialog,
  setControlBusy,
  getFacilityCoords,
  populateGroupSelect,
  isCountyCode,
  lookupCountyNameFromCode,
  cleanCountyName,
  normalizeStateCode,
  resolveFacilityGroup
} from "../core/utils.js";
import { logDiagnostic } from "../core/diagnostics.js";
import {
  openModal,
  closeModal,
  isModalOpen,
  openProgressModal,
  updateProgressModal,
  setProgressStep,
  completeProgressModal,
  failProgressModal,
  closeProgressModal
} from "../core/modal.js";
import { apiRequest, formatApiError } from "../core/api.js";
import { renderInlineError } from "../core/errorBanner.js";
import { renderIconButton } from "../core/a11yControls.js";
import { clearFieldError, clearFormErrors, renderErrorSummary, setFieldError } from "../core/formValidation.js";
import {
  normalizeAddressCandidate,
  searchAddressCandidates,
  geocodeAddressWithFallbacks,
  isAbortError
} from "../core/geocoder.js";

import { getCssToken } from "../core/theme-tokens.js";

export { normalizeAddressCandidate };

export let isFacilityGridEditMode = false;
const facilityZoneCache = new Map();

// --- MUTATION IN-FLIGHT GUARDS & MODAL DIRTY STATE ---
let isSavingFacility = false;
let isSavingFacilityGrid = false;
let isDeletingSelectedFacilities = false;
const deletingFacilityIds = new Set();
let facilityFormInitialSnapshot = null;
let isConfirmingFacilityDiscard = false;

const FACILITY_FORM_FIELD_IDS = [
  "fac-id",
  "fac-name",
  "fac-group",
  "fac-address",
  "fac-city",
  "fac-state",
  "fac-zip",
  "fac-county",
  "fac-lat",
  "fac-lon",
  "fac-wfo",
  "fac-county-fips",
  "fac-zone-ugc",
  "fac-fire-zone",
  "fac-radar"
];

const FACILITY_MANUAL_FIELD_IDS = [
  "fac-id",
  "fac-name",
  "fac-group",
  "fac-address",
  "fac-city",
  "fac-state",
  "fac-zip",
  "fac-lat",
  "fac-lon"
];

function captureFacilityFormSnapshot() {
  const snapshot = {};
  for (const fieldId of FACILITY_FORM_FIELD_IDS) {
    const el = document.getElementById(fieldId);
    snapshot[fieldId] = el ? String(el.value ?? "") : "";
  }
  return snapshot;
}

function isFacilityFormDirty() {
  if (!facilityFormInitialSnapshot) return false;
  for (const fieldId of FACILITY_FORM_FIELD_IDS) {
    const el = document.getElementById(fieldId);
    const current = el ? String(el.value ?? "") : "";
    if (current !== facilityFormInitialSnapshot[fieldId]) {
      return true;
    }
  }
  return false;
}

function areManualFacilityFieldsUnchanged(snapshot) {
  if (!snapshot) return false;
  for (const fieldId of FACILITY_MANUAL_FIELD_IDS) {
    const el = document.getElementById(fieldId);
    const current = el ? String(el.value ?? "") : "";
    if (current !== snapshot[fieldId]) {
      return false;
    }
  }
  return true;
}

async function confirmDiscardFacilityChanges() {
  if (isSavingFacility || isConfirmingFacilityDiscard) return false;
  isConfirmingFacilityDiscard = true;
  try {
    const confirmed = await showConfirmDialog({
      title: "Discard Unsaved Changes",
      message: "You have unsaved changes in this facility form. Discard them and close?",
      confirmLabel: "Discard Changes",
      cancelLabel: "Keep Editing",
      danger: true
    });
    if (confirmed && !isSavingFacility) {
      closeFacilityModal({ force: true });
      return true;
    }
    return false;
  } finally {
    isConfirmingFacilityDiscard = false;
  }
}

// --- ADDRESS AUTOCOMPLETE & TYPEAHEAD STATE ---
let addressSuggestions = [];
let selectedSuggestionIndex = -1;
let addressSearchDebounceTimer = null;
let addressAutofillActiveRequestId = 0;
let addressAutofillAbortController = null;
let addressAutofillInitialized = false;

function cancelAddressAutofillRequest() {
  if (addressSearchDebounceTimer) {
    clearTimeout(addressSearchDebounceTimer);
    addressSearchDebounceTimer = null;
  }
  if (addressAutofillAbortController) {
    try {
      addressAutofillAbortController.abort();
    } catch {}
    addressAutofillAbortController = null;
  }
  addressAutofillActiveRequestId++;
}

// --- FACILITY GRID EDIT MODE ---
export async function toggleFacilityGridEditMode() {
  if (!isFacilityGridEditMode) {
    isFacilityGridEditMode = true;
    state.isFacilityGridEditMode = true;
    const btn = document.getElementById("btn-toggle-facility-grid");
    const cancelBtn = document.getElementById("btn-cancel-facility-grid");
    const delSelBtn = document.getElementById("btn-delete-selected-facilities");
    if (btn) {
      btn.innerHTML = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg><span>Save Grid</span>`;
      btn.classList.remove("btn-secondary");
      btn.classList.add("btn-primary");
    }
    if (cancelBtn) cancelBtn.style.display = "inline-block";
    if (delSelBtn) {
      delSelBtn.style.display = "inline-block";
      delSelBtn.disabled = true;
      delSelBtn.style.opacity = "0.5";
    }
    await loadAdminFacilities();
    updateSelectedFacilitiesCount();
  } else {
    await saveFacilityGridChanges();
  }
}

export async function cancelFacilityGridEditMode() {
  if (isSavingFacilityGrid) return;
  isFacilityGridEditMode = false;
  state.isFacilityGridEditMode = false;
  const btn = document.getElementById("btn-toggle-facility-grid");
  const cancelBtn = document.getElementById("btn-cancel-facility-grid");
  const delSelBtn = document.getElementById("btn-delete-selected-facilities");
  if (btn) {
    btn.innerHTML = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg><span>Edit Grid</span>`;
    btn.classList.remove("btn-primary", "btn-success");
    btn.classList.add("btn-secondary");
  }
  if (cancelBtn) cancelBtn.style.display = "none";
  if (delSelBtn) delSelBtn.style.display = "none";
  const selectAllCb = document.getElementById("select-all-facilities-cb");
  if (selectAllCb) {
    selectAllCb.checked = false;
    selectAllCb.indeterminate = false;
  }
  renderErrorSummary(document.getElementById("facility-grid-error-summary"), []);
  await loadAdminFacilities();
}

export function toggleSelectAllFacilities(checked) {
  const cbs = document.querySelectorAll("#facilities-table-body .fac-select-cb");
  cbs.forEach((cb) => {
    cb.checked = checked;
  });
  updateSelectedFacilitiesCount();
}

export function updateSelectedFacilitiesCount() {
  const checked = document.querySelectorAll("#facilities-table-body .fac-select-cb:checked");
  const countSpan = document.getElementById("selected-facilities-count");
  if (countSpan) countSpan.textContent = String(checked.length);

  const btn = document.getElementById("btn-delete-selected-facilities");
  if (btn) {
    if (checked.length > 0) {
      btn.disabled = false;
      btn.style.opacity = "1";
    } else {
      btn.disabled = true;
      btn.style.opacity = "0.5";
    }
  }

  const selectAllCb = document.getElementById("select-all-facilities-cb");
  const allCbs = document.querySelectorAll("#facilities-table-body .fac-select-cb");
  if (selectAllCb && allCbs.length > 0) {
    if (checked.length === 0) {
      selectAllCb.checked = false;
      selectAllCb.indeterminate = false;
    } else if (checked.length === allCbs.length) {
      selectAllCb.checked = true;
      selectAllCb.indeterminate = false;
    } else {
      selectAllCb.checked = false;
      selectAllCb.indeterminate = true;
    }
  }
}

export async function deleteSelectedFacilities() {
  if (isDeletingSelectedFacilities) return;
  const checked = Array.from(document.querySelectorAll("#facilities-table-body .fac-select-cb:checked"));
  const ids = checked.map((cb) => cb.getAttribute("data-fac-id")).filter(Boolean);
  if (ids.length === 0) {
    showToast("No facilities selected for deletion.", "warning");
    return;
  }

  isDeletingSelectedFacilities = true;
  let restoreBtn = null;
  let confirmed = false;
  try {
    confirmed = await showConfirmDialog({
      title: "Delete Selected Facilities",
      message: `Are you sure you want to delete ${ids.length} selected facility location${ids.length === 1 ? "" : "s"}? This action cannot be undone.`,
      confirmLabel: "Delete Selected",
      danger: true
    });
    if (!confirmed) {
      return;
    }

    const delSelBtn = document.getElementById("btn-delete-selected-facilities");
    restoreBtn = setControlBusy(delSelBtn, "Deleting...");

    await apiRequest("/api/facilities", {
      method: "DELETE",
      body: { ids }
    });
    showToast(`Successfully deleted ${ids.length} facility location${ids.length === 1 ? "" : "s"}.`, "success");
    logDiagnostic("info", "FAC", `Batch deleted ${ids.length} facilities: ${ids.join(", ")}`);
    await loadAdminFacilities();
    if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
    if (typeof window.loadAdminGroups === "function") await window.loadAdminGroups();
  } catch (err) {
    const msg = formatApiError(err);
    showToast(`Failed to delete facilities: ${msg}`, "error");
    logDiagnostic("error", "FAC", `Failed to batch delete facilities: ${msg}`);
  } finally {
    isDeletingSelectedFacilities = false;
    if (restoreBtn) restoreBtn();
    if (confirmed) updateSelectedFacilitiesCount();
  }
}

function setGridCellInvalid(input, message, errorId = "") {
  if (!input) return;
  setFieldError(input, message, {
    invalidClass: "grid-edit-invalid",
    errorId
  });
}

function clearGridCellInvalid(input) {
  if (!input) return;
  clearFieldError(input, { invalidClass: "grid-edit-invalid" });
}

export async function saveFacilityGridChanges() {
  if (isSavingFacilityGrid) return;
  const summaryEl = document.getElementById("facility-grid-error-summary");
  renderErrorSummary(summaryEl, []);
  const rows = document.querySelectorAll("#facilities-table-body tr[data-fac-id]");
  const updates = [];
  const validationErrors = [];
  let firstInvalidInput = null;
  const facilitiesById = new Map();
  for (const facility of state.currentFacilities || []) {
    if (facility && facility.id != null && !facilitiesById.has(facility.id)) {
      facilitiesById.set(facility.id, facility);
    }
  }

  rows.forEach((row) => {
    const id = row.getAttribute("data-fac-id");
    const existing = facilitiesById.get(id) || {};
    const isForeign = Boolean(
      !state.currentUser?.isSysAdmin &&
        existing.ownerUid &&
        state.currentUser?.uid &&
        existing.ownerUid !== state.currentUser.uid
    );
    if (isForeign || !id) return;

    const nameInput = row.querySelector(".fac-grid-name");
    const groupSelect = row.querySelector(".fac-grid-group");
    const addrInput = row.querySelector(".fac-grid-address");
    const countyInput = row.querySelector(".fac-grid-county");
    const latInput = row.querySelector(".fac-grid-lat");
    const lonInput = row.querySelector(".fac-grid-lon");

    clearGridCellInvalid(nameInput);
    clearGridCellInvalid(addrInput);
    clearGridCellInvalid(countyInput);
    clearGridCellInvalid(latInput);
    clearGridCellInvalid(lonInput);

    const name = nameInput ? String(nameInput.value ?? "").trim() : String(existing.name || "").trim();
    const groupId = groupSelect ? groupSelect.value || null : existing.groupId || null;
    const address = addrInput ? String(addrInput.value ?? "").trim() : String(existing.address || "").trim();
    const county = countyInput ? String(countyInput.value ?? "").trim() : String(existing.county || "").trim();
    const latRaw = latInput ? String(latInput.value ?? "").trim() : String(existing.lat ?? existing.latitude ?? "");
    const lonRaw = lonInput ? String(lonInput.value ?? "").trim() : String(existing.lon ?? existing.longitude ?? "");
    const lat = Number(latRaw);
    const lon = Number(lonRaw);

    const safeRowId = String(id).replace(/[^a-zA-Z0-9_-]/g, "_");
    let rowValid = true;
    if (!name) {
      const msg = `Facility ${id}: Enter a facility name.`;
      validationErrors.push({ input: nameInput, message: msg });
      setGridCellInvalid(nameInput, msg, `fac-grid-${safeRowId}-name-error`);
      if (!firstInvalidInput) firstInvalidInput = nameInput;
      rowValid = false;
    }

    if (latRaw === "" || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      const msg = `Facility ${id}: Enter a latitude between -90 and 90.`;
      validationErrors.push({ input: latInput, message: msg });
      setGridCellInvalid(latInput, msg, `fac-grid-${safeRowId}-lat-error`);
      if (!firstInvalidInput) firstInvalidInput = latInput;
      rowValid = false;
    }

    if (lonRaw === "" || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      const msg = `Facility ${id}: Enter a longitude between -180 and 180.`;
      validationErrors.push({ input: lonInput, message: msg });
      setGridCellInvalid(lonInput, msg, `fac-grid-${safeRowId}-lon-error`);
      if (!firstInvalidInput) firstInvalidInput = lonInput;
      rowValid = false;
    }

    if (rowValid) {
      const clearedAddress = Boolean(addrInput && address === "");
      updates.push({
        ...existing,
        id,
        name,
        groupId,
        address,
        ...(clearedAddress ? { city: "", state: "", zip: "" } : {}),
        county,
        lat,
        lon
      });
    }
  });

  if (validationErrors.length > 0) {
    renderErrorSummary(summaryEl, validationErrors, {
      title: "Fix the following facility grid errors before saving:"
    });
    firstInvalidInput?.focus?.();
    return;
  }

  isSavingFacilityGrid = true;
  const btn = document.getElementById("btn-toggle-facility-grid");
  const cancelBtn = document.getElementById("btn-cancel-facility-grid");
  const delSelBtn = document.getElementById("btn-delete-selected-facilities");
  const restoreToggleBtn = setControlBusy(btn, "Saving...");
  const restoreCancelBtn = setControlBusy(cancelBtn);

  try {
    await apiRequest("/api/facilities", {
      method: "POST",
      body: updates
    });
    showToast(`Saved ${updates.length} facilities successfully!`, "success");
    isFacilityGridEditMode = false;
    state.isFacilityGridEditMode = false;
    restoreToggleBtn();
    restoreCancelBtn();
    if (btn) {
      btn.innerHTML = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg><span>Edit Grid</span>`;
      btn.classList.remove("btn-primary", "btn-success");
      btn.classList.add("btn-secondary");
    }
    if (cancelBtn) cancelBtn.style.display = "none";
    if (delSelBtn) delSelBtn.style.display = "none";
    await loadAdminFacilities();
    if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
    if (typeof window.loadAdminGroups === "function") await window.loadAdminGroups();
  } catch (err) {
    showToast(`Failed to save facilities: ${formatApiError(err)}`, "error");
  } finally {
    isSavingFacilityGrid = false;
    restoreToggleBtn();
    restoreCancelBtn();
  }
}

// --- ZONE ENRICHMENT & METADATA ---
export async function resolveFacilityZones(fac) {
  const coords = getFacilityCoords(fac);
  if (!coords) return null;
  const { lat, lon } = coords;

  try {
    const data = await apiRequest(`/api/zones/resolve?lat=${lat}&lon=${lon}`, { logErrors: false });
    return data?.zones || data || null;
  } catch {
    return null;
  }
}

export const ZONE_RESOLVE_BATCH_SIZE = 20;

export async function resolveFacilityZonesBatch(facilities) {
  const resultMap = new Map();
  if (!Array.isArray(facilities) || facilities.length === 0) return resultMap;

  const locations = [];
  for (let i = 0; i < facilities.length; i++) {
    const fac = facilities[i];
    if (!fac) continue;
    const coords = getFacilityCoords(fac);
    if (!coords?.lat || !coords.lon) continue;
    const key = fac.id != null && String(fac.id) !== "" ? fac.id : `__idx_${i}`;
    locations.push({ id: key, lat: coords.lat, lon: coords.lon });
  }
  if (locations.length === 0) return resultMap;

  try {
    const data = await apiRequest("/api/zones/resolve", {
      method: "POST",
      body: { locations }
    });
    const results = Array.isArray(data?.results) ? data.results : [];
    for (const entry of results) {
      if (!entry || entry.id === undefined || entry.id === null) continue;
      const hasZoneData = Boolean(
        entry.wfo ||
          entry.countyFips ||
          entry.county ||
          entry.countyName ||
          entry.zoneUgc ||
          entry.zone ||
          entry.fireZone ||
          entry.fire ||
          entry.radarStation ||
          entry.radar
      );
      if (hasZoneData) {
        resultMap.set(String(entry.id), entry);
      }
    }
  } catch {
    // Best-effort zone resolution; callers fall back gracefully on batch errors
  }

  return resultMap;
}

export async function queueResolveFacilityZones(facilities) {
  const unresolved = (Array.isArray(facilities) ? facilities : []).filter((f) => {
    if (!f?.id || facilityZoneCache.has(f.id)) return false;
    const coords = getFacilityCoords(f);
    return Boolean(coords?.lat && coords.lon);
  });
  if (unresolved.length === 0) return;

  for (let i = 0; i < unresolved.length; i += ZONE_RESOLVE_BATCH_SIZE) {
    const batch = unresolved.slice(i, i + ZONE_RESOLVE_BATCH_SIZE).filter((f) => !facilityZoneCache.has(f.id));
    if (batch.length === 0) continue;

    const resolvedMap = await resolveFacilityZonesBatch(batch);
    for (const fac of batch) {
      const zones = resolvedMap.get(String(fac.id));
      if (zones) {
        facilityZoneCache.set(fac.id, zones);
        const cell = typeof document !== "undefined" ? document.getElementById(`fac-zone-${fac.id}`) : null;
        if (cell) {
          cell.innerHTML = renderZoneBadgesHtml(zones, fac);
        }
      }
    }
  }
}

const boundFacilityContainers = new WeakSet();
const selectableGroupOptionsCache = new WeakMap();

function getSelectableGroupOptionsData(groups = state.currentGroups) {
  if (!Array.isArray(groups) || groups.length === 0) {
    return { byId: new Map(), optionsHtml: "" };
  }
  const cached = selectableGroupOptionsCache.get(groups);
  if (cached && cached.length === groups.length) {
    return cached;
  }

  const byId = new Map();
  const optionParts = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (!g || g.isMasterRoot || String(g.id).startsWith("root:")) continue;
    const escapedId = escapeHtml(g.id);
    const escapedName = escapeHtml(g.name);
    if (!byId.has(g.id)) {
      byId.set(g.id, { escapedId, escapedName });
    }
    optionParts.push(`<option value="${escapedId}">${escapedName}</option>`);
  }

  const data = {
    length: groups.length,
    byId,
    optionsHtml: optionParts.join("")
  };
  selectableGroupOptionsCache.set(groups, data);
  return data;
}

export function hydrateGridGroupSelect(selectEl, groups = state.currentGroups) {
  if (!selectEl || selectEl.getAttribute?.("data-group-options-hydrated") === "true") {
    return false;
  }
  const currentValue = selectEl.value ?? "";
  const { optionsHtml } = getSelectableGroupOptionsData(groups);
  selectEl.innerHTML = optionsHtml;
  selectEl.value = currentValue;
  selectEl.setAttribute?.("data-group-options-hydrated", "true");
  return true;
}

export function bindFacilitiesTableDelegation(tbody) {
  if (!tbody || boundFacilityContainers.has(tbody) || typeof tbody.addEventListener !== "function") return;
  boundFacilityContainers.add(tbody);

  const handleGroupSelectHydration = (e) => {
    const select = e.target?.closest?.(".fac-grid-group");
    if (!select || !tbody.contains(select)) return;
    hydrateGridGroupSelect(select);
  };

  tbody.addEventListener("focusin", handleGroupSelectHydration);
  tbody.addEventListener("mousedown", handleGroupSelectHydration);
  tbody.addEventListener("keydown", handleGroupSelectHydration);

  tbody.addEventListener("click", (e) => {
    const btn = e.target?.closest?.("[data-action]");
    if (!btn || !tbody.contains(btn) || btn.disabled) return;
    const action = btn.dataset.action;
    if (action === "toggle-zone-popover") {
      toggleZoneCodesPopover(e, btn);
    } else if (action === "zone-code-detail") {
      openZoneCodeDetail(e, btn.dataset.zoneType, btn.dataset.zoneCode, btn.dataset.facId);
    } else if (action === "edit-facility") {
      editFacility(btn.dataset.facId);
    } else if (action === "delete-facility") {
      deleteFacility(btn.dataset.facId, btn);
    }
  });

  tbody.addEventListener("mouseover", (e) => {
    const badge = e.target?.closest?.('[data-action="zone-code-detail"]');
    if (!badge || !tbody.contains(badge) || badge.contains(e.relatedTarget)) return;
    showZoneBadgeHover(
      { currentTarget: badge, target: badge },
      badge.dataset.zoneType,
      badge.dataset.zoneCode,
      badge.dataset.facId
    );
  });

  tbody.addEventListener("mouseout", (e) => {
    const badge = e.target?.closest?.('[data-action="zone-code-detail"]');
    if (!badge || !tbody.contains(badge) || badge.contains(e.relatedTarget)) return;
    hideZoneBadgeHover();
  });

  tbody.addEventListener("input", (e) => {
    const input = e.target?.closest?.(".grid-edit-invalid");
    if (!input || !tbody.contains(input)) return;
    clearGridCellInvalid(input);
  });
}

export function bindZoneDetailDelegation(body) {
  if (!body || boundFacilityContainers.has(body) || typeof body.addEventListener !== "function") return;
  boundFacilityContainers.add(body);

  body.addEventListener("click", (e) => {
    const btn = e.target?.closest?.('[data-action="copy-zone-code"]');
    if (!btn || !body.contains(btn)) return;
    copyZoneCodeToClipboard(btn.dataset.zoneCode);
  });
}

const ZONE_SUMMARY_FIELDS = [
  { type: "wfo", label: "WFO", keys: ["wfo"] },
  { type: "county", label: "County", keys: ["county", "countyFips"] },
  { type: "zone", label: "Forecast Zone", keys: ["zone", "zoneUgc"] },
  { type: "fire", label: "Fire Zone", keys: ["fire", "fireZone"] },
  { type: "radar", label: "Radar", keys: ["radar", "radarStation"] }
];

let activeZonePopoverTrigger = null;
let zonePopoverListenersDoc = null;
let zonePopoverBoundEl = null;

export function extractFacilityZoneEntries(codes) {
  if (!codes || typeof codes !== "object") return [];
  const entries = [];
  for (const field of ZONE_SUMMARY_FIELDS) {
    let raw = "";
    for (const key of field.keys) {
      if (codes[key]) {
        raw = String(codes[key]).trim();
        if (raw) break;
      }
    }
    if (raw) {
      entries.push({ type: field.type, label: field.label, code: raw });
    }
  }
  return entries;
}

function getZoneCodesForTrigger(trigger) {
  if (!trigger) return { entries: [], facId: "", facName: "" };
  const facId = trigger.dataset?.facId || "";
  const fac = (state.currentFacilities || []).find((f) => f.id === facId) || null;
  const facName = trigger.dataset?.facName || fac?.name || facId;

  const fromDataset = {
    wfo: trigger.dataset?.wfo || "",
    county: trigger.dataset?.county || "",
    zone: trigger.dataset?.zone || "",
    fire: trigger.dataset?.fire || "",
    radar: trigger.dataset?.radar || ""
  };
  const datasetEntries = extractFacilityZoneEntries(fromDataset);
  if (datasetEntries.length > 0) {
    return { entries: datasetEntries, facId, facName };
  }

  const cached = fac
    ? fac.wfo || fac.countyFips || fac.zoneUgc || fac.fireZone || fac.radarStation
      ? {
          wfo: fac.wfo,
          county: fac.countyFips,
          zone: fac.zoneUgc,
          fire: fac.fireZone,
          radar: fac.radarStation
        }
      : fac.zoneCodes || facilityZoneCache.get(fac.id)
    : facilityZoneCache.get(facId);
  return { entries: extractFacilityZoneEntries(cached), facId, facName };
}

function ensureZonePopoverGlobalListeners() {
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
  if (zonePopoverListenersDoc === document) return;
  zonePopoverListenersDoc = document;

  document.addEventListener("click", (e) => {
    if (!activeZonePopoverTrigger) return;
    const popover = document.getElementById("zone-codes-popover");
    if (!popover || popover.hidden) {
      activeZonePopoverTrigger = null;
      return;
    }
    const target = e.target;
    if (popover.contains?.(target) || activeZonePopoverTrigger.contains?.(target)) return;
    closeZoneCodesPopover({ restoreFocus: false });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !activeZonePopoverTrigger) return;
    const popover = document.getElementById("zone-codes-popover");
    if (!popover || popover.hidden) return;
    e.preventDefault?.();
    closeZoneCodesPopover({ restoreFocus: true });
  });
}

function getOrCreateZoneCodesPopover() {
  if (typeof document === "undefined") return null;
  let popover = document.getElementById("zone-codes-popover");
  if (!popover && typeof document.createElement === "function") {
    popover = document.createElement("div");
    popover.id = "zone-codes-popover";
    popover.className = "zone-codes-popover";
    popover.setAttribute?.("role", "dialog");
    popover.hidden = true;
    document.body?.appendChild?.(popover);
  }
  if (popover && zonePopoverBoundEl !== popover && typeof popover.addEventListener === "function") {
    zonePopoverBoundEl = popover;
    popover.addEventListener("click", (e) => {
      const btn = e.target?.closest?.("[data-action]");
      if (!btn || !popover.contains?.(btn)) return;
      const action = btn.dataset?.action;
      if (action === "close-zone-popover") {
        e.stopPropagation?.();
        closeZoneCodesPopover({ restoreFocus: true });
      } else if (action === "copy-zone-code") {
        e.stopPropagation?.();
        copyZoneCodeToClipboard(btn.dataset.zoneCode);
      } else if (action === "zone-code-detail") {
        e.stopPropagation?.();
        closeZoneCodesPopover({ restoreFocus: false });
        openZoneCodeDetail(e, btn.dataset.zoneType, btn.dataset.zoneCode, btn.dataset.facId);
      }
    });
  }
  return popover;
}

function positionZoneCodesPopover(popover, trigger) {
  if (!popover?.style || typeof trigger?.getBoundingClientRect !== "function") return;
  const rect = trigger.getBoundingClientRect();
  const vw = typeof window !== "undefined" ? window.innerWidth || 1280 : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight || 800 : 800;
  const popWidth = popover.offsetWidth || 316;
  const popHeight = popover.offsetHeight || 220;

  let left = rect.left;
  if (left + popWidth > vw - 12) {
    left = vw - popWidth - 12;
  }
  left = Math.max(12, left);

  let top = rect.bottom + 6;
  if (top + popHeight > vh - 12) {
    top = Math.max(12, rect.top - popHeight - 6);
  }

  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

export function closeZoneCodesPopover({ restoreFocus = false } = {}) {
  const prevTrigger = activeZonePopoverTrigger;
  activeZonePopoverTrigger = null;
  if (prevTrigger && typeof prevTrigger.setAttribute === "function") {
    prevTrigger.setAttribute("aria-expanded", "false");
  }
  if (typeof document !== "undefined") {
    const popover = document.getElementById("zone-codes-popover");
    if (popover) {
      popover.hidden = true;
      if (popover.style) popover.style.display = "none";
    }
  }
  if (restoreFocus && prevTrigger && typeof prevTrigger.focus === "function") {
    prevTrigger.focus();
  }
}

export function openZoneCodesPopover(trigger) {
  if (!trigger) return;
  const popover = getOrCreateZoneCodesPopover();
  if (!popover) return;
  ensureZonePopoverGlobalListeners();

  if (activeZonePopoverTrigger && activeZonePopoverTrigger !== trigger) {
    activeZonePopoverTrigger.setAttribute?.("aria-expanded", "false");
  }

  const { entries, facId, facName } = getZoneCodesForTrigger(trigger);
  const titleText = facName ? `NWS Codes · ${facName}` : "NWS Codes";
  const escapedFacId = escapeHtml(facId);

  const rowsHtml = entries
    .map(({ type, label, code }) => {
      const meta = ZONE_CODE_METADATA[type];
      const rawDocUrl = meta?.docUrl ? meta.docUrl(code) : "";
      const docUrl = sanitizeHttpUrl(rawDocUrl);
      const escapedCode = escapeHtml(code);
      const escapedLabel = escapeHtml(label);
      return `
        <div class="zone-popover-row">
          <span class="zone-popover-row-info">
            <span class="zone-popover-label">${escapedLabel}:</span>
            <span class="zone-popover-code">${escapedCode}</span>
          </span>
          <span class="zone-popover-actions">
            <button type="button" class="zone-popover-icon-btn"
              data-action="copy-zone-code"
              data-zone-code="${escapedCode}"
              aria-label="Copy ${escapedLabel} ${escapedCode}"
              title="Copy ${escapedCode}">
              <svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
            <button type="button" class="zone-popover-icon-btn"
              data-action="zone-code-detail"
              data-zone-type="${escapeHtml(type)}"
              data-zone-code="${escapedCode}"
              data-fac-id="${escapedFacId}"
              aria-label="Inspect ${escapedLabel} ${escapedCode} details"
              title="View ${escapedLabel} details">
              <svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
            </button>
            ${
              docUrl
                ? `<a class="zone-popover-icon-btn"
              href="${escapeHtml(docUrl)}"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open ${escapedLabel} ${escapedCode} on weather.gov"
              title="Open on weather.gov">
              <svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </a>`
                : ""
            }
          </span>
        </div>
      `;
    })
    .join("");

  popover.setAttribute?.("aria-label", titleText);
  popover.innerHTML = `
    <div class="zone-popover-header">
      <span class="zone-popover-title">${escapeHtml(titleText)}</span>
      <button type="button" class="zone-popover-close" data-action="close-zone-popover" aria-label="Close NWS codes popover">&times;</button>
    </div>
    <div class="zone-popover-list">
      ${rowsHtml || `<div class="zone-popover-row"><span class="zone-popover-label">No resolved NWS codes.</span></div>`}
    </div>
  `;

  popover.hidden = false;
  if (popover.style) popover.style.display = "block";
  activeZonePopoverTrigger = trigger;
  trigger.setAttribute?.("aria-expanded", "true");
  positionZoneCodesPopover(popover, trigger);
}

export function toggleZoneCodesPopover(event, trigger) {
  event?.stopPropagation?.();
  if (!trigger) return;
  const popover = typeof document !== "undefined" ? document.getElementById("zone-codes-popover") : null;
  if (activeZonePopoverTrigger === trigger && popover && !popover.hidden) {
    closeZoneCodesPopover({ restoreFocus: false });
  } else {
    openZoneCodesPopover(trigger);
  }
}

/** Warns when a location cannot be matched to NWS alerts that are issued by county or zone. */
export function renderZoneStatusWarningHtml(fac) {
  if (fac?.zoneCodesStatus === "pending") {
    return `<span class="zone-badge missing" title="NWS watches and advisories may be missed for this location until its county and zone codes are found. FarWarn retries automatically.">⚠ Alert codes missing, retrying</span>`;
  }
  if (fac?.zoneCodesStatus === "unavailable") {
    return `<span class="zone-badge missing" title="The National Weather Service has no county or zone for these coordinates, so watches and advisories cannot be matched. Check the coordinates.">⚠ No NWS codes here</span>`;
  }
  return "";
}

export function renderZoneBadgesHtml(codes, fac = null) {
  const warning = renderZoneStatusWarningHtml(fac);
  if (!codes) {
    return warning || `<span class="zone-badge loading">N/A</span>`;
  }

  const entries = extractFacilityZoneEntries(codes);
  if (entries.length === 0) {
    return warning || `<span style="color: var(--text-dim); font-size: var(--font-size-xs);">—</span>`;
  }

  const byType = Object.fromEntries(entries.map((entry) => [entry.type, entry.code]));
  const countLabel = entries.length === 1 ? "1 code" : `${entries.length} codes`;
  const primaryText = byType.wfo ? `WFO ${byType.wfo}` : `${entries[0].label} ${entries[0].code}`;
  const summaryText = `${primaryText} · ${countLabel}`;

  const escapedFacId = escapeHtml(fac?.id || "");
  const escapedFacName = escapeHtml(fac?.name || fac?.id || "");
  const dataAttrs = entries.map((entry) => `data-${entry.type}="${escapeHtml(entry.code)}"`).join(" ");

  const triggerHtml = `<button type="button" class="zone-summary-trigger" data-action="toggle-zone-popover" data-fac-id="${escapedFacId}" data-fac-name="${escapedFacName}" ${dataAttrs} aria-haspopup="dialog" aria-expanded="false" aria-controls="zone-codes-popover" title="Inspect and copy NWS alert &amp; zone codes"><span>${escapeHtml(summaryText)}</span><span class="zone-summary-caret" aria-hidden="true">▾</span></button>`;

  const parts = warning ? [warning, triggerHtml] : [triggerHtml];
  return `<div class="zone-badges-container">${parts.join("")}</div>`;
}

export async function enrichFacilitiesBatchWithProgress(facilities, isImport = true, options = {}) {
  const startPct = typeof options.startPct === "number" ? options.startPct : isImport ? 50 : 15;
  const endPct = typeof options.endPct === "number" ? options.endPct : 85;
  const total = facilities.length;
  if (total === 0) {
    return { total: 0, mappedCount: 0, unmappedRows: [] };
  }

  const CONCURRENCY = 6;
  const geocodeFailureReasons = new WeakMap();

  // Phase 1: Auto-geocode facilities missing valid coordinates using bounded concurrency
  const facilitiesNeedingGeocode = facilities.filter((fac) => {
    if (!fac) return false;
    const coords = getFacilityCoords(fac);
    return (!coords || (coords.lat === 0 && coords.lon === 0)) && Boolean(fac.address || (fac.city && fac.state));
  });

  const geocodeTotal = facilitiesNeedingGeocode.length;
  const geocodeSpan = geocodeTotal > 0 ? Math.round((endPct - startPct) * 0.35) : 0;
  const zoneStartPct = startPct + geocodeSpan;

  if (geocodeTotal > 0) {
    let geocoded = 0;
    const geocodeQueue = [...facilitiesNeedingGeocode];

    async function geocodeWorker() {
      while (geocodeQueue.length > 0) {
        const fac = geocodeQueue.shift();
        if (!fac) break;
        const fullQ = [fac.address, fac.city, fac.state, fac.zip].filter(Boolean).join(", ");
        try {
          const geo = await geocodeAddressQuery(fullQ);
          if (geo?.lat && geo.lon) {
            fac.lat = geo.lat;
            fac.lon = geo.lon;
            fac.latitude = geo.lat;
            fac.longitude = geo.lon;
            if (geo.city && !fac.city) fac.city = geo.city;
            if (geo.state && !fac.state) fac.state = geo.state;
            if (geo.zip && !fac.zip) fac.zip = geo.zip;
          } else {
            geocodeFailureReasons.set(fac, "Address not found (lat/lon missing)");
          }
        } catch (err) {
          geocodeFailureReasons.set(fac, `Geocoding failed: ${err?.message || "lookup error"}`);
        }
        geocoded++;
        const pct = Math.round(startPct + (geocoded / geocodeTotal) * geocodeSpan);
        updateProgressModal({
          percent: pct,
          subtext: `Geocoded ${geocoded} of ${geocodeTotal} addresses...`
        });
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, geocodeTotal) }, () => geocodeWorker());
    await Promise.all(workers);
  }

  // Track every row whose geocoding failed or that still lacks valid coordinates
  const unmappedRows = [];
  for (const fac of facilities) {
    if (!fac) continue;
    const coords = getFacilityCoords(fac);
    if (!coords) {
      const fullQ = [fac.address, fac.city, fac.state, fac.zip].filter(Boolean).join(", ");
      const reason =
        geocodeFailureReasons.get(fac) ||
        (fullQ ? "Address not found (lat/lon missing)" : "Missing coordinates and address");
      unmappedRows.push({
        id: fac.id || "",
        name: fac.name || "",
        address: fullQ,
        reason,
        facility: fac
      });
    }
  }

  // Phase 2: Resolve NWS zones in sequential chunks of 20 via POST /api/zones/resolve
  let completed = 0;
  for (let i = 0; i < total; i += ZONE_RESOLVE_BATCH_SIZE) {
    const chunk = facilities.slice(i, i + ZONE_RESOLVE_BATCH_SIZE);
    const resolvedMap = await resolveFacilityZonesBatch(chunk);
    const missingCountyFallback = [];

    for (let j = 0; j < chunk.length; j++) {
      const fac = chunk[j];
      if (!fac) continue;
      const coords = getFacilityCoords(fac);
      if (!coords?.lat || !coords.lon) continue;

      const key = fac.id != null && String(fac.id) !== "" ? String(fac.id) : `__idx_${j}`;
      const z = resolvedMap.get(key);
      if (z) {
        const wfo = z.wfo;
        const ctyFips = z.countyFips || (isCountyCode(z.county) ? z.county : "");
        const zone = z.zoneUgc || z.zone;
        const fire = z.fireZone || z.fire;
        const radar = z.radarStation || z.radar;
        const resolvedCounty = z.countyName || (!isCountyCode(z.county) ? z.county : "");

        if (wfo) fac.wfo = wfo;
        if (ctyFips) fac.countyFips = ctyFips;
        if (zone) fac.zoneUgc = zone;
        if (fire) fac.fireZone = fire;
        if (radar) fac.radarStation = radar;

        if (resolvedCounty) {
          fac.county = resolvedCounty;
        } else if (ctyFips && lookupCountyNameFromCode(ctyFips)) {
          fac.county = lookupCountyNameFromCode(ctyFips);
        }
      }

      // Fallback: If county is still missing or a raw county code, reverse geocode via Photon
      if (!fac.county || isCountyCode(fac.county)) {
        missingCountyFallback.push({ fac, coords });
      }
    }

    if (missingCountyFallback.length > 0) {
      const fallbackQueue = [...missingCountyFallback];
      async function photonWorker() {
        while (fallbackQueue.length > 0) {
          const item = fallbackQueue.shift();
          if (!item) break;
          const { fac, coords } = item;
          try {
            const rRes = await fetch(`https://photon.komoot.io/reverse?lat=${coords.lat}&lon=${coords.lon}`);
            if (rRes.ok) {
              const rData = await rRes.json();
              const rProps = rData.features?.[0]?.properties;
              if (rProps?.county) {
                fac.county = cleanCountyName(rProps.county);
              }
            }
          } catch {}
        }
      }
      const workers = Array.from({ length: Math.min(CONCURRENCY, missingCountyFallback.length) }, () => photonWorker());
      await Promise.all(workers);
    }

    completed += chunk.length;
    const ratio = completed / total;
    const pct = Math.round(zoneStartPct + ratio * (endPct - zoneStartPct));
    updateProgressModal({
      percent: pct,
      subtext: `Resolved ${completed} of ${total} locations...`
    });
  }

  return {
    total,
    mappedCount: total - unmappedRows.length,
    unmappedRows
  };
}

export async function enrichAllFacilitiesNow() {
  if (!state.currentFacilities || state.currentFacilities.length === 0) {
    showToast("No facilities registered to enrich.", "info");
    return;
  }

  const facilitiesToEnrich = state.currentFacilities.filter((f) => {
    const coords = getFacilityCoords(f);
    const hasNoValidCoords = !coords || (coords.lat === 0 && coords.lon === 0);
    const missingCounty = !f.county || isCountyCode(f.county);
    return hasNoValidCoords || missingCounty || !f.wfo || !f.zoneUgc || !f.radarStation || !f.countyFips;
  });

  if (facilitiesToEnrich.length === 0) {
    showToast("✓ All facilities already have complete NWS zone codes and counties.", "success");
    return;
  }

  logDiagnostic("info", "ENRICH", `Starting enrichment of ${facilitiesToEnrich.length} facilities with missing codes`);

  openProgressModal({
    title: "⚡ Resolving & Enriching Facility Zones",
    stepText: `Preparing ${facilitiesToEnrich.length} facilities for NWS zone resolution...`,
    subtext: `Found ${facilitiesToEnrich.length} locations with missing codes or county metadata.`,
    percent: 10,
    dismissible: false,
    steps: [
      { key: "upload", hidden: true },
      {
        key: "validate",
        label: "1. Scanning Facilities for Missing Codes",
        status: "done",
        statusText: `${facilitiesToEnrich.length} Queued`
      },
      {
        key: "enrich",
        label: "2. Resolving County & NWS Alert Zone Codes",
        status: "active",
        statusText: "Resolving..."
      },
      { key: "commit", label: "3. Saving Enriched Facilities to Database", status: "pending", statusText: "Pending" }
    ]
  });

  let enrichFinished = false;

  try {
    updateProgressModal({
      percent: 15,
      stepText: `Resolving NWS alert zones & counties (0 / ${facilitiesToEnrich.length})...`,
      subtext: "Querying geocoding & NOAA NWS zone telemetry..."
    });

    await enrichFacilitiesBatchWithProgress(facilitiesToEnrich, false, { startPct: 15, endPct: 80 });
    enrichFinished = true;
    setProgressStep("enrich", "done", `${facilitiesToEnrich.length} Resolved`);

    setProgressStep("commit", "active", "Saving to Database...");
    updateProgressModal({
      percent: 85,
      stepText: "Saving enriched facility records to Mission Control...",
      subtext: `Committing ${facilitiesToEnrich.length} updated facilities...`
    });

    await apiRequest("/api/facilities", {
      method: "POST",
      body: facilitiesToEnrich
    });

    const savedCount = facilitiesToEnrich.length;
    setProgressStep("commit", "done", "Saved to Database");
    completeProgressModal({
      stepText: "✓ Facility Zone Enrichment Complete!",
      subtext: `${savedCount} facilities resolved and saved.`,
      summaryText: `✓ Successfully enriched and saved ${savedCount} facilities with NWS alert zone and county codes.`
    });
    showToast(`Successfully enriched and saved ${savedCount} facilities!`, "success");
    logDiagnostic("info", "ENRICH", `Enriched and saved ${savedCount} facilities to database`);

    await loadAdminFacilities();
    if (typeof window !== "undefined" && typeof window.loadFacilitiesOnMap === "function") {
      await window.loadFacilitiesOnMap(true);
    }
    if (typeof window !== "undefined" && typeof window.loadAdminGroups === "function") {
      await window.loadAdminGroups();
    }
  } catch (err) {
    const errMsg = formatApiError(err, "Failed to enrich/save facilities");
    setProgressStep(enrichFinished ? "commit" : "enrich", "error", "Failed");
    failProgressModal({
      stepText: "Enrichment Error",
      subtext: "The batch enrichment could not be completed.",
      errorText: `Failed to enrich/save facilities: ${errMsg}`
    });
    showToast(`Failed to save enriched facilities: ${errMsg}`, "error");
    logDiagnostic("error", "ENRICH", `Failed to save enriched facilities: ${errMsg}`);
  }
}

function normalizeFacilityRecords(rawFacilities) {
  return (Array.isArray(rawFacilities) ? rawFacilities : []).map((f) => {
    let county = f.county || "";
    let countyFips = (f.countyFips || "").trim();
    if (isCountyCode(county)) {
      if (!countyFips) countyFips = county.toUpperCase();
      const resolved = lookupCountyNameFromCode(county);
      county = resolved || county;
    } else {
      county = cleanCountyName(county);
    }
    if ((!county || isCountyCode(county)) && countyFips) {
      const resolved = lookupCountyNameFromCode(countyFips);
      if (resolved) county = resolved;
    }
    return { ...f, county, countyFips };
  });
}

// --- FACILITY CRUD DIRECTORY ---
export async function loadAdminFacilities({ reuseExisting = false } = {}) {
  closeZoneCodesPopover({ restoreFocus: false });
  initAddressAutofill();
  const tbody = document.getElementById("facilities-table-body");
  bindFacilitiesTableDelegation(tbody);
  const thSelect = document.getElementById("th-facility-select");
  const thActions = document.getElementById("th-facility-actions");
  if (thSelect) thSelect.style.display = isFacilityGridEditMode ? "" : "none";
  if (thActions) thActions.style.display = "";

  try {
    if (!reuseExisting || !state.facilitiesLoaded) {
      const rawFacilities = await apiRequest("/api/facilities");
      state.currentFacilities = normalizeFacilityRecords(rawFacilities);
      state.facilitiesLoaded = true;
      logDiagnostic("info", "UI", `Directory loaded ${state.currentFacilities.length} facilities from server`);
    } else {
      state.currentFacilities = normalizeFacilityRecords(state.currentFacilities);
    }
    window.renderCurrentGroupTree?.(); // The folder tree lists these locations too

    if (!Array.isArray(state.currentFacilities) || state.currentFacilities.length === 0) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="${isFacilityGridEditMode ? 9 : 8}" style="text-align: center; color: var(--text-dim); padding: 18px;">No facilities registered yet. <button type="button" class="btn-primary btn-icon-inline" style="margin-left: 8px; font-size: var(--font-size-xs); font-weight: 700;" onclick="openAddFacilityModal()"><svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Add Facility</span></button> or import CSV.</td></tr>`;
      }
      return;
    }

    if (tbody) {
      const selectableGroupData = isFacilityGridEditMode ? getSelectableGroupOptionsData(state.currentGroups) : null;
      tbody.innerHTML = state.currentFacilities
        .map((f) => {
          const coords = getFacilityCoords(f) || { lat: 0, lon: 0 };
          const lat = Number(coords.lat);
          const lon = Number(coords.lon);
          const assignedGroup = resolveFacilityGroup(f);
          const combinedAddress = [f.address, f.city, f.state, f.zip].filter(Boolean).join(", ") || f.address || "—";
          const storedCodes =
            f.wfo || f.countyFips || f.zoneUgc || f.fireZone || f.radarStation
              ? {
                  wfo: f.wfo,
                  county: f.countyFips,
                  zone: f.zoneUgc,
                  fire: f.fireZone,
                  radar: f.radarStation
                }
              : null;
          const cachedCodes = storedCodes || f.zoneCodes || facilityZoneCache.get(f.id);
          const isForeign = Boolean(
            !state.currentUser?.isSysAdmin &&
              f.ownerUid &&
              state.currentUser?.uid &&
              f.ownerUid !== state.currentUser.uid
          );

          if (isFacilityGridEditMode) {
            if (isForeign) {
              return `
              <tr data-fac-id="${escapeHtml(f.id)}" style="opacity: 0.78;">
                <td data-label="Select" style="text-align: center; width: 38px;" title="Owned by ${escapeHtml(f.ownerName || f.ownerUid)}">🔒</td>
                <td data-label="ID" style="font-size: var(--font-size-xs); font-family: var(--font-mono); color: var(--text-dim);">${escapeHtml(f.id)}</td>
                <td data-label="Facility Name"><strong>${escapeHtml(f.name)}</strong>${isForeign ? ` <span title="Read-only (owned by ${escapeHtml(f.ownerName || f.ownerUid)})" style="font-size: var(--font-size-xs); color: var(--text-dim); border: 1px solid rgba(148,163,184,0.2); padding: 1px 5px; border-radius: 4px; margin-left: 4px;">🔒 ${escapeHtml(f.ownerName || "Other")}</span>` : ""}</td>
                <td data-label="Assigned Group">${assignedGroup ? `<span style="color: var(--accent-blue-light); font-weight: 600;">📁 ${escapeHtml(assignedGroup.name)}</span>` : `<em style="color: var(--text-dim);">Default Group</em>`}</td>
                <td data-label="Address">${escapeHtml(combinedAddress)}</td>
                <td data-label="County">${escapeHtml(f.county || "—")}</td>
                <td data-label="Coordinates (Lat, Lon)" style="font-family: var(--font-mono); font-size: var(--font-size-xs);">${lat.toFixed(4)}, ${lon.toFixed(4)}</td>
                <td data-label="Alert &amp; Zone Codes" id="fac-zone-${escapeHtml(f.id)}">${renderZoneBadgesHtml(cachedCodes, f)}</td>
                <td data-label="Actions" style="text-align: right;"><span style="font-size: var(--font-size-xs); color: var(--text-dim);">Read-only</span></td>
              </tr>
            `;
            }
            const escapedFacId = escapeHtml(f.id);
            const facilityLabel = escapeHtml(f.name || f.id);
            const assignedOption =
              assignedGroup && selectableGroupData?.byId.has(assignedGroup.id)
                ? selectableGroupData.byId.get(assignedGroup.id)
                : null;
            const initialGroupOptionHtml = assignedOption
              ? `<option value="${assignedOption.escapedId}" selected>${assignedOption.escapedName}</option>`
              : `<option value="" selected></option>`;
            return `
            <tr data-fac-id="${escapedFacId}">
              <td data-label="Select" style="text-align: center; width: 38px;">
                <input type="checkbox" class="fac-select-cb" data-fac-id="${escapedFacId}" aria-label="Select facility ${facilityLabel}" onchange="updateSelectedFacilitiesCount()" />
              </td>
              <td data-label="ID" style="font-size: var(--font-size-xs); font-family: var(--font-mono); color: var(--text-dim);">${escapedFacId}</td>
              <td data-label="Facility Name"><input type="text" class="grid-edit-input fac-grid-name" aria-label="Facility name for ${escapedFacId}" value="${escapeHtml(f.name)}" /></td>
              <td data-label="Assigned Group">
                <select class="grid-edit-select fac-grid-group" aria-label="Assigned group for ${facilityLabel}" data-group-options-hydrated="false">
                  ${initialGroupOptionHtml}
                </select>
              </td>
              <td data-label="Address"><input type="text" class="grid-edit-input fac-grid-address" aria-label="Address for ${facilityLabel}" value="${escapeHtml(combinedAddress === "—" ? "" : combinedAddress)}" /></td>
              <td data-label="County"><input type="text" class="grid-edit-input fac-grid-county" aria-label="County for ${facilityLabel}" value="${escapeHtml(f.county || "")}" /></td>
              <td data-label="Coordinates (Lat, Lon)">
                <div class="grid-coord-fields">
                  <div class="grid-coord-field">
                    <input type="number" step="any" class="grid-edit-input fac-grid-lat" value="${lat.toFixed(4)}" style="font-family: var(--font-mono); font-size: var(--font-size-xs);" aria-label="Latitude for ${facilityLabel}" title="Latitude" />
                  </div>
                  <div class="grid-coord-field">
                    <input type="number" step="any" class="grid-edit-input fac-grid-lon" value="${lon.toFixed(4)}" style="font-family: var(--font-mono); font-size: var(--font-size-xs);" aria-label="Longitude for ${facilityLabel}" title="Longitude" />
                  </div>
                </div>
              </td>
              <td data-label="Alert &amp; Zone Codes" id="fac-zone-${escapedFacId}">
                ${renderZoneBadgesHtml(cachedCodes, f)}
              </td>
              <td data-label="Actions" style="text-align: right;">
                ${renderIconButton({
                  label: `Delete facility ${f.name || f.id}`,
                  title: "Delete Facility",
                  className: "btn-danger btn-icon-inline",
                  style: "padding: 3px 7px; font-size: var(--font-size-xs);",
                  iconHtml:
                    '<svg class="ui-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
                  attrs: {
                    "data-action": "delete-facility",
                    "data-fac-id": f.id
                  }
                })}
              </td>
            </tr>
          `;
          }

          return `
          <tr data-fac-id="${escapeHtml(f.id)}">
            <td data-label="ID" style="font-size: var(--font-size-xs); font-family: var(--font-mono); color: var(--text-dim);">${escapeHtml(f.id)}</td>
            <td data-label="Facility Name"><strong>${escapeHtml(f.name)}</strong>${isForeign ? ` <span title="Read-only (owned by ${escapeHtml(f.ownerName || f.ownerUid)})" style="font-size: var(--font-size-xs); color: var(--text-dim); border: 1px solid rgba(148,163,184,0.2); padding: 1px 5px; border-radius: 4px; margin-left: 4px;">🔒 ${escapeHtml(f.ownerName || "Other")}</span>` : ""}</td>
            <td data-label="Assigned Group">${assignedGroup ? `<span style="color: var(--accent-blue-light); font-weight: 600;">📁 ${escapeHtml(assignedGroup.name)}</span>${f.isSilenced ? ` <span title="Group silenced for you" style="font-size: var(--font-size-xs); color: var(--accent-amber-light);">🔕</span>` : ""}` : `<em style="color: var(--text-dim);">Default Group</em>`}</td>
            <td data-label="Address">${escapeHtml(combinedAddress)}</td>
            <td data-label="County">${escapeHtml(f.county || "—")}</td>
            <td data-label="Coordinates (Lat, Lon)" style="font-family: var(--font-mono); font-size: var(--font-size-xs);">${lat.toFixed(4)}, ${lon.toFixed(4)}</td>
            <td data-label="Alert &amp; Zone Codes" id="fac-zone-${escapeHtml(f.id)}">
              ${cachedCodes ? renderZoneBadgesHtml(cachedCodes, f) : f.wfo || f.zoneUgc || f.countyFips ? renderZoneBadgesHtml(storedCodes, f) : renderZoneStatusWarningHtml(f) || `<span style="color: var(--text-dim); font-size: var(--font-size-xs);">—</span>`}
            </td>
            <td data-label="Actions" style="text-align: right; white-space: nowrap;">
              ${
                isForeign
                  ? `<span title="Read-only (owned by ${escapeHtml(f.ownerName || f.ownerUid)})" style="font-size: var(--font-size-xs); color: var(--text-dim); border: 1px solid rgba(148,163,184,0.2); padding: 2px 6px; border-radius: 4px;">🔒 Read-only</span>`
                  : `<div style="display: inline-flex; gap: 4px; align-items: center; justify-content: flex-end;">
                    <button type="button" class="btn-secondary btn-icon-inline" style="padding: 3px 8px; font-size: var(--font-size-xs);" data-action="edit-facility" data-fac-id="${escapeHtml(f.id)}" title="Edit Facility"><svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg><span>Edit</span></button>
                    <button type="button" class="btn-danger btn-icon-inline" style="padding: 3px 8px; font-size: var(--font-size-xs);" data-action="delete-facility" data-fac-id="${escapeHtml(f.id)}" title="Delete Facility"><svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg><span>Delete</span></button>
                  </div>`
              }
            </td>
          </tr>
        `;
        })
        .join("");
    }

    const missingZoneFacilities = state.currentFacilities.filter(
      (f) => !f.wfo && !f.zoneUgc && !f.zoneCodes && !facilityZoneCache.has(f.id)
    );
    if (missingZoneFacilities.length > 0) {
      queueResolveFacilityZones(missingZoneFacilities);
    }
    if (isFacilityGridEditMode) {
      updateSelectedFacilitiesCount();
    }
  } catch (err) {
    console.error("Failed to load facilities:", err);
    if (tbody) {
      renderInlineError(tbody, {
        title: "Could not load facilities",
        error: err,
        variant: "tableRow",
        colspan: isFacilityGridEditMode ? 9 : 8,
        onRetry: loadAdminFacilities
      });
    }
  }
}

export function openAddFacilityModal(groupId = "", prefill = null) {
  initAddressAutofill();
  const modal = document.getElementById("modal-facility");
  if (!modal) return;
  clearFormErrors(document.getElementById("form-facility"));

  const hasPrefill = Boolean(prefill && typeof prefill === "object");
  const prefillAddress = hasPrefill && prefill.address != null ? String(prefill.address).trim() : "";
  const prefillCity = hasPrefill && prefill.city != null ? String(prefill.city).trim() : "";
  const prefillStateRaw = hasPrefill && prefill.state != null ? String(prefill.state).trim() : "";
  const prefillState = prefillStateRaw
    ? normalizeStateCode(prefillStateRaw) || prefillStateRaw.toUpperCase().slice(0, 2)
    : "";
  const prefillZip = hasPrefill && prefill.zip != null ? String(prefill.zip).trim() : "";
  const prefillCounty = hasPrefill && prefill.county != null ? cleanCountyName(String(prefill.county).trim()) : "";
  const hasLat =
    hasPrefill &&
    prefill.lat !== undefined &&
    prefill.lat !== null &&
    prefill.lat !== "" &&
    Number.isFinite(Number(prefill.lat));
  const hasLon =
    hasPrefill &&
    prefill.lon !== undefined &&
    prefill.lon !== null &&
    prefill.lon !== "" &&
    Number.isFinite(Number(prefill.lon));
  const latNum = hasLat ? Number(prefill.lat) : null;
  const lonNum = hasLon ? Number(prefill.lon) : null;

  const idInput = document.getElementById("fac-id");
  if (idInput) {
    idInput.value = "";
    idInput.readOnly = false;
  }
  if (document.getElementById("fac-name")) document.getElementById("fac-name").value = "";
  const grpSelect = document.getElementById("fac-group");
  if (grpSelect) {
    grpSelect.value = groupId || "";
    populateGroupSelect("fac-group");
    if (groupId) grpSelect.value = groupId;
  }
  const addrInput = document.getElementById("fac-address");
  if (addrInput) addrInput.value = prefillAddress;
  const clearBtn = document.getElementById("fac-address-clear-btn");
  if (clearBtn) clearBtn.style.display = prefillAddress ? "inline-block" : "none";
  if (document.getElementById("fac-city")) document.getElementById("fac-city").value = prefillCity;
  if (document.getElementById("fac-state")) document.getElementById("fac-state").value = prefillState;
  if (document.getElementById("fac-zip")) document.getElementById("fac-zip").value = prefillZip;
  if (document.getElementById("fac-county")) document.getElementById("fac-county").value = prefillCounty;
  if (document.getElementById("fac-lat")) document.getElementById("fac-lat").value = hasLat ? latNum.toFixed(5) : "";
  if (document.getElementById("fac-lon")) document.getElementById("fac-lon").value = hasLon ? lonNum.toFixed(5) : "";
  if (document.getElementById("fac-wfo")) document.getElementById("fac-wfo").value = "";
  if (document.getElementById("fac-county-fips")) document.getElementById("fac-county-fips").value = "";
  if (document.getElementById("fac-zone-ugc")) document.getElementById("fac-zone-ugc").value = "";
  if (document.getElementById("fac-fire-zone")) document.getElementById("fac-fire-zone").value = "";
  if (document.getElementById("fac-radar")) document.getElementById("fac-radar").value = "";
  const nwsStatus = document.getElementById("fac-nws-status");
  if (nwsStatus) nwsStatus.textContent = "(auto-resolves from coordinates)";

  const title = document.getElementById("fac-modal-title");
  if (title) title.textContent = "🏢 Add Monitored Facility";
  const submitBtn = document.getElementById("fac-submit-btn");
  if (submitBtn) submitBtn.textContent = "💾 Save Facility";

  facilityFormInitialSnapshot = captureFacilityFormSnapshot();

  openModal(modal, {
    closeOnBackdrop: false,
    closeOnEscape: true,
    initialFocus: idInput,
    onDismiss: () => {
      if (isSavingFacility) return false;
      if (isFacilityFormDirty()) {
        void confirmDiscardFacilityChanges();
        return false;
      }
      return true;
    },
    onClose: () => {
      cancelAddressAutofillRequest();
      const spinner = document.getElementById("fac-address-spinner");
      if (spinner) spinner.style.display = "none";
      facilityFormInitialSnapshot = null;
      clearFormErrors(document.getElementById("form-facility"));
      clearFacilityAddressInput();
    }
  });

  if (hasLat && hasLon && !(latNum === 0 && lonNum === 0)) {
    const preResolveSnapshot = facilityFormInitialSnapshot;
    resolveLocationMetadata(latNum, lonNum, prefill).then(() => {
      if (
        facilityFormInitialSnapshot === preResolveSnapshot &&
        isModalOpen(modal) &&
        areManualFacilityFieldsUnchanged(preResolveSnapshot)
      ) {
        facilityFormInitialSnapshot = captureFacilityFormSnapshot();
      }
    });
  }
}

export function closeFacilityModal(options = {}) {
  const force = Boolean(options && typeof options === "object" && options.force);
  if (!force) {
    if (isSavingFacility) return false;
    if (isFacilityFormDirty()) {
      void confirmDiscardFacilityChanges();
      return false;
    }
  }
  cancelAddressAutofillRequest();
  const spinner = document.getElementById("fac-address-spinner");
  if (spinner) spinner.style.display = "none";
  facilityFormInitialSnapshot = null;
  clearFormErrors(document.getElementById("form-facility"));
  return closeModal("modal-facility");
}

export function editFacility(id) {
  const fac = (state.currentFacilities || []).find((f) => f.id === id);
  if (!fac) return;
  const isForeign = Boolean(
    !state.currentUser?.isSysAdmin && fac.ownerUid && state.currentUser?.uid && fac.ownerUid !== state.currentUser.uid
  );
  if (isForeign) {
    showToast("This facility is owned by another user and is read-only.", "warning");
    return;
  }

  openAddFacilityModal(fac.groupId || "");
  const idInput = document.getElementById("fac-id");
  if (idInput) {
    idInput.value = fac.id;
    idInput.readOnly = true;
  }
  if (document.getElementById("fac-name")) document.getElementById("fac-name").value = fac.name || "";
  if (document.getElementById("fac-address")) document.getElementById("fac-address").value = fac.address || "";
  if (document.getElementById("fac-city")) document.getElementById("fac-city").value = fac.city || "";
  if (document.getElementById("fac-state")) document.getElementById("fac-state").value = fac.state || "";
  if (document.getElementById("fac-zip")) document.getElementById("fac-zip").value = fac.zip || "";
  if (document.getElementById("fac-county")) document.getElementById("fac-county").value = fac.county || "";
  if (document.getElementById("fac-lat")) document.getElementById("fac-lat").value = fac.lat ?? fac.latitude ?? "";
  if (document.getElementById("fac-lon")) document.getElementById("fac-lon").value = fac.lon ?? fac.longitude ?? "";
  if (document.getElementById("fac-wfo")) document.getElementById("fac-wfo").value = fac.wfo || "";
  if (document.getElementById("fac-county-fips"))
    document.getElementById("fac-county-fips").value = fac.countyFips || "";
  if (document.getElementById("fac-zone-ugc")) document.getElementById("fac-zone-ugc").value = fac.zoneUgc || "";
  if (document.getElementById("fac-fire-zone")) document.getElementById("fac-fire-zone").value = fac.fireZone || "";
  if (document.getElementById("fac-radar")) document.getElementById("fac-radar").value = fac.radarStation || "";

  const title = document.getElementById("fac-modal-title");
  if (title) title.textContent = `🏢 Edit Facility: ${fac.name}`;
  const submitBtn = document.getElementById("fac-submit-btn");
  if (submitBtn) submitBtn.textContent = "💾 Update Facility";

  facilityFormInitialSnapshot = captureFacilityFormSnapshot();
}

export function cancelFacilityEdit(options) {
  return closeFacilityModal(options);
}

// --- DEDUPLICATED GEOCODING ADAPTER (SHARED CORE CLIENT) ---
export async function geocodeAddressQuery(query, options = {}) {
  return geocodeAddressWithFallbacks(query, options);
}

export async function fetchAddressSuggestions(query, options = {}) {
  const spinner = document.getElementById("fac-address-spinner");
  const q = String(query || "").trim();

  if (addressAutofillAbortController) {
    try {
      addressAutofillAbortController.abort();
    } catch {}
    addressAutofillAbortController = null;
  }

  const reqId = ++addressAutofillActiveRequestId;
  const controller = new AbortController();
  addressAutofillAbortController = controller;

  const externalSignal = options?.signal ? options.signal : null;
  let detachExternalAbort = null;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
      if (addressAutofillAbortController === controller) addressAutofillAbortController = null;
      return;
    }
    const onExternalAbort = () => controller.abort();
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    detachExternalAbort = () => externalSignal.removeEventListener("abort", onExternalAbort);
  }

  if (spinner) spinner.style.display = "inline-block";

  try {
    const items = await searchAddressCandidates(q, {
      signal: controller.signal,
      mode: "suggestions",
      limit: 5,
      allowNominatimFallback: true
    });
    if (reqId !== addressAutofillActiveRequestId || controller.signal.aborted) return;
    renderAddressSuggestions(items, q);
  } catch (err) {
    if (isAbortError(err)) return;
  } finally {
    if (detachExternalAbort) detachExternalAbort();
    if (addressAutofillAbortController === controller) {
      addressAutofillAbortController = null;
    }
    if (reqId === addressAutofillActiveRequestId && spinner) {
      spinner.style.display = "none";
    }
  }
}

export function renderAddressSuggestions(items, query) {
  const dropdown = document.getElementById("address-suggestions-list");
  if (!dropdown) return;

  addressSuggestions = items;
  selectedSuggestionIndex = -1;

  if (items.length === 0) {
    dropdown.innerHTML = `<div style="padding: 10px; font-size: 12px; color: var(--text-dim); text-align: center;">No US address suggestions found for "${escapeHtml(query)}"</div>`;
    dropdown.style.display = "block";
    return;
  }

  dropdown.innerHTML = items
    .map(
      (item, idx) => `
    <button type="button" class="btn-reset address-suggestion-item" data-idx="${idx}" data-click-action="selectAddressSuggestion" data-action-arg="${idx}" style="font-size: 12px;">
      <span style="display: block; font-weight: 600; color: var(--text-main);">${escapeHtml(item.primaryDisplay || item.street)}</span>
      <span style="display: block; font-size: var(--font-size-xs); color: var(--text-dim); margin-top: 2px;">${escapeHtml([item.city, item.state, item.zip].filter(Boolean).join(", "))} <span style="opacity: 0.6;">(${escapeHtml(item.source)})</span></span>
    </button>
  `
    )
    .join("");
  dropdown.style.display = "block";
}

export function selectAddressSuggestion(index) {
  const item = addressSuggestions[index];
  if (!item) return;

  cancelAddressAutofillRequest();
  const spinner = document.getElementById("fac-address-spinner");
  if (spinner) spinner.style.display = "none";

  const addrInput = document.getElementById("fac-address");
  const cityInput = document.getElementById("fac-city");
  const stateInput = document.getElementById("fac-state");
  const zipInput = document.getElementById("fac-zip");
  const latInput = document.getElementById("fac-lat");
  const lonInput = document.getElementById("fac-lon");

  if (addrInput) addrInput.value = item.street || item.primaryDisplay || "";
  if (cityInput && item.city) cityInput.value = item.city;
  if (stateInput && item.state) stateInput.value = item.state;
  if (zipInput && item.zip) zipInput.value = item.zip;
  if (latInput && item.lat) latInput.value = item.lat.toFixed(5);
  if (lonInput && item.lon) lonInput.value = item.lon.toFixed(5);

  hideAddressSuggestions();
  if (item.lat && item.lon) {
    resolveLocationMetadata(item.lat, item.lon, item);
  }
}

export function hideAddressSuggestions() {
  const dropdown = document.getElementById("address-suggestions-list");
  if (dropdown) dropdown.style.display = "none";
  selectedSuggestionIndex = -1;
}

export function clearFacilityAddressInput() {
  cancelAddressAutofillRequest();
  const input = document.getElementById("fac-address");
  const clearBtn = document.getElementById("fac-address-clear-btn");
  const spinner = document.getElementById("fac-address-spinner");
  if (input) {
    input.value = "";
    input.focus();
  }
  if (clearBtn) clearBtn.style.display = "none";
  if (spinner) spinner.style.display = "none";
  hideAddressSuggestions();
}

export function updateSuggestionSelection() {
  const items = document.querySelectorAll(".address-suggestion-item");
  items.forEach((item, idx) => {
    if (idx === selectedSuggestionIndex) {
      item.classList.add("selected");
      item.scrollIntoView({ block: "nearest" });
    } else {
      item.classList.remove("selected");
    }
  });
}

export async function resolveLocationMetadata(lat, lon, addressHint = {}) {
  const nwsStatus = document.getElementById("fac-nws-status");
  if (nwsStatus) nwsStatus.textContent = "⏳ Resolving NWS zone codes & county...";

  try {
    const data = await apiRequest(`/api/zones/resolve?lat=${lat}&lon=${lon}`, { logErrors: false });
    if (data) {
      const z = data.zones || data || {};
      const wfo = z.wfo;
      const ctyFips = z.countyFips || (isCountyCode(z.county) ? z.county : "");
      const zone = z.zoneUgc || z.zone;
      const fire = z.fireZone || z.fire;
      const radar = z.radarStation || z.radar;
      const resolvedCountyName = z.countyName || (!isCountyCode(z.county) ? z.county : "");

      if (document.getElementById("fac-wfo") && wfo) document.getElementById("fac-wfo").value = wfo;
      if (document.getElementById("fac-county-fips") && ctyFips)
        document.getElementById("fac-county-fips").value = ctyFips;
      if (document.getElementById("fac-zone-ugc") && zone) document.getElementById("fac-zone-ugc").value = zone;
      if (document.getElementById("fac-fire-zone") && fire) document.getElementById("fac-fire-zone").value = fire;
      if (document.getElementById("fac-radar") && radar) document.getElementById("fac-radar").value = radar;

      const countyInput = document.getElementById("fac-county");
      if (countyInput && (!countyInput.value || isCountyCode(countyInput.value))) {
        if (resolvedCountyName) {
          countyInput.value = resolvedCountyName;
        } else if (addressHint?.county && !isCountyCode(addressHint.county)) {
          countyInput.value = cleanCountyName(addressHint.county);
        } else if (ctyFips && lookupCountyNameFromCode(ctyFips)) {
          countyInput.value = lookupCountyNameFromCode(ctyFips);
        }
      }
      const displayCounty = countyInput?.value || resolvedCountyName || ctyFips || "—";
      if (nwsStatus)
        nwsStatus.textContent = `✓ Resolved: WFO ${wfo || "—"}, Zone ${zone || "—"}, County ${displayCounty}`;
    } else {
      if (nwsStatus) nwsStatus.textContent = "(could not auto-resolve zone codes)";
    }
  } catch (err) {
    if (nwsStatus) {
      nwsStatus.textContent = err?.isNetworkError
        ? "(network error resolving zone codes)"
        : "(could not auto-resolve zone codes)";
    }
  }
}

export async function addFacility(e) {
  if (e) e.preventDefault();
  if (isSavingFacility) return;

  isSavingFacility = true;
  const submitBtn = document.getElementById("fac-submit-btn");
  const modal = document.getElementById("modal-facility");
  const closeBtn = modal?.querySelector?.(".modal-close-btn") || null;
  const cancelBtn = modal?.querySelector?.('.modal-footer [data-click-action="closeFacilityModal"]') || null;
  const restoreSubmit = setControlBusy(submitBtn, "Saving...");
  const restoreClose = setControlBusy(closeBtn);
  const restoreCancel = setControlBusy(cancelBtn);

  try {
    const form = document.getElementById("form-facility");
    const summaryEl = document.getElementById("facility-form-error-summary");
    clearFormErrors(form);
    renderErrorSummary(summaryEl, []);

    const idInput = document.getElementById("fac-id");
    const addressInput = document.getElementById("fac-address");
    const latInput = document.getElementById("fac-lat");
    const lonInput = document.getElementById("fac-lon");
    const latRaw = String(latInput?.value ?? "").trim();
    const lonRaw = String(lonInput?.value ?? "").trim();
    let latVal = latRaw === "" ? Number.NaN : Number(latRaw);
    let lonVal = lonRaw === "" ? Number.NaN : Number(lonRaw);

    // If coordinates are missing or (0,0), attempt auto-geocoding from the entered address before submitting
    if ((!Number.isFinite(latVal) && !Number.isFinite(lonVal)) || (latVal === 0 && lonVal === 0)) {
      const address = addressInput?.value.trim() || "";
      const city = document.getElementById("fac-city")?.value.trim() || "";
      const state = document.getElementById("fac-state")?.value.trim().toUpperCase() || "";
      const zip = document.getElementById("fac-zip")?.value.trim() || "";
      const fullQuery = [address, city, state, zip].filter(Boolean).join(", ");

      if (fullQuery) {
        const nwsStatus = document.getElementById("fac-nws-status");
        if (nwsStatus) nwsStatus.textContent = "⏳ Auto-geocoding address coordinates...";
        const geoResult = await geocodeAddressQuery(fullQuery);
        if (geoResult && geoResult.lat && geoResult.lon) {
          latVal = geoResult.lat;
          lonVal = geoResult.lon;
          if (latInput) latInput.value = latVal.toFixed(5);
          if (lonInput) lonInput.value = lonVal.toFixed(5);
          if (geoResult.city && !city && document.getElementById("fac-city"))
            document.getElementById("fac-city").value = geoResult.city;
          if (geoResult.state && !state && document.getElementById("fac-state"))
            document.getElementById("fac-state").value = geoResult.state;
          if (geoResult.zip && !zip && document.getElementById("fac-zip"))
            document.getElementById("fac-zip").value = geoResult.zip;
          await resolveLocationMetadata(latVal, lonVal, geoResult);
        }
      }
    }

    const latInvalid = !Number.isFinite(latVal) || latVal < -90 || latVal > 90;
    const lonInvalid = !Number.isFinite(lonVal) || lonVal < -180 || lonVal > 180;
    const zeroPair = latVal === 0 && lonVal === 0;

    if (latInvalid || lonInvalid || zeroPair) {
      const formErrors = [];
      let firstInvalid = null;

      if ((latRaw === "" && lonRaw === "") || zeroPair) {
        const addrMsg =
          "Enter a street address to auto-geocode, or enter Latitude (-90 to 90) and Longitude (-180 to 180).";
        if (addressInput) {
          setFieldError(addressInput, addrMsg, {
            insertAfter: addressInput.closest?.(".address-input-container") || addressInput
          });
          formErrors.push({ input: addressInput, message: addrMsg });
          if (!firstInvalid) firstInvalid = addressInput;
        }
      }

      if (latInvalid || zeroPair) {
        const latMsg = "Enter a latitude between -90 and 90 (for example, 35.7796).";
        if (latInput) {
          setFieldError(latInput, latMsg);
          formErrors.push({ input: latInput, message: latMsg });
          if (!firstInvalid) firstInvalid = latInput;
        }
      }

      if (lonInvalid || zeroPair) {
        const lonMsg = "Enter a longitude between -180 and 180 (for example, -78.6382).";
        if (lonInput) {
          setFieldError(lonInput, lonMsg);
          formErrors.push({ input: lonInput, message: lonMsg });
          if (!firstInvalid) firstInvalid = lonInput;
        }
      }

      renderErrorSummary(summaryEl, formErrors, {
        title: "Enter a valid facility location before saving:"
      });
      firstInvalid?.focus?.();
      return;
    }

    const newFac = {
      id: idInput ? idInput.value.trim() : "",
      name: document.getElementById("fac-name") ? document.getElementById("fac-name").value.trim() : "",
      groupId: document.getElementById("fac-group") ? document.getElementById("fac-group").value || null : null,
      address: document.getElementById("fac-address") ? document.getElementById("fac-address").value.trim() : "",
      city: document.getElementById("fac-city") ? document.getElementById("fac-city").value.trim() : "",
      state: document.getElementById("fac-state")
        ? document.getElementById("fac-state").value.trim().toUpperCase()
        : "",
      zip: document.getElementById("fac-zip") ? document.getElementById("fac-zip").value.trim() : "",
      lat: latVal,
      lon: lonVal,
      county: (() => {
        const c = document.getElementById("fac-county") ? document.getElementById("fac-county").value.trim() : "";
        const cf = document.getElementById("fac-county-fips")
          ? document.getElementById("fac-county-fips").value.trim().toUpperCase()
          : "";
        if (isCountyCode(c)) return lookupCountyNameFromCode(c) || "";
        if (!c && cf) return lookupCountyNameFromCode(cf) || "";
        return cleanCountyName(c);
      })(),
      wfo: document.getElementById("fac-wfo") ? document.getElementById("fac-wfo").value.trim().toUpperCase() : "",
      countyFips: (() => {
        const c = document.getElementById("fac-county") ? document.getElementById("fac-county").value.trim() : "";
        const cf = document.getElementById("fac-county-fips")
          ? document.getElementById("fac-county-fips").value.trim().toUpperCase()
          : "";
        if (isCountyCode(c) && !cf) return c;
        return cf;
      })(),
      zoneUgc: document.getElementById("fac-zone-ugc")
        ? document.getElementById("fac-zone-ugc").value.trim().toUpperCase()
        : "",
      fireZone: document.getElementById("fac-fire-zone")
        ? document.getElementById("fac-fire-zone").value.trim().toUpperCase()
        : "",
      radarStation: document.getElementById("fac-radar")
        ? document.getElementById("fac-radar").value.trim().toUpperCase()
        : ""
    };

    try {
      const saved = await apiRequest("/api/facilities", {
        method: "POST",
        body: newFac
      });
      if (saved?.missingZoneCodes?.length > 0) {
        showToast(
          "Location saved, but its NWS alert codes could not be found yet. Some watches may be missed until they are.",
          "warning"
        );
      } else {
        const savedLabel = newFac.name || newFac.id;
        showToast(savedLabel ? `Facility "${savedLabel}" saved.` : "Facility saved.", "success");
      }
    } catch (err) {
      showToast(`Error: ${formatApiError(err)}`, "error");
      return;
    }

    cancelFacilityEdit({ force: true });
    if (typeof window !== "undefined" && typeof window.removeSearchedAddressPin === "function") {
      window.removeSearchedAddressPin();
    }
    await loadAdminFacilities();
    if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
  } finally {
    isSavingFacility = false;
    restoreSubmit();
    restoreClose();
    restoreCancel();
  }
}

export async function deleteFacility(id, triggerBtn = null) {
  const facilityKey = String(id ?? "");
  if (!facilityKey || deletingFacilityIds.has(facilityKey)) return;

  deletingFacilityIds.add(facilityKey);
  let restoreBtn = null;
  try {
    const confirmed = await showConfirmDialog({
      title: "Delete Facility",
      message: `Delete facility "${id}"? This action cannot be undone.`,
      confirmLabel: "Delete Facility",
      danger: true
    });
    if (!confirmed) return;

    restoreBtn = setControlBusy(triggerBtn, "Deleting...");
    await apiRequest(`/api/facilities/${encodeURIComponent(facilityKey)}`, {
      method: "DELETE"
    });
    showToast(`Deleted facility "${id}".`, "success");
    await loadAdminFacilities();
    if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
  } catch (err) {
    showToast(`Failed to delete facility: ${formatApiError(err)}`, "error");
  } finally {
    deletingFacilityIds.delete(facilityKey);
    if (restoreBtn) restoreBtn();
  }
}

// --- CSV IMPORT & EXPORT ENGINE ---
let pendingCsvImport = null;
export const CSV_COMMIT_CHUNK_SIZE = 25;
let lastImportFailedRows = [];

export function getLastImportFailedRows() {
  return [...lastImportFailedRows];
}

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? "" : String(val);
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildFailedImportRowsCsv(failedRows = lastImportFailedRows) {
  const headers = [
    "id",
    "name",
    "groupId",
    "address",
    "city",
    "state",
    "zip",
    "county",
    "lat",
    "lon",
    "wfo",
    "countyFips",
    "zoneUgc",
    "fireZone",
    "radarStation",
    "failureReason"
  ];
  const rows = (Array.isArray(failedRows) ? failedRows : []).map((r) => [
    escapeCsvCell(r.id || ""),
    escapeCsvCell(r.name || ""),
    escapeCsvCell(r.groupId || r.group || ""),
    escapeCsvCell(r.address || ""),
    escapeCsvCell(r.city || ""),
    escapeCsvCell(r.state || ""),
    escapeCsvCell(r.zip || ""),
    escapeCsvCell(r.county || ""),
    r.lat ?? "",
    r.lon ?? "",
    escapeCsvCell(r.wfo || ""),
    escapeCsvCell(r.countyFips || ""),
    escapeCsvCell(r.zoneUgc || ""),
    escapeCsvCell(r.fireZone || ""),
    escapeCsvCell(r.radarStation || ""),
    escapeCsvCell(r.failureReason || "")
  ]);
  return [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
}

export function downloadFailedImportRowsCsv() {
  if (!lastImportFailedRows || lastImportFailedRows.length === 0) {
    showToast("No failed or skipped rows to download.", "info");
    return;
  }
  const csvContent = buildFailedImportRowsCsv(lastImportFailedRows);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `failed_facility_imports_${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function renderImportOutcomeReport({
  savedCount = 0,
  mappedCount = 0,
  rejectedDuplicateReport = [],
  skippedDuplicateRowCount = 0,
  unmappedRows = [],
  invertedAdjustments = [],
  failedChunks = []
}) {
  const reportEl = document.getElementById("import-outcome-report");
  const downloadBtn = document.getElementById("btn-import-download-failed");

  if (downloadBtn) {
    downloadBtn.style.display = lastImportFailedRows.length > 0 ? "inline-flex" : "none";
  }

  if (!reportEl) return;

  const pills = [];
  pills.push(
    `<span class="import-outcome-pill ${savedCount > 0 ? "success" : "error"}">Imported: ${savedCount}</span>`
  );
  if (mappedCount > 0 || unmappedRows.length > 0) {
    pills.push(`<span class="import-outcome-pill success">Mapped: ${mappedCount}</span>`);
  }
  if (rejectedDuplicateReport.length > 0) {
    pills.push(
      `<span class="import-outcome-pill warning">Duplicate IDs: ${rejectedDuplicateReport.length} (${skippedDuplicateRowCount} rows skipped)</span>`
    );
  }
  if (unmappedRows.length > 0) {
    pills.push(`<span class="import-outcome-pill warning">Unmapped: ${unmappedRows.length}</span>`);
  }
  if (invertedAdjustments.length > 0) {
    pills.push(`<span class="import-outcome-pill info">Swapped Coords: ${invertedAdjustments.length}</span>`);
  }
  if (failedChunks.length > 0) {
    const failedRowCount = failedChunks.reduce((sum, c) => sum + c.count, 0);
    pills.push(
      `<span class="import-outcome-pill error">Failed Batches: ${failedChunks.length} (${failedRowCount} rows)</span>`
    );
  }

  const sections = [];
  const AUTO_EXPAND_LIMIT = 10;

  if (rejectedDuplicateReport.length > 0) {
    const openAttr = rejectedDuplicateReport.length <= AUTO_EXPAND_LIMIT ? " open" : "";
    const items = rejectedDuplicateReport
      .map(
        (d) => `
      <li class="import-outcome-item">
        <span class="import-outcome-dot" aria-hidden="true"></span>
        <span><span class="import-outcome-code">${escapeHtml(d.id)}</span> (lines ${escapeHtml(d.lines.join(", "))}) — Duplicate ID skipped</span>
      </li>`
      )
      .join("");
    sections.push(`
      <details class="import-outcome-section" data-section="duplicates"${openAttr}>
        <summary>
          <span>Skipped Duplicate IDs</span>
          <span class="import-outcome-count">${rejectedDuplicateReport.length}</span>
        </summary>
        <ul class="import-outcome-list">${items}</ul>
      </details>
    `);
  }

  if (unmappedRows.length > 0) {
    const openAttr = unmappedRows.length <= AUTO_EXPAND_LIMIT ? " open" : "";
    const items = unmappedRows
      .map(
        (u) => `
      <li class="import-outcome-item">
        <span class="import-outcome-dot" aria-hidden="true"></span>
        <span><span class="import-outcome-code">${escapeHtml(u.id || "—")}</span> ${escapeHtml(u.name || "")} — ${escapeHtml(u.reason || "Unmapped")}</span>
      </li>`
      )
      .join("");
    sections.push(`
      <details class="import-outcome-section" data-section="unmapped"${openAttr}>
        <summary>
          <span>Unmapped / Failed Geocodes</span>
          <span class="import-outcome-count">${unmappedRows.length}</span>
        </summary>
        <ul class="import-outcome-list">${items}</ul>
      </details>
    `);
  }

  if (invertedAdjustments.length > 0) {
    const openAttr = invertedAdjustments.length <= AUTO_EXPAND_LIMIT ? " open" : "";
    const items = invertedAdjustments
      .map(
        (s) => `
      <li class="import-outcome-item">
        <span class="import-outcome-dot info" aria-hidden="true"></span>
        <span><span class="import-outcome-code">${escapeHtml(s.id)}</span> ${escapeHtml(s.name)} — Swapped <span class="import-outcome-code">${escapeHtml(String(s.origLat))}, ${escapeHtml(String(s.origLon))}</span> to <span class="import-outcome-coords-new">${escapeHtml(String(s.lat))}, ${escapeHtml(String(s.lon))}</span></span>
      </li>`
      )
      .join("");
    sections.push(`
      <details class="import-outcome-section" data-section="swapped"${openAttr}>
        <summary>
          <span>Auto-Swapped Coordinates</span>
          <span class="import-outcome-count info">${invertedAdjustments.length}</span>
        </summary>
        <ul class="import-outcome-list">${items}</ul>
      </details>
    `);
  }

  if (failedChunks.length > 0) {
    const openAttr = failedChunks.length <= AUTO_EXPAND_LIMIT ? " open" : "";
    const items = failedChunks
      .map((c) => {
        const idPreview = c.ids.slice(0, 5).join(", ") + (c.ids.length > 5 ? ` +${c.ids.length - 5} more` : "");
        return `
      <li class="import-outcome-item">
        <span class="import-outcome-dot error" aria-hidden="true"></span>
        <span><span class="import-outcome-code">Batch ${c.batchNumber}/${c.totalBatches}</span> (${c.count} rows: ${escapeHtml(idPreview)}) — ${escapeHtml(c.error)}</span>
      </li>`;
      })
      .join("");
    sections.push(`
      <details class="import-outcome-section" data-section="failed-chunks"${openAttr}>
        <summary>
          <span>Failed Save Batches</span>
          <span class="import-outcome-count error">${failedChunks.length}</span>
        </summary>
        <ul class="import-outcome-list">${items}</ul>
      </details>
    `);
  }

  if (sections.length === 0 && savedCount === 0) {
    reportEl.style.display = "none";
    reportEl.innerHTML = "";
    return;
  }

  reportEl.innerHTML = `
    <div class="import-outcome-metrics">${pills.join("")}</div>
    ${sections.join("")}
  `;
  reportEl.style.display = "flex";
}

export function splitCsvLine(line, delim) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === delim && !inQuotes) {
      result.push(current.trim().replace(/^"|"$/g, "").replace(/""/g, '"'));
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim().replace(/^"|"$/g, "").replace(/""/g, '"'));
  return result;
}

export function parseAndValidateCsv(text, existingGroups = []) {
  const emptyResult = (fileError) => ({
    rows: [],
    validRows: [],
    warningRows: [],
    errorRows: [],
    importableRows: [],
    summary: { total: 0, valid: 0, warning: 0, error: 0, importable: 0 },
    fileError
  });

  if (typeof text !== "string" || text.replace(/^\uFEFF/, "").trim().length === 0) {
    return emptyResult("Uploaded file is empty.");
  }

  const normalizedText = text.replace(/^\uFEFF/, "");
  const allLines = normalizedText.split(/\r?\n/);
  const indexedLines = [];
  for (let i = 0; i < allLines.length; i++) {
    if (allLines[i].trim().length > 0) {
      indexedLines.push({ lineNumber: i + 1, text: allLines[i] });
    }
  }

  if (indexedLines.length < 2) {
    return emptyResult("CSV must contain a header row and at least one data row.");
  }

  const firstLine = indexedLines[0].text;
  let delimiter = ",";
  if (firstLine.includes("\t")) delimiter = "\t";
  else if (firstLine.includes(";") && !firstLine.includes(",")) delimiter = ";";

  const headers = splitCsvLine(firstLine, delimiter).map((h) => h.toLowerCase().trim());

  const nonRootGroups = (existingGroups || []).filter(
    (g) => g && !g.isMasterRoot && !g.isUserRoot && !String(g.id).startsWith("root:")
  );
  const defaultGroup =
    nonRootGroups.find((g) => g.isDefaultGroup || String(g.id).startsWith("default:")) || nonRootGroups[0];
  const defaultGroupId = defaultGroup ? defaultGroup.id : null;

  const seenIds = new Map();
  const rows = [];
  let autoIdCounter = 1;

  for (let i = 1; i < indexedLines.length; i++) {
    const { lineNumber, text: lineText } = indexedLines[i];
    const cols = splitCsvLine(lineText, delimiter);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] !== undefined ? cols[idx].trim() : "";
    });

    const rawId = (row.id || "").trim();
    let facId = rawId;
    if (!facId) {
      do {
        facId = `FAC-${String(autoIdCounter++).padStart(3, "0")}`;
      } while (seenIds.has(facId));
    }

    const isDuplicateId = Boolean(rawId && seenIds.has(rawId));
    if (!isDuplicateId) {
      seenIds.set(facId, lineNumber);
    }

    const address = row.address || row.street || "";
    const city = row.city || "";
    const stateCode = normalizeStateCode(row.state || "");
    const zip = row.zip || row.zipcode || row.postal || "";
    const name = row.name || address || (city ? `${city} Facility` : facId);

    const rawLatStr = row.lat !== undefined && row.lat !== "" ? row.lat : row.latitude || "";
    const rawLonStr = row.lon !== undefined && row.lon !== "" ? row.lon : row.longitude || "";
    let lat = rawLatStr !== "" ? Number(rawLatStr) : NaN;
    let lon = rawLonStr !== "" ? Number(rawLonStr) : NaN;
    let swappedCoords = false;
    let origLat = null;
    let origLon = null;

    let hasValidCoords = Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0);
    if (hasValidCoords) {
      if (lat < 0 && lon > 0 && lat >= -180 && lat <= -60 && lon >= 15 && lon <= 75) {
        origLat = lat;
        origLon = lon;
        lat = origLon;
        lon = origLat;
        swappedCoords = true;
      }
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        hasValidCoords = false;
      }
    }

    const hasGeocodeQuery = Boolean(address || (city && stateCode));

    let rowCounty = (row.county || "").trim();
    let rowCountyFips = (row.countyfips || row.fips || "").trim();
    if (isCountyCode(rowCounty)) {
      if (!rowCountyFips) rowCountyFips = rowCounty;
      rowCounty = lookupCountyNameFromCode(rowCounty) || "";
    } else {
      rowCounty = cleanCountyName(rowCounty);
    }
    if (!rowCounty && rowCountyFips) {
      rowCounty = lookupCountyNameFromCode(rowCountyFips) || "";
    }

    const facility = {
      id: facId,
      name,
      groupId: row.groupid || row.group || defaultGroupId,
      address,
      city,
      state: stateCode,
      zip,
      county: rowCounty,
      lat: hasValidCoords ? lat : null,
      lon: hasValidCoords ? lon : null,
      wfo: row.wfo || "",
      countyFips: rowCountyFips,
      zoneUgc: row.zoneugc || row.zone || "",
      fireZone: row.firezone || "",
      radarStation: row.radarstation || row.radar || "",
      importedAt: row.importedat || new Date().toISOString()
    };

    const errorReasons = [];
    const warningReasons = [];

    if (isDuplicateId) {
      errorReasons.push({
        code: "duplicate_id",
        label: "Duplicate ID",
        detail: `Duplicates Row ${seenIds.get(rawId)}`
      });
    }
    if (!hasValidCoords && !hasGeocodeQuery) {
      errorReasons.push({
        code: "missing_location",
        label: "Missing Location",
        detail: "Missing both valid coordinates and street address"
      });
    }
    if (!name) {
      errorReasons.push({
        code: "missing_name",
        label: "Missing Name",
        detail: "Missing facility name"
      });
    }

    let status = "valid";
    let reasons = [];
    let badgeText = "Ready";
    let pendingGeocode = false;

    if (errorReasons.length > 0) {
      status = "error";
      reasons = errorReasons;
      badgeText = `${errorReasons.map((r) => r.label).join(" · ")} · Skipped`;
    } else {
      if (!stateCode) {
        warningReasons.push({ code: "missing_state", label: "Missing State" });
      }
      if (!hasValidCoords && hasGeocodeQuery) {
        pendingGeocode = true;
        warningReasons.push({ code: "pending_geocode", label: "Will Geocode" });
      }
      if (swappedCoords) {
        warningReasons.push({ code: "swapped_coords", label: "Swapped Lat/Lon" });
      }
      if (warningReasons.length > 0) {
        status = "warning";
        reasons = warningReasons;
        badgeText = warningReasons.map((r) => r.label).join(" · ");
      }
    }

    rows.push({
      rowNumber: lineNumber,
      status,
      reasons,
      badgeText,
      pendingGeocode,
      swappedCoords,
      origLat,
      origLon,
      duplicateFirstLine: isDuplicateId ? seenIds.get(rawId) : null,
      facility
    });
  }

  const validRows = rows.filter((r) => r.status === "valid");
  const warningRows = rows.filter((r) => r.status === "warning");
  const errorRows = rows.filter((r) => r.status === "error");
  const importableRows = rows.filter((r) => r.status !== "error");

  return {
    rows,
    validRows,
    warningRows,
    errorRows,
    importableRows,
    summary: {
      total: rows.length,
      valid: validRows.length,
      warning: warningRows.length,
      error: errorRows.length,
      importable: importableRows.length
    },
    fileError: null
  };
}

function formatPreviewLocation(fac) {
  const parts = [];
  if (fac.address) parts.push(fac.address);
  if (fac.city) parts.push(fac.city);
  const stateToken = fac.state || (parts.length > 0 ? "—" : "");
  const stateZip = [stateToken, fac.zip].filter(Boolean).join(" ");
  if (stateZip) parts.push(stateZip);
  return parts.length > 0 ? parts.join(", ") : "—";
}

function renderCsvImportPreview(validation, fileName) {
  const { rows, summary, fileError } = validation;
  const fileMetaEl = document.getElementById("csv-import-preview-file-meta");
  const readyCountEl = document.getElementById("csv-preview-count-ready");
  const warningCountEl = document.getElementById("csv-preview-count-warning");
  const skippedCountEl = document.getElementById("csv-preview-count-skipped");
  const emptyEl = document.getElementById("csv-import-preview-empty");
  const tableWrapEl = document.getElementById("csv-import-preview-table-wrap");
  const tbodyEl = document.getElementById("csv-import-preview-tbody");
  const footerSummaryEl = document.getElementById("csv-import-preview-footer-summary");
  const confirmBtn = document.getElementById("btn-csv-import-confirm");

  const rowWord = summary.total === 1 ? "row" : "rows";
  if (fileMetaEl) {
    fileMetaEl.textContent = `${fileName || "import.csv"} (${summary.total} ${rowWord} detected)`;
  }
  if (readyCountEl) {
    readyCountEl.textContent = `${summary.valid} Ready`;
  }
  if (warningCountEl) {
    warningCountEl.textContent = `${summary.warning} ${summary.warning === 1 ? "Warning" : "Warnings"}`;
  }
  if (skippedCountEl) {
    skippedCountEl.textContent = `${summary.error} Skipped`;
  }

  if (fileError) {
    if (emptyEl) {
      emptyEl.textContent = fileError;
      emptyEl.style.display = "block";
    }
    if (tableWrapEl) tableWrapEl.style.display = "none";
    if (tbodyEl) tbodyEl.innerHTML = "";
  } else {
    if (emptyEl) {
      if (summary.importable === 0) {
        emptyEl.textContent =
          "No rows can be imported. Fix the skipped rows below (duplicate IDs or missing location data) or download the CSV template.";
        emptyEl.style.display = "block";
      } else {
        emptyEl.textContent = "";
        emptyEl.style.display = "none";
      }
    }
    if (tableWrapEl) tableWrapEl.style.display = "";
    if (tbodyEl) {
      tbodyEl.innerHTML = rows
        .map((item) => {
          const fac = item.facility;
          const rowClass = item.status === "error" ? ' class="csv-preview-row--error"' : "";
          const coordsHtml = item.pendingGeocode
            ? '<span class="csv-preview-cell-coords--pending">Pending geocode</span>'
            : Number.isFinite(fac.lat) && Number.isFinite(fac.lon)
              ? `${Number(fac.lat).toFixed(4)}, ${Number(fac.lon).toFixed(4)}`
              : "—";
          const badgeClass =
            item.status === "valid"
              ? "csv-preview-badge--valid"
              : item.status === "warning"
                ? "csv-preview-badge--warning"
                : "csv-preview-badge--error";

          return `<tr${rowClass}>
            <td class="csv-preview-cell-row">Row ${item.rowNumber}</td>
            <td class="csv-preview-cell-id">${escapeHtml(fac.id || "—")}</td>
            <td class="csv-preview-cell-name">${escapeHtml(fac.name || "—")}</td>
            <td>${escapeHtml(formatPreviewLocation(fac))}</td>
            <td class="csv-preview-cell-coords">${coordsHtml}</td>
            <td><span class="csv-preview-badge ${badgeClass}">${escapeHtml(item.badgeText)}</span></td>
          </tr>`;
        })
        .join("");
    }
  }

  if (footerSummaryEl) {
    if (fileError) {
      footerSummaryEl.textContent = "0 rows can be imported";
    } else if (summary.importable === 0) {
      footerSummaryEl.textContent = `0 of ${summary.total} ${rowWord} can be imported`;
    } else {
      footerSummaryEl.textContent = `${summary.importable} of ${summary.total} ${rowWord} will be imported`;
    }
  }

  if (confirmBtn) {
    const canImport = !fileError && summary.importable > 0;
    confirmBtn.disabled = !canImport;
    confirmBtn.textContent = `Import Valid Rows (${summary.importable})`;
  }
}

export function closeCsvImportPreviewModal() {
  pendingCsvImport = null;
  closeModal("modal-csv-import-preview", { invokeOnClose: false });
}

export function setImportStep(stepName, status, statusText = null) {
  setProgressStep(stepName, status, statusText);
}

export function closeImportProgressModal() {
  closeProgressModal();
}

export async function commitCsvImport(facilitiesToCommit, options = {}) {
  const facilities = Array.isArray(facilitiesToCommit) ? facilitiesToCommit : [];
  const fileName = options.fileName || "import.csv";
  const fileSize = typeof options.fileSize === "number" ? options.fileSize : 0;
  const preSkippedCount = typeof options.preSkippedCount === "number" ? options.preSkippedCount : 0;
  const rejectedDuplicateReport = Array.isArray(options.rejectedDuplicateReport) ? options.rejectedDuplicateReport : [];
  const skippedDuplicateRows = Array.isArray(options.skippedDuplicateRows) ? options.skippedDuplicateRows : [];
  const preSkippedRows = Array.isArray(options.preSkippedRows) ? options.preSkippedRows : skippedDuplicateRows;
  const invertedAdjustments = Array.isArray(options.invertedAdjustments) ? options.invertedAdjustments : [];

  if (facilities.length === 0) {
    return null;
  }

  lastImportFailedRows = [];

  const validateStatusText =
    preSkippedCount > 0
      ? `${facilities.length} Valid, ${preSkippedCount} Skipped`
      : `${facilities.length} Valid Records`;

  openProgressModal({
    title: "🚀 Processing & Importing Facilities",
    stepText: `Importing ${facilities.length} validated ${facilities.length === 1 ? "facility" : "facilities"}...`,
    subtext: fileSize > 0 ? `${fileName} (${(fileSize / 1024).toFixed(1)} KB)` : fileName,
    percent: 50,
    dismissible: false,
    steps: [
      { key: "upload", label: "1. Upload & Read File", status: "done", statusText: `Done (${fileName})` },
      {
        key: "validate",
        label: "2. Parse & Validate Records",
        status: preSkippedCount > 0 ? "warning" : "done",
        statusText: validateStatusText
      },
      {
        key: "enrich",
        label: "3. Resolve County & NWS Zones",
        status: "active",
        statusText: "Resolving NWS Zones..."
      },
      {
        key: "commit",
        label: `4. Commit in Batches of ${CSV_COMMIT_CHUNK_SIZE}`,
        status: "pending",
        statusText: "Pending"
      }
    ]
  });

  updateProgressModal({
    percent: 50,
    stepText: `Resolving NWS alert zones for ${facilities.length} facilities...`
  });

  const enrichResult = (await enrichFacilitiesBatchWithProgress(facilities, true, {
    startPct: 50,
    endPct: 85
  })) || { total: facilities.length, mappedCount: facilities.length, unmappedRows: [] };

  const unmappedRows = enrichResult.unmappedRows || [];
  const mappedCount = enrichResult.mappedCount ?? facilities.length - unmappedRows.length;
  setImportStep(
    "enrich",
    unmappedRows.length > 0 ? "warning" : "done",
    unmappedRows.length > 0 ? `${mappedCount} Mapped, ${unmappedRows.length} Unmapped` : `${mappedCount} Mapped`
  );

  setImportStep("commit", "active", "Saving Batches...");
  const totalBatches = Math.ceil(facilities.length / CSV_COMMIT_CHUNK_SIZE);
  let savedBatches = 0;
  let savedCount = 0;
  let serverSkipped = 0;
  let lastRes = null;
  const failedChunks = [];

  for (let i = 0; i < facilities.length; i += CSV_COMMIT_CHUNK_SIZE) {
    const batchNumber = Math.floor(i / CSV_COMMIT_CHUNK_SIZE) + 1;
    const chunk = facilities.slice(i, i + CSV_COMMIT_CHUNK_SIZE);
    const pct = Math.min(99, Math.round(85 + ((batchNumber - 1) / totalBatches) * 14));
    updateProgressModal({
      percent: pct,
      stepText: `Committing batch ${batchNumber} of ${totalBatches}...`,
      subtext: `Saving ${chunk.length} facilities (batch ${batchNumber} of ${totalBatches})...`
    });

    try {
      const res = await apiRequest("/api/facilities", {
        method: "POST",
        body: chunk
      });
      lastRes = res;
      savedBatches++;
      savedCount += typeof res?.importedCount === "number" ? res.importedCount : chunk.length;
      serverSkipped += typeof res?.skippedCount === "number" ? res.skippedCount : 0;
    } catch (chunkErr) {
      const errMsg = formatApiError(chunkErr);
      failedChunks.push({
        batchNumber,
        totalBatches,
        count: chunk.length,
        ids: chunk.map((f) => f.id || ""),
        facilities: chunk,
        error: errMsg
      });
      logDiagnostic("error", "IMPORT", `CSV batch ${batchNumber}/${totalBatches} failed: ${errMsg}`);
    }
  }

  const failedByFac = new Map();
  for (const u of unmappedRows) {
    if (u.facility) {
      failedByFac.set(u.facility, {
        ...u.facility,
        failureReason: u.reason || "Unmapped (missing coordinates)"
      });
    }
  }
  for (const chunk of failedChunks) {
    const chunkReason = `Batch ${chunk.batchNumber}/${chunk.totalBatches} save failed: ${chunk.error}`;
    for (const fac of chunk.facilities) {
      if (failedByFac.has(fac)) {
        const existingFailed = failedByFac.get(fac);
        existingFailed.failureReason = `${existingFailed.failureReason}; ${chunkReason}`;
      } else {
        failedByFac.set(fac, {
          ...fac,
          failureReason: chunkReason
        });
      }
    }
  }
  lastImportFailedRows = [...preSkippedRows, ...Array.from(failedByFac.values())];

  const totalSkipped = preSkippedCount + serverSkipped;
  const facWord = savedCount === 1 ? "facility" : "facilities";

  if (savedCount === 0 && failedChunks.length > 0) {
    setImportStep("commit", "error", `0 of ${totalBatches} Batches Saved`);
    failProgressModal({
      title: "Facility CSV Import Report",
      stepText: "Database Commit Failed",
      subtext: `Could not save any of the ${totalBatches} batch(es) to Mission Control.`,
      errorText: `Failed to save facilities: ${failedChunks[0].error}`
    });
    renderImportOutcomeReport({
      savedCount,
      mappedCount,
      rejectedDuplicateReport,
      skippedDuplicateRowCount: skippedDuplicateRows.length,
      unmappedRows,
      invertedAdjustments,
      failedChunks
    });
    return null;
  }

  logDiagnostic(
    "info",
    "IMPORT",
    `CSV import committed "${fileName}": ${savedCount} imported, ${totalSkipped} skipped` +
      (serverSkipped > 0 ? ` (${serverSkipped} skipped by server)` : "")
  );

  setImportStep(
    "commit",
    failedChunks.length > 0 ? "warning" : "done",
    `${savedBatches} of ${totalBatches} Batches Saved`
  );

  const hasWarnings =
    rejectedDuplicateReport.length > 0 ||
    unmappedRows.length > 0 ||
    invertedAdjustments.length > 0 ||
    failedChunks.length > 0 ||
    totalSkipped > 0;

  if (hasWarnings) {
    const issueCount =
      rejectedDuplicateReport.length + unmappedRows.length + invertedAdjustments.length + failedChunks.length;
    const details = [];
    if (rejectedDuplicateReport.length > 0) {
      details.push(
        `${skippedDuplicateRows.length} duplicate row${skippedDuplicateRows.length === 1 ? "" : "s"} skipped`
      );
    }
    if (unmappedRows.length > 0) {
      details.push(`${unmappedRows.length} site${unmappedRows.length === 1 ? "" : "s"} could not be geocoded`);
    }
    if (invertedAdjustments.length > 0) {
      details.push(
        `${invertedAdjustments.length} coordinate pair${invertedAdjustments.length === 1 ? "" : "s"} auto-swapped`
      );
    }
    if (failedChunks.length > 0) {
      details.push(`${failedChunks.length} save batch${failedChunks.length === 1 ? "" : "es"} failed`);
    }
    const detailSuffix = details.length > 0 ? ` ${details.join(", ")}.` : "";

    completeProgressModal({
      title: "Facility CSV Import Report",
      variant: "warning",
      badgeText: "Completed with Warnings",
      stepText:
        issueCount > 0
          ? `⚠ Import Finished with ${issueCount} Item${issueCount === 1 ? "" : "s"} Needing Review`
          : "⚠ Import Completed with Skipped Rows",
      subtext: `${savedCount} ${facWord} imported, ${totalSkipped} skipped across ${savedBatches} of ${totalBatches} batch(es).`,
      summaryText: `⚠ Import finished: ${savedCount} ${facWord} imported, ${totalSkipped} skipped.${detailSuffix}`
    });
  } else {
    completeProgressModal({
      title: "Facility CSV Import Report",
      variant: "success",
      badgeText: "100%",
      stepText: "✓ Import Completed Successfully!",
      subtext: `${savedCount} ${facWord} imported, ${totalSkipped} skipped across ${savedBatches} of ${totalBatches} batch(es).`,
      summaryText: `✓ Import complete! ${savedCount} ${facWord} imported, ${totalSkipped} skipped.`
    });
  }

  renderImportOutcomeReport({
    savedCount,
    mappedCount,
    rejectedDuplicateReport,
    skippedDuplicateRowCount: skippedDuplicateRows.length,
    unmappedRows,
    invertedAdjustments,
    failedChunks
  });

  await loadAdminFacilities();
  if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
  if (typeof window.loadAdminGroups === "function") await window.loadAdminGroups();
  return lastRes;
}

export async function confirmCsvImport() {
  if (!pendingCsvImport?.validation) return null;
  const { fileName, fileSize, validation } = pendingCsvImport;
  if (validation.fileError || validation.importableRows.length === 0) return null;

  pendingCsvImport = null;
  closeModal("modal-csv-import-preview", { invokeOnClose: false });

  const dupLinesById = new Map();
  const skippedDuplicateRows = [];
  const preSkippedRows = [];

  for (const item of validation.errorRows) {
    const isDup = item.reasons.some((r) => r.code === "duplicate_id");
    if (isDup) {
      const id = item.facility.id;
      if (!dupLinesById.has(id)) {
        dupLinesById.set(id, item.duplicateFirstLine ? [item.duplicateFirstLine] : []);
      }
      dupLinesById.get(id).push(item.rowNumber);
      const dupRow = {
        ...item.facility,
        failureReason: `Duplicate ID skipped (CSV lines ${dupLinesById.get(id).join(", ")})`
      };
      skippedDuplicateRows.push(dupRow);
      preSkippedRows.push(dupRow);
    } else {
      preSkippedRows.push({
        ...item.facility,
        failureReason: item.badgeText || "Skipped during validation"
      });
    }
  }

  const rejectedDuplicateReport = Array.from(dupLinesById.entries()).map(([id, lines]) => ({
    id,
    lines,
    message: `ID "${id}" duplicated on lines ${lines.join(", ")}`
  }));

  const invertedAdjustments = validation.importableRows
    .filter((item) => item.swappedCoords)
    .map((item) => ({
      id: item.facility.id,
      name: item.facility.name,
      origLat: item.origLat,
      origLon: item.origLon,
      lat: item.facility.lat,
      lon: item.facility.lon,
      message: `${item.facility.id} (${item.facility.name}): Swapped Lat ${item.origLat}, Lon ${item.origLon} → Lat ${item.facility.lat}, Lon ${item.facility.lon}`
    }));

  const facilitiesToCommit = validation.importableRows.map((item) => item.facility);
  return commitCsvImport(facilitiesToCommit, {
    fileName,
    fileSize,
    preSkippedCount: validation.summary.error,
    rejectedDuplicateReport,
    skippedDuplicateRows,
    preSkippedRows,
    invertedAdjustments
  });
}

export function importCsv(e) {
  const file = e.target.files ? e.target.files[0] : null;
  if (!file) return;

  logDiagnostic("info", "IMPORT", `CSV file selected: "${file.name}" (${(file.size / 1024).toFixed(1)} KB)`);

  const reader = new FileReader();
  reader.onload = (evt) => {
    if (e.target) e.target.value = "";
    const text = typeof evt?.target?.result === "string" ? evt.target.result : "";
    const validation = parseAndValidateCsv(text, state.currentGroups || []);
    pendingCsvImport = {
      fileName: file.name,
      fileSize: file.size,
      validation
    };
    renderCsvImportPreview(validation, file.name);
    openModal("modal-csv-import-preview", {
      onClose: () => {
        pendingCsvImport = null;
      }
    });
  };

  reader.readAsText(file);
}

export function downloadCsvTemplate() {
  const headers = [
    "id",
    "name",
    "groupId",
    "address",
    "city",
    "state",
    "zip",
    "county",
    "lat",
    "lon",
    "wfo",
    "countyFips",
    "zoneUgc",
    "fireZone",
    "radarStation",
    "importedAt"
  ];
  const rows = [
    [
      "FAC-001",
      "North Operations Center",
      "Region 01 - North Operations",
      "100 Sample Industrial Pkwy",
      "Springfield",
      "SC",
      "29000",
      "Sample County",
      "34.10",
      "-79.80",
      "CAE",
      "SCC041",
      "SCZ039",
      "SCZ039",
      "KCAE",
      "2026-10-08T16:00:00.000Z"
    ],
    [
      "FAC-002",
      "Central Operations Hub",
      "Region 02 - Central Operations",
      "200 Example Commerce Blvd",
      "Midtown",
      "SC",
      "29001",
      "Central County",
      "34.00",
      "-81.00",
      "CAE",
      "SCC079",
      "SCZ028",
      "SCZ028",
      "KCAE",
      "2026-10-08T16:00:00.000Z"
    ]
  ];
  const csvContent = [
    headers.join(","),
    ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
  ].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "facility_import_template.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportCsv() {
  const facilities = state.currentFacilities || [];
  if (!facilities || facilities.length === 0) {
    showToast("No facilities to export.", "info");
    return;
  }

  const headers = [
    "id",
    "name",
    "groupId",
    "address",
    "city",
    "state",
    "zip",
    "county",
    "lat",
    "lon",
    "wfo",
    "countyFips",
    "zoneUgc",
    "fireZone",
    "radarStation",
    "importedAt"
  ];
  const rows = facilities.map((f) => [
    f.id,
    `"${(f.name || "").replace(/"/g, '""')}"`,
    `"${(f.groupId || f.group || "").replace(/"/g, '""')}"`,
    `"${(f.address || "").replace(/"/g, '""')}"`,
    `"${(f.city || "").replace(/"/g, '""')}"`,
    `"${(f.state || "").replace(/"/g, '""')}"`,
    `"${(f.zip || "").replace(/"/g, '""')}"`,
    `"${(f.county || "").replace(/"/g, '""')}"`,
    f.lat ?? f.latitude ?? "",
    f.lon ?? f.longitude ?? "",
    f.wfo || "",
    f.countyFips || "",
    f.zoneUgc || "",
    f.fireZone || "",
    f.radarStation || "",
    f.importedAt || new Date().toISOString()
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `facilities_inventory_${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function initAddressAutofill() {
  if (addressAutofillInitialized) return;
  const input = document.getElementById("fac-address");
  const dropdown = document.getElementById("address-suggestions-list");
  if (!input || !dropdown || typeof input.addEventListener !== "function") return;
  addressAutofillInitialized = true;

  input.addEventListener("input", (e) => {
    const query = e.target.value.trim();
    const clearBtn = document.getElementById("fac-address-clear-btn");
    const spinner = document.getElementById("fac-address-spinner");
    if (clearBtn) clearBtn.style.display = query.length > 0 ? "flex" : "none";

    cancelAddressAutofillRequest();

    if (query.length < 3) {
      if (spinner) spinner.style.display = "none";
      hideAddressSuggestions();
      return;
    }

    addressSearchDebounceTimer = setTimeout(() => {
      addressSearchDebounceTimer = null;
      fetchAddressSuggestions(query);
    }, 280);
  });

  input.addEventListener("keydown", (e) => {
    if (!dropdown || dropdown.style.display === "none") return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (addressSuggestions.length === 0) return;
      selectedSuggestionIndex = (selectedSuggestionIndex + 1) % addressSuggestions.length;
      updateSuggestionSelection();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (addressSuggestions.length === 0) return;
      selectedSuggestionIndex = (selectedSuggestionIndex - 1 + addressSuggestions.length) % addressSuggestions.length;
      updateSuggestionSelection();
    } else if (e.key === "Enter") {
      if (selectedSuggestionIndex >= 0 && selectedSuggestionIndex < addressSuggestions.length) {
        e.preventDefault();
        e.stopPropagation();
        selectAddressSuggestion(selectedSuggestionIndex);
      }
    } else if (e.key === "Escape") {
      hideAddressSuggestions();
    }
  });

  input.addEventListener("focus", () => {
    const query = input.value.trim();
    if (query.length >= 3 && addressSuggestions.length > 0) {
      dropdown.style.display = "block";
    }
  });

  if (typeof document.addEventListener === "function") {
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".address-autofill-wrapper")) {
        hideAddressSuggestions();
      }
    });
  }

  const latEl = document.getElementById("fac-lat");
  const lonEl = document.getElementById("fac-lon");
  const onCoordsBlur = () => {
    const lat = parseFloat(latEl?.value);
    const lon = parseFloat(lonEl?.value);
    if (!Number.isNaN(lat) && !Number.isNaN(lon) && (lat !== 0 || lon !== 0)) {
      resolveLocationMetadata(lat, lon);
    }
  };
  if (latEl && typeof latEl.addEventListener === "function") latEl.addEventListener("blur", onCoordsBlur);
  if (lonEl && typeof lonEl.addEventListener === "function") lonEl.addEventListener("blur", onCoordsBlur);
}

export const ZONE_CODE_METADATA = {
  wfo: {
    title: "Weather Forecast Office (WFO)",
    category: "Forecast Office",
    badgeLabel: "WFO",
    icon: "📡",
    color: getCssToken("--accent-cyan"),
    bg: "rgba(56, 189, 248, 0.15)",
    border: "rgba(56, 189, 248, 0.4)",
    desc: "The designated NOAA National Weather Service regional forecast office responsible for local meteorological warnings, Area Forecast Discussions (AFD), and hydrologic operations.",
    services: [
      { name: "Live Convective Warnings", icon: "⛈️", note: "Severe Thunderstorm, Tornado & Flash Flood warnings" },
      {
        name: "Area Forecast Discussions (AFD)",
        icon: "📝",
        note: "Technical meteorological synopses and model divergence"
      },
      { name: "NOAA Weather Radio (NWR)", icon: "📻", note: "Controls local transmitter audio broadcasts" },
      { name: "SKYWARN Spotter Activations", icon: "🌪️", note: "Local severe ground-truth spotter coordination" }
    ],
    formatName: (code) => {
      const wfoNames = {
        CAE: "CAE - Columbia, SC (Central SC & CSRA)",
        CHS: "CHS - Charleston, SC (Coastal SC & SE GA)",
        GSP: "GSP - Greenville-Spartanburg, SC (Upstate SC & W NC)",
        ILM: "ILM - Wilmington, NC (NE Coastal SC & SE NC)",
        FFC: "FFC - Peachtree City / Atlanta, GA",
        RNK: "RNK - Blacksburg, VA",
        RAH: "RAH - Raleigh, NC"
      };
      return wfoNames[code.toUpperCase()] || `${code.toUpperCase()} Forecast Office`;
    },
    docUrl: (code) => {
      const normalized = String(code || "").trim();
      return normalized ? `https://www.weather.gov/${encodeURIComponent(normalized.toLowerCase())}` : "";
    }
  },
  county: {
    title: "County UGC / FIPS Code",
    category: "County Jurisdiction",
    badgeLabel: "County Code",
    icon: "🏛️",
    color: getCssToken("--accent-amber-light"),
    bg: "rgba(251, 191, 36, 0.15)",
    border: "rgba(251, 191, 36, 0.4)",
    desc: "Universal Geographic Code (UGC) for county-level emergency alerting and civil jurisdiction. Used by government agencies to target county-wide hazard declarations.",
    services: [
      {
        name: "NWS County-Level Alerts",
        icon: "🚨",
        note: "Tornado & Severe Thunderstorm Watches, Flood Watches, Winter Storms"
      },
      {
        name: "FEMA IPAWS",
        icon: "🏛️",
        note: "Integrated Public Alert & Warning System, Federal Disaster Declarations"
      },
      {
        name: "Emergency Alert System (EAS)",
        icon: "📡",
        note: "Broadcast Specific Area Message Encoding (SAME) on TV & Radio"
      },
      {
        name: "Wireless Emergency Alerts (WEA)",
        icon: "📱",
        note: "Cell-tower targeted commercial mobile service alerts"
      }
    ],
    formatName: (code) => {
      const normalized = String(code || "")
        .trim()
        .toUpperCase();
      const name = lookupCountyNameFromCode(normalized);
      const ugcStateMatch = normalized.match(/^([A-Z]{2})[CZ]\d{3}$/);
      const stateCode = ugcStateMatch ? ugcStateMatch[1] : "";
      if (name) {
        return stateCode ? `${normalized} (${name} County, ${stateCode})` : `${normalized} (${name} County)`;
      }
      return stateCode ? `${normalized} (${stateCode} County Code)` : `${normalized} (County Code)`;
    },
    docUrl: (code) => {
      const normalized = String(code || "").trim();
      return normalized ? `https://api.weather.gov/zones/county/${encodeURIComponent(normalized)}` : "";
    }
  },
  zone: {
    title: "Public Forecast Zone UGC",
    category: "Public Forecast Zone",
    badgeLabel: "Forecast Zone",
    icon: "⛅",
    color: getCssToken("--accent-purple-light"),
    bg: "rgba(192, 132, 252, 0.15)",
    border: "rgba(192, 132, 252, 0.4)",
    desc: "Sub-county meteorological public zone used by NOAA for non-precipitation ambient weather advisories where conditions vary by elevation, terrain, or microclimate.",
    services: [
      {
        name: "NWS Ambient Advisories",
        icon: "☀️",
        note: "Heat Advisories, Wind Chill, Dense Fog, Air Quality, Frost/Freeze"
      },
      { name: "WPC Excessive Rainfall (ERO)", icon: "🌧️", note: "Day 1-3 excessive rainfall flash flood risk contours" },
      { name: "7-Day Public Zone Forecasts", icon: "📅", note: "Extended local tabular forecasts and outlooks" },
      { name: "High Wind Advisories", icon: "💨", note: "Sustained non-convective wind warnings" }
    ],
    formatName: (code) => `${code} (NOAA Public Forecast Zone)`,
    docUrl: (code) => {
      const normalized = String(code || "").trim();
      return normalized ? `https://api.weather.gov/zones/forecast/${encodeURIComponent(normalized)}` : "";
    }
  },
  fire: {
    title: "Fire Weather Zone UGC",
    category: "Fire Weather Zone",
    badgeLabel: "Fire Zone",
    icon: "🔥",
    color: getCssToken("--accent-red-light"),
    bg: "rgba(248, 113, 113, 0.15)",
    border: "rgba(248, 113, 113, 0.4)",
    desc: "Specialized meteorological zone for wildland fire behavior forecasting, monitoring relative humidity, sustained wind velocity, and fuel moisture levels.",
    services: [
      { name: "Red Flag Warnings", icon: "🔥", note: "Critical wildland fire conditions imminent or occurring" },
      { name: "Fire Weather Watches", icon: "🚒", note: "Favorable dry/wind conditions for rapid wildfire spread" },
      { name: "NIFC Threat Indices", icon: "🌲", note: "National Interagency Fire Center wildfire indices" },
      { name: "Prescribed Burn Operations", icon: "💨", note: "Smoke dispersion and burn clearance advisories" }
    ],
    formatName: (code) => `${code} (Fire Weather Zone)`,
    docUrl: (code) => {
      const normalized = String(code || "").trim();
      return normalized ? `https://api.weather.gov/zones/fire/${encodeURIComponent(normalized)}` : "";
    }
  },
  radar: {
    title: "NEXRAD Doppler Radar Station",
    category: "Doppler Radar",
    badgeLabel: "Doppler Radar",
    icon: "📡",
    color: getCssToken("--accent-green-light"),
    bg: "rgba(74, 222, 128, 0.15)",
    border: "rgba(74, 222, 128, 0.4)",
    desc: "WSR-88D Next Generation Weather Radar station scanning this facility's airspace with base reflectivity, velocity azimuth display, and dual-polarization debris tracking.",
    services: [
      {
        name: "Live Doppler Reflectivity",
        icon: "📡",
        note: "Base & composite reflectivity, storm cell precipitation"
      },
      {
        name: "Storm Relative Velocity (SRV)",
        icon: "🌪️",
        note: "Mesocyclone rotation & tornado vortex signatures (TVS)"
      },
      {
        name: "Dual-Pol Debris Correlation",
        icon: "⚡",
        note: "Tornadic Debris Signatures (TDS) and hail core sizing"
      },
      { name: "MRMS Precipitation Rates", icon: "🌧️", note: "Multi-Radar Multi-Sensor quantitative precipitation" }
    ],
    formatName: (code) => {
      const radarNames = {
        KCAE: "KCAE - Columbia, SC (NEXRAD WSR-88D)",
        KCLX: "KCLX - Charleston, SC (NEXRAD WSR-88D)",
        KGSP: "KGSP - Greer / Greenville, SC (NEXRAD WSR-88D)",
        KLTX: "KLTX - Wilmington, NC (NEXRAD WSR-88D)",
        KMRX: "KMRX - Morristown, TN (NEXRAD WSR-88D)",
        KFFC: "KFFC - Peachtree City, GA (NEXRAD WSR-88D)"
      };
      return radarNames[code.toUpperCase()] || `${code.toUpperCase()} (NEXRAD Radar)`;
    },
    docUrl: (code) => {
      const normalized = String(code || "").trim();
      return normalized ? `https://radar.weather.gov/station/${encodeURIComponent(normalized.toLowerCase())}` : "";
    }
  }
};

export function showZoneBadgeHover(event, type, code, _facId) {
  const tooltip = document.getElementById("zone-code-tooltip");
  if (!tooltip) return;
  const meta = ZONE_CODE_METADATA[type];
  if (!meta) return;

  const target = event.currentTarget || event.target;
  const rect = target.getBoundingClientRect();
  const formatted = meta.formatName(code);

  tooltip.innerHTML = `
    <div class="zone-tooltip-header">
      <div class="zone-tooltip-title">${meta.icon} ${escapeHtml(meta.title)}</div>
      <span class="zone-tooltip-chip" style="background: ${meta.bg}; color: ${meta.color}; border: 1px solid ${meta.border};">${escapeHtml(code)}</span>
    </div>
    <div style="font-weight: 600; font-size: var(--font-size-xs); color: var(--text-bright); margin-bottom: 4px;">${escapeHtml(formatted)}</div>
    <div class="zone-tooltip-desc">${escapeHtml(meta.desc)}</div>
    <div class="zone-tooltip-services">
      <div style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-dim); text-transform: uppercase; margin-bottom: 2px;">Services Utilizing This Code:</div>
      ${meta.services
        .map(
          (s) => `
        <div class="zone-tooltip-service-item">
          <span>${s.icon}</span> <strong>${escapeHtml(s.name)}</strong>
        </div>
      `
        )
        .join("")}
    </div>
    <div class="zone-tooltip-hint">👉 Click badge for full services guide &amp; copy code</div>
  `;

  tooltip.style.display = "block";
  tooltip.style.opacity = "1";

  const tooltipWidth = 320;
  const tooltipHeight = tooltip.offsetHeight || 180;
  let left = rect.left + window.scrollX;
  let top = rect.bottom + 6 + window.scrollY;

  if (rect.left + tooltipWidth > window.innerWidth - 16) {
    left = window.innerWidth - tooltipWidth - 16;
  }
  if (rect.bottom + tooltipHeight > window.innerHeight - 16) {
    top = rect.top - tooltipHeight - 6 + window.scrollY;
  }

  tooltip.style.left = `${Math.max(10, left)}px`;
  tooltip.style.top = `${Math.max(10, top)}px`;
}

export function hideZoneBadgeHover() {
  const tooltip = document.getElementById("zone-code-tooltip");
  if (tooltip) {
    tooltip.style.display = "none";
    tooltip.style.opacity = "0";
  }
}

export function openZoneCodeDetail(event, type, code, facId) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  hideZoneBadgeHover();

  const modal = document.getElementById("modal-zone-detail");
  const body = document.getElementById("zone-detail-body");
  const meta = ZONE_CODE_METADATA[type];
  if (!modal || !body || !meta) return;

  const fac = (state.currentFacilities || []).find((f) => f.id === facId);
  const formatted = meta.formatName(code);
  const rawDocUrl = meta.docUrl ? meta.docUrl(code) : "";
  const docUrl = sanitizeHttpUrl(rawDocUrl);

  const catEl = document.getElementById("zone-detail-category");
  const iconEl = document.getElementById("zone-detail-icon");
  const nameEl = document.getElementById("zone-detail-name");
  if (catEl) catEl.textContent = meta.category;
  if (iconEl) iconEl.textContent = meta.icon;
  if (nameEl) nameEl.textContent = meta.title;

  bindZoneDetailDelegation(body);
  body.innerHTML = `
    <div class="zone-detail-code-banner" style="background: ${meta.bg}; border-color: ${meta.border};">
      <div>
        <div style="font-size: var(--font-size-xs); text-transform: uppercase; font-weight: 700; color: ${meta.color}; margin-bottom: 2px;">Active Operational Code</div>
        <div class="zone-detail-code-pill" style="color: ${meta.color};">${escapeHtml(code)}</div>
        <div style="font-size: 12.5px; font-weight: 600; color: var(--text-bright); margin-top: 2px;">${escapeHtml(formatted)}</div>
      </div>
      <button type="button" class="btn-primary" data-action="copy-zone-code" data-zone-code="${escapeHtml(code)}" style="padding: 7px 14px; font-size: 12px; font-weight: 700; background: ${meta.color}; border-color: ${meta.color}; color: var(--bg-primary);">
        📋 Copy Code
      </button>
    </div>

    ${
      fac
        ? `
      <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--bg-border); border-radius: 6px; padding: 10px 14px; margin-bottom: 14px; font-size: 12px;">
        <span style="color: var(--text-dim);">Monitored Location:</span>
        <strong style="color: var(--accent-blue-light); margin-left: 4px;">${escapeHtml(fac.name || fac.id)}</strong>
        ${fac.address ? `<span style="color: var(--text-muted); margin-left: 6px;">(${escapeHtml(fac.address)}, ${escapeHtml(fac.city || "")})</span>` : ""}
      </div>
    `
        : ""
    }

    <div style="margin-bottom: 14px;">
      <h4 style="margin: 0 0 6px 0; font-size: 13px; color: var(--text-main);">What This Code Represents:</h4>
      <p style="margin: 0; font-size: 12.5px; color: var(--text-muted); line-height: 1.55;">${escapeHtml(meta.desc)}</p>
    </div>

    <div style="margin-bottom: 16px;">
      <h4 style="margin: 0 0 8px 0; font-size: 13px; color: var(--text-main);">Emergency Feeds &amp; Public Services Utilizing This Code:</h4>
      <div class="zone-services-grid">
        ${meta.services
          .map(
            (s) => `
          <div class="zone-service-card">
            <div class="zone-service-card-title">
              <span>${s.icon}</span> <span>${escapeHtml(s.name)}</span>
            </div>
            <div class="zone-service-card-note">${escapeHtml(s.note)}</div>
          </div>
        `
          )
          .join("")}
      </div>
    </div>

    <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--bg-border); padding-top: 14px; flex-wrap: gap; gap: 10px;">
      ${
        docUrl
          ? `
        <a href="${escapeHtml(docUrl)}" target="_blank" rel="noopener noreferrer" class="btn-secondary" style="font-size: var(--font-size-xs); padding: 6px 12px; display: inline-flex; align-items: center; gap: 5px; text-decoration: none;">
          🌐 View on NOAA / weather.gov ↗
        </a>
      `
          : `<span></span>`
      }
      <button type="button" class="btn-secondary" onclick="closeZoneDetailModal()" style="padding: 6px 16px; font-size: 12px;">Close</button>
    </div>
  `;

  openModal(modal);
}

export function closeZoneDetailModal() {
  closeModal("modal-zone-detail");
}

export async function copyZoneCodeToClipboard(code) {
  try {
    await navigator.clipboard.writeText(code);
    showToast(`✓ Copied "${code}" to clipboard!`, "success");
  } catch (_) {
    showToast(`Code: ${code}`, "info");
  }
}

if (typeof window !== "undefined") {
  window.loadAdminFacilities = loadAdminFacilities;
  window.toggleFacilityGridEditMode = toggleFacilityGridEditMode;
  window.cancelFacilityGridEditMode = cancelFacilityGridEditMode;
  window.toggleSelectAllFacilities = toggleSelectAllFacilities;
  window.updateSelectedFacilitiesCount = updateSelectedFacilitiesCount;
  window.openAddFacilityModal = openAddFacilityModal;
  window.closeFacilityModal = closeFacilityModal;
  window.addFacility = addFacility;
  window.deleteSelectedFacilities = deleteSelectedFacilities;
  window.clearFacilityAddressInput = clearFacilityAddressInput;
  window.selectAddressSuggestion = selectAddressSuggestion;
  window.closeZoneDetailModal = closeZoneDetailModal;
  window.enrichAllFacilitiesNow = enrichAllFacilitiesNow;
  window.downloadCsvTemplate = downloadCsvTemplate;
  window.exportCsv = exportCsv;
  window.importCsv = importCsv;
  window.downloadFailedImportRowsCsv = downloadFailedImportRowsCsv;
  window.closeImportProgressModal = closeImportProgressModal;
}
