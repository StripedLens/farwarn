// web/tests/settings_4screen.test.js
// Unit tests for Unified 4-Screen Settings rendering helpers (Alerts, Dispatch, Feeds, Dispatchers).

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ALERT_SOUND_CATALOG, HAZARD_CATALOG } from "../../server/src/hazard-catalog.js";
import { renderAlertsScreen } from "../src/admin/settings_alerts.js";
import { renderContactsScreen } from "../src/admin/settings_contacts.js";
import { renderDispatchersScreen } from "../src/admin/settings_dispatchers.js";
import { renderFeedsScreen } from "../src/admin/settings_feeds.js";
import { closeSettingsHelpPopover, openSettingsHelpPopover } from "../src/admin/settings_unified.js";
import { load4ScreenSettings } from "../src/admin/settings_unified.js";
import { state } from "../src/core/state.js";

const SAMPLE_CATALOG = [
  {
    id: "nws",
    label: "NOAA NWS Alerts",
    cadenceMinutes: 2,
    requiresAdminConfig: true,
    defaultLevel: "urgent",
    categories: []
  },
  {
    id: "airnow",
    label: "EPA AirNow",
    cadenceMinutes: 60,
    requiresAdminConfig: true,
    defaultLevel: "subtle",
    categories: []
  }
];

test("renderAlertsScreen omits summary and dry-run while keeping preset and level customization", () => {
  const html = renderAlertsScreen({
    userAlerts: {
      displayRollup: true,
      quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
      allClear: { mode: "uniform", defaultLevel: "subtle", perLevel: {} },
      mobileAlertProfile: { tiers: {}, categoryDefaults: {}, eventOverrides: {} }
    },
    catalog: SAMPLE_CATALOG,
    feedStatus: { airnow: { enabled: false } }
  });
  assert.doesNotMatch(html, /Alerts Summary|Dry-Run Check|s4RunDryCheck|Monitored Places/);
  assert.ok(html.includes("Apply Preset"));
  assert.ok(html.includes("Customize 4 Levels"));
  assert.ok(html.includes("Feed off"));
  assert.ok(html.includes("Quiet Hours"));

  const editorHtml = renderAlertsScreen({
    userAlerts: {
      quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
      allClear: { mode: "uniform", defaultLevel: "subtle", perLevel: {} },
      mobileAlertProfile: { tiers: {}, categoryDefaults: {}, eventOverrides: {} }
    },
    catalog: SAMPLE_CATALOG,
    feedStatus: {},
    showLevelEditor: true
  });
  assert.ok(editorHtml.includes("Hide Levels"));
  assert.ok(editorHtml.includes("Delivery Mode"));
});

test("renderContactsScreen pins Always On Connected App, moves Monitored Places, and collapses disabled channels", () => {
  const html = renderContactsScreen({
    userContacts: { email: { enabled: true, destination: "ops@example.com", levels: ["critical"] }, devices: [] },
    dispatcherAvailability: {
      push: { enabled: true, configured: true },
      email: { enabled: true, configured: true },
      whatsapp: { enabled: false, configured: false }
    },
    isAdmin: true,
    displayRollup: false
  });
  assert.ok(html.includes("Always On"));
  assert.ok(html.includes("Disabled by admin"));
  assert.ok(html.includes("Configure in Dispatchers"));
  assert.ok(html.includes("Monitored Places"));
  assert.ok(html.includes("Any impacted site triggers an alert."));
  assert.ok(html.includes('data-action-arg="displayRollup"'));
  assert.doesNotMatch(html, /<input type="checkbox"[^>]*checked[^>]*data-action-arg="displayRollup"/);

  const checkedHtml = renderContactsScreen({
    userContacts: { devices: [] },
    dispatcherAvailability: {},
    displayRollup: true
  });
  assert.match(
    checkedHtml,
    /<input type="checkbox"\s+checked\s+data-change-action="s4UpdateSimpleFieldChecked" data-action-arg="displayRollup">/
  );
});

test("renderFeedsScreen and renderDispatchersScreen render write-only secret badges", () => {
  const feedsHtml = renderFeedsScreen({
    systemFeeds: {
      feeds: { nws: { enabled: true }, airnow: { enabled: true } },
      airnow: { apiKey: { configured: true, source: "env" } }
    },
    catalog: SAMPLE_CATALOG,
    expandedFeedConfigId: "airnow"
  });
  assert.ok(feedsHtml.includes("Configured via environment"));

  const dispHtml = renderDispatchersScreen({
    systemDispatchers: {
      push: { configured: false, serviceAccount: { configured: false, source: null } },
      email: { enabled: true, provider: "resend", configured: true, resendKey: { configured: true, source: "saved" } }
    },
    expandedDispatcherId: "email"
  });
  assert.ok(dispHtml.includes("Always On"));
  assert.ok(dispHtml.includes("Saved (••••••••)"));
  assert.ok(dispHtml.includes("Simulated Alert Drills"));
  assert.doesNotMatch(dispHtml, /life-safety|emergency response/i);
});

