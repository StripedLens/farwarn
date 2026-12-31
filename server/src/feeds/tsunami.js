// server/src/feeds/tsunami.js
// Ponytail: NOAA National Tsunami Warning Center (NTWC) & Pacific Tsunami Warning Center (PTWC) feed.

import { getFacilityCoords, haversineDistance, matchFacilitiesToGeometry } from "../engine/spatial.js";
import { matchesStateInText, US_COASTAL_STATES } from "../engine/states.js";
import { FETCH_TIMEOUTS, fetchWithTimeout } from "../http.js";
import { FEED_ENDPOINTS } from "../pipeline-metadata.js";
import { buildNwsUserAgent } from "../zones.js";
import { createFeedResult, summarizePartitionedResult } from "./result.js";

const DEFAULT_MAX_CAP_FETCHES_PER_POLL = 6;
const DEFAULT_CAP_BUDGET_MS = 5000;
const SYNTHETIC_EXPIRY_HOURS = 6;
const POINT_PROXIMITY_BASE_MILES = 300;
const TEST_OR_EXERCISE_RE = /\b(test|exercise|drill)\b/i;

function decodeXmlEntities(str) {
  if (!str || typeof str !== "string") return "";
  return str
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTagsAndNormalize(str) {
  return decodeXmlEntities(String(str || ""))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTagText(xml, tagName) {
  const re = new RegExp(
    `<(?:[a-zA-Z0-9_-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tagName}>`,
    "i"
  );
  const m = re.exec(xml);
  return m ? decodeXmlEntities(m[1]).trim() : "";
}

function extractAllTagTexts(xml, tagName) {
  const re = new RegExp(
    `<(?:[a-zA-Z0-9_-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tagName}>`,
    "gi"
  );
  const results = [];
  for (let m = re.exec(xml); m !== null; m = re.exec(xml)) {
    const val = decodeXmlEntities(m[1]).trim();
    if (val) results.push(val);
  }
  return results;
}

function extractPolygonGeometry(xml) {
  const rawPolygons = extractAllTagTexts(xml, "polygon");
  const rings = [];
  for (const polyText of rawPolygons) {
    const coordPairs = polyText
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const [latStr, lonStr] = pair.split(",");
        return [Number(lonStr), Number(latStr)];
      })
      .filter((pt) => Number.isFinite(pt[0]) && Number.isFinite(pt[1]));

    if (coordPairs.length >= 3) {
      if (
        coordPairs[0][0] !== coordPairs[coordPairs.length - 1][0] ||
        coordPairs[0][1] !== coordPairs[coordPairs.length - 1][1]
      ) {
        coordPairs.push([...coordPairs[0]]);
      }
      rings.push(coordPairs);
    }
  }
  if (rings.length === 1) {
    return { type: "Polygon", coordinates: [rings[0]] };
  }
  if (rings.length > 1) {
    return { type: "MultiPolygon", coordinates: rings.map((ring) => [ring]) };
  }
  return null;
}

