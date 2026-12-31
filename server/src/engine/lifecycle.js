// server/src/engine/lifecycle.js
// Pure alert lifecycle transition evaluator and alert record merger (zero KV or network I/O).

import { getAlertProvider, isAlertDisabledByConfig, isNotificationTriggerAllowed } from "../config.js";
import { normalizeHazardType } from "./physics.js";
import { isInQuietHours } from "./time.js";

export const OFFICIAL_BULLETIN_PROVIDERS = new Set(["nws", "nhc", "tsunami"]);
export const SUBSTANTIAL_EXTENSION_MS = 15 * 60 * 1000;
export const AIRNOW_RE_ALERT_COOLDOWN_MS = 3 * 3600 * 1000;

/**
 * Resolves the numeric EPA AirNow AQI category rank (1-6) from an alert, observation, or record.
 * 1: Good (0-50), 2: Moderate (51-100), 3: USG (101-150), 4: Unhealthy (151-200),
 * 5: Very Unhealthy (201-300), 6: Hazardous (301+).
 *
 * @param {object|null|undefined} input
 * @returns {number|null}
 */
export function getAirNowCategoryRank(input) {
  if (!input || typeof input !== "object") return null;
  const direct = Number(input.aqiRank ?? input.categoryRank ?? input.Category?.Number);
  if (Number.isFinite(direct) && direct >= 1) return Math.floor(direct);
  const aqi = Number(input.aqi ?? input.AQI);
  if (Number.isFinite(aqi) && aqi >= 0) {
    if (aqi >= 301) return 6;
    if (aqi >= 201) return 5;
    if (aqi >= 151) return 4;
    if (aqi >= 101) return 3;
    if (aqi >= 51) return 2;
    return 1;
  }
  return null;
}

/**
 * Resolves the numeric NOAA SWPC G/R/S scale rank (1-5) from an alert or record.
 *
 * @param {object|null|undefined} input
 * @returns {number|null}
 */
export function getSwpcScaleRank(input) {
  if (!input || typeof input !== "object") return null;
  const direct = Number(input.scaleRank);
  if (Number.isFinite(direct) && direct >= 1 && direct <= 5) return Math.floor(direct);
  const scaleMatch = typeof input.scale === "string" ? input.scale.match(/[GRS]([1-5])/i) : null;
  if (scaleMatch) return Number(scaleMatch[1]);
  return null;
}

/**
 * Resolves the numeric NOAA tsunami alert tier rank (1-3) from an alert or record.
 * 1: Tsunami Advisory, 2: Tsunami Watch, 3: Tsunami Warning.
 *
 * @param {object|null|undefined} input
 * @returns {number|null}
 */
export function getTsunamiTierRank(input) {
  if (!input || typeof input !== "object") return null;
  const direct = Number(input.tsunamiTierRank);
  if (Number.isFinite(direct) && direct >= 1 && direct <= 3) return Math.floor(direct);
  const ev = String(input.event || "").toLowerCase();
  if (!ev || ev.includes("cancel")) return null;
  if (ev.includes("warning")) return 3;
  if (ev.includes("watch")) return 2;
  if (ev.includes("advisory")) return 1;
  return null;
}

/**
 * Resolves whether an alert comes from an official bulletin provider
 * (NWS, NHC, or Tsunami including tsunami_gov) using getAlertProvider().
 *
 * @param {object} alert
 * @returns {boolean}
 */
export function isOfficialBulletinAlert(alert) {
  if (!alert) return false;
  return OFFICIAL_BULLETIN_PROVIDERS.has(getAlertProvider(alert));
}

