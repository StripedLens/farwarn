// server/src/feeds/gdelt.js
// Unified Localized Incident & Utility Intelligence feed:
// Combines GDELT GEO v2 point matching with City/County entity matching and
// state-batched Google News RSS monitoring for water, power, gas, and civil hazards.

import { haversineDistance, getFacilityCoords } from "../engine/spatial.js";
import { cleanCountyName, isCountyCode } from "../engine/county.js";
import { US_STATE_NAMES, escapeRegex, expandCountyCodeVariants } from "../engine/states.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { sanitizeHttpUrl } from "../security/outbound.js";
import { createFeedResult, summarizePartitionedResult } from "./result.js";

export { US_STATE_NAMES };

export const DEFAULT_GDELT_KEYWORDS = [
  "active shooter",
  "lockdown",
  "explosion",
  "hazmat",
  "chemical spill",
  "evacuation order",
  "bomb threat",
  "train derailment"
];

export const DEFAULT_UTILITY_KEYWORDS = [
  "boil water",
  "water outage",
  "water main break",
  "water main",
  "power outage",
  "gas leak"
];

const STATE_NAME_TO_CODE = new Map(Object.entries(US_STATE_NAMES).map(([code, name]) => [name.toLowerCase(), code]));

const STATE_NAME_LOWER_BY_CODE = Object.fromEntries(
  Object.entries(US_STATE_NAMES).map(([code, name]) => [code, name.toLowerCase()])
);

const STATE_NAME_REGEX = new RegExp(
  `\\b(?:${Array.from(STATE_NAME_TO_CODE.keys())
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join("|")})\\b`,
  "gi"
);

const STATE_ABBR_REGEX = /,\s*([A-Z]{2})\b/g;

