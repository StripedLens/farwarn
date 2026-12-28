// web/src/core/utils.js
// Shared sanitization, formatting, spatial geometry, and DOM utilities.

import { state } from "./state.js";

// --- HTML SANITIZATION ---
const HTML_ESCAPE_RE = /[&<>"']/;

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  const s = String(str);
  if (!HTML_ESCAPE_RE.test(s)) return s;
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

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

// --- TOAST NOTIFICATIONS ---
export function showToast(message, type = "info", duration = 4000) {
  if (typeof document === "undefined") return;
  const container = document.getElementById("toast-container");
  if (!container) return;
  const item = document.createElement("div");
  item.className = `toast-item toast-${type}`;
  const icon = type === "success" ? "✅" : type === "error" ? "❌" : type === "warning" ? "⚠️" : "ℹ️";
  item.innerHTML = `<span style="font-size: 16px;">${icon}</span><span style="flex: 1; line-height: 1.4;">${escapeHtml(message)}</span>`;
  container.appendChild(item);
  setTimeout(() => {
    item.style.opacity = "0";
    item.style.transform = "translateX(100%)";
    setTimeout(() => item.remove(), 300);
  }, duration);
}

export { showConfirmDialog, showPromptDialog, showCopyTextDialog } from "./dialogs.js";

// --- USER STATUS LABEL FORMATTER ---
const USER_STATUS_LABELS = {
  pending_approval: "Pending approval",
  approved: "Approved",
  disabled: "Disabled"
};

export function formatUserStatusLabel(status) {
  if (status === null || status === undefined) return "";
  const key = String(status).trim().toLowerCase();
  if (USER_STATUS_LABELS[key]) return USER_STATUS_LABELS[key];
  return key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
// --- DEDUPLICATED ALERT TIER HELPER ---
export function isTierDisabled(disabledList, key) {
  if (!Array.isArray(disabledList) || disabledList.length === 0 || !key) return false;
  const target = String(key).toLowerCase();
  return disabledList.some((k) => String(k).toLowerCase() === target);
}

// --- FEED MASTER TOGGLE HELPER ---
export function isFeedMasterDisabled(provider) {
  if (!state.systemConfig) return false;
  const prov = (provider || "").toLowerCase().trim();
  const feeds = state.systemConfig.feeds || {};
  if (feeds[prov] !== undefined) {
    return feeds[prov].enabled === false;
  }
  if (state.systemConfig[prov] !== undefined && typeof state.systemConfig[prov].enabled === "boolean") {
    return state.systemConfig[prov].enabled === false;
  }
  return false;
}

// --- SPATIAL HAVERSINE DISTANCE ---
export function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 3958.8; // Earth radius in miles
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// --- TIME FORMATTING HELPERS ---
export function formatFeedTimeAgo(ts) {
  if (!ts) return "never";
  const diffSec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function getLocalTimeZoneAbbr(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "UTC";
  try {
    const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: "short" }).formatToParts(d);
    const tzPart = parts.find((p) => p.type === "timeZoneName")?.value?.trim();
    if (tzPart) return tzPart;
  } catch {
    // Fallback below
  }
  return "UTC";
}

export function formatTimeWithZone(dateInput) {
  if (!dateInput) return "";
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const timeStr = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const tz = getLocalTimeZoneAbbr(d);
  return `${timeStr} ${tz}`;
}

export function formatDateTimeWithZone(dateInput) {
  if (!dateInput) return "";
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const datePart = d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
  const timePart = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const tz = getLocalTimeZoneAbbr(d);
  return `${datePart}, ${timePart} ${tz}`;
}

const TELEMETRY_LABELS = {
  tornadoClassification: "Tornado Verification",
  tornadoDetection: "Tornado Detection",
  tornadoVerified: "Tornado Confirmed",
  maxHailSize: "Max Hail Size",
  hailLabel: "Hail Size Comparison",
  hailThreat: "Hail Threat",
  hailSeverity: "Hail Severity",
  maxWindGust: "Max Wind Gust",
  windThreat: "Wind Threat",
  damageThreat: "Damage Threat",
  vtec: "VTEC Code",
  productId: "Product ID",
  awipsId: "AWIPS ID",
  spsCategory: "Statement Category",
  spsLabel: "Category Summary",
  magnitude: "Magnitude",
  depthKm: "Depth (km)",
  place: "Epicenter",
  aqi: "Air Quality Index",
  category: "Hazard Category",
  advisoryUrl: "Official Advisory"
};

export function formatTelemetryLabel(key) {
  if (!key) return "";
  const str = String(key);
  if (TELEMETRY_LABELS[str]) return TELEMETRY_LABELS[str];
  return str
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatAbbreviatedTimeWindow(alert) {
  if (!alert) return "";
  const startRaw = alert.effective || alert.onset || alert.sent || alert.time || alert.issued || alert.updated;
  const endRaw = alert.expires || alert.ends;
  const startDate = startRaw ? new Date(startRaw) : null;
  const endDate = endRaw ? new Date(endRaw) : null;
  const validStart = startDate && !Number.isNaN(startDate.getTime()) ? startDate : null;
  const validEnd = endDate && !Number.isNaN(endDate.getTime()) ? endDate : null;
  if (!validStart && !validEnd) return "";

  const tz = getLocalTimeZoneAbbr(validEnd || validStart);

  function getPart(d) {
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const h24 = d.getHours();
    const min = d.getMinutes();
    const period = h24 >= 12 ? "P" : "A";
    const h12 = h24 % 12 || 12;
    const timeStr = min === 0 ? `${h12}${period}` : `${h12}:${String(min).padStart(2, "0")}${period}`;
    return { dateStr: `${m}/${day}`, timeStr };
  }

  if (validStart && validEnd) {
    const s = getPart(validStart);
    const e = getPart(validEnd);
    if (s.dateStr === e.dateStr) {
      if (s.timeStr === e.timeStr) return `${s.dateStr} ${s.timeStr} ${tz}`;
      return `${s.dateStr} ${s.timeStr}-${e.timeStr} ${tz}`;
    }
    return `${s.dateStr} ${s.timeStr} - ${e.dateStr} ${e.timeStr} ${tz}`;
  }
  if (validEnd) {
    const e = getPart(validEnd);
    return `Until ${e.dateStr} ${e.timeStr} ${tz}`;
  }
  const s = getPart(validStart);
  return `From ${s.dateStr} ${s.timeStr} ${tz}`;
}

export function formatWaypointTimeTag(wp) {
  if (!wp) return "";
  const raw = String(wp.timeLabel || wp.validTime || "").trim();
  if (!raw) return "";

  const cleanMatch = raw.match(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\w*\s+([0-9]{1,2}(?::[0-9]{2})?\s*(?:AM|PM))/i);
  if (cleanMatch) {
    const day = cleanMatch[1].slice(0, 3);
    const hour = cleanMatch[2].replace(/\s+/g, "").toUpperCase();
    return `${day} ${hour}`;
  }

  const hourAmPmMatch = raw.match(/([0-9]{1,2})(?::[0-9]{2})?\s*(AM|PM)/i);
  const dayNameMatch = raw.match(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*\b/i);
  const monthDayMatch = raw.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*([0-9]{1,2})\b/i);

  if (hourAmPmMatch) {
    const hourStr = `${hourAmPmMatch[1]}${hourAmPmMatch[2].toUpperCase()}`;
    if (dayNameMatch) return `${dayNameMatch[1].slice(0, 3)} ${hourStr}`;
    if (monthDayMatch) return `${monthDayMatch[1].slice(0, 3)} ${monthDayMatch[2]} ${hourStr}`;
    return hourStr;
  }

  return raw.length > 8 ? raw.slice(0, 8) : raw;
}

// --- FACILITY COORDINATE VALIDATION ---
export function getFacilityCoords(facility) {
  if (!facility) return null;
  const lat = Number(facility.lat ?? facility.latitude);
  const lon = Number(facility.lon ?? facility.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (lat === 0 && lon === 0) return null;
  return { lat, lon };
}

export function populateGroupSelect(selectId) {
  if (typeof document === "undefined") return;
  const select = document.getElementById(selectId);
  if (!select) return;
  const currentVal = select.value;
  const nonRootGroups = (state.currentGroups || []).filter((g) => !g.isMasterRoot && !String(g.id).startsWith("root:"));
  select.innerHTML = nonRootGroups
    .map((g) => `<option value="${escapeHtml(g.id)}">${escapeHtml(g.name || g.id)}</option>`)
    .join("");
  if (currentVal && nonRootGroups.some((g) => g.id === currentVal)) {
    select.value = currentVal;
  } else if (nonRootGroups.length > 0) {
    const defGrp = nonRootGroups.find((g) => String(g.id).startsWith("default:")) || nonRootGroups[0];
    select.value = defGrp.id;
  }
}

// --- MULTI-WORLD COORDINATE & GEOMETRY SHIFTERS ---
export function shiftGeoJsonCoordinates(coords, lonOffset) {
  if (!Array.isArray(coords)) return coords;
  if (typeof coords[0] === "number") {
    return [coords[0] + lonOffset, coords[1]];
  }
  return coords.map((c) => shiftGeoJsonCoordinates(c, lonOffset));
}

export function cloneGeometryWithLonOffset(geometry, lonOffset) {
  if (!geometry || !geometry.coordinates || lonOffset === 0) return geometry;
  return {
    ...geometry,
    coordinates: shiftGeoJsonCoordinates(geometry.coordinates, lonOffset)
  };
}

// --- CURVE SMOOTHING ALGORITHM (CHAIKIN) ---
export function smoothCoordinates(coords, iterations = 2) {
  if (!Array.isArray(coords) || coords.length < 3) return coords;
  if (coords.length >= 60) return coords;
  let current = coords;

  for (let it = 0; it < iterations; it++) {
    const smoothed = [];
    const isClosed =
      current.length > 2 &&
      current[0][0] === current[current.length - 1][0] &&
      current[0][1] === current[current.length - 1][1];
    const n = isClosed ? current.length - 1 : current.length;

    for (let i = 0; i < n; i++) {
      const p0 = current[i];
      const p1 = current[(i + 1) % n];

      const q = [0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]];
      const r = [0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]];
      smoothed.push(q, r);
    }

    if (isClosed && smoothed.length > 0) {
      smoothed.push([smoothed[0][0], smoothed[0][1]]);
    }
    current = smoothed;
  }
  return current;
}

