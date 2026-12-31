// web/src/auth/auth.js
// Authentication, session management, and approval gate.

import { state } from "../core/state.js";
import { renderIcon } from "../core/icons.js";
import { uiIcon } from "../core/hazard_icons.js";
import { apiRequest } from "../core/api.js";
import { escapeHtml } from "../core/utils.js";
import { logDiagnostic } from "../core/diagnostics.js";
import { fetchSystemConfig } from "../admin/settings.js";
import { applyAccountMapSettings, initMap, renderSpotlightMask } from "../map/map.js";
import { loadFacilitiesOnMap, resetFacilityMarkerRegistry } from "../map/facilities.js";
import { loadActiveAlerts, renderStaleFeedStatus, resetAlertsEtag, resetAlertRenderState } from "../alerts/alerts.js";
import { resetHazardPolygonRegistry } from "../map/polygons.js";
import { getLoadedTropicalModule } from "../core/lazy.js";
import { createManagedInterval } from "../core/polling.js";
import { startTelemetryPolling, stopTelemetryPolling } from "../core/nav.js";
import { openModal, closeModal } from "../core/modal.js";
import { stopRadarTimers } from "../radar/radar.js";
import { clearFieldError, setFieldError } from "../core/formValidation.js";

let alertPollingController = null;

let firebaseConfigCached = null;
let firebaseAuthInstanceCached = null;
let firebaseAuthInitPromise = null;
let idTokenListenerAttached = false;
let inFlightTokenRefresh = null;
let authActionInFlight = false;
let inFlightAuthCheck = null;

const BUSY_SPINNER_SVG =
  '<svg class="login-btn-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" opacity="0.25"></circle>' +
  '<path fill="currentColor" opacity="0.75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>' +
  "</svg>";

const FIREBASE_AUTH_ERROR_MESSAGES = {
  "auth/popup-closed-by-user": "Sign-in was cancelled before completing. Please try again.",
  "auth/cancelled-popup-request": "Another sign-in window is already open. Please complete or close it and try again.",
  "auth/network-request-failed": "Unable to reach the sign-in service. Check your internet connection and try again.",
  "auth/unauthorized-domain": "Sign-in is not authorized for this domain. Please contact an administrator.",
  "auth/account-exists-with-different-credential":
    "An account already exists with this email using a different sign-in method.",
  "auth/too-many-requests": "Too many sign-in attempts. Please wait a moment and try again."
};

function formatOAuthError(err) {
  const code = err?.code ? String(err.code) : "";
  if (code && FIREBASE_AUTH_ERROR_MESSAGES[code]) {
    return FIREBASE_AUTH_ERROR_MESSAGES[code];
  }
  return "Unable to complete sign-in right now. Please try again or use the Admin API Key tab.";
}

function setLoginButtonBusy(buttonEl, isBusy, busyLabel = "") {
  if (!buttonEl) return;
  if (isBusy) {
    if (buttonEl.dataset && buttonEl.dataset.originalHtml === undefined) {
      buttonEl.dataset.originalHtml = buttonEl.innerHTML ?? "";
    }
    buttonEl.disabled = true;
    if (typeof buttonEl.setAttribute === "function") {
      buttonEl.setAttribute("aria-busy", "true");
    }
    buttonEl.classList?.add("login-btn-busy");
    buttonEl.innerHTML = `${BUSY_SPINNER_SVG}<span>${escapeHtml(busyLabel)}</span>`;
    return;
  }
  if (buttonEl.dataset && buttonEl.dataset.originalHtml !== undefined) {
    buttonEl.innerHTML = buttonEl.dataset.originalHtml;
    delete buttonEl.dataset.originalHtml;
  }
  buttonEl.disabled = false;
  if (typeof buttonEl.removeAttribute === "function") {
    buttonEl.removeAttribute("aria-busy");
  }
  buttonEl.classList?.remove("login-btn-busy");
}

