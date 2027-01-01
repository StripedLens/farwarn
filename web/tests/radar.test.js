// web/tests/radar.test.js
// NOAA radar: which pictures are asked for, in which order they load, and what stays on screen meanwhile.

import test from "node:test";
import assert from "node:assert/strict";

import { installRadarFakes, makeCanvas, makeRadarMap, radarTimes, settle } from "./radar.helpers.js";

const elements = new Map();
globalThis.document = {
  hidden: false,
  getElementById: (id) => elements.get(id) || null,
  createElement: () => makeCanvas(),
  addEventListener() {},
  removeEventListener() {}
};
globalThis.window = { location: { origin: "http://localhost" }, saveUserMapSettings() {} };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { state } = await import("../src/core/state.js");
const source = await import("../src/radar/radar-source.js");
const radar = await import("../src/radar/radar.js");
const { createRadarCanvasLayer } = await import("../src/radar/radar-canvas.js");

const MINUTE = 60_000;
const NEWEST = Math.floor(Date.now() / (5 * MINUTE)) * 5 * MINUTE;
const KANSAS = { west: -101, south: 36, east: -95, north: 40 };

async function withRadar(options, fn) {
  const noaa = installRadarFakes({ times: radarTimes(NEWEST, 13), ...options });
  const log = console.warn;
  console.warn = () => {};
  state.mapInstance = makeRadarMap({ ...KANSAS, ...options?.view });
  state.layerGroups.radar = null;
  Object.assign(state, { radarLayer: null, radarFrames: [], radarFrameIndex: 0, radarEnabled: true, radarMode: "" });
  const stamp = { textContent: "" };
  elements.set("radar-timestamp", stamp);
  try {
    await fn(noaa, stamp);
  } finally {
    radar.stopRadarTimers();
    // Leaving the mainland forgets its pictures, so every test starts empty
    Object.assign(state.mapInstance.view, { west: 10, south: 40, east: 20, north: 50 });
    await radar.initAnimatedRadar();
    radar.stopRadarTimers();
    noaa.restore();
    console.warn = log;
    elements.clear();
  }
}

test("the radar area follows the middle of the map, and there's none outside the US", () => {
  const at = (west, south, east, north) => source.radarRegionFor({ west, south, east, north });
  assert.equal(at(-101, 36, -95, 40), "conus");
  assert.equal(at(-83, 24.5, -79, 27), "conus", "Florida belongs to the mainland");
  assert.equal(at(-160, 18, -154, 23), "hawaii");
  assert.equal(at(-155, 58, -145, 64), "alaska");
  assert.equal(at(-136, 56, -130, 60), "alaska");
  assert.equal(at(-68, 17, -64, 19), "carib");
  assert.equal(at(143, 12, 146, 15), "guam");
  assert.equal(at(-217, 12, -214, 15), "guam", "the same place, one world to the left");
  assert.equal(at(-180, -60, 180, 80), "conus", "zoomed out over the whole world");
  assert.equal(at(5, 45, 15, 55), null);
});

test("an hour of radar is the newest picture and one per 5-minute mark, and marks don't move as time passes", () => {
  const everyTwo = radarTimes(NEWEST + 3 * MINUTE, 60, 2);
  const picked = source.pickRadarTimes(everyTwo);
  assert.equal(picked.at(-1), everyTwo.at(-1));
  assert.ok(picked.length >= 12 && picked.length <= 14, `got ${picked.length}`);
  assert.ok(picked.at(-1) - picked[0] <= 65 * MINUTE);

  const later = source.pickRadarTimes([...everyTwo, everyTwo.at(-1) + 2 * MINUTE]);
  const shared = picked.slice(1, -1).filter((t) => later.includes(t));
  assert.ok(shared.length >= 10, "already loaded pictures are used again");
  assert.deepEqual(source.pickRadarTimes([]), []);
  assert.deepEqual(source.parseRadarTimes("<html>error</html>"), []);
});

test("one picture covers the view, at no more detail than the radar has", () => {
  const view = { west: -100, south: 36, east: -99, north: 37 };
  const ask = source.radarPictureRequest("conus", view, 1200);
  assert.ok(ask.width < 300, "zoomed in, a small picture is enough");
  const wide = source.radarPictureRequest("conus", { west: -130, south: 20, east: -60, north: 55 }, 5000);
  assert.ok(wide.width <= 2048 && wide.height <= 2048);

  const url = new URL(source.radarPictureUrl(ask, NEWEST));
  assert.equal(url.pathname, "/geoserver/conus/conus_bref_qcd/ows");
  assert.equal(url.searchParams.get("time"), new Date(NEWEST).toISOString());
  assert.equal(url.searchParams.get("transparent"), "true");

  const wrapped = source.radarPictureRequest("conus", { ...view, west: 260, east: 261 }, 1200);
  assert.deepEqual(wrapped, ask, "a map one world over asks for the same picture");
});

