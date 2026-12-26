// server/src/settings-tests.js
// Live connectivity probes and end-to-end delivery tests for the 4-screen Settings APIs:
//   - POST /api/admin/feeds/:id/test
//   - POST /api/admin/dispatchers/:id/test
//   - POST /api/me/contacts/:method/test
//
// Write-only secrets contract: diagnostics NEVER echo raw API keys, bot tokens, passwords, or private keys.

import { fetchPinnedWithTimeout, fetchWithTimeout } from "./http.js";
import { validateAwsRegion, validateOutboundHostPinned, validateOutboundUrlPinned } from "./security/outbound.js";
import { getGoogleAccessToken, parseFirebaseServiceAccount, sendFcmTieredDeviceNotification } from "./dispatch/fcm.js";
import { dispatchEmail } from "./dispatch/email.js";
import { sendTelegramMessage } from "./dispatch/telegram.js";
import { sendWhatsAppMessage } from "./dispatch/whatsapp.js";
import { sendSignalMessage } from "./dispatch/signal.js";
import { isAdminUser } from "./config.js";
import { ALERTING_FEED_IDS } from "./hazard-catalog.js";
import { CONTACT_METHODS, adaptSystemDispatchersToRuntimeChannels } from "./settings-store.js";

const FEED_PROBE_TIMEOUT_MS = 5000;
const DISPATCHER_PROBE_TIMEOUT_MS = 6000;

const FEED_PROBE_DEFS = Object.freeze({
  nws: {
    url: "https://api.weather.gov/alerts/active?limit=1",
    method: "GET",
    host: "api.weather.gov"
  },
  usgs: {
    url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson",
    method: "HEAD",
    host: "earthquake.usgs.gov"
  },
  nhc: {
    url: "https://www.nhc.noaa.gov/CurrentStorms.json",
    method: "HEAD",
    host: "www.nhc.noaa.gov"
  },
  nifc: {
    url: "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0?f=json",
    method: "HEAD",
    host: "services3.arcgis.com"
  },
  spc: {
    url: "https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson",
    method: "HEAD",
    host: "www.spc.noaa.gov"
  },
  wpc: {
    url: "https://www.wpc.ncep.noaa.gov/qpf/ero_day1.geojson",
    method: "HEAD",
    host: "www.wpc.ncep.noaa.gov"
  },
  tsunami: {
    url: "https://api.weather.gov/alerts/active?event=Tsunami%20Warning&limit=1",
    method: "GET",
    host: "api.weather.gov"
  },
  space: {
    url: "https://services.swpc.noaa.gov/products/alerts.json",
    method: "HEAD",
    host: "services.swpc.noaa.gov"
  },
  gdelt: {
    url: "https://api.gdeltproject.org/api/v2/doc/doc?query=weather&mode=artlist&maxrecords=1&format=json",
    method: "GET",
    host: "api.gdeltproject.org"
  }
});

function buildResult({ httpStatus = 200, success, status, startedAt, message, error = null, extra = {} }) {
  return {
    httpStatus,
    body: {
      ...extra,
      success: Boolean(success),
      status,
      latencyMs: Math.max(0, Date.now() - startedAt),
      checkedAt: new Date().toISOString(),
      message,
      error: error ? String(error) : null
    }
  };
}

function sanitizeErrorMessage(err, secrets = []) {
  let msg = err?.name === "AbortError" ? "Request timed out." : String(err?.message || err || "Unknown error");
  for (const secret of secrets) {
    if (secret && String(secret).trim().length >= 4) {
      msg = msg.split(String(secret).trim()).join("[REDACTED]");
    }
  }
  return msg.slice(0, 260);
}

