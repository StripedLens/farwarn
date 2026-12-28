// web/tests/geocoder.test.js
// Unit, concurrency, cancellation, cache, and request-count tests for the shared
// geocoding client (web/src/core/geocoder.js) and its integrations in
// web/src/map/facilities.js and web/src/admin/facilities.js.
// Wall-clock latency benchmarks live in web/tests/geocoder.bench.js.

import test from "node:test";
import assert from "node:assert/strict";
import {
  installGeocoderTestGlobals,
  makeAbortableDelay,
  makeCensusMatch,
  makePhotonFeature,
  makeNominatimItem,
  detectProvider
} from "./geocoder.helpers.js";

const { resetDom } = installGeocoderTestGlobals();

const { state } = await import("../src/core/state.js");
const { normalizeAddressCandidate, searchAddressCandidates, resetGeocoderState, getGeocoderStats, isAbortError } =
  await import("../src/core/geocoder.js");
const {
  handleMapTopSearchInput,
  clearMapTopSearch,
  buildMergedTopSearchList,
  resolveSearchFallbackZoom,
  selectMapTopSearchResult
} = await import("../src/map/facilities.js");
const {
  geocodeAddressQuery,
  fetchAddressSuggestions,
  clearFacilityAddressInput,
  closeFacilityModal,
  enrichFacilitiesBatchWithProgress
} = await import("../src/admin/facilities.js");

