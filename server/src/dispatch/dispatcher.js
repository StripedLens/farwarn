// server/src/dispatch/dispatcher.js
// Ponytail: Parallel multi-channel fanout using Promise.allSettled. Zero unrequested scaffolding.

import { runWithConcurrency } from "../concurrency.js";
import {
  DEFAULT_MOBILE_ALERT_PROFILE,
  getAlertProvider,
  resolveAlertMobileTier,
  resolveQuietHoursAndSnoozeGate
} from "../config.js";
import { formatAbbreviatedTimeWindow } from "../engine/time.js";
import { sanitizeHttpUrl } from "../security/outbound.js";
import { KvStorageAdapter } from "../storage/kv.js";
import { getSqliteStorageAdapter } from "../storage/sqlite.js";
import { dispatchEmail } from "./email.js";
import { parseFirebaseServiceAccount, sendFcmCompactNotification, sendFcmTieredDeviceNotification } from "./fcm.js";
import { WAITING_REASON } from "./held-alerts.js";
import { appendNotificationHistory, buildDispatchHistoryEntry } from "./history.js";
import { sendSignalMessage } from "./signal.js";
import { sendTelegramMessage } from "./telegram.js";
import { sendWhatsAppMessage } from "./whatsapp.js";

function resolveHistoryStorage(env, historyOptions = {}) {
  if (historyOptions?.storage) return historyOptions.storage;
  if (!env || typeof env !== "object") return null;
  if (env.HAZARD_STORAGE) return env.HAZARD_STORAGE;
  if (env.DB || env.SQLITE_DB) return getSqliteStorageAdapter(env.DB || env.SQLITE_DB);
  if (env.HAZARD_KV) return new KvStorageAdapter(env.HAZARD_KV);
  return null;
}

function withTimedOutcome(promiseFactory, fallbackChannel) {
  const startedAt = Date.now();
  return Promise.resolve()
    .then(promiseFactory)
    .then((res) => {
      const durationMs = Math.max(0, Date.now() - startedAt);
      const raw = res && typeof res === "object" ? res : { channel: fallbackChannel, success: true };
      const status = raw.status || (raw.suppressed ? "suppressed" : raw.success ? "sent" : "failed");
      return {
        raw,
        history: {
          ...raw,
          channel: raw.channel || fallbackChannel,
          status,
          durationMs
        }
      };
    })
    .catch((err) => {
      const durationMs = Math.max(0, Date.now() - startedAt);
      const raw = {
        channel: fallbackChannel,
        success: false,
        error: err?.message || String(err)
      };
      return {
        raw,
        history: {
          ...raw,
          status: "failed",
          durationMs
        }
      };
    });
}

export class DispatchTotalFailureError extends Error {
  constructor(message, { batchType = "active", attemptedCount = 0, failedChannels = [], scopeUid = null } = {}) {
    super(message);
    this.name = "DispatchTotalFailureError";
    this.retryable = true;
    this.batchType = batchType;
    this.attemptedCount = attemptedCount;
    this.failedChannels = failedChannels;
    this.scopeUid = scopeUid;
  }
}

export function classifyDispatchOutcomes(outcomes) {
  const list = Array.isArray(outcomes) ? outcomes : [];
  let attemptedCount = 0;
  let succeededCount = 0;
  let failedCount = 0;
  let skippedOrSuppressedCount = 0;
  let waitingCount = 0;
  const failedChannels = [];

  for (const outcome of list) {
    if (!outcome || typeof outcome !== "object") continue;
    if (outcome.waiting === true) {
      waitingCount++;
      continue;
    }
    if (outcome.skipped === true || outcome.suppressed === true || outcome.status === "suppressed") {
      skippedOrSuppressedCount++;
      continue;
    }
    attemptedCount++;
    if (outcome.success === true) {
      succeededCount++;
    } else {
      failedCount++;
      if (outcome.channel) failedChannels.push(outcome.channel);
    }
  }

  let state = "suppressed";
  if (attemptedCount > 0) {
    state = succeededCount > 0 ? "delivered" : "total_failure";
  } else if (waitingCount > 0) {
    state = "waiting";
  }

  return {
    state,
    attemptedCount,
    succeededCount,
    failedCount,
    skippedOrSuppressedCount,
    waitingCount,
    failedChannels,
    shouldPersist: state !== "total_failure" && state !== "waiting",
    isTotalFailure: state === "total_failure"
  };
}

async function recordDispatchHistoryEntry(env, entry, historyOptions = {}) {
  if (!entry || historyOptions?.recordHistory === false) return;
  if (Array.isArray(historyOptions?.collector)) {
    historyOptions.collector.push(entry);
    return;
  }
  const storage = resolveHistoryStorage(env, historyOptions);
  if (!storage) return;
  try {
    await appendNotificationHistory(storage, [entry]);
  } catch (err) {
    console.warn("[Dispatcher] Non-fatal history persistence failure:", err?.message || err);
  }
}

function buildSuppressedFcmOutcome() {
  return {
    channel: "fcm",
    success: false,
    suppressed: true,
    status: "suppressed",
    reason: "Suppressed by active mobile alert profile (tier off)",
    durationMs: 0
  };
}

/** Nobody has a phone that could receive this. It is neither sent nor failed. */
function buildWaitingFcmOutcome() {
  return { channel: "fcm", success: false, waiting: true, status: "suppressed", reason: WAITING_REASON };
}