test("Stitch UI refinements: multi-expand feeds, 4 Local OS Channels, scope banner, and zero inline handlers", () => {
  const collapsedHtml = renderAlertsScreen({
    userAlerts: {
      quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
      allClear: { mode: "uniform", defaultLevel: "subtle", perLevel: {} },
      mobileAlertProfile: { tiers: {}, categoryDefaults: {}, eventOverrides: {} }
    },
    catalog: SAMPLE_CATALOG,
    feedStatus: {},
    expandedFeedIds: new Set()
  });
  assert.ok(collapsedHtml.includes("Expand All"));
  assert.ok(collapsedHtml.includes('data-click-action="s4ToggleAllFeeds"'));
  assert.doesNotMatch(collapsedHtml, /\bon(click|change|input)=/i);

  const expandedHtml = renderAlertsScreen({
    userAlerts: {
      quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
      allClear: { mode: "uniform", defaultLevel: "subtle", perLevel: {} },
      mobileAlertProfile: { tiers: {}, categoryDefaults: {}, eventOverrides: {} }
    },
    catalog: SAMPLE_CATALOG,
    feedStatus: {},
    expandedFeedIds: new Set(["nws"])
  });
  assert.ok(expandedHtml.includes("Collapse All"));

  const contactsHtml = renderContactsScreen({
    userContacts: {
      devices: [{ deviceName: "Ops iPhone", platform: "iOS", lastSeen: "2026-01-01T12:00:00Z", active: true }]
    },
    dispatcherAvailability: { push: { enabled: true, configured: true } },
    isAdmin: false
  });
  assert.ok(contactsHtml.includes("4 Local OS Channels"));
  assert.ok(contactsHtml.includes("Ops iPhone"));

  const feedsHtml = renderFeedsScreen({
    systemFeeds: {
      feeds: { nws: { enabled: true }, airnow: { enabled: true } },
      airnow: { apiKey: { configured: false, source: null } }
    },
    catalog: SAMPLE_CATALOG
  });
  assert.ok(feedsHtml.includes("Needs Config"));
  assert.ok(feedsHtml.includes("s4-scope-banner"));
});

function findUnlabeledFormControls(html) {
  const labelForIds = new Set();
  for (const m of html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gi)) {
    labelForIds.add(m[1]);
  }
  const unlabeled = [];
  let labelDepth = 0;
  const tokenRegex = /<(\/?)(label|input|select|textarea)\b([^>]*)>/gi;
  let match;
  while ((match = tokenRegex.exec(html)) !== null) {
    const isClosing = match[1] === "/";
    const tag = match[2].toLowerCase();
    const attrs = match[3] || "";
    if (tag === "label") {
      labelDepth = isClosing ? Math.max(0, labelDepth - 1) : labelDepth + 1;
      continue;
    }
    if (isClosing) continue;
    if (/\btype="hidden"/i.test(attrs)) continue;
    const hasAria = /\baria-label="[^"]+"/i.test(attrs) || /\baria-labelledby="[^"]+"/i.test(attrs);
    const idMatch = attrs.match(/\bid="([^"]+)"/i);
    const hasForLabel = idMatch ? labelForIds.has(idMatch[1]) : false;
    const insideLabel = labelDepth > 0;
    if (!hasAria && !hasForLabel && !insideLabel) {
      unlabeled.push(`<${tag}${attrs}>`);
    }
  }
  return unlabeled;
}

test("Plain-language catalog guides, zero unlabeled controls across all 4 screens, and jargon removal", () => {
  const allExpanded = new Set(HAZARD_CATALOG.map((f) => f.id));
  const alertsHtml = renderAlertsScreen({
    userAlerts: {
      displayRollup: true,
      quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
      allClear: { mode: "per_level", defaultLevel: "subtle", perLevel: {} },
      mobileAlertProfile: { tiers: {}, categoryDefaults: {}, eventOverrides: {} }
    },
    catalog: HAZARD_CATALOG,
    soundCatalog: ALERT_SOUND_CATALOG,
    feedStatus: {},
    expandedFeedIds: allExpanded,
    showLevelEditor: true
  });

  assert.equal(
    findUnlabeledFormControls(alertsHtml).length,
    0,
    `Unlabeled controls in Alerts: ${findUnlabeledFormControls(alertsHtml).join(", ")}`
  );
  assert.ok(alertsHtml.includes("Updates"));
  assert.ok(alertsHtml.includes("Ended"));
  assert.ok(alertsHtml.includes("Min Rainfall Risk (1-4)"));
  assert.doesNotMatch(alertsHtml, /Min ERO Level/);
  assert.ok(alertsHtml.includes("Attention Tone"));
  assert.ok(alertsHtml.includes("Pulsing Tone"));
  assert.ok(alertsHtml.includes("High-Low Tone"));
  assert.ok(alertsHtml.includes("Classic Bell"));
  assert.doesNotMatch(alertsHtml, /eas attention|klaxon pulse|high low siren/i);
  assert.ok(alertsHtml.includes('class="s4-help-trigger"'));
  assert.ok(alertsHtml.includes('aria-controls="s4-help-popover"'));
  assert.ok(alertsHtml.includes('aria-expanded="false"'));

  const contactsHtml = renderContactsScreen({
    userContacts: {
      email: { enabled: true, destination: "ops@example.com", levels: ["critical"] },
      telegram: { enabled: true, destination: "12345", levels: ["urgent"] },
      devices: [{ deviceName: "Test Phone", platform: "iOS", lastSeen: "2026-01-01T12:00:00Z", active: true }]
    },
    dispatcherAvailability: {
      push: { enabled: true, configured: false },
      email: { enabled: true, configured: true },
      telegram: { enabled: true, configured: true }
    },
    isAdmin: true,
    displayRollup: true
  });
  assert.equal(
    findUnlabeledFormControls(contactsHtml).length,
    0,
    `Unlabeled controls in Contacts: ${findUnlabeledFormControls(contactsHtml).join(", ")}`
  );
  assert.ok(contactsHtml.includes("Push Needs Setup"));
  assert.ok(contactsHtml.includes("Critical · Attention Tone"));
  assert.ok(contactsHtml.includes("Device Notification Settings"));
  assert.ok(contactsHtml.includes('class="s4-help-trigger"'));

  const feedsHtml = renderFeedsScreen({
    systemFeeds: {
      feeds: Object.fromEntries(HAZARD_CATALOG.map((f) => [f.id, { enabled: true }])),
      airnow: { apiKey: { configured: false, source: null } }
    },
    catalog: HAZARD_CATALOG,
    expandedFeedConfigId: "ipaws"
  });
  assert.equal(
    findUnlabeledFormControls(feedsHtml).length,
    0,
    `Unlabeled controls in Feeds: ${findUnlabeledFormControls(feedsHtml).join(", ")}`
  );
  assert.ok(feedsHtml.includes("Custom Public Alert Feed URL"));
  assert.ok(feedsHtml.includes('class="s4-help-trigger"'));

  for (const dispId of ["push", "email", "telegram", "whatsapp", "signal"]) {
    const dispHtml = renderDispatchersScreen({
      systemDispatchers: {
        push: { configured: false, serviceAccount: { configured: false, source: null } },
        email: { enabled: true, provider: "ses", configured: false },
        telegram: { enabled: true, configured: false },
        whatsapp: { enabled: true, configured: false },
        signal: { enabled: true, configured: false }
      },
      expandedDispatcherId: dispId
    });
    assert.equal(
      findUnlabeledFormControls(dispHtml).length,
      0,
      `Unlabeled controls in Dispatchers (${dispId}): ${findUnlabeledFormControls(dispHtml).join(", ")}`
    );
    assert.ok(dispHtml.includes("Mobile Push"));
    assert.ok(dispHtml.includes('class="s4-help-trigger"'));
  }
});

