// web/tests/flights_filter_cache.bench.js
// Wall-clock microbenchmark for memoized flight filtering in web/src/radar/flights.js.
// Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import { installFlightsTestGlobals, resetFlightStateFor, generateFleet } from "./flights_filter_cache.helpers.js";

installFlightsTestGlobals();

const { state } = await import("../src/core/state.js");
const { getFilteredFlights } = await import("../src/radar/flights.js");

const fState = state.flights;

test("Benchmark: memoized getFilteredFlights achieves near-zero steady-state per-frame cost at 500, 1,500, and 3,000 aircraft", () => {
  for (const n of [500, 1500, 3000]) {
    resetFlightStateFor(state, generateFleet(n));
    fState.searchChips = [
      { id: "w1", field: "any", value: "DAL*" },
      { id: "w2", field: "any", value: "*73?" }
    ];
    fState.matchMode = "or";

    // Cold cache miss (populates memoized filter + compiled regexes)
    const missStart = performance.now();
    const firstResult = getFilteredFlights();
    const missMs = performance.now() - missStart;

    // 300 steady-state frames (10 seconds at 30 FPS)
    const frames = 300;
    const hitStart = performance.now();
    for (let f = 0; f < frames; f++) {
      const res = getFilteredFlights();
      assert.strictEqual(res, firstResult);
    }
    const avgHitMs = (performance.now() - hitStart) / frames;

    console.log(
      `# [Benchmark flights N=${n} (2 wildcard chips)] cold_miss=${missMs.toFixed(3)}ms, steady_hit=${avgHitMs.toFixed(5)}ms/frame, matches=${firstResult.length}`
    );
    assert.ok(
      avgHitMs < 0.25,
      `Expected near-zero steady-state hit cost for N=${n}, got ${avgHitMs.toFixed(4)}ms/frame`
    );
  }
});
