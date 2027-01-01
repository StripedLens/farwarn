// server/src/http.js
// Ponytail: Shared zero-dependency HTTP timeout helper with AbortSignal.timeout and AbortController fallback.

import { countUse } from "./issues.js";
import { isIpLiteral, stripIpv6Brackets } from "./security/outbound.js";

const NATIVE_FETCH = typeof globalThis.fetch === "function" ? globalThis.fetch : null;
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);
const NULL_BODY_STATUS_CODES = new Set([204, 205, 304]);

export const DEFAULT_FETCH_TIMEOUT_MS = 12000;

export const FETCH_TIMEOUTS = Object.freeze({
  // Single-request / primary hazard feeds (10s - 15s)
  nws: 12000,
  usgs: 12000,
  spc: 12000,
  space: 10000,
  nifc: 15000,
  tsunami: 10000,
  tsunamiCap: 3500,
  ipaws: 12000,

  // Multi-request / fanout / sub-resource hazard feeds
  nhc: 12000,
  nhcAsset: 8000,
  stormModels: 20000,
  airnow: 8000,
  rivers: 8000,
  tidesStations: 10000,
  tides: 8000,
  ndbc: 8000,

  // Retry-loop feeds (shorter per-attempt budget)
  wpc: 7000,

  // On-demand map layers & flight lookups
  flights: 6000,
  thermalHotspots: 10000,
  stormRotation: 10000,

  // Outbound HTTP alert dispatchers (matches SMTP sock.setTimeout(15000))
  dispatch: 15000,

  // Auth, release metadata, geocoding, and telemetry APIs
  authJwks: 8000,
  githubApi: 10000,
  githubDownload: 30000,
  censusGeocode: 25000,
  cloudflareTelemetry: 8000
});

export const DISPATCH_RETRY_DEFAULTS = Object.freeze({
  maxRetries: 2,
  backoffMs: Object.freeze([500, 1500]),
  maxRetryAfterMs: 3000
});

const RETRYABLE_NETWORK_ERROR_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "EPIPE",
  "ENOTFOUND",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_SOCKET"
]);

export function isRetryableHttpStatus(status) {
  const code = Number(status);
  return code === 429 || (code >= 500 && code <= 599);
}

export function createHttpError(message, status, retryable = isRetryableHttpStatus(status)) {
  const err = new Error(message);
  if (Number.isFinite(Number(status))) {
    err.httpStatus = Number(status);
  }
  err.retryable = Boolean(retryable);
  return err;
}

export function isRetryableError(err) {
  if (!err || typeof err !== "object") return false;
  if (err.retryable === false) return false;
  if (err.retryable === true) return true;
  if (Number.isFinite(Number(err.httpStatus))) {
    return isRetryableHttpStatus(err.httpStatus);
  }
  if (err.name === "TimeoutError" || err.name === "AbortError") {
    return true;
  }
  if (err.code && RETRYABLE_NETWORK_ERROR_CODES.has(String(err.code))) {
    return true;
  }
  if (err.cause && typeof err.cause === "object" && isRetryableError(err.cause)) {
    return true;
  }
  if (err.name === "TypeError") {
    const msg = String(err.message || "").toLowerCase();
    if (msg.includes("fetch") || msg.includes("network") || msg.includes("socket") || msg.includes("terminated")) {
      return true;
    }
  }
  const msg = String(err.message || "");
  if (/\bHTTP\s+(?:429|5\d{2})\b/i.test(msg)) return true;
  if (/\bHTTP\s+4\d{2}\b/i.test(msg)) return false;
  if (/timed?\s*out|econnreset|econnrefused|network\s+error|socket\s+error/i.test(msg)) return true;
  return false;
}

export function parseRetryAfterMs(retryAfterHeader, nowMs = Date.now()) {
  if (retryAfterHeader === null || retryAfterHeader === undefined) return null;
  const raw = String(retryAfterHeader).trim();
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const secs = Number(raw);
    return Number.isFinite(secs) && secs >= 0 ? Math.round(secs * 1000) : null;
  }
  const parsedDate = Date.parse(raw);
  if (Number.isFinite(parsedDate)) {
    return Math.max(0, parsedDate - nowMs);
  }
  return null;
}

