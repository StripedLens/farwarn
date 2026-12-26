// web/tests/api_request.test.js
// Unit tests for centralized apiRequest client: acceptedStatuses (304, 401, 403),
// default error throwing & diagnostic logging, auth/logErrors flags, and custom headers.

import test from "node:test";
import assert from "node:assert/strict";

import { apiRequest, ApiError } from "../src/core/api.js";
import { state } from "../src/core/state.js";
import { DIAGNOSTIC_LOGS } from "../src/core/diagnostics.js";

async function withMockFetch(mockFetch, fn) {
  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  globalThis.fetch = mockFetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = origFetch;
    state.authToken = origToken;
  }
}

test("apiRequest: acceptedStatuses [304] with responseType raw returns Response with ETag and skips throwing/logging", async () => {
  state.authToken = "tok-304";
  const logsBefore = DIAGNOSTIC_LOGS.length;
  let capturedHeaders = null;

  await withMockFetch(
    async (_url, init) => {
      capturedHeaders = init.headers;
      return new Response(null, {
        status: 304,
        headers: { ETag: '"etag-v2"' }
      });
    },
    async () => {
      const res = await apiRequest("/api/alerts", {
        headers: { "If-None-Match": '"etag-v1"' },
        responseType: "raw",
        acceptedStatuses: [304]
      });

      assert.equal(res.status, 304);
      assert.equal(res.headers.get("ETag"), '"etag-v2"');
      assert.equal(capturedHeaders["Authorization"], "Bearer tok-304");
      assert.equal(capturedHeaders["If-None-Match"], '"etag-v1"');
      assert.equal(DIAGNOSTIC_LOGS.length, logsBefore, "Accepted 304 must not emit diagnostic error log");
    }
  );
});

test("apiRequest: acceptedStatuses [304] with default json responseType returns null cleanly", async () => {
  state.authToken = "tok-304-json";
  const logsBefore = DIAGNOSTIC_LOGS.length;

  await withMockFetch(
    async () => new Response(null, { status: 304 }),
    async () => {
      const data = await apiRequest("/api/alerts", { acceptedStatuses: [304] });
      assert.equal(data, null);
      assert.equal(DIAGNOSTIC_LOGS.length, logsBefore);
    }
  );
});

test("apiRequest: default acceptedStatuses [] still throws ApiError and logs diagnostics on non-2xx", async () => {
  state.authToken = "tok-err";
  const logsBefore = DIAGNOSTIC_LOGS.length;

  await withMockFetch(
    async () =>
      new Response(JSON.stringify({ error: "forbidden", message: "No access" }), {
        status: 403,
        headers: { "content-type": "application/json" }
      }),
    async () => {
      await assert.rejects(
        () => apiRequest("/api/admin/users"),
        (err) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 403);
          assert.equal(err.isPermissionError, true);
          assert.equal(err.message, "No access");
          assert.deepEqual(err.details, { error: "forbidden", message: "No access" });
          return true;
        }
      );
      assert.ok(DIAGNOSTIC_LOGS.length > logsBefore, "Unaccepted non-2xx must log a diagnostic error");
    }
  );
});

test("apiRequest: acceptedStatuses [401, 403] with responseType raw allows caller inspection while still rejecting 500", async () => {
  state.authToken = "tok-me";
  const logsBefore = DIAGNOSTIC_LOGS.length;

  await withMockFetch(
    async () =>
      new Response(
        JSON.stringify({
          error: "account_pending_approval",
          message: "Pending admin approval"
        }),
        {
          status: 403,
          headers: { "content-type": "application/json" }
        }
      ),
    async () => {
      const res = await apiRequest("/api/me", {
        responseType: "raw",
        acceptedStatuses: [401, 403]
      });
      assert.equal(res.status, 403);
      const payload = await res.json();
      assert.equal(payload.error, "account_pending_approval");
      assert.equal(DIAGNOSTIC_LOGS.length, logsBefore, "Accepted 403 must not log error");
    }
  );

  await withMockFetch(
    async () =>
      new Response(JSON.stringify({ message: "Server down" }), {
        status: 500,
        headers: { "content-type": "application/json" }
      }),
    async () => {
      await assert.rejects(
        () =>
          apiRequest("/api/me", {
            responseType: "raw",
            acceptedStatuses: [401, 403]
          }),
        (err) => err instanceof ApiError && err.status === 500 && err.message === "Server down"
      );
    }
  );
});

test("apiRequest: auth false and logErrors false omit Authorization and suppress error logs", async () => {
  state.authToken = "should-not-send";
  const logsBefore = DIAGNOSTIC_LOGS.length;
  let capturedHeaders = null;

  await withMockFetch(
    async (_url, init) => {
      capturedHeaders = init.headers;
      return new Response("Unavailable", { status: 503 });
    },
    async () => {
      await assert.rejects(
        () => apiRequest("/api/auth/config", { auth: false, logErrors: false }),
        (err) => err instanceof ApiError && err.status === 503
      );
      assert.equal(capturedHeaders["Authorization"], undefined);
      assert.equal(DIAGNOSTIC_LOGS.length, logsBefore, "logErrors: false must suppress diagnostic logging");
    }
  );
});

test("apiRequest: preserves custom headers like X-Admin-Key alongside Bearer auth and JSON body encoding", async () => {
  state.authToken = "tok-flights";
  let capturedInit = null;

  await withMockFetch(
    async (_url, init) => {
      capturedInit = init;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    },
    async () => {
      const res = await apiRequest("/api/flights?lat=34&lon=-81&radius=50", {
        method: "POST",
        headers: { "X-Admin-Key": "secret-admin-key" },
        body: { ping: 1 }
      });
      assert.deepEqual(res, { ok: true });
      assert.equal(capturedInit.method, "POST");
      assert.equal(capturedInit.headers["Authorization"], "Bearer tok-flights");
      assert.equal(capturedInit.headers["X-Admin-Key"], "secret-admin-key");
      assert.equal(capturedInit.headers["Content-Type"], "application/json");
      assert.equal(capturedInit.body, JSON.stringify({ ping: 1 }));
    }
  );
});
