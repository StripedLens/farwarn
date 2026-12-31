// server/tests/doc-sync.test.js
// Offline, deterministic doc-sync verification suite using Node.js built-ins only.
// Ensures structured documentation tables, KV schemas, banned stale strings, and
// markdown links stay strictly aligned with server/src/pipeline-metadata.js.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import {
  GMPE_CONSTANTS,
  USGS_SEVERITY_TIERS,
  FEED_ENDPOINTS,
  FEED_DEFAULTS,
  ACTIVE_KV_SCHEMA_KEYS,
  AUTH_POLICY,
  SCHEDULED_FEED_CADENCES,
  MAP_ONLY_PROVIDERS,
  SPAGHETTI_TRACK_METADATA,
  ALL_CLEAR_PREFIXES,
  NIFC_QUERY_FIELDS,
  BANNED_DOC_STRINGS
} from "../src/pipeline-metadata.js";
import { DEFAULT_CONFIG } from "../src/config.js";
import { auditContractParity, getMarkdownFilesToScan, scanDocHygiene } from "../../scripts/audit-api-docs.mjs";
import { parseSystemSpecEnvKeys } from "../../scripts/check-config.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function listWebSrcFiles(repoRoot = REPO_ROOT) {
  const webSrcDir = path.join(repoRoot, "web", "src");
  const results = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".js")) {
        results.push(path.relative(webSrcDir, fullPath).replace(/\\/g, "/"));
      }
    }
  }
  walk(webSrcDir);
  return results.sort();
}

export function listClientLibEntries(repoRoot = REPO_ROOT) {
  const clientLibDir = path.join(repoRoot, "client", "lib");
  return fs
    .readdirSync(clientLibDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || (entry.isFile() && entry.name.endsWith(".dart")))
    .map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name))
    .sort();
}

export function extractChangelogUnreleasedSection(changelogContent) {
  const text = String(changelogContent || "");
  const startMatch = text.match(/^##\s+\[Unreleased\]\s*$/m);
  if (!startMatch || startMatch.index === undefined) {
    return "";
  }
  const afterHeader = text.slice(startMatch.index + startMatch[0].length);
  const nextReleaseMatch = afterHeader.match(/^##\s+\[[^\]]+\]/m);
  return nextReleaseMatch && nextReleaseMatch.index !== undefined
    ? afterHeader.slice(0, nextReleaseMatch.index)
    : afterHeader;
}

export function validateDocInventories({
  docs,
  serverTestFiles,
  webTestFiles,
  clientTestFiles,
  scriptFiles,
  webSrcFiles
}) {
  const errors = [];
  const serverCount = serverTestFiles.length;
  const webCount = webTestFiles.length;
  const totalNodeCount = serverCount + webCount;
  const clientCount = clientTestFiles.length;
  const scriptCount = scriptFiles.filter((f) => f.endsWith(".mjs")).length;

  const readme = docs["README.md"] || "";
  const opsDoc = docs["docs/OPERATIONS_AND_DEPLOYMENT.md"] || "";
  const frontendDoc = docs["docs/FRONTEND_ARCHITECTURE.md"] || "";
  const webReadme = docs["web/README.md"] || "";
  const changelog = docs["CHANGELOG.md"] || "";

  // 1. README.md counts
  if (!new RegExp(`all\\s+(?:\\*\\*)?${totalNodeCount}(?:\\*\\*)?\\s+Node\\.js\\s+test\\s+suites`).test(readme)) {
    errors.push(`README.md: expected total Node.js test suite count of ${totalNodeCount}`);
  }
  if (!new RegExp(`Native node:test suites \\(${serverCount} files:`).test(readme)) {
    errors.push(`README.md: expected server/tests/ suite count of ${serverCount}`);
  }
  if (!new RegExp(`\\b${webCount}\\s+Node-native frontend test suites\\b`).test(readme)) {
    errors.push(`README.md: expected web/tests/ suite count of ${webCount}`);
  }
  if (!new RegExp(`Automation Utilities \\(\`scripts/\`,\\s*${scriptCount}\\s+files\\)`).test(readme)) {
    errors.push(`README.md: expected scripts/ utility count of ${scriptCount}`);
  }
  if (!new RegExp(`\\b${clientCount}\\s+test files in client/test/`).test(readme)) {
    errors.push(`README.md: expected client/test/ file count of ${clientCount}`);
  }

  // 2. docs/OPERATIONS_AND_DEPLOYMENT.md counts and server/tests/ file listings
  if (!new RegExp(`Run all\\s+\\*\\*${totalNodeCount}\\*\\*\\s+native Node\\.js test suites`).test(opsDoc)) {
    errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: expected total Node.js test suite count of ${totalNodeCount}`);
  }
  if (!new RegExp(`Executes the exact same\\s+\\*\\*${totalNodeCount}\\*\\*\\s+Node\\.js test files`).test(opsDoc)) {
    errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: expected verify pipeline Node.js test count of ${totalNodeCount}`);
  }
  if (!new RegExp(`Server & Tooling Suites \\(\`server/tests/\`,\\s*${serverCount}\\s+files\\)`).test(opsDoc)) {
    errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: expected server/tests/ count of ${serverCount}`);
  }
  for (const testFile of serverTestFiles) {
    if (!opsDoc.includes(`server/tests/${testFile}`)) {
      errors.push(
        `docs/OPERATIONS_AND_DEPLOYMENT.md: missing server/tests/${testFile} (expected all ${serverCount} suites)`
      );
    }
  }
  if (!new RegExp(`Web Command Center Suites \\(\`web/tests/\`,\\s*${webCount}\\s+files\\)`).test(opsDoc)) {
    errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: expected web/tests/ count of ${webCount}`);
  }
  if (!new RegExp(`Flutter Client Suite \\(\`client/test/\`,\\s*${clientCount}\\s+files\\)`).test(opsDoc)) {
    errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: expected client/test/ file count of ${clientCount}`);
  }

  // 3. docs/FRONTEND_ARCHITECTURE.md and web/README.md web/tests/ and total Node.js suite counts and listings
  if (!new RegExp(`all\\s+${totalNodeCount}\\s+Node\\.js\\s+test\\s+suites`).test(frontendDoc)) {
    errors.push(`docs/FRONTEND_ARCHITECTURE.md: expected total Node.js test suite count of ${totalNodeCount}`);
  }
  if (!new RegExp(`all\\s+${webCount}\\s+Node-native frontend test suites`).test(frontendDoc)) {
    errors.push(`docs/FRONTEND_ARCHITECTURE.md: expected web/tests/ suite count of ${webCount}`);
  }
  for (const testFile of webTestFiles) {
    if (!frontendDoc.includes(`web/tests/${testFile}`)) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: missing web/tests/${testFile} (expected all ${webCount} suites)`);
    }
  }
  if (webReadme && !new RegExp(`\\b${totalNodeCount}\\s+Node\\.js\\s+(?:test\\s+)?suites\\b`).test(webReadme)) {
    errors.push(`web/README.md: expected total Node.js test suite count of ${totalNodeCount}`);
  }
  if (!new RegExp(`all\\s+${webCount}\\s+Node-native\\s+web/tests/\\s+suites`).test(webReadme)) {
    errors.push(`web/README.md: expected web/tests/ suite count of ${webCount}`);
  }

  // 4. web/src/ ES module counts in README.md, docs/FRONTEND_ARCHITECTURE.md, and web/README.md
  if (Array.isArray(webSrcFiles)) {
    const webSrcCount = webSrcFiles.length;
    if (!new RegExp(`\\*\\*${webSrcCount}\\s+modular ES modules\\*\\*`).test(readme)) {
      errors.push(`README.md: expected web/src/ ES module count of ${webSrcCount}`);
    }
    if (!new RegExp(`#\\s*${webSrcCount}\\s+client ES modules\\b`).test(readme)) {
      errors.push(`README.md: expected directory map web/src/ ES module count of ${webSrcCount}`);
    }
    if (!new RegExp(`Module Layout \\(\`web/src/\`,\\s*${webSrcCount}\\s+ES Modules\\)`).test(frontendDoc)) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: expected web/src/ ES module count of ${webSrcCount}`);
    }
    if (webReadme && !new RegExp(`\\*\\*${webSrcCount}\\s+native ES modules\\*\\*`).test(webReadme)) {
      errors.push(`web/README.md: expected web/src/ ES module count of ${webSrcCount}`);
    }
  }

  // 5. CHANGELOG.md [Unreleased] inventory counts (scoped strictly to [Unreleased] so historical releases stay immutable)
  if (changelog) {
    const unreleased = extractChangelogUnreleasedSection(changelog);
    if (!unreleased) {
      errors.push("CHANGELOG.md: missing [Unreleased] section");
    } else {
      if (!new RegExp(`\\b${scriptCount}\\s+\`scripts/\\*\\.mjs\`\\s+utilities\\b`).test(unreleased)) {
        errors.push(`CHANGELOG.md [Unreleased]: expected scripts/*.mjs utility count of ${scriptCount}`);
      }
      if (!new RegExp(`\\b${totalNodeCount}\\s+Node\\.js\\s+test\\s+suites\\b`).test(unreleased)) {
        errors.push(`CHANGELOG.md [Unreleased]: expected total Node.js test suite count of ${totalNodeCount}`);
      }
      if (!new RegExp(`\\b${clientCount}\\s+Flutter\\s+test\\s+files\\b`).test(unreleased)) {
        errors.push(`CHANGELOG.md [Unreleased]: expected Flutter test file count of ${clientCount}`);
      }
    }
  }

  // 6. Reject stale hardcoded 2.44.0 MCP version string and removed flyout-basemap references across docs
  for (const [relPath, content] of Object.entries(docs)) {
    if (/\b2\.44\.0\b/.test(content)) {
      errors.push(`Stale hardcoded MCP version "2.44.0" found in ${relPath}`);
    }
    if (/\bflyout-basemap\b/i.test(content)) {
      errors.push(`Removed "flyout-basemap" reference found in ${relPath}`);
    }
  }

  return errors;
}

export function listTrackedGraftFiles(repoRoot = REPO_ROOT) {
  const output = execFileSync("git", ["ls-files", "--", "graft"], {
    cwd: repoRoot,
    encoding: "utf8"
  });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Validates that no files under graft/ are tracked in git.
 */
export function validateNoTrackedGraftFiles(trackedFiles) {
  const errors = [];
  for (const filePath of trackedFiles) {
    const normalized = String(filePath).replace(/\\/g, "/");
    if (normalized === "graft" || normalized.startsWith("graft/")) {
      errors.push(
        `Tracked file "${normalized}" under graft/ is forbidden; graft/ is generated locally on demand and must remain gitignored.`
      );
    }
  }
  return errors;
}

export const ANDROID_GOOGLE_SERVICES_PATH = "client/android/app/google-services.json";
export const ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH = "client/android/app/google-services.example.json";

export function listTrackedGoogleServicesFiles(repoRoot = REPO_ROOT) {
  const output = execFileSync("git", ["ls-files", "--", ANDROID_GOOGLE_SERVICES_PATH], {
    cwd: repoRoot,
    encoding: "utf8"
  });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function listTrackedPrAssetsFiles(repoRoot = REPO_ROOT) {
  const output = execFileSync("git", ["ls-files", "--", "pr-assets"], {
    cwd: repoRoot,
    encoding: "utf8"
  });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function isPathGitIgnored(relPath, repoRoot = REPO_ROOT) {
  try {
    execFileSync("git", ["check-ignore", "--no-index", "-q", relPath], {
      cwd: repoRoot,
      stdio: "ignore"
    });
    return true;
  } catch (err) {
    if (err && err.status === 1) {
      return false;
    }
    throw err;
  }
}

export function validateGoogleServicesHygiene({ trackedFiles, isIgnored, exampleJsonContent }) {
  const errors = [];
  for (const filePath of trackedFiles || []) {
    const normalized = String(filePath).replace(/\\/g, "/");
    if (normalized === ANDROID_GOOGLE_SERVICES_PATH) {
      errors.push(
        `Tracked file "${ANDROID_GOOGLE_SERVICES_PATH}" is forbidden; live Firebase credentials must remain untracked and gitignored.`
      );
    }
  }

  if (!isIgnored) {
    errors.push(
      `"${ANDROID_GOOGLE_SERVICES_PATH}" must be excluded by .gitignore so live Firebase credentials cannot be committed accidentally.`
    );
  }

  if (typeof exampleJsonContent !== "string" || !exampleJsonContent.trim()) {
    errors.push(`Missing or empty "${ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH}" template file.`);
    return errors;
  }

  if (/AIzaSy[0-9A-Za-z_-]*/.test(exampleJsonContent)) {
    errors.push(`"${ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH}" must not contain live Google API keys matching "AIzaSy".`);
  }

  try {
    const parsed = JSON.parse(exampleJsonContent);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      errors.push(`"${ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH}" must be a JSON object.`);
    } else {
      if (!parsed.project_info || typeof parsed.project_info !== "object") {
        errors.push(`"${ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH}" is missing required "project_info" object.`);
      }
      if (!Array.isArray(parsed.client) || parsed.client.length === 0) {
        errors.push(`"${ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH}" is missing required non-empty "client" array.`);
      }
    }
  } catch (err) {
    errors.push(`"${ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH}" is not valid JSON: ${err.message}`);
  }
  return errors;
}

/**
 * Validates that no files under pr-assets/ are tracked in git.
 */
export function validateNoTrackedPrAssetsFiles(trackedFiles) {
  const errors = [];
  for (const filePath of trackedFiles) {
    const normalized = String(filePath).replace(/\\/g, "/");
    if (normalized === "pr-assets" || normalized.startsWith("pr-assets/")) {
      errors.push(
        `Tracked file "${normalized}" under pr-assets/ is forbidden; PR verification media must be uploaded as ephemeral GitHub Actions artifacts (<= 14 days retention).`
      );
    }
  }
  return errors;
}

export function listTrackedClientBinaryAssets(repoRoot = REPO_ROOT) {
  const output = execFileSync("git", ["ls-files", "--", "client"], {
    cwd: repoRoot,
    encoding: "utf8"
  });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /\.(png|jpg|jpeg|webp|ico|wav|mp3|ogg|mp4|gif|svg|ttf|otf)$/i.test(line));
}

export function validatePrMediaWorkflowAndRulesets(repoRoot = REPO_ROOT) {
  const errors = [];

  const gitignorePath = path.join(repoRoot, ".gitignore");
  const gitignore = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, "utf8") : "";
  if (!/^\s*pr-assets\/\s*$/m.test(gitignore)) {
    errors.push('.gitignore must ignore "pr-assets/" to prevent accidental commits of PR media.');
  }

  const workflowPath = path.join(repoRoot, ".github", "workflows", "pr-verification.yml");
  if (!fs.existsSync(workflowPath)) {
    errors.push("Missing .github/workflows/pr-verification.yml for ephemeral PR verification media.");
  } else {
    const workflow = fs.readFileSync(workflowPath, "utf8");
    if (!/uses:\s*actions\/upload-artifact@(?:v\d+|[0-9a-f]{40})/.test(workflow)) {
      errors.push(".github/workflows/pr-verification.yml must use actions/upload-artifact.");
    }
    const retentionMatch = workflow.match(/retention-days:\s*(\d+)/);
    if (!retentionMatch) {
      errors.push(".github/workflows/pr-verification.yml must set retention-days on uploaded PR media artifacts.");
    } else {
      const days = Number(retentionMatch[1]);
      if (!Number.isInteger(days) || days < 1 || days > 14) {
        errors.push(`.github/workflows/pr-verification.yml retention-days must be between 1 and 14 (found ${days}).`);
      }
    }
    if (!/MAX_CAPTURE_BYTES/.test(workflow)) {
      errors.push(".github/workflows/pr-verification.yml must enforce a per-capture size cap (MAX_CAPTURE_BYTES).");
    }
    if (!/stitch\/pr-assets/.test(workflow)) {
      errors.push(".github/workflows/pr-verification.yml must reject pushes/PRs on stitch/pr-assets.");
    }
    if (!/git ls-files -- pr-assets/.test(workflow) || !/git diff --name-only [^\n]* -- pr-assets/.test(workflow)) {
      errors.push(".github/workflows/pr-verification.yml must reject files under pr-assets/ in pull requests.");
    }
    if (!/createComment/.test(workflow)) {
      errors.push(
        ".github/workflows/pr-verification.yml must post a PR comment linking to the ephemeral artifact summary."
      );
    }
    const mediaJobMatch = workflow.match(/^ {2}pr-verification-media:[\s\S]*?^\s{4}steps:/m);
    const mediaJobHeader = mediaJobMatch ? mediaJobMatch[0] : "";
    if (
      !mediaJobHeader ||
      !/workflow_dispatch/.test(mediaJobHeader) ||
      !/contains\(\s*github\.event\.pull_request\.labels\.\*\.name\s*,\s*['"]capture-media['"]\s*\)/.test(
        mediaJobHeader
      )
    ) {
      errors.push(
        ".github/workflows/pr-verification.yml must gate pr-verification-media on workflow_dispatch or the capture-media PR label."
      );
    }
    const commentStepMatch = workflow.match(
      /- name:\s*Post or update PR comment[\s\S]*?uses:\s*actions\/github-script@(?:v\d+|[0-9a-f]{40})/
    );
    const commentStepHeader = commentStepMatch ? commentStepMatch[0] : "";
    if (!commentStepHeader || !/steps\.media_audit\.outputs\.file_count\s*!=\s*['"]0['"]/.test(commentStepHeader)) {
      errors.push(
        ".github/workflows/pr-verification.yml must require steps.media_audit.outputs.file_count != '0' before posting a PR comment."
      );
    }
  }

  const cleanupWorkflowPath = path.join(repoRoot, ".github", "workflows", "cleanup-pr-assets-branch.yml");
  if (!fs.existsSync(cleanupWorkflowPath)) {
    errors.push("Missing .github/workflows/cleanup-pr-assets-branch.yml for safe deletion of origin/stitch/pr-assets.");
  } else {
    const cleanup = fs.readFileSync(cleanupWorkflowPath, "utf8");
    if (!/^\s*push:\s*$/m.test(cleanup) || !/stitch\/pr-assets/.test(cleanup) || !/\*\*\/pr-assets\*/.test(cleanup)) {
      errors.push(
        ".github/workflows/cleanup-pr-assets-branch.yml must define a push trigger targeting stitch/pr-assets and **/pr-assets*."
      );
    }
    if (!/^\s*schedule:\s*$/m.test(cleanup) || !/^\s*-\s*cron:\s*["'][^"']+["']/m.test(cleanup)) {
      errors.push(".github/workflows/cleanup-pr-assets-branch.yml must define a daily schedule cron trigger.");
    }
    if (!/^\s*workflow_dispatch:\s*$/m.test(cleanup) || !/\bdry_run\b/.test(cleanup)) {
      errors.push(
        ".github/workflows/cleanup-pr-assets-branch.yml must preserve manual workflow_dispatch with dry_run."
      );
    }
    if (!/contents:\s*write/.test(cleanup)) {
      errors.push(".github/workflows/cleanup-pr-assets-branch.yml must request contents: write permission.");
    }
    if (!/git tag --contains/.test(cleanup) || !/merge-base --is-ancestor/.test(cleanup)) {
      errors.push(
        ".github/workflows/cleanup-pr-assets-branch.yml must verify main and tag reachability before deleting stitch/pr-assets."
      );
    }
    if (!/git push origin --delete/.test(cleanup) || !/git ls-remote/.test(cleanup)) {
      errors.push(
        ".github/workflows/cleanup-pr-assets-branch.yml must delete verified remote refs and confirm removal with git ls-remote."
      );
    }
    if (!/GITHUB_STEP_SUMMARY/.test(cleanup) || !/\.github\/workflows\/pr-verification\.yml/.test(cleanup)) {
      errors.push(
        ".github/workflows/cleanup-pr-assets-branch.yml must write a GITHUB_STEP_SUMMARY referencing .github/workflows/pr-verification.yml."
      );
    }
  }

  const branchRulesetPath = path.join(repoRoot, ".github", "rulesets", "block-pr-assets.json");
  if (!fs.existsSync(branchRulesetPath)) {
    errors.push("Missing .github/rulesets/block-pr-assets.json ruleset definition.");
  } else {
    const ruleset = JSON.parse(fs.readFileSync(branchRulesetPath, "utf8"));
    const includes = ruleset?.conditions?.ref_name?.include || [];
    const ruleTypes = (ruleset?.rules || []).map((r) => r.type);
    if (ruleset.enforcement !== "active") {
      errors.push('.github/rulesets/block-pr-assets.json must set enforcement to "active".');
    }
    if (!includes.includes("refs/heads/stitch/pr-assets")) {
      errors.push(".github/rulesets/block-pr-assets.json must target refs/heads/stitch/pr-assets.");
    }
    if (!ruleTypes.includes("creation") || !ruleTypes.includes("update")) {
      errors.push(".github/rulesets/block-pr-assets.json must include both creation and update rules.");
    }
  }

  return errors;
}
const REPO_ROOT = path.resolve(__dirname, "../..");

/**
 * Extracts a delimited markdown block between
 * <!-- DOC_SYNC:<name>:START --> and <!-- DOC_SYNC:<name>:END -->.
 */
function extractDelimitedBlock(content, blockName, fileLabel) {
  const startMarker = `<!-- DOC_SYNC:${blockName}:START -->`;
  const endMarker = `<!-- DOC_SYNC:${blockName}:END -->`;
  const startIdx = content.indexOf(startMarker);
  const endIdx = content.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error(`Missing or malformed DOC_SYNC:${blockName} delimiters in ${fileLabel}`);
  }

  return content.slice(startIdx + startMarker.length, endIdx).trim();
}

/**
 * Parses a markdown table inside a delimited block into an array of row cell arrays.
 * Strips surrounding backticks and whitespace from each cell.
 */
function parseMarkdownTableRows(block) {
  const lines = block
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|") && line.endsWith("|"));

  if (lines.length < 3) {
    return [];
  }

  const stripCell = (cell) =>
    cell
      .trim()
      .replace(/^`(.*)`$/, "$1")
      .trim();

  // Skip header row (index 0) and alignment separator row (index 1)
  return lines.slice(2).map((line) => line.slice(1, -1).split("|").map(stripCell));
}

/**
 * Builds the canonical expected key -> string value map for DOC_SYNC:FEED_DEFAULTS.
 */
function buildExpectedFeedDefaultsMap(endpoints, defaults) {
  return {
    "endpoints.usgs": String(endpoints.usgs),
    "endpoints.nhc": String(endpoints.nhc),
    "endpoints.spc": String(endpoints.spc),
    "endpoints.wpc": String(endpoints.wpc),
    "endpoints.rivers": String(endpoints.rivers),
    "endpoints.ndbcLatestObs": String(endpoints.ndbcLatestObs),
    "endpoints.thermalHotspots": String(endpoints.thermalHotspots),
    "endpoints.tidesStations": String(endpoints.tidesStations),
    "endpoints.tidesData": String(endpoints.tidesData),
    "endpoints.airnow": String(endpoints.airnow),
    "endpoints.space": String(endpoints.space),
    "usgs.minMagnitude": String(defaults.usgs.minMagnitude),
    "usgs.maxAgeMinutes": String(defaults.usgs.maxAgeMinutes),
    "usgs.configMaxRadiusMiles": String(defaults.usgs.configMaxRadiusMiles),
    "usgs.globalMinMagnitude": String(defaults.usgs.globalMinMagnitude),
    "nhc.innerSafetyRadiusMiles": String(defaults.nhc.innerSafetyRadiusMiles),
    "nhc.proximityRadiusMiles": String(defaults.nhc.proximityRadiusMiles),
    "nhc.bufferMiles": String(defaults.nhc.bufferMiles),
    "rivers.maxBboxAreaDeg2": String(defaults.rivers.maxBboxAreaDeg2),
    "rivers.minZoom": String(defaults.rivers.minZoom),
    "rivers.maxFeatures": String(defaults.rivers.maxFeatures),
    "ndbc.maxFeatures": String(defaults.ndbc.maxFeatures),
    "thermalHotspots.defaultHours": String(defaults.thermalHotspots.defaultHours),
    "thermalHotspots.maxHours": String(defaults.thermalHotspots.maxHours),
    "thermalHotspots.maxFeatures": String(defaults.thermalHotspots.maxFeatures),
    "airnow.minAqi": String(defaults.airnow.minAqi),
    "airnow.queryDistanceMiles": String(defaults.airnow.queryDistanceMiles),
    "tides.maxFeatures": String(defaults.tides.maxFeatures),
    "tides.datum": String(defaults.tides.datum),
    "spc.minRiskLevel": String(defaults.spc.minRiskLevel),
    "spc.bufferMiles": String(defaults.spc.bufferMiles),
    "spc.outlookDays": String(defaults.spc.outlookDays),
    "wpc.minRiskLevel": String(defaults.wpc.minRiskLevel),
    "wpc.bufferMiles": String(defaults.wpc.bufferMiles),
    "wpc.outlookDays": String(defaults.wpc.outlookDays),
    "space.maxAlertAgeHours": String(defaults.space.maxAlertAgeHours),
    "space.scales": String(defaults.space.scales),
    "quietHours.enabled": String(defaults.quietHours.enabled),
    "quietHours.startTime": String(defaults.quietHours.startTime),
    "quietHours.endTime": String(defaults.quietHours.endTime),
    "quietHours.bypassLevels": defaults.quietHours.bypassLevels.join(", "),
    "sqlite.journalMode": String(defaults.sqlite.journalMode),
    "sqlite.busyTimeoutMs": String(defaults.sqlite.busyTimeoutMs)
  };
}

/**
 * Builds the canonical expected key -> string value map for DOC_SYNC:AUTH_POLICY.
 */
function buildExpectedAuthPolicyMap(authPolicy) {
  return {
    supportedRoles: authPolicy.supportedRoles.join(", "),
    defaultRegistrationPolicy: String(authPolicy.defaultRegistrationPolicy),
    registrationPolicies: authPolicy.registrationPolicies.join(", "),
    lockoutThresholdAttempts: String(authPolicy.lockoutThresholdAttempts),
    lockoutDurationSeconds: String(authPolicy.lockoutDurationSeconds),
    disabledSignInProvider: String(authPolicy.disabledSignInProvider),
    disabledSignInErrorCode: String(authPolicy.disabledSignInErrorCode)
  };
}

/**
 * Builds the canonical expected feedId -> intervalMinutes map for enabled scheduled feeds.
 */
function buildExpectedScheduledFeedMap(defaultFeedConfigs) {
  const expected = {};
  for (const [feedId, cfg] of Object.entries(defaultFeedConfigs || {})) {
    if (cfg && cfg.enabled !== false) {
      expected[feedId] = String(cfg.intervalMinutes);
    }
  }
  return expected;
}

/**
 * Validates structured metadata tables in docs/ALERT_PIPELINE_REFERENCE.md and
 * docs/SYSTEM_SPECIFICATION.md against canonical metadata exports.
 * Returns an array of human-readable mismatch strings (empty means valid).
 */
export function validateStructuredDocs({
  alertPipelineDoc,
  systemSpecDoc,
  gmpeConstants = GMPE_CONSTANTS,
  usgsSeverityTiers = USGS_SEVERITY_TIERS,
  feedEndpoints = FEED_ENDPOINTS,
  feedDefaults = FEED_DEFAULTS,
  activeKvKeys = ACTIVE_KV_SCHEMA_KEYS,
  authPolicy = AUTH_POLICY,
  defaultFeedConfigs = DEFAULT_CONFIG.feeds,
  mapOnlyProviders = MAP_ONLY_PROVIDERS
}) {
  const errors = [];
  const pipelineFile = "docs/ALERT_PIPELINE_REFERENCE.md";
  const specFile = "docs/SYSTEM_SPECIFICATION.md";

  // 1. Verify GMPE parameters table
  const gmpeRows = parseMarkdownTableRows(extractDelimitedBlock(alertPipelineDoc, "GMPE_PARAMS", pipelineFile));
  const gmpeDocMap = Object.fromEntries(gmpeRows.map(([k, v]) => [k, v]));
  for (const [key, expectedVal] of Object.entries(gmpeConstants)) {
    const actualVal = gmpeDocMap[key];
    if (actualVal !== String(expectedVal)) {
      errors.push(
        `Mismatch in ${pipelineFile} (DOC_SYNC:GMPE_PARAMS) for key "${key}": expected "${expectedVal}", found "${actualVal ?? "<missing>"}"`
      );
    }
  }

  // 2. Verify USGS severity tiers table
  const severityRows = parseMarkdownTableRows(extractDelimitedBlock(alertPipelineDoc, "USGS_SEVERITY", pipelineFile));
  const severityDocMap = Object.fromEntries(severityRows.map(([k, , minMag]) => [k, minMag]));
  for (const [key, expectedVal] of Object.entries(usgsSeverityTiers)) {
    const actualVal = severityDocMap[key];
    if (Number(actualVal) !== Number(expectedVal) || actualVal === undefined) {
      errors.push(
        `Mismatch in ${pipelineFile} (DOC_SYNC:USGS_SEVERITY) for key "${key}": expected "${expectedVal}", found "${actualVal ?? "<missing>"}"`
      );
    }
  }

  // 3. Verify feed endpoints and defaults table
  const feedRows = parseMarkdownTableRows(extractDelimitedBlock(alertPipelineDoc, "FEED_DEFAULTS", pipelineFile));
  const feedDocMap = Object.fromEntries(feedRows.map(([k, v]) => [k, v]));
  const expectedFeeds = buildExpectedFeedDefaultsMap(feedEndpoints, feedDefaults);
  for (const [key, expectedVal] of Object.entries(expectedFeeds)) {
    const actualVal = feedDocMap[key];
    if (actualVal !== expectedVal) {
      errors.push(
        `Mismatch in ${pipelineFile} (DOC_SYNC:FEED_DEFAULTS) for key "${key}": expected "${expectedVal}", found "${actualVal ?? "<missing>"}"`
      );
    }
  }

  // 4. Verify active KV schema keys in SYSTEM_SPECIFICATION.md (exact set match)
  const kvRows = parseMarkdownTableRows(extractDelimitedBlock(systemSpecDoc, "KV_SCHEMA", specFile));
  const docKvKeys = kvRows.map(([keyName]) => keyName);
  const docKvSet = new Set(docKvKeys);
  const expectedKvSet = new Set(activeKvKeys);

  for (const key of expectedKvSet) {
    if (!docKvSet.has(key)) {
      errors.push(`Missing active KV key "${key}" in ${specFile} (DOC_SYNC:KV_SCHEMA)`);
    }
  }
  for (const key of docKvSet) {
    if (!expectedKvSet.has(key)) {
      errors.push(`Unexpected/phantom KV key "${key}" in ${specFile} (DOC_SYNC:KV_SCHEMA)`);
    }
  }

  // 5. Verify auth and RBAC policy table in SYSTEM_SPECIFICATION.md
  const authRows = parseMarkdownTableRows(extractDelimitedBlock(systemSpecDoc, "AUTH_POLICY", specFile));
  const authDocMap = Object.fromEntries(authRows.map(([k, v]) => [k, v]));
  const expectedAuthPolicy = buildExpectedAuthPolicyMap(authPolicy);
  for (const [key, expectedVal] of Object.entries(expectedAuthPolicy)) {
    const actualVal = authDocMap[key];
    if (actualVal !== expectedVal) {
      errors.push(
        `Mismatch in ${specFile} (DOC_SYNC:AUTH_POLICY) for key "${key}": expected "${expectedVal}", found "${actualVal ?? "<missing>"}"`
      );
    }
  }

  // 6. Verify scheduled cron feed cadence table in SYSTEM_SPECIFICATION.md
  const feedScheduleRows = parseMarkdownTableRows(extractDelimitedBlock(systemSpecDoc, "FEED_SCHEDULE", specFile));
  const feedScheduleDocMap = Object.fromEntries(
    feedScheduleRows.map(([, feedId, , , , intervalMins]) => [feedId, intervalMins])
  );
  const expectedScheduledFeeds = buildExpectedScheduledFeedMap(defaultFeedConfigs);
  const mapOnlySet = new Set(mapOnlyProviders);

  for (const [feedId, expectedInterval] of Object.entries(expectedScheduledFeeds)) {
    const actualInterval = feedScheduleDocMap[feedId];
    if (actualInterval !== expectedInterval) {
      errors.push(
        `Mismatch in ${specFile} (DOC_SYNC:FEED_SCHEDULE) for feed "${feedId}": expected interval "${expectedInterval}", found "${actualInterval ?? "<missing>"}"`
      );
    }
  }
  for (const feedId of Object.keys(feedScheduleDocMap)) {
    if (mapOnlySet.has(feedId)) {
      errors.push(
        `Map-only provider "${feedId}" must not appear as a scheduled cron alert feed in ${specFile} (DOC_SYNC:FEED_SCHEDULE)`
      );
    } else if (!(feedId in expectedScheduledFeeds)) {
      errors.push(`Unexpected scheduled feed "${feedId}" in ${specFile} (DOC_SYNC:FEED_SCHEDULE)`);
    }
  }

  // 7. Verify map-only layers table in SYSTEM_SPECIFICATION.md
  const mapOnlyRows = parseMarkdownTableRows(extractDelimitedBlock(systemSpecDoc, "MAP_ONLY_LAYERS", specFile));
  const docMapOnlySet = new Set(mapOnlyRows.map(([providerId]) => providerId));
  for (const providerId of mapOnlySet) {
    if (!docMapOnlySet.has(providerId)) {
      errors.push(`Missing map-only provider "${providerId}" in ${specFile} (DOC_SYNC:MAP_ONLY_LAYERS)`);
    }
  }

  return errors;
}

/**
 * Strips "Future Candidate Backlog" sections from markdown documents so historical/planned
 * backlog references (such as future IEM LSR/WFO Chat mirrors) are not flagged when banning
 * stale claims about currently shipped features.
 */
function stripFutureBacklogSections(content) {
  const lines = String(content || "").split(/\r?\n/);
  const kept = [];
  let skipLevel = 0;

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const title = headingMatch[2];
      if (skipLevel > 0 && level <= skipLevel) {
        skipLevel = 0;
      }
      if (skipLevel === 0 && /Future Candidate Backlog/i.test(title)) {
        skipLevel = level;
        continue;
      }
    }
    if (skipLevel === 0) {
      kept.push(line);
    }
  }
  return kept.join("\n");
}

