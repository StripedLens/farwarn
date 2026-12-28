// web/tests/facilities_grid_perf.test.js
// Unit and regression tests for indexed facility group resolution, lazy Grid Edit
// select hydration, and O(F) Map lookups in saveFacilityGridChanges().

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

// ---------------------------------------------------------------------------
// Minimal DOM Harness
// ---------------------------------------------------------------------------
const domElements = new Map();
let customQuerySelectorAll = null;

class MockClassList {
  constructor() {
    this._set = new Set();
  }
  add(...names) {
    for (const n of names) {
      if (n) this._set.add(n);
    }
  }
  remove(...names) {
    for (const n of names) {
      this._set.delete(n);
    }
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
    this.textContent = "";
    this.value = "";
    this.checked = false;
    this.indeterminate = false;
    this.disabled = false;
    this.className = "";
    this.style = { display: "", opacity: "" };
    this.classList = new MockClassList();
    this.attributes = new Map();
    this.dataset = {};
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
  remove() {
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx !== -1) this.parentNode.children.splice(idx, 1);
    }
  }
  contains(node) {
    return node === this || this.children.some((c) => c.contains?.(node));
  }
  matches(selector) {
    if (selector.startsWith(".")) {
      const cls = selector.slice(1);
      return this.classList.contains(cls) || this.className.split(/\s+/).includes(cls);
    }
    return false;
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches?.(selector)) return cur;
      cur = cur.parentElement || cur.parentNode;
    }
    return null;
  }
  querySelector(sel) {
    return this._childSelectors.has(sel) ? this._childSelectors.get(sel) : null;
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
      fn({ type, target: this, ...event });
    }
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

  registerEl("toast-container");
  registerEl("facilities-table-body", "TBODY");
  registerEl("th-facility-select", "TH");
  registerEl("th-facility-actions", "TH");
  registerEl("btn-toggle-facility-grid", "BUTTON");
  registerEl("btn-cancel-facility-grid", "BUTTON");
  registerEl("btn-delete-selected-facilities", "BUTTON");
  registerEl("selected-facilities-count", "SPAN");
  registerEl("select-all-facilities-cb", "INPUT");
}

resetDom();

const { state } = await import("../src/core/state.js");
const { facilityMatchesGroup, resolveFacilityGroup } = await import("../src/core/utils.js");
const {
  bindFacilitiesTableDelegation,
  hydrateGridGroupSelect,
  toggleFacilityGridEditMode,
  cancelFacilityGridEditMode,
  saveFacilityGridChanges
} = await import("../src/admin/facilities.js");

// Baseline linear reference implementation of resolveFacilityGroup
function linearResolveFacilityGroup(f, groups) {
  if (!f || !Array.isArray(groups) || groups.length === 0) return null;
  const fg = String(f.groupId || f.group || "")
    .trim()
    .toLowerCase();
  if (!fg) return null;
  const exact = groups.find((g) => {
    if (!g) return false;
    const gid = String(g.id || "")
      .trim()
      .toLowerCase();
    const gname = String(g.name || "")
      .trim()
      .toLowerCase();
    return fg === gid || fg === gname;
  });
  if (exact) return exact;
  return groups.find((g) => facilityMatchesGroup(f, g)) || null;
}

function makeJsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" }
  });
}

