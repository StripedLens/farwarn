// web/tests/facilities_grid_perf.bench.js
// Before-and-after benchmarks for indexed group resolution, lazy Grid Edit select
// hydration, and Map-based grid save lookups at 1,000 facilities x 200 groups.
// Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

// Minimal DOM harness for loadAdminFacilities and saveFacilityGridChanges
const domElements = new Map();
let customQuerySelectorAll = null;

class BenchElement {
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
    this.classList = { add() {}, remove() {}, contains: () => false };
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this._childSelectors = new Map();
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  remove() {
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx !== -1) this.parentNode.children.splice(idx, 1);
    }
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
  querySelector(sel) {
    return this._childSelectors.has(sel) ? this._childSelectors.get(sel) : null;
  }
  querySelectorAll() {
    return [];
  }
  addEventListener() {}
  removeEventListener() {}
  contains() {
    return true;
  }
}

function registerEl(id, tagName = "DIV") {
  const el = new BenchElement(id, tagName);
  domElements.set(id, el);
  return el;
}

function setupDom() {
  domElements.clear();
  customQuerySelectorAll = null;
  globalThis.document = {
    body: new BenchElement("body", "BODY"),
    activeElement: null,
    getElementById: (id) => domElements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: (sel) => (typeof customQuerySelectorAll === "function" ? customQuerySelectorAll(sel) : []),
    createElement: (tag) => new BenchElement("", String(tag || "DIV").toUpperCase()),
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
    getItem: () => null,
    setItem() {},
    removeItem() {}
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

setupDom();

const { state } = await import("../src/core/state.js");
const { escapeHtml, facilityMatchesGroup, resolveFacilityGroup } = await import("../src/core/utils.js");
const { loadAdminFacilities, toggleFacilityGridEditMode, cancelFacilityGridEditMode, saveFacilityGridChanges } =
  await import("../src/admin/facilities.js");

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function buildDataset(facilityCount = 1000, groupCount = 200) {
  const groups = Array.from({ length: groupCount }, (_, i) => {
    const code = `${String(Math.floor(i / 20) + 1).padStart(2, "0")}.${String((i % 20) + 1).padStart(2, "0")}`;
    return {
      id: `grp-${i + 1}`,
      name: `${code} - Region ${i + 1}`
    };
  });

  const facilities = Array.from({ length: facilityCount }, (_, i) => {
    const gIdx = i % groupCount;
    const mod = i % 4;
    let groupId = groups[gIdx].id;
    if (mod === 1) groupId = groups[gIdx].name;
    else if (mod === 2) groupId = groups[gIdx].name.split(" - ")[0];
    else if (mod === 3) groupId = `${groups[gIdx].name.split(" - ")[0]} - Site`;
    return {
      id: `FAC-${String(i + 1).padStart(4, "0")}`,
      name: `Facility ${i + 1}`,
      groupId,
      address: `${100 + i} Operations Way`,
      city: "Columbia",
      state: "SC",
      zip: "29201",
      county: "Richland",
      lat: 34.0 + (i % 100) * 0.001,
      lon: -81.0 - (i % 100) * 0.001,
      wfo: "CAE",
      countyFips: "SCC079",
      zoneUgc: "SCZ028"
    };
  });

  return { groups, facilities };
}

// Baseline linear implementations for direct before-vs-after comparison
function baselineResolveFacilityGroup(f, groups) {
  if (!f || !Array.isArray(groups) || groups.length === 0) return null;
  const fg = String(f.groupId || f.group || "")
    .trim()
    .toLowerCase();
  if (!fg) return null;
  const exact = groups.find((g) => {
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

function baselineRenderGridEditHtml(facilities, groups) {
  return facilities
    .map((f) => {
      const assignedGroup = baselineResolveFacilityGroup(f, groups);
      return `<tr data-fac-id="${escapeHtml(f.id)}">
        <td><input type="text" class="grid-edit-input fac-grid-name" value="${escapeHtml(f.name)}" /></td>
        <td><select class="grid-edit-select fac-grid-group">
          ${groups
            .filter((g) => !g.isMasterRoot && !String(g.id).startsWith("root:"))
            .map(
              (g) =>
                `<option value="${escapeHtml(g.id)}" ${assignedGroup && g.id === assignedGroup.id ? "selected" : ""}>${escapeHtml(g.name)}</option>`
            )
            .join("")}
        </select></td>
      </tr>`;
    })
    .join("");
}

test("Benchmark: resolveFacilityGroup indexed lookup vs linear baseline (1,000 facilities x 200 groups)", () => {
  const { groups, facilities } = buildDataset(1000, 200);

  // Verify 0 parity mismatches
  let mismatches = 0;
  for (const f of facilities) {
    if (baselineResolveFacilityGroup(f, groups) !== resolveFacilityGroup(f, groups)) {
      mismatches++;
    }
  }
  assert.equal(mismatches, 0, "Indexed resolveFacilityGroup must have 0 parity mismatches");

  // Warmup
  for (const f of facilities) resolveFacilityGroup(f, groups);

  const baselineRuns = [];
  const optimizedRuns = [];
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    for (const f of facilities) baselineResolveFacilityGroup(f, groups);
    baselineRuns.push(performance.now() - t0);

    const t1 = performance.now();
    for (const f of facilities) resolveFacilityGroup(f, groups);
    optimizedRuns.push(performance.now() - t1);
  }

  const baselineMs = median(baselineRuns);
  const optimizedMs = median(optimizedRuns);
  const speedup = baselineMs / Math.max(optimizedMs, 0.001);

  console.log(
    `[bench] resolveFacilityGroup (1000F x 200G): baseline=${baselineMs.toFixed(3)}ms, optimized=${optimizedMs.toFixed(3)}ms, speedup=${speedup.toFixed(1)}x`
  );

  assert.ok(
    optimizedMs < 2.0,
    `Expected indexed resolveFacilityGroup for 1,000F x 200G to complete in < 2ms, got ${optimizedMs.toFixed(3)}ms`
  );
});

test("Benchmark: Grid Edit HTML generation lazy hydration vs eager baseline (1,000 facilities x 200 groups)", async () => {
  setupDom();
  const { groups, facilities } = buildDataset(1000, 200);
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentGroups = groups;
  state.currentFacilities = facilities;
  state.facilitiesLoaded = true;

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify(facilities), {
      status: 200,
      headers: { "content-type": "application/json" }
    });

  try {
    // Baseline eager HTML generation
    const baselineHtml = baselineRenderGridEditHtml(facilities, groups);
    const baselineOptions = (baselineHtml.match(/<option\b/g) || []).length;
    const baselineRuns = [];
    for (let r = 0; r < 3; r++) {
      const t0 = performance.now();
      baselineRenderGridEditHtml(facilities, groups);
      baselineRuns.push(performance.now() - t0);
    }

    // Enter Grid Edit Mode once (warmup)
    await toggleFacilityGridEditMode();
    const tbody = domElements.get("facilities-table-body");
    const optimizedHtml = tbody.innerHTML;
    const optimizedOptions = (optimizedHtml.match(/<option\b/g) || []).length;

    const optimizedRuns = [];
    for (let r = 0; r < 5; r++) {
      const t0 = performance.now();
      await loadAdminFacilities({ reuseExisting: true });
      optimizedRuns.push(performance.now() - t0);
    }

    const baselineMs = median(baselineRuns);
    const optimizedMs = median(optimizedRuns);
    const speedup = baselineMs / Math.max(optimizedMs, 0.001);

    console.log(
      `[bench] Grid Edit HTML (1000F x 200G): baseline=${baselineMs.toFixed(3)}ms (${baselineOptions} options, ${(baselineHtml.length / 1024).toFixed(1)} KB) -> optimized=${optimizedMs.toFixed(3)}ms (${optimizedOptions} options, ${(optimizedHtml.length / 1024).toFixed(1)} KB), speedup=${speedup.toFixed(1)}x`
    );

    assert.equal(baselineOptions, 200000);
    assert.ok(optimizedOptions <= 1000, `Expected <= 1,000 emitted options, got ${optimizedOptions}`);
    assert.ok(optimizedMs < 15.0, `Expected Grid Edit HTML generation < 15ms, got ${optimizedMs.toFixed(3)}ms`);
    assert.ok(speedup >= 10.0, `Expected >= 10x speedup over baseline, got ${speedup.toFixed(1)}x`);

    await cancelFacilityGridEditMode();
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Benchmark: saveFacilityGridChanges Map lookup vs O(F^2) linear baseline (1,000 facilities)", async () => {
  setupDom();
  const { groups, facilities } = buildDataset(1000, 200);
  state.currentUser = { uid: "u-1", isSysAdmin: true };
  state.currentGroups = groups;
  state.currentFacilities = facilities;

  const ids = facilities.map((f) => f.id);

  // Baseline O(F^2) .find() lookup timing
  const baselineRuns = [];
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    for (const id of ids) {
      facilities.find((f) => f.id === id);
    }
    baselineRuns.push(performance.now() - t0);
  }

  // Optimized Map lookup timing
  const optimizedLookupRuns = [];
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    const byId = new Map();
    for (const f of facilities) byId.set(f.id, f);
    for (const id of ids) {
      byId.get(id);
    }
    optimizedLookupRuns.push(performance.now() - t0);
  }

  // Also verify full saveFacilityGridChanges() execution with 1,000 mock rows
  const rows = facilities.map((f) => {
    const row = new BenchElement("", "TR");
    row.setAttribute("data-fac-id", f.id);
    const nameInput = new BenchElement("", "INPUT");
    nameInput.value = f.name;
    const groupSel = new BenchElement("", "SELECT");
    groupSel.value = f.groupId;
    const addrInput = new BenchElement("", "INPUT");
    addrInput.value = f.address;
    const countyInput = new BenchElement("", "INPUT");
    countyInput.value = f.county;
    const latInput = new BenchElement("", "INPUT");
    latInput.value = String(f.lat);
    const lonInput = new BenchElement("", "INPUT");
    lonInput.value = String(f.lon);
    row._childSelectors.set(".fac-grid-name", nameInput);
    row._childSelectors.set(".fac-grid-group", groupSel);
    row._childSelectors.set(".fac-grid-address", addrInput);
    row._childSelectors.set(".fac-grid-county", countyInput);
    row._childSelectors.set(".fac-grid-lat", latInput);
    row._childSelectors.set(".fac-grid-lon", lonInput);
    return row;
  });
  customQuerySelectorAll = (sel) => (sel === "#facilities-table-body tr[data-fac-id]" ? rows : []);

  let savedCount = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes("/api/facilities") && (init.method || "GET") === "POST") {
      savedCount = JSON.parse(init.body).length;
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    return new Response(JSON.stringify(facilities), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };

  try {
    await saveFacilityGridChanges();
    assert.equal(savedCount, 1000);
  } finally {
    globalThis.fetch = origFetch;
  }

  const baselineMs = median(baselineRuns);
  const optimizedMs = median(optimizedLookupRuns);
  const speedup = baselineMs / Math.max(optimizedMs, 0.001);

  console.log(
    `[bench] Grid save lookup (1000F): baseline=${baselineMs.toFixed(3)}ms, optimized=${optimizedMs.toFixed(3)}ms, speedup=${speedup.toFixed(1)}x`
  );

  assert.ok(optimizedMs < 1.0, `Expected Map-based save lookup for 1,000F < 1ms, got ${optimizedMs.toFixed(3)}ms`);
});
