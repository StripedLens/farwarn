// server/src/health.js
// Decides which issues are real problems, which administrators should be told about, and keeps the totals behind the
// Health page. Runs after each weather check, so nothing here can delay or stop an alert.

import { WAITING_REASON } from "./dispatch/held-alerts.js";
import { sanitizeHistoryError } from "./dispatch/history.js";
import { KV_KEYS } from "./pipeline-metadata.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const REMINDER_MS = DAY;
const KEEP_CHECKS_MS = 2 * DAY;
const KEEP_HOURS_MS = 14 * DAY;
const KEEP_DAYS_MS = 366 * DAY;
const KEEP_PROBLEMS = 200;
export const KV_SAVE_EVERY_MS = 30 * MINUTE;
const MAX_INBOX = 100;
const MAX_NAMES_PER_TOTAL = 20;

export const SLOW_CHECK_MS = MINUTE;
export const WEB_REQUEST_LIMIT = 50;
export const WEB_REQUEST_WARNING = 40;
export const ALLOWANCE_WARNING = 0.8;
const MISSED_CHECK_MS = 12 * MINUTE;
const ALLOWANCE_CHECK_MS = 30 * MINUTE;

const SOURCE_NAMES = {
  nws: "National Weather Service",
  usgs: "USGS (earthquakes)",
  nhc: "National Hurricane Center",
  nifc: "NIFC (wildfires)",
  spc: "Storm Prediction Center",
  airnow: "AirNow (air quality)",
  space: "Space Weather Prediction Center",
  ipaws: "FEMA IPAWS",
  wpc: "Weather Prediction Center (rainfall)",
  tsunami: "Tsunami.gov"
};
export const sourceName = (key) => SOURCE_NAMES[key] || String(key || "").toUpperCase();

const because = (detail) => (detail ? ` Reason: ${detail}` : "");

/**
 * When each kind of issue becomes a problem, and what administrators are told.
 *   after   - it must last this long (default 0, so right away)
 *   row     - it must happen in this many checks in a row
 *   count   - it must happen this many times `within` a period
 *   quiet   - it is over after this long without happening again
 *   every   - reported at every check while true, so a check without it means it is over
 *   once    - something that already ended, so there is one notice and no "fixed" notice
 */
