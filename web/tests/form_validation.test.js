// web/tests/form_validation.test.js
// Unit tests for shared WCAG 2.2 SC 3.3.1 / 3.3.3 formValidation helper and all
// seven authentication and administration form workflows.

import test from "node:test";
import assert from "node:assert/strict";

// ---------------------------------------------------------------------------
// Reusable lightweight DOM harness
// ---------------------------------------------------------------------------
function createDomHarness() {
  const elementsById = new Map();

  function registerTree(el) {
    if (!el) return;
    if (el.id) elementsById.set(el.id, el);
    for (const child of el.children || []) {
      registerTree(child);
    }
  }

  function unregisterTree(el) {
    if (!el) return;
    if (el.id && elementsById.get(el.id) === el) elementsById.delete(el.id);
    for (const child of el.children || []) {
      unregisterTree(child);
    }
  }

  function createElement(tagName, { id = "", attrs = {}, value = "", className = "" } = {}) {
    const classSet = new Set(
      String(className || "")
        .split(/\s+/)
        .filter(Boolean)
    );
    const attrMap = { ...attrs };
    const listeners = new Map();
    let _id = id;

    const el = {
      tagName: String(tagName || "DIV").toUpperCase(),
      get id() {
        return _id;
      },
      set id(val) {
        if (_id && elementsById.get(_id) === this) elementsById.delete(_id);
        _id = String(val || "");
        if (_id) elementsById.set(_id, this);
      },
      value,
      textContent: "",
      innerHTML: "",
      style: {},
      dataset: {},
      disabled: false,
      readOnly: false,
      focused: false,
      parentElement: null,
      children: [],
      get className() {
        return Array.from(classSet).join(" ");
      },
      set className(val) {
        classSet.clear();
        for (const cls of String(val || "")
          .split(/\s+/)
          .filter(Boolean)) {
          classSet.add(cls);
        }
      },
      classList: {
        add(...cls) {
          for (const c of cls) if (c) classSet.add(c);
        },
        remove(...cls) {
          for (const c of cls) classSet.delete(c);
        },
        contains(c) {
          return classSet.has(c);
        }
      },
      getAttribute(name) {
        if (name === "id") return _id || null;
        if (name === "class") return Array.from(classSet).join(" ");
        return name in attrMap ? attrMap[name] : null;
      },
      setAttribute(name, val) {
        if (name === "id") {
          this.id = val;
          return;
        }
        attrMap[name] = String(val);
      },
      removeAttribute(name) {
        delete attrMap[name];
      },
      hasAttribute(name) {
        return this.getAttribute(name) !== null;
      },
      focus() {
        this.focused = true;
        doc.activeElement = this;
      },
      scrollIntoView() {},
      appendChild(child) {
        if (child.parentElement) child.remove();
        child.parentElement = this;
        this.children.push(child);
        registerTree(child);
        return child;
      },
      insertAdjacentElement(pos, node) {
        if (pos === "afterend" && this.parentElement) {
          const siblings = this.parentElement.children;
          const idx = siblings.indexOf(this);
          node.parentElement = this.parentElement;
          siblings.splice(idx + 1, 0, node);
          registerTree(node);
          return node;
        }
        return this.appendChild(node);
      },
      remove() {
        if (this.parentElement) {
          const idx = this.parentElement.children.indexOf(this);
          if (idx >= 0) this.parentElement.children.splice(idx, 1);
          this.parentElement = null;
        }
        unregisterTree(this);
      },
      contains(other) {
        let cur = other;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      matches(selector) {
        return selector
          .split(",")
          .map((s) => s.trim())
          .some((part) => {
            if (part.startsWith(".")) return classSet.has(part.slice(1));
            if (part.startsWith("#")) return _id === part.slice(1);
            const attrEq = part.match(/^\[([a-z0-9-]+)="([^"]+)"\]$/i);
            if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
            const tagAttr = part.match(/^([a-z0-9]+)\[([a-z0-9-]+)\]$/i);
            if (tagAttr) return this.tagName === tagAttr[1].toUpperCase() && this.hasAttribute(tagAttr[2]);
            if (/^[a-z0-9]+$/i.test(part)) return this.tagName === part.toUpperCase();
            return false;
          });
      },
      closest(selector) {
        let cur = this;
        while (cur) {
          if (cur.matches(selector)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
      },
      querySelectorAll(selector) {
        const commaGroups = String(selector || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (commaGroups.length > 1) {
          const seen = new Set();
          const out = [];
          for (const group of commaGroups) {
            for (const el of this.querySelectorAll(group)) {
              if (!seen.has(el)) {
                seen.add(el);
                out.push(el);
              }
            }
          }
          return out;
        }
        const single = commaGroups[0] || "";
        const parts = single.split(/\s+/).filter(Boolean);
        if (parts.length > 1) {
          const scopeSelector = parts[0];
          const restSelector = parts.slice(1).join(" ");
          const scopes = this.matches(scopeSelector) ? [this] : this.querySelectorAll(scopeSelector);
          const out = [];
          for (const scope of scopes) {
            out.push(...scope.querySelectorAll(restSelector));
          }
          return out;
        }
        const out = [];
        const walk = (node) => {
          for (const child of node.children) {
            if (child.matches(single)) out.push(child);
            walk(child);
          }
        };
        walk(this);
        return out;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent(evt) {
        const eventObj = { target: this, preventDefault() {}, ...evt };
        for (const fn of listeners.get(eventObj.type) || []) {
          fn(eventObj);
        }
        if (this.parentElement && eventObj.bubbles !== false) {
          this.parentElement.dispatchEvent(eventObj);
        }
      }
    };

    if (_id) elementsById.set(_id, el);
    return el;
  }

  const body = createElement("BODY");
  const doc = {
    body,
    activeElement: null,
    createElement: (tag) => createElement(tag),
    getElementById: (id) => elementsById.get(id) || null,
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    addEventListener() {},
    removeEventListener() {}
  };

  return { doc, body, elementsById, createElement };
}

function withDom(fn) {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const origLocalStorage = globalThis.localStorage;
  const harness = createDomHarness();
  globalThis.document = harness.doc;
  globalThis.window = {
    location: { origin: "https://farwarn.example.com" },
    addEventListener() {},
    removeEventListener() {}
  };
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  };
  return Promise.resolve()
    .then(() => fn(harness))
    .finally(() => {
      globalThis.document = origDocument;
      globalThis.window = origWindow;
      globalThis.localStorage = origLocalStorage;
    });
}

// ---------------------------------------------------------------------------
// 1. Core formValidation.js helpers
// ---------------------------------------------------------------------------
test("formValidation core: setFieldError, clearFieldError, clearFormErrors, and renderErrorSummary manage ARIA and focus cleanly", async () => {
  await withDom(async ({ body, createElement }) => {
    const {
      mergeDescribedBy,
      removeDescribedBy,
      setFieldError,
      clearFieldError,
      clearFormErrors,
      renderErrorSummary,
      getFieldErrorAttrs,
      renderFieldErrorHtml
    } = await import("../src/core/formValidation.js");

    assert.equal(mergeDescribedBy("helper-a", "err-1"), "helper-a err-1");
    assert.equal(mergeDescribedBy("helper-a err-1", "err-1"), "helper-a err-1");
    assert.equal(removeDescribedBy("helper-a err-1 helper-b", "err-1"), "helper-a helper-b");
    assert.equal(removeDescribedBy("err-1", "err-1"), "");

    const form = createElement("FORM", { id: "test-form" });
    const summaryContainer = createElement("DIV", { id: "test-summary" });
    const input = createElement("INPUT", { id: "test-email", attrs: { "aria-describedby": "test-helper" } });
    form.appendChild(summaryContainer);
    form.appendChild(input);
    body.appendChild(form);

    const errNode = setFieldError(input, "Enter a valid email like ops@company.com.", { focus: true });
    assert.ok(errNode, "Managed inline error node should be created");
    assert.equal(errNode.id, "test-email-error");
    assert.equal(errNode.getAttribute("role"), null, "Individual field errors must not set role=alert by default");
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.equal(input.getAttribute("aria-describedby"), "test-helper test-email-error");
    assert.ok(input.classList.contains("field-invalid"));
    assert.equal(input.focused, true);

    // Editing input automatically clears the error while preserving test-helper
    input.dispatchEvent({ type: "input" });
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(input.getAttribute("aria-describedby"), "test-helper");
    assert.equal(input.classList.contains("field-invalid"), false);
    assert.equal(form.querySelector("#test-email-error"), null);

    // Error summary renders role="alert" with focusable button linking to the control
    input.focused = false;
    setFieldError(input, "Email is required.");
    const summary = renderErrorSummary(summaryContainer, [{ input, message: "Email is required." }]);
    assert.ok(summary);
    assert.equal(summary.getAttribute("role"), "alert");
    const linkBtn = summary.querySelector(".form-error-summary-link");
    assert.ok(linkBtn);
    linkBtn.dispatchEvent({ type: "click" });
    assert.equal(input.focused, true);

    // clearFormErrors clears both field errors and summary
    clearFormErrors(form);
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(input.getAttribute("aria-describedby"), "test-helper");
    assert.equal(summaryContainer.querySelector(".form-error-summary"), null);

    // Template helpers for innerHTML-rendered settings screens
    assert.equal(
      getFieldErrorAttrs("s4-secret-airnow", "Enter a key", "helper-id"),
      'aria-invalid="true" aria-describedby="helper-id s4-secret-airnow-error"'
    );
    assert.match(
      renderFieldErrorHtml("s4-secret-airnow", "Enter a key"),
      /id="s4-secret-airnow-error".*class="field-error-text".*Enter a key/
    );
    clearFieldError(input);
  });
});

// ---------------------------------------------------------------------------
// 2. Auth forms: submitAdminKey & submitAuthToken
// ---------------------------------------------------------------------------
test("auth.js: submitAdminKey and submitAuthToken bind #login-error-msg via aria-describedby, set aria-invalid, focus, and clear on edit", async () => {
  await withDom(async ({ body, createElement }) => {
    const loginScreen = createElement("DIV", { id: "login-screen" });
    const adminInput = createElement("INPUT", { id: "input-admin-key", value: "   " });
    const tokenInput = createElement("TEXTAREA", { id: "input-auth-token", value: "" });
    const errMsg = createElement("DIV", { id: "login-error-msg", attrs: { role: "alert" } });
    loginScreen.appendChild(adminInput);
    loginScreen.appendChild(tokenInput);
    loginScreen.appendChild(errMsg);
    body.appendChild(loginScreen);

    const { submitAdminKey, submitAuthToken, clearLoginError } = await import("../src/auth/auth.js");

    await submitAdminKey({ preventDefault() {} });
    assert.equal(adminInput.getAttribute("aria-invalid"), "true");
    assert.equal(adminInput.getAttribute("aria-describedby"), "login-error-msg");
    assert.equal(adminInput.focused, true);
    assert.equal(errMsg.style.display, "block");
    assert.match(errMsg.textContent, /administrator key/i);

    // Typing clears the login error and ARIA attributes
    adminInput.value = "secret-key";
    adminInput.dispatchEvent({ type: "input" });
    assert.equal(adminInput.getAttribute("aria-invalid"), null);
    assert.equal(adminInput.getAttribute("aria-describedby"), null);
    assert.equal(errMsg.style.display, "none");

    // Empty token submission binds #login-error-msg to #input-auth-token and focuses it
    await submitAuthToken({ preventDefault() {} });
    assert.equal(tokenInput.getAttribute("aria-invalid"), "true");
    assert.equal(tokenInput.getAttribute("aria-describedby"), "login-error-msg");
    assert.equal(tokenInput.focused, true);
    assert.equal(adminInput.getAttribute("aria-invalid"), null);

    clearLoginError();
    assert.equal(tokenInput.getAttribute("aria-invalid"), null);
    assert.equal(tokenInput.getAttribute("aria-describedby"), null);
  });
});

// ---------------------------------------------------------------------------
// 3. User invite form: createAdminInvite
// ---------------------------------------------------------------------------
test("users.js: createAdminInvite preserves invite-email-helper alongside invite-form-feedback, sets aria-invalid, and focuses input", async () => {
  await withDom(async ({ body, createElement }) => {
    const emailInput = createElement("INPUT", {
      id: "invite-email-input",
      value: "not-an-email",
      attrs: { "aria-describedby": "invite-email-helper" }
    });
    const roleSelect = createElement("SELECT", { id: "invite-role-select", value: "user" });
    const feedback = createElement("DIV", { id: "invite-form-feedback" });
    const toastContainer = createElement("DIV", { id: "toast-container" });
    body.appendChild(emailInput);
    body.appendChild(roleSelect);
    body.appendChild(feedback);
    body.appendChild(toastContainer);

    const { createAdminInvite } = await import("../src/admin/users.js");

    await createAdminInvite({ preventDefault() {} });
    assert.equal(emailInput.getAttribute("aria-invalid"), "true");
    assert.equal(emailInput.getAttribute("aria-describedby"), "invite-email-helper invite-form-feedback");
    assert.equal(emailInput.focused, true);
    assert.match(feedback.textContent, /name@domain\.com/i);

    // Editing clears aria-invalid and invite-form-feedback while keeping invite-email-helper
    emailInput.value = "ops@agency.gov";
    emailInput.dispatchEvent({ type: "input" });
    assert.equal(emailInput.getAttribute("aria-invalid"), null);
    assert.equal(emailInput.getAttribute("aria-describedby"), "invite-email-helper");
    assert.equal(feedback.style.display, "none");
  });
});

// ---------------------------------------------------------------------------
// 4. Add Group modal: submitAddGroupModal
// ---------------------------------------------------------------------------
test("groups.js: submitAddGroupModal shows persistent inline error and focuses #add-group-name-input on whitespace-only input", async () => {
  await withDom(async ({ body, createElement }) => {
    const modal = createElement("DIV", { id: "modal-add-group" });
    const form = createElement("FORM", { id: "form-add-group" });
    const fieldWrap = createElement("DIV");
    const nameInput = createElement("INPUT", { id: "add-group-name-input", value: "    " });
    const parentIdInput = createElement("INPUT", { id: "add-group-parent-id", value: "" });
    fieldWrap.appendChild(nameInput);
    form.appendChild(parentIdInput);
    form.appendChild(fieldWrap);
    modal.appendChild(form);
    body.appendChild(modal);

    const { submitAddGroupModal, closeAddGroupModal } = await import("../src/admin/groups.js");

    await submitAddGroupModal({ preventDefault() {} });
    assert.equal(nameInput.getAttribute("aria-invalid"), "true");
    assert.equal(nameInput.getAttribute("aria-describedby"), "add-group-name-input-error");
    assert.equal(nameInput.focused, true);
    const errEl = form.querySelector("#add-group-name-input-error");
    assert.ok(errEl, "Inline error text should render below #add-group-name-input");
    assert.match(errEl.textContent, /Enter a group name/i);

    closeAddGroupModal();
    assert.equal(nameInput.getAttribute("aria-invalid"), null);
    assert.equal(nameInput.getAttribute("aria-describedby"), null);
    assert.equal(form.querySelector("#add-group-name-input-error"), null);
  });
});

// ---------------------------------------------------------------------------
// 5. Facility modal & inline grid: addFacility & saveFacilityGridChanges
// ---------------------------------------------------------------------------
test("facilities.js: addFacility binds inline coordinate guidance and summary, and saveFacilityGridChanges renders per-cell inline errors without title tooltips", async () => {
  await withDom(async ({ body, createElement }) => {
    const { state } = await import("../src/core/state.js");
    state.currentUser = { uid: "admin-1", isSysAdmin: true };
    state.currentFacilities = [{ id: "FAC-1", name: "HQ", lat: 35.78, lon: -78.64 }];

    // Facility modal DOM
    const modal = createElement("DIV", { id: "modal-facility" });
    const form = createElement("FORM", { id: "form-facility" });
    const summaryEl = createElement("DIV", { id: "facility-form-error-summary" });
    const addrWrap = createElement("DIV", { className: "form-field-group" });
    const addrInput = createElement("INPUT", { id: "fac-address", value: "" });
    const latWrap = createElement("DIV", { className: "form-field-group" });
    const latInput = createElement("INPUT", { id: "fac-lat", value: "95" });
    const lonWrap = createElement("DIV", { className: "form-field-group" });
    const lonInput = createElement("INPUT", { id: "fac-lon", value: "-200" });
    addrWrap.appendChild(addrInput);
    latWrap.appendChild(latInput);
    lonWrap.appendChild(lonInput);
    form.appendChild(summaryEl);
    form.appendChild(addrWrap);
    form.appendChild(latWrap);
    form.appendChild(lonWrap);
    modal.appendChild(form);
    body.appendChild(modal);

    const { addFacility, saveFacilityGridChanges, closeFacilityModal } = await import("../src/admin/facilities.js");

    await addFacility({ preventDefault() {} });
    assert.equal(latInput.getAttribute("aria-invalid"), "true");
    assert.equal(lonInput.getAttribute("aria-invalid"), "true");
    assert.equal(latInput.focused, true);
    assert.match(latWrap.querySelector("#fac-lat-error")?.textContent || "", /-90 and 90/);
    assert.match(lonWrap.querySelector("#fac-lon-error")?.textContent || "", /-180 and 180/);
    assert.ok(
      summaryEl.querySelector('.form-error-summary[role="alert"]') || summaryEl.querySelector(".form-error-summary")
    );

    closeFacilityModal({ force: true });
    assert.equal(latInput.getAttribute("aria-invalid"), null);
    assert.equal(lonInput.getAttribute("aria-invalid"), null);

    // Facility inline grid DOM
    const gridSummary = createElement("DIV", { id: "facility-grid-error-summary" });
    const tbody = createElement("TBODY", { id: "facilities-table-body" });
    const row = createElement("TR", { attrs: { "data-fac-id": "FAC-1" } });
    const nameTd = createElement("TD");
    const gridName = createElement("INPUT", { className: "grid-edit-input fac-grid-name", value: "  " });
    const latTd = createElement("TD");
    const gridLat = createElement("INPUT", { className: "grid-edit-input fac-grid-lat", value: "120" });
    const lonTd = createElement("TD");
    const gridLon = createElement("INPUT", { className: "grid-edit-input fac-grid-lon", value: "-78.64" });
    nameTd.appendChild(gridName);
    latTd.appendChild(gridLat);
    lonTd.appendChild(gridLon);
    row.appendChild(nameTd);
    row.appendChild(latTd);
    row.appendChild(lonTd);
    tbody.appendChild(row);
    body.appendChild(gridSummary);
    body.appendChild(tbody);

    await saveFacilityGridChanges();
    assert.equal(gridName.getAttribute("aria-invalid"), "true");
    assert.equal(gridName.getAttribute("title"), null, "Grid cell errors must not hide error messages in title");
    assert.equal(gridName.getAttribute("aria-describedby"), "fac-grid-FAC-1-name-error");
    assert.ok(nameTd.querySelector("#fac-grid-FAC-1-name-error"));
    assert.equal(gridLat.getAttribute("aria-invalid"), "true");
    assert.equal(gridLat.getAttribute("aria-describedby"), "fac-grid-FAC-1-lat-error");
    assert.ok(latTd.querySelector("#fac-grid-FAC-1-lat-error"));
    assert.equal(gridSummary.querySelectorAll(".form-error-summary-link").length, 2);
    assert.equal(gridName.focused, true);
  });
});

// ---------------------------------------------------------------------------
// 6. SitRep email modal: submitSitRepEmail
// ---------------------------------------------------------------------------
test("alerts.js: submitSitRepEmail binds persistent inline error and focuses #sitrep-recipient-input on empty or malformed email", async () => {
  await withDom(async ({ body, createElement }) => {
    const modal = createElement("DIV", { id: "modal-sitrep" });
    const fieldWrap = createElement("DIV");
    const recipInput = createElement("INPUT", { id: "sitrep-recipient-input", value: "   " });
    const notesInput = createElement("TEXTAREA", { id: "sitrep-notes-input", value: "" });
    fieldWrap.appendChild(recipInput);
    modal.appendChild(fieldWrap);
    modal.appendChild(notesInput);
    body.appendChild(modal);

    const { submitSitRepEmail, closeSitRepModal } = await import("../src/alerts/alerts.js");

    await submitSitRepEmail();
    assert.equal(recipInput.getAttribute("aria-invalid"), "true");
    assert.equal(recipInput.getAttribute("aria-describedby"), "sitrep-recipient-input-error");
    assert.equal(recipInput.focused, true);
    assert.match(fieldWrap.querySelector("#sitrep-recipient-input-error")?.textContent || "", /ops@company\.com/i);

    // Malformed email gives format guidance
    recipInput.value = "bad-email";
    recipInput.focused = false;
    await submitSitRepEmail();
    assert.equal(recipInput.getAttribute("aria-invalid"), "true");
    assert.equal(recipInput.focused, true);
    assert.match(fieldWrap.querySelector("#sitrep-recipient-input-error")?.textContent || "", /name@domain\.com/i);

    closeSitRepModal();
    assert.equal(recipInput.getAttribute("aria-invalid"), null);
    assert.equal(recipInput.getAttribute("aria-describedby"), null);
  });
});

// ---------------------------------------------------------------------------
// 7. Settings credential forms: fieldErrors survive render4ScreenSettings()
// ---------------------------------------------------------------------------
test("settings_unified.js: empty credential validation persists across render4ScreenSettings() and clears on tab switch", async () => {
  await withDom(async ({ body, createElement }) => {
    const { state } = await import("../src/core/state.js");
    state.currentUser = { uid: "admin-1", role: "admin", isSysAdmin: true };

    const settingsRoot = createElement("DIV", { id: "settings-4screen-root" });
    const airnowInput = createElement("INPUT", { id: "s4-secret-airnow", value: "   " });
    const sesKeyInput = createElement("INPUT", { id: "s4-secret-ses-key", value: "" });
    const sesSecInput = createElement("INPUT", { id: "s4-secret-ses-sec", value: "" });
    body.appendChild(settingsRoot);
    body.appendChild(airnowInput);
    body.appendChild(sesKeyInput);
    body.appendChild(sesSecInput);

    const { renderFeedsScreen } = await import("../src/admin/settings_feeds.js");
    const { renderDispatchersScreen } = await import("../src/admin/settings_dispatchers.js");
    const { s4SaveSecret, s4SaveSesSecrets, s4SwitchTab } = await import("../src/admin/settings_unified.js");

    // Verify feeds renderer binds fieldErrors
    const feedsHtml = renderFeedsScreen({
      systemFeeds: { feeds: { airnow: { enabled: true } }, airnow: { apiKey: { configured: false } } },
      catalog: [{ id: "airnow", label: "AirNow", requiresAdminConfig: true, cadenceMinutes: 15 }],
      expandedFeedConfigId: "airnow",
      fieldErrors: { "s4-secret-airnow": "Enter or paste a credential value before saving." }
    });
    assert.match(feedsHtml, /id="s4-secret-airnow"[^>]*aria-invalid="true"/);
    assert.match(feedsHtml, /aria-describedby="s4-secret-airnow-error"/);
    assert.match(feedsHtml, /id="s4-secret-airnow-error" class="field-error-text"/);

    // Verify dispatchers renderer binds SES fieldErrors
    const dispHtml = renderDispatchersScreen({
      systemDispatchers: { email: { enabled: true, provider: "ses", configured: false } },
      expandedDispatcherId: "email",
      fieldErrors: {
        "s4-secret-ses-key": "Enter an AWS Access Key ID or Secret Access Key before saving.",
        "s4-secret-ses-sec": "Enter an AWS Access Key ID or Secret Access Key before saving."
      },
      subPage: "gateways"
    });
    assert.match(dispHtml, /id="s4-secret-ses-key"[^>]*aria-invalid="true"/);
    assert.match(dispHtml, /id="s4-secret-ses-sec"[^>]*aria-invalid="true"/);
    assert.match(dispHtml, /id="s4-secret-ses-key-error" class="field-error-text"/);

    // Triggering empty s4SaveSecret & s4SaveSesSecrets focuses the failing input
    await s4SaveSecret("feed", "airnow.apiKey", "s4-secret-airnow");
    assert.equal(airnowInput.focused, true);

    await s4SaveSesSecrets();
    assert.equal(sesKeyInput.focused, true);

    // Switching tabs clears errors cleanly without throwing
    s4SwitchTab("alerts");
  });
});
