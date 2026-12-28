// server/src/security/outbound.js
// Shared outbound URL, hostname, IP, DNS, and AWS region validation helpers.
// Zero runtime dependencies; compatible with both Node.js and Cloudflare Workers.

import { fetchRefusingRedirects } from "../http.js";

export const AWS_REGION_REGEX = /^[a-z]{2}-[a-z]+-\d$/;

/**
 * Validates that a candidate URL string uses an explicit http: or https: scheme.
 * Trims leading/trailing whitespace and ASCII control characters before parsing.
 * Rejects relative paths, protocol-relative URLs, and non-http(s) schemes (e.g. javascript:, data:, vbscript:).
 * Returns the normalized URL string, or null if invalid.
 */
export function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally strips leading/trailing ASCII control characters before URL parsing
  const cleaned = rawUrl.replace(/^[\u0000-\u0020\u007f]+|[\u0000-\u0020\u007f]+$/g, "");
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Normalizes a hostname by trimming, lowercasing, stripping IPv6 brackets,
 * and removing trailing DNS root dots.
 */
export function stripIpv6Brackets(hostname) {
  let host = String(hostname || "")
    .trim()
    .toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  return host.replace(/\.+$/, "");
}

/**
 * Parses a canonical dotted-quad IPv4 string into an array of 4 octets, or null.
 */
export function parseIpv4(ip) {
  if (typeof ip !== "string") return null;
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const octets = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    octets.push(n);
  }
  return octets;
}

/**
 * Returns true if the dotted-quad IPv4 address falls in a blocked/non-public range:
 * - 0.0.0.0/8 (unspecified)
 * - 10.0.0.0/8 (private)
 * - 100.64.0.0/10 (CGNAT)
 * - 127.0.0.0/8 (loopback)
 * - 169.254.0.0/16 (link-local)
 * - 172.16.0.0/12 (private)
 * - 192.168.0.0/16 (private)
 * - 224.0.0.0/4 & 240.0.0.0/4 (multicast / reserved / broadcast)
 */
export function isBlockedIpv4(ip) {
  const octets = parseIpv4(ip);
  if (!octets) return false;
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8 unspecified
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a >= 224) return true; // 224.0.0.0/4 multicast, 240.0.0.0/4 reserved/broadcast
  return false;
}

/**
 * Parses an IPv6 address (optionally bracketed, with optional %zone and trailing IPv4)
 * into an 8-element array of 16-bit integers, or null if not a valid IPv6 literal.
 */