// ---------------------------------------------------------------------------
// 1. resolveFacilityGroup parity, precedence, and cache invalidation
// ---------------------------------------------------------------------------
test("resolveFacilityGroup preserves exact parity across exact ID, exact name, prefix, duplicate-prefix, and unassigned cases", () => {
  const groups = [
    { id: "root:master", name: "Master Root", isMasterRoot: true },
    { id: "grp-dup-1", name: "02.03 - First Columbia" },
    { id: "grp-dup-2", name: "02.03 - Second Columbia" },
    { id: "grp-exact-name-first", name: "shared-token" },
    { id: "shared-token", name: "Exact ID After Exact Name" },
    { id: "02", name: "02 - Region Two" },
    { id: "02-03", name: "02-03 - Subregion" },
    { id: "grp-id-prefix", name: "Plain Group Name" },
    { id: "grp-special", name: "05.01 - Alpha & Beta <HQ>" },
    { id: "grp-empty-prefix", name: " - Leading Dash Group" }
  ];

  const facilities = [
    // Exact ID match (case/whitespace insensitive)
    { id: "f1", groupId: "  GRP-DUP-2  " },
    // Exact full name match
    { id: "f2", groupId: "02.03 - Second Columbia" },
    // Exact name appears before exact ID in groups array -> earlier group wins
    { id: "f3", groupId: "shared-token" },
    // Exact prefix match against gname "prefix - ..." (duplicate prefix -> first wins)
    { id: "f4", groupId: "02.03" },
    // Space-delimited prefix match
    { id: "f5", groupId: "02.03 North Annex" },
    // Hyphen-delimited prefix match
    { id: "f6", groupId: "02.03-west" },
    // Multiple prefixes match ("02" at idx 5 vs "02-03" at idx 6) -> earlier index wins
    { id: "f7", groupId: "02-03-site-a" },
    // fg contains " - " matching group ID
    { id: "f8", groupId: "grp-id-prefix - Satellite" },
    // fg contains " - " matching group prefix
    { id: "f9", groupId: "02.03 - Custom Label" },
    // Fallback to f.group when f.groupId is absent
    { id: "f10", group: "05.01" },
    // Exact match takes precedence over earlier prefix match
    { id: "f11", groupId: "02-03" },
    // Empty prefix edge case (" - Leading Dash Group")
    { id: "f12", groupId: "-branch" },
    // Unassigned / blank / unknown
    { id: "f13", groupId: "" },
    { id: "f14", groupId: "   " },
    { id: "f15" },
    { id: "f16", groupId: "non-existent-group" },
    { id: "f17", groupId: "02.039" }
  ];

  for (const fac of facilities) {
    const expected = linearResolveFacilityGroup(fac, groups);
    const actual = resolveFacilityGroup(fac, groups);
    assert.equal(
      actual,
      expected,
      `Mismatch for facility ${fac.id} (groupId=${JSON.stringify(fac.groupId ?? fac.group)}): expected ${expected?.id ?? null}, got ${actual?.id ?? null}`
    );
  }

  // Explicitly assert key precedence outcomes
  assert.equal(resolveFacilityGroup(facilities[2], groups)?.id, "grp-exact-name-first");
  assert.equal(resolveFacilityGroup(facilities[3], groups)?.id, "grp-dup-1");
  assert.equal(resolveFacilityGroup(facilities[6], groups)?.id, "02");
  assert.equal(resolveFacilityGroup(facilities[10], groups)?.id, "02-03");
  assert.equal(resolveFacilityGroup(facilities[12], groups), null);
  assert.equal(resolveFacilityGroup(facilities[15], groups), null);
  assert.equal(resolveFacilityGroup(facilities[16], groups), null);
});

test("resolveFacilityGroup invalidates cache when state.currentGroups is replaced and isolates custom groups arrays", () => {
  const groupsA = [
    { id: "g1", name: "01.01 - Alpha" },
    { id: "g2", name: "01.02 - Beta" }
  ];
  const groupsB = [
    { id: "g1", name: "01.01 - Alpha Renamed" },
    { id: "g3", name: "01.02 - Gamma" }
  ];
  const customGroups = [{ id: "custom-1", name: "01.02 - Custom Override" }];

  state.currentGroups = groupsA;
  assert.equal(resolveFacilityGroup({ id: "f1", groupId: "01.02" })?.id, "g2");

  // Passing a custom groups array must not pollute state.currentGroups cache
  assert.equal(resolveFacilityGroup({ id: "f1", groupId: "01.02" }, customGroups)?.id, "custom-1");
  assert.equal(resolveFacilityGroup({ id: "f1", groupId: "01.02" })?.id, "g2");

  // Replacing state.currentGroups with a new array reference invalidates cache automatically
  state.currentGroups = groupsB;
  assert.equal(resolveFacilityGroup({ id: "f1", groupId: "01.02" })?.id, "g3");
  assert.equal(resolveFacilityGroup({ id: "f1", groupId: "g1" })?.name, "01.01 - Alpha Renamed");
});

