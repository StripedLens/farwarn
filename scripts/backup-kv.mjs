#!/usr/bin/env node
// scripts/backup-kv.mjs
// Cloudflare KV backup script using Wrangler v4 space-separated commands
// (`wrangler kv key list` and `wrangler kv key get`) to export both keys and
// values from HAZARD_KV into a single JSON bundle.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SERVER_DIR = path.resolve(__dirname, "..", "server");

export function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    [date.getUTCFullYear(), pad(date.getUTCMonth() + 1), pad(date.getUTCDate())].join("") +
    "_" +
    [pad(date.getUTCHours()), pad(date.getUTCMinutes()), pad(date.getUTCSeconds())].join("")
  );
}

export function parseArgs(argv = process.argv.slice(2), cwd = process.cwd()) {
  const opts = {
    binding: "HAZARD_KV",
    namespaceId: null,
    env: null,
    prefix: null,
    remote: true,
    outputPath: null,
    wranglerCwd: DEFAULT_SERVER_DIR,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "-b" || arg === "--binding") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.binding = next;
    } else if (arg.startsWith("--binding=")) {
      opts.binding = arg.slice("--binding=".length);
    } else if (arg === "--namespace-id") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.namespaceId = next;
    } else if (arg.startsWith("--namespace-id=")) {
      opts.namespaceId = arg.slice("--namespace-id=".length);
    } else if (arg === "--env") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.env = next;
    } else if (arg.startsWith("--env=")) {
      opts.env = arg.slice("--env=".length);
    } else if (arg === "--prefix") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.prefix = next;
    } else if (arg.startsWith("--prefix=")) {
      opts.prefix = arg.slice("--prefix=".length);
    } else if (arg === "--remote") {
      opts.remote = true;
    } else if (arg === "--local") {
      opts.remote = false;
    } else if (arg === "--cwd") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.wranglerCwd = path.resolve(cwd, next);
    } else if (arg.startsWith("--cwd=")) {
      opts.wranglerCwd = path.resolve(cwd, arg.slice("--cwd=".length));
    } else if (arg === "-o" || arg === "--out" || arg === "--output") {
      const next = argv[++i];
      if (!next) throw new Error(`Missing value for ${arg}`);
      opts.outputPath = path.resolve(cwd, next);
    } else if (arg.startsWith("--out=") || arg.startsWith("--output=")) {
      opts.outputPath = path.resolve(cwd, arg.slice(arg.indexOf("=") + 1));
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!opts.outputPath) {
      opts.outputPath = path.resolve(cwd, arg);
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  if (!opts.outputPath) {
    opts.outputPath = path.resolve(cwd, "data", "backups", `kv_backup_${formatTimestamp()}.json`);
  }

  return opts;
}

function appendTargetArgs(args, { binding, namespaceId, env, remote }) {
  if (namespaceId) {
    args.push(`--namespace-id=${namespaceId}`);
  } else {
    args.push(`--binding=${binding || "HAZARD_KV"}`);
  }
  if (env) {
    args.push(`--env=${env}`);
  }
  args.push(remote ? "--remote" : "--local");
  return args;
}

export function buildWranglerListArgs({
  binding = "HAZARD_KV",
  namespaceId = null,
  env = null,
  prefix = null,
  remote = true
} = {}) {
  const args = ["wrangler", "kv", "key", "list"];
  appendTargetArgs(args, { binding, namespaceId, env, remote });
  if (prefix) {
    args.push(`--prefix=${prefix}`);
  }
  return args;
}

export function buildWranglerGetArgs(
  keyName,
  { binding = "HAZARD_KV", namespaceId = null, env = null, remote = true } = {}
) {
  const args = ["wrangler", "kv", "key", "get", keyName];
  appendTargetArgs(args, { binding, namespaceId, env, remote });
  args.push("--text");
  return args;
}

function defaultRunWrangler(args, cwd) {
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  return execFileSync(npxBin, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024
  });
}

export function exportKvNamespace({
  binding = "HAZARD_KV",
  namespaceId = null,
  env = null,
  prefix = null,
  remote = true,
  outputPath,
  wranglerCwd = DEFAULT_SERVER_DIR,
  runWrangler = defaultRunWrangler
} = {}) {
  const listArgs = buildWranglerListArgs({ binding, namespaceId, env, prefix, remote });
  const rawList = runWrangler(listArgs, wranglerCwd);

  let listedKeys;
  try {
    listedKeys = JSON.parse(rawList);
  } catch (err) {
    throw new Error(`Failed to parse JSON output from wrangler kv key list: ${err.message}`);
  }

  if (!Array.isArray(listedKeys)) {
    throw new Error("Expected JSON array from wrangler kv key list.");
  }

  const entries = [];
  for (const item of listedKeys) {
    const keyName = typeof item === "string" ? item : item?.name;
    if (!keyName) continue;

    const getArgs = buildWranglerGetArgs(keyName, { binding, namespaceId, env, remote });
    const value = runWrangler(getArgs, wranglerCwd);

    const entry = { name: keyName, value };
    if (item && typeof item === "object") {
      if (item.expiration !== undefined) entry.expiration = item.expiration;
      if (item.metadata !== undefined) entry.metadata = item.metadata;
    }
    entries.push(entry);
  }

  const bundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    binding: namespaceId ? null : binding,
    namespaceId: namespaceId || null,
    remote,
    keyCount: entries.length,
    entries
  };

  const resolvedOutput = outputPath ? path.resolve(outputPath) : null;
  if (resolvedOutput) {
    fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
    const serialized = `${JSON.stringify(bundle, null, 2)}\n`;
    try {
      fs.writeFileSync(resolvedOutput, serialized, { encoding: "utf8", mode: 0o600 });
    } catch {
      fs.writeFileSync(resolvedOutput, serialized, "utf8");
    }
    if (process.platform !== "win32") {
      try {
        fs.chmodSync(resolvedOutput, 0o600);
      } catch {
        /* ignore on filesystems without POSIX mode support */
      }
    }
  }

  return {
    outputPath: resolvedOutput,
    bundle
  };
}

function printUsage() {
  console.log(`Usage: node scripts/backup-kv.mjs [output_path] [options]

Exports all keys and values from a Cloudflare KV namespace into a single JSON
bundle using Wrangler v4 commands (wrangler kv key list + wrangler kv key get).

Options:
  -b, --binding <name>        KV binding name from wrangler.toml (default: HAZARD_KV)
      --namespace-id <id>     KV namespace ID (overrides --binding)
      --env <name>            Wrangler environment name
      --prefix <prefix>       Only export keys matching prefix
      --remote                Read from remote Cloudflare KV (default)
      --local                 Read from local Wrangler preview KV
      --cwd <dir>             Directory containing wrangler.toml (default: server/)
  -o, --out <path>            Destination JSON bundle (default: ./data/backups/kv_backup_<UTC_TIMESTAMP>.json)
  -h, --help                  Show this help message
`);
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === __filename;
}

if (isMainModule()) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    const { outputPath, bundle } = exportKvNamespace(opts);
    console.log(`[BACKUP] Cloudflare KV bundle written: ${outputPath} (${bundle.keyCount} keys exported)`);
  } catch (err) {
    console.error(`[BACKUP] Cloudflare KV backup failed: ${err.message}`);
    process.exit(1);
  }
}
