// web/src/core/theme-tokens.js
// Shared CSS custom-property reader backed by :root design tokens with canonical JSON fallbacks.

import designTokens from "../../../shared/design-tokens.json" with { type: "json" };

const DARK_COLORS = designTokens?.colors?.dark || {};
const OVERLAY_COLORS = designTokens?.colors?.overlays || {};

const FALLBACK_BY_VAR = Object.create(null);
for (const entry of Object.values(DARK_COLORS)) {
  if (entry?.cssVar && entry?.value) {
    FALLBACK_BY_VAR[entry.cssVar] = entry.value;
  }
}
for (const entry of Object.values(OVERLAY_COLORS)) {
  if (entry?.cssVar && entry?.value) {
    FALLBACK_BY_VAR[entry.cssVar] = entry.value;
  }
}

const tokenCache = new Map();

/**
 * Clears the cached computed CSS variable map.
 */
export function clearTokenCache() {
  tokenCache.clear();
}

/**
 * Reads a CSS custom property from :root with canonical design-tokens.json fallback.
 *
 * @param {string} cssVar - CSS variable name (e.g. "--accent-blue").
 * @param {string} [fallback=""] - Optional fallback if not defined in :root or design-tokens.json.
 * @returns {string}
 */
export function getCssToken(cssVar, fallback = "") {
  const name = String(cssVar || "").trim();
  if (!name) return fallback;

  if (tokenCache.has(name)) {
    return tokenCache.get(name);
  }

  let resolved = "";
  if (typeof globalThis.document !== "undefined" && typeof globalThis.getComputedStyle === "function") {
    const root = globalThis.document.documentElement;
    if (root) {
      try {
        resolved = globalThis.getComputedStyle(root).getPropertyValue(name).trim();
      } catch {
        resolved = "";
      }
    }
  }

  const value = resolved || FALLBACK_BY_VAR[name] || fallback;
  if (value) {
    tokenCache.set(name, value);
  }
  return value;
}

/**
 * Replaces `var(--token)` references with canonical design-tokens.json values.
 * Required for HTML that leaves the page (e.g. emails), where CSS variables are undefined.
 *
 * @param {string} html
 * @returns {string}
 */
export function inlineCanonicalCssTokens(html) {
  return String(html ?? "").replace(/var\((--[a-z0-9-]+)\)/gi, (ref, name) => FALLBACK_BY_VAR[name] || ref);
}

/**
 * Reads a semantic color token by its canonical shared/design-tokens.json key.
 *
 * @param {string} tokenKey - e.g. "accentBlue", "alertRed", "textMuted".
 * @returns {string}
 */
export function getThemeColor(tokenKey) {
  const entry = DARK_COLORS[tokenKey] || OVERLAY_COLORS[tokenKey];
  if (!entry) return "";
  return getCssToken(entry.cssVar, entry.value);
}
