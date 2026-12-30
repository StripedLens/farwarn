// server/src/feeds/storm-models.js
// Real hurricane model tracks from the National Hurricane Center's public ATCF "a-deck" files, one per storm. The
// weather check reads them last, so they can't delay alerts, and saves a small copy that GET /api/storms/spaghetti sends.

import { FETCH_TIMEOUTS, fetchWithTimeout } from "../http.js";
import { FEED_ENDPOINTS, KV_KEYS } from "../pipeline-metadata.js";
import { isDue } from "./schedule.js";

/**
 * The models shown. `codes` are NHC's names for the same model: first the run it adjusts to the storm's current position,
 * then older adjusted runs, then the run as the model made it.
 */
export const STORM_MODELS = Object.freeze([
  { model: "GFS", name: "GFS (US global)", color: "#3b82f6", codes: ["AVNI", "AVN2", "AVNO"] },
  { model: "HAFS-A", name: "HAFS-A (US hurricane)", color: "#f59e0b", codes: ["HFAI", "HFA2", "HFSA"] },
  { model: "HAFS-B", name: "HAFS-B (US hurricane)", color: "#10b981", codes: ["HFBI", "HFB2", "HFSB"] },
  { model: "HWRF", name: "HWRF (US hurricane)", color: "#06b6d4", codes: ["HWFI", "HWF2", "HWRF"] },
  { model: "HMON", name: "HMON (US hurricane)", color: "#84cc16", codes: ["HMNI", "HMN2", "HMON"] },
  { model: "UKMET", name: "UKMET (UK Met Office)", color: "#a855f7", codes: ["UKXI", "UKX2", "UKX"] },
  { model: "CMC", name: "CMC (Canadian global)", color: "#ec4899", codes: ["CMCI", "CMC2", "CMC"] },
  { model: "NAVGEM", name: "NAVGEM (US Navy)", color: "#f43f5e", codes: ["NVGI", "NVG2", "NVGM"] },
  { model: "GEFS", name: "GEFS (GFS ensemble average)", color: "#94a3b8", codes: ["AEMI", "AEM2", "AEMN"] },
  { model: "TVCN", name: "TVCN (average of models)", color: "#ffffff", codes: ["TVCN"] },
  { model: "HCCA", name: "HCCA (weighted average of models)", color: "#fde047", codes: ["HCCA"] }
]);

const CODES = new Set(STORM_MODELS.flatMap((m) => m.codes));
/** Older runs are not shown. */
export const MODEL_RUN_MAX_AGE_MS = 12 * 3_600_000;
const REFRESH_MINUTES = 30;
/** Each file can be several megabytes, so at most this many are read in one check. The rest follow on the next ones. */
const FILES_PER_CHECK = 2;
const MAX_HOURS = 168;
const KNOTS_TO_MPH = 1.150779;

/** The storm's NHC number, such as "al092026", or null for anything without a model file. */
export function stormFileId(storm) {
  if (!storm || storm.isDisturbance) return null;
  const id = String(storm.id || "")
    .toLowerCase()
    .replace(/^nhc:/, "");
  return /^(al|ep|cp)\d{6}$/.test(id) ? id : null;
}

function parseCoordinate(raw, positive, negative, limit) {
  const match = /^(\d+)([NSEW])$/.exec(raw);
  if (!match || (match[2] !== positive && match[2] !== negative)) return null;
  const value = (Number(match[1]) / 10) * (match[2] === negative ? -1 : 1);
  return Math.abs(value) <= limit ? value : null;
}

function parseRunTime(run) {
  if (!/^\d{10}$/.test(run)) return Number.NaN;
  return Date.UTC(+run.slice(0, 4), +run.slice(4, 6) - 1, +run.slice(6, 8), +run.slice(8, 10));
}

/** Collects the newest run of each model code from a-deck lines, given in any number of pieces. */
export function createModelReader() {
  const newest = new Map(); // code -> { run, points: Map(hour -> [lat, lon, knots]) }
  let rest = "";

  function readLine(text, start, end) {
    // Checked before splitting, as a file has hundreds of thousands of lines for models that aren't shown
    let from = start;
    for (let comma = 0; comma < 4; comma++) {
      from = text.indexOf(",", from) + 1;
      if (from === 0 || from > end) return;
    }
    const code = text.slice(from, text.indexOf(",", from)).trim();
    if (!CODES.has(code)) return;
    const fields = text.slice(start, end).split(",", 9);
    if (fields.length < 9) return;
    const run = fields[2].trim();
    const kept = newest.get(code);
    if (kept && run < kept.run) return;
    const hour = Number(fields[5]);
    const lat = parseCoordinate(fields[6].trim(), "N", "S", 90);
    const lon = parseCoordinate(fields[7].trim(), "E", "W", 360);
    // 0N 0W stands for "no position"
    if (!Number.isInteger(hour) || hour < 0 || hour > MAX_HOURS || lat === null || lon === null) return;
    if ((lat === 0 && lon === 0) || Number.isNaN(parseRunTime(run))) return;
    const knots = Number(fields[8]);
    const entry = kept?.run === run ? kept : { run, points: new Map() };
    if (!entry.points.has(hour)) entry.points.set(hour, [lat, lon, knots > 0 ? knots : null]);
    newest.set(code, entry);
  }

  return {
    add(piece) {
      const text = rest + piece;
      let start = 0;
      for (let end = text.indexOf("\n"); end !== -1; end = text.indexOf("\n", start)) {
        readLine(text, start, end);
        start = end + 1;
      }
      // A last line without its end may be cut short, so it's never read
      rest = text.slice(start);
    },
    /** One track per model: its newest run, preferring NHC's adjusted one when several have the same time. */
    tracks() {
      const tracks = [];
      for (const { model, codes } of STORM_MODELS) {
        let best = null;
        for (const code of codes) {
          const entry = newest.get(code);
          if (entry && entry.points.size >= 2 && (!best || entry.run > best.run)) best = entry;
        }
        if (!best) continue;
        const points = [...best.points].sort(([a], [b]) => a - b).map(([hour, at]) => [hour, ...at]);
        tracks.push({ model, runAt: parseRunTime(best.run), points });
      }
      return tracks;
    }
  };
}

