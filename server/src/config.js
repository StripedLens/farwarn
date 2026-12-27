// server/src/config.js
// Ponytail: Compact default configuration & catalog helpers.

import { normalizeHazardType } from "./engine/physics.js";
import { isNwsEventTypeDisabled } from "./feeds/nws.js";
import { AUTH_POLICY, FEED_DEFAULTS, KV_KEYS } from "./pipeline-metadata.js";
import { LEGACY_TIER_MAP, ACTIVE_URGENCY_LEVELS } from "./hazard-catalog.js";
import { isInQuietHours } from "./engine/time.js";
import { overlayFacilityZoneCodes } from "./zones.js";

export const DEFAULT_MOBILE_ALERT_PROFILE = {
  version: 2,
  tiers: {
    subtle: {
      label: "Subtle",
      color: "#64748B",
      mode: "silent",
      vibrate: "none",
      overrideSilent: false,
      overrideVolume: 0.0,
      bypassDnd: false,
      soundType: "none",
      soundId: "none",
      alarmTimeoutSec: 30
    },
    standard: {
      label: "Standard",
      color: "#EAB308",
      mode: "notification",
      vibrate: "once",
      overrideSilent: false,
      overrideVolume: 0.65,
      bypassDnd: false,
      soundType: "bundled",
      soundId: "double_ping",
      alarmTimeoutSec: 45
    },
    urgent: {
      label: "Urgent",
      color: "#EA580C",
      mode: "notification",
      vibrate: "once",
      overrideSilent: true,
      overrideVolume: 0.85,
      bypassDnd: true,
      soundType: "bundled",
      soundId: "urgent_triad",
      alarmTimeoutSec: 60
    },
    critical: {
      label: "Critical",
      color: "#EF4444",
      mode: "alarm",
      vibrate: "constant",
      overrideSilent: true,
      overrideVolume: 1.0,
      bypassDnd: true,
      soundType: "bundled",
      soundId: "eas_attention",
      alarmTimeoutSec: 60
    }
  },
  categoryDefaults: {
    nws_severe: "urgent",
    nws_tropical: "urgent",
    nws_flood: "urgent",
    nws_winter: "standard",
    nws_fire_wind: "standard",
    nws_marine_other: "subtle",
    spc: "subtle",
    wpc_ero: "subtle",
    usgs: "urgent",
    nifc: "urgent",
    nhc: "urgent",
    tsunami: "critical",
    airnow: "subtle",
    space: "subtle",
    ipaws: "critical",
    gdelt: "subtle"
  },
  eventOverrides: {
    "nws:Tornado Warning": "critical",
    "nws:Tornado Emergency": "critical",
    "nws:Flash Flood Emergency": "critical",
    "nws:Extreme Wind Warning": "critical",
    "nws:Tsunami Warning": "critical",
    "nws:Storm Surge Warning": "critical",
    "nws:Hurricane Warning": "critical",
    "nws:Severe Thunderstorm Warning": "urgent",
    "nws:Flash Flood Warning": "urgent",
    "nws:Tornado Watch": "urgent",
    "nws:Lake Wind Advisory": "subtle",
    "nws:Wind Advisory": "subtle",
    "spc:HIGH": "critical",
    "spc:MDT": "urgent"
  },
  stepDownFollowUps: false
};

const VALID_TIER_KEYS = new Set([
  "off",
  "subtle",
  "standard",
  "urgent",
  "critical",
  "low",
  "medium",
  "high",
  "extreme"
]);
const VALID_MODES = new Set(["notification", "alarm", "silent"]);
const VALID_VIBRATE = new Set(["none", "once", "constant"]);
const VALID_SOUND_TYPES = new Set(["bundled", "system", "custom", "none"]);

export function normalizeLevelKey(raw, fallback = "standard") {
  const k = String(raw || "")
    .toLowerCase()
    .trim();
  return LEGACY_TIER_MAP[k] || fallback;
}

export function sanitizeMobileAlertProfile(raw, fallback = DEFAULT_MOBILE_ALERT_PROFILE) {
  const base = fallback && typeof fallback === "object" ? fallback : DEFAULT_MOBILE_ALERT_PROFILE;
  const input = raw && typeof raw === "object" ? raw : {};
  const isV1Input =
    input.tiers &&
    !input.tiers.critical &&
    (input.tiers.extreme || input.tiers.high || input.tiers.medium || input.tiers.low);

  const v1Map = { critical: "extreme", urgent: "high", standard: "medium", subtle: "low" };
  const tiers = {};
  for (const key of ["subtle", "standard", "urgent", "critical"]) {
    const def = DEFAULT_MOBILE_ALERT_PROFILE.tiers[key];
    const legacyKey = v1Map[key];
    const fb = base.tiers?.[key] || base.tiers?.[legacyKey] || def;
    const src = (isV1Input ? input.tiers?.[legacyKey] : input.tiers?.[key]) || fb;
    const rawVol = Number(src.overrideVolume ?? fb.overrideVolume ?? def.overrideVolume);
    const rawTimeout = Number(src.alarmTimeoutSec ?? fb.alarmTimeoutSec ?? def.alarmTimeoutSec);
    tiers[key] = {
      label: String((isV1Input ? def.label : src.label || fb.label) || def.label).slice(0, 24),
      color: String(src.color || fb.color || def.color).slice(0, 16),
      mode: VALID_MODES.has(src.mode) ? src.mode : VALID_MODES.has(fb.mode) ? fb.mode : def.mode,
      vibrate: VALID_VIBRATE.has(src.vibrate) ? src.vibrate : VALID_VIBRATE.has(fb.vibrate) ? fb.vibrate : def.vibrate,
      overrideSilent: src.overrideSilent !== undefined ? Boolean(src.overrideSilent) : Boolean(fb.overrideSilent),
      overrideVolume: Number.isFinite(rawVol) ? Math.min(1, Math.max(0, rawVol)) : def.overrideVolume,
      bypassDnd: src.bypassDnd !== undefined ? Boolean(src.bypassDnd) : Boolean(fb.bypassDnd),
      soundType: VALID_SOUND_TYPES.has(src.soundType)
        ? src.soundType
        : VALID_SOUND_TYPES.has(fb.soundType)
          ? fb.soundType
          : def.soundType,
      soundId: String(src.soundId || fb.soundId || def.soundId).slice(0, 48),
      alarmTimeoutSec: Number.isFinite(rawTimeout)
        ? Math.min(300, Math.max(10, Math.round(rawTimeout)))
        : def.alarmTimeoutSec
    };
  }

  const categoryDefaults = {};
  for (const [k, v] of Object.entries({
    ...DEFAULT_MOBILE_ALERT_PROFILE.categoryDefaults,
    ...(base.categoryDefaults || {})
  })) {
    const rawKey = String(k).slice(0, 40);
    const normalizedKey = rawKey === "wpc" ? "wpc_ero" : rawKey;
    if (rawKey === "wpc" && Object.hasOwn(base.categoryDefaults || {}, "wpc_ero")) continue;
    categoryDefaults[normalizedKey] = normalizeLevelKey(v, "standard");
  }
  if (input.categoryDefaults && typeof input.categoryDefaults === "object") {
    const hasExplicitWpcEro = Object.hasOwn(input.categoryDefaults, "wpc_ero");
    for (const [k, v] of Object.entries(input.categoryDefaults)) {
      if (VALID_TIER_KEYS.has(String(v || "").toLowerCase())) {
        const rawKey = String(k).slice(0, 40);
        if (rawKey === "wpc" && hasExplicitWpcEro) continue;
        const normalizedKey = rawKey === "wpc" ? "wpc_ero" : rawKey;
        categoryDefaults[normalizedKey] = normalizeLevelKey(v, "standard");
      }
    }
  }

  const eventOverrides = {};
  const srcOverrides =
    input.eventOverrides !== undefined
      ? input.eventOverrides
      : base.eventOverrides || DEFAULT_MOBILE_ALERT_PROFILE.eventOverrides;
  if (srcOverrides && typeof srcOverrides === "object") {
    for (const [k, v] of Object.entries(srcOverrides)) {
      if (VALID_TIER_KEYS.has(String(v || "").toLowerCase())) {
        const rawKey = String(k).slice(0, 120);
        if (rawKey.startsWith("wpc:")) {
          const migratedKey = `wpc_ero:${rawKey.slice(4)}`;
          if (Object.hasOwn(srcOverrides, migratedKey)) continue;
          eventOverrides[migratedKey] = normalizeLevelKey(v, "standard");
        } else {
          eventOverrides[rawKey] = normalizeLevelKey(v, "standard");
        }
      }
    }
  }

  return {
    version: 2,
    tiers,
    categoryDefaults,
    eventOverrides,
    stepDownFollowUps: false
  };
}

export function classifyAlertMobileCategory(alert = {}) {
  const provider = getAlertProvider(alert);
  if (provider === "wpc") return "wpc_ero";
  if (provider !== "nws") return provider;
  const ev = String(alert.event || "").toLowerCase();
  if (
    ev.includes("tornado") ||
    ev.includes("severe thunderstorm") ||
    ev.includes("extreme wind") ||
    ev.includes("dust storm") ||
    ev.includes("special weather")
  )
    return "nws_severe";
  if (ev.includes("hurricane") || ev.includes("tropical") || ev.includes("storm surge") || ev.includes("typhoon"))
    return "nws_tropical";
  if (ev.includes("flood") || ev.includes("hydrologic")) return "nws_flood";
  if (
    ev.includes("winter") ||
    ev.includes("blizzard") ||
    ev.includes("ice storm") ||
    ev.includes("freeze") ||
    ev.includes("frost") ||
    ev.includes("snow") ||
    ev.includes("cold") ||
    ev.includes("avalanche")
  )
    return "nws_winter";
  if (
    ev.includes("fire") ||
    ev.includes("red flag") ||
    ev.includes("wind") ||
    ev.includes("heat") ||
    ev.includes("air quality") ||
    ev.includes("smoke")
  )
    return "nws_fire_wind";
  return "nws_marine_other";
}

/**
 * Normalizes classified NWS Tornado Warning variants (e.g. "Tornado Warning - Radar",
 * "Tornado Warning - Verified", "Tornado Warning - PDS", "Tornado Warning - Emergency")
 * back to their base "Tornado Warning" event key for fallback override/rule lookups.
 * Returns null when the event name does not carry a Tornado Warning classification suffix.
 */
