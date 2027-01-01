// web/tests/batch_zone_enrichment.test.js
// Unit, regression, and before-and-after benchmark tests for batched POST /api/zones/resolve
// and single atomic POST /api/facilities commits across enrichAllFacilitiesNow, importCsv,
// and queueResolveFacilityZones.

import test from "node:test";
import assert from "node:assert/strict";

// ---------------------------------------------------------------------------
// Minimal DOM & Browser Environment Harness
// ---------------------------------------------------------------------------
const domElements = new Map();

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
    this.disabled = false;
    this.hidden = false;
    this.style = { display: "", width: "", overflow: "", opacity: "", transform: "" };
    this.classList = new MockClassList();
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this._listeners = new Map();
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
  remove() {
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx !== -1) this.parentNode.children.splice(idx, 1);
    }
  }
  focus() {}
  querySelector(sel) {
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
  const body = new MockElement("body", "BODY");
  globalThis.document = {
    body,
    activeElement: null,
    getElementById: (id) => domElements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => new MockElement("", String(tag || "DIV").toUpperCase()),
    addEventListener: () => {},
    removeEventListener: () => {},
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

  // Register progress modal, toast container, and facilities table elements (matching web/src/core/modal.js)
  registerEl("modal-import-progress");
  registerEl("import-progress-title");
  registerEl("import-progress-step-text");
  registerEl("import-progress-subtext");
  registerEl("import-progress-bar-fill");
  registerEl("import-progress-badge");
  registerEl("import-complete-summary");
  registerEl("btn-import-progress-close", "BUTTON");
  registerEl("step-row-upload");
  registerEl("step-row-validate");
  registerEl("step-row-enrich");
  registerEl("step-row-commit");
  registerEl("toast-container");
  registerEl("facilities-table-body", "TBODY");
  registerEl("th-facility-select", "TH");
  registerEl("th-facility-actions", "TH");
}

resetDom();

const { state } = await import("../src/core/state.js");
const {
  ZONE_RESOLVE_BATCH_SIZE,
  resolveFacilityZones,
  resolveFacilityZonesBatch,
  queueResolveFacilityZones,
  enrichAllFacilitiesNow,
  importCsv,
  confirmCsvImport
} = await import("../src/admin/facilities.js");

function makeJsonResponse(body, status = 200) {
  const payload = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status >= 200 && status < 300 ? "OK" : "Error",
    headers: { get: (k) => (String(k).toLowerCase() === "content-type" ? "application/json" : null) },
    text: async () => payload,
    json: async () => body
  };
}

