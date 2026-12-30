// web/src/admin/settings_contacts.js
// Screen 2: Dispatch (User) — Pinned Always On Connected App + 4 Local OS Channels +
// registered devices table, Monitored Places display rollup, and 2-column grid of optional
// methods (Email, Telegram, WhatsApp, Signal) with per-level checkboxes and collapsed
// "Disabled by admin" state when unavailable.

import { ALERT_TIERS } from "../core/alert_tiers.js";
import { escapeHtml } from "../core/utils.js";
import { LEVEL_META, LEVEL_ORDER, renderHelpTrigger, renderSubPages } from "./settings_alerts.js";
import { renderTestDiagnosticStrip } from "./settings_diagnostics.js";

const METHODS = [
  { id: "email", label: "Email", placeholder: "you@company.com, ops@agency.gov" },
  { id: "telegram", label: "Telegram", placeholder: "-100123456789" },
  { id: "whatsapp", label: "WhatsApp", placeholder: "+15551234567" },
  { id: "signal", label: "Signal", placeholder: "+15559876543" }
];

const LOCAL_OS_CHANNELS = [
  { tier: "critical", text: `${ALERT_TIERS.critical.label} · Attention Tone` },
  { tier: "urgent", text: `${ALERT_TIERS.urgent.label} · Heads-Up` },
  { tier: "standard", text: `${ALERT_TIERS.standard.label} · Double Ping` },
  { tier: "subtle", text: `${ALERT_TIERS.subtle.label} · Silent Shade` }
];

