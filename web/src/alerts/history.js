// web/src/alerts/history.js
// Persistent 7-day Notification Delivery History view controller.
// Fetches GET /api/notifications/history with filter controls, expandable per-channel breakdown,
// and cursor pagination. Zero acknowledgment fields or controls.

import { state } from "../core/state.js";
import { apiRequest } from "../core/api.js";
import { resolveAlertTier } from "../core/alert_tiers.js";
import { renderInlineError } from "../core/errorBanner.js";
import { escapeHtml } from "../core/utils.js";

const PAGE_LIMIT = 25;

export const historyState = {
  items: [],
  total: 0,
  limit: PAGE_LIMIT,
  offset: 0,
  nextCursor: null,
  hasMore: false,
  retentionDays: 7,
  loading: false,
  error: null,
  cursorStack: [""], // stack of cursors for Previous/Next navigation; index 0 is first page
  pageIndex: 0,
  expandedIds: new Set(),
  filters: {
    status: "all",
    channel: "all",
    locationId: "all",
    type: "all",
    range: "7d"
  }
};

export function resetHistoryStateForTesting() {
  historyState.items = [];
  historyState.total = 0;
  historyState.limit = PAGE_LIMIT;
  historyState.offset = 0;
  historyState.nextCursor = null;
  historyState.hasMore = false;
  historyState.loading = false;
  historyState.error = null;
  historyState.cursorStack = [""];
  historyState.pageIndex = 0;
  historyState.expandedIds = new Set();
  historyState.filters = {
    status: "all",
    channel: "all",
    locationId: "all",
    type: "all",
    range: "7d"
  };
}

const CHANNEL_LABELS = {
  push: "Push (FCM)",
  fcm: "Push (FCM)",
  email: "Email",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  signal: "Signal"
};

const CHANNEL_SHORT_LABELS = {
  push: "Push",
  fcm: "Push",
  email: "Email",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  signal: "Signal"
};

function formatChannelFull(channel) {
  const key = String(channel || "").toLowerCase();
  return CHANNEL_LABELS[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : "Channel");
}

function formatChannelShort(channel) {
  const key = String(channel || "").toLowerCase();
  return CHANNEL_SHORT_LABELS[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : "Channel");
}

export function formatHistoryTimestamp(ts, isoFallback = "") {
  const d = ts ? new Date(Number(ts)) : isoFallback ? new Date(isoFallback) : null;
  if (!d || Number.isNaN(d.getTime())) return "—";
  try {
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short"
    });
  } catch {
    return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  }
}