/**
 * Checks a map of { relativePath: content } for banned stale strings.
 */
const DEFAULT_BANNED_DOC_STRINGS = Object.freeze([
  ...BANNED_DOC_STRINGS,
  "5-tier alert profile",
  "`Off`–`Extreme`",
  "`Low`/`Medium`/`High`/`Extreme`",
  "Users & Groups",
  "Safety Ops",
  "Tropical Radar",
  "Dispatch Test Alert Now",
  "Emergency Drill & Test Dispatcher",
  "Live Drill & Test Dispatcher",
  "Enable Push Alerts on This Device",
  "Interactive Hurricane Vector Trajectory Diagram"
]);

export function validateBannedStrings(docContentsByPath, bannedStrings = DEFAULT_BANNED_DOC_STRINGS) {
  const errors = [];
  for (const [filePath, content] of Object.entries(docContentsByPath)) {
    const nonBacklogContent = filePath.endsWith(".md") ? stripFutureBacklogSections(content) : content;
    for (const banned of bannedStrings) {
      const targetContent = banned === "mesonet.agron.iastate.edu" ? nonBacklogContent : content;
      // Match whole word for identifier-like tokens (e.g. quietHours vs respectQuietHours)
      const isPlainIdentifier = /^[A-Za-z0-9_]+$/.test(banned);
      const pattern = isPlainIdentifier
        ? new RegExp(`\\b${banned}\\b`, "g")
        : new RegExp(banned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      if (pattern.test(targetContent)) {
        errors.push(`Banned stale string "${banned}" found in ${filePath}`);
      }
    }
  }
  return errors;
}

/**
 * Checks markdown documents for file:// URLs and broken relative links.
 */
export function githubHeadingSlug(headingText) {
  let text = String(headingText || "").trim();
  // Remove trailing ATX closing hashes
  text = text.replace(/\s+#+\s*$/, "");
  // Unwrap markdown links [label](url) -> label
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  // Remove inline code backticks and HTML tags
  text = text.replace(/`([^`]*)`/g, "$1").replace(/<[^>]+>/g, "");
  // Strip emphasis markers
  text = text.replace(/[*_~]/g, "");
  // Lowercase, strip characters other than Unicode letters/numbers/whitespace/hyphens,
  // and convert each space to a hyphen without collapsing consecutive hyphens
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/ /g, "-");
}

/**
 * Extracts the set of valid GitHub heading anchor slugs from a markdown document,
 * ignoring headings inside fenced code blocks and handling duplicate slugs (-1, -2, ...).
 */
export function extractMarkdownHeadingAnchors(content) {
  const anchors = new Set();
  const seenCounts = new Map();
  let inFence = false;
  let fenceChar = "";

  for (const line of String(content || "").split(/\r?\n/)) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }
    if (inFence) continue;

    const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (!headingMatch) continue;

    const baseSlug = githubHeadingSlug(headingMatch[1]);
    if (!baseSlug) continue;

    const count = seenCounts.get(baseSlug) || 0;
    const slug = count === 0 ? baseSlug : `${baseSlug}-${count}`;
    seenCounts.set(baseSlug, count + 1);
    anchors.add(slug);
  }

  return anchors;
}

/**
 * Checks markdown documents for file:// URLs, broken same-file #anchor links,
 * and broken relative links.
 */
export function validateDocLinks(docContentsByPath, repoRoot = REPO_ROOT) {
  const errors = [];
  const linkRegex = /\[[^\]]*\]\(([^)]+)\)/g;

  for (const [relPath, content] of Object.entries(docContentsByPath)) {
    if (/file:\/\//i.test(content)) {
      const match = content.match(/file:\/\/[^\s)"'>]+/i);
      errors.push(`Forbidden file:// URL "${match ? match[0] : "file://"}" found in ${relPath}`);
    }

    let headingAnchors = null;
    for (let match = linkRegex.exec(content); match !== null; match = linkRegex.exec(content)) {
      const rawTarget = match[1].trim();
      if (
        rawTarget.startsWith("http://") ||
        rawTarget.startsWith("https://") ||
        rawTarget.startsWith("mailto:") ||
        rawTarget.startsWith("file://")
      ) {
        continue;
      }

      if (rawTarget.startsWith("#")) {
        if (!headingAnchors) {
          headingAnchors = extractMarkdownHeadingAnchors(content);
        }
        let anchor = rawTarget.slice(1);
        try {
          anchor = decodeURIComponent(anchor);
        } catch {
          // Keep raw anchor if percent-decoding fails
        }
        if (!headingAnchors.has(anchor.toLowerCase())) {
          errors.push(`Broken anchor link "${rawTarget}" in ${relPath}`);
        }
        continue;
      }

      const cleanTarget = rawTarget.split("#")[0].split("?")[0];
      if (!cleanTarget) continue;

      const resolved = path.resolve(repoRoot, path.dirname(relPath), cleanTarget);
      if (!fs.existsSync(resolved)) {
        errors.push(`Broken relative link "${rawTarget}" in ${relPath}`);
      }
    }
  }

  return errors;
}

export const BANNED_CLIENT_SIGNING_PATTERNS = Object.freeze([
  { label: "defaulting to regionalerts", regex: /default(?:s|ing)?\s+to\s+[`'"]?regionalerts[`'"]?/i },
  { label: "silently falls back", regex: /silently\s+falls?\s+back/i },
  {
    label: "falls back to debug signing",
    regex: /falls?\s+back\s+to\s+(?:the\s+)?(?:android\s+)?(?:\*\*)?debug(?:\*\*)?(?:\s+signing)?/i
  },
  { label: "debug signing fallback", regex: /debug[- ]signing\s+fallback/i }
]);

/**
 * Validates that README.md lists every script in package.json and every .mjs file in scripts/.
 */
const BANNED_FRONTEND_DOC_PATTERNS = Object.freeze([
  {
    label: "stale 275 symbol count",
    regex: /(?:\*\*)?~?\b275\b\s+(?:exported\s+)?symbols(?:\*\*)?/i
  },
  {
    label: "out-of-bounds main.js line range (315-633)",
    regex: /\blines?\s+315\s*[–-]\s*633\b/i
  },
  {
    label: "hardcoded window.* bridge line range",
    regex: /window\.\*[^\r\n]*\blines?\s+\d+\s*[–-]\s*\d+\b/i
  },
  {
    label: "unconditional sourcemap claim (IIFE, ES2022, sourcemap)",
    regex: /IIFE,\s*ES2022,\s*sourcemap\b/i
  },
  {
    label: "removed flyout-basemap popover",
    regex: /\bflyout-basemap\b/i
  },
  {
    label: "brittle shifted main.js line citation (L292-L298)",
    regex: /\bL292\s*[–-]\s*L?298\b/i
  },
  {
    label: "brittle shifted nav.js line citation (L421-L439)",
    regex: /\bL421\s*[–-]\s*L?439\b/i
  }
]);

export function extractUiExports(syncUiContent) {
  const matches = [...String(syncUiContent || "").matchAll(/export\s+const\s+([A-Z0-9_]+)\s*=/g)];
  return [...new Set(matches.map((m) => m[1]))].sort();
}

/**
 * Validates frontend documentation across docs/FRONTEND_ARCHITECTURE.md, web/README.md,
 * and README.md against live web/tests/ files, scripts/sync-ui.mjs exports, build flags,
 * and banned stale patterns.
 */
export function validateFrontendDocs({
  frontendArchDoc,
  webReadmeDoc,
  readmeDoc,
  webTestFiles,
  uiExports,
  requireDebugSourcemaps = true,
  bannedPatterns = BANNED_FRONTEND_DOC_PATTERNS
}) {
  const errors = [];
  const archFile = "docs/FRONTEND_ARCHITECTURE.md";
  const webReadmeFile = "web/README.md";
  const readmeFile = "README.md";

  const sortedWebTests = [...(webTestFiles || [])]
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();

  // 1. Every web/tests/*.test.js suite must be documented in docs/FRONTEND_ARCHITECTURE.md
  for (const testFile of sortedWebTests) {
    const relTestPath = testFile.startsWith("web/tests/") ? testFile : `web/tests/${testFile}`;
    if (!frontendArchDoc.includes(relTestPath)) {
      errors.push(`Missing frontend test suite "${relTestPath}" in ${archFile}`);
    }
  }

  // 2. Numeric Node-native frontend test suite counts must match live web/tests/ count
  const suiteCountRegex = /\b(\d+)\s+Node-native\s+(?:frontend\s+(?:test\s+)?|web\/tests\/\s+)suites\b/gi;
  for (const [fileLabel, content] of [
    [archFile, frontendArchDoc],
    [webReadmeFile, webReadmeDoc],
    [readmeFile, readmeDoc]
  ]) {
    const matches = [...String(content || "").matchAll(suiteCountRegex)];
    if (matches.length === 0) {
      errors.push(`Missing Node-native frontend test suite count (expected ${sortedWebTests.length}) in ${fileLabel}`);
    }
    for (const match of matches) {
      const documentedCount = Number(match[1]);
      if (documentedCount !== sortedWebTests.length) {
        errors.push(`Stale frontend test suite count "${match[0]}" in ${fileLabel}: expected ${sortedWebTests.length}`);
      }
    }
  }

  // 3. All server/src/ui.js export names must be documented in docs/FRONTEND_ARCHITECTURE.md
  for (const exportName of uiExports || []) {
    const escaped = exportName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\b${escaped}\\b`).test(frontendArchDoc)) {
      errors.push(`Missing server/src/ui.js export "${exportName}" in ${archFile}`);
    }
  }

  // 4. Opt-in DEBUG_SOURCEMAPS flag must be documented across frontend docs
  if (requireDebugSourcemaps) {
    for (const [fileLabel, content] of [
      [archFile, frontendArchDoc],
      [webReadmeFile, webReadmeDoc],
      [readmeFile, readmeDoc]
    ]) {
      if (!/\bDEBUG_SOURCEMAPS\b/.test(content)) {
        errors.push(`Missing opt-in sourcemap flag "DEBUG_SOURCEMAPS" in ${fileLabel}`);
      }
    }
  }

  // 5. Key frontend contracts: unusedInMain dead-bridge check, apiRequest acceptedStatuses, design-token codegen, and Coastal Tides layer
  for (const token of ["unusedInMain", "acceptedStatuses"]) {
    if (!new RegExp(`\\b${token}\\b`).test(frontendArchDoc)) {
      errors.push(`Missing frontend contract "${token}" in ${archFile}`);
    }
  }
  for (const requiredRef of ["generate-tokens.mjs", "shared/design-tokens.json", "GET /api/map/tides"]) {
    if (!String(frontendArchDoc || "").includes(requiredRef)) {
      errors.push(`Missing frontend contract "${requiredRef}" in ${archFile}`);
    }
  }
  for (const requiredRef of ["generate-tokens.mjs", "shared/design-tokens.json"]) {
    if (!String(webReadmeDoc || "").includes(requiredRef)) {
      errors.push(`Missing frontend contract "${requiredRef}" in ${webReadmeFile}`);
    }
  }

  // 6. Reject brittle stale window.* counts, line ranges, and unconditional sourcemap claims
  for (const [fileLabel, content] of [
    [archFile, frontendArchDoc],
    [webReadmeFile, webReadmeDoc],
    [readmeFile, readmeDoc]
  ]) {
    for (const { label, regex } of bannedPatterns) {
      if (regex.test(content)) {
        errors.push(`Banned stale frontend doc phrase "${label}" found in ${fileLabel}`);
      }
    }
  }

  return errors;
}

/**
 * Validates that README.md lists every script in package.json and every .mjs file in scripts/.
 */
export function validateReadmeScriptsAndUtilities({ readmeContent, packageJson, scriptFiles }) {
  const errors = [];
  const scripts = packageJson?.scripts || {};

  for (const scriptName of Object.keys(scripts)) {
    const expectedCommand =
      scriptName === "test" || scriptName === "start" ? `npm ${scriptName}` : `npm run ${scriptName}`;
    if (!readmeContent.includes(`\`${expectedCommand}\``)) {
      errors.push(`Missing package.json script "${scriptName}" (expected \`${expectedCommand}\`) in README.md`);
    }
  }

  for (const scriptFile of scriptFiles) {
    if (!scriptFile.endsWith(".mjs")) continue;
    const escaped = scriptFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\b${escaped}\\b`).test(readmeContent)) {
      errors.push(`Missing scripts/ utility "${scriptFile}" in README.md`);
    }
  }

  return errors;
}

/**
 * Extracts Node.js test file paths from a `node --test ...` command string.
 */
function extractNodeTestFiles(source, label) {
  const match = String(source || "").match(/node\s+--test\s+([^"'\r\n]+)/);
  if (!match) {
    throw new Error(`Unable to locate "node --test ..." command in ${label}`);
  }
  return match[1]
    .trim()
    .split(/\s+/)
    .filter((token) => token.endsWith(".test.js") || token.endsWith(".test.mjs"));
}

/**
 * Checks whether a script or source file delegates to the shared `scripts/run-tests.mjs` runner.
 */
function usesSharedTestRunner(source) {
  const text = String(source || "");
  return (
    /\bscripts\/run-tests\.mjs\b/.test(text) ||
    /path\.join\([^)]*["']scripts["']\s*,\s*["']run-tests\.mjs["']\)/.test(text)
  );
}

/**
 * Validates that package.json scripts.test and scripts/verify.mjs stay in parity
 * (either both delegating to scripts/run-tests.mjs or running the exact same Node.js test files).
 */
export function validateTestRunnerParity({ packageJson, verifyScriptContent }) {
  const pkgTestCmd = packageJson?.scripts?.test;
  const pkgUsesShared = usesSharedTestRunner(pkgTestCmd);
  const verifyUsesShared = usesSharedTestRunner(verifyScriptContent);

  if (pkgUsesShared && verifyUsesShared) {
    return [];
  }

  if (pkgUsesShared !== verifyUsesShared) {
    const errors = [];
    if (!pkgUsesShared) {
      errors.push('package.json scripts.test does not delegate to shared runner "scripts/run-tests.mjs"');
    }
    if (!verifyUsesShared) {
      errors.push('scripts/verify.mjs does not delegate to shared runner "scripts/run-tests.mjs"');
    }
    return errors;
  }

  const errors = [];
  const pkgTests = extractNodeTestFiles(pkgTestCmd, "package.json");
  const verifyTests = extractNodeTestFiles(verifyScriptContent, "scripts/verify.mjs");

  const pkgSet = new Set(pkgTests);
  const verifySet = new Set(verifyTests);

  for (const testFile of pkgSet) {
    if (!verifySet.has(testFile)) {
      errors.push(`Test file "${testFile}" is wired in package.json but missing from scripts/verify.mjs`);
    }
  }
  for (const testFile of verifySet) {
    if (!pkgSet.has(testFile)) {
      errors.push(`Test file "${testFile}" is wired in scripts/verify.mjs but missing from package.json`);
    }
  }

  return errors;
}

export const REQUIRED_CLIENT_BUILD_FLAGS = Object.freeze(["APP_VERSION", "APP_BUILD"]);
export const EXPECTED_MOBILE_OAUTH_CALLBACK_URI = "regionalerts://auth/callback";
export const STALE_MOBILE_OAUTH_CALLBACK_URI = "regionalerts://auth-callback";
export const REQUIRED_AUDIO_README_TOKENS = Object.freeze([
  "client/android/app/src/main/res/raw/",
  "keep.xml",
  "node scripts/generate-alert-tones.mjs"
]);

export const BANNED_CLIENT_ALARM_PATTERNS = Object.freeze([
  { label: "alert acknowledgment claim", regex: /\backnowledg(?:e|ed|es|ing|ment|ement)\b/i }
]);

/**
 * Extracts unique IPHONEOS_DEPLOYMENT_TARGET values from client/ios/Runner.xcodeproj/project.pbxproj.
 */
export function extractIosDeploymentTargets(pbxprojContent) {
  const targets = new Set();
  for (const match of String(pbxprojContent || "").matchAll(
    /\bIPHONEOS_DEPLOYMENT_TARGET\s*=\s*([0-9]+(?:\.[0-9]+)*)\s*;/g
  )) {
    targets.add(match[1]);
  }
  return [...targets].sort();
}

/**
 * Validates that client/assets/audio/README.md documents Android res/raw/ copies,
 * keep.xml shrinking protection, and node scripts/generate-alert-tones.mjs.
 */
export function validateClientAudioReadmeDocs({ audioReadmeContent, requiredTokens = REQUIRED_AUDIO_README_TOKENS }) {
  const errors = [];
  const text = String(audioReadmeContent || "");
  for (const token of requiredTokens) {
    if (!text.includes(token)) {
      errors.push(`Missing required audio sync documentation "${token}" in client/assets/audio/README.md`);
    }
  }
  return errors;
}

/**
 * Validates that client/README.md contains no banned stale Android signing claims.
 */
export function validateClientSigningDocs(clientReadmeContent, bannedPatterns = BANNED_CLIENT_SIGNING_PATTERNS) {
  const errors = [];
  for (const { label, regex } of bannedPatterns) {
    if (regex.test(clientReadmeContent)) {
      errors.push(`Banned stale signing phrase "${label}" found in client/README.md`);
    }
  }
  return errors;
}

/**
 * Extracts and parses the `const NODES = [...]` array from docs/pipeline_explorer.html
 * using Node's built-in vm module in an isolated empty context.
 */
export function parsePipelineExplorerNodes(htmlContent, fileLabel = "docs/pipeline_explorer.html") {
  const match = String(htmlContent || "").match(/const\s+NODES\s*=\s*(\[[\s\S]*?\]);\s*\n\s*const\s+EDGES\s*=/);
  if (!match) {
    throw new Error(`Unable to locate NODES array in ${fileLabel}`);
  }
  const nodes = vm.runInNewContext(`(${match[1]})`, Object.create(null), { timeout: 1000 });
  if (!Array.isArray(nodes)) {
    throw new Error(`Parsed NODES in ${fileLabel} is not an array`);
  }
  return nodes;
}

/**
 * Extracts and parses the `const EDGES = [...]` array from docs/pipeline_explorer.html
 * using Node's built-in vm module in an isolated empty context.
 */
export function parsePipelineExplorerEdges(htmlContent, fileLabel = "docs/pipeline_explorer.html") {
  const match = String(htmlContent || "").match(/const\s+EDGES\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) {
    throw new Error(`Unable to locate EDGES array in ${fileLabel}`);
  }
  const edges = vm.runInNewContext(`(${match[1]})`, Object.create(null), { timeout: 1000 });
  if (!Array.isArray(edges)) {
    throw new Error(`Parsed EDGES in ${fileLabel} is not an array`);
  }
  return edges;
}

/**
 * Validates key node metadata in docs/pipeline_explorer.html against canonical
 * exports from server/src/pipeline-metadata.js.
 */
export function validatePipelineExplorerHtml(
  htmlContent,
  {
    fileLabel = "docs/pipeline_explorer.html",
    feedEndpoints = FEED_ENDPOINTS,
    feedDefaults = FEED_DEFAULTS,
    spaghettiMetadata = SPAGHETTI_TRACK_METADATA,
    allClearPrefixes = ALL_CLEAR_PREFIXES,
    nifcQueryFields = NIFC_QUERY_FIELDS,
    scheduledFeedCadences = SCHEDULED_FEED_CADENCES,
    mapOnlyProviders = MAP_ONLY_PROVIDERS
  } = {}
) {
  const errors = [];
  let nodes;
  let edges;
  try {
    nodes = parsePipelineExplorerNodes(htmlContent, fileLabel);
    edges = parsePipelineExplorerEdges(htmlContent, fileLabel);
  } catch (err) {
    return [err.message];
  }

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const nodeText = (node) =>
    [node.label, node.sub, node.userHelp, node.source, node.spatial, node.rules, node.dispatch, node.desc]
      .filter(Boolean)
      .join("\n");

  // 1. AirNow node: config.feeds.airnow.apiKey, 0.1-deg clustering, 10-cluster cap, defaults
  const airnowNode = byId.get("e_airnow");
  if (!airnowNode) {
    errors.push(`Missing node "e_airnow" in ${fileLabel}`);
  } else {
    const text = nodeText(airnowNode);
    const apiKeyPath = feedDefaults.airnow.apiKeyConfigPath;
    if (!text.includes(apiKeyPath)) {
      errors.push(`Mismatch in ${fileLabel} (node e_airnow): missing canonical API key path "${apiKeyPath}"`);
    }
    if (/(?<!feeds\.)\bairnow\.apiKey\b/.test(text)) {
      errors.push(
        `Stale bare "airnow.apiKey" key path found in ${fileLabel} (node e_airnow); expected "${apiKeyPath}"`
      );
    }
    if (!/0\.1-deg/i.test(text)) {
      errors.push(`Mismatch in ${fileLabel} (node e_airnow): missing 0.1-degree coordinate clustering description`);
    }
    if (!text.includes(String(feedDefaults.airnow.maxClustersPerRun))) {
      errors.push(
        `Mismatch in ${fileLabel} (node e_airnow): missing maxClustersPerRun "${feedDefaults.airnow.maxClustersPerRun}"`
      );
    }
    if (!text.includes(String(feedDefaults.airnow.minAqi))) {
      errors.push(`Mismatch in ${fileLabel} (node e_airnow): missing minAqi "${feedDefaults.airnow.minAqi}"`);
    }
    if (!text.includes(String(feedDefaults.airnow.queryDistanceMiles))) {
      errors.push(
        `Mismatch in ${fileLabel} (node e_airnow): missing queryDistanceMiles "${feedDefaults.airnow.queryDistanceMiles}"`
      );
    }
  }

  // 2. Spaghetti / IEM node: real NHC model tracks, every model, windMph
  const iemNode = byId.get("e_iem");
  if (!iemNode) {
    errors.push(`Missing node "e_iem" in ${fileLabel}`);
  } else {
    const text = nodeText(iemNode);
    if (!text.includes(spaghettiMetadata.route)) {
      errors.push(`Mismatch in ${fileLabel} (node e_iem): missing route "${spaghettiMetadata.route}"`);
    }
    if (!text.includes(spaghettiMetadata.windUnitField)) {
      errors.push(`Mismatch in ${fileLabel} (node e_iem): missing wind field "${spaghettiMetadata.windUnitField}"`);
    }
    if (!text.includes(feedEndpoints.stormModels) || /synthe/i.test(text)) {
      errors.push(`Mismatch in ${fileLabel} (node e_iem): must describe real tracks from ${feedEndpoints.stormModels}`);
    }
    for (const model of spaghettiMetadata.models) {
      if (!text.includes(model)) {
        errors.push(`Mismatch in ${fileLabel} (node e_iem): missing spaghetti model "${model}"`);
      }
    }
  }

  // 3. IPAWS node: areaDesc substring match + OpenFEMA monitored-state paging, County FIPS priority, and unconfirmed notices
  const ipawsNode = byId.get("e_ipaws");
  if (!ipawsNode) {
    errors.push(`Missing node "e_ipaws" in ${fileLabel}`);
  } else {
    const text = nodeText(ipawsNode);
    if (!text.includes("areaDesc")) {
      errors.push(`Mismatch in ${fileLabel} (node e_ipaws): missing "areaDesc" substring matching description`);
    }
    if (!/OpenFEMA/i.test(text)) {
      errors.push(`Mismatch in ${fileLabel} (node e_ipaws): missing "OpenFEMA" reference`);
    }
    if (!/1,000/i.test(text) || !/3 pages/i.test(text)) {
      errors.push(`Mismatch in ${fileLabel} (node e_ipaws): missing OpenFEMA paging ("1,000" rows/page, "3 pages")`);
    }
    if (!/County FIPS/i.test(text)) {
      errors.push(`Mismatch in ${fileLabel} (node e_ipaws): missing "County FIPS" matching description`);
    }
    if (!text.includes("designatedArea")) {
      errors.push(`Mismatch in ${fileLabel} (node e_ipaws): missing "designatedArea" fallback description`);
    }
    if (!text.includes("[County not confirmed]") || !text.includes("fema:dec:<number>:unconfirmed")) {
      errors.push(
        `Mismatch in ${fileLabel} (node e_ipaws): missing "[County not confirmed]" / "fema:dec:<number>:unconfirmed" notice description`
      );
    }
  }

  // 3b. NWS & VTEC nodes: query filters, operational VTEC enforcement, and office-scoped VTEC keys
  const nwsNode = byId.get("e_nws");
  if (!nwsNode) {
    errors.push(`Missing node "e_nws" in ${fileLabel}`);
  } else {
    const text = nodeText(nwsNode);
    if (!text.includes("status=actual") || !text.includes("message_type=alert,update")) {
      errors.push(
        `Mismatch in ${fileLabel} (node e_nws): missing "status=actual" and "message_type=alert,update" query filters`
      );
    }
    if (!text.includes("/T.") || !text.includes("/O.")) {
      errors.push(`Mismatch in ${fileLabel} (node e_nws): missing "/T." test and non-"/O." operational VTEC filtering`);
    }
  }

  const vtecNode = byId.get("p_vtec");
  if (!vtecNode) {
    errors.push(`Missing node "p_vtec" in ${fileLabel}`);
  } else {
    const text = nodeText(vtecNode);
    if (text.includes("Deduplicates VTEC warnings/watches across offices")) {
      errors.push(
        `Stale cross-office claim "Deduplicates VTEC warnings/watches across offices" found in ${fileLabel} (node p_vtec)`
      );
    }
    if (!text.includes("nws:<office>:<phenomena>:<significance>:<etn>")) {
      errors.push(
        `Mismatch in ${fileLabel} (node p_vtec): missing office-scoped VTEC key "nws:<office>:<phenomena>:<significance>:<etn>"`
      );
    }
  }

  // 3c. Lifecycle nodes: server/src/engine/lifecycle.js delegation, disturbance transitions, partial contraction, sequential extend+expand
  const lifecycleNodes = ["l_new", "l_escalate", "l_extend", "l_expand", "l_quiet", "l_ended"]
    .map((id) => byId.get(id))
    .filter(Boolean);
  const lifecycleText = lifecycleNodes.map((n) => nodeText(n)).join("\n");
  for (const requiredToken of [
    "server/src/engine/lifecycle.js",
    "evaluateAlertLifecycle",
    "mergeAlertRecords",
    "respectQuietHours",
    "increased/decreased",
    "partial contraction",
    "sequentially"
  ]) {
    if (!lifecycleText.toLowerCase().includes(requiredToken.toLowerCase())) {
      errors.push(`Mismatch in ${fileLabel} (lifecycle nodes): missing "${requiredToken}"`);
    }
  }

  // 4. NIFC node: 3 queried outFields, no PercentContained claim
  const nifcNode = byId.get("e_nifc");
  if (!nifcNode) {
    errors.push(`Missing node "e_nifc" in ${fileLabel}`);
  } else {
    const text = nodeText(nifcNode);
    for (const field of nifcQueryFields) {
      if (!text.includes(field)) {
        errors.push(`Mismatch in ${fileLabel} (node e_nifc): missing queried NIFC field "${field}"`);
      }
    }
    if (/% Contained|PercentContained/i.test(text)) {
      errors.push(`Stale containment field claim found in ${fileLabel} (node e_nifc)`);
    }
  }

  // 5. Tsunami node: both NTWC PAAQAtom.xml and PTWC PHEBAtom.xml + 50-mile buffer
  const tsunamiNode = byId.get("e_tsunami");
  if (!tsunamiNode) {
    errors.push(`Missing node "e_tsunami" in ${fileLabel}`);
  } else {
    const text = nodeText(tsunamiNode);
    const ntwcFile = path.posix.basename(feedEndpoints.tsunamiNtwc);
    const ptwcFile = path.posix.basename(feedEndpoints.tsunamiPtwc);
    if (!text.includes(ntwcFile)) {
      errors.push(`Mismatch in ${fileLabel} (node e_tsunami): missing NTWC feed "${ntwcFile}"`);
    }
    if (!text.includes(ptwcFile)) {
      errors.push(`Mismatch in ${fileLabel} (node e_tsunami): missing PTWC feed "${ptwcFile}"`);
    }
    if (!text.includes(String(feedDefaults.tsunami.bufferMiles))) {
      errors.push(
        `Mismatch in ${fileLabel} (node e_tsunami): missing tsunami bufferMiles "${feedDefaults.tsunami.bufferMiles}"`
      );
    }
  }

  // 6. All-Clear notification node: live green-circle prefixes
  const clearNode = byId.get("n_clear");
  if (!clearNode) {
    errors.push(`Missing node "n_clear" in ${fileLabel}`);
  } else {
    const text = nodeText(clearNode);
    if (!text.includes(allClearPrefixes.natural)) {
      errors.push(`Mismatch in ${fileLabel} (node n_clear): missing live prefix "${allClearPrefixes.natural}"`);
    }
    if (!text.includes(allClearPrefixes.cancelled)) {
      errors.push(`Mismatch in ${fileLabel} (node n_clear): missing live prefix "${allClearPrefixes.cancelled}"`);
    }
  }

  // 7. Metadata-driven scheduled feed & map-only layer counts + map-only e_tides contract
  const expectedScheduledCount = Object.keys(scheduledFeedCadences).length;
  const expectedMapOnlyCount = mapOnlyProviders.length;
  const expectedBadge = `${expectedScheduledCount} ALERT FEEDS + ${expectedMapOnlyCount} MAP LAYERS`;
  if (!String(htmlContent || "").includes(expectedBadge)) {
    errors.push(`Mismatch in ${fileLabel}: missing header badge "${expectedBadge}"`);
  }

  const endpointNodes = nodes.filter((node) => node.type === "endpoint");
  const alertEndpoints = endpointNodes.filter((node) => node.isUserControlled === true);
  const mapOnlyEndpoints = endpointNodes.filter((node) => node.isUserControlled === false);
  if (alertEndpoints.length !== expectedScheduledCount) {
    errors.push(
      `Mismatch in ${fileLabel}: expected ${expectedScheduledCount} user-controlled alert endpoint nodes, found ${alertEndpoints.length}`
    );
  }
  if (mapOnlyEndpoints.length !== expectedMapOnlyCount) {
    errors.push(
      `Mismatch in ${fileLabel}: expected ${expectedMapOnlyCount} map-only endpoint nodes, found ${mapOnlyEndpoints.length}`
    );
  }

  const tidesNode = byId.get("e_tides");
  if (!tidesNode) {
    errors.push(`Missing node "e_tides" in ${fileLabel}`);
  } else {
    if (tidesNode.isUserControlled !== false) {
      errors.push(`Mismatch in ${fileLabel} (node e_tides): must be map-only with isUserControlled: false`);
    }
    const text = nodeText(tidesNode);
    if (!text.includes("/api/map/tides")) {
      errors.push(`Mismatch in ${fileLabel} (node e_tides): missing map-only route "/api/map/tides"`);
    }
    if (!text.includes(feedDefaults.tides.datum)) {
      errors.push(`Mismatch in ${fileLabel} (node e_tides): missing datum "${feedDefaults.tides.datum}"`);
    }
    if (!text.includes(String(feedDefaults.tides.maxFeatures))) {
      errors.push(`Mismatch in ${fileLabel} (node e_tides): missing maxFeatures "${feedDefaults.tides.maxFeatures}"`);
    }
  }

  const tidesAlertEdges = edges.filter((edge) => edge.from === "e_tides");
  if (tidesAlertEdges.length > 0) {
    errors.push(
      `Mismatch in ${fileLabel}: map-only node "e_tides" must not connect to alerting pipeline (found edges: ${tidesAlertEdges.map((e) => `${e.from}->${e.to}`).join(", ")})`
    );
  }

  return errors;
}

/**
 * Extracts documented top-level client/lib/ entries from the Directory Layout
 * code fence in client/README.md.
 */
export function extractClientLibLayoutEntries(clientReadmeContent) {
  const blockMatch = String(clientReadmeContent || "").match(/```text\r?\nclient\/lib\/\r?\n([\s\S]*?)```/);
  if (!blockMatch) {
    return null;
  }
  const entries = [];
  for (const line of blockMatch[1].split(/\r?\n/)) {
    const entryMatch = line.match(/^[├└]──\s+([^\s#]+)/);
    if (entryMatch) {
      entries.push(entryMatch[1].trim());
    }
  }
  return entries;
}

/**
 * Validates that client/README.md lists every *_test.dart file in client/test/,
 * matches the live client/lib/ tree in its Directory Layout section, documents
 * required release build flags (APP_VERSION, APP_BUILD), documents the live
 * OAuth callback URI, matches the Xcode iOS deployment target when provided,
 * and makes no stale alert acknowledgment claims.
 */
export function validateClientReadmeDocs({
  clientReadmeContent,
  clientTestFiles,
  clientLibEntries,
  iosPbxprojContent,
  requiredBuildFlags = REQUIRED_CLIENT_BUILD_FLAGS,
  bannedAlarmPatterns = BANNED_CLIENT_ALARM_PATTERNS
}) {
  const errors = [];

  for (const testFile of clientTestFiles) {
    if (!testFile.endsWith("_test.dart")) continue;
    const escaped = testFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\b${escaped}\\b`).test(clientReadmeContent)) {
      errors.push(`Missing Flutter test file "${testFile}" in client/README.md`);
    }
  }

  if (Array.isArray(clientLibEntries)) {
    const documentedEntries = extractClientLibLayoutEntries(clientReadmeContent);
    if (!documentedEntries) {
      errors.push('Missing "client/lib/" directory layout block in client/README.md');
    } else {
      const docSet = new Set(documentedEntries);
      const liveSet = new Set(clientLibEntries);
      for (const liveEntry of clientLibEntries) {
        if (!docSet.has(liveEntry)) {
          errors.push(`Missing client/lib/ entry "${liveEntry}" in client/README.md`);
        }
      }
      for (const docEntry of documentedEntries) {
        if (!liveSet.has(docEntry)) {
          errors.push(`Stale client/lib/ entry "${docEntry}" in client/README.md does not exist on disk`);
        }
      }
    }
  }

  for (const flag of requiredBuildFlags) {
    const escaped = flag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\b${escaped}\\b`).test(clientReadmeContent)) {
      errors.push(`Missing required release build flag "${flag}" in client/README.md`);
    }
  }

  if (clientReadmeContent.includes(STALE_MOBILE_OAUTH_CALLBACK_URI)) {
    errors.push(
      `Stale OAuth callback URI "${STALE_MOBILE_OAUTH_CALLBACK_URI}" found in client/README.md (expected "${EXPECTED_MOBILE_OAUTH_CALLBACK_URI}")`
    );
  }
  if (!clientReadmeContent.includes(EXPECTED_MOBILE_OAUTH_CALLBACK_URI)) {
    errors.push(`Missing live OAuth callback URI "${EXPECTED_MOBILE_OAUTH_CALLBACK_URI}" in client/README.md`);
  }

  if (/\biOS\s+13\+/i.test(clientReadmeContent)) {
    errors.push('Stale "iOS 13+" target claim found in client/README.md');
  }

  if (typeof iosPbxprojContent === "string") {
    const iosTargets = extractIosDeploymentTargets(iosPbxprojContent);
    if (iosTargets.length === 0) {
      errors.push("Unable to find IPHONEOS_DEPLOYMENT_TARGET in client/ios/Runner.xcodeproj/project.pbxproj");
    } else if (iosTargets.length > 1) {
      errors.push(
        `Inconsistent IPHONEOS_DEPLOYMENT_TARGET values (${iosTargets.join(", ")}) in client/ios/Runner.xcodeproj/project.pbxproj`
      );
    } else {
      const expectedIosLabel = `iOS ${iosTargets[0]}+`;
      if (!clientReadmeContent.includes(expectedIosLabel)) {
        errors.push(
          `Missing iOS deployment target "${expectedIosLabel}" in client/README.md (project.pbxproj sets IPHONEOS_DEPLOYMENT_TARGET = ${iosTargets[0]})`
        );
      }
    }
  }

  for (const { label, regex } of bannedAlarmPatterns) {
    if (regex.test(clientReadmeContent)) {
      errors.push(`Banned stale claim "${label}" found in client/README.md`);
    }
  }

  return errors;
}

/**
 * Splits a Mermaid flowchart line on top-level edge operators (outside quotes
 * and node shape delimiters) and returns the operand segments if any edge was found.
 */
function splitMermaidEdgeLine(line) {
  const segments = [];
  let current = "";
  let inQuote = false;
  let bracketDepth = 0;
  let parenDepth = 0;
  let braceDepth = 0;
  let foundEdge = false;

  const edgePatterns = [
    /^--\s+[^-\r\n]+?\s+(?:-->|---)/,
    /^-\.\s+[^.\r\n]+?\s+\.->/,
    /^==\s+[^=\r\n]+?\s+==>/,
    /^<-->/,
    /^-\.->/,
    /^-->/,
    /^==>/,
    /^---/,
    /^o--o/,
    /^x--x/
  ];

  for (let i = 0; i < line.length; ) {
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== "\\") {
      inQuote = !inQuote;
      current += ch;
      i++;
      continue;
    }
    if (!inQuote) {
      if (ch === "[") bracketDepth++;
      else if (ch === "]" && bracketDepth > 0) bracketDepth--;
      else if (ch === "(") parenDepth++;
      else if (ch === ")" && parenDepth > 0) parenDepth--;
      else if (ch === "{") braceDepth++;
      else if (ch === "}" && braceDepth > 0) braceDepth--;

      if (bracketDepth === 0 && parenDepth === 0 && braceDepth === 0) {
        const rest = line.slice(i);
        let matchedOp = null;
        for (const regex of edgePatterns) {
          const m = rest.match(regex);
          if (m) {
            matchedOp = m[0];
            break;
          }
        }
        if (matchedOp) {
          foundEdge = true;
          segments.push(current.trim());
          current = "";
          i += matchedOp.length;
          // Skip optional pipe-delimited edge label like -->|label|
          const afterOp = line.slice(i);
          const pipeMatch = afterOp.match(/^\s*\|[^|]*\|/);
          if (pipeMatch) {
            i += pipeMatch[0].length;
          }
          continue;
        }
      }
    }
    current += ch;
    i++;
  }

  if (!foundEdge) {
    return null;
  }
  segments.push(current.trim());
  return segments.filter(Boolean);
}

/**
 * Splits a Mermaid edge operand on top-level `&` separators (outside quotes/shapes).
 */
function splitMermaidAmpersandGroup(segment) {
  const parts = [];
  let current = "";
  let inQuote = false;
  let bracketDepth = 0;
  let parenDepth = 0;
  let braceDepth = 0;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (ch === '"' && segment[i - 1] !== "\\") {
      inQuote = !inQuote;
      current += ch;
      continue;
    }
    if (!inQuote) {
      if (ch === "[") bracketDepth++;
      else if (ch === "]" && bracketDepth > 0) bracketDepth--;
      else if (ch === "(") parenDepth++;
      else if (ch === ")" && parenDepth > 0) parenDepth--;
      else if (ch === "{") braceDepth++;
      else if (ch === "}" && braceDepth > 0) braceDepth--;
      else if (ch === "&" && bracketDepth === 0 && parenDepth === 0 && braceDepth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = "";
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/**
 * Parses a Mermaid node token (e.g. `L_REC{"..."}:::userControl` or `L_REM`)
 * and returns its node ID and whether it carries an inline shape declaration.
 */
function parseMermaidNodeToken(token) {
  const cleaned = String(token || "")
    .trim()
    .replace(/;+$/, "")
    .replace(/:::[A-Za-z0-9_-]+$/, "")
    .trim();
  const match = cleaned.match(/^([A-Za-z_][A-Za-z0-9_-]*)(.*)$/);
  if (!match) return null;
  const id = match[1];
  const remainder = match[2].trim();
  const hasShapeDeclaration = /^(\[\[|\[\(|\[\|\[|\[|\(\(|\(\[|\(|\{\{|\{|>)/.test(remainder);
  return { id, hasShapeDeclaration };
}

/**
 * Validates all fenced ```mermaid flowchart/graph blocks across markdown docs,
 * failing when any edge endpoint references an undeclared node ID.
 */
export function validateMermaidNodeReferences(docContentsByPath) {
  const errors = [];
  const mermaidBlockRegex = /```mermaid\r?\n([\s\S]*?)```/g;
  const directiveRegex = /^(?:flowchart|graph|classDef|class|style|linkStyle|click|direction|end)\b/i;

  for (const [relPath, content] of Object.entries(docContentsByPath)) {
    let diagramIndex = 0;
    const contentStr = String(content || "");
    for (
      let blockMatch = mermaidBlockRegex.exec(contentStr);
      blockMatch !== null;
      blockMatch = mermaidBlockRegex.exec(contentStr)
    ) {
      diagramIndex++;
      const block = blockMatch[1];
      const lines = block.split(/\r?\n/);
      const firstCodeLine = lines.map((l) => l.trim()).find((l) => l && !l.startsWith("%%"));
      if (!firstCodeLine || !/^(?:flowchart|graph)\b/i.test(firstCodeLine)) {
        continue;
      }

      const declaredNodes = new Set();
      const edgeNodeRefs = new Set();

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith("%%")) continue;

        const subgraphMatch = line.match(/^subgraph\s+([A-Za-z_][A-Za-z0-9_-]*)\b/);
        if (subgraphMatch) {
          declaredNodes.add(subgraphMatch[1]);
          continue;
        }
        if (directiveRegex.test(line)) {
          continue;
        }

        const edgeSegments = splitMermaidEdgeLine(line);
        if (edgeSegments) {
          for (const segment of edgeSegments) {
            for (const token of splitMermaidAmpersandGroup(segment)) {
              const parsed = parseMermaidNodeToken(token);
              if (!parsed) continue;
              edgeNodeRefs.add(parsed.id);
              if (parsed.hasShapeDeclaration) {
                declaredNodes.add(parsed.id);
              }
            }
          }
          continue;
        }

        const standalone = parseMermaidNodeToken(line);
        if (standalone?.hasShapeDeclaration) {
          declaredNodes.add(standalone.id);
        }
      }

      for (const nodeId of edgeNodeRefs) {
        if (!declaredNodes.has(nodeId)) {
          errors.push(`Undeclared Mermaid node "${nodeId}" referenced in ${relPath} (diagram #${diagramIndex})`);
        }
      }
    }
  }

  return errors;
}

