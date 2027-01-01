// web/tests/flights_filter_cache.test.js
// Unit tests for flight filtering memoization, precompiled wildcard matchers,
// and sorting behavior in web/src/radar/flights.js.
// Wall-clock timing benchmarks live in web/tests/flights_filter_cache.bench.js.

import test from "node:test";
import assert from "node:assert/strict";
import {
  installFlightsTestGlobals,
  makeSampleAircraft,
  resetFlightStateFor,
  generateFleet
} from "./flights_filter_cache.helpers.js";

installFlightsTestGlobals();

const { state } = await import("../src/core/state.js");
const {
  createFlightCanvasLayer,
  shouldPollLiveFlights,
  enableFlightTrackingLayer,
  disableFlightTrackingLayer,
  onFlightMapZoomChange,
  onFlightMapMoveEnd,
  toggleFlightShowAll,
  setFlightTextFilter,
  toggleFlightEmergencyFilter,
  addFlightFilterChip,
  stopFlightRefresh,
  matchWildcard,
  matchAircraftField,
  getFilteredFlights,
  getFilteredAndSortedFlights
} = await import("../src/radar/flights.js");

const fState = state.flights;

/** Moves the clock, because requests for one area are at least 30 seconds apart. */
const realNow = Date.now;
let clockAhead = 0;
Date.now = () => realNow() + clockAhead;
const skipSeconds = (seconds) => {
  clockAhead += seconds * 1000;
};

function resetFlightState(data = makeSampleAircraft()) {
  resetFlightStateFor(state, data);
}

// ---------------------------------------------------------------------------
// 1. Wildcard matcher correctness and bounded cache handling
// ---------------------------------------------------------------------------
test("matchWildcard preserves exact, substring, * and ? wildcard, case-insensitive, and metacharacter escaping semantics", () => {
  assert.equal(matchWildcard("", "DAL*"), false);
  assert.equal(matchWildcard(null, "DAL*"), false);
  assert.equal(matchWildcard("DAL123", ""), true);
  assert.equal(matchWildcard("DAL123", "*"), true);

  // Exact and substring matching
  assert.equal(matchWildcard("dal123", "DAL123"), true);
  assert.equal(matchWildcard("DAL123", "123"), true);
  assert.equal(matchWildcard("DAL123", "UAL"), false);

  // Wildcard * and ?
  assert.equal(matchWildcard("DAL123", "dal*"), true);
  assert.equal(matchWildcard("DAL123", "DAL???"), true);
  assert.equal(matchWildcard("DAL123", "DAL??"), false);
  assert.equal(matchWildcard("N123DL", "N*DL"), true);
  assert.equal(matchWildcard("B737-800", "B73?-8*"), true);

  // Regex metacharacters must be escaped literally
  assert.equal(matchWildcard("A.B+C(1)", "A.B+C(1)*"), true);
  assert.equal(matchWildcard("AXB+C(1)", "A.B+C(1)*"), false);

  // Bounded cache (>256 unique wildcard patterns) continues matching accurately
  for (let i = 0; i < 320; i++) {
    const pattern = `FLT${i}*`;
    assert.equal(matchWildcard(`FLT${i}ABC`, pattern), true);
    assert.equal(matchWildcard(`OTHER${i}`, pattern), false);
  }
  // Re-checking an early evicted pattern still works
  assert.equal(matchWildcard("FLT0XYZ", "FLT0*"), true);
});

// ---------------------------------------------------------------------------
// 2. matchAircraftField across all supported fields
// ---------------------------------------------------------------------------
test("matchAircraftField matches callsign, reg, hex, type, airline, squawk, any, and default fields", () => {
  const ac = makeSampleAircraft()[0]; // DAL123 / N123DL / A10001 / B738 / Delta Air Lines / 1200
  assert.equal(matchAircraftField(ac, "callsign", "DAL*"), true);
  assert.equal(matchAircraftField(ac, "reg", "N123*"), true);
  assert.equal(matchAircraftField(ac, "hex", "A100??"), true);
  assert.equal(matchAircraftField(ac, "type", "B73?"), true);
  assert.equal(matchAircraftField(ac, "type", "*737-800"), true);
  assert.equal(matchAircraftField(ac, "airline", "Delta*"), true);
  assert.equal(matchAircraftField(ac, "airline", "DAL"), true);
  assert.equal(matchAircraftField(ac, "squawk", "12??"), true);
  assert.equal(matchAircraftField(ac, "any", "*737*"), true);
  assert.equal(matchAircraftField(ac, "unknown", "A10001"), true);
  assert.equal(matchAircraftField(ac, "callsign", ""), true);
});

