// server/tests/web-auth-polling.test.js
// Unit tests for web startup polling unification, single-flight 401 token refresh,
// Firebase Auth authStateReady startup initialization, and stale-feed status handling.

import test from "node:test";
import assert from "node:assert/strict";

import { shouldInterceptAuthRequest, createAuthFetchWrapper } from "../../web/src/auth/interceptor.js";
import { state } from "../../web/src/core/state.js";
import { DIAGNOSTIC_LOGS } from "../../web/src/core/diagnostics.js";
import { loadActiveAlerts, resetAlertsEtag } from "../../web/src/alerts/alerts.js";
import {
  checkAuthAndLoad,
  refreshFirebaseTokenIfPossible,
  ensureFirebaseAuthInitialized,
  handleAuthSessionExpired,
  stopActivePollingTimers,
  handleOAuthSignIn,
  submitAdminKey,
  submitAuthToken,
  retryAuthConnection,
  switchLoginTab,
  __resetAuthInternalsForTests
} from "../../web/src/auth/auth.js";

function createMockDom({ hostname = "alerts.example.com", origin = "https://alerts.example.com" } = {}) {
  const elements = new Map();
  const makeEl = (id) => ({
    id,
    innerHTML: "",
    textContent: "",
    value: "",
    checked: false,
    disabled: false,
    attributes: {},
    children: [],
    style: { display: "none" },
    dataset: {},
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    removeAttribute(k) {
      delete this.attributes[k];
    },
    classList: {
      _set: new Set(),
      add(c) {
        this._set.add(c);
      },
      remove(c) {
        this._set.delete(c);
      },
      toggle(c, force) {
        if (force === undefined) {
          if (this._set.has(c)) this._set.delete(c);
          else this._set.add(c);
        } else if (force) {
          this._set.add(c);
        } else {
          this._set.delete(c);
        }
      },
      contains(c) {
        return this._set.has(c);
      }
    },
    appendChild(child) {
      this.children.push(child);
    },
    remove() {},
    contains() {
      return false;
    }
  });

  for (const id of [
    "toast-container",
    "feed-status-bar",
    "login-screen",
    "login-error-msg",
    "login-recovery-banner",
    "login-recovery-title",
    "login-recovery-message",
    "btn-login-retry",
    "btn-oauth-google",
    "btn-submit-admin-key",
    "btn-submit-auth-token",
    "input-admin-key",
    "input-auth-token",
    "tab-btn-team",
    "tab-btn-admin",
    "tab-content-team",
    "tab-content-admin",
    "lockout-screen",
    "lockout-icon",
    "lockout-title",
    "lockout-message",
    "user-menu",
    "alert-list",
    "facility-radius-slider",
    "radius-val-badge",
    "spotlight-mask-toggle"
  ]) {
    elements.set(id, makeEl(id));
  }
  elements.get("btn-oauth-google").innerHTML = "<span>Continue with Google</span>";
  elements.get("btn-submit-admin-key").innerHTML = "Authorize as Administrator";
  elements.get("btn-submit-auth-token").innerHTML = "Connect with Token";
  elements.get("btn-login-retry").innerHTML = "<span>Retry Connection</span>";

  const storageMap = new Map();
  const localStorageMock = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  };

  const documentMock = {
    getElementById: (id) => elements.get(id) || null,
    querySelectorAll: () => [],
    querySelector: () => null,
    createElement: (tag) => makeEl(tag)
  };

  const windowMock = {
    location: { hostname, origin, href: `${origin}/`, search: "" },
    __pollInterval: null,
    addEventListener: () => {},
    stopFlightRefresh: () => {}
  };

  return { elements, storageMap, localStorageMock, documentMock, windowMock };
}

