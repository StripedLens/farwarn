// scripts/audit-css.mjs
// Zero-dependency CSS duplicate-selector and unused-selector audit for web/style.css.
// Parses stylesheets by at-rule context (@media, @keyframes, @supports, @layer, @container, etc.)
// so responsive or feature-query overrides remain valid while duplicate selectors in the same
// context or unreferenced classes, IDs, and @keyframes fail verification with exact file and line numbers.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles } from "./audit-utils.mjs";

const NESTING_AT_RULES = new Set([
  "@media",
  "@keyframes",
  "@-webkit-keyframes",
  "@supports",
  "@layer",
  "@container",
  "@scope",
  "@starting-style",
  "@document"
]);

/**
 * Explicit allowlist of third-party (Leaflet) and verified dynamic runtime class prefixes
 * constructed via template literals in web/src/.
 */
export const ALLOWED_CLASS_PREFIXES = [
  "leaflet-",
  "role-",
  "toast-",
  "diag-badge-",
  "diag-msg-",
  "s4-dot-",
  "s4-tier-pill-",
  "invite-form-feedback-"
];

const REFERENCE_SCAN_DIRS = ["web/src", "web/tests", "server", "scripts", "shared"];
const REFERENCE_EXTENSIONS = [".js", ".mjs", ".html", ".json"];
const EXCLUDED_REFERENCE_REL_PATHS = ["server/src/ui.js", "server/src/ui-fonts.js"];

/**
 * Normalizes a CSS prelude (selector or at-rule header) by trimming and collapsing whitespace.
 *
 * @param {string} text
 * @returns {string}
 */