export function smoothGeoJsonGeometry(geom) {
  if (!geom || !geom.coordinates) return geom;
  if (geom.type === "Polygon") {
    return {
      type: "Polygon",
      coordinates: geom.coordinates.map((ring) => smoothCoordinates(ring, 2))
    };
  }
  if (geom.type === "MultiPolygon") {
    return {
      type: "MultiPolygon",
      coordinates: geom.coordinates.map((poly) => poly.map((ring) => smoothCoordinates(ring, 2)))
    };
  }
  return geom;
}

// --- POINT IN POLYGON TESTS ---
export function pointInRing(lat, lng, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0],
      yi = ring[i][1];
    const xj = ring[j][0],
      yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInGeoJsonGeometry(latlng, geometry, mapInstance = state.mapInstance) {
  if (!geometry || !geometry.type || !geometry.coordinates) return false;
  const lat = latlng.lat;
  const lng = latlng.lng;

  if (geometry.type === "Polygon") {
    if (!geometry.coordinates[0] || geometry.coordinates[0].length < 3) return false;
    const inOuter = pointInRing(lat, lng, geometry.coordinates[0]);
    if (!inOuter) return false;
    for (let k = 1; k < geometry.coordinates.length; k++) {
      if (pointInRing(lat, lng, geometry.coordinates[k])) return false;
    }
    return true;
  }

  if (geometry.type === "MultiPolygon") {
    for (const poly of geometry.coordinates) {
      if (poly[0] && pointInRing(lat, lng, poly[0])) return true;
    }
    return false;
  }

  if (geometry.type === "Point") {
    const pLon = geometry.coordinates[0];
    const pLat = geometry.coordinates[1];
    if (mapInstance) {
      const p1 = mapInstance.latLngToLayerPoint(latlng);
      const p2 = mapInstance.latLngToLayerPoint([pLat, pLon]);
      return Math.hypot(p1.x - p2.x, p1.y - p2.y) <= 18;
    }
    const dLat = Math.abs(lat - pLat);
    const dLng = Math.abs(lng - pLon);
    return dLat * dLat + dLng * dLng < 0.08;
  }

  return false;
}

