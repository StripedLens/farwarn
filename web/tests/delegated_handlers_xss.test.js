// web/tests/delegated_handlers_xss.test.js
// Verifies that no inline event handlers interpolate dynamic values via escapeHtml,
// and that delegated listeners safely pass special characters (', ", \) from data-*
// attributes directly to handler functions without JS syntax breakouts.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

// ---------------------------------------------------------------------------
// Minimal DOM stub supporting delegated listeners, closest(), contains(), dataset
// ---------------------------------------------------------------------------
function createStubElement(tagName, { attrs = {}, dataset = {}, children = [], checked = false, value = "" } = {}) {
  const listeners = new Map();
  const classSet = new Set();
  const el = {
    tagName: String(tagName || "DIV").toUpperCase(),
    attrs: { ...attrs },
    dataset: { ...dataset },
    children: [],
    parentElement: null,
    checked,
    value,
    style: {},
    innerHTML: "",
    textContent: "",
    classList: {
      add(...cls) {
        cls.forEach((c) => {
          classSet.add(c);
        });
      },
      remove(...cls) {
        cls.forEach((c) => {
          classSet.delete(c);
        });
      },
      contains(c) {
        return classSet.has(c);
      },
      toggle(c, force) {
        if (force === undefined) {
          if (classSet.has(c)) {
            classSet.delete(c);
            return false;
          }
          classSet.add(c);
          return true;
        }
        if (force) classSet.add(c);
        else classSet.delete(c);
        return Boolean(force);
      }
    },
    getAttribute(name) {
      if (name in this.attrs) return this.attrs[name];
      if (name.startsWith("data-")) {
        const camel = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        return camel in this.dataset ? this.dataset[camel] : null;
      }
      return null;
    },
    setAttribute(name, val) {
      this.attrs[name] = String(val);
    },
    removeAttribute(name) {
      delete this.attrs[name];
    },
    focus() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    hasAttribute(name) {
      return this.getAttribute(name) !== null;
    },
    getBoundingClientRect() {
      return { left: 10, top: 20, right: 100, bottom: 40, width: 90, height: 20 };
    },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    matches(selector) {
      return selector
        .split(",")
        .map((s) => s.trim())
        .some((part) => {
          const eqMatch = part.match(/^\[([a-z0-9-]+)="([^"]+)"\]$/i);
          if (eqMatch) return this.getAttribute(eqMatch[1]) === eqMatch[2];
          const attrMatch = part.match(/^\[([a-z0-9-]+)\]$/i);
          if (attrMatch) return this.hasAttribute(attrMatch[1]);
          return false;
        });
    },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (typeof cur.matches === "function" && cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      const list = listeners.get(evt.type) || [];
      for (const fn of list) fn(evt);
    }
  };
  for (const child of children) el.appendChild(child);
  return el;
}

const domRegistry = new Map();

globalThis.window = {
  location: { origin: "http://localhost:8787", hostname: "localhost" },
  innerWidth: 1280,
  innerHeight: 800,
  scrollX: 0,
  scrollY: 0,
  addEventListener() {},
  removeEventListener() {}
};

globalThis.document = {
  getElementById(id) {
    return domRegistry.get(id) || null;
  },
  querySelectorAll() {
    return [];
  },
  querySelector() {
    return null;
  },
  addEventListener() {},
  body: createStubElement("BODY")
};

globalThis.localStorage = {
  _map: new Map(),
  getItem(k) {
    return this._map.get(k) ?? null;
  },
  setItem(k, v) {
    this._map.set(k, String(v));
  },
  removeItem(k) {
    this._map.delete(k);
  }
};

Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    clipboard: {
      _copied: null,
      async writeText(text) {
        this._copied = text;
      }
    }
  }
});