function normalizePrelude(text) {
  return String(text || "")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Internal CSS parser returning style rules (with bodies) and @keyframes declarations.
 *
 * @param {string} cssText
 * @returns {{ rules: Array<{ context: string, selector: string, startLine: number, endLine: number, body: string }>, keyframes: Array<{ name: string, startLine: number, endLine: number }> }}
 */
function parseCssStructure(cssText) {
  const src = String(cssText || "");
  const len = src.length;
  const rules = [];
  const keyframes = [];
  const contextStack = [];
  let i = 0;
  let line = 1;

  function skipComment() {
    i += 2;
    while (i < len && !(src[i] === "*" && src[i + 1] === "/")) {
      if (src[i] === "\n") line += 1;
      i += 1;
    }
    if (i < len) i += 2;
  }

  function skipString(quoteChar) {
    i += 1;
    while (i < len && src[i] !== quoteChar) {
      if (src[i] === "\\") {
        i += 1;
        if (i < len && src[i] === "\n") line += 1;
      } else if (src[i] === "\n") {
        line += 1;
      }
      i += 1;
    }
    if (i < len) i += 1;
  }

  function skipWhitespaceAndComments() {
    while (i < len) {
      if (src[i] === "/" && src[i + 1] === "*") {
        skipComment();
      } else if (/\s/.test(src[i])) {
        if (src[i] === "\n") line += 1;
        i += 1;
      } else {
        break;
      }
    }
  }

  function skipBlockBody() {
    const bodyStart = i;
    let depth = 1;
    while (i < len && depth > 0) {
      if (src[i] === "/" && src[i + 1] === "*") {
        skipComment();
        continue;
      }
      if (src[i] === '"' || src[i] === "'") {
        skipString(src[i]);
        continue;
      }
      if (src[i] === "{") {
        depth += 1;
      } else if (src[i] === "}") {
        depth -= 1;
      }
      if (src[i] === "\n") line += 1;
      i += 1;
    }
    return src.slice(bodyStart, Math.max(bodyStart, i - 1));
  }

  while (i < len) {
    skipWhitespaceAndComments();
    if (i >= len) break;

    if (src[i] === "}") {
      const popped = contextStack.pop();
      if (popped && popped.keyframeEntry) {
        popped.keyframeEntry.endLine = line;
      }
      i += 1;
      continue;
    }

    const startLine = line;
    let prelude = "";
    while (i < len && src[i] !== "{" && src[i] !== ";" && src[i] !== "}") {
      if (src[i] === "/" && src[i + 1] === "*") {
        skipComment();
        continue;
      }
      if (src[i] === '"' || src[i] === "'") {
        const startIdx = i;
        skipString(src[i]);
        prelude += src.slice(startIdx, i);
        continue;
      }
      if (src[i] === "\n") line += 1;
      prelude += src[i];
      i += 1;
    }

    if (i >= len) break;

    if (src[i] === ";") {
      // Statement at-rule such as @charset, @import, @layer foo, bar;
      i += 1;
      continue;
    }

    if (src[i] === "}") {
      continue;
    }

    // Consume opening '{'
    i += 1;
    const normalized = normalizePrelude(prelude);
    if (!normalized) {
      skipBlockBody();
      continue;
    }

    if (normalized.startsWith("@")) {
      const atName = (normalized.match(/^@[\w-]+/)?.[0] || "").toLowerCase();
      if (NESTING_AT_RULES.has(atName)) {
        let keyframeEntry = null;
        if (atName === "@keyframes" || atName === "@-webkit-keyframes") {
          const kfMatch = normalized.match(/^@(?:-\w+-)?keyframes\s+([a-zA-Z0-9_-]+)/i);
          if (kfMatch) {
            keyframeEntry = { name: kfMatch[1], startLine, endLine: startLine };
            keyframes.push(keyframeEntry);
          }
        }
        contextStack.push({ label: normalized, keyframeEntry });
      } else {
        // Non-nesting declaration-block at-rules (@font-face, @page, @property, etc.)
        skipBlockBody();
      }
      continue;
    }

    const body = skipBlockBody();
    const endLine = line;
    const context = contextStack.length > 0 ? contextStack.map((c) => c.label).join(" > ") : "<top-level>";
    rules.push({
      context,
      selector: normalized,
      startLine,
      endLine,
      body
    });
  }

  return { rules, keyframes };
}

/**
 * Parses a CSS string into style rules tagged with their enclosing at-rule context and line numbers.
 *
 * @param {string} cssText
 * @returns {Array<{ context: string, selector: string, startLine: number, endLine: number }>}
 */
export function parseCssRules(cssText) {
  return parseCssStructure(cssText).rules.map(({ context, selector, startLine, endLine }) => ({
    context,
    selector,
    startLine,
    endLine
  }));
}

/**
 * Splits a comma-separated CSS selector list on top-level commas,
 * preserving commas inside parentheses, attribute brackets, and quoted strings.
 *
 * @param {string} selectorList
 * @returns {string[]}
 */
export function splitSelectorList(selectorList) {
  const parts = [];
  let current = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  let quoteChar = null;

  for (let i = 0; i < selectorList.length; i += 1) {
    const ch = selectorList[i];
    if (quoteChar) {
      current += ch;
      if (ch === "\\" && i + 1 < selectorList.length) {
        i += 1;
        current += selectorList[i];
      } else if (ch === quoteChar) {
        quoteChar = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quoteChar = ch;
      current += ch;
    } else if (ch === "(") {
      parenDepth += 1;
      current += ch;
    } else if (ch === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
    } else if (ch === "[") {
      bracketDepth += 1;
      current += ch;
    } else if (ch === "]") {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
    } else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const trimmed = current.trim();
      if (trimmed) parts.push(trimmed);
      current = "";
    } else {
      current += ch;
    }
  }

  const trimmed = current.trim();
  if (trimmed) parts.push(trimmed);
  return parts;
}

/**
 * Strips attribute selectors ([...]) and quoted strings from a CSS selector
 * before extracting class and ID identifiers.
 *
 * @param {string} selector
 * @returns {string}
 */
function stripAttributesAndStrings(selector) {
  let out = "";
  let bracketDepth = 0;
  let quoteChar = null;

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quoteChar) {
      if (ch === "\\" && i + 1 < selector.length) {
        i += 1;
      } else if (ch === quoteChar) {
        quoteChar = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quoteChar = ch;
      continue;
    }
    if (ch === "[") {
      bracketDepth += 1;
      continue;
    }
    if (ch === "]") {
      bracketDepth = Math.max(0, bracketDepth - 1);
      continue;
    }
    if (bracketDepth === 0) {
      out += ch;
    }
  }

  return out;
}

/**
 * Extracts class and ID names from a single CSS selector.
 *
 * @param {string} selector
 * @returns {{ classes: string[], ids: string[] }}
 */
