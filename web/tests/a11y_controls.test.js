// web/tests/a11y_controls.test.js
// Unit tests for shared accessible control helpers, dialog label binding,
// quiet-hours timeline graphic role, and static accessibility label audit gate.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { renderSwitchToggle, renderIconButton } from "../src/core/a11yControls.js";
import { auditA11yLabels, auditHtmlContent } from "../../scripts/audit-a11y-labels.mjs";

const ROOT = process.cwd();

test("renderSwitchToggle renders labeled checkbox with aria-hidden slider and escapes values", () => {
  const html = renderSwitchToggle({
    id: "drawer-toggle-radar",
    label: 'Toggle "Doppler" & Radar',
    title: "Toggle Radar Layer",
    checked: true,
    stopPropagation: true,
    attrs: {
      "data-change-action": "toggleMapLayerChecked",
      "data-action-arg": "radar"
    }
  });

  assert.match(html, /^<label class="switch-toggle" data-stop-propagation="true" title="Toggle Radar Layer">/);
  assert.match(
    html,
    /<input type="checkbox" id="drawer-toggle-radar" aria-label="Toggle &quot;Doppler&quot; &amp; Radar" checked data-change-action="toggleMapLayerChecked" data-action-arg="radar">/
  );
  assert.match(html, /<span class="switch-slider" aria-hidden="true"><\/span><\/label>$/);
});

test("renderSwitchToggle throws when label is omitted or blank", () => {
  assert.throws(() => renderSwitchToggle({ id: "missing-label" }), /requires a non-empty accessible label/);
  assert.throws(() => renderSwitchToggle({ label: "   " }), /requires a non-empty accessible label/);
});

test("renderIconButton renders aria-label, title, and aria-hidden decorative glyph", () => {
  const html = renderIconButton({
    id: "btn-flight-settings-toggle",
    label: "Flight options & radius",
    title: "Flight Options & Coverage Radius",
    className: "btn-flight-action active",
    icon: "⚙️",
    attrs: { "data-click-action": "toggleFlightSettingsTray" }
  });

  assert.match(html, /type="button"/);
  assert.match(html, /id="btn-flight-settings-toggle"/);
  assert.match(html, /aria-label="Flight options &amp; radius"/);
  assert.match(html, /title="Flight Options &amp; Coverage Radius"/);
  assert.match(html, /<span aria-hidden="true">⚙️<\/span><\/button>$/);
});

test("renderIconButton supports iconHtml, iconClassName, iconStyle, and throws on missing label or icon", () => {
  const svgBtn = renderIconButton({
    label: "Delete facility Alpha",
    title: "Delete Facility",
    className: "btn-danger",
    iconHtml: '<svg class="ui-icon" aria-hidden="true"></svg>',
    iconClassName: "icon-wrap"
  });
  assert.match(svgBtn, /aria-label="Delete facility Alpha"/);
  assert.match(
    svgBtn,
    /<span class="icon-wrap" aria-hidden="true"><svg class="ui-icon" aria-hidden="true"><\/svg><\/span>/
  );

  assert.throws(() => renderIconButton({ icon: "✕" }), /requires a non-empty accessible label/);
  assert.throws(() => renderIconButton({ label: "   ", icon: "✕" }), /requires a non-empty accessible label/);
  assert.throws(() => renderIconButton({ label: "Close" }), /requires a non-empty icon or iconHtml/);
});

test("settings_alerts quiet hours timeline sets role='img' on .s4-qh-track", () => {
  const src = fs.readFileSync(path.join(ROOT, "web", "src", "admin", "settings_alerts.js"), "utf8");
  assert.match(src, /<div class="s4-qh-track" role="img" aria-label="24-hour quiet hours timeline">/);
});