// ---------------------------------------------------------------------------
// 1. Parallel Census & Photon execution, Census-first ordering, US filtering,
//    and skipping Nominatim when primary providers match
// ---------------------------------------------------------------------------
test("searchAddressCandidates queries Census and Photon in parallel, preserves Census-first order, filters non-US, and skips Nominatim", async () => {
  resetGeocoderState({ nominatimMinIntervalMs: 10 });
  const events = [];
  let nominatimCalls = 0;

  globalThis.fetch = async (url, init = {}) => {
    const provider = detectProvider(url);
    events.push(`start:${provider}`);
    if (provider === "census") {
      await makeAbortableDelay(45, init.signal);
      events.push("end:census");
      return {
        ok: true,
        json: async () => ({
          result: {
            addressMatches: [
              makeCensusMatch({ from: "100", street: "Main", suffix: "St", city: "Columbia", stateCode: "SC" })
            ]
          }
        })
      };
    }
    if (provider === "photon") {
      await makeAbortableDelay(25, init.signal);
      events.push("end:photon");
      return {
        ok: true,
        json: async () => ({
          features: [
            // Duplicate of Census result -> should be deduped
            makePhotonFeature({
              housenumber: "100",
              street: "Main St",
              city: "Columbia",
              stateName: "South Carolina",
              countrycode: "US"
            }),
            // Non-US result -> should be filtered out
            makePhotonFeature({
              housenumber: "100",
              street: "Main St",
              city: "Toronto",
              stateName: "Ontario",
              countrycode: "CA"
            }),
            // Distinct US Photon result -> should appear after Census
            makePhotonFeature({
              housenumber: "100",
              street: "Main Ave",
              city: "Charleston",
              stateName: "South Carolina",
              countrycode: "US"
            })
          ]
        })
      };
    }
    if (provider === "nominatim") {
      nominatimCalls++;
      return { ok: true, json: async () => [] };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const results = await searchAddressCandidates("100 Main St, Columbia, SC");

  // Both Census and Photon must start before either finishes (parallel)
  assert.equal(events[0], "start:census");
  assert.equal(events[1], "start:photon");
  assert.equal(nominatimCalls, 0, "Nominatim must be skipped when Census or Photon returns valid US matches");

  assert.equal(results.length, 2, "Duplicate and non-US candidates should be excluded");
  assert.equal(results[0].source, "census", "Census candidate must come first even when Photon finishes faster");
  assert.equal(results[0].primaryDisplay, "100 Main St, Columbia, SC");
  assert.equal(results[1].source, "photon");
  assert.equal(results[1].primaryDisplay, "100 Main Ave, Charleston, SC");
});

// ---------------------------------------------------------------------------
// 2. Zero-match Nominatim fallback
// ---------------------------------------------------------------------------
test("searchAddressCandidates calls Nominatim only when both Census and Photon return zero valid US matches", async () => {
  resetGeocoderState({ nominatimMinIntervalMs: 5 });
  const called = [];

  globalThis.fetch = async (url, init = {}) => {
    const provider = detectProvider(url);
    called.push(provider);
    await makeAbortableDelay(5, init.signal);
    if (provider === "census") {
      return { ok: true, json: async () => ({ result: { addressMatches: [] } }) };
    }
    if (provider === "photon") {
      // Return only a non-US feature -> 0 valid US matches
      return {
        ok: true,
        json: async () => ({
          features: [makePhotonFeature({ city: "London", stateName: "England", countrycode: "GB" })]
        })
      };
    }
    if (provider === "nominatim") {
      return {
        ok: true,
        json: async () => [
          makeNominatimItem({ house_number: "42", road: "Oak Rd", city: "Greenville", stateName: "South Carolina" })
        ]
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const results = await searchAddressCandidates("42 Oak Rd, Greenville, SC");
  assert.deepEqual(called, ["census", "photon", "nominatim"]);
  assert.equal(results.length, 1);
  assert.equal(results[0].source, "nominatim");
  assert.equal(results[0].primaryDisplay, "42 Oak Rd, Greenville, SC");
});

// ---------------------------------------------------------------------------
// 3. Rapid typing aborts superseded fetches and guards stale DOM updates
//    in both fetchAddressSuggestions and handleMapTopSearchInput
// ---------------------------------------------------------------------------
test("fetchAddressSuggestions aborts superseded requests, guards stale responses, and logs zero console errors", async () => {
  resetDom();
  resetGeocoderState({ nominatimMinIntervalMs: 5 });

  const signalsByQuery = new Map();
  const consoleErrors = [];
  const origConsoleError = console.error;
  console.error = (...args) => consoleErrors.push(args);

  try {
    globalThis.fetch = async (url, init = {}) => {
      const provider = detectProvider(url);
      const q = decodeURIComponent(
        String(url)
          .split(/address=|q=/)[1]
          .split("&")[0]
      );
      if (!signalsByQuery.has(q)) signalsByQuery.set(q, []);
      signalsByQuery.get(q).push(init.signal);

      // First query is slow (120ms), second query is fast (20ms)
      const delay = q.includes("Old") ? 120 : 20;
      await makeAbortableDelay(delay, init.signal);

      if (provider === "census") {
        return {
          ok: true,
          json: async () => ({
            result: {
              addressMatches: [
                makeCensusMatch({
                  from: q.includes("Old") ? "111" : "222",
                  street: q.includes("Old") ? "Old" : "New",
                  suffix: "St"
                })
              ]
            }
          })
        };
      }
      return { ok: true, json: async () => ({ features: [] }) };
    };

    const p1 = fetchAddressSuggestions("111 Old St");
    await makeAbortableDelay(10);
    const p2 = fetchAddressSuggestions("222 New St");

    await Promise.all([p1, p2]);

    // First query's signals must have been aborted
    const oldSignals = signalsByQuery.get("111 Old St") || [];
    assert.ok(oldSignals.length >= 1, "First query should have issued fetch with signal");
    assert.ok(
      oldSignals.every((s) => s?.aborted === true),
      "Superseded query signals must be aborted"
    );

    const dropdown = document.getElementById("address-suggestions-list");
    const spinner = document.getElementById("fac-address-spinner");
    assert.match(dropdown.innerHTML, /222 New St/, "Dropdown must display latest query results");
    assert.doesNotMatch(dropdown.innerHTML, /111 Old St/, "Stale query must never overwrite newer suggestions");
    assert.equal(spinner.style.display, "none", "Spinner should hide after active request finishes");
    assert.equal(consoleErrors.length, 0, "Aborted requests must fail silently without console errors");

    // Verify clearFacilityAddressInput & closeFacilityModal abort in-flight requests
    const p3 = fetchAddressSuggestions("333 Old Ave");
    await makeAbortableDelay(10);
    clearFacilityAddressInput();
    await p3;
    const clearSignals = signalsByQuery.get("333 Old Ave") || [];
    assert.ok(
      clearSignals.every((s) => s?.aborted === true),
      "clearFacilityAddressInput must abort in-flight request"
    );

    const p4 = fetchAddressSuggestions("444 Old Blvd");
    await makeAbortableDelay(10);
    closeFacilityModal();
    await p4;
    const closeSignals = signalsByQuery.get("444 Old Blvd") || [];
    assert.ok(
      closeSignals.every((s) => s?.aborted === true),
      "closeFacilityModal must abort in-flight request"
    );
  } finally {
    console.error = origConsoleError;
  }
});

test("handleMapTopSearchInput aborts superseded in-flight fetches and clearMapTopSearch cancels active search", async () => {
  resetDom();
  resetGeocoderState({ nominatimMinIntervalMs: 5 });
  state.currentFacilities = [];

  const signalsByQuery = new Map();

  globalThis.fetch = async (url, init = {}) => {
    const provider = detectProvider(url);
    const q = decodeURIComponent(
      String(url)
        .split(/address=|q=/)[1]
        .split("&")[0]
    );
    if (!signalsByQuery.has(q)) signalsByQuery.set(q, []);
    signalsByQuery.get(q).push(init.signal);

    const delay = q.includes("Alpha") ? 140 : 20;
    await makeAbortableDelay(delay, init.signal);

    if (provider === "census") {
      return {
        ok: true,
        json: async () => ({
          result: {
            addressMatches: [
              makeCensusMatch({ from: "500", street: q.includes("Alpha") ? "Alpha" : "Beta", suffix: "Rd" })
            ]
          }
        })
      };
    }
    return { ok: true, json: async () => ({ features: [] }) };
  };

  // Start first search and wait past 240ms debounce so fetch begins
  handleMapTopSearchInput("500 Alpha Rd");
  await makeAbortableDelay(265);
  assert.ok((signalsByQuery.get("500 Alpha Rd") || []).length >= 1, "First search should have started");

  // Type newer query while first is still in-flight -> must abort first immediately
  handleMapTopSearchInput("500 Beta Rd");
  assert.ok(
    signalsByQuery.get("500 Alpha Rd").every((s) => s?.aborted === true),
    "Superseded map search fetch must be aborted immediately on new input"
  );

  // Wait for second search debounce + fetch
  await makeAbortableDelay(300);
  const resultsEl = document.getElementById("map-top-search-results");
  assert.match(resultsEl.innerHTML, /500 Beta Rd/);
  assert.doesNotMatch(resultsEl.innerHTML, /500 Alpha Rd/);

  // Start third search, wait past debounce, then clearMapTopSearch -> must abort
  handleMapTopSearchInput("700 Alpha Way");
  await makeAbortableDelay(265);
  clearMapTopSearch();
  assert.ok(
    signalsByQuery.get("700 Alpha Way").every((s) => s?.aborted === true),
    "clearMapTopSearch must abort in-flight geocoding fetch"
  );
  assert.equal(document.getElementById("map-top-search-spinner").style.display, "none");
});

// ---------------------------------------------------------------------------
// 4. Bounded LRU cache, in-flight promise deduplication, and error non-caching
// ---------------------------------------------------------------------------
test("Shared LRU cache bounds memory, deduplicates in-flight promises, and never caches network failures", async () => {
  resetGeocoderState({ cacheMaxSize: 3, nominatimMinIntervalMs: 5 });
  let fetchCount = 0;
  let failNetwork = false;

  globalThis.fetch = async (url, init = {}) => {
    fetchCount++;
    const provider = detectProvider(url);
    await makeAbortableDelay(25, init.signal);
    if (failNetwork) {
      throw new Error("Network unreachable");
    }
    const q = decodeURIComponent(
      String(url)
        .split(/address=|q=/)[1]
        .split("&")[0]
    );
    if (provider === "census") {
      return {
        ok: true,
        json: async () => ({
          result: {
            addressMatches: [makeCensusMatch({ from: "1", street: q.slice(0, 12), suffix: "St" })]
          }
        })
      };
    }
    return { ok: true, json: async () => ({ features: [] }) };
  };

  // A) In-flight deduplication + partial caller abort isolation
  const abortCtrl = new AbortController();
  const c1 = searchAddressCandidates("10 Shared Ln, Columbia, SC", { signal: abortCtrl.signal });
  const c2 = searchAddressCandidates("10   shared   ln, columbia, sc"); // same normalized query
  await makeAbortableDelay(5);
  abortCtrl.abort();

  await assert.rejects(c1, (err) => isAbortError(err), "Aborted caller should reject with AbortError");
  const res2 = await c2;
  assert.equal(res2.length, 1, "Non-aborted caller sharing in-flight promise must still resolve");
  assert.equal(fetchCount, 2, "Only 1 Census + 1 Photon fetch should run for both identical concurrent callers");
  assert.equal(getGeocoderStats().inFlightDedupHits, 1);

  // B) LRU eviction with max size 3
  await searchAddressCandidates("20 Second St, Columbia, SC");
  await searchAddressCandidates("30 Third St, Columbia, SC");
  assert.equal(getGeocoderStats().cacheSize, 3);

  // Touch first entry to refresh recency, then insert 4th -> "20 Second St" should be evicted
  const beforeTouch = fetchCount;
  await searchAddressCandidates("10 Shared Ln, Columbia, SC");
  assert.equal(fetchCount, beforeTouch, "Cache hit must issue 0 fetches");

  await searchAddressCandidates("40 Fourth St, Columbia, SC");
  assert.equal(getGeocoderStats().cacheSize, 3, "Cache size must remain bounded at cacheMaxSize");

  const beforeEvictedCheck = fetchCount;
  await searchAddressCandidates("20 Second St, Columbia, SC");
  assert.ok(fetchCount > beforeEvictedCheck, "Evicted LRU entry must re-fetch from network");

  // C) Failed network errors must NOT pollute cache
  failNetwork = true;
  const errRes = await searchAddressCandidates("99 Flaky Rd, Columbia, SC");
  assert.deepEqual(errRes, []);

  failNetwork = false;
  const beforeRetry = fetchCount;
  const retryRes = await searchAddressCandidates("99 Flaky Rd, Columbia, SC");
  assert.ok(fetchCount > beforeRetry, "Failed network lookup must not have been cached");
  assert.equal(retryRes.length, 1, "Subsequent retry after transient failure must succeed");
});

// ---------------------------------------------------------------------------
// 5. geocodeAddressQuery progressive 3-tier fallback order
// ---------------------------------------------------------------------------
test("geocodeAddressQuery preserves 3-tier progressive fallback order (full -> street without house -> city/state)", async () => {
  resetGeocoderState({ nominatimMinIntervalMs: 5 });
  const censusQueries = [];

  globalThis.fetch = async (url, init = {}) => {
    const provider = detectProvider(url);
    const q = decodeURIComponent(
      String(url)
        .split(/address=|q=/)[1]
        .split("&")[0]
    );
    await makeAbortableDelay(2, init.signal);

    if (provider === "census") {
      censusQueries.push(q);
      // Only match on Tier 3 ("Sloatsburg, NY")
      if (q === "Sloatsburg, NY") {
        return {
          ok: true,
          json: async () => ({
            result: {
              addressMatches: [
                makeCensusMatch({
                  from: "",
                  street: "",
                  suffix: "",
                  city: "Sloatsburg",
                  stateCode: "NY",
                  lat: 41.155,
                  lon: -74.191
                })
              ]
            }
          })
        };
      }
      return { ok: true, json: async () => ({ result: { addressMatches: [] } }) };
    }
    if (provider === "photon") {
      return { ok: true, json: async () => ({ features: [] }) };
    }
    if (provider === "nominatim") {
      return { ok: true, json: async () => [] };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const geo = await geocodeAddressQuery("950 WOODMONT LN, Sloatsburg, NY");
  assert.ok(geo, "Should resolve on tier 3");
  assert.equal(geo.city, "Sloatsburg");
  assert.equal(geo.state, "NY");
  assert.deepEqual(censusQueries, ["950 WOODMONT LN, Sloatsburg, NY", "WOODMONT LN, Sloatsburg, NY", "Sloatsburg, NY"]);
});

// ---------------------------------------------------------------------------
// 6. 6-worker CSV enrichment caps concurrent Nominatim calls at 1 and
//    deduplicates repeated city/state fallback queries via shared cache
// ---------------------------------------------------------------------------
test("enrichFacilitiesBatchWithProgress caps concurrent Nominatim calls at 1 across 6 workers and reuses cached city/state fallbacks", async () => {
  resetDom();
  resetGeocoderState({ nominatimMinIntervalMs: 12 });

  let activeNominatim = 0;
  let maxConcurrentNominatim = 0;
  let nominatimCityCalls = 0;
  const nominatimStartTimes = [];

  globalThis.fetch = async (url, init = {}) => {
    const provider = detectProvider(url);
    if (provider === "zones") {
      return {
        ok: true,
        json: async () => ({
          zones: { wfo: "CAE", countyFips: "45079", zoneUgc: "SCZ028", countyName: "Richland", radarStation: "KCAE" }
        })
      };
    }
    const q = decodeURIComponent(
      String(url)
        .split(/address=|q=/)[1]
        .split("&")[0]
    );

    if (provider === "census" || provider === "photon") {
      await makeAbortableDelay(3, init.signal);
      // Force all street & city lookups to miss primary providers so Nominatim fallback is exercised
      return provider === "census"
        ? { ok: true, json: async () => ({ result: { addressMatches: [] } }) }
        : { ok: true, json: async () => ({ features: [] }) };
    }

    if (provider === "nominatim") {
      activeNominatim++;
      if (activeNominatim > maxConcurrentNominatim) maxConcurrentNominatim = activeNominatim;
      nominatimStartTimes.push(Date.now());
      await makeAbortableDelay(8, init.signal);
      activeNominatim--;

      // Only city/state tier resolves in Nominatim
      if (q === "Columbia, SC" || q === "Charleston, SC") {
        nominatimCityCalls++;
        return {
          ok: true,
          json: async () => [
            makeNominatimItem({
              house_number: "",
              road: "",
              city: q.split(",")[0],
              stateName: "South Carolina",
              lat: q.startsWith("Columbia") ? "34.0007" : "32.7765",
              lon: q.startsWith("Columbia") ? "-81.0348" : "-79.9311"
            })
          ]
        };
      }
      return { ok: true, json: async () => [] };
    }

    throw new Error(`Unexpected URL: ${url}`);
  };

  // 12 facilities across only 2 cities -> 6 concurrent workers
  const facilities = Array.from({ length: 12 }, (_, i) => ({
    id: `csv-${i}`,
    name: `Site ${i}`,
    address: `${100 + i} Rural Route`,
    city: i % 2 === 0 ? "Columbia" : "Charleston",
    state: "SC"
  }));

  await enrichFacilitiesBatchWithProgress(facilities, true);

  assert.equal(maxConcurrentNominatim, 1, "Concurrent Nominatim calls must never exceed 1 across 6 workers");
  assert.equal(getGeocoderStats().nominatimMaxConcurrent, 1);
  assert.equal(
    nominatimCityCalls,
    2,
    "Shared cache + in-flight dedup must resolve each city/state only once across all 12 rows"
  );
  assert.ok(
    facilities.every((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon) && f.lat !== 0),
    "All facilities should be enriched"
  );
});

// ---------------------------------------------------------------------------
// 7. Deterministic HTTP request-count reduction checks (wall-clock latency
//    benchmark lives in web/tests/geocoder.bench.js)
// ---------------------------------------------------------------------------
test("shared parallel geocoder skips Nominatim when primary providers match and reduces batch HTTP requests", async () => {
  // Single-query request count: Census + Photon only (2 requests vs 3 in sequential waterfall)
  resetGeocoderState({ nominatimMinIntervalMs: 0 });
  let optSingleRequests = 0;
  globalThis.fetch = async (url) => {
    optSingleRequests++;
    const provider = detectProvider(url);
    if (provider === "census") {
      return { ok: true, json: async () => ({ result: { addressMatches: [makeCensusMatch()] } }) };
    }
    if (provider === "photon") {
      return { ok: true, json: async () => ({ features: [makePhotonFeature({ street: "Main Ave" })] }) };
    }
    return { ok: true, json: async () => [] };
  };

  const optItems = await searchAddressCandidates("100 Main St, Columbia, SC");
  assert.equal(optItems.length, 2);
  assert.equal(optSingleRequests, 2, "Parallel geocoder skips Nominatim when primary providers match");

  // 20-facility CSV enrichment request reduction (4 shared cities, Tier-3 fallback)
  resetGeocoderState({ nominatimMinIntervalMs: 0 });
  let optBatchRequests = 0;
  globalThis.fetch = async (url) => {
    optBatchRequests++;
    const provider = detectProvider(url);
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
});

// ---------------------------------------------------------------------------
// 8. Candidate normalization, US territory retention, and blank/non-string queries
// ---------------------------------------------------------------------------
test("normalizeAddressCandidate normalizes Census, Photon, Nominatim, and handles null", () => {
  assert.equal(normalizeAddressCandidate("census", null), null);

  const censusNorm = normalizeAddressCandidate(
    "census",
    {
      coordinates: { x: -77.0365, y: 38.8977 },
      addressComponents: {
        fromAddress: "1600",
        preDirection: "NW",
        streetName: "Pennsylvania",
        suffixType: "Ave",
        city: "Washington",
        state: "DC",
        zip: "20500"
      }
    },
    "1602"
  );
  assert.equal(censusNorm.source, "census");
  assert.equal(censusNorm.lat, 38.8977);
  assert.equal(censusNorm.lon, -77.0365);
  assert.equal(censusNorm.street, "1602 NW Pennsylvania Ave");
  assert.equal(censusNorm.city, "Washington");
  assert.equal(censusNorm.state, "DC");
  assert.equal(censusNorm.zip, "20500");
  assert.equal(censusNorm.primaryDisplay, "1602 NW Pennsylvania Ave, Washington, DC");

  const photonNorm = normalizeAddressCandidate("photon", {
    geometry: { coordinates: [-97.7431, 30.2672] },
    properties: {
      housenumber: "",
      street: "",
      city: "",
      type: "city",
      name: "Austin",
      state: "Texas",
      countrycode: "US",
      country: "United States"
    }
  });
  assert.equal(photonNorm.source, "photon");
  assert.equal(photonNorm.city, "Austin");
  assert.equal(photonNorm.state, "TX");
  assert.equal(photonNorm.primaryDisplay, "Austin, TX");

  const nomNorm = normalizeAddressCandidate(
    "nominatim",
    {
      lat: "29.7604",
      lon: "-95.3698",
      address: {
        house_number: "901",
        road: "Bagby St",
        city: "Houston",
        state: "Texas",
        postcode: "77002",
        county: "Harris County",
        country_code: "us",
        country: "United States"
      }
    },
    "905"
  );
  assert.equal(nomNorm.source, "nominatim");
  assert.equal(nomNorm.lat, 29.7604);
  assert.equal(nomNorm.lon, -95.3698);
  assert.equal(nomNorm.street, "905 Bagby St");
  assert.equal(nomNorm.city, "Houston");
  assert.equal(nomNorm.state, "TX");
  assert.equal(nomNorm.zip, "77002");
  assert.equal(nomNorm.county, "Harris County");
});

test("searchAddressCandidates filters out non-US jurisdictions and keeps US territories", async () => {
  resetGeocoderState({ nominatimMinIntervalMs: 5 });

  globalThis.fetch = async (url) => {
    const provider = detectProvider(url);
    if (provider === "census") {
      return { ok: true, json: async () => ({ result: { addressMatches: [] } }) };
    }
    if (provider === "photon") {
      return {
        ok: true,
        json: async () => ({
          features: [
            makePhotonFeature({
              street: "Champs-Elysees",
              city: "Paris",
              stateName: "Ile-de-France",
              countrycode: "FR"
            }),
            makePhotonFeature({
              housenumber: "100",
              street: "Calle Fortaleza",
              city: "San Juan",
              stateName: "Puerto Rico",
              countrycode: "PR"
            })
          ]
        })
      };
    }
    return {
      ok: true,
      json: async () => [
        makeNominatimItem({
          road: "Baker St",
          city: "London",
          stateName: "England",
          country_code: "gb"
        })
      ]
    };
  };

  const results = await searchAddressCandidates("100 Fortaleza");
  assert.equal(results.length, 1);
  assert.equal(results[0].city, "San Juan");
  assert.equal(results[0].state, "PR");
});

test("searchAddressCandidates returns empty array for blank or non-string queries without calling fetch", async () => {
  resetGeocoderState({ nominatimMinIntervalMs: 5 });
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return { ok: true, json: async () => ({}) };
  };

  assert.deepEqual(await searchAddressCandidates(""), []);
  assert.deepEqual(await searchAddressCandidates("   "), []);
  assert.deepEqual(await searchAddressCandidates(null), []);
  assert.equal(called, false);
});

test("normalizeAddressCandidate preserves Photon extent, Nominatim boundingbox, Alaska antimeridian clamp, and placeType", () => {
  const photonAlaska = normalizeAddressCandidate("photon", {
    geometry: { coordinates: [-149.4937, 64.2008] },
    properties: {
      type: "state",
      name: "Alaska",
      country: "United States",
      countrycode: "US",
      extent: [-179.15, 71.39, -129.98, 51.21]
    }
  });
  assert.equal(photonAlaska.state, "AK");
  assert.equal(photonAlaska.street, "");
  assert.equal(photonAlaska.placeType, "state");
  assert.equal(photonAlaska.primaryDisplay, "Alaska");
  assert.deepEqual(photonAlaska.extent, {
    south: 51.21,
    west: -179.15,
    north: 71.39,
    east: -129.98
  });

  const nominatimMaui = normalizeAddressCandidate("nominatim", {
    lat: "20.7984",
    lon: "-156.3319",
    addresstype: "island",
    name: "Maui",
    boundingbox: ["20.5747", "21.0315", "-156.6967", "-155.9791"],
    address: {
      county: "Maui County",
      state: "Hawaii",
      country_code: "us"
    }
  });
  assert.equal(nominatimMaui.state, "HI");
  assert.equal(nominatimMaui.county, "Maui County");
  assert.equal(nominatimMaui.placeType, "island");
  assert.deepEqual(nominatimMaui.extent, {
    south: 20.5747,
    west: -156.6967,
    north: 21.0315,
    east: -155.9791
  });

  // Alaska antimeridian-spanning Nominatim bbox should clamp to Alaska bounds instead of global wrap
  const nominatimAlaska = normalizeAddressCandidate("nominatim", {
    lat: "64.4459",
    lon: "-149.6809",
    addresstype: "state",
    name: "Alaska",
    boundingbox: ["51.2142", "71.3652", "-179.1489", "179.7785"],
    address: {
      state: "Alaska",
      country_code: "us"
    }
  });
  assert.equal(nominatimAlaska.placeType, "state");
  assert.deepEqual(nominatimAlaska.extent, {
    south: 51.2142,
    west: -172.5,
    north: 71.3652,
    east: -129.9
  });

  // Degenerate zero-area extent is rejected
  const degenerate = normalizeAddressCandidate("photon", {
    geometry: { coordinates: [-81.03, 34.0] },
    properties: {
      housenumber: "100",
      street: "Main St",
      city: "Columbia",
      state: "South Carolina",
      countrycode: "US",
      extent: [-81.03, 34.0, -81.03, 34.0]
    }
  });
  assert.equal(degenerate.extent, null);
  assert.equal(degenerate.placeType, "street");
});

test("fetchPhotonCandidates in suggestions mode biases toward US bounds and requests >6 candidates before US filtering", async () => {
  resetGeocoderState({ nominatimMinIntervalMs: 5 });
  const photonUrls = [];

  globalThis.fetch = async (url) => {
    const provider = detectProvider(url);
    if (provider === "census") {
      return { ok: true, json: async () => ({ result: { addressMatches: [] } }) };
    }
    if (provider === "photon") {
      photonUrls.push(String(url));
      return {
        ok: true,
        json: async () => ({
          features: [
            makePhotonFeature({ city: "Springfield", stateName: "Ontario", countrycode: "CA" }),
            makePhotonFeature({ city: "Springfield", stateName: "Illinois", countrycode: "US" }),
            makePhotonFeature({ city: "Springfield", stateName: "Missouri", countrycode: "US" })
          ]
        })
      };
    }
    return { ok: true, json: async () => [] };
  };

  const results = await searchAddressCandidates("Springfield", { mode: "suggestions" });
  assert.equal(photonUrls.length, 1);
  const parsed = new URL(photonUrls[0]);
  assert.ok(Number(parsed.searchParams.get("limit")) >= 12, "Suggestions mode must request >6 candidates");
  assert.ok(parsed.searchParams.get("bbox"), "Suggestions mode must include US bbox bias");
  assert.ok(parsed.searchParams.get("lat"), "Suggestions mode must include US lat bias");
  assert.ok(parsed.searchParams.get("lon"), "Suggestions mode must include US lon bias");
  assert.equal(results.length, 2);
  assert.equal(results[0].state, "IL");
  assert.equal(results[1].state, "MO");
});

test("buildMergedTopSearchList preserves extent/placeType and selectMapTopSearchResult fits extent or uses granularity fallback zoom", async () => {
  resetDom();
  resetGeocoderState({ nominatimMinIntervalMs: 5 });

  const merged = buildMergedTopSearchList(
    [],
    [
      {
        street: "",
        city: "",
        state: "AK",
        zip: "",
        county: "",
        placeType: "state",
        primaryDisplay: "Alaska",
        extent: { south: 51.21, west: -179.15, north: 71.39, east: -129.98 },
        lat: 64.2008,
        lon: -149.4937
      }
    ]
  );
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].extent, { south: 51.21, west: -179.15, north: 71.39, east: -129.98 });
  assert.equal(merged[0].placeType, "state");

  assert.equal(resolveSearchFallbackZoom({ placeType: "street", street: "100 Main St" }), 15);
  assert.equal(resolveSearchFallbackZoom({ placeType: "city", city: "Anchorage", state: "AK" }), 11);
  assert.equal(resolveSearchFallbackZoom({ placeType: "county", county: "Maui County", state: "HI" }), 9);
  assert.equal(resolveSearchFallbackZoom({ placeType: "state", state: "AK" }), 6);
  assert.equal(resolveSearchFallbackZoom({ street: "100 Main St" }), 15);
  assert.equal(resolveSearchFallbackZoom({ city: "Honolulu", state: "HI" }), 11);
  assert.equal(resolveSearchFallbackZoom({ county: "Richland County", state: "SC" }), 9);
  assert.equal(resolveSearchFallbackZoom({ state: "TX" }), 6);

  const fitBoundsCalls = [];
  const setViewCalls = [];
  let popupOpenedCount = 0;
  const prevL = globalThis.L;
  const prevMap = state.mapInstance;

  globalThis.L = {
    divIcon: (opts) => ({ opts }),
    marker: () => ({
      addTo() {
        return this;
      },
      bindPopup() {
        return this;
      },
      openPopup() {
        popupOpenedCount++;
        return this;
      },
      closePopup() {}
    }),
    latLng: (lat, lng) => ({ lat, lng })
  };
  state.mapInstance = {
    fitBounds(bounds, opts) {
      fitBoundsCalls.push({ bounds, opts });
    },
    setView(center, zoom, opts) {
      setViewCalls.push({ center, zoom, opts });
    },
    removeLayer() {}
  };

  try {
    globalThis.fetch = async (url) => {
      const provider = detectProvider(url);
      if (provider === "census") {
        return { ok: true, json: async () => ({ result: { addressMatches: [] } }) };
      }
      if (provider === "photon") {
        if (String(url).includes("Alaska")) {
          return {
            ok: true,
            json: async () => ({
              features: [
                {
                  geometry: { coordinates: [-149.4937, 64.2008] },
                  properties: {
                    type: "state",
                    name: "Alaska",
                    country: "United States",
                    countrycode: "US",
                    extent: [-179.15, 71.39, -129.98, 51.21]
                  }
                }
              ]
            })
          };
        }
        return {
          ok: true,
          json: async () => ({
            features: [
              {
                geometry: { coordinates: [-81.0348, 34.0007] },
                properties: {
                  type: "house",
                  housenumber: "100",
                  street: "Main St",
                  city: "Columbia",
                  state: "South Carolina",
                  countrycode: "US"
                }
              }
            ]
          })
        };
      }
      return { ok: true, json: async () => [] };
    };

    // State with extent -> fitBounds with maxZoom: 15
    handleMapTopSearchInput("Alaska");
    await makeAbortableDelay(320);
    selectMapTopSearchResult(0);
    assert.equal(fitBoundsCalls.length, 1);
    assert.deepEqual(fitBoundsCalls[0].bounds, [
      [51.21, -179.15],
      [71.39, -129.98]
    ]);
    assert.equal(fitBoundsCalls[0].opts.maxZoom, 15);
    assert.equal(setViewCalls.length, 0);
    assert.equal(popupOpenedCount, 1);

    // Exact street address without extent -> zoom 15 and opens popup
    handleMapTopSearchInput("100 Main St Columbia");
    await makeAbortableDelay(320);
    selectMapTopSearchResult(0);
    assert.equal(setViewCalls.length, 1);
    assert.equal(setViewCalls[0].zoom, 15);
    assert.equal(popupOpenedCount, 2);
  } finally {
    clearMapTopSearch();
    globalThis.L = prevL;
    state.mapInstance = prevMap;
  }
});
