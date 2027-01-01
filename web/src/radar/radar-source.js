// web/src/radar/radar-source.js
// Radar pictures from the Weather Service's map server. One picture covers the whole view, so playing an hour takes
// about a dozen requests, and later smoothing can blend two whole pictures. No map code here, so it's easy to test.

const SERVER = "https://opengeo.ncep.noaa.gov/geoserver";
const MERCATOR_MAX = 20037508.342789244;
const MINUTE = 60_000;
/** The radar has about one value per km; asking for more detail only makes the download larger. */
const METERS_PER_PIXEL = 500;
const MAX_PIXELS = 2048;

export const RADAR_STEP_MINUTES = 5;
export const RADAR_HISTORY_MINUTES = 60;

/** [west, south, east, north] of each area NOAA publishes, smaller areas first. */
export const RADAR_REGIONS = Object.freeze({
  hawaii: Object.freeze({ label: "Hawaii", layer: "hawaii_bref_qcd", box: [-164, 15, -151, 26] }),
  guam: Object.freeze({ label: "Guam", layer: "guam_bref_qcd", box: [140, 9, 150, 18] }),
  carib: Object.freeze({ label: "Puerto Rico", layer: "carib_bref_qcd", box: [-90, 10, -60, 25] }),
  alaska: Object.freeze({ label: "Alaska", layer: "alaska_bref_qcd", box: [-176, 50, -126, 72] }),
  conus: Object.freeze({ label: "US mainland", layer: "conus_bref_qcd", box: [-130, 20, -60, 55] })
});

const wrapLongitude = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
const inside = ([w, s, e, n], lat, lon) => lat >= s && lat <= n && lon >= w && lon <= e;

/** The area to ask for: the one under the middle of the view, the mainland when zoomed out over it, or null. */
export function radarRegionFor(view) {
  const lat = (view.south + view.north) / 2;
  const lon = wrapLongitude((view.west + view.east) / 2);
  // The mainland and Caribbean boxes overlap around Florida, which belongs to the mainland
  if (lat >= 24 && inside(RADAR_REGIONS.conus.box, lat, lon) && !(lat > 50 && lon < -128)) return "conus";
  for (const [id, { box }] of Object.entries(RADAR_REGIONS)) if (inside(box, lat, lon)) return id;
  const shift = wrapLongitude(view.west) - view.west;
  const [w, s, e, n] = RADAR_REGIONS.conus.box;
  const overlaps = view.south < n && view.north > s && view.west + shift < e && view.east + shift > w;
  return overlaps ? "conus" : null;
}

const workspaceOf = (region) => `${SERVER}/${region}/${RADAR_REGIONS[region].layer}/ows`;

export function radarTimesUrl(region) {
  return `${workspaceOf(region)}?service=WMS&version=1.3.0&request=GetCapabilities`;
}

/** The times NOAA lists, as milliseconds, oldest first. */
export function parseRadarTimes(xml) {
  const list = /<Dimension[^>]*name="time"[^>]*>([^<]*)</.exec(String(xml || ""))?.[1] || "";
  return list
    .split(",")
    .map((t) => Date.parse(t.trim()))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
}

/**
 * The times to play, oldest first: the newest, and the nearest to each 5-minute clock mark of the last hour. Clock
 * marks stay the same as new pictures arrive, so ones already loaded are used again.
 */
export function pickRadarTimes(times) {
  const newest = times.at(-1);
  if (!newest) return [];
  const step = RADAR_STEP_MINUTES * MINUTE;
  const picked = new Set([newest]);
  for (let mark = Math.floor(newest / step) * step; mark >= newest - RADAR_HISTORY_MINUTES * MINUTE; mark -= step) {
    const near = times.reduce((best, t) => (Math.abs(t - mark) < Math.abs(best - mark) ? t : best));
    // A mark just before the newest picture would only repeat it
    if (Math.abs(near - mark) <= step / 2 && newest - near >= step / 2) picked.add(near);
  }
  return [...picked].sort((a, b) => a - b);
}

const toX = (lon) => (lon * MERCATOR_MAX) / 180;
const toY = (lat) => {
  const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return (Math.log(Math.tan(Math.PI / 4 + rad / 2)) * MERCATOR_MAX) / Math.PI;
};

/** What to ask for to cover a view `width` pixels wide. */
export function radarPictureRequest(region, view, width) {
  const shift = wrapLongitude(view.west) - view.west;
  const box = [toX(view.west + shift), toY(view.south), toX(view.east + shift), toY(view.north)];
  const scale = Math.max((box[2] - box[0]) / width, METERS_PER_PIXEL, (box[2] - box[0]) / MAX_PIXELS);
  const pixels = (meters) => Math.max(1, Math.min(MAX_PIXELS, Math.round(meters / scale)));
  return { region, box, width: pixels(box[2] - box[0]), height: pixels(box[3] - box[1]) };
}

export function radarPictureUrl({ region, box, width, height }, time) {
  const query = new URLSearchParams({
    service: "WMS",
    version: "1.1.1",
    request: "GetMap",
    layers: RADAR_REGIONS[region].layer,
    styles: "",
    srs: "EPSG:3857",
    bbox: box.map((n) => n.toFixed(0)).join(","),
    width: String(width),
    height: String(height),
    format: "image/png8",
    transparent: "true",
    time: new Date(time).toISOString()
  });
  return `${workspaceOf(region)}?${query}`;
}

/** A small picture of the whole mainland, to tell "no rain here" from a picture NOAA lists but has no data for. */
export function radarProbeUrl(time) {
  const [west, south, east, north] = RADAR_REGIONS.conus.box;
  return radarPictureUrl(radarPictureRequest("conus", { west, south, east, north }, 200, 140), time);
}
