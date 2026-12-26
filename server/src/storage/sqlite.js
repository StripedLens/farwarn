// server/src/storage/sqlite.js
// Ponytail: Portable SQLite key-value adapter for headless Docker / self-hosted environments.

import { notifyAlertsCacheStorageMutation } from "../alerts-cache.js";
import { FEED_DEFAULTS } from "../pipeline-metadata.js";

export class SqliteStorageAdapter {
  constructor(db) {
    this.db = db;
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
      get: this.db.prepare("SELECT value FROM kv_store WHERE key = ? AND (expires_at IS NULL OR expires_at > ?)"),
      put: this.db.prepare(
        "INSERT INTO kv_store (key, value, expires_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at"
      ),
      delete: this.db.prepare("DELETE FROM kv_store WHERE key = ?"),
      list: this.db.prepare(
        "SELECT key FROM kv_store WHERE key LIKE ? ESCAPE '\\' AND (expires_at IS NULL OR expires_at > ?)"
      )
    };
    this.pruneExpired();
  }

  pruneExpired() {
    if (!this.db || !this.statements) return;
    try {
      this.statements.pruneExpired.run(Date.now());
    } catch {
      // ignore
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
    const strVal = typeof value === "string" ? value : JSON.stringify(value);
    const expiresAt = options.expiration
      ? options.expiration * 1000
      : options.expirationTtl
        ? Date.now() + options.expirationTtl * 1000
        : null;

    this.statements.put.run(key, strVal, expiresAt);
    notifyAlertsCacheStorageMutation(key);
  }

  async delete(key) {
    if (!this.db || !this.statements) return;
    this.statements.delete.run(key);
    notifyAlertsCacheStorageMutation(key);
  }

  async list(options = {}) {
    if (!this.db || !this.statements) return { keys: [] };
    const prefix = options.prefix || "";
    const escapedPrefix = prefix.replace(/([%_\\])/g, "\\$1");
    const rows = this.statements.list.all(`${escapedPrefix}%`, Date.now());
    return { keys: rows.map((r) => ({ name: r.key })) };
  }
}
