// server/src/dispatch/email.js
// Ponytail: Pluggable email dispatch provider with zero-dependency native Amazon SES (AWS SigV4 via Web Crypto),
// hardened SMTP relay with STARTTLS & multi-recipient delivery, and built-in REST transports (Resend, SendGrid, Postmark).

import { fetchPinnedWithTimeout, fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import {
  isIpLiteral,
  validateAwsRegion,
  validateOutboundHostPinned,
  validateOutboundUrlPinned
} from "../security/outbound.js";

const emailProviders = new Map();

/**
 * Register a pluggable email provider.
 * Allows adding SendGrid, Resend, Postmark, Mailgun, etc. without modifying caller logic.
 */
export function registerEmailProvider(name, handler) {
  emailProviders.set(name.toLowerCase(), handler);
}

// ============================================================================
// 1. AMAZON SES v2 (Zero Dependencies - AWS Signature Version 4 via Web Crypto)
// ============================================================================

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

async function getSignatureKey(secretKey, dateStamp, regionName, serviceName) {
  const kDate = await hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = await hmacSha256(kDate, regionName);
  const kService = await hmacSha256(kRegion, serviceName);
  return await hmacSha256(kService, "aws4_request");
}

export async function signAwsSesRequest({
  accessKeyId,
  secretAccessKey,
  sessionToken = "",
  region = "us-east-1",
  method,
  canonicalUri,
  body = "",
  contentType = "",
  now = new Date()
}) {
  const validRegion = validateAwsRegion(region);
  const host = `email.${validRegion}.amazonaws.com`;
  const endpoint = `https://${host}${canonicalUri}`;
  const service = "ses";

  const requestDate = now instanceof Date ? now : new Date(now);
  const amzDate = requestDate.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const normalizedMethod = String(method || "GET").toUpperCase();
  const normalizedContentType = typeof contentType === "string" ? contentType.trim() : "";
  const normalizedSessionToken = typeof sessionToken === "string" ? sessionToken.trim() : "";
  const payloadHash = await sha256Hex(body);

  // Build sorted canonical headers in strict lexicographical order
  const canonicalHeaderEntries = [];
  if (normalizedContentType) {
    canonicalHeaderEntries.push(["content-type", normalizedContentType]);
  }
  canonicalHeaderEntries.push(["host", host]);
  canonicalHeaderEntries.push(["x-amz-date", amzDate]);
  if (normalizedSessionToken) {
    canonicalHeaderEntries.push(["x-amz-security-token", normalizedSessionToken]);
  }

  const canonicalHeaders = canonicalHeaderEntries.map(([name, value]) => `${name}:${value}\n`).join("");
  const signedHeaders = canonicalHeaderEntries.map(([name]) => name).join(";");

  const canonicalRequest = `${normalizedMethod}\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const canonicalRequestHash = await sha256Hex(canonicalRequest);

  const credentialScope = `${dateStamp}/${validRegion}/${service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${canonicalRequestHash}`;

  const signingKey = await getSignatureKey(secretAccessKey, dateStamp, validRegion, service);
  const signatureBytes = await hmacSha256(signingKey, stringToSign);
  const signatureHex = Array.from(new Uint8Array(signatureBytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const authorizationHeader = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signatureHex}`;

  const headers = {};
  if (normalizedContentType) {
    headers["Content-Type"] = normalizedContentType;
  }
  headers.Host = host;
  headers["X-Amz-Date"] = amzDate;
  headers.Authorization = authorizationHeader;
  if (normalizedSessionToken) {
    headers["X-Amz-Security-Token"] = normalizedSessionToken;
  }

  return { endpoint, headers };
}

export async function sendAmazonSesEmail({
  accessKeyId,
  secretAccessKey,
  sessionToken,
  region = "us-east-1",
  from,
  to,
  subject,
  html,
  text
}) {
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("Amazon SES credentials missing (AWS_ACCESS_KEY_ID or AWS_SECRET_ACCESS_KEY).");
  }

  const toAddresses = Array.isArray(to) ? to : [to];

  const payload = {
    FromEmailAddress: from,
    Destination: {
      ToAddresses: toAddresses
    },
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: {
          Html: html ? { Data: html, Charset: "UTF-8" } : undefined,
          Text: text ? { Data: text, Charset: "UTF-8" } : { Data: subject, Charset: "UTF-8" }
        }
      }
    }
  };

  const payloadStr = JSON.stringify(payload);
  const { endpoint, headers: requestHeaders } = await signAwsSesRequest({
    accessKeyId,
    secretAccessKey,
    sessionToken,
    region,
    method: "POST",
    canonicalUri: "/v2/email/outbound-emails",
    body: payloadStr,
    contentType: "application/json"
  });

  const res = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: requestHeaders,
      redirect: "error",
      body: payloadStr
    },
    FETCH_TIMEOUTS.dispatch
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Amazon SES dispatch failed HTTP ${res.status}: ${errText}`);
  }

  return await res.json();
}

// ============================================================================
// 2. SMTP RELAY (Universal Node.js Socket / Cloudflare HTTP Bridge)
// ============================================================================

function isCompleteSmtpResponse(buffer) {
  const lines = buffer.trimEnd().split(/\r?\n/);
  if (lines.length === 0) return false;
  const lastLine = lines[lines.length - 1];
  return /^\d{3} /.test(lastLine) || (lastLine.length === 3 && /^\d{3}$/.test(lastLine));
}

function parseSmtpCode(buffer) {
  const lines = buffer.trimEnd().split(/\r?\n/);
  const lastLine = lines[lines.length - 1];
  return Number(lastLine.slice(0, 3));
}

const sanitizeSmtpHeader = (str) =>
  String(str || "")
    .replace(/[\r\n\0]+/g, "")
    .trim();

// biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally rejects ASCII control characters in SMTP addresses/headers
const SMTP_CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally rejects ASCII control characters and envelope delimiters in SMTP addresses
const SMTP_INVALID_ENVELOPE_RE = /[\s<>\x00-\x1f\x7f]/;

function parseAndValidateSmtpAddress(rawValue, fieldName) {
  if (rawValue === null || rawValue === undefined) {
    throw new Error(`Invalid SMTP ${fieldName} address: value is empty.`);
  }
  const raw = String(rawValue);
  if (SMTP_CONTROL_CHAR_RE.test(raw)) {
    throw new Error(`Invalid SMTP ${fieldName} address: control characters are not allowed.`);
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Invalid SMTP ${fieldName} address: value is empty.`);
  }

  let displayName = "";
  let envelope = trimmed;

  if (trimmed.includes("<") || trimmed.includes(">")) {
    const match = trimmed.match(/^([^<>]*)\s*<([^<>]+)>$/);
    if (!match) {
      throw new Error(`Invalid SMTP ${fieldName} address: malformed angle brackets.`);
    }
    displayName = sanitizeSmtpHeader(match[1]);
    envelope = match[2].trim();
  }

  if (!envelope || SMTP_INVALID_ENVELOPE_RE.test(envelope)) {
    throw new Error(`Invalid SMTP ${fieldName} address: contains forbidden characters or whitespace.`);
  }

  const header = displayName ? `${displayName} <${envelope}>` : envelope;
  return { envelope, header };
}

