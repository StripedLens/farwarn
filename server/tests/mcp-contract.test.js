// server/tests/mcp-contract.test.js
// Offline, zero-dependency MCP server contract, stdio JSON-RPC 2.0, and doc-sync verification suite.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_API_TIMEOUT_MS,
  TOOLS,
  apiRequest,
  deriveFeedHealth,
  loadServerVersion,
  resolveApiTimeoutMs
} from "../../mcp/server.mjs";
import { checkEnvDocsDrift } from "../../scripts/check-config.mjs";
import worker from "../src/index.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const MCP_SERVER_PATH = path.join(REPO_ROOT, "mcp", "server.mjs");
const SERVER_INDEX_PATH = path.join(REPO_ROOT, "server", "src", "index.js");
const API_GUIDE_PATH = path.join(REPO_ROOT, "docs", "AI_AGENT_API_GUIDE.md");
const VERSION_JSON_PATH = path.join(REPO_ROOT, "version.json");

/**
 * Extracts the set of feed provider keys handled by GET /api/feeds/data/:provider in server/src/index.js.
 */
export function parseServerFeedProviders(serverSource) {
  const startIdx = serverSource.indexOf('path === "/api/feeds/data"');
  if (startIdx === -1) {
    throw new Error("Could not locate /api/feeds/data handler in server/src/index.js");
  }
  const endIdx = serverSource.indexOf('path === "/api/tornadoes/past"', startIdx);
  const block = endIdx === -1 ? serverSource.slice(startIdx) : serverSource.slice(startIdx, endIdx);

  const providers = new Set();
  const regex = /\bprovider\s*===\s*"([a-z0-9_-]+)"/g;
  for (let match = regex.exec(block); match !== null; match = regex.exec(block)) {
    providers.add(match[1]);
  }
  return [...providers].sort();
}

/**
 * Extracts documented MCP tools from the "### 2. Available MCP Tools" markdown table in docs/AI_AGENT_API_GUIDE.md.
 */
