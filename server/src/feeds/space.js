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
const SWPC_MESSAGE_CODE_RE = /^\s*Space\s+Weather\s+Message\s+Code:\s*([A-Z0-9_-]+)\b/im;
const SWPC_SERIAL_RE = /^\s*Serial\s+Number:\s*(\d+)\b/im;
const SWPC_REF_SERIAL_RE = /^\s*(?:Extension\s+to|Continuation\s+of)\s+Serial\s+Number:\s*(\d+)\b/gim;
const SWPC_VALID_FROM_RE = /^\s*Valid\s+From:\s*(.+)$/im;
const SWPC_VALID_TO_RE = /^\s*(?:Valid\s+To|Now\s+Valid\s+Until):\s*(.+)$/im;

const SWPC_MONTHS = Object.freeze({
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11
});

const SWPC_BULLETIN_TIME_RE =
  /^(\d{4})\s+([A-Za-z]{3,9})\s+(\d{1,2})\s+(\d{2}):?(\d{2})(?::?(\d{2}))?\s*(?:UTC|GMT|Z)?$/i;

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

export function parseSwpcBulletinUtcTimestamp(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const match = trimmed.match(SWPC_BULLETIN_TIME_RE);
  if (match) {
    const year = Number(match[1]);
    const monthIndex = SWPC_MONTHS[match[2].toLowerCase()];
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] ? Number(match[6]) : 0;

    if (
      monthIndex === undefined ||
      day < 1 ||
      day > 31 ||
      minute < 0 ||
      minute > 59 ||
      second < 0 ||
      second > 59 ||
      hour < 0 ||
      hour > 24 ||
      (hour === 24 && (minute !== 0 || second !== 0))
    ) {
      return null;
    }

    const ms = Date.UTC(year, monthIndex, day, hour, minute, second);
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms);
    if (hour < 24 && (d.getUTCFullYear() !== year || d.getUTCMonth() !== monthIndex || d.getUTCDate() !== day)) {
      return null;
    }
    return d.toISOString();
  }

  const normalized = normalizeSwpcUtcTimestamp(trimmed);
  const parsedMs = normalized ? Date.parse(normalized) : Number.NaN;
  if (!Number.isFinite(parsedMs)) return null;
  return new Date(parsedMs).toISOString();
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

  const scaleRank = Number(rawScale.slice(1));
  const messageCodeMatch = message.match(SWPC_MESSAGE_CODE_RE);
  const serialMatch = message.match(SWPC_SERIAL_RE);
  const validFromMatch = message.match(SWPC_VALID_FROM_RE);
  const validToMatch = message.match(SWPC_VALID_TO_RE);

  const referencedSerials = [];
  for (const refMatch of message.matchAll(SWPC_REF_SERIAL_RE)) {
    const refSerial = refMatch[1];
    if (refSerial && !referencedSerials.includes(refSerial)) {
      referencedSerials.push(refSerial);
    }
  }

  return {
    alertType,
    stormType,
    scale: rawScale,
    scaleRank: Number.isFinite(scaleRank) ? scaleRank : null,
    messageCode: messageCodeMatch ? messageCodeMatch[1].trim() : "",
    serial: serialMatch ? serialMatch[1] : null,
    referencedSerials,
    validFrom: validFromMatch ? parseSwpcBulletinUtcTimestamp(validFromMatch[1]) : null,
    validTo: validToMatch ? parseSwpcBulletinUtcTimestamp(validToMatch[1]) : null
  };
}

function buildSwpcAlertId(productCode, serial, fallbackIssue) {
  if (serial) {
    return productCode ? `swpc:${productCode}:${serial}` : `swpc:${serial}`;
  }
  return `swpc:${productCode || fallbackIssue}`;
}

function buildSwpcSeriesKey(productCode, rootSerial) {
  if (!rootSerial) return null;
  return productCode ? `swpc:series:${productCode}:${rootSerial}` : `swpc:series:${rootSerial}`;
}

