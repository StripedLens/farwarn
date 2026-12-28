// web/tests/alert_telemetry_parity.test.js
// Tests for unified alert clarity and telemetry parity across the Web Command Center:
// - Timezone-aware formatters & human-readable telemetry labels
// - Collapsible Recent All-Clear Resolutions panel & diagnostic log preservation
// - Alert Detail modal tornado verification badge, stale-feed banner, telemetry chips, and Copy SitRep
// - SitRep email calendar date + timezone + verification/stale caveats
// - Map alert & facility popups tornado/stale badges and timezone-aware expiration

import test from "node:test";
import assert from "node:assert/strict";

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
      if (c) this._set.delete(c);
    });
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
    this.innerHTML = "";
    this.innerText = "";
    this.textContent = "";
    this.value = "";
    this.disabled = false;
  }
  get firstElementChild() {
    return this.children[0] || null;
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
  addEventListener() {}
  removeEventListener() {}
  focus() {}
  querySelectorAll() {
    return [];
  }
  querySelector() {
    return null;
  }
  closest() {
    return null;
  }
  contains(node) {
    return node === this || this.children.includes(node);
  }
  insertBefore(node) {
    this.children.push(node);
    node.parentNode = this;
    return node;
  }
  appendChild(node) {
    this.children.push(node);
    node.parentNode = this;
    return node;
  }
  removeChild(node) {
    const idx = this.children.indexOf(node);
    if (idx >= 0) this.children.splice(idx, 1);
    return node;
  }
  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
}

function setupMockDom() {
  const byId = new Map();
  const ids = [
    "alert-list",
    "recent-resolutions-section",
    "feed-status-bar",
    "modal-alert-detail",
    "alert-detail-title",
    "alert-detail-content",
    "modal-sitrep",
    "sitrep-recipient-input",
    "sitrep-notes-input",
    "btn-submit-sitrep",
    "count-all-threats",
    "count-inland-threats",
    "count-marine-threats",
    "mobile-alert-count",
    "toast-container",
    "diag-log-list",
    "diag-log-count"
  ];
  for (const id of ids) {
    byId.set(id, new MockElement("div", id));
  }

  const body = new MockElement("body");
  globalThis.document = {
    body,
    activeElement: null,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new MockElement(tag),
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.window = {
    location: { origin: "https://mission-control.example" },
    addEventListener: () => {},
    removeEventListener: () => {},
    _loggedResolutionIds: new Set()
  };
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {}
  };
  return byId;
}

const dom = setupMockDom();

const { getLocalTimeZoneAbbr, formatTimeWithZone, formatDateTimeWithZone, formatAbbreviatedTimeWindow } = await import(
  "../src/core/utils.js"
);
const { formatTelemetryLabel } = await import("../src/alerts/telemetry.js");
const { state } = await import("../src/core/state.js");
const {
  loadActiveAlerts,
  resetAlertRenderState,
  resetAlertsEtag,
  renderRecentResolutions,
  toggleRecentResolutions,
  showAlertDetailModal,
  copyAlertSitRep,
  submitSitRepEmail
} = await import("../src/alerts/alerts.js");
const { buildMultiAlertPopupHtml } = await import("../src/map/polygons.js");

const SAMPLE_VERIFIED_TORNADO = {
  id: "urn:oid:tor-verified-1",
  source: "nws",
  event: "Tornado Warning",
  severity: "Extreme",
  certainty: "Observed",
  urgency: "Immediate",
  headline: "Tornado Warning issued for Dallas County until 4:15 PM",
  areaDesc: "Dallas County, TX",
  description: "A confirmed large and extremely dangerous tornado was located over downtown Dallas.",
  instruction: "TAKE COVER NOW! Move to an interior room on the lowest floor.",
  effective: "2026-06-15T20:45:00.000Z",
  expires: "2026-06-15T21:15:00.000Z",
  affectedFacilityIds: ["fac-dallas-1"],
  isBasinWide: false,
  feedStale: true,
  feedUnreachableMins: 12,
  telemetry: {
    tornadoClassification: "Verified",
    tornadoDetection: "OBSERVED",
    tornadoVerified: true,
    damageThreat: "CONSIDERABLE",
    maxHailSize: '2.75"',
    hailLabel: "Baseball Size",
    maxWindGust: "80 mph",
    vtec: "/O.NEW.KFWD.TO.W.0042/"
  }
};