export function parseGuideMcpTools(guideSource) {
  const heading = "### 2. Available MCP Tools";
  const startIdx = guideSource.indexOf(heading);
  if (startIdx === -1) {
    throw new Error(`Missing "${heading}" section in docs/AI_AGENT_API_GUIDE.md`);
  }
  const rest = guideSource.slice(startIdx + heading.length);
  const nextSectionIdx = rest.search(/\n---|\n## /);
  const section = nextSectionIdx === -1 ? rest : rest.slice(0, nextSectionIdx);

  const rows = section
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|") && line.endsWith("|"));

  if (rows.length < 3) {
    return [];
  }

  return rows.slice(2).map((line) => {
    const [rawName = "", rawParams = "", rawPurpose = ""] = line
      .slice(1, -1)
      .split("|")
      .map((cell) => cell.trim());
    return {
      name: rawName.replace(/^`(.*)`$/, "$1").trim(),
      params: rawParams,
      purpose: rawPurpose
    };
  });
}

/**
 * Validates MCP tool schemas against server/src/index.js and docs/AI_AGENT_API_GUIDE.md.
 * Returns an array of mismatch error strings (empty means valid).
 */
export function validateMcpContract({ tools, serverSource, guideSource }) {
  const errors = [];

  // 1. Tool name parity between mcp/server.mjs and docs/AI_AGENT_API_GUIDE.md
  const toolNames = new Set(tools.map((t) => t.name));
  const guideTools = parseGuideMcpTools(guideSource);
  const guideToolNames = new Set(guideTools.map((t) => t.name));

  for (const name of toolNames) {
    if (!guideToolNames.has(name)) {
      errors.push(`MCP tool "${name}" in mcp/server.mjs is missing from docs/AI_AGENT_API_GUIDE.md`);
    }
  }
  for (const name of guideToolNames) {
    if (!toolNames.has(name)) {
      errors.push(`Documented MCP tool "${name}" in docs/AI_AGENT_API_GUIDE.md does not exist in mcp/server.mjs`);
    }
  }

  // 2. Feed provider enum parity between server/src/index.js and get_feed_diagnostics
  const serverProviders = parseServerFeedProviders(serverSource);
  const diagTool = tools.find((t) => t.name === "get_feed_diagnostics");
  if (!diagTool) {
    errors.push('Missing "get_feed_diagnostics" tool in mcp/server.mjs');
  } else {
    const mcpProviders = [...(diagTool.inputSchema?.properties?.provider?.enum || [])].sort();
    const serverSet = new Set(serverProviders);
    const mcpSet = new Set(mcpProviders);

    for (const p of serverProviders) {
      if (!mcpSet.has(p)) {
        errors.push(`Feed provider "${p}" handled by server/src/index.js is missing from get_feed_diagnostics enum`);
      }
    }
    for (const p of mcpProviders) {
      if (!serverSet.has(p)) {
        errors.push(`Feed provider "${p}" in get_feed_diagnostics enum is not handled by server/src/index.js`);
      }
    }
    if (diagTool.inputSchema?.properties?.live?.type !== "boolean") {
      errors.push('get_feed_diagnostics must expose an optional boolean "live" parameter');
    }
    const diagDesc = diagTool.description || "";
    if (!/rivers/i.test(diagDesc) || !/ndbc/i.test(diagDesc) || !/map-only/i.test(diagDesc)) {
      errors.push(
        `get_feed_diagnostics description must note map-only behavior for rivers and ndbc, got: "${diagDesc}"`
      );
    }
  }

  // 3. add_facilities schema contract
  const addFacTool = tools.find((t) => t.name === "add_facilities");
  if (!addFacTool) {
    errors.push('Missing "add_facilities" tool in mcp/server.mjs');
  } else {
    const facItems = addFacTool.inputSchema?.properties?.facilities?.items || {};
    const required = new Set(facItems.required || []);
    for (const reqField of ["id", "name", "lat", "lon"]) {
      if (!required.has(reqField)) {
        errors.push(`add_facilities facility schema must require "${reqField}"`);
      }
    }
    if (facItems.properties && "contactPhone" in facItems.properties) {
      errors.push('add_facilities schema must not advertise "contactPhone"');
    }
    if (/geocod(?:ed|ing)\s+and\s+monitored\s+automatically/i.test(addFacTool.description || "")) {
      errors.push("add_facilities description must not claim automatic server-side geocoding");
    }
  }

  // 4. get_past_tornadoes 72h default
  const tornadoesTool = tools.find((t) => t.name === "get_past_tornadoes");
  if (!tornadoesTool) {
    errors.push('Missing "get_past_tornadoes" tool in mcp/server.mjs');
  } else {
    const hoursDesc = tornadoesTool.inputSchema?.properties?.hours?.description || "";
    if (!hoursDesc.includes("72") || /default:\s*24\b/i.test(hoursDesc)) {
      errors.push(`get_past_tornadoes hours description must document 72-hour default, got: "${hoursDesc}"`);
    }
  }

  // 5. get_system_config stripped secrets wording
  const cfgTool = tools.find((t) => t.name === "get_system_config");
  if (!cfgTool) {
    errors.push('Missing "get_system_config" tool in mcp/server.mjs');
  } else {
    const cfgDesc = cfgTool.description || "";
    if (/secrets\s+masked/i.test(cfgDesc) || !/stripped/i.test(cfgDesc) || !/has\*/i.test(cfgDesc)) {
      errors.push(`get_system_config description must note stripped secrets with has* booleans, got: "${cfgDesc}"`);
    }
  }

  // 5b. update_system_config redacted response wording
  const updateCfgTool = tools.find((t) => t.name === "update_system_config");
  if (!updateCfgTool) {
    errors.push('Missing "update_system_config" tool in mcp/server.mjs');
  } else {
    const updateCfgDesc = updateCfgTool.description || "";
    if (!/redact|stripped/i.test(updateCfgDesc) || !/has\*/i.test(updateCfgDesc)) {
      errors.push(
        `update_system_config description must note redacted response with has* booleans, got: "${updateCfgDesc}"`
      );
    }
  }

  // 6. docs/AI_AGENT_API_GUIDE.md JSON snippet uses <path-to-repo>/mcp/server.mjs
  if (!guideSource.includes('"<path-to-repo>/mcp/server.mjs"')) {
    errors.push('docs/AI_AGENT_API_GUIDE.md MCP JSON snippet must use "<path-to-repo>/mcp/server.mjs"');
  }
  if (/^\s*"mcp\/server\.mjs"\s*$/m.test(guideSource)) {
    errors.push('docs/AI_AGENT_API_GUIDE.md MCP JSON snippet must not use bare relative "mcp/server.mjs"');
  }

  return errors;
}

/**
 * Starts a local mock HTTP server capturing all requests made by mcp/server.mjs.
 */
async function startMockApiServer(handler) {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString("utf8");
    let parsedBody = null;
    if (rawBody) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        parsedBody = rawBody;
      }
    }
    const record = {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: parsedBody
    };
    requests.push(record);
    const reply = handler(record);
    res.writeHead(reply.status || 200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(reply.body ?? {}));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

