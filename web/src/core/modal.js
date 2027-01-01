import { getCssToken } from "./theme-tokens.js";
import { uiIcon } from "./hazard_icons.js";
import { escapeHtml } from "./utils.js";
// web/src/core/modal.js
// Shared modal lifecycle controller (open, close, Escape, backdrop) and progress-modal state machine.

const modalRegistry = new Map();
const openerRegistry = new Map();
const openStack = [];
const inertOwners = new Set();
const popoverStack = [];
const popoverRegistry = new Map();
let activeMenuState = null;
let globalListenersBoundDoc = null;
let bodyScrollLocked = false;
let savedBodyOverflow = "";

const BASE_MODAL_Z_INDEX = 9990;
const MODAL_Z_INDEX_STEP = 10;
const SHARED_DIALOG_MIN_Z_INDEX = 10050;
const BACKGROUND_LANDMARK_SELECTOR = "header, main, footer";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "textarea:not([disabled])",
  "select:not([disabled])",
  "summary",
  '[tabindex]:not([tabindex="-1"])'
].join(", ");

function resolveModalEl(idOrEl) {
  if (typeof document === "undefined") return null;
  if (typeof idOrEl === "string") return document.getElementById(idOrEl);
  return idOrEl || null;
}

function setAttrSafely(el, name, value) {
  if (el && typeof el.setAttribute === "function") {
    el.setAttribute(name, value);
  }
}

function removeAttrSafely(el, name) {
  if (el && typeof el.removeAttribute === "function") {
    el.removeAttribute(name);
  }
}

export function setElementInert(el, isInert) {
  if (!el) return;
  const next = Boolean(isInert);
  try {
    el.inert = next;
  } catch (_) {}
  if (next) {
    setAttrSafely(el, "inert", "");
  } else {
    removeAttrSafely(el, "inert");
  }
}

function removeFromOpenStack(id) {
  const idx = openStack.indexOf(id);
  if (idx !== -1) openStack.splice(idx, 1);
}

function isElementVisible(el, boundaryEl = null) {
  if (!el) return false;
  if (el.hidden) return false;
  if (el.inert) return false;
  if (typeof el.getAttribute === "function") {
    if (el.getAttribute("aria-hidden") === "true") return false;
    if (el.getAttribute("inert") !== null) return false;
  }
  if (el.style && (el.style.display === "none" || el.style.visibility === "hidden")) return false;
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    try {
      const style = window.getComputedStyle(el);
      if (style && (style.display === "none" || style.visibility === "hidden")) return false;
    } catch (_) {}
  }
  let curr = el.parentElement || el.parentNode;
  while (curr && curr !== boundaryEl && curr !== document && curr !== document.body) {
    if (curr.hidden || curr.inert) return false;
    if (typeof curr.getAttribute === "function" && curr.getAttribute("inert") !== null) return false;
    if (curr.tagName === "DETAILS" && !curr.open && el.tagName !== "SUMMARY") return false;
    if (curr.style && (curr.style.display === "none" || curr.style.visibility === "hidden")) return false;
    curr = curr.parentElement || curr.parentNode;
  }
  return true;
}

export function getFocusableElements(container) {
  if (!container || typeof container.querySelectorAll !== "function") return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => isElementVisible(el, container));
}

function isNodeInDocument(node) {
  if (!node || typeof document === "undefined") return false;
  if (typeof document.contains === "function") {
    return document.contains(node);
  }
  return true;
}

function focusElementSafely(el) {
  if (!el || typeof el.focus !== "function") return false;
  try {
    el.focus();
    return true;
  } catch (_) {
    return false;
  }
}