function decodeHtmlEntities(str) {
  return String(str)
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function walkJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJsFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

// Import server and frontend modules after globals are initialized
const { default: worker } = await import("../../server/src/index.js");
const { MemoryStorageAdapter } = await import("../../server/src/storage/memory.js");
const { state } = await import("../src/core/state.js");
const groupsMod = await import("../src/admin/groups.js");
const {
  renderGroupTreeHtml,
  bindGroupTreeDelegation,
  toggleGroupEditMode,
  toggleOtherUsersSection,
  toggleUserRootCollapse
} = groupsMod;
const { bindAlertSidebarDelegation } = await import("../src/alerts/alerts.js");
const { buildMultiAlertPopupHtml } = await import("../src/map/polygons.js");
const { buildClusterPopupHtml } = await import("../src/map/facilities.js");
await import("../src/map/map.js");
const {
  renderZoneBadgesHtml,
  bindFacilitiesTableDelegation,
  bindZoneDetailDelegation,
  openZoneCodeDetail,
  closeZoneCodesPopover
} = await import("../src/admin/facilities.js");
const { buildFlightPopupContent } = await import("../src/radar/flights.js");
const { bindDelegatedContainer, initDomEventDelegation } = await import("../src/core/delegation.js");

// ---------------------------------------------------------------------------
// 1. Static source audit: zero on[a-z]+=.*escapeHtml across web/src/
// ---------------------------------------------------------------------------
test("web/src/ contains zero inline event handlers interpolating escapeHtml", () => {
  const webSrcDir = path.join(ROOT, "web", "src");
  const files = walkJsFiles(webSrcDir);
  const violations = [];
  const regex = /\bon[a-z]+\s*=.*escapeHtml/i;

  for (const file of files) {
    const lines = fs.readFileSync(file, "utf-8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (regex.test(line)) {
        violations.push(`${path.relative(ROOT, file)}:${idx + 1}: ${line.trim()}`);
      }
    });
  }

  assert.deepEqual(violations, [], `Found inline handlers interpolating escapeHtml:\n${violations.join("\n")}`);
});

// ---------------------------------------------------------------------------
// 2. End-to-end verification check: Team'Marker stored via POST /api/groups
//    as regular user, fetched via GET /api/groups as admin, rendered via
//    renderGroupTreeHtml -> 0 inline handlers and 0 JS string breakouts
// ---------------------------------------------------------------------------
test("E2E verification: Team'Marker group renders with zero inline JS handlers or breakouts", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };

  await storage.put(
    "USER:u_regular",
    JSON.stringify({
      uid: "u_regular",
      email: "user@example.com",
      name: "Regular User",
      role: "user",
      status: "approved"
    })
  );
  await storage.put(
    "USER:u_admin",
    JSON.stringify({
      uid: "u_admin",
      email: "admin@example.com",
      name: "Admin User",
      role: "admin",
      status: "approved"
    })
  );

  // 1. POST /api/groups as regular user with { name: "Team'Marker" }
  const postRes = await worker.fetch(
    new Request("http://localhost/api/groups", {
      method: "POST",
      headers: {
        Authorization: "Bearer test:u_regular:user@example.com",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name: "Team'Marker" })
    }),
    env,
    {}
  );
  assert.equal(postRes.status, 200);

  // 2. GET /api/groups as admin
  const getRes = await worker.fetch(
    new Request("http://localhost/api/groups", {
      headers: { Authorization: "Bearer test:u_admin:admin@example.com" }
    }),
    env,
    {}
  );
  assert.equal(getRes.status, 200);
  const adminGroups = await getRes.json();
  const markerGroup = adminGroups.find((g) => g.name === "Team'Marker");
  assert.ok(markerGroup, "Expected Team'Marker group in admin GET /api/groups response");

  // 3. Render renderGroupTreeHtml(adminGroups, []) with Other Users expanded
  state.currentUser = { uid: "u_admin", role: "admin", isSysAdmin: true };
  toggleOtherUsersSection();
  const foreignRoot = adminGroups.find(
    (g) => g.ownerUid === "u_regular" && (g.isUserRoot || String(g.id).startsWith("root:"))
  );
  if (foreignRoot) toggleUserRootCollapse(foreignRoot.id);

  const html = renderGroupTreeHtml(adminGroups, []);
  assert.ok(html.includes("Team&#039;Marker"), "Expected HTML-escaped Team'Marker in rendered tree");
  assert.ok(html.includes('data-group-name="Team&#039;Marker"'), "Expected Team'Marker in data-group-name attribute");

  // 4. Verify zero inline on[a-z]+="..." attributes exist in rendered HTML
  const inlineHandlers = [...html.matchAll(/\bon[a-z]+\s*=\s*"([^"]*)"/gi)];
  assert.equal(
    inlineHandlers.length,
    0,
    `Expected 0 inline handlers, found: ${inlineHandlers.map((m) => m[0]).join(", ")}`
  );

  // Double-check decoding & Function parse guard if any inline handler ever appeared
  for (const match of inlineHandlers) {
    if (match[1].includes("Marker")) {
      const decoded = decodeHtmlEntities(match[1]);
      assert.doesNotThrow(() => new Function(decoded));
    }
  }
});

