// server/tests/csp-connect-src.test.js
// Regression tests verifying CSP connect-src parity with direct client fetch() origins in web/src/.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker, { SECURITY_HEADERS, MOBILE_AUTH_CSP } from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const WEB_SRC_DIR = path.join(REPO_ROOT, "web", "src");

/**
 * Parses a Content-Security-Policy header string into a Map of directive -> token array.
 */
function parseCspDirectives(cspHeader) {
  const directives = new Map();
  for (const rawDirective of String(cspHeader || "").split(";")) {
    const trimmed = rawDirective.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    const name = parts[0].toLowerCase();
    directives.set(name, parts.slice(1));
  }
  return directives;
}

/**
 * Checks whether an origin (e.g. "https://api.weather.gov") is permitted by a CSP connect-src token list.
 */
function isOriginAllowedByConnectSrc(origin, connectSrcTokens) {
  const normalized = origin.toLowerCase();
  for (const token of connectSrcTokens) {
    const t = token.toLowerCase();
    if (t === normalized) return true;
    if (t.startsWith("https://*.")) {
      const suffix = t.slice("https://*".length); // e.g. ".googleapis.com"
      if (normalized.startsWith("https://")) {
        const host = normalized.slice("https://".length);
        if (host.endsWith(suffix) && host.length > suffix.length) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Replaces JS single-line and multi-line comments with spaces while preserving string and template literals.
 */
function stripJsComments(source) {
  return source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => {
    if (m.startsWith("//") || m.startsWith("/*")) {
      return m.replace(/[^\n]/g, " ");
    }
    return m;
  });
}

/**
 * Extracts unique `https://<host>` origins from a code snippet.
 */
function extractHttpsOrigins(snippet) {
  const origins = new Set();
  const urlRegex = /["'`](https:\/\/[a-zA-Z0-9.-]+(?::\d+)?)(?:\/|\?|$|["'`])/g;
  for (const match of snippet.matchAll(urlRegex)) {
    origins.add(match[1].toLowerCase());
  }
  return [...origins];
}

/**
 * Extracts the first argument expression of a call starting right after `fetch(`.
 */
function extractFirstCallArgument(source, openParenIndex) {
  let depth = 1;
  let quote = null;
  let escaped = false;
  for (let i = openParenIndex + 1; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") {
      depth++;
    } else if (ch === ")" || ch === "]" || ch === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(openParenIndex + 1, i).trim();
      }
    } else if (ch === "," && depth === 1) {
      return source.slice(openParenIndex + 1, i).trim();
    }
  }
  return "";
}

/**
 * Recursively lists all .js / .mjs files in a directory.
 */
function listJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listJsFiles(fullPath));
    } else if (entry.isFile() && (entry.name.endsWith(".js") || entry.name.endsWith(".mjs"))) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

/**
 * Scans `web/src/` for direct external `https://` fetch origins.
 * Handles inline string/template arguments as well as local variable assignments and `for (const x of list)` loops.
 *
 * @returns {Array<{ origin: string, file: string }>}
 */
