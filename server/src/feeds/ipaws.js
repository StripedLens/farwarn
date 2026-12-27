// server/src/feeds/ipaws.js
// Ponytail: FEMA IPAWS & Civil Emergency Warning ingestion engine.
// Handles Law Enforcement Warnings (active shooter, lockdown), Civil Emergency Messages (CEM),
// Shelter-in-Place orders, and OpenFEMA Disaster Declarations.

import { isCountyCode, normalizeCountyName } from "../engine/county.js";
import { extractFacilityStates } from "../engine/spatial.js";
import { buildCountyFips5, expandCountyCodeVariants, matchesWordBoundary } from "../engine/states.js";
import { fetchPinnedWithTimeout, fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { validateOutboundUrlPinned } from "../security/outbound.js";
import { createFeedResult, summarizePartitionedResult } from "./result.js";

// Official Civil & Law Enforcement Event Codes from NWS NWEM / EAS / WEA
export const CIVIL_EMERGENCY_CODES = {
  LEW: { name: "Law Enforcement Warning", severity: "Extreme", urgency: "Immediate" },
  SPW: { name: "Shelter in Place Warning", severity: "Extreme", urgency: "Immediate" },
  CEM: { name: "Civil Emergency Message", severity: "Extreme", urgency: "Immediate" },
  CDW: { name: "Civil Danger Warning", severity: "Extreme", urgency: "Immediate" },
  HMW: { name: "Hazardous Materials Warning", severity: "Severe", urgency: "Immediate" },
  EVI: { name: "Immediate Evacuation Warning", severity: "Extreme", urgency: "Immediate" },
  CAE: { name: "Child Abduction Emergency", severity: "Severe", urgency: "Immediate" },
  BLU: { name: "Blue Alert", severity: "Severe", urgency: "Immediate" },
  TOE: { name: "911 Telephone Outage Emergency", severity: "Moderate", urgency: "Expected" },
  LAE: { name: "Local Area Emergency", severity: "Severe", urgency: "Immediate" },
  EAN: { name: "Emergency Action Notification", severity: "Extreme", urgency: "Immediate" }
};

/**
 * Parses Common Alerting Protocol (CAP) XML snippet for FEMA IPAWS feeds.
 */
export function parseCapXmlAlerts(xmlText) {
  const alerts = [];
  const alertBlocks = xmlText.match(/<(?:[a-zA-Z0-9_-]+:)?alert[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?alert>/gi) || [];

  for (const block of alertBlocks) {
    const idMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?identifier>(.*?)<\/(?:[a-zA-Z0-9_-]+:)?identifier>/i);
    const eventMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?event>(.*?)<\/(?:[a-zA-Z0-9_-]+:)?event>/i);
    const headlineMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?headline>(.*?)<\/(?:[a-zA-Z0-9_-]+:)?headline>/i);
    const descMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?description>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?description>/i);
    const severityMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?severity>(.*?)<\/(?:[a-zA-Z0-9_-]+:)?severity>/i);
    const urgencyMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?urgency>(.*?)<\/(?:[a-zA-Z0-9_-]+:)?urgency>/i);
    const areaDescMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?areaDesc>(.*?)<\/(?:[a-zA-Z0-9_-]+:)?areaDesc>/i);
    const expiresMatch = block.match(/<(?:[a-zA-Z0-9_-]+:)?expires>(.*?)<\/(?:[a-zA-Z0-9_-]+:)?expires>/i);

    if (idMatch && eventMatch) {
      alerts.push({
        id: `ipaws:${idMatch[1].trim()}`,
        source: "fema_ipaws",
        event: eventMatch[1].trim(),
        headline: headlineMatch ? headlineMatch[1].trim() : eventMatch[1].trim(),
        description: descMatch ? descMatch[1].trim() : undefined,
        severity: severityMatch ? severityMatch[1].trim() : "Severe",
        urgency: urgencyMatch ? urgencyMatch[1].trim() : "Immediate",
        areaDesc: areaDescMatch ? areaDescMatch[1].trim() : "Regional Civil Area",
        expires: expiresMatch ? expiresMatch[1].trim() : new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
        effective: new Date().toISOString()
      });
    }
  }

  return alerts;
}

/**
 * Ingests live FEMA IPAWS civil alerts and OpenFEMA Disaster Declarations.
 */
