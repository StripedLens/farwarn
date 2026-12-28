// server/src/storage/sqlite.js
// Ponytail: Portable SQLite key-value adapter for headless Docker / self-hosted environments.

import { notifyAlertsCacheStorageMutation } from "../alerts-cache.js";
import { FEED_DEFAULTS } from "../pipeline-metadata.js";

const sqliteAdapterCache = new WeakMap();

export function computePrefixUpperBound(prefix) {
  for (let i = prefix.length - 1; i >= 0; i -= 1) {
    const code = prefix.charCodeAt(i);
    if (code < 0xffff) {
      return prefix.slice(0, i) + String.fromCharCode(code + 1);
    }
  }
  return null;
}

export function getSqliteStorageAdapter(db) {
  if (!db || (typeof db !== "object" && typeof db !== "function")) {
    return new SqliteStorageAdapter(db);
  }
  let adapter = sqliteAdapterCache.get(db);
  if (!adapter) {
    adapter = new SqliteStorageAdapter(db);
    sqliteAdapterCache.set(db, adapter);
  }
  return adapter;
}

export class SqliteStorageAdapter {
  constructor(db, options = {}) {
    this.db = db;
    const interval = Number(options.pruneIntervalMs);
    this.pruneIntervalMs = Number.isFinite(interval) && interval >= 0 ? interval : FEED_DEFAULTS.sqlite.pruneIntervalMs;
    const batchSize = Number(options.pruneBatchSize);
    this.pruneBatchSize =
      Number.isFinite(batchSize) && batchSize >= 1 ? Math.floor(batchSize) : FEED_DEFAULTS.sqlite.pruneBatchSize;
    this.lastPruneAt = 0;
    if (this.db) {
      this.init();
    }
  }

  init() {
    this.db.exec(`
      PRAGMA journal_mode = ${FEED_DEFAULTS.sqlite.journalMode};
      PRAGMA busy_timeout = ${FEED_DEFAULTS.sqlite.busyTimeoutMs};
      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value TEXT,
        expires_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_kv_expires ON kv_store(expires_at);
    `);
    this.statements = {
      pruneExpired: this.db.prepare("DELETE FROM kv_store WHERE expires_at IS NOT NULL AND expires_at <= ?"),
      pruneExpiredBatch: this.db.prepare(
        "DELETE FROM kv_store WHERE rowid IN (SELECT rowid FROM kv_store WHERE expires_at IS NOT NULL AND expires_at <= ? LIMIT ?)"
      ),
      get: this.db.prepare("SELECT value FROM kv_store WHERE key = ? AND (expires_at IS NULL OR expires_at > ?)"),
      put: this.db.prepare(
        "INSERT INTO kv_store (key, value, expires_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at"
      ),
      delete: this.db.prepare("DELETE FROM kv_store WHERE key = ?"),
      listAll: this.db.prepare("SELECT key FROM kv_store WHERE (expires_at IS NULL OR expires_at > ?)"),
      listRange: this.db.prepare(
        "SELECT key FROM kv_store WHERE key >= ? AND key < ? AND (expires_at IS NULL OR expires_at > ?)"
      ),
      listFrom: this.db.prepare("SELECT key FROM kv_store WHERE key >= ? AND (expires_at IS NULL OR expires_at > ?)")
    };
    this.pruneExpired();
  }

  pruneExpired() {
    if (!this.db || !this.statements) return;
    const now = Date.now();
    this.lastPruneAt = now;
    try {
      this.statements.pruneExpired.run(now);
    } catch {
      // ignore
    }
  }

  pruneExpiredIfDue(now = Date.now()) {
    if (!this.db || !this.statements) return 0;
    if (now - this.lastPruneAt < this.pruneIntervalMs) return 0;
    this.lastPruneAt = now;
    try {
      const result = this.statements.pruneExpiredBatch.run(now, this.pruneBatchSize);
      return Number(result?.changes ?? 0);
    } catch {
      return 0;
    }
  }

  async get(key, type = "text") {
    if (!this.db || !this.statements) return null;
    const row = this.statements.get.get(key, Date.now());
    if (!row) return null;
    if (type === "json") {
      try {
        return JSON.parse(row.value);
      } catch {
        return null;
      }
    }
    return row.value;
  }

  async put(key, value, options = {}) {
    if (!this.db || !this.statements) return;
    const now = Date.now();
    const strVal = typeof value === "string" ? value : JSON.stringify(value);
    const expiresAt = options.expiration
      ? options.expiration * 1000
      : options.expirationTtl
        ? now + options.expirationTtl * 1000
        : null;

    this.statements.put.run(key, strVal, expiresAt);
    notifyAlertsCacheStorageMutation(key);
    this.pruneExpiredIfDue(now);
  }

  async delete(key) {
    if (!this.db || !this.statements) return;
    this.statements.delete.run(key);
    notifyAlertsCacheStorageMutation(key);
  }

  async list(options = {}) {
    if (!this.db || !this.statements) return { keys: [] };
    const now = Date.now();
    const prefix = options?.prefix ? String(options.prefix) : "";
    let rows;
    if (!prefix) {
      rows = this.statements.listAll.all(now);
    } else {
      const upperBound = computePrefixUpperBound(prefix);
      rows =
        upperBound !== null
          ? this.statements.listRange.all(prefix, upperBound, now)
          : this.statements.listFrom.all(prefix, now);
    }
    return { keys: rows.map((r) => ({ name: r.key })) };
  }
}
