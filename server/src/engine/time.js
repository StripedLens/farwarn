// server/src/engine/time.js
// Ponytail: Ultra-compact, robust time window formatting for emergency dispatches.

/**
 * Extracts and formats an abbreviated start and end time window for an alert.
 * Examples:
 *   Same day:       "10/9 2P-4:30P EDT"
 *   Same day mins:  "10/9 2:15P-3:45P EDT"
 *   Across days:    "10/9 11P - 10/10 6A EDT"
 *   Expires only:   "Until 10/9 4:30P EDT"
 *   Start only:     "From 10/9 2P EDT"
 *   None:           ""
 *
 * @param {object} alert - Hazard alert object
 * @param {string} [timeZone="America/New_York"] - IANA timezone identifier
 * @returns {string} Abbreviated time string or empty string
 */
export function formatAbbreviatedTimeWindow(alert, timeZone = "America/New_York") {
  if (!alert) return "";

  const startRaw = alert.effective || alert.onset || alert.sent || alert.time || alert.issued || alert.updated;
  const endRaw = alert.expires || alert.ends;

  const startDate = parseDate(startRaw);
  const endDate = parseDate(endRaw);

  if (!startDate && !endDate) return "";

  const tz = timeZone || "America/New_York";

  if (startDate && endDate) {
    const s = getPartInfo(startDate, tz);
    const e = getPartInfo(endDate, tz);

    if (s.dateStr === e.dateStr) {
      if (s.timeStr === e.timeStr) {
        return `${s.dateStr} ${s.timeStr} ${e.tz}`.trim();
      }
      return `${s.dateStr} ${s.timeStr}-${e.timeStr} ${e.tz}`.trim();
    }
    return `${s.dateStr} ${s.timeStr} - ${e.dateStr} ${e.timeStr} ${e.tz}`.trim();
  }

  if (endDate) {
    const e = getPartInfo(endDate, tz);
    return `Until ${e.dateStr} ${e.timeStr} ${e.tz}`.trim();
  }

  const s = getPartInfo(startDate, tz);
  return `From ${s.dateStr} ${s.timeStr} ${s.tz}`.trim();
}

function parseDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

const MAX_FORMATTER_CACHE_SIZE = 64;
const partInfoFormatterCache = new Map();
const localClockFormatterCache = new Map();

function getCachedFormatter(cache, timeZone, buildFormatter) {
  let formatter = cache.get(timeZone);
  if (formatter) return formatter;

  formatter = buildFormatter(timeZone);
  if (cache.size >= MAX_FORMATTER_CACHE_SIZE) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(timeZone, formatter);
  return formatter;
}

function createPartInfoFormatter(timeZone) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hour12: true,
    timeZoneName: "short"
  });
}

function createLocalClockFormatter(timeZone) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function getPartInfo(date, timeZone) {
  try {
    const tz = timeZone || "America/New_York";
    const formatter = getCachedFormatter(partInfoFormatterCache, tz, createPartInfoFormatter);
    const parts = formatter.formatToParts(date);
    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const m = map.month;
    const d = map.day;
    const h = map.hour;
    const min = map.minute;
    const period = (map.dayPeriod || "").toUpperCase().startsWith("A") ? "A" : "P";
    const tzName = map.timeZoneName || "";
    // Abbreviate :00 to just the hour (e.g. 2P vs 2:30P)
    const timeStr = min === "00" ? `${h}${period}` : `${h}:${min}${period}`;
    return {
      month: m,
      day: d,
      dateStr: `${m}/${d}`,
      timeStr,
      tz: tzName
    };
  } catch {
    const m = date.getUTCMonth() + 1;
    const d = date.getUTCDate();
    const h24 = date.getUTCHours();
    const minNum = date.getUTCMinutes();
    const period = h24 >= 12 ? "P" : "A";
    const h12 = h24 % 12 || 12;
    const minStr = minNum === 0 ? "" : `:${String(minNum).padStart(2, "0")}`;
    return {
      month: String(m),
      day: String(d),
      dateStr: `${m}/${d}`,
      timeStr: `${h12}${minStr}${period}`,
      tz: "UTC"
    };
  }
}

/**
 * Extracts 24-hour local clock parts and YYYY-MM-DD date string for a timestamp
 * in the specified IANA timezone, falling back to UTC on invalid timezones.
 *
 * @param {Date|number} [nowDate] - Timestamp in ms or Date instance
 * @param {string} [timeZone="America/New_York"] - IANA timezone identifier
 * @returns {{ hour: number, minute: number, minutes: number, dateStr: string }}
 */
export function getLocalClockParts(nowDate, timeZone = "America/New_York") {
  const tz = timeZone || "America/New_York";
  const dateObj = typeof nowDate === "number" ? new Date(nowDate) : nowDate || new Date();

  let hour = 0;
  let minute = 0;
  let dateStr = "";
  try {
    const formatter = getCachedFormatter(localClockFormatterCache, tz, createLocalClockFormatter);
    const parts = formatter.formatToParts(dateObj);
    const getPart = (t) => parts.find((p) => p.type === t)?.value;
    hour = parseInt(getPart("hour"), 10);
    minute = parseInt(getPart("minute"), 10);
    dateStr = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
  } catch {
    hour = dateObj.getUTCHours();
    minute = dateObj.getUTCMinutes();
    dateStr = dateObj.toISOString().slice(0, 10);
  }

  return {
    hour,
    minute,
    minutes: hour * 60 + minute,
    dateStr
  };
}