// ---------------------------------------------------------------------------
// 3. Filtering behavior: showAll, textFilter, presets, searchChips (or / and)
// ---------------------------------------------------------------------------
test("getFilteredFlights handles empty filters, showAll, textFilter, presets, and searchChips in or/and modes", () => {
  resetFlightState();

  // No active filters and showAll=false -> empty
  assert.deepEqual(getFilteredFlights(), []);

  // showAll=true -> all 5 aircraft
  fState.showAll = true;
  assert.equal(getFilteredFlights().length, 5);

  // textFilter wildcard
  fState.showAll = false;
  fState.textFilter = "dal*";
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["A10001", "A50005"]
  );

  // Preset toggles
  fState.textFilter = "";
  fState.emergencyOnly = true;
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["A20002", "A50005"]
  );

  fState.emergencyOnly = false;
  fState.militaryOnly = true;
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["AE0003"]
  );

  fState.militaryOnly = false;
  fState.groundOnly = true;
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["A40004"]
  );

  fState.groundOnly = false;
  fState.airborneOnly = true;
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["A10001", "A20002", "AE0003", "A50005"]
  );

  // searchChips in OR mode
  fState.airborneOnly = false;
  fState.matchMode = "or";
  fState.searchChips = [
    { id: "c1", field: "callsign", value: "DAL*" },
    { id: "c2", field: "type", value: "C1?" }
  ];
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["A10001", "AE0003", "A50005"]
  );

  // searchChips in AND mode
  fState.matchMode = "and";
  fState.searchChips = [
    { id: "c1", field: "callsign", value: "DAL*" },
    { id: "c2", field: "squawk", value: "76??" }
  ];
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["A50005"]
  );

  // Combined textFilter + preset + chips
  fState.textFilter = "Boeing*";
  fState.emergencyOnly = true;
  fState.matchMode = "or";
  fState.searchChips = [{ id: "c1", field: "airline", value: "Delta*" }];
  assert.deepEqual(
    getFilteredFlights().map((a) => a.hex),
    ["A50005"]
  );
});

