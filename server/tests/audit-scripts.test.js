import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { listFiles } from "../../scripts/audit-utils.mjs";
import {
  IGNORED_HANDLERS,
  extractInlineHandlers,
  extractSupplementaryInlineHandlers,
  extractGlobalReads,
  extractWindowHandlers,
  auditHandlers
} from "../../scripts/audit-handlers.mjs";
import { auditOutboundFetch } from "../../scripts/audit-outbound-fetch.mjs";
import { auditWorkflowTimeouts, parseWorkflowJobs } from "../../scripts/audit-workflow-timeouts.mjs";
import { auditContractParity } from "../../scripts/audit-api-docs.mjs";
import { ALLOWED_CLASS_PREFIXES, auditCssDuplicates, auditCssUnusedSelectors } from "../../scripts/audit-css.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AUDIT_HANDLERS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-handlers.mjs");
const AUDIT_OUTBOUND_FETCH_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-outbound-fetch.mjs");
const AUDIT_WORKFLOW_TIMEOUTS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-workflow-timeouts.mjs");
const AUDIT_API_DOCS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-api-docs.mjs");
const AUDIT_CSS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-css.mjs");

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(baseDir, relPath, content) {
  const fullPath = path.join(baseDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
  return fullPath;
}

test("listFiles: recursively filters by extension and returns sorted deterministic paths", () => {
  const tmpDir = createTempDir("nws-audit-utils-");
  const prevCwd = process.cwd();
  try {
    writeFile(tmpDir, "web/src/z.js", "");
    writeFile(tmpDir, "web/src/a.js", "");
    writeFile(tmpDir, "web/src/core/nav.js", "");
    writeFile(tmpDir, "web/src/partials/modal.html", "");
    writeFile(tmpDir, "web/src/styles/app.css", "");
    writeFile(tmpDir, "web/src/README.md", "");

    process.chdir(tmpDir);
    const jsAndHtml = listFiles("web/src", [".js", ".html"]);
    assert.deepEqual(jsAndHtml, [
      path.join("web", "src", "a.js"),
      path.join("web", "src", "core", "nav.js"),
      path.join("web", "src", "partials", "modal.html"),
      path.join("web", "src", "z.js")
    ]);

    const jsOnly = listFiles("web/src", [".js"]);
    assert.deepEqual(jsOnly, [
      path.join("web", "src", "a.js"),
      path.join("web", "src", "core", "nav.js"),
      path.join("web", "src", "z.js")
    ]);

    const missing = listFiles("web/does-not-exist", [".js"]);
    assert.deepEqual(missing, []);
  } finally {
    process.chdir(prevCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("extractInlineHandlers: handles return prefixes, mixed case, quotes, and filters allowlisted keywords", () => {
  const html = `
    <form onsubmit="return saveFacility(event)">
      <button onclick="openModal('edit')">Edit</button>
      <button onClick='  return   confirmDelete(42)'>Delete</button>
      <input oninput="filterRows(this.value)" />
      <button onclick="alert('ok')">Alert</button>
      <button onclick="confirm('sure?')">Confirm</button>
      <button onclick="prompt('name')">Prompt</button>
      <button onclick="console.log(1)">Console</button>
      <button onclick="event.stopPropagation()">Event</button>
      <button onclick="if(true) noop()">If</button>
      <button onclick="preventDefault()">Prevent</button>
      <button onclick="return(false)">Return</button>
      <button onclick="this.blur()">This</button>
      <button onclick="void(0)">Void</button>
    </form>
  `;

  const extracted = extractInlineHandlers(html);
  assert.deepEqual(extracted, ["saveFacility", "openModal", "confirmDelete", "filterRows"]);

  for (const kw of [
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
  ]) {
    assert.ok(IGNORED_HANDLERS.has(kw), `Expected "${kw}" to be in IGNORED_HANDLERS`);
  }
});

test("extractWindowHandlers: captures window.<fn> assignments and ignores comparisons and local declarations", () => {
  const js = `
    function localOnly() {}
    const constOnly = () => {};
    let letOnly = () => {};
    if (window.comparedEq == null || window.comparedStrict === undefined) {}
    window.boundFn = () => {};
    window.$special_1 = function() {};
  `;

  const exposed = extractWindowHandlers(js);
  assert.deepEqual([...exposed].sort(), ["$special_1", "boundFn"]);
});

test("auditHandlers: passes gracefully when web/app.js is missing and handlers are bound across web/src", () => {
  const tmpDir = createTempDir("nws-audit-nobundle-");
  try {
    writeFile(
      tmpDir,
      "web/index.html",
      `<form onsubmit="return submitForm()"><button onclick="switchMobileMapView('map')">Map</button></form>`
    );
    writeFile(tmpDir, "web/src/main.js", `window.submitForm = () => true;\n`);
    writeFile(tmpDir, "web/src/core/nav.js", `window.switchMobileMapView = () => {};\n`);

    const result = auditHandlers(tmpDir);
    assert.equal(result.ok, true);
    assert.equal(result.bundleExists, false);
    assert.equal(result.totalHandlers, 2);
    assert.deepEqual(result.missingInSrc, []);
    assert.deepEqual(result.missingInBundle, []);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("auditHandlers: fails when web/app.js only has unexported local IIFE declarations without window.<fn>", () => {
  const tmpDir = createTempDir("nws-audit-iife-");
  try {
    writeFile(tmpDir, "web/index.html", `<button onclick="iifeLocalFn()">Click</button>`);
    writeFile(tmpDir, "web/src/main.js", `window.iifeLocalFn = () => {};\n`);
    writeFile(tmpDir, "web/app.js", `(() => { function iifeLocalFn() {} const helper = 1; let other = 2; })();\n`);

    const result = auditHandlers(tmpDir);
    assert.equal(result.ok, false);
    assert.equal(result.bundleExists, true);
    assert.deepEqual(result.missingInSrc, []);
    assert.equal(result.missingInBundle.length, 1);
    assert.equal(result.missingInBundle[0].fn, "iifeLocalFn");

    const cli = spawnSync(process.execPath, [AUDIT_HANDLERS_SCRIPT], {
      cwd: tmpDir,
      encoding: "utf8"
    });
    assert.equal(cli.status, 1, `Expected exit 1, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
    assert.match(cli.stderr, /iifeLocalFn/);
    assert.match(cli.stderr, /web\/app\.js/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("auditHandlers: passes when web/app.js exposes window.<fn> assignments", () => {
  const tmpDir = createTempDir("nws-audit-bundle-ok-");
  try {
    writeFile(tmpDir, "web/index.html", `<button onclick="openPanel()">Open</button>`);
    writeFile(
      tmpDir,
      "web/src/ui/panel.js",
      `const html = '<button onclick="return closePanel()">Close</button>';\nwindow.openPanel = () => {};\nwindow.closePanel = () => true;\n`
    );
    writeFile(tmpDir, "web/app.js", `(() => { window.openPanel = () => {}; window.closePanel = () => true; })();\n`);

    const cli = spawnSync(process.execPath, [AUDIT_HANDLERS_SCRIPT], {
      cwd: tmpDir,
      encoding: "utf8"
    });
    assert.equal(cli.status, 0, `Expected exit 0, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
    assert.match(cli.stdout, /verified exposed on window in web\/app\.js/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("auditHandlers: verifies window.<fn> handlers across web/app.js and web/assets/*.js ESM chunks", () => {
  const tmpDir = createTempDir("nws-audit-esm-chunks-");
  try {
    writeFile(
      tmpDir,
      "web/index.html",
      `<button onclick="coreAction()">Core</button><button onclick="lazyTabAction()">Lazy</button>`
    );
    writeFile(tmpDir, "web/src/main.js", `window.coreAction = () => {};\n`);
    writeFile(tmpDir, "web/src/admin/lazy.js", `window.lazyTabAction = () => {};\n`);
    writeFile(tmpDir, "web/app.js", `window.coreAction = () => {};\n`);
    writeFile(tmpDir, "web/assets/lazy-ABC123.js", `window.lazyTabAction = () => {};\n`);

    const result = auditHandlers(tmpDir);
    assert.equal(result.ok, true);
    assert.equal(result.bundleExists, true);
    assert.deepEqual(result.missingInSrc, []);
    assert.deepEqual(result.missingInBundle, []);
    assert.deepEqual(result.unusedInMain, []);

    // Removing the lazy chunk should fail missingInBundle
    fs.unlinkSync(path.join(tmpDir, "web", "assets", "lazy-ABC123.js"));
    const afterRemove = auditHandlers(tmpDir);
    assert.equal(afterRemove.ok, false);
    assert.equal(afterRemove.missingInBundle.length, 1);
    assert.equal(afterRemove.missingInBundle[0].fn, "lazyTabAction");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("extractGlobalReads: captures window/globalThis/self reads while ignoring direct assignments", () => {
  const js = `
    window.assignedOnly = () => {};
    window.dotRead();
    if (typeof window.checkedEq === "function") window.checkedEq();
    globalThis.globalRead?.();
    self.selfRead();
    window["bracketRead"]();
    globalThis['singleQuoteBracket']();
    window["bracketAssign"] = 123;
  `;

  const reads = extractGlobalReads(js);
  assert.deepEqual([...reads].sort(), [
    "bracketRead",
    "checkedEq",
    "dotRead",
    "globalRead",
    "selfRead",
    "singleQuoteBracket"
  ]);
  assert.equal(reads.has("assignedOnly"), false);
  assert.equal(reads.has("bracketAssign"), false);
});

test("extractSupplementaryInlineHandlers: captures multi-statement and conditional-template handlers without template interpolations", () => {
  const templateJs = [
    `<button onclick="event.stopPropagation(); toggleSheet(true)">Sheet</button>`,
    `<div ondragover="\${isForeign ? "" : "onGroupDragOver(event)"}"></div>`,
    `<div ondragstart="\${isForeign ? "" : \`onGroupDragStart(event, '\${escapeHtml(id)}')\`}"></div>`,
    `<button onclick="approveUser('\${escapeHtml(uid)}', '\${escapeHtml(role === "admin" ? "user" : "admin")}')">Approve</button>`
  ].join("\n");

  const found = extractSupplementaryInlineHandlers(templateJs);
  assert.deepEqual([...found].sort(), ["approveUser", "onGroupDragOver", "onGroupDragStart", "toggleSheet"]);
  assert.equal(found.has("escapeHtml"), false);
});

test("auditHandlers: fails when web/src/main.js contains an unused window.* bridge assignment", () => {
  const tmpDir = createTempDir("nws-audit-unused-bridge-");
  try {
    writeFile(tmpDir, "web/index.html", `<button onclick="activeHandler()">Go</button>`);
    writeFile(tmpDir, "web/src/main.js", `window.activeHandler = () => {};\nwindow.deadBridge = () => {};\n`);

    const result = auditHandlers(tmpDir);
    assert.equal(result.ok, false);
    assert.equal(result.mainBridgeCount, 2);
    assert.deepEqual(result.missingInSrc, []);
    assert.deepEqual(result.unusedInMain, ["deadBridge"]);

    const cli = spawnSync(process.execPath, [AUDIT_HANDLERS_SCRIPT], {
      cwd: tmpDir,
      encoding: "utf8"
    });
    assert.equal(cli.status, 1, `Expected exit 1, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
    assert.match(cli.stderr, /unused window\.\* bridge/);
    assert.match(cli.stderr, /window\.deadBridge/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("auditHandlers: passes for legitimate non-inline window/globalThis/self reads and supplementary inline handlers", () => {
  const tmpDir = createTempDir("nws-audit-global-reads-");
  try {
    writeFile(tmpDir, "web/index.html", `<button onclick="inlineFn()">Go</button>`);
    writeFile(
      tmpDir,
      "web/src/main.js",
      `${[
        `window.inlineFn = () => {};`,
        `window.windowReadFn = () => {};`,
        `window.globalThisReadFn = () => {};`,
        `window.selfReadFn = () => {};`,
        `window.chainedInlineFn = () => {};`
      ].join("\n")}\n`
    );
    writeFile(
      tmpDir,
      "web/src/feature.js",
      `${[
        `const tpl = '<button onclick="event.stopPropagation(); chainedInlineFn()">X</button>';`,
        `if (typeof window.windowReadFn === "function") window.windowReadFn();`,
        `globalThis.globalThisReadFn();`,
        `self.selfReadFn();`
      ].join("\n")}\n`
    );

    const result = auditHandlers(tmpDir);
    assert.equal(result.ok, true);
    assert.equal(result.mainBridgeCount, 5);
    assert.deepEqual(result.missingInSrc, []);
    assert.deepEqual(result.unusedInMain, []);

    const cli = spawnSync(process.execPath, [AUDIT_HANDLERS_SCRIPT], {
      cwd: tmpDir,
      encoding: "utf8"
    });
    assert.equal(cli.status, 0, `Expected exit 0, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
    assert.match(cli.stdout, /All 5 window\.\* bridge assignments in web\/src\/main\.js are referenced/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("auditOutboundFetch: passes on the repository and ignores http.js, ui.js, Worker fetch(), and inline browser scripts", () => {
  const repoResult = auditOutboundFetch(REPO_ROOT);
  assert.equal(repoResult.ok, true, `Unexpected violations: ${JSON.stringify(repoResult.violations)}`);
  assert.ok(repoResult.scannedFiles > 0);
  assert.deepEqual(repoResult.violations, []);

  const cli = spawnSync(process.execPath, [AUDIT_OUTBOUND_FETCH_SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8"
  });
  assert.equal(cli.status, 0, `Expected exit 0, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
  assert.match(cli.stdout, /Outbound fetch timeout audit passed/);
});

test("auditOutboundFetch: fails on raw server fetch() and untimed mcp/server.mjs fetch() fixtures", () => {
  const tmpDir = createTempDir("nws-audit-outbound-fetch-");
  try {
    // Allowed files and patterns
    writeFile(tmpDir, "server/src/http.js", `export async function fetchWithTimeout(u) { return fetch(u); }\n`);
    writeFile(tmpDir, "server/src/ui.js", `export const JS_PAGE = "fetch('/api/me')";\n`);
    writeFile(
      tmpDir,
      "server/src/safe.js",
      `${[
        `export default {`,
        `  async fetch(req, env) {`,
        `    const html = \`<script>fetch("/api/me");</script>\`;`,
        `    // fetch("https://commented.example.com")`,
        `    return new Response(html);`,
        `  }`,
        `};`
      ].join("\n")}\n`
    );
    writeFile(
      tmpDir,
      "mcp/server.mjs",
      `${[
        `async function okReq(url) {`,
        `  const signal = AbortSignal.timeout(15000);`,
        `  return fetch(url, { signal });`,
        `}`
      ].join("\n")}\n`
    );

    const cleanResult = auditOutboundFetch(tmpDir);
    assert.equal(
      cleanResult.ok,
      true,
      `Expected clean fixture to pass, got: ${JSON.stringify(cleanResult.violations)}`
    );

    // Introduce a raw server fetch() call
    writeFile(
      tmpDir,
      "server/src/bad.js",
      `export async function badCall() {\n  return await fetch("https://example.com/data");\n}\n`
    );
    const badServerResult = auditOutboundFetch(tmpDir);
    assert.equal(badServerResult.ok, false);
    assert.equal(badServerResult.violations.length, 1);
    assert.equal(badServerResult.violations[0].file, "server/src/bad.js");
    assert.equal(badServerResult.violations[0].line, 2);

    const cliFail = spawnSync(process.execPath, [AUDIT_OUTBOUND_FETCH_SCRIPT], {
      cwd: tmpDir,
      encoding: "utf8"
    });
    assert.equal(cliFail.status, 1, `Expected exit 1, got ${cliFail.status}\n${cliFail.stdout}\n${cliFail.stderr}`);
    assert.match(cliFail.stderr, /server\/src\/bad\.js:2/);

    // Remove bad server file and test untimed fetch() in mcp/server.mjs
    fs.rmSync(path.join(tmpDir, "server/src/bad.js"));
    writeFile(tmpDir, "mcp/server.mjs", `async function untimed(url) {\n  return fetch(url, { method: "GET" });\n}\n`);
    const badMcpResult = auditOutboundFetch(tmpDir);
    assert.equal(badMcpResult.ok, false);
    assert.equal(badMcpResult.violations.length, 1);
    assert.equal(badMcpResult.violations[0].file, "mcp/server.mjs");
    assert.equal(badMcpResult.violations[0].line, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function loadRepoApiContractSources() {
  return {
    serverSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "index.js"), "utf8"),
    guideSource: fs.readFileSync(path.join(REPO_ROOT, "docs", "AI_AGENT_API_GUIDE.md"), "utf8"),
    mcpSource: fs.readFileSync(path.join(REPO_ROOT, "mcp", "server.mjs"), "utf8"),
    usersSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "users.js"), "utf8"),
    alertsCacheSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "alerts-cache.js"), "utf8")
  };
}

test("auditContractParity: passes on current repository sources and CLI exits 0", () => {
  const sources = loadRepoApiContractSources();
  const issues = auditContractParity(sources);
  assert.deepEqual(issues, [], `Unexpected contract parity issues: ${JSON.stringify(issues)}`);

  const cli = spawnSync(process.execPath, [AUDIT_API_DOCS_SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8"
  });
  assert.equal(cli.status, 0, `Expected exit 0, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
  assert.match(cli.stdout, /API docs audit passed/);
});

test("auditContractParity: catches settings test endpoint drift (local-only wording, rate limit mismatch, missing fields)", () => {
  const base = loadRepoApiContractSources();

  // 1. Obsolete local-validation-only wording on contacts test
  const staleContactGuide = base.guideSource.replace(
    /#### `POST \/api\/me\/contacts\/:method\/test`[\s\S]*?(?=\r?\n#### `GET \/api\/admin\/feeds`)/,
    [
      "#### `POST /api/me/contacts/:method/test`",
      "Performs local configuration validation only with no live message delivery.",
      "- **Auth**: `Authenticated`",
      ""
    ].join("\n")
  );
  const contactIssues = auditContractParity({ ...base, guideSource: staleContactGuide });
  assert.ok(
    contactIssues.some((msg) => msg.includes("POST /api/me/contacts/:method/test") && msg.includes("live end-to-end")),
    `Expected live-delivery parity failure, got: ${JSON.stringify(contactIssues)}`
  );
  assert.ok(
    contactIssues.some((msg) => msg.includes("CONTACT_TEST_RL:")),
    `Expected rate-limit parity failure, got: ${JSON.stringify(contactIssues)}`
  );

  // 2. Server rate-limit drift on FEED_TEST_RL: (20 -> 25)
  const driftedFeedServer = base.serverSource.replace(/"FEED_TEST_RL:",\s*20/, '"FEED_TEST_RL:", 25');
  const feedLimitIssues = auditContractParity({ ...base, serverSource: driftedFeedServer });
  assert.ok(
    feedLimitIssues.some((msg) => msg.includes("FEED_TEST_RL:") && msg.includes("limit 25")),
    `Expected FEED_TEST_RL limit 25 mismatch, got: ${JSON.stringify(feedLimitIssues)}`
  );

  // 3. Missing latencyMs/checkedAt/429/502 on dispatcher test
  const missingDispatcherFieldsGuide = base.guideSource.replace(
    /#### `POST \/api\/admin\/dispatchers\/:id\/test`[\s\S]*?(?=\r?\n---)/,
    [
      "#### `POST /api/admin/dispatchers/:id/test`",
      "Performs a live outbound gateway credential check.",
      "- **Rate Limit**: 15 requests per 15 minutes (`DISPATCHER_TEST_RL:<userKey>`, `Retry-After`).",
      ""
    ].join("\n")
  );
  const dispatcherIssues = auditContractParity({ ...base, guideSource: missingDispatcherFieldsGuide });
  assert.ok(
    dispatcherIssues.some(
      (msg) =>
        msg.includes("POST /api/admin/dispatchers/:id/test") &&
        msg.includes("latencyMs") &&
        msg.includes("checkedAt") &&
        msg.includes("429") &&
        msg.includes("502")
    ),
    `Expected missing live-test token failure, got: ${JSON.stringify(dispatcherIssues)}`
  );
});

test("auditContractParity: catches GET /api/admin/users prefs projection drift in docs and server/src/users.js", () => {
  const base = loadRepoApiContractSources();

  // 1. Stale guide claiming full records including preferences
  const staleUsersGuide = base.guideSource.replace(
    /#### `GET \/api\/admin\/users`[\s\S]*?(?=\r?\n#### `POST \/api\/admin\/users\/:uid\/approve`)/,
    [
      "#### `GET /api/admin/users`",
      "Returns full user registry records (including preferences, approval metadata, and unmasked emails).",
      "- **Auth**: `Admin`",
      ""
    ].join("\n")
  );
  const docIssues = auditContractParity({ ...base, guideSource: staleUsersGuide });
  assert.ok(
    docIssues.some((msg) => msg.includes("GET /api/admin/users") && msg.includes("USERS_REGISTRY")),
    `Expected GET /api/admin/users doc parity failure, got: ${JSON.stringify(docIssues)}`
  );

  // 2. Server regression adding prefs back to toUsersRegistryEntry()
  const driftedUsersSource = base.usersSource.replace(
    /approvedBy:\s*userRecord\.approvedBy \?\? null/,
    "approvedBy: userRecord.approvedBy ?? null,\n    prefs: userRecord.prefs ?? {}"
  );
  const serverIssues = auditContractParity({ ...base, usersSource: driftedUsersSource });
  assert.ok(
    serverIssues.some((msg) => msg.includes("toUsersRegistryEntry()") && msg.includes("prefs")),
    `Expected users.js prefs projection failure, got: ${JSON.stringify(serverIssues)}`
  );
});

test("auditContractParity: catches POST /api/devices/register cap and storage drift", () => {
  const base = loadRepoApiContractSources();

  // 1. Stale 10-device cap and SYSTEM_CONFIG storage in guide
  const staleDeviceGuide = base.guideSource.replace(
    /#### `POST \/api\/devices\/register`[\s\S]*?(?=\r?\n#### `POST \/api\/devices\/test`)/,
    [
      "#### `POST /api/devices/register`",
      "Registers an FCM push notification token (retains up to the 10 most recent devices per user, or in `SYSTEM_CONFIG` for `system_admin`).",
      ""
    ].join("\n")
  );
  const docIssues = auditContractParity({ ...base, guideSource: staleDeviceGuide });
  assert.ok(
    docIssues.some((msg) => msg.includes("POST /api/devices/register") && msg.includes("15-device")),
    `Expected POST /api/devices/register doc parity failure, got: ${JSON.stringify(docIssues)}`
  );

  // 2. Server cap changed from 15 to 20 without updating guide
  const driftedDeviceServer = base.serverSource.replace("filtered.slice(0, 15)", "filtered.slice(0, 20)");
  const serverIssues = auditContractParity({ ...base, serverSource: driftedDeviceServer });
  assert.ok(
    serverIssues.some((msg) => msg.includes("POST /api/devices/register") && msg.includes("20-device")),
    `Expected 20-device cap mismatch, got: ${JSON.stringify(serverIssues)}`
  );
});

test("auditContractParity: catches GET /api/alerts and Part 4 isolate-memory LRU cache drift", () => {
  const base = loadRepoApiContractSources();

  // 1. Omitting cache details from GET /api/alerts and Part 4
  const staleAlertsGuide = base.guideSource
    .replace(/Responses and ETags are cached per isolate[\s\S]*?expiration\)\./, "")
    .replace(/and serves repeat requests from a per-isolate[\s\S]*?`nextExpiryMs`,/, "");
  const docIssues = auditContractParity({ ...base, guideSource: staleAlertsGuide });
  assert.ok(
    docIssues.some((msg) => msg.includes("GET /api/alerts") && msg.includes("alerts cache parity")),
    `Expected GET /api/alerts cache parity failure, got: ${JSON.stringify(docIssues)}`
  );
  assert.ok(
    docIssues.some((msg) => msg.includes("Part 4") && msg.includes("alerts cache parity")),
    `Expected Part 4 cache parity failure, got: ${JSON.stringify(docIssues)}`
  );

  // 2. Changing ALERTS_CACHE_MAX_ENTRIES and ALERTS_CACHE_TTL_MS in alerts-cache.js
  const driftedCacheSource = base.alertsCacheSource
    .replace("ALERTS_CACHE_MAX_ENTRIES = 256", "ALERTS_CACHE_MAX_ENTRIES = 512")
    .replace("ALERTS_CACHE_TTL_MS = 20_000", "ALERTS_CACHE_TTL_MS = 30_000");
  const cacheConstIssues = auditContractParity({ ...base, alertsCacheSource: driftedCacheSource });
  assert.ok(
    cacheConstIssues.some(
      (msg) => msg.includes("GET /api/alerts") && msg.includes("512 entries") && msg.includes("30s TTL")
    ),
    `Expected GET /api/alerts cache constant mismatch, got: ${JSON.stringify(cacheConstIssues)}`
  );
  assert.ok(
    cacheConstIssues.some((msg) => msg.includes("Part 4") && msg.includes("512 entries") && msg.includes("30s TTL")),
    `Expected Part 4 cache constant mismatch, got: ${JSON.stringify(cacheConstIssues)}`
  );
});

test("auditWorkflowTimeouts: passes on repository HEAD (7 workflows, 13 jobs) and secret-scan.yml bounds curl", () => {
  const repoResult = auditWorkflowTimeouts(REPO_ROOT);
  assert.equal(repoResult.ok, true, `Unexpected violations: ${JSON.stringify(repoResult.violations)}`);
  assert.equal(repoResult.scannedFiles, 7);
  assert.equal(repoResult.totalJobs, 13);
  assert.deepEqual(repoResult.violations, []);

  const cli = spawnSync(process.execPath, [AUDIT_WORKFLOW_TIMEOUTS_SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8"
  });
  assert.equal(cli.status, 0, `Expected exit 0, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
  assert.match(cli.stdout, /Workflow timeout audit passed: 7 workflow file\(s\), 13 job\(s\) checked/);

  const secretScan = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "secret-scan.yml"), "utf8");
  assert.match(secretScan, /curl\s+-fsSL\s+--connect-timeout\s+15\s+--max-time\s+60\b/);
});

test("auditWorkflowTimeouts: rejects missing, excessive (>60), non-integer, and step-only timeout-minutes while ignoring block scalars", () => {
  const tmpDir = createTempDir("nws-audit-workflow-timeouts-");
  try {
    writeFile(
      tmpDir,
      ".github/workflows/good.yml",
      `${[
        "name: Good",
        "on: push",
        "jobs:",
        "  build:",
        "    runs-on: ubuntu-latest",
        "    timeout-minutes: 15 # generous headroom",
        "    steps:",
        "      - name: Print fake job YAML",
        "        run: |",
        "          jobs:",
        "            fake-job:",
        "              runs-on: ubuntu-latest",
        "          timeout-minutes: 999",
        "  deploy:",
        "    runs-on: ubuntu-latest",
        "    timeout-minutes: 60",
        "    steps:",
        "      - run: echo ok"
      ].join("\n")}\n`
    );

    const cleanResult = auditWorkflowTimeouts(tmpDir);
    assert.equal(cleanResult.ok, true, `Expected clean fixture to pass: ${JSON.stringify(cleanResult.violations)}`);
    assert.equal(cleanResult.totalJobs, 2);

    // Step-level timeout-minutes must NOT satisfy job-level timeout-minutes
    writeFile(
      tmpDir,
      ".github/workflows/bad.yml",
      `${[
        "name: Bad",
        "on: pull_request",
        "jobs:",
        "  missing-timeout:",
        "    runs-on: ubuntu-latest",
        "    steps:",
        "      - name: Step timeout only",
        "        timeout-minutes: 5",
        "        run: echo hi",
        "  too-high:",
        "    runs-on: ubuntu-latest",
        "    timeout-minutes: 61",
        "    steps:",
        "      - run: echo hi",
        "  non-integer:",
        "    runs-on: ubuntu-latest",
        '    timeout-minutes: "10"',
        "    steps:",
        "      - run: echo hi"
      ].join("\n")}\n`
    );

    const parsedBad = parseWorkflowJobs(fs.readFileSync(path.join(tmpDir, ".github/workflows/bad.yml"), "utf8"));
    assert.deepEqual(
      parsedBad.map((j) => j.name),
      ["missing-timeout", "too-high", "non-integer"]
    );

    const badResult = auditWorkflowTimeouts(tmpDir);
    assert.equal(badResult.ok, false);
    assert.equal(badResult.violations.length, 3);
    assert.ok(
      badResult.violations.some((v) => v.job === "missing-timeout" && v.reason.includes("missing explicit")),
      `Expected missing-timeout violation: ${JSON.stringify(badResult.violations)}`
    );
    assert.ok(
      badResult.violations.some((v) => v.job === "too-high" && v.reason.includes("exceeds the repository cap of 60")),
      `Expected too-high violation: ${JSON.stringify(badResult.violations)}`
    );
    assert.ok(
      badResult.violations.some((v) => v.job === "non-integer" && v.reason.includes("invalid")),
      `Expected non-integer violation: ${JSON.stringify(badResult.violations)}`
    );

    const cliFail = spawnSync(process.execPath, [AUDIT_WORKFLOW_TIMEOUTS_SCRIPT], {
      cwd: tmpDir,
      encoding: "utf8"
    });
    assert.equal(cliFail.status, 1, `Expected exit 1, got ${cliFail.status}\n${cliFail.stdout}\n${cliFail.stderr}`);
    assert.match(cliFail.stderr, /\.github\/workflows\/bad\.yml/);
    assert.match(cliFail.stderr, /missing-timeout/);
    assert.match(cliFail.stderr, /too-high/);
    assert.match(cliFail.stderr, /non-integer/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("auditCssUnusedSelectors: passes on repository HEAD and CLI exits 0 with zero duplicates or unused selectors", () => {
  const dupResult = auditCssDuplicates(REPO_ROOT);
  assert.equal(dupResult.ok, true, `Unexpected duplicate selectors: ${JSON.stringify(dupResult.duplicates)}`);

  const unusedResult = auditCssUnusedSelectors(REPO_ROOT);
  assert.equal(
    unusedResult.ok,
    true,
    `Unexpected unused CSS findings: ${JSON.stringify({
      unusedClasses: unusedResult.unusedClasses,
      unusedIds: unusedResult.unusedIds,
      unusedKeyframes: unusedResult.unusedKeyframes
    })}`
  );
  assert.ok(unusedResult.scannedFiles > 0);
  assert.deepEqual(unusedResult.unusedClasses, []);
  assert.deepEqual(unusedResult.unusedIds, []);
  assert.deepEqual(unusedResult.unusedKeyframes, []);

  const cli = spawnSync(process.execPath, [AUDIT_CSS_SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8"
  });
  assert.equal(cli.status, 0, `Expected exit 0, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
  assert.match(cli.stdout, /No duplicate CSS selectors found/);
  assert.match(cli.stdout, /No unreferenced CSS classes, IDs, or @keyframes found/);
});

test("auditCssUnusedSelectors: flags dead classes, dead IDs, dead @keyframes, and dead entries in shared selector lists while ignoring server/src/ui.js", () => {
  const tmpDir = createTempDir("nws-audit-css-unused-");
  try {
    writeFile(tmpDir, "web/index.html", `<div id="live-panel" class="live-card"></div>\n`);
    writeFile(tmpDir, "web/src/app.js", `const el = document.querySelector(".shared-live");\n`);
    // Generated server/src/ui.js must be ignored so embedded CSS does not mask dead selectors
    writeFile(
      tmpDir,
      "server/src/ui.js",
      `export const CSS_PAGE = ".dead-widget{}#dead-banner{}@keyframes deadSpin{from{opacity:0}}";\n`
    );
    writeFile(
      tmpDir,
      "web/style.css",
      `${[
        ".live-card { animation: liveFade 0.2s ease; }",
        "#live-panel { display: block; }",
        ".dead-widget { color: red; animation: deadOnlyAnim 1s linear; }",
        "#dead-banner { display: none; }",
        ".shared-live, .shared-dead { padding: 4px; }",
        "@keyframes liveFade { from { opacity: 0; } to { opacity: 1; } }",
        "@keyframes deadSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }",
        "@keyframes deadOnlyAnim { from { opacity: 0; } to { opacity: 1; } }"
      ].join("\n")}\n`
    );

    const result = auditCssUnusedSelectors(tmpDir);
    assert.equal(result.ok, false);
    assert.deepEqual(
      result.unusedClasses.map((c) => ({ name: c.name, lines: c.lines })),
      [
        { name: "dead-widget", lines: [3] },
        { name: "shared-dead", lines: [5] }
      ]
    );
    assert.deepEqual(
      result.unusedIds.map((id) => ({ name: id.name, lines: id.lines })),
      [{ name: "dead-banner", lines: [4] }]
    );
    assert.deepEqual(result.unusedKeyframes, [
      { name: "deadSpin", line: 7 },
      { name: "deadOnlyAnim", line: 8 }
    ]);

    const cli = spawnSync(process.execPath, [AUDIT_CSS_SCRIPT], {
      cwd: tmpDir,
      encoding: "utf8"
    });
    assert.equal(cli.status, 1, `Expected exit 1, got ${cli.status}\n${cli.stdout}\n${cli.stderr}`);
    assert.match(cli.stderr, /\[unused-class\] "\.dead-widget" at web\/style\.css:3/);
    assert.match(cli.stderr, /\[unused-class\] "\.shared-dead" at web\/style\.css:5/);
    assert.match(cli.stderr, /\[unused-id\] "#dead-banner" at web\/style\.css:4/);
    assert.match(cli.stderr, /\[unused-keyframes\] "@keyframes deadSpin" at web\/style\.css:7/);
    assert.match(cli.stderr, /\[unused-keyframes\] "@keyframes deadOnlyAnim" at web\/style\.css:8/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("auditCssUnusedSelectors: allows leaflet-* and all 7 verified dynamic class prefixes without false positives", () => {
  const tmpDir = createTempDir("nws-audit-css-allowlist-");
  try {
    writeFile(tmpDir, "web/index.html", `<div class="base-shell"></div>\n`);
    writeFile(
      tmpDir,
      "web/style.css",
      `${[
        ".base-shell { display: block; }",
        ".leaflet-popup-content { margin: 0; }",
        ".role-admin { color: gold; }",
        ".toast-success { color: green; }",
        ".diag-badge-ok { color: green; }",
        ".diag-msg-warn { color: orange; }",
        ".s4-dot-healthy { background: green; }",
        ".s4-tier-pill-critical { border-color: red; }",
        ".invite-form-feedback-error { color: red; }"
      ].join("\n")}\n`
    );

    for (const prefix of [
      "leaflet-",
      "role-",
      "toast-",
      "diag-badge-",
      "diag-msg-",
      "s4-dot-",
      "s4-tier-pill-",
      "invite-form-feedback-"
    ]) {
      assert.ok(ALLOWED_CLASS_PREFIXES.includes(prefix), `Expected "${prefix}" in ALLOWED_CLASS_PREFIXES`);
    }

    const result = auditCssUnusedSelectors(tmpDir);
    assert.equal(
      result.ok,
      true,
      `Expected allowlisted prefixes to pass, got: ${JSON.stringify(result.unusedClasses)}`
    );
    assert.deepEqual(result.unusedClasses, []);
    assert.deepEqual(result.unusedIds, []);
    assert.deepEqual(result.unusedKeyframes, []);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
