// server/tests/backup-scripts.test.js
// Offline, deterministic unit tests for scripts/backup-sqlite.mjs and scripts/backup-kv.mjs.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { SqliteStorageAdapter } from "../src/storage/sqlite.js";
import { backupSqlite } from "../../scripts/backup-sqlite.mjs";
import {
  buildWranglerGetArgs,
  buildWranglerListArgs,
  exportKvNamespace,
  parseArgs as parseKvArgs
} from "../../scripts/backup-kv.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const BACKUP_SQLITE_SCRIPT = path.join(REPO_ROOT, "scripts", "backup-sqlite.mjs");

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("backup-sqlite.mjs: creates valid WAL-mode SQLite snapshot via CLI that passes PRAGMA integrity_check", async () => {
  const tmpDir = createTempDir("nws-backup-sqlite-");
  const sourcePath = path.join(tmpDir, "region_alerts.db");
  const outputPath = path.join(tmpDir, "snapshots", "nightly_backup.db");

  let liveDb;
  let restoredDb;
  try {
    // Seed a live WAL-mode database using SqliteStorageAdapter
    liveDb = new DatabaseSync(sourcePath);
    const storage = new SqliteStorageAdapter(liveDb);
    await storage.put("SYSTEM_CONFIG", JSON.stringify({ nws: { bufferMiles: 10 } }));
    await storage.put("FACILITY_REGISTRY", JSON.stringify([{ id: "FAC-100", name: "Test Site" }]));
    await storage.put("USERS_REGISTRY", JSON.stringify(["uid-1"]));

    // Run scripts/backup-sqlite.mjs while liveDb is still open (online hot snapshot)
    const run = spawnSync(process.execPath, [BACKUP_SQLITE_SCRIPT, outputPath], {
      cwd: REPO_ROOT,
      env: { ...process.env, SQLITE_PATH: sourcePath },
      encoding: "utf8"
    });

    assert.equal(run.status, 0, `Expected exit 0, got ${run.status}\nstdout: ${run.stdout}\nstderr: ${run.stderr}`);
    assert.match(run.stdout, /integrity=ok/);
    assert.ok(fs.existsSync(outputPath), "Snapshot file should exist");

    // Verify snapshot integrity and contents independently
    restoredDb = new DatabaseSync(outputPath, { readOnly: true });
    const integrityRow = restoredDb.prepare("PRAGMA integrity_check;").get();
    assert.equal(integrityRow.integrity_check, "ok");

    const rows = restoredDb.prepare("SELECT key, value FROM kv_store ORDER BY key;").all();
    assert.deepEqual(
      rows.map((r) => r.key),
      ["FACILITY_REGISTRY", "SYSTEM_CONFIG", "USERS_REGISTRY"]
    );
    assert.deepEqual(JSON.parse(rows[0].value), [{ id: "FAC-100", name: "Test Site" }]);
    assert.deepEqual(JSON.parse(rows[1].value), { nws: { bufferMiles: 10 } });
    assert.deepEqual(JSON.parse(rows[2].value), ["uid-1"]);
  } finally {
    if (restoredDb) restoredDb.close();
    if (liveDb) liveDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("backup-sqlite.mjs: atomically overwrites an existing snapshot file without error", async () => {
  const tmpDir = createTempDir("nws-backup-sqlite-overwrite-");
  const sourcePath = path.join(tmpDir, "region_alerts.db");
  const outputPath = path.join(tmpDir, "nightly_backup.db");

  let liveDb;
  let verifyDb;
  try {
    liveDb = new DatabaseSync(sourcePath);
    const storage = new SqliteStorageAdapter(liveDb);
    await storage.put("GROUPS", JSON.stringify([{ id: "grp_1", name: "V1" }]));

    const first = backupSqlite({ sourcePath, outputPath });
    assert.equal(first.integrity, "ok");
    assert.ok(first.bytes > 0);

    // Update live database and overwrite the same destination file
    await storage.put("GROUPS", JSON.stringify([{ id: "grp_1", name: "V2" }]));
    const second = backupSqlite({ sourcePath, outputPath });
    assert.equal(second.integrity, "ok");

    verifyDb = new DatabaseSync(outputPath, { readOnly: true });
    const row = verifyDb.prepare("SELECT value FROM kv_store WHERE key = ?;").get("GROUPS");
    assert.deepEqual(JSON.parse(row.value), [{ id: "grp_1", name: "V2" }]);
  } finally {
    if (verifyDb) verifyDb.close();
    if (liveDb) liveDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("backup-sqlite.mjs: exits non-zero when source SQLite database does not exist", () => {
  const tmpDir = createTempDir("nws-backup-sqlite-missing-");
  try {
    const missingSource = path.join(tmpDir, "does_not_exist.db");
    const outputPath = path.join(tmpDir, "out.db");
    const run = spawnSync(process.execPath, [BACKUP_SQLITE_SCRIPT, "--source", missingSource, "--out", outputPath], {
      cwd: REPO_ROOT,
      encoding: "utf8"
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Source SQLite database not found/);
    assert.equal(fs.existsSync(outputPath), false);
    assert.equal(fs.existsSync(missingSource), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("backup-kv.mjs: invokes Wrangler v4 kv key list and kv key get and writes JSON bundle", () => {
  const tmpDir = createTempDir("nws-backup-kv-");
  const outputPath = path.join(tmpDir, "kv_backup.json");
  const invocations = [];

  const mockValues = {
    SYSTEM_CONFIG: JSON.stringify({ nws: { bufferMiles: 5 } }),
    USERS_REGISTRY: JSON.stringify(["u1", "u2"]),
    "USER:u1": JSON.stringify({ uid: "u1", role: "admin" })
  };

  const mockRunner = (args, cwd) => {
    invocations.push({ args, cwd });
    if (args[0] === "wrangler" && args[1] === "kv" && args[2] === "key" && args[3] === "list") {
      return JSON.stringify([
        { name: "SYSTEM_CONFIG" },
        { name: "USERS_REGISTRY", metadata: { version: 1 } },
        { name: "USER:u1", expiration: 1893456000 }
      ]);
    }
    if (args[0] === "wrangler" && args[1] === "kv" && args[2] === "key" && args[3] === "get") {
      const keyName = args[4];
      return mockValues[keyName];
    }
    throw new Error(`Unexpected wrangler args: ${args.join(" ")}`);
  };

  try {
    assert.deepEqual(buildWranglerListArgs({ binding: "HAZARD_KV", remote: true }), [
      "wrangler",
      "kv",
      "key",
      "list",
      "--binding=HAZARD_KV",
      "--remote"
    ]);
    assert.deepEqual(buildWranglerGetArgs("USER:u1", { binding: "HAZARD_KV", remote: true }), [
      "wrangler",
      "kv",
      "key",
      "get",
      "USER:u1",
      "--binding=HAZARD_KV",
      "--remote",
      "--text"
    ]);

    const { bundle } = exportKvNamespace({
      binding: "HAZARD_KV",
      remote: true,
      outputPath,
      wranglerCwd: path.join(REPO_ROOT, "server"),
      runWrangler: mockRunner
    });

    assert.equal(invocations.length, 4);
    for (const call of invocations) {
      assert.equal(call.args.join(" ").includes("kv:key"), false, "Must use Wrangler v4 space-separated syntax");
    }

    assert.equal(bundle.keyCount, 3);
    assert.equal(bundle.binding, "HAZARD_KV");
    assert.equal(bundle.remote, true);

    const diskBundle = JSON.parse(fs.readFileSync(outputPath, "utf8"));
    assert.equal(diskBundle.keyCount, 3);
    assert.deepEqual(
      diskBundle.entries.map((e) => e.name),
      ["SYSTEM_CONFIG", "USERS_REGISTRY", "USER:u1"]
    );
    assert.equal(diskBundle.entries[0].value, mockValues.SYSTEM_CONFIG);
    assert.deepEqual(diskBundle.entries[1].metadata, { version: 1 });
    assert.equal(diskBundle.entries[2].expiration, 1893456000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("backup-sqlite.mjs: enforces 0o600 permissions on new and overwritten snapshots on POSIX", async () => {
  if (process.platform === "win32") return;

  const tmpDir = createTempDir("nws-backup-sqlite-perms-");
  const sourcePath = path.join(tmpDir, "region_alerts.db");
  const outputPath = path.join(tmpDir, "restricted_backup.db");

  let liveDb;
  try {
    liveDb = new DatabaseSync(sourcePath);
    const storage = new SqliteStorageAdapter(liveDb);
    await storage.put("SYSTEM_CONFIG", JSON.stringify({ ok: true }));

    // New snapshot file should be owner-only (0o600)
    backupSqlite({ sourcePath, outputPath });
    assert.equal(fs.statSync(outputPath).mode & 0o777, 0o600);

    // Widen existing file permissions and verify overwrite tightens back to 0o600
    fs.chmodSync(outputPath, 0o644);
    assert.equal(fs.statSync(outputPath).mode & 0o777, 0o644);

    backupSqlite({ sourcePath, outputPath });
    assert.equal(fs.statSync(outputPath).mode & 0o777, 0o600);
  } finally {
    if (liveDb) liveDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("backup-kv.mjs: enforces 0o600 permissions on new and overwritten exports on POSIX", () => {
  if (process.platform === "win32") return;

  const tmpDir = createTempDir("nws-backup-kv-perms-");
  const outputPath = path.join(tmpDir, "kv_backup.json");

  const mockRunner = (args) => {
    if (args[3] === "list") return JSON.stringify([{ name: "SYSTEM_CONFIG" }]);
    if (args[3] === "get") return JSON.stringify({ secret: true });
    throw new Error(`Unexpected wrangler args: ${args.join(" ")}`);
  };

  try {
    // New export file should be owner-only (0o600)
    exportKvNamespace({ outputPath, runWrangler: mockRunner });
    assert.equal(fs.statSync(outputPath).mode & 0o777, 0o600);

    // Widen existing file permissions and verify overwrite tightens back to 0o600
    fs.chmodSync(outputPath, 0o644);
    assert.equal(fs.statSync(outputPath).mode & 0o777, 0o644);

    exportKvNamespace({ outputPath, runWrangler: mockRunner });
    assert.equal(fs.statSync(outputPath).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("backup-kv.mjs: parseArgs defaults outputPath to data/backups/ and preserves explicit overrides", () => {
  const fakeCwd = path.resolve(os.tmpdir(), "farwarn-kv-parse-args");

  const defaultOpts = parseKvArgs([], fakeCwd);
  assert.equal(path.dirname(defaultOpts.outputPath), path.resolve(fakeCwd, "data", "backups"));
  assert.match(path.basename(defaultOpts.outputPath), /^kv_backup_\d{8}_\d{6}\.json$/);

  const shortFlagOpts = parseKvArgs(["-o", "custom/short.json"], fakeCwd);
  assert.equal(shortFlagOpts.outputPath, path.resolve(fakeCwd, "custom/short.json"));

  const outEqualsOpts = parseKvArgs(["--out=custom/out.json"], fakeCwd);
  assert.equal(outEqualsOpts.outputPath, path.resolve(fakeCwd, "custom/out.json"));

  const outputFlagOpts = parseKvArgs(["--output", "custom/output.json"], fakeCwd);
  assert.equal(outputFlagOpts.outputPath, path.resolve(fakeCwd, "custom/output.json"));

  const positionalOpts = parseKvArgs(["custom/positional.json"], fakeCwd);
  assert.equal(positionalOpts.outputPath, path.resolve(fakeCwd, "custom/positional.json"));
});
