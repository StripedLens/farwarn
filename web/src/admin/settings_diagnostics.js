// web/src/admin/settings_diagnostics.js
// Shared inline Passed / Failed / Testing diagnostic strip for the 4-Screen Settings cards.

import { escapeHtml } from "../core/utils.js";

const PASS_ICON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
const FAIL_ICON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
const SPIN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;

export function formatCheckedAgo(isoTimestamp, now = Date.now()) {
  if (!isoTimestamp) return "";
  const ts = typeof isoTimestamp === "number" ? isoTimestamp : Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.round((now - ts) / 1000));
  if (diffSec < 45) return "Checked just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `Checked ${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `Checked ${diffHr}h ago`;
  return `Checked ${Math.round(diffHr / 24)}d ago`;
}

/**
 * Renders the persistent inline Passed / Failed / Testing diagnostic strip inside a Settings card.
 */
export function renderTestDiagnosticStrip(result, options = {}) {
  const { isTesting = false, configureAction = "", configureArg = "", configureLabel = "Configure" } = options;

  if (isTesting) {
    return `
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${SPIN_ICON}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing…</span>
          <span class="s4-test-strip-sep">·</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;
  }

  if (!result || typeof result !== "object") return "";

  const passed = Boolean(result.success);
  const latencyText = Number.isFinite(Number(result.latencyMs))
    ? `${Math.max(0, Math.round(Number(result.latencyMs)))} ms`
    : "";
  const messageText = String(result.message || result.error || (passed ? "Connection verified." : "Test failed."));
  const checkedText = formatCheckedAgo(result.checkedAt);

  const metaParts = [];
  if (latencyText) metaParts.push(`<span class="s4-test-strip-latency">${escapeHtml(latencyText)}</span>`);
  metaParts.push(`<span class="s4-test-strip-msg">${escapeHtml(messageText)}</span>`);
  if (checkedText) metaParts.push(`<span class="s4-test-strip-time">${escapeHtml(checkedText)}</span>`);

  const recoveryBtn =
    !passed && configureAction && configureArg
      ? `<button type="button" class="s4-test-strip-action" data-click-action="${escapeHtml(configureAction)}" data-action-arg="${escapeHtml(configureArg)}">${escapeHtml(configureLabel)}</button>`
      : "";

  return `
    <div class="s4-test-strip ${passed ? "is-pass" : "is-fail"}" role="${passed ? "status" : "alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${passed ? PASS_ICON : FAIL_ICON}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${passed ? "Passed" : "Failed"}</span>
        <span class="s4-test-strip-sep">·</span>
        ${metaParts.join(`<span class="s4-test-strip-sep">·</span>`)}
      </div>
      ${recoveryBtn}
    </div>
  `;
}
