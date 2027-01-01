// web/tests/health_page.test.js
// Tests for the administrator Health page display.

import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { buildHealthView } from "../../server/src/health-page.js";
import {
  buildHealthErrorHtml,
  buildHealthHtml,
  byHourOfDay,
  checkCells,
  duration,
  openHealthPage,
  percent,
  typicalLead
} from "../src/admin/health.js";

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
  assert.match(html, /id="health-refresh-btn"[^>]*data-health-action="refresh"/);
});

test("page: tables include responsive-card-table class and data-label attributes on th and td cells", () => {
  const html = buildHealthHtml(
    buildHealthView({
      now: NOW,
      pushReady: true,
      people: [{ uid: "a", name: "Alice", role: "admin", ways: ["phone"], phones: 1 }],
      state: {
        startedAt: NOW - 60 * MIN,
        lastCheckAt: NOW - MIN,
        sources: { nws: { state: "ok", okAt: NOW - MIN } }
      },
      log: {
        checks: [{ at: NOW - MIN, ms: 2000, web: 10, sent: 1 }],
        days: {
          "2026-12-30": {
            sources: { nws: { ok: 5, ms: 5000, maxMs: 1200 } },
            messages: { sent: 2, channels: { push: { sent: 2 } } }
          }
        }
      }
    })
  );
  const tables = html.match(/<table class="[^"]*">/g) || [];
  assert.ok(tables.length >= 3);
  for (const tag of tables) {
    assert.match(tag, /responsive-card-table/);
  }
  assert.match(html, /<th scope="row" data-label="Person">Alice<\/th>/);
  assert.match(html, /<td data-label="Status">/);
  assert.match(html, /<td data-label="Gets alerts by">/);
  assert.match(html, /<td data-label="Last message sent">/);
  assert.match(html, /<th scope="row" data-label="Source">National Weather Service<\/th>/);
  assert.match(html, /<td data-label="Now">/);
  assert.match(html, /<td data-label="Last success">/);
});

