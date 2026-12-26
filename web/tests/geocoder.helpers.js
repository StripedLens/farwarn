// web/tests/geocoder.helpers.js
// Shared DOM mocks and provider fixture helpers for
// web/tests/geocoder.test.js and web/tests/geocoder.bench.js.

export class MockClassList {
  constructor(initial = "") {
    this._set = new Set(String(initial).split(/\s+/).filter(Boolean));
  }
  add(...cls) {
    cls.forEach((c) => {
      if (c) this._set.add(c);
    });
  }
  remove(...cls) {
    cls.forEach((c) => {
      if (c) this._set.delete(c);
    });
  }
  contains(c) {
    return this._set.has(c);
  }
  toString() {
    return Array.from(this._set).join(" ");
  }
}

export class MockElement {
  constructor(tagName = "div", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.value = "";
    this.innerHTML = "";
    this.innerText = "";
    this.textContent = "";
    this.style = { display: "" };
    this.classList = new MockClassList();
    this.attributes = new Map();
    this._listeners = new Map();
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k) {
    return this.attributes.get(k) ?? null;
  }
  removeAttribute(k) {
    this.attributes.delete(k);
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  dispatchEvent(type, eventObj = {}) {
    const fns = this._listeners.get(type) || [];
    for (const fn of fns) fn({ target: this, ...eventObj });
  }
  focus() {}
  blur() {}
  contains() {
    return false;
  }
  querySelectorAll() {
    return [];
  }
  querySelector() {
    return null;
  }
}

const DEFAULT_ELEMENT_IDS = [
  "map-top-search-wrapper",
  "map-top-search-input",
  "map-top-search-clear",
  "map-top-search-spinner",
  "map-top-search-results",
  "fac-address",
  "fac-address-clear-btn",
  "fac-address-spinner",
  "address-suggestions-list",
  "fac-city",
  "fac-state",
  "fac-zip",
  "fac-lat",
  "fac-lon",
  "fac-nws-status",
  "modal-facility",
  "progress-modal",
  "progress-bar-fill",
  "progress-percent-text",
  "progress-subtext"
];

export function installGeocoderTestGlobals() {
  const elementsById = new Map();
  function resetDom() {
    elementsById.clear();
    for (const id of DEFAULT_ELEMENT_IDS) {
      elementsById.set(id, new MockElement("div", id));
    }
  }

  resetDom();

  globalThis.document = {
    getElementById(id) {
      return elementsById.get(id) || null;
    },
    createElement(tag) {
      return new MockElement(tag);
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
    addEventListener() {}
  };

  globalThis.window = {
    location: { origin: "http://localhost:8787", hostname: "localhost" },
    innerWidth: 1280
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

  return { elementsById, resetDom };
}

export function makeAbortableDelay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
    }
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

export function makeCensusMatch({
  street = "MAIN",
  suffix = "ST",
  from = "100",
  city = "Columbia",
  stateCode = "SC",
  zip = "29201",
  lat = 34.0007,
  lon = -81.0348
} = {}) {
  return {
    coordinates: { x: lon, y: lat },
    tigerLine: { tigerLineId: "123" },
    addressComponents: {
      fromAddress: from,
      streetName: street,
      suffixType: suffix,
      city,
      state: stateCode,
      zip
    }
  };
}

export function makePhotonFeature({
  housenumber = "100",
  street = "Main St",
  city = "Columbia",
  stateName = "South Carolina",
  countrycode = "US",
  postcode = "29201",
  lat = 34.0008,
  lon = -81.0349
} = {}) {
  return {
    geometry: { coordinates: [lon, lat] },
    properties: {
      housenumber,
      street,
      city,
      state: stateName,
      countrycode,
      postcode
    }
  };
}

export function makeNominatimItem({
  house_number = "100",
  road = "Main St",
  city = "Columbia",
  stateName = "South Carolina",
  country_code = "us",
  postcode = "29201",
  lat = "34.0009",
  lon = "-81.0350"
} = {}) {
  return {
    lat,
    lon,
    address: {
      house_number,
      road,
      city,
      state: stateName,
      country_code,
      postcode
    }
  };
}

export function detectProvider(url) {
  const s = String(url);
  if (s.includes("geocoding.geo.census.gov")) return "census";
  if (s.includes("photon.komoot.io/reverse")) return "photon-reverse";
  if (s.includes("photon.komoot.io")) return "photon";
  if (s.includes("nominatim.openstreetmap.org")) return "nominatim";
  if (s.includes("/api/zones/resolve")) return "zones";
  return "other";
}
