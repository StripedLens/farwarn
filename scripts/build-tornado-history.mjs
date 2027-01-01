// scripts/build-tornado-history.mjs
// Turns NOAA's yearly tornado list into one small file per year for the map's History.
// Run each spring, when NOAA adds the previous year:
//   node scripts/build-tornado-history.mjs 2026

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FIRST_YEAR = 1950;
const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web", "public", "tornadoes");

/** One CSV row: date, time, tz, st, mag, inj, fat, slat, slon, elat, elon, len, wid (yards). */
export function parseTornado(row) {
  const num = (name) => Number(row[name]);
  const lat = num("slat");
  const lon = num("slon");
  if (!lat || !lon) return null;
  // The list uses Central Standard Time all year (tz 3), or GMT (tz 9)
  const offset = row.tz === "9" ? "Z" : "-06:00";
  const start = Date.parse(`${row.date}T${row.time}${offset}`);
  if (!Number.isFinite(start)) return null;
  const hasEnd = num("elat") !== 0 && num("elon") !== 0;
  const mag = num("mag");
  return [
    Math.round(start / 1000),
    row.st,
    mag >= 0 && mag <= 5 ? mag : -1,
    lat,
    lon,
    hasEnd ? num("elat") : lat,
    hasEnd ? num("elon") : lon,
    num("len"),
    num("wid"),
    num("inj"),
    num("fat")
  ];
}

export function parseTornadoList(csv) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const names = header.split(",").map((n) => n.trim());
  const years = new Map();
  for (const line of lines) {
    const values = line.split(",");
    const row = Object.fromEntries(names.map((name, i) => [name, (values[i] || "").trim()]));
    const tornado = parseTornado(row);
    if (!tornado) continue;
    // By UTC year, which is how the map asks for them
    const year = new Date(tornado[0] * 1000).getUTCFullYear();
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(tornado);
  }
  for (const list of years.values()) list.sort((a, b) => a[0] - b[0]);
  return years;
}

async function main(lastYear) {
  if (!(lastYear >= 2025)) throw new Error("Give the last year in NOAA's list, such as 2025");
  const url = `https://www.spc.noaa.gov/wcm/data/${FIRST_YEAR}-${lastYear}_actual_tornadoes.csv`;
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  const years = parseTornadoList(await res.text());
  await fs.mkdir(OUT_DIR, { recursive: true });
  let total = 0;
  for (const [year, list] of years) {
    total += list.length;
    await fs.writeFile(path.join(OUT_DIR, `${year}.json`), `${JSON.stringify(list).replaceAll("],[", "],\n[")}\n`);
  }
  console.log(
    `Wrote ${total} tornadoes in ${years.size} files, ${Math.min(...years.keys())} to ${Math.max(...years.keys())}.`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(Number(process.argv[2]));
}
