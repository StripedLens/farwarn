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
    if (!alert?.expires) continue;
    const expMs = new Date(alert.expires).getTime();
    if (Number.isFinite(expMs) && expMs < earliest) {
      earliest = expMs;
    }
  }
  return earliest;
}

function stableJson(value) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    const parts = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      parts[i] = value[i] === undefined ? "null" : stableJson(value[i]);
    }
    return `[${parts.join(",")}]`;
  }
  try {
    const keys = Object.keys(value).sort();
    const parts = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = value[k];
      if (v === undefined) continue;
      parts.push(`${JSON.stringify(k)}:${stableJson(v)}`);
    }
    return `{${parts.join(",")}}`;
  } catch {
    return "";
  }
}

function formatCoord(pt) {
  if (!Array.isArray(pt) || pt.length < 2) return "";
  return `${pt[0]},${pt[1]}`;
}

function summarizeCoordSequence(coords) {
  if (!Array.isArray(coords)) return "0";
  const n = coords.length;
  if (n === 0) return "0";
  const first = formatCoord(coords[0]);
  if (n === 1) return `1:${first}`;
  const mid = formatCoord(coords[n >> 1]);
  const last = formatCoord(coords[n - 1]);
  return `${n}:${first}|${mid}|${last}`;
}

function summarizePolygonRings(rings) {
  if (!Array.isArray(rings)) return "0";
  const ringCount = rings.length;
  if (ringCount === 0) return "0";
  if (ringCount === 1) return `1:${summarizeCoordSequence(rings[0])}`;
  return `${ringCount}:${summarizeCoordSequence(rings[0])}|${summarizeCoordSequence(rings[ringCount >> 1])}|${summarizeCoordSequence(rings[ringCount - 1])}`;
}

export function summarizeGeometry(geom, depth = 0) {
  if (!geom || typeof geom !== "object" || !geom.type) return "";
  const type = String(geom.type);
  const bbox = Array.isArray(geom.bbox) ? `|b:${geom.bbox.join(",")}` : "";
  const coords = geom.coordinates;

  if (type === "Point") {
    return `Point:${formatCoord(coords)}${bbox}`;
  }
  if (type === "MultiPoint" || type === "LineString") {
    return `${type}:${summarizeCoordSequence(coords)}${bbox}`;
  }
  if (type === "MultiLineString") {
    if (!Array.isArray(coords) || coords.length === 0) return `MultiLineString:0${bbox}`;
    const count = coords.length;
    if (count === 1) return `MultiLineString:1:${summarizeCoordSequence(coords[0])}${bbox}`;
    return `MultiLineString:${count}:${summarizeCoordSequence(coords[0])}|${summarizeCoordSequence(coords[count >> 1])}|${summarizeCoordSequence(coords[count - 1])}${bbox}`;
  }
  if (type === "Polygon") {
    return `Polygon:${summarizePolygonRings(coords)}${bbox}`;
  }
  if (type === "MultiPolygon") {
    if (!Array.isArray(coords) || coords.length === 0) return `MultiPolygon:0${bbox}`;
    const polyCount = coords.length;
    if (polyCount === 1) return `MultiPolygon:1:${summarizePolygonRings(coords[0])}${bbox}`;
    return `MultiPolygon:${polyCount}:${summarizePolygonRings(coords[0])}|${summarizePolygonRings(coords[polyCount >> 1])}|${summarizePolygonRings(coords[polyCount - 1])}${bbox}`;
  }
  if (type === "GeometryCollection") {
    const geoms = geom.geometries;
    if (!Array.isArray(geoms) || geoms.length === 0) return `GeometryCollection:0${bbox}`;
    const count = geoms.length;
    if (depth >= 4) return `GeometryCollection:${count}${bbox}`;
    if (count === 1) return `GeometryCollection:1:${summarizeGeometry(geoms[0], depth + 1)}${bbox}`;
    return `GeometryCollection:${count}:${summarizeGeometry(geoms[0], depth + 1)}|${summarizeGeometry(geoms[count >> 1], depth + 1)}|${summarizeGeometry(geoms[count - 1], depth + 1)}${bbox}`;
  }
  return `${type}:${Array.isArray(coords) ? coords.length : 0}${bbox}`;
}

function summarizePointSample(pt) {
  if (!pt || typeof pt !== "object") return "";
  return `${pt.lat ?? ""},${pt.lon ?? ""},${pt.time ?? pt.validTime ?? ""},${pt.stage ?? ""},${pt.category ?? ""},${pt.maxWind ?? pt.wind ?? ""},${pt.pressure ?? ""}`;
}