const DEVICE_ICONS = Object.freeze({
  pencil: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  smartphone: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`,
  tune: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>`,
  desktop: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
  web: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`
});

function getPlatformIcon(platform) {
  const p = String(platform || "").toLowerCase();
  if (p.includes("win") || p.includes("mac") || p.includes("linux") || p.includes("desktop"))
    return DEVICE_ICONS.desktop;
  if (p.includes("web") || p.includes("browser") || p.includes("chrome")) return DEVICE_ICONS.web;
  return DEVICE_ICONS.smartphone;
}

function formatDeviceLastSeen(device) {
  const raw = device?.lastSeen || device?.updatedAt || device?.lastSeenIso;
  if (!raw) return device?.platform ? `${device.platform} · registered` : "Active session";
  const ts = typeof raw === "number" ? raw : Date.parse(raw);
  if (!Number.isFinite(ts)) return String(raw);
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return "Last seen just now";
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  return `Last seen ${Math.round(diffHr / 24)}d ago`;
}

export function renderContactsScreen({
  userContacts,
  dispatcherAvailability = {},
  isAdmin = false,
  displayRollup = true,
  testResults = {},
  testingKeys = new Set(),
  subPage = null
}) {
  const devices = Array.isArray(userContacts?.devices) ? userContacts.devices : [];
  const fcmReady = Boolean(dispatcherAvailability?.push?.configured);
  const renderContactStrip = (method) =>
    renderTestDiagnosticStrip(testResults?.[`contact:${method}`] || null, {
      isTesting: Boolean(testingKeys?.has?.(`contact:${method}`))
    });
  const isTestingContact = (method) => Boolean(testingKeys?.has?.(`contact:${method}`));

  const devicesHtml =
    devices.length > 0
      ? devices
          .map((d, i) => {
            const shown = d.name || d.deviceName || "Connected Device";
            const registered = [d.name ? d.deviceName : "", d.platform].filter(Boolean).join(" · ");
            return `
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${getPlatformIcon(d.platform)}</span>
            <div class="s4-device-text">
              <span class="s4-device-title">
                <strong class="s4-device-name">${escapeHtml(shown)}</strong>
                <button type="button" class="s4-device-rename" data-click-action="s4RenameDevice" data-action-arg="${i}" title="Rename" aria-label="Rename ${escapeHtml(shown)}">${DEVICE_ICONS.pencil}</button>
              </span>
              ${registered ? `<span class="s4-device-registered">${escapeHtml(registered)}</span>` : ""}
              <span class="s4-device-seen">${d.notReceiving ? "Open FarWarn on this phone to reconnect it" : escapeHtml(formatDeviceLastSeen(d))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${fcmReady && !d.notReceiving ? "ok" : "warn"}">${d.notReceiving ? "Not receiving" : fcmReady ? "Ready" : "Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `;
          })
          .join("")
      : `<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>`;

  const methodCardsHtml = METHODS.map((m) => {
    const avail = dispatcherAvailability?.[m.id] || { enabled: false, configured: false };
    const entry = userContacts?.[m.id] || { enabled: false, destination: "", levels: ["critical", "urgent"] };

    if (!avail.enabled) {
      return `
        <article class="s4-list-row is-off">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${escapeHtml(m.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${isAdmin ? `<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers" data-action-arg2="gateways">Configure in Dispatchers →</button>` : ""}
          </div>
        </article>
      `;
    }

    return `
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${escapeHtml(m.label)}</h3>
              <span class="s4-status-pill ${avail.configured ? "ok" : "warn"}">${avail.configured ? "Ready" : "Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${escapeHtml(m.label)} notifications">
              <input type="checkbox" aria-label="Enable ${escapeHtml(m.label)} notifications" ${entry.enabled ? "checked" : ""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${m.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${escapeHtml(m.label)} destination" placeholder="${escapeHtml(m.placeholder)}" value="${escapeHtml(entry.destination || "")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${m.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${LEVEL_ORDER.map((lvl) => {
              const checked = Array.isArray(entry.levels) && entry.levels.includes(lvl);
              return `
                <label class="s4-check">
                  <input type="checkbox" ${checked ? "checked" : ""} data-change-action="s4ToggleContactLevel" data-action-arg="${m.id}" data-action-arg2="${lvl}">
                  <span class="s4-level-dot s4-dot-${lvl}"></span>
                  ${LEVEL_META[lvl].label}
                </label>
              `;
            }).join("")}
          </div>
        </div>
        ${renderContactStrip(m.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${m.id}" ${isTestingContact(m.id) ? "disabled" : ""}>${isTestingContact(m.id) ? "Testing…" : "Send Test"}</button>
        </footer>
      </article>
    `;
  }).join("");

  const appPage = `
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${DEVICE_ICONS.smartphone}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App</h2>
                <span class="s4-always-on-pill">Always On</span>
                ${renderHelpTrigger({
                  id: "section:connected-app",
                  title: "Connected App",
                  description:
                    "Alerts matching your rules are always sent via Mobile Push to devices signed into your account.",
                  helpText:
                    "Use Device Notification Settings on your phone to customize sound and Do Not Disturb behavior."
                })}
              </div>
              <p class="s4-muted">Primary push delivery to your signed-in devices. Cannot be switched off.</p>
            </div>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-icon-text" data-click-action="s4SwitchTab" data-action-arg="alerts" data-action-arg2="levels">
            ${DEVICE_ICONS.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${LOCAL_OS_CHANNELS.map(
              (ch) => `<span class="s4-tier-pill s4-tier-pill-${ch.tier}">${escapeHtml(ch.text)}</span>`
            ).join("")}
          </div>
        </div>

        <div class="s4-device-table">${devicesHtml}</div>

        ${renderContactStrip("push")}

        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push" ${isTestingContact("push") ? "disabled" : ""}>${isTestingContact("push") ? "Testing…" : "Test Connected App"}</button>
        </div>
      </div>
  `;

  const placesPage = `
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h2>Monitored Places</h2>
              ${renderHelpTrigger({
                id: "section:monitored-places",
                title: "Monitored Places Display Rollup",
                description:
                  "Controls whether notifications summarize a fully impacted location group under one group name instead of listing every site individually.",
                helpText: "Display grouping only — every tracked location continues to be monitored."
              })}
            </div>
            <p class="s4-muted">Any impacted site triggers an alert. Manage your site hierarchy in the <strong>Locations</strong> tab; this toggle controls display grouping only.</p>
          </div>
          <label class="s4-check">
            <input type="checkbox" ${displayRollup !== false ? "checked" : ""} data-change-action="s4UpdateSimpleFieldChecked" data-action-arg="displayRollup">
            Collapse 100%-impacted groups into group name
          </label>
        </div>
      </div>

  `;

  const methodsPage = `
      <div class="s4-card">
        <div class="s4-inline-title">
          <h2>Other Contact Methods</h2>
          ${renderHelpTrigger({
            id: "section:external-contacts",
            title: "Other Contact Methods",
            description:
              "Forward matching location alerts to Email, Telegram, WhatsApp, or Signal based on the alert levels you choose.",
            helpText: "Each method must be enabled by an administrator in Dispatchers before you can activate it."
          })}
        </div>
        <p class="s4-muted">Optional. Also send matching alerts by email or messaging app.</p>
        <div class="s4-row-list">${methodCardsHtml}</div>
      </div>
  `;

  return renderSubPages({ app: appPage, places: placesPage, methods: methodsPage }, subPage);
}