export function resolveBaseNwsEventName(eventName) {
  const trimmed = String(eventName || "").trim();
  if (/^tornado warning\s*-\s*\S/i.test(trimmed)) {
    return "Tornado Warning";
  }
  return null;
}

export function resolveAlertMobileTier(
  alert = {},
  dispatchType = "new",
  profile = DEFAULT_MOBILE_ALERT_PROFILE,
  allClearConfig = null
) {
  const effective = profile && profile.tiers ? sanitizeMobileAlertProfile(profile) : DEFAULT_MOBILE_ALERT_PROFILE;
  const provider = getAlertProvider(alert);
  const overridePrefix = provider === "wpc" ? "wpc_ero" : provider;
  const eventName = String(alert.event || "").trim();
  const baseEventName = provider === "nws" ? resolveBaseNwsEventName(eventName) : null;
  const overrides = effective.eventOverrides || {};

  let tierKey = null;
  const candidates = [];
  if (overridePrefix && eventName) candidates.push(`${overridePrefix}:${eventName}`);
  if (overridePrefix && alert.riskCode) candidates.push(`${overridePrefix}:${String(alert.riskCode).toUpperCase()}`);
  if (provider && provider !== overridePrefix && eventName) candidates.push(`${provider}:${eventName}`);
  if (provider && provider !== overridePrefix && alert.riskCode) {
    candidates.push(`${provider}:${String(alert.riskCode).toUpperCase()}`);
  }
  if (eventName) candidates.push(eventName);
  if (baseEventName) {
    if (overridePrefix) candidates.push(`${overridePrefix}:${baseEventName}`);
    if (provider && provider !== overridePrefix) candidates.push(`${provider}:${baseEventName}`);
    candidates.push(baseEventName);
  }

  for (const key of candidates) {
    if (overrides[key] && VALID_TIER_KEYS.has(overrides[key])) {
      tierKey = normalizeLevelKey(overrides[key]);
      break;
    }
  }

  if (!tierKey) {
    const cat = classifyAlertMobileCategory(alert);
    const catTier = effective.categoryDefaults?.[cat];
    tierKey = catTier ? normalizeLevelKey(catTier) : "standard";
  }

  if (tierKey === "off") {
    return { tierKey: "off", tierConfig: null };
  }

  const dtype = String(dispatchType || "new").toLowerCase();
  if (dtype === "all_clear" || dtype === "all-clear" || dtype === "ended") {
    const ac =
      allClearConfig && typeof allClearConfig === "object"
        ? allClearConfig
        : { mode: "uniform", defaultLevel: "subtle", perLevel: {} };
    const mapped =
      ac.mode === "per_level" ? (ac.perLevel?.[tierKey] ?? ac.defaultLevel ?? "subtle") : (ac.defaultLevel ?? "subtle");
    tierKey = normalizeLevelKey(mapped, "subtle");
    if (tierKey === "off") {
      return { tierKey: "off", tierConfig: null };
    }
  }

  const tierConfig =
    effective.tiers?.[tierKey] ||
    DEFAULT_MOBILE_ALERT_PROFILE.tiers[tierKey] ||
    DEFAULT_MOBILE_ALERT_PROFILE.tiers.standard;
  return { tierKey, tierConfig };
}

/**
 * Shared snooze and quiet-hours gating helper used by both
 * resolveEffectiveNotificationDecision() (previews) and resolveDispatchItemGate() (live dispatch).
 *
 * Tracks quiet-hours suppression (`suppressedByQuietHours`) separately from push tier step-down
 * (`steppedDownByQuietHours`) so already-subtle alerts and all-clear notices still suppress
 * external channels during quiet hours unless explicitly listed in `quietHours.bypassLevels`.
 */
export function resolveQuietHoursAndSnoozeGate(initialLevel, options = {}) {
  const normalizedInitial = normalizeLevelKey(initialLevel, "off");
  if (normalizedInitial === "off") {
    return {
      effectiveLevel: "off",
      suppressedBySnooze: false,
      suppressedByQuietHours: false,
      steppedDownByQuietHours: false,
      inQuietHours: false,
      externalAllowed: false
    };
  }

  const { snooze = null, quietHours = null, timeZone = "America/New_York", now = Date.now() } = options;
  const nowMs = typeof now === "number" ? now : new Date(now).getTime();

  let effectiveLevel = normalizedInitial;
  let suppressedBySnooze = false;
  let suppressedByQuietHours = false;
  let steppedDownByQuietHours = false;
  let inQuiet = false;

  // 1. Snooze check
  const snoozeUntil = snooze?.untilIso ? new Date(snooze.untilIso).getTime() : 0;
  const snoozeActive = Number.isFinite(snoozeUntil) && Number.isFinite(nowMs) && snoozeUntil > nowMs;
  if (snoozeActive && !(effectiveLevel === "critical" && snooze?.criticalBypass !== false)) {
    suppressedBySnooze = true;
    effectiveLevel = "subtle";
  }

  // 2. Quiet Hours check with per-level bypassLevels (default: ["critical"])
  if (quietHours && typeof quietHours === "object" && quietHours.enabled !== false) {
    const bypassSet = new Set(
      Array.isArray(quietHours.bypassLevels)
        ? quietHours.bypassLevels.map((l) => normalizeLevelKey(l, "")).filter((l) => ACTIVE_URGENCY_LEVELS.includes(l))
        : ["critical"]
    );
    inQuiet = isInQuietHours(nowMs, { quietHours, timeZone: timeZone || "America/New_York" });
    if (inQuiet && !bypassSet.has(effectiveLevel)) {
      suppressedByQuietHours = true;
      if (effectiveLevel !== "subtle") {
        steppedDownByQuietHours = true;
        effectiveLevel = "subtle";
      }
    }
  }

  return {
    effectiveLevel,
    suppressedBySnooze,
    suppressedByQuietHours,
    steppedDownByQuietHours,
    inQuietHours: inQuiet,
    externalAllowed: !suppressedBySnooze && !suppressedByQuietHours
  };
}

/**
 * Single deterministic evaluator shared by the live dispatcher AND POST /api/me/alerts/check.
 * Evaluates feed state, thresholds, Off/disabledAlertTypes, Quiet Hours bypassLevels, Snooze,
 * uniform vs per-level All-Clear mapping, and Contact Methods per-level checkboxes.
 */
export function resolveEffectiveNotificationDecision(alert = {}, dispatchType = "new", ctx = {}) {
  const { userAlerts = {}, userContacts = {}, systemFeeds = {}, systemDispatchers = {}, now = Date.now() } = ctx;

  const provider = getAlertProvider(alert);
  const dtype = String(dispatchType || "new").toLowerCase();

  // 0. Map-only layers never alert
  if (provider === "rivers" || provider === "ndbc" || provider === "iem" || provider === "flights") {
    return {
      willNotify: false,
      effectiveLevel: "off",
      originalLevel: "off",
      steppedDownByQuietHours: false,
      channels: [],
      blockingReason: `${provider.toUpperCase()} is a map-only layer and never sends notifications.`,
      blockingRuleKey: `map_only:${provider}`,
      tierConfig: null
    };
  }

  // 1. Admin Feed Endpoints kill-switch
  if (systemFeeds?.feeds?.[provider]?.enabled === false) {
    return {
      willNotify: false,
      effectiveLevel: "off",
      originalLevel: "off",
      steppedDownByQuietHours: false,
      channels: [],
      blockingReason: `${provider.toUpperCase()} feed is disabled by your administrator.`,
      blockingRuleKey: `admin_feed:${provider}`,
      tierConfig: null
    };
  }

  // 2. User thresholds / disabledAlertTypes / feed toggle
  const mergedCheckConfig = {
    ...DEFAULT_CONFIG,
    ...userAlerts,
    feeds: { ...(userAlerts.feeds || {}) }
  };
  if (isAlertDisabledByConfig(alert, mergedCheckConfig, provider)) {
    return {
      willNotify: false,
      effectiveLevel: "off",
      originalLevel: "off",
      steppedDownByQuietHours: false,
      channels: [],
      blockingReason: `Suppressed by your ${provider.toUpperCase()} feed toggle, threshold, or muted event rule.`,
      blockingRuleKey: `threshold_or_disabled:${provider}:${alert.event || ""}`,
      tierConfig: null
    };
  }

  // 3. Extension / All-Clear lifecycle trigger check
  if (dtype === "extended" && !isNotificationTriggerAllowed(alert, "extended", mergedCheckConfig)) {
    return {
      willNotify: false,
      effectiveLevel: "off",
      originalLevel: "off",
      steppedDownByQuietHours: false,
      channels: [],
      blockingReason: `Extensions are turned off for ${alert.event || provider}.`,
      blockingRuleKey: `trigger:extended:${provider}:${alert.event || ""}`,
      tierConfig: null
    };
  }
  if (
    (dtype === "ended" || dtype === "all-clear" || dtype === "all_clear") &&
    !isNotificationTriggerAllowed(alert, "ended", mergedCheckConfig)
  ) {
    return {
      willNotify: false,
      effectiveLevel: "off",
      originalLevel: "off",
      steppedDownByQuietHours: false,
      channels: [],
      blockingReason: `All-Clear notices are turned off for ${alert.event || provider}.`,
      blockingRuleKey: `trigger:ended:${provider}:${alert.event || ""}`,
      tierConfig: null
    };
  }

  // 4. Resolve urgency level (4 levels + off, plus All-Clear uniform/per_level mapping)
  const profile = sanitizeMobileAlertProfile(userAlerts.mobileAlertProfile, DEFAULT_MOBILE_ALERT_PROFILE);
  const originalRes = resolveAlertMobileTier(alert, "new", profile, null);
  const resolved = resolveAlertMobileTier(alert, dtype, profile, userAlerts.allClear);

  if (resolved.tierKey === "off") {
    return {
      willNotify: false,
      effectiveLevel: "off",
      originalLevel: originalRes.tierKey,
      steppedDownByQuietHours: false,
      channels: [],
      blockingReason: `${alert.event || provider} is set to Off in your Alerts settings.`,
      blockingRuleKey: `level_off:${provider}:${alert.event || ""}`,
      tierConfig: null
    };
  }

  // 5-6. Shared Snooze + Quiet Hours gating
  const gate = resolveQuietHoursAndSnoozeGate(resolved.tierKey, {
    snooze: userAlerts.snooze,
    quietHours: userAlerts.quietHours || DEFAULT_CONFIG.quietHours,
    timeZone: userAlerts.timeZone || "America/New_York",
    now
  });
  const effectiveLevel = gate.effectiveLevel;

  // 7. Resolve active delivery channels (Connected App is ALWAYS ON for non-off alerts)
  const channels = ["push"];
  if (gate.externalAllowed) {
    for (const method of ["email", "telegram", "whatsapp", "signal"]) {
      const dispatcherEnabled = systemDispatchers?.[method]?.enabled !== false;
      const contact = userContacts?.[method];
      const hasDest = Boolean(contact?.destination && String(contact.destination).trim().length > 0);
      const levelChecked = Array.isArray(contact?.levels) && contact.levels.includes(effectiveLevel);
      if (dispatcherEnabled && contact?.enabled === true && hasDest && levelChecked) {
        channels.push(method);
      }
    }
  }

  const tierConfig = profile.tiers?.[effectiveLevel] || DEFAULT_MOBILE_ALERT_PROFILE.tiers[effectiveLevel];
  return {
    willNotify: true,
    effectiveLevel,
    originalLevel: originalRes.tierKey,
    steppedDownByQuietHours: gate.steppedDownByQuietHours,
    suppressedByQuietHours: gate.suppressedByQuietHours,
    suppressedBySnooze: gate.suppressedBySnooze,
    inQuietHours: gate.inQuietHours,
    channels,
    blockingReason: null,
    blockingRuleKey: null,
    tierConfig
  };
}

