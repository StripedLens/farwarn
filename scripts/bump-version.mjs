#!/usr/bin/env node
// scripts/bump-version.mjs
// Automated version incrementing: starts at 1.1, increments by 0.1 (.1) per deploy/push

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT_DIR = process.cwd();
const VERSION_FILE = path.join(ROOT_DIR, "version.json");
const HTML_FILE = path.join(ROOT_DIR, "web", "index.html");
const JS_FILE = path.join(ROOT_DIR, "web", "app.js");

export function bumpVersion(forceVersion = null) {
  let versionConfig = { version: "1.1", initial: true };
  if (fs.existsSync(VERSION_FILE)) {
    try {
      versionConfig = JSON.parse(fs.readFileSync(VERSION_FILE, "utf-8"));
    } catch (_) {}
  }

  let targetVersion = versionConfig.version || "1.1";

  if (forceVersion) {
    targetVersion = forceVersion.trim().replace(/^v/i, "");
    versionConfig.initial = false;
  } else if (process.env.BUILD_VERSION) {
    targetVersion = process.env.BUILD_VERSION.trim().replace(/^v/i, "");
    versionConfig.initial = false;
  } else if (versionConfig.initial) {
    // First deployment/run preserves configured start version (1.1)
    targetVersion = versionConfig.version || "1.1";
    versionConfig.initial = false;
  } else {
    // Increment minor version by 1 (.1 at a time: 1.1 -> 1.2 -> 1.3 ... -> 1.9 -> 1.10)
    // Preserves major version unless manually set to v2, etc.
    const parts = String(versionConfig.version || "1.1").split(".");
    const major = parts[0] || "1";
    const minor = parseInt(parts[1] || "1", 10);
    targetVersion = `${major}.${minor + 1}`;
  }

  versionConfig.version = targetVersion;
  fs.writeFileSync(VERSION_FILE, `${JSON.stringify(versionConfig, null, 2)}\n`, "utf-8");
  console.log(`\n🏷️  Application Version: v${targetVersion}`);

  // Inject version into web/index.html
  if (fs.existsSync(HTML_FILE)) {
    let html = fs.readFileSync(HTML_FILE, "utf-8");
    html = html.replace(/id="footer-version-badge"[^>]*>v[^<]*</g, `id="footer-version-badge">v${targetVersion}<`);
    html = html.replace(/id="diag-version-badge"[^>]*>v[^<]*</g, `id="diag-version-badge">v${targetVersion}<`);
    html = html.replace(/app\.js\?v=[^"']+/g, `app.js?v=${targetVersion}`);
    html = html.replace(/style\.css\?v=[^"']+/g, `style.css?v=${targetVersion}`);
    fs.writeFileSync(HTML_FILE, html, "utf-8");
  }

  // Inject version into web/app.js
  if (fs.existsSync(JS_FILE)) {
    let js = fs.readFileSync(JS_FILE, "utf-8");
    if (js.includes("const APP_VERSION =")) {
      js = js.replace(/const APP_VERSION = "[^"]*";/, `const APP_VERSION = "${targetVersion}";`);
    } else {
      js = `const APP_VERSION = "${targetVersion}";\n${js}`;
    }
    fs.writeFileSync(JS_FILE, js, "utf-8");
  }

  // Inject version into web/src/constants.js if modular source exists
  const CONSTANTS_FILE = path.join(ROOT_DIR, "web", "src", "constants.js");
  if (fs.existsSync(CONSTANTS_FILE)) {
    let c = fs.readFileSync(CONSTANTS_FILE, "utf-8");
    if (c.includes("APP_VERSION =")) {
      c = c.replace(/APP_VERSION = "[^"]*";/, `APP_VERSION = "${targetVersion}";`);
      fs.writeFileSync(CONSTANTS_FILE, c, "utf-8");
    }
  }

  // Inject version into docs/pipeline_explorer.html (synced to web/pipeline_explorer.html by sync-ui.mjs)
  const PIPELINE_HTML_FILE = path.join(ROOT_DIR, "docs", "pipeline_explorer.html");
  if (fs.existsSync(PIPELINE_HTML_FILE)) {
    let pHtml = fs.readFileSync(PIPELINE_HTML_FILE, "utf-8");
    pHtml = pHtml.replace(
      /id="pipeline-version-badge"[^>]*>v[^<]*</g,
      `id="pipeline-version-badge">v${targetVersion}<`
    );
    fs.writeFileSync(PIPELINE_HTML_FILE, pHtml, "utf-8");
  }

  // Synchronize Flutter client/pubspec.yaml (SemVer X.Y.Z+build) and UpdateService defaultVersion
  const semverParts = String(targetVersion).split(".");
  const flutterSemver =
    semverParts.length >= 3
      ? `${semverParts[0]}.${semverParts[1]}.${semverParts[2]}`
      : `${semverParts[0] || "1"}.${semverParts[1] || "0"}.0`;

  let flutterBuild = null;
  const PUBSPEC_FILE = path.join(ROOT_DIR, "client", "pubspec.yaml");
  if (fs.existsSync(PUBSPEC_FILE)) {
    let pubspec = fs.readFileSync(PUBSPEC_FILE, "utf-8");
    // Android rejects an update whose versionCode is lower, so every bump raises the build number.
    pubspec = pubspec.replace(/^version:\s*[^\s+]+(?:\+(\d+))?$/m, (_match, build) => {
      flutterBuild = Number(build || 0) + 1;
      return `version: ${flutterSemver}+${flutterBuild}`;
    });
    fs.writeFileSync(PUBSPEC_FILE, pubspec, "utf-8");
  }

  const UPDATE_SERVICE_FILE = path.join(ROOT_DIR, "client", "lib", "services", "update_service.dart");
  if (fs.existsSync(UPDATE_SERVICE_FILE)) {
    let updateDart = fs.readFileSync(UPDATE_SERVICE_FILE, "utf-8");
    updateDart = updateDart.replace(
      /String\.fromEnvironment\('APP_VERSION',\s*defaultValue:\s*'[^']*'\)/,
      `String.fromEnvironment('APP_VERSION', defaultValue: '${flutterSemver}')`
    );
    if (flutterBuild !== null) {
      updateDart = updateDart.replace(
        /int\.fromEnvironment\('APP_BUILD',\s*defaultValue:\s*\d+\)/,
        `int.fromEnvironment('APP_BUILD', defaultValue: ${flutterBuild})`
      );
    }
    fs.writeFileSync(UPDATE_SERVICE_FILE, updateDart, "utf-8");
  }

  // Synchronize Android release build example and UpdateService fallback note in client/README.md
  const CLIENT_README_FILE = path.join(ROOT_DIR, "client", "README.md");
  if (fs.existsSync(CLIENT_README_FILE)) {
    let clientReadme = fs.readFileSync(CLIENT_README_FILE, "utf-8");
    clientReadme = clientReadme.replace(/--build-name="[^"]*"/g, `--build-name="${flutterSemver}"`);
    clientReadme = clientReadme.replace(
      /--dart-define="APP_VERSION=[^"]*"/g,
      `--dart-define="APP_VERSION=${flutterSemver}"`
    );
    if (flutterBuild !== null) {
      clientReadme = clientReadme.replace(/--build-number="\d+"/g, `--build-number="${flutterBuild}"`);
      clientReadme = clientReadme.replace(
        /--dart-define="APP_BUILD=\d+"/g,
        `--dart-define="APP_BUILD=${flutterBuild}"`
      );
      clientReadme = clientReadme.replace(
        /defaulting to `[^`]+` and `\d+` in `client\/lib\/services\/update_service\.dart`/,
        `defaulting to \`${flutterSemver}\` and \`${flutterBuild}\` in \`client/lib/services/update_service.dart\``
      );
    }
    fs.writeFileSync(CLIENT_README_FILE, clientReadme, "utf-8");
  }

  // Synchronize Versioning Policy table in docs/OPERATIONS_AND_DEPLOYMENT.md
  const OPS_DOC_FILE = path.join(ROOT_DIR, "docs", "OPERATIONS_AND_DEPLOYMENT.md");
  if (fs.existsSync(OPS_DOC_FILE)) {
    let opsDoc = fs.readFileSync(OPS_DOC_FILE, "utf-8");
    opsDoc = opsDoc.replace(
      /(\|\s*\[`version\.json`\]\(\.\.\/version\.json\)\s*\|\s*`)[^`]+(`)/,
      `$1${targetVersion}$2`
    );
    if (flutterBuild !== null) {
      opsDoc = opsDoc.replace(
        /(\|\s*\[`client\/pubspec\.yaml`\]\(\.\.\/client\/pubspec\.yaml\)\s*\|\s*`)[^`]+(`)/,
        `$1${flutterSemver}+${flutterBuild}$2`
      );
      opsDoc = opsDoc.replace(/(\(`)[^`]+(`\s+becomes\s+`)[^`]+(`\))/, `$1${targetVersion}$2${flutterSemver}+N$3`);
    }
    opsDoc = opsDoc.replace(
      /(\|\s*\[`mcp\/server\.mjs`\]\(\.\.\/mcp\/server\.mjs\)\s*\|\s*`)[^`]+(`)/,
      `$1${targetVersion}$2`
    );
    opsDoc = opsDoc.replace(/(\(returning\s+`)[^`]+(`,\s*with fallback\s+`0\.0\.0`)/, `$1${targetVersion}$2`);
    fs.writeFileSync(OPS_DOC_FILE, opsDoc, "utf-8");
  }

  // Synchronize compiled UI into server/src/ui.js
  console.log("Synchronizing web assets into server/src/ui.js...");
  try {
    execSync("node scripts/sync-ui.mjs", { cwd: ROOT_DIR, stdio: "inherit" });
  } catch (err) {
    console.error("Failed to run sync-ui.mjs:", err.message);
    throw err;
  }

  return targetVersion;
}

// Direct execution from CLI
if (process.argv[1]?.endsWith("bump-version.mjs")) {
  const setVersionIdx = process.argv.indexOf("--set-version");
  const forceVersion = setVersionIdx !== -1 && process.argv[setVersionIdx + 1] ? process.argv[setVersionIdx + 1] : null;
  try {
    bumpVersion(forceVersion);
  } catch (err) {
    console.error("❌ Version bump failed:", err?.message || err);
    process.exit(1);
  }
}
