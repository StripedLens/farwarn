// web/src/admin/health.js
// Administrator Health page: whether alerts would reach people, open problems, and totals. Data: GET /api/admin/health.

import { apiRequest } from "../core/api.js";
import { createManagedInterval } from "../core/polling.js";
import { state } from "../core/state.js";
import { escapeHtml } from "../core/utils.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const RANGES = { day: "24 hours", week: "7 days", month: "30 days" };
const WAYS = {
  phone: "Phone app",
  push: "Phone app",
  email: "Email",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  signal: "Signal"
};
const RESULTS = {
  fine: ["Finished normally", "health-cell-fine"],
  slow: ["Slow (over a minute)", "health-cell-slow"],
  backup: ["Backup used", "health-cell-backup"],
  failed: ["Hit an error", "health-cell-failed"],
  missed: ["No check finished", "health-cell-missed"]
};
const RESULT_ORDER = ["fine", "slow", "backup", "failed"];
const LEAD_STEPS = [
  ["1", "1 min"],
  ["2", "2"],
  ["3", "3"],
  ["5", "5"],
  ["10", "10"],
  ["20", "20"],
  ["60", "60"],
  ["more", "More"]
];
const ALLOWANCE_LABELS = {
  saves: "Saves",
  reads: "Reads",
  deletes: "Deletes",
  lists: "List requests",
  "website requests": "Website and app requests",
  "object requests": "Weather check object: requests",
  "object saves": "Weather check object: saves",
  "object reads": "Weather check object: reads",
  "object running time": "Weather check object: running time"
};

const view = { data: null, range: "week", failed: false, picked: {} };
let refresher = null;

// --- Wording ---

const count = (n) => Math.round(Number(n) || 0).toLocaleString();
const plural = (n, one, many = `${one}s`) => `${count(n)} ${Number(n) === 1 ? one : many}`;
const time = (at) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dateTime = (at) =>
  new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function duration(ms) {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < MINUTE) return `${(ms / 1000).toFixed(1)} seconds`;
  if (ms < 2 * HOUR) return plural(Math.round(ms / MINUTE), "minute");
  if (ms < 2 * DAY) return plural(Math.round(ms / HOUR), "hour");
  return plural(Math.round(ms / DAY), "day");
}

const ago = (at, now) => (now - at < MINUTE ? "just now" : `${duration(now - at)} ago`);

/** A share as text that never rounds a problem away: 99.98% stays below 100%. */
export function percent(part, whole) {
  if (!whole) return "–";
  const value = (part / whole) * 100;
  if (value > 0 && value < 0.1) return "under 0.1%";
  return `${value === 100 ? 100 : Math.floor(value * 10) / 10}%`;
}

// Day totals run midnight to midnight UTC, and hour totals start on the hour
function keyLabel(key) {
  if (key.length > 10) return new Date(`${key}:00Z`).toLocaleTimeString([], { hour: "numeric" });
  return new Date(`${key}T00:00Z`).toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" });
}

// --- Numbers ---

/** Sorts the last 24 hours of checks into one cell per expected check, noticing the ones that never finished. */
export function checkCells({ recent, now, startedAt, checkEveryMs }) {
  const step = Math.max(5 * MINUTE, checkEveryMs);
  const times = recent.map((c) => c.at);
  const bySlot = new Map();
  for (const check of recent) {
    const slot = Math.floor(check.at / step);
    const other = bySlot.get(slot);
    if (!other || RESULT_ORDER.indexOf(check.result) > RESULT_ORDER.indexOf(other.result)) bySlot.set(slot, check);
  }
  const hours = [];
  const firstHour = Math.floor(now / HOUR) - 23;
  for (let h = firstHour; h < firstHour + 24; h++) {
    const cells = [];
    for (let at = Math.ceil((h * HOUR) / step) * step; at < (h + 1) * HOUR; at += step) {
      const check = bySlot.get(Math.floor(at / step));
      if (check) cells.push({ ...check, slotAt: at });
      // The current check may still be running, and checks don't start at exactly the same second each time
      else if (at + step * 2 > now || at < startedAt) cells.push({ slotAt: at, result: "none" });
      else {
        // Judged by the gap between checks, because some timers drift past a slot without missing a check
        const before = times.findLast((t) => t < at) ?? Math.max(startedAt, now - DAY);
        const after = times.find((t) => t > at) ?? now;
        cells.push({ slotAt: at, result: after - before > step * 1.7 ? "missed" : "none" });
      }
    }
    hours.push({ at: h * HOUR, cells });
  }
  return hours;
}

