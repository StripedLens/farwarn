// web/src/tornado/sources.js
// Loads live and past tornado data straight from NOAA and Iowa State, and turns each into plain items for the map.

import { distanceMiles, insideLength, milesPerDegree, pathPoints, ringArea } from "./geometry.js";

const IEM = "https://iem.weather.im";
const DAT = "https://services.dat.noaa.gov/arcgis/rest/services/nws_damageassessmenttoolkit/DamageViewer/FeatureServer";
const WARNINGS = "https://api.weather.gov/alerts/active?event=Tornado%20Warning";
const WATCHES = "https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query";
const OUTLOOK = "https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/SPC_wx_outlks/MapServer";
const ROTATION = "https://www.ncei.noaa.gov/swdiws/json/nx3tvs";

const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const TIMEOUT_MS = 20_000;
/** NOAA publishes past rotation about this late. */
export const ROTATION_DELAY_MS = 4 * DAY;
const YARDS_PER_MILE = 1760;
/** A damage area wider than this many path widths isn't an outline of the tornado's track. */
const DAMAGE_WIDTH_LIMIT = 1.5;

const time = (value) => {
  const ms = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};
const isoMinute = (ms) => `${new Date(ms).toISOString().slice(0, 16)}Z`;
/** "202405061635" in UTC, as Iowa State and the Storm Prediction Center write times. */
const compactTime = (text) => time(String(text).replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/, "$1-$2-$3T$4:$5:00Z"));

async function get(url, as = "json", signal) {
  const limit = AbortSignal.timeout(TIMEOUT_MS);
  const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, limit]) : limit });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res[as]();
}

const query = (url, params) => `${url}?${new URLSearchParams(params)}`;
const features = (json) => {
  if (!Array.isArray(json?.features)) throw new Error("Unexpected answer");
  return json.features;
};

let iemQueue = Promise.resolve();
/** Iowa State sometimes doesn't answer. One request at a time, with two more tries. */
function getIem(path, as, signal) {
  const run = async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await get(`${IEM}/${path}`, as, signal);
      } catch (err) {
        if (attempt === 3 || signal?.aborted) throw err;
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      }
    }
  };
  const result = iemQueue.then(run);
  iemQueue = result.catch(() => {});
  return result;
}

// --- Live ---

export function parseWarnings(json, now = Date.now()) {
  return features(json).flatMap((f) => {
    const p = f.properties || {};
    const expires = time(p.ends) ?? time(p.expires);
    if (!f.geometry || p.status === "Test" || (expires && expires <= now)) return [];
    const tag = (name) => p.parameters?.[name]?.[0] || "";
    const threat = tag("tornadoDamageThreat").toUpperCase();
    return {
      kind: "warning",
      id: p.id || f.id,
      level: threat === "CATASTROPHIC" ? "emergency" : threat === "CONSIDERABLE" ? "pds" : "warning",
      geometry: f.geometry,
      issued: time(p.sent),
      expires,
      office: p.senderName || "",
      area: p.areaDesc || "",
      confirmed: /OBSERVED/i.test(tag("tornadoDetection")),
      hail: tag("maxHailSize"),
      motion: tag("eventMotionDescription"),
      text: p.description || ""
    };
  });
}

export function parseWatches(json, now = Date.now()) {
  return features(json).flatMap((f) => {
    const p = f.properties || {};
    const expires = time(p.ends) ?? time(p.expiration);
    if (!f.geometry || (expires && expires <= now)) return [];
    return {
      kind: "watch",
      id: `watch-${p.cap_id}-${p.objectid}`,
      level: "watch",
      number: Number(p.event) || null,
      geometry: f.geometry,
      issued: time(p.issuance),
      expires
    };
  });
}

export async function loadLiveAlerts(signal) {
  const [watches, warnings] = await Promise.all([
    get(
      query(WATCHES, {
        where: "phenom='TO' AND sig='A'",
        outFields: "objectid,cap_id,event,issuance,expiration,ends",
        geometryPrecision: 3,
        maxAllowableOffset: 0.005,
        outSR: 4326,
        f: "geojson"
      }),
      "json",
      signal
    ),
    get(WARNINGS, "json", signal)
  ]);
  return [...parseWatches(watches), ...parseWarnings(warnings)];
}