function dotStuffSmtpPayload(payload) {
  return String(payload ?? "")
    .replace(/\r\n|\r|\n/g, "\r\n")
    .replace(/(^|\r\n)\./g, "$1..");
}

export async function sendSmtpEmail({
  host,
  port = 587,
  user,
  pass,
  from,
  to,
  subject,
  html,
  text,
  relayUrl,
  socketFactory = null
}) {
  const rawAddresses = Array.isArray(to) ? to : [to];
  const toAddresses = rawAddresses.map(sanitizeSmtpHeader).filter(Boolean);
  const cleanFrom = sanitizeSmtpHeader(from);
  const cleanSubject = sanitizeSmtpHeader(subject);

  // 1. If HTTP relay URL is provided (e.g. Mailchannels, Cloudflare Email worker, micro-relay)
  if (relayUrl) {
    const { href: targetUrl, lookup: pinnedLookup } = await validateOutboundUrlPinned(relayUrl, {
      label: "SMTP relay URL"
    });
    const res = await fetchPinnedWithTimeout(
      targetUrl,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        lookup: pinnedLookup,
        body: JSON.stringify({
          personalizations: [{ to: toAddresses.map((email) => ({ email })) }],
          from: { email: cleanFrom, name: "Region Alerts Mission Control" },
          subject: cleanSubject,
          content: [
            { type: "text/plain", value: text || cleanSubject },
            ...(html ? [{ type: "text/html", value: html }] : [])
          ]
        })
      },
      FETCH_TIMEOUTS.dispatch
    );

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`SMTP Relay dispatch failed HTTP ${res.status}: ${err}`);
    }
    return { success: true, provider: "smtp_relay" };
  }

  // 2. Node.js Standard Library socket connection (Node runtime)
  if (typeof process !== "undefined" && process.versions?.node) {
    const fromAddress = parseAndValidateSmtpAddress(from, "from");
    if (rawAddresses.length === 0) {
      throw new Error("Invalid SMTP to address: at least one recipient is required.");
    }
    const toEntries = rawAddresses.map((addr) => parseAndValidateSmtpAddress(addr, "to"));

    // Validate SMTP host before opening any outbound TCP/TLS socket and pin resolved IPs
    const { hostname: safeHost, lookup: pinnedLookup } = await validateOutboundHostPinned(host, {
      label: "SMTP host"
    });
    const tlsServername = isIpLiteral(safeHost) ? undefined : safeHost;

    const net = await import("node:net");
    const tls = await import("node:tls");

    return new Promise((resolve, reject) => {
      const isDirectTls = Number(port) === 465;
      const shouldUseStartTls = Number(port) === 587;
      let socket =
        typeof socketFactory === "function"
          ? socketFactory({ host: safeHost, port: Number(port), isDirectTls, lookup: pinnedLookup })
          : isDirectTls
            ? tls.connect({
                port: Number(port),
                host: safeHost,
                rejectUnauthorized: true,
                servername: tlsServername,
                lookup: pinnedLookup
              })
            : net.connect({
                port: Number(port),
                host: safeHost,
                lookup: pinnedLookup
              });

      let step = "GREETING"; // GREETING -> EHLO_1 -> STARTTLS -> EHLO_2 -> AUTH_LOGIN -> AUTH_USER -> AUTH_PASS -> MAIL_FROM -> RCPT_TO -> DATA -> BODY -> QUIT
      let buffer = "";
      let recipientIdx = 0;

      const cleanup = () => {
        socket.removeAllListeners();
        socket.destroy();
      };

      const setupSocketListeners = (sock) => {
        sock.setTimeout(15000);
        sock.on("timeout", () => {
          cleanup();
          reject(new Error("SMTP connection timed out"));
        });

        sock.on("error", (err) => {
          cleanup();
          reject(new Error(`SMTP socket error: ${err.message}`));
        });

        sock.on("data", (chunk) => {
          buffer += chunk.toString();
          if (!isCompleteSmtpResponse(buffer)) {
            return; // Wait for full multi-line response
          }

          const code = parseSmtpCode(buffer);
          const currentBuffer = buffer;
          buffer = "";

          if (code >= 400) {
            cleanup();
            reject(new Error(`SMTP error at step ${step}: ${currentBuffer.trim()}`));
            return;
          }

          if (step === "GREETING" && code === 220) {
            step = shouldUseStartTls ? "EHLO_1" : "EHLO_2";
            sock.write("EHLO region-alerts\r\n");
          } else if (step === "EHLO_1" && code === 250) {
            step = "STARTTLS";
            sock.write("STARTTLS\r\n");
          } else if (step === "STARTTLS" && code === 220) {
            // Upgrade socket to TLS with strict certificate verification
            sock.removeAllListeners("data");
            const secureSocket = tls.connect({
              socket: sock,
              host: safeHost,
              servername: tlsServername,
              rejectUnauthorized: true
            });
            socket = secureSocket;
            setupSocketListeners(secureSocket);
            step = "EHLO_2";
            secureSocket.write("EHLO region-alerts\r\n");
          } else if (step === "EHLO_2" && code === 250) {
            if (user && pass) {
              step = "AUTH_LOGIN";
              sock.write("AUTH LOGIN\r\n");
            } else {
              step = "MAIL_FROM";
              sock.write(`MAIL FROM:<${fromAddress.envelope}>\r\n`);
            }
          } else if (step === "AUTH_LOGIN" && code === 334) {
            step = "AUTH_USER";
            sock.write(`${Buffer.from(user).toString("base64")}\r\n`);
          } else if (step === "AUTH_USER" && code === 334) {
            step = "AUTH_PASS";
            sock.write(`${Buffer.from(pass).toString("base64")}\r\n`);
          } else if (step === "AUTH_PASS" && code === 235) {
            step = "MAIL_FROM";
            sock.write(`MAIL FROM:<${fromAddress.envelope}>\r\n`);
          } else if (step === "MAIL_FROM" && code === 250) {
            step = "RCPT_TO";
            recipientIdx = 0;
            sock.write(`RCPT TO:<${toEntries[recipientIdx].envelope}>\r\n`);
          } else if (step === "RCPT_TO" && code === 250) {
            recipientIdx++;
            if (recipientIdx < toEntries.length) {
              sock.write(`RCPT TO:<${toEntries[recipientIdx].envelope}>\r\n`);
            } else {
              step = "DATA";
              sock.write("DATA\r\n");
            }
          } else if (step === "DATA" && code === 354) {
            step = "BODY";
            const boundary = `----=_Part_${Date.now()}_${Math.random().toString(36).slice(2)}`;
            const lines = [
              `From: ${fromAddress.header}`,
              `To: ${toEntries.map((entry) => entry.header).join(", ")}`,
              `Subject: ${cleanSubject}`,
              `MIME-Version: 1.0`
            ];

            if (html && text) {
              lines.push(
                `Content-Type: multipart/alternative; boundary="${boundary}"`,
                "",
                `--${boundary}`,
                "Content-Type: text/plain; charset=UTF-8",
                "Content-Transfer-Encoding: 8bit",
                "",
                text,
                "",
                `--${boundary}`,
                "Content-Type: text/html; charset=UTF-8",
                "Content-Transfer-Encoding: 8bit",
                "",
                html,
                "",
                `--${boundary}--`
              );
            } else if (html) {
              lines.push("Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", html);
            } else {
              lines.push(
                "Content-Type: text/plain; charset=UTF-8",
                "Content-Transfer-Encoding: 8bit",
                "",
                text || cleanSubject
              );
            }

            const stuffedPayload = dotStuffSmtpPayload(lines.join("\r\n"));
            sock.write(`${stuffedPayload}\r\n.\r\n`);
          } else if (step === "BODY" && code === 250) {
            step = "QUIT";
            sock.write("QUIT\r\n");
            sock.end();
            resolve({ success: true, provider: "smtp" });
          }
        });
      };

      setupSocketListeners(socket);
    });
  }

  throw new Error("No compatible SMTP transport available for this runtime.");
}

