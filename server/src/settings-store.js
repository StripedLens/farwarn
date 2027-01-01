// server/src/settings-store.js
// Manages the 4 isolated KV slices (zero overwrite races on eventually consistent Cloudflare KV):
//   - SYSTEM_FEEDS          (Admin: 10 cron alerting feeds + write-only AirNow and flight keys + outage threshold + auth)
//   - SYSTEM_DISPATCHERS    (Admin: FCM always on + Email/Telegram/WhatsApp/Signal + write-only secrets)
//   - USER_ALERTS:<uid>     (User: monitored places, displayRollup, 4 levels, hazard rules, quietHours, snooze, allClear)
//   - USER_CONTACTS:<uid>   (User: destinations + 4-level checkboxes + registered devices & OS health flags)
//
// Write-only secrets contract: GET responses NEVER return raw API keys, bot tokens, or SMTP passwords.
// Instead, secrets are returned as { configured: boolean, source: "env" | "saved" | null }.

import {
  applySystemFeedsToConfig,
  DEFAULT_CONFIG,
  DEFAULT_MOBILE_ALERT_PROFILE,
  getConfig,
  isAdminUser,
  sanitizeMobileAlertProfile
} from "./config.js";
import { FLIGHT_SOURCES } from "./feeds/flights.js";
import { ALERTING_FEED_IDS, ACTIVE_URGENCY_LEVELS } from "./hazard-catalog.js";
import { KV_KEYS } from "./pipeline-metadata.js";

const DEFAULT_ALL_CLEAR = Object.freeze({
  mode: "uniform",
  defaultLevel: "subtle",
  perLevel: Object.freeze({
    critical: "subtle",
    urgent: "subtle",
    standard: "subtle",
    subtle: "subtle"
  })
});

const DEFAULT_QUIET_HOURS = Object.freeze({
  enabled: true,
  startTime: "20:00",
  endTime: "08:00",
  bypassLevels: Object.freeze(["critical"])
});

export const CONTACT_METHODS = Object.freeze(["email", "telegram", "whatsapp", "signal"]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * RFC 7396 JSON Merge Patch:
 * - Plain objects merge recursively
 * - `null` deletes the key from the target object
 * - Arrays and primitives replace the target value whole
 */
export function applyJsonMergePatch(target, patch) {
  if (!isPlainObject(patch)) {
    return Array.isArray(patch) ? [...patch] : patch;
  }
  const result = isPlainObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (value === null) {
      delete result[key];
    } else if (isPlainObject(value)) {
      result[key] = applyJsonMergePatch(isPlainObject(result[key]) ? result[key] : {}, value);
    } else if (Array.isArray(value)) {
      result[key] = [...value];
    } else {
      result[key] = value;
    }
  }
  return result;
}

function normalizeEventOverridesPatchKeys(overridesPatch) {
  if (!isPlainObject(overridesPatch)) return overridesPatch;
  const out = {};
  for (const [k, v] of Object.entries(overridesPatch)) {
    const rawKey = String(k).slice(0, 120);
    if (rawKey.startsWith("wpc:")) {
      const migratedKey = `wpc_ero:${rawKey.slice(4)}`;
      if (!Object.hasOwn(overridesPatch, migratedKey)) {
        out[migratedKey] = v;
      }
    } else {
      out[rawKey] = v;
    }
  }
  return out;
}

function describeSecret(savedVal, envVal) {
  if (envVal && String(envVal).trim().length > 0) {
    return { configured: true, source: "env" };
  }
  if (savedVal && String(savedVal).trim().length > 0) {
    return { configured: true, source: "saved" };
  }
  return { configured: false, source: null };
}

function applySecretUpdate(existingVal, incoming) {
  if (incoming === undefined) return existingVal;
  if (incoming === null || incoming === "" || incoming === "__CLEAR__") return "";
  if (typeof incoming === "object") {
    if (incoming.clear === true) return "";
    if (typeof incoming.value === "string" && incoming.value.trim() && !incoming.value.includes("••••")) {
      return incoming.value.trim();
    }
    return existingVal;
  }
  const str = String(incoming).trim();
  if (!str || str.includes("••••")) return existingVal;
  return str;
}

/** Flight map settings: one source at a time, its refresh rate, and the team's FlyItalyADSB key. */
export function normalizeFlightSettings(raw) {
  const source = Object.hasOwn(FLIGHT_SOURCES, raw?.source) ? raw.source : "adsblol";
  const choices = FLIGHT_SOURCES.flyitaly.refreshSeconds;
  const seconds = Number(raw?.refreshSeconds);
  return { source, refreshSeconds: choices.includes(seconds) ? seconds : 15, apiKey: String(raw?.apiKey || "") };
}

/** What is used right now. Without a key FlyItalyADSB can't answer, so adsb.lol stays on. */
export function effectiveFlightSettings(raw) {
  const f = normalizeFlightSettings(raw);
  if (f.source === "flyitaly" && f.apiKey) return f;
  return { source: "adsblol", refreshSeconds: Math.max(30, f.refreshSeconds), apiKey: "" };
}

function updateFlightSettings(current, patch) {
  const p = isPlainObject(patch) ? patch : {};
  return normalizeFlightSettings({
    source: p.source ?? current?.source,
    refreshSeconds: p.refreshSeconds ?? current?.refreshSeconds,
    apiKey: applySecretUpdate(current?.apiKey || "", p.apiKey)
  });
}

