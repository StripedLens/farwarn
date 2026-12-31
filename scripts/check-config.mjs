#!/usr/bin/env node
// scripts/check-config.mjs
// Environment & configuration validator. Confirms setup readiness before running or deploying.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./env-utils.mjs";

const ROOT = process.cwd();
const SCRIPT_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE = path.join(ROOT, ".env");

export function resolveRequiredNodeMajor(rootDir = ROOT, fallbackRootDir = SCRIPT_REPO_ROOT) {
  const candidates = [path.join(rootDir, ".node-version")];
  if (fallbackRootDir && path.resolve(fallbackRootDir) !== path.resolve(rootDir)) {
    candidates.push(path.join(fallbackRootDir, ".node-version"));
  }
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const raw = fs.readFileSync(candidate, "utf-8").trim();
    const match = raw.match(/^v?(\d+)(?:\.\d+\.\d+)?$/);
    if (match) {
      return Number(match[1]);
    }
    throw new Error(`Invalid .node-version at ${candidate}: expected major or semver, got ${JSON.stringify(raw)}`);
  }
  throw new Error(`Unable to locate .node-version in ${candidates.join(" or ")}`);
}

export function checkNodeRuntimeVersion(
  nodeVersion = process.versions.node,
  requiredMajor = resolveRequiredNodeMajor()
) {
  const normalized = String(nodeVersion).replace(/^v/, "");
  const [major] = normalized.split(".").map(Number);
  const requiredSpec = `>=${requiredMajor}.0.0`;
  return {
    ok: Number.isFinite(major) && major >= requiredMajor,
    currentVersion: normalized,
    requiredMajor,
    requiredSpec
  };
}

export const IGNORED_ENV_KEYS = new Set([
  "DB",
  "DISPATCH_QUEUE",
  "HAZARD_KV",
  "HAZARD_STORAGE",
  "SQLITE_DB",
  "RUNTIME_MODE",
  "WEATHER_CHECK"
]);

const ENV_ACCESS_REGEX = /\b(?:process(?:\?\.|\.)env|env)(?:\?\.|\.)([A-Z][A-Z0-9_]*)\b/g;

const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m"
};

function walkJsFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsFiles(fullPath));
    } else if (entry.name.endsWith(".js") || entry.name.endsWith(".mjs")) {
      results.push(fullPath);
    }
  }
  return results;
}

export function scanServerEnvKeys(serverSrcDirs) {
  const dirs = Array.isArray(serverSrcDirs) ? serverSrcDirs : [serverSrcDirs];
  const keys = new Set();
  for (const dir of dirs) {
    for (const filePath of walkJsFiles(dir)) {
      const content = fs.readFileSync(filePath, "utf-8");
      ENV_ACCESS_REGEX.lastIndex = 0;
      for (let match = ENV_ACCESS_REGEX.exec(content); match !== null; match = ENV_ACCESS_REGEX.exec(content)) {
        const key = match[1];
        if (!IGNORED_ENV_KEYS.has(key)) {
          keys.add(key);
        }
      }
    }
  }
  return [...keys].sort();
}

export function parseEnvExampleKeys(envExamplePath) {
  const keys = new Set();
  if (!fs.existsSync(envExamplePath)) return keys;
  const lines = fs.readFileSync(envExamplePath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*#?\s*([A-Z][A-Z0-9_]*)\s*=/);
    if (match) {
      keys.add(match[1]);
    }
  }
  return keys;
}

export function parseSystemSpecEnvKeys(specPath) {
  const keys = new Set();
  if (!fs.existsSync(specPath)) return keys;
  const content = fs.readFileSync(specPath, "utf-8");
  const sectionStart = content.indexOf("### 2.1");
  if (sectionStart === -1) return keys;
  const sectionEnd = content.indexOf("### 2.2", sectionStart);
  const section = sectionEnd === -1 ? content.slice(sectionStart) : content.slice(sectionStart, sectionEnd);
  for (const line of section.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|/);
    if (match) {
      keys.add(match[1]);
    }
  }
  return keys;
}

export function checkEnvDocsDrift(rootDir = ROOT) {
  const serverKeys = scanServerEnvKeys([path.join(rootDir, "server", "src"), path.join(rootDir, "mcp")]);
  const envExampleKeys = parseEnvExampleKeys(path.join(rootDir, ".env.example"));
  const specKeys = parseSystemSpecEnvKeys(path.join(rootDir, "docs", "SYSTEM_SPECIFICATION.md"));

  const missingFromEnvExample = serverKeys.filter((k) => !envExampleKeys.has(k));
  const missingFromSpec = serverKeys.filter((k) => !specKeys.has(k));

  return {
    ok: missingFromEnvExample.length === 0 && missingFromSpec.length === 0,
    serverKeys,
    envExampleCount: envExampleKeys.size,
    specCount: specKeys.size,
    missingFromEnvExample,
    missingFromSpec
  };
}