function focusModalInitialElement(modalEl, initialFocus = null) {
  if (!modalEl) return;
  let target = null;

  if (typeof initialFocus === "function") {
    try {
      target = initialFocus(modalEl);
    } catch (_) {
      target = null;
    }
  } else if (typeof initialFocus === "string" && typeof modalEl.querySelector === "function") {
    target = modalEl.querySelector(initialFocus);
  } else if (initialFocus) {
    target = initialFocus;
  }

  if (target && isElementVisible(target, modalEl) && focusElementSafely(target)) {
    return;
  }

  const focusables = getFocusableElements(modalEl);
  if (focusables.length > 0 && focusElementSafely(focusables[0])) {
    return;
  }

  const fallbackTarget =
    (typeof modalEl.querySelector === "function" && modalEl.querySelector(".modal-box")) || modalEl;
  if (fallbackTarget) {
    if (
      typeof fallbackTarget.getAttribute === "function" &&
      fallbackTarget.getAttribute("tabindex") === null &&
      typeof fallbackTarget.setAttribute === "function"
    ) {
      fallbackTarget.setAttribute("tabindex", "-1");
    }
    focusElementSafely(fallbackTarget);
  }
}

export function trapFocusInContainer(container, event) {
  if (!container || !event || event.key !== "Tab") return false;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    focusModalInitialElement(container);
    return true;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = typeof document !== "undefined" ? document.activeElement : null;
  const isInside = Boolean(active && typeof container.contains === "function" && container.contains(active));

  if (event.shiftKey) {
    if (active === first || !isInside) {
      event.preventDefault();
      focusElementSafely(last);
      return true;
    }
  } else if (active === last || !isInside) {
    event.preventDefault();
    focusElementSafely(first);
    return true;
  }
  return false;
}

function syncBackgroundInert() {
  if (typeof document === "undefined") return;
  const topModal = openStack.length > 0 ? findTopmostVisibleModal() : null;
  const shouldInertBackground = Boolean(topModal) || inertOwners.size > 0;

  if (typeof document.querySelectorAll === "function") {
    const landmarks = document.querySelectorAll(BACKGROUND_LANDMARK_SELECTOR);
    for (const landmark of landmarks) {
      const containsTopModal = Boolean(
        topModal && typeof landmark.contains === "function" && landmark.contains(topModal)
      );
      setElementInert(landmark, shouldInertBackground && !containsTopModal);
    }
  }

  // Isolate lower stacked modals while keeping the topmost modal interactive
  for (const id of openStack) {
    const el = document.getElementById(id);
    if (!el) continue;
    setElementInert(el, Boolean(topModal && el !== topModal));
  }
}

export function setBackgroundInert(ownerId, isInert) {
  if (!ownerId) return;
  if (isInert) {
    inertOwners.add(ownerId);
  } else {
    inertOwners.delete(ownerId);
  }
  syncBackgroundInert();
}

function syncModalStackZIndices() {
  if (typeof document === "undefined") return;
  const standardTopZ = BASE_MODAL_Z_INDEX + openStack.length * MODAL_Z_INDEX_STEP;

  for (let i = 0; i < openStack.length; i++) {
    const id = openStack[i];
    const el = document.getElementById(id);
    if (!el?.style) continue;
    const config = modalRegistry.get(id);
    const isAlwaysOnTop = Boolean(
      config?.alwaysOnTop || id === "modal-shared-dialog" || el.classList?.contains("shared-dialog-overlay")
    );
    const zIndex = isAlwaysOnTop
      ? Math.max(SHARED_DIALOG_MIN_Z_INDEX, standardTopZ + 50 + i)
      : BASE_MODAL_Z_INDEX + i * MODAL_Z_INDEX_STEP;
    el.style.zIndex = String(zIndex);
  }
}

function syncBodyScrollLock() {
  if (typeof document === "undefined" || !document.body) return;
  const shouldLock = openStack.length > 0;
  if (shouldLock && !bodyScrollLocked) {
    savedBodyOverflow = document.body.style ? document.body.style.overflow || "" : "";
    if (document.body.style) document.body.style.overflow = "hidden";
    if (document.body.classList) document.body.classList.add("modal-open");
    bodyScrollLocked = true;
  } else if (!shouldLock && bodyScrollLocked) {
    if (document.body.style) document.body.style.overflow = savedBodyOverflow;
    if (document.body.classList) document.body.classList.remove("modal-open");
    bodyScrollLocked = false;
  }
}

export function getOpenModalStack() {
  return [...openStack];
}

export function isModalOpen(idOrEl) {
  const el = resolveModalEl(idOrEl);
  if (!el) return false;
  return el.style.display !== "none" && el.style.display !== "";
}

