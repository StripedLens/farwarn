// server/src/dispatch/fcm.js
// Ponytail: Native Web Crypto RS256 signer for Google Service Account + FCM v1 sender. Zero dependencies.

import { createHttpError, FETCH_TIMEOUTS, fetchWithRetry } from "../http.js";

let cachedAccessToken = null;
let tokenExpiresAt = 0;
let cachedTokenAccountKey = null;
let inflightTokenPromise = null;
let inflightTokenAccountKey = null;
const cryptoKeyCache = new Map();

export function _resetFcmTokenCache({ clearCryptoKey = true } = {}) {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  cachedTokenAccountKey = null;
  inflightTokenPromise = null;
  inflightTokenAccountKey = null;
  if (clearCryptoKey) {
    cryptoKeyCache.clear();
  }
}

/**
 * Parses a Firebase service account from a JSON string or pre-parsed object.
 * Returns null when missing or malformed.
 */
export function parseFirebaseServiceAccount(rawServiceAccount) {
  if (!rawServiceAccount) return null;
  if (typeof rawServiceAccount === "string") {
    try {
      const parsed = JSON.parse(rawServiceAccount);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return typeof rawServiceAccount === "object" && !Array.isArray(rawServiceAccount) ? rawServiceAccount : null;
}

export function normalizeHazardTag(eventName = "") {
  const slug = String(eventName || "hazard")
    .toLowerCase()
    .replace(/^(new|extended|all-clear|cancelled|hazard alert|reminder):?\s*/i, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return `hazard_${slug || "alert"}`;
}

const LEVEL_ACCENT_COLORS = Object.freeze({
  critical: "#EF4444",
  extreme: "#EF4444",
  urgent: "#F59E0B",
  high: "#F59E0B",
  standard: "#3B82F6",
  medium: "#3B82F6",
  subtle: "#8FA898",
  low: "#8FA898",
  all_clear: "#10B981"
});

export function resolveHazardNotificationVisual(
  eventName = "",
  source = "",
  levelKey = "standard",
  dispatchType = "new"
) {
  const dtype = String(dispatchType || "new").toLowerCase();
  if (dtype === "all-clear" || dtype === "all_clear" || dtype === "ended") {
    return { icon: "ic_hazard_allclear", color: LEVEL_ACCENT_COLORS.all_clear };
  }
  const ev = String(eventName || "").toLowerCase();
  const src = String(source || "").toLowerCase();
  let icon = "ic_stat_region_alerts";
  if (ev.includes("tornado") || ev.includes("funnel") || ev.includes("severe thunderstorm")) icon = "ic_hazard_tornado";
  else if (ev.includes("tsunami") || ev.includes("flood") || ev.includes("tide") || ev.includes("surge"))
    icon = "ic_hazard_flood";
  else if (
    ev.includes("hurricane") ||
    ev.includes("tropical") ||
    ev.includes("cyclone") ||
    ev.includes("disturbance") ||
    src === "nhc"
  )
    icon = "ic_hazard_tropical";
  else if (ev.includes("fire") || ev.includes("red flag") || src === "nifc") icon = "ic_hazard_fire";
  else if (ev.includes("earthquake") || ev.includes("seismic") || src === "usgs") icon = "ic_hazard_quake";
  else if (
    ev.includes("blizzard") ||
    ev.includes("winter") ||
    ev.includes("ice") ||
    ev.includes("freeze") ||
    ev.includes("frost") ||
    ev.includes("snow")
  )
    icon = "ic_hazard_winter";
  else if (ev.includes("wind") || ev.includes("gale") || ev.includes("marine")) icon = "ic_hazard_wind";
  else if (ev.includes("rainfall") || ev.includes("rain") || src === "wpc") icon = "ic_hazard_rain";
  else if (
    ev.includes("air") ||
    ev.includes("smoke") ||
    ev.includes("heat") ||
    ev.includes("geomagnetic") ||
    src === "airnow" ||
    src === "space"
  )
    icon = "ic_hazard_air";
  const color = LEVEL_ACCENT_COLORS[String(levelKey || "standard").toLowerCase()] || LEVEL_ACCENT_COLORS.standard;
  return { icon, color };
}

function buildFcmBaseDataPayload(dataTokens = {}, overrides = {}) {
  const hazardTag = dataTokens.tag || normalizeHazardTag(dataTokens.event || "");
  return {
    aid: String(dataTokens.alertId || ""),
    ev: String(dataTokens.event || ""),
    src: String(dataTokens.source || ""),
    sev: String(dataTokens.severity || ""),
    rc: String(dataTokens.riskCode || ""),
    hd: String(dataTokens.headline || "").slice(0, 240),
    facs: String(dataTokens.facilityIds || ""),
    facNames: String(dataTokens.facNames || "").slice(0, 180),
    area: String(dataTokens.area || "").slice(0, 80),
    instr: String(dataTokens.instr || "").slice(0, 180),
    tw: String(dataTokens.timeWindow || dataTokens.tw || "").slice(0, 64),
    tag: String(hazardTag).slice(0, 48),
    grp: String(dataTokens.groupId || ""),
    exp: String(dataTokens.expires || ""),
    dtype: String(dataTokens.dispatchType || "new"),
    tier: String(dataTokens.tier || "standard"),
    ...overrides
  };
}

function getServiceAccountKey(serviceAccount) {
  const { client_email, private_key } = serviceAccount || {};
  if (!client_email || !private_key) return null;
  return `${client_email}\0${private_key}`;
}

function invalidateCachedGoogleAccessToken(serviceAccount, rejectedToken) {
  if (!rejectedToken) return false;
  const accountKey = getServiceAccountKey(serviceAccount);
  if (!accountKey) return false;
  if (cachedAccessToken === rejectedToken && cachedTokenAccountKey === accountKey) {
    cachedAccessToken = null;
    tokenExpiresAt = 0;
    cachedTokenAccountKey = null;
    return true;
  }
  return false;
}

async function postFcmV1Message(serviceAccount, message) {
  const projectId = serviceAccount.project_id;
  const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
  const body = JSON.stringify({ message });

  const sendWithToken = (accessToken) =>
    fetchWithRetry(
      url,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body
      },
      FETCH_TIMEOUTS.dispatch
    );

  const accessToken = await getGoogleAccessToken(serviceAccount);
  const res = await sendWithToken(accessToken);

  if (res.status !== 401) {
    return res;
  }

  res.body?.cancel?.().catch(() => {});
  invalidateCachedGoogleAccessToken(serviceAccount, accessToken);
  const refreshedToken = await getGoogleAccessToken(serviceAccount);
  return await sendWithToken(refreshedToken);
}

function base64UrlEncode(bufferOrString) {
  let base64;
  if (typeof bufferOrString === "string") {
    base64 = btoa(bufferOrString);
  } else {
    const bytes = new Uint8Array(bufferOrString);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    base64 = btoa(binary);
  }
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToBinary(pem) {
  const cleanPem = pem
    .replace(/\\n/g, "")
    .replace(/-----BEGIN[ A-Z0-9_-]+-----/g, "")
    .replace(/-----END[ A-Z0-9_-]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(cleanPem);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/** Whether an error means Google refused FarWarn's messaging key, not one phone and not a passing outage. */
export function isKeyRejection(message) {
  const text = String(message || "");
  if (/SENDER_ID_MISMATCH/.test(text)) return false;
  return /token exchange failed HTTP 40[013]|dispatch error HTTP 40[13]\b|Invalid service account/.test(text);
}

/**
 * Generates an OAuth2 access token for Google Cloud APIs using a Service Account private key.
 */
export async function getGoogleAccessToken(serviceAccount) {
  const { client_email, private_key } = serviceAccount || {};
  if (!client_email || !private_key) {
    throw new Error("Invalid service account: missing client_email or private_key");
  }

  const accountKey = getServiceAccountKey(serviceAccount);

  if (cachedAccessToken && cachedTokenAccountKey === accountKey && Date.now() < tokenExpiresAt) {
    return cachedAccessToken;
  }

  if (inflightTokenPromise && inflightTokenAccountKey === accountKey) {
    return inflightTokenPromise;
  }

  const refreshPromise = (async () => {
    try {
      const now = Math.floor(Date.now() / 1000);
      const header = { alg: "RS256", typ: "JWT" };
      const claimSet = {
        iss: client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        exp: now + 3600,
        iat: now
      };

      const encodedHeader = base64UrlEncode(JSON.stringify(header));
      const encodedClaimSet = base64UrlEncode(JSON.stringify(claimSet));
      const unsignedToken = `${encodedHeader}.${encodedClaimSet}`;

      // Reuse imported RSA private key per service account key to skip repeated importKey CPU work
      let cryptoKey = cryptoKeyCache.get(private_key);
      if (!cryptoKey) {
        const keyBuffer = pemToBinary(private_key);
        cryptoKey = await crypto.subtle.importKey(
          "pkcs8",
          keyBuffer,
          { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
          false,
          ["sign"]
        );
        if (cryptoKeyCache.size >= 8) {
          cryptoKeyCache.clear();
        }
        cryptoKeyCache.set(private_key, cryptoKey);
      }

      const signature = await crypto.subtle.sign(
        "RSASSA-PKCS1-v1_5",
        cryptoKey,
        new TextEncoder().encode(unsignedToken)
      );

      const signedJwt = `${unsignedToken}.${base64UrlEncode(signature)}`;

      // Exchange signed JWT for OAuth access token
      const tokenRes = await fetchWithRetry(
        "https://oauth2.googleapis.com/token",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion: signedJwt
          })
        },
        FETCH_TIMEOUTS.dispatch
      );

      if (!tokenRes.ok) {
        const errText = await tokenRes.text();
        throw createHttpError(
          `Google OAuth2 token exchange failed HTTP ${tokenRes.status}: ${errText}`,
          tokenRes.status
        );
      }

      const tokenData = await tokenRes.json();
      cachedAccessToken = tokenData.access_token;
      cachedTokenAccountKey = accountKey;
      tokenExpiresAt = Date.now() + 3000 * 1000; // 50-minute cache
      return cachedAccessToken;
    } finally {
      if (inflightTokenPromise === refreshPromise) {
        inflightTokenPromise = null;
        inflightTokenAccountKey = null;
      }
    }
  })();

  inflightTokenPromise = refreshPromise;
  inflightTokenAccountKey = accountKey;
  return refreshPromise;
}

/**
 * Sends a compact push notification to a topic via FCM v1.
 * Payload is strictly lightweight (~250 bytes) for fast transmission and zero 4KB overruns.
 */
export async function sendFcmCompactNotification(serviceAccount, topic, notification, dataTokens = {}) {
  const res = await postFcmV1Message(serviceAccount, {
    topic: topic || "alerts-all",
    notification: {
      title: String(notification?.title || "").slice(0, 120),
      body: String(notification?.body || "").slice(0, 300)
    },
    data: buildFcmBaseDataPayload(dataTokens, {
      hd: String(dataTokens.headline || "").slice(0, 240)
    })
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw createHttpError(`FCM v1 dispatch error HTTP ${res.status}: ${errBody}`, res.status);
  }

  return await res.json();
}

const ANDROID_CHANNEL_TIER_KEYS = ["subtle", "standard", "urgent", "critical"];
const ANDROID_CHANNEL_ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/;

/**
 * Validates and normalizes an optional per-device Android channel ID map
 * (`{ subtle, standard, urgent, critical }`). Returns `null` when empty or invalid.
 */
export function sanitizeAndroidChannels(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const cleaned = {};
  let count = 0;
  for (const key of ANDROID_CHANNEL_TIER_KEYS) {
    const val = raw[key];
    if (typeof val !== "string") continue;
    const trimmed = val.trim();
    if (!ANDROID_CHANNEL_ID_RE.test(trimmed)) continue;
    cleaned[key] = trimmed;
    count++;
  }
  return count > 0 ? cleaned : null;
}

/**
 * Computes the deterministic 7-field Android NotificationChannel ID matching
 * Flutter's NotificationService.channelIdForTier():
 *   tier_<tier>_<mode>_<sound>_<uriHash>_<vibrate>_<override>_<bypassDnd>
 */
export function buildAndroidChannelId(tierKey = "standard", tierCfg = {}) {
  const rawKey = String(tierKey || "standard").toLowerCase();
  const norm =
    rawKey === "low"
      ? "subtle"
      : rawKey === "medium"
        ? "standard"
        : rawKey === "high"
          ? "urgent"
          : rawKey === "extreme"
            ? "critical"
            : rawKey;
  const mode = String(
    tierCfg.mode || (norm === "subtle" ? "silent" : norm === "critical" ? "alarm" : "notification")
  ).toLowerCase();
  const snd = tierCfg.soundType === "bundled" ? tierCfg.soundId || "double_ping" : tierCfg.soundType || "none";
  const uriHash = "0";
  const vib = tierCfg.vibrate || (norm === "subtle" ? "none" : "once");
  const ovr = tierCfg.overrideSilent ? 1 : 0;
  const dnd = tierCfg.bypassDnd ? 1 : 0;
  return `tier_${norm}_${mode}_${snd}_${uriHash}_${vib}_${ovr}_${dnd}`;
}

/**
 * Sends a tier-aware FCM v1 push directly to a registered mobile device token.
 * - Android Notification mode: Hybrid notification + data payload targeting the user's exact
 *   NotificationChannel so Android OS displays it even under aggressive vendor battery sleep (Samsung One UI).
 * - Android Alarm mode: High-priority data-only payload so Flutter's background isolate wakes
 *   and posts a fullScreenIntent + FLAG_INSISTENT looping alarm.
 * - iOS: APNs alert payload with interruption-level (critical | time-sensitive | active)
 *   and bundled sound + critical volume derived from the user's tier config.
 */
export async function sendFcmTieredDeviceNotification(
  serviceAccount,
  device,
  notification,
  dataTokens = {},
  tierResolution = { tierKey: "medium", tierConfig: null }
) {
  const rawTierKey = String(tierResolution?.tierKey || "standard").toLowerCase();
  const tierKey =
    rawTierKey === "extreme"
      ? "critical"
      : rawTierKey === "high"
        ? "urgent"
        : rawTierKey === "medium"
          ? "standard"
          : rawTierKey === "low"
            ? "subtle"
            : rawTierKey;
  const tierCfg = tierResolution?.tierConfig || {};
  const platform = String(device?.platform || "android").toLowerCase();
  const ttlSeconds = tierResolution?.ttlSeconds || 300;

  const dataPayload = buildFcmBaseDataPayload(dataTokens, {
    hd: String(dataTokens.headline || notification?.body || "").slice(0, 240),
    rc: String(dataTokens.riskCode || ""),
    tier: tierKey,
    title: String(notification?.title || "").slice(0, 120),
    body: String(notification?.body || "").slice(0, 300)
  });

  const message = {
    token: device.token,
    data: dataPayload
  };

  if (platform === "ios") {
    const isCritical = Boolean(tierCfg.overrideSilent || tierCfg.mode === "alarm");
    const isTimeSensitive = !isCritical && Boolean(tierCfg.bypassDnd);
    const soundFile =
      tierCfg.soundType === "none"
        ? null
        : tierCfg.soundType === "bundled" && tierCfg.soundId
          ? `${tierCfg.soundId}.wav`
          : "default";

    const aps = {
      alert: {
        title: String(notification?.title || "Region Alert").slice(0, 120),
        body: String(notification?.body || "").slice(0, 300)
      },
      "interruption-level": isCritical ? "critical" : isTimeSensitive ? "time-sensitive" : "active"
    };

    if (soundFile) {
      aps.sound = isCritical
        ? { critical: 1, name: soundFile, volume: Number(tierCfg.overrideVolume ?? 1.0) }
        : soundFile;
    }

    aps["thread-id"] = "region-alerts-hazards";
    message.apns = {
      headers: {
        "apns-priority": isCritical ? "10" : tierKey === "subtle" ? "5" : "10",
        "apns-push-type": "alert",
        "apns-collapse-id": dataPayload.tag
      },
      payload: { aps }
    };
  } else {
    const isAlarm = tierCfg.mode === "alarm";
    if (isAlarm) {
      // Android Alarm mode: high-priority data-only wakes background isolate for fullScreenIntent + FLAG_INSISTENT
      message.android = {
        priority: "HIGH",
        ttl: "300s"
      };
    } else {
      // Android Notification mode: OS-rendered notification + channel_id + in-place tag consolidation
      const reportedChannelId =
        typeof device?.androidChannels?.[tierKey] === "string" &&
        ANDROID_CHANNEL_ID_RE.test(device.androidChannels[tierKey].trim())
          ? device.androidChannels[tierKey].trim()
          : "";
      const channelId = reportedChannelId || buildAndroidChannelId(tierKey, tierCfg);
      const visual = resolveHazardNotificationVisual(
        dataPayload.ev || notification?.title,
        dataPayload.src,
        tierKey,
        dataPayload.dtype
      );
      message.notification = {
        title: String(notification?.title || "Region Alert").slice(0, 120),
        body: String(notification?.body || "").slice(0, 300)
      };
      message.android = {
        priority: tierKey === "subtle" ? "NORMAL" : "HIGH",
        collapse_key: dataPayload.tag,
        ttl: `${ttlSeconds}s`,
        notification: {
          channel_id: channelId,
          tag: dataPayload.tag,
          icon: visual.icon,
          color: visual.color,
          notification_priority:
            tierKey === "subtle" ? "PRIORITY_LOW" : tierKey === "standard" ? "PRIORITY_DEFAULT" : "PRIORITY_MAX",
          default_sound: tierCfg.soundType === "system" && tierKey !== "subtle"
        }
      };
    }
  }

  const res = await postFcmV1Message(serviceAccount, message);

  if (!res.ok) {
    const errBody = await res.text();
    const isInvalidTokenArg =
      errBody.includes("INVALID_ARGUMENT") &&
      /registration\s+token|not\s+a\s+valid\s+fcm\s+registration\s+token|invalid\s+(?:fcm\s+)?(?:registration\s+)?token|invalid_registration/i.test(
        errBody
      );
    const invalidToken = res.status === 404 || errBody.includes("UNREGISTERED") || isInvalidTokenArg;
    if (invalidToken) {
      // A 404 alone can also mean a wrong project setting, which says nothing about this phone
      const unregistered = errBody.includes("UNREGISTERED") || isInvalidTokenArg;
      return { success: false, invalidToken: true, unregistered, token: device.token, error: errBody };
    }
    if (errBody.includes("INVALID_ARGUMENT")) {
      return { success: false, invalidToken: false, token: device.token, error: errBody };
    }
    throw createHttpError(`FCM v1 device dispatch error HTTP ${res.status}: ${errBody}`, res.status);
  }

  return { success: true, token: device.token, res: await res.json() };
}