test("resolveFacilityGroup achieves zero parity mismatches across 1,000 facilities and 200 groups", () => {
  const groups = Array.from({ length: 200 }, (_, i) => {
    const code = `${String(Math.floor(i / 20) + 1).padStart(2, "0")}.${String((i % 20) + 1).padStart(2, "0")}`;
    return {
      id: i === 0 ? "root:master" : `grp-${i}`,
      name: i % 5 === 0 ? `Plain Region ${i}` : `${code} - District ${i}`,
      isMasterRoot: i === 0
    };
  });

  const facilities = Array.from({ length: 1000 }, (_, i) => {
    const mod = i % 6;
    if (mod === 0) return { id: `fac-${i}`, groupId: `grp-${(i % 199) + 1}` };
    if (mod === 1) return { id: `fac-${i}`, groupId: groups[(i % 199) + 1].name };
    if (mod === 2) {
      const code = `${String(Math.floor((i % 199) / 20) + 1).padStart(2, "0")}.${String(((i % 199) % 20) + 1).padStart(2, "0")}`;
      return { id: `fac-${i}`, groupId: code };
    }
    if (mod === 3) {
      const code = `${String(Math.floor((i % 199) / 20) + 1).padStart(2, "0")}.${String(((i % 199) % 20) + 1).padStart(2, "0")}`;
      return { id: `fac-${i}`, groupId: `${code} - Custom Facility Group` };
    }
    if (mod === 4) return { id: `fac-${i}`, groupId: "" };
    return { id: `fac-${i}`, groupId: `unknown-${i}` };
  });

  let mismatches = 0;
  for (const fac of facilities) {
    const expected = linearResolveFacilityGroup(fac, groups);
    const actual = resolveFacilityGroup(fac, groups);
    if (expected !== actual) mismatches++;
  }
  assert.equal(mismatches, 0);
});