function parseTimestampMs(value) {
  if (value === null || value === undefined || value === "") return 0;
  const ts = typeof value === "number" ? value : new Date(value).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function parsePercent(val) {
  if (val === null || val === undefined) return null;
  const n = typeof val === "number" ? val : parseInt(String(val), 10);
  return Number.isNaN(n) ? null : n;
}

/**
 * Merges two ALERT_RECORD objects for the same recordKey, preserving the earliest firstSentAt,
 * latest lastSentAt, latest expiresAt, and the union of notifiedFacilityIds.
 *
 * @param {object|null|undefined} baseRecord
 * @param {object|null|undefined} incomingRecord
 * @returns {object|null}
 */
export function mergeAlertRecords(baseRecord, incomingRecord) {
  if (!baseRecord && !incomingRecord) return null;
  if (!baseRecord) return { ...incomingRecord, notifiedFacilityIds: [...(incomingRecord.notifiedFacilityIds || [])] };
  if (!incomingRecord) return { ...baseRecord, notifiedFacilityIds: [...(baseRecord.notifiedFacilityIds || [])] };

  const baseFirst = parseTimestampMs(baseRecord.firstSentAt);
  const incomingFirst = parseTimestampMs(incomingRecord.firstSentAt);
  let firstSentAt = baseRecord.firstSentAt ?? incomingRecord.firstSentAt ?? null;
  if (baseFirst > 0 && incomingFirst > 0) {
    firstSentAt = Math.min(baseFirst, incomingFirst);
  } else if (baseFirst > 0) {
    firstSentAt = baseFirst;
  } else if (incomingFirst > 0) {
    firstSentAt = incomingFirst;
  }

  const baseLast = parseTimestampMs(baseRecord.lastSentAt);
  const incomingLast = parseTimestampMs(incomingRecord.lastSentAt);
  let lastSentAt = incomingRecord.lastSentAt ?? baseRecord.lastSentAt ?? null;
  if (baseLast > 0 && incomingLast > 0) {
    lastSentAt = Math.max(baseLast, incomingLast);
  } else if (incomingLast > 0) {
    lastSentAt = incomingLast;
  } else if (baseLast > 0) {
    lastSentAt = baseLast;
  }

  const baseExpires = parseTimestampMs(baseRecord.expiresAt);
  const incomingExpires = parseTimestampMs(incomingRecord.expiresAt);
  let expiresAt = incomingRecord.expiresAt ?? baseRecord.expiresAt ?? null;
  if (baseExpires > 0 && incomingExpires > 0) {
    expiresAt = incomingExpires >= baseExpires ? incomingRecord.expiresAt : baseRecord.expiresAt;
  } else if (incomingExpires > 0) {
    expiresAt = incomingRecord.expiresAt;
  } else if (baseExpires > 0) {
    expiresAt = baseRecord.expiresAt;
  }

  const notifiedFacilityIds = Array.from(
    new Set([...(baseRecord.notifiedFacilityIds || []), ...(incomingRecord.notifiedFacilityIds || [])])
  );

  let tornadoClassification = incomingRecord.tornadoClassification ?? baseRecord.tornadoClassification ?? null;
  if (baseRecord.tornadoClassification === "Verified" || incomingRecord.tornadoClassification === "Verified") {
    tornadoClassification = "Verified";
  }

  const merged = {
    ...baseRecord,
    ...incomingRecord,
    firstSentAt,
    lastSentAt,
    expiresAt,
    notifiedFacilityIds,
    tornadoClassification,
    prob48h: incomingRecord.prob48h !== undefined ? incomingRecord.prob48h : (baseRecord.prob48h ?? null),
    prob7d: incomingRecord.prob7d !== undefined ? incomingRecord.prob7d : (baseRecord.prob7d ?? null),
    genesisPercent:
      incomingRecord.genesisPercent !== undefined ? incomingRecord.genesisPercent : (baseRecord.genesisPercent ?? null)
  };

  const aqiRank = incomingRecord.aqiRank !== undefined ? incomingRecord.aqiRank : baseRecord.aqiRank;
  if (aqiRank !== undefined) merged.aqiRank = aqiRank;

  const scaleRank = incomingRecord.scaleRank !== undefined ? incomingRecord.scaleRank : baseRecord.scaleRank;
  if (scaleRank !== undefined) merged.scaleRank = scaleRank;

  const tsunamiTierRank =
    incomingRecord.tsunamiTierRank !== undefined ? incomingRecord.tsunamiTierRank : baseRecord.tsunamiTierRank;
  if (tsunamiTierRank !== undefined) merged.tsunamiTierRank = tsunamiTierRank;

  const event = incomingRecord.event !== undefined ? incomingRecord.event : baseRecord.event;
  if (event !== undefined) merged.event = event;

  const isPreliminary =
    incomingRecord.isPreliminary !== undefined ? incomingRecord.isPreliminary : baseRecord.isPreliminary;
  if (isPreliminary !== undefined) merged.isPreliminary = isPreliminary;

  const suppressedByCooldown =
    incomingRecord.suppressedByCooldown !== undefined
      ? incomingRecord.suppressedByCooldown
      : baseRecord.suppressedByCooldown;
  if (suppressedByCooldown !== undefined) merged.suppressedByCooldown = suppressedByCooldown;

  return merged;
}

/**
 * Evaluates lifecycle transitions for a single active alert against its previously stored record.
 * Pure function: does not perform I/O and does not mutate the caller's record object.
 *
 * @param {object} params
 * @param {object} params.alert - Active hazard alert object
 * @param {object|null} [params.record=null] - Previously stored ALERT_RECORD (or null if brand new)
 * @param {object} [params.scopeConfig={}] - Effective scope configuration
 * @param {Map<string, Set<string>>} [params.scopeActiveHazardsByFac] - Active hazard keys per facility
 * @param {number} [params.now=Date.now()] - Current epoch timestamp in ms
 * @param {string} [params.recordKey] - Explicit storage key (defaults to `ALERT_RECORD:${alert.id}`)
 * @returns {{ dispatchItems: Array<object>, endedAlerts: Array<object>, recordMutation: object|null, suppressed: Array<object> }}
 */
export function evaluateAlertLifecycle({
  alert,
  record = null,
  scopeConfig = {},
  scopeActiveHazardsByFac = new Map(),
  now = Date.now(),
  recordKey
} = {}) {
  const dispatchItems = [];
  const endedAlerts = [];
  const suppressed = [];
  let recordMutation = null;

  if (!alert || isAlertDisabledByConfig(alert, scopeConfig)) {
    return { dispatchItems, endedAlerts, recordMutation, suppressed };
  }

  const affectedIds = Array.isArray(alert.affectedFacilityIds) ? alert.affectedFacilityIds : [];
  if (affectedIds.length === 0 && !alert.isBasinWide) {
    return { dispatchItems, endedAlerts, recordMutation, suppressed };
  }

  const resolvedRecordKey = recordKey || `ALERT_RECORD:${alert.id}`;

  const provider = getAlertProvider(alert);

  if (!record || record.status === "resolved") {
    if (record?.status === "resolved" && provider === "airnow") {
      const resolvedAtMs = parseTimestampMs(record.resolvedAt);
      const withinCooldown = resolvedAtMs > 0 && now - resolvedAtMs < AIRNOW_RE_ALERT_COOLDOWN_MS;
      if (withinCooldown) {
        const currentRank = getAirNowCategoryRank(alert);
        const recordedRank = getAirNowCategoryRank(record);
        const isCategoryEscalation = currentRank !== null && recordedRank !== null && currentRank > recordedRank;
        if (!isCategoryEscalation) {
          suppressed.push({
            type: "new",
            reason: "airnow_cooldown",
            alert
          });
          if (!record.suppressedByCooldown) {
            recordMutation = {
              ...record,
              status: "resolved",
              resolvedAt: record.resolvedAt,
              suppressedByCooldown: true
            };
          }
          return { dispatchItems, endedAlerts, recordMutation, suppressed };
        }
      }
    }

    if (alert.isDisturbance) {
      const distCfg = scopeConfig.nhc?.disturbances || {};
      const isQuiet = distCfg.respectQuietHours !== false && isInQuietHours(now, scopeConfig);
      if (isQuiet) {
        suppressed.push({
          type: "new",
          reason: "disturbance_quiet_hours",
          alert
        });
      } else {
        dispatchItems.push({
          alert,
          dispatchType: "new",
          affectedIds,
          newlyAffectedIds: affectedIds,
          recordKey: resolvedRecordKey,
          record: null
        });
      }
    } else {
      dispatchItems.push({
        alert,
        dispatchType: "new",
        affectedIds,
        newlyAffectedIds: affectedIds,
        recordKey: resolvedRecordKey,
        record: null
      });
    }

    return { dispatchItems, endedAlerts, recordMutation, suppressed };
  }

  const recordedExpires = parseTimestampMs(record.expiresAt);
  const currentExpires = parseTimestampMs(alert.expires);
  const isOfficialBulletin = isOfficialBulletinAlert(alert);
  const isSubstantiallyExtended =
    currentExpires > 0 && recordedExpires > 0 && currentExpires - recordedExpires >= SUBSTANTIAL_EXTENSION_MS;

  const prevNotified = new Set(record.notifiedFacilityIds || []);
  const expanded = affectedIds.filter((id) => !prevNotified.has(id));
  const remainingPreviouslyNotified = affectedIds.filter((id) => prevNotified.has(id));

  const currentAffectedSet = new Set(affectedIds);
  const hazardKey = normalizeHazardType(alert);
  const contractedFacilityIds = Array.from(prevNotified).filter((fid) => {
    return !currentAffectedSet.has(fid) && !scopeActiveHazardsByFac?.get(fid)?.has(hazardKey);
  });

  const hasContraction = contractedFacilityIds.length > 0 && !alert.isBasinWide;
  const isPreliminaryNarrowing = Boolean(record?.isPreliminary && !alert.isPreliminary);
  let effectiveRecord = record;

  if (hasContraction) {
    endedAlerts.push({
      alert: { ...alert, id: `${alert.id}:partial:${now}` },
      resolutionType: isPreliminaryNarrowing ? "correction" : "cancelled",
      resolvedAt: now,
      affectedFacilityIds: contractedFacilityIds,
      originalFacilityIds: contractedFacilityIds,
      isCompletelyOngoing: false,
      isPartialCancellation: true,
      ...(isPreliminaryNarrowing ? { isPreliminaryCorrection: true } : {})
    });
    effectiveRecord = {
      ...record,
      notifiedFacilityIds: [...affectedIds],
      ...(record?.isPreliminary !== undefined || alert.isPreliminary !== undefined
        ? { isPreliminary: Boolean(alert.isPreliminary) }
        : {})
    };
    recordMutation = { ...effectiveRecord };
  } else if (isPreliminaryNarrowing) {
    effectiveRecord = {
      ...record,
      isPreliminary: false
    };
    recordMutation = { ...effectiveRecord };
  }

  const currentTorClass = alert.telemetry?.tornadoClassification || alert.tornadoClassification || null;
  const prevTorClass = record?.tornadoClassification || null;
  const isTornadoEscalation = currentTorClass === "Verified" && prevTorClass === "Radar";

  const currentSwpcScaleRank = provider === "space" ? getSwpcScaleRank(alert) : null;
  const prevSwpcScaleRank = provider === "space" ? getSwpcScaleRank(record) : null;
  const isSwpcScaleEscalation =
    provider === "space" &&
    currentSwpcScaleRank !== null &&
    prevSwpcScaleRank !== null &&
    currentSwpcScaleRank > prevSwpcScaleRank;

  const currentTsunamiTierRank = provider === "tsunami" ? getTsunamiTierRank(alert) : null;
  const prevTsunamiTierRank = provider === "tsunami" ? getTsunamiTierRank(record) : null;
  const isTsunamiEscalation =
    provider === "tsunami" &&
    currentTsunamiTierRank !== null &&
    prevTsunamiTierRank !== null &&
    currentTsunamiTierRank > prevTsunamiTierRank;

  if (alert.isDisturbance) {
    const distCfg = scopeConfig.nhc?.disturbances || {};
    const isQuiet = distCfg.respectQuietHours !== false && isInQuietHours(now, scopeConfig);
    const deltaThreshold = Number(distCfg.deltaThreshold ?? 10);

    const prev48 = parsePercent(record.prob48h ?? record.genesisPercent48h);
    const curr48 = parsePercent(alert.prob48h ?? alert.genesisPercent48h);
    const prev7d = parsePercent(record.prob7d ?? record.genesisPercent7d);
    const curr7d = parsePercent(alert.prob7d ?? alert.genesisPercent7d);

    let isIncreased = false;
    let isDecreased = false;
    const changes = [];

    if (distCfg.horizon48h?.enabled !== false && prev48 !== null && curr48 !== null) {
      const diff48 = curr48 - prev48;
      if (diff48 >= deltaThreshold && distCfg.horizon48h?.notifyOnIncrease !== false) {
        isIncreased = true;
        changes.push(`48h formation likelihood rose from ${prev48}% to ${curr48}% (+${diff48}%)`);
      } else if (diff48 <= -deltaThreshold && distCfg.horizon48h?.notifyOnDecrease === true) {
        isDecreased = true;
        changes.push(`48h formation likelihood dropped from ${prev48}% to ${curr48}% (${diff48}%)`);
      }
    }

    if (distCfg.horizon7d?.enabled !== false && prev7d !== null && curr7d !== null) {
      const diff7d = curr7d - prev7d;
      if (diff7d >= deltaThreshold && distCfg.horizon7d?.notifyOnIncrease !== false) {
        isIncreased = true;
        changes.push(`7d formation likelihood rose from ${prev7d}% to ${curr7d}% (+${diff7d}%)`);
      } else if (diff7d <= -deltaThreshold && distCfg.horizon7d?.notifyOnDecrease === true) {
        isDecreased = true;
        changes.push(`7d formation likelihood dropped from ${prev7d}% to ${curr7d}% (${diff7d}%)`);
      }
    }

    if (isIncreased && !isQuiet) {
      dispatchItems.push({
        alert,
        dispatchType: "increased",
        deltaNotes: changes.join(" • "),
        affectedIds,
        newlyAffectedIds: affectedIds,
        recordKey: resolvedRecordKey,
        record: effectiveRecord
      });
    } else if (isDecreased && !isQuiet) {
      dispatchItems.push({
        alert,
        dispatchType: "decreased",
        deltaNotes: changes.join(" • "),
        affectedIds,
        newlyAffectedIds: affectedIds,
        recordKey: resolvedRecordKey,
        record: effectiveRecord
      });
    }
  } else if (isTornadoEscalation || isSwpcScaleEscalation || isTsunamiEscalation) {
    dispatchItems.push({
      alert,
      dispatchType: "new",
      affectedIds,
      newlyAffectedIds: affectedIds,
      recordKey: resolvedRecordKey,
      record: effectiveRecord
    });
  } else if (provider === "space") {
    if (currentExpires > 0 && currentExpires !== recordedExpires) {
      effectiveRecord = {
        ...effectiveRecord,
        expiresAt: alert.expires
      };
      recordMutation = { ...effectiveRecord };
    }
  } else {
    // Routine tsunami 30-minute continuation updates advance expiresAt silently without emitting [EXTENDED].
    const hasExtension = isOfficialBulletin && provider !== "tsunami" && isSubstantiallyExtended;
    const hasExpansion = expanded.length > 0 && !alert.isBasinWide;

    // A lower level is remembered too, so going back up notifies again.
    const isTsunamiDowngrade =
      currentTsunamiTierRank !== null && prevTsunamiTierRank !== null && currentTsunamiTierRank < prevTsunamiTierRank;
    if (provider === "tsunami" && (isTsunamiDowngrade || (currentExpires > 0 && currentExpires !== recordedExpires))) {
      effectiveRecord = {
        ...effectiveRecord,
        expiresAt: alert.expires || effectiveRecord.expiresAt,
        ...(isTsunamiDowngrade ? { tsunamiTierRank: currentTsunamiTierRank, event: alert.event } : {})
      };
      recordMutation = { ...effectiveRecord };
    }

    if (hasExtension) {
      if (isNotificationTriggerAllowed(alert, "extended", scopeConfig)) {
        const extendedFacilityIds = hasExpansion ? remainingPreviouslyNotified : affectedIds;
        if (extendedFacilityIds.length > 0 || alert.isBasinWide) {
          dispatchItems.push({
            alert,
            dispatchType: "extended",
            affectedIds: extendedFacilityIds,
            newlyAffectedIds: extendedFacilityIds,
            recordKey: resolvedRecordKey,
            record: effectiveRecord
          });
        } else {
          // Extension allowed, but no previously notified facilities remain affected;
          // still advance expiresAt so later polls do not re-evaluate extension.
          effectiveRecord = {
            ...effectiveRecord,
            expiresAt: alert.expires
          };
          recordMutation = { ...effectiveRecord };
        }
      } else {
        suppressed.push({
          type: "extended",
          reason: "trigger_disabled",
          alert
        });
        effectiveRecord = {
          ...effectiveRecord,
          expiresAt: alert.expires
        };
        recordMutation = { ...effectiveRecord };
      }
    }

    if (hasExpansion) {
      dispatchItems.push({
        alert,
        dispatchType: "expansion",
        affectedIds: expanded,
        newlyAffectedIds: expanded,
        recordKey: resolvedRecordKey,
        record: effectiveRecord
      });
    }
  }

  return { dispatchItems, endedAlerts, recordMutation, suppressed };
}
