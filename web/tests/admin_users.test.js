// web/tests/admin_users.test.js
// Unit tests for multi-email invites, inline role controls, self-session guard,
// and in-flight busy states in web/src/admin/users.js.

import test from "node:test";
import assert from "node:assert/strict";

// ---------------------------------------------------------------------------
// Minimal DOM stub for admin/users.js + dialogs.js + utils.js
// ---------------------------------------------------------------------------
function createStubElement(tagName, { id = "", attrs = {}, dataset = {}, value = "", textContent = "" } = {}) {
  const listeners = new Map();
  const classSet = new Set();
  const el = {
    tagName: String(tagName || "DIV").toUpperCase(),
    id,
    attrs: { ...attrs },
    dataset: { ...dataset },
    children: [],
    parentElement: null,
    value,
    textContent,
    innerHTML: "",
    disabled: false,
    className: "",
    style: {},
    classList: {
      add(...cls) {
        cls.forEach((c) => {
          classSet.add(c);
        });
      },
      remove(...cls) {
        cls.forEach((c) => {
          classSet.delete(c);
        });
      },
      contains(c) {
        return classSet.has(c);
      },
      toggle(c, force) {
        if (force === undefined) {
          if (classSet.has(c)) {
            classSet.delete(c);
            return false;
          }
          classSet.add(c);
          return true;
        }
        if (force) classSet.add(c);
        else classSet.delete(c);
        return Boolean(force);
      }
    },
    getAttribute(name) {
      if (name in this.attrs) return this.attrs[name];
      if (name.startsWith("data-")) {
        const camel = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        return camel in this.dataset ? this.dataset[camel] : null;
      }
      return null;
    },
    setAttribute(name, val) {
      this.attrs[name] = String(val);
    },
    removeAttribute(name) {
      delete this.attrs[name];
    },
    focus() {},
    remove() {},
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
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
          const tagAndAttrEq = part.match(/^([a-z0-9]+)\[([a-z0-9-]+)="([^"]+)"\]$/i);
          if (tagAndAttrEq) {
            return (
              this.tagName === tagAndAttrEq[1].toUpperCase() && this.getAttribute(tagAndAttrEq[2]) === tagAndAttrEq[3]
            );
          }
          const tagAndAttr = part.match(/^([a-z0-9]+)\[([a-z0-9-]+)\]$/i);
          if (tagAndAttr) {
            return this.tagName === tagAndAttr[1].toUpperCase() && this.hasAttribute(tagAndAttr[2]);
          }
          const attrEq = part.match(/^\[([a-z0-9-]+)="([^"]+)"\]$/i);
          if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
          const attrOnly = part.match(/^\[([a-z0-9-]+)\]$/i);
          if (attrOnly) return this.hasAttribute(attrOnly[1]);
          if (/^[a-z0-9]+$/i.test(part)) return this.tagName === part.toUpperCase();
          return false;
        });
    },
    hasAttribute(name) {
      return this.getAttribute(name) !== null;
    },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (typeof cur.matches === "function" && cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector) {
      for (const child of this.children) {
        if (child.matches(selector)) return child;
        const found = child.querySelector(selector);
        if (found) return found;
      }
      return null;
    },
    querySelectorAll(selector) {
      const out = [];
      for (const child of this.children) {
        if (child.matches(selector)) out.push(child);
        out.push(...child.querySelectorAll(selector));
      }
      return out;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(evt) {
      const list = listeners.get(evt.type) || [];
      for (const fn of [...list]) fn(evt);
    }
  };
  return el;
}

const domRegistry = new Map();
let autoConfirmDecision = true;

function registerEl(id, tagName, opts = {}) {
  const el = createStubElement(tagName, { id, ...opts });
  domRegistry.set(id, el);
  return el;
}

