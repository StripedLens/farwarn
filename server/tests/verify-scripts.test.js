import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseEnvContent, loadEnvFile } from "../../scripts/env-utils.mjs";
import { parseArgs, buildNodeTestArgs } from "../../scripts/run-tests.mjs";
import {
  evaluateRulesetDrift,
  fetchLiveRulesets,
  formatRulesetDriftSummary,
  runBiomeChecks,
  validateRulesetTemplates
} from "../../scripts/verify.mjs";
import {
  parsePubspecVersion,
  parseUpdateServiceFallback,
  parseClientReadmeVersions,
  checkClientVersionParity
} from "../../scripts/check-client-version.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AUDIT_HANDLERS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-handlers.mjs");
const AUDIT_DOM_IDS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-dom-ids.mjs");
const AUDIT_CSS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-css.mjs");
const AUDIT_UTILS_SCRIPT = path.join(REPO_ROOT, "scripts", "audit-utils.mjs");
const RUN_TESTS_SCRIPT = path.join(REPO_ROOT, "scripts", "run-tests.mjs");
const VERIFY_SCRIPT = path.join(REPO_ROOT, "scripts", "verify.mjs");
const SYNC_UI_SCRIPT = path.join(REPO_ROOT, "scripts", "sync-ui.mjs");
const BUILD_UI_SCRIPT = path.join(REPO_ROOT, "scripts", "build-ui.mjs");
const GENERATE_TOKENS_SCRIPT = path.join(REPO_ROOT, "scripts", "generate-tokens.mjs");
const DESIGN_TOKENS_FILE = path.join(REPO_ROOT, "shared", "design-tokens.json");
const BUMP_VERSION_SCRIPT = path.join(REPO_ROOT, "scripts", "bump-version.mjs");
const DEPLOY_SCRIPT = path.join(REPO_ROOT, "scripts", "deploy.mjs");
const CHECK_CONFIG_SCRIPT = path.join(REPO_ROOT, "scripts", "check-config.mjs");
const CHECK_CLIENT_VERSION_SCRIPT = path.join(REPO_ROOT, "scripts", "check-client-version.mjs");

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(baseDir, relPath, content) {
  const fullPath = path.join(baseDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
  return fullPath;
}

function runNodeScript(scriptPath, cwd, env = process.env, args = []) {
  const childEnv = { ...env };
  delete childEnv.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    env: childEnv,
    encoding: "utf8"
  });
}

function createVerifyFixture({
  handlerAuditCode = "process.exit(0);\n",
  domAuditCode = "process.exit(0);\n",
  a11yAuditCode = "process.exit(0);\n",
  cssAuditCode = "process.exit(0);\n",
  workflowTimeoutAuditCode = "console.log('workflow timeouts ok');\n",
  clientVersionCheckCode = "console.log('client version ok');\n",
  extraTests = {}
} = {}) {
  const dir = createTempDir("nws-verify-fixture-");
  writeFile(dir, "scripts/sync-ui.mjs", "console.log('sync ok');\n");
  writeFile(dir, "scripts/audit-handlers.mjs", handlerAuditCode);
  writeFile(dir, "scripts/audit-dom-ids.mjs", domAuditCode);
  writeFile(dir, "scripts/audit-a11y-labels.mjs", a11yAuditCode);
  writeFile(dir, "scripts/audit-css.mjs", cssAuditCode);
  writeFile(dir, "scripts/audit-api-docs.mjs", "console.log('api docs ok');\n");
  writeFile(dir, "scripts/audit-outbound-fetch.mjs", "console.log('outbound fetch ok');\n");
  writeFile(dir, "scripts/audit-workflow-timeouts.mjs", workflowTimeoutAuditCode);
  writeFile(dir, "scripts/check-config.mjs", "console.log('env docs ok');\n");
  writeFile(dir, "scripts/check-client-version.mjs", clientVersionCheckCode);
  writeFile(dir, "scripts/audit-utils.mjs", fs.readFileSync(AUDIT_UTILS_SCRIPT, "utf8"));
  writeFile(dir, "scripts/run-tests.mjs", fs.readFileSync(RUN_TESTS_SCRIPT, "utf8"));
  writeFile(
    dir,
    "server/tests/sample-server.test.js",
    "import test from 'node:test'; test('stub server', () => {});\n"
  );
  writeFile(dir, "web/tests/sample-web.test.js", "import test from 'node:test'; test('stub web', () => {});\n");
  for (const [relPath, content] of Object.entries(extraTests)) {
    writeFile(dir, relPath, content);
  }
  return dir;
}

function createFakeGraft(binDir, exitCode) {
  fs.mkdirSync(binDir, { recursive: true });
  if (process.platform === "win32") {
    const cmdPath = path.join(binDir, "graft.cmd");
    fs.writeFileSync(cmdPath, `@echo off\r\necho fake graft %*\r\nexit /b ${exitCode}\r\n`, "utf8");
    return cmdPath;
  }
  const shPath = path.join(binDir, "graft");
  fs.writeFileSync(shPath, `#!/bin/sh\necho "fake graft $*"\nexit ${exitCode}\n`, "utf8");
  fs.chmodSync(shPath, 0o755);
  return shPath;
}

test("audit-handlers.mjs: passes with exit 0 on repository HEAD", () => {
  const result = runNodeScript(AUDIT_HANDLERS_SCRIPT, REPO_ROOT);
  assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /All handler functions are properly exposed on window in web\/src!/);
});

