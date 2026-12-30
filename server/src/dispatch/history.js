// server/src/dispatch/history.js
// Bounded 7-day notification delivery & resolution history ring buffer.
// Supports SqliteStorageAdapter, KvStorageAdapter, and MemoryStorageAdapter
// with credential/secret scrubbing, user scope filtering, and cursor pagination.

import { reportIssue } from "../issues.js";
import { filterAlertsForUser, getVisibleFacilitiesForUser, normalizeUserRole } from "../users.js";
import { WAITING_REASON } from "./held-alerts.js";

export const NOTIFICATION_HISTORY_KEY = "NOTIFICATION_HISTORY";
export const HISTORY_RETENTION_DAYS = 7;
export const HISTORY_RETENTION_SECONDS = HISTORY_RETENTION_DAYS * 24 * 60 * 60;
export const HISTORY_RETENTION_MS = HISTORY_RETENTION_SECONDS * 1000;
export const HISTORY_MAX_ENTRIES = 500;
export const HISTORY_MAX_ERROR_LENGTH = 240;

const VALID_CHANNELS = new Set(["push", "email", "telegram", "whatsapp", "signal"]);

/**
 * Normalizes internal channel identifiers (e.g. "fcm" -> "push").
 */
export function normalizeHistoryChannel(channel) {
  const raw = String(channel || "")
    .trim()
    .toLowerCase();
  if (!raw) return "unknown";
  if (raw === "fcm" || raw === "push" || raw === "push (fcm)") return "push";
  return raw;
}

/**
 * Strips secrets, tokens, API keys, credentials, email addresses, and phone numbers
 * from error messages before persisting to storage. Truncates to maxLen.
 */
export function sanitizeHistoryError(rawError, maxLen = HISTORY_MAX_ERROR_LENGTH) {
  if (rawError === null || rawError === undefined) return null;
  let text = typeof rawError === "string" ? rawError : rawError.message || String(rawError);
  text = text
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!text) return null;

  // Strip Telegram bot tokens in URLs or text (e.g. bot123456:ABC-DEF...)
  text = text.replace(/\bbot\d{5,}:[A-Za-z0-9_-]{10,}\b/gi, "bot[REDACTED]");

  // Strip Authorization / Bearer / Basic headers and tokens
  text = text.replace(/\b(Bearer|Basic|Token)\s+[A-Za-z0-9._~+/=-]{8,}\b/gi, "$1 [REDACTED]");

  // Strip JWTs (three base64url segments)
  text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_JWT]");

  // Strip URL userinfo credentials (https://user:pass@host)
  text = text.replace(/(https?:\/\/)([^/\s:@]+):([^/\s@]+)@/gi, "$1[REDACTED]@");

  // Strip sensitive query parameters or key=value pairs
  text = text.replace(
    /(\b(?:access_?token|api_?key|auth_?token|bot_?token|client_?secret|password|passwd|pwd|private_?key|secret|signature|token|x-api-key|x-admin-key)\b\s*[:=]\s*)([^\s,&;"'<>]+)/gi,
    "$1[REDACTED]"
  );

  // Strip AWS Access Key IDs (AKIA..., ASIA...)
  text = text.replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, "[REDACTED_KEY]");

  // Strip PEM private key blocks if ever leaked
  text = text.replace(/-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g, "[REDACTED_KEY]");

  // Strip raw recipient email addresses
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]");

  // Strip raw recipient phone numbers (E.164 or 10+ digit numbers)
  text = text.replace(/(?<!\w)\+?\d[\d\s().-]{8,}\d(?!\w)/g, (match) => {
    const digits = match.replace(/\D/g, "");
    // Avoid redacting short numeric codes or timestamps like 2026-12-23
    if (digits.length < 10 || /^\d{4}-\d{2}-\d{2}/.test(match.trim())) {
      return match;
    }
    return "[REDACTED_PHONE]";
  });

  // Strip long FCM device registration tokens (e.g. 60+ chars with colon/base64url)
  text = text.replace(/\b[A-Za-z0-9_-]{20,}:[A-Za-z0-9_-]{40,}\b/g, "[REDACTED_TOKEN]");

  text = text.replace(/\s{2,}/g, " ").trim();
  if (text.length > maxLen) {
    return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
  }
  return text;
}

