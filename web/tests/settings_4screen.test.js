// web/tests/settings_4screen.test.js
// Unit tests for Unified 4-Screen Settings rendering helpers (Alerts, Dispatch, Feeds, Dispatchers).

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ALERT_SOUND_CATALOG, HAZARD_CATALOG } from "../../server/src/hazard-catalog.js";
import { renderAlertsFeedList, renderAlertsScreen } from "../src/admin/settings_alerts.js";
import { renderContactsScreen } from "../src/admin/settings_contacts.js";
import { renderDispatchersScreen } from "../src/admin/settings_dispatchers.js";
import { renderFeedsScreen } from "../src/admin/settings_feeds.js";
import {
  applyJsonMergePatch,
  closeSettingsHelpPopover,
  getDirtySettingsLabels,
  getDirtySettingsSlices,
  hasUnsavedSettingsChanges,
  load4ScreenSettings,
  openSettingsHelpPopover,
  s4ClearSecret,
  s4DiscardAll,
  s4RetryLoadSlice,
  s4SaveAll,
  s4SaveSecret,
  s4SaveSecretBatch,
  s4SaveSesSecrets,
  s4SwitchTab,
  s4ToggleAdminFeed,
  s4ToggleDispatcherConfig,
  s4ToggleUserFeed,
  s4UpdateDispatcherField
} from "../src/admin/settings_unified.js";
import { categoryIconName, feedIconName, groupCategoryEvents } from "../src/core/hazard_icons.js";
import { loadSettingsUnifiedModule } from "../src/core/lazy.js";
import { closeModal, isModalOpen } from "../src/core/modal.js";
import { activateTab, initNav } from "../src/core/nav.js";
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
  assert.ok(html.includes("Levels &amp; Sounds"));
  assert.ok(html.includes("Feed off"));
  assert.ok(html.includes("Quiet Hours"));

  const levelsHtml = renderAlertsScreen({
    userAlerts: { mobileAlertProfile: { tiers: {}, categoryDefaults: {}, eventOverrides: {} } },
    catalog: SAMPLE_CATALOG,
    subPage: "levels"
  });
  assert.ok(levelsHtml.includes("Delivery Mode"));
  assert.doesNotMatch(
    levelsHtml,
    /Apply Preset|Quick Snooze|All-Clear Level/,
    "a sub-page shows only its own settings"
  );
});