// --- COUNTY & JURISDICTION DICTIONARIES ---
export const SC_COUNTY_MAP = {
  "001": "Abbeville",
  "003": "Aiken",
  "005": "Allendale",
  "007": "Anderson",
  "009": "Bamberg",
  "011": "Barnwell",
  "013": "Beaufort",
  "015": "Berkeley",
  "017": "Calhoun",
  "019": "Charleston",
  "021": "Cherokee",
  "023": "Chester",
  "025": "Chesterfield",
  "027": "Clarendon",
  "029": "Colleton",
  "031": "Darlington",
  "033": "Dillon",
  "035": "Dorchester",
  "037": "Edgefield",
  "039": "Fairfield",
  "041": "Florence",
  "043": "Georgetown",
  "045": "Greenville",
  "047": "Greenwood",
  "049": "Hampton",
  "051": "Horry",
  "053": "Jasper",
  "055": "Kershaw",
  "057": "Lancaster",
  "059": "Laurens",
  "061": "Lee",
  "063": "Lexington",
  "065": "McCormick",
  "067": "Marion",
  "069": "Marlboro",
  "071": "Newberry",
  "073": "Oconee",
  "075": "Orangeburg",
  "077": "Pickens",
  "079": "Richland",
  "081": "Saluda",
  "083": "Spartanburg",
  "085": "Sumter",
  "087": "Union",
  "089": "Williamsburg",
  "091": "York"
};

