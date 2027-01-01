// web/tests/notification_history.test.js
// Tests for the Notification Delivery History web view controller.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { state } from "../src/core/state.js";
import {
  historyState,
  resetHistoryStateForTesting,
  buildHistoryQueryString,
  renderNotificationHistory,
  renderSeverityTag,
  loadNotificationHistory,
  onHistoryFilterChange,
  toggleHistoryRow,
  historyNextPage,
  historyPrevPage
} from "../src/alerts/history.js";
import { renderInlineError } from "../src/core/errorBanner.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

function createMockDom() {
  const elements = new Map();
  const makeEl = (id, value = "all") => ({
    id,
    value,
    innerHTML: "",
    textContent: "",
    disabled: false
  });

  for (const id of [
    "history-filter-status",
    "history-filter-channel",
    "history-filter-location",
    "history-filter-type",
    "history-filter-range",
    "history-table-body",
    "history-pagination-summary",
    "btn-history-prev",
    "btn-history-next",
    "btn-history-refresh"
  ]) {
    elements.set(id, makeEl(id, id === "history-filter-range" ? "7d" : "all"));
  }

  globalThis.document = {
    getElementById: (id) => elements.get(id) || null
  };

  return elements;
}

test("web/index.html includes History navigation tab and view-history panel without acknowledgment controls", () => {
  const html = fs.readFileSync(path.join(REPO_ROOT, "web", "index.html"), "utf8");
  assert.ok(html.includes('data-view="view-history"'), "History nav tab must exist");
  assert.ok(html.includes('id="view-history"'), "view-history panel must exist");
  assert.ok(html.includes('id="history-filter-status"'), "status filter select must exist");
  assert.ok(html.includes('id="history-filter-channel"'), "channel filter select must exist");
  assert.ok(html.includes('id="history-filter-location"'), "location filter select must exist");
  assert.ok(html.includes('id="history-filter-range"'), "date range select must exist");

  const startIdx = html.indexOf('id="view-history"');
  const endIdx = html.indexOf('id="view-settings"');
  const historySection = html.slice(startIdx, endIdx).toLowerCase();
  assert.ok(!historySection.includes("acknowledg"), "History view must not include any acknowledgment UI");
});

test("buildHistoryQueryString serializes active filters and pagination cursor", () => {
  const qs = buildHistoryQueryString(
    { status: "failed", channel: "email", locationId: "fac-1", type: "dispatch", range: "24h" },
    "cursor-abc",
    25
  );
  const params = new URLSearchParams(qs);
  assert.equal(params.get("status"), "failed");
  assert.equal(params.get("channel"), "email");
  assert.equal(params.get("locationId"), "fac-1");
  assert.equal(params.get("type"), "dispatch");
  assert.equal(params.get("since"), "24h");
  assert.equal(params.get("cursor"), "cursor-abc");
  assert.equal(params.get("limit"), "25");
});