test("the newest picture loads alone; playing adds older ones, newest first, to a growing loop", async () => {
  await withRadar({}, async (noaa, stamp) => {
    assert.equal(await radar.initAnimatedRadar(), true);
    const asked = () => noaa.pictures.map((u) => Date.parse(u.searchParams.get("time")));
    assert.deepEqual(asked(), [NEWEST], "nothing older loads until it's played");
    assert.deepEqual(noaa.shown, [NEWEST]);
    assert.match(stamp.textContent, /\(latest\)$/);

    noaa.hold = true;
    radar.toggleRadarAnimation();
    await settle();
    radar.advanceRadarPlayback();
    assert.equal(noaa.shown.at(-1), NEWEST, "with one picture ready there is nothing to play");

    noaa.release(NEWEST - 5 * MINUTE);
    await settle();
    noaa.shown.length = 0;
    for (let i = 0; i < 6; i++) radar.advanceRadarPlayback();
    assert.deepEqual([...new Set(noaa.shown)].sort(), [NEWEST - 5 * MINUTE, NEWEST], "two pictures loop");
    assert.match(stamp.textContent, /loading older/);

    noaa.release(NEWEST - 10 * MINUTE);
    await settle();
    noaa.hold = false;
    noaa.release(NEWEST - 15 * MINUTE);
    await settle(200);
    assert.deepEqual(asked(), radarTimes(NEWEST, 13).reverse(), "newest to oldest, each once");

    noaa.shown.length = 0;
    while (state.radarFrameIndex !== 12) radar.advanceRadarPlayback();
    noaa.shown.length = 0;
    for (let i = 0; i < 15; i++) radar.advanceRadarPlayback();
    assert.deepEqual(noaa.shown, radarTimes(NEWEST, 13), "a full loop runs oldest to newest, holding the newest");
    assert.ok(!noaa.shown.includes(null), "never an empty picture in between");
  });
});

test("times NOAA lists without data are skipped, not shown as no rain", async () => {
  const newest = NEWEST - 2 * MINUTE; // its own times, because empty ones are remembered
  await withRadar({ times: radarTimes(newest, 13) }, async (noaa) => {
    noaa.blank.add(newest);
    await radar.initAnimatedRadar();
    assert.equal(noaa.shown.at(-1), newest - 5 * MINUTE);
    assert.equal(state.radarFrames.at(-1).time, newest - 5 * MINUTE);
  });
});

test("when NOAA fails, the last picture stays with its age; without one, radar is unavailable", async () => {
  await withRadar({}, async (noaa) => {
    await radar.initAnimatedRadar();
    noaa.status = 503;
    const shownBefore = noaa.shown.length;
    assert.equal(await radar.initAnimatedRadar(), false);
    assert.equal(noaa.shown.length, shownBefore, "the picture isn't touched");
    assert.equal(state.radarMode, "animated");
    assert.equal(radar.formatRadarNotice(NEWEST + 40 * MINUTE), "The newest radar picture is 40 minutes old.");
  });
  await withRadar({}, async (noaa) => {
    await radar.initAnimatedRadar();
    noaa.status = 503;
    const realNow = Date.now;
    Date.now = () => realNow() + 61 * MINUTE;
    try {
      await radar.initAnimatedRadar();
    } finally {
      Date.now = realNow;
    }
    assert.equal(state.radarMode, "unavailable", "an hour-old picture isn't shown as live");
    assert.equal(state.radarLayer.picture, null);
  });
  await withRadar({}, async (noaa) => {
    noaa.status = 503;
    assert.equal(await radar.initAnimatedRadar(), false);
    assert.equal(state.radarMode, "unavailable");
    assert.match(radar.formatRadarNotice(), /^Radar is unavailable/);
    noaa.status = 200;
    assert.equal(await radar.retryAnimatedRadar(), true);
    assert.equal(state.radarMode, "animated");
  });
});

test("after the map moves, the old picture stays in its place until the new one is ready", async () => {
  await withRadar({}, async (noaa) => {
    await radar.initAnimatedRadar();
    const before = state.radarLayer.picture;
    Object.assign(state.mapInstance.view, { west: -91, east: -85 });
    noaa.hold = true;
    const loading = radar.initAnimatedRadar();
    await settle();
    assert.equal(state.radarLayer.picture, before);
    noaa.hold = false;
    noaa.release(NEWEST);
    await loading;
    assert.notEqual(state.radarLayer.picture, before);
    assert.ok(state.radarLayer.picture.box[0] > before.box[0]);
  });
  await withRadar({ view: { west: 5, south: 45, east: 15, north: 55 } }, async (noaa) => {
    await radar.initAnimatedRadar();
    assert.equal(noaa.lists.length, 0);
    assert.match(radar.formatRadarNotice(), /covers only the US/);
  });
});

test("swapping pictures is a single clear and draw at a steady opacity", () => {
  const calls = [];
  const fakes = installRadarFakes({ times: [] });
  const point = (x, y) => ({
    x,
    y,
    subtract: (o) => point(x - o.x, y - o.y),
    multiplyBy: (n) => point(x * n, y * n),
    round: () => point(Math.round(x), Math.round(y))
  });
  const canvas = {
    style: {},
    getContext: () => ({ clearRect: () => calls.push("clear"), drawImage: (image) => calls.push(image) })
  };
  globalThis.L.DomUtil = { create: () => canvas, setPosition() {}, setTransform() {} };
  try {
    const layer = createRadarCanvasLayer(0.55);
    layer._map = {
      getPane: () => ({}),
      on() {},
      getSize: () => point(100, 100),
      getZoom: () => 5,
      containerPointToLayerPoint: (p) => p,
      layerPointToLatLng: () => [0, 0],
      latLngToLayerPoint: ([lat, lon]) => point(lon, -lat)
    };
    layer.onAdd(layer._map);
    const box = [0, 0, 10, 10];
    layer.show({ image: "first", box });
    layer.show({ image: "second", box });
    assert.deepEqual(calls, ["clear", "clear", "first", "clear", "second"]);
    assert.equal(canvas.style.opacity, "0.55");
    layer.setOpacity(0.8);
    assert.equal(canvas.style.opacity, "0.8");
  } finally {
    fakes.restore();
  }
});