function withMockBrowserGlobals(opts, fn) {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origLocalStorage = globalThis.localStorage;
  const origFetch = globalThis.fetch;
  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;

  const env = createMockDom(opts);
  globalThis.window = env.windowMock;
  globalThis.document = env.documentMock;
  globalThis.localStorage = env.localStorageMock;

  return Promise.resolve()
    .then(() => fn(env))
    .finally(() => {
      stopActivePollingTimers();
      globalThis.window = origWindow;
      globalThis.document = origDocument;
      globalThis.localStorage = origLocalStorage;
      globalThis.fetch = origFetch;
      globalThis.setInterval = origSetInterval;
      globalThis.clearInterval = origClearInterval;
      __resetAuthInternalsForTests();
    });
}

test("Web Auth Interceptor: shouldInterceptAuthRequest scopes strictly to same-origin /api/* with Authorization", () => {
  const origin = "https://alerts.example.com";

  assert.equal(shouldInterceptAuthRequest("/api/alerts", { headers: { Authorization: "Bearer tok1" } }, origin), true);
  assert.equal(
    shouldInterceptAuthRequest(
      "https://alerts.example.com/api/admin/users",
      { headers: new Headers({ authorization: "Bearer tok1" }) },
      origin
    ),
    true
  );
  assert.equal(shouldInterceptAuthRequest("/api/me", { headers: [["Authorization", "Bearer tok1"]] }, origin), true);
  assert.equal(
    shouldInterceptAuthRequest(
      new Request("https://alerts.example.com/api/groups", { headers: { Authorization: "Bearer tok1" } }),
      undefined,
      origin
    ),
    true
  );

  // Exclusions
  assert.equal(
    shouldInterceptAuthRequest("/api/auth/config", { headers: { Authorization: "Bearer tok1" } }, origin),
    false
  );
  assert.equal(
    shouldInterceptAuthRequest(
      "https://tile.openstreetmap.org/5/10/12.png",
      { headers: { Authorization: "Bearer tok1" } },
      origin
    ),
    false
  );
  assert.equal(
    shouldInterceptAuthRequest(
      "https://api.rainviewer.com/public/weather-maps.json",
      { headers: { Authorization: "Bearer tok1" } },
      origin
    ),
    false
  );
  assert.equal(shouldInterceptAuthRequest("/api/alerts", { headers: { "X-Admin-Key": "secret" } }, origin), false);
  assert.equal(shouldInterceptAuthRequest("/api/alerts", {}, origin), false);
  assert.equal(shouldInterceptAuthRequest("/app.js", { headers: { Authorization: "Bearer tok1" } }, origin), false);
});

test("Web Auth Interceptor: concurrent 401 responses trigger one single-flight refresh and all retry once with new token", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    state.authToken = "expired-token";
    env.localStorageMock.setItem("auth_token", "expired-token");

    let getIdTokenCalls = 0;
    let authStateReadyAwaited = false;
    const mockAuth = {
      currentUser: null,
      authStateReady: async () => {
        await new Promise((r) => setTimeout(r, 15));
        authStateReadyAwaited = true;
        mockAuth.currentUser = {
          getIdToken: async (forceRefresh) => {
            assert.equal(forceRefresh, true);
            getIdTokenCalls++;
            await new Promise((r) => setTimeout(r, 15));
            return "fresh-token-123";
          }
        };
      }
    };

    __resetAuthInternalsForTests({
      firebaseConfig: { firebase: { apiKey: "test-key", projectId: "test-proj" } },
      loadFirebaseSdk: async () => ({
        appMod: { getApps: () => [{}], initializeApp: () => ({}) },
        authMod: { getAuth: () => mockAuth, onIdTokenChanged: () => {} }
      })
    });

    const fetchCalls = [];
    const mockOrigFetch = async (url, init) => {
      const auth = init?.headers instanceof Headers ? init.headers.get("Authorization") : init?.headers?.Authorization;
      fetchCalls.push({ url, auth });
      if (auth === "Bearer expired-token") {
        return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401 });
      }
      if (auth === "Bearer fresh-token-123") {
        return new Response(JSON.stringify({ ok: true, url }), {
          status: 200,
          headers: { "server-timing": "worker;dur=4.2" }
        });
      }
      return new Response("Unauthorized", { status: 401 });
    };

    let observedTiming = null;
    let sessionExpiredCalls = 0;
    const wrappedFetch = createAuthFetchWrapper(mockOrigFetch, {
      getOrigin: () => "https://alerts.example.com",
      isLocalhost: () => false,
      getAuthToken: () => state.authToken,
      refreshToken: refreshFirebaseTokenIfPossible,
      onSessionExpired: () => {
        sessionExpiredCalls++;
      },
      onResponse: (res) => {
        const t = res.headers.get("server-timing");
        if (t) observedTiming = t;
      }
    });

    const [r1, r2, r3] = await Promise.all([
      wrappedFetch("https://alerts.example.com/api/alerts", { headers: { Authorization: "Bearer expired-token" } }),
      wrappedFetch("https://alerts.example.com/api/users", { headers: { Authorization: "Bearer expired-token" } }),
      wrappedFetch("https://alerts.example.com/api/groups", { headers: { Authorization: "Bearer expired-token" } })
    ]);

    assert.equal(authStateReadyAwaited, true);
    assert.equal(getIdTokenCalls, 1, "Expected exactly one single-flight getIdToken(true) call");
    assert.equal(sessionExpiredCalls, 0);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 200);
    assert.equal(state.authToken, "fresh-token-123");
    assert.equal(env.localStorageMock.getItem("auth_token"), "fresh-token-123");
    assert.equal(fetchCalls.length, 6, "3 initial 401s + 3 single retries");
    assert.equal(observedTiming, "worker;dur=4.2");
  });
});