/** The step that half of the alerts made it within. */
export function typicalLead(lead = {}) {
  const total = LEAD_STEPS.reduce((sum, [key]) => sum + (lead[key] || 0), 0);
  let seen = 0;
  for (const [key] of LEAD_STEPS) {
    seen += lead[key] || 0;
    if (total > 0 && seen * 2 >= total) return key;
  }
  return null;
}

/** New alerts by the viewer's hour of the day. */
export function byHourOfDay(busyHours = {}) {
  const hours = Array(24).fill(0);
  for (const [key, n] of Object.entries(busyHours)) hours[new Date(`${key}:00Z`).getHours()] += n;
  return hours;
}

// --- Pieces ---

const section = (id, title, body, note = "") => `
  <section class="card health-section" aria-labelledby="health-title-${id}">
    <h2 class="health-heading" id="health-title-${id}">${title}</h2>
    ${note ? `<p class="health-note">${note}</p>` : ""}
    ${body}
  </section>`;

const tile = (label, value, note = "") => `
  <div class="health-tile">
    <span class="health-tile-label">${label}</span>
    <strong class="health-tile-value">${value}</strong>
    ${note ? `<span class="health-note">${note}</span>` : ""}
  </div>`;

const nothing = (text) => `<p class="health-empty">${text}</p>`;

const statusLabel = (tone, text) =>
  `<span class="health-status-cell"><span class="health-status-dot health-status-dot-${tone}" aria-hidden="true"></span><span>${escapeHtml(text)}</span></span>`;

function table(caption, heads, rows) {
  const safeCaption = escapeHtml(caption);
  return `
    <div class="health-table-wrap" tabindex="0" role="region" aria-label="${safeCaption}">
      <table class="health-table responsive-card-table">
        <caption class="sr-only">${safeCaption}</caption>
        <thead><tr>${heads.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join("")}</tr></thead>
        <tbody>${rows
          .map(
            (cells) =>
              `<tr>${cells
                .map((c, i) => {
                  const label = ` data-label="${escapeHtml(heads[i] || "")}"`;
                  return i ? `<td${label}>${c}</td>` : `<th scope="row"${label}>${c}</th>`;
                })
                .join("")}</tr>`
          )
          .join("")}</tbody>
      </table>
    </div>`;
}

const asTable = (id, ...args) =>
  `<details class="health-details" id="health-table-${id}"><summary>Show as a table</summary>${table(...args)}</details>`;

/** A chart whose marks are read by pointing, tapping, or the arrow keys. The line below it says what is picked. */
function chart(id, className, label, marks, hint) {
  return `
    <div class="${className}" id="health-chart-${id}" data-health-chart="${id}" data-hint="${escapeHtml(hint)}"
      tabindex="0" role="group" aria-label="${escapeHtml(label)}. Use the arrow keys to read each value.">${marks}</div>
    <p class="health-readout" id="health-readout-${id}" aria-live="polite">${escapeHtml(hint)}</p>`;
}

const mark = (tip, inner, className, style = "") =>
  `<span class="${className}" data-health-tip="${escapeHtml(tip)}"${style ? ` style="${style}"` : ""}>${inner}</span>`;

