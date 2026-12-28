// web/tests/polling.test.js
// Unit, regression, and 1-hour hidden-tab timer audit tests for the shared
// visibility-aware polling controller and migrated frontend intervals.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createManagedInterval, getActiveControllerCount, hasVisibilityListener } from "../src/core/polling.js";
import { state } from "../src/core/state.js";
import {
  shouldShowCloudflareTelemetry,
  applyServerTimingHeader,
  getCurrentTelemetryData,
  updateFooterTelemetry,
  fetchTelemetryStats,
  startTelemetryPolling,
  stopTelemetryPolling,
  updateFooterClock
} from "../src/core/nav.js";
import { openDiagnosticsModal } from "../src/core/diagnostics.js";
import { createAuthFetchWrapper } from "../src/auth/interceptor.js";
import { initAnimatedRadar, toggleRadarAnimation, toggleRadarLayer, stopRadarTimers } from "../src/radar/radar.js";
import { toggleMapLayer } from "../src/map/map.js";
import { loadActiveAlerts, resetAlertsEtag, resetAlertRenderState } from "../src/alerts/alerts.js";
import { defaultLoadFirebaseSdk, stopActivePollingTimers } from "../src/auth/auth.js";
import { collectStaticModulePreloads, injectModulePreloads } from "../../scripts/sync-ui.mjs";

function createFakeTimerHarness(startTime = 1_700_000_000_000) {
  let nowMs = startTime;
  let nextId = 1;
  const timers = new Map();

  const fakeSetInterval = (fn, ms) => {
    const id = nextId++;
    timers.set(id, { id, fn, ms, nextFireAt: nowMs + ms });
    return id;
  };

  const fakeClearInterval = (id) => {
    timers.delete(id);
  };

  function advance(deltaMs) {
    const target = nowMs + deltaMs;
    while (true) {
      let earliest = null;
      for (const entry of timers.values()) {
        if (entry.nextFireAt <= target && (!earliest || entry.nextFireAt < earliest.nextFireAt)) {
          earliest = entry;
        }
      }
      if (!earliest) break;
      nowMs = earliest.nextFireAt;
      earliest.nextFireAt += earliest.ms;
      earliest.fn();
    }
    nowMs = target;
  }

  return {
    now: () => nowMs,
    setNow: (t) => {
      nowMs = t;
    },
    timers,
    setInterval: fakeSetInterval,
    clearInterval: fakeClearInterval,
    advance
  };
}