test("openSettingsHelpPopover and closeSettingsHelpPopover toggle ARIA state and restore focus on close", () => {
  let focused = false;
  const triggerAttrs = {
    "data-help-title": "Moderate Risk (Level 3/4)",
    "data-help-description": "At least a 40% chance of flash flooding.",
    "data-help-text": "Level 3 of 4 on the rainfall risk scale.",
    "aria-expanded": "false"
  };
  const triggerEl = {
    dataset: {
      helpTitle: "Moderate Risk (Level 3/4)",
      helpDesc: "At least a 40% chance of flash flooding.",
      helpExtra: "Level 3 of 4 on the rainfall risk scale."
    },
    getAttribute: (k) => triggerAttrs[k] ?? null,
    setAttribute: (k, v) => {
      triggerAttrs[k] = String(v);
    },
    classList: { add: () => {}, remove: () => {} },
    getBoundingClientRect: () => ({ top: 100, bottom: 120, left: 200, right: 220, width: 20, height: 20 }),
    focus: () => {
      focused = true;
    }
  };
  const popoverEl = {
    hidden: true,
    innerHTML: "",
    style: {},
    getBoundingClientRect: () => ({ width: 280, height: 140 })
  };
  const rootEl = {
    querySelector: (sel) => (sel === "#s4-help-popover" ? popoverEl : null),
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 1280, height: 800 })
  };

  const origWin = globalThis.window;
  globalThis.window = { innerWidth: 1280, innerHeight: 800, scrollX: 0, scrollY: 0 };

  try {
    openSettingsHelpPopover(triggerEl, rootEl);
    assert.equal(popoverEl.hidden, false);
    assert.equal(triggerAttrs["aria-expanded"], "true");
    assert.ok(popoverEl.innerHTML.includes("Moderate Risk (Level 3/4)"));
    assert.ok(popoverEl.innerHTML.includes("At least a 40% chance of flash flooding."));
    assert.ok(popoverEl.innerHTML.includes("Level 3 of 4 on the rainfall risk scale."));

    closeSettingsHelpPopover(rootEl, { restoreFocus: true });
    assert.equal(popoverEl.hidden, true);
    assert.equal(triggerAttrs["aria-expanded"], "false");
    assert.equal(focused, true);
  } finally {
    globalThis.window = origWin;
  }
});

function createMockRootAndDocument() {
  const makeEl = (tagName) => {
    let textContentValue = "";
    const el = {
      tagName: String(tagName || "DIV").toUpperCase(),
      className: "",
      children: [],
      innerHTML: "",
      get textContent() {
        return textContentValue;
      },
      set textContent(val) {
        textContentValue = String(val);
        if (textContentValue === "") {
          this.children = [];
          this.innerHTML = "";
        }
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      }
    };
    return el;
  };

  const root = makeEl("div");
  root.innerHTML = '<div class="s4-muted-note">Loading settings…</div>';
  const mockDocument = {
    getElementById(id) {
      return id === "settings-4screen-root" ? root : null;
    },
    createElement(tagName) {
      return makeEl(tagName);
    }
  };
  return { root, mockDocument };
}

