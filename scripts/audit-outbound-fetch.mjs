#!/usr/bin/env node
// scripts/audit-outbound-fetch.mjs
// Zero-dependency static audit that rejects raw fetch() calls in server/src/
// (outside server/src/http.js, generated server/src/ui.js, and inline browser <script> templates)
// and untimed fetch() calls in mcp/server.mjs.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles } from "./audit-utils.mjs";

const EXCLUDED_SERVER_FILES = new Set(["server/src/http.js", "server/src/ui.js"]);
const RAW_FETCH_REGEX = /(?:(?<![.\w$])fetch|\b(?:globalThis|self)\s*\.\s*fetch)\s*\(/g;

function blankPreservingNewlines(text) {
  return text.replace(/[^\r\n]/g, " ");
}

/**
 * Strips inline HTML <script>...</script> blocks and JS line/block comments while
 * preserving exact line numbers.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripCommentsAndInlineScripts(source) {
  const withoutInlineScripts = String(source || "").replace(
    /<script\b[^>]*>[\s\S]*?<\/script>/gi,
    blankPreservingNewlines
  );

  let out = "";
  let i = 0;
  let quote = null;

  while (i < withoutInlineScripts.length) {
    const ch = withoutInlineScripts[i];
    const next = withoutInlineScripts[i + 1];

    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < withoutInlineScripts.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "/") {
      out += "  ";
      i += 2;
      while (i < withoutInlineScripts.length && withoutInlineScripts[i] !== "\n" && withoutInlineScripts[i] !== "\r") {
        out += " ";
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      out += "  ";
      i += 2;
      while (i < withoutInlineScripts.length) {
        if (withoutInlineScripts[i] === "*" && withoutInlineScripts[i + 1] === "/") {
          out += "  ";
          i += 2;
          break;
        }
        out += withoutInlineScripts[i] === "\n" || withoutInlineScripts[i] === "\r" ? withoutInlineScripts[i] : " ";
        i += 1;
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function getLineNumberAt(content, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function isDeclarationBeforeFetch(linePrefix) {
  return /\b(?:async|function)\s*$/.test(linePrefix);
}

/**
 * Finds raw fetch() calls in a server source file.
 *
 * @param {string} relPath
 * @param {string} source
 * @returns {Array<{ file: string, line: number, snippet: string, reason: string }>}
 */
export function scanServerFileForRawFetch(relPath, source) {
  const sanitized = stripCommentsAndInlineScripts(source);
  const rawLines = String(source || "").split(/\r?\n/);
  const sanitizedLines = sanitized.split(/\r?\n/);
  const violations = [];

  RAW_FETCH_REGEX.lastIndex = 0;
  for (let match = RAW_FETCH_REGEX.exec(sanitized); match !== null; match = RAW_FETCH_REGEX.exec(sanitized)) {
    const lineNum = getLineNumberAt(sanitized, match.index);
    const lineStart = sanitized.lastIndexOf("\n", match.index - 1) + 1;
    const linePrefix = sanitized.slice(lineStart, match.index);

    if (isDeclarationBeforeFetch(linePrefix)) {
      continue;
    }

    const sanitizedLine = sanitizedLines[lineNum - 1] || "";
    if (/^\s*(?:async\s+)?fetch\s*\([^)]*\)\s*\{/.test(sanitizedLine)) {
      continue;
    }

    violations.push({
      file: relPath,
      line: lineNum,
      snippet: (rawLines[lineNum - 1] || "").trim(),
      reason: "Raw fetch() call in server/src/ must use fetchWithTimeout() or fetchPinnedWithTimeout() from http.js."
    });
  }

  return violations;
}

/**
 * Verifies every fetch() call in mcp/server.mjs uses an AbortSignal.timeout() timeout signal.
 *
 * @param {string} relPath
 * @param {string} source
 * @returns {Array<{ file: string, line: number, snippet: string, reason: string }>}
 */
export function scanMcpFileForUntimedFetch(relPath, source) {
  const sanitized = stripCommentsAndInlineScripts(source);
  const rawLines = String(source || "").split(/\r?\n/);
  const sanitizedLines = sanitized.split(/\r?\n/);
  const violations = [];

  RAW_FETCH_REGEX.lastIndex = 0;
  for (let match = RAW_FETCH_REGEX.exec(sanitized); match !== null; match = RAW_FETCH_REGEX.exec(sanitized)) {
    const lineNum = getLineNumberAt(sanitized, match.index);
    const lineStart = sanitized.lastIndexOf("\n", match.index - 1) + 1;
    const linePrefix = sanitized.slice(lineStart, match.index);

    if (isDeclarationBeforeFetch(linePrefix)) {
      continue;
    }

    const windowStart = Math.max(0, lineNum - 25);
    const windowEnd = Math.min(sanitizedLines.length, lineNum + 5);
    const contextBlock = sanitizedLines.slice(windowStart, windowEnd).join("\n");

    const hasTimeoutFactory = /\bAbortSignal\.timeout\s*\(/.test(contextBlock);
    const passesSignal = /\bsignal\s*:|\bsignal\s*,|\bsignal\s*\)|\bAbortSignal\.timeout\s*\(/.test(contextBlock);

    if (!hasTimeoutFactory || !passesSignal) {
      violations.push({
        file: relPath,
        line: lineNum,
        snippet: (rawLines[lineNum - 1] || "").trim(),
        reason: "Outbound fetch() in mcp/server.mjs must pass an AbortSignal.timeout() signal."
      });
    }
  }

  return violations;
}

/**
 * Audits server/src/ and mcp/server.mjs for untimed outbound fetch() calls.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {{ ok: boolean, scannedFiles: number, violations: Array<{ file: string, line: number, snippet: string, reason: string }> }}
 */
export function auditOutboundFetch(rootDir = process.cwd()) {
  const serverSrcDir = path.join(rootDir, "server", "src");
  const serverFiles = listFiles(serverSrcDir, [".js", ".mjs"]);
  const violations = [];
  let scannedFiles = 0;

  for (const absPath of serverFiles) {
    const relPath = path.relative(rootDir, absPath).replace(/\\/g, "/");
    if (EXCLUDED_SERVER_FILES.has(relPath)) continue;
    scannedFiles += 1;
    const content = fs.readFileSync(absPath, "utf8");
    violations.push(...scanServerFileForRawFetch(relPath, content));
  }

  const mcpServerPath = path.join(rootDir, "mcp", "server.mjs");
  if (fs.existsSync(mcpServerPath)) {
    scannedFiles += 1;
    const content = fs.readFileSync(mcpServerPath, "utf8");
    violations.push(...scanMcpFileForUntimedFetch("mcp/server.mjs", content));
  }

  return {
    ok: violations.length === 0,
    scannedFiles,
    violations
  };
}

function main() {
  const result = auditOutboundFetch(process.cwd());
  if (!result.ok) {
    console.error("\x1b[31m✖ Outbound fetch timeout audit failed:\x1b[0m");
    for (const v of result.violations) {
      console.error(`  - ${v.file}:${v.line} — ${v.reason}`);
      if (v.snippet) {
        console.error(`    ${v.snippet}`);
      }
    }
    process.exit(1);
  }
  console.log(
    `\x1b[32m✓ Outbound fetch timeout audit passed: ${result.scannedFiles} server/MCP files checked (0 untimed fetch() calls).\x1b[0m`
  );
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