function isNewerSwpcEntry(candidate, current) {
  if (candidate.issueTime !== current.issueTime) {
    return candidate.issueTime > current.issueTime;
  }
  const candSerial = candidate.serial ? Number(candidate.serial) : -1;
  const currSerial = current.serial ? Number(current.serial) : -1;
  if (Number.isFinite(candSerial) && Number.isFinite(currSerial) && candSerial !== currSerial) {
    return candSerial > currSerial;
  }
  const candValidTo = Number.isFinite(candidate.validToMs) ? candidate.validToMs : 0;
  const currValidTo = Number.isFinite(current.validToMs) ? current.validToMs : 0;
  return candValidTo > currValidTo;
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

    const now = Date.now();
    const maxAlertAgeMs = FEED_DEFAULTS.space.maxAlertAgeHours * 3600 * 1000;

    // Pass 1: Parse all high-impact bulletins with valid issue_datetime so chain root resolution
    // can walk through earlier bulletins in the same feed payload even if an earlier link expired.
    const parsedEntries = [];
    const byProductSerial = new Map();
    const bySerialOnly = new Map();

    for (const item of alerts) {
      const normalizedIssueDatetime = normalizeSwpcUtcTimestamp(item?.issue_datetime);
      const issueTime = normalizedIssueDatetime ? Date.parse(normalizedIssueDatetime) : Number.NaN;
      if (!Number.isFinite(issueTime)) continue;

      const message = item?.message || "";
      // Match high-impact storm levels: G3-G5 (Geomagnetic), R3-R5 (Radio), S3-S5 (Radiation)
      const parsed = parseSwpcAlertMessage(message);
      if (!parsed) continue;

      const productCode = String(item?.product_id || parsed.messageCode || "").trim();
      const id = buildSwpcAlertId(productCode, parsed.serial, normalizedIssueDatetime || issueTime);
      const validToMs = parsed.validTo ? Date.parse(parsed.validTo) : Number.NaN;
      const isActive = Number.isFinite(validToMs) ? validToMs > now : now - issueTime <= maxAlertAgeMs;

      const entry = {
        id,
        productCode,
        serial: parsed.serial,
        referencedSerials: parsed.referencedSerials,
        alertType: parsed.alertType,
        stormType: parsed.stormType,
        scale: parsed.scale,
        scaleRank: parsed.scaleRank,
        message,
        issueTime,
        normalizedIssueDatetime,
        validFrom: parsed.validFrom,
        validTo: parsed.validTo,
        validToMs,
        isActive
      };
      parsedEntries.push(entry);

      if (parsed.serial) {
        const psKey = `${productCode}:${parsed.serial}`;
        const existingPs = byProductSerial.get(psKey);
        if (!existingPs || isNewerSwpcEntry(entry, existingPs)) {
          byProductSerial.set(psKey, entry);
        }
        const list = bySerialOnly.get(parsed.serial) || [];
        list.push(entry);
        bySerialOnly.set(parsed.serial, list);
      }
    }

    const findParentEntry = (productCode, refSerial) => {
      const sameProduct = byProductSerial.get(`${productCode}:${refSerial}`);
      if (sameProduct) return sameProduct;
      const candidates = bySerialOnly.get(refSerial);
      if (candidates && candidates.length === 1) return candidates[0];
      return null;
    };

    // Pass 2: Resolve serial chains (root seriesKey + full referencedIds) and deduplicate active entries.
    const dedupedByGroup = new Map();
    const groupOrder = [];

    for (const entry of parsedEntries) {
      if (!entry.isActive) continue;

      const referencedIds = new Set();
      let rootProductCode = entry.productCode;
      let rootSerial = entry.serial;

      if (entry.serial) {
        const visited = new Set([`${entry.productCode}:${entry.serial}`]);
        const queue = entry.referencedSerials.map((refSerial) => ({
          productCode: entry.productCode,
          serial: refSerial
        }));

        while (queue.length > 0) {
          const { productCode: curProduct, serial: refSerial } = queue.shift();
          const parent = findParentEntry(curProduct, refSerial);
          const parentProduct = parent ? parent.productCode : curProduct;
          const visitKey = `${parentProduct}:${refSerial}`;
          const parentId = parent ? parent.id : buildSwpcAlertId(curProduct, refSerial, "");
          if (parentId && parentId !== entry.id) {
            referencedIds.add(parentId);
          }

          if (visited.has(visitKey)) continue;
          visited.add(visitKey);

          rootProductCode = parentProduct;
          rootSerial = refSerial;

          if (parent && parent.referencedSerials.length > 0) {
            for (const nextRef of parent.referencedSerials) {
              queue.push({ productCode: parent.productCode, serial: nextRef });
            }
          }
        }
      }

      const seriesKey = buildSwpcSeriesKey(rootProductCode, rootSerial);
      const groupKey = seriesKey || entry.id;
      const existingGroup = dedupedByGroup.get(groupKey);

      if (!existingGroup) {
        dedupedByGroup.set(groupKey, {
          winner: entry,
          seriesKey,
          referencedIds
        });
        groupOrder.push(groupKey);
      } else {
        for (const refId of referencedIds) existingGroup.referencedIds.add(refId);
        if (isNewerSwpcEntry(entry, existingGroup.winner)) {
          existingGroup.referencedIds.add(existingGroup.winner.id);
          existingGroup.winner = entry;
        } else if (entry.id !== existingGroup.winner.id) {
          existingGroup.referencedIds.add(entry.id);
        }
      }
    }

    const criticalAlerts = [];
    for (const groupKey of groupOrder) {
      const { winner, seriesKey, referencedIds } = dedupedByGroup.get(groupKey);
      referencedIds.delete(winner.id);
      const refList = Array.from(referencedIds);

      const alertObj = {
        id: winner.id,
        source: "swpc",
        feedPartition: "space",
        event: `Space Weather ${winner.alertType}: ${winner.stormType} (${winner.scale})`,
        severity: winner.scale.endsWith("5") ? "Extreme" : "Severe",
        description: winner.message.substring(0, 300),
        scale: winner.scale,
        scaleRank: winner.scaleRank,
        issueTime: winner.normalizedIssueDatetime,
        issued: winner.normalizedIssueDatetime,
        effective: winner.validFrom || winner.normalizedIssueDatetime,
        // Space weather impacts all enterprise facilities globally
        isBasinWide: true
      };

      if (winner.validTo) {
        alertObj.expires = winner.validTo;
      }
      if (seriesKey) {
        alertObj.seriesKey = seriesKey;
      }
      if (refList.length > 0) {
        alertObj.referencedIds = refList;
      }

      criticalAlerts.push(alertObj);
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