// ---------------------------------------------------------------------------
// 3. Delegated listener dispatch tests with quotes and backslashes
// ---------------------------------------------------------------------------
test("Popup builders emit zero inline handlers and bindDelegatedContainer dispatches exact special-char strings", () => {
  const trickyId = `alert'quote"back\\slash`;
  const trickyFacId = `fac'quote"back\\slash`;
  const trickyCallsign = `N123'AB"\\`;

  const multiHtml = buildMultiAlertPopupHtml(
    {
      alerts: [{ id: trickyId, event: "Tornado Warning", severity: "Extreme" }],
      pastTornadoes: [],
      disturbances: [],
      storms: [],
      facilities: [{ id: trickyFacId, name: "Plant 'A'", lat: 34.0, lon: -81.0 }]
    },
    { lat: 34.0, lng: -81.0 }
  );
  assert.equal((multiHtml.match(/\bon[a-z]+\s*=/gi) || []).length, 0);
  assert.match(multiHtml, /data-click-action="toggleFacilityDrawer"/);

  const alertPopupHtml = buildMultiAlertPopupHtml(
    {
      alerts: [{ id: trickyId, event: "Tornado Warning", severity: "Extreme" }],
      pastTornadoes: [],
      disturbances: [],
      storms: [],
      facilities: []
    },
    { lat: 34.0, lng: -81.0 }
  );
  assert.equal((alertPopupHtml.match(/\bon[a-z]+\s*=/gi) || []).length, 0);
  assert.match(alertPopupHtml, /data-click-action="showAlertDetailModal"/);
  assert.match(alertPopupHtml, /data-mouseenter-action="highlightHazardGeometry"/);
  assert.match(alertPopupHtml, /data-mouseleave-action="unhighlightHazardGeometry"/);
  assert.match(alertPopupHtml, /data-touchstart-action="highlightHazardGeometry"/);

  const clusterHtml = buildClusterPopupHtml({ items: [1] }, [
    {
      f: { id: trickyFacId, name: "Plant 'A'" },
      activeThreats: [{ id: trickyId, event: "Storm", severity: "Severe" }],
      pinColor: "#ef4444"
    }
  ]);
  assert.equal((clusterHtml.match(/\bon[a-z]+\s*=/gi) || []).length, 0);
  assert.match(clusterHtml, /data-click-action="showAlertDetailModal"/);

  const flightHtml = buildFlightPopupContent({
    hex: "abc123",
    callsign: trickyCallsign,
    lat: 34.0,
    lon: -81.0
  });
  assert.equal((flightHtml.match(/\bon[a-z]+\s*=/gi) || []).length, 0);
  assert.match(flightHtml, /data-click-action="addFlightFilterChip"/);

  // Wire spies on window and test bindDelegatedContainer
  const calls = [];
  window.showAlertDetailModal = (id) => calls.push(["showAlertDetailModal", id]);
  window.toggleFacilityDrawer = (id) => calls.push(["toggleFacilityDrawer", id]);
  window.highlightHazardGeometry = (id) => calls.push(["highlightHazardGeometry", id]);
  window.unhighlightHazardGeometry = () => calls.push(["unhighlightHazardGeometry"]);
  window.addFlightFilterChip = (field, val) => calls.push(["addFlightFilterChip", field, val]);
  window.openFacilityModalFromMapPin = () => calls.push(["openFacilityModalFromMapPin"]);

  const popup = createStubElement("DIV");
  const card = createStubElement("DIV", {
    dataset: {
      mouseenterAction: "highlightHazardGeometry",
      mouseleaveAction: "unhighlightHazardGeometry",
      touchstartAction: "highlightHazardGeometry",
      hoverArg: trickyId
    }
  });
  const detailBtn = createStubElement("BUTTON", {
    dataset: { clickAction: "showAlertDetailModal", actionArg: trickyId }
  });
  const drawerBtn = createStubElement("BUTTON", {
    dataset: { clickAction: "toggleFacilityDrawer", actionArg: trickyFacId }
  });
  const chipBtn = createStubElement("BUTTON", {
    dataset: { clickAction: "addFlightFilterChip", actionArg: "callsign", actionArg2: trickyCallsign }
  });
  const pinAddBtn = createStubElement("BUTTON", {
    dataset: { clickAction: "openFacilityModalFromMapPin" }
  });
  card.appendChild(detailBtn);
  popup.appendChild(card);
  popup.appendChild(drawerBtn);
  popup.appendChild(chipBtn);
  popup.appendChild(pinAddBtn);

  bindDelegatedContainer(popup);
  bindDelegatedContainer(popup); // idempotency check (must not double-bind)

  popup.dispatchEvent({ type: "mouseenter", target: card });
  popup.dispatchEvent({ type: "mouseleave", target: card });
  popup.dispatchEvent({ type: "touchstart", target: card });
  popup.dispatchEvent({ type: "click", target: detailBtn, stopPropagation() {} });
  popup.dispatchEvent({ type: "click", target: drawerBtn, stopPropagation() {} });
  popup.dispatchEvent({ type: "click", target: chipBtn, stopPropagation() {} });
  popup.dispatchEvent({ type: "click", target: pinAddBtn, stopPropagation() {} });

  assert.deepEqual(calls, [
    ["highlightHazardGeometry", trickyId],
    ["unhighlightHazardGeometry"],
    ["highlightHazardGeometry", trickyId],
    ["showAlertDetailModal", trickyId],
    ["toggleFacilityDrawer", trickyFacId],
    ["addFlightFilterChip", "callsign", trickyCallsign],
    ["openFacilityModalFromMapPin"]
  ]);
});