export function parseIpv6(ip) {
  if (typeof ip !== "string") return null;
  let clean = stripIpv6Brackets(ip);
  const zoneIdx = clean.indexOf("%");
  if (zoneIdx !== -1) {
    clean = clean.slice(0, zoneIdx);
  }
  if (!clean.includes(":")) return null;

  const doubleColonParts = clean.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (sideStr) => {
    if (!sideStr) return [];
    const tokens = sideStr.split(":");
    const groups = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes(".")) {
        // Dotted-quad IPv4 suffix is only valid as the final token
        if (i !== tokens.length - 1) return null;
        const v4 = parseIpv4(tok);
        if (!v4) return null;
        groups.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        groups.push(parseInt(tok, 16));
      }
    }
    return groups;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSide(doubleColonParts[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseSide(doubleColonParts[0]);
  const right = parseSide(doubleColonParts[1]);
  if (!left || !right) return null;

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;

  return [...left, ...new Array(missing).fill(0), ...right];
}

/**
 * Returns true if the IPv6 address falls in a blocked/non-public range:
 * - :: (unspecified)
 * - ::1 (loopback)
 * - ::/96 (IPv4-compatible / unspecified / loopback)
 * - ::ffff:0:0/96 (IPv4-mapped IPv6)
 * - fc00::/7 (unique local / private)
 * - fe80::/10 (link-local)
 * - ff00::/8 (multicast)
 */
export function isBlockedIpv6(ip) {
  const groups = parseIpv6(ip);
  if (!groups) return false;

  const isZeroPrefix96 =
    groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0;

  if (isZeroPrefix96) return true; // Covers ::, ::1, and deprecated ::/96

  const isIpv4Mapped =
    groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0xffff;

  if (isIpv4Mapped) return true; // ::ffff:0:0/96

  if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 private/ULA
  if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast

  return false;
}

/**
 * Returns true if the string is a valid IPv4 or IPv6 literal.
 */
export function isIpLiteral(host) {
  const normalized = stripIpv6Brackets(host);
  return parseIpv4(normalized) !== null || parseIpv6(normalized) !== null;
}

/**
 * Returns true if the IP address (IPv4 or IPv6) is in any blocked range.
 */
export function isBlockedIp(ip) {
  const normalized = stripIpv6Brackets(ip);
  return isBlockedIpv4(normalized) || isBlockedIpv6(normalized);
}

/**
 * Returns true if the hostname is empty, localhost, *.localhost, or a blocked IP literal.
 */
export function isBlockedHostname(hostname) {
  const normalized = stripIpv6Brackets(hostname);
  if (!normalized) return true;
  if (normalized === "localhost" || normalized.endsWith(".localhost")) return true;
  if (isBlockedIp(normalized)) return true;
  return false;
}

/**
 * Validates an AWS region identifier against /^[a-z]{2}-[a-z]+-\d$/.
 */
export function validateAwsRegion(region) {
  if (typeof region !== "string") {
    throw new Error("Invalid AWS region: expected a standard region string such as 'us-east-1'.");
  }
  const trimmed = region.trim();
  if (!AWS_REGION_REGEX.test(trimmed)) {
    throw new Error("Invalid AWS region format. Expected a standard region such as 'us-east-1'.");
  }
  return trimmed;
}

const DEFAULT_DOH_URL = "https://cloudflare-dns.com/dns-query";
const DEFAULT_DOH_TIMEOUT_MS = 5000;
const DNS_TYPE_A = 1;
const DNS_TYPE_AAAA = 28;

function getIpFamily(ip) {
  const normalized = stripIpv6Brackets(ip);
  if (parseIpv4(normalized) !== null) return 4;
  if (parseIpv6(normalized) !== null) return 6;
  return null;
}

function normalizeValidatedDnsRecords(records, label) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`${label} hostname did not resolve to any IP address.`);
  }

  const normalizedRecords = [];
  const seen = new Set();

  for (const rec of records) {
    const rawAddr = typeof rec === "string" ? rec : rec?.address;
    const addr = stripIpv6Brackets(rawAddr);
    const family = getIpFamily(addr);
    if (!addr || !family || isBlockedIp(addr)) {
      throw new Error(`${label} resolved to a blocked internal or private IP address.`);
    }
    const key = `${family}:${addr}`;
    if (!seen.has(key)) {
      seen.add(key);
      normalizedRecords.push({ address: addr, family });
    }
  }

  if (normalizedRecords.length === 0) {
    throw new Error(`${label} hostname did not resolve to any IP address.`);
  }

  return normalizedRecords;
}