test("audit-handlers.mjs: recognizes window.* registrations in web/src submodules", () => {
  const tmpDir = createTempDir("nws-audit-handlers-clean-");
  try {
    writeFile(
      tmpDir,
      "web/index.html",
      `<button onclick="mainHandler()">Main</button><button onclick="submoduleHandler('map')">Sub</button>`
    );
    writeFile(tmpDir, "web/src/main.js", `window.mainHandler = () => {};\n`);
    writeFile(tmpDir, "web/src/core/nav.js", `window.submoduleHandler = (m) => m;\n`);

    const result = runNodeScript(AUDIT_HANDLERS_SCRIPT, tmpDir);
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("audit-handlers.mjs: exits 1 when an HTML or JS template handler is missing from window", () => {
  const tmpDir = createTempDir("nws-audit-handlers-fail-");
  try {
    writeFile(tmpDir, "web/index.html", `<button onclick="missingHtmlHandler()">Broken</button>`);
    writeFile(
      tmpDir,
      "web/src/main.js",
      `const tpl = '<button onclick="missingTemplateHandler()">Broken</button>';\nwindow.existingHandler = () => {};\n`
    );

    const result = runNodeScript(AUDIT_HANDLERS_SCRIPT, tmpDir);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /missingHtmlHandler/);
    assert.match(result.stderr, /missingTemplateHandler/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("audit-dom-ids.mjs: passes with exit 0 on repository HEAD", () => {
  const result = runNodeScript(AUDIT_DOM_IDS_SCRIPT, REPO_ROOT);
  assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /All getElementById targets exist!/);
});

test("audit-dom-ids.mjs: recognizes HTML IDs, template IDs, and dynamic .id assignments", () => {
  const tmpDir = createTempDir("nws-audit-dom-clean-");
  try {
    writeFile(tmpDir, "web/index.html", `<div id="static-root"></div>`);
    writeFile(
      tmpDir,
      "web/src/app.js",
      [
        `const html = '<div id="template-panel"></div>';`,
        `const el = document.createElement('div');`,
        `el.id = "dynamic-popover";`,
        `document.getElementById("static-root");`,
        `document.getElementById("template-panel");`,
        `document.getElementById("dynamic-popover");`
      ].join("\n")
    );

    const result = runNodeScript(AUDIT_DOM_IDS_SCRIPT, tmpDir);
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("audit-dom-ids.mjs: exits 1 on missing getElementById target and ignores equality comparisons", () => {
  const tmpDir = createTempDir("nws-audit-dom-fail-");
  try {
    writeFile(tmpDir, "web/index.html", `<div id="known-id"></div>`);
    writeFile(
      tmpDir,
      "web/src/app.js",
      [
        `if (el.id === "compared-only-id") {}`,
        `document.getElementById("compared-only-id");`,
        `document.getElementById("nonexistent-target");`
      ].join("\n")
    );

    const result = runNodeScript(AUDIT_DOM_IDS_SCRIPT, tmpDir);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /compared-only-id/);
    assert.match(result.stdout, /nonexistent-target/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("audit-css.mjs: passes with exit 0 on repository HEAD", () => {
  const result = runNodeScript(AUDIT_CSS_SCRIPT, REPO_ROOT);
  assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /Duplicate \(context, selector\) pairs: 0/);
  assert.match(result.stdout, /No duplicate CSS selectors found in web\/style\.css!/);
});

test("audit-css.mjs: allows same selector across different at-rule contexts", () => {
  const tmpDir = createTempDir("nws-audit-css-clean-");
  try {
    writeFile(
      tmpDir,
      "web/style.css",
      `${[
        "/* Top-level rule with comment { .fake {} } */",
        ".badge { color: white; }",
        "@media (max-width: 768px) {",
        "  .badge { font-size: 12px; }",
        "}",
        "@supports (backdrop-filter: blur(4px)) {",
        "  .badge { backdrop-filter: blur(4px); }",
        "}",
        "@container (min-width: 400px) {",
        "  .badge { padding: 4px; }",
        "}",
        "@layer overrides {",
        "  .badge { margin: 0; }",
        "}",
        "@keyframes fade {",
        "  from { opacity: 0; }",
        "  to { opacity: 1; }",
        "}",
        "@keyframes slide {",
        "  from { transform: translateX(0); }",
        "  to { transform: translateX(10px); }",
        "}"
      ].join("\n")}\n`
    );

    const result = runNodeScript(AUDIT_CSS_SCRIPT, tmpDir);
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /Duplicate \(context, selector\) pairs: 0/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("audit-css.mjs: exits 1 with file and line numbers on duplicate top-level or at-rule-scoped selectors", () => {
  const tmpDir = createTempDir("nws-audit-css-fail-");
  try {
    writeFile(
      tmpDir,
      "web/style.css",
      `${[
        ".badge { color: red; }",
        ".other { color: blue; }",
        ".badge { color: green; }",
        "@media (max-width: 768px) {",
        "  .panel { display: block; }",
        "  .panel { display: flex; }",
        "}"
      ].join("\n")}\n`
    );

    const result = runNodeScript(AUDIT_CSS_SCRIPT, tmpDir);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /\.badge/);
    assert.match(result.stderr, /web\/style\.css:1, web\/style\.css:3/);
    assert.match(result.stderr, /@media \(max-width: 768px\)/);
    assert.match(result.stderr, /\.panel/);
    assert.match(result.stderr, /web\/style\.css:5, web\/style\.css:6/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: fails with exit 1 when audit-css.mjs fails", () => {
  const tmpDir = createVerifyFixture({
    cssAuditCode: "console.error('duplicate CSS selector'); process.exit(1);\n"
  });
  try {
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, { ...process.env, PATH: path.dirname(process.execPath) });
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /Verification failed/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: fails with exit 1 when audit-workflow-timeouts.mjs fails", () => {
  const tmpDir = createVerifyFixture({
    workflowTimeoutAuditCode: "console.error('missing timeout-minutes'); process.exit(1);\n"
  });
  try {
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, { ...process.env, PATH: path.dirname(process.execPath) });
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /Verification failed/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: fails with exit 1 when a UI audit script fails", () => {
  const tmpDir = createVerifyFixture({
    handlerAuditCode: "console.error('missing handler'); process.exit(1);\n"
  });
  try {
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, { ...process.env, PATH: path.dirname(process.execPath) });
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /Verification failed/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: reports Local Graft Graph Skipped when graft CLI is absent", () => {
  const tmpDir = createVerifyFixture();
  try {
    // Restrict PATH to node's directory only so graft is absent
    const env = { ...process.env, PATH: path.dirname(process.execPath) };
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /Graft CLI not installed; skipping optional local graft\/ graph rebuild/);
    assert.match(result.stdout, /Local Graft Graph Skipped/);
    assert.doesNotMatch(result.stdout, /Local Graft Graph Rebuilt/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: reports Local Graft Graph Rebuilt when installed graft succeeds", () => {
  const tmpDir = createVerifyFixture();
  const fakeBin = path.join(tmpDir, "fake-bin");
  try {
    createFakeGraft(fakeBin, 0);
    const env = {
      ...process.env,
      PATH: `${fakeBin}${path.delimiter}${path.dirname(process.execPath)}`
    };
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /fake graft build/);
    assert.match(result.stdout, /Local Graft Graph Rebuilt/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: fails with exit 1 when installed graft build exits non-zero", () => {
  const tmpDir = createVerifyFixture();
  const fakeBin = path.join(tmpDir, "fake-bin");
  try {
    createFakeGraft(fakeBin, 2);
    const env = {
      ...process.env,
      PATH: `${fakeBin}${path.delimiter}${path.dirname(process.execPath)}`
    };
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /fake graft build/);
    assert.match(result.stderr, /Verification failed/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("run-tests.mjs: discovers *.test.js files in sorted order and forwards CLI arguments", () => {
  const tmpDir = createTempDir("nws-run-tests-pass-");
  try {
    writeFile(tmpDir, "package.json", '{"type":"module"}\n');
    writeFile(
      tmpDir,
      "server/tests/b-suite.test.js",
      "import test from 'node:test'; test('server-b-alpha', () => {});\n"
    );
    writeFile(
      tmpDir,
      "server/tests/a-suite.test.js",
      "import test from 'node:test'; test('server-a-alpha', () => {});\n"
    );
    writeFile(tmpDir, "server/tests/helper.js", "export const ignored = true;\n");
    writeFile(tmpDir, "web/tests/z-suite.test.js", "import test from 'node:test'; test('web-z-beta', () => {});\n");

    const allResult = runNodeScript(RUN_TESTS_SCRIPT, tmpDir, process.env, [
      "--test-concurrency=1",
      "--test-reporter=tap"
    ]);
    assert.equal(
      allResult.status,
      0,
      `Expected exit 0, got ${allResult.status}\n${allResult.stdout}\n${allResult.stderr}`
    );
    assert.match(allResult.stdout, /server-a-alpha/);
    assert.match(allResult.stdout, /server-b-alpha/);
    assert.match(allResult.stdout, /web-z-beta/);
    assert.ok(
      allResult.stdout.indexOf("server-a-alpha") < allResult.stdout.indexOf("server-b-alpha"),
      `Expected server-a-alpha before server-b-alpha:\n${allResult.stdout}`
    );

    const filteredResult = runNodeScript(RUN_TESTS_SCRIPT, tmpDir, process.env, [
      "--test-reporter=tap",
      "--test-name-pattern=web-z-beta"
    ]);
    assert.equal(
      filteredResult.status,
      0,
      `Expected exit 0, got ${filteredResult.status}\n${filteredResult.stdout}\n${filteredResult.stderr}`
    );
    assert.match(filteredResult.stdout, /web-z-beta/);
    assert.doesNotMatch(filteredResult.stdout, /server-a-alpha/);
    assert.doesNotMatch(filteredResult.stdout, /server-b-alpha/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("run-tests.mjs & verify.mjs: automatically discover newly added *.test.js files including nested directories", () => {
  const tmpDir = createVerifyFixture({
    extraTests: {
      "server/tests/new-server-suite.test.js":
        "import test from 'node:test'; test('newly added server suite', () => { console.log('RAN_NEW_SERVER_SUITE'); });\n",
      "web/tests/nested/new-web-suite.test.js":
        "import test from 'node:test'; test('newly added nested web suite', () => { console.log('RAN_NEW_WEB_SUITE'); });\n",
      "web/tests/helper.js": "throw new Error('non-test helper file should not be executed');\n"
    }
  });
  try {
    const runnerResult = runNodeScript(path.join(tmpDir, "scripts", "run-tests.mjs"), tmpDir);
    assert.equal(
      runnerResult.status,
      0,
      `Expected exit 0, got ${runnerResult.status}\n${runnerResult.stdout}\n${runnerResult.stderr}`
    );
    assert.match(runnerResult.stdout, /RAN_NEW_SERVER_SUITE/);
    assert.match(runnerResult.stdout, /RAN_NEW_WEB_SUITE/);

    const env = { ...process.env, PATH: path.dirname(process.execPath) };
    const verifyResult = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(
      verifyResult.status,
      0,
      `Expected exit 0, got ${verifyResult.status}\n${verifyResult.stdout}\n${verifyResult.stderr}`
    );
    assert.match(verifyResult.stdout, /RAN_NEW_SERVER_SUITE/);
    assert.match(verifyResult.stdout, /RAN_NEW_WEB_SUITE/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("run-tests.mjs: supports scoped directory runs and skips tests outside requested directories", () => {
  const tmpDir = createVerifyFixture({
    extraTests: {
      "server/tests/scoped-server.test.js":
        "import test from 'node:test'; test('scoped server test', () => { console.log('RAN_SCOPED_SERVER'); });\n",
      "web/tests/scoped-web.test.js":
        "import test from 'node:test'; test('scoped web test', () => { console.log('RAN_SCOPED_WEB'); });\n"
    }
  });
  try {
    const serverDir = path.join(tmpDir, "server");
    const result = runNodeScript(path.join(tmpDir, "scripts", "run-tests.mjs"), serverDir, process.env, ["tests"]);
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /RAN_SCOPED_SERVER/);
    assert.doesNotMatch(result.stdout, /RAN_SCOPED_WEB/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("run-tests.mjs: exits non-zero with a clear error when zero *.test.js files match", () => {
  const tmpDir = createTempDir("nws-run-tests-empty-");
  try {
    fs.mkdirSync(path.join(tmpDir, "empty-dir"), { recursive: true });
    writeFile(tmpDir, "empty-dir/helper.js", "export const x = 1;\n");

    const emptyResult = runNodeScript(RUN_TESTS_SCRIPT, tmpDir, process.env, ["empty-dir"]);
    assert.equal(
      emptyResult.status,
      1,
      `Expected exit 1, got ${emptyResult.status}\n${emptyResult.stdout}\n${emptyResult.stderr}`
    );
    assert.match(emptyResult.stderr, /No \*\.test\.js files found/);
    assert.match(emptyResult.stderr, /empty-dir/);

    const missingResult = runNodeScript(RUN_TESTS_SCRIPT, tmpDir, process.env, ["does-not-exist"]);
    assert.equal(
      missingResult.status,
      1,
      `Expected exit 1, got ${missingResult.status}\n${missingResult.stdout}\n${missingResult.stderr}`
    );
    assert.match(missingResult.stderr, /No \*\.test\.js files found/);
    assert.match(missingResult.stderr, /does-not-exist/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("run-tests.mjs & verify.mjs: propagate failing test exit status", () => {
  const tmpDir = createVerifyFixture({
    extraTests: {
      "web/tests/failing-suite.test.js":
        "import test from 'node:test'; import assert from 'node:assert/strict'; test('intentional failure', () => { assert.fail('boom'); });\n"
    }
  });
  try {
    const runnerResult = runNodeScript(path.join(tmpDir, "scripts", "run-tests.mjs"), tmpDir);
    assert.notEqual(runnerResult.status, 0, "Expected run-tests.mjs to exit non-zero on failing test");

    const env = { ...process.env, PATH: path.dirname(process.execPath) };
    const verifyResult = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(verifyResult.status, 1, `Expected verify.mjs to exit 1 on failing test, got ${verifyResult.status}`);
    assert.match(verifyResult.stderr, /Verification failed/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("run-tests.mjs & verify.mjs: default runs skip *.bench.js files while --benchmarks discovers and runs them", () => {
  const tmpDir = createVerifyFixture({
    extraTests: {
      "server/tests/sample-server.bench.js":
        "import test from 'node:test'; test('stub server bench', () => { console.log('RAN_SERVER_BENCH'); });\n",
      "web/tests/nested/sample-web.bench.js":
        "import test from 'node:test'; test('stub web bench', () => { console.log('RAN_WEB_BENCH'); });\n",
      "web/tests/sample-unit.test.js":
        "import test from 'node:test'; test('stub unit test', () => { console.log('RAN_UNIT_TEST'); });\n"
    }
  });
  try {
    // Default run-tests.mjs must execute *.test.js and skip *.bench.js
    const defaultResult = runNodeScript(path.join(tmpDir, "scripts", "run-tests.mjs"), tmpDir);
    assert.equal(
      defaultResult.status,
      0,
      `Expected exit 0, got ${defaultResult.status}\n${defaultResult.stdout}\n${defaultResult.stderr}`
    );
    assert.match(defaultResult.stdout, /RAN_UNIT_TEST/);
    assert.doesNotMatch(defaultResult.stdout, /RAN_SERVER_BENCH/);
    assert.doesNotMatch(defaultResult.stdout, /RAN_WEB_BENCH/);

    // verify.mjs must also skip *.bench.js
    const env = { ...process.env, PATH: path.dirname(process.execPath) };
    const verifyResult = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(
      verifyResult.status,
      0,
      `Expected exit 0, got ${verifyResult.status}\n${verifyResult.stdout}\n${verifyResult.stderr}`
    );
    assert.match(verifyResult.stdout, /RAN_UNIT_TEST/);
    assert.doesNotMatch(verifyResult.stdout, /RAN_SERVER_BENCH/);
    assert.doesNotMatch(verifyResult.stdout, /RAN_WEB_BENCH/);

    // --benchmarks must execute *.bench.js (including nested) and skip *.test.js
    const benchResult = runNodeScript(path.join(tmpDir, "scripts", "run-tests.mjs"), tmpDir, process.env, [
      "--benchmarks"
    ]);
    assert.equal(
      benchResult.status,
      0,
      `Expected exit 0, got ${benchResult.status}\n${benchResult.stdout}\n${benchResult.stderr}`
    );
    assert.match(benchResult.stdout, /RAN_SERVER_BENCH/);
    assert.match(benchResult.stdout, /RAN_WEB_BENCH/);
    assert.doesNotMatch(benchResult.stdout, /RAN_UNIT_TEST/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("run-tests.mjs: --benchmarks defaults to --test-concurrency=1 unless caller overrides concurrency", () => {
  const defaultBench = parseArgs(["--benchmarks"]);
  assert.equal(defaultBench.benchmarks, true);
  assert.deepEqual(defaultBench.passThroughFlags, []);
  assert.deepEqual(buildNodeTestArgs({ ...defaultBench, discoveredFiles: ["web/tests/a.bench.js"] }), [
    "--test",
    "--test-concurrency=1",
    "web/tests/a.bench.js"
  ]);

  const overrideEquals = parseArgs(["--benchmarks", "--test-concurrency=4", "web/tests"]);
  assert.equal(overrideEquals.benchmarks, true);
  assert.deepEqual(overrideEquals.targetDirs, ["web/tests"]);
  assert.deepEqual(buildNodeTestArgs({ ...overrideEquals, discoveredFiles: ["web/tests/a.bench.js"] }), [
    "--test",
    "--test-concurrency=4",
    "web/tests/a.bench.js"
  ]);

  const overrideSeparate = parseArgs(["--benchmarks", "--test-concurrency", "2"]);
  assert.deepEqual(buildNodeTestArgs({ ...overrideSeparate, discoveredFiles: ["web/tests/a.bench.js"] }), [
    "--test",
    "--test-concurrency",
    "2",
    "web/tests/a.bench.js"
  ]);
});

test("run-tests.mjs: --benchmarks exits non-zero when zero *.bench.js files match or a benchmark fails", () => {
  const tmpDir = createTempDir("nws-run-bench-empty-");
  try {
    writeFile(tmpDir, "only-tests/unit.test.js", "import test from 'node:test'; test('unit', () => {});\n");

    const emptyBench = runNodeScript(RUN_TESTS_SCRIPT, tmpDir, process.env, ["--benchmarks", "only-tests"]);
    assert.equal(
      emptyBench.status,
      1,
      `Expected exit 1, got ${emptyBench.status}\n${emptyBench.stdout}\n${emptyBench.stderr}`
    );
    assert.match(emptyBench.stderr, /No \*\.bench\.js files found/);
    assert.match(emptyBench.stderr, /only-tests/);

    const missingBench = runNodeScript(RUN_TESTS_SCRIPT, tmpDir, process.env, ["--benchmarks", "does-not-exist"]);
    assert.equal(
      missingBench.status,
      1,
      `Expected exit 1, got ${missingBench.status}\n${missingBench.stdout}\n${missingBench.stderr}`
    );
    assert.match(missingBench.stderr, /No \*\.bench\.js files found/);
    assert.match(missingBench.stderr, /does-not-exist/);

    writeFile(
      tmpDir,
      "bench-fail/slow.bench.js",
      "import test from 'node:test'; import assert from 'node:assert/strict'; test('slow bench', () => { assert.fail('too slow'); });\n"
    );
    const failBench = runNodeScript(RUN_TESTS_SCRIPT, tmpDir, process.env, ["--benchmarks", "bench-fail"]);
    assert.notEqual(failBench.status, 0, "Expected --benchmarks to exit non-zero on failing benchmark");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function createFakeNpx(binDir) {
  fs.mkdirSync(binDir, { recursive: true });
  if (process.platform === "win32") {
    const cmdPath = path.join(binDir, "npx.cmd");
    fs.writeFileSync(cmdPath, `@echo off\r\necho FAKE_NPX_TOKEN=%CLOUDFLARE_API_TOKEN%\r\nexit /b 0\r\n`, "utf8");
    return cmdPath;
  }
  const shPath = path.join(binDir, "npx");
  fs.writeFileSync(shPath, `#!/bin/sh\necho "FAKE_NPX_TOKEN=$CLOUDFLARE_API_TOKEN"\nexit 0\n`, "utf8");
  fs.chmodSync(shPath, 0o755);
  return shPath;
}

test("env-utils.mjs: parseEnvContent handles comments, blanks, CRLF, whitespace, = and # in values, quotes, and JSON", () => {
  const raw = [
    "",
    "# Leading comment",
    "   # Indented comment",
    "SIMPLE=value",
    "  SPACED_KEY  =  spaced value  ",
    "TOKEN_WITH_EQ = abc=def==ghi",
    "PASS_WITH_HASH=p@ss#word#123",
    'QUOTED_DOUBLE="keep quotes=1"',
    "QUOTED_SINGLE='keep single #2'",
    'FIREBASE_SERVICE_ACCOUNT={"type":"service_account","project_id":"demo","private_key":"abc==\\nxyz"}',
    "EMPTY_VAL=",
    "MALFORMED_LINE_WITHOUT_EQUALS",
    "=empty_key_ignored",
    "DUPLICATE=first",
    "DUPLICATE=second"
  ].join("\r\n");

  const parsed = parseEnvContent(raw);
  assert.deepEqual(parsed, {
    SIMPLE: "value",
    SPACED_KEY: "spaced value",
    TOKEN_WITH_EQ: "abc=def==ghi",
    PASS_WITH_HASH: "p@ss#word#123",
    QUOTED_DOUBLE: '"keep quotes=1"',
    QUOTED_SINGLE: "'keep single #2'",
    FIREBASE_SERVICE_ACCOUNT: '{"type":"service_account","project_id":"demo","private_key":"abc==\\nxyz"}',
    EMPTY_VAL: "",
    DUPLICATE: "second"
  });

  assert.deepEqual(parseEnvContent(""), {});
  assert.deepEqual(parseEnvContent(null), {});
  assert.deepEqual(parseEnvContent(undefined), {});
});

test("env-utils.mjs: loadEnvFile handles missing files and all three precedence modes", () => {
  const tmpDir = createTempDir("nws-env-utils-");
  try {
    const missingPath = path.join(tmpDir, "missing.env");
    const baseEnv = {
      SHARED_KEY: "from-base",
      BASE_ONLY: "base-val",
      UNDEF_KEY: undefined
    };

    assert.deepEqual(loadEnvFile(missingPath, { precedence: "file-only", baseEnv }), {});
    assert.deepEqual(loadEnvFile(missingPath, { precedence: "file-over-env", baseEnv }), {
      SHARED_KEY: "from-base",
      BASE_ONLY: "base-val",
      UNDEF_KEY: undefined
    });
    assert.deepEqual(loadEnvFile(missingPath, { precedence: "env-over-file", baseEnv }), {
      SHARED_KEY: "from-base",
      BASE_ONLY: "base-val"
    });

    const envPath = writeFile(
      tmpDir,
      ".env",
      "SHARED_KEY=from-file\r\nFILE_ONLY=file=val#1\r\nUNDEF_KEY=from-file-undef\r\n"
    );

    // Default precedence is file-only
    assert.deepEqual(loadEnvFile(envPath, { baseEnv }), {
      SHARED_KEY: "from-file",
      FILE_ONLY: "file=val#1",
      UNDEF_KEY: "from-file-undef"
    });

    // file-over-env: .env overrides baseEnv
    assert.deepEqual(loadEnvFile(envPath, { precedence: "file-over-env", baseEnv }), {
      SHARED_KEY: "from-file",
      BASE_ONLY: "base-val",
      FILE_ONLY: "file=val#1",
      UNDEF_KEY: "from-file-undef"
    });

    // env-over-file: defined baseEnv keys override .env, undefined keys do not clobber .env
    assert.deepEqual(loadEnvFile(envPath, { precedence: "env-over-file", baseEnv }), {
      SHARED_KEY: "from-base",
      BASE_ONLY: "base-val",
      FILE_ONLY: "file=val#1",
      UNDEF_KEY: "from-file-undef"
    });

    assert.throws(() => loadEnvFile(envPath, { precedence: "invalid-mode", baseEnv }), RangeError);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("deploy.mjs: preserves CLOUDFLARE_API_TOKEN containing = and spaces around = and prefers process.env", () => {
  const tmpDir = createTempDir("nws-deploy-env-");
  const fakeBin = path.join(tmpDir, "fake-bin");
  try {
    createFakeNpx(fakeBin);
    writeFile(tmpDir, "scripts/sync-ui.mjs", "console.log('sync ok');\n");
    writeFile(tmpDir, "server/wrangler.toml", 'name = "region-alerts-worker"\n');
    writeFile(tmpDir, ".env", "  CLOUDFLARE_API_TOKEN  =  tok_part1=part2==#end  \r\n");

    const basePath = `${fakeBin}${path.delimiter}${path.dirname(process.execPath)}`;
    const envWithoutToken = { ...process.env, PATH: basePath };
    delete envWithoutToken.CLOUDFLARE_API_TOKEN;

    const fromFile = runNodeScript(DEPLOY_SCRIPT, tmpDir, envWithoutToken);
    assert.equal(fromFile.status, 0, `Expected exit 0, got ${fromFile.status}\n${fromFile.stdout}\n${fromFile.stderr}`);
    assert.match(fromFile.stdout, /FAKE_NPX_TOKEN=tok_part1=part2==#end/);

    const fromProcessEnv = runNodeScript(DEPLOY_SCRIPT, tmpDir, {
      ...envWithoutToken,
      CLOUDFLARE_API_TOKEN: "env_wins=123=="
    });
    assert.equal(
      fromProcessEnv.status,
      0,
      `Expected exit 0, got ${fromProcessEnv.status}\n${fromProcessEnv.stdout}\n${fromProcessEnv.stderr}`
    );
    assert.match(fromProcessEnv.stdout, /FAKE_NPX_TOKEN=env_wins=123==/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("deploy.mjs: exits non-zero with setup guidance when server/wrangler.toml is missing", () => {
  const tmpDir = createTempDir("nws-deploy-missing-wrangler-");
  try {
    fs.mkdirSync(path.join(tmpDir, "server"), { recursive: true });
    writeFile(tmpDir, ".env", "CLOUDFLARE_API_TOKEN=tok_test_123\n");

    const result = runNodeScript(DEPLOY_SCRIPT, tmpDir, {
      ...process.env,
      CLOUDFLARE_API_TOKEN: "tok_test_123"
    });
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}`);
    assert.match(result.stderr, /Missing local Wrangler configuration/i);
    assert.match(result.stderr, /npm run setup/);
    assert.equal(
      fs.existsSync(path.join(tmpDir, "version.json")),
      false,
      "Should fail before bumping version.json when server/wrangler.toml is missing"
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("check-config.mjs: lets .env override process.env", () => {
  const tmpDir = createTempDir("nws-check-config-env-");
  try {
    writeFile(
      tmpDir,
      ".env",
      "ADMIN_API_KEY=from_dotenv_secret_key_123456\r\nBOOTSTRAP_ADMIN_EMAIL=ops@example.com\r\n"
    );
    writeFile(tmpDir, ".env.example", "");
    writeFile(tmpDir, "docs/SYSTEM_SPECIFICATION.md", "### 2.1\n");

    const result = runNodeScript(CHECK_CONFIG_SCRIPT, tmpDir, {
      ...process.env,
      ADMIN_API_KEY: "from_process_env_short"
    });
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /from\.\.\. length: 29/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("sync-ui.mjs: exits 1 with remediation guidance and leaves server/src/ui.js untouched when esbuild is missing", () => {
  const tmpDir = createTempDir("nws-sync-ui-no-esbuild-");
  try {
    const copiedSyncUi = writeFile(tmpDir, "scripts/sync-ui.mjs", fs.readFileSync(SYNC_UI_SCRIPT, "utf8"));
    writeFile(tmpDir, "scripts/generate-tokens.mjs", "export function syncDesignTokens() {}\n");
    writeFile(tmpDir, "scripts/build-ui.mjs", "console.log('should not run');\n");
    writeFile(tmpDir, "web/src/main.js", "console.log('entry');\n");
    writeFile(tmpDir, "web/index.html", "<!doctype html><html><body>hi</body></html>\n");
    writeFile(tmpDir, "web/style.css", "body { color: red; }\n");
    writeFile(tmpDir, "web/app.js", "console.log('prebuilt');\n");
    writeFile(tmpDir, "docs/pipeline_explorer.html", "<html><body>pipeline</body></html>\n");
    const sentinelUi = '// SENTINEL_UI_JS_CONTENT\nexport const CSS_PAGE = "body{color:blue}";\n';
    const uiPath = writeFile(tmpDir, "server/src/ui.js", sentinelUi);

    const result = runNodeScript(copiedSyncUi, tmpDir);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /esbuild/i);
    assert.match(result.stderr, /npm ci --workspaces=false/);
    assert.equal(fs.readFileSync(uiPath, "utf8"), sentinelUi, "server/src/ui.js must remain unchanged");
    assert.equal(
      fs.existsSync(path.join(tmpDir, "web", "pipeline_explorer.html")),
      false,
      "web/pipeline_explorer.html must not be written when esbuild is missing"
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("deploy.mjs: exits 1 with clear setup guidance when server/wrangler.toml is missing", () => {
  const tmpDir = createTempDir("nws-deploy-missing-wrangler-");
  try {
    writeFile(tmpDir, "server/wrangler.example.toml", 'id = "HAZARD_KV_ID_PLACEHOLDER"\n');
    const result = runNodeScript(DEPLOY_SCRIPT, tmpDir);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}`);
    assert.match(result.stderr, /Missing local Wrangler configuration/);
    assert.match(result.stderr, /npm run setup/);
    assert.match(result.stderr, /HAZARD_KV_ID_PLACEHOLDER/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("sync-ui.mjs: exits 1 with remediation guidance and leaves outputs untouched when CSS minification fails", () => {
  const tmpDir = createTempDir("nws-sync-ui-css-fail-");
  try {
    const copiedSyncUi = writeFile(tmpDir, "scripts/sync-ui.mjs", fs.readFileSync(SYNC_UI_SCRIPT, "utf8"));
    writeFile(tmpDir, "scripts/generate-tokens.mjs", "export function syncDesignTokens() {}\n");
    writeFile(
      tmpDir,
      "node_modules/esbuild/package.json",
      JSON.stringify({ name: "esbuild", type: "module", main: "index.js" })
    );
    writeFile(
      tmpDir,
      "node_modules/esbuild/index.js",
      "export async function transform() { throw new Error('Simulated CSS minification failure'); }\n"
    );
    writeFile(tmpDir, "web/index.html", "<!doctype html><html><body>hi</body></html>\n");
    writeFile(tmpDir, "web/style.css", "body { color: red; }\n");
    writeFile(tmpDir, "web/app.js", "console.log('bundle');\n");
    writeFile(tmpDir, "docs/pipeline_explorer.html", "<html><body>pipeline</body></html>\n");
    const sentinelUi = "// SENTINEL_UI_JS_BEFORE_CSS_FAIL\n";
    const uiPath = writeFile(tmpDir, "server/src/ui.js", sentinelUi);

    const result = runNodeScript(copiedSyncUi, tmpDir);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /npm ci --workspaces=false/);
    assert.match(result.stderr, /Simulated CSS minification failure/);
    assert.equal(fs.readFileSync(uiPath, "utf8"), sentinelUi, "server/src/ui.js must remain unchanged");
    assert.equal(
      fs.existsSync(path.join(tmpDir, "web", "pipeline_explorer.html")),
      false,
      "web/pipeline_explorer.html must not be written when CSS minification fails"
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("bump-version.mjs: exits 1 when scripts/sync-ui.mjs fails", () => {
  const tmpDir = createTempDir("nws-bump-version-fail-");
  try {
    writeFile(tmpDir, "version.json", `${JSON.stringify({ version: "1.1", initial: false }, null, 2)}\n`);
    writeFile(tmpDir, "scripts/sync-ui.mjs", "console.error('simulated sync failure'); process.exit(1);\n");

    const result = runNodeScript(BUMP_VERSION_SCRIPT, tmpDir);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /simulated sync failure/);
    assert.match(result.stderr, /Failed to run sync-ui\.mjs/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("deploy.mjs: exits 1 and never invokes npx wrangler deploy when scripts/sync-ui.mjs fails", () => {
  const tmpDir = createTempDir("nws-deploy-sync-fail-");
  const fakeBin = path.join(tmpDir, "fake-bin");
  try {
    createFakeNpx(fakeBin);
    writeFile(tmpDir, "version.json", `${JSON.stringify({ version: "1.1", initial: false }, null, 2)}\n`);
    writeFile(tmpDir, "scripts/sync-ui.mjs", "console.error('sync failed before deploy'); process.exit(1);\n");
    writeFile(tmpDir, "server/wrangler.toml", 'name = "test"\n');
    writeFile(tmpDir, ".env", "CLOUDFLARE_API_TOKEN=test_token_should_never_deploy\n");

    const env = {
      ...process.env,
      PATH: `${fakeBin}${path.delimiter}${path.dirname(process.execPath)}`,
      CLOUDFLARE_API_TOKEN: "test_token_should_never_deploy"
    };
    const result = runNodeScript(DEPLOY_SCRIPT, tmpDir, env);
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /sync failed before deploy/);
    assert.doesNotMatch(result.stdout, /FAKE_NPX_TOKEN/, "npx wrangler deploy must not be invoked when UI sync fails");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs hygiene gate: blocks forbidden paths, flags high-confidence secrets, and passes on clean repository", async () => {
  const { checkForbiddenFilePath, scanContentForSecrets, runHygieneAudit } = await import("../../scripts/verify.mjs");

  const blocked = [
    "web/app.js.tmp",
    "capture.har",
    "release.keystore",
    "client/android/release.jks",
    "client/android/app/google-services.json",
    "client/android/local.properties",
    "client/ios/Flutter/Generated.xcconfig",
    "client/ios/Flutter/flutter_export_environment.sh",
    "client/ios/Flutter/ephemeral/flutter_native_integration.env",
    "client/ios/flutter/generated.xcconfig",
    "client/ios/Runner/GoogleService-Info.plist",
    "client/lib/firebase_options.dart",
    "server/wrangler.toml",
    "wrangler.toml",
    "nested/wrangler.toml",
    ".wrangler/state/v3/kv.sqlite",
    "server/.wrangler/tmp/dev.vars",
    "key.properties",
    "client/android/key.properties",
    "my-app-firebase-adminsdk-abc123.json",
    "secrets/project-firebase-adminsdk.json",
    "client_secret.json",
    "config/client_secret_12345.apps.googleusercontent.com.json",
    "facilities_import.csv",
    "exports/facilities_import_2026.csv",
    ".env",
    ".env.production",
    "server/.dev.vars",
    "service-account.json",
    "prod-service-account.json",
    "tls.pem",
    "private.key"
  ];
  for (const relPath of blocked) {
    assert.ok(checkForbiddenFilePath(relPath), `Expected ${relPath} to be flagged as forbidden`);
  }

  for (const allowed of [
    ".env.example",
    "server/wrangler.example.toml",
    "wrangler.example.toml",
    "web/facility_import_template.csv",
    "web/app.js",
    "scripts/verify.mjs"
  ]) {
    assert.equal(checkForbiddenFilePath(allowed), null, `Expected ${allowed} to be allowed`);
  }

  const cfToken = ["cfat_", "AbCdEfGhIjKlMnOpQrStUvWx"].join("");
  const googleKey = ["AIza", "Sy", "0123456789abcdef0123456789abcdef0"].join("");
  const pemHeader = ["-----BEGIN ", "PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC"].join("");
  const syntheticKvId = "0123456789abcdef0123456789abcdef";

  assert.equal(scanContentForSecrets("server/src/demo.js", `const t = "${cfToken}";`).length, 1);
  assert.equal(scanContentForSecrets("client/config.json", `{"key": "${googleKey}"}`).length, 1);
  assert.equal(scanContentForSecrets("certs/key.txt", pemHeader).length, 1);
  assert.equal(
    scanContentForSecrets(
      "server/wrangler.example.toml",
      `[[kv_namespaces]]\nbinding = "HAZARD_KV"\nid = "${syntheticKvId}"\n`
    ).length,
    1
  );

  // Blocked domain check catches apex, subdomains, emails, uppercase, and regex-escaped variants across file types
  const blockedApex = Buffer.from("c3RyaXBlZGxlbnMuY29t", "base64").toString("utf8");
  const blockedFixtures = [
    [".env.example", `# REGION_ALERTS_API_URL=https://weather.${blockedApex}`],
    ["server/tests/example.test.js", `const url = "https://admin.${blockedApex}/api/health";`],
    ["server/src/config.js", `const email = "ops@${blockedApex}";`],
    ["server/src/config.js", `const upper = "HTTPS://WEATHER.${blockedApex.toUpperCase()}/";`],
    ["server/tests/example.test.js", `const re = /https:\\/\\/weather\\.${blockedApex.replace(".", "\\.")}/;`]
  ];
  for (const [relPath, snippet] of blockedFixtures) {
    const findings = scanContentForSecrets(relPath, snippet);
    assert.equal(findings.length, 1, `Expected blocked-domain finding for ${relPath}`);
    assert.equal(findings[0].ruleId, "blocked-domain");
  }

  // Documented placeholders must not trigger false positives
  const cleanTemplate = [
    'ALLOWED_ORIGIN = "https://alerts.yourdomain.com"',
    'NWS_CONTACT_EMAIL = "alerts@yourdomain.com"',
    'API_URL = "https://alerts.example.com"',
    'id = "HAZARD_KV_ID_PLACEHOLDER"',
    "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE"
  ].join("\n");
  assert.deepEqual(scanContentForSecrets("server/wrangler.example.toml", cleanTemplate), []);
  assert.deepEqual(
    scanContentForSecrets(
      ".env.example",
      "# REGION_ALERTS_API_URL=https://alerts.example.com\nAPP_URL=https://yourdomain.com"
    ),
    []
  );

  // Clean repo passes
  const cleanResult = runHygieneAudit(REPO_ROOT);
  assert.equal(cleanResult.skipped, false);
  assert.ok(cleanResult.scannedFiles > 0);
  assert.deepEqual(cleanResult.forbiddenFiles, []);
  assert.deepEqual(cleanResult.secretFindings, []);
});

test("Ignore rules & untracked Wrangler config: .gitignore, .dockerignore, and git index match policy", () => {
  const trackedWrangler = spawnSync("git", ["ls-files", "server/wrangler.toml"], {
    cwd: REPO_ROOT,
    encoding: "utf-8"
  }).stdout.trim();
  assert.equal(trackedWrangler, "", "server/wrangler.toml must not be tracked in Git");

  const trackedTemplate = spawnSync("git", ["ls-files", "server/wrangler.example.toml"], {
    cwd: REPO_ROOT,
    encoding: "utf-8"
  }).stdout.trim();
  assert.equal(trackedTemplate, "server/wrangler.example.toml", "server/wrangler.example.toml must remain tracked");

  const ignoredPaths = [
    "web/app.js.tmp",
    "client/android/app/google-services.json",
    "GoogleService-Info.plist",
    "firebase_options.dart",
    "release.keystore",
    "release.jks",
    "playwright-report/index.html",
    "capture.har",
    "server/wrangler.toml",
    ".wrangler/state/v3/kv.sqlite",
    "my-app-firebase-adminsdk-abc123.json",
    "client_secret_12345.apps.googleusercontent.com.json",
    "key.properties",
    "wrangler.toml",
    "facilities_import_2026.csv"
  ];
  for (const target of ignoredPaths) {
    const check = spawnSync("git", ["check-ignore", target], {
      cwd: REPO_ROOT,
      encoding: "utf-8"
    });
    assert.equal(check.status, 0, `Expected git check-ignore to match ${target}`);
    assert.equal(check.stdout.trim(), target);
  }

  const dockerignore = fs.readFileSync(path.join(REPO_ROOT, ".dockerignore"), "utf-8");
  for (const pattern of [
    ".git/",
    ".env",
    ".env.*",
    ".dev.vars",
    ".dev.vars.*",
    "server/wrangler.toml",
    "data/",
    "*.db",
    "*.sqlite*",
    "*.pem",
    "*.key",
    "*.keystore",
    "*.jks",
    "service-account.json",
    "client/",
    "node_modules/",
    "playwright-report/"
  ]) {
    assert.ok(
      /^\s*\*\s*$/m.test(dockerignore) || dockerignore.includes(pattern),
      `.dockerignore must exclude ${pattern}`
    );
  }
});

test("scan-secrets.mjs --staged: rejects staged mock CLOUDFLARE_API_TOKEN, *.tmp, and client/android/local.properties", async () => {
  const { checkForbiddenFilePath, scanContentForSecrets } = await import("../../scripts/verify.mjs");
  const SCAN_SECRETS_SCRIPT = path.join(REPO_ROOT, "scripts", "scan-secrets.mjs");

  assert.ok(
    checkForbiddenFilePath("client/android/local.properties"),
    "Expected client/android/local.properties to be flagged as forbidden"
  );

  const mockTokenAssign = ["CLOUDFLARE_API_TOKEN", ' = "mock_live_token_987654"'].join("");
  assert.equal(scanContentForSecrets("config.toml", mockTokenAssign).length, 1);
  assert.equal(scanContentForSecrets(".env.example", mockTokenAssign).length, 1);
  assert.equal(scanContentForSecrets(".env.example", "CLOUDFLARE_API_TOKEN=your_cloudflare_api_token_here").length, 0);
  assert.equal(scanContentForSecrets("config.toml", 'CLOUDFLARE_API_TOKEN = "your_token_here"').length, 0);

  // Verify AGENTS.md is tracked and not ignored, while local.properties and web/app.js.tmp are untracked & ignored
  const trackedAgents = spawnSync("git", ["ls-files", "AGENTS.md"], {
    cwd: REPO_ROOT,
    encoding: "utf-8"
  }).stdout.trim();
  assert.equal(trackedAgents, "AGENTS.md", "AGENTS.md must be tracked in Git");
  const agentsIgnored = spawnSync("git", ["check-ignore", "--no-index", "AGENTS.md"], {
    cwd: REPO_ROOT,
    encoding: "utf-8"
  });
  assert.equal(agentsIgnored.status, 1, "AGENTS.md must not be ignored by .gitignore");
  const localPropsIgnored = spawnSync("git", ["check-ignore", "--no-index", "client/android/local.properties"], {
    cwd: REPO_ROOT,
    encoding: "utf-8"
  });
  assert.equal(localPropsIgnored.status, 0, "client/android/local.properties must be ignored by .gitignore");

  // End-to-end staged scan in an isolated temporary git repository
  const tmpDir = createTempDir("nws-staged-scan-");
  try {
    const git = (args) =>
      spawnSync("git", args, {
        cwd: tmpDir,
        encoding: "utf-8"
      });
    assert.equal(git(["init"]).status, 0);

    // Clean staged file passes
    writeFile(tmpDir, "clean.js", 'export const ok = "hello";\n');
    assert.equal(git(["add", "clean.js"]).status, 0);
    const cleanRun = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
    assert.equal(cleanRun.status, 0, `Expected exit 0 on clean staged file\n${cleanRun.stdout}\n${cleanRun.stderr}`);

    // Staged mock CLOUDFLARE_API_TOKEN assignment fails
    writeFile(tmpDir, "leak.toml", `${mockTokenAssign}\n`);
    assert.equal(git(["add", "leak.toml"]).status, 0);
    const tokenRun = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
    assert.equal(tokenRun.status, 1, "Expected exit 1 on staged mock CLOUDFLARE_API_TOKEN");
    assert.match(tokenRun.stderr, /cloudflare-api-token-assignment/);
    assert.equal(git(["rm", "--cached", "leak.toml"]).status, 0);

    // Staged .tmp file fails
    writeFile(tmpDir, "web/app.js.tmp", "temp bundle\n");
    assert.equal(git(["add", "web/app.js.tmp"]).status, 0);
    const tmpRun = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
    assert.equal(tmpRun.status, 1, "Expected exit 1 on staged .tmp file");
    assert.match(tmpRun.stderr, /\.tmp/);
    assert.equal(git(["rm", "--cached", "web/app.js.tmp"]).status, 0);

    // Staged client/android/local.properties fails
    writeFile(tmpDir, "client/android/local.properties", "sdk.dir=C:\\\\Android\\\\Sdk\n");
    assert.equal(git(["add", "client/android/local.properties"]).status, 0);
    const localPropsRun = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
    assert.equal(localPropsRun.status, 1, "Expected exit 1 on staged client/android/local.properties");
    assert.match(localPropsRun.stderr, /local\.properties/);
    assert.equal(git(["rm", "--cached", "client/android/local.properties"]).status, 0);

    // Staged Flutter iOS generated files fail even when force-added
    const flutterIosForbidden = [
      { relPath: "client/ios/Flutter/Generated.xcconfig", content: "FLUTTER_ROOT=/Users/dev/flutter\n" },
      {
        relPath: "client/ios/Flutter/flutter_export_environment.sh",
        content: "export FLUTTER_ROOT=/Users/dev/flutter\n"
      },
      { relPath: "client/ios/Flutter/ephemeral/flutter_native_integration.env", content: "FLUTTER_ENV=local\n" }
    ];
    for (const item of flutterIosForbidden) {
      writeFile(tmpDir, item.relPath, item.content);
      assert.equal(git(["add", "-f", item.relPath]).status, 0);
      const run = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
      assert.equal(run.status, 1, `Expected exit 1 on staged ${item.relPath}`);
      assert.match(run.stderr, /forbidden-file/);
      assert.ok(run.stderr.includes(item.relPath), `Expected stderr to mention ${item.relPath}:\n${run.stderr}`);
      assert.equal(git(["rm", "--cached", item.relPath]).status, 0);
    }

    // Staged blocked maintainer domain in .env.example fails
    const blockedApex = Buffer.from("c3RyaXBlZGxlbnMuY29t", "base64").toString("utf8");
    writeFile(tmpDir, ".env.example", `# REGION_ALERTS_API_URL=https://weather.${blockedApex}\n`);
    assert.equal(git(["add", ".env.example"]).status, 0);
    const blockedDomainRun = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
    assert.equal(blockedDomainRun.status, 1, "Expected exit 1 on staged blocked domain");
    assert.match(blockedDomainRun.stderr, /blocked-domain/);
    assert.equal(git(["rm", "--cached", ".env.example"]).status, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs & scan-secrets.mjs --staged: blocks databases, backups, artifact folders, sourcemaps, mobile builds, and dispatch tokens", async () => {
  const { checkForbiddenFilePath, scanContentForSecrets } = await import("../../scripts/verify.mjs");
  const SCAN_SECRETS_SCRIPT = path.join(REPO_ROOT, "scripts", "scan-secrets.mjs");

  const newlyBlockedPaths = [
    "data/region_alerts.db",
    "nested/data/state.json",
    "DATA\\Region_Alerts.DB",
    "backup_20261226_120000.db",
    "local/cache.sqlite",
    "local/cache.sqlite3",
    "kv_backup_20261226_120000.json",
    "region-alerts-system-backup-2026.json",
    "exports/REGION-ALERTS-SYSTEM-BACKUP-2026.JSON",
    "pr-assets/demo.mp4",
    "nested/PR-ASSETS/capture.png",
    "graft/graph.json",
    "sub/graft/context.db",
    "Temp-User/export.json",
    "nested\\temp-user\\session.txt",
    "web/app.js.map",
    "client/build/app.apk",
    "client/build/app-release.aab",
    "client/build/Runner.ipa",
    "archive/export-2026.tar.gz",
    ".wrangler/state/v3/kv.sqlite",
    "SERVER\\.WRANGLER\\cache.json",
    "my-app-firebase-adminsdk-abc123.json",
    "SECRETS\\MY-APP-FIREBASE-ADMINSDK-XYZ.JSON",
    "client_secret.json",
    "config\\CLIENT_SECRET_oauth.JSON",
    "key.properties",
    "client\\android\\KEY.PROPERTIES",
    "wrangler.toml",
    "nested/WRANGLER.TOML",
    "facilities_import.csv",
    "EXPORTS\\FACILITIES_IMPORT_PROD.CSV"
  ];
  for (const relPath of newlyBlockedPaths) {
    assert.ok(checkForbiddenFilePath(relPath), `Expected ${relPath} to be flagged as forbidden`);
  }

  const allowedSourcePaths = [
    "scripts/backup-kv.mjs",
    "scripts/backup-sqlite.mjs",
    "server/src/storage/sqlite.js",
    "server/tests/backup-scripts.test.js",
    "client/android/app/src/main/res/xml/backup_rules.xml",
    "server/src/data.js",
    "server/src/metadata/info.json",
    "server/wrangler.example.toml",
    "wrangler.example.toml",
    "web/facility_import_template.csv"
  ];
  for (const relPath of allowedSourcePaths) {
    assert.equal(checkForbiddenFilePath(relPath), null, `Expected ${relPath} to be allowed`);
  }

  // Synthetic live-format dispatch tokens (assembled at runtime so static scanners do not flag this test file)
  const telegramToken = ["1234567890", ":", "AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw1"].join("");
  const sendgridKey = ["SG.", "abcdefghijklmnop123456", ".", "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefg"].join("");
  const resendKey = ["re_", "12345678", "_", "AbCdEfGhIjKlMnOpQrStUvWx"].join("");
  const whatsappToken = ["EAA", "Gm0PX4ZCpsBA0123456789abcdefghijklmnopqrstuvwxyz"].join("");
  const awsStsKey = ["ASIA", "1234567890ABCDEF"].join("");
  const googleOAuthSecret = ["GOCSPX", "-", "AbCdEfGhIjKlMnOpQrStUvWxYz12"].join("");

  const tokenCases = [
    {
      ruleId: "telegram-bot-token",
      token: telegramToken,
      file: "server/src/dispatch.js",
      snippet: `const url = "https://api.telegram.org/bot${telegramToken}/sendMessage";\n`
    },
    {
      ruleId: "sendgrid-api-key",
      token: sendgridKey,
      file: "server/src/email.js",
      snippet: `const key = "${sendgridKey}";\n`
    },
    {
      ruleId: "resend-api-key",
      token: resendKey,
      file: "server/src/email.js",
      snippet: `const key = "${resendKey}";\n`
    },
    {
      ruleId: "whatsapp-cloud-token",
      token: whatsappToken,
      file: "server/src/whatsapp.js",
      snippet: `const token = "${whatsappToken}";\n`
    },
    {
      ruleId: "aws-sts-access-key-id",
      token: awsStsKey,
      file: "server/src/email.js",
      snippet: `const accessKeyId = "${awsStsKey}";\n`
    },
    {
      ruleId: "google-oauth-client-secret",
      token: googleOAuthSecret,
      file: "server/src/oauth.js",
      snippet: `const clientSecret = "${googleOAuthSecret}";\n`
    }
  ];

  for (const tc of tokenCases) {
    const findings = scanContentForSecrets(tc.file, tc.snippet);
    assert.equal(findings.length, 1, `Expected 1 finding for ${tc.ruleId}`);
    assert.equal(findings[0].ruleId, tc.ruleId);
    assert.ok(!findings[0].preview.includes(tc.token), `Expected ${tc.ruleId} preview to redact raw token`);
  }

  // Existing placeholders and test fixtures must not trigger false positives
  const safeFixtures = [
    [".env.example", "TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrSTUvwxYZ\nWHATSAPP_TOKEN=EAAG...\n"],
    [".env.example", "# RESEND_API_KEY=re_123456789...\n# SENDGRID_API_KEY=SG.123456789...\n"],
    [
      "server/tests/notification-history.test.js",
      'TELEGRAM_BOT_TOKEN: "123456:SECRET_TG_TOKEN"\nRESEND_API_KEY: "re_secret_12345"\n'
    ],
    ["server/tests/settings_4screen_live_tests.test.js", 'const resendKey = "re_secret_key_abcdef12345";\n'],
    ["server/tests/server.test.js", 'apiKey: "SG.test_key_456"\nTELEGRAM_BOT_TOKEN: "123456:TEST_BOT_TOKEN"\n']
  ];
  for (const [relPath, snippet] of safeFixtures) {
    assert.deepEqual(scanContentForSecrets(relPath, snippet), [], `Expected zero false positives for ${relPath}`);
  }

  // End-to-end --staged checks in an isolated temporary git repository
  const tmpDir = createTempDir("nws-staged-expanded-rules-");
  try {
    const git = (args) =>
      spawnSync("git", args, {
        cwd: tmpDir,
        encoding: "utf-8"
      });
    assert.equal(git(["init"]).status, 0);

    const stagedForbiddenPaths = [
      "data/region_alerts.db",
      "backup_20261226_120000.db",
      "kv_backup_20261226_120000.json",
      "region-alerts-system-backup-2026.json",
      "pr-assets/demo.mp4",
      "graft/graph.json",
      "Temp-User/export.json",
      "web/app.js.map",
      "client/build/app.apk",
      "local/store.sqlite",
      "local/store.sqlite3",
      "client/build/app.aab",
      "client/build/app.ipa",
      "exports/archive.tar.gz",
      ".wrangler/state/v3/kv.sqlite",
      "my-app-firebase-adminsdk-abc123.json",
      "client_secret_12345.apps.googleusercontent.com.json",
      "client/android/key.properties",
      "wrangler.toml",
      "facilities_import_2026.csv"
    ];

    for (const relPath of stagedForbiddenPaths) {
      writeFile(tmpDir, relPath, "synthetic artifact content\n");
      assert.equal(git(["add", "-f", relPath]).status, 0);
      const run = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
      assert.equal(run.status, 1, `Expected exit 1 on force-staged ${relPath}`);
      assert.match(run.stderr, /forbidden-file/);
      assert.ok(run.stderr.includes(relPath), `Expected stderr to mention ${relPath}:\n${run.stderr}`);
      assert.equal(git(["rm", "--cached", relPath]).status, 0);
    }

    for (const tc of tokenCases) {
      writeFile(tmpDir, tc.file, tc.snippet);
      assert.equal(git(["add", tc.file]).status, 0);
      const run = runNodeScript(SCAN_SECRETS_SCRIPT, tmpDir, process.env, ["--staged"]);
      assert.equal(run.status, 1, `Expected exit 1 on staged ${tc.ruleId}`);
      assert.ok(run.stderr.includes(tc.ruleId), `Expected stderr to mention ${tc.ruleId}:\n${run.stderr}`);
      assert.ok(!run.stderr.includes(tc.token), `Expected stderr to redact raw ${tc.ruleId} token`);
      assert.equal(git(["rm", "--cached", tc.file]).status, 0);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("gitignore parity: critical credential, Wrangler, and PII patterns fail checkForbiddenFilePath()", async () => {
  const { checkForbiddenFilePath } = await import("../../scripts/verify.mjs");
  const gitignoreLines = new Set(
    fs
      .readFileSync(path.join(REPO_ROOT, ".gitignore"), "utf-8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
  );

  const criticalParityCases = [
    { pattern: ".wrangler/", samplePath: ".wrangler/state/v3/kv.sqlite" },
    { pattern: ".wrangler/", samplePath: "server/.wrangler/tmp/dev.vars" },
    { pattern: "*firebase-adminsdk*.json", samplePath: "farwarn-firebase-adminsdk-abcd1-0123456789.json" },
    { pattern: "client_secret*.json", samplePath: "client_secret_123456.apps.googleusercontent.com.json" },
    { pattern: "key.properties", samplePath: "client/android/key.properties" },
    { pattern: "wrangler.toml", samplePath: "wrangler.toml" },
    { pattern: "wrangler.toml", samplePath: "server/wrangler.toml" },
    { pattern: "facilities_import*.csv", samplePath: "facilities_import_prod.csv" }
  ];

  for (const { pattern, samplePath } of criticalParityCases) {
    assert.ok(gitignoreLines.has(pattern), `Expected .gitignore to contain pattern "${pattern}"`);
    const checkIgnore = spawnSync("git", ["check-ignore", "--no-index", samplePath], {
      cwd: REPO_ROOT,
      encoding: "utf-8"
    });
    assert.equal(checkIgnore.status, 0, `Expected git check-ignore to ignore ${samplePath}`);
    assert.ok(
      checkForbiddenFilePath(samplePath),
      `Expected checkForbiddenFilePath("${samplePath}") to reject gitignored pattern "${pattern}"`
    );
  }
});

test("CI workflows: enforce npm run lint:secrets", () => {
  const ciWorkflowPath = path.join(REPO_ROOT, ".github", "workflows", "ci.yml");
  const secretScanWorkflowPath = path.join(REPO_ROOT, ".github", "workflows", "secret-scan.yml");
  const ciWorkflow = fs.readFileSync(ciWorkflowPath, "utf8");
  const secretScanWorkflow = fs.existsSync(secretScanWorkflowPath)
    ? fs.readFileSync(secretScanWorkflowPath, "utf8")
    : "";
  const serverJobMatch = ciWorkflow.match(/server-and-web:[\s\S]*?(?=\n\s{2}flutter-client:)/);
  assert.ok(serverJobMatch, "Expected server-and-web job in .github/workflows/ci.yml");
  const enforced =
    /run:\s*npm run lint:secrets\b/.test(serverJobMatch[0]) || /run:\s*npm run lint:secrets\b/.test(secretScanWorkflow);
  assert.ok(enforced, "Expected either server-and-web in ci.yml or secret-scan.yml to execute npm run lint:secrets");
});

test("verify.mjs: fails with exit 1 when biome.json is present and Biome binary is missing", () => {
  const tmpDir = createVerifyFixture();
  try {
    writeFile(tmpDir, "biome.json", '{"formatter":{"enabled":true}}\n');
    const env = { ...process.env, PATH: path.dirname(process.execPath) };
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(result.status, 1, `Expected exit 1 when Biome binary is missing, got ${result.status}`);
    assert.match(result.stderr, /Biome binary not found/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('verify.mjs: runBiomeChecks invokes Biome with ["format"] and never passes --line-ending=crlf', () => {
  const tmpDir = createTempDir("nws-verify-biome-args-");
  try {
    writeFile(tmpDir, "biome.json", '{"formatter":{"enabled":true,"lineEnding":"lf"}}\n');
    const argsLog = path.join(tmpDir, "biome-invocations.jsonl");
    const recorderScript = writeFile(
      tmpDir,
      "record-biome-args.mjs",
      `import fs from "node:fs";\nfs.appendFileSync(${JSON.stringify(argsLog)}, JSON.stringify(process.argv.slice(2)) + "\\n", "utf8");\n`
    );

    const binDir = path.join(tmpDir, "node_modules", ".bin");
    fs.mkdirSync(binDir, { recursive: true });
    if (process.platform === "win32") {
      writeFile(tmpDir, "node_modules/.bin/biome.cmd", `@echo off\r\n"${process.execPath}" "${recorderScript}" %*\r\n`);
    } else {
      const shPath = writeFile(
        tmpDir,
        "node_modules/.bin/biome",
        `#!/bin/sh\n"${process.execPath}" "${recorderScript}" "$@"\n`
      );
      fs.chmodSync(shPath, 0o755);
    }

    const result = runBiomeChecks(tmpDir);
    assert.deepEqual(result, { skipped: false });

    const invocations = fs
      .readFileSync(argsLog, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.deepEqual(invocations, [["lint", "--error-on-warnings"], ["format"]]);
    assert.ok(!invocations[1].includes("--line-ending=crlf"), "runBiomeChecks must not pass --line-ending=crlf");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: runBiomeChecks rejects CRLF in a Biome-managed fixture file and passes after conversion to LF", () => {
  const tmpDir = createTempDir("nws-verify-biome-lf-");
  try {
    fs.symlinkSync(path.join(REPO_ROOT, "node_modules"), path.join(tmpDir, "node_modules"), "junction");
    const repoBiomeConfig = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "biome.json"), "utf8"));
    repoBiomeConfig.vcs = { enabled: false };
    writeFile(tmpDir, "biome.json", `${JSON.stringify(repoBiomeConfig, null, 2)}\n`);

    writeFile(tmpDir, "server/src/line-ending-fixture.js", 'export const status = "ok";\r\n');
    assert.throws(
      () => runBiomeChecks(tmpDir),
      "Expected runBiomeChecks to fail when a Biome-managed file uses CRLF line endings"
    );

    writeFile(tmpDir, "server/src/line-ending-fixture.js", 'export const status = "ok";\n');
    const passResult = runBiomeChecks(tmpDir);
    assert.deepEqual(passResult, { skipped: false });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: invokes scripts/sync-ui.mjs in non-mutating --check mode", () => {
  const tmpDir = createVerifyFixture();
  try {
    const argsLog = path.join(tmpDir, "sync-ui-args.json");
    writeFile(
      tmpDir,
      "scripts/sync-ui.mjs",
      `import fs from "node:fs";\nfs.writeFileSync(${JSON.stringify(argsLog)}, JSON.stringify(process.argv.slice(2)), "utf8");\nconsole.log("sync check ok");\n`
    );

    const env = { ...process.env, PATH: path.dirname(process.execPath) };
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, env);
    assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    const recordedArgs = JSON.parse(fs.readFileSync(argsLog, "utf8"));
    assert.deepEqual(recordedArgs, ["--check"]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function createSyncUiCheckFixture() {
  const tmpDir = createTempDir("nws-sync-ui-check-");
  fs.symlinkSync(path.join(REPO_ROOT, "node_modules"), path.join(tmpDir, "node_modules"), "junction");
  writeFile(tmpDir, "scripts/sync-ui.mjs", fs.readFileSync(SYNC_UI_SCRIPT, "utf8"));
  writeFile(tmpDir, "scripts/build-ui.mjs", fs.readFileSync(BUILD_UI_SCRIPT, "utf8"));
  writeFile(tmpDir, "scripts/generate-tokens.mjs", fs.readFileSync(GENERATE_TOKENS_SCRIPT, "utf8"));
  writeFile(tmpDir, "shared/design-tokens.json", fs.readFileSync(DESIGN_TOKENS_FILE, "utf8"));
  writeFile(tmpDir, "web/src/main.js", 'window.hello = () => "mission-control";\n');
  writeFile(tmpDir, "web/index.html", "<!doctype html><html><body><h1>Mission Control</h1></body></html>\n");
  writeFile(tmpDir, "web/style.css", ":root {\n  --bg-primary: #000000;\n}\nbody { color: var(--text-main); }\n");
  fs.mkdirSync(path.join(tmpDir, "server", "src"), { recursive: true });
  writeFile(tmpDir, "docs/pipeline_explorer.html", "<!doctype html><html><body>pipeline-v1</body></html>\n");

  const initialBuild = runNodeScript(path.join(tmpDir, "scripts", "sync-ui.mjs"), tmpDir);
  assert.equal(
    initialBuild.status,
    0,
    `Initial fixture sync-ui failed:\n${initialBuild.stdout}\n${initialBuild.stderr}`
  );
  return tmpDir;
}

test("sync-ui.mjs --check: passes with exit 0 on repository HEAD", () => {
  const result = runNodeScript(SYNC_UI_SCRIPT, REPO_ROOT, process.env, ["--check"]);
  assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /All generated UI files are in sync/);
});

test("build-ui.mjs --check: passes when web/app.js matches and fails without writing when drifted or missing", () => {
  const tmpDir = createSyncUiCheckFixture();
  try {
    const buildScript = path.join(tmpDir, "scripts", "build-ui.mjs");
    const appJsPath = path.join(tmpDir, "web", "app.js");
    const originalAppJs = fs.readFileSync(appJsPath, "utf8");

    const clean = runNodeScript(buildScript, tmpDir, process.env, ["--check"]);
    assert.equal(clean.status, 0, `Expected exit 0, got ${clean.status}\n${clean.stdout}\n${clean.stderr}`);

    const driftedContent = `${originalAppJs}\n// manual drift\n`;
    fs.writeFileSync(appJsPath, driftedContent, "utf8");
    const drifted = runNodeScript(buildScript, tmpDir, process.env, ["--check"]);
    assert.equal(drifted.status, 1, "Expected exit 1 when web/app.js has drifted");
    assert.match(drifted.stderr, /web\/app\.js/);
    assert.equal(fs.readFileSync(appJsPath, "utf8"), driftedContent, "build-ui.mjs --check must not modify web/app.js");

    fs.unlinkSync(appJsPath);
    const missing = runNodeScript(buildScript, tmpDir, process.env, ["--check"]);
    assert.equal(missing.status, 1, "Expected exit 1 when web/app.js is missing");
    assert.match(missing.stderr, /web\/app\.js/);
    assert.equal(fs.existsSync(appJsPath), false, "build-ui.mjs --check must not create missing web/app.js");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("sync-ui.mjs --check: detects drift in each of the five generated outputs without mutating disk files", () => {
  const tmpDir = createSyncUiCheckFixture();
  try {
    const syncScript = path.join(tmpDir, "scripts", "sync-ui.mjs");
    const trackedOutputs = [
      "web/style.css",
      "client/lib/design_tokens.g.dart",
      "web/app.js",
      "web/pipeline_explorer.html",
      "server/src/ui.js"
    ];

    const snapshot = () =>
      Object.fromEntries(trackedOutputs.map((rel) => [rel, fs.readFileSync(path.join(tmpDir, rel), "utf8")]));
    const restore = (snap) => {
      for (const [rel, content] of Object.entries(snap)) {
        writeFile(tmpDir, rel, content);
      }
    };

    const cleanSnapshot = snapshot();

    // 1. Clean state passes
    const cleanRun = runNodeScript(syncScript, tmpDir, process.env, ["--check"]);
    assert.equal(cleanRun.status, 0, `Expected exit 0, got ${cleanRun.status}\n${cleanRun.stdout}\n${cleanRun.stderr}`);
    assert.deepEqual(snapshot(), cleanSnapshot);

    // 2. CRLF normalization in web/pipeline_explorer.html and server/src/ui.js passes without false failures
    writeFile(tmpDir, "web/pipeline_explorer.html", cleanSnapshot["web/pipeline_explorer.html"].replace(/\n/g, "\r\n"));
    writeFile(tmpDir, "server/src/ui.js", cleanSnapshot["server/src/ui.js"].replace(/\n/g, "\r\n"));
    const crlfRun = runNodeScript(syncScript, tmpDir, process.env, ["--check"]);
    assert.equal(
      crlfRun.status,
      0,
      `Expected CRLF check to pass, got ${crlfRun.status}\n${crlfRun.stdout}\n${crlfRun.stderr}`
    );
    restore(cleanSnapshot);

    // 3. Each individual generated output drift fails and leaves disk untouched
    for (const relPath of trackedOutputs) {
      const staleContent =
        relPath === "web/style.css"
          ? cleanSnapshot[relPath].replace(/--bg-primary:\s*#[0-9a-fA-F]{6};/, "--bg-primary: #123456;")
          : `${cleanSnapshot[relPath]}\n/* DRIFT_SENTINEL_${relPath} */\n`;
      writeFile(tmpDir, relPath, staleContent);

      const driftedRun = runNodeScript(syncScript, tmpDir, process.env, ["--check"]);
      assert.equal(
        driftedRun.status,
        1,
        `Expected exit 1 when ${relPath} drifts\n${driftedRun.stdout}\n${driftedRun.stderr}`
      );
      assert.ok(
        driftedRun.stderr.includes(relPath),
        `Expected stderr to list drifted file ${relPath}, got:\n${driftedRun.stderr}`
      );
      assert.equal(
        fs.readFileSync(path.join(tmpDir, relPath), "utf8"),
        staleContent,
        `sync-ui.mjs --check must leave drifted ${relPath} untouched`
      );
      restore(cleanSnapshot);
    }

    // 4. Updating web/src/main.js without rebuilding reports both web/app.js and server/src/ui.js
    writeFile(tmpDir, "web/src/main.js", 'window.hello = () => "updated-source";\n');
    const srcDriftRun = runNodeScript(syncScript, tmpDir, process.env, ["--check"]);
    assert.equal(srcDriftRun.status, 1, "Expected exit 1 when web/src/main.js changes without rebuild");
    assert.ok(srcDriftRun.stderr.includes("web/app.js"), `Expected web/app.js in stderr:\n${srcDriftRun.stderr}`);
    assert.ok(
      srcDriftRun.stderr.includes("server/src/ui.js"),
      `Expected server/src/ui.js in stderr:\n${srcDriftRun.stderr}`
    );
    assert.deepEqual(snapshot(), cleanSnapshot, "sync-ui.mjs --check must not modify any generated files");

    // 5. Missing generated file fails without recreating it
    writeFile(tmpDir, "web/src/main.js", 'window.hello = () => "mission-control";\n');
    fs.unlinkSync(path.join(tmpDir, "web/pipeline_explorer.html"));
    const missingRun = runNodeScript(syncScript, tmpDir, process.env, ["--check"]);
    assert.equal(missingRun.status, 1, "Expected exit 1 when web/pipeline_explorer.html is missing");
    assert.ok(
      missingRun.stderr.includes("web/pipeline_explorer.html"),
      `Expected web/pipeline_explorer.html in stderr:\n${missingRun.stderr}`
    );
    assert.equal(
      fs.existsSync(path.join(tmpDir, "web/pipeline_explorer.html")),
      false,
      "sync-ui.mjs --check must not recreate missing web/pipeline_explorer.html"
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("CI workflows & CODEOWNERS: secret-scan.yml runs Gitleaks with .gitleaks.toml and lint:secrets, ci.yml runs npm run verify", () => {
  const secretScanPath = path.join(REPO_ROOT, ".github", "workflows", "secret-scan.yml");
  const ciPath = path.join(REPO_ROOT, ".github", "workflows", "ci.yml");
  const codeownersPath = path.join(REPO_ROOT, ".github", "CODEOWNERS");
  const gitleaksConfigPath = path.join(REPO_ROOT, ".gitleaks.toml");

  assert.equal(fs.existsSync(secretScanPath), true, ".github/workflows/secret-scan.yml must exist");
  assert.equal(fs.existsSync(ciPath), true, ".github/workflows/ci.yml must exist");
  assert.equal(fs.existsSync(codeownersPath), true, ".github/CODEOWNERS must exist");
  assert.equal(fs.existsSync(gitleaksConfigPath), true, ".gitleaks.toml must exist");

  const secretScan = fs.readFileSync(secretScanPath, "utf8");
  assert.match(secretScan, /^\s*pull_request:\s*$/m, "secret-scan.yml must trigger on pull_request");
  assert.match(secretScan, /^\s*push:\s*$/m, "secret-scan.yml must trigger on push");
  assert.match(secretScan, /^\s*-\s*main\s*$/m, "secret-scan.yml must trigger on pushes to main");
  assert.match(secretScan, /^\s*workflow_dispatch:\s*$/m, "secret-scan.yml must support workflow_dispatch");
  assert.match(secretScan, /permissions:\s*\r?\n\s+contents:\s*read/, "secret-scan.yml must use contents: read");
  assert.match(
    secretScan,
    /cancel-in-progress:\s*\$\{\{\s*github\.event_name == 'pull_request'\s*\}\}/,
    "secret-scan.yml must cancel in-progress pull_request runs"
  );
  assert.match(
    secretScan,
    /uses:\s*actions\/checkout@(?:v5|[0-9a-f]{40})/,
    "secret-scan.yml must use actions/checkout"
  );
  assert.match(secretScan, /fetch-depth:\s*0/, "secret-scan.yml must checkout full history (fetch-depth: 0)");
  assert.match(
    secretScan,
    /(?:uses:\s*gitleaks\/gitleaks-action@v2|gitleaks\s+git\b)/,
    "secret-scan.yml must run Gitleaks"
  );
  assert.match(
    secretScan,
    /(?:GITLEAKS_CONFIG:\s*\.gitleaks\.toml|--config\s+\.gitleaks\.toml)/,
    "secret-scan.yml must use .gitleaks.toml"
  );
  assert.doesNotMatch(
    secretScan,
    /--log-opts/,
    "secret-scan.yml must scan every branch, not only HEAD history (do not pass --log-opts to gitleaks)"
  );
  assert.match(secretScan, /run:\s*npm run lint:secrets/, "secret-scan.yml must run npm run lint:secrets");

  const ci = fs.readFileSync(ciPath, "utf8");
  assert.match(ci, /^\s*pull_request:\s*$/m, "ci.yml must trigger on pull_request");
  assert.match(ci, /^\s*push:\s*$/m, "ci.yml must trigger on push");
  assert.match(ci, /^\s*-\s*main\s*$/m, "ci.yml must trigger on pushes to main");
  assert.match(ci, /^\s*workflow_dispatch:\s*$/m, "ci.yml must support workflow_dispatch");
  assert.match(ci, /permissions:\s*\r?\n\s+contents:\s*read/, "ci.yml must use contents: read");
  assert.match(ci, /run:\s*npm run verify/, "ci.yml must run npm run verify");
  assert.match(
    ci,
    /run:\s*npx --workspace server wrangler deploy --dry-run --config wrangler\.example\.toml\s*$/m,
    "ci.yml must run the credential-free Cloudflare Worker dry-run bundle check"
  );
  assert.match(
    ci,
    /git diff --exit-code -- web\/app\.js server\/src\/ui\.js/,
    "ci.yml must check generated UI files for uncommitted drift"
  );

  const codeowners = fs.readFileSync(codeownersPath, "utf8");
  const codeownersEntries = codeowners
    .split(/\r?\n/)
    .map((line) => line.split("#")[0].trim())
    .filter(Boolean)
    .map((line) => {
      const [pattern, ...owners] = line.split(/\s+/);
      return { pattern, owners };
    });

  const codeownersByPattern = new Map(codeownersEntries.map(({ pattern, owners }) => [pattern, owners]));
  const requiredCodeownersPatterns = [
    "/.github/workflows/",
    "/.github/CODEOWNERS",
    "/.github/rulesets/",
    "/.github/dependabot.yml",
    "/.gitleaks.toml",
    "/.husky/",
    "/biome.json",
    "/client/analysis_options.yaml",
    "/package.json",
    "/scripts/verify.mjs",
    "/scripts/scan-secrets.mjs",
    "/scripts/run-tests.mjs",
    "/scripts/sync-ui.mjs",
    "/scripts/check-config.mjs",
    "/scripts/audit-*.mjs"
  ];

  for (const requiredPattern of requiredCodeownersPatterns) {
    const owners = codeownersByPattern.get(requiredPattern);
    assert.ok(
      Array.isArray(owners) && owners.some((owner) => /^@\S+/.test(owner)),
      `CODEOWNERS must protect ${requiredPattern} with an active @ owner`
    );
  }

  for (const { pattern, owners } of codeownersEntries) {
    assert.ok(
      owners.some((owner) => /^@\S+/.test(owner)),
      `CODEOWNERS entry ${pattern} must specify at least one @ owner`
    );
    if (/[*?[\]]/.test(pattern)) {
      continue;
    }
    const relativePath = pattern.replace(/^\/+/, "").replace(/\/+$/, "");
    const resolvedPath = path.join(REPO_ROOT, relativePath);
    assert.equal(
      fs.existsSync(resolvedPath),
      true,
      `CODEOWNERS path ${pattern} must resolve to an existing file or directory`
    );
    if (pattern.endsWith("/")) {
      assert.equal(
        fs.statSync(resolvedPath).isDirectory(),
        true,
        `CODEOWNERS directory path ${pattern} must resolve to a directory`
      );
    }
  }
  assert.match(codeowners, /^\/?\.github\/workflows\/\s+@\S+/m, "CODEOWNERS must protect .github/workflows/");
  assert.match(codeowners, /^\/?\.gitleaks\.toml\s+@\S+/m, "CODEOWNERS must protect .gitleaks.toml");

  const gitleaksConfig = fs.readFileSync(gitleaksConfigPath, "utf8");
  const allowlistSection = (gitleaksConfig.split(/^\[allowlist\]\s*$/m)[1] || "").split(/^\[/m)[0];
  const allowlistPathsMatch = allowlistSection.match(/^\s*paths\s*=\s*\[([\s\S]*?)\]/m);
  const allowlistPathsBody = allowlistPathsMatch ? allowlistPathsMatch[1] : "";
  assert.doesNotMatch(
    allowlistPathsBody,
    /\.env\\?\.example/,
    ".gitleaks.toml must not globally allowlist .env.example under [allowlist].paths"
  );
  assert.doesNotMatch(
    allowlistPathsBody,
    /wrangler\\?\.example\\?\.toml/,
    ".gitleaks.toml must not globally allowlist server/wrangler.example.toml under [allowlist].paths"
  );
  const requiredCodeownerPaths = [
    "/.github/CODEOWNERS",
    "/.github/rulesets/",
    "/.github/workflows/",
    "/.gitleaks.toml",
    "/.husky/",
    "/.gitignore",
    "/.dockerignore",
    "/scripts/verify.mjs",
    "/scripts/scan-secrets.mjs"
  ];
  for (const requiredPath of requiredCodeownerPaths) {
    const escaped = requiredPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      codeowners,
      new RegExp(`^${escaped}\\s+@theamazingaustin\\s*$`, "m"),
      `CODEOWNERS must assign ${requiredPath} to @theamazingaustin`
    );
  }
});

test("ruleset-drift-check.yml: enforces read-only permissions, SHA-pinned actions, and drift-check triggers", () => {
  const workflowPath = path.join(REPO_ROOT, ".github", "workflows", "ruleset-drift-check.yml");
  assert.equal(fs.existsSync(workflowPath), true, "ruleset-drift-check.yml must exist");

  const workflow = fs.readFileSync(workflowPath, "utf8");
  assert.match(workflow, /^\s*schedule:\s*$/m, "ruleset-drift-check.yml must run on a daily schedule");
  assert.match(workflow, /^\s*workflow_dispatch:\s*$/m, "ruleset-drift-check.yml must support workflow_dispatch");
  assert.match(workflow, /\.github\/rulesets\/\*\*/, "ruleset-drift-check.yml must trigger on .github/rulesets/**");
  assert.match(
    workflow,
    /permissions:\s*\r?\n\s+contents:\s*read/,
    "ruleset-drift-check.yml must use read-only contents: read permissions"
  );
  assert.doesNotMatch(workflow, /:\s*write\b/, "ruleset-drift-check.yml must not request any write permissions");

  const usesMatches = [...workflow.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1]);
  assert.ok(usesMatches.length >= 2, "ruleset-drift-check.yml must pin GitHub Actions");
  for (const actionRef of usesMatches) {
    assert.match(actionRef, /@[0-9a-f]{40}$/, `Action "${actionRef}" must be pinned to a full 40-char commit SHA`);
  }

  assert.match(workflow, /timeout-minutes:\s*5/);
  assert.match(workflow, /node scripts\/verify\.mjs --validate-rulesets/);
  assert.doesNotMatch(
    workflow,
    /--warn-only/,
    "ruleset-drift-check.yml must not mask pull_request drift with --warn-only"
  );
  assert.match(workflow, /node scripts\/verify\.mjs --check-ruleset-drift\s*$/m);
});

test("validateRulesetTemplates: validates repository HEAD templates and CLI --validate-rulesets mode", () => {
  const result = validateRulesetTemplates(REPO_ROOT, { requireDir: true });
  assert.equal(result.skipped, false);
  assert.deepEqual(result.errors, []);
  assert.equal(result.templates.length, 2);
  const names = result.templates.map((t) => t.name);
  assert.ok(names.includes("Block stitch/pr-assets branch creation and pushes"));
  assert.ok(names.includes("Protect main branch with required CI checks"));

  const protectMain = result.templates.find((t) => t.file === ".github/rulesets/protect-main.json");
  assert.ok(protectMain, "Expected .github/rulesets/protect-main.json template");
  assert.equal(protectMain.target, "branch");
  assert.equal(protectMain.enforcement, "active");
  assert.deepEqual(protectMain.data.conditions?.ref_name, {
    include: ["~DEFAULT_BRANCH"],
    exclude: []
  });
  assert.deepEqual(protectMain.data.bypass_actors, []);

  const ruleTypes = protectMain.data.rules.map((r) => r.type);
  assert.ok(ruleTypes.includes("deletion"));
  assert.ok(ruleTypes.includes("non_fast_forward"));
  assert.ok(ruleTypes.includes("required_status_checks"));
  assert.equal(ruleTypes.includes("pull_request"), false, "protect-main.json must omit pull_request rule");

  const statusChecksRule = protectMain.data.rules.find((r) => r.type === "required_status_checks");
  assert.equal(statusChecksRule.parameters?.strict_required_status_checks_policy, false);
  assert.deepEqual(statusChecksRule.parameters?.required_status_checks, [
    { context: "Server & Web (Node 26)", integration_id: 15368 },
    { context: "Flutter Client", integration_id: 15368 },
    { context: "Docker Image Build", integration_id: 15368 },
    { context: "Gitleaks Secret Scan", integration_id: 15368 },
    { context: "Block Git PR Media & Verify Repo Hygiene", integration_id: 15368 }
  ]);

  const cliResult = runNodeScript(VERIFY_SCRIPT, REPO_ROOT, process.env, ["--validate-rulesets"]);
  assert.equal(
    cliResult.status,
    0,
    `Expected exit 0, got ${cliResult.status}\n${cliResult.stdout}\n${cliResult.stderr}`
  );
  assert.match(cliResult.stdout, /Ruleset template validation passed/);
});

test("validateRulesetTemplates: rejects malformed JSON, missing required fields, and duplicate names", () => {
  const tmpDir = createTempDir("nws-rulesets-invalid-");
  try {
    writeFile(tmpDir, ".github/rulesets/bad-syntax.json", "{ not valid json");
    writeFile(
      tmpDir,
      ".github/rulesets/missing-fields.json",
      JSON.stringify({ name: "Incomplete", enforcement: "invalid_mode", rules: [] })
    );
    writeFile(
      tmpDir,
      ".github/rulesets/dup-a.json",
      JSON.stringify({
        name: "Duplicate Name",
        target: "branch",
        enforcement: "active",
        conditions: { ref_name: { include: ["~ALL"], exclude: [] } },
        rules: [{ type: "creation" }]
      })
    );
    writeFile(
      tmpDir,
      ".github/rulesets/dup-b.json",
      JSON.stringify({
        name: "Duplicate Name",
        target: "branch",
        enforcement: "active",
        conditions: { ref_name: { include: ["~ALL"], exclude: [] } },
        rules: [{ type: "update" }]
      })
    );

    const validation = validateRulesetTemplates(tmpDir, { requireDir: true });
    assert.equal(validation.skipped, false);
    assert.ok(validation.errors.some((e) => e.includes("bad-syntax.json") && e.includes("invalid JSON syntax")));
    assert.ok(validation.errors.some((e) => e.includes("missing-fields.json") && e.includes('"target"')));
    assert.ok(validation.errors.some((e) => e.includes("missing-fields.json") && e.includes('"enforcement"')));
    assert.ok(validation.errors.some((e) => e.includes("missing-fields.json") && e.includes('"conditions"')));
    assert.ok(validation.errors.some((e) => e.includes("missing-fields.json") && e.includes('"rules"')));
    assert.ok(validation.errors.some((e) => e.includes("dup-b.json") && e.includes("duplicate ruleset name")));

    const cliResult = runNodeScript(VERIFY_SCRIPT, tmpDir, process.env, ["--validate-rulesets"]);
    assert.equal(cliResult.status, 1);
    assert.match(cliResult.stderr, /Ruleset template validation failed/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("fetchLiveRulesets: fetches per-ruleset details for matched templates and surfaces HTTP 403 errors", async () => {
  const { templates } = validateRulesetTemplates(REPO_ROOT, { requireDir: true });
  const requestedUrls = [];
  const authHeaders = [];

  const mockFetch = async (url, init) => {
    requestedUrls.push(url);
    authHeaders.push(init?.headers?.Authorization || "");
    if (url.endsWith("/repos/StripedLens/farwarn/rulesets?per_page=100")) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => [
          { id: 30581897, name: "Block stitch/pr-assets branch creation and pushes", enforcement: "active" },
          { id: 30581900, name: "Protect main branch with required CI checks", enforcement: "active" },
          { id: 99999999, name: "Unrelated Custom Ruleset", enforcement: "active" }
        ]
      };
    }
    if (url.endsWith("/repos/StripedLens/farwarn/rulesets/30581897")) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          id: 30581897,
          node_id: "RRS_lACg123",
          name: "Block stitch/pr-assets branch creation and pushes",
          target: "branch",
          enforcement: "active",
          conditions: { ref_name: { include: ["refs/heads/stitch/pr-assets"], exclude: [] } },
          rules: [{ type: "update" }, { type: "creation" }]
        })
      };
    }
    if (url.endsWith("/repos/StripedLens/farwarn/rulesets/30581900")) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          id: 30581900,
          node_id: "RRS_lACg456",
          name: "Protect main branch with required CI checks",
          target: "branch",
          enforcement: "active",
          conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
          rules: [
            { type: "deletion" },
            { type: "non_fast_forward" },
            {
              type: "required_status_checks",
              parameters: {
                strict_required_status_checks_policy: false,
                do_not_enforce_on_create: false,
                required_status_checks: [
                  { context: "Server & Web (Node 26)", integration_id: 15368 },
                  { context: "Flutter Client", integration_id: 15368 },
                  { context: "Docker Image Build", integration_id: 15368 },
                  { context: "Gitleaks Secret Scan", integration_id: 15368 },
                  { context: "Block Git PR Media & Verify Repo Hygiene", integration_id: 15368 }
                ]
              }
            }
          ]
        })
      };
    }
    return {
      ok: false,
      status: 404,
      headers: new Headers(),
      json: async () => ({ message: "Not Found" })
    };
  };

  const results = await fetchLiveRulesets({
    repo: "StripedLens/farwarn",
    apiUrl: "https://api.github.test",
    token: "readonly-token",
    fetchImpl: mockFetch,
    templates
  });

  assert.deepEqual(requestedUrls, [
    "https://api.github.test/repos/StripedLens/farwarn/rulesets?per_page=100",
    "https://api.github.test/repos/StripedLens/farwarn/rulesets/30581897",
    "https://api.github.test/repos/StripedLens/farwarn/rulesets/30581900"
  ]);
  assert.deepEqual(authHeaders, ["Bearer readonly-token", "Bearer readonly-token", "Bearer readonly-token"]);
  assert.equal(results.length, 3);
  assert.equal(results[0].target, "branch");
  assert.ok(Array.isArray(results[0].rules));
  assert.equal(results[1].target, "branch");
  assert.ok(Array.isArray(results[1].rules));
  assert.equal(results[2].name, "Unrelated Custom Ruleset");

  await assert.rejects(
    () =>
      fetchLiveRulesets({
        repo: "StripedLens/farwarn",
        apiUrl: "https://api.github.test",
        token: "readonly-token",
        fetchImpl: async () => ({
          ok: false,
          status: 403,
          headers: new Headers(),
          json: async () => ({
            message: "Upgrade to GitHub Pro or make this repository public to enable this feature."
          })
        }),
        templates
      }),
    /HTTP 403: Upgrade to GitHub Pro/
  );
});

const PROTECT_MAIN_REQUIRED_CHECKS = [
  { context: "Server & Web (Node 26)", integration_id: 15368 },
  { context: "Flutter Client", integration_id: 15368 },
  { context: "Docker Image Build", integration_id: 15368 },
  { context: "Gitleaks Secret Scan", integration_id: 15368 },
  { context: "Block Git PR Media & Verify Repo Hygiene", integration_id: 15368 }
];

test("evaluateRulesetDrift & formatRulesetDriftSummary: pass when all active and matching, and report configuration drift", () => {
  const { templates } = validateRulesetTemplates(REPO_ROOT, { requireDir: true });

  const allActive = evaluateRulesetDrift(templates, [
    {
      id: 30581897,
      node_id: "RRS_1",
      created_at: "2026-01-01T00:00:00Z",
      _links: { self: { href: "https://api.github.com/repos/StripedLens/farwarn/rulesets/30581897" } },
      name: "Block stitch/pr-assets branch creation and pushes",
      target: "branch",
      enforcement: "active",
      conditions: {
        ref_name: {
          include: ["refs/heads/stitch/pr-assets"],
          exclude: []
        }
      },
      rules: [{ type: "update" }, { type: "creation" }]
    },
    {
      id: 30581900,
      node_id: "RRS_2",
      name: "Protect main branch with required CI checks",
      target: "branch",
      enforcement: "active",
      conditions: {
        ref_name: {
          include: ["~DEFAULT_BRANCH"],
          exclude: []
        }
      },
      rules: [
        { type: "non_fast_forward" },
        {
          type: "required_status_checks",
          parameters: {
            strict_required_status_checks_policy: false,
            do_not_enforce_on_create: false,
            required_status_checks: [...PROTECT_MAIN_REQUIRED_CHECKS].reverse()
          }
        },
        { type: "deletion" }
      ]
    }
  ]);
  assert.equal(allActive.ok, true);
  assert.equal(allActive.activeCount, 2);
  assert.equal(allActive.missingCount, 0);
  assert.equal(allActive.inactiveCount, 0);
  assert.equal(allActive.driftedCount, 0);
  const passingSummary = formatRulesetDriftSummary({
    repo: "StripedLens/farwarn",
    templates,
    evaluation: allActive
  });
  assert.match(passingSummary, /Passed \(2\/2 checked-in rulesets active\)/);
  assert.doesNotMatch(passingSummary, /Maintainer Remediation/);

  const missingAndInactive = evaluateRulesetDrift(templates, [
    {
      id: 30581897,
      name: "Block stitch/pr-assets branch creation and pushes",
      target: "branch",
      enforcement: "disabled",
      conditions: { ref_name: { include: ["refs/heads/stitch/pr-assets"], exclude: [] } },
      rules: [{ type: "creation" }, { type: "update" }]
    }
  ]);
  assert.equal(missingAndInactive.ok, false);
  assert.equal(missingAndInactive.activeCount, 0);
  assert.equal(missingAndInactive.missingCount, 1);
  assert.equal(missingAndInactive.inactiveCount, 1);
  assert.equal(missingAndInactive.driftedCount, 0);

  const missingAndInactiveSummary = formatRulesetDriftSummary({
    repo: "StripedLens/farwarn",
    templates,
    evaluation: missingAndInactive
  });
  assert.match(missingAndInactiveSummary, /Drift detected \(1 missing, 1 inactive, 0 drifted\)/);
  assert.match(
    missingAndInactiveSummary,
    /gh api --method POST repos\/StripedLens\/farwarn\/rulesets --input \.github\/rulesets\/protect-main\.json/
  );
  assert.match(
    missingAndInactiveSummary,
    /gh api --method PUT repos\/StripedLens\/farwarn\/rulesets\/30581897 --input \.github\/rulesets\/block-pr-assets\.json/
  );

  const configDrifted = evaluateRulesetDrift(templates, [
    {
      id: 30581897,
      name: "Block stitch/pr-assets branch creation and pushes",
      target: "tag",
      enforcement: "active",
      conditions: { ref_name: { include: ["refs/heads/other"], exclude: ["refs/heads/main"] } },
      rules: [{ type: "creation" }]
    },
    {
      id: 30581900,
      name: "Protect main branch with required CI checks",
      target: "branch",
      enforcement: "active",
      conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
      rules: [
        { type: "deletion" },
        { type: "non_fast_forward" },
        {
          type: "required_status_checks",
          parameters: {
            strict_required_status_checks_policy: false,
            required_status_checks: PROTECT_MAIN_REQUIRED_CHECKS.slice(0, 4)
          }
        }
      ]
    }
  ]);
  assert.equal(configDrifted.ok, false);
  assert.equal(configDrifted.activeCount, 0);
  assert.equal(configDrifted.missingCount, 0);
  assert.equal(configDrifted.inactiveCount, 0);
  assert.equal(configDrifted.driftedCount, 2);
  const branchRow = configDrifted.results.find((r) => r.file === ".github/rulesets/block-pr-assets.json");
  const mainRow = configDrifted.results.find((r) => r.file === ".github/rulesets/protect-main.json");
  assert.equal(branchRow.status, "drifted");
  assert.deepEqual(branchRow.driftedFields, ["target", "conditions.ref_name", "rules"]);
  assert.equal(mainRow.status, "drifted");
  assert.deepEqual(mainRow.driftedFields, ["rules"]);

  const configDriftedSummary = formatRulesetDriftSummary({
    repo: "StripedLens/farwarn",
    templates,
    evaluation: configDrifted
  });
  assert.match(configDriftedSummary, /Drift detected \(0 missing, 0 inactive, 2 drifted\)/);
  assert.match(configDriftedSummary, /DRIFTED \(target, conditions\.ref_name, rules\)/);
  assert.match(configDriftedSummary, /DRIFTED \(rules\)/);
  assert.match(
    configDriftedSummary,
    /gh api --method PUT repos\/StripedLens\/farwarn\/rulesets\/30581897 --input \.github\/rulesets\/block-pr-assets\.json/
  );
  assert.match(
    configDriftedSummary,
    /gh api --method PUT repos\/StripedLens\/farwarn\/rulesets\/30581900 --input \.github\/rulesets\/protect-main\.json/
  );
});

test("verify.mjs --check-ruleset-drift: verifies detail fetches, strict exit codes, --warn-only, and API errors", async () => {
  let scenario = "missing";

  const server = http.createServer((req, res) => {
    if (scenario === "forbidden") {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Upgrade to GitHub Pro or make this repository public" }));
      return;
    }

    if (req.url === "/repos/StripedLens/farwarn/rulesets?per_page=100") {
      res.writeHead(200, { "Content-Type": "application/json" });
      if (scenario === "missing") {
        res.end(JSON.stringify([]));
      } else {
        res.end(
          JSON.stringify([
            { id: 30581897, name: "Block stitch/pr-assets branch creation and pushes", enforcement: "active" },
            { id: 30581900, name: "Protect main branch with required CI checks", enforcement: "active" }
          ])
        );
      }
      return;
    }

    if (req.url === "/repos/StripedLens/farwarn/rulesets/30581897") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: 30581897,
          name: "Block stitch/pr-assets branch creation and pushes",
          target: "branch",
          enforcement: "active",
          conditions: { ref_name: { include: ["refs/heads/stitch/pr-assets"], exclude: [] } },
          rules: scenario === "drifted" ? [{ type: "creation" }] : [{ type: "update" }, { type: "creation" }]
        })
      );
      return;
    }

    if (req.url === "/repos/StripedLens/farwarn/rulesets/30581900") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: 30581900,
          name: "Protect main branch with required CI checks",
          target: "branch",
          enforcement: "active",
          conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
          rules:
            scenario === "drifted"
              ? [
                  { type: "deletion" },
                  { type: "non_fast_forward" },
                  {
                    type: "required_status_checks",
                    parameters: {
                      strict_required_status_checks_policy: false,
                      required_status_checks: PROTECT_MAIN_REQUIRED_CHECKS.slice(0, 4)
                    }
                  }
                ]
              : [
                  { type: "deletion" },
                  { type: "non_fast_forward" },
                  {
                    type: "required_status_checks",
                    parameters: {
                      strict_required_status_checks_policy: false,
                      do_not_enforce_on_create: false,
                      required_status_checks: PROTECT_MAIN_REQUIRED_CHECKS
                    }
                  }
                ]
        })
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const runAsync = (args) =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [VERIFY_SCRIPT, ...args], {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          GITHUB_REPOSITORY: "StripedLens/farwarn",
          GITHUB_API_URL: baseUrl,
          GITHUB_TOKEN: "test-readonly-token",
          GITHUB_STEP_SUMMARY: ""
        },
        stdio: ["ignore", "pipe", "pipe"]
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      child.on("error", reject);
      child.on("close", (code) => resolve({ status: code, stdout, stderr }));
    });

  try {
    scenario = "missing";
    const strictMissing = await runAsync(["--check-ruleset-drift"]);
    assert.equal(strictMissing.status, 1);
    assert.match(
      strictMissing.stderr,
      /::error::Checked-in ruleset "Block stitch\/pr-assets branch creation and pushes"/
    );
    assert.match(strictMissing.stderr, /::error::Checked-in ruleset "Protect main branch with required CI checks"/);

    const warnOnlyMissing = await runAsync(["--check-ruleset-drift", "--warn-only"]);
    assert.equal(warnOnlyMissing.status, 0);
    assert.match(
      warnOnlyMissing.stderr,
      /::warning::Checked-in ruleset "Block stitch\/pr-assets branch creation and pushes"/
    );
    assert.match(warnOnlyMissing.stderr, /::warning::Checked-in ruleset "Protect main branch with required CI checks"/);
    assert.match(warnOnlyMissing.stdout, /Drift detected \(2 missing, 0 inactive, 0 drifted\)/);

    scenario = "drifted";
    const strictDrifted = await runAsync(["--check-ruleset-drift"]);
    assert.equal(strictDrifted.status, 1);
    assert.match(strictDrifted.stdout, /Drift detected \(0 missing, 0 inactive, 2 drifted\)/);
    assert.match(
      strictDrifted.stderr,
      /::error::Checked-in ruleset "Block stitch\/pr-assets branch creation and pushes".*drifted live configuration \(rules\).*gh api --method PUT repos\/StripedLens\/farwarn\/rulesets\/30581897 --input \.github\/rulesets\/block-pr-assets\.json/
    );
    assert.match(
      strictDrifted.stderr,
      /::error::Checked-in ruleset "Protect main branch with required CI checks".*drifted live configuration \(rules\).*gh api --method PUT repos\/StripedLens\/farwarn\/rulesets\/30581900 --input \.github\/rulesets\/protect-main\.json/
    );

    scenario = "active";
    const activeResult = await runAsync(["--check-ruleset-drift"]);
    assert.equal(activeResult.status, 0, `${activeResult.stdout}\n${activeResult.stderr}`);
    assert.match(activeResult.stdout, /Passed \(2\/2 checked-in rulesets active\)/);

    scenario = "forbidden";
    const forbiddenResult = await runAsync(["--check-ruleset-drift"]);
    assert.equal(forbiddenResult.status, 1);
    assert.match(forbiddenResult.stderr, /HTTP 403/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("check-client-version.mjs: passes on repository HEAD and parses valid pubspec/update_service metadata", () => {
  const result = runNodeScript(CHECK_CLIENT_VERSION_SCRIPT, REPO_ROOT);
  assert.equal(result.status, 0, `Expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /Client version parity passed/);

  const parsed = parsePubspecVersion("name: region_alerts_client\nversion: 2.0.3+4 # release\n");
  assert.deepEqual(parsed, { raw: "2.0.3+4", version: "2.0.3", build: 4, tag: "v2.0.3" });

  const fallback = parseUpdateServiceFallback(
    "static const String currentVersion = String.fromEnvironment('APP_VERSION', defaultValue: '2.0.3');\n" +
      "static const int currentBuildNumber = int.fromEnvironment('APP_BUILD', defaultValue: 4);\n"
  );
  assert.deepEqual(fallback, { version: "2.0.3", build: 4 });
});

test("check-client-version.mjs: rejects malformed pubspec.yaml, version/build drift, and ignores independent version.json", () => {
  const tmpDir = createTempDir("nws-client-version-");
  try {
    writeFile(tmpDir, "version.json", JSON.stringify({ version: "9.999" }));
    writeFile(tmpDir, "client/pubspec.yaml", "name: region_alerts_client\nversion: 2.1.0+7\n");
    writeFile(
      tmpDir,
      "client/lib/services/update_service.dart",
      "class UpdateService {\n" +
        "  static const String currentVersion = String.fromEnvironment('APP_VERSION', defaultValue: '2.1.0');\n" +
        "  static const int currentBuildNumber = int.fromEnvironment('APP_BUILD', defaultValue: 7);\n" +
        "}\n"
    );

    const cleanResult = checkClientVersionParity(tmpDir);
    assert.equal(cleanResult.ok, true, `Expected parity pass despite different version.json: ${cleanResult.errors}`);

    // Drift in APP_VERSION and APP_BUILD
    writeFile(
      tmpDir,
      "client/lib/services/update_service.dart",
      "class UpdateService {\n" +
        "  static const String currentVersion = String.fromEnvironment('APP_VERSION', defaultValue: '2.0.9');\n" +
        "  static const int currentBuildNumber = int.fromEnvironment('APP_BUILD', defaultValue: 6);\n" +
        "}\n"
    );
    const driftResult = runNodeScript(CHECK_CLIENT_VERSION_SCRIPT, tmpDir);
    assert.equal(driftResult.status, 1);
    assert.match(driftResult.stderr, /Version drift/);
    assert.match(driftResult.stderr, /Build number drift/);

    // Invalid pubspec syntax (missing +build or zero build)
    assert.throws(() => parsePubspecVersion("version: 2.1.0\n"), /invalid version/i);
    assert.throws(() => parsePubspecVersion("version: 2.1+3\n"), /invalid version/i);
    assert.throws(() => parsePubspecVersion("version: 2.1.0+0\n"), /positive integer/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("check-client-version.mjs: detects drift in client/README.md build examples and UpdateService fallback notes", () => {
  const tmpDir = createTempDir("nws-client-readme-version-");
  try {
    writeFile(tmpDir, "client/pubspec.yaml", "name: region_alerts_client\nversion: 2.140.0+12\n");
    writeFile(
      tmpDir,
      "client/lib/services/update_service.dart",
      "class UpdateService {\n" +
        "  static const String currentVersion = String.fromEnvironment('APP_VERSION', defaultValue: '2.140.0');\n" +
        "  static const int currentBuildNumber = int.fromEnvironment('APP_BUILD', defaultValue: 12);\n" +
        "}\n"
    );

    const matchingReadme =
      "flutter build apk --release \\\n" +
      '  --build-name="2.140.0" \\\n' +
      '  --build-number="12" \\\n' +
      '  --dart-define="APP_VERSION=2.140.0" \\\n' +
      '  --dart-define="APP_BUILD=12"\n' +
      "defaulting to `2.140.0` and `12` in `client/lib/services/update_service.dart`\n";

    writeFile(tmpDir, "client/README.md", matchingReadme);
    const parsedReadme = parseClientReadmeVersions(matchingReadme);
    assert.deepEqual(parsedReadme, {
      buildName: "2.140.0",
      buildNumber: 12,
      dartDefineVersion: "2.140.0",
      dartDefineBuild: 12,
      fallbackVersion: "2.140.0",
      fallbackBuild: 12
    });

    const cleanResult = checkClientVersionParity(tmpDir);
    assert.equal(cleanResult.ok, true, `Expected parity pass, got: ${cleanResult.errors.join("; ")}`);

    // Introduce drift in client/README.md build flags and fallback note
    writeFile(
      tmpDir,
      "client/README.md",
      "flutter build apk --release \\\n" +
        '  --build-name="2.125.0" \\\n' +
        '  --build-number="3" \\\n' +
        '  --dart-define="APP_VERSION=2.125.0" \\\n' +
        '  --dart-define="APP_BUILD=3"\n' +
        "defaulting to `2.0.2` and `3` in `client/lib/services/update_service.dart`\n"
    );
    const driftResult = runNodeScript(CHECK_CLIENT_VERSION_SCRIPT, tmpDir);
    assert.equal(driftResult.status, 1, "Expected exit 1 on client/README.md version drift");
    assert.match(driftResult.stderr, /--build-name/);
    assert.match(driftResult.stderr, /--build-number/);
    assert.match(driftResult.stderr, /--dart-define APP_VERSION/);
    assert.match(driftResult.stderr, /--dart-define APP_BUILD/);
    assert.match(driftResult.stderr, /README fallback version drift/);
    assert.match(driftResult.stderr, /README fallback build number drift/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("bump-version.mjs: --set-version updates client/README.md and docs/OPERATIONS_AND_DEPLOYMENT.md and passes check-client-version.mjs", () => {
  const tmpDir = createTempDir("nws-bump-version-docs-");
  try {
    writeFile(tmpDir, "version.json", `${JSON.stringify({ version: "2.131", initial: false }, null, 2)}\n`);
    writeFile(tmpDir, "client/pubspec.yaml", "name: region_alerts_client\nversion: 2.131.0+11\n");
    writeFile(
      tmpDir,
      "client/lib/services/update_service.dart",
      "class UpdateService {\n" +
        "  static const String currentVersion = String.fromEnvironment('APP_VERSION', defaultValue: '2.131.0');\n" +
        "  static const int currentBuildNumber = int.fromEnvironment('APP_BUILD', defaultValue: 11);\n" +
        "}\n"
    );
    writeFile(tmpDir, "client/README.md", fs.readFileSync(path.join(REPO_ROOT, "client", "README.md"), "utf8"));
    writeFile(
      tmpDir,
      "docs/OPERATIONS_AND_DEPLOYMENT.md",
      fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8")
    );
    writeFile(tmpDir, "scripts/sync-ui.mjs", "process.exit(0);\n");

    const bumpResult = runNodeScript(BUMP_VERSION_SCRIPT, tmpDir, process.env, ["--set-version", "2.145"]);
    assert.equal(
      bumpResult.status,
      0,
      `Expected bump-version.mjs exit 0, got ${bumpResult.status}\n${bumpResult.stdout}\n${bumpResult.stderr}`
    );

    const updatedVersion = JSON.parse(fs.readFileSync(path.join(tmpDir, "version.json"), "utf8"));
    assert.equal(updatedVersion.version, "2.145");

    const updatedReadme = fs.readFileSync(path.join(tmpDir, "client", "README.md"), "utf8");
    assert.match(updatedReadme, /--build-name="2\.145\.0"/);
    assert.match(updatedReadme, /--build-number="12"/);
    assert.match(updatedReadme, /--dart-define="APP_VERSION=2\.145\.0"/);
    assert.match(updatedReadme, /--dart-define="APP_BUILD=12"/);
    assert.match(updatedReadme, /defaulting to `2\.145\.0` and `12` in `client\/lib\/services\/update_service\.dart`/);

    const updatedOpsDoc = fs.readFileSync(path.join(tmpDir, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
    assert.match(updatedOpsDoc, /\|\s*\[`version\.json`\]\(\.\.\/version\.json\)\s*\|\s*`2\.145`\s*\|/);
    assert.match(
      updatedOpsDoc,
      /\|\s*\[`client\/pubspec\.yaml`\]\(\.\.\/client\/pubspec\.yaml\)\s*\|\s*`2\.145\.0\+12`\s*\|/
    );
    assert.ok(updatedOpsDoc.includes("`2.145` becomes `2.145.0+N`"));
    assert.match(updatedOpsDoc, /\|\s*\[`mcp\/server\.mjs`\]\(\.\.\/mcp\/server\.mjs\)\s*\|\s*`2\.145`/);
    assert.ok(updatedOpsDoc.includes("returning `2.145`, with fallback `0.0.0`"));

    const parityResult = checkClientVersionParity(tmpDir);
    assert.equal(
      parityResult.ok,
      true,
      `Expected checkClientVersionParity pass, got: ${parityResult.errors.join("; ")}`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("verify.mjs: fails with exit 1 when check-client-version.mjs fails", () => {
  const tmpDir = createVerifyFixture({
    clientVersionCheckCode: "console.error('client version mismatch'); process.exit(1);\n"
  });
  try {
    const result = runNodeScript(VERIFY_SCRIPT, tmpDir, { ...process.env, PATH: path.dirname(process.execPath) });
    assert.equal(result.status, 1, `Expected exit 1, got ${result.status}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /Verification failed/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("CI/Workflow guardrails: release-android-apk.yml is tag-gated, reads pubspec.yaml, and defaults workflow_dispatch to draft", () => {
  const workflowPath = path.join(REPO_ROOT, ".github", "workflows", "release-android-apk.yml");
  const workflow = fs.readFileSync(workflowPath, "utf8");

  assert.doesNotMatch(
    workflow,
    /^\s*branches:\s*\[?\s*main\s*\]?/m,
    "release-android-apk.yml must not push-trigger on main"
  );
  assert.match(
    workflow,
    /push:\s*\r?\n\s+tags:\s*\r?\n\s+-\s*["']?v\*\.\*\.\*["']?/,
    "must trigger on v*.*.* SemVer tags"
  );
  assert.match(workflow, /workflow_dispatch:\s*\r?\n\s+inputs:/, "workflow_dispatch must declare inputs");
  assert.match(
    workflow,
    /draft:\s*\r?\n[\s\S]*?type:\s*boolean[\s\S]*?default:\s*true/,
    "draft input must default to true"
  );
  assert.match(
    workflow,
    /prerelease:\s*\r?\n[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/,
    "prerelease input must default to false"
  );
  assert.doesNotMatch(workflow, /GITHUB_RUN_NUMBER/, "must not compute versions from GITHUB_RUN_NUMBER");
  assert.match(
    workflow,
    /GITHUB_REF_NAME:\s*\$\{\{\s*github\.ref_name\s*\}\}/,
    "must pass github.ref_name for tag validation"
  );
  assert.match(
    workflow,
    /permissions:\s*\r?\n\s+contents:\s*read/,
    "workflow-level permissions must remain contents: read"
  );
  assert.match(workflow, /--build-name="\$\{APP_VERSION\}"/, "must pass APP_VERSION to --build-name");
  assert.match(workflow, /--build-number="\$\{APP_BUILD\}"/, "must pass APP_BUILD to --build-number");
  assert.match(workflow, /--dart-define="APP_VERSION=\$\{APP_VERSION\}"/, "must pass APP_VERSION dart-define");
  assert.match(workflow, /--dart-define="APP_BUILD=\$\{APP_BUILD\}"/, "must pass APP_BUILD dart-define");
  assert.match(
    workflow,
    /draft:\s*\$\{\{\s*github\.event_name == 'workflow_dispatch' && inputs\.draft != false\s*\}\}/,
    "action-gh-release must pass draft flag for workflow_dispatch"
  );
  assert.match(
    workflow,
    /prerelease:\s*\$\{\{\s*github\.event_name == 'workflow_dispatch' && inputs\.prerelease == true\s*\}\}/,
    "action-gh-release must pass prerelease flag for workflow_dispatch"
  );
  assert.match(workflow, /^\s*run:\s*flutter analyze\s*$/m, "must preserve strict flutter analyze");
  assert.match(workflow, /^\s*run:\s*flutter test\s*$/m, "must preserve flutter test");
  assert.match(workflow, /actions\/attest-build-provenance@/, "must preserve build provenance attestation");
});

test("CI/Workflow guardrails: release-android-apk.yml verify job enforces Dart formatting and client version parity", () => {
  const workflowPath = path.join(REPO_ROOT, ".github", "workflows", "release-android-apk.yml");
  const workflow = fs.readFileSync(workflowPath, "utf8");
  const verifySectionMatch = workflow.match(/^\s{2}verify:\r?\n([\s\S]*?)^\s{2}build-and-sign:/m);
  assert.ok(verifySectionMatch, "release-android-apk.yml must define a verify job before build-and-sign");
  const verifyJob = verifySectionMatch[1];

  assert.match(
    verifyJob,
    /uses:\s*actions\/setup-node@[0-9a-f]{40}\b[\s\S]*?node-version-file:\s*["']\.node-version["']/,
    "verify job must use .node-version with a SHA-pinned actions/setup-node"
  );
  assert.doesNotMatch(
    verifyJob,
    /cache:\s*["']?npm["']?/,
    "verify job should not enable npm caching for zero-dependency check-client-version.mjs"
  );
  assert.match(
    verifyJob,
    /working-directory:\s*\.\s*\r?\n\s*run:\s*node scripts\/check-client-version\.mjs\s*$/m,
    "verify job must run node scripts/check-client-version.mjs from repository root (working-directory: .)"
  );
  assert.match(
    verifyJob,
    /^\s*run:\s*dart format --output=none --set-exit-if-changed lib test\s*$/m,
    "verify job must run dart format --output=none --set-exit-if-changed lib test"
  );
});

test("CI/Workflow guardrails: ci.yml docker-build uses SHA-pinned Buildx actions with GHA layer caching", () => {
  const ciPath = path.join(REPO_ROOT, ".github", "workflows", "ci.yml");
  const ci = fs.readFileSync(ciPath, "utf8");

  const dockerJobMatch = ci.match(/(?:^|\r?\n) {2}docker-build:\r?\n([\s\S]*?)(?=\r?\n {2}[a-zA-Z0-9_-]+:\r?\n|$)/);
  assert.ok(dockerJobMatch, "ci.yml must define a docker-build job");
  const dockerJob = dockerJobMatch[0];

  assert.match(dockerJob, /^\s+timeout-minutes:\s*10\s*$/m, "docker-build must preserve timeout-minutes: 10");

  const usesMatches = [...dockerJob.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1]);
  assert.ok(usesMatches.length >= 3, "docker-build must use checkout, setup-buildx-action, and build-push-action");
  for (const actionRef of usesMatches) {
    assert.match(actionRef, /@[0-9a-f]{40}$/, `Action "${actionRef}" must be pinned to a full 40-char commit SHA`);
  }

  const setupBuildxIndex = usesMatches.findIndex((ref) => ref.startsWith("docker/setup-buildx-action@"));
  const buildPushIndex = usesMatches.findIndex((ref) => ref.startsWith("docker/build-push-action@"));
  assert.ok(setupBuildxIndex !== -1, "docker-build must use docker/setup-buildx-action");
  assert.ok(buildPushIndex !== -1, "docker-build must use docker/build-push-action");
  assert.ok(setupBuildxIndex < buildPushIndex, "docker/setup-buildx-action must run before docker/build-push-action");

  assert.match(dockerJob, /^\s+context:\s*\.\s*$/m, "build-push-action must set context: .");
  assert.match(dockerJob, /^\s+load:\s*true\s*$/m, "build-push-action must set load: true for local smoke test");
  assert.match(
    dockerJob,
    /^\s+tags:\s*nws-mission-control-alerts:ci\s*$/m,
    "build-push-action must tag nws-mission-control-alerts:ci"
  );
  assert.match(dockerJob, /^\s+cache-from:\s*type=gha\s*$/m, "build-push-action must set cache-from: type=gha");
  assert.match(
    dockerJob,
    /^\s+cache-to:\s*\$\{\{\s*github\.event_name == 'push' && github\.ref == 'refs\/heads\/main' && 'type=gha,mode=max' \|\| ''\s*\}\}\s*$/m,
    "build-push-action must gate cache-to: type=gha,mode=max to pushes on main"
  );
  assert.match(
    dockerJob,
    /docker run -d --name farwarn-smoke -p 8787:8787 nws-mission-control-alerts:ci/,
    "docker-build must preserve the container smoke test"
  );
  assert.match(dockerJob, /http:\/\/127\.0\.0\.1:8787\/api\/health/, "docker-build must preserve /api/health check");
});
