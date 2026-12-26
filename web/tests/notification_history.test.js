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
  renderSeverityTag,
  loadNotificationHistory,
  onHistoryFilterChange,
  toggleHistoryRow,
  historyNextPage,
  historyPrevPage
} from "../src/alerts/history.js";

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
