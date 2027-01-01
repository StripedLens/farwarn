// web/src/tornado/draw.js
// Draws tornado items on the Leaflet map. Every kind has its own shape, line or label, never color alone.

import { getCssToken } from "../core/theme-tokens.js";
import { getMapPopupOptions } from "../map/map.js";
import { cardHtml, efName } from "./cards.js";
import { boundsOf, directionDegrees, pathOutline, pathPoints, pointToward } from "./geometry.js";

export const MAX_SHOWN = 300;
const WIDTH_ZOOM = 11;

// The user's own alerts are drawn at 400, so areas sit below them and small marks above
const PANES = { tornadoAreas: 390, tornadoRotation: 430, tornadoPaths: 440, tornadoPoints: 450 };
const LEVEL_RANK = { watch: 0, warning: 1, pds: 2, emergency: 3 };
const LABELS = { pds: "PDS", emergency: "EMERGENCY" };
export const efColor = (ef) => getCssToken(`--tornado-ef-${ef >= 0 ? ef : "unknown"}`);

export function createPanes(map) {
  for (const [name, z] of Object.entries(PANES)) {
    if (!map.getPane(name)) map.createPane(name).style.zIndex = String(z);
  }
}

const levelStyle = (level) =>
  ({
    watch: { color: getCssToken("--accent-yellow"), weight: 1.5, fillOpacity: 0.05 },
    warning: { color: getCssToken("--accent-red"), weight: 2.5, fillOpacity: 0.12 },
    pds: { color: getCssToken("--accent-red"), weight: 5, fillOpacity: 0.18 },
    emergency: { color: getCssToken("--accent-purple-vivid"), weight: 5, fillOpacity: 0.25 }
  })[level];

function rank(item) {
  if (item.kind === "warning" || item.kind === "watch") return LEVEL_RANK[item.level] * 1000;
  if (item.kind === "storm") return item.level * 1000 + item.tornado;
  if (item.kind === "path") return item.ef * 1000 + (item.miles || 0);
  if (item.kind === "rotation") return item.mph || 0;
  return (item.issued || 0) / 1e9;
}

const boxes = new WeakMap();
function boxOf(item) {
  if (!boxes.has(item)) {
    const point = item.center || [item.lon, item.lat];
    boxes.set(item, item.geometry ? boundsOf(item.geometry) : [...point, ...point]);
  }
  return boxes.get(item);
}

/** What's in view, strongest first, up to the limit. `hidden` counts the ones left out. */
export function pickShown(items, [west, south, east, north], max = MAX_SHOWN) {
  const inView = items.filter((item) => {
    const [w, s, e, n] = boxOf(item);
    return e >= west && w <= east && n >= south && s <= north;
  });
  inView.sort((a, b) => rank(b) - rank(a));
  return { shown: inView.slice(0, max), hidden: Math.max(0, inView.length - max) };
}

const flip = ([lon, lat]) => [lat, lon];

function label(latLng, text, className) {
  return L.marker(latLng, {
    pane: "tornadoPoints",
    interactive: false,
    keyboard: false,
    icon: L.divIcon({
      className: "",
      iconSize: [0, 0],
      html: `<span class="tornado-label ${className}">${text}</span>`
    })
  });
}

function addAlert(item, group, open) {
  const style = { ...levelStyle(item.level), pane: "tornadoAreas", opacity: 0.95, bubblingMouseEvents: false };
  if (item.past) style.dashArray = "6 5";
  const shape = L.geoJSON(item.geometry, {
    ...style,
    style: () => style,
    onEachFeature: (_f, layer) => open(layer, item)
  });
  group.addLayer(shape);
  if (LABELS[item.level])
    group.addLayer(
      label(shape.getBounds().getCenter(), LABELS[item.level], item.level === "pds" ? "is-pds" : "is-emergency")
    );
}

function arrowHead(tip, degrees, size, style) {
  const point = tip;
  const wing = (turn) => flip(pointToward(point, degrees + turn, size));
  return L.polyline([wing(150), flip(point), wing(-150)], style);
}

function addStorm(item, group, open) {
  const color = getCssToken(["--accent-cyan", "--accent-orange", "--accent-rose"][item.level]);
  const base = { pane: "tornadoPaths", color, bubblingMouseEvents: false };
  if (item.trail?.length > 1) {
    group.addLayer(
      L.polyline(item.trail.map(flip), { ...base, weight: 2, opacity: 0.7, dashArray: "2 6", interactive: false })
    );
  }
  const outline = L.polygon(item.ring.map(flip), { ...base, weight: [1.5, 2.5, 4][item.level], fillOpacity: 0.12 });
  open(outline, item);
  group.addLayer(outline);
  if (item.mph >= 3) {
    const length = Math.max(4, item.mph / 2); // where it may be in 30 minutes
    const tip = pointToward(item.center, item.toward, length);
    const line = { ...base, weight: 2.5, interactive: false };
    group.addLayer(L.polyline([flip(item.center), flip(tip)], line));
    group.addLayer(arrowHead(tip, item.toward, Math.min(4, length / 3), line));
  }
  const spot = L.circleMarker(flip(item.center), {
    ...base,
    pane: "tornadoPoints",
    radius: [4, 6, 8][item.level],
    color: getCssToken("--map-ink"),
    weight: 1.5,
    fillColor: color,
    fillOpacity: 1
  });
  open(spot, item);
  group.addLayer(spot);
  if (item.tornado >= 5) group.addLayer(label(flip(item.center), `${item.tornado}%`, "is-storm"));
}