async function runAuthAction(buttonId, busyLabel, actionFn) {
  if (authActionInFlight) return;
  authActionInFlight = true;
  const buttonEl = buttonId ? document.getElementById(buttonId) : null;
  setLoginButtonBusy(buttonEl, true, busyLabel);
  try {
    return await actionFn();
  } finally {
    setLoginButtonBusy(buttonEl, false);
    authActionInFlight = false;
  }
}

export async function defaultLoadFirebaseSdk(importer = null) {
  const [appMod, authMod] =
    typeof importer === "function"
      ? await Promise.all([
          importer("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js"),
          importer("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js")
        ])
      : await Promise.all([
          import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js"),
          import("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js")
        ]);
  return { appMod, authMod };
}

let loadFirebaseSdk = defaultLoadFirebaseSdk;

export function __resetAuthInternalsForTests(opts = {}) {
  firebaseConfigCached = opts.firebaseConfig ?? null;
  firebaseAuthInstanceCached = null;
  firebaseAuthInitPromise = null;
  idTokenListenerAttached = false;
  inFlightTokenRefresh = null;
  authActionInFlight = false;
  inFlightAuthCheck = null;
  loadFirebaseSdk = opts.loadFirebaseSdk || defaultLoadFirebaseSdk;
}

export async function getAuthPublicConfig() {
  if (firebaseConfigCached) return firebaseConfigCached;
  try {
    const cfg = await apiRequest("/api/auth/config", { auth: false, logErrors: false });
    if (cfg) {
      firebaseConfigCached = cfg;
      return firebaseConfigCached;
    }
  } catch {
    // fallback
  }
  return null;
}

export function switchLoginTab(tab) {
  const isTeam = tab === "team";
  const btnTeam = document.getElementById("tab-btn-team");
  const btnAdmin = document.getElementById("tab-btn-admin");
  const contentTeam = document.getElementById("tab-content-team");
  const contentAdmin = document.getElementById("tab-content-admin");

  if (btnTeam) btnTeam.classList.toggle("active", isTeam);
  if (btnAdmin) btnAdmin.classList.toggle("active", !isTeam);
  if (contentTeam) contentTeam.style.display = isTeam ? "" : "none";
  if (contentAdmin) contentAdmin.style.display = !isTeam ? "" : "none";
  clearLoginError();
  clearLoginRecoveryBanner();
}

export function clearLoginRecoveryBanner() {
  const banner = document.getElementById("login-recovery-banner");
  if (banner) {
    banner.style.display = "none";
  }
  const titleEl = document.getElementById("login-recovery-title");
  if (titleEl) titleEl.textContent = "";
  const msgEl = document.getElementById("login-recovery-message");
  if (msgEl) msgEl.textContent = "";
}

export function showLoginRecoveryBanner(title, message) {
  clearLoginError();
  const banner = document.getElementById("login-recovery-banner");
  if (banner) {
    banner.style.display = "block";
  }
  const titleEl = document.getElementById("login-recovery-title");
  if (titleEl) titleEl.textContent = title;
  const msgEl = document.getElementById("login-recovery-message");
  if (msgEl) msgEl.textContent = message;
}

export function clearLoginError() {
  const adminInput = document.getElementById("input-admin-key");
  const tokenInput = document.getElementById("input-auth-token");
  clearFieldError(adminInput, { errorId: "login-error-msg", hideExternal: false });
  clearFieldError(tokenInput, { errorId: "login-error-msg", hideExternal: false });
  const errEl = document.getElementById("login-error-msg");
  if (errEl) {
    errEl.style.display = "none";
    errEl.textContent = "";
  }
}

export function showLoginError(msg, options = {}) {
  clearLoginRecoveryBanner();
  const adminInput = document.getElementById("input-admin-key");
  const tokenInput = document.getElementById("input-auth-token");
  clearFieldError(adminInput, { errorId: "login-error-msg", hideExternal: false });
  clearFieldError(tokenInput, { errorId: "login-error-msg", hideExternal: false });
  const errEl = document.getElementById("login-error-msg");
  if (errEl) {
    errEl.setAttribute?.("role", "alert");
    errEl.style.display = "block";
    errEl.textContent = msg;
  }
  const targetInput = options?.input || null;
  if (targetInput) {
    setFieldError(targetInput, msg, {
      errorEl: errEl,
      errorId: "login-error-msg",
      preserveContent: true,
      focus: Boolean(options.focus),
      onClear: () => clearLoginError()
    });
  }
}