function sanitizeLevelList(raw, fallback = ["critical", "urgent", "standard", "subtle"]) {
  if (!Array.isArray(raw)) return [...fallback];
  const valid = new Set(ACTIVE_URGENCY_LEVELS);
  return Array.from(
    new Set(
      raw
        .map((v) =>
          String(v || "")
            .toLowerCase()
            .trim()
        )
        .filter((v) => valid.has(v))
    )
  );
}

function getPinnedNonAdminEmail(user = null) {
  const email = String(user?.email || "")
    .trim()
    .slice(0, 320);
  return email.includes(",") ? "" : email;
}

export function defaultUserContacts(user = null) {
  const defaultEmail = isAdminUser(user) ? String(user?.email || "").trim() : getPinnedNonAdminEmail(user);
  return {
    version: 1,
    email: {
      enabled: false,
      destination: defaultEmail,
      levels: ["critical", "urgent", "standard"]
    },
    telegram: {
      enabled: false,
      destination: "",
      levels: ["critical", "urgent"]
    },
    whatsapp: {
      enabled: false,
      destination: "",
      levels: ["critical", "urgent"]
    },
    signal: {
      enabled: false,
      destination: "",
      levels: ["critical", "urgent"]
    },
    devices: []
  };
}

export function sanitizeUserContacts(raw = {}, existing = {}, user = null, options = {}) {
  const isAdmin = isAdminUser(user, Boolean(options?.isSingleTenant));
  const pinnedEmail = getPinnedNonAdminEmail(user);
  const base = { ...defaultUserContacts(user), ...(existing || {}) };
  const input = raw && typeof raw === "object" ? raw : {};
  const next = { version: 1 };

  for (const method of CONTACT_METHODS) {
    const b = base[method] || { enabled: false, destination: "", levels: ["critical", "urgent"] };
    const i = input[method] && typeof input[method] === "object" ? input[method] : {};
    const rawDestination = String(i.destination !== undefined ? i.destination : b.destination || "")
      .trim()
      .slice(0, 320);
    next[method] = {
      enabled: i.enabled !== undefined ? Boolean(i.enabled) : Boolean(b.enabled),
      destination: method === "email" && !isAdmin ? pinnedEmail : rawDestination,
      levels: i.levels !== undefined ? sanitizeLevelList(i.levels, b.levels) : sanitizeLevelList(b.levels)
    };
  }

  // Preserve server-managed registered devices (tokens never overwritten blindly by PUT /api/me/contacts)
  next.devices = normalizeDeviceList(existing?.devices);
  return next;
}

export function defaultSystemFeeds() {
  const feeds = {};
  for (const id of ALERTING_FEED_IDS) {
    feeds[id] = {
      enabled: DEFAULT_CONFIG.feeds?.[id]?.enabled !== false
    };
  }
  return {
    version: 1,
    feeds,
    nws: { contactEmail: DEFAULT_CONFIG.nws?.contactEmail || "" },
    airnow: { apiKey: "" },
    flights: normalizeFlightSettings(null),
    ipaws: { feedUrl: "", includeOpenFema: true },
    feedStaleThresholdMinutes: 20,
    auth: { ...DEFAULT_CONFIG.auth }
  };
}

export async function getSystemFeeds(storage, env = {}, legacyConfig = null) {
  const stored = await storage.get(KV_KEYS.SYSTEM_FEEDS, "json");
  if (stored?.feeds) {
    const mergedFeeds = {};
    for (const id of ALERTING_FEED_IDS) {
      mergedFeeds[id] = { enabled: stored.feeds?.[id]?.enabled !== false };
    }
    return {
      version: 1,
      feeds: mergedFeeds,
      nws: { contactEmail: stored.nws?.contactEmail || "" },
      airnow: { apiKey: stored.airnow?.apiKey || "" },
      flights: normalizeFlightSettings(stored.flights),
      ipaws: {
        feedUrl: stored.ipaws?.feedUrl || "",
        includeOpenFema: stored.ipaws?.includeOpenFema !== false
      },
      feedStaleThresholdMinutes: Number(stored.feedStaleThresholdMinutes ?? 20),
      auth: { ...DEFAULT_CONFIG.auth, ...(stored.auth || {}) }
    };
  }

  // Lazy hydrate from legacy SYSTEM_CONFIG
  const legacy = legacyConfig ? await legacyConfig : await getConfig(storage);
  const feeds = {};
  for (const id of ALERTING_FEED_IDS) {
    feeds[id] = { enabled: legacy.feeds?.[id]?.enabled !== false };
  }
  return {
    version: 1,
    feeds,
    nws: { contactEmail: legacy.nws?.contactEmail || env.NWS_CONTACT_EMAIL || "" },
    airnow: { apiKey: legacy.feeds?.airnow?.apiKey || "" },
    flights: normalizeFlightSettings(null),
    ipaws: {
      feedUrl: legacy.ipaws?.feedUrl || "",
      includeOpenFema: legacy.ipaws?.includeOpenFema !== false
    },
    feedStaleThresholdMinutes: Number(legacy.feedStaleThresholdMinutes ?? 20),
    auth: { ...DEFAULT_CONFIG.auth, ...(legacy.auth || {}) }
  };
}