function printEnvDocsDriftResult(result) {
  if (result.ok) {
    console.log(
      `  ${c.green}✔ Environment Docs Drift Check:${c.reset} All ${result.serverKeys.length} server/MCP env vars documented in .env.example (${result.envExampleCount}) and docs/SYSTEM_SPECIFICATION.md (${result.specCount})`
    );
    return 0;
  }

  let driftIssues = 0;
  if (result.missingFromEnvExample.length > 0) {
    console.log(
      `  ${c.red}✖ .env.example drift:${c.reset} Missing ${result.missingFromEnvExample.length} variable(s): ${result.missingFromEnvExample.join(", ")}`
    );
    driftIssues++;
  }
  if (result.missingFromSpec.length > 0) {
    console.log(
      `  ${c.red}✖ docs/SYSTEM_SPECIFICATION.md (Section 2.1) drift:${c.reset} Missing ${result.missingFromSpec.length} variable(s): ${result.missingFromSpec.join(", ")}`
    );
    driftIssues++;
  }
  return driftIssues;
}

function parseEnv() {
  return loadEnvFile(ENV_FILE, { precedence: "file-over-env" });
}

function runCli() {
  const docsOnly = process.argv.includes("--docs-only");

  console.log(`\n${c.cyan}${c.bold}======================================================================${c.reset}`);
  console.log(`${c.cyan}${c.bold}   🔍 REGION ALERTS MISSION CONTROL - CONFIGURATION VALIDATOR          ${c.reset}`);
  console.log(`${c.cyan}${c.bold}======================================================================${c.reset}\n`);

  const driftResult = checkEnvDocsDrift(ROOT);
  if (docsOnly) {
    const driftIssues = printEnvDocsDriftResult(driftResult);
    console.log(`\n----------------------------------------------------------------------`);
    if (driftIssues === 0) {
      console.log(`${c.green}${c.bold}  ✔ Environment documentation is in sync with server/src/ and mcp/.${c.reset}\n`);
      return;
    }
    console.log(
      `${c.red}${c.bold}  ✖ Environment documentation drift detected (${driftIssues} file(s) out of sync).${c.reset}\n`
    );
    process.exit(1);
  }

  const env = parseEnv();
  let issues = 0;
  let warnings = 0;

  // 1. Node runtime version check
  const requiredNodeMajor = resolveRequiredNodeMajor(ROOT);
  const nodeCheck = checkNodeRuntimeVersion(process.versions.node, requiredNodeMajor);
  if (nodeCheck.ok) {
    console.log(
      `  ${c.green}✔ Node.js Runtime:${c.reset} v${nodeCheck.currentVersion} (${nodeCheck.requiredSpec} requirement satisfied)`
    );
  } else {
    console.log(
      `  ${c.red}✖ Node.js Runtime:${c.reset} v${nodeCheck.currentVersion} (Requires Node ${nodeCheck.requiredSpec} for native SQLite & Web Crypto)`
    );
    issues++;
  }

  // 2. Core Security Keys
  if (env.ADMIN_API_KEY && env.ADMIN_API_KEY.length >= 16) {
    console.log(
      `  ${c.green}✔ ADMIN_API_KEY:${c.reset} Configured (${env.ADMIN_API_KEY.slice(0, 4)}... length: ${env.ADMIN_API_KEY.length})`
    );
  } else {
    console.log(
      `  ${c.red}✖ ADMIN_API_KEY:${c.reset} Missing or shorter than 16 characters. Master admin endpoints vulnerable.`
    );
    issues++;
  }

  if (env.BOOTSTRAP_ADMIN_EMAIL?.includes("@")) {
    console.log(`  ${c.green}✔ BOOTSTRAP_ADMIN_EMAIL:${c.reset} ${env.BOOTSTRAP_ADMIN_EMAIL}`);
  } else {
    console.log(
      `  ${c.yellow}⚠ BOOTSTRAP_ADMIN_EMAIL:${c.reset} Missing. Team login will not auto-promote initial safety officer.`
    );
    warnings++;
  }

  // 3. NOAA NWS Compliance
  if (env.NWS_CONTACT_EMAIL?.includes("@")) {
    console.log(`  ${c.green}✔ NWS_CONTACT_EMAIL:${c.reset} ${env.NWS_CONTACT_EMAIL} (NOAA User-Agent compliant)`);
  } else {
    console.log(
      `  ${c.yellow}⚠ NWS_CONTACT_EMAIL:${c.reset} Not specified. Defaults to bootstrap admin or emergency fallback.`
    );
    warnings++;
  }

  // 4. Team Login & Firebase Auth
  if (env.FIREBASE_PROJECT_ID) {
    const hasSa = !!env.FIREBASE_SERVICE_ACCOUNT || fs.existsSync(path.join(ROOT, "service-account.json"));
    const hasWebKey = !!env.FIREBASE_WEB_API_KEY;
    console.log(`  ${c.green}✔ FIREBASE_PROJECT_ID:${c.reset} ${env.FIREBASE_PROJECT_ID}`);
    if (hasSa) {
      console.log(`  ${c.green}✔ FIREBASE_SERVICE_ACCOUNT:${c.reset} Configured (FCM Push active)`);
    } else {
      console.log(`  ${c.yellow}⚠ FIREBASE_SERVICE_ACCOUNT:${c.reset} Missing. FCM push dispatch disabled.`);
      warnings++;
    }
    if (hasWebKey) {
      console.log(`  ${c.green}✔ FIREBASE_WEB_API_KEY:${c.reset} Configured (Google/Email web sign-in enabled)`);
    } else {
      console.log(
        `  ${c.yellow}⚠ FIREBASE_WEB_API_KEY:${c.reset} Missing. Web Team Sign-In will prompt for manual token.`
      );
      warnings++;
    }
  } else {
    console.log(`  ${c.dim}ℹ Firebase Auth:${c.reset} Disabled (Admin API key auth active)`);
  }

  // 5. Outbound Email Dispatch
  const emailProvider = (env.EMAIL_PROVIDER || "").toLowerCase();
  if (emailProvider === "ses" || emailProvider === "amazon_ses") {
    if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
      console.log(
        `  ${c.green}✔ EMAIL (Amazon SES):${c.reset} AWS SigV4 credentials configured (${env.AWS_REGION || "us-east-1"})`
      );
    } else {
      console.log(`  ${c.yellow}⚠ EMAIL (Amazon SES):${c.reset} AWS credentials missing in environment.`);
      warnings++;
    }
  } else if (emailProvider === "smtp") {
    if (env.SMTP_HOST) {
      console.log(`  ${c.green}✔ EMAIL (SMTP):${c.reset} Host ${env.SMTP_HOST}:${env.SMTP_PORT || 587}`);
    } else {
      console.log(`  ${c.yellow}⚠ EMAIL (SMTP):${c.reset} SMTP_HOST missing in environment.`);
      warnings++;
    }
  } else if (emailProvider === "resend" || emailProvider === "sendgrid" || emailProvider === "postmark") {
    console.log(`  ${c.green}✔ EMAIL (${emailProvider.toUpperCase()}):${c.reset} REST transport active`);
  } else {
    console.log(`  ${c.dim}ℹ EMAIL:${c.reset} Not configured or set to default fallback`);
  }

  // 6. Local Storage / Data Directory
  const dataDir = env.DATA_DIR || path.join(ROOT, "data");
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.accessSync(dataDir, fs.constants.W_OK);
    console.log(`  ${c.green}✔ DATA_DIR Storage:${c.reset} Writable (${dataDir})`);
  } catch (err) {
    console.log(`  ${c.red}✖ DATA_DIR Storage:${c.reset} Cannot write to ${dataDir}: ${err.message}`);
    issues++;
  }

  // 7. Documentation Drift Check
  issues += printEnvDocsDriftResult(driftResult);

  console.log(`\n----------------------------------------------------------------------`);
  if (issues === 0 && warnings === 0) {
    console.log(`${c.green}${c.bold}  🎉 Configuration is 100% healthy! Zero issues or warnings.${c.reset}\n`);
  } else if (issues === 0) {
    console.log(`${c.yellow}${c.bold}  ✔ Configuration is ready with ${warnings} optional warning(s).${c.reset}\n`);
  } else {
    console.log(
      `${c.red}${c.bold}  ✖ Found ${issues} critical issue(s) that must be addressed before running.${c.reset}\n`
    );
    process.exit(1);
  }
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  runCli();
}