function extractSelectorIdentifiers(selector) {
  const cleaned = stripAttributesAndStrings(selector);
  const classes = [...cleaned.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)].map((m) => m[1]);
  const ids = [...cleaned.matchAll(/#([a-zA-Z_-][a-zA-Z0-9_-]*)/g)].map((m) => m[1]);
  return { classes, ids };
}

/**
 * Returns true when a class name matches an explicitly allowlisted dynamic or third-party prefix.
 *
 * @param {string} className
 * @returns {boolean}
 */
function isAllowlistedClass(className) {
  return ALLOWED_CLASS_PREFIXES.some((prefix) => className.startsWith(prefix));
}

/**
 * Scans project source files and returns all identifier tokens found across HTML, JS, MJS, and JSON sources.
 *
 * @param {string} rootDir
 * @returns {{ tokens: Set<string>, scannedFiles: number }}
 */
function collectReferenceTokens(rootDir) {
  const excludedAbsPaths = new Set(EXCLUDED_REFERENCE_REL_PATHS.map((rel) => path.resolve(rootDir, rel)));
  const files = [];

  const indexHtmlPath = path.resolve(rootDir, "web/index.html");
  if (fs.existsSync(indexHtmlPath)) {
    files.push(indexHtmlPath);
  }

  for (const relDir of REFERENCE_SCAN_DIRS) {
    const absDir = path.join(rootDir, relDir);
    for (const filePath of listFiles(absDir, REFERENCE_EXTENSIONS)) {
      const resolved = path.resolve(filePath);
      if (!excludedAbsPaths.has(resolved)) {
        files.push(resolved);
      }
    }
  }

  const tokens = new Set();
  const tokenRe = /[a-zA-Z0-9_-]+/g;
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, "utf8");
    tokenRe.lastIndex = 0;
    let match = tokenRe.exec(content);
    while (match !== null) {
      tokens.add(match[0]);
      match = tokenRe.exec(content);
    }
  }

  return { tokens, scannedFiles: files.length };
}

/**
 * Audits a CSS file for duplicate (context, selector) pairs.
 *
 * @param {string} [rootDir=process.cwd()]
 * @param {string} [relCssPath="web/style.css"]
 * @returns {{ ok: boolean, file: string, totalRules: number, duplicates: Array<{ context: string, selector: string, lines: number[] }> }}
 */
export function auditCssDuplicates(rootDir = process.cwd(), relCssPath = "web/style.css") {
  const fullPath = path.join(rootDir, relCssPath);
  const cssText = fs.readFileSync(fullPath, "utf8");
  const rules = parseCssRules(cssText);
  const seen = new Map();

  for (const rule of rules) {
    const key = `${rule.context}\0${rule.selector}`;
    if (!seen.has(key)) {
      seen.set(key, { context: rule.context, selector: rule.selector, lines: [] });
    }
    seen.get(key).lines.push(rule.startLine);
  }

  const duplicates = [];
  for (const entry of seen.values()) {
    if (entry.lines.length > 1) {
      duplicates.push(entry);
    }
  }

  return {
    ok: duplicates.length === 0,
    file: relCssPath.replace(/\\/g, "/"),
    totalRules: rules.length,
    duplicates
  };
}

/**
 * Audits a CSS file for unreferenced class selectors, ID selectors, and @keyframes blocks.
 *
 * @param {string} [rootDir=process.cwd()]
 * @param {string} [relCssPath="web/style.css"]
 * @returns {{
 *   ok: boolean,
 *   file: string,
 *   totalRules: number,
 *   scannedFiles: number,
 *   unusedClasses: Array<{ name: string, lines: number[], selectors: string[] }>,
 *   unusedIds: Array<{ name: string, lines: number[], selectors: string[] }>,
 *   unusedKeyframes: Array<{ name: string, line: number }>
 * }}
 */