test("bindAlertSidebarDelegation preserves stopPropagation for nested buttons and passes exact IDs", () => {
  const trickyId = `nws'id"\\42`;
  const calls = [];
  window.focusAlert = (id) => calls.push(["focusAlert", id]);
  window.focusTropicalSystem = (id, lat, lon) => calls.push(["focusTropicalSystem", id, lat, lon]);

  const container = createStubElement("DIV");
  const card = createStubElement("DIV", { dataset: { action: "focus-alert", alertId: trickyId } });
  const cardTitle = createStubElement("SPAN");
  const detailsBtn = createStubElement("BUTTON", { dataset: { action: "show-alert-detail", alertId: trickyId } });
  const extLink = createStubElement("A", { attrs: { "data-stop-card-click": "1" } });
  card.appendChild(cardTitle);
  card.appendChild(detailsBtn);
  card.appendChild(extLink);
  container.appendChild(card);

  const tropCard = createStubElement("DIV", {
    dataset: { action: "focus-tropical-system", systemId: trickyId, lat: "25.5", lon: "-80.2" }
  });
  container.appendChild(tropCard);

  bindAlertSidebarDelegation(container);

  // Clicking card body invokes focusAlert
  container.dispatchEvent({ type: "click", target: cardTitle, stopPropagation() {} });
  assert.deepEqual(calls, [["focusAlert", trickyId]]);

  // Clicking external link stops propagation and does NOT invoke focusAlert
  let stopped = false;
  container.dispatchEvent({
    type: "click",
    target: extLink,
    stopPropagation() {
      stopped = true;
    }
  });
  assert.equal(stopped, true);
  assert.equal(calls.length, 1);

  // Clicking tropical card invokes focusTropicalSystem with parsed numbers and exact string ID
  container.dispatchEvent({ type: "click", target: tropCard, stopPropagation() {} });
  assert.deepEqual(calls[1], ["focusTropicalSystem", trickyId, 25.5, -80.2]);
});

