// web/tests/legacy_settings_payload.test.js
// Regression guards ensuring removed legacy settings markup/comments never return to
// server/src/ui.js, minifyHtml preserves whitespace-sensitive tags/attributes, and
// the 8 active helpers in web/src/admin/settings.js remain functional.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

const { HTML_PAGE, CSS_PAGE, JS_PAGE } = await import("../../server/src/ui.js");
const { minifyHtml } = await import("../../scripts/sync-ui.mjs");

// ===========================================================================
// 1. server/src/ui.js payload regression guards
// ===========================================================================

test("server/src/ui.js: HTML_PAGE excludes removed legacy settings DOM and unminified HTML comments", () => {
  assert.ok(
    !HTML_PAGE.includes("legacy-settings-compat"),
    "Removed #legacy-settings-compat must not appear in HTML_PAGE"
  );
  assert.ok(
    !HTML_PAGE.includes("modal-settings-locked"),
    "Removed #modal-settings-locked must not appear in HTML_PAGE"
  );
  assert.doesNotMatch(HTML_PAGE, /<!--(?!\[if\b)[\s\S]*?-->/, "HTML_PAGE must not contain unminified HTML comments");
  assert.ok(!HTML_PAGE.includes("\r\n"), "HTML_PAGE must normalize CRLF to LF");

  // Active modals & User Directory auth policy controls must remain present
  assert.ok(HTML_PAGE.includes('id="modal-export-settings"'), "#modal-export-settings must remain in HTML_PAGE");
  assert.ok(HTML_PAGE.includes('id="cfg-auth-policy"'), "#cfg-auth-policy must remain in HTML_PAGE");
  assert.ok(HTML_PAGE.includes('id="cfg-auth-domains"'), "#cfg-auth-domains must remain in HTML_PAGE");
  assert.ok(HTML_PAGE.includes('id="cfg-auth-domains-wrapper"'), "#cfg-auth-domains-wrapper must remain in HTML_PAGE");
  assert.ok(HTML_PAGE.includes('id="settings-4screen-root"'), "#settings-4screen-root must remain in HTML_PAGE");

  // Confirm deleted legacy module does not exist
  assert.equal(
    fs.existsSync(path.join(REPO_ROOT, "web", "src", "admin", "alert_definitions.js")),
    false,
    "web/src/admin/alert_definitions.js must remain deleted"
  );

  // Sanity-check that HTML_PAGE is minified relative to raw web/index.html
  const rawHtmlBytes = fs.statSync(path.join(REPO_ROOT, "web", "index.html")).size;
  const embeddedHtmlBytes = Buffer.byteLength(HTML_PAGE, "utf8");
  assert.ok(
    embeddedHtmlBytes < rawHtmlBytes,
    `Expected minified HTML_PAGE (${embeddedHtmlBytes}B) to be smaller than raw web/index.html (${rawHtmlBytes}B)`
  );
  assert.ok(Buffer.byteLength(CSS_PAGE, "utf8") > 0, "CSS_PAGE must be non-empty");
  assert.ok(Buffer.byteLength(JS_PAGE, "utf8") > 0, "JS_PAGE must be non-empty");
});

// ===========================================================================
// 2. minifyHtml safety & edge cases
// ===========================================================================

test("minifyHtml: strips comments and collapses inter-tag whitespace while preserving pre, textarea, script, style, and attributes", () => {
  const input = [
    "<!DOCTYPE html>\r\n",
    "<!-- Top-level comment -->\r\n",
    '<html lang="en">\r\n',
    "  <head>\r\n",
    "    <style>\r\n",
    "      /* keep css */\r\n",
    "      .box { content: '  a   b  '; }\r\n",
    "    </style>\r\n",
    "  </head>\r\n",
    "  <body>\r\n",
    '    <div data-note="keep   multiple   spaces" title="a > b">\r\n',
    "      <span>One</span> <span>Two</span>\r\n",
    "      <!-- Inline comment -->\r\n",
    "      <pre>  line 1\r\n    <!-- kept inside pre -->\r\n  line 2  </pre>\r\n",
    '      <textarea placeholder="a   b">  keep\r\n  indent  </textarea>\r\n',
    "      <script>\r\n",
    "        const s = '<!-- not stripped -->';\r\n",
    "      </script>\r\n",
    "    </div>\r\n",
    "  </body>\r\n",
    "</html>\r\n"
  ].join("");

  const out = minifyHtml(input);

  assert.ok(!out.includes("\r"), "Must normalize CRLF to LF");
  assert.ok(!out.includes("Top-level comment"), "Must strip top-level HTML comments");
  assert.ok(!out.includes("Inline comment"), "Must strip inline HTML comments");
  assert.ok(out.includes('data-note="keep   multiple   spaces"'), "Must preserve whitespace inside attribute values");
  assert.ok(out.includes('title="a > b"'), "Must preserve angle brackets inside quoted attribute values");
  assert.ok(
    out.includes("<span>One</span> <span>Two</span>"),
    "Must preserve single inline space between sibling tags"
  );
  assert.ok(
    out.includes("<pre>  line 1\n    <!-- kept inside pre -->\n  line 2  </pre>"),
    "Must preserve whitespace and comments inside <pre>"
  );
  assert.ok(
    out.includes('<textarea placeholder="a   b">  keep\n  indent  </textarea>'),
    "Must preserve whitespace inside <textarea>"
  );
  assert.ok(out.includes("const s = '<!-- not stripped -->';"), "Must preserve content inside <script>");
  assert.ok(out.includes(".box { content: '  a   b  '; }"), "Must preserve content inside <style>");
});

// ===========================================================================
// 3. Active helpers in web/src/admin/settings.js
// ===========================================================================

test("web/src/admin/settings.js: exports only the 8 active helpers and executes active workflows cleanly", async () => {
  const domElements = new Map();
  const createdNodes = [];
  const clickedDownloads = [];
  const fetchCalls = [];
  const toasts = [];
  let confirmResponse = true;

  function makeEl(id, extra = {}) {
    const classSet = new Set();
    const el = {
      id,
      value: "",
      textContent: "",
      innerHTML: "",
      style: {},
      attrs: {},
      classList: {
        add: (...c) => {
          c.forEach((x) => {
            classSet.add(x);
          });
        },
        remove: (...c) => {
          c.forEach((x) => {
            classSet.delete(x);
          });
        },
        contains: (x) => classSet.has(x)
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      removeAttribute(k) {
        delete this.attrs[k];
      },
      getAttribute(k) {
        return this.attrs[k] ?? null;
      },
      querySelector() {
        return null;
      },
      querySelectorAll() {
        return [];
      },
      focus() {},
      click() {
        clickedDownloads.push(this.download || this.id);
      },
      appendChild(child) {
        createdNodes.push(child);
        return child;
      },
      removeChild(child) {
        return child;
      },
      remove() {},
      addEventListener() {},
      removeEventListener() {},
      ...extra
    };
    domElements.set(id, el);
    return el;
  }

  const exportModal = makeEl("modal-export-settings");
  const exportLabel = makeEl("export-status-label");
  const authPolicyEl = makeEl("cfg-auth-policy", { value: "invite_only" });
  const authDomainsEl = makeEl("cfg-auth-domains", { value: "" });
  const authDomainsWrapper = makeEl("cfg-auth-domains-wrapper");
  const toastContainer = makeEl("toast-container");
  makeEl("modal-shared-dialog");
  makeEl("shared-dialog-title");
  makeEl("shared-dialog-message");
  const dialogForm = makeEl("shared-dialog-form");
  makeEl("shared-dialog-confirm-btn");
  const cancelBtn = makeEl("shared-dialog-cancel-btn");
  makeEl("shared-dialog-icon");

  let syncedCheckboxes = 0;
  let updatedBadges = 0;

  globalThis.window = {
    location: { origin: "http://localhost:8787", hostname: "localhost" },
    addEventListener() {},
    removeEventListener() {},
    hasUserStoredMapSettings: () => true,
    syncAllMapFilterCheckboxes: () => {
      syncedCheckboxes += 1;
    },
    updateMapAlertFilterCountBadge: () => {
      updatedBadges += 1;
    }
  };

  globalThis.document = {
    body: makeEl("body"),
    activeElement: null,
    getElementById: (id) => domElements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    createElement(tag) {
      const el = makeEl(`created-${tag}-${createdNodes.length}`);
      el.tagName = tag.toUpperCase();
      if (tag === "div") {
        // Track toast messages
        Object.defineProperty(el, "textContent", {
          get() {
            return el._tc || "";
          },
          set(v) {
            el._tc = String(v);
            toasts.push(String(v));
          }
        });
      }
      return el;
    }
  };

  globalThis.URL.createObjectURL = () => "blob:mock-export";
  globalThis.URL.revokeObjectURL = () => {};

  // Auto-resolve shared confirm dialog when showConfirmDialog opens it
  dialogForm.addEventListener = (evt, fn) => {
    if (evt === "submit" && confirmResponse) {
      queueMicrotask(() => fn({ preventDefault() {} }));
    }
  };
  cancelBtn.addEventListener = (evt, fn) => {
    if (evt === "click" && !confirmResponse) queueMicrotask(() => fn());
  };

  let nextDrillResponse = { ok: true };
  globalThis.fetch = async (url, opts = {}) => {
    fetchCalls.push({ url: String(url), method: opts.method || "GET", body: opts.body });
    const u = String(url);
    if (u.endsWith("/api/config") && (!opts.method || opts.method === "GET")) {
      return new Response(
        JSON.stringify({
          spc: { minRiskLevel: 3 },
          auth: { policy: "domain_whitelist", allowedDomains: "example.org" },
          disabledAlertTypes: { nws: ["Frost Advisory"] }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.endsWith("/api/me/preferences")) {
      return new Response(JSON.stringify({ prefs: { alerts: {} }, availableTransports: { email: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (u.endsWith("/api/system/export")) {
      return new Response(JSON.stringify({ facilities: [{ id: "f1" }], groups: [{ id: "g1" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (u.endsWith("/api/admin/drill")) {
      return new Response(JSON.stringify(nextDrillResponse), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (u.endsWith("/api/config") && opts.method === "POST") {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const settingsMod = await import("../src/admin/settings.js");
  const { state } = await import("../src/core/state.js");

  // Verify exact export surface (8 active helpers only)
  assert.deepEqual(
    Object.keys(settingsMod).sort(),
    [
      "closeExportSettingsModal",
      "exportAllSystemData",
      "fetchSystemConfig",
      "loadAuthPolicyConfig",
      "openExportSettingsModal",
      "saveAuthPolicyFromDirectory",
      "toggleDomainFieldVisibility",
      "triggerEmergencyDrill"
    ],
    "web/src/admin/settings.js must export only the 8 active helpers"
  );

  // 1. fetchSystemConfig initializes session alert filters
  state.authToken = "test-token";
  await settingsMod.fetchSystemConfig();
  assert.deepEqual(state.sessionDisabledAlertTypes.nws, ["Frost Advisory"]);
  assert.equal(syncedCheckboxes, 1);
  assert.equal(updatedBadges, 1);

  // 2. openExportSettingsModal / closeExportSettingsModal / exportAllSystemData
  settingsMod.openExportSettingsModal();
  assert.equal(exportModal.style.display, "flex");
  await settingsMod.exportAllSystemData();
  assert.match(exportLabel.textContent, /Exported successfully \(1 facilities, 1 groups\)/);
  assert.ok(
    clickedDownloads.some((name) => name.startsWith("region-alerts-system-backup-")),
    "exportAllSystemData should trigger JSON backup download"
  );
  settingsMod.closeExportSettingsModal();
  assert.equal(exportModal.style.display, "none");

  // 3. loadAuthPolicyConfig + toggleDomainFieldVisibility + saveAuthPolicyFromDirectory
  await settingsMod.loadAuthPolicyConfig({ reuseExisting: false });
  assert.equal(authPolicyEl.value, "domain_whitelist");
  assert.equal(authDomainsEl.value, "example.org");
  assert.equal(authDomainsWrapper.style.display, "block");

  authPolicyEl.value = "invite_only";
  settingsMod.toggleDomainFieldVisibility();
  assert.equal(authDomainsWrapper.style.display, "none");

  await settingsMod.saveAuthPolicyFromDirectory();
  const authPost = fetchCalls.find((c) => c.url.endsWith("/api/config") && c.method === "POST");
  assert.ok(authPost, "saveAuthPolicyFromDirectory must POST /api/config");
  assert.deepEqual(JSON.parse(authPost.body), {
    auth: { policy: "invite_only", allowedDomains: "example.org" }
  });

  // 4. triggerEmergencyDrill uses accurate confirmation wording and reports real dispatchResult outcomes
  confirmResponse = true;
  await settingsMod.triggerEmergencyDrill();
  const dialogMessageEl = domElements.get("shared-dialog-message");
  assert.match(
    dialogMessageEl.textContent,
    /your enabled notification channels and registered devices/i,
    "drill confirm dialog must state it sends to your enabled channels and registered devices"
  );
  const drillPost = fetchCalls.find((c) => c.url.endsWith("/api/admin/drill") && c.method === "POST");
  assert.ok(drillPost, "triggerEmergencyDrill must POST /api/admin/drill");
  assert.deepEqual(JSON.parse(drillPost.body), {
    title: "⚠️ DRILL / TEST ALERT: Facility Emergency Preparedness",
    message: "Scheduled Multi-Hazard Emergency Readiness Drill",
    scenario: "custom"
  });
  assert.ok(toastContainer, "toast container used");

  const runDrillCase = async (payload) => {
    const beforeCount = createdNodes.length;
    nextDrillResponse = payload;
    await settingsMod.triggerEmergencyDrill();
    const added = createdNodes.slice(beforeCount);
    const lastToast = added.find((node) => String(node.className || "").includes("toast-item"));
    assert.ok(lastToast, "expected a toast item");
    return { className: lastToast.className, html: lastToast.innerHTML };
  };

  const sentToast = await runDrillCase({
    success: true,
    dispatchResult: [{ channel: "fcm", success: true }]
  });
  assert.match(sentToast.className, /toast-success/);
  assert.match(sentToast.html, /Drill sent to Mobile Push\./);

  const partialToast = await runDrillCase({
    success: true,
    dispatchResult: [
      { channel: "fcm", success: true },
      { channel: "email", success: false, error: "SMTP auth failed" }
    ]
  });
  assert.match(partialToast.className, /toast-warning/);
  assert.match(partialToast.html, /Mobile Push/);
  assert.match(partialToast.html, /Email/);
  assert.match(partialToast.html, /failed/i);

  const waitingToast = await runDrillCase({
    success: true,
    dispatchResult: [{ channel: "fcm", success: false, waiting: true, reason: "Waiting for a phone" }]
  });
  assert.match(waitingToast.className, /toast-warning/);
  assert.match(waitingToast.html, /no phone registered/i);

  const mutedToast = await runDrillCase({
    success: true,
    dispatchResult: [{ channel: "fcm", success: false, skipped: true, reason: "all_devices_muted" }]
  });
  assert.match(mutedToast.className, /toast-warning/);
  assert.match(mutedToast.html, /muted/i);

  const emptyToast = await runDrillCase({
    success: true,
    dispatchResult: []
  });
  assert.match(emptyToast.className, /toast-warning/);
  assert.match(emptyToast.html, /no active channels/i);

  const failedToast = await runDrillCase({
    success: true,
    dispatchResult: [{ channel: "email", success: false, error: "timeout" }]
  });
  assert.match(failedToast.className, /toast-error/);
  assert.match(failedToast.html, /Drill failed on Email\./);
});
