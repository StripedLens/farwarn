#!/usr/bin/env node
// scripts/deploy.mjs
// Emergency local deployment runner with clean-tree and verification gates.
// Version bumps are intentionally decoupled (run `npm run version:bump` and commit before deploying).

import { execFileSync, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./env-utils.mjs";

const ROOT_DIR = process.cwd();
const SERVER_DIR = path.join(ROOT_DIR, "server");
const ENV_FILE = path.join(ROOT_DIR, ".env");
const VERSION_FILE = path.join(ROOT_DIR, "version.json");
const WRANGLER_FILE = path.join(SERVER_DIR, "wrangler.toml");
const WRANGLER_TEMPLATE_FILE = path.join(SERVER_DIR, "wrangler.example.toml");

/**
 * Validates that the local, untracked `server/wrangler.toml` exists before deployment.
 *
 * @param {string} [wranglerPath=WRANGLER_FILE]
 * @param {string} [templatePath=WRANGLER_TEMPLATE_FILE]
 * @returns {{ ok: boolean, message?: string }}
 */
export function checkWranglerConfig(wranglerPath = WRANGLER_FILE, templatePath = WRANGLER_TEMPLATE_FILE) {
  if (fs.existsSync(wranglerPath)) {
    return { ok: true };
  }
  const relWrangler = path.relative(ROOT_DIR, wranglerPath) || "server/wrangler.toml";
  const relTemplate = path.relative(ROOT_DIR, templatePath) || "server/wrangler.example.toml";
  return {
    ok: false,
    message: [
      `❌ Missing local Wrangler configuration: ${relWrangler}`,
      "   server/wrangler.toml is intentionally untracked so live KV IDs and custom domains are never committed.",
      "   Run `npm run setup` to bootstrap server/wrangler.toml and provision HAZARD_KV automatically,",
      `   or copy ${relTemplate} to ${relWrangler} and replace HAZARD_KV_ID_PLACEHOLDER with your KV namespace ID.`
    ].join("\n")
  };
}

/**
 * Verifies that the git working tree has no uncommitted changes before an emergency local deploy.
 * Skips when `rootDir` is not a git repository (e.g., isolated test fixtures).
 *
 * @param {string} [rootDir=ROOT_DIR]
 * @returns {{ ok: boolean, skipped?: boolean, message?: string }}
 */
export function checkCleanGitTree(rootDir = ROOT_DIR) {
  if (!fs.existsSync(path.join(rootDir, ".git"))) {
    return { ok: true, skipped: true };
  }

  let statusOutput = "";
  try {
    statusOutput = execFileSync("git", ["status", "--porcelain"], {
      cwd: rootDir,
      encoding: "utf-8"
    }).trim();
  } catch (err) {
    return {
      ok: false,
      message: `❌ Failed to verify git working tree status: ${err.message}`
    };
  }

  if (statusOutput) {
    return {
      ok: false,
      message: [
        "❌ Git working tree is dirty. Emergency local deploys require a clean, committed revision.",
        "   Commit or stash your changes first (for version bumps, run `npm run version:bump` and commit before deploying).",
        statusOutput
      ].join("\n")
    };
  }

  return { ok: true, skipped: false };
}

/**
 * Runs the verification gate (`npm run verify`) before publishing the Worker.
 * Falls back to `scripts/verify.mjs` or `scripts/sync-ui.mjs` in minimal test fixtures
 * that do not include a root `package.json`.
 *
 * @param {string} [rootDir=ROOT_DIR]
 */
export function runVerificationGate(rootDir = ROOT_DIR) {
  const pkgPath = path.join(rootDir, "package.json");
  const verifyScript = path.join(rootDir, "scripts", "verify.mjs");
  const syncUiScript = path.join(rootDir, "scripts", "sync-ui.mjs");

  let hasVerifyScript = false;
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
      hasVerifyScript = Boolean(pkg?.scripts?.verify);
    } catch (_) {}
  }

  if (hasVerifyScript) {
    console.log("Running verification suite (`npm run verify`) before deployment...");
    execSync("npm run verify", { cwd: rootDir, stdio: "inherit" });
    return;
  }

  if (fs.existsSync(verifyScript)) {
    console.log("Running verification script (`node scripts/verify.mjs`) before deployment...");
    execFileSync(process.execPath, [verifyScript], { cwd: rootDir, stdio: "inherit" });
    return;
  }

  if (fs.existsSync(syncUiScript)) {
    console.log("Synchronizing web assets (`node scripts/sync-ui.mjs`) before deployment...");
    execFileSync(process.execPath, [syncUiScript], { cwd: rootDir, stdio: "inherit" });
  }
}

function readCurrentVersion(versionFile = VERSION_FILE) {
  if (!fs.existsSync(versionFile)) {
    return "unknown";
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(versionFile, "utf-8"));
    return parsed?.version || "unknown";
  } catch (_) {
    return "unknown";
  }
}

function main() {
  // Reject inline version mutation flags so version files are always bumped and committed cleanly
  if (process.argv.includes("--set-version") || process.argv.includes("--bump-version")) {
    console.error("❌ Version bumping is decoupled from `npm run deploy` to prevent dirty working-tree releases.");
    console.error(
      "   Run `npm run version:bump` (or `node scripts/bump-version.mjs --set-version <ver>`), commit the updated version files, and then deploy."
    );
    process.exit(1);
  }

  // 0. Ensure local untracked server/wrangler.toml exists before running checks or deploying
  const wranglerCheck = checkWranglerConfig(WRANGLER_FILE, WRANGLER_TEMPLATE_FILE);
  if (!wranglerCheck.ok) {
    console.error(wranglerCheck.message);
    process.exit(1);
  }

  // 1. Ensure git working tree is clean so deployments always map to a committed revision
  const gitCheck = checkCleanGitTree(ROOT_DIR);
  if (!gitCheck.ok) {
    console.error(gitCheck.message);
    process.exit(1);
  }

  // 2. Run verification gate (`npm run verify`) before invoking Wrangler
  try {
    runVerificationGate(ROOT_DIR);
  } catch (err) {
    console.error("\n❌ Verification failed. Aborting deployment:", err.message);
    process.exit(1);
  }

  const targetVersion = readCurrentVersion(VERSION_FILE);

  // 3. Load .env (with process.env taking precedence)
  const env = loadEnvFile(ENV_FILE, { precedence: "env-over-file" });
  const token = env.CLOUDFLARE_API_TOKEN;

  if (!token) {
    console.error("❌ CLOUDFLARE_API_TOKEN not found in environment or .env file.");
    console.error("Please set CLOUDFLARE_API_TOKEN in .env or run: npm run setup");
    process.exit(1);
  }

  console.log(
    `Deploying worker v${targetVersion} to Cloudflare Edge using CLOUDFLARE_API_TOKEN (emergency local deploy)...`
  );
  try {
    execSync("npx wrangler deploy", {
      cwd: SERVER_DIR,
      stdio: "inherit",
      env: { ...process.env, CLOUDFLARE_API_TOKEN: token }
    });
    console.log(`\n✓ Worker deployment complete for v${targetVersion}!`);
  } catch (err) {
    console.error("\n❌ Deployment failed:", err.message);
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
