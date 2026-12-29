// web/tests/feed_diagnostics_recovery.test.js
// Tests for Feed Diagnostics modal admin recovery controls (Force Poll Now, Feed Settings)
// and Admin Settings -> Feeds Force Poll All Feeds handler.

import assert from "node:assert/strict";
import test from "node:test";
import { renderFeedsScreen } from "../src/admin/settings_feeds.js";
import { load4ScreenSettings, s4ForcePollAllFeeds, s4SwitchTab } from "../src/admin/settings_unified.js";
import {
  closeFeedDiagnosticsModal,
  forcePollFeedsFromDiagnostics,
  openFeedSettingsFromDiagnostics,
  showFeedDiagnosticsModal
} from "../src/alerts/alerts.js";
import { state } from "../src/core/state.js";

function createFakeElement(id = "", tagName = "DIV") {
  const classes = new Set();
  const attrs = new Map();
  return {
    id,
    tagName,
    style: { display: "" },
    dataset: {},
    hidden: false,
    disabled: false,
    innerHTML: "",
    textContent: "",
    classList: {
      add: (...c) => {
        for (const item of c) classes.add(item);
      },
      remove: (...c) => {
        for (const item of c) classes.delete(item);
      },
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) {
          classes.add(c);
        } else {
          classes.delete(c);
        }
      },
      contains: (c) => classes.has(c)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    removeAttribute: (k) => attrs.delete(k),
    focus: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    contains: () => false
  };
}

