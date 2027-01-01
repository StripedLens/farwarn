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
  "service-account.json",
  "key.properties",
  "wrangler.toml"
]);

const FORBIDDEN_DIR_SEGMENTS = new Set(["data", "pr-assets", "graft", "temp-user", ".wrangler"]);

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
    id: "aws-sts-access-key-id",
    description: "AWS STS temporary Access Key ID (ASIA...)",
    regex: /\bASIA[0-9A-Z]{16}\b/g
  },
  {
    id: "google-oauth-client-secret",
    description: "Google OAuth client secret (GOCSPX-...)",
    regex: /\bGOCSPX-[A-Za-z0-9_-]{20,}\b/g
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

  if (
    FORBIDDEN_BASENAMES.has(lowerBase) ||
    lowerBase.endsWith("-service-account.json") ||
    (lowerBase.includes("firebase-adminsdk") && lowerBase.endsWith(".json")) ||
    (lowerBase.startsWith("client_secret") && lowerBase.endsWith(".json"))
  ) {
    return `Tracked sensitive config file is forbidden (${normalized}).`;
  }

  if (lowerBase.startsWith("facilities_import") && lowerBase.endsWith(".csv")) {
    return `Tracked facility import PII file is forbidden (${normalized}).`;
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
      for (let match = rule.regex.exec(lineText); match !== null; match = rule.regex.exec(lineText)) {
        let matchedValue = match[0];
        if (Array.isArray(rule.captureGroups)) {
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
      for (
        let match = WRANGLER_KV_ID_RULE.regex.exec(lineText);
        match !== null;
        match = WRANGLER_KV_ID_RULE.regex.exec(lineText)
      ) {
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
    for (
      let domainMatch = DOMAIN_CANDIDATE_REGEX.exec(domainScanLine);
      domainMatch !== null;
      domainMatch = DOMAIN_CANDIDATE_REGEX.exec(domainScanLine)
    ) {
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

export const WEB_EMOJI_ALLOWLISTED_FILES = new Set(["web/src/alerts/alerts.js", "web/src/admin/settings.js"]);

const WEB_EMOJI_EXTENSIONS = new Set([".js", ".mjs", ".html", ".css"]);
const WEB_EMOJI_EXCLUDED_FILES = new Set(["web/app.js", "web/pipeline_explorer.html"]);
const WEB_EMOJI_EXCLUDED_DIRS = new Set(["web/tests", "web/assets"]);

/**
 * Scans a web runtime source file for raw Unicode Extended_Pictographic emojis.
 * Only files in WEB_EMOJI_ALLOWLISTED_FILES may opt out outbound notification payload
 * lines/blocks with `emoji-guard-allow:` or `emoji-guard-allow-start` / `emoji-guard-allow-end`.
 *
 * @param {string} relPath - POSIX-style repository-relative path.
 * @param {string} content - UTF-8 text content.
 * @returns {Array<{ file: string, line: number, emojis: string[], preview: string }>}
 */
export function scanContentForWebEmojis(relPath, content) {
  const normalized = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "");
  const canAllow = WEB_EMOJI_ALLOWLISTED_FILES.has(normalized);
  const lines = String(content || "").split(/\r?\n/);
  const findings = [];
  let inAllowBlock = false;
  let allowNextLine = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineText = lines[idx];
    if (canAllow) {
      if (lineText.includes("emoji-guard-allow-start")) {
        inAllowBlock = true;
        continue;
      }
      if (lineText.includes("emoji-guard-allow-end")) {
        inAllowBlock = false;
        continue;
      }
      if (lineText.includes("emoji-guard-allow:")) {
        allowNextLine = true;
        continue;
      }
    }
    const isAllowed = canAllow && (inAllowBlock || allowNextLine);
    allowNextLine = false;
    if (isAllowed || !lineText) continue;

    // Exclude standard legal typographic symbols (©, ®, ™) unless explicitly emoji-presented (U+FE0F).
    const matches = lineText.match(/(?![©®™](?!\uFE0F))\p{Extended_Pictographic}/gu);
    if (matches && matches.length > 0) {
      findings.push({
        file: normalized,
        line: idx + 1,
        emojis: [...new Set(matches)],
        preview: lineText.trim().slice(0, 120)
      });
    }
  }

  return findings;
}

/**
 * Audits all runtime web UI source files (plus docs/pipeline_explorer.html) to ensure
 * no raw Unicode emojis regress into the UI outside allowlisted outbound notification payloads.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {{ scannedFiles: number, findings: Array<{ file: string, line: number, emojis: string[], preview: string }> }}
 */
export function runWebEmojiAudit(rootDir = process.cwd()) {
  const targets = [];

  function walk(absDir) {
    if (!fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const fullPath = path.join(absDir, entry.name);
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, "/");
      if (entry.isDirectory()) {
        if (WEB_EMOJI_EXCLUDED_DIRS.has(relPath)) continue;
        walk(fullPath);
      } else if (entry.isFile()) {
        if (WEB_EMOJI_EXCLUDED_FILES.has(relPath)) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (WEB_EMOJI_EXTENSIONS.has(ext)) {
          targets.push({ relPath, fullPath });
        }
      }
    }
  }

  walk(path.join(rootDir, "web"));
  const pipelineExplorerPath = path.join(rootDir, "docs", "pipeline_explorer.html");
  if (fs.existsSync(pipelineExplorerPath)) {
    targets.push({ relPath: "docs/pipeline_explorer.html", fullPath: pipelineExplorerPath });
  }

  targets.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const findings = [];
  for (const target of targets) {
    const content = fs.readFileSync(target.fullPath, "utf-8");
    findings.push(...scanContentForWebEmojis(target.relPath, content));
  }

  return {
    scannedFiles: targets.length,
    findings
  };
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

const VALID_RULESET_ENFORCEMENTS = new Set(["active", "disabled", "evaluate"]);
const DEFAULT_RULESET_REPO = "StripedLens/farwarn";

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validates every JSON file under `.github/rulesets/` for valid JSON syntax and required
 * GitHub Repository Ruleset fields (`name`, `target`, `enforcement`, `conditions`, `rules`).
 *
 * @param {string} [rootDir=process.cwd()]
 * @param {{ requireDir?: boolean }} [options]
 * @returns {{ skipped: boolean, templates: Array<{ file: string, name: string, target: string, enforcement: string, data: object }>, errors: string[] }}
 */
export function validateRulesetTemplates(rootDir = process.cwd(), { requireDir = false } = {}) {
  const rulesetsDir = path.join(rootDir, ".github", "rulesets");
  if (!fs.existsSync(rulesetsDir)) {
    if (requireDir) {
      return {
        skipped: false,
        templates: [],
        errors: ["Missing .github/rulesets directory."]
      };
    }
    return {
      skipped: true,
      templates: [],
      errors: []
    };
  }

  let entries;
  try {
    entries = fs
      .readdirSync(rulesetsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name)
      .sort();
  } catch (err) {
    return {
      skipped: false,
      templates: [],
      errors: [`Failed to read .github/rulesets directory: ${err.message}`]
    };
  }

  if (entries.length === 0) {
    return {
      skipped: false,
      templates: [],
      errors: ["No ruleset JSON files found under .github/rulesets/."]
    };
  }

  const templates = [];
  const errors = [];
  const seenNames = new Map();

  for (const filename of entries) {
    const relPath = `.github/rulesets/${filename}`;
    const absPath = path.join(rulesetsDir, filename);
    let parsed;
    try {
      const raw = fs.readFileSync(absPath, "utf-8");
      parsed = JSON.parse(raw);
    } catch (err) {
      errors.push(`${relPath}: invalid JSON syntax (${err.message})`);
      continue;
    }

    if (!isPlainObject(parsed)) {
      errors.push(`${relPath}: root value must be a JSON object`);
      continue;
    }

    const fileErrors = [];

    if (typeof parsed.name !== "string" || parsed.name.trim().length === 0) {
      fileErrors.push(`${relPath}: missing or invalid required string field "name"`);
    }

    if (typeof parsed.target !== "string" || parsed.target.trim().length === 0) {
      fileErrors.push(`${relPath}: missing or invalid required string field "target"`);
    }

    if (typeof parsed.enforcement !== "string" || !VALID_RULESET_ENFORCEMENTS.has(parsed.enforcement)) {
      fileErrors.push(
        `${relPath}: missing or invalid required field "enforcement" (expected one of: active, disabled, evaluate)`
      );
    }

    if (!isPlainObject(parsed.conditions)) {
      fileErrors.push(`${relPath}: missing or invalid required object field "conditions"`);
    }

    if (!Array.isArray(parsed.rules) || parsed.rules.length === 0) {
      fileErrors.push(`${relPath}: missing or invalid required non-empty array field "rules"`);
    } else {
      for (let idx = 0; idx < parsed.rules.length; idx += 1) {
        const rule = parsed.rules[idx];
        if (!isPlainObject(rule) || typeof rule.type !== "string" || rule.type.trim().length === 0) {
          fileErrors.push(`${relPath}: rules[${idx}] must be an object with a non-empty string "type"`);
        }
      }
    }

    if (fileErrors.length > 0) {
      errors.push(...fileErrors);
      continue;
    }

    const trimmedName = parsed.name.trim();
    if (seenNames.has(trimmedName)) {
      errors.push(
        `${relPath}: duplicate ruleset name "${trimmedName}" (already defined in ${seenNames.get(trimmedName)})`
      );
      continue;
    }
    seenNames.set(trimmedName, relPath);

    templates.push({
      file: relPath,
      name: trimmedName,
      target: parsed.target.trim(),
      enforcement: parsed.enforcement,
      data: parsed
    });
  }

  return {
    skipped: false,
    templates,
    errors
  };
}

function canonicalizeRulesetValue(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => canonicalizeRulesetValue(item))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (isPlainObject(value)) {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalizeRulesetValue(value[key]);
    }
    return sorted;
  }
  return value;
}

function projectTemplateFields(expected, actual) {
  if (isPlainObject(expected) && isPlainObject(actual)) {
    const projected = {};
    for (const key of Object.keys(expected)) {
      if (Object.hasOwn(actual, key)) {
        projected[key] = projectTemplateFields(expected[key], actual[key]);
      }
    }
    return projected;
  }
  return actual;
}

function rulesetRuleMatches(expectedRule, liveRule) {
  if (!isPlainObject(expectedRule) || !isPlainObject(liveRule)) {
    return false;
  }
  if (expectedRule.type !== liveRule.type) {
    return false;
  }
  if (isPlainObject(expectedRule.parameters)) {
    if (!isPlainObject(liveRule.parameters)) {
      return false;
    }
    const expectedCanonical = canonicalizeRulesetValue(expectedRule.parameters);
    const actualCanonical = canonicalizeRulesetValue(
      projectTemplateFields(expectedRule.parameters, liveRule.parameters)
    );
    return JSON.stringify(expectedCanonical) === JSON.stringify(actualCanonical);
  }
  return true;
}

function rulesetRulesMatch(expectedRules, liveRules) {
  if (!Array.isArray(expectedRules) || !Array.isArray(liveRules)) {
    return false;
  }
  if (expectedRules.length !== liveRules.length) {
    return false;
  }
  const used = new Array(liveRules.length).fill(false);
  const matchFrom = (expectedIdx) => {
    if (expectedIdx >= expectedRules.length) {
      return true;
    }
    for (let liveIdx = 0; liveIdx < liveRules.length; liveIdx += 1) {
      if (used[liveIdx]) continue;
      if (rulesetRuleMatches(expectedRules[expectedIdx], liveRules[liveIdx])) {
        used[liveIdx] = true;
        if (matchFrom(expectedIdx + 1)) {
          return true;
        }
        used[liveIdx] = false;
      }
    }
    return false;
  };
  return matchFrom(0);
}

function collectRulesetDriftedFields(template, live) {
  const driftedFields = [];

  const expectedTarget =
    typeof template.target === "string"
      ? template.target.trim()
      : typeof template.data?.target === "string"
        ? template.data.target.trim()
        : null;
  if (expectedTarget) {
    const liveTarget = typeof live.target === "string" ? live.target.trim() : null;
    if (liveTarget !== expectedTarget) {
      driftedFields.push("target");
    }
  }

  const expectedRefName = template.data?.conditions?.ref_name;
  if (isPlainObject(expectedRefName)) {
    const liveRefName = live.conditions?.ref_name;
    if (!isPlainObject(liveRefName)) {
      driftedFields.push("conditions.ref_name");
    } else {
      const expectedCanonical = canonicalizeRulesetValue(expectedRefName);
      const actualCanonical = canonicalizeRulesetValue(projectTemplateFields(expectedRefName, liveRefName));
      if (JSON.stringify(expectedCanonical) !== JSON.stringify(actualCanonical)) {
        driftedFields.push("conditions.ref_name");
      }
    }
  }

  const expectedRules = template.data?.rules;
  if (Array.isArray(expectedRules)) {
    if (!rulesetRulesMatch(expectedRules, live.rules)) {
      driftedFields.push("rules");
    }
  }

  return driftedFields;
}

/**
 * Compares validated checked-in ruleset templates against live rulesets returned by
 * `GET /repos/{owner}/{repo}/rulesets` and per-ruleset `GET /repos/{owner}/{repo}/rulesets/{id}`,
 * verifying every template exists with `enforcement: active` and matching `target`,
 * `conditions.ref_name`, and `rules`.
 *
 * @param {Array<{ file: string, name: string, target: string, enforcement: string, data?: object }>} templates
 * @param {Array<{ id?: number, name?: string, target?: string, enforcement?: string, conditions?: object, rules?: Array<object> }>} liveRulesets
 * @returns {{ ok: boolean, activeCount: number, missingCount: number, inactiveCount: number, driftedCount: number, results: Array<{ file: string, name: string, expectedEnforcement: string, status: "active" | "missing" | "inactive" | "drifted", liveEnforcement: string | null, liveId: number | null, driftedFields: string[], ok: boolean }> }}
 */
export function evaluateRulesetDrift(templates, liveRulesets) {
  const liveByName = new Map();
  for (const item of Array.isArray(liveRulesets) ? liveRulesets : []) {
    if (item && typeof item.name === "string") {
      liveByName.set(item.name.trim(), item);
    }
  }

  const results = [];
  let activeCount = 0;
  let missingCount = 0;
  let inactiveCount = 0;
  let driftedCount = 0;

  for (const template of templates) {
    const live = liveByName.get(template.name);
    if (!live) {
      missingCount += 1;
      results.push({
        file: template.file,
        name: template.name,
        expectedEnforcement: "active",
        status: "missing",
        liveEnforcement: null,
        liveId: null,
        driftedFields: [],
        ok: false
      });
      continue;
    }

    const liveEnforcement = typeof live.enforcement === "string" ? live.enforcement : "unknown";
    const liveId = typeof live.id === "number" ? live.id : null;
    const driftedFields = collectRulesetDriftedFields(template, live);

    if (liveEnforcement !== "active") {
      inactiveCount += 1;
      results.push({
        file: template.file,
        name: template.name,
        expectedEnforcement: "active",
        status: "inactive",
        liveEnforcement,
        liveId,
        driftedFields,
        ok: false
      });
      continue;
    }

    if (driftedFields.length > 0) {
      driftedCount += 1;
      results.push({
        file: template.file,
        name: template.name,
        expectedEnforcement: "active",
        status: "drifted",
        liveEnforcement,
        liveId,
        driftedFields,
        ok: false
      });
      continue;
    }

    activeCount += 1;
    results.push({
      file: template.file,
      name: template.name,
      expectedEnforcement: "active",
      status: "active",
      liveEnforcement,
      liveId,
      driftedFields: [],
      ok: true
    });
  }

  return {
    ok: missingCount === 0 && inactiveCount === 0 && driftedCount === 0 && results.length > 0,
    activeCount,
    missingCount,
    inactiveCount,
    driftedCount,
    results
  };
}

/**
 * Formats a Markdown summary for GitHub Actions `$GITHUB_STEP_SUMMARY` and console logs,
 * including exact one-time maintainer remediation commands when drift is detected.
 *
 * @param {{ repo?: string, templates?: Array<{ file: string, name: string }>, evaluation?: ReturnType<typeof evaluateRulesetDrift> | null, apiError?: string | null }} options
 * @returns {string}
 */
export function formatRulesetDriftSummary({
  repo = DEFAULT_RULESET_REPO,
  templates = [],
  evaluation = null,
  apiError = null
} = {}) {
  const lines = ["## GitHub Repository Ruleset Drift Check", "", `- **Repository**: \`${repo}\``];

  if (apiError) {
    lines.push("- **Status**: Failed to query live GitHub rulesets (read-only API check)");
    lines.push(`- **Error**: ${apiError}`);
    lines.push("");
    lines.push("### Maintainer Remediation");
    lines.push("");
    lines.push(
      "Verify that GitHub Repository Rulesets are enabled for this repository (public repo or GitHub Pro/Team/Enterprise) and apply checked-in templates via **Settings → Rules → Rulesets** or the GitHub CLI:"
    );
    lines.push("");
    lines.push("```bash");
    for (const template of templates) {
      lines.push(`gh api --method POST repos/${repo}/rulesets --input ${template.file}`);
    }
    lines.push("```");
    return `${lines.join("\n")}\n`;
  }

  if (!evaluation) {
    lines.push("- **Status**: No evaluation result available.");
    return `${lines.join("\n")}\n`;
  }

  const driftedCount = evaluation.driftedCount ?? 0;
  const statusText = evaluation.ok
    ? `Passed (${evaluation.activeCount}/${evaluation.results.length} checked-in rulesets active)`
    : `Drift detected (${evaluation.missingCount} missing, ${evaluation.inactiveCount} inactive, ${driftedCount} drifted)`;
  lines.push(`- **Status**: ${statusText}`);
  lines.push("");
  lines.push("| Template File | Ruleset Name | Expected | Live Status | Live ID |");
  lines.push("| :--- | :--- | :--- | :--- | ---: |");

  for (const row of evaluation.results) {
    let liveStatus;
    if (row.status === "active") {
      liveStatus = "active";
    } else if (row.status === "missing") {
      liveStatus = "MISSING";
    } else if (row.status === "drifted") {
      const fields =
        Array.isArray(row.driftedFields) && row.driftedFields.length > 0
          ? row.driftedFields.join(", ")
          : "configuration";
      liveStatus = `DRIFTED (${fields})`;
    } else {
      liveStatus = `INACTIVE (${row.liveEnforcement})`;
    }
    const liveIdDisplay = row.liveId !== null ? String(row.liveId) : "-";
    lines.push(`| \`${row.file}\` | ${row.name} | \`${row.expectedEnforcement}\` | ${liveStatus} | ${liveIdDisplay} |`);
  }

  if (!evaluation.ok) {
    lines.push("");
    lines.push("### Maintainer Remediation (One-Time Apply)");
    lines.push("");
    lines.push(
      "This workflow runs with read-only permissions (`contents: read`) and does not store an admin write token. A repository maintainer should apply or re-enable drifted rulesets via **Settings → Rules → Rulesets** or run:"
    );
    lines.push("");
    lines.push("```bash");
    for (const row of evaluation.results) {
      if (row.status === "missing") {
        lines.push(`gh api --method POST repos/${repo}/rulesets --input ${row.file}`);
      } else if ((row.status === "inactive" || row.status === "drifted") && row.liveId !== null) {
        lines.push(`gh api --method PUT repos/${repo}/rulesets/${row.liveId} --input ${row.file}`);
      } else if (row.status === "inactive" || row.status === "drifted") {
        lines.push(`gh api --method POST repos/${repo}/rulesets --input ${row.file}`);
      }
    }
    lines.push("```");
  }

  return `${lines.join("\n")}\n`;
}

function parseNextLinkHeader(linkHeader) {
  if (!linkHeader) return null;
  for (const part of String(linkHeader).split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/i);
    if (match) return match[1];
  }
  return null;
}

/**
 * Fetches all live repository rulesets using read-only GitHub REST API access,
 * enriching matched rulesets with full details from `GET /repos/{owner}/{repo}/rulesets/{id}`.
 *
 * @param {{ repo?: string, apiUrl?: string, token?: string, fetchImpl?: typeof fetch, templates?: Array<{ name?: string }> | null }} [options]
 * @returns {Promise<Array<object>>}
 */
export async function fetchLiveRulesets({
  repo = process.env.GITHUB_REPOSITORY || DEFAULT_RULESET_REPO,
  apiUrl = process.env.GITHUB_API_URL || "https://api.github.com",
  token = process.env.GITHUB_TOKEN || "",
  fetchImpl = globalThis.fetch,
  templates = null
} = {}) {
  const baseApiUrl = String(apiUrl || "https://api.github.com").replace(/\/+$/, "");
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "farwarn-ruleset-drift-check"
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const allRulesets = [];
  let nextUrl = `${baseApiUrl}/repos/${repo}/rulesets?per_page=100`;
  let pageCount = 0;

  while (nextUrl && pageCount < 20) {
    pageCount += 1;
    const response = await fetchImpl(nextUrl, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        if (body?.message) detail = `: ${body.message}`;
      } catch {
        // Ignore non-JSON error bodies
      }
      throw new Error(`GitHub API GET ${nextUrl} returned HTTP ${response.status}${detail}`);
    }

    const pageData = await response.json();
    if (!Array.isArray(pageData)) {
      throw new Error(`Unexpected response from GitHub rulesets API (expected JSON array)`);
    }
    allRulesets.push(...pageData);
    nextUrl = parseNextLinkHeader(response.headers?.get ? response.headers.get("link") : null);
  }

  const matchedNames = Array.isArray(templates)
    ? new Set(
        templates
          .map((t) => (typeof t === "string" ? t.trim() : typeof t?.name === "string" ? t.name.trim() : ""))
          .filter(Boolean)
      )
    : null;

  const detailedRulesets = [];
  for (const item of allRulesets) {
    const itemName = typeof item?.name === "string" ? item.name.trim() : "";
    const shouldFetchDetail = typeof item?.id === "number" && (matchedNames === null || matchedNames.has(itemName));

    if (!shouldFetchDetail) {
      detailedRulesets.push(item);
      continue;
    }

    const detailUrl = `${baseApiUrl}/repos/${repo}/rulesets/${item.id}`;
    const detailResponse = await fetchImpl(detailUrl, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(15000)
    });

    if (!detailResponse.ok) {
      let detail = "";
      try {
        const body = await detailResponse.json();
        if (body && body.message) detail = `: ${body.message}`;
      } catch {
        // Ignore non-JSON error bodies
      }
      throw new Error(`GitHub API GET ${detailUrl} returned HTTP ${detailResponse.status}${detail}`);
    }

    const detailData = await detailResponse.json();
    if (!isPlainObject(detailData)) {
      throw new Error(`Unexpected response from GitHub ruleset detail API (expected JSON object)`);
    }
    detailedRulesets.push(detailData);
  }

  return detailedRulesets;
}

function writeStepSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    fs.appendFileSync(summaryPath, markdown, "utf-8");
  }
}

async function runRulesetDriftCheckCli(rootDir, { warnOnly = false } = {}) {
  const repo = process.env.GITHUB_REPOSITORY || DEFAULT_RULESET_REPO;
  const validation = validateRulesetTemplates(rootDir, { requireDir: true });
  if (validation.errors.length > 0) {
    console.error("\x1b[31m✖ Ruleset template validation failed:\x1b[0m");
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  let liveRulesets;
  try {
    liveRulesets = await fetchLiveRulesets({ repo, templates: validation.templates });
  } catch (err) {
    const summary = formatRulesetDriftSummary({
      repo,
      templates: validation.templates,
      apiError: err.message
    });
    writeStepSummary(summary);
    const annotationLevel = warnOnly ? "warning" : "error";
    console.error(`::${annotationLevel}::Ruleset drift check failed to query repos/${repo}/rulesets: ${err.message}`);
    console.error(summary);
    if (warnOnly) {
      console.warn(
        "\x1b[33m⚠ Ruleset drift check encountered an API error in --warn-only mode; exiting 0 for non-blocking PR feedback.\x1b[0m"
      );
      return;
    }
    process.exit(1);
  }

  const evaluation = evaluateRulesetDrift(validation.templates, liveRulesets);
  const summary = formatRulesetDriftSummary({
    repo,
    templates: validation.templates,
    evaluation
  });
  writeStepSummary(summary);
  console.log(summary);

  if (!evaluation.ok) {
    const annotationLevel = warnOnly ? "warning" : "error";
    for (const row of evaluation.results) {
      if (row.status === "missing") {
        console.error(
          `::${annotationLevel}::Checked-in ruleset "${row.name}" (${row.file}) is missing on ${repo}. Apply it with: gh api --method POST repos/${repo}/rulesets --input ${row.file}`
        );
      } else if (row.status === "inactive") {
        const updateCmd =
          row.liveId !== null
            ? `gh api --method PUT repos/${repo}/rulesets/${row.liveId} --input ${row.file}`
            : `gh api --method POST repos/${repo}/rulesets --input ${row.file}`;
        console.error(
          `::${annotationLevel}::Checked-in ruleset "${row.name}" (${row.file}) has live enforcement "${row.liveEnforcement}" instead of "active". Re-enable it with: ${updateCmd}`
        );
      } else if (row.status === "drifted") {
        const fields =
          Array.isArray(row.driftedFields) && row.driftedFields.length > 0
            ? row.driftedFields.join(", ")
            : "configuration";
        const updateCmd =
          row.liveId !== null
            ? `gh api --method PUT repos/${repo}/rulesets/${row.liveId} --input ${row.file}`
            : `gh api --method POST repos/${repo}/rulesets --input ${row.file}`;
        console.error(
          `::${annotationLevel}::Checked-in ruleset "${row.name}" (${row.file}) has drifted live configuration (${fields}). Sync it with: ${updateCmd}`
        );
      }
    }
    if (warnOnly) {
      console.warn(
        "\x1b[33m⚠ Ruleset drift detected in --warn-only mode; exiting 0 so pull requests are not blocked prior to maintainer activation.\x1b[0m"
      );
      return;
    }
    process.exit(1);
  }

  console.log(
    `\x1b[32m✓ Ruleset drift check passed: ${evaluation.activeCount}/${evaluation.results.length} checked-in rulesets are active on ${repo}.\x1b[0m`
  );
}

function main() {
  const ROOT = process.cwd();
  const cliArgs = process.argv.slice(2);

  if (cliArgs.includes("--validate-rulesets")) {
    const validation = validateRulesetTemplates(ROOT, { requireDir: true });
    if (validation.errors.length > 0) {
      console.error("\x1b[31m✖ Ruleset template validation failed:\x1b[0m");
      for (const err of validation.errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log(
      `\x1b[32m✓ Ruleset template validation passed: ${validation.templates.length} template(s) valid under .github/rulesets/.\x1b[0m`
    );
    return;
  }

  if (cliArgs.includes("--check-ruleset-drift")) {
    const warnOnly = cliArgs.includes("--warn-only");
    runRulesetDriftCheckCli(ROOT, { warnOnly }).catch((err) => {
      console.error(`\x1b[31m✖ Ruleset drift check failed: ${err.message}\x1b[0m`);
      process.exit(1);
    });
    return;
  }

  const start = Date.now();

  try {
    // 0. Run strict Biome lint and format checks when biome.json is present
    runBiomeChecks(ROOT);

    // 1. Verify generated UI assets are in sync (non-mutating)
    execSync("node scripts/sync-ui.mjs --check", { stdio: "inherit", cwd: ROOT });

    // 2. Run UI wiring audits (inline handlers + DOM IDs + a11y labels), CSS duplicate audit, outbound fetch timeout audit, and workflow timeout audit
    execSync("node scripts/audit-handlers.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-dom-ids.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-a11y-labels.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-css.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-outbound-fetch.mjs", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/audit-workflow-timeouts.mjs", { stdio: "inherit", cwd: ROOT });

    // 2b. Verify no raw Unicode emojis regress into web UI runtime files
    const emojiAudit = runWebEmojiAudit(ROOT);
    if (emojiAudit.findings.length > 0) {
      console.error(
        "\x1b[31m✖ Web UI emoji guard failed (use monochrome SVG icons from web/src/core/hazard_icons.js):\x1b[0m"
      );
      for (const finding of emojiAudit.findings) {
        console.error(`  - ${finding.file}:${finding.line} [${finding.emojis.join(" ")}] ${finding.preview}`);
      }
      throw new Error("Web UI emoji guard failed");
    }
    console.log(
      `\x1b[32m✓ Web UI emoji guard passed: ${emojiAudit.scannedFiles} runtime files checked (0 unallowlisted emojis).\x1b[0m`
    );

    // 3. Audit API documentation coverage and link hygiene
    execSync("node scripts/audit-api-docs.mjs", { stdio: "inherit", cwd: ROOT });

    // 4. Verify environment variable documentation parity and Flutter client version parity
    execSync("node scripts/check-config.mjs --docs-only", { stdio: "inherit", cwd: ROOT });
    execSync("node scripts/check-client-version.mjs", { stdio: "inherit", cwd: ROOT });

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

    // 5b. Validate checked-in GitHub repository ruleset templates when .github/rulesets/ is present
    const rulesetValidation = validateRulesetTemplates(ROOT);
    if (!rulesetValidation.skipped) {
      if (rulesetValidation.errors.length > 0) {
        console.error("\x1b[31m✖ Ruleset template validation failed:\x1b[0m");
        for (const err of rulesetValidation.errors) {
          console.error(`  - ${err}`);
        }
        throw new Error("Ruleset template validation failed");
      }
      console.log(
        `\x1b[32m✓ Ruleset template validation passed: ${rulesetValidation.templates.length} template(s) valid under .github/rulesets/.\x1b[0m`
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
  } catch {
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
