// server/src/feeds/ipaws.js
// Ponytail: FEMA IPAWS & Civil Emergency Warning ingestion engine.
// Handles Law Enforcement Warnings (active shooter, lockdown), Civil Emergency Messages (CEM),
// Shelter-in-Place orders, and OpenFEMA Disaster Declarations.

import { isCountyCode, normalizeCountyName } from "../engine/county.js";
import { extractFacilityState, extractFacilityStates } from "../engine/spatial.js";
import { buildCountyFips5, expandCountyCodeVariants, matchesWordBoundary, US_STATE_NAMES } from "../engine/states.js";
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
      const rawExpires = expiresMatch ? expiresMatch[1].trim() : "";
      const expiresIsSynthetic = !rawExpires;
      alerts.push({
        id: `ipaws:${idMatch[1].trim()}`,
        source: "fema_ipaws",
        event: eventMatch[1].trim(),
        headline: headlineMatch ? headlineMatch[1].trim() : eventMatch[1].trim(),
        description: descMatch ? descMatch[1].trim() : undefined,
        severity: severityMatch ? severityMatch[1].trim() : "Severe",
        urgency: urgencyMatch ? urgencyMatch[1].trim() : "Immediate",
        areaDesc: areaDescMatch ? areaDescMatch[1].trim() : "Regional Civil Area",
        expires: rawExpires || new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
        ...(expiresIsSynthetic ? { expiresIsSynthetic: true } : {}),
        effective: new Date().toISOString()
      });
    }
  }

  return alerts;
}

const OPENFEMA_URL = "https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries";
const OPENFEMA_FIELDS =
  "disasterNumber,state,declarationType,declarationDate,declarationTitle,incidentType,designatedArea,fipsStateCode,fipsCountyCode";
// OpenFEMA returns one row per county, so a single large disaster can exceed 100 rows.
const OPENFEMA_PAGE_SIZE = 1000;
const OPENFEMA_MAX_PAGES = 3;

/**
 * Fetches the last 7 days of declarations for the given states, following pages until complete.
 */
async function fetchOpenFemaDeclarations(states) {
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().split("T")[0];
  const stateFilter = states.map((s) => `state eq '${s}'`).join(" or ");
  const filter = encodeURIComponent(`declarationDate gt '${since}' and (${stateFilter})`);
  const declarations = [];
  for (let page = 0; page < OPENFEMA_MAX_PAGES; page++) {
    const res = await fetchWithTimeout(
      `${OPENFEMA_URL}?$filter=${filter}&$select=${OPENFEMA_FIELDS}&$orderby=declarationDate%20desc,id&$top=${OPENFEMA_PAGE_SIZE}&$skip=${page * OPENFEMA_PAGE_SIZE}`,
      {
        headers: { Accept: "application/json" },
        redirect: "error"
      },
      FETCH_TIMEOUTS.ipaws
    );
    if (!res.ok) throw new Error(`OpenFEMA API error HTTP ${res.status}`);
    const rows = (await res.json()).DisasterDeclarationsSummaries || [];
    declarations.push(...rows);
    if (rows.length < OPENFEMA_PAGE_SIZE) break;
  }
  return declarations;
}

