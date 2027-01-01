// web/tests/modal_controller.test.js
// Accessibility, stacking, focus-trap, scroll-lock, and markup invariant tests
// for the unified modal.js controller and all 11 web modals.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

// ---------------------------------------------------------------------------
// Minimal DOM mock supporting focus, contains, querySelectorAll, and events
// ---------------------------------------------------------------------------
class MockClassList {
  constructor(initial = "") {
    this._set = new Set(String(initial).split(/\s+/).filter(Boolean));
  }
  add(...cls) {
    cls.forEach((c) => {
      if (c) this._set.add(c);
    });
  }
  remove(...cls) {
    cls.forEach((c) => {
      this._set.delete(c);
    });
  }
  contains(c) {
    return this._set.has(c);
  }
}

class MockElement {
  constructor(tagName = "div", id = "", className = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.classList = new MockClassList(className);
    this.style = {};
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.disabled = false;
    this.hidden = false;
    this.value = "";
    this.textContent = "";
    this._listeners = new Map();
  }

  appendChild(child) {
    child.parentNode = this;
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }

  removeAttribute(k) {
    this.attributes.delete(k);
  }

  getAttribute(k) {
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }

  contains(node) {
    if (!node) return false;
    if (node === this) return true;
    for (const c of this.children) {
      if (c.contains(node)) return true;
    }
    return false;
  }

  focus() {
    globalThis.document.activeElement = this;
  }

  select() {}

  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(fn);
  }

  removeEventListener(type, fn) {
    this._listeners.get(type)?.delete(fn);
  }

  dispatchEvent(evt) {
    evt.target = evt.target || this;
    const set = this._listeners.get(evt.type);
    if (set) {
      for (const fn of [...set]) fn(evt);
    }
  }

  _matchesSimple(selector) {
    const s = selector.trim();
    if (s === ".modal-overlay") return this.classList.contains("modal-overlay");
    if (s === ".modal-box") return this.classList.contains("modal-box");
    if (s === ".group-menu-item") return this.classList.contains("group-menu-item");
    if (s === '[role="menuitem"]') return this.getAttribute("role") === "menuitem";
    if (s === "header" || s === "main" || s === "footer" || s === "summary") {
      return this.tagName === s.toUpperCase();
    }
    if (s.startsWith("button")) return this.tagName === "BUTTON" && !this.disabled;
    if (s.startsWith("input"))
      return this.tagName === "INPUT" && !this.disabled && this.getAttribute("type") !== "hidden";
    if (s.startsWith("textarea")) return this.tagName === "TEXTAREA" && !this.disabled;
    if (s.startsWith("select")) return this.tagName === "SELECT" && !this.disabled;
    if (s.startsWith("a[href]")) return this.tagName === "A" && this.getAttribute("href") !== null;
    if (s.startsWith("[tabindex]")) {
      const ti = this.getAttribute("tabindex");
      return ti !== null && ti !== "-1";
    }
    return false;
  }

  querySelectorAll(selector) {
    const parts = selector
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (parts.some((p) => child._matchesSimple(p))) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function createMockEnv() {
  const byId = new Map();
  const body = new MockElement("body", "", "");
  const docListeners = new Map();
  const winListeners = new Map();

  const registerTree = (el) => {
    if (el.id) byId.set(el.id, el);
    for (const c of el.children) registerTree(c);
  };

  const doc = {
    body,
    activeElement: body,
    getElementById: (id) => byId.get(id) || null,
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    contains: (node) => body.contains(node),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent: (evt) => {
      const set = docListeners.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn(evt);
      }
    }
  };

  const win = {
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent: (evt) => {
      const set = winListeners.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn(evt);
      }
    }
  };

  globalThis.document = doc;
  globalThis.window = win;

  return {
    doc,
    win,
    body,
    mount(el) {
      body.appendChild(el);
      registerTree(el);
      return el;
    }
  };
}

function makeModal(id, buttons = ["close", "action"], extraClass = "") {
  const overlay = new MockElement("div", id, `modal-overlay ${extraClass}`.trim());
  overlay.style.display = "none";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  const box = new MockElement("div", "", "modal-box");
  overlay.appendChild(box);
  const createdButtons = [];
  for (const b of buttons) {
    const btn = new MockElement("button", `${id}-${b}`, "");
    box.appendChild(btn);
    createdButtons.push(btn);
  }
  return { overlay, box, buttons: createdButtons };
}

function makeKeyEvent(key, { shiftKey = false } = {}) {
  let prevented = false;
  return {
    type: "keydown",
    key,
    shiftKey,
    preventDefault() {
      prevented = true;
    },
    get defaultPrevented() {
      return prevented;
    }
  };
}

