// web/src/admin/settings_dispatchers.js
// Screen 4: Dispatchers (Admin-only) — Pinned Always On FCM v1 core + 2-column grid of optional
// Email, Telegram, WhatsApp, Signal gateways with write-only secrets and Simulated Alert Drills.

import { escapeHtml } from "../core/utils.js";
import { getFieldErrorAttrs, renderFieldErrorHtml } from "../core/formValidation.js";
import { renderHelpTrigger, renderSubPages } from "./settings_alerts.js";
import { renderTestDiagnosticStrip } from "./settings_diagnostics.js";

const BELL_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;

function secretBadge(s) {
  if (!s?.configured) return `<span class="s4-warn-pill">Not configured</span>`;
  return s.source === "env"
    ? `<span class="s4-ok-pill">Configured via environment</span>`
    : `<span class="s4-ok-pill">Saved (••••••••)</span>`;
}

function secretSummaryText(label, s) {
  if (!s?.configured) return `<span class="s4-secret-status is-missing">${escapeHtml(label)}: Not configured</span>`;
  return s.source === "env"
    ? `<span class="s4-secret-status is-ok">${escapeHtml(label)}: Configured via environment</span>`
    : `<span class="s4-secret-status is-ok">${escapeHtml(label)}: Saved (••••••••)</span>`;
}