export function redactSystemFeedsForResponse(systemFeeds, env = {}) {
  const f = systemFeeds || defaultSystemFeeds();
  return {
    version: 1,
    feeds: f.feeds,
    nws: {
      contactEmail: f.nws?.contactEmail || "",
      envContactEmailConfigured: Boolean(env.NWS_CONTACT_EMAIL && String(env.NWS_CONTACT_EMAIL).trim())
    },
    airnow: {
      apiKey: describeSecret(f.airnow?.apiKey, env.AIRNOW_API_KEY)
    },
    flights: { ...normalizeFlightSettings(f.flights), apiKey: describeSecret(f.flights?.apiKey) },
    ipaws: {
      feedUrl: f.ipaws?.feedUrl || "",
      envFeedUrlConfigured: Boolean(env.IPAWS_OPEN_URL && String(env.IPAWS_OPEN_URL).trim()),
      includeOpenFema: f.ipaws?.includeOpenFema !== false
    },
    feedStaleThresholdMinutes: Number(f.feedStaleThresholdMinutes ?? 20),
    auth: { ...DEFAULT_CONFIG.auth, ...(f.auth || {}) }
  };
}

export async function saveSystemFeeds(storage, updates = {}, env = {}, options = {}) {
  const current = await getSystemFeeds(storage, env);
  const patch = isPlainObject(updates) ? updates : {};
  if (options?.mergePatch === true) {
    const defaults = defaultSystemFeeds();
    const { airnow: patchAirnow, flights: patchFlights, ...nonSecretPatch } = patch;
    const merged = applyJsonMergePatch(current, nonSecretPatch);
    const nextFeeds = {};
    for (const id of ALERTING_FEED_IDS) {
      nextFeeds[id] = {
        enabled:
          merged.feeds?.[id]?.enabled !== undefined ? Boolean(merged.feeds[id].enabled) : defaults.feeds[id].enabled
      };
    }
    const next = {
      version: 1,
      feeds: nextFeeds,
      nws: {
        contactEmail: String(merged.nws?.contactEmail ?? "")
          .trim()
          .slice(0, 160)
      },
      airnow: {
        apiKey:
          patchAirnow === null
            ? ""
            : applySecretUpdate(
                current.airnow?.apiKey || "",
                isPlainObject(patchAirnow) ? patchAirnow.apiKey : undefined
              )
      },
      flights: updateFlightSettings(current.flights, patchFlights),
      ipaws: {
        feedUrl: String(merged.ipaws?.feedUrl ?? "")
          .trim()
          .slice(0, 512),
        includeOpenFema: merged.ipaws?.includeOpenFema !== undefined ? Boolean(merged.ipaws.includeOpenFema) : true
      },
      feedStaleThresholdMinutes: Math.max(5, Math.min(120, Number(merged.feedStaleThresholdMinutes ?? 20) || 20)),
      auth: {
        ...DEFAULT_CONFIG.auth,
        ...(isPlainObject(merged.auth)
          ? {
              policy: merged.auth.policy !== undefined ? String(merged.auth.policy) : DEFAULT_CONFIG.auth.policy,
              allowedDomains:
                merged.auth.allowedDomains !== undefined
                  ? String(merged.auth.allowedDomains)
                  : DEFAULT_CONFIG.auth.allowedDomains
            }
          : {})
      }
    };
    await storage.put(KV_KEYS.SYSTEM_FEEDS, JSON.stringify(next));
    return next;
  }

  const nextFeeds = { ...current.feeds };
  if (updates.feeds && typeof updates.feeds === "object") {
    for (const id of ALERTING_FEED_IDS) {
      if (updates.feeds[id]?.enabled !== undefined) {
        nextFeeds[id] = { enabled: Boolean(updates.feeds[id].enabled) };
      }
    }
  }
  const next = {
    version: 1,
    feeds: nextFeeds,
    nws: {
      contactEmail:
        updates.nws?.contactEmail !== undefined
          ? String(updates.nws.contactEmail || "")
              .trim()
              .slice(0, 160)
          : current.nws.contactEmail
    },
    airnow: {
      apiKey: applySecretUpdate(current.airnow?.apiKey || "", updates.airnow?.apiKey)
    },
    flights: updateFlightSettings(current.flights, updates.flights),
    ipaws: {
      feedUrl:
        updates.ipaws?.feedUrl !== undefined
          ? String(updates.ipaws.feedUrl || "")
              .trim()
              .slice(0, 512)
          : current.ipaws.feedUrl,
      includeOpenFema:
        updates.ipaws?.includeOpenFema !== undefined
          ? Boolean(updates.ipaws.includeOpenFema)
          : current.ipaws.includeOpenFema
    },
    feedStaleThresholdMinutes:
      updates.feedStaleThresholdMinutes !== undefined
        ? Math.max(5, Math.min(120, Number(updates.feedStaleThresholdMinutes) || 20))
        : current.feedStaleThresholdMinutes,
    auth: {
      ...current.auth,
      ...(updates.auth && typeof updates.auth === "object"
        ? {
            policy: updates.auth.policy !== undefined ? String(updates.auth.policy) : current.auth.policy,
            allowedDomains:
              updates.auth.allowedDomains !== undefined
                ? String(updates.auth.allowedDomains)
                : current.auth.allowedDomains
          }
        : {})
    }
  };

  await storage.put(KV_KEYS.SYSTEM_FEEDS, JSON.stringify(next));
  return next;
}