async function sha256Hex(data) {
  const enc = new TextEncoder();
  const hash = await crypto.subtle.digest("SHA-256", typeof data === "string" ? enc.encode(data) : data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256(key, data) {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    typeof key === "string" ? enc.encode(key) : key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return await crypto.subtle.sign("HMAC", cryptoKey, typeof data === "string" ? enc.encode(data) : data);
}

async function getAwsSignatureKey(secretKey, dateStamp, regionName, serviceName) {
  const kDate = await hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = await hmacSha256(kDate, regionName);
  const kService = await hmacSha256(kRegion, serviceName);
  return await hmacSha256(kService, "aws4_request");
}

async function probeSesAccount({ accessKeyId, secretAccessKey, sessionToken = "", region = "us-east-1" }) {
  const validRegion = validateAwsRegion(region);
  const host = `email.${validRegion}.amazonaws.com`;
  const canonicalUri = "/v2/email/account";
  const endpoint = `https://${host}${canonicalUri}`;
  const service = "ses";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex("");

  let canonicalHeaders = `host:${host}\nx-amz-date:${amzDate}\n`;
  let signedHeaders = "host;x-amz-date";
  if (sessionToken) {
    canonicalHeaders = `host:${host}\nx-amz-date:${amzDate}\nx-amz-security-token:${sessionToken}\n`;
    signedHeaders = "host;x-amz-date;x-amz-security-token";
  }

  const canonicalRequest = `GET\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const canonicalRequestHash = await sha256Hex(canonicalRequest);
  const credentialScope = `${dateStamp}/${validRegion}/${service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${canonicalRequestHash}`;
  const signingKey = await getAwsSignatureKey(secretAccessKey, dateStamp, validRegion, service);
  const signatureBytes = await hmacSha256(signingKey, stringToSign);
  const signatureHex = Array.from(new Uint8Array(signatureBytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const headers = {
    Host: host,
    "X-Amz-Date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signatureHex}`
  };
  if (sessionToken) {
    headers["X-Amz-Security-Token"] = sessionToken;
  }

  return await fetchWithTimeout(endpoint, { method: "GET", headers, redirect: "error" }, DISPATCHER_PROBE_TIMEOUT_MS);
}

/**
 * Probes an upstream alerting feed endpoint with a short timeout.
 */
export async function probeFeedEndpoint(feedId, sysFeeds = {}, env = {}) {
  const startedAt = Date.now();
  const id = String(feedId || "")
    .trim()
    .toLowerCase();

  if (!ALERTING_FEED_IDS.includes(id)) {
    return buildResult({
      httpStatus: 404,
      success: false,
      status: "error",
      startedAt,
      message: `Unknown feed ID: ${id}`,
      error: "unknown_feed",
      extra: { feedId: id }
    });
  }

  const contactEmail = sysFeeds.nws?.contactEmail || env.NWS_CONTACT_EMAIL || "ops@mission-control.local";
  const userAgent = `MissionControlAlerts/1.0 (${contactEmail})`;

  // AirNow requires an API key
  if (id === "airnow") {
    const apiKey = String(sysFeeds.airnow?.apiKey || env.AIRNOW_API_KEY || "").trim();
    if (!apiKey) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Missing AirNow API key. Add a key in Configure and retry.",
        error: "missing_airnow_api_key",
        extra: { feedId: id }
      });
    }
    try {
      const url = `https://www.airnowapi.org/aq/observation/zipCode/current/?format=application/json&zipCode=20001&distance=25&API_KEY=${encodeURIComponent(apiKey)}`;
      const res = await fetchWithTimeout(
        url,
        { method: "GET", headers: { "User-Agent": userAgent, Accept: "application/json" } },
        FEED_PROBE_TIMEOUT_MS
      );
      if (!res.ok) {
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message:
            res.status === 401 || res.status === 403
              ? `AirNow rejected API key (HTTP ${res.status}). Check your key in Configure.`
              : `AirNow returned HTTP ${res.status}.`,
          error: `http_${res.status}`,
          extra: { feedId: id, httpStatusCode: res.status }
        });
      }
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `HTTP ${res.status} OK from www.airnowapi.org`,
        extra: { feedId: id, httpStatusCode: res.status }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [apiKey]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `AirNow probe failed: ${safeMsg}`,
        error: safeMsg,
        extra: { feedId: id }
      });
    }
  }

  // IPAWS: validate custom feedUrl (if set) or OpenFEMA endpoint
  if (id === "ipaws") {
    const customUrl = String(sysFeeds.ipaws?.feedUrl || env.IPAWS_OPEN_URL || "").trim();
    const targetUrl = customUrl || "https://www.fema.gov/api/open/v1/IpawsArchivedAlerts?$top=1";
    try {
      let res;
      let hostLabel = "www.fema.gov";
      if (customUrl) {
        const pinned = await validateOutboundUrlPinned(customUrl, {
          label: "IPAWS feed URL",
          allowHttp: false
        });
        hostLabel = pinned.hostname;
        res = await fetchPinnedWithTimeout(
          pinned.href,
          { method: "HEAD", headers: { "User-Agent": userAgent }, redirect: "error", lookup: pinned.lookup },
          FEED_PROBE_TIMEOUT_MS
        );
        if (res.status === 405 || res.status === 501) {
          res = await fetchPinnedWithTimeout(
            pinned.href,
            { method: "GET", headers: { "User-Agent": userAgent }, redirect: "error", lookup: pinned.lookup },
            FEED_PROBE_TIMEOUT_MS
          );
        }
      } else {
        res = await fetchWithTimeout(
          targetUrl,
          { method: "GET", headers: { "User-Agent": userAgent, Accept: "application/json" } },
          FEED_PROBE_TIMEOUT_MS
        );
      }

      if (!res.ok) {
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message: `HTTP ${res.status} from ${hostLabel}`,
          error: `http_${res.status}`,
          extra: { feedId: id, httpStatusCode: res.status }
        });
      }
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `HTTP ${res.status} OK from ${hostLabel}`,
        extra: { feedId: id, httpStatusCode: res.status }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err);
      const isPolicyErr = /blocked|private|https|invalid|host/i.test(safeMsg);
      return buildResult({
        httpStatus: isPolicyErr ? 400 : 502,
        success: false,
        status: isPolicyErr ? "misconfigured" : "error",
        startedAt,
        message: `IPAWS probe failed: ${safeMsg}`,
        error: safeMsg,
        extra: { feedId: id }
      });
    }
  }

  // Standard public hazard feed probes
  const def = FEED_PROBE_DEFS[id];
  if (!def) {
    return buildResult({
      httpStatus: 404,
      success: false,
      status: "error",
      startedAt,
      message: `No probe endpoint defined for feed: ${id}`,
      error: "no_probe_defined",
      extra: { feedId: id }
    });
  }

  try {
    const headers = {
      "User-Agent": userAgent,
      Accept: id === "nws" || id === "tsunami" ? "application/geo+json, application/json" : "application/json"
    };
    let res = await fetchWithTimeout(def.url, { method: def.method, headers }, FEED_PROBE_TIMEOUT_MS);
    if (def.method === "HEAD" && (res.status === 405 || res.status === 501)) {
      res = await fetchWithTimeout(def.url, { method: "GET", headers }, FEED_PROBE_TIMEOUT_MS);
    }

    if (!res.ok) {
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `HTTP ${res.status} from ${def.host}`,
        error: `http_${res.status}`,
        extra: { feedId: id, httpStatusCode: res.status }
      });
    }

    return buildResult({
      httpStatus: 200,
      success: true,
      status: "ok",
      startedAt,
      message: `HTTP ${res.status} OK from ${def.host}`,
      extra: { feedId: id, httpStatusCode: res.status }
    });
  } catch (err) {
    const safeMsg = sanitizeErrorMessage(err);
    return buildResult({
      httpStatus: 502,
      success: false,
      status: "error",
      startedAt,
      message: `${id.toUpperCase()} probe failed: ${safeMsg}`,
      error: safeMsg,
      extra: { feedId: id }
    });
  }
}

