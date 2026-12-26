#!/usr/bin/env node
// mcp/server.mjs
// Official Model Context Protocol (MCP) Server for Region Alerts Mission Control
// Zero-dependency JSON-RPC 2.0 stdio server for AI Agents (Claude, Antigravity, Cursor, Windsurf)

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const RAW_API_BASE_URL = (process.env.REGION_ALERTS_API_URL || process.env.APP_URL || "").trim().replace(/\/+$/, "");
const API_KEY = process.env.REGION_ALERTS_API_KEY || process.env.ADMIN_API_KEY || "";

export function resolveApiBaseUrl(env = process.env) {
  const configured = (env.REGION_ALERTS_API_URL || env.APP_URL || "").trim().replace(/\/+$/, "");
  if (!configured) {
    throw new Error(
      "Missing Region Alerts API URL: set REGION_ALERTS_API_URL or APP_URL to your Mission Control server URL."
    );
  }
  return configured;
}

export function loadServerVersion(versionFilePath = path.resolve(__dirname, "..", "version.json")) {
  try {
    const parsed = JSON.parse(fs.readFileSync(versionFilePath, "utf8"));
    if (parsed && typeof parsed.version === "string" && parsed.version.trim()) {
      return parsed.version.trim();
    }
  } catch {
    // Fall back safely if version.json is missing or unreadable
  }
  return "0.0.0";
}

const SERVER_VERSION = loadServerVersion();

function getHeaders() {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (API_KEY) {
    headers["X-Admin-Key"] = API_KEY;
  }
  return headers;
}

export const DEFAULT_API_TIMEOUT_MS = 15000;

export function resolveApiTimeoutMs(env = process.env) {
  const raw = env?.REGION_ALERTS_API_TIMEOUT_MS;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return DEFAULT_API_TIMEOUT_MS;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_API_TIMEOUT_MS;
}

export async function apiRequest(endpoint, method = "GET", body = null) {
  const baseUrl = RAW_API_BASE_URL || resolveApiBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;
  const timeoutMs = resolveApiTimeoutMs();
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const options = {
    method,
    headers: getHeaders(),
    signal: timeoutSignal
  };
  if (body && (method === "POST" || method === "PUT" || method === "PATCH")) {
    options.body = JSON.stringify(body);
  }

  let res;
  let text;
  try {
    res = await fetch(url, options);
    text = await res.text();
  } catch (err) {
    if (timeoutSignal.aborted || err?.name === "TimeoutError" || err?.name === "AbortError") {
      throw new Error(`API request to ${endpoint} timed out after ${timeoutMs}ms`);
    }
    throw err;
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { rawResponse: text };
  }

  if (!res.ok) {
    throw new Error(`API HTTP ${res.status} error: ${json?.message || json?.error || text || res.statusText}`);
  }
  return json;
}

export function deriveFeedHealth(feedStatus) {
  if (!feedStatus || typeof feedStatus !== "object") {
    return "Unknown";
  }
  const feeds = feedStatus.feeds;
  const entries = feeds && typeof feeds === "object" ? Object.values(feeds) : [];
  if (entries.length > 0) {
    const hasDegraded = entries.some(
      (entry) =>
        entry &&
        typeof entry === "object" &&
        (entry.ok === false || entry.isStale === true || entry.status === "degraded" || entry.status === "stale")
    );
    if (hasDegraded) {
      return "Degraded";
    }
    if (typeof feedStatus.summary === "string" && feedStatus.summary.trim()) {
      return feedStatus.summary.trim();
    }
    return "Healthy";
  }
  if (typeof feedStatus.summary === "string" && feedStatus.summary.trim()) {
    return feedStatus.summary.trim();
  }
  return "Unknown";
}

