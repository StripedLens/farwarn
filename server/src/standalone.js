// server/src/standalone.js
// Ponytail: Standalone HTTP server for Docker and on-premise deployment with ZERO external dependencies.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import zlib from "node:zlib";
import worker from "./index.js";
import { normalizeClientIp } from "./auth/gate.js";
import { getSqliteStorageAdapter } from "./storage/sqlite.js";
import { MemoryStorageAdapter } from "./storage/memory.js";

export const DEFAULT_CRON_INTERVAL_MS = 300000; // 5 minutes
export const DEFAULT_MAX_REQUEST_BODY_BYTES = 1048576; // 1 MiB
export const MIN_COMPRESS_BYTES = 1024;

const gzipAsync = promisify(zlib.gzip);
const brotliCompressAsync = promisify(zlib.brotliCompress);
const BROTLI_COMPRESS_OPTIONS = {
  params: {
    [zlib.constants.BROTLI_PARAM_QUALITY]: 4
  }
};

const TORNADO_LISTS = fileURLToPath(new URL("../../web/public/tornadoes/", import.meta.url));

/** Past tornado lists. On Cloudflare these are static files, served before the Worker runs. */
export function serveTornadoList(req, res) {
  const year = /^\/tornadoes\/(\d{4})\.json$/.exec((req.url || "").split("?")[0])?.[1];
  if (!year || !["GET", "HEAD"].includes(req.method)) return false;
  fs.readFile(path.join(TORNADO_LISTS, `${year}.json`), (err, body) => {
    res.statusCode = err ? 404 : 200;
    res.setHeader("Content-Type", "application/json");
    if (!err) res.setHeader("Cache-Control", "public, max-age=3600");
    res.end(err || req.method === "HEAD" ? undefined : body);
  });
  return true;
}

export function isCompressibleContentType(contentType) {
  if (!contentType) return false;
  const mime = String(contentType).split(";")[0].trim().toLowerCase();
  if (!mime) return false;
  if (mime.startsWith("text/")) return true;
  return (
    mime === "application/json" ||
    mime === "application/javascript" ||
    mime === "application/xml" ||
    mime === "application/xhtml+xml" ||
    mime === "image/svg+xml" ||
    mime.endsWith("+json") ||
    mime.endsWith("+xml")
  );
}

export function negotiateContentEncoding(acceptEncodingHeader) {
  if (!acceptEncodingHeader) return null;
  const raw = Array.isArray(acceptEncodingHeader) ? acceptEncodingHeader.join(", ") : String(acceptEncodingHeader);
  if (!raw.trim()) return null;

  let brQ = null;
  let gzipQ = null;
  let wildcardQ = null;

  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const segments = trimmed.split(";").map((s) => s.trim());
    const encoding = segments[0].toLowerCase();
    if (!encoding) continue;

    let q = 1;
    let validQ = true;
    for (let i = 1; i < segments.length; i++) {
      const param = segments[i];
      if (/^q=/i.test(param)) {
        const parsed = Number(param.slice(2).trim());
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
          validQ = false;
        } else {
          q = parsed;
        }
        break;
      }
    }
    if (!validQ) continue;

    if (encoding === "br") {
      brQ = brQ === null ? q : Math.max(brQ, q);
    } else if (encoding === "gzip" || encoding === "x-gzip") {
      gzipQ = gzipQ === null ? q : Math.max(gzipQ, q);
    } else if (encoding === "*") {
      wildcardQ = wildcardQ === null ? q : Math.max(wildcardQ, q);
    }
  }

  const effectiveBr = brQ !== null ? brQ : (wildcardQ ?? 0);
  const effectiveGzip = gzipQ !== null ? gzipQ : (wildcardQ ?? 0);

  if (effectiveBr <= 0 && effectiveGzip <= 0) return null;
  if (effectiveBr >= effectiveGzip) return "br";
  return "gzip";
}

