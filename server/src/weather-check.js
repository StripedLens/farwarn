// server/src/weather-check.js
// Runs the 5-minute weather check inside a Cloudflare Durable Object when WEATHER_CHECK is bound, and directly in the
// Worker otherwise (older configs, Docker and standalone Node.js). Both paths call the same check.

import { forgetPersistedKvValues } from "./storage/kv.js";

const OBJECT_NAME = "main";
/** A second, separate object of the same class, so map work can never delay a weather check. */
const MAP_OBJECT_NAME = "map-data";
const OBJECT_URL = "https://weather-check";
/** How long to wait for the object before running the check in the Worker. Normal checks take a few seconds. */
export const OBJECT_TIMEOUT_MS = 2 * 60 * 1000;
const TELL_TIMEOUT_MS = 60 * 1000;
/** A check still marked as running after this long is stuck, so the object restarts itself. */
export const STUCK_CHECK_MS = 4 * 60 * 1000;

export const hasWeatherCheckObject = (env) => typeof env?.WEATHER_CHECK?.idFromName === "function";

async function post(namespace, path, body) {
  // The weather services are in the US, so the object is created there
  const stub = namespace.get(namespace.idFromName(OBJECT_NAME), { locationHint: "enam" });
  const res = await stub.fetch(`${OBJECT_URL}/${path}`, { method: "POST", body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Live rotating storms from the map object. NOAA's file is too large for a Worker's processing limit. */
export async function askMapObjectForStorms(env, timeoutMs = 25 * 1000) {
  const namespace = env.WEATHER_CHECK;
  const stub = namespace.get(namespace.idFromName(MAP_OBJECT_NAME), { locationHint: "enam" });
  const res = await withTimeout(stub.fetch(`${OBJECT_URL}/storms`), timeoutMs);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
  return body;
}

/** Gives the object something to keep: "issues" from the website, or the "record" of a check the Worker ran. */
export function tellObject(env, path, body, timeoutMs = TELL_TIMEOUT_MS) {
  return withTimeout(post(env.WEATHER_CHECK, path, body), timeoutMs);
}

async function withTimeout(work, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer after ${timeoutMs / 1000}s`)), timeoutMs);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Starts a weather check. If the object fails it is asked once more: a fresh copy starts in the same place, so it sees
 * what was just saved, and one that is still working answers "busy". After that `runCheck` runs here, because a
 * possible repeat alert is better than a missed one.
 *
 * @returns {Promise<{ status: "done" | "busy", ranIn: "object" | "worker", result?: any }>}
 */
export async function startWeatherCheck(event, env, runCheck, { timeoutMs = OBJECT_TIMEOUT_MS } = {}) {
  const namespace = env?.WEATHER_CHECK;
  let objectError = "";
  if (hasWeatherCheckObject(env)) {
    for (const next of ["trying it again", "running the check in the Worker"]) {
      try {
        const answer = await withTimeout(post(namespace, "run", { forcePoll: event?.forcePoll === true }), timeoutMs);
        if (answer.status === "busy") console.warn("[WEATHER_CHECK] Skipped: another check is still running");
        return { ...answer, ranIn: "object" };
      } catch (err) {
        objectError = String(err?.message || err);
        console.error(`[WEATHER_CHECK] Durable Object failed, ${next}:`, err?.message || err);
      }
    }
  }
  return { status: "done", ranIn: "worker", result: await runCheck(event, env, objectError) };
}

/** Durable Object base class. There is one instance, so checks can never overlap. */
export class WeatherCheckObject {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.startedAt = 0;
  }

  /** Overridden by the exported class with the real check. */
  async runCheck(_event, _env) {
    throw new Error("runCheck is not implemented");
  }

  async fetch(request) {
    if (this.startedAt) {
      if (Date.now() - this.startedAt < STUCK_CHECK_MS) return Response.json({ status: "busy" });
      this.ctx.abort("weather check stuck");
      return new Response(null, { status: 503 });
    }
    this.startedAt = Date.now();
    try {
      const event = await request.json();
      // The website may have changed settings since this object last saved them
      forgetPersistedKvValues();
      return Response.json({ status: "done", result: await this.runCheck(event, this.env) });
    } finally {
      this.startedAt = 0;
    }
  }
}
