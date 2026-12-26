#!/usr/bin/env node
// scripts/audit-workflow-timeouts.mjs
// Zero-dependency static audit that enforces explicit job-level `timeout-minutes`
// (positive integer <= MAX_TIMEOUT_MINUTES) on every job across `.github/workflows/*.yml`.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles } from "./audit-utils.mjs";

export const MAX_TIMEOUT_MINUTES = 60;

const BLOCK_SCALAR_REGEX = /^[^#\n]*:\s*[|>][+-]?\d*(?:\s+#.*)?$|^[^#\n]*:\s*[|>]\d*[+-]?(?:\s+#.*)?$/;
const JOB_KEY_REGEX = /^([A-Za-z0-9_-]+)\s*:(?:\s*#.*)?$/;
const TIMEOUT_KEY_REGEX = /^timeout-minutes\s*:\s*(.*)$/;

function leadingSpaces(line) {
  let count = 0;
  while (count < line.length && line[count] === " ") {
    count += 1;
  }
  return count;
}

function stripInlineComment(value) {
  return String(value || "")
    .replace(/\s+#.*$/, "")
    .trim();
}

/**
 * Parses top-level `jobs:` entries and their job-level `timeout-minutes` values
 * from a GitHub Actions workflow YAML string without external dependencies.
 *
 * @param {string} content
 * @returns {Array<{ name: string, line: number, timeoutMinutes: number | null, timeoutLine: number | null, rawTimeout: string | null }>}
 */
export function parseWorkflowJobs(content) {
  const lines = String(content || "").split(/\r?\n/);
  const jobs = [];

  let inJobs = false;
  let jobIndent = null;
  let propIndent = null;
  let currentJob = null;
  let blockScalarIndent = null;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    // Blank lines do not terminate block scalars or sections
    if (!trimmed) {
      continue;
    }

    const indent = leadingSpaces(rawLine);

    // Skip block scalar contents (e.g., `run: |`, `script: |`, `if: >-`)
    if (blockScalarIndent !== null) {
      if (indent > blockScalarIndent) {
        continue;
      }
      blockScalarIndent = null;
    }

    // Pure comment lines outside block scalars
    if (trimmed.startsWith("#")) {
      continue;
    }

    // Detect top-level sections (indent 0)
    if (indent === 0) {
      if (/^jobs\s*:(?:\s*#.*)?$/.test(trimmed)) {
        inJobs = true;
        jobIndent = null;
        propIndent = null;
        currentJob = null;
      } else {
        inJobs = false;
        currentJob = null;
      }

      if (BLOCK_SCALAR_REGEX.test(trimmed)) {
        blockScalarIndent = indent;
      }
      continue;
    }

    if (!inJobs) {
      if (BLOCK_SCALAR_REGEX.test(trimmed)) {
        blockScalarIndent = indent;
      }
      continue;
    }

    // Inside `jobs:`: establish the job-key indentation from the first child mapping key
    if (jobIndent === null) {
      jobIndent = indent;
    }

    if (indent === jobIndent) {
      const jobMatch = trimmed.match(JOB_KEY_REGEX);
      if (jobMatch) {
        currentJob = {
          name: jobMatch[1],
          line: idx + 1,
          timeoutMinutes: null,
          timeoutLine: null,
          rawTimeout: null
        };
        jobs.push(currentJob);
        propIndent = null;
      } else {
        currentJob = null;
      }

      if (BLOCK_SCALAR_REGEX.test(trimmed)) {
        blockScalarIndent = indent;
      }
      continue;
    }

    if (currentJob && indent > jobIndent) {
      if (propIndent === null) {
        propIndent = indent;
      }

      if (indent === propIndent) {
        const timeoutMatch = trimmed.match(TIMEOUT_KEY_REGEX);
        if (timeoutMatch) {
          const cleaned = stripInlineComment(timeoutMatch[1]);
          currentJob.rawTimeout = cleaned;
          currentJob.timeoutLine = idx + 1;
          currentJob.timeoutMinutes = /^[1-9]\d*$/.test(cleaned) ? Number.parseInt(cleaned, 10) : Number.NaN;
        }
      }
    }

    if (BLOCK_SCALAR_REGEX.test(trimmed)) {
      blockScalarIndent = indent;
    }
  }

  return jobs;
}

/**
 * Audits all workflow files in `.github/workflows/` to verify every job defines an
 * explicit positive integer `timeout-minutes` <= `maxTimeoutMinutes`.
 *
 * @param {string} [rootDir=process.cwd()]
 * @param {{ maxTimeoutMinutes?: number }} [options]
 * @returns {{ ok: boolean, scannedFiles: number, totalJobs: number, violations: Array<{ file: string, line: number, job: string | null, reason: string }> }}
 */
export function auditWorkflowTimeouts(rootDir = process.cwd(), options = {}) {
  const maxTimeoutMinutes = options.maxTimeoutMinutes ?? MAX_TIMEOUT_MINUTES;
  const workflowsDir = path.join(rootDir, ".github", "workflows");
  const workflowFiles = listFiles(workflowsDir, [".yml", ".yaml"]);
  const violations = [];
  let totalJobs = 0;

  for (const absPath of workflowFiles) {
    const relPath = path.relative(rootDir, absPath).replace(/\\/g, "/");
    const content = fs.readFileSync(absPath, "utf8");
    const jobs = parseWorkflowJobs(content);

    if (jobs.length === 0) {
      violations.push({
        file: relPath,
        line: 1,
        job: null,
        reason: "Workflow file defines no jobs under top-level `jobs:`."
      });
      continue;
    }

    for (const job of jobs) {
      totalJobs += 1;

      if (job.rawTimeout === null) {
        violations.push({
          file: relPath,
          line: job.line,
          job: job.name,
          reason: `Job "${job.name}" is missing explicit \`timeout-minutes\` (must be an integer between 1 and ${maxTimeoutMinutes}).`
        });
        continue;
      }

      if (!Number.isInteger(job.timeoutMinutes) || job.timeoutMinutes < 1) {
        violations.push({
          file: relPath,
          line: job.timeoutLine ?? job.line,
          job: job.name,
          reason: `Job "${job.name}" has invalid \`timeout-minutes: ${job.rawTimeout || "(empty)"}\` (must be a positive integer <= ${maxTimeoutMinutes}).`
        });
        continue;
      }

      if (job.timeoutMinutes > maxTimeoutMinutes) {
        violations.push({
          file: relPath,
          line: job.timeoutLine ?? job.line,
          job: job.name,
          reason: `Job "${job.name}" sets \`timeout-minutes: ${job.timeoutMinutes}\`, which exceeds the repository cap of ${maxTimeoutMinutes} minutes.`
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    scannedFiles: workflowFiles.length,
    totalJobs,
    violations
  };
}

function main() {
  const result = auditWorkflowTimeouts(process.cwd());
  if (!result.ok) {
    console.error("\x1b[31m✖ Workflow timeout audit failed:\x1b[0m");
    for (const v of result.violations) {
      console.error(`  - ${v.file}:${v.line} — ${v.reason}`);
    }
    process.exit(1);
  }
  console.log(
    `\x1b[32m✓ Workflow timeout audit passed: ${result.scannedFiles} workflow file(s), ${result.totalJobs} job(s) checked (all explicit <= ${MAX_TIMEOUT_MINUTES}m).\x1b[0m`
  );
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