/** Columns from one shared zero line. `parts` are drawn from the bottom up. */
function columns(id, label, items, hint) {
  const max = Math.max(1, ...items.map((i) => i.parts.reduce((sum, p) => sum + p.n, 0)));
  const every = items.length <= 8 ? 1 : Math.ceil(items.length / 6);
  const marks = items
    .map((item, i) => {
      const bars = item.parts
        .filter((p) => p.n > 0)
        .map((p) => `<i class="health-bar ${p.className}" style="height:${Math.max(2, (p.n / max) * 100)}%"></i>`)
        .reverse()
        .join("");
      const axis = `<span class="health-axis">${i % every === 0 ? escapeHtml(item.label) : ""}</span>`;
      return mark(item.tip, `<span class="health-bars">${bars}</span>${axis}`, "health-column");
    })
    .join("");
  return `<p class="health-scale">Tallest: ${count(max)}</p>${chart(id, "health-columns", label, marks, hint)}`;
}

function rankedBars(caption, entries) {
  const top = entries.sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = Math.max(1, ...top.map(([, n]) => n));
  return `<ul class="health-ranked" aria-label="${caption}">${top
    .map(
      ([name, n]) => `<li><span class="health-ranked-name">${escapeHtml(name)}</span>
        <span class="health-ranked-track" aria-hidden="true"><i class="health-ranked-bar" style="width:${(n / max) * 100}%"></i></span>
        <span class="health-ranked-n">${count(n)}</span></li>`
    )
    .join("")}</ul>`;
}

// --- Sections ---

const ANSWERS = {
  yes: ["Yes", "health-good", "✓"],
  partly: ["Yes, but not everything", "health-warn", "!"],
  no: ["No", "health-bad", "✕"],
  unknown: ["Not known yet", "health-idle", "?"]
};

function verdictSection({ verdict, lastCheckAt, now }) {
  const [answer, tone, icon] = ANSWERS[verdict.answer] || ANSWERS.unknown;
  const needsAction = verdict.answer !== "yes";
  const actions = needsAction
    ? `<div class="health-verdict-actions">
        <button type="button" class="btn-primary health-action-btn" data-health-nav="view-users">Open Users</button>
        <button type="button" class="btn-secondary health-action-btn" data-health-nav="view-settings">Open Settings</button>
      </div>`
    : "";
  return `
    <section class="card health-verdict ${tone}" aria-labelledby="health-title-verdict">
      <span class="health-verdict-icon" aria-hidden="true">${icon}</span>
      <div class="health-verdict-body">
        <h2 class="health-verdict-question" id="health-title-verdict">Would an alert reach people right now?</h2>
        <p class="health-verdict-answer">${answer}</p>
        <ul class="health-reasons">${verdict.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
        ${actions}
        <p class="health-note">${lastCheckAt ? `Last weather check: ${ago(lastCheckAt, now)}` : "No weather check recorded yet"}</p>
      </div>
    </section>`;
}

function problemsSection({ problems, now, startedAt }) {
  const item = (p) => `
    <li class="health-problem">
      <strong>${escapeHtml(p.title)}</strong>
      <span>${escapeHtml(p.text)}</span>
      <span class="health-note">${
        p.closedAt
          ? `${dateTime(p.openedAt)}, lasted ${duration(Math.max(MINUTE, p.closedAt - p.openedAt))}`
          : `Started ${dateTime(p.openedAt)} (${ago(p.openedAt, now)})${p.told ? "" : ". No notice has been delivered yet"}`
      }</span>
    </li>`;
  const open = problems.open.length
    ? `<ul class="health-problems">${problems.open.map(item).join("")}</ul>`
    : nothing("No open problems.");
  const past = problems.past.length
    ? `<details class="health-details" id="health-past"><summary>Past problems (${problems.past.length})</summary>
        <ul class="health-problems">${problems.past.map(item).join("")}</ul></details>`
    : `<p class="health-note">No past problems since ${dateTime(startedAt)}.</p>`;
  return section("problems", "Open problems", open + past);
}