test("bindGroupTreeDelegation handles click actions and row dragstart with special characters", () => {
  const trickyGroupId = `grp'1"\\`;
  const trickyGroupName = `Team'Marker"\\`;

  const container = createStubElement("DIV");
  const row = createStubElement("DIV", {
    dataset: { groupId: trickyGroupId, dragType: "group", dragId: trickyGroupId, dropGroupId: trickyGroupId }
  });
  const menuBtn = createStubElement("BUTTON", {
    dataset: { action: "open-add-group-modal", groupId: trickyGroupId, groupName: trickyGroupName }
  });
  row.appendChild(menuBtn);
  container.appendChild(row);

  // Stub modal inputs that openAddGroupModal populates
  const modal = createStubElement("DIV");
  const parentIdInput = createStubElement("INPUT");
  const parentBanner = createStubElement("DIV");
  const parentNameEl = createStubElement("SPAN");
  const titleEl = createStubElement("SPAN");
  const groupNameInput = createStubElement("INPUT");
  domRegistry.set("modal-add-group", modal);
  domRegistry.set("add-group-parent-id", parentIdInput);
  domRegistry.set("add-group-parent-banner", parentBanner);
  domRegistry.set("add-group-parent-name", parentNameEl);
  domRegistry.set("add-group-modal-title", titleEl);
  domRegistry.set("add-group-name-input", groupNameInput);

  bindGroupTreeDelegation(container);

  // Click Add Subgroup -> populates hidden parentId input and banner label with exact unescaped values
  container.dispatchEvent({ type: "click", target: menuBtn, stopPropagation() {} });
  assert.equal(parentIdInput.value, trickyGroupId);
  assert.equal(parentNameEl.textContent, trickyGroupName);

  // Outside edit mode, dragstart is blocked
  let preventedOutside = false;
  container.dispatchEvent({
    type: "dragstart",
    target: row,
    clientX: 50,
    preventDefault() {
      preventedOutside = true;
    },
    dataTransfer: {
      setData() {
        throw new Error("should not transfer data outside edit mode");
      },
      effectAllowed: ""
    }
  });
  assert.equal(preventedOutside, true);
  assert.equal(row.classList.contains("dragging"), false);

  // In edit mode, dragstart on row sets dragging class on row (not container) and transfers exact ID
  const prevGroups = state.currentGroups;
  state.currentGroups = [{ id: trickyGroupId, name: trickyGroupName, parentId: null }];
  if (!groupsMod.isGroupEditMode) toggleGroupEditMode();
  try {
    let transferred = null;
    container.dispatchEvent({
      type: "dragstart",
      target: row,
      clientX: 50,
      preventDefault() {},
      dataTransfer: {
        setData(_mime, payload) {
          transferred = JSON.parse(payload);
        },
        effectAllowed: ""
      }
    });
    assert.equal(row.classList.contains("dragging"), true);
    assert.equal(container.classList.contains("dragging"), false);
    assert.deepEqual(transferred, { type: "group", id: trickyGroupId });
  } finally {
    if (groupsMod.isGroupEditMode) toggleGroupEditMode();
    state.currentGroups = prevGroups;
  }
});