function loadRepoDocs() {
  const docsDir = path.join(REPO_ROOT, "docs");
  const docFiles = [
    "README.md",
    "CHANGELOG.md",
    "client/README.md",
    "client/assets/audio/README.md",
    "web/README.md",
    ...fs
      .readdirSync(docsDir)
      .filter((f) => f.endsWith(".md") || f === "pipeline_explorer.html")
      .sort()
      .map((f) => `docs/${f}`)
  ];

  const contents = {};
  for (const relPath of docFiles) {
    contents[relPath] = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
  }
  return contents;
}

test("Doc-Sync: structured metadata tables in ALERT_PIPELINE_REFERENCE.md and SYSTEM_SPECIFICATION.md match server/src/pipeline-metadata.js", () => {
  const docs = loadRepoDocs();
  const errors = validateStructuredDocs({
    alertPipelineDoc: docs["docs/ALERT_PIPELINE_REFERENCE.md"],
    systemSpecDoc: docs["docs/SYSTEM_SPECIFICATION.md"]
  });

  assert.deepEqual(errors, [], `Documentation metadata mismatches found:\n${errors.join("\n")}`);
});

test("Doc-Sync: banned stale strings do not appear in README.md, docs/*.md, or docs/pipeline_explorer.html", () => {
  const docs = loadRepoDocs();
  assert.ok("docs/pipeline_explorer.html" in docs, "Expected loadRepoDocs() to include docs/pipeline_explorer.html");
  const errors = validateBannedStrings(docs);

  assert.deepEqual(errors, [], `Banned stale strings found:\n${errors.join("\n")}`);
});

test("Doc-Sync: docs/pipeline_explorer.html node metadata matches server/src/pipeline-metadata.js", () => {
  const docs = loadRepoDocs();
  const errors = validatePipelineExplorerHtml(docs["docs/pipeline_explorer.html"]);

  assert.deepEqual(errors, [], `Pipeline Explorer HTML metadata mismatches found:\n${errors.join("\n")}`);
});

test("Doc-Sync: docs/pipeline_explorer.html maintains responsive layout, auto-fit, collapsible legend, and >=12px text", () => {
  const docs = loadRepoDocs();
  const html = docs["docs/pipeline_explorer.html"];
  assert.ok(html, "Expected docs/pipeline_explorer.html to be loaded");

  // 1. Responsive @media breakpoints for tablet and mobile
  assert.match(html, /@media\s*\(\s*max-width:\s*1024px\s*\)/, "Missing <= 1024px responsive media query");
  assert.match(html, /@media\s*\(\s*max-width:\s*640px\s*\)/, "Missing <= 640px responsive media query");

  // 2. Detail drawer uses fixed positioning + transform instead of off-screen negative right offset
  assert.doesNotMatch(html, /right:\s*-440px/, "Detail drawer must not use off-screen right: -440px");
  assert.match(html, /#detail-drawer\s*\{[\s\S]*?position:\s*fixed;/, "Detail drawer must use position: fixed");
  assert.match(
    html,
    /#detail-drawer\s*\{[\s\S]*?transform:\s*translateX\(100%\)/,
    "Detail drawer must hide via translateX(100%)"
  );

  // 3. Auto-fit viewport scaling and touch/pinch handlers
  assert.match(html, /function\s+fitToViewport\s*\(/, "Missing fitToViewport() auto-scaling helper");
  assert.match(html, /addEventListener\(\s*["']touchstart["']/, "Missing touch pan/pinch handler");
  assert.match(html, /addEventListener\(\s*["']resize["']/, "Missing debounced resize handler");

  // 4. Collapsible Stage Legend collapsed by default with CSP-safe addEventListener
  assert.match(
    html,
    /id="btn-stage-legend"[^>]*aria-expanded="false"/,
    "Stage Legend toggle button must default to aria-expanded='false'"
  );
  assert.match(html, /id="stage-legend-popover"[^>]*hidden/, "Stage Legend popover must be hidden by default");
  assert.match(
    html,
    /getElementById\("btn-stage-legend"\)\?\.addEventListener\("click"/,
    "Stage Legend must use addEventListener"
  );

  // 5. SVG clipPath and native title tooltips for badge collision prevention
  assert.match(
    html,
    /createElementNS\([^)]+,\s*"clipPath"\)/,
    "SVG nodes must use <clipPath> to prevent badge collisions"
  );
  assert.match(html, /createElementNS\([^)]+,\s*"title"\)/, "SVG nodes must include native <title> tooltips");

  // 6. No sub-12px font-size declarations in CSS, inline styles, or SVG attributes
  const sub12Matches = [];
  const fontSizeRe = /font-size(?:\s*:\s*|"[^"]*"\s*,\s*")(\d+(?:\.\d+)?)px/gi;
  for (const m of html.matchAll(fontSizeRe)) {
    const px = Number.parseFloat(m[1]);
    if (Number.isFinite(px) && px < 12) {
      sub12Matches.push(m[0]);
    }
  }
  assert.deepEqual(sub12Matches, [], `Found sub-12px font-size declarations: ${sub12Matches.join(", ")}`);
});

test("Doc-Sync: no file:// URLs or broken relative markdown links exist in docs/ or README.md", () => {
  const docs = loadRepoDocs();
  const markdownDocs = Object.fromEntries(Object.entries(docs).filter(([relPath]) => relPath.endsWith(".md")));
  const errors = validateDocLinks(markdownDocs, REPO_ROOT);

  assert.deepEqual(errors, [], `Invalid or broken documentation links found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): changing a default constant causes clear failure naming file and key", () => {
  const docs = loadRepoDocs();
  const mutatedDefaults = {
    ...FEED_DEFAULTS,
    usgs: {
      ...FEED_DEFAULTS.usgs,
      minMagnitude: 4.5
    }
  };

  const errors = validateStructuredDocs({
    alertPipelineDoc: docs["docs/ALERT_PIPELINE_REFERENCE.md"],
    systemSpecDoc: docs["docs/SYSTEM_SPECIFICATION.md"],
    feedDefaults: mutatedDefaults
  });

  assert.ok(errors.length > 0, "Expected doc-sync validation to fail when a default constant changes");
  assert.ok(
    errors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("usgs.minMagnitude")),
    `Expected error naming docs/ALERT_PIPELINE_REFERENCE.md and usgs.minMagnitude, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): introducing a file:// link or banned stale string causes clear failure naming file and token", () => {
  const linkErrors = validateDocLinks(
    {
      "docs/ALERT_PIPELINE_REFERENCE.md": "See [explorer](file:///C:/temp/pipeline_explorer.html)"
    },
    REPO_ROOT
  );

  assert.ok(linkErrors.length > 0, "Expected link validation to fail on file:// URL");
  assert.ok(
    linkErrors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("file://")),
    `Expected error naming docs/ALERT_PIPELINE_REFERENCE.md and file://, got: ${linkErrors.join("; ")}`
  );

  const bannedErrors = validateBannedStrings({
    "docs/SYSTEM_SPECIFICATION.md": "| `PUSH_SUBSCRIBERS` | JSON Object | None | Legacy |"
  });

  assert.ok(bannedErrors.length > 0, "Expected banned string check to fail on phantom KV key");
  assert.ok(
    bannedErrors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("PUSH_SUBSCRIBERS")),
    `Expected error naming docs/SYSTEM_SPECIFICATION.md and PUSH_SUBSCRIBERS, got: ${bannedErrors.join("; ")}`
  );

  const deprecatedDrErrors = validateBannedStrings({
    "docs/SYSTEM_SPECIFICATION.md": [
      "docker exec region_alerts_mission_control sqlite3 /app/data/region_alerts.db \"VACUUM INTO '/app/data/backup.db'\"",
      "npx wrangler kv:key list --binding=HAZARD_KV > kv_keys_backup.json"
    ].join("\n")
  });

  assert.ok(
    deprecatedDrErrors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("sqlite3 /app/data/")),
    `Expected error naming sqlite3 /app/data/, got: ${deprecatedDrErrors.join("; ")}`
  );
  assert.ok(
    deprecatedDrErrors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("wrangler kv:key")),
    `Expected error naming wrangler kv:key, got: ${deprecatedDrErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): introducing stale claims into OPERATIONS_AND_DEPLOYMENT.md or ROADMAP.md causes clear failure naming file and token", () => {
  const opsErrors = validateBannedStrings({
    "docs/OPERATIONS_AND_DEPLOYMENT.md":
      "* **Ungrouped Facilities (`groupId: null`)**: Supported natively.\n* Toggle 45° forward approach threat corridors."
  });

  assert.ok(
    opsErrors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("groupId: null")),
    `Expected error naming docs/OPERATIONS_AND_DEPLOYMENT.md and groupId: null, got: ${opsErrors.join("; ")}`
  );
  assert.ok(
    opsErrors.some(
      (e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("45° forward approach threat corridors")
    ),
    `Expected error naming docs/OPERATIONS_AND_DEPLOYMENT.md and 45° forward approach threat corridors, got: ${opsErrors.join("; ")}`
  );

  const roadmapErrors = validateBannedStrings({
    "docs/ROADMAP.md": "8. SWPC geomagnetic storms ($K \\ge 5$).\n11. Day 1–3 flash flood probability polygons."
  });

  assert.ok(
    roadmapErrors.some((e) => e.includes("docs/ROADMAP.md") && e.includes("K \\ge 5")),
    `Expected error naming docs/ROADMAP.md and K \\ge 5, got: ${roadmapErrors.join("; ")}`
  );
  assert.ok(
    roadmapErrors.some((e) => e.includes("docs/ROADMAP.md") && e.includes("Day 1–3 flash flood")),
    `Expected error naming docs/ROADMAP.md and Day 1–3 flash flood, got: ${roadmapErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): mutating an auth policy constant fails with clear file and key message", () => {
  const docs = loadRepoDocs();
  const mutatedAuthPolicy = {
    ...AUTH_POLICY,
    lockoutDurationSeconds: 1800
  };

  const errors = validateStructuredDocs({
    alertPipelineDoc: docs["docs/ALERT_PIPELINE_REFERENCE.md"],
    systemSpecDoc: docs["docs/SYSTEM_SPECIFICATION.md"],
    authPolicy: mutatedAuthPolicy
  });

  assert.ok(errors.length > 0, "Expected doc-sync validation to fail when an auth policy constant changes");
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("lockoutDurationSeconds")),
    `Expected error naming docs/SYSTEM_SPECIFICATION.md and lockoutDurationSeconds, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing VIEWER_KEY in OPERATIONS_AND_DEPLOYMENT.md fails with clear file and token message", () => {
  const bannedErrors = validateBannedStrings({
    "docs/OPERATIONS_AND_DEPLOYMENT.md": "Public access uses VIEWER_KEY."
  });

  assert.ok(bannedErrors.length > 0, "Expected banned string check to fail when VIEWER_KEY is reintroduced");
  assert.ok(
    bannedErrors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("VIEWER_KEY")),
    `Expected error naming docs/OPERATIONS_AND_DEPLOYMENT.md and VIEWER_KEY, got: ${bannedErrors.join("; ")}`
  );
});

test("Doc-Sync: README.md lists every package.json script and every scripts/*.mjs utility", () => {
  const readmeContent = fs.readFileSync(path.join(REPO_ROOT, "README.md"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const scriptFiles = fs
    .readdirSync(path.join(REPO_ROOT, "scripts"))
    .filter((f) => f.endsWith(".mjs"))
    .sort();

  const errors = validateReadmeScriptsAndUtilities({ readmeContent, packageJson, scriptFiles });
  assert.deepEqual(errors, [], `README.md script/utility drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync: package.json test script and scripts/verify.mjs both invoke scripts/run-tests.mjs", () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const verifyScriptContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "verify.mjs"), "utf8");

  const errors = validateTestRunnerParity({ packageJson, verifyScriptContent });
  assert.deepEqual(errors, [], `Test runner parity mismatch found:\n${errors.join("\n")}`);
});

test("Doc-Sync: client/README.md contains no banned stale Android signing claims", () => {
  const clientReadmeContent = fs.readFileSync(path.join(REPO_ROOT, "client", "README.md"), "utf8");
  const errors = validateClientSigningDocs(clientReadmeContent);
  assert.deepEqual(errors, [], `Stale Android signing claims found:\n${errors.join("\n")}`);
});

test("Doc-Sync: client/README.md lists all client/test/*_test.dart files, matches client/lib/ layout, documents APP_VERSION/APP_BUILD, OAuth callback URI, and iOS deployment target parity, and makes no alert acknowledgment claims", () => {
  const clientReadmeContent = fs.readFileSync(path.join(REPO_ROOT, "client", "README.md"), "utf8");
  const iosPbxprojContent = fs.readFileSync(
    path.join(REPO_ROOT, "client", "ios", "Runner.xcodeproj", "project.pbxproj"),
    "utf8"
  );
  const clientTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "client", "test"))
    .filter((f) => f.endsWith("_test.dart"))
    .sort();
  const clientLibEntries = listClientLibEntries(REPO_ROOT);

  const errors = validateClientReadmeDocs({
    clientReadmeContent,
    clientTestFiles,
    clientLibEntries,
    iosPbxprojContent
  });
  assert.deepEqual(errors, [], `Flutter client README drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync: client/assets/audio/README.md documents Android res/raw/ copies, keep.xml, and generate-alert-tones.mjs", () => {
  const audioReadmeContent = fs.readFileSync(path.join(REPO_ROOT, "client", "assets", "audio", "README.md"), "utf8");
  const errors = validateClientAudioReadmeDocs({ audioReadmeContent });
  assert.deepEqual(errors, [], `Audio README drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): adding an undocumented script or utility fails naming README.md and item", () => {
  const readmeContent = fs.readFileSync(path.join(REPO_ROOT, "README.md"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const mutatedPkg = {
    ...packageJson,
    scripts: {
      ...packageJson.scripts,
      "audit:undocumented": "node scripts/undocumented-tool.mjs"
    }
  };
  const scriptFiles = [
    ...fs.readdirSync(path.join(REPO_ROOT, "scripts")).filter((f) => f.endsWith(".mjs")),
    "undocumented-tool.mjs"
  ];

  const errors = validateReadmeScriptsAndUtilities({
    readmeContent,
    packageJson: mutatedPkg,
    scriptFiles
  });

  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("audit:undocumented")),
    `Expected error naming README.md and audit:undocumented, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("undocumented-tool.mjs")),
    `Expected error naming README.md and undocumented-tool.mjs, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): diverging test runners between package.json and scripts/verify.mjs fails clearly", () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const verifyScriptContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "verify.mjs"), "utf8");

  const mutatedPkg = {
    ...packageJson,
    scripts: {
      ...packageJson.scripts,
      test: "node --test server/tests/server.test.js"
    }
  };
  const pkgErrors = validateTestRunnerParity({ packageJson: mutatedPkg, verifyScriptContent });
  assert.ok(
    pkgErrors.some((e) => e.includes("package.json") && e.includes("scripts/run-tests.mjs")),
    `Expected error naming package.json and scripts/run-tests.mjs, got: ${pkgErrors.join("; ")}`
  );

  const mutatedVerify = verifyScriptContent.replace("run-tests.mjs", "custom-tests.mjs");
  const verifyErrors = validateTestRunnerParity({ packageJson, verifyScriptContent: mutatedVerify });
  assert.ok(
    verifyErrors.some((e) => e.includes("scripts/verify.mjs") && e.includes("scripts/run-tests.mjs")),
    `Expected error naming scripts/verify.mjs and scripts/run-tests.mjs, got: ${verifyErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing regionalerts defaults or debug-fallback text fails naming client/README.md and phrase", () => {
  const staleSigningDoc = [
    "Environment variables are optional (each defaulting to `regionalerts` if unset).",
    "**Debug signing fallback**: build.gradle.kts silently falls back to the Android debug signing config."
  ].join("\n");

  const errors = validateClientSigningDocs(staleSigningDoc);
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("defaulting to regionalerts")),
    `Expected error naming client/README.md and defaulting to regionalerts, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("debug signing fallback")),
    `Expected error naming client/README.md and debug signing fallback, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: web/README.md is included in loadRepoDocs() link and banned-string coverage", () => {
  const docs = loadRepoDocs();
  assert.ok(Object.hasOwn(docs, "web/README.md"), "Expected loadRepoDocs() to include web/README.md");
});

test("Doc-Sync: frontend docs match web/tests/ suites, server/src/ui.js exports, DEBUG_SOURCEMAPS, and durable bridge guidance", () => {
  const docs = loadRepoDocs();
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();
  const syncUiContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "sync-ui.mjs"), "utf8");
  const buildUiContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "build-ui.mjs"), "utf8");
  const uiExports = extractUiExports(syncUiContent);

  assert.equal(
    uiExports.length,
    9,
    `Expected 9 server/src/ui.js exports in scripts/sync-ui.mjs, got ${uiExports.length}`
  );

  const errors = validateFrontendDocs({
    frontendArchDoc: docs["docs/FRONTEND_ARCHITECTURE.md"],
    webReadmeDoc: docs["web/README.md"],
    readmeDoc: docs["README.md"],
    webTestFiles,
    uiExports,
    requireDebugSourcemaps: /\bDEBUG_SOURCEMAPS\b/.test(buildUiContent)
  });

  assert.deepEqual(errors, [], `Frontend documentation drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): omitting a web/tests/ suite fails clearly naming file and test suite", () => {
  const docs = loadRepoDocs();
  const webTestFiles = [
    ...fs
      .readdirSync(path.join(REPO_ROOT, "web", "tests"))
      .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs")),
    "undocumented_widget.test.js"
  ];
  const uiExports = extractUiExports(fs.readFileSync(path.join(REPO_ROOT, "scripts", "sync-ui.mjs"), "utf8"));

  const errors = validateFrontendDocs({
    frontendArchDoc: docs["docs/FRONTEND_ARCHITECTURE.md"],
    webReadmeDoc: docs["web/README.md"],
    readmeDoc: docs["README.md"],
    webTestFiles,
    uiExports
  });

  assert.ok(
    errors.some(
      (e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("web/tests/undocumented_widget.test.js")
    ),
    `Expected error naming docs/FRONTEND_ARCHITECTURE.md and web/tests/undocumented_widget.test.js, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("web/README.md") && e.includes(`expected ${webTestFiles.length}`)),
    `Expected stale suite count error naming web/README.md, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing stale window.* counts, line ranges, or missing build flags fails clearly", () => {
  const docs = loadRepoDocs();
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"));
  const uiExports = extractUiExports(fs.readFileSync(path.join(REPO_ROOT, "scripts", "sync-ui.mjs"), "utf8"));

  const mutatedArch =
    docs["docs/FRONTEND_ARCHITECTURE.md"]
      .replaceAll("DEBUG_SOURCEMAPS", "REMOVED_FLAG")
      .replaceAll("JS_PAGE_ETAG", "REMOVED_EXPORT") +
    "\n`web/src/main.js` explicitly attaches **275 exported symbols** onto `window.*` (lines 315–633).\n";

  const errors = validateFrontendDocs({
    frontendArchDoc: mutatedArch,
    webReadmeDoc: docs["web/README.md"],
    readmeDoc: docs["README.md"],
    webTestFiles,
    uiExports
  });

  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("stale 275 symbol count")),
    `Expected error naming docs/FRONTEND_ARCHITECTURE.md and stale 275 symbol count, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some(
      (e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("out-of-bounds main.js line range (315-633)")
    ),
    `Expected error naming docs/FRONTEND_ARCHITECTURE.md and out-of-bounds line range, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("JS_PAGE_ETAG")),
    `Expected error naming docs/FRONTEND_ARCHITECTURE.md and JS_PAGE_ETAG, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("DEBUG_SOURCEMAPS")),
    `Expected error naming docs/FRONTEND_ARCHITECTURE.md and DEBUG_SOURCEMAPS, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): missing token codegen/tides contracts or reintroducing flyout-basemap and brittle line citations fails clearly", () => {
  const docs = loadRepoDocs();
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"));
  const uiExports = extractUiExports(fs.readFileSync(path.join(REPO_ROOT, "scripts", "sync-ui.mjs"), "utf8"));

  const mutatedArch =
    docs["docs/FRONTEND_ARCHITECTURE.md"]
      .replaceAll("generate-tokens.mjs", "removed-token-script.mjs")
      .replaceAll("shared/design-tokens.json", "removed-tokens.json")
      .replaceAll("GET /api/map/tides", "GET /api/map/removed") +
    "\nSee `web/src/main.js` (`L292-L298`), `web/src/core/nav.js` (`L421-L439`), and `flyout-basemap`.\n";

  const errors = validateFrontendDocs({
    frontendArchDoc: mutatedArch,
    webReadmeDoc: docs["web/README.md"].replaceAll("generate-tokens.mjs", "removed-token-script.mjs"),
    readmeDoc: docs["README.md"],
    webTestFiles,
    uiExports
  });

  for (const expectedFragment of [
    "generate-tokens.mjs",
    "shared/design-tokens.json",
    "GET /api/map/tides",
    "removed flyout-basemap popover",
    "brittle shifted main.js line citation (L292-L298)",
    "brittle shifted nav.js line citation (L421-L439)"
  ]) {
    assert.ok(
      errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes(expectedFragment)),
      `Expected error naming docs/FRONTEND_ARCHITECTURE.md and "${expectedFragment}", got: ${errors.join("; ")}`
    );
  }
  assert.ok(
    errors.some((e) => e.includes("web/README.md") && e.includes("generate-tokens.mjs")),
    `Expected error naming web/README.md and generate-tokens.mjs, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: SCHEDULED_FEED_CADENCES and MAP_ONLY_PROVIDERS align with DEFAULT_CONFIG.feeds", () => {
  const expectedEnabled = buildExpectedScheduledFeedMap(DEFAULT_CONFIG.feeds);
  const cadenceKeys = Object.keys(SCHEDULED_FEED_CADENCES).sort();
  const configKeys = Object.keys(expectedEnabled).sort();

  assert.deepEqual(
    cadenceKeys,
    configKeys,
    `SCHEDULED_FEED_CADENCES keys (${cadenceKeys.join(", ")}) must match enabled DEFAULT_CONFIG.feeds (${configKeys.join(", ")})`
  );

  for (const [feedId, intervalMinutes] of Object.entries(SCHEDULED_FEED_CADENCES)) {
    assert.equal(
      String(intervalMinutes),
      expectedEnabled[feedId],
      `SCHEDULED_FEED_CADENCES.${feedId} must match DEFAULT_CONFIG.feeds.${feedId}.intervalMinutes`
    );
  }

  for (const providerId of MAP_ONLY_PROVIDERS) {
    assert.ok(
      !(providerId in expectedEnabled),
      `Map-only provider "${providerId}" must not be enabled in DEFAULT_CONFIG.feeds`
    );
  }
});

test("Doc-Sync (Negative): changing a DEFAULT_CONFIG.feeds interval fails clearly naming SYSTEM_SPECIFICATION.md and feed key", () => {
  const docs = loadRepoDocs();
  const mutatedFeeds = {
    ...DEFAULT_CONFIG.feeds,
    nhc: {
      ...DEFAULT_CONFIG.feeds.nhc,
      intervalMinutes: 15
    }
  };

  const errors = validateStructuredDocs({
    alertPipelineDoc: docs["docs/ALERT_PIPELINE_REFERENCE.md"],
    systemSpecDoc: docs["docs/SYSTEM_SPECIFICATION.md"],
    defaultFeedConfigs: mutatedFeeds
  });

  assert.ok(errors.length > 0, "Expected doc-sync validation to fail when a feed interval changes");
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("nhc")),
    `Expected error naming docs/SYSTEM_SPECIFICATION.md and nhc, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): listing rivers or ndbc as a cron alert feed fails clearly naming SYSTEM_SPECIFICATION.md and provider", () => {
  const docs = loadRepoDocs();
  const mutatedSpec = docs["docs/SYSTEM_SPECIFICATION.md"].replace(
    "<!-- DOC_SYNC:FEED_SCHEDULE:END -->",
    [
      "| **13** | `rivers` | **USGS River Gauges** | `waterservices.usgs.gov` | USGS NWIS | `30` | 🟢 Production |",
      "| **14** | `ndbc` | **NOAA NDBC Marine Buoys** | `ndbc.noaa.gov` | NOAA NDBC | `30` | 🟢 Production |",
      "<!-- DOC_SYNC:FEED_SCHEDULE:END -->"
    ].join("\n")
  );

  const errors = validateStructuredDocs({
    alertPipelineDoc: docs["docs/ALERT_PIPELINE_REFERENCE.md"],
    systemSpecDoc: mutatedSpec
  });

  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("rivers")),
    `Expected error naming docs/SYSTEM_SPECIFICATION.md and rivers, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("ndbc")),
    `Expected error naming docs/SYSTEM_SPECIFICATION.md and ndbc, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing shouldRunFeed, realtime2/{STATION_ID}.txt, or feeds.rivers.intervalMinutes fails clearly", () => {
  const staleDoc = [
    "if (await shouldRunFeed(env, 'nhc', 1500000)) {}",
    "Source: https://www.ndbc.noaa.gov/data/realtime2/{STATION_ID}.txt",
    "Frequency: Checked every 30 minutes (feeds.rivers.intervalMinutes: 30)"
  ].join("\n");

  const errors = validateBannedStrings({
    "docs/SYSTEM_SPECIFICATION.md": staleDoc
  });

  for (const token of ["shouldRunFeed", "realtime2/{STATION_ID}.txt", "feeds.rivers.intervalMinutes"]) {
    assert.ok(
      errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes(token)),
      `Expected error naming docs/SYSTEM_SPECIFICATION.md and ${token}, got: ${errors.join("; ")}`
    );
  }
});
test("Doc-Sync (Negative): injecting stale tokens into docs/pipeline_explorer.html fails naming file and offending token", () => {
  const docs = loadRepoDocs();
  const mutatedHtml = docs["docs/pipeline_explorer.html"]
    .replace("Custom CAP-XML + OpenFEMA", "tds.fema.gov")
    .replace("🟢 [ALL-CLEAR]", "✅ [ALL-CLEAR]")
    .replace(
      "National Hurricane Center ATCF model files",
      "Iowa Environmental Mesonet (IEM) / NOAA ATCF Guidance REST API"
    );

  const bannedErrors = validateBannedStrings({
    "docs/pipeline_explorer.html": mutatedHtml
  });

  assert.ok(
    bannedErrors.some((e) => e.includes("docs/pipeline_explorer.html") && e.includes("tds.fema.gov")),
    `Expected error naming docs/pipeline_explorer.html and tds.fema.gov, got: ${bannedErrors.join("; ")}`
  );
  assert.ok(
    bannedErrors.some((e) => e.includes("docs/pipeline_explorer.html") && e.includes("✅ [ALL-CLEAR")),
    `Expected error naming docs/pipeline_explorer.html and ✅ [ALL-CLEAR, got: ${bannedErrors.join("; ")}`
  );
  assert.ok(
    bannedErrors.some((e) => e.includes("docs/pipeline_explorer.html") && e.includes("ATCF Guidance REST API")),
    `Expected error naming docs/pipeline_explorer.html and ATCF Guidance REST API, got: ${bannedErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): mutating canonical node metadata in docs/pipeline_explorer.html fails naming file, node, and token", () => {
  const docs = loadRepoDocs();
  const mutatedHtml = docs["docs/pipeline_explorer.html"]
    .replaceAll("config.feeds.airnow.apiKey", "airnow.apiKey")
    .replaceAll("CMC", "GEM_OMITTED")
    .replaceAll("🟢 [CANCELLED EARLY]", "[CANCELLED]");

  const metadataErrors = validatePipelineExplorerHtml(mutatedHtml);

  assert.ok(
    metadataErrors.some(
      (e) =>
        e.includes("docs/pipeline_explorer.html") && e.includes("e_airnow") && e.includes("config.feeds.airnow.apiKey")
    ),
    `Expected error naming docs/pipeline_explorer.html, e_airnow, and config.feeds.airnow.apiKey, got: ${metadataErrors.join("; ")}`
  );
  assert.ok(
    metadataErrors.some((e) => e.includes("docs/pipeline_explorer.html") && e.includes("e_iem") && e.includes("CMC")),
    `Expected error naming docs/pipeline_explorer.html, e_iem, and CMC, got: ${metadataErrors.join("; ")}`
  );
  assert.ok(
    metadataErrors.some(
      (e) => e.includes("docs/pipeline_explorer.html") && e.includes("n_clear") && e.includes("🟢 [CANCELLED EARLY]")
    ),
    `Expected error naming docs/pipeline_explorer.html, n_clear, and 🟢 [CANCELLED EARLY], got: ${metadataErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): omitting a Flutter test file, release build flag, or reintroducing alert acknowledgment claims fails naming client/README.md and item", () => {
  const clientReadmeContent = fs.readFileSync(path.join(REPO_ROOT, "client", "README.md"), "utf8");
  const clientTestFiles = [
    ...fs
      .readdirSync(path.join(REPO_ROOT, "client", "test"))
      .filter((f) => f.endsWith("_test.dart"))
      .sort(),
    "undocumented_feature_test.dart"
  ];

  const mutatedReadme =
    clientReadmeContent.replaceAll("APP_VERSION", "OMITTED_VERSION").replaceAll("APP_BUILD", "OMITTED_BUILD") +
    "\n- Instant silence/acknowledge controls for active alerts.\n";

  const errors = validateClientReadmeDocs({
    clientReadmeContent: mutatedReadme,
    clientTestFiles
  });

  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("undocumented_feature_test.dart")),
    `Expected error naming client/README.md and undocumented_feature_test.dart, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("APP_VERSION")),
    `Expected error naming client/README.md and APP_VERSION, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("APP_BUILD")),
    `Expected error naming client/README.md and APP_BUILD, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("alert acknowledgment claim")),
    `Expected error naming client/README.md and alert acknowledgment claim, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: documented test suite, script, web/src/, and Flutter test counts match repository and no stale 2.44.0 MCP version exists", () => {
  const docs = loadRepoDocs();
  const serverTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "server", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();
  const clientTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "client", "test"))
    .filter((f) => f.endsWith("_test.dart"))
    .sort();
  const scriptFiles = fs
    .readdirSync(path.join(REPO_ROOT, "scripts"))
    .filter((f) => f.endsWith(".mjs"))
    .sort();
  const webSrcFiles = listWebSrcFiles(REPO_ROOT);

  const errors = validateDocInventories({
    docs,
    serverTestFiles,
    webTestFiles,
    clientTestFiles,
    scriptFiles,
    webSrcFiles
  });
  assert.deepEqual(errors, [], `Documentation inventory drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync: all Mermaid flowchart edges across markdown docs reference declared nodes", () => {
  const docs = loadRepoDocs();
  const markdownDocs = Object.fromEntries(Object.entries(docs).filter(([relPath]) => relPath.endsWith(".md")));
  const errors = validateMermaidNodeReferences(markdownDocs);
  assert.deepEqual(errors, [], `Broken Mermaid node references found:\n${errors.join("\n")}`);
});

test("Doc-Sync: audit-api-docs.mjs scans CHANGELOG.md, web/README.md, and client/README.md for hygiene issues", () => {
  const scannedRelPaths = getMarkdownFilesToScan(REPO_ROOT).map((p) => path.relative(REPO_ROOT, p).replace(/\\/g, "/"));
  for (const expectedDoc of ["README.md", "CHANGELOG.md", "web/README.md", "client/README.md"]) {
    assert.ok(
      scannedRelPaths.includes(expectedDoc),
      `Expected getMarkdownFilesToScan() to include ${expectedDoc}, got: ${scannedRelPaths.join(", ")}`
    );
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "nws-audit-hygiene-"));
  try {
    fs.mkdirSync(path.join(tmpRoot, "web"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "client"), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, "README.md"), "# Clean\n", "utf8");
    fs.writeFileSync(path.join(tmpRoot, "CHANGELOG.md"), "See [local](file:///C:/tmp/out.md)\n", "utf8");
    fs.writeFileSync(path.join(tmpRoot, "web", "README.md"), "Calls /api/drills/trigger directly.\n", "utf8");
    fs.writeFileSync(
      path.join(tmpRoot, "client", "README.md"),
      "Path: C:/Temp Working Copies/client/README.md\n",
      "utf8"
    );

    const files = getMarkdownFilesToScan(tmpRoot);
    const issues = scanDocHygiene(files, tmpRoot);
    assert.ok(
      issues.some((e) => e.includes("CHANGELOG.md") && e.includes("file:// URI")),
      `Expected CHANGELOG.md file:// hygiene failure, got: ${issues.join("; ")}`
    );
    assert.ok(
      issues.some((e) => e.replace(/\\/g, "/").includes("web/README.md") && e.includes("/api/drills/trigger")),
      `Expected web/README.md removed route failure, got: ${issues.join("; ")}`
    );
    assert.ok(
      issues.some(
        (e) => e.replace(/\\/g, "/").includes("client/README.md") && e.includes("hardcoded local Windows path")
      ),
      `Expected client/README.md Windows path failure, got: ${issues.join("; ")}`
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Doc-Sync (Negative): drifted web/src/ counts, omitted server/tests/ filenames, and stale CHANGELOG [Unreleased] counts fail while historical release blocks stay immutable", () => {
  const docs = loadRepoDocs();
  const serverTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "server", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();
  const clientTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "client", "test"))
    .filter((f) => f.endsWith("_test.dart"))
    .sort();
  const scriptFiles = fs
    .readdirSync(path.join(REPO_ROOT, "scripts"))
    .filter((f) => f.endsWith(".mjs"))
    .sort();
  const webSrcFiles = listWebSrcFiles(REPO_ROOT);

  // Historical release section with old counts must NOT trigger a failure
  const docsWithHistoricalNumbers = {
    ...docs,
    "CHANGELOG.md":
      docs["CHANGELOG.md"] +
      "\n## [v2.100] - 2026-01-01\n- Shipped 5 `scripts/*.mjs` utilities, 3 Node.js test suites, and 2 Flutter test files.\n"
  };
  assert.deepEqual(
    validateDocInventories({
      docs: docsWithHistoricalNumbers,
      serverTestFiles,
      webTestFiles,
      clientTestFiles,
      scriptFiles,
      webSrcFiles
    }),
    [],
    "Expected historical release blocks in CHANGELOG.md to remain immutable and ignored by [Unreleased] count checks"
  );

  // Drifted web/src/ count and omitted server/tests/ file
  const errors = validateDocInventories({
    docs: {
      ...docs,
      "CHANGELOG.md": docs["CHANGELOG.md"].replace(
        `${scriptFiles.length} \`scripts/*.mjs\` utilities`,
        "15 `scripts/*.mjs` utilities"
      )
    },
    serverTestFiles: [...serverTestFiles, "undocumented-server-guard.test.js"],
    webTestFiles,
    clientTestFiles,
    scriptFiles,
    webSrcFiles: [...webSrcFiles, "extra/undocumented_module.js"]
  });

  const expectedWebSrc = webSrcFiles.length + 1;
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes(String(expectedWebSrc))),
    `Expected README.md web/src/ count error for ${expectedWebSrc}, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes(String(expectedWebSrc))),
    `Expected docs/FRONTEND_ARCHITECTURE.md web/src/ count error for ${expectedWebSrc}, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some(
      (e) =>
        e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("server/tests/undocumented-server-guard.test.js")
    ),
    `Expected docs/OPERATIONS_AND_DEPLOYMENT.md missing server test error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("CHANGELOG.md [Unreleased]") && e.includes("scripts/*.mjs")),
    `Expected CHANGELOG.md [Unreleased] scripts count error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): missing or stale client/lib/ entries in client/README.md fail clearly", () => {
  const clientReadmeContent = fs.readFileSync(path.join(REPO_ROOT, "client", "README.md"), "utf8");
  const clientTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "client", "test"))
    .filter((f) => f.endsWith("_test.dart"))
    .sort();
  const clientLibEntries = [...listClientLibEntries(REPO_ROOT), "unlisted_module.dart"];
  const mutatedReadme = clientReadmeContent.replace(
    "└── widgets/",
    "├── ghost_removed_dir/  # Stale directory\n└── widgets/"
  );

  const errors = validateClientReadmeDocs({
    clientReadmeContent: mutatedReadme,
    clientTestFiles,
    clientLibEntries
  });

  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("unlisted_module.dart")),
    `Expected missing client/lib/ entry error for unlisted_module.dart, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("ghost_removed_dir/")),
    `Expected stale client/lib/ entry error for ghost_removed_dir/, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): undeclared Mermaid edge targets fail naming file and node ID", () => {
  const brokenMermaidDoc = [
    "# Sample Pipeline",
    "```mermaid",
    "flowchart TD",
    '    L_EXP{"Geographic Expansion?"}',
    '    NOTIF_EXP["Expanded"]',
    "    L_EXP -- Yes --> NOTIF_EXP",
    "    L_EXP -- No --> L_REM",
    "    L_REM -- Yes --> NOTIF_REM",
    "```"
  ].join("\n");

  const errors = validateMermaidNodeReferences({
    "docs/ALERT_PIPELINE_REFERENCE.md": brokenMermaidDoc
  });

  assert.ok(
    errors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("L_REM")),
    `Expected undeclared Mermaid node error for L_REM, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("NOTIF_REM")),
    `Expected undeclared Mermaid node error for NOTIF_REM, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing legacy v1 5-tier alert profile wording fails naming file and token", () => {
  const errors = validateBannedStrings({
    "docs/OPERATIONS_AND_DEPLOYMENT.md": "5-tier alert profiles (`Off`–`Extreme`)",
    "docs/ALERT_PIPELINE_REFERENCE.md": "4 customizable tiers `Low`/`Medium`/`High`/`Extreme` + `Off`",
    "client/README.md":
      "Granular 5-Tier Alert Profiles: Customizable `Off`, `Low`, `Medium`, `High`, and `Extreme` alert tiers"
  });

  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("5-tier alert profile")),
    `Expected banned 5-tier wording error for docs/OPERATIONS_AND_DEPLOYMENT.md, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("`Off`–`Extreme`")),
    `Expected banned Off-Extreme wording error for docs/OPERATIONS_AND_DEPLOYMENT.md, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("`Low`/`Medium`/`High`/`Extreme`")),
    `Expected banned Low/Medium/High/Extreme wording error for docs/ALERT_PIPELINE_REFERENCE.md, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("5-tier alert profile")),
    `Expected banned 5-tier wording error for client/README.md, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): broken same-file #anchor fails clearly while GitHub punctuation slugs (& -> --) pass", () => {
  const validDoc = [
    "1. [UI & Access Control](#3-user-interface--access-control-specification)",
    "# 3. User Interface & Access Control Specification"
  ].join("\n");
  assert.deepEqual(
    validateDocLinks({ "docs/SAMPLE.md": validDoc }, REPO_ROOT),
    [],
    "Expected GitHub-style double-hyphen anchor from '&' to validate cleanly"
  );

  const brokenDoc = [
    "1. [UI & Settings](#3-user-interface--settings-specification)",
    "# 3. User Interface & Access Control Specification"
  ].join("\n");
  const errors = validateDocLinks({ "docs/SAMPLE.md": brokenDoc }, REPO_ROOT);
  assert.ok(
    errors.some((e) => e.includes("docs/SAMPLE.md") && e.includes("#3-user-interface--settings-specification")),
    `Expected broken anchor error naming docs/SAMPLE.md and target anchor, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): drifted inventory counts or stale 2.44.0 MCP version fail naming file and expected count", () => {
  const docs = loadRepoDocs();
  const serverTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "server", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();
  const clientTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "client", "test"))
    .filter((f) => f.endsWith("_test.dart"))
    .sort();
  const scriptFiles = fs
    .readdirSync(path.join(REPO_ROOT, "scripts"))
    .filter((f) => f.endsWith(".mjs"))
    .sort();

  const mutatedDocs = {
    ...docs,
    "docs/OPERATIONS_AND_DEPLOYMENT.md": `${docs["docs/OPERATIONS_AND_DEPLOYMENT.md"]}\n| \`mcp/server.mjs\` | \`2.44.0\` |\n`
  };

  const errors = validateDocInventories({
    docs: mutatedDocs,
    serverTestFiles: [...serverTestFiles, "extra.test.js"],
    webTestFiles: [...webTestFiles, "extra_web.test.js"],
    clientTestFiles: [...clientTestFiles, "extra_test.dart"],
    scriptFiles: [...scriptFiles, "extra-script.mjs"]
  });

  const expectedTotal = serverTestFiles.length + webTestFiles.length + 2;
  const expectedScripts = scriptFiles.length + 1;
  const expectedClient = clientTestFiles.length + 1;

  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes(String(expectedTotal))),
    `Expected README.md error with total count ${expectedTotal}, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes(String(expectedScripts))),
    `Expected README.md error with script count ${expectedScripts}, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes(String(expectedClient))),
    `Expected README.md error with client test count ${expectedClient}, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("2.44.0")),
    `Expected stale MCP version 2.44.0 error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes(String(expectedTotal))),
    `Expected docs/FRONTEND_ARCHITECTURE.md error with total count ${expectedTotal}, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("web/README.md") && e.includes(String(expectedTotal))),
    `Expected web/README.md error with total count ${expectedTotal}, got: ${errors.join("; ")}`
  );

  const flyoutErrors = validateDocInventories({
    docs: {
      ...docs,
      "docs/SYSTEM_SPECIFICATION.md": `${docs["docs/SYSTEM_SPECIFICATION.md"]}\nUses \`flyout-basemap\`.\n`
    },
    serverTestFiles,
    webTestFiles,
    clientTestFiles,
    scriptFiles
  });
  assert.ok(
    flyoutErrors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("flyout-basemap")),
    `Expected docs/SYSTEM_SPECIFICATION.md flyout-basemap error, got: ${flyoutErrors.join("; ")}`
  );
});