// ---------------------------------------------------------------------------
// 4. Memoization cache hits and invalidation on every state/data mutation
// ---------------------------------------------------------------------------
test("getFilteredFlights returns cached array reference on unchanged state and invalidates on any mutation", () => {
  resetFlightState();
  fState.searchChips = [{ id: "c1", field: "callsign", value: "DAL*" }];

  const first = getFilteredFlights();
  const second = getFilteredFlights();
  assert.strictEqual(first, second, "unchanged state must return exact cached array reference");
  assert.deepEqual(
    first.map((a) => a.hex),
    ["A10001", "A50005"]
  );

  // In-place searchChips.push() must invalidate cache
  fState.searchChips.push({ id: "c2", field: "callsign", value: "UAL*" });
  const afterChipPush = getFilteredFlights();
  assert.notStrictEqual(afterChipPush, first, "in-place searchChips.push must invalidate cache");
  assert.deepEqual(
    afterChipPush.map((a) => a.hex),
    ["A10001", "A20002", "A50005"]
  );
  assert.strictEqual(getFilteredFlights(), afterChipPush, "subsequent unchanged call hits cache");

  // In-place chip value mutation must invalidate cache
  fState.searchChips[1].value = "SWA*";
  const afterChipEdit = getFilteredFlights();
  assert.notStrictEqual(afterChipEdit, afterChipPush, "chip value mutation must invalidate cache");
  assert.deepEqual(
    afterChipEdit.map((a) => a.hex),
    ["A10001", "A40004", "A50005"]
  );

  // matchMode change invalidates cache
  fState.matchMode = "and";
  const afterMode = getFilteredFlights();
  assert.notStrictEqual(afterMode, afterChipEdit);
  assert.deepEqual(afterMode, []);

  // textFilter change invalidates cache
  fState.searchChips = [];
  fState.textFilter = "UAL*";
  const afterText = getFilteredFlights();
  assert.deepEqual(
    afterText.map((a) => a.hex),
    ["A20002"]
  );

  // Preset toggle invalidates cache
  fState.emergencyOnly = true;
  const afterEmergency = getFilteredFlights();
  assert.notStrictEqual(afterEmergency, afterText);
  assert.deepEqual(
    afterEmergency.map((a) => a.hex),
    ["A20002"]
  );

  // showAll toggle invalidates cache
  fState.showAll = true;
  const afterShowAll = getFilteredFlights();
  assert.notStrictEqual(afterShowAll, afterEmergency);
  assert.equal(afterShowAll.length, 5);

  // In-place fState.data.push() invalidates cache via length change
  fState.data.push({
    hex: "A60006",
    callsign: "NKS10",
    lat: 35.0,
    lon: -80.0,
    altitude: 22000,
    onGround: false,
    speedKts: 400,
    emergency: false,
    military: false
  });
  const afterDataPush = getFilteredFlights();
  assert.notStrictEqual(afterDataPush, afterShowAll, "in-place data.push must invalidate cache");
  assert.equal(afterDataPush.length, 6);

  // Replacing fState.data with a new array of the same length invalidates cache via reference check
  const replacement = fState.data.slice();
  replacement[0] = { ...replacement[0], hex: "ZZZZZZ", callsign: "ZZZ1" };
  fState.data = replacement;
  const afterDataReplace = getFilteredFlights();
  assert.notStrictEqual(afterDataReplace, afterDataPush, "new data reference must invalidate cache");
  assert.equal(afterDataReplace[0].hex, "ZZZZZZ");
});

// ---------------------------------------------------------------------------
// 5. Sorting modes and cache immutability in getFilteredAndSortedFlights()
// ---------------------------------------------------------------------------
test("getFilteredAndSortedFlights supports all sortBy options without mutating the cached filtered array", () => {
  resetFlightState();
  fState.showAll = true;

  const cachedUnsorted = getFilteredFlights();
  const originalOrder = cachedUnsorted.map((a) => a.hex);

  // callsign
  fState.sortBy = "callsign";
  const byCallsign = getFilteredAndSortedFlights();
  assert.deepEqual(
    byCallsign.map((a) => a.callsign),
    ["DAL123", "DAL999", "RCH88", "SWA99", "UAL456"]
  );
  assert.notStrictEqual(byCallsign, cachedUnsorted, "sorted result must be a fresh array");
  assert.deepEqual(
    cachedUnsorted.map((a) => a.hex),
    originalOrder,
    "cached unsorted array must not be mutated"
  );

  // alt_desc
  fState.sortBy = "alt_desc";
  assert.deepEqual(
    getFilteredAndSortedFlights().map((a) => a.altitude),
    [34000, 28000, 18000, 12000, 0]
  );

  // alt_asc
  fState.sortBy = "alt_asc";
  assert.deepEqual(
    getFilteredAndSortedFlights().map((a) => a.altitude),
    [0, 12000, 18000, 28000, 34000]
  );

  // speed_desc
  fState.sortBy = "speed_desc";
  assert.deepEqual(
    getFilteredAndSortedFlights().map((a) => a.speedKts),
    [450, 420, 380, 310, 15]
  );

  // nearest: must reflect updated map center even when filtered flights cache is unchanged
  fState.sortBy = "nearest";
  state.mapInstance._center = { lat: 33.64, lng: -84.42 }; // Atlanta (DAL123)
  const nearAtl = getFilteredAndSortedFlights();
  assert.equal(nearAtl[0].callsign, "DAL123");

  state.mapInstance._center = { lat: 41.97, lng: -87.9 }; // Chicago (UAL456)
  const nearOrd = getFilteredAndSortedFlights();
  assert.equal(nearOrd[0].callsign, "UAL456");

  // Unsorted cache still untouched
  assert.strictEqual(getFilteredFlights(), cachedUnsorted);
  assert.deepEqual(
    cachedUnsorted.map((a) => a.hex),
    originalOrder
  );
});

