// web/src/core/geocoding.js
// Shared US address geocoding cascade (Census -> Photon -> Nominatim) and candidate normalization.
// Kept DOM-free so Node unit tests can import it directly.

import { isUsJurisdiction, normalizeStateCode } from "./utils.js";

export function normalizeAddressCandidate(provider, item, overrideHouseNum = "") {
  if (!item) return null;
  let lat = 0,
    lon = 0,
    street = "",
    city = "",
    stateCode = "",
    zip = "",
    county = "";

  if (provider === "census") {
    const coords = item.coordinates || {};
    lon = Number(coords.x);
    lat = Number(coords.y);
    const comps = item.addressComponents || {};
    street = [overrideHouseNum || comps.fromAddress || "", comps.preDirection, comps.streetName, comps.suffixType]
      .filter(Boolean)
      .join(" ");
    city = comps.city || "";
    stateCode = comps.state || "";
    zip = comps.zip || "";
  } else if (provider === "nominatim") {
    lat = parseFloat(item.lat);
    lon = parseFloat(item.lon);
    const addr = item.address || {};
    const house = overrideHouseNum || addr.house_number || "";
    const road = addr.road || addr.street || addr.pedestrian || addr.footway || "";
    street = [house, road].filter(Boolean).join(" ");
    city = addr.city || addr.town || addr.village || addr.municipality || "";
    stateCode = normalizeStateCode(addr.state || "");
    zip = addr.postcode || "";
    county = addr.county || "";
  } else if (provider === "photon") {
    const coords = item.geometry?.coordinates || [];
    lon = coords[0];
    lat = coords[1];
    const p = item.properties || {};
    const house = overrideHouseNum || p.housenumber || "";
    let streetName = p.street || "";
    let cityName = p.city || p.town || p.village || "";
    if (
      !cityName &&
      (p.type === "city" ||
        p.type === "town" ||
        p.type === "village" ||
        p.osm_value === "village" ||
        p.osm_value === "town" ||
        p.osm_value === "city")
    ) {
      cityName = p.name || "";
    } else if (!streetName && p.name && p.name !== cityName) {
      streetName = p.name;
    }
    street = [house, streetName].filter(Boolean).join(" ");
    city = cityName;
    stateCode = normalizeStateCode(p.state || "");
    zip = p.postcode || "";
    county = p.county || "";
  }

  const primaryDisplay = [street, city, stateCode].filter(Boolean).join(", ");
  return {
    source: provider,
    lat,
    lon,
    street,
    city,
    state: stateCode,
    zip,
    county,
    primaryDisplay,
    raw: item
  };
}

export async function searchUsAddressCandidates(query, options = {}) {
  const target = typeof query === "string" ? query.trim() : "";
  if (!target) return [];

  const {
    overrideHouseNum = "",
    stopAfterFirst = false,
    maxBeforeFallback = 5,
    photonLimit = 6,
    photonCountryCode = "",
    dedupeKey = null
  } = options;

  const items = [];
  const seenKeys = new Set();
  const hasDedupe = typeof dedupeKey === "function";

  function tryAddFallbackCandidate(norm) {
    if (!norm || !isUsJurisdiction(norm)) return false;
    if (hasDedupe) {
      const key = dedupeKey(norm);
      if (key === null || key === undefined) return false;
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
    }
    items.push(norm);
    return true;
  }

  // 1. Authoritative US Census Geocoder
  try {
    const cRes = await fetch(
      `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(target)}&benchmark=Public_AR_Current&format=json`
    );
    if (cRes.ok) {
      const cData = await cRes.json();
      const matches = cData?.result?.addressMatches || [];
      const censusSlice = stopAfterFirst ? matches.slice(0, 1) : matches.slice(0, 5);
      for (const m of censusSlice) {
        const norm = normalizeAddressCandidate("census", m, overrideHouseNum);
        if (norm && isUsJurisdiction(norm)) {
          if (hasDedupe) {
            const key = dedupeKey(norm);
            if (key !== null && key !== undefined) seenKeys.add(key);
          }
          items.push(norm);
          if (stopAfterFirst) return items;
        }
      }
    }
  } catch {}

  // 2. Photon OSM Geocoder
  if (items.length < maxBeforeFallback) {
    try {
      const photonParams = [`limit=${encodeURIComponent(String(photonLimit))}`];
      if (photonCountryCode) {
        photonParams.push(`countrycode=${encodeURIComponent(photonCountryCode)}`);
      }
      photonParams.push(`q=${encodeURIComponent(target)}`);
      const pRes = await fetch(`https://photon.komoot.io/api/?${photonParams.join("&")}`);
      if (pRes.ok) {
        const pData = await pRes.json();
        for (const f of pData?.features || []) {
          const norm = normalizeAddressCandidate("photon", f, overrideHouseNum);
          if (tryAddFallbackCandidate(norm) && stopAfterFirst) {
            return items;
          }
        }
      }
    } catch {}
  }

  // 3. Fallback Nominatim
  if (items.length < maxBeforeFallback) {
    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=us,pr,vi,gu,mp,as&q=${encodeURIComponent(target)}`,
        {
          headers: { Accept: "application/json" }
        }
      );
      if (nomRes.ok) {
        const nomData = await nomRes.json();
        const nomList = Array.isArray(nomData) ? nomData : [];
        for (const d of nomList) {
          const norm = normalizeAddressCandidate("nominatim", d, overrideHouseNum);
          if (tryAddFallbackCandidate(norm) && stopAfterFirst) {
            return items;
          }
        }
      }
    } catch {}
  }

  return items;
}