function flushAsync() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function createMockDocument() {
  const listeners = new Map();
  const elements = new Map();

  const makeEl = (id = "") => ({
    id,
    children: [],
    style: {},
    dataset: {},
    checked: false,
    value: "",
    max: "",
    _textContent: "",
    _textContentWrites: 0,
    innerHTML: "",
    title: "",
    className: "",
    firstElementChild: null,
    classList: {
      _set: new Set(),
      add(...cls) {
        cls.forEach((c) => {
          this._set.add(c);
        });
      },
      remove(...cls) {
        cls.forEach((c) => {
          this._set.delete(c);
        });
      },
      contains(c) {
        return this._set.has(c);
      }
    },
    setAttribute() {},
    getAttribute() {
      return null;
    },
    removeAttribute() {},
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    insertBefore(child) {
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) this.children.splice(idx, 1);
      return child;
    },
    get textContent() {
      return this._textContent;
    },
    set textContent(v) {
      this._textContentWrites++;
      this._textContent = String(v);
    }
  });

  const getOrCreateEl = (id) => {
    if (!elements.has(id)) {
      elements.set(id, makeEl(id));
    }
    return elements.get(id);
  };

  const doc = {
    hidden: false,
    addListenerCalls: 0,
    removeListenerCalls: 0,
    addEventListener(type, fn) {
      this.addListenerCalls++;
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      this.removeListenerCalls++;
      listeners.get(type)?.delete(fn);
    },
    dispatchVisibilityChange(hidden) {
      this.hidden = Boolean(hidden);
      for (const fn of Array.from(listeners.get("visibilitychange") || [])) {
        fn();
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
    getElementById: (id) => getOrCreateEl(id),
    createElement: () => makeEl(),
    querySelector: () => null,
    querySelectorAll: () => [],
    elements
  };

  return doc;
}

async function withTestEnv(fn) {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;
  const origFetch = globalThis.fetch;
  const origDateNow = Date.now;
  const origL = globalThis.L;
  const origLocalStorage = globalThis.localStorage;

  const harness = createFakeTimerHarness();
  const doc = createMockDocument();
  const storage = new Map();

  globalThis.document = doc;
  globalThis.window = {
    location: {
      origin: "https://alerts.example.com",
      hostname: "alerts.example.com",
      search: "",
      href: "https://alerts.example.com/"
    },
    __pollInterval: null,
    saveUserMapSettings: () => {},
    stopFlightRefresh: () => {}
  };
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  };
  globalThis.setInterval = harness.setInterval;
  globalThis.clearInterval = harness.clearInterval;
  Date.now = harness.now;

  // Reset relevant shared state
  state.currentUser = null;
  state.authToken = "";
  state.radarEnabled = true;
  state.radarFrames = [];
  state.radarFrameIndex = 0;
  state.radarIsPlaying = false;
  state.radarLayer = null;
  state.radarRefreshInterval = null;
  state.radarAnimationTimer = null;
  state.mapInstance = null;
  state.layerGroups.radar = null;
  updateFooterTelemetry({ storageMode: "kv", isStandaloneSqlite: false });
  resetAlertsEtag();
  resetAlertRenderState();

  try {
    await fn({ harness, doc });
  } finally {
    stopActivePollingTimers();
    stopTelemetryPolling();
    stopRadarTimers();
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.setInterval = origSetInterval;
    globalThis.clearInterval = origClearInterval;
    globalThis.fetch = origFetch;
    Date.now = origDateNow;
    globalThis.L = origL;
    globalThis.localStorage = origLocalStorage;
  }
}

test("createManagedInterval: pauses when hidden, resumes on visibilitychange, catches up when stale, prevents overlap, and cleans up on stop()", async () => {
  await withTestEnv(async ({ harness, doc }) => {
    let calls = 0;
    const ctrl = createManagedInterval(() => {
      calls++;
    }, 10000);
    ctrl.start();

    assert.equal(ctrl.isActive(), true);
    assert.equal(ctrl.isRunning(), true);
    assert.equal(getActiveControllerCount(), 1);
    assert.equal(hasVisibilityListener(), true);
    assert.equal(doc.listenerCount("visibilitychange"), 1);

    // Normal visible ticks
    harness.advance(25000);
    assert.equal(calls, 2, "Should fire twice in 25s on a 10s interval");

    // Hide tab -> timer cleared, no calls while hidden
    doc.dispatchVisibilityChange(true);
    assert.equal(ctrl.isRunning(), false);
    assert.equal(harness.timers.size, 0);
    harness.advance(5000);
    assert.equal(calls, 2, "Must not run while hidden");

    // Return before stale (5s + 5s = 10s? Wait: lastRunAt was at t+20s, now t+30s -> 10s elapsed -> stale!)
    // Let's test non-stale first with a fresh controller
    ctrl.stop();
    assert.equal(getActiveControllerCount(), 0);
    assert.equal(hasVisibilityListener(), false);
    assert.equal(doc.listenerCount("visibilitychange"), 0);

    // Test non-stale vs stale catch-up + shared single visibilitychange listener
    let freshCalls = 0;
    let clockCalls = 0;
    const poller = createManagedInterval(() => {
      freshCalls++;
    }, 60000);
    const clock = createManagedInterval(
      () => {
        clockCalls++;
      },
      1000,
      { runImmediatelyOnResume: true }
    );
    poller.start();
    clock.start();

    assert.equal(
      doc.listenerCount("visibilitychange"),
      1,
      "Multiple controllers must share a single visibilitychange listener"
    );
    assert.equal(getActiveControllerCount(), 2);

    // Hide for 10s (< 60s poller interval)
    doc.dispatchVisibilityChange(true);
    harness.advance(10000);
    assert.equal(freshCalls, 0);
    assert.equal(clockCalls, 0);

    // Return to visible -> poller NOT stale (10s < 60s), clock runs immediately due to runImmediatelyOnResume
    doc.dispatchVisibilityChange(false);
    assert.equal(freshCalls, 0, "Non-stale poller should not catch up early");
    assert.equal(clockCalls, 1, "Clock with runImmediatelyOnResume must update immediately on tab return");

    // Hide for 65s (>= 60s poller interval)
    doc.dispatchVisibilityChange(true);
    harness.advance(65000);
    assert.equal(freshCalls, 0);
    assert.equal(clockCalls, 1);

    // Return to visible -> poller IS stale -> executes 1 catch-up call immediately
    doc.dispatchVisibilityChange(false);
    assert.equal(freshCalls, 1, "Stale poller must execute one catch-up call on visibility resume");
    assert.equal(clockCalls, 2);

    // Test single-flight in-flight overlap guard
    let resolveSlow;
    let slowCalls = 0;
    const slowCtrl = createManagedInterval(() => {
      slowCalls++;
      return new Promise((resolve) => {
        resolveSlow = resolve;
      });
    }, 1000);
    slowCtrl.start();

    harness.advance(1000);
    assert.equal(slowCalls, 1);
    assert.equal(slowCtrl.isInFlight(), true);

    // Advance 5 more intervals while promise is still pending -> must skip all overlapping ticks
    harness.advance(5000);
    assert.equal(slowCalls, 1, "In-flight async callback must not overlap");

    // Resolve pending promise -> next tick runs normally
    resolveSlow();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(slowCtrl.isInFlight(), false);

    harness.advance(1000);
    assert.equal(slowCalls, 2, "Subsequent tick should run after prior promise settles");
    resolveSlow();
    await Promise.resolve();

    // Stop all controllers -> registry empty and listener detached
    poller.stop();
    clock.stop();
    slowCtrl.stop();
    assert.equal(getActiveControllerCount(), 0);
    assert.equal(hasVisibilityListener(), false);
    assert.equal(doc.listenerCount("visibilitychange"), 0);
  });
});