export function openModal(idOrEl, options = {}) {
  const el = resolveModalEl(idOrEl);
  if (!el) return null;

  initModalController();

  const id = el.id || `modal-${Date.now()}`;
  const wasOpen = isModalOpen(el);
  const activeEl = typeof document !== "undefined" ? document.activeElement : null;
  const activeIsInsideModal = Boolean(activeEl && typeof el.contains === "function" && el.contains(activeEl));

  if (!wasOpen || !openerRegistry.has(id)) {
    if (activeEl && !activeIsInsideModal && typeof activeEl.focus === "function") {
      openerRegistry.set(id, activeEl);
    }
  }

  const config = {
    closeOnEscape: options.closeOnEscape !== undefined ? Boolean(options.closeOnEscape) : true,
    closeOnBackdrop: options.closeOnBackdrop !== undefined ? Boolean(options.closeOnBackdrop) : true,
    onClose: typeof options.onClose === "function" ? options.onClose : null,
    onDismiss: typeof options.onDismiss === "function" ? options.onDismiss : null,
    alwaysOnTop: Boolean(options.alwaysOnTop)
  };

  modalRegistry.set(id, config);
  removeFromOpenStack(id);
  openStack.push(id);

  el.style.display = "flex";
  setAttrSafely(el, "aria-hidden", "false");
  setElementInert(el, false);

  syncModalStackZIndices();
  syncBodyScrollLock();
  syncBackgroundInert();

  if (options.autoFocus !== false) {
    focusModalInitialElement(el, options.initialFocus || null);
  }
  return el;
}

export function updateModalOptions(idOrEl, partialOptions = {}) {
  const el = resolveModalEl(idOrEl);
  if (!el?.id) return;
  const existing = modalRegistry.get(el.id) || {
    closeOnEscape: true,
    closeOnBackdrop: true,
    onClose: null,
    onDismiss: null,
    alwaysOnTop: false
  };
  modalRegistry.set(el.id, { ...existing, ...partialOptions });
  syncModalStackZIndices();
  syncBackgroundInert();
}

export function closeModal(idOrEl, { invokeOnClose = true, restoreFocus = true } = {}) {
  const el = resolveModalEl(idOrEl);
  if (!el) return false;

  const id = el.id;
  const config = id ? modalRegistry.get(id) : null;
  const opener = id ? openerRegistry.get(id) : null;
  if (id) {
    openerRegistry.delete(id);
  }

  el.style.display = "none";
  setAttrSafely(el, "aria-hidden", "true");
  setElementInert(el, false);
  if (el.style) {
    el.style.zIndex = "";
  }

  if (id) {
    removeFromOpenStack(id);
  }

  syncModalStackZIndices();
  syncBodyScrollLock();
  syncBackgroundInert();

  if (restoreFocus) {
    if (opener && isNodeInDocument(opener) && focusElementSafely(opener)) {
      // Focus restored to opener
    } else if (openStack.length > 0) {
      const nextTop = findTopmostVisibleModal();
      if (nextTop) {
        focusModalInitialElement(nextTop);
      }
    }
  }

  if (invokeOnClose && config && typeof config.onClose === "function") {
    try {
      config.onClose(el);
    } catch (err) {
      console.warn("Modal onClose callback error:", err);
    }
  }
  return true;
}

// ==========================================================================
// SHARED POPOVER & MENU KEYBOARD / ARIA HELPERS
// ==========================================================================

function resolveRestoreTarget(target, fallbackEl = null) {
  if (typeof target === "function") {
    try {
      return target() || fallbackEl;
    } catch (_) {
      return fallbackEl;
    }
  }
  if (typeof target === "string" && typeof document !== "undefined") {
    return document.querySelector?.(target) || document.getElementById?.(target) || fallbackEl;
  }
  return target || fallbackEl;
}

function removePopoverFromStack(popoverEl) {
  const idx = popoverStack.indexOf(popoverEl);
  if (idx !== -1) popoverStack.splice(idx, 1);
}

export function isPopoverOpen(idOrEl) {
  const el = resolveModalEl(idOrEl);
  return Boolean(el && popoverRegistry.has(el));
}

