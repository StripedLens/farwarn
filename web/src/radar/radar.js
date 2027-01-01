// web/src/radar/radar.js
// Live and animated radar from the Weather Service. Playing starts with the two newest pictures and adds older ones to
// the loop as they arrive. The picture on screen stays until the next one is ready.

import { state } from "../core/state.js";
import { uiIcon } from "../core/hazard_icons.js";
import { createManagedInterval } from "../core/polling.js";
import { clearMapLayerError, reportMapLayerError } from "../map/resilience.js";
import { createRadarCanvasLayer } from "./radar-canvas.js";
import {
  parseRadarTimes,
  pickRadarTimes,
  radarPictureRequest,
  radarPictureUrl,
  radarProbeUrl,
  radarRegionFor,
  radarTimesUrl
} from "./radar-source.js";

const RADAR_REFRESH_MS = 2 * 60 * 1000;
const FRAME_MS = 500;
/** The newest picture stays three times as long, so the loop's end is easy to see. */
const HOLD_TICKS = 2;
const REQUEST_TIMEOUT_MS = 15_000;
const MOVE_WAIT_MS = 400;
const VIEW_MARGIN = 0.25;
const IDLE_MS = 10 * 60 * 1000;
/** An older picture would be taken for what's happening now. */
const MAX_AGE_MS = 60 * 60 * 1000;

const pictures = new Map(); // time -> { image, box, area }
const missing = new Set(); // times NOAA lists without any data
let area = null; // what the pictures should cover: { key, region, view, request }
let loading = null; // { controller } of the running load
let refreshController = null;
let playController = null;
let moveTimer = null;
let listeningMap = null;
let held = 0;
let lastTouched = Date.now();

const byId = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const isOn = () => state.radarEnabled !== false;
const timeOf = (index) => state.radarFrames[index]?.time;

/** The pictures ready to play, as positions in state.radarFrames. */
const readyFrames = () => state.radarFrames.map((_, i) => i).filter((i) => pictures.has(timeOf(i)));

