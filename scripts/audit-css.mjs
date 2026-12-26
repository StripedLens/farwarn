// scripts/audit-css.mjs
// Zero-dependency CSS duplicate-selector audit for web/style.css.
// Parses stylesheets by at-rule context (@media, @keyframes, @supports, @layer, @container, etc.)
// so responsive or feature-query overrides remain valid while duplicate selectors in the same
// context fail verification with exact file and line numbers.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
 * Parses a CSS string into style rules tagged with their enclosing at-rule context and line numbers.
 *
 * @param {string} cssText
 * @returns {Array<{ context: string, selector: string, startLine: number, endLine: number }>}
 */
export function parseCssRules(cssText) {
  const src = String(cssText || "");
  const len = src.length;
  const rules = [];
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
  }

  while (i < len) {
    skipWhitespaceAndComments();
    if (i >= len) break;

    if (src[i] === "}") {
      contextStack.pop();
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
        contextStack.push(normalized);
      } else {
        // Non-nesting declaration-block at-rules (@font-face, @page, @property, etc.)
        skipBlockBody();
      }
      continue;
    }

    skipBlockBody();
    const endLine = line;
    const context = contextStack.length > 0 ? contextStack.join(" > ") : "<top-level>";
    rules.push({
      context,
      selector: normalized,
      startLine,
      endLine
    });
  }

  return rules;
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

function main() {
  const relCssPath = process.argv[2] || "web/style.css";
  const result = auditCssDuplicates(process.cwd(), relCssPath);

  console.log(`CSS rules audited (${result.file}): ${result.totalRules}`);
  console.log(`Duplicate (context, selector) pairs: ${result.duplicates.length}`);

  if (!result.ok) {
    console.error(`\n✖ Duplicate CSS selectors found in ${result.file}:`);
    for (const dup of result.duplicates) {
      const locations = dup.lines.map((ln) => `${result.file}:${ln}`).join(", ");
      const ctxLabel = dup.context === "<top-level>" ? "top-level" : dup.context;
      console.error(`  - [${ctxLabel}] "${dup.selector}" repeated ${dup.lines.length}x at ${locations}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`✓ No duplicate CSS selectors found in ${result.file}!`);
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
