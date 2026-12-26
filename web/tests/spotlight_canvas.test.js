// web/tests/spotlight_canvas.test.js
// Unit tests for SpotlightCanvasLayer reuse, guarded canvas resizing, viewport/world-copy culling,
// batched destination-out cutouts, rAF slider coalescing, visual equivalence, and lifecycle cleanup.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installSpotlightTestGlobals, generateFacilities } from "./spotlight_canvas.helpers.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const harness = installSpotlightTestGlobals();

const { state } = await import("../src/core/state.js");
const { SpotlightCanvasLayer, renderSpotlightMask, setSpotlightOpacity, setFacilityRadius, toggleSpotlightMask } =
  await import("../src/map/map.js");

function setupSpotlightTest({
  width = 1280,
  height = 720,
  zoom = 7,
  centerLat = 39.0,
  centerLon = -95.0,
  spanLat = 10.0,
  spanLon = 18.0,
  facilities = generateFacilities(500, 25),
  radiusMiles = 10.0,
  opacity = 0.65,
  enabled = true
} = {}) {
  harness.flushAnimationFrames();
  harness.domElements.clear();
  const map = harness.createMockMap({ width, height, zoom, centerLat, centerLon, spanLat, spanLon });
  state.mapInstance = map;
  state.layerGroups.facilitySpotlight = globalThis.L.layerGroup();
  state.currentFacilities = facilities;
  state.facilityRadiusMiles = radiusMiles;
  state.spotlightOpacity = opacity;
  state.spotlightMaskEnabled = enabled;
  state.currentAlerts = [];

  if (enabled) {
    toggleSpotlightMask(true);
  }
  harness.flushAnimationFrames();
  const layer = state.layerGroups.facilitySpotlight.getLayers()[0] || null;
  return { map, layer };
}

test("Panning 60 frames at constant viewport size performs 0 canvas resizes, <=50 projections/frame, and 1 batched fill/frame", () => {
  const { map, layer } = setupSpotlightTest();
  assert.ok(layer instanceof SpotlightCanvasLayer);
  assert.equal(layer._canvas.width, 1280);
  assert.equal(layer._canvas.height, 720);

  harness.resetMetrics();
  for (let i = 0; i < 60; i++) {
    map.setCenter(39.0 + (i % 5) * 0.05, -95.0 + (i % 5) * 0.05);
    map.fire("move");
  }

  assert.equal(harness.metrics.widthWrites, 0);
  assert.equal(harness.metrics.heightWrites, 0);
  assert.equal(harness.metrics.destinationOutFillCalls, 60);
  assert.ok(harness.metrics.projections <= 60 * 50, `Expected <= 3000 projections, got ${harness.metrics.projections}`);
  assert.equal(harness.metrics.arcCalls, 60 * 25);
  assert.equal(harness.metrics.moveToCalls, 60 * 25);

  // Viewport dimension change triggers exactly 1 width and 1 height write
  map.setSize(1440, 900);
  map.fire("resize");
  assert.equal(harness.metrics.widthWrites, 1);
  assert.equal(harness.metrics.heightWrites, 1);
  assert.equal(layer._canvas.width, 1440);
  assert.equal(layer._canvas.height, 900);
});