export function showLoginModal(errorMsg = null) {
  openModal("login-screen", {
    closeOnEscape: false,
    closeOnBackdrop: false
  });
  if (errorMsg) showLoginError(errorMsg);
}

export function hideLoginModal() {
  closeModal("login-screen", { restoreFocus: true });
  clearLoginError();
  clearLoginRecoveryBanner();
}

export async function retryAuthConnection() {
  if (!state.authToken) {
    clearLoginRecoveryBanner();
    showLoginError("No saved session found. Please sign in again.");
    return;
  }
  await runAuthAction("btn-login-retry", "Retrying connection...", async () => {
    clearLoginError();
    await checkAuthAndLoad();
  });
}

export async function submitAdminKey(e) {
  if (e) e.preventDefault();
  const input = document.getElementById("input-admin-key");
  const rawKey = input ? input.value : "";
  const key = rawKey
    .replace(/^Bearer\s+/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!key) {
    showLoginError("Please enter your administrator key.", { input, focus: true });
    return;
  }
  await runAuthAction("btn-submit-admin-key", "Authorizing...", async () => {
    clearLoginError();
    clearLoginRecoveryBanner();
    state.authToken = key;
    localStorage.setItem("auth_token", key);
    resetAlertsEtag();
    await checkAuthAndLoad();
  });
}

export async function submitAuthToken(e) {
  if (e) e.preventDefault();
  const input = document.getElementById("input-auth-token");
  const rawToken = input ? input.value : "";
  const token = rawToken
    .replace(/^Bearer\s+/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!token) {
    showLoginError("Please enter your sign-in token.", { input, focus: true });
    return;
  }
  await runAuthAction("btn-submit-auth-token", "Connecting...", async () => {
    clearLoginError();
    clearLoginRecoveryBanner();
    state.authToken = token;
    localStorage.setItem("auth_token", token);
    resetAlertsEtag();
    await checkAuthAndLoad();
  });
}

async function initFirebaseAuthInstance(cfg) {
  if (firebaseAuthInstanceCached) return firebaseAuthInstanceCached;
  if (firebaseAuthInitPromise) return firebaseAuthInitPromise;
  firebaseAuthInitPromise = (async () => {
    const { appMod, authMod } = await loadFirebaseSdk();
    const { getApps, initializeApp } = appMod;
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(cfg.firebase);
    const auth = authMod.getAuth(app);
    firebaseAuthInstanceCached = { auth, authMod };
    ensureIdTokenListener(auth, authMod);
    return firebaseAuthInstanceCached;
  })().finally(() => {
    firebaseAuthInitPromise = null;
  });
  return firebaseAuthInitPromise;
}

export async function ensureFirebaseAuthInitialized() {
  const cfg = await getAuthPublicConfig();
  if (!cfg?.firebase?.apiKey || !cfg?.firebase?.projectId) return null;
  try {
    return await initFirebaseAuthInstance(cfg);
  } catch (err) {
    console.warn("Firebase Auth startup initialization failed:", err);
    return null;
  }
}

function ensureIdTokenListener(auth, authMod) {
  if (idTokenListenerAttached || !auth || !authMod?.onIdTokenChanged) return;
  idTokenListenerAttached = true;
  authMod.onIdTokenChanged(auth, async (user) => {
    if (user) {
      try {
        const freshToken = await user.getIdToken();
        if (freshToken && freshToken !== state.authToken) {
          state.authToken = freshToken;
          if (typeof localStorage !== "undefined") {
            localStorage.setItem("auth_token", freshToken);
          }
        }
      } catch (err) {
        console.warn("Failed to refresh Firebase ID token:", err);
      }
    }
  });
}

