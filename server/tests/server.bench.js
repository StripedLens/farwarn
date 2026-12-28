// server/tests/server.bench.js
// Wall-clock microbenchmark for group silence & hierarchy helpers with prebuilt
// groupMap across 500 groups and 20 users. Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { validateGroupHierarchy } from "../src/engine/rollup.js";
import {
  getGeometryBoundingBox,
  haversineDistance,
  pointInGeometry,
  pointNearGeometry
} from "../src/engine/spatial.js";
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

test("Benchmark: Spatial pointNearGeometry vertex pre-filter + single NWS ray-cast achieves >=3.0x speedup with 0 parity mismatches", () => {
  const MILES_PER_DEG_LAT = 68.7;
  const MIN_COS = 0.01;

  function unoptimizedPointNearGeometry(lat, lon, geometry, bufferMiles, bbox) {
    if (pointInGeometry(lat, lon, geometry, bbox)) return true;
    const safeBuffer = bufferMiles > 0 ? Number(bufferMiles) : 0;
    if (safeBuffer <= 0) return false;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const latBuffer = safeBuffer / MILES_PER_DEG_LAT;
    for (const poly of polygons) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length; i++) {
          const ptLon = ring[i][0];
          const ptLat = ring[i][1];
          if (haversineDistance(lat, lon, ptLat, ptLon) <= safeBuffer) return true;
          if (i > 0) {
            const prevLon = ring[i - 1][0];
            const prevLat = ring[i - 1][1];
            const minSegLat = Math.min(prevLat, ptLat) - latBuffer;
            const maxSegLat = Math.max(prevLat, ptLat) + latBuffer;
            if (lat < minSegLat || lat > maxSegLat) continue;
            const clampedMinLat = Math.max(-90, minSegLat);
            const clampedMaxLat = Math.min(90, maxSegLat);
            const touchesPole = clampedMinLat <= -90 || clampedMaxLat >= 90;
            const maxAbsLat = Math.max(Math.abs(clampedMinLat), Math.abs(clampedMaxLat));
            const cosLat = Math.max(Math.cos((maxAbsLat * Math.PI) / 180), MIN_COS);
            const lonBuffer = latBuffer / cosLat;
            const segCrossesAntimeridian = Math.abs(ptLon - prevLon) > 180;
            const minSegLon = Math.min(prevLon, ptLon) - lonBuffer;
            const maxSegLon = Math.max(prevLon, ptLon) + lonBuffer;
            const skipLonFilter = touchesPole || segCrossesAntimeridian || minSegLon < -180 || maxSegLon > 180;
            if (skipLonFilter || (lon >= minSegLon && lon <= maxSegLon)) {
              const midLatRad = (((prevLat + ptLat) / 2) * Math.PI) / 180;
              const segCosLat = Math.max(Math.cos(midLatRad), MIN_COS);
              let segDLon = ptLon - prevLon;
              if (segDLon > 180) segDLon -= 360;
              else if (segDLon < -180) segDLon += 360;
              let pointDLon = lon - prevLon;
              if (pointDLon > 180) pointDLon -= 360;
              else if (pointDLon < -180) pointDLon += 360;
              const segDLat = ptLat - prevLat;
              const pointDLat = lat - prevLat;
              const scaledSegDLon = segDLon * segCosLat;
              const scaledPointDLon = pointDLon * segCosLat;
              const l2 = scaledSegDLon * scaledSegDLon + segDLat * segDLat;
              if (l2 > 0) {
                let t = (scaledPointDLon * scaledSegDLon + pointDLat * segDLat) / l2;
                t = Math.max(0, Math.min(1, t));
                const projLon = prevLon + t * segDLon;
                const projLat = prevLat + t * segDLat;
                if (haversineDistance(lat, lon, projLat, projLon) <= safeBuffer) return true;
              }
            }
          }
        }
      }
    }
    return false;
  }

  function buildStarPolygon(vertexCount) {
    const ring = [];
    for (let i = 0; i < vertexCount; i++) {
      const theta = (2 * Math.PI * i) / vertexCount;
      const r = 0.65 + 0.25 * Math.sin(5 * theta) + 0.1 * Math.cos(11 * theta);
      ring.push([-81.0 + r * Math.cos(theta), 34.0 + r * Math.sin(theta)]);
    }
    ring.push(ring[0]);
    return { type: "Polygon", coordinates: [ring] };
  }

  function buildFacilitiesInExpandedBbox(bbox, bufferMiles, count) {
    let seed = 0x12345678;
    const rand = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const latPad = bufferMiles / MILES_PER_DEG_LAT;
    const lonPad = latPad / Math.cos((34.0 * Math.PI) / 180);
    const minLat = bbox.minLat - latPad;
    const maxLat = bbox.maxLat + latPad;
    const minLon = bbox.minLon - lonPad;
    const maxLon = bbox.maxLon + lonPad;
    return Array.from({ length: count }, () => ({
      lat: minLat + rand() * (maxLat - minLat),
      lon: minLon + rand() * (maxLon - minLon)
    }));
  }

  const scenarios = [
    { vertices: 500, bufferMiles: 5, iterations: 40 },
    { vertices: 1500, bufferMiles: 5, iterations: 20 },
    { vertices: 1500, bufferMiles: 15, iterations: 20 }
  ];

  for (const { vertices, bufferMiles, iterations } of scenarios) {
    const poly = buildStarPolygon(vertices);
    const bbox = getGeometryBoundingBox(poly);
    const facilities = buildFacilitiesInExpandedBbox(bbox, bufferMiles, 200);

    // 1. Exact parity check
    let mismatches = 0;
    for (const f of facilities) {
      const baselineMatch =
        pointInGeometry(f.lat, f.lon, poly, bbox) ||
        unoptimizedPointNearGeometry(f.lat, f.lon, poly, bufferMiles, bbox);
      const optimizedMatch = pointNearGeometry(f.lat, f.lon, poly, bufferMiles, bbox);
      if (baselineMatch !== optimizedMatch) mismatches++;
    }
    assert.equal(mismatches, 0, `Expected 0 parity mismatches for ${vertices}v @ ${bufferMiles}mi, got ${mismatches}`);

    // Warmup JIT for both paths
    for (let w = 0; w < 3; w++) {
      for (const f of facilities) {
        pointInGeometry(f.lat, f.lon, poly, bbox) ||
          unoptimizedPointNearGeometry(f.lat, f.lon, poly, bufferMiles, bbox);
        pointNearGeometry(f.lat, f.lon, poly, bufferMiles, bbox);
      }
    }

    // 2. Measure baseline (pre-optimization vertex loop + duplicate NWS pointInGeometry)
    let baselineHits = 0;
    const t0 = performance.now();
    for (let iter = 0; iter < iterations; iter++) {
      for (const f of facilities) {
        if (
          pointInGeometry(f.lat, f.lon, poly, bbox) ||
          unoptimizedPointNearGeometry(f.lat, f.lon, poly, bufferMiles, bbox)
        ) {
          baselineHits++;
        }
      }
    }
    const baselineMs = performance.now() - t0;

    // 3. Measure optimized (vertex bounding pre-filter + single-pass pointNearGeometry)
    let optimizedHits = 0;
    const t1 = performance.now();
    for (let iter = 0; iter < iterations; iter++) {
      for (const f of facilities) {
        if (pointNearGeometry(f.lat, f.lon, poly, bufferMiles, bbox)) {
          optimizedHits++;
        }
      }
    }
    const optimizedMs = performance.now() - t1;

    assert.equal(optimizedHits, baselineHits, "Hit counts must match between baseline and optimized");
    const speedup = baselineMs / optimizedMs;
    console.log(
      `[Spatial Benchmark ${vertices}v @ ${bufferMiles}mi x 200 facilities x ${iterations} iters] baseline=${baselineMs.toFixed(2)}ms, optimized=${optimizedMs.toFixed(2)}ms, speedup=${speedup.toFixed(2)}x, mismatches=${mismatches}`
    );
    assert.ok(
      speedup >= 3.0,
      `Expected >=3.0x speedup for ${vertices}v @ ${bufferMiles}mi, got ${speedup.toFixed(2)}x (${baselineMs.toFixed(2)}ms vs ${optimizedMs.toFixed(2)}ms)`
    );
  }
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
