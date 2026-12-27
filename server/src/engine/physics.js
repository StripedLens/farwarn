// server/src/engine/physics.js
// Ponytail: clean closed-form physics equations. Zero external scientific dependencies.

import { haversineDistance } from "./spatial.js";
import { GMPE_CONSTANTS } from "../pipeline-metadata.js";

/**
 * Computes the felt radius (miles) of an earthquake using a USGS Ground Motion
 * Prediction Equation (GMPE) considering magnitude and hypocentral depth.
 */
export function calculateEarthquakeFeltRadius(magnitude, depthKm = GMPE_CONSTANTS.defaultDepthKm) {
  const m = Number(magnitude);
  const d = Math.max(GMPE_CONSTANTS.minDepthKm, Number(depthKm));
  if (Number.isNaN(m) || m < GMPE_CONSTANTS.minMagnitudeForRadius) return 0;

  // Logarithmic empirical attenuation formula: R = 10^(0.43*M - 0.003*depth - 0.75)
  const exponent = GMPE_CONSTANTS.magnitudeCoeff * m - GMPE_CONSTANTS.depthCoeff * d - GMPE_CONSTANTS.intercept;
  const rawRadiusMiles = Math.pow(10, exponent);

  // Safety floor: Minimum 15 miles for M3.0+, capped at reasonable maximum
  const minFloor = m >= 3.0 ? GMPE_CONSTANTS.minFloorM3PlusMiles : GMPE_CONSTANTS.minFloorSubM3Miles;
  return Math.min(GMPE_CONSTANTS.maxCapMiles, Math.max(minFloor, Math.round(rawRadiusMiles * 10) / 10));
}

/**
 * Determines whether an earthquake impacts a facility based on GMPE felt radius.
 */
export function isEarthquakeImpactful(quakeLat, quakeLon, magnitude, depthKm, facilityLat, facilityLon) {
  const distanceMiles = haversineDistance(quakeLat, quakeLon, facilityLat, facilityLon);
  const feltRadius = calculateEarthquakeFeltRadius(magnitude, depthKm);
  return {
    impacted: distanceMiles <= feltRadius,
    distanceMiles: Math.round(distanceMiles * 10) / 10,
    feltRadiusMiles: feltRadius
  };
}

/**
 * Computes effective wildfire buffer distance (miles).
 * Automatically expands from standard (default 5.0 mi) to escalated (default 15.0 mi)
 * if active Red Flag Warnings or Fire Weather conditions are present.
 */
export function calculateWildfireBuffer(options = {}) {
  const standardBuffer = Math.max(1.0, Number(options.standardBufferMiles ?? 5.0));
  const escalatedBuffer = Math.max(standardBuffer, Number(options.escalatedBufferMiles ?? 15.0));
  const isRedFlag = Boolean(options.isRedFlagWarning);

  return isRedFlag ? escalatedBuffer : standardBuffer;
}

/**
 * Standard NWS / Insurance hail diameter scale with everyday comparison objects.
 */
export const HAIL_SIZE_REFERENCE_TABLE = [
  { size: 0.25, label: "Pea", tier: "Sub-Severe" },
  { size: 0.5, label: "Marble", tier: "Sub-Severe" },
  { size: 0.75, label: "Penny / Dime", tier: "Sub-Severe" },
  { size: 0.88, label: "Nickel", tier: "Sub-Severe" },
  { size: 1.0, label: "Quarter", tier: "Severe" },
  { size: 1.25, label: "Half Dollar", tier: "Severe" },
  { size: 1.5, label: "Ping Pong Ball", tier: "Severe" },
  { size: 1.75, label: "Golf Ball", tier: "Very Severe" },
  { size: 2.0, label: "Hen Egg / Lime", tier: "Very Severe" },
  { size: 2.5, label: "Tennis Ball", tier: "Destructive" },
  { size: 2.75, label: "Baseball", tier: "Destructive" },
  { size: 3.0, label: "Teacup", tier: "Destructive" },
  { size: 4.0, label: "Grapefruit", tier: "Catastrophic" },
  { size: 4.5, label: "Softball", tier: "Catastrophic" }
];

