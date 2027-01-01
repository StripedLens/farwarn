// web/tests/radar.helpers.js
// A stand-in for NOAA's radar server and the browser parts that draw its pictures.

const MINUTE = 60_000;

/** A map showing `view`, in degrees. Move it by changing `view` and calling `fire("moveend")`. */
export function makeRadarMap(view) {
  const handlers = new Map();
  const layers = new Set();
  return {
    view,
    getSize: () => ({ x: 800, y: 600 }),
    getZoom: () => view.zoom ?? 7,
    getBounds: () => ({
      getWest: () => view.west,
      getSouth: () => view.south,
      getEast: () => view.east,
      getNorth: () => view.north,
      pad: (by) => {
        const [x, y] = [(view.east - view.west) * by, (view.north - view.south) * by];
        return {
          getWest: () => view.west - x,
          getSouth: () => view.south - y,
          getEast: () => view.east + x,
          getNorth: () => view.north + y
        };
      }
    }),
    hasLayer: (l) => layers.has(l),
    addLayer: (l) => layers.add(l),
    removeLayer: (l) => layers.delete(l),
    on: (event, fn) => handlers.set(event, fn),
    off: (event) => handlers.delete(event),
    fire: (event) => handlers.get(event)?.()
  };
}

/**
 * Installs the fakes. `noaa.times` are the listed times, `noaa.blank` the ones without data, and `noaa.status` the
 * answer's status. `hold` keeps pictures loading until `release(time)`. Returns what was asked for and shown.
 */
export function installRadarFakes({ times }) {
  const original = { fetch: globalThis.fetch, L: globalThis.L, createImageBitmap: globalThis.createImageBitmap };
  const waiting = new Map();
  const noaa = { times, blank: new Set(), status: 200, hold: false, lists: [], pictures: [], shown: [] };
  noaa.release = (time) => {
    for (const go of waiting.get(time) || []) go();
    waiting.delete(time);
  };

  globalThis.fetch = async (url, { signal } = {}) => {
    const ask = new URL(url);
    if (ask.hostname !== "opengeo.ncep.noaa.gov") return new Response("{}", { status: 200 });
    const listing = ask.searchParams.get("request") === "GetCapabilities";
    (listing ? noaa.lists : noaa.pictures).push(ask);
    if (noaa.status !== 200) return new Response("busy", { status: noaa.status });
    if (listing) {
      const list = noaa.times.map((t) => new Date(t).toISOString()).join(",");
      return new Response(`<Dimension name="time" default="current" units="ISO8601">${list}</Dimension>`);
    }
    const time = Date.parse(ask.searchParams.get("time"));
    if (noaa.hold) {
      await new Promise((resolve, reject) => {
        waiting.set(time, [...(waiting.get(time) || []), resolve]);
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    }
    return new Response(String(time), { headers: { "content-type": "image/png" } });
  };
  globalThis.createImageBitmap = async (blob) => {
    const time = Number(await blob.text());
    return { time, width: 400, height: 300, blank: noaa.blank.has(time) };
  };
  globalThis.L = {
    Layer: {
      extend: (def) =>
        function RadarLayer() {
          Object.assign(this, def, {
            addTo: () => this,
            show: (picture) => {
              noaa.shown.push(picture?.image.time ?? null);
              def.show.call(this, picture);
            }
          });
        }
    }
  };
  noaa.restore = () => Object.assign(globalThis, original);
  return noaa;
}

/** The part of a canvas used to check whether a picture is empty. */
export function makeCanvas() {
  let drawn = null;
  return {
    getContext: () => ({
      drawImage: (image) => {
        drawn = image;
      },
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(drawn?.blank ? 0 : 255) })
    })
  };
}

/** `count` times ending at `newest`, `minutes` apart, oldest first. */
export const radarTimes = (newest, count, minutes = 5) =>
  Array.from({ length: count }, (_, i) => newest - (count - 1 - i) * minutes * MINUTE);

export const settle = async (rounds = 30) => {
  for (let i = 0; i < rounds; i++) await new Promise((resolve) => setImmediate(resolve));
};