export const US_STATE_CODES = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  florida: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kentucky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
  "district of columbia": "DC",
  "puerto rico": "PR",
  guam: "GU",
  "virgin islands": "VI",
  "american samoa": "AS",
  "northern mariana islands": "MP"
};

export const US_COUNTRY_CODES = new Set(["us", "usa", "pr", "vi", "gu", "mp", "as", "um"]);
export const US_JURISDICTION_SET = new Set([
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
  "WY",
  "DC",
  "PR",
  "VI",
  "GU",
  "MP",
  "AS"
]);

export function isCountyCode(val) {
  if (!val || typeof val !== "string") return false;
  const s = val.trim();
  return /^[A-Za-z]{2,3}[CZ]\d{3}$/i.test(s) || /^\d{5}$/.test(s);
}

export function lookupCountyNameFromCode(code) {
  if (!code || typeof code !== "string") return null;
  const clean = code.trim().toUpperCase();
  const scMatch = clean.match(/^SC[CZ](\d{3})$/i) || clean.match(/^45(\d{3})$/);
  if (scMatch && SC_COUNTY_MAP[scMatch[1]]) {
    return SC_COUNTY_MAP[scMatch[1]];
  }
  return null;
}

export function cleanCountyName(val) {
  if (!val || typeof val !== "string") return "";
  const s = val.trim();
  if (isCountyCode(s)) {
    const resolved = lookupCountyNameFromCode(s);
    return resolved || "";
  }
  return s.replace(/\s+County$/i, "").trim();
}

export function normalizeStateCode(rawState) {
  if (!rawState) return "";
  const clean = rawState.trim().toLowerCase();
  if (clean.length === 2) return clean.toUpperCase();
  return US_STATE_CODES[clean] || rawState.slice(0, 2).toUpperCase();
}

export function isUsJurisdiction(item) {
  if (!item) return false;
  if (item.raw?.tigerLine || item.raw?.addressComponents?.state) return true;

  const cCode = (item.raw?.properties?.countrycode || item.raw?.address?.country_code || item.raw?.country_code || "")
    .toLowerCase()
    .trim();
  if (cCode) return US_COUNTRY_CODES.has(cCode);

  const country = (item.raw?.properties?.country || item.raw?.address?.country || "").toLowerCase();
  if (
    country &&
    (country.includes("united states") ||
      country === "usa" ||
      country.includes("puerto rico") ||
      country.includes("guam") ||
      country.includes("virgin islands") ||
      country.includes("american samoa") ||
      country.includes("mariana"))
  ) {
    return true;
  }

  const st = (item.state || "").toUpperCase().trim();
  if (st && US_JURISDICTION_SET.has(st)) return true;

  return false;
}

export function getDegradedFeedSummary(feedStatus) {
  if (!feedStatus || !feedStatus.feeds || typeof feedStatus.feeds !== "object") {
    return {
      isDegraded: false,
      isStale: false,
      total: 0,
      healthy: 0,
      degradedFeeds: [],
      namesText: "",
      signature: "ok"
    };
  }
  const entries = Object.entries(feedStatus.feeds);
  const total = entries.length;
  const degradedFeeds = entries
    .filter(([, info]) => info && info.ok === false)
    .map(([key, info]) => ({
      key,
      label: key.toUpperCase(),
      unreachableMins: typeof info.unreachableMins === "number" ? info.unreachableMins : 0,
      isStale: Boolean(info.isStale || info.status === "stale"),
      error: info.error || null
    }))
    .sort((a, b) => {
      if (a.isStale !== b.isStale) return a.isStale ? -1 : 1;
      if (a.unreachableMins !== b.unreachableMins) return b.unreachableMins - a.unreachableMins;
      return a.key.localeCompare(b.key);
    });
  const healthy = total - degradedFeeds.length;
  const isDegraded = degradedFeeds.length > 0;
  const isStale = degradedFeeds.some((f) => f.isStale);
  const namesText = degradedFeeds.map((f) => f.label).join(", ");
  const signature = isDegraded
    ? `${isStale ? "stale" : "degraded"}:${degradedFeeds.map((f) => `${f.key}:${f.unreachableMins}:${f.isStale ? 1 : 0}`).join(",")}`
    : "ok";

  return {
    isDegraded,
    isStale,
    total,
    healthy,
    degradedFeeds,
    namesText,
    signature
  };
}