// ===========================================================================
// 1. Static HTML & source-code invariants
// ===========================================================================

test("web/index.html: zero duplicate id attributes and valid dialog ARIA on every .modal-overlay", () => {
  const html = fs.readFileSync(path.join(REPO_ROOT, "web", "index.html"), "utf8");

  // Check zero duplicate IDs across entire document
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  const duplicates = [...counts.entries()].filter(([, c]) => c > 1);
  assert.deepEqual(duplicates, [], `Duplicate IDs found in web/index.html: ${JSON.stringify(duplicates)}`);

  // Check every .modal-overlay has role="dialog", aria-modal="true", and valid aria-labelledby
  const overlays = [...html.matchAll(/<div\b([^>]*class="[^"]*\bmodal-overlay\b[^"]*"[^>]*)>/g)];
  assert.equal(overlays.length, 12, `Expected 12 .modal-overlay dialogs, found ${overlays.length}`);

  for (const match of overlays) {
    const attrs = match[1];
    const idMatch = attrs.match(/\bid="([^"]+)"/);
    assert.ok(idMatch, `Modal overlay missing id: ${attrs}`);
    const modalId = idMatch[1];

    assert.match(attrs, /\brole="dialog"/, `#${modalId} missing role="dialog"`);
    assert.match(attrs, /\baria-modal="true"/, `#${modalId} missing aria-modal="true"`);

    const labelledBy = attrs.match(/\baria-labelledby="([^"]+)"/);
    assert.ok(labelledBy, `#${modalId} missing aria-labelledby`);
    assert.ok(
      counts.has(labelledBy[1]),
      `#${modalId} aria-labelledby="${labelledBy[1]}" does not match any element id`
    );
  }

  // Every .modal-close-btn has aria-label
  const closeBtns = [...html.matchAll(/<button\b([^>]*class="[^"]*\bmodal-close-btn\b[^"]*"[^>]*)>/g)];
  assert.ok(closeBtns.length >= 9, "Expected modal close buttons");
  for (const btn of closeBtns) {
    assert.match(btn[1], /\baria-label="[^"]+"/, `Modal close button missing aria-label: ${btn[0]}`);
  }

  // Feed diagnostics modal has footer close button and Esc hint
  const feedModalStart = html.indexOf('id="modal-feed-diagnostics"');
  assert.ok(feedModalStart !== -1, "#modal-feed-diagnostics must exist");
  const feedModalSlice = html.slice(feedModalStart, feedModalStart + 1200);
  assert.match(feedModalSlice, /Press Esc to close/, "#modal-feed-diagnostics should include Esc hint");
  assert.match(feedModalSlice, /class="modal-footer\b/, "#modal-feed-diagnostics should include modal-footer");

  // CSV Import Preview & Validation modal has expected controls
  const csvModalStart = html.indexOf('id="modal-csv-import-preview"');
  assert.ok(csvModalStart !== -1, "#modal-csv-import-preview must exist");
  const csvModalEnd = html.indexOf('id="modal-import-progress"', csvModalStart);
  const csvModalSlice = html.slice(csvModalStart, csvModalEnd !== -1 ? csvModalEnd : csvModalStart + 5000);
  assert.match(csvModalSlice, /id="btn-csv-import-confirm"/, "#modal-csv-import-preview should include confirm button");
  assert.match(
    csvModalSlice,
    /data-click-action="downloadCsvTemplate"/,
    "#modal-csv-import-preview should include Download CSV Template action"
  );
  assert.match(
    csvModalSlice,
    /data-click-action="confirmCsvImport"/,
    "#modal-csv-import-preview should wire confirmCsvImport"
  );
  assert.match(
    csvModalSlice,
    /data-click-action="closeCsvImportPreviewModal"/,
    "#modal-csv-import-preview should wire closeCsvImportPreviewModal"
  );
});

test("web/src: no direct style.display toggles on modal elements outside modal.js", () => {
  const filesToCheck = [
    "web/src/alerts/alerts.js",
    "web/src/core/diagnostics.js",
    "web/src/core/dialogs.js",
    "web/src/admin/groups.js",
    "web/src/admin/facilities.js",
    "web/src/admin/settings.js"
  ];

  for (const rel of filesToCheck) {
    const src = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.doesNotMatch(
      src,
      /\b(?:modal|overlay)\.style\.display\s*=/,
      `Found direct modal/overlay style.display mutation in ${rel}`
    );
  }
});

// ===========================================================================
// 2. Behavioral tests of web/src/core/modal.js & dialogs.js
// ===========================================================================