test("Off-screen facilities perform 0 projections and 0 arc calls while edge-overlapping facilities are preserved", () => {
  // Viewport: lat [34, 44], lon [-104, -86]
  const facilities = [
    // Clearly off-screen (far south/east)
    { id: "off-1", lat: 10.0, lon: 20.0, isSilenced: false },
    { id: "off-2", lat: -25.0, lon: -60.0, isSilenced: false },
    // Just outside north edge (44.0) by 0.1 deg (~6.9 mi), inside 10 mi radius -> MUST be included
    { id: "edge-in", lat: 44.1, lon: -95.0, isSilenced: false }
  ];

  const { map, layer } = setupSpotlightTest({ facilities, radiusMiles: 10.0 });
  const ctx = layer._canvas._ctx;
  ctx._drawLog.length = 0;
  harness.resetMetrics();

  map.fire("move");

  assert.equal(
    harness.metrics.projections,
    2,
    "Only the 1 edge-overlapping facility should be projected (center + north)"
  );
  assert.equal(harness.metrics.arcCalls, 1);
  assert.equal(harness.metrics.moveToCalls, 1);
  assert.equal(harness.metrics.destinationOutFillCalls, 1);

  // When all facilities are off-screen, 0 projections, 0 arcs, 0 destination-out fills
  state.currentFacilities = [
    { id: "off-1", lat: 10.0, lon: 20.0, isSilenced: false },
    { id: "off-2", lat: -25.0, lon: -60.0, isSilenced: false }
  ];
  harness.resetMetrics();
  map.fire("move");
  assert.equal(harness.metrics.projections, 0);
  assert.equal(harness.metrics.arcCalls, 0);
  assert.equal(harness.metrics.destinationOutFillCalls, 0);
});

test("Batched cutouts emit moveTo before each arc inside one beginPath and one fill call", () => {
  const facilities = [
    { id: "f1", lat: 38.0, lon: -96.0, isSilenced: false },
    { id: "f2", lat: 40.0, lon: -94.0, isSilenced: false },
    { id: "f3", lat: 39.0, lon: -95.0, isSilenced: true } // silenced -> skipped
  ];

  const { map, layer } = setupSpotlightTest({ facilities, radiusMiles: 12.0 });
  const ctx = layer._canvas._ctx;
  ctx._drawLog.length = 0;
  harness.resetMetrics();

  map.fire("move");

  assert.equal(harness.metrics.beginPathCalls, 1);
  assert.equal(harness.metrics.destinationOutFillCalls, 1);
  assert.equal(harness.metrics.arcCalls, 2);
  assert.equal(harness.metrics.moveToCalls, 2);

  // Verify exact draw sequence: moveTo(x + r, y) immediately precedes arc(x, y, r, 0, 2*PI)
  const pathOps = ctx._drawLog.filter(
    (e) => e.op === "beginPath" || e.op === "moveTo" || e.op === "arc" || e.op === "fill"
  );
  assert.equal(pathOps[0].op, "beginPath");
  assert.equal(pathOps[0].composite, "destination-out");
  for (let i = 1; i < pathOps.length - 1; i += 2) {
    const move = pathOps[i];
    const arc = pathOps[i + 1];
    assert.equal(move.op, "moveTo");
    assert.equal(arc.op, "arc");
    assert.ok(Math.abs(move.x - (arc.x + arc.r)) < 1e-9);
    assert.ok(Math.abs(move.y - arc.y) < 1e-9);
    assert.equal(arc.start, 0);
    assert.equal(arc.end, Math.PI * 2);
  }
  assert.equal(pathOps[pathOps.length - 1].op, "fill");
  assert.equal(pathOps[pathOps.length - 1].composite, "destination-out");
});

