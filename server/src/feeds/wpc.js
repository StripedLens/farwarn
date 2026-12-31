// server/src/feeds/wpc.js
// Ponytail: NOAA Weather Prediction Center (WPC) Excessive Rainfall Outlook (ERO) parser.

import { matchFacilitiesToGeometry } from "../engine/spatial.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";

export const WPC_RISK_LEVELS = {
  MRGL: { level: 1, label: "Marginal Risk (Level 1)", color: "#7FE57F", prob: "5% - 15%" },
  SLGT: { level: 2, label: "Slight Risk (Level 2)", color: "#FFE066", prob: "15% - 40%" },
  MDT: { level: 3, label: "Moderate Risk (Level 3)", color: "#FF4500", prob: "40% - 70%" },
  HIGH: { level: 4, label: "High Risk (Level 4)", color: "#FF00FF", prob: "> 70%" }
};

/**
 * Normalizes risk label variants (e.g. "Marginal", "MRGL", "SLIGHT", "SLGT")
 */
function normalizeRiskCode(raw) {
  if (!raw) return "";
  const upper = String(raw).trim().toUpperCase();
  if (upper.startsWith("MARG") || upper === "MRGL") return "MRGL";
  if (upper.startsWith("SLIG") || upper === "SLGT") return "SLGT";
  if (upper.startsWith("MOD") || upper === "MDT") return "MDT";
  if (upper.startsWith("HIGH")) return "HIGH";
  return upper;
}

/**
 * Safely parses UTC dates from ISO strings or NOAA MapServer timestamps ("YYYY-MM-DD HH:mm:ss")
 */
function parseIsoUtc(dtStr) {
  if (!dtStr) return null;
  const str = String(dtStr).trim();
  if (str.includes("T")) {
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(str)) {
    const d = new Date(`${str.replace(/\s+/, "T")}Z`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const WPC_URLS = [FEED_ENDPOINTS.wpc];

export async function fetchWpcOutlooks(config = {}, facilities = []) {
  if (config?.feeds?.wpc?.enabled === false || !facilities || facilities.length === 0) return [];
  const minRiskLevel = Number(
    config.wpc?.minRiskLevel ?? config.feeds?.wpc?.minRiskLevel ?? FEED_DEFAULTS.wpc.minRiskLevel
  ); // Default to Slight (Level 2+)

  let res = null;
  let lastErr = null;

  const userAgent = config?.nws?.contactEmail
    ? `(RegionAlertsMissionControl/2.0, ${config.nws.contactEmail})`
    : `(RegionAlertsMissionControl/2.0, unattended-system@alerts.local)`;

  for (const url of WPC_URLS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetchWithTimeout(
          url,
          {
            headers: {
              "User-Agent": userAgent,
              Accept: "application/geo+json, application/json"
            }
          },
          FETCH_TIMEOUTS.wpc
        );
        if (response.ok) {
          res = response;
          break;
        }
        const errText = await response.text().catch(() => "");
        lastErr = new Error(`WPC ERO API error HTTP ${response.status} from ${url}: ${errText.slice(0, 100)}`);
        if (response.status >= 500 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        break;
      } catch (err) {
        lastErr = new Error(`WPC ERO fetch threw for ${url}: ${err.message}`);
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    }
    if (res) break;
  }

  if (!res) {
    throw lastErr || new Error("WPC ERO API unavailable");
  }

  const data = await res.json();
  const features = data.features || [];
  const matchedOutlooksMap = new Map();

  for (const feat of features) {
    const props = feat.properties || {};
    const rawRisk = props.outlook || props.OUTLOOK || props.LABEL || props.RISK || props.LABEL2 || "";
    const riskCode = normalizeRiskCode(rawRisk);
    const riskInfo = WPC_RISK_LEVELS[riskCode];

    if (!riskInfo || riskInfo.level < minRiskLevel) continue;

    const wpcBufferMiles = config?.wpc?.bufferMiles ?? FEED_DEFAULTS.wpc.bufferMiles;
    const impactedFacilities = matchFacilitiesToGeometry(facilities, feat.geometry, wpcBufferMiles);

    if (impactedFacilities.length > 0) {
      const rawDate = (
        props.end_time ||
        props.END_TIME ||
        props.EXPIRE ||
        props.start_time ||
        props.START_TIME ||
        props.VALID ||
        props.issue_time ||
        props.ISSUE ||
        ""
      )
        .replace(/[^0-9]/g, "")
        .slice(0, 8);
      const validPeriod = rawDate || new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const outlookId = `wpc:ero:day1:${validPeriod}:${riskCode}`;

      const effectiveIso = parseIsoUtc(props.start_time || props.START_TIME || props.VALID) || new Date().toISOString();
      const parsedExpiresIso = parseIsoUtc(props.end_time || props.END_TIME || props.EXPIRE);
      const expiresIsSynthetic = !parsedExpiresIso;
      const expiresIso = parsedExpiresIso || new Date(Date.now() + 24 * 3600 * 1000).toISOString();

      if (matchedOutlooksMap.has(outlookId)) {
        const existing = matchedOutlooksMap.get(outlookId);
        const merged = new Set([...existing.affectedFacilityIds, ...impactedFacilities.map((f) => f.id)]);
        existing.affectedFacilityIds = Array.from(merged);
        if (parsedExpiresIso) {
          existing.expires = parsedExpiresIso;
          delete existing.expiresIsSynthetic;
        } else if (!existing.expires) {
          existing.expires = expiresIso;
          existing.expiresIsSynthetic = true;
        }
      } else {
        matchedOutlooksMap.set(outlookId, {
          id: outlookId,
          eventKey: outlookId,
          source: "wpc_ero",
          category: "Met",
          event: `WPC Excessive Rainfall: ${riskInfo.label}`,
          riskCode,
          riskLevel: riskInfo.level,
          probability: riskInfo.prob,
          color: riskInfo.color,
          severity: riskInfo.level >= 4 ? "Extreme" : riskInfo.level >= 3 ? "Severe" : "Moderate",
          urgency: "Future",
          certainty: "Possible",
          headline: `Excessive Rainfall ${riskInfo.label} (${riskInfo.prob} flash flood probability) covering facilities`,
          description: `NOAA Weather Prediction Center (WPC) Day 1 Excessive Rainfall Outlook has placed the region under a ${riskInfo.label}. Rainfall exceeding Flash Flood Guidance (FFG) is possible, with local runoff inundation expected.`,
          geometry: feat.geometry,
          affectedFacilityIds: impactedFacilities.map((f) => f.id),
          effective: effectiveIso,
          expires: expiresIso,
          ...(expiresIsSynthetic ? { expiresIsSynthetic: true } : {}),
          telemetry: {
            day: 1,
            riskCode,
            riskLevel: riskInfo.level,
            flashFloodProbability: riskInfo.prob,
            sourceService: "WPC MapServer 0",
            validTime: props.valid_time || props.snippet || null,
            issueTime: props.issue_time || props.ISSUE || null
          }
        });
      }
    }
  }

  return Array.from(matchedOutlooksMap.values());
}
