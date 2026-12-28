// web/tests/semantic_controls.test.js
// Static accessibility regression guardrails (WCAG 2.2 SC 2.1.1 Keyboard & SC 4.1.2 Name, Role, Value).
// Ensures no <div>, <span>, or <tr> elements use data-click-action or onclick,
// verifies .alert-card containers do not bind click-only data-action on outer divs,
// and confirms Pipeline Explorer SVG node groups expose keyboard button semantics.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

function listSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listSourceFiles(fullPath, out);
    } else if (entry.isFile() && /\.(js|html)$/.test(entry.name)) {
      out.push(fullPath);
    }
  }
  return out;
}

const NON_SEMANTIC_CLICK_TAG_RE = /<(div|span|tr)\b[^>]*?(?:\bdata-click-action\s*=|\bonclick\s*=)[^>]*>/gi;

test("static guardrail: no <div>, <span>, or <tr> uses data-click-action or onclick across web/index.html, web/src/, and docs/pipeline_explorer.html", () => {
  const files = [
    path.join(ROOT, "web", "index.html"),
    path.join(ROOT, "docs", "pipeline_explorer.html"),
    ...listSourceFiles(path.join(ROOT, "web", "src"))
  ];

  const violations = [];
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, "utf8");
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, "/");
    NON_SEMANTIC_CLICK_TAG_RE.lastIndex = 0;
    let match = NON_SEMANTIC_CLICK_TAG_RE.exec(content);
    while (match !== null) {
      const line = content.slice(0, match.index).split("\n").length;
      const snippet = match[0].replace(/\s+/g, " ").slice(0, 120);
      violations.push(`${relPath}:${line} <${match[1]}> ${snippet}`);
      match = NON_SEMANTIC_CLICK_TAG_RE.exec(content);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found clickable non-semantic HTML elements (use native <button type="button"> or <label> instead):\n${violations.join("\n")}`
  );
});

test("static guardrail: .alert-card outer <div> containers in web/src/alerts/alerts.js do not bind data-action", () => {
  const alertsPath = path.join(ROOT, "web", "src", "alerts", "alerts.js");
  const content = fs.readFileSync(alertsPath, "utf8");
  const clickableCardDivRe = /<div\b[^>]*class="[^"]*\balert-card\b[^"]*"[^>]*\bdata-action\s*=/gi;
  const matches = [...content.matchAll(clickableCardDivRe)];
  assert.equal(
    matches.length,
    0,
    "Outer <div class='alert-card'> must not bind data-action; use a sibling native <button type='button'> inside the card."
  );

  const focusBtnRe =
    /<button\s+type="button"\s+class="btn-reset alert-card-focus-btn"\s+data-action="(?:focus-alert|focus-tropical-system)"/g;
  const focusBtns = [...content.matchAll(focusBtnRe)];
  assert.equal(
    focusBtns.length,
    4,
    "Expected all 4 alert-card templates (inland, tropical disturbance, tropical storm, marine) to expose a native focus <button type='button'>."
  );
});

test("static guardrail: Pipeline Explorer SVG node groups expose tabindex, role=button, aria-label, and Enter/Space keydown handling", () => {
  const explorerPath = path.join(ROOT, "docs", "pipeline_explorer.html");
  const content = fs.readFileSync(explorerPath, "utf8");

  assert.match(content, /g\.setAttribute\("tabindex",\s*"0"\)/, "SVG node-group must set tabindex='0'");
  assert.match(content, /g\.setAttribute\("role",\s*"button"\)/, "SVG node-group must set role='button'");
  assert.match(content, /g\.setAttribute\("aria-label",/, "SVG node-group must set a descriptive aria-label");
  assert.match(
    content,
    /g\.addEventListener\("keydown",[\s\S]*?e\.key === "Enter" \|\| e\.key === " "[\s\S]*?selectNode\(n\.id\)/,
    "SVG node-group must activate selectNode(n.id) on Enter or Space"
  );
});