export function openPopover(idOrEl, options = {}) {
  const el = resolveModalEl(idOrEl);
  if (!el) return null;

  initModalController();

  const triggerEl = options.triggerEl || null;
  const entry = {
    el,
    triggerEl,
    restoreFocusTarget: options.restoreFocusTarget || null,
    closeOnEscape: options.closeOnEscape !== undefined ? Boolean(options.closeOnEscape) : true,
    trapFocus: Boolean(options.trapFocus),
    onClose: typeof options.onClose === "function" ? options.onClose : null
  };

  popoverRegistry.set(el, entry);
  removePopoverFromStack(el);
  popoverStack.push(el);

  if (triggerEl) {
    setAttrSafely(triggerEl, "aria-expanded", "true");
    if (el.id && typeof triggerEl.getAttribute === "function" && !triggerEl.getAttribute("aria-controls")) {
      setAttrSafely(triggerEl, "aria-controls", el.id);
    }
  }
  if (options.role) setAttrSafely(el, "role", options.role);
  if (options.ariaModal !== undefined) setAttrSafely(el, "aria-modal", String(Boolean(options.ariaModal)));
  if (options.ariaLabel) setAttrSafely(el, "aria-label", options.ariaLabel);

  if (options.autoFocus !== false) {
    focusModalInitialElement(el, options.initialFocus || null);
  }
  return el;
}

export function closePopover(idOrEl, { restoreFocus = true, invokeOnClose = true } = {}) {
  const el = resolveModalEl(idOrEl);
  if (!el) return false;
  const entry = popoverRegistry.get(el);
  if (!entry) return false;

  popoverRegistry.delete(el);
  removePopoverFromStack(el);

  if (entry.triggerEl) {
    setAttrSafely(entry.triggerEl, "aria-expanded", "false");
  }

  if (invokeOnClose && entry.onClose) {
    try {
      entry.onClose(el, { restoreFocus });
    } catch (err) {
      console.warn("Popover onClose callback error:", err);
    }
  }

  if (restoreFocus) {
    const focusTarget = resolveRestoreTarget(entry.restoreFocusTarget, entry.triggerEl);
    if (focusTarget && isNodeInDocument(focusTarget)) {
      focusElementSafely(focusTarget);
    }
  }
  return true;
}

export function closeAllPopovers({ restoreFocus = false, invokeOnClose = true } = {}) {
  while (popoverStack.length > 0) {
    const topEl = popoverStack[popoverStack.length - 1];
    closePopover(topEl, { restoreFocus, invokeOnClose });
  }
}

function getMenuItems(menuEl, itemSelector = '[role="menuitem"]') {
  if (!menuEl || typeof menuEl.querySelectorAll !== "function") return [];
  const items = Array.from(menuEl.querySelectorAll(itemSelector));
  return items.filter((item) => !item.disabled && isElementVisible(item, menuEl));
}

export function isMenuOpen(idOrEl) {
  const el = resolveModalEl(idOrEl);
  return Boolean(activeMenuState && (!el || activeMenuState.el === el));
}

export function openMenu(idOrEl, options = {}) {
  const el = resolveModalEl(idOrEl);
  if (!el) return null;

  initModalController();

  if (activeMenuState && activeMenuState.el !== el) {
    closeMenu(activeMenuState.el, { restoreFocus: false, invokeOnClose: true });
  }

  const triggerEl = options.triggerEl || null;
  const itemSelector = options.itemSelector || '[role="menuitem"]';

  setAttrSafely(el, "role", "menu");
  if (typeof el.querySelectorAll === "function") {
    for (const item of el.querySelectorAll(itemSelector)) {
      setAttrSafely(item, "role", "menuitem");
    }
  }

  if (triggerEl) {
    setAttrSafely(triggerEl, "aria-haspopup", "menu");
    setAttrSafely(triggerEl, "aria-expanded", "true");
    if (el.id) setAttrSafely(triggerEl, "aria-controls", el.id);
  }

  activeMenuState = {
    el,
    triggerEl,
    itemSelector,
    onClose: typeof options.onClose === "function" ? options.onClose : null
  };

  if (options.autoFocus !== false) {
    const items = getMenuItems(el, itemSelector);
    if (items.length > 0) {
      focusElementSafely(items[0]);
    } else {
      focusModalInitialElement(el);
    }
  }
  return el;
}