export const DEFAULT_CONFIG = {
  feeds: {
    nws: { enabled: true, intervalMinutes: 5 },
    usgs: { enabled: true, intervalMinutes: 5 },
    nhc: { enabled: true, intervalMinutes: 30 },
    nifc: { enabled: true, intervalMinutes: 120 },
    spc: { enabled: true, intervalMinutes: 360 },
    airnow: { enabled: true, intervalMinutes: 60, apiKey: "" },
    space: { enabled: true, intervalMinutes: 60 },
    ipaws: { enabled: true, intervalMinutes: 5 },
    wpc: { enabled: true, intervalMinutes: 180, minRiskLevel: 2 },
    tsunami: { enabled: true, intervalMinutes: 15 },
    gdelt: { enabled: true, intervalMinutes: 30, maxRadiusMiles: 10 },
    iem: { enabled: false, intervalMinutes: 360 }
  },
  nws: {
    contactEmail: "",
    bufferMiles: 2.0
  },
  facilities: {
    radiusMiles: 1.0
  },
  earthquakes: {
    minMagnitude: FEED_DEFAULTS.usgs.minMagnitude,
    maxRadiusMiles: FEED_DEFAULTS.usgs.configMaxRadiusMiles,
    bufferMiles: FEED_DEFAULTS.usgs.bufferMiles,
    global: {
      enabled: false,
      minMagnitude: FEED_DEFAULTS.usgs.globalMinMagnitude
    }
  },
  wildfires: {
    standardBufferMiles: 5.0,
    escalatedBufferMiles: 15.0
  },
  nhc: {
    trackAtlantic: true,
    trackEasternPacific: true,
    trackCentralPacific: true,
    filterThreatOnly: true,
    bufferMiles: FEED_DEFAULTS.nhc.bufferMiles,
    disturbances: {
      enabled: true,
      basins: {
        atlantic: true,
        easternPacific: true,
        centralPacific: true
      },
      horizon48h: {
        enabled: true,
        minProbability: 40,
        notifyOnIncrease: true,
        notifyOnDecrease: false
      },
      horizon7d: {
        enabled: true,
        minProbability: 40,
        notifyOnIncrease: true,
        notifyOnDecrease: false
      },
      deltaThreshold: 10,
      respectQuietHours: true,
      dailyReminder: {
        enabled: false,
        time: "09:00"
      }
    }
  },
  spc: {
    minRiskLevel: FEED_DEFAULTS.spc.minRiskLevel, // Slight Risk (Level 2) and above
    bufferMiles: FEED_DEFAULTS.spc.bufferMiles
  },
  wpc: {
    minRiskLevel: FEED_DEFAULTS.wpc.minRiskLevel, // Slight Risk (Level 2) and above
    bufferMiles: FEED_DEFAULTS.wpc.bufferMiles
  },
  tsunami: {
    enabled: true,
    bufferMiles: 50.0
  },
  gdelt: {
    enabled: true,
    intervalMinutes: 30,
    maxRadiusMiles: 10,
    timespanMinutes: 180,
    rssMaxAgeMinutes: 180,
    utilityKeywordsEnabled: true,
    localNewsRssEnabled: true,
    cityCountyMatchEnabled: true,
    keywords:
      "active shooter, lockdown, explosion, hazmat, chemical spill, evacuation order, bomb threat, train derailment"
  },
  airnow: {
    enabled: true,
    maxRadiusMiles: FEED_DEFAULTS.airnow.configMaxRadiusMiles
  },
  iem: {
    enabled: false,
    spaghettiEnabled: true
  },
  channels: {
    push: { enabled: true, topic: "alerts-all", serviceAccount: null },
    telegram: { enabled: false, botToken: "", chatId: "" },
    whatsapp: { enabled: false, phoneNumberId: "", recipientPhone: "" },
    signal: { enabled: false, apiUrl: "", senderNumber: "", recipientNumber: "", apiToken: "" },
    email: { enabled: false, provider: "ses", recipients: "", from: "" }
  },
  auth: {
    policy: AUTH_POLICY.defaultRegistrationPolicy, // "invite_only" | "domain_whitelist" | "open"
    allowedDomains: "" // comma-separated, e.g. "company.com,hospital.org"
  },
  ipaws: {
    enabled: true,
    includeOpenFema: true,
    bufferMiles: 2.0
  },
  displayRollup: true,
  quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
  snooze: { untilIso: null, criticalBypass: true },
  allClear: {
    mode: "uniform",
    defaultLevel: "subtle",
    perLevel: { critical: "subtle", urgent: "subtle", standard: "subtle", subtle: "subtle" }
  },
  repeatIntervalHours: -1,
  reminderWindow: { ...FEED_DEFAULTS.reminderWindow },
  notifyOnAlertEnded: true,
  disabledAlertTypes: {},
  notificationRules: {},
  mobileAlertProfile: DEFAULT_MOBILE_ALERT_PROFILE,
  feedStaleThresholdMinutes: 20,
  timeZone: "America/New_York"
};

export const DUAL_PATH_FEED_KEYS = Object.freeze(["ipaws", "wpc", "tsunami", "gdelt", "airnow"]);

/**
 * Pure helper that bi-directionally synchronizes dual-path feed toggles
 * (`feeds.<key>.enabled` <-> `<key>.enabled`) and `gdelt.intervalMinutes`
 * using `source` to determine precedence without mutating inputs.
 *
 * Precedence:
 * - Toggles: `source.feeds.<key>.enabled` wins over `source.<key>.enabled`.
 * - GDELT interval: `source.gdelt.intervalMinutes` wins over `source.feeds.gdelt.intervalMinutes`.
 */
export function syncFeedToggles(config, source = config) {
  if (!config || typeof config !== "object") return config;
  const src = source && typeof source === "object" ? source : {};
  const nextFeeds = { ...(config.feeds || {}) };
  const nextConfig = { ...config, feeds: nextFeeds };

  for (const key of DUAL_PATH_FEED_KEYS) {
    const feedEnabled = src.feeds?.[key]?.enabled;
    const topEnabled = src[key]?.enabled;
    if (feedEnabled !== undefined) {
      nextConfig[key] = { ...(nextConfig[key] || {}), enabled: feedEnabled };
      nextFeeds[key] = { ...(nextFeeds[key] || {}), enabled: feedEnabled };
    } else if (topEnabled !== undefined) {
      nextFeeds[key] = { ...(nextFeeds[key] || {}), enabled: topEnabled };
      nextConfig[key] = { ...(nextConfig[key] || {}), enabled: topEnabled };
    }
  }

  const topGdeltInterval = src.gdelt?.intervalMinutes;
  const feedGdeltInterval = src.feeds?.gdelt?.intervalMinutes;
  if (topGdeltInterval !== undefined) {
    const interval = Number(topGdeltInterval);
    nextFeeds.gdelt = { ...(nextFeeds.gdelt || {}), intervalMinutes: interval };
    nextConfig.gdelt = { ...(nextConfig.gdelt || {}), intervalMinutes: interval };
  } else if (feedGdeltInterval !== undefined) {
    const interval = Number(feedGdeltInterval);
    nextConfig.gdelt = { ...(nextConfig.gdelt || {}), intervalMinutes: interval };
    nextFeeds.gdelt = { ...(nextFeeds.gdelt || {}), intervalMinutes: interval };
  }

  return nextConfig;
}