export function auditCssUnusedSelectors(rootDir = process.cwd(), relCssPath = "web/style.css") {
  const fullPath = path.join(rootDir, relCssPath);
  const cssText = fs.readFileSync(fullPath, "utf8");
  const { rules, keyframes } = parseCssStructure(cssText);
  const { tokens, scannedFiles } = collectReferenceTokens(rootDir);

  if (scannedFiles === 0) {
    return {
      ok: true,
      skipped: true,
      file: relCssPath.replace(/\\/g, "/"),
      totalRules: rules.length,
      scannedFiles: 0,
      unusedClasses: [],
      unusedIds: [],
      unusedKeyframes: []
    };
  }

  const unusedClassMap = new Map();
  const unusedIdMap = new Map();
  const liveCssBodyTokens = new Set();
  const tokenRe = /[a-zA-Z0-9_-]+/g;

  for (const rule of rules) {
    if (rule.context.includes("@keyframes") || rule.context.includes("@-webkit-keyframes")) {
      continue;
    }

    const selectorParts = splitSelectorList(rule.selector);
    let hasLivePart = false;

    for (const part of selectorParts) {
      const { classes, ids } = extractSelectorIdentifiers(part);
      let partIsDead = false;

      for (const cls of classes) {
        if (!isAllowlistedClass(cls) && !tokens.has(cls)) {
          partIsDead = true;
          if (!unusedClassMap.has(cls)) {
            unusedClassMap.set(cls, { name: cls, lines: new Set(), selectors: new Set() });
          }
          const entry = unusedClassMap.get(cls);
          entry.lines.add(rule.startLine);
          entry.selectors.add(part);
        }
      }

      for (const id of ids) {
        if (!tokens.has(id)) {
          partIsDead = true;
          if (!unusedIdMap.has(id)) {
            unusedIdMap.set(id, { name: id, lines: new Set(), selectors: new Set() });
          }
          const entry = unusedIdMap.get(id);
          entry.lines.add(rule.startLine);
          entry.selectors.add(part);
        }
      }

      if (!partIsDead) {
        hasLivePart = true;
      }
    }

    if (hasLivePart) {
      tokenRe.lastIndex = 0;
      let match = tokenRe.exec(rule.body);
      while (match !== null) {
        liveCssBodyTokens.add(match[0]);
        match = tokenRe.exec(rule.body);
      }
    }
  }

  const unusedClasses = [...unusedClassMap.values()]
    .map((entry) => ({
      name: entry.name,
      lines: [...entry.lines].sort((a, b) => a - b),
      selectors: [...entry.selectors].sort()
    }))
    .sort((a, b) => a.lines[0] - b.lines[0] || a.name.localeCompare(b.name));

  const unusedIds = [...unusedIdMap.values()]
    .map((entry) => ({
      name: entry.name,
      lines: [...entry.lines].sort((a, b) => a - b),
      selectors: [...entry.selectors].sort()
    }))
    .sort((a, b) => a.lines[0] - b.lines[0] || a.name.localeCompare(b.name));

  const unusedKeyframes = keyframes
    .filter((kf) => !tokens.has(kf.name) && !liveCssBodyTokens.has(kf.name))
    .map((kf) => ({ name: kf.name, line: kf.startLine }))
    .sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));

  return {
    ok: unusedClasses.length === 0 && unusedIds.length === 0 && unusedKeyframes.length === 0,
    file: relCssPath.replace(/\\/g, "/"),
    totalRules: rules.length,
    scannedFiles,
    unusedClasses,
    unusedIds,
    unusedKeyframes
  };
}

function main() {
  const relCssPath = process.argv[2] || "web/style.css";
  const dupResult = auditCssDuplicates(process.cwd(), relCssPath);
  const unusedResult = auditCssUnusedSelectors(process.cwd(), relCssPath);

  console.log(`CSS rules audited (${dupResult.file}): ${dupResult.totalRules}`);
  console.log(`Duplicate (context, selector) pairs: ${dupResult.duplicates.length}`);
  console.log(
    `Unused CSS references (scanned ${unusedResult.scannedFiles} files): ${unusedResult.unusedClasses.length} classes, ${unusedResult.unusedIds.length} IDs, ${unusedResult.unusedKeyframes.length} @keyframes`
  );

  if (!dupResult.ok) {
    console.error(`\n✖ Duplicate CSS selectors found in ${dupResult.file}:`);
    for (const dup of dupResult.duplicates) {
      const locations = dup.lines.map((ln) => `${dupResult.file}:${ln}`).join(", ");
      const ctxLabel = dup.context === "<top-level>" ? "top-level" : dup.context;
      console.error(`  - [${ctxLabel}] "${dup.selector}" repeated ${dup.lines.length}x at ${locations}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`✓ No duplicate CSS selectors found in ${dupResult.file}!`);
  }

  if (!unusedResult.ok) {
    console.error(`\n✖ Unreferenced CSS selectors or @keyframes found in ${unusedResult.file}:`);
    for (const item of unusedResult.unusedClasses) {
      const locations = item.lines.map((ln) => `${unusedResult.file}:${ln}`).join(", ");
      console.error(`  - [unused-class] ".${item.name}" at ${locations}`);
    }
    for (const item of unusedResult.unusedIds) {
      const locations = item.lines.map((ln) => `${unusedResult.file}:${ln}`).join(", ");
      console.error(`  - [unused-id] "#${item.name}" at ${locations}`);
    }
    for (const item of unusedResult.unusedKeyframes) {
      console.error(`  - [unused-keyframes] "@keyframes ${item.name}" at ${unusedResult.file}:${item.line}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`✓ No unreferenced CSS classes, IDs, or @keyframes found in ${unusedResult.file}!`);
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