export const TOOLS = [
  {
    name: "get_active_alerts",
    description:
      "Fetch all active weather, geophysical, and environmental hazard alerts currently impacting monitored facilities. Includes tropical storms, feed status, and recent all-clear resolutions.",
    inputSchema: {
      type: "object",
      properties: {
        minSeverity: {
          type: "string",
          enum: ["Extreme", "Severe", "Moderate", "Minor"],
          description: "Optional filter by minimum severity tier."
        }
      }
    }
  },
  {
    name: "get_facilities",
    description:
      "List all enterprise facilities being monitored for hazards, including GPS coordinates, addresses, and group assignments.",
    inputSchema: {
      type: "object",
      properties: {
        groupId: {
          type: "string",
          description: "Optional group ID to filter facilities by organization tier."
        },
        state: {
          type: "string",
          description: "Optional 2-letter state code filter (e.g. 'SC', 'NC', 'FL')."
        }
      }
    }
  },
  {
    name: "add_facilities",
    description:
      "Create or bulk-update monitored facilities. Each facility requires numeric WGS84 latitude (lat) and longitude (lon) coordinates; server-side address geocoding is not performed.",
    inputSchema: {
      type: "object",
      required: ["facilities"],
      properties: {
        facilities: {
          type: "array",
          description: "Array of facility objects to register.",
          items: {
            type: "object",
            required: ["id", "name", "lat", "lon"],
            properties: {
              id: { type: "string", description: "Unique facility identifier (e.g. 'FAC-101')" },
              name: { type: "string", description: "Human-readable facility name" },
              lat: { type: "number", description: "Latitude coordinate (WGS84, -90 to 90)" },
              lon: { type: "number", description: "Longitude coordinate (WGS84, -180 to 180)" },
              address: { type: "string", description: "Physical street address" },
              city: { type: "string", description: "City name" },
              state: { type: "string", description: "Two-letter state abbreviation" },
              zip: { type: "string", description: "Postal zip code" },
              groupId: { type: "string", description: "Organizational group ID" },
              contactEmail: { type: "string", description: "Manager contact email" }
            }
          }
        }
      }
    }
  },
  {
    name: "delete_facility",
    description: "Remove a facility from active monitoring.",
    inputSchema: {
      type: "object",
      required: ["facilityId"],
      properties: {
        facilityId: { type: "string", description: "ID of the facility to remove" }
      }
    }
  },
  {
    name: "get_groups",
    description: "Retrieve organizational group structure and multi-level enterprise hierarchy (up to 20 tiers).",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "save_group",
    description: "Create or update an organizational group in the hierarchy.",
    inputSchema: {
      type: "object",
      required: ["id", "name"],
      properties: {
        id: { type: "string", description: "Unique group ID (e.g. 'DISTRICT-EAST')" },
        name: { type: "string", description: "Display name of the group" },
        parentId: { type: "string", description: "Parent group ID, or null/empty if top-level root" }
      }
    }
  },
  {
    name: "get_past_tornadoes",
    description:
      "Retrieve historical tornado damage paths and radar rotation swaths from the National Weather Service over the past 1 to 72 hours.",
    inputSchema: {
      type: "object",
      properties: {
        hours: {
          type: "number",
          description: "Number of past hours to inspect (1 to 72, default: 72)."
        }
      }
    }
  },
  {
    name: "trigger_emergency_drill",
    description:
      "Dispatch a simulated emergency drill notification across all operational channels (Email, Push, Telegram, WhatsApp, Signal) without triggering false real-world emergency responses.",
    inputSchema: {
      type: "object",
      required: ["scenario"],
      properties: {
        scenario: {
          type: "string",
          enum: ["tornado", "hurricane", "wildfire", "allclear", "custom"],
          description: "Preset drill scenario or custom test drill."
        },
        title: { type: "string", description: "Custom drill headline/title (optional)" },
        message: { type: "string", description: "Custom drill instructions/body text (optional)" }
      }
    }
  },
  {
    name: "send_alert_email",
    description:
      "Dispatch an urgent Situational Report (SitRep) or weather notification email via the configured email provider (SES, SMTP, Resend, SendGrid, Postmark).",
    inputSchema: {
      type: "object",
      required: ["subject"],
      properties: {
        to: {
          description:
            "Recipient email address or array of recipient email addresses. Defaults to system config recipients if omitted.",
          oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }]
        },
        subject: { type: "string", description: "Email subject line" },
        text: { type: "string", description: "Plain-text content of the email" },
        html: { type: "string", description: "HTML-formatted email content (optional)" }
      }
    }
  },
  {
    name: "get_system_config",
    description:
      "Retrieve current monitoring configuration, feed intervals, threat thresholds, and notification channel settings (secrets stripped and replaced with has* booleans).",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "update_system_config",
    description:
      "Update system settings, feed toggles (nws, nhc, spc, etc.), thresholds, or disabled alert type lists. Returns the redacted configuration with secrets stripped and replaced with has* booleans.",
    inputSchema: {
      type: "object",
      required: ["config"],
      properties: {
        config: {
          type: "object",
          description: "Partial or complete configuration object to merge."
        }
      }
    }
  },
  {
    name: "get_feed_diagnostics",
    description:
      "Retrieve cached diagnostic status, last check timestamps, and telemetry data for feed providers, or overall feedStatus health across the 11 scheduled feeds from GET /api/alerts when provider is omitted. Note: 'rivers', 'ndbc', and 'tides' are map-only layers (returning mapOnly: true and data: [] instead of polled alert telemetry), and 'flights' is an on-demand ADS-B proxy. Set live=true (Admin only) to trigger a live upstream fetch for a polled provider.",
    inputSchema: {
      type: "object",
      properties: {
        provider: {
          type: "string",
          enum: [
            "nws",
            "nhc",
            "spc",
            "wpc",
            "usgs",
            "nifc",
            "airnow",
            "rivers",
            "tides",
            "space",
            "tsunami",
            "ndbc",
            "gdelt",
            "ipaws",
            "flights"
          ],
          description:
            "Specific feed provider to inspect ('rivers', 'ndbc', and 'tides' are map-only and always return mapOnly: true with data: []), or omit to return overall feedStatus health from GET /api/alerts."
        },
        live: {
          type: "boolean",
          description:
            "Admin only. When true with a polled provider, appends ?live=true to perform a live upstream fetch instead of returning cached diagnostics."
        }
      }
    }
  }
];

