// server/src/feeds/tsunami.js
// Ponytail: NOAA National Tsunami Warning Center (NTWC) & Pacific Tsunami Warning Center (PTWC) feed.

import { haversineDistance, getFacilityCoords, matchFacilitiesToGeometry } from "../engine/spatial.js";
import { US_COASTAL_STATES, matchesStateInText } from "../engine/states.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS } from "../pipeline-metadata.js";
import { buildNwsUserAgent } from "../zones.js";
import { createFeedResult, summarizePartitionedResult } from "./result.js";

/**
 * Parses Atom / CAP XML entries from tsunami.gov (PAAQAtom.xml / PHEBAtom.xml).
 */
export function parseTsunamiAtomXml(xmlText) {
  if (!xmlText || typeof xmlText !== "string") return [];
  const entries = [];
  const entryRegex = /<(?:[a-zA-Z0-9_-]+:)?entry[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?entry>/gi;

  for (let match = entryRegex.exec(xmlText); match !== null; match = entryRegex.exec(xmlText)) {
    const entryBlock = match[0];

    const titleMatch = /<(?:[a-zA-Z0-9_-]+:)?title[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?title>/i.exec(entryBlock);
    const idMatch = /<(?:[a-zA-Z0-9_-]+:)?id[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?id>/i.exec(entryBlock);
    const summaryMatch = /<(?:[a-zA-Z0-9_-]+:)?summary[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?summary>/i.exec(
      entryBlock
    );
    const eventMatch = /<(?:[a-zA-Z0-9_-]+:)?event[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?event>/i.exec(entryBlock);
    const severityMatch = /<(?:[a-zA-Z0-9_-]+:)?severity[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?severity>/i.exec(
      entryBlock
    );
    const urgencyMatch = /<(?:[a-zA-Z0-9_-]+:)?urgency[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?urgency>/i.exec(
      entryBlock
    );
    const areaDescMatch = /<(?:[a-zA-Z0-9_-]+:)?areaDesc[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?areaDesc>/i.exec(
      entryBlock
    );
    const polygonMatch = /<(?:[a-zA-Z0-9_-]+:)?polygon[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?polygon>/i.exec(
      entryBlock
    );
    const pointMatch = /<(?:[a-zA-Z0-9_-]+:)?point[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?point>/i.exec(entryBlock);
    const expiresMatch = /<(?:[a-zA-Z0-9_-]+:)?expires[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?expires>/i.exec(
      entryBlock
    );
    const updatedMatch = /<(?:[a-zA-Z0-9_-]+:)?updated[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?updated>/i.exec(
      entryBlock
    );

    const title = titleMatch ? titleMatch[1].trim() : "Tsunami Advisory";
    const event = eventMatch ? eventMatch[1].trim() : title;
    const severity = severityMatch
      ? severityMatch[1].trim()
      : event.toLowerCase().includes("warning")
        ? "Extreme"
        : "Severe";
    const urgency = urgencyMatch ? urgencyMatch[1].trim() : "Immediate";
    const areaDesc = areaDescMatch ? areaDescMatch[1].trim() : "";
    const description = summaryMatch ? summaryMatch[1].replace(/<[^>]+>/g, " ").trim() : title;

    let geometry = null;
    if (polygonMatch) {
      const coordPairs = polygonMatch[1]
        .trim()
        .split(/\s+/)
        .map((pair) => {
          const [latStr, lonStr] = pair.split(",");
          return [Number(lonStr), Number(latStr)];
        })
        .filter((pt) => !Number.isNaN(pt[0]) && !Number.isNaN(pt[1]));

      if (coordPairs.length >= 3) {
        if (
          coordPairs[0][0] !== coordPairs[coordPairs.length - 1][0] ||
          coordPairs[0][1] !== coordPairs[coordPairs.length - 1][1]
        ) {
          coordPairs.push([...coordPairs[0]]);
        }
        geometry = { type: "Polygon", coordinates: [coordPairs] };
      }
    } else if (pointMatch) {
      const [latStr, lonStr] = pointMatch[1].trim().split(/\s+/);
      const lat = Number(latStr);
      const lon = Number(lonStr);
      if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
        geometry = { type: "Point", coordinates: [lon, lat] };
      }
    }

    const rawExpires = expiresMatch ? expiresMatch[1].trim() : "";
    const expiresIsSynthetic = !rawExpires;

    entries.push({
      id: idMatch ? idMatch[1].trim() : `tsunami:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      event,
      severity,
      urgency,
      certainty: "Likely",
      headline: title,
      description,
      areaDesc,
      geometry,
      effective: updatedMatch ? updatedMatch[1].trim() : new Date().toISOString(),
      expires: rawExpires || new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
      ...(expiresIsSynthetic ? { expiresIsSynthetic: true } : {})
    });
  }

  return entries;
}

/**
 * Ingests live tsunami bulletins from NOAA NTWC & PTWC (tsunami.gov).
 */
export async function fetchTsunamiAlerts(config = {}, facilities = [], env = {}) {
  if (config?.feeds?.tsunami?.enabled === false || !facilities || facilities.length === 0) {
    return createFeedResult([], { status: "ok" });
  }

  const centers = [
    // NTWC: US Atlantic / East Coast, Gulf Coast, West Coast, Alaska, Canada
    { partition: "center:ntwc", url: FEED_ENDPOINTS.tsunamiNtwc },
    // PTWC: Hawaii, Caribbean (PR, VI), Pacific Ocean
    { partition: "center:ptwc", url: FEED_ENDPOINTS.tsunamiPtwc }
  ];

  // tsunami.gov answers HTTP 403 to requests without a User-Agent, and Workers sends none by default.
  const headers = { Accept: "application/xml, text/xml", "User-Agent": buildNwsUserAgent(config, env) };

  const results = await Promise.allSettled(
    centers.map(async ({ partition, url }) => {
      const res = await fetchWithTimeout(url, { headers }, FETCH_TIMEOUTS.tsunami);
      if (!res.ok) throw new Error(`Tsunami API error HTTP ${res.status} (${partition})`);
      const xml = await res.text();
      return parseTsunamiAtomXml(xml).map((entry) => ({ ...entry, feedPartition: partition }));
    })
  );

  let succeededCount = 0;
  const failedPartitions = [];
  const errors = [];
  const rawBulletins = [];
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const center = centers[i];
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      succeededCount++;
      rawBulletins.push(...r.value);
    } else if (r.status === "rejected") {
      failedPartitions.push(center.partition);
      errors.push(r.reason?.message || `Tsunami center ${center.partition} failed`);
    }
  }

  const activeAlerts = [];

  for (const b of rawBulletins) {
    // Ignore routine cancellations or informational test statements if not warning/watch/advisory
    const evLower = b.event.toLowerCase();
    const isActionable = evLower.includes("warning") || evLower.includes("watch") || evLower.includes("advisory");
    if (!isActionable) continue;

    const matchedFacilities = [];
    const geomType = b.geometry?.type;
    const isPolygon = geomType === "Polygon" || geomType === "MultiPolygon";
    const tsunamiBufferMiles = Math.max(0, Number(config?.tsunami?.bufferMiles ?? 50.0));
    const polygonMatches = isPolygon
      ? new Set(matchFacilitiesToGeometry(facilities, b.geometry, tsunamiBufferMiles))
      : null;

    for (const fac of facilities) {
      let isMatch = false;
      const coords = getFacilityCoords(fac);
      const hasAuthoritativeGeometry = Boolean(coords) && (isPolygon || geomType === "Point");

      if (hasAuthoritativeGeometry) {
        // 1. Polygon / MultiPolygon containment & buffer (authoritative when present)
        if (isPolygon) {
          isMatch = polygonMatches.has(fac);
        } else if (geomType === "Point") {
          // 2. Point proximity (authoritative when bulletin provides epicenter coordinates)
          const [lon, lat] = b.geometry.coordinates;
          const dist = haversineDistance(coords.lat, coords.lon, lat, lon);
          if (dist <= 300 + tsunamiBufferMiles) isMatch = true;
        }
      } else if (b.areaDesc) {
        // 3. Area description fallback only when no authoritative geometry applies;
        // match strictly coastal states using word-boundary state abbreviation or full state name.
        const facState = String(fac.state || (fac.zoneUgc && fac.zoneUgc.length >= 2 ? fac.zoneUgc.slice(0, 2) : ""))
          .trim()
          .toUpperCase();
        if (facState && US_COASTAL_STATES.has(facState) && matchesStateInText(b.areaDesc, facState)) {
          isMatch = true;
        }
      }

      if (isMatch) {
        matchedFacilities.push(fac);
      }
    }

    if (matchedFacilities.length > 0) {
      activeAlerts.push({
        id: b.id,
        source: "tsunami_gov",
        feedPartition: b.feedPartition || (b.id.includes("PHEB") ? "center:ptwc" : "center:ntwc"),
        category: "Geo",
        event: b.event,
        severity: b.severity,
        urgency: b.urgency,
        certainty: b.certainty,
        headline: b.headline,
        description: b.description,
        areaDesc: b.areaDesc,
        geometry: b.geometry,
        affectedFacilityIds: matchedFacilities.map((f) => f.id),
        effective: b.effective,
        expires: b.expires,
        ...(b.expiresIsSynthetic ? { expiresIsSynthetic: true } : {}),
        telemetry: {
          issuingCenter: b.id.includes("PHEB") ? "PTWC (Pacific/Caribbean)" : "NTWC (Atlantic/East Coast/Alaska)",
          areaDesc: b.areaDesc
        }
      });
    }
  }

  return summarizePartitionedResult(activeAlerts, { succeededCount, failedPartitions, errors });
}