function appendVaryHeaderValue(existing, token) {
  if (!existing) return token;
  const raw = Array.isArray(existing) ? existing.join(", ") : String(existing);
  const parts = raw.split(",").map((p) => p.trim().toLowerCase());
  if (parts.includes(token.toLowerCase())) return raw;
  return `${raw}, ${token}`;
}

/**
 * Parses `.env` file contents using first-`=` splitting (matching scripts/env-utils.mjs).
 * Preserves `=` and `#` characters inside values and does not strip surrounding quotes.
 *
 * @param {string} content - Raw `.env` file text.
 * @returns {Record<string, string>} Parsed key-value pairs.
 */
export function parseDotEnvContent(content) {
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
 * Loads key-value pairs from a local `.env` file when present, applying `env-over-file`
 * precedence so explicit process environment variables always win.
 *
 * @param {object} [options]
 * @param {string} [options.envFilePath] - Path to `.env` file (defaults to `<cwd>/.env`).
 * @param {Record<string, string|undefined>} [options.baseEnv=process.env] - Process environment.
 * @returns {Record<string, string|undefined>} Merged environment variables.
 */
export function loadStandaloneEnv({ envFilePath = path.join(process.cwd(), ".env"), baseEnv = process.env } = {}) {
  const fileEnv =
    envFilePath && fs.existsSync(envFilePath) ? parseDotEnvContent(fs.readFileSync(envFilePath, "utf-8")) : {};

  const merged = { ...fileEnv };
  for (const [key, val] of Object.entries(baseEnv ?? {})) {
    if (val !== undefined) {
      merged[key] = val;
    }
  }
  return merged;
}

export function resolveCronIntervalMs(rawValue, fallbackMs = DEFAULT_CRON_INTERVAL_MS) {
  if (typeof rawValue === "number") {
    return Number.isFinite(rawValue) && rawValue > 0 ? rawValue : fallbackMs;
  }
  if (typeof rawValue === "string") {
    const trimmed = rawValue.trim();
    if (!trimmed) return fallbackMs;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackMs;
  }
  return fallbackMs;
}

export function resolveMaxRequestBodyBytes(rawValue, fallbackBytes = DEFAULT_MAX_REQUEST_BODY_BYTES) {
  if (typeof rawValue === "number") {
    const floored = Math.floor(rawValue);
    return Number.isFinite(rawValue) && floored > 0 ? floored : fallbackBytes;
  }
  if (typeof rawValue === "string") {
    const trimmed = rawValue.trim();
    if (!trimmed) return fallbackBytes;
    const parsed = Number(trimmed);
    const floored = Math.floor(parsed);
    return Number.isFinite(parsed) && floored > 0 ? floored : fallbackBytes;
  }
  return fallbackBytes;
}

export function createSingleFlightScheduler(taskFn, intervalMs, options = {}) {
  const safeIntervalMs = resolveCronIntervalMs(intervalMs);
  const { onError } = options;
  let inFlight = false;
  let stopped = false;
  let timerId = null;
  let currentRunPromise = null;

  async function runCycle() {
    if (stopped || inFlight) {
      return currentRunPromise;
    }

    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }

    inFlight = true;
    currentRunPromise = (async () => {
      try {
        await taskFn();
      } catch (err) {
        if (typeof onError === "function") {
          onError(err);
        }
      } finally {
        inFlight = false;
        currentRunPromise = null;
        if (!stopped) {
          timerId = setTimeout(() => {
            timerId = null;
            void runCycle();
          }, safeIntervalMs);
        }
      }
    })();

    return currentRunPromise;
  }

  return {
    intervalMs: safeIntervalMs,
    start() {
      if (stopped || inFlight || timerId !== null) {
        return currentRunPromise;
      }
      return runCycle();
    },
    trigger() {
      return runCycle();
    },
    stop() {
      stopped = true;
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    },
    getState() {
      return {
        inFlight,
        stopped,
        hasPendingTimer: timerId !== null,
        intervalMs: safeIntervalMs
      };
    }
  };
}

