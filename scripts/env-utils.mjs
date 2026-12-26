// scripts/env-utils.mjs
// Shared .env file parsing and loading utilities for CLI scripts.

import fs from "node:fs";

const VALID_PRECEDENCE_MODES = new Set(["file-only", "file-over-env", "env-over-file"]);

/**
 * Parses `.env` file contents using first-`=` splitting.
 * Preserves `=` and `#` characters inside values and does not strip surrounding quotes.
 *
 * @param {string} content - Raw `.env` file text.
 * @returns {Record<string, string>} Parsed key-value pairs.
 */
export function parseEnvContent(content) {
  const result = {};
  if (!content) return result;

  for (const line of String(content).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;

    const key = trimmed.slice(0, idx).trim();
    if (!key) continue;

    const val = trimmed.slice(idx + 1).trim();
    result[key] = val;
  }

  return result;
}

/**
 * Loads and parses a `.env` file with caller-controlled precedence against a base environment.
 *
 * @param {string} envFilePath - Path to the `.env` file.
 * @param {object} [options]
 * @param {"file-only"|"file-over-env"|"env-over-file"} [options.precedence="file-only"]
 *   - `"file-only"`: returns only variables parsed from the `.env` file.
 *   - `"file-over-env"`: `.env` values override `baseEnv`.
 *   - `"env-over-file"`: `baseEnv` values override `.env`.
 * @param {Record<string, string|undefined>} [options.baseEnv=process.env] - Base environment object.
 * @returns {Record<string, string|undefined>} Merged environment variables.
 */
export function loadEnvFile(envFilePath, { precedence = "file-only", baseEnv = process.env } = {}) {
  if (!VALID_PRECEDENCE_MODES.has(precedence)) {
    throw new RangeError(
      `Invalid precedence mode "${precedence}". Expected one of: ${[...VALID_PRECEDENCE_MODES].join(", ")}`
    );
  }

  const fileEnv =
    envFilePath && fs.existsSync(envFilePath) ? parseEnvContent(fs.readFileSync(envFilePath, "utf-8")) : {};

  if (precedence === "file-only") {
    return fileEnv;
  }

  const envSource = baseEnv ?? {};

  if (precedence === "file-over-env") {
    return { ...envSource, ...fileEnv };
  }

  // precedence === "env-over-file"
  const merged = { ...fileEnv };
  for (const [key, val] of Object.entries(envSource)) {
    if (val !== undefined) {
      merged[key] = val;
    }
  }
  return merged;
}