export async function handleToolCall(name, args = {}) {
  switch (name) {
    case "get_active_alerts": {
      const data = await apiRequest("/api/alerts");
      let alerts = data.alerts || [];
      if (args.minSeverity) {
        const severityRank = { Extreme: 4, Severe: 3, Moderate: 2, Minor: 1, Unknown: 0 };
        const minRank = severityRank[args.minSeverity] || 0;
        alerts = alerts.filter((a) => (severityRank[a.severity] || 0) >= minRank);
      }
      return {
        alertCount: alerts.length,
        tropicalStormCount: (data.tropicalStorms || []).length,
        feedHealth: deriveFeedHealth(data.feedStatus),
        alerts,
        tropicalStorms: data.tropicalStorms || [],
        recentResolutions: data.recentResolutions || []
      };
    }

    case "get_facilities": {
      let list = await apiRequest("/api/facilities");
      if (args.groupId) {
        list = list.filter((f) => f.groupId === args.groupId);
      }
      if (args.state) {
        const targetState = args.state.trim().toUpperCase();
        list = list.filter((f) => (f.state || "").toUpperCase() === targetState);
      }
      return { count: list.length, facilities: list };
    }

    case "add_facilities": {
      const payload = Array.isArray(args.facilities) ? args.facilities : args.facilities ? [args.facilities] : [];
      if (payload.length === 0) {
        throw new Error("facilities must be a non-empty array of facility objects.");
      }
      for (let i = 0; i < payload.length; i++) {
        const fac = payload[i];
        if (!fac || typeof fac !== "object") {
          throw new Error(`Facility at index ${i} must be an object with id, name, numeric lat, and numeric lon.`);
        }
        const label = fac.id ? `Facility '${fac.id}'` : `Facility at index ${i}`;
        if (typeof fac.id !== "string" || !fac.id.trim()) {
          throw new Error(`${label} requires a non-empty string 'id'.`);
        }
        if (typeof fac.name !== "string" || !fac.name.trim()) {
          throw new Error(`${label} requires a non-empty string 'name'.`);
        }
        if (
          typeof fac.lat !== "number" ||
          !Number.isFinite(fac.lat) ||
          fac.lat < -90 ||
          fac.lat > 90 ||
          typeof fac.lon !== "number" ||
          !Number.isFinite(fac.lon) ||
          fac.lon < -180 ||
          fac.lon > 180
        ) {
          throw new Error(
            `${label} requires finite numeric 'lat' (-90 to 90) and 'lon' (-180 to 180) coordinates; server-side geocoding is not supported.`
          );
        }
      }
      const res = await apiRequest("/api/facilities", "POST", payload);
      return res;
    }

    case "delete_facility": {
      const res = await apiRequest(`/api/facilities/${encodeURIComponent(args.facilityId)}`, "DELETE");
      return res;
    }

    case "get_groups": {
      const groups = await apiRequest("/api/groups");
      return { count: groups.length, groups };
    }

    case "save_group": {
      const payload = { id: args.id, name: args.name, parentId: args.parentId || null };
      const res = await apiRequest("/api/groups", "POST", payload);
      return res;
    }

    case "get_past_tornadoes": {
      const endpoint =
        args.hours !== undefined && args.hours !== null
          ? `/api/tornadoes/past?hours=${encodeURIComponent(args.hours)}`
          : "/api/tornadoes/past";
      const data = await apiRequest(endpoint);
      return data;
    }

    case "trigger_emergency_drill": {
      const payload = {
        scenario: args.scenario,
        title: args.title,
        message: args.message
      };
      const res = await apiRequest("/api/admin/drill", "POST", payload);
      return res;
    }

    case "send_alert_email": {
      const payload = {
        to: args.to,
        subject: args.subject,
        text: args.text,
        html: args.html
      };
      const res = await apiRequest("/api/email/send", "POST", payload);
      return res;
    }

    case "get_system_config": {
      const cfg = await apiRequest("/api/config");
      return cfg;
    }

    case "update_system_config": {
      const res = await apiRequest("/api/config", "POST", args.config);
      return res;
    }

    case "get_feed_diagnostics": {
      if (args.provider) {
        const query = args.live === true ? "?live=true" : "";
        const res = await apiRequest(`/api/feeds/data/${encodeURIComponent(args.provider)}${query}`);
        return res;
      }
      const data = await apiRequest("/api/alerts");
      return data.feedStatus ?? { summary: "Unknown", activeFeeds: 0, totalFeeds: 0, feeds: {} };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// --- JSON-RPC 2.0 PROTOCOL OVER STDIO ---
function sendResponse(id, result, error = null) {
  const response = { jsonrpc: "2.0", id };
  if (error) {
    response.error = error;
  } else {
    response.result = result;
  }
  process.stdout.write(JSON.stringify(response) + "\n");
}

async function handleJsonRpcLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;

  let message;
  try {
    message = JSON.parse(trimmed);
  } catch (err) {
    sendResponse(null, null, { code: -32700, message: "Parse error: invalid JSON" });
    return;
  }

  const { id, method, params } = message;

  // Notifications (no id)
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === "initialize") {
      sendResponse(id, {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: {
            listChanged: false
          }
        },
        serverInfo: {
          name: "region-alerts-mcp-server",
          version: SERVER_VERSION
        }
      });
    } else if (method === "ping") {
      sendResponse(id, {});
    } else if (method === "tools/list") {
      sendResponse(id, { tools: TOOLS });
    } else if (method === "tools/call") {
      const { name, arguments: toolArgs } = params || {};
      try {
        const result = await handleToolCall(name, toolArgs || {});
        sendResponse(id, {
          content: [
            {
              type: "text",
              text: typeof result === "string" ? result : JSON.stringify(result, null, 2)
            }
          ]
        });
      } catch (toolErr) {
        sendResponse(id, {
          isError: true,
          content: [
            {
              type: "text",
              text: `Error executing ${name}: ${toolErr.message}`
            }
          ]
        });
      }
    } else {
      sendResponse(id, null, { code: -32601, message: `Method not found: ${method}` });
    }
  } catch (handlerErr) {
    sendResponse(id, null, { code: -32603, message: handlerErr.message });
  }
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  resolveApiBaseUrl();
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
  });
  rl.on("line", handleJsonRpcLine);
}