function peopleSection({ people, now }) {
  const status = (p) =>
    p.reach === "ok"
      ? p.phoneLost
        ? statusLabel("warn", "Reachable, but not by phone")
        : statusLabel("ok", "Reachable")
      : p.reach === "lost"
        ? statusLabel("bad", "Phone stopped receiving")
        : statusLabel("bad", "Can't be reached");
  const notes = (p) =>
    [
      p.phonesOff > 0 && p.phonesOff < p.phones && `${plural(p.phonesOff, "phone")} not receiving`,
      p.waiting > 0 && `${plural(p.waiting, "alert")} waiting for a phone`
    ]
      .filter(Boolean)
      .map((note) => `<br><span class="health-note">${note}</span>`)
      .join("");
  const rows = people.map((p) => [
    escapeHtml(p.name),
    status(p) + notes(p),
    p.ways.map((w) => (w === "phone" ? plural(p.phones - (p.phonesOff || 0), "phone") : WAYS[w])).join(", ") || "None",
    p.lastSentAt ? ago(p.lastSentAt, now) : "Not in the last 7 days"
  ]);
  const body = rows.length
    ? table("People and how they get alerts", ["Person", "Status", "Gets alerts by", "Last message sent"], rows)
    : nothing("Nobody is approved yet.");
  return section("people", "People and phones", body, "Updated every 5 minutes.");
}

const COUNTING_SOON = "Counting starts with the next weather check.";

function checksSection(data) {
  if (!data.lastCheckAt) return section("checks", "Weather checks", nothing(COUNTING_SOON));
  const hours = checkCells({
    ...data.checks,
    now: data.now,
    startedAt: data.startedAt,
    checkEveryMs: data.checkEveryMs
  });
  const totals = {};
  const marks = hours
    .map(({ at, cells }, i) => {
      const inner = cells
        .map((c) => {
          totals[c.result] = (totals[c.result] || 0) + 1;
          if (c.result === "none") return `<span class="health-cell"></span>`;
          const extra = c.at ? `, ${duration(c.ms)}, ${plural(c.web, "web request")}` : "";
          return mark(
            `${time(c.at || c.slotAt)}: ${RESULTS[c.result][0]}${extra}`,
            "",
            `health-cell ${RESULTS[c.result][1]}`
          );
        })
        .join("");
      const label = i % 6 === 0 ? new Date(at).toLocaleTimeString([], { hour: "numeric" }) : "";
      return `<span class="health-hour">${inner}<span class="health-axis">${label}</span></span>`;
    })
    .join("");
  const legend = Object.entries(RESULTS)
    .map(
      ([key, [label, className]]) =>
        `<li><span class="health-cell ${className}" aria-hidden="true"></span>${label}: ${count(totals[key])}</li>`
    )
    .join("");
  const n = (cells, ...results) => cells.filter((c) => results.includes(c.result)).length;
  const rows = hours.map(({ at, cells }) => [
    dateTime(at),
    n(cells, "fine", "slow", "backup"),
    n(cells, "slow"),
    n(cells, "backup"),
    n(cells, "failed", "missed")
  ]);
  const covered = data.now - data.startedAt;
  const shares = data.checks.shares
    .map((s) =>
      tile(
        `Last ${s.days} days`,
        s.share === null ? "–" : percent(s.share, 1),
        covered < (s.days - 1) * DAY ? `Counting for ${duration(Math.max(MINUTE, covered))}` : "of checks finished"
      )
    )
    .join("");
  return section(
    "checks",
    "Weather checks",
    `<div class="health-tiles">${shares}</div>
     <h3 class="health-subheading">Last 24 hours</h3>
     ${chart("checks", "health-strip", "Weather checks in the last 24 hours, one mark each", marks, "Each mark is one check. Point at one to read it.")}
     <ul class="health-legend">${legend}</ul>
     ${asTable("checks", "Weather checks by hour", ["Hour", "Finished", "Slow", "Backup used", "Failed or missed"], rows)}`
  );
}

