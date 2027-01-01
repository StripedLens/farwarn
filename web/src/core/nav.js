// web/src/core/nav.js
// Navigation, URL deep linking, tabs, clock, and telemetry

import { state } from "./state.js";
import { apiRequest } from "./api.js";
import { showToast } from "./utils.js";
import {
  loadGroupsModule,
  loadFacilitiesModule,
  loadUsersModule,
  loadSettingsUnifiedModule,
  getLoadedSettingsUnifiedModule,
  loadHistoryModule,
  loadHealthModule
} from "./lazy.js";
import { loadAuthPolicyConfig } from "../admin/settings.js";
import { showLoginModal, refreshFirebaseTokenIfPossible, handleAuthSessionExpired } from "../auth/auth.js";
import { createAuthFetchWrapper } from "../auth/interceptor.js";
import {
  initModalController,
  getOpenModalStack,
  setBackgroundInert,
  setElementInert,
  trapFocusInContainer
} from "./modal.js";
import { showUnsavedSettingsDialog } from "./dialogs.js";
import { createManagedInterval } from "./polling.js";

export const MOBILE_NAV_BREAKPOINT = 900;
const NAV_SCROLL_CUE_FALLBACK_MS = 350;
let mobileNavDrawerOpen = false;
let mobileNavKeydownDoc = null;
let navScrollCueTimer = null;

function handleMobileNavKeydown(e) {
  if (!mobileNavDrawerOpen || getOpenModalStack().length > 0) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeMobileNavDrawer({ restoreFocus: true });
    return;
  }
  if (e.key === "Tab") {
    const drawer = document.getElementById("mobile-nav-drawer");
    if (drawer) {
      trapFocusInContainer(drawer, e);
    }
  }
}

export function isMobileNavViewport() {
  return typeof window !== "undefined" && window.innerWidth <= MOBILE_NAV_BREAKPOINT;
}

export function getActiveViewId() {
  if (typeof document === "undefined") return "view-map";
  const currentActivePanel = document.querySelector(".view-panel.active");
  return currentActivePanel ? currentActivePanel.id : "view-map";
}

function setAttr(el, name, value) {
  if (el && typeof el.setAttribute === "function") {
    el.setAttribute(name, value);
  }
}

export function syncHeaderMenuButton(activeView = getActiveViewId()) {
  if (typeof document === "undefined") return;
  const btn = document.getElementById("btn-toggle-layer-dock");
  if (!btn) return;

  if (isMobileNavViewport()) {
    btn.hidden = false;
    if (btn.style) btn.style.display = "";
    setAttr(btn, "aria-controls", "mobile-nav-drawer");
    setAttr(btn, "aria-expanded", mobileNavDrawerOpen ? "true" : "false");
    const label = mobileNavDrawerOpen ? "Close navigation menu" : "Open navigation menu";
    setAttr(btn, "aria-label", label);
    setAttr(btn, "title", label);
    return;
  }

  const isMapView = activeView === "view-map";
  btn.hidden = !isMapView;
  if (btn.style) btn.style.display = isMapView ? "" : "none";
  setAttr(btn, "aria-controls", "map-layer-dock");
  setAttr(btn, "aria-expanded", state.layerDockMode === "drawer" ? "true" : "false");
  setAttr(btn, "aria-label", "Toggle Map Layers Sidebar");
  setAttr(btn, "title", "Toggle Map Layers Sidebar");
}

export function setMobileNavDrawerOpen(nextOpen, { restoreFocus = false } = {}) {
  if (typeof document === "undefined") return;
  const drawer = document.getElementById("mobile-nav-drawer");
  const backdrop = document.getElementById("mobile-nav-backdrop");
  const shouldOpen = Boolean(nextOpen) && isMobileNavViewport();
  mobileNavDrawerOpen = shouldOpen;

  if (shouldOpen && typeof window !== "undefined" && typeof window.toggleMobileLayerSheet === "function") {
    window.toggleMobileLayerSheet(false, { restoreFocus: false });
  }

  if (drawer) {
    if (shouldOpen) {
      setElementInert(drawer, false);
    }
    drawer.classList?.toggle("open", shouldOpen);
    setAttr(drawer, "aria-hidden", shouldOpen ? "false" : "true");
    if (!shouldOpen) {
      setElementInert(drawer, true);
    }
  }
  if (backdrop) {
    backdrop.classList?.toggle("open", shouldOpen);
    setAttr(backdrop, "aria-hidden", shouldOpen ? "false" : "true");
  }

  setBackgroundInert("mobile-nav-drawer", shouldOpen);
  syncHeaderMenuButton();

  if (shouldOpen && drawer) {
    void drawer.offsetWidth;
    const closeBtn = document.getElementById("btn-close-mobile-nav-drawer");
    const focusTarget = closeBtn || drawer.querySelector?.(".mobile-nav-item.active") || drawer;
    if (focusTarget && typeof focusTarget.focus === "function") {
      try {
        focusTarget.focus();
      } catch (_) {}
    }
  } else if (!shouldOpen && restoreFocus) {
    const menuBtn = document.getElementById("btn-toggle-layer-dock");
    if (menuBtn && typeof menuBtn.focus === "function") {
      try {
        menuBtn.focus();
      } catch (_) {}
    }
  }
}