test("load4ScreenSettings renders failing JSON error text via textContent without injecting raw HTML", async () => {
  const origDocument = globalThis.document;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;
  const { root, mockDocument } = createMockRootAndDocument();

  const payload = 'Upstream error <b data-probe="unescaped-marker">PROBE</b>';
  globalThis.document = mockDocument;
  state.authToken = "test-token";
  state.currentUser = { uid: "u-1", role: "user" };
  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/me/alerts") || String(url).includes("/api/me/contacts")) {
      return new Response(JSON.stringify({ error: "settings_load_error", message: payload }), {
        status: 500,
        headers: { "content-type": "application/json" }
      });
    }
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  };

  try {
    await load4ScreenSettings();
    assert.equal(root.innerHTML.includes('<b data-probe="unescaped-marker">PROBE</b>'), false);
    assert.equal(root.children.length, 1);
    const banner = root.children[0];
    assert.equal(banner.tagName, "DIV");
    assert.equal(banner.className, "s4-banner-warn");
    assert.equal(banner.innerHTML, "");
    assert.equal(banner.textContent, `Unable to load unified settings: ${payload}`);
  } finally {
    globalThis.document = origDocument;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("load4ScreenSettings safely formats non-Error thrown values without HTML injection", async () => {
  const origDocument = globalThis.document;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  state.authToken = "test-token";

  try {
    for (const [thrown, expected] of [
      ["raw <img src=x onerror=alert(1)> string", "raw <img src=x onerror=alert(1)> string"],
      [null, "null"],
      [{ code: 503 }, "[object Object]"]
    ]) {
      const { root, mockDocument } = createMockRootAndDocument();
      globalThis.document = mockDocument;
      state.currentUser = {
        get role() {
          throw thrown;
        }
      };

      await load4ScreenSettings();
      assert.equal(root.innerHTML.includes("<img"), false);
      assert.equal(root.children.length, 1);
      assert.equal(root.children[0].className, "s4-banner-warn");
      assert.equal(root.children[0].textContent, `Unable to load unified settings: ${expected}`);
    }
  } finally {
    globalThis.document = origDocument;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("s4SaveSesSecrets sends a single atomic PUT /api/admin/dispatchers request with both SES keys", async () => {
  const { readFileSync } = await import("node:fs");
  const delegationSrc = readFileSync(new URL("../src/core/delegation.js", import.meta.url), "utf8");
  assert.match(delegationSrc, /s4SaveSesSecrets:\s*\(\)\s*=>\s*window\.s4SaveSesSecrets\?\.\(\)/);
  assert.doesNotMatch(delegationSrc, /s4SaveSecret\?\.\("dispatcher",\s*"email\.sesKeyId"/);

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origFetch = globalThis.fetch;
  const origLocalStorage = globalThis.localStorage;

  const keyInput = { value: "AKIA_ATOMIC_KEY" };
  const secInput = { value: "SECRET_ATOMIC_VAL" };
  const requests = [];

  globalThis.window = {
    location: { origin: "https://alerts.example" },
    addEventListener: () => {}
  };
  globalThis.localStorage = { getItem: () => "test-token", setItem: () => {}, removeItem: () => {} };
  globalThis.document = {
    getElementById: (id) => {
      if (id === "s4-secret-ses-key") return keyInput;
      if (id === "s4-secret-ses-sec") return secInput;
      return null;
    }
  };
  globalThis.fetch = async (url, opts = {}) => {
    requests.push({ url: String(url), method: opts.method, body: JSON.parse(opts.body) });
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => ({
        success: true,
        dispatchers: {
          email: {
            enabled: true,
            provider: "ses",
            configured: true,
            sesKeyId: { configured: true, source: "saved" },
            sesSecret: { configured: true, source: "saved" }
          }
        }
      })
    };
  };

  try {
    const { s4SaveSesSecrets } = await import("../src/admin/settings_unified.js");
    await s4SaveSesSecrets();
    assert.equal(requests.length, 1, "Save SES must send exactly one atomic PUT request");
    assert.equal(requests[0].method, "PUT");
    assert.ok(requests[0].url.endsWith("/api/admin/dispatchers"));
    assert.deepEqual(requests[0].body, {
      email: {
        sesKeyId: { value: "AKIA_ATOMIC_KEY" },
        sesSecret: { value: "SECRET_ATOMIC_VAL" }
      }
    });
    assert.equal(keyInput.value, "", "SES Access Key ID input should clear after save");
    assert.equal(secInput.value, "", "SES Secret Access Key input should clear after save");
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.fetch = origFetch;
    globalThis.localStorage = origLocalStorage;
  }
});

test("web map settings never persist or apply stale sessionDisabledAlertTypes from localStorage", async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevLocalStorage = globalThis.localStorage;
  const store = new Map();
  try {
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    };
    globalThis.window = {
      location: { origin: "http://localhost:8787", href: "http://localhost:8787/" },
      innerWidth: 1280
    };
    globalThis.document = {
      getElementById: () => null,
      querySelectorAll: () => []
    };

    const { state } = await import("../src/core/state.js");
    const { applyMapSettings, getUserMapSettings } = await import("../src/map/map.js");

    state.sessionDisabledAlertTypes = { nws: ["Wind Advisory"] };

    const savedSettings = getUserMapSettings();
    assert.equal("sessionDisabledAlertTypes" in savedSettings, false);

    applyMapSettings({
      version: 1,
      sessionDisabledAlertTypes: { nws: ["Tornado Warning", "Flash Flood Warning"] }
    });

    assert.deepEqual(state.sessionDisabledAlertTypes, { nws: ["Wind Advisory"] });
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.localStorage = prevLocalStorage;
  }
});

test("NWS subcategory defaults, Mixed state, WPC/Tsunami canonical override counts, and Quiet Hours timezone selector", () => {
  const richCatalog = [
    {
      id: "nws",
      label: "NWS Weather.gov",
      cadenceMinutes: 5,
      defaultLevel: "urgent",
      categories: [
        {
          id: "nws_severe",
          label: "Severe Convective",
          defaultLevel: "urgent",
          events: [{ key: "nws:Tornado Warning", label: "Tornado Warning", defaultLevel: "critical" }]
        },
        {
          id: "nws_winter",
          label: "Winter Weather",
          defaultLevel: "standard",
          events: [{ key: "nws:Blizzard Warning", label: "Blizzard Warning", defaultLevel: "urgent" }]
        }
      ]
    },
    {
      id: "wpc",
      label: "NOAA WPC Excessive Rainfall",
      cadenceMinutes: 180,
      defaultLevel: "subtle",
      categories: [
        {
          id: "wpc",
          label: "WPC Excessive Rainfall Risk",
          defaultLevel: "subtle",
          events: [{ key: "wpc:HIGH", label: "High Risk (Level 4/4)", defaultLevel: "urgent" }]
        }
      ]
    },
    {
      id: "tsunami",
      label: "NOAA Tsunami (NTWC / PTWC)",
      cadenceMinutes: 15,
      defaultLevel: "critical",
      categories: [
        {
          id: "tsunami",
          label: "Tsunami Advisories & Warnings",
          defaultLevel: "critical",
          events: [
            { key: "nws:Tsunami Warning", label: "Tsunami Warning", defaultLevel: "critical" },
            { key: "nws:Tsunami Advisory", label: "Tsunami Advisory", defaultLevel: "urgent" }
          ]
        }
      ]
    }
  ];

  const userAlerts = {
    timeZone: "America/Los_Angeles",
    quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
    allClear: { mode: "uniform", defaultLevel: "subtle", perLevel: {} },
    mobileAlertProfile: {
      tiers: {},
      categoryDefaults: { nws_severe: "urgent", nws_winter: "standard", wpc: "subtle", tsunami: "critical" },
      eventOverrides: { "wpc:HIGH": "urgent", "nws:Tsunami Warning": "critical" }
    }
  };

  const html = renderAlertsScreen({
    userAlerts,
    catalog: richCatalog,
    feedStatus: { tsunami: { enabled: false } },
    expandedFeedIds: new Set(["nws"])
  });

  // NWS shows Mixed top-level state and 2-column Subcategory Defaults grid
  assert.ok(html.includes(">Mixed<"));
  assert.ok(html.includes("Subcategory Defaults"));
  assert.ok(html.includes('data-change-action="s4SetCategoryDefaultLevel" data-action-arg="nws_severe"'));
  assert.ok(html.includes('data-change-action="s4SetCategoryDefaultLevel" data-action-arg="nws_winter"'));
  // Per-event inherit label reflects subcategory default (Urgent vs Standard), never "Mixed"
  assert.ok(html.includes("Inherit (Urgent)"));
  assert.ok(html.includes("Inherit (Standard)"));
  assert.ok(!html.includes("Inherit (Mixed)"));
  // Quiet Hours includes IANA Timezone selector bound to userAlerts.timeZone
  assert.ok(html.includes('data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone"'));
  assert.match(html, /<option value="America\/Los_Angeles" selected>/);

  // Customized filter matches WPC (wpc:HIGH) and Tsunami (nws:Tsunami Warning), NOT NWS
  const customHtml = renderAlertsScreen({
    userAlerts,
    catalog: richCatalog,
    feedStatus: {},
    filterLevel: "customized"
  });
  assert.ok(customHtml.includes('data-feed-id="wpc"'));
  assert.ok(customHtml.includes('data-feed-id="tsunami"'));
  assert.ok(!customHtml.includes('data-feed-id="nws"'));
});

test("renderFeedsScreen omits duplicate registration controls and links to Users tab, while renderDispatchersScreen shows sesRegion for SES", () => {
  const feedsWhitelistHtml = renderFeedsScreen({
    systemFeeds: {
      feeds: { nws: { enabled: true } },
      feedStaleThresholdMinutes: 30,
      auth: { policy: "domain_whitelist", allowedDomains: "ops.example.com, weather.org" }
    },
    catalog: SAMPLE_CATALOG
  });
  assert.ok(!feedsWhitelistHtml.includes('data-action-arg="auth.policy"'));
  assert.ok(!feedsWhitelistHtml.includes('data-action-arg="auth.allowedDomains"'));
  assert.ok(!feedsWhitelistHtml.includes("ops.example.com, weather.org"));
  assert.ok(feedsWhitelistHtml.includes("Feed Outage &amp; Stale Threshold"));
  assert.ok(feedsWhitelistHtml.includes('data-click-action="s4OpenUsersAccessPolicy"'));

  const feedsInviteHtml = renderFeedsScreen({
    systemFeeds: {
      feeds: { nws: { enabled: true } },
      auth: { policy: "invite_only", allowedDomains: "" }
    },
    catalog: SAMPLE_CATALOG
  });
  assert.ok(!feedsInviteHtml.includes('data-action-arg="auth.policy"'));
  assert.ok(!feedsInviteHtml.includes('data-action-arg="auth.allowedDomains"'));
  assert.ok(feedsInviteHtml.includes('data-click-action="s4OpenUsersAccessPolicy"'));

  const dispSesHtml = renderDispatchersScreen({
    systemDispatchers: {
      push: { configured: true, serviceAccount: { configured: true, source: "saved" } },
      email: {
        enabled: true,
        provider: "ses",
        sesRegion: "us-west-2",
        configured: false,
        sesKeyId: { configured: false, source: null },
        sesSecret: { configured: false, source: null }
      }
    },
    expandedDispatcherId: "email"
  });
  assert.ok(dispSesHtml.includes('data-action-arg="email.sesRegion"'));
  assert.match(dispSesHtml, /<option value="us-west-2" selected>/);
});

test("settings_unified targeted DOM patching, non-admin feedStatus, subcategory writes, and atomic/merge-only secrets", async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevLocalStorage = globalThis.localStorage;

  const elementsById = new Map();
  let rootInnerHtmlWrites = 0;
  let feedListInnerHtml = "";
  let feedCountText = "";
  let volumeLabelText = "Volume (85%)";
  let headerActionsHtml = "";
  let stickyBarInserted = "";
  let stickyBarEl = null;

  const rootEl = {
    addEventListener() {},
    insertAdjacentHTML(_pos, html) {
      stickyBarInserted = html;
      stickyBarEl = {
        querySelector: () => ({ innerHTML: "" }),
        remove: () => {
          stickyBarEl = null;
        }
      };
    },
    querySelector(sel) {
      if (sel === ".s4-feed-list") {
        return {
          set innerHTML(v) {
            feedListInnerHtml = v;
          },
          get innerHTML() {
            return feedListInnerHtml;
          }
        };
      }
      if (sel === "[data-s4-feed-count]") {
        return {
          set textContent(v) {
            feedCountText = v;
          },
          get textContent() {
            return feedCountText;
          }
        };
      }
      if (sel === '[data-s4-volume-label="urgent"]') {
        return {
          set textContent(v) {
            volumeLabelText = v;
          },
          get textContent() {
            return volumeLabelText;
          }
        };
      }
      if (sel === ".s4-header-actions") {
        return {
          set innerHTML(v) {
            headerActionsHtml = v;
          },
          get innerHTML() {
            return headerActionsHtml;
          }
        };
      }
      if (sel === ".s4-sticky-bar") return stickyBarEl;
      return null;
    },
    set innerHTML(v) {
      rootInnerHtmlWrites += 1;
      this._html = v;
    },
    get innerHTML() {
      return this._html || "";
    }
  };
  elementsById.set("settings-4screen-root", rootEl);
  elementsById.set("s4-secret-ses-key", { value: "AKIA_TEST_KEY" });
  elementsById.set("s4-secret-ses-sec", { value: "SECRET_TEST_VAL" });

  const fetchCalls = [];
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.window = {
    location: { origin: "http://127.0.0.1:8787" },
    addEventListener() {},
    removeEventListener() {}
  };
  globalThis.document = {
    getElementById: (id) => elementsById.get(id) || null,
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} } }),
    body: { appendChild() {} }
  };

  try {
    const { state } = await import("../src/core/state.js");
    const unified = await import("../src/admin/settings_unified.js");

    // 1. Non-admin load wires alertsRes.feedStatus so disabled feed shows "Feed off"
    state.currentUser = { uid: "u-viewer", role: "viewer", isSysAdmin: false };
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      fetchCalls.push({ url: u, method: opts.method || "GET", body: opts.body ? JSON.parse(opts.body) : null });
      if (u.endsWith("/api/me/alerts")) {
        return new Response(
          JSON.stringify({
            alerts: {
              timeZone: "America/New_York",
              mobileAlertProfile: {
                tiers: { urgent: { overrideVolume: 0.85 } },
                categoryDefaults: { nws_severe: "urgent", nws_winter: "standard", wpc: "subtle" },
                eventOverrides: {}
              }
            },
            feedStatus: { wpc: { enabled: false } },
            feedCatalog: [
              {
                id: "nws",
                label: "NWS Weather.gov",
                cadenceMinutes: 5,
                defaultLevel: "urgent",
                categories: [
                  { id: "nws_severe", label: "Severe Convective", defaultLevel: "urgent", events: [] },
                  { id: "nws_winter", label: "Winter Weather", defaultLevel: "standard", events: [] }
                ]
              },
              {
                id: "wpc",
                label: "NOAA WPC Excessive Rainfall",
                cadenceMinutes: 180,
                defaultLevel: "subtle",
                categories: [{ id: "wpc", label: "WPC", defaultLevel: "subtle", events: [] }]
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (u.endsWith("/api/me/contacts")) {
        return new Response(JSON.stringify({ contacts: {}, dispatcherAvailability: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (u.endsWith("/api/admin/feeds")) {
        return new Response(JSON.stringify({ feeds: { feeds: { nws: { enabled: true } } } }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (u.endsWith("/api/admin/dispatchers") && opts.method === "PUT") {
        return new Response(
          JSON.stringify({
            dispatchers: {
              email: {
                enabled: false,
                provider: "ses",
                from: "old@example.com",
                sesRegion: "us-east-1",
                configured: true,
                sesKeyId: { configured: true, source: "saved" },
                sesSecret: { configured: true, source: "saved" }
              }
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (u.endsWith("/api/admin/dispatchers")) {
        return new Response(
          JSON.stringify({
            dispatchers: {
              email: {
                enabled: false,
                provider: "ses",
                from: "old@example.com",
                sesRegion: "us-east-1",
                configured: false,
                sesKeyId: { configured: false, source: null },
                sesSecret: { configured: false, source: null }
              }
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    };

    await unified.load4ScreenSettings();
    assert.ok(rootEl.innerHTML.includes("Feed off"), "Non-admin should see Feed off badge from alertsRes.feedStatus");

    // 2. s4SetSearch patches only .s4-feed-list without replacing root.innerHTML
    const writesBeforeSearch = rootInnerHtmlWrites;
    unified.s4SetSearch("wpc");
    assert.equal(rootInnerHtmlWrites, writesBeforeSearch, "s4SetSearch must not replace root.innerHTML");
    assert.ok(feedListInnerHtml.includes('data-feed-id="wpc"'));
    assert.ok(!feedListInnerHtml.includes('data-feed-id="nws"'));
    assert.equal(feedCountText, "1");

    // 3. s4UpdateTierField for overrideVolume patches volume label & sticky bar without replacing root.innerHTML
    const writesBeforeSlider = rootInnerHtmlWrites;
    unified.s4UpdateTierField("urgent", "overrideVolume", 0.55);
    assert.equal(rootInnerHtmlWrites, writesBeforeSlider, "Volume slider must not replace root.innerHTML");
    assert.equal(volumeLabelText, "Volume (55%)");
    assert.ok(stickyBarInserted.includes("s4-sticky-bar"));
    assert.ok(headerActionsHtml.includes("s4DiscardAll"));

    // 4. Admin atomic SES batch save sends ONE PUT and preserves unsaved edits in dispatchers slice
    state.currentUser = { uid: "u-admin", role: "admin", isSysAdmin: true };
    fetchCalls.length = 0;
    await unified.load4ScreenSettings();
    unified.s4SwitchTab("dispatchers");
    unified.s4UpdateDispatcherField("email.from", "unsaved@example.com");
    unified.s4UpdateDispatcherField("email.sesRegion", "us-west-2");

    fetchCalls.length = 0;
    await unified.s4SaveSecretBatch("dispatcher", [
      { fieldPath: "email.sesKeyId", inputId: "s4-secret-ses-key" },
      { fieldPath: "email.sesSecret", inputId: "s4-secret-ses-sec" }
    ]);

    const putCalls = fetchCalls.filter((c) => c.method === "PUT" && c.url.endsWith("/api/admin/dispatchers"));
    assert.equal(putCalls.length, 1, "SES batch save must issue exactly one PUT request");
    assert.deepEqual(putCalls[0].body, {
      email: {
        sesKeyId: { value: "AKIA_TEST_KEY" },
        sesSecret: { value: "SECRET_TEST_VAL" }
      }
    });
    assert.ok(rootEl.innerHTML.includes("unsaved@example.com"), "Unsaved email.from edit must be preserved");
    assert.equal(elementsById.get("s4-secret-ses-key").value, "");
    assert.equal(elementsById.get("s4-secret-ses-sec").value, "");
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevLocalStorage;
  }
});

test("Inline test diagnostic strips render Passed, Failed (with Configure recovery), and Testing states across Feeds, Dispatchers, and Contacts", () => {
  const nowIso = new Date().toISOString();
  const feedsHtml = renderFeedsScreen({
    systemFeeds: {
      feeds: Object.fromEntries(HAZARD_CATALOG.map((f) => [f.id, { enabled: true }])),
      airnow: { apiKey: { configured: false, source: null } }
    },
    catalog: HAZARD_CATALOG,
    testResults: {
      "feed:nws": {
        success: true,
        status: "ok",
        latencyMs: 184,
        checkedAt: nowIso,
        message: "HTTP 200 OK from api.weather.gov"
      },
      "feed:airnow": {
        success: false,
        status: "misconfigured",
        latencyMs: 12,
        checkedAt: nowIso,
        message: "Missing AirNow API key. Add a key in Configure and retry."
      }
    },
    testingKeys: new Set(["feed:usgs"])
  });

  assert.ok(feedsHtml.includes("s4-test-strip is-pass"), "NWS card should render green Passed strip");
  assert.ok(feedsHtml.includes("184 ms"), "Passed strip should show latency");
  assert.ok(feedsHtml.includes("HTTP 200 OK from api.weather.gov"));
  assert.ok(feedsHtml.includes("Checked just now"));
  assert.ok(feedsHtml.includes("s4-test-strip is-fail"), "AirNow card should render red Failed strip");
  assert.ok(feedsHtml.includes("Missing AirNow API key"));
  assert.ok(
    feedsHtml.includes(
      'class="s4-test-strip-action" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="airnow"'
    ),
    "Failed configurable feed strip should include Configure recovery button"
  );
  assert.ok(feedsHtml.includes("s4-test-strip is-testing"), "USGS card should render in-flight Testing strip");

  const dispHtml = renderDispatchersScreen({
    systemDispatchers: {
      push: { enabled: true, configured: true, serviceAccount: { configured: true, source: "saved" } },
      email: { enabled: true, provider: "resend", configured: true, resendKey: { configured: true, source: "saved" } },
      telegram: { enabled: true, configured: false, botToken: { configured: false, source: null } },
      whatsapp: { enabled: false, configured: false },
      signal: { enabled: false, configured: false }
    },
    testResults: {
      "dispatcher:push": {
        success: true,
        latencyMs: 95,
        checkedAt: nowIso,
        message: "Firebase OAuth2 token issued for project demo-proj"
      },
      "dispatcher:telegram": {
        success: false,
        latencyMs: 14,
        checkedAt: nowIso,
        message: "Missing Telegram bot token."
      }
    }
  });
  assert.ok(dispHtml.includes("s4-test-strip is-pass"));
  assert.ok(dispHtml.includes("Firebase OAuth2 token issued for project demo-proj"));
  assert.ok(dispHtml.includes("s4-test-strip is-fail"));
  assert.ok(
    dispHtml.includes(
      'class="s4-test-strip-action" data-click-action="s4ToggleDispatcherConfig" data-action-arg="telegram"'
    )
  );

  const contactsHtml = renderContactsScreen({
    userContacts: {
      email: { enabled: true, destination: "ops@example.com", levels: ["critical"] },
      devices: [{ deviceName: "Field Pixel", platform: "android", lastSeen: nowIso }]
    },
    dispatcherAvailability: {
      push: { enabled: true, configured: true },
      email: { enabled: true, configured: true }
    },
    testResults: {
      "contact:email": {
        success: true,
        latencyMs: 210,
        checkedAt: nowIso,
        message: "Test email sent to ops@example.com"
      }
    }
  });
  assert.ok(contactsHtml.includes("s4-test-strip is-pass"));
  assert.ok(contactsHtml.includes("Test email sent to ops@example.com"));
});

test("renderAlertsScreen includes America/Adak alongside America/Anchorage and Pacific/Honolulu in Quiet Hours timezone dropdown", () => {
  const html = renderAlertsScreen({
    userAlerts: {
      timeZone: "America/Adak",
      quietHours: { enabled: true, startTime: "22:00", endTime: "07:00", bypassLevels: ["critical"] },
      allClear: { mode: "uniform", defaultLevel: "subtle", perLevel: {} },
      mobileAlertProfile: { tiers: {}, categoryDefaults: {}, eventOverrides: {} }
    },
    catalog: SAMPLE_CATALOG,
    feedStatus: {}
  });
  assert.ok(html.includes('<option value="America/Anchorage" >America/Anchorage (AKT)</option>'));
  assert.ok(html.includes('<option value="America/Adak" selected>America/Adak (HST/HDT)</option>'));
  assert.ok(html.includes('<option value="Pacific/Honolulu" >Pacific/Honolulu (HST)</option>'));
});

test("s4SaveAll omits auth from PUT /api/admin/feeds and s4OpenUsersAccessPolicy guards dirty edits", async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevLocalStorage = globalThis.localStorage;

  const rootEl = {
    addEventListener() {},
    querySelector: () => null,
    innerHTML: ""
  };
  const usersPanelClasses = new Set();
  const usersTabClasses = new Set();
  const settingsPanelClasses = new Set(["active"]);
  const settingsTabClasses = new Set(["active"]);
  const usersTabEl = {
    classList: {
      add: (c) => usersTabClasses.add(c),
      remove: (c) => usersTabClasses.delete(c)
    }
  };
  const settingsTabEl = {
    classList: {
      add: (c) => settingsTabClasses.add(c),
      remove: (c) => settingsTabClasses.delete(c)
    }
  };
  const usersPanelEl = {
    id: "view-users",
    classList: {
      add: (c) => usersPanelClasses.add(c),
      remove: (c) => usersPanelClasses.delete(c)
    }
  };
  const settingsPanelEl = {
    id: "view-settings",
    classList: {
      add: (c) => settingsPanelClasses.add(c),
      remove: (c) => settingsPanelClasses.delete(c)
    }
  };

  const fetchCalls = [];
  let replacedUrl = null;
  const { activateTab } = await import("../src/core/nav.js");
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.window = {
    location: new URL("http://127.0.0.1:8787/?tab=settings"),
    history: {
      replaceState(_state, _title, url) {
        replacedUrl = String(url);
      }
    },
    activateTab,
    addEventListener() {},
    removeEventListener() {}
  };
  globalThis.document = {
    getElementById: (id) => {
      if (id === "settings-4screen-root") return rootEl;
      if (id === "view-users") return usersPanelEl;
      if (id === "view-settings") return settingsPanelEl;
      return null;
    },
    querySelector: (sel) => {
      if (sel === '.nav-tab[data-view="view-users"]') return usersTabEl;
      if (sel === ".view-panel.active") {
        return settingsPanelClasses.has("active") ? settingsPanelEl : usersPanelEl;
      }
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === ".nav-tab") return [settingsTabEl, usersTabEl];
      if (sel === ".view-panel") return [settingsPanelEl, usersPanelEl];
      return [];
    },
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} } }),
    body: { appendChild() {} }
  };

  try {
    state.currentUser = { uid: "u-admin", role: "admin", isSysAdmin: true };
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      fetchCalls.push({ url: u, method: opts.method || "GET", body: opts.body ? JSON.parse(opts.body) : null });
      if (u.endsWith("/api/me/alerts")) {
        return new Response(JSON.stringify({ alerts: {}, feedCatalog: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (u.endsWith("/api/me/contacts")) {
        return new Response(JSON.stringify({ contacts: {}, dispatcherAvailability: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (u.endsWith("/api/admin/feeds")) {
        return new Response(
          JSON.stringify({
            feeds: {
              feeds: { nws: { enabled: true } },
              feedStaleThresholdMinutes: 20,
              auth: { policy: "domain_whitelist", allowedDomains: "noaa.gov" }
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (u.endsWith("/api/admin/dispatchers")) {
        return new Response(JSON.stringify({ dispatchers: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
    };

    const unified = await import("../src/admin/settings_unified.js");
    await unified.load4ScreenSettings();

    // Mark feeds dirty and verify s4OpenUsersAccessPolicy does not navigate when confirm dialog cannot be accepted
    unified.s4UpdateAdminFeedField("feedStaleThresholdMinutes", 45);
    const blockedNav = await unified.s4OpenUsersAccessPolicy();
    assert.equal(blockedNav, false);
    assert.equal(replacedUrl, null);

    // Save feeds and verify PUT /api/admin/feeds omits auth while keeping feedStaleThresholdMinutes
    await unified.s4SaveAll();
    const putFeedCall = fetchCalls.find((c) => c.url.endsWith("/api/admin/feeds") && c.method === "PUT");
    assert.ok(putFeedCall, "Expected PUT /api/admin/feeds call");
    assert.equal(putFeedCall.body.feedStaleThresholdMinutes, 45);
    assert.equal("auth" in putFeedCall.body, false, "PUT /api/admin/feeds must omit auth");

    // Once clean after save, s4OpenUsersAccessPolicy activates view-users
    const navigated = await unified.s4OpenUsersAccessPolicy();
    assert.equal(navigated, true);
    assert.ok(usersPanelClasses.has("active"));
    assert.ok(usersTabClasses.has("active"));
    assert.ok(String(replacedUrl).includes("tab=users"));
    await new Promise((resolve) => setTimeout(resolve, 25));
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevLocalStorage;
  }
});

test("web/index.html omits stale email backup form and clarifies exclusive Users tab access policy", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const indexHtml = fs.readFileSync(path.resolve(testDir, "..", "index.html"), "utf-8");

  assert.equal(indexHtml.includes("cfg-auto-email-backup"), false);
  assert.equal(indexHtml.includes("Coming Soon (Roadmap v2.2)"), false);
  assert.ok(indexHtml.includes('data-click-action="exportAllSystemData"'));
  assert.ok(indexHtml.includes('id="export-status-label"'));
  assert.ok(indexHtml.includes("Managed exclusively here in Users and linked from Settings &rarr; Feed Endpoints."));
});