export async function getConfig(storage) {
  const custom = await storage.get(KV_KEYS.SYSTEM_CONFIG, "json");
  if (!custom) return DEFAULT_CONFIG;

  const mergedFeeds = { ...DEFAULT_CONFIG.feeds, ...(custom.feeds || {}) };
  delete mergedFeeds.tides;

  const merged = {
    ...DEFAULT_CONFIG,
    ...custom,
    feeds: mergedFeeds,
    nws: { ...DEFAULT_CONFIG.nws, ...(custom.nws || {}) },
    facilities: { ...DEFAULT_CONFIG.facilities, ...(custom.facilities || {}) },
    earthquakes: {
      ...DEFAULT_CONFIG.earthquakes,
      ...(custom.earthquakes || {}),
      global: {
        ...DEFAULT_CONFIG.earthquakes.global,
        ...(custom.earthquakes?.global || {})
      }
    },
    wildfires: { ...DEFAULT_CONFIG.wildfires, ...(custom.wildfires || {}) },
    nhc: {
      ...DEFAULT_CONFIG.nhc,
      ...(custom.nhc || {}),
      disturbances: {
        ...DEFAULT_CONFIG.nhc.disturbances,
        ...(custom.nhc?.disturbances || {}),
        basins: {
          ...DEFAULT_CONFIG.nhc.disturbances.basins,
          ...(custom.nhc?.disturbances?.basins || {})
        },
        horizon48h: {
          ...DEFAULT_CONFIG.nhc.disturbances.horizon48h,
          ...(custom.nhc?.disturbances?.horizon48h || {})
        },
        horizon7d: {
          ...DEFAULT_CONFIG.nhc.disturbances.horizon7d,
          ...(custom.nhc?.disturbances?.horizon7d || {})
        },
        dailyReminder: {
          ...DEFAULT_CONFIG.nhc.disturbances.dailyReminder,
          ...(custom.nhc?.disturbances?.dailyReminder || {})
        }
      }
    },
    spc: { ...DEFAULT_CONFIG.spc, ...(custom.spc || {}) },
    wpc: { ...DEFAULT_CONFIG.wpc, ...(custom.wpc || {}) },
    tsunami: { ...DEFAULT_CONFIG.tsunami, ...(custom.tsunami || {}) },
    gdelt: { ...DEFAULT_CONFIG.gdelt, ...(custom.gdelt || {}) },
    ipaws: { ...DEFAULT_CONFIG.ipaws, ...(custom.ipaws || {}) },
    airnow: { ...DEFAULT_CONFIG.airnow, ...(custom.airnow || {}) },
    iem: { ...DEFAULT_CONFIG.iem, ...(custom.iem || {}) },
    channels: {
      ...DEFAULT_CONFIG.channels,
      ...(custom.channels || {}),
      telegram: { ...(DEFAULT_CONFIG.channels?.telegram || {}), ...(custom.channels?.telegram || {}) },
      whatsapp: { ...(DEFAULT_CONFIG.channels?.whatsapp || {}), ...(custom.channels?.whatsapp || {}) },
      signal: { ...(DEFAULT_CONFIG.channels?.signal || {}), ...(custom.channels?.signal || {}) },
      email: { ...(DEFAULT_CONFIG.channels?.email || {}), ...(custom.channels?.email || {}) }
    },
    reminderWindow: {
      ...DEFAULT_CONFIG.reminderWindow,
      ...(custom.reminderWindow || {})
    },
    auth: { ...DEFAULT_CONFIG.auth, ...(custom.auth || {}) }
  };

  delete merged.tides;
  return syncFeedToggles(merged, custom);
}

export async function getFacilities(storage) {
  const facs = await storage.get(KV_KEYS.FACILITY_REGISTRY, "json");
  return Array.isArray(facs) ? overlayFacilityZoneCodes(storage, facs) : [];
}

export async function getGroups(storage) {
  const groups = await storage.get(KV_KEYS.GROUPS, "json");
  return Array.isArray(groups) ? groups : [];
}

/**
 * Resolves the hazard feed provider key for an alert or event item.
 */
export function getAlertProvider(alert) {
  if (!alert) return "nws";
  const src = (alert.sourceFeed || alert.source || "").toLowerCase().trim();
  if (src === "ndbc_buoy" || src === "ndbc") return "ndbc";
  if (src === "tides" || src === "co-ops" || src === "noaa_coops") return "tides";
  if (src === "rivers" || src === "usgs_river" || (alert.id && String(alert.id).startsWith("usgs:gauge")))
    return "rivers";
  if (src === "usgs" || (alert.id && String(alert.id).startsWith("usgs:"))) {
    if (String(alert.id).startsWith("usgs:gauge")) return "rivers";
    return "usgs";
  }
  if (src === "nifc" || (alert.id && String(alert.id).startsWith("nifc:"))) return "nifc";
  if (src === "wpc" || src === "wpc_ero" || (alert.id && String(alert.id).startsWith("wpc:"))) return "wpc";
  if (src === "spc" || (alert.id && String(alert.id).startsWith("spc:"))) return "spc";
  if (src === "nhc" || (alert.id && String(alert.id).startsWith("nhc:"))) return "nhc";
  if (src === "airnow" || (alert.id && String(alert.id).startsWith("airnow:"))) return "airnow";
  if (
    src === "ipaws" ||
    src === "fema_ipaws" ||
    src === "openfema" ||
    (alert.id && (String(alert.id).startsWith("ipaws:") || String(alert.id).startsWith("fema:")))
  )
    return "ipaws";
  if (src === "gdelt" || (alert.id && String(alert.id).startsWith("gdelt:"))) return "gdelt";
  if (src === "tsunami" || src === "tsunami_gov" || (alert.id && String(alert.id).startsWith("tsunami:")))
    return "tsunami";
  if (src === "space" || src === "swpc" || (alert.id && String(alert.id).startsWith("swpc:"))) return "space";
  return "nws";
}

/**
 * Determines whether an alert/event is disabled by system settings:
 * 1. Endpoint master toggle disabled
 * 2. Provider stage / risk / magnitude / AQI threshold not met
 * 3. Sub-event / hazard event type disabled in disabledAlertTypes
 *
 * @param {object} alert - Hazard alert object
 * @param {object} config - System configuration object
 * @param {string} [explicitProvider] - Optional explicit provider key
 * @returns {boolean} True if alert should be completely suppressed (no new dispatches, updates, or reminders)
 */
export function isAlertDisabledByConfig(alert, config = {}, explicitProvider = null) {
  if (!alert) return true;
  const provider = (explicitProvider || getAlertProvider(alert)).toLowerCase().trim();

  // 0. Map-only browsable layers never generate or dispatch alerts
  if (provider === "rivers" || provider === "ndbc") return true;

  // 1. Endpoint master toggle check
  if (config.feeds?.[provider]?.enabled === false) return true;
  if (config[provider]?.enabled === false) return true;

  // 1b. Air Quality cross-feed master toggle & cross-feed type check:
  // If EPA AirNow AQI is disabled with the master toggle, suppress ALL air quality alerts across feeds
  // (both AirNow station sensor observations and NOAA NWS Air Quality Alert bulletins)
  const isAirQualityHazard =
    (alert.event || "").toLowerCase().includes("air quality") ||
    (alert.headline || "").toLowerCase().includes("air quality") ||
    normalizeHazardType(alert) === "air_quality";
  if (isAirQualityHazard) {
    if (config.feeds?.airnow?.enabled === false || config.airnow?.enabled === false) {
      return true;
    }
    const nwsDisabled = config.disabledAlertTypes?.nws;
    const airnowDisabled = config.disabledAlertTypes?.airnow;
    if (Array.isArray(nwsDisabled) && nwsDisabled.some((t) => String(t).toLowerCase().includes("air quality"))) {
      return true;
    }
    if (
      Array.isArray(airnowDisabled) &&
      airnowDisabled.some((t) => {
        const dt = String(t).toLowerCase();
        return dt.includes("air quality") || dt === "pm2.5" || dt === "pm10" || dt === "ozone";
      })
    ) {
      return true;
    }
  }

  // 1c. NHC Tropical & Oceanic Disturbance checks
  if (provider === "nhc") {
    if (alert.isDisturbance) {
      const distCfg = config.nhc?.disturbances || {};
      if (distCfg.enabled === false) return true;

      const basinCode = String(alert.basinCode || "").toLowerCase();
      const basinName = String(alert.basin || "").toLowerCase();
      const isAtlantic = basinCode === "at" || basinCode === "al" || basinName.includes("atlantic");
      const isEasternPacific = basinCode === "ep" || basinName.includes("eastern pacific");
      const isCentralPacific = basinCode === "cp" || basinName.includes("central pacific");

      const basins = distCfg.basins || {};
      if (isAtlantic && basins.atlantic === false) return true;
      if (isEasternPacific && basins.easternPacific === false) return true;
      if (isCentralPacific && basins.centralPacific === false) return true;

      const h48 = distCfg.horizon48h || {};
      const h7d = distCfg.horizon7d || {};

      const p48 =
        alert.genesisPercent48h !== undefined && alert.genesisPercent48h !== null
          ? Number(alert.genesisPercent48h)
          : alert.prob48h !== null && alert.prob48h !== undefined
            ? parseInt(String(alert.prob48h), 10)
            : null;
      const p7d =
        alert.genesisPercent7d !== undefined && alert.genesisPercent7d !== null
          ? Number(alert.genesisPercent7d)
          : alert.prob7d !== null && alert.prob7d !== undefined
            ? parseInt(String(alert.prob7d), 10)
            : null;

      const meets48h = h48.enabled !== false && p48 !== null && p48 >= Number(h48.minProbability ?? 40);
      const meets7d = h7d.enabled !== false && p7d !== null && p7d >= Number(h7d.minProbability ?? 40);

      // If neither enabled horizon meets its probability threshold, suppress alert
      if (!meets48h && !meets7d) return true;
    } else {
      const stormId = String(alert.stormId || alert.id || "").toUpperCase();
      const basin = String(alert.basin || "").toLowerCase();
      const isAtlantic = stormId.includes("AL") || stormId.includes("AT") || basin.includes("atlantic");
      const isEasternPacific = stormId.includes("EP") || basin.includes("eastern pacific");
      const isCentralPacific = stormId.includes("CP") || basin.includes("central pacific");
      if (isAtlantic && config.nhc?.trackAtlantic === false) return true;
      if (isEasternPacific && config.nhc?.trackEasternPacific === false) return true;
      if (isCentralPacific && config.nhc?.trackCentralPacific === false) return true;
    }
  }

  // 2. Threshold & stage checks
  if (provider === "spc") {
    const minLevel = Number(config.spc?.minRiskLevel ?? config.feeds?.spc?.minRiskLevel ?? 2);
    const alertLevel = Number(alert.riskLevel !== undefined ? alert.riskLevel : (alert.level ?? 0));
    if (alertLevel < minLevel) return true;
  } else if (provider === "wpc") {
    const minLevel = Number(config.wpc?.minRiskLevel ?? config.feeds?.wpc?.minRiskLevel ?? 2);
    const alertLevel = Number(alert.riskLevel !== undefined ? alert.riskLevel : (alert.level ?? 1));
    if (alertLevel < minLevel) return true;
  } else if (provider === "usgs") {
    const mag = Number(alert.magnitude !== undefined ? alert.magnitude : (alert.mag ?? 0));
    const hasImpactedFacilities = Array.isArray(alert.affectedFacilityIds) && alert.affectedFacilityIds.length > 0;
    const regMinMag = Number(config.earthquakes?.minMagnitude ?? config.feeds?.usgs?.minMagnitude ?? 2.8);
    const regPass = hasImpactedFacilities && (mag === 0 || mag >= regMinMag);

    const globalCfg = config.earthquakes?.global || {};
    const globalPass =
      alert.isGlobal && globalCfg.enabled !== false && (mag === 0 || mag >= Number(globalCfg.minMagnitude ?? 6.5));

    if (alert.isGlobal) {
      if (!globalPass && !regPass) return true;
    } else {
      if (!regPass) return true;
    }
  } else if (provider === "airnow") {
    const minAqi = Number(config.airnow?.minAqi ?? 101);
    const aqi = Number(alert.aqi !== undefined ? alert.aqi : 0);
    if (aqi > 0 && aqi < minAqi) return true;
  }

  // 3. Sub-event / alert type check (disabledAlertTypes)
  const disabledList = config.disabledAlertTypes?.[provider];
  if (Array.isArray(disabledList) && disabledList.length > 0) {
    if (provider === "nws") {
      const eventStr = alert.event || alert.name || alert.hazard || "";
      const spsCat = alert.spsCategory || alert.telemetry?.spsCategory || null;
      if (isNwsEventTypeDisabled(eventStr, spsCat, disabledList)) {
        return true;
      }
      // Special check for Tornado Emergency (which may appear in headline or damageThreat)
      if (disabledList.some((item) => String(item).toLowerCase().trim() === "tornado emergency")) {
        const headlineAndDesc = `${alert.headline || ""} ${alert.description || ""}`.toLowerCase();
        if (
          headlineAndDesc.includes("tornado emergency") ||
          String(alert.telemetry?.damageThreat || "").toUpperCase() === "CATASTROPHIC"
        ) {
          return true;
        }
      }
      return false;
    }

    const fullText = [
      alert.event || "",
      alert.name || "",
      alert.headline || "",
      alert.hazard || "",
      alert.description || "",
      alert.category || "",
      alert.pollutant || "",
      alert.stage || ""
    ]
      .join(" ")
      .toLowerCase();

    const isMatched = disabledList.some((item) => {
      const dt = String(item).toLowerCase().trim();
      if (!dt) return false;

      if (provider === "airnow") {
        if (dt === "ozone") return fullText.includes("ozone") || fullText.includes("o3");
        if (dt === "pm2.5") return fullText.includes("pm2.5") || fullText.includes("fine particulate");
        if (dt === "pm10") return fullText.includes("pm10") || fullText.includes("coarse particulate");
      }

      if (provider === "gdelt") {
        if (dt === "infrastructure hazard") {
          return (
            fullText.includes("infrastructure") ||
            fullText.includes("water") ||
            fullText.includes("power outage") ||
            fullText.includes("blackout") ||
            fullText.includes("gas leak") ||
            fullText.includes("hazmat") ||
            fullText.includes("chemical") ||
            fullText.includes("derailment")
          );
        }
        if (dt === "security incident") {
          return (
            fullText.includes("shooter") ||
            fullText.includes("lockdown") ||
            fullText.includes("bomb") ||
            fullText.includes("explosion") ||
            fullText.includes("evacuation") ||
            fullText.includes("security")
          );
        }
      }

      if (provider === "ipaws") {
        const eventUpper = String(alert.event || alert.name || "").toUpperCase();
        if (dt === "cem" && (eventUpper.includes("CIVIL EMERGENCY") || eventUpper.includes("CEM"))) return true;
        if (dt === "cdw" && (eventUpper.includes("CIVIL DANGER") || eventUpper.includes("CDW"))) return true;
        if (dt === "lew" && (eventUpper.includes("LAW ENFORCEMENT") || eventUpper.includes("LEW"))) return true;
        if (dt === "spw" && (eventUpper.includes("SHELTER IN PLACE") || eventUpper.includes("SPW"))) return true;
        if (dt === "evi" && (eventUpper.includes("EVACUATION") || eventUpper.includes("EVI"))) return true;
        if (dt === "hmw" && (eventUpper.includes("HAZARDOUS MATERIALS") || eventUpper.includes("HMW"))) return true;
        if (
          dt === "cae" &&
          (eventUpper.includes("CHILD ABDUCTION") || eventUpper.includes("AMBER") || eventUpper.includes("CAE"))
        )
          return true;
        if (dt === "blu" && (eventUpper.includes("BLUE ALERT") || eventUpper.includes("BLU"))) return true;
        if (
          dt === "toe" &&
          (eventUpper.includes("911") || eventUpper.includes("TELEPHONE OUTAGE") || eventUpper.includes("TOE"))
        )
          return true;
        if (dt === "lae" && (eventUpper.includes("LOCAL AREA EMERGENCY") || eventUpper.includes("LAE"))) return true;
        if (
          dt === "ean" &&
          (eventUpper.includes("EMERGENCY ACTION NOTIFICATION") ||
            eventUpper.includes("EAN") ||
            eventUpper.includes("EAS"))
        )
          return true;
        if (dt === "disaster declaration" && (eventUpper.includes("DISASTER") || eventUpper.includes("DECLARATION")))
          return true;
      }

      return fullText.includes(dt);
    });

    if (isMatched) return true;
  }

  return false;
}

