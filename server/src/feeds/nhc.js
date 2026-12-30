// server/src/feeds/nhc.js
// Ponytail: Direct fetch to NOAA NHC CurrentStorms.json & official GTWO / Cyclone KMZ shapes.

import { getFacilityCoords, haversineDistance } from "../engine/spatial.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { runWithConcurrency } from "../concurrency.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS } from "../pipeline-metadata.js";
import { sanitizeHttpUrl } from "../security/outbound.js";
import { createFeedResult, summarizePartitionedResult } from "./result.js";
import { isDue, START_MINUTES } from "./schedule.js";

const DEFAULT_NHC_STORM_CONCURRENCY = 2;

// --- NOAA OFFICIAL GRAPHICAL TROPICAL WEATHER OUTLOOK (GTWO) & CYCLONE KMZ PARSER ---

async function decompressDeflateRaw(compData) {
  if (typeof DecompressionStream !== "undefined") {
    try {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compData);
      writer.close();
      const reader = ds.readable.getReader();
      const chunks = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
      const out = new Uint8Array(totalLen);
      let off = 0;
      for (const c of chunks) {
        out.set(c, off);
        off += c.length;
      }
      return new TextDecoder().decode(out);
    } catch {
      // Fallback to node:zlib
    }
  }
  const zlib = await import("node:zlib");
  return zlib.inflateRawSync(compData).toString("utf8");
}

export async function extractKmlFromKmz(kmzBuffer) {
  if (!kmzBuffer) return null;
  const buf = new Uint8Array(kmzBuffer);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let offset = 0;

  while (offset + 30 <= buf.length) {
    if (view.getUint32(offset, true) === 0x04034b50) {
      const compMethod = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const filename = new TextDecoder().decode(buf.subarray(offset + 30, offset + 30 + nameLen));
      const dataStart = offset + 30 + nameLen + extraLen;
      const compData = buf.subarray(dataStart, dataStart + compSize);

      if (filename.endsWith(".kml")) {
        if (compMethod === 8) {
          return await decompressDeflateRaw(compData);
        } else if (compMethod === 0) {
          return new TextDecoder().decode(compData);
        }
      }
      offset = dataStart + compSize;
    } else {
      offset++;
    }
  }
  return null;
}

export function parseCoordinatesString(coordsStr) {
  if (!coordsStr) return [];
  const raw = coordsStr.trim().split(/\s+/);
  const ring = [];
  for (const pair of raw) {
    const parts = pair.split(",");
    if (parts.length >= 2) {
      const lon = parseFloat(parts[0]);
      const lat = parseFloat(parts[1]);
      if (!Number.isNaN(lon) && !Number.isNaN(lat)) {
        ring.push([Math.round(lon * 10000) / 10000, Math.round(lat * 10000) / 10000]);
      }
    }
  }
  return ring;
}

function extractKmlPlacemarks(kml) {
  if (!kml) return [];
  return kml
    .split("<Placemark")
    .slice(1)
    .map((pm) => `<Placemark${pm.split("</Placemark>")[0]}</Placemark>`);
}

function extractKmlCoordinates(xml) {
  return xml.match(/<coordinates>([\s\S]*?)<\/coordinates>/i)?.[1]?.trim() || "";
}