async function readModelFile(res) {
  const reader = createModelReader();
  const decoder = new TextDecoder();
  // Throws if the file was cut off, and then the last good copy stays
  for await (const piece of res.body.pipeThrough(new DecompressionStream("gzip"))) {
    reader.add(decoder.decode(piece, { stream: true }));
  }
  reader.add(decoder.decode());
  return reader.tracks();
}

/**
 * Reads the model files of active storms that are due, and saves the tracks if they changed.
 *
 * @param {object} options
 * @param {object} options.storage - Where the website reads the tracks from.
 * @param {{ load: () => Promise<any>, save: (value: any) => Promise<any> }} options.kept - Remembers when each file was read.
 */
export async function refreshStormModels({ storms, storage, kept, now = Date.now() }) {
  const ids = [...new Set((storms || []).map(stormFileId).filter(Boolean))];
  const files = (await kept.load()) || {};
  const before = JSON.stringify(files);
  for (const id of Object.keys(files)) if (!ids.includes(id)) delete files[id];

  const due = ids
    .filter((id) => isDue(files[id]?.checkedAt, REFRESH_MINUTES, null, now))
    .sort((a, b) => (files[a]?.checkedAt || 0) - (files[b]?.checkedAt || 0))
    .slice(0, FILES_PER_CHECK);

  await Promise.all(
    due.map(async (id) => {
      const file = files[id] || {};
      files[id] = { ...file, checkedAt: now };
      try {
        const res = await fetchWithTimeout(
          `${FEED_ENDPOINTS.stormModels}a${id}.dat.gz`,
          { headers: file.version ? { "If-None-Match": file.version } : {} },
          FETCH_TIMEOUTS.stormModels
        );
        if (res.status === 304) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        files[id] = { checkedAt: now, version: res.headers.get("etag") || "", tracks: await readModelFile(res) };
      } catch (err) {
        console.warn(`[STORM_MODELS] ${id}:`, err?.message || err);
      }
    })
  );

  if (JSON.stringify(files) === before) return;
  const tracksOf = (from) => Object.fromEntries(Object.entries(from).map(([id, f]) => [id, f.tracks || []]));
  const tracks = tracksOf(files);
  // The website's copy goes first: if saving it fails, the next check still sees a change
  if (JSON.stringify(tracks) !== JSON.stringify(tracksOf(JSON.parse(before)))) {
    await storage.put(KV_KEYS.STORM_MODELS, JSON.stringify(tracks));
  }
  await kept.save(files);
}

/** GeoJSON lines for the storms, from what the last weather check saved. Missing or old runs are left out. */
export function buildStormModelFeatures(storms, saved, now = Date.now()) {
  const features = [];
  for (const storm of storms) {
    for (const track of saved?.[stormFileId(storm)] || []) {
      const info = STORM_MODELS.find((m) => m.model === track.model);
      if (!info || now - track.runAt > MODEL_RUN_MAX_AGE_MS) continue;
      let previous = null;
      const points = track.points.map(([hour, lat, lon, knots]) => {
        // Keeps a line that crosses 180° in one piece
        let x = lon;
        if (previous !== null) {
          while (x - previous > 180) x -= 360;
          while (x - previous < -180) x += 360;
        }
        previous = Math.round(x * 10) / 10;
        return { tau: `${hour}h`, lat, lon: previous, windMph: knots ? Math.round(knots * KNOTS_TO_MPH) : null };
      });
      features.push({
        type: "Feature",
        id: `nhc:model:${stormFileId(storm)}:${track.model}`,
        geometry: { type: "LineString", coordinates: points.map((p) => [p.lon, p.lat]) },
        properties: {
          stormId: storm.id,
          stormName: storm.name || "Tropical Cyclone",
          model: info.model,
          modelName: info.name,
          color: info.color,
          points,
          basin: storm.basin || "",
          cycleTime: new Date(track.runAt).toISOString()
        }
      });
    }
  }
  return features;
}
