#!/usr/bin/env node
// scripts/backup-sqlite.mjs
// Zero-dependency Node 26 online SQLite backup script using native node:sqlite
// DatabaseSync and VACUUM INTO. Safe to run inside the node:26-alpine Docker
// runtime container or directly on a standalone host without installing sqlite3.

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

export function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    [date.getUTCFullYear(), pad(date.getUTCMonth() + 1), pad(date.getUTCDate())].join("") +
    "_" +
    [pad(date.getUTCHours()), pad(date.getUTCMinutes()), pad(date.getUTCSeconds())].join("")
  );
}

export function resolveDefaultSourcePath(env = process.env, cwd = process.cwd()) {
  if (env.SQLITE_PATH) {
    return path.resolve(cwd, env.SQLITE_PATH);
  }
  const dataDir = env.DATA_DIR ? path.resolve(cwd, env.DATA_DIR) : path.join(cwd, "data");
  return path.join(dataDir, "region_alerts.db");
}

export function parseArgs(argv = process.argv.slice(2), env = process.env, cwd = process.cwd()) {
  const opts = {
    sourcePath: resolveDefaultSourcePath(env, cwd),
    outputPath: null,
    verifyIntegrity: true,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "-s" || arg === "--source" || arg === "--db") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.sourcePath = path.resolve(cwd, next);
    } else if (arg.startsWith("--source=") || arg.startsWith("--db=")) {
      opts.sourcePath = path.resolve(cwd, arg.slice(arg.indexOf("=") + 1));
    } else if (arg === "-o" || arg === "--out" || arg === "--output") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.outputPath = path.resolve(cwd, next);
    } else if (arg.startsWith("--out=") || arg.startsWith("--output=")) {
      opts.outputPath = path.resolve(cwd, arg.slice(arg.indexOf("=") + 1));
    } else if (arg === "--no-verify") {
      opts.verifyIntegrity = false;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!opts.outputPath) {
      opts.outputPath = path.resolve(cwd, arg);
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  if (!opts.outputPath) {
    opts.outputPath = path.join(path.dirname(opts.sourcePath), `backup_${formatTimestamp()}.db`);
  }

  return opts;
}

export function backupSqlite({ sourcePath = resolveDefaultSourcePath(), outputPath, verifyIntegrity = true } = {}) {
  const resolvedSource = path.resolve(sourcePath);
  const resolvedOutput = path.resolve(
    outputPath || path.join(path.dirname(resolvedSource), `backup_${formatTimestamp()}.db`)
  );

  if (!fs.existsSync(resolvedSource)) {
    throw new Error(`Source SQLite database not found: ${resolvedSource}`);
  }

  if (resolvedSource === resolvedOutput) {
    throw new Error("Output backup path must differ from source SQLite database path.");
  }

  const outputDir = path.dirname(resolvedOutput);
  fs.mkdirSync(outputDir, { recursive: true });

  // VACUUM INTO fails if the target file already exists; snapshot to a temp
  // file in the same directory, verify integrity, then atomically rename.
  const tmpPath = path.join(outputDir, `.${path.basename(resolvedOutput)}.tmp-${process.pid}-${Date.now()}`);
  const escapedTmpPath = tmpPath.replace(/'/g, "''");

  let srcDb;
  let verifyDb;
  try {
    srcDb = new DatabaseSync(resolvedSource);
    srcDb.exec("PRAGMA busy_timeout = 5000;");
    srcDb.exec(`VACUUM INTO '${escapedTmpPath}';`);
    srcDb.close();
    srcDb = null;

    if (process.platform !== "win32") {
      try {
        fs.chmodSync(tmpPath, 0o600);
      } catch {
        /* ignore on filesystems without POSIX mode support */
      }
    }

    let integrity = "skipped";
    if (verifyIntegrity) {
      verifyDb = new DatabaseSync(tmpPath, { readOnly: true });
      const row = verifyDb.prepare("PRAGMA integrity_check;").get();
      verifyDb.close();
      verifyDb = null;

      integrity = row?.integrity_check ?? Object.values(row || {})[0] ?? "unknown";
      if (integrity !== "ok") {
        throw new Error(`SQLite snapshot failed PRAGMA integrity_check: ${integrity}`);
      }
    }

    fs.renameSync(tmpPath, resolvedOutput);
    const stat = fs.statSync(resolvedOutput);
    return {
      sourcePath: resolvedSource,
      outputPath: resolvedOutput,
      bytes: stat.size,
      integrity
    };
  } catch (err) {
    if (verifyDb) {
      try {
        verifyDb.close();
      } catch {
        /* ignore */
      }
    }
    if (srcDb) {
      try {
        srcDb.close();
      } catch {
        /* ignore */
      }
    }
    if (fs.existsSync(tmpPath)) {
      try {
        fs.rmSync(tmpPath, { force: true });
      } catch {
        /* ignore */
      }
    }
    throw err;
  }
}

function printUsage() {
  console.log(`Usage: node scripts/backup-sqlite.mjs [output_path] [options]

Creates a consistent, online SQLite snapshot using Node 26 native node:sqlite
(DatabaseSync + VACUUM INTO) and verifies it with PRAGMA integrity_check.

Options:
  -s, --source <path>   Source SQLite DB path (default: $SQLITE_PATH or <DATA_DIR>/region_alerts.db)
  -o, --out <path>      Destination snapshot file (default: <source_dir>/backup_<UTC_TIMESTAMP>.db)
      --no-verify       Skip PRAGMA integrity_check on the snapshot
  -h, --help            Show this help message
`);
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isMainModule()) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    const result = backupSqlite(opts);
    console.log(
      `[BACKUP] SQLite snapshot created: ${result.outputPath} (${result.bytes} bytes, integrity=${result.integrity})`
    );
  } catch (err) {
    console.error(`[BACKUP] SQLite backup failed: ${err.message}`);
    process.exit(1);
  }
}
