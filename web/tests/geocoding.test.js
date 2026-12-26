// web/tests/geocoding.test.js
// Unit tests for shared US address geocoding cascade and candidate normalization.

import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAddressCandidate, searchUsAddressCandidates } from "../src/core/geocoding.js";

function makeJsonResponse(body, ok = true, status = ok ? 200 : 500) {
  return {
    ok,
    status,
    async json() {
      return body;
    }
  };
}

function makeCensusMatch({
  x = -77.0365,
  y = 38.8977,
  fromAddress = "1600",
  preDirection = "",
  streetName = "Pennsylvania",
  suffixType = "Ave",
  city = "Washington",
  state = "DC",
  zip = "20500"
} = {}) {
  return {
    coordinates: { x, y },
    addressComponents: {
      fromAddress,
      preDirection,
      streetName,
      suffixType,
      city,
      state,
      zip
    }
  };
}

function makePhotonFeature({
  lon = -74.006,
  lat = 40.7128,
  housenumber = "350",
  street = "5th Ave",
  city = "New York",
  state = "New York",
  postcode = "10118",
  county = "New York County",
  countrycode = "US",
  country = "United States",
  name = "",
  type = ""
} = {}) {
  return {
    geometry: { coordinates: [lon, lat] },
    properties: {
      housenumber,
      street,
      city,
      state,
      postcode,
      county,
      countrycode,
      country,
      name,
      type
    }
  };
}

function makeNominatimItem({
  lat = "29.7604",
  lon = "-95.3698",
  house_number = "901",
  road = "Bagby St",
  city = "Houston",
  state = "Texas",
  postcode = "77002",
  county = "Harris County",
  country_code = "us",
  country = "United States"
} = {}) {
  return {
    lat,
    lon,
    address: {
      house_number,
      road,
      city,
      state,
      postcode,
      county,
      country_code,
      country
    }
  };
}