export async function getSystemDispatchers(storage, legacyConfig = null) {
  const stored = await storage.get(KV_KEYS.SYSTEM_DISPATCHERS, "json");
  if (stored && stored.version === 1) {
    return stored;
  }

  // Lazy hydrate from legacy SYSTEM_CONFIG
  const legacy = legacyConfig ? await legacyConfig : await getConfig(storage);
  const ch = legacy.channels || {};
  const legacyEmailProvider = String(ch.email?.provider || "ses").toLowerCase();
  const hasLegacyEmailCreds = Boolean(
    ch.email?.apiKey ||
      ch.email?.accessKeyId ||
      ch.email?.secretAccessKey ||
      ch.email?.pass ||
      ch.email?.host ||
      ch.email?.sesKeyId ||
      ch.email?.sesSecret ||
      ch.email?.smtpPass ||
      ch.email?.resendKey ||
      ch.email?.sendgridKey ||
      ch.email?.postmarkKey
  );
  const hasLegacyWaCreds = Boolean(ch.whatsapp?.accessToken || ch.whatsapp?.systemUserToken);
  const hasLegacySigCreds = Boolean(ch.signal?.apiUrl && ch.signal?.senderNumber);
  return {
    version: 1,
    push: {
      enabled: true, // Connected App / FCM v1 is always on
      topic: ch.push?.topic || "alerts-all",
      serviceAccount: ch.push?.serviceAccount || ""
    },
    email: {
      enabled: Boolean(ch.email?.enabled || hasLegacyEmailCreds),
      provider: legacyEmailProvider,
      from: ch.email?.from || "",
      sesRegion: ch.email?.sesRegion || ch.email?.region || "us-east-1",
      sesKeyId: ch.email?.sesKeyId || ch.email?.accessKeyId || "",
      sesSecret: ch.email?.sesSecret || ch.email?.secretAccessKey || "",
      smtpHost: ch.email?.smtpHost || ch.email?.host || "",
      smtpPort: Number(ch.email?.smtpPort || ch.email?.port || 587),
      smtpUser: ch.email?.smtpUser || ch.email?.user || "",
      smtpPass: ch.email?.smtpPass || ch.email?.pass || "",
      resendKey: ch.email?.resendKey || (legacyEmailProvider === "resend" ? ch.email?.apiKey || "" : ""),
      sendgridKey: ch.email?.sendgridKey || (legacyEmailProvider === "sendgrid" ? ch.email?.apiKey || "" : ""),
      postmarkKey: ch.email?.postmarkKey || (legacyEmailProvider === "postmark" ? ch.email?.apiKey || "" : "")
    },
    telegram: {
      enabled: Boolean(ch.telegram?.enabled || ch.telegram?.botToken),
      botToken: ch.telegram?.botToken || ""
    },
    whatsapp: {
      enabled: Boolean(ch.whatsapp?.enabled || hasLegacyWaCreds),
      phoneNumberId: ch.whatsapp?.phoneNumberId || "",
      accessToken: ch.whatsapp?.accessToken || ch.whatsapp?.systemUserToken || ""
    },
    signal: {
      enabled: Boolean(ch.signal?.enabled || hasLegacySigCreds),
      apiUrl: ch.signal?.apiUrl || "",
      senderNumber: ch.signal?.senderNumber || "",
      apiToken: ch.signal?.apiToken || ""
    }
  };
}

/**
 * Canonical adapter mapping SYSTEM_DISPATCHERS secret/config keys to the runtime
 * `channels` shape expected by dispatchEmail(), resolveEnabledChatDispatchers(), and FCM.
 */
export function adaptSystemDispatchersToRuntimeChannels(systemDispatchers = {}, legacyChannels = {}) {
  const d = systemDispatchers && typeof systemDispatchers === "object" ? systemDispatchers : {};
  const leg = legacyChannels && typeof legacyChannels === "object" ? legacyChannels : {};
  const em = d.email && typeof d.email === "object" ? d.email : {};
  const legEm = leg.email && typeof leg.email === "object" ? leg.email : {};
  const provider = String(em.provider || legEm.provider || "ses").toLowerCase();
  const providerApiKey =
    provider === "resend"
      ? em.resendKey
      : provider === "sendgrid"
        ? em.sendgridKey
        : provider === "postmark"
          ? em.postmarkKey
          : "";
  const waToken = d.whatsapp?.accessToken || leg.whatsapp?.accessToken || leg.whatsapp?.systemUserToken || "";

  return {
    push: {
      ...(leg.push || {}),
      enabled: d.push?.enabled !== undefined ? Boolean(d.push.enabled) : leg.push?.enabled !== false,
      topic: d.push?.topic || leg.push?.topic || "alerts-all",
      serviceAccount: d.push?.serviceAccount || leg.push?.serviceAccount || ""
    },
    email: {
      ...(legEm || {}),
      enabled: em.enabled !== undefined ? Boolean(em.enabled) : Boolean(legEm.enabled),
      provider,
      from: em.from || legEm.from || "",
      region: em.sesRegion || legEm.region || legEm.sesRegion || "us-east-1",
      accessKeyId: em.sesKeyId || legEm.accessKeyId || legEm.sesKeyId || "",
      secretAccessKey: em.sesSecret || legEm.secretAccessKey || legEm.sesSecret || "",
      sessionToken: legEm.sessionToken || "",
      host: em.smtpHost || legEm.host || legEm.smtpHost || "",
      port: Number(em.smtpPort || legEm.port || legEm.smtpPort || 587),
      user: em.smtpUser || legEm.user || legEm.smtpUser || "",
      pass: em.smtpPass || legEm.pass || legEm.smtpPass || "",
      relayUrl: legEm.relayUrl || "",
      apiKey: providerApiKey || legEm.apiKey || ""
    },
    telegram: {
      ...(leg.telegram || {}),
      enabled: d.telegram?.enabled !== undefined ? Boolean(d.telegram.enabled) : Boolean(leg.telegram?.enabled),
      botToken: d.telegram?.botToken || leg.telegram?.botToken || ""
    },
    whatsapp: {
      ...(leg.whatsapp || {}),
      enabled: d.whatsapp?.enabled !== undefined ? Boolean(d.whatsapp.enabled) : Boolean(leg.whatsapp?.enabled),
      phoneNumberId: d.whatsapp?.phoneNumberId || leg.whatsapp?.phoneNumberId || "",
      accessToken: waToken,
      systemUserToken: waToken
    },
    signal: {
      ...(leg.signal || {}),
      enabled: d.signal?.enabled !== undefined ? Boolean(d.signal.enabled) : Boolean(leg.signal?.enabled),
      apiUrl: d.signal?.apiUrl || leg.signal?.apiUrl || "",
      senderNumber: d.signal?.senderNumber || leg.signal?.senderNumber || "",
      apiToken: d.signal?.apiToken || leg.signal?.apiToken || ""
    }
  };
}