function resolveBackoffSchedule(backoffMs) {
  const override = globalThis.__DISPATCH_RETRY_BACKOFF_MS;
  if (Array.isArray(override) && override.length > 0) {
    return override.map((v) => Math.max(0, Number(v) || 0));
  }
  if (override !== undefined && override !== null && Number.isFinite(Number(override)) && Number(override) >= 0) {
    return [Number(override)];
  }
  const baseSchedule =
    Array.isArray(backoffMs) && backoffMs.length > 0
      ? backoffMs.map((v) => Math.max(0, Number(v) || 0))
      : DISPATCH_RETRY_DEFAULTS.backoffMs;
  const timeoutOverrideMs = Number(globalThis.__FETCH_TIMEOUT_OVERRIDE_MS);
  if (Number.isFinite(timeoutOverrideMs) && timeoutOverrideMs > 0) {
    return baseSchedule.map((v) => Math.min(v, timeoutOverrideMs));
  }
  return baseSchedule;
}

function sleepMs(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function executeFetchWithRetry(
  fetchFn,
  url,
  options = {},
  timeoutMs = FETCH_TIMEOUTS.dispatch,
  retryOptions = {}
) {
  const maxRetries = Math.max(
    0,
    Math.min(
      DISPATCH_RETRY_DEFAULTS.maxRetries,
      Number.isFinite(Number(retryOptions.maxRetries))
        ? Math.floor(Number(retryOptions.maxRetries))
        : DISPATCH_RETRY_DEFAULTS.maxRetries
    )
  );
  const backoffSchedule = resolveBackoffSchedule(retryOptions.backoffMs);
  const maxRetryAfterMs = Number.isFinite(Number(retryOptions.maxRetryAfterMs))
    ? Math.max(0, Number(retryOptions.maxRetryAfterMs))
    : DISPATCH_RETRY_DEFAULTS.maxRetryAfterMs;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) countUse("retries");
    try {
      const res = await fetchFn(url, options, timeoutMs);
      if (res.ok || !isRetryableHttpStatus(res.status) || attempt === maxRetries) {
        return res;
      }

      const retryAfterHeader = res.headers?.get?.("Retry-After") ?? res.headers?.get?.("retry-after") ?? null;
      const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
      if (retryAfterMs !== null && retryAfterMs > maxRetryAfterMs) {
        // Retry-After exceeds inline retry budget; return immediately so scheduled cycle retries later.
        return res;
      }

      const defaultDelay = backoffSchedule[Math.min(attempt, backoffSchedule.length - 1)] ?? 500;
      const waitMs = retryAfterMs !== null ? Math.min(maxRetryAfterMs, retryAfterMs) : defaultDelay;
      res.body?.cancel?.().catch(() => {});
      await sleepMs(waitMs);
    } catch (err) {
      if (!isRetryableError(err) || attempt === maxRetries) {
        throw err;
      }
      const defaultDelay = backoffSchedule[Math.min(attempt, backoffSchedule.length - 1)] ?? 500;
      await sleepMs(defaultDelay);
    }
  }
}

/**
 * Executes an outbound HTTP fetch with bounded exponential backoff retries for transient
 * HTTP 429, HTTP 5xx, timeout, and transient network errors.
 * Respects Retry-After headers when they fit inside the configured retry budget.
 */
export async function fetchWithRetry(url, options = {}, timeoutMs = FETCH_TIMEOUTS.dispatch, retryOptions = {}) {
  return await executeFetchWithRetry(fetchWithTimeout, url, options, timeoutMs, retryOptions);
}

/**
 * Executes a DNS-pinned outbound HTTP fetch with bounded exponential backoff retries for transient
 * HTTP 429, HTTP 5xx, timeout, and transient network errors.
 * Calls `fetchPinnedWithTimeout` on every attempt so pinned DNS lookup and redirect refusal stay active.
 */
export async function fetchPinnedWithRetry(url, options = {}, timeoutMs = FETCH_TIMEOUTS.dispatch, retryOptions = {}) {
  return await executeFetchWithRetry(fetchPinnedWithTimeout, url, options, timeoutMs, retryOptions);
}

/**
 * `redirect: "error"` without relying on the runtime for it: Cloudflare Workers rejects that value
 * as "Invalid redirect value" on compatibility dates before it was supported. Redirects are requested
 * as "manual" and refused here, so the redirect target is never contacted.
 */
export async function fetchRefusingRedirects(url, init = {}, fetchImpl = fetch) {
  countUse("webRequests");
  if (init?.redirect !== "error") return await fetchImpl(url, init);
  const res = await fetchImpl(url, { ...init, redirect: "manual" });
  if (REDIRECT_STATUS_CODES.has(res.status) || res.type === "opaqueredirect") {
    res.body?.cancel?.().catch(() => {});
    throw createHttpError(
      `Unexpected redirect refused (HTTP ${res.status}, ${formatTargetHost(url)})`,
      res.status,
      false
    );
  }
  return res;
}