function scanClientFetchOrigins(webSrcDir = WEB_SRC_DIR) {
  const found = [];
  const seen = new Set();

  for (const fullPath of listJsFiles(webSrcDir)) {
    const relPath = path.relative(REPO_ROOT, fullPath).replaceAll(path.sep, "/");
    const raw = fs.readFileSync(fullPath, "utf8");
    const code = stripJsComments(raw);

    // Data sources kept in constants and loaded through a small helper, such as `const IEM = "https://..."`
    for (const [, origin] of code.matchAll(/^const [A-Z_]+ =\s*"(https:\/\/[a-z0-9.-]+)/gm)) {
      if (origin !== "https://unpkg.com") found.push({ origin, file: relPath }); // scripts, covered by script-src
    }

    const fetchRegex = /(?<![.\w$])fetch\s*\(/g;

    for (const match of code.matchAll(fetchRegex)) {
      const openParenIndex = match.index + match[0].length - 1;
      const firstArg = extractFirstCallArgument(code, openParenIndex);
      if (!firstArg) continue;

      let origins = extractHttpsOrigins(firstArg);

      // If fetch() receives a local identifier (e.g. `fetch(url, ...)`), inspect its recent assignment or loop iterable.
      if (origins.length === 0 && /^[A-Za-z_$][\w$]*$/.test(firstArg)) {
        const lookbackStart = Math.max(0, match.index - 1500);
        const preceding = code.slice(lookbackStart, match.index);

        // 1. Direct variable declaration/assignment: `const url = ...;`
        const assignRegex = new RegExp(`\\b(?:const|let|var)\\s+${firstArg}\\s*=\\s*([\\s\\S]*?);`, "g");
        const assignMatches = [...preceding.matchAll(assignRegex)];
        if (assignMatches.length > 0) {
          const latestAssign = assignMatches[assignMatches.length - 1][1];
          origins = extractHttpsOrigins(latestAssign);
        }

        // 2. For-of loop variable: `for (const url of candidates)`
        if (origins.length === 0) {
          const forOfRegex = new RegExp(
            `for\\s*\\(\\s*(?:const|let|var)\\s+${firstArg}\\s+of\\s+([A-Za-z_$][\\w$]*)\\s*\\)`,
            "g"
          );
          const forOfMatches = [...preceding.matchAll(forOfRegex)];
          if (forOfMatches.length > 0) {
            const iterableName = forOfMatches[forOfMatches.length - 1][1];
            const iterDeclRegex = new RegExp(`\\b(?:const|let|var)\\s+${iterableName}\\s*=\\s*([\\s\\S]*?);`, "g");
            const iterMatches = [...preceding.matchAll(iterDeclRegex)];
            if (iterMatches.length > 0) {
              origins = extractHttpsOrigins(iterMatches[iterMatches.length - 1][1]);
            }
          }
        }
      }

      for (const origin of origins) {
        const key = `${origin}|${relPath}`;
        if (!seen.has(key)) {
          seen.add(key);
          found.push({ origin, file: relPath });
        }
      }
    }
  }

  return found;
}

/**
 * Returns any discovered client fetch origins missing from the given CSP header's `connect-src` directive.
 */
function findMissingConnectSrcOrigins(cspHeader, clientFetchOrigins) {
  const directives = parseCspDirectives(cspHeader);
  const connectSrc = directives.get("connect-src") || [];
  return clientFetchOrigins.filter(({ origin }) => !isOriginAllowedByConnectSrc(origin, connectSrc));
}

test("SECURITY_HEADERS connect-src allowlists NWS, Photon, and Telegram without wildcards", async () => {
  const csp = SECURITY_HEADERS["Content-Security-Policy"];
  const directives = parseCspDirectives(csp);
  const connectSrc = directives.get("connect-src") || [];

  assert.ok(connectSrc.includes("https://api.weather.gov"), "connect-src must include https://api.weather.gov");
  assert.ok(connectSrc.includes("https://photon.komoot.io"), "connect-src must include https://photon.komoot.io");
  assert.ok(connectSrc.includes("https://api.telegram.org"), "connect-src must include https://api.telegram.org");

  // Guardrails: no wildcard host `*` or `'unsafe-inline'` in connect-src
  assert.ok(!connectSrc.includes("*"), "connect-src must not contain wildcard '*'");
  assert.ok(!connectSrc.includes("'unsafe-inline'"), "connect-src must not contain 'unsafe-inline'");

  // Verify live Worker root response serves the updated connect-src directive
  const res = await worker.fetch(new Request("https://alerts.local/"), {}, {});
  assert.equal(res.status, 200);
  const liveDirectives = parseCspDirectives(res.headers.get("Content-Security-Policy"));
  const liveConnectSrc = liveDirectives.get("connect-src") || [];
  assert.ok(
    liveConnectSrc.includes("https://api.weather.gov"),
    "live response connect-src must include api.weather.gov"
  );
  assert.ok(
    liveConnectSrc.includes("https://photon.komoot.io"),
    "live response connect-src must include photon.komoot.io"
  );
  assert.ok(
    liveConnectSrc.includes("https://api.telegram.org"),
    "live response connect-src must include api.telegram.org"
  );
});

test("MOBILE_AUTH_CSP remains scoped to Firebase and Google auth endpoints", () => {
  const directives = parseCspDirectives(MOBILE_AUTH_CSP);
  const connectSrc = directives.get("connect-src") || [];

  assert.deepEqual(connectSrc, [
    "'self'",
    "https://*.firebaseio.com",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    "https://*.googleapis.com"
  ]);
  assert.ok(!connectSrc.includes("https://api.weather.gov"));
  assert.ok(!connectSrc.includes("https://photon.komoot.io"));
  assert.ok(!connectSrc.includes("https://api.telegram.org"));
});

test("CSP connect-src parity: every direct external fetch() origin in web/src/ is allowlisted", () => {
  const clientFetchOrigins = scanClientFetchOrigins();

  // Sanity-check that the scanner detects the known external fetch origins across web/src/
  const discoveredOriginSet = new Set(clientFetchOrigins.map((entry) => entry.origin));
  for (const expectedOrigin of [
    "https://api.weather.gov",
    "https://photon.komoot.io",
    "https://iem.weather.im",
    "https://geocoding.geo.census.gov",
    "https://nominatim.openstreetmap.org"
  ]) {
    assert.ok(
      discoveredOriginSet.has(expectedOrigin),
      `Expected client fetch scanner to detect ${expectedOrigin} in web/src/`
    );
  }

  const missing = findMissingConnectSrcOrigins(SECURITY_HEADERS["Content-Security-Policy"], clientFetchOrigins);
  assert.equal(
    missing.length,
    0,
    `Unallowlisted external fetch origins in web/src/:\n${missing.map((m) => `  - ${m.origin} (${m.file})`).join("\n")}`
  );
});

test("CSP connect-src parity check detects drift when an allowlisted origin is removed", () => {
  const clientFetchOrigins = scanClientFetchOrigins();
  const baseCsp = SECURITY_HEADERS["Content-Security-Policy"];

  for (const [origin, expectedFile] of [
    ["https://api.weather.gov", "web/src/map/polygons.js"],
    ["https://photon.komoot.io", "web/src/admin/facilities.js"],
    ["https://iem.weather.im", "web/src/tornado/sources.js"]
  ]) {
    const degradedCsp = baseCsp.replace(` ${origin}`, "");
    const missing = findMissingConnectSrcOrigins(degradedCsp, clientFetchOrigins);
    assert.ok(
      missing.some((entry) => entry.origin === origin && entry.file === expectedFile),
      `Expected parity check to flag missing ${origin} in ${expectedFile}`
    );
  }
});