test("Web Auth Interceptor: prevents infinite retry loop and triggers session-expired recovery on failed retry or null refresh", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    state.authToken = "revoked-token";
    env.localStorageMock.setItem("auth_token", "revoked-token");
    let intervalCleared = false;
    env.windowMock.__pollInterval = 42;
    globalThis.clearInterval = (id) => {
      if (id === 42) intervalCleared = true;
    };

    // Case 1: Refresh returns a token, but server still rejects with 401 -> retry at most once
    let fetchCount = 0;
    const always401Fetch = async () => {
      fetchCount++;
      return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401 });
    };

    const wrappedRetryFail = createAuthFetchWrapper(always401Fetch, {
      getOrigin: () => "https://alerts.example.com",
      isLocalhost: () => false,
      getAuthToken: () => state.authToken,
      refreshToken: async () => "still-rejected-token",
      onSessionExpired: handleAuthSessionExpired
    });

    const res1 = await wrappedRetryFail("https://alerts.example.com/api/alerts", {
      headers: { Authorization: "Bearer revoked-token" }
    });
    assert.equal(res1.status, 401);
    assert.equal(fetchCount, 2, "Must retry at most once");
    assert.equal(state.authToken, "", "Non-local expired token must be cleared");
    assert.equal(env.localStorageMock.getItem("auth_token"), null);
    assert.equal(intervalCleared, true, "Active polling interval must be stopped");
    assert.equal(env.windowMock.__pollInterval, null);
    assert.equal(env.elements.get("feed-status-bar").dataset.feedState, "auth-expired");
    assert.ok(env.elements.get("feed-status-bar").innerHTML.includes("Session expired"));
    assert.equal(env.elements.get("login-screen").style.display, "flex");
    assert.ok(env.elements.get("login-error-msg").textContent.includes("session has expired"));

    // Case 2: Refresh returns null -> no retry, immediate session expired
    let nullRefreshFetchCount = 0;
    const wrappedNullRefresh = createAuthFetchWrapper(
      async () => {
        nullRefreshFetchCount++;
        return new Response("Unauthorized", { status: 401 });
      },
      {
        getOrigin: () => "https://alerts.example.com",
        isLocalhost: () => false,
        getAuthToken: () => "bad-token",
        refreshToken: async () => null,
        onSessionExpired: handleAuthSessionExpired
      }
    );

    const res2 = await wrappedNullRefresh("https://alerts.example.com/api/alerts", {
      headers: { Authorization: "Bearer bad-token" }
    });
    assert.equal(res2.status, 401);
    assert.equal(nullRefreshFetchCount, 1, "Must not retry when refresh returns null");
  });
});