export function renderDispatchersScreen({
  systemDispatchers,
  expandedDispatcherId = null,
  testResults = {},
  testingKeys = new Set(),
  pendingMutations = new Set(),
  fieldErrors = {},
  subPage = null
}) {
  const d = systemDispatchers || {};
  const push = d.push || { configured: false, serviceAccount: {} };
  const email = d.email || { enabled: false, provider: "ses", configured: false };
  const tg = d.telegram || { enabled: false, configured: false };
  const wa = d.whatsapp || { enabled: false, configured: false };
  const sig = d.signal || { enabled: false, configured: false };
  const renderDispStrip = (id) =>
    renderTestDiagnosticStrip(testResults?.[`dispatcher:${id}`] || null, {
      isTesting: Boolean(testingKeys?.has?.(`dispatcher:${id}`)),
      configureAction: "s4ToggleDispatcherConfig",
      configureArg: id,
      configureLabel: "Configure"
    });
  const isTestingDisp = (id) => Boolean(testingKeys?.has?.(`dispatcher:${id}`));
  const isSavingSecret = (field) => Boolean(pendingMutations?.has?.(`save:dispatcher:${field}`));
  const isClearingSecret = (field) => Boolean(pendingMutations?.has?.(`clear:dispatcher:${field}`));
  const isSecretBusy = (field) => isSavingSecret(field) || isClearingSecret(field);

  const emailCredObj =
    email.provider === "ses"
      ? email.sesSecret
      : email.provider === "smtp"
        ? email.smtpPass
        : email[`${email.provider}Key`];

  const pushPage = `
      ${!push.configured ? `<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>` : ""}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${BELL_ICON}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App / Mobile Push</h2>
                <span class="s4-always-on-pill">Always On${push.configured ? " · Ready" : ""}</span>
                ${!push.configured ? `<span class="s4-status-pill warn">Needs Config</span>` : ""}
                ${renderHelpTrigger({
                  id: "dispatcher:push",
                  title: "Connected App / Mobile Push",
                  description:
                    "Delivers real-time location alerts directly to signed-in mobile devices using your write-only push service account credentials.",
                  helpText: "Credentials are stored write-only and never displayed again after saving."
                })}
              </div>
              <p class="s4-muted">Mobile Push service account credentials (write-only).</p>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="push" ${isTestingDisp("push") ? "disabled" : ""}>${isTestingDisp("push") ? "Testing…" : "Send Test"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact ${expandedDispatcherId === "push" ? "s4-btn-active" : ""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${expandedDispatcherId === "push" ? "Close" : "Configure"}</button>
          </div>
        </div>

        ${renderDispStrip("push")}

        <div class="s4-secret-inline-bar">
          ${secretSummaryText("Service Account JSON", push.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${push.serviceAccount?.configured ? "Replace" : "Add Key"}</button>
        </div>

        ${
          expandedDispatcherId === "push"
            ? `
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${secretBadge(push.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea ${fieldErrors["s4-secret-fcm"] ? "field-invalid" : ""}" ${getFieldErrorAttrs("s4-secret-fcm", fieldErrors["s4-secret-fcm"])}></textarea>
            ${renderFieldErrorHtml("s4-secret-fcm", fieldErrors["s4-secret-fcm"])}
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${isSecretBusy("push.serviceAccount") ? "disabled" : ""}>${isSavingSecret("push.serviceAccount") ? "Saving…" : "Save Key"}</button>
              ${push.serviceAccount?.configured ? `<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${isSecretBusy("push.serviceAccount") ? "disabled" : ""}>${isClearingSecret("push.serviceAccount") ? "Clearing…" : "Clear"}</button>` : ""}
            </div>
          </div>
        `
            : ""
        }
      </div>

  `;

  const gatewaysPage = `
      <div class="s4-card">
        <h2>Email &amp; Messaging Gateways</h2>
        <p class="s4-muted">Turn on a gateway here before anyone can choose it under Dispatch.</p>
        <div class="s4-row-list">
        <!-- Email Gateway -->
        <article class="s4-list-row ${!email.enabled ? "is-off" : ""}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h3>Email Gateway</h3>
                <span class="s4-status-pill ${email.enabled ? (email.configured ? "ok" : "warn") : "off"}">${email.enabled ? (email.configured ? "Ready" : "Needs Config") : "Disabled"}</span>
                ${renderHelpTrigger({
                  id: "dispatcher:email",
                  title: "Email Gateway",
                  description:
                    "Sends matching location alerts to user email addresses using your configured outbound email provider.",
                  helpText: "Supports SES, SMTP, Resend, SendGrid, and Postmark."
                })}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${email.enabled ? "checked" : ""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses", "smtp", "resend", "sendgrid", "postmark"].map((p) => `<option value="${p}" ${email.provider === p ? "selected" : ""}>${p.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${escapeHtml(email.from || "")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${secretSummaryText("Credentials", emailCredObj)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${emailCredObj?.configured ? "Replace" : "Set Key"}</button>
            </div>

            ${
              expandedDispatcherId === "email"
                ? `
              <div class="s4-endpoint-drawer">
                ${
                  email.provider === "ses"
                    ? `
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(
                        new Set([
                          ...(email.sesRegion ? [email.sesRegion] : []),
                          "us-east-1",
                          "us-east-2",
                          "us-west-2",
                          "ca-central-1",
                          "eu-west-1",
                          "eu-west-2",
                          "eu-central-1",
                          "ap-south-1",
                          "ap-southeast-1",
                          "ap-southeast-2",
                          "ap-northeast-1"
                        ])
                      )
                        .map(
                          (region) =>
                            `<option value="${escapeHtml(region)}" ${(email.sesRegion || "us-east-1") === region ? "selected" : ""}>${escapeHtml(region)}</option>`
                        )
                        .join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${secretBadge(email.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono ${fieldErrors["s4-secret-ses-key"] ? "field-invalid" : ""}" ${getFieldErrorAttrs("s4-secret-ses-key", fieldErrors["s4-secret-ses-key"])} placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono ${fieldErrors["s4-secret-ses-sec"] ? "field-invalid" : ""}" ${getFieldErrorAttrs("s4-secret-ses-sec", fieldErrors["s4-secret-ses-sec"])} placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${isSavingSecret("email.ses") ? "disabled" : ""}>${isSavingSecret("email.ses") ? "Saving…" : "Save SES"}</button>
                  </div>
                  ${renderFieldErrorHtml("s4-secret-ses-key", fieldErrors["s4-secret-ses-key"])}
                  ${
                    fieldErrors["s4-secret-ses-sec"] &&
                    fieldErrors["s4-secret-ses-sec"] !== fieldErrors["s4-secret-ses-key"]
                      ? renderFieldErrorHtml("s4-secret-ses-sec", fieldErrors["s4-secret-ses-sec"])
                      : fieldErrors["s4-secret-ses-sec"]
                        ? `<span id="s4-secret-ses-sec-error" class="sr-only" data-validation-managed="true">${escapeHtml(fieldErrors["s4-secret-ses-sec"])}</span>`
                        : ""
                  }
                `
                    : ""
                }
                ${
                  email.provider === "smtp"
                    ? `
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${escapeHtml(email.smtpHost || "")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${escapeHtml(email.smtpPort || 587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${escapeHtml(email.smtpUser || "")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${secretBadge(email.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono ${fieldErrors["s4-secret-smtp"] ? "field-invalid" : ""}" ${getFieldErrorAttrs("s4-secret-smtp", fieldErrors["s4-secret-smtp"])} placeholder="Replace password">${renderFieldErrorHtml("s4-secret-smtp", fieldErrors["s4-secret-smtp"])}</label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${isSecretBusy("email.smtpPass") ? "disabled" : ""}>${isSavingSecret("email.smtpPass") ? "Saving…" : "Save Key"}</button>
                  </div>
                `
                    : ""
                }
                ${
                  ["resend", "sendgrid", "postmark"].includes(email.provider)
                    ? `
                  <div class="s4-secret-row"><label for="s4-secret-${email.provider}">${email.provider.toUpperCase()} API Key</label>${secretBadge(email[`${email.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${email.provider}" aria-label="${email.provider.toUpperCase()} API Key" class="s4-input-mono ${fieldErrors[`s4-secret-${email.provider}`] ? "field-invalid" : ""}" ${getFieldErrorAttrs(`s4-secret-${email.provider}`, fieldErrors[`s4-secret-${email.provider}`])} placeholder="Paste new ${email.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${email.provider}Key" data-action-arg3="s4-secret-${email.provider}" ${isSecretBusy(`email.${email.provider}Key`) ? "disabled" : ""}>${isSavingSecret(`email.${email.provider}Key`) ? "Saving…" : "Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${email.provider}Key" ${isSecretBusy(`email.${email.provider}Key`) ? "disabled" : ""}>${isClearingSecret(`email.${email.provider}Key`) ? "Clearing…" : "Clear"}</button>
                  </div>
                  ${renderFieldErrorHtml(`s4-secret-${email.provider}`, fieldErrors[`s4-secret-${email.provider}`])}
                `
                    : ""
                }
              </div>
            `
                : ""
            }
          </div>

          ${renderDispStrip("email")}

          <footer class="s4-card-footer">
            <button type="button" class="s4-btn-secondary s4-btn-compact ${expandedDispatcherId === "email" ? "s4-btn-active" : ""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${expandedDispatcherId === "email" ? "Close" : "Configure"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="email" ${isTestingDisp("email") ? "disabled" : ""}>${isTestingDisp("email") ? "Testing…" : "Send Test"}</button>
          </footer>
        </article>

        ${[
          {
            id: "telegram",
            label: "Telegram Bot",
            credLabel: "Bot Token",
            obj: tg,
            secretField: "telegram.botToken",
            secretObj: tg.botToken,
            placeholder: "bot123456:ABC..."
          },
          {
            id: "whatsapp",
            label: "WhatsApp Cloud API",
            credLabel: "Cloud API Token",
            obj: wa,
            secretField: "whatsapp.accessToken",
            secretObj: wa.accessToken,
            placeholder: "Enter Meta Cloud API Token (write-only)…"
          },
          {
            id: "signal",
            label: "Signal REST Gateway",
            credLabel: "API Token",
            obj: sig,
            secretField: "signal.apiToken",
            secretObj: sig.apiToken,
            placeholder: "Bearer token (optional)"
          }
        ]
          .map(
            (g) => `
          <article class="s4-list-row ${!g.obj.enabled ? "is-off" : ""}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${escapeHtml(g.label)}</h3>
                  <span class="s4-status-pill ${g.obj.enabled ? (g.obj.configured ? "ok" : "warn") : "off"}">${g.obj.enabled ? (g.obj.configured ? "Ready" : "Needs Config") : "Disabled"}</span>
                  ${renderHelpTrigger({
                    id: `dispatcher:${g.id}`,
                    title: g.label,
                    description: `Enables outbound location alert delivery through ${g.label} when users opt in under Dispatch.`,
                    helpText: "Credentials are stored write-only."
                  })}
                </div>
                <label class="switch-toggle" title="Toggle ${escapeHtml(g.label)}">
                  <input type="checkbox" aria-label="Enable ${escapeHtml(g.label)}" ${g.obj.enabled ? "checked" : ""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${g.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${secretSummaryText(g.credLabel, g.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${g.id}">${g.secretObj?.configured ? "Replace" : "Set Key"}</button>
              </div>

              ${
                expandedDispatcherId === g.id
                  ? `
                <div class="s4-endpoint-drawer">
                  ${g.id === "whatsapp" ? `<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${escapeHtml(wa.phoneNumberId || "")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>` : ""}
                  ${
                    g.id === "signal"
                      ? `
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${escapeHtml(sig.apiUrl || "")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${escapeHtml(sig.senderNumber || "")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `
                      : ""
                  }
                  <div class="s4-secret-row"><label for="s4-secret-${g.id}">${escapeHtml(g.credLabel)}</label>${secretBadge(g.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${g.id}" aria-label="${escapeHtml(g.label)} ${escapeHtml(g.credLabel)}" class="s4-input-mono ${fieldErrors[`s4-secret-${g.id}`] ? "field-invalid" : ""}" ${getFieldErrorAttrs(`s4-secret-${g.id}`, fieldErrors[`s4-secret-${g.id}`])} placeholder="${escapeHtml(g.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${g.secretField}" data-action-arg3="s4-secret-${g.id}" ${isSecretBusy(g.secretField) ? "disabled" : ""}>${isSavingSecret(g.secretField) ? "Saving…" : "Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${g.secretField}" ${isSecretBusy(g.secretField) ? "disabled" : ""}>${isClearingSecret(g.secretField) ? "Clearing…" : "Clear"}</button>
                  </div>
                  ${renderFieldErrorHtml(`s4-secret-${g.id}`, fieldErrors[`s4-secret-${g.id}`])}
                </div>
              `
                  : ""
              }
            </div>

            ${renderDispStrip(g.id)}

            <footer class="s4-card-footer">
              <button type="button" class="s4-btn-secondary s4-btn-compact ${expandedDispatcherId === g.id ? "s4-btn-active" : ""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${g.id}">${expandedDispatcherId === g.id ? "Close" : "Configure"}</button>
              <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="${g.id}" ${isTestingDisp(g.id) ? "disabled" : ""}>${isTestingDisp(g.id) ? "Testing…" : "Send Test"}</button>
            </footer>
          </article>
        `
          )
          .join("")}
        </div>
      </div>
  `;

  const drillsPage = `
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h2>Simulated Alert Drills</h2>
              ${renderHelpTrigger({
                id: "section:simulated-drills",
                title: "Simulated Alert Drills",
                description:
                  "Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",
                helpText: "Simulated alerts do not represent real weather or public safety events."
              })}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
  `;

  return renderSubPages({ push: pushPage, gateways: gatewaysPage, drills: drillsPage }, subPage);
}
