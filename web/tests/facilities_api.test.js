// web/tests/facilities_api.test.js
// Unit tests verifying all seven internal API calls in web/src/admin/facilities.js
// route through apiRequest() and formatApiError() with consistent auth, error parsing,
// diagnostics, and edge-case handling.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

// ---------------------------------------------------------------------------
// Minimal DOM & Browser Environment Harness
// ---------------------------------------------------------------------------
const domElements = new Map();
const docListeners = new Map();
let customQuerySelectorAll = null;

class MockClassList {
  constructor() {
    this._set = new Set();
  }
  add(...names) {
    names.forEach((n) => {
      if (n) this._set.add(n);
    });
  }
  remove(...names) {
    names.forEach((n) => {
      this._set.delete(n);
    });
  }
  contains(name) {
    return this._set.has(name);
  }
}

class MockElement {
  constructor(id = "", tagName = "DIV") {
    this.id = id;
    this.tagName = tagName;
    this.innerHTML = "";
    this.textContent = "";
    this.value = "";
    this.checked = false;
    this.indeterminate = false;
    this.disabled = false;
    this.hidden = false;
    this.className = "";
    this.focused = false;
    this.style = { display: "", width: "", overflow: "", opacity: "", transform: "" };
    this.classList = new MockClassList();
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this._listeners = new Map();
    this._childSelectors = new Map();
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k) {
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  removeAttribute(k) {
    this.attributes.delete(k);
  }
  appendChild(child) {
    child.parentNode = this;
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) this.children.splice(idx, 1);
  }
  remove() {
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx !== -1) this.parentNode.children.splice(idx, 1);
    }
  }
  focus() {
    this.focused = true;
  }
  click() {
    this.clicked = true;
  }
  querySelector(sel) {
    if (this._childSelectors.has(sel)) {
      return this._childSelectors.get(sel);
    }
    if (sel === ".step-status") {
      if (!this._stepStatus) {
        this._stepStatus = new MockElement(`${this.id}-status`, "SPAN");
        this.appendChild(this._stepStatus);
      }
      return this._stepStatus;
    }
    if (sel === ".step-icon") {
      if (!this._stepIcon) {
        this._stepIcon = new MockElement(`${this.id}-icon`, "SPAN");
        this.appendChild(this._stepIcon);
      }
      return this._stepIcon;
    }
    if (sel === ".step-label") {
      if (!this._stepLabel) {
        this._stepLabel = new MockElement(`${this.id}-label`, "SPAN");
        this.appendChild(this._stepLabel);
      }
      return this._stepLabel;
    }
    return null;
  }
  querySelectorAll() {
    return [];
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this._listeners.get(type)?.delete(fn);
  }
  dispatchEvent(type, event = {}) {
    const listeners = this._listeners.get(type);
    if (!listeners) return;
    for (const fn of Array.from(listeners)) {
      fn(event);
    }
  }
  contains(node) {
    return node === this || this.children.some((c) => c.contains?.(node));
  }
}

function registerEl(id, tagName = "DIV") {
  const el = new MockElement(id, tagName);
  domElements.set(id, el);
  return el;
}

function resetDom() {
  domElements.clear();
  customQuerySelectorAll = null;
  const body = new MockElement("body", "BODY");
  globalThis.document = {
    body,
    activeElement: null,
    getElementById: (id) => domElements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: (sel) => (typeof customQuerySelectorAll === "function" ? customQuerySelectorAll(sel) : []),
    createElement: (tag) => new MockElement("", String(tag || "DIV").toUpperCase()),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent: (evt) => {
      const set = docListeners.get(evt?.type);
      if (!set) return;
      for (const fn of Array.from(set)) fn(evt);
    },
    contains: () => true
  };
  globalThis.window = {
    location: { origin: "http://localhost:8787", hostname: "localhost", protocol: "http:" },
    addEventListener: () => {},
    removeEventListener: () => {},
    loadFacilitiesOnMap: null,
    loadAdminGroups: null
  };
  globalThis.localStorage = {
    _data: new Map(),
    getItem(k) {
      return this._data.has(k) ? this._data.get(k) : null;
    },
    setItem(k, v) {
      this._data.set(k, String(v));
    },
    removeItem(k) {
      this._data.delete(k);
    }
  };

  // Toast container
  registerEl("toast-container");

  // Shared confirm dialog elements (matching web/src/core/dialogs.js)
  registerEl("modal-shared-dialog");
  registerEl("shared-dialog-title");
  registerEl("shared-dialog-message");
  registerEl("shared-dialog-form", "FORM");
  registerEl("shared-dialog-input-wrap");
  registerEl("shared-dialog-input", "INPUT");
  registerEl("shared-dialog-textarea-wrap");
  registerEl("shared-dialog-textarea", "TEXTAREA");
  registerEl("shared-dialog-error");
  registerEl("shared-dialog-cancel-btn", "BUTTON");
  registerEl("shared-dialog-confirm-btn", "BUTTON");
  registerEl("shared-dialog-close-btn", "BUTTON");

  // Progress modal elements (matching web/src/core/modal.js)
  registerEl("modal-import-progress");
  registerEl("import-progress-title");
  registerEl("import-progress-step-text");
  registerEl("import-progress-subtext");
  registerEl("import-progress-bar-fill");
  registerEl("import-progress-badge");
  registerEl("import-complete-summary");
  registerEl("import-outcome-report");
  registerEl("btn-import-download-failed", "BUTTON");
  registerEl("btn-import-progress-close", "BUTTON");
  registerEl("step-row-upload");
  registerEl("step-row-validate");
  registerEl("step-row-enrich");
  registerEl("step-row-commit");

  // Facility form & table elements
  const modalFacility = registerEl("modal-facility", "DIV");
  modalFacility.classList.add("modal-overlay");
  const facCloseBtn = registerEl("fac-close-btn", "BUTTON");
  const facCancelBtn = registerEl("fac-cancel-btn", "BUTTON");
  facCancelBtn.textContent = "Cancel";
  modalFacility.appendChild(facCloseBtn);
  modalFacility.appendChild(facCancelBtn);
  modalFacility._childSelectors.set(".modal-close-btn", facCloseBtn);
  modalFacility._childSelectors.set('.modal-footer [data-click-action="closeFacilityModal"]', facCancelBtn);
  registerEl("fac-modal-title", "H3");
  const facSubmitBtn = registerEl("fac-submit-btn", "BUTTON");
  facSubmitBtn.textContent = "💾 Save Facility";
  registerEl("fac-address-clear-btn", "BUTTON");
  registerEl("fac-address-spinner", "SPAN");
  registerEl("address-suggestions-list", "DIV");
  registerEl("facilities-table-body", "TBODY");
  registerEl("th-facility-select", "TH");
  registerEl("th-facility-actions", "TH");
  registerEl("fac-id", "INPUT");
  registerEl("fac-name", "INPUT");
  registerEl("fac-group", "SELECT");
  registerEl("fac-address", "INPUT");
  registerEl("fac-city", "INPUT");
  registerEl("fac-state", "INPUT");
  registerEl("fac-zip", "INPUT");
  registerEl("fac-lat", "INPUT");
  registerEl("fac-lon", "INPUT");
  registerEl("fac-county", "INPUT");
  registerEl("fac-wfo", "INPUT");
  registerEl("fac-county-fips", "INPUT");
  registerEl("fac-zone-ugc", "INPUT");
  registerEl("fac-fire-zone", "INPUT");
  registerEl("fac-radar", "INPUT");
  registerEl("fac-nws-status");
  registerEl("btn-toggle-facility-grid", "BUTTON");
  registerEl("btn-cancel-facility-grid", "BUTTON");
  registerEl("btn-delete-selected-facilities", "BUTTON");
  registerEl("selected-facilities-count", "SPAN");
  registerEl("select-all-facilities-cb", "INPUT");
  registerEl("modal-csv-import-preview");
  registerEl("csv-import-preview-file-meta", "P");
  registerEl("csv-preview-count-ready", "SPAN");
  registerEl("csv-preview-count-warning", "SPAN");
  registerEl("csv-preview-count-skipped", "SPAN");
  registerEl("csv-import-preview-empty", "DIV");
  registerEl("csv-import-preview-table-wrap", "DIV");
  registerEl("csv-import-preview-tbody", "TBODY");
  registerEl("csv-import-preview-footer-summary", "P");
  registerEl("btn-csv-import-confirm", "BUTTON");
}

