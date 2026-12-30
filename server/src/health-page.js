// server/src/health-page.js
// Turns the saved check records into what the administrator Health page shows, and into the short public status.

import {
  addSends,
  dayKey,
  describeProblem,
  hourKey,
  mergeTotals,
  PROBLEMS,
  SLOW_CHECK_MS,
  sourceName,
  WEB_REQUEST_LIMIT
} from "./health.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
export const LATE_CHECK_MS = 20 * MINUTE;

const openOf = (state) => (state?.problems || []).filter((p) => !p.closedAt);
const minutesSince = (at, now) => (at ? Math.max(0, Math.round((now - at) / MINUTE)) : null);

/** A check is late after 20 minutes. Installations that save less often add that delay. */
const isLate = (state, now, saveDelayMs) =>
  now - (state?.lastCheckAt || state?.startedAt || 0) > LATE_CHECK_MS + saveDelayMs;

/** What anyone may see: whether FarWarn works, and how long ago it last checked. */
export function publicStatus(state, { now = Date.now(), saveDelayMs = 0 } = {}) {
  const cannotDeliver = openOf(state).some((p) => p.kind === "push_key_rejected" || p.kind === "alert_not_delivered");
  return {
    status: !state || isLate(state, now, saveDelayMs) || cannotDeliver ? "problem" : "ok",
    minutesSinceLastCheck: minutesSince(state?.lastCheckAt, now)
  };
}

/** Answers "Would an alert reach people right now?" */
export function verdictFor({ state, people, pushReady, now, saveDelayMs = 0 }) {
  if (!state?.lastCheckAt && !(state && isLate(state, now, saveDelayMs))) {
    return {
      answer: "unknown",
      reasons: ["No weather check has been recorded yet. The first one should appear within 5 minutes."]
    };
  }
  const stopped = [];
  const partly = [];
  const open = openOf(state);
  const has = (kind, subject) => open.some((p) => p.kind === kind && (subject === undefined || p.subject === subject));
  if (isLate(state, now, saveDelayMs)) {
    const minutes = minutesSince(state.lastCheckAt || state.startedAt, now);
    stopped.push(`No weather check has finished for ${minutes} minutes.`);
  }
  if (has("source_down", "nws")) stopped.push("The National Weather Service can't be reached.");
  if (has("push_key_rejected")) stopped.push("Google is rejecting FarWarn's phone messaging key.");
  else if (!pushReady && people.some((p) => p.phones > 0)) stopped.push("FarWarn has no phone messaging key.");

  const unreachable = people.filter((p) => p.reach !== "ok");
  if (people.length === 0 || unreachable.length === people.length)
    stopped.push("Nobody has a working way to get alerts.");
  else if (unreachable.length > 0) {
    partly.push(
      unreachable.length === 1
        ? `${unreachable[0].name} has no working way to get alerts.`
        : `${unreachable.length} people have no working way to get alerts.`
    );
  }
  if (has("alert_not_delivered")) partly.push("A recent alert didn't reach everyone it was meant for.");
  const down = open.filter((p) => p.kind === "source_down" && p.subject !== "nws").map((p) => sourceName(p.subject));
  if (down.length > 0) partly.push(`Alerts from ${down.join(", ")} would be missed.`);

  if (stopped.length > 0) return { answer: "no", reasons: [...stopped, ...partly] };
  if (partly.length > 0) return { answer: "partly", reasons: partly };
  return {
    answer: "yes",
    reasons: ["Checks are running, weather sources are answering, and everyone has a working way to get alerts."]
  };
}

/** Sending totals from before counting started, taken from the 7-day sending history. */
function totalsFromHistory(history, startedAt) {
  const byHour = {};
  for (const entry of history) {
    if (entry.type !== "dispatch" || entry.timestamp >= startedAt) continue;
    const key = hourKey(entry.timestamp);
    const totals = { messages: {}, reasons: {} };
    addSends(totals, [{ notice: entry.dispatchType === "system", channels: entry.channels || [] }]);
    byHour[key] = mergeTotals(byHour[key], totals);
  }
  return byHour;
}

function totalsForRange({ log, earlier, steps, stepMs, keyOf, saved, now }) {
  let total = {};
  const series = [];
  for (let i = steps - 1; i >= 0; i--) {
    const key = keyOf(now - i * stepMs);
    let part = saved[key] || {};
    for (const [hour, totals] of Object.entries(earlier)) if (hour.startsWith(key)) part = mergeTotals(part, totals);
    total = mergeTotals(total, part);
    series.push({ key, sent: part.messages?.sent || 0, failed: part.messages?.failed || 0 });
  }
  const { places = {}, ...rest } = total;
  return { ...rest, places, series, since: log.since };
}