test("Web Auth Startup: checkAuthAndLoad unifies 401 refresh hydration, attaches onIdTokenChanged, and registers 60s poll interval", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    state.authToken = "expired-cached-token";
    env.localStorageMock.setItem("auth_token", "expired-cached-token");

    let onIdTokenChangedAttached = false;
    const mockAuth = {
      currentUser: null,
      authStateReady: async () => {
        mockAuth.currentUser = {
          getIdToken: async () => "refreshed-startup-token"
        };
      }
    };

    __resetAuthInternalsForTests({
      firebaseConfig: { firebase: { apiKey: "k", projectId: "p" } },
      loadFirebaseSdk: async () => ({
        appMod: { getApps: () => [{}], initializeApp: () => ({}) },
        authMod: {
          getAuth: () => mockAuth,
          onIdTokenChanged: () => {
            onIdTokenChangedAttached = true;
          }
        }
      })
    });

    let meCalls = 0;
    let alertsCalls = 0;
    globalThis.fetch = async (url, init = {}) => {
      const auth = init.headers?.Authorization || "";
      if (String(url).endsWith("/api/me")) {
        meCalls++;
        if (auth === "Bearer expired-cached-token") {
          return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401 });
        }
        return new Response(JSON.stringify({ user: { uid: "u1", email: "op@example.com", role: "user" } }), {
          status: 200
        });
      }
      if (String(url).endsWith("/api/alerts")) {
        alertsCalls++;
        return new Response(
          JSON.stringify({
            alerts: [],
            tropicalStorms: [],
            feedStatus: { lastRun: new Date().toISOString(), feeds: { nws: { ok: true } } }
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    };

    const intervals = [];
    globalThis.setInterval = (fn, ms) => {
      intervals.push({ fn, ms });
      return 999;
    };
    globalThis.clearInterval = () => {};

    await checkAuthAndLoad();

    assert.equal(meCalls, 2, "Should call /api/me once with expired token and once with refreshed token");
    assert.equal(alertsCalls, 1, "Should hydrate active alerts exactly once");
    assert.equal(onIdTokenChangedAttached, true, "onIdTokenChanged must be attached on startup");
    assert.equal(state.authToken, "refreshed-startup-token");
    assert.equal(
      env.windowMock.__pollInterval,
      999,
      "window.__pollInterval must be registered after startup 401 refresh"
    );
    assert.equal(intervals.length, 1);
    assert.equal(intervals[0].ms, 60000);
  });
});

test("Web Auth Startup: ensureFirebaseAuthInitialized attaches onIdTokenChanged even when localStorage has a valid token", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    state.authToken = "valid-cached-token";
    env.localStorageMock.setItem("auth_token", "valid-cached-token");

    let listenerAttached = false;
    __resetAuthInternalsForTests({
      firebaseConfig: { firebase: { apiKey: "k", projectId: "p" } },
      loadFirebaseSdk: async () => ({
        appMod: { getApps: () => [{}], initializeApp: () => ({}) },
        authMod: {
          getAuth: () => ({ currentUser: null, authStateReady: async () => {} }),
          onIdTokenChanged: () => {
            listenerAttached = true;
          }
        }
      })
    });

    await ensureFirebaseAuthInitialized();
    assert.equal(listenerAttached, true);
  });
});

