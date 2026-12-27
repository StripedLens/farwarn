// web/tests/sidebar_triage_modal_telemetry.test.js
// Unit and integration tests for sidebar triage controls, severity-first sorting,
// readable modal telemetry formatting, related articles, technical reference disclosure,
// and clickable impacted facility chips.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

class MockClassList {
  constructor(initial = "") {
    this._set = new Set(String(initial).split(/\s+/).filter(Boolean));
  }
  add(...cls) {
    cls.forEach((c) => {
      if (c) this._set.add(c);
    });
  }
  remove(...cls) {
    cls.forEach((c) => {
      this._set.delete(c);
    });
  }
  toggle(c, force) {
    if (force === undefined) {
      if (this._set.has(c)) this._set.delete(c);
      else this._set.add(c);
      return this._set.has(c);
    }
    if (force) this._set.add(c);
    else this._set.delete(c);
    return force;
  }
  contains(c) {
    return this._set.has(c);
  }
}

class MockElement {
  constructor(tagName = "div", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this.classList = new MockClassList();
    this.value = "";
    this._innerHTML = "";
    this._textContent = "";
    this._innerText = "";
    this._focused = false;
  }

  get firstElementChild() {
    return this.children[0] || null;
  }
  get nextElementSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.children.indexOf(this);
    return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null;
  }
  get textContent() {
    return this._textContent;
  }
  set textContent(v) {
    this._textContent = String(v);
  }
  get innerText() {
    return this._innerText;
  }
  set innerText(v) {
    this._innerText = String(v);
  }
  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(html) {
    this._innerHTML = String(html);
    this.children = [];
    const trimmed = this._innerHTML.trim();
    if (trimmed.startsWith("<")) {
      const child = new MockElement("div");
      child._innerHTML = trimmed;
      child._textContent = trimmed
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const headerSpan = trimmed.match(/^<div class="sidebar-category-header[^"]*"><span>([\s\S]*?)<\/span><\/div>$/i);
      if (headerSpan) {
        const sp = new MockElement("span");
        sp._textContent = headerSpan[1];
        sp.parentNode = child;
        child.children.push(sp);
      }
      child.parentNode = this;
      this.children.push(child);
    }
  }

  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === "data-card-key") this.dataset.cardKey = String(v);
    if (k === "data-card-sig") this.dataset.cardSig = String(v);
  }
  getAttribute(k) {
    return this.attributes.get(k) ?? null;
  }
  focus() {
    this._focused = true;
  }
  addEventListener() {}
  removeEventListener() {}
  querySelectorAll() {
    return [];
  }
  querySelector() {
    return null;
  }

  insertBefore(node, refNode) {
    if (node.parentNode) {
      const oldIdx = node.parentNode.children.indexOf(node);
      if (oldIdx !== -1) node.parentNode.children.splice(oldIdx, 1);
    }
    node.parentNode = this;
    if (!refNode) {
      this.children.push(node);
      return node;
    }
    const idx = this.children.indexOf(refNode);
    if (idx === -1) this.children.push(node);
    else this.children.splice(idx, 0, node);
    return node;
  }

  replaceChild(newNode, oldNode) {
    const idx = this.children.indexOf(oldNode);
    if (idx === -1) throw new Error("replaceChild target not found");
    oldNode.parentNode = null;
    newNode.parentNode = this;
    this.children[idx] = newNode;
    return oldNode;
  }

  removeChild(node) {
    const idx = this.children.indexOf(node);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      node.parentNode = null;
    }
    return node;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
}

const domById = new Map();
let severityChipNodes = [];

function setupMockDom() {
  domById.clear();
  for (const id of [
    "alert-list",
    "count-all-threats",
    "count-inland-threats",
    "count-marine-threats",
    "mobile-alert-count",
    "alert-search-input",
    "alert-search-clear",
    "alert-facility-filter",
    "alert-filter-summary",
    "modal-alert-detail",
    "alert-detail-title",
    "alert-detail-content"
  ]) {
    const tag = id === "alert-search-input" ? "input" : id === "alert-facility-filter" ? "select" : "div";
    const el = new MockElement(tag, id);
    if (id === "alert-facility-filter") el.value = "all";
    domById.set(id, el);
  }

  severityChipNodes = ["all", "extreme", "severe", "moderate", "minor"].map((sev) => {
    const btn = new MockElement("button");
    btn.dataset.severity = sev;
    btn.dataset.actionArg = sev;
    if (sev === "all") btn.classList.add("active");
    return btn;
  });

  const bodyEl = new MockElement("body");
  globalThis.document = {
    body: bodyEl,
    activeElement: null,
    getElementById: (id) => domById.get(id) || null,
    createElement: (tag) => new MockElement(tag),
    querySelectorAll: (sel) => {
      if (sel.includes(".severity-chip")) return severityChipNodes;
      return [];
    },
    addEventListener() {},
    removeEventListener() {}
  };
  globalThis.window = {
    innerWidth: 1440,
    location: { origin: "http://localhost:3000" },
    addEventListener() {},
    removeEventListener() {}
  };
}

