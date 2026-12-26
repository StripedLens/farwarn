// server/src/feeds/spc.js
// Ponytail: NOAA SPC Day 1 Convective Outlook GeoJSON parser.

import { matchFacilitiesToGeometry } from "../engine/spatial.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";

const RISK_LEVELS = {
  TSTM: { level: 0, label: "General Thunderstorms", color: "#C0E8C0" },
  MRGL: { level: 1, label: "Marginal Risk (Level 1/5)", color: "#7FE57F" },
  SLGT: { level: 2, label: "Slight Risk (Level 2/5)", color: "#FFE066" },
  ENH: { level: 3, label: "Enhanced Risk (Level 3/5)", color: "#FFA500" },
  MDT: { level: 4, label: "Moderate Risk (Level 4/5)", color: "#FF4500" },
  HIGH: { level: 5, label: "High Risk (Level 5/5)", color: "#FF00FF" }
};

export async function fetchSpcOutlooks(config, facilities = []) {
  if (config?.feeds?.spc?.enabled === false) return [];
  const minRiskLevel = Number(config.spc?.minRiskLevel ?? FEED_DEFAULTS.spc.minRiskLevel); // Default to Slight (Level 2) and above
  const url = FEED_ENDPOINTS.spc;

  const res = await fetchWithTimeout(url, { headers: { Accept: "application/geo+json" } }, FETCH_TIMEOUTS.spc);
  if (!res.ok) {
    throw new Error(`SPC Outlooks API error HTTP ${res.status}`);
  }

  const data = await res.json();
  const features = data.features || [];
  const matchedOutlooksMap = new Map();

  for (const feat of features) {
    const props = feat.properties || {};
    const riskCode = props.LABEL || props.LABEL2 || "";
    const riskInfo = RISK_LEVELS[riskCode];
    if (!riskInfo || riskInfo.level < minRiskLevel) continue;

    const spcBufferMiles = config?.spc?.bufferMiles ?? FEED_DEFAULTS.spc.bufferMiles;
    const impactedFacilities = matchFacilitiesToGeometry(facilities, feat.geometry, spcBufferMiles);

    if (impactedFacilities.length > 0) {
      // Key Day 1 convective outlook by convective cycle date (YYYYMMDD).
      // Day 1 convective outlooks run from 1200Z to 1200Z the next day (EXPIRE is always YYYYMMDD1200).
      // Subtracting 24h from EXPIRE yields the true convective start date (e.g. 202610111200 - 24h = 20261010),
      // which is strictly constant across all intra-day update issue times (0600Z, 1300Z, 1630Z, 2000Z, and 0100Z).
      let cycleDate = null;
      const rawExp = String(props.EXPIRE || props.EXPIRE_ISO || "").replace(/[^0-9]/g, "");
      if (rawExp.length >= 12) {
        const y = parseInt(rawExp.slice(0, 4), 10);
        const m = parseInt(rawExp.slice(4, 6), 10);
        const d = parseInt(rawExp.slice(6, 8), 10);
        const h = parseInt(rawExp.slice(8, 10), 10);
        const min = parseInt(rawExp.slice(10, 12), 10);
        const expMs = Date.UTC(y, m - 1, d, h, min);
        const startMs = expMs - 24 * 3600 * 1000;
        const sDate = new Date(startMs);
        const sy = sDate.getUTCFullYear();
        const sm = String(sDate.getUTCMonth() + 1).padStart(2, "0");
        const sd = String(sDate.getUTCDate()).padStart(2, "0");
        cycleDate = `${sy}${sm}${sd}`;
      }
      if (!cycleDate) {
        cycleDate =
          (props.VALID || props.ISSUE || "").replace(/[^0-9]/g, "").slice(0, 8) ||
          new Date().toISOString().slice(0, 10).replace(/-/g, "");
      }
      const outlookId = `spc:day1:${cycleDate}:${riskCode}`;

      // Clean ISO expiration
      let expiresIso = props.EXPIRE_ISO || null;
      if (!expiresIso && props.EXPIRE && props.EXPIRE.length >= 12) {
        const y = props.EXPIRE.slice(0, 4);
        const m = props.EXPIRE.slice(4, 6);
        const d = props.EXPIRE.slice(6, 8);
        const h = props.EXPIRE.slice(8, 10);
        const min = props.EXPIRE.slice(10, 12);
        expiresIso = `${y}-${m}-${d}T${h}:${min}:00Z`;
      }

      if (matchedOutlooksMap.has(outlookId)) {
        const existing = matchedOutlooksMap.get(outlookId);
        const merged = new Set([...existing.affectedFacilityIds, ...impactedFacilities.map((f) => f.id)]);
        existing.affectedFacilityIds = Array.from(merged);
        existing.geometry = feat.geometry;
        if (expiresIso) existing.expires = expiresIso;
      } else {
        const isSevereRisk = riskInfo.level >= 1;
        matchedOutlooksMap.set(outlookId, {
          id: outlookId,
          eventKey: outlookId,
          source: "spc",
          event: isSevereRisk ? `Severe Weather Outlook: ${riskInfo.label}` : `Thunderstorm Outlook: ${riskInfo.label}`,
          headline: `NOAA Storm Prediction Center (SPC) ${isSevereRisk ? "Severe Weather" : "Thunderstorm"} Outlook — ${riskInfo.label}`,
          description: isSevereRisk
            ? `NOAA Storm Prediction Center (SPC) Day 1 Convective Outlook has placed the area under a ${riskInfo.label} for severe thunderstorms (damaging winds, large hail, or tornadoes).`
            : `NOAA Storm Prediction Center (SPC) Day 1 Convective Outlook indicates ${riskInfo.label} are possible in the area.`,
          riskCode,
          riskLevel: riskInfo.level,
          severity: riskInfo.level >= 4 ? "Extreme" : riskInfo.level >= 3 ? "Severe" : "Moderate",
          color: riskInfo.color,
          expires: expiresIso || props.EXPIRE || null,
          geometry: feat.geometry,
          affectedFacilityIds: impactedFacilities.map((f) => f.id)
        });
      }
    }
  }

  return Array.from(matchedOutlooksMap.values());
}
