#!/usr/bin/env node
// scripts/run-tests.mjs
// Shared cross-platform test discovery runner for Node's native test runner.
// Recursively discovers *.test.js files (or *.bench.js with --benchmarks) from
// target directories (defaulting to server/tests and web/tests) and invokes
// `node --test`.

import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { listFiles } from "./audit-utils.mjs";

const DEFAULT_TEST_DIRS = ["server/tests", "web/tests"];
const TEST_FILE_SUFFIX = ".test.js";
const BENCH_FILE_SUFFIX = ".bench.js";

const VALUE_TAKING_FLAGS = new Set([
  "--test-name-pattern",
  "--test-skip-pattern",
  "--test-reporter",
  "--test-reporter-destination",
  "--test-concurrency",
  "--test-shard",
  "--test-timeout"
]);

/**
 * Splits CLI arguments into runner mode flags, pass-through `node --test` flags,
 * and target directories.
 *
 * @param {string[]} argv - CLI arguments (excluding node and script path).
 * @returns {{ benchmarks: boolean, passThroughFlags: string[], targetDirs: string[] }}
 */
export function parseArgs(argv) {
  let benchmarks = false;
  const passThroughFlags = [];
  const targetDirs = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--benchmarks") {
      benchmarks = true;
      continue;
    }
    if (arg.startsWith("-")) {
      passThroughFlags.push(arg);
      if (VALUE_TAKING_FLAGS.has(arg) && i + 1 < argv.length) {
        passThroughFlags.push(argv[i + 1]);
        i += 1;
      }
    } else {
      targetDirs.push(arg);
    }
  }

  return { benchmarks, passThroughFlags, targetDirs };
}

/**
 * Returns true if the caller explicitly specified `--test-concurrency`.
 *
 * @param {string[]} passThroughFlags - Flags destined for `node --test`.
 * @returns {boolean}
 */
export function hasConcurrencyFlag(passThroughFlags) {
  return passThroughFlags.some((flag) => flag === "--test-concurrency" || flag.startsWith("--test-concurrency="));
}

/**
 * Builds the final argument vector passed to `node`.
 * In `--benchmarks` mode, defaults to `--test-concurrency=1` unless the caller
 * explicitly passed a concurrency flag.
 *
 * @param {{ benchmarks?: boolean, passThroughFlags?: string[], discoveredFiles: string[] }} options
 * @returns {string[]}
 */
export function buildNodeTestArgs({ benchmarks = false, passThroughFlags = [], discoveredFiles = [] }) {
  const flags = [...passThroughFlags];
  if (benchmarks && !hasConcurrencyFlag(flags)) {
    flags.unshift("--test-concurrency=1");
  }
  return ["--test", ...flags, ...discoveredFiles];
}

/**
 * Recursively discovers sorted, deduplicated test or benchmark files under `targetDirs`.
 *
 * @param {string[]} targetDirs - Directory paths relative to `cwd` (or absolute).
 * @param {string} [cwd=process.cwd()] - Base working directory.
 * @param {{ suffix?: string }} [options] - Optional file suffix filter (defaults to `.test.js`).
 * @returns {string[]} Sorted list of discovered file paths.
 */
export function discoverTestFiles(targetDirs, cwd = process.cwd(), { suffix = TEST_FILE_SUFFIX } = {}) {
  const dirs = targetDirs.length > 0 ? targetDirs : DEFAULT_TEST_DIRS;
  const discovered = new Set();

  for (const dir of dirs) {
    const resolvedDir = path.resolve(cwd, dir);
    for (const file of listFiles(resolvedDir, [suffix])) {
      const relativePath = path.relative(cwd, file);
      const displayPath =
        relativePath && !relativePath.startsWith("..") && !path.isAbsolute(relativePath) ? relativePath : file;
      discovered.add(displayPath);
    }
  }

  return [...discovered].sort();
}

function main() {
  const cwd = process.cwd();
  const { benchmarks, passThroughFlags, targetDirs } = parseArgs(process.argv.slice(2));
  const suffix = benchmarks ? BENCH_FILE_SUFFIX : TEST_FILE_SUFFIX;
  const effectiveDirs = targetDirs.length > 0 ? targetDirs : DEFAULT_TEST_DIRS;
  const discoveredFiles = discoverTestFiles(effectiveDirs, cwd, { suffix });

  if (discoveredFiles.length === 0) {
    console.error(
      `No *${suffix} files found in target director${effectiveDirs.length === 1 ? "y" : "ies"}: ${effectiveDirs.join(", ")}`
    );
    process.exit(1);
  }

  const nodeArgs = buildNodeTestArgs({
    benchmarks,
    passThroughFlags,
    discoveredFiles
  });

  const result = spawnSync(process.execPath, nodeArgs, {
    cwd,
    stdio: "inherit"
  });

  if (result.error) {
    console.error(`Failed to execute node --test: ${result.error.message}`);
    process.exit(1);
  }

  if (result.signal) {
    console.error(`Failed to execute node --test: terminated by signal ${result.signal}`);
    process.exit(1);
  }

  process.exit(result.status ?? 1);
}

const isDirectExecution = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main();
}