function decodeXmlEntities(str) {
  if (!str) return "";
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function parseKeywordList(keywordsInput) {
  const active = [];
  const disabled = new Set();

  if (typeof keywordsInput === "string") {
    for (const part of keywordsInput.split(",")) {
      const k = part.trim().toLowerCase();
      if (k) active.push(k);
    }
  } else if (Array.isArray(keywordsInput)) {
    for (const item of keywordsInput) {
      if (typeof item === "string") {
        const k = item.trim().toLowerCase();
        if (k) active.push(k);
      } else if (item && typeof item === "object") {
        const k = (item.keyword || item.text || "").trim().toLowerCase();
        if (!k) continue;
        if (item.enabled !== false) active.push(k);
        else disabled.add(k);
      }
    }
  } else {
    for (const k of DEFAULT_GDELT_KEYWORDS) active.push(k.toLowerCase());
  }

  return { active, disabled };
}

/**
 * Resolves the effective active keyword list, merging utility defaults when enabled.
 */
export function resolveEffectiveGdeltKeywords(config = {}) {
  const gdeltCfg = config.gdelt || config.feeds?.gdelt || {};
  const rawKeywords = gdeltCfg.keywords ?? config.feeds?.gdelt?.keywords;
  const { active, disabled } = parseKeywordList(rawKeywords);
  const utilityEnabled = gdeltCfg.utilityKeywordsEnabled !== false;

  const merged = new Set(active);
  if (utilityEnabled) {
    for (const ukw of DEFAULT_UTILITY_KEYWORDS) {
      if (!disabled.has(ukw)) merged.add(ukw);
    }
  }
  return Array.from(merged);
}

/**
 * Normalizes keyword input into a boolean OR query string for GDELT / News APIs.
 */
export function buildGdeltQuery(keywordsInput) {
  const list =
    Array.isArray(keywordsInput) || typeof keywordsInput === "string"
      ? parseKeywordList(keywordsInput).active
      : DEFAULT_GDELT_KEYWORDS;

  const formatted = list.map((k) => (k.includes(" ") ? `"${k}"` : k));
  return formatted.length > 0 ? formatted.join(" OR ") : "lockdown OR explosion OR hazmat";
}

function classifyIncidentTopic(title) {
  const lower = String(title || "").toLowerCase();
  if (
    lower.includes("boil water") ||
    lower.includes("water outage") ||
    lower.includes("water main") ||
    lower.includes("water advisory")
  ) {
    return { topic: "water_disruption", category: "Infrastructure Hazard", label: "Water / Utility Disruption" };
  }
  if (lower.includes("power outage") || lower.includes("blackout") || lower.includes("grid failure")) {
    return { topic: "power_outage", category: "Infrastructure Hazard", label: "Power Grid Outage" };
  }
  if (lower.includes("gas leak")) {
    return { topic: "gas_hazmat", category: "Infrastructure Hazard", label: "Gas Leak / Hazmat" };
  }
  if (lower.includes("hazmat") || lower.includes("chemical spill") || lower.includes("train derailment")) {
    return { topic: "hazmat_rail", category: "Infrastructure Hazard", label: "Hazmat / Rail Incident" };
  }
  return { topic: "civil_security", category: "Security Incident", label: "Civil Incident" };
}

function headlineMatchesKeywords(title, activeKeywords) {
  const lower = String(title || "").toLowerCase();
  return activeKeywords.find((kw) => lower.includes(kw)) || null;
}

function extractLocationTokens(fac) {
  const tokens = [];
  const city = String(fac.city || "").trim();
  let county = cleanCountyName(String(fac.county || "").trim());
  if (isCountyCode(county)) {
    let resolved = "";
    if (globalThis.__countyNameCache) {
      for (const variant of expandCountyCodeVariants(county)) {
        const cached = globalThis.__countyNameCache.get(variant);
        if (cached && !isCountyCode(cached)) {
          resolved = cleanCountyName(cached);
          break;
        }
      }
    }
    county = resolved;
  }
  if (city.length >= 4) tokens.push(city);
  if (county.length >= 4 && county.toLowerCase() !== city.toLowerCase()) tokens.push(county);
  return tokens;
}

export function extractTitleStateContext(title) {
  const rawTitle = String(title || "");
  const lowerTitle = rawTitle.toLowerCase();
  const mentionedStateCodes = new Set();
  const mentionedAbbrCodes = new Set();

  for (const match of lowerTitle.matchAll(STATE_NAME_REGEX)) {
    const code = STATE_NAME_TO_CODE.get(match[0]);
    if (code) mentionedStateCodes.add(code);
  }

  for (const match of rawTitle.matchAll(STATE_ABBR_REGEX)) {
    const code = match[1];
    mentionedAbbrCodes.add(code);
    if (US_STATE_NAMES[code]) mentionedStateCodes.add(code);
  }

  return { lowerTitle, mentionedStateCodes, mentionedAbbrCodes };
}

export function hasConflictingStateMention(titleOrContext, facStateCode) {
  if (!facStateCode) return false;
  const upperCode = String(facStateCode).trim().toUpperCase();
  if (!upperCode) return false;

  const context =
    typeof titleOrContext === "string"
      ? extractTitleStateContext(titleOrContext)
      : titleOrContext || extractTitleStateContext("");

  const facStateFull = STATE_NAME_LOWER_BY_CODE[upperCode] || "";

  // If title explicitly confirms our state name or ", ST" abbreviation, no conflict
  if (facStateFull && context.lowerTitle.includes(facStateFull)) return false;
  if (context.mentionedAbbrCodes.has(upperCode)) return false;

  // Check if title explicitly pins a different US state name or ", XX" suffix
  for (const code of context.mentionedStateCodes) {
    if (code !== upperCode) return true;
  }
  return false;
}

export function buildFacilityLocationIndex(facilities = []) {
  const indexed = [];
  const tokenRegexCache = new Map();

  for (const fac of facilities) {
    const tokens = extractLocationTokens(fac);
    if (tokens.length === 0) continue;

    const tokenMatchers = [];
    for (const tok of tokens) {
      const key = tok.toLowerCase();
      let regex = tokenRegexCache.get(key);
      if (!regex) {
        regex = new RegExp(`\\b${escapeRegex(tok)}\\b`, "i");
        tokenRegexCache.set(key, regex);
      }
      tokenMatchers.push({ token: tok, regex });
    }

    indexed.push({
      facility: fac,
      stateCode: String(fac.state || "")
        .trim()
        .toUpperCase(),
      tokens,
      tokenMatchers
    });
  }

  return indexed;
}

function isIndexedFacilityList(list) {
  return Array.isArray(list) && list.length > 0 && Array.isArray(list[0]?.tokenMatchers) && "facility" in list[0];
}

export function matchFacilitiesByTitle(cleanTitle, facilitiesOrIndex) {
  const matched = [];
  const matchedTokens = new Set();
  if (!Array.isArray(facilitiesOrIndex) || facilitiesOrIndex.length === 0) {
    return { matched, matchedTokens: [] };
  }

  const titleStr = String(cleanTitle || "");
  const stateContext = extractTitleStateContext(titleStr);
  const entries = isIndexedFacilityList(facilitiesOrIndex)
    ? facilitiesOrIndex
    : buildFacilityLocationIndex(facilitiesOrIndex);

  for (const entry of entries) {
    if (hasConflictingStateMention(stateContext, entry.stateCode)) continue;

    for (const { token, regex } of entry.tokenMatchers) {
      if (regex.test(titleStr)) {
        matched.push(entry.facility);
        matchedTokens.add(token);
        break;
      }
    }
  }
  return { matched, matchedTokens: Array.from(matchedTokens) };
}

/**
 * Lightweight RSS XML parser (safe for Cloudflare Workers without DOMParser).
 */
export function parseGoogleNewsRss(xmlText, maxItems = 25) {
  if (!xmlText || typeof xmlText !== "string") return [];
  const items = [];
  const itemMatches = xmlText.match(/<item>[\s\S]*?<\/item>/gi) || [];

  for (const rawItem of itemMatches.slice(0, maxItems)) {
    const rawTitle = (rawItem.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "";
    const rawLink = (rawItem.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || "";
    const rawPubDate = (rawItem.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || "";
    const rawSource = (rawItem.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || "";

    const fullTitle = decodeXmlEntities(rawTitle);
    const link = decodeXmlEntities(rawLink);
    const sourceTag = decodeXmlEntities(rawSource);
    const pubDate = decodeXmlEntities(rawPubDate);

    // Strip Google News trailing " - Publisher Name" suffix for cleaner keyword/location analysis
    const dashIdx = fullTitle.lastIndexOf(" - ");
    const cleanTitle = dashIdx > 15 ? fullTitle.slice(0, dashIdx).trim() : fullTitle;
    const publisher = sourceTag || (dashIdx > 15 ? fullTitle.slice(dashIdx + 3).trim() : "Local Media");

    if (cleanTitle) {
      items.push({ title: cleanTitle, fullTitle, link, pubDate, publisher });
    }
  }
  return items;
}

/**
 * Queries state-batched Google News RSS feeds and matches articles against facility cities/counties.
 */
async function fetchStateBatchedRssAlerts(config, indexedFacilities, activeKeywords, matchedAlertsMap) {
  if (config.gdelt?.localNewsRssEnabled === false || activeKeywords.length === 0) {
    return { succeededCount: 0, failedPartitions: [], errors: [] };
  }

  const maxAgeMs = Number(config.gdelt?.rssMaxAgeMinutes ?? 180) * 60 * 1000;
  const nowMs = Date.now();
  const kwClause = buildGdeltQuery(activeKeywords);

  // Group pre-indexed facilities by state with unique city/county location terms
  const stateBuckets = new Map();
  for (const entry of indexedFacilities) {
    const st = entry.stateCode;
    if (!st) continue;

    if (!stateBuckets.has(st)) {
      stateBuckets.set(st, {
        stateCode: st,
        stateName: US_STATE_NAMES[st] || st,
        locations: new Set(),
        facilities: []
      });
    }
    const bucket = stateBuckets.get(st);
    bucket.facilities.push(entry);
    for (const tok of entry.tokens) bucket.locations.add(tok);
  }

  // Subrequest guard: cap at 8 state queries per invocation to protect Cloudflare Worker limits
  const buckets = Array.from(stateBuckets.values()).slice(0, 8);
  if (buckets.length === 0) {
    return { succeededCount: 0, failedPartitions: [], errors: [] };
  }

  let succeededCount = 0;
  const failedPartitions = [];
  const errors = [];

  await Promise.allSettled(
    buckets.map(async (bucket) => {
      const partition = `rss:${bucket.stateCode}`;
      const locTerms = Array.from(bucket.locations)
        .slice(0, 12)
        .map((loc) => (loc.includes(" ") ? `"${loc}"` : loc));
      const query = `(${locTerms.join(" OR ")}) AND "${bucket.stateName}" AND (${kwClause}) when:1d`;
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;

      let xml = "";
      try {
        const res = await fetchWithTimeout(
          url,
          { headers: { Accept: "application/rss+xml, application/xml, text/xml" } },
          FETCH_TIMEOUTS.gdeltRss
        );
        if (!res.ok) {
          failedPartitions.push(partition);
          errors.push(`GDELT local news RSS error HTTP ${res.status} (${partition})`);
          return;
        }
        xml = await res.text();
        succeededCount++;
      } catch (err) {
        failedPartitions.push(partition);
        errors.push(err?.message || `GDELT local news RSS failed (${partition})`);
        return;
      }

      const items = parseGoogleNewsRss(xml, 25);
      for (const item of items) {
        const pubMs = item.pubDate ? Date.parse(item.pubDate) : NaN;
        if (!Number.isNaN(pubMs) && nowMs - pubMs > maxAgeMs) continue;

        const matchedKw = headlineMatchesKeywords(item.title, activeKeywords);
        if (!matchedKw) continue;

        const { matched, matchedTokens } = matchFacilitiesByTitle(item.title, bucket.facilities);
        if (matched.length === 0) continue;

        const topicInfo = classifyIncidentTopic(item.title);
        const primaryLocSlug = (matchedTokens[0] || bucket.stateCode).toLowerCase().replace(/[^a-z0-9]+/g, "_");
        const dayBucket = new Date(!Number.isNaN(pubMs) ? pubMs : nowMs).toISOString().slice(0, 10);
        const incidentId = `gdelt:news:${bucket.stateCode.toLowerCase()}:${primaryLocSlug}:${topicInfo.topic}:${dayBucket}`;

        const firstCoords = getFacilityCoords(matched[0]);
        const facIds = matched.map((f) => f.id);
        const safeArticleUrl = sanitizeHttpUrl(item.link) || "";

        if (matchedAlertsMap.has(incidentId)) {
          const existing = matchedAlertsMap.get(incidentId);
          existing.affectedFacilityIds = Array.from(new Set([...existing.affectedFacilityIds, ...facIds]));
          const refs = existing.telemetry.relatedArticles || [];
          if (safeArticleUrl && !refs.some((r) => r.url === safeArticleUrl)) {
            refs.push({ title: item.title, publisher: item.publisher, url: safeArticleUrl });
            existing.telemetry.relatedArticles = refs;
          }
        } else {
          matchedAlertsMap.set(incidentId, {
            id: incidentId,
            source: "gdelt",
            feedPartition: partition,
            category: topicInfo.category,
            event: `${topicInfo.label}: ${item.title}`,
            severity: "Severe",
            urgency: "Immediate",
            certainty: "Observed",
            areaDesc: `${matchedTokens.join(", ")}, ${bucket.stateCode}`,
            headline: `[${item.publisher}] Local alert (${matchedTokens.join("/")}): ${item.title}`,
            description: `Localized news monitoring detected a ${topicInfo.label.toLowerCase()} impacting ${matchedTokens.join(", ")}, ${bucket.stateCode}.\nHeadline: "${item.title}" (${item.publisher})${safeArticleUrl ? `\nSource: ${safeArticleUrl}` : ""}`,
            geometry: firstCoords ? { type: "Point", coordinates: [firstCoords.lon, firstCoords.lat] } : undefined,
            affectedFacilityIds: facIds,
            effective: !Number.isNaN(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString(),
            expires: new Date(nowMs + 6 * 3600 * 1000).toISOString(),
            telemetry: {
              articleUrl: safeArticleUrl,
              domain: item.publisher,
              pubTime: item.pubDate || new Date().toISOString(),
              matchedKeyword: matchedKw,
              matchedLocations: matchedTokens,
              matchMethod: "local_news_rss",
              relatedArticles: safeArticleUrl
                ? [{ title: item.title, publisher: item.publisher, url: safeArticleUrl }]
                : []
            }
          });
        }
      }
    })
  );

  return { succeededCount, failedPartitions, errors };
}

/**
 * Fetches raw geo-located GDELT news articles matching keyword query (used by Admin Live Inspector).
 */
export async function fetchRawGdeltArticles(keywordsInput, timespanMinutes = 180) {
  const queryStr = buildGdeltQuery(keywordsInput);
  const url = `https://api.gdeltproject.org/api/v2/geo/geo?query=${encodeURIComponent(queryStr)}&format=geojson&timespan=${timespanMinutes}m`;
  try {
    const res = await fetchWithTimeout(
      url,
      { headers: { Accept: "application/geo+json, application/json" } },
      FETCH_TIMEOUTS.gdelt
    );
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}`, query: queryStr, articles: [] };
    const data = await res.json();
    const features = data?.features || [];
    return {
      ok: true,
      query: queryStr,
      count: features.length,
      articles: features.slice(0, 20).map((f) => ({
        title: f.properties?.name || f.properties?.title || "Incident Report",
        url: sanitizeHttpUrl(f.properties?.url || f.properties?.shareurl) || "",
        domain: f.properties?.domain || "",
        pubTime: f.properties?.urlpubtimedate || "",
        coordinates: f.geometry?.coordinates || []
      }))
    };
  } catch (err) {
    return { ok: false, error: err.message, query: queryStr, articles: [] };
  }
}

/**
 * Ingests live security & infrastructure incident reports from GDELT GEO v2
 * and state-batched Local News RSS feeds matching facility proximity or city/county names.
 */
export async function fetchGdeltIncidents(config = {}, facilities = []) {
  if (
    config?.feeds?.gdelt?.enabled === false ||
    config?.gdelt?.enabled === false ||
    !facilities ||
    facilities.length === 0
  ) {
    return createFeedResult([], { status: "ok" });
  }

  const maxRadiusMiles = Number(config.gdelt?.maxRadiusMiles ?? config.feeds?.gdelt?.maxRadiusMiles ?? 10.0);
  const activeKeywords = resolveEffectiveGdeltKeywords(config);
  const timespan = Number(config.gdelt?.timespanMinutes ?? config.feeds?.gdelt?.timespanMinutes ?? 180);
  const cityCountyMatchEnabled = config.gdelt?.cityCountyMatchEnabled !== false;

  const queryStr = buildGdeltQuery(activeKeywords);
  const geoUrl = `https://api.gdeltproject.org/api/v2/geo/geo?query=${encodeURIComponent(queryStr)}&format=geojson&timespan=${timespan}m`;

  const matchedAlertsMap = new Map();
  const indexedFacilities =
    cityCountyMatchEnabled || config.gdelt?.localNewsRssEnabled !== false ? buildFacilityLocationIndex(facilities) : [];

  // Execute GDELT GEO v2 and State-Batched Local News RSS concurrently
  const [geoRes, rssRes] = await Promise.allSettled([
    (async () => {
      try {
        const res = await fetchWithTimeout(
          geoUrl,
          { headers: { Accept: "application/geo+json, application/json" } },
          FETCH_TIMEOUTS.gdelt
        );
        if (!res.ok) {
          return {
            succeededCount: 0,
            failedPartitions: ["geo"],
            errors: [`GDELT GEO API error HTTP ${res.status}`]
          };
        }
        const geojson = await res.json();
        const features = geojson?.features || [];
        if (!Array.isArray(features) || features.length === 0) {
          return { succeededCount: 1, failedPartitions: [], errors: [] };
        }

        for (const feat of features) {
          const coords = feat.geometry?.coordinates;
          if (!coords || coords.length < 2) continue;
          const [lon, lat] = coords;
          if (Number.isNaN(Number(lat)) || Number.isNaN(Number(lon))) continue;

          const props = feat.properties || {};
          const title = props.name || props.title || "Emergency Incident Reported";

          const articleUrl = sanitizeHttpUrl(props.url || props.shareurl) || "";
          const domain = props.domain || "";
          const pubTime = props.urlpubtimedate || new Date().toISOString();

          const impactedSet = new Set();
          let nearestDist = 9999;

          for (const fac of facilities) {
            const facCoords = getFacilityCoords(fac);
            if (!facCoords) continue;
            const dist = haversineDistance(facCoords.lat, facCoords.lon, lat, lon);
            if (dist <= maxRadiusMiles) {
              impactedSet.add(fac.id);
              if (dist < nearestDist) nearestDist = dist;
            }
          }

          // City/county title fallback catches regional TV outlets geoparsed outside maxRadiusMiles
          if (impactedSet.size === 0 && cityCountyMatchEnabled) {
            const titleMatch = matchFacilitiesByTitle(title, indexedFacilities);
            for (const fac of titleMatch.matched) impactedSet.add(fac.id);
          }

          if (impactedSet.size === 0) continue;

          const topicInfo = classifyIncidentTopic(title);
          const incidentId = `gdelt:${Math.round(lat * 100)}:${Math.round(lon * 100)}:${title.slice(0, 20).replace(/\W+/g, "_")}`;

          if (matchedAlertsMap.has(incidentId)) {
            const existing = matchedAlertsMap.get(incidentId);
            existing.affectedFacilityIds = Array.from(new Set([...existing.affectedFacilityIds, ...impactedSet]));
          } else {
            const distNote = nearestDist < 9999 ? `~${Math.round(nearestDist)} mi` : "City/County match";
            matchedAlertsMap.set(incidentId, {
              id: incidentId,
              source: "gdelt",
              feedPartition: "geo",
              category: topicInfo.category,
              event: `${topicInfo.label}: ${title}`,
              severity: "Severe",
              urgency: "Immediate",
              certainty: "Observed",
              headline: `Local news report (${distNote}): ${title}`,
              description: `GDELT geo-fenced intelligence identified a ${topicInfo.label.toLowerCase()} (${distNote}). Title: "${title}". Source: ${domain || "Public Media"}.${articleUrl ? ` Link: ${articleUrl}` : ""}`,
              geometry: { type: "Point", coordinates: [lon, lat] },
              affectedFacilityIds: Array.from(impactedSet),
              effective: new Date().toISOString(),
              expires: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
              telemetry: {
                articleUrl,
                domain,
                pubTime,
                distanceMiles: nearestDist < 9999 ? Math.round(nearestDist) : null,
                matchMethod: nearestDist < 9999 ? "gdelt_geo_radius" : "gdelt_city_title",
                reportedCoordinates: [lat, lon]
              }
            });
          }
        }
        return { succeededCount: 1, failedPartitions: [], errors: [] };
      } catch (err) {
        console.warn("GDELT GEO query error:", err.message);
        return {
          succeededCount: 0,
          failedPartitions: ["geo"],
          errors: [err?.message || "GDELT GEO fetch failed"]
        };
      }
    })(),
    fetchStateBatchedRssAlerts(config, indexedFacilities, activeKeywords, matchedAlertsMap)
  ]);

  const geoStats =
    geoRes.status === "fulfilled" && geoRes.value
      ? geoRes.value
      : { succeededCount: 0, failedPartitions: ["geo"], errors: [geoRes.reason?.message || "GDELT GEO fetch failed"] };
  const rssStats =
    rssRes.status === "fulfilled" && rssRes.value
      ? rssRes.value
      : { succeededCount: 0, failedPartitions: [], errors: [rssRes.reason?.message || "GDELT RSS fetch failed"] };

  return summarizePartitionedResult(Array.from(matchedAlertsMap.values()), {
    succeededCount: geoStats.succeededCount + rssStats.succeededCount,
    failedPartitions: [...geoStats.failedPartitions, ...rssStats.failedPartitions],
    errors: [...geoStats.errors, ...rssStats.errors]
  });
}