test("Doc-Sync: no files under graft/ are tracked in git", () => {
  const trackedGraftFiles = listTrackedGraftFiles(REPO_ROOT);
  const errors = validateNoTrackedGraftFiles(trackedGraftFiles);
  assert.deepEqual(errors, [], `Tracked graft/ artifacts found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): tracking a file under graft/ fails with clear file error", () => {
  const directErrors = validateNoTrackedGraftFiles(["README.md", "graft/INDEX.md", "graft/.cache/ask-index.json"]);
  assert.equal(directErrors.length, 2, `Expected 2 errors for tracked graft/ files, got: ${directErrors.join("; ")}`);
  assert.ok(
    directErrors.some((e) => e.includes("graft/INDEX.md")),
    `Expected error naming graft/INDEX.md, got: ${directErrors.join("; ")}`
  );
  assert.ok(
    directErrors.some((e) => e.includes("graft/.cache/ask-index.json")),
    `Expected error naming graft/.cache/ask-index.json, got: ${directErrors.join("; ")}`
  );

  // End-to-end check against a real temporary git index with a force-added graft/ file
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "nws-doc-sync-graft-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: tmpRepo });
    fs.mkdirSync(path.join(tmpRepo, "graft"), { recursive: true });
    fs.writeFileSync(path.join(tmpRepo, "graft", "INDEX.md"), "# stale\n", "utf8");
    execFileSync("git", ["add", "-f", "graft/INDEX.md"], { cwd: tmpRepo });

    const tracked = listTrackedGraftFiles(tmpRepo);
    const repoErrors = validateNoTrackedGraftFiles(tracked);
    assert.ok(
      repoErrors.some((e) => e.includes("graft/INDEX.md")),
      `Expected git ls-files check to catch graft/INDEX.md, got: ${repoErrors.join("; ")}`
    );
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test("Doc-Sync: client/android/app/google-services.json is untracked & gitignored and google-services.example.json has no AIzaSy keys", () => {
  const trackedFiles = listTrackedGoogleServicesFiles(REPO_ROOT);
  const isIgnored = isPathGitIgnored(ANDROID_GOOGLE_SERVICES_PATH, REPO_ROOT);
  const exampleFullPath = path.join(REPO_ROOT, ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH);
  const exampleJsonContent = fs.existsSync(exampleFullPath) ? fs.readFileSync(exampleFullPath, "utf8") : "";

  const errors = validateGoogleServicesHygiene({
    trackedFiles,
    isIgnored,
    exampleJsonContent
  });
  assert.deepEqual(errors, [], `Android Firebase config hygiene violations found:\n${errors.join("\n")}`);
  assert.equal(
    isPathGitIgnored(ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH, REPO_ROOT),
    false,
    `Expected ${ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH} not to be gitignored`
  );
});

test("Doc-Sync (Negative): tracking google-services.json, missing gitignore, or leaking AIzaSy key in example fails clearly", () => {
  const directErrors = validateGoogleServicesHygiene({
    trackedFiles: [ANDROID_GOOGLE_SERVICES_PATH],
    isIgnored: false,
    exampleJsonContent: JSON.stringify({
      project_info: { project_id: "demo" },
      client: [{ api_key: [{ current_key: "AIzaSyFakeLeakedKey1234567890" }] }]
    })
  });

  assert.ok(
    directErrors.some((e) => e.includes(ANDROID_GOOGLE_SERVICES_PATH) && e.includes("Tracked file")),
    `Expected tracked google-services.json error, got: ${directErrors.join("; ")}`
  );
  assert.ok(
    directErrors.some((e) => e.includes(ANDROID_GOOGLE_SERVICES_PATH) && e.includes(".gitignore")),
    `Expected missing .gitignore error, got: ${directErrors.join("; ")}`
  );
  assert.ok(
    directErrors.some((e) => e.includes(ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH) && e.includes("AIzaSy")),
    `Expected AIzaSy key error, got: ${directErrors.join("; ")}`
  );

  // End-to-end check against a temporary git repo with force-added google-services.json and no .gitignore
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "nws-doc-sync-gs-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: tmpRepo });
    const appDir = path.join(tmpRepo, "client", "android", "app");
    fs.mkdirSync(appDir, { recursive: true });
    fs.writeFileSync(path.join(appDir, "google-services.json"), "{}\n", "utf8");
    execFileSync("git", ["add", "-f", ANDROID_GOOGLE_SERVICES_PATH], { cwd: tmpRepo });

    const repoErrors = validateGoogleServicesHygiene({
      trackedFiles: listTrackedGoogleServicesFiles(tmpRepo),
      isIgnored: isPathGitIgnored(ANDROID_GOOGLE_SERVICES_PATH, tmpRepo),
      exampleJsonContent: "{ invalid json"
    });
    assert.ok(
      repoErrors.some((e) => e.includes(ANDROID_GOOGLE_SERVICES_PATH) && e.includes("Tracked file")),
      `Expected git ls-files check to catch tracked google-services.json, got: ${repoErrors.join("; ")}`
    );
    assert.ok(
      repoErrors.some((e) => e.includes(ANDROID_GOOGLE_SERVICES_PATH) && e.includes(".gitignore")),
      `Expected git check-ignore to catch unignored google-services.json, got: ${repoErrors.join("; ")}`
    );
    assert.ok(
      repoErrors.some((e) => e.includes(ANDROID_GOOGLE_SERVICES_EXAMPLE_PATH) && e.includes("not valid JSON")),
      `Expected invalid JSON error, got: ${repoErrors.join("; ")}`
    );
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test("Doc-Sync: no files under pr-assets// are tracked in git and client/ binary assets remain intact", () => {
  const trackedPrAssets = listTrackedPrAssetsFiles(REPO_ROOT);
  const prErrors = validateNoTrackedPrAssetsFiles(trackedPrAssets);
  assert.deepEqual(prErrors, [], `Tracked pr-assets/ media found:\n${prErrors.join("\n")}`);

  const clientBinaries = listTrackedClientBinaryAssets(REPO_ROOT);
  assert.ok(
    clientBinaries.length >= 55,
    `Expected all 55 legitimate binary assets under client/ to remain tracked, found ${clientBinaries.length}`
  );
  assert.ok(
    clientBinaries.some((f) => f.startsWith("client/assets/images/")),
    "Expected brand images under client/assets/images/ to remain tracked"
  );
  assert.ok(
    clientBinaries.some((f) => f.startsWith("client/android/app/src/main/res/raw/") && f.endsWith(".wav")),
    "Expected synthesized .wav alert tones under client/android/app/src/main/res/raw/ to remain tracked"
  );

  const guardrailErrors = validatePrMediaWorkflowAndRulesets(REPO_ROOT);
  assert.deepEqual(guardrailErrors, [], `PR media workflow / ruleset guardrail errors:\n${guardrailErrors.join("\n")}`);
});

test("Doc-Sync (Negative): tracking a file under pr-assets/ fails with clear file error", () => {
  const directErrors = validateNoTrackedPrAssetsFiles([
    "README.md",
    "pr-assets/run-1/session.mp4",
    "pr-assets/run-1/walkthrough.webp"
  ]);
  assert.equal(
    directErrors.length,
    2,
    `Expected 2 errors for tracked pr-assets/ files, got: ${directErrors.join("; ")}`
  );
  assert.ok(
    directErrors.some((e) => e.includes("pr-assets/run-1/session.mp4")),
    `Expected error naming pr-assets/run-1/session.mp4, got: ${directErrors.join("; ")}`
  );

  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "nws-doc-sync-pr-assets-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: tmpRepo });
    fs.mkdirSync(path.join(tmpRepo, "pr-assets", "run-1"), { recursive: true });
    fs.writeFileSync(path.join(tmpRepo, "pr-assets", "run-1", "session.mp4"), "fake-mp4", "utf8");
    execFileSync("git", ["add", "-f", "pr-assets/run-1/session.mp4"], { cwd: tmpRepo });

    const tracked = listTrackedPrAssetsFiles(tmpRepo);
    const repoErrors = validateNoTrackedPrAssetsFiles(tracked);
    assert.ok(
      repoErrors.some((e) => e.includes("pr-assets/run-1/session.mp4")),
      `Expected git ls-files check to catch pr-assets/run-1/session.mp4, got: ${repoErrors.join("; ")}`
    );
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test("Doc-Sync (Negative): cleanup-pr-assets-branch.yml missing push/schedule triggers or guards fails validation", () => {
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "nws-doc-sync-cleanup-wf-"));
  try {
    fs.writeFileSync(path.join(tmpRepo, ".gitignore"), "pr-assets/\n", "utf8");
    fs.mkdirSync(path.join(tmpRepo, ".github", "workflows"), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, ".github", "rulesets"), { recursive: true });
    fs.copyFileSync(
      path.join(REPO_ROOT, ".github", "workflows", "pr-verification.yml"),
      path.join(tmpRepo, ".github", "workflows", "pr-verification.yml")
    );
    fs.copyFileSync(
      path.join(REPO_ROOT, ".github", "rulesets", "block-pr-assets.json"),
      path.join(tmpRepo, ".github", "rulesets", "block-pr-assets.json")
    );
    fs.writeFileSync(
      path.join(tmpRepo, ".github", "workflows", "cleanup-pr-assets-branch.yml"),
      [
        "name: Manual Only",
        "on:",
        "  workflow_dispatch:",
        "permissions:",
        "  contents: read",
        "jobs:",
        "  noop:",
        "    runs-on: ubuntu-latest",
        "    steps:",
        "      - run: echo noop"
      ].join("\n"),
      "utf8"
    );

    const errors = validatePrMediaWorkflowAndRulesets(tmpRepo);
    assert.ok(
      errors.some((e) => e.includes("push trigger")),
      `Expected missing push trigger error, got: ${errors.join("; ")}`
    );
    assert.ok(
      errors.some((e) => e.includes("schedule cron trigger")),
      `Expected missing schedule trigger error, got: ${errors.join("; ")}`
    );
    assert.ok(
      errors.some((e) => e.includes("main and tag reachability")),
      `Expected missing reachability guard error, got: ${errors.join("; ")}`
    );
    assert.ok(
      errors.some((e) => e.includes("GITHUB_STEP_SUMMARY")),
      `Expected missing GITHUB_STEP_SUMMARY error, got: ${errors.join("; ")}`
    );
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test("Doc-Sync (Negative): ungated pr-verification-media job or unconditional PR comment fails validation", () => {
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "nws-doc-sync-pr-media-gate-"));
  try {
    fs.writeFileSync(path.join(tmpRepo, ".gitignore"), "pr-assets/\n", "utf8");
    fs.mkdirSync(path.join(tmpRepo, ".github", "workflows"), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, ".github", "rulesets"), { recursive: true });
    fs.copyFileSync(
      path.join(REPO_ROOT, ".github", "workflows", "cleanup-pr-assets-branch.yml"),
      path.join(tmpRepo, ".github", "workflows", "cleanup-pr-assets-branch.yml")
    );
    fs.copyFileSync(
      path.join(REPO_ROOT, ".github", "rulesets", "block-pr-assets.json"),
      path.join(tmpRepo, ".github", "rulesets", "block-pr-assets.json")
    );
    const originalWorkflow = fs.readFileSync(
      path.join(REPO_ROOT, ".github", "workflows", "pr-verification.yml"),
      "utf8"
    );
    const brokenWorkflow = originalWorkflow
      .replace(
        /if: >-\n\s+github\.event_name == 'workflow_dispatch' \|\|\n\s+\(github\.event_name == 'pull_request' && contains\(github\.event\.pull_request\.labels\.\*\.name, 'capture-media'\)\)/,
        "if: github.event_name == 'pull_request' || github.event_name == 'workflow_dispatch'"
      )
      .replace(/\s+steps\.media_audit\.outputs\.file_count != '0' &&\n/, "\n");
    fs.writeFileSync(path.join(tmpRepo, ".github", "workflows", "pr-verification.yml"), brokenWorkflow, "utf8");

    const errors = validatePrMediaWorkflowAndRulesets(tmpRepo);
    assert.ok(
      errors.some((e) => e.includes("capture-media")),
      `Expected missing capture-media gate error, got: ${errors.join("; ")}`
    );
    assert.ok(
      errors.some((e) => e.includes("file_count != '0'")),
      `Expected missing non-zero file_count comment guard error, got: ${errors.join("; ")}`
    );
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

function isMarkdownTableSeparatorLine(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith("|")) return false;
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function extractFirstMarkdownTableCell(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith("|")) return "";
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/);
  return (cells[0] || "").trim();
}

function normalizeTableCommandCell(cell) {
  return String(cell || "")
    .trim()
    .replace(/^`+|`+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractWorkflowRunCommands(workflowText) {
  const commands = [];
  for (const line of String(workflowText || "").split(/\r?\n/)) {
    const match = line.match(/^\s*run:\s*(.+?)\s*$/);
    if (!match) continue;
    const cmd = match[1].replace(/^["']|["']$/g, "").trim();
    if (cmd && cmd !== "|" && cmd !== ">") {
      commands.push(cmd);
    }
  }
  return commands;
}

function agentsDocDocumentsCommand(agentsText, command) {
  const escaped = command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`\`${escaped}\``).test(agentsText)) {
    return true;
  }
  return agentsText.split(/\r?\n/).some((line) => line.trim() === command);
}