test("timezone helpers and telemetry labels format unambiguously without raw camelCase", () => {
  const sampleDate = new Date("2026-06-15T21:15:00.000Z");
  const tz = getLocalTimeZoneAbbr(sampleDate);
  assert.ok(tz.length >= 2, `Expected non-empty timezone abbreviation, got "${tz}"`);

  const shortTime = formatTimeWithZone(sampleDate);
  assert.ok(shortTime.includes(tz), `Expected "${shortTime}" to include timezone "${tz}"`);

  const fullDateTime = formatDateTimeWithZone(sampleDate);
  assert.ok(fullDateTime.includes(tz), `Expected "${fullDateTime}" to include timezone "${tz}"`);
  assert.match(fullDateTime, /\b2026\b|Jun/i, `Expected calendar date in "${fullDateTime}"`);

  const windowLabel = formatAbbreviatedTimeWindow({
    effective: "2026-06-15T20:45:00.000Z",
    expires: "2026-06-15T21:15:00.000Z"
  });
  assert.ok(windowLabel.includes(tz), `Expected "${windowLabel}" to include timezone "${tz}"`);

  assert.equal(formatTelemetryLabel("maxHailSize"), "Max Hail Size");
  assert.equal(formatTelemetryLabel("maxWindGust"), "Max Wind Gust");
  assert.equal(formatTelemetryLabel("tornadoClassification"), "Tornado Status");
  assert.equal(formatTelemetryLabel("tornadoDetection"), "Tornado Detection");
  assert.equal(formatTelemetryLabel("damageThreat"), "Damage Threat");
  assert.equal(formatTelemetryLabel("vtec"), "VTEC Code");
  assert.equal(formatTelemetryLabel("customMetricKey"), "Custom Metric Key");
});

test("loadActiveAlerts renders collapsible Recent All-Clear Resolutions and preserves diagnostic logs", async () => {
  resetAlertRenderState();
  resetAlertsEtag();
  window._loggedResolutionIds = new Set();
  state.currentFacilities = [{ id: "fac-dallas-1", name: "Dallas South Logistics Hub" }];
  state.currentAlerts = [];
  state.currentRecentResolutions = [];
  state.recentResolutionsExpanded = true;

  const originalFetch = globalThis.fetch;
  const now = Date.now();
  const payload = {
    alerts: [],
    tropicalStorms: [],
    feedStatus: { feeds: { nws: { ok: true } } },
    recentResolutions: [
      {
        id: "res-1",
        event: "Severe Thunderstorm Warning",
        areaDesc: "Tarrant County, TX",
        resolutionType: "cancelled",
        resolvedAt: now - 5 * 60 * 1000,
        affectedFacilityIds: ["fac-dallas-1"]
      },
      {
        id: "res-2",
        event: "Flash Flood Warning",
        areaDesc: "Collin County, TX",
        resolutionType: "expired",
        resolvedAt: now - 15 * 60 * 1000,
        affectedFacilityIds: []
      }
    ]
  };

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => '"etag-res-1"' },
    json: async () => payload
  });

  try {
    await loadActiveAlerts();

    const section = dom.get("recent-resolutions-section");
    assert.equal(section.style.display, "block");
    assert.match(section.innerHTML, /Recent All-Clear Resolutions \(2\)/);
    assert.match(section.innerHTML, /Severe Thunderstorm Warning/);
    assert.match(section.innerHTML, /Cancelled Early by Issuing Agency/);
    assert.match(section.innerHTML, /Dallas South Logistics Hub/);
    assert.match(section.innerHTML, /Flash Flood Warning/);
    assert.match(section.innerHTML, /Scheduled Expiration/);
    assert.match(section.innerHTML, /Ended /);
    assert.ok(!section.innerHTML.includes("onclick="), "Must not emit inline onclick handlers");

    // Verify diagnostic logging was preserved
    assert.equal(window._loggedResolutionIds.size, 2);

    // Toggle collapse
    toggleRecentResolutions();
    assert.equal(state.recentResolutionsExpanded, false);
    assert.match(section.innerHTML, /aria-expanded="false"/);
    assert.ok(!section.innerHTML.includes("resolution-list"), "Collapsed resolutions list should be hidden");

    // Toggle expand back
    toggleRecentResolutions();
    assert.equal(state.recentResolutionsExpanded, true);
    assert.match(section.innerHTML, /resolution-list/);

    // Empty resolutions hides section
    renderRecentResolutions([]);
    assert.equal(section.style.display, "none");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("showAlertDetailModal renders tornado verification badge, stale banner, human-readable telemetry, and Copy SitRep without Acknowledge", async () => {
  state.currentFacilities = [{ id: "fac-dallas-1", name: "Dallas South Logistics Hub" }];
  state.currentAlerts = [SAMPLE_VERIFIED_TORNADO];

  showAlertDetailModal(SAMPLE_VERIFIED_TORNADO.id);

  const html = dom.get("alert-detail-content").innerHTML;
  const tz = getLocalTimeZoneAbbr(new Date(SAMPLE_VERIFIED_TORNADO.expires));

  assert.match(html, /VERIFIED: SPOTTED ON GROUND/);
  assert.match(html, /Cached Feed · 12m offline/);
  assert.match(html, /Max Hail/);
  assert.match(html, /2\.75&quot; \(Baseball Size\)/);
  assert.match(html, /Max Wind/);
  assert.match(html, /80 mph/);
  assert.match(html, /1 Impacted Facility/);
  assert.match(html, /Tornado Status/);
  assert.match(html, /VTEC/);
  assert.ok(!html.includes("maxHailSize"), "Must not expose raw camelCase maxHailSize label");
  assert.ok(!html.includes("tornadoClassification"), "Must not expose raw camelCase tornadoClassification label");
  assert.ok(!html.includes("tornadoVerified"), "Duplicate tornadoVerified flag should be omitted");
  assert.ok(html.includes(tz), `Expected detail modal timestamps to include timezone "${tz}"`);
  assert.match(html, /data-click-action="copyAlertSitRep"/);
  assert.ok(!/acknowledge/i.test(html), "Must never render an Acknowledge button");

  // Verify copyAlertSitRep builds complete SitRep with calendar dates, timezone, verification & stale caveat
  let copiedText = "";
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: {
        writeText: async (txt) => {
          copiedText = txt;
        }
      }
    }
  });
  const sitRep = await copyAlertSitRep(SAMPLE_VERIFIED_TORNADO.id);
  assert.equal(copiedText, sitRep);
  assert.match(sitRep, /Tornado Verification: VERIFIED: SPOTTED ON GROUND/);
  assert.match(sitRep, /Feed Status: Cached \(12m offline\)/);
  assert.match(sitRep, /Max Hail: 2\.75" \(Baseball Size\)/);
  assert.match(sitRep, /Max Wind: 80 mph/);
  assert.ok(sitRep.includes(tz), "SitRep must include local timezone abbreviation");
  assert.match(sitRep, /\b2026\b|Jun/i, "SitRep must include calendar date");
});