test("loadNotificationHistory renders sent, failed, suppressed, and resolved records with expandable details and pagination", async () => {
  const origDoc = globalThis.document;
  const origFetch = globalThis.fetch;
  const origFacilities = state.currentFacilities;

  try {
    resetHistoryStateForTesting();
    const els = createMockDom();
    state.currentFacilities = [
      { id: "fac-austin", name: "Austin North Hub" },
      { id: "fac-miami", name: "Miami Coastal Station" }
    ];

    const requestedUrls = [];
    const page1Payload = {
      items: [
        {
          id: "disp-1",
          type: "dispatch",
          timestamp: Date.UTC(2026, 11, 23, 19, 22, 0),
          event: "Tornado Warning",
          severity: "Severe",
          locationIds: ["fac-austin"],
          locationNames: ["Austin North Hub"],
          status: "partial",
          channels: [
            { channel: "push", status: "sent", durationMs: 180, error: null, reason: null },
            { channel: "email", status: "failed", durationMs: 410, error: "SMTP 535 Auth failed", reason: null }
          ]
        },
        {
          id: "disp-2",
          type: "dispatch",
          timestamp: Date.UTC(2026, 11, 23, 16, 15, 0),
          event: "Coastal Flood Advisory",
          severity: "Minor",
          locationIds: ["fac-miami"],
          locationNames: ["Miami Coastal Station"],
          status: "suppressed",
          channels: [
            {
              channel: "push",
              status: "suppressed",
              durationMs: 0,
              error: null,
              reason: "Suppressed by active mobile alert profile (tier off)"
            },
            { channel: "email", status: "sent", durationMs: 210, error: null, reason: null }
          ]
        },
        {
          id: "res-1",
          type: "resolution",
          timestamp: Date.UTC(2026, 11, 23, 15, 0, 0),
          event: "Flash Flood Warning",
          severity: "Severe",
          resolutionType: "cancelled",
          locationIds: ["fac-austin"],
          locationNames: ["Austin North Hub"],
          status: "resolved",
          channels: []
        }
      ],
      total: 4,
      limit: 3,
      offset: 0,
      nextCursor: "cursor-page-2",
      hasMore: true,
      retentionDays: 7
    };

    const page2Payload = {
      items: [
        {
          id: "disp-3",
          type: "dispatch",
          timestamp: Date.UTC(2026, 11, 23, 12, 0, 0),
          event: "Wind Advisory",
          severity: "Minor",
          locationIds: ["fac-austin"],
          locationNames: ["Austin North Hub"],
          status: "sent",
          channels: [{ channel: "telegram", status: "sent", durationMs: 140, error: null, reason: null }]
        }
      ],
      total: 4,
      limit: 3,
      offset: 3,
      nextCursor: null,
      hasMore: false,
      retentionDays: 7
    };

    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      requestedUrls.push(urlStr);
      const body = urlStr.includes("cursor=cursor-page-2") ? page2Payload : page1Payload;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    };

    await loadNotificationHistory({ resetPage: true });

    const tbodyHtml = els.get("history-table-body").innerHTML;
    assert.ok(tbodyHtml.includes('data-label="Timestamp"'));
    assert.ok(tbodyHtml.includes('data-label="Alert Event"'));
    assert.ok(tbodyHtml.includes('data-label="Location"'));
    assert.ok(tbodyHtml.includes('data-label="Channels"'));
    assert.ok(tbodyHtml.includes('data-label="Outcome"'));
    assert.ok(tbodyHtml.includes("Tornado Warning"));
    assert.ok(tbodyHtml.includes("Austin North Hub"));
    assert.ok(tbodyHtml.includes("Push Sent"));
    assert.ok(tbodyHtml.includes("Email Failed"));
    assert.ok(tbodyHtml.includes("Partial Failure"));
    assert.ok(tbodyHtml.includes("SMTP 535 Auth failed"), "first failed row should auto-expand with error summary");
    assert.ok(tbodyHtml.includes("Push Suppressed"));
    assert.ok(tbodyHtml.includes("Cancelled Early"));
    assert.ok(
      tbodyHtml.includes('<span class="history-severity-tag history-severity-severe">URGENT</span>'),
      "Severe history entry must render unified URGENT badge"
    );
    assert.ok(
      tbodyHtml.includes('<span class="history-severity-tag history-severity-minor">NOTICE</span>'),
      "Minor history entry must render unified NOTICE badge"
    );
    assert.ok(!tbodyHtml.includes(">SEVERE<"), "history table must not render raw SEVERE badge text");
    assert.ok(
      !tbodyHtml.toLowerCase().includes("acknowledg"),
      "rendered table must not contain acknowledgment controls"
    );

    assert.equal(els.get("btn-history-prev").disabled, true);
    assert.equal(els.get("btn-history-next").disabled, false);

    // Toggle row collapse and expand another row
    toggleHistoryRow("disp-1");
    assert.ok(!els.get("history-table-body").innerHTML.includes("SMTP 535 Auth failed"));
    toggleHistoryRow("disp-2");
    assert.ok(els.get("history-table-body").innerHTML.includes("Suppressed by active mobile alert profile"));

    // Navigate to next page and back
    await historyNextPage();
    assert.ok(requestedUrls[requestedUrls.length - 1].includes("cursor=cursor-page-2"));
    assert.ok(els.get("history-table-body").innerHTML.includes("Wind Advisory"));
    assert.equal(els.get("btn-history-prev").disabled, false);
    assert.equal(els.get("btn-history-next").disabled, true);

    await historyPrevPage();
    assert.equal(historyState.pageIndex, 0);

    // Filter change triggers fresh query from page 0
    els.get("history-filter-status").value = "failed";
    els.get("history-filter-channel").value = "email";
    els.get("history-filter-location").value = "fac-austin";
    await onHistoryFilterChange();
    const lastUrl = requestedUrls[requestedUrls.length - 1];
    assert.ok(lastUrl.includes("status=failed"));
    assert.ok(lastUrl.includes("channel=email"));
    assert.ok(lastUrl.includes("locationId=fac-austin"));
  } finally {
    globalThis.document = origDoc;
    globalThis.fetch = origFetch;
    state.currentFacilities = origFacilities;
  }
});

