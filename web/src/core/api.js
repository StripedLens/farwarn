// web/src/core/api.js
// Centralized HTTP request client with authentication headers, status validation,
// structured error parsing, session/permission guidance, and diagnostics logging.

import { API_BASE } from "../constants.js";
import { state } from "./state.js";
import { logDiagnostic } from "./diagnostics.js";

export class ApiError extends Error {
  constructor(
    message,
    { status = 0, code = "API_ERROR", endpoint = "", method = "GET", isNetworkError = false, details = null } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.endpoint = endpoint;
    this.method = method;
    this.isNetworkError = Boolean(isNetworkError);
    this.isAuthError = status === 401;
    this.isPermissionError = status === 403;
    this.details = details;
  }
}

/**
 * Parse a human-readable error message from a failed HTTP Response (JSON or plain text).
 */
export async function parseErrorResponse(res) {
  const status = res?.status ?? 0;
  const statusText = (res?.statusText || "").trim();
  const fallback = status ? `HTTP ${status}${statusText ? ` ${statusText}` : ""}` : "Request failed";

  if (!res || typeof res.text !== "function") {
    return { message: fallback, code: status ? `HTTP_${status}` : "API_ERROR", details: null };
  }

  let rawText = "";
  try {
    rawText = await res.text();
  } catch {
    return { message: fallback, code: status ? `HTTP_${status}` : "API_ERROR", details: null };
  }

  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    return { message: fallback, code: status ? `HTTP_${status}` : "API_ERROR", details: null };
  }

  const contentType =
    (res.headers && typeof res.headers.get === "function" ? res.headers.get("content-type") : "") || "";
  if (contentType.includes("application/json") || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        const msg = parsed.message || parsed.detail || (typeof parsed.error === "string" ? parsed.error : "");
        const code = typeof parsed.error === "string" ? parsed.error : parsed.code || `HTTP_${status}`;
        return {
          message: msg ? String(msg).trim() : fallback,
          code: String(code),
          details: parsed
        };
      }
    } catch {
      // Fall through to plain-text handling
    }
  }

  // Plain-text or HTML error body — strip tags if HTML and cap length for UI safety
  const plain = trimmed
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const concise = plain.length > 220 ? `${plain.slice(0, 217)}...` : plain;
  return {
    message: concise || fallback,
    code: status ? `HTTP_${status}` : "API_ERROR",
    details: trimmed
  };
}

/**
 * Produce an operator-friendly error message with clear guidance for expired sessions,
 * permission denials, and network/offline failures.
 */
export function formatApiError(err, fallback = "Request failed") {
  if (!err) return fallback;

  if (err.isNetworkError || err.status === 0) {
    return "Network error: unable to reach Mission Control server. Check your connection and retry.";
  }

  if (err.isAuthError || err.status === 401) {
    const detail = err.message && !/^HTTP\s+401/i.test(err.message) ? ` (${err.message})` : "";
    return `Session expired or invalid credentials${detail}. Please sign in again.`;
  }

  if (err.isPermissionError || err.status === 403) {
    const detail =
      err.message && !/^HTTP\s+403/i.test(err.message) ? err.message : "You do not have permission for this action";
    return `Access denied (HTTP 403): ${detail}. Sign in with an authorized account if needed.`;
  }

  const rawMsg = err.message || fallback;
  if (err.status && !rawMsg.includes(String(err.status))) {
    return `${rawMsg} (HTTP ${err.status})`;
  }
  return rawMsg;
}

/**
 * Centralized API request helper.
 * Attaches Authorization header, validates HTTP status codes, parses error payloads,
 * logs failures to diagnostics, and rejects non-OK responses with ApiError.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = "GET",
    headers: customHeaders = {},
    body,
    auth = true,
    responseType = "json",
    signal,
    logErrors = true,
    acceptedStatuses = []
  } = options;

  const url = /^https?:\/\//i.test(path) ? path : `${API_BASE}${path}`;
  const upperMethod = String(method || "GET").toUpperCase();
  const headers = { ...customHeaders };

  if (auth && state.authToken && !headers["Authorization"] && !headers["authorization"]) {
    headers["Authorization"] = `Bearer ${state.authToken}`;
  }

  let finalBody = body;
  if (
    body !== undefined &&
    body !== null &&
    typeof body === "object" &&
    !(typeof FormData !== "undefined" && body instanceof FormData) &&
    !(typeof Blob !== "undefined" && body instanceof Blob) &&
    !(typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams)
  ) {
    finalBody = JSON.stringify(body);
    if (!headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = "application/json";
    }
  }

  const fetchOpts = { method: upperMethod, headers };
  if (finalBody !== undefined) fetchOpts.body = finalBody;
  if (signal) fetchOpts.signal = signal;

  let res;
  try {
    res = await fetch(url, fetchOpts);
  } catch (networkErr) {
    const rawReason = networkErr?.message || "Network request failed";
    const apiErr = new ApiError(rawReason, {
      status: 0,
      code: "NETWORK_ERROR",
      endpoint: path,
      method: upperMethod,
      isNetworkError: true,
      details: rawReason
    });
    if (logErrors) {
      logDiagnostic("error", "API", `${upperMethod} ${path} failed (network): ${rawReason}`);
    }
    throw apiErr;
  }

  const isAcceptedStatus = Array.isArray(acceptedStatuses) && acceptedStatuses.includes(res.status);
  if (!res.ok && !isAcceptedStatus) {
    const parsed = await parseErrorResponse(res);
    const apiErr = new ApiError(parsed.message, {
      status: res.status,
      code: parsed.code,
      endpoint: path,
      method: upperMethod,
      isNetworkError: false,
      details: parsed.details
    });
    if (logErrors) {
      logDiagnostic("error", "API", `${upperMethod} ${path} failed (HTTP ${res.status}): ${parsed.message}`);
    }
    throw apiErr;
  }

  if (responseType === "raw") {
    return res;
  }
  if (responseType === "text") {
    return typeof res.text === "function" ? await res.text() : "";
  }
  if (res.status === 204 || res.status === 304) {
    return null;
  }

  if (typeof res.text !== "function") {
    return typeof res.json === "function" ? await res.json() : null;
  }

  const text = await res.text();
  if (!text || !text.trim()) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