test("renderZoneBadgesHtml emits zero inline handlers and delegated hover/copy preserve special chars", () => {
  const trickyCode = `KCAE'1"\\`;
  const trickyFacId = `fac'9"\\`;
  const badgesHtml = renderZoneBadgesHtml({ wfo: trickyCode }, { id: trickyFacId });
  assert.equal((badgesHtml.match(/\bon[a-z]+\s*=/gi) || []).length, 0);

  const tooltip = createStubElement("DIV");
  domRegistry.set("zone-code-tooltip", tooltip);

  const tbody = createStubElement("TBODY");
  const badge = createStubElement("BUTTON", {
    dataset: { action: "zone-code-detail", zoneType: "wfo", zoneCode: trickyCode, facId: trickyFacId }
  });
  tbody.appendChild(badge);
  bindFacilitiesTableDelegation(tbody);

  tbody.dispatchEvent({ type: "mouseover", target: badge, relatedTarget: null });
  assert.equal(tooltip.style.display, "block");
  assert.ok(tooltip.innerHTML.includes("KCAE&#039;1&quot;\\"));

  tbody.dispatchEvent({ type: "mouseout", target: badge, relatedTarget: null });
  assert.equal(tooltip.style.display, "none");

  const body = createStubElement("DIV");
  const copyBtn = createStubElement("BUTTON", {
    dataset: { action: "copy-zone-code", zoneCode: trickyCode }
  });
  body.appendChild(copyBtn);
  bindZoneDetailDelegation(body);
  body.dispatchEvent({ type: "click", target: copyBtn });
  assert.equal(globalThis.navigator.clipboard._copied, trickyCode);
});

test("bindDelegatedContainer handles Leaflet-isolated containers and deduplicates events bubbling to document", () => {
  const calls = [];
  window.selectBasemap = (name) => calls.push(["selectBasemap", name]);
  window.toggleMapAlertType = (prov, key, checked) => calls.push(["toggleMapAlertType", prov, key, checked]);
  window.toggleDockFlyout = (name) => calls.push(["toggleDockFlyout", name]);

  const fakeDoc = createStubElement("DOCUMENT");
  const dock = createStubElement("DIV");
  const row = createStubElement("DIV", { dataset: { clickAction: "toggleDockFlyout", actionArg: "radar" } });
  const switchLabel = createStubElement("LABEL", { dataset: { stopPropagation: "true" } });
  const alertCb = createStubElement("INPUT", {
    dataset: { changeAction: "toggleMapAlertType", actionArg: "nws", actionArg2: "Tornado Warning" },
    checked: true
  });
  switchLabel.appendChild(alertCb);
  row.appendChild(switchLabel);
  dock.appendChild(row);

  const pop = createStubElement("DIV");
  const basemapOpt = createStubElement("DIV", {
    dataset: { clickAction: "selectBasemap", actionArg: "🛰️ Satellite Imagery (ESRI)" }
  });
  pop.appendChild(basemapOpt);

  fakeDoc.appendChild(dock);
  fakeDoc.appendChild(pop);

  initDomEventDelegation(fakeDoc);
  bindDelegatedContainer(dock, fakeDoc);
  bindDelegatedContainer(dock, fakeDoc);
  bindDelegatedContainer(pop, fakeDoc);

  // Simulate Leaflet disableClickPropagation stopping propagation to document
  const basemapClickEvt = { type: "click", target: basemapOpt, stopPropagation() {} };
  pop.dispatchEvent(basemapClickEvt);
  // Even if the same event object also reaches document, WeakSet prevents double dispatch
  fakeDoc.dispatchEvent(basemapClickEvt);

  // Clicking <label data-stop-propagation="true"> inside a row must NOT trigger row's toggleDockFlyout
  const labelClickEvt = { type: "click", target: alertCb, stopPropagation() {} };
  dock.dispatchEvent(labelClickEvt);
  fakeDoc.dispatchEvent(labelClickEvt);

  // Checkbox change bubbles through dock and document -> fires exactly once
  const changeEvt = { type: "change", target: alertCb, stopPropagation() {} };
  dock.dispatchEvent(changeEvt);
  fakeDoc.dispatchEvent(changeEvt);

  assert.deepEqual(calls, [
    ["selectBasemap", "🛰️ Satellite Imagery (ESRI)"],
    ["toggleMapAlertType", "nws", "Tornado Warning", true]
  ]);
});