function extractUgcCodes(xml) {
  const geocodeRe = /<(?:[a-zA-Z0-9_-]+:)?geocode(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?geocode>/gi;
  const codes = new Set();
  for (let m = geocodeRe.exec(xml); m !== null; m = geocodeRe.exec(xml)) {
    const block = m[1];
    const valueName = extractTagText(block, "valueName").toUpperCase();
    if (valueName !== "UGC") continue;
    const rawValue = extractTagText(block, "value");
    for (const token of rawValue.split(/[\s,;]+/)) {
      const clean = token.trim().toUpperCase();
      if (/^[A-Z]{2}[ZC]\d{3}$/.test(clean)) {
        codes.add(clean);
      }
    }
  }
  return Array.from(codes);
}

function parseAttributes(attrText) {
  const attrs = {};
  const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (let m = attrRe.exec(attrText); m !== null; m = attrRe.exec(attrText)) {
    attrs[m[1].toLowerCase()] = decodeXmlEntities(m[2] ?? m[3] ?? "").trim();
  }
  return attrs;
}

function extractCapLinkHref(entryXml) {
  const linkRe = /<(?:[a-zA-Z0-9_-]+:)?link\b([^>]*?)\/?>/gi;
  for (let m = linkRe.exec(entryXml); m !== null; m = linkRe.exec(entryXml)) {
    const attrs = parseAttributes(m[1]);
    const rel = (attrs.rel || "").toLowerCase();
    const type = (attrs.type || "").toLowerCase();
    if (rel === "related" && type === "application/cap+xml" && attrs.href) {
      return attrs.href;
    }
  }
  return "";
}

function extractSummaryCategory(summaryText) {
  if (!summaryText) return "";
  const m = /\bCategory\s*:\s*([^\r\n;|<]+)/i.exec(summaryText);
  return m ? m[1].trim() : "";
}

function isInformationOnlyText(text) {
  if (!text) return false;
  const lower = String(text).toLowerCase();
  if (!lower.includes("information")) return false;
  return !/\b(warning|watch|advisory|cancel)/i.test(lower);
}

function hasTsunamiCategoryKeyword(text) {
  if (!text) return false;
  return /\b(warning|watch|advisory|cancel\w*|information)\b/i.test(String(text));
}

function normalizeTsunamiEvent(rawEvent) {
  const clean = String(rawEvent || "").trim();
  if (!clean) return "";
  const lower = clean.toLowerCase();
  if (lower.includes("cancel")) {
    return lower.includes("tsunami") ? clean : "Tsunami Cancellation";
  }
  if (lower.includes("warning")) {
    return lower.includes("tsunami") ? clean : "Tsunami Warning";
  }
  if (lower.includes("watch")) {
    return lower.includes("tsunami") ? clean : "Tsunami Watch";
  }
  if (lower.includes("advisory")) {
    return lower.includes("tsunami") ? clean : "Tsunami Advisory";
  }
  if (lower.includes("information")) {
    return lower.includes("tsunami") ? clean : "Tsunami Information Statement";
  }
  return clean;
}

function parseCapReferences(rawReferences) {
  if (!rawReferences) return [];
  const refs = [];
  for (const token of String(rawReferences).trim().split(/\s+/)) {
    if (!token) continue;
    const parts = token.split(",");
    const id = parts.length >= 2 ? parts[1].trim() : token.trim();
    if (id) refs.push(id);
  }
  return refs;
}

function extractIncidentFromUrlOrId(str) {
  if (!str) return "";
  const urlMatch = /\/events\/(?:PAAQ|PHEB)\/\d{4}\/\d{2}\/\d{2}\/([^/]+)\//i.exec(str);
  if (urlMatch) return urlMatch[1].trim().toLowerCase();
  const idMatch = /\b(?:PAAQ|PHEB)-\d+-([a-z0-9_-]+)/i.exec(str);
  if (idMatch) return idMatch[1].trim().toLowerCase();
  return "";
}

function extractBulletinSequence(str) {
  if (!str) return 0;
  const idMatch = /\b(?:PAAQ|PHEB)-(\d+)-/i.exec(str);
  if (idMatch) return Number(idMatch[1]) || 0;
  const urlMatch = /\/events\/(?:PAAQ|PHEB)\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/(\d+)\//i.exec(str);
  if (urlMatch) return Number(urlMatch[1]) || 0;
  return 0;
}

function parseTimestampMs(iso) {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function computeAnchoredExpires(rawExpires, anchorIso, fallbackNowMs = Date.now()) {
  if (rawExpires) {
    return { expires: rawExpires, expiresIsSynthetic: false };
  }
  const anchorMs = parseTimestampMs(anchorIso);
  const baseMs = anchorMs > 0 ? anchorMs : fallbackNowMs;
  return {
    expires: new Date(baseMs + SYNTHETIC_EXPIRY_HOURS * 3600 * 1000).toISOString(),
    expiresIsSynthetic: true
  };
}

/**
 * Validates that a linked CAP XML URL is strictly HTTPS on tsunami.gov or weather.gov
 * to prevent SSRF via untrusted XML links.
 */
export function isAllowedTsunamiCapUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    return (
      host === "tsunami.gov" || host.endsWith(".tsunami.gov") || host === "weather.gov" || host.endsWith(".weather.gov")
    );
  } catch {
    return false;
  }
}