setupMockDom();

const { state } = await import("../src/core/state.js");
const {
  sortAlertsBySeverity,
  renderAlertSidebar,
  setAlertSearchQuery,
  clearAlertSearch,
  setAlertSeverityFilter,
  setAlertFacilityFilter,
  resetAlertFilters,
  showAlertDetailModal,
  focusFacilityFromDetailModal,
  resetAlertRenderState
} = await import("../src/alerts/alerts.js");
const { ALERT_TIERS, ALERT_TIER_ORDER, getAlertTierInfo, resolveAlertTier } = await import(
  "../src/core/alert_tiers.js"
);
const { formatTelemetryLabel, formatTelemetryValue, partitionAlertTelemetry, renderTelemetrySectionsHtml } =
  await import("../src/alerts/telemetry.js");

function resetTestState() {
  setupMockDom();
  resetAlertRenderState();
  state.currentAlerts = [];
  state.currentTropicalStorms = [];
  state.currentFacilities = [
    { id: "fac-gvl", name: "Greenville HQ", lat: 34.8526, lon: -82.394 },
    { id: "fac-spb", name: "Spartanburg Hub", lat: 34.9496, lon: -81.932 },
    { id: "fac-chs", name: "Charleston Port", lat: 32.7765, lon: -79.9311 }
  ];
  state.currentFeedStatus = null;
  state.activeAlertScope = "all";
  state.alertSearchQuery = "";
  state.alertSeverityFilter = "all";
  state.alertFacilityFilter = "all";
  state.sessionDisabledAlertTypes = {};
  state.mapInstance = null;
}

test("sortAlertsBySeverity orders Extreme > Severe > Moderate > Minor > Unknown with newest effective first", () => {
  const unsorted = [
    { id: "m1", severity: "Minor", effective: "2026-12-25T16:00:00Z" },
    { id: "u1", severity: "Unknown", effective: "2026-12-25T18:00:00Z" },
    { id: "s-old", severity: "Severe", effective: "2026-12-25T12:00:00Z" },
    { id: "e-old", severity: "Extreme", effective: "2026-12-25T13:00:00Z" },
    { id: "mod1", severity: "Moderate", effective: "2026-12-25T15:00:00Z" },
    { id: "s-new", severity: "Severe", effective: "2026-12-25T17:00:00Z" },
    { id: "e-new", severity: "Extreme", effective: "2026-12-25T19:00:00Z" }
  ];

  const sorted = sortAlertsBySeverity(unsorted);
  assert.deepEqual(
    sorted.map((a) => a.id),
    ["e-new", "e-old", "s-new", "s-old", "mod1", "m1", "u1"]
  );
});

