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
const { matchWildcard, matchAircraftField, applyFlightSorting, getFilteredFlights, getFilteredAndSortedFlights } =
  await import("../src/radar/flights.js");

const fState = state.flights;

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
