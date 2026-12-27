#!/usr/bin/env node
// scripts/verify.mjs
// Ponytail: Unified development verification runner.
// Combines UI sync, UI audits, API/env doc checks, repository hygiene & secret checks,
// native node:test execution, and Graft context graph rebuild into one atomic command.

import { execFileSync, execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FORBIDDEN_EXACT_PATHS = new Set(
  [
    "server/wrangler.toml",
    "client/android/local.properties",
    "client/ios/Flutter/Generated.xcconfig",
    "client/ios/Flutter/flutter_export_environment.sh",
    "client/ios/Flutter/ephemeral/flutter_native_integration.env"
  ].map((p) => p.toLowerCase())
);

const FORBIDDEN_BASENAMES = new Set([
  "google-services.json",
  "googleservice-info.plist",
  "firebase_options.dart",
  "service-account.json"
]);

const FORBIDDEN_DIR_SEGMENTS = new Set(["data", "pr-assets", "graft", "temp-user"]);

const FORBIDDEN_EXTENSIONS = [
  ".tmp",
  ".har",
  ".keystore",
  ".jks",
  ".pem",
  ".key",
  ".p8",
  ".p12",
  ".db",
  ".sqlite",
  ".sqlite3",
  ".map",
  ".apk",
  ".aab",
  ".ipa",
  ".tar.gz"
];

const ALLOWLISTED_SECRET_VALUES = new Set([
  "AKIAIOSFODNN7EXAMPLE",
  "HAZARD_KV_ID_PLACEHOLDER",
  "AIzaSyD-testKey123",
  "re_secret_key_abcdef12345"
]);

export const SECRET_RULES = [
  {
    id: "cloudflare-api-token",
    description: "Cloudflare API token (cfat_ prefix)",
    regex: /\bcfat_[A-Za-z0-9_-]{16,}\b/g
  },
  {
    id: "google-api-key",
    description: "Google / Firebase API key (AIza...)",
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/g
  },
  {
    id: "private-key-header",
    description: "PEM private key header",
    // Ignore runtime JS template-literal wrappers like `-----BEGIN PRIVATE KEY-----\n${base64}\n...`
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----(?!\\n\$\{)/g
  },
  {
    id: "aws-access-key-id",
    description: "AWS Access Key ID (AKIA...)",
    regex: /\bAKIA[0-9A-Z]{16}\b/g
  },
  {
    id: "cloudflare-api-token-assignment",
    description: "Plaintext CLOUDFLARE_API_TOKEN assignment",
    regex:
      /^\s*(?:(?:export\s+|(?:const|let|var)\s+)?CLOUDFLARE_API_TOKEN\s*=\s*["']?([^"'\s#;,}]+)["']?|"CLOUDFLARE_API_TOKEN"\s*:\s*"([^"\s]+)")/g,
    captureGroups: [1, 2]
  },
  {
    id: "github-pat",
    description: "GitHub personal access token",
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b/g
  },
  {
    id: "telegram-bot-token",
    description: "Telegram Bot API token",
    regex: /(?<=\bbot|\b)[0-9]{8,10}:[A-Za-z0-9_-]{35,}(?![A-Za-z0-9_-])/g
  },
  {
    id: "sendgrid-api-key",
    description: "SendGrid API key (SG....)",
    regex: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}(?![A-Za-z0-9_-])/g
  },
  {
    id: "resend-api-key",
    description: "Resend API key (re_...)",
    regex: /\bre_[A-Za-z0-9_]{20,}\b/g
  },
  {
    id: "whatsapp-cloud-token",
    description: "WhatsApp Cloud API access token (EAA...)",
    regex: /\bEAA[A-Za-z0-9]{30,}\b/g
  }
];

function isPlaceholderSecretValue(value) {
  const str = String(value || "").trim();
  if (!str) return true;
  if (ALLOWLISTED_SECRET_VALUES.has(str)) return true;
  if (
    str.startsWith("$") ||
    str.startsWith("<") ||
    str.startsWith("process.env") ||
    str.startsWith("env.") ||
    str.startsWith("existingEnv.")
  ) {
    return true;
  }
  return /^(?:your[_-]|replace[_-]|placeholder|example)/i.test(str);
}

const WRANGLER_KV_ID_RULE = {
  id: "wrangler-kv-id",
  description: "Non-placeholder Cloudflare KV namespace ID in tracked Wrangler template",
  regex: /\bid\s*=\s*"([a-fA-F0-9]{32})"/g
};

// SHA-256 hashes of normalized registrable domains that must not appear in tracked files.
export const BLOCKED_DOMAIN_SHA256 = new Set(["a4682d07e1db4b2a65968d0dd63e773903b574cd1701aedb7937da6eada99548"]);