test("renderContactsScreen shows a device's chosen name with its registered name underneath", () => {
  const html = renderContactsScreen({
    userContacts: {
      devices: [
        { token: "a", name: "<Truck>", deviceName: "samsung SM-S918U", platform: "android" },
        { token: "b", deviceName: "Google Pixel 9", platform: "android" }
      ]
    },
    dispatcherAvailability: { push: { enabled: true, configured: true } }
  });
  const [, named, unnamed] = html.split('class="s4-device-row"');
  assert.match(named, /s4-device-name">&lt;Truck&gt;</);
  assert.match(named, /s4-device-registered">samsung SM-S918U · android</);
  assert.match(named, /data-click-action="s4RenameDevice" data-action-arg="0"/);
  assert.match(unnamed, /s4-device-name">Google Pixel 9</);
  assert.match(unnamed, /s4-device-registered">android</);
  assert.match(unnamed, /data-action-arg="1"/);
});

test("renderContactsScreen shows which phones stopped receiving", () => {
  const html = renderContactsScreen({
    userContacts: {
      devices: [
        { token: "a", deviceName: "Phone A", platform: "android", notReceiving: true },
        { token: "b", deviceName: "Phone B", platform: "android" }
      ]
    },
    dispatcherAvailability: { push: { enabled: true, configured: true } }
  });
  const [, first, second] = html.split('class="s4-device-row"');
  assert.match(first, /Not receiving/);
  assert.match(first, /Open FarWarn on this phone to reconnect it/);
  assert.match(second, />Ready</);
  assert.doesNotMatch(second, /Not receiving/);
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
  assert.ok(feedsHtml.includes("Map-only layers"));
});

const expandAll = (catalog) =>
  new Set(catalog.flatMap((f) => [f.id, ...(f.categories || []).map((c) => `cat:${c.id}`)]));

function findUnlabeledFormControls(html) {
  const labelForIds = new Set();
  for (const m of html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gi)) {
    labelForIds.add(m[1]);
  }
  const unlabeled = [];
  let labelDepth = 0;
  const tokenRegex = /<(\/?)(label|input|select|textarea)\b([^>]*)>/gi;
  for (let match = tokenRegex.exec(html); match !== null; match = tokenRegex.exec(html)) {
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
  const allExpanded = expandAll(HAZARD_CATALOG);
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
    expandedFeedIds: allExpanded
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

test("s4SaveSesSecrets sends a single atomic PATCH /api/admin/dispatchers request with both SES keys", async () => {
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
    assert.equal(requests.length, 1, "Save SES must send exactly one atomic PATCH request");
    assert.equal(requests[0].method, "PATCH");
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
    expandedFeedIds: new Set(["nws", "cat:nws_severe", "cat:nws_winter"])
  });

  // NWS shows Mixed top-level state with a level picker on each hazard category
  assert.ok(html.includes(">Mixed<"));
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

    // Verify all 4 Settings tabs use plain scope labels and sidebar copy without raw routes or storage key slugs
    const tabExpectations = [
      { tab: "alerts", scope: "Personal settings", railTitle: "Independent Saving" },
      { tab: "contacts", scope: "Personal settings", railTitle: "Personal Routing" },
      { tab: "feeds", scope: "System settings", railTitle: "Protected Credentials" },
      { tab: "dispatchers", scope: "System settings", railTitle: "Outbound Security" }
    ];
    for (const { tab, scope, railTitle } of tabExpectations) {
      unified.s4SwitchTab(tab);
      assert.ok(rootEl.innerHTML.includes(`class="s4-scope-label">${scope}</span>`), `Tab ${tab} must show ${scope}`);
      assert.ok(rootEl.innerHTML.includes(railTitle), `Tab ${tab} must show sidebar title ${railTitle}`);
      assert.doesNotMatch(
        rootEl.innerHTML,
        /PUT \/api\/me\/|user-alerts|user-contacts|system-feeds|system-dispatchers|Isolated Storage|strict TLS/
      );
    }

    unified.s4SwitchTab("dispatchers", "gateways");
    unified.s4UpdateDispatcherField("email.from", "unsaved@example.com");
    unified.s4UpdateDispatcherField("email.sesRegion", "us-west-2");

    // Moving between sub-pages keeps unsaved edits and shows one sub-page at a time
    unified.s4SwitchTab("dispatchers", "drills");
    assert.ok(rootEl.innerHTML.includes("Simulated Alert Drills"));
    assert.ok(!rootEl.innerHTML.includes("Email Gateway"));
    assert.ok(unified.hasUnsavedSettingsChanges());
    unified.s4SwitchTab("alerts", "quiet");
    unified.s4SwitchTab("dispatchers", "gateways");
    assert.ok(rootEl.innerHTML.includes("unsaved@example.com"));
    assert.match(rootEl.innerHTML, /aria-current="page"[^>]*data-action-arg2="gateways"/);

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

class NavGuardClassList {
  constructor(initial = "") {
    this._set = new Set(String(initial).split(/\s+/).filter(Boolean));
  }
  add(...cls) {
    for (const c of cls) if (c) this._set.add(c);
  }
  remove(...cls) {
    for (const c of cls) this._set.delete(c);
  }
  contains(c) {
    return this._set.has(c);
  }
}

class NavGuardElement {
  constructor(tagName = "div", id = "", className = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.className = className;
    this.classList = new NavGuardClassList(className);
    this.style = {};
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.disabled = false;
    this.hidden = false;
    this.value = "";
    this._textContent = "";
    this.innerHTML = "";
    this._listeners = new Map();
  }
  get textContent() {
    return this._textContent;
  }
  set textContent(v) {
    this._textContent = String(v);
    if (this._textContent === "") {
      this.children = [];
      this.innerHTML = "";
    }
  }
  appendChild(child) {
    child.parentNode = this;
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k) {
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  contains(node) {
    if (!node) return false;
    if (node === this) return true;
    return this.children.some((c) => c.contains(node));
  }
  focus() {
    if (globalThis.document) globalThis.document.activeElement = this;
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this._listeners.get(type)?.delete(fn);
  }
  dispatchEvent(evt) {
    evt.target = evt.target || this;
    evt.preventDefault = evt.preventDefault || (() => {});
    const set = this._listeners.get(evt.type);
    if (set) {
      for (const fn of [...set]) fn(evt);
    }
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: "click", target: this });
  }
  _matchesSimple(selector) {
    const s = selector.trim();
    if (s === ".modal-overlay") return this.classList.contains("modal-overlay");
    if (s === ".modal-box") return this.classList.contains("modal-box");
    if (s === ".nav-tab") return this.classList.contains("nav-tab");
    if (s === ".view-panel") return this.classList.contains("view-panel");
    if (s === ".view-panel.active") return this.classList.contains("view-panel") && this.classList.contains("active");
    if (s.startsWith('.nav-tab[data-view="')) {
      const target = s.slice('.nav-tab[data-view="'.length, -2);
      return this.classList.contains("nav-tab") && this.getAttribute("data-view") === target;
    }
    if (s.startsWith("button")) return this.tagName === "BUTTON" && !this.disabled;
    if (s.startsWith("input")) return this.tagName === "INPUT" && !this.disabled;
    if (s.startsWith("textarea")) return this.tagName === "TEXTAREA" && !this.disabled;
    if (s.startsWith("select")) return this.tagName === "SELECT" && !this.disabled;
    return false;
  }
  querySelectorAll(selector) {
    const parts = selector
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (parts.some((p) => child._matchesSimple(p))) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function createDeferredPromise() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setupNavGuardDom() {
  const byId = new Map();
  const body = new NavGuardElement("body");
  const docListeners = new Map();
  const winListeners = new Map();
  const pushedUrls = [];

  const registerTree = (el) => {
    if (el.id) byId.set(el.id, el);
    for (const c of el.children) registerTree(c);
  };

  const tabs = {};
  const panels = {};
  for (const viewId of ["view-map", "view-groups", "view-users", "view-history", "view-settings"]) {
    const tab = new NavGuardElement("button", `tab-${viewId}`, "nav-tab");
    tab.setAttribute("data-view", viewId);
    const panel = new NavGuardElement("section", viewId, "view-panel");
    body.appendChild(tab);
    body.appendChild(panel);
    tabs[viewId] = tab;
    panels[viewId] = panel;
  }
  tabs["view-settings"].classList.add("active");
  panels["view-settings"].classList.add("active");

  const settingsRoot = new NavGuardElement("div", "settings-4screen-root");
  panels["view-settings"].appendChild(settingsRoot);

  const sharedOverlay = new NavGuardElement("div", "modal-shared-dialog", "modal-overlay shared-dialog-overlay");
  sharedOverlay.style.display = "none";
  const box = new NavGuardElement("div", "", "modal-box shared-dialog-box");
  const iconEl = new NavGuardElement("span", "shared-dialog-icon", "shared-dialog-icon");
  const titleEl = new NavGuardElement("h3", "shared-dialog-title");
  const closeBtn = new NavGuardElement("button", "shared-dialog-close-btn", "modal-close-btn");
  const formEl = new NavGuardElement("form", "shared-dialog-form", "modal-body shared-dialog-body");
  const msgEl = new NavGuardElement("p", "shared-dialog-message", "shared-dialog-message");
  const actionsEl = new NavGuardElement("div", "shared-dialog-actions", "shared-dialog-actions");
  const cancelBtn = new NavGuardElement("button", "shared-dialog-cancel-btn", "btn-secondary");
  const secondaryBtn = new NavGuardElement("button", "shared-dialog-secondary-btn", "btn-danger-outline");
  const confirmBtn = new NavGuardElement("button", "shared-dialog-confirm-btn", "btn-primary");
  formEl.appendChild(msgEl);
  actionsEl.appendChild(cancelBtn);
  actionsEl.appendChild(secondaryBtn);
  actionsEl.appendChild(confirmBtn);
  formEl.appendChild(actionsEl);
  box.appendChild(iconEl);
  box.appendChild(titleEl);
  box.appendChild(closeBtn);
  box.appendChild(formEl);
  sharedOverlay.appendChild(box);
  body.appendChild(sharedOverlay);

  registerTree(body);

  const locationObj = {
    href: "http://127.0.0.1:8787/?tab=settings",
    origin: "http://127.0.0.1:8787",
    hostname: "127.0.0.1",
    search: "?tab=settings",
    toString() {
      return this.href;
    }
  };

  const doc = {
    body,
    activeElement: tabs["view-map"],
    getElementById: (id) => byId.get(id) || null,
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    contains: (node) => body.contains(node),
    createElement: (tag) => new NavGuardElement(tag),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => docListeners.get(type)?.delete(fn),
    dispatchEvent: (evt) => {
      evt.preventDefault = evt.preventDefault || (() => {});
      for (const fn of [...(docListeners.get(evt.type) || [])]) fn(evt);
    }
  };

  const win = {
    location: locationObj,
    history: {
      pushState(_s, _t, url) {
        const str = String(url);
        pushedUrls.push(str);
        locationObj.href = str;
        locationObj.search = new URL(str).search;
      },
      replaceState(_s, _t, url) {
        const str = String(url);
        locationObj.href = str;
        locationObj.search = new URL(str).search;
      }
    },
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => winListeners.get(type)?.delete(fn),
    dispatchEvent: (evt) => {
      for (const fn of [...(winListeners.get(evt.type) || [])]) fn(evt);
    }
  };

  return {
    doc,
    win,
    byId,
    tabs,
    panels,
    settingsRoot,
    titleEl,
    msgEl,
    formEl,
    cancelBtn,
    secondaryBtn,
    confirmBtn,
    pushedUrls
  };
}

function makeJsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" }
  });
}

test("load4ScreenSettings preserves dirty slices unless force=true and renders per-slice admin load error banners with Retry", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  const env = setupNavGuardDom();
  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "admin-token";
  state.currentUser = { uid: "admin-1", role: "admin" };

  let feedsShouldFail = true;
  let feedsRequests = 0;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/api/me/alerts")) {
      return makeJsonRes({
        alerts: { feeds: { nws: { enabled: true } } },
        feedCatalog: [{ id: "nws", label: "NWS", cadenceMinutes: 5, defaultLevel: "urgent", categories: [] }],
        soundCatalog: []
      });
    }
    if (u.includes("/api/me/contacts")) {
      return makeJsonRes({ contacts: { devices: [] }, dispatcherAvailability: {} });
    }
    if (u.includes("/api/admin/feeds")) {
      feedsRequests += 1;
      if (feedsShouldFail) {
        return makeJsonRes({ error: "feeds_500", message: "Feeds store unavailable" }, 500);
      }
      return makeJsonRes({ feeds: { feeds: { nws: { enabled: true } } } });
    }
    if (u.includes("/api/admin/dispatchers")) {
      return makeJsonRes({ dispatchers: { push: { configured: true, serviceAccount: { configured: true } } } });
    }
    return makeJsonRes({});
  };

  try {
    await load4ScreenSettings({ force: true });
    assert.equal(hasUnsavedSettingsChanges(), false);
    assert.ok(env.settingsRoot.innerHTML.includes("Unable to load Feed Endpoints"));
    assert.ok(env.settingsRoot.innerHTML.includes("Feeds store unavailable"));
    assert.ok(env.settingsRoot.innerHTML.includes('data-click-action="s4RetryLoadSlice" data-action-arg="feeds"'));

    s4ToggleUserFeed("nws", false);
    assert.equal(hasUnsavedSettingsChanges(), true);
    assert.deepEqual(getDirtySettingsSlices(), ["alerts"]);
    assert.deepEqual(getDirtySettingsLabels(), ["Alerts"]);

    await load4ScreenSettings();
    assert.equal(hasUnsavedSettingsChanges(), true);
    assert.deepEqual(getDirtySettingsSlices(), ["alerts"]);

    feedsShouldFail = false;
    const prevCount = feedsRequests;
    await s4RetryLoadSlice("feeds");
    assert.equal(feedsRequests, prevCount + 1);
    assert.ok(!env.settingsRoot.innerHTML.includes("Unable to load Feed Endpoints"));
    assert.equal(hasUnsavedSettingsChanges(), true);

    await load4ScreenSettings({ force: true });
    assert.equal(hasUnsavedSettingsChanges(), false);
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("load4ScreenSettings fatal error banner includes a working Retry button that reloads settings", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  const env = setupNavGuardDom();
  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "user-token";
  state.currentUser = { uid: "u-1", role: "user" };

  let shouldFail = true;
  globalThis.fetch = async (url) => {
    if (shouldFail) {
      return makeJsonRes({ message: "Database offline" }, 500);
    }
    if (String(url).includes("/api/me/alerts")) {
      return makeJsonRes({ alerts: { feeds: {} }, feedCatalog: [], soundCatalog: [] });
    }
    return makeJsonRes({ contacts: { devices: [] }, dispatcherAvailability: {} });
  };

  try {
    await load4ScreenSettings({ force: true });
    assert.equal(env.settingsRoot.children.length, 1);
    const banner = env.settingsRoot.children[0];
    assert.equal(banner.className, "s4-banner-warn");
    const retryBtn = banner.children.find((c) => c.tagName === "BUTTON");
    assert.ok(retryBtn, "Fatal error banner must contain a Retry button");
    assert.equal(retryBtn.textContent, "Retry");

    shouldFail = false;
    retryBtn.click();
    assert.equal(retryBtn.disabled, true);
    assert.equal(retryBtn.textContent, "Retrying…");

    await new Promise((r) => setTimeout(r, 20));
    assert.ok(env.settingsRoot.innerHTML.includes("s4-workspace"));
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("activateTab and popstate guard unsaved settings changes with Stay, Escape, Discard & Leave, and Save & Leave", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  const env = setupNavGuardDom();
  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "user-token";
  state.currentUser = { uid: "u-1", role: "user" };

  let putShouldFail = false;
  let putCount = 0;

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (opts.method === "PUT" || opts.method === "PATCH") {
      putCount += 1;
      if (putShouldFail) {
        return makeJsonRes({ message: "Save rejected" }, 500);
      }
      return makeJsonRes({ success: true });
    }
    if (u.includes("/api/me/alerts")) {
      return makeJsonRes({
        alerts: { feeds: { nws: { enabled: true } } },
        feedCatalog: [{ id: "nws", label: "NWS", cadenceMinutes: 5, defaultLevel: "urgent", categories: [] }],
        soundCatalog: []
      });
    }
    return makeJsonRes({ contacts: { devices: [] }, dispatcherAvailability: {} });
  };

  try {
    await loadSettingsUnifiedModule();
    initNav();
    await load4ScreenSettings({ force: true });

    s4ToggleUserFeed("nws", false);
    assert.equal(hasUnsavedSettingsChanges(), true);

    activateTab("view-map", true);
    assert.equal(isModalOpen("modal-shared-dialog"), true);
    assert.equal(env.titleEl.textContent, "Unsaved Settings Changes");
    assert.ok(env.msgEl.textContent.includes("Alerts"));
    assert.ok(env.msgEl.textContent.includes("Map"));
    assert.equal(env.panels["view-settings"].classList.contains("active"), true);

    env.cancelBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(isModalOpen("modal-shared-dialog"), false);
    assert.equal(env.panels["view-settings"].classList.contains("active"), true);
    assert.equal(hasUnsavedSettingsChanges(), true);

    activateTab("view-map", true);
    env.doc.dispatchEvent({ type: "keydown", key: "Escape" });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(isModalOpen("modal-shared-dialog"), false);
    assert.equal(env.panels["view-settings"].classList.contains("active"), true);

    putShouldFail = true;
    activateTab("view-map", true);
    env.formEl.dispatchEvent({ type: "submit" });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(putCount, 1);
    assert.equal(env.panels["view-settings"].classList.contains("active"), true);
    assert.equal(hasUnsavedSettingsChanges(), true);

    putShouldFail = false;
    activateTab("view-map", true);
    env.formEl.dispatchEvent({ type: "submit" });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(putCount, 2);
    assert.equal(hasUnsavedSettingsChanges(), false);
    assert.equal(env.panels["view-map"].classList.contains("active"), true);

    activateTab("view-settings", true);
    await new Promise((r) => setTimeout(r, 20));
    s4ToggleUserFeed("nws", false);

    env.win.location.search = "?tab=map";
    env.win.location.href = "http://127.0.0.1:8787/?tab=map";
    env.win.dispatchEvent({ type: "popstate" });
    assert.equal(isModalOpen("modal-shared-dialog"), true);
    env.cancelBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(env.panels["view-settings"].classList.contains("active"), true);
    assert.ok(env.pushedUrls.some((u) => u.includes("tab=settings")));

    activateTab("view-map", true);
    env.secondaryBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(hasUnsavedSettingsChanges(), false);
    assert.equal(env.panels["view-map"].classList.contains("active"), true);
  } finally {
    s4DiscardAll();
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("in-flight mutation busy states disable buttons with Saving/Clearing labels and prevent duplicate requests", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  const env = setupNavGuardDom();
  const airnowInput = new NavGuardElement("input", "s4-secret-airnow");
  airnowInput.value = "AIRNOW_KEY_123";
  const sesKeyInput = new NavGuardElement("input", "s4-secret-ses-key");
  sesKeyInput.value = "AKIA_123";
  const sesSecInput = new NavGuardElement("input", "s4-secret-ses-sec");
  sesSecInput.value = "SECRET_123";
  const batchInput = new NavGuardElement("input", "s4-secret-telegram");
  batchInput.value = "BOT_TOKEN_123";
  env.byId.set("s4-secret-airnow", airnowInput);
  env.byId.set("s4-secret-ses-key", sesKeyInput);
  env.byId.set("s4-secret-ses-sec", sesSecInput);
  env.byId.set("s4-secret-telegram", batchInput);

  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "admin-token";
  state.currentUser = { uid: "admin-1", role: "admin" };

  let activePutDeferred = null;
  let putCalls = 0;

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (opts.method === "PUT" || opts.method === "PATCH") {
      putCalls += 1;
      if (activePutDeferred) {
        return activePutDeferred.promise;
      }
      return makeJsonRes({ success: true, feeds: {}, dispatchers: {} });
    }
    if (u.includes("/api/me/alerts")) {
      return makeJsonRes({
        alerts: { feeds: { nws: { enabled: true } } },
        feedCatalog: [{ id: "nws", label: "NWS", cadenceMinutes: 5, defaultLevel: "urgent", categories: [] }],
        soundCatalog: []
      });
    }
    if (u.includes("/api/me/contacts")) {
      return makeJsonRes({ contacts: { devices: [] }, dispatcherAvailability: {} });
    }
    if (u.includes("/api/admin/feeds")) {
      return makeJsonRes({
        feeds: { feeds: { nws: { enabled: true } }, airnow: { apiKey: { configured: false, source: null } } }
      });
    }
    return makeJsonRes({
      dispatchers: {
        push: { configured: true, serviceAccount: { configured: true, source: "saved" } },
        email: { enabled: true, provider: "ses", configured: false },
        telegram: { enabled: true, configured: false, botToken: { configured: false, source: null } }
      }
    });
  };

  try {
    const feedsSavingHtml = renderFeedsScreen({
      systemFeeds: { feeds: { airnow: { enabled: true } }, airnow: { apiKey: { configured: true, source: "saved" } } },
      catalog: [{ id: "airnow", label: "AirNow", cadenceMinutes: 60, requiresAdminConfig: true }],
      expandedFeedConfigId: "airnow",
      pendingMutations: new Set(["save:feed:airnow.apiKey"])
    });
    assert.match(feedsSavingHtml, /data-click-action="s4SaveSecret"[^>]*disabled>Saving…<\/button>/);
    assert.match(feedsSavingHtml, /data-click-action="s4ClearSecret"[^>]*disabled>Clear<\/button>/);

    const feedsClearingHtml = renderFeedsScreen({
      systemFeeds: { feeds: { airnow: { enabled: true } }, airnow: { apiKey: { configured: true, source: "saved" } } },
      catalog: [{ id: "airnow", label: "AirNow", cadenceMinutes: 60, requiresAdminConfig: true }],
      expandedFeedConfigId: "airnow",
      pendingMutations: new Set(["clear:feed:airnow.apiKey"])
    });
    assert.match(feedsClearingHtml, /data-click-action="s4ClearSecret"[^>]*disabled>Clearing…<\/button>/);

    const dispSesSavingHtml = renderDispatchersScreen({
      systemDispatchers: {
        push: { configured: true, serviceAccount: { configured: true, source: "saved" } },
        email: { enabled: true, provider: "ses", configured: false }
      },
      expandedDispatcherId: "email",
      pendingMutations: new Set(["save:dispatcher:email.ses", "clear:dispatcher:push.serviceAccount"])
    });
    assert.match(dispSesSavingHtml, /data-click-action="s4SaveSesSecrets"[^>]*disabled>Saving…<\/button>/);
    assert.doesNotMatch(
      dispSesSavingHtml,
      /data-click-action="s4ClearSecret"/,
      "Collapsed Mobile Push card must not expose Clear on its inline bar"
    );

    const dispPushClearingHtml = renderDispatchersScreen({
      systemDispatchers: {
        push: { configured: true, serviceAccount: { configured: true, source: "saved" } },
        email: { enabled: true, provider: "ses", configured: false }
      },
      expandedDispatcherId: "push",
      pendingMutations: new Set(["clear:dispatcher:push.serviceAccount"])
    });
    assert.match(dispPushClearingHtml, /data-click-action="s4ClearSecret"[^>]*disabled>Clearing…<\/button>/);

    await load4ScreenSettings({ force: true });
    s4SwitchTab("alerts");
    s4ToggleUserFeed("nws", false);

    activePutDeferred = createDeferredPromise();
    const save1 = s4SaveAll();
    assert.ok(env.settingsRoot.innerHTML.includes("Saving…"));
    assert.match(env.settingsRoot.innerHTML, /data-click-action="s4SaveAll"\s+disabled/);
    const save2 = s4SaveAll();
    assert.equal(await save2, false);
    assert.equal(putCalls, 1);
    activePutDeferred.resolve(makeJsonRes({ success: true }));
    assert.equal(await save1, true);

    activePutDeferred = createDeferredPromise();
    const sec1 = s4SaveSecret("feed", "airnow.apiKey", "s4-secret-airnow");
    const sec2 = s4SaveSecret("feed", "airnow.apiKey", "s4-secret-airnow");
    const clrWhileSaving = s4ClearSecret("feed", "airnow.apiKey");
    await Promise.all([sec2, clrWhileSaving]);
    assert.equal(putCalls, 2);
    activePutDeferred.resolve(makeJsonRes({ feeds: { airnow: { apiKey: { configured: true, source: "saved" } } } }));
    await sec1;

    activePutDeferred = createDeferredPromise();
    const ses1 = s4SaveSesSecrets();
    const ses2 = s4SaveSesSecrets();
    await ses2;
    assert.equal(putCalls, 3);
    activePutDeferred.resolve(
      makeJsonRes({ dispatchers: { email: { enabled: true, provider: "ses", configured: true } } })
    );
    await ses1;

    activePutDeferred = createDeferredPromise();
    const batch1 = s4SaveSecretBatch("dispatcher", [{ fieldPath: "telegram.botToken", inputId: "s4-secret-telegram" }]);
    const batch2 = s4SaveSecretBatch("dispatcher", [{ fieldPath: "telegram.botToken", inputId: "s4-secret-telegram" }]);
    await batch2;
    assert.equal(putCalls, 4);
    activePutDeferred.resolve(
      makeJsonRes({
        dispatchers: { telegram: { configured: true, botToken: { configured: true, source: "saved" } } }
      })
    );
    await batch1;

    activePutDeferred = createDeferredPromise();
    const clear1 = s4ClearSecret("dispatcher", "push.serviceAccount");
    assert.equal(isModalOpen("modal-shared-dialog"), true);
    env.formEl.dispatchEvent({ type: "submit" });
    await Promise.resolve();
    const clear2 = s4ClearSecret("dispatcher", "push.serviceAccount");
    assert.equal(await clear2, false);
    assert.equal(putCalls, 5);
    activePutDeferred.resolve(
      makeJsonRes({ dispatchers: { push: { configured: false, serviceAccount: { configured: false, source: null } } } })
    );
    assert.equal(await clear1, true);
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("Mobile Push card hides Clear when collapsed and shows Clear inside expanded drawer only when configured", () => {
  const collapsedConfiguredHtml = renderDispatchersScreen({
    systemDispatchers: {
      push: { configured: true, serviceAccount: { configured: true, source: "saved" } }
    },
    expandedDispatcherId: null,
    subPage: "push"
  });
  assert.ok(collapsedConfiguredHtml.includes("Replace"));
  assert.doesNotMatch(
    collapsedConfiguredHtml,
    /data-click-action="s4ClearSecret"/,
    "Collapsed Mobile Push card must not render a Clear button"
  );

  const collapsedUnconfiguredHtml = renderDispatchersScreen({
    systemDispatchers: {
      push: { configured: false, serviceAccount: { configured: false, source: null } }
    },
    expandedDispatcherId: null,
    subPage: "push"
  });
  assert.ok(collapsedUnconfiguredHtml.includes("Add Key"));
  assert.doesNotMatch(collapsedUnconfiguredHtml, /data-click-action="s4ClearSecret"/);

  const expandedConfiguredHtml = renderDispatchersScreen({
    systemDispatchers: {
      push: { configured: true, serviceAccount: { configured: true, source: "saved" } }
    },
    expandedDispatcherId: "push",
    subPage: "push"
  });
  assert.match(
    expandedConfiguredHtml,
    /s4-endpoint-drawer[\s\S]*data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push\.serviceAccount"/
  );

  const expandedUnconfiguredHtml = renderDispatchersScreen({
    systemDispatchers: {
      push: { configured: false, serviceAccount: { configured: false, source: null } }
    },
    expandedDispatcherId: "push",
    subPage: "push"
  });
  assert.doesNotMatch(
    expandedUnconfiguredHtml,
    /data-click-action="s4ClearSecret"/,
    "Expanded Mobile Push drawer must omit Clear when no credential is configured"
  );
});

test("s4ClearSecret requires danger confirmation with Cancel focused, aborts on cancel/Escape, and preserves unsaved edits on confirm", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  const env = setupNavGuardDom();
  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "admin-token";
  state.currentUser = { uid: "admin-1", role: "admin" };

  const putCalls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (opts.method === "PUT") {
      const body = opts.body ? JSON.parse(opts.body) : null;
      putCalls.push({ url: u, body });
      if (u.includes("/api/admin/feeds")) {
        return makeJsonRes({
          feeds: {
            feeds: { nws: { enabled: true }, airnow: { enabled: true } },
            airnow: { apiKey: { configured: false, source: null } }
          }
        });
      }
      return makeJsonRes({
        dispatchers: {
          push: { configured: false, serviceAccount: { configured: false, source: null } },
          email: {
            enabled: false,
            provider: "ses",
            from: "server-old@example.com",
            sesRegion: "us-east-1",
            configured: false
          }
        }
      });
    }
    if (u.includes("/api/me/alerts")) {
      return makeJsonRes({
        alerts: { feeds: { nws: { enabled: true } } },
        feedCatalog: [{ id: "airnow", label: "EPA AirNow", cadenceMinutes: 60, requiresAdminConfig: true }],
        soundCatalog: []
      });
    }
    if (u.includes("/api/me/contacts")) {
      return makeJsonRes({ contacts: { devices: [] }, dispatcherAvailability: {} });
    }
    if (u.includes("/api/admin/feeds")) {
      return makeJsonRes({
        feeds: {
          feeds: { airnow: { enabled: true } },
          airnow: { apiKey: { configured: true, source: "saved" } }
        }
      });
    }
    return makeJsonRes({
      dispatchers: {
        push: { configured: true, serviceAccount: { configured: true, source: "saved" } },
        email: {
          enabled: false,
          provider: "ses",
          from: "server-old@example.com",
          sesRegion: "us-east-1",
          configured: false
        }
      }
    });
  };

  try {
    await load4ScreenSettings({ force: true });
    s4SwitchTab("dispatchers", "push");
    assert.ok(env.settingsRoot.innerHTML.includes("Saved (••••••••)"));

    // Dirty an unrelated dispatcher edit to ensure clear preserves unsaved edits
    s4UpdateDispatcherField("email.from", "unsaved-ops@example.com");
    assert.equal(hasUnsavedSettingsChanges(), true);

    // 1. Cancel dialog -> zero network requests, badge intact
    const cancelPromise = s4ClearSecret("dispatcher", "push.serviceAccount");
    assert.equal(isModalOpen("modal-shared-dialog"), true);
    assert.equal(env.confirmBtn.classList.contains("btn-danger"), true);
    assert.equal(env.doc.activeElement, env.cancelBtn, "Cancel button must be focused by default");
    assert.ok(env.titleEl.textContent.includes("Mobile Push Service Account JSON"));
    assert.match(env.msgEl.textContent, /write-only credentials cannot be recovered/i);
    env.cancelBtn.click();
    assert.equal(await cancelPromise, false);
    assert.equal(putCalls.length, 0);
    assert.ok(env.settingsRoot.innerHTML.includes("Saved (••••••••)"));

    // 2. Modal dismiss (Escape/backdrop/close) -> zero network requests, badge intact
    const dismissPromise = s4ClearSecret("dispatcher", "push.serviceAccount");
    assert.equal(isModalOpen("modal-shared-dialog"), true);
    closeModal("modal-shared-dialog");
    assert.equal(await dismissPromise, false);
    assert.equal(putCalls.length, 0);
    assert.ok(env.settingsRoot.innerHTML.includes("Saved (••••••••)"));

    // 3. Confirm -> sends { clear: true }, updates badge, preserves unsaved edits
    const confirmPromise = s4ClearSecret("dispatcher", "push.serviceAccount");
    assert.equal(isModalOpen("modal-shared-dialog"), true);
    env.formEl.dispatchEvent({ type: "submit" });
    assert.equal(await confirmPromise, true);
    assert.equal(putCalls.length, 1);
    assert.ok(putCalls[0].url.endsWith("/api/admin/dispatchers"));
    assert.deepEqual(putCalls[0].body, { push: { serviceAccount: { clear: true } } });
    assert.ok(env.settingsRoot.innerHTML.includes("Not configured"));
    assert.equal(hasUnsavedSettingsChanges(), true);
    s4SwitchTab("dispatchers", "gateways");
    assert.ok(env.settingsRoot.innerHTML.includes("unsaved-ops@example.com"));

    // 4. Feed scope (AirNow) also gates behind danger confirmation
    const feedConfirmPromise = s4ClearSecret("feed", "airnow.apiKey");
    assert.equal(isModalOpen("modal-shared-dialog"), true);
    assert.equal(env.confirmBtn.classList.contains("btn-danger"), true);
    assert.equal(env.doc.activeElement, env.cancelBtn);
    assert.ok(env.titleEl.textContent.includes("AirNow API Key"));
    env.formEl.dispatchEvent({ type: "submit" });
    assert.equal(await feedConfirmPromise, true);
    assert.equal(putCalls.length, 2);
    assert.ok(putCalls[1].url.endsWith("/api/admin/feeds"));
    assert.deepEqual(putCalls[1].body, { airnow: { apiKey: { clear: true } } });
  } finally {
    s4DiscardAll();
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("s4SaveSesSecrets merges SES credential metadata without overwriting unsaved Dispatchers edits", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  const env = setupNavGuardDom();
  const sesKeyInput = new NavGuardElement("input", "s4-secret-ses-key");
  sesKeyInput.value = "AKIA_NEW_KEY";
  const sesSecInput = new NavGuardElement("input", "s4-secret-ses-sec");
  sesSecInput.value = "SECRET_NEW_VAL";
  env.byId.set("s4-secret-ses-key", sesKeyInput);
  env.byId.set("s4-secret-ses-sec", sesSecInput);

  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "admin-token";
  state.currentUser = { uid: "admin-1", role: "admin" };

  const putCalls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (opts.method === "PATCH" && u.includes("/api/admin/dispatchers")) {
      putCalls.push(JSON.parse(opts.body));
      return makeJsonRes({
        dispatchers: {
          email: {
            enabled: false,
            provider: "ses",
            from: "stale-server@example.com",
            sesRegion: "us-east-1",
            configured: true,
            sesKeyId: { configured: true, source: "saved" },
            sesSecret: { configured: true, source: "saved" }
          }
        }
      });
    }
    if (u.includes("/api/me/alerts")) {
      return makeJsonRes({ alerts: { feeds: {} }, feedCatalog: [], soundCatalog: [] });
    }
    if (u.includes("/api/me/contacts")) {
      return makeJsonRes({ contacts: { devices: [] }, dispatcherAvailability: {} });
    }
    if (u.includes("/api/admin/feeds")) {
      return makeJsonRes({ feeds: { feeds: {} } });
    }
    return makeJsonRes({
      dispatchers: {
        push: { configured: true, serviceAccount: { configured: true, source: "saved" } },
        email: {
          enabled: false,
          provider: "ses",
          from: "stale-server@example.com",
          sesRegion: "us-east-1",
          configured: false,
          sesKeyId: { configured: false, source: null },
          sesSecret: { configured: false, source: null }
        }
      }
    });
  };

  try {
    await load4ScreenSettings({ force: true });
    s4SwitchTab("dispatchers", "gateways");
    s4ToggleDispatcherConfig("email");
    s4UpdateDispatcherField("email.enabled", true);
    s4UpdateDispatcherField("email.from", "alerts-ops@farwarn.org");
    s4UpdateDispatcherField("email.sesRegion", "us-west-2");

    await s4SaveSesSecrets();

    assert.equal(putCalls.length, 1);
    assert.deepEqual(putCalls[0], {
      email: {
        sesKeyId: { value: "AKIA_NEW_KEY" },
        sesSecret: { value: "SECRET_NEW_VAL" }
      }
    });
    assert.equal(sesKeyInput.value, "", "AWS Access Key ID input must clear after save");
    assert.equal(sesSecInput.value, "", "AWS Secret Access Key input must clear after save");
    assert.equal(hasUnsavedSettingsChanges(), true, "Dirty state must remain intact after SES save");
    assert.deepEqual(getDirtySettingsSlices(), ["dispatchers"]);
    assert.ok(
      env.settingsRoot.innerHTML.includes("alerts-ops@farwarn.org"),
      "Unsaved email.from must survive SES save"
    );
    assert.match(
      env.settingsRoot.innerHTML,
      /<option value="us-west-2" selected>/,
      "Unsaved email.sesRegion must survive SES save"
    );
    assert.ok(env.settingsRoot.innerHTML.includes("Saved (••••••••)"), "SES credential badge must update to Saved");
    assert.ok(
      !env.settingsRoot.innerHTML.includes("stale-server@example.com"),
      "Server slice must not overwrite unsaved from"
    );
    assert.match(
      env.settingsRoot.innerHTML,
      /<input type="checkbox" aria-label="Enable Email Gateway" checked/,
      "Unsaved email.enabled toggle must survive SES save"
    );
  } finally {
    s4DiscardAll();
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("s4SaveAll omits auth from PATCH /api/admin/feeds and s4OpenUsersAccessPolicy guards dirty edits", async () => {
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

    // Save feeds and verify PATCH /api/admin/feeds sends only the sparse diff and omits auth
    await unified.s4SaveAll();
    const patchFeedCall = fetchCalls.find((c) => c.url.endsWith("/api/admin/feeds") && c.method === "PATCH");
    assert.ok(patchFeedCall, "Expected PATCH /api/admin/feeds call");
    assert.deepEqual(patchFeedCall.body, { feedStaleThresholdMinutes: 45 });
    assert.equal("auth" in patchFeedCall.body, false, "PATCH /api/admin/feeds must omit auth");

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

// ---------------------------------------------------------------------------
// Hazard grouping, completeness and search
// ---------------------------------------------------------------------------
const GROUPING_ALERTS = {
  mobileAlertProfile: {
    tiers: {},
    categoryDefaults: {},
    eventOverrides: { "nws:Freeze Warning": "critical" }
  }
};
const renderList = (options) =>
  renderAlertsFeedList({ userAlerts: GROUPING_ALERTS, catalog: HAZARD_CATALOG, ...options });
const shownEvents = (html) =>
  [...html.matchAll(/data-action="s4-set-event-override" data-event-key="([^"]+)"/g)].map((m) =>
    m[1].replace(/^nws:/, "")
  );

test("every alert, level picker and detection setting appears exactly once", () => {
  const html = renderAlertsScreen({
    userAlerts: GROUPING_ALERTS,
    catalog: HAZARD_CATALOG,
    expandedFeedIds: expandAll(HAZARD_CATALOG)
  });
  const attrs = (pattern) => [...html.matchAll(pattern)].map((m) => m[1]).sort();
  const events = HAZARD_CATALOG.flatMap((f) => f.categories.flatMap((c) => (c.events || []).map((e) => e.key)));
  assert.deepEqual(attrs(/data-action="s4-set-event-override" data-event-key="([^"]+)"/g), [...events].sort());
  assert.deepEqual(
    attrs(/data-action="s4-update-lifecycle" data-event-key="([^"]+)"/g),
    [...events, ...events].sort(),
    "Updates and Ended for each alert"
  );
  assert.deepEqual(
    attrs(/data-change-action="s4SetFeedDefaultLevel" data-action-arg="([^"]+)"/g),
    HAZARD_CATALOG.map((f) => f.id).sort()
  );
  assert.deepEqual(
    attrs(/data-change-action="s4SetCategoryDefaultLevel" data-action-arg="([^"]+)"/g),
    HAZARD_CATALOG.filter((f) => f.categories.length > 1)
      .flatMap((f) => f.categories.map((c) => c.id))
      .sort()
  );
  assert.deepEqual(
    attrs(/(?:data-threshold-path|data-change-action="s4UpdateThreshold(?:Auto|Number)" data-action-arg)="([^"]+)"/g),
    HAZARD_CATALOG.flatMap((f) => (f.thresholds || []).map((t) => t.path)).sort()
  );
});

test("Settings lists endpoints at the top level, in catalog order", () => {
  const { html } = renderList({});
  assert.deepEqual(
    [...html.matchAll(/data-feed-id="([^"]+)"/g)].map((m) => m[1]),
    HAZARD_CATALOG.map((f) => f.id)
  );
  assert.doesNotMatch(html, /<h[2-4]/, "no headings above the endpoints");
});

test("every alert in the catalog has a sub-category and an icon, and new ones fall back to a general group", () => {
  for (const feed of HAZARD_CATALOG) {
    assert.notEqual(feedIconName(feed.id), "alert", feed.id);
    for (const cat of feed.categories) {
      assert.notEqual(categoryIconName(cat, feed.id), "alert", cat.id);
      const groups = groupCategoryEvents(cat, feed.id);
      assert.ok(!groups.some((g) => g.label === "Other"), `${cat.id} has an alert no hazard names`);
      assert.equal(groups.flatMap((g) => g.events).length, (cat.events || []).length);
    }
  }

  const severe = HAZARD_CATALOG[0].categories.find((c) => c.id === "nws_severe");
  const added = { key: "nws:Meteor Warning", label: "Meteor Warning" };
  assert.deepEqual(groupCategoryEvents({ ...severe, events: [...severe.events, added] }, "nws").at(-1), {
    label: "Other",
    icon: "alert",
    events: [added]
  });
  assert.equal(feedIconName("brand_new"), "alert");
});

test("search and filters open the right groups and show only the matching alerts", () => {
  assert.deepEqual(shownEvents(renderList({}).html), [], "collapsed until opened or searched");

  assert.deepEqual(shownEvents(renderList({ search: "blizzard warning" }).html), ["Blizzard Warning"]);
  const tornado = renderList({ search: "tornado" });
  assert.deepEqual(shownEvents(tornado.html), ["Tornado Emergency", "Tornado Warning", "Tornado Watch"]);
  assert.equal(tornado.filteredCount, 1);
  assert.ok(tornado.html.includes("3 of 8 alerts"));

  // A category or feed name shows what belongs to it
  assert.ok(shownEvents(renderList({ search: "winter weather" }).html).includes("Winter Weather Advisory"));
  const feedByName = renderList({ search: "usgs" });
  assert.ok(feedByName.html.includes('data-feed-id="usgs"'));
  assert.equal(feedByName.filteredCount, 1);

  assert.deepEqual(shownEvents(renderList({ filterLevel: "customized" }).html), ["Freeze Warning"]);
  assert.deepEqual(shownEvents(renderList({ filterLevel: "standard", search: "freeze warning" }).html), []);
  assert.ok(renderList({ search: "zzz" }).html.includes("No alerts match"));

  // A match can still be closed by hand
  const closed = renderList({ search: "tornado", narrowToggledIds: new Set(["cat:nws_severe"]) });
  assert.deepEqual(shownEvents(closed.html), []);
});

test("renderFeedsScreen emits .s4-status-pill.error on runtime failures and design tokens are enforced in CSS/HTML", () => {
  const feedsHtml = renderFeedsScreen({
    systemFeeds: {
      feeds: { nws: { enabled: true }, airnow: { enabled: true } }
    },
    catalog: SAMPLE_CATALOG,
    liveFeedStatus: {
      nws: { ok: false, error: "503 Upstream", unreachableMins: 6 }
    }
  });

  assert.ok(feedsHtml.includes('class="s4-status-pill error"'));
  assert.equal(feedsHtml.includes('class="s4-status-pill err"'), false);

  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(testDir, "..", "style.css"), "utf-8");
  const indexHtml = fs.readFileSync(path.resolve(testDir, "..", "index.html"), "utf-8");

  // .s4-mobile-switcher uses dynamic columns rather than hardcoded 4 columns
  const mobileSwitcherBlock = css.match(/\.s4-mobile-switcher\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(mobileSwitcherBlock.includes("grid-auto-flow: column"));
  assert.equal(mobileSwitcherBlock.includes("repeat(4, 1fr)"), false);

  // .s4-help-trigger and .s4-test-strip-action use --control-min-touch-target
  const helpTriggerBlock = css.match(/\.s4-help-trigger\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(helpTriggerBlock.includes("var(--control-min-touch-target)"));
  const stripActionBlock = css.match(/\.s4-test-strip-action\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(stripActionBlock.includes("var(--control-min-touch-target)"));

  // #modal-export-settings uses CSS classes without raw inline hex/rgba colors or sub-12px fonts
  const exportModalMatch = indexHtml.match(/<div id="modal-export-settings"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/);
  assert.ok(exportModalMatch, "Expected #modal-export-settings markup");
  const exportModalHtml = exportModalMatch[0];
  assert.equal(exportModalHtml.includes("rgba("), false);
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(exportModalHtml), false);
  assert.ok(exportModalHtml.includes('class="export-settings-action-box"'));
});

test("non-admin 4-screen settings renders 2-tab .s4-mobile-switcher with data-tab-count=2", async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevLocalStorage = globalThis.localStorage;
  const prevUser = state.currentUser;

  try {
    const rootEl = {
      innerHTML: "",
      dataset: {},
      addEventListener() {},
      contains: () => true,
      querySelector: () => null
    };
    state.currentUser = { uid: "viewer-1", email: "viewer@example.com", role: "viewer" };
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.window = {
      location: { search: "", pathname: "/", origin: "http://localhost" },
      history: { replaceState() {} },
      addEventListener() {}
    };
    globalThis.document = {
      getElementById: (id) => (id === "settings-4screen-root" ? rootEl : null),
      addEventListener() {}
    };
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith("/api/me/alerts")) {
        return new Response(
          JSON.stringify({
            alerts: { quietHours: {}, allClear: {}, mobileAlertProfile: {} },
            catalog: SAMPLE_CATALOG,
            soundCatalog: []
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
      return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
    };

    await load4ScreenSettings();

    assert.ok(rootEl.innerHTML.includes('class="s4-mobile-switcher"'));
    assert.ok(rootEl.innerHTML.includes('data-tab-count="2"'));
    const tabMatches = rootEl.innerHTML.match(/class="s4-mobile-seg\b/g) || [];
    assert.equal(tabMatches.length, 2);
  } finally {
    state.currentUser = prevUser;
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevLocalStorage;
  }
});

test("s4SaveAll sends sparse PATCH diffs, refreshes concurrent server changes, and falls back to GET-merge-PUT on 405", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;

  const env = setupNavGuardDom();
  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "admin-token";
  state.currentUser = { uid: "admin-1", role: "admin" };

  const requests = [];
  let refusePatch = false;

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    const body = opts.body ? JSON.parse(opts.body) : null;
    requests.push({ url: u, method, body });

    if (method === "PATCH" && refusePatch) {
      return makeJsonRes({ error: "method_not_allowed" }, 405);
    }

    if (u.includes("/api/me/alerts")) {
      if (method === "PATCH") {
        // Simulate another device concurrently changing earthquakes.minMagnitude to 6.0
        return makeJsonRes({
          success: true,
          alerts: {
            feeds: { nws: { enabled: false }, usgs: { enabled: true } },
            earthquakes: { minMagnitude: 6.0, maxRadiusMiles: 100 },
            mobileAlertProfile: { eventOverrides: {} }
          }
        });
      }
      if (method === "PUT") {
        return makeJsonRes({ success: true, alerts: body.alerts });
      }
      return makeJsonRes({
        alerts: {
          feeds: { nws: { enabled: true }, usgs: { enabled: true } },
          earthquakes: { minMagnitude: refusePatch ? 6.5 : 4.5, maxRadiusMiles: 100 },
          mobileAlertProfile: { eventOverrides: { "nws:Flood Advisory": "off" } }
        },
        feedCatalog: SAMPLE_CATALOG,
        soundCatalog: []
      });
    }
    if (u.includes("/api/me/contacts")) {
      return makeJsonRes({
        contacts: {
          email: { enabled: false, destination: "ops@example.com", levels: ["critical"] },
          devices: [{ token: "keep-device", deviceName: "Phone", platform: "android" }]
        },
        dispatcherAvailability: {}
      });
    }
    if (u.includes("/api/admin/feeds")) {
      return makeJsonRes({ feeds: { feeds: { nws: { enabled: true } }, feedStaleThresholdMinutes: 20 } });
    }
    return makeJsonRes({ dispatchers: { push: { configured: true }, email: { enabled: false, provider: "ses" } } });
  };

  try {
    await load4ScreenSettings({ force: true });
    requests.length = 0;

    // 1. Normal sparse PATCH path
    s4ToggleUserFeed("nws", false);
    const saved = await s4SaveAll();
    assert.equal(saved, true);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, "PATCH");
    assert.deepEqual(requests[0].body, { alerts: { feeds: { nws: { enabled: false } } } });
    assert.equal(hasUnsavedSettingsChanges(), false);

    // 2. Older server refuses PATCH with 405 -> GET fresh -> merge sparse diff -> PUT
    refusePatch = true;
    requests.length = 0;
    s4ToggleUserFeed("usgs", false);
    const fallbackSaved = await s4SaveAll();
    assert.equal(fallbackSaved, true);
    assert.deepEqual(
      requests.map((r) => r.method),
      ["PATCH", "GET", "PUT"]
    );
    assert.deepEqual(requests[0].body, { alerts: { feeds: { usgs: { enabled: false } } } });
    // PUT must preserve the fresh server's earthquakes.minMagnitude (6.5) while applying usgs.enabled=false
    assert.equal(requests[2].body.alerts.earthquakes.minMagnitude, 6.5);
    assert.equal(requests[2].body.alerts.feeds.usgs.enabled, false);
  } finally {
    s4DiscardAll();
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});

test("s4SaveAll keeps what saved when another part fails, and edits made while saving", async () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  const origUser = state.currentUser;
  const env = setupNavGuardDom();
  globalThis.document = env.doc;
  globalThis.window = env.win;
  state.authToken = "admin-token";
  state.currentUser = { uid: "admin-1", role: "admin" };

  const server = {
    alerts: { feeds: { nws: { enabled: true }, usgs: { enabled: true } } },
    feeds: { feeds: { nws: { enabled: true } }, feedStaleThresholdMinutes: 20 }
  };
  const patches = [];
  let failFeeds = true;
  let duringSave = null;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (opts.method === "PATCH") patches.push({ path: new URL(u, "https://x.test").pathname, body });
    if (u.includes("/api/me/alerts")) {
      if (opts.method === "PATCH") {
        server.alerts = applyJsonMergePatch(server.alerts, body.alerts);
        duringSave?.();
      }
      return makeJsonRes({
        alerts: server.alerts,
        feedStatus: server.feeds.feeds,
        feedCatalog: SAMPLE_CATALOG,
        soundCatalog: []
      });
    }
    if (u.includes("/api/admin/feeds")) {
      if (opts.method === "PATCH") {
        if (failFeeds) return makeJsonRes({ message: "Save rejected" }, 500);
        server.feeds = applyJsonMergePatch(server.feeds, body);
      }
      return makeJsonRes({ feeds: server.feeds });
    }
    if (u.includes("/api/me/contacts")) return makeJsonRes({ contacts: {}, dispatcherAvailability: {} });
    return makeJsonRes({ dispatchers: {} });
  };

  try {
    await load4ScreenSettings({ force: true });
    s4ToggleUserFeed("nws", false);
    s4ToggleAdminFeed("nws", false);
    assert.equal(await s4SaveAll(), false);
    assert.equal(hasUnsavedSettingsChanges(), true);

    // Trying again sends only the part that failed.
    failFeeds = false;
    patches.length = 0;
    assert.equal(await s4SaveAll(), true);
    assert.deepEqual(patches, [{ path: "/api/admin/feeds", body: { feeds: { nws: { enabled: false } } } }]);
    assert.equal(hasUnsavedSettingsChanges(), false);

    // An edit made while saving stays, still unsaved, and goes out next time.
    patches.length = 0;
    duringSave = () => {
      duringSave = null;
      s4ToggleUserFeed("usgs", false);
    };
    s4ToggleUserFeed("nws", true);
    assert.equal(await s4SaveAll(), true);
    assert.equal(hasUnsavedSettingsChanges(), true);
    assert.equal(await s4SaveAll(), true);
    assert.deepEqual(
      patches.map((p) => p.body.alerts),
      [{ feeds: { nws: { enabled: true } } }, { feeds: { usgs: { enabled: false } } }]
    );
    assert.equal(hasUnsavedSettingsChanges(), false);
  } finally {
    s4DiscardAll();
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.fetch = origFetch;
    state.authToken = origToken;
    state.currentUser = origUser;
  }
});