export function closeMobileNavDrawer(options = { restoreFocus: true }) {
  setMobileNavDrawerOpen(false, options);
}

export function toggleMobileNavDrawer(forceState) {
  const next = forceState !== undefined ? Boolean(forceState) : !mobileNavDrawerOpen;
  setMobileNavDrawerOpen(next, { restoreFocus: !next });
}

export function toggleHeaderMenu() {
  if (isMobileNavViewport()) {
    toggleMobileNavDrawer();
    return;
  }
  if (typeof window !== "undefined" && typeof window.toggleLayerDockMode === "function") {
    window.toggleLayerDockMode();
  }
}

function getNavScrollBehavior() {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return "instant";
      }
    } catch (_) {}
  }
  return "smooth";
}

function isNavTabVisible(el) {
  if (!el || el.hidden) return false;
  if (el.style?.display === "none") return false;
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    try {
      const computed = window.getComputedStyle(el);
      if (computed && (computed.display === "none" || computed.visibility === "hidden")) {
        return false;
      }
    } catch (_) {}
  }
  return true;
}

function clearNavScrollCueTimer() {
  if (navScrollCueTimer !== null) {
    clearTimeout(navScrollCueTimer);
    navScrollCueTimer = null;
  }
}

function handleNavScrollEnd() {
  clearNavScrollCueTimer();
  updateNavScrollCues();
}

function scheduleNavScrollCueRefresh() {
  clearNavScrollCueTimer();
  navScrollCueTimer = setTimeout(() => {
    navScrollCueTimer = null;
    updateNavScrollCues();
  }, NAV_SCROLL_CUE_FALLBACK_MS);
  if (navScrollCueTimer && typeof navScrollCueTimer.unref === "function") {
    navScrollCueTimer.unref();
  }
}

export function updateNavScrollCues() {
  if (typeof document === "undefined") return;
  const shell = document.getElementById("nav-scroll-shell");
  const nav = document.getElementById("primary-nav");
  if (!shell || !nav) return;

  const maxScrollLeft = Math.max(0, (nav.scrollWidth || 0) - (nav.clientWidth || 0));
  const scrollLeft = nav.scrollLeft || 0;
  const hasOverflow = maxScrollLeft > 2;
  const canScrollLeft = hasOverflow && scrollLeft > 2;
  const canScrollRight = hasOverflow && scrollLeft < maxScrollLeft - 2;

  shell.classList.toggle("can-scroll-left", canScrollLeft);
  shell.classList.toggle("can-scroll-right", canScrollRight);
  shell.classList.toggle("at-scroll-end", !canScrollRight);
}

const VIEW_LABELS = Object.freeze({
  "view-map": "Map",
  "view-groups": "Locations",
  "view-users": "Users",
  "view-history": "History",
  "view-health": "Health",
  "view-settings": "Settings"
});

let settingsLeavePromptActive = false;

function restoreSettingsUrlHistory() {
  if (typeof window === "undefined" || !window.history || typeof window.history.pushState !== "function") return;
  try {
    const u = new URL(window.location);
    u.searchParams.set("tab", "settings");
    window.history.pushState({}, "", u);
  } catch (_) {}
}