export function redactSystemDispatchersForResponse(d, env = {}) {
  const email = d.email || {};
  const provider = email.provider || "ses";
  const emailSecretsReady = {
    ses: Boolean((env.AWS_ACCESS_KEY_ID || email.sesKeyId) && (env.AWS_SECRET_ACCESS_KEY || email.sesSecret)),
    smtp: Boolean(
      (env.SMTP_HOST || email.smtpHost) && (env.SMTP_PASS || email.smtpPass || env.SMTP_USER || email.smtpUser)
    ),
    resend: Boolean(env.RESEND_API_KEY || email.resendKey),
    sendgrid: Boolean(env.SENDGRID_API_KEY || email.sendgridKey),
    postmark: Boolean(env.POSTMARK_SERVER_TOKEN || email.postmarkKey)
  };
  const pushSecret = describeSecret(
    typeof d.push?.serviceAccount === "string" ? d.push.serviceAccount : d.push?.serviceAccount ? "saved" : "",
    env.FIREBASE_SERVICE_ACCOUNT
  );
  const tgToken = describeSecret(d.telegram?.botToken, env.TELEGRAM_BOT_TOKEN);
  const waToken = describeSecret(
    d.whatsapp?.accessToken || d.whatsapp?.systemUserToken,
    env.WHATSAPP_TOKEN || env.WHATSAPP_SYSTEM_USER_TOKEN
  );
  const sigToken = describeSecret(d.signal?.apiToken, env.SIGNAL_API_TOKEN);
  const sigUrl = d.signal?.apiUrl || env.SIGNAL_API_URL || "";

  return {
    version: 1,
    push: {
      enabled: true,
      alwaysOn: true,
      topic: d.push?.topic || "alerts-all",
      configured: pushSecret.configured,
      serviceAccount: pushSecret
    },
    email: {
      enabled: Boolean(email.enabled),
      provider,
      from: email.from || env.EMAIL_FROM || "",
      configured: Boolean(emailSecretsReady[provider]),
      sesRegion: email.sesRegion || env.AWS_REGION || "us-east-1",
      sesKeyId: describeSecret(email.sesKeyId, env.AWS_ACCESS_KEY_ID),
      sesSecret: describeSecret(email.sesSecret, env.AWS_SECRET_ACCESS_KEY),
      smtpHost: email.smtpHost || env.SMTP_HOST || "",
      smtpPort: Number(email.smtpPort || env.SMTP_PORT || 587),
      smtpUser: email.smtpUser || env.SMTP_USER || "",
      smtpPass: describeSecret(email.smtpPass, env.SMTP_PASS),
      resendKey: describeSecret(email.resendKey, env.RESEND_API_KEY),
      sendgridKey: describeSecret(email.sendgridKey, env.SENDGRID_API_KEY),
      postmarkKey: describeSecret(email.postmarkKey, env.POSTMARK_SERVER_TOKEN)
    },
    telegram: {
      enabled: Boolean(d.telegram?.enabled),
      configured: tgToken.configured,
      botToken: tgToken
    },
    whatsapp: {
      enabled: Boolean(d.whatsapp?.enabled),
      configured: Boolean(waToken.configured && (d.whatsapp?.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID)),
      phoneNumberId: d.whatsapp?.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID || "",
      accessToken: waToken
    },
    signal: {
      enabled: Boolean(d.signal?.enabled),
      configured: Boolean(sigUrl && (d.signal?.senderNumber || env.SIGNAL_NUMBER)),
      apiUrl: sigUrl,
      senderNumber: d.signal?.senderNumber || env.SIGNAL_NUMBER || "",
      apiToken: sigToken
    }
  };
}

