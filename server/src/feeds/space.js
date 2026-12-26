// server/src/feeds/space.js
// Ponytail: NOAA Space Weather Prediction Center (SWPC) alerts parser.

import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";
import { createFeedResult } from "./result.js";

const SWPC_STORM_TYPES = Object.freeze({
  G: "Geomagnetic Storm",
  R: "Radio Blackout",
  S: "Solar Radiation Storm"
});

const SWPC_HEADER_RE = /^\s*(?:(?:EXTENDED|CONTINUED)\s+)?(WARNING|WATCH|ALERT):\s*(.+)$/im;
const SWPC_NOAA_SCALE_RE = /^\s*NOAA\s+Scale:\s*([GRS][1-5])\b/im;
const SWPC_HIGH_IMPACT_SCALE_RE = /\b([GRS][3-5])\b/i;

export function normalizeSwpcUtcTimestamp(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const isoLike = trimmed.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}(?:\.\d+)?)/, "$1T$2");
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(isoLike)) {
    return isoLike;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(isoLike)) {
    return `${isoLike}Z`;
  }
  return isoLike;
}

function parseSwpcAlertMessage(message) {
  if (typeof message !== "string" || !message) return null;

  const headerMatch = message.match(SWPC_HEADER_RE);
  if (!headerMatch) return null;

  const alertType = headerMatch[1].toUpperCase();
  const headerBody = headerMatch[2].trim();

  let rawScale = null;
  const scaleLineMatch = message.match(SWPC_NOAA_SCALE_RE);
  if (scaleLineMatch) {
    rawScale = scaleLineMatch[1].toUpperCase();
    if (!SWPC_HIGH_IMPACT_SCALE_RE.test(rawScale)) return null;
  } else {
    const headerScaleMatch = headerBody.match(SWPC_HIGH_IMPACT_SCALE_RE);
    if (!headerScaleMatch) return null;
    rawScale = headerScaleMatch[1].toUpperCase();
  }

  const stormType = SWPC_STORM_TYPES[rawScale[0]];
  if (!stormType) return null;

  return { alertType, stormType, scale: rawScale };
}

export async function fetchSpaceWeather(config) {
  if (config?.feeds?.space?.enabled === false) return createFeedResult([], { status: "ok" });
  const url = FEED_ENDPOINTS.space;
  try {
    const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, FETCH_TIMEOUTS.space);
    if (!res.ok) {
      return createFeedResult([], {
        status: "failed",
        failedPartitions: ["space"],
        errors: [`Space Weather API error HTTP ${res.status}`]
      });
    }
    const alerts = await res.json();
    if (!Array.isArray(alerts)) return createFeedResult([], { status: "ok" });

    const criticalAlerts = [];
    const now = Date.now();
    const maxAlertAgeMs = FEED_DEFAULTS.space.maxAlertAgeHours * 3600 * 1000;

    for (const item of alerts) {
      const normalizedIssueDatetime = normalizeSwpcUtcTimestamp(item?.issue_datetime);
      const issueTime = normalizedIssueDatetime ? Date.parse(normalizedIssueDatetime) : Number.NaN;
      // Only process alerts with valid timestamps issued in the last 4 hours (UTC)
      if (!Number.isFinite(issueTime) || now - issueTime > maxAlertAgeMs) continue;

      const message = item?.message || "";
      // Match high-impact storm levels: G3-G5 (Geomagnetic), R3-R5 (Radio), S3-S5 (Radiation)
      const parsed = parseSwpcAlertMessage(message);

      if (parsed) {
        const { alertType, stormType, scale } = parsed;
        criticalAlerts.push({
          id: `swpc:${item.product_id || issueTime}`,
          source: "swpc",
          feedPartition: "space",
          event: `Space Weather ${alertType}: ${stormType} (${scale})`,
          severity: scale.endsWith("5") ? "Extreme" : "Severe",
          description: message.substring(0, 300),
          scale,
          issueTime: normalizedIssueDatetime,
          // Space weather impacts all enterprise facilities globally
          isBasinWide: true
        });
      }
    }

    return createFeedResult(criticalAlerts, { status: "ok" });
  } catch (err) {
    return createFeedResult([], {
      status: "failed",
      failedPartitions: ["space"],
      errors: [err?.message || "Space Weather fetch failed"]
    });
  }
}