async function fetchDohRecordType(hostname, recordType, { fetchImpl, dohUrl, timeoutMs }) {
  const queryUrl = `${dohUrl}?name=${encodeURIComponent(hostname)}&type=${recordType}`;
  const headers = { Accept: "application/dns-json" };

  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    const res = await fetchRefusingRedirects(
      queryUrl,
      {
        method: "GET",
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs)
      },
      fetchImpl
    );
    if (!res.ok) {
      throw new Error(`DoH resolver returned HTTP ${res.status}`);
    }
    return await res.json();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchRefusingRedirects(
      queryUrl,
      {
        method: "GET",
        headers,
        redirect: "error",
        signal: controller.signal
      },
      fetchImpl
    );
    if (!res.ok) {
      throw new Error(`DoH resolver returned HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function resolveHostViaDoh(
  hostname,
  {
    label = "Outbound target",
    fetchImpl = globalThis.fetch,
    dohUrl = DEFAULT_DOH_URL,
    timeoutMs = DEFAULT_DOH_TIMEOUT_MS
  } = {}
) {
  if (typeof fetchImpl !== "function") {
    throw new Error(`${label} hostname could not be validated: DNS resolution is unavailable in this runtime.`);
  }

  let aResponse;
  let aaaaResponse;
  try {
    [aResponse, aaaaResponse] = await Promise.all([
      fetchDohRecordType(hostname, "A", { fetchImpl, dohUrl, timeoutMs }),
      fetchDohRecordType(hostname, "AAAA", { fetchImpl, dohUrl, timeoutMs })
    ]);
  } catch {
    throw new Error(`${label} hostname could not be resolved via DNS-over-HTTPS.`);
  }

  const records = [];
  for (const [payload, expectedType] of [
    [aResponse, DNS_TYPE_A],
    [aaaaResponse, DNS_TYPE_AAAA]
  ]) {
    if (!payload || typeof payload !== "object") {
      throw new Error(`${label} hostname could not be resolved via DNS-over-HTTPS.`);
    }
    const answers = Array.isArray(payload.Answer) ? payload.Answer : [];
    for (const ans of answers) {
      if (ans && ans.type === expectedType && typeof ans.data === "string") {
        records.push({ address: ans.data, family: expectedType === DNS_TYPE_A ? 4 : 6 });
      }
    }
  }

  return normalizeValidatedDnsRecords(records, label);
}

/**
 * Resolves the target hostname and rejects if DNS resolution fails or if any resolved IP is in a blocked range.
 * Uses Node.js dns.lookup(..., { all: true }) in Node runtimes and DNS-over-HTTPS (A + AAAA) fail-closed
 * validation on non-Node runtimes (e.g., Cloudflare Workers).
 * Returns normalized validated records: [{ address, family }, ...].
 */
export async function resolveAndValidateHostDns(
  hostname,
  { lookup, label = "Outbound target", fetchImpl, dohUrl = DEFAULT_DOH_URL, dohTimeoutMs = DEFAULT_DOH_TIMEOUT_MS } = {}
) {
  const normalized = stripIpv6Brackets(hostname);
  if (isBlockedHostname(normalized)) {
    throw new Error(`${label} points to a blocked internal or private address.`);
  }
  if (isIpLiteral(normalized)) {
    return [{ address: normalized, family: getIpFamily(normalized) }];
  }

  const isNodeRuntime = typeof process !== "undefined" && Boolean(process.versions?.node);
  if (!lookup && !isNodeRuntime) {
    return await resolveHostViaDoh(normalized, {
      label,
      fetchImpl: fetchImpl ?? globalThis.fetch,
      dohUrl,
      timeoutMs: dohTimeoutMs
    });
  }

  let lookupFn = lookup;
  if (!lookupFn) {
    const dns = await import("node:dns/promises");
    lookupFn = dns.default?.lookup ?? dns.lookup;
  }

  let records;
  try {
    records = await lookupFn(normalized, { all: true, verbatim: true });
  } catch {
    throw new Error(`${label} hostname could not be resolved.`);
  }

  return normalizeValidatedDnsRecords(records, label);
}

/**
 * Builds a Node.js-compatible custom `lookup` callback pinned to the pre-validated IP records
 * for `expectedHostname`. Rejects any lookup for an unexpected hostname or unsupported family.
 * Supports both single-address callbacks and `{ all: true }` dual-stack Happy Eyeballs callbacks.
 */
export function createPinnedLookup(expectedHostname, records) {
  const normalizedExpected = stripIpv6Brackets(expectedHostname);
  if (!normalizedExpected || isBlockedHostname(normalizedExpected)) {
    throw new Error("Cannot create pinned lookup for blocked or empty hostname.");
  }

  const validatedRecords = normalizeValidatedDnsRecords(records, "Pinned outbound target");

  const schedule =
    typeof process !== "undefined" && typeof process.nextTick === "function"
      ? (fn) => process.nextTick(fn)
      : (fn) => queueMicrotask(fn);

  return function pinnedLookup(hostname, options, callback) {
    let opts = options;
    let cb = callback;
    if (typeof opts === "function") {
      cb = opts;
      opts = {};
    } else if (typeof opts === "number") {
      opts = { family: opts };
    } else if (!opts || typeof opts !== "object") {
      opts = {};
    }

    const normalizedRequested = stripIpv6Brackets(hostname);
    if (normalizedRequested !== normalizedExpected) {
      const err = new Error(
        `Pinned DNS lookup rejected unexpected hostname '${hostname}' (expected '${normalizedExpected}').`
      );
      err.code = "ERR_PINNED_HOST_MISMATCH";
      schedule(() => cb(err));
      return;
    }

    const requestedFamily = opts.family === 4 || opts.family === 6 ? opts.family : 0;
    const candidates =
      requestedFamily === 0 ? validatedRecords : validatedRecords.filter((rec) => rec.family === requestedFamily);

    if (candidates.length === 0) {
      const err = new Error(
        `Pinned DNS lookup has no validated IPv${requestedFamily} address for '${normalizedExpected}'.`
      );
      err.code = "ENOTFOUND";
      schedule(() => cb(err));
      return;
    }

    if (opts.all) {
      const list = candidates.map((rec) => ({ address: rec.address, family: rec.family }));
      schedule(() => cb(null, list));
      return;
    }

    const first = candidates[0];
    schedule(() => cb(null, first.address, first.family));
  };
}

/**
 * Synchronously validates an outbound URL's syntax, scheme, and literal host/IP.
 * Enforces https: by default (http: only if allowHttp is explicitly true).
 */
export function validateOutboundUrlSyntax(urlStr, { allowHttp = false, label = "Outbound URL" } = {}) {
  if (typeof urlStr !== "string" || !urlStr.trim()) {
    throw new Error(`${label} must be a non-empty URL string.`);
  }

  let parsed;
  try {
    parsed = new URL(urlStr.trim());
  } catch {
    throw new Error(`${label} is not a valid URL.`);
  }

  const allowedProtocols = allowHttp ? new Set(["https:", "http:"]) : new Set(["https:"]);
  if (!allowedProtocols.has(parsed.protocol)) {
    const expected = allowHttp ? "https: or http:" : "https:";
    throw new Error(`${label} must use an allowed protocol (${expected}).`);
  }

  const hostname = stripIpv6Brackets(parsed.hostname);
  if (!hostname || isBlockedHostname(hostname)) {
    throw new Error(`${label} target host is not allowed (internal or private network address).`);
  }

  return { url: parsed, href: parsed.href, hostname };
}

/**
 * Validates an outbound URL and returns the normalized URL, hostname, validated IP records,
 * and a pinned Node.js `lookup` callback so callers never perform a second unvalidated DNS lookup.
 */
export async function validateOutboundUrlPinned(
  urlStr,
  { allowHttp = false, resolveDns = true, lookup, label = "Outbound URL", fetchImpl, dohUrl, dohTimeoutMs } = {}
) {
  const { url, href, hostname } = validateOutboundUrlSyntax(urlStr, { allowHttp, label });
  if (!resolveDns) {
    return { url, href, hostname, records: [], lookup: null };
  }
  const records = await resolveAndValidateHostDns(hostname, { lookup, label, fetchImpl, dohUrl, dohTimeoutMs });
  return {
    url,
    href,
    hostname,
    records,
    lookup: createPinnedLookup(hostname, records)
  };
}

/**
 * Validates an outbound URL (syntax, scheme, IP/host blocklist, and DNS resolution).
 * Returns the validated URL string.
 */
export async function validateOutboundUrl(
  urlStr,
  { allowHttp = false, resolveDns = true, lookup, label = "Outbound URL", fetchImpl, dohUrl, dohTimeoutMs } = {}
) {
  const { href } = await validateOutboundUrlPinned(urlStr, {
    allowHttp,
    resolveDns,
    lookup,
    label,
    fetchImpl,
    dohUrl,
    dohTimeoutMs
  });
  return href;
}

/**
 * Synchronously validates a raw outbound host (e.g., SMTP hostname or IP literal).
 * Uses WHATWG URL parsing to canonicalize IPv4/IPv6 forms and reject embedded paths/ports/credentials.
 */
export function validateOutboundHostSyntax(hostStr, { label = "Outbound host" } = {}) {
  if (typeof hostStr !== "string" || !hostStr.trim()) {
    throw new Error(`${label} must be a non-empty hostname or IP address.`);
  }

  const trimmed = hostStr.trim();
  if (/[\s/\\?#@]/.test(trimmed)) {
    throw new Error(`${label} must be a bare hostname or IP address without scheme, path, or credentials.`);
  }

  // Wrap bare IPv6 literals in brackets so WHATWG URL parses them properly
  const isBareIpv6 = trimmed.includes(":") && !trimmed.startsWith("[") && !trimmed.endsWith("]");
  const candidate = isBareIpv6 ? `[${trimmed}]` : trimmed;

  let parsed;
  try {
    parsed = new URL(`https://${candidate}`);
  } catch {
    throw new Error(`${label} is not a valid hostname or IP address.`);
  }

  if (parsed.port || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(`${label} must be a bare hostname or IP address without port or path.`);
  }

  const hostname = stripIpv6Brackets(parsed.hostname);
  if (!hostname || isBlockedHostname(hostname)) {
    throw new Error(`${label} is not allowed (internal or private network address).`);
  }

  return hostname;
}