// ============================================================================
// 3. REST TRANSPORTS (Resend, SendGrid, Postmark)
// ============================================================================

export async function sendResendEmail({ apiKey, from, to, subject, html, text }) {
  if (!apiKey) throw new Error("Resend API key missing (RESEND_API_KEY).");
  const toAddresses = Array.isArray(to) ? to : [to];

  const res = await fetchWithTimeout(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      redirect: "error",
      body: JSON.stringify({
        from,
        to: toAddresses,
        subject,
        html: html || undefined,
        text: text || (!html ? subject : undefined)
      })
    },
    FETCH_TIMEOUTS.dispatch
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Resend dispatch failed HTTP ${res.status}: ${errText}`);
  }

  return await res.json();
}

export async function sendSendGridEmail({ apiKey, from, to, subject, html, text }) {
  if (!apiKey) throw new Error("SendGrid API key missing (SENDGRID_API_KEY).");
  const toAddresses = Array.isArray(to) ? to : [to];

  const content = [];
  if (text || !html) {
    content.push({ type: "text/plain", value: text || subject });
  }
  if (html) {
    content.push({ type: "text/html", value: html });
  }

  const res = await fetchWithTimeout(
    "https://api.sendgrid.com/v3/mail/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      redirect: "error",
      body: JSON.stringify({
        personalizations: [{ to: toAddresses.map((email) => ({ email })) }],
        from: { email: from },
        subject,
        content
      })
    },
    FETCH_TIMEOUTS.dispatch
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`SendGrid dispatch failed HTTP ${res.status}: ${errText}`);
  }

  return { success: true, provider: "sendgrid" };
}

export async function sendPostmarkEmail({ apiKey, from, to, subject, html, text }) {
  if (!apiKey) throw new Error("Postmark API key missing (POSTMARK_SERVER_TOKEN).");
  const toAddresses = Array.isArray(to) ? to : [to];

  const res = await fetchWithTimeout(
    "https://api.postmarkapp.com/email",
    {
      method: "POST",
      headers: {
        "X-Postmark-Server-Token": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      redirect: "error",
      body: JSON.stringify({
        From: from,
        To: toAddresses.join(","),
        Subject: subject,
        HtmlBody: html || undefined,
        TextBody: text || (!html ? subject : undefined)
      })
    },
    FETCH_TIMEOUTS.dispatch
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Postmark dispatch failed HTTP ${res.status}: ${errText}`);
  }

  return await res.json();
}

