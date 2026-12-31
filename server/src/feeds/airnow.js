// server/src/feeds/airnow.js
// Ponytail: EPA AirNow AQI observation feed.

import { getAirNowCategoryRank } from "../engine/lifecycle.js";
import { getFacilityCoords } from "../engine/spatial.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { runWithConcurrency } from "../concurrency.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";
import { createFeedResult, summarizePartitionedResult } from "./result.js";

const DEFAULT_AIRNOW_CONCURRENCY = 4;

export async function fetchAirNowAqi(env, config, facilities = []) {
  if (config?.feeds?.airnow?.enabled === false) return createFeedResult([], { status: "ok" });
  const apiKey = env.AIRNOW_API_KEY || config?.feeds?.airnow?.apiKey;
  if (!apiKey || !facilities || facilities.length === 0) return createFeedResult([], { status: "ok" });

  const minAqi = Number(config.airnow?.minAqi ?? FEED_DEFAULTS.airnow.minAqi); // Default: Unhealthy (AQI > 150)
  const matchedAqiAlerts = [];

  // Deduplicate observation queries by rounding coordinates to ~25 mile clusters
  const queryClusters = new Map();
  for (const fac of facilities) {
    const coords = getFacilityCoords(fac);
    if (!coords) continue;

    const clusterKey = `${coords.lat.toFixed(1)},${coords.lon.toFixed(1)}`;
    if (!queryClusters.has(clusterKey)) {
      queryClusters.set(clusterKey, {
        partition: `cluster:${clusterKey}`,
        lat: coords.lat,
        lon: coords.lon,
        facilities: []
      });
    }
    queryClusters.get(clusterKey).facilities.push(fac);
  }

  // Cloudflare subrequest guard: Bound cluster queries to max 10 clusters per invocation
  // to avoid breaching the Cloudflare Workers 50 subrequests limit on multi-facility fleets.
  const boundedClusters = Array.from(queryClusters.values()).slice(0, FEED_DEFAULTS.airnow.maxClustersPerRun);
  if (boundedClusters.length === 0) return createFeedResult([], { status: "ok" });

  const concurrency = Math.max(
    1,
    Math.min(10, Number(config?.feeds?.airnow?.concurrency) || DEFAULT_AIRNOW_CONCURRENCY)
  );

  const clusterResults = await runWithConcurrency(boundedClusters, concurrency, async (cluster) => {
    const url = `${FEED_ENDPOINTS.airnow}?format=application/json&latitude=${cluster.lat}&longitude=${cluster.lon}&distance=${FEED_DEFAULTS.airnow.queryDistanceMiles}&API_KEY=${apiKey}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, FETCH_TIMEOUTS.airnow);
    if (!res.ok) {
      throw new Error(`AirNow API error HTTP ${res.status} (${cluster.partition})`);
    }
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    const alerts = [];
    for (const obs of data) {
      const aqi = Number(obs.AQI);
      if (Number.isNaN(aqi) || aqi < minAqi) continue;

      const pollutant = obs.ParameterName || "Air Quality";
      const category = obs.Category?.Name || "Unhealthy";
      const aqiRank = getAirNowCategoryRank({ Category: obs.Category, aqi });

      alerts.push({
        id: `airnow:${pollutant.toLowerCase().replace(/\W+/g, "_")}:${cluster.lat.toFixed(3)}:${cluster.lon.toFixed(3)}`,
        source: "airnow",
        feedPartition: cluster.partition,
        observedDate: obs.DateObserved,
        observedHour: obs.HourObserved,
        event: `High AQI: ${pollutant} (${aqi} - ${category})`,
        severity: aqi >= 300 ? "Extreme" : aqi >= 200 ? "Severe" : "Moderate",
        aqi,
        aqiRank,
        pollutant,
        category,
        affectedFacilityIds: cluster.facilities.map((f) => f.id)
      });
    }
    return alerts;
  });

  let succeededCount = 0;
  const failedPartitions = [];
  const errors = [];

  for (let i = 0; i < clusterResults.length; i++) {
    const result = clusterResults[i];
    const cluster = boundedClusters[i];
    if (result.status === "fulfilled" && Array.isArray(result.value)) {
      succeededCount++;
      matchedAqiAlerts.push(...result.value);
    } else if (result.status === "rejected") {
      failedPartitions.push(cluster.partition);
      errors.push(result.reason?.message || `AirNow cluster ${cluster.partition} failed`);
    }
  }

  return summarizePartitionedResult(matchedAqiAlerts, { succeededCount, failedPartitions, errors });
}