resetDom();

const { state } = await import("../src/core/state.js");
const { DIAGNOSTIC_LOGS } = await import("../src/core/diagnostics.js");
const {
  CSV_COMMIT_CHUNK_SIZE,
  ZONE_CODE_METADATA,
  resolveFacilityZones,
  resolveLocationMetadata,
  enrichFacilitiesBatchWithProgress,
  addFacility,
  deleteFacility,
  deleteSelectedFacilities,
  saveFacilityGridChanges,
  bindFacilitiesTableDelegation,
  openAddFacilityModal,
  editFacility,
  closeFacilityModal,
  loadAdminFacilities,
  toggleFacilityGridEditMode,
  cancelFacilityGridEditMode,
  importCsv,
  parseAndValidateCsv,
  confirmCsvImport,
  closeCsvImportPreviewModal,
  exportCsv,
  buildFailedImportRowsCsv,
  getLastImportFailedRows,
  openZoneCodeDetail
} = await import("../src/admin/facilities.js");

function getToasts() {
  const container = domElements.get("toast-container");
  return container ? container.children.map((c) => ({ className: c.className, html: c.innerHTML })) : [];
}

function confirmActiveDialog() {
  const form = domElements.get("shared-dialog-form");
  form.dispatchEvent("submit", { preventDefault() {} });
}

function cancelActiveDialog() {
  const cancelBtn = domElements.get("shared-dialog-cancel-btn");
  cancelBtn.dispatchEvent("click", { preventDefault() {} });
}

