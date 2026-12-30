#!/usr/bin/env node
// scripts/audit-api-docs.mjs
// Automated zero-dependency audit verifying that:
// 1. Every /api/* HTTP route implemented in server/src/index.js is documented in docs/AI_AGENT_API_GUIDE.md.
// 2. No ghost/unimplemented /api/* routes are documented as endpoints in docs/AI_AGENT_API_GUIDE.md.
// 3. No file:// URIs, hardcoded local Windows paths, or removed/ghost routes exist in docs/, README.md, CHANGELOG.md, web/README.md, or client/README.md.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = process.cwd();
const SERVER_FILE = path.join(ROOT_DIR, "server", "src", "index.js");
const USERS_FILE = path.join(ROOT_DIR, "server", "src", "users.js");
const ALERTS_CACHE_FILE = path.join(ROOT_DIR, "server", "src", "alerts-cache.js");
const CONFIG_FILE = path.join(ROOT_DIR, "server", "src", "config.js");
const HTTP_FILE = path.join(ROOT_DIR, "server", "src", "http.js");
const API_GUIDE_FILE = path.join(ROOT_DIR, "docs", "AI_AGENT_API_GUIDE.md");
const MCP_SERVER_FILE = path.join(ROOT_DIR, "mcp", "server.mjs");
const DOCS_DIR = path.join(ROOT_DIR, "docs");
const README_FILE = path.join(ROOT_DIR, "README.md");
const CHANGELOG_FILE = path.join(ROOT_DIR, "CHANGELOG.md");
const WEB_README_FILE = path.join(ROOT_DIR, "web", "README.md");
const CLIENT_README_FILE = path.join(ROOT_DIR, "client", "README.md");

const REMOVED_ROUTE_PATTERNS = [
  { label: "/api/drills/trigger", regex: /\/api\/drills\/trigger\b/ },
  { label: "/api/sitrep/email", regex: /\/api\/sitrep\/email\b/ },
  { label: "/api/users/*", regex: /\/api\/users\/\*/ }
];

const GHOST_UI_ROUTE_PATTERNS = [
  { label: "ghost UI route /pending", regex: /\(`\/pending`\)/ },
  { label: "ghost UI route /admin", regex: /\(`\/admin`\)/ },
  { label: "ghost UI route /dashboard", regex: /`\/dashboard`/ }
];

const LOCAL_URI_PATTERNS = [
  { label: "file:// URI", regex: /file:\/\//i },
  { label: "hardcoded local Windows path", regex: /\b[a-z]:\/Temp Working Copies/i }
];

/**
 * Normalize dynamic path segments (:id, :uid, :token, :email, :provider, etc.)
 * and strip query strings / trailing slashes so routes compare consistently.
 */
function normalizeApiPath(rawPath) {
  const withoutQuery = String(rawPath || "")
    .split("?")[0]
    .trim();
  const trimmed = withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, "") : withoutQuery;
  return trimmed
    .split("/")
    .map((seg) => (seg.startsWith(":") ? ":param" : seg))
    .join("/");
}

/**
 * Extract the body of a brace-delimited block starting at openBraceIdx.
 */
function extractBlock(source, openBraceIdx) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;
  let escaped = false;

  for (let i = openBraceIdx; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }

    if (inSingle) {
      if (!escaped && ch === "'") inSingle = false;
      escaped = !escaped && ch === "\\";
      continue;
    }
    if (inDouble) {
      if (!escaped && ch === '"') inDouble = false;
      escaped = !escaped && ch === "\\";
      continue;
    }
    if (inTemplate) {
      if (!escaped && ch === "`") inTemplate = false;
      escaped = !escaped && ch === "\\";
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      escaped = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      escaped = false;
      continue;
    }
    if (ch === "`") {
      inTemplate = true;
      escaped = false;
      continue;
    }

    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return { body: source.slice(openBraceIdx + 1, i), endIdx: i };
      }
    }
  }
  return { body: source.slice(openBraceIdx + 1), endIdx: source.length };
}

/**
 * Extract the parenthesized condition starting at openParenIdx.
 */
function extractParenExpr(source, openParenIdx) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = openParenIdx; i < source.length; i++) {
    const ch = source[i];
    if (inSingle) {
      if (!escaped && ch === "'") inSingle = false;
      escaped = !escaped && ch === "\\";
      continue;
    }
    if (inDouble) {
      if (!escaped && ch === '"') inDouble = false;
      escaped = !escaped && ch === "\\";
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      escaped = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      escaped = false;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) {
        return { expr: source.slice(openParenIdx + 1, i), endIdx: i };
      }
    }
  }
  return null;
}

/**
 * Parse all implemented /api/* (METHOD, normalizedPath) routes from server/src/index.js fetch().
 */