async function settleDispatchTasks(tasks, suppressedHistoryOutcomes = []) {
  const settled = await Promise.allSettled(tasks);
  const outcomes = settled.map((r) =>
    r.status === "fulfilled" ? r.value.raw : { success: false, error: String(r.reason) }
  );
  const historyOutcomes = [
    ...suppressedHistoryOutcomes,
    ...settled.map((r) =>
      r.status === "fulfilled" ? r.value.history : { success: false, status: "failed", error: String(r.reason) }
    )
  ];
  return { outcomes, historyOutcomes };
}

async function finalizeDispatchHistory(env, entryParams, historyOptions = {}) {
  const historyEntry = buildDispatchHistoryEntry(entryParams);
  await recordDispatchHistoryEntry(env, historyEntry, historyOptions);
}

function dispatchFcmDevices(serviceAccount, devices, notification, dataTokens, tierRes, maxConcurrency = 5) {
  const configured = Number(maxConcurrency ?? 5);
  const limit = Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 5;
  return runWithConcurrency(devices, limit, (dev) =>
    sendFcmTieredDeviceNotification(serviceAccount, dev, notification, dataTokens, tierRes).catch((err) => ({
      success: false,
      token: dev.token,
      error: err.message
    }))
  ).then((settled) => {
    const results = settled.map((r, idx) =>
      r.status === "fulfilled"
        ? r.value
        : { success: false, token: devices[idx].token, error: r.reason?.message || String(r.reason) }
    );
    return { channel: "fcm", success: results.some((r) => r.success), results };
  });
}

const PRESERVED_ACRONYMS = new Set([
  "NWS",
  "NOAA",
  "SPC",
  "WPC",
  "NHC",
  "USGS",
  "NIFC",
  "IPAWS",
  "FEMA",
  "SWPC",
  "EST",
  "EDT",
  "CST",
  "CDT",
  "MST",
  "MDT",
  "PST",
  "PDT",
  "UTC",
  "AKST",
  "HST",
  "MPH",
  "KT",
  "AQI",
  "PM2.5",
  "PM10",
  "USA",
  "US",
  "AL",
  "AK",
  "AZ",
  "AR",
  "CA",
  "CO",
  "CT",
  "DE",
  "FL",
  "GA",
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
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VT",
  "VA",
  "WA",
  "WV",
  "WI",
  "WY"
]);

