// server/src/feeds/nws.js
// Ponytail: Direct fetch to NOAA NWS API. UGC + Polygon point-in-geometry matching.

import {
  pointInGeometry,
  pointNearGeometry,
  expandBoundingBox,
  getGeometryBoundingBox,
  extractFacilityState,
  extractFacilityStates,
  getFacilityCoords
} from "../engine/spatial.js";
import { parseHailAndWindTelemetry, classifyHailDamageThreat, classifyTornadoDetection } from "../engine/physics.js";
import { expandCountyCodeVariants } from "../engine/states.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { getFacilityZoneStatus } from "../zones.js";

export const MAX_NWS_POINT_QUERIES = 5;
export const NWS_POINT_OVERDUE_MS = 30 * 60 * 1000;

const VALID_NWS_AREAS = new Set([
  "AL",
  "AK",
  "AS",
  "AR",
  "AZ",
  "CA",
  "CO",
  "CT",
  "DE",
  "DC",
  "FL",
  "GA",
  "GU",
  "HI",
  "ID",
  "IL",
  "IN",
  "IA",
  "KS",
  "KY",
  "LA",
  "ME",
  "MD",
  "MA",
  "MI",
  "MN",
  "MS",
  "MO",
  "MT",
  "NE",
  "NV",
  "NH",
  "NJ",
  "NM",
  "NY",
  "NC",
  "ND",
  "MP",
  "OH",
  "OK",
  "OR",
  "PA",
  "PR",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VT",
  "VI",
  "VA",
  "WA",
  "WV",
  "WI",
  "WY"
]);

/**
 * Classifies NWS Special Weather Statements into 10 explicit sub-events
 * following Iowa Environmental Mesonet (IEM) IBW tagging and standard NWS directives.
 */
