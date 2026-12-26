// scripts/audit-utils.mjs
// Shared file traversal utilities for frontend audit scripts.

import fs from "node:fs";
import path from "node:path";

/**
 * Recursively lists regular files under `dir` matching any of `extensions`,
 * returning sorted paths for deterministic output.
 *
 * @param {string} dir - Directory to traverse.
 * @param {string[]} [extensions=[]] - File extensions to include (e.g. [".js", ".html"]).
 * @returns {string[]} Sorted matching file paths.
 */
export function listFiles(dir, extensions = []) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const entries = fs.readdirSync(dir, { recursive: true, withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (extensions.length > 0 && !extensions.some((ext) => entry.name.endsWith(ext))) {
      continue;
    }
    const parent = entry.parentPath ?? entry.path ?? dir;
    files.push(path.join(parent, entry.name));
  }

  return files.sort();
}
