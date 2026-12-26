// web/tests/incremental_render.bench.js
// Wall-clock microbenchmarks for O(F + A) grid clustering and O(A) alert
// payload fingerprinting. Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import {
  installMinimalIncrementalRenderGlobals,
  generateFacilityAlertDataset,
  runBaselineFacilityClustering,
  runOptimizedFacilityClustering,
  makeBenchAlerts,
  legacyAlertsFingerprint
} from "./incremental_render.helpers.js";

installMinimalIncrementalRenderGlobals();

const { computeAlertsFingerprint } = await import("../src/alerts/alerts.js");
const { buildFacilityAlertsIndex, clusterFacilityItems } = await import("../src/map/facilities.js");

test("Benchmark: 500 facilities and 200 alerts scales linearly O(F + A) and outperforms O(F*A + F^2) baseline", () => {
  const clusterPx = 24;
  const ds500 = generateFacilityAlertDataset(500, 200);
  const ds1000 = generateFacilityAlertDataset(1000, 400);
  const optimizedDeps = { buildFacilityAlertsIndex, clusterFacilityItems };

  // Warmup JIT
  for (let i = 0; i < 5; i++) {
    runBaselineFacilityClustering(ds500.facilities, ds500.alerts, clusterPx);
    runOptimizedFacilityClustering(ds500.facilities, ds500.alerts, clusterPx, optimizedDeps);
  }

  const iterations = 40;

  const t0 = performance.now();
  let baseClusters500;
  for (let i = 0; i < iterations; i++) {
    baseClusters500 = runBaselineFacilityClustering(ds500.facilities, ds500.alerts, clusterPx);
  }
  const baseline500Ms = (performance.now() - t0) / iterations;

  const t1 = performance.now();
  let optClusters500;
  for (let i = 0; i < iterations; i++) {
    optClusters500 = runOptimizedFacilityClustering(ds500.facilities, ds500.alerts, clusterPx, optimizedDeps);
  }
  const opt500Ms = (performance.now() - t1) / iterations;

  const t2 = performance.now();
  for (let i = 0; i < iterations; i++) {
    runOptimizedFacilityClustering(ds1000.facilities, ds1000.alerts, clusterPx, optimizedDeps);
  }
  const opt1000Ms = (performance.now() - t2) / iterations;

  const speedup = baseline500Ms / Math.max(opt500Ms, 0.001);
  const scalingRatio = opt1000Ms / Math.max(opt500Ms, 0.001);

  console.log(
    `[Benchmark 500F/200A] baseline=${baseline500Ms.toFixed(3)}ms, optimized=${opt500Ms.toFixed(3)}ms (${speedup.toFixed(1)}x faster), 1000F/400A=${opt1000Ms.toFixed(3)}ms (2x input scaling ratio=${scalingRatio.toFixed(2)}x)`
  );

  // Verify every facility is accounted for in clusters
  const totalClusteredFacs = optClusters500.reduce((sum, c) => sum + c.items.length, 0);
  assert.equal(totalClusteredFacs, 500, "all 500 facilities must be accounted for");
  assert.ok(baseClusters500.length > 0 && optClusters500.length > 0);

  // Optimized must be significantly faster than O(F*A + F^2) baseline
  assert.ok(
    opt500Ms < baseline500Ms,
    `optimized (${opt500Ms.toFixed(3)}ms) should be faster than baseline (${baseline500Ms.toFixed(3)}ms)`
  );
  // Doubling F and A should scale roughly linearly (< 3.2x, whereas quadratic would be ~4x)
  assert.ok(scalingRatio < 3.2, `expected linear scaling (< 3.2x for 2x input), got ${scalingRatio.toFixed(2)}x`);
});

test("Benchmark: computeAlertsFingerprint scales O(A) independent of vertex count (32, 64, 128 vertices) at 200 alerts", () => {
  function measureMedian(fn, alerts, runs = 25) {
    for (let i = 0; i < 5; i++) fn(alerts);
    const times = [];
    let fp = "";
    for (let i = 0; i < runs; i++) {
      const t0 = performance.now();
      fp = fn(alerts);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    return {
      medianMs: times[Math.floor(times.length * 0.5)],
      bytes: Buffer.byteLength(fp, "utf8")
    };
  }

  const alerts32 = makeBenchAlerts(200, 32);
  const alerts64 = makeBenchAlerts(200, 64);
  const alerts128 = makeBenchAlerts(200, 128);

  const legacy128 = measureMedian(legacyAlertsFingerprint, alerts128, 15);
  const opt32 = measureMedian(computeAlertsFingerprint, alerts32, 25);
  const opt64 = measureMedian(computeAlertsFingerprint, alerts64, 25);
  const opt128 = measureMedian(computeAlertsFingerprint, alerts128, 25);

  console.log(
    `[Fingerprint Benchmark 200A] legacy128=${legacy128.medianMs.toFixed(3)}ms (${(legacy128.bytes / 1024).toFixed(1)}KB) | ` +
      `opt32=${opt32.medianMs.toFixed(3)}ms, opt64=${opt64.medianMs.toFixed(3)}ms, opt128=${opt128.medianMs.toFixed(3)}ms (${(opt128.bytes / 1024).toFixed(1)}KB)`
  );

  // O(1) geometry summary must keep fingerprint size nearly constant across 4x vertex growth
  assert.ok(
    opt128.bytes < legacy128.bytes * 0.25,
    `expected >4x smaller fingerprint, got ${opt128.bytes} vs ${legacy128.bytes}`
  );
  assert.ok(
    Math.abs(opt128.bytes - opt32.bytes) / opt32.bytes < 0.05,
    "fingerprint size should stay constant across 32..128 vertices"
  );

  // O(A) runtime must be substantially faster than O(A*V) legacy baseline and sub-millisecond on 200x128
  assert.ok(
    opt128.medianMs < legacy128.medianMs * 0.35,
    `expected >=3x speedup over legacy (${opt128.medianMs.toFixed(3)}ms vs ${legacy128.medianMs.toFixed(3)}ms)`
  );
  assert.ok(opt128.medianMs < 1.0, `expected sub-millisecond median at 200x128, got ${opt128.medianMs.toFixed(3)}ms`);
});
