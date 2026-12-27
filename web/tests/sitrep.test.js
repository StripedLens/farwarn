// web/tests/sitrep.test.js
// Unit tests for the SitRep split action menu, shared plaintext formatter,
// clipboard copy + fallback dialog, admin modal opener, and email dispatch.

import test from "node:test";
import assert from "node:assert/strict";

function createFakeElement(id = "", tagName = "DIV") {
  const attrs = new Map();
  const classes = new Set();
  const children = [];
  const el = {
    id,
    tagName,
    value: "",
    innerText: "",
    textContent: "",
    innerHTML: "",
    title: "",
    disabled: false,
    hidden: false,
    focused: false,
    parentElement: null,
    children,
    style: {},
    classList: {
      add(...cls) {
        cls.forEach((c) => {
          classes.add(c);
        });
      },
      remove(...cls) {
        cls.forEach((c) => {
          classes.delete(c);
        });
      },
      contains(c) {
        return classes.has(c);
      },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) {
            classes.delete(c);
            return false;
          }
          classes.add(c);
          return true;
        }
        if (force) classes.add(c);
        else classes.delete(c);
        return Boolean(force);
      }
    },
    focus() {
      this.focused = true;
    },
    select() {},
    setAttribute(name, val) {
      attrs.set(name, String(val));
    },
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    appendChild(child) {
      child.parentElement = this;
      children.push(child);
      return child;
    },
    remove() {
      if (this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
      }
    },
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {}
  };
  return el;
}

function createSitRepDom() {
  const docListeners = new Map();
  const elements = new Map();
  const ids = [
    "sitrep-split-wrap",
    "btn-copy-sitrep",
    "btn-sitrep-menu",
    "sitrep-action-menu",
    "btn-email-sitrep",
    "sitrep-email-admin-badge",
    "sitrep-email-admin-hint",
    "modal-sitrep",
    "sitrep-recipient-input",
    "sitrep-notes-input",
    "sitrep-preview-summary",
    "btn-submit-sitrep",
    "toast-container",
    "modal-shared-dialog",
    "shared-dialog-title",
    "shared-dialog-message",
    "shared-dialog-form",
    "shared-dialog-input-wrap",
    "shared-dialog-input",
    "shared-dialog-textarea-wrap",
    "shared-dialog-textarea",
    "shared-dialog-error",
    "shared-dialog-confirm-btn",
    "shared-dialog-cancel-btn",
    "shared-dialog-close-btn"
  ];
  for (const id of ids) {
    elements.set(id, createFakeElement(id));
  }

  // Establish DOM hierarchy for sitrep-split-wrap
  const wrap = elements.get("sitrep-split-wrap");
  wrap.appendChild(elements.get("btn-copy-sitrep"));
  wrap.appendChild(elements.get("btn-sitrep-menu"));
  const menu = elements.get("sitrep-action-menu");
  menu.hidden = true;
  menu.appendChild(elements.get("btn-email-sitrep"));
  menu.appendChild(elements.get("sitrep-email-admin-hint"));
  wrap.appendChild(menu);

  elements.get("btn-sitrep-menu").setAttribute("aria-expanded", "false");
  const modalSitrep = elements.get("modal-sitrep");
  modalSitrep.style.display = "none";
  modalSitrep.setAttribute("aria-hidden", "true");

  const doc = {
    body: {
      style: {},
      classList: {
        add() {},
        remove() {}
      },
      appendChild() {}
    },
    activeElement: null,
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement(tag) {
      return createFakeElement("", tag.toUpperCase());
    },
    querySelectorAll() {
      return [];
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(type, event) {
      const list = docListeners.get(type) || [];
      for (const fn of [...list]) {
        fn(event);
      }
    },
    contains() {
      return true;
    }
  };

  return { doc, elements };
}

const SAMPLE_ALERTS = [
  {
    id: "alert-1",
    event: "Tornado Warning",
    severity: "Extreme",
    affectedFacilityIds: ["fac-1", "fac-2"],
    isBasinWide: false,
    expires: "2026-12-25T20:00:00Z",
    telemetry: { maxHailSize: '1.75"', hailLabel: "Golf Ball", maxWindGust: "75 mph" },
    headline: "Tornado Warning for Central Plains Sector"
  },
  {
    id: "alert-2",
    event: "Hurricane Watch",
    severity: "Severe",
    affectedFacilityIds: [],
    isBasinWide: true,
    expires: null,
    headline: "Basin-wide tropical system watch"
  }
];

const SAMPLE_FACILITIES = [
  { id: "fac-1", name: "Facility 102" },
  { id: "fac-2", name: "Facility 204" },
  { id: "fac-3", name: "Facility 308" }
];

test("formatSitRepText formats threats, facilities, telemetry, notes, and command map link consistently", async () => {
  const { formatSitRepText } = await import("../src/alerts/alerts.js");
  const text = formatSitRepText({
    alerts: SAMPLE_ALERTS,
    facilities: SAMPLE_FACILITIES,
    notes: "Generators active at Facility 102",
    issuedAt: "2026-12-25 14:30 UTC",
    origin: "https://alerts.example.com"
  });

  assert.match(text, /REGION ALERTS MISSION CONTROL - SITUATION REPORT/);
  assert.match(text, /Issued: 2026-12-25 14:30 UTC/);
  assert.match(text, /Active Threats: 2/);
  assert.match(text, /Monitored Facilities: 3/);
  assert.match(text, /Commander Notes: Generators active at Facility 102/);
  assert.match(text, /1\. Tornado Warning \[EXTREME\]/);
  assert.match(text, /2 Facility\/Facilities Impacted/);
  assert.match(text, /Hail: 1\.75" \(Golf Ball\)/);
  assert.match(text, /Max Wind: 75 mph/);
  assert.match(text, /2\. Hurricane Watch \[SEVERE\]/);
  assert.match(text, /Enterprise-Wide/);
  assert.match(text, /Expires: Until Further Notice/);
  assert.match(text, /Live Command Map: https:\/\/alerts\.example\.com\//);
});

test("copySitRep copies formatted report to clipboard, falls back to dialog on failure, and toasts when empty", async () => {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origNavigator = globalThis.navigator;
  const { doc, elements } = createSitRepDom();

  let copiedText = "";
  globalThis.document = doc;
  globalThis.window = {
    location: { origin: "https://alerts.example.com" },
    addEventListener() {},
    removeEventListener() {}
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: {
        async writeText(val) {
          copiedText = val;
        }
      }
    }
  });

  try {
    const { state } = await import("../src/core/state.js");
    const { copySitRep } = await import("../src/alerts/alerts.js");

    // 1. Empty alerts -> informative toast, no clipboard write
    state.currentAlerts = [];
    state.currentFacilities = SAMPLE_FACILITIES;
    await copySitRep();
    assert.equal(copiedText, "");
    assert.equal(elements.get("toast-container").children.length, 1);
    assert.match(elements.get("toast-container").children[0].innerHTML, /No active alerts/);

    // 2. Active alerts -> clipboard write + success toast
    state.currentAlerts = SAMPLE_ALERTS;
    await copySitRep();
    assert.match(copiedText, /Tornado Warning \[EXTREME\]/);
    assert.match(copiedText, /Active Threats: 2/);
    assert.match(elements.get("toast-container").children[1].innerHTML, /copied to clipboard/);

    // 3. Clipboard failure -> falls back to showCopyTextDialog
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          async writeText() {
            throw new Error("Permission denied");
          }
        }
      }
    });

    // Click cancel immediately when dialog opens
    const cancelBtn = elements.get("shared-dialog-cancel-btn");
    let cancelHandler = null;
    cancelBtn.addEventListener = (type, fn) => {
      if (type === "click") cancelHandler = fn;
    };

    const fallbackPromise = copySitRep();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(elements.get("shared-dialog-title").textContent, "Copy Situation Report");
    assert.match(elements.get("shared-dialog-textarea").value, /Tornado Warning \[EXTREME\]/);
    assert.ok(typeof cancelHandler === "function", "fallback dialog should wire cancel handler");
    cancelHandler();
    await fallbackPromise;
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNavigator });
  }
});