/**
 * Checks if a specific notification lifecycle trigger (extended, ended)
 * is allowed for a given alert based on config.notificationRules and defaults.
 *
 * @param {Object} alert - Hazard alert object
 * @param {'extended' | 'ended'} trigger - Lifecycle action
 * @param {Object} config - System configuration
 * @returns {boolean} True if dispatch is allowed, false if suppressed
 */
export function isNotificationTriggerAllowed(alert, trigger, config = {}) {
  if (!alert) return false;
  const provider = (getAlertProvider(alert) || "nws").toLowerCase().trim();
  const eventName = alert.spsCategory ? `sps:${alert.spsCategory}` : alert.event || "";
  const ruleKey = `${provider}:${eventName}`;

  // Check explicit rule in config.notificationRules
  const rules = config.notificationRules || {};
  const rawEventKey = `${provider}:${alert.event || ""}`;
  const baseEventName = provider === "nws" && !alert.spsCategory ? resolveBaseNwsEventName(alert.event) : null;
  const candidateRuleKeys = [ruleKey];
  if (rawEventKey !== ruleKey) candidateRuleKeys.push(rawEventKey);
  if (baseEventName) candidateRuleKeys.push(`${provider}:${baseEventName}`);
  for (const key of candidateRuleKeys) {
    const specificRule = rules[key];
    if (specificRule && specificRule[trigger] !== undefined) {
      return Boolean(specificRule[trigger]);
    }
  }

  // Fallback defaults if not explicitly toggled
  const lowerEvt = (alert.event || "").toLowerCase();
  const isHighPriorityWarning =
    lowerEvt.includes("warning") ||
    lowerEvt.includes("watch") ||
    lowerEvt.includes("tornado") ||
    lowerEvt.includes("hurricane") ||
    lowerEvt.includes("flash flood") ||
    lowerEvt.includes("tsunami") ||
    lowerEvt.includes("evacuation");

  if (trigger === "extended") {
    // Official warnings default true for extensions; statements default false
    return isHighPriorityWarning;
  }

  if (trigger === "ended") {
    // Only high priority warnings default true for Ended/All-Clear; advisories/statements default false
    if (config.notifyOnAlertEnded === false) return false;
    return isHighPriorityWarning;
  }

  return true;
}

const FEED_KEYS = ["nws", "usgs", "nhc", "nifc", "spc", "airnow", "space", "ipaws", "wpc", "tsunami", "gdelt", "iem"];

/**
 * Applies admin-managed SYSTEM_FEEDS master toggles and upstream endpoint settings
 * onto a base ingestion or runtime config without mutating the input.
 */
export function applySystemFeedsToConfig(baseConfig = DEFAULT_CONFIG, systemFeeds = null) {
  const next = JSON.parse(JSON.stringify(baseConfig || DEFAULT_CONFIG));
  if (!systemFeeds || typeof systemFeeds !== "object") return next;

  next.feeds = next.feeds || {};
  if (systemFeeds.feeds && typeof systemFeeds.feeds === "object") {
    for (const key of FEED_KEYS) {
      if (systemFeeds.feeds[key]?.enabled !== undefined) {
        const masterEnabled = Boolean(systemFeeds.feeds[key].enabled);
        next.feeds[key] = { ...(next.feeds[key] || {}), enabled: masterEnabled };
        if (next[key] && typeof next[key] === "object" && next[key].enabled !== undefined) {
          next[key].enabled = masterEnabled;
        }
      }
    }
  }

  if (systemFeeds.nws?.contactEmail !== undefined) {
    next.nws = { ...(next.nws || {}), contactEmail: systemFeeds.nws.contactEmail || "" };
  }
  if (systemFeeds.airnow?.apiKey !== undefined) {
    next.feeds.airnow = { ...(next.feeds.airnow || {}), apiKey: systemFeeds.airnow.apiKey || "" };
  }
  if (systemFeeds.ipaws && typeof systemFeeds.ipaws === "object") {
    next.ipaws = {
      ...(next.ipaws || {}),
      ...(systemFeeds.ipaws.feedUrl !== undefined ? { feedUrl: systemFeeds.ipaws.feedUrl } : {}),
      ...(systemFeeds.ipaws.includeOpenFema !== undefined
        ? { includeOpenFema: systemFeeds.ipaws.includeOpenFema !== false }
        : {})
    };
  }
  if (systemFeeds.feedStaleThresholdMinutes !== undefined) {
    next.feedStaleThresholdMinutes = Number(systemFeeds.feedStaleThresholdMinutes ?? 20);
  }
  if (systemFeeds.auth && typeof systemFeeds.auth === "object") {
    next.auth = { ...(next.auth || {}), ...systemFeeds.auth };
  }

  return next;
}

/**
 * Computes a union ingestion config across all approved users so the cron worker
 * polls each upstream federal API once using the widest enabled thresholds,
 * while enforcing SYSTEM_FEEDS master toggles and upstream credentials/URLs.
 */