/**
 * Verifies admin outbound dispatcher gateway credentials without spamming end users.
 */
export async function testDispatcherGateway(dispatcherId, sysDispatchers = {}, env = {}) {
  const startedAt = Date.now();
  const id = String(dispatcherId || "")
    .trim()
    .toLowerCase();
  const validIds = ["push", "email", "telegram", "whatsapp", "signal"];

  if (!validIds.includes(id)) {
    return buildResult({
      httpStatus: 404,
      success: false,
      status: "error",
      startedAt,
      message: `Unknown dispatcher ID: ${id}`,
      error: "unknown_dispatcher",
      extra: { dispatcherId: id }
    });
  }

  if (id === "push") {
    const rawSa = sysDispatchers.push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT;
    const sa = parseFirebaseServiceAccount(rawSa);
    if (!sa || !sa.project_id || !sa.client_email || !sa.private_key) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Missing or invalid Firebase service account JSON. Add credentials in Configure.",
        error: "missing_firebase_service_account",
        extra: { dispatcherId: id }
      });
    }
    try {
      const token = await getGoogleAccessToken(sa);
      if (!token) {
        throw new Error("OAuth2 token exchange returned empty token.");
      }
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Firebase OAuth2 token issued for project ${sa.project_id}`,
        extra: { dispatcherId: id, projectId: sa.project_id }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [sa.private_key]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `Firebase OAuth2 check failed: ${safeMsg}`,
        error: safeMsg,
        extra: { dispatcherId: id }
      });
    }
  }

  if (id === "telegram") {
    const botToken = String(env.TELEGRAM_BOT_TOKEN || sysDispatchers.telegram?.botToken || "").trim();
    if (!botToken) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Missing Telegram bot token. Add a bot token in Configure and retry.",
        error: "missing_telegram_token",
        extra: { dispatcherId: id }
      });
    }
    try {
      const res = await fetchWithTimeout(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getMe`,
        { method: "GET" },
        DISPATCHER_PROBE_TIMEOUT_MS
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message: `Telegram getMe failed (HTTP ${res.status}): ${sanitizeErrorMessage(data?.description || "Unauthorized", [botToken])}`,
          error: `http_${res.status}`,
          extra: { dispatcherId: id }
        });
      }
      const handle = data?.result?.username ? `@${data.result.username}` : "bot";
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Telegram bot verified (${handle})`,
        extra: { dispatcherId: id }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [botToken]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `Telegram probe failed: ${safeMsg}`,
        error: safeMsg,
        extra: { dispatcherId: id }
      });
    }
  }

  if (id === "whatsapp") {
    const accessToken = String(
      env.WHATSAPP_TOKEN ||
        env.WHATSAPP_SYSTEM_USER_TOKEN ||
        sysDispatchers.whatsapp?.accessToken ||
        sysDispatchers.whatsapp?.systemUserToken ||
        ""
    ).trim();
    const phoneNumberId = String(env.WHATSAPP_PHONE_NUMBER_ID || sysDispatchers.whatsapp?.phoneNumberId || "").trim();
    if (!accessToken || !phoneNumberId) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Missing WhatsApp Phone Number ID or Access Token. Add credentials in Configure.",
        error: "missing_whatsapp_credentials",
        extra: { dispatcherId: id }
      });
    }
    try {
      const res = await fetchWithTimeout(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${accessToken}` }
        },
        DISPATCHER_PROBE_TIMEOUT_MS
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const apiMsg = sanitizeErrorMessage(data?.error?.message || `HTTP ${res.status}`, [accessToken]);
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message: `WhatsApp Graph check failed: ${apiMsg}`,
          error: `http_${res.status}`,
          extra: { dispatcherId: id }
        });
      }
      const label = data?.verified_name || data?.display_phone_number || phoneNumberId;
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `WhatsApp Cloud API verified (${label})`,
        extra: { dispatcherId: id }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [accessToken]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `WhatsApp probe failed: ${safeMsg}`,
        error: safeMsg,
        extra: { dispatcherId: id }
      });
    }
  }

  if (id === "signal") {
    const apiUrl = String(env.SIGNAL_API_URL || sysDispatchers.signal?.apiUrl || "").trim();
    const senderNumber = String(env.SIGNAL_NUMBER || sysDispatchers.signal?.senderNumber || "").trim();
    const apiToken = String(env.SIGNAL_API_TOKEN || sysDispatchers.signal?.apiToken || "").trim();
    if (!apiUrl || !senderNumber) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Missing Signal REST API URL or sender number. Add details in Configure.",
        error: "missing_signal_config",
        extra: { dispatcherId: id }
      });
    }
    try {
      const aboutUrl = `${apiUrl.replace(/\/+$/, "")}/v1/about`;
      const pinned = await validateOutboundUrlPinned(aboutUrl, {
        label: "Signal REST API URL",
        allowHttp: true
      });
      const headers = apiToken ? { Authorization: `Bearer ${apiToken}` } : {};
      const res = await fetchPinnedWithTimeout(
        pinned.href,
        { method: "GET", headers, redirect: "error", lookup: pinned.lookup },
        DISPATCHER_PROBE_TIMEOUT_MS
      );
      if (!res.ok) {
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message: `Signal REST gateway returned HTTP ${res.status}`,
          error: `http_${res.status}`,
          extra: { dispatcherId: id }
        });
      }
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Signal REST gateway reachable (${pinned.hostname})`,
        extra: { dispatcherId: id }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [apiToken]);
      const isPolicyErr = /blocked|private|invalid|host|scheme/i.test(safeMsg);
      return buildResult({
        httpStatus: isPolicyErr ? 400 : 502,
        success: false,
        status: isPolicyErr ? "misconfigured" : "error",
        startedAt,
        message: `Signal probe failed: ${safeMsg}`,
        error: safeMsg,
        extra: { dispatcherId: id }
      });
    }
  }

  // Email gateway readiness check
  const em = sysDispatchers.email || {};
  const provider = String(em.provider || "ses").toLowerCase();
  const fromAddr = String(em.from || env.EMAIL_FROM || "").trim();
  if (!fromAddr) {
    return buildResult({
      httpStatus: 400,
      success: false,
      status: "misconfigured",
      startedAt,
      message: "Missing Email From address. Configure a verified sender address and retry.",
      error: "missing_email_from",
      extra: { dispatcherId: id, provider }
    });
  }

  if (provider === "ses") {
    const accessKeyId = String(env.AWS_ACCESS_KEY_ID || em.sesKeyId || "").trim();
    const secretAccessKey = String(env.AWS_SECRET_ACCESS_KEY || em.sesSecret || "").trim();
    const region = String(em.sesRegion || env.AWS_REGION || "us-east-1").trim();
    if (!accessKeyId || !secretAccessKey) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Missing Amazon SES Access Key ID or Secret Access Key.",
        error: "missing_ses_credentials",
        extra: { dispatcherId: id, provider }
      });
    }
    try {
      const res = await probeSesAccount({
        accessKeyId,
        secretAccessKey,
        sessionToken: env.AWS_SESSION_TOKEN || "",
        region
      });
      if (!res.ok) {
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message: `Amazon SES account check failed (HTTP ${res.status}). Verify IAM credentials and region.`,
          error: `http_${res.status}`,
          extra: { dispatcherId: id, provider }
        });
      }
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Amazon SES verified in ${region} (sender ${fromAddr})`,
        extra: { dispatcherId: id, provider }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [accessKeyId, secretAccessKey]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `Amazon SES probe failed: ${safeMsg}`,
        error: safeMsg,
        extra: { dispatcherId: id, provider }
      });
    }
  }

  if (provider === "resend" || provider === "sendgrid" || provider === "postmark") {
    const apiKey =
      provider === "resend"
        ? String(env.RESEND_API_KEY || em.resendKey || "").trim()
        : provider === "sendgrid"
          ? String(env.SENDGRID_API_KEY || em.sendgridKey || "").trim()
          : String(env.POSTMARK_SERVER_TOKEN || em.postmarkKey || "").trim();
    if (!apiKey) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: `Missing ${provider.toUpperCase()} API key. Add a key in Configure and retry.`,
        error: `missing_${provider}_key`,
        extra: { dispatcherId: id, provider }
      });
    }
    const probeMap = {
      resend: {
        url: "https://api.resend.com/domains",
        headers: { Authorization: `Bearer ${apiKey}` },
        label: "Resend"
      },
      sendgrid: {
        url: "https://api.sendgrid.com/v3/user/profile",
        headers: { Authorization: `Bearer ${apiKey}` },
        label: "SendGrid"
      },
      postmark: {
        url: "https://api.postmarkapp.com/server",
        headers: { Accept: "application/json", "X-Postmark-Server-Token": apiKey },
        label: "Postmark"
      }
    };
    const cfg = probeMap[provider];
    try {
      const res = await fetchWithTimeout(cfg.url, { method: "GET", headers: cfg.headers }, DISPATCHER_PROBE_TIMEOUT_MS);
      if (!res.ok) {
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message: `${cfg.label} API check failed (HTTP ${res.status}). Check your API key in Configure.`,
          error: `http_${res.status}`,
          extra: { dispatcherId: id, provider }
        });
      }
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `${cfg.label} API credentials verified (sender ${fromAddr})`,
        extra: { dispatcherId: id, provider }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [apiKey]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `${cfg.label} probe failed: ${safeMsg}`,
        error: safeMsg,
        extra: { dispatcherId: id, provider }
      });
    }
  }

  if (provider === "smtp") {
    const host = String(env.SMTP_HOST || em.smtpHost || "").trim();
    const port = Number(em.smtpPort || env.SMTP_PORT || 587);
    const pass = String(env.SMTP_PASS || em.smtpPass || "").trim();
    const user = String(env.SMTP_USER || em.smtpUser || "").trim();
    if (!host || (!pass && !user)) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Missing SMTP host or credentials. Complete SMTP settings in Configure.",
        error: "missing_smtp_config",
        extra: { dispatcherId: id, provider }
      });
    }
    try {
      await validateOutboundHostPinned(host, { label: "SMTP host" });
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `SMTP host ${host}:${port} validated (sender ${fromAddr})`,
        extra: { dispatcherId: id, provider }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [pass]);
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: `SMTP host check failed: ${safeMsg}`,
        error: safeMsg,
        extra: { dispatcherId: id, provider }
      });
    }
  }

  return buildResult({
    httpStatus: 400,
    success: false,
    status: "misconfigured",
    startedAt,
    message: `Unsupported email provider: ${provider}`,
    error: "unsupported_email_provider",
    extra: { dispatcherId: id, provider }
  });
}

