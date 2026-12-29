// web/src/admin/settings_feeds.js
// Screen 3: Feed Endpoints (Admin-only) — Manages strictly the 10 cron-ingested alerting feeds.
// Map-only layers (rivers, ndbc, tides, iem, flights, thermalHotspots) are excluded by design.

import { escapeHtml } from "../core/utils.js";
import { getFieldErrorAttrs, renderFieldErrorHtml } from "../core/formValidation.js";
import { feedIconName, hazardIcon } from "../core/hazard_icons.js";
import { feedHelpDetails, renderHelpTrigger, renderSubPages } from "./settings_alerts.js";
import { renderTestDiagnosticStrip } from "./settings_diagnostics.js";

function renderSecretBadge(secretObj) {
  if (!secretObj?.configured) return `<span class="s4-warn-pill">Not configured</span>`;
  return secretObj.source === "env"
    ? `<span class="s4-ok-pill">Configured via environment</span>`
    : `<span class="s4-ok-pill">Saved (••••••••)</span>`;
}

export function renderFeedsScreen({
  systemFeeds,
  catalog,
  expandedFeedConfigId = null,
  liveFeedStatus = null,
  testResults = {},
  testingKeys = new Set(),
  pendingMutations = new Set(),
  fieldErrors = {},
  subPage = null
}) {
  const feedsState = systemFeeds?.feeds || {};
  const isForcePollingAll = Boolean(testingKeys?.has?.("feed:poll_all"));
  const forcePollResult = testResults?.["feed:poll_all"] || null;
  const forcePollStrip = renderTestDiagnosticStrip(forcePollResult, {
    isTesting: isForcePollingAll
  });
  const isSavingAirNow = Boolean(pendingMutations?.has?.("save:feed:airnow.apiKey"));
  const isClearingAirNow = Boolean(pendingMutations?.has?.("clear:feed:airnow.apiKey"));
  const isAirNowBusy = isSavingAirNow || isClearingAirNow;

  const renderFeed = (feed) => {
    const enabled = feedsState[feed.id]?.enabled !== false;
    const isExpanded = expandedFeedConfigId === feed.id;
    const runtime = liveFeedStatus?.[feed.id];
    const needsAirNowKey = enabled && feed.id === "airnow" && !systemFeeds?.airnow?.apiKey?.configured;
    const hasRuntimeErr = enabled && runtime && runtime.ok === false;

    let status = enabled ? "Active" : "Disabled";
    let statusCls = enabled ? "ok" : "off";
    if (needsAirNowKey) {
      status = "Needs Config";
      statusCls = "warn";
    } else if (hasRuntimeErr) {
      const mins = typeof runtime.unreachableMins === "number" ? ` (${runtime.unreachableMins}m ago)` : "";
      status = `Error · ${runtime.error ? String(runtime.error).slice(0, 28) : "Upstream"}${mins}`;
      statusCls = "error";
    } else if (enabled && runtime?.lastCheck) {
      const diffMin = Math.max(1, Math.round((Date.now() - Number(runtime.lastCheck)) / 60000));
      status = `Active · ${diffMin}m ago`;
    }

    const cardClasses = [
      "s4-endpoint-card",
      !enabled ? "is-off" : "",
      needsAirNowKey ? "is-needs-config" : "",
      isExpanded ? "is-expanded" : ""
    ]
      .filter(Boolean)
      .join(" ");

    const airnowConfigured = Boolean(systemFeeds?.airnow?.apiKey?.configured);

    const configDrawer = isExpanded
      ? `
      <div class="s4-endpoint-drawer">
        ${
          feed.id === "nws"
            ? `
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${escapeHtml(systemFeeds?.nws?.contactEmail || "")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${systemFeeds?.nws?.envContactEmailConfigured ? `<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>` : ""}
        `
            : ""
        }
        ${
          feed.id === "airnow"
            ? `
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${renderSecretBadge(systemFeeds?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono ${fieldErrors["s4-secret-airnow"] ? "field-invalid" : ""}" ${getFieldErrorAttrs("s4-secret-airnow", fieldErrors["s4-secret-airnow"])} placeholder="${airnowConfigured ? "Paste new API key to replace…" : "Enter AirNow API Key (write-only)…"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${isAirNowBusy ? "disabled" : ""}>${isSavingAirNow ? "Saving…" : airnowConfigured ? "Replace" : "Save Key"}</button>
              ${airnowConfigured ? `<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${isAirNowBusy ? "disabled" : ""}>${isClearingAirNow ? "Clearing…" : "Clear"}</button>` : ""}
            </div>
            ${renderFieldErrorHtml("s4-secret-airnow", fieldErrors["s4-secret-airnow"])}
          </div>
        `
            : ""
        }
        ${
          feed.id === "ipaws"
            ? `
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${escapeHtml(systemFeeds?.ipaws?.feedUrl || "")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${systemFeeds?.ipaws?.includeOpenFema !== false ? "checked" : ""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `
            : ""
        }
        ${!feed.requiresAdminConfig ? `<div class="s4-muted-note">No credentials required. Public endpoint polled every ${feed.cadenceMinutes} minutes.</div>` : ""}
      </div>
    `
      : "";

    const inlineAirNowPrompt =
      !isExpanded && needsAirNowKey
        ? `
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono ${fieldErrors["s4-secret-airnow-inline"] ? "field-invalid" : ""}" ${getFieldErrorAttrs("s4-secret-airnow-inline", fieldErrors["s4-secret-airnow-inline"])} placeholder="Enter AirNow API Key (write-only)…" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${isAirNowBusy ? "disabled" : ""}>${isSavingAirNow ? "Saving…" : "Save Key"}</button>
        </div>
        ${renderFieldErrorHtml("s4-secret-airnow-inline", fieldErrors["s4-secret-airnow-inline"])}
      `
        : "";

    const testKey = `feed:${feed.id}`;
    const isTesting = Boolean(testingKeys?.has?.(testKey));
    const testResult = testResults?.[testKey] || null;
    const diagnosticStrip = renderTestDiagnosticStrip(testResult, {
      isTesting,
      configureAction: feed.requiresAdminConfig ? "s4ToggleAdminFeedConfig" : "",
      configureArg: feed.id,
      configureLabel: "Configure"
    });

    return `
      <article class="${cardClasses}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${escapeHtml(feed.label)}">
              <input type="checkbox" aria-label="Enable ${escapeHtml(feed.label)} feed" ${enabled ? "checked" : ""} data-change-action="s4ToggleAdminFeed" data-action-arg="${feed.id}">
              <span class="switch-slider"></span>
            </label>
            ${hazardIcon(feedIconName(feed.id), 18)}
            <span class="s4-feed-name">${escapeHtml(feed.label)}</span>
            ${renderHelpTrigger({
              id: `admin-feed:${feed.id}`,
              title: feed.plainLabel || feed.label,
              description: feed.description || `${feed.label} server-polled feed.`,
              helpText: feedHelpDetails(feed)
            })}
            <span class="s4-status-pill ${statusCls}">${escapeHtml(status)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${feed.id}" ${isTesting ? "disabled" : ""}>${isTesting ? "Testing…" : "Test Connection"}</button>
            ${
              feed.requiresAdminConfig
                ? `<button type="button" class="s4-btn-secondary s4-btn-compact ${isExpanded ? "s4-btn-active" : ""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${feed.id}">${isExpanded ? "Configure ▴" : "Configure ▾"}</button>`
                : ""
            }
          </div>
        </div>
        ${diagnosticStrip}
        ${inlineAirNowPrompt}
        ${configDrawer}
      </article>
    `;
  };

  const rowsHtml = (catalog || []).map(renderFeed).join("");

  const feedsPage = `
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Feeds</h2>
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4ForcePollAllFeeds" ${isForcePollingAll ? "disabled" : ""}>${isForcePollingAll ? "Polling All Feeds…" : "Force Poll All Feeds"}</button>
        </div>
        <p class="s4-muted">
          Turning a feed off here stops it for everyone and marks it "Feed off" on their Alerts screen; their own rules are kept. Map-only layers (Rivers, NDBC, IEM, Flights) load in the browser when switched on.
        </p>
        ${forcePollStrip}
        <div class="s4-feed-list">${rowsHtml}</div>
      </div>
  `;

  const policyPage = `
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-inline-title">
            <h2>Feed Outage &amp; Stale Threshold</h2>
            ${renderHelpTrigger({
              id: "section:system-policy",
              title: "Feed Outage & Stale Threshold",
              description: "Sets how long a feed can go without a successful check before it is flagged as stale.",
              helpText:
                "Stale feed threshold defaults to 20 minutes. User registration policy is managed in the Users tab."
            })}
          </div>
        </div>
        <div class="s4-tier-grid s4-mt-md">
          <label class="s4-field s4-field-short">
            <span>Feed Outage / Stale Alert Threshold</span>
            <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="feedStaleThresholdMinutes">
              ${[5, 10, 15, 20, 30, 45, 60, 90, 120].map((m) => `<option value="${m}" ${Number(systemFeeds?.feedStaleThresholdMinutes ?? 20) === m ? "selected" : ""}>${m} minutes</option>`).join("")}
            </select>
          </label>
        </div>
        <p class="s4-muted s4-mt-sm">
          User registration and sign-in access policy are managed exclusively in the Users tab.
        </p>
        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="openExportSettingsModal">Export Config Snapshot</button>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4OpenUsersAccessPolicy">Manage Access Policy in Users &rarr;</button>
        </div>
      </div>
  `;

  return renderSubPages({ feeds: feedsPage, policy: policyPage }, subPage);
}