test("Web Alerts Polling: loadActiveAlerts surfaces 500, network, 401, and 403 errors in #feed-status-bar while preserving cached alerts", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    const existingAlert = { id: "alert-1", event: "Tornado Warning", severity: "Extreme", affectedFacilityIds: ["f1"] };
    state.currentAlerts = [existingAlert];
    state.authToken = "valid-token";
    const statusEl = env.elements.get("feed-status-bar");

    // 1. HTTP 500
    const logsBefore500 = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () => new Response("Internal Error", { status: 500 });
    await loadActiveAlerts();
    assert.equal(statusEl.dataset.feedState, "stale");
    assert.ok(statusEl.innerHTML.includes("Feed stale (HTTP 500)"));
    assert.deepEqual(state.currentAlerts, [existingAlert], "Must preserve last known alerts on HTTP 500");
    assert.ok(DIAGNOSTIC_LOGS.length > logsBefore500);
    assert.ok(DIAGNOSTIC_LOGS[DIAGNOSTIC_LOGS.length - 1].message.includes("HTTP 500"));

    // 2. Network error
    const logsBeforeNet = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    await loadActiveAlerts();
    assert.equal(statusEl.dataset.feedState, "stale");
    assert.ok(statusEl.innerHTML.includes("Connection lost"));
    assert.deepEqual(state.currentAlerts, [existingAlert], "Must preserve last known alerts on network error");
    assert.ok(DIAGNOSTIC_LOGS.length > logsBeforeNet);
    assert.ok(DIAGNOSTIC_LOGS[DIAGNOSTIC_LOGS.length - 1].message.includes("network error"));

    // 3. HTTP 401
    const logsBefore401 = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () => new Response("Unauthorized", { status: 401 });
    await loadActiveAlerts();
    assert.equal(statusEl.dataset.feedState, "auth-expired");
    assert.ok(statusEl.innerHTML.includes("Session expired"));
    assert.deepEqual(state.currentAlerts, [existingAlert]);
    assert.ok(DIAGNOSTIC_LOGS.length > logsBefore401);

    // 4. HTTP 403
    const logsBefore403 = DIAGNOSTIC_LOGS.length;
    globalThis.fetch = async () => new Response("Forbidden", { status: 403 });
    await loadActiveAlerts();
    assert.equal(statusEl.dataset.feedState, "forbidden");
    assert.ok(statusEl.innerHTML.includes("Access denied (HTTP 403)"));
    assert.deepEqual(state.currentAlerts, [existingAlert]);
    assert.ok(DIAGNOSTIC_LOGS.length > logsBefore403);
  });
});

test("Web Alerts Polling: loadActiveAlerts sends If-None-Match, updates ETag, and returns cleanly on HTTP 304", async () => {
  await withMockBrowserGlobals({}, async () => {
    resetAlertsEtag();
    state.authToken = "etag-token";
    state.currentUser = { uid: "u-etag" };
    const seenIfNoneMatch = [];

    // First poll returns 200 with ETag "v1"
    globalThis.fetch = async (_url, init = {}) => {
      seenIfNoneMatch.push(init.headers?.["If-None-Match"] || null);
      if (seenIfNoneMatch.length === 1) {
        return new Response(
          JSON.stringify({
            alerts: [],
            tropicalStorms: [],
            feedStatus: { lastRun: new Date().toISOString(), feeds: { nws: { ok: true } } }
          }),
          {
            status: 200,
            headers: { "content-type": "application/json", ETag: '"v1"' }
          }
        );
      }
      // Second poll returns 304 with updated ETag "v2"
      if (seenIfNoneMatch.length === 2) {
        return new Response(null, {
          status: 304,
          headers: { ETag: '"v2"' }
        });
      }
      // Third poll verifies updated ETag "v2" is sent
      return new Response(null, { status: 304 });
    };

    const logsBefore = DIAGNOSTIC_LOGS.length;
    await loadActiveAlerts();
    await loadActiveAlerts();
    await loadActiveAlerts();

    assert.deepEqual(seenIfNoneMatch, [null, '"v1"', '"v2"']);
    assert.equal(DIAGNOSTIC_LOGS.length, logsBefore, "304 responses must not log diagnostic errors");
    resetAlertsEtag();
  });
});

