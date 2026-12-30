// server/src/storage/kv.js
// Ponytail: Resilient KV Storage Adapter wrapping Cloudflare KV binding with automatic in-memory fallback.

import { notifyAlertsCacheStorageMutation } from "../alerts-cache.js";
import { reportIssue } from "../issues.js";
import { trackKvOp } from "../telemetry.js";

/** Reports a failed save or delete. Too many saves of one key at once is expected now and then; the rest is not. */
function reportSaveFailure(err) {
  const message = String(err?.message || err);
  const isBusy = /\b429\b|too many requests/i.test(message) && !/limit exceeded|for the day/i.test(message);
  reportIssue(isBusy ? "save_throttled" : "save_failed", { detail: message });
}

// Persistent module-level fallback cache across worker lifetime
const memoryFallback = new Map();
// Tracks values confirmed persisted in Cloudflare KV so failed writes are retried
const persistedKvValues = new Map();

/** Forget which values were saved from here, so the next save isn't skipped after another process changed the key. */
export function forgetPersistedKvValues() {
  persistedKvValues.clear();
}

export class KvStorageAdapter {
  constructor(kvBinding) {
    this.kv = kvBinding;
  }

  async get(key, type = "text") {
    if (!this.kv) {
      const cached = memoryFallback.get(key);
      if (cached === undefined) return null;
      if (type === "json") {
        try {
          return typeof cached === "string" ? JSON.parse(cached) : cached;
        } catch {
          return null;
        }
      }
      return typeof cached === "string" ? cached : JSON.stringify(cached);
    }

    trackKvOp("read");
    try {
      const val = await this.kv.get(key, type);
      if (val !== null && val !== undefined) {
        memoryFallback.set(key, val);
      }
      return val;
    } catch (err) {
      reportIssue("read_failed", { detail: err?.message });
      console.warn(
        `[KV_READ_ERROR] Cloudflare KV get("${key}") throttled/failed (${err.message}). Using memory fallback.`
      );
      const cached = memoryFallback.get(key);
      if (cached === undefined) return null;
      if (type === "json") {
        try {
          return typeof cached === "string" ? JSON.parse(cached) : cached;
        } catch {
          return null;
        }
      }
      return typeof cached === "string" ? cached : JSON.stringify(cached);
    }
  }

  async put(key, value, options = {}) {
    const lastPersisted = persistedKvValues.get(key);
    const hasTtl = options.expirationTtl !== undefined || options.expiration !== undefined;
    // Skip redundant Cloudflare KV write only if the exact value is already confirmed persisted and has no TTL change
    if (lastPersisted !== undefined && lastPersisted === value && !hasTtl) {
      memoryFallback.set(key, value);
      return;
    }

    // Keep memory fallback populated so reads continue seamlessly even if KV writes fail
    memoryFallback.set(key, value);
    notifyAlertsCacheStorageMutation(key);

    if (!this.kv) return;
    trackKvOp("write");
    const kvOpts = {};
    if (options.expirationTtl) kvOpts.expirationTtl = options.expirationTtl;
    if (options.expiration) kvOpts.expiration = options.expiration;

    try {
      await this.kv.put(key, value, kvOpts);
      persistedKvValues.set(key, value);
    } catch (err) {
      persistedKvValues.delete(key);
      reportSaveFailure(err);
      // Graceful quota exhaustion & rate-limit handling (HTTP 429)
      console.warn(
        `[KV_WRITE_THROTTLED] Cloudflare KV put("${key}") failed or rate limited (${err.message}). Safely stored in memory fallback.`
      );
    }
  }

  async delete(key) {
    memoryFallback.delete(key);
    persistedKvValues.delete(key);
    notifyAlertsCacheStorageMutation(key);
    if (!this.kv) return;
    trackKvOp("delete");

    try {
      await this.kv.delete(key);
    } catch (err) {
      reportSaveFailure(err);
      // Graceful quota exhaustion & rate-limit handling (HTTP 429)
      console.warn(
        `[KV_DELETE_THROTTLED] Cloudflare KV delete("${key}") failed or rate limited (${err.message}). Removed from memory fallback.`
      );
    }
  }

  async list(options = {}) {
    if (!this.kv) {
      return this._fallbackList(options);
    }
    trackKvOp("read");
    try {
      return await this.kv.list(options);
    } catch (err) {
      reportIssue("read_failed", { detail: err?.message });
      console.warn(`[KV_LIST_THROTTLED] Cloudflare KV list failed (${err.message}). Using memory fallback.`);
      return this._fallbackList(options);
    }
  }

  _fallbackList(options = {}) {
    const prefix = options.prefix || "";
    const keys = [];
    for (const k of memoryFallback.keys()) {
      if (k.startsWith(prefix)) {
        keys.push({ name: k });
      }
    }
    return { keys };
  }
}