export function normalizeHeadlineCase(raw = "") {
  const text = String(raw || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  const letters = text.replace(/[^a-zA-Z]/g, "");
  if (letters.length < 12) return text;
  const upperCount = (letters.match(/[A-Z]/g) || []).length;
  if (upperCount / letters.length < 0.72) return text;
  const lower = text.toLowerCase();
  return lower.replace(/[a-z][a-z0-9.]*/gi, (word, idx) => {
    const up = word.toUpperCase();
    if (PRESERVED_ACRONYMS.has(up)) return up;
    if (idx === 0) return word.charAt(0).toUpperCase() + word.slice(1);
    return word;
  });
}

export function formatCleanMobilePush(alertItems = [], facilityNames = [], timeWindow = "") {
  if (!Array.isArray(alertItems) || alertItems.length === 0) return { title: "Region Alert", body: "" };
  const isAllClear = alertItems.every((i) => i.dispatchType === "all-clear" || i.dispatchType === "ended");
  const eventNames = Array.from(
    new Set(
      alertItems
        .map((i) =>
          String(i.alert?.event || "Hazard Alert")
            .replace(
              /^(?:🚨|⚠️|🔔|⏳|🌊|🟢|📈|📉)?\s*(?:\[(?:REMINDER|EXTENDED|EXPANDED WARNING AREA|ALL-CLEAR|CANCELLED EARLY)\]\s*)?(?:ACTIVE HAZARD:|HAZARD ALERT:)?\s*/i,
              ""
            )
            .trim()
        )
        .filter(Boolean)
    )
  );
  const primaryEvent = eventNames[0] || "Hazard Alert";
  const title = isAllClear
    ? eventNames.length > 1
      ? `All-Clear: ${eventNames.length} Hazards Ended`
      : `All-Clear: ${primaryEvent}`
    : eventNames.length > 1
      ? `${primaryEvent} (+${eventNames.length - 1} more)`
      : primaryEvent;
  const cleanFacs = Array.from(new Set((facilityNames || []).map((f) => String(f || "").trim()).filter(Boolean)));
  const facSummary =
    cleanFacs.length > 2 ? `${cleanFacs.slice(0, 2).join(", ")} +${cleanFacs.length - 2} more` : cleanFacs.join(", ");
  const headline = normalizeHeadlineCase(alertItems[0]?.alert?.headline || alertItems[0]?.alert?.areaDesc || "");
  const parts = [];
  if (facSummary) parts.push(facSummary);
  if (timeWindow) parts.push(timeWindow);
  const prefix = parts.join(" · ");
  const body = isAllClear
    ? prefix
      ? `${prefix} — Hazard has officially ended.`
      : "Hazard has officially ended."
    : prefix && headline
      ? `${prefix} — ${headline}`
      : prefix || headline || "Active hazard affecting monitored locations.";
  return { title: title.slice(0, 120), body: body.slice(0, 260) };
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Formats threat telemetry (tornado detection, hail, wind, damage threat) and optional headline
 * prefix blocks for alert dispatch text.
 */
export function formatAlertThreatAndHeadline(alert, options = {}) {
  const { includeHeadline = true } = options;
  const threatDetails = [];
  const telem = alert?.telemetry || {};

  if (telem.tornadoClassification) {
    const isVer = telem.tornadoClassification === "Verified";
    threatDetails.push(
      `${isVer ? "🎯" : "📡"} Detection: ${isVer ? "SPOTTED ON GROUND (VERIFIED)" : "DOPPLER RADAR INDICATED ROTATION (RADAR)"}`
    );
  }
  if (telem.maxHailSize) {
    threatDetails.push(
      `🧊 Hail: ${telem.maxHailSize}${telem.hailLabel ? ` (${telem.hailLabel})` : ""}${telem.hailThreat ? ` - ${telem.hailThreat}` : ""}`
    );
  }
  if (telem.maxWindGust) {
    threatDetails.push(`💨 Max Wind: ${telem.maxWindGust}${telem.windThreat ? ` - ${telem.windThreat}` : ""}`);
  }
  if (telem.damageThreat) {
    threatDetails.push(`⚠️ Damage Threat: ${telem.damageThreat}`);
  }
  const threatStr = threatDetails.length > 0 ? `${threatDetails.join("\n")}\n\n` : "";

  let headlineBlock = "";
  const headline = alert?.headline || "";
  if (
    includeHeadline &&
    headline &&
    !headline.toLowerCase().startsWith("special weather statement issued") &&
    headline.toLowerCase() !== (alert?.event || "").toLowerCase()
  ) {
    headlineBlock = `📢 ${headline}\n\n`;
  }

  return `${threatStr}${headlineBlock}`;
}

function createFcmDispatchTask(serviceAccount, pushChannel, notification, dataTokens, tierRes) {
  const registeredDevices = Array.isArray(pushChannel?.devices) ? pushChannel.devices.filter((d) => d?.token) : [];
  if (registeredDevices.length > 0) {
    const unmutedDevices = registeredDevices.filter((d) => d.enabled !== false);
    if (unmutedDevices.length === 0) {
      return Promise.resolve({ channel: "fcm", success: false, skipped: true, reason: "all_devices_muted" });
    }
    const enabledDevices = unmutedDevices.filter((d) => !d.notReceiving);
    if (enabledDevices.length === 0) return Promise.resolve(buildWaitingFcmOutcome());
    return dispatchFcmDevices(
      serviceAccount,
      enabledDevices,
      notification,
      dataTokens,
      tierRes,
      pushChannel?.maxConcurrency ?? 5
    );
  }

  const hasExplicitTopic = Boolean(pushChannel && Object.hasOwn(pushChannel, "topic"));
  const topic = hasExplicitTopic ? String(pushChannel.topic || "").trim() : "alerts-all";

  // The app never listens to the built-in topics, so only one that somebody set up can reach a phone
  if (!topic || topic === "alerts-all" || topic.startsWith("alerts-user-")) {
    return Promise.resolve(buildWaitingFcmOutcome());
  }

  return sendFcmCompactNotification(serviceAccount, topic, notification, dataTokens)
    .then((res) => ({ channel: "fcm", success: true, res }))
    .catch((err) => ({ channel: "fcm", success: false, error: err.message }));
}

function resolveEnabledChatDispatchers(env, channels) {
  const dispatchers = [];

  if (channels.telegram?.enabled !== false) {
    const token = env.TELEGRAM_BOT_TOKEN || channels.telegram?.botToken;
    const allowEnvFallback =
      channels.telegram?.allowEnvRecipientFallback !== false && channels.telegram?.allowEnvRecipientsFallback !== false;
    const chatId = allowEnvFallback
      ? channels.telegram?.chatId || env.TELEGRAM_CHAT_ID
      : channels.telegram?.chatId || "";
    if (token && chatId) {
      dispatchers.push({
        channel: "telegram",
        send: (text) => sendTelegramMessage(token, chatId, text)
      });
    }
  }

  if (channels.whatsapp?.enabled !== false) {
    const token =
      env.WHATSAPP_TOKEN ||
      env.WHATSAPP_SYSTEM_USER_TOKEN ||
      channels.whatsapp?.systemUserToken ||
      channels.whatsapp?.accessToken;
    const phoneId = env.WHATSAPP_PHONE_NUMBER_ID || channels.whatsapp?.phoneNumberId;
    const recipient = channels.whatsapp?.recipientPhone;
    if (token && phoneId && recipient) {
      dispatchers.push({
        channel: "whatsapp",
        send: (text) => sendWhatsAppMessage(token, phoneId, recipient, text)
      });
    }
  }

  if (channels.signal?.enabled === true) {
    const apiUrl = env.SIGNAL_API_URL || channels.signal?.apiUrl;
    const sender = env.SIGNAL_NUMBER || channels.signal?.senderNumber;
    const allowEnvFallback =
      channels.signal?.allowEnvRecipientFallback !== false && channels.signal?.allowEnvRecipientsFallback !== false;
    const recipient = allowEnvFallback
      ? channels.signal?.recipientNumber || env.SIGNAL_RECIPIENT
      : channels.signal?.recipientNumber || "";
    const token = env.SIGNAL_API_TOKEN || channels.signal?.apiToken;
    if (apiUrl && sender && recipient) {
      dispatchers.push({
        channel: "signal",
        send: (text) => sendSignalMessage(apiUrl, sender, recipient, token, text)
      });
    }
  }

  return dispatchers;
}

function createChatChunkDispatchTask(channel, send, chunks) {
  return withTimedOutcome(async () => {
    const sent = [];
    for (const chunk of chunks) {
      sent.push(await send(chunk));
    }
    return { channel, success: true, count: sent.length };
  }, channel);
}

function createChatDispatchTasks(env, channels, textOrChunks) {
  const isBatch = Array.isArray(textOrChunks);
  return resolveEnabledChatDispatchers(env, channels).map(({ channel, send }) => {
    if (!isBatch) {
      return withTimedOutcome(() => send(textOrChunks), channel);
    }
    return createChatChunkDispatchTask(channel, send, textOrChunks);
  });
}

function createEmailDispatchTask(env, config, emailPayload) {
  return withTimedOutcome(
    () => dispatchEmail(env, config, emailPayload).then(() => ({ channel: "email", success: true })),
    "email"
  );
}

function classifyBatchAlertItems(alertItems) {
  return {
    isAllClearOnly: alertItems.every((i) => i.dispatchType === "all-clear")
  };
}

function splitLongLine(line, maxLen) {
  if (line.length <= maxLen) return [line];
  const segments = [];
  let remaining = line;
  while (remaining.length > maxLen) {
    const splitIdx = remaining.lastIndexOf(" ", maxLen);
    if (splitIdx > 0 && remaining.slice(0, splitIdx).trimEnd().length > 0) {
      segments.push(remaining.slice(0, splitIdx).trimEnd());
      remaining = remaining.slice(splitIdx + 1).trimStart();
    } else {
      segments.push(remaining.slice(0, maxLen));
      remaining = remaining.slice(maxLen);
    }
  }
  if (remaining.length > 0) {
    segments.push(remaining);
  }
  return segments;
}

/**
 * Builds batched text message chunks respecting channel character limits (default: 3800 chars).
 * Splits along hazard item boundaries whenever possible to prevent awkward cuts.
 */
export function buildTextChunks(alertItems, deepLinkUrl = "", maxChars = 3800, timeZone = "America/New_York") {
  if (!alertItems || alertItems.length === 0) return [];

  const footer = deepLinkUrl ? `\n\n📍 Live Map & Checklist: ${deepLinkUrl}` : "";
  const footerLen = footer.length;

  const formatItemBlock = (item) => {
    let bodyText = item.summaryText || "";
    if (!bodyText.includes("⏱️")) {
      const tw = item.timeWindow || (item.alert ? formatAbbreviatedTimeWindow(item.alert, timeZone) : "");
      const threatAndHeadline = formatAlertThreatAndHeadline(item.alert);
      const timeStr = tw ? `⏱️ ${tw}\n\n` : "";
      bodyText = `${timeStr}${threatAndHeadline}${bodyText}`;
    }
    return `${item.title}\n\n${bodyText}`;
  };

  if (alertItems.length === 1) {
    const single = deepLinkUrl ? `${formatItemBlock(alertItems[0])}${footer}` : formatItemBlock(alertItems[0]);
    if (single.length <= maxChars) {
      return [single];
    }
  }

  const allClearItems = alertItems.filter((i) => i.dispatchType === "all-clear");
  const blocks = alertItems.map((item) => formatItemBlock(item));

  // Test if all blocks fit into a single combined message
  let baseTitle = "🚨 ACTIVE HAZARDS REPORT";
  let countSummary = `${alertItems.length} Active Hazard${alertItems.length > 1 ? "s" : ""}`;
  if (allClearItems.length === alertItems.length) {
    baseTitle = "🟢 ALL-CLEAR HAZARD REPORT";
    countSummary = `${allClearItems.length} Resolved Hazard${allClearItems.length > 1 ? "s" : ""}`;
  }

  const singleHeader = `${baseTitle} (${countSummary})\n\n`;
  const allTogether = singleHeader + blocks.join("\n\n") + footer;

  if (allTogether.length <= maxChars) {
    return [allTogether];
  }

  // Need multi-part chunking.
  // Group blocks into chunks such that header + blocks + footer <= maxChars.
  // Reserve ~120 chars for multi-part header: "🚨 ACTIVE HAZARDS REPORT (Part 99 of 99)\n\n"
  const availableBlockSpace = Math.max(50, maxChars - footerLen - 120);

  const rawBuckets = [];
  let currentBucket = [];
  let currentLen = 0;

  for (const block of blocks) {
    // If a single block alone exceeds availableBlockSpace (rare edge case with massive list of facilities),
    // slice it by lines cleanly
    if (block.length > availableBlockSpace) {
      if (currentBucket.length > 0) {
        rawBuckets.push(currentBucket);
        currentBucket = [];
        currentLen = 0;
      }
      const lines = block.split("\n").flatMap((line) => splitLongLine(line, availableBlockSpace));
      let subLines = [];
      let subLen = 0;
      for (const line of lines) {
        const neededSubLen = subLines.length === 0 ? line.length : subLen + 1 + line.length;
        if (neededSubLen > availableBlockSpace && subLines.length > 0) {
          rawBuckets.push([subLines.join("\n")]);
          subLines = [line];
          subLen = line.length;
        } else {
          subLines.push(line);
          subLen = neededSubLen;
        }
      }
      if (subLines.length > 0) {
        rawBuckets.push([subLines.join("\n")]);
      }
      continue;
    }

    const neededLen = currentBucket.length === 0 ? block.length : currentLen + 2 + block.length;
    if (neededLen > availableBlockSpace && currentBucket.length > 0) {
      rawBuckets.push(currentBucket);
      currentBucket = [block];
      currentLen = block.length;
    } else {
      currentBucket.push(block);
      currentLen = neededLen;
    }
  }

  if (currentBucket.length > 0) {
    rawBuckets.push(currentBucket);
  }

  const totalParts = rawBuckets.length;
  return rawBuckets.map((bucket, idx) => {
    const partNum = idx + 1;
    const header = `${baseTitle} (Part ${partNum} of ${totalParts})\n\n`;
    return header + bucket.join("\n\n") + footer;
  });
}

/**
 * Dispatches a single formatted alert across all enabled channels.
 */
function isChannelAllowedForLevel(channelKey, levelKey, userContacts) {
  if (!userContacts || typeof userContacts !== "object") return true;
  if (channelKey === "push") return true;
  const entry = userContacts[channelKey];
  if (!entry) return true;
  if (entry.enabled !== true) return false;
  if (!Array.isArray(entry.levels)) return true;
  return entry.levels.includes(levelKey);
}

/**
 * Evaluates effective notification tier + quiet-hours / snooze step-down for a single item,
 * matching resolveEffectiveNotificationDecision() in config.js.
 */
export function resolveDispatchItemGate(alertObj, dispatchType, config = {}, now = Date.now()) {
  const tierRes = resolveAlertMobileTier(
    alertObj || {},
    dispatchType || "new",
    config.mobileAlertProfile,
    config.allClear
  );
  if (tierRes.tierKey === "off") {
    return {
      tierRes,
      effectiveLevel: "off",
      suppressedBySnooze: false,
      suppressedByQuietHours: false,
      steppedDownByQuietHours: false,
      inQuietHours: false,
      externalAllowed: false
    };
  }

  const gate = resolveQuietHoursAndSnoozeGate(tierRes.tierKey, {
    snooze: config?.userAlerts?.snooze || config?.snooze || null,
    quietHours: config?.userAlerts?.quietHours || config?.quietHours || null,
    timeZone: config?.userAlerts?.timeZone || config?.timeZone || "America/New_York",
    now
  });

  const effectiveTierRes =
    gate.effectiveLevel !== tierRes.tierKey
      ? {
          ...tierRes,
          tierKey: gate.effectiveLevel,
          tierConfig:
            config.mobileAlertProfile?.tiers?.[gate.effectiveLevel] ||
            DEFAULT_MOBILE_ALERT_PROFILE.tiers?.[gate.effectiveLevel] ||
            tierRes.tierConfig
        }
      : tierRes;

  return {
    tierRes: effectiveTierRes,
    effectiveLevel: gate.effectiveLevel,
    suppressedBySnooze: gate.suppressedBySnooze,
    suppressedByQuietHours: gate.suppressedByQuietHours,
    steppedDownByQuietHours: gate.steppedDownByQuietHours,
    inQuietHours: gate.inQuietHours,
    externalAllowed: gate.externalAllowed
  };
}

function normalizeFacNames(raw) {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
  return Array.from(new Set(list.map((x) => String(x || "").trim()).filter(Boolean)));
}

function resolveAlertSource(alertObj = {}, explicitSource = "") {
  const trimmed = String(explicitSource || alertObj?.source || alertObj?.sourceFeed || "")
    .trim()
    .toLowerCase();
  if (trimmed === "system") return "system";
  return getAlertProvider({
    ...(alertObj && typeof alertObj === "object" ? alertObj : {}),
    ...(trimmed ? { source: trimmed } : {})
  });
}

export async function dispatchMultiChannel(env, config, dispatchPayload, historyOptions = {}) {
  const { title, summaryText, deepLinkUrl, dataTokens = {} } = dispatchPayload;
  const tz = config?.timeZone || "America/New_York";
  const tw =
    dispatchPayload.timeWindow || (dispatchPayload.alert ? formatAbbreviatedTimeWindow(dispatchPayload.alert, tz) : "");
  let effectiveSummary = summaryText || "";
  if (tw && !effectiveSummary.includes("⏱️")) {
    effectiveSummary = `⏱️ ${tw}\n\n${effectiveSummary}`;
  }

  const alertObj = dispatchPayload.alert && typeof dispatchPayload.alert === "object" ? dispatchPayload.alert : {};
  const resolvedEvent = dataTokens.event || alertObj.event || title || "Hazard Alert";
  const explicitSource = String(dataTokens.source || alertObj.source || alertObj.sourceFeed || "").trim();
  const resolvedAlertForTier = {
    ...alertObj,
    id: dataTokens.alertId || alertObj.id || "",
    event: resolvedEvent,
    ...(explicitSource ? { source: explicitSource } : {}),
    riskCode: dataTokens.riskCode || alertObj.riskCode || "",
    headline: dataTokens.headline || alertObj.headline || ""
  };
  const resolvedSource = resolveAlertSource(resolvedAlertForTier, explicitSource);
  const resolvedDispatchType = dataTokens.dispatchType || historyOptions.dispatchType || "new";
  const resolvedHeadline = dataTokens.headline || alertObj.headline || alertObj.areaDesc || "";
  const facNamesList = normalizeFacNames(
    dataTokens.facNames !== undefined
      ? dataTokens.facNames
      : dispatchPayload.facNames !== undefined
        ? dispatchPayload.facNames
        : historyOptions.locationNames
  );

  // Compute one shared tier + quiet-hours/snooze resolution for mobile push and chat/email filtering
  const nowTs = historyOptions?.now !== undefined ? historyOptions.now : Date.now();
  const itemGate = resolveDispatchItemGate(resolvedAlertForTier, resolvedDispatchType, config, nowTs);
  const tierRes = itemGate.tierRes;
  const _effTier = itemGate.effectiveLevel;

  const channels = config.channels || {};
  const tasks = [];
  const suppressedHistoryOutcomes = [];

  // 1. Google FCM Push Notification (Zero-Cost, 1 Subrequest)
  const serviceAccount = parseFirebaseServiceAccount(channels.push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT);

  if (serviceAccount && channels.push?.enabled !== false) {
    if (tierRes.tierKey !== "off") {
      const cleanPush = formatCleanMobilePush(
        [
          {
            alert: {
              ...alertObj,
              event: resolvedEvent,
              headline: resolvedHeadline
            },
            dispatchType: resolvedDispatchType
          }
        ],
        facNamesList,
        tw
      );
      const enrichedTokens = {
        ...dataTokens,
        alertId: dataTokens.alertId || alertObj.id || "",
        event: resolvedEvent,
        source: resolvedSource,
        severity: dataTokens.severity || alertObj.severity || "Moderate",
        riskCode: dataTokens.riskCode || alertObj.riskCode || "",
        headline: resolvedHeadline,
        facNames: facNamesList.join(", "),
        dispatchType: resolvedDispatchType,
        tier: tierRes.tierKey,
        timeWindow: tw || dataTokens.timeWindow || ""
      };
      tasks.push(
        withTimedOutcome(
          () => createFcmDispatchTask(serviceAccount, channels.push, cleanPush, enrichedTokens, tierRes),
          "fcm"
        )
      );
    } else {
      suppressedHistoryOutcomes.push(buildSuppressedFcmOutcome());
    }
  }

  // Text representation for chat/SMS channels
  const isExternalChannelAllowed = (chKey) => {
    if (resolvedDispatchType === "system") {
      const entry = config.userContacts?.[chKey];
      return !entry || entry.enabled === true;
    }
    return itemGate.externalAllowed && isChannelAllowedForLevel(chKey, _effTier, config.userContacts);
  };
  const _allowedChatChannels = { ...channels };
  for (const chKey of ["telegram", "whatsapp", "signal"]) {
    if (_allowedChatChannels[chKey] && !isExternalChannelAllowed(chKey)) {
      _allowedChatChannels[chKey] = { ..._allowedChatChannels[chKey], enabled: false };
    }
  }
  const fullMessageText = deepLinkUrl
    ? `${title}\n\n${effectiveSummary}\n\n📍 Live Map & Checklist: ${deepLinkUrl}`
    : `${title}\n\n${effectiveSummary}`;

  // 2-4. Telegram Bot, WhatsApp Cloud API, Signal REST Gateway (bounded via buildTextChunks)
  const chatChunks = buildTextChunks(
    [
      {
        title,
        summaryText: effectiveSummary,
        timeWindow: tw,
        dispatchType: dataTokens.dispatchType || "new"
      }
    ],
    deepLinkUrl,
    3800,
    tz
  );
  const chatPayload = chatChunks.length === 1 ? chatChunks[0] : chatChunks;
  tasks.push(...createChatDispatchTasks(env, _allowedChatChannels, chatPayload));

  // 5. Pluggable Email Gateway (Amazon SES / SMTP)
  if (channels.email?.enabled === true && isExternalChannelAllowed("email")) {
    const safeDeepLinkUrl = sanitizeHttpUrl(deepLinkUrl);
    tasks.push(
      createEmailDispatchTask(env, config, {
        subject: title,
        text: fullMessageText,
        html: `<div style="font-family: sans-serif; max-width: 600px; padding: 16px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #dc2626; margin-top: 0;">${escapeHtml(title)}</h2>
          <pre style="white-space: pre-wrap; font-family: inherit; font-size: 14px; line-height: 1.6; color: #1e293b;">${escapeHtml(effectiveSummary)}</pre>
          ${safeDeepLinkUrl ? `<p style="margin-top: 16px;"><a href="${escapeHtml(safeDeepLinkUrl)}" style="display: inline-block; background: #2563eb; color: #ffffff; padding: 8px 16px; border-radius: 6px; text-decoration: none; font-weight: 600;">View Live Command Map</a></p>` : ""}
        </div>`
      })
    );
  }

  const { outcomes, historyOutcomes } = await settleDispatchTasks(tasks, suppressedHistoryOutcomes);

  const locationIds =
    historyOptions.locationIds ||
    dispatchPayload.affectedFacilityIds ||
    alertObj.affectedFacilityIds ||
    dataTokens.facilityIds ||
    [];
  const isEnterpriseWide = Boolean(
    historyOptions.isEnterpriseWide ||
      alertObj.isGlobal ||
      alertObj.isBasinWide ||
      alertObj.isDisturbance ||
      dataTokens.facilityIds === "all"
  );

  await finalizeDispatchHistory(
    env,
    {
      channelResults: historyOutcomes,
      alertId: dataTokens.alertId || alertObj.id || "",
      event: resolvedEvent,
      severity: dataTokens.severity || alertObj.severity || "Moderate",
      source: resolvedSource,
      dispatchType: resolvedDispatchType,
      locationIds,
      locationNames: historyOptions.locationNames || facNamesList,
      areaDesc: alertObj.areaDesc || historyOptions.areaDesc || "",
      isEnterpriseWide,
      scopeUid: historyOptions.scopeUid || null,
      batchCount: 1
    },
    historyOptions
  );
  return outcomes;
}

/**
 * Dispatches a batch of hazard alerts across all enabled channels.
 * Batches text messages into single reports or character-limit chunks (<= 3800 chars).
 * Delivers a single push notification and unified email digest.
 */
export async function dispatchBatchMultiChannel(env, config, alertItems, deepLinkUrl = "", historyOptions = {}) {
  if (!alertItems || alertItems.length === 0) return [];

  // Single alert delegation: use dispatchMultiChannel directly
  if (alertItems.length === 1) {
    const item = alertItems[0];
    const expTimestamp =
      item.alert?.expires && !Number.isNaN(new Date(item.alert.expires).getTime())
        ? Math.floor(new Date(item.alert.expires).getTime() / 1000)
        : 0;
    const tz = config?.timeZone || "America/New_York";
    const tw = item.timeWindow || (item.alert ? formatAbbreviatedTimeWindow(item.alert, tz) : "");
    const itemSource = resolveAlertSource(item.alert, item.alert?.source || item.alert?.sourceFeed);
    const itemFacNames = normalizeFacNames(item.facNames !== undefined ? item.facNames : historyOptions.locationNames);
    return await dispatchMultiChannel(
      env,
      config,
      {
        title: item.title,
        summaryText: item.summaryText,
        timeWindow: tw,
        alert: item.alert,
        affectedFacilityIds: item.affectedFacilityIds || [],
        facNames: itemFacNames,
        deepLinkUrl,
        dataTokens: {
          alertId: item.alert?.id || "batch-1",
          event: item.alert?.event || "Hazard Alert",
          source: itemSource,
          severity: item.alert?.severity || "Moderate",
          riskCode: item.alert?.riskCode || "",
          headline: item.alert?.headline || item.alert?.areaDesc || "",
          facilityIds: (item.affectedFacilityIds || []).join(","),
          facNames: itemFacNames.join(", "),
          dispatchType: item.dispatchType || "new",
          timeWindow: tw || "",
          expires: expTimestamp
        }
      },
      historyOptions
    );
  }

  const channels = config.channels || {};
  const tasks = [];
  const suppressedHistoryOutcomes = [];

  // 1. Evaluate tier + quiet-hours / snooze gating once per alert item
  const tz = config?.timeZone || "America/New_York";
  const nowTs = historyOptions?.now !== undefined ? historyOptions.now : Date.now();
  const itemGates = alertItems.map((item) => ({
    item,
    gate: resolveDispatchItemGate(item.alert || {}, item.dispatchType || "new", config, nowTs)
  }));
  const { isAllClearOnly } = classifyBatchAlertItems(alertItems);

  // 2. Google FCM Push Notification (Zero-Cost, 1 Subrequest)
  const serviceAccount = parseFirebaseServiceAccount(channels.push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT);

  let primaryItem = alertItems[0];
  const distinctEvents = Array.from(new Set(alertItems.map((i) => i.alert?.event || "Hazard"))).slice(0, 3);
  const allFacilityIds = Array.from(new Set(alertItems.flatMap((i) => i.affectedFacilityIds || [])));

  if (serviceAccount && channels.push?.enabled !== false) {
    let pushTitle = "";
    const distinctEventsAll = Array.from(new Set(alertItems.map((i) => i.alert?.event || "Hazard")));
    if (isAllClearOnly) {
      pushTitle =
        distinctEventsAll.length === 1
          ? `All-Clear: ${distinctEventsAll[0]}`
          : `All-Clear: ${distinctEventsAll.length} Hazards Ended`;
    } else if (distinctEventsAll.length === 1) {
      pushTitle = `${distinctEventsAll[0]}`;
    } else {
      pushTitle = `${distinctEventsAll.length} Active Hazards`;
    }

    const totalFacilities = allFacilityIds.length;
    const pushBody = isAllClearOnly
      ? `${distinctEvents.join(", ")} has officially ended for ${totalFacilities} facilities. Threat has subsided.`
      : `${alertItems.length} hazards active (${distinctEvents.join(", ")}${distinctEvents.length < alertItems.length ? "..." : ""}) affecting ${totalFacilities} facilities.`;

    const TIER_RANK = {
      off: 0,
      subtle: 1,
      standard: 2,
      urgent: 3,
      critical: 4,
      low: 1,
      medium: 2,
      high: 3,
      extreme: 4
    };
    let bestTierRes = { tierKey: "off", tierConfig: null };
    for (const { item, gate } of itemGates) {
      const res = gate.tierRes;
      if ((TIER_RANK[res.tierKey] || 0) > (TIER_RANK[bestTierRes.tierKey] || 0)) {
        bestTierRes = res;
        primaryItem = item;
      }
    }

    if (bestTierRes.tierKey !== "off") {
      const primarySource = resolveAlertSource(
        primaryItem?.alert,
        primaryItem?.alert?.source || primaryItem?.alert?.sourceFeed
      );
      const primaryFacNames = normalizeFacNames(
        primaryItem?.facNames !== undefined ? primaryItem.facNames : historyOptions.locationNames
      );
      const dataTokens = {
        alertId: primaryItem?.alert?.id || "",
        event: primaryItem?.alert?.event || distinctEvents[0] || "Hazard",
        source: primarySource,
        severity: primaryItem?.alert?.severity || "Moderate",
        headline: primaryItem?.alert?.headline || pushBody,
        expires: primaryItem?.alert?.expires || "",
        facilityIds: (primaryItem?.affectedFacilityIds || []).slice(0, 20).join(","),
        facNames: primaryFacNames.join(", "),
        riskCode: primaryItem?.alert?.riskCode || "",
        dispatchType: primaryItem?.dispatchType || (isAllClearOnly ? "all-clear" : "new"),
        tier: bestTierRes.tierKey,
        batchCount: String(alertItems.length),
        totalFacilities: String(totalFacilities),
        alertIds: alertItems
          .map((i) => i.alert?.id)
          .filter(Boolean)
          .slice(0, 10)
          .join(",")
      };

      tasks.push(
        withTimedOutcome(
          () =>
            createFcmDispatchTask(
              serviceAccount,
              channels.push,
              { title: pushTitle, body: pushBody },
              dataTokens,
              bestTierRes
            ),
          "fcm"
        )
      );
    } else {
      suppressedHistoryOutcomes.push(buildSuppressedFcmOutcome());
    }
  }

  // 3-5. Telegram Bot, WhatsApp Cloud API, Signal REST Gateway (Filtered per channel level + quiet hours/snooze)
  const filterItemsForChannel = (chKey) =>
    itemGates
      .filter(
        ({ gate }) =>
          gate.effectiveLevel !== "off" &&
          gate.externalAllowed &&
          isChannelAllowedForLevel(chKey, gate.effectiveLevel, config.userContacts)
      )
      .map(({ item }) => item);

  for (const { channel, send } of resolveEnabledChatDispatchers(env, channels)) {
    const allowedItems = filterItemsForChannel(channel);
    if (allowedItems.length === 0) continue;
    const channelChunks = buildTextChunks(allowedItems, deepLinkUrl, 3800, tz);
    if (channelChunks.length === 0) continue;
    tasks.push(createChatChunkDispatchTask(channel, send, channelChunks));
  }

  // 6. Pluggable Email Gateway (Single unified HTML digest for email-eligible batch items)
  const emailAllowedItems = channels.email?.enabled === true ? filterItemsForChannel("email") : [];
  if (emailAllowedItems.length > 0) {
    const emailChunks = buildTextChunks(emailAllowedItems, deepLinkUrl, 3800, tz);
    const { isAllClearOnly: emailAllClearOnly } = classifyBatchAlertItems(emailAllowedItems);
    let emailSubject = "";
    if (emailAllClearOnly) {
      emailSubject = `🟢 ALL-CLEAR HAZARD RESOLUTION REPORT (${emailAllowedItems.length} Resolved Alert${emailAllowedItems.length > 1 ? "s" : ""})`;
    } else {
      emailSubject = `🚨 ACTIVE HAZARDS REPORT (${emailAllowedItems.length} Active Hazard${emailAllowedItems.length > 1 ? "s" : ""})`;
    }

    const cardsHtml = emailAllowedItems
      .map((item) => {
        let bodyText = item.summaryText || "";
        const isAllClear = item.dispatchType === "all-clear";
        const tw = item.timeWindow || (item.alert ? formatAbbreviatedTimeWindow(item.alert, tz) : "");
        let timingHtml = "";
        if (tw && !isAllClear) {
          timingHtml = `<div style="font-size: 12px; font-weight: 700; color: #b91c1c; margin-bottom: 8px;">⏱️ ${escapeHtml(tw)}</div>`;
          if (bodyText.startsWith(`⏱️ ${tw}\n\n`)) {
            bodyText = bodyText.slice(`⏱️ ${tw}\n\n`.length);
          } else if (bodyText.startsWith(`⏱️ ${tw}`)) {
            bodyText = bodyText.slice(`⏱️ ${tw}`.length).trim();
          }
        }
        const borderColor = isAllClear ? "#16a34a" : "#dc2626";
        const bgColor = isAllClear ? "#f0fdf4" : "#fef2f2";
        const titleColor = isAllClear ? "#15803d" : "#991b1b";

        return `
      <div style="margin-bottom: 16px; padding: 12px 16px; border-left: 4px solid ${borderColor}; background: ${bgColor}; border-radius: 4px;">
        <h3 style="margin: 0 0 6px 0; color: ${titleColor}; font-size: 15px; font-weight: 700;">${escapeHtml(item.title)}</h3>
        ${timingHtml}
        <pre style="white-space: pre-wrap; font-family: inherit; font-size: 13px; line-height: 1.5; color: #1e293b; margin: 0;">${escapeHtml(bodyText)}</pre>
      </div>
    `;
      })
      .join("");

    const safeDeepLinkUrl = sanitizeHttpUrl(deepLinkUrl);
    const emailHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px;">
          <h2 style="color: #1e293b; margin: 0; font-size: 18px;">${escapeHtml(emailSubject)}</h2>
          <span style="font-size: 12px; color: #64748b; font-weight: 600;">${new Date().toUTCString()}</span>
        </div>
        ${cardsHtml}
        ${safeDeepLinkUrl ? `<div style="margin-top: 24px; text-align: center;"><a href="${escapeHtml(safeDeepLinkUrl)}" style="display: inline-block; background: #2563eb; color: #ffffff; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px;">View Live Command Map & Checklist</a></div>` : ""}
      </div>
    `;

    tasks.push(
      createEmailDispatchTask(env, config, {
        subject: emailSubject,
        text: emailChunks.join("\n\n---\n\n"),
        html: emailHtml
      })
    );
  }

  const { outcomes, historyOutcomes } = await settleDispatchTasks(tasks, suppressedHistoryOutcomes);

  const batchEventLabel =
    distinctEvents.length === 1
      ? distinctEvents[0]
      : `${primaryItem?.alert?.event || distinctEvents[0] || "Hazard"} (+${alertItems.length - 1} more)`;
  const isEnterpriseWide = Boolean(
    historyOptions.isEnterpriseWide ||
      alertItems.some((i) => i.alert?.isGlobal || i.alert?.isBasinWide || i.alert?.isDisturbance)
  );
  const batchDispatchType = isAllClearOnly ? "all-clear" : primaryItem?.dispatchType || "new";

  await finalizeDispatchHistory(
    env,
    {
      channelResults: historyOutcomes,
      alertId: primaryItem?.alert?.id || "",
      event: batchEventLabel,
      severity: primaryItem?.alert?.severity || "Moderate",
      source: resolveAlertSource(primaryItem?.alert, primaryItem?.alert?.source || primaryItem?.alert?.sourceFeed),
      dispatchType: batchDispatchType,
      locationIds: historyOptions.locationIds || allFacilityIds,
      locationNames: historyOptions.locationNames || [],
      areaDesc: primaryItem?.alert?.areaDesc || "",
      isEnterpriseWide,
      scopeUid: historyOptions.scopeUid || null,
      batchCount: alertItems.length
    },
    historyOptions
  );
  return outcomes;
}
