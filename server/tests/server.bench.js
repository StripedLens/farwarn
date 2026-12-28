// server/tests/server.bench.js
// Wall-clock microbenchmark for group silence & hierarchy helpers with prebuilt
// groupMap across 500 groups and 20 users. Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { validateGroupHierarchy } from "../src/engine/rollup.js";
import { getVisibleFacilitiesForUser } from "../src/users.js";
import { buildGroupHierarchyScaleFixture } from "./group_hierarchy.helpers.js";

test("Benchmark: Group Silence & Hierarchy Helpers linear scaling with prebuilt groupMap across 500 groups and 20 users", () => {
  const { groups, facilities, users } = buildGroupHierarchyScaleFixture();
  const sharedGroupMap = new Map(groups.map((g) => [g.id, g]));

  // 1. Multi-user cron-style loop with prebuilt groupMap
  const t0 = performance.now();
  for (const user of users) {
    const vis = getVisibleFacilitiesForUser(user, facilities, groups, {
      excludeSilenced: true,
      groupMap: sharedGroupMap
    });
    assert.ok(Array.isArray(vis));
  }
  const cronElapsedMs = performance.now() - t0;
  assert.ok(cronElapsedMs < 50, `Expected linear multi-user sweep (<50ms), got ${cronElapsedMs.toFixed(2)}ms`);

  // 2. Bulk validateGroupHierarchy loop with prebuilt groupMap
  const t1 = performance.now();
  for (const g of groups) {
    assert.equal(validateGroupHierarchy(groups, g.id, g.parentId, sharedGroupMap), true);
  }
  const validateElapsedMs = performance.now() - t1;
  assert.ok(
    validateElapsedMs < 50,
    `Expected linear bulk hierarchy validation (<50ms), got ${validateElapsedMs.toFixed(2)}ms`
  );

  console.log(
    `[Server Group Hierarchy Benchmark 500G/20U] cronSweep=${cronElapsedMs.toFixed(2)}ms, bulkValidate=${validateElapsedMs.toFixed(2)}ms`
  );
});

test("Benchmark: Pre-encoded UTF-8 Uint8Array responses outperform UTF-16 strings and 100-alert JSON compresses >40x", async () => {
  const ring = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 31) * Math.PI * 2;
    return [-97.5 + Math.cos(a) * 0.2, 35.4 + Math.sin(a) * 0.2];
  });
  ring[ring.length - 1] = ring[0];
  const payloadStr = JSON.stringify({
    alerts: Array.from({ length: 100 }, (_, i) => ({
      id: `bench-alert-${i}`,
      event: "Tornado Warning",
      severity: "Extreme",
      headline: `Tornado Warning #${i} issued for Central Oklahoma County`,
      description:
        "A confirmed large and extremely dangerous tornado was located moving northeast at 35 mph. Take cover now.",
      instruction: "Move to an interior room on the lowest floor of a sturdy building.",
      affectedFacilityIds: [`fac-${i % 10}`],
      geometry: { type: "Polygon", coordinates: [ring] }
    }))
  });
  const payloadBytes = new TextEncoder().encode(payloadStr);

  const iterations = 100;
  const tStr = performance.now();
  for (let i = 0; i < iterations; i++) {
    await new Response(payloadStr).arrayBuffer();
  }
  const strMs = (performance.now() - tStr) / iterations;

  const tBytes = performance.now();
  for (let i = 0; i < iterations; i++) {
    await new Response(payloadBytes).arrayBuffer();
  }
  const bytesMs = (performance.now() - tBytes) / iterations;

  const gzipBytes = zlib.gzipSync(payloadBytes).byteLength;
  const brBytes = zlib.brotliCompressSync(payloadBytes, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
  }).byteLength;
  const gzipRatio = payloadBytes.byteLength / gzipBytes;
  const brRatio = payloadBytes.byteLength / brBytes;

  assert.ok(
    bytesMs < strMs,
    `Expected Uint8Array response (${bytesMs.toFixed(3)}ms) to beat string (${strMs.toFixed(3)}ms)`
  );
  assert.ok(gzipRatio > 40, `Expected >40x gzip reduction, got ${gzipRatio.toFixed(1)}x`);
  assert.ok(brRatio > 40, `Expected >40x br reduction, got ${brRatio.toFixed(1)}x`);

  console.log(
    `[Alerts UTF-8 & Compression Benchmark 100A] str=${strMs.toFixed(3)}ms, bytes=${bytesMs.toFixed(3)}ms (${(strMs / bytesMs).toFixed(2)}x faster), raw=${payloadBytes.byteLength}B, gzip=${gzipBytes}B (${gzipRatio.toFixed(1)}x), br=${brBytes}B (${brRatio.toFixed(1)}x)`
  );
});