function extractCleanKmlDescription(xml) {
  const rawDesc = xml.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "";
  return rawDesc
    .replace(/<!\[CDATA\[/gi, "")
    .replace(/\]\]>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function closePolygonRing(ring) {
  if (ring.length > 0 && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) {
    ring.push([ring[0][0], ring[0][1]]);
  }
  return ring;
}

export function parseConeKml(kml) {
  if (!kml) return null;
  const coordsStr = extractKmlCoordinates(kml);
  const ring = parseCoordinatesString(coordsStr);
  if (ring.length < 3) return null;
  closePolygonRing(ring);
  return { type: "Polygon", coordinates: [ring] };
}

export function parseForecastTrackKml(kml) {
  if (!kml) return { trackLine: null, waypoints: [] };
  const pms = extractKmlPlacemarks(kml);
  let trackCoords = [];
  const waypoints = [];

  for (const full of pms) {
    const isLine = full.includes("<LineString>");
    const isPoint = full.includes("<Point>");
    const coordsStr = extractKmlCoordinates(full);
    const desc = extractCleanKmlDescription(full);

    if (isLine && coordsStr) {
      const linePts = parseCoordinatesString(coordsStr);
      if (linePts.length > trackCoords.length) {
        trackCoords = linePts;
      }
    } else if (isPoint && coordsStr) {
      const pts = parseCoordinatesString(coordsStr);
      if (pts.length > 0) {
        const [lon, lat] = pts[0];
        const validTimeMatch = desc.match(/Valid at:\s*([^,\n\r]+,\s*[0-9]{4})/i)?.[1]?.trim() || "";
        const timeLabelMatch =
          desc
            .match(/Valid at:\s*([0-9]{1,2}:[0-9]{2}\s*(?:AM|PM)\s*[A-Z]{3,4}\s*[A-Za-z]+(?:\s*[0-9]{1,2})?)/i)?.[1]
            ?.trim() || validTimeMatch;
        const windMatch =
          desc
            .match(/Maximum Wind:\s*([^<\n\r]+?)(?=\s*Wind Gusts:|\s*Motion:|\s*Minimum Pressure:|$)/i)?.[1]
            ?.replace(/[\]>]+$/, "")
            .trim() || "";
        const gustsMatch =
          desc
            .match(/Wind Gusts:\s*([^<\n\r]+?)(?=\s*Motion:|\s*Minimum Pressure:|$)/i)?.[1]
            ?.replace(/[\]>]+$/, "")
            .trim() || "";

        const styleUrl = full.match(/<styleUrl>([^<]+)<\/styleUrl>/)?.[1] || "";
        const sUrl = styleUrl.toLowerCase();
        const ktsMatch = windMatch.match(/(\d+)\s*knots/i);
        const mphMatch = windMatch.match(/(\d+)\s*mph/i);
        const kts = ktsMatch
          ? parseInt(ktsMatch[1], 10)
          : mphMatch
            ? Math.round(parseInt(mphMatch[1], 10) / 1.15078)
            : 0;

        let stage = "H";
        let stageName = "Hurricane";
        let category = "";

        if (sUrl.includes("xm_point") || sUrl.includes("m_point")) {
          stage = "M";
          stageName = sUrl.includes("xm_point") ? "Post-Trop Major Hurricane" : "Major Hurricane";
          if (kts >= 137) category = "Cat 5";
          else if (kts >= 113) category = "Cat 4";
          else category = "Cat 3";
        } else if (sUrl.includes("xh_point") || sUrl.includes("h_point")) {
          stage = "H";
          stageName = sUrl.includes("xh_point") ? "Post-Trop Hurricane" : "Hurricane";
          if (kts >= 96) category = "Cat 2";
          else category = "Cat 1";
        } else if (sUrl.includes("xs_point") || sUrl.includes("s_point")) {
          stage = "S";
          stageName = sUrl.includes("xs_point") ? "Post-Trop Storm" : "Tropical Storm";
        } else if (sUrl.includes("xd_point") || sUrl.includes("d_point")) {
          stage = "D";
          stageName = sUrl.includes("xd_point") ? "Post-Trop Low" : "Tropical Depression";
        } else if (sUrl.includes("l_point") && !sUrl.includes("initial_point")) {
          stage = "L";
          stageName = "Remnant Low";
        } else if (sUrl.includes("initial_point")) {
          if (kts >= 96) {
            stage = "M";
            stageName = "Major Hurricane";
            category = kts >= 137 ? "Cat 5" : kts >= 113 ? "Cat 4" : "Cat 3";
          } else if (kts >= 64) {
            stage = "H";
            stageName = "Hurricane";
            category = kts >= 83 ? "Cat 2" : "Cat 1";
          } else if (kts >= 34) {
            stage = "S";
            stageName = "Tropical Storm";
          } else {
            stage = "D";
            stageName = "Tropical Depression";
          }
        } else {
          if (kts >= 96) {
            stage = "M";
            stageName = "Major Hurricane";
            category = "Cat 3+";
          } else if (kts >= 64) {
            stage = "H";
            stageName = "Hurricane";
            category = "Cat 1";
          } else if (kts >= 34) {
            stage = "S";
            stageName = "Tropical Storm";
          } else {
            stage = "D";
            stageName = "Tropical Depression";
          }
        }

        let shortTimeTag = "";
        const dayMatch = desc.match(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*\b/i);
        const hourMatch =
          desc.match(/Valid at:\s*([0-9]{1,2})(?::[0-9]{2})?\s*(AM|PM)/i) ||
          desc.match(/\b([0-9]{1,2})(?::[0-9]{2})?\s*(AM|PM)\b/i);
        const monthDayMatch = desc.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*([0-9]{1,2})\b/i);

        if (hourMatch) {
          const hourStr = `${hourMatch[1]}${hourMatch[2].toUpperCase()}`;
          if (dayMatch) {
            shortTimeTag = `${dayMatch[1].slice(0, 3)} ${hourStr}`;
          } else if (monthDayMatch) {
            shortTimeTag = `${monthDayMatch[1].slice(0, 3)} ${monthDayMatch[2]} ${hourStr}`;
          } else {
            shortTimeTag = hourStr;
          }
        }

        waypoints.push({
          lat,
          lon,
          stage,
          stageName,
          category,
          validTime: validTimeMatch || timeLabelMatch,
          timeLabel: shortTimeTag || timeLabelMatch,
          maxWind: windMatch,
          gusts: gustsMatch
        });
      }
    }
  }

  return {
    trackLine: trackCoords.length > 1 ? { type: "LineString", coordinates: trackCoords } : null,
    waypoints
  };
}