function formatTargetHost(url) {
  try {
    return new URL(String(url)).host || String(url).slice(0, 80);
  } catch {
    return String(url).slice(0, 80);
  }
}

function createTimeoutError(url, timeoutMs, cause) {
  const host = formatTargetHost(url);
  const err = new Error(`Request timed out after ${timeoutMs}ms (${host})`);
  err.name = "TimeoutError";
  err.code = "ETIMEDOUT";
  if (cause !== undefined) {
    err.cause = cause;
  }
  return err;
}

function resolveEffectiveTimeoutMs(timeoutMs) {
  const overrideMs = Number(globalThis.__FETCH_TIMEOUT_OVERRIDE_MS);
  if (Number.isFinite(overrideMs) && overrideMs > 0) {
    return overrideMs;
  }
  const parsed = Number(timeoutMs);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_FETCH_TIMEOUT_MS;
}

/**
 * Executes an outbound HTTP fetch bounded by a per-request timeout signal.
 * Uses AbortSignal.timeout() when available and falls back to AbortController + setTimeout
 * with guaranteed timer cleanup in finally.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
  const effectiveTimeoutMs = resolveEffectiveTimeoutMs(timeoutMs);
  const { signal: callerSignal, ...restOptions } = options || {};
  const hasAbortSignalTimeout = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function";

  if (hasAbortSignalTimeout && !callerSignal) {
    const timeoutSignal = AbortSignal.timeout(effectiveTimeoutMs);
    try {
      return await fetchRefusingRedirects(url, { ...restOptions, signal: timeoutSignal });
    } catch (err) {
      if (timeoutSignal.aborted || err?.name === "TimeoutError") {
        throw createTimeoutError(url, effectiveTimeoutMs, err);
      }
      throw err;
    }
  }

  if (hasAbortSignalTimeout && callerSignal && typeof AbortSignal.any === "function") {
    const timeoutSignal = AbortSignal.timeout(effectiveTimeoutMs);
    const combinedSignal = AbortSignal.any([callerSignal, timeoutSignal]);
    try {
      return await fetchRefusingRedirects(url, { ...restOptions, signal: combinedSignal });
    } catch (err) {
      if (timeoutSignal.aborted && !callerSignal.aborted) {
        throw createTimeoutError(url, effectiveTimeoutMs, err);
      }
      throw err;
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort(callerSignal.reason);

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(createTimeoutError(url, effectiveTimeoutMs));
  }, effectiveTimeoutMs);

  try {
    return await fetchRefusingRedirects(url, { ...restOptions, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw createTimeoutError(url, effectiveTimeoutMs, err);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener("abort", onCallerAbort);
    }
  }
}

function normalizeRequestHeaders(rawHeaders) {
  const out = {};
  if (!rawHeaders) return out;
  if (rawHeaders instanceof Headers) {
    for (const [key, value] of rawHeaders.entries()) {
      out[key] = value;
    }
    return out;
  }
  if (Array.isArray(rawHeaders)) {
    for (const entry of rawHeaders) {
      if (Array.isArray(entry) && entry.length >= 2) {
        out[String(entry[0])] = String(entry[1]);
      }
    }
    return out;
  }
  if (typeof rawHeaders === "object") {
    for (const [key, value] of Object.entries(rawHeaders)) {
      if (value !== undefined && value !== null) {
        out[key] = String(value);
      }
    }
  }
  return out;
}

function normalizeRequestBody(body) {
  if (body === undefined || body === null) return null;
  if (typeof body === "string") return Buffer.from(body, "utf8");
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (body instanceof URLSearchParams) return Buffer.from(body.toString(), "utf8");
  return Buffer.from(String(body), "utf8");
}

function createAbortError(reason) {
  if (reason instanceof Error) return reason;
  if (typeof DOMException !== "undefined") {
    return new DOMException(typeof reason === "string" ? reason : "The operation was aborted.", "AbortError");
  }
  const err = new Error(typeof reason === "string" ? reason : "The operation was aborted.");
  err.name = "AbortError";
  return err;
}

async function nodePinnedRequest(url, options, timeoutMs) {
  const parsedUrl = new URL(String(url));
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new TypeError(`Unsupported protocol for pinned request: ${parsedUrl.protocol}`);
  }

  const { lookup, signal: callerSignal, method = "GET", headers: rawHeaders, body, redirect = "error" } = options || {};

  if (callerSignal?.aborted) {
    throw createAbortError(callerSignal.reason);
  }

  const isHttps = parsedUrl.protocol === "https:";
  const transport = isHttps ? await import("node:https") : await import("node:http");
  const requestFn = transport.default?.request ?? transport.request;

  const hostname = stripIpv6Brackets(parsedUrl.hostname);
  const headers = normalizeRequestHeaders(rawHeaders);
  const payload = normalizeRequestBody(body);

  if (payload !== null && !Object.keys(headers).some((k) => k.toLowerCase() === "content-length")) {
    headers["Content-Length"] = String(payload.byteLength);
  }

  const reqOptions = {
    protocol: parsedUrl.protocol,
    hostname,
    port: parsedUrl.port ? Number(parsedUrl.port) : undefined,
    path: `${parsedUrl.pathname}${parsedUrl.search}`,
    method: String(method).toUpperCase(),
    headers,
    lookup
  };

  if (isHttps) {
    reqOptions.rejectUnauthorized = true;
    if (!isIpLiteral(hostname)) {
      reqOptions.servername = hostname;
    }
  }

  return await new Promise((resolve, reject) => {
    let settled = false;
    let timedOut = false;

    const cleanup = () => {
      clearTimeout(timer);
      if (callerSignal) {
        callerSignal.removeEventListener("abort", onCallerAbort);
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const succeed = (response) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(response);
    };

    const req = requestFn(reqOptions, (res) => {
      const statusCode = res.statusCode || 200;

      if (REDIRECT_STATUS_CODES.has(statusCode) && redirect !== "manual") {
        res.destroy();
        fail(new TypeError(`Unexpected redirect response (HTTP ${statusCode}) for pinned outbound request.`));
        return;
      }

      const chunks = [];
      res.on("data", (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      res.on("error", (err) => {
        if (timedOut) {
          fail(createTimeoutError(url, timeoutMs, err));
        } else {
          fail(err);
        }
      });
      res.on("end", () => {
        const responseHeaders = new Headers();
        for (const [key, value] of Object.entries(res.headers || {})) {
          if (value === undefined) continue;
          if (Array.isArray(value)) {
            for (const item of value) {
              responseHeaders.append(key, String(item));
            }
          } else {
            responseHeaders.set(key, String(value));
          }
        }

        const responseBody = NULL_BODY_STATUS_CODES.has(statusCode) ? null : Buffer.concat(chunks);
        succeed(
          new Response(responseBody, {
            status: statusCode,
            statusText: res.statusMessage || "",
            headers: responseHeaders
          })
        );
      });
    });

    const onCallerAbort = () => {
      const abortErr = createAbortError(callerSignal.reason);
      req.destroy(abortErr);
      fail(abortErr);
    };

    if (callerSignal) {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      const timeoutErr = createTimeoutError(url, timeoutMs);
      req.destroy(timeoutErr);
      fail(timeoutErr);
    }, timeoutMs);

    req.on("error", (err) => {
      if (timedOut) {
        fail(createTimeoutError(url, timeoutMs, err));
      } else {
        fail(err);
      }
    });

    if (payload !== null) {
      req.write(payload);
    }
    req.end();
  });
}

/**
 * Executes an outbound HTTP fetch bounded by a per-request timeout signal while pinning
 * Node.js socket connections to pre-validated IP addresses via a custom `lookup` callback.
 * Preserves `redirect: "error"` semantics and SNI TLS certificate verification.
 * Fails closed in Node.js when `options.lookup` is omitted and `globalThis.fetch` is native.
 * Falls back to `fetchWithTimeout` on non-Node runtimes or when `globalThis.fetch` is mocked.
 */
export async function fetchPinnedWithTimeout(url, options = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
  const effectiveTimeoutMs = resolveEffectiveTimeoutMs(timeoutMs);
  const { lookup, ...restOptions } = options || {};
  const isNodeRuntime = typeof process !== "undefined" && Boolean(process.versions?.node);
  const isCustomFetch = typeof globalThis.fetch === "function" && globalThis.fetch !== NATIVE_FETCH;

  if (isNodeRuntime && !isCustomFetch) {
    if (typeof lookup !== "function") {
      const err = new TypeError("fetchPinnedWithTimeout requires a pinned lookup callback in Node.js.");
      err.retryable = false;
      throw err;
    }
    return await nodePinnedRequest(url, { ...restOptions, lookup }, effectiveTimeoutMs);
  }

  return await fetchWithTimeout(url, restOptions, effectiveTimeoutMs);
}