export function closeMenu(idOrEl = null, { restoreFocus = true, invokeOnClose = true } = {}) {
  if (!activeMenuState) return false;
  const el = idOrEl ? resolveModalEl(idOrEl) : activeMenuState.el;
  if (!el || activeMenuState.el !== el) return false;

  const prev = activeMenuState;
  activeMenuState = null;

  if (prev.triggerEl) {
    setAttrSafely(prev.triggerEl, "aria-expanded", "false");
  }

  if (invokeOnClose && prev.onClose) {
    try {
      prev.onClose(prev.el, { restoreFocus });
    } catch (err) {
      console.warn("Menu onClose callback error:", err);
    }
  }

  if (restoreFocus && prev.triggerEl && isNodeInDocument(prev.triggerEl)) {
    focusElementSafely(prev.triggerEl);
  }
  return true;
}

function handleActiveMenuKeydown(e) {
  if (!activeMenuState) return false;
  const { el, itemSelector } = activeMenuState;
  if (!isNodeInDocument(el)) {
    activeMenuState = null;
    return false;
  }

  if (e.key === "Escape") {
    e.preventDefault();
    closeMenu(el, { restoreFocus: true, invokeOnClose: true });
    return true;
  }

  if (e.key === "Tab") {
    closeMenu(el, { restoreFocus: false, invokeOnClose: true });
    return false;
  }

  const items = getMenuItems(el, itemSelector);
  if (items.length === 0) return false;

  const active = typeof document !== "undefined" ? document.activeElement : null;
  const currentIdx = items.indexOf(active);

  if (e.key === "ArrowDown") {
    e.preventDefault();
    const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % items.length;
    focusElementSafely(items[nextIdx]);
    return true;
  }
  if (e.key === "ArrowUp") {
    e.preventDefault();
    const prevIdx = currentIdx <= 0 ? items.length - 1 : currentIdx - 1;
    focusElementSafely(items[prevIdx]);
    return true;
  }
  if (e.key === "Home") {
    e.preventDefault();
    focusElementSafely(items[0]);
    return true;
  }
  if (e.key === "End") {
    e.preventDefault();
    focusElementSafely(items[items.length - 1]);
    return true;
  }
  return false;
}

function handleActivePopoverKeydown(e) {
  // Prune disconnected popovers
  for (let i = popoverStack.length - 1; i >= 0; i--) {
    if (!isNodeInDocument(popoverStack[i])) {
      popoverRegistry.delete(popoverStack[i]);
      popoverStack.splice(i, 1);
    }
  }
  if (popoverStack.length === 0) return false;

  const topEl = popoverStack[popoverStack.length - 1];
  const entry = popoverRegistry.get(topEl);
  if (!entry) return false;

  if (e.key === "Escape" && entry.closeOnEscape) {
    e.preventDefault();
    closePopover(topEl, { restoreFocus: true, invokeOnClose: true });
    return true;
  }

  if (e.key === "Tab" && entry.trapFocus) {
    return trapFocusInContainer(topEl, e);
  }
  return false;
}

function findTopmostVisibleModal() {
  if (typeof document === "undefined") return null;

  // Always prioritize alwaysOnTop overlays (e.g., #modal-shared-dialog) when open
  for (let i = openStack.length - 1; i >= 0; i--) {
    const id = openStack[i];
    const el = document.getElementById(id);
    if (!el || !isModalOpen(el)) {
      openStack.splice(i, 1);
      continue;
    }
    const config = modalRegistry.get(id);
    if (config?.alwaysOnTop || id === "modal-shared-dialog") {
      return el;
    }
  }

  // Prefer tracked openStack from top down
  for (let i = openStack.length - 1; i >= 0; i--) {
    const id = openStack[i];
    const el = document.getElementById(id);
    if (el && isModalOpen(el)) {
      return el;
    }
    openStack.splice(i, 1);
  }

  // Fallback for any overlay opened outside openModal
  const overlays = Array.from(document.querySelectorAll(".modal-overlay"));
  for (let i = overlays.length - 1; i >= 0; i--) {
    if (isModalOpen(overlays[i])) {
      return overlays[i];
    }
  }
  return null;
}