/**
 * Parses a linked CAP 1.2 XML document from NTWC/PTWC (e.g. PAAQCAP.xml / PHEBCAP.xml).
 */
export function parseTsunamiCapXml(xmlText) {
  if (!xmlText || typeof xmlText !== "string") return null;
  const alertMatch = /<(?:[a-zA-Z0-9_-]+:)?alert(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?alert>/i.exec(xmlText);
  if (!alertMatch) return null;
  const alertBlock = alertMatch[1];

  const identifier = extractTagText(alertBlock, "identifier");
  const sender = extractTagText(alertBlock, "sender");
  const sent = extractTagText(alertBlock, "sent");
  const status = extractTagText(alertBlock, "status");
  const msgType = extractTagText(alertBlock, "msgType");
  const references = extractTagText(alertBlock, "references");
  const incidents = extractTagText(alertBlock, "incidents");

  const infoBlocks = [];
  const infoRe = /<(?:[a-zA-Z0-9_-]+:)?info(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?info>/gi;
  for (let m = infoRe.exec(alertBlock); m !== null; m = infoRe.exec(alertBlock)) {
    infoBlocks.push(m[1]);
  }
  const selectedInfo =
    infoBlocks.find((blk) => {
      const lang = extractTagText(blk, "language").toLowerCase();
      return !lang || lang.startsWith("en");
    }) ||
    infoBlocks[0] ||
    alertBlock;

  const event = extractTagText(selectedInfo, "event");
  const urgency = extractTagText(selectedInfo, "urgency");
  const severity = extractTagText(selectedInfo, "severity");
  const certainty = extractTagText(selectedInfo, "certainty");
  const effective = extractTagText(selectedInfo, "effective") || extractTagText(selectedInfo, "onset") || sent;
  const expires = extractTagText(selectedInfo, "expires");
  const headline = extractTagText(selectedInfo, "headline");
  const description = stripTagsAndNormalize(extractTagText(selectedInfo, "description"));

  const areaDescs = Array.from(
    new Set(
      extractAllTagTexts(selectedInfo, "areaDesc")
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  const areaDesc = areaDescs.join("; ");
  const geometry = extractPolygonGeometry(selectedInfo);
  const ugcCodes = extractUgcCodes(selectedInfo);

  return {
    identifier,
    sender,
    sent,
    status,
    msgType,
    references,
    referencedIds: parseCapReferences(references),
    incidents,
    event,
    urgency,
    severity,
    certainty,
    effective,
    expires,
    headline,
    description,
    areaDesc,
    geometry,
    ugcCodes
  };
}

/**
 * Parses Atom / CAP XML entries from tsunami.gov (PAAQAtom.xml / PHEBAtom.xml).
 */
export function parseTsunamiAtomXml(xmlText) {
  if (!xmlText || typeof xmlText !== "string") return [];
  const entries = [];
  const entryRegex = /<(?:[a-zA-Z0-9_-]+:)?entry(?:\s[^>]*)?>[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?entry>/gi;

  // Extract feed-level <title> outside <entry> blocks.
  const feedHeader = xmlText.replace(entryRegex, "");
  const feedTitle = extractTagText(feedHeader, "title");

  for (let match = entryRegex.exec(xmlText); match !== null; match = entryRegex.exec(xmlText)) {
    const entryBlock = match[0];

    const atomTitle = extractTagText(entryBlock, "title");
    const id = extractTagText(entryBlock, "id");
    const rawSummary = extractTagText(entryBlock, "summary");
    const summaryText = stripTagsAndNormalize(rawSummary);
    const summaryCategory = extractSummaryCategory(summaryText);
    const capUrl = extractCapLinkHref(entryBlock);

    const inlineEvent = extractTagText(entryBlock, "event");
    const severityRaw = extractTagText(entryBlock, "severity");
    const urgencyRaw = extractTagText(entryBlock, "urgency");
    const certaintyRaw = extractTagText(entryBlock, "certainty");
    const areaDesc = extractTagText(entryBlock, "areaDesc");
    const msgType = extractTagText(entryBlock, "msgType");
    const status = extractTagText(entryBlock, "status");
    const incidents = extractTagText(entryBlock, "incidents");
    const references = extractTagText(entryBlock, "references");
    const rawExpires = extractTagText(entryBlock, "expires");
    const updated = extractTagText(entryBlock, "updated");

    const geoLatRaw = extractTagText(entryBlock, "lat");
    const geoLongRaw = extractTagText(entryBlock, "long");
    const pointRaw = extractTagText(entryBlock, "point");

    const polygonGeometry = extractPolygonGeometry(entryBlock);
    const ugcCodes = extractUgcCodes(entryBlock);

    let epicenterPoint = null;
    if (geoLatRaw !== "" && geoLongRaw !== "") {
      const lat = Number(geoLatRaw);
      const lon = Number(geoLongRaw);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        epicenterPoint = [lon, lat];
      }
    } else if (pointRaw) {
      const [latStr, lonStr] = pointRaw.trim().split(/\s+/);
      const lat = Number(latStr);
      const lon = Number(lonStr);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        epicenterPoint = [lon, lat];
      }
    }

    const geometry = polygonGeometry || (epicenterPoint ? { type: "Point", coordinates: epicenterPoint } : null);

    // Resolve event: inline CAP <event> -> Atom summary Category: -> feed <title> -> entry <title>.
    let event = "";
    if (inlineEvent) {
      event = normalizeTsunamiEvent(inlineEvent);
    } else if (summaryCategory) {
      event = normalizeTsunamiEvent(summaryCategory);
    } else if (hasTsunamiCategoryKeyword(feedTitle)) {
      event = normalizeTsunamiEvent(feedTitle);
    } else if (hasTsunamiCategoryKeyword(atomTitle)) {
      event = normalizeTsunamiEvent(atomTitle);
    } else {
      event = atomTitle || "Tsunami Advisory";
    }

    const severity =
      severityRaw ||
      (event.toLowerCase().includes("warning")
        ? "Extreme"
        : event.toLowerCase().includes("watch")
          ? "Severe"
          : "Severe");
    const urgency = urgencyRaw || "Immediate";
    const certainty = certaintyRaw || "Likely";
    const description = summaryText || atomTitle || event;
    const effective = updated || new Date().toISOString();
    const { expires, expiresIsSynthetic } = computeAnchoredExpires(rawExpires, updated);
    const hasInlineCapGeometryOrUgc = Boolean(polygonGeometry || ugcCodes.length > 0);

    entries.push({
      id: id || `tsunami:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      atomTitle,
      feedTitle,
      summaryCategory,
      capUrl,
      event,
      severity,
      urgency,
      certainty,
      msgType,
      status,
      incidents,
      references,
      referencedIds: parseCapReferences(references),
      headline: atomTitle || event,
      description,
      areaDesc,
      geometry,
      epicenterPoint,
      ugcCodes,
      hasInlineCapGeometryOrUgc,
      updated,
      effective,
      expires,
      ...(expiresIsSynthetic ? { expiresIsSynthetic: true } : {})
    });
  }

  return entries;
}

function isInformationOnlyEntry(entry) {
  if (entry.summaryCategory) {
    return isInformationOnlyText(entry.summaryCategory);
  }
  if (entry.event && hasTsunamiCategoryKeyword(entry.event)) {
    return isInformationOnlyText(entry.event);
  }
  return isInformationOnlyText(entry.feedTitle);
}

function isCancellationBulletin(b) {
  if (String(b.msgType || "").toLowerCase() === "cancel") return true;
  const ev = String(b.event || "").toLowerCase();
  if (ev.includes("cancel")) return true;
  const cat = String(b.summaryCategory || "").toLowerCase();
  if (!b.capLoaded && cat.includes("cancel")) return true;
  return false;
}

function isTestOrExerciseBulletin(b) {
  const status = String(b.status || "")
    .trim()
    .toLowerCase();
  if (status && status !== "actual") return true;
  const text = `${b.event || ""} ${b.headline || ""} ${b.atomTitle || ""}`;
  return TEST_OR_EXERCISE_RE.test(text);
}

function resolveCenterCode(bulletin) {
  if (bulletin.feedPartition === "center:ptwc") return "ptwc";
  if (bulletin.feedPartition === "center:ntwc") return "ntwc";
  const idText = `${bulletin.capIdentifier || ""} ${bulletin.id || ""} ${bulletin.capUrl || ""}`;
  return idText.includes("PHEB") ? "ptwc" : "ntwc";
}

function groupAndSelectLatestBulletins(bulletins) {
  // Build reference-chain connected roots per center for bulletins that omit <incidents>.
  const parentByCenter = new Map();
  const getParentMap = (center) => {
    if (!parentByCenter.has(center)) parentByCenter.set(center, new Map());
    return parentByCenter.get(center);
  };
  const findRoot = (parentMap, key) => {
    let cur = key;
    const seen = new Set();
    while (parentMap.has(cur) && parentMap.get(cur) !== cur && !seen.has(cur)) {
      seen.add(cur);
      cur = parentMap.get(cur);
    }
    return cur;
  };
  const unionIds = (parentMap, a, b) => {
    if (!a || !b) return;
    const ra = findRoot(parentMap, a);
    const rb = findRoot(parentMap, b);
    if (ra !== rb) {
      // Prefer lexicographically smaller (earlier bulletin) as canonical root.
      if (ra < rb) parentMap.set(rb, ra);
      else parentMap.set(ra, rb);
    }
  };

  for (const b of bulletins) {
    const center = resolveCenterCode(b);
    const parentMap = getParentMap(center);
    const selfId = b.capIdentifier || b.id;
    if (selfId && !parentMap.has(selfId)) parentMap.set(selfId, selfId);
    if (b.capIdentifier && b.id && b.capIdentifier !== b.id) {
      unionIds(parentMap, b.capIdentifier, b.id);
    }
    for (const refId of b.referencedIds || []) {
      if (!parentMap.has(refId)) parentMap.set(refId, refId);
      unionIds(parentMap, selfId, refId);
    }
  }

  const groups = new Map();
  for (let idx = 0; idx < bulletins.length; idx++) {
    const b = bulletins[idx];
    const center = resolveCenterCode(b);
    const incidentsClean = String(b.incidents || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ",");
    const urlIncident = extractIncidentFromUrlOrId(b.capUrl);

    let alertId = b.id;
    let groupKey = `${center}:${b.id}`;

    if (incidentsClean) {
      alertId = `tsunami:${center}:${incidentsClean}`;
      groupKey = alertId;
    } else if (urlIncident) {
      alertId = `tsunami:${center}:${urlIncident}`;
      groupKey = alertId;
    } else if (Array.isArray(b.referencedIds) && b.referencedIds.length > 0) {
      const parentMap = getParentMap(center);
      const root = findRoot(parentMap, b.capIdentifier || b.id);
      alertId = `tsunami:${center}:${root}`;
      groupKey = alertId;
    } else {
      // Check if another bulletin referenced this bulletin's ID via <references>.
      const parentMap = getParentMap(center);
      const selfId = b.capIdentifier || b.id;
      const root = findRoot(parentMap, selfId);
      if (root && root !== selfId) {
        alertId = `tsunami:${center}:${root}`;
        groupKey = alertId;
      }
    }

    if (!groups.has(groupKey)) {
      groups.set(groupKey, []);
    }
    groups.get(groupKey).push({ bulletin: b, alertId, idx });
  }

  const latestList = [];
  for (const [groupKey, members] of groups.entries()) {
    members.sort((a, b) => {
      const tsA = parseTimestampMs(a.bulletin.capSent || a.bulletin.updated || a.bulletin.effective);
      const tsB = parseTimestampMs(b.bulletin.capSent || b.bulletin.updated || b.bulletin.effective);
      if (tsB !== tsA) return tsB - tsA;
      const seqA = extractBulletinSequence(a.bulletin.capIdentifier || a.bulletin.capUrl || a.bulletin.id);
      const seqB = extractBulletinSequence(b.bulletin.capIdentifier || b.bulletin.capUrl || b.bulletin.id);
      if (seqB !== seqA) return seqB - seqA;
      return a.idx - b.idx;
    });

    const winner = members[0];
    const allRefs = new Set();
    for (const m of members) {
      if (m.bulletin.id && m.bulletin.id !== winner.alertId) allRefs.add(m.bulletin.id);
      if (m.bulletin.capIdentifier && m.bulletin.capIdentifier !== winner.alertId)
        allRefs.add(m.bulletin.capIdentifier);
      for (const ref of m.bulletin.referencedIds || []) {
        if (ref && ref !== winner.alertId) allRefs.add(ref);
      }
    }

    latestList.push({
      ...winner.bulletin,
      resolvedAlertId: winner.alertId,
      groupKey,
      allReferencedIds: Array.from(allRefs)
    });
  }

  return latestList;
}

/**
 * Ingests live tsunami bulletins from NOAA NTWC & PTWC (tsunami.gov),
 * enriching non-informational entries with linked CAP 1.2 XML bulletins.
 */
export async function fetchTsunamiAlerts(config = {}, facilities = [], env = {}, options = {}) {
  if (config?.feeds?.tsunami?.enabled === false || !facilities || facilities.length === 0) {
    return createFeedResult([], { status: "ok" });
  }

  const nowMs = Number.isFinite(Number(options?.now)) ? Number(options.now) : Date.now();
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

  // Enrich non-informational entries that have an allowlisted HTTPS CAP link within a bounded poll budget.
  const maxCapFetches = Math.max(
    0,
    Math.min(20, Number(config?.tsunami?.maxCapFetches ?? DEFAULT_MAX_CAP_FETCHES_PER_POLL))
  );
  const capTimeoutMs = Math.max(
    100,
    Math.min(FETCH_TIMEOUTS.tsunami, Number(config?.tsunami?.capTimeoutMs ?? FETCH_TIMEOUTS.tsunamiCap))
  );
  const capBudgetMs = Math.max(
    capTimeoutMs,
    Math.min(FETCH_TIMEOUTS.tsunami, Number(config?.tsunami?.capBudgetMs ?? DEFAULT_CAP_BUDGET_MS))
  );

  const uniqueCapUrls = [];
  const seenCapUrls = new Set();
  const capCandidates = [...rawBulletins]
    .filter((entry) => entry.capUrl && !isInformationOnlyEntry(entry) && isAllowedTsunamiCapUrl(entry.capUrl))
    .sort((a, b) => parseTimestampMs(b.updated || b.effective) - parseTimestampMs(a.updated || a.effective));

  for (const candidate of capCandidates) {
    if (seenCapUrls.has(candidate.capUrl)) continue;
    seenCapUrls.add(candidate.capUrl);
    uniqueCapUrls.push(candidate.capUrl);
    if (uniqueCapUrls.length >= maxCapFetches) break;
  }

  const capByUrl = new Map();
  if (uniqueCapUrls.length > 0) {
    const budgetController = new AbortController();
    const budgetTimer = setTimeout(() => budgetController.abort(), capBudgetMs);
    try {
      const capResults = await Promise.allSettled(
        uniqueCapUrls.map(async (capUrl) => {
          const res = await fetchWithTimeout(
            capUrl,
            { headers, redirect: "error", signal: budgetController.signal },
            capTimeoutMs
          );
          if (!res.ok) throw new Error(`Tsunami CAP error HTTP ${res.status}`);
          const xml = await res.text();
          return parseTsunamiCapXml(xml);
        })
      );
      for (let i = 0; i < uniqueCapUrls.length; i++) {
        const res = capResults[i];
        if (res.status === "fulfilled" && res.value) {
          capByUrl.set(uniqueCapUrls[i], res.value);
        }
      }
    } finally {
      clearTimeout(budgetTimer);
    }
  }

  const enrichedBulletins = rawBulletins.map((entry) => {
    const cap = entry.capUrl ? capByUrl.get(entry.capUrl) || null : null;
    if (!cap) {
      return {
        ...entry,
        capLoaded: false,
        capFetchFailed: Boolean(entry.capUrl && !isInformationOnlyEntry(entry))
      };
    }

    const resolvedEvent = cap.event ? normalizeTsunamiEvent(cap.event) : entry.event;
    const anchorIso = cap.sent || entry.updated || entry.effective;
    const { expires, expiresIsSynthetic } = computeAnchoredExpires(cap.expires, anchorIso, nowMs);
    const mergedGeometry = cap.geometry || entry.geometry;
    const mergedUgcCodes = cap.ugcCodes.length > 0 ? cap.ugcCodes : entry.ugcCodes;

    return {
      ...entry,
      capLoaded: true,
      capFetchFailed: false,
      capIdentifier: cap.identifier || "",
      capSent: cap.sent || "",
      status: cap.status || entry.status,
      msgType: cap.msgType || entry.msgType,
      incidents: cap.incidents || entry.incidents,
      references: cap.references || entry.references,
      referencedIds: Array.from(new Set([...(entry.referencedIds || []), ...(cap.referencedIds || [])])),
      event: resolvedEvent,
      severity: cap.severity || (resolvedEvent.toLowerCase().includes("warning") ? "Extreme" : entry.severity),
      urgency: cap.urgency || entry.urgency,
      certainty: cap.certainty || entry.certainty,
      headline: cap.headline || entry.headline,
      description: cap.description || entry.description,
      areaDesc: cap.areaDesc || entry.areaDesc,
      geometry: mergedGeometry,
      ugcCodes: mergedUgcCodes,
      effective: cap.effective || entry.effective,
      expires,
      expiresIsSynthetic
    };
  });

  // Group by center + <incidents> (or <references> chain) and evaluate ONLY the latest bulletin per incident.
  const latestBulletins = groupAndSelectLatestBulletins(enrichedBulletins);
  const activeAlerts = [];
  const tsunamiBufferMiles = Math.max(0, Number(config?.tsunami?.bufferMiles ?? 50.0));

  for (const b of latestBulletins) {
    if (isTestOrExerciseBulletin(b)) continue;
    if (isCancellationBulletin(b)) continue;

    const expiresMs = parseTimestampMs(b.expires);
    if (expiresMs > 0 && expiresMs <= nowMs) continue;

    const evLower = String(b.event || "").toLowerCase();
    const isActionable = evLower.includes("warning") || evLower.includes("watch") || evLower.includes("advisory");
    if (!isActionable) continue;

    const matchedFacilities = [];
    const geomType = b.geometry?.type;
    const isPolygon = geomType === "Polygon" || geomType === "MultiPolygon";
    const ugcSet = new Set((b.ugcCodes || []).map((c) => String(c).trim().toUpperCase()).filter(Boolean));
    const hasUgcCodes = ugcSet.size > 0;
    const polygonMatches = isPolygon
      ? new Set(matchFacilitiesToGeometry(facilities, b.geometry, tsunamiBufferMiles))
      : null;

    const epicenterPoint =
      b.epicenterPoint ||
      (geomType === "Point" && Array.isArray(b.geometry?.coordinates) ? b.geometry.coordinates : null);
    const stateText = [b.areaDesc, b.headline, b.atomTitle, b.description].filter(Boolean).join(" ");

    for (const fac of facilities) {
      let isMatch = false;
      const coords = getFacilityCoords(fac);
      const facZone = String(fac.zoneUgc || "")
        .trim()
        .toUpperCase();
      const facState = String(fac.state || (facZone.length >= 2 ? facZone.slice(0, 2) : ""))
        .trim()
        .toUpperCase();

      if (isPolygon) {
        // 1. CAP <polygon> / <MultiPolygon> containment & buffer (strictly authoritative when present)
        if (coords) {
          isMatch = polygonMatches.has(fac);
        }
      } else if (hasUgcCodes && facZone) {
        // 2. Facility zoneUgc against CAP <geocode> UGC codes (strictly authoritative for facilities with zoneUgc)
        isMatch = ugcSet.has(facZone);
      } else {
        // 3. Coastal state (US_COASTAL_STATES) + <geo:lat>/<geo:long> proximity fallback
        //    only for facilities lacking zoneUgc or when CAP cannot be read / provides no polygon or UGC.
        const isCoastalState = Boolean(facState && US_COASTAL_STATES.has(facState));
        if (isCoastalState && stateText && matchesStateInText(stateText, facState)) {
          isMatch = true;
        } else if (epicenterPoint && coords && (!facState || isCoastalState)) {
          const [lon, lat] = epicenterPoint;
          const dist = haversineDistance(coords.lat, coords.lon, lat, lon);
          if (dist <= POINT_PROXIMITY_BASE_MILES + tsunamiBufferMiles) {
            isMatch = true;
          }
        }
      }

      if (isMatch) {
        matchedFacilities.push(fac);
      }
    }

    if (matchedFacilities.length > 0) {
      const centerCode = resolveCenterCode(b);
      const isPreliminary = Boolean(!b.capLoaded && !b.hasInlineCapGeometryOrUgc);
      const baseHeadline = b.headline || b.event;
      const headline =
        isPreliminary && !/^preliminary\b/i.test(baseHeadline) ? `Preliminary: ${baseHeadline}` : baseHeadline;

      activeAlerts.push({
        id: b.resolvedAlertId,
        rawId: b.capIdentifier || b.id,
        seriesKey: b.groupKey,
        ...(b.allReferencedIds?.length > 0 ? { referencedIds: b.allReferencedIds } : {}),
        source: "tsunami_gov",
        feedPartition: b.feedPartition || `center:${centerCode}`,
        category: "Geo",
        event: b.event,
        severity: b.severity,
        urgency: b.urgency,
        certainty: isPreliminary ? "Possible" : b.certainty,
        headline,
        description: b.description,
        areaDesc: b.areaDesc,
        geometry: b.geometry,
        ...(hasUgcCodes ? { ugcCodes: Array.from(ugcSet) } : {}),
        ...(isPreliminary ? { isPreliminary: true } : {}),
        affectedFacilityIds: matchedFacilities.map((f) => f.id),
        effective: b.effective,
        expires: b.expires,
        ...(b.expiresIsSynthetic ? { expiresIsSynthetic: true } : {}),
        telemetry: {
          issuingCenter: centerCode === "ptwc" ? "PTWC (Pacific/Caribbean)" : "NTWC (Atlantic/East Coast/Alaska)",
          areaDesc: b.areaDesc,
          ...(b.incidents ? { incidents: b.incidents } : {}),
          ...(isPreliminary ? { preliminary: true } : {})
        }
      });
    }
  }

  return summarizePartitionedResult(activeAlerts, { succeededCount, failedPartitions, errors });
}