function rangePicker(data) {
  const days = { day: 1, week: 7, month: 30 }[view.range];
  const short = data.now - data.startedAt < (days - 1) * DAY || (days === 1 && data.now - data.startedAt < DAY);
  const buttons = Object.entries(RANGES)
    .map(
      ([key, label]) =>
        `<button type="button" class="scope-filter-pill health-range${key === view.range ? " active" : ""}" id="health-range-${key}"
          data-health-range="${key}" aria-pressed="${key === view.range}">${label}</button>`
    )
    .join("");
  const note = short
    ? `<p class="health-note">Counting started ${dateTime(data.startedAt)}. Message totals also include the sending history from before that, up to 7 days.</p>`
    : "";
  return `<div class="health-ranges"><div class="health-range-buttons" role="group" aria-label="Time period for the totals below">${buttons}</div>${note}</div>`;
}

function journeySection(data, t) {
  if (!data.lastCheckAt) return section("journey", "From weather event to phone", nothing(COUNTING_SOON));
  const m = t.messages || {};
  const steps = [
    [t.maxSeen, "National Weather Service alerts active nationwide, at the most"],
    [t.near, "new alerts at your locations, from every source"],
    [m.wanted, "messages prepared for people"],
    [(m.wanted || 0) - (m.blocked || 0), "allowed by each person's own settings"],
    [m.sent, `accepted for delivery${m.failed ? `, and ${count(m.failed)} failed` : ""}`]
  ];
  return section(
    "journey",
    "From weather event to phone",
    `<ol class="health-steps">${steps.map(([n, label]) => `<li><strong>${count(n)}</strong><span>${label}</span></li>`).join("")}</ol>`,
    "One message can cover several alerts, so the numbers aren't meant to match."
  );
}

function speedSection(t) {
  const total = t.leadCount || 0;
  if (!total) return section("speed", "Speed", nothing("No new alerts have been sent in this period."));
  const label = (key) => (key === "more" ? "Over an hour" : `Within ${plural(Number(key), "minute")}`);
  const items = LEAD_STEPS.map(([key, short]) => {
    const n = t.lead?.[key] || 0;
    return { label: short, tip: `${label(key)}: ${plural(n, "alert")}`, parts: [{ n, className: "health-bar-main" }] };
  });
  return section(
    "speed",
    "Speed",
    `<div class="health-tiles">
      ${tile("Typical", label(typicalLead(t.lead)))}
      ${tile("Average", duration(t.leadMs / total))}
      ${tile("Slowest", duration(t.maxLeadMs || 0))}
     </div>
     ${columns("speed", "Alerts by minutes from issued to sent", items, `${plural(total, "alert")}, by minutes from issued to sent`)}`,
    "From the weather service issuing an alert to FarWarn sending it."
  );
}