function setupDiagnosticsDom() {
  const elements = {
    "modal-feed-diagnostics": createFakeElement("modal-feed-diagnostics"),
    "feed-diagnostics-content": createFakeElement("feed-diagnostics-content"),
    "btn-feed-diag-settings": createFakeElement("btn-feed-diag-settings", "BUTTON"),
    "btn-feed-diag-force-poll": createFakeElement("btn-feed-diag-force-poll", "BUTTON"),
    "btn-feed-diag-force-poll-label": createFakeElement("btn-feed-diag-force-poll-label", "SPAN"),
    "feed-status-bar": createFakeElement("feed-status-bar"),
    "alert-list": createFakeElement("alert-list")
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevFetch = globalThis.fetch;

  globalThis.document = {
    getElementById: (id) => elements[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    activeElement: null,
    body: {
      classList: { add: () => {}, remove: () => {}, toggle: () => {} },
      appendChild: () => {}
    },
    createElement: (tag) => createFakeElement("", tag.toUpperCase())
  };

  globalThis.window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    innerWidth: 1280
  };

  return {
    elements,
    restore: () => {
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.fetch = prevFetch;
    }
  };
}

test("showFeedDiagnosticsModal hides Force Poll Now and Feed Settings for non-admin users and shows them for admins", () => {
  const { elements, restore } = setupDiagnosticsDom();
  const prevUser = state.currentUser;
  const prevStatus = state.currentFeedStatus;

  try {
    state.currentFeedStatus = {
      lastRun: "2026-12-26T14:45:00.000Z",
      feeds: {
        nws: { ok: true, count: 12 },
        airnow: { ok: false, isStale: true, status: "stale", unreachableMins: 24, error: "HTTP 401 Invalid API Key" },
        space: { ok: false, isStale: false, unreachableMins: 8, error: "Upstream timeout" }
      }
    };

    // Non-admin operator sees read-only telemetry table with admin buttons hidden
    state.currentUser = { uid: "u-operator", role: "user", email: "op@example.com" };
    showFeedDiagnosticsModal();
    assert.equal(elements["btn-feed-diag-settings"].style.display, "none");
    assert.equal(elements["btn-feed-diag-settings"].hidden, true);
    assert.equal(elements["btn-feed-diag-force-poll"].style.display, "none");
    assert.equal(elements["btn-feed-diag-force-poll"].hidden, true);
    assert.match(elements["feed-diagnostics-content"].innerHTML, /Stale \(24m\)/);
    assert.match(elements["feed-diagnostics-content"].innerHTML, /Degraded \(8m\)/);

    // Admin sees both Feed Settings and Force Poll Now enabled
    state.currentUser = { uid: "u-admin", role: "admin", email: "admin@example.com" };
    showFeedDiagnosticsModal();
    assert.equal(elements["btn-feed-diag-settings"].style.display, "");
    assert.equal(elements["btn-feed-diag-settings"].hidden, false);
    assert.equal(elements["btn-feed-diag-force-poll"].style.display, "");
    assert.equal(elements["btn-feed-diag-force-poll"].hidden, false);
    assert.equal(elements["btn-feed-diag-force-poll"].disabled, false);
  } finally {
    closeFeedDiagnosticsModal();
    state.currentUser = prevUser;
    state.currentFeedStatus = prevStatus;
    restore();
  }
});

test("forcePollFeedsFromDiagnostics disables button while in flight, refreshes status bar & table, and surfaces 429 retryAfter", async () => {
  const { elements, restore } = setupDiagnosticsDom();
  const prevUser = state.currentUser;
  const prevStatus = state.currentFeedStatus;
  const prevToken = state.authToken;

  try {
    state.currentUser = { uid: "u-admin", role: "admin" };
    state.authToken = "test-token";
    state.currentFeedStatus = {
      lastRun: "2026-12-26T14:45:00.000Z",
      feeds: {
        nws: { ok: false, isStale: true, status: "stale", unreachableMins: 24, error: "Timeout" }
      }
    };

    let resolvePoll;
    const pollPromise = new Promise((resolve) => {
      resolvePoll = resolve;
    });
    const calls = [];

    globalThis.fetch = async (url, init = {}) => {
      calls.push({ url: String(url), method: init.method || "GET" });
      if (String(url).includes("/api/admin/feeds/poll")) {
        return pollPromise;
      }
      if (String(url).includes("/api/alerts")) {
        return new Response(
          JSON.stringify({
            alerts: [],
            tropicalStorms: [],
            feedStatus: {
              lastRun: "2026-12-26T14:50:00.000Z",
              activeFeeds: 10,
              totalFeeds: 10,
              feeds: { nws: { ok: true, count: 5 } }
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    };

    showFeedDiagnosticsModal();
    const pending = forcePollFeedsFromDiagnostics();

    // Button must be disabled with Polling… label while in flight, and duplicate call is ignored
    assert.equal(elements["btn-feed-diag-force-poll"].disabled, true);
    assert.equal(elements["btn-feed-diag-force-poll-label"].textContent, "Polling…");
    assert.equal(await forcePollFeedsFromDiagnostics(), false);

    resolvePoll(
      new Response(
        JSON.stringify({
          success: true,
          polledAt: "2026-12-26T14:50:00.000Z",
          feedStatus: {
            lastRun: "2026-12-26T14:50:00.000Z",
            activeFeeds: 10,
            totalFeeds: 10,
            feeds: { nws: { ok: true, count: 5 } }
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const ok = await pending;
    assert.equal(ok, true);
    assert.equal(elements["btn-feed-diag-force-poll"].disabled, false);
    assert.equal(elements["btn-feed-diag-force-poll-label"].textContent, "Force Poll Now");
    assert.equal(elements["feed-status-bar"].dataset.feedState, "ok");
    assert.match(elements["feed-diagnostics-content"].innerHTML, /Force poll complete/);
    assert.equal(
      calls.filter((c) => c.url.includes("/api/admin/feeds/poll")).length,
      1,
      "Duplicate click during in-flight sweep must not send a second POST"
    );

    // Verify HTTP 429 surfaces retryAfter seconds in the modal
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: "rate_limited",
          message: "Too many force-poll requests.",
          retryAfter: 42
        }),
        { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "42" } }
      );

    const rateLimited = await forcePollFeedsFromDiagnostics();
    assert.equal(rateLimited, false);
    assert.match(elements["feed-diagnostics-content"].innerHTML, /42s/);
    assert.match(elements["feed-diagnostics-content"].innerHTML, /feed-diag-feedback is-error/);
  } finally {
    closeFeedDiagnosticsModal();
    state.currentUser = prevUser;
    state.currentFeedStatus = prevStatus;
    state.authToken = prevToken;
    restore();
  }
});

test("openFeedSettingsFromDiagnostics closes modal and navigates to view-settings with feeds tab", () => {
  const { elements, restore } = setupDiagnosticsDom();
  const prevUser = state.currentUser;

  try {
    const activated = [];
    globalThis.window.activateTab = (view, updateUrl, opts) => {
      activated.push({ view, updateUrl, opts });
    };

    // Non-admin cannot invoke
    state.currentUser = { uid: "u-op", role: "user" };
    assert.equal(openFeedSettingsFromDiagnostics(), false);
    assert.equal(activated.length, 0);

    // Admin closes modal and opens Settings -> Feeds
    state.currentUser = { uid: "u-admin", role: "admin" };
    showFeedDiagnosticsModal();
    assert.equal(openFeedSettingsFromDiagnostics(), true);
    assert.equal(elements["modal-feed-diagnostics"].style.display, "none");
    assert.deepEqual(activated, [{ view: "view-settings", updateUrl: true, opts: { settingsTab: "feeds" } }]);
  } finally {
    state.currentUser = prevUser;
    restore();
  }
});

test("renderFeedsScreen and s4ForcePollAllFeeds render Force Poll All Feeds, show rate-limit feedback, and refresh live feed status", async () => {
  const html = renderFeedsScreen({
    systemFeeds: { feeds: { nws: { enabled: true } } },
    catalog: [{ id: "nws", label: "NOAA NWS Alerts", cadenceMinutes: 2, requiresAdminConfig: true }],
    testingKeys: new Set(["feed:poll_all"])
  });
  assert.match(html, /data-click-action="s4ForcePollAllFeeds"/);
  assert.match(html, /Polling All Feeds…/);
  assert.match(html, /disabled/);

  const root = createFakeElement("settings-4screen-root");
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevFetch = globalThis.fetch;
  const prevUser = state.currentUser;
  const prevStatus = state.currentFeedStatus;
  const prevToken = state.authToken;

  globalThis.document = {
    getElementById: (id) => (id === "settings-4screen-root" ? root : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    activeElement: null,
    body: { classList: { add: () => {}, remove: () => {} }, appendChild: () => {} },
    createElement: (tag) => createFakeElement("", tag.toUpperCase())
  };
  globalThis.window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    innerWidth: 1280,
    renderFeedStatusBar: () => {},
    loadActiveAlerts: async () => {}
  };

  try {
    state.currentUser = { uid: "u-admin", role: "admin" };
    state.authToken = "test-token";
    state.currentFeedStatus = {
      lastRun: "2026-12-26T14:40:00.000Z",
      feeds: { nws: { ok: false, error: "Upstream 503", unreachableMins: 10 } }
    };

    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("/api/me/alerts")) {
        return new Response(
          JSON.stringify({
            alerts: {},
            feedStatus: { nws: { enabled: true } },
            feedCatalog: [{ id: "nws", label: "NOAA NWS Alerts", cadenceMinutes: 2, requiresAdminConfig: true }],
            soundCatalog: []
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (u.includes("/api/me/contacts")) {
        return new Response(JSON.stringify({ contacts: {}, dispatcherAvailability: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (u.includes("/api/admin/feeds/poll")) {
        return new Response(
          JSON.stringify({
            success: true,
            polledAt: "2026-12-26T14:52:00.000Z",
            feedStatus: {
              lastRun: "2026-12-26T14:52:00.000Z",
              activeFeeds: 10,
              totalFeeds: 10,
              feeds: { nws: { ok: true, count: 7, lastCheck: Date.now() } }
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (u.includes("/api/admin/feeds")) {
        return new Response(JSON.stringify({ feeds: { feeds: { nws: { enabled: true } } } }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (u.includes("/api/admin/dispatchers")) {
        return new Response(JSON.stringify({ dispatchers: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    };

    await load4ScreenSettings({ force: true });
    s4SwitchTab("feeds");
    assert.match(root.innerHTML, /Force Poll All Feeds/);

    const ok = await s4ForcePollAllFeeds();
    assert.equal(ok, true);
    assert.equal(state.currentFeedStatus.feeds.nws.ok, true);
    assert.match(root.innerHTML, /All feeds polled \(10\/10 operational\)/);

    // Rate-limit 429 response renders inline feedback with retryAfter seconds
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ success: false, error: "rate_limited", retryAfter: 95 }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": "95" }
      });

    const limited = await s4ForcePollAllFeeds();
    assert.equal(limited, false);
    assert.match(root.innerHTML, /95s/);
  } finally {
    state.currentUser = prevUser;
    state.currentFeedStatus = prevStatus;
    state.authToken = prevToken;
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.fetch = prevFetch;
  }
});