function canDismissModal(el, trigger) {
  if (!el) return false;
  const config = el.id ? modalRegistry.get(el.id) : null;
  if (config) {
    return trigger === "escape" ? Boolean(config.closeOnEscape) : Boolean(config.closeOnBackdrop);
  }
  // Default guardrails for modals not explicitly configured in modalRegistry
  if (el.id === "modal-facility") {
    return trigger === "escape";
  }
  if (el.id === "modal-shared-dialog") {
    return false;
  }
  if (el.id === "modal-import-progress") {
    const closeBtn = document.getElementById("btn-import-progress-close");
    return Boolean(closeBtn && closeBtn.style.display !== "none");
  }
  return true;
}

function dismissModal(el, trigger) {
  const config = el?.id ? modalRegistry.get(el.id) : null;
  if (config && typeof config.onDismiss === "function") {
    try {
      const result = config.onDismiss(el, trigger);
      if (result === false) return false;
    } catch (err) {
      console.warn("Modal onDismiss callback error:", err);
    }
  }
  return closeModal(el);
}

function handleGlobalBackdropClick(e) {
  const target = e.target;
  if (target?.classList?.contains("modal-overlay")) {
    const topModal = findTopmostVisibleModal();
    if (topModal && topModal !== target) return;
    if (!canDismissModal(target, "backdrop")) return;
    dismissModal(target, "backdrop");
  }
}

function handleGlobalKeydown(e) {
  const topModal = findTopmostVisibleModal();
  if (topModal) {
    if (e.key === "Escape") {
      if (!canDismissModal(topModal, "escape")) return;
      e.preventDefault();
      dismissModal(topModal, "escape");
      return;
    }

    if (e.key === "Tab") {
      trapFocusInContainer(topModal, e);
    }
    return;
  }

  if (handleActiveMenuKeydown(e)) return;
  handleActivePopoverKeydown(e);
}

export function initModalController() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (globalListenersBoundDoc === document) return;
  globalListenersBoundDoc = document;

  // Backdrop click dismissal (topmost modal only)
  if (typeof window.addEventListener === "function") {
    window.addEventListener("click", handleGlobalBackdropClick);
  }

  // Keyboard handling: modals take priority, then active menu, then active popover
  if (typeof document.addEventListener === "function") {
    document.addEventListener("keydown", handleGlobalKeydown);
  }
}

// ==========================================================================
// SHARED PROGRESS MODAL CONTROLLER (#modal-import-progress)
// Used by both CSV import (importCsv) and batch enrichment (enrichAllFacilitiesNow)
// ==========================================================================

const ALL_PROGRESS_STEP_KEYS = ["upload", "validate", "enrich", "commit"];

export function setProgressStep(stepName, status, statusText = null, labelText = null) {
  const row = document.getElementById(`step-row-${stepName}`) || document.getElementById(`import-step-${stepName}`);
  if (!row) return;

  const icon = document.getElementById(`step-icon-${stepName}`) || row.querySelector(".step-icon");
  const statusEl = document.getElementById(`step-status-${stepName}`) || row.querySelector(".step-status");
  const labelEl = row.querySelector(".step-label");

  if (labelText !== null && labelEl) {
    labelEl.textContent = labelText;
  }

  row.classList.remove("pending", "active", "done", "warning", "error");

  if (status === "done") {
    row.classList.add("done");
    if (icon) icon.innerHTML = uiIcon("checkCircle", 14);
    if (statusEl) {
      statusEl.textContent = statusText || "Completed";
      statusEl.style.color = getCssToken("--accent-green-light");
    }
  } else if (status === "warning") {
    row.classList.add("warning");
    if (icon) icon.innerHTML = uiIcon("alert", 14);
    if (statusEl) {
      statusEl.textContent = statusText || "Completed with Warnings";
      statusEl.style.color = getCssToken("--accent-amber-light");
    }
  } else if (status === "active") {
    row.classList.add("active");
    if (icon) icon.innerHTML = uiIcon("clock", 14);
    if (statusEl) {
      statusEl.textContent = statusText || "In Progress";
      statusEl.style.color = getCssToken("--accent-cyan");
    }
  } else if (status === "error") {
    row.classList.add("error");
    if (icon) icon.innerHTML = uiIcon("xCircle", 14);
    if (statusEl) {
      statusEl.textContent = statusText || "Failed";
      statusEl.style.color = getCssToken("--accent-red-light");
    }
  } else {
    row.classList.add("pending");
    if (icon) icon.innerHTML = uiIcon("circle", 14);
    if (statusEl) {
      statusEl.textContent = statusText || "Pending";
      statusEl.style.color = "var(--text-dim)";
    }
  }
}