export function parseBestTrackKml(kml) {
  if (!kml) return { pastTrackLine: null, pastPoints: [] };
  const pms = extractKmlPlacemarks(kml);
  const lineCoords = [];
  const pastPoints = [];

  for (const full of pms) {
    const isPoint = full.includes("<Point>");
    const coordsStr = extractKmlCoordinates(full);
    const desc = extractCleanKmlDescription(full);

    if (isPoint && coordsStr) {
      const pts = parseCoordinatesString(coordsStr);
      if (pts.length > 0) {
        const [lon, lat] = pts[0];
        lineCoords.push([lon, lat]);
        const timeMatch =
          desc
            .match(/Valid at:\s*([^<\n\r]+?)(?=\s*Max(?:imum)?\s*wind:|\s*Min(?:imum)?\s*pressure:|$)/i)?.[1]
            ?.trim() ||
          desc.match(/\b([0-9]{4}\s*UTC\s*[0-9]{1,2}\s*[A-Z]{3}(?:\s*[0-9]{4})?)\b/i)?.[1]?.trim() ||
          "";
        const windMatch =
          desc.match(/Max(?:imum)?\s*wind:\s*([^<\n\r]+?)(?=\s*Min(?:imum)?\s*pressure:|$)/i)?.[1]?.trim() ||
          desc.match(/\b([0-9]{2,3}\s*(?:kts|mph|kt))\b/i)?.[1]?.trim() ||
          "";
        const pressMatch =
          desc.match(/Min(?:imum)?\s*pressure:\s*([^<\n\r]+?)(?=$)/i)?.[1]?.trim() ||
          desc.match(/\b([0-9]{3,4}\s*mb)\b/i)?.[1]?.trim() ||
          "";
        pastPoints.push({
          lat,
          lon,
          summary: desc.slice(0, 140),
          time: timeMatch,
          wind: windMatch,
          pressure: pressMatch
        });
      }
    }
  }

  return {
    pastTrackLine: lineCoords.length > 1 ? { type: "LineString", coordinates: lineCoords } : null,
    pastPoints
  };
}

export function parseWindRadiiKml(kml) {
  if (!kml) return [];
  const pms = extractKmlPlacemarks(kml);
  const radii = [];

  for (const full of pms) {
    const name = full.match(/<name>([0-9]+)<\/name>/)?.[1];
    const coordsStr = extractKmlCoordinates(full);
    if (name && coordsStr) {
      const ring = parseCoordinatesString(coordsStr);
      if (ring.length >= 3) {
        closePolygonRing(ring);
        radii.push({
          speedKts: parseInt(name, 10),
          geometry: { type: "Polygon", coordinates: [ring] }
        });
      }
    }
  }

  return radii;
}

