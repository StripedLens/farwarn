// server/src/telemetry.js
// Cloudflare Worker Metered Limits and Telemetry Metrics Tracker

import { FETCH_TIMEOUTS, fetchWithTimeout } from "./http.js";
import { countUse } from "./issues.js";

export const cloudflareMetrics = {
  writes: 0,
  reads: 0,
  deletes: 0,
  writesLimit: 1000,
  readsLimit: 100000,
  deletesLimit: 1000,
  runtimeLimitMs: 10,
  lastDurationMs: 0,
  lastLoopTotalMs: 0,
  lastResetDay: new Date().toISOString().slice(0, 10)
};

let cachedLiveStats = null;
let lastLiveStatsFetch = 0;

export function resetLiveCloudflareUsageCache() {
  cachedLiveStats = null;
  lastLiveStatsFetch = 0;
}

export async function fetchLiveCloudflareUsage(env) {
  const token = env?.CLOUDFLARE_API_TOKEN;
  const accountId = env?.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !accountId) return cachedLiveStats;

  const now = Date.now();
  if (cachedLiveStats && now - lastLiveStatsFetch < 60000) {
    return cachedLiveStats;
  }

  const today = new Date().toISOString().slice(0, 10);
  const query = `
    query {
      viewer {
        accounts(filter: { accountTag: "${accountId}" }) {
          kvOperationsAdaptiveGroups(filter: { date_geq: "${today}" }, limit: 10) {
            sum {
              requests
            }
            dimensions {
              actionType
              date
            }
          }
          workersInvocationsAdaptive(filter: { date_geq: "${today}" }, limit: 10) {
            quantiles {
              cpuTimeP50
              cpuTimeP99
            }
            dimensions {
              scriptName
            }
          }
        }
      }
    }
  `;

  try {
    const res = await fetchWithTimeout(
      "https://api.cloudflare.com/client/v4/graphql",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ query })
      },
      FETCH_TIMEOUTS.cloudflareTelemetry
    );

    if (!res.ok) return cachedLiveStats;
    const json = await res.json();
    if (!json || typeof json !== "object") return cachedLiveStats;
    if (Array.isArray(json.errors) && json.errors.length > 0) {
      console.warn(
        "[Telemetry] Live Cloudflare usage query returned GraphQL errors:",
        json.errors[0]?.message || "Unknown GraphQL error"
      );
      return cachedLiveStats;
    }

    const accountData = json.data?.viewer?.accounts?.[0];
    if (!accountData) return cachedLiveStats;

    const groups = Array.isArray(accountData.kvOperationsAdaptiveGroups) ? accountData.kvOperationsAdaptiveGroups : [];
    const workerGroups = Array.isArray(accountData.workersInvocationsAdaptive)
      ? accountData.workersInvocationsAdaptive
      : [];
    if (groups.length === 0 && workerGroups.length === 0) {
      return cachedLiveStats;
    }

    const stats = { reads: 0, writes: 0, deletes: 0, lists: 0, workerCpuMs: 0, isLiveCloudflare: true };
    for (const g of groups) {
      const action = g.dimensions?.actionType;
      const count = Number(g.sum?.requests) || 0;
      if (action === "read") stats.reads += count;
      else if (action === "write") stats.writes += count;
      else if (action === "delete") stats.deletes += count;
      else if (action === "list") stats.lists += count;
    }

    for (const w of workerGroups) {
      const sName = w.dimensions?.scriptName || "";
      if (!sName || sName.includes("region-alerts")) {
        const cpuUs = Number(w.quantiles?.cpuTimeP50) || 0;
        if (cpuUs > 0) {
          stats.workerCpuMs = Math.max(0.1, Math.round((cpuUs / 1000) * 10) / 10);
          break;
        }
      }
    }

    const hasMeasuredUsage =
      stats.reads > 0 || stats.writes > 0 || stats.deletes > 0 || stats.lists > 0 || stats.workerCpuMs > 0;
    if (!hasMeasuredUsage) {
      return cachedLiveStats;
    }

    cachedLiveStats = stats;
    lastLiveStatsFetch = now;
    return stats;
  } catch (err) {
    console.warn("[Telemetry] Live Cloudflare usage query failed:", err.message);
    return cachedLiveStats;
  }
}