export async function fetchIpawsAlerts(env = {}, config = {}, facilities = []) {
  if (
    config.ipaws?.enabled === false ||
    config.feeds?.ipaws?.enabled === false ||
    !facilities ||
    facilities.length === 0
  ) {
    return createFeedResult([], { status: "ok" });
  }

  const activeAlerts = [];
  const states = extractFacilityStates(facilities, "SC");
  let succeededCount = 0;
  const failedPartitions = [];
  const errors = [];

  // 1. Registered / Custom IPAWS-OPEN CAP XML Feed (if configured)
  const ipawsUrl = env.IPAWS_OPEN_URL || config.ipaws?.feedUrl;
  if (ipawsUrl) {
    const { href: safeIpawsUrl, lookup: pinnedLookup } = await validateOutboundUrlPinned(ipawsUrl, {
      label: "IPAWS feed URL"
    });
    try {
      const res = await fetchPinnedWithTimeout(
        safeIpawsUrl,
        {
          headers: { Accept: "application/xml, text/xml" },
          redirect: "error",
          lookup: pinnedLookup
        },
        FETCH_TIMEOUTS.ipaws
      );
      if (!res.ok) {
        failedPartitions.push("source:custom_cap");
        errors.push(`IPAWS custom CAP API error HTTP ${res.status}`);
      } else {
        succeededCount++;
        const xml = await res.text();
        const parsed = parseCapXmlAlerts(xml);
        for (const a of parsed) {
          const areaUpper = (a.areaDesc || "").toUpperCase();
          const matchedIds = facilities
            .filter((f) => {
              if (f.state && areaUpper.includes(f.state.toUpperCase())) return true;
              if (f.county && areaUpper.includes(f.county.toUpperCase())) return true;
              if (f.name && areaUpper.includes(f.name.toUpperCase())) return true;
              return false;
            })
            .map((f) => f.id);

          a.affectedFacilityIds = matchedIds.length > 0 ? matchedIds : facilities.map((f) => f.id);
          a.feedPartition = "source:custom_cap";
          activeAlerts.push(a);
        }
      }
    } catch (err) {
      console.warn(`[IPAWS] Custom feed fetch error: ${err.message}`);
      failedPartitions.push("source:custom_cap");
      errors.push(err?.message || "IPAWS custom feed fetch failed");
    }
  }

  // 2. OpenFEMA Major Disaster & Emergency Declarations API (Free / Public Domain)
  if (config.ipaws?.includeOpenFema !== false) {
    try {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().split("T")[0];
      const url = `https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?$filter=declarationDate%20gt%20'${sevenDaysAgo}'&$orderby=declarationDate%20desc&$top=50`;

      const res = await fetchWithTimeout(
        url,
        {
          headers: { Accept: "application/json" },
          redirect: "error"
        },
        FETCH_TIMEOUTS.ipaws
      );
      if (!res.ok) {
        failedPartitions.push("source:openfema");
        errors.push(`OpenFEMA API error HTTP ${res.status}`);
      } else {
        succeededCount++;
        const data = await res.json();
        const declarations = data.DisasterDeclarationsSummaries || [];

        // Group declarations by disasterNumber to avoid duplicates
        const disasterMap = new Map();

        for (const dec of declarations) {
          const decState = (dec.state || "").toUpperCase();
          if (!states.includes(decState)) continue;

          const lowerArea = typeof dec.designatedArea === "string" ? dec.designatedArea.toLowerCase() : "";
          const isStatewide = lowerArea.includes("statewide") || lowerArea.includes("all counties");
          const decFips5 = buildCountyFips5(dec.fipsStateCode, dec.fipsCountyCode);
          const decCodeVariants = decFips5 ? expandCountyCodeVariants(decFips5) : null;
          const normalizedArea = dec.designatedArea ? normalizeCountyName(dec.designatedArea) : "";

          // Find facilities in this state and matching county FIPS or normalized county name
          const impactedFacilities = facilities.filter((f) => {
            if ((f.state || "").toUpperCase() !== decState) return false;
            if (isStatewide) return true;
            if (!dec.designatedArea && !decCodeVariants) return true;

            if (decCodeVariants) {
              const facCode = f.countyFips
                ? String(f.countyFips)
                : typeof f.county === "string" && isCountyCode(f.county)
                  ? f.county
                  : "";
              if (facCode) {
                for (const variant of expandCountyCodeVariants(facCode)) {
                  if (decCodeVariants.has(variant)) return true;
                }
              }
            }

            if (normalizedArea.length < 3) return false;
            const normalizedFacCounty = typeof f.county === "string" ? normalizeCountyName(f.county) : "";
            if (normalizedFacCounty.length < 3) return false;

            return (
              normalizedArea === normalizedFacCounty ||
              matchesWordBoundary(normalizedArea, normalizedFacCounty) ||
              matchesWordBoundary(normalizedFacCounty, normalizedArea)
            );
          });

          if (impactedFacilities.length === 0) continue;

          const key = `fema:dec:${dec.disasterNumber}`;
          if (disasterMap.has(key)) {
            const existing = disasterMap.get(key);
            const merged = new Set([...existing.affectedFacilityIds, ...impactedFacilities.map((f) => f.id)]);
            existing.affectedFacilityIds = Array.from(merged);
          } else {
            const decType =
              dec.declarationType === "DR" ? "Major Disaster Declaration" : "Federal Emergency Declaration";
            disasterMap.set(key, {
              id: key,
              source: "openfema",
              feedPartition: "source:openfema",
              event: `FEMA ${decType}: ${dec.declarationTitle || dec.incidentType}`,
              headline: `${dec.declarationTitle} (Disaster #${dec.disasterNumber}) affecting ${dec.state}`,
              description: `Federal assistance authorized for ${dec.incidentType}. Designated areas include ${dec.designatedArea || dec.state}.`,
              severity: dec.declarationType === "DR" ? "Extreme" : "Severe",
              urgency: "Expected",
              certainty: "Observed",
              effective: dec.declarationDate || new Date().toISOString(),
              expires: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
              affectedFacilityIds: impactedFacilities.map((f) => f.id)
            });
          }
        }

        activeAlerts.push(...Array.from(disasterMap.values()));
      }
    } catch (err) {
      failedPartitions.push("source:openfema");
      errors.push(err?.message || "OpenFEMA fetch failed");
    }
  }

  return summarizePartitionedResult(activeAlerts, { succeededCount, failedPartitions, errors });
}