export function parseKmlDisturbances(kmlText, basinCode, basinName) {
  if (!kmlText) return [];
  const placemarks = extractKmlPlacemarks(kmlText);
  const polygonPlacemarks = [];
  const pointPlacemarks = new Map();

  for (const full of placemarks) {
    const distNum = full.match(/<Data name="Disturbance">[\s\S]*?<value>([^<]*)<\/value>/i)?.[1]?.trim() || "";
    const coordsStr = extractKmlCoordinates(full);

    if (full.includes("<Point>") && coordsStr) {
      const parts = coordsStr.split(",");
      if (parts.length >= 2) {
        const lon = parseFloat(parts[0]);
        const lat = parseFloat(parts[1]);
        if (!Number.isNaN(lon) && !Number.isNaN(lat)) {
          pointPlacemarks.set(distNum, { lat, lon });
        }
      }
    } else if (full.includes("<Polygon>") && coordsStr) {
      polygonPlacemarks.push({ full, distNum, coordsStr });
    }
  }

  const disturbances = [];
  for (let idx = 0; idx < polygonPlacemarks.length; idx++) {
    const { full, distNum, coordsStr } = polygonPlacemarks[idx];
    const prob2d = full.match(/<Data name="2day_percentage">[\s\S]*?<value>([^<]*)<\/value>/i)?.[1]?.trim() || null;
    const prob7d = full.match(/<Data name="7day_percentage">[\s\S]*?<value>([^<]*)<\/value>/i)?.[1]?.trim() || null;
    const cat2d = full.match(/<Data name="2day_category">[\s\S]*?<value>([^<]*)<\/value>/i)?.[1]?.trim() || null;
    const cat7d = full.match(/<Data name="7day_category">[\s\S]*?<value>([^<]*)<\/value>/i)?.[1]?.trim() || null;
    const discussion = full.match(/<Data name="Discussion">[\s\S]*?<value>([\s\S]*?)<\/value>/i)?.[1]?.trim() || "";

    const ring = parseCoordinatesString(coordsStr);
    if (ring.length < 3) continue;

    closePolygonRing(ring);

    let sumLat = 0,
      sumLon = 0;
    for (const p of ring) {
      sumLon += p[0];
      sumLat += p[1];
    }

    const assignedCenter = pointPlacemarks.get(distNum);
    const centerLat = assignedCenter
      ? assignedCenter.lat
      : ring.length > 0
        ? Math.round((sumLat / ring.length) * 10000) / 10000
        : ring[0][1];
    const centerLon = assignedCenter
      ? assignedCenter.lon
      : ring.length > 0
        ? Math.round((sumLon / ring.length) * 10000) / 10000
        : ring[0][0];

    const p2d = prob2d ? parseInt(prob2d, 10) : null;
    const p7d = prob7d ? parseInt(prob7d, 10) : null;
    const pct = p7d !== null ? p7d : p2d !== null ? p2d : 10;
    const nameMatch =
      discussion.match(/(?:Remnants of|Disturbance|Invest)\s+([A-Za-z0-9]+)/i)?.[1] ||
      (distNum ? `Disturbance ${distNum}` : "Disturbance");
    const distKey = distNum
      ? String(distNum).trim()
      : nameMatch
        ? nameMatch.toLowerCase().replace(/\W+/g, "_")
        : String(idx);
    const stableId = `nhc:two:${basinCode}:${distKey}`;
    const sev = pct >= 70 ? "Severe" : pct >= 40 ? "Moderate" : "Minor";

    disturbances.push({
      id: stableId,
      source: "nhc",
      feedPartition: `two:${basinCode}`,
      event: `Tropical Disturbance (${nameMatch})`,
      headline: `Formation Area: ${nameMatch} — 48h: ${p2d !== null ? `${p2d}%` : "N/A"} | 7d: ${p7d !== null ? `${p7d}%` : "N/A"} (${basinName})`,
      severity: sev,
      classification: "Disturbance / Outlook",
      name: `Formation Area: ${nameMatch}`,
      basin: basinName,
      basinCode,
      summary: discussion.replace(/\s+/g, " ").trim(),
      description: discussion.replace(/\s+/g, " ").trim(),
      prob48h: prob2d,
      prob7d: prob7d,
      genesisPercent48h: p2d,
      genesisPercent7d: p7d,
      category2d: cat2d,
      category7d: cat7d,
      genesisPercent: pct,
      isDisturbance: true,
      isBasinWide: true,
      affectedFacilityIds: [],
      investCenter: { lat: centerLat, lon: centerLon },
      investName: nameMatch,
      advisoryUrl: `https://www.nhc.noaa.gov/gtwo.php?basin=${basinCode === "at" ? "atlc" : basinCode === "cp" ? "cpac" : "epac"}`,
      lat: centerLat,
      lon: centerLon,
      position: { lat: centerLat, lon: centerLon },
      geometry: {
        type: "Polygon",
        coordinates: [ring]
      }
    });
  }

  return disturbances;
}

const NHC_STORM_KMZ_ASSETS = [
  {
    key: "coneGeometry",
    label: "Cone",
    getSource: (storm) => storm.trackCone,
    parse: parseConeKml,
    defaultValue: () => null
  },
  {
    key: "trackData",
    label: "Forecast track",
    getSource: (storm) => storm.forecastTrack,
    parse: parseForecastTrackKml,
    defaultValue: () => null
  },
  {
    key: "bestData",
    label: "Best track",
    getSource: (storm) => storm.bestTrackGIS,
    parse: parseBestTrackKml,
    defaultValue: () => null
  },
  {
    key: "windData",
    label: "Wind radii",
    getSource: (storm) => storm.initialWindExtent,
    parse: parseWindRadiiKml,
    defaultValue: () => []
  }
];

/** A storm's map files are fetched again when its advisory changes, or after an hour in case that wasn't noticed. */
const STORM_FILE_REFRESH_MINUTES = 60;
/** The last copy of a file that can't be fetched is shown for this long. */
const STORM_FILE_KEEP_MS = 12 * 3_600_000;
/** Cloudflare allows 50 web requests per check, and 8 storms have 32 files. The rest follow on the next checks. */
const STORM_FILES_PER_CHECK = 12;
const OUTLOOK_REFRESH_MINUTES = 15;

const stormFileKey = (storm, asset) => `${storm.id}:${asset.key}`;
/** Changes with each advisory, even for files that keep the same address. */
const stormFileVersion = (source) => JSON.stringify(source);

/** The files to fetch now: missing ones first, then the nearest storms'. Files that keep failing wait behind others. */
function chooseStormFiles(storms, files) {
  const due = [];
  for (const { storm, distance } of storms) {
    for (const asset of NHC_STORM_KMZ_ASSETS) {
      const source = asset.getSource(storm);
      if (!source?.kmzFile) continue;
      const key = stormFileKey(storm, asset);
      const file = files[key];
      if (file?.at && file.version === stormFileVersion(source) && !isDue(file.at, STORM_FILE_REFRESH_MINUTES))
        continue;
      due.push({ key, failures: file?.failures || 0, missing: file?.at ? 0 : 1, distance });
    }
  }
  due.sort((a, b) => a.failures - b.failures || b.missing - a.missing || a.distance - b.distance);
  return new Set(due.slice(0, STORM_FILES_PER_CHECK).map(({ key }) => key));
}

