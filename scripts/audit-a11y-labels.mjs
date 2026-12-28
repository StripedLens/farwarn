#!/usr/bin/env node
// scripts/audit-a11y-labels.mjs
// Zero-dependency static accessibility audit for web/index.html, docs/pipeline_explorer.html,
// and web/src/ templates. Catches:
//   1. Unlabeled .switch-toggle checkboxes
//   2. Unlabeled <input>, <select>, and <textarea> form controls
//   3. Unlabeled icon-only <button> elements
//   4. Prohibited aria-label / aria-labelledby on generic <div> elements without a role

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles } from "./audit-utils.mjs";

const IGNORED_INPUT_TYPES = new Set(["hidden", "submit", "button", "reset", "image"]);

// Helper function names whose template output is purely decorative icons/attributes.
const ICON_ONLY_EXPR_RE = /^(?:renderIcon|hazardIcon)\s*\(|^CHEVRON_ICON$|^spinStyle$|^spinInlineStyle$/;

function getLineNumber(content, index) {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/**
 * Finds the closing `>` of an HTML opening tag starting at `startIndex` (pointing at `<`),
 * skipping quoted strings and balanced `${...}` template literal expressions.
 */
function findTagEnd(content, startIndex) {
  let i = startIndex + 1;
  let quote = null;
  while (i < content.length) {
    const ch = content[i];
    if (quote) {
      if (ch === "\\" && i + 1 < content.length) {
        i += 2;
        continue;
      }
      if (ch === "$" && content[i + 1] === "{") {
        i = skipTemplateExpr(content, i);
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === "$" && content[i + 1] === "{") {
      i = skipTemplateExpr(content, i);
      continue;
    }
    if (ch === ">") {
      return i;
    }
    i += 1;
  }
  return -1;
}

function skipTemplateExpr(content, startIndex) {
  let i = startIndex + 2; // after `${`
  let depth = 1;
  let quote = null;
  while (i < content.length && depth > 0) {
    const ch = content[i];
    if (quote) {
      if (ch === "\\" && i + 1 < content.length) {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    i += 1;
  }
  return i;
}

/**
 * Parses attributes from an HTML opening tag string (e.g. `<input type="text" aria-label="Foo">`).
 */
function parseTagAttributes(tagText) {
  const attrs = new Map();
  let hasDynamicAttrSpread = false;

  // Strip leading `<tagName` and trailing `/>` or `>`
  const bodyMatch = tagText.match(/^<[a-zA-Z0-9-]+\s*([\s\S]*?)\/?>$/);
  if (!bodyMatch) return { attrs, hasDynamicAttrSpread };
  const body = bodyMatch[1];

  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i += 1;
    if (i >= body.length) break;

    if (body[i] === "$" && body[i + 1] === "{") {
      const next = skipTemplateExpr(body, i);
      const expr = body.slice(i + 2, next - 1).trim();
      if (/serializeAttributes|aria-label|aria-labelledby/.test(expr)) {
        hasDynamicAttrSpread = true;
      }
      i = next;
      continue;
    }

    const nameStart = i;
    while (i < body.length && /[a-zA-Z0-9_:-]/.test(body[i])) i += 1;
    const name = body.slice(nameStart, i).toLowerCase();
    if (!name) {
      i += 1;
      continue;
    }

    while (i < body.length && /\s/.test(body[i])) i += 1;
    if (body[i] !== "=") {
      attrs.set(name, "");
      continue;
    }
    i += 1; // skip `=`
    while (i < body.length && /\s/.test(body[i])) i += 1;

    if (body[i] === '"' || body[i] === "'") {
      const q = body[i];
      i += 1;
      const valStart = i;
      while (i < body.length) {
        if (body[i] === "$" && body[i + 1] === "{") {
          i = skipTemplateExpr(body, i);
          continue;
        }
        if (body[i] === q) break;
        i += 1;
      }
      attrs.set(name, body.slice(valStart, i));
      if (i < body.length && body[i] === q) i += 1;
    } else {
      const valStart = i;
      while (i < body.length && !/\s/.test(body[i])) i += 1;
      attrs.set(name, body.slice(valStart, i));
    }
  }

  return { attrs, hasDynamicAttrSpread };
}

function hasNonEmptyAttr(attrs, name) {
  if (!attrs.has(name)) return false;
  const val = attrs.get(name);
  return typeof val === "string" && val.trim().length > 0;
}

function hasProgrammaticAriaName(attrs, hasDynamicAttrSpread = false) {
  if (hasDynamicAttrSpread) return true;
  return hasNonEmptyAttr(attrs, "aria-label") || hasNonEmptyAttr(attrs, "aria-labelledby");
}

/**
 * Strips decorative `<svg>...</svg>`, `<span ... aria-hidden="true">...</span>`,
 * `<span class="switch-slider">...</span>`, HTML tags, and HTML entities from inner markup
 * to determine whether readable text remains.
 */
function hasReadableInnerText(innerHtml) {
  // 1. Check template expressions: if any non-icon interpolation exists, treat as readable dynamic text
  let idx = 0;
  let withoutExprs = "";
  while (idx < innerHtml.length) {
    if (innerHtml[idx] === "$" && innerHtml[idx + 1] === "{") {
      const next = skipTemplateExpr(innerHtml, idx);
      const expr = innerHtml.slice(idx + 2, next - 1).trim();
      if (expr && !ICON_ONLY_EXPR_RE.test(expr)) {
        // Check if expression only yields punctuation/symbols/emoji (e.g. `cond ? "⏸" : "▶"`)
        const stringLiterals = [...expr.matchAll(/["']([^"']*)["']/g)].map((m) => m[1]);
        const isOnlySymbolLiterals =
          stringLiterals.length > 0 &&
          /^[^a-zA-Z0-9]*$/.test(stringLiterals.join("")) &&
          !/[a-zA-Z0-9]{2,}/.test(
            expr
              .replace(/["'][^"']*["']/g, "")
              .replace(/\b(?:state|isRadarAnimated|fState|true|false)\b|\.[a-zA-Z0-9_]+/g, "")
          );
        if (!isOnlySymbolLiterals) {
          return true;
        }
      }
      idx = next;
      continue;
    }
    withoutExprs += innerHtml[idx];
    idx += 1;
  }

  // 2. Remove <svg ...>...</svg>
  let stripped = withoutExprs.replace(/<svg\b[\s\S]*?<\/svg>/gi, " ");
  // 3. Remove aria-hidden="true" spans and switch-slider spans
  stripped = stripped.replace(/<span\b[^>]*\baria-hidden=["']true["'][^>]*>[\s\S]*?<\/span>/gi, " ");
  stripped = stripped.replace(/<span\b[^>]*\bclass=["'][^"']*\bswitch-slider\b[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, " ");
  // 4. Remove remaining HTML tags
  stripped = stripped.replace(/<[^>]+>/g, " ");
  // 5. Decode/strip common decorative HTML entities (&times;, &bull;, &rarr;, &larr;, &nbsp;, etc.)
  stripped = stripped.replace(
    /&(?:times|bull|nbsp|rarr|larr|uarr|darr|laquo|raquo|lsaquo|rsaquo|hellip|#\d+|#x[0-9a-f]+);/gi,
    " "
  );
  // 6. Check for any alphanumeric / letter characters
  return /[a-zA-Z0-9]/.test(stripped);
}

/**
 * Strips HTML comments (`<!-- ... -->`) while preserving newlines for accurate line numbers.
 */
function stripHtmlComments(content) {
  return content.replace(/<!--[\s\S]*?-->/g, (match) => match.replace(/[^\n]/g, " "));
}

/**
 * Strips JS block (`/* ... *\/`) and line (`// ...`) comments outside string/template literals
 * while preserving newlines so line numbers remain exact.
 */
function stripJsComments(content) {
  let out = "";
  let i = 0;
  let quote = null;
  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < content.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = content.indexOf("*/", i + 2);
      const stop = end === -1 ? content.length : end + 2;
      out += content.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
      continue;
    }
    if (ch === "/" && next === "/") {
      const end = content.indexOf("\n", i + 2);
      const stop = end === -1 ? content.length : end;
      out += " ".repeat(stop - i);
      i = stop;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/**
 * Audits HTML or JS-template content for missing accessible labels and prohibited generic div ARIA labels.
 *
 * @param {string} content
 * @param {string} filePath
 * @returns {Array<{file: string, line: number, rule: string, message: string}>}
 */
export function auditHtmlContent(content, filePath = "<memory>") {
  const findings = [];
  const withoutJsComments = filePath.endsWith(".js") || filePath.endsWith(".mjs") ? stripJsComments(content) : content;
  const cleaned = stripHtmlComments(withoutJsComments);

  // Collect all `<label for="...">` targets in this file
  const labelForIds = new Set();
  const labelRanges = [];

  const labelOpenRe = /<label\b/gi;
  for (const match of cleaned.matchAll(labelOpenRe)) {
    const openStart = match.index;
    const openEnd = findTagEnd(cleaned, openStart);
    if (openEnd === -1) continue;
    const openTag = cleaned.slice(openStart, openEnd + 1);
    const { attrs } = parseTagAttributes(openTag);
    const forVal = attrs.get("for");
    if (forVal && forVal.trim()) {
      labelForIds.add(forVal.trim());
    }

    const closeIdx = cleaned.indexOf("</label>", openEnd + 1);
    if (closeIdx !== -1) {
      const inner = cleaned.slice(openEnd + 1, closeIdx);
      const classAttr = attrs.get("class") || "";
      const isSwitchToggle = /\bswitch-toggle\b/.test(classAttr);
      const hasVisibleText = hasReadableInnerText(inner);
      labelRanges.push({
        start: openEnd + 1,
        end: closeIdx,
        isSwitchToggle,
        hasVisibleText
      });
    }
  }

  // 1 & 2. Audit <input>, <select>, <textarea>
  const controlRe = /<(input|select|textarea)\b/gi;
  for (const match of cleaned.matchAll(controlRe)) {
    const tagName = match[1].toLowerCase();
    const start = match.index;
    const end = findTagEnd(cleaned, start);
    if (end === -1) continue;

    const tagText = cleaned.slice(start, end + 1);
    const { attrs, hasDynamicAttrSpread } = parseTagAttributes(tagText);

    if (tagName === "input") {
      const inputType = (attrs.get("type") || "text").trim().toLowerCase();
      if (IGNORED_INPUT_TYPES.has(inputType)) continue;
    }

    if (hasProgrammaticAriaName(attrs, hasDynamicAttrSpread)) continue;

    const id = (attrs.get("id") || "").trim();
    if (id && labelForIds.has(id)) continue;

    const enclosingLabel = labelRanges.find((r) => start >= r.start && end <= r.end);
    if (enclosingLabel) {
      if (enclosingLabel.isSwitchToggle) {
        if (!enclosingLabel.hasVisibleText) {
          findings.push({
            file: filePath,
            line: getLineNumber(cleaned, start),
            rule: "unlabeled-switch-toggle",
            message: `.switch-toggle checkbox${id ? ` (#${id})` : ""} is missing aria-label or visible label text`
          });
        }
        continue;
      }
      if (enclosingLabel.hasVisibleText) continue;
    }

    findings.push({
      file: filePath,
      line: getLineNumber(cleaned, start),
      rule: "unlabeled-form-control",
      message: `<${tagName}>${id ? ` (#${id})` : ""} is missing aria-label, aria-labelledby, or associated <label>`
    });
  }

  // 3. Audit icon-only <button> elements
  const buttonRe = /<button\b/gi;
  for (const match of cleaned.matchAll(buttonRe)) {
    const start = match.index;
    const end = findTagEnd(cleaned, start);
    if (end === -1) continue;

    const openTag = cleaned.slice(start, end + 1);
    const { attrs, hasDynamicAttrSpread } = parseTagAttributes(openTag);
    if (hasProgrammaticAriaName(attrs, hasDynamicAttrSpread)) continue;

    const closeIdx = cleaned.indexOf("</button>", end + 1);
    if (closeIdx === -1) continue;

    const inner = cleaned.slice(end + 1, closeIdx);
    if (!hasReadableInnerText(inner)) {
      const id = (attrs.get("id") || "").trim();
      findings.push({
        file: filePath,
        line: getLineNumber(cleaned, start),
        rule: "unlabeled-icon-button",
        message: `Icon-only <button>${id ? ` (#${id})` : ""} is missing aria-label or aria-labelledby`
      });
    }
  }

  // 4. Audit prohibited aria-label / aria-labelledby on generic <div> elements without role
  const divRe = /<div\b/gi;
  for (const match of cleaned.matchAll(divRe)) {
    const start = match.index;
    const end = findTagEnd(cleaned, start);
    if (end === -1) continue;

    const openTag = cleaned.slice(start, end + 1);
    const { attrs } = parseTagAttributes(openTag);
    if (
      (hasNonEmptyAttr(attrs, "aria-label") || hasNonEmptyAttr(attrs, "aria-labelledby")) &&
      !hasNonEmptyAttr(attrs, "role")
    ) {
      const id = (attrs.get("id") || "").trim();
      const cls = (attrs.get("class") || "").trim();
      const targetDesc = id ? `#${id}` : cls ? `.${cls.split(/\s+/)[0]}` : "div";
      findings.push({
        file: filePath,
        line: getLineNumber(cleaned, start),
        rule: "prohibited-div-aria-label",
        message: `Generic <div> (${targetDesc}) sets aria-label/aria-labelledby without a valid role attribute`
      });
    }
  }

  return findings;
}

/**
 * Runs the accessibility label audit across `web/index.html`, `docs/pipeline_explorer.html`,
 * and all JS files under `web/src/`.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {{ scannedFiles: number, findings: Array<{file: string, line: number, rule: string, message: string}> }}
 */
export function auditA11yLabels(rootDir = process.cwd()) {
  const targetFiles = [];
  const staticFiles = [path.join(rootDir, "web", "index.html"), path.join(rootDir, "docs", "pipeline_explorer.html")];
  for (const file of staticFiles) {
    if (fs.existsSync(file)) targetFiles.push(file);
  }

  const jsFiles = listFiles(path.join(rootDir, "web", "src"), [".js"]);
  targetFiles.push(...jsFiles);

  const findings = [];
  for (const file of targetFiles) {
    const content = fs.readFileSync(file, "utf8");
    const relPath = path.relative(rootDir, file);
    findings.push(...auditHtmlContent(content, relPath));
  }

  return {
    scannedFiles: targetFiles.length,
    findings
  };
}

function main() {
  const { scannedFiles, findings } = auditA11yLabels(process.cwd());
  if (findings.length > 0) {
    console.error(
      `\x1b[31m✖ Accessibility label audit failed with ${findings.length} violation(s) across ${scannedFiles} files:\x1b[0m`
    );
    for (const item of findings) {
      console.error(`  - [${item.rule}] ${item.file}:${item.line} — ${item.message}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `\x1b[32m✓ Accessibility label audit passed: ${scannedFiles} files checked (0 unlabeled controls, 0 prohibited generic div ARIA labels).\x1b[0m`
  );
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