function setupSharedDialogStub() {
  const overlay = registerEl("modal-shared-dialog", "DIV");
  registerEl("shared-dialog-title", "H3");
  registerEl("shared-dialog-message", "P");
  const form = registerEl("shared-dialog-form", "FORM");
  registerEl("shared-dialog-input-wrap", "DIV");
  registerEl("shared-dialog-input", "INPUT");
  registerEl("shared-dialog-textarea-wrap", "DIV");
  registerEl("shared-dialog-textarea", "TEXTAREA");
  registerEl("shared-dialog-error", "DIV");
  const cancelBtn = registerEl("shared-dialog-cancel-btn", "BUTTON");
  registerEl("shared-dialog-confirm-btn", "BUTTON");
  registerEl("shared-dialog-close-btn", "BUTTON");
  registerEl("toast-container", "DIV");

  // Auto-resolve confirm dialogs based on autoConfirmDecision when form listener attaches
  const origAdd = form.addEventListener.bind(form);
  form.addEventListener = (type, fn) => {
    origAdd(type, fn);
    if (type === "submit") {
      queueMicrotask(() => {
        if (autoConfirmDecision) {
          form.dispatchEvent({ type: "submit", preventDefault() {} });
        } else {
          cancelBtn.dispatchEvent({ type: "click" });
        }
      });
    }
  };

  // Stub overlay display toggling
  overlay.style = { display: "none" };
}

globalThis.window = {
  location: { origin: "http://localhost:8787", hostname: "localhost" },
  innerWidth: 1280,
  innerHeight: 800,
  addEventListener() {},
  removeEventListener() {}
};

globalThis.document = {
  getElementById(id) {
    return domRegistry.get(id) || null;
  },
  createElement(tag) {
    return createStubElement(tag);
  },
  querySelector() {
    return null;
  },
  querySelectorAll() {
    return [];
  },
  addEventListener() {},
  removeEventListener() {},
  activeElement: null,
  body: createStubElement("BODY")
};

globalThis.localStorage = {
  _map: new Map(),
  getItem(k) {
    return this._map.get(k) ?? null;
  },
  setItem(k, v) {
    this._map.set(k, String(v));
  },
  removeItem(k) {
    this._map.delete(k);
  }
};

setupSharedDialogStub();

const { state } = await import("../src/core/state.js");
const {
  parseInviteEmails,
  createAdminInvite,
  revokeInvite,
  loadAdminUsers,
  approveUser,
  disableUser,
  deleteUser,
  bindUsersTableDelegation
} = await import("../src/admin/users.js");

function makeJsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

// ---------------------------------------------------------------------------
// 1. parseInviteEmails
// ---------------------------------------------------------------------------
test("parseInviteEmails splits commas, semicolons, and newlines, deduplicates, and separates invalid tokens", () => {
  const result = parseInviteEmails(
    "User@Agency.gov, ops@company.com; user@agency.gov\nnot-an-email\r\nDispatch@County.org, bad@, NOT-AN-EMAIL"
  );
  assert.deepEqual(result.valid, ["user@agency.gov", "ops@company.com", "dispatch@county.org"]);
  assert.deepEqual(result.invalid, ["not-an-email", "bad@"]);
});