export function activateTab(targetView, updateUrl = true, options = {}) {
  if (targetView === "view-health" && state.currentUser?.role !== "admin") targetView = "view-map";
  const tab = document.querySelector(`.nav-tab[data-view="${targetView}"]`);
  if (!tab) return;

  const currentActivePanel = document.querySelector(".view-panel.active");
  const currentView = currentActivePanel ? currentActivePanel.id : null;

  if (currentView && currentView !== targetView) {
    if (state.isFacilityGridEditMode) {
      showToast(
        "⚠️ You are editing facilities in the grid. Please save or cancel your grid edits before navigating away.",
        "warning"
      );
      return;
    }
    if (state.isGroupEditMode) {
      showToast(
        "⚠️ You are editing the group hierarchy. Please save or cancel your group changes before navigating away.",
        "warning"
      );
      return;
    }
    if (currentView === "view-settings" && !options.skipSettingsGuard) {
      const settingsMod = getLoadedSettingsUnifiedModule();
      if (settingsMod?.hasUnsavedSettingsChanges?.()) {
        if (settingsLeavePromptActive) {
          if (options.fromPopstate) restoreSettingsUrlHistory();
          return;
        }
        settingsLeavePromptActive = true;
        const dirtySections =
          typeof settingsMod.getDirtySettingsLabels === "function"
            ? settingsMod.getDirtySettingsLabels()
            : typeof settingsMod.getDirtySettingsSlices === "function"
              ? settingsMod.getDirtySettingsSlices()
              : [];
        const targetLabel = VIEW_LABELS[targetView] || "another tab";
        showUnsavedSettingsDialog({
          dirtySections,
          targetLabel,
          onSave: () => settingsMod.s4SaveAll()
        })
          .then((outcome) => {
            settingsLeavePromptActive = false;
            if (outcome === "saved") {
              activateTab(targetView, updateUrl, { ...options, skipSettingsGuard: true });
            } else if (outcome === "discard") {
              settingsMod.s4DiscardAll?.();
              activateTab(targetView, updateUrl, { ...options, skipSettingsGuard: true });
            } else if (options.fromPopstate) {
              restoreSettingsUrlHistory();
            }
          })
          .catch(() => {
            settingsLeavePromptActive = false;
            if (options.fromPopstate) restoreSettingsUrlHistory();
          });
        return;
      }
    }
  }

  document.querySelectorAll(".nav-tab").forEach((t) => {
    t.classList.remove("active");
    if (typeof t.removeAttribute === "function") t.removeAttribute("aria-current");
  });
  document.querySelectorAll(".mobile-nav-item").forEach((item) => {
    const isTarget = item.getAttribute?.("data-view") === targetView;
    item.classList.toggle("active", isTarget);
    if (isTarget) {
      if (typeof item.setAttribute === "function") item.setAttribute("aria-current", "page");
    } else if (typeof item.removeAttribute === "function") {
      item.removeAttribute("aria-current");
    }
  });
  document.querySelectorAll(".view-panel").forEach((p) => {
    p.classList.remove("active");
  });
  tab.classList.add("active");
  if (typeof tab.setAttribute === "function") tab.setAttribute("aria-current", "page");
  const targetEl = document.getElementById(targetView);
  if (targetEl) targetEl.classList.add("active");

  if (mobileNavDrawerOpen) {
    closeMobileNavDrawer({ restoreFocus: false });
  }
  syncHeaderMenuButton(targetView);
  clearNavScrollCueTimer();
  if (isMobileNavViewport()) {
    const primaryNav = document.getElementById("primary-nav");
    const visibleTabs = Array.from(document.querySelectorAll(".nav-tab")).filter(isNavTabVisible);
    const rightmostVisibleTab = visibleTabs.length > 0 ? visibleTabs[visibleTabs.length - 1] : null;
    const behavior = getNavScrollBehavior();

    if (primaryNav && tab === rightmostVisibleTab) {
      const maxScrollLeft = Math.max(0, (primaryNav.scrollWidth || 0) - (primaryNav.clientWidth || 0));
      if (typeof primaryNav.scrollTo === "function") {
        try {
          primaryNav.scrollTo({ left: maxScrollLeft, behavior });
        } catch (_) {
          primaryNav.scrollLeft = maxScrollLeft;
        }
      } else {
        primaryNav.scrollLeft = maxScrollLeft;
      }
    } else if (typeof tab.scrollIntoView === "function") {
      try {
        tab.scrollIntoView({ behavior, block: "nearest", inline: "center" });
      } catch (_) {}
    }
    updateNavScrollCues();
    scheduleNavScrollCueRefresh();
  } else {
    updateNavScrollCues();
  }

  if (updateUrl) {
    const tabParam =
      targetView === "view-map"
        ? "map"
        : targetView === "view-groups"
          ? "locations"
          : targetView === "view-users"
            ? "users"
            : targetView === "view-history"
              ? "history"
              : targetView === "view-health"
                ? "health"
                : "settings";
    const u = new URL(window.location);
    u.searchParams.set("tab", tabParam);
    window.history.replaceState({}, "", u);
  }

  const reuseExisting = Boolean(options?.reuseExisting);
  if (targetView === "view-map" && state.mapInstance) {
    setTimeout(() => state.mapInstance.invalidateSize(), 100);
  } else if (targetView === "view-groups") {
    Promise.all([loadGroupsModule(), loadFacilitiesModule()]).then(([groupsMod, facilitiesMod]) => {
      if (groupsMod && typeof groupsMod.loadAdminGroups === "function") {
        groupsMod.loadAdminGroups({ reuseExisting });
      }
      if (facilitiesMod && typeof facilitiesMod.loadAdminFacilities === "function") {
        facilitiesMod.loadAdminFacilities({ reuseExisting });
      }
    });
  } else if (targetView === "view-users") {
    loadUsersModule().then((usersMod) => {
      if (!usersMod) return;
      if (state.currentUser?.role === "admin") {
        if (typeof usersMod.loadAdminInvites === "function") usersMod.loadAdminInvites();
        if (typeof loadAuthPolicyConfig === "function") loadAuthPolicyConfig({ reuseExisting });
      }
      if (typeof usersMod.loadAdminUsers === "function") usersMod.loadAdminUsers();
    });
  } else if (targetView === "view-history") {
    loadHistoryModule().then((historyMod) => {
      if (historyMod && typeof historyMod.loadNotificationHistory === "function") {
        historyMod.loadNotificationHistory({ resetPage: !reuseExisting });
      }
    });
  } else if (targetView === "view-health") {
    loadHealthModule().then((healthMod) => healthMod?.openHealthPage());
  } else if (targetView === "view-settings") {
    loadSettingsUnifiedModule().then(async (settingsMod) => {
      if (!settingsMod) return;
      if (options?.settingsTab && typeof settingsMod.s4SwitchTab === "function") {
        settingsMod.s4SwitchTab(options.settingsTab, options.settingsPage);
      }
      if (typeof settingsMod.load4ScreenSettings === "function") {
        await settingsMod.load4ScreenSettings();
      }
      if (options?.settingsTab && typeof settingsMod.s4SwitchTab === "function") {
        settingsMod.s4SwitchTab(options.settingsTab, options.settingsPage);
      }
    });
  }
}

