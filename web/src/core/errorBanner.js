// web/src/core/errorBanner.js
// Reusable dark-theme inline error banner and retry control for Mission Control views.

import { escapeHtml } from "./utils.js";
import { formatApiError } from "./api.js";
import { uiIcon } from "./hazard_icons.js";

/**
 * Render a sanitized inline error message with a Retry button (and Sign In button on 401).
 *
 * Variants:
 * - "block"    : Full inline error card/banner for panels (#alert-list, #groups-tree-container, #view-settings)
 * - "tableRow" : Table row <tr><td colspan="N"> matching the facilities table retry pattern
 * - "compact"  : Compact single-line error with retry button for status bars (#feed-status-bar)
 */
export function renderInlineError(
  target,
  {
    title = "Unable to load data",
    error = null,
    message = "",
    variant = "block",
    colspan = 5,
    retryLabel = "Retry",
    onRetry = null
  } = {}
) {
  if (!target || typeof document === "undefined") return null;

  const resolvedMessage = message || formatApiError(error, title);
  const isAuthError = Boolean(error?.isAuthError || error?.status === 401);
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(resolvedMessage);
  const safeRetryLabel = escapeHtml(retryLabel);
  const retryButtonHtml = `${uiIcon("refresh", 13)} <span>${safeRetryLabel}</span>`;
  const retryingButtonHtml = `${uiIcon("clock", 13)} <span>Retrying...</span>`;
  const signInButtonContent = `${uiIcon("key", 13)} <span>Sign In</span>`;

  const attachRetryHandler = (btn) => {
    if (!btn || typeof onRetry !== "function") return;
    btn.addEventListener("click", (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      btn.disabled = true;
      btn.innerHTML = retryingButtonHtml;
      Promise.resolve(onRetry()).finally(() => {
        if (btn.isConnected) {
          btn.disabled = false;
          btn.innerHTML = retryButtonHtml;
        }
      });
    });
  };

  const attachSignInHandler = (btn) => {
    if (!btn) return;
    btn.addEventListener("click", (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      if (typeof window !== "undefined" && typeof window.showLoginModal === "function") {
        window.showLoginModal(resolvedMessage);
      }
    });
  };

  if (variant === "tableRow") {
    const tr = document.createElement("tr");
    tr.className = "api-inline-error-row";
    tr.innerHTML = `
      <td colspan="${Number(colspan) || 5}" class="api-inline-error-cell" role="alert">
        <span class="api-inline-error-icon" aria-hidden="true">${uiIcon("alert", 15)}</span>
        <span class="api-inline-error-text">${safeTitle}: ${safeMessage}</span>
        ${typeof onRetry === "function" ? `<button type="button" class="btn-secondary api-inline-retry-btn" style="margin-left: 8px; font-size: var(--font-size-xs);">${retryButtonHtml}</button>` : ""}
        ${isAuthError ? `<button type="button" class="btn-primary api-inline-signin-btn" style="margin-left: 6px; font-size: var(--font-size-xs); padding: 3px 10px;">${signInButtonContent}</button>` : ""}
      </td>
    `;
    target.innerHTML = "";
    target.appendChild(tr);
    attachRetryHandler(tr.querySelector(".api-inline-retry-btn"));
    attachSignInHandler(tr.querySelector(".api-inline-signin-btn"));
    return tr;
  }

  if (variant === "compact") {
    const wrap = document.createElement("span");
    wrap.className = "api-inline-error-compact";
    if (typeof wrap.setAttribute === "function") wrap.setAttribute("role", "alert");
    wrap.innerHTML = `
      <span class="api-inline-error-icon" aria-hidden="true">${uiIcon("alert", 14)}</span>
      <span class="api-inline-error-text">${safeTitle}: ${safeMessage}</span>
      ${typeof onRetry === "function" ? `<button type="button" class="btn-secondary api-inline-retry-btn" style="margin-left: 8px; font-size: var(--font-size-xs); padding: 2px 8px;">${retryButtonHtml}</button>` : ""}
      ${isAuthError ? `<button type="button" class="btn-primary api-inline-signin-btn" style="margin-left: 6px; font-size: var(--font-size-xs); padding: 2px 8px;">${signInButtonContent}</button>` : ""}
    `;
    target.innerHTML = "";
    if (typeof target.appendChild === "function") target.appendChild(wrap);
    if (typeof wrap.querySelector === "function") {
      attachRetryHandler(wrap.querySelector(".api-inline-retry-btn"));
      attachSignInHandler(wrap.querySelector(".api-inline-signin-btn"));
    }
    return wrap;
  }

  const banner = document.createElement("div");
  banner.className = "api-inline-error";
  if (typeof banner.setAttribute === "function") banner.setAttribute("role", "alert");
  banner.innerHTML = `
    <div class="api-inline-error-body">
      <span class="api-inline-error-icon" aria-hidden="true">${uiIcon("alert", 16)}</span>
      <div class="api-inline-error-copy">
        <div class="api-inline-error-title">${safeTitle}</div>
        <div class="api-inline-error-message">${safeMessage}</div>
      </div>
    </div>
    <div class="api-inline-error-actions">
      ${typeof onRetry === "function" ? `<button type="button" class="btn-secondary api-inline-retry-btn" style="font-size: var(--font-size-xs);">${retryButtonHtml}</button>` : ""}
      ${isAuthError ? `<button type="button" class="btn-primary api-inline-signin-btn" style="font-size: var(--font-size-xs); padding: 4px 10px;">${signInButtonContent}</button>` : ""}
    </div>
  `;
  target.innerHTML = "";
  if (typeof target.appendChild === "function") target.appendChild(banner);
  if (typeof banner.querySelector === "function") {
    attachRetryHandler(banner.querySelector(".api-inline-retry-btn"));
    attachSignInHandler(banner.querySelector(".api-inline-signin-btn"));
  }
  return banner;
}