function summarizePointList(points) {
  if (!Array.isArray(points) || points.length === 0) return "0";
  const n = points.length;
  if (n === 1) return `1:${summarizePointSample(points[0])}`;
  if (n === 2) return `2:${summarizePointSample(points[0])}|${summarizePointSample(points[1])}`;
  return `${n}:${summarizePointSample(points[0])}|${summarizePointSample(points[n >> 1])}|${summarizePointSample(points[n - 1])}`;
}

function summarizeWindRadii(windRadii) {
  if (!windRadii) return "";
  if (Array.isArray(windRadii)) {
    if (windRadii.length === 0) return "";
    const out = new Array(windRadii.length);
    for (let i = 0; i < windRadii.length; i++) {
      const wr = windRadii[i];
      out[i] = wr ? `${wr.speedKts ?? ""}:${summarizeGeometry(wr.geometry)}` : "";
    }
    return out.sort().join(";");
  }
  return summarizeGeometry(windRadii);
}

/**
 * Canonical alert signature for HAZARD_TELEMETRY KV write gating.
 * Includes authoritative expires (omitting synthetic poll-relative fallbacks),
 * safety instructions, headline, threat metrics, telemetry, and compact geometry.
 * Excludes description-only narrative edits and volatile effective timestamps.
 */
export function computeAlertsSig(list) {
  if (!Array.isArray(list) || list.length === 0) return "";
  return list
    .map((a) => {
      if (!a || typeof a !== "object") return "";
      const facs = Array.isArray(a.affectedFacilityIds) ? a.affectedFacilityIds.slice().sort().join(",") : "";
      const telem = a.telemetry != null ? stableJson(a.telemetry) : "";
      const geom = summarizeGeometry(a.geometry);
      const expires = a.expiresIsSynthetic ? "" : (a.expires ?? "");
      return [
        a.id ?? "",
        a.event ?? "",
        a.severity ?? "",
        facs,
        a.headline ?? "",
        a.instruction ?? "",
        a.hailSize ?? "",
        a.maxWindGust ?? "",
        a.acres ?? "",
        a.magnitude ?? "",
        telem,
        geom,
        expires
      ].join("\x1f");
    })
    .sort()
    .join("\x1e");
}

/**
 * Canonical NHC tropical cyclone and disturbance signature for HAZARD_TELEMETRY KV write gating.
 */
export function computeStormsSig(list) {
  if (!Array.isArray(list) || list.length === 0) return "";
  return list
    .map((s) => {
      if (!s || typeof s !== "object") return "";
      const lat = s.lat ?? s.position?.lat ?? "";
      const lon = s.lon ?? s.position?.lon ?? "";
      const facs = Array.isArray(s.affectedFacilityIds) ? s.affectedFacilityIds.slice().sort().join(",") : "";
      return [
        s.id ?? "",
        s.name ?? "",
        s.classification ?? "",
        s.severity ?? "",
        lat,
        lon,
        s.intensityMph ?? "",
        s.pressureMb ?? "",
        s.headingDeg ?? "",
        s.speedMph ?? "",
        facs,
        s.advisoryUrl ?? "",
        summarizeGeometry(s.coneGeometry),
        summarizeGeometry(s.trackLine),
        summarizeGeometry(s.pastTrackLine),
        summarizePointList(s.pastPoints),
        summarizePointList(s.waypoints),
        summarizeWindRadii(s.windRadii),
        s.genesisPercent48h ?? "",
        s.genesisPercent7d ?? "",
        s.summary ?? "",
        summarizeGeometry(s.geometry)
      ].join("\x1f");
    })
    .sort()
    .join("\x1e");
}

/**
 * Canonical feed health signature for HAZARD_TELEMETRY KV write gating.
 * Excludes volatile outage duration counters (unreachableMins, feedUnreachableMins)
 * and poll timestamps (lastCheck, lastSuccessTime) so ongoing outages do not churn KV.
 */
export function computeFeedStatusSig(fs) {
  if (!fs?.feeds || typeof fs.feeds !== "object") return "";
  return Object.entries(fs.feeds)
    .map(([k, v]) => {
      const failedPartitions = Array.isArray(v?.failedPartitions) ? v.failedPartitions.slice().sort().join(",") : "";
      return [
        k,
        v?.ok ? 1 : 0,
        v?.status ?? "",
        v?.isStale ? 1 : 0,
        v?.truncated ? 1 : 0,
        v?.omittedCount || 0,
        v?.error ?? "",
        v?.partial ? 1 : 0,
        failedPartitions
      ].join("\x1f");
    })
    .sort()
    .join("\x1e");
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