test("Web Auth Startup: checkAuthAndLoad renders matching lockout screens for HTTP 403 payloads", async () => {
  const cases = [
    { error: "account_not_invited", expectedTitle: "Access Restricted: Pre-Approval Required", expectedIcon: "ban" },
    { error: "domain_not_allowed", expectedTitle: "Access Restricted: Domain Not Authorized", expectedIcon: "ban" },
    {
      error: "account_pending_approval",
      expectedTitle: "Access Pending Administrator Approval",
      expectedIcon: "clock"
    },
    { error: "account_disabled", expectedTitle: "Account Deactivated", expectedIcon: "lock" },
    { error: "other_reason", expectedTitle: "Access Denied", expectedIcon: "ban" }
  ];

  for (const c of cases) {
    await withMockBrowserGlobals({}, async (env) => {
      state.authToken = "valid-locked-token";
      __resetAuthInternalsForTests({
        firebaseConfig: { firebase: { apiKey: "k", projectId: "p" } },
        loadFirebaseSdk: async () => ({
          appMod: { getApps: () => [{}], initializeApp: () => ({}) },
          authMod: {
            getAuth: () => ({ currentUser: null, authStateReady: async () => {} }),
            onIdTokenChanged: () => {}
          }
        })
      });

      globalThis.fetch = async (url) => {
        if (String(url).endsWith("/api/me")) {
          return new Response(JSON.stringify({ error: c.error, message: `Custom msg for ${c.error}` }), {
            status: 403,
            headers: { "content-type": "application/json" }
          });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      };

      await checkAuthAndLoad();

      assert.equal(env.elements.get("lockout-screen").style.display, "flex");
      const lockoutIconHtml = env.elements.get("lockout-icon").innerHTML;
      assert.match(lockoutIconHtml, /<svg[^>]*viewBox="0 0 24 24"/, `Expected monochrome SVG for ${c.expectedIcon}`);
      assert.equal(env.elements.get("lockout-title").textContent, c.expectedTitle);
      assert.equal(env.elements.get("lockout-message").textContent, `Custom msg for ${c.error}`);
    });
  }
});

test("Web Auth Startup: HTTP 503 and network failures show truthful recovery banner without 'Retrying...' toast and recover via retryAuthConnection", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    state.authToken = "saved-session-token";
    env.localStorageMock.setItem("auth_token", "saved-session-token");

    __resetAuthInternalsForTests({
      firebaseConfig: { firebase: { apiKey: "", projectId: "" } }
    });

    const origConsoleError = console.error;
    console.error = () => {};
    try {
      let mode = "503";
      let meCalls = 0;
      globalThis.fetch = async (url) => {
        if (String(url).endsWith("/api/me")) {
          meCalls++;
          if (mode === "503") {
            return new Response(JSON.stringify({ message: "Service unavailable" }), {
              status: 503,
              headers: { "content-type": "application/json" }
            });
          }
          if (mode === "network") {
            throw new TypeError("Failed to fetch");
          }
          return new Response(JSON.stringify({ user: { uid: "u-rec", email: "ops@example.com", role: "user" } }), {
            status: 200,
            headers: { "content-type": "application/json" }
          });
        }
        if (String(url).endsWith("/api/alerts")) {
          return new Response(
            JSON.stringify({
              alerts: [],
              tropicalStorms: [],
              feedStatus: { lastRun: new Date().toISOString(), feeds: { nws: { ok: true } } }
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      };

      globalThis.setInterval = () => 777;
      globalThis.clearInterval = () => {};

      // 1. HTTP 503 startup failure
      await checkAuthAndLoad();
      assert.equal(env.elements.get("login-screen").style.display, "flex");
      assert.equal(env.elements.get("login-recovery-banner").style.display, "block");
      assert.ok(env.elements.get("login-recovery-title").textContent.includes("HTTP 503"));
      assert.ok(env.elements.get("login-recovery-message").textContent.includes("saved session is still intact"));
      assert.equal(
        env.elements.get("toast-container").children.some((c) => c.innerHTML.includes("Retrying")),
        false,
        "Must not emit a misleading 'Retrying...' toast"
      );

      // 2. Network startup failure
      mode = "network";
      await checkAuthAndLoad();
      assert.equal(env.elements.get("login-recovery-banner").style.display, "block");
      assert.equal(env.elements.get("login-recovery-title").textContent, "Unable to reach Mission Control");
      assert.ok(env.elements.get("login-recovery-message").textContent.includes("internet connection"));
      assert.equal(env.elements.get("toast-container").children.length, 0);

      // 3. Recovery via retryAuthConnection
      mode = "ok";
      const retryBtn = env.elements.get("btn-login-retry");
      await retryAuthConnection();
      assert.equal(meCalls, 3);
      assert.equal(env.elements.get("login-screen").style.display, "none");
      assert.equal(env.elements.get("login-recovery-banner").style.display, "none");
      assert.equal(retryBtn.disabled, false);
      assert.ok(retryBtn.innerHTML.includes("Retry Connection"));
    } finally {
      console.error = origConsoleError;
    }
  });
});

test("Web Auth Actions: single-flight busy states disable and restore buttons across handleOAuthSignIn, submitAdminKey, and submitAuthToken", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    const origConsoleError = console.error;
    console.error = () => {};
    try {
      // 1. handleOAuthSignIn: single-flight guard, busy state, and restore on popup-closed-by-user
      let resolvePopup;
      let popupCalls = 0;
      let redirectCalls = 0;
      let popupBehavior = "defer-close";

      __resetAuthInternalsForTests({
        firebaseConfig: { firebase: { apiKey: "k", projectId: "p" } },
        loadFirebaseSdk: async () => ({
          appMod: { getApps: () => [{}], initializeApp: () => ({}) },
          authMod: {
            getAuth: () => ({ currentUser: null }),
            onIdTokenChanged: () => {},
            GoogleAuthProvider: class {
              setCustomParameters() {}
            },
            signInWithPopup: () => {
              popupCalls++;
              if (popupBehavior === "popup-blocked") {
                return Promise.reject(Object.assign(new Error("Popup blocked"), { code: "auth/popup-blocked" }));
              }
              return new Promise((_resolve, reject) => {
                resolvePopup = () =>
                  reject(
                    Object.assign(new Error("Firebase: Error (auth/popup-closed-by-user)."), {
                      code: "auth/popup-closed-by-user"
                    })
                  );
              });
            },
            signInWithRedirect: async () => {
              redirectCalls++;
            }
          }
        })
      });

      const oauthBtn = env.elements.get("btn-oauth-google");
      const firstClick = handleOAuthSignIn("google");
      // Allow microtasks to enter signInWithPopup
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(oauthBtn.disabled, true);
      assert.equal(oauthBtn.classList.contains("login-btn-busy"), true);
      assert.ok(oauthBtn.innerHTML.includes("Signing in with Google..."));

      // Concurrent second click must be ignored
      await handleOAuthSignIn("google");
      assert.equal(popupCalls, 1, "Second concurrent OAuth click must be ignored");

      resolvePopup();
      await firstClick;
      assert.equal(oauthBtn.disabled, false);
      assert.equal(oauthBtn.classList.contains("login-btn-busy"), false);
      assert.ok(oauthBtn.innerHTML.includes("Continue with Google"));
      assert.equal(
        env.elements.get("login-error-msg").textContent,
        "Sign-in was cancelled before completing. Please try again."
      );

      // 2. handleOAuthSignIn redirect fallback restores busy state cleanly
      popupBehavior = "popup-blocked";
      await handleOAuthSignIn("google");
      assert.equal(redirectCalls, 1);
      assert.equal(oauthBtn.disabled, false);
      assert.equal(oauthBtn.classList.contains("login-btn-busy"), false);

      // 3. submitAdminKey & submitAuthToken single-flight guard + restore
      let releaseMe;
      let meCalls = 0;
      globalThis.fetch = async (url) => {
        if (String(url).endsWith("/api/me")) {
          meCalls++;
          await new Promise((r) => {
            releaseMe = r;
          });
          return new Response(JSON.stringify({ message: "Bad key" }), { status: 401 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      };

      const adminBtn = env.elements.get("btn-submit-admin-key");
      env.elements.get("input-admin-key").value = "test-admin-key";
      const adminSubmit1 = submitAdminKey({ preventDefault() {} });
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(adminBtn.disabled, true);
      assert.ok(adminBtn.innerHTML.includes("Authorizing..."));
      await submitAdminKey({ preventDefault() {} });
      assert.equal(meCalls, 1, "Concurrent submitAdminKey must not overlap /api/me");
      releaseMe();
      await adminSubmit1;
      assert.equal(adminBtn.disabled, false);
      assert.equal(adminBtn.innerHTML, "Authorize as Administrator");

      const tokenBtn = env.elements.get("btn-submit-auth-token");
      env.elements.get("input-auth-token").value = "test-bearer-token";
      const tokenSubmit1 = submitAuthToken({ preventDefault() {} });
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(tokenBtn.disabled, true);
      assert.ok(tokenBtn.innerHTML.includes("Connecting..."));
      await submitAuthToken({ preventDefault() {} });
      assert.equal(meCalls, 2, "Concurrent submitAuthToken must not overlap /api/me");
      releaseMe();
      await tokenSubmit1;
      assert.equal(tokenBtn.disabled, false);
      assert.equal(tokenBtn.innerHTML, "Connect with Token");
    } finally {
      console.error = origConsoleError;
    }
  });
});

test("Web Auth Errors: missing Firebase config and SDK errors render plain user copy and switchLoginTab clears stale banners", async () => {
  await withMockBrowserGlobals({}, async (env) => {
    const origConsoleError = console.error;
    console.error = () => {};
    try {
      // 1. Missing Firebase config -> plain copy without env var names
      __resetAuthInternalsForTests({
        firebaseConfig: { firebase: { apiKey: "", projectId: "" } }
      });
      await handleOAuthSignIn("google");
      const missingMsg = env.elements.get("login-error-msg").textContent;
      assert.ok(missingMsg.includes("Google sign-in is not enabled on this server"));
      assert.equal(missingMsg.includes("FIREBASE_WEB_API_KEY"), false);
      assert.equal(missingMsg.includes("FIREBASE_PROJECT_ID"), false);

      // 2. Mapped Firebase SDK error codes + fallback
      const errorCases = [
        { code: "auth/popup-closed-by-user", expected: "Sign-in was cancelled before completing. Please try again." },
        {
          code: "auth/cancelled-popup-request",
          expected: "Another sign-in window is already open. Please complete or close it and try again."
        },
        {
          code: "auth/network-request-failed",
          expected: "Unable to reach the sign-in service. Check your internet connection and try again."
        },
        {
          code: "auth/unauthorized-domain",
          expected: "Sign-in is not authorized for this domain. Please contact an administrator."
        },
        {
          code: "auth/internal-error",
          expected: "Unable to complete sign-in right now. Please try again or use the Admin API Key tab."
        }
      ];

      for (const ec of errorCases) {
        __resetAuthInternalsForTests({
          firebaseConfig: { firebase: { apiKey: "k", projectId: "p" } },
          loadFirebaseSdk: async () => ({
            appMod: { getApps: () => [{}], initializeApp: () => ({}) },
            authMod: {
              getAuth: () => ({ currentUser: null }),
              onIdTokenChanged: () => {},
              GoogleAuthProvider: class {
                setCustomParameters() {}
              },
              signInWithPopup: async () => {
                throw Object.assign(new Error(`Firebase: Error (${ec.code}).`), { code: ec.code });
              }
            }
          })
        });
        await handleOAuthSignIn("google");
        const rendered = env.elements.get("login-error-msg").textContent;
        assert.equal(rendered, ec.expected);
        assert.equal(rendered.includes("Firebase:"), false);
      }

      // 3. switchLoginTab clears stale error and recovery banners
      env.elements.get("login-error-msg").style.display = "block";
      env.elements.get("login-error-msg").textContent = "Stale error";
      env.elements.get("login-recovery-banner").style.display = "block";
      env.elements.get("login-recovery-title").textContent = "Stale recovery";
      switchLoginTab("admin");
      assert.equal(env.elements.get("login-error-msg").style.display, "none");
      assert.equal(env.elements.get("login-error-msg").textContent, "");
      assert.equal(env.elements.get("login-recovery-banner").style.display, "none");
      assert.equal(env.elements.get("login-recovery-title").textContent, "");
    } finally {
      console.error = origConsoleError;
    }
  });
});
