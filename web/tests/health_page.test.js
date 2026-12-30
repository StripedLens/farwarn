// web/tests/health_page.test.js
// Tests for the administrator Health page display.

import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { buildHealthView } from "../../server/src/health-page.js";
import { buildHealthHtml, byHourOfDay, checkCells, duration, percent, typicalLead } from "../src/admin/health.js";

const MIN = 60 * 1000;
const NOW = Date.UTC(2026, 11, 30, 12, 2);
const EVERY = 5 * MIN;

function cells(times, { startedAt = NOW - 26 * 60 * MIN, checkEveryMs = EVERY } = {}) {
  const recent = times.map((at) => ({ at, ms: 3000, web: 20, result: "fine" }));
  const found = {};
  for (const h of checkCells({ recent, now: NOW, startedAt, checkEveryMs })) {
    for (const c of h.cells) found[c.result] = (found[c.result] || 0) + 1;
  }
  return found;
}
const everyFive = (offset = 2000) => {
  const times = [];
  for (let at = NOW - 24 * 60 * MIN; at <= NOW; at += EVERY) times.push(Math.floor(at / EVERY) * EVERY + offset);
  return times.filter((t) => t > NOW - 24 * 60 * MIN && t <= NOW);
};

test("check marks: a full day has no missed checks, and each missing one is shown", () => {
  assert.equal(cells(everyFive()).missed, undefined);
  const times = everyFive();
  times.splice(100, 3);
  assert.equal(cells(times).missed, 3);
});

test("check marks: a timer that drifts isn't shown as missing checks", () => {
  const times = [];
  for (let at = NOW - 24 * 60 * MIN + 1; at < NOW; at += EVERY + 7000) times.push(at);
  assert.equal(cells(times).missed, undefined);
});

test("check marks: time before counting started and the check running now are left blank", () => {
  const startedAt = NOW - 60 * MIN;
  const found = cells(
    everyFive().filter((t) => t >= startedAt),
    { startedAt }
  );
  assert.equal(found.missed, undefined);
  assert.ok(found.none > 250);
});

test("check marks: checks that stopped are shown as missing until now", () => {
  assert.ok(cells(everyFive().filter((t) => t < NOW - 60 * MIN)).missed >= 10);
});

test("wording: shares never round a problem away, and durations are readable", () => {
  assert.equal(percent(9999, 10000), "99.9%");
  assert.equal(percent(1, 1), "100%");
  assert.equal(percent(1, 100000), "under 0.1%");
  assert.equal(percent(0, 0), "–");
  assert.equal(duration(27), "27 ms");
  assert.equal(duration(60000), "1 minute");
  assert.equal(duration(3 * 60 * MIN), "3 hours");
});

test("speed: the typical step is where half of the alerts have been sent", () => {
  assert.equal(typicalLead({ 1: 1, 3: 2, more: 1 }), "3");
  assert.equal(typicalLead({}), null);
});

test("busiest hour adds up the same hour on different days", () => {
  assert.equal(Math.max(...byHourOfDay({ "2026-12-29T12": 2, "2026-12-30T12": 3, "2026-12-30T05": 4 })), 5);
});

test("page: before the first check it says counting hasn't started instead of showing zeros", () => {
  const html = buildHealthHtml(buildHealthView({ now: NOW }));
  assert.match(html, /Not known yet/);
  assert.match(html, /Counting starts with the next weather check/);
  assert.doesNotMatch(html, /NaN|undefined|Infinity|0 ms/);
});

test("page: refused phones aren't counted as working, and waiting alerts are shown", () => {
  const people = [
    { uid: "a", name: "One Of Two", role: "user", ways: ["phone"], phones: 2, phonesOff: 1, waiting: 0 },
    { uid: "b", name: "None Left", role: "user", ways: [], phones: 1, phonesOff: 1, waiting: 3 }
  ];
  const view = buildHealthView({ now: NOW, pushReady: true, people });
  assert.deepEqual(
    view.people.map((p) => p.reach),
    ["ok", "lost"]
  );
  const html = buildHealthHtml(view);
  assert.match(html, /1 phone not receiving/);
  assert.match(html, /Phone stopped receiving/);
  assert.match(html, /3 alerts waiting for a phone/);
});

test("page: names and reasons from outside are escaped", () => {
  const bad = `<img src=x onerror="x">`;
  const html = buildHealthHtml(
    buildHealthView({
      now: NOW,
      pushReady: true,
      people: [{ uid: "a", name: bad, role: "user", ways: [], phones: 0 }],
      names: { places: { p: bad }, people: { a: bad } },
      log: {
        checks: [{ at: NOW - MIN, ms: 1, web: 1, sent: 1 }],
        days: {
          "2026-12-30": { places: { p: 1 }, hazards: { [bad]: 1 }, reasons: { [bad]: 1 }, messages: { sent: 1 } }
        }
      },
      state: {
        startedAt: NOW - 60 * MIN,
        lastCheckAt: NOW - MIN,
        records: { strongestQuake: { magnitude: 5, place: bad, at: NOW } },
        problems: [
          { kind: "last_phone_lost", subject: "a", openedAt: NOW - MIN },
          { kind: "check_failed", subject: "", openedAt: NOW - MIN, detail: bad }
        ]
      }
    })
  );
  assert.doesNotMatch(html, /<img/);
  assert.ok(html.split("&lt;img").length >= 7);
});

test("page: the tab, drawer entry and page are for administrators only and start hidden", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const tags = html.match(/<(button|div)[^>]*(data-view|id)="view-health"[^>]*>/g);
  assert.equal(tags.length, 3);
  for (const tag of tags) {
    assert.match(tag, /admin-only/);
    assert.match(tag, /display: none/);
  }
});