const env = createMockEnv();
const modalApi = await import("../src/core/modal.js");
const dialogsApi = await import("../src/core/dialogs.js");

test("modal.js: open, Escape dismiss, backdrop dismiss, reopen clears aria-hidden and manages focus & scroll lock", () => {
  const triggerBtn = env.mount(new MockElement("button", "trigger-feed-btn"));
  const bgBtn = env.mount(new MockElement("button", "bg-control-btn"));
  const { overlay, buttons } = makeModal("modal-feed-diagnostics", ["x", "close"]);
  env.mount(overlay);

  // Start with focus on trigger button
  triggerBtn.focus();
  assert.equal(env.doc.activeElement, triggerBtn);
  assert.equal(env.body.style.overflow, undefined);

  // Open modal
  modalApi.openModal("modal-feed-diagnostics");
  assert.equal(overlay.style.display, "flex");
  assert.equal(overlay.getAttribute("aria-hidden"), "false");
  assert.equal(env.doc.activeElement, buttons[0], "Focus should move to first focusable control");
  assert.equal(env.body.style.overflow, "hidden", "Body scroll should be locked");
  assert.equal(env.body.classList.contains("modal-open"), true);

  // Tab forward from first -> last (still inside modal), then last -> wraps to first
  buttons[1].focus();
  const tabFwd = makeKeyEvent("Tab");
  env.doc.dispatchEvent(tabFwd);
  assert.equal(tabFwd.defaultPrevented, true);
  assert.equal(env.doc.activeElement, buttons[0], "Tab at last focusable should wrap to first");

  // Shift+Tab at first -> wraps to last
  const tabBack = makeKeyEvent("Tab", { shiftKey: true });
  env.doc.dispatchEvent(tabBack);
  assert.equal(tabBack.defaultPrevented, true);
  assert.equal(env.doc.activeElement, buttons[1], "Shift+Tab at first focusable should wrap to last");

  // Even if focus somehow strayed to background, Tab pulls it back into modal
  bgBtn.focus();
  const tabRescue = makeKeyEvent("Tab");
  env.doc.dispatchEvent(tabRescue);
  assert.equal(tabRescue.defaultPrevented, true);
  assert.equal(env.doc.activeElement, buttons[0]);

  // Dismiss via Escape
  const esc = makeKeyEvent("Escape");
  env.doc.dispatchEvent(esc);
  assert.equal(esc.defaultPrevented, true);
  assert.equal(overlay.style.display, "none");
  assert.equal(overlay.getAttribute("aria-hidden"), "true");
  assert.equal(env.doc.activeElement, triggerBtn, "Focus should return to trigger button");
  assert.equal(env.body.style.overflow, "", "Body scroll should unlock when openStack is empty");
  assert.equal(env.body.classList.contains("modal-open"), false);

  // Reopen -> aria-hidden must be "false" again
  modalApi.openModal("modal-feed-diagnostics");
  assert.equal(overlay.getAttribute("aria-hidden"), "false");
  assert.equal(env.body.style.overflow, "hidden");

  // Dismiss via backdrop click
  env.win.dispatchEvent({ type: "click", target: overlay });
  assert.equal(overlay.style.display, "none");
  assert.equal(overlay.getAttribute("aria-hidden"), "true");
  assert.equal(env.doc.activeElement, triggerBtn);
  assert.equal(env.body.style.overflow, "");
});

test("modal.js: stacked modals assign incremental z-index, Escape closes only topmost, and focus returns to lower modal trigger", () => {
  const outerTrigger = env.mount(new MockElement("button", "outer-trigger"));
  const modalA = makeModal("modal-alert-detail", ["close-a", "open-b"]);
  const modalB = makeModal("modal-zone-detail", ["close-b", "copy-b"]);
  env.mount(modalA.overlay);
  env.mount(modalB.overlay);

  outerTrigger.focus();
  modalApi.openModal("modal-alert-detail");
  const zA = Number(modalA.overlay.style.zIndex);
  assert.ok(zA >= 9990, `Expected base zIndex >= 9990, got ${zA}`);

  // Trigger modal B from inside modal A
  modalA.buttons[1].focus();
  modalApi.openModal("modal-zone-detail");
  const zB = Number(modalB.overlay.style.zIndex);
  assert.ok(zB > zA, `Expected stacked zIndex (${zB}) > lower zIndex (${zA})`);
  assert.equal(env.doc.activeElement, modalB.buttons[0]);
  assert.deepEqual(modalApi.getOpenModalStack(), ["modal-alert-detail", "modal-zone-detail"]);

  // Backdrop click on lower modal A should NOT dismiss it while B is on top
  env.win.dispatchEvent({ type: "click", target: modalA.overlay });
  assert.equal(modalApi.isModalOpen("modal-alert-detail"), true);
  assert.equal(modalApi.isModalOpen("modal-zone-detail"), true);

  // Press Escape once -> closes ONLY modal B
  env.doc.dispatchEvent(makeKeyEvent("Escape"));
  assert.equal(modalApi.isModalOpen("modal-zone-detail"), false);
  assert.equal(modalApi.isModalOpen("modal-alert-detail"), true);
  assert.equal(modalA.overlay.getAttribute("aria-hidden"), "false");
  assert.equal(env.doc.activeElement, modalA.buttons[1], "Focus should return to trigger inside modal A");
  assert.equal(env.body.style.overflow, "hidden", "Body scroll must remain locked while modal A is open");

  // Press Escape again -> closes modal A and unlocks scroll
  env.doc.dispatchEvent(makeKeyEvent("Escape"));
  assert.equal(modalApi.isModalOpen("modal-alert-detail"), false);
  assert.equal(env.doc.activeElement, outerTrigger);
  assert.equal(env.body.style.overflow, "");
});