async function request(url, signal) {
  const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

async function loadImage(url, signal) {
  const res = await request(url, signal);
  // The map server reports problems as text with a normal status
  if (!res.headers.get("content-type")?.startsWith("image/")) throw new Error("No picture in the answer");
  return createImageBitmap(await res.blob());
}

function isBlank(image) {
  const width = Math.min(image.width, 400);
  const height = Math.max(1, Math.round((image.height * width) / image.width));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return false;
  return true;
}

/** NOAA sometimes lists a time it has no data for. There is always rain somewhere on the mainland, so check there. */
async function hasNoData(image, time, region, signal) {
  if (region !== "conus" || !isBlank(image)) return false;
  return isBlank(await loadImage(radarProbeUrl(time), signal));
}

function viewArea() {
  const map = state.mapInstance;
  const bounds = map?.getBounds?.()?.pad?.(VIEW_MARGIN);
  if (!bounds) return null;
  const view = {
    west: bounds.getWest(),
    south: Math.max(-85, bounds.getSouth()),
    east: bounds.getEast(),
    north: Math.min(85, bounds.getNorth())
  };
  const region = radarRegionFor(view);
  const size = map.getSize();
  const grow = 1 + VIEW_MARGIN * 2;
  return {
    region,
    view,
    zoom: map.getZoom(),
    request: region ? radarPictureRequest(region, view, size.x * grow, size.y * grow) : null,
    key: [region, map.getZoom(), ...Object.values(view).map((n) => n.toFixed(3))].join()
  };
}

/** Whether the loaded pictures still cover the screen at the right detail. */
function stillCovers(old, map) {
  if (!old || old.zoom !== map.getZoom()) return false;
  const b = map.getBounds();
  const v = old.view;
  return b.getWest() >= v.west && b.getEast() <= v.east && b.getSouth() >= v.south && b.getNorth() <= v.north;
}

function showTime(index) {
  const picture = pictures.get(timeOf(index));
  if (!picture) return false;
  state.radarFrameIndex = index;
  state.radarLayer?.show(picture);
  syncRadarControlsUI();
  return true;
}

function ensureLayer() {
  if (state.radarLayer || typeof L === "undefined" || !state.mapInstance) return;
  state.radarLayer = createRadarCanvasLayer(state.radarOpacity);
  if (state.layerGroups.radar) state.layerGroups.radar.addLayer(state.radarLayer);
  else state.radarLayer.addTo(state.mapInstance);
}

function listenToMap() {
  const map = state.mapInstance;
  if (!map?.on || listeningMap === map) return;
  listeningMap?.off?.("moveend", onMapMoved);
  map.on("moveend", onMapMoved);
  listeningMap = map;
}

function onMapMoved() {
  lastTouched = Date.now();
  clearTimeout(moveTimer);
  moveTimer = setTimeout(() => {
    if (!isOn() || (typeof document !== "undefined" && document.hidden)) return;
    if (!stillCovers(area, state.mapInstance)) initAnimatedRadar();
  }, MOVE_WAIT_MS);
}

/** Loads one picture for the current area. Returns false when NOAA has no data for that time. */
async function loadPicture(time, signal) {
  if (missing.has(time)) return false;
  const wanted = area;
  if (pictures.get(time)?.area === wanted.key) return true;
  const image = await loadImage(radarPictureUrl(wanted.request, time), signal);
  if (await hasNoData(image, time, wanted.region, signal)) {
    missing.add(time);
    return false;
  }
  signal.throwIfAborted();
  const { west, south, east, north } = wanted.view;
  pictures.set(time, { image, box: [west, south, east, north], area: wanted.key });
  return true;
}

/** Older pictures, from newest to oldest. They join the loop when it starts again. */
async function loadOlderPictures(signal) {
  for (let i = state.radarFrames.length - 2; i >= 0; i--) {
    if (!state.radarIsPlaying) return;
    try {
      await loadPicture(timeOf(i), signal);
    } catch (err) {
      if (signal.aborted) return;
      console.warn("[Radar] One picture was skipped:", err?.message || err);
    }
    syncRadarControlsUI();
  }
}

/** Checks for newer radar and loads the newest picture, then the older ones if it's playing. */
export async function initAnimatedRadar() {
  ensureRefresh();
  listenToMap();
  const next = viewArea();
  if (!next) return false;
  loading?.abort();
  const controller = new AbortController();
  loading = controller;
  const { signal } = controller;
  if (area?.region !== next.region) {
    pictures.clear();
    state.radarFrames = [];
    state.radarLayer?.show(null);
  }
  area = next;
  if (!next.region) {
    setMode("outside");
    clearMapLayerError("radar");
    return false;
  }
  try {
    const times = pickRadarTimes(parseRadarTimes(await (await request(radarTimesUrl(next.region), signal)).text()));
    if (times.length === 0) throw new Error("NOAA listed no radar pictures");
    while (times.length > 0 && !(await loadPicture(times.at(-1), signal))) times.pop();
    if (times.length === 0) throw new Error("NOAA's radar pictures are empty");
    if (Date.now() - times.at(-1) > MAX_AGE_MS) throw new Error("NOAA's newest radar picture is too old");
    signal.throwIfAborted();

    const shownTime = timeOf(state.radarFrameIndex);
    const wasNewest = state.radarFrameIndex >= state.radarFrames.length - 1;
    for (const time of pictures.keys()) if (!times.includes(time)) pictures.delete(time);
    for (const time of missing) if (time < times[0]) missing.delete(time);
    state.radarFrames = times.map((time) => ({ time }));
    ensureLayer();
    setMode("animated");
    clearMapLayerError("radar");
    const same = times.indexOf(shownTime);
    if (wasNewest || same < 0 || !showTime(same)) showTime(times.length - 1);
    if (state.radarIsPlaying) void loadOlderPictures(signal);
    return true;
  } catch (err) {
    if (signal.aborted) return false;
    console.warn("[Radar] Couldn't load:", err?.message || err);
    // The last picture stays, with its age, for up to an hour
    if (Date.now() - (timeOf(state.radarFrames.length - 1) || 0) > MAX_AGE_MS) {
      pictures.clear();
      state.radarFrames = [];
      state.radarLayer?.show(null);
    }
    if (pictures.size === 0) setMode("unavailable");
    reportMapLayerError("radar", {
      label: "Radar",
      statusText: pictures.size > 0 ? "Not updating" : "Unavailable",
      severity: "warning",
      onRetry: () => retryAnimatedRadar()
    });
    syncRadarControlsUI();
    return false;
  }
}

function setMode(mode) {
  state.radarMode = mode;
  syncRadarControlsUI();
}

export async function retryAnimatedRadar() {
  const button = byId("radar-retry-btn");
  if (button) button.disabled = true;
  try {
    return await initAnimatedRadar();
  } finally {
    if (button) button.disabled = false;
  }
}

/** One step of the loop over the pictures that are ready. */
export function advanceRadarPlayback() {
  if (Date.now() - lastTouched > IDLE_MS) {
    toggleRadarAnimation();
    return;
  }
  const ready = readyFrames();
  if (ready.length < 2) return;
  const at = ready.indexOf(state.radarFrameIndex);
  if (at === ready.length - 1 && held < HOLD_TICKS) {
    held++;
    return;
  }
  held = 0;
  showTime(ready[(at + 1) % ready.length]);
}

export function toggleRadarAnimation() {
  lastTouched = Date.now();
  if (state.radarIsPlaying || state.radarMode !== "animated" || state.radarFrames.length < 2) {
    state.radarIsPlaying = false;
    playController?.stop();
    playController = null;
  } else {
    state.radarIsPlaying = true;
    held = HOLD_TICKS;
    playController?.stop();
    playController = createManagedInterval(advanceRadarPlayback, FRAME_MS, {
      shouldRun: () => Boolean(isOn() && state.radarIsPlaying && state.radarMode === "animated"),
      onTimerChange: (id) => {
        state.radarAnimationTimer = id;
      }
    });
    playController.start();
    if (loading && !loading.signal.aborted) void loadOlderPictures(loading.signal);
  }
  syncRadarControlsUI();
}

export function onRadarTimeSlider(val) {
  lastTouched = Date.now();
  if (state.radarMode !== "animated" || state.radarFrames.length === 0) return;
  if (state.radarIsPlaying) toggleRadarAnimation();
  const index = Math.max(0, Math.min(state.radarFrames.length - 1, Number(val) || 0));
  const time = timeOf(index);
  if (showTime(index) || !loading || missing.has(time)) return;
  loadPicture(time, loading.signal)
    .then((loaded) => {
      const now = state.radarFrames.findIndex((f) => f.time === time);
      if (loaded && now >= 0 && Number(byId("radar-time-slider")?.value ?? index) === now) showTime(now);
    })
    .catch(() => {});
}

export function toggleRadarLayer() {
  const target = state.layerGroups.radar || state.radarLayer;
  if (!state.mapInstance || !target) return;
  if (state.mapInstance.hasLayer(target)) {
    state.mapInstance.removeLayer(target);
    state.radarEnabled = false;
    clearMapLayerError("radar");
  } else {
    state.mapInstance.addLayer(target);
    state.radarEnabled = true;
  }
  syncRadarControllers();
  if (typeof window !== "undefined") window.saveUserMapSettings?.();
}

export function setRadarOpacity(val) {
  const num = Number(val);
  state.radarOpacity = num / 100;
  state.radarLayer?.setOpacity?.(state.radarOpacity);
  const label = byId("radar-opacity-val");
  if (label) label.textContent = `${num}%`;
  const slider = byId("radar-opacity-slider");
  if (slider) slider.value = String(num);
  if (typeof window !== "undefined") window.saveUserMapSettings?.();
}

// --- Controls ---

/** What to tell people when there's no radar, or when the picture is old. */
export function formatRadarNotice(now = Date.now()) {
  if (state.radarMode === "outside") return "NOAA's radar covers only the US, Puerto Rico and Guam.";
  if (state.radarMode === "unavailable") return "Radar is unavailable right now. Trying again every 2 minutes.";
  const newest = timeOf(state.radarFrames.length - 1);
  const age = newest ? Math.round((now - newest) / 60_000) : 0;
  return age >= 15 ? `The newest radar picture is ${age} minutes old.` : "";
}

export function formatRadarTime(now = Date.now()) {
  const time = timeOf(state.radarFrameIndex);
  if (!time) return state.radarMode === "animated" ? "Loading…" : "No radar";
  const clock = new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const minutes = Math.max(0, Math.round((now - time) / 60_000));
  return state.radarFrameIndex === state.radarFrames.length - 1 && minutes < 15 ? `${clock} (latest)` : clock;
}

export function syncRadarControlsUI() {
  if (typeof document === "undefined") return;
  const canPlay = state.radarMode === "animated" && state.radarFrames.length > 1;
  const notice = byId("radar-notice");
  if (notice) {
    notice.textContent = formatRadarNotice();
    notice.style.display = notice.textContent ? "block" : "none";
  }
  byId("radar-playback-controls")?.classList?.toggle?.("radar-playback-disabled", !canPlay);
  const play = byId("radar-play-btn");
  if (play) {
    play.disabled = !canPlay;
    play.innerHTML = uiIcon(state.radarIsPlaying ? "pause" : "play", 13);
    play.setAttribute?.("aria-label", state.radarIsPlaying ? "Pause radar" : "Play the last hour of radar");
  }
  const slider = byId("radar-time-slider");
  if (slider) {
    slider.disabled = !canPlay;
    slider.max = String(Math.max(0, state.radarFrames.length - 1));
    slider.value = String(state.radarFrameIndex);
    slider.setAttribute?.("aria-valuetext", formatRadarTime());
  }
  const stamp = byId("radar-timestamp");
  if (stamp) {
    const loaded = readyFrames().length;
    const adding = state.radarIsPlaying && loaded < state.radarFrames.filter((f) => !missing.has(f.time)).length;
    stamp.textContent = adding ? `${formatRadarTime()} · loading older` : formatRadarTime();
  }
  const retry = byId("radar-retry-btn");
  if (retry) retry.style.display = state.radarMode === "unavailable" ? "block" : "none";
}

function ensureRefresh() {
  if (refreshController) return;
  refreshController = createManagedInterval(() => initAnimatedRadar(), RADAR_REFRESH_MS, {
    shouldRun: isOn,
    onTimerChange: (id) => {
      state.radarRefreshInterval = id;
    }
  });
  refreshController.start();
}

/** Called after the layer is turned on or off. */
export function syncRadarControllers() {
  if (!isOn()) loading?.abort();
  refreshController?.sync();
  playController?.sync();
  if (isOn() && state.radarFrames.length === 0 && state.mapInstance) void initAnimatedRadar();
  else if (isOn() && state.mapInstance?.getBounds && !stillCovers(area, state.mapInstance)) void initAnimatedRadar();
}

export function stopRadarTimers() {
  loading?.abort();
  loading = null;
  clearTimeout(moveTimer);
  refreshController?.stop();
  refreshController = null;
  playController?.stop();
  playController = null;
  state.radarIsPlaying = false;
  syncRadarControlsUI();
}