function parseServerRoutes(serverSource) {
  const fetchIdx = serverSource.indexOf("async fetch(");
  const scheduledIdx = serverSource.indexOf("async scheduled(");
  if (fetchIdx === -1) {
    throw new Error("Could not locate async fetch() handler in server/src/index.js");
  }
  const fetchSection =
    scheduledIdx > fetchIdx ? serverSource.slice(fetchIdx, scheduledIdx) : serverSource.slice(fetchIdx);

  const routes = new Set();
  const ifRegex = /\bif\s*\(/g;

  for (let match = ifRegex.exec(fetchSection); match !== null; match = ifRegex.exec(fetchSection)) {
    const openParenIdx = match.index + match[0].length - 1;
    const paren = extractParenExpr(fetchSection, openParenIdx);
    if (!paren) continue;

    const cond = paren.expr;
    if (!cond.includes("/api/")) continue;

    // Exclude global /api/ auth gate: if (path.startsWith("/api/"))
    if (/^\s*path\.startsWith\(\s*["']\/api\/["']\s*\)\s*$/.test(cond)) continue;

    // Extract path patterns referenced in the condition
    const pathCandidates = new Set();
    const exactMatches = [...cond.matchAll(/path\s*===\s*["'](\/api\/[^"']+)["']/g)];
    for (const m of exactMatches) {
      pathCandidates.add(normalizeApiPath(m[1]));
    }

    const startsWithMatches = [...cond.matchAll(/path\.startsWith\(\s*["'](\/api\/[^"']+)["']\s*\)/g)];
    const endsWithMatch = cond.match(/path\.endsWith\(\s*["']([^"']+)["']\s*\)/);
    for (const m of startsWithMatches) {
      const prefix = m[1].replace(/\/+$/, "");
      if (endsWithMatch) {
        const suffix = endsWithMatch[1].startsWith("/") ? endsWithMatch[1] : `/${endsWithMatch[1]}`;
        pathCandidates.add(normalizeApiPath(`${prefix}/:param${suffix}`));
      } else {
        pathCandidates.add(normalizeApiPath(`${prefix}/:param`));
      }
    }

    if (pathCandidates.size === 0) continue;

    // Check inline req.method === "..." conditions
    const inlineMethods = [...cond.matchAll(/req\.method\s*===\s*["'](GET|POST|PUT|PATCH|DELETE)["']/g)].map(
      (m) => m[1]
    );

    // Find opening brace of this if-block to inspect nested req.method branches if needed
    const rest = fetchSection.slice(paren.endIdx + 1);
    const braceOffset = rest.search(/\S/);
    let blockMethods = [];
    if (inlineMethods.length === 0 && braceOffset !== -1 && rest[braceOffset] === "{") {
      const openBraceIdx = paren.endIdx + 1 + braceOffset;
      const { body } = extractBlock(fetchSection, openBraceIdx);
      const nestedMatches = [...body.matchAll(/req\.method\s*===\s*["'](GET|POST|PUT|PATCH|DELETE)["']/g)];
      blockMethods = [...new Set(nestedMatches.map((m) => m[1]))];
    }

    const methods =
      inlineMethods.length > 0 ? [...new Set(inlineMethods)] : blockMethods.length > 0 ? blockMethods : ["GET"];

    for (const p of pathCandidates) {
      for (const method of methods) {
        routes.add(`${method} ${p}`);
      }
    }
  }

  return routes;
}

/**
 * Parse documented /api/* routes from headings in docs/AI_AGENT_API_GUIDE.md.
 * Matches Markdown endpoint headings like: #### `GET /api/alerts`
 */
function parseDocumentedRoutes(guideSource) {
  const routes = new Set();
  const headingRegex = /^#{2,6}\s+`(GET|POST|PUT|PATCH|DELETE)\s+(\/api\/[^\s`]+)`/gm;

  for (let match = headingRegex.exec(guideSource); match !== null; match = headingRegex.exec(guideSource)) {
    const method = match[1];
    const normalizedPath = normalizeApiPath(match[2]);
    routes.add(`${method} ${normalizedPath}`);
  }

  return routes;
}

/**
 * Collect all Markdown files to scan for broken links and removed routes.
 */
export function getMarkdownFilesToScan(rootDir = ROOT_DIR) {
  const files = [];
  const topLevelDocs = [
    rootDir === ROOT_DIR ? README_FILE : path.join(rootDir, "README.md"),
    rootDir === ROOT_DIR ? CHANGELOG_FILE : path.join(rootDir, "CHANGELOG.md"),
    rootDir === ROOT_DIR ? WEB_README_FILE : path.join(rootDir, "web", "README.md"),
    rootDir === ROOT_DIR ? CLIENT_README_FILE : path.join(rootDir, "client", "README.md")
  ];
  for (const filePath of topLevelDocs) {
    if (fs.existsSync(filePath)) files.push(filePath);
  }
  const docsDir = rootDir === ROOT_DIR ? DOCS_DIR : path.join(rootDir, "docs");
  if (fs.existsSync(docsDir)) {
    for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        files.push(path.join(docsDir, entry.name));
      }
    }
  }
  return files;
}

export function scanDocHygiene(files, rootDir = ROOT_DIR) {
  const issues = [];
  for (const filePath of files) {
    const relPath = path.relative(rootDir, filePath);
    const lines = fs.readFileSync(filePath, "utf-8").split(/\r?\n/);

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const lineNo = idx + 1;

      for (const rule of LOCAL_URI_PATTERNS) {
        if (rule.regex.test(line)) {
          issues.push(`${relPath}:${lineNo} contains disallowed ${rule.label}`);
        }
      }

      for (const rule of REMOVED_ROUTE_PATTERNS) {
        if (rule.regex.test(line)) {
          issues.push(`${relPath}:${lineNo} references removed route ${rule.label}`);
        }
      }

      if (relPath === path.join("docs", "SYSTEM_SPECIFICATION.md")) {
        for (const rule of GHOST_UI_ROUTE_PATTERNS) {
          if (rule.regex.test(line)) {
            issues.push(`${relPath}:${lineNo} references ${rule.label}`);
          }
        }
      }
    }
  }
  return issues;
}

/**
 * Extract the Markdown block for a single endpoint heading (`#### \`METHOD /api/...\``)
 * up to the next endpoint/section heading or horizontal rule.
 */
export function extractEndpointSection(guideSource, method, routePath) {
  const escaped = `#### \`${method} ${routePath}\``.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const startMatch = new RegExp(`^${escaped}\\s*$`, "m").exec(guideSource);
  if (!startMatch) return "";
  const rest = guideSource.slice(startMatch.index + startMatch[0].length);
  const nextBoundary = rest.search(/\r?\n(?:###\s|####\s|---)/);
  return nextBoundary === -1 ? rest : rest.slice(0, nextBoundary);
}

function extractPart4Section(guideSource) {
  const startMatch = /^##\s+Part 4:/m.exec(guideSource);
  if (!startMatch) return "";
  const rest = guideSource.slice(startMatch.index + startMatch[0].length);
  const nextBoundary = rest.search(/\r?\n##\s/);
  return nextBoundary === -1 ? rest : rest.slice(0, nextBoundary);
}

function extractRateLimitCount(serverSource, prefix) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = serverSource.match(new RegExp(`["']${escaped}["']\\s*,\\s*(\\d+)`, "m"));
  return match ? Number(match[1]) : null;
}

/**
 * Audit behavioral & schema parity across server/src/index.js, server/src/users.js,
 * server/src/alerts-cache.js, server/src/config.js, server/src/http.js, mcp/server.mjs,
 * and docs/AI_AGENT_API_GUIDE.md.
 */
export function auditContractParity({
  serverSource,
  guideSource,
  mcpSource = "",
  usersSource = "",
  alertsCacheSource = "",
  configSource = "",
  httpSource = ""
}) {
  const issues = [];

  // 1. Auth-tier documentation parity: 4 tiers including System Admin (ADMIN_API_KEY only)
  if (/one of three auth levels/i.test(guideSource)) {
    issues.push("docs/AI_AGENT_API_GUIDE.md still claims only three auth levels instead of four.");
  }
  for (const tierPattern of [
    { label: "Public", regex: /-\s+\*\*Public\*\*:/ },
    { label: "Authenticated", regex: /-\s+\*\*Authenticated\*\*:/ },
    { label: "Admin", regex: /-\s+\*\*Admin\*\*:/ },
    { label: "System Admin", regex: /-\s+\*\*System Admin\b/ }
  ]) {
    if (!tierPattern.regex.test(guideSource)) {
      issues.push(`docs/AI_AGENT_API_GUIDE.md is missing auth tier definition for "${tierPattern.label}".`);
    }
  }
  if (!/System Admin[\s\S]{0,400}ADMIN_API_KEY/i.test(guideSource)) {
    issues.push("docs/AI_AGENT_API_GUIDE.md must document that System Admin is granted exclusively via ADMIN_API_KEY.");
  }

  // 2. feedStatus schema parity (10 scheduled feeds, lastRun, summary, activeFeeds, totalFeeds, feeds)
  if (/"activeFeeds":\s*14|"totalFeeds":\s*14/.test(guideSource)) {
    issues.push("docs/AI_AGENT_API_GUIDE.md still documents stale 14-feed counts instead of 10 scheduled feeds.");
  }
  if (
    !/"activeFeeds":\s*10/.test(guideSource) ||
    !/"totalFeeds":\s*10/.test(guideSource) ||
    !/"lastRun":/.test(guideSource)
  ) {
    issues.push(
      "docs/AI_AGENT_API_GUIDE.md must document feedStatus with lastRun, activeFeeds: 10, and totalFeeds: 10."
    );
  }

  // 3. Map-only feed parity for rivers and ndbc
  if (!/rivers[\s\S]{0,120}ndbc[\s\S]{0,120}map-only|map-only[\s\S]{0,120}rivers[\s\S]{0,120}ndbc/i.test(guideSource)) {
    issues.push("docs/AI_AGENT_API_GUIDE.md must mark rivers and ndbc as map-only layers.");
  }
  if (mcpSource && !/rivers[\s\S]{0,120}ndbc[\s\S]{0,120}map-only/i.test(mcpSource)) {
    issues.push("mcp/server.mjs must note map-only behavior for rivers and ndbc in get_feed_diagnostics.");
  }

  // 4. POST /api/config & GET /api/system/export secret redaction parity
  if (/return\s+jsonResponse\(\s*\{\s*success:\s*true,\s*config:\s*merged\s*\}/.test(serverSource)) {
    issues.push("server/src/index.js POST /api/config must redact secrets instead of returning raw merged config.");
  }
  if (!/#### `POST \/api\/config`[\s\S]{0,2000}(redact|strip)/i.test(guideSource)) {
    issues.push("docs/AI_AGENT_API_GUIDE.md must document secret redaction on POST /api/config.");
  }
  if (/path\s*===\s*"\/api\/system\/export"[\s\S]{0,500}\n\s*config,\s*\n/.test(serverSource)) {
    issues.push("server/src/index.js GET /api/system/export must redact secrets instead of returning raw config.");
  }
  if (!/#### `GET \/api\/system\/export`[\s\S]{0,800}(redact|strip)/i.test(guideSource)) {
    issues.push("docs/AI_AGENT_API_GUIDE.md must document secret redaction on GET /api/system/export.");
  }

  // 5. GET /api/storms/spaghetti documentation
  if (
    !/#### `GET \/api\/storms\/spaghetti`[\s\S]{0,600}National Hurricane Center[\s\S]{0,600}never estimated/i.test(
      guideSource
    )
  ) {
    issues.push(
      "docs/AI_AGENT_API_GUIDE.md must document GET /api/storms/spaghetti as real National Hurricane Center model tracks whose positions are never estimated."
    );
  }

  // 6. GET /api/feeds/data live error response shape parity (data: [] instead of records: [])
  const liveErrMatch = serverSource.match(/catch\s*\(liveErr\)\s*\{[\s\S]{0,800}\}/);
  if (!liveErrMatch || /\brecords:\s*\[\]/.test(liveErrMatch[0]) || !/\bdata:\s*\[\]/.test(liveErrMatch[0])) {
    issues.push(
      "server/src/index.js /api/feeds/data live-fetch catch block must return data: [] instead of records: []."
    );
  }

  // 7. MCP get_active_alerts must not blindly default feedHealth to "Healthy"
  if (mcpSource && /feedHealth:\s*data\.feedStatus\?\.summary\s*\|\|\s*["']Healthy["']/.test(mcpSource)) {
    issues.push('mcp/server.mjs must derive feedHealth from feedStatus.feeds instead of defaulting to "Healthy".');
  }

  // 8. 4-Screen test endpoints must document live behavior, per-user 15-minute rate limits, latencyMs, checkedAt, and 429/502 responses
  const settingsTestSpecs = [
    {
      routePath: "/api/me/contacts/:method/test",
      rateLimitPrefix: "CONTACT_TEST_RL:",
      defaultLimit: 6,
      livePattern: /\blive\b[\s\S]{0,80}\b(?:test\s+notification|delivery|message)\b/i,
      liveLabel: "live end-to-end delivery"
    },
    {
      routePath: "/api/admin/feeds/:id/test",
      rateLimitPrefix: "FEED_TEST_RL:",
      defaultLimit: 20,
      livePattern: /\blive\b[\s\S]{0,80}\b(?:upstream\s+HTTP\s+probe|HTTP\s+probe)\b/i,
      liveLabel: "live upstream HTTP probe"
    },
    {
      routePath: "/api/admin/dispatchers/:id/test",
      rateLimitPrefix: "DISPATCHER_TEST_RL:",
      defaultLimit: 15,
      livePattern: /\blive\b[\s\S]{0,80}\b(?:gateway|credential)\b/i,
      liveLabel: "live gateway credential check"
    }
  ];

  const obsoleteLocalOnlyPattern =
    /(local configuration validation only|no live message delivery|no upstream HTTP call|no outbound gateway call)/i;

  for (const spec of settingsTestSpecs) {
    const section = extractEndpointSection(guideSource, "POST", spec.routePath);
    const serverLimit = extractRateLimitCount(serverSource, spec.rateLimitPrefix) ?? spec.defaultLimit;
    if (!section) {
      issues.push(`docs/AI_AGENT_API_GUIDE.md is missing endpoint section for POST ${spec.routePath}.`);
      continue;
    }
    if (obsoleteLocalOnlyPattern.test(section) || !spec.livePattern.test(section)) {
      issues.push(
        `docs/AI_AGENT_API_GUIDE.md POST ${spec.routePath} must document ${spec.liveLabel} instead of obsolete local-validation-only behavior.`
      );
    }
    if (
      !section.includes(spec.rateLimitPrefix) ||
      !new RegExp(`\\b${serverLimit}\\s+requests?\\b`, "i").test(section) ||
      !/15\s+min(?:ute)?s?/i.test(section) ||
      !/Retry-After/i.test(section)
    ) {
      issues.push(
        `docs/AI_AGENT_API_GUIDE.md POST ${spec.routePath} must document its per-user 15-minute rate limit (${spec.rateLimitPrefix} limit ${serverLimit}) with Retry-After.`
      );
    }
    const missingFields = ["latencyMs", "checkedAt", "429", "502"].filter(
      (token) => !new RegExp(`\\b${token}\\b`).test(section)
    );
    if (missingFields.length > 0) {
      issues.push(
        `docs/AI_AGENT_API_GUIDE.md POST ${spec.routePath} is missing required live-test contract token(s): ${missingFields.join(", ")}.`
      );
    }
  }

  // 9. GET /api/catalog/hazards alertingFeedIds and POST /api/me/alerts/check 10 decision keys
  const hazardCatalogSection = extractEndpointSection(guideSource, "GET", "/api/catalog/hazards");
  if (!hazardCatalogSection || !/\balertingFeedIds\b/.test(hazardCatalogSection)) {
    issues.push("docs/AI_AGENT_API_GUIDE.md must document alertingFeedIds in GET /api/catalog/hazards.");
  }

  const alertsCheckSection = extractEndpointSection(guideSource, "POST", "/api/me/alerts/check");
  const requiredDecisionKeys = [
    "willNotify",
    "effectiveLevel",
    "originalLevel",
    "steppedDownByQuietHours",
    "suppressedBySnooze",
    "inQuietHours",
    "channels",
    "blockingReason",
    "blockingRuleKey",
    "tierConfig"
  ];
  const missingDecisionKeys = requiredDecisionKeys.filter(
    (key) => !alertsCheckSection || !new RegExp(`\\b${key}\\b`).test(alertsCheckSection)
  );
  if (missingDecisionKeys.length > 0) {
    issues.push(
      `docs/AI_AGENT_API_GUIDE.md POST /api/me/alerts/check is missing decision field(s): ${missingDecisionKeys.join(", ")}.`
    );
  }

  // 10. POST /api/devices/test v2 urgency tiers with "urgent" default
  const deviceTestSection = extractEndpointSection(guideSource, "POST", "/api/devices/test");
  const requiredV2Tiers = ["subtle", "standard", "urgent", "critical"];
  const missingV2Tiers = requiredV2Tiers.filter(
    (tier) => !deviceTestSection || !new RegExp(`["']${tier}["']`).test(deviceTestSection)
  );
  if (
    missingV2Tiers.length > 0 ||
    /"tier":\s*"high"/.test(deviceTestSection) ||
    /"high"`?\s*\(default\)/i.test(deviceTestSection) ||
    !/"tier":\s*"urgent"/.test(deviceTestSection) ||
    !/"urgent"`?\s*\(default\)/i.test(deviceTestSection)
  ) {
    issues.push(
      'docs/AI_AGENT_API_GUIDE.md POST /api/devices/test must document v2 urgency tiers ("subtle", "standard", "urgent", "critical") with "urgent" as the default.'
    );
  }

  // 11. GET /api/system/export must list all four omitted 4-Screen KV keys
  const systemExportSection = extractEndpointSection(guideSource, "GET", "/api/system/export");
  const requiredExportExclusions = ["SYSTEM_FEEDS", "SYSTEM_DISPATCHERS", "USER_ALERTS:<uid>", "USER_CONTACTS:<uid>"];
  const missingExportExclusions = requiredExportExclusions.filter((key) => !systemExportSection?.includes(key));
  if (missingExportExclusions.length > 0) {
    issues.push(
      `docs/AI_AGENT_API_GUIDE.md GET /api/system/export exclusion note is missing 4-Screen KV key(s): ${missingExportExclusions.join(", ")}.`
    );
  }

  // 12. Section 9 numbered heading and standard `Authenticated` auth labels
  const section9Match = /^###\s+9\.\s+Unified 4-Screen Settings & Catalog Endpoints\s*$/m.exec(guideSource);
  if (!section9Match) {
    issues.push(
      'docs/AI_AGENT_API_GUIDE.md must use numbered heading "### 9. Unified 4-Screen Settings & Catalog Endpoints".'
    );
  } else {
    const restAfterSection9 = guideSource.slice(section9Match.index);
    const section9End = restAfterSection9.search(/\r?\n---/);
    const section9Body = section9End === -1 ? restAfterSection9 : restAfterSection9.slice(0, section9End);
    if (/Authenticated user\s*\(`user`\s*or\s*`admin`\)/i.test(section9Body)) {
      issues.push(
        'docs/AI_AGENT_API_GUIDE.md Section 9 must use standard `Authenticated` auth labels instead of "Authenticated user (`user` or `admin`)".'
      );
    }
    if (!/-\s+\*\*Auth\*\*:\s+`Authenticated`/.test(section9Body)) {
      issues.push("docs/AI_AGENT_API_GUIDE.md Section 9 must include standard `Authenticated` auth labels.");
    }
  }

  // 13. GET /api/admin/users must document projected USERS_REGISTRY metadata without mutable prefs
  let registryProjectsPrefs = false;
  if (usersSource) {
    const fnIdx = usersSource.indexOf("function toUsersRegistryEntry");
    if (fnIdx !== -1) {
      const braceIdx = usersSource.indexOf("{", fnIdx);
      if (braceIdx !== -1) {
        const { body } = extractBlock(usersSource, braceIdx);
        registryProjectsPrefs = /\bprefs\s*:/.test(body);
      }
    }
  }
  const adminUsersSection = extractEndpointSection(guideSource, "GET", "/api/admin/users");
  if (registryProjectsPrefs) {
    issues.push("server/src/users.js toUsersRegistryEntry() must omit mutable prefs from USERS_REGISTRY projections.");
  }
  if (
    !adminUsersSection ||
    /including\s+preferences|full\s+user\s+(?:registry\s+)?records/i.test(adminUsersSection) ||
    !adminUsersSection.includes("USERS_REGISTRY") ||
    !/\bidentity\b[\s\S]{0,60}\blifecycle\b/i.test(adminUsersSection) ||
    !/(?:without|omits?|omitted|exclud(?:es?|ing))[\s\S]{0,60}`?prefs`?|`?prefs`?[\s\S]{0,40}(?:omitted|excluded|not\s+included)/i.test(
      adminUsersSection
    )
  ) {
    issues.push(
      "docs/AI_AGENT_API_GUIDE.md GET /api/admin/users must document projected USERS_REGISTRY identity and lifecycle metadata without mutable prefs."
    );
  }

  // 14. POST /api/devices/register must match server device cap and USER_CONTACTS:<uid> storage (including system_admin)
  let serverDeviceCap = 15;
  const registerRouteIdx = serverSource.indexOf('path === "/api/devices/register"');
  if (registerRouteIdx !== -1) {
    const braceIdx = serverSource.indexOf("{", registerRouteIdx);
    if (braceIdx !== -1) {
      const { body } = extractBlock(serverSource, braceIdx);
      const capMatch = body.match(/(?:nextDevices\s*=\s*[\w$]+|filtered)\.slice\(\s*0\s*,\s*(\d+)\s*\)/);
      if (capMatch) {
        serverDeviceCap = Number(capMatch[1]);
      }
    }
  }
  const deviceRegisterSection = extractEndpointSection(guideSource, "POST", "/api/devices/register");
  if (
    !deviceRegisterSection ||
    /\bSYSTEM_CONFIG\b/.test(deviceRegisterSection) ||
    !new RegExp(`\\b${serverDeviceCap}(?:\\s+most\\s+recent)?[\\s-]+devices?\\b`, "i").test(deviceRegisterSection) ||
    !deviceRegisterSection.includes("USER_CONTACTS:<uid>") ||
    !deviceRegisterSection.includes("USER_CONTACTS:system_admin")
  ) {
    issues.push(
      `docs/AI_AGENT_API_GUIDE.md POST /api/devices/register must document the ${serverDeviceCap}-device retention cap in USER_CONTACTS:<uid> (including USER_CONTACTS:system_admin) and must not reference SYSTEM_CONFIG.`
    );
  }

  // 15. GET /api/alerts and Part 4 must match isolate-memory LRU cache constants and invalidation rules
  let alertsCacheMaxEntries = 256;
  let alertsCacheTtlMs = 20000;
  if (alertsCacheSource) {
    const maxMatch = alertsCacheSource.match(/ALERTS_CACHE_MAX_ENTRIES\s*=\s*([\d_]+)/);
    if (maxMatch) alertsCacheMaxEntries = Number(maxMatch[1].replace(/_/g, ""));
    const ttlMatch = alertsCacheSource.match(/ALERTS_CACHE_TTL_MS\s*=\s*([\d_]+)/);
    if (ttlMatch) alertsCacheTtlMs = Number(ttlMatch[1].replace(/_/g, ""));
  }
  const alertsCacheTtlSec = Math.round(alertsCacheTtlMs / 1000);
  const alertsInvalidationKeys = ["telemetryRevision", "workspaceRevision", "nextExpiryMs"];

  for (const target of [
    { label: "GET /api/alerts", text: extractEndpointSection(guideSource, "GET", "/api/alerts") },
    { label: "Part 4", text: extractPart4Section(guideSource) }
  ]) {
    const missingCacheDetails = [];
    if (!target.text || !/isolate[\s\S]{0,60}\bLRU\b|\bLRU\b[\s\S]{0,60}isolate/i.test(target.text)) {
      missingCacheDetails.push("isolate-memory LRU cache");
    }
    if (!target.text || !new RegExp(`\\b${alertsCacheMaxEntries}\\b`).test(target.text)) {
      missingCacheDetails.push(`${alertsCacheMaxEntries} entries`);
    }
    if (!target.text || !new RegExp(`\\b${alertsCacheTtlSec}\\s*s\\b`, "i").test(target.text)) {
      missingCacheDetails.push(`${alertsCacheTtlSec}s TTL`);
    }
    for (const invKey of alertsInvalidationKeys) {
      if (!target.text || !new RegExp(`\\b${invKey}\\b`).test(target.text)) {
        missingCacheDetails.push(invKey);
      }
    }
    if (missingCacheDetails.length > 0) {
      issues.push(
        `docs/AI_AGENT_API_GUIDE.md ${target.label} is missing alerts cache parity detail(s): ${missingCacheDetails.join(", ")}.`
      );
    }
  }

  // 16. GET /api/config & POST /api/config secret redaction parity for push, Signal, and WhatsApp accessToken
  if (configSource) {
    if (
      !/sanitized\.channels\.push\.hasServiceAccount\b/.test(configSource) ||
      !/delete\s+sanitized\.channels\.push\.serviceAccount\b/.test(configSource)
    ) {
      issues.push(
        "server/src/config.js redactConfigSecrets must strip channels.push.serviceAccount and expose hasServiceAccount."
      );
    }
    if (
      !/sanitized\.channels\.signal\.hasApiToken\b/.test(configSource) ||
      !/delete\s+sanitized\.channels\.signal\.apiToken\b/.test(configSource)
    ) {
      issues.push(
        "server/src/config.js redactConfigSecrets must strip channels.signal.apiToken and expose hasApiToken."
      );
    }
    if (!/delete\s+sanitized\.channels\.whatsapp\.accessToken\b/.test(configSource)) {
      issues.push("server/src/config.js redactConfigSecrets must strip channels.whatsapp.accessToken.");
    }
  }
  const getConfigSection = extractEndpointSection(guideSource, "GET", "/api/config");
  const postConfigSection = extractEndpointSection(guideSource, "POST", "/api/config");
  const requiredRedactionTokens = ["hasServiceAccount", "serviceAccount", "hasApiToken", "apiToken", "accessToken"];
  for (const target of [
    { label: "GET /api/config", text: getConfigSection, requireChannels: true },
    { label: "POST /api/config", text: postConfigSection, requireChannels: false }
  ]) {
    const missingTokens = requiredRedactionTokens.filter(
      (token) => !target.text || !new RegExp(`\\b${token}\\b`).test(target.text)
    );
    if (target.requireChannels) {
      for (const channelKey of ["channels.push", "channels.signal", "channels.whatsapp"]) {
        if (!target.text || !target.text.includes(channelKey)) {
          missingTokens.push(channelKey);
        }
      }
    }
    if (missingTokens.length > 0) {
      issues.push(
        `docs/AI_AGENT_API_GUIDE.md ${target.label} is missing config redaction detail(s): ${missingTokens.join(", ")}.`
      );
    }
  }

  // 17. GET /api/flights rate-limit parity (max requests, window seconds, max keys, volatile isolate memory)
  let flightRateMax = 20;
  let flightRateWindowSec = 60;
  let flightRateMaxKeys = 500;
  const flightMaxMatch = serverSource.match(/FLIGHT_RATE_LIMIT_MAX\s*=\s*(\d+)/);
  if (flightMaxMatch) flightRateMax = Number(flightMaxMatch[1]);
  const flightWindowMatch = serverSource.match(/FLIGHT_RATE_LIMIT_WINDOW_MS\s*=\s*(\d+)(?:\s*\*\s*(\d+))?/);
  if (flightWindowMatch) {
    const ms = flightWindowMatch[2]
      ? Number(flightWindowMatch[1]) * Number(flightWindowMatch[2])
      : Number(flightWindowMatch[1]);
    flightRateWindowSec = Math.round(ms / 1000);
  }
  const flightMaxKeysMatch = serverSource.match(/FLIGHT_RATE_LIMIT_MAX_KEYS\s*=\s*(\d+)/);
  if (flightMaxKeysMatch) flightRateMaxKeys = Number(flightMaxKeysMatch[1]);

  const flightsSection = extractEndpointSection(guideSource, "GET", "/api/flights");
  const missingFlightDetails = [];
  if (!flightsSection || !new RegExp(`\\b${flightRateMax}\\s+requests?\\b`, "i").test(flightsSection)) {
    missingFlightDetails.push(`${flightRateMax} requests`);
  }
  if (!flightsSection || !new RegExp(`\\b${flightRateWindowSec}\\s*(?:seconds?|sec|s)\\b`, "i").test(flightsSection)) {
    missingFlightDetails.push(`${flightRateWindowSec} seconds`);
  }
  if (!flightsSection || !new RegExp(`\\b${flightRateMaxKeys}[\\s-]+key`, "i").test(flightsSection)) {
    missingFlightDetails.push(`${flightRateMaxKeys}-key cap`);
  }
  if (!flightsSection || !/(?:volatile|isolate)[\s\S]{0,40}memory/i.test(flightsSection)) {
    missingFlightDetails.push("volatile isolate memory");
  }
  if (missingFlightDetails.length > 0) {
    issues.push(
      `docs/AI_AGENT_API_GUIDE.md GET /api/flights is missing rate-limit detail(s): ${missingFlightDetails.join(", ")}.`
    );
  }

  // 18. POST /api/facilities zone-code regex validation and 400 bad_request response parity
  const zoneRegexMatch = serverSource.match(/FACILITY_ZONE_CODE_REGEX\s*=\s*\/([^/]+)\//);
  const expectedZoneRegex = zoneRegexMatch ? `/${zoneRegexMatch[1]}/` : "/^[A-Za-z0-9_-]{1,16}$/";
  const facilityZoneFields = ["wfo", "countyFips", "zoneUgc", "fireZone", "radarStation"];
  const postFacilitiesSection = extractEndpointSection(guideSource, "POST", "/api/facilities");
  const missingFacilityValidation = [];
  for (const field of facilityZoneFields) {
    if (!postFacilitiesSection || !new RegExp(`\\b${field}\\b`).test(postFacilitiesSection)) {
      missingFacilityValidation.push(field);
    }
  }
  if (!postFacilitiesSection || !postFacilitiesSection.includes(expectedZoneRegex)) {
    missingFacilityValidation.push(expectedZoneRegex);
  }
  if (
    !postFacilitiesSection ||
    !/\b400\b/.test(postFacilitiesSection) ||
    !/\bbad_request\b/.test(postFacilitiesSection)
  ) {
    missingFacilityValidation.push("400 bad_request");
  }
  if (missingFacilityValidation.length > 0) {
    issues.push(
      `docs/AI_AGENT_API_GUIDE.md POST /api/facilities is missing zone-code validation detail(s): ${missingFacilityValidation.join(", ")}.`
    );
  }

  // 19. MCP runtime options (APP_URL, ADMIN_API_KEY, fail-closed startup, REGION_ALERTS_API_TIMEOUT_MS default)
  let mcpTimeoutMs = 15000;
  if (mcpSource) {
    const timeoutMatch = mcpSource.match(/DEFAULT_API_TIMEOUT_MS\s*=\s*([\d_]+)/);
    if (timeoutMatch) mcpTimeoutMs = Number(timeoutMatch[1].replace(/_/g, ""));
  }
  const missingMcpDetails = [];
  if (!/\bAPP_URL\b/.test(guideSource)) missingMcpDetails.push("APP_URL");
  if (
    !/REGION_ALERTS_API_KEY[\s\S]{0,80}ADMIN_API_KEY|ADMIN_API_KEY[\s\S]{0,80}REGION_ALERTS_API_KEY/.test(guideSource)
  ) {
    missingMcpDetails.push("ADMIN_API_KEY fallback");
  }
  if (!/fail(?:s)?\s+closed/i.test(guideSource)) {
    missingMcpDetails.push("fail-closed startup");
  }
  if (!/\bREGION_ALERTS_API_TIMEOUT_MS\b/.test(guideSource)) {
    missingMcpDetails.push("REGION_ALERTS_API_TIMEOUT_MS");
  }
  if (!new RegExp(`REGION_ALERTS_API_TIMEOUT_MS[\\s\\S]{0,160}\\b${mcpTimeoutMs}\\b`).test(guideSource)) {
    missingMcpDetails.push(`default timeout ${mcpTimeoutMs} ms`);
  }
  if (missingMcpDetails.length > 0) {
    issues.push(
      `docs/AI_AGENT_API_GUIDE.md MCP runtime configuration is missing detail(s): ${missingMcpDetails.join(", ")}.`
    );
  }

  // 20. Outbound HTTP alert dispatch retry defaults parity (server/src/http.js DISPATCH_RETRY_DEFAULTS)
  let dispatchMaxRetries = 2;
  let dispatchBackoffMs = [500, 1500];
  let dispatchMaxRetryAfterMs = 3000;
  if (httpSource) {
    const retryBlockMatch = httpSource.match(/DISPATCH_RETRY_DEFAULTS\s*=\s*Object\.freeze\(\s*\{([\s\S]*?)\}\s*\)/);
    if (retryBlockMatch) {
      const retryBlock = retryBlockMatch[1];
      const maxRetriesMatch = retryBlock.match(/maxRetries\s*:\s*(\d+)/);
      if (maxRetriesMatch) dispatchMaxRetries = Number(maxRetriesMatch[1]);
      const backoffMatch = retryBlock.match(/backoffMs\s*:\s*(?:Object\.freeze\(\s*)?\[([^\]]+)\]/);
      if (backoffMatch) {
        dispatchBackoffMs = backoffMatch[1]
          .split(",")
          .map((v) => Number(v.trim()))
          .filter((n) => Number.isFinite(n));
      }
      const maxRetryAfterMatch = retryBlock.match(/maxRetryAfterMs\s*:\s*(\d+)/);
      if (maxRetryAfterMatch) dispatchMaxRetryAfterMs = Number(maxRetryAfterMatch[1]);
    }
  }
  const expectedBackoffStr = `[${dispatchBackoffMs.join(", ")}]`;
  const missingRetryDetails = [];
  if (!/\bDISPATCH_RETRY_DEFAULTS\b/.test(guideSource)) {
    missingRetryDetails.push("DISPATCH_RETRY_DEFAULTS");
  }
  if (!new RegExp(`maxRetries\\s*:\\s*${dispatchMaxRetries}\\b`).test(guideSource)) {
    missingRetryDetails.push(`maxRetries: ${dispatchMaxRetries}`);
  }
  if (
    !new RegExp(`backoffMs\\s*:\\s*\\[\\s*${dispatchBackoffMs.map((n) => String(n)).join("\\s*,\\s*")}\\s*\\]`).test(
      guideSource
    )
  ) {
    missingRetryDetails.push(`backoffMs: ${expectedBackoffStr}`);
  }
  if (!new RegExp(`maxRetryAfterMs\\s*:\\s*${dispatchMaxRetryAfterMs}\\b`).test(guideSource)) {
    missingRetryDetails.push(`maxRetryAfterMs: ${dispatchMaxRetryAfterMs}`);
  }
  if (missingRetryDetails.length > 0) {
    issues.push(
      `docs/AI_AGENT_API_GUIDE.md is missing HTTP dispatch retry default(s): ${missingRetryDetails.join(", ")}.`
    );
  }

  return issues;
}

// --- MAIN ---
function runAuditCli() {
  if (!fs.existsSync(SERVER_FILE)) {
    console.error("❌ server/src/index.js not found.");
    process.exit(1);
  }
  if (!fs.existsSync(API_GUIDE_FILE)) {
    console.error("❌ docs/AI_AGENT_API_GUIDE.md not found.");
    process.exit(1);
  }

  const serverSource = fs.readFileSync(SERVER_FILE, "utf-8");
  const guideSource = fs.readFileSync(API_GUIDE_FILE, "utf-8");
  const mcpSource = fs.existsSync(MCP_SERVER_FILE) ? fs.readFileSync(MCP_SERVER_FILE, "utf-8") : "";
  const usersSource = fs.existsSync(USERS_FILE) ? fs.readFileSync(USERS_FILE, "utf-8") : "";
  const alertsCacheSource = fs.existsSync(ALERTS_CACHE_FILE) ? fs.readFileSync(ALERTS_CACHE_FILE, "utf-8") : "";
  const configSource = fs.existsSync(CONFIG_FILE) ? fs.readFileSync(CONFIG_FILE, "utf-8") : "";
  const httpSource = fs.existsSync(HTTP_FILE) ? fs.readFileSync(HTTP_FILE, "utf-8") : "";

  const implementedRoutes = parseServerRoutes(serverSource);
  const documentedRoutes = parseDocumentedRoutes(guideSource);

  const missingFromDocs = [...implementedRoutes].filter((r) => !documentedRoutes.has(r)).sort();
  const undocumentedOrStale = [...documentedRoutes].filter((r) => !implementedRoutes.has(r)).sort();
  const hygieneIssues = scanDocHygiene(getMarkdownFilesToScan());
  const contractParityIssues = auditContractParity({
    serverSource,
    guideSource,
    mcpSource,
    usersSource,
    alertsCacheSource,
    configSource,
    httpSource
  });

  let hasFailures = false;

  if (missingFromDocs.length > 0) {
    hasFailures = true;
    console.error(
      `\n❌ ${missingFromDocs.length} implemented /api/* route(s) are missing from docs/AI_AGENT_API_GUIDE.md:`
    );
    for (const r of missingFromDocs) {
      console.error(`   + ${r}`);
    }
  }

  if (undocumentedOrStale.length > 0) {
    hasFailures = true;
    console.error(
      `\n❌ ${undocumentedOrStale.length} documented route(s) in docs/AI_AGENT_API_GUIDE.md do not exist in server/src/index.js:`
    );
    for (const r of undocumentedOrStale) {
      console.error(`   - ${r}`);
    }
  }

  if (hygieneIssues.length > 0) {
    hasFailures = true;
    console.error(`\n❌ ${hygieneIssues.length} documentation hygiene issue(s) found:`);
    for (const issue of hygieneIssues) {
      console.error(`   ! ${issue}`);
    }
  }

  if (contractParityIssues.length > 0) {
    hasFailures = true;
    console.error(`\n❌ ${contractParityIssues.length} API/MCP contract parity issue(s) found:`);
    for (const issue of contractParityIssues) {
      console.error(`   ! ${issue}`);
    }
  }

  if (hasFailures) {
    console.error("\n✖ API documentation audit failed. Update docs/server/MCP to match contract.\n");
    process.exit(1);
  }

  console.log(
    `✓ API docs audit passed: ${implementedRoutes.size}/${implementedRoutes.size} implemented /api/* routes documented (100% coverage), 0 hygiene issues, and 0 contract parity issues.`
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runAuditCli();
}
