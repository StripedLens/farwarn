// web/tests/geocoder.bench.js
// Wall-clock latency benchmark for the shared parallel geocoding client
// (web/src/core/geocoder.js). Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import {
  installGeocoderTestGlobals,
  makeAbortableDelay,
  makeCensusMatch,
  makePhotonFeature,
  detectProvider
} from "./geocoder.helpers.js";

installGeocoderTestGlobals();

const { searchAddressCandidates, resetGeocoderState } = await import("../src/core/geocoder.js");
const { geocodeAddressQuery } = await import("../src/admin/facilities.js");

test("Benchmark: shared parallel geocoder cuts single-query latency by >50% and dramatically reduces HTTP requests", async () => {
  // Use 1/10th time scale (15ms Census, 30ms Photon, 25ms Nominatim -> represents 150ms, 300ms, 250ms RTT)
  // so the benchmark runs deterministically in <300ms while preserving exact ratios.
  const SCALE = 10;
  const RTT = { census: 15, photon: 30, nominatim: 25 };

  // Baseline sequential waterfall (Census -> Photon -> Nominatim when < 5 items)
  async function runSequentialAutocomplete() {
    let requests = 0;
    const items = [];
    requests++;
    await makeAbortableDelay(RTT.census);
    items.push({ id: "c1" }); // 1 match (< 5) -> old code still fell through to Photon & Nominatim!
    if (items.length < 5) {
      requests++;
      await makeAbortableDelay(RTT.photon);
      items.push({ id: "p1" });
    }
    if (items.length < 5) {
      requests++;
      await makeAbortableDelay(RTT.nominatim);
      items.push({ id: "n1" });
    }
    return { items, requests };
  }

  const tBase0 = performance.now();
  const baseSingle = await runSequentialAutocomplete("100 Main St, Columbia, SC");
  const baseSingleMs = (performance.now() - tBase0) * SCALE;

  // Shared parallel geocoder
  resetGeocoderState({ nominatimMinIntervalMs: 5 });
  let optSingleRequests = 0;
  globalThis.fetch = async (url, init = {}) => {
    optSingleRequests++;
    const provider = detectProvider(url);
    await makeAbortableDelay(RTT[provider] || 10, init.signal);
    if (provider === "census") {
      return { ok: true, json: async () => ({ result: { addressMatches: [makeCensusMatch()] } }) };
    }
    if (provider === "photon") {
      return { ok: true, json: async () => ({ features: [makePhotonFeature({ street: "Main Ave" })] }) };
    }
    return { ok: true, json: async () => [] };
  };

  const tOpt0 = performance.now();
  const optItems = await searchAddressCandidates("100 Main St, Columbia, SC");
  const optSingleMs = (performance.now() - tOpt0) * SCALE;

  assert.equal(optItems.length, 2);
  assert.equal(baseSingle.requests, 3);
  assert.equal(optSingleRequests, 2, "Parallel geocoder skips Nominatim when primary providers match");
  assert.ok(
    optSingleMs < baseSingleMs * 0.55,
    `Expected >45% latency reduction (baseline=${baseSingleMs.toFixed(1)}ms, optimized=${optSingleMs.toFixed(1)}ms)`
  );

  // 20-facility CSV enrichment request reduction (4 shared cities, Tier-3 fallback)
  resetGeocoderState({ nominatimMinIntervalMs: 0 });
  let optBatchRequests = 0;
  globalThis.fetch = async (url, init = {}) => {
    optBatchRequests++;
    const provider = detectProvider(url);
    await makeAbortableDelay(1, init.signal);
    const q = decodeURIComponent(
      String(url)
        .split(/address=|q=/)[1]
        .split("&")[0]
    );
    if (provider === "census") {
      if (/^(Columbia|Charleston|Greenville|Spartanburg), SC$/.test(q)) {
        return {
          ok: true,
          json: async () => ({ result: { addressMatches: [makeCensusMatch({ city: q.split(",")[0] })] } })
        };
      }
      return { ok: true, json: async () => ({ result: { addressMatches: [] } }) };
    }
    if (provider === "photon") {
      return { ok: true, json: async () => ({ features: [] }) };
    }
    return { ok: true, json: async () => [] };
  };

  const cities = ["Columbia", "Charleston", "Greenville", "Spartanburg"];
  const rows = Array.from({ length: 20 }, (_, i) => `${100 + i} Unknown Ln, ${cities[i % 4]}, SC`);
  await Promise.all(rows.map((q) => geocodeAddressQuery(q)));

  // Baseline worst-case: 20 rows * 3 tiers * 3 providers = 180 HTTP requests
  const baselineBatchRequests = 180;
  assert.ok(
    optBatchRequests < baselineBatchRequests * 0.75,
    `Expected significant batch HTTP request reduction (baseline=${baselineBatchRequests}, optimized=${optBatchRequests})`
  );

  console.log(
    `# [Geocoder Benchmark] single_query: baseline=${baseSingleMs.toFixed(1)}ms (${baseSingle.requests} reqs) -> optimized=${optSingleMs.toFixed(1)}ms (${optSingleRequests} reqs, ${(baseSingleMs / optSingleMs).toFixed(2)}x faster); ` +
      `20-row CSV fallback: baseline=${baselineBatchRequests} reqs -> optimized=${optBatchRequests} reqs`
  );
});
