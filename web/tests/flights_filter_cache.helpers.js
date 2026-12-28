// web/tests/flights_filter_cache.helpers.js
// Shared browser globals and deterministic fleet fixtures for
// web/tests/flights_filter_cache.test.js and web/tests/flights_filter_cache.bench.js.

export function installFlightsTestGlobals() {
  globalThis.window = {
    location: { origin: "http://localhost:8787", hostname: "localhost" },
    innerWidth: 1280,
    devicePixelRatio: 1
  };

  globalThis.document = {
    hidden: false,
    getElementById() {
      return null;
    },
    createElement() {
      return {
        width: 0,
        height: 0,
        style: {},
        getContext() {
          return {
            save() {},
            restore() {},
            translate() {},
            scale() {},
            rotate() {},
            beginPath() {},
            moveTo() {},
            lineTo() {},
            closePath() {},
            fill() {},
            stroke() {},
            arc() {},
            clearRect() {},
            setTransform() {},
            drawImage() {}
          };
        }
      };
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
    addEventListener() {}
  };

  globalThis.localStorage = {
    _map: new Map(),
    getItem(k) {
      return this._map.get(k) ?? null;
    },
    setItem(k, v) {
      this._map.set(k, String(v));
    },
    removeItem(k) {
      this._map.delete(k);
    }
  };
}

export function makeSampleAircraft() {
  return [
    {
      hex: "A10001",
      callsign: "DAL123",
      registration: "N123DL",
      type: "B738",
      typeDesc: "Boeing 737-800",
      airline: "Delta Air Lines",
      operator: "DAL",
      squawk: "1200",
      lat: 33.64,
      lon: -84.42,
      altitude: 34000,
      onGround: false,
      speedKts: 450,
      track: 90,
      emergency: false,
      military: false
    },
    {
      hex: "A20002",
      callsign: "UAL456",
      registration: "N456UA",
      type: "A320",
      typeDesc: "Airbus A320",
      airline: "United Airlines",
      operator: "UAL",
      squawk: "7700",
      lat: 41.97,
      lon: -87.9,
      altitude: 12000,
      onGround: false,
      speedKts: 310,
      track: 180,
      emergency: true,
      military: false
    },
    {
      hex: "AE0003",
      callsign: "RCH88",
      registration: "08-8190",
      type: "C17",
      typeDesc: "Boeing C-17 Globemaster",
      airline: "USAF",
      operator: "AMC",
      squawk: "4321",
      lat: 38.8,
      lon: -76.87,
      altitude: 28000,
      onGround: false,
      speedKts: 420,
      track: 270,
      emergency: false,
      military: true
    },
    {
      hex: "A40004",
      callsign: "SWA99",
      registration: "N99SW",
      type: "B737",
      typeDesc: "Boeing 737-700",
      airline: "Southwest Airlines",
      operator: "SWA",
      squawk: "1200",
      lat: 32.85,
      lon: -96.85,
      altitude: 0,
      onGround: true,
      speedKts: 15,
      track: 0,
      emergency: false,
      military: false
    },
    {
      hex: "A50005",
      callsign: "DAL999",
      registration: "N999DL",
      type: "B752",
      typeDesc: "Boeing 757-200",
      airline: "Delta Air Lines",
      operator: "DAL",
      squawk: "7600",
      lat: 33.9,
      lon: -84.1,
      altitude: 18000,
      onGround: false,
      speedKts: 380,
      track: 45,
      emergency: true,
      military: false
    }
  ];
}

export function resetFlightStateFor(state, data = makeSampleAircraft()) {
  const fState = state.flights;
  fState.data = data;
  fState.rawCount = data.length;
  fState.showAll = false;
  fState.showAllPausedByZoom = false;
  fState.textFilter = "";
  fState.searchChips = [];
  fState.matchMode = "or";
  fState.emergencyOnly = false;
  fState.militaryOnly = false;
  fState.airborneOnly = false;
  fState.groundOnly = false;
  fState.sortBy = "callsign";
  state.mapInstance = {
    _center: { lat: 33.64, lng: -84.42 },
    getCenter() {
      return this._center;
    }
  };
}

export function generateFleet(count) {
  const prefixes = ["DAL", "UAL", "AAL", "SWA", "JBU", "NKS", "FFT", "ASA"];
  const types = ["B738", "A320", "B752", "E75L", "CRJ9", "B77W", "A321", "C17"];
  const fleet = new Array(count);
  for (let i = 0; i < count; i++) {
    const p = prefixes[i % prefixes.length];
    fleet[i] = {
      hex: (0xa00000 + i).toString(16).toUpperCase(),
      callsign: `${p}${100 + (i % 900)}`,
      registration: `N${1000 + i}US`,
      type: types[i % types.length],
      typeDesc: `Aircraft ${types[i % types.length]}`,
      airline: `${p} Airlines`,
      operator: p,
      squawk: i % 50 === 0 ? "7700" : "1200",
      lat: 25 + ((i * 17.13) % 23),
      lon: -124 + ((i * 29.71) % 56),
      altitude: (i % 40) * 1000,
      onGround: i % 20 === 0,
      speedKts: 150 + (i % 350),
      track: i % 360,
      emergency: i % 50 === 0,
      military: i % 40 === 0
    };
  }
  return fleet;
}