export const PROBLEMS = Object.freeze({
  check_failed: {
    quiet: 30 * MINUTE,
    event: () => "Weather Check Failed",
    text: (p) => `A weather check hit an error and stopped early, so an alert could be late.${because(p.detail)}`,
    fixed: () => "Weather checks are finishing normally again."
  },
  check_cut_off: {
    quiet: 30 * MINUTE,
    event: () => "Weather Check Cut Off",
    text: () => "A weather check was cut off before it finished. FarWarn starts a new one on its own.",
    fixed: () => "Weather checks are finishing normally again."
  },
  checks_missed: {
    once: true,
    event: () => "Weather Checks Stopped",
    text: (p) => `No weather check finished for ${p.detail} minutes. Checks are running again.`
  },
  alert_not_delivered: {
    quiet: 30 * MINUTE,
    event: () => "Alert Not Delivered",
    text: (p, name) => `An alert didn't reach ${name}. FarWarn keeps trying at each check.${because(p.detail)}`,
    fixed: (_p, name) => `Alerts to ${name} are no longer failing.`
  },
  push_key_rejected: {
    event: () => "Phone Messaging Key Rejected",
    text: (p) => `Google rejected FarWarn's phone messaging key, so phones can't get alerts.${because(p.detail)}`,
    fixed: () => "Phone messages are going out again."
  },
  last_phone_lost: {
    event: () => "Phone Stopped Receiving",
    text: (_p, name) =>
      `The last working phone for ${name} stopped receiving alerts. Opening the FarWarn app on that phone usually fixes it.`,
    fixed: (_p, name) => `${name} has a working phone again.`
  },
  save_failed: {
    quiet: 30 * MINUTE,
    event: () => "FarWarn Can't Save Data",
    text: (p) => `FarWarn couldn't save its data, so settings may be lost or alerts repeated.${because(p.detail)}`,
    fixed: () => "FarWarn is saving its data again."
  },
  save_throttled: {
    count: 3,
    within: 15 * MINUTE,
    event: () => "Saves Being Refused",
    text: (p) => `Cloudflare is refusing some saves because there are too many at once.${because(p.detail)}`,
    fixed: () => "Saves are no longer being refused."
  },
  read_failed: {
    count: 5,
    within: 15 * MINUTE,
    event: () => "FarWarn Can't Read Data",
    text: (p) => `FarWarn keeps failing to read its saved data.${because(p.detail)}`,
    fixed: () => "FarWarn is reading its saved data again."
  },
  object_failed: {
    row: 3,
    every: true,
    event: () => "Backup Checks In Use",
    text: (p) => `Weather checks can't run in their usual place, so the backup is running them.${because(p.detail)}`,
    fixed: () => "Weather checks are back in their usual place."
  },
  source_down: {
    event: (p) => `Weather Source Down: ${p.subject.toUpperCase()}`,
    text: (p) =>
      `${sourceName(p.subject)} can't be reached. Alerts already received stay active until they expire, but new ones will be missed.${because(p.detail)}`,
    fixed: (p) => `${sourceName(p.subject)} is working again.`
  },
  source_partial: {
    event: (p) => `Weather Source Incomplete: ${p.subject.toUpperCase()}`,
    text: (p) => `${sourceName(p.subject)} is giving only part of its data.${because(p.detail)}`,
    fixed: (p) => `${sourceName(p.subject)} is giving all of its data again.`
  },
  site_error: {
    count: 5,
    within: 15 * MINUTE,
    event: () => "Website Errors",
    text: (p) => `The website or app hit ${p.count} unexpected errors within 15 minutes.${because(p.detail)}`,
    fixed: () => "The website and app errors have stopped."
  },
  slow_check: {
    row: 3,
    every: true,
    event: () => "Weather Checks Slow",
    text: (p) => `The last ${p.count} weather checks each took over a minute. The latest took ${p.detail} seconds.`,
    fixed: () => "Weather checks are back to normal speed."
  },
  allowance_low: {
    event: (p) => `Cloudflare Allowance Low: ${p.subject}`,
    text: (p) =>
      `Today's free Cloudflare allowance for ${p.subject} is running out: ${p.detail} used. It resets at midnight UTC.`,
    fixed: (p) => `The Cloudflare allowance for ${p.subject} is back under 80%.`
  },
  web_requests_high: {
    every: true,
    event: () => "Web Request Limit Close",
    text: (p) =>
      `A weather check made ${p.detail} web requests. Cloudflare stops a check at ${WEB_REQUEST_LIMIT}, so an alert could be missed.`,
    fixed: () => "Weather checks are making fewer web requests again."
  },
  auth_rejected: {
    count: 20,
    within: HOUR,
    event: () => "Many Rejected Sign-ins",
    text: (p) => `${p.count} administrator keys or sign-ins were rejected within an hour. Someone may be guessing.`,
    fixed: () => "The rejected sign-ins have stopped."
  },
  zone_missing: {
    after: DAY,
    every: true,
    event: () => "Location Missing Weather Zone",
    text: (_p, name) => `${name} still has no weather zone code after a day, so it can miss some alerts.`,
    fixed: (_p, name) => `${name} now has its weather zone code.`
  }
});

/** Shown on the Health page as numbers only. */
export const COUNTED = Object.freeze(["map_error", "sign_in_expired"]);

// --- Problems ---

export function freshState(now) {
  return {
    startedAt: now,
    savedAt: 0,
    lastCheckAt: 0,
    allowanceAt: 0,
    lastAlertAt: 0,
    tracks: {},
    problems: [],
    records: {}
  };
}

const idOf = (kind, subject) => (subject ? `${kind}|${subject}` : kind);
const openProblem = (state, kind, subject) =>
  state.problems.find((p) => !p.closedAt && p.kind === kind && p.subject === subject);