test("emailSitRep enforces admin role, prefills recipient, updates counts, and opens #modal-sitrep via openModal", async () => {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const { doc, elements } = createSitRepDom();

  globalThis.document = doc;
  globalThis.window = {
    location: { origin: "https://alerts.example.com" },
    addEventListener() {},
    removeEventListener() {}
  };

  try {
    const { state } = await import("../src/core/state.js");
    const { emailSitRep, closeSitRepModal } = await import("../src/alerts/alerts.js");

    state.currentAlerts = SAMPLE_ALERTS;
    state.currentFacilities = SAMPLE_FACILITIES;

    // 1. Non-admin user -> warning toast, modal stays closed
    state.currentUser = { uid: "u-std", email: "operator@agency.gov", role: "user" };
    emailSitRep();
    assert.equal(elements.get("modal-sitrep").style.display, "none");
    assert.equal(elements.get("modal-sitrep").getAttribute("aria-hidden"), "true");
    assert.match(elements.get("toast-container").children[0].innerHTML, /restricted to Administrator/);

    // 2. Admin user -> opens modal, prefills email, updates live counts
    state.currentUser = { uid: "u-admin", email: "commander@agency.gov", role: "admin" };
    emailSitRep();
    assert.equal(elements.get("modal-sitrep").style.display, "flex");
    assert.equal(elements.get("modal-sitrep").getAttribute("aria-hidden"), "false");
    assert.equal(elements.get("sitrep-recipient-input").value, "commander@agency.gov");
    assert.equal(elements.get("sitrep-preview-summary").textContent, "Active Threats: 2 | Monitored Facilities: 3");

    // 3. Closing modal restores aria-hidden="true"
    closeSitRepModal();
    assert.equal(elements.get("modal-sitrep").style.display, "none");
    assert.equal(elements.get("modal-sitrep").getAttribute("aria-hidden"), "true");
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
  }
});

