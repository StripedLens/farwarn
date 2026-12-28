// web/src/core/theme.js
// Dual-theme controller supporting System (prefers-color-scheme), Dark (Mission Control),
// and Light (Daylight Field) modes with localStorage persistence and reactive listeners.

import { clearTokenCache } from "./theme-tokens.js";
import { renderIcon } from "./icons.js";

export const THEME_STORAGE_KEY = "farwarn_theme_mode";
export const VALID_THEME_MODES = Object.freeze(["system", "dark", "light"]);

const SUN_ICON_SVG = renderIcon("sun", { size: 16, strokeWidth: 2.2 });
const MOON_ICON_SVG = renderIcon("moon", { size: 16, strokeWidth: 2.2 });
const SYSTEM_ICON_SVG = renderIcon("monitor", { size: 16, strokeWidth: 2.2 });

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