function hasFloatingStableFlutterSetup(workflowText) {
  const text = String(workflowText || "");
  return /^\s*channel:\s*["']?stable["']?\s*$/m.test(text) && !/^\s*flutter-version:/m.test(text);
}

/**
 * Validates that AGENTS.md has a single H1 heading, unique H2 and H3 headings,
 * valid Markdown tables with no orphaned pipe rows or duplicate command rows
 * (ignoring fenced code blocks), no `--no-fatal-infos` command, CI parity with
 * .github/workflows/ci.yml and package.json `verify` (when provided), strict
 * `flutter analyze` in .github/workflows/release-android-apk.yml, a concrete
 * semantic version in `client/.fvmrc`, and no floating `channel: stable`
 * Flutter setup in CI/release workflows.
 */
export function validateAgentsAndFlutterAnalyzeParity({
  agentsDoc,
  releaseAndroidWorkflow,
  ciWorkflow,
  packageJson,
  fvmrc,
  setupFlutterAction
}) {
  const errors = [];
  const agentsText = String(agentsDoc || "");
  const workflowText = String(releaseAndroidWorkflow || "");

  const h1Headings = [];
  const seenH2 = new Map();
  const seenH3 = new Map();
  const seenTableCommands = new Map();
  let inFence = false;
  let fenceChar = "";
  let fenceLength = 0;
  let inTable = false;

  const lines = agentsText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const trailing = fenceMatch[2].trim();
      if (!inFence) {
        inFence = true;
        inTable = false;
        fenceChar = marker[0];
        fenceLength = marker.length;
        continue;
      }
      if (marker[0] === fenceChar && marker.length >= fenceLength && trailing === "") {
        inFence = false;
        fenceChar = "";
        fenceLength = 0;
        continue;
      }
    }
    if (inFence) continue;

    if (trimmed.startsWith("|")) {
      if (!inTable) {
        const nextLine = i + 1 < lines.length ? lines[i + 1] : "";
        if (isMarkdownTableSeparatorLine(nextLine)) {
          inTable = true;
          i += 1; // Skip separator row
          continue;
        }
        errors.push(`AGENTS.md: orphaned pipe row outside a valid Markdown table at line ${i + 1}: "${trimmed}"`);
        continue;
      }

      const rawFirstCell = extractFirstMarkdownTableCell(line);
      const normalizedCmd = normalizeTableCommandCell(rawFirstCell);
      if (normalizedCmd) {
        const key = normalizedCmd.toLowerCase();
        if (seenTableCommands.has(key)) {
          errors.push(
            `AGENTS.md: duplicate table command "${normalizedCmd}" at line ${i + 1} (already listed at line ${seenTableCommands.get(key)})`
          );
        } else {
          seenTableCommands.set(key, i + 1);
        }
      }
      continue;
    }

    inTable = false;

    const h1Match = line.match(/^#\s+(.+?)\s*$/);
    if (h1Match) {
      h1Headings.push(h1Match[1]);
      continue;
    }

    const h2Match = line.match(/^##\s+(.+?)\s*$/);
    if (h2Match) {
      const heading = h2Match[1];
      const normalized = heading.toLowerCase();
      if (seenH2.has(normalized)) {
        errors.push(`AGENTS.md: duplicate H2 (## ) heading "${heading}"`);
      } else {
        seenH2.set(normalized, heading);
      }
      continue;
    }

    const h3Match = line.match(/^###\s+(.+?)\s*$/);
    if (h3Match) {
      const heading = h3Match[1];
      const normalized = heading.toLowerCase();
      if (seenH3.has(normalized)) {
        errors.push(`AGENTS.md: duplicate H3 (### ) heading "${heading}"`);
      } else {
        seenH3.set(normalized, heading);
      }
    }
  }

  if (h1Headings.length !== 1) {
    errors.push(
      `AGENTS.md: expected exactly one H1 (# ) heading, found ${h1Headings.length}${
        h1Headings.length > 0 ? ` (${h1Headings.join(", ")})` : ""
      }`
    );
  }

  if (/--no-fatal-infos\b/.test(agentsText)) {
    errors.push('AGENTS.md: must not instruct "--no-fatal-infos"; require strict "flutter analyze" for CI parity.');
  }

  if (/--no-fatal-infos\b/.test(workflowText)) {
    errors.push(
      '.github/workflows/release-android-apk.yml: must not use "--no-fatal-infos"; run strict "flutter analyze" to match ci.yml.'
    );
  }

  if (!/^\s*run:\s*flutter analyze\s*$/m.test(workflowText)) {
    errors.push(
      '.github/workflows/release-android-apk.yml: must run strict "flutter analyze" to match .github/workflows/ci.yml.'
    );
  }

  if (hasFloatingStableFlutterSetup(workflowText)) {
    errors.push(
      '.github/workflows/release-android-apk.yml: must not use floating "channel: stable" without a pinned Flutter version; use ./.github/actions/setup-flutter.'
    );
  }

  if (typeof ciWorkflow === "string") {
    if (hasFloatingStableFlutterSetup(ciWorkflow)) {
      errors.push(
        '.github/workflows/ci.yml: must not use floating "channel: stable" without a pinned Flutter version; use ./.github/actions/setup-flutter.'
      );
    }
    const ciCommands = extractWorkflowRunCommands(ciWorkflow);
    for (const cmd of ciCommands) {
      if (!agentsDocDocumentsCommand(agentsText, cmd)) {
        errors.push(`AGENTS.md: missing CI parity command "${cmd}" executed by .github/workflows/ci.yml`);
      }
    }
  }

  if (fvmrc !== undefined) {
    let parsedFvmrc = null;
    try {
      parsedFvmrc = typeof fvmrc === "string" ? JSON.parse(fvmrc) : fvmrc;
    } catch (err) {
      errors.push(`client/.fvmrc: invalid JSON (${err.message})`);
    }
    if (parsedFvmrc !== null) {
      const pinnedVersion = parsedFvmrc?.flutter;
      if (typeof pinnedVersion !== "string" || !/^\d+\.\d+\.\d+$/.test(pinnedVersion)) {
        errors.push(
          `client/.fvmrc: "flutter" must specify a concrete semantic version (e.g. "3.50.1"), got ${JSON.stringify(pinnedVersion)}`
        );
      }
    }
  }

  if (setupFlutterAction !== undefined) {
    const actionText = String(setupFlutterAction || "");
    if (!/uses:\s*\.\/\.github\/actions\/setup-flutter\b/.test(workflowText)) {
      errors.push(".github/workflows/release-android-apk.yml: must use ./.github/actions/setup-flutter.");
    }
    if (typeof ciWorkflow === "string" && !/uses:\s*\.\/\.github\/actions\/setup-flutter\b/.test(ciWorkflow)) {
      errors.push(".github/workflows/ci.yml: must use ./.github/actions/setup-flutter.");
    }
    if (!/client\/\.fvmrc/.test(actionText)) {
      errors.push(".github/actions/setup-flutter/action.yml: must read pinned version from client/.fvmrc.");
    }
    if (!/uses:\s*subosito\/flutter-action@[0-9a-f]{40}\b/.test(actionText)) {
      errors.push(".github/actions/setup-flutter/action.yml: must pin subosito/flutter-action by full commit SHA.");
    }
    if (
      !/^\s*channel:\s*stable\s*$/m.test(actionText) ||
      !/^\s*flutter-version:/m.test(actionText) ||
      !/^\s*cache:\s*true\s*$/m.test(actionText)
    ) {
      errors.push(
        ".github/actions/setup-flutter/action.yml: must configure subosito/flutter-action with channel: stable, flutter-version, and cache: true."
      );
    }
  }

  if (packageJson != null) {
    const pkg = typeof packageJson === "string" ? JSON.parse(packageJson) : packageJson;
    if (pkg?.scripts?.verify && !agentsDocDocumentsCommand(agentsText, "npm run verify")) {
      errors.push('AGENTS.md: missing local verification command "npm run verify" defined in package.json');
    }
  }

  return errors;
}

test("Doc-Sync: AGENTS.md has single H1, unique H2/H3s, valid deduplicated tables, CI parity, no --no-fatal-infos, pinned client/.fvmrc, and strict flutter analyze", () => {
  const agentsDoc = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  const releaseAndroidWorkflow = fs.readFileSync(
    path.join(REPO_ROOT, ".github", "workflows", "release-android-apk.yml"),
    "utf8"
  );
  const ciWorkflow = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "ci.yml"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const fvmrc = fs.readFileSync(path.join(REPO_ROOT, "client", ".fvmrc"), "utf8");
  const setupFlutterAction = fs.readFileSync(
    path.join(REPO_ROOT, ".github", "actions", "setup-flutter", "action.yml"),
    "utf8"
  );

  const errors = validateAgentsAndFlutterAnalyzeParity({
    agentsDoc,
    releaseAndroidWorkflow,
    ciWorkflow,
    packageJson,
    fvmrc,
    setupFlutterAction
  });
  assert.deepEqual(errors, [], `AGENTS.md / Flutter analyze parity errors:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): duplicate headings in AGENTS.md or --no-fatal-infos drift fail while fenced # comments pass", () => {
  const validWithFencedComments = [
    "# AGENTS.md",
    "",
    "## Prerequisites",
    "",
    "```bash",
    "# This bash comment is inside a fenced code block",
    "## Another comment inside a fenced code block",
    "### H3 comment inside a fenced code block",
    "| pipe inside fenced block | should be ignored |",
    "flutter analyze",
    "```",
    "",
    "~~~bash",
    "# Tilde-fenced bash comment",
    "| pipe inside tilde block | should also be ignored |",
    "npm run verify",
    "~~~",
    "",
    "Inline prose with a pipe `a | b` is allowed.",
    "",
    "## Key Guardrails"
  ].join("\n");

  const validWorkflow = [
    "      - name: Analyze Flutter client",
    "        working-directory: client",
    "        run: flutter analyze"
  ].join("\n");

  assert.deepEqual(
    validateAgentsAndFlutterAnalyzeParity({
      agentsDoc: validWithFencedComments,
      releaseAndroidWorkflow: validWorkflow
    }),
    [],
    "Expected #/##/### comments and | lines inside fenced code blocks to be ignored"
  );

  const invalidAgentsDoc = [
    "# AGENTS.md",
    "",
    "## Prerequisites",
    "",
    "# AGENTS.md — Duplicate Title",
    "",
    "## Prerequisites",
    "",
    "Run `flutter analyze --no-fatal-infos` locally."
  ].join("\n");

  const invalidWorkflow = [
    "      - name: Analyze Flutter client",
    "        working-directory: client",
    "        run: flutter analyze --no-fatal-infos"
  ].join("\n");

  const errors = validateAgentsAndFlutterAnalyzeParity({
    agentsDoc: invalidAgentsDoc,
    releaseAndroidWorkflow: invalidWorkflow
  });

  assert.ok(
    errors.some((e) => e.includes("AGENTS.md") && e.includes("H1")),
    `Expected duplicate H1 error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("AGENTS.md") && e.includes("duplicate H2") && e.includes("Prerequisites")),
    `Expected duplicate H2 error for Prerequisites, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("AGENTS.md") && e.includes("--no-fatal-infos")),
    `Expected AGENTS.md --no-fatal-infos error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("release-android-apk.yml") && e.includes("--no-fatal-infos")),
    `Expected release-android-apk.yml --no-fatal-infos error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("release-android-apk.yml") && e.includes('strict "flutter analyze"')),
    `Expected release-android-apk.yml strict flutter analyze error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): split tables, duplicate table commands, duplicate H3 headings, and missing CI parity fail", () => {
  const validReleaseWorkflow = [
    "      - name: Analyze Flutter client",
    "        working-directory: client",
    "        run: flutter analyze"
  ].join("\n");

  const sampleCiWorkflow = [
    "      - name: Install dependencies",
    "        run: npm ci",
    "      - name: Verify generated UI files are in sync",
    "        run: npm run check:ui",
    "      - name: Run Node test suite",
    "        run: npm test",
    "      - name: Install Flutter dependencies",
    "        run: flutter pub get",
    "      - name: Analyze Flutter client",
    "        run: flutter analyze",
    "      - name: Run Flutter tests",
    "        run: flutter test"
  ].join("\n");

  const samplePackageJson = {
    scripts: {
      verify: "node scripts/verify.mjs"
    }
  };

  const brokenAgentsDoc = [
    "# AGENTS.md",
    "",
    "## Commands",
    "",
    "### Local Checks",
    "",
    "| Command | Purpose |",
    "| :--- | :--- |",
    "| `npm test` | Run tests |",
    "| `npm test` | Duplicate command row |",
    "",
    "| `npm run build:ui` | Orphaned row after blank line |",
    "",
    "### Local Checks",
    "",
    "Run `npm ci` and `flutter analyze`."
  ].join("\r\n");

  const errors = validateAgentsAndFlutterAnalyzeParity({
    agentsDoc: brokenAgentsDoc,
    releaseAndroidWorkflow: validReleaseWorkflow,
    ciWorkflow: sampleCiWorkflow,
    packageJson: samplePackageJson
  });

  assert.ok(
    errors.some((e) => e.includes("orphaned pipe row") && e.includes("npm run build:ui")),
    `Expected orphaned pipe row error for split table, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("duplicate table command") && e.includes("npm test")),
    `Expected duplicate table command error for npm test, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("duplicate H3") && e.includes("Local Checks")),
    `Expected duplicate H3 error for Local Checks, got: ${errors.join("; ")}`
  );
  for (const missingCmd of ["npm run check:ui", "flutter pub get", "flutter test", "npm run verify"]) {
    assert.ok(
      errors.some((e) => e.includes(missingCmd)),
      `Expected missing CI/verify parity error for ${missingCmd}, got: ${errors.join("; ")}`
    );
  }
});

test("Doc-Sync (Negative): non-semver client/.fvmrc or floating channel: stable Flutter setup fails", () => {
  const minimalAgentsDoc = "# AGENTS.md\n\nRun `flutter analyze`.\n";
  const unpinnedReleaseWorkflow = [
    "      - name: Set up Flutter",
    "        uses: subosito/flutter-action@65e5822761c45b7f5db6a348c78e39e77e3ff2dc",
    "        with:",
    "          channel: stable",
    "          cache: true",
    "      - name: Analyze Flutter client",
    "        run: flutter analyze"
  ].join("\n");
  const unpinnedCiWorkflow = [
    "      - name: Set up Flutter",
    "        uses: subosito/flutter-action@65e5822761c45b7f5db6a348c78e39e77e3ff2dc",
    "        with:",
    "          channel: stable",
    "          cache: true",
    "      - name: Analyze Flutter client",
    "        run: flutter analyze"
  ].join("\n");

  const errors = validateAgentsAndFlutterAnalyzeParity({
    agentsDoc: minimalAgentsDoc,
    releaseAndroidWorkflow: unpinnedReleaseWorkflow,
    ciWorkflow: unpinnedCiWorkflow,
    fvmrc: JSON.stringify({ flutter: "stable" }),
    setupFlutterAction: "runs:\n  using: composite\n  steps: []\n"
  });

  assert.ok(
    errors.some((e) => e.includes("client/.fvmrc") && e.includes("concrete semantic version")),
    `Expected non-semver client/.fvmrc error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes(".github/workflows/ci.yml") && e.includes("floating")),
    `Expected ci.yml floating channel error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes(".github/workflows/release-android-apk.yml") && e.includes("floating")),
    `Expected release-android-apk.yml floating channel error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes(".github/actions/setup-flutter")),
    `Expected composite setup-flutter error, got: ${errors.join("; ")}`
  );
});

/**
 * Extracts step blocks using `actions/setup-node` from a GitHub Actions workflow YAML string.
 * Each block runs from the `uses: actions/setup-node...` line through the end of that step.
 */
function extractSetupNodeSteps(workflowText) {
  const lines = String(workflowText || "").split(/\r?\n/);
  const steps = [];

  for (let i = 0; i < lines.length; i += 1) {
    const usesMatch = lines[i].match(/^(\s*)(?:-\s*)?uses:\s*(actions\/setup-node(?:@[^\s#]+)?)/);
    if (!usesMatch) continue;

    const usesIndent = usesMatch[1].length;
    const stepIndent = lines[i].trimStart().startsWith("-") ? usesIndent : Math.max(0, usesIndent - 2);
    const usesRef = usesMatch[2];
    const blockLines = [lines[i]];

    for (let j = i + 1; j < lines.length; j += 1) {
      const nextLine = lines[j];
      const trimmed = nextLine.trim();
      if (trimmed === "" || trimmed.startsWith("#")) {
        blockLines.push(nextLine);
        continue;
      }
      const nextIndent = nextLine.length - nextLine.trimStart().length;
      if (nextIndent < usesIndent || (nextIndent === stepIndent && trimmed.startsWith("-"))) {
        break;
      }
      if (nextIndent === usesIndent && trimmed.startsWith("-")) {
        break;
      }
      blockLines.push(nextLine);
    }

    steps.push({
      line: i + 1,
      usesRef,
      block: blockLines.join("\n")
    });
  }

  return steps;
}

/**
 * Validates that `.node-version` declares a pinned Node.js version matching every
 * `FROM node:...` stage in `Dockerfile` (kept SHA-256 digest-pinned), that every
 * `actions/setup-node` step across Node workflows reads `node-version-file: ".node-version"`
 * without hardcoded `node-version:`, and (when provided) that `package.json`
 * `engines.node` aligns with the pinned major version.
 */
export function validateNodeVersionParity({ nodeVersion, dockerfile, workflows = {}, packageJson }) {
  const errors = [];
  const rawVersion = String(nodeVersion ?? "").trim();
  const versionMatch = rawVersion.match(/^(\d+)(?:\.\d+\.\d+)?$/);
  const pinnedMajor = versionMatch ? versionMatch[1] : null;

  if (!pinnedMajor) {
    errors.push(
      `.node-version: must specify a concrete Node.js major or semantic version (e.g. "26"), got ${JSON.stringify(rawVersion)}`
    );
  }

  if (dockerfile !== undefined) {
    const dockerLines = String(dockerfile || "").split(/\r?\n/);
    const nodeFromLines = [];
    for (let i = 0; i < dockerLines.length; i += 1) {
      const match = dockerLines[i].match(/^\s*FROM\s+node:(\S+)/i);
      if (match) {
        nodeFromLines.push({ line: i + 1, spec: match[1] });
      }
    }

    if (nodeFromLines.length === 0) {
      errors.push("Dockerfile: expected at least one `FROM node:...` stage.");
    } else {
      for (const entry of nodeFromLines) {
        const majorMatch = entry.spec.match(/^(\d+)(?:[.-]|$)/);
        const dockerMajor = majorMatch ? majorMatch[1] : null;
        if (pinnedMajor && dockerMajor !== pinnedMajor) {
          errors.push(
            `Dockerfile:${entry.line}: Node image "node:${entry.spec}" does not match .node-version (${rawVersion}).`
          );
        }
        if (!/@sha256:[0-9a-f]{64}$/i.test(entry.spec)) {
          errors.push(
            `Dockerfile:${entry.line}: Node image "node:${entry.spec}" must remain pinned by full SHA-256 digest.`
          );
        }
      }
    }
  }

  let setupNodeCount = 0;
  for (const [relPath, content] of Object.entries(workflows)) {
    const steps = extractSetupNodeSteps(content);
    for (const step of steps) {
      setupNodeCount += 1;
      if (!/^actions\/setup-node@[0-9a-f]{40}$/.test(step.usesRef)) {
        errors.push(`${relPath}:${step.line}: must pin actions/setup-node by full commit SHA (got "${step.usesRef}").`);
      }
      if (/^\s*node-version\s*:/m.test(step.block)) {
        errors.push(
          `${relPath}:${step.line}: must not hardcode "node-version"; use 'node-version-file: ".node-version"' instead.`
        );
      }
      if (!/^\s*node-version-file\s*:\s*["']?\.node-version["']?\s*(?:#.*)?$/m.test(step.block)) {
        errors.push(`${relPath}:${step.line}: actions/setup-node must set 'node-version-file: ".node-version"'.`);
      }
    }
  }

  if (Object.keys(workflows).length > 0 && setupNodeCount === 0) {
    errors.push("Workflows: expected at least one actions/setup-node step across inspected workflows.");
  }

  if (packageJson != null && pinnedMajor) {
    const pkg = typeof packageJson === "string" ? JSON.parse(packageJson) : packageJson;
    const enginesNode = String(pkg?.engines?.node ?? "").trim();
    const expectedEngine = `>=${pinnedMajor}.0.0`;
    if (enginesNode !== expectedEngine) {
      errors.push(
        `package.json: engines.node must be "${expectedEngine}" to match .node-version (${rawVersion}), got ${JSON.stringify(enginesNode)}`
      );
    }
  }

  return errors;
}

test("Doc-Sync: .node-version matches Dockerfile, package.json engines.node, and all Node.js workflows use node-version-file", () => {
  const nodeVersion = fs.readFileSync(path.join(REPO_ROOT, ".node-version"), "utf8");
  const dockerfile = fs.readFileSync(path.join(REPO_ROOT, "Dockerfile"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));

  const workflowsDir = path.join(REPO_ROOT, ".github", "workflows");
  const workflows = {};
  for (const file of fs.readdirSync(workflowsDir).sort()) {
    if (!file.endsWith(".yml") && !file.endsWith(".yaml")) continue;
    workflows[`.github/workflows/${file}`] = fs.readFileSync(path.join(workflowsDir, file), "utf8");
  }

  for (const requiredWorkflow of [
    ".github/workflows/ci.yml",
    ".github/workflows/secret-scan.yml",
    ".github/workflows/ruleset-drift-check.yml"
  ]) {
    assert.ok(requiredWorkflow in workflows, `Expected ${requiredWorkflow} to exist`);
  }

  const errors = validateNodeVersionParity({
    nodeVersion,
    dockerfile,
    workflows,
    packageJson
  });
  assert.deepEqual(errors, [], `Node.js version parity errors:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): .node-version / Dockerfile mismatch or hardcoded workflow node-version fails", () => {
  const divergedDockerfile = [
    "FROM node:22-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS builder",
    "FROM node:26-alpine"
  ].join("\n");

  const hardcodedWorkflow = [
    "jobs:",
    "  build:",
    "    steps:",
    "      - name: Set up Node.js",
    "        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
    "        with:",
    '          node-version-file: ".node-version"',
    "  second:",
    "    steps:",
    "      - name: Set up Node.js 22",
    "        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
    "        with:",
    '          node-version: "22"'
  ].join("\n");

  const errors = validateNodeVersionParity({
    nodeVersion: "26\n",
    dockerfile: divergedDockerfile,
    workflows: {
      ".github/workflows/example.yml": hardcodedWorkflow
    },
    packageJson: { engines: { node: ">=22.5.0" } }
  });

  assert.ok(
    errors.some((e) => e.includes("Dockerfile:1") && e.includes("does not match .node-version")),
    `Expected Dockerfile version mismatch error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("Dockerfile:2") && e.includes("SHA-256 digest")),
    `Expected Dockerfile SHA-256 digest error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes(".github/workflows/example.yml") && e.includes('hardcode "node-version"')),
    `Expected hardcoded workflow node-version error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes(".github/workflows/example.yml") && e.includes('node-version-file: ".node-version"')),
    `Expected missing node-version-file error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("package.json") && e.includes(">=26.0.0")),
    `Expected package.json engines.node mismatch error, got: ${errors.join("; ")}`
  );

  const badNodeVersionErrors = validateNodeVersionParity({
    nodeVersion: "lts/*",
    dockerfile: "FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33"
  });
  assert.ok(
    badNodeVersionErrors.some((e) => e.includes(".node-version") && e.includes("concrete Node.js")),
    `Expected invalid .node-version error, got: ${badNodeVersionErrors.join("; ")}`
  );
});

test("Doc-Sync: every Mermaid edge endpoint across repo markdown docs references a declared node", () => {
  const docs = loadRepoDocs();
  const markdownDocs = Object.fromEntries(Object.entries(docs).filter(([relPath]) => relPath.endsWith(".md")));
  const errors = validateMermaidNodeReferences(markdownDocs);
  assert.deepEqual(errors, [], `Broken Mermaid node references found:\n${errors.join("\n")}`);
});

const LEGACY_IGNORED_RUNTIME_KV_KEYS = new Set(["FACILITIES_LIST"]);

function walkServerJsFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkServerJsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

/**
 * Scans server/src/ runtime files for written KV keys/prefixes and verifies every
 * discovered runtime key is represented in ACTIVE_KV_SCHEMA_KEYS.
 */
export function validateRuntimeKvKeyCoverage({
  serverSrcRoot = path.join(REPO_ROOT, "server", "src"),
  activeKvKeys = ACTIVE_KV_SCHEMA_KEYS,
  ignoredKeys = LEGACY_IGNORED_RUNTIME_KV_KEYS
} = {}) {
  const errors = [];
  const normalizedSchemaKeys = new Set(activeKvKeys.map((k) => String(k).replace(/<[^>]+>$/, "")));
  const discoveredKeys = new Map();

  for (const filePath of walkServerJsFiles(serverSrcRoot)) {
    const base = path.basename(filePath);
    if (base === "ui.js" || base === "pipeline-metadata.js") continue;
    const relPath = path.relative(REPO_ROOT, filePath).replace(/\\/g, "/");
    const content = fs.readFileSync(filePath, "utf8");

    const record = (key) => {
      if (!key || ignoredKeys.has(key)) return;
      if (!discoveredKeys.has(key)) {
        discoveredKeys.set(key, relPath);
      }
    };

    for (const match of content.matchAll(/storage\.put\(\s*["']([A-Z][A-Z0-9_:]+)["']/g)) {
      record(match[1]);
    }
    for (const match of content.matchAll(/storage\.put\(\s*`([A-Z][A-Z0-9_]+:)/g)) {
      record(match[1]);
    }
    for (const match of content.matchAll(/["']([A-Z][A-Z0-9_]*_RL:)["']/g)) {
      record(match[1]);
    }
    for (const match of content.matchAll(/\b[A-Z0-9_]+_KEY\s*=\s*["']([A-Z][A-Z0-9_]+)["']/g)) {
      record(match[1]);
    }
  }

  for (const [runtimeKey, sourceFile] of discoveredKeys.entries()) {
    if (!normalizedSchemaKeys.has(runtimeKey)) {
      errors.push(
        `Runtime KV key "${runtimeKey}" (found in ${sourceFile}) is missing from ACTIVE_KV_SCHEMA_KEYS in server/src/pipeline-metadata.js`
      );
    }
  }

  return errors;
}

const DISPATCH_QUEUE_DOC_FILES = [
  "docs/OPERATIONS_AND_DEPLOYMENT.md",
  "docs/SETUP_AND_CREDENTIALS.md",
  "docs/SYSTEM_SPECIFICATION.md",
  "docs/ALERT_PIPELINE_REFERENCE.md",
  "docs/pipeline_explorer.html"
];

/**
 * Verifies that DISPATCH_QUEUE configuration in server/wrangler.example.toml is documented
 * consistently across all five backend/pipeline guides.
 */
export function validateDispatchQueueDocCoverage({ wranglerExampleContent, docs }) {
  const errors = [];
  const text = String(wranglerExampleContent || "");
  const bindingMatch = text.match(/binding\s*=\s*"(DISPATCH_QUEUE)"/);
  const queueMatch = text.match(/queue\s*=\s*"([a-z0-9-]+)"/);
  const dlqMatch = text.match(/dead_letter_queue\s*=\s*"([a-z0-9-]+)"/);

  if (!bindingMatch || !queueMatch || !dlqMatch) {
    errors.push(
      "server/wrangler.example.toml must define optional DISPATCH_QUEUE binding, queue name, and dead_letter_queue"
    );
    return errors;
  }

  const requiredTokens = [
    bindingMatch[1],
    queueMatch[1],
    dlqMatch[1],
    "DISPATCH_SNAPSHOT:<snapshotId>",
    "enqueueUserDispatchJobs",
    "queue()"
  ];

  for (const docPath of DISPATCH_QUEUE_DOC_FILES) {
    const docContent = String(docs?.[docPath] || "");
    for (const token of requiredTokens) {
      if (!docContent.includes(token)) {
        errors.push(`${docPath}: missing DISPATCH_QUEUE documentation token "${token}"`);
      }
    }
    if (!/inline\b/i.test(docContent) || !/(?:fallback|falls back)/i.test(docContent)) {
      errors.push(`${docPath}: missing automatic inline fallback documentation for unbound DISPATCH_QUEUE`);
    }
  }

  return errors;
}

/**
 * Verifies that prose environment variable counts in SYSTEM_SPECIFICATION.md,
 * OPERATIONS_AND_DEPLOYMENT.md, and SETUP_AND_CREDENTIALS.md match the exact row count
 * in SYSTEM_SPECIFICATION.md Section 2.1.
 */
export function validateEnvVarProseCounts({ docs, expectedCount }) {
  const errors = [];
  const specDoc = String(docs?.["docs/SYSTEM_SPECIFICATION.md"] || "");
  const opsDoc = String(docs?.["docs/OPERATIONS_AND_DEPLOYMENT.md"] || "");
  const setupDoc = String(docs?.["docs/SETUP_AND_CREDENTIALS.md"] || "");

  if (!new RegExp(`documents all\\s+${expectedCount}\\s+environment configuration variables`, "i").test(specDoc)) {
    errors.push(
      `docs/SYSTEM_SPECIFICATION.md: expected prose environment variable count of ${expectedCount} (matching Section 2.1 matrix)`
    );
  }
  if (!new RegExp(`review all\\s+${expectedCount}\\s+supported variables`, "i").test(opsDoc)) {
    errors.push(
      `docs/OPERATIONS_AND_DEPLOYMENT.md: expected prose environment variable count of ${expectedCount} (matching Section 2.1 matrix)`
    );
  }
  if (!new RegExp(`full\\s+${expectedCount}-variable matrix`, "i").test(setupDoc)) {
    errors.push(
      `docs/SETUP_AND_CREDENTIALS.md: expected prose environment variable count of ${expectedCount} (matching Section 2.1 matrix)`
    );
  }

  return errors;
}

/**
 * Counts numbered pipeline steps in scripts/verify.mjs main() and verifies parity with
 * docs/OPERATIONS_AND_DEPLOYMENT.md.
 */
export function countVerifyPipelineSteps(verifyScriptContent) {
  const text = String(verifyScriptContent || "");
  const mainStart = text.indexOf("function main()");
  if (mainStart === -1) return 0;
  const mainBody = text.slice(mainStart);
  const stepNumbers = new Set();
  for (const match of mainBody.matchAll(/^\s*\/\/\s*(\d+)\.\s+\S/gm)) {
    stepNumbers.add(Number(match[1]));
  }
  return stepNumbers.size;
}

export function validateVerifyStepCountParity({ verifyScriptContent, opsDoc }) {
  const errors = [];
  const expectedSteps = countVerifyPipelineSteps(verifyScriptContent);
  const content = String(opsDoc || "");

  if (expectedSteps <= 0) {
    errors.push("scripts/verify.mjs: unable to detect numbered verification steps in main()");
    return errors;
  }

  if (!new RegExp(`Run the\\s+${expectedSteps}-step verification pipeline`, "i").test(content)) {
    errors.push(
      `docs/OPERATIONS_AND_DEPLOYMENT.md: expected "${expectedSteps}-step verification pipeline" matching scripts/verify.mjs`
    );
  }
  if (!new RegExp(`executes these\\s+\\*\\*${expectedSteps}\\s+steps\\*\\*`, "i").test(content)) {
    errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: expected "**${expectedSteps} steps**" matching scripts/verify.mjs`);
  }

  return errors;
}

test("Doc-Sync: all runtime KV keys in server/src/ are covered by ACTIVE_KV_SCHEMA_KEYS", () => {
  const errors = validateRuntimeKvKeyCoverage();
  assert.deepEqual(errors, [], `Undocumented runtime KV keys found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): omitting a runtime KV key from ACTIVE_KV_SCHEMA_KEYS fails clearly", () => {
  const reducedKeys = ACTIVE_KV_SCHEMA_KEYS.filter((k) => k !== "NOTIFICATION_HISTORY");
  const errors = validateRuntimeKvKeyCoverage({ activeKvKeys: reducedKeys });
  assert.ok(
    errors.some((e) => e.includes("NOTIFICATION_HISTORY")),
    `Expected missing runtime KV key error for NOTIFICATION_HISTORY, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: DISPATCH_QUEUE configuration in server/wrangler.example.toml is documented across all five backend guides", () => {
  const docs = loadRepoDocs();
  const wranglerExampleContent = fs.readFileSync(path.join(REPO_ROOT, "server", "wrangler.example.toml"), "utf8");
  const errors = validateDispatchQueueDocCoverage({ wranglerExampleContent, docs });
  assert.deepEqual(errors, [], `DISPATCH_QUEUE documentation drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): omitting DISPATCH_QUEUE docs from a backend guide fails naming file and token", () => {
  const docs = loadRepoDocs();
  const wranglerExampleContent = fs.readFileSync(path.join(REPO_ROOT, "server", "wrangler.example.toml"), "utf8");
  const errors = validateDispatchQueueDocCoverage({
    wranglerExampleContent,
    docs: {
      ...docs,
      "docs/SETUP_AND_CREDENTIALS.md": "# Setup\nNo queue docs here.\n"
    }
  });
  assert.ok(
    errors.some((e) => e.includes("docs/SETUP_AND_CREDENTIALS.md") && e.includes("DISPATCH_QUEUE")),
    `Expected DISPATCH_QUEUE error for docs/SETUP_AND_CREDENTIALS.md, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: prose environment variable counts match Section 2.1 matrix in SYSTEM_SPECIFICATION.md", () => {
  const docs = loadRepoDocs();
  const expectedCount = parseSystemSpecEnvKeys(path.join(REPO_ROOT, "docs", "SYSTEM_SPECIFICATION.md")).size;
  const errors = validateEnvVarProseCounts({ docs, expectedCount });
  assert.deepEqual(errors, [], `Environment variable prose count drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): mismatched env var prose count fails naming file and expected count", () => {
  const docs = loadRepoDocs();
  const expectedCount = parseSystemSpecEnvKeys(path.join(REPO_ROOT, "docs", "SYSTEM_SPECIFICATION.md")).size;
  const errors = validateEnvVarProseCounts({
    docs: {
      ...docs,
      "docs/SETUP_AND_CREDENTIALS.md": docs["docs/SETUP_AND_CREDENTIALS.md"].replace(
        `${expectedCount}-variable matrix`,
        "65-variable matrix"
      )
    },
    expectedCount
  });
  assert.ok(
    errors.some((e) => e.includes("docs/SETUP_AND_CREDENTIALS.md") && e.includes(String(expectedCount))),
    `Expected env var count error for docs/SETUP_AND_CREDENTIALS.md (${expectedCount}), got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: scripts/verify.mjs step count matches docs/OPERATIONS_AND_DEPLOYMENT.md", () => {
  const docs = loadRepoDocs();
  const verifyScriptContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "verify.mjs"), "utf8");
  const errors = validateVerifyStepCountParity({
    verifyScriptContent,
    opsDoc: docs["docs/OPERATIONS_AND_DEPLOYMENT.md"]
  });
  assert.deepEqual(errors, [], `verify.mjs step count drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): mismatched verify.mjs step count fails naming OPERATIONS_AND_DEPLOYMENT.md and expected count", () => {
  const verifyScriptContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "verify.mjs"), "utf8");
  const expectedSteps = countVerifyPipelineSteps(verifyScriptContent);
  const errors = validateVerifyStepCountParity({
    verifyScriptContent,
    opsDoc: "Run the 6-step verification pipeline. executes these **6 steps**."
  });
  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes(String(expectedSteps))),
    `Expected verify step count error (${expectedSteps}), got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing banned storm track or cache response strings fails naming file and token", () => {
  const errors = validateBannedStrings({
    "docs/SYSTEM_SPECIFICATION.md":
      "| `iem` | `/api/storms/spaghetti` -> `mesonet.agron.iastate.edu` |\nServed via `conditionalJsonResponse`.",
    "docs/OPERATIONS_AND_DEPLOYMENT.md": "On-demand ATCF guidance ensemble tracks (/api/storms/spaghetti)."
  });

  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("mesonet.agron.iastate.edu")),
    `Expected banned error for mesonet.agron.iastate.edu, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("conditionalJsonResponse")),
    `Expected banned error for conditionalJsonResponse, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("ATCF guidance ensemble tracks")),
    `Expected banned error for ATCF guidance ensemble tracks, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing stale reminder or v1 tier phrases fails naming file and token", () => {
  const stalePipelineDoc = [
    "L_EXP -- No --> L_REM",
    "L_REM -- Yes --> NOTIF_REM",
    "AIR_THRE -- Ongoing --> D_REM",
    "K{Scheduled Reminder Slot Due? isReminderSlotDue}",
    "L{45-Minute Freshness Guard}",
    "M{isNotificationTriggerAllowed trigger: 'reminders'}",
    "Daily Scheduled Disturbance Reminder",
    "4 customizable tiers `Low`/`Medium`/`High`/`Extreme` + `Off` and Reminder/All-Clear step-down"
  ].join("\n");

  const errors = validateBannedStrings({
    "docs/ALERT_PIPELINE_REFERENCE.md": stalePipelineDoc
  });

  const expectedTokens = [
    "isReminderSlotDue",
    "L_REM",
    "NOTIF_REM",
    "D_REM",
    "45-Minute Freshness Guard",
    "trigger: 'reminders'",
    "Daily Scheduled Disturbance Reminder",
    "Reminder/All-Clear",
    "Low`/`Medium`/`High`/`Extreme"
  ];

  for (const token of expectedTokens) {
    assert.ok(
      errors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes(token)),
      `Expected error naming docs/ALERT_PIPELINE_REFERENCE.md and ${token}, got: ${errors.join("; ")}`
    );
  }
});

// ==========================================================================
// DEVELOPER GUIDE PARITY GUARDS (ESM BUILD, MODULES, FLYOUTS, TEST TABLES)
// ==========================================================================

export function listServerSrcFiles(repoRoot = REPO_ROOT) {
  const serverSrcDir = path.join(repoRoot, "server", "src");
  const results = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".js")) {
        results.push(path.relative(serverSrcDir, fullPath).replace(/\\/g, "/"));
      }
    }
  }
  walk(serverSrcDir);
  return results.sort();
}

export function listClientLibFiles(repoRoot = REPO_ROOT) {
  const clientLibDir = path.join(repoRoot, "client", "lib");
  const results = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".dart")) {
        results.push(path.relative(clientLibDir, fullPath).replace(/\\/g, "/"));
      }
    }
  }
  walk(clientLibDir);
  return results.sort();
}