test("dialogs.js + modal.js: #modal-shared-dialog stacks above standard modals and restores focus on Escape", async () => {
  // Mount #modal-shared-dialog DOM structure
  const sharedOverlay = new MockElement("div", "modal-shared-dialog", "modal-overlay shared-dialog-overlay");
  sharedOverlay.style.display = "none";
  const box = new MockElement("div", "", "modal-box");
  sharedOverlay.appendChild(box);
  const titleEl = new MockElement("h3", "shared-dialog-title");
  const closeBtn = new MockElement("button", "shared-dialog-close-btn");
  const formEl = new MockElement("form", "shared-dialog-form");
  const msgEl = new MockElement("p", "shared-dialog-message");
  const inputWrap = new MockElement("div", "shared-dialog-input-wrap");
  const inputEl = new MockElement("input", "shared-dialog-input");
  inputWrap.appendChild(inputEl);
  const textareaWrap = new MockElement("div", "shared-dialog-textarea-wrap");
  const textareaEl = new MockElement("textarea", "shared-dialog-textarea");
  textareaWrap.appendChild(textareaEl);
  const errorEl = new MockElement("div", "shared-dialog-error");
  const cancelBtn = new MockElement("button", "shared-dialog-cancel-btn");
  const confirmBtn = new MockElement("button", "shared-dialog-confirm-btn");
  box.appendChild(titleEl);
  box.appendChild(closeBtn);
  box.appendChild(formEl);
  formEl.appendChild(msgEl);
  formEl.appendChild(inputWrap);
  formEl.appendChild(textareaWrap);
  formEl.appendChild(errorEl);
  formEl.appendChild(cancelBtn);
  formEl.appendChild(confirmBtn);
  env.mount(sharedOverlay);

  // Open underlying standard modal first
  const lowerModal = makeModal("modal-diagnostics", ["diag-close", "diag-clear"]);
  env.mount(lowerModal.overlay);
  modalApi.openModal("modal-diagnostics");
  lowerModal.buttons[1].focus();

  // Open confirm dialog on top
  const confirmPromise = dialogsApi.showConfirmDialog({
    title: "Clear Logs",
    message: "Clear all diagnostic logs?"
  });

  assert.equal(modalApi.isModalOpen("modal-shared-dialog"), true);
  assert.equal(sharedOverlay.getAttribute("aria-hidden"), "false");
  assert.ok(
    Number(sharedOverlay.style.zIndex) > Number(lowerModal.overlay.style.zIndex),
    "Shared dialog zIndex must exceed underlying modal"
  );
  assert.ok(Number(sharedOverlay.style.zIndex) >= 10050, "Shared dialog zIndex must be >= 10050");
  assert.equal(env.doc.activeElement, cancelBtn, "Confirm dialog should focus safe Cancel button");

  // Escape dismisses shared dialog and resolves false without closing lower modal
  env.doc.dispatchEvent(makeKeyEvent("Escape"));
  const result = await confirmPromise;
  assert.equal(result, false);
  assert.equal(modalApi.isModalOpen("modal-shared-dialog"), false);
  assert.equal(modalApi.isModalOpen("modal-diagnostics"), true);
  assert.equal(env.doc.activeElement, lowerModal.buttons[1]);

  // Clean up lower modal
  modalApi.closeModal("modal-diagnostics");
  assert.equal(env.body.style.overflow, "");
});

