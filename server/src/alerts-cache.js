// server/src/alerts-cache.js
// Bounded in-isolate response and ETag cache for GET /api/alerts.

export const ALERTS_CACHE_MAX_ENTRIES = 256;
export const ALERTS_CACHE_TTL_MS = 20_000;

const TELEMETRY_KEYS = new Set(["HAZARD_TELEMETRY", "ACTIVE_ALERTS", "ACTIVE_TROPICAL_STORMS", "FEED_STATUS"]);

const WORKSPACE_KEYS = new Set(["GROUPS", "FACILITY_REGISTRY", "FACILITY_ZONE_CODES", "USERS_REGISTRY"]);

let telemetryRevision = 0;
let workspaceRevision = 0;
let latestTelemetryVersion = null;

function createCacheStore() {
  return { entries: new Map() };
}

const defaultCacheStore = createCacheStore();
const storageCacheStores = new WeakMap();

export function getAlertsCacheStore(env) {
  const storageKey = env?.HAZARD_STORAGE || env?.DB || env?.SQLITE_DB || env?.HAZARD_KV;
  if (storageKey && typeof storageKey === "object") {
    let store = storageCacheStores.get(storageKey);
    if (!store) {
      store = createCacheStore();
      storageCacheStores.set(storageKey, store);
    }
    return store;
  }
  return defaultCacheStore;
}

export function getAlertsCacheScope(currentUser) {
  if (!currentUser || currentUser.isSysAdmin || currentUser.uid === "system_admin") {
    return "sysadmin";
  }
  return `user:${currentUser.uid}`;
}

export function computeNextAlertExpiryMs(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) return Number.POSITIVE_INFINITY;
  let earliest = Number.POSITIVE_INFINITY;
  for (const alert of alerts) {
    if (!alert || !alert.expires) continue;
    const expMs = new Date(alert.expires).getTime();
    if (Number.isFinite(expMs) && expMs < earliest) {
      earliest = expMs;
    }
  }
  return earliest;
}

/**
 * Computes a deterministic, synchronous version marker for a HAZARD_TELEMETRY write.
 * Uses 64-bit FNV-1a over the canonical signatures and resolution metadata so identical
 * inputs always yield the exact same version string without async crypto overhead.
 */
export function computeTelemetryVersion({
  alertsSig = "",
  stormsSig = "",
  feedStatusSig = "",
  recentResolutions = [],
  lastUpdated = 0
} = {}) {
  const resolutionsSig = Array.isArray(recentResolutions)
    ? recentResolutions.map((r) => `${r?.id || ""}|${r?.resolutionType || ""}|${r?.resolvedAt || 0}`).join(";")
    : "";
  const input = `${lastUpdated}|${alertsSig}|${stormsSig}|${feedStatusSig}|${resolutionsSig}`;
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return `v1-${lastUpdated}-${hash.toString(16).padStart(16, "0")}`;
}

export function getAlertsCacheVersions() {
  return {
    telemetryRevision,
    workspaceRevision,
    latestTelemetryVersion
  };
}

export function bumpAlertsCacheTelemetryVersion(version = null) {
  telemetryRevision += 1;
  if (version !== null && version !== undefined) {
    latestTelemetryVersion = String(version);
  }
  defaultCacheStore.entries.clear();
  return telemetryRevision;
}

export function bumpAlertsCacheWorkspaceVersion() {
  workspaceRevision += 1;
  return workspaceRevision;
}

export function notifyAlertsCacheStorageMutation(key) {
  if (typeof key !== "string" || !key) return;
  if (TELEMETRY_KEYS.has(key)) {
    bumpAlertsCacheTelemetryVersion();
    return;
  }
  if (WORKSPACE_KEYS.has(key) || key.startsWith("USER:")) {
    bumpAlertsCacheWorkspaceVersion();
  }
}

export function getCachedAlertsEntry(env, scope, now = Date.now(), { ttlMs = ALERTS_CACHE_TTL_MS } = {}) {
  const store = getAlertsCacheStore(env);
  const entry = store.entries.get(scope);
  if (!entry) return null;

  const isExpiredByTtl = now - entry.cachedAt >= ttlMs;
  const isExpiredByAlert = now >= entry.nextExpiryMs;
  const isStaleTelemetry = entry.telemetryRevision !== telemetryRevision;
  const isStaleWorkspace = scope !== "sysadmin" && entry.workspaceRevision !== workspaceRevision;

  if (isExpiredByTtl || isExpiredByAlert || isStaleTelemetry || isStaleWorkspace) {
    store.entries.delete(scope);
    return null;
  }

  // Refresh LRU recency in Map insertion order
  store.entries.delete(scope);
  store.entries.set(scope, entry);
  return entry;
}

export function setCachedAlertsEntry(
  env,
  scope,
  entry,
  { maxEntries = ALERTS_CACHE_MAX_ENTRIES, ttlMs = ALERTS_CACHE_TTL_MS, now = entry?.cachedAt ?? Date.now() } = {}
) {
  if (!scope || !entry || maxEntries <= 0) return;
  const store = getAlertsCacheStore(env);
  if (store.entries.has(scope)) {
    store.entries.delete(scope);
  }

  // First prune any expired/stale entries when at capacity
  if (store.entries.size >= maxEntries) {
    for (const [k, existing] of store.entries.entries()) {
      const stale =
        now - existing.cachedAt >= ttlMs ||
        now >= existing.nextExpiryMs ||
        existing.telemetryRevision !== telemetryRevision ||
        (k !== "sysadmin" && existing.workspaceRevision !== workspaceRevision);
      if (stale) {
        store.entries.delete(k);
      }
    }
  }

  // Evict least-recently-used entries while still at or above capacity
  while (store.entries.size >= maxEntries) {
    const oldestKey = store.entries.keys().next().value;
    if (oldestKey === undefined) break;
    store.entries.delete(oldestKey);
  }

  store.entries.set(scope, entry);
}

export function resetAlertsResponseCache(env = null) {
  if (env) {
    const store = getAlertsCacheStore(env);
    store.entries.clear();
  } else {
    defaultCacheStore.entries.clear();
  }
  telemetryRevision += 1;
  workspaceRevision += 1;
  latestTelemetryVersion = null;
}