test("page: people and weather sources render semantic status dots instead of raw monochrome glyphs", () => {
  const html = buildHealthHtml(
    buildHealthView({
      now: NOW,
      pushReady: true,
      people: [
        { uid: "a", name: "Healthy User", role: "user", ways: ["phone"], phones: 1 },
        { uid: "b", name: "Fallback User", role: "user", ways: ["email"], phones: 1, phonesOff: 1 },
        { uid: "c", name: "Lost Phone User", role: "user", ways: [], phones: 1, phonesOff: 1 },
        { uid: "d", name: "No Channel User", role: "user", ways: [], phones: 0 }
      ],
      state: {
        startedAt: NOW - 60 * MIN,
        lastCheckAt: NOW - MIN,
        sources: {
          nws: { state: "ok", okAt: NOW - MIN },
          usgs: { state: "partial", okAt: NOW - 10 * MIN },
          nhc: { state: "down", okAt: NOW - 20 * MIN },
          custom: { state: "mystery", okAt: null }
        }
      }
    })
  );
  assert.match(html, /health-status-dot-ok" aria-hidden="true"><\/span><span>Reachable<\/span>/);
  assert.match(html, /health-status-dot-warn" aria-hidden="true"><\/span><span>Reachable, but not by phone<\/span>/);
  assert.match(html, /health-status-dot-bad" aria-hidden="true"><\/span><span>Phone stopped receiving<\/span>/);
  assert.match(html, /health-status-dot-bad" aria-hidden="true"><\/span><span>Can(&#0?39;|')t be reached<\/span>/);
  assert.match(html, /health-status-dot-ok" aria-hidden="true"><\/span><span>Working<\/span>/);
  assert.match(html, /health-status-dot-warn" aria-hidden="true"><\/span><span>Giving part of its data<\/span>/);
  assert.match(html, /health-status-dot-bad" aria-hidden="true"><\/span><span>Not answering<\/span>/);
  assert.match(html, /health-status-dot-unknown" aria-hidden="true"><\/span><span>Unknown<\/span>/);
  assert.doesNotMatch(
    html,
    /✓ Reachable|✕ Phone stopped receiving|✕ Can't be reached|✓ Working|! Giving part|✕ Not answering/
  );
});

test("page: verdict recovery actions appear for no, partly, and unknown verdicts and are omitted for yes", () => {
  const unknownHtml = buildHealthHtml(buildHealthView({ now: NOW }));
  assert.match(unknownHtml, /data-health-nav="view-users"[^>]*>Open Users</);
  assert.match(unknownHtml, /data-health-nav="view-settings"[^>]*>Open Settings</);

  const noHtml = buildHealthHtml(
    buildHealthView({
      now: NOW,
      pushReady: true,
      people: [{ uid: "a", name: "No Ways", role: "user", ways: [], phones: 0 }],
      state: { startedAt: NOW - 60 * MIN, lastCheckAt: NOW - MIN }
    })
  );
  assert.match(noHtml, /health-bad/);
  assert.match(noHtml, /data-health-nav="view-users"[^>]*>Open Users</);
  assert.match(noHtml, /data-health-nav="view-settings"[^>]*>Open Settings</);

  const partlyHtml = buildHealthHtml(
    buildHealthView({
      now: NOW,
      pushReady: true,
      people: [
        { uid: "a", name: "Reachable", role: "user", ways: ["phone"], phones: 1 },
        { uid: "b", name: "Unreachable", role: "user", ways: [], phones: 0 }
      ],
      state: { startedAt: NOW - 60 * MIN, lastCheckAt: NOW - MIN }
    })
  );
  assert.match(partlyHtml, /health-warn/);
  assert.match(partlyHtml, /data-health-nav="view-users"[^>]*>Open Users</);
  assert.match(partlyHtml, /data-health-nav="view-settings"[^>]*>Open Settings</);

  const yesHtml = buildHealthHtml(
    buildHealthView({
      now: NOW,
      pushReady: true,
      people: [{ uid: "a", name: "Reachable", role: "user", ways: ["phone"], phones: 1 }],
      state: { startedAt: NOW - 60 * MIN, lastCheckAt: NOW - MIN }
    })
  );
  assert.match(yesHtml, /health-good/);
  assert.doesNotMatch(yesHtml, /data-health-nav=/);
});

test("page: error state renders a manual Retry action and click delegation wires nav and retry", async () => {
  const errHtml = buildHealthErrorHtml();
  assert.match(errHtml, /id="health-retry-btn"/);
  assert.match(errHtml, /data-health-action="retry"/);
  assert.match(errHtml, />Retry<\/button>/);

  const listeners = new Map();
  const contentEl = {
    innerHTML: "",
    contains: () => false,
    querySelectorAll: () => [],
    addEventListener(type, fn) {
      listeners.set(type, fn);
    }
  };
  const statusEl = { textContent: "" };
  const refreshBtnEl = {
    textContent: "Refresh",
    addEventListener(type, fn) {
      listeners.set(`refresh:${type}`, fn);
    }
  };
  const activated = [];
  let fetchCalls = 0;
  let shouldFail = true;
  const okPayload = buildHealthView({
    now: NOW,
    pushReady: true,
    people: [{ uid: "a", name: "Admin", role: "admin", ways: ["phone"], phones: 1 }],
    state: { startedAt: NOW - 60 * MIN, lastCheckAt: NOW - MIN }
  });

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevFetch = globalThis.fetch;
  try {
    globalThis.document = {
      activeElement: null,
      getElementById(id) {
        if (id === "health-content") return contentEl;
        if (id === "health-status") return statusEl;
        if (id === "health-refresh-btn") return refreshBtnEl;
        return null;
      }
    };
    globalThis.window = {
      location: { origin: "http://127.0.0.1" },
      activateTab(viewId, updateUrl) {
        activated.push([viewId, updateUrl]);
      }
    };
    globalThis.fetch = async () => {
      fetchCalls += 1;
      if (shouldFail) {
        return {
          ok: false,
          status: 500,
          headers: new Headers(),
          json: async () => ({ error: "boom" }),
          text: async () => "boom"
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => okPayload,
        text: async () => JSON.stringify(okPayload)
      };
    };

    await openHealthPage();
    assert.equal(fetchCalls, 1);
    assert.match(statusEl.textContent, /Couldn't load the Health page/);
    assert.equal(refreshBtnEl.textContent, "Retry");
    assert.match(contentEl.innerHTML, /data-health-action="retry"/);

    // Click delegation: Open Users & Open Settings
    const clickHandler = listeners.get("click");
    assert.equal(typeof clickHandler, "function");
    clickHandler({
      target: {
        closest: (sel) => (sel === "[data-health-nav]" ? { dataset: { healthNav: "view-users" } } : null)
      }
    });
    clickHandler({
      target: {
        closest: (sel) => (sel === "[data-health-nav]" ? { dataset: { healthNav: "view-settings" } } : null)
      }
    });
    assert.deepEqual(activated, [
      ["view-users", true],
      ["view-settings", true]
    ]);

    // Manual Retry recovers when API returns 200
    shouldFail = false;
    clickHandler({
      target: {
        closest: (sel) => (sel === "[data-health-action]" ? { dataset: { healthAction: "retry" } } : null)
      }
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fetchCalls, 2);
    assert.equal(refreshBtnEl.textContent, "Refresh");
    assert.match(statusEl.textContent, /Updated/);
    assert.match(contentEl.innerHTML, /Would an alert reach people right now\?/);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.fetch = prevFetch;
  }
});