// ---------------------------------------------------------------------------
// 6. Cache identity across large fleets (wall-clock timing benchmark lives in
//    web/tests/flights_filter_cache.bench.js)
// ---------------------------------------------------------------------------
test("memoized getFilteredFlights preserves cached array identity across steady-state frames at 500, 1,500, and 3,000 aircraft", () => {
  for (const n of [500, 1500, 3000]) {
    resetFlightState(generateFleet(n));
    fState.searchChips = [
      { id: "w1", field: "any", value: "DAL*" },
      { id: "w2", field: "any", value: "*73?" }
    ];
    fState.matchMode = "or";

    // Cold cache miss (populates memoized filter + compiled regexes)
    const firstResult = getFilteredFlights();
    assert.ok(firstResult.length > 0, `Expected matches for fleet size N=${n}`);

    // Steady-state frames must return the exact same cached array reference
    const frames = 300;
    for (let f = 0; f < frames; f++) {
      const res = getFilteredFlights();
      assert.strictEqual(res, firstResult);
    }
  }
});

// ---------------------------------------------------------------------------
// 7. Registration matching
// ---------------------------------------------------------------------------
test("matchAircraftField matches registrations with reg and any filters", () => {
  const aircraft = { hex: "A1B2C3", callsign: "DAL123", registration: "N123DL" };
  assert.equal(matchAircraftField(aircraft, "reg", "N123DL"), true);
  assert.equal(matchAircraftField(aircraft, "reg", "n123*"), true);
  assert.equal(matchAircraftField(aircraft, "any", "N123DL"), true);

  // Defensive fallback for legacy objects that still carry `reg` instead of `registration`
  const legacyAc = { hex: "A99999", callsign: "UAL1", reg: "N999UA" };
  assert.equal(matchAircraftField(legacyAc, "reg", "N999UA"), true);
  assert.equal(matchAircraftField(legacyAc, "reg", "N999*"), true);
  assert.equal(matchAircraftField(legacyAc, "any", "N999UA"), true);
});

// ---------------------------------------------------------------------------
// 8. Wide-zoom polling gating (shouldPollLiveFlights) and fetch resumption
// ---------------------------------------------------------------------------
test("shouldPollLiveFlights gates polling on active filters or showAll at zoom >= 8", () => {
  resetFlightState();
  state.mapInstance.getZoom = () => 6;

  // Zoom < 8 and no active display criteria -> false
  assert.equal(shouldPollLiveFlights(), false);

  // Active searchChips at wide zoom -> true
  fState.searchChips = [{ id: "c1", field: "reg", value: "N123DL" }];
  assert.equal(shouldPollLiveFlights(), true);
  fState.searchChips = [];

  // Active textFilter at wide zoom -> true (whitespace-only stays false)
  fState.textFilter = "   ";
  assert.equal(shouldPollLiveFlights(), false);
  fState.textFilter = "DAL";
  assert.equal(shouldPollLiveFlights(), true);
  fState.textFilter = "";

  // Preset toggles at wide zoom -> true
  for (const key of ["emergencyOnly", "militaryOnly", "airborneOnly", "groundOnly"]) {
    fState[key] = true;
    assert.equal(shouldPollLiveFlights(), true, `Expected polling enabled when ${key}=true`);
    fState[key] = false;
  }

  // showAll below zoom 8 without active filters -> false
  fState.showAll = true;
  assert.equal(shouldPollLiveFlights(), false);
  fState.showAll = false;

  // Zoom >= 8 with showAll=false and no active filters -> false
  state.mapInstance.getZoom = () => 8;
  assert.equal(shouldPollLiveFlights(), false);

  // Zoom >= 8 with showAll=true -> true
  fState.showAll = true;
  assert.equal(shouldPollLiveFlights(), true);
  fState.showAll = false;
});