/**
 * Sends a real end-to-end test notification to one of the user's configured contact methods.
 */
export async function testUserContactMethod(
  method,
  { env = {}, currentUser = null, runtimeConfig = null, contacts = null, sysDispatchers = null } = {}
) {
  const startedAt = Date.now();
  const normalized = String(method || "")
    .trim()
    .toLowerCase();
  const validMethods = ["push", ...CONTACT_METHODS];

  if (!validMethods.includes(normalized)) {
    return buildResult({
      httpStatus: 404,
      success: false,
      status: "error",
      startedAt,
      message: `Unknown contact method: ${normalized}`,
      error: "unknown_contact_method",
      extra: { method: normalized }
    });
  }

  const adapted = adaptSystemDispatchersToRuntimeChannels(sysDispatchers || {}, runtimeConfig?.channels || {});

  if (normalized === "push") {
    const devices = Array.isArray(contacts?.devices)
      ? contacts.devices.filter((d) => d?.token && d.enabled !== false)
      : [];
    if (devices.length === 0) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "No active registered devices found. Install and sign into the mobile app first.",
        error: "no_registered_devices",
        extra: { method: normalized }
      });
    }
    const sa = parseFirebaseServiceAccount(adapted.push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT);
    if (!sa) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Firebase push gateway is not configured by your administrator.",
        error: "push_gateway_unconfigured",
        extra: { method: normalized }
      });
    }
    try {
      const results = [];
      for (const dev of devices) {
        const r = await sendFcmTieredDeviceNotification(
          sa,
          dev,
          {
            title: "Mission Control — Test Notification",
            body: "Your connected mobile device is receiving live hazard alerts."
          },
          { event: "System Test", source: "system", dispatchType: "test", tier: "standard" },
          { tierKey: "standard", tierConfig: { androidChannelId: "nws_standard", iosInterruptionLevel: "active" } }
        );
        results.push(r);
      }
      const okCount = results.filter((r) => r?.success !== false).length;
      if (okCount === 0) {
        return buildResult({
          httpStatus: 502,
          success: false,
          status: "error",
          startedAt,
          message: `Push delivery failed for all ${devices.length} device(s).`,
          error: results[0]?.error || "fcm_delivery_failed",
          extra: { method: normalized }
        });
      }
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Test push delivered to ${okCount} of ${devices.length} device(s)`,
        extra: { method: normalized, delivered: okCount, total: devices.length }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [sa.private_key]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `Push test failed: ${safeMsg}`,
        error: safeMsg,
        extra: { method: normalized }
      });
    }
  }

  const entry = contacts?.[normalized] || {};
  const isAdmin = isAdminUser(currentUser, false);
  let destination = String(entry.destination || "").trim();

  if (normalized === "email" && !isAdmin) {
    const accountEmail = String(currentUser?.email || "").trim();
    if (!accountEmail || accountEmail.includes(",")) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "No valid verified account email address is available for testing.",
        error: "missing_destination",
        extra: { method: normalized }
      });
    }
    destination = accountEmail;
  }

  if (!destination) {
    return buildResult({
      httpStatus: 400,
      success: false,
      status: "misconfigured",
      startedAt,
      message: `No ${normalized} destination saved. Enter a destination and save before testing.`,
      error: "missing_destination",
      extra: { method: normalized }
    });
  }

  if (sysDispatchers?.[normalized]?.enabled === false) {
    return buildResult({
      httpStatus: 400,
      success: false,
      status: "misconfigured",
      startedAt,
      message: `${normalized.toUpperCase()} dispatcher is currently disabled by your administrator.`,
      error: "dispatcher_disabled",
      extra: { method: normalized }
    });
  }

  const testMessage = `✅ Mission Control Alerts — Live test for ${currentUser?.email || currentUser?.uid || "your account"}. Your ${normalized.toUpperCase()} contact method is active.`;

  if (normalized === "email") {
    try {
      const emailConfig = {
        ...(runtimeConfig || {}),
        channels: {
          ...adapted,
          email: {
            ...adapted.email,
            enabled: true,
            recipients: destination,
            allowEnvRecipientsFallback: false
          }
        }
      };
      await dispatchEmail(env, emailConfig, {
        ...(isAdmin ? {} : { to: [destination] }),
        subject: "✅ Mission Control Alerts — Test Email",
        text: testMessage,
        html: `<div style="font-family: sans-serif; max-width: 540px; padding: 16px;"><h3>✅ Mission Control Alerts — Test Email</h3><p>${testMessage}</p></div>`
      });
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Test email sent to ${destination}`,
        extra: { method: normalized }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [
        adapted.email?.secretAccessKey,
        adapted.email?.pass,
        adapted.email?.apiKey
      ]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `Email test failed: ${safeMsg}`,
        error: safeMsg,
        extra: { method: normalized }
      });
    }
  }

  if (normalized === "telegram") {
    const botToken = String(env.TELEGRAM_BOT_TOKEN || adapted.telegram?.botToken || "").trim();
    if (!botToken) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Telegram bot gateway is not configured by your administrator.",
        error: "missing_telegram_token",
        extra: { method: normalized }
      });
    }
    try {
      await sendTelegramMessage(botToken, destination, testMessage);
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Test Telegram message sent to chat ${destination}`,
        extra: { method: normalized }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [botToken]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `Telegram test failed: ${safeMsg}`,
        error: safeMsg,
        extra: { method: normalized }
      });
    }
  }

  if (normalized === "whatsapp") {
    const token = String(
      env.WHATSAPP_TOKEN ||
        env.WHATSAPP_SYSTEM_USER_TOKEN ||
        adapted.whatsapp?.accessToken ||
        adapted.whatsapp?.systemUserToken ||
        ""
    ).trim();
    const phoneNumberId = String(env.WHATSAPP_PHONE_NUMBER_ID || adapted.whatsapp?.phoneNumberId || "").trim();
    if (!token || !phoneNumberId) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "WhatsApp gateway is not configured by your administrator.",
        error: "missing_whatsapp_credentials",
        extra: { method: normalized }
      });
    }
    try {
      await sendWhatsAppMessage(token, phoneNumberId, destination, testMessage);
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Test WhatsApp message sent to ${destination}`,
        extra: { method: normalized }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [token]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `WhatsApp test failed: ${safeMsg}`,
        error: safeMsg,
        extra: { method: normalized }
      });
    }
  }

  if (normalized === "signal") {
    const apiUrl = String(env.SIGNAL_API_URL || adapted.signal?.apiUrl || "").trim();
    const sender = String(env.SIGNAL_NUMBER || adapted.signal?.senderNumber || "").trim();
    const apiToken = String(env.SIGNAL_API_TOKEN || adapted.signal?.apiToken || "").trim();
    if (!apiUrl || !sender) {
      return buildResult({
        httpStatus: 400,
        success: false,
        status: "misconfigured",
        startedAt,
        message: "Signal REST gateway is not configured by your administrator.",
        error: "missing_signal_config",
        extra: { method: normalized }
      });
    }
    try {
      await sendSignalMessage(apiUrl, sender, destination, apiToken, testMessage);
      return buildResult({
        httpStatus: 200,
        success: true,
        status: "ok",
        startedAt,
        message: `Test Signal message sent to ${destination}`,
        extra: { method: normalized }
      });
    } catch (err) {
      const safeMsg = sanitizeErrorMessage(err, [apiToken]);
      return buildResult({
        httpStatus: 502,
        success: false,
        status: "error",
        startedAt,
        message: `Signal test failed: ${safeMsg}`,
        error: safeMsg,
        extra: { method: normalized }
      });
    }
  }

  return buildResult({
    httpStatus: 400,
    success: false,
    status: "error",
    startedAt,
    message: `Unsupported contact method: ${normalized}`,
    error: "unsupported_contact_method",
    extra: { method: normalized }
  });
}