/**
 * Normalizes raw settled per-channel results from dispatchMultiChannel / dispatchBatchMultiChannel.
 */
export function normalizeChannelOutcomes(rawResults = []) {
  if (!Array.isArray(rawResults)) return [];
  const outcomes = [];

  for (const item of rawResults) {
    if (!item || typeof item !== "object") continue;
    const channel = normalizeHistoryChannel(item.channel);
    let status = item.status;

    if (status !== "sent" && status !== "failed" && status !== "suppressed") {
      if (item.suppressed === true) {
        status = "suppressed";
      } else if (item.success === true) {
        status = "sent";
      } else {
        status = "failed";
      }
    }

    let rawError = item.error || null;
    if (!rawError && status === "failed" && Array.isArray(item.results)) {
      const firstErr = item.results.find((r) => r && !r.success && r.error)?.error;
      if (firstErr) rawError = firstErr;
    }

    const durationMs =
      Number.isFinite(Number(item.durationMs)) && Number(item.durationMs) >= 0
        ? Math.round(Number(item.durationMs))
        : null;

    const normalized = {
      channel,
      status,
      durationMs,
      error: status === "failed" ? sanitizeHistoryError(rawError || "Delivery failed") : null,
      reason:
        status === "suppressed"
          ? sanitizeHistoryError(item.reason || "Suppressed by active mobile alert profile")
          : null
    };

    outcomes.push(normalized);
  }

  return outcomes;
}

/**
 * Computes aggregate dispatch outcome status from per-channel outcomes.
 */
export function computeDispatchStatus(channels = []) {
  if (!Array.isArray(channels) || channels.length === 0) return "suppressed";
  let sentCount = 0;
  let failedCount = 0;
  let suppressedCount = 0;

  for (const ch of channels) {
    if (ch.status === "sent") sentCount++;
    else if (ch.status === "failed") failedCount++;
    // Waiting for a phone doesn't matter once another method has delivered it
    else if (ch.status === "suppressed" && ch.reason !== WAITING_REASON) suppressedCount++;
  }

  if (failedCount > 0 && sentCount > 0) return "partial";
  if (failedCount > 0) return "failed";
  if (suppressedCount > 0 || sentCount === 0) return "suppressed";
  return "sent";
}