test("submitSitRepEmail includes calendar dates, timezone abbreviations, tornado verification, and stale caveat", async () => {
  state.currentFacilities = [{ id: "fac-dallas-1", name: "Dallas South Logistics Hub" }];
  state.currentAlerts = [SAMPLE_VERIFIED_TORNADO];
  dom.get("sitrep-recipient-input").value = "ops@example.com";
  dom.get("sitrep-notes-input").value = "Shelter in place active.";

  let sentBody = null;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    sentBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => ({ success: true })
    };
  };

  try {
    await submitSitRepEmail();
    assert.ok(sentBody, "Expected /api/email/send to be called");
    const tz = getLocalTimeZoneAbbr(new Date(SAMPLE_VERIFIED_TORNADO.expires));
    assert.ok(sentBody.text.includes(tz), "SitRep email text must include timezone");
    assert.match(sentBody.text, /VERIFIED: SPOTTED ON GROUND/);
    assert.match(sentBody.text, /Cached \(12m offline\)/);
    assert.match(sentBody.text, /Expires:.*(2026|Jun)/i, "SitRep email Expires must include calendar date");
    assert.match(sentBody.html, /VERIFIED: SPOTTED ON GROUND/);
    assert.match(sentBody.html, /Cached Feed \(12m offline\)/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("buildMultiAlertPopupHtml includes tornado verification badge, stale badge, and timezone-formatted expiry", () => {
  const html = buildMultiAlertPopupHtml(
    {
      facilities: [],
      alerts: [SAMPLE_VERIFIED_TORNADO],
      pastTornadoes: [],
      disturbances: [],
      storms: []
    },
    { lat: 32.78, lng: -96.8 }
  );
  const tz = getLocalTimeZoneAbbr(new Date(SAMPLE_VERIFIED_TORNADO.expires));

  assert.match(html, /Verified: Spotted on Ground/);
  assert.match(html, /Cached \(12m offline\)/);
  assert.ok(html.includes(tz), `Expected map popup expiration to include timezone "${tz}"`);
  assert.match(html, /Hail: 2\.75&quot; \(Baseball Size\)/);
  assert.match(html, /Wind: 80 mph/);
  assert.ok(!/acknowledge/i.test(html), "Map popup must never render an Acknowledge button");
});
