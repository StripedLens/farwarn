// web/tests/map_pin_facility_modal.test.js
// Unit tests for web map searched/right-click pin shortcut into #modal-facility.

import test from "node:test";
import assert from "node:assert/strict";

function createFakeElement(id = "") {
  return {
    id,
    value: "",
    innerText: "",
    textContent: "",
    innerHTML: "",
    readOnly: false,
    style: {},
    classList: {
      add() {},
      remove() {},
      contains() {
        return false;
      }
    },
    focus() {},
    setAttribute() {},
    getAttribute() {
      return null;
    },
    removeAttribute() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {}
  };
}

function createFakeDom(ids) {
  const elements = new Map();
  for (const id of ids) {
    elements.set(id, createFakeElement(id));
  }
  const doc = {
    body: { style: {} },
    activeElement: null,
    getElementById(id) {
      return elements.get(id) || null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
    contains() {
      return true;
    }
  };
  return { doc, elements };
}

function createFakeLeaflet() {
  const markers = [];
  const L = {
    divIcon(opts) {
      return { _divIcon: opts };
    },
    latLng(lat, lng) {
      return { lat, lng };
    },
    marker(coords, opts) {
      const m = {
        coords,
        opts,
        addedTo: null,
        popupHtml: "",
        popupOpts: null,
        popupOpen: false,
        addTo(map) {
          this.addedTo = map;
          return this;
        },
        bindPopup(html, pOpts) {
          this.popupHtml = html;
          this.popupOpts = pOpts;
          return this;
        },
        openPopup() {
          this.popupOpen = true;
          return this;
        },
        closePopup() {
          this.popupOpen = false;
          return this;
        }
      };
      markers.push(m);
      return m;
    }
  };
  return { L, markers };
}

function installGlobals({ doc, L }) {
  globalThis.window = {
    location: { origin: "http://localhost:8787" },
    addEventListener() {},
    removeEventListener() {}
  };
  globalThis.document = doc;
  globalThis.L = L;
}

const MODAL_FIELD_IDS = [
  "modal-facility",
  "fac-id",
  "fac-name",
  "fac-group",
  "fac-address",
  "fac-address-clear-btn",
  "fac-address-spinner",
  "address-suggestions-list",
  "fac-city",
  "fac-state",
  "fac-zip",
  "fac-county",
  "fac-lat",
  "fac-lon",
  "fac-wfo",
  "fac-county-fips",
  "fac-zone-ugc",
  "fac-fire-zone",
  "fac-radar",
  "fac-nws-status",
  "fac-modal-title",
  "fac-submit-btn",
  "map-top-search-input",
  "map-top-search-results",
  "map-top-search-clear",
  "map-top-search-spinner"
];

test("searched address pin popup includes Add as Location and prefills facility modal with NWS resolution", async () => {
  const { doc, elements } = createFakeDom(MODAL_FIELD_IDS);
  const { L, markers } = createFakeLeaflet();
  installGlobals({ doc, L });

  const removedLayers = [];
  const viewCalls = [];
  const fakeMap = {
    removeLayer(layer) {
      removedLayers.push(layer);
    },
    setView(coords, zoom, opts) {
      viewCalls.push({ coords, zoom, opts });
    }
  };

  const { state } = await import("../src/core/state.js");
  const mapFacilities = await import("../src/map/facilities.js");
  const adminFacilities = await import("../src/admin/facilities.js");

  state.mapInstance = fakeMap;
  state.authToken = "test-token";
  state.currentFacilities = [];
  state.currentGroups = [{ id: "default:u1", name: "Default Group" }];

  globalThis.window.openAddFacilityModal = adminFacilities.openAddFacilityModal;
  globalThis.window.removeSearchedAddressPin = mapFacilities.removeSearchedAddressPin;

  const fetchCalls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init });
    if (String(url).includes("/api/zones/resolve")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            zones: {
              wfo: "CHS",
              countyFips: "SCC019",
              zoneUgc: "SCZ050",
              fireZone: "SCZ050",
              radarStation: "KCLX",
              countyName: "Charleston"
            }
          };
        }
      };
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return [];
      }
    };
  };

  try {
    const merged = mapFacilities.buildMergedTopSearchList(
      [],
      [
        {
          street: "420 King St",
          city: "Charleston",
          state: "SC",
          zip: "29403",
          county: "Charleston County",
          lat: 32.78761,
          lon: -79.93702
        }
      ]
    );
    assert.equal(merged.length, 1);
    assert.equal(merged[0].street, "420 King St");
    assert.equal(merged[0].city, "Charleston");
    assert.equal(merged[0].state, "SC");
    assert.equal(merged[0].zip, "29403");
    assert.equal(merged[0].county, "Charleston County");

    mapFacilities.renderMapTopSearchResults(merged, "420 King St", false);
    mapFacilities.selectMapTopSearchResult(0);

    assert.equal(markers.length, 1);
    assert.equal(markers[0].popupOpen, true);
    assert.match(markers[0].popupHtml, /Add as Location/);
    assert.match(markers[0].popupHtml, /data-click-action="openFacilityModalFromMapPin"/);
    assert.doesNotMatch(markers[0].popupHtml, /\bonclick=/i);
    assert.equal(viewCalls.length, 1);

    // Click "Add as Location"
    mapFacilities.openFacilityModalFromMapPin();
    assert.equal(markers[0].popupOpen, false);

    // Wait for async resolveLocationMetadata
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(elements.get("modal-facility").style.display, "flex");
    assert.equal(elements.get("fac-address").value, "420 King St");
    assert.equal(elements.get("fac-city").value, "Charleston");
    assert.equal(elements.get("fac-state").value, "SC");
    assert.equal(elements.get("fac-zip").value, "29403");
    assert.equal(elements.get("fac-county").value, "Charleston");
    assert.equal(elements.get("fac-lat").value, "32.78761");
    assert.equal(elements.get("fac-lon").value, "-79.93702");
    assert.equal(elements.get("fac-wfo").value, "CHS");
    assert.equal(elements.get("fac-county-fips").value, "SCC019");
    assert.equal(elements.get("fac-zone-ugc").value, "SCZ050");
    assert.equal(elements.get("fac-fire-zone").value, "SCZ050");
    assert.equal(elements.get("fac-radar").value, "KCLX");
    assert.ok(fetchCalls.some((c) => c.url.includes("/api/zones/resolve?lat=32.78761&lon=-79.93702")));

    // Cleanup pin
    mapFacilities.removeSearchedAddressPin();
    assert.equal(removedLayers.length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("right-click contextmenu pin drops temporary pin, opens prefilled modal, and clears pin on save", async () => {
  const { doc, elements } = createFakeDom(MODAL_FIELD_IDS);
  const { L, markers } = createFakeLeaflet();
  installGlobals({ doc, L });

  const removedLayers = [];
  const fakeMap = {
    removeLayer(layer) {
      removedLayers.push(layer);
    }
  };

  const { state } = await import("../src/core/state.js");
  const mapFacilities = await import("../src/map/facilities.js");
  const adminFacilities = await import("../src/admin/facilities.js");

  state.mapInstance = fakeMap;
  state.authToken = "test-token";
  state.currentFacilities = [];
  state.currentGroups = [{ id: "default:u1", name: "Default Group" }];

  let refreshedMap = false;
  globalThis.window.openAddFacilityModal = adminFacilities.openAddFacilityModal;
  globalThis.window.removeSearchedAddressPin = mapFacilities.removeSearchedAddressPin;
  globalThis.window.loadFacilitiesOnMap = async () => {
    refreshedMap = true;
  };

  let postedBody = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes("/api/zones/resolve")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            zones: {
              wfo: "CAE",
              countyFips: "SCC079",
              zoneUgc: "SCZ028",
              fireZone: "SCZ028",
              radarStation: "KCAE",
              countyName: "Richland"
            }
          };
        }
      };
    }
    if (String(url).includes("/api/facilities") && init.method === "POST") {
      postedBody = JSON.parse(init.body);
      return {
        ok: true,
        status: 201,
        async json() {
          return postedBody;
        }
      };
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return [];
      }
    };
  };

  try {
    mapFacilities.placeContextMenuPin({ lat: 34.00071, lng: -81.03481 });
    assert.equal(markers.length, 1);
    assert.equal(markers[0].popupOpen, true);
    assert.match(markers[0].popupHtml, /34\.00071, -81\.03481/);
    assert.match(markers[0].popupHtml, /Add Location Here/);

    // Click "Add Location Here"
    mapFacilities.openFacilityModalFromMapPin();
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(elements.get("fac-lat").value, "34.00071");
    assert.equal(elements.get("fac-lon").value, "-81.03481");
    assert.equal(elements.get("fac-address").value, "");
    assert.equal(elements.get("fac-wfo").value, "CAE");
    assert.equal(elements.get("fac-county-fips").value, "SCC079");
    assert.equal(elements.get("fac-zone-ugc").value, "SCZ028");
    assert.equal(elements.get("fac-fire-zone").value, "SCZ028");
    assert.equal(elements.get("fac-radar").value, "KCAE");
    assert.equal(elements.get("fac-county").value, "Richland");

    // Fill Facility ID & Name and submit
    elements.get("fac-id").value = "FAC-PIN-1";
    elements.get("fac-name").value = "Columbia Test Site";
    elements.get("fac-group").value = "default:u1";

    await adminFacilities.addFacility({ preventDefault() {} });

    assert.ok(postedBody, "should POST to /api/facilities");
    assert.equal(postedBody.id, "FAC-PIN-1");
    assert.equal(postedBody.name, "Columbia Test Site");
    assert.equal(postedBody.lat, 34.00071);
    assert.equal(postedBody.lon, -81.03481);
    assert.equal(postedBody.wfo, "CAE");
    assert.equal(removedLayers.length, 1, "temporary pin should be removed after save");
    assert.equal(refreshedMap, true, "map markers should refresh after save");
  } finally {
    globalThis.fetch = origFetch;
  }
});