/**
 * Returns standard everyday reference object label for hail diameter in inches.
 */
export function getHailReferenceLabel(inches) {
  const num = Number(inches);
  if (Number.isNaN(num) || num <= 0) return null;
  let closest = HAIL_SIZE_REFERENCE_TABLE[0];
  let minDiff = Math.abs(closest.size - num);
  for (const entry of HAIL_SIZE_REFERENCE_TABLE) {
    const diff = Math.abs(entry.size - num);
    if (diff < minDiff) {
      minDiff = diff;
      closest = entry;
    }
  }
  return closest.label;
}

/**
 * Categorizes hail size into meteorological damage tiers.
 */
export function classifyHailDamageThreat(inches) {
  const num = Number(inches);
  if (Number.isNaN(num) || num <= 0) return "Unknown";
  if (num < 1.0) return "Sub-Severe";
  if (num < 1.75) return "Severe";
  if (num < 2.5) return "Very Severe";
  if (num < 4.0) return "Destructive";
  return "Catastrophic";
}

/**
 * Robustly parses hail diameter and maximum wind gusts from NWS CAP 1.2 parameters
 * or freeform text description bulletins.
 */
export function parseHailAndWindTelemetry(props = {}) {
  const params = props.parameters || {};
  let hailSizeInches = null;
  let hailLabel = null;
  let hailThreat = null;
  let maxWindGust = null;
  let windThreat = null;
  let damageThreat = null;

  // 1. Direct machine-readable parameters in NWS CAP 1.2
  if (params.maxHailSize && Array.isArray(params.maxHailSize) && params.maxHailSize.length > 0) {
    const val = parseFloat(params.maxHailSize[0]);
    if (!Number.isNaN(val) && val > 0) {
      hailSizeInches = val;
    }
  } else if (typeof params.maxHailSize === "string" || typeof params.maxHailSize === "number") {
    const val = parseFloat(params.maxHailSize);
    if (!Number.isNaN(val) && val > 0) hailSizeInches = val;
  }

  if (params.hailThreat && Array.isArray(params.hailThreat) && params.hailThreat.length > 0) {
    hailThreat = String(params.hailThreat[0]).trim();
  }

  if (params.maxWindGust && Array.isArray(params.maxWindGust) && params.maxWindGust.length > 0) {
    maxWindGust = String(params.maxWindGust[0]).trim();
  } else if (params.maxWindGust) {
    maxWindGust = String(params.maxWindGust).trim();
  }

  if (params.windThreat && Array.isArray(params.windThreat) && params.windThreat.length > 0) {
    windThreat = String(params.windThreat[0]).trim();
  }

  if (
    params.thunderstormDamageThreat &&
    Array.isArray(params.thunderstormDamageThreat) &&
    params.thunderstormDamageThreat.length > 0
  ) {
    damageThreat = String(params.thunderstormDamageThreat[0]).trim();
  }

  // 2. Fallback text parsing if parameters are omitted in bulletin body
  const nwsHeadlineStr = Array.isArray(params.NWSheadline) ? params.NWSheadline.join(" ") : params.NWSheadline || "";

  const fullText = [props.description || "", props.headline || "", props.instruction || "", nwsHeadlineStr].join(" ");

  if (hailSizeInches === null && fullText) {
    const hailMatch = fullText.match(
      /(?:HAIL(?:\s+THREAT)?|MAX\s+HAIL\s+SIZE)(?:\.\.\.|\:|\s+UP\s+TO)?\s*([0-9\.]+)\s*(?:IN(?:CH(?:ES)?)?|\")/i
    );
    if (hailMatch) {
      const val = parseFloat(hailMatch[1]);
      if (!Number.isNaN(val) && val > 0) hailSizeInches = val;
    } else {
      if (/softball(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 4.5;
      else if (/grapefruit(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 4.0;
      else if (/baseball(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 2.75;
      else if (/tennis\s+ball(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 2.5;
      else if (/golf\s*ball(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 1.75;
      else if (/ping\s*pong(?:\s+ball)?(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 1.5;
      else if (/quarter(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 1.0;
      else if (/nickel(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 0.88;
      else if (/dime(?:\s+size)?\s+hail|penny(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 0.75;
      else if (/pea(?:\s+size)?\s+hail/i.test(fullText)) hailSizeInches = 0.25;
    }
  }

  if (hailThreat === null && fullText) {
    if (/HAIL\s+THREAT\.\.\.RADAR\s+INDICATED/i.test(fullText)) hailThreat = "RADAR INDICATED";
    else if (/HAIL\s+THREAT\.\.\.OBSERVED/i.test(fullText)) hailThreat = "OBSERVED";
  }

  if (maxWindGust === null && fullText) {
    const windMatch =
      fullText.match(
        /(?:WIND(?:\s+GUST)?|MAX\s+WIND\s+GUST)(?:\.\.\.|\:|\s+UP\s+TO)?\s*([0-9]+)\s*(?:MPH|KTS|KNOTS)/i
      ) ||
      fullText.match(
        /(?:gusts?\s+(?:as\s+high\s+as|up\s+to|reaching|to|around|near|of)?\s*(?:[0-9]+\s*(?:to|-)\s*)?([0-9]+)\s*(?:mph|kts|knots))/i
      ) ||
      fullText.match(
        /(?:winds?(?:\s+of|\s+up\s+to|\s+to|\s+reaching|\s+around)?\s*(?:[0-9]+\s*(?:to|-)\s*)?([0-9]+)\s*(?:mph|kts|knots))/i
      );
    if (windMatch) {
      maxWindGust = `${windMatch[1]} MPH`;
    }
  }

  if (windThreat === null && fullText) {
    if (/WIND\s+THREAT\.\.\.RADAR\s+INDICATED/i.test(fullText)) windThreat = "RADAR INDICATED";
    else if (/WIND\s+THREAT\.\.\.OBSERVED/i.test(fullText)) windThreat = "OBSERVED";
  }

  if (hailSizeInches !== null) {
    hailLabel = getHailReferenceLabel(hailSizeInches);
  }

  return {
    hasHail: hailSizeInches !== null && hailSizeInches > 0,
    hailSizeInches,
    hailLabel,
    hailThreat,
    hasWind: Boolean(maxWindGust),
    maxWindGust,
    windThreat,
    damageThreat
  };
}

/**
 * Classifies a Tornado Warning bulletin as either Verified (observed/spotted on ground)
 * or Radar (radar-indicated rotation) based on standard NWS CAP 1.2 tags and bullet text.
 */
export function classifyTornadoDetection(props = {}) {
  const params = props.parameters || {};
  let rawDetection = null;

  if (params.tornadoDetection && Array.isArray(params.tornadoDetection) && params.tornadoDetection.length > 0) {
    rawDetection = String(params.tornadoDetection[0]).trim().toUpperCase();
  } else if (typeof params.tornadoDetection === "string" && params.tornadoDetection.trim()) {
    rawDetection = params.tornadoDetection.trim().toUpperCase();
  }

  const fullText = [props.description || "", props.headline || "", props.instruction || ""].join(" ");

  const isObservedTag = rawDetection === "OBSERVED" || rawDetection === "CONFIRMED";

  const isObservedText = Boolean(
    /TORNADO\.\.\.OBSERVED/i.test(fullText) ||
      /CONFIRMED\s+TORNADO/i.test(fullText) ||
      /TORNADO\s+CONFIRMED/i.test(fullText) ||
      /SPOTTED\s+(?:ON\s+THE\s+GROUND|ON\s+GROUND)/i.test(fullText) ||
      /OBSERVED\s+BY\s+(?:TRAINED|LAW|SPOTTERS|PUBLIC)/i.test(fullText) ||
      /SPOTTER\s+CONFIRMED/i.test(fullText) ||
      /TORNADO\s+EMERGENCY/i.test(fullText) ||
      /LARGE\s+AND\s+EXTREMELY\s+DANGEROUS\s+TORNADO/i.test(fullText)
  );

  const isVerified = isObservedTag || isObservedText;
  const classification = isVerified ? "Verified" : "Radar";
  const statusText = isVerified
    ? "CONFIRMED / SPOTTED ON GROUND (VERIFIED)"
    : "DOPPLER RADAR INDICATED ROTATION (RADAR)";

  return {
    isVerified,
    classification,
    statusText,
    rawDetection: rawDetection || (isVerified ? "OBSERVED" : "RADAR INDICATED")
  };
}

/**
 * Normalizes an alert into a canonical hazard category to accurately detect
 * whether a facility remains under an ongoing threat when an individual bulletin expires/resolves.
 */
export function normalizeHazardType(alert) {
  if (!alert) return "";
  // 1. If VTEC phenomena exists, use phenomena + significance
  // E.g., TO:W (Tornado Warning), TO:A (Tornado Watch), SV:W (Severe T-Storm Warning), FF:W (Flash Flood Warning)
  const vtec = alert.vtec || alert.telemetry?.vtec;
  if (vtec && typeof vtec === "string") {
    const m = vtec.match(/\/O\.[A-Z]+\.[A-Z]+\.([A-Z]+)\.([A-Z])\./);
    if (m) {
      const code = `${m[1]}:${m[2]}`;
      if (code === "TO:W") return "tornado_warning";
      if (code === "TO:A") return "tornado_watch";
      if (code === "SV:W") return "severe_thunderstorm_warning";
      if (code === "SV:A") return "severe_thunderstorm_watch";
      if (code === "FF:W") return "flash_flood_warning";
      if (code === "FL:W") return "flood_warning";
      if (code === "FL:A" || code === "FF:A") return "flood_watch";
      if (code === "MA:W") return "special_marine_warning";
      if (code === "WI:Y") return "wind_advisory";
      if (code === "HW:W") return "high_wind_warning";
      if (code === "HW:A") return "high_wind_watch";
      if (code === "HU:W") return "hurricane_warning";
      if (code === "HU:A") return "hurricane_watch";
      if (code === "TR:W") return "tropical_storm_warning";
      if (code === "TR:A") return "tropical_storm_watch";
      if (code === "FW:W" || code === "FW:A") return "wildfire";
      return `vtec:${code}`;
    }
  }

  // 2. Normalize by event name string
  const ev = (alert.event || alert.headline || "").toLowerCase().trim();
  if (ev.includes("tornado warning")) return "tornado_warning";
  if (ev.includes("tornado watch")) return "tornado_watch";
  if (ev.includes("severe thunderstorm warning")) return "severe_thunderstorm_warning";
  if (ev.includes("severe thunderstorm watch")) return "severe_thunderstorm_watch";
  if (ev.includes("flash flood warning")) return "flash_flood_warning";
  if (ev.includes("flood warning")) return "flood_warning";
  if (ev.includes("flood watch") || ev.includes("flash flood watch")) return "flood_watch";
  if (ev.includes("special marine warning")) return "special_marine_warning";
  if (
    ev.includes("spc") ||
    ev.includes("risk (level") ||
    ev.includes("severe weather outlook") ||
    ev.includes("thunderstorm outlook")
  )
    return "spc_outlook";
  if (ev.includes("wpc") || ev.includes("excessive rainfall")) return "wpc_ero";
  if (ev.includes("air quality")) return "air_quality";
  if (ev.includes("geomagnetic") || ev.includes("space weather")) return "space_weather";
  if (ev.includes("tsunami")) return "tsunami";
  if (ev.includes("earthquake")) return "earthquake";
  if (ev.includes("fire") || ev.includes("wildfire") || ev.includes("red flag")) return "wildfire";
  if (ev.includes("wind advisory")) return "wind_advisory";
  if (ev.includes("high wind warning")) return "high_wind_warning";
  if (
    ev.includes("boil water") ||
    ev.includes("water outage") ||
    ev.includes("water main") ||
    ev.includes("water / utility")
  )
    return "water_disruption";
  if (ev.includes("power outage") || ev.includes("power grid outage") || ev.includes("blackout")) return "power_outage";
  if (ev.includes("gas leak")) return "gas_hazmat";
  if (ev.includes("civil incident") || ev.includes("civil / security")) return "civil_incident";
  return ev.replace(/\s*-\s*(radar|verified|observed|confirmed)/i, "").trim();
}