function messagesSection(t) {
  const m = t.messages || {};
  const items = t.series.map((s) => ({
    label: keyLabel(s.key),
    tip: `${keyLabel(s.key)}: ${count(s.sent)} sent, ${count(s.failed)} failed`,
    parts: [
      { n: s.sent, className: "health-bar-main" },
      { n: s.failed, className: "health-bar-failed" }
    ]
  }));
  const channels = Object.entries(m.channels || {}).map(([key, c]) => [
    WAYS[key] || escapeHtml(key),
    count(c.sent),
    count(c.failed),
    percent(c.sent || 0, (c.sent || 0) + (c.failed || 0))
  ]);
  const reasons = Object.entries(t.reasons || {});
  const body = `
    <div class="health-tiles">
      ${tile("Sent", count(m.sent))}
      ${tile("Failed", count(m.failed))}
      ${tile("Held by settings", count(m.blocked))}
      ${tile("Notices about FarWarn", count(m.notices))}
      ${tile("Requests tried again", count(t.retries), "Sending and weather sources")}
    </div>
    ${
      m.sent || m.failed
        ? `${columns("messages", "Messages sent and failed over time", items, "Point at a column to read it.")}
           <ul class="health-legend"><li><span class="health-key health-bar-main" aria-hidden="true"></span>Sent</li>
             <li><span class="health-key health-bar-failed" aria-hidden="true"></span>Failed</li></ul>
           ${table("Messages by method", ["Method", "Sent", "Failed", "Success"], channels)}
           ${asTable(
             "messages",
             "Messages over time",
             ["When", "Sent", "Failed"],
             t.series.map((s) => [keyLabel(s.key), count(s.sent), count(s.failed)])
           )}`
        : nothing("No alert messages in this period.")
    }
    ${reasons.length ? `<h3 class="health-subheading">Why messages failed</h3>${rankedBars("Why messages failed", reasons)}` : ""}`;
  return section("messages", "Messages", body);
}

function sourcesSection(data, t) {
  if (data.sources.length === 0) return section("sources", "Weather sources", nothing("Shown after the next check."));
  const now = {
    ok: statusLabel("ok", "Working"),
    partial: statusLabel("warn", "Giving part of its data"),
    down: statusLabel("bad", "Not answering")
  };
  const unknownStatus = statusLabel("unknown", "Unknown");
  const rows = data.sources.map((s) => {
    const n = t.sources?.[s.key] || {};
    const total = (n.ok || 0) + (n.partial || 0) + (n.down || 0);
    return [
      escapeHtml(s.name),
      now[s.state] || unknownStatus,
      percent(n.ok || 0, total),
      count((n.partial || 0) + (n.down || 0)),
      total ? duration(n.ms / total) : "–",
      total ? duration(n.maxMs) : "–",
      s.lastSuccessAt ? ago(s.lastSuccessAt, data.now) : "None yet"
    ];
  });
  const heads = ["Source", "Now", "Success", "Failures", "Average answer", "Slowest", "Last success"];
  return section("sources", "Weather sources", table("Weather sources", heads, rows));
}

function happeningSection(data, t) {
  const hazards = Object.entries(t.hazards || {});
  const places = (t.places || []).map((p) => [p.name, p.n]);
  const hours = byHourOfDay(data.busyHours);
  const busiest = hours.indexOf(Math.max(...hours));
  const hourLabel = (h) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: "numeric" });
  const r = data.records;
  const records = [
    r.mostActive && tile("Most alerts active at once", count(r.mostActive.n), dateTime(r.mostActive.at)),
    r.strongestQuake &&
      tile(
        "Strongest earthquake",
        `M${Number(r.strongestQuake.magnitude).toFixed(1)}`,
        escapeHtml(r.strongestQuake.place)
      ),
    r.longestQuiet &&
      tile("Longest quiet stretch", duration(r.longestQuiet.ms), `Ended ${dateTime(r.longestQuiet.at)}`),
    hours[busiest] > 0 && tile("Busiest hour of the day", hourLabel(busiest), "Last 14 days")
  ].filter(Boolean);
  const body = `
    <div class="health-pair">
      <div><h3 class="health-subheading">Most common hazards</h3>
        ${hazards.length ? rankedBars("Most common hazards", hazards) : nothing("No new alerts in this period.")}</div>
      <div><h3 class="health-subheading">Busiest locations</h3>
        ${places.length ? rankedBars("Busiest locations", places) : nothing("No new alerts in this period.")}</div>
    </div>
    <h3 class="health-subheading">Records</h3>
    ${records.length ? `<div class="health-tiles">${records.join("")}</div>` : nothing("Records appear as alerts come in.")}`;
  return section("happening", "What's been happening", body);
}