// Register all built-in providers
registerEmailProvider("ses", sendAmazonSesEmail);
registerEmailProvider("amazon_ses", sendAmazonSesEmail);
registerEmailProvider("smtp", sendSmtpEmail);
registerEmailProvider("resend", sendResendEmail);
registerEmailProvider("sendgrid", sendSendGridEmail);
registerEmailProvider("postmark", sendPostmarkEmail);

// ============================================================================
// 4. UNIFIED HIGH-LEVEL EMAIL DISPATCHER
// ============================================================================

export async function dispatchEmail(env, config, { to, subject, html, text }) {
  const emailCfg = config.channels?.email || {};
  const providerName = (emailCfg.provider || env.EMAIL_PROVIDER || "ses").toLowerCase();

  const from = emailCfg.from || env.EMAIL_FROM || "alerts@region-alerts.local";
  const recipients =
    to !== undefined
      ? to
      : emailCfg.allowEnvRecipientsFallback === false
        ? emailCfg.recipients
        : emailCfg.recipients || env.EMAIL_RECIPIENTS;

  if (!recipients) {
    throw new Error("No recipient email address specified.");
  }

  const toList = Array.isArray(recipients)
    ? recipients
    : String(recipients)
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean);

  if (toList.length === 0) {
    throw new Error("No valid recipient email address specified.");
  }

  if (providerName === "ses" || providerName === "amazon_ses") {
    return await sendAmazonSesEmail({
      accessKeyId: env.AWS_ACCESS_KEY_ID || emailCfg.accessKeyId,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY || emailCfg.secretAccessKey,
      sessionToken: env.AWS_SESSION_TOKEN || emailCfg.sessionToken,
      region: env.AWS_REGION || emailCfg.region || "us-east-1",
      from,
      to: toList,
      subject,
      html,
      text
    });
  }

  if (providerName === "smtp") {
    return await sendSmtpEmail({
      host: env.SMTP_HOST || emailCfg.host,
      port: Number(env.SMTP_PORT || emailCfg.port || 587),
      user: env.SMTP_USER || emailCfg.user,
      pass: env.SMTP_PASS || emailCfg.pass,
      from,
      to: toList,
      subject,
      html,
      text,
      relayUrl: env.SMTP_RELAY_URL || emailCfg.relayUrl,
      socketFactory: typeof env.__smtpSocketFactory === "function" ? env.__smtpSocketFactory : null
    });
  }

  if (providerName === "resend") {
    return await sendResendEmail({
      apiKey: env.RESEND_API_KEY || emailCfg.apiKey,
      from,
      to: toList,
      subject,
      html,
      text
    });
  }

  if (providerName === "sendgrid") {
    return await sendSendGridEmail({
      apiKey: env.SENDGRID_API_KEY || emailCfg.apiKey,
      from,
      to: toList,
      subject,
      html,
      text
    });
  }

  if (providerName === "postmark") {
    return await sendPostmarkEmail({
      apiKey: env.POSTMARK_SERVER_TOKEN || env.POSTMARK_API_KEY || emailCfg.apiKey,
      from,
      to: toList,
      subject,
      html,
      text
    });
  }

  const customHandler = emailProviders.get(providerName);
  if (customHandler) {
    return await customHandler({
      env,
      config,
      from,
      to: toList,
      subject,
      html,
      text,
      apiKey: emailCfg.apiKey
    });
  }

  throw new Error(
    `Unsupported email provider: '${providerName}'. Registered providers: ${Array.from(emailProviders.keys()).join(", ")}`
  );
}