test("renderSeverityTag maps all four CAP severities to unified operational tier badges", () => {
  assert.equal(
    renderSeverityTag("Extreme"),
    '<span class="history-severity-tag history-severity-extreme">CRITICAL</span>'
  );
  assert.equal(renderSeverityTag("Severe"), '<span class="history-severity-tag history-severity-severe">URGENT</span>');
  assert.equal(
    renderSeverityTag("Moderate"),
    '<span class="history-severity-tag history-severity-moderate">STANDARD</span>'
  );
  assert.equal(renderSeverityTag("Minor"), '<span class="history-severity-tag history-severity-minor">NOTICE</span>');
  assert.equal(renderSeverityTag(""), "");
  assert.equal(renderSeverityTag("Unknown"), "");
});

function createInteractiveMockDom() {
  const elements = new Map();
  let activeElement = null;

  const makeButtonMock = (cls, attrs = {}) => {
    const listeners = new Map();
    const btn = {
      className: cls,
      disabled: false,
      textContent: "",
      isConnected: true,
      focusCalls: 0,
      classList: {
        contains: (name) => cls.split(/\s+/).includes(name)
      },
      dataset: attrs.dataset || {},
      getAttribute: (name) => attrs[name] ?? null,
      closest: (selector) => (selector === ".history-row-toggle" && cls.includes("history-row-toggle") ? btn : null),
      focus: () => {
        btn.focusCalls += 1;
        activeElement = btn;
      },
      addEventListener: (type, handler) => {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(handler);
      },
      click: () => {
        const evt = { preventDefault() {}, stopPropagation() {} };
        for (const fn of listeners.get("click") || []) fn(evt);
      }
    };
    return btn;
  };

  const makeEl = (id, value = "all") => {
    const el = {
      id,
      value,
      innerHTML: "",
      textContent: "",
      disabled: false,
      children: [],
      appendChild(child) {
        this.children.push(child);
        if (child && typeof child.innerHTML === "string") {
          this.innerHTML += `<tr class="${child.className || ""}">${child.innerHTML}</tr>`;
        }
        return child;
      },
      querySelector(selector) {
        const toggleMatch = selector.match(/data-history-toggle="([^"]+)"/);
        if (toggleMatch) {
          const targetId = toggleMatch[1];
          if (this.innerHTML.includes(`data-history-toggle="${targetId}"`)) {
            if (!this._toggleButtons) this._toggleButtons = new Map();
            const btn = makeButtonMock("history-row-toggle", {
              "data-history-toggle": targetId,
              dataset: { historyToggle: targetId }
            });
            this._toggleButtons.set(targetId, btn);
            return btn;
          }
        }
        return null;
      }
    };
    return el;
  };

  for (const id of [
    "history-filter-status",
    "history-filter-channel",
    "history-filter-location",
    "history-filter-type",
    "history-filter-range",
    "history-table-body",
    "history-pagination-summary",
    "btn-history-prev",
    "btn-history-next",
    "btn-history-refresh"
  ]) {
    elements.set(id, makeEl(id, id === "history-filter-range" ? "7d" : "all"));
  }

  globalThis.document = {
    get activeElement() {
      return activeElement;
    },
    set activeElement(v) {
      activeElement = v;
    },
    getElementById: (id) => elements.get(id) || null,
    querySelector: (selector) => elements.get("history-table-body")?.querySelector(selector) || null,
    createElement: (tag) => {
      const node = {
        tagName: String(tag).toUpperCase(),
        className: "",
        attrs: {},
        _html: "",
        _buttons: new Map(),
        setAttribute(k, v) {
          this.attrs[k] = String(v);
        },
        getAttribute(k) {
          return this.attrs[k] ?? null;
        },
        get innerHTML() {
          return this._html;
        },
        set innerHTML(val) {
          this._html = String(val);
          this._buttons.clear();
          if (this._html.includes("api-inline-retry-btn")) {
            this._buttons.set(".api-inline-retry-btn", makeButtonMock("btn-secondary api-inline-retry-btn"));
          }
          if (this._html.includes("api-inline-signin-btn")) {
            this._buttons.set(".api-inline-signin-btn", makeButtonMock("btn-primary api-inline-signin-btn"));
          }
        },
        querySelector(selector) {
          return this._buttons.get(selector) || null;
        }
      };
      return node;
    }
  };

  return { elements, makeButtonMock };
}