function limitsSection({ limits, checks, now }) {
  const meter = (label, used, limit) => {
    const share = limit ? used / limit : 0;
    const tone = share >= 0.8 ? " health-meter-high" : "";
    return `<li><span class="health-ranked-name">${label}</span>
      <span class="health-meter${tone}" aria-hidden="true"><i style="width:${Math.min(100, share * 100)}%"></i></span>
      <span class="health-meter-n">${count(used)} of ${count(limit)} (${percent(used, limit)})${share >= 0.8 ? " – running low" : ""}</span></li>`;
  };
  const allowances = limits.allowances.length
    ? `<ul class="health-meters">${limits.allowances
        .map((a) => meter(ALLOWANCE_LABELS[a.name] || escapeHtml(a.name), a.used, a.limit))
        .join("")}</ul>
       <p class="health-note">Read ${ago(limits.allowancesAt, now)}. Covers your whole Cloudflare account and resets at midnight UTC.</p>`
    : nothing("No Cloudflare records. They need the optional Cloudflare key, and don't apply outside Cloudflare.");
  const recent = checks.recent;
  const { runs } = limits;
  const tiles = [
    tile("Most web requests in a check", `${count(limits.maxWebRequests)} of ${limits.webRequestLimit}`),
    tile("Average check", recent.length ? duration(recent.reduce((sum, c) => sum + c.ms, 0) / recent.length) : "–"),
    tile("Longest check", recent.length ? duration(Math.max(...recent.map((c) => c.ms))) : "–"),
    ...(runs
      ? [
          tile("Processing time per check", runs.msPerCheck ? duration(runs.msPerCheck) : "–", "Average"),
          tile("Checks cut off", count(runs.checksCutOff)),
          tile("Website requests cut off", `${count(runs.siteCutOff)} of ${count(runs.siteRuns)}`)
        ]
      : [])
  ];
  return section(
    "limits",
    "Limits",
    `<h3 class="health-subheading">Last 24 hours</h3>
     <div class="health-tiles">${tiles.join("")}</div>
     <h3 class="health-subheading">Free Cloudflare allowances today</h3>${allowances}`,
    runs ? "Processing time and cut-offs come from Cloudflare's own records." : ""
  );
}

export function buildHealthErrorHtml() {
  return `
    <section class="card health-section health-error-card" aria-labelledby="health-title-error">
      <h2 class="health-heading" id="health-title-error">Couldn't load the Health page</h2>
      <p class="health-empty">The health status request failed. FarWarn retries automatically every minute, or you can try again now.</p>
      <div class="health-verdict-actions">
        <button type="button" class="btn-primary health-action-btn" id="health-retry-btn" data-health-action="retry">Retry</button>
      </div>
    </section>`;
}

export function buildHealthHtml(data) {
  const totals = data.ranges[view.range];
  return [
    verdictSection(data),
    problemsSection(data),
    peopleSection(data),
    checksSection(data),
    rangePicker(data),
    journeySection(data, totals),
    speedSection(totals),
    messagesSection(totals),
    sourcesSection(data, totals),
    happeningSection(data, totals),
    limitsSection(data)
  ].join("");
}

// --- Page ---

const panel = () => document.getElementById("health-content");

function pick(chartEl, index) {
  const marks = Array.from(chartEl.querySelectorAll("[data-health-tip]"));
  const chosen = marks[Math.max(0, Math.min(marks.length - 1, index))];
  if (!chosen) return;
  chartEl.querySelector(".health-picked")?.classList.remove("health-picked");
  chosen.classList.add("health-picked");
  view.picked[chartEl.dataset.healthChart] = marks.indexOf(chosen);
  const readout = document.getElementById(`health-readout-${chartEl.dataset.healthChart}`);
  if (readout && readout.textContent !== chosen.dataset.healthTip) readout.textContent = chosen.dataset.healthTip;
}

