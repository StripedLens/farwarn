// server/tests/standalone-config.test.js
// Tests for standalone .env loading precedence, empty ADMIN_API_KEY warning,
// Docker Compose parameterization, Wrangler template hygiene, and setup.mjs route cleanup.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import {
  DEFAULT_MAX_REQUEST_BODY_BYTES,
  isCompressibleContentType,
  loadStandaloneEnv,
  MIN_COMPRESS_BYTES,
  negotiateContentEncoding,
  parseDotEnvContent,
  resolveMaxRequestBodyBytes,
  startStandaloneServer
} from "../src/standalone.js";
import {
  bootstrapWranglerConfig,
  updateWranglerConfig,
  needsKvProvisioning,
  applyKvNamespaceId
} from "../../scripts/setup.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function waitForListening(server) {
  if (server.listening) return;
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
}

async function closeServer(handle) {
  if (!handle) return;
  handle.cronScheduler?.stop();
  process.removeListener("SIGINT", handle.shutdown);
  process.removeListener("SIGTERM", handle.shutdown);
  if (handle.server?.listening) {
    await new Promise((resolve) => handle.server.close(resolve));
  }
  try {
    handle.sqliteDb?.close();
  } catch {
    // Ignore already-closed database errors
  }
}

test("Standalone .env loader: parseDotEnvContent handles comments, blank lines, and embedded '=' or '#'", () => {
  const parsed = parseDotEnvContent(
    [
      "# Comment line",
      "",
      "ADMIN_API_KEY=secret=with=equals#andhash",
      "  PORT = 9090  ",
      "INVALID_LINE_WITHOUT_EQUALS",
      "=empty_key_ignored",
      "HOST=127.0.0.1"
    ].join("\n")
  );

  assert.deepEqual(parsed, {
    ADMIN_API_KEY: "secret=with=equals#andhash",
    PORT: "9090",
    HOST: "127.0.0.1"
  });
});