function generateHistoryId(prefix = "hist", now = Date.now()) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${now}-${rand}`;
}

function normalizeLocationIds(raw) {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((id) => String(id || "").trim()).filter((id) => id && id !== "all")));
  }
  if (typeof raw === "string") {
    return Array.from(
      new Set(
        raw
          .split(",")
          .map((id) => id.trim())
          .filter((id) => id && id !== "all")
      )
    );
  }
  return [];
}

/**
 * Builds a structured notification delivery history entry for a dispatch call.
 * Does not archive full message bodies or any acknowledgment fields.
 */
export function buildDispatchHistoryEntry({
  channelResults = [],
  alertId = "",
  event = "Hazard Alert",
  severity = "Moderate",
  source = "nws",
  dispatchType = "new",
  locationIds = [],
  locationNames = [],
  areaDesc = "",
  isEnterpriseWide = false,
  scopeUid = null,
  batchCount = 1,
  timestamp = Date.now()
} = {}) {
  const channels = normalizeChannelOutcomes(channelResults);
  if (channels.length === 0) return null;

  const ts = Number.isFinite(Number(timestamp)) ? Number(timestamp) : Date.now();
  const normalizedLocIds = normalizeLocationIds(locationIds);
  const normalizedLocNames = Array.isArray(locationNames)
    ? Array.from(new Set(locationNames.map((n) => String(n || "").trim()).filter(Boolean)))
    : [];

  return {
    id: generateHistoryId("disp", ts),
    type: "dispatch",
    timestamp: ts,
    isoTimestamp: new Date(ts).toISOString(),
    alertId: String(alertId || ""),
    event: String(event || "Hazard Alert"),
    severity: String(severity || "Moderate"),
    source: String(source || "nws"),
    dispatchType: String(dispatchType || "new"),
    resolutionType: null,
    expiresAt: null,
    areaDesc: String(areaDesc || ""),
    locationIds: normalizedLocIds,
    locationNames: normalizedLocNames,
    isEnterpriseWide: Boolean(isEnterpriseWide),
    scopeUid: scopeUid ? String(scopeUid) : null,
    batchCount: Math.max(1, Number(batchCount) || 1),
    status: computeDispatchStatus(channels),
    channels
  };
}

/**
 * Builds a structured history entry for a resolved (expired or early-cancelled) alert.
 */
export function buildResolutionHistoryEntry({
  alertId = "",
  event = "Hazard Alert",
  severity = "Moderate",
  source = "nws",
  resolutionType = "expired",
  resolvedAt = Date.now(),
  expiresAt = null,
  areaDesc = "",
  locationIds = [],
  locationNames = [],
  isEnterpriseWide = false,
  scopeUid = null
} = {}) {
  const ts = Number.isFinite(Number(resolvedAt)) ? Number(resolvedAt) : Date.now();
  const normalizedLocIds = normalizeLocationIds(locationIds);
  const normalizedLocNames = Array.isArray(locationNames)
    ? Array.from(new Set(locationNames.map((n) => String(n || "").trim()).filter(Boolean)))
    : [];

  return {
    id: generateHistoryId("res", ts),
    type: "resolution",
    timestamp: ts,
    isoTimestamp: new Date(ts).toISOString(),
    alertId: String(alertId || ""),
    event: String(event || "Hazard Alert"),
    severity: String(severity || "Moderate"),
    source: String(source || "nws"),
    dispatchType: "resolution",
    resolutionType: resolutionType === "cancelled" ? "cancelled" : "expired",
    expiresAt: expiresAt ? String(expiresAt) : null,
    areaDesc: String(areaDesc || ""),
    locationIds: normalizedLocIds,
    locationNames: normalizedLocNames,
    isEnterpriseWide: Boolean(isEnterpriseWide),
    scopeUid: scopeUid ? String(scopeUid) : null,
    batchCount: 1,
    status: "resolved",
    channels: []
  };
}

/**
 * Prunes entries older than retentionMs and enforces the maxEntries cap per scope.
 */
export function pruneHistoryEntries(
  entries = [],
  { now = Date.now(), maxEntries = HISTORY_MAX_ENTRIES, retentionMs = HISTORY_RETENTION_MS } = {}
) {
  if (!Array.isArray(entries)) return [];
  const cutoff = now - retentionMs;
  const valid = entries
    .filter((e) => e && typeof e === "object" && Number(e.timestamp) >= cutoff)
    .sort((a, b) => Number(b.timestamp) - Number(a.timestamp));

  // Enforce maxEntries per scope (and overall cap to keep KV payload bounded)
  const countsByScope = new Map();
  const kept = [];
  for (const entry of valid) {
    const scope = entry.scopeUid || "__global__";
    const count = countsByScope.get(scope) || 0;
    if (count >= maxEntries) continue;
    countsByScope.set(scope, count + 1);
    kept.push(entry);
    if (kept.length >= maxEntries * 4) break;
  }
  return kept;
}

/**
 * Reads the persisted history ring buffer from any storage adapter (SQLite, KV, or Memory).
 */
export async function readNotificationHistoryEntries(
  storage,
  { now = Date.now(), retentionMs = HISTORY_RETENTION_MS } = {}
) {
  if (!storage || typeof storage.get !== "function") return [];
  try {
    const raw = await storage.get(NOTIFICATION_HISTORY_KEY, "json");
    const entries = Array.isArray(raw) ? raw : Array.isArray(raw?.entries) ? raw.entries : [];
    const cutoff = now - retentionMs;
    return entries
      .filter((e) => e && typeof e === "object" && Number(e.timestamp) >= cutoff)
      .sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
  } catch (err) {
    console.warn("[NotificationHistory] Failed to read history:", err?.message || err);
    return [];
  }
}

/**
 * Appends one or more history entries in a single batched read + write.
 * Prunes expired (>7d) and excess (>500 per scope) entries on write, and sets a 7-day TTL.
 * Never throws so callers (dispatchers / cron loops) are never blocked.
 */
export async function appendNotificationHistory(storage, newEntries, options = {}) {
  if (!storage || typeof storage.put !== "function") return [];
  const list = Array.isArray(newEntries) ? newEntries.filter(Boolean) : newEntries ? [newEntries] : [];
  if (list.length === 0) return [];

  const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const maxEntries = Number.isFinite(Number(options.maxEntries)) ? Number(options.maxEntries) : HISTORY_MAX_ENTRIES;
  const retentionMs = Number.isFinite(Number(options.retentionMs)) ? Number(options.retentionMs) : HISTORY_RETENTION_MS;
  const retentionSeconds = Math.max(60, Math.ceil(retentionMs / 1000));

  try {
    const existing = await readNotificationHistoryEntries(storage, { now, retentionMs });
    const merged = pruneHistoryEntries([...list, ...existing], { now, maxEntries, retentionMs });
    const payload = {
      version: 1,
      updatedAt: now,
      entries: merged
    };
    await storage.put(NOTIFICATION_HISTORY_KEY, JSON.stringify(payload), {
      expirationTtl: retentionSeconds
    });
    return merged;
  } catch (err) {
    reportIssue("save_failed", { detail: err?.message });
    console.warn("[NotificationHistory] Failed to persist history batch:", err?.message || err);
    return [];
  }
}

/**
 * Parses a `since` query parameter (ISO date string, ms/s timestamp, or shorthand like "24h", "48h", "7d").
 */
export function parseSinceParam(rawSince, now = Date.now()) {
  if (!rawSince) return null;
  const str = String(rawSince).trim();
  if (!str) return null;

  const relMatch = str.match(/^(\d+)\s*([hdms])$/i);
  if (relMatch) {
    const qty = Number(relMatch[1]);
    const unit = relMatch[2].toLowerCase();
    const mult = unit === "d" ? 86400000 : unit === "h" ? 3600000 : unit === "m" ? 60000 : 1000;
    return now - qty * mult;
  }

  if (/^\d+$/.test(str)) {
    const num = Number(str);
    return num < 1e12 ? num * 1000 : num;
  }

  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? null : parsed;
}

function encodeCursor(offset) {
  const json = JSON.stringify({ o: offset });
  if (typeof Buffer !== "undefined") {
    return Buffer.from(json, "utf8").toString("base64url");
  }
  return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeCursor(cursor) {
  if (!cursor) return 0;
  try {
    let json;
    if (typeof Buffer !== "undefined") {
      json = Buffer.from(String(cursor), "base64url").toString("utf8");
    } else {
      const padded = String(cursor).replace(/-/g, "+").replace(/_/g, "/");
      json = atob(padded);
    }
    const parsed = JSON.parse(json);
    const offset = Number(parsed?.o);
    return Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;
  } catch {
    return 0;
  }
}

/**
 * Queries, user-scopes, filters, enriches, and paginates notification history entries.
 */
export async function queryNotificationHistory(
  storage,
  {
    user = null,
    facilities = [],
    groups = [],
    status = "",
    channel = "",
    locationId = "",
    type = "",
    since = "",
    limit = 25,
    cursor = "",
    now = Date.now()
  } = {}
) {
  const allEntries = await readNotificationHistoryEntries(storage, { now });
  const facNameMap = new Map((facilities || []).map((f) => [f.id, f.name || f.id]));

  const isAdmin =
    !user || Boolean(user.isSysAdmin) || user.uid === "system_admin" || normalizeUserRole(user.role) === "admin";

  let scopedEntries;
  if (isAdmin) {
    scopedEntries = allEntries.map((e) => ({ ...e }));
  } else {
    // Enforce user scope filtering using filterAlertsForUser so non-admin users only see
    // delivery history for their assigned visible locations (and never another user's private dispatches).
    const visibleFacs = getVisibleFacilitiesForUser(user, facilities, groups, { excludeSilenced: false });
    const visibleSet = new Set(visibleFacs.map((f) => f.id));

    const candidates = allEntries.filter((e) => !e.scopeUid || e.scopeUid === user.uid);
    const alertShaped = candidates.map((e) => ({
      ...e,
      affectedFacilityIds: e.locationIds || [],
      isGlobal: Boolean(e.isEnterpriseWide),
      isBasinWide: Boolean(e.isEnterpriseWide)
    }));

    const filtered = filterAlertsForUser(alertShaped, user, facilities, groups, null, null);
    scopedEntries = filtered.map((item) => {
      const allowedIds = (item.affectedFacilityIds || []).filter((id) => visibleSet.has(id));
      const { affectedFacilityIds: _a, isGlobal: _g, isBasinWide: _b, ...rest } = item;
      return {
        ...rest,
        locationIds: allowedIds,
        locationNames: allowedIds.map((id) => facNameMap.get(id) || id)
      };
    });
  }

  // Enrich locationNames from facility directory when missing
  for (const entry of scopedEntries) {
    if (
      (!entry.locationNames || entry.locationNames.length === 0) &&
      Array.isArray(entry.locationIds) &&
      entry.locationIds.length > 0
    ) {
      entry.locationNames = entry.locationIds.map((id) => facNameMap.get(id) || id);
    }
  }

  // Apply query filters
  const statusFilter = String(status || "")
    .trim()
    .toLowerCase();
  const channelFilter = String(channel || "")
    .trim()
    .toLowerCase();
  const normalizedChannelFilter =
    channelFilter && channelFilter !== "all" ? normalizeHistoryChannel(channelFilter) : "";
  const locationFilter = String(locationId || "").trim();
  const typeFilter = String(type || "")
    .trim()
    .toLowerCase();
  const sinceTs = parseSinceParam(since, now);

  const filteredEntries = scopedEntries.filter((entry) => {
    if (sinceTs !== null && Number(entry.timestamp) < sinceTs) {
      return false;
    }

    if (typeFilter && typeFilter !== "all") {
      if (entry.type !== typeFilter) return false;
    }

    if (locationFilter && locationFilter !== "all") {
      if (!Array.isArray(entry.locationIds) || !entry.locationIds.includes(locationFilter)) {
        return false;
      }
    }

    if (normalizedChannelFilter && VALID_CHANNELS.has(normalizedChannelFilter)) {
      const hasChannel =
        Array.isArray(entry.channels) && entry.channels.some((c) => c.channel === normalizedChannelFilter);
      if (!hasChannel) return false;
    } else if (normalizedChannelFilter) {
      const hasChannel =
        Array.isArray(entry.channels) && entry.channels.some((c) => c.channel === normalizedChannelFilter);
      if (!hasChannel) return false;
    }

    if (statusFilter && statusFilter !== "all") {
      if (statusFilter === "resolved") {
        if (entry.type !== "resolution" && entry.status !== "resolved") return false;
      } else if (statusFilter === "partial") {
        if (entry.status !== "partial") return false;
      } else if (statusFilter === "failed") {
        const channelMatches = normalizedChannelFilter
          ? entry.channels?.some((c) => c.channel === normalizedChannelFilter && c.status === "failed")
          : entry.status === "failed" ||
            entry.status === "partial" ||
            entry.channels?.some((c) => c.status === "failed");
        if (!channelMatches) return false;
      } else if (statusFilter === "suppressed") {
        const channelMatches = normalizedChannelFilter
          ? entry.channels?.some((c) => c.channel === normalizedChannelFilter && c.status === "suppressed")
          : entry.status === "suppressed" || entry.channels?.some((c) => c.status === "suppressed");
        if (!channelMatches) return false;
      } else if (statusFilter === "sent") {
        const channelMatches = normalizedChannelFilter
          ? entry.channels?.some((c) => c.channel === normalizedChannelFilter && c.status === "sent")
          : entry.status === "sent";
        if (!channelMatches) return false;
      } else if (entry.status !== statusFilter) {
        return false;
      }
    }

    return true;
  });

  // Sort newest-first
  filteredEntries.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));

  const safeLimit = Math.min(100, Math.max(1, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 25));
  const offset = decodeCursor(cursor);
  const pageItems = filteredEntries.slice(offset, offset + safeLimit);
  const nextOffset = offset + pageItems.length;
  const hasMore = nextOffset < filteredEntries.length;

  return {
    items: pageItems,
    total: filteredEntries.length,
    limit: safeLimit,
    offset,
    nextCursor: hasMore ? encodeCursor(nextOffset) : null,
    hasMore,
    retentionDays: HISTORY_RETENTION_DAYS,
    maxEntries: HISTORY_MAX_ENTRIES
  };
}