/** Iowa State's reports file: simple CSV, with quotes around remarks that hold commas. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[i++];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [names, ...lines] = rows;
  return lines.filter((l) => l.length > 1).map((l) => Object.fromEntries((names || []).map((n, i) => [n, l[i] ?? ""])));
}

export function parseReports(csv) {
  if (!csv.startsWith("VALID")) throw new Error("Unexpected answer");
  return parseCsv(csv).flatMap((r) => {
    const lat = Number(r.LAT);
    const lon = Number(r.LON);
    const at = compactTime(r.VALID);
    if (!at || !lat || !lon || r.TYPETEXT !== "TORNADO") return [];
    return {
      kind: "report",
      id: `report-${r.VALID}-${lat}-${lon}`,
      level: "report",
      lat,
      lon,
      issued: at,
      place: r.CITY,
      county: [r.COUNTY, r.STATE].filter(Boolean).join(", "),
      reporter: r.SOURCE,
      text: r.REMARK === "None" ? "" : r.REMARK
    };
  });
}

export async function loadReports(signal, now = Date.now()) {
  const path = `cgi-bin/request/gis/lsr.py?sts=${isoMinute(now - DAY)}&ets=${isoMinute(now)}&type=TORNADO&fmt=csv`;
  return parseReports(await getIem(path, "text", signal));
}

const EF_RANK = { EFU: -1, UNKNOWN: -1, EF0: 0, EF1: 1, EF2: 2, EF3: 3, EF4: 4, EF5: 5 };

export function parseSurveyedPaths(json) {
  return features(json).flatMap((f) => {
    const p = f.properties || {};
    const ef = EF_RANK[p.efscale] ?? (p.efscale ? null : -1);
    if (!f.geometry || ef === null) return []; // "TSTM/Wind" damage isn't a tornado
    return {
      kind: "path",
      id: `path-${p.globalid || p.objectid}`,
      surveyed: true,
      ef,
      geometry: f.geometry,
      issued: time(p.starttime) ?? time(p.stormdate),
      ended: time(p.endtime),
      miles: Number(p.length) || null,
      yards: Number(p.width) || null,
      mph: Number(p.maxwind) || null,
      injuries: Number(p.injuries) || 0,
      deaths: Number(p.fatalities) || 0,
      text: p.comments || ""
    };
  });
}

const datDate = (ms) => `TIMESTAMP '${new Date(ms).toISOString().slice(0, 19).replace("T", " ")}'`;

async function getDat(layer, start, end, fields, signal) {
  const all = [];
  for (let offset = 0; ; offset += 2000) {
    const json = await get(
      query(`${DAT}/${layer}/query`, {
        where: `stormdate >= ${datDate(start)} AND stormdate <= ${datDate(end)}`,
        outFields: fields,
        geometryPrecision: 4,
        outSR: 4326,
        orderByFields: "objectid",
        resultOffset: offset,
        resultRecordCount: 2000,
        f: "geojson"
      }),
      "json",
      signal
    );
    all.push(...features(json));
    if (features(json).length < 2000) return { features: all };
  }
}

const PATH_FIELDS =
  "objectid,globalid,efscale,stormdate,starttime,endtime,length,width,maxwind,injuries,fatalities,comments";

export async function loadSurveyedPaths(start, end, signal) {
  return parseSurveyedPaths(await getDat(1, start, end, PATH_FIELDS, signal));
}

export function parseOutlook(json, day) {
  return features(json).flatMap((f) => {
    const p = f.properties || {};
    const chance = Math.round(Number(p.label) * 100);
    if (!f.geometry || !(chance > 0)) return [];
    return {
      kind: "outlook",
      id: `outlook-${day}-${p.label}`,
      level: "outlook",
      day,
      chance,
      color: /^#[0-9a-f]{6}$/i.test(p.stroke) ? p.stroke : null,
      geometry: f.geometry,
      issued: compactTime(p.issue),
      starts: compactTime(p.valid),
      expires: compactTime(p.expire)
    };
  });
}

export async function loadOutlook(day, signal) {
  const params = { where: "1=1", outFields: "*", geometryPrecision: 3, outSR: 4326, f: "geojson" };
  return parseOutlook(await get(query(`${OUTLOOK}/${day === 2 ? 11 : 3}/query`, params), "json", signal), day);
}

// --- History ---

/** One outline per warning, as first issued. Warnings still in effect belong to the live map. */
export function parsePastWarnings(json, emergencies, now = Date.now()) {
  const key = (p) => `${p.year}-${p.wfo}-${p.eventid}`;
  const emergencyKeys = new Set(emergencies.map(key));
  const seen = new Set();
  return features(json).flatMap((f) => {
    const p = f.properties || {};
    const expires = time(p.utc_expire);
    if (!f.geometry || p.phenomena !== "TO" || p.significance !== "W") return [];
    if (seen.has(key(p)) || !expires || expires > now) return [];
    seen.add(key(p));
    return {
      kind: "warning",
      past: true,
      id: `past-warning-${key(p)}`,
      level: emergencyKeys.has(key(p)) ? "emergency" : "warning",
      geometry: f.geometry,
      issued: time(p.utc_issue),
      expires,
      office: p.wfo || "",
      area: p.locations || ""
    };
  });
}