test("modal.js: #modal-import-progress preserves non-dismissible guardrails while active", () => {
  const progressOverlay = new MockElement("div", "modal-import-progress", "modal-overlay");
  progressOverlay.style.display = "none";
  const box = new MockElement("div", "", "modal-box");
  const doneBtn = new MockElement("button", "btn-import-progress-close");
  doneBtn.style.display = "none";
  box.appendChild(doneBtn);
  progressOverlay.appendChild(box);
  env.mount(progressOverlay);

  modalApi.openProgressModal({ dismissible: false });
  assert.equal(modalApi.isModalOpen("modal-import-progress"), true);

  // Escape and backdrop click must NOT dismiss while active
  env.doc.dispatchEvent(makeKeyEvent("Escape"));
  env.win.dispatchEvent({ type: "click", target: progressOverlay });
  assert.equal(modalApi.isModalOpen("modal-import-progress"), true);

  // Once completed, Escape dismisses it cleanly
  modalApi.completeProgressModal();
  env.doc.dispatchEvent(makeKeyEvent("Escape"));
  assert.equal(modalApi.isModalOpen("modal-import-progress"), false);
  assert.equal(env.body.style.overflow, "");
});

test("modal.js: #modal-csv-import-preview opens, traps focus, and dismisses via Escape and backdrop", () => {
  const { overlay } = makeModal("modal-csv-import-preview", ["close", "cancel", "confirm"]);
  env.mount(overlay);

  let closedCount = 0;
  modalApi.openModal("modal-csv-import-preview", {
    onClose: () => {
      closedCount++;
    }
  });
  assert.equal(modalApi.isModalOpen("modal-csv-import-preview"), true);
  assert.equal(overlay.getAttribute("aria-hidden"), "false");

  env.doc.dispatchEvent(makeKeyEvent("Escape"));
  assert.equal(modalApi.isModalOpen("modal-csv-import-preview"), false);
  assert.equal(closedCount, 1);

  modalApi.openModal("modal-csv-import-preview");
  env.win.dispatchEvent({ type: "click", target: overlay });
  assert.equal(modalApi.isModalOpen("modal-csv-import-preview"), false);
  assert.equal(env.body.style.overflow, "");
});

test("CSP hardening: web/index.html and docs/pipeline_explorer.html have zero inline event handlers and delegation dispatches actions", async () => {
  const indexHtml = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const indexInlineHandlers = indexHtml.match(/\bon[a-z]+\s*=/gi) || [];
  assert.deepEqual(
    indexInlineHandlers,
    [],
    `web/index.html must not contain inline event handlers: ${indexInlineHandlers.join(", ")}`
  );

  const pipelineHtml = fs.readFileSync(new URL("../../docs/pipeline_explorer.html", import.meta.url), "utf8");
  const pipelineMarkup = pipelineHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const pipelineInlineHandlers = pipelineMarkup.match(/\bon[a-z]+\s*=/gi) || [];
  assert.deepEqual(
    pipelineInlineHandlers,
    [],
    `docs/pipeline_explorer.html must not contain inline event handlers: ${pipelineInlineHandlers.join(", ")}`
  );

  const { initDomEventDelegation } = await import("../src/core/delegation.js");
  const listeners = new Map();
  const fakeDoc = {
    addEventListener(type, fn, capture) {
      listeners.set(`${type}:${Boolean(capture)}`, fn);
    },
    getElementById() {
      return null;
    }
  };

  const calls = [];
  const prevWin = globalThis.window;
  globalThis.window = {
    ...(prevWin || {}),
    switchLoginTab: (arg) => calls.push(["switchLoginTab", arg]),
    toggleTropicalPast: (checked) => calls.push(["toggleTropicalPast", checked]),
    handleMapTopSearchInput: (val) => calls.push(["handleMapTopSearchInput", val]),
    handleMapTopSearchFocus: () => calls.push(["handleMapTopSearchFocus"]),
    submitAdminKey: (evt) => calls.push(["submitAdminKey", evt.type])
  };

  try {
    initDomEventDelegation(fakeDoc);
    const makeEl = (dataset, extra = {}) => ({
      dataset,
      ...extra,
      closest(sel) {
        if (sel === "[data-click-action]" && dataset.clickAction) return this;
        if (sel === "[data-change-action]" && dataset.changeAction) return this;
        if (sel === "[data-input-action]" && dataset.inputAction) return this;
        if (sel === "form[data-submit-action]" && dataset.submitAction) return this;
        return null;
      },
      matches(sel) {
        return sel === "[data-focus-action]" && Boolean(dataset.focusAction);
      }
    });

    listeners.get("click:false")({ target: makeEl({ clickAction: "switchLoginTab", actionArg: "admin" }) });
    listeners.get("change:false")({ target: makeEl({ changeAction: "toggleTropicalPast" }, { checked: true }) });
    listeners.get("input:false")({ target: makeEl({ inputAction: "handleMapTopSearchInput" }, { value: "Columbia" }) });
    listeners.get("focus:true")({
      target: makeEl({ focusAction: "handleMapTopSearchFocus" }, { id: "map-top-search-input" })
    });
    listeners.get("submit:false")({ type: "submit", target: makeEl({ submitAction: "submitAdminKey" }) });

    assert.deepEqual(calls, [
      ["switchLoginTab", "admin"],
      ["toggleTropicalPast", true],
      ["handleMapTopSearchInput", "Columbia"],
      ["handleMapTopSearchFocus"],
      ["submitAdminKey", "submit"]
    ]);
  } finally {
    globalThis.window = prevWin;
  }
});