function addPath(item, group, open, map) {
  const points = pathPoints(item.geometry);
  const color = efColor(item.ef);
  const base = { pane: "tornadoPaths", color, bubblingMouseEvents: false };
  const outline = item.yards && map.getZoom() >= WIDTH_ZOOM ? pathOutline(points, item.yards) : null;
  if (outline) {
    group.addLayer(
      L.geoJSON(outline, { ...base, interactive: false, style: () => ({ ...base, weight: 1, fillOpacity: 0.3 }) })
    );
  }
  const latLngs = points.map(flip);
  const dashArray = item.surveyed ? undefined : "8 6";
  group.addLayer(
    L.polyline(latLngs, {
      pane: "tornadoPaths",
      color: getCssToken("--map-ink"),
      weight: 6,
      opacity: 0.5,
      interactive: false
    })
  );
  const line = L.polyline(latLngs, { ...base, weight: 3.5, dashArray });
  open(line, item);
  group.addLayer(line);
  const [start, end] = [points[0], points[points.length - 1]];
  if (start[0] !== end[0] || start[1] !== end[1]) {
    // The arrow keeps about the same size on screen at every zoom
    const size = (14 * 360 * 69 * Math.cos((end[1] * Math.PI) / 180)) / (256 * 2 ** map.getZoom());
    const before = points[points.length - 2];
    group.addLayer(arrowHead(end, directionDegrees(before, end), size, { ...base, weight: 3.5, interactive: false }));
  }
  const spot = L.circleMarker(flip(start), {
    ...base,
    pane: "tornadoPoints",
    radius: map.getZoom() < 7 ? 3 : 5,
    color: getCssToken("--map-ink"),
    weight: 1.5,
    fillColor: color,
    fillOpacity: 1
  });
  open(spot, item);
  group.addLayer(spot);
  if (map.getZoom() >= 8 || item.ef >= 3)
    group.addLayer(label(flip(start), efName(item.ef).replace("EF unknown", "EF?"), "is-path"));
}

function addReport(item, group, open) {
  const marker = L.marker([item.lat, item.lon], {
    pane: "tornadoPoints",
    icon: L.divIcon({
      className: "",
      iconSize: [24, 24],
      html: `<span class="tornado-mark is-report" aria-hidden="true">▼</span>`
    }),
    title: `Tornado report, ${item.place}`,
    bubblingMouseEvents: false
  });
  open(marker, item);
  group.addLayer(marker);
}

/** A small ring, below the paths so it never hides them. */
function addRotation(item, group, open) {
  const ring = L.circleMarker([item.lat, item.lon], {
    pane: "tornadoRotation",
    bubblingMouseEvents: false,
    radius: 5,
    color: getCssToken("--tornado-rotation"),
    weight: 2,
    fillOpacity: 0.15
  });
  open(ring, item);
  group.addLayer(ring);
}

function addArea(item, group, open) {
  const color = item.kind === "outlook" ? item.color || getCssToken("--tornado-ef-1") : efColor(item.ef);
  const style = { pane: "tornadoAreas", color, weight: 2, fillOpacity: item.kind === "outlook" ? 0.15 : 0.3 };
  const shape = L.geoJSON(item.geometry, {
    pane: "tornadoAreas",
    bubblingMouseEvents: false,
    style: () => style,
    onEachFeature: (_f, layer) => open(layer, item)
  });
  group.addLayer(shape);
  if (item.kind === "outlook") {
    const box = boundsOf(item.geometry);
    group.addLayer(label([box[3], (box[0] + box[2]) / 2], `${item.chance}%`, "is-outlook"));
  }
}

const ADD = {
  warning: addAlert,
  watch: addAlert,
  storm: addStorm,
  path: addPath,
  report: addReport,
  rotation: addRotation,
  outlook: addArea,
  damage: addArea
};

export function openCard(map, latLng, item) {
  L.popup(getMapPopupOptions({ maxWidth: 320, className: "tornado-popup" }))
    .setLatLng(latLng)
    .setContent(cardHtml(item))
    .openOn(map);
}

/** Replaces what a layer shows. Returns how many items didn't fit. */
export function drawItems(map, group, items) {
  const b = map.getBounds().pad(0.15);
  const { shown, hidden } = pickShown(items, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  group.clearLayers();
  const open = (layer, item) => layer.on("click", (e) => openCard(map, e.latlng, item));
  // Weakest first, so the strongest end up on top
  for (const item of shown.reverse()) ADD[item.kind](item, group, open, map);
  return hidden;
}