function closeProblem(state, kind, subject, now, quietly = false) {
  delete state.tracks[idOf(kind, subject)];
  const problem = openProblem(state, kind, subject);
  if (!problem) return;
  problem.closedAt = now;
  if (quietly) problem.fixSentAt = now;
}

function trackIssue(state, issue, now) {
  const rule = PROBLEMS[issue.kind];
  if (!rule) return;
  const id = idOf(issue.kind, issue.subject);
  const at = Math.min(Number(issue.at) || now, now);
  const track = state.tracks[id] || {
    kind: issue.kind,
    subject: issue.subject,
    since: Number(issue.since) || at,
    hits: []
  };
  state.tracks[id] = track;
  if (Number(issue.since)) track.since = Math.min(track.since, Number(issue.since));
  track.lastAt = at;
  track.detail = sanitizeHistoryError(issue.detail, 160) || "";
  if (issue.mark) track.mark = issue.mark;

  let total = 1;
  if (rule.count) {
    track.hits = [...track.hits.filter((h) => now - h.at < rule.within), { at, n: Number(issue.count) || 1 }].slice(
      -50
    );
    total = track.hits.reduce((sum, h) => sum + h.n, 0);
    if (total < rule.count) return;
  }
  if (rule.row) {
    track.row = (track.row || 0) + 1;
    total = track.row;
    if (total < rule.row) return;
  }
  if (now - track.since < (Number(issue.after) || rule.after || 0)) return;

  let problem = openProblem(state, issue.kind, issue.subject);
  if (!problem) {
    problem = { kind: issue.kind, subject: issue.subject, openedAt: Math.min(track.since, now), times: 0 };
    state.problems.unshift(problem);
  }
  problem.lastAt = at;
  problem.times += 1;
  problem.count = total;
  problem.detail = track.detail;
  if (track.mark) problem.mark = track.mark;
  if (rule.once) {
    problem.closedAt = now;
    delete state.tracks[id];
  }
}

/** Applies what one check reported. `finished` is false when the check stopped early and couldn't look at everything. */
export function updateProblems(state, { issues = [], fixed = [], finished = true }, now) {
  for (const f of fixed) closeProblem(state, f.kind, f.subject, now, f.quietly);
  for (const issue of issues) trackIssue(state, issue, now);

  const reported = new Set(issues.map((i) => idOf(i.kind, i.subject)));
  for (const [id, track] of Object.entries(state.tracks)) {
    const rule = PROBLEMS[track.kind];
    const quiet = rule?.quiet || rule?.within;
    if (!rule || (rule.every && finished && !reported.has(id)) || (quiet && now - track.lastAt >= quiet)) {
      closeProblem(state, track.kind, track.subject, now);
    }
  }
  const open = state.problems.filter((p) => !p.closedAt);
  const closed = state.problems.filter((p) => p.closedAt);
  state.problems = [...open, ...closed].slice(0, KEEP_PROBLEMS).sort((a, b) => b.openedAt - a.openedAt);
}

/** Which problems administrators still need to hear about. */
export function dueNotices(state, now) {
  const due = { started: [], fixed: [] };
  for (const p of state.problems) {
    const rule = PROBLEMS[p.kind];
    // After three tries that reached nobody, try hourly so the sending history doesn't fill up
    if (!rule || (p.tries >= 3 && now - p.triedAt < HOUR)) continue;
    if (!p.closedAt) {
      if (!p.sentAt || now - p.sentAt >= REMINDER_MS) due.started.push(p);
    } else if (now - p.closedAt < DAY) {
      if (rule.once ? !p.sentAt : !p.fixSentAt) (rule.once ? due.started : due.fixed).push(p);
    }
  }
  return due;
}

export function describeProblem(problem, nameOf = () => "") {
  const name = nameOf(problem) || (problem.kind === "zone_missing" ? "A location" : "someone");
  return PROBLEMS[problem.kind]?.text(problem, name) || problem.kind;
}