// ---------------------------------------------------------------------------
// 2. createAdminInvite: mixed valid & invalid emails + busy state
// ---------------------------------------------------------------------------
test("createAdminInvite sends multiple emails, keeps only invalid text in input, and manages busy state", async () => {
  const origFetch = globalThis.fetch;
  const emailInput = registerEl("invite-email-input", "INPUT", {
    value: "user@agency.gov, bad-entry, ops@company.com"
  });
  const roleSelect = registerEl("invite-role-select", "SELECT", { value: "admin" });
  const submitBtn = registerEl("invite-submit-btn", "BUTTON", { textContent: "+ Add Pre-Approved Emails" });
  const feedbackEl = registerEl("invite-form-feedback", "DIV");
  registerEl("invites-table-body", "TBODY");

  state.adminKey = "secret123";
  let sawBusyDuringFetch = false;
  let capturedPostBody = null;

  try {
    globalThis.fetch = async (url, init = {}) => {
      if (String(url).includes("/api/admin/invites") && init.method === "POST") {
        sawBusyDuringFetch = submitBtn.disabled === true && submitBtn.textContent === "Adding...";
        capturedPostBody = JSON.parse(init.body);
        return makeJsonResponse(
          {
            success: true,
            invite: { email: "user@agency.gov", role: "admin" },
            created: [
              { email: "user@agency.gov", role: "admin" },
              { email: "ops@company.com", role: "admin" }
            ],
            invalid: ["bad-entry"]
          },
          201
        );
      }
      if (String(url).includes("/api/admin/invites")) {
        return makeJsonResponse([
          { email: "user@agency.gov", role: "admin", invitedBy: "admin", createdAt: "2026-01-01T00:00:00Z" },
          { email: "ops@company.com", role: "admin", invitedBy: "admin", createdAt: "2026-01-01T00:00:00Z" }
        ]);
      }
      return makeJsonResponse({});
    };

    await createAdminInvite({ preventDefault() {}, submitter: submitBtn });

    assert.equal(sawBusyDuringFetch, true, "Submit button should be disabled with working label during fetch");
    assert.equal(submitBtn.disabled, false, "Submit button should be re-enabled after completion");
    assert.equal(submitBtn.textContent, "+ Add Pre-Approved Emails");
    assert.deepEqual(capturedPostBody.emails, ["user@agency.gov", "ops@company.com", "bad-entry"]);
    assert.equal(emailInput.value, "bad-entry", "Only invalid addresses should remain in input");
    assert.equal(feedbackEl.style.display, "block");
    assert.ok(feedbackEl.textContent.includes("bad-entry"));
    assert.equal(roleSelect.value, "admin");
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 3. loadAdminUsers row rendering: You badge, inline role selects, self-guard
// ---------------------------------------------------------------------------
test("loadAdminUsers renders You badge + locked self row, inline role selects for approved/disabled, and pending actions", async () => {
  const origFetch = globalThis.fetch;
  const tbody = registerEl("users-table-body", "TBODY");
  state.currentUser = { uid: "admin_self", email: "alex@agency.gov", role: "admin" };
  state.adminKey = "secret123";

  try {
    globalThis.fetch = async () =>
      makeJsonResponse([
        { uid: "admin_self", name: "Alex Rivera", email: "alex@agency.gov", role: "admin", status: "approved" },
        { uid: "user_other", name: "Jordan Chen", email: "j.chen@agency.gov", role: "user", status: "approved" },
        {
          uid: "user_pending",
          name: "Sam Patel",
          email: "s.patel@county.org",
          role: "none",
          status: "pending_approval"
        },
        { uid: "user_disabled", name: "Taylor Brooks", email: "t.brooks@agency.gov", role: "user", status: "disabled" }
      ]);

    await loadAdminUsers();

    // Self row: You badge, disabled role select, disabled Deactivate, Current session protected note
    assert.ok(tbody.innerHTML.includes('<span class="self-session-badge">You</span>'));
    assert.ok(tbody.innerHTML.includes("Current session protected"));
    assert.ok(
      tbody.innerHTML.includes('disabled aria-disabled="true" title="You cannot deactivate your own active session"')
    );
    assert.ok(!tbody.innerHTML.includes('data-action="disable-user" data-uid="admin_self"'));
    assert.ok(!tbody.innerHTML.includes('data-action="change-user-role" data-uid="admin_self"'));

    // Other approved user: inline role selector + active Deactivate
    assert.ok(tbody.innerHTML.includes('data-action="change-user-role" data-uid="user_other"'));
    assert.ok(tbody.innerHTML.includes('data-action="disable-user" data-uid="user_other"'));

    // Pending user: Approve User, Approve Admin, Reject
    assert.ok(tbody.innerHTML.includes('data-action="approve-user" data-uid="user_pending" data-role="user"'));
    assert.ok(tbody.innerHTML.includes('data-action="approve-user" data-uid="user_pending" data-role="admin"'));
    assert.ok(tbody.innerHTML.includes('data-action="delete-user" data-uid="user_pending"'));

    // Disabled user: target-role select + Reactivate + Delete
    assert.ok(tbody.innerHTML.includes('data-role-for="user_disabled"'));
    assert.ok(tbody.innerHTML.includes('data-action="approve-user" data-reactivate="true" data-uid="user_disabled"'));
    assert.ok(tbody.innerHTML.includes('data-action="delete-user" data-uid="user_disabled"'));
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// 4. Inline role change & disabled reactivation delegation
// ---------------------------------------------------------------------------
test("bindUsersTableDelegation handles inline role change cancel/confirm and reads disabled row role select on Reactivate", async () => {
  const origFetch = globalThis.fetch;
  const tbody = createStubElement("TBODY");
  bindUsersTableDelegation(tbody);

  const approvedSelect = createStubElement("SELECT", {
    dataset: { action: "change-user-role", uid: "u_other", currentRole: "user", email: "j.chen@agency.gov" },
    value: "admin"
  });
  tbody.appendChild(approvedSelect);

  const disabledRow = createStubElement("TR");
  const disabledSelect = createStubElement("SELECT", {
    dataset: { roleFor: "u_disabled" },
    value: "admin"
  });
  const reactivateBtn = createStubElement("BUTTON", {
    dataset: { action: "approve-user", reactivate: "true", uid: "u_disabled", role: "user" },
    textContent: "Reactivate"
  });
  disabledRow.appendChild(disabledSelect);
  disabledRow.appendChild(reactivateBtn);
  tbody.appendChild(disabledRow);

  const calls = [];
  state.currentUser = { uid: "admin_self", role: "admin" };
  state.adminKey = "secret123";

  try {
    globalThis.fetch = async (url, init = {}) => {
      if (init.method === "POST") {
        calls.push({ url: String(url), body: JSON.parse(init.body) });
      }
      return makeJsonResponse({ success: true });
    };

    // Cancel role change -> reverts select value and does not call API
    autoConfirmDecision = false;
    tbody.dispatchEvent({ type: "change", target: approvedSelect });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(approvedSelect.value, "user");
    assert.equal(calls.length, 0);

    // Confirm role change -> calls /approve with admin
    autoConfirmDecision = true;
    approvedSelect.value = "admin";
    tbody.dispatchEvent({ type: "change", target: approvedSelect });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.includes("/api/admin/users/u_other/approve"));
    assert.deepEqual(calls[0].body, { role: "admin" });

    // Click Reactivate on disabled row -> reads chosen "admin" from row select, not default "user"
    tbody.dispatchEvent({ type: "click", target: reactivateBtn });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(calls.length, 2);
    assert.ok(calls[1].url.includes("/api/admin/users/u_disabled/approve"));
    assert.deepEqual(calls[1].body, { role: "admin" });
  } finally {
    globalThis.fetch = origFetch;
    autoConfirmDecision = true;
  }
});

// ---------------------------------------------------------------------------
// 5. Busy states for revokeInvite, approveUser, disableUser, deleteUser (success & failure)
// ---------------------------------------------------------------------------
test("revokeInvite, approveUser, disableUser, and deleteUser disable triggering buttons during flight and restore on failure", async () => {
  const origFetch = globalThis.fetch;
  autoConfirmDecision = true;
  state.adminKey = "secret123";
  registerEl("invites-table-body", "TBODY");
  registerEl("users-table-body", "TBODY");

  const cases = [
    {
      name: "revokeInvite",
      label: "Revoke",
      busyLabel: "Revoking...",
      invoke: (btn) => revokeInvite("ops@agency.gov", btn)
    },
    {
      name: "approveUser",
      label: "Approve User",
      busyLabel: "Approving...",
      invoke: (btn) => approveUser("u_1", "user", btn)
    },
    {
      name: "disableUser",
      label: "Deactivate",
      busyLabel: "Deactivating...",
      invoke: (btn) => disableUser("u_1", btn)
    },
    {
      name: "deleteUser",
      label: "Delete",
      busyLabel: "Deleting...",
      invoke: (btn) => deleteUser("u_1", btn)
    }
  ];

  try {
    for (const c of cases) {
      const btn = createStubElement("BUTTON", { textContent: c.label });
      let sawBusy = false;

      globalThis.fetch = async () => {
        sawBusy = btn.disabled === true && btn.textContent === c.busyLabel;
        return makeJsonResponse({ error: "server_error", message: "Simulated failure" }, 500);
      };

      await c.invoke(btn);
      assert.equal(sawBusy, true, `${c.name} should set disabled=true and label="${c.busyLabel}" while in flight`);
      assert.equal(btn.disabled, false, `${c.name} should restore disabled=false on failure`);
      assert.equal(btn.textContent, c.label, `${c.name} should restore original label on failure`);
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});