export function updateProgressModal({ title, percent, stepText, subtext } = {}) {
  if (title !== undefined) {
    const titleEl = document.getElementById("import-progress-title");
    if (titleEl) {
      const span = titleEl.querySelector("span");
      if (span) span.textContent = title;
      else titleEl.textContent = title;
    }
  }

  if (percent !== undefined && !Number.isNaN(Number(percent))) {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(percent))));
    const barFill = document.getElementById("import-progress-bar-fill");
    const badge = document.getElementById("import-progress-badge");
    if (barFill) barFill.style.width = `${clamped}%`;
    if (badge) badge.textContent = `${clamped}%`;
  }

  if (stepText !== undefined) {
    const stepEl = document.getElementById("import-progress-step-text");
    if (stepEl) stepEl.textContent = stepText;
  }

  if (subtext !== undefined) {
    const subEl = document.getElementById("import-progress-subtext");
    if (subEl) subEl.textContent = subtext;
  }
}

export function openProgressModal({
  title = "Processing & Importing Facilities",
  stepText = "Initializing...",
  subtext = "",
  percent = 0,
  steps = null,
  dismissible = false
} = {}) {
  const summaryEl = document.getElementById("import-complete-summary");
  const reportEl = document.getElementById("import-outcome-report");
  const downloadFailedBtn = document.getElementById("btn-import-download-failed");
  const doneBtn = document.getElementById("btn-import-progress-close");
  const barFill = document.getElementById("import-progress-bar-fill");
  const badge = document.getElementById("import-progress-badge");

  if (summaryEl) {
    summaryEl.style.display = "none";
    summaryEl.classList.remove("progress-summary-error", "progress-summary-warning");
    summaryEl.style.background = "rgba(34, 197, 94, 0.1)";
    summaryEl.style.borderColor = "rgba(34, 197, 94, 0.3)";
    summaryEl.style.color = getCssToken("--accent-healthy-soft-fg");
  }

  if (reportEl) {
    reportEl.style.display = "none";
    reportEl.innerHTML = "";
  }

  if (downloadFailedBtn) {
    downloadFailedBtn.style.display = "none";
  }

  if (barFill) {
    barFill.style.background = "linear-gradient(90deg, var(--accent-cyan), var(--accent-green))";
  }

  if (badge) {
    badge.style.background = "rgba(59, 130, 246, 0.2)";
    badge.style.color = getCssToken("--accent-blue-light");
  }

  if (doneBtn) {
    doneBtn.style.display = dismissible ? "inline-flex" : "none";
    doneBtn.textContent = "✓ Done / Close";
  }

  const configuredKeys = new Set();
  if (Array.isArray(steps)) {
    steps.forEach((step) => {
      configuredKeys.add(step.key);
      const row = document.getElementById(`step-row-${step.key}`);
      if (row) row.style.display = step.hidden ? "none" : "flex";
      setProgressStep(step.key, step.status || "pending", step.statusText || null, step.label || null);
    });
  }

  ALL_PROGRESS_STEP_KEYS.forEach((key) => {
    if (!configuredKeys.has(key)) {
      const row = document.getElementById(`step-row-${key}`);
      if (row) row.style.display = Array.isArray(steps) ? "none" : "flex";
      if (!Array.isArray(steps)) {
        setProgressStep(key, "pending", "Pending");
      }
    }
  });

  updateProgressModal({ title, percent, stepText, subtext });

  return openModal("modal-import-progress", {
    closeOnEscape: dismissible,
    closeOnBackdrop: dismissible
  });
}