/** Builds one message covering every problem given. */
export function buildNotice(problems, nameOf, isFixed) {
  const lines = problems.map((p) => {
    if (!isFixed) return describeProblem(p, nameOf);
    const name = nameOf(p) || (p.kind === "zone_missing" ? "A location" : "someone");
    return PROBLEMS[p.kind].fixed(p, name);
  });
  const events = Array.from(new Set(problems.map((p) => PROBLEMS[p.kind].event(p))));
  const several = events.length > 1 ? "Several FarWarn Problems" : events[0];
  const event = isFixed ? `Fixed: ${several}` : several;
  const isReminder = !isFixed && problems.every((p) => p.sentAt);
  return {
    event,
    title: isFixed ? `✅ ${event}` : `⚠️ ${isReminder ? "Still happening: " : ""}${event}`,
    summaryText: lines.length > 1 ? lines.map((l) => `• ${l}`).join("\n") : lines[0],
    headline: lines.join(" ")
  };
}

// --- Totals ---

/** Adds two sets of totals. Names starting with "max" keep the larger value; everything else is summed. */
export function mergeTotals(a = {}, b = {}) {
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) {
    if (value && typeof value === "object") out[key] = mergeTotals(out[key], value);
    else if (key.startsWith("max")) out[key] = Math.max(out[key] || 0, value);
    else out[key] = (out[key] || 0) + value;
  }
  const names = Object.keys(out);
  if (names.length <= MAX_NAMES_PER_TOTAL || !names.every((n) => typeof out[n] === "number")) return out;
  return Object.fromEntries(
    names
      .sort((x, y) => out[y] - out[x])
      .slice(0, MAX_NAMES_PER_TOTAL)
      .map((n) => [n, out[n]])
  );
}

const LEAD_STEPS_MIN = [1, 2, 3, 5, 10, 20, 60];
const leadStep = (ms) => String(LEAD_STEPS_MIN.find((m) => ms <= m * MINUTE) || "more");
const add = (map, key, n = 1) => {
  map[key] = (map[key] || 0) + n;
};

/** Turns one check into numbers that can be added to an hour or a day. */
export function totalsFor(checkup) {
  const t = {
    checks: checkup.ranIn ? 1 : 0,
    failed: checkup.error ? 1 : 0,
    backup: checkup.ranIn === "worker" && checkup.objectError ? 1 : 0,
    slow: checkup.ms >= SLOW_CHECK_MS ? 1 : 0,
    ms: checkup.ms || 0,
    maxMs: checkup.ms || 0,
    webRequests: checkup.webRequests || 0,
    maxWebRequests: checkup.webRequests || 0,
    retries: checkup.retries || 0,
    saves: checkup.saves || 0,
    reads: checkup.reads || 0,
    maxSeen: checkup.seen || 0,
    near: checkup.newAlerts?.length || 0,
    maxActive: checkup.active || 0,
    issues: {},
    sources: {},
    messages: {},
    lead: {},
    leadCount: checkup.leadMs?.length || 0,
    leadMs: 0,
    maxLeadMs: 0,
    hazards: {},
    places: {},
    reasons: {}
  };
  for (const i of checkup.issues || []) add(t.issues, i.kind, i.count || 1);
  for (const [key, s] of Object.entries(checkup.sources || {})) {
    if (s.state === "ok" || s.state === "partial" || s.state === "down") {
      t.sources[key] = { [s.state]: 1, ms: s.ms || 0, maxMs: s.ms || 0 };
    }
  }
  for (const ms of checkup.leadMs || []) {
    add(t.lead, leadStep(ms));
    t.leadMs += ms;
    t.maxLeadMs = Math.max(t.maxLeadMs, ms);
  }
  for (const a of checkup.newAlerts || []) {
    add(t.hazards, a.event.slice(0, 40));
    for (const id of a.places) add(t.places, id.slice(0, 40));
  }
  addSends(t, checkup.sends);
  return t;
}

