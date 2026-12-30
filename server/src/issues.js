// server/src/issues.js
// Lets any code say "this went wrong" without knowing who is listening. Everything reported while a weather check or a
// website request runs is collected for that run only, then passed to health.js, which decides what is a real problem.

import { AsyncLocalStorage } from "node:async_hooks";

const MAX_ISSUES = 200;
const running = new AsyncLocalStorage();

export function newCollector(extra = {}) {
  return { issues: [], fixed: [], webRequests: 0, retries: 0, saves: 0, reads: 0, leadMs: [], phones: null, ...extra };
}

/** Runs `fn` with everything it reports going into `collector`. */
export function collectInto(collector, fn) {
  return running.run(collector, fn);
}

/**
 * @param {string} kind - A key of PROBLEMS or COUNTED in health.js.
 * @param {object} [info]
 * @param {string} [info.subject] - What it is about: a user id, location id or weather source.
 * @param {string} [info.detail] - Short reason. Secrets are removed before it is saved.
 * @param {number} [info.since] - When the problem began, if known.
 * @param {number} [info.after] - Overrides how long it must last before it counts as a problem.
 * @param {string} [info.mark] - Changes when the problem no longer applies, such as after a phone is replaced.
 */
export function reportIssue(kind, info = {}) {
  const collector = running.getStore();
  if (!collector) return;
  const subject = String(info.subject || "");
  const same = collector.issues.find((i) => i.kind === kind && i.subject === subject);
  if (same) {
    same.count += 1;
    return;
  }
  if (collector.issues.length < MAX_ISSUES) {
    collector.issues.push({ ...info, kind, subject, detail: String(info.detail || ""), count: 1, at: Date.now() });
  }
}

/** Says a problem is over. `quietly` closes it without a notice, such as when a weather source is turned off. */
export function reportFixed(kind, subject = "", quietly = false) {
  running.getStore()?.fixed.push({ kind, subject: String(subject || ""), quietly });
}

/** Adds to one of the collector's counters. */
export function countUse(name, amount = 1) {
  const collector = running.getStore();
  if (collector) collector[name] += amount;
}

/** Records which of someone's phones were refused and how many alerts wait for one. */
export function notePhones(uid, summary) {
  const collector = running.getStore();
  if (collector) collector.phones = { ...collector.phones, [uid || "system_admin"]: summary };
}

/** Records how long after the weather service issued an alert its messages went out. */
export function noteLeadTime(sent, now = Date.now()) {
  const ms = now - Date.parse(sent || "");
  // Older alerts are ones that were already active when a location was added
  if (ms >= 0 && ms < 6 * 60 * 60 * 1000) running.getStore()?.leadMs.push(ms);
}