function render() {
  const el = panel();
  if (!el) return;
  const status = document.getElementById("health-status");
  const refreshBtn = document.getElementById("health-refresh-btn");
  if (refreshBtn) {
    refreshBtn.textContent = view.failed ? "Retry" : "Refresh";
  }
  const focusedId = el.contains(document.activeElement) ? document.activeElement.id : "";
  if (!view.data) {
    if (status)
      status.textContent = view.failed ? "Couldn't load the Health page. It tries again every minute." : "Loading…";
    el.innerHTML = view.failed ? buildHealthErrorHtml() : "";
    if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
    return;
  }
  if (status) {
    status.textContent = view.failed
      ? `Couldn't refresh. Showing numbers from ${time(view.data.now)}.`
      : `Updated ${time(view.data.now)}. Refreshes every minute.`;
  }
  // Redrawing keeps the reader's place
  const opened = Array.from(el.querySelectorAll("details[open]"), (d) => d.id);
  el.innerHTML = buildHealthHtml(view.data);
  for (const id of opened) document.getElementById(id)?.setAttribute("open", "");
  if (focusedId) {
    document.getElementById(focusedId)?.focus({ preventScroll: true });
    const focused = document.getElementById(focusedId);
    const id = focused?.dataset?.healthChart;
    if (id && view.picked[id] !== undefined) pick(focused, view.picked[id]);
  }
}

function onPointer(event) {
  const target = event.target.closest?.("[data-health-tip]");
  const chartEl = target?.closest("[data-health-chart]");
  if (chartEl) pick(chartEl, Array.from(chartEl.querySelectorAll("[data-health-tip]")).indexOf(target));
}

function onClick(event) {
  const navTarget = event.target.closest?.("[data-health-nav]")?.dataset.healthNav;
  if (navTarget === "view-users" || navTarget === "view-settings") {
    if (typeof window !== "undefined" && typeof window.activateTab === "function") {
      window.activateTab(navTarget, true);
    }
    return;
  }
  const action = event.target.closest?.("[data-health-action]")?.dataset.healthAction;
  if (action === "retry" || action === "refresh") {
    refreshHealth();
    return;
  }
  const range = event.target.closest?.("[data-health-range]")?.dataset.healthRange;
  if (range && RANGES[range]) {
    view.range = range;
    view.picked = {};
    render();
    return;
  }
  onPointer(event);
}

function onKeydown(event) {
  const chartEl = event.target;
  if (!chartEl.dataset?.healthChart) return;
  const marks = chartEl.querySelectorAll("[data-health-tip]").length;
  const at = view.picked[chartEl.dataset.healthChart] ?? marks;
  const next = {
    ArrowLeft: at - 1,
    ArrowUp: at - 1,
    ArrowRight: at === marks ? 0 : at + 1,
    ArrowDown: at === marks ? 0 : at + 1,
    Home: 0,
    End: marks - 1
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  pick(chartEl, next);
}

export async function refreshHealth() {
  const uid = state.currentUser?.uid;
  try {
    const data = await apiRequest("/api/admin/health", { logErrors: false });
    if (state.currentUser?.uid !== uid) return;
    view.data = data;
    view.failed = false;
  } catch {
    view.failed = true;
  }
  render();
}

const isShowing = () =>
  state.currentUser?.role === "admin" &&
  Boolean(state.authToken) &&
  Boolean(document.getElementById("view-health")?.classList.contains("active"));

export function openHealthPage() {
  const el = panel();
  if (!el) return;
  if (!refresher) {
    el.addEventListener("pointerover", onPointer);
    el.addEventListener("click", onClick);
    el.addEventListener("keydown", onKeydown);
    document.getElementById("health-refresh-btn")?.addEventListener("click", onClick);
    refresher = createManagedInterval(refreshHealth, MINUTE, { shouldRun: isShowing });
  }
  render();
  refresher.start();
  return refreshHealth();
}
