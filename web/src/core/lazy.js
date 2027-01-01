// web/src/core/lazy.js
// Lazy ESM chunk loader with in-flight promise deduplication, recoverable error toasts,
// and runtime module hooks for optional map overlays.

import { showToast } from "./utils.js";

const loadedModules = new Map();
const inFlightLoads = new Map();

async function loadChunk(key, label, importer, { silent = false } = {}) {
  if (loadedModules.has(key)) {
    return loadedModules.get(key);
  }
  if (inFlightLoads.has(key)) {
    return inFlightLoads.get(key);
  }

  const promise = Promise.resolve()
    .then(() => importer())
    .then((mod) => {
      loadedModules.set(key, mod);
      return mod;
    })
    .catch((err) => {
      console.error(`Failed to load ${label} module:`, err);
      if (!silent) {
        showToast(`Failed to load ${label}. Please check your connection and try again.`, "error");
      }
      return null;
    })
    .finally(() => {
      inFlightLoads.delete(key);
    });

  inFlightLoads.set(key, promise);
  return promise;
}

export function loadGroupsModule() {
  return loadChunk("groups", "Locations & Groups", () => import("../admin/groups.js"));
}

export function loadFacilitiesModule() {
  return loadChunk("facilities", "Facilities", () => import("../admin/facilities.js"));
}

export function loadUsersModule() {
  return loadChunk("users", "Users & Access", () => import("../admin/users.js"));
}

export function loadSettingsUnifiedModule() {
  return loadChunk("settings_unified", "Settings", () => import("../admin/settings_unified.js"));
}

export function getLoadedSettingsUnifiedModule() {
  return loadedModules.get("settings_unified") || null;
}

export function loadHealthModule() {
  return loadChunk("health", "Health", () => import("../admin/health.js"));
}

export function loadHistoryModule() {
  return loadChunk("history", "Notification History", () => import("../alerts/history.js"));
}

export function loadTropicalModule({ silent = false } = {}) {
  return loadChunk("tropical", "Tropical Storm Overlay", () => import("../radar/tropical.js"), { silent });
}

export function loadTornadoModule() {
  return loadChunk("tornado", "tornado layers", () => import("../tornado/tornado.js"));
}

export function getLoadedTornadoModule() {
  return loadedModules.get("tornado") || null;
}

export function registerFlightsModule(mod) {
  if (mod) {
    loadedModules.set("flights", mod);
  }
}

export function getLoadedFlightsModule() {
  return loadedModules.get("flights") || null;
}

export function registerTropicalModule(mod) {
  if (mod) {
    loadedModules.set("tropical", mod);
  }
}

export function getLoadedTropicalModule() {
  return loadedModules.get("tropical") || null;
}