async function withMockFetch(handler, fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;
  try {
    return await fn();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("normalizeAddressCandidate normalizes Census, Photon, Nominatim, and handles null", () => {
  assert.equal(normalizeAddressCandidate("census", null), null);

  const censusNorm = normalizeAddressCandidate(
    "census",
    makeCensusMatch({
      preDirection: "NW",
      fromAddress: "1600",
      streetName: "Pennsylvania",
      suffixType: "Ave"
    }),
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

  const photonNorm = normalizeAddressCandidate(
    "photon",
    makePhotonFeature({
      housenumber: "",
      street: "",
      city: "",
      type: "city",
      name: "Austin",
      state: "Texas"
    })
  );
  assert.equal(photonNorm.source, "photon");
  assert.equal(photonNorm.city, "Austin");
  assert.equal(photonNorm.state, "TX");
  assert.equal(photonNorm.primaryDisplay, "Austin, TX");

  const nomNorm = normalizeAddressCandidate("nominatim", makeNominatimItem(), "905");
  assert.equal(nomNorm.source, "nominatim");
  assert.equal(nomNorm.lat, 29.7604);
  assert.equal(nomNorm.lon, -95.3698);
  assert.equal(nomNorm.street, "905 Bagby St");
  assert.equal(nomNorm.city, "Houston");
  assert.equal(nomNorm.state, "TX");
  assert.equal(nomNorm.zip, "77002");
  assert.equal(nomNorm.county, "Harris County");
});

test("searchUsAddressCandidates short-circuits after Census hit when stopAfterFirst is true", async () => {
  const calls = [];
  await withMockFetch(
    async (url) => {
      calls.push(url);
      if (url.startsWith("https://geocoding.geo.census.gov/")) {
        return makeJsonResponse({ result: { addressMatches: [makeCensusMatch()] } });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    },
    async () => {
      const results = await searchUsAddressCandidates("1600 Pennsylvania Ave, Washington, DC", {
        overrideHouseNum: "1600",
        stopAfterFirst: true,
        maxBeforeFallback: 1,
        photonLimit: 5,
        photonCountryCode: "US"
      });
      assert.equal(calls.length, 1);
      assert.match(calls[0], /^https:\/\/geocoding\.geo\.census\.gov\//);
      assert.equal(results.length, 1);
      assert.equal(results[0].source, "census");
      assert.equal(results[0].primaryDisplay, "1600 Pennsylvania Ave, Washington, DC");
    }
  );
});

test("searchUsAddressCandidates falls back Census -> Photon -> Nominatim in order and passes Photon params", async () => {
  const calls = [];
  await withMockFetch(
    async (url, init) => {
      calls.push({ url, init });
      if (url.startsWith("https://geocoding.geo.census.gov/")) {
        return makeJsonResponse({ result: { addressMatches: [] } });
      }
      if (url.startsWith("https://photon.komoot.io/")) {
        return makeJsonResponse({ features: [] });
      }
      if (url.startsWith("https://nominatim.openstreetmap.org/")) {
        return makeJsonResponse([makeNominatimItem()]);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    },
    async () => {
      const results = await searchUsAddressCandidates("901 Bagby St, Houston, TX", {
        overrideHouseNum: "901",
        stopAfterFirst: true,
        maxBeforeFallback: 1,
        photonLimit: 5,
        photonCountryCode: "US"
      });
      assert.equal(calls.length, 3);
      assert.match(calls[0].url, /^https:\/\/geocoding\.geo\.census\.gov\//);
      assert.equal(
        calls[1].url,
        `https://photon.komoot.io/api/?limit=5&countrycode=US&q=${encodeURIComponent("901 Bagby St, Houston, TX")}`
      );
      assert.match(calls[2].url, /^https:\/\/nominatim\.openstreetmap\.org\/search\?/);
      assert.equal(calls[2].init?.headers?.Accept, "application/json");
      assert.equal(results.length, 1);
      assert.equal(results[0].source, "nominatim");
    }
  );
});

test("searchUsAddressCandidates omits Photon countrycode when photonCountryCode is empty and respects maxBeforeFallback", async () => {
  const calls = [];
  await withMockFetch(
    async (url) => {
      calls.push(url);
      if (url.startsWith("https://geocoding.geo.census.gov/")) {
        return makeJsonResponse({
          result: {
            addressMatches: [
              makeCensusMatch({ fromAddress: "100" }),
              makeCensusMatch({ fromAddress: "102" }),
              makeCensusMatch({ fromAddress: "104" }),
              makeCensusMatch({ fromAddress: "106" }),
              makeCensusMatch({ fromAddress: "108" })
            ]
          }
        });
      }
      throw new Error(`Should not call fallback when Census meets maxBeforeFallback: ${url}`);
    },
    async () => {
      const results = await searchUsAddressCandidates("100 Pennsylvania Ave", {
        stopAfterFirst: false,
        maxBeforeFallback: 5,
        photonLimit: 6
      });
      assert.equal(calls.length, 1);
      assert.equal(results.length, 5);
    }
  );

  const suggestionCalls = [];
  await withMockFetch(
    async (url) => {
      suggestionCalls.push(url);
      if (url.startsWith("https://geocoding.geo.census.gov/")) {
        return makeJsonResponse({ result: { addressMatches: [] } });
      }
      if (url.startsWith("https://photon.komoot.io/")) {
        return makeJsonResponse({ features: [makePhotonFeature()] });
      }
      return makeJsonResponse([]);
    },
    async () => {
      await searchUsAddressCandidates("350 5th Ave", {
        stopAfterFirst: false,
        maxBeforeFallback: 5,
        photonLimit: 6
      });
      assert.equal(suggestionCalls[1], `https://photon.komoot.io/api/?limit=6&q=${encodeURIComponent("350 5th Ave")}`);
    }
  );
});

test("searchUsAddressCandidates filters out non-US jurisdictions and keeps US territories", async () => {
  await withMockFetch(
    async (url) => {
      if (url.startsWith("https://geocoding.geo.census.gov/")) {
        return makeJsonResponse({ result: { addressMatches: [] } });
      }
      if (url.startsWith("https://photon.komoot.io/")) {
        return makeJsonResponse({
          features: [
            makePhotonFeature({
              street: "Champs-Elysees",
              city: "Paris",
              state: "Ile-de-France",
              countrycode: "FR",
              country: "France"
            }),
            makePhotonFeature({
              housenumber: "100",
              street: "Calle Fortaleza",
              city: "San Juan",
              state: "Puerto Rico",
              countrycode: "PR",
              country: "Puerto Rico"
            })
          ]
        });
      }
      return makeJsonResponse([
        makeNominatimItem({
          road: "Baker St",
          city: "London",
          state: "England",
          country_code: "gb",
          country: "United Kingdom"
        })
      ]);
    },
    async () => {
      const results = await searchUsAddressCandidates("100 Fortaleza", {
        stopAfterFirst: false,
        maxBeforeFallback: 5,
        photonLimit: 6
      });
      assert.equal(results.length, 1);
      assert.equal(results[0].city, "San Juan");
      assert.equal(results[0].state, "PR");
    }
  );
});

test("searchUsAddressCandidates swallows per-provider network and HTTP errors and continues cascade", async () => {
  await withMockFetch(
    async (url) => {
      if (url.startsWith("https://geocoding.geo.census.gov/")) {
        throw new Error("Census timeout");
      }
      if (url.startsWith("https://photon.komoot.io/")) {
        return makeJsonResponse({ error: "rate limited" }, false, 429);
      }
      if (url.startsWith("https://nominatim.openstreetmap.org/")) {
        return makeJsonResponse([makeNominatimItem()]);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    },
    async () => {
      const results = await searchUsAddressCandidates("901 Bagby St, Houston, TX", {
        stopAfterFirst: false,
        maxBeforeFallback: 5
      });
      assert.equal(results.length, 1);
      assert.equal(results[0].source, "nominatim");
    }
  );
});

test("searchUsAddressCandidates applies caller dedupeKey across providers and skips null/undefined keys on fallbacks", async () => {
  await withMockFetch(
    async (url) => {
      if (url.startsWith("https://geocoding.geo.census.gov/")) {
        return makeJsonResponse({
          result: {
            addressMatches: [
              makeCensusMatch({
                fromAddress: "350",
                streetName: "5th",
                suffixType: "Ave",
                city: "New York",
                state: "NY",
                zip: "10118"
              })
            ]
          }
        });
      }
      if (url.startsWith("https://photon.komoot.io/")) {
        return makeJsonResponse({
          features: [
            // Duplicate of Census match
            makePhotonFeature({
              housenumber: "350",
              street: "5th Ave",
              city: "New York",
              state: "New York"
            }),
            // Empty display (country-only) -> caller dedupeKey returns null
            makePhotonFeature({
              housenumber: "",
              street: "",
              city: "",
              state: "",
              countrycode: "US",
              country: "United States"
            }),
            // Distinct candidate
            makePhotonFeature({
              housenumber: "350",
              street: "5th Ave",
              city: "Brooklyn",
              state: "New York"
            })
          ]
        });
      }
      if (url.startsWith("https://nominatim.openstreetmap.org/")) {
        return makeJsonResponse([
          // Duplicate of Photon Brooklyn match
          makeNominatimItem({
            house_number: "350",
            road: "5th Ave",
            city: "Brooklyn",
            state: "New York"
          }),
          // Distinct Nominatim match
          makeNominatimItem({
            house_number: "901",
            road: "Bagby St",
            city: "Houston",
            state: "Texas"
          })
        ]);
      }
      return makeJsonResponse([]);
    },
    async () => {
      // Caller style 1: admin suggestions (primaryDisplay.toLowerCase())
      const adminResults = await searchUsAddressCandidates("350 5th Ave", {
        stopAfterFirst: false,
        maxBeforeFallback: 5,
        photonLimit: 6,
        dedupeKey: (cand) => cand.primaryDisplay.toLowerCase()
      });
      assert.deepEqual(
        adminResults.map((r) => `${r.source}:${r.primaryDisplay}`),
        [
          "census:350 5th Ave, New York, NY",
          "photon:",
          "photon:350 5th Ave, Brooklyn, NY",
          "nominatim:901 Bagby St, Houston, TX"
        ]
      );

      // Caller style 2: map top search (returns null when normalized display is empty)
      const mapResults = await searchUsAddressCandidates("350 5th Ave", {
        stopAfterFirst: false,
        maxBeforeFallback: 5,
        photonLimit: 6,
        dedupeKey: (cand) => cand.primaryDisplay.toLowerCase().trim() || null
      });
      assert.deepEqual(
        mapResults.map((r) => `${r.source}:${r.primaryDisplay}`),
        ["census:350 5th Ave, New York, NY", "photon:350 5th Ave, Brooklyn, NY", "nominatim:901 Bagby St, Houston, TX"]
      );
    }
  );
});

test("searchUsAddressCandidates returns empty array for blank or non-string queries without calling fetch", async () => {
  let called = false;
  await withMockFetch(
    async () => {
      called = true;
      return makeJsonResponse({});
    },
    async () => {
      assert.deepEqual(await searchUsAddressCandidates(""), []);
      assert.deepEqual(await searchUsAddressCandidates("   "), []);
      assert.deepEqual(await searchUsAddressCandidates(null), []);
      assert.equal(called, false);
    }
  );
});