test("renderAlertSidebar sorts inland & marine alerts severity-first and filters by search, severity, and facility", () => {
  resetTestState();
  state.currentAlerts = [
    {
      id: "a-minor",
      source: "nws",
      event: "Wind Advisory",
      headline: "Gusty winds expected",
      areaDesc: "Spartanburg County, SC",
      severity: "Minor",
      effective: "2026-12-25T14:00:00Z",
      affectedFacilityIds: ["fac-spb"]
    },
    {
      id: "a-extreme",
      source: "nws",
      event: "Tornado Warning",
      headline: "Tornado warning for Greenville",
      areaDesc: "Greenville County, SC",
      severity: "Extreme",
      effective: "2026-12-25T15:00:00Z",
      affectedFacilityIds: ["fac-gvl"]
    },
    {
      id: "a-severe-gdelt",
      source: "gdelt",
      event: "Local News: Substation Outage",
      headline: "Power outage near Greenville HQ",
      areaDesc: "Greenville, Mauldin, SC",
      severity: "Severe",
      effective: "2026-12-25T15:30:00Z",
      affectedFacilityIds: ["fac-gvl", "fac-spb"]
    },
    {
      id: "a-marine-mod",
      source: "tsunami_gov",
      event: "Tsunami Advisory",
      headline: "Coastal surge possible",
      areaDesc: "Charleston Coast",
      severity: "Moderate",
      effective: "2026-12-25T12:00:00Z",
      affectedFacilityIds: ["fac-chs"]
    },
    {
      id: "a-marine-ext",
      source: "tsunami_gov",
      event: "Tsunami Warning",
      headline: "Immediate coastal warning",
      areaDesc: "Charleston Coast",
      severity: "Extreme",
      effective: "2026-12-25T13:00:00Z",
      affectedFacilityIds: ["fac-chs"]
    }
  ];

  renderAlertSidebar(state.currentAlerts);
  const listEl = document.getElementById("alert-list");
  const keys = listEl.children.map((c) => c.dataset.cardKey);

  // Inland sorted: Extreme -> Severe -> Minor; Marine sorted: Extreme -> Moderate
  assert.deepEqual(keys, [
    "__header_inland__",
    "alert:a-extreme",
    "alert:a-severe-gdelt",
    "alert:a-minor",
    "__header_marine__",
    "marine:a-marine-ext",
    "marine:a-marine-mod"
  ]);

  // Cards display unified operational tier labels (CRITICAL, URGENT, STANDARD, NOTICE)
  assert.match(listEl.children[1].innerHTML, /class="alert-tier-label extreme">CRITICAL</);
  assert.match(listEl.children[2].innerHTML, /class="alert-tier-label severe">URGENT</);
  assert.match(listEl.children[3].innerHTML, /class="alert-tier-label minor">NOTICE</);
  assert.match(listEl.children[5].innerHTML, /class="alert-tier-label extreme">CRITICAL</);
  assert.match(listEl.children[6].innerHTML, /class="alert-tier-label moderate">STANDARD</);

  // Facility dropdown populated from tracked facilities with active alerts
  const facSelect = document.getElementById("alert-facility-filter");
  assert.match(facSelect.innerHTML, /All Tracked Facilities \(3\)/);
  assert.match(facSelect.innerHTML, /Greenville HQ \(2\)/);
  assert.match(facSelect.innerHTML, /Spartanburg Hub \(2\)/);
  assert.match(facSelect.innerHTML, /Charleston Port \(2\)/);

  // Filter by search query matching facility name
  setAlertSearchQuery("Charleston Port");
  assert.deepEqual(
    listEl.children.map((c) => c.dataset.cardKey),
    ["__header_marine__", "marine:a-marine-ext", "marine:a-marine-mod"]
  );
  assert.equal(document.getElementById("alert-filter-summary").textContent, "Showing 2 of 5");
  assert.equal(document.getElementById("alert-search-clear").style.display, "inline-flex");

  // Clear search restores all alerts and focuses input
  clearAlertSearch();
  assert.equal(state.alertSearchQuery, "");
  assert.equal(document.getElementById("alert-search-input")._focused, true);
  assert.equal(document.getElementById("alert-filter-summary").style.display, "none");

  // Combine severity chip + facility filter
  setAlertSeverityFilter("severe");
  setAlertFacilityFilter("fac-spb");
  assert.deepEqual(
    listEl.children.map((c) => c.dataset.cardKey),
    ["__header_inland__", "alert:a-severe-gdelt"]
  );
  assert.equal(document.getElementById("alert-filter-summary").textContent, "Showing 1 of 5");

  // Live poll refresh preserves active filters without replacing search/select nodes
  const searchElRef = document.getElementById("alert-search-input");
  const selectElRef = document.getElementById("alert-facility-filter");
  renderAlertSidebar(state.currentAlerts);
  assert.strictEqual(document.getElementById("alert-search-input"), searchElRef);
  assert.strictEqual(document.getElementById("alert-facility-filter"), selectElRef);
  assert.equal(state.alertSeverityFilter, "severe");
  assert.equal(state.alertFacilityFilter, "fac-spb");

  // Filter combination yielding 0 results renders Reset Filters empty state
  setAlertSearchQuery("nonexistent-hazard-xyz");
  assert.deepEqual(
    listEl.children.map((c) => c.dataset.cardKey),
    ["__empty_filtered__"]
  );
  assert.match(listEl.children[0].innerHTML, /Reset Filters/);
  assert.match(listEl.children[0].innerHTML, /data-click-action="resetAlertFilters"/);

  // Clicking Reset Filters restores all active alerts
  resetAlertFilters();
  assert.equal(state.alertSearchQuery, "");
  assert.equal(state.alertSeverityFilter, "all");
  assert.equal(state.alertFacilityFilter, "all");
  assert.equal(listEl.children.length, 7);
});

