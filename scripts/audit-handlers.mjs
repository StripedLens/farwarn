#!/usr/bin/env node
// scripts/audit-handlers.mjs
// Automated verification: Scans web/index.html and web/src (.js/.html) to ensure every
// inline event handler (onclick, onchange, onsubmit, oninput, etc.) is assigned to
// window.<fn> across web/src and, when built, present on window in web/app.js.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles } from "./audit-utils.mjs";

export const HANDLER_REGEX = /\bon[a-z]+\s*=\s*["']\s*(?:return\s+)?([a-zA-Z0-9_$]+)\s*\(/gi;
export const WINDOW_ASSIGN_REGEX = /\bwindow\.([a-zA-Z0-9_$]+)\s*=(?!=)/g;
export const GLOBAL_DOT_READ_REGEX = /\b(?:window|globalThis|self)\??\.([a-zA-Z0-9_$]+)(?![a-zA-Z0-9_$])(?!\s*=(?!=))/g;
export const GLOBAL_BRACKET_READ_REGEX =
  /\b(?:window|globalThis|self)\??\[\s*["']([a-zA-Z0-9_$]+)["']\s*\](?!\s*=(?!=))/g;
export const IGNORED_HANDLERS = new Set([
  "alert",
  "confirm",
  "console",
  "event",
  "if",
  "preventDefault",
  "prompt",
  "return",
  "this",
  "void"
]);

/**
 * Extracts non-allowlisted inline event handler function names from HTML or JS template content.
 *
 * @param {string} content
 * @returns {string[]}
 */
export function extractInlineHandlers(content) {
  const handlers = [];
  for (const match of content.matchAll(HANDLER_REGEX)) {
    const fn = match[1];
    if (!IGNORED_HANDLERS.has(fn)) {
      handlers.push(fn);
    }
  }
  return handlers;
}

/**
 * Extracts inline event handler calls that appear after another statement (e.g.
 * `onclick="event.stopPropagation(); fn()"`) or inside conditional template expressions
 * (e.g. `ondragover="${cond ? "" : "fn(event)"}"`), while ignoring `${...}` value interpolations.
 *
 * @param {string} content
 * @returns {Set<string>}
 */
export function extractSupplementaryInlineHandlers(content) {
  const handlers = new Set();

  // 1. Multi-statement inline attributes: strip ${...} interpolations before scanning statements.
  const attrRegex = /\bon[a-z]+\s*=\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)')/gi;
  for (const match of content.matchAll(attrRegex)) {
    const raw = match[1] ?? match[2] ?? "";
    if (!raw || raw.startsWith("${")) continue;
    const stripped = raw.replace(/\$\{[^}]*\}?/g, "");
    for (const stmt of stripped.matchAll(/(?:^|[;{}])\s*(?:return\s+)?([a-zA-Z0-9_$]+)\s*\(/g)) {
      const fn = stmt[1];
      if (!IGNORED_HANDLERS.has(fn)) {
        handlers.add(fn);
      }
    }
  }

  // 2. Template-interpolated inline attributes: on*=" ${...} " containing quoted handler calls.
  const templateAttrStart = /\bon[a-z]+\s*=\s*["']\$\{/gi;
  for (const match of content.matchAll(templateAttrStart)) {
    let depth = 1;
    let i = match.index + match[0].length;
    const start = i;
    while (i < content.length && depth > 0) {
      if (content[i] === "{") depth += 1;
      else if (content[i] === "}") depth -= 1;
      i += 1;
    }
    if (depth === 0) {
      const expr = content.slice(start, i - 1);
      for (const call of expr.matchAll(/["'`]\s*(?:return\s+)?([a-zA-Z0-9_$]+)\s*\(/g)) {
        const fn = call[1];
        if (!IGNORED_HANDLERS.has(fn)) {
          handlers.add(fn);
        }
      }
    }
  }

  return handlers;
}

/**
 * Extracts explicit property reads on `window`, `globalThis`, or `self` (excluding direct
 * assignments like `window.fn = ...` while preserving equality checks like `window.fn === ...`).
 *
 * @param {string} content
 * @returns {Set<string>}
 */
export function extractGlobalReads(content) {
  const reads = new Set();
  for (const match of content.matchAll(GLOBAL_DOT_READ_REGEX)) {
    reads.add(match[1]);
  }
  for (const match of content.matchAll(GLOBAL_BRACKET_READ_REGEX)) {
    reads.add(match[1]);
  }
  return reads;
}

/**
 * Extracts function names assigned to `window.<fn> = ...` (excluding equality comparisons).
 *
 * @param {string} content
 * @returns {Set<string>}
 */
export function extractWindowHandlers(content) {
  const exposed = new Set();
  for (const match of content.matchAll(WINDOW_ASSIGN_REGEX)) {
    exposed.add(match[1]);
  }
  return exposed;
}

/**
 * Audits inline event handlers in web/index.html and web/src against window.<fn>
 * assignments in web/src .js files and (when present) web/app.js, and verifies that
 * window.<fn> bridge assignments in web/src/main.js are referenced in web/.
 *
 * @param {string} [rootDir=process.cwd()]
 */
export function auditHandlers(rootDir = process.cwd()) {
  const webDir = path.join(rootDir, "web");
  const htmlFile = path.join(webDir, "index.html");
  const srcDir = path.join(webDir, "src");
  const mainFile = path.join(srcDir, "main.js");
  const bundleFile = path.join(webDir, "app.js");

  if (!fs.existsSync(htmlFile)) {
    return {
      ok: false,
      htmlMissing: true,
      totalHandlers: 0,
      missingInSrc: [],
      bundleExists: fs.existsSync(bundleFile),
      missingInBundle: [],
      mainBridgeCount: 0,
      unusedInMain: []
    };
  }

  const srcFiles = listFiles(srcDir, [".js", ".html"]);
  const scanFiles = [htmlFile, ...srcFiles];
  const found = new Map();

  for (const file of scanFiles) {
    const content = fs.readFileSync(file, "utf-8");
    const relPath = path.relative(rootDir, file);
    for (const fn of extractInlineHandlers(content)) {
      if (!found.has(fn)) found.set(fn, new Set());
      found.get(fn).add(relPath);
    }
  }

  const exposedInSrc = new Set();
  for (const file of srcFiles) {
    if (!file.endsWith(".js")) continue;
    const content = fs.readFileSync(file, "utf-8");
    for (const fn of extractWindowHandlers(content)) {
      exposedInSrc.add(fn);
    }
  }

  const missingInSrc = [];
  for (const [fn, files] of found.entries()) {
    if (!exposedInSrc.has(fn)) {
      missingInSrc.push({ fn, files: [...files].sort() });
    }
  }

  const bundleExists = fs.existsSync(bundleFile);
  const missingInBundle = [];
  if (bundleExists) {
    const exposedInBundle = extractWindowHandlers(fs.readFileSync(bundleFile, "utf-8"));
    const assetsDir = path.join(webDir, "assets");
    if (fs.existsSync(assetsDir)) {
      for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
        const chunkContent = fs.readFileSync(path.join(assetsDir, entry.name), "utf-8");
        for (const fn of extractWindowHandlers(chunkContent)) {
          exposedInBundle.add(fn);
        }
      }
    }
    for (const [fn, files] of found.entries()) {
      if (!exposedInBundle.has(fn)) {
        missingInBundle.push({ fn, files: [...files].sort() });
      }
    }
  }

  let mainBridgeCount = 0;
  const unusedInMain = [];
  if (fs.existsSync(mainFile)) {
    const mainContent = fs.readFileSync(mainFile, "utf-8");
    const mainExposed = extractWindowHandlers(mainContent);
    mainBridgeCount = mainExposed.size;

    const referencedGlobals = new Set(found.keys());
    const webFiles = listFiles(webDir, [".js", ".html"]);
    for (const file of webFiles) {
      const relPosix = path.relative(rootDir, file).split(path.sep).join("/");
      if (relPosix === "web/app.js" || relPosix.startsWith("web/app.js.") || relPosix.startsWith("web/assets/"))
        continue;
      const content = fs.readFileSync(file, "utf-8");
      for (const fn of extractSupplementaryInlineHandlers(content)) {
        referencedGlobals.add(fn);
      }
      for (const name of extractGlobalReads(content)) {
        referencedGlobals.add(name);
      }
    }

    for (const fn of [...mainExposed].sort()) {
      if (!referencedGlobals.has(fn)) {
        unusedInMain.push(fn);
      }
    }
  }

  return {
    ok: missingInSrc.length === 0 && missingInBundle.length === 0 && unusedInMain.length === 0,
    htmlMissing: false,
    totalHandlers: found.size,
    missingInSrc,
    bundleExists,
    missingInBundle,
    mainBridgeCount,
    unusedInMain
  };
}

function main() {
  const result = auditHandlers(process.cwd());

  if (result.htmlMissing) {
    console.error("❌ web/index.html not found.");
    process.exit(1);
  }

  console.log(`Audited ${result.totalHandlers} total handler functions across web/index.html and web/src.`);

  if (result.missingInSrc.length === 0) {
    console.log("✓ All handler functions are properly exposed on window in web/src!");
  } else {
    console.error(
      `❌ Found ${result.missingInSrc.length} functions called in HTML/templates missing from window in web/src:`
    );
    for (const item of result.missingInSrc) {
      console.error(`  - ${item.fn} (used in: ${item.files.join(", ")})`);
    }
  }

  if (result.mainBridgeCount > 0) {
    if (result.unusedInMain.length === 0) {
      console.log(`✓ All ${result.mainBridgeCount} window.* bridge assignments in web/src/main.js are referenced.`);
    } else {
      console.error(`❌ Found ${result.unusedInMain.length} unused window.* bridge assignments in web/src/main.js:`);
      for (const fn of result.unusedInMain) {
        console.error(`  - window.${fn}`);
      }
    }
  }

  if (result.bundleExists) {
    if (result.missingInBundle.length === 0) {
      console.log(
        `✓ All ${result.totalHandlers} inline event handlers are verified exposed on window in web/app.js and web/assets/*.js.`
      );
    } else {
      console.error(
        `❌ Found ${result.missingInBundle.length} event handlers missing from window in web/app.js / web/assets/*.js:`
      );
      for (const item of result.missingInBundle) {
        console.error(`  - ${item.fn} (used in: ${item.files.join(", ")})`);
      }
    }
  } else {
    console.log("ℹ️  web/app.js bundle does not exist yet. Skipping bundle check.");
  }

  if (!result.ok) {
    process.exit(1);
  }
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main();
}