export function listWebAssetChunks(repoRoot = REPO_ROOT) {
  const assetsDir = path.join(repoRoot, "web", "assets");
  if (!fs.existsSync(assetsDir)) return [];
  return fs
    .readdirSync(assetsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
    .map((entry) => entry.name)
    .sort();
}

export function extractUiJsExports(uiJsContent) {
  const exportsList = [];
  for (const match of String(uiJsContent || "").matchAll(/^export\s+const\s+([A-Z0-9_]+)\s*=/gm)) {
    exportsList.push(match[1]);
  }
  return exportsList.sort();
}

export function extractBuildUiConfig(buildUiContent) {
  const text = String(buildUiContent || "");
  const formatMatch = text.match(/\bformat\s*:\s*["']([^"']+)["']/);
  const splittingMatch = text.match(/\bsplitting\s*:\s*(true|false)\b/);
  const chunkNamesMatch = text.match(/\bchunkNames\s*:\s*["']([^"']+)["']/);
  return {
    format: formatMatch ? formatMatch[1] : null,
    splitting: splittingMatch ? splittingMatch[1] === "true" : null,
    chunkNames: chunkNamesMatch ? chunkNamesMatch[1] : null
  };
}

export function extractDockFlyoutIds(mapJsContent) {
  const text = String(mapJsContent || "");
  const ids = new Set();
  for (const match of text.matchAll(
    /<div\b[^>]*\bid="(flyout-[A-Za-z0-9_-]+)"[^>]*\bclass="[^"]*\bdock-flyout-popover\b[^"]*"/g
  )) {
    ids.add(match[1]);
  }
  for (const match of text.matchAll(
    /<div\b[^>]*\bclass="[^"]*\bdock-flyout-popover\b[^"]*"[^>]*\bid="(flyout-[A-Za-z0-9_-]+)"/g
  )) {
    ids.add(match[1]);
  }
  return [...ids].sort();
}

export function validateEsmBuildAndExportsParity({ docs, buildUiContent, uiJsContent, webAssetChunks }) {
  const errors = [];
  const buildConfig = extractBuildUiConfig(buildUiContent);
  const uiExports = extractUiJsExports(uiJsContent);
  const chunkCount = Array.isArray(webAssetChunks) ? webAssetChunks.length : 0;

  if (buildConfig.format !== "esm") {
    errors.push(`scripts/build-ui.mjs: expected format: "esm", got ${JSON.stringify(buildConfig.format)}`);
  }
  if (buildConfig.splitting !== true) {
    errors.push(`scripts/build-ui.mjs: expected splitting: true, got ${JSON.stringify(buildConfig.splitting)}`);
  }
  if (buildConfig.chunkNames !== "assets/[name]-[hash]") {
    errors.push(
      `scripts/build-ui.mjs: expected chunkNames: "assets/[name]-[hash]", got ${JSON.stringify(buildConfig.chunkNames)}`
    );
  }
  if (!uiExports.includes("UI_JS_CHUNKS")) {
    errors.push("server/src/ui.js: expected UI_JS_CHUNKS export");
  }

  const targetGuides = ["README.md", "web/README.md", "docs/FRONTEND_ARCHITECTURE.md"];
  for (const guide of targetGuides) {
    const text = String(docs[guide] || "");
    if (!text) {
      errors.push(`${guide}: missing guide content`);
      continue;
    }

    // Reject stale IIFE, 8-export, inline HTML handler, and initAddressAutofill claims
    if (/\bIIFE\b/i.test(text)) {
      errors.push(`${guide}: stale IIFE bundling claim found (expected split ESM format: "esm")`);
    }
    if (/\b8 exports\b/i.test(text) && /ui\.js/.test(text)) {
      errors.push(`${guide}: stale "8 exports" claim for server/src/ui.js (expected ${uiExports.length} exports)`);
    }
    if (/\bInline HTML handlers?\b/i.test(text) || /\buse inline\s+`?onclick`?/i.test(text)) {
      errors.push(`${guide}: stale inline HTML handler guidance found (expected initDomEventDelegation())`);
    }
    if (/\binitAddressAutofill\s*\(/.test(text)) {
      errors.push(`${guide}: stale initAddressAutofill() reference found`);
    }

    // Require ESM splitting, chunk count, and UI_JS_CHUNKS export parity
    if (!text.includes('format: "esm"') || !text.includes("splitting: true")) {
      errors.push(`${guide}: missing ESM code-splitting configuration (format: "esm", splitting: true)`);
    }
    if (!text.includes('chunkNames: "assets/[name]-[hash]"')) {
      errors.push(`${guide}: missing chunkNames: "assets/[name]-[hash]" documentation`);
    }
    if (chunkCount > 0 && !new RegExp(`\\b${chunkCount}\\b[^\\n]*(?:lazy|generated)[^\\n]*chunks`).test(text)) {
      errors.push(`${guide}: expected documentation of ${chunkCount} generated web/assets/ chunks`);
    }
    if (!text.includes("UI_JS_CHUNKS")) {
      errors.push(`${guide}: missing UI_JS_CHUNKS export documentation`);
    }
    if (!new RegExp(`\\b${uiExports.length}\\s+exports\\b`).test(text)) {
      errors.push(`${guide}: expected server/src/ui.js export count of ${uiExports.length} exports`);
    }

    if (guide === "README.md" || guide === "docs/FRONTEND_ARCHITECTURE.md") {
      for (const exportName of uiExports) {
        if (!new RegExp(`\\b${exportName}\\b`).test(text)) {
          errors.push(`${guide}: missing server/src/ui.js export "${exportName}"`);
        }
      }
    }

    if (guide === "web/README.md" || guide === "docs/FRONTEND_ARCHITECTURE.md") {
      if (!text.includes("initDomEventDelegation()")) {
        errors.push(`${guide}: missing initDomEventDelegation() event delegation documentation`);
      }
    }
  }

  return errors;
}

export function validateSourceModuleCoverage({ docs, webSrcFiles, serverSrcFiles, clientLibFiles }) {
  const errors = [];

  // 1. docs/FRONTEND_ARCHITECTURE.md must list every web/src/*.js file
  const frontendDoc = String(docs["docs/FRONTEND_ARCHITECTURE.md"] || "");
  for (const relPath of webSrcFiles || []) {
    const fullRef = `web/src/${relPath}`;
    if (!frontendDoc.includes(fullRef)) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: missing web/src/ module "${fullRef}"`);
    }
  }

  // 2. README.md must omit nonexistent server/src/feeds/concurrency.js and cover all server/src/*.js files
  const readme = String(docs["README.md"] || "");
  if (readme.includes("server/src/feeds/concurrency.js")) {
    errors.push('README.md: cites nonexistent "server/src/feeds/concurrency.js"');
  }
  const dirMapMatch = readme.match(/##\s+🗺️\s+Directory Map[\s\S]*?```text\r?\n([\s\S]*?)```/);
  if (!dirMapMatch) {
    errors.push("README.md: missing Directory Map ```text``` block");
  } else {
    const dirMap = dirMapMatch[1];
    const dirLines = dirMap.split(/\r?\n/);
    const sectionTextByDir = new Map();
    let currentDirKey = null;
    for (const line of dirLines) {
      const subDirMatch = line.match(/│\s+│\s+[├└]──\s+([a-z0-9_-]+\/|\*\.js)\s+#(.*)$/i);
      if (subDirMatch) {
        currentDirKey = subDirMatch[1];
        sectionTextByDir.set(currentDirKey, subDirMatch[2]);
        continue;
      }
      if (currentDirKey && /│\s+│\s+│\s+#/.test(line)) {
        sectionTextByDir.set(currentDirKey, `${sectionTextByDir.get(currentDirKey)} ${line}`);
      } else if (/│\s+[├└]──\s+/.test(line)) {
        currentDirKey = null;
      }
    }

    if (/\bconcurrency\.js\b/.test(sectionTextByDir.get("feeds/") || "")) {
      errors.push('README.md: Directory Map feeds/ entry still cites nonexistent "concurrency.js"');
    }

    for (const relPath of serverSrcFiles || []) {
      const parts = relPath.split("/");
      const dirKey = parts.length === 1 ? "*.js" : `${parts[0]}/`;
      const fileName = parts[parts.length - 1];
      const stem = fileName.replace(/\.js$/, "");
      const sectionText = sectionTextByDir.get(dirKey) || "";
      const escapedFile = fileName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const escapedStem = stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const hasFile =
        new RegExp(`\\b${escapedFile}\\b`).test(sectionText) ||
        (dirKey === "feeds/" && new RegExp(`\\b${escapedStem}\\b`).test(sectionText));
      if (!hasFile) {
        errors.push(`README.md: missing server/src/${relPath} in Directory Map (${dirKey})`);
      }
    }
  }

  // 3. client/README.md must cover every client/lib/**/*.dart file
  const clientReadme = String(docs["client/README.md"] || "");
  const clientBlockMatch = clientReadme.match(/```text\r?\nclient\/lib\/\r?\n([\s\S]*?)```/);
  if (!clientBlockMatch) {
    errors.push('client/README.md: missing "client/lib/" directory layout block');
  } else {
    const clientBlock = clientBlockMatch[1];
    const lineByEntry = new Map();
    for (const line of clientBlock.split(/\r?\n/)) {
      const entryMatch = line.match(/^[├└]──\s+([^\s#]+)(.*)$/);
      if (entryMatch) {
        lineByEntry.set(entryMatch[1].trim(), line);
      }
    }

    for (const relPath of clientLibFiles || []) {
      const parts = relPath.split("/");
      if (parts.length === 1) {
        if (!lineByEntry.has(parts[0])) {
          errors.push(`client/README.md: missing client/lib/${relPath} in Directory Layout`);
        }
        continue;
      }
      const dirKey = `${parts[0]}/`;
      const fileName = parts[parts.length - 1];
      const stem = fileName.replace(/\.dart$/, "");
      const shortStem = stem.replace(/_(screen|service)$/, "");
      const dirLine = lineByEntry.get(dirKey) || "";
      const candidates = new Set([fileName, stem, shortStem]);
      const matched = [...candidates].some((token) => {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`\\b${escaped}\\b`).test(dirLine);
      });
      if (!matched) {
        errors.push(`client/README.md: missing client/lib/${relPath} in Directory Layout (${dirKey})`);
      }
    }
  }

  return errors;
}

export function validateDockFlyoutsParity({ frontendDoc, mapJsFlyoutIds }) {
  const errors = [];
  const text = String(frontendDoc || "");
  const sectionMatch = text.match(/###\s+5\.3\b[\s\S]*?(?=\n##\s+6\.|$)/);
  if (!sectionMatch) {
    errors.push("docs/FRONTEND_ARCHITECTURE.md: missing Section 5.3 dock flyouts documentation");
    return errors;
  }

  const section = sectionMatch[0];
  const liveSet = new Set(mapJsFlyoutIds || []);
  const docFlyoutIds = new Set();
  for (const match of section.matchAll(/`#?(flyout-[A-Za-z0-9_-]+)`/g)) {
    docFlyoutIds.add(match[1]);
  }

  if (!new RegExp(`\\b${liveSet.size}\\s+dedicated\\s+\`\\.dock-flyout-popover\``).test(section)) {
    errors.push(
      `docs/FRONTEND_ARCHITECTURE.md: Section 5.3 expected count of ${liveSet.size} dedicated .dock-flyout-popover panels`
    );
  }

  for (const liveId of liveSet) {
    if (!docFlyoutIds.has(liveId)) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: Section 5.3 missing rendered dock flyout "${liveId}"`);
    }
  }
  for (const docId of docFlyoutIds) {
    if (!liveSet.has(docId)) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: Section 5.3 lists nonexistent dock flyout "${docId}"`);
    }
  }

  return errors;
}

export function validateFrontendTestTableUniqueness({ frontendDoc, webTestFiles }) {
  const errors = [];
  const text = String(frontendDoc || "");
  const sectionMatch = text.match(/##\s+6\.\s+Node-Native Frontend Testing[\s\S]*?(?=\n##\s+|$)/);
  if (!sectionMatch) {
    errors.push("docs/FRONTEND_ARCHITECTURE.md: missing Section 6 Node-Native Frontend Testing table");
    return errors;
  }

  const section = sectionMatch[0];
  const counts = new Map();
  for (const line of section.split(/\r?\n/)) {
    if (!line.trim().startsWith("|")) continue;
    const match = line.match(/\[\s*`web\/tests\/([^`]+\.test\.m?js)`\s*\]/);
    if (!match) continue;
    const fileName = match[1];
    counts.set(fileName, (counts.get(fileName) || 0) + 1);
  }

  for (const [fileName, count] of counts.entries()) {
    if (count > 1) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: Section 6 has duplicate row (${count}x) for "web/tests/${fileName}"`);
    }
  }

  const liveSet = new Set(webTestFiles || []);
  for (const fileName of liveSet) {
    if (!counts.has(fileName)) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: Section 6 missing table row for "web/tests/${fileName}"`);
    }
  }
  for (const fileName of counts.keys()) {
    if (!liveSet.has(fileName)) {
      errors.push(`docs/FRONTEND_ARCHITECTURE.md: Section 6 lists nonexistent test suite "web/tests/${fileName}"`);
    }
  }

  return errors;
}

test("Doc-Sync: developer guides match split ESM build, 9 server/src/ui.js exports, and initDomEventDelegation() without stale IIFE/inline-handler claims", () => {
  const docs = loadRepoDocs();
  const buildUiContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "build-ui.mjs"), "utf8");
  const uiJsContent = fs.readFileSync(path.join(REPO_ROOT, "server", "src", "ui.js"), "utf8");
  const webAssetChunks = listWebAssetChunks(REPO_ROOT);

  const errors = validateEsmBuildAndExportsParity({
    docs,
    buildUiContent,
    uiJsContent,
    webAssetChunks
  });
  assert.deepEqual(errors, [], `ESM build / ui.js export doc drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync: developer guides cover every web/src/, server/src/, and client/lib/ source file and omit nonexistent server/src/feeds/concurrency.js", () => {
  const docs = loadRepoDocs();
  const webSrcFiles = listWebSrcFiles(REPO_ROOT);
  const serverSrcFiles = listServerSrcFiles(REPO_ROOT);
  const clientLibFiles = listClientLibFiles(REPO_ROOT);

  const errors = validateSourceModuleCoverage({
    docs,
    webSrcFiles,
    serverSrcFiles,
    clientLibFiles
  });
  assert.deepEqual(errors, [], `Source module coverage drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync: docs/FRONTEND_ARCHITECTURE.md Section 5.3 matches rendered .dock-flyout-popover IDs in web/src/map/map.js", () => {
  const frontendDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "FRONTEND_ARCHITECTURE.md"), "utf8");
  const mapJsContent = fs.readFileSync(path.join(REPO_ROOT, "web", "src", "map", "map.js"), "utf8");
  const mapJsFlyoutIds = extractDockFlyoutIds(mapJsContent);

  const errors = validateDockFlyoutsParity({ frontendDoc, mapJsFlyoutIds });
  assert.deepEqual(errors, [], `Dock flyout documentation drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync: docs/FRONTEND_ARCHITECTURE.md Section 6 lists every web/tests/ suite with zero duplicate rows", () => {
  const frontendDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "FRONTEND_ARCHITECTURE.md"), "utf8");
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();

  const errors = validateFrontendTestTableUniqueness({ frontendDoc, webTestFiles });
  assert.deepEqual(errors, [], `Frontend test table drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): stale IIFE claims, missing UI_JS_CHUNKS, inline handler claims, and initAddressAutofill() fail clearly", () => {
  const docs = loadRepoDocs();
  const buildUiContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "build-ui.mjs"), "utf8");
  const uiJsContent = fs.readFileSync(path.join(REPO_ROOT, "server", "src", "ui.js"), "utf8");
  const webAssetChunks = listWebAssetChunks(REPO_ROOT);

  const mutatedDocs = {
    ...docs,
    "README.md": `${docs["README.md"].replaceAll("UI_JS_CHUNKS", "OMITTED_EXPORT")}\nSingle browser IIFE bundle.\n`,
    "web/README.md": `${docs["web/README.md"]}\n- **Inline HTML handlers:** bind onclick on window.*\n`,
    "docs/FRONTEND_ARCHITECTURE.md": `${docs["docs/FRONTEND_ARCHITECTURE.md"]}\n- \`initAddressAutofill()\`\n`
  };

  const errors = validateEsmBuildAndExportsParity({
    docs: mutatedDocs,
    buildUiContent,
    uiJsContent,
    webAssetChunks
  });

  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("IIFE")),
    `Expected README.md IIFE error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("UI_JS_CHUNKS")),
    `Expected README.md UI_JS_CHUNKS error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("web/README.md") && e.includes("inline HTML handler")),
    `Expected web/README.md inline HTML handler error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("initAddressAutofill")),
    `Expected docs/FRONTEND_ARCHITECTURE.md initAddressAutofill error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): omitted source modules or nonexistent server/src/feeds/concurrency.js fail clearly", () => {
  const docs = loadRepoDocs();
  const webSrcFiles = [...listWebSrcFiles(REPO_ROOT), "core/undocumented_helper.js"];
  const serverSrcFiles = [...listServerSrcFiles(REPO_ROOT), "engine/undocumented_engine.js"];
  const clientLibFiles = [...listClientLibFiles(REPO_ROOT), "services/undocumented_store.dart"];

  const mutatedDocs = {
    ...docs,
    "README.md": docs["README.md"].replace(") + result.js", ") + concurrency.js + result.js")
  };

  const errors = validateSourceModuleCoverage({
    docs: mutatedDocs,
    webSrcFiles,
    serverSrcFiles,
    clientLibFiles
  });

  assert.ok(
    errors.some(
      (e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("web/src/core/undocumented_helper.js")
    ),
    `Expected missing web/src/ module error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("concurrency.js")),
    `Expected nonexistent feeds/concurrency.js error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("server/src/engine/undocumented_engine.js")),
    `Expected missing server/src/ module error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("client/lib/services/undocumented_store.dart")),
    `Expected missing client/lib/ module error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): nonexistent or omitted dock flyout IDs fail clearly", () => {
  const frontendDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "FRONTEND_ARCHITECTURE.md"), "utf8");
  const mapJsContent = fs.readFileSync(path.join(REPO_ROOT, "web", "src", "map", "map.js"), "utf8");
  const mapJsFlyoutIds = extractDockFlyoutIds(mapJsContent);

  const mutatedDoc = frontendDoc.replace("`flyout-rivers`", "`flyout-basemap`, `flyout-bogus`");
  const errors = validateDockFlyoutsParity({ frontendDoc: mutatedDoc, mapJsFlyoutIds });

  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("flyout-rivers")),
    `Expected missing flyout-rivers error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("flyout-basemap")),
    `Expected nonexistent flyout-basemap error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/FRONTEND_ARCHITECTURE.md") && e.includes("flyout-bogus")),
    `Expected nonexistent flyout-bogus error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): duplicate web/tests/ table rows in docs/FRONTEND_ARCHITECTURE.md Section 6 fail clearly", () => {
  const frontendDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "FRONTEND_ARCHITECTURE.md"), "utf8");
  const webTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "web", "tests"))
    .filter((f) => f.endsWith(".test.js") || f.endsWith(".test.mjs"))
    .sort();

  const duplicatedRow =
    "| [`web/tests/map_pin_facility_modal.test.js`](../web/tests/map_pin_facility_modal.test.js) | Duplicate row. |";
  const mutatedDoc = frontendDoc.replace(
    "| [`web/tests/tropical_format.test.js`]",
    `${duplicatedRow}\n| [\`web/tests/tropical_format.test.js\`]`
  );

  const errors = validateFrontendTestTableUniqueness({ frontendDoc: mutatedDoc, webTestFiles });
  assert.ok(
    errors.some(
      (e) =>
        e.includes("docs/FRONTEND_ARCHITECTURE.md") &&
        e.includes("duplicate row") &&
        e.includes("map_pin_facility_modal.test.js")
    ),
    `Expected duplicate row error for map_pin_facility_modal.test.js, got: ${errors.join("; ")}`
  );
});

export function validateOutboundSecurityDocs(docs) {
  const errors = [];
  const fullChecks = ["docs/SYSTEM_SPECIFICATION.md", "docs/ALERT_PIPELINE_REFERENCE.md"];
  const fullRequiredTokens = [
    "resolveHostViaDoh",
    "https://cloudflare-dns.com/dns-query",
    "5000ms",
    "fail-closed DNS-over-HTTPS",
    "createPinnedLookup",
    "validateOutboundUrlPinned",
    "validateOutboundHostPinned"
  ];

  for (const relPath of fullChecks) {
    const content = docs[relPath] || "";
    for (const token of fullRequiredTokens) {
      if (!content.includes(token)) {
        errors.push(`${relPath} is missing required outbound DNS security detail "${token}".`);
      }
    }
  }

  const apiGuide = docs["docs/AI_AGENT_API_GUIDE.md"] || "";
  const apiGuideRequiredTokens = [
    "validateOutboundUrlPinned",
    "createPinnedLookup",
    "fail-closed DNS-over-HTTPS",
    "https://cloudflare-dns.com/dns-query",
    "5000ms"
  ];
  for (const token of apiGuideRequiredTokens) {
    if (!apiGuide.includes(token)) {
      errors.push(`docs/AI_AGENT_API_GUIDE.md is missing required outbound DNS security detail "${token}".`);
    }
  }

  return errors;
}

test("Doc-Sync: outbound security docs document Workers fail-closed DoH validation and Node.js DNS pinning", () => {
  const docs = loadRepoDocs();
  const errors = validateOutboundSecurityDocs(docs);
  assert.deepEqual(errors, [], `Outbound security documentation drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): reintroducing stale Workers skip-DNS phrases or omitting DoH/pinning details fails clearly", () => {
  const bannedErrors = validateBannedStrings({
    "docs/SYSTEM_SPECIFICATION.md":
      "On non-Node runtimes such as Cloudflare Workers, Node DNS lookup is skipped cleanly and syntax/literal-host checks apply.",
    "docs/ALERT_PIPELINE_REFERENCE.md":
      "non-Node runtimes such as Cloudflare Workers skip Node DNS lookup cleanly and rely on syntax/literal-host checks."
  });

  assert.ok(
    bannedErrors.some(
      (e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("Node DNS lookup is skipped cleanly")
    ),
    `Expected banned error for Node DNS lookup is skipped cleanly, got: ${bannedErrors.join("; ")}`
  );
  assert.ok(
    bannedErrors.some(
      (e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("skip Node DNS lookup cleanly")
    ),
    `Expected banned error for skip Node DNS lookup cleanly, got: ${bannedErrors.join("; ")}`
  );
  assert.ok(
    bannedErrors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("syntax/literal-host checks")),
    `Expected banned error for syntax/literal-host checks, got: ${bannedErrors.join("; ")}`
  );

  const docs = loadRepoDocs();
  const mutatedDocs = {
    ...docs,
    "docs/SYSTEM_SPECIFICATION.md": docs["docs/SYSTEM_SPECIFICATION.md"]
      .replaceAll("resolveHostViaDoh", "OMITTED_DOH")
      .replaceAll("createPinnedLookup", "OMITTED_PIN"),
    "docs/ALERT_PIPELINE_REFERENCE.md": docs["docs/ALERT_PIPELINE_REFERENCE.md"].replaceAll(
      "https://cloudflare-dns.com/dns-query",
      "OMITTED_DOH_URL"
    ),
    "docs/AI_AGENT_API_GUIDE.md": docs["docs/AI_AGENT_API_GUIDE.md"].replaceAll(
      "fail-closed DNS-over-HTTPS",
      "OMITTED_WORKERS_DOH"
    )
  };

  const driftErrors = validateOutboundSecurityDocs(mutatedDocs);
  assert.ok(
    driftErrors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("resolveHostViaDoh")),
    `Expected missing resolveHostViaDoh error, got: ${driftErrors.join("; ")}`
  );
  assert.ok(
    driftErrors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("createPinnedLookup")),
    `Expected missing createPinnedLookup error, got: ${driftErrors.join("; ")}`
  );
  assert.ok(
    driftErrors.some(
      (e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("https://cloudflare-dns.com/dns-query")
    ),
    `Expected missing DoH URL error, got: ${driftErrors.join("; ")}`
  );
  assert.ok(
    driftErrors.some((e) => e.includes("docs/AI_AGENT_API_GUIDE.md") && e.includes("fail-closed DNS-over-HTTPS")),
    `Expected missing Workers DoH error in AI_AGENT_API_GUIDE.md, got: ${driftErrors.join("; ")}`
  );
});

/**
 * Extracts a markdown section starting at a heading line matching `headingPattern`
 * and ending right before the next heading of the same or higher level.
 */
function extractMarkdownSection(doc, headingPattern) {
  const lines = String(doc || "").split(/\r?\n/);
  const startIdx = lines.findIndex((line) => headingPattern.test(line));
  if (startIdx === -1) return null;

  const levelMatch = lines[startIdx].match(/^(#{1,6})\s+/);
  const startLevel = levelMatch ? levelMatch[1].length : 6;

  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    const nextHeading = lines[i].match(/^(#{1,6})\s+/);
    if (nextHeading && nextHeading[1].length <= startLevel) {
      endIdx = i;
      break;
    }
  }
  return lines.slice(startIdx, endIdx).join("\n");
}

/**
 * Verifies that docs/SYSTEM_SPECIFICATION.md Card 3 and Section 5.5 document the exact
 * canonical header row from web/facility_import_template.csv and do not mention marineZoneUgc.
 */
export function validateFacilityCsvSchemaDocs({ systemSpecDoc, templateCsv }) {
  const errors = [];
  const specFile = "docs/SYSTEM_SPECIFICATION.md";
  const templateHeader = String(templateCsv || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!templateHeader) {
    return ["web/facility_import_template.csv is missing a header row"];
  }

  const card3Section = extractMarkdownSection(systemSpecDoc, /^####\s+Card 3:\s+Facility Registry Manager\b/);
  if (!card3Section) {
    errors.push(`Missing "#### Card 3: Facility Registry Manager" section in ${specFile}`);
  } else {
    if (!card3Section.includes(templateHeader)) {
      errors.push(
        `${specFile} Card 3 must include the exact facility CSV header "${templateHeader}" from web/facility_import_template.csv`
      );
    }
    if (/\bmarineZoneUgc\b/.test(card3Section)) {
      errors.push(`${specFile} Card 3 must not reference legacy "marineZoneUgc" column`);
    }
  }

  const section55 = extractMarkdownSection(systemSpecDoc, /^###\s+5\.5\s+Facility CSV Import\b/);
  if (!section55) {
    errors.push(`Missing "### 5.5 Facility CSV Import" section in ${specFile}`);
  } else {
    if (!section55.includes(templateHeader)) {
      errors.push(
        `${specFile} Section 5.5 must include the exact facility CSV header "${templateHeader}" from web/facility_import_template.csv`
      );
    }
    if (/\bmarineZoneUgc\b/.test(section55)) {
      errors.push(`${specFile} Section 5.5 must not reference legacy "marineZoneUgc" column`);
    }
  }

  return errors;
}

test("Doc-Sync: docs/SYSTEM_SPECIFICATION.md matches 16-column web/facility_import_template.csv header without marineZoneUgc", () => {
  const systemSpecDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "SYSTEM_SPECIFICATION.md"), "utf8");
  const templateCsv = fs.readFileSync(path.join(REPO_ROOT, "web", "facility_import_template.csv"), "utf8");

  const errors = validateFacilityCsvSchemaDocs({ systemSpecDoc, templateCsv });
  assert.deepEqual(errors, [], `Facility CSV schema doc drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): facility CSV header drift or marineZoneUgc reappearance in docs/SYSTEM_SPECIFICATION.md fails clearly", () => {
  const systemSpecDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "SYSTEM_SPECIFICATION.md"), "utf8");
  const templateCsv = fs.readFileSync(path.join(REPO_ROOT, "web", "facility_import_template.csv"), "utf8");
  const templateHeader = templateCsv
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)[0]
    .trim();

  const mutatedDoc = systemSpecDoc.replaceAll(
    templateHeader,
    "id,name,groupId,lat,lon,county,countyFips,zoneUgc,marineZoneUgc,address"
  );

  const errors = validateFacilityCsvSchemaDocs({ systemSpecDoc: mutatedDoc, templateCsv });
  assert.ok(
    errors.some((e) => e.includes("Card 3") && e.includes("exact facility CSV header")),
    `Expected Card 3 header mismatch error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("Card 3") && e.includes("marineZoneUgc")),
    `Expected Card 3 marineZoneUgc error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("Section 5.5") && e.includes("exact facility CSV header")),
    `Expected Section 5.5 header mismatch error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("Section 5.5") && e.includes("marineZoneUgc")),
    `Expected Section 5.5 marineZoneUgc error, got: ${errors.join("; ")}`
  );
});

// ==========================================================================
// CI JOBS, GENERATED WEB ASSETS & SECURITY WORKFLOW DOC-SYNC GUARDS
// ==========================================================================

export function extractWorkflowJobIds(workflowYaml) {
  const lines = String(workflowYaml || "").split(/\r?\n/);
  const jobIds = [];
  let inJobs = false;

  for (const line of lines) {
    if (/^jobs:\s*$/.test(line)) {
      inJobs = true;
      continue;
    }
    if (inJobs) {
      if (/^[A-Za-z0-9_-]+:/.test(line)) {
        break;
      }
      const jobMatch = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
      if (jobMatch) {
        jobIds.push(jobMatch[1]);
      }
    }
  }

  return jobIds;
}

export function validateCiAndSecurityDocsParity({ agentsDoc, opsDoc, ciWorkflow }) {
  const errors = [];
  const agentsText = String(agentsDoc || "");
  const opsText = String(opsDoc || "");
  const jobIds = extractWorkflowJobIds(ciWorkflow);

  if (jobIds.length === 0) {
    errors.push(".github/workflows/ci.yml: failed to extract any job IDs under jobs:");
  }

  for (const jobId of jobIds) {
    const escaped = jobId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\b${escaped}\\b`).test(agentsText)) {
      errors.push(`AGENTS.md: missing .github/workflows/ci.yml job ID "${jobId}"`);
    }
  }

  if (!agentsText.includes("web/assets/")) {
    errors.push('AGENTS.md: missing generated UI output reference "web/assets/"');
  }

  const requiredSecurityDocs = ["secret-scan.yml", "dependabot.yml", "CODEOWNERS"];
  for (const token of requiredSecurityDocs) {
    if (!opsText.includes(token)) {
      errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: missing security/governance reference "${token}"`);
    }
    if (!agentsText.includes(token)) {
      errors.push(`AGENTS.md: missing security/governance reference "${token}"`);
    }
  }

  return errors;
}

test("Doc-Sync: AGENTS.md matches all .github/workflows/ci.yml job IDs, lists web/assets/, and docs cover secret-scan.yml, dependabot.yml, and CODEOWNERS", () => {
  const agentsDoc = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const ciWorkflow = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "ci.yml"), "utf8");

  const errors = validateCiAndSecurityDocsParity({ agentsDoc, opsDoc, ciWorkflow });
  assert.deepEqual(errors, [], `CI / security workflow doc drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): missing CI job IDs, web/assets/, or security workflow references fail clearly", () => {
  const agentsDoc = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const ciWorkflow = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "ci.yml"), "utf8");

  const mutatedAgents = agentsDoc.replaceAll("docker-build", "container-check").replaceAll("web/assets/", "web/out/");
  const mutatedOps = opsDoc
    .replaceAll("secret-scan.yml", "redacted-scan.yml")
    .replaceAll("dependabot.yml", "redacted-deps.yml")
    .replaceAll("CODEOWNERS", "OWNERS_REDACTED");

  const errors = validateCiAndSecurityDocsParity({
    agentsDoc: mutatedAgents,
    opsDoc: mutatedOps,
    ciWorkflow
  });

  assert.ok(
    errors.some((e) => e.includes("AGENTS.md") && e.includes("docker-build")),
    `Expected missing docker-build error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("AGENTS.md") && e.includes("web/assets/")),
    `Expected missing web/assets/ error, got: ${errors.join("; ")}`
  );
  for (const token of ["secret-scan.yml", "dependabot.yml", "CODEOWNERS"]) {
    assert.ok(
      errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes(token)),
      `Expected missing ${token} error in docs/OPERATIONS_AND_DEPLOYMENT.md, got: ${errors.join("; ")}`
    );
  }
});

/**
 * Validates that documentation stays aligned with scripts/deploy.mjs and scripts/verify.mjs:
 * 1. No doc instructs passing --set-version or --bump-version to scripts/deploy.mjs.
 * 2. No doc claims npm run deploy / deploy.mjs bumps versions or runs bump-version.mjs.
 * 3. No doc claims npm run verify bundles web/src/ or mutates/syncs server/src/ui.js.
 * 4. The README.md "Root `package.json` Scripts" Markdown table has no stray blank lines
 *    splitting its rows.
 */
export function validateDeployAndVerifyDocs({ docs }) {
  const errors = [];

  const bannedDeployFlagRegex = /\bscripts\/deploy\.mjs\b[^\n]*?(?:--set-version|--bump-version)/i;
  const bannedDeployMutatePatterns = [
    {
      label: "npm run deploy version-bump claim",
      regex: /`npm run deploy`[^\n]*?(?:&\s*version\s+bump|subsequent\s+version\s+bump)/i
    },
    {
      label: "deploy.mjs runs bump-version.mjs claim",
      regex: /\bdeploy\.mjs\b[^\n]*?runs\s+`?bump-version\.mjs`?/i
    },
    {
      label: "npm run deploy shell comment version-bump claim",
      regex: /npm run deploy\s+#[^\n]*?version\s+bump/i
    }
  ];
  const bannedVerifyMutatePatterns = [
    {
      label: "npm run verify bundles web/src/ claim",
      regex: /npm run verify[^\n.;]*\b(?:to\s+bundle|bundles?)\b[^\n.;]*`?web\/src/i
    },
    {
      label: "npm run verify syncs server/src/ui.js claim",
      regex: /npm run verify[^\n.;]*\b(?:to\s+sync|syncs?)\b[^\n.;]*`?server\/src\/ui\.js`?/i
    }
  ];

  for (const [relPath, content] of Object.entries(docs || {})) {
    if (!relPath.endsWith(".md") || relPath === "CHANGELOG.md") continue;
    const text = String(content || "");

    const deployFlagMatch = text.match(bannedDeployFlagRegex);
    if (deployFlagMatch) {
      errors.push(`${relPath}: forbidden deploy.mjs version flag instruction "${deployFlagMatch[0].trim()}"`);
    }

    for (const { label, regex } of bannedDeployMutatePatterns) {
      if (regex.test(text)) {
        errors.push(`${relPath}: stale deploy behavior claim (${label})`);
      }
    }

    for (const { label, regex } of bannedVerifyMutatePatterns) {
      if (regex.test(text)) {
        errors.push(`${relPath}: stale mutating verify claim (${label})`);
      }
    }
  }

  const readme = String(docs?.["README.md"] || "");
  if (readme) {
    const headingMatch = readme.match(/^###\s+Root\s+`package\.json`\s+Scripts[^\r\n]*$/m);
    if (!headingMatch || headingMatch.index === undefined) {
      errors.push("README.md: missing '### Root `package.json` Scripts' section");
    } else {
      const afterHeading = readme.slice(headingMatch.index + headingMatch[0].length);
      const nextHeadingMatch = afterHeading.match(/^#{1,6}\s+/m);
      const sectionBody =
        nextHeadingMatch && nextHeadingMatch.index !== undefined
          ? afterHeading.slice(0, nextHeadingMatch.index)
          : afterHeading;
      const lines = sectionBody.split(/\r?\n/);
      const firstTableIdx = lines.findIndex((line) => line.trim().startsWith("|"));
      let lastTableIdx = -1;
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        if (lines[i].trim().startsWith("|")) {
          lastTableIdx = i;
          break;
        }
      }
      if (firstTableIdx === -1 || lastTableIdx <= firstTableIdx) {
        errors.push("README.md: missing Markdown table under '### Root `package.json` Scripts'");
      } else {
        for (let i = firstTableIdx; i <= lastTableIdx; i += 1) {
          const trimmed = lines[i].trim();
          if (trimmed === "") {
            errors.push("README.md: stray blank line splits the 'Root `package.json` Scripts' Markdown table");
            break;
          }
          if (!trimmed.startsWith("|")) {
            errors.push(
              `README.md: unexpected non-table line inside 'Root \`package.json\` Scripts' table: "${trimmed}"`
            );
            break;
          }
        }
      }
    }
  }

  return errors;
}