export function buildHistoryQueryString(filters = historyState.filters, cursor = "", limit = PAGE_LIMIT) {
  const params = new URLSearchParams();
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.channel && filters.channel !== "all") params.set("channel", filters.channel);
  if (filters.locationId && filters.locationId !== "all") params.set("locationId", filters.locationId);
  if (filters.type && filters.type !== "all") params.set("type", filters.type);
  if (filters.range && filters.range !== "all") params.set("since", filters.range);
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export function populateHistoryLocationFilter() {
  if (typeof document === "undefined") return;
  const select = document.getElementById("history-filter-location");
  if (!select) return;

  const currentVal = historyState.filters.locationId || "all";
  const facilities = Array.isArray(state.currentFacilities) ? state.currentFacilities : [];
  const sorted = [...facilities].sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));

  const optionsHtml = [
    `<option value="all">Location: All Locations</option>`,
    ...sorted.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name || f.id)}</option>`)
  ].join("");

  select.innerHTML = optionsHtml;
  select.value = sorted.some((f) => f.id === currentVal) ? currentVal : "all";
}

/** The server's reason when nobody's phone could get an alert. It is sent once a phone works again. */
const WAITING_REASON = "Waiting for a phone";
const isWaiting = (ch) => ch.status === "suppressed" && ch.reason === WAITING_REASON;

function renderChannelPill(ch) {
  const shortName = formatChannelShort(ch.channel);
  if (ch.status === "sent") {
    return `<span class="history-badge history-badge-sent"><span class="history-dot"></span>${escapeHtml(shortName)} Sent</span>`;
  }
  if (ch.status === "failed") {
    return `<span class="history-badge history-badge-failed"><span class="history-dot"></span>${escapeHtml(shortName)} Failed</span>`;
  }
  return `<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${escapeHtml(shortName)} ${isWaiting(ch) ? "Waiting" : "Suppressed"}</span>`;
}

function renderOutcomeBadge(entry) {
  if (entry.type === "resolution" || entry.status === "resolved") {
    const label = entry.resolutionType === "cancelled" ? "Cancelled Early" : "Expired";
    return `<span class="history-badge history-badge-resolved"><span class="history-dot"></span>${label}</span>`;
  }
  if (entry.status === "sent") {
    return `<span class="history-badge history-badge-sent"><span class="history-dot"></span>All Sent</span>`;
  }
  if (entry.status === "partial") {
    return `<span class="history-badge history-badge-failed"><span class="history-dot"></span>Partial Failure</span>`;
  }
  if (entry.status === "failed") {
    return `<span class="history-badge history-badge-failed"><span class="history-dot"></span>Failed</span>`;
  }
  const label = entry.channels?.some(isWaiting) ? WAITING_REASON : "Suppressed (Mobile Tier Off)";
  return `<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${label}</span>`;
}

export function renderSeverityTag(severity) {
  const tier = resolveAlertTier(severity);
  if (!tier) return "";
  return `<span class="history-severity-tag ${escapeHtml(tier.historyCls)}">${escapeHtml(tier.badge)}</span>`;
}

function renderExpandedDrawer(entry) {
  if (entry.type === "resolution") {
    const resLabel =
      entry.resolutionType === "cancelled" ? "Cancelled Early by Issuing Agency" : "Scheduled Expiration";
    const resolvedAt = formatHistoryTimestamp(entry.timestamp, entry.isoTimestamp);
    const expiresAt = entry.expiresAt ? formatHistoryTimestamp(Date.parse(entry.expiresAt), entry.expiresAt) : null;
    const areaText = entry.areaDesc ? escapeHtml(entry.areaDesc) : "Monitored Locations";

    return `
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Alert Resolution Details</div>
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-resolved"></span>
            <span class="history-channel-name">${escapeHtml(resLabel)}</span>
            <span class="history-channel-meta">Ended ${escapeHtml(resolvedAt)}${expiresAt ? ` · Scheduled exp: ${escapeHtml(expiresAt)}` : ""}</span>
          </div>
          <span class="history-status-code">${areaText}</span>
        </div>
      </div>
    `;
  }

  const channels = Array.isArray(entry.channels) ? entry.channels : [];
  if (channels.length === 0) {
    return `
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
        <div class="history-channel-line">
          <span class="history-channel-meta">No active channels recorded for this dispatch.</span>
        </div>
      </div>
    `;
  }

  const lines = channels
    .map((ch) => {
      const fullName = formatChannelFull(ch.channel);
      const durationStr = Number.isFinite(Number(ch.durationMs)) ? `${Math.round(Number(ch.durationMs))}ms` : null;

      if (ch.status === "sent") {
        return `
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-sent"></span>
            <span class="history-channel-name">${escapeHtml(fullName)}</span>
            <span class="history-channel-status-sent">Sent${durationStr ? ` in <span class="history-mono">${escapeHtml(durationStr)}</span>` : ""}</span>
          </div>
          <span class="history-status-code history-mono">200 OK</span>
        </div>
      `;
      }

      if (ch.status === "suppressed") {
        const waiting = isWaiting(ch);
        const reason = waiting
          ? "Sent once a phone is connected"
          : ch.reason || "Suppressed by active mobile alert profile (tier off)";
        return `
        <div class="history-channel-line history-channel-line-suppressed">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-suppressed"></span>
            <span class="history-channel-name">${escapeHtml(fullName)}</span>
            <span class="history-channel-status-suppressed">${waiting ? WAITING_REASON : "Suppressed"}</span>
            <span class="history-reason-chip history-mono">${escapeHtml(reason)}</span>
          </div>
          <span class="history-status-code history-status-code-suppressed history-mono">${waiting ? "WAITING" : "TIER OFF"}</span>
        </div>
      `;
      }

      const errSummary = ch.error || "Channel delivery failed";
      return `
      <div class="history-channel-line history-channel-line-failed">
        <div class="history-channel-line-left">
          <span class="history-dot history-dot-failed"></span>
          <span class="history-channel-name">${escapeHtml(fullName)}</span>
          <span class="history-channel-status-failed">Failed</span>
          <span class="history-error-chip history-mono">${escapeHtml(errSummary)}</span>
        </div>
        <span class="history-status-code history-status-code-failed history-mono">FAILED</span>
      </div>
    `;
    })
    .join("");

  return `
    <div class="history-drawer-inner">
      <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
      ${lines}
    </div>
  `;
}

export function renderNotificationHistory() {
  if (typeof document === "undefined") return;
  const tbody = document.getElementById("history-table-body");
  const summaryEl = document.getElementById("history-pagination-summary");
  const prevBtn = document.getElementById("btn-history-prev");
  const nextBtn = document.getElementById("btn-history-next");
  const refreshBtn = document.getElementById("btn-history-refresh");

  if (refreshBtn) {
    refreshBtn.disabled = historyState.loading;
    refreshBtn.textContent = historyState.loading ? "⏳ Loading..." : "↻ Refresh";
  }

  if (!tbody) return;

  if (historyState.loading && historyState.items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="history-empty-cell">Loading notification delivery history...</td></tr>`;
  } else if (historyState.error) {
    const errorObj = typeof historyState.error === "string" ? new Error(historyState.error) : historyState.error;
    renderInlineError(tbody, {
      title: "Failed to load delivery history",
      error: errorObj,
      variant: "tableRow",
      colspan: 5,
      onRetry: refreshNotificationHistory
    });
  } else if (historyState.items.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="history-empty-cell">
          No delivery or resolution records match the selected filters in the last ${historyState.retentionDays} days.
        </td>
      </tr>
    `;
  } else {
    const rowsHtml = historyState.items
      .map((entry) => {
        const isExpanded = historyState.expandedIds.has(entry.id);
        const safeId = escapeHtml(entry.id);
        const timeStr = formatHistoryTimestamp(entry.timestamp, entry.isoTimestamp);
        const locNames =
          Array.isArray(entry.locationNames) && entry.locationNames.length > 0
            ? entry.locationNames
            : Array.isArray(entry.locationIds) && entry.locationIds.length > 0
              ? entry.locationIds
              : [];
        const locLabel =
          locNames.length > 0
            ? locNames.length > 2
              ? `${locNames.slice(0, 2).join(", ")} +${locNames.length - 2}`
              : locNames.join(", ")
            : entry.isEnterpriseWide
              ? "All Monitored Locations"
              : entry.areaDesc || "—";

        const channelsHtml =
          entry.type === "resolution"
            ? `<span class="history-badge history-badge-resolved"><span class="history-dot"></span>Resolved</span>`
            : Array.isArray(entry.channels) && entry.channels.length > 0
              ? entry.channels.map(renderChannelPill).join("")
              : `<span class="history-badge history-badge-resolved"><span class="history-dot"></span>No Channels</span>`;

        const drawerId = `history-drawer-${safeId}`;
        const mainRow = `
        <tr class="history-data-row${isExpanded ? " expanded" : ""}" data-history-id="${safeId}">
          <td class="history-col-time" data-label="Timestamp">
            <button
              type="button"
              class="history-row-toggle"
              data-history-toggle="${safeId}"
              data-click-action="toggleHistoryRow"
              data-action-arg="${safeId}"
              aria-expanded="${isExpanded ? "true" : "false"}"
              aria-controls="${drawerId}"
            >
              <span class="history-chevron" aria-hidden="true">${isExpanded ? "▾" : "▸"}</span>
              <span class="history-mono">${escapeHtml(timeStr)}</span>
            </button>
          </td>
          <td class="history-col-event" data-label="Alert Event">
            <div class="history-event-cell">
              <span class="history-event-name">${escapeHtml(entry.event || "Hazard Alert")}</span>
              ${renderSeverityTag(entry.severity)}
            </div>
          </td>
          <td class="history-col-location" data-label="Location" title="${escapeHtml(locNames.join(", ") || locLabel)}">${escapeHtml(locLabel)}</td>
          <td class="history-col-channels" data-label="Channels">
            <div class="history-channel-pills">${channelsHtml}</div>
          </td>
          <td class="history-col-outcome" data-label="Outcome">${renderOutcomeBadge(entry)}</td>
        </tr>
      `;

        const drawerRow = isExpanded
          ? `<tr id="${drawerId}" class="history-drawer-row" data-history-drawer="${safeId}"><td colspan="5">${renderExpandedDrawer(entry)}</td></tr>`
          : "";

        return mainRow + drawerRow;
      })
      .join("");

    tbody.innerHTML = rowsHtml;
  }

  if (summaryEl) {
    if (historyState.total === 0) {
      summaryEl.innerHTML = `Showing <span class="history-mono">0</span> of <span class="history-mono">0</span> records (${historyState.retentionDays}-day retention)`;
    } else {
      const start = historyState.offset + 1;
      const end = Math.min(historyState.total, historyState.offset + historyState.items.length);
      summaryEl.innerHTML = `Showing <span class="history-mono">${start}-${end}</span> of <span class="history-mono">${historyState.total}</span> records (${historyState.retentionDays}-day retention)`;
    }
  }

  if (prevBtn) {
    prevBtn.disabled = historyState.loading || historyState.pageIndex <= 0;
  }
  if (nextBtn) {
    nextBtn.disabled = historyState.loading || !historyState.hasMore || !historyState.nextCursor;
  }
}

export async function loadNotificationHistory({ resetPage = false } = {}) {
  if (resetPage) {
    historyState.cursorStack = [""];
    historyState.pageIndex = 0;
    historyState.expandedIds.clear();
  }

  populateHistoryLocationFilter();

  historyState.loading = true;
  historyState.error = null;
  renderNotificationHistory();

  const cursor = historyState.cursorStack[historyState.pageIndex] || "";
  const qs = buildHistoryQueryString(historyState.filters, cursor, PAGE_LIMIT);

  try {
    const data = (await apiRequest(`/api/notifications/history?${qs}`)) || {};
    historyState.items = Array.isArray(data.items) ? data.items : [];
    historyState.total = Number(data.total || 0);
    historyState.limit = Number(data.limit || PAGE_LIMIT);
    historyState.offset = Number(data.offset || 0);
    historyState.nextCursor = data.nextCursor || null;
    historyState.hasMore = Boolean(data.hasMore);
    historyState.retentionDays = Number(data.retentionDays || 7);

    // Auto-expand first failed/partial row on first page load for immediate troubleshooting visibility
    if (resetPage && historyState.items.length > 0 && historyState.expandedIds.size === 0) {
      const firstFailed = historyState.items.find((e) => e.status === "partial" || e.status === "failed");
      if (firstFailed) {
        historyState.expandedIds.add(firstFailed.id);
      }
    }
  } catch (err) {
    historyState.error = err || new Error("Unable to fetch delivery history");
  } finally {
    historyState.loading = false;
    renderNotificationHistory();
  }
}

export function onHistoryFilterChange() {
  if (typeof document !== "undefined") {
    const statusEl = document.getElementById("history-filter-status");
    const channelEl = document.getElementById("history-filter-channel");
    const locationEl = document.getElementById("history-filter-location");
    const typeEl = document.getElementById("history-filter-type");
    const rangeEl = document.getElementById("history-filter-range");

    if (statusEl) historyState.filters.status = statusEl.value || "all";
    if (channelEl) historyState.filters.channel = channelEl.value || "all";
    if (locationEl) historyState.filters.locationId = locationEl.value || "all";
    if (typeEl) historyState.filters.type = typeEl.value || "all";
    if (rangeEl) historyState.filters.range = rangeEl.value || "7d";
  }
  return loadNotificationHistory({ resetPage: true });
}

export function refreshNotificationHistory() {
  return loadNotificationHistory({ resetPage: false });
}

export function toggleHistoryRow(id, triggerEl = null) {
  if (!id) return;
  const activeEl = typeof document !== "undefined" ? document.activeElement : null;
  const isTriggerToggleBtn = Boolean(
    triggerEl &&
      (triggerEl.classList?.contains?.("history-row-toggle") || triggerEl.getAttribute?.("data-history-toggle") === id)
  );
  const isActiveToggleBtn = Boolean(
    activeEl &&
      (activeEl.getAttribute?.("data-history-toggle") === id ||
        activeEl.dataset?.historyToggle === id ||
        activeEl.closest?.(".history-row-toggle")?.getAttribute?.("data-history-toggle") === id)
  );
  const shouldRestoreFocus = isTriggerToggleBtn || isActiveToggleBtn;

  if (historyState.expandedIds.has(id)) {
    historyState.expandedIds.delete(id);
  } else {
    historyState.expandedIds.add(id);
  }
  renderNotificationHistory();

  if (shouldRestoreFocus && typeof document !== "undefined") {
    const tbody = document.getElementById("history-table-body");
    const escapedId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(id)
        : String(id).replace(/["\\]/g, "\\$&");
    const selector = `button.history-row-toggle[data-history-toggle="${escapedId}"]`;
    const nextBtn = tbody?.querySelector?.(selector) || document.querySelector?.(selector);
    nextBtn?.focus?.();
  }
}

export function historyNextPage() {
  if (!historyState.hasMore || !historyState.nextCursor || historyState.loading) return;
  historyState.pageIndex += 1;
  historyState.cursorStack[historyState.pageIndex] = historyState.nextCursor;
  return loadNotificationHistory({ resetPage: false });
}

export function historyPrevPage() {
  if (historyState.pageIndex <= 0 || historyState.loading) return;
  historyState.pageIndex -= 1;
  return loadNotificationHistory({ resetPage: false });
}

if (typeof window !== "undefined") {
  window.onHistoryFilterChange = onHistoryFilterChange;
  window.refreshNotificationHistory = refreshNotificationHistory;
  window.toggleHistoryRow = toggleHistoryRow;
  window.historyNextPage = historyNextPage;
  window.historyPrevPage = historyPrevPage;
}