test("Standalone .env loader: loadStandaloneEnv enforces env-over-file precedence and tolerates missing .env", () => {
  const tmpDir = makeTempDir("standalone-env-");
  try {
    const missingPath = path.join(tmpDir, "missing.env");
    const fromMissing = loadStandaloneEnv({
      envFilePath: missingPath,
      baseEnv: { PORT: "8888", UNDEF_KEY: undefined }
    });
    assert.equal(fromMissing.PORT, "8888");
    assert.equal("UNDEF_KEY" in fromMissing, false);

    const envPath = path.join(tmpDir, ".env");
    fs.writeFileSync(
      envPath,
      "ADMIN_API_KEY=from_dotenv_key\nPORT=9001\nHOST=127.0.0.1\nCRON_INTERVAL_MS=60000\n",
      "utf-8"
    );

    const merged = loadStandaloneEnv({
      envFilePath: envPath,
      baseEnv: {
        ADMIN_API_KEY: "from_process_env_key",
        PORT: undefined
      }
    });

    assert.equal(merged.ADMIN_API_KEY, "from_process_env_key", "process env must override .env");
    assert.equal(merged.PORT, "9001", "undefined process env key must fall back to .env");
    assert.equal(merged.HOST, "127.0.0.1");
    assert.equal(merged.CRON_INTERVAL_MS, "60000");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Standalone server: loads ADMIN_API_KEY from .env and enforces X-Admin-Key without shell exports", async () => {
  const tmpDir = makeTempDir("standalone-srv-auth-");
  const envPath = path.join(tmpDir, ".env");
  const dataDir = path.join(tmpDir, "data");
  fs.writeFileSync(envPath, "ADMIN_API_KEY=dotenv_master_secret_123456\n", "utf-8");

  let handle;
  const warnings = [];
  const origWarn = console.warn;
  const origLog = console.log;
  console.warn = (...args) => warnings.push(args.join(" "));
  console.log = () => {};

  try {
    handle = await startStandaloneServer({
      envFilePath: envPath,
      baseEnv: {
        PORT: "0",
        HOST: "127.0.0.1",
        DATA_DIR: dataDir,
        SQLITE_PATH: path.join(dataDir, "test.db")
      },
      startCron: false
    });
    await waitForListening(handle.server);

    assert.equal(
      warnings.some((w) => w.includes("[AUTH WARNING]") && w.includes("ADMIN_API_KEY")),
      false,
      "Should not log empty ADMIN_API_KEY warning when .env provides ADMIN_API_KEY"
    );

    const { port } = handle.server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const unauthRes = await fetch(`${baseUrl}/api/config`);
    assert.equal(unauthRes.status, 401, "Admin endpoint must reject missing X-Admin-Key");

    const wrongKeyRes = await fetch(`${baseUrl}/api/config`, {
      headers: { "X-Admin-Key": "wrong_key" }
    });
    assert.equal(wrongKeyRes.status, 401, "Admin endpoint must reject wrong X-Admin-Key");

    const authRes = await fetch(`${baseUrl}/api/config`, {
      headers: { "X-Admin-Key": "dotenv_master_secret_123456" }
    });
    assert.equal(authRes.status, 200, "Admin endpoint must accept X-Admin-Key loaded from .env");
  } finally {
    console.warn = origWarn;
    console.log = origLog;
    await closeServer(handle);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Standalone server: starts cleanly without .env and logs startup warning when ADMIN_API_KEY is empty", async () => {
  const tmpDir = makeTempDir("standalone-srv-warn-");
  const dataDir = path.join(tmpDir, "data");

  let handle;
  const warnings = [];
  const origWarn = console.warn;
  const origLog = console.log;
  console.warn = (...args) => warnings.push(args.join(" "));
  console.log = () => {};

  try {
    handle = await startStandaloneServer({
      envFilePath: path.join(tmpDir, "nonexistent.env"),
      baseEnv: {
        PORT: "0",
        HOST: "127.0.0.1",
        DATA_DIR: dataDir,
        SQLITE_PATH: path.join(dataDir, "test.db")
      },
      startCron: false
    });
    await waitForListening(handle.server);

    assert.equal(handle.env.ADMIN_API_KEY, "");
    assert.ok(
      warnings.some((w) => w.includes("[AUTH WARNING]") && w.includes("ADMIN_API_KEY")),
      `Expected startup warning about empty ADMIN_API_KEY, got: ${warnings.join(" | ")}`
    );
  } finally {
    console.warn = origWarn;
    console.log = origLog;
    await closeServer(handle);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Docker Compose: parameterizes PORT, HOST, and CRON_INTERVAL_MS with default fallbacks", () => {
  const composeContent = fs.readFileSync(path.join(REPO_ROOT, "docker-compose.yml"), "utf-8");

  assert.match(composeContent, /-\s*PORT=\$\{PORT:-8787\}/);
  assert.match(composeContent, /-\s*HOST=\$\{HOST:-0\.0\.0\.0\}/);
  assert.match(composeContent, /-\s*CRON_INTERVAL_MS=\$\{CRON_INTERVAL_MS:-300000\}/);
  assert.doesNotMatch(composeContent, /-\s*PORT=8787\s*$/m);
  assert.doesNotMatch(composeContent, /-\s*HOST=0\.0\.0\.0\s*$/m);
  assert.doesNotMatch(composeContent, /-\s*CRON_INTERVAL_MS=300000\s*$/m);
});

const ALLOWED_PLACEHOLDER_DOMAINS = new Set([
  "yourdomain.com",
  "example.com",
  "example.org",
  "example.net",
  "alerts.local"
]);

function isAllowedPlaceholderHost(hostname) {
  const normalized = String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "");
  if (!normalized) return false;
  if (ALLOWED_PLACEHOLDER_DOMAINS.has(normalized)) return true;
  for (const domain of ALLOWED_PLACEHOLDER_DOMAINS) {
    if (normalized.endsWith(`.${domain}`)) return true;
  }
  return false;
}

function assertCleanWranglerTemplate(relPath, content) {
  assert.ok(content.includes("HAZARD_KV_ID_PLACEHOLDER"), `${relPath} must use HAZARD_KV_ID_PLACEHOLDER`);
  assert.doesNotMatch(
    content,
    /\bid\s*=\s*"[0-9a-f]{32}"/i,
    `${relPath} must not contain a hardcoded 32-character hex KV namespace ID`
  );
  const emails = content.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  for (const email of emails) {
    const domain = email.split("@")[1].toLowerCase();
    assert.ok(isAllowedPlaceholderHost(domain), `${relPath} must only use placeholder email domains, found "${email}"`);
  }
  const urls = content.match(/https?:\/\/[^\s"'`)>,;]+/gi) || [];
  for (const rawUrl of urls) {
    const host = new URL(rawUrl).hostname.toLowerCase();
    assert.ok(
      isAllowedPlaceholderHost(host),
      `${relPath} must only use allowlisted placeholder URL hosts, found "${rawUrl}"`
    );
  }
  assert.doesNotMatch(content, /\bpattern\s*=\s*"[^"]+"/i, `${relPath} must omit custom route patterns`);
  assert.equal(content.includes("[[routes]]"), false, `${relPath} must omit [[routes]] block`);
  assert.equal(needsKvProvisioning(content), true, `${relPath} must trigger KV provisioning on fresh clone`);
}

test("Wrangler config template: server/wrangler.example.toml ships clean placeholder values without maintainer email, KV ID, or routes", () => {
  const relPath = "server/wrangler.example.toml";
  const content = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf-8");
  assertCleanWranglerTemplate(relPath, content);

  const gitignoreContent = fs.readFileSync(path.join(REPO_ROOT, ".gitignore"), "utf-8");
  assert.match(gitignoreContent, /^server\/wrangler\.toml\s*$/m, ".gitignore must ignore server/wrangler.toml");
  if (fs.existsSync(path.join(REPO_ROOT, ".git"))) {
    const tracked = execFileSync("git", ["ls-files", "--", "server/wrangler.toml"], {
      cwd: REPO_ROOT,
      encoding: "utf-8"
    }).trim();
    assert.equal(tracked, "", "server/wrangler.toml must not be tracked in git");
  }
});

test("Docker build context: root .dockerignore uses default-deny allowlist and blocks secrets/artifacts", () => {
  const dockerignorePath = path.join(REPO_ROOT, ".dockerignore");
  assert.equal(fs.existsSync(dockerignorePath), true, ".dockerignore must exist at repository root");

  const rules = fs
    .readFileSync(dockerignorePath, "utf-8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  assert.equal(rules[0], "*", ".dockerignore must start with '*' default-deny rule");

  const requiredAllowlist = [
    "!package.json",
    "!package-lock.json",
    "!server/package.json",
    "!server/src/",
    "!web/index.html",
    "!web/style.css",
    "!web/pipeline_explorer.html",
    "!web/app.js",
    "!web/src/",
    "!web/public/",
    "!shared/design-tokens.json",
    "!scripts/sync-ui.mjs",
    "!scripts/generate-tokens.mjs",
    "!scripts/build-ui.mjs",
    "!scripts/backup-sqlite.mjs"
  ];

  let lastAllowlistIndex = -1;
  for (const entry of requiredAllowlist) {
    const idx = rules.indexOf(entry);
    assert.notEqual(idx, -1, `.dockerignore must allowlist required Dockerfile input: ${entry}`);
    if (idx > lastAllowlistIndex) lastAllowlistIndex = idx;
  }

  // Also ensure any trailing allowlist rules (e.g., !server/src/**) precede defense-in-depth exclusions
  for (let i = 0; i < rules.length; i++) {
    if (rules[i].startsWith("!") && i > lastAllowlistIndex) {
      lastAllowlistIndex = i;
    }
  }

  const requiredTrailingExclusions = [
    "**/.env",
    "**/.env.*",
    "**/.dev.vars",
    "**/.dev.vars.*",
    "**/*.tmp",
    "**/*.map",
    "**/*.db",
    "**/*.sqlite*",
    "**/*.key",
    "**/*.pem",
    "**/.DS_Store"
  ];

  for (const pattern of requiredTrailingExclusions) {
    const idx = rules.indexOf(pattern);
    assert.notEqual(idx, -1, `.dockerignore must exclude secret/artifact pattern: ${pattern}`);
    assert.ok(idx > lastAllowlistIndex, `Defense-in-depth exclusion '${pattern}' must appear after allowlist rules`);
  }

  const forbiddenAllowlistPrefixes = [
    "!.git",
    "!client",
    "!docs",
    "!data",
    "!node_modules",
    "!server/tests",
    "!web/tests"
  ];
  for (const forbidden of forbiddenAllowlistPrefixes) {
    assert.equal(
      rules.some((rule) => rule === forbidden || rule.startsWith(`${forbidden}/`)),
      false,
      `.dockerignore must not allowlist excluded path: ${forbidden}`
    );
  }
});

function stripJsComments(source) {
  return source.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
    (match) => (match.startsWith("/") ? "" : match)
  );
}

function extractRelativeImportSpecifiers(source) {
  const cleaned = stripJsComments(source);
  const specifiers = new Set();
  const patterns = [
    /\b(?:import|export)\s+[^;"']*?\bfrom\s+["'](\.\.?\/[^"']+)["']/g,
    /\bimport\s+["'](\.\.?\/[^"']+)["']/g,
    /\bimport\s*\(\s*["'](\.\.?\/[^"']+)["']\s*\)/g
  ];

  for (const pattern of patterns) {
    for (const match of cleaned.matchAll(pattern)) {
      specifiers.add(match[1]);
    }
  }

  return [...specifiers];
}

function isAllowlistedInDockerignore(relPath, allowlistEntries) {
  const normalized = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  for (const entry of allowlistEntries) {
    const pattern = entry.slice(1).replace(/\\/g, "/");
    if (pattern === normalized) return true;
    if (pattern.endsWith("/**")) {
      const prefix = pattern.slice(0, -3).replace(/\/+$/, "");
      if (normalized.startsWith(`${prefix}/`)) return true;
    }
  }
  return false;
}

test("Docker build context: every relative import in allowlisted scripts/*.mjs is also allowlisted in .dockerignore", () => {
  // Verify extractor handles static imports, side-effect imports, re-exports, and dynamic import()
  const sampleSpecifiers = extractRelativeImportSpecifiers(`
    // import { ignored } from "./commented-out.mjs";
    import { a } from "./alpha.mjs";
    import "./side-effect.mjs";
    export { b } from "../shared/beta.mjs";
    const dyn = await import("./dynamic.mjs");
    const parentDyn = await import('../other/gamma.mjs');
    import fs from "node:fs";
    import esbuild from "esbuild";
  `);
  assert.deepEqual(
    sampleSpecifiers.sort(),
    ["../other/gamma.mjs", "../shared/beta.mjs", "./alpha.mjs", "./dynamic.mjs", "./side-effect.mjs"].sort()
  );

  const dockerignorePath = path.join(REPO_ROOT, ".dockerignore");
  const rules = fs
    .readFileSync(dockerignorePath, "utf-8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  const allowlistEntries = rules.filter((rule) => rule.startsWith("!"));
  const allowlistedScripts = allowlistEntries
    .map((rule) => rule.slice(1))
    .filter((entry) => /^scripts\/.+\.mjs$/.test(entry));

  assert.ok(allowlistedScripts.length > 0, "Expected at least one allowlisted scripts/*.mjs entry in .dockerignore");

  const visited = new Set();
  const queue = [...allowlistedScripts];

  while (queue.length > 0) {
    const scriptRelPath = queue.shift();
    if (visited.has(scriptRelPath)) continue;
    visited.add(scriptRelPath);

    const scriptAbsPath = path.join(REPO_ROOT, scriptRelPath);
    assert.equal(fs.existsSync(scriptAbsPath), true, `Allowlisted script must exist on disk: ${scriptRelPath}`);

    const source = fs.readFileSync(scriptAbsPath, "utf-8");
    const relImports = extractRelativeImportSpecifiers(source);

    for (const specifier of relImports) {
      const targetRelPath = path.posix.normalize(path.posix.join(path.posix.dirname(scriptRelPath), specifier));
      const targetAbsPath = path.join(REPO_ROOT, targetRelPath);

      assert.equal(
        fs.existsSync(targetAbsPath),
        true,
        `Relative import '${specifier}' in ${scriptRelPath} resolved to missing file: ${targetRelPath}`
      );
      assert.equal(
        isAllowlistedInDockerignore(targetRelPath, allowlistEntries),
        true,
        `Relative import '${specifier}' in ${scriptRelPath} resolves to '${targetRelPath}', which must be allowlisted in .dockerignore`
      );

      if (/\.(?:mjs|js)$/.test(targetRelPath)) {
        queue.push(targetRelPath);
      }
    }
  }
});

test("Wrangler config templates: ship clean placeholder values without maintainer email, KV ID, or routes", () => {
  for (const relPath of ["server/wrangler.example.toml"]) {
    const content = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf-8");
    assertCleanWranglerTemplate(relPath, content);
  }
});

test("scripts/setup.mjs: bootstraps missing wrangler.toml, triggers KV provisioning, and cleans [[routes]] when custom domain is blank", () => {
  const tmpDir = makeTempDir("wrangler-setup-");
  try {
    const templatePath = path.join(REPO_ROOT, "server", "wrangler.example.toml");
    const targetPath = path.join(tmpDir, "wrangler.toml");

    // 1. Bootstraps missing wrangler.toml from template
    assert.equal(bootstrapWranglerConfig(targetPath, templatePath), true);
    assert.equal(fs.existsSync(targetPath), true);
    assert.equal(
      bootstrapWranglerConfig(targetPath, templatePath),
      false,
      "Should not overwrite existing wrangler.toml"
    );

    const initialContent = fs.readFileSync(targetPath, "utf-8");
    assert.equal(needsKvProvisioning(initialContent), true);

    // 2. Provisioning KV ID satisfies needsKvProvisioning
    const kvId = "0123456789abcdef0123456789abcdef";
    const boundContent = applyKvNamespaceId(initialContent, kvId);
    assert.equal(needsKvProvisioning(boundContent), false);
    assert.ok(boundContent.includes(`id = "${kvId}"`));

    // 3. Adding a custom domain writes normalized [[routes]]
    const withDomain = updateWranglerConfig(boundContent, {
      nwsEmail: "ops@example.org",
      customDomain: "https://alerts.example.org/"
    });
    assert.ok(withDomain.includes('NWS_CONTACT_EMAIL = "ops@example.org"'));
    assert.ok(withDomain.includes('NWS_USER_AGENT = "(RegionAlertsMissionControl/2.0, ops@example.org)"'));
    assert.ok(withDomain.includes('[[routes]]\npattern = "alerts.example.org"\ncustom_domain = true'));

    // 4. Blank custom domain strips pre-existing [[routes]]
    const legacyWithCustomRoute = `${boundContent}\n[[routes]]\npattern = "legacy.example.org"\ncustom_domain = true\n`;
    const withoutDomain = updateWranglerConfig(legacyWithCustomRoute, {
      nwsEmail: "ops@example.org",
      customDomain: ""
    });
    assert.equal(withoutDomain.includes("[[routes]]"), false, "Blank custom domain must remove [[routes]] block");
    assert.equal(withoutDomain.includes("legacy.example.org"), false, "Blank custom domain must remove legacy route");
    assert.ok(withoutDomain.includes('crons = ["*/5 * * * *"]'), "Other sections must remain intact");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Setup docs: docs/SYSTEM_SPECIFICATION.md uses real repository clone URL", () => {
  const specContent = fs.readFileSync(path.join(REPO_ROOT, "docs", "SYSTEM_SPECIFICATION.md"), "utf-8");
  assert.equal(
    specContent.includes("your-org/region-alerts-worker"),
    false,
    "docs/SYSTEM_SPECIFICATION.md must not contain placeholder clone URL your-org/region-alerts-worker"
  );
  assert.equal(
    specContent.includes("theamazingaustin/NWS-Mission-Control-Alerts"),
    false,
    "docs/SYSTEM_SPECIFICATION.md must not contain legacy repository slug theamazingaustin/NWS-Mission-Control-Alerts"
  );
  assert.ok(
    specContent.includes("https://github.com/StripedLens/farwarn.git"),
    "docs/SYSTEM_SPECIFICATION.md must include real repository clone URL"
  );
});

test("Standalone body limit resolver: resolveMaxRequestBodyBytes parses valid values and falls back safely", () => {
  assert.equal(DEFAULT_MAX_REQUEST_BODY_BYTES, 1048576);
  assert.equal(resolveMaxRequestBodyBytes(undefined), 1048576);
  assert.equal(resolveMaxRequestBodyBytes(""), 1048576);
  assert.equal(resolveMaxRequestBodyBytes("   "), 1048576);
  assert.equal(resolveMaxRequestBodyBytes("0"), 1048576);
  assert.equal(resolveMaxRequestBodyBytes("-512"), 1048576);
  assert.equal(resolveMaxRequestBodyBytes("not-a-number"), 1048576);
  assert.equal(resolveMaxRequestBodyBytes(0.5), 1048576);
  assert.equal(resolveMaxRequestBodyBytes(Infinity), 1048576);
  assert.equal(resolveMaxRequestBodyBytes("2048"), 2048);
  assert.equal(resolveMaxRequestBodyBytes(" 4096.9 "), 4096);
  assert.equal(resolveMaxRequestBodyBytes(8192), 8192);
  assert.equal(resolveMaxRequestBodyBytes("bad", 512), 512);
});

function sendRawHttpRequest({ port, method, path: reqPath, headers = {}, chunks = [], abortAfterFirstChunk = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const req = http.request({ hostname: "127.0.0.1", port, method, path: reqPath, headers }, (res) => {
      const resChunks = [];
      res.on("data", (c) => resChunks.push(c));
      res.on("end", () => {
        finish({
          statusCode: res.statusCode,
          body: Buffer.concat(resChunks).toString("utf-8"),
          aborted: false
        });
      });
      res.on("error", () => {
        finish({
          statusCode: res.statusCode,
          body: Buffer.concat(resChunks).toString("utf-8"),
          aborted: true
        });
      });
    });

    req.on("error", (err) => {
      finish({ statusCode: null, body: "", aborted: true, errorCode: err.code });
    });

    if (chunks.length === 0) {
      req.end();
      return;
    }

    let index = 0;
    const writeNext = () => {
      while (index < chunks.length) {
        if (req.destroyed || settled) return;
        const ok = req.write(chunks[index++]);
        if (abortAfterFirstChunk && index === 1) {
          setTimeout(() => req.destroy(), 10);
          return;
        }
        if (!ok) {
          req.once("drain", writeNext);
          return;
        }
      }
      if (!req.destroyed && !settled) {
        req.end();
      }
    };

    writeNext();
  });
}

test("Standalone server: enforces MAX_REQUEST_BODY_BYTES for fixed Content-Length and chunked bodies while allowing normal JSON and GET/HEAD", async () => {
  const tmpDir = makeTempDir("standalone-body-limit-");
  const dataDir = path.join(tmpDir, "data");
  const limitBytes = 1024;
  let handle;
  const origWarn = console.warn;
  const origLog = console.log;
  console.warn = () => {};
  console.log = () => {};

  try {
    handle = await startStandaloneServer({
      envFilePath: path.join(tmpDir, "nonexistent.env"),
      baseEnv: {
        PORT: "0",
        HOST: "127.0.0.1",
        DATA_DIR: dataDir,
        SQLITE_PATH: path.join(dataDir, "test.db"),
        ADMIN_API_KEY: "test_admin_key_123456",
        MAX_REQUEST_BODY_BYTES: String(limitBytes)
      },
      startCron: false
    });
    await waitForListening(handle.server);

    const { port } = handle.server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. GET and HEAD succeed without buffering
    const getRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(getRes.status, 200);
    const headRes = await fetch(`${baseUrl}/api/health`, { method: "HEAD" });
    assert.equal(headRes.status, 200);

    // 2. Normal JSON POST under limit succeeds
    const validPayload = JSON.stringify({ ping: "ok" });
    const validRes = await fetch(`${baseUrl}/api/health`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: validPayload
    });
    assert.equal(validRes.status, 200);

    // 3. Exact boundary payload (bytes === limitBytes) is accepted
    const exactBody = Buffer.alloc(limitBytes, "a");
    const exactRes = await sendRawHttpRequest({
      port,
      method: "POST",
      path: "/api/health",
      headers: { "Content-Length": String(exactBody.length), "Content-Type": "text/plain" },
      chunks: [exactBody]
    });
    assert.equal(exactRes.statusCode, 200);

    // 4. Oversized fixed Content-Length is rejected with HTTP 413 JSON before buffering
    const oversizedFixedBody = Buffer.alloc(limitBytes + 1, "b");
    const fixedRes = await sendRawHttpRequest({
      port,
      method: "POST",
      path: "/api/health",
      headers: { "Content-Length": String(oversizedFixedBody.length), "Content-Type": "application/json" },
      chunks: [oversizedFixedBody]
    });
    assert.equal(fixedRes.statusCode, 413);
    const fixedJson = JSON.parse(fixedRes.body);
    assert.equal(fixedJson.error, "payload_too_large");
    assert.equal(fixedJson.maxBytes, limitBytes);

    // 5. Oversized chunked body is rejected with HTTP 413 JSON (or early abort)
    const chunkedRes = await sendRawHttpRequest({
      port,
      method: "POST",
      path: "/api/health",
      headers: { "Transfer-Encoding": "chunked", "Content-Type": "application/json" },
      chunks: [Buffer.alloc(600, "c"), Buffer.alloc(600, "d"), Buffer.alloc(600, "e")]
    });
    assert.ok(
      chunkedRes.statusCode === 413 || chunkedRes.aborted,
      `Expected chunked request to return 413 or abort, got status=${chunkedRes.statusCode}`
    );
    if (chunkedRes.statusCode === 413) {
      const chunkedJson = JSON.parse(chunkedRes.body);
      assert.equal(chunkedJson.error, "payload_too_large");
      assert.equal(chunkedJson.maxBytes, limitBytes);
    }

    // 6. Client abort mid-upload does not crash the server; subsequent requests still succeed
    const abortedRes = await sendRawHttpRequest({
      port,
      method: "POST",
      path: "/api/health",
      headers: { "Content-Length": String(limitBytes), "Content-Type": "application/json" },
      chunks: [Buffer.alloc(256, "x"), Buffer.alloc(256, "y")],
      abortAfterFirstChunk: true
    });
    assert.equal(abortedRes.aborted, true);

    const afterAbortRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(afterAbortRes.status, 200);
  } finally {
    console.warn = origWarn;
    console.log = origLog;
    await closeServer(handle);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Standalone server: default 1 MiB limit rejects 12 MiB fixed and 12 MiB chunked POST /api/health", async () => {
  const tmpDir = makeTempDir("standalone-12mb-limit-");
  const dataDir = path.join(tmpDir, "data");
  let handle;
  const origWarn = console.warn;
  const origLog = console.log;
  console.warn = () => {};
  console.log = () => {};

  try {
    handle = await startStandaloneServer({
      envFilePath: path.join(tmpDir, "nonexistent.env"),
      baseEnv: {
        PORT: "0",
        HOST: "127.0.0.1",
        DATA_DIR: dataDir,
        SQLITE_PATH: path.join(dataDir, "test.db"),
        ADMIN_API_KEY: "test_admin_key_123456"
      },
      startCron: false
    });
    await waitForListening(handle.server);

    const { port } = handle.server.address();
    const totalBytes = 12 * 1024 * 1024;
    const chunkSize = 256 * 1024;
    const twelveMbChunks = Array.from({ length: totalBytes / chunkSize }, () => Buffer.alloc(chunkSize, "z"));

    const fixedRes = await sendRawHttpRequest({
      port,
      method: "POST",
      path: "/api/health",
      headers: { "Content-Length": String(totalBytes), "Content-Type": "application/json" },
      chunks: twelveMbChunks
    });
    const fixedRejected = fixedRes.statusCode === 413 || fixedRes.aborted;
    assert.equal(
      fixedRejected,
      true,
      `Expected 12 MiB fixed request to be rejected, got status=${fixedRes.statusCode}`
    );

    const chunkedRes = await sendRawHttpRequest({
      port,
      method: "POST",
      path: "/api/health",
      headers: { "Transfer-Encoding": "chunked", "Content-Type": "application/json" },
      chunks: twelveMbChunks
    });
    const chunkedRejected = chunkedRes.statusCode === 413 || chunkedRes.aborted;
    assert.equal(
      chunkedRejected,
      true,
      `Expected 12 MiB chunked request to be rejected, got status=${chunkedRes.statusCode}`
    );
  } finally {
    console.warn = origWarn;
    console.log = origLog;
    await closeServer(handle);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Standalone server: runScheduledIngestion() prunes expired TTL rows after prune interval elapses without restart", async () => {
  const tmpDir = makeTempDir("standalone-prune-");
  const dataDir = path.join(tmpDir, "data");
  let handle;
  const origWarn = console.warn;
  const origLog = console.log;
  const origError = console.error;
  const origFetch = globalThis.fetch;
  console.warn = () => {};
  console.log = () => {};
  console.error = () => {};
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ features: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  try {
    handle = await startStandaloneServer({
      envFilePath: path.join(tmpDir, "nonexistent.env"),
      baseEnv: {
        PORT: "0",
        HOST: "127.0.0.1",
        DATA_DIR: dataDir,
        SQLITE_PATH: path.join(dataDir, "test.db"),
        ADMIN_API_KEY: "test_admin_key_123456"
      },
      startCron: false
    });
    await waitForListening(handle.server);

    const storage = handle.env.HAZARD_STORAGE;
    const expiredTs = Math.floor(Date.now() / 1000) - 60;
    await storage.put("AUTH_FAIL:198.51.100.1", "3", { expiration: expiredTs });
    await storage.put("MOBILE_AUTH_CODE:expired-code", "{}", { expiration: expiredTs });
    await storage.put("DISPATCH_SNAPSHOT:expired-snap", "{}", { expiration: expiredTs });
    await storage.put("ALERT_RECORD:expired-alert", "{}", { expiration: expiredTs });
    await storage.put("ALERT_RECORD:active-alert", "{}", { expirationTtl: 3600 });

    const countExpired = () =>
      handle.sqliteDb
        .prepare("SELECT COUNT(*) AS cnt FROM kv_store WHERE expires_at IS NOT NULL AND expires_at <= ?")
        .get(Date.now()).cnt;

    assert.equal(countExpired(), 4);

    // Simulate prune interval having elapsed in a long-running standalone process
    storage.lastPruneAt = Date.now() - storage.pruneIntervalMs - 1000;
    await handle.runScheduledIngestion();

    assert.equal(countExpired(), 0);
    assert.equal(await storage.get("ALERT_RECORD:active-alert"), "{}");
  } finally {
    globalThis.fetch = origFetch;
    console.warn = origWarn;
    console.log = origLog;
    console.error = origError;
    await closeServer(handle);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Standalone compression helpers: negotiateContentEncoding and isCompressibleContentType follow RFC 9110", () => {
  assert.equal(MIN_COMPRESS_BYTES, 1024);

  // Content-Encoding negotiation
  assert.equal(negotiateContentEncoding(undefined), null);
  assert.equal(negotiateContentEncoding(""), null);
  assert.equal(negotiateContentEncoding("identity"), null);
  assert.equal(negotiateContentEncoding("deflate"), null);
  assert.equal(negotiateContentEncoding("gzip"), "gzip");
  assert.equal(negotiateContentEncoding("x-gzip"), "gzip");
  assert.equal(negotiateContentEncoding("br"), "br");
  assert.equal(negotiateContentEncoding("gzip, deflate, br"), "br");
  assert.equal(negotiateContentEncoding("br;q=0.5, gzip;q=0.9"), "gzip");
  assert.equal(negotiateContentEncoding("br;q=0, gzip;q=1.0"), "gzip");
  assert.equal(negotiateContentEncoding("br;q=0, gzip;q=0"), null);
  assert.equal(negotiateContentEncoding("*"), "br");
  assert.equal(negotiateContentEncoding("br;q=0, *"), "gzip");

  // Compressible content types
  assert.equal(isCompressibleContentType("application/json"), true);
  assert.equal(isCompressibleContentType("application/json; charset=utf-8"), true);
  assert.equal(isCompressibleContentType("text/html; charset=utf-8"), true);
  assert.equal(isCompressibleContentType("text/css; charset=utf-8"), true);
  assert.equal(isCompressibleContentType("application/javascript; charset=utf-8"), true);
  assert.equal(isCompressibleContentType("image/svg+xml"), true);
  assert.equal(isCompressibleContentType("application/problem+json"), true);
  assert.equal(isCompressibleContentType("font/woff2"), false);
  assert.equal(isCompressibleContentType("image/png"), false);
  assert.equal(isCompressibleContentType("application/octet-stream"), false);
  assert.equal(isCompressibleContentType(""), false);
  assert.equal(isCompressibleContentType(null), false);
});

function sendRawHttpBufferRequest({ port, method = "GET", path: reqPath, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port, method, path: reqPath, headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        });
      });
    });
    req.on("error", reject);
    req.end();
  });
}