export async function saveSystemDispatchers(storage, updates = {}, options = {}) {
  const cur = await getSystemDispatchers(storage);
  const rawUpdates = isPlainObject(updates) ? updates : {};
  const effectiveUpdates =
    options?.mergePatch === true
      ? {
          push: rawUpdates.push === null ? { topic: "alerts-all", serviceAccount: null } : rawUpdates.push,
          email:
            rawUpdates.email === null
              ? {
                  enabled: false,
                  provider: "ses",
                  from: "",
                  sesRegion: "us-east-1",
                  sesKeyId: null,
                  sesSecret: null,
                  smtpHost: "",
                  smtpPort: 587,
                  smtpUser: "",
                  smtpPass: null,
                  resendKey: null,
                  sendgridKey: null,
                  postmarkKey: null
                }
              : rawUpdates.email,
          telegram: rawUpdates.telegram === null ? { enabled: false, botToken: null } : rawUpdates.telegram,
          whatsapp:
            rawUpdates.whatsapp === null
              ? { enabled: false, phoneNumberId: "", accessToken: null }
              : rawUpdates.whatsapp,
          signal:
            rawUpdates.signal === null
              ? { enabled: false, apiUrl: "", senderNumber: "", apiToken: null }
              : rawUpdates.signal
        }
      : rawUpdates;
  const upPush = effectiveUpdates.push || {};
  const upEm = effectiveUpdates.email || {};
  const upTg = effectiveUpdates.telegram || {};
  const upWa = effectiveUpdates.whatsapp || {};
  const upSig = effectiveUpdates.signal || {};

  const next = {
    version: 1,
    push: {
      enabled: true, // Always on
      topic:
        upPush.topic !== undefined
          ? String(upPush.topic || "alerts-all")
              .trim()
              .slice(0, 120)
          : cur.push?.topic || "alerts-all",
      serviceAccount: applySecretUpdate(
        typeof cur.push?.serviceAccount === "string"
          ? cur.push.serviceAccount
          : cur.push?.serviceAccount
            ? JSON.stringify(cur.push.serviceAccount)
            : "",
        upPush.serviceAccount
      )
    },
    email: {
      enabled: upEm.enabled !== undefined ? Boolean(upEm.enabled) : Boolean(cur.email?.enabled),
      provider: ["ses", "smtp", "resend", "sendgrid", "postmark"].includes(upEm.provider)
        ? upEm.provider
        : cur.email?.provider || "ses",
      from:
        upEm.from !== undefined
          ? String(upEm.from || "")
              .trim()
              .slice(0, 160)
          : cur.email?.from || "",
      sesRegion:
        upEm.sesRegion !== undefined
          ? String(upEm.sesRegion || "us-east-1").trim()
          : cur.email?.sesRegion || "us-east-1",
      sesKeyId: applySecretUpdate(cur.email?.sesKeyId || "", upEm.sesKeyId),
      sesSecret: applySecretUpdate(cur.email?.sesSecret || "", upEm.sesSecret),
      smtpHost:
        upEm.smtpHost !== undefined
          ? String(upEm.smtpHost || "")
              .trim()
              .slice(0, 200)
          : cur.email?.smtpHost || "",
      smtpPort: upEm.smtpPort !== undefined ? Number(upEm.smtpPort) || 587 : Number(cur.email?.smtpPort || 587),
      smtpUser:
        upEm.smtpUser !== undefined
          ? String(upEm.smtpUser || "")
              .trim()
              .slice(0, 160)
          : cur.email?.smtpUser || "",
      smtpPass: applySecretUpdate(cur.email?.smtpPass || "", upEm.smtpPass),
      resendKey: applySecretUpdate(cur.email?.resendKey || "", upEm.resendKey),
      sendgridKey: applySecretUpdate(cur.email?.sendgridKey || "", upEm.sendgridKey),
      postmarkKey: applySecretUpdate(cur.email?.postmarkKey || "", upEm.postmarkKey)
    },
    telegram: {
      enabled: upTg.enabled !== undefined ? Boolean(upTg.enabled) : Boolean(cur.telegram?.enabled),
      botToken: applySecretUpdate(cur.telegram?.botToken || "", upTg.botToken)
    },
    whatsapp: {
      enabled: upWa.enabled !== undefined ? Boolean(upWa.enabled) : Boolean(cur.whatsapp?.enabled),
      phoneNumberId:
        upWa.phoneNumberId !== undefined
          ? String(upWa.phoneNumberId || "")
              .trim()
              .slice(0, 64)
          : cur.whatsapp?.phoneNumberId || "",
      accessToken: applySecretUpdate(cur.whatsapp?.accessToken || "", upWa.accessToken)
    },
    signal: {
      enabled: upSig.enabled !== undefined ? Boolean(upSig.enabled) : Boolean(cur.signal?.enabled),
      apiUrl:
        upSig.apiUrl !== undefined
          ? String(upSig.apiUrl || "")
              .trim()
              .slice(0, 320)
          : cur.signal?.apiUrl || "",
      senderNumber:
        upSig.senderNumber !== undefined
          ? String(upSig.senderNumber || "")
              .trim()
              .slice(0, 40)
          : cur.signal?.senderNumber || "",
      apiToken: applySecretUpdate(cur.signal?.apiToken || "", upSig.apiToken)
    }
  };

  await storage.put(KV_KEYS.SYSTEM_DISPATCHERS, JSON.stringify(next));
  return next;
}