test("dialogs.js binds #shared-dialog-input and #shared-dialog-textarea to title or caller label", async () => {
  const elements = new Map();
  const makeEl = (id, tag = "DIV") => {
    const attrs = new Map();
    const listeners = new Map();
    return {
      id,
      tagName: tag,
      style: {},
      value: "",
      placeholder: "",
      textContent: "",
      disabled: false,
      classList: {
        add() {},
        remove() {},
        toggle() {},
        contains: () => false
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      removeAttribute(k) {
        attrs.delete(k);
      },
      addEventListener(evt, fn) {
        listeners.set(evt, fn);
      },
      removeEventListener(evt) {
        listeners.delete(evt);
      },
      focus() {},
      select() {},
      trigger(evt, arg = {}) {
        listeners.get(evt)?.(arg);
      }
    };
  };

  for (const [id, tag] of [
    ["modal-shared-dialog", "DIV"],
    ["shared-dialog-title", "H3"],
    ["shared-dialog-icon", "SPAN"],
    ["shared-dialog-message", "P"],
    ["shared-dialog-form", "FORM"],
    ["shared-dialog-input-wrap", "DIV"],
    ["shared-dialog-input", "INPUT"],
    ["shared-dialog-textarea-wrap", "DIV"],
    ["shared-dialog-textarea", "TEXTAREA"],
    ["shared-dialog-error", "DIV"],
    ["shared-dialog-actions", "DIV"],
    ["shared-dialog-cancel-btn", "BUTTON"],
    ["shared-dialog-secondary-btn", "BUTTON"],
    ["shared-dialog-confirm-btn", "BUTTON"],
    ["shared-dialog-close-btn", "BUTTON"]
  ]) {
    elements.set(id, makeEl(id, tag));
  }

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = {
    getElementById: (id) => elements.get(id) || null,
    activeElement: null,
    addEventListener() {},
    removeEventListener() {}
  };
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {}
  };

  try {
    const { showPromptDialog, showCopyTextDialog } = await import("../src/core/dialogs.js");

    // 1. Default prompt binds aria-labelledby="shared-dialog-title"
    const p1 = showPromptDialog({ title: "Rename Group", defaultValue: "East" });
    const inputEl = elements.get("shared-dialog-input");
    assert.equal(inputEl.getAttribute("aria-labelledby"), "shared-dialog-title");
    assert.equal(inputEl.getAttribute("aria-label"), null);
    elements.get("shared-dialog-cancel-btn").trigger("click");
    await p1;

    // 2. Caller-provided inputLabel switches to aria-label
    const p2 = showPromptDialog({ title: "Rename Group", inputLabel: "New group name" });
    assert.equal(inputEl.getAttribute("aria-label"), "New group name");
    assert.equal(inputEl.getAttribute("aria-labelledby"), null);
    elements.get("shared-dialog-cancel-btn").trigger("click");
    await p2;

    // 3. Copy dialog defaults to aria-labelledby and honors textareaLabel
    const textareaEl = elements.get("shared-dialog-textarea");
    const c1 = showCopyTextDialog({ title: "Copy Config", text: "{}" });
    assert.equal(textareaEl.getAttribute("aria-labelledby"), "shared-dialog-title");
    assert.equal(textareaEl.getAttribute("aria-label"), null);
    elements.get("shared-dialog-cancel-btn").trigger("click");
    await c1;

    const c2 = showCopyTextDialog({ title: "Copy Config", text: "{}", textareaLabel: "Exported JSON configuration" });
    assert.equal(textareaEl.getAttribute("aria-label"), "Exported JSON configuration");
    assert.equal(textareaEl.getAttribute("aria-labelledby"), null);
    elements.get("shared-dialog-cancel-btn").trigger("click");
    await c2;
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test("auditA11yLabels passes with zero violations on the remediated repository", () => {
  const result = auditA11yLabels(ROOT);
  assert.ok(result.scannedFiles > 0, "Expected auditA11yLabels to scan repository files");
  assert.deepEqual(result.findings, [], `Unexpected a11y audit findings: ${JSON.stringify(result.findings, null, 2)}`);
});

test("auditHtmlContent flags unlabeled switch-toggles, form controls, icon buttons, and generic div aria-labels", () => {
  const negativeFixture = `
    <label class="switch-toggle">
      <input type="checkbox" id="bad-toggle">
      <span class="switch-slider"></span>
    </label>
    <input type="text" id="bad-input" placeholder="Search...">
    <select id="bad-select"><option value="1">One</option></select>
    <textarea id="bad-textarea"></textarea>
    <button type="button" id="bad-icon-btn" title="Close">✕</button>
    <button type="button" id="bad-svg-btn"><svg><path d="M0 0"/></svg></button>
    <div class="s4-qh-track" aria-label="24-hour quiet hours timeline"></div>
  `;

  const findings = auditHtmlContent(negativeFixture, "fixture.html");
  const rules = findings.map((f) => f.rule);

  assert.ok(rules.includes("unlabeled-switch-toggle"), "Expected unlabeled-switch-toggle finding");
  assert.equal(
    rules.filter((r) => r === "unlabeled-form-control").length,
    3,
    "Expected 3 unlabeled-form-control findings"
  );
  assert.equal(
    rules.filter((r) => r === "unlabeled-icon-button").length,
    2,
    "Expected 2 unlabeled-icon-button findings"
  );
  assert.ok(rules.includes("prohibited-div-aria-label"), "Expected prohibited-div-aria-label finding");
});

test("auditHtmlContent allows valid labeled controls and dynamic JS template literals without false positives", () => {
  const validJsFixture = `
    // Comment with <input type="text"> should be ignored
    /* JSDoc mentioning <button>✕</button> should be ignored */
    export function render(feed, isEnabled, isSilenced) {
      return \`
        <label for="group-name">Group Name</label>
        <input type="text" id="group-name">
        <label><span>Opacity</span><input type="range" min="0" max="100"></label>
        <input type="hidden" id="csrf-token" value="abc">
        <label class="switch-toggle" title="Enable \${feed.label}">
          <input type="checkbox" aria-label="Enable \${feed.label}" \${isEnabled ? "checked" : ""}>
          <span class="switch-slider" aria-hidden="true"></span>
        </label>
        <button type="button">\${isSilenced ? "🔕 Silenced" : "🔔 Active"}</button>
        <button type="button" aria-label="Close"><span aria-hidden="true">✕</span></button>
        <div class="s4-qh-track" role="img" aria-label="24-hour quiet hours timeline"></div>
      \`;
    }
  `;

  const findings = auditHtmlContent(validJsFixture, "fixture.js");
  assert.deepEqual(findings, []);
});