function shareOfChecks(log, startedAt, days, everyMs, now) {
  const from = dayKey(now - (days - 1) * DAY);
  let finished = 0;
  for (const [key, t] of Object.entries(log.days || {})) if (key >= from) finished += (t.checks || 0) - (t.failed || 0);
  const expected = Math.floor((now - Math.max(startedAt, Date.parse(from))) / everyMs);
  // Shorter than the period asked for, so the page can say how much it covers
  return { days, finished, expected, share: expected > 0 ? Math.min(1, finished / expected) : null };
}

const checkResult = (c) =>
  c.failed ? "failed" : c.cutOff || c.backup ? "backup" : c.ms >= SLOW_CHECK_MS ? "slow" : "fine";

/** Everything on the Health page. */
export function buildHealthView({
  state,
  log,
  people = [],
  names = {},
  history = [],
  runs = null,
  pushReady = false,
  checkEveryMs = 5 * MINUTE,
  saveDelayMs = 0,
  now = Date.now()
}) {
  const startedAt = state?.startedAt || now;
  const safeLog = { checks: log?.checks || [], hours: log?.hours || {}, days: log?.days || {}, since: startedAt };
  const lastSent = {};
  for (const e of history) {
    if (e.type !== "dispatch" || !(e.channels || []).some((c) => c.status === "sent")) continue;
    const uid = e.scopeUid || "system_admin";
    lastSent[uid] = Math.max(lastSent[uid] || 0, Number(e.timestamp) || 0);
  }
  const lost = new Set(
    openOf(state)
      .filter((p) => p.kind === "last_phone_lost")
      .map((p) => p.subject || "system_admin")
  );
  const shownPeople = people.map(({ uid, name, role, ways, phones, phonesOff = 0, waiting = 0 }) => {
    const otherWays = ways.filter((w) => w !== "phone");
    const phoneLost = phones > 0 && (lost.has(uid) || phonesOff === phones);
    const reach = otherWays.length > 0 || (ways.includes("phone") && !phoneLost) ? "ok" : phoneLost ? "lost" : "none";
    return { name, role, ways, phones, phonesOff, waiting, phoneLost, reach, lastSentAt: lastSent[uid] || null };
  });

  const nameOf = ({ kind, subject }) =>
    (kind === "zone_missing" ? names.places?.[subject] : names.people?.[subject]) || "";
  const showProblem = (p) => ({
    title: PROBLEMS[p.kind].event(p),
    text: describeProblem(p, nameOf),
    openedAt: p.openedAt,
    lastAt: p.lastAt,
    closedAt: p.closedAt || null,
    told: Boolean(p.sentAt)
  });
  const problems = (state?.problems || []).filter((p) => PROBLEMS[p.kind]);

  const earlier = totalsFromHistory(history, startedAt);
  const daily = { log: safeLog, earlier, saved: safeLog.days, keyOf: dayKey, stepMs: DAY, now };
  const ranges = {
    day: totalsForRange({ ...daily, saved: safeLog.hours, keyOf: hourKey, stepMs: HOUR, steps: 24 }),
    week: totalsForRange({ ...daily, steps: 7 }),
    month: totalsForRange({ ...daily, steps: 30 })
  };
  for (const range of Object.values(ranges)) {
    range.places = Object.entries(range.places).map(([id, n]) => ({
      name: names.places?.[id] || "Removed location",
      n
    }));
  }

  const recent = safeLog.checks.filter((c) => now - c.at < DAY);
  return {
    now,
    startedAt,
    lastCheckAt: state?.lastCheckAt || null,
    checkEveryMs,
    verdict: verdictFor({ state, people: shownPeople, pushReady, now, saveDelayMs }),
    problems: {
      open: problems.filter((p) => !p.closedAt).map(showProblem),
      past: problems
        .filter((p) => p.closedAt)
        .slice(0, 50)
        .map(showProblem)
    },
    people: shownPeople,
    checks: {
      recent: recent.map((c) => ({ at: c.at, ms: c.ms, web: c.web, sent: c.sent, result: checkResult(c) })),
      shares: [7, 30, 90].map((days) => shareOfChecks(safeLog, startedAt, days, checkEveryMs, now))
    },
    ranges,
    sources: Object.entries(state?.sources || {})
      .filter(([, s]) => s.state !== "off")
      .map(([key, s]) => ({ key, name: sourceName(key), state: s.state, lastSuccessAt: s.okAt || null })),
    limits: {
      allowances: state?.allowances || [],
      allowancesAt: state?.allowanceAt || null,
      webRequestLimit: WEB_REQUEST_LIMIT,
      maxWebRequests: recent.reduce((max, c) => Math.max(max, c.web || 0), 0),
      runs: runs && { ...runs, msPerCheck: runs.checks > 0 ? runs.checkMs / runs.checks : null }
    },
    busyHours: Object.fromEntries(Object.entries(safeLog.hours).map(([key, t]) => [key, t.near || 0])),
    records: state?.records || {}
  };
}