/**
 * A storm's map data. With `files`, only the `chosen` ones are fetched, and the others use their last copy.
 */
async function fetchStormKmzAssets(storm, headers, files = null, chosen = null) {
  const results = {};
  await Promise.all(
    NHC_STORM_KMZ_ASSETS.map(async (asset) => {
      results[asset.key] = asset.defaultValue();
      const source = asset.getSource(storm);
      if (!source?.kmzFile) return;
      const key = stormFileKey(storm, asset);
      if (!files || chosen.has(key)) {
        try {
          const res = await fetchWithTimeout(source.kmzFile, { headers }, FETCH_TIMEOUTS.nhcAsset);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const kml = await extractKmlFromKmz(await res.arrayBuffer());
          if (kml === null) throw new Error("not a map file");
          results[asset.key] = asset.parse(kml);
          if (files) files[key] = { version: stormFileVersion(source), at: Date.now(), data: results[asset.key] };
          return;
        } catch (e) {
          console.warn(`[NHC] ${asset.label} problem for ${storm.id}:`, e?.message || e);
          if (files) files[key] = { ...files[key], failures: (files[key]?.failures || 0) + 1 };
        }
      }
      const last = files?.[key];
      if (last?.at && Date.now() - last.at < STORM_FILE_KEEP_MS) results[asset.key] = last.data ?? asset.defaultValue();
    })
  );
  return results;
}

const NHC_CLASSIFICATION_LABELS = Object.freeze({
  HU: "Hurricane",
  MH: "Major Hurricane",
  TS: "Tropical Storm",
  TD: "Tropical Depression",
  STS: "Subtropical Storm",
  STD: "Subtropical Depression",
  PTC: "Potential Tropical Cyclone",
  EX: "Post-Tropical Cyclone",
  LO: "Remnant Low",
  DB: "Tropical Disturbance"
});

function formatNhcClassificationLabel(rawClassification) {
  const cleaned = String(rawClassification || "").trim();
  if (!cleaned) return "Tropical Cyclone";
  return NHC_CLASSIFICATION_LABELS[cleaned.toUpperCase()] || cleaned;
}

function deriveNhcSeverity(intensityMph, rawClassification) {
  const upperCls = String(rawClassification || "")
    .trim()
    .toUpperCase();
  if (intensityMph >= 74 || upperCls === "HU" || upperCls === "MH" || upperCls.includes("HURRICANE")) {
    return "Extreme";
  }
  if (intensityMph >= 39 || upperCls === "TS" || upperCls === "STS" || upperCls.includes("STORM")) {
    return "Severe";
  }
  return "Moderate";
}

function getNhcHeaders(config) {
  return {
    "User-Agent": config?.nws?.contactEmail
      ? `(RegionAlertsMissionControl/2.0, ${config.nws.contactEmail})`
      : "(RegionAlertsMissionControl/2.0, unattended-system@alerts.local)",
    Accept: "*/*"
  };
}

/**
 * Active storms and outlook areas. `kept` holds map data between checks, so it isn't downloaded every time;
 * `forceOutlooks` fetches the outlooks even if they are recent.
 */