function makeFacilities(count, prefix = "FAC", extra = {}) {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${String(i + 1).padStart(4, "0")}`,
    name: `Facility ${i + 1}`,
    lat: 34.0 + (i % 50) * 0.01,
    lon: -81.0 - Math.floor(i / 50) * 0.01,
    county: "",
    wfo: "",
    countyFips: "",
    zoneUgc: "",
    fireZone: "",
    radarStation: "",
    ...extra
  }));
}

// ---------------------------------------------------------------------------
// 1. resolveFacilityZonesBatch helper contract & resolveFacilityZones export
// ---------------------------------------------------------------------------
test("resolveFacilityZonesBatch posts { locations } via apiRequest and maps results by id", async () => {
  resetDom();
  state.authToken = "test-admin-token";

  const requests = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    requests.push({ url: String(url), method: init.method || "GET", headers: init.headers || {}, body: init.body });
    const parsed = JSON.parse(init.body);
    // Return results in reversed order to verify mapping by id, plus an unresolved entry
    const results = [
      {
        id: "F-2",
        lat: 35.1,
        lon: -80.8,
        wfo: "GSP",
        countyFips: "NCC119",
        county: "Mecklenburg County",
        countyName: "Mecklenburg County",
        zoneUgc: "NCZ071",
        fireZone: "NCZ071",
        radarStation: "KGSP"
      },
      { id: "F-3", lat: 33.9, lon: -80.9 }, // no zone data
      {
        id: "F-1",
        lat: 34.0,
        lon: -81.0,
        wfo: "CAE",
        countyFips: "SCC079",
        county: "Richland County",
        countyName: "Richland County",
        zoneUgc: "SCZ028",
        fireZone: "SCZ028",
        radarStation: "KCAE"
      }
    ];
    assert.equal(parsed.locations.length, 3);
    return makeJsonResponse({ success: true, count: results.length, results });
  };

  try {
    assert.equal(typeof resolveFacilityZones, "function", "resolveFacilityZones must remain exported");
    assert.equal(ZONE_RESOLVE_BATCH_SIZE, 20);

    const map = await resolveFacilityZonesBatch([
      { id: "F-1", lat: 34.0, lon: -81.0 },
      { id: "F-2", lat: 35.1, lon: -80.8 },
      { id: "F-3", lat: 33.9, lon: -80.9 },
      { id: "F-NO-COORDS", lat: 0, lon: 0 }
    ]);

    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, "POST");
    assert.ok(requests[0].url.endsWith("/api/zones/resolve"));
    assert.equal(requests[0].headers.Authorization, "Bearer test-admin-token");
    assert.equal(map.size, 2);
    assert.equal(map.get("F-1").wfo, "CAE");
    assert.equal(map.get("F-2").wfo, "GSP");
    assert.equal(map.has("F-3"), false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 2. enrichAllFacilitiesNow: 500 facilities -> 25 POST /api/zones/resolve & 1 POST /api/facilities
// ---------------------------------------------------------------------------
test("enrichAllFacilitiesNow batches 500 facilities into 25 POST /api/zones/resolve calls and 1 atomic POST /api/facilities save", async () => {
  resetDom();
  state.authToken = "test-admin-token";
  state.currentFacilities = makeFacilities(500, "ENRICH500");
  state.currentGroups = [];

  const zonePostBatchSizes = [];
  let zoneGetCalls = 0;
  let facilityPostCalls = 0;
  let facilityPostPayloadLen = 0;
  let facilityGetCalls = 0;
  let photonReverseCalls = 0;
  let mapReloadCalls = 0;
  let groupsReloadCalls = 0;

  globalThis.window.loadFacilitiesOnMap = async (force) => {
    if (force) mapReloadCalls++;
  };
  globalThis.window.loadAdminGroups = async () => {
    groupsReloadCalls++;
  };

  const subtextUpdates = [];
  const subtextEl = domElements.get("import-progress-subtext");
  Object.defineProperty(subtextEl, "textContent", {
    get() {
      return this._textContent || "";
    },
    set(v) {
      this._textContent = v;
      subtextUpdates.push(v);
    }
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();

    if (s.includes("/api/zones/resolve")) {
      if (method === "GET") {
        zoneGetCalls++;
        return makeJsonResponse({ error: "unexpected_get" }, 500);
      }
      const parsed = JSON.parse(init.body);
      zonePostBatchSizes.push(parsed.locations.length);
      const results = parsed.locations.map((loc) => {
        // Make one facility return no countyName so Photon reverse-geocoding fallback is exercised
        const omitCounty = loc.id === "ENRICH500-0001";
        return {
          id: loc.id,
          lat: loc.lat,
          lon: loc.lon,
          wfo: "CAE",
          countyFips: omitCounty ? "ZZC999" : "SCC079",
          county: omitCounty ? "ZZC999" : "Richland County",
          countyName: omitCounty ? "" : "Richland County",
          zoneUgc: "SCZ028",
          zone: "SCZ028",
          fireZone: "SCZ028",
          fire: "SCZ028",
          radarStation: "KCAE",
          radar: "KCAE"
        };
      });
      return makeJsonResponse({ success: true, count: results.length, results });
    }

    if (s.includes("photon.komoot.io/reverse")) {
      photonReverseCalls++;
      return makeJsonResponse({
        features: [{ properties: { county: "Fallback County" } }]
      });
    }

    if (s.includes("/api/facilities")) {
      if (method === "POST") {
        facilityPostCalls++;
        const payload = JSON.parse(init.body);
        facilityPostPayloadLen = Array.isArray(payload) ? payload.length : 0;
        return makeJsonResponse({ success: true, count: facilityPostPayloadLen });
      }
      if (method === "GET") {
        facilityGetCalls++;
        return makeJsonResponse(state.currentFacilities);
      }
    }

    throw new Error(`Unexpected fetch: ${method} ${s}`);
  };

  try {
    await enrichAllFacilitiesNow();

    assert.equal(zoneGetCalls, 0, "Must never issue per-facility GET /api/zones/resolve calls");
    assert.equal(zonePostBatchSizes.length, 25, "500 facilities must issue exactly 25 POST /api/zones/resolve chunks");
    assert.ok(
      zonePostBatchSizes.every((len) => len === 20),
      "Each chunk must contain 20 locations"
    );
    assert.equal(
      facilityPostCalls,
      1,
      "enrichAllFacilitiesNow must commit all 500 facilities in 1 atomic POST /api/facilities call"
    );
    assert.equal(facilityPostPayloadLen, 500);
    assert.equal(
      photonReverseCalls,
      1,
      "Photon reverse-geocoding fallback must run ONLY for facilities still missing a county name"
    );

    // Verify exact field mapping (cleanCountyName normalizes "Fallback County" -> "Fallback")
    assert.equal(state.currentFacilities[0].county, "Fallback");
    assert.equal(state.currentFacilities[0].wfo, "CAE");
    assert.equal(state.currentFacilities[0].countyFips, "ZZC999");
    assert.equal(state.currentFacilities[0].zoneUgc, "SCZ028");
    assert.equal(state.currentFacilities[0].fireZone, "SCZ028");
    assert.equal(state.currentFacilities[0].radarStation, "KCAE");

    assert.equal(state.currentFacilities[499].county, "Richland");
    assert.equal(state.currentFacilities[499].wfo, "CAE");
    assert.equal(state.currentFacilities[499].countyFips, "SCC079");

    // Verify chunk progress updates
    assert.ok(subtextUpdates.includes("Resolved 20 of 500 locations..."));
    assert.ok(subtextUpdates.includes("Resolved 500 of 500 locations..."));

    // Verify post-save reload calls
    assert.equal(facilityGetCalls, 1, "loadAdminFacilities should reload facilities after save");
    assert.equal(mapReloadCalls, 1, "loadFacilitiesOnMap(true) should run after save");
    assert.equal(groupsReloadCalls, 1, "loadAdminGroups should run after save");
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 3. enrichAllFacilitiesNow: atomic failure handling on POST /api/facilities error
// ---------------------------------------------------------------------------
test("enrichAllFacilitiesNow displays modal error state cleanly and performs zero partial writes when POST /api/facilities fails", async () => {
  resetDom();
  state.authToken = "test-admin-token";
  state.currentFacilities = makeFacilities(60, "FAIL60");

  let facilityPostCalls = 0;
  let mapReloadCalls = 0;
  let groupsReloadCalls = 0;
  globalThis.window.loadFacilitiesOnMap = async () => {
    mapReloadCalls++;
  };
  globalThis.window.loadAdminGroups = async () => {
    groupsReloadCalls++;
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("/api/zones/resolve") && method === "POST") {
      const parsed = JSON.parse(init.body);
      const results = parsed.locations.map((loc) => ({
        id: loc.id,
        lat: loc.lat,
        lon: loc.lon,
        wfo: "CAE",
        countyFips: "SCC079",
        countyName: "Richland County",
        zoneUgc: "SCZ028",
        fireZone: "SCZ028",
        radarStation: "KCAE"
      }));
      return makeJsonResponse({ success: true, count: results.length, results });
    }
    if (s.includes("/api/facilities") && method === "POST") {
      facilityPostCalls++;
      return makeJsonResponse({ error: "storage_unavailable", message: "KV write failed" }, 500);
    }
    throw new Error(`Unexpected fetch: ${method} ${s}`);
  };

  try {
    await enrichAllFacilitiesNow();

    assert.equal(facilityPostCalls, 1, "Only 1 atomic POST /api/facilities attempt should be made");
    assert.equal(mapReloadCalls, 0, "Map should not reload on failed save");
    assert.equal(groupsReloadCalls, 0, "Groups should not reload on failed save");

    const summaryBanner = domElements.get("import-complete-summary");
    const stepText = domElements.get("import-progress-step-text");
    const closeBtn = domElements.get("btn-import-progress-close");
    const commitStep = domElements.get("step-row-commit");
    assert.equal(stepText.textContent, "Enrichment Error");
    assert.equal(summaryBanner.style.display, "block");
    assert.ok(summaryBanner.classList.contains("progress-summary-error"));
    assert.ok(summaryBanner.textContent.includes("KV write failed"));
    assert.equal(closeBtn.style.display, "inline-flex");
    assert.ok(commitStep.classList.contains("error"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 4. importCsv: 500 facilities -> 25 POST /api/zones/resolve & 20 POST /api/facilities chunks of 25
// ---------------------------------------------------------------------------
test("importCsv batches 500 CSV rows into 25 POST /api/zones/resolve requests and 20 POST /api/facilities chunks of 25", async () => {
  resetDom();
  state.authToken = "test-admin-token";
  state.currentGroups = [];

  const csvRows = ["id,name,address,city,state,lat,lon"];
  for (let i = 1; i <= 500; i++) {
    csvRows.push(
      `CSV-${String(i).padStart(4, "0")},Site ${i},${i} Main St,Columbia,SC,${(34.0 + (i % 40) * 0.01).toFixed(4)},${(-81.0 - Math.floor(i / 40) * 0.01).toFixed(4)}`
    );
  }
  const csvText = csvRows.join("\n");

  let zoneGetCalls = 0;
  const zonePostBatchSizes = [];
  const facilityPostBatchSizes = [];

  const origFetch = globalThis.fetch;
  const origFileReader = globalThis.FileReader;

  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("/api/zones/resolve")) {
      if (method === "GET") {
        zoneGetCalls++;
        return makeJsonResponse({ error: "unexpected_get" }, 500);
      }
      const parsed = JSON.parse(init.body);
      zonePostBatchSizes.push(parsed.locations.length);
      const results = parsed.locations.map((loc) => ({
        id: loc.id,
        lat: loc.lat,
        lon: loc.lon,
        wfo: "CAE",
        countyFips: "SCC079",
        countyName: "Richland County",
        zoneUgc: "SCZ028",
        fireZone: "SCZ028",
        radarStation: "KCAE"
      }));
      return makeJsonResponse({ success: true, count: results.length, results });
    }
    if (s.includes("/api/facilities") && method === "POST") {
      const parsed = JSON.parse(init.body);
      facilityPostBatchSizes.push(parsed.length);
      return makeJsonResponse({ success: true, count: parsed.length });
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
    importCsv({ target: { files: [{ name: "fleet500.csv", size: csvText.length }], value: "fleet500.csv" } });
    assert.equal(facilityPostBatchSizes.length, 0, "importCsv must not commit before user confirms preview");
    await confirmCsvImport();

    assert.equal(zoneGetCalls, 0, "importCsv must not issue per-facility GET /api/zones/resolve calls");
    assert.equal(zonePostBatchSizes.length, 25, "500 CSV rows must issue exactly 25 POST /api/zones/resolve batches");
    assert.ok(zonePostBatchSizes.every((n) => n === 20));
    assert.equal(
      facilityPostBatchSizes.length,
      20,
      "importCsv must commit 500 rows in 20 sequential POST /api/facilities chunks of 25"
    );
    assert.ok(facilityPostBatchSizes.every((n) => n === 25));
  } finally {
    globalThis.fetch = origFetch;
    globalThis.FileReader = origFileReader;
  }
});

// ---------------------------------------------------------------------------
// 5. queueResolveFacilityZones: 40 unresolved rows -> 2 POST /api/zones/resolve calls + cache + DOM update
// ---------------------------------------------------------------------------
test("queueResolveFacilityZones resolves 40 rows in 2 POST /api/zones/resolve batches, updates DOM cells, and caches results", async () => {
  resetDom();
  state.authToken = "test-admin-token";

  const facilities = makeFacilities(40, "TABLE40");
  for (const fac of facilities) {
    registerEl(`fac-zone-${fac.id}`, "TD");
  }

  let zoneGetCalls = 0;
  const zonePostBatchSizes = [];

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (s.includes("/api/zones/resolve")) {
      if (method === "GET") {
        zoneGetCalls++;
        return makeJsonResponse({ error: "unexpected_get" }, 500);
      }
      const parsed = JSON.parse(init.body);
      zonePostBatchSizes.push(parsed.locations.length);
      const results = parsed.locations.map((loc) => ({
        id: loc.id,
        lat: loc.lat,
        lon: loc.lon,
        wfo: "CAE",
        countyFips: "SCC079",
        county: "Richland County",
        countyName: "Richland County",
        zoneUgc: "SCZ028",
        zone: "SCZ028",
        fireZone: "SCZ028",
        fire: "SCZ028",
        radarStation: "KCAE",
        radar: "KCAE"
      }));
      return makeJsonResponse({ success: true, count: results.length, results });
    }
    throw new Error(`Unexpected fetch: ${method} ${s}`);
  };

  try {
    await queueResolveFacilityZones(facilities);

    assert.equal(zoneGetCalls, 0, "queueResolveFacilityZones must not send GET /api/zones/resolve calls");
    assert.deepEqual(zonePostBatchSizes, [20, 20], "40 unresolved rows must send exactly 2 POST batches of 20");

    for (const fac of facilities) {
      const cell = domElements.get(`fac-zone-${fac.id}`);
      assert.ok(
        cell.innerHTML.includes("WFO CAE · 5 codes"),
        `Cell fac-zone-${fac.id} should render zone summary trigger`
      );
      assert.ok(cell.innerHTML.includes('data-zone="SCZ028"'), `Cell fac-zone-${fac.id} should carry Zone code`);
      assert.ok(cell.innerHTML.includes('data-radar="KCAE"'), `Cell fac-zone-${fac.id} should carry Radar code`);
    }

    // Second invocation for the same 40 facilities must hit facilityZoneCache (0 additional requests)
    await queueResolveFacilityZones(facilities);
    assert.equal(zonePostBatchSizes.length, 2, "Cached facilities must not trigger additional network requests");
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 6. Before-and-after server KV benchmark (100 and 500 facilities)
// ---------------------------------------------------------------------------
test("Benchmark: before-and-after 100 and 500 facility enrichment reduces HTTP requests, FACILITY_REGISTRY writes, and storage reads", async () => {
  const workerMod = await import("../../server/src/index.js");
  const worker = workerMod.default;

  function createInstrumentedEnv(initialFacilities) {
    const store = new Map();
    const defaultGroups = [
      { id: "root:admin", name: "System Root", isMasterRoot: true, ownerUid: "admin", parentId: null },
      { id: "default:admin", name: "Default Group", isMasterRoot: false, ownerUid: "admin", parentId: "root:admin" }
    ];
    store.set("FACILITY_REGISTRY", JSON.stringify(initialFacilities));
    store.set("GROUPS", JSON.stringify(defaultGroups));
    store.set("USERS_REGISTRY", JSON.stringify({}));
    store.set("SYSTEM_CONFIG", JSON.stringify({ nws: { contactEmail: "bench@alerts.local" } }));
    store.set(
      "USER:admin-bench",
      JSON.stringify({ uid: "admin-bench", email: "admin@alerts.local", role: "admin", status: "approved" })
    );

    const stats = {
      totalReads: 0,
      savePhaseReads: 0,
      facilityRegistryWrites: 0,
      trackingSavePhase: false
    };

    const kv = {
      async get(key, type) {
        stats.totalReads++;
        if (stats.trackingSavePhase) stats.savePhaseReads++;
        const raw = store.has(key) ? store.get(key) : null;
        if (raw === null) return null;
        return type === "json" ? JSON.parse(raw) : raw;
      },
      async put(key, val) {
        if (key === "FACILITY_REGISTRY") stats.facilityRegistryWrites++;
        store.set(key, typeof val === "string" ? val : JSON.stringify(val));
      },
      async delete(key) {
        store.delete(key);
      },
      async list() {
        return { keys: Array.from(store.keys()).map((name) => ({ name })) };
      }
    };

    return {
      env: {
        HAZARD_KV: kv,
        ALLOW_TEST_TOKENS: "true",
        ADMIN_API_KEY: "bench-admin-key"
      },
      stats
    };
  }

  async function runScenario(count) {
    const authHeader = { Authorization: "Bearer bench-admin-key" };
    const origFetch = globalThis.fetch;

    // Seed globalThis.__zoneCache for all test coordinates so benchmark isolates Worker/KV/HTTP overhead deterministically
    if (!globalThis.__zoneCache) globalThis.__zoneCache = new Map();
    const baseFacilities = makeFacilities(count, `BENCH${count}`, {
      groupId: "default:admin",
      ownerUid: "admin"
    });
    for (const f of baseFacilities) {
      globalThis.__zoneCache.set(`zone:${f.lat.toFixed(4)},${f.lon.toFixed(4)}`, {
        wfo: "CAE",
        countyFips: "SCC079",
        county: "Richland County",
        countyName: "Richland County",
        zoneUgc: "SCZ028",
        zone: "SCZ028",
        fireZone: "SCZ028",
        fire: "SCZ028",
        radarStation: "KCAE",
        radar: "KCAE"
      });
    }

    // --- BASELINE: N GET /api/zones/resolve + ceil(N / 25) POST /api/facilities chunks ---
    const baselineEnv = createInstrumentedEnv(baseFacilities);
    const baselineFacilities = baseFacilities.map((f) => ({ ...f }));
    let baselineZoneReqs = 0;
    let baselineSaveReqs = 0;
    const baseStart = performance.now();

    for (const f of baselineFacilities) {
      baselineZoneReqs++;
      const res = await worker.fetch(
        new Request(`https://alerts.local/api/zones/resolve?lat=${f.lat}&lon=${f.lon}`, { headers: authHeader }),
        baselineEnv.env
      );
      const data = await res.json();
      f.wfo = data.wfo;
      f.countyFips = data.countyFips;
      f.county = data.countyName;
      f.zoneUgc = data.zoneUgc;
      f.fireZone = data.fireZone;
      f.radarStation = data.radarStation;
    }

    baselineEnv.stats.trackingSavePhase = true;
    for (let i = 0; i < baselineFacilities.length; i += 25) {
      baselineSaveReqs++;
      const chunk = baselineFacilities.slice(i, i + 25);
      const res = await worker.fetch(
        new Request("https://alerts.local/api/facilities", {
          method: "POST",
          headers: { ...authHeader, "Content-Type": "application/json" },
          body: JSON.stringify(chunk)
        }),
        baselineEnv.env
      );
      assert.equal(res.status, 200);
    }
    baselineEnv.stats.trackingSavePhase = false;
    const baselineMs = Math.round((performance.now() - baseStart) * 10) / 10;

    // --- POST-FIX: actual enrichAllFacilitiesNow() wired directly to worker.fetch ---
    resetDom();
    state.authToken = "bench-admin-key";
    state.currentFacilities = baseFacilities.map((f) => ({ ...f }));
    state.currentGroups = [];

    const postEnv = createInstrumentedEnv(baseFacilities);
    let postZoneReqs = 0;
    let postSaveReqs = 0;

    globalThis.fetch = async (url, init = {}) => {
      const fullUrl = String(url).startsWith("http") ? String(url) : `https://alerts.local${url}`;
      const method = (init.method || "GET").toUpperCase();
      if (fullUrl.includes("/api/zones/resolve")) {
        postZoneReqs++;
        return worker.fetch(new Request(fullUrl, { method, headers: init.headers, body: init.body }), postEnv.env);
      }
      if (fullUrl.includes("/api/facilities") && method === "POST") {
        postSaveReqs++;
        postEnv.stats.trackingSavePhase = true;
        try {
          return await worker.fetch(
            new Request(fullUrl, { method, headers: init.headers, body: init.body }),
            postEnv.env
          );
        } finally {
          postEnv.stats.trackingSavePhase = false;
        }
      }
      if (fullUrl.includes("/api/facilities") && method === "GET") {
        return worker.fetch(new Request(fullUrl, { method, headers: init.headers }), postEnv.env);
      }
      throw new Error(`Unexpected benchmark fetch: ${method} ${fullUrl}`);
    };

    const postStart = performance.now();
    try {
      await enrichAllFacilitiesNow();
    } finally {
      globalThis.fetch = origFetch;
    }
    const postMs = Math.round((performance.now() - postStart) * 10) / 10;

    return {
      count,
      baseline: {
        zoneReqs: baselineZoneReqs,
        saveReqs: baselineSaveReqs,
        totalReqs: baselineZoneReqs + baselineSaveReqs,
        registryWrites: baselineEnv.stats.facilityRegistryWrites,
        saveReads: baselineEnv.stats.savePhaseReads,
        elapsedMs: baselineMs
      },
      postFix: {
        zoneReqs: postZoneReqs,
        saveReqs: postSaveReqs,
        totalReqs: postZoneReqs + postSaveReqs,
        registryWrites: postEnv.stats.facilityRegistryWrites,
        saveReads: postEnv.stats.savePhaseReads,
        elapsedMs: postMs
      }
    };
  }

  const r100 = await runScenario(100);
  const r500 = await runScenario(500);

  // Exact assertions for 100 facilities. Each save reads one extra key (FACILITY_ZONE_CODES)
  // because the seeded facilities start without zone codes.
  assert.equal(r100.baseline.zoneReqs, 100);
  assert.equal(r100.baseline.saveReqs, 4);
  assert.equal(r100.baseline.registryWrites, 4);
  assert.equal(r100.baseline.saveReads, 16);

  assert.equal(r100.postFix.zoneReqs, 5);
  assert.equal(r100.postFix.saveReqs, 1);
  assert.equal(r100.postFix.registryWrites, 1);
  assert.equal(r100.postFix.saveReads, 4);

  // Exact assertions for 500 facilities
  assert.equal(r500.baseline.zoneReqs, 500);
  assert.equal(r500.baseline.saveReqs, 20);
  assert.equal(r500.baseline.registryWrites, 20);
  assert.equal(r500.baseline.saveReads, 80);

  assert.equal(r500.postFix.zoneReqs, 25);
  assert.equal(r500.postFix.saveReqs, 1);
  assert.equal(r500.postFix.registryWrites, 1);
  assert.equal(r500.postFix.saveReads, 4);

  console.log(
    `[BENCHMARK 100] zoneReqs: ${r100.baseline.zoneReqs}->${r100.postFix.zoneReqs}, ` +
      `saveReqs: ${r100.baseline.saveReqs}->${r100.postFix.saveReqs}, ` +
      `registryWrites: ${r100.baseline.registryWrites}->${r100.postFix.registryWrites}, ` +
      `saveReads: ${r100.baseline.saveReads}->${r100.postFix.saveReads}, ` +
      `elapsedMs: ${r100.baseline.elapsedMs}->${r100.postFix.elapsedMs}`
  );
  console.log(
    `[BENCHMARK 500] zoneReqs: ${r500.baseline.zoneReqs}->${r500.postFix.zoneReqs}, ` +
      `saveReqs: ${r500.baseline.saveReqs}->${r500.postFix.saveReqs}, ` +
      `registryWrites: ${r500.baseline.registryWrites}->${r500.postFix.registryWrites}, ` +
      `saveReads: ${r500.baseline.saveReads}->${r500.postFix.saveReads}, ` +
      `elapsedMs: ${r500.baseline.elapsedMs}->${r500.postFix.elapsedMs}`
  );
});