/**
 * Spawns mcp/server.mjs over stdio, sends JSON-RPC requests, and collects one JSON response per request.
 */
async function sendMcpRequests(messages, envOverrides = {}) {
  const child = spawn(process.execPath, [MCP_SERVER_PATH], {
    cwd: os.tmpdir(), // Run from outside repo root to verify cwd-independent version.json loading
    env: { ...process.env, ...envOverrides },
    stdio: ["pipe", "pipe", "pipe"]
  });

  const responses = [];
  let stderr = "";
  let buffer = "";

  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf8");
  });

  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(
        new Error(`Timed out waiting for MCP responses (got ${responses.length}/${messages.length}). stderr: ${stderr}`)
      );
    }, 5000);

    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (let newlineIdx = buffer.indexOf("\n"); newlineIdx !== -1; newlineIdx = buffer.indexOf("\n")) {
        const line = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        if (!line) continue;
        responses.push(JSON.parse(line));
        if (responses.length >= messages.length) {
          clearTimeout(timer);
          child.stdin.end();
          resolve(responses);
        }
      }
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on("exit", (code) => {
      if (responses.length < messages.length) {
        clearTimeout(timer);
        reject(new Error(`MCP server exited early with code ${code}. stderr: ${stderr}`));
      }
    });
  });

  for (const msg of messages) {
    child.stdin.write(`${JSON.stringify(msg)}\n`);
  }

  const result = await done;
  await new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", resolve);
  });
  return result;
}

test("MCP Contract: repository mcp/server.mjs, server/src/index.js, and docs/AI_AGENT_API_GUIDE.md are in sync", () => {
  const serverSource = fs.readFileSync(SERVER_INDEX_PATH, "utf8");
  const guideSource = fs.readFileSync(API_GUIDE_PATH, "utf8");

  const errors = validateMcpContract({
    tools: TOOLS,
    serverSource,
    guideSource
  });

  assert.deepEqual(errors, [], `MCP contract mismatches found:\n${errors.join("\n")}`);
  assert.equal(TOOLS.length, 12, `Expected 12 MCP tools, found ${TOOLS.length}`);
  assert.equal(parseServerFeedProviders(serverSource).length, 15, "Expected 15 feed providers in server/src/index.js");
});

test("MCP Stdio JSON-RPC 2.0: fails closed on startup when REGION_ALERTS_API_URL and APP_URL are both unset", async () => {
  const cleanEnv = { ...process.env };
  delete cleanEnv.REGION_ALERTS_API_URL;
  delete cleanEnv.APP_URL;

  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MCP_SERVER_PATH], {
      cwd: os.tmpdir(),
      env: cleanEnv,
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, stderr }));
    child.stdin.end();
  });

  assert.notEqual(result.code, 0, "Expected non-zero exit code when REGION_ALERTS_API_URL and APP_URL are unset");
  assert.match(result.stderr, /REGION_ALERTS_API_URL.*APP_URL/);
});

test("MCP Stdio JSON-RPC 2.0: initialize reports version.json, ping succeeds, and tools/list exposes updated schemas", async () => {
  const expectedVersion = JSON.parse(fs.readFileSync(VERSION_JSON_PATH, "utf8")).version;
  const responses = await sendMcpRequests(
    [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
      { jsonrpc: "2.0", id: 2, method: "ping", params: {} },
      { jsonrpc: "2.0", id: 3, method: "tools/list", params: {} }
    ],
    { REGION_ALERTS_API_URL: "https://alerts.example.org" }
  );

  assert.equal(responses[0].result.serverInfo.name, "region-alerts-mcp-server");
  assert.equal(responses[0].result.serverInfo.version, expectedVersion);
  assert.deepEqual(responses[1].result, {});

  const listedTools = responses[2].result.tools;
  assert.equal(listedTools.length, 12);

  const addFac = listedTools.find((t) => t.name === "add_facilities");
  assert.deepEqual(addFac.inputSchema.properties.facilities.items.required, ["id", "name", "lat", "lon"]);
  assert.equal("contactPhone" in addFac.inputSchema.properties.facilities.items.properties, false);

  const diag = listedTools.find((t) => t.name === "get_feed_diagnostics");
  assert.equal(diag.inputSchema.properties.provider.enum.length, 15);
  assert.ok(diag.inputSchema.properties.provider.enum.includes("flights"));
  assert.equal(diag.inputSchema.properties.live.type, "boolean");
});