/** Adds how messages went to `t.messages`, and why any failed to `t.reasons`. */
export function addSends(t, sends = []) {
  const m = { wanted: 0, blocked: 0, sent: 0, failed: 0, notices: 0, channels: {} };
  for (const s of sends) {
    if (s.notice) {
      m.notices += 1;
      continue;
    }
    const tried = s.channels.filter((c) => c.status !== "suppressed");
    // One that waits for a phone is counted when it is sent
    if (tried.length === 0 && s.channels.some((c) => c.reason === WAITING_REASON)) continue;
    m.wanted += 1;
    if (tried.length === 0) m.blocked += 1;
    for (const c of tried) {
      add(m, c.status === "sent" ? "sent" : "failed");
      m.channels[c.channel] = mergeTotals(m.channels[c.channel], { [c.status]: 1 });
      if (c.status !== "sent") add(t.reasons, String(c.error || "Unknown").slice(0, 60));
    }
  }
  t.messages = m;
}

/** Hours older than two days only need the numbers that are charted by hour. */
function hourly({ hazards: _h, places: _p, reasons: _r, lead: _l, ...rest }) {
  return rest;
}

export const hourKey = (ms) => new Date(ms).toISOString().slice(0, 13);
export const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const emptyLog = () => ({ checks: [], hours: {}, days: {} });

export function addToLog(log, checkup, now) {
  const totals = totalsFor(checkup);
  if (checkup.ranIn) {
    log.checks.push({
      at: checkup.startedAt,
      ms: checkup.ms,
      in: checkup.ranIn,
      ...(checkup.error ? { failed: 1 } : {}),
      ...(checkup.objectError ? { backup: 1 } : {}),
      ...(checkup.cutOff ? { cutOff: 1 } : {}),
      web: checkup.webRequests || 0,
      active: checkup.active || 0,
      sent: totals.messages.sent
    });
  }
  log.hours[hourKey(now)] = mergeTotals(log.hours[hourKey(now)], totals);
  log.days[dayKey(now)] = mergeTotals(log.days[dayKey(now)], totals);
}

function mergeLogs(a, b, now) {
  const newer = (map, cutoff) => Object.fromEntries(Object.entries(map).filter(([k]) => k >= cutoff));
  const both = (x = {}, y = {}) => {
    const out = { ...x };
    for (const [k, v] of Object.entries(y)) out[k] = mergeTotals(out[k], v);
    return out;
  };
  const detailed = hourKey(now - KEEP_CHECKS_MS);
  const hours = newer(both(a?.hours, b?.hours), hourKey(now - KEEP_HOURS_MS));
  for (const key of Object.keys(hours)) if (key < detailed) hours[key] = hourly(hours[key]);
  return {
    checks: [...(a?.checks || []), ...(b?.checks || [])]
      .filter((c) => now - c.at < KEEP_CHECKS_MS)
      .sort((x, y) => x.at - y.at),
    hours,
    days: newer(both(a?.days, b?.days), dayKey(now - KEEP_DAYS_MS))
  };
}

function updateRecords(state, checkup, now) {
  const r = state.records;
  state.sources ||= {};
  for (const [key, { state: result }] of Object.entries(checkup.sources || {})) {
    if (!result) continue;
    const answered = result === "ok" || result === "partial";
    state.sources[key] = { state: result, okAt: answered ? now : state.sources[key]?.okAt || 0 };
  }
  if (checkup.active > (r.mostActive?.n || 0)) r.mostActive = { n: checkup.active, at: now };
  if (checkup.quake && checkup.quake.magnitude > (r.strongestQuake?.magnitude || 0)) {
    r.strongestQuake = { ...checkup.quake, at: now };
  }
  if ((checkup.sends || []).some((s) => !s.notice && s.channels.some((c) => c.status === "sent"))) {
    const quietMs = state.lastAlertAt ? now - state.lastAlertAt : 0;
    if (quietMs > (r.longestQuiet?.ms || 0)) r.longestQuiet = { ms: quietMs, at: now };
    state.lastAlertAt = now;
  }
}

// --- Storage ---