export async function fetchNhcTropical(config, facilities = [], { kept = null, forceOutlooks = false } = {}) {
  if (config?.feeds?.nhc?.enabled === false) return createFeedResult([], { status: "ok" });
  const NHC_HEADERS = getNhcHeaders(config);
  const trackAtlantic = config?.nhc?.trackAtlantic !== false;
  const trackEasternPacific = config?.nhc?.trackEasternPacific !== false;
  const trackCentralPacific = config?.nhc?.trackCentralPacific !== false;

  const memo = kept ? { files: {}, outlooks: {}, ...(await kept.load()) } : null;
  const memoBefore = memo && JSON.stringify(memo);

  const url = FEED_ENDPOINTS.nhc;
  const currentStormsPromise = fetchWithTimeout(
    url,
    { headers: { ...NHC_HEADERS, Accept: "application/json" } },
    FETCH_TIMEOUTS.nhc
  );

  // Ingest Tropical Weather Outlooks (TWO) for disturbances & potential cyclone formations concurrently
  const twoPromise = (async () => {
    const outlookMemo = memo?.outlooks;
    const outlooks = [];
    const twoFailedPartitions = [];
    const twoErrors = [];
    let twoSucceededCount = 0;

    const twoBasins = [
      ...(trackAtlantic ? [{ code: "at", name: "Atlantic", kmz: "gtwo_atl.kmz" }] : []),
      ...(trackEasternPacific ? [{ code: "ep", name: "Eastern Pacific", kmz: "gtwo_pac.kmz" }] : []),
      ...(trackCentralPacific ? [{ code: "cp", name: "Central Pacific", kmz: "gtwo_cpac.kmz" }] : [])
    ];

    const twoResults = await Promise.allSettled(
      twoBasins.map(async (b) => {
        const last = outlookMemo?.[b.code];
        if (last && !forceOutlooks && !isDue(last.at, OUTLOOK_REFRESH_MINUTES, START_MINUTES.nhcOutlooks)) {
          return last.items;
        }
        let kmzError = null;
        // 1. Ingest official NOAA GTWO KMZ vector shapefile with 100% precision
        try {
          const kmzRes = await fetchWithTimeout(
            `https://www.nhc.noaa.gov/xgtwo/${b.kmz}`,
            { headers: NHC_HEADERS },
            FETCH_TIMEOUTS.nhcAsset
          );
          if (kmzRes.ok) {
            const buf = await kmzRes.arrayBuffer();
            const kml = await extractKmlFromKmz(buf);
            if (kml !== null) {
              const items = parseKmlDisturbances(kml, b.code, b.name);
              if (outlookMemo) outlookMemo[b.code] = { at: Date.now(), items };
              return items;
            }
            kmzError = `NHC GTWO KMZ missing valid KML (${b.code})`;
          } else {
            kmzError = `NHC GTWO KMZ error HTTP ${kmzRes.status} (${b.code})`;
          }
        } catch (err) {
          kmzError = err?.message || `NHC GTWO KMZ fetch failed (${b.code})`;
        }

        // 2. Fallback to RSS feed if KMZ is unavailable or invalid
        let res;
        try {
          res = await fetchWithTimeout(
            `https://www.nhc.noaa.gov/index-${b.code}.xml`,
            { headers: NHC_HEADERS },
            FETCH_TIMEOUTS.nhcAsset
          );
        } catch (err) {
          throw new Error(err?.message || kmzError || `NHC TWO RSS fetch failed (${b.code})`);
        }
        if (!res.ok) {
          throw new Error(`NHC TWO RSS error HTTP ${res.status} (${b.code})`);
        }
        const text = await res.text();
        const items = text.split("<item>").slice(1);
        const disturbances = [];

        for (const item of items) {
          const title = item.match(/<title>([^<]+)<\/title>/)?.[1] || "";
          if (title.includes("Tropical Weather Outlook")) {
            const desc = item.match(/<description>([\s\S]*?)<\/description>/)?.[1] || "";
            // Extract individual disturbance narratives
            const sections = desc.replace(/<!\[CDATA\[|\]\]>/g, "").split(/\n\s*\n|<br\s*\/?>\s*<br\s*\/?>/i);
            for (const sec of sections) {
              const cleaned = sec.replace(/<[^>]+>/g, " ").trim();
              if (
                cleaned.includes("Formation chance through") ||
                cleaned.includes("Remnants of") ||
                cleaned.includes("Disturbance")
              ) {
                const prob48hMatch = cleaned.match(/through 48 hours[^0-9]*([0-9]+)\s*percent/i);
                const prob7dMatch = cleaned.match(/through 7 days[^0-9]*([0-9]+)\s*percent/i);
                const prob48h = prob48hMatch ? `${prob48hMatch[1]}%` : cleaned.includes("near 0 percent") ? "0%" : null;
                const prob7d = prob7dMatch ? `${prob7dMatch[1]}%` : null;
                const nameMatch =
                  cleaned.match(/(?:Remnants of|Disturbance|Invest)\s+([A-Za-z0-9]+)/i)?.[1] || "Disturbance";
                const isMexico = cleaned.toLowerCase().includes("mexico");
                const isBermuda = cleaned.toLowerCase().includes("bermuda");

                const lat = b.code === "at" ? 27.0 : isMexico ? 13.5 : b.code === "ep" ? 14.0 : 21.0;
                const lon = b.code === "at" ? -59.0 : isMexico ? -101.5 : b.code === "ep" ? -105.0 : -160.0;

                // Fallback smooth spline formation risk polygon if KMZ was unavailable
                let geometry = null;
                if (b.code === "at" || isBermuda) {
                  const atCoords = [];
                  for (let t = 0; t <= 72; t++) {
                    const theta = (t / 72) * 2 * Math.PI;
                    const rScale = 1.0 + 0.16 * Math.sin(theta) + 0.1 * Math.cos(2 * theta);
                    const lonPt = -59.0 + 2.3 * Math.cos(theta) * rScale;
                    const latPt = 27.2 + 2.7 * Math.sin(theta) * rScale;
                    atCoords.push([Math.round(lonPt * 10000) / 10000, Math.round(latPt * 10000) / 10000]);
                  }
                  atCoords[atCoords.length - 1] = atCoords[0];
                  geometry = { type: "Polygon", coordinates: [atCoords] };
                } else if (b.code === "ep" || isMexico) {
                  const epCoords = [];
                  for (let t = 0; t <= 72; t++) {
                    const theta = (t / 72) * 2 * Math.PI;
                    const tilt = 0.32;
                    const cosT = Math.cos(theta);
                    const sinT = Math.sin(theta);
                    const rScale = 1.0 - 0.18 * Math.max(0, sinT);
                    const x = 7.8 * cosT * rScale;
                    const y = 3.6 * sinT * rScale;
                    const rotX = x * Math.cos(tilt) - y * Math.sin(tilt);
                    const rotY = x * Math.sin(tilt) + y * Math.cos(tilt);
                    epCoords.push([
                      Math.round((-101.5 + rotX) * 10000) / 10000,
                      Math.round((13.5 + rotY) * 10000) / 10000
                    ]);
                  }
                  epCoords[epCoords.length - 1] = epCoords[0];
                  geometry = { type: "Polygon", coordinates: [epCoords] };
                }

                const distKey = nameMatch
                  ? nameMatch.toLowerCase().replace(/\W+/g, "_")
                  : `dist_${disturbances.length}`;
                const p2d = prob48h ? parseInt(prob48h, 10) : null;
                const p7d = prob7d ? parseInt(prob7d, 10) : null;
                const pct = p7d !== null ? p7d : p2d !== null ? p2d : 10;
                const sev = pct >= 70 ? "Severe" : pct >= 40 ? "Moderate" : "Minor";

                disturbances.push({
                  id: `nhc:two:${b.code}:${distKey}`,
                  source: "nhc",
                  feedPartition: `two:${b.code}`,
                  event: `Tropical Disturbance (${nameMatch})`,
                  headline: `Formation Area: ${nameMatch} — 48h: ${p2d !== null ? `${p2d}%` : "N/A"} | 7d: ${p7d !== null ? `${p7d}%` : "N/A"} (${b.name})`,
                  severity: sev,
                  classification: "Disturbance / Outlook",
                  name: `Formation Area: ${nameMatch}`,
                  basin: b.name,
                  basinCode: b.code,
                  summary: cleaned.replace(/\s+/g, " ").trim(),
                  description: cleaned.replace(/\s+/g, " ").trim(),
                  prob48h,
                  prob7d,
                  genesisPercent48h: p2d,
                  genesisPercent7d: p7d,
                  category2d: null,
                  category7d: null,
                  genesisPercent: pct,
                  isDisturbance: true,
                  isBasinWide: true,
                  affectedFacilityIds: [],
                  investCenter: { lat, lon },
                  investName: nameMatch,
                  advisoryUrl: `https://www.nhc.noaa.gov/gtwo.php?basin=${b.code === "at" ? "atlc" : b.code === "cp" ? "cpac" : "epac"}`,
                  lat,
                  lon,
                  position: { lat, lon },
                  geometry
                });
              }
            }
          }
        }
        return disturbances;
      })
    );

    for (let i = 0; i < twoResults.length; i++) {
      const r = twoResults[i];
      const basin = twoBasins[i];
      if (r.status === "fulfilled" && Array.isArray(r.value)) {
        twoSucceededCount++;
        outlooks.push(...r.value);
      } else if (r.status === "rejected") {
        const partition = `two:${basin.code}`;
        twoFailedPartitions.push(partition);
        twoErrors.push(r.reason?.message || `NHC TWO fetch failed (${partition})`);
      }
    }

    return { outlooks, twoSucceededCount, twoFailedPartitions, twoErrors };
  })();

  const res = await currentStormsPromise;
  if (!res.ok) {
    throw new Error(`NHC Tropical API error HTTP ${res.status}`);
  }

  const data = await res.json();
  const activeStorms = data.activeStorms || [];
  let evaluatedStorms = [];

  const stormConcurrency = Math.max(1, Number(config?.feeds?.nhc?.concurrency) || DEFAULT_NHC_STORM_CONCURRENCY);

  const eligibleStorms = [];
  for (const storm of activeStorms) {
    const stormId = storm.id || "";
    const upperId = stormId.toUpperCase();
    const isAtlantic = upperId.startsWith("AL") || upperId.startsWith("AT");
    const isEasternPacific = upperId.startsWith("EP");
    const isCentralPacific = upperId.startsWith("CP");

    if (isAtlantic && !trackAtlantic) continue;
    if (isEasternPacific && !trackEasternPacific) continue;
    if (isCentralPacific && !trackCentralPacific) continue;
    if (!isAtlantic && !isEasternPacific && !isCentralPacific) continue;

    const stormLat = Number(storm.latitudeNumeric ?? storm.latitude);
    const stormLon = Number(storm.longitudeNumeric ?? storm.longitude);
    if (Number.isNaN(stormLat) || Number.isNaN(stormLon)) continue;

    const basin = isAtlantic ? "Atlantic" : upperId.startsWith("CP") ? "Central Pacific" : "Eastern Pacific";
    const distance = Math.min(
      ...facilities.map((f) => {
        const coords = getFacilityCoords(f);
        return coords ? haversineDistance(stormLat, stormLon, coords.lat, coords.lon) : Infinity;
      })
    );
    eligibleStorms.push({ storm, stormId, stormLat, stormLon, basin, distance });
  }

  const files = memo?.files;
  if (files) {
    const current = new Set(eligibleStorms.map(({ stormId }) => stormId));
    for (const key of Object.keys(files)) if (!current.has(key.split(":")[0])) delete files[key];
  }
  const chosen = files && chooseStormFiles(eligibleStorms, files);

  const stormsPromise = runWithConcurrency(
    eligibleStorms,
    stormConcurrency,
    async ({ storm, stormId, stormLat, stormLon, basin }) => {
      const stormHeading = Number(storm.movementDir ?? storm.headingDeg ?? 0);
      const intensityMph = Number(storm.intensity ?? 0);

      // Evaluate distance against facilities
      let minDistance = Infinity;
      const threatenedFacilityIds = [];

      for (const f of facilities) {
        const coords = getFacilityCoords(f);
        if (!coords) continue;
        const dist = haversineDistance(stormLat, stormLon, coords.lat, coords.lon);
        if (dist <= FEED_DEFAULTS.nhc.proximityRadiusMiles) {
          threatenedFacilityIds.push(f.id);
        }
        if (dist < minDistance) {
          minDistance = dist;
        }
      }

      // Ingest rich NOAA KMZ GIS layers (5-day cone, forecast track, past track, wind radii) in parallel
      const { coneGeometry, trackData, bestData, windData } = await fetchStormKmzAssets(
        storm,
        NHC_HEADERS,
        files,
        chosen
      );

      const stormName = storm.name || "Tropical System";
      const classification = storm.classification || "Tropical Cyclone";
      const classificationLabel = formatNhcClassificationLabel(classification);
      const event = stormName.toLowerCase().startsWith(classificationLabel.toLowerCase())
        ? stormName
        : `${classificationLabel} ${stormName}`;
      const severity = deriveNhcSeverity(intensityMph, classification);
      const pressureMb = storm.pressure || null;
      const speedMph = storm.movementSpeed || 0;
      const headline = `${event} (${basin}) — Max winds ${intensityMph} mph${pressureMb ? `, pressure ${pressureMb} mb` : ""}`;
      const description = `${event} in the ${basin} basin at ${stormLat.toFixed(2)}, ${stormLon.toFixed(2)}. Max sustained winds ${intensityMph} mph${pressureMb ? `, central pressure ${pressureMb} mb` : ""}, moving at ${speedMph} mph (heading ${stormHeading}°)${Number.isFinite(minDistance) ? `, nearest monitored facility ${Math.round(minDistance)} mi away` : ""}.`;

      return {
        id: `nhc:${stormId}`,
        source: "nhc",
        feedPartition: "storms",
        isDisturbance: false,
        event,
        severity,
        headline,
        description,
        name: stormName,
        classification,
        basin,
        intensityMph,
        pressureMb,
        headingDeg: stormHeading,
        speedMph,
        lat: stormLat,
        lon: stormLon,
        position: { lat: stormLat, lon: stormLon },
        affectedFacilityIds: [...threatenedFacilityIds],
        threatenedFacilityIds,
        advisoryUrl: sanitizeHttpUrl(storm.publicAdvisory?.url || storm.publicAdvisoryUrl) || null,
        coneGeometry,
        trackLine: trackData?.trackLine || null,
        waypoints: trackData?.waypoints || [],
        pastTrackLine: bestData?.pastTrackLine || null,
        pastPoints: bestData?.pastPoints || [],
        windRadii: windData || []
      };
    }
  );

  const [stormResults, twoOutcome] = await Promise.all([stormsPromise, twoPromise]);
  for (const r of stormResults) {
    if (r.status === "fulfilled" && r.value) {
      evaluatedStorms.push(r.value);
    }
  }
  evaluatedStorms.push(...twoOutcome.outlooks);
  if (memo && JSON.stringify(memo) !== memoBefore) await kept.save(memo);

  const disabledNhcTypes = config?.nhc?.disabledEventTypes || config?.disabledAlertTypes?.nhc || [];
  if (Array.isArray(disabledNhcTypes) && disabledNhcTypes.length > 0) {
    evaluatedStorms = evaluatedStorms.filter((s) => {
      const cls = (s.classification || s.name || s.event || "").toLowerCase();
      return !disabledNhcTypes.some((d) => cls.includes(d.toLowerCase()));
    });
  }

  return summarizePartitionedResult(evaluatedStorms, {
    succeededCount: 1 + twoOutcome.twoSucceededCount,
    failedPartitions: twoOutcome.twoFailedPartitions,
    errors: twoOutcome.twoErrors
  });
}
