// server/src/feeds/usgs.js
// Ponytail: Direct fetch to USGS Earthquakes GeoJSON feed. GMPE physics matching.

import { isEarthquakeImpactful, calculateEarthquakeFeltRadius } from "../engine/physics.js";
import { getFacilityCoords } from "../engine/spatial.js";
import { fetchWithTimeout, FETCH_TIMEOUTS } from "../http.js";
import { FEED_ENDPOINTS, FEED_DEFAULTS, GMPE_CONSTANTS, USGS_SEVERITY_TIERS } from "../pipeline-metadata.js";

export async function fetchUsgsEarthquakes(config, facilities = []) {
  if (config?.feeds?.usgs?.enabled === false) return [];
  const minMag = Number(config.earthquakes?.minMagnitude ?? FEED_DEFAULTS.usgs.minMagnitude);
  const maxAgeMinutes = Number(config.earthquakes?.maxAgeMinutes ?? FEED_DEFAULTS.usgs.maxAgeMinutes);

  const globalCfg = config.earthquakes?.global || {};
  const globalEnabled = Boolean(globalCfg.enabled);
  const globalMinMag = Number(globalCfg.minMagnitude ?? FEED_DEFAULTS.usgs.globalMinMagnitude);

  const url = FEED_ENDPOINTS.usgs;

  const res = await fetchWithTimeout(url, { headers: { Accept: "application/geo+json" } }, FETCH_TIMEOUTS.usgs);
  if (!res.ok) {
    throw new Error(`USGS Earthquakes API error HTTP ${res.status}`);
  }

  const data = await res.json();
  const features = data.features || [];
  const matchedEarthquakes = [];
  const nowMs = Date.now();

  for (const feat of features) {
    const props = feat.properties || {};
    const mag = Number(props.mag);
    if (Number.isNaN(mag)) continue;

    const isGlobalMatch = globalEnabled && mag >= globalMinMag;
    const isRegCandidate = mag >= minMag;

    // Reject quakes that meet neither global threshold nor regional candidate threshold
    if (!isGlobalMatch && !isRegCandidate) continue;

    // Reject earthquakes older than maxAgeMinutes to prevent re-alerting historical quakes
    const quakeTime = Number(props.time || 0);
    if (quakeTime > 0 && nowMs - quakeTime > maxAgeMinutes * 60 * 1000) continue;

    const coords = feat.geometry?.coordinates || [];
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    const depthKm = Number(coords[2] || GMPE_CONSTANTS.defaultDepthKm);
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

    // Filter to US / North America geographic boundaries for regional facility alerts
    const isNorthAmerica =
      (lat >= 15 && lat <= 72 && lon >= -175 && lon <= -50) || (lat >= 18 && lat <= 23 && lon >= -161 && lon <= -154);

    if (!isGlobalMatch && !isNorthAmerica) continue;

    const feltRadiusMiles = calculateEarthquakeFeltRadius(mag, depthKm);
    const impactedFacilities = [];

    if (isNorthAmerica && isRegCandidate) {
      for (const fac of facilities) {
        const facCoords = getFacilityCoords(fac);
        if (!facCoords) continue;

        const evalResult = isEarthquakeImpactful(lat, lon, mag, depthKm, facCoords.lat, facCoords.lon);
        if (evalResult.impacted) {
          impactedFacilities.push({
            facilityId: fac.id,
            name: fac.name,
            distanceMiles: evalResult.distanceMiles,
            feltRadiusMiles: evalResult.feltRadiusMiles
          });
        }
      }
    }

    // Must be either a global qualifying quake or have impacted facilities
    if (!isGlobalMatch && impactedFacilities.length === 0) continue;

    const timeIso = props.time ? new Date(props.time).toISOString() : new Date().toISOString();
    const eventName = isGlobalMatch ? `Global M${mag.toFixed(1)} Major Earthquake` : `M${mag.toFixed(1)} Earthquake`;

    matchedEarthquakes.push({
      id: `usgs:${feat.id}`,
      source: "usgs",
      event: eventName,
      severity:
        mag >= USGS_SEVERITY_TIERS.extremeMinMag
          ? "Extreme"
          : mag >= USGS_SEVERITY_TIERS.severeMinMag
            ? "Severe"
            : mag >= USGS_SEVERITY_TIERS.moderateMinMag
              ? "Moderate"
              : "Minor",
      magnitude: mag,
      depthKm,
      place: props.place || (isGlobalMatch ? "Global Epicenter" : "North America Epicenter"),
      time: timeIso,
      effective: timeIso,
      expires: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      expiresIsSynthetic: true,
      url: props.url || "",
      epicenter: { lat, lon },
      geometry: {
        type: "Point",
        coordinates: [lon, lat]
      },
      coordinates: [lon, lat],
      radiusMiles: feltRadiusMiles,
      feltRadiusMiles,
      isGlobal: isGlobalMatch,
      isBasinWide: isGlobalMatch,
      affectedFacilities: impactedFacilities,
      affectedFacilityIds: impactedFacilities.map((f) => f.facilityId)
    });
  }

  return matchedEarthquakes;
}