test("history shows an alert held for a phone as waiting, not turned off", () => {
  const origDoc = globalThis.document;
  try {
    resetHistoryStateForTesting();
    const { elements } = createInteractiveMockDom();
    const push = { channel: "push", status: "suppressed" };
    historyState.items = [
      { id: "held", type: "dispatch", status: "suppressed", channels: [{ ...push, reason: "Waiting for a phone" }] },
      { id: "off", type: "dispatch", status: "suppressed", channels: [push] }
    ];
    historyState.total = 2;
    historyState.expandedIds.add("held");
    renderNotificationHistory();
    const html = elements.get("history-table-body").innerHTML;
    assert.match(html, /Waiting for a phone/);
    assert.match(html, /Sent once a phone is connected/);
    assert.equal(html.split("Suppressed (Mobile Tier Off)").length, 2);
    assert.doesNotMatch(html, /TIER OFF/);
  } finally {
    resetHistoryStateForTesting();
    globalThis.document = origDoc;
  }
});

test("history rows render native keyboard toggle buttons with ARIA disclosure attributes and restore focus on toggle", () => {
  const origDoc = globalThis.document;
  try {
    resetHistoryStateForTesting();
    const { elements, makeButtonMock } = createInteractiveMockDom();

    historyState.items = [
      {
        id: "disp-a",
        type: "dispatch",
        timestamp: Date.UTC(2026, 11, 23, 19, 22, 0),
        event: "Tornado Warning",
        severity: "Severe",
        locationNames: ["Austin North Hub"],
        status: "partial",
        channels: [{ channel: "email", status: "failed", durationMs: 300, error: "SMTP 535" }]
      },
      {
        id: "disp-b",
        type: "dispatch",
        timestamp: Date.UTC(2026, 11, 23, 16, 15, 0),
        event: "Coastal Flood Advisory",
        severity: "Minor",
        locationNames: ["Miami Coastal Station"],
        status: "sent",
        channels: [{ channel: "push", status: "sent", durationMs: 120 }]
      }
    ];
    historyState.total = 2;
    historyState.expandedIds.add("disp-a");

    renderNotificationHistory();
    const tbody = elements.get("history-table-body");
    const html = tbody.innerHTML;

    assert.ok(html.includes("<button"), "history rows must render native <button> toggle controls");
    assert.ok(html.includes('type="button"'), 'row toggle button must explicitly set type="button"');
    assert.ok(html.includes('class="history-row-toggle"'), "row toggle button must have .history-row-toggle class");
    assert.ok(html.includes('data-history-toggle="disp-a"'));
    assert.ok(html.includes('aria-expanded="true"'), 'expanded row toggle must expose aria-expanded="true"');
    assert.ok(html.includes('aria-controls="history-drawer-disp-a"'), "row toggle must point aria-controls to drawer");
    assert.ok(
      html.includes('<tr id="history-drawer-disp-a" class="history-drawer-row"'),
      "expanded drawer row must have matching id for aria-controls"
    );
    assert.ok(html.includes('data-history-toggle="disp-b"'));
    assert.ok(html.includes('aria-expanded="false"'), 'collapsed row toggle must expose aria-expanded="false"');
    assert.ok(html.includes('aria-controls="history-drawer-disp-b"'));

    // Triggering toggle from the button must restore focus to the rebuilt button for that row
    const triggerBtn = makeButtonMock("history-row-toggle", {
      "data-history-toggle": "disp-a",
      dataset: { historyToggle: "disp-a" }
    });
    globalThis.document.activeElement = triggerBtn;

    toggleHistoryRow("disp-a", triggerBtn);
    const refocusedBtn = tbody._toggleButtons?.get("disp-a");
    assert.ok(refocusedBtn, "rebuilt toggle button must be queried after render");
    assert.equal(refocusedBtn.focusCalls, 1, "toggleHistoryRow must restore focus to the toggled button");
    assert.equal(globalThis.document.activeElement, refocusedBtn);

    // Triggering toggle programmatically / from non-button must NOT steal focus
    const unrelatedEl = { id: "outside" };
    globalThis.document.activeElement = unrelatedEl;
    toggleHistoryRow("disp-b");
    assert.equal(globalThis.document.activeElement, unrelatedEl, "non-button toggle must not steal focus");
  } finally {
    globalThis.document = origDoc;
  }
});