const BLOCKED_DOMAIN_RULE = {
  id: "blocked-domain",
  description: "Blocked maintainer domain reference"
};

const DOMAIN_CANDIDATE_REGEX =
  /(?:^|[^A-Za-z0-9-])((?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63})\.?(?=$|[^A-Za-z0-9-])/g;

const domainSha256Cache = new Map();

function sha256Hex(value) {
  let digest = domainSha256Cache.get(value);
  if (digest === undefined) {
    digest = crypto.createHash("sha256").update(value).digest("hex");
    if (domainSha256Cache.size < 10000) {
      domainSha256Cache.set(value, digest);
    }
  }
  return digest;
}

/**
 * Checks whether a hostname or any of its registrable parent domains matches a blocked SHA-256 hash.
 *
 * @param {string} hostname
 * @param {Set<string>} [blockedHashes=BLOCKED_DOMAIN_SHA256]
 * @returns {boolean}
 */
export function isBlockedDomain(hostname, blockedHashes = BLOCKED_DOMAIN_SHA256) {
  const normalized = String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "");
  if (!normalized || !blockedHashes || blockedHashes.size === 0) return false;
  const labels = normalized.split(".");
  if (labels.length < 2) return false;
  for (let i = labels.length - 2; i >= 0; i -= 1) {
    const suffix = labels.slice(i).join(".");
    if (blockedHashes.has(sha256Hex(suffix))) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a repository-relative path violates forbidden tracked file rules.
 *
 * @param {string} relPath - POSIX-style repository-relative path.
 * @returns {string | null} Violation reason, or null if allowed.
 */
export function checkForbiddenFilePath(relPath) {
  const normalized = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "");
  const lowerPath = normalized.toLowerCase();
  const baseName = path.posix.basename(normalized);
  const lowerBase = baseName.toLowerCase();

  if (FORBIDDEN_EXACT_PATHS.has(lowerPath)) {
    return `Tracked local config file is forbidden (${normalized}); keep untracked and use the *.example.* template.`;
  }

  const dirSegments = lowerPath.split("/").slice(0, -1);
  for (const segment of dirSegments) {
    if (FORBIDDEN_DIR_SEGMENTS.has(segment)) {
      return `Tracked file under forbidden directory "${segment}/" is forbidden (${normalized}).`;
    }
  }

  if (FORBIDDEN_BASENAMES.has(lowerBase) || lowerBase.endsWith("-service-account.json")) {
    return `Tracked sensitive config file is forbidden (${normalized}).`;
  }

  if (lowerBase.includes("backup") && lowerBase.endsWith(".json")) {
    return `Tracked backup export file is forbidden (${normalized}).`;
  }

  if ((lowerBase === ".env" || lowerBase.startsWith(".env.")) && lowerBase !== ".env.example") {
    return `Tracked environment secret file is forbidden (${normalized}).`;
  }

  if (lowerBase === ".dev.vars" || lowerBase.startsWith(".dev.vars.")) {
    return `Tracked Wrangler local secret file is forbidden (${normalized}).`;
  }

  for (const ext of FORBIDDEN_EXTENSIONS) {
    if (lowerBase.endsWith(ext)) {
      return `Tracked file has forbidden extension "${ext}" (${normalized}).`;
    }
  }

  return null;
}