/** The Durable Object's own storage: 100,000 free saves a day. */
export function objectStore(storage) {
  const load = async (name) => (await storage.get(`health:${name}`)) ?? null;
  const save = (name, value) => storage.put(`health:${name}`, value);
  return {
    everyCheck: true,
    async load(name) {
      if (name !== "log") return load(name);
      // Saved in parts because one value can't be larger than 2 MB
      const [checks, hours, days] = await Promise.all([load("checks"), load("hours"), load("days")]);
      return { checks: checks || [], hours: hours || {}, days: days || {} };
    },
    async save(name, value) {
      if (name === "log") await Promise.all(Object.entries(value).map(([part, v]) => save(part, v)));
      else await save(name, value);
    },
    remove: (name) => storage.delete(`health:${name}`)
  };
}

/** The app's normal storage. Cloudflare KV allows only 1,000 saves a day, so there it saves every 30 minutes. */
export function appStore(storage, { isKv = false } = {}) {
  return {
    everyCheck: !isKv,
    load: (name) => storage.get(`${KV_KEYS.HEALTH_PREFIX}${name}`, "json"),
    save: (name, value) => storage.put(`${KV_KEYS.HEALTH_PREFIX}${name}`, JSON.stringify(value)),
    remove: (name) => storage.delete(`${KV_KEYS.HEALTH_PREFIX}${name}`)
  };
}

// What has happened since the last save, for each installation without cheap storage
const unsaved = new WeakMap();

/** The latest records, including any not saved yet. */
export async function readHealth(store, key = store, now = Date.now()) {
  const [saved, log] = await Promise.all([store.load("state"), store.load("log")]);
  const memory = unsaved.get(key);
  if (!memory || memory.state.savedAt < (saved?.savedAt || 0)) return { state: saved, log: log || emptyLog() };
  return { state: memory.state, log: mergeLogs(log, memory.log, now) };
}

/** Takes over anything the Worker had to save while the object couldn't be reached. */
async function takeOver(state, log, from, now) {
  const left = await from.load("state");
  if (!left?.problems) return { state, log };
  const leftLog = await from.load("log");
  await from.remove("state");
  await from.remove("log");
  return {
    state: {
      ...state,
      lastCheckAt: Math.max(state.lastCheckAt, left.lastCheckAt || 0),
      tracks: { ...left.tracks, ...state.tracks },
      problems: [...state.problems, ...left.problems].sort((a, b) => b.openedAt - a.openedAt)
    },
    log: mergeLogs(log, leftLog, now)
  };
}

/**
 * Records one finished check: updates problems, tells administrators, and saves the totals.
 *
 * @param {object} options
 * @param {object} options.checkup - What the check reported (see issues.js), or `{ issues }` from the website.
 * @param {object} options.store - objectStore() or appStore().
 * @param {object} [options.leftBehind] - appStore() to take over from after the object was unreachable.
 * @param {(due: {started: object[], fixed: object[]}) => Promise<{started: boolean, fixed: boolean}>} options.sendNotices
 * @param {(problem: object) => Promise<boolean>} [options.stillApplies] - False closes a problem quietly.
 * @param {() => Promise<object[]|null>} [options.readAllowances]
 * @param {number} [options.checkEveryMs]
 */