/**
 * Today's use of each free Cloudflare allowance, from Cloudflare's own records. They cover the whole account, because
 * the allowances do too. Returns null when they can't be read.
 *
 * @returns {Promise<Array<{ name: string, used: number, limit: number }>|null>}
 */
export async function fetchCloudflareAllowances(env, now = Date.now()) {
  const token = env?.CLOUDFLARE_API_TOKEN;
  const accountId = env?.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !accountId) return null;
  const since = `date_geq: "${new Date(now).toISOString().slice(0, 10)}"`;
  const query = `query { viewer { accounts(filter: { accountTag: "${accountId}" }) {
    kv: kvOperationsAdaptiveGroups(filter: { ${since} }, limit: 100) { sum { requests } dimensions { actionType } }
    worker: workersInvocationsAdaptive(filter: { ${since} }, limit: 100) { sum { requests } }
    objectRequests: durableObjectsInvocationsAdaptiveGroups(filter: { ${since} }, limit: 100) { sum { requests } }
    objectUse: durableObjectsPeriodicGroups(filter: { ${since} }, limit: 100) { sum { rowsRead rowsWritten duration } }
  } } }`;
  const res = await fetchWithTimeout(
    "https://api.cloudflare.com/client/v4/graphql",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query })
    },
    FETCH_TIMEOUTS.cloudflareTelemetry
  );
  if (!res.ok) return null;
  const account = (await res.json())?.data?.viewer?.accounts?.[0];
  if (!account) return null;
  const total = (groups, field, action) =>
    (groups || [])
      .filter((g) => !action || g.dimensions?.actionType === action)
      .reduce((sum, g) => sum + (Number(g.sum?.[field]) || 0), 0);
  return [
    { name: "saves", used: total(account.kv, "requests", "write"), limit: 1000 },
    { name: "reads", used: total(account.kv, "requests", "read"), limit: 100000 },
    { name: "deletes", used: total(account.kv, "requests", "delete"), limit: 1000 },
    { name: "lists", used: total(account.kv, "requests", "list"), limit: 1000 },
    { name: "website requests", used: total(account.worker, "requests"), limit: 100000 },
    { name: "object requests", used: total(account.objectRequests, "requests"), limit: 100000 },
    { name: "object saves", used: total(account.objectUse, "rowsWritten"), limit: 100000 },
    { name: "object reads", used: total(account.objectUse, "rowsRead"), limit: 5000000 },
    { name: "object running time", used: Math.round(total(account.objectUse, "duration")), limit: 13000 }
  ];
}

const RUNS_FOR_MS = 5 * 60 * 1000;
let cachedRuns = { at: 0, value: null };

/**
 * How FarWarn's runs went over the last 24 hours, from Cloudflare's own records: real processing time, and runs that
 * Cloudflare cut off. Returns null when they can't be read.
 *
 * @returns {Promise<{ checks: number, checkMs: number, checksCutOff: number, siteRuns: number, siteMs: number,
 *   siteCutOff: number }|null>}
 */
export async function fetchCloudflareRuns(env, now = Date.now()) {
  const token = env?.CLOUDFLARE_API_TOKEN;
  const accountId = env?.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !accountId) return null;
  if (now - cachedRuns.at < RUNS_FOR_MS) return cachedRuns.value;
  cachedRuns = { at: now, value: cachedRuns.value };
  const since = `datetime_geq: "${new Date(now - 24 * 60 * 60 * 1000).toISOString()}"`;
  const query = `query { viewer { accounts(filter: { accountTag: "${accountId}" }) {
    object: durableObjectsPeriodicGroups(filter: { ${since} }, limit: 100) {
      sum { cpuTime exceededCpuErrors exceededMemoryErrors } }
    timer: workersInvocationsScheduled(filter: { ${since} }, limit: 1000) { scriptName status }
    worker: workersInvocationsAdaptive(filter: { ${since} }, limit: 100) {
      sum { requests } quantiles { cpuTimeP50 } dimensions { scriptName status } }
  } } }`;
  try {
    const res = await fetchWithTimeout(
      "https://api.cloudflare.com/client/v4/graphql",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query })
      },
      FETCH_TIMEOUTS.cloudflareTelemetry
    );
    const json = res.ok ? await res.json() : null;
    const account = json?.data?.viewer?.accounts?.[0];
    if (!account) {
      console.warn("[Telemetry] Couldn't read Cloudflare's run records:", json?.errors?.[0]?.message || res.status);
      return cachedRuns.value;
    }
    const ours = (name) => String(name || "").includes("region-alerts");
    const total = (groups, field) => (groups || []).reduce((sum, g) => sum + (Number(g.sum?.[field]) || 0), 0);
    const site = (account.worker || []).filter((g) => ours(g.dimensions?.scriptName));
    const finished = site.filter((g) => g.dimensions?.status === "success");
    cachedRuns.value = {
      checks: (account.timer || []).filter((r) => ours(r.scriptName)).length,
      checkMs: total(account.object, "cpuTime") / 1000,
      checksCutOff: total(account.object, "exceededCpuErrors") + total(account.object, "exceededMemoryErrors"),
      siteRuns: total(site, "requests"),
      siteMs: Math.max(0, ...finished.map((g) => (Number(g.quantiles?.cpuTimeP50) || 0) / 1000)),
      siteCutOff: total(
        site.filter((g) => String(g.dimensions?.status).startsWith("exceeded")),
        "requests"
      )
    };
  } catch (err) {
    console.warn("[Telemetry] Couldn't read Cloudflare's run records:", err?.message || err);
  }
  return cachedRuns.value;
}

