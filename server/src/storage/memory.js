// server/src/storage/memory.js
// Ponytail: In-memory KV adapter for zero-cloud testing.

import { notifyAlertsCacheStorageMutation } from "../alerts-cache.js";
import { trackKvOp } from "../telemetry.js";

export class MemoryStorageAdapter {
  constructor(initialData = {}) {
    this.store = new Map(Object.entries(initialData));
  }

  async get(key, type = "text") {
    trackKvOp("read");
    const val = this.store.get(key);
    if (val === undefined) return null;
    if (type === "json") {
      try {
        return typeof val === "string" ? JSON.parse(val) : val;
      } catch {
        return null;
      }
    }
    return typeof val === "string" ? val : JSON.stringify(val);
  }

  async put(key, value) {
    trackKvOp("write");
    this.store.set(key, value);
    notifyAlertsCacheStorageMutation(key);
  }

  async delete(key) {
    trackKvOp("delete");
    this.store.delete(key);
    notifyAlertsCacheStorageMutation(key);
  }

  async list(options = {}) {
    trackKvOp("read");
    const prefix = options.prefix || "";
    const keys = [];
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        keys.push({ name: k });
      }
    }
    return { keys };
  }
}
