// web/src/auth/interceptor.js
// Global same-origin /api/* HTTP 401 interceptor with single-flight token refresh and at-most-once retry.

const AUTH_RETRY_FLAG = "__authRetried";

/**
 * Extracts a URL string from a fetch input (string, URL, or Request).
 */
export function extractRequestUrl(input) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  if (input && typeof input === "object" && typeof input.url === "string") return input.url;
  return "";
}

function getHeaderValue(headers, targetName) {
  if (!headers) return "";
  const lower = targetName.toLowerCase();
  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    return headers.get(targetName) || "";
  }
  if (Array.isArray(headers)) {
    for (const entry of headers) {
      if (Array.isArray(entry) && String(entry[0] || "").toLowerCase() === lower) {
        return String(entry[1] || "");
      }
    }
    return "";
  }
  if (typeof headers === "object") {
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower) return String(v || "");
    }
  }
  return "";
}

/**
 * Reads the Authorization header from init.headers (taking precedence) or Request.headers.
 */
export function getAuthorizationHeader(input, init) {
  const fromInit = getHeaderValue(init?.headers, "authorization");
  if (fromInit) return fromInit.trim();
  if (input && typeof input === "object" && input.headers) {
    return getHeaderValue(input.headers, "authorization").trim();
  }
  return "";
}

/**
 * Returns true if the request is a same-origin /api/* call (excluding /api/auth/config)
 * carrying an Authorization header.
 */
export function shouldInterceptAuthRequest(input, init, origin) {
  if (!origin) return false;
  if (init && init[AUTH_RETRY_FLAG]) return false;

  const authHeader = getAuthorizationHeader(input, init);
  if (!authHeader) return false;

  const rawUrl = extractRequestUrl(input);
  if (!rawUrl) return false;

  let parsed;
  try {
    parsed = new URL(rawUrl, origin);
  } catch {
    return false;
  }

  if (parsed.origin !== origin) return false;
  if (!parsed.pathname.startsWith("/api/")) return false;
  if (parsed.pathname === "/api/auth/config") return false;
  return true;
}

function buildRetryArgs(input, init, clonedRequest, freshToken) {
  const baseHeaders = init?.headers
    ? new Headers(init.headers)
    : clonedRequest?.headers
      ? new Headers(clonedRequest.headers)
      : new Headers();
  baseHeaders.set("Authorization", `Bearer ${freshToken}`);

  if (clonedRequest) {
    const nextInit = { ...(init || {}), headers: baseHeaders };
    delete nextInit[AUTH_RETRY_FLAG];
    return [new Request(clonedRequest, nextInit)];
  }

  const nextInit = { ...(init || {}), headers: baseHeaders, [AUTH_RETRY_FLAG]: true };
  return [input, nextInit];
}

function markAuthRefreshAttempted(res) {
  if (!res || typeof res !== "object") return;
  try {
    Object.defineProperty(res, "__authRefreshAttempted", {
      value: true,
      configurable: true
    });
  } catch {
    // Ignore non-extensible response objects
  }
}

/**
 * Wraps a fetch function with automatic single-flight 401 token refresh and at-most-once retry.
 */
export function createAuthFetchWrapper(origFetch, deps = {}) {
  const {
    getOrigin = () => (typeof window !== "undefined" ? window.location.origin : ""),
    getAuthToken = () => "",
    refreshToken = async () => null,
    onSessionExpired = () => {},
    onResponse = () => {}
  } = deps;

  return async function authInterceptedFetch(...args) {
    const [input, init] = args;
    const origin = getOrigin();
    const eligible = shouldInterceptAuthRequest(input, init, origin);
    const clonedRequest = eligible && typeof Request !== "undefined" && input instanceof Request ? input.clone() : null;

    let res = await origFetch.apply(this, args);

    if (eligible && res && res.status === 401) {
      const requestAuth = getAuthorizationHeader(input, init);
      const requestBearer = requestAuth.replace(/^Bearer\s+/i, "").trim();

      let freshToken = null;
      const currentToken = String(getAuthToken() || "").trim();
      if (currentToken && requestBearer && currentToken !== requestBearer) {
        // Another concurrent request already refreshed the token while this request was in flight
        freshToken = currentToken;
      } else {
        try {
          freshToken = await refreshToken();
        } catch {
          freshToken = null;
        }
      }

      if (freshToken) {
        const retryArgs = buildRetryArgs(input, init, clonedRequest, freshToken);
        res = await origFetch.apply(this, retryArgs);
      }

      if (!freshToken || (res && res.status === 401)) {
        markAuthRefreshAttempted(res);
        onSessionExpired("Your session has expired. Please sign in again to resume live hazard updates.");
      }
    }

    try {
      onResponse(res);
    } catch {
      // Non-blocking response observer
    }

    return res;
  };
}