export function switchMobileMapView(mode) {
  const container = document.getElementById("view-map");
  const btnMap = document.getElementById("btn-mobile-show-map");
  const btnFeed = document.getElementById("btn-mobile-show-feed");
  if (!container) return;

  if (mode === "feed") {
    container.classList.add("mobile-show-feed");
    container.classList.remove("mobile-show-map");
    if (btnFeed) btnFeed.classList.add("active");
    if (btnMap) btnMap.classList.remove("active");
  } else {
    container.classList.remove("mobile-show-feed");
    container.classList.add("mobile-show-map");
    if (btnMap) btnMap.classList.add("active");
    if (btnFeed) btnFeed.classList.remove("active");
  }

  if (state.mapInstance) {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => state.mapInstance?.invalidateSize());
    }
    setTimeout(() => {
      if (state.mapInstance) state.mapInstance.invalidateSize();
    }, 150);
  }
}

if (typeof window !== "undefined") {
  window.activateTab = activateTab;
  window.switchMobileMapView = switchMobileMapView;
  window.toggleHeaderMenu = toggleHeaderMenu;
  window.closeMobileNavDrawer = closeMobileNavDrawer;
}

export function initNav() {
  const handleTabSelection = (el) => {
    const targetView = el.getAttribute("data-view");
    if (el.classList.contains("admin-only") && state.currentUser?.role !== "admin") {
      showToast("Administrator role required to access this console. Please sign in.", "warning");
      showLoginModal();
      return;
    }

    activateTab(targetView, true);
  };

  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => handleTabSelection(tab));
  });

  document.querySelectorAll(".mobile-nav-item").forEach((item) => {
    item.addEventListener("click", () => handleTabSelection(item));
  });

  const mobileNavBackdrop = document.getElementById("mobile-nav-backdrop");
  if (mobileNavBackdrop) {
    mobileNavBackdrop.addEventListener("click", () => closeMobileNavDrawer());
  }

  const primaryNav = document.getElementById("primary-nav");
  if (primaryNav) {
    primaryNav.addEventListener("scroll", updateNavScrollCues, { passive: true });
    primaryNav.addEventListener("scrollend", handleNavScrollEnd, { passive: true });
  }

  const initialDrawer = document.getElementById("mobile-nav-drawer");
  if (initialDrawer && !mobileNavDrawerOpen) {
    setElementInert(initialDrawer, true);
  }

  if (mobileNavKeydownDoc !== document && typeof document.addEventListener === "function") {
    mobileNavKeydownDoc = document;
    document.addEventListener("keydown", handleMobileNavKeydown);
  }

  window.addEventListener("resize", () => {
    if (!isMobileNavViewport() && mobileNavDrawerOpen) {
      closeMobileNavDrawer({ restoreFocus: false });
    }
    syncHeaderMenuButton();
    updateNavScrollCues();
  });

  syncHeaderMenuButton();
  updateNavScrollCues();

  window.addEventListener("popstate", () => {
    if (state.isFacilityGridEditMode || state.isGroupEditMode) {
      showToast("⚠️ Navigation blocked: Unsaved changes in active edit mode.", "warning");
      const currentActivePanel = document.querySelector(".view-panel.active");
      const currentView = currentActivePanel ? currentActivePanel.id : "view-map";
      const tabParam = currentView === "view-map" ? "map" : currentView === "view-groups" ? "directory" : "settings";
      const u = new URL(window.location);
      u.searchParams.set("tab", tabParam);
      window.history.pushState({}, "", u);
      return;
    }
    const tabParam = new URLSearchParams(window.location.search).get("tab") || "map";
    if (tabParam === "settings" || tabParam === "config") {
      activateTab("view-settings", false, { fromPopstate: true });
    } else if (tabParam === "users") {
      activateTab("view-users", false, { fromPopstate: true });
    } else if (tabParam === "history") {
      activateTab("view-history", false, { fromPopstate: true });
    } else if (tabParam === "health") {
      activateTab("view-health", false, { fromPopstate: true });
    } else if (tabParam === "locations" || tabParam === "directory" || tabParam === "groups") {
      activateTab("view-groups", false, { fromPopstate: true });
    } else {
      activateTab("view-map", false, { fromPopstate: true });
    }
  });

  window.addEventListener("beforeunload", (e) => {
    if (state.isFacilityGridEditMode || state.isGroupEditMode) {
      e.preventDefault();
      e.returnValue = "You have unsaved changes in an active edit mode.";
      return e.returnValue;
    }
  });

  // Initialize shared modal controller (Escape + backdrop click handling)
  initModalController();
}