let emergenciesLoaded = null;
function loadEmergencies(signal) {
  emergenciesLoaded ||= getIem("api/1/nws/emergencies.geojson", "json", signal)
    .then((json) => features(json).map((f) => f.properties))
    .catch((err) => {
      emergenciesLoaded = null;
      throw err;
    });
  return emergenciesLoaded;
}

export async function loadPastWarnings(start, end, signal) {
  const path = `api/1/vtec/sbw_interval.geojson?begints=${isoMinute(start)}&endts=${isoMinute(end)}&ph=TO&only_new=true`;
  const json = await getIem(path, "json", signal);
  return parsePastWarnings(json, await loadEmergencies(signal));
}

export function parsePastWatches(json, now = Date.now()) {
  return features(json).flatMap((f) => {
    const p = f.properties || {};
    const expires = compactTime(p.EXPIRE);
    if (!f.geometry || p.TYPE !== "TOR" || !expires || expires > now) return [];
    return {
      kind: "watch",
      past: true,
      id: `past-watch-${p.ISSUE}-${p.NUM}`,
      level: "watch",
      number: p.NUM,
      geometry: f.geometry,
      issued: compactTime(p.ISSUE),
      expires
    };
  });
}

export async function loadPastWatches(start, end, signal) {
  const path = `cgi-bin/request/gis/spc_watch.py?sts=${isoMinute(start)}&ets=${isoMinute(end)}&format=geojson`;
  return parsePastWatches(await getIem(path, "json", signal));
}

/** A row of our yearly files (see scripts/build-tornado-history.mjs). */
export function parseListedTornado(row) {
  const [seconds, state, ef, lat, lon, endLat, endLon, miles, yards, injuries, deaths] = row;
  return {
    kind: "path",
    id: `listed-${seconds}-${lat}-${lon}`,
    surveyed: false,
    ef,
    geometry: {
      type: "LineString",
      coordinates: [
        [lon, lat],
        [endLon, endLat]
      ]
    },
    issued: seconds * 1000,
    ended: null,
    miles: miles || null,
    yards: yards || null,
    mph: null,
    injuries,
    deaths,
    text: "",
    state
  };
}

const startOf = (path) => pathPoints(path.geometry)[0];

/** Drops listed tornadoes that a surveyed path already shows: within 30 minutes, and close to it. */
export function withoutDuplicates(surveyed, listed) {
  return listed.filter((tornado) => {
    const [lon, lat] = startOf(tornado);
    return !surveyed.some((path) => {
      if (Math.abs((path.issued ?? 0) - tornado.issued) > HOUR / 2) return false;
      return pathPoints(path.geometry).some((p) => distanceMiles(p, [lon, lat]) < 3);
    });
  });
}

