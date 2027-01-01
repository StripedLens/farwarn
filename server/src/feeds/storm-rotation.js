// server/src/feeds/storm-rotation.js
// Live rotating storms for the map, from NOAA's ProbSevere files on Amazon's open data program. A file is up to 600 KB
// every 2 minutes, so this shortens it for everyone. It's a computer estimate from radar, not a warning.

import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";

export const PROBSEVERE_BUCKET = "https://noaa-mrms-pds.s3.amazonaws.com";
export const STORM_FILE_MINUTES = 2;
const TRAIL_MINUTES = [10, 20, 30, 40, 50];
const LIST_MINUTES = 62;
const MAX_STORMS = 400;
/** Older than this, positions are too far off to show. */
export const MAX_AGE_MS = 20 * 60 * 1000;

const num = (v) => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : n;
};
const round = (n, digits) => (n === null ? null : Number(n.toFixed(digits)));

/** "ProbSevere/20240507/MRMS_PROBSEVERE_20240507_024042.json" -> its time */
export function fileTime(key) {
  const m = /(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)\.json$/.exec(key);
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

const fileName = (time) => {
  const t = new Date(time).toISOString().replace(/[-:]/g, "");
  return `ProbSevere/${t.slice(0, 8)}/MRMS_PROBSEVERE_${t.slice(0, 8)}_${t.slice(9, 15)}.json`;
};

async function listFiles(now) {
  const from = fileName(now - LIST_MINUTES * 60000);
  const days = [...new Set([from.slice(0, 20), fileName(now).slice(0, 20)])];
  const lists = await Promise.all(
    days.map(async (day) => {
      const query = new URLSearchParams({ "list-type": "2", prefix: day, "start-after": from });
      const res = await fetchWithTimeout(`${PROBSEVERE_BUCKET}/?${query}`, {}, FETCH_TIMEOUTS.stormRotation);
      if (!res.ok) throw new Error(`NOAA storm list: HTTP ${res.status}`);
      return [...(await res.text()).matchAll(/<Key>([^<]+\.json)<\/Key>/g)].map((m) => m[1]);
    })
  );
  return lists
    .flat()
    .map((key) => ({ key, time: fileTime(key) }))
    .filter((f) => f.time !== null)
    .sort((a, b) => a.time - b.time);
}

async function loadFile(key) {
  const res = await fetchWithTimeout(`${PROBSEVERE_BUCKET}/${key}`, {}, FETCH_TIMEOUTS.stormRotation);
  if (!res.ok) throw new Error(`NOAA storm file: HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.features)) throw new Error("NOAA storm file has no storms list");
  return data;
}

const centerOf = (ring) => {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of ring) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [round((w + e) / 2, 3), round((s + n) / 2, 3)];
};

/** 2 strong, 1 rotating, 0 other. Shear is in units of 1/s. */
export function rotationLevel(tornado, shear) {
  if (tornado >= 20 || shear >= 0.015) return 2;
  return tornado >= 5 || shear >= 0.01 ? 1 : 0;
}

/** The few values the map shows, for each storm in a file. */
export function shortenStorms(data) {
  const storms = [];
  for (const f of data.features) {
    const p = f?.properties || {};
    const ring = f?.geometry?.type === "Polygon" ? f.geometry.coordinates?.[0] : null;
    if (!p.ID || !Array.isArray(ring) || ring.length < 4) continue;
    // The newer files repeat the chances in the properties; older ones only have them under models
    const chance = (name, prop) => num(f.models?.[name]?.PROB) ?? num(p[prop]) ?? 0;
    const shear = num(p.MAXLLAZ) ?? 0;
    const east = num(p.MOTION_EAST);
    const south = num(p.MOTION_SOUTH);
    const moving = east !== null && south !== null && Math.hypot(east, south) >= 0.5;
    const tornado = chance("probtor", "ProbTor");
    storms.push({
      id: String(p.ID),
      level: rotationLevel(tornado, shear),
      tornado,
      severe: chance("probsevere", "ProbSevere"),
      hail: chance("probhail", "ProbHail"),
      wind: chance("probwind", "ProbWind"),
      shear: round(shear, 4),
      hailInches: round(num(p.MESH), 2),
      mph: moving ? Math.round(Math.hypot(east, south) * 2.23694) : 0,
      // Compass direction it moves toward
      toward: moving ? Math.round(((Math.atan2(east, -south) * 180) / Math.PI + 360) % 360) : null,
      center: centerOf(ring),
      ring: ring.map(([x, y]) => [round(x, 2), round(y, 2)])
    });
  }
  return storms
    .sort((a, b) => b.level - a.level || b.tornado - a.tornado || b.shear - a.shear || b.severe - a.severe)
    .slice(0, MAX_STORMS);
}

/** Keeps what was already read, so a refresh only downloads the newest file. */
export class StormRotation {
  constructor() {
    this.centers = new Map(); // file key -> Map(storm id -> [lon, lat])
    this.latest = null;
    this.working = null;
  }

  /** Viewers who ask at the same time share one answer. */
  get(now = Date.now()) {
    if (this.latest && now - this.latest.checkedAt < (STORM_FILE_MINUTES * 60 - 10) * 1000) {
      return Promise.resolve(this.latest.answer);
    }
    this.working ||= this.load(now).finally(() => {
      this.working = null;
    });
    return this.working;
  }

  async load(now) {
    const files = await listFiles(now);
    const newest = files.at(-1);
    if (!newest || now - newest.time > MAX_AGE_MS) throw new Error("NOAA has no current storm file");

    const wanted = TRAIL_MINUTES.map((minutes) => {
      const at = newest.time - minutes * 60000;
      return files.reduce((best, f) => (Math.abs(f.time - at) < Math.abs(best.time - at) ? f : best));
    }).filter((f, i, all) => f.key !== newest.key && all.findIndex((o) => o.key === f.key) === i);

    const remember = (key, storms) => this.centers.set(key, new Map(storms.map((s) => [s.id, s.center])));
    const storms = shortenStorms(await loadFile(newest.key));
    remember(newest.key, storms);
    // A trail point that can't be loaded is only a gap in the trail. One at a time keeps memory low.
    for (const f of wanted) {
      if (this.centers.has(f.key)) continue;
      try {
        remember(f.key, shortenStorms(await loadFile(f.key)));
      } catch (err) {
        console.warn("[STORMS] Trail point skipped:", err?.message || err);
      }
    }
    const listed = new Set(files.map((f) => f.key));
    for (const key of this.centers.keys()) if (!listed.has(key)) this.centers.delete(key);

    for (const storm of storms) {
      const trail = [];
      for (const f of [...wanted].sort((a, b) => b.time - a.time)) {
        const at = this.centers.get(f.key)?.get(storm.id);
        if (at) trail.push([...at, Math.round((newest.time - f.time) / 60000)]);
      }
      if (trail.length > 0) storm.trail = trail;
    }
    const answer = { time: new Date(newest.time).toISOString(), storms };
    this.latest = { checkedAt: now, answer };
    return answer;
  }
}