// ---------------------------------------------------------------------------
// 1. resolveFacilityZones
// ---------------------------------------------------------------------------
test("resolveFacilityZones routes through apiRequest with Bearer auth and returns null silently on HTTP and network errors", async () => {
  resetDom();
  state.authToken = "tok-zones";
  const origFetch = globalThis.fetch;

  try {
    // Success path
    let capturedUrl = "";
    let capturedHeaders = null;
    globalThis.fetch = async (url, init = {}) => {
      capturedUrl = String(url);
      capturedHeaders = init.headers;
      return new Response(JSON.stringify({ zones: { wfo: "CAE", zoneUgc: "SCZ028", countyFips: "SCC079" } }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    };

    const resolved = await resolveFacilityZones({ lat: 34.0, lon: -81.0 });
    assert.ok(capturedUrl.endsWith("/api/zones/resolve?lat=34&lon=-81"));
    assert.equal(capturedHeaders.Authorization, "Bearer tok-zones");
    assert.deepEqual(resolved, { wfo: "CAE", zoneUgc: "SCZ028", countyFips: "SCC079" });

    // HTTP error path: must return null and suppress diagnostic error logging (logErrors: false)
    const logsBeforeHttpErr = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () => new Response("Service unavailable", { status: 503 });
    const httpErrResult = await resolveFacilityZones({ lat: 34.0, lon: -81.0 });
    assert.equal(httpErrResult, null);
    assert.equal(DIAGNOSTIC_LOGS.length, logsBeforeHttpErr, "resolveFacilityZones must use logErrors: false");

    // Network error path: must return null and suppress diagnostic error logging
    const logsBeforeNetErr = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    const netErrResult = await resolveFacilityZones({ lat: 34.0, lon: -81.0 });
    assert.equal(netErrResult, null);
    assert.equal(DIAGNOSTIC_LOGS.length, logsBeforeNetErr, "resolveFacilityZones must suppress network error logs");
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 2. resolveLocationMetadata
// ---------------------------------------------------------------------------
test("resolveLocationMetadata populates fields on success and distinguishes HTTP vs network errors in #fac-nws-status", async () => {
  resetDom();
  state.authToken = "tok-meta";
  const origFetch = globalThis.fetch;

  try {
    // Success path
    globalThis.fetch = async (url, init = {}) => {
      assert.ok(String(url).endsWith("/api/zones/resolve?lat=34.04&lon=-81.05"));
      assert.equal(init.headers.Authorization, "Bearer tok-meta");
      return new Response(
        JSON.stringify({
          wfo: "CAE",
          countyFips: "SCC079",
          countyName: "Richland County",
          zoneUgc: "SCZ028",
          fireZone: "SCZ028",
          radarStation: "KCAE"
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" }
        }
      );
    };

    await resolveLocationMetadata(34.04, -81.05);
    assert.equal(domElements.get("fac-wfo").value, "CAE");
    assert.equal(domElements.get("fac-county-fips").value, "SCC079");
    assert.equal(domElements.get("fac-zone-ugc").value, "SCZ028");
    assert.equal(domElements.get("fac-fire-zone").value, "SCZ028");
    assert.equal(domElements.get("fac-radar").value, "KCAE");
    assert.equal(domElements.get("fac-county").value, "Richland County");
    assert.match(
      domElements.get("fac-nws-status").textContent,
      /Resolved: WFO CAE, Zone SCZ028, County Richland County/
    );

    // HTTP error path (non-2xx): distinct message, no diagnostic log
    const logsBeforeHttp = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () =>
      new Response("<html>Bad Gateway</html>", {
        status: 502,
        headers: { "content-type": "text/html" }
      });
    await resolveLocationMetadata(34.04, -81.05);
    assert.equal(domElements.get("fac-nws-status").textContent, "(could not auto-resolve zone codes)");
    assert.equal(DIAGNOSTIC_LOGS.length, logsBeforeHttp, "resolveLocationMetadata must use logErrors: false");

    // Network error path: distinct network error message, no diagnostic log
    const logsBeforeNet = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () => {
      throw new TypeError("NetworkError when attempting to fetch resource.");
    };
    await resolveLocationMetadata(34.04, -81.05);
    assert.equal(domElements.get("fac-nws-status").textContent, "(network error resolving zone codes)");
    assert.equal(DIAGNOSTIC_LOGS.length, logsBeforeNet, "resolveLocationMetadata must suppress network error logs");
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 3. addFacility non-JSON error and network error handling
// ---------------------------------------------------------------------------
test("addFacility handles non-JSON HTTP errors and network errors cleanly via apiRequest and formatApiError", async () => {
  resetDom();
  state.authToken = "tok-add";
  const origFetch = globalThis.fetch;

  domElements.get("fac-id").value = "FAC-NEW";
  domElements.get("fac-name").value = "New Site";
  domElements.get("fac-lat").value = "34.05";
  domElements.get("fac-lon").value = "-81.03";

  let mapReloads = 0;
  window.loadFacilitiesOnMap = async () => {
    mapReloads++;
  };

  try {
    // Non-JSON HTML 502 error response must NOT throw an unhandled JSON parse exception
    let capturedInit = null;
    globalThis.fetch = async (_url, init = {}) => {
      capturedInit = init;
      return new Response("<html><body>502 Bad Gateway</body></html>", {
        status: 502,
        headers: { "content-type": "text/html" }
      });
    };

    await addFacility({ preventDefault() {} });
    assert.equal(capturedInit.method, "POST");
    assert.equal(capturedInit.headers.Authorization, "Bearer tok-add");
    assert.equal(capturedInit.headers["Content-Type"], "application/json");
    assert.equal(JSON.parse(capturedInit.body).id, "FAC-NEW");
    assert.equal(mapReloads, 0, "Should return early on error without reloading map");

    const toastsAfterHtml = getToasts();
    assert.equal(toastsAfterHtml.length, 1);
    assert.ok(toastsAfterHtml[0].className.includes("toast-error"));
    assert.ok(toastsAfterHtml[0].html.includes("502 Bad Gateway"));

    // Network failure must NOT throw an unhandled rejection
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    await addFacility({ preventDefault() {} });
    assert.equal(mapReloads, 0);

    const toastsAfterNet = getToasts();
    assert.equal(toastsAfterNet.length, 2);
    assert.ok(toastsAfterNet[1].html.includes("Network error: unable to reach Mission Control server"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 4. importCsv surfaces server error payload via formatApiError
// ---------------------------------------------------------------------------
test("importCsv displays parsed server error payload via formatApiError when POST /api/facilities fails", async () => {
  resetDom();
  state.authToken = "tok-csv";
  state.currentGroups = [];

  const csvText = [
    "id,name,address,city,state,lat,lon",
    "CSV-001,Columbia Hub,100 Main St,Columbia,SC,34.04,-81.05"
  ].join("\n");

  const origFetch = globalThis.fetch;
  const origFileReader = globalThis.FileReader;

  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("/api/zones/resolve") && method === "POST") {
      return new Response(
        JSON.stringify({
          success: true,
          count: 1,
          results: [
            {
              id: "CSV-001",
              lat: 34.04,
              lon: -81.05,
              wfo: "CAE",
              countyFips: "SCC079",
              countyName: "Richland County",
              zoneUgc: "SCZ028"
            }
          ]
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (s.includes("/api/facilities") && method === "POST") {
      assert.equal(init.headers.Authorization, "Bearer tok-csv");
      assert.equal(init.headers["Content-Type"], "application/json");
      return new Response(JSON.stringify({ error: "validation_error", message: "Facility quota exceeded" }), {
        status: 422,
        headers: { "content-type": "application/json" }
      });
    }
    throw new Error(`Unexpected fetch: ${method} ${s}`);
  };

  globalThis.FileReader = class MockFileReader {
    readAsText() {
      this.onload({ target: { result: csvText } });
    }
  };

  try {
    importCsv({ target: { files: [{ name: "sites.csv", size: csvText.length }], value: "sites.csv" } });
    assert.equal(
      domElements.get("modal-csv-import-preview").style.display,
      "flex",
      "importCsv should open the preview modal before committing"
    );
    await confirmCsvImport();

    const summary = domElements.get("import-complete-summary");
    assert.ok(summary.classList.contains("progress-summary-error"));
    assert.ok(
      summary.textContent.includes("Facility quota exceeded"),
      `Expected server error payload, got: ${summary.textContent}`
    );
    assert.ok(
      summary.textContent.includes("HTTP 422"),
      `Expected status code in formatted error, got: ${summary.textContent}`
    );
  } finally {
    globalThis.fetch = origFetch;
    globalThis.FileReader = origFileReader;
  }
});

// ---------------------------------------------------------------------------
// 5. deleteFacility & deleteSelectedFacilities & saveFacilityGridChanges
// ---------------------------------------------------------------------------
test("deleteFacility uses apiRequest DELETE and formats permission errors via formatApiError", async () => {
  resetDom();
  state.authToken = "tok-del";
  const origFetch = globalThis.fetch;

  let capturedUrl = "";
  let capturedInit = null;
  globalThis.fetch = async (url, init = {}) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(JSON.stringify({ error: "forbidden", message: "Only sysadmins may delete this facility" }), {
      status: 403,
      headers: { "content-type": "application/json" }
    });
  };

  try {
    const deletePromise = deleteFacility("FAC-42");
    confirmActiveDialog();
    await deletePromise;

    assert.ok(capturedUrl.endsWith("/api/facilities/FAC-42"));
    assert.equal(capturedInit.method, "DELETE");
    assert.equal(capturedInit.headers.Authorization, "Bearer tok-del");

    const toasts = getToasts();
    assert.equal(toasts.length, 1);
    assert.ok(toasts[0].html.includes("Access denied (HTTP 403): Only sysadmins may delete this facility"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("deleteSelectedFacilities sends DELETE { ids } via apiRequest and formats errors in toast and diagnostics", async () => {
  resetDom();
  state.authToken = "tok-batch-del";
  const origFetch = globalThis.fetch;

  const cb1 = new MockElement("", "INPUT");
  cb1.setAttribute("data-fac-id", "FAC-1");
  const cb2 = new MockElement("", "INPUT");
  cb2.setAttribute("data-fac-id", "FAC-2");
  customQuerySelectorAll = (sel) => (sel === "#facilities-table-body .fac-select-cb:checked" ? [cb1, cb2] : []);

  let capturedInit = null;
  globalThis.fetch = async (_url, init = {}) => {
    capturedInit = init;
    return new Response(JSON.stringify({ message: "Token expired" }), {
      status: 401,
      headers: { "content-type": "application/json" }
    });
  };

  const logsBefore = DIAGNOSTIC_LOGS.length;
  try {
    const delPromise = deleteSelectedFacilities();
    confirmActiveDialog();
    await delPromise;

    assert.equal(capturedInit.method, "DELETE");
    assert.equal(capturedInit.headers.Authorization, "Bearer tok-batch-del");
    assert.equal(capturedInit.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(capturedInit.body), { ids: ["FAC-1", "FAC-2"] });

    const toasts = getToasts();
    assert.equal(toasts.length, 1);
    assert.ok(toasts[0].html.includes("Session expired or invalid credentials (Token expired)"));

    const newLogs = DIAGNOSTIC_LOGS.slice(logsBefore);
    assert.ok(
      newLogs.some((l) => l.category === "FAC" && l.message.includes("Session expired or invalid credentials"))
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("saveFacilityGridChanges posts updated array via apiRequest and formats errors via formatApiError", async () => {
  resetDom();
  state.authToken = "tok-grid";
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentFacilities = [
    { id: "FAC-1", name: "Old Name", address: "1 Main", county: "Richland", lat: 34.0, lon: -81.0 }
  ];
  const origFetch = globalThis.fetch;

  const row = new MockElement("", "TR");
  row.setAttribute("data-fac-id", "FAC-1");
  const nameInput = new MockElement("", "INPUT");
  nameInput.value = "Updated Name";
  const groupSel = new MockElement("", "SELECT");
  groupSel.value = "grp-1";
  const addrInput = new MockElement("", "INPUT");
  addrInput.value = "2 Main St";
  const countyInput = new MockElement("", "INPUT");
  countyInput.value = "Richland County";
  const latInput = new MockElement("", "INPUT");
  latInput.value = "34.1";
  const lonInput = new MockElement("", "INPUT");
  lonInput.value = "-81.1";

  row._childSelectors.set(".fac-grid-name", nameInput);
  row._childSelectors.set(".fac-grid-group", groupSel);
  row._childSelectors.set(".fac-grid-address", addrInput);
  row._childSelectors.set(".fac-grid-county", countyInput);
  row._childSelectors.set(".fac-grid-lat", latInput);
  row._childSelectors.set(".fac-grid-lon", lonInput);

  customQuerySelectorAll = (sel) => (sel === "#facilities-table-body tr[data-fac-id]" ? [row] : []);

  let capturedInit = null;
  globalThis.fetch = async (_url, init = {}) => {
    capturedInit = init;
    return new Response("Storage offline", { status: 503 });
  };

  try {
    await saveFacilityGridChanges();

    assert.equal(capturedInit.method, "POST");
    assert.equal(capturedInit.headers.Authorization, "Bearer tok-grid");
    assert.equal(capturedInit.headers["Content-Type"], "application/json");
    const payload = JSON.parse(capturedInit.body);
    assert.equal(payload.length, 1);
    assert.equal(payload[0].id, "FAC-1");
    assert.equal(payload[0].name, "Updated Name");
    assert.equal(payload[0].groupId, "grp-1");

    const toasts = getToasts();
    assert.equal(toasts.length, 1);
    assert.ok(toasts[0].html.includes("Storage offline (HTTP 503)"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 6. Zone code validation errors & openZoneCodeDetail URL escaping
// ---------------------------------------------------------------------------
test("addFacility surfaces HTTP 400 validation errors for invalid zone codes and openZoneCodeDetail escapes docUrl", async () => {
  resetDom();
  state.authToken = "tok-zone-val";
  const origFetch = globalThis.fetch;
  const inertWfo = 'cae" data-injected-marker="1"><span class="inert-probe">marker</span>';

  domElements.get("fac-id").value = "fac-zone-probe-1";
  domElements.get("fac-name").value = "Probe";
  domElements.get("fac-lat").value = "34.0007";
  domElements.get("fac-lon").value = "-81.0348";
  domElements.get("fac-wfo").value = inertWfo;

  try {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: "bad_request",
          message: "Invalid wfo zone code: must be 1-16 alphanumeric, underscore, or hyphen characters."
        }),
        {
          status: 400,
          headers: { "content-type": "application/json" }
        }
      );

    await addFacility({ preventDefault() {} });
    const toasts = getToasts();
    assert.equal(toasts.length, 1);
    assert.ok(toasts[0].className.includes("toast-error"));
    assert.ok(toasts[0].html.includes("Invalid wfo zone code"));
  } finally {
    globalThis.fetch = origFetch;
  }

  registerEl("modal-zone-detail");
  const body = registerEl("zone-detail-body");
  registerEl("zone-detail-category", "SPAN");
  registerEl("zone-detail-icon", "SPAN");
  registerEl("zone-detail-name", "SPAN");

  openZoneCodeDetail({ stopPropagation() {}, preventDefault() {} }, "wfo", inertWfo, "fac-zone-probe-1");
  assert.ok(!body.innerHTML.includes('data-injected-marker="1"'));
  assert.ok(!body.innerHTML.includes('<span class="inert-probe">marker</span>'));
  assert.ok(body.innerHTML.includes('href="https://www.weather.gov/cae%22%20data-injected-marker%3D%221%22'));
});

// ---------------------------------------------------------------------------
// 7. CSV Import Parsing, Validation Preview & Blank-State Export
// ---------------------------------------------------------------------------
test("parseAndValidateCsv handles blank state, duplicate IDs, inverted coordinates, and invalid rows", () => {
  const csv = [
    "id,name,address,city,state,zip,lat,lon",
    "FAC-101,Austin Distribution Hub,,Austin,TX,78701,30.2672,-97.7431",
    "FAC-102,Denver Cold Storage,1400 Blake St,Denver,,,,",
    "FAC-103,Seattle Port Annex,,Seattle,WA,98134,-122.3358,47.5801",
    "FAC-104,Chicago Rail Yard,,Chicago,IL,60607,41.8781,-87.6298",
    "FAC-101,Austin South Depot,,Austin,TX,78704,30.2450,-97.7520",
    "FAC-106,Phoenix Relay Site,,,,,,"
  ].join("\n");

  const result = parseAndValidateCsv(csv, [
    { id: "root:u1", isUserRoot: true },
    { id: "default:u1", isDefaultGroup: true }
  ]);

  assert.equal(result.fileError, null);
  assert.deepEqual(result.summary, {
    total: 6,
    valid: 2,
    warning: 2,
    error: 2,
    importable: 4
  });

  // Row 2: valid
  assert.equal(result.rows[0].rowNumber, 2);
  assert.equal(result.rows[0].status, "valid");
  assert.equal(result.rows[0].badgeText, "Ready");
  assert.equal(result.rows[0].facility.state, "TX");
  assert.equal(result.rows[0].facility.groupId, "default:u1");

  // Row 3: missing state stays blank (no "SC" default!) and stays importable as warning
  assert.equal(result.rows[1].rowNumber, 3);
  assert.equal(result.rows[1].status, "warning");
  assert.equal(result.rows[1].facility.state, "");
  assert.equal(result.rows[1].pendingGeocode, true);
  assert.deepEqual(
    result.rows[1].reasons.map((r) => r.code),
    ["missing_state", "pending_geocode"]
  );
  assert.equal(result.rows[1].badgeText, "Missing State · Will Geocode");

  // Row 4: swapped lat/lon corrected and tagged as warning
  assert.equal(result.rows[2].rowNumber, 4);
  assert.equal(result.rows[2].status, "warning");
  assert.equal(result.rows[2].swappedCoords, true);
  assert.equal(result.rows[2].facility.lat, 47.5801);
  assert.equal(result.rows[2].facility.lon, -122.3358);
  assert.equal(result.rows[2].badgeText, "Swapped Lat/Lon");

  // Row 6: intra-CSV duplicate ID flagged as error/skipped while Row 2 remains valid
  assert.equal(result.rows[4].rowNumber, 6);
  assert.equal(result.rows[4].status, "error");
  assert.deepEqual(
    result.rows[4].reasons.map((r) => r.code),
    ["duplicate_id"]
  );
  assert.equal(result.rows[4].badgeText, "Duplicate ID · Skipped");

  // Row 7: missing both coordinates and address flagged as error/skipped
  assert.equal(result.rows[5].rowNumber, 7);
  assert.equal(result.rows[5].status, "error");
  assert.deepEqual(
    result.rows[5].reasons.map((r) => r.code),
    ["missing_location"]
  );
  assert.equal(result.rows[5].badgeText, "Missing Location · Skipped");
});

test("parseAndValidateCsv and preview modal disable Import Valid Rows on empty, header-only, and all-error CSVs", () => {
  resetDom();
  const origFileReader = globalThis.FileReader;

  try {
    for (const [label, csvText] of [
      ["empty", ""],
      ["header-only", "id,name,address,city,state,lat,lon\n"],
      ["all-error", "id,name,address,city,state,lat,lon\nFAC-900,No Location,,,,,\n"]
    ]) {
      globalThis.FileReader = class MockFileReader {
        readAsText() {
          this.onload({ target: { result: csvText } });
        }
      };

      importCsv({ target: { files: [{ name: `${label}.csv`, size: csvText.length }], value: `${label}.csv` } });

      const confirmBtn = domElements.get("btn-csv-import-confirm");
      const emptyBanner = domElements.get("csv-import-preview-empty");
      assert.equal(confirmBtn.disabled, true, `${label}: confirm button must be disabled`);
      assert.equal(confirmBtn.textContent, "Import Valid Rows (0)");
      assert.equal(emptyBanner.style.display, "block", `${label}: empty/error explanation must be shown`);
      assert.ok(emptyBanner.textContent.length > 0, `${label}: explanation text must be non-empty`);

      closeCsvImportPreviewModal();
      assert.equal(domElements.get("modal-csv-import-preview").style.display, "none");
    }
  } finally {
    globalThis.FileReader = origFileReader;
  }
});

test("confirmCsvImport commits only valid/warning rows and reports exact server imported and skipped counts", async () => {
  resetDom();
  state.authToken = "tok-preview-commit";
  state.currentGroups = [];

  const csvText = [
    "id,name,address,city,state,zip,lat,lon",
    "FAC-101,Austin Hub,,Austin,TX,78701,30.2672,-97.7431",
    "FAC-101,Austin Dup,,Austin,TX,78704,30.2450,-97.7520",
    "FAC-106,No Location,,,,,"
  ].join("\n");

  const origFetch = globalThis.fetch;
  const origFileReader = globalThis.FileReader;
  let postedBody = null;

  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("/api/zones/resolve") && method === "POST") {
      return new Response(JSON.stringify({ success: true, count: 1, results: [] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (s.includes("/api/facilities") && method === "POST") {
      postedBody = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          success: true,
          count: 1,
          importedCount: 1,
          skippedCount: 0,
          skipped: []
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (s.includes("/api/facilities") && method === "GET") {
      return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error(`Unexpected fetch: ${method} ${s}`);
  };

  globalThis.FileReader = class MockFileReader {
    readAsText() {
      this.onload({ target: { result: csvText } });
    }
  };

  try {
    importCsv({ target: { files: [{ name: "mixed.csv", size: csvText.length }], value: "mixed.csv" } });
    assert.equal(postedBody, null, "Must not POST before confirmation");
    assert.equal(domElements.get("btn-csv-import-confirm").disabled, false);
    assert.equal(domElements.get("btn-csv-import-confirm").textContent, "Import Valid Rows (1)");

    await confirmCsvImport();

    assert.equal(postedBody.length, 1);
    assert.equal(postedBody[0].id, "FAC-101");
    assert.equal(postedBody[0].state, "TX");

    const summary = domElements.get("import-complete-summary");
    assert.ok(
      summary.textContent.includes("1 facility imported, 2 skipped"),
      `Expected exact imported/skipped counts, got: ${summary.textContent}`
    );
  } finally {
    globalThis.fetch = origFetch;
    globalThis.FileReader = origFileReader;
  }
});

test("exportCsv keeps empty facility state blank instead of falling back to SC", async () => {
  resetDom();
  state.currentFacilities = [
    {
      id: "FAC-BLANK-ST",
      name: "Denver Warehouse",
      address: "1400 Blake St",
      city: "Denver",
      state: "",
      zip: "80202",
      lat: 39.7508,
      lon: -104.9966
    }
  ];

  const origBlob = globalThis.Blob;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  let exportedCsv = "";

  globalThis.Blob = class MockBlob {
    constructor(parts) {
      exportedCsv = parts.join("");
    }
  };
  URL.createObjectURL = () => "blob:mock";
  URL.revokeObjectURL = () => {};

  const origCreateElement = document.createElement;
  document.createElement = (tag) => {
    const el = origCreateElement(tag);
    el.click = () => {};
    return el;
  };
  document.body.removeChild = () => {};

  try {
    exportCsv();
    const lines = exportedCsv.split("\r\n");
    assert.equal(lines.length, 2);
    assert.ok(lines[1].includes('"Denver","","80202"'), `Expected blank state in CSV row, got: ${lines[1]}`);
    assert.ok(!lines[1].includes('"SC"'), `Exported CSV must not fall back to SC: ${lines[1]}`);
  } finally {
    globalThis.Blob = origBlob;
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    document.createElement = origCreateElement;
  }
});

// ---------------------------------------------------------------------------
// 8. Unwired contacts removal, structured CSV import reporting, grid validation,
//    state defaults, county UGC formatting, and mobile Actions data-label
// ---------------------------------------------------------------------------
function makeJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

test("web/index.html: #modal-facility omits unwired contact inputs and displays privacy notice", () => {
  const html = fs.readFileSync(path.join(REPO_ROOT, "web", "index.html"), "utf8");
  assert.equal(html.includes('id="fac-contact-name"'), false, "#fac-contact-name must be removed");
  assert.equal(html.includes('id="fac-contact-phone"'), false, "#fac-contact-phone must be removed");
  assert.ok(html.includes('id="fac-privacy-notice"'), "#modal-facility must display #fac-privacy-notice");
  assert.ok(
    html.includes("location and NWS alert zone data only"),
    "Privacy notice must state records store location and NWS alert zone data only"
  );
  assert.ok(html.includes('id="import-outcome-report"'), "#modal-import-progress must include #import-outcome-report");
  assert.ok(
    html.includes('id="btn-import-download-failed"'),
    "#modal-import-progress must include #btn-import-download-failed"
  );
});

test("enrichFacilitiesBatchWithProgress tracks rows whose geocoding fails or yields missing coordinates", async () => {
  resetDom();
  state.authToken = "tok-enrich";
  const origFetch = globalThis.fetch;

  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("photon.komoot.io") || s.includes("nominatim.openstreetmap.org") || s.includes("/api/geocode")) {
      return makeJsonResponse({ features: [] });
    }
    if (s.includes("/api/zones/resolve") && method === "POST") {
      const parsed = JSON.parse(init.body);
      return makeJsonResponse({
        success: true,
        results: parsed.locations.map((l) => ({
          id: l.id,
          lat: l.lat,
          lon: l.lon,
          wfo: "RAH",
          countyFips: "NCC183",
          countyName: "Wake County",
          zoneUgc: "NCZ041"
        }))
      });
    }
    return makeJsonResponse({});
  };

  try {
    const facilities = [
      {
        id: "FAC-OK",
        name: "Raleigh Relay",
        address: "4120 Glenwood Ave",
        city: "Raleigh",
        state: "NC",
        lat: 35.84,
        lon: -78.68
      },
      {
        id: "FAC-BAD-ADDR",
        name: "Asheville Depot",
        address: "99999 Nowhere Rd",
        city: "Asheville",
        state: "NC",
        lat: null,
        lon: null
      },
      { id: "FAC-EMPTY", name: "Blank Site", address: "", city: "", state: "", lat: null, lon: null }
    ];

    const result = await enrichFacilitiesBatchWithProgress(facilities, true);
    assert.equal(result.total, 3);
    assert.equal(result.mappedCount, 1);
    assert.equal(result.unmappedRows.length, 2);
    assert.equal(result.unmappedRows[0].id, "FAC-BAD-ADDR");
    assert.match(result.unmappedRows[0].reason, /Address not found|missing/i);
    assert.equal(result.unmappedRows[1].id, "FAC-EMPTY");
    assert.match(result.unmappedRows[1].reason, /Missing coordinates/i);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("importCsv commits in chunks of 25, surfaces amber warning report for duplicates, swaps, unmapped geocodes, and failed batches, and builds Failed Rows CSV", async () => {
  resetDom();
  state.authToken = "tok-import-report";
  state.currentGroups = [];

  assert.equal(CSV_COMMIT_CHUNK_SIZE, 25);

  const lines = ["id,name,address,city,state,lat,lon"];
  lines.push("FAC-DUP1,Dup One A,10 Main St,Raleigh,NC,35.80,-78.60");
  lines.push("FAC-DUP1,Dup One B,11 Main St,Raleigh,NC,35.81,-78.61");
  lines.push("FAC-DUP2,Dup Two A,20 Main St,Atlanta,GA,33.75,-84.39");
  lines.push("FAC-DUP2,Dup Two B,21 Main St,Atlanta,GA,33.76,-84.38");
  lines.push("FAC-SWAP,Savannah Hub,400 Airways Ave,Savannah,GA,-81.09,32.08");
  lines.push("FAC-UNMAP,Asheville Depot,99999 Invalid St,Asheville,NC,,");
  lines.push("FAC-NOSTATE,Border Relay,100 State Line Rd,Bristol,,36.59,-82.18");
  for (let i = 1; i <= 25; i++) {
    lines.push(`FAC-B${String(i).padStart(2, "0")},Site ${i},${i} Ops Way,Charlotte,NC,35.22,-80.84`);
  }
  const csvText = lines.join("\n");

  const postedBatches = [];
  const origFetch = globalThis.fetch;
  const origFileReader = globalThis.FileReader;

  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("photon.komoot.io") || s.includes("nominatim.openstreetmap.org") || s.includes("/api/geocode")) {
      return makeJsonResponse({ features: [] });
    }
    if (s.includes("/api/zones/resolve") && method === "POST") {
      const parsed = JSON.parse(init.body);
      return makeJsonResponse({
        success: true,
        results: parsed.locations.map((l) => ({
          id: l.id,
          lat: l.lat,
          lon: l.lon,
          wfo: "GSP",
          countyFips: "NCC119",
          countyName: "Mecklenburg County",
          zoneUgc: "NCZ071"
        }))
      });
    }
    if (s.includes("/api/facilities") && method === "POST") {
      const batch = JSON.parse(init.body);
      postedBatches.push(batch);
      if (postedBatches.length === 2) {
        return makeJsonResponse({ error: "storage_error", message: "Batch 2 write timeout" }, 503);
      }
      return makeJsonResponse({ success: true, count: batch.length });
    }
    if (s.includes("/api/facilities") && method === "GET") {
      return makeJsonResponse([]);
    }
    throw new Error(`Unexpected fetch: ${method} ${s}`);
  };

  globalThis.FileReader = class MockFileReader {
    readAsText() {
      this.onload({ target: { result: csvText } });
    }
  };

  try {
    importCsv({ target: { files: [{ name: "multi_state.csv", size: csvText.length }], value: "multi_state.csv" } });
    assert.equal(postedBatches.length, 0, "Must not POST before confirmation");
    await confirmCsvImport();

    assert.equal(postedBatches.length, 2);
    assert.equal(postedBatches[0].length, 25);
    assert.equal(postedBatches[1].length, 5);

    const swappedFac = postedBatches[0].find((f) => f.id === "FAC-SWAP");
    assert.equal(swappedFac.lat, 32.08);
    assert.equal(swappedFac.lon, -81.09);

    const noStateFac = postedBatches[0].find((f) => f.id === "FAC-NOSTATE");
    assert.equal(noStateFac.state, "", "Missing CSV state must remain empty instead of defaulting to SC");

    const summary = domElements.get("import-complete-summary");
    const badge = domElements.get("import-progress-badge");
    assert.ok(summary.classList.contains("progress-summary-warning"), "Summary must use amber warning class");
    assert.equal(badge.textContent, "Completed with Warnings");

    const reportEl = domElements.get("import-outcome-report");
    assert.equal(reportEl.style.display, "flex");
    assert.ok(reportEl.innerHTML.includes("Skipped Duplicate IDs"));
    assert.ok(reportEl.innerHTML.includes("FAC-DUP1"));
    assert.ok(reportEl.innerHTML.includes("FAC-DUP2"));
    assert.ok(reportEl.innerHTML.includes("Unmapped / Failed Geocodes"));
    assert.ok(reportEl.innerHTML.includes("FAC-UNMAP"));
    assert.ok(reportEl.innerHTML.includes("Auto-Swapped Coordinates"));
    assert.ok(reportEl.innerHTML.includes("FAC-SWAP"));
    assert.ok(reportEl.innerHTML.includes("Failed Save Batches"));
    assert.ok(reportEl.innerHTML.includes("Batch 2 write timeout"));

    const downloadBtn = domElements.get("btn-import-download-failed");
    assert.equal(downloadBtn.style.display, "inline-flex");

    const failedRows = getLastImportFailedRows();
    assert.equal(failedRows.length, 8);

    const failedCsv = buildFailedImportRowsCsv(failedRows);
    const csvLines = failedCsv.split("\r\n");
    assert.ok(csvLines[0].endsWith(",failureReason"), "Failed rows CSV must include failureReason column");
    assert.equal(csvLines.length, 9, "Header + 8 failed/skipped rows");
    assert.ok(failedCsv.includes("FAC-DUP1"));
    assert.ok(failedCsv.includes("FAC-UNMAP"));
    assert.ok(failedCsv.includes("Batch 2/2 save failed"));
  } finally {
    globalThis.fetch = origFetch;
    globalThis.FileReader = origFileReader;
  }
});

test("saveFacilityGridChanges blocks and highlights invalid name/lat/lon and persists cleared optional address/county", async () => {
  resetDom();
  state.authToken = "tok-grid-val";
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentFacilities = [
    {
      id: "FAC-1",
      name: "Old Name",
      address: "100 Main St",
      city: "Raleigh",
      state: "NC",
      zip: "27601",
      county: "Wake",
      lat: 35.78,
      lon: -78.64
    }
  ];

  const row = new MockElement("", "TR");
  row.setAttribute("data-fac-id", "FAC-1");
  const nameInput = new MockElement("", "INPUT");
  const groupSel = new MockElement("", "SELECT");
  const addrInput = new MockElement("", "INPUT");
  const countyInput = new MockElement("", "INPUT");
  const latInput = new MockElement("", "INPUT");
  const lonInput = new MockElement("", "INPUT");

  row._childSelectors.set(".fac-grid-name", nameInput);
  row._childSelectors.set(".fac-grid-group", groupSel);
  row._childSelectors.set(".fac-grid-address", addrInput);
  row._childSelectors.set(".fac-grid-county", countyInput);
  row._childSelectors.set(".fac-grid-lat", latInput);
  row._childSelectors.set(".fac-grid-lon", lonInput);
  customQuerySelectorAll = (sel) => (sel === "#facilities-table-body tr[data-fac-id]" ? [row] : []);

  let fetchCalls = 0;
  let savedPayload = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes("/api/facilities") && (init.method || "GET") === "POST") {
      fetchCalls++;
      savedPayload = JSON.parse(init.body);
      return makeJsonResponse({ success: true });
    }
    return makeJsonResponse([]);
  };

  try {
    nameInput.value = "   ";
    groupSel.value = "grp-1";
    addrInput.value = "";
    countyInput.value = "";
    latInput.value = "abc";
    lonInput.value = "-78.64";

    await saveFacilityGridChanges();
    assert.equal(fetchCalls, 0, "Invalid grid fields must block POST /api/facilities");
    assert.ok(nameInput.classList.contains("grid-edit-invalid"));
    assert.equal(nameInput.getAttribute("aria-invalid"), "true");
    assert.ok(latInput.classList.contains("grid-edit-invalid"));
    assert.equal(latInput.getAttribute("aria-invalid"), "true");
    assert.equal(lonInput.classList.contains("grid-edit-invalid"), false);
    assert.equal(nameInput.focused, true);

    nameInput.value = "Raleigh Relay";
    latInput.value = "35.78";
    lonInput.value = "200";
    await saveFacilityGridChanges();
    assert.equal(fetchCalls, 0, "Out-of-range longitude must block POST /api/facilities");
    assert.ok(lonInput.classList.contains("grid-edit-invalid"));

    lonInput.value = "-78.64";
    addrInput.value = "";
    countyInput.value = "";
    await saveFacilityGridChanges();
    assert.equal(fetchCalls, 1);
    assert.equal(savedPayload[0].name, "Raleigh Relay");
    assert.equal(savedPayload[0].address, "");
    assert.equal(savedPayload[0].city, "");
    assert.equal(savedPayload[0].state, "");
    assert.equal(savedPayload[0].zip, "");
    assert.equal(savedPayload[0].county, "");
    assert.equal(savedPayload[0].lat, 35.78);
    assert.equal(savedPayload[0].lon, -78.64);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("exportCsv preserves empty state and ZONE_CODE_METADATA.county.formatName derives state code from UGC prefix", async () => {
  resetDom();
  state.currentFacilities = [{ id: "FAC-NOSTATE", name: "Border Relay", state: "", lat: 36.59, lon: -82.18 }];

  let exportedCsvText = "";
  const origCreateObjectURL = globalThis.URL.createObjectURL;
  const origRevokeObjectURL = globalThis.URL.revokeObjectURL;
  globalThis.URL.createObjectURL = (blob) => {
    blob.text().then((t) => {
      exportedCsvText = t;
    });
    return "blob:mock";
  };
  globalThis.URL.revokeObjectURL = () => {};

  try {
    exportCsv();
    await new Promise((r) => setTimeout(r, 10));
    const lines = exportedCsvText.split("\r\n");
    assert.equal(lines.length, 2);
    const cols = lines[1].split(",");
    assert.equal(cols[5], '""', "exportCsv must preserve empty state instead of inserting SC");
  } finally {
    globalThis.URL.createObjectURL = origCreateObjectURL;
    globalThis.URL.revokeObjectURL = origRevokeObjectURL;
  }

  assert.equal(ZONE_CODE_METADATA.county.formatName("SCC079"), "SCC079 (Richland County, SC)");
  assert.equal(ZONE_CODE_METADATA.county.formatName("NCC119"), "NCC119 (NC County Code)");
  assert.equal(ZONE_CODE_METADATA.county.formatName("GAC121"), "GAC121 (GA County Code)");
  assert.equal(ZONE_CODE_METADATA.county.formatName("UNKNOWN"), "UNKNOWN (County Code)");
});

test('loadAdminFacilities renders data-label="Actions" in both view mode and edit mode', async () => {
  resetDom();
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentGroups = [{ id: "grp-1", name: "Ops" }];
  state.currentFacilities = [
    {
      id: "FAC-1",
      name: "Charleston Hub",
      groupId: "grp-1",
      address: "100 Harbor Rd",
      county: "Charleston",
      lat: 32.78,
      lon: -79.93
    }
  ];
  state.facilitiesLoaded = true;

  await loadAdminFacilities({ reuseExisting: true });
  const tbody = domElements.get("facilities-table-body");
  assert.ok(tbody.innerHTML.includes('data-label="Actions"'), 'View mode row must include data-label="Actions"');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => makeJsonResponse(state.currentFacilities);
  try {
    await toggleFacilityGridEditMode();
    assert.ok(tbody.innerHTML.includes('data-label="Actions"'), 'Edit mode row must include data-label="Actions"');
    await cancelFacilityGridEditMode();
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// Busy guards, clean save toasts, Escape dismissal, and URL-encoded deletion
// ---------------------------------------------------------------------------
test("addFacility prevents duplicate submits, sets busy state, restores on error, and shows clean save toast", async () => {
  resetDom();
  state.authToken = "tok-busy-add";
  state.currentGroups = [{ id: "grp-1", name: "Ops" }];
  const origFetch = globalThis.fetch;

  openAddFacilityModal("grp-1");
  domElements.get("fac-id").value = "FAC-101";
  domElements.get("fac-name").value = "Warehouse North";
  domElements.get("fac-lat").value = "34.00071";
  domElements.get("fac-lon").value = "-81.03481";

  const submitBtn = domElements.get("fac-submit-btn");
  const closeBtn = domElements.get("fac-close-btn");
  const cancelBtn = domElements.get("fac-cancel-btn");
  const modal = domElements.get("modal-facility");

  let postCount = 0;
  let resolvePost = null;
  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("/api/facilities") && method === "POST") {
      postCount++;
      return new Promise((resolve) => {
        resolvePost = resolve;
      });
    }
    if (s.includes("/api/facilities") && method === "GET") {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };

  try {
    // 1. In-flight error path: duplicate submit ignored, busy state active, Escape blocked, restored in finally
    const p1 = addFacility({ preventDefault() {} });
    const p2 = addFacility({ preventDefault() {} });
    assert.equal(postCount, 1, "Duplicate submit during in-flight save must be ignored");
    assert.equal(submitBtn.disabled, true);
    assert.equal(submitBtn.getAttribute("aria-busy"), "true");
    assert.equal(submitBtn.textContent, "Saving...");
    assert.equal(closeBtn.disabled, true);
    assert.equal(cancelBtn.disabled, true);

    // Escape must be blocked while saving
    document.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} });
    assert.equal(modal.style.display, "flex", "Modal must not dismiss while save is active");

    resolvePost(
      new Response(JSON.stringify({ message: "Server busy" }), {
        status: 503,
        headers: { "content-type": "application/json" }
      })
    );
    await Promise.all([p1, p2]);

    assert.equal(submitBtn.disabled, false, "Submit button must be restored after error");
    assert.equal(submitBtn.getAttribute("aria-busy"), null);
    assert.match(submitBtn.innerHTML, /<svg[^>]*>[\s\S]*?<\/svg>\s*Save Facility/);
    assert.equal(closeBtn.disabled, false);
    assert.equal(cancelBtn.disabled, false);
    assert.equal(modal.style.display, "flex", "Modal remains open after error");

    // 2. Clean save path: shows success toast and closes modal without discard prompt
    const p3 = addFacility({ preventDefault() {} });
    assert.equal(postCount, 2);
    resolvePost(
      new Response(JSON.stringify({ success: true, facility: { id: "FAC-101" } }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })
    );
    await p3;

    assert.equal(modal.style.display, "none", "Modal should close cleanly after save");
    assert.equal(submitBtn.disabled, false);
    assert.equal(submitBtn.getAttribute("aria-busy"), null);
    const toasts = getToasts();
    const successToast = toasts.find((t) => t.className.includes("toast-success"));
    assert.ok(successToast, "Clean save must show a success toast");
    assert.ok(
      successToast.html.includes("Warehouse North"),
      `Success toast should mention facility name, got: ${successToast.html}`
    );

    // 3. Save with missingZoneCodes keeps warning toast (no extra success toast)
    openAddFacilityModal("grp-1");
    domElements.get("fac-id").value = "FAC-102";
    domElements.get("fac-name").value = "Remote Site";
    domElements.get("fac-lat").value = "34.1";
    domElements.get("fac-lon").value = "-81.1";

    const toastCountBeforeWarn = getToasts().length;
    const p4 = addFacility({ preventDefault() {} });
    resolvePost(
      new Response(JSON.stringify({ success: true, missingZoneCodes: ["FAC-102"] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })
    );
    await p4;

    const newToasts = getToasts().slice(toastCountBeforeWarn);
    assert.equal(newToasts.length, 1);
    assert.ok(newToasts[0].className.includes("toast-warning"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("facility modal Escape and close guard closes untouched modal immediately and confirms on unsaved edits", async () => {
  resetDom();
  state.currentGroups = [{ id: "grp-1", name: "Ops" }];
  state.currentFacilities = [
    {
      id: "FAC-1",
      name: "Existing Hub",
      groupId: "grp-1",
      address: "100 Main St",
      lat: 34.0,
      lon: -81.0
    }
  ];

  const modal = domElements.get("modal-facility");
  const dialog = domElements.get("modal-shared-dialog");

  // 1. Untouched Add modal closes immediately on Escape
  openAddFacilityModal("grp-1");
  assert.equal(modal.style.display, "flex");
  document.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} });
  assert.equal(modal.style.display, "none", "Untouched modal must close immediately on Escape");

  // 2. Untouched Edit modal closes immediately on Escape
  editFacility("FAC-1");
  assert.equal(modal.style.display, "flex");
  document.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} });
  assert.equal(modal.style.display, "none", "Untouched edit modal must close immediately on Escape");

  // 3. Dirty modal prompts confirmation on Escape; cancelling keeps modal open, confirming closes it
  openAddFacilityModal("grp-1");
  domElements.get("fac-name").value = "Unsaved Warehouse";
  document.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} });
  assert.equal(modal.style.display, "flex", "Dirty modal must stay open until discard is confirmed");
  assert.equal(dialog.style.display, "flex", "Discard confirmation dialog must open for dirty modal");

  cancelActiveDialog();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(modal.style.display, "flex", "Cancelling discard must keep modal open");
  assert.equal(domElements.get("fac-name").value, "Unsaved Warehouse");

  // Close button while dirty also prompts confirmation; confirming closes modal
  closeFacilityModal();
  assert.equal(dialog.style.display, "flex");
  confirmActiveDialog();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(modal.style.display, "none", "Confirming discard must close modal");
});

test("saveFacilityGridChanges and deleteSelectedFacilities guard against re-entry and restore busy buttons on error", async () => {
  resetDom();
  state.authToken = "tok-grid-busy";
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentFacilities = [
    { id: "FAC-1", name: "Old", address: "1 Main", county: "Richland", lat: 34.0, lon: -81.0 }
  ];
  const origFetch = globalThis.fetch;

  const row = new MockElement("", "TR");
  row.setAttribute("data-fac-id", "FAC-1");
  const nameInput = new MockElement("", "INPUT");
  nameInput.value = "Updated";
  const latInput = new MockElement("", "INPUT");
  latInput.value = "34.1";
  const lonInput = new MockElement("", "INPUT");
  lonInput.value = "-81.1";
  row._childSelectors.set(".fac-grid-name", nameInput);
  row._childSelectors.set(".fac-grid-lat", latInput);
  row._childSelectors.set(".fac-grid-lon", lonInput);

  const cb1 = new MockElement("", "INPUT");
  cb1.setAttribute("data-fac-id", "FAC-1");
  customQuerySelectorAll = (sel) => {
    if (sel === "#facilities-table-body tr[data-fac-id]") return [row];
    if (sel === "#facilities-table-body .fac-select-cb:checked") return [cb1];
    return [];
  };

  const toggleBtn = domElements.get("btn-toggle-facility-grid");
  toggleBtn.innerHTML = "<svg></svg><span>Save Grid</span>";
  const cancelBtn = domElements.get("btn-cancel-facility-grid");
  const delSelBtn = domElements.get("btn-delete-selected-facilities");
  delSelBtn.innerHTML = '<svg></svg><span>Delete Selected (<span id="selected-facilities-count">1</span>)</span>';

  let fetchCalls = 0;
  let resolveFetch = null;
  globalThis.fetch = async () => {
    fetchCalls++;
    return new Promise((resolve) => {
      resolveFetch = resolve;
    });
  };

  try {
    const g1 = saveFacilityGridChanges();
    const g2 = saveFacilityGridChanges();
    assert.equal(fetchCalls, 1, "Duplicate saveFacilityGridChanges must be blocked");
    assert.equal(toggleBtn.disabled, true);
    assert.equal(toggleBtn.getAttribute("aria-busy"), "true");
    assert.equal(toggleBtn.textContent, "Saving...");
    assert.equal(cancelBtn.disabled, true);

    resolveFetch(new Response("Upstream error", { status: 500 }));
    await Promise.all([g1, g2]);

    assert.equal(toggleBtn.disabled, false);
    assert.equal(toggleBtn.getAttribute("aria-busy"), null);
    assert.ok(toggleBtn.innerHTML.includes("Save Grid"), "Grid save button markup must restore on error");
    assert.equal(cancelBtn.disabled, false);

    // deleteSelectedFacilities
    const d1 = deleteSelectedFacilities();
    const d2 = deleteSelectedFacilities();
    confirmActiveDialog();
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(fetchCalls, 2, "Duplicate deleteSelectedFacilities must be blocked");
    assert.equal(delSelBtn.disabled, true);
    assert.equal(delSelBtn.getAttribute("aria-busy"), "true");
    assert.equal(delSelBtn.textContent, "Deleting...");

    resolveFetch(new Response("Delete failed", { status: 500 }));
    await Promise.all([d1, d2]);

    assert.equal(delSelBtn.disabled, false);
    assert.equal(delSelBtn.getAttribute("aria-busy"), null);
    assert.ok(
      delSelBtn.innerHTML.includes("selected-facilities-count"),
      "Delete selected button markup must restore on error"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("deleteFacility encodes special-character IDs, disables trigger button, and respects btn.disabled in delegation", async () => {
  resetDom();
  state.authToken = "tok-del-special";
  const origFetch = globalThis.fetch;

  const tbody = domElements.get("facilities-table-body");
  const delBtn = new MockElement("", "BUTTON");
  delBtn.dataset = { action: "delete-facility", facId: "FAC/100 #1" };
  delBtn.innerHTML = "<svg></svg><span>Delete</span>";
  delBtn.closest = (sel) => (sel === "[data-action]" ? delBtn : null);
  tbody.appendChild(delBtn);

  bindFacilitiesTableDelegation(tbody);

  let capturedUrl = "";
  let fetchCount = 0;
  let resolveFetch = null;
  globalThis.fetch = async (url) => {
    fetchCount++;
    capturedUrl = String(url);
    return new Promise((resolve) => {
      resolveFetch = resolve;
    });
  };

  try {
    // Clicking disabled button must be ignored by delegation
    delBtn.disabled = true;
    tbody.dispatchEvent("click", { target: delBtn });
    assert.equal(domElements.get("modal-shared-dialog").style.display, "");

    // Re-enable and click via delegation
    delBtn.disabled = false;
    tbody.dispatchEvent("click", { target: delBtn });
    confirmActiveDialog();
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(fetchCount, 1);
    assert.ok(
      capturedUrl.endsWith("/api/facilities/FAC%2F100%20%231"),
      `Expected URL-encoded facility ID, got: ${capturedUrl}`
    );
    assert.equal(delBtn.disabled, true);
    assert.equal(delBtn.getAttribute("aria-busy"), "true");
    assert.equal(delBtn.textContent, "Deleting...");

    // Second click while busy must be ignored
    tbody.dispatchEvent("click", { target: delBtn });
    assert.equal(fetchCount, 1);

    resolveFetch(new Response(JSON.stringify({ message: "Delete failed" }), { status: 500 }));
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(delBtn.disabled, false, "Delete button must restore after error");
    assert.equal(delBtn.getAttribute("aria-busy"), null);
    assert.ok(delBtn.innerHTML.includes("<span>Delete</span>"));
  } finally {
    globalThis.fetch = origFetch;
  }
});