export function defaultUserAlerts(legacyPrefs = null) {
  const src = legacyPrefs && typeof legacyPrefs === "object" ? legacyPrefs : DEFAULT_CONFIG;
  const feeds = {};
  for (const id of ALERTING_FEED_IDS) {
    feeds[id] = { enabled: src.feeds?.[id]?.enabled !== false };
  }
  return {
    version: 2,
    displayRollup: src.displayRollup !== undefined ? Boolean(src.displayRollup) : true,
    silencedGroupIds: Array.isArray(src.silencedGroupIds) ? [...src.silencedGroupIds] : [],
    enabledExternalGroupIds: Array.isArray(src.enabledExternalGroupIds) ? [...src.enabledExternalGroupIds] : [],
    placeOverrides: src.placeOverrides && typeof src.placeOverrides === "object" ? { ...src.placeOverrides } : {},
    feeds,
    nws: { bufferMiles: Number(src.nws?.bufferMiles ?? 2.0) },
    facilities: { radiusMiles: Number(src.facilities?.radiusMiles ?? 1.0) },
    earthquakes: JSON.parse(JSON.stringify(src.earthquakes || DEFAULT_CONFIG.earthquakes)),
    wildfires: JSON.parse(JSON.stringify(src.wildfires || DEFAULT_CONFIG.wildfires)),
    nhc: JSON.parse(JSON.stringify(src.nhc || DEFAULT_CONFIG.nhc)),
    spc: JSON.parse(JSON.stringify(src.spc || DEFAULT_CONFIG.spc)),
    wpc: JSON.parse(JSON.stringify(src.wpc || DEFAULT_CONFIG.wpc)),
    tsunami: JSON.parse(JSON.stringify(src.tsunami || DEFAULT_CONFIG.tsunami)),
    airnow: {
      minAqi: Number(src.airnow?.minAqi ?? 151),
      maxRadiusMiles: Number(src.airnow?.maxRadiusMiles ?? 25.0)
    },
    ipaws: {
      includeOpenFema: src.ipaws?.includeOpenFema !== false,
      bufferMiles: Number(src.ipaws?.bufferMiles ?? 2.0)
    },
    timeZone: src.timeZone || "America/New_York",
    quietHours: src.quietHours
      ? {
          enabled: src.quietHours.enabled !== false,
          startTime: String(src.quietHours.startTime || "20:00"),
          endTime: String(src.quietHours.endTime || "08:00"),
          bypassLevels: sanitizeLevelList(src.quietHours.bypassLevels, ["critical"])
        }
      : { ...DEFAULT_QUIET_HOURS, bypassLevels: [...DEFAULT_QUIET_HOURS.bypassLevels] },
    snooze: {
      untilIso: src.snooze?.untilIso || null,
      criticalBypass: src.snooze?.criticalBypass !== false
    },
    allClear: src.allClear
      ? {
          mode: src.allClear.mode === "per_level" ? "per_level" : "uniform",
          defaultLevel: String(src.allClear.defaultLevel || "subtle"),
          perLevel: { ...DEFAULT_ALL_CLEAR.perLevel, ...(src.allClear.perLevel || {}) }
        }
      : { ...DEFAULT_ALL_CLEAR, perLevel: { ...DEFAULT_ALL_CLEAR.perLevel } },
    disabledAlertTypes:
      src.disabledAlertTypes && typeof src.disabledAlertTypes === "object" ? { ...src.disabledAlertTypes } : {},
    notificationRules:
      src.notificationRules && typeof src.notificationRules === "object" ? { ...src.notificationRules } : {},
    ...(src.notifyOnAlertEnded !== undefined ? { notifyOnAlertEnded: src.notifyOnAlertEnded !== false } : {}),
    mobileAlertProfile: sanitizeMobileAlertProfile(src.mobileAlertProfile, DEFAULT_MOBILE_ALERT_PROFILE)
  };
}

function userAlertsKey(uid) {
  return `${KV_KEYS.USER_ALERTS_PREFIX}${uid || "system_admin"}`;
}

function userContactsKey(uid) {
  return `${KV_KEYS.USER_CONTACTS_PREFIX}${uid || "system_admin"}`;
}

export async function getUserAlerts(storage, uid = "system_admin", legacyUserPrefs = null) {
  const stored = await storage.get(userAlertsKey(uid), "json");
  if (stored && typeof stored === "object") {
    return defaultUserAlerts(stored);
  }
  if (legacyUserPrefs) {
    return defaultUserAlerts(legacyUserPrefs);
  }
  const sysCfg = await getConfig(storage);
  return defaultUserAlerts(sysCfg);
}

export async function saveUserAlerts(
  storage,
  uid = "system_admin",
  updates = {},
  legacyUserPrefs = null,
  options = {}
) {
  const current = await getUserAlerts(storage, uid, legacyUserPrefs);
  const prevOverrides = current.mobileAlertProfile?.eventOverrides || {};
  let next;
  if (options?.mergePatch === true) {
    const incoming = isPlainObject(updates) ? { ...updates } : {};
    if (isPlainObject(incoming.mobileAlertProfile) && isPlainObject(incoming.mobileAlertProfile.eventOverrides)) {
      incoming.mobileAlertProfile = {
        ...incoming.mobileAlertProfile,
        eventOverrides: normalizeEventOverridesPatchKeys(incoming.mobileAlertProfile.eventOverrides)
      };
    }
    const merged = applyJsonMergePatch(current, incoming);
    next = defaultUserAlerts(merged);
  } else {
    next = defaultUserAlerts({
      ...current,
      ...updates,
      feeds: { ...current.feeds, ...(updates.feeds || {}) },
      quietHours: updates.quietHours ? { ...current.quietHours, ...updates.quietHours } : current.quietHours,
      snooze: updates.snooze ? { ...current.snooze, ...updates.snooze } : current.snooze,
      allClear: updates.allClear
        ? {
            ...current.allClear,
            ...updates.allClear,
            perLevel: { ...current.allClear.perLevel, ...(updates.allClear.perLevel || {}) }
          }
        : current.allClear,
      mobileAlertProfile:
        updates.mobileAlertProfile !== undefined
          ? sanitizeMobileAlertProfile(updates.mobileAlertProfile, current.mobileAlertProfile)
          : current.mobileAlertProfile
    });
  }

  // Bi-directional sync: eventOverrides[key] === "off" <-> disabledAlertTypes[provider]
  const disabledByProvider = {};
  if (next.disabledAlertTypes && typeof next.disabledAlertTypes === "object") {
    for (const [prov, list] of Object.entries(next.disabledAlertTypes)) {
      if (Array.isArray(list)) {
        disabledByProvider[prov] = new Set(list.map((s) => String(s)));
      }
    }
  }
  const overrides = next.mobileAlertProfile?.eventOverrides || {};
  for (const [eventKey, prevLevel] of Object.entries(prevOverrides)) {
    if (prevLevel !== "off" || overrides[eventKey] === "off") continue;
    const idx = eventKey.indexOf(":");
    if (idx <= 0) continue;
    const prov = eventKey.slice(0, idx);
    const name = eventKey.slice(idx + 1);
    disabledByProvider[prov]?.delete(name);
  }
  for (const [eventKey, level] of Object.entries(overrides)) {
    const idx = eventKey.indexOf(":");
    if (idx <= 0) continue;
    const prov = eventKey.slice(0, idx);
    const name = eventKey.slice(idx + 1);
    if (!disabledByProvider[prov]) disabledByProvider[prov] = new Set();
    if (level === "off") {
      disabledByProvider[prov].add(name);
    } else {
      disabledByProvider[prov].delete(name);
    }
  }
  const syncedDisabled = {};
  for (const [prov, set] of Object.entries(disabledByProvider)) {
    if (set.size > 0) syncedDisabled[prov] = Array.from(set);
  }
  next.disabledAlertTypes = syncedDisabled;

  await storage.put(userAlertsKey(uid), JSON.stringify(next));
  return next;
}