test("toggleSitRepMenu manages aria-expanded, role indicators, outside click, and Escape dismissal", async () => {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const { doc, elements } = createSitRepDom();

  globalThis.document = doc;
  globalThis.window = {
    location: { origin: "https://alerts.example.com" },
    addEventListener() {},
    removeEventListener() {}
  };

  try {
    const { state } = await import("../src/core/state.js");
    const { toggleSitRepMenu, closeSitRepMenu } = await import("../src/alerts/alerts.js");

    state.currentAlerts = SAMPLE_ALERTS;
    state.currentFacilities = SAMPLE_FACILITIES;
    state.currentUser = { uid: "u-std", email: "operator@agency.gov", role: "user" };

    // Open menu as non-admin
    toggleSitRepMenu({ stopPropagation() {} });
    assert.equal(elements.get("sitrep-action-menu").hidden, false);
    assert.equal(elements.get("btn-sitrep-menu").getAttribute("aria-expanded"), "true");
    assert.equal(elements.get("btn-email-sitrep").classList.contains("is-restricted"), true);
    assert.equal(elements.get("sitrep-email-admin-badge").textContent, "Admin Only");
    assert.equal(elements.get("sitrep-email-admin-hint").hidden, false);

    // Escape closes menu and restores focus to toggle button
    let prevented = false;
    doc.dispatchEvent("keydown", {
      key: "Escape",
      preventDefault() {
        prevented = true;
      },
      stopPropagation() {}
    });
    assert.equal(prevented, true);
    assert.equal(elements.get("sitrep-action-menu").hidden, true);
    assert.equal(elements.get("btn-sitrep-menu").getAttribute("aria-expanded"), "false");
    assert.equal(elements.get("btn-sitrep-menu").focused, true);

    // Open menu as admin -> hint hidden, badge says Admin
    state.currentUser = { uid: "u-admin", email: "commander@agency.gov", role: "admin" };
    toggleSitRepMenu({ stopPropagation() {} });
    assert.equal(elements.get("sitrep-action-menu").hidden, false);
    assert.equal(elements.get("btn-email-sitrep").classList.contains("is-restricted"), false);
    assert.equal(elements.get("sitrep-email-admin-badge").textContent, "Admin");
    assert.equal(elements.get("sitrep-email-admin-hint").hidden, true);

    // Outside click closes menu
    const outsideEl = createFakeElement("outside");
    doc.dispatchEvent("click", { target: outsideEl });
    assert.equal(elements.get("sitrep-action-menu").hidden, true);
    assert.equal(elements.get("btn-sitrep-menu").getAttribute("aria-expanded"), "false");

    closeSitRepMenu();
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
  }
});

test("submitSitRepEmail sends shared plaintext formatter output to POST /api/email/send", async () => {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origFetch = globalThis.fetch;
  const { doc, elements } = createSitRepDom();

  let capturedRequest = null;
  globalThis.document = doc;
  globalThis.window = {
    location: { origin: "https://alerts.example.com" },
    addEventListener() {},
    removeEventListener() {}
  };
  globalThis.fetch = async (url, opts) => {
    capturedRequest = { url, opts, body: JSON.parse(opts.body) };
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      async json() {
        return { success: true };
      },
      async text() {
        return JSON.stringify({ success: true });
      }
    };
  };

  try {
    const { state } = await import("../src/core/state.js");
    const { submitSitRepEmail } = await import("../src/alerts/alerts.js");

    state.authToken = "test-token";
    state.currentUser = { uid: "u-admin", email: "commander@agency.gov", role: "admin" };
    state.currentAlerts = SAMPLE_ALERTS;
    state.currentFacilities = SAMPLE_FACILITIES;

    elements.get("sitrep-recipient-input").value = "ops@agency.gov";
    elements.get("sitrep-notes-input").value = "Shift dismissed at 15:00.";

    await submitSitRepEmail();

    assert.ok(capturedRequest, "should POST to /api/email/send");
    assert.match(capturedRequest.url, /\/api\/email\/send$/);
    assert.equal(capturedRequest.opts.method, "POST");
    assert.equal(capturedRequest.body.to, "ops@agency.gov");
    assert.match(capturedRequest.body.subject, /2 Active Threat\(s\)/);
    assert.match(capturedRequest.body.text, /Commander Notes: Shift dismissed at 15:00\./);
    assert.match(capturedRequest.body.text, /Live Command Map: https:\/\/alerts\.example\.com\//);
    assert.match(capturedRequest.body.html, /Shift dismissed at 15:00\./);
    assert.equal(elements.get("sitrep-notes-input").value, "");
    assert.equal(elements.get("btn-submit-sitrep").disabled, false);
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.fetch = origFetch;
  }
});