export function computeUnionIngestionConfig(systemConfig = DEFAULT_CONFIG, approvedUsers = [], options = {}) {
  const { systemFeeds = null, userAlertsByUid = null } = options && typeof options === "object" ? options : {};
  const baseWithFeeds = applySystemFeedsToConfig(systemConfig, systemFeeds);

  const getAlertsSlice = (u) => {
    if (!u) return null;
    if (userAlertsByUid instanceof Map && userAlertsByUid.has(u.uid)) {
      return userAlertsByUid.get(u.uid);
    }
    if (
      userAlertsByUid &&
      typeof userAlertsByUid === "object" &&
      !(userAlertsByUid instanceof Map) &&
      userAlertsByUid[u.uid]
    ) {
      return userAlertsByUid[u.uid];
    }
    return u.prefs || null;
  };

  const userSlices = (approvedUsers || [])
    .filter((u) => u && u.status === "approved")
    .map((u) => getAlertsSlice(u))
    .filter((slice) => slice && typeof slice === "object");

  if (userSlices.length === 0) return baseWithFeeds;

  const union = JSON.parse(JSON.stringify(baseWithFeeds));
  union.feeds = union.feeds || {};

  // Union of enabled feeds (fetch if admin master toggle is ON and at least one user wants it)
  for (const key of FEED_KEYS) {
    const masterDisabled = systemFeeds?.feeds?.[key]?.enabled === false;
    const anyEnabled =
      !masterDisabled &&
      userSlices.some((p) => {
        return p.feeds?.[key]?.enabled !== false && p[key]?.enabled !== false;
      });
    union.feeds[key] = { ...(union.feeds[key] || {}), enabled: anyEnabled };
    if (union[key] && typeof union[key] === "object" && union[key].enabled !== undefined) {
      union[key].enabled = anyEnabled;
    }
  }

  // Widest numeric thresholds so per-user filtering can narrow down locally
  const numMin = (vals, def) => (vals.length > 0 ? Math.min(...vals) : def);
  const numMax = (vals, def) => (vals.length > 0 ? Math.max(...vals) : def);

  const regMags = userSlices.map((p) => Number(p.earthquakes?.minMagnitude ?? 2.8)).filter((n) => !Number.isNaN(n));
  const eqRads = userSlices.map((p) => Number(p.earthquakes?.maxRadiusMiles ?? 300)).filter((n) => !Number.isNaN(n));
  const globalUsers = userSlices.filter((p) => p.earthquakes?.global?.enabled === true);
  const globalMags = globalUsers
    .map((p) => Number(p.earthquakes?.global?.minMagnitude ?? 6.5))
    .filter((n) => !Number.isNaN(n));

  union.earthquakes = {
    ...(union.earthquakes || {}),
    minMagnitude: numMin(regMags, 2.8),
    maxRadiusMiles: numMax(eqRads, 300),
    global: {
      enabled: globalUsers.length > 0,
      minMagnitude: numMin(globalMags, 6.5)
    }
  };

  union.spc = {
    ...(union.spc || {}),
    minRiskLevel: numMin(
      userSlices.map((p) => Number(p.spc?.minRiskLevel ?? 2)).filter((n) => !Number.isNaN(n)),
      2
    ),
    bufferMiles: numMax(
      userSlices.map((p) => Number(p.spc?.bufferMiles ?? 5.0)).filter((n) => !Number.isNaN(n)),
      5.0
    )
  };
  union.wpc = {
    ...(union.wpc || {}),
    minRiskLevel: numMin(
      userSlices.map((p) => Number(p.wpc?.minRiskLevel ?? 2)).filter((n) => !Number.isNaN(n)),
      2
    ),
    bufferMiles: numMax(
      userSlices.map((p) => Number(p.wpc?.bufferMiles ?? 5.0)).filter((n) => !Number.isNaN(n)),
      5.0
    )
  };
  union.wildfires = {
    ...(union.wildfires || {}),
    standardBufferMiles: numMax(
      userSlices.map((p) => Number(p.wildfires?.standardBufferMiles ?? 5.0)).filter((n) => !Number.isNaN(n)),
      5.0
    ),
    escalatedBufferMiles: numMax(
      userSlices.map((p) => Number(p.wildfires?.escalatedBufferMiles ?? 15.0)).filter((n) => !Number.isNaN(n)),
      15.0
    )
  };
  union.nws = {
    ...(union.nws || {}),
    contactEmail: baseWithFeeds.nws?.contactEmail || "",
    bufferMiles: numMax(
      userSlices.map((p) => Number(p.nws?.bufferMiles ?? 2.0)).filter((n) => !Number.isNaN(n)),
      2.0
    )
  };
  union.airnow = {
    ...(union.airnow || {}),
    maxRadiusMiles: numMax(
      userSlices.map((p) => Number(p.airnow?.maxRadiusMiles ?? 25.0)).filter((n) => !Number.isNaN(n)),
      25.0
    ),
    minAqi: numMin(
      userSlices.map((p) => Number(p.airnow?.minAqi ?? 101)).filter((n) => !Number.isNaN(n)),
      101
    )
  };

  // Merge NHC basins & disturbances permissively
  const anyDistEnabled = userSlices.some((p) => p.nhc?.disturbances?.enabled !== false);
  union.nhc = {
    ...(union.nhc || {}),
    trackAtlantic: userSlices.some((p) => p.nhc?.trackAtlantic !== false),
    trackEasternPacific: userSlices.some((p) => p.nhc?.trackEasternPacific !== false),
    trackCentralPacific: userSlices.some((p) => p.nhc?.trackCentralPacific !== false),
    filterThreatOnly: userSlices.every((p) => p.nhc?.filterThreatOnly !== false),
    bufferMiles: numMax(
      userSlices.map((p) => Number(p.nhc?.bufferMiles ?? 25.0)).filter((n) => !Number.isNaN(n)),
      25.0
    ),
    disturbances: {
      ...(union.nhc?.disturbances || {}),
      enabled: anyDistEnabled,
      basins: {
        atlantic: userSlices.some((p) => p.nhc?.disturbances?.basins?.atlantic !== false),
        easternPacific: userSlices.some((p) => p.nhc?.disturbances?.basins?.easternPacific !== false),
        centralPacific: userSlices.some((p) => p.nhc?.disturbances?.basins?.centralPacific !== false)
      },
      horizon48h: {
        enabled: userSlices.some((p) => p.nhc?.disturbances?.horizon48h?.enabled !== false),
        minProbability: numMin(
          userSlices.map((p) => Number(p.nhc?.disturbances?.horizon48h?.minProbability ?? 40)),
          40
        )
      },
      horizon7d: {
        enabled: userSlices.some((p) => p.nhc?.disturbances?.horizon7d?.enabled !== false),
        minProbability: numMin(
          userSlices.map((p) => Number(p.nhc?.disturbances?.horizon7d?.minProbability ?? 40)),
          40
        )
      }
    }
  };

  // Merge GDELT keywords across users
  const gdeltKeywordsSet = new Set();
  for (const p of userSlices) {
    const kw = p.gdelt?.keywords;
    if (Array.isArray(kw)) {
      for (const item of kw) {
        if (typeof item === "string" && item.trim()) gdeltKeywordsSet.add(item.trim());
        else if (item && typeof item === "object" && item.enabled !== false && item.keyword)
          gdeltKeywordsSet.add(item.keyword.trim());
      }
    } else if (typeof kw === "string") {
      for (const s of kw.split(",")) if (s.trim()) gdeltKeywordsSet.add(s.trim());
    }
  }
  union.gdelt = {
    ...(union.gdelt || {}),
    maxRadiusMiles: numMax(
      userSlices.map((p) => Number(p.gdelt?.maxRadiusMiles ?? 10)).filter((n) => !Number.isNaN(n)),
      10
    ),
    utilityKeywordsEnabled: userSlices.some((p) => p.gdelt?.utilityKeywordsEnabled !== false),
    localNewsRssEnabled: userSlices.some((p) => p.gdelt?.localNewsRssEnabled !== false),
    cityCountyMatchEnabled: userSlices.some((p) => p.gdelt?.cityCountyMatchEnabled !== false),
    ...(gdeltKeywordsSet.size > 0 ? { keywords: Array.from(gdeltKeywordsSet) } : {})
  };

  union.ipaws = {
    ...(union.ipaws || {}),
    includeOpenFema:
      systemFeeds?.ipaws?.includeOpenFema !== false && userSlices.some((p) => p.ipaws?.includeOpenFema !== false),
    bufferMiles: numMax(
      userSlices.map((p) => Number(p.ipaws?.bufferMiles ?? 2.0)).filter((n) => !Number.isNaN(n)),
      2.0
    )
  };

  // Clear per-user disabledAlertTypes on union so ingestion fetches everything needed
  union.disabledAlertTypes = {};
  return union;
}

/**
 * Returns true if the user has admin privileges (single-tenant mode, sysadmin,
 * system_admin uid, or role === "admin").
 */
export function isAdminUser(user = null, isSingleTenant = false) {
  if (isSingleTenant) return true;
  if (!user || typeof user !== "object") return false;
  return (
    Boolean(user.isSysAdmin) ||
    user.uid === "system_admin" ||
    String(user.role || "")
      .toLowerCase()
      .trim() === "admin"
  );
}

/**
 * Builds an isolated per-user effective config merging personal prefs over global Admin keys/transports.
 */