test("Standalone server: negotiates gzip and br compression on GET /api/alerts, preserves 304 empty body, and skips binary/small/HEAD/204 responses", async () => {
  const tmpDir = makeTempDir("standalone-compression-");
  const dataDir = path.join(tmpDir, "data");
  let handle;
  const origWarn = console.warn;
  const origLog = console.log;
  console.warn = () => {};
  console.log = () => {};

  try {
    handle = await startStandaloneServer({
      envFilePath: path.join(tmpDir, "nonexistent.env"),
      baseEnv: {
        PORT: "0",
        HOST: "127.0.0.1",
        DATA_DIR: dataDir,
        SQLITE_PATH: path.join(dataDir, "test.db"),
        ADMIN_API_KEY: "test_admin_key_123456"
      },
      startCron: false
    });
    await waitForListening(handle.server);

    const ring = Array.from({ length: 32 }, (_, i) => {
      const angle = (i / 31) * Math.PI * 2;
      return [-97.5 + Math.cos(angle) * 0.2, 35.4 + Math.sin(angle) * 0.2];
    });
    ring[ring.length - 1] = ring[0];
    const futureExpiry = new Date(Date.now() + 3600_000).toISOString();
    const alerts = Array.from({ length: 100 }, (_, i) => ({
      id: `compress-alert-${i}`,
      event: "Tornado Warning",
      severity: "Extreme",
      headline: `Tornado Warning #${i} issued for Central Oklahoma County`,
      description:
        "A confirmed large and extremely dangerous tornado was located moving northeast at 35 mph. Take cover now.",
      instruction: "Move to an interior room on the lowest floor of a sturdy building.",
      expires: futureExpiry,
      affectedFacilityIds: [`fac-${i % 10}`],
      geometry: { type: "Polygon", coordinates: [ring] }
    }));

    await handle.env.HAZARD_STORAGE.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        alerts,
        tropicalStorms: [],
        feedStatus: { feeds: { nws: { ok: true, status: "active", lastCheck: Date.now() } } },
        recentResolutions: [],
        lastUpdated: Date.now()
      })
    );

    const { port } = handle.server.address();
    const authHeaders = { "X-Admin-Key": "test_admin_key_123456" };

    // 1. Uncompressed request (no Accept-Encoding) returns raw JSON
    const plainRes = await sendRawHttpBufferRequest({
      port,
      path: "/api/alerts",
      headers: authHeaders
    });
    assert.equal(plainRes.statusCode, 200);
    assert.equal(plainRes.headers["content-encoding"], undefined);
    assert.equal(Number(plainRes.headers["content-length"]), plainRes.body.byteLength);
    const plainPayload = JSON.parse(plainRes.body.toString("utf-8"));
    assert.equal(plainPayload.alerts.length, 100);

    // 2. Accept-Encoding: gzip compresses >40x with Content-Encoding, Vary, accurate Content-Length
    const gzipRes = await sendRawHttpBufferRequest({
      port,
      path: "/api/alerts",
      headers: { ...authHeaders, "Accept-Encoding": "gzip" }
    });
    assert.equal(gzipRes.statusCode, 200);
    assert.equal(gzipRes.headers["content-encoding"], "gzip");
    assert.ok(String(gzipRes.headers.vary || "").includes("Accept-Encoding"));
    assert.equal(Number(gzipRes.headers["content-length"]), gzipRes.body.byteLength);
    assert.ok(
      plainRes.body.byteLength / gzipRes.body.byteLength > 40,
      `Expected >40x gzip compression, got ${(plainRes.body.byteLength / gzipRes.body.byteLength).toFixed(1)}x`
    );
    assert.deepEqual(JSON.parse(zlib.gunzipSync(gzipRes.body).toString("utf-8")), plainPayload);

    // 3. Accept-Encoding: gzip, deflate, br negotiates br and decompresses identically
    const brRes = await sendRawHttpBufferRequest({
      port,
      path: "/api/alerts",
      headers: { ...authHeaders, "Accept-Encoding": "gzip, deflate, br" }
    });
    assert.equal(brRes.statusCode, 200);
    assert.equal(brRes.headers["content-encoding"], "br");
    assert.ok(String(brRes.headers.vary || "").includes("Accept-Encoding"));
    assert.equal(Number(brRes.headers["content-length"]), brRes.body.byteLength);
    assert.ok(
      plainRes.body.byteLength / brRes.body.byteLength > 40,
      `Expected >40x br compression, got ${(plainRes.body.byteLength / brRes.body.byteLength).toFixed(1)}x`
    );
    assert.deepEqual(JSON.parse(zlib.brotliDecompressSync(brRes.body).toString("utf-8")), plainPayload);

    // 4. Matching If-None-Match (including weakened ETag from compressed response) returns 304 with empty body
    const res304 = await sendRawHttpBufferRequest({
      port,
      path: "/api/alerts",
      headers: { ...authHeaders, "Accept-Encoding": "gzip", "If-None-Match": gzipRes.headers.etag }
    });
    assert.equal(res304.statusCode, 304);
    assert.equal(res304.headers["content-encoding"], undefined);
    assert.equal(res304.body.byteLength, 0);

    // 5. OPTIONS (204), HEAD, and small /api/health (<1024 bytes) are not compressed
    const optionsRes = await sendRawHttpBufferRequest({
      port,
      method: "OPTIONS",
      path: "/api/alerts",
      headers: { "Accept-Encoding": "gzip, br" }
    });
    assert.equal(optionsRes.statusCode, 204);
    assert.equal(optionsRes.headers["content-encoding"], undefined);
    assert.equal(optionsRes.body.byteLength, 0);

    const headRes = await sendRawHttpBufferRequest({
      port,
      method: "HEAD",
      path: "/api/health",
      headers: { "Accept-Encoding": "gzip, br" }
    });
    assert.equal(headRes.statusCode, 200);
    assert.equal(headRes.headers["content-encoding"], undefined);
    assert.equal(headRes.body.byteLength, 0);

    const smallRes = await sendRawHttpBufferRequest({
      port,
      path: "/api/health",
      headers: { "Accept-Encoding": "gzip, br" }
    });
    assert.equal(smallRes.statusCode, 200);
    assert.equal(smallRes.headers["content-encoding"], undefined);
    assert.equal(JSON.parse(smallRes.body.toString("utf-8")).status, "healthy");
  } finally {
    console.warn = origWarn;
    console.log = origLog;
    await closeServer(handle);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
