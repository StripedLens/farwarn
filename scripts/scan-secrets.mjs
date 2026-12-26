#!/usr/bin/env node
// scripts/scan-secrets.mjs
// Cross-platform Node-native secret and forbidden-artifact scanner.
// Supports `--staged` mode (for .husky/pre-commit) and full-repository mode (`npm run lint:secrets`).

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkForbiddenFilePath, runHygieneAudit, scanContentForSecrets } from "./verify.mjs";

function isBinaryBuffer(buf) {
  const sampleLen = Math.min(buf.length, 8192);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

/**
 * Lists repository-relative paths currently staged for addition, copy, modification, or rename.
 *
 * @param {string} rootDir
 * @returns {string[]}
 */
export function listStagedFiles(rootDir = process.cwd()) {
  const out = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], {
    cwd: rootDir,
    encoding: "buffer",
    maxBuffer: 20 * 1024 * 1024
  });
  return out.toString("utf-8").split("\0").filter(Boolean);
}

/**
 * Scans added lines in the staged unified diff for secret patterns.
 *
 * @param {string} rootDir
 * @returns {Array<{ file: string, line: number, ruleId: string, description: string, preview: string }>}
 */
export function scanStagedDiff(rootDir = process.cwd()) {
  const diffText = execFileSync("git", ["diff", "--cached", "-U0", "--no-color", "--diff-filter=ACMR"], {
    cwd: rootDir,
    encoding: "utf-8",
    maxBuffer: 20 * 1024 * 1024
  });

  const findings = [];
  let currentFile = "";
  let currentLine = 0;

  for (const rawLine of diffText.split(/\r?\n/)) {
    if (rawLine.startsWith("+++ b/")) {
      currentFile = rawLine.slice(6);
      continue;
    }
    const hunkMatch = rawLine.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      currentLine = Number(hunkMatch[1]);
      continue;
    }
    if (rawLine.startsWith("+") && !rawLine.startsWith("+++")) {
      const addedContent = rawLine.slice(1);
      const lineFindings = scanContentForSecrets(currentFile, addedContent);
      for (const finding of lineFindings) {
        findings.push({
          ...finding,
          line: currentLine
        });
      }
      currentLine += 1;
    }
  }

  return findings;
}

/**
 * Runs the staged-files and staged-diff scanner for pre-commit hooks.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {{ skipped: boolean, scannedFiles: number, forbiddenFiles: Array<{ file: string, reason: string }>, secretFindings: Array<{ file: string, line: number, ruleId: string, description: string, preview: string }> }}
 */
export function runStagedSecretsAudit(rootDir = process.cwd()) {
  if (!fs.existsSync(path.join(rootDir, ".git"))) {
    return {
      skipped: true,
      scannedFiles: 0,
      forbiddenFiles: [],
      secretFindings: []
    };
  }

  const stagedFiles = listStagedFiles(rootDir);
  const forbiddenFiles = [];
  const findingsByKey = new Map();

  for (const relPath of stagedFiles) {
    const forbiddenReason = checkForbiddenFilePath(relPath);
    if (forbiddenReason) {
      forbiddenFiles.push({ file: relPath, reason: forbiddenReason });
    }

    let blob;
    try {
      blob = execFileSync("git", ["show", `:${relPath}`], {
        cwd: rootDir,
        encoding: "buffer",
        maxBuffer: 20 * 1024 * 1024
      });
    } catch {
      continue;
    }

    if (isBinaryBuffer(blob)) continue;
    const text = blob.toString("utf-8");
    for (const finding of scanContentForSecrets(relPath, text)) {
      const key = `${finding.file}:${finding.line}:${finding.ruleId}`;
      findingsByKey.set(key, finding);
    }
  }

  for (const finding of scanStagedDiff(rootDir)) {
    const key = `${finding.file}:${finding.line}:${finding.ruleId}`;
    if (!findingsByKey.has(key)) {
      findingsByKey.set(key, finding);
    }
  }

  return {
    skipped: false,
    scannedFiles: stagedFiles.length,
    forbiddenFiles,
    secretFindings: [...findingsByKey.values()]
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const stagedOnly = args.has("--staged");
  const rootDir = process.cwd();

  const result = stagedOnly ? runStagedSecretsAudit(rootDir) : runHygieneAudit(rootDir);
  if (result.skipped) {
    console.log("Skipping secret scan (not a git repository).");
    return;
  }

  if (result.forbiddenFiles.length > 0 || result.secretFindings.length > 0) {
    const scopeLabel = stagedOnly ? "Staged pre-commit secret & artifact scan" : "Repository secret & artifact scan";
    console.error(`\x1b[31m✖ ${scopeLabel} failed:\x1b[0m`);
    for (const item of result.forbiddenFiles) {
      console.error(`  - [forbidden-file] ${item.reason}`);
    }
    for (const finding of result.secretFindings) {
      console.error(
        `  - [${finding.ruleId}] ${finding.file}:${finding.line} — ${finding.description} (${finding.preview})`
      );
    }
    console.error(
      "\x1b[33mFix: Unstage/remove forbidden files or plaintext credentials. Use `wrangler secret put` or gitignored `server/.dev.vars` / `.env` for secrets.\x1b[0m"
    );
    process.exit(1);
  }

  const label = stagedOnly ? "staged" : "tracked/staged";
  console.log(
    `\x1b[32m✓ Secret & artifact scan passed: ${result.scannedFiles} ${label} file(s) checked (0 forbidden artifacts, 0 secret patterns).\x1b[0m`
  );
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