test("Dateline wrapping renders facilities across -360, 0, and +360 world copies without clipping", () => {
  const antimeridianFacilities = [
    { id: "west-of-dl", lat: 18.0, lon: 179.5, isSilenced: false },
    { id: "east-of-dl", lat: 18.0, lon: -179.5, isSilenced: false }
  ];

  // Viewport panned east across +180: lon [170, 190]
  const { map, layer } = setupSpotlightTest({
    centerLat: 18.0,
    centerLon: 180.0,
    spanLat: 10.0,
    spanLon: 20.0,
    facilities: antimeridianFacilities,
    radiusMiles: 10.0
  });
  const ctx = layer._canvas._ctx;
  ctx._drawLog.length = 0;
  harness.resetMetrics();

  map.fire("move");
  assert.equal(harness.metrics.arcCalls, 2, "Both 179.5 (off=0) and -179.5 (off=+360 -> 180.5) should render");
  assert.equal(harness.metrics.projections, 4);

  // Viewport panned west across -180: lon [-190, -170]
  map.setCenter(18.0, -180.0);
  harness.resetMetrics();
  map.fire("move");
  assert.equal(harness.metrics.arcCalls, 2, "Both -179.5 (off=0) and 179.5 (off=-360 -> -180.5) should render");
  assert.equal(harness.metrics.projections, 4);

  // Wide zoomed-out viewport covering multiple world copies: lon [-220, 220]
  map.setCenter(18.0, 0.0);
  map.setViewSpan(40.0, 440.0);
  harness.resetMetrics();
  map.fire("move");
  // 179.5 is visible at off=0 (179.5) and off=-360 (-180.5) -> 2 copies
  // -179.5 is visible at off=0 (-179.5) and off=+360 (180.5) -> 2 copies
  assert.equal(harness.metrics.arcCalls, 4, "Multi-world viewport should render both wrapped copies per facility");
});

test("Visual equivalence: mask color, zoom opacity scaling, zoom<4 threshold, and minimum 2px cutout radius", () => {
  const facilities = [{ id: "f1", lat: 39.0, lon: -95.0, isSilenced: false }];
  const { map, layer } = setupSpotlightTest({
    zoom: 7,
    facilities,
    radiusMiles: 0.5,
    opacity: 0.8
  });
  const ctx = layer._canvas._ctx;

  // Zoom 7 -> zoomScale = 1.0 -> maskOpacity = 0.8
  ctx._drawLog.length = 0;
  map.fire("move");
  let fillRect = ctx._drawLog.find((e) => e.op === "fillRect");
  assert.equal(fillRect.fillStyle, "rgba(5, 8, 17, 0.8)");

  // Minimum 2px radius check when spanLat is large (zoom 5)
  map.setZoom(5);
  map.setViewSpan(60.0, 100.0);
  ctx._drawLog.length = 0;
  map.fire("zoom");
  fillRect = ctx._drawLog.find((e) => e.op === "fillRect");
  assert.equal(fillRect.fillStyle, `rgba(5, 8, 17, ${0.8 * 0.6})`);
  const arc = ctx._drawLog.find((e) => e.op === "arc");
  assert.equal(arc.r, 2, "Radius must clamp to minimum 2px");

  // Zoom < 4 clears canvas and draws no mask
  map.setZoom(3);
  ctx._drawLog.length = 0;
  map.fire("zoom");
  assert.equal(
    ctx._drawLog.some((e) => e.op === "clearRect"),
    true
  );
  assert.equal(
    ctx._drawLog.some((e) => e.op === "fillRect"),
    false
  );

  // Zooming back to 4 redraws immediately via zoom listener without needing zoomend teardown
  map.setZoom(4);
  ctx._drawLog.length = 0;
  map.fire("zoom");
  assert.equal(
    ctx._drawLog.some((e) => e.op === "fillRect"),
    true
  );
  assert.equal(
    ctx._drawLog.some((e) => e.op === "arc"),
    true
  );
});