test("wide-zoom polling skips automatic fetches and resumes when showAll or a filter is activated on empty/stale data", async () => {
  resetFlightState([]);
  fState.lastFetched = null;
  fState.loading = false;
  fState.autoRefresh = false;

  let currentZoom = 5;
  const mockFlightsGroup = {
    hasLayer: () => false,
    addLayer: () => {},
    clearLayers: () => {}
  };
  state.layerGroups.flights = mockFlightsGroup;
  state.mapInstance = {
    _center: { lat: 33.64, lng: -84.42 },
    getCenter() {
      return this._center;
    },
    getZoom() {
      return currentZoom;
    },
    hasLayer(layer) {
      return layer === mockFlightsGroup;
    },
    on() {},
    off() {},
    closePopup() {}
  };

  const origFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return {
      ok: true,
      async json() {
        return {
          aircraft: [
            { hex: "a10001", callsign: "DAL123", registration: "N123DL", lat: 33.64, lon: -84.42, altitude: 30000 }
          ]
        };
      }
    };
  };

  try {
    // Enabling layer at zoom 5 with no filters must not trigger a fetch
    enableFlightTrackingLayer();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fetchCalls, 0, "enableFlightTrackingLayer should skip fetch at zoom < 8 with no criteria");

    // Panning at zoom 5 with no filters must not trigger a fetch after debounce
    onFlightMapMoveEnd();
    await new Promise((r) => setTimeout(r, 450));
    assert.equal(fetchCalls, 0, "onFlightMapMoveEnd should skip fetch at zoom < 8 with no criteria");

    // Adding a text filter while data is empty at zoom 5 triggers a fetch
    setFlightTextFilter("N123DL");
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(fetchCalls, 1, "setFlightTextFilter should fetch when data is empty");
    assert.equal(fState.data.length, 1);
    assert.equal(fState.data[0].registration, "N123DL");

    // Enabling emergency preset while data is fresh does NOT double-fetch
    toggleFlightEmergencyFilter();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fetchCalls, 1, "fresh data should not trigger redundant fetch on preset toggle");

    // Marking data stale and re-enabling showAll at zoom >= 8 triggers a fetch
    fState.emergencyOnly = false;
    fState.textFilter = "";
    fState.lastFetched = new Date(Date.now());
    skipSeconds(31);
    currentZoom = 9;
    toggleFlightShowAll(true);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(fetchCalls, 2, "toggleFlightShowAll(true) should fetch when data is stale");

    // Adding a wildcard chip while data is stale triggers a fetch
    fState.lastFetched = new Date(Date.now());
    skipSeconds(31);
    addFlightFilterChip("reg", "N123*");
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(fetchCalls, 3, "addFlightFilterChip should fetch when data is stale");
  } finally {
    stopFlightRefresh();
    disableFlightTrackingLayer();
    globalThis.fetch = origFetch;
    state.layerGroups.flights = null;
  }
});