test("Semantic shell a11y: skip links, landmarks, per-view h1s, table scopes/captions, and focusable scrollable regions", () => {
  const indexHtml = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const styleCss = fs.readFileSync(new URL("../style.css", import.meta.url), "utf8");
  const pipelineHtml = fs.readFileSync(new URL("../../docs/pipeline_explorer.html", import.meta.url), "utf8");
  const alertsJs = fs.readFileSync(new URL("../src/alerts/alerts.js", import.meta.url), "utf8");
  const settingsUnifiedJs = fs.readFileSync(new URL("../src/admin/settings_unified.js", import.meta.url), "utf8");

  // 1. Skip links and main targets on / and /pipeline
  assert.match(indexHtml, /<body>\s*<a href="#main-content" class="skip-link">Skip to main content<\/a>/);
  assert.match(indexHtml, /<main id="main-content" tabindex="-1">/);
  assert.match(pipelineHtml, /<body>\s*<a href="#viewport-container" class="skip-link">Skip to main content<\/a>/);
  // Settings sub-headings are h3s inside .s4-card, so their small size must outrank the ".s4-card h3" title style.
  assert.match(styleCss, /\.s4-card \.s4-hazard-title,\s*\.s4-card \.s4-block-heading \{/);
  assert.match(pipelineHtml, /<main id="viewport-container" tabindex="0" aria-label="[^"]+">/);
  assert.match(styleCss, /\.sr-only\s*\{/);
  assert.match(styleCss, /\.skip-link\s*\{/);
  assert.match(pipelineHtml, /\.sr-only\s*\{/);
  assert.match(pipelineHtml, /\.skip-link\s*\{/);

  // 2. Primary nav landmark and aria-current="page"
  assert.match(indexHtml, /<nav id="primary-nav" aria-label="Primary navigation">/);
  assert.match(indexHtml, /class="nav-tab active" data-view="view-map" aria-current="page"/);
  assert.match(
    settingsUnifiedJs,
    /class="s4-nav-item \$\{s4\.activeTab === item\.id \? "active" : ""\}" \$\{s4\.activeTab === item\.id \? `aria-current="page"` : ""\}/
  );

  // 3. Complete landmarks on /pipeline and dialog roles on login/lockout screens
  assert.match(pipelineHtml, /<nav class="controls-bar" aria-label="Pipeline navigation">/);
  assert.match(pipelineHtml, /<div id="detail-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title"/);
  assert.match(pipelineHtml, /<footer class="pipeline-footer">/);
  assert.match(
    indexHtml,
    /<div id="login-screen" role="dialog" aria-modal="true" aria-labelledby="login-screen-title"/
  );
  assert.match(indexHtml, /<div id="lockout-screen" role="dialog" aria-modal="true" aria-labelledby="lockout-title"/);

  // 4. Per-view h1 headings and semantic card h2 headings
  assert.match(indexHtml, /id="view-map"[\s\S]*?<h1 class="sr-only">/);
  assert.match(indexHtml, /id="view-groups"[\s\S]*?<h1 class="page-title">/);
  assert.match(indexHtml, /id="view-users"[\s\S]*?<h1 class="page-title">/);
  assert.match(indexHtml, /id="view-history"[\s\S]*?<h1 class="history-title">/);
  assert.match(settingsUnifiedJs, /<h1 class="s4-header-title">Settings<\/h1>/);
  assert.match(pipelineHtml, /<h1>Alert Pipeline & Ingestion Explorer<\/h1>/);
  assert.match(indexHtml, /<h2 class="card-title-heading">Hierarchical Alert Groups<\/h2>/);
  assert.match(indexHtml, /<h2 class="card-title-heading">Registered Facility Directory/);
  assert.match(indexHtml, /<h2 class="card-title">User Registration &amp; Access Gate Policy<\/h2>/);
  assert.match(indexHtml, /<h2 class="card-title">Pre-Approved Email Invites \(Allowlist\)<\/h2>/);
  assert.match(indexHtml, /<h2 class="card-title">User Directory &amp; Active Accounts<\/h2>/);

  // 5. All six data tables have captions and scope="col" on every <th>
  for (const tableId of [
    'id="admin-facilities-table"',
    'id="admin-invites-table"',
    'id="admin-users-table"',
    'id="history-delivery-table"',
    'class="csv-preview-table"'
  ]) {
    const start = indexHtml.indexOf(tableId);
    assert.ok(start !== -1, `Expected table ${tableId} in web/index.html`);
    const end = indexHtml.indexOf("</table>", start);
    const tableMarkup = indexHtml.slice(start, end);
    assert.match(tableMarkup, /<caption class="sr-only">[^<]+<\/caption>/, `${tableId} must include a sr-only caption`);
    const thMatches = tableMarkup.match(/<th\b[^>]*>/g) || [];
    assert.ok(thMatches.length > 0, `${tableId} must have header cells`);
    for (const th of thMatches) {
      assert.match(th, /\bscope="col"/, `Every <th> in ${tableId} must have scope="col": ${th}`);
    }
  }
  assert.match(alertsJs, /<table class="feed-telemetry-table">\s*<caption class="sr-only">[^<]+<\/caption>/);

  // 6. Scrollable modal regions are keyboard-focusable labeled regions
  assert.match(
    indexHtml,
    /<div id="feed-diagnostics-content" class="modal-body" tabindex="0" role="region" aria-label="[^"]+"/
  );
  assert.match(alertsJs, /<pre class="alert-detail-bulletin" tabindex="0" role="region" aria-label="[^"]+">/);
});

test("modal.js: inert isolates <header>, <main>, <footer> and lower stacked modals, and releases cleanly", () => {
  const header = env.mount(new MockElement("header", "test-header"));
  const main = env.mount(new MockElement("main", "test-main"));
  const footer = env.mount(new MockElement("footer", "test-footer"));
  const modalA = makeModal("modal-inert-a", ["a1", "a2"]);
  const modalB = makeModal("modal-inert-b", ["b1", "b2"]);
  env.mount(modalA.overlay);
  env.mount(modalB.overlay);

  modalApi.openModal("modal-inert-a");
  assert.equal(header.inert, true);
  assert.equal(main.inert, true);
  assert.equal(footer.inert, true);
  assert.equal(main.getAttribute("inert"), "");
  assert.equal(modalA.overlay.inert, false);

  // Stack modal B on top -> modal A becomes inert, modal B stays interactive
  modalApi.openModal("modal-inert-b");
  assert.equal(modalA.overlay.inert, true);
  assert.equal(modalA.overlay.getAttribute("inert"), "");
  assert.equal(modalB.overlay.inert, false);
  assert.equal(main.inert, true);

  // Close modal B -> modal A is interactive again, landmarks remain inert
  modalApi.closeModal("modal-inert-b");
  assert.equal(modalA.overlay.inert, false);
  assert.equal(modalA.overlay.getAttribute("inert"), null);
  assert.equal(main.inert, true);

  // Close modal A -> all landmarks release inert
  modalApi.closeModal("modal-inert-a");
  assert.equal(header.inert, false);
  assert.equal(main.inert, false);
  assert.equal(footer.inert, false);
  assert.equal(main.getAttribute("inert"), null);
});

test("web/index.html & web/style.css: auth gates have dialog ARIA and closed #mobile-nav-drawer has inert + visibility: hidden", () => {
  const html = fs.readFileSync(path.join(REPO_ROOT, "web", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(REPO_ROOT, "web", "style.css"), "utf8");

  assert.match(
    html,
    /<div id="login-screen"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="login-screen-title"/,
    "#login-screen must declare role=dialog, aria-modal=true, and aria-labelledby=login-screen-title"
  );
  assert.ok(html.includes('id="login-screen-title"'), "#login-screen heading must have id=login-screen-title");
  assert.match(
    html,
    /<div id="lockout-screen"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="lockout-title"/,
    "#lockout-screen must declare role=dialog, aria-modal=true, and aria-labelledby=lockout-title"
  );
  assert.match(
    html,
    /<aside id="mobile-nav-drawer"[^>]*aria-hidden="true"[^>]*\binert\b/,
    "Closed #mobile-nav-drawer must carry inert attribute"
  );
  assert.match(
    css,
    /\.mobile-nav-drawer\s*\{[^}]*visibility:\s*hidden;/s,
    "Closed .mobile-nav-drawer must set visibility: hidden"
  );
  assert.match(
    css,
    /\.mobile-nav-drawer\.open\s*\{[^}]*visibility:\s*visible;/s,
    "Open .mobile-nav-drawer.open must restore visibility: visible"
  );
});

test("modal.js: openPopover/closePopover sync aria-expanded, focus entry, Escape dismissal, and focus restoration", () => {
  const trigger = env.mount(new MockElement("button", "flyout-trigger-test"));
  trigger.setAttribute("aria-expanded", "false");
  const popover = new MockElement("div", "flyout-test-panel");
  const firstInput = new MockElement("button", "flyout-first-btn");
  popover.appendChild(firstInput);
  env.mount(popover);

  let closedByCallback = 0;
  trigger.focus();
  modalApi.openPopover(popover, {
    triggerEl: trigger,
    role: "dialog",
    ariaModal: true,
    onClose: () => {
      closedByCallback++;
    }
  });

  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(trigger.getAttribute("aria-controls"), "flyout-test-panel");
  assert.equal(popover.getAttribute("role"), "dialog");
  assert.equal(popover.getAttribute("aria-modal"), "true");
  assert.equal(env.doc.activeElement, firstInput);

  const esc = makeKeyEvent("Escape");
  env.doc.dispatchEvent(esc);
  assert.equal(esc.defaultPrevented, true);
  assert.equal(closedByCallback, 1);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(env.doc.activeElement, trigger);
});

test("modal.js: openMenu/closeMenu support role=menu/menuitem, ArrowDown/ArrowUp/Home/End, Escape, and focus restoration", () => {
  const trigger = env.mount(new MockElement("button", "group-menu-btn-test"));
  const menu = new MockElement("div", "group-menu-test", "group-menu-dropdown");
  const item1 = new MockElement("button", "gm-1", "group-menu-item");
  const item2 = new MockElement("button", "gm-2", "group-menu-item");
  const item3 = new MockElement("button", "gm-3", "group-menu-item");
  menu.appendChild(item1);
  menu.appendChild(item2);
  menu.appendChild(item3);
  env.mount(menu);

  let menuClosed = 0;
  trigger.focus();
  modalApi.openMenu(menu, {
    triggerEl: trigger,
    itemSelector: ".group-menu-item",
    onClose: () => {
      menuClosed++;
    }
  });

  assert.equal(trigger.getAttribute("aria-haspopup"), "menu");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(trigger.getAttribute("aria-controls"), "group-menu-test");
  assert.equal(menu.getAttribute("role"), "menu");
  assert.equal(item1.getAttribute("role"), "menuitem");
  assert.equal(env.doc.activeElement, item1);

  env.doc.dispatchEvent(makeKeyEvent("ArrowDown"));
  assert.equal(env.doc.activeElement, item2);

  env.doc.dispatchEvent(makeKeyEvent("End"));
  assert.equal(env.doc.activeElement, item3);

  env.doc.dispatchEvent(makeKeyEvent("ArrowDown"));
  assert.equal(env.doc.activeElement, item1, "ArrowDown at end should wrap to first item");

  env.doc.dispatchEvent(makeKeyEvent("ArrowUp"));
  assert.equal(env.doc.activeElement, item3, "ArrowUp at start should wrap to last item");

  env.doc.dispatchEvent(makeKeyEvent("Home"));
  assert.equal(env.doc.activeElement, item1);

  const esc = makeKeyEvent("Escape");
  env.doc.dispatchEvent(esc);
  assert.equal(esc.defaultPrevented, true);
  assert.equal(menuClosed, 1);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(env.doc.activeElement, trigger);
});

test("Pipeline Explorer: #detail-drawer has dialog ARIA + inert, #utility-sidebar focuses on open, and docs/web stay byte-identical", () => {
  const docsHtml = fs.readFileSync(path.join(REPO_ROOT, "docs", "pipeline_explorer.html"), "utf8");
  const webHtml = fs.readFileSync(path.join(REPO_ROOT, "web", "pipeline_explorer.html"), "utf8");
  assert.equal(
    docsHtml,
    webHtml,
    "docs/pipeline_explorer.html and web/pipeline_explorer.html must remain byte-identical"
  );
  assert.match(
    docsHtml,
    /<div id="detail-drawer"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="drawer-title"[^>]*inert/,
    "#detail-drawer must declare role=dialog, aria-modal=true, aria-labelledby=drawer-title, and inert when closed"
  );
  assert.match(docsHtml, /function syncOverlayInert\(/, "Pipeline Explorer must manage viewport inert state");
  assert.match(docsHtml, /function trapDrawerTabFocus\(/, "Pipeline Explorer must trap Tab focus inside open drawers");
});
