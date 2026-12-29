// server/src/weather-check.js
// Runs the 5-minute weather check inside a Cloudflare Durable Object when WEATHER_CHECK is bound, and directly in the
// Worker otherwise (older configs, Docker and standalone Node.js). Both paths call the same check.

import { forgetPersistedKvValues } from "./storage/kv.js";

const OBJECT_NAME = "main";
const OBJECT_URL = "https://weather-check/run";
/** How long to wait for the object before running the check in the Worker. Normal checks take a few seconds. */
export const OBJECT_TIMEOUT_MS = 2 * 60 * 1000;
/** A check still marked as running after this long is stuck, so the object restarts itself. */
export const STUCK_CHECK_MS = 4 * 60 * 1000;

/**
 * Starts a weather check, falling back to `runCheck` if the object doesn't answer: a possible repeat alert is better
 * than a missed one.
 *
 * @returns {Promise<{ status: "done" | "busy", ranIn: "object" | "worker", result?: any }>}
 */
export async function startWeatherCheck(event, env, runCheck, { timeoutMs = OBJECT_TIMEOUT_MS } = {}) {
  const namespace = env?.WEATHER_CHECK;
  if (namespace && typeof namespace.idFromName === "function") {
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer after ${timeoutMs / 1000}s`)), timeoutMs);
      });
      const ask = async () => {
        // The weather services are in the US, so the object is created there
        const stub = namespace.get(namespace.idFromName(OBJECT_NAME), { locationHint: "enam" });
        const res = await stub.fetch(OBJECT_URL, {
          method: "POST",
          body: JSON.stringify({ forcePoll: event?.forcePoll === true })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      };
      const answer = await Promise.race([ask(), timeout]);
      if (answer.status === "busy") console.warn("[WEATHER_CHECK] Skipped: another check is still running");
      return { ...answer, ranIn: "object" };
    } catch (err) {
      console.error("[WEATHER_CHECK] Durable Object failed, running the check in the Worker:", err?.message || err);
    } finally {
      clearTimeout(timer);
    }
  }
  return { status: "done", ranIn: "worker", result: await runCheck(event, env) };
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