export async function recordCheck({
  checkup,
  store,
  key = store,
  leftBehind = null,
  sendNotices,
  stillApplies = async () => true,
  readAllowances = async () => null,
  checkEveryMs = 5 * MINUTE,
  now = Date.now()
}) {
  const saved = await store.load("state");
  const memory = unsaved.get(key);
  let state = memory && memory.state.savedAt >= (saved?.savedAt || 0) ? memory.state : saved || freshState(now);
  let log = memory?.log || emptyLog();
  if (leftBehind) ({ state, log } = await takeOver(state, log, leftBehind, now));

  const report = { issues: [...(checkup.issues || [])], fixed: [...(checkup.fixed || [])], finished: !checkup.error };
  const raise = (kind, detail = "", subject = "") => report.issues.push({ kind, subject, detail, at: now, count: 1 });

  if (checkup.ranIn) {
    const gapMs = checkup.startedAt - state.lastCheckAt;
    // Without cheap storage the last check's time is up to 30 minutes old, so a gap can't be told apart
    if (store.everyCheck && state.lastCheckAt && gapMs > Math.max(MISSED_CHECK_MS, checkEveryMs * 2.4)) {
      raise("checks_missed", String(Math.round(gapMs / MINUTE)));
    }
    if (checkup.error) raise("check_failed", checkup.error);
    if (checkup.objectError && !checkup.cutOff) raise("object_failed", checkup.objectError);
    if (checkup.ms >= SLOW_CHECK_MS) raise("slow_check", String(Math.round(checkup.ms / 1000)));
    if (checkup.webRequests >= WEB_REQUEST_WARNING) raise("web_requests_high", String(checkup.webRequests));
    state.lastCheckAt = checkup.startedAt;

    if (now - state.allowanceAt >= ALLOWANCE_CHECK_MS) {
      const allowances = await readAllowances().catch(() => null);
      if (allowances) {
        state.allowanceAt = now;
        state.allowances = allowances;
        for (const a of allowances) {
          if (a.used >= a.limit * ALLOWANCE_WARNING) {
            raise("allowance_low", `${Math.round((a.used / a.limit) * 100)}%`, a.name);
          } else {
            report.fixed.push({ kind: "allowance_low", subject: a.name });
          }
        }
      }
    }
  }

  const openBefore = JSON.stringify(state.problems.map((p) => [p.kind, p.subject, p.closedAt || 0]));
  for (const p of state.problems.filter((x) => !x.closedAt && x.mark)) {
    if (!(await stillApplies(p))) closeProblem(state, p.kind, p.subject, now);
  }
  updateProblems(state, report, now);
  updateRecords(state, checkup, now);
  addToLog(log, { ...checkup, issues: report.issues }, now);

  const due = dueNotices(state, now);
  if (due.started.length > 0 || due.fixed.length > 0) {
    try {
      const told = await sendNotices(due);
      for (const [group, sentKey] of [
        ["started", "sentAt"],
        ["fixed", "fixSentAt"]
      ]) {
        for (const p of due[group]) {
          if (told?.[group]) {
            p[sentKey] = now;
            p.tries = 0;
          } else {
            p.tries = (p.tries || 0) + 1;
            p.triedAt = now;
          }
        }
      }
    } catch (err) {
      console.error("[HEALTH] Couldn't send a notice, will try again after the next check:", err?.message || err);
    }
  }

  const problemsChanged =
    due.started.length + due.fixed.length > 0 ||
    openBefore !== JSON.stringify(state.problems.map((p) => [p.kind, p.subject, p.closedAt || 0]));
  if (store.everyCheck || !saved || problemsChanged || now - state.savedAt >= KV_SAVE_EVERY_MS) {
    state.savedAt = now;
    await store.save("state", state);
    await store.save("log", mergeLogs(await store.load("log"), log, now));
    unsaved.delete(key);
  } else {
    unsaved.set(key, { state, log });
  }
  return state;
}

/** Adds issues from the website to a small waiting list that the next check picks up. */
export function addToInbox(inbox, issues) {
  const list = Array.isArray(inbox) ? inbox : [];
  for (const issue of Array.isArray(issues) ? issues : []) {
    if (!issue || (!PROBLEMS[issue.kind] && !COUNTED.includes(issue.kind))) continue;
    const subject = String(issue.subject || "").slice(0, 128);
    const count = Math.max(1, Number(issue.count) || 1);
    const same = list.find((i) => i.kind === issue.kind && i.subject === subject);
    if (same) {
      same.count += count;
      same.at = Number(issue.at) || same.at;
    } else if (list.length < MAX_INBOX) {
      list.push({
        kind: issue.kind,
        subject,
        count,
        at: Number(issue.at) || Date.now(),
        detail: sanitizeHistoryError(issue.detail, 160) || ""
      });
    }
  }
  return list;
}