export function buildUserEffectiveConfig(systemConfig = DEFAULT_CONFIG, user = null, options = {}) {
  const userAlerts = options?.userAlerts || user?.userAlerts || null;
  const userContacts = options?.userContacts || user?.userContacts || null;
  if (userAlerts || userContacts || options?.systemFeeds || options?.systemDispatchers || options?.adaptedChannels) {
    return buildFourSliceScopeConfig({
      systemConfig,
      systemFeeds: options?.systemFeeds || systemConfig.systemFeeds || null,
      systemDispatchers: options?.systemDispatchers || systemConfig.systemDispatchers || null,
      adaptedChannels: options?.adaptedChannels || systemConfig.channels || null,
      userAlerts: userAlerts || user?.prefs || null,
      userContacts,
      user,
      isSingleTenant: Boolean(options?.isSingleTenant || !user || user.uid === "system_admin")
    });
  }
  if (!user || !user.prefs) return systemConfig;
  const p = user.prefs;
  const sysCh = systemConfig.channels || {};
  const userCh = p.channels || {};

  const mergedFeeds = {};
  for (const key of FEED_KEYS) {
    mergedFeeds[key] = {
      ...(systemConfig.feeds?.[key] || {}),
      ...(p.feeds?.[key] || {}),
      enabled:
        p.feeds?.[key]?.enabled !== undefined ? p.feeds[key].enabled : systemConfig.feeds?.[key]?.enabled !== false
    };
  }
  // Always keep Admin-only API key on airnow
  if (systemConfig.feeds?.airnow?.apiKey) {
    mergedFeeds.airnow.apiKey = systemConfig.feeds.airnow.apiKey;
  }

  const isAdmin = isAdminUser(user);
  const pinnedPushTopic = user.uid ? `alerts-user-${user.uid}` : "";
  const rawPinnedEmail = String(user.email || "").trim();
  const pinnedEmailRecipients = rawPinnedEmail.includes(",") ? "" : rawPinnedEmail;

  return {
    ...systemConfig,
    feeds: mergedFeeds,
    nws: {
      contactEmail: systemConfig.nws?.contactEmail || "",
      bufferMiles: Number(p.nws?.bufferMiles ?? systemConfig.nws?.bufferMiles ?? 2.0)
    },
    facilities: {
      radiusMiles: Number(p.facilities?.radiusMiles ?? systemConfig.facilities?.radiusMiles ?? 1.0)
    },
    earthquakes: {
      ...DEFAULT_CONFIG.earthquakes,
      ...(p.earthquakes || {}),
      global: {
        ...DEFAULT_CONFIG.earthquakes.global,
        ...(p.earthquakes?.global || {})
      }
    },
    wildfires: { ...DEFAULT_CONFIG.wildfires, ...(p.wildfires || {}) },
    nhc: {
      ...DEFAULT_CONFIG.nhc,
      ...(p.nhc || {}),
      disturbances: {
        ...DEFAULT_CONFIG.nhc.disturbances,
        ...(p.nhc?.disturbances || {}),
        basins: { ...DEFAULT_CONFIG.nhc.disturbances.basins, ...(p.nhc?.disturbances?.basins || {}) },
        horizon48h: { ...DEFAULT_CONFIG.nhc.disturbances.horizon48h, ...(p.nhc?.disturbances?.horizon48h || {}) },
        horizon7d: { ...DEFAULT_CONFIG.nhc.disturbances.horizon7d, ...(p.nhc?.disturbances?.horizon7d || {}) },
        dailyReminder: {
          ...DEFAULT_CONFIG.nhc.disturbances.dailyReminder,
          ...(p.nhc?.disturbances?.dailyReminder || {})
        }
      }
    },
    spc: { ...DEFAULT_CONFIG.spc, ...(p.spc || {}) },
    wpc: { ...DEFAULT_CONFIG.wpc, ...(p.wpc || {}) },
    tsunami: { ...DEFAULT_CONFIG.tsunami, ...(p.tsunami || {}) },
    gdelt: { ...DEFAULT_CONFIG.gdelt, ...(p.gdelt || {}), enabled: mergedFeeds.gdelt.enabled },
    airnow: { ...DEFAULT_CONFIG.airnow, ...(p.airnow || {}), enabled: mergedFeeds.airnow.enabled },
    ipaws: {
      ...DEFAULT_CONFIG.ipaws,
      ...(p.ipaws || {}),
      feedUrl: systemConfig.ipaws?.feedUrl,
      enabled: mergedFeeds.ipaws.enabled
    },
    repeatIntervalHours: Number(p.repeatIntervalHours ?? systemConfig.repeatIntervalHours ?? 4),
    reminderWindow: { ...DEFAULT_CONFIG.reminderWindow, ...(p.reminderWindow || {}) },
    notifyOnAlertEnded:
      p.notifyOnAlertEnded !== undefined ? p.notifyOnAlertEnded : systemConfig.notifyOnAlertEnded !== false,
    timeZone: p.timeZone || systemConfig.timeZone || "America/New_York",
    quietHours: p.quietHours || systemConfig.quietHours || DEFAULT_CONFIG.quietHours,
    snooze: p.snooze || systemConfig.snooze || DEFAULT_CONFIG.snooze,
    allClear: p.allClear || systemConfig.allClear || DEFAULT_CONFIG.allClear,
    disabledAlertTypes: p.disabledAlertTypes || {},
    notificationRules: p.notificationRules || {},
    mobileAlertProfile: sanitizeMobileAlertProfile(
      p.mobileAlertProfile,
      systemConfig.mobileAlertProfile || DEFAULT_MOBILE_ALERT_PROFILE
    ),
    ...(user.userContacts ? { userContacts: user.userContacts } : {}),
    channels: {
      push: {
        ...(sysCh.push || {}),
        enabled: userCh.push?.enabled !== undefined ? userCh.push.enabled : sysCh.push?.enabled !== false,
        topic: isAdmin
          ? userCh.push?.topic || (user.uid ? `alerts-user-${user.uid}` : sysCh.push?.topic || "alerts-all")
          : pinnedPushTopic,
        devices: Array.isArray(userCh.push?.devices) ? userCh.push.devices : []
      },
      email: {
        ...(sysCh.email || {}),
        enabled: userCh.email?.enabled !== undefined ? Boolean(userCh.email.enabled) : false,
        recipients: isAdmin
          ? userCh.email?.recipients !== undefined
            ? userCh.email.recipients
            : pinnedEmailRecipients
          : pinnedEmailRecipients,
        ...(isAdmin ? {} : { allowEnvRecipientsFallback: false })
      },
      telegram: {
        ...(sysCh.telegram || {}),
        enabled: userCh.telegram?.enabled !== undefined ? Boolean(userCh.telegram.enabled) : false,
        chatId: userCh.telegram?.chatId !== undefined ? userCh.telegram.chatId : "",
        ...(isAdmin ? {} : { allowEnvRecipientFallback: false })
      },
      whatsapp: {
        ...(sysCh.whatsapp || {}),
        enabled: userCh.whatsapp?.enabled !== undefined ? Boolean(userCh.whatsapp.enabled) : false,
        recipientPhone: userCh.whatsapp?.recipientPhone !== undefined ? userCh.whatsapp.recipientPhone : ""
      },
      signal: {
        ...(sysCh.signal || {}),
        enabled: userCh.signal?.enabled !== undefined ? Boolean(userCh.signal.enabled) : false,
        recipientNumber: userCh.signal?.recipientNumber !== undefined ? userCh.signal.recipientNumber : "",
        ...(isAdmin ? {} : { allowEnvRecipientFallback: false })
      }
    }
  };
}

/**
 * Builds an isolated runtime scope config from the 4 KV slices
 * (SYSTEM_FEEDS, SYSTEM_DISPATCHERS, USER_ALERTS, USER_CONTACTS)
 * for both single-tenant (`system_admin`) and multi-tenant users.
 */