function getFacilityCountyCode(facility) {
  if (facility.countyFips) return String(facility.countyFips);
  return typeof facility.county === "string" && isCountyCode(facility.county) ? facility.county : "";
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
  const states = extractFacilityStates(facilities, null);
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
              const facState = extractFacilityState(f);
              if (facState && areaUpper.includes(facState)) return true;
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
      const femaStates = states.filter((s) => US_STATE_NAMES[s]);
      const declarations = femaStates.length > 0 ? await fetchOpenFemaDeclarations(femaStates) : [];
      succeededCount++;

      // Group declarations by disasterNumber to avoid duplicates
      const disasterMap = new Map();
      const addToDisaster = (key, dec, matched, isCountyUnconfirmed) => {
        if (matched.length === 0) return;
        const existing = disasterMap.get(key);
        if (existing) {
          existing.affectedFacilityIds = Array.from(
            new Set([...existing.affectedFacilityIds, ...matched.map((f) => f.id)])
          );
          return;
        }
        const decType = dec.declarationType === "DR" ? "Major Disaster Declaration" : "Federal Emergency Declaration";
        const areaText = isCountyUnconfirmed
          ? `Only some counties in ${dec.state} are designated, and this location's county is not known, so it may not be included.`
          : `Designated areas include ${dec.designatedArea || dec.state}.`;
        disasterMap.set(key, {
          id: key,
          source: "openfema",
          feedPartition: "source:openfema",
          event: `FEMA ${decType}: ${dec.declarationTitle || dec.incidentType}`,
          headline: `${isCountyUnconfirmed ? "[County not confirmed] " : ""}${dec.declarationTitle} (Disaster #${dec.disasterNumber}) affecting ${dec.state}`,
          description: `Federal assistance authorized for ${dec.incidentType}. ${areaText}`,
          severity: dec.declarationType === "DR" ? "Extreme" : "Severe",
          urgency: "Expected",
          certainty: "Observed",
          effective: dec.declarationDate || new Date().toISOString(),
          expires: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
          expiresIsSynthetic: true,
          affectedFacilityIds: matched.map((f) => f.id)
        });
      };

      for (const dec of declarations) {
        const decState = (dec.state || "").toUpperCase();
        if (!states.includes(decState)) continue;

        const lowerArea = typeof dec.designatedArea === "string" ? dec.designatedArea.toLowerCase() : "";
        const decFips5 = buildCountyFips5(dec.fipsStateCode, dec.fipsCountyCode);
        const decCodeVariants = decFips5 ? expandCountyCodeVariants(decFips5) : null;
        const normalizedArea = dec.designatedArea ? normalizeCountyName(dec.designatedArea) : "";
        const coversWholeState =
          lowerArea.includes("statewide") ||
          lowerArea.includes("all counties") ||
          (!dec.designatedArea && !decCodeVariants);

        const confirmed = [];
        const unconfirmed = [];
        for (const f of facilities) {
          if (extractFacilityState(f) !== decState) continue;
          if (coversWholeState) {
            confirmed.push(f);
            continue;
          }

          const facCode = getFacilityCountyCode(f);
          if (facCode && decCodeVariants) {
            let codeMatched = false;
            for (const variant of expandCountyCodeVariants(facCode)) {
              if (decCodeVariants.has(variant)) codeMatched = true;
            }
            if (codeMatched) {
              confirmed.push(f);
              continue;
            }
          }

          const facCounty = typeof f.county === "string" ? normalizeCountyName(f.county) : "";
          if (!facCode && !facCounty) {
            // Better a labelled notice than silently missing a declaration for this location
            unconfirmed.push(f);
            continue;
          }
          if (normalizedArea.length < 3 || facCounty.length < 3) continue;
          if (
            normalizedArea === facCounty ||
            matchesWordBoundary(normalizedArea, facCounty) ||
            matchesWordBoundary(facCounty, normalizedArea)
          ) {
            confirmed.push(f);
          }
        }

        const key = `fema:dec:${dec.disasterNumber}`;
        addToDisaster(key, dec, confirmed, false);
        // Kept as a separate alert so confirmed locations never carry the "not confirmed" label
        addToDisaster(`${key}:unconfirmed`, dec, unconfirmed, true);
      }

      // A statewide row can arrive after county rows for the same disaster
      for (const [key, alert] of disasterMap) {
        const confirmedAlert = disasterMap.get(key.replace(/:unconfirmed$/, ""));
        if (!key.endsWith(":unconfirmed") || !confirmedAlert) continue;
        const confirmedIds = new Set(confirmedAlert.affectedFacilityIds);
        alert.affectedFacilityIds = alert.affectedFacilityIds.filter((id) => !confirmedIds.has(id));
        if (alert.affectedFacilityIds.length === 0) disasterMap.delete(key);
      }

      activeAlerts.push(...disasterMap.values());
    } catch (err) {
      failedPartitions.push("source:openfema");
      errors.push(err?.message || "OpenFEMA fetch failed");
    }
  }

  return summarizePartitionedResult(activeAlerts, { succeededCount, failedPartitions, errors });
}