export function restoreUrlTab() {
  const urlTab = new URLSearchParams(window.location.search).get("tab");
  if (urlTab) {
    if (urlTab === "settings" || urlTab === "config") {
      activateTab("view-settings", false, { reuseExisting: true });
    } else if (urlTab === "users") {
      activateTab("view-users", false, { reuseExisting: true });
    } else if (urlTab === "history") {
      activateTab("view-history", false, { reuseExisting: false });
    } else if (urlTab === "health") {
      activateTab("view-health", false);
    } else if (urlTab === "locations" || urlTab === "directory" || urlTab === "groups") {
      activateTab("view-groups", false, { reuseExisting: true });
    } else if (urlTab === "map") {
      activateTab("view-map", false, { reuseExisting: true });
    }
  }
}

// Live Footer Clock
export function updateFooterClock() {
  const el = document.getElementById("footer-server-time");
  if (el) {
    const d = new Date();
    el.textContent = `${d.toUTCString().slice(17, 25)} UTC`;
  }
}

// Diagnostics Telemetry & Metered Quotas
let currentTelemetryData = {
  writes: 0,
  writesLimit: 1000,
  reads: 0,
  readsLimit: 100000,
  deletes: 0,
  deletesLimit: 1000,
  runtimeMs: 0,
  runtimeLimitMs: 10,
  storageMode: "kv"
};

