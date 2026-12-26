// web/src/alerts/telemetry.js
// Dedicated human-readable formatter for alert.telemetry payloads (NWS, WPC, GDELT, Tsunami).

import { escapeHtml, sanitizeHttpUrl } from "../core/utils.js";

export const INTERNAL_TELEMETRY_KEYS = new Set(["vtec", "productId", "awipsId", "matchMethod", "sourceService"]);

export const TELEMETRY_LABELS = {
  // NWS
  maxHailSize: "Max Hail Size",
  hailLabel: "Hail Description",
  hailThreat: "Hail Threat",
  hailSeverity: "Hail Severity",
  maxWindGust: "Max Wind Gust",
  windThreat: "Wind Threat",
  damageThreat: "Damage Threat",
  tornadoClassification: "Tornado Status",
  tornadoDetection: "Tornado Detection",
  tornadoVerified: "Tornado Verified",
  spsCategory: "Advisory Category",
  spsLabel: "Advisory Type",

  // WPC
  day: "Outlook Day",
  riskCode: "Risk Code",
  riskLevel: "Risk Level",
  flashFloodProbability: "Flash Flood Probability",
  validTime: "Valid Time",
  issueTime: "Issue Time",

  // GDELT
  articleUrl: "Source Article",
  domain: "Publisher",
  pubTime: "Published",
  matchedKeyword: "Matched Keyword",
  matchedLocations: "Matched Locations",
  distanceMiles: "Distance",
  reportedCoordinates: "Reported Coordinates",
  relatedArticles: "Related Articles",

  // Tsunami
  issuingCenter: "Issuing Center",
  areaDesc: "Affected Area",

  // Internal diagnostic reference
  vtec: "VTEC Code",
  productId: "Product ID",
  awipsId: "AWIPS ID",
  matchMethod: "Match Method",
  sourceService: "Source Service"
};

const TIMESTAMP_KEYS = new Set(["pubTime", "validTime", "issueTime", "issued", "updated", "effective", "expires"]);
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