/**
 * Parses an "HH:mm" time string into minutes since midnight.
 * Wraps hours modulo 24 and falls back to defaultMinutes on invalid/non-string input.
 *
 * @param {string} timeStr - Time string in "HH:mm" format
 * @param {number} defaultMinutes - Fallback value in minutes
 * @returns {number} Minutes since midnight
 */
export function parseTimeToMinutes(timeStr, defaultMinutes) {
  if (!timeStr || typeof timeStr !== "string") return defaultMinutes;
  const parts = timeStr.split(":");
  if (parts.length < 2 || parts[0].trim() === "" || parts[1].trim() === "") {
    return defaultMinutes;
  }
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return defaultMinutes;
  return (h % 24) * 60 + m;
}

/**
 * Checks whether a given timestamp falls inside configured Quiet Hours.
 * Supports config.quietHours ({ enabled, startTime, endTime }, where startTime > endTime wraps overnight)
 * and falls back to legacy config.reminderWindow when quietHours is absent.
 */
export function isInQuietHours(nowDate, config = {}) {
  const { minutes: rawMinutes } = getLocalClockParts(nowDate, config.timeZone);

  if (config.quietHours && typeof config.quietHours === "object") {
    const qh = config.quietHours;
    if (qh.enabled === false) return false;
    const startM = parseTimeToMinutes(qh.startTime, 20 * 60); // default 20:00 (8 PM)
    const endM = parseTimeToMinutes(qh.endTime, 8 * 60); // default 08:00 (8 AM)
    if (startM === endM) return false;
    const isOvernight = startM > endM;
    return isOvernight ? rawMinutes >= startM || rawMinutes < endM : rawMinutes >= startM && rawMinutes < endM;
  }

  const windowCfg = config.reminderWindow || {};
  if (windowCfg.enabled === false) return false;
  const startM = parseTimeToMinutes(windowCfg.startTime, 8 * 60);
  const endM = parseTimeToMinutes(windowCfg.endTime, 20 * 60);
  const isOvernight = startM > endM;
  const inWindow = isOvernight
    ? rawMinutes >= startM || rawMinutes <= endM
    : rawMinutes >= startM && rawMinutes <= endM;
  return !inWindow;
}

/**
 * Resolves a simulated period ("quiet" or "day") to a UTC epoch timestamp (ms)
 * whose local wall-clock time in `timeZone` falls inside (for "quiet") or outside
 * (for "day") the configured quiet hours window.
 *
 * @param {"day"|"quiet"} period
 * @param {string} [timeZone="America/New_York"]
 * @param {{ enabled?: boolean, startTime?: string, endTime?: string }} [quietHours]
 * @param {Date|number} [baseDate]
 * @returns {number} UTC epoch milliseconds
 */
export function resolveSimulatedPeriodTimestamp(
  period,
  timeZone = "America/New_York",
  quietHours = null,
  baseDate = Date.now()
) {
  const tz = timeZone || "America/New_York";
  const qh = quietHours && typeof quietHours === "object" ? quietHours : {};
  const startM = parseTimeToMinutes(qh.startTime, 20 * 60);
  const endM = parseTimeToMinutes(qh.endTime, 8 * 60);

  const isQuietMinute = (m) => {
    if (startM === endM) return false;
    return startM > endM ? m >= startM || m < endM : m >= startM && m < endM;
  };

  let targetMinutes;
  if (period === "quiet") {
    if (isQuietMinute(2 * 60)) {
      targetMinutes = 2 * 60; // 02:00 local time
    } else if (startM !== endM) {
      const span = startM > endM ? 1440 - startM + endM : endM - startM;
      targetMinutes = (startM + Math.floor(span / 2)) % 1440;
    } else {
      targetMinutes = 2 * 60;
    }
  } else {
    if (!isQuietMinute(14 * 60)) {
      targetMinutes = 14 * 60; // 14:00 local time
    } else if (startM !== endM) {
      const quietSpan = startM > endM ? 1440 - startM + endM : endM - startM;
      const daySpan = 1440 - quietSpan;
      targetMinutes = (endM + Math.floor(daySpan / 2)) % 1440;
    } else {
      targetMinutes = 14 * 60;
    }
  }

  const targetHour = Math.floor(targetMinutes / 60) % 24;
  const targetMin = targetMinutes % 60;
  const refParts = getLocalClockParts(baseDate, tz);
  const [y, mo, d] = refParts.dateStr.split("-").map((n) => parseInt(n, 10));
  let guessMs = Date.UTC(y || 2026, (mo || 1) - 1, d || 1, targetHour, targetMin, 0);

  // Two-pass offset convergence handles all IANA offsets and DST boundaries without dependencies.
  for (let i = 0; i < 2; i++) {
    const actual = getLocalClockParts(guessMs, tz);
    let diff = targetMinutes - actual.minutes;
    if (diff > 720) diff -= 1440;
    if (diff < -720) diff += 1440;
    if (diff === 0) break;
    guessMs += diff * 60000;
  }

  return guessMs;
}