test("Telemetry polling: 0 fetches before login, for non-admin, or in SQLite mode; admin KV polls every 30s while visible", async () => {
  await withTestEnv(async ({ harness, doc }) => {
    let fetchCalls = 0;
    let resolveFetch = null;
    globalThis.fetch = async (url) => {
      if (String(url).includes("/api/telemetry/stats")) {
        fetchCalls++;
        if (resolveFetch) {
          return await new Promise((resolve) => {
            resolveFetch = () =>
              resolve(new Response(JSON.stringify({ writes: 10, storageMode: "kv" }), { status: 200 }));
          });
        }
        return new Response(JSON.stringify({ writes: 10, storageMode: "kv" }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    };

    // 1. Pre-login (currentUser = null)
    assert.equal(shouldShowCloudflareTelemetry(), false);
    await fetchTelemetryStats();
    startTelemetryPolling();
    harness.advance(120000);
    assert.equal(fetchCalls, 0, "Pre-login session must emit 0 telemetry fetches");
    stopTelemetryPolling();

    // 2. Non-admin user
    state.currentUser = { uid: "u1", role: "user" };
    assert.equal(shouldShowCloudflareTelemetry(), false);
    await fetchTelemetryStats();
    startTelemetryPolling();
    harness.advance(120000);
    assert.equal(fetchCalls, 0, "Non-admin session must emit 0 telemetry fetches");
    stopTelemetryPolling();

    // 3. Admin without authToken (e.g. expired session)
    state.currentUser = { uid: "a1", role: "admin" };
    state.authToken = "";
    updateFooterTelemetry({ storageMode: "kv", isStandaloneSqlite: false });
    await fetchTelemetryStats();
    startTelemetryPolling();
    harness.advance(120000);
    assert.equal(fetchCalls, 0, "Admin session without authToken must emit 0 telemetry fetches");
    stopTelemetryPolling();

    // 4. Admin on SQLite storage
    state.authToken = "admin-token";
    updateFooterTelemetry({ storageMode: "sqlite", isStandaloneSqlite: true });
    assert.equal(shouldShowCloudflareTelemetry(), false);
    await fetchTelemetryStats();
    startTelemetryPolling();
    harness.advance(120000);
    assert.equal(fetchCalls, 0, "SQLite admin session must emit 0 telemetry fetches");
    stopTelemetryPolling();

    // 5. Authenticated admin on Cloudflare KV storage -> polls every 30s while visible, pauses when hidden
    updateFooterTelemetry({ storageMode: "kv", isStandaloneSqlite: false });
    assert.equal(shouldShowCloudflareTelemetry(), true);
    startTelemetryPolling();

    harness.advance(30000);
    await flushAsync();
    harness.advance(30000);
    await flushAsync();
    assert.equal(fetchCalls, 2, "Admin KV session should poll every 30s while visible (2 calls in 60s)");

    // Hide tab -> 0 calls for 5 minutes
    doc.dispatchVisibilityChange(true);
    harness.advance(300000);
    assert.equal(fetchCalls, 2, "Hidden admin KV tab must emit 0 telemetry fetches");

    // Return to visible -> 1 stale catch-up fetch
    doc.dispatchVisibilityChange(false);
    await flushAsync();
    assert.equal(fetchCalls, 3, "Returning to visible tab after >30s should emit 1 catch-up telemetry fetch");

    // Switching to SQLite mid-session immediately pauses polling
    updateFooterTelemetry({ storageMode: "sqlite" });
    harness.advance(120000);
    assert.equal(fetchCalls, 3, "Switching to SQLite mode must stop telemetry polling");

    stopTelemetryPolling();
  });
});

test("Radar controllers: hiding tab or toggling radar off via toggleRadarLayer / toggleMapLayer pauses metadata refresh and 700ms frame playback, and re-enabling resumes playback", async () => {
  await withTestEnv(async ({ harness, doc }) => {
    let rainviewerFetches = 0;
    let setUrlCalls = 0;
    let frameActivations = 0;
    const layersOnMap = new Set();

    const mockRadarGroup = {
      layers: [],
      addLayer(l) {
        this.layers.push(l);
      },
      removeLayer(l) {
        const idx = this.layers.indexOf(l);
        if (idx >= 0) this.layers.splice(idx, 1);
      },
      hasLayer(l) {
        return this.layers.includes(l);
      }
    };
    layersOnMap.add(mockRadarGroup);

    state.layerGroups.radar = mockRadarGroup;
    state.mapInstance = {
      hasLayer: (l) => layersOnMap.has(l),
      addLayer: (l) => layersOnMap.add(l),
      removeLayer: (l) => layersOnMap.delete(l)
    };

    globalThis.L = {
      tileLayer: (url) => ({
        url,
        setUrl(nextUrl) {
          this.url = nextUrl;
          setUrlCalls++;
        },
        setOpacity(op) {
          this._opacity = op;
          if (op > 0) frameActivations++;
        },
        addTo() {}
      })
    };

    globalThis.fetch = async (url) => {
      if (String(url).includes("rainviewer.com")) {
        rainviewerFetches++;
        return new Response(
          JSON.stringify({
            host: "https://tilecache.rainviewer.com",
            radar: {
              past: [
                { time: 1700000000, path: "/v2/radar/1" },
                { time: 1700000300, path: "/v2/radar/2" },
                { time: 1700000600, path: "/v2/radar/3" }
              ]
            }
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    };

    // Initial load + start radar playback
    await initAnimatedRadar();
    assert.equal(rainviewerFetches, 1);
    assert.ok(state.radarRefreshInterval !== null);
    frameActivations = 0;

    toggleRadarAnimation();
    assert.equal(state.radarIsPlaying, true);
    assert.ok(state.radarAnimationTimer !== null);

    harness.advance(1400);
    assert.equal(setUrlCalls, 0, "Buffered radar playback must not mutate tile layers via setUrl()");
    assert.equal(frameActivations, 2, "Radar animation should advance 2 frames in 1400ms while visible and enabled");

    // 1. Hide tab -> stops both 700ms frame playback and 5m RainViewer metadata refresh
    doc.dispatchVisibilityChange(true);
    assert.equal(state.radarAnimationTimer, null);
    assert.equal(state.radarRefreshInterval, null);
    harness.advance(10 * 60 * 1000);
    assert.equal(frameActivations, 2, "Hidden tab must emit 0 radar frame updates");
    assert.equal(rainviewerFetches, 1, "Hidden tab must emit 0 RainViewer metadata fetches");

    // Return to visible -> refreshes stale metadata and resumes playback
    doc.dispatchVisibilityChange(false);
    await flushAsync();
    assert.equal(rainviewerFetches, 2, "Returning after 10m hidden should refresh stale RainViewer metadata once");
    assert.ok(state.radarAnimationTimer !== null, "Playback timer should resume on return");

    const framesBeforeDisable = frameActivations;
    const rvBeforeDisable = rainviewerFetches;

    // 2. Disable radar via toggleRadarLayer() -> stops animation and metadata refresh while preserving radarIsPlaying
    toggleRadarLayer();
    assert.equal(state.radarEnabled, false);
    assert.equal(state.radarIsPlaying, true);
    assert.equal(state.radarAnimationTimer, null);
    assert.equal(state.radarRefreshInterval, null);

    harness.advance(10 * 60 * 1000);
    assert.equal(
      frameActivations,
      framesBeforeDisable,
      "Disabled radar via toggleRadarLayer() must emit 0 radar frame updates"
    );
    assert.equal(
      rainviewerFetches,
      rvBeforeDisable,
      "Disabled radar via toggleRadarLayer() must emit 0 metadata fetches"
    );

    // Re-enable radar via toggleRadarLayer() -> resumes playback and refreshes stale metadata
    toggleRadarLayer();
    await flushAsync();
    assert.equal(state.radarEnabled, true);
    assert.ok(state.radarAnimationTimer !== null);
    assert.equal(rainviewerFetches, rvBeforeDisable + 1, "Re-enabling radar after 10m should refresh stale metadata");

    const framesBeforeDockOff = frameActivations;
    const rvBeforeDockOff = rainviewerFetches;

    // 3. Disable radar via toggleMapLayer("radar", false) -> stops both timers
    toggleMapLayer("radar", false);
    assert.equal(state.radarEnabled, false);
    assert.equal(state.radarAnimationTimer, null);
    assert.equal(state.radarRefreshInterval, null);

    harness.advance(10 * 60 * 1000);
    assert.equal(
      frameActivations,
      framesBeforeDockOff,
      "Disabled radar via toggleMapLayer() must emit 0 radar frame updates"
    );
    assert.equal(
      rainviewerFetches,
      rvBeforeDockOff,
      "Disabled radar via toggleMapLayer() must emit 0 metadata fetches"
    );

    // Re-enable via toggleMapLayer("radar", true) -> resumes playback
    toggleMapLayer("radar", true);
    await flushAsync();
    assert.equal(state.radarEnabled, true);
    assert.ok(state.radarAnimationTimer !== null);
    harness.advance(700);
    assert.ok(
      frameActivations > framesBeforeDockOff,
      "Re-enabling radar via toggleMapLayer() must resume frame updates"
    );
    assert.equal(setUrlCalls, 0);

    stopRadarTimers();
  });
});

test("loadActiveAlerts: single-flight guard prevents overlapping fetches", async () => {
  await withTestEnv(async () => {
    state.authToken = "tok";
    state.currentUser = { uid: "u1", role: "user" };
    let fetchCount = 0;
    let releaseFetch;

    globalThis.fetch = async () => {
      fetchCount++;
      return await new Promise((resolve) => {
        releaseFetch = () =>
          resolve(
            new Response(JSON.stringify({ alerts: [], tropicalStorms: [], feedStatus: { feeds: {} } }), { status: 200 })
          );
      });
    };

    const p1 = loadActiveAlerts();
    const p2 = loadActiveAlerts();
    const p3 = loadActiveAlerts();
    assert.equal(fetchCount, 1, "Concurrent loadActiveAlerts() calls must share a single in-flight fetch");

    releaseFetch();
    await Promise.all([p1, p2, p3]);

    // Next call after settlement executes a new fetch
    const p4 = loadActiveAlerts();
    assert.equal(fetchCount, 2, "Subsequent loadActiveAlerts() after settlement must fetch again");
    releaseFetch();
    await p4;
  });
});

test("1-hour hidden-tab timer audit: 0 HTTP polls, 0 radar setUrl() calls, and 0 clock DOM mutations while hidden", async () => {
  await withTestEnv(async ({ harness, doc }) => {
    let alertPolls = 0;
    let telemetryPolls = 0;
    let rainviewerPolls = 0;
    let radarSetUrlCalls = 0;
    let radarFrameSwaps = 0;

    state.authToken = "admin-token";
    state.currentUser = { uid: "admin-1", role: "admin" };
    updateFooterTelemetry({ storageMode: "kv", isStandaloneSqlite: false });

    const mockRadarGroup = { addLayer() {} };
    const layersOnMap = new Set([mockRadarGroup]);
    state.layerGroups.radar = mockRadarGroup;
    state.mapInstance = {
      hasLayer: (l) => layersOnMap.has(l),
      addLayer: (l) => layersOnMap.add(l),
      removeLayer: (l) => layersOnMap.delete(l)
    };
    globalThis.L = {
      tileLayer: (url) => ({
        url,
        setUrl(nextUrl) {
          this.url = nextUrl;
          radarSetUrlCalls++;
        },
        setOpacity(op) {
          this._opacity = op;
          if (op > 0) radarFrameSwaps++;
        },
        addTo() {}
      })
    };

    globalThis.fetch = async (url) => {
      const s = String(url);
      if (s.includes("/api/alerts")) {
        alertPolls++;
        return new Response(JSON.stringify({ alerts: [], tropicalStorms: [], feedStatus: { feeds: {} } }), {
          status: 200
        });
      }
      if (s.includes("/api/telemetry/stats")) {
        telemetryPolls++;
        return new Response(JSON.stringify({ writes: 5, storageMode: "kv" }), { status: 200 });
      }
      if (s.includes("rainviewer.com")) {
        rainviewerPolls++;
        return new Response(
          JSON.stringify({
            host: "https://tilecache.rainviewer.com",
            radar: {
              past: [
                { time: 1700000000, path: "/v2/radar/1" },
                { time: 1700000300, path: "/v2/radar/2" }
              ]
            }
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    };

    // Start all 5 managed loops (footer clock, telemetry, alerts, radar refresh, radar animation)
    const clockCtrl = createManagedInterval(updateFooterClock, 1000, { runImmediatelyOnResume: true }).start();
    const alertsCtrl = createManagedInterval(() => loadActiveAlerts(), 60000, {
      shouldRun: () => Boolean(state.authToken && state.currentUser)
    }).start();
    startTelemetryPolling();
    await initAnimatedRadar();
    toggleRadarAnimation();

    assert.equal(
      doc.listenerCount("visibilitychange"),
      1,
      "All 5 loops must share exactly 1 visibilitychange listener"
    );

    // Reset counters right as tab becomes hidden
    const clockEl = doc.getElementById("footer-server-time");
    clockEl._textContentWrites = 0;
    alertPolls = 0;
    telemetryPolls = 0;
    rainviewerPolls = 0;
    radarSetUrlCalls = 0;
    radarFrameSwaps = 0;

    // Hide tab for 1 full hour (3,600,000 ms)
    doc.dispatchVisibilityChange(true);
    harness.advance(60 * 60 * 1000);

    const totalHiddenHttpPolls = alertPolls + telemetryPolls + rainviewerPolls;
    assert.equal(totalHiddenHttpPolls, 0, "Expected 0 HTTP polls per hour while hidden (down from 192/hr)");
    assert.equal(radarSetUrlCalls, 0, "Expected 0 radar setUrl() calls per hour while hidden (down from 5,142/hr)");
    assert.equal(radarFrameSwaps, 0, "Expected 0 radar frame swaps per hour while hidden");
    assert.equal(
      clockEl._textContentWrites,
      0,
      "Expected 0 footer clock DOM mutations per hour while hidden (down from 3,600/hr)"
    );

    // Return to tab -> immediate clock update + 1 catch-up fetch per stale poller
    doc.dispatchVisibilityChange(false);
    await flushAsync();
    assert.equal(clockEl._textContentWrites, 1, "Clock must update immediately on tab return");
    assert.equal(alertPolls, 1, "Stale alert poller must run 1 catch-up fetch on return");
    assert.equal(telemetryPolls, 1, "Stale telemetry poller must run 1 catch-up fetch on return");
    assert.equal(rainviewerPolls, 1, "Stale RainViewer poller must run 1 catch-up fetch on return");

    // Clean teardown
    clockCtrl.stop();
    alertsCtrl.stop();
    stopActivePollingTimers();
    assert.equal(getActiveControllerCount(), 0, "All controllers must be removed after teardown");
    assert.equal(doc.listenerCount("visibilitychange"), 0, "visibilitychange listener must be detached after teardown");
  });
});

test("Server-Timing: app;dur=0 does not overwrite a positive runtimeMs in currentTelemetryData", async () => {
  updateFooterTelemetry({
    writes: 0,
    reads: 0,
    deletes: 0,
    runtimeMs: 3.6,
    isLiveCloudflare: true,
    storageMode: "kv"
  });

  // Cold isolate Server-Timing: dur=0 must not erase live Cloudflare CPU timing
  assert.equal(applyServerTimingHeader("app;dur=0"), false);
  assert.equal(getCurrentTelemetryData().runtimeMs, 3.6);

  // Cold isolate Server-Timing: dur=0 must not erase positive cron-measured CPU timing either
  updateFooterTelemetry({ runtimeMs: 2.8, isLiveCloudflare: false });
  assert.equal(applyServerTimingHeader("app;dur=0"), false);
  assert.equal(getCurrentTelemetryData().runtimeMs, 2.8);

  // Positive Server-Timing updates runtimeMs
  assert.equal(applyServerTimingHeader("app;dur=4.5"), true);
  assert.equal(getCurrentTelemetryData().runtimeMs, 4.5);

  // End-to-end verification through createAuthFetchWrapper onResponse
  updateFooterTelemetry({ runtimeMs: 5.2, isLiveCloudflare: true });
  const wrappedFetch = createAuthFetchWrapper(
    async (url) => {
      const dur = String(url).includes("warm") ? "6.1" : "0";
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Server-Timing": `app;dur=${dur}` }
      });
    },
    {
      getOrigin: () => "https://alerts.example.com",
      onResponse: (res) => {
        const timing = res?.headers?.get("server-timing");
        if (timing) applyServerTimingHeader(timing);
      }
    }
  );

  await wrappedFetch("https://alerts.example.com/api/health");
  assert.equal(getCurrentTelemetryData().runtimeMs, 5.2);

  await wrappedFetch("https://alerts.example.com/api/warm");
  assert.equal(getCurrentTelemetryData().runtimeMs, 6.1);

  updateFooterTelemetry({ runtimeMs: 0, isLiveCloudflare: false });
});

test("openDiagnosticsModal renders cached telemetry and triggers window.fetchTelemetryStats()", () => {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;

  const doc = createMockDocument();
  const modalEl = doc.getElementById("modal-diagnostics");
  modalEl.style.display = "none";
  modalEl.focus = () => {};
  modalEl.querySelectorAll = () => [];
  doc.activeElement = null;
  doc.body = doc.getElementById("mock-body");
  doc.getElementById("diagnostics-log-terminal");

  let renderCalls = 0;
  let fetchCalls = 0;

  globalThis.document = doc;
  globalThis.window = {
    renderDiagnosticsTelemetry: () => {
      renderCalls++;
    },
    fetchTelemetryStats: () => {
      fetchCalls++;
    }
  };

  try {
    openDiagnosticsModal();
    assert.equal(modalEl.style.display, "flex");
    assert.equal(renderCalls, 1, "openDiagnosticsModal should render cached telemetry immediately");
    assert.equal(fetchCalls, 1, "openDiagnosticsModal should trigger fetchTelemetryStats()");
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
  }
});

test("defaultLoadFirebaseSdk starts firebase-app.js and firebase-auth.js imports concurrently and preserves error behavior", async () => {
  const startedUrls = [];
  const resolvers = new Map();

  const stubImporter = (url) => {
    startedUrls.push(url);
    return new Promise((resolve, reject) => {
      resolvers.set(url, { resolve, reject });
    });
  };

  const pending = defaultLoadFirebaseSdk(stubImporter);

  // Both dynamic imports must be initiated synchronously before either resolves
  assert.deepEqual(startedUrls, [
    "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js",
    "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js"
  ]);

  const fakeAppMod = { initializeApp: () => {} };
  const fakeAuthMod = { getAuth: () => {} };

  // Resolve authMod first to verify order-independent Promise.all tuple mapping
  resolvers.get("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js").resolve(fakeAuthMod);
  resolvers.get("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js").resolve(fakeAppMod);

  const result = await pending;
  assert.deepEqual(result, { appMod: fakeAppMod, authMod: fakeAuthMod });

  // Verify rejection propagates unchanged when either import fails
  const expectedErr = new Error("firebase auth CDN failure");
  await assert.rejects(
    () =>
      defaultLoadFirebaseSdk((url) =>
        url.includes("firebase-auth.js") ? Promise.reject(expectedErr) : Promise.resolve(fakeAppMod)
      ),
    (err) => err === expectedErr
  );
});

test("web/index.html defers Leaflet with unpkg preconnect and contains no volatile chunk filenames", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const indexHtml = fs.readFileSync(path.resolve(testDir, "..", "index.html"), "utf8");

  assert.ok(
    indexHtml.includes('<link rel="preconnect" href="https://unpkg.com" crossorigin>'),
    "web/index.html must include preconnect hint for https://unpkg.com"
  );
  const leafletMatch = indexHtml.match(/<script\b[^>]*src="https:\/\/unpkg\.com\/leaflet@[^"]+\/leaflet\.js"[^>]*>/i);
  assert.ok(leafletMatch, "web/index.html must include Leaflet CDN script");
  assert.match(leafletMatch[0], /\bdefer\b/i, "Leaflet script must use defer");
  assert.equal(
    /\/assets\/chunk-[A-Z0-9]+\.js/i.test(indexHtml),
    false,
    "web/index.html must remain free of volatile content-hashed chunk filenames"
  );
});

test("collectStaticModulePreloads and injectModulePreloads emit deterministic sorted preloads for static imports only", () => {
  const entryJs = [
    "// banner",
    'import{a}from"./assets/chunk-ZZZZ.js";import"./assets/chunk-AAAA.js";',
    'async function lazy(){return import("./assets/users-LAZY.js");}'
  ].join("\n");

  const chunks = new Map([
    ["assets/chunk-ZZZZ.js", 'import{b}from"./chunk-MMMM.js";export const a=b;'],
    ["assets/chunk-AAAA.js", "console.log(1);"],
    ["assets/chunk-MMMM.js", 'export const b=1;async function f(){return import("./flights-LAZY.js");}'],
    ["assets/users-LAZY.js", "export const u=1;"],
    ["assets/flights-LAZY.js", "export const f=1;"]
  ]);

  const preloads1 = collectStaticModulePreloads(entryJs, chunks);
  const preloads2 = collectStaticModulePreloads(entryJs, chunks);
  assert.deepEqual(preloads1, ["/assets/chunk-AAAA.js", "/assets/chunk-MMMM.js", "/assets/chunk-ZZZZ.js"]);
  assert.deepEqual(preloads1, preloads2);

  const injected = injectModulePreloads("<html><head><title>App</title></head><body></body></html>", preloads1);
  assert.equal(
    injected,
    '<html><head><title>App</title><link rel="modulepreload" href="/assets/chunk-AAAA.js"><link rel="modulepreload" href="/assets/chunk-MMMM.js"><link rel="modulepreload" href="/assets/chunk-ZZZZ.js"></head><body></body></html>'
  );
});
