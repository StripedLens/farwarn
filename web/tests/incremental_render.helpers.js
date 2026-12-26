// web/tests/incremental_render.helpers.js
// Shared deterministic fixtures and minimal browser globals for
// web/tests/incremental_render.test.js and web/tests/incremental_render.bench.js.

export function installMinimalIncrementalRenderGlobals() {
  if (!globalThis.document) {
    globalThis.document = {
      getElementById() {
        return null;
      },
      createElement() {
        return {
          style: {},
          dataset: {},
          classList: {
            add() {},
            remove() {},
            contains() {
              return false;
            }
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
  }
  if (!globalThis.window) {
    globalThis.window = {
      location: { origin: "http://localhost:8787", hostname: "localhost" },
      innerWidth: 1280
    };
  }
  if (!globalThis.localStorage) {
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
  if (!globalThis.L) {
    globalThis.L = {
      divIcon(opts = {}) {
        return { _type: "divIcon", ...opts };
      },
      latLng(lat, lng) {
        return { lat, lng };
      },
      DomEvent: { stopPropagation() {} }
    };
  }
}

export function latLngToLayerPoint([lat, lon]) {
  return {
    x: (lon + 180) * 128,
    y: (90 - lat) * 128
  };
}

export function generateFacilityAlertDataset(numFacilities, numAlerts) {
  const facilities = [];
  for (let i = 0; i < numFacilities; i++) {
    // Spread across continental US with deterministic pseudo-random distribution
    const lat = 25 + ((i * 73.137) % 23);
    const lon = -124 + ((i * 41.913) % 56);
    facilities.push({ id: `fac-${i}`, name: `Facility ${i}`, lat, lon });
  }
  const alerts = [];
  for (let j = 0; j < numAlerts; j++) {
    const affected = [`fac-${(j * 3) % numFacilities}`, `fac-${(j * 7 + 1) % numFacilities}`];
    alerts.push({
      id: `alert-${j}`,
      source: "nws",
      event: "Severe Thunderstorm Warning",
      severity: j % 5 === 0 ? "Extreme" : j % 2 === 0 ? "Severe" : "Moderate",
      affectedFacilityIds: affected
    });
  }
  return { facilities, alerts };
}

export function runBaselineFacilityClustering(facilities, alerts, clusterPx) {
  const clusterPxSq = clusterPx * clusterPx;
  const items = [];
  for (const f of facilities) {
    const activeThreats = alerts.filter((a) => a.affectedFacilityIds && a.affectedFacilityIds.includes(f.id));
    let sevRank = 0;
    let pinColor = "#22c55e";
    let pulseClass = "";
    if (activeThreats.some((a) => a.severity === "Extreme")) {
      sevRank = 3;
      pinColor = "#ef4444";
      pulseClass = "pulse-extreme";
    } else if (activeThreats.some((a) => a.severity === "Severe")) {
      sevRank = 2;
      pinColor = "#f97316";
      pulseClass = "pulse-severe";
    } else if (activeThreats.some((a) => a.severity === "Moderate")) {
      sevRank = 1;
      pinColor = "#eab308";
    }
    const pt = latLngToLayerPoint([f.lat, f.lon]);
    items.push({ f, lat: f.lat, lon: f.lon, pt, sevRank, pinColor, pulseClass, activeThreats });
  }
  const clusters = [];
  for (const item of items) {
    let matched = null;
    for (const c of clusters) {
      const dx = c.centerPt.x - item.pt.x;
      const dy = c.centerPt.y - item.pt.y;
      if (dx * dx + dy * dy <= clusterPxSq) {
        matched = c;
        break;
      }
    }
    if (matched) {
      matched.items.push(item);
      const n = matched.items.length;
      matched.latSum += item.lat;
      matched.lonSum += item.lon;
      matched.avgLat = matched.latSum / n;
      matched.avgLon = matched.lonSum / n;
      matched.centerPt = latLngToLayerPoint([matched.avgLat, matched.avgLon]);
    } else {
      clusters.push({
        items: [item],
        latSum: item.lat,
        lonSum: item.lon,
        avgLat: item.lat,
        avgLon: item.lon,
        centerPt: item.pt,
        maxSevRank: item.sevRank
      });
    }
  }
  return clusters;
}

export function runOptimizedFacilityClustering(
  facilities,
  alerts,
  clusterPx,
  { buildFacilityAlertsIndex, clusterFacilityItems }
) {
  const index = buildFacilityAlertsIndex(alerts);
  const items = [];
  for (const f of facilities) {
    const activeThreats = index.get(String(f.id)) || [];
    let sevRank = 0;
    let pinColor = "#22c55e";
    let pulseClass = "";
    for (let i = 0; i < activeThreats.length; i++) {
      const s = activeThreats[i].severity;
      if (s === "Extreme") {
        sevRank = 3;
        pinColor = "#ef4444";
        pulseClass = "pulse-extreme";
        break;
      } else if (s === "Severe" && sevRank < 2) {
        sevRank = 2;
        pinColor = "#f97316";
        pulseClass = "pulse-severe";
      } else if (s === "Moderate" && sevRank < 1) {
        sevRank = 1;
        pinColor = "#eab308";
      }
    }
    const pt = latLngToLayerPoint([f.lat, f.lon]);
    items.push({ f, lat: f.lat, lon: f.lon, pt, sevRank, pinColor, pulseClass, activeThreats });
  }
  return clusterFacilityItems(items, clusterPx, latLngToLayerPoint);
}

export function makeBenchAlerts(count, verts) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const lat = 25 + (i % 20) * 1.1;
    const lon = -120 + Math.floor(i / 20) * 4.5;
    const ring = [];
    for (let v = 0; v < verts - 1; v++) {
      const angle = (2 * Math.PI * v) / (verts - 1);
      ring.push([Number((lon + 0.25 * Math.cos(angle)).toFixed(5)), Number((lat + 0.25 * Math.sin(angle)).toFixed(5))]);
    }
    ring.push([...ring[0]]);
    out.push({
      id: `urn:alert:${i}`,
      rawId: `raw-${i}`,
      eventKey: `nws:svw:${i}`,
      productId: `prod-${i}`,
      seriesKey: `series-${i}`,
      referencedIds: [],
      source: "nws",
      sourceFeed: "nws",
      event: "Severe Thunderstorm Warning",
      severity: i % 5 === 0 ? "Extreme" : "Severe",
      certainty: "Observed",
      urgency: "Immediate",
      headline: `Severe Thunderstorm Warning ${i}`,
      areaDesc: `County ${i}, ST`,
      effective: "2026-12-22T20:00:00Z",
      onset: "2026-12-22T20:00:00Z",
      sent: "2026-12-22T20:00:00Z",
      time: "2026-12-22T20:00:00Z",
      issued: "2026-12-22T20:00:00Z",
      updated: "2026-12-22T20:05:00Z",
      expires: "2026-12-22T22:00:00Z",
      ends: "2026-12-22T22:00:00Z",
      isBasinWide: false,
      feedStale: false,
      feedUnreachableMins: 0,
      magnitude: null,
      place: null,
      depthKm: null,
      affectedFacilityIds: [`fac-${i % 10}`],
      telemetry: null,
      geometry: { type: "Polygon", coordinates: [ring] }
    });
  }
  return out;
}

export function legacyAlertsFingerprint(alerts) {
  return JSON.stringify(
    alerts.map((a) => ({
      id: a.id,
      rawId: a.rawId,
      eventKey: a.eventKey,
      productId: a.productId,
      seriesKey: a.seriesKey,
      referencedIds: a.referencedIds,
      source: a.source,
      sourceFeed: a.sourceFeed,
      event: a.event,
      severity: a.severity,
      certainty: a.certainty,
      urgency: a.urgency,
      headline: a.headline,
      areaDesc: a.areaDesc,
      effective: a.effective,
      onset: a.onset,
      sent: a.sent,
      time: a.time,
      issued: a.issued,
      updated: a.updated,
      expires: a.expires,
      ends: a.ends,
      isBasinWide: a.isBasinWide,
      feedStale: a.feedStale,
      feedUnreachableMins: a.feedUnreachableMins,
      magnitude: a.magnitude,
      place: a.place,
      depthKm: a.depthKm,
      affectedFacilityIds: a.affectedFacilityIds,
      telemetry: a.telemetry,
      geometry: a.geometry
    }))
  );
}