/**
 * Validates a raw outbound host and returns the normalized hostname, validated IP records,
 * and a pinned Node.js `lookup` callback so callers never perform a second unvalidated DNS lookup.
 */
export async function validateOutboundHostPinned(
  hostStr,
  { resolveDns = true, lookup, label = "Outbound host", fetchImpl, dohUrl, dohTimeoutMs } = {}
) {
  const hostname = validateOutboundHostSyntax(hostStr, { label });
  if (!resolveDns) {
    return { hostname, records: [], lookup: null };
  }
  const records = await resolveAndValidateHostDns(hostname, { lookup, label, fetchImpl, dohUrl, dohTimeoutMs });
  return {
    hostname,
    records,
    lookup: createPinnedLookup(hostname, records)
  };
}

/**
 * Validates a raw outbound host (syntax, IP/host blocklist, and DNS resolution).
 * Returns the validated normalized hostname.
 */
export async function validateOutboundHost(
  hostStr,
  { resolveDns = true, lookup, label = "Outbound host", fetchImpl, dohUrl, dohTimeoutMs } = {}
) {
  const { hostname } = await validateOutboundHostPinned(hostStr, {
    resolveDns,
    lookup,
    label,
    fetchImpl,
    dohUrl,
    dohTimeoutMs
  });
  return hostname;
}