export function formatTelemetryLabel(key) {
  const k = String(key || "").trim();
  if (!k) return "";
  if (TELEMETRY_LABELS[k]) return TELEMETRY_LABELS[k];
  return k
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatReadableTimestamp(raw) {
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return null;
  try {
    return dt.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  } catch {
    return dt.toISOString();
  }
}

function formatAllCapsPhrase(text) {
  if (/^[A-Z0-9\s/_-]+$/.test(text) && /[A-Z]{2,}/.test(text) && text.includes(" ")) {
    return text.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return text;
}

export function formatTelemetryValue(key, value) {
  if (value === null || value === undefined) return null;

  if (typeof value === "boolean") {
    return { type: "text", text: value ? "Yes" : "No" };
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    if (key === "distanceMiles") {
      const unit = value === 1 ? "mile" : "miles";
      return { type: "text", text: `${value} ${unit}` };
    }
    if (key === "day") {
      return { type: "text", text: `Day ${value}` };
    }
    return { type: "text", text: String(value) };
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (key === "articleUrl" || /url$/i.test(key) || /link$/i.test(key)) {
      const safeUrl = sanitizeHttpUrl(trimmed);
      if (!safeUrl) return null;
      return { type: "link", href: safeUrl, text: "Open Article" };
    }

    if (TIMESTAMP_KEYS.has(key) || ISO_DATETIME_RE.test(trimmed)) {
      const formatted = formatReadableTimestamp(trimmed);
      if (formatted) return { type: "text", text: formatted };
    }

    if (key === "hailThreat" || key === "windThreat" || key === "damageThreat") {
      return { type: "text", text: formatAllCapsPhrase(trimmed) };
    }

    return { type: "text", text: trimmed };
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return null;

    if (
      key === "reportedCoordinates" &&
      value.length >= 2 &&
      Number.isFinite(Number(value[0])) &&
      Number.isFinite(Number(value[1]))
    ) {
      return {
        type: "text",
        text: `${Number(value[0]).toFixed(4)}, ${Number(value[1]).toFixed(4)}`
      };
    }

    const primitives = value
      .filter((item) => item !== null && item !== undefined && typeof item !== "object")
      .map((item) => String(item).trim())
      .filter(Boolean);

    if (primitives.length > 0) {
      return { type: "text", text: primitives.join(", ") };
    }
    return null;
  }

  // Never emit [object Object] for nested objects
  return null;
}

export function extractRelatedArticles(telemetry) {
  if (!telemetry || !Array.isArray(telemetry.relatedArticles)) return [];
  const articles = [];
  const seen = new Set();

  for (const raw of telemetry.relatedArticles) {
    if (!raw || typeof raw !== "object") continue;
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const publisher = typeof raw.publisher === "string" ? raw.publisher.trim() : "";
    const safeUrl = sanitizeHttpUrl(raw.url);
    if (!title && !safeUrl) continue;

    const dedupeKey = safeUrl || `${title}|${publisher}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    articles.push({
      title: title || safeUrl,
      publisher,
      url: safeUrl
    });
  }

  return articles;
}

export function partitionAlertTelemetry(telemetry) {
  if (!telemetry || typeof telemetry !== "object") {
    return { primary: [], relatedArticles: [], technical: [] };
  }

  const primary = [];
  const technical = [];
  const relatedArticles = extractRelatedArticles(telemetry);

  for (const [key, rawValue] of Object.entries(telemetry)) {
    if (key === "relatedArticles") continue;

    if (INTERNAL_TELEMETRY_KEYS.has(key)) {
      if (rawValue === null || rawValue === undefined) continue;
      const strVal = typeof rawValue === "object" ? "" : String(rawValue).trim();
      if (!strVal) continue;
      technical.push({
        key,
        label: formatTelemetryLabel(key),
        value: strVal
      });
      continue;
    }

    const formatted = formatTelemetryValue(key, rawValue);
    if (!formatted) continue;
    primary.push({
      key,
      label: formatTelemetryLabel(key),
      ...formatted
    });
  }

  return { primary, relatedArticles, technical };
}

export function renderTelemetrySectionsHtml(telemetry) {
  const { primary, relatedArticles, technical } = partitionAlertTelemetry(telemetry);
  const sections = [];

  if (primary.length > 0) {
    sections.push(`
      <div class="alert-detail-section">
        <div class="alert-detail-section-label">Observation Telemetry</div>
        <div class="alert-detail-telem-grid">
          ${primary
            .map((item) => {
              const valueHtml =
                item.type === "link"
                  ? `<a href="${escapeHtml(item.href)}" target="_blank" rel="noopener noreferrer" class="alert-detail-link">${escapeHtml(item.text)} &#8599;</a>`
                  : escapeHtml(item.text);
              return `
                <div class="alert-detail-telem-tile">
                  <span class="alert-detail-telem-k">${escapeHtml(item.label)}</span>
                  <span class="alert-detail-telem-v">${valueHtml}</span>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `);
  }

  if (relatedArticles.length > 0) {
    sections.push(`
      <div class="alert-detail-section">
        <div class="alert-detail-section-label">Related Articles (${relatedArticles.length})</div>
        <div class="alert-detail-articles-list">
          ${relatedArticles
            .map((article) => {
              if (article.url) {
                return `
                  <a href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer" class="alert-detail-article-item">
                    <span class="alert-detail-article-title">${escapeHtml(article.title)}</span>
                    ${article.publisher ? `<span class="alert-detail-article-pub">${escapeHtml(article.publisher)}</span>` : ""}
                  </a>
                `;
              }
              return `
                <div class="alert-detail-article-item is-static">
                  <span class="alert-detail-article-title">${escapeHtml(article.title)}</span>
                  ${article.publisher ? `<span class="alert-detail-article-pub">${escapeHtml(article.publisher)}</span>` : ""}
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `);
  }

  if (technical.length > 0) {
    const fieldWord = technical.length === 1 ? "field" : "fields";
    sections.push(`
      <details class="alert-detail-tech-ref">
        <summary class="alert-detail-tech-ref-summary">
          <span>Technical Reference (${technical.length} internal ${fieldWord})</span>
        </summary>
        <div class="alert-detail-tech-ref-body">
          ${technical
            .map(
              (item) => `
                <div class="alert-detail-tech-ref-row">
                  <span class="alert-detail-tech-ref-k">${escapeHtml(item.label)}</span>
                  <span class="alert-detail-tech-ref-v">${escapeHtml(item.value)}</span>
                </div>
              `
            )
            .join("")}
        </div>
      </details>
    `);
  }

  return sections.join("");
}