test("facilities.js, polygons.js, and flights.js contain zero inline on*= HTML event attributes", () => {
  const targets = ["web/src/map/facilities.js", "web/src/map/polygons.js", "web/src/radar/flights.js"];
  const inlineRe =
    /\bon(?:click|change|input|keydown|keyup|focus|blur|submit|mouseover|mouseout|mouseenter|mouseleave)\s*=/i;
  for (const rel of targets) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf-8");
    const matches = src.match(inlineRe);
    assert.equal(matches, null, `Unexpected inline event handler in ${rel}: ${matches?.[0]}`);
  }
});

test("openZoneCodeDetail encodes docUrl and prevents attribute/HTML injection across all zone types", () => {
  const inertPayload = 'cae" data-injected-marker="1"><span class="inert-probe">marker</span>';
  const modal = createStubElement("DIV");
  const body = createStubElement("DIV");
  const catEl = createStubElement("SPAN");
  const iconEl = createStubElement("SPAN");
  const nameEl = createStubElement("SPAN");
  domRegistry.set("modal-zone-detail", modal);
  domRegistry.set("zone-detail-body", body);
  domRegistry.set("zone-detail-category", catEl);
  domRegistry.set("zone-detail-icon", iconEl);
  domRegistry.set("zone-detail-name", nameEl);

  state.currentFacilities = [
    { id: "fac-zone-probe-1", name: "Probe Facility", address: "100 Main St", city: "Columbia" }
  ];

  for (const type of ["wfo", "county", "zone", "fire", "radar"]) {
    body.innerHTML = "";
    openZoneCodeDetail({ stopPropagation() {}, preventDefault() {} }, type, inertPayload, "fac-zone-probe-1");
    assert.ok(
      !body.innerHTML.includes('data-injected-marker="1"'),
      `Expected no injected attribute for zone type ${type}`
    );
    assert.ok(
      !body.innerHTML.includes('<span class="inert-probe">marker</span>'),
      `Expected no injected HTML element for zone type ${type}`
    );
    assert.match(body.innerHTML, /href="https:\/\/[^"]+%22%20data-injected-marker%3D%221%22%3E/);
  }

  // Standard NWS code renders expected NOAA link unchanged
  body.innerHTML = "";
  openZoneCodeDetail({ stopPropagation() {}, preventDefault() {} }, "wfo", "CAE", "fac-zone-probe-1");
  assert.ok(body.innerHTML.includes('href="https://www.weather.gov/cae"'));

  // Empty code omits broken anchor element
  body.innerHTML = "";
  openZoneCodeDetail({ stopPropagation() {}, preventDefault() {} }, "wfo", "   ", "fac-zone-probe-1");
  assert.ok(!body.innerHTML.includes("<a href="));
});

test("POST /api/facilities rejects invalid zone code characters with HTTP 400 and preserves valid/empty codes", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };
  const inertPayload = 'cae" data-injected-marker="1"><span class="inert-probe">marker</span>';

  await storage.put(
    "USER:u_zone_test",
    JSON.stringify({
      uid: "u_zone_test",
      email: "zone-user@example.com",
      name: "Zone Test User",
      role: "user",
      status: "approved"
    })
  );

  const authHeaders = {
    Authorization: "Bearer test:u_zone_test:zone-user@example.com",
    "Content-Type": "application/json"
  };

  for (const field of ["wfo", "countyFips", "zoneUgc", "fireZone", "radarStation"]) {
    const res = await worker.fetch(
      new Request("http://localhost/api/facilities", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          id: `fac-bad-${field}`,
          name: "Probe",
          lat: 34.0007,
          lon: -81.0348,
          [field]: inertPayload
        })
      }),
      env,
      {}
    );
    assert.equal(res.status, 400, `Expected HTTP 400 when ${field} contains quotes/HTML tags`);
    const data = await res.json();
    assert.equal(data.error, "bad_request");
    assert.ok(data.message.includes(field));
  }

  // Standard NWS codes succeed
  const okRes = await worker.fetch(
    new Request("http://localhost/api/facilities", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        id: "fac-valid-codes",
        name: "Columbia HQ",
        lat: 34.0007,
        lon: -81.0348,
        wfo: "CAE",
        countyFips: "SCC079",
        zoneUgc: "SCZ028",
        fireZone: "SCZ028",
        radarStation: "KCAE"
      })
    }),
    env,
    {}
  );
  assert.equal(okRes.status, 200);

  // Empty/omitted zone codes succeed and preserve empty strings
  const emptyRes = await worker.fetch(
    new Request("http://localhost/api/facilities", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        id: "fac-empty-codes",
        name: "Unresolved Site",
        lat: 34.0007,
        lon: -81.0348,
        wfo: "",
        countyFips: ""
      })
    }),
    env,
    {}
  );
  assert.equal(emptyRes.status, 200);
});

