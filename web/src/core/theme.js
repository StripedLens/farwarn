// web/src/core/theme.js
// Dual-theme controller supporting System (prefers-color-scheme), Dark (Mission Control),
// and Light (Daylight Field) modes with localStorage persistence and reactive listeners.

import { clearTokenCache } from "./theme-tokens.js";

export const THEME_STORAGE_KEY = "farwarn_theme_mode";
export const VALID_THEME_MODES = Object.freeze(["system", "dark", "light"]);

const SUN_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
const MOON_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
const SYSTEM_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`;

const listeners = new Set();
let initialized = false;
let mediaQueryList = null;
let mediaChangeHandler = null;
let outsideClickHandler = null;
let keydownHandler = null;

function normalizeThemeMode(mode) {
  const cleaned = String(mode || "")
    .trim()
    .toLowerCase();
  return VALID_THEME_MODES.includes(cleaned) ? cleaned : "system";
}

function getSystemPrefersLight() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return Boolean(window.matchMedia("(prefers-color-scheme: light)").matches);
  } catch {
    return false;
  }
}

export function getThemeMode() {
  if (typeof localStorage === "undefined") return "system";
  try {
    return normalizeThemeMode(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

export function getEffectiveTheme(mode = getThemeMode()) {
  const normalized = normalizeThemeMode(mode);
  if (normalized === "light") return "light";
  if (normalized === "dark") return "dark";
  return getSystemPrefersLight() ? "light" : "dark";
}

function syncThemeToggleUi(mode, effectiveTheme) {
  if (typeof document === "undefined") return;

  const btn = document.getElementById("btn-theme-toggle");
  if (btn) {
    const iconSvg =
      mode === "system"
        ? effectiveTheme === "light"
          ? SUN_ICON_SVG
          : SYSTEM_ICON_SVG
        : mode === "light"
          ? SUN_ICON_SVG
          : MOON_ICON_SVG;
    const modeLabel =
      mode === "system"
        ? `System (${effectiveTheme === "light" ? "Light" : "Dark"})`
        : mode === "light"
          ? "Daylight Field (Light)"
          : "Mission Control (Dark)";
    btn.innerHTML = iconSvg;
    btn.title = `Theme: ${modeLabel}`;
    btn.setAttribute("aria-label", `Change theme (current: ${modeLabel})`);
    btn.dataset.themeMode = mode;
    btn.dataset.effectiveTheme = effectiveTheme;
  }

  const menu = document.getElementById("theme-selector-menu");
  if (menu && typeof menu.querySelectorAll === "function") {
    menu.querySelectorAll("[data-theme-option]").forEach((opt) => {
      const isSelected = opt.dataset.themeOption === mode;
      opt.classList.toggle("active", isSelected);
      opt.setAttribute("aria-checked", isSelected ? "true" : "false");
    });
  }
}

function notifyThemeListeners(effectiveTheme, mode) {
  for (const listener of listeners) {
    try {
      listener(effectiveTheme, mode);
    } catch (err) {
      console.error("[Theme] Listener error:", err);
    }
  }
}

export function applyTheme(mode = getThemeMode()) {
  const normalized = normalizeThemeMode(mode);
  const effectiveTheme = getEffectiveTheme(normalized);

  if (typeof document !== "undefined" && document.documentElement) {
    if (normalized === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", normalized);
    }
    document.documentElement.style.colorScheme = effectiveTheme;
  }
  // Canvas and inline-SVG colors read through getCssToken() must re-resolve for the new theme.
  clearTokenCache();

  syncThemeToggleUi(normalized, effectiveTheme);
  return effectiveTheme;
}

export function closeThemeMenu() {
  if (typeof document === "undefined") return;
  const menu = document.getElementById("theme-selector-menu");
  const btn = document.getElementById("btn-theme-toggle");
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute("aria-expanded", "false");
}

export function toggleThemeMenu(event) {
  if (event && typeof event.stopPropagation === "function") {
    event.stopPropagation();
  }
  if (typeof document === "undefined") return;
  const menu = document.getElementById("theme-selector-menu");
  const btn = document.getElementById("btn-theme-toggle");
  if (!menu || !btn) return;
  const nextHidden = !menu.hidden;
  menu.hidden = nextHidden;
  btn.setAttribute("aria-expanded", nextHidden ? "false" : "true");
}

export function setThemeMode(mode) {
  const normalized = normalizeThemeMode(mode);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
  const effectiveTheme = applyTheme(normalized);
  closeThemeMenu();
  notifyThemeListeners(effectiveTheme, normalized);
  return effectiveTheme;
}

export function onThemeChange(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function initTheme() {
  const mode = getThemeMode();
  const effectiveTheme = applyTheme(mode);

  if (!initialized && typeof window !== "undefined") {
    initialized = true;

    if (typeof window.matchMedia === "function") {
      try {
        mediaQueryList = window.matchMedia("(prefers-color-scheme: light)");
        mediaChangeHandler = () => {
          const currentMode = getThemeMode();
          if (currentMode === "system") {
            const nextEffective = applyTheme("system");
            notifyThemeListeners(nextEffective, "system");
          }
        };
        if (typeof mediaQueryList.addEventListener === "function") {
          mediaQueryList.addEventListener("change", mediaChangeHandler);
        } else if (typeof mediaQueryList.addListener === "function") {
          mediaQueryList.addListener(mediaChangeHandler);
        }
      } catch {
        // Ignore matchMedia errors in minimal environments
      }
    }

    if (typeof document !== "undefined") {
      outsideClickHandler = (event) => {
        const wrap = document.getElementById("theme-selector-wrap");
        const menu = document.getElementById("theme-selector-menu");
        if (!menu || menu.hidden) return;
        if (wrap && typeof wrap.contains === "function" && wrap.contains(event.target)) return;
        closeThemeMenu();
      };
      keydownHandler = (event) => {
        if (event.key === "Escape") {
          closeThemeMenu();
        }
      };
      document.addEventListener("click", outsideClickHandler);
      document.addEventListener("keydown", keydownHandler);
    }
  }

  return effectiveTheme;
}

export function _resetThemeControllerForTests() {
  if (mediaQueryList && mediaChangeHandler) {
    if (typeof mediaQueryList.removeEventListener === "function") {
      mediaQueryList.removeEventListener("change", mediaChangeHandler);
    } else if (typeof mediaQueryList.removeListener === "function") {
      mediaQueryList.removeListener(mediaChangeHandler);
    }
  }
  if (typeof document !== "undefined") {
    if (outsideClickHandler) document.removeEventListener("click", outsideClickHandler);
    if (keydownHandler) document.removeEventListener("keydown", keydownHandler);
  }
  mediaQueryList = null;
  mediaChangeHandler = null;
  outsideClickHandler = null;
  keydownHandler = null;
  listeners.clear();
  initialized = false;
}