test('renderInlineError tableRow variant sets role="alert" on the error cell', () => {
  const origDoc = globalThis.document;
  try {
    const { elements } = createInteractiveMockDom();
    const tbody = elements.get("history-table-body");
    const tr = renderInlineError(tbody, {
      title: "Failed to load delivery history",
      error: new Error("Upstream timeout"),
      variant: "tableRow",
      colspan: 5,
      onRetry: () => {}
    });

    assert.ok(tr, "renderInlineError should return the created <tr> element");
    assert.ok(tr.innerHTML.includes('role="alert"'), 'tableRow error cell must include role="alert"');
    assert.ok(tr.innerHTML.includes('colspan="5"'), "tableRow error cell must preserve colspan");
    assert.ok(tr.innerHTML.includes("Upstream timeout"), "tableRow error must include formatted error message");
  } finally {
    globalThis.document = origDoc;
  }
});

test('loadNotificationHistory renders 401 errors with role="alert", Retry, and Sign In opening showLoginModal', async () => {
  const origDoc = globalThis.document;
  const origFetch = globalThis.fetch;
  const origWindow = globalThis.window;

  try {
    resetHistoryStateForTesting();
    const { elements } = createInteractiveMockDom();

    const loginCalls = [];
    globalThis.window = {
      ...(origWindow || {}),
      showLoginModal: (msg) => loginCalls.push(msg)
    };

    let fetchCount = 0;
    globalThis.fetch = async () => {
      fetchCount += 1;
      return new Response(JSON.stringify({ message: "Token expired" }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      });
    };

    await loadNotificationHistory({ resetPage: true });

    assert.equal(historyState.error?.status, 401, "historyState.error must preserve ApiError.status");
    assert.equal(historyState.error?.isAuthError, true, "historyState.error must preserve ApiError.isAuthError");

    const tbody = elements.get("history-table-body");
    const renderedTr = tbody.children[tbody.children.length - 1];
    assert.ok(renderedTr, "error row should be appended to tbody");
    assert.ok(renderedTr.innerHTML.includes('role="alert"'), '401 error row must include role="alert"');
    assert.ok(renderedTr.innerHTML.includes("Failed to load delivery history"));
    assert.ok(renderedTr.innerHTML.includes("Please sign in again"), "401 message must format through formatApiError");

    const retryBtn = renderedTr.querySelector(".api-inline-retry-btn");
    const signInBtn = renderedTr.querySelector(".api-inline-signin-btn");
    assert.ok(retryBtn, "401 error row must render a Retry button");
    assert.ok(signInBtn, "401 error row must render a Sign In button");

    signInBtn.click();
    assert.equal(loginCalls.length, 1, "clicking Sign In must invoke window.showLoginModal");
    assert.ok(loginCalls[0].includes("Please sign in again"));

    const beforeRetryCount = fetchCount;
    retryBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fetchCount, beforeRetryCount + 1, "clicking Retry must trigger refreshNotificationHistory");
  } finally {
    globalThis.document = origDoc;
    globalThis.fetch = origFetch;
    globalThis.window = origWindow;
  }
});

test("history error banner handles non-401 ApiError and plain string errors with Retry only", async () => {
  const origDoc = globalThis.document;
  const origFetch = globalThis.fetch;

  try {
    resetHistoryStateForTesting();
    const { elements } = createInteractiveMockDom();

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: "Database temporarily unavailable" }), {
        status: 503,
        headers: { "Content-Type": "application/json" }
      });

    await loadNotificationHistory({ resetPage: true });

    const tbody = elements.get("history-table-body");
    const tr503 = tbody.children[tbody.children.length - 1];
    assert.ok(tr503.innerHTML.includes('role="alert"'));
    assert.ok(tr503.innerHTML.includes("Database temporarily unavailable (HTTP 503)"));
    assert.ok(tr503.querySelector(".api-inline-retry-btn"), "non-401 error must show Retry button");
    assert.equal(tr503.querySelector(".api-inline-signin-btn"), null, "non-401 error must not show Sign In button");

    // Plain string error assigned directly to historyState.error
    historyState.error = "Plain string failure";
    renderNotificationHistory();
    const trString = tbody.children[tbody.children.length - 1];
    assert.ok(trString.innerHTML.includes('role="alert"'));
    assert.ok(trString.innerHTML.includes("Plain string failure"));
    assert.ok(trString.querySelector(".api-inline-retry-btn"));
    assert.equal(trString.querySelector(".api-inline-signin-btn"), null);
  } finally {
    globalThis.document = origDoc;
    globalThis.fetch = origFetch;
  }
});