export async function loadRuntimeSystemConfig(storage, env = {}) {
  const baseSystemConfig = await getConfig(storage);
  const [systemFeeds, systemDispatchers] = await Promise.all([
    getSystemFeeds(storage, env, baseSystemConfig),
    getSystemDispatchers(storage, baseSystemConfig)
  ]);
  const adaptedChannels = adaptSystemDispatchersToRuntimeChannels(systemDispatchers, baseSystemConfig.channels);
  const withFeeds = applySystemFeedsToConfig(baseSystemConfig, systemFeeds);
  const systemConfig = {
    ...withFeeds,
    channels: adaptedChannels,
    systemFeeds,
    systemDispatchers
  };
  return {
    systemConfig,
    systemFeeds,
    systemDispatchers,
    adaptedChannels
  };
}

export async function getUserContacts(storage, uid = "system_admin", user = null, env = {}, legacyConfig = null) {
  const isSingleTenant = !uid || uid === "system_admin";
  const stored = await storage.get(userContactsKey(uid), "json");
  if (stored && typeof stored === "object") {
    return sanitizeUserContacts(stored, stored, user, { isSingleTenant });
  }
  // Lazy hydrate from legacy USER:<uid>.prefs.channels or SYSTEM_CONFIG.channels (single-tenant)
  let legacyChannels = user?.prefs?.channels || null;
  if (!legacyChannels && isSingleTenant) {
    const legacy = legacyConfig ? await legacyConfig : await getConfig(storage);
    legacyChannels = legacy?.channels || null;
  }
  if (legacyChannels) {
    const ch = legacyChannels;
    const isAdmin = isAdminUser(user, isSingleTenant);
    const pinnedEmail = getPinnedNonAdminEmail(user);
    const allLevels = ["critical", "urgent", "standard", "subtle"];
    return {
      version: 1,
      email: {
        enabled: Boolean(ch.email?.enabled),
        destination: isAdmin
          ? ch.email?.recipients || user?.email || (isSingleTenant ? env.EMAIL_RECIPIENTS || "" : "")
          : pinnedEmail,
        levels: [...allLevels]
      },
      telegram: {
        enabled: Boolean(ch.telegram?.enabled),
        destination: ch.telegram?.chatId || (isSingleTenant ? env.TELEGRAM_CHAT_ID || "" : ""),
        levels: [...allLevels]
      },
      whatsapp: {
        enabled: Boolean(ch.whatsapp?.enabled),
        destination: ch.whatsapp?.recipientPhone || "",
        levels: [...allLevels]
      },
      signal: {
        enabled: Boolean(ch.signal?.enabled),
        destination: ch.signal?.recipientNumber || (isSingleTenant ? env.SIGNAL_RECIPIENT || "" : ""),
        levels: [...allLevels]
      },
      devices: normalizeDeviceList(ch.push?.devices)
    };
  }
  return defaultUserContacts(user);
}

export async function saveUserContacts(storage, uid = "system_admin", updates = {}, user = null, options = {}) {
  const isSingleTenant = !uid || uid === "system_admin";
  const current = await getUserContacts(storage, uid, user);
  let next;
  if (options?.mergePatch === true) {
    const incoming = isPlainObject(updates) ? { ...updates } : {};
    delete incoming.devices;
    const merged = applyJsonMergePatch(current, incoming);
    next = sanitizeUserContacts(merged, { devices: current.devices }, user, { isSingleTenant });
    next.devices = normalizeDeviceList(current.devices);
  } else {
    next = sanitizeUserContacts(updates, current, user, { isSingleTenant });
  }
  if (options?.allowDevicesUpdate === true && Array.isArray(updates?.devices)) {
    next.devices = normalizeDeviceList(updates.devices);
  }
  await storage.put(userContactsKey(uid), JSON.stringify(next));
  return next;
}

/** Someone's own name for a device. Empty means it has none, so its registered name is shown. */
export function cleanDeviceName(name) {
  const clean = String(name ?? "")
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  // By whole characters, so an emoji at the end is never cut in half
  return [...clean].slice(0, 64).join("").trim();
}

export function normalizeDeviceList(devices = []) {
  if (!Array.isArray(devices)) return [];
  return devices
    .filter((d) => d && typeof d === "object" && String(d.token || "").trim())
    .slice(0, 15)
    .map((d) => ({
      ...d,
      token: String(d.token).trim(),
      enabled: d.enabled !== false
    }));
}