test("zoom-in restores showAll after wide-zoom enable or zoom-out, respects explicit off and filters, and avoids duplicate in-flight fetches", async () => {
  const origFetch = globalThis.fetch;

  const setupMapEnv = (initialZoom) => {
    skipSeconds(31);
    resetFlightState([]);
    fState.lastFetched = null;
    fState.loading = false;
    fState.autoRefresh = false;

    let zoom = initialZoom;
    const mockFlightsGroup = {
      hasLayer: () => false,
      addLayer: () => {},
      clearLayers: () => {}
    };
    state.layerGroups.flights = mockFlightsGroup;
    state.mapInstance = {
      _center: { lat: 33.64, lng: -84.42 },
      getCenter() {
        return this._center;
      },
      getZoom() {
        return zoom;
      },
      hasLayer(layer) {
        return layer === mockFlightsGroup;
      },
      on() {},
      off() {},
      closePopup() {}
    };
    return {
      setZoom(nextZoom) {
        zoom = nextZoom;
      }
    };
  };

  let fetchCalls = 0;
  let fetchDelayMs = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    if (fetchDelayMs > 0) {
      await new Promise((r) => setTimeout(r, fetchDelayMs));
    }
    return {
      ok: true,
      async json() {
        return {
          aircraft: [
            { hex: "a10001", callsign: "DAL123", registration: "N123DL", lat: 33.64, lon: -84.42, altitude: 30000 },
            { hex: "a20002", callsign: "UAL456", registration: "N456UA", lat: 33.7, lon: -84.3, altitude: 25000 }
          ]
        };
      }
    };
  };

  try {
    // 1. Enable at zoom 5, then zoom in to 9 -> restores showAll, fetches once, and filters return aircraft
    {
      fetchCalls = 0;
      fetchDelayMs = 450;
      const env = setupMapEnv(5);

      enableFlightTrackingLayer();
      assert.equal(fState.showAll, false);
      assert.equal(fState.showAllPausedByZoom, true);
      assert.equal(shouldPollLiveFlights(), false);
      assert.equal(fetchCalls, 0);

      // Simulate Leaflet firing zoomend + moveend together while fetch is in-flight
      env.setZoom(9);
      onFlightMapZoomChange();
      onFlightMapMoveEnd();

      assert.equal(fState.showAll, true);
      assert.equal(fState.showAllPausedByZoom, false);
      assert.equal(shouldPollLiveFlights(), true);
      assert.equal(fetchCalls, 1, "zoom-in should trigger fetch when data is empty");

      // Wait past 400ms moveend debounce while first fetch is still loading
      await new Promise((r) => setTimeout(r, 420));
      assert.equal(fetchCalls, 1, "moveend debounce must not duplicate fetch while loading");

      // Wait for first fetch to resolve
      await new Promise((r) => setTimeout(r, 80));
      assert.equal(getFilteredFlights().length, 2);

      stopFlightRefresh();
      disableFlightTrackingLayer();
    }

    // 2. Enable at zoom 9, zoom out to 6, then zoom back in to 9 -> restores showAll
    {
      fetchCalls = 0;
      fetchDelayMs = 0;
      const env = setupMapEnv(9);

      enableFlightTrackingLayer();
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(fState.showAll, true);
      assert.equal(fState.showAllPausedByZoom, false);
      assert.equal(fetchCalls, 1);

      env.setZoom(6);
      onFlightMapZoomChange();
      assert.equal(fState.showAll, false);
      assert.equal(fState.showAllPausedByZoom, true);
      assert.equal(shouldPollLiveFlights(), false);
      assert.equal(getFilteredFlights().length, 0);

      fState.lastFetched = new Date(Date.now());
      skipSeconds(31);
      env.setZoom(9);
      onFlightMapZoomChange();
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(fState.showAll, true);
      assert.equal(fState.showAllPausedByZoom, false);
      assert.equal(shouldPollLiveFlights(), true);
      assert.equal(fetchCalls, 2);
      assert.equal(getFilteredFlights().length, 2);

      stopFlightRefresh();
      disableFlightTrackingLayer();
    }

    // 3. Explicit toggleFlightShowAll(false) stays off after zoom-out and zoom-in, and polling stays idle
    {
      fetchCalls = 0;
      fetchDelayMs = 0;
      const env = setupMapEnv(9);

      enableFlightTrackingLayer();
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(fState.showAll, true);
      assert.equal(fetchCalls, 1);

      toggleFlightShowAll(false);
      assert.equal(fState.showAll, false);
      assert.equal(fState.showAllPausedByZoom, false);
      assert.equal(shouldPollLiveFlights(), false);

      env.setZoom(6);
      onFlightMapZoomChange();
      assert.equal(fState.showAll, false);
      assert.equal(fState.showAllPausedByZoom, false);

      env.setZoom(9);
      onFlightMapZoomChange();
      assert.equal(fState.showAll, false);
      assert.equal(fState.showAllPausedByZoom, false);
      assert.equal(shouldPollLiveFlights(), false);
      assert.equal(fetchCalls, 1, "no idle fetch when user explicitly turned showAll off");

      stopFlightRefresh();
      disableFlightTrackingLayer();
    }

    // 4. Filter activation at wide zoom clears showAllPausedByZoom and prevents automatic showAll restoration
    {
      fetchCalls = 0;
      fetchDelayMs = 0;
      const env = setupMapEnv(5);

      enableFlightTrackingLayer();
      assert.equal(fState.showAll, false);
      assert.equal(fState.showAllPausedByZoom, true);

      setFlightTextFilter("DAL123");
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(fState.showAll, false);
      assert.equal(fState.showAllPausedByZoom, false);
      assert.equal(shouldPollLiveFlights(), true);
      assert.equal(getFilteredFlights().length, 1);

      env.setZoom(9);
      onFlightMapZoomChange();
      assert.equal(fState.showAll, false, "active filter at wide zoom must prevent auto-restoring showAll");
      assert.equal(fState.showAllPausedByZoom, false);
      assert.equal(getFilteredFlights().length, 1);

      stopFlightRefresh();
      disableFlightTrackingLayer();
    }
  } finally {
    stopFlightRefresh();
    disableFlightTrackingLayer();
    globalThis.fetch = origFetch;
    state.layerGroups.flights = null;
  }
});