export function refreshFirebaseTokenIfPossible() {
  if (inFlightTokenRefresh) return inFlightTokenRefresh;
  inFlightTokenRefresh = (async () => {
    const cfg = await getAuthPublicConfig();
    if (!cfg?.firebase?.apiKey || !cfg?.firebase?.projectId) return null;
    try {
      const { auth } = await initFirebaseAuthInstance(cfg);
      if (typeof auth.authStateReady === "function") {
        await auth.authStateReady();
      }
      const currentUser = auth.currentUser;
      if (currentUser) {
        const freshToken = await currentUser.getIdToken(true);
        if (freshToken) {
          state.authToken = freshToken;
          if (typeof localStorage !== "undefined") {
            localStorage.setItem("auth_token", freshToken);
          }
          return freshToken;
        }
      }
    } catch (err) {
      console.warn("Could not silently refresh token on 401:", err);
    }
    return null;
  })().finally(() => {
    inFlightTokenRefresh = null;
  });
  return inFlightTokenRefresh;
}

function buildOAuthProvider(providerKey, authMod) {
  const key = String(providerKey || "google").toLowerCase();
  if (key === "google") {
    const p = new authMod.GoogleAuthProvider();
    p.setCustomParameters({ prompt: "select_account" });
    return p;
  }
  if (key === "microsoft") {
    const p = new authMod.OAuthProvider("microsoft.com");
    p.setCustomParameters({ prompt: "select_account" });
    return p;
  }
  if (key === "apple") {
    const p = new authMod.OAuthProvider("apple.com");
    p.addScope("email");
    p.addScope("name");
    return p;
  }
  if (key === "github") {
    const p = new authMod.GithubAuthProvider();
    p.addScope("user:email");
    return p;
  }
  if (key === "facebook") {
    const p = new authMod.FacebookAuthProvider();
    p.addScope("email");
    return p;
  }
  throw new Error(`Unsupported OAuth provider: ${providerKey}`);
}

export async function handleOAuthSignIn(providerKey = "google") {
  const key = String(providerKey || "google").toLowerCase();
  const buttonId = key === "google" ? "btn-oauth-google" : null;
  const busyLabel = key === "google" ? "Signing in with Google..." : "Signing in...";

  await runAuthAction(buttonId, busyLabel, async () => {
    clearLoginError();
    const cfg = await getAuthPublicConfig();
    if (!cfg?.firebase?.apiKey || !cfg?.firebase?.projectId) {
      showLoginError(
        "Google sign-in is not enabled on this server. Use the Admin API Key tab or contact an administrator."
      );
      return;
    }

    try {
      const { auth, authMod } = await initFirebaseAuthInstance(cfg);
      const provider = buildOAuthProvider(providerKey, authMod);
      try {
        const cred = await authMod.signInWithPopup(auth, provider);
        const token = await cred.user.getIdToken();
        state.authToken = token;
        localStorage.setItem("auth_token", token);
        resetAlertsEtag();
        await checkAuthAndLoad();
      } catch (popupErr) {
        if (
          popupErr?.code === "auth/popup-blocked" ||
          popupErr?.code === "auth/operation-not-supported-in-this-environment"
        ) {
          await authMod.signInWithRedirect(auth, provider);
          return;
        }
        throw popupErr;
      }
    } catch (err) {
      console.error(`${providerKey} Sign-In failed:`, err);
      showLoginError(formatOAuthError(err));
    }
  });
}

async function tryCompleteOAuthRedirect() {
  try {
    const cfg = await getAuthPublicConfig();
    if (!cfg?.firebase?.apiKey || !cfg?.firebase?.projectId) return false;
    const { auth, authMod } = await initFirebaseAuthInstance(cfg);
    const result = await authMod.getRedirectResult(auth);
    if (result?.user) {
      const token = await result.user.getIdToken();
      state.authToken = token;
      localStorage.setItem("auth_token", token);
      return true;
    }
  } catch (err) {
    console.warn("OAuth redirect check error:", err);
  }
  return false;
}

export function showLockoutScreen(icon, title, message) {
  const iconEl = document.getElementById("lockout-icon");
  if (iconEl) iconEl.innerHTML = uiIcon(icon || "shield", 36);
  const titleEl = document.getElementById("lockout-title");
  if (titleEl) titleEl.textContent = title;
  const msgEl = document.getElementById("lockout-message");
  if (msgEl) msgEl.textContent = message;
  openModal("lockout-screen", {
    closeOnEscape: false,
    closeOnBackdrop: false
  });
}