test("MCP Stdio JSON-RPC 2.0: add_facilities rejects missing or non-numeric coordinates before making an HTTP request", async () => {
  const mockApi = await startMockApiServer((req) => {
    if (req.method === "POST" && req.url === "/api/facilities") {
      return { status: 200, body: { success: true, count: req.body.length } };
    }
    return { status: 404, body: { error: "not_found" } };
  });

  try {
    const responses = await sendMcpRequests(
      [
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "add_facilities",
            arguments: {
              facilities: [{ id: "FAC-1", name: "Address Only HQ", address: "100 Main St" }]
            }
          }
        },
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "add_facilities",
            arguments: {
              facilities: [{ id: "FAC-2", name: "String Coords", lat: "34.85", lon: -82.39 }]
            }
          }
        },
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "add_facilities",
            arguments: {
              facilities: [{ id: "FAC-3", name: "Out of Range", lat: 95, lon: -82.39 }]
            }
          }
        }
      ],
      {
        REGION_ALERTS_API_URL: mockApi.baseUrl,
        REGION_ALERTS_API_KEY: "test-admin-key"
      }
    );

    for (const res of responses) {
      assert.equal(res.result.isError, true, `Expected isError: true, got: ${JSON.stringify(res)}`);
      assert.match(res.result.content[0].text, /numeric 'lat'.*'lon'/i);
    }
    assert.equal(mockApi.requests.length, 0, "Expected 0 HTTP requests when coordinates are invalid");

    // Valid facility succeeds and sends POST /api/facilities with X-Admin-Key
    const [okRes] = await sendMcpRequests(
      [
        {
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: {
            name: "add_facilities",
            arguments: {
              facilities: [{ id: "FAC-4", name: "Valid Plant", lat: 34.8526, lon: -82.394 }]
            }
          }
        }
      ],
      {
        REGION_ALERTS_API_URL: mockApi.baseUrl,
        REGION_ALERTS_API_KEY: "test-admin-key"
      }
    );

    assert.equal(okRes.result.isError, undefined);
    assert.equal(mockApi.requests.length, 1);
    assert.equal(mockApi.requests[0].method, "POST");
    assert.equal(mockApi.requests[0].url, "/api/facilities");
    assert.equal(mockApi.requests[0].headers["x-admin-key"], "test-admin-key");
  } finally {
    await mockApi.close();
  }
});

test("MCP Stdio JSON-RPC 2.0: get_past_tornadoes uses 72h server default and get_feed_diagnostics routes omitted provider, flights, and live=true correctly", async () => {
  const mockApi = await startMockApiServer((req) => {
    if (req.url === "/api/tornadoes/past") {
      return { status: 200, body: { defaultHours: 72, features: [] } };
    }
    if (req.url === "/api/tornadoes/past?hours=12") {
      return { status: 200, body: { requestedHours: 12, features: [] } };
    }
    if (req.url === "/api/alerts") {
      return {
        status: 200,
        body: {
          alerts: [],
          feedStatus: {
            lastRun: "2026-10-10T19:00:00.000Z",
            summary: "Healthy",
            activeFeeds: 12,
            totalFeeds: 12,
            feeds: { nws: { ok: true, status: "active" }, usgs: { ok: true, status: "active" } }
          }
        }
      };
    }
    if (req.url === "/api/feeds/data/flights") {
      return { status: 200, body: { success: true, provider: "flights", recordCount: 0, data: [] } };
    }
    if (req.url === "/api/feeds/data/nws?live=true") {
      return { status: 200, body: { success: true, provider: "nws", live: true, recordCount: 1, data: [] } };
    }
    return { status: 404, body: { error: `unexpected route ${req.url}` } };
  });

  try {
    const responses = await sendMcpRequests(
      [
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_past_tornadoes", arguments: {} }
        },
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "get_past_tornadoes", arguments: { hours: 12 } }
        },
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "get_feed_diagnostics", arguments: {} }
        },
        {
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: { name: "get_feed_diagnostics", arguments: { provider: "flights" } }
        },
        {
          jsonrpc: "2.0",
          id: 5,
          method: "tools/call",
          params: { name: "get_feed_diagnostics", arguments: { provider: "nws", live: true } }
        }
      ],
      {
        REGION_ALERTS_API_URL: mockApi.baseUrl,
        REGION_ALERTS_API_KEY: "admin-secret"
      }
    );

    // The MCP server handles these calls concurrently, so their arrival order isn't fixed.
    assert.deepEqual(
      mockApi.requests.map((r) => `${r.method} ${r.url}`).sort(),
      [
        "GET /api/tornadoes/past",
        "GET /api/tornadoes/past?hours=12",
        "GET /api/alerts",
        "GET /api/feeds/data/flights",
        "GET /api/feeds/data/nws?live=true"
      ].sort()
    );

    const overallHealth = JSON.parse(responses[2].result.content[0].text);
    assert.equal(overallHealth.summary, "Healthy");
    assert.equal(overallHealth.activeFeeds, 12);
    assert.equal(overallHealth.totalFeeds, 12);
    assert.equal(overallHealth.feeds.nws.ok, true);

    const flightsDiag = JSON.parse(responses[3].result.content[0].text);
    assert.equal(flightsDiag.provider, "flights");

    const liveNwsDiag = JSON.parse(responses[4].result.content[0].text);
    assert.equal(liveNwsDiag.provider, "nws");
    assert.equal(liveNwsDiag.live, true);
  } finally {
    await mockApi.close();
  }
});