// --- FACILITY / GROUP MATCHING ---
export function facilityMatchesGroup(f, g) {
  if (!f || !g) return false;
  const fg = String(f.groupId || f.group || "")
    .trim()
    .toLowerCase();
  const gid = String(g.id || "")
    .trim()
    .toLowerCase();
  const gname = String(g.name || "")
    .trim()
    .toLowerCase();
  if (!fg) return false;
  if (fg === gid || fg === gname) return true;
  if (gname.includes(" - ")) {
    const prefix = gname.split(" - ")[0].trim();
    if (fg === prefix || fg.startsWith(prefix + " ") || fg.startsWith(prefix + "-")) return true;
  }
  if (fg.includes(" - ")) {
    const fgPrefix = fg.split(" - ")[0].trim();
    const gPrefix = gname.includes(" - ") ? gname.split(" - ")[0].trim() : gname;
    if (gid === fgPrefix || gPrefix === fgPrefix) return true;
  }
  return false;
}

const facilityGroupIndexCache = new WeakMap();

function getFacilityGroupIndex(groups) {
  const cached = facilityGroupIndexCache.get(groups);
  if (cached && cached.length === groups.length) {
    return cached;
  }

  const exactMap = new Map();
  const dashPrefixMap = new Map();
  const fgPrefixMap = new Map();

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (!g) continue;
    const gid = String(g.id || "")
      .trim()
      .toLowerCase();
    const gname = String(g.name || "")
      .trim()
      .toLowerCase();

    if (gid && !exactMap.has(gid)) exactMap.set(gid, g);
    if (gname && !exactMap.has(gname)) exactMap.set(gname, g);

    const hasDashSeparator = gname.includes(" - ");
    const gPrefix = hasDashSeparator ? gname.split(" - ")[0].trim() : gname;

    if (hasDashSeparator && !dashPrefixMap.has(gPrefix)) {
      dashPrefixMap.set(gPrefix, { group: g, index: i });
    }
    if (!fgPrefixMap.has(gid)) {
      fgPrefixMap.set(gid, { group: g, index: i });
    }
    if (!fgPrefixMap.has(gPrefix)) {
      fgPrefixMap.set(gPrefix, { group: g, index: i });
    }
  }

  const index = {
    length: groups.length,
    exactMap,
    dashPrefixMap,
    fgPrefixMap
  };
  facilityGroupIndexCache.set(groups, index);
  return index;
}

export function resolveFacilityGroup(f, groups = state.currentGroups) {
  if (!f || !Array.isArray(groups) || groups.length === 0) return null;
  const fg = String(f.groupId || f.group || "")
    .trim()
    .toLowerCase();
  if (!fg) return null;

  const { exactMap, dashPrefixMap, fgPrefixMap } = getFacilityGroupIndex(groups);

  // 1. Exact ID or exact full name match first
  const exact = exactMap.get(fg);
  if (exact) return exact;

  // 2. Prefix code match (e.g. "02.03.08" -> "02.03.08 - Columbia SC")
  // Preserve exact array-order precedence of groups.find((g) => facilityMatchesGroup(f, g)).
  let best = null;
  const consider = (candidate) => {
    if (candidate && (!best || candidate.index < best.index)) {
      best = candidate;
    }
  };

  if (dashPrefixMap.size > 0) {
    consider(dashPrefixMap.get(fg));
    for (let pos = 0; pos < fg.length; pos++) {
      const ch = fg.charCodeAt(pos);
      if (ch === 32 || ch === 45) {
        // " " or "-"
        consider(dashPrefixMap.get(fg.slice(0, pos)));
      }
    }
  }

  if (fg.includes(" - ")) {
    const fgPrefix = fg.split(" - ")[0].trim();
    consider(fgPrefixMap.get(fgPrefix));
  }

  return best ? best.group : null;
}