export function toggleUserDropdown(e) {
  if (e) e.stopPropagation();
  const dropdown = document.getElementById("user-profile-dropdown");
  if (!dropdown) return;
  dropdown.classList.toggle("show");
}

export function closeUserDropdown() {
  const dropdown = document.getElementById("user-profile-dropdown");
  if (dropdown) dropdown.classList.remove("show");
}

if (typeof window !== "undefined") {
  window.addEventListener("click", (e) => {
    const menu = document.getElementById("user-menu");
    if (menu && !menu.contains(e.target)) {
      closeUserDropdown();
    }
  });
}

const boundUserMenus = new WeakSet();

export function bindUserMenuDelegation(container) {
  if (!container || boundUserMenus.has(container) || typeof container.addEventListener !== "function") return;
  boundUserMenus.add(container);
  container.addEventListener("click", (e) => {
    const btn = e.target?.closest?.('[data-action="toggle-user-dropdown"]');
    if (!btn || !container.contains(btn)) return;
    toggleUserDropdown(e);
  });
}

export function renderUserBadge(user) {
  const container = document.getElementById("user-menu");
  if (!container) return;
  bindUserMenuDelegation(container);
  const roleUpper = String(user.role || "user").toUpperCase();
  const avatarHtml = user.picture
    ? `<img src="${escapeHtml(user.picture)}" alt="${escapeHtml(user.name || "Profile")}" referrerpolicy="no-referrer" style="width: 24px; height: 24px; border-radius: 50%; object-fit: cover; display: block;" data-avatar-fallback="true">`
    : `<span class="user-avatar-icon" style="display:inline-flex;align-items:center;">${renderIcon("user", { size: 16 })}</span>`;

  container.innerHTML = `
    <div class="user-dropdown-wrap">
      <button type="button" class="btn-user-avatar" data-action="toggle-user-dropdown" title="User Account: ${escapeHtml(user.name || user.email)}">
        ${avatarHtml}
        <span class="user-avatar-caret">▾</span>
      </button>
      <div id="user-profile-dropdown" class="user-profile-dropdown">
        <div class="user-dropdown-header">
          <div class="user-dropdown-name">${escapeHtml(user.name || user.email)}</div>
          ${user.email && user.name ? `<div class="user-dropdown-email">${escapeHtml(user.email)}</div>` : ""}
          <div style="margin-top: 6px;">
            <span class="role-pill role-${escapeHtml(user.role)}">${escapeHtml(roleUpper)}</span>
          </div>
        </div>
        <div class="user-dropdown-divider"></div>
        <div class="user-dropdown-actions">
          <button type="button" class="btn-user-devices" data-click-action="openMyDevices">
            ${renderIcon("smartphone", { size: 14 })}<span>My devices</span>
          </button>
          <button type="button" class="btn-user-logout" data-click-action="signOut">
            ${renderIcon("logOut", { size: 14 })}<span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

export function stopActivePollingTimers() {
  if (alertPollingController) {
    alertPollingController.stop();
    alertPollingController = null;
  }
  if (typeof window !== "undefined" && window.__pollInterval) {
    clearInterval(window.__pollInterval);
    window.__pollInterval = null;
  }
  stopTelemetryPolling();
  stopRadarTimers();
  if (state.radarRefreshInterval) {
    clearInterval(state.radarRefreshInterval);
    state.radarRefreshInterval = null;
  }
  if (state.radarAnimationTimer) {
    clearInterval(state.radarAnimationTimer);
    state.radarAnimationTimer = null;
  }
  if (typeof window !== "undefined" && typeof window.stopFlightRefresh === "function") {
    window.stopFlightRefresh();
  }
}

export function handleAuthSessionExpired(
  message = "Your session has expired. Please sign in again to resume live hazard updates."
) {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("auth_token");
  }
  state.authToken = "";
  resetAlertsEtag();
  stopActivePollingTimers();
  renderStaleFeedStatus("auth_expired");
  logDiagnostic("error", "AUTH", message);
  showLoginModal(message);
}

export function signOut() {
  localStorage.removeItem("auth_token");
  state.authToken = "";
  state.currentUser = null;
  resetAlertsEtag();
  if (typeof window !== "undefined" && typeof window.renderDiagnosticsTelemetry === "function") {
    window.renderDiagnosticsTelemetry();
  }

  if (firebaseAuthInstanceCached?.auth) {
    try {
      firebaseAuthInstanceCached.authMod.signOut(firebaseAuthInstanceCached.auth).catch(() => {});
    } catch {}
  }

  stopActivePollingTimers();

  // Clear all map layers and keyed registries
  resetAlertRenderState();
  resetHazardPolygonRegistry();
  getLoadedTropicalModule()?.resetTropicalLayerRegistry?.();
  resetFacilityMarkerRegistry();
  Object.values(state.layerGroups).forEach((layer) => {
    if (layer && typeof layer.clearLayers === "function") layer.clearLayers();
  });

  state.facilityMarkers = [];
  state.currentFacilities = [];
  state.currentGroups = [];
  state.currentAlerts = [];

  closeModal("lockout-screen", { restoreFocus: false });
  showLoginModal();
}

async function completeAuthenticatedBootstrap(user) {
  if (state.currentUser?.uid !== user?.uid) {
    resetAlertsEtag();
  }
  state.currentUser = user;
  state.groupsLoaded = false;
  state.facilitiesLoaded = false;
  state.currentGroups = [];
  renderUserBadge(user);

  hideLoginModal();
  closeModal("lockout-screen", { restoreFocus: false });

  const isAdmin = user.role === "admin";
  document.querySelectorAll(".admin-only").forEach((el) => {
    el.style.display = isAdmin ? "" : "none";
  });
  document.querySelectorAll(".user-only").forEach((el) => {
    el.style.display = isAdmin ? "none" : "";
  });
  // Someone else may have signed in while an administrator's Health page was open
  if (!isAdmin && document.getElementById("view-health")?.classList?.contains("active")) {
    window.activateTab?.("view-map");
  }
  if (typeof window !== "undefined" && typeof window.renderDiagnosticsTelemetry === "function") {
    window.renderDiagnosticsTelemetry();
  }

  initMap();
  applyAccountMapSettings();

  // Parallelize startup fetches while preserving deterministic render order:
  // session alert filters from fetchSystemConfig apply before alerts and facilities render.
  const configPromise = fetchSystemConfig();
  const alertsPromise = loadActiveAlerts({ beforeRender: configPromise });
  const facilitiesPromise = loadFacilitiesOnMap(true, {
    beforeRender: Promise.all([configPromise, alertsPromise])
  });
  await Promise.all([configPromise, alertsPromise, facilitiesPromise]);

  // Initialize Facility Radius UI and Spotlight Mask
  const slider = document.getElementById("facility-radius-slider");
  if (slider) slider.value = String(state.facilityRadiusMiles);
  const badge = document.getElementById("radius-val-badge");
  if (badge) badge.textContent = `${state.facilityRadiusMiles.toFixed(1)} mi`;
  renderSpotlightMask();

  // Automated 60-second background polling (visibility-aware & single-flight)
  if (!alertPollingController) {
    alertPollingController = createManagedInterval(() => loadActiveAlerts(), 60000, {
      shouldRun: () => Boolean(state.authToken && state.currentUser),
      onTimerChange: (id) => {
        if (typeof window !== "undefined") {
          window.__pollInterval = id;
        }
      }
    });
  }
  alertPollingController.start();

  // Start admin Cloudflare KV telemetry polling only after authentication
  startTelemetryPolling();
  if (typeof window !== "undefined" && typeof window.fetchTelemetryStats === "function") {
    window.fetchTelemetryStats();
  }
}

/**
 * Validates session credentials against /api/me and bootstraps the main operational view.
 */
export async function checkAuthAndLoad() {
  if (inFlightAuthCheck) return inFlightAuthCheck;
  inFlightAuthCheck = (async () => {
    // Always initialize Firebase Auth when configured so onIdTokenChanged stays attached
    // even when localStorage already holds a valid token.
    const firebaseStartupPromise = ensureFirebaseAuthInitialized();

    if (!state.authToken) {
      await tryCompleteOAuthRedirect();
    }
    if (!state.authToken) {
      // Check if Firebase Auth has a persistent session in indexedDB/localStorage
      const fb = await firebaseStartupPromise;
      if (fb?.auth) {
        try {
          if (typeof fb.auth.authStateReady === "function") {
            await fb.auth.authStateReady();
          }
          if (fb.auth.currentUser) {
            const token = await fb.auth.currentUser.getIdToken();
            if (token) {
              state.authToken = token;
              localStorage.setItem("auth_token", token);
            }
          }
        } catch (err) {
          console.warn("Persistent Firebase auth check:", err);
        }
      }
    }
    if (!state.authToken) {
      showLoginModal();
      return;
    }

    try {
      let res = await apiRequest("/api/me", {
        responseType: "raw",
        acceptedStatuses: [401, 403]
      });

      if (res.status === 401 && !res.__authRefreshAttempted) {
        // Attempt automatic Firebase ID token refresh before giving up
        const refreshedToken = await refreshFirebaseTokenIfPossible();
        if (refreshedToken) {
          res = await apiRequest("/api/me", {
            headers: { Authorization: `Bearer ${refreshedToken}` },
            responseType: "raw",
            acceptedStatuses: [401, 403]
          });
        }
      }

      if (res.status === 403) {
        const data = await res.json().catch(() => ({}));
        hideLoginModal();
        if (data.error === "account_not_invited") {
          showLockoutScreen(
            "ban",
            "Access Restricted: Pre-Approval Required",
            data.message || "An administrator must add your email address to Mission Control before you can sign in."
          );
          return;
        }
        if (data.error === "domain_not_allowed") {
          showLockoutScreen(
            "ban",
            "Access Restricted: Domain Not Authorized",
            data.message || "Your email domain is not authorized for access to Mission Control."
          );
          return;
        }
        if (data.error === "account_pending_approval") {
          showLockoutScreen(
            "clock",
            "Access Pending Administrator Approval",
            data.message ||
              "Your account is awaiting administrator approval. Zero view access is granted until verified."
          );
          return;
        }
        if (data.error === "account_disabled") {
          showLockoutScreen(
            "lock",
            "Account Deactivated",
            data.message || "Your account has been deactivated by an administrator."
          );
          return;
        }
        showLockoutScreen(
          "ban",
          "Access Denied",
          data.message || "You do not have permission to access Mission Control."
        );
        return;
      }

      if (res.status === 401) {
        const data = await res.json().catch(() => ({}));
        handleAuthSessionExpired(data.message || "Invalid or expired authentication credentials.");
        return;
      }

      const { user } = await res.json();
      await completeAuthenticatedBootstrap(user);
      // Ensure startup Firebase Auth listener registration completes
      await firebaseStartupPromise;
    } catch (err) {
      console.error("Auth check failed:", err);
      const isHttpError = Boolean(err?.status && !err.isNetworkError);
      const recoveryTitle = isHttpError
        ? `Unable to reach Mission Control (HTTP ${err.status})`
        : "Unable to reach Mission Control";

      if (state.authToken) {
        const recoveryMessage = isHttpError
          ? "Your saved session is still intact. Check your connection and try again."
          : "Your saved session is still intact. Check your internet connection and try again.";
        showLoginModal();
        showLoginRecoveryBanner(recoveryTitle, recoveryMessage);
        return;
      }

      const fallbackMessage = isHttpError
        ? `Unable to reach Mission Control (HTTP ${err.status}). Please try again in a moment.`
        : "Unable to reach Mission Control. Check your internet connection and try again.";
      showLoginModal(fallbackMessage);
    }
  })().finally(() => {
    inFlightAuthCheck = null;
  });
  return inFlightAuthCheck;
}