test("MCP Version Loader: falls back safely when version.json is missing or invalid", () => {
  const missingVersion = loadServerVersion(path.join(os.tmpdir(), "nonexistent-version-file-12345.json"));
  assert.equal(missingVersion, "0.0.0");
});

test("Env Docs Drift Check (MCP): scans mcp/ and catches undocumented MCP env vars", () => {
  const repoResult = checkEnvDocsDrift(REPO_ROOT);
  assert.equal(repoResult.ok, true);
  assert.ok(repoResult.serverKeys.includes("REGION_ALERTS_API_URL"));
  assert.ok(repoResult.serverKeys.includes("REGION_ALERTS_API_KEY"));

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mcp-env-drift-"));
  try {
    fs.mkdirSync(path.join(tmpRoot, "server", "src"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "mcp"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "docs"), { recursive: true });

    fs.writeFileSync(path.join(tmpRoot, "server", "src", "app.js"), "const u = process.env.APP_URL;\n");
    fs.writeFileSync(
      path.join(tmpRoot, "mcp", "server.mjs"),
      "const a = process.env.REGION_ALERTS_API_URL;\nconst b = process.env.MCP_UNDOCUMENTED_VAR;\n"
    );
    fs.writeFileSync(
      path.join(tmpRoot, ".env.example"),
      "APP_URL=https://example.com\n# REGION_ALERTS_API_URL=https://example.com\n"
    );
    fs.writeFileSync(
      path.join(tmpRoot, "docs", "SYSTEM_SPECIFICATION.md"),
      [
        "### 2.1 Complete Environment Secrets & Configuration Variables Matrix",
        "| Variable Name | Type | Storage Location | Sensitivity | Default / Description |",
        "| :--- | :--- | :--- | :--- | :--- |",
        "| `APP_URL` | String | Env | **LOW** | Base URL |",
        "| `REGION_ALERTS_API_URL` | String | MCP Env | **LOW** | MCP URL |",
        "### 2.2 Storage"
      ].join("\n")
    );

    const drift = checkEnvDocsDrift(tmpRoot);
    assert.equal(drift.ok, false);
    assert.deepEqual(drift.missingFromEnvExample, ["MCP_UNDOCUMENTED_VAR"]);
    assert.deepEqual(drift.missingFromSpec, ["MCP_UNDOCUMENTED_VAR"]);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("MCP Contract (Negative): detects removed tool names, altered provider enums, and relative snippet path", () => {
  const serverSource = fs.readFileSync(SERVER_INDEX_PATH, "utf8");
  const guideSource = fs.readFileSync(API_GUIDE_PATH, "utf8");

  // 1. Remove flights from get_feed_diagnostics enum
  const mutatedTools = structuredClone(TOOLS);
  const diag = mutatedTools.find((t) => t.name === "get_feed_diagnostics");
  diag.inputSchema.properties.provider.enum = diag.inputSchema.properties.provider.enum.filter((p) => p !== "flights");

  const providerErrors = validateMcpContract({ tools: mutatedTools, serverSource, guideSource });
  assert.ok(
    providerErrors.some((e) => e.includes("flights")),
    `Expected missing flights provider error, got: ${providerErrors.join("; ")}`
  );

  // 2. Remove a documented tool from AI_AGENT_API_GUIDE.md and break snippet path
  const brokenGuide = guideSource
    .replace("| `delete_facility` |", "| `renamed_facility_tool` |")
    .replace('"<path-to-repo>/mcp/server.mjs"', '"mcp/server.mjs"');

  const docErrors = validateMcpContract({ tools: TOOLS, serverSource, guideSource: brokenGuide });
  assert.ok(
    docErrors.some((e) => e.includes("delete_facility")),
    `Expected delete_facility drift error, got: ${docErrors.join("; ")}`
  );
  assert.ok(
    docErrors.some((e) => e.includes("renamed_facility_tool")),
    `Expected renamed_facility_tool drift error, got: ${docErrors.join("; ")}`
  );
  assert.ok(
    docErrors.some((e) => e.includes("<path-to-repo>/mcp/server.mjs")),
    `Expected path placeholder error, got: ${docErrors.join("; ")}`
  );
});

test("MCP Feed Health Derivation: get_active_alerts reports Degraded on failing feeds and Unknown when feedStatus is missing", async () => {
  // Unit assertions on deriveFeedHealth
  assert.equal(deriveFeedHealth(null), "Unknown");
  assert.equal(deriveFeedHealth(undefined), "Unknown");
  assert.equal(deriveFeedHealth({}), "Unknown");
  assert.equal(deriveFeedHealth({ feeds: {} }), "Unknown");
  assert.equal(
    deriveFeedHealth({
      lastRun: "2026-10-10T19:00:00.000Z",
      feeds: { nws: { ok: true }, usgs: { ok: false, status: "degraded" } }
    }),
    "Degraded"
  );
  assert.equal(
    deriveFeedHealth({ lastRun: "2026-10-10T19:00:00.000Z", feeds: { nws: { ok: true }, usgs: { ok: true } } }),
    "Healthy"
  );
  assert.equal(deriveFeedHealth({ summary: "Healthy", feeds: { nws: { ok: false, status: "degraded" } } }), "Degraded");

  // Stdio JSON-RPC 2.0 end-to-end verification across degraded, missing, and healthy payloads
  let callIndex = 0;
  const mockResponses = [
    {
      alerts: [],
      tropicalStorms: [],
      feedStatus: {
        lastRun: "2026-10-10T19:00:00.000Z",
        feeds: {
          nws: { ok: true, status: "active" },
          usgs: { ok: false, status: "degraded", error: "HTTP 503" }
        }
      }
    },
    {
      alerts: [],
      tropicalStorms: [],
      feedStatus: null
    },
    {
      alerts: [],
      tropicalStorms: [],
      feedStatus: {
        lastRun: "2026-10-10T19:00:00.000Z",
        feeds: {
          nws: { ok: true, status: "active" },
          usgs: { ok: true, status: "active" }
        }
      }
    }
  ];

  const mockApi = await startMockApiServer((req) => {
    if (req.url === "/api/alerts") {
      const body = mockResponses[callIndex++] || mockResponses[mockResponses.length - 1];
      return { status: 200, body };
    }
    return { status: 404, body: { error: "not_found" } };
  });

  try {
    const responses = await sendMcpRequests(
      [
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_active_alerts", arguments: {} } },
        { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_active_alerts", arguments: {} } },
        { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_active_alerts", arguments: {} } }
      ],
      { REGION_ALERTS_API_URL: mockApi.baseUrl, REGION_ALERTS_API_KEY: "admin-secret" }
    );

    assert.equal(JSON.parse(responses[0].result.content[0].text).feedHealth, "Degraded");
    assert.equal(JSON.parse(responses[1].result.content[0].text).feedHealth, "Unknown");
    assert.equal(JSON.parse(responses[2].result.content[0].text).feedHealth, "Healthy");
  } finally {
    await mockApi.close();
  }
});

test("Server Contract: POST /api/config redacts all secrets and sets has* flags matching GET /api/config", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const postRes = await worker.fetch(
    new Request("https://alerts.local/api/config", {
      method: "POST",
      headers: {
        "X-Admin-Key": "admin-secret",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        channels: {
          email: {
            enabled: true,
            provider: "ses",
            region: "us-east-1",
            secretAccessKey: "aws-secret-value",
            pass: "smtp-pass-value",
            apiKey: "resend-api-key-value",
            sessionToken: "aws-session-token-value"
          },
          telegram: { enabled: true, botToken: "tg-bot-secret", chatId: "-1001" },
          whatsapp: { enabled: true, systemUserToken: "wa-system-secret", phoneNumberId: "999" }
        },
        feeds: {
          airnow: { enabled: true, apiKey: "airnow-secret-key" }
        }
      })
    }),
    env
  );

  assert.equal(postRes.status, 200);
  const body = await postRes.json();
  assert.equal(body.success, true);

  const cfg = body.config;
  assert.equal(cfg.channels.email.secretAccessKey, undefined);
  assert.equal(cfg.channels.email.pass, undefined);
  assert.equal(cfg.channels.email.apiKey, undefined);
  assert.equal(cfg.channels.email.sessionToken, undefined);
  assert.equal(cfg.channels.email.hasSecretAccessKey, true);
  assert.equal(cfg.channels.email.hasPass, true);
  assert.equal(cfg.channels.email.hasApiKey, true);
  assert.equal(cfg.channels.email.hasSessionToken, true);

  assert.equal(cfg.channels.telegram.botToken, undefined);
  assert.equal(cfg.channels.telegram.hasBotToken, true);

  assert.equal(cfg.channels.whatsapp.systemUserToken, undefined);
  assert.equal(cfg.channels.whatsapp.hasSystemUserToken, true);

  assert.equal(cfg.feeds.airnow.apiKey, undefined);
  assert.equal(cfg.feeds.airnow.hasApiKey, true);

  // Confirm raw secrets were still persisted to storage
  const stored = JSON.parse(await mem.get("SYSTEM_CONFIG"));
  assert.equal(stored.channels.email.secretAccessKey, "aws-secret-value");
  assert.equal(stored.channels.email.pass, "smtp-pass-value");
  assert.equal(stored.channels.email.apiKey, "resend-api-key-value");
  assert.equal(stored.channels.email.sessionToken, "aws-session-token-value");
  assert.equal(stored.channels.telegram.botToken, "tg-bot-secret");
  assert.equal(stored.channels.whatsapp.systemUserToken, "wa-system-secret");
  assert.equal(stored.feeds.airnow.apiKey, "airnow-secret-key");
});

test("Server Contract: scheduled() and GET /api/alerts compute feedStatus summary, activeFeeds, and totalFeeds across 11 scheduled feeds", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  await mem.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "HQ", lat: 33.95, lon: -81.08, state: "SC", groupId: "grp_root" }])
  );
  await mem.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: true },
        nhc: { enabled: true },
        nifc: { enabled: true },
        spc: { enabled: true },
        airnow: { enabled: true, apiKey: "test-key" },
        space: { enabled: true },
        tides: { enabled: true },
        ipaws: { enabled: true, feedUrl: "https://apps.fema.gov/IPAWSOPEN_EAS_SERVICE/rest/feed" },
        wpc: { enabled: true },
        tsunami: { enabled: true },
        gdelt: { enabled: true }
      }
    })
  );

  const origFetch = globalThis.fetch;
  let failUsgs = false;
  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (failUsgs && urlStr.includes("earthquake.usgs.gov")) {
      throw new Error("Simulated USGS outage");
    }
    if (
      urlStr.includes("airnowapi.org") ||
      urlStr.includes("swpc.noaa.gov") ||
      urlStr.includes("api.tidesandcurrents.noaa.gov")
    ) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (urlStr.includes("gdeltproject.org")) {
      return new Response(JSON.stringify({ articles: [] }), { status: 200 });
    }
    if (urlStr.includes("nhc.noaa.gov")) {
      return new Response(JSON.stringify({ activeStorms: [] }), { status: 200 });
    }
    if (urlStr.includes("fema.gov/api/open")) {
      return new Response(JSON.stringify({ DisasterDeclarationsSummaries: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (urlStr.includes("tsunami.gov") || urlStr.includes("fema.gov") || urlStr.includes("ipaws")) {
      return new Response("<feed></feed>", { status: 200, headers: { "Content-Type": "application/xml" } });
    }
    return new Response(JSON.stringify({ type: "FeatureCollection", features: [] }), { status: 200 });
  };

  try {
    // 1. All 11 scheduled feeds healthy (tides is map-only and excluded from cron feedStatus)
    await worker.scheduled({ forcePoll: true }, env, {});
    const healthyRes = await worker.fetch(
      new Request("https://alerts.local/api/alerts", { headers: { "X-Admin-Key": "admin-secret" } }),
      env
    );
    assert.equal(healthyRes.status, 200);
    const healthyData = await healthyRes.json();
    assert.ok(healthyData.feedStatus.lastRun);
    assert.equal(healthyData.feedStatus.summary, "Healthy");
    assert.equal(healthyData.feedStatus.totalFeeds, 11);
    assert.equal(healthyData.feedStatus.activeFeeds, 11);
    assert.equal(Object.keys(healthyData.feedStatus.feeds).length, 11);
    assert.equal(healthyData.feedStatus.feeds.tides, undefined);

    // 2. One scheduled feed fails -> summary becomes Degraded and activeFeeds drops to 10
    failUsgs = true;
    await worker.scheduled({ forcePoll: true }, env, {});
    const degradedRes = await worker.fetch(
      new Request("https://alerts.local/api/alerts", { headers: { "X-Admin-Key": "admin-secret" } }),
      env
    );
    assert.equal(degradedRes.status, 200);
    const degradedData = await degradedRes.json();
    assert.equal(degradedData.feedStatus.summary, "Degraded");
    assert.equal(degradedData.feedStatus.totalFeeds, 11);
    assert.equal(degradedData.feedStatus.activeFeeds, 10);
    assert.equal(degradedData.feedStatus.feeds.usgs.ok, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Server Contract: GET /api/feeds/data live error returns data: [] and map-only providers return mapOnly: true", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Simulated upstream failure");
  };

  try {
    const errRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/usgs?live=true", {
        headers: { "X-Admin-Key": "admin-secret" }
      }),
      env
    );
    assert.equal(errRes.status, 200);
    const errBody = await errRes.json();
    assert.equal(errBody.success, false);
    assert.equal(errBody.status, "error");
    assert.equal(errBody.ok, false);
    assert.equal(errBody.recordCount, 0);
    assert.ok(errBody.error);
    assert.deepEqual(errBody.data, []);
    assert.equal("records" in errBody, false);

    for (const provider of ["rivers", "ndbc", "tides"]) {
      const mapOnlyRes = await worker.fetch(
        new Request(`https://alerts.local/api/feeds/data/${provider}?live=true`, {
          headers: { "X-Admin-Key": "admin-secret" }
        }),
        env
      );
      assert.equal(mapOnlyRes.status, 200);
      const mapOnlyBody = await mapOnlyRes.json();
      assert.equal(mapOnlyBody.mapOnly, true);
      assert.equal(mapOnlyBody.status, "map-only");
      assert.deepEqual(mapOnlyBody.data, []);
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("MCP API Timeout: apiRequest() and stdio tool calls abort hung requests after REGION_ALERTS_API_TIMEOUT_MS", async () => {
  assert.equal(DEFAULT_API_TIMEOUT_MS, 15000);
  assert.equal(resolveApiTimeoutMs({}), 15000);
  assert.equal(resolveApiTimeoutMs({ REGION_ALERTS_API_TIMEOUT_MS: "250" }), 250);
  assert.equal(resolveApiTimeoutMs({ REGION_ALERTS_API_TIMEOUT_MS: "invalid" }), 15000);
  assert.equal(resolveApiTimeoutMs({ REGION_ALERTS_API_TIMEOUT_MS: "0" }), 15000);

  const openSockets = new Set();
  const hangingServer = http.createServer((_req, _res) => {
    // Intentionally never respond to simulate an upstream hang
  });
  hangingServer.on("connection", (socket) => {
    openSockets.add(socket);
    socket.on("close", () => openSockets.delete(socket));
  });
  await new Promise((resolve) => hangingServer.listen(0, "127.0.0.1", resolve));
  const { port } = hangingServer.address();
  const hangingBaseUrl = `http://127.0.0.1:${port}`;

  const prevUrl = process.env.REGION_ALERTS_API_URL;
  const prevTimeout = process.env.REGION_ALERTS_API_TIMEOUT_MS;

  try {
    // 1. Direct apiRequest() call aborts with clear timeout message
    process.env.REGION_ALERTS_API_URL = hangingBaseUrl;
    process.env.REGION_ALERTS_API_TIMEOUT_MS = "80";
    await assert.rejects(async () => apiRequest("/api/alerts"), /API request to \/api\/alerts timed out after 80ms/);

    // 2. End-to-end stdio JSON-RPC tool call returns structured isError with timeout message
    const [res] = await sendMcpRequests(
      [
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_active_alerts", arguments: {} }
        }
      ],
      {
        REGION_ALERTS_API_URL: hangingBaseUrl,
        REGION_ALERTS_API_TIMEOUT_MS: "80"
      }
    );
    assert.equal(res.result.isError, true);
    assert.match(res.result.content[0].text, /timed out after 80ms/i);
  } finally {
    if (prevUrl === undefined) delete process.env.REGION_ALERTS_API_URL;
    else process.env.REGION_ALERTS_API_URL = prevUrl;
    if (prevTimeout === undefined) delete process.env.REGION_ALERTS_API_TIMEOUT_MS;
    else process.env.REGION_ALERTS_API_TIMEOUT_MS = prevTimeout;
    for (const socket of openSockets) {
      socket.destroy();
    }
    await new Promise((resolve) => hangingServer.close(resolve));
  }
});