export async function startStandaloneServer(options = {}) {
  const { envFilePath = path.join(process.cwd(), ".env"), baseEnv = process.env, startCron = true } = options;

  const env = loadStandaloneEnv({ envFilePath, baseEnv });
  const PORT = Number(env.PORT || 8787);
  const HOST = env.HOST || "0.0.0.0";
  const CRON_INTERVAL_MS = resolveCronIntervalMs(env.CRON_INTERVAL_MS);
  const MAX_REQUEST_BODY_BYTES = resolveMaxRequestBodyBytes(env.MAX_REQUEST_BODY_BYTES);

  // Initialize Storage Adapter
  let storageAdapter;
  let sqliteDb = null;
  const dataDir = env.DATA_DIR || path.join(process.cwd(), "data");
  const dbPath = env.SQLITE_PATH || path.join(dataDir, "region_alerts.db");

  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const { DatabaseSync } = await import("node:sqlite");
    sqliteDb = new DatabaseSync(dbPath);
    storageAdapter = getSqliteStorageAdapter(sqliteDb);
    console.log(`[STORAGE] Native SQLite persistent database initialized at ${dbPath}`);
  } catch (err) {
    console.warn(`[STORAGE] Native SQLite unavailable (${err.message}). Falling back to In-Memory storage.`);
    storageAdapter = new MemoryStorageAdapter();
  }

  // Seed standard enterprise facilities if the registry is empty or missing defaults
  try {
    let existingFacs =
      (await storageAdapter.get("FACILITY_REGISTRY", "json")) || (await storageAdapter.get("FACILITIES_LIST", "json"));
    if (!Array.isArray(existingFacs)) existingFacs = [];

    const DEFAULT_FACILITIES = [
      {
        id: "FAC-001",
        name: "Columbia Logistics HQ",
        address: "100 Main St",
        city: "Columbia",
        state: "SC",
        zip: "29201",
        county: "Richland",
        lat: 34.0007,
        lon: -81.0348,
        contact: "Sarah Jenkins",
        phone: "+18035550101"
      },
      {
        id: "FAC-002",
        name: "Charlotte Operations Center",
        address: "200 Trade St",
        city: "Charlotte",
        state: "NC",
        zip: "28202",
        county: "Mecklenburg",
        lat: 35.2271,
        lon: -80.8431,
        contact: "David Miller",
        phone: "+17045550102"
      },
      {
        id: "FAC-003",
        name: "Charleston Coastal Terminal",
        address: "500 Wharf St",
        city: "Charleston",
        state: "SC",
        zip: "29401",
        county: "Charleston",
        lat: 32.7817,
        lon: -79.925,
        contact: "Marcus Vance",
        phone: "+18435550103"
      },
      {
        id: "FAC-004",
        name: "Ridgecrest Operations Lab",
        address: "100 Desert Way",
        city: "Ridgecrest",
        state: "CA",
        zip: "93555",
        county: "Kern",
        lat: 35.65,
        lon: -117.78,
        contact: "Elena Rostova",
        phone: "+17605550104"
      },
      {
        id: "FAC-005",
        name: "Oklahoma City Data Hub",
        address: "400 Central Ave",
        city: "Oklahoma City",
        state: "OK",
        zip: "73102",
        county: "Oklahoma",
        lat: 35.3,
        lon: -97.45,
        contact: "James Thornton",
        phone: "+14055550105"
      },
      {
        id: "FAC-006",
        name: "Tampa Bay Marine Terminal",
        address: "300 Harbor Dr",
        city: "Tampa",
        state: "FL",
        zip: "33602",
        county: "Hillsborough",
        lat: 27.76,
        lon: -82.62,
        contact: "Alicia Morales",
        phone: "+18135550106"
      }
    ];

    let added = false;
    for (const defFac of DEFAULT_FACILITIES) {
      if (!existingFacs.some((f) => f.id === defFac.id)) {
        existingFacs.push(defFac);
        added = true;
      }
    }

    if (added || existingFacs.length === 0) {
      await storageAdapter.put("FACILITY_REGISTRY", JSON.stringify(existingFacs));
      await storageAdapter.put("FACILITIES_LIST", JSON.stringify(existingFacs));
      console.log(`[STORAGE] Monitored facility registry verified (${existingFacs.length} facilities active).`);
    }
  } catch (seedErr) {
    console.warn("[STORAGE] Could not verify/seed default facilities:", seedErr.message);
  }

  // Build environment object for Cloudflare Worker compatibility
  const workerEnv = {
    ...env,
    RUNTIME_MODE: "standalone",
    TRUST_PROXY: env.TRUST_PROXY || "false",
    HAZARD_STORAGE: storageAdapter,
    ADMIN_API_KEY: env.ADMIN_API_KEY || "",
    ALLOW_TEST_TOKENS: env.ALLOW_TEST_TOKENS || "false",
    FIREBASE_PROJECT_ID: env.FIREBASE_PROJECT_ID || "",
    FIREBASE_WEB_API_KEY: env.FIREBASE_WEB_API_KEY || "",
    FIREBASE_AUTH_DOMAIN: env.FIREBASE_AUTH_DOMAIN || "",
    EMAIL_PROVIDER: env.EMAIL_PROVIDER || "ses",
    EMAIL_FROM: env.EMAIL_FROM || "",
    EMAIL_RECIPIENTS: env.EMAIL_RECIPIENTS || "",
    AWS_ACCESS_KEY_ID: env.AWS_ACCESS_KEY_ID || "",
    AWS_SECRET_ACCESS_KEY: env.AWS_SECRET_ACCESS_KEY || "",
    AWS_REGION: env.AWS_REGION || "us-east-1",
    SMTP_HOST: env.SMTP_HOST || "",
    SMTP_PORT: env.SMTP_PORT || "587",
    SMTP_USER: env.SMTP_USER || "",
    SMTP_PASS: env.SMTP_PASS || "",
    SMTP_RELAY_URL: env.SMTP_RELAY_URL || "",
    AWS_SESSION_TOKEN: env.AWS_SESSION_TOKEN || "",
    RESEND_API_KEY: env.RESEND_API_KEY || "",
    SENDGRID_API_KEY: env.SENDGRID_API_KEY || "",
    POSTMARK_SERVER_TOKEN: env.POSTMARK_SERVER_TOKEN || env.POSTMARK_API_KEY || "",
    TELEGRAM_BOT_TOKEN: env.TELEGRAM_BOT_TOKEN || "",
    TELEGRAM_CHAT_ID: env.TELEGRAM_CHAT_ID || "",
    WHATSAPP_PHONE_NUMBER_ID: env.WHATSAPP_PHONE_NUMBER_ID || "",
    WHATSAPP_TOKEN: env.WHATSAPP_TOKEN || env.WHATSAPP_ACCESS_TOKEN || "",
    WHATSAPP_ACCESS_TOKEN: env.WHATSAPP_TOKEN || env.WHATSAPP_ACCESS_TOKEN || "",
    WHATSAPP_RECIPIENTS: env.WHATSAPP_RECIPIENTS || "",
    SIGNAL_API_URL: env.SIGNAL_API_URL || env.SIGNAL_CLI_REST_URL || "",
    SIGNAL_CLI_REST_URL: env.SIGNAL_API_URL || env.SIGNAL_CLI_REST_URL || "",
    SIGNAL_NUMBER: env.SIGNAL_NUMBER || env.SIGNAL_SENDER || "",
    SIGNAL_SENDER: env.SIGNAL_NUMBER || env.SIGNAL_SENDER || "",
    SIGNAL_RECIPIENT: env.SIGNAL_RECIPIENT || env.SIGNAL_RECIPIENTS || "",
    SIGNAL_RECIPIENTS: env.SIGNAL_RECIPIENT || env.SIGNAL_RECIPIENTS || "",
    SIGNAL_API_TOKEN: env.SIGNAL_API_TOKEN || "",
    ALLOWED_ORIGIN: env.ALLOWED_ORIGIN || ""
  };

  if (!String(workerEnv.ADMIN_API_KEY || "").trim()) {
    console.warn(
      "[AUTH WARNING] ADMIN_API_KEY is empty in standalone mode. X-Admin-Key admin authentication is disabled until ADMIN_API_KEY is set in .env or the process environment."
    );
  }

  // Create HTTP Server
  const server = http.createServer((req, res) => {
    if (serveTornadoList(req, res)) return;
    const url = `http://${req.headers.host || "localhost"}${req.url}`;
    const peerIp = normalizeClientIp(req.socket?.remoteAddress);
    const method = (req.method || "GET").toUpperCase();
    const chunks = [];
    let receivedBytes = 0;
    let settled = false;

    const cleanupRequestListeners = () => {
      req.removeListener("data", onData);
      req.removeListener("end", onEnd);
      req.removeListener("aborted", onAbort);
    };

    const rejectPayloadTooLarge = () => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      cleanupRequestListeners();
      req.pause();

      if (!res.writableEnded && !res.destroyed) {
        if (!res.headersSent) {
          res.statusCode = 413;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Connection", "close");
        }
        res.end(
          JSON.stringify({
            error: "payload_too_large",
            message: `Request body exceeds maximum allowed size of ${MAX_REQUEST_BODY_BYTES} bytes`,
            maxBytes: MAX_REQUEST_BODY_BYTES
          }),
          () => {
            if (!req.destroyed) {
              req.destroy();
            }
          }
        );
      } else if (!req.destroyed) {
        req.destroy();
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      cleanupRequestListeners();
    };

    const onError = (err) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      cleanupRequestListeners();
      if (!res.writableEnded && !res.destroyed) {
        if (!res.headersSent) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Connection", "close");
          res.end(JSON.stringify({ error: "bad_request", message: err?.message || "Request stream error" }));
        } else {
          res.destroy();
        }
      }
    };

    async function forwardToWorker(body) {
      if (settled || res.writableEnded || res.destroyed) return;
      settled = true;
      try {
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (v !== undefined) {
            headers.set(k, Array.isArray(v) ? v.join(", ") : v);
          }
        }

        const webRequest = new Request(url, {
          method,
          headers,
          body,
          duplex: "half"
        });

        const webResponse = await worker.fetch(webRequest, workerEnv, { peerIp });
        if (res.writableEnded || res.destroyed) return;

        res.statusCode = webResponse.status;
        webResponse.headers.forEach((val, key) => {
          res.setHeader(key, val);
        });

        const isNoBodyStatus =
          webResponse.status === 204 ||
          webResponse.status === 304 ||
          (webResponse.status >= 100 && webResponse.status < 200);

        if (isNoBodyStatus || method === "HEAD" || webResponse.body === null) {
          if (webResponse.body) {
            await webResponse.body.cancel().catch(() => {});
          }
          if (res.writableEnded || res.destroyed) return;
          res.end();
          return;
        }

        const rawBytes = new Uint8Array(await webResponse.arrayBuffer());
        if (res.writableEnded || res.destroyed) return;

        let responseBody = rawBytes;
        const alreadyEncoded = webResponse.headers.has("content-encoding");
        const contentType = webResponse.headers.get("content-type");
        if (!alreadyEncoded && rawBytes.byteLength >= MIN_COMPRESS_BYTES && isCompressibleContentType(contentType)) {
          res.setHeader("Vary", appendVaryHeaderValue(res.getHeader("vary"), "Accept-Encoding"));
          const encoding = negotiateContentEncoding(req.headers["accept-encoding"]);
          if (encoding === "br") {
            const compressed = await brotliCompressAsync(rawBytes, BROTLI_COMPRESS_OPTIONS);
            if (res.writableEnded || res.destroyed) return;
            responseBody = compressed;
            res.setHeader("Content-Encoding", "br");
          } else if (encoding === "gzip") {
            const compressed = await gzipAsync(rawBytes);
            if (res.writableEnded || res.destroyed) return;
            responseBody = compressed;
            res.setHeader("Content-Encoding", "gzip");
          }
          if (encoding) {
            const currentEtag = res.getHeader("etag");
            if (typeof currentEtag === "string" && currentEtag.startsWith('"')) {
              res.setHeader("ETag", `W/${currentEtag}`);
            }
          }
        }

        res.setHeader("Content-Length", String(responseBody.byteLength));
        res.end(responseBody);
      } catch (err) {
        console.error("[HTTP ERROR]", err);
        if (!res.headersSent && !res.writableEnded && !res.destroyed) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "internal_server_error", message: err.message }));
        } else if (!res.destroyed) {
          res.destroy();
        }
      }
    }

    const onData = (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      receivedBytes += buf.length;
      if (receivedBytes > MAX_REQUEST_BODY_BYTES) {
        rejectPayloadTooLarge();
        return;
      }
      chunks.push(buf);
    };

    const onEnd = () => {
      if (settled) return;
      cleanupRequestListeners();
      const body = chunks.length > 0 ? Buffer.concat(chunks, receivedBytes) : undefined;
      chunks.length = 0;
      void forwardToWorker(body);
    };

    req.on("error", onError);
    req.on("aborted", onAbort);

    const rawContentLength = req.headers["content-length"];
    if (rawContentLength !== undefined) {
      const lengthText = String(Array.isArray(rawContentLength) ? rawContentLength[0] : rawContentLength).trim();
      const declaredLength = lengthText ? Number(lengthText) : NaN;
      if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BODY_BYTES) {
        rejectPayloadTooLarge();
        return;
      }
    }

    if (method === "GET" || method === "HEAD") {
      req.resume();
      void forwardToWorker(undefined);
      return;
    }

    req.on("data", onData);
    req.on("end", onEnd);
  });

  // Periodic Cron Ingestion Orchestrator
  async function runScheduledIngestion() {
    console.log(`[CRON] Initiating multi-hazard feed ingestion cycle at ${new Date().toISOString()}`);
    try {
      if (typeof storageAdapter?.pruneExpiredIfDue === "function") {
        storageAdapter.pruneExpiredIfDue();
      }
      await worker.scheduled({}, workerEnv, {});
      console.log("[CRON] Hazard feed ingestion completed successfully.");
    } catch (err) {
      console.error("[CRON ERROR] Ingestion cycle failed:", err);
    }
  }

  const cronScheduler = createSingleFlightScheduler(runScheduledIngestion, CRON_INTERVAL_MS);

  // Start Server & Timers
  server.listen(PORT, HOST, () => {
    console.log(`🚀 FarWarn Mission Control running at http://${HOST}:${PORT}`);
    console.log(`   Mode: Standalone Docker / On-Premise Runtime`);
    console.log(`   Cron: Ingestion scheduled every ${CRON_INTERVAL_MS / 1000}s (single-flight)`);

    // Run initial feed ingestion on startup and reschedule after each cycle settles
    if (startCron) {
      void cronScheduler.start();
    }
  });

  // Graceful Shutdown
  let shuttingDown = false;
  function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log("\n[SHUTDOWN] Terminating server gracefully...");
    cronScheduler.stop();
    try {
      sqliteDb?.close();
    } catch {
      // Ignore already-closed database errors during shutdown
    }
    server.close(() => {
      console.log("[SHUTDOWN] HTTP server closed.");
      process.exit(0);
    });
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  return { server, runScheduledIngestion, cronScheduler, env: workerEnv, sqliteDb, shutdown };
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  await startStandaloneServer();
}