function isBinaryBuffer(buf) {
  const sampleLen = Math.min(buf.length, 8192);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function redactMatch(value) {
  const str = String(value || "");
  if (str.length <= 12) return "***";
  return `${str.slice(0, 6)}...${str.slice(-4)}`;
}

/**
 * Scans text file content for high-confidence secret patterns, blocked domains, and non-placeholder KV IDs.
 *
 * @param {string} relPath - POSIX-style repository-relative path.
 * @param {string} content - UTF-8 text content.
 * @param {{ blockedDomainHashes?: Set<string> }} [options]
 * @returns {Array<{ file: string, line: number, ruleId: string, description: string, preview: string }>}
 */
export function scanContentForSecrets(relPath, content, options = {}) {
  const normalized = String(relPath || "").replace(/\\/g, "/");
  const lines = String(content || "").split(/\r?\n/);
  const findings = [];
  const isWranglerTemplate = /(?:^|\/)wrangler(?:\.[^/]+)?\.toml$/i.test(normalized);
  const blockedDomainHashes = options.blockedDomainHashes || BLOCKED_DOMAIN_SHA256;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineText = lines[idx];
    if (!lineText) continue;

    for (const rule of SECRET_RULES) {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(lineText)) !== null) {
        let matchedValue = match[0];
        if (Array.isArray(rule.captureGroups)) {
          if (normalized === ".env.example") {
            continue;
          }
          const captured = rule.captureGroups.map((groupIdx) => match[groupIdx]).find(Boolean) || "";
          if (isPlaceholderSecretValue(captured)) {
            continue;
          }
          matchedValue = captured;
        } else if (ALLOWLISTED_SECRET_VALUES.has(matchedValue)) {
          continue;
        }
        findings.push({
          file: normalized,
          line: idx + 1,
          ruleId: rule.id,
          description: rule.description,
          preview: redactMatch(matchedValue)
        });
      }
    }

    if (isWranglerTemplate) {
      WRANGLER_KV_ID_RULE.regex.lastIndex = 0;
      let match;
      while ((match = WRANGLER_KV_ID_RULE.regex.exec(lineText)) !== null) {
        const kvId = match[1];
        if (ALLOWLISTED_SECRET_VALUES.has(kvId)) {
          continue;
        }
        findings.push({
          file: normalized,
          line: idx + 1,
          ruleId: WRANGLER_KV_ID_RULE.id,
          description: WRANGLER_KV_ID_RULE.description,
          preview: redactMatch(kvId)
        });
      }
    }

    const domainScanLine = lineText.includes("\\.") ? lineText.replace(/\\\./g, ".") : lineText;
    DOMAIN_CANDIDATE_REGEX.lastIndex = 0;
    let domainMatch;
    while ((domainMatch = DOMAIN_CANDIDATE_REGEX.exec(domainScanLine)) !== null) {
      const candidate = domainMatch[1];
      if (isBlockedDomain(candidate, blockedDomainHashes)) {
        findings.push({
          file: normalized,
          line: idx + 1,
          ruleId: BLOCKED_DOMAIN_RULE.id,
          description: BLOCKED_DOMAIN_RULE.description,
          preview: redactMatch(candidate)
        });
      }
    }
  }

  return findings;
}

/**
 * Lists all files currently in the Git index (tracked + newly staged files).
 *
 * @param {string} rootDir
 * @returns {string[]}
 */
export function listTrackedFiles(rootDir) {
  const out = execFileSync("git", ["ls-files", "-z"], {
    cwd: rootDir,
    encoding: "buffer",
    maxBuffer: 20 * 1024 * 1024
  });
  return out.toString("utf-8").split("\0").filter(Boolean);
}

/**
 * Runs the zero-dependency repository hygiene & secret-pattern gate over all tracked/staged files.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {{ skipped: boolean, scannedFiles: number, forbiddenFiles: Array<{ file: string, reason: string }>, secretFindings: Array<{ file: string, line: number, ruleId: string, description: string, preview: string }> }}
 */
export function runHygieneAudit(rootDir = process.cwd()) {
  if (!fs.existsSync(path.join(rootDir, ".git"))) {
    return {
      skipped: true,
      scannedFiles: 0,
      forbiddenFiles: [],
      secretFindings: []
    };
  }

  const trackedFiles = listTrackedFiles(rootDir);
  const forbiddenFiles = [];
  const secretFindings = [];

  for (const relPath of trackedFiles) {
    const forbiddenReason = checkForbiddenFilePath(relPath);
    if (forbiddenReason) {
      forbiddenFiles.push({ file: relPath, reason: forbiddenReason });
    }

    const absPath = path.join(rootDir, relPath);
    if (!fs.existsSync(absPath)) continue;

    let stat;
    try {
      stat = fs.lstatSync(absPath);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.isSymbolicLink()) continue;

    const buf = fs.readFileSync(absPath);
    if (isBinaryBuffer(buf)) continue;

    const text = buf.toString("utf-8");
    const findings = scanContentForSecrets(relPath, text);
    secretFindings.push(...findings);
  }

  return {
    skipped: false,
    scannedFiles: trackedFiles.length,
    forbiddenFiles,
    secretFindings
  };
}

function findGraftExecutable(rootDir, env = process.env) {
  const candidates = process.platform === "win32" ? ["graft.cmd", "graft.exe", "graft"] : ["graft"];

  const localBinDir = path.join(rootDir, "node_modules", ".bin");
  for (const name of candidates) {
    const candidate = path.join(localBinDir, name);
    if (isExecutableFile(candidate)) return candidate;
  }

  const pathEnv = env.PATH || env.Path || "";
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    for (const name of candidates) {
      const candidate = path.join(dir, name);
      if (isExecutableFile(candidate)) return candidate;
    }
  }

  return null;
}

function isExecutableFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    if (process.platform !== "win32") {
      fs.accessSync(filePath, fs.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

function findLocalBinExecutable(rootDir, binName) {
  const candidates = process.platform === "win32" ? [`${binName}.cmd`, `${binName}.exe`, binName] : [binName];
  const localBinDir = path.join(rootDir, "node_modules", ".bin");
  for (const name of candidates) {
    const candidate = path.join(localBinDir, name);
    if (isExecutableFile(candidate)) return candidate;
  }
  return null;
}

export function runBiomeChecks(rootDir = process.cwd()) {
  if (!fs.existsSync(path.join(rootDir, "biome.json"))) {
    return { skipped: true };
  }

  const biomeExecutable = findLocalBinExecutable(rootDir, "biome");
  if (!biomeExecutable) {
    console.error(
      "\x1b[31m✖ Biome binary not found in node_modules/.bin. Run `npm install` or `npm ci --workspaces=false` first.\x1b[0m"
    );
    throw new Error("Biome binary missing");
  }

  const execOpts = {
    stdio: "inherit",
    cwd: rootDir,
    shell: process.platform === "win32"
  };
  const biomeCmd =
    process.platform === "win32" && biomeExecutable.includes(" ") ? `"${biomeExecutable}"` : biomeExecutable;
  const formatArgs = ["format"];

  execFileSync(biomeCmd, ["lint", "--error-on-warnings"], execOpts);
  execFileSync(biomeCmd, formatArgs, execOpts);
  console.log("\x1b[32m✓ Biome strict lint & format checks passed.\x1b[0m");
  return { skipped: false };
}

function main() {
  const ROOT = process.cwd();
  const start = Date.now();

  try {
    // 0. Run strict Biome lint and format checks when biome.json is present
    runBiomeChecks(ROOT);

    // 1. Verify generated UI assets are in sync (non-mutating)
    execSync("node scripts/sync-ui.mjs --check", { stdio: "inherit", cwd: ROOT });

    // 2. Run UI wiring audits (inline handlers + DOM IDs), CSS duplicate audit, and outbound fetch timeout audit
    execSync("node scripts/audit-handlers.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-dom-ids.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-css.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-outbound-fetch.mjs", { stdio: "inherit", cwd: ROOT });

    // 3. Audit API documentation coverage and link hygiene
    execSync("node scripts/audit-api-docs.mjs", { stdio: "inherit", cwd: ROOT });

    // 4. Verify environment variable documentation parity against server/src/ and mcp/
    execSync("node scripts/check-config.mjs --docs-only", { stdio: "inherit", cwd: ROOT });

    // 5. Run zero-dependency repository hygiene & secret-pattern gate on tracked/staged files
    const hygiene = runHygieneAudit(ROOT);
    if (!hygiene.skipped) {
      if (hygiene.forbiddenFiles.length > 0 || hygiene.secretFindings.length > 0) {
        console.error("\x1b[31m✖ Repository hygiene audit failed:\x1b[0m");
        for (const item of hygiene.forbiddenFiles) {
          console.error(`  - [forbidden-file] ${item.reason}`);
        }
        for (const finding of hygiene.secretFindings) {
          console.error(
            `  - [${finding.ruleId}] ${finding.file}:${finding.line} — ${finding.description} (${finding.preview})`
          );
        }
        throw new Error("Repository hygiene audit failed");
      }
      console.log(
        `\x1b[32m✓ Hygiene audit passed: ${hygiene.scannedFiles} tracked/staged files checked (0 forbidden artifacts, 0 secret patterns).\x1b[0m`
      );
    }

    // 6. Run native test suite via shared discovery runner (server/tests and web/tests)
    execFileSync(process.execPath, [path.join(ROOT, "scripts", "run-tests.mjs")], {
      stdio: "inherit",
      cwd: ROOT
    });

    // 7. Refresh local Graft context graph on demand when graft CLI is installed (gitignored)
    const graftExecutable = findGraftExecutable(ROOT, process.env);
    let graftStatus = "Local Graft Graph Skipped";
    if (graftExecutable) {
      const graftCmd =
        process.platform === "win32" && graftExecutable.includes(" ") ? `"${graftExecutable}"` : graftExecutable;
      execFileSync(graftCmd, ["build"], {
        stdio: "inherit",
        cwd: ROOT,
        shell: process.platform === "win32"
      });
      graftStatus = "Local Graft Graph Rebuilt";
    } else {
      console.log("\x1b[33mℹ Note: Graft CLI not installed; skipping optional local graft/ graph rebuild.\x1B[0m");
    }

    const duration = ((Date.now() - start) / 1000).toFixed(2);
    console.log(
      `\n\x1b[32m✔ Complete verification passed in ${duration}s (UI Sync Checked, UI Audits Passed, API Docs Audited, Env Docs Checked, Hygiene Audited, Tests Passed, ${graftStatus}).\x1b[0m\n`
    );
  } catch (err) {
    console.error("\n\x1b[31m✖ Verification failed.\x1b[0m\n");
    process.exit(1);
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