test("telemetry formatter maps NWS/WPC/GDELT/Tsunami keys, hides nulls, formats booleans/timestamps, and tucks internal codes", () => {
  assert.equal(formatTelemetryLabel("maxHailSize"), "Max Hail Size");
  assert.equal(formatTelemetryLabel("tornadoClassification"), "Tornado Status");
  assert.equal(formatTelemetryLabel("flashFloodProbability"), "Flash Flood Probability");
  assert.equal(formatTelemetryValue("tornadoVerified", true)?.text, "Yes");
  assert.equal(formatTelemetryValue("tornadoVerified", false)?.text, "No");
  assert.equal(formatTelemetryValue("distanceMiles", 1.4)?.text, "1.4 miles");
  assert.equal(formatTelemetryValue("validTime", null), null);
  assert.equal(formatTelemetryValue("issueTime", ""), null);

  const nwsTelemetry = {
    maxHailSize: '1.75"',
    hailLabel: "Golf Ball",
    hailThreat: "RADAR INDICATED",
    tornadoClassification: "Verified",
    tornadoVerified: true,
    vtec: "/O.NEW.KGSP.TO.W.0012.261225T1900Z-261225T2030Z/",
    productId: "202612251900-KGSP-WFUS52-TORGSP",
    awipsId: "TORGSP",
    damageThreat: null
  };

  const parted = partitionAlertTelemetry(nwsTelemetry);
  assert.ok(parted.primary.some((p) => p.label === "Max Hail Size" && p.text === '1.75"'));
  assert.ok(parted.primary.some((p) => p.label === "Tornado Status" && p.text === "Verified"));
  assert.ok(parted.primary.some((p) => p.label === "Tornado Verified" && p.text === "Yes"));
  assert.ok(!parted.primary.some((p) => p.key === "damageThreat" || p.key === "vtec" || p.key === "productId"));
  assert.deepEqual(
    parted.technical.map((t) => t.key),
    ["vtec", "productId", "awipsId"]
  );

  const html = renderTelemetrySectionsHtml(nwsTelemetry);
  assert.match(html, /Max Hail Size/);
  assert.match(html, /Tornado Status/);
  assert.match(html, /<details class="alert-detail-tech-ref">/);
  assert.doesNotMatch(html, /<details[^>]*\bopen\b/);
  assert.match(html, /Technical Reference \(3 internal fields\)/);
  assert.doesNotMatch(html, /\[object Object\]/);
});