const yearFiles = new Map();
function loadYear(year) {
  if (!yearFiles.has(year)) {
    const load = get(`/tornadoes/${year}.json`).catch((err) => {
      yearFiles.delete(year);
      if (err.message === "HTTP 404") return []; // not published yet
      throw err;
    });
    yearFiles.set(year, load);
  }
  return yearFiles.get(year);
}

export async function loadPastPaths(start, end, signal) {
  const years = [];
  for (let y = new Date(start).getUTCFullYear(); y <= new Date(end).getUTCFullYear(); y++) {
    if (y < new Date().getUTCFullYear()) years.push(y); // the list is always a year behind
  }
  const [surveyed, ...lists] = await Promise.all([loadSurveyedPaths(start, end, signal), ...years.map(loadYear)]);
  const listed = lists
    .flat()
    .filter((row) => row[0] * 1000 >= start && row[0] * 1000 <= end)
    .map(parseListedTornado);
  return [...surveyed, ...withoutDuplicates(surveyed, listed)];
}

/** Only areas that follow a surveyed path and are about as wide as it. */
export function matchDamageAreas(json, paths) {
  const surveyed = paths.filter((p) => p.surveyed && p.yards);
  return features(json).flatMap((f) => {
    const polygons = f.geometry?.type === "Polygon" ? [f.geometry.coordinates] : f.geometry?.coordinates || [];
    const rings = polygons.filter((polygon) => polygon[0]?.length > 3);
    const ef = EF_RANK[f.properties?.efscale];
    if (ef === undefined) return [];
    const path = surveyed.find((candidate) => {
      const along = rings.reduce((sum, polygon) => sum + insideLength(pathPoints(candidate.geometry), polygon[0]), 0);
      if (!(along > 0)) return false;
      const area = rings.reduce((sum, polygon) => sum + ringArea(polygon[0]), 0);
      return area / along <= (candidate.yards / YARDS_PER_MILE) * DAMAGE_WIDTH_LIMIT;
    });
    return path
      ? { kind: "damage", id: `damage-${f.properties.globalid}`, ef, geometry: f.geometry, issued: path.issued }
      : [];
  });
}

export async function loadDamageAreas(start, end, paths, signal) {
  // Some areas carry the survey's date instead of the storm's, so look a little past the end
  return matchDamageAreas(await getDat(2, start - DAY, end + DAY, "objectid,globalid,efscale", signal), paths);
}

/** NOAA's radar tornado signatures, one per 3 miles and 15 minutes, strongest kept. */
export function parsePastRotation(json) {
  if (!Array.isArray(json?.result)) throw new Error("Unexpected answer");
  const kept = new Map();
  for (const r of json.result) {
    const [, lon, lat] = /POINT \((-?[\d.]+) (-?[\d.]+)\)/.exec(r.SHAPE || "") || [];
    const at = time(r.ZTIME);
    if (!lon || !at) continue;
    const item = {
      kind: "rotation",
      id: `rotation-${r.WSR_ID}-${r.CELL_ID}-${r.ZTIME}`,
      lat: Number(lat),
      lon: Number(lon),
      issued: at,
      radar: r.WSR_ID,
      mph: Math.round(Number(r.MXDV) * 1.15078) || null
    };
    const miles = milesPerDegree(item.lat);
    const key = [
      Math.round((item.lon * miles.lon) / 3),
      Math.round((item.lat * miles.lat) / 3),
      Math.floor(at / (HOUR / 4))
    ].join();
    if (!(kept.get(key)?.mph >= item.mph)) kept.set(key, item);
  }
  return [...kept.values()];
}

export async function loadPastRotation(start, end, bbox, signal) {
  const stamp = (ms) => new Date(ms).toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return parsePastRotation(await get(`${ROTATION}/${stamp(start)}:${stamp(end)}?bbox=${bbox}`, "json", signal));
}