test("Doc-Sync: deploy and verify docs match non-mutating scripts and README.md scripts table is continuous", () => {
  const docs = loadRepoDocs();
  const errors = validateDeployAndVerifyDocs({ docs });
  assert.deepEqual(errors, [], `Deploy/verify doc drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): deploy.mjs version flags, mutating verify claims, and split README scripts table fail clearly", () => {
  const docs = loadRepoDocs();

  const mutatedDocs = {
    ...docs,
    "README.md": docs["README.md"]
      .replace("| `npm test` |", "\n| `npm test` |")
      .replace(
        "| `npm run deploy` |",
        "| `npm run deploy` | Runs terminal deployment & version bump (`scripts/deploy.mjs`) |\n| `npm run deploy` |"
      ),
    "docs/OPERATIONS_AND_DEPLOYMENT.md":
      docs["docs/OPERATIONS_AND_DEPLOYMENT.md"] +
      "\nRun `node scripts/deploy.mjs --set-version 2.130` or `node scripts/deploy.mjs --bump-version`.\n" +
      "Run `npm run verify` to bundle `web/src/`, sync `server/src/ui.js`, and validate tests.\n"
  };

  const errors = validateDeployAndVerifyDocs({ docs: mutatedDocs });

  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("--set-version")),
    `Expected deploy.mjs --set-version error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("version-bump claim")),
    `Expected README.md deploy version-bump claim error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("bundles web/src/")),
    `Expected mutating verify bundle error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("syncs server/src/ui.js")),
    `Expected mutating verify sync error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes("stray blank line")),
    `Expected README.md stray blank line table error, got: ${errors.join("; ")}`
  );

  // Also verify --bump-version alone is rejected
  const bumpOnlyErrors = validateDeployAndVerifyDocs({
    docs: {
      "docs/OPERATIONS_AND_DEPLOYMENT.md": "Use `node scripts/deploy.mjs --bump-version` to release.\n"
    }
  });
  assert.ok(
    bumpOnlyErrors.some((e) => e.includes("docs/OPERATIONS_AND_DEPLOYMENT.md") && e.includes("--bump-version")),
    `Expected deploy.mjs --bump-version error, got: ${bumpOnlyErrors.join("; ")}`
  );
});

// ==========================================================================
// ANDROID CI SECRETS, APP LINKS & PLATFORM IDENTIFIER SPLIT PARITY GUARDS
// ==========================================================================

/**
 * Extracts required Android release secret names checked in
 * .github/workflows/release-android-apk.yml (from the fail-fast `for secret_name in ...` loop).
 */
export function extractAndroidReleaseRequiredSecrets(workflowContent) {
  const text = String(workflowContent || "");
  const loopMatch = text.match(/for\s+secret_name\s+in\s+([A-Z0-9_\s]+?)\s*;\s*do/);
  if (loopMatch) {
    const names = loopMatch[1]
      .trim()
      .split(/\s+/)
      .filter((token) => /^[A-Z][A-Z0-9_]+$/.test(token));
    return [...new Set(names)];
  }
  const fallback = [];
  for (const match of text.matchAll(/\$\{\{\s*secrets\.(ANDROID_[A-Z0-9_]+)\s*\}\}/g)) {
    fallback.push(match[1]);
  }
  return [...new Set(fallback)];
}

/**
 * Verifies parity between .github/workflows/release-android-apk.yml required secrets,
 * Android App Links setup docs, and platform identifier split documentation across
 * docs/SETUP_AND_CREDENTIALS.md and client/README.md.
 */
export function validateAndroidCiAppLinksAndSplitIdDocs({ releaseAndroidWorkflow, docs }) {
  const errors = [];
  const requiredSecrets = extractAndroidReleaseRequiredSecrets(releaseAndroidWorkflow);
  if (requiredSecrets.length === 0) {
    errors.push(
      ".github/workflows/release-android-apk.yml: unable to extract required Android release secrets from workflow"
    );
    return errors;
  }

  const targetGuides = ["docs/SETUP_AND_CREDENTIALS.md", "client/README.md"];
  const sharedAppLinksTokens = [
    "ANDROID_APP_PACKAGE",
    "ANDROID_APP_SHA256_FINGERPRINTS",
    "/.well-known/assetlinks.json"
  ];
  const sharedSplitIdTokens = [
    "com.stripedlens.farwarn",
    "com.regionalerts.missioncontrol",
    "applicationId",
    "PRODUCT_BUNDLE_IDENTIFIER",
    "MethodChannel"
  ];

  for (const guide of targetGuides) {
    const content = String(docs?.[guide] || "");
    if (!content) {
      errors.push(`${guide}: missing guide content`);
      continue;
    }

    for (const secret of requiredSecrets) {
      if (!new RegExp(`\\b${secret}\\b`).test(content)) {
        errors.push(
          `${guide}: missing required Android release CI secret "${secret}" from .github/workflows/release-android-apk.yml`
        );
      }
    }

    for (const token of sharedAppLinksTokens) {
      if (!content.includes(token)) {
        errors.push(`${guide}: missing Android App Links documentation token "${token}"`);
      }
    }

    for (const token of sharedSplitIdTokens) {
      if (!content.includes(token)) {
        errors.push(`${guide}: missing platform identifier split documentation token "${token}"`);
      }
    }
  }

  const setupDoc = String(docs?.["docs/SETUP_AND_CREDENTIALS.md"] || "");
  if (/\brequire(?:s)?\s+(?:only\s+)?(?:four|4)\s+GitHub\s+Actions/i.test(setupDoc)) {
    errors.push(
      "docs/SETUP_AND_CREDENTIALS.md: stale claim that Android release CI requires only four GitHub Actions secrets (expected all five including ANDROID_GOOGLE_SERVICES_JSON_BASE64)"
    );
  }
  if (!setupDoc.includes("../client/README.md#android-app-links-https-oauth-callback")) {
    errors.push(
      "docs/SETUP_AND_CREDENTIALS.md: missing cross-link to Android App Links walkthrough in client/README.md"
    );
  }

  const clientDoc = String(docs?.["client/README.md"] || "");
  if (!clientDoc.includes("APP_LINK_HOST")) {
    errors.push('client/README.md: missing build-time App Links override token "APP_LINK_HOST"');
  }
  if (!/keytool\s+-list\s+-v\b/.test(clientDoc) || !/SHA-?256/i.test(clientDoc)) {
    errors.push("client/README.md: missing keytool SHA-256 fingerprint extraction command for Android App Links");
  }

  return errors;
}

test("Doc-Sync: Android CI secrets, App Links setup, and platform identifier split match release-android-apk.yml across SETUP_AND_CREDENTIALS.md and client/README.md", () => {
  const docs = loadRepoDocs();
  const releaseAndroidWorkflow = fs.readFileSync(
    path.join(REPO_ROOT, ".github", "workflows", "release-android-apk.yml"),
    "utf8"
  );
  const secrets = extractAndroidReleaseRequiredSecrets(releaseAndroidWorkflow);
  assert.ok(
    secrets.includes("ANDROID_GOOGLE_SERVICES_JSON_BASE64") && secrets.length >= 5,
    `Expected >= 5 secrets including ANDROID_GOOGLE_SERVICES_JSON_BASE64, got: ${secrets.join(", ")}`
  );

  const errors = validateAndroidCiAppLinksAndSplitIdDocs({ releaseAndroidWorkflow, docs });
  assert.deepEqual(errors, [], `Android CI / App Links / split-ID doc drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): omitting a workflow secret or reintroducing the 4-secret claim fails clearly", () => {
  const docs = loadRepoDocs();
  const releaseAndroidWorkflow = fs.readFileSync(
    path.join(REPO_ROOT, ".github", "workflows", "release-android-apk.yml"),
    "utf8"
  );

  const mutatedDocs = {
    ...docs,
    "docs/SETUP_AND_CREDENTIALS.md": docs["docs/SETUP_AND_CREDENTIALS.md"]
      .replaceAll("ANDROID_GOOGLE_SERVICES_JSON_BASE64", "OMITTED_SECRET")
      .replace("require all five GitHub Actions", "require four GitHub Actions"),
    "client/README.md": docs["client/README.md"].replaceAll("ANDROID_KEY_PASSWORD", "OMITTED_KEY_PASSWORD")
  };

  const errors = validateAndroidCiAppLinksAndSplitIdDocs({
    releaseAndroidWorkflow,
    docs: mutatedDocs
  });

  assert.ok(
    errors.some(
      (e) => e.includes("docs/SETUP_AND_CREDENTIALS.md") && e.includes("ANDROID_GOOGLE_SERVICES_JSON_BASE64")
    ),
    `Expected missing ANDROID_GOOGLE_SERVICES_JSON_BASE64 error for SETUP_AND_CREDENTIALS.md, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/SETUP_AND_CREDENTIALS.md") && e.includes("four GitHub Actions")),
    `Expected stale four-secrets error for SETUP_AND_CREDENTIALS.md, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("ANDROID_KEY_PASSWORD")),
    `Expected missing ANDROID_KEY_PASSWORD error for client/README.md, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): omitting App Links keys or platform identifier split tokens from either guide fails clearly", () => {
  const docs = loadRepoDocs();
  const releaseAndroidWorkflow = fs.readFileSync(
    path.join(REPO_ROOT, ".github", "workflows", "release-android-apk.yml"),
    "utf8"
  );

  const mutatedDocs = {
    ...docs,
    "docs/SETUP_AND_CREDENTIALS.md": docs["docs/SETUP_AND_CREDENTIALS.md"]
      .replaceAll("ANDROID_APP_SHA256_FINGERPRINTS", "OMITTED_FP")
      .replaceAll("com.regionalerts.missioncontrol", "com.example.omitted"),
    "client/README.md": docs["client/README.md"]
      .replaceAll("APP_LINK_HOST", "OMITTED_HOST")
      .replaceAll("PRODUCT_BUNDLE_IDENTIFIER", "OMITTED_BUNDLE_ID")
  };

  const errors = validateAndroidCiAppLinksAndSplitIdDocs({
    releaseAndroidWorkflow,
    docs: mutatedDocs
  });

  assert.ok(
    errors.some((e) => e.includes("docs/SETUP_AND_CREDENTIALS.md") && e.includes("ANDROID_APP_SHA256_FINGERPRINTS")),
    `Expected missing ANDROID_APP_SHA256_FINGERPRINTS error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/SETUP_AND_CREDENTIALS.md") && e.includes("com.regionalerts.missioncontrol")),
    `Expected missing com.regionalerts.missioncontrol error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("APP_LINK_HOST")),
    `Expected missing APP_LINK_HOST error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/README.md") && e.includes("PRODUCT_BUNDLE_IDENTIFIER")),
    `Expected missing PRODUCT_BUNDLE_IDENTIFIER error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: Web Command Center user guide exists, is indexed in README.md, and docs stay free of removed tabs and phantom web UI controls", () => {
  const docs = loadRepoDocs();
  const guide = docs["docs/WEB_USER_GUIDE.md"];
  const readme = docs["README.md"] || "";
  const opsDoc = docs["docs/OPERATIONS_AND_DEPLOYMENT.md"] || "";
  const specDoc = docs["docs/SYSTEM_SPECIFICATION.md"] || "";

  assert.ok(guide && guide.length > 0, "Expected docs/WEB_USER_GUIDE.md to exist and be non-empty");
  assert.match(
    readme,
    /\[Web Command Center User Guide\]\(docs\/WEB_USER_GUIDE\.md\)/,
    "README.md Documentation Index must link to docs/WEB_USER_GUIDE.md"
  );

  // Guard against removed tab labels and phantom web UI controls in core operational/spec docs
  assert.doesNotMatch(
    opsDoc,
    /\*\*System Settings\*\*|\bSystem Settings\b/,
    "docs/OPERATIONS_AND_DEPLOYMENT.md must not reference the removed 'System Settings' tab"
  );
  assert.doesNotMatch(
    specDoc,
    /\bSystem Settings\b/,
    "docs/SYSTEM_SPECIFICATION.md must not reference the removed 'System Settings' tab"
  );
  assert.doesNotMatch(
    specDoc,
    /\*\*Dry-Run Check \(`POST \/api\/me\/alerts\/check`\):\*\*/,
    "docs/SYSTEM_SPECIFICATION.md must not describe a phantom web Settings UI for POST /api/me/alerts/check"
  );
});

test("Doc-Sync (Negative): removed web tab names and phantom web UI controls are rejected by validateBannedStrings", () => {
  const staleSnippets = [
    "Open Users & Groups to invite staff.",
    "Navigate to Safety Ops > Facility Directory.",
    "Switch to Tropical Radar for storm tracks.",
    "Click Dispatch Test Alert Now to start a drill.",
    "Open Emergency Drill & Test Dispatcher.",
    "#### Card 5: Live Drill & Test Dispatcher",
    "Click Enable Push Alerts on This Device.",
    "#### Section 2: Interactive Hurricane Vector Trajectory Diagram"
  ];

  for (const snippet of staleSnippets) {
    const errors = validateBannedStrings({ "docs/SAMPLE.md": snippet });
    assert.ok(errors.length > 0, `Expected validateBannedStrings to reject stale UI snippet: ${snippet}`);
  }
});

function loadApiContractParitySources() {
  return {
    serverSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "index.js"), "utf8"),
    guideSource: fs.readFileSync(path.join(REPO_ROOT, "docs", "AI_AGENT_API_GUIDE.md"), "utf8"),
    mcpSource: fs.readFileSync(path.join(REPO_ROOT, "mcp", "server.mjs"), "utf8"),
    usersSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "users.js"), "utf8"),
    alertsCacheSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "alerts-cache.js"), "utf8"),
    configSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "config.js"), "utf8"),
    httpSource: fs.readFileSync(path.join(REPO_ROOT, "server", "src", "http.js"), "utf8")
  };
}

test("Doc-Sync: auditContractParity passes for push/Signal redaction, flight rate limits, facility validation, MCP runtime options, and HTTP retry defaults", () => {
  const fullSources = loadApiContractParitySources();
  const fullIssues = auditContractParity(fullSources);
  assert.deepEqual(fullIssues, [], `Unexpected contract parity issues: ${JSON.stringify(fullIssues)}`);

  // Backward-compatibility: omitting optional configSource and httpSource must also succeed
  const { configSource: _c, httpSource: _h, ...legacySources } = fullSources;
  const legacyIssues = auditContractParity(legacySources);
  assert.deepEqual(
    legacyIssues,
    [],
    `Unexpected legacy-signature contract parity issues: ${JSON.stringify(legacyIssues)}`
  );
});

test("Doc-Sync (Negative): auditContractParity catches push/Signal/WhatsApp config redaction drift in docs and server/src/config.js", () => {
  const base = loadApiContractParitySources();

  const staleGuide = base.guideSource
    .replace(/- `channels\.push`:.*\r?\n/, "")
    .replace(/- `channels\.signal`:.*\r?\n/, "")
    .replace(/ \(strips both `systemUserToken` and `accessToken`\)/, "")
    .replace(/, `accessToken`, `serviceAccount`, `apiToken`/, "")
    .replace(/, `hasServiceAccount`, `hasApiToken`/, "");
  const docIssues = auditContractParity({ ...base, guideSource: staleGuide });
  assert.ok(
    docIssues.some(
      (m) =>
        m.includes("GET /api/config") &&
        m.includes("hasServiceAccount") &&
        m.includes("hasApiToken") &&
        m.includes("accessToken")
    ),
    `Expected GET /api/config redaction failure, got: ${JSON.stringify(docIssues)}`
  );
  assert.ok(
    docIssues.some(
      (m) =>
        m.includes("POST /api/config") &&
        m.includes("hasServiceAccount") &&
        m.includes("hasApiToken") &&
        m.includes("accessToken")
    ),
    `Expected POST /api/config redaction failure, got: ${JSON.stringify(docIssues)}`
  );

  const driftedConfig = base.configSource
    .replace("delete sanitized.channels.push.serviceAccount;", "")
    .replace("delete sanitized.channels.signal.apiToken;", "")
    .replace("delete sanitized.channels.whatsapp.accessToken;", "");
  const configIssues = auditContractParity({ ...base, configSource: driftedConfig });
  assert.ok(
    configIssues.some((m) => m.includes("channels.push.serviceAccount")),
    `Expected config.js push redaction failure, got: ${JSON.stringify(configIssues)}`
  );
  assert.ok(
    configIssues.some((m) => m.includes("channels.signal.apiToken")),
    `Expected config.js signal redaction failure, got: ${JSON.stringify(configIssues)}`
  );
  assert.ok(
    configIssues.some((m) => m.includes("channels.whatsapp.accessToken")),
    `Expected config.js whatsapp accessToken redaction failure, got: ${JSON.stringify(configIssues)}`
  );
});

test("Doc-Sync (Negative): auditContractParity catches GET /api/flights rate-limit and POST /api/facilities zone-code validation drift", () => {
  const base = loadApiContractParitySources();

  // 1. Flight rate-limit docs omitted
  const staleFlightsGuide = base.guideSource.replace(/- \*\*Rate Limit\*\*: 20 requests per 60 seconds.*\r?\n/, "");
  const flightDocIssues = auditContractParity({ ...base, guideSource: staleFlightsGuide });
  assert.ok(
    flightDocIssues.some(
      (m) =>
        m.includes("GET /api/flights") &&
        m.includes("20 requests") &&
        m.includes("60 seconds") &&
        m.includes("500-key cap")
    ),
    `Expected GET /api/flights rate-limit doc failure, got: ${JSON.stringify(flightDocIssues)}`
  );

  // 2. Server flight rate-limit constants drifted
  const driftedFlightServer = base.serverSource
    .replace("FLIGHT_RATE_LIMIT_MAX = 20", "FLIGHT_RATE_LIMIT_MAX = 30")
    .replace("FLIGHT_RATE_LIMIT_MAX_KEYS = 500", "FLIGHT_RATE_LIMIT_MAX_KEYS = 1000");
  const flightServerIssues = auditContractParity({ ...base, serverSource: driftedFlightServer });
  assert.ok(
    flightServerIssues.some(
      (m) => m.includes("GET /api/flights") && m.includes("30 requests") && m.includes("1000-key cap")
    ),
    `Expected GET /api/flights server drift failure, got: ${JSON.stringify(flightServerIssues)}`
  );

  // 3. POST /api/facilities zone-code validation regex and 400 bad_request omitted
  const staleFacilitiesGuide = base.guideSource
    .replace(/ {2}- Optional NWS zone code fields[\s\S]*?\r?\n/, "")
    .replace(
      /- \*\*Errors\*\*: `400` `\{"error": "bad_request", "message": "\.\.\."\}` if any zone code field.*\r?\n/,
      ""
    );
  const facilityIssues = auditContractParity({ ...base, guideSource: staleFacilitiesGuide });
  assert.ok(
    facilityIssues.some(
      (m) =>
        m.includes("POST /api/facilities") && m.includes("/^[A-Za-z0-9_-]{1,16}$/") && m.includes("400 bad_request")
    ),
    `Expected POST /api/facilities zone-code validation failure, got: ${JSON.stringify(facilityIssues)}`
  );
});

test("Doc-Sync (Negative): auditContractParity catches MCP runtime options/timeout and DISPATCH_RETRY_DEFAULTS drift", () => {
  const base = loadApiContractParitySources();

  // 1. MCP runtime options omitted from guide
  const staleMcpGuide = base.guideSource.replace(
    /\*\*Runtime Environment Variables \(`mcp\/server\.mjs`\):\*\*[\s\S]*?(?=\r?\n### 2\. Available MCP Tools)/,
    ""
  );
  const mcpDocIssues = auditContractParity({ ...base, guideSource: staleMcpGuide });
  assert.ok(
    mcpDocIssues.some(
      (m) =>
        m.includes("MCP runtime configuration") &&
        m.includes("APP_URL") &&
        m.includes("REGION_ALERTS_API_TIMEOUT_MS") &&
        m.includes("15000")
    ),
    `Expected MCP runtime doc failure, got: ${JSON.stringify(mcpDocIssues)}`
  );

  // 2. MCP DEFAULT_API_TIMEOUT_MS drifted in mcp/server.mjs
  const driftedMcpSource = base.mcpSource.replace("DEFAULT_API_TIMEOUT_MS = 15000", "DEFAULT_API_TIMEOUT_MS = 20000");
  const mcpTimeoutIssues = auditContractParity({ ...base, mcpSource: driftedMcpSource });
  assert.ok(
    mcpTimeoutIssues.some((m) => m.includes("MCP runtime configuration") && m.includes("20000")),
    `Expected MCP timeout drift failure, got: ${JSON.stringify(mcpTimeoutIssues)}`
  );

  // 3. DISPATCH_RETRY_DEFAULTS omitted from guide
  const staleRetryGuide = base.guideSource.replace(/> \*\*Outbound Alert Dispatch Retry Defaults.*\r?\n/, "");
  const retryDocIssues = auditContractParity({ ...base, guideSource: staleRetryGuide });
  assert.ok(
    retryDocIssues.some(
      (m) =>
        m.includes("HTTP dispatch retry default(s)") &&
        m.includes("DISPATCH_RETRY_DEFAULTS") &&
        m.includes("maxRetries: 2") &&
        m.includes("backoffMs: [500, 1500]") &&
        m.includes("maxRetryAfterMs: 3000")
    ),
    `Expected DISPATCH_RETRY_DEFAULTS doc failure, got: ${JSON.stringify(retryDocIssues)}`
  );

  // 4. DISPATCH_RETRY_DEFAULTS drifted in server/src/http.js
  const driftedHttpSource = base.httpSource
    .replace("maxRetries: 2", "maxRetries: 3")
    .replace("maxRetryAfterMs: 3000", "maxRetryAfterMs: 5000");
  const retrySourceIssues = auditContractParity({ ...base, httpSource: driftedHttpSource });
  assert.ok(
    retrySourceIssues.some(
      (m) =>
        m.includes("HTTP dispatch retry default(s)") &&
        m.includes("maxRetries: 3") &&
        m.includes("maxRetryAfterMs: 5000")
    ),
    `Expected DISPATCH_RETRY_DEFAULTS source drift failure, got: ${JSON.stringify(retrySourceIssues)}`
  );
});

export function validateRbacAdminSysAdminScope({ systemSpecDoc, alertPipelineDoc }) {
  const errors = [];
  const specText = String(systemSpecDoc || "");
  const pipelineText = String(alertPipelineDoc || "");

  const specSectionMatch = specText.match(
    /#\s+3\.\s+User Interface & Access Control Specification[\s\S]*?(?=\n####\s+Registration Policies|$)/
  );
  if (!specSectionMatch) {
    errors.push("docs/SYSTEM_SPECIFICATION.md: missing Section 3 RBAC role summary");
  } else {
    const section = specSectionMatch[0];
    if (/system-wide facility and group tree hierarchies/i.test(section)) {
      errors.push(
        "docs/SYSTEM_SPECIFICATION.md: Section 3 must not claim Operations Admin manages system-wide facility and group tree hierarchies"
      );
    }
    if (!/system_admin/i.test(section) || !/ADMIN_API_KEY/.test(section) || !/isSysAdmin/.test(section)) {
      errors.push(
        "docs/SYSTEM_SPECIFICATION.md: Section 3 must document system_admin (ADMIN_API_KEY, isSysAdmin) for cross-user facility/group writes and deletes"
      );
    }
    if (!/cross-user facility and group writes and deletes/i.test(section)) {
      errors.push(
        "docs/SYSTEM_SPECIFICATION.md: Section 3 must assign cross-user facility and group writes and deletes to Infrastructure Sys Admin"
      );
    }
    if (!/cross-tenant read visibility/i.test(section)) {
      errors.push(
        "docs/SYSTEM_SPECIFICATION.md: Section 3 must clarify that Operations Admin (admin) has cross-tenant read visibility"
      );
    }
    if (!/self-owned/i.test(section)) {
      errors.push(
        "docs/SYSTEM_SPECIFICATION.md: Section 3 must clarify that Operations Admin (admin) is limited to self-owned location/group edits"
      );
    }
  }

  const pipelineSectionMatch = pipelineText.match(/###\s+5\.2\.[\s\S]*?(?=\n###\s+5\.3\.|$)/);
  if (!pipelineSectionMatch) {
    errors.push("docs/ALERT_PIPELINE_REFERENCE.md: missing Section 5.2 multi-user ownership documentation");
  } else {
    const section = pipelineSectionMatch[0];
    if (/view and manage all users' facilities and groups/i.test(section)) {
      errors.push(
        "docs/ALERT_PIPELINE_REFERENCE.md: Section 5.2 must not claim admin accounts view and manage all users' facilities and groups"
      );
    }
    if (!/cross-tenant read visibility/i.test(section)) {
      errors.push(
        "docs/ALERT_PIPELINE_REFERENCE.md: Section 5.2 must clarify that admin accounts have cross-tenant read visibility"
      );
    }
    if (
      !/system_admin/i.test(section) ||
      !/ADMIN_API_KEY/.test(section) ||
      !/isSysAdmin/.test(section) ||
      !/403/.test(section)
    ) {
      errors.push(
        "docs/ALERT_PIPELINE_REFERENCE.md: Section 5.2 must state that cross-user facility and group mutations require system_admin (ADMIN_API_KEY, isSysAdmin) and return HTTP 403 for non-sysadmin callers"
      );
    }
  }

  return errors;
}

test("Doc-Sync: SYSTEM_SPECIFICATION.md and ALERT_PIPELINE_REFERENCE.md match runtime admin read vs isSysAdmin write RBAC boundary", () => {
  const docs = loadRepoDocs();
  const errors = validateRbacAdminSysAdminScope({
    systemSpecDoc: docs["docs/SYSTEM_SPECIFICATION.md"],
    alertPipelineDoc: docs["docs/ALERT_PIPELINE_REFERENCE.md"]
  });
  assert.deepEqual(errors, [], `RBAC admin/sysadmin scope doc drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): overbroad admin mutation claims or missing isSysAdmin 403 boundary fail clearly", () => {
  const docs = loadRepoDocs();

  const bannedErrors = validateBannedStrings({
    "docs/ALERT_PIPELINE_REFERENCE.md": "admin accounts view and manage all users' facilities and groups at top level."
  });
  assert.ok(
    bannedErrors.some(
      (e) =>
        e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("view and manage all users' facilities and groups")
    ),
    `Expected banned string error for stale admin phrase, got: ${bannedErrors.join("; ")}`
  );

  const mutatedSpec = docs["docs/SYSTEM_SPECIFICATION.md"]
    .replace("Cross-tenant read visibility", "system-wide facility and group tree hierarchies")
    .replace("cross-user facility and group writes and deletes", "cloud infrastructure tasks");
  const mutatedPipeline = docs["docs/ALERT_PIPELINE_REFERENCE.md"]
    .replace(
      "have cross-tenant read visibility over all users' facilities and groups",
      "view and manage all users' facilities and groups"
    )
    .replace("HTTP `403`", "HTTP `200`");

  const scopeErrors = validateRbacAdminSysAdminScope({
    systemSpecDoc: mutatedSpec,
    alertPipelineDoc: mutatedPipeline
  });

  assert.ok(
    scopeErrors.some(
      (e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("system-wide facility and group tree hierarchies")
    ),
    `Expected SYSTEM_SPECIFICATION.md overbroad admin error, got: ${scopeErrors.join("; ")}`
  );
  assert.ok(
    scopeErrors.some(
      (e) =>
        e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("cross-user facility and group writes and deletes")
    ),
    `Expected SYSTEM_SPECIFICATION.md missing sysadmin mutation ownership error, got: ${scopeErrors.join("; ")}`
  );
  assert.ok(
    scopeErrors.some(
      (e) =>
        e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("view and manage all users' facilities and groups")
    ),
    `Expected ALERT_PIPELINE_REFERENCE.md overbroad admin error, got: ${scopeErrors.join("; ")}`
  );
  assert.ok(
    scopeErrors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("HTTP 403")),
    `Expected ALERT_PIPELINE_REFERENCE.md missing HTTP 403 sysadmin boundary error, got: ${scopeErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): stale regionalerts://auth-callback, iOS 13+, or mismatched project.pbxproj target fail validation", () => {
  const clientReadmeContent = fs.readFileSync(path.join(REPO_ROOT, "client", "README.md"), "utf8");
  const iosPbxprojContent = fs.readFileSync(
    path.join(REPO_ROOT, "client", "ios", "Runner.xcodeproj", "project.pbxproj"),
    "utf8"
  );
  const clientTestFiles = fs
    .readdirSync(path.join(REPO_ROOT, "client", "test"))
    .filter((f) => f.endsWith("_test.dart"))
    .sort();

  const mutatedReadme = clientReadmeContent
    .replaceAll("regionalerts://auth/callback", "regionalerts://auth-callback")
    .replaceAll("iOS 15.0+", "iOS 13+");

  const readmeErrors = validateClientReadmeDocs({
    clientReadmeContent: mutatedReadme,
    clientTestFiles,
    iosPbxprojContent
  });

  assert.ok(
    readmeErrors.some((e) => e.includes("client/README.md") && e.includes("regionalerts://auth-callback")),
    `Expected stale OAuth URI error, got: ${readmeErrors.join("; ")}`
  );
  assert.ok(
    readmeErrors.some((e) => e.includes("client/README.md") && e.includes("regionalerts://auth/callback")),
    `Expected missing live OAuth URI error, got: ${readmeErrors.join("; ")}`
  );
  assert.ok(
    readmeErrors.some((e) => e.includes("client/README.md") && e.includes("iOS 13+")),
    `Expected stale iOS 13+ error, got: ${readmeErrors.join("; ")}`
  );
  assert.ok(
    readmeErrors.some((e) => e.includes("client/README.md") && e.includes("iOS 15.0+")),
    `Expected missing iOS 15.0+ target error, got: ${readmeErrors.join("; ")}`
  );

  const bannedErrors = validateBannedStrings({ "client/README.md": mutatedReadme });
  assert.ok(
    bannedErrors.some((e) => e.includes("client/README.md") && e.includes("regionalerts://auth-callback")),
    `Expected BANNED_DOC_STRINGS error for regionalerts://auth-callback, got: ${bannedErrors.join("; ")}`
  );
  assert.ok(
    bannedErrors.some((e) => e.includes("client/README.md") && e.includes("iOS 13+")),
    `Expected BANNED_DOC_STRINGS error for iOS 13+, got: ${bannedErrors.join("; ")}`
  );

  const bumpedPbxproj = iosPbxprojContent.replaceAll(
    "IPHONEOS_DEPLOYMENT_TARGET = 15.0;",
    "IPHONEOS_DEPLOYMENT_TARGET = 16.0;"
  );
  const targetMismatchErrors = validateClientReadmeDocs({
    clientReadmeContent,
    clientTestFiles,
    iosPbxprojContent: bumpedPbxproj
  });
  assert.ok(
    targetMismatchErrors.some((e) => e.includes("client/README.md") && e.includes("iOS 16.0+")),
    `Expected iOS 16.0+ parity mismatch error, got: ${targetMismatchErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): omitting Android res/raw/, keep.xml, or generate-alert-tones.mjs from client/assets/audio/README.md fails clearly", () => {
  const audioReadmeContent = fs.readFileSync(path.join(REPO_ROOT, "client", "assets", "audio", "README.md"), "utf8");
  const mutatedAudioReadme = audioReadmeContent
    .replaceAll("client/android/app/src/main/res/raw/", "android/raw/")
    .replaceAll("keep.xml", "proguard.pro")
    .replaceAll("node scripts/generate-alert-tones.mjs", "manual copy");

  const errors = validateClientAudioReadmeDocs({ audioReadmeContent: mutatedAudioReadme });
  assert.ok(
    errors.some(
      (e) => e.includes("client/assets/audio/README.md") && e.includes("client/android/app/src/main/res/raw/")
    ),
    `Expected missing Android res/raw/ error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("client/assets/audio/README.md") && e.includes("keep.xml")),
    `Expected missing keep.xml error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some(
      (e) => e.includes("client/assets/audio/README.md") && e.includes("node scripts/generate-alert-tones.mjs")
    ),
    `Expected missing generate-alert-tones.mjs error, got: ${errors.join("; ")}`
  );
});

const CORE_FEED_DOCS = Object.freeze([
  "docs/ALERT_PIPELINE_REFERENCE.md",
  "docs/SYSTEM_SPECIFICATION.md",
  "docs/OPERATIONS_AND_DEPLOYMENT.md",
  "docs/ROADMAP.md",
  "docs/AI_AGENT_API_GUIDE.md",
  "docs/FRONTEND_ARCHITECTURE.md",
  "docs/SETUP_AND_CREDENTIALS.md"
]);

/**
 * Validates that repository docs (excluding immutable CHANGELOG.md) report scheduled
 * alerting feed counts and on-demand map-only layer counts derived from
 * SCHEDULED_FEED_CADENCES and MAP_ONLY_PROVIDERS, and that NormalizedHazardAlert.source
 * excludes map-only providers.
 */
export function validateFeedCountAndMapOnlyParity(
  docContentsByPath,
  { scheduledFeedCadences = SCHEDULED_FEED_CADENCES, mapOnlyProviders = MAP_ONLY_PROVIDERS } = {}
) {
  const errors = [];
  const expectedScheduledCount = Object.keys(scheduledFeedCadences).length;
  const expectedMapOnlyCount = mapOnlyProviders.length;

  const scheduledCountPatterns = [
    /\b(\d+)\s+(?:active\s+)?scheduled\s+(?:cron\s+)?(?:alert(?:ing)?\s+|federal\s+and\s+scientific\s+)?(?:feeds?|providers?|endpoints?)\b/gi,
    /\b(\d+)\s+cron(?:-ingested(?:\s+alert(?:ing)?)?|\s+alert(?:ing)?)\s+(?:feeds?|providers?)\b/gi,
    /\b(\d+)\s+Cron\s+Providers\b/gi,
    /(?<!#)\b(\d+)-feed(?!-)\b/gi,
    /\b(\d+)\s+ALERT\s+FEEDS\b/g
  ];

  const mapOnlyCountPatterns = [
    /\b(\d+)\s+(?:hardcoded\s+)?(?:on-demand\s+)?map(?:-only)?\s+(?:browsable\s+)?layers?\b/gi,
    /\b(\d+)\s+MAP\s+LAYERS\b/g
  ];

  for (const [filePath, content] of Object.entries(docContentsByPath)) {
    if (filePath === "CHANGELOG.md") continue;
    const text = String(content || "");

    for (const pattern of scheduledCountPatterns) {
      pattern.lastIndex = 0;
      for (const match of text.matchAll(pattern)) {
        const foundCount = Number(match[1]);
        if (foundCount !== expectedScheduledCount) {
          errors.push(
            `Stale scheduled feed count "${match[0]}" in ${filePath}: expected ${expectedScheduledCount} (from SCHEDULED_FEED_CADENCES)`
          );
        }
      }
    }

    for (const pattern of mapOnlyCountPatterns) {
      pattern.lastIndex = 0;
      for (const match of text.matchAll(pattern)) {
        const foundCount = Number(match[1]);
        if (foundCount !== expectedMapOnlyCount) {
          errors.push(
            `Stale map-only layer count "${match[0]}" in ${filePath}: expected ${expectedMapOnlyCount} (from MAP_ONLY_PROVIDERS)`
          );
        }
      }
    }
  }

  for (const coreDoc of CORE_FEED_DOCS) {
    const content = docContentsByPath[coreDoc];
    if (!content) {
      errors.push(`Missing core feed documentation file "${coreDoc}"`);
      continue;
    }
    const hasScheduledCount = scheduledCountPatterns.some((pattern) => {
      pattern.lastIndex = 0;
      return [...content.matchAll(pattern)].some((m) => Number(m[1]) === expectedScheduledCount);
    });
    if (!hasScheduledCount) {
      errors.push(
        `${coreDoc}: missing canonical scheduled feed count (${expectedScheduledCount}, from SCHEDULED_FEED_CADENCES)`
      );
    }
  }

  const systemSpec = docContentsByPath["docs/SYSTEM_SPECIFICATION.md"] || "";
  const sourceLineMatch = systemSpec.match(/^\s*source:\s*string;[^\n]*$/m);
  if (!sourceLineMatch) {
    errors.push('docs/SYSTEM_SPECIFICATION.md: missing "source: string;" line in NormalizedHazardAlert');
  } else {
    for (const providerId of mapOnlyProviders) {
      if (new RegExp(`['"]${providerId}['"]`).test(sourceLineMatch[0])) {
        errors.push(
          `docs/SYSTEM_SPECIFICATION.md: map-only provider "${providerId}" must not appear in NormalizedHazardAlert.source`
        );
      }
    }
  }

  return errors;
}