export function completeProgressModal({
  title,
  stepText = "✓ Operation Completed Successfully!",
  subtext = "",
  summaryText = "✓ Complete! All locations have been updated.",
  percent = 100,
  variant = "success",
  badgeText = null
} = {}) {
  updateProgressModal({ title, percent, stepText, subtext });

  const summaryEl = document.getElementById("import-complete-summary");
  const doneBtn = document.getElementById("btn-import-progress-close");
  const barFill = document.getElementById("import-progress-bar-fill");
  const badge = document.getElementById("import-progress-badge");
  const isWarning = variant === "warning";

  if (barFill && isWarning) {
    barFill.style.background = "linear-gradient(90deg, var(--accent-amber), var(--accent-amber-light))";
  }

  if (badge) {
    if (isWarning) {
      badge.style.background = "rgba(245, 158, 11, 0.18)";
      badge.style.color = getCssToken("--accent-amber-light");
      badge.textContent = badgeText || "Completed with Warnings";
    } else {
      badge.style.background = "rgba(34, 197, 94, 0.2)";
      badge.style.color = getCssToken("--accent-green-light");
      if (badgeText) badge.textContent = badgeText;
    }
  }

  if (summaryEl) {
    summaryEl.classList.remove("progress-summary-error", "progress-summary-warning");
    if (isWarning) {
      summaryEl.classList.add("progress-summary-warning");
      summaryEl.style.background = "rgba(245, 158, 11, 0.12)";
      summaryEl.style.borderColor = "rgba(245, 158, 11, 0.42)";
      summaryEl.style.color = getCssToken("--urgency-medium-soft-fg");
    } else {
      summaryEl.style.background = "rgba(34, 197, 94, 0.1)";
      summaryEl.style.borderColor = "rgba(34, 197, 94, 0.3)";
      summaryEl.style.color = getCssToken("--accent-healthy-soft-fg");
    }
    summaryEl.textContent = summaryText;
    summaryEl.style.display = "block";
  }

  if (doneBtn) {
    doneBtn.textContent = "✓ Done / Close";
    doneBtn.style.display = "inline-flex";
  }

  updateModalOptions("modal-import-progress", {
    closeOnEscape: true,
    closeOnBackdrop: true
  });
}

export function failProgressModal({
  title,
  stepText = "Operation Failed",
  subtext = "",
  errorText = "An unexpected error occurred. Please review and try again."
} = {}) {
  updateProgressModal({ title, stepText, subtext });

  const summaryEl = document.getElementById("import-complete-summary");
  const doneBtn = document.getElementById("btn-import-progress-close");
  const barFill = document.getElementById("import-progress-bar-fill");
  const badge = document.getElementById("import-progress-badge");

  if (barFill) {
    barFill.style.background = "linear-gradient(90deg, var(--accent-red), var(--accent-orange))";
  }

  if (badge) {
    badge.style.background = "rgba(239, 68, 68, 0.2)";
    badge.style.color = getCssToken("--accent-red-light");
  }

  if (summaryEl) {
    summaryEl.classList.add("progress-summary-error");
    summaryEl.style.background = "rgba(239, 68, 68, 0.12)";
    summaryEl.style.borderColor = "rgba(239, 68, 68, 0.35)";
    summaryEl.style.color = getCssToken("--urgency-extreme-soft-fg");
    summaryEl.textContent = errorText;
    summaryEl.innerHTML = `${uiIcon("xCircle", 14)} ${escapeHtml(errorText)}`;
    summaryEl.style.display = "block";
  }

  if (doneBtn) {
    doneBtn.textContent = "✕ Close";
    doneBtn.style.display = "inline-flex";
  }

  updateModalOptions("modal-import-progress", {
    closeOnEscape: true,
    closeOnBackdrop: true
  });
}

export function closeProgressModal() {
  return closeModal("modal-import-progress");
}