export function classifySpecialWeatherStatement(props, hw = {}) {
  const params = props.parameters || {};
  const nwsHeadlineStr = Array.isArray(params.NWSheadline) ? params.NWSheadline.join(" ") : params.NWSheadline || "";
  const text =
    `${props.headline || ""} ${nwsHeadlineStr} ${props.description || ""} ${props.instruction || ""}`.toLowerCase();

  // 1. Strong Thunderstorm (Convective / Sub-Severe: 40-55 mph winds, hail < 1 inch, weak rotation/spin-up, frequent lightning/torrential rain)
  const hasRotation =
    /(?:weak\s+rotation|radar\s+indicates.*rotation|brief[\s,]+weak\s+tornado|spin-?up|funnel\s+cloud|landspout|waterspout)/i.test(
      text
    );
  const hasLightningOrTorrential =
    /(?:frequent\s+(?:cloud[- ]to[- ]ground\s+)?lightning|intense\s+lightning|continuous\s+lightning|heavy\s+rain\s+shower|torrential\s+rain|heavy\s+rainfall\s+rates|rainfall\s+rates)/i.test(
      text
    );
  const isConvective =
    hw.hasHail ||
    hasRotation ||
    text.includes("thunderstorm") ||
    text.includes("t-storm") ||
    text.includes("gusty shower") ||
    text.includes("heavy rain shower") ||
    text.includes("convective") ||
    text.includes("strong storm");

  if (
    isConvective &&
    (hw.hasWind ||
      hw.hasHail ||
      hasRotation ||
      hasLightningOrTorrential ||
      text.includes("strong thunderstorm") ||
      text.includes("thunderstorm") ||
      text.includes("strong storm"))
  ) {
    const details = [];
    if (hasRotation) details.push("Brief Spin-Up / Rotation Possible");
    if (hw.maxWindGust) details.push(`Winds to ${hw.maxWindGust}`);
    if (hw.hasHail) details.push(`${hw.hailLabel || `${hw.hailSizeInches}"`} Hail`);
    if (details.length === 0 && hasLightningOrTorrential) {
      if (text.includes("lightning")) details.push("Frequent Lightning");
      if (text.includes("heavy rain") || text.includes("torrential") || text.includes("rainfall rates"))
        details.push("Heavy Rain");
    }
    const suffix = details.length > 0 ? ` (${details.join(", ")})` : "";
    return {
      categoryKey: "Strong Thunderstorms",
      displayName: `Special Weather Statement - Strong Thunderstorms${suffix}`,
      shortLabel: "Strong Thunderstorms"
    };
  }

  // 2. Elevated Fire Danger / Wildfire Potential
  if (/(?:fire\s+danger|wildfire|burn\s+ban|fire\s+weather|elevated\s+fire|grass\s+fire)/i.test(text)) {
    return {
      categoryKey: "Elevated Fire Danger",
      displayName: "Special Weather Statement - Elevated Fire Danger",
      shortLabel: "Elevated Fire Danger"
    };
  }

  // 3. Patchy Dense Fog & Low Visibility
  if (
    /(?:dense\s+fog|patchy\s+fog|areas\s+of\s+fog|reduced\s+visibility|low\s+visibility|near\s+zero\s+visibility)/i.test(
      text
    ) ||
    (text.includes("fog") && text.includes("visibility"))
  ) {
    return {
      categoryKey: "Patchy Dense Fog",
      displayName: "Special Weather Statement - Patchy Dense Fog",
      shortLabel: "Patchy Dense Fog"
    };
  }

  // 4. Snow Squalls & Rapid Visibility Drop
  if (/(?:snow\s+squall|heavy\s+snow|blowing\s+snow|snow\s+shower|burst\s+of.*snow)/i.test(text)) {
    return {
      categoryKey: "Snow Squalls",
      displayName: "Special Weather Statement - Snow Squalls",
      shortLabel: "Snow Squalls"
    };
  }

  // 5. Black Ice & Flash Freeze (Slick Overpasses)
  if (
    /(?:black\s+ice|flash\s+freeze|freezing\s+drizzle|freezing\s+fog|freezing\s+rain|slick\s+(?:roads?|bridges?|overpasses?)|icy\s+(?:roads?|bridges?|spots?|overpasses?)|refreez)/i.test(
      text
    )
  ) {
    return {
      categoryKey: "Black Ice & Flash Freeze",
      displayName: "Special Weather Statement - Black Ice & Flash Freeze",
      shortLabel: "Black Ice & Flash Freeze"
    };
  }

  // 6. Gusty Non-Thunderstorm Wind Bursts
  const hasWindText =
    /(?:gusty.*wind|wind.*gust|strong.*wind|hazardous.*wind|cold\s*front|front.*passage|high\s+winds?|windy)/i.test(
      text
    ) ||
    /(?:gusts?\s+(?:as\s+high\s+as|up\s+to|reaching|to|around|near)?\s*[0-9]+\s*mph)/i.test(text) ||
    (text.includes("wind") && text.includes("gust"));

  if (hw.hasWind || hasWindText) {
    const suffix = hw.maxWindGust ? ` (Winds to ${hw.maxWindGust})` : "";
    return {
      categoryKey: "Gusty Winds",
      displayName: `Special Weather Statement - Gusty Wind Bursts${suffix}`,
      shortLabel: "Gusty Wind Bursts"
    };
  }

  // 7. Blowing Dust & Reduced Visibility
  if (/(?:blowing\s+dust|dust\s+storm|haboob|drifting\s+dust|blowing\s+sand)/i.test(text)) {
    return {
      categoryKey: "Blowing Dust",
      displayName: "Special Weather Statement - Blowing Dust",
      shortLabel: "Blowing Dust"
    };
  }

  // 8. Smoke & Haze Plumes (Prescribed Burns)
  if (
    /(?:prescribed\s+burn|dense\s+smoke|smoke\s+plume|air\s+stagnation|wildfire\s+smoke|heavy\s+smoke)/i.test(text) ||
    (text.includes("smoke") && !text.includes("no smoke"))
  ) {
    return {
      categoryKey: "Smoke & Haze",
      displayName: "Special Weather Statement - Smoke & Haze Plumes",
      shortLabel: "Smoke & Haze Plumes"
    };
  }

  // 9. Coastal Splashover & Minor Water Rise
  if (
    /(?:splashover|coastal\s+splash|water\s+rise|seiche|high\s+surf|king\s+tide|minor\s+coastal\s+flooding)/i.test(text)
  ) {
    return {
      categoryKey: "Coastal Splashover",
      displayName: "Special Weather Statement - Coastal Splashover",
      shortLabel: "Coastal Splashover"
    };
  }

  // 10. Other Special Weather Statements (Catch-All)
  return {
    categoryKey: "Other Statements",
    displayName: "Special Weather Statement - General Notice",
    shortLabel: "Other Statements"
  };
}

/**
 * Checks whether an NWS event or classified SPS sub-event is disabled by the user's disabled types list.
 * Avoids substring collisions (e.g., "Flood Warning" vs "Flash Flood Warning" / "Coastal Flood Warning").
 */
export function isNwsEventTypeDisabled(rawEvent, spsCategory, disabledNwsTypes) {
  if (!Array.isArray(disabledNwsTypes) || disabledNwsTypes.length === 0) return false;
  const lowerEvent = String(rawEvent || "")
    .toLowerCase()
    .trim();
  const lowerSps = String(spsCategory || "")
    .toLowerCase()
    .trim();

  return disabledNwsTypes.some((t) => {
    const dt = String(t || "")
      .toLowerCase()
      .trim();
    if (!dt) return false;

    if (dt.startsWith("sps:")) {
      const targetSps = dt.slice(4).trim();
      if (lowerSps && lowerSps === targetSps) return true;
      if (lowerEvent.startsWith("special weather statement")) {
        if (targetSps === "other statements" && lowerEvent.includes("general notice")) return true;
        if (lowerEvent.includes(targetSps)) return true;
      }
      return false;
    }

    if (lowerEvent === dt) return true;
    if (dt === "tornado warning" && lowerEvent.startsWith("tornado warning")) return true;
    if (dt === "wind advisory") {
      return lowerEvent === "wind advisory";
    }
    if (dt === "flood warning") {
      if (
        lowerEvent.includes("flash flood") ||
        lowerEvent.includes("coastal flood") ||
        lowerEvent.includes("lakeshore flood")
      ) {
        return false;
      }
      return lowerEvent.includes("flood warning");
    }
    if (dt === "flood watch" || dt === "flash flood watch") {
      if (lowerEvent.includes("coastal flood") || lowerEvent.includes("lakeshore flood")) return false;
      return lowerEvent === "flood watch" || lowerEvent === "flash flood watch";
    }
    if (dt === "flood advisory") {
      if (
        lowerEvent.includes("coastal flood") ||
        lowerEvent.includes("lakeshore flood") ||
        lowerEvent.includes("flash flood")
      )
        return false;
      return (
        lowerEvent.includes("flood advisory") ||
        lowerEvent.includes("flood watch") ||
        lowerEvent.includes("urban and small stream") ||
        lowerEvent.includes("small stream flood") ||
        lowerEvent.includes("areal flood") ||
        lowerEvent.includes("hydrologic")
      );
    }
    if (dt === "coastal flood advisory") {
      return (
        lowerEvent === "coastal flood advisory" ||
        lowerEvent === "coastal flood watch" ||
        lowerEvent === "coastal flood statement"
      );
    }
    if (dt === "lakeshore flood advisory") {
      return (
        lowerEvent === "lakeshore flood advisory" ||
        lowerEvent === "lakeshore flood watch" ||
        lowerEvent === "lakeshore flood statement"
      );
    }
    if (dt === "coastal flood warning") {
      return lowerEvent === "coastal flood warning";
    }
    if (dt === "lakeshore flood warning") {
      return lowerEvent === "lakeshore flood warning";
    }
    if (dt === "high surf advisory") {
      return lowerEvent === "high surf advisory";
    }
    if (dt === "high surf warning") {
      return lowerEvent === "high surf warning";
    }
    if (dt === "freeze warning") {
      if (lowerEvent.includes("hard freeze")) return false;
      return lowerEvent === "freeze warning" || lowerEvent === "freeze watch";
    }
    if (dt === "hard freeze") {
      return lowerEvent.includes("hard freeze") || lowerEvent.includes("extreme cold");
    }
    if (dt === "hurricane warning") {
      return lowerEvent.includes("hurricane warning") || lowerEvent.includes("hurricane watch");
    }
    if (dt === "tropical storm warning") {
      return lowerEvent.includes("tropical storm warning") || lowerEvent.includes("tropical storm watch");
    }
    if (dt === "storm surge warning") {
      return lowerEvent.includes("storm surge warning") || lowerEvent.includes("storm surge watch");
    }
    if (dt === "excessive heat") {
      return lowerEvent.includes("excessive heat") || lowerEvent.includes("extreme heat");
    }
    if (dt === "air quality alert") {
      return lowerEvent.includes("air quality");
    }
    return lowerEvent.includes(dt);
  });
}

/**
 * Extracts a clean, single-hazard headline for NWS alerts, splitting compound multi-hazard
 * NWSheadline strings (e.g. Rip Current + Coastal Flood) and attaching river gauge names for River Flood alerts.
 */
export function extractCleanNwsHeadline(props, displayEventName) {
  const rawNwsHeadline =
    (Array.isArray(props.parameters?.NWSheadline) && props.parameters.NWSheadline[0]) ||
    props.parameters?.NWSheadline ||
    "";
  const rawEvent = String(props.event || "").trim();
  const lowerEvent = rawEvent.toLowerCase();

  let chosenHeadline = "";
  if (rawNwsHeadline) {
    const segments = String(rawNwsHeadline)
      .split(/\s*\.\.\.\s*\.\.\.\s*|\r?\n\.\.\./)
      .map((s) =>
        s
          .replace(/^\.+|\.+$/g, "")
          .replace(/\s+/g, " ")
          .trim()
      )
      .filter(Boolean);

    if (segments.length > 1) {
      const matchesEvent = (s) => {
        const ls = s.toLowerCase();
        if (lowerEvent.includes("rip current")) return ls.includes("rip current");
        if (lowerEvent.includes("coastal flood")) return ls.includes("coastal flood");
        if (lowerEvent.includes("beach hazard")) return ls.includes("beach hazard");
        if (lowerEvent.includes("high surf")) return ls.includes("high surf");
        return ls.includes(lowerEvent);
      };
      const activeSegments = segments.filter((s) => !/\b(?:IS CANCELLED|HAS EXPIRED|WILL EXPIRE)\b/i.test(s));
      const matchActive = activeSegments.find(matchesEvent);
      const matchAny = segments.find(matchesEvent);
      chosenHeadline = matchActive || matchAny || activeSegments[0] || segments[0];
    } else if (segments.length === 1) {
      chosenHeadline = segments[0];
    }
  }

  if (!chosenHeadline) {
    chosenHeadline = props.headline || displayEventName || rawEvent;
  }

  // For River Flood Warnings/Advisories, extract the specific river & gauge location from description if present
  if ((lowerEvent === "flood warning" || lowerEvent === "flood advisory") && props.description) {
    const desc = String(props.description);
    const riverMatch = desc.match(/following rivers in [^.]+?\.\.\.\s+([^\n*]+?)\s+affecting\s+/i);
    if (riverMatch?.[1]) {
      const riverLoc = riverMatch[1].replace(/\s+/g, " ").trim();
      if (riverLoc && riverLoc.length <= 85 && !chosenHeadline.toLowerCase().includes(riverLoc.toLowerCase())) {
        chosenHeadline = `${riverLoc} — ${chosenHeadline}`;
      }
    }
  }

  return chosenHeadline;
}

/**
 * Extracts canonical IEM / NWS WMO Product ID (`YYYYMMDDHHmm-CCCC-TTAAii-AFOSPIL`)
 * and deterministic non-VTEC deduplication keys from NOAA CAP properties.
 *
 * Augments VTEC event tracking and eliminates non-VTEC bulletin churn
 * (Special Weather Statements, Flood Statements, Hydrologic Outlooks, Air Quality Alerts)
 * across multi-segment broadcasts, state-border queries, and WMO CCA/CCB typo corrections.
 */
export function extractNwsProductId(props = {}, ugcSet = new Set(), expires = null) {
  const params = props.parameters || {};
  const rawWmo = Array.isArray(params.WMOidentifier) ? params.WMOidentifier[0] : params.WMOidentifier || "";
  const rawAwips = Array.isArray(params.AWIPSidentifier) ? params.AWIPSidentifier[0] : params.AWIPSidentifier || "";

  let ttaaii = null;
  let wfo = null;
  let ddhhmm = null;
  let bbb = null;

  const wmoMatch = String(rawWmo)
    .trim()
    .match(/^([A-Z0-9]{4,6})\s+([A-Z0-9]{4})\s+(\d{6})(?:\s+([A-Z]{3}))?/i);
  if (wmoMatch) {
    ttaaii = wmoMatch[1].toUpperCase();
    wfo = wmoMatch[2].toUpperCase();
    ddhhmm = wmoMatch[3];
    bbb = wmoMatch[4] ? wmoMatch[4].toUpperCase() : null;
  }

  const awipsId =
    String(rawAwips)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "") || null;
  if (!wfo && awipsId && awipsId.length === 6) {
    const node = awipsId.slice(3, 6);
    if (node === "SJS" || node === "SJU") wfo = "TJSJ";
    else if (node === "GUM") wfo = "PGUM";
    else if (node === "HFO") wfo = "PHFO";
    else if (node === "AFG" || node === "AJK" || node === "AFC") wfo = `P${node}`;
    else wfo = `K${node}`;
  }

  const anchorIso = props.sent || props.effective || props.onset || null;
  let timestamp12 = null;
  if (anchorIso) {
    const d = new Date(anchorIso);
    if (!Number.isNaN(d.getTime())) {
      let year = d.getUTCFullYear();
      let month = d.getUTCMonth() + 1;
      if (ddhhmm) {
        const wmoDay = parseInt(ddhhmm.slice(0, 2), 10);
        if (wmoDay > d.getUTCDate() + 15) {
          month -= 1;
          if (month < 1) {
            month = 12;
            year -= 1;
          }
        }
        timestamp12 = `${year}${String(month).padStart(2, "0")}${ddhhmm}`;
      } else {
        const day = String(d.getUTCDate()).padStart(2, "0");
        const hr = String(d.getUTCHours()).padStart(2, "0");
        const min = String(d.getUTCMinutes()).padStart(2, "0");
        timestamp12 = `${year}${String(month).padStart(2, "0")}${day}${hr}${min}`;
      }
    }
  } else if (ddhhmm) {
    const now = new Date();
    timestamp12 = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${ddhhmm}`;
  }

  let productId = null;
  if (timestamp12 && (wfo || awipsId)) {
    const parts = [timestamp12, wfo, ttaaii, awipsId].filter(Boolean);
    productId = parts.join("-");
  }

  const sortedUgcs = Array.from(ugcSet || []).sort();
  let ugcSig = "ALL";
  if (sortedUgcs.length > 0 && sortedUgcs.length <= 4) {
    ugcSig = sortedUgcs.join("-");
  } else if (sortedUgcs.length > 4) {
    ugcSig = `${sortedUgcs[0]}..${sortedUgcs[sortedUgcs.length - 1]}(${sortedUgcs.length})`;
  }

  const nonVtecEventKey = productId ? `nws:product:${productId}:${ugcSig}` : null;

  let seriesKey = null;
  const expIso = expires || props.ends || props.expires || null;
  if ((wfo || awipsId) && expIso) {
    const expDate = new Date(expIso);
    if (!Number.isNaN(expDate.getTime())) {
      const expMin = `${expDate.getUTCFullYear()}${String(expDate.getUTCMonth() + 1).padStart(2, "0")}${String(expDate.getUTCDate()).padStart(2, "0")}${String(expDate.getUTCHours()).padStart(2, "0")}${String(expDate.getUTCMinutes()).padStart(2, "0")}`;
      seriesKey = `nws:series:${wfo || "NWS"}:${awipsId || "MSG"}:${ugcSig}:${expMin}`;
    }
  }

  return {
    productId,
    wfo,
    ttaaii,
    awipsId,
    ddhhmm,
    bbb,
    isCorrection: Boolean(bbb && (bbb.startsWith("CC") || bbb.startsWith("AA") || bbb.startsWith("RR"))),
    ugcSig,
    nonVtecEventKey,
    seriesKey
  };
}

export function mergeAlertGeometries(existingGeom, newGeom) {
  if (!existingGeom) return newGeom || null;
  if (!newGeom) return existingGeom;
  if (JSON.stringify(existingGeom.coordinates) === JSON.stringify(newGeom.coordinates)) {
    return existingGeom;
  }
  const toMultiCoords = (g) => {
    if (g.type === "Polygon") return [g.coordinates];
    if (g.type === "MultiPolygon") return g.coordinates;
    return [];
  };
  const combined = [...toMultiCoords(existingGeom), ...toMultiCoords(newGeom)];
  if (combined.length === 0) return existingGeom;
  return {
    type: "MultiPolygon",
    coordinates: combined
  };
}

const TERMINAL_VTEC_ACTIONS = new Set(["CAN", "EXP", "UPG"]);
const ACTIVE_VTEC_PRIORITY = ["NEW", "EXT", "EXA", "EXB", "CON", "COR", "ROU"];
const VTEC_REGEX = /\/O\.([A-Z]+)\.([A-Z]+)\.([A-Z]+)\.([A-Z])\.([0-9]+)\./;
const ANY_VTEC_REGEX = /\/([A-Z])\.([A-Z]+)\.([A-Z]+)\.([A-Z]+)\.([A-Z])\.([0-9]+)\./;
const TEST_VTEC_PREFIX_REGEX = /\/T\./i;

function bboxesOverlap(featBbox, fleetBbox) {
  if (!featBbox || !fleetBbox) return false;
  if (featBbox.maxLat < fleetBbox.minLat || featBbox.minLat > fleetBbox.maxLat) {
    return false;
  }
  if (
    fleetBbox.crossesAntimeridian ||
    featBbox.minLon < -180 ||
    featBbox.maxLon > 180 ||
    featBbox.maxLon - featBbox.minLon > 180
  ) {
    return true;
  }
  return !(featBbox.maxLon < fleetBbox.minLon || featBbox.minLon > fleetBbox.maxLon);
}

function addFacilityToCodeIndex(indexMap, code, fac) {
  let list = indexMap.get(code);
  if (!list) {
    list = [fac];
    indexMap.set(code, list);
    return;
  }
  if (list[list.length - 1] !== fac) {
    list.push(fac);
  }
}

export async function fetchNwsActiveAlerts(env, config, facilities = [], options = {}) {
  if (config?.feeds?.nws?.enabled === false || !Array.isArray(facilities) || facilities.length === 0) {
    return {
      matchedAlerts: [],
      facilityAlertMap: new Map(),
      items: [],
      seen: 0,
      status: "ok",
      failedPartitions: [],
      deferredPartitions: [],
      uncheckedCount: 0,
      errors: [],
      isFeedResultEnvelope: true
    };
  }
  const contactEmail = config?.nws?.contactEmail || env.NWS_CONTACT_EMAIL || "";
  const userAgent = contactEmail
    ? `(RegionAlertsMissionControl/2.0, ${contactEmail})`
    : env.NWS_USER_AGENT || `(RegionAlertsMissionControl/2.0, unattended-system@alerts.local)`;

  const states = extractFacilityStates(facilities, null);
  const validStates = states.filter((s) => VALID_NWS_AREAS.has(s));
  const marineCodes = states.filter((s) => !VALID_NWS_AREAS.has(s));
  const hasMarineOrTerritoryZones = marineCodes.length > 0;
  const hasUnknownStateFacilities = facilities.some(
    (f) => getFacilityZoneStatus(f) !== "unavailable" && !extractFacilityState(f)
  );

  // Deduplicate coordinate-only facilities lacking zoneUgc and countyFips by 4-decimal rounded point
  const pointGroups = new Map();
  let hasUncoveredUnknownStateWithoutCoords = false;
  for (const fac of facilities) {
    if (getFacilityZoneStatus(fac) === "unavailable") continue;
    const coords = getFacilityCoords(fac);
    const hasZoneUgc = typeof fac.zoneUgc === "string" && fac.zoneUgc.trim().length > 0;
    const hasCountyFips = fac.countyFips != null && String(fac.countyFips).trim().length > 0;
    if (!hasZoneUgc && !hasCountyFips) {
      if (coords) {
        const coordKey = `${coords.lat.toFixed(4)},${coords.lon.toFixed(4)}`;
        const partition = `point:${coordKey}`;
        let group = pointGroups.get(partition);
        if (!group) {
          group = { partition, coordKey, entries: [] };
          pointGroups.set(partition, group);
        }
        group.entries.push({ fac, lat: coords.lat, lon: coords.lon });
      } else if (!extractFacilityState(fac)) {
        hasUncoveredUnknownStateWithoutCoords = true;
      }
    }
  }

  const now = Number.isFinite(options?.now) ? options.now : Date.now();
  const externalPointState = options?.pointState && typeof options.pointState === "object" ? options.pointState : null;
  if (!externalPointState && !globalThis.__nwsPointRotationState) {
    globalThis.__nwsPointRotationState = { seq: 0, points: {} };
  }
  const pointState = externalPointState || globalThis.__nwsPointRotationState;
  if (!pointState.points || typeof pointState.points !== "object") {
    pointState.points = {};
  }

  for (const key of Object.keys(pointState.points)) {
    if (!pointGroups.has(key)) delete pointState.points[key];
  }
  for (const partition of pointGroups.keys()) {
    const existing = pointState.points[partition];
    if (!existing || typeof existing !== "object") {
      pointState.points[partition] = {
        firstSeenAt: now,
        lastAttemptedAt: null,
        lastAttemptSeq: 0,
        lastCheckedAt: null
      };
    } else {
      if (!Number.isFinite(existing.firstSeenAt) || existing.firstSeenAt > now) {
        existing.firstSeenAt = now;
      }
      if (Number.isFinite(existing.lastAttemptedAt) && existing.lastAttemptedAt > now) {
        existing.lastAttemptedAt = null;
      }
      if (Number.isFinite(existing.lastCheckedAt) && existing.lastCheckedAt > now) {
        existing.lastCheckedAt = null;
      }
      if (!Number.isFinite(existing.lastAttemptSeq)) {
        existing.lastAttemptSeq = 0;
      }
    }
  }

  const sortedPointPartitions = Array.from(pointGroups.keys()).sort((a, b) => {
    const ea = pointState.points[a];
    const eb = pointState.points[b];
    if (ea.lastAttemptSeq !== eb.lastAttemptSeq) return ea.lastAttemptSeq - eb.lastAttemptSeq;
    const aChecked = ea.lastCheckedAt ?? -1;
    const bChecked = eb.lastCheckedAt ?? -1;
    if (aChecked !== bChecked) return aChecked - bChecked;
    if (ea.firstSeenAt !== eb.firstSeenAt) return ea.firstSeenAt - eb.firstSeenAt;
    return a.localeCompare(b);
  });

  const selectedPointPartitions = sortedPointPartitions.slice(0, MAX_NWS_POINT_QUERIES);
  const deferredPartitions = sortedPointPartitions.slice(MAX_NWS_POINT_QUERIES);
  const uncheckedCount = deferredPartitions.length;

  const alertsGeojsonList = [];
  let succeededCount = 0;
  let hasAreaCoverage = false;
  let nationwideFailed = false;
  const failedPartitions = [];
  const errors = [];

  // Scale optimization: If monitoring more than 5 states, marine/offshore waters, or unknown-state facilities,
  // query nationwide batch endpoint to avoid rate limits and cover facilities without state metadata.
  if (states.length > 5 || hasMarineOrTerritoryZones || hasUnknownStateFacilities) {
    try {
      const url = "https://api.weather.gov/alerts/active?status=actual&message_type=alert,update";
      const res = await fetchWithTimeout(
        url,
        {
          headers: { "User-Agent": userAgent, Accept: "application/geo+json" }
        },
        FETCH_TIMEOUTS.nws
      );
      if (res.ok) {
        const data = await res.json();
        alertsGeojsonList.push({ partition: "nationwide", data });
        succeededCount++;
        hasAreaCoverage = true;
      } else {
        const errMsg = `NWS API nationwide error HTTP ${res.status}`;
        errors.push(errMsg);
        nationwideFailed = true;
        console.warn(`Nationwide NWS query failed (${errMsg}), falling back to state/point queries`);
      }
    } catch (e) {
      errors.push(e?.message || "Nationwide NWS API request failed");
      nationwideFailed = true;
      console.warn("Nationwide NWS query failed, falling back to state/point queries:", e.message);
    }
  }

  // One request covers up to 5 states. If it fails, each state is asked separately below.
  if (
    !hasAreaCoverage &&
    validStates.length > 1 &&
    states.length <= 5 &&
    !hasMarineOrTerritoryZones &&
    !hasUnknownStateFacilities
  ) {
    try {
      const res = await fetchWithTimeout(
        `https://api.weather.gov/alerts/active?area=${validStates.join(",")}&status=actual&message_type=alert,update`,
        { headers: { "User-Agent": userAgent, Accept: "application/geo+json" } },
        FETCH_TIMEOUTS.nws
      );
      if (!res.ok) throw new Error(`NWS API error HTTP ${res.status} for ${validStates.join(", ")}`);
      alertsGeojsonList.push({ partition: "states", data: await res.json() });
      succeededCount++;
      hasAreaCoverage = true;
    } catch (e) {
      errors.push(e?.message || "NWS API request failed");
      console.warn("Combined NWS query failed, falling back to state queries:", e?.message);
    }
  }

  // Always query /alerts/active?point=lat,lon for code-less facilities (up to 5 unique points per check)
  // before the validStates.length === 0 early-return failure check.
  if (selectedPointPartitions.length > 0) {
    pointState.seq = (Number.isFinite(pointState.seq) ? pointState.seq : 0) + 1;
    const seq = pointState.seq;
    const pointQueries = await Promise.allSettled(
      selectedPointPartitions.map(async (partition) => {
        const group = pointGroups.get(partition);
        const url = `https://api.weather.gov/alerts/active?point=${group.coordKey}&status=actual&message_type=alert,update`;
        const res = await fetchWithTimeout(
          url,
          { headers: { "User-Agent": userAgent, Accept: "application/geo+json" } },
          FETCH_TIMEOUTS.nws
        );
        if (!res.ok) {
          throw new Error(`NWS API error HTTP ${res.status} for point ${group.coordKey}`);
        }
        return { partition, data: await res.json() };
      })
    );

    for (let i = 0; i < pointQueries.length; i++) {
      const r = pointQueries[i];
      const partition = selectedPointPartitions[i];
      const entry = pointState.points[partition];
      if (entry) {
        entry.lastAttemptedAt = now;
        entry.lastAttemptSeq = seq;
      }
      if (r.status === "fulfilled" && r.value) {
        if (entry) entry.lastCheckedAt = now;
        succeededCount++;
        alertsGeojsonList.push(r.value);
      } else if (r.status === "rejected") {
        failedPartitions.push(partition);
        errors.push(r.reason?.message || `NWS API request failed for ${partition}`);
      }
    }
  }

  const normalizedPointState = Object.keys(pointState.points).length > 0 ? pointState : null;

  if (!hasAreaCoverage) {
    if (validStates.length === 0) {
      if (
        hasMarineOrTerritoryZones ||
        hasUncoveredUnknownStateWithoutCoords ||
        (nationwideFailed && pointGroups.size === 0)
      ) {
        failedPartitions.push("nationwide");
        if (errors.length === 0) {
          errors.push("No valid NWS area codes available for fallback");
        }
      }
    } else {
      if (hasMarineOrTerritoryZones) {
        for (const code of marineCodes) {
          failedPartitions.push(`marine:${code}`);
        }
      }
      if (nationwideFailed && hasUncoveredUnknownStateWithoutCoords) {
        failedPartitions.push("nationwide");
      }

      const stateQueries = await Promise.allSettled(
        validStates.map(async (state) => {
          const url = `https://api.weather.gov/alerts/active?area=${state}&status=actual&message_type=alert,update`;
          const res = await fetchWithTimeout(
            url,
            {
              headers: { "User-Agent": userAgent, Accept: "application/geo+json" }
            },
            FETCH_TIMEOUTS.nws
          );
          if (!res.ok) {
            throw new Error(`NWS API error HTTP ${res.status} for state ${state}`);
          }
          return { partition: `state:${state}`, data: await res.json() };
        })
      );

      for (let i = 0; i < stateQueries.length; i++) {
        const r = stateQueries[i];
        const state = validStates[i];
        if (r.status === "fulfilled" && r.value) {
          succeededCount++;
          alertsGeojsonList.push(r.value);
        } else if (r.status === "rejected") {
          failedPartitions.push(`state:${state}`);
          errors.push(r.reason?.message || `NWS API request failed for state ${state}`);
        }
      }
    }
  }

  // Flag deferred points as partial/failed only if an unchecked point has waited over 30 minutes
  const overdueDeferred = [];
  for (const partition of deferredPartitions) {
    const entry = pointState.points[partition];
    const waitingSince = entry?.lastCheckedAt ?? entry?.firstSeenAt ?? now;
    if (now - waitingSince > NWS_POINT_OVERDUE_MS) {
      overdueDeferred.push(partition);
    }
  }
  if (overdueDeferred.length > 0) {
    for (const partition of overdueDeferred) {
      if (!failedPartitions.includes(partition)) {
        failedPartitions.push(partition);
      }
    }
    errors.push(
      `${overdueDeferred.length} NWS point check(s) waited over ${Math.round(NWS_POINT_OVERDUE_MS / 60000)} minutes`
    );
  }

  if (alertsGeojsonList.length === 0) {
    const status = failedPartitions.length === 0 ? "ok" : "failed";
    return {
      matchedAlerts: [],
      facilityAlertMap: new Map(),
      items: [],
      seen: 0,
      status,
      failedPartitions,
      deferredPartitions,
      uncheckedCount,
      errors,
      pointState: normalizedPointState,
      isFeedResultEnvelope: true
    };
  }

  const matchedAlertsMap = new Map();
  const nonVtecSeriesToAlertIdMap = new Map(); // seriesKey -> alertId
  const facilityAlertMap = new Map(); // facilityId -> [alert]

  // Hoist poll-invariant settings outside the feature loop
  const nwsBufferMiles = Math.max(0, Number(config?.nws?.bufferMiles ?? 2.0));
  const disabledNwsTypes = config?.nws?.disabledEventTypes || config?.disabledAlertTypes?.nws || [];
  const disabledAirnowTypes = config?.disabledAlertTypes?.airnow || [];
  const isAirQualityDisabled =
    config?.feeds?.airnow?.enabled === false ||
    config?.airnow?.enabled === false ||
    (Array.isArray(disabledAirnowTypes) && disabledAirnowTypes.length > 0);

  // Build per-poll facility index once before iterating features
  const coordFacilities = [];
  const ugcToFacilities = new Map();
  const sameToFacilities = new Map();
  let fleetMinLat = 90;
  let fleetMaxLat = -90;
  let fleetMinLon = 180;
  let fleetMaxLon = -180;

  for (let i = 0; i < facilities.length; i++) {
    const fac = facilities[i];
    const coords = getFacilityCoords(fac);
    if (coords) {
      coordFacilities.push({ fac, lat: coords.lat, lon: coords.lon });
      if (coords.lat < fleetMinLat) fleetMinLat = coords.lat;
      if (coords.lat > fleetMaxLat) fleetMaxLat = coords.lat;
      if (coords.lon < fleetMinLon) fleetMinLon = coords.lon;
      if (coords.lon > fleetMaxLon) fleetMaxLon = coords.lon;
    }

    const facZone = fac.zoneUgc ? String(fac.zoneUgc).trim().toUpperCase() : "";
    const facCounty = fac.countyFips ? String(fac.countyFips).trim().toUpperCase() : "";
    const facFire = fac.fireZone ? String(fac.fireZone).trim().toUpperCase() : "";

    if (facZone) addFacilityToCodeIndex(ugcToFacilities, facZone, fac);
    if (facCounty) {
      for (const variant of expandCountyCodeVariants(facCounty)) {
        addFacilityToCodeIndex(ugcToFacilities, variant, fac);
        addFacilityToCodeIndex(sameToFacilities, variant, fac);
      }
    }
    if (facFire) addFacilityToCodeIndex(ugcToFacilities, facFire, fac);
  }

  const fleetBbox =
    coordFacilities.length > 0
      ? expandBoundingBox(
          { minLat: fleetMinLat, maxLat: fleetMaxLat, minLon: fleetMinLon, maxLon: fleetMaxLon },
          Math.max(nwsBufferMiles, 0.5)
        )
      : null;

  for (const { partition, data: stateGeojson } of alertsGeojsonList) {
    const features = stateGeojson.features || [];
    const pointGroup =
      typeof partition === "string" && partition.startsWith("point:") ? pointGroups.get(partition) : null;

    for (const feat of features) {
      const props = feat.properties || {};
      let eventName = props.event || "Weather Alert";

      // 1. Fast early rejections before geocode allocation, product ID extraction, or telemetry parsing
      if (isAirQualityDisabled && eventName.toLowerCase().includes("air quality")) {
        continue;
      }

      const rawStatus = props.status;
      if (rawStatus != null) {
        const normalizedStatus = String(rawStatus).trim().toLowerCase();
        if (normalizedStatus && normalizedStatus !== "actual") {
          continue;
        }
      }

      const rawMessageType = props.messageType;
      if (rawMessageType && String(rawMessageType).trim().toLowerCase() === "cancel") {
        continue;
      }

      if (props.ends && props.sent && new Date(props.ends).getTime() <= new Date(props.sent).getTime()) {
        continue;
      }

      const vtecList = props.parameters?.VTEC;
      if (Array.isArray(vtecList) && vtecList.length > 0) {
        let hasTestVtec = false;
        let matchedAnyVtec = false;
        let hasActiveOperationalVtec = false;
        for (let i = 0; i < vtecList.length; i++) {
          const rawVtec = String(vtecList[i] || "");
          if (TEST_VTEC_PREFIX_REGEX.test(rawVtec)) {
            hasTestVtec = true;
            break;
          }
          const m = rawVtec.match(ANY_VTEC_REGEX);
          if (!m) continue;
          matchedAnyVtec = true;
          const productClass = m[1];
          const action = m[2];
          if (productClass === "T") {
            hasTestVtec = true;
            break;
          }
          if (productClass === "O" && !TERMINAL_VTEC_ACTIONS.has(action)) {
            hasActiveOperationalVtec = true;
          }
        }
        if (hasTestVtec || (matchedAnyVtec && !hasActiveOperationalVtec)) {
          continue;
        }
      }

      // 2. Facility matching before heavy alert enrichment
      const geom = feat.geometry;
      const hasPolygon = Boolean(geom && (geom.type === "Polygon" || geom.type === "MultiPolygon"));
      const impactedFacilities = [];

      if (pointGroup) {
        if (hasPolygon) {
          const featBbox = getGeometryBoundingBox(geom);
          if (featBbox) {
            for (let i = 0; i < pointGroup.entries.length; i++) {
              const entry = pointGroup.entries[i];
              const isImpacted =
                nwsBufferMiles > 0
                  ? pointNearGeometry(entry.lat, entry.lon, geom, nwsBufferMiles, featBbox)
                  : pointInGeometry(entry.lat, entry.lon, geom, featBbox);
              if (isImpacted) {
                impactedFacilities.push(entry.fac);
              }
            }
          }
        } else {
          for (let i = 0; i < pointGroup.entries.length; i++) {
            impactedFacilities.push(pointGroup.entries[i].fac);
          }
        }
      } else if (hasPolygon) {
        // Polygon takes STRICT priority: Ray-casting inside polygon or within configured NWS buffer.
        // Do NOT fall back to county UGC! Facilities in the county but outside the polygon are unimpacted.
        if (fleetBbox) {
          const featBbox = getGeometryBoundingBox(geom);
          if (featBbox && bboxesOverlap(featBbox, fleetBbox)) {
            for (let i = 0; i < coordFacilities.length; i++) {
              const entry = coordFacilities[i];
              const isImpacted =
                nwsBufferMiles > 0
                  ? pointNearGeometry(entry.lat, entry.lon, geom, nwsBufferMiles, featBbox)
                  : pointInGeometry(entry.lat, entry.lon, geom, featBbox);
              if (isImpacted) {
                impactedFacilities.push(entry.fac);
              }
            }
          }
        }
      } else {
        // Fallback: UGC / County / Fire Weather Zone match (ONLY when NWS provides no polygon geometry)
        let matchedSet = null;
        const ugcList = props.geocode?.UGC;
        if (Array.isArray(ugcList) && ugcList.length > 0 && ugcToFacilities.size > 0) {
          for (let i = 0; i < ugcList.length; i++) {
            const code = String(ugcList[i]).trim().toUpperCase();
            if (!code) continue;
            const directMatched = ugcToFacilities.get(code);
            if (directMatched) {
              if (!matchedSet) matchedSet = new Set();
              for (let j = 0; j < directMatched.length; j++) {
                const fac = directMatched[j];
                if (!matchedSet.has(fac)) {
                  matchedSet.add(fac);
                  impactedFacilities.push(fac);
                }
              }
            } else {
              for (const variant of expandCountyCodeVariants(code)) {
                const matched = ugcToFacilities.get(variant);
                if (!matched) continue;
                if (!matchedSet) matchedSet = new Set();
                for (let j = 0; j < matched.length; j++) {
                  const fac = matched[j];
                  if (!matchedSet.has(fac)) {
                    matchedSet.add(fac);
                    impactedFacilities.push(fac);
                  }
                }
              }
            }
          }
        }

        const sameList = props.geocode?.SAME;
        if (Array.isArray(sameList) && sameList.length > 0 && sameToFacilities.size > 0) {
          for (let i = 0; i < sameList.length; i++) {
            const code = String(sameList[i]).trim().toUpperCase();
            if (!code) continue;
            const directMatched = sameToFacilities.get(code);
            if (directMatched) {
              if (!matchedSet) matchedSet = new Set();
              for (let j = 0; j < directMatched.length; j++) {
                const fac = directMatched[j];
                if (!matchedSet.has(fac)) {
                  matchedSet.add(fac);
                  impactedFacilities.push(fac);
                }
              }
            } else {
              for (const variant of expandCountyCodeVariants(code)) {
                const matched = sameToFacilities.get(variant);
                if (!matched) continue;
                if (!matchedSet) matchedSet = new Set();
                for (let j = 0; j < matched.length; j++) {
                  const fac = matched[j];
                  if (!matchedSet.has(fac)) {
                    matchedSet.add(fac);
                    impactedFacilities.push(fac);
                  }
                }
              }
            }
          }
        }

        // If alert provides non-polygon geometry (e.g. Point or GeometryCollection)
        if (geom && fleetBbox) {
          const featBbox = getGeometryBoundingBox(geom);
          if (featBbox && bboxesOverlap(featBbox, fleetBbox)) {
            for (let i = 0; i < coordFacilities.length; i++) {
              const entry = coordFacilities[i];
              if (matchedSet?.has(entry.fac)) continue;
              if (pointNearGeometry(entry.lat, entry.lon, geom, nwsBufferMiles, featBbox)) {
                if (!matchedSet) matchedSet = new Set();
                matchedSet.add(entry.fac);
                impactedFacilities.push(entry.fac);
              }
            }
          }
        }
      }

      if (impactedFacilities.length === 0) {
        continue;
      }

      // 3. Deferred alert enrichment (only for matched alerts)
      const severity = props.severity || "Unknown";
      // Prefer VTEC hazard end time (props.ends) over text bulletin statement expiration (props.expires)
      // so routine 6-12h continuation (CON) statements do not trigger false [EXTENDED] notifications.
      const expires = props.ends || props.expires || null;
      // Prefer hazard onset time (props.onset) over bulletin issuance time (props.effective)
      // so future-onset advisories (e.g. Frost/Freeze tonight) show the true hazard window.
      const effective = props.onset || props.effective || props.sent || null;
      const ugcList = props.geocode?.UGC || [];
      const ugcSet = new Set(ugcList.map((u) => String(u).trim().toUpperCase()));

      // Stable Event ID, VTEC parsing & canonical IEM/NWS PRODUCT_ID extraction
      let eventKey = null;
      let vtecString = null;
      let vtecAction = null;
      const parsedVtecs = [];
      if (Array.isArray(vtecList) && vtecList.length > 0) {
        // Format: /action.office.phenomena.significance.etn.times/
        // Example: /O.CON.KCHS.TO.A.0679.000000T0000Z-261011T0000Z/
        for (const rawVtec of vtecList) {
          const candidate = String(rawVtec || "");
          const m = candidate.match(VTEC_REGEX);
          if (!m) continue;
          const action = m[1]; // NEW, CON, EXT, EXA, EXB, COR, ROU, CAN, EXP, UPG
          const office = m[2];
          const phenomena = m[3];
          const significance = m[4];
          const etn = m[5];
          // Scope all VTEC keys by issuing forecast office so concurrent watches across
          // different WFOs with the same phenomenon and ETN never collide.
          const parsedKey = `nws:${office}:${phenomena}:${significance}:${etn}`;
          parsedVtecs.push({
            raw: candidate,
            action,
            office,
            phenomena,
            significance,
            etn,
            eventKey: parsedKey
          });
        }
      }

      if (parsedVtecs.length > 0) {
        const activeVtecs = parsedVtecs.filter((v) => ACTIVE_VTEC_PRIORITY.includes(v.action));
        let selectedVtec = null;
        if (activeVtecs.length > 0) {
          activeVtecs.sort((a, b) => ACTIVE_VTEC_PRIORITY.indexOf(a.action) - ACTIVE_VTEC_PRIORITY.indexOf(b.action));
          selectedVtec = activeVtecs[0];
        } else {
          selectedVtec = parsedVtecs.find((v) => !TERMINAL_VTEC_ACTIONS.has(v.action)) || parsedVtecs[0];
        }
        vtecString = selectedVtec.raw;
        vtecAction = selectedVtec.action;
        eventKey = selectedVtec.eventKey;
      }

      // Extract canonical IEM / NWS WMO Product ID (YYYYMMDDHHmm-CCCC-TTAAii-AFOSPIL)
      const productInfo = extractNwsProductId(props, ugcSet, expires);
      if (!eventKey) {
        if (productInfo.seriesKey && nonVtecSeriesToAlertIdMap.has(productInfo.seriesKey)) {
          eventKey = nonVtecSeriesToAlertIdMap.get(productInfo.seriesKey);
        } else if (productInfo.nonVtecEventKey) {
          eventKey = productInfo.nonVtecEventKey;
        }
      }

      // Predecessor IDs that this message replaces/updates/continues
      const referencedIds = (props.references || [])
        .map((r) => {
          if (typeof r === "string") return r;
          return r?.["@id"] || r?.identifier || "";
        })
        .filter(Boolean);
      for (const v of parsedVtecs) {
        if (v.action === "UPG" && v.eventKey && v.eventKey !== eventKey && !referencedIds.includes(v.eventKey)) {
          referencedIds.push(v.eventKey);
        }
      }
      if (productInfo.productId && !referencedIds.includes(productInfo.productId)) {
        referencedIds.push(productInfo.productId);
      }
      if (productInfo.nonVtecEventKey && !referencedIds.includes(productInfo.nonVtecEventKey)) {
        referencedIds.push(productInfo.nonVtecEventKey);
      }
      if (productInfo.seriesKey && !referencedIds.includes(productInfo.seriesKey)) {
        referencedIds.push(productInfo.seriesKey);
      }

      // Stable ID: prefer persistent eventKey, fall back to props.id / feat.id
      const rawId = props.id || feat.id;
      const alertId = eventKey || rawId;

      // Hail & Wind Telemetry Extraction
      const hw = parseHailAndWindTelemetry(props);
      const telemetry = {};
      if (hw.hasHail) {
        telemetry.maxHailSize = `${hw.hailSizeInches.toFixed(2)}"`;
        telemetry.hailLabel = hw.hailLabel;
        telemetry.hailThreat = hw.hailThreat || "RADAR INDICATED";
        telemetry.hailSeverity = classifyHailDamageThreat(hw.hailSizeInches);
      }
      if (hw.hasWind) {
        telemetry.maxWindGust = hw.maxWindGust;
        telemetry.windThreat = hw.windThreat || "RADAR INDICATED";
      }
      if (hw.damageThreat) {
        telemetry.damageThreat = hw.damageThreat;
      }
      if (vtecString) {
        telemetry.vtec = vtecString;
      }
      if (productInfo.productId) {
        telemetry.productId = productInfo.productId;
      }
      if (productInfo.awipsId) {
        telemetry.awipsId = productInfo.awipsId;
      }

      // Tornado Warning Classification (Radar vs Verified)
      const isTorWarning = eventName.toLowerCase().startsWith("tornado warning");
      let torClass = null;
      if (isTorWarning) {
        torClass = classifyTornadoDetection(props);
        eventName = `Tornado Warning - ${torClass.classification}`;
        telemetry.tornadoClassification = torClass.classification;
        telemetry.tornadoDetection = torClass.rawDetection;
        telemetry.tornadoVerified = torClass.isVerified;
      }

      // Special Weather Statement Classification (10 explicit IEM IBW sub-types)
      const isSps = eventName.toLowerCase() === "special weather statement";
      let spsInfo = null;
      if (isSps) {
        spsInfo = classifySpecialWeatherStatement(props, hw);
        eventName = spsInfo.displayName;
        telemetry.spsCategory = spsInfo.categoryKey;
        telemetry.spsLabel = spsInfo.shortLabel;
      }

      // Check if this specific alert type (or SPS sub-category) was disabled in settings
      if (isNwsEventTypeDisabled(eventName, spsInfo?.categoryKey, disabledNwsTypes)) {
        continue;
      }

      if (!vtecString && productInfo.seriesKey && alertId) {
        nonVtecSeriesToAlertIdMap.set(productInfo.seriesKey, alertId);
      }

      let alertDescription = props.description || "";
      if (isTorWarning && torClass) {
        if (!alertDescription.startsWith("[DETECTION STATUS:")) {
          alertDescription = `[DETECTION STATUS: ${torClass.statusText}]\n\n${alertDescription}`;
        }
      }

      const cleanHeadline = extractCleanNwsHeadline(props, eventName);

      // Populate per-facility alert map
      for (let i = 0; i < impactedFacilities.length; i++) {
        const fac = impactedFacilities[i];
        if (!facilityAlertMap.has(fac.id)) facilityAlertMap.set(fac.id, []);
        // Prevent duplicate alert entry in single facility's alert list
        const existingList = facilityAlertMap.get(fac.id);
        if (!existingList.some((a) => a.alertId === alertId)) {
          existingList.push({
            alertId,
            productId: productInfo.productId,
            awipsId: productInfo.awipsId,
            event: eventName,
            severity,
            headline: cleanHeadline,
            effective,
            expires,
            telemetry: Object.keys(telemetry).length > 0 ? telemetry : null,
            hailSize: hw.hasHail ? `${hw.hailSizeInches.toFixed(2)}"` : null,
            hailLabel: hw.hailLabel,
            maxWindGust: hw.maxWindGust,
            tornadoClassification: torClass ? torClass.classification : null
          });
        }
      }

      if (matchedAlertsMap.has(alertId)) {
        const existing = matchedAlertsMap.get(alertId);
        const merged = new Set([...existing.affectedFacilityIds, ...impactedFacilities.map((f) => f.id)]);
        existing.affectedFacilityIds = Array.from(merged);
        if (partition) {
          const existingParts = Array.isArray(existing.feedPartitions)
            ? existing.feedPartitions
            : existing.feedPartition
              ? [existing.feedPartition]
              : [];
          if (!existingParts.includes(partition)) {
            existing.feedPartitions = [...existingParts, partition];
          }
        }
        // Merge referenced predecessor IDs
        if (referencedIds.length > 0) {
          existing.referencedIds = Array.from(new Set([...(existing.referencedIds || []), ...referencedIds]));
        }
        if (rawId && rawId !== existing.rawId) {
          existing.referencedIds = Array.from(
            new Set([...(existing.referencedIds || []), existing.rawId, rawId].filter(Boolean))
          );
        }
        // Preserve earliest start time across unified watch bulletins
        if (effective && existing.effective) {
          if (new Date(effective).getTime() < new Date(existing.effective).getTime()) {
            existing.effective = effective;
          }
        }
        // Preserve latest expiration time across unified watch bulletins
        if (expires && existing.expires) {
          if (new Date(expires).getTime() > new Date(existing.expires).getTime()) {
            existing.expires = expires;
          }
        }
        // Merge or adopt geometry across unified segments
        if (feat.geometry) {
          existing.geometry = mergeAlertGeometries(existing.geometry, feat.geometry);
        }
        // If incoming bulletin is a correction (CCA/CCB) or newer transmission, adopt updated text & headline
        const incomingSentTs = props.sent ? new Date(props.sent).getTime() : 0;
        const existingSentTs = existing.sent ? new Date(existing.sent).getTime() : 0;
        const isNewerOrCorrected = productInfo.isCorrection || incomingSentTs > existingSentTs;
        if (isNewerOrCorrected) {
          if (rawId) existing.rawId = rawId;
          if (productInfo.productId) existing.productId = productInfo.productId;
          if (alertDescription) existing.description = alertDescription;
          if (props.instruction) existing.instruction = props.instruction;
          if (cleanHeadline) existing.headline = cleanHeadline;
          if (props.sent) existing.sent = props.sent;
        } else if (
          !existing.headline ||
          existing.headline.toLowerCase().startsWith("special weather statement issued")
        ) {
          if (cleanHeadline) {
            existing.headline = cleanHeadline;
          }
        }
        // Merge telemetry
        if (Object.keys(telemetry).length > 0) {
          existing.telemetry = { ...(existing.telemetry || {}), ...telemetry };
        }
        if (hw.hasHail && (!existing.hailSize || isNewerOrCorrected)) {
          existing.hailSize = `${hw.hailSizeInches.toFixed(2)}"`;
          existing.hailLabel = hw.hailLabel;
        }
        if (hw.hasWind && (!existing.maxWindGust || isNewerOrCorrected)) {
          existing.maxWindGust = hw.maxWindGust;
        }
        if (torClass?.isVerified && !existing.telemetry?.tornadoVerified) {
          existing.event = "Tornado Warning - Verified";
          existing.tornadoClassification = "Verified";
          if (!existing.description.startsWith("[DETECTION STATUS: CONFIRMED")) {
            existing.description =
              `[DETECTION STATUS: ${torClass.statusText}]\n\n` +
              existing.description.replace(/^\[DETECTION STATUS:[^\]]+\]\n\n/, "");
          }
        }
      } else {
        matchedAlertsMap.set(alertId, {
          id: alertId,
          rawId,
          eventKey,
          productId: productInfo.productId,
          awipsId: productInfo.awipsId,
          seriesKey: productInfo.seriesKey,
          vtec: vtecString,
          vtecAction,
          referencedIds,
          source: "nws",
          feedPartition: partition,
          feedPartitions: partition ? [partition] : [],
          event: eventName,
          severity,
          headline: cleanHeadline,
          description: alertDescription,
          instruction: props.instruction || "",
          sent: props.sent || null,
          effective,
          expires,
          geometry: feat.geometry || null,
          affectedFacilityIds: impactedFacilities.map((f) => f.id),
          telemetry: Object.keys(telemetry).length > 0 ? telemetry : null,
          spsCategory: spsInfo ? spsInfo.categoryKey : null,
          hailSize: hw.hasHail ? `${hw.hailSizeInches.toFixed(2)}"` : null,
          hailLabel: hw.hailLabel,
          maxWindGust: hw.maxWindGust,
          tornadoClassification: torClass ? torClass.classification : null
        });
      }
    }
  }

  const matchedAlerts = Array.from(matchedAlertsMap.values());
  const status = failedPartitions.length === 0 ? "ok" : succeededCount > 0 ? "partial" : "failed";
  return {
    matchedAlerts,
    facilityAlertMap,
    items: matchedAlerts,
    seen: alertsGeojsonList.reduce((sum, list) => sum + (list.data?.features?.length || 0), 0),
    status,
    failedPartitions,
    deferredPartitions,
    uncheckedCount,
    errors,
    pointState: normalizedPointState,
    isFeedResultEnvelope: true
  };
}