test("Doc-Sync: all repository docs report canonical scheduled feed and map-only layer counts without map-only sources in NormalizedHazardAlert", () => {
  const docs = loadRepoDocs();
  const errors = validateFeedCountAndMapOnlyParity(docs);
  assert.deepEqual(errors, [], `Feed count / map-only doc parity drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): stale 12-feed / 4-map-layer counts or map-only source in NormalizedHazardAlert fail naming file and expected count", () => {
  const docs = loadRepoDocs();
  const expectedScheduledCount = Object.keys(SCHEDULED_FEED_CADENCES).length;
  const expectedMapOnlyCount = MAP_ONLY_PROVIDERS.length;

  const mutatedDocs = {
    ...docs,
    "docs/ROADMAP.md": docs["docs/ROADMAP.md"].replace(
      `polls ${expectedScheduledCount} scheduled alert providers`,
      "polls 12 scheduled alert providers"
    ),
    "docs/ALERT_PIPELINE_REFERENCE.md": docs["docs/ALERT_PIPELINE_REFERENCE.md"].replace(
      `${expectedMapOnlyCount} on-demand map-only browsable layers`,
      "4 on-demand map-only browsable layers"
    ),
    "docs/SYSTEM_SPECIFICATION.md": docs["docs/SYSTEM_SPECIFICATION.md"].replace(
      "'space' | 'ipaws'",
      "'space' | 'tides' | 'ipaws'"
    )
  };

  const errors = validateFeedCountAndMapOnlyParity(mutatedDocs);
  assert.ok(
    errors.some((e) => e.includes("docs/ROADMAP.md") && e.includes(String(expectedScheduledCount))),
    `Expected docs/ROADMAP.md scheduled count error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes(String(expectedMapOnlyCount))),
    `Expected docs/ALERT_PIPELINE_REFERENCE.md map-only count error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("tides")),
    `Expected docs/SYSTEM_SPECIFICATION.md NormalizedHazardAlert.source tides error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync (Negative): reintroducing removed tide alerting tokens fails validateBannedStrings naming file and token", () => {
  const removedTokens = [
    "fetchCoOpsTides",
    "tides.minStage",
    "tides.surgeThresholdFt",
    "tides.maxRadiusMiles",
    "feeds.tides.enabled"
  ];
  const errors = validateBannedStrings({
    "docs/SYSTEM_SPECIFICATION.md": removedTokens.join("\n")
  });

  for (const token of removedTokens) {
    assert.ok(
      errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes(token)),
      `Expected banned string error for "${token}", got: ${errors.join("; ")}`
    );
  }
});

test("Doc-Sync (Negative): pipeline_explorer.html 12-feed badge, user-controlled e_tides, or e_tides alerting edge fails validatePipelineExplorerHtml", () => {
  const docs = loadRepoDocs();
  const html = docs["docs/pipeline_explorer.html"];
  const expectedScheduledCount = Object.keys(SCHEDULED_FEED_CADENCES).length;
  const expectedMapOnlyCount = MAP_ONLY_PROVIDERS.length;

  const mutatedHtml = html
    .replace(
      `${expectedScheduledCount} ALERT FEEDS + ${expectedMapOnlyCount} MAP LAYERS`,
      "12 ALERT FEEDS + 4 MAP LAYERS"
    )
    .replace(
      '{ id: "e_tides", col: 0, row: 4, type: "endpoint", isUserControlled: false,',
      '{ id: "e_tides", col: 0, row: 4, type: "endpoint", isUserControlled: true,'
    )
    .replace(
      '{ from: "e_usgs", to: "p_grid" },',
      '{ from: "e_usgs", to: "p_grid" },\n      { from: "e_tides", to: "p_radial" },'
    );

  const errors = validatePipelineExplorerHtml(mutatedHtml);
  assert.ok(
    errors.some((e) => e.includes(`${expectedScheduledCount} ALERT FEEDS + ${expectedMapOnlyCount} MAP LAYERS`)),
    `Expected header badge mismatch error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("e_tides") && e.includes("isUserControlled: false")),
    `Expected e_tides isUserControlled error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("e_tides") && e.includes("e_tides->p_radial")),
    `Expected e_tides edge error, got: ${errors.join("; ")}`
  );
});

/**
 * Validates that docs/SYSTEM_SPECIFICATION.md and docs/ALERT_PIPELINE_REFERENCE.md
 * stay aligned with server/src/feeds/nws.js, server/src/feeds/ipaws.js, and
 * server/src/engine/lifecycle.js.
 */
export function validatePipelineNwsOpenFemaLifecycleDocs(docContentsByPath) {
  const errors = [];
  const systemSpec = String(docContentsByPath["docs/SYSTEM_SPECIFICATION.md"] || "");
  const pipelineRef = String(docContentsByPath["docs/ALERT_PIPELINE_REFERENCE.md"] || "");

  // 1. docs/SYSTEM_SPECIFICATION.md: NWS query filters, VTEC operational filtering, no active Practice/Demo or Test Message
  for (const token of [
    "https://api.weather.gov/alerts/active?area={STATE}&status=actual&message_type=alert,update",
    "status=actual&message_type=alert,update",
    "/T.",
    "/O.",
    "nws:<office>:<phenomena>:<significance>:<etn>"
  ]) {
    if (!systemSpec.includes(token)) {
      errors.push(`docs/SYSTEM_SPECIFICATION.md: missing required NWS/VTEC documentation "${token}"`);
    }
  }
  if (/^\s*\*\s*`Practice\/Demo Warning`/m.test(systemSpec)) {
    errors.push('docs/SYSTEM_SPECIFICATION.md: must not list "Practice/Demo Warning" as an active supported alert');
  }
  if (/^\s*\*\s*`Test Message`/m.test(systemSpec)) {
    errors.push('docs/SYSTEM_SPECIFICATION.md: must not list "Test Message" as an active supported alert');
  }

  // 2. docs/ALERT_PIPELINE_REFERENCE.md: NWS state/nationwide query filters, VTEC filtering, no active Test Message in Civil Emergencies
  for (const token of [
    "https://api.weather.gov/alerts/active?status=actual&message_type=alert,update",
    "https://api.weather.gov/alerts/active?area={STATE}&status=actual&message_type=alert,update",
    "/T.",
    "/O.",
    "nws:<office>:<phenomena>:<significance>:<etn>"
  ]) {
    if (!pipelineRef.includes(token)) {
      errors.push(`docs/ALERT_PIPELINE_REFERENCE.md: missing required NWS/VTEC documentation "${token}"`);
    }
  }
  const civilLine = pipelineRef.match(/^.*Civil Emergencies.*$/m)?.[0] || "";
  if (!civilLine) {
    errors.push('docs/ALERT_PIPELINE_REFERENCE.md: missing "Civil Emergencies" accordion line');
  } else if (/\bTest Message\b/i.test(civilLine)) {
    errors.push('docs/ALERT_PIPELINE_REFERENCE.md: "Civil Emergencies" accordion must not list "Test Message"');
  }

  // 3. docs/ALERT_PIPELINE_REFERENCE.md Section 7 OpenFEMA matrix row
  const ipawsMatrixRow = pipelineRef.match(/^\|\s*\*\*IPAWS \(`ipaws`\)\*\*.*$/m)?.[0] || "";
  if (!ipawsMatrixRow) {
    errors.push('docs/ALERT_PIPELINE_REFERENCE.md: missing Section 7 matrix row for "IPAWS (`ipaws`)"');
  } else {
    for (const token of [
      "1,000",
      "3 pages",
      "county FIPS",
      "designatedArea",
      "fema:dec:<number>:unconfirmed",
      "[County not confirmed]"
    ]) {
      if (!ipawsMatrixRow.toLowerCase().includes(token.toLowerCase())) {
        errors.push(`docs/ALERT_PIPELINE_REFERENCE.md (Section 7 IPAWS row): missing OpenFEMA rule "${token}"`);
      }
    }
  }

  // 4. docs/ALERT_PIPELINE_REFERENCE.md Section 5 lifecycle engine
  const section5Match = pipelineRef.match(/## 5\. Multi-Dimensional Lifecycle State Engine[\s\S]*?(?=\n## 6\.)/);
  const section5 = section5Match ? section5Match[0] : "";
  if (!section5) {
    errors.push("docs/ALERT_PIPELINE_REFERENCE.md: missing Section 5 (Multi-Dimensional Lifecycle State Engine)");
  } else {
    for (const token of [
      "server/src/engine/lifecycle.js",
      "evaluateAlertLifecycle",
      "mergeAlertRecords",
      "disturbance_quiet_hours",
      "increased",
      "decreased",
      "Partial Contraction",
      "Sequential Extension Plus Expansion"
    ]) {
      if (!section5.toLowerCase().includes(token.toLowerCase())) {
        errors.push(`docs/ALERT_PIPELINE_REFERENCE.md (Section 5): missing lifecycle documentation "${token}"`);
      }
    }
  }

  return errors;
}

test("Doc-Sync: NWS filters, office-scoped VTEC, OpenFEMA FIPS/paging/unconfirmed, and engine/lifecycle.js are reconciled across all pipeline docs", () => {
  const docs = loadRepoDocs();
  const errors = validatePipelineNwsOpenFemaLifecycleDocs(docs);
  assert.deepEqual(errors, [], `NWS/OpenFEMA/lifecycle doc drift found:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): stale cross-office VTEC claim fails validateBannedStrings and validatePipelineExplorerHtml", () => {
  const staleClaim = "Deduplicates VTEC warnings/watches across offices";
  const bannedErrors = validateBannedStrings({
    "docs/pipeline_explorer.html": staleClaim
  });
  assert.ok(
    bannedErrors.some((e) => e.includes("docs/pipeline_explorer.html") && e.includes(staleClaim)),
    `Expected banned string error for "${staleClaim}", got: ${bannedErrors.join("; ")}`
  );

  const docs = loadRepoDocs();
  const mutatedHtml = docs["docs/pipeline_explorer.html"]
    .replace(
      "Scopes all VTEC keys by issuing forecast office (nws:<office>:<phenomena>:<significance>:<etn>)",
      staleClaim
    )
    .replaceAll("message_type=alert,update", "status_only=true")
    .replaceAll("[County not confirmed]", "[Unlabelled]")
    .replaceAll("server/src/engine/lifecycle.js", "legacy/index.js");

  const explorerErrors = validatePipelineExplorerHtml(mutatedHtml);
  assert.ok(
    explorerErrors.some((e) => e.includes("p_vtec") && e.includes(staleClaim)),
    `Expected p_vtec stale claim error, got: ${explorerErrors.join("; ")}`
  );
  assert.ok(
    explorerErrors.some((e) => e.includes("e_nws") && e.includes("message_type=alert,update")),
    `Expected e_nws query filter error, got: ${explorerErrors.join("; ")}`
  );
  assert.ok(
    explorerErrors.some((e) => e.includes("e_ipaws") && e.includes("[County not confirmed]")),
    `Expected e_ipaws unconfirmed notice error, got: ${explorerErrors.join("; ")}`
  );
  assert.ok(
    explorerErrors.some((e) => e.includes("lifecycle nodes") && e.includes("server/src/engine/lifecycle.js")),
    `Expected lifecycle nodes error, got: ${explorerErrors.join("; ")}`
  );
});

test("Doc-Sync (Negative): stale NWS, OpenFEMA, or lifecycle wording in markdown docs fails validatePipelineNwsOpenFemaLifecycleDocs", () => {
  const docs = loadRepoDocs();
  const mutatedDocs = {
    ...docs,
    "docs/SYSTEM_SPECIFICATION.md": docs["docs/SYSTEM_SPECIFICATION.md"]
      .replaceAll(
        "https://api.weather.gov/alerts/active?area={STATE}&status=actual&message_type=alert,update",
        "https://api.weather.gov/alerts/active?area={STATE}"
      )
      .replace(
        "   * `Earthquake Warning` (EQW)",
        "   * `Practice/Demo Warning` (DMO) — Drill.\n   * `Test Message` (TST) — Test.\n   * `Earthquake Warning` (EQW)"
      ),
    "docs/ALERT_PIPELINE_REFERENCE.md": docs["docs/ALERT_PIPELINE_REFERENCE.md"]
      .replace(
        "https://api.weather.gov/alerts/active?area={STATE}&status=actual&message_type=alert,update",
        "https://api.weather.gov/alerts/active?area=SC"
      )
      .replace("Administrative Message)", "Administrative Message, Test Message)")
      .replace("1,000 rows per page up to 3 pages", "single page")
      .replace("1,000/page, up to 3 pages", "single page")
      .replaceAll("server/src/engine/lifecycle.js", "server/src/index.js")
  };

  const errors = validatePipelineNwsOpenFemaLifecycleDocs(mutatedDocs);
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("message_type=alert,update")),
    `Expected SYSTEM_SPECIFICATION.md NWS query error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("Practice/Demo Warning")),
    `Expected SYSTEM_SPECIFICATION.md Practice/Demo Warning error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/SYSTEM_SPECIFICATION.md") && e.includes("Test Message")),
    `Expected SYSTEM_SPECIFICATION.md Test Message error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("docs/ALERT_PIPELINE_REFERENCE.md") && e.includes("Civil Emergencies")),
    `Expected ALERT_PIPELINE_REFERENCE.md Civil Emergencies Test Message error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("Section 7 IPAWS row") && e.includes("1,000")),
    `Expected ALERT_PIPELINE_REFERENCE.md Section 7 OpenFEMA paging error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("Section 5") && e.includes("server/src/engine/lifecycle.js")),
    `Expected ALERT_PIPELINE_REFERENCE.md Section 5 lifecycle.js error, got: ${errors.join("; ")}`
  );
});

/**
 * Validates that README.md's "Root `package.json` Scripts (N)" heading count
 * matches the actual number of scripts defined in root package.json.
 */
export function validateReadmeRootScriptHeadingCount({ readmeContent, packageJson }) {
  const errors = [];
  const expectedCount = Object.keys(packageJson?.scripts || {}).length;
  const headingMatch = String(readmeContent || "").match(/^#{2,6}\s+Root\s+`package\.json`\s+Scripts\s*\((\d+)\)/m);
  if (!headingMatch) {
    errors.push(
      `README.md: missing "Root \`package.json\` Scripts (${expectedCount})" heading matching package.json scripts`
    );
  } else if (Number(headingMatch[1]) !== expectedCount) {
    errors.push(
      `README.md: stale root script heading count (${headingMatch[1]}): expected ${expectedCount} matching package.json`
    );
  }
  return errors;
}

/**
 * Validates docs/FRONTEND_ARCHITECTURE.md per-folder module counts (web/src/core/ and
 * web/src/admin/), settings_feeds.js excluded map-only layer count/IDs against
 * web/src/admin/settings_feeds.js, and web/README.md "<N>-module reference" count.
 */
export function validateFrontendSubmoduleAndExcludedLayersParity({
  frontendArchDoc,
  webReadmeDoc,
  webSrcFiles,
  settingsFeedsContent
}) {
  const errors = [];
  const archText = String(frontendArchDoc || "");
  const webReadmeText = String(webReadmeDoc || "");
  const normalizedFiles = (webSrcFiles || []).map((f) => String(f).replace(/^web\/src\//, ""));

  for (const subdir of ["core", "admin"]) {
    const expectedSubCount = normalizedFiles.filter((f) => f.startsWith(`${subdir}/`)).length;
    const headingRe = new RegExp(`\\(\`web/src/${subdir}/\`\\s*,\\s*(\\d+)\\s+modules\\)`, "i");
    const match = archText.match(headingRe);
    if (!match) {
      errors.push(
        `docs/FRONTEND_ARCHITECTURE.md: missing \`web/src/${subdir}/\` module count heading (expected ${expectedSubCount})`
      );
    } else if (Number(match[1]) !== expectedSubCount) {
      errors.push(
        `docs/FRONTEND_ARCHITECTURE.md: stale \`web/src/${subdir}/\` module count (${match[1]}): expected ${expectedSubCount}`
      );
    }
  }

  const excludedMatch = String(settingsFeedsContent || "").match(/Map-only\s+layers\s*\(([^)]+)\)/i);
  if (!excludedMatch) {
    errors.push("web/src/admin/settings_feeds.js: unable to parse excluded map-only layers header comment");
  } else {
    const excludedLayers = excludedMatch[1]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const settingsFeedsRowMatch = archText.match(/^\|[^\n]*web\/src\/admin\/settings_feeds\.js[^\n]*$/m);
    if (!settingsFeedsRowMatch) {
      errors.push("docs/FRONTEND_ARCHITECTURE.md: missing table row for web/src/admin/settings_feeds.js");
    } else {
      const rowText = settingsFeedsRowMatch[0];
      if (!new RegExp(`\\b${excludedLayers.length}\\b`).test(rowText)) {
        errors.push(
          `docs/FRONTEND_ARCHITECTURE.md: settings_feeds.js row must report ${excludedLayers.length} excluded map-only layers`
        );
      }
      for (const layerId of excludedLayers) {
        if (!new RegExp(`\`${layerId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\``).test(rowText)) {
          errors.push(
            `docs/FRONTEND_ARCHITECTURE.md: settings_feeds.js row missing excluded map-only layer \`${layerId}\``
          );
        }
      }
    }
  }

  const expectedTotal = normalizedFiles.length;
  const webRefMatch = webReadmeText.match(/\b(\d+)-module\s+reference\b/i);
  if (!webRefMatch) {
    errors.push(`web/README.md: missing "${expectedTotal}-module reference" count`);
  } else if (Number(webRefMatch[1]) !== expectedTotal) {
    errors.push(
      `web/README.md: stale module reference count "${webRefMatch[0]}": expected ${expectedTotal}-module reference`
    );
  }

  return errors;
}

/**
 * Extracts a Markdown ### subsection body by heading prefix up to the next ### or ## heading.
 */
function extractMarkdownSubsection(docText, headingPrefix) {
  const text = String(docText || "");
  const startIdx = text.indexOf(headingPrefix);
  if (startIdx === -1) return null;
  const afterHeading = text.slice(startIdx + headingPrefix.length);
  const nextHeadingMatch = afterHeading.match(/\n#{2,3}\s+/);
  return nextHeadingMatch ? afterHeading.slice(0, nextHeadingMatch.index) : afterHeading;
}

/**
 * Validates that docs/OPERATIONS_AND_DEPLOYMENT.md's Standalone Script Usage Guide
 * table documents every scripts/*.mjs file in the repository.
 */
export function validateOpsStandaloneScriptsCoverage({ opsDoc, scriptFiles }) {
  const errors = [];
  const section = extractMarkdownSubsection(opsDoc, "### Standalone Script Usage Guide");
  if (!section) {
    errors.push('docs/OPERATIONS_AND_DEPLOYMENT.md: missing "### Standalone Script Usage Guide" section');
    return errors;
  }

  for (const scriptFile of (scriptFiles || []).filter((f) => f.endsWith(".mjs")).sort()) {
    const escaped = scriptFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\|\\s*\`${escaped}\`\\s*\\|`).test(section)) {
      errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: Standalone Script Usage Guide table missing \`${scriptFile}\``);
    }
  }

  return errors;
}

/**
 * Validates per-step audit parity between scripts/verify.mjs (plus ci.yml target-size audit),
 * docs/OPERATIONS_AND_DEPLOYMENT.md, and AGENTS.md.
 */
export function validateVerifyPerStepAuditParity({ verifyScriptContent, opsDoc, agentsDoc, ciWorkflow }) {
  const errors = [];
  const verifyText = String(verifyScriptContent || "");
  const mainStart = verifyText.indexOf("function main()");
  if (mainStart === -1) {
    errors.push("scripts/verify.mjs: unable to locate main()");
    return errors;
  }
  const mainBody = verifyText.slice(mainStart);

  const opsSection = extractMarkdownSubsection(opsDoc, "### Full Verification Pipeline");
  if (!opsSection) {
    errors.push('docs/OPERATIONS_AND_DEPLOYMENT.md: missing "### Full Verification Pipeline" section');
    return errors;
  }

  const invokedScripts = new Set();
  for (const match of mainBody.matchAll(/scripts\/([a-z0-9-]+\.mjs)/gi)) {
    invokedScripts.add(match[1]);
  }
  for (const match of mainBody.matchAll(/path\.join\([^)]*["']scripts["']\s*,\s*["']([a-z0-9-]+\.mjs)["']\)/gi)) {
    invokedScripts.add(match[1]);
  }

  for (const scriptName of [...invokedScripts].sort()) {
    if (!opsSection.includes(scriptName)) {
      errors.push(
        `docs/OPERATIONS_AND_DEPLOYMENT.md: Full Verification Pipeline section missing scripts/verify.mjs check "${scriptName}"`
      );
    }
  }

  if (/validateRulesetTemplates\s*\(/.test(mainBody)) {
    if (!opsSection.includes("validateRulesetTemplates")) {
      errors.push(
        'docs/OPERATIONS_AND_DEPLOYMENT.md: Full Verification Pipeline section missing Step 5b "validateRulesetTemplates"'
      );
    }
    if (!String(agentsDoc || "").includes("validateRulesetTemplates")) {
      errors.push('AGENTS.md: missing Step 5b "validateRulesetTemplates" in verification summary');
    }
  }

  for (const uiToken of ["web/assets/*.js", "server/src/ui-fonts.js"]) {
    if (!opsSection.includes(uiToken)) {
      errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: Full Verification Pipeline Step 1 missing "${uiToken}"`);
    }
    if (!String(agentsDoc || "").includes(uiToken)) {
      errors.push(`AGENTS.md: missing "${uiToken}" in verification summary`);
    }
  }

  for (const auditScript of ["audit-a11y-labels.mjs", "audit-workflow-timeouts.mjs"]) {
    if (invokedScripts.has(auditScript) && !String(agentsDoc || "").includes(auditScript)) {
      errors.push(`AGENTS.md: missing "${auditScript}" in verification summary`);
    }
  }

  if (String(ciWorkflow || "").includes("audit-target-size.mjs")) {
    if (!opsSection.includes("audit-target-size.mjs")) {
      errors.push(
        'docs/OPERATIONS_AND_DEPLOYMENT.md: Full Verification Pipeline section missing CI "audit-target-size.mjs" step'
      );
    }
    if (!String(agentsDoc || "").includes("audit-target-size.mjs")) {
      errors.push('AGENTS.md: missing CI "audit-target-size.mjs" step');
    }
  }

  return errors;
}

/**
 * Extracts protected path patterns from .github/CODEOWNERS and verifies every path
 * is documented in docs/OPERATIONS_AND_DEPLOYMENT.md.
 */
export function validateCodeownersPathParity({ codeownersContent, opsDoc }) {
  const errors = [];
  const opsText = String(opsDoc || "");
  const protectedPaths = String(codeownersContent || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))
    .map((line) => line.split(/\s+/)[0]);

  if (protectedPaths.length === 0) {
    errors.push(".github/CODEOWNERS: failed to parse any protected paths");
    return errors;
  }

  for (const protectedPath of protectedPaths) {
    if (!opsText.includes(`\`${protectedPath}\``)) {
      errors.push(`docs/OPERATIONS_AND_DEPLOYMENT.md: CODEOWNERS summary missing protected path \`${protectedPath}\``);
    }
  }

  return errors;
}

test("Doc-Sync: README.md Root package.json Scripts heading count matches package.json", () => {
  const readmeContent = fs.readFileSync(path.join(REPO_ROOT, "README.md"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const errors = validateReadmeRootScriptHeadingCount({ readmeContent, packageJson });
  assert.deepEqual(errors, [], `README.md script heading count drift:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): stale README.md Root package.json Scripts heading count fails clearly", () => {
  const readmeContent = fs.readFileSync(path.join(REPO_ROOT, "README.md"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const expectedCount = Object.keys(packageJson.scripts).length;
  const mutatedReadme = readmeContent.replace(
    `Root \`package.json\` Scripts (${expectedCount})`,
    `Root \`package.json\` Scripts (${expectedCount - 1})`
  );
  const errors = validateReadmeRootScriptHeadingCount({ readmeContent: mutatedReadme, packageJson });
  assert.ok(
    errors.some((e) => e.includes("README.md") && e.includes(String(expectedCount))),
    `Expected stale script heading count error (${expectedCount}), got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: FRONTEND_ARCHITECTURE.md core/admin module counts, settings_feeds.js excluded layers, and web/README.md module reference match live code", () => {
  const frontendArchDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "FRONTEND_ARCHITECTURE.md"), "utf8");
  const webReadmeDoc = fs.readFileSync(path.join(REPO_ROOT, "web", "README.md"), "utf8");
  const settingsFeedsContent = fs.readFileSync(
    path.join(REPO_ROOT, "web", "src", "admin", "settings_feeds.js"),
    "utf8"
  );
  const webSrcFiles = listWebSrcFiles(REPO_ROOT);

  const errors = validateFrontendSubmoduleAndExcludedLayersParity({
    frontendArchDoc,
    webReadmeDoc,
    webSrcFiles,
    settingsFeedsContent
  });
  assert.deepEqual(errors, [], `Frontend module / excluded layer doc drift:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): stale core module count, missing flights excluded layer, or stale web/README.md module reference fails clearly", () => {
  const frontendArchDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "FRONTEND_ARCHITECTURE.md"), "utf8");
  const webReadmeDoc = fs.readFileSync(path.join(REPO_ROOT, "web", "README.md"), "utf8");
  const settingsFeedsContent = fs.readFileSync(
    path.join(REPO_ROOT, "web", "src", "admin", "settings_feeds.js"),
    "utf8"
  );
  const webSrcFiles = listWebSrcFiles(REPO_ROOT);
  const coreCount = webSrcFiles.filter((f) => f.startsWith("core/")).length;

  const mutatedArch = frontendArchDoc
    .replace(`(\`web/src/core/\`, ${coreCount} modules)`, `(\`web/src/core/\`, ${coreCount - 1} modules)`)
    .replace(
      "6 excluded map-only layers: `rivers`, `ndbc`, `tides`, `iem`, `flights`, `thermalHotspots`",
      "5 excluded map-only layers: `rivers`, `ndbc`, `tides`, `iem`, `thermalHotspots`"
    );
  const mutatedWebReadme = webReadmeDoc.replace(`${webSrcFiles.length}-module reference`, "41-module reference");

  const errors = validateFrontendSubmoduleAndExcludedLayersParity({
    frontendArchDoc: mutatedArch,
    webReadmeDoc: mutatedWebReadme,
    webSrcFiles,
    settingsFeedsContent
  });

  assert.ok(
    errors.some((e) => e.includes("web/src/core/") && e.includes(String(coreCount))),
    `Expected web/src/core/ count error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("settings_feeds.js") && e.includes("flights")),
    `Expected missing flights excluded layer error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("web/README.md") && e.includes(String(webSrcFiles.length))),
    `Expected web/README.md module reference count error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: docs/OPERATIONS_AND_DEPLOYMENT.md Standalone Script Usage Guide covers every scripts/*.mjs file", () => {
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const scriptFiles = fs
    .readdirSync(path.join(REPO_ROOT, "scripts"))
    .filter((f) => f.endsWith(".mjs"))
    .sort();
  const errors = validateOpsStandaloneScriptsCoverage({ opsDoc, scriptFiles });
  assert.deepEqual(errors, [], `Standalone Script Usage Guide drift:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): omitting a scripts/*.mjs file from Standalone Script Usage Guide fails clearly", () => {
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const scriptFiles = [
    ...fs.readdirSync(path.join(REPO_ROOT, "scripts")).filter((f) => f.endsWith(".mjs")),
    "audit-undocumented-check.mjs"
  ];
  const errors = validateOpsStandaloneScriptsCoverage({ opsDoc, scriptFiles });
  assert.ok(
    errors.some((e) => e.includes("OPERATIONS_AND_DEPLOYMENT.md") && e.includes("audit-undocumented-check.mjs")),
    `Expected missing standalone script error, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: scripts/verify.mjs per-step audits and ci.yml target-size audit match OPERATIONS_AND_DEPLOYMENT.md and AGENTS.md", () => {
  const verifyScriptContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "verify.mjs"), "utf8");
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const agentsDoc = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  const ciWorkflow = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "ci.yml"), "utf8");

  const errors = validateVerifyPerStepAuditParity({ verifyScriptContent, opsDoc, agentsDoc, ciWorkflow });
  assert.deepEqual(errors, [], `verify.mjs per-step audit doc drift:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): omitting verify.mjs audits, Step 5b validateRulesetTemplates, or CI audit-target-size.mjs fails clearly", () => {
  const verifyScriptContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "verify.mjs"), "utf8");
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const agentsDoc = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  const ciWorkflow = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "ci.yml"), "utf8");

  const mutatedOps = opsDoc
    .replaceAll("audit-workflow-timeouts.mjs", "audit-removed.mjs")
    .replaceAll("validateRulesetTemplates", "validateRemoved")
    .replaceAll("audit-target-size.mjs", "audit-removed-size.mjs");
  const mutatedAgents = agentsDoc
    .replaceAll("audit-a11y-labels.mjs", "audit-removed-a11y.mjs")
    .replaceAll("validateRulesetTemplates", "validateRemoved");

  const errors = validateVerifyPerStepAuditParity({
    verifyScriptContent,
    opsDoc: mutatedOps,
    agentsDoc: mutatedAgents,
    ciWorkflow
  });

  assert.ok(
    errors.some((e) => e.includes("OPERATIONS_AND_DEPLOYMENT.md") && e.includes("audit-workflow-timeouts.mjs")),
    `Expected missing audit-workflow-timeouts.mjs error, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("OPERATIONS_AND_DEPLOYMENT.md") && e.includes("validateRulesetTemplates")),
    `Expected missing validateRulesetTemplates error in ops doc, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("OPERATIONS_AND_DEPLOYMENT.md") && e.includes("audit-target-size.mjs")),
    `Expected missing audit-target-size.mjs error in ops doc, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("AGENTS.md") && e.includes("audit-a11y-labels.mjs")),
    `Expected missing audit-a11y-labels.mjs error in AGENTS.md, got: ${errors.join("; ")}`
  );
  assert.ok(
    errors.some((e) => e.includes("AGENTS.md") && e.includes("validateRulesetTemplates")),
    `Expected missing validateRulesetTemplates error in AGENTS.md, got: ${errors.join("; ")}`
  );
});

test("Doc-Sync: docs/OPERATIONS_AND_DEPLOYMENT.md CODEOWNERS summary lists every protected path from .github/CODEOWNERS", () => {
  const codeownersContent = fs.readFileSync(path.join(REPO_ROOT, ".github", "CODEOWNERS"), "utf8");
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const errors = validateCodeownersPathParity({ codeownersContent, opsDoc });
  assert.deepEqual(errors, [], `CODEOWNERS doc drift:\n${errors.join("\n")}`);
});

test("Doc-Sync (Negative): omitting a .github/CODEOWNERS path from OPERATIONS_AND_DEPLOYMENT.md fails clearly", () => {
  const codeownersContent = fs.readFileSync(path.join(REPO_ROOT, ".github", "CODEOWNERS"), "utf8");
  const opsDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "OPERATIONS_AND_DEPLOYMENT.md"), "utf8");
  const mutatedOps = opsDoc.replaceAll("`/biome.json`", "`/biome-omitted.json`");
  const errors = validateCodeownersPathParity({ codeownersContent, opsDoc: mutatedOps });
  assert.ok(
    errors.some((e) => e.includes("OPERATIONS_AND_DEPLOYMENT.md") && e.includes("/biome.json")),
    `Expected missing /biome.json CODEOWNERS error, got: ${errors.join("; ")}`
  );
});