export function shouldShowCloudflareTelemetry() {
  const isAdmin = state.currentUser?.role === "admin";
  if (!isAdmin) return false;
  const mode = String(currentTelemetryData.storageMode || currentTelemetryData.storage || "").toLowerCase();
  if (mode === "sqlite" || currentTelemetryData.isStandaloneSqlite === true) {
    return false;
  }
  return true;
}

export function renderDiagnosticsTelemetry() {
  if (typeof document === "undefined") return;

  const telemetryBar = document.getElementById("diagnostics-telemetry-bar");
  const quotaDot = document.getElementById("diag-quota-dot");
  const showTelemetry = shouldShowCloudflareTelemetry();

  if (telemetryBar) {
    telemetryBar.style.display = showTelemetry ? "flex" : "none";
  }

  const writesEl = document.getElementById("diag-kv-writes");
  const deletesEl = document.getElementById("diag-kv-deletes");
  const readsEl = document.getElementById("diag-kv-reads");
  const runtimeEl = document.getElementById("diag-worker-runtime");

  const writesNum = Number(currentTelemetryData.writes || 0);
  const writesLimit = Number(currentTelemetryData.writesLimit || 1000);
  const writesPct =
    currentTelemetryData.writesPct !== undefined
      ? Number(currentTelemetryData.writesPct)
      : Math.round((writesNum / writesLimit) * 1000) / 10;

  const deletesNum = Number(currentTelemetryData.deletes || 0);
  const deletesLimit = Number(currentTelemetryData.deletesLimit || 1000);
  const deletesPct =
    currentTelemetryData.deletesPct !== undefined
      ? Number(currentTelemetryData.deletesPct)
      : Math.round((deletesNum / deletesLimit) * 1000) / 10;

  const readsNum = Number(currentTelemetryData.reads || 0);
  const readsLimit = Number(currentTelemetryData.readsLimit || 100000);
  const readsPct =
    currentTelemetryData.readsPct !== undefined
      ? Number(currentTelemetryData.readsPct)
      : Math.round((readsNum / readsLimit) * 1000) / 10;

  const cutOff = currentTelemetryData.cutOff;

  if (writesEl && currentTelemetryData.writes !== undefined) {
    const writes = writesNum.toLocaleString();
    const limit = writesLimit.toLocaleString();
    const isCapped = writesPct >= 100;
    writesEl.textContent = `📝 Writes: ${writes}/${limit} (${writesPct}%${isCapped ? " - Safe Fallback" : ""})`;
    writesEl.title = isCapped
      ? "Daily Cloudflare KV write quota reached. The app is automatically utilizing in-memory safe caching until 00:00 UTC daily reset."
      : `Daily KV Writes: ${writes} of ${limit}`;
    if (writesPct >= 90) writesEl.style.borderColor = "var(--accent-red)";
    else if (writesPct >= 70) writesEl.style.borderColor = "var(--accent-orange)";
    else writesEl.style.borderColor = "";
  }

  if (deletesEl && currentTelemetryData.deletes !== undefined) {
    const deletes = deletesNum.toLocaleString();
    const limit = deletesLimit.toLocaleString();
    const isCapped = deletesPct >= 100;
    deletesEl.textContent = `🗑️ Deletes: ${deletes}/${limit} (${deletesPct}%${isCapped ? " - Safe Fallback" : ""})`;
    deletesEl.title = isCapped
      ? "Daily Cloudflare KV delete quota reached (429). The app is automatically utilizing in-memory safe deletion until 00:00 UTC daily reset."
      : `Daily KV Deletes: ${deletes} of ${limit}`;
    if (deletesPct >= 90) deletesEl.style.borderColor = "var(--accent-red)";
    else if (deletesPct >= 70) deletesEl.style.borderColor = "var(--accent-orange)";
    else deletesEl.style.borderColor = "";
  }

  if (readsEl && currentTelemetryData.reads !== undefined) {
    const reads = readsNum.toLocaleString();
    const limit = readsLimit.toLocaleString();
    const isCapped = readsPct >= 100;
    readsEl.textContent = `📖 Reads: ${reads}/${limit} (${readsPct}%${isCapped ? " - Safe Fallback" : ""})`;
    readsEl.title = isCapped
      ? "Daily Cloudflare KV read quota reached. The app is automatically serving cached telemetry until 00:00 UTC daily reset."
      : `Daily KV Reads: ${reads} of ${limit}`;
    if (readsPct >= 90) readsEl.style.borderColor = "var(--accent-red)";
    else if (readsPct >= 70) readsEl.style.borderColor = "var(--accent-orange)";
    else readsEl.style.borderColor = "";
  }

  if (runtimeEl) {
    const known = Number.isFinite(cutOff);
    runtimeEl.textContent = `⚡ Cut off (24 h): ${known ? cutOff.toLocaleString() : "not known"}`;
    runtimeEl.style.borderColor = known && cutOff > 0 ? "var(--accent-red)" : "";
  }

  // Update subtle quota warning/critical indicator dot on the footer Logs button
  if (quotaDot) {
    const maxPct = Math.max(writesPct, deletesPct, readsPct);
    if (!showTelemetry || maxPct < 70) {
      quotaDot.style.display = "none";
      quotaDot.classList.remove("warn", "critical");
      quotaDot.removeAttribute("title");
    } else if (maxPct >= 90) {
      quotaDot.style.display = "inline-block";
      quotaDot.classList.remove("warn");
      quotaDot.classList.add("critical");
      quotaDot.title = `Critical quota usage (${maxPct}%) — open Diagnostics for details`;
    } else {
      quotaDot.style.display = "inline-block";
      quotaDot.classList.remove("critical");
      quotaDot.classList.add("warn");
      quotaDot.title = `Elevated quota usage (${maxPct}%) — open Diagnostics for details`;
    }
  }
}