// ---------------------------------------------------------------------------
// 2. loadAdminFacilities Grid Edit Mode lazy option rendering
// ---------------------------------------------------------------------------
test("loadAdminFacilities in Grid Edit Mode emits at most one option per editable row with hydration marker", async () => {
  resetDom();
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentGroups = [
    { id: "root:master", name: "Master Root", isMasterRoot: true },
    { id: "root:u-1", name: "User Root" },
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `grp-${i + 1}`,
      name: `Region ${i + 1} <South & East>`
    }))
  ];
  state.currentFacilities = [
    { id: "FAC-1", name: "Assigned Site", groupId: "grp-12", lat: 34.0, lon: -81.0 },
    { id: "FAC-2", name: "Unassigned Site", groupId: "", lat: 35.0, lon: -80.0 },
    { id: "FAC-3", name: "Root Assigned Site", groupId: "root:master", lat: 36.0, lon: -79.0 }
  ];
  state.facilitiesLoaded = true;

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => makeJsonResponse(state.currentFacilities);

  try {
    await toggleFacilityGridEditMode();
    const tbody = domElements.get("facilities-table-body");
    const html = tbody.innerHTML;

    const selectMatches = html.match(/<select\b[^>]*class="grid-edit-select fac-grid-group"[^>]*>/g) || [];
    const optionMatches = html.match(/<option\b[^>]*>/g) || [];

    assert.equal(selectMatches.length, 3, "Expected 3 editable group selects");
    assert.equal(optionMatches.length, 3, "Expected exactly 1 initial <option> per editable row (not 3 * 50 = 150)");
    for (const tag of selectMatches) {
      assert.ok(
        tag.includes('data-group-options-hydrated="false"'),
        `Expected unhydrated marker attribute on select: ${tag}`
      );
    }

    // Assigned row renders its escaped group option selected
    assert.ok(
      html.includes('<option value="grp-12" selected>Region 12 &lt;South &amp; East&gt;</option>'),
      "Assigned row should render its currently assigned group option"
    );
    // Unassigned & root-assigned rows render blank fallback option
    const blankOptions = html.match(/<option value="" selected><\/option>/g) || [];
    assert.equal(blankOptions.length, 2, "Unassigned and non-selectable root rows should render blank fallback option");

    await cancelFacilityGridEditMode();
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 3. bindFacilitiesTableDelegation lazy hydration on focusin, mousedown, keydown
// ---------------------------------------------------------------------------
test("bindFacilitiesTableDelegation hydrates .fac-grid-group on focusin, mousedown, and keydown while preserving value and order", () => {
  resetDom();
  state.currentGroups = [
    { id: "root:master", name: "Master Root", isMasterRoot: true },
    { id: "root:u1", name: "User Root" },
    { id: "grp-a", name: "Alpha <1>" },
    { id: "grp-b", name: "Beta & Co" },
    { id: "grp-c", name: "Gamma" }
  ];

  const tbody = domElements.get("facilities-table-body");
  bindFacilitiesTableDelegation(tbody);

  for (const [idx, eventType] of ["focusin", "mousedown", "keydown"].entries()) {
    const select = new MockElement(`sel-${idx}`, "SELECT");
    select.className = "grid-edit-select fac-grid-group";
    select.classList.add("grid-edit-select", "fac-grid-group");
    select.setAttribute("data-group-options-hydrated", "false");
    select.value = "grp-b";
    select.innerHTML = '<option value="grp-b" selected>Beta &amp; Co</option>';
    tbody.appendChild(select);

    tbody.dispatchEvent(eventType, { target: select });

    assert.equal(
      select.getAttribute("data-group-options-hydrated"),
      "true",
      `Expected select to be hydrated on ${eventType}`
    );
    assert.equal(select.value, "grp-b", `Expected selected value to be preserved on ${eventType}`);
    assert.equal(
      select.innerHTML,
      '<option value="grp-a">Alpha &lt;1&gt;</option><option value="grp-b">Beta &amp; Co</option><option value="grp-c">Gamma</option>',
      `Expected all assignable groups in original order excluding roots on ${eventType}`
    );

    // Subsequent interactions must be no-ops and preserve user changes
    select.value = "grp-c";
    const hydratedSnapshot = select.innerHTML;
    assert.equal(hydrateGridGroupSelect(select), false);
    tbody.dispatchEvent("focusin", { target: select });
    assert.equal(select.value, "grp-c");
    assert.equal(select.innerHTML, hydratedSnapshot);
  }
});

// ---------------------------------------------------------------------------
// 4. saveFacilityGridChanges Map lookup and unhydrated/hydrated groupId parity
// ---------------------------------------------------------------------------
test("saveFacilityGridChanges submits exact groupId for unhydrated and hydrated rows with O(F) Map lookups", async () => {
  resetDom();
  state.authToken = "tok-save-perf";
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentGroups = [
    { id: "grp-1", name: "Alpha" },
    { id: "grp-2", name: "Beta" }
  ];

  const facilityCount = 200;
  const rawFacilities = Array.from({ length: facilityCount }, (_, i) => ({
    id: `FAC-${i}`,
    name: `Facility ${i}`,
    groupId: i % 3 === 0 ? null : "grp-1",
    address: `${i} Main St`,
    county: "Richland",
    lat: 34.0,
    lon: -81.0
  }));

  // Track array index reads via Proxy to prove O(F) indexing rather than O(F^2) .find()
  let elementReads = 0;
  let findCalls = 0;
  state.currentFacilities = new Proxy(rawFacilities, {
    get(target, prop, receiver) {
      if (prop === "find") {
        findCalls++;
      }
      if (typeof prop === "string" && /^\d+$/.test(prop)) {
        elementReads++;
      }
      return Reflect.get(target, prop, receiver);
    }
  });

  const rows = rawFacilities.map((fac, i) => {
    const row = new MockElement("", "TR");
    row.setAttribute("data-fac-id", fac.id);

    const nameInput = new MockElement("", "INPUT");
    nameInput.value = fac.name;

    const groupSel = new MockElement("", "SELECT");
    groupSel.className = "grid-edit-select fac-grid-group";
    groupSel.classList.add("grid-edit-select", "fac-grid-group");
    if (i === 1) {
      // Simulate hydrated and changed row
      groupSel.setAttribute("data-group-options-hydrated", "false");
      groupSel.value = "grp-1";
      hydrateGridGroupSelect(groupSel);
      groupSel.value = "grp-2";
    } else {
      // Unhydrated row (assigned or unassigned)
      groupSel.setAttribute("data-group-options-hydrated", "false");
      groupSel.value = fac.groupId || "";
    }

    const addrInput = new MockElement("", "INPUT");
    addrInput.value = fac.address;
    const countyInput = new MockElement("", "INPUT");
    countyInput.value = fac.county;
    const latInput = new MockElement("", "INPUT");
    latInput.value = String(fac.lat);
    const lonInput = new MockElement("", "INPUT");
    lonInput.value = String(fac.lon);

    row._childSelectors.set(".fac-grid-name", nameInput);
    row._childSelectors.set(".fac-grid-group", groupSel);
    row._childSelectors.set(".fac-grid-address", addrInput);
    row._childSelectors.set(".fac-grid-county", countyInput);
    row._childSelectors.set(".fac-grid-lat", latInput);
    row._childSelectors.set(".fac-grid-lon", lonInput);
    return row;
  });

  customQuerySelectorAll = (sel) => (sel === "#facilities-table-body tr[data-fac-id]" ? rows : []);

  let savedPayload = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes("/api/facilities") && (init.method || "GET") === "POST") {
      savedPayload = JSON.parse(init.body);
      return makeJsonResponse({ success: true });
    }
    return makeJsonResponse(rawFacilities);
  };

  try {
    await saveFacilityGridChanges();

    assert.equal(findCalls, 0, "saveFacilityGridChanges must not call state.currentFacilities.find()");
    assert.ok(
      elementReads <= facilityCount * 2,
      `Expected O(F) reads over state.currentFacilities (<= ${facilityCount * 2}), got ${elementReads}`
    );
    assert.equal(savedPayload.length, facilityCount);
    assert.equal(savedPayload[0].groupId, null, "Untouched unassigned row must submit null groupId");
    assert.equal(savedPayload[1].groupId, "grp-2", "Hydrated and changed row must submit updated groupId");
    assert.equal(savedPayload[2].groupId, "grp-1", "Untouched unhydrated assigned row must preserve its groupId");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("source regression guard: saveFacilityGridChanges does not use linear .find() over state.currentFacilities", () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, "web", "src", "admin", "facilities.js"), "utf8");
  const fnStart = src.indexOf("export async function saveFacilityGridChanges()");
  const fnEnd = src.indexOf("// --- ZONE ENRICHMENT", fnStart);
  assert.ok(fnStart !== -1 && fnEnd > fnStart);
  const fnBody = src.slice(fnStart, fnEnd);
  assert.equal(
    fnBody.includes("state.currentFacilities.find("),
    false,
    "saveFacilityGridChanges must not perform linear .find() scans over state.currentFacilities"
  );
  assert.ok(fnBody.includes("new Map("), "saveFacilityGridChanges must index facilities into a Map");
});