test("Dragging opacity and radius sliders 20 ticks creates 0 canvases, attaches 0 listeners, and coalesces via rAF", () => {
  const { layer } = setupSpotlightTest();
  const ctx = layer._canvas._ctx;
  let hazardPolygonCalls = 0;
  globalThis.window.renderHazardPolygons = () => {
    hazardPolygonCalls += 1;
  };

  // 20 rapid opacity ticks
  harness.resetMetrics();
  ctx._drawLog.length = 0;
  for (let i = 0; i < 20; i++) {
    setSpotlightOpacity(15 + i * 4);
  }
  assert.equal(harness.metrics.canvasCreations, 0);
  assert.equal(harness.metrics.canvasRemovals, 0);
  assert.equal(harness.metrics.listenerAdds, 0);
  assert.equal(harness.metrics.listenerRemoves, 0);
  assert.equal(harness.metrics.rafSchedules, 1, "20 rapid ticks should coalesce into 1 rAF schedule");
  assert.equal(harness.pendingAnimationFrameCount(), 1);
  assert.equal(ctx._drawLog.length, 0, "Redraw should wait until animation frame fires");

  const flushed = harness.flushAnimationFrames();
  assert.equal(flushed, 1);
  const fillRect = ctx._drawLog.find((e) => e.op === "fillRect");
  assert.equal(fillRect.fillStyle, "rgba(5, 8, 17, 0.91)");

  // 20 rapid radius ticks
  harness.resetMetrics();
  ctx._drawLog.length = 0;
  for (let i = 0; i < 20; i++) {
    setFacilityRadius(1.0 + i * 0.5);
  }
  assert.equal(harness.metrics.canvasCreations, 0);
  assert.equal(harness.metrics.canvasRemovals, 0);
  assert.equal(harness.metrics.listenerAdds, 0);
  assert.equal(harness.metrics.listenerRemoves, 0);
  assert.equal(harness.metrics.rafSchedules, 1);
  assert.equal(hazardPolygonCalls, 0, "Hazard polygon updates should wait for the animation frame");

  assert.equal(harness.flushAnimationFrames(), 1);
  assert.equal(hazardPolygonCalls, 1, "Rapid radius ticks coalesce into one hazard polygon update");
  assert.equal(state.facilityRadiusMiles, 10.5);
});

test("Toggling spotlight, repeated renderSpotlightMask calls, and onRemove do not leak listeners or pending rAFs", () => {
  const { map, layer } = setupSpotlightTest();
  const initialCanvas = layer._canvas;
  assert.equal(map.listenerCount(), 3);

  // Repeated renderSpotlightMask calls (e.g. from loadFacilitiesOnMap) reuse the exact same layer & canvas
  harness.resetMetrics();
  renderSpotlightMask();
  renderSpotlightMask();
  assert.equal(state.layerGroups.facilitySpotlight.getLayers().length, 1);
  assert.strictEqual(state.layerGroups.facilitySpotlight.getLayers()[0], layer);
  assert.strictEqual(layer._canvas, initialCanvas);
  assert.equal(harness.metrics.canvasCreations, 0);
  assert.equal(harness.metrics.listenerAdds, 0);

  // Queue a coalesced slider redraw, then immediately toggle spotlight OFF before rAF fires
  setSpotlightOpacity(50);
  assert.equal(harness.pendingAnimationFrameCount(), 1);

  toggleSpotlightMask(false);
  assert.equal(harness.pendingAnimationFrameCount(), 0, "onRemove must cancel pending rAF");
  assert.equal(map.listenerCount(), 0, "All map listeners must be detached on remove");

  // Toggle spotlight back ON: reuses existing persistent layer and canvas without creating a duplicate
  harness.resetMetrics();
  toggleSpotlightMask(true);
  assert.equal(state.layerGroups.facilitySpotlight.getLayers().length, 1);
  assert.strictEqual(state.layerGroups.facilitySpotlight.getLayers()[0], layer);
  assert.strictEqual(layer._canvas, initialCanvas);
  assert.equal(harness.metrics.canvasCreations, 0);
  assert.equal(map.listenerCount(), 3);
});

test("zoomend listener in web/src/map/map.js does not tear down or call renderSpotlightMask", () => {
  const mapSource = fs.readFileSync(path.resolve(__dirname, "../src/map/map.js"), "utf8");
  const zoomEndMatch = mapSource.match(/map\.on\("zoomend",\s*\(\)\s*=>\s*\{[\s\S]*?\}\);/);
  assert.ok(zoomEndMatch, "Expected map.on('zoomend', ...) handler in web/src/map/map.js");
  assert.equal(
    zoomEndMatch[0].includes("renderSpotlightMask"),
    false,
    "zoomend handler must not call renderSpotlightMask"
  );
});