// ---------------------------------------------------------------------------
// 9. FlightCanvasLayer dedicated flightsPane at z-index 470
// ---------------------------------------------------------------------------
test("FlightCanvasLayer.onAdd lazily creates flightsPane at z-index 470 with pointerEvents none and reuses existing pane", () => {
  const origL = globalThis.L;
  const origFlightsGroup = state.layerGroups.flights;
  state.layerGroups.flights = null;

  globalThis.L = {
    Layer: {
      extend(proto) {
        function MockLayer() {}
        Object.assign(MockLayer.prototype, proto);
        return MockLayer;
      }
    },
    DomUtil: {
      create(tag, className) {
        return {
          tagName: tag.toUpperCase(),
          className,
          style: {},
          parentNode: null,
          getContext() {
            return null;
          }
        };
      }
    }
  };

  try {
    const panes = new Map();
    const createdPaneNames = [];
    const makePaneEl = () => ({
      style: {},
      children: [],
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
      },
      removeChild(child) {
        child.parentNode = null;
        this.children = this.children.filter((c) => c !== child);
      }
    });
    panes.set("overlayPane", makePaneEl());

    const mockMap = {
      getPane(name) {
        return panes.get(name);
      },
      createPane(name) {
        createdPaneNames.push(name);
        const el = makePaneEl();
        panes.set(name, el);
        return el;
      },
      on() {},
      off() {}
    };

    // Case 1: flightsPane does not exist yet -> lazily created at z-index 470, pointerEvents none
    const layer = createFlightCanvasLayer();
    assert.ok(layer);
    layer.onAdd(mockMap);

    assert.deepEqual(createdPaneNames, ["flightsPane"]);
    const flightsPane = panes.get("flightsPane");
    assert.ok(flightsPane);
    assert.equal(flightsPane.style.zIndex, "470");
    assert.equal(flightsPane.style.pointerEvents, "none");
    assert.equal(flightsPane.children.length, 1);
    assert.strictEqual(flightsPane.children[0], layer._canvas);
    assert.equal(layer._canvas.style.zIndex, undefined, "canvas should not set ineffective inline zIndex");
    assert.equal(panes.get("overlayPane").children.length, 0);

    layer.onRemove(mockMap);
    assert.equal(flightsPane.children.length, 0);

    // Case 2: flightsPane already exists -> reused without calling createPane again
    layer.onAdd(mockMap);
    assert.deepEqual(createdPaneNames, ["flightsPane"]);
    assert.equal(flightsPane.children.length, 1);
    layer.onRemove(mockMap);
  } finally {
    globalThis.L = origL;
    state.layerGroups.flights = origFlightsGroup;
  }
});