test("showAlertDetailModal renders GDELT relatedArticles safely with zero [object Object] and clickable facility chips", () => {
  resetTestState();
  const gdeltAlert = {
    id: "gdelt-substation",
    source: "gdelt",
    event: "Local News: Substation Outage",
    severity: "Severe",
    certainty: "Observed",
    urgency: "Immediate",
    areaDesc: "Greenville, Mauldin, SC",
    headline: "[Greenville News] Substation outage reported",
    effective: "2026-12-25T14:15:00Z",
    expires: "2026-12-25T20:00:00Z",
    affectedFacilityIds: ["fac-gvl", "fac-spb"],
    telemetry: {
      articleUrl: "https://greenvillenews.example/story/substation-fault",
      domain: "Greenville News",
      pubTime: "2026-12-25T14:15:00Z",
      matchedKeyword: "Power Outage",
      matchedLocations: ["Greenville", "Mauldin"],
      distanceMiles: 1.4,
      matchMethod: "local_news_rss",
      relatedArticles: [
        {
          title: "Duke Energy Crews Responding to Laurens Rd Substation Fault",
          publisher: "Greenville News",
          url: "https://greenvillenews.example/story/substation-fault"
        },
        {
          title: "Traffic Signals Affected Along I-385 Corridor",
          publisher: "WYFF 4 Upstate",
          url: "https://wyff4.example/article/i385-signals"
        },
        {
          title: "Unsafe Protocol Injection Attempt",
          publisher: "Bad Actor",
          url: "javascript:alert(1)"
        }
      ]
    }
  };
  state.currentAlerts = [gdeltAlert];

  showAlertDetailModal("gdelt-substation");
  const contentHtml = document.getElementById("alert-detail-content").innerHTML;

  assert.doesNotMatch(contentHtml, /\[object Object\]/);
  assert.match(contentHtml, /class="alert-tier-label severe">URGENT</);
  assert.match(contentHtml, /CAP Severity: <strong>Severe<\/strong>/);
  assert.match(contentHtml, /Related Articles \(3\)/);
  assert.match(contentHtml, /https:\/\/greenvillenews\.example\/story\/substation-fault/);
  assert.match(contentHtml, /WYFF 4 Upstate/);
  assert.doesNotMatch(contentHtml, /javascript:alert/);
  assert.match(contentHtml, /Technical Reference \(1 internal field\)/);
  assert.match(contentHtml, /local_news_rss/);
  assert.match(contentHtml, /Greenville, Mauldin/);

  // Clickable impacted facility chips
  assert.match(contentHtml, /data-click-action="focusFacilityFromDetailModal" data-action-arg="fac-gvl"/);
  assert.match(contentHtml, /data-click-action="focusFacilityFromDetailModal" data-action-arg="fac-spb"/);
  assert.match(contentHtml, /Greenville HQ/);
  assert.match(contentHtml, /Spartanburg Hub/);

  // Clicking facility chip closes modal and pans map to facility coordinates
  let setViewArgs = null;
  state.mapInstance = {
    setView: (...args) => {
      setViewArgs = args;
    }
  };

  focusFacilityFromDetailModal("fac-gvl");
  assert.equal(document.getElementById("modal-alert-detail").style.display, "none");
  assert.deepEqual(setViewArgs, [[34.8526, -82.394], 15, { animate: true }]);
});

test("shared alert tier taxonomy maps CAP severities to unified operational labels and matches web/index.html filter chips", () => {
  assert.deepEqual([...ALERT_TIER_ORDER], ["critical", "urgent", "standard", "subtle"]);
  assert.equal(ALERT_TIERS.critical.label, "Critical");
  assert.equal(ALERT_TIERS.urgent.label, "Urgent");
  assert.equal(ALERT_TIERS.standard.label, "Standard");
  assert.equal(ALERT_TIERS.subtle.label, "Notice");

  assert.deepEqual(getAlertTierInfo("Extreme"), {
    tier: "CRITICAL",
    cls: "extreme",
    label: "Critical",
    key: "critical"
  });
  assert.deepEqual(getAlertTierInfo("Severe"), { tier: "URGENT", cls: "severe", label: "Urgent", key: "urgent" });
  assert.deepEqual(getAlertTierInfo("Moderate"), {
    tier: "STANDARD",
    cls: "moderate",
    label: "Standard",
    key: "standard"
  });
  assert.deepEqual(getAlertTierInfo("Minor"), { tier: "NOTICE", cls: "minor", label: "Notice", key: "subtle" });
  assert.deepEqual(getAlertTierInfo(""), { tier: "STANDARD", cls: "moderate", label: "Standard", key: "standard" });
  assert.deepEqual(getAlertTierInfo("Unknown"), { tier: "NOTICE", cls: "minor", label: "Notice", key: "subtle" });
  assert.equal(resolveAlertTier(""), null);
  assert.equal(resolveAlertTier("Unknown"), null);

  const html = fs.readFileSync(path.join(REPO_ROOT, "web", "index.html"), "utf8");
  assert.match(html, /data-severity="all"[^>]*aria-pressed="true"[^>]*>All<\/button>/);
  assert.match(html, /data-severity="extreme"[^>]*aria-pressed="false"[^>]*>Critical<\/button>/);
  assert.match(html, /data-severity="severe"[^>]*aria-pressed="false"[^>]*>Urgent<\/button>/);
  assert.match(html, /data-severity="moderate"[^>]*aria-pressed="false"[^>]*>Standard<\/button>/);
  assert.match(html, /data-severity="minor"[^>]*aria-pressed="false"[^>]*>Notice<\/button>/);
});