export function buildFourSliceScopeConfig({
  systemConfig = DEFAULT_CONFIG,
  systemFeeds = null,
  systemDispatchers = null,
  adaptedChannels = null,
  userAlerts = null,
  userContacts = null,
  user = null,
  isSingleTenant = false
} = {}) {
  const baseWithFeeds = applySystemFeedsToConfig(systemConfig, systemFeeds);
  const alerts = userAlerts && typeof userAlerts === "object" ? userAlerts : baseWithFeeds;
  const contacts = userContacts && typeof userContacts === "object" ? userContacts : null;
  const runtimeCh = adaptedChannels || baseWithFeeds.channels || {};

  const mergedFeeds = {};
  for (const key of FEED_KEYS) {
    const masterDisabled = systemFeeds?.feeds?.[key]?.enabled === false;
    const userEnabled =
      alerts.feeds?.[key]?.enabled !== undefined
        ? Boolean(alerts.feeds[key].enabled)
        : baseWithFeeds.feeds?.[key]?.enabled !== false;
    mergedFeeds[key] = {
      ...(baseWithFeeds.feeds?.[key] || {}),
      ...(alerts.feeds?.[key] || {}),
      enabled: !masterDisabled && userEnabled
    };
  }
  if (baseWithFeeds.feeds?.airnow?.apiKey) {
    mergedFeeds.airnow.apiKey = baseWithFeeds.feeds.airnow.apiKey;
  }

  const isAdmin = isAdminUser(user, isSingleTenant);
  const pinnedPushTopic = user?.uid ? `alerts-user-${user.uid}` : runtimeCh.push?.topic || "alerts-all";
  const rawPinnedEmail = String(user?.email || "").trim();
  const pinnedEmailRecipients = rawPinnedEmail.includes(",") ? "" : rawPinnedEmail;
  const legacyUserCh = user?.prefs?.channels || {};
  const fallbackDevices = isSingleTenant
    ? Array.isArray(systemConfig.channels?.push?.devices)
      ? systemConfig.channels.push.devices
      : []
    : Array.isArray(legacyUserCh.push?.devices)
      ? legacyUserCh.push.devices
      : [];
  const effectiveDevices =
    Array.isArray(contacts?.devices) && contacts.devices.length > 0 ? contacts.devices : fallbackDevices;

  const emailDest = isAdmin
    ? contacts?.email?.destination !== undefined
      ? contacts.email.destination
      : isSingleTenant
        ? systemConfig.channels?.email?.recipients || ""
        : legacyUserCh.email?.recipients || user?.email || ""
    : pinnedEmailRecipients;
  const tgDest =
    contacts?.telegram?.destination !== undefined
      ? contacts.telegram.destination
      : isSingleTenant
        ? systemConfig.channels?.telegram?.chatId || ""
        : legacyUserCh.telegram?.chatId || "";
  const waDest =
    contacts?.whatsapp?.destination !== undefined
      ? contacts.whatsapp.destination
      : isSingleTenant
        ? systemConfig.channels?.whatsapp?.recipientPhone || ""
        : legacyUserCh.whatsapp?.recipientPhone || "";
  const sigDest =
    contacts?.signal?.destination !== undefined
      ? contacts.signal.destination
      : isSingleTenant
        ? systemConfig.channels?.signal?.recipientNumber || ""
        : legacyUserCh.signal?.recipientNumber || "";

  const pushEnabled = isSingleTenant
    ? systemConfig.channels?.push?.enabled !== false
    : legacyUserCh.push?.enabled !== undefined
      ? Boolean(legacyUserCh.push.enabled)
      : runtimeCh.push?.enabled !== false;

  const emailDispatcherEnabled =
    systemDispatchers?.email?.enabled !== undefined
      ? Boolean(systemDispatchers.email.enabled)
      : Boolean(runtimeCh.email?.enabled);
  const tgDispatcherEnabled =
    systemDispatchers?.telegram?.enabled !== undefined
      ? Boolean(systemDispatchers.telegram.enabled)
      : Boolean(runtimeCh.telegram?.enabled);
  const waDispatcherEnabled =
    systemDispatchers?.whatsapp?.enabled !== undefined
      ? Boolean(systemDispatchers.whatsapp.enabled)
      : Boolean(runtimeCh.whatsapp?.enabled);
  const sigDispatcherEnabled =
    systemDispatchers?.signal?.enabled !== undefined
      ? Boolean(systemDispatchers.signal.enabled)
      : Boolean(runtimeCh.signal?.enabled);

  return {
    ...baseWithFeeds,
    feeds: mergedFeeds,
    nws: {
      contactEmail: baseWithFeeds.nws?.contactEmail || "",
      bufferMiles: Number(alerts.nws?.bufferMiles ?? baseWithFeeds.nws?.bufferMiles ?? 2.0)
    },
    facilities: {
      radiusMiles: Number(alerts.facilities?.radiusMiles ?? baseWithFeeds.facilities?.radiusMiles ?? 1.0)
    },
    earthquakes: {
      ...DEFAULT_CONFIG.earthquakes,
      ...(alerts.earthquakes || {}),
      global: {
        ...DEFAULT_CONFIG.earthquakes.global,
        ...(alerts.earthquakes?.global || {})
      }
    },
    wildfires: { ...DEFAULT_CONFIG.wildfires, ...(alerts.wildfires || {}) },
    nhc: {
      ...DEFAULT_CONFIG.nhc,
      ...(alerts.nhc || {}),
      disturbances: {
        ...DEFAULT_CONFIG.nhc.disturbances,
        ...(alerts.nhc?.disturbances || {}),
        basins: { ...DEFAULT_CONFIG.nhc.disturbances.basins, ...(alerts.nhc?.disturbances?.basins || {}) },
        horizon48h: { ...DEFAULT_CONFIG.nhc.disturbances.horizon48h, ...(alerts.nhc?.disturbances?.horizon48h || {}) },
        horizon7d: { ...DEFAULT_CONFIG.nhc.disturbances.horizon7d, ...(alerts.nhc?.disturbances?.horizon7d || {}) },
        dailyReminder: {
          ...DEFAULT_CONFIG.nhc.disturbances.dailyReminder,
          ...(alerts.nhc?.disturbances?.dailyReminder || {})
        }
      }
    },
    spc: { ...DEFAULT_CONFIG.spc, ...(alerts.spc || {}) },
    wpc: { ...DEFAULT_CONFIG.wpc, ...(alerts.wpc || {}) },
    tsunami: { ...DEFAULT_CONFIG.tsunami, ...(alerts.tsunami || {}) },
    gdelt: { ...DEFAULT_CONFIG.gdelt, ...(alerts.gdelt || {}), enabled: mergedFeeds.gdelt.enabled },
    airnow: { ...DEFAULT_CONFIG.airnow, ...(alerts.airnow || {}), enabled: mergedFeeds.airnow.enabled },
    ipaws: {
      ...DEFAULT_CONFIG.ipaws,
      ...(alerts.ipaws || {}),
      feedUrl: baseWithFeeds.ipaws?.feedUrl,
      includeOpenFema: baseWithFeeds.ipaws?.includeOpenFema !== false && alerts.ipaws?.includeOpenFema !== false,
      enabled: mergedFeeds.ipaws.enabled
    },
    displayRollup: alerts.displayRollup !== undefined ? Boolean(alerts.displayRollup) : baseWithFeeds.displayRollup,
    silencedGroupIds: Array.isArray(alerts.silencedGroupIds) ? alerts.silencedGroupIds : [],
    enabledExternalGroupIds: Array.isArray(alerts.enabledExternalGroupIds) ? alerts.enabledExternalGroupIds : [],
    placeOverrides: alerts.placeOverrides || {},
    repeatIntervalHours: Number(alerts.repeatIntervalHours ?? baseWithFeeds.repeatIntervalHours ?? 4),
    reminderWindow: { ...DEFAULT_CONFIG.reminderWindow, ...(alerts.reminderWindow || {}) },
    notifyOnAlertEnded:
      alerts.notifyOnAlertEnded !== undefined ? alerts.notifyOnAlertEnded : baseWithFeeds.notifyOnAlertEnded !== false,
    timeZone: alerts.timeZone || baseWithFeeds.timeZone || "America/New_York",
    quietHours: alerts.quietHours || baseWithFeeds.quietHours || DEFAULT_CONFIG.quietHours,
    snooze: alerts.snooze || baseWithFeeds.snooze || DEFAULT_CONFIG.snooze,
    allClear: alerts.allClear || baseWithFeeds.allClear || DEFAULT_CONFIG.allClear,
    disabledAlertTypes: alerts.disabledAlertTypes || {},
    notificationRules: alerts.notificationRules || {},
    mobileAlertProfile: sanitizeMobileAlertProfile(
      alerts.mobileAlertProfile,
      baseWithFeeds.mobileAlertProfile || DEFAULT_MOBILE_ALERT_PROFILE
    ),
    userAlerts: alerts,
    userContacts: contacts,
    systemFeeds,
    systemDispatchers,
    channels: {
      push: {
        ...(runtimeCh.push || {}),
        enabled: pushEnabled,
        topic: isAdmin
          ? legacyUserCh.push?.topic || runtimeCh.push?.topic || (user?.uid ? `alerts-user-${user.uid}` : "alerts-all")
          : pinnedPushTopic,
        devices: effectiveDevices
      },
      email: {
        ...(runtimeCh.email || {}),
        enabled: Boolean(emailDispatcherEnabled && contacts?.email?.enabled === true),
        recipients: emailDest,
        ...(isAdmin ? {} : { allowEnvRecipientsFallback: false })
      },
      telegram: {
        ...(runtimeCh.telegram || {}),
        enabled: Boolean(tgDispatcherEnabled && contacts?.telegram?.enabled === true),
        chatId: tgDest,
        ...(isAdmin ? {} : { allowEnvRecipientFallback: false })
      },
      whatsapp: {
        ...(runtimeCh.whatsapp || {}),
        enabled: Boolean(waDispatcherEnabled && contacts?.whatsapp?.enabled === true),
        recipientPhone: waDest
      },
      signal: {
        ...(runtimeCh.signal || {}),
        enabled: Boolean(sigDispatcherEnabled && contacts?.signal?.enabled === true),
        recipientNumber: sigDest,
        ...(isAdmin ? {} : { allowEnvRecipientFallback: false })
      }
    }
  };
}

/**
 * Deep-clones a system/effective configuration object, strips all stored
 * integration secrets, and populates boolean `has*` presence flags.
 */
export function redactConfigSecrets(config, env = {}) {
  if (!config || typeof config !== "object") return {};
  const sanitized = JSON.parse(JSON.stringify(config));

  if (!sanitized.channels) sanitized.channels = {};
  if (!sanitized.channels.email) sanitized.channels.email = {};
  const emailCfg = sanitized.channels.email;

  emailCfg.hasSecretAccessKey = Boolean(emailCfg.secretAccessKey || env.AWS_SECRET_ACCESS_KEY);
  emailCfg.hasPass = Boolean(emailCfg.pass || env.SMTP_PASS);
  emailCfg.hasApiKey = Boolean(
    emailCfg.apiKey || env.RESEND_API_KEY || env.SENDGRID_API_KEY || env.POSTMARK_SERVER_TOKEN
  );
  emailCfg.hasSessionToken = Boolean(emailCfg.sessionToken || env.AWS_SESSION_TOKEN);

  delete emailCfg.secretAccessKey;
  delete emailCfg.pass;
  delete emailCfg.apiKey;
  delete emailCfg.sessionToken;

  if (sanitized.channels.telegram) {
    sanitized.channels.telegram.hasBotToken = Boolean(sanitized.channels.telegram.botToken || env.TELEGRAM_BOT_TOKEN);
    delete sanitized.channels.telegram.botToken;
  }

  if (sanitized.channels.whatsapp) {
    sanitized.channels.whatsapp.hasSystemUserToken = Boolean(
      sanitized.channels.whatsapp.systemUserToken ||
        sanitized.channels.whatsapp.accessToken ||
        env.WHATSAPP_TOKEN ||
        env.WHATSAPP_SYSTEM_USER_TOKEN
    );
    delete sanitized.channels.whatsapp.systemUserToken;
    delete sanitized.channels.whatsapp.accessToken;
  }

  if (sanitized.channels.push) {
    const rawSa = sanitized.channels.push.serviceAccount;
    const hasStoredSa = Boolean(
      rawSa && (typeof rawSa === "object" ? Object.keys(rawSa).length > 0 : String(rawSa).trim().length > 0)
    );
    sanitized.channels.push.hasServiceAccount = Boolean(hasStoredSa || env.FIREBASE_SERVICE_ACCOUNT);
    delete sanitized.channels.push.serviceAccount;
  }

  if (sanitized.channels.signal) {
    sanitized.channels.signal.hasApiToken = Boolean(sanitized.channels.signal.apiToken || env.SIGNAL_API_TOKEN);
    delete sanitized.channels.signal.apiToken;
  }

  if (sanitized.feeds?.airnow) {
    sanitized.feeds.airnow.hasApiKey = Boolean(
      sanitized.feeds.airnow.apiKey || sanitized.airnow?.apiKey || env.AIRNOW_API_KEY
    );
    delete sanitized.feeds.airnow.apiKey;
  }

  if (sanitized.airnow && typeof sanitized.airnow === "object") {
    delete sanitized.airnow.apiKey;
  }

  return sanitized;
}

/**
 * Reports which shared outbound transports have Admin credentials configured (no secrets leaked).
 */
export function getAvailableTransports(systemConfig = DEFAULT_CONFIG, env = {}) {
  const ch = systemConfig.channels || {};
  const em = ch.email || {};
  return {
    email: Boolean(
      em.from &&
        (em.accessKeyId ||
          em.secretAccessKey ||
          em.pass ||
          em.apiKey ||
          env.AWS_SECRET_ACCESS_KEY ||
          env.SMTP_PASS ||
          env.RESEND_API_KEY ||
          env.SENDGRID_API_KEY ||
          env.POSTMARK_SERVER_TOKEN)
    ),
    telegram: Boolean(ch.telegram?.botToken || env.TELEGRAM_BOT_TOKEN),
    whatsapp: Boolean(
      (ch.whatsapp?.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID) &&
        (ch.whatsapp?.systemUserToken || env.WHATSAPP_TOKEN || env.WHATSAPP_SYSTEM_USER_TOKEN)
    ),
    signal: Boolean((ch.signal?.apiUrl || env.SIGNAL_API_URL) && (ch.signal?.senderNumber || env.SIGNAL_NUMBER)),
    push: Boolean(ch.push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT),
    nwsContactConfigured: Boolean(systemConfig.nws?.contactEmail || env.NWS_CONTACT_EMAIL)
  };
}
