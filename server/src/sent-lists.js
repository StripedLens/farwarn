// server/src/sent-lists.js
// What each person has been sent, and what the last check found: active alerts, storms and how each source did. The
// weather check object keeps these in its own storage, because Cloudflare KV can run out of saves for the day and
// alerts would then repeat.

import { reportIssue } from "./issues.js";

/** One saved value can't be larger than 2 MB, and a character can take 2 bytes. */
const PART_LENGTH = 900_000;

/** Lists kept in a Durable Object's own storage. A storage problem is reported and never stops an alert. */
export function objectSentLists(storage) {
  // Lists that couldn't be saved, so they still count while this object stays running
  const unsaved = new Map();
  return {
    async load(name) {
      if (unsaved.has(name)) return JSON.parse(unsaved.get(name));
      try {
        const count = await storage.get(`sent:${name}`);
        if (!count) return null;
        const parts = await Promise.all(Array.from({ length: count }, (_, i) => storage.get(`sent:${name}:${i}`)));
        return JSON.parse(parts.join(""));
      } catch (err) {
        reportIssue("read_failed", { detail: err?.message });
        console.warn(`[SENT_LISTS] Couldn't read ${name}:`, err?.message || err);
        return null;
      }
    },
    async save(name, value) {
      const text = JSON.stringify(value);
      const parts = [];
      for (let i = 0; i < text.length; i += PART_LENGTH) parts.push(text.slice(i, i + PART_LENGTH));
      try {
        // Started together, so the object saves all of them or none
        await Promise.all([
          storage.put(`sent:${name}`, parts.length),
          ...parts.map((part, i) => storage.put(`sent:${name}:${i}`, part))
        ]);
        unsaved.delete(name);
      } catch (err) {
        unsaved.set(name, text);
        reportIssue("save_failed", { detail: err?.message });
        console.warn(`[SENT_LISTS] Couldn't save ${name}:`, err?.message || err);
      }
    }
  };
}

/**
 * The later of the object's copy and the app storage's. App storage is later on the first check after an update, and
 * after the Worker has run checks because the object failed.
 */
export function newerList(fromObject, fromStorage) {
  if (!fromObject || !fromStorage) return fromObject || fromStorage || null;
  return (Number(fromStorage.lastUpdated) || 0) > (Number(fromObject.lastUpdated) || 0) ? fromStorage : fromObject;
}