let telemetryFetchInFlight = null;
let telemetryPollingController = null;

export function syncTelemetryPolling() {
  if (telemetryPollingController) {
    telemetryPollingController.sync();
  }
}

export function startTelemetryPolling() {
  if (!telemetryPollingController) {
    telemetryPollingController = createManagedInterval(() => fetchTelemetryStats(), 30000, {
      shouldRun: () => Boolean(state.authToken) && shouldShowCloudflareTelemetry()
    });
  }
  telemetryPollingController.start();
  return telemetryPollingController;
}

export function stopTelemetryPolling() {
  if (telemetryPollingController) {
    telemetryPollingController.stop();
    telemetryPollingController = null;
  }
}

export function getCurrentTelemetryData() {
  return { ...currentTelemetryData };
}

export function applyServerTimingHeader(timing) {
  if (!timing) return false;
  const m = String(timing).match(/dur=([0-9.]+)/);
  if (!m) return false;
  const parsedMs = parseFloat(m[1]);
  if (!Number.isFinite(parsedMs)) return false;
  if (parsedMs > 0) {
    updateFooterTelemetry({ runtimeMs: parsedMs });
    return true;
  }
  if (!currentTelemetryData.isLiveCloudflare && !(Number(currentTelemetryData.runtimeMs) > 0)) {
    updateFooterTelemetry({ runtimeMs: 0 });
    return true;
  }
  return false;
}

export function updateFooterTelemetry(partial) {
  if (partial && typeof partial === "object") {
    currentTelemetryData = { ...currentTelemetryData, ...partial };
  }
  renderDiagnosticsTelemetry();
  syncTelemetryPolling();
}

export async function fetchTelemetryStats() {
  if (!state.authToken || !shouldShowCloudflareTelemetry()) return;
  if (telemetryFetchInFlight) return telemetryFetchInFlight;

  telemetryFetchInFlight = (async () => {
    try {
      const data = await apiRequest("/api/telemetry/stats", { logErrors: false });
      if (data) {
        updateFooterTelemetry(data);
        if (telemetryPollingController) {
          telemetryPollingController.markRun();
        }
      }
    } catch {
      // Non-blocking telemetry stats fetch
    } finally {
      telemetryFetchInFlight = null;
    }
  })();

  return telemetryFetchInFlight;
}

// Global fetch wrapper: single-flight 401 token refresh for same-origin /api/* + Server-Timing inspection
if (typeof window !== "undefined" && window.fetch) {
  window.fetch = createAuthFetchWrapper(window.fetch, {
    getOrigin: () => window.location.origin,
    isLocalhost: () => window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1",
    getAuthToken: () => state.authToken,
    refreshToken: refreshFirebaseTokenIfPossible,
    onSessionExpired: handleAuthSessionExpired,
    onResponse: (res) => {
      try {
        if (res?.headers) {
          const timing = res.headers.get("server-timing");
          if (timing) {
            applyServerTimingHeader(timing);
          }
        }
      } catch (_) {}
    }
  });
}