export function resetCloudflareRunsCache() {
  cachedRuns = { at: 0, value: null };
}

export function checkDayRollover() {
  const currentDay = new Date().toISOString().slice(0, 10);
  if (currentDay !== cloudflareMetrics.lastResetDay) {
    cloudflareMetrics.writes = 0;
    cloudflareMetrics.reads = 0;
    cloudflareMetrics.deletes = 0;
    cloudflareMetrics.lastResetDay = currentDay;
    cachedLiveStats = null;
    lastLiveStatsFetch = 0;
  }
}

export function trackKvOp(op, count = 1) {
  checkDayRollover();
  if (op === "put" || op === "write") {
    cloudflareMetrics.writes += count;
    countUse("saves", count);
  } else if (op === "get" || op === "read" || op === "list") {
    cloudflareMetrics.reads += count;
    countUse("reads", count);
  } else if (op === "delete") {
    cloudflareMetrics.deletes += count;
  }
}

export function getTelemetrySnapshot(liveStats = null, options = {}) {
  checkDayRollover();
  const effectiveLive = liveStats || cachedLiveStats;
  const writes = effectiveLive ? Number(effectiveLive.writes) || 0 : cloudflareMetrics.writes;
  const lists = effectiveLive ? Number(effectiveLive.lists) || 0 : 0;
  const reads = effectiveLive ? (Number(effectiveLive.reads) || 0) + lists : cloudflareMetrics.reads;
  const deletes = effectiveLive ? Number(effectiveLive.deletes) || 0 : cloudflareMetrics.deletes;

  const writesPct = Math.round((writes / cloudflareMetrics.writesLimit) * 1000) / 10;
  const readsPct = Math.round((reads / cloudflareMetrics.readsLimit) * 1000) / 10;
  const deletesPct = Math.round((deletes / cloudflareMetrics.deletesLimit) * 1000) / 10;

  const runtimeMs =
    cloudflareMetrics.lastDurationMs > 0
      ? cloudflareMetrics.lastDurationMs
      : effectiveLive?.workerCpuMs > 0
        ? effectiveLive.workerCpuMs
        : 0;

  const storageMode = options?.storageMode || "kv";

  return {
    writes,
    writesLimit: cloudflareMetrics.writesLimit,
    writesPct,
    reads,
    lists,
    readsLimit: cloudflareMetrics.readsLimit,
    readsPct,
    deletes,
    deletesLimit: cloudflareMetrics.deletesLimit,
    deletesPct,
    runtimeMs,
    loopTotalMs: cloudflareMetrics.lastLoopTotalMs || 0,
    runtimeLimitMs: cloudflareMetrics.runtimeLimitMs,
    cutOff: options?.runs ? options.runs.checksCutOff + options.runs.siteCutOff : null,
    isLiveCloudflare: Boolean(effectiveLive?.isLiveCloudflare),
    storageMode,
    day: cloudflareMetrics.lastResetDay,
    timestamp: new Date().toISOString()
  };
}
