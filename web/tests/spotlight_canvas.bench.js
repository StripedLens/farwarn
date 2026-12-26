// web/tests/spotlight_canvas.bench.js
// Operation-count and wall-clock benchmark for SpotlightCanvasLayer pan frames and slider drags.
// Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import { installSpotlightTestGlobals, generateFacilities } from "./spotlight_canvas.helpers.js";

const harness = installSpotlightTestGlobals();

const { state } = await import("../src/core/state.js");
const { renderSpotlightMask, setSpotlightOpacity, toggleSpotlightMask } = await import("../src/map/map.js");

test("Benchmark: 60 constant-size pan frames with 500 facilities (25 visible) and 20 slider ticks", () => {
  const map = harness.createMockMap({
    width: 1280,
    height: 720,
    zoom: 7,
    centerLat: 39.0,
    centerLon: -95.0,
    spanLat: 10.0,
    spanLon: 18.0
  });

  state.mapInstance = map;
  state.layerGroups.facilitySpotlight = globalThis.L.layerGroup();
  state.currentFacilities = generateFacilities(500, 25);
  state.facilityRadiusMiles = 10.0;
  state.spotlightOpacity = 0.65;
  state.spotlightMaskEnabled = true;

  toggleSpotlightMask(true);
  harness.flushAnimationFrames();

  // --- Phase 1: 60 constant-size pan frames ---
  harness.resetMetrics();
  const panFrames = 60;
  const panStart = performance.now();
  for (let i = 0; i < panFrames; i++) {
    map.setCenter(39.0 + (i % 5) * 0.05, -95.0 + (i % 5) * 0.05);
    map.fire("move");
  }
  const panMs = performance.now() - panStart;
  const panWidthWrites = harness.metrics.widthWrites;
  const panHeightWrites = harness.metrics.heightWrites;
  const panProjectionsPerFrame = harness.metrics.projections / panFrames;
  const panFillsPerFrame = harness.metrics.destinationOutFillCalls / panFrames;

  console.log(
    `# [Benchmark spotlight 60 pan frames, N=500 (25 visible)] widthWrites=${panWidthWrites}, heightWrites=${panHeightWrites}, projections/frame=${panProjectionsPerFrame}, destinationOutFills/frame=${panFillsPerFrame}, totalMs=${panMs.toFixed(3)}ms`
  );

  // --- Phase 2: 20 rapid opacity slider ticks ---
  harness.resetMetrics();
  const sliderTicks = 20;
  const sliderStart = performance.now();
  for (let i = 0; i < sliderTicks; i++) {
    setSpotlightOpacity(20 + i * 3);
  }
  const flushedFrames = harness.flushAnimationFrames();
  const sliderMs = performance.now() - sliderStart;

  console.log(
    `# [Benchmark spotlight 20 slider ticks] canvasCreations=${harness.metrics.canvasCreations}, canvasRemovals=${harness.metrics.canvasRemovals}, listenerAdds=${harness.metrics.listenerAdds}, listenerRemoves=${harness.metrics.listenerRemoves}, flushedFrames=${flushedFrames}, totalMs=${sliderMs.toFixed(3)}ms`
  );

  assert.equal(panWidthWrites, 0, `Expected 0 canvas width writes across 60 pan frames, got ${panWidthWrites}`);
  assert.equal(panHeightWrites, 0, `Expected 0 canvas height writes across 60 pan frames, got ${panHeightWrites}`);
  assert.ok(
    panProjectionsPerFrame <= 50,
    `Expected <= 50 projections/frame for 25 visible facilities, got ${panProjectionsPerFrame}`
  );
  assert.ok(panFillsPerFrame <= 1, `Expected <= 1 destination-out fill/frame, got ${panFillsPerFrame}`);
  assert.equal(harness.metrics.canvasCreations, 0, "Expected 0 canvas creations across 20 slider ticks");
  assert.equal(harness.metrics.canvasRemovals, 0, "Expected 0 canvas removals across 20 slider ticks");
  assert.equal(harness.metrics.listenerAdds, 0, "Expected 0 listener attaches across 20 slider ticks");
  assert.equal(harness.metrics.listenerRemoves, 0, "Expected 0 listener detaches across 20 slider ticks");

  // Silence unused import warning if renderSpotlightMask is referenced in future checks
  assert.equal(typeof renderSpotlightMask, "function");
});