test("renderZoneBadgesHtml warns when a location's alert codes are missing or unavailable", () => {
  assert.match(renderZoneBadgesHtml(null, { id: "a", zoneCodesStatus: "pending" }), /Alert codes missing, retrying/);
  const partial = renderZoneBadgesHtml({ wfo: "CAE" }, { id: "a", zoneCodesStatus: "pending" });
  assert.match(partial, /Alert codes missing/);
  assert.match(partial, /WFO CAE · 1 code/);
  assert.match(renderZoneBadgesHtml(null, { id: "a", zoneCodesStatus: "unavailable" }), /No NWS codes here/);
  assert.doesNotMatch(renderZoneBadgesHtml({ wfo: "CAE" }, { id: "a", zoneCodesStatus: "ok" }), /missing/);
});

test("renderZoneBadgesHtml renders one compact neutral summary trigger and toggles anchored zone popover", () => {
  const html = renderZoneBadgesHtml(
    { wfo: "CAE", county: "SCC079", zone: "SCZ028", fire: "SCZ028", radar: "KCAE" },
    { id: "FAC-001", name: "Columbia Logistics HQ" }
  );
  assert.match(html, /class="zone-summary-trigger"/);
  assert.match(html, /WFO CAE · 5 codes/);
  assert.match(html, /data-action="toggle-zone-popover"/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /zone-badge wfo|zone-badge county|zone-badge zone|zone-badge fire|zone-badge radar/);

  const popover = createStubElement("DIV");
  popover.id = "zone-codes-popover";
  popover.hidden = true;
  domRegistry.set("zone-codes-popover", popover);

  const tbody = createStubElement("TBODY");
  const trigger = createStubElement("BUTTON", {
    dataset: {
      action: "toggle-zone-popover",
      facId: "FAC-001",
      facName: "Columbia Logistics HQ",
      wfo: "CAE",
      county: "SCC079",
      zone: "SCZ028",
      fire: "SCZ028",
      radar: "KCAE"
    }
  });
  tbody.appendChild(trigger);
  bindFacilitiesTableDelegation(tbody);

  // Activate trigger -> opens popover with all 5 codes and NWS links
  tbody.dispatchEvent({ type: "click", target: trigger, stopPropagation() {} });
  assert.equal(popover.hidden, false);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.match(popover.innerHTML, /NWS Codes · Columbia Logistics HQ/);
  assert.match(popover.innerHTML, /SCC079/);
  assert.match(popover.innerHTML, /SCZ028/);
  assert.match(popover.innerHTML, /KCAE/);
  assert.match(popover.innerHTML, /https:\/\/www\.weather\.gov\/cae/);

  // Delegated copy button inside popover copies code
  const copyBtn = createStubElement("BUTTON", {
    dataset: { action: "copy-zone-code", zoneCode: "SCC079" }
  });
  popover.appendChild(copyBtn);
  popover.dispatchEvent({ type: "click", target: copyBtn, stopPropagation() {} });
  assert.equal(globalThis.navigator.clipboard._copied, "SCC079");

  // Re-activating same trigger closes popover
  tbody.dispatchEvent({ type: "click", target: trigger, stopPropagation() {} });
  assert.equal(popover.hidden, true);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");

  // Re-open and close via closeZoneCodesPopover
  tbody.dispatchEvent({ type: "click", target: trigger, stopPropagation() {} });
  assert.equal(popover.hidden, false);
  closeZoneCodesPopover({ restoreFocus: false });
  assert.equal(popover.hidden, true);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
});
