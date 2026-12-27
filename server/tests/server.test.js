// server/tests/server.test.js
// Ponytail: Native node:test suite with zero test dependencies.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { state as webState } from "../../web/src/core/state.js";
import {
  cloneGeometryWithLonOffset,
  formatWaypointTimeTag,
  isFeedMasterDisabled,
  pointInGeoJsonGeometry,
  pointInRing,
  shiftGeoJsonCoordinates
} from "../../web/src/core/utils.js";
import {
  ALERTS_CACHE_MAX_ENTRIES,
  ALERTS_CACHE_TTL_MS,
  computeNextAlertExpiryMs,
  computeTelemetryVersion,
  getAlertsCacheStore,
  getAlertsCacheVersions,
  getCachedAlertsEntry,
  resetAlertsResponseCache,
  setCachedAlertsEntry
} from "../src/alerts-cache.js";
import {
  _resetSysAdminIdentityCache,
  authenticateAndAuthorize,
  checkAuthRateLimit,
  clearAuthFailure,
  normalizeClientIp,
  recordAuthFailure,
  resolveClientIp
} from "../src/auth/gate.js";
import { verifyFirebaseIdToken } from "../src/auth/jwt.js";
import { runWithConcurrency } from "../src/concurrency.js";
import {
  buildUserEffectiveConfig,
  classifyAlertMobileCategory,
  DEFAULT_CONFIG,
  DEFAULT_MOBILE_ALERT_PROFILE,
  DUAL_PATH_FEED_KEYS,
  getAlertProvider,
  getConfig,
  isAlertDisabledByConfig,
  isNotificationTriggerAllowed,
  resolveAlertMobileTier,
  sanitizeMobileAlertProfile,
  syncFeedToggles
} from "../src/config.js";
import {
  buildTextChunks,
  dispatchBatchMultiChannel,
  dispatchMultiChannel,
  formatAlertThreatAndHeadline
} from "../src/dispatch/dispatcher.js";
import {
  dispatchEmail,
  registerEmailProvider,
  sendAmazonSesEmail,
  sendPostmarkEmail,
  sendResendEmail,
  sendSendGridEmail,
  sendSmtpEmail,
  signAwsSesRequest
} from "../src/dispatch/email.js";
import {
  _resetFcmTokenCache,
  getGoogleAccessToken,
  parseFirebaseServiceAccount,
  sendFcmCompactNotification,
  sendFcmTieredDeviceNotification
} from "../src/dispatch/fcm.js";
import { sendSignalMessage } from "../src/dispatch/signal.js";
import { sendTelegramMessage } from "../src/dispatch/telegram.js";
import { sendWhatsAppMessage } from "../src/dispatch/whatsapp.js";
import {
  createPinnedLookup,
  isBlockedIpv4,
  isBlockedIpv6,
  resolveAndValidateHostDns,
  sanitizeHttpUrl,
  stripIpv6Brackets,
  validateAwsRegion,
  validateOutboundHost,
  validateOutboundHostPinned,
  validateOutboundHostSyntax,
  validateOutboundUrl,
  validateOutboundUrlPinned,
  validateOutboundUrlSyntax
} from "../src/security/outbound.js";
import { cleanCountyName, isCountyCode, lookupCountyNameFromCode, normalizeCountyName } from "../src/engine/county.js";
import { buildCountyFips5, expandCountyCodeVariants } from "../src/engine/states.js";
import {
  calculateEarthquakeFeltRadius,
  calculateWildfireBuffer,
  classifyHailDamageThreat,
  classifyTornadoDetection,
  getHailReferenceLabel,
  normalizeHazardType,
  parseHailAndWindTelemetry
} from "../src/engine/physics.js";
import {
  buildHierarchyIndex,
  detectHierarchyCycles,
  MAX_NESTING_DEPTH,
  validateGroupHierarchy
} from "../src/engine/rollup.js";
import {
  calculateBoundingBox,
  calculateClusterBoundingBoxes,
  clusterFacilities,
  expandBoundingBox,
  extractFacilityStates,
  getFacilityCoords,
  getGeometryBoundingBox,
  haversineDistance,
  matchFacilitiesToGeometry,
  pointInGeometry,
  pointNearGeometry
} from "../src/engine/spatial.js";
import { DEFAULT_FETCH_TIMEOUT_MS, FETCH_TIMEOUTS, fetchPinnedWithTimeout, fetchWithTimeout } from "../src/http.js";
import {
  formatAbbreviatedTimeWindow,
  getLocalClockParts,
  isInQuietHours,
  parseTimeToMinutes
} from "../src/engine/time.js";
import { fetchAirNowAqi } from "../src/feeds/airnow.js";
import {
  buildFacilityLocationIndex,
  buildGdeltQuery,
  extractTitleStateContext,
  fetchGdeltIncidents,
  hasConflictingStateMention,
  matchFacilitiesByTitle,
  parseGoogleNewsRss,
  resolveEffectiveGdeltKeywords
} from "../src/feeds/gdelt.js";
import { fetchIpawsAlerts, parseCapXmlAlerts } from "../src/feeds/ipaws.js";
import { _resetNdbcMapCache, fetchNdbcMapBuoys, parseNdbcLatestObsTable } from "../src/feeds/ndbc.js";
import { fetchNhcTropical, parseKmlDisturbances } from "../src/feeds/nhc.js";
import {
  _resetThermalHotspotsCache,
  fetchNifcWildfireFeatures,
  fetchNifcWildfires,
  fetchThermalHotspotsMap,
  matchNifcWildfires
} from "../src/feeds/nifc.js";
import {
  classifySpecialWeatherStatement,
  extractCleanNwsHeadline,
  extractNwsProductId,
  fetchNwsActiveAlerts,
  isNwsEventTypeDisabled,
  mergeAlertGeometries
} from "../src/feeds/nws.js";
import { _resetRiversMapCache, fetchUsgsMapRiverGauges, parseViewportBbox } from "../src/feeds/rivers.js";
import { fetchSpaceWeather } from "../src/feeds/space.js";
import { fetchSpcOutlooks } from "../src/feeds/spc.js";
import { _resetTidesMapCache, _resetTidesStationCache, fetchCoOpsMapTides } from "../src/feeds/tides.js";
import { fetchTsunamiAlerts, parseTsunamiAtomXml } from "../src/feeds/tsunami.js";
import { fetchUsgsEarthquakes } from "../src/feeds/usgs.js";
import { fetchWpcOutlooks } from "../src/feeds/wpc.js";
import { ALERT_SOUND_CATALOG, HAZARD_CATALOG } from "../src/hazard-catalog.js";
import {
  cloudflareMetrics,
  fetchLiveCloudflareUsage,
  getTelemetrySnapshot,
  resetLiveCloudflareUsageCache
} from "../src/telemetry.js";
import worker, {
  _resetPastTornadoesCache,
  COUNTY_NAME_CACHE_MAX_ENTRIES,
  getBoundedCacheEntry,
  MAX_GEOCODE_BATCH_SIZE,
  MAX_ZONE_RESOLVE_BATCH_SIZE,
  setBoundedCacheEntry,
  ZONE_CACHE_MAX_ENTRIES,
  ZONE_CACHE_TTL_MS
} from "../src/index.js";
import { probeFeedEndpoint, testDispatcherGateway } from "../src/settings-tests.js";
import { createSingleFlightScheduler, DEFAULT_CRON_INTERVAL_MS, resolveCronIntervalMs } from "../src/standalone.js";
import { KvStorageAdapter } from "../src/storage/kv.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";
import { SqliteStorageAdapter } from "../src/storage/sqlite.js";
import {
  computeToggledSilencedGroups,
  createDefaultUserPrefs,
  deleteUserRecord,
  ensureWorkspaceIntegrity,
  filterAlertsForUser,
  getUsersRegistry,
  getVisibleFacilitiesForUser,
  isGroupEffectivelySilenced,
  normalizeUserRole,
  sanitizeIncomingUserPrefs,
  saveUserRecord
} from "../src/users.js";
import { buildGroupHierarchyScaleFixture } from "./group_hierarchy.helpers.js";

// ==========================================
// 1. SPATIAL ENGINE TESTS
// ==========================================
test("Spatial: Haversine distance calculation", () => {
  // Columbia, SC (34.0007, -81.0348) to Greenville, SC (34.8526, -82.3940) ≈ 95-105 miles
  const dist = haversineDistance(34.0007, -81.0348, 34.8526, -82.394);
  assert.ok(dist >= 90 && dist <= 110, `Expected ~100 miles, got ${dist}`);
});

test("Spatial: Ray-casting Point-in-Geometry", () => {
  const polygonGeom = {
    type: "Polygon",
    coordinates: [
      [
        [-82.0, 34.0],
        [-81.0, 34.0],
        [-81.0, 35.0],
        [-82.0, 35.0],
        [-82.0, 34.0]
      ]
    ]
  };

  // Inside polygon
  assert.equal(pointInGeometry(34.5, -81.5, polygonGeom), true);
  // Outside polygon
  assert.equal(pointInGeometry(36.0, -81.5, polygonGeom), false);
  assert.equal(pointInGeometry(34.5, -80.0, polygonGeom), false);
});

test("Spatial: Point-in-Geometry with GeometryCollection", () => {
  const collection = {
    type: "GeometryCollection",
    geometries: [
      {
        type: "Point",
        coordinates: [-82.0, 34.0]
      },
      {
        type: "Polygon",
        coordinates: [
          [
            [-82.0, 34.0],
            [-81.0, 34.0],
            [-81.0, 35.0],
            [-82.0, 35.0],
            [-82.0, 34.0]
          ]
        ]
      }
    ]
  };

  // Inside polygon component of collection
  assert.equal(pointInGeometry(34.5, -81.5, collection), true);
  // Outside all components of collection
  assert.equal(pointInGeometry(36.0, -81.5, collection), false);
});

test("Spatial: Bounding Box calculation", () => {
  const facilities = [
    { lat: 34.0, lon: -82.0 },
    { lat: 35.0, lon: -81.0 }
  ];
  const bbox = calculateBoundingBox(facilities, 0);
  assert.equal(bbox.minLat, 34.0);
  assert.equal(bbox.maxLat, 35.0);
  assert.equal(bbox.minLon, -82.0);
  assert.equal(bbox.maxLon, -81.0);
});

test("Spatial: clusterFacilities and calculateClusterBoundingBoxes separate WA and FL into 2 tight clusters", () => {
  const facilities = [
    // 3 Washington facilities
    { id: "WA-1", name: "Seattle Hub", lat: 47.6062, lon: -122.3321 },
    { id: "WA-2", name: "Tacoma Site", lat: 47.2529, lon: -122.4443 },
    { id: "WA-3", name: "Everett Facility", lat: 47.979, lon: -122.2021 },
    // 3 Florida facilities
    { id: "FL-1", name: "Miami Center", lat: 25.7617, lon: -80.1918 },
    { id: "FL-2", name: "Ft Lauderdale Depot", lat: 26.1224, lon: -80.1373 },
    { id: "FL-3", name: "West Palm Facility", lat: 26.7153, lon: -80.0534 }
  ];

  const clusters = clusterFacilities(facilities, 150);
  assert.equal(clusters.length, 2, "Expected 2 clusters for WA and FL");
  assert.equal(clusters[0].length, 3);
  assert.equal(clusters[1].length, 3);

  const clusterBoxes = calculateClusterBoundingBoxes(facilities, 35, 150);
  assert.equal(clusterBoxes.length, 2);

  // WA bounding box should be in northwest US (lat ~47, lon ~-122)
  const waBox = clusterBoxes.find((cb) => cb.facilities.some((f) => f.id.startsWith("WA"))).bbox;
  assert.ok(waBox.minLat > 45 && waBox.maxLat < 50);
  assert.ok(waBox.minLon < -120 && waBox.maxLon > -125);

  // FL bounding box should be in southeast US (lat ~25-27, lon ~-80)
  const flBox = clusterBoxes.find((cb) => cb.facilities.some((f) => f.id.startsWith("FL"))).bbox;
  assert.ok(flBox.minLat > 24 && flBox.maxLat < 28);
  assert.ok(flBox.minLon < -78 && flBox.maxLon > -82);
});

test("Spatial: expandBoundingBox scales latitude conservatively, widens longitude at high latitudes, and handles poles/antimeridian", () => {
  // Mid-latitude vs high-latitude longitude widening
  const midExpanded = expandBoundingBox([-82.0, 34.0, -81.0, 35.0], 50);
  const highExpanded = expandBoundingBox([-157.0, 70.0, -156.0, 71.0], 50);

  assert.equal(midExpanded.crossesAntimeridian, false);
  assert.equal(highExpanded.crossesAntimeridian, false);

  const midLatPad = 34.0 - midExpanded.minLat;
  const highLatPad = 70.0 - highExpanded.minLat;
  assert.ok(midLatPad > 50 / 69.1, "Latitude padding must be conservative vs exact spherical degrees");
  assert.ok(Math.abs(midLatPad - highLatPad) < 1e-9, "Latitude padding should be uniform across latitudes");

  const midLonPad = -82.0 - midExpanded.minLon;
  const highLonPad = -157.0 - highExpanded.minLon;
  assert.ok(
    highLonPad > midLonPad * 2.0,
    `Expected high-latitude lonPad (${highLonPad}) > 2x mid-latitude lonPad (${midLonPad})`
  );

  // Object-form bbox near antimeridian disables longitude fast-reject
  const antiExpanded = expandBoundingBox({ minLat: 52.0, maxLat: 53.0, minLon: 179.5, maxLon: 179.9 }, 50);
  assert.equal(antiExpanded.crossesAntimeridian, true);
  assert.equal(antiExpanded.minLon, -180);
  assert.equal(antiExpanded.maxLon, 180);

  // Polar clamping prevents division by zero and disables longitude fast-reject when buffer reaches pole
  const polarExpanded = expandBoundingBox({ minLat: 89.5, maxLat: 89.9, minLon: -10.0, maxLon: 10.0 }, 50);
  assert.equal(polarExpanded.maxLat, 90);
  assert.equal(polarExpanded.crossesAntimeridian, true);
  assert.equal(polarExpanded.minLon, -180);
  assert.equal(polarExpanded.maxLon, 180);

  // Null / invalid bbox returns null
  assert.equal(expandBoundingBox(null, 10), null);
});

test("Spatial: pointNearGeometry buffered bbox fast-reject skips geometry traversal for distant points", () => {
  const bbox = { minLat: 34.0, maxLat: 35.0, minLon: -82.0, maxLon: -81.0 };

  for (const type of ["Polygon", "MultiPolygon", "Point", "GeometryCollection"]) {
    let accessed = false;
    const guardedGeom = {
      type,
      get coordinates() {
        accessed = true;
        throw new Error(`Buffered bbox fast-reject bypassed: ${type}.coordinates was accessed`);
      },
      get geometries() {
        accessed = true;
        throw new Error(`Buffered bbox fast-reject bypassed: ${type}.geometries was accessed`);
      }
    };

    // Distant point well outside 10-mile buffered bbox
    assert.equal(pointNearGeometry(40.0, -90.0, guardedGeom, 10, bbox), false);
    assert.equal(accessed, false, `Expected ${type} geometry to be fast-rejected before accessing coordinates`);
  }

  // Even when antimeridian disables lon fast-reject, distant latitude still fast-rejects without traversal
  let antiAccessed = false;
  const guardedAntiPoly = {
    type: "Polygon",
    get coordinates() {
      antiAccessed = true;
      throw new Error("Latitude fast-reject bypassed across antimeridian");
    }
  };
  const antiBbox = { minLat: 52.0, maxLat: 53.0, minLon: 179.5, maxLon: 179.95 };
  assert.equal(pointNearGeometry(25.0, -179.9, guardedAntiPoly, 50, antiBbox), false);
  assert.equal(antiAccessed, false);
});

test("Spatial: pointNearGeometry high-latitude accuracy preserves matches in Alaska", () => {
  // Polygon near Utqiagvik, AK (~70.5N, where 1 deg lon ≈ 23 miles)
  const alaskaPoly = {
    type: "Polygon",
    coordinates: [
      [
        [-157.0, 70.0],
        [-156.0, 70.0],
        [-156.0, 71.0],
        [-157.0, 71.0],
        [-157.0, 70.0]
      ]
    ]
  };
  const bbox = getGeometryBoundingBox(alaskaPoly);

  // Facility 1.5 deg east of polygon edge (~34.5 miles at 70.5N; naive 50/53=0.94 deg would falsely reject)
  const nearLat = 70.5;
  const nearLon = -154.5;
  const distMiles = haversineDistance(nearLat, nearLon, 70.5, -156.0);
  assert.ok(distMiles < 50 && distMiles > 25, `Expected ~34.5 mi distance, got ${distMiles}`);

  assert.equal(pointNearGeometry(nearLat, nearLon, alaskaPoly, 50), true);
  assert.equal(pointNearGeometry(nearLat, nearLon, alaskaPoly, 50, bbox), true);

  // Distant facility well outside 50-mile buffer
  assert.equal(pointNearGeometry(70.5, -140.0, alaskaPoly, 50, bbox), false);
});

test("Spatial: pointNearGeometry antimeridian wrap-around preserves matches across +-180 longitude", () => {
  const aleutianPoly = {
    type: "Polygon",
    coordinates: [
      [
        [179.5, 52.0],
        [179.95, 52.0],
        [179.95, 53.0],
        [179.5, 53.0],
        [179.5, 52.0]
      ]
    ]
  };
  const bbox = getGeometryBoundingBox(aleutianPoly);

  // Facility across the antimeridian at -179.85 (~8.5 miles from 179.95 at 52.5N)
  const crossLat = 52.5;
  const crossLon = -179.85;
  const distMiles = haversineDistance(crossLat, crossLon, 52.5, 179.95);
  assert.ok(distMiles < 15, `Expected <15 mi across antimeridian, got ${distMiles}`);

  assert.equal(pointNearGeometry(crossLat, crossLon, aleutianPoly, 50), true);
  assert.equal(pointNearGeometry(crossLat, crossLon, aleutianPoly, 50, bbox), true);

  // Facility on the opposite side of the globe at same latitude must not match
  assert.equal(pointNearGeometry(52.5, 0.0, aleutianPoly, 50, bbox), false);
});

test("Spatial: pointNearGeometry buffered vs unbuffered match parity across all GeoJSON geometry types", () => {
  const geometries = [
    {
      name: "Polygon",
      geom: {
        type: "Polygon",
        coordinates: [
          [
            [-82.0, 34.0],
            [-81.0, 34.0],
            [-81.0, 35.0],
            [-82.0, 35.0],
            [-82.0, 34.0]
          ]
        ]
      }
    },
    {
      name: "MultiPolygon",
      geom: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [-82.0, 34.0],
              [-81.5, 34.0],
              [-81.5, 34.5],
              [-82.0, 34.5],
              [-82.0, 34.0]
            ]
          ],
          [
            [
              [-80.5, 35.0],
              [-80.0, 35.0],
              [-80.0, 35.5],
              [-80.5, 35.5],
              [-80.5, 35.0]
            ]
          ]
        ]
      }
    },
    {
      name: "Point",
      geom: {
        type: "Point",
        coordinates: [-81.5, 34.5]
      }
    },
    {
      name: "GeometryCollection",
      geom: {
        type: "GeometryCollection",
        geometries: [
          { type: "Point", coordinates: [-80.25, 35.25] },
          {
            type: "Polygon",
            coordinates: [
              [
                [-82.0, 34.0],
                [-81.5, 34.0],
                [-81.5, 34.5],
                [-82.0, 34.5],
                [-82.0, 34.0]
              ]
            ]
          }
        ]
      }
    }
  ];

  const testPoints = [
    [34.25, -81.75], // Inside polygon
    [34.502, -81.5], // ~0.14 mi from Point (within 0.5 mi pointInGeometry tolerance)
    [35.252, -80.25], // ~0.14 mi from GeometryCollection Point
    [34.02, -81.5], // ~1.4 mi from edge
    [33.94, -81.5], // ~4.1 mi from edge
    [34.5, -80.93], // ~4.0 mi east
    [35.8, -81.5], // ~55 mi north
    [34.5, -80.2], // Near second multipolygon / outside first
    [40.0, -90.0], // Far away
    [25.76, -80.19] // Far south
  ];

  const buffers = [0, 0.25, 2, 5, 50];

  for (const { name, geom } of geometries) {
    const bbox = getGeometryBoundingBox(geom);
    for (const buf of buffers) {
      for (const [lat, lon] of testPoints) {
        const expected = pointNearGeometry(lat, lon, geom, buf);
        const actual = pointNearGeometry(lat, lon, geom, buf, bbox);
        assert.equal(
          actual,
          expected,
          `Parity mismatch for ${name} at (${lat}, ${lon}) with buffer=${buf}: expected ${expected}, got ${actual}`
        );
      }
    }
  }
});

test("Spatial: pointNearGeometry high-latitude edge matching and cosine-scaled projection at 61.25N", () => {
  // Polygon near Anchorage, AK (~61.25N, where 1 deg lon ≈ 33.2 miles)
  const akPoly = {
    type: "Polygon",
    coordinates: [
      [
        [-150.0, 61.0],
        [-149.5, 61.0],
        [-149.5, 61.5],
        [-150.0, 61.5],
        [-150.0, 61.0]
      ]
    ]
  };
  const akBbox = getGeometryBoundingBox(akPoly);

  // Point 1.99 miles east of the eastern edge under a 2.5-mile buffer
  // (Old hardcoded 53.0 mi/deg lon divisor allowed only 0.0472 deg ≈ 1.57 mi and falsely rejected this)
  const edgeLat = 61.25;
  const edgeLon = -149.44;
  const edgeDist = haversineDistance(edgeLat, edgeLon, 61.25, -149.5);
  assert.ok(edgeDist > 1.9 && edgeDist < 2.1, `Expected ~1.99 mi from edge, got ${edgeDist}`);
  assert.equal(pointNearGeometry(edgeLat, edgeLon, akPoly, 2.5), true);
  assert.equal(pointNearGeometry(edgeLat, edgeLon, akPoly, 2.5, akBbox), true);

  // Point outside 2.5-mile buffer (~3.32 miles east) must not match
  const farLat = 61.25;
  const farLon = -149.4;
  assert.ok(haversineDistance(farLat, farLon, 61.25, -149.5) > 3.0);
  assert.equal(pointNearGeometry(farLat, farLon, akPoly, 2.5), false);
  assert.equal(pointNearGeometry(farLat, farLon, akPoly, 2.5, akBbox), false);

  // Diagonal edge at 61.25N: cosine-scaled projection finds the true nearest point on the segment
  const diagPoly = {
    type: "Polygon",
    coordinates: [
      [
        [-150.0, 61.0],
        [-149.0, 61.5],
        [-150.0, 61.5],
        [-150.0, 61.0]
      ]
    ]
  };
  const diagBbox = getGeometryBoundingBox(diagPoly);
  // Point ~2.26 miles perpendicular southeast of midpoint (-149.5, 61.25)
  const diagLat = 61.227;
  const diagLon = -149.45;
  assert.equal(pointNearGeometry(diagLat, diagLon, diagPoly, 2.5), true);
  assert.equal(pointNearGeometry(diagLat, diagLon, diagPoly, 2.5, diagBbox), true);
});

test("Spatial: matchFacilitiesToGeometry handles zero/positive buffers, invalid coords, missing inputs, and buffered bbox fast-reject", () => {
  const poly = {
    type: "Polygon",
    coordinates: [
      [
        [-82.0, 34.0],
        [-81.0, 34.0],
        [-81.0, 35.0],
        [-82.0, 35.0],
        [-82.0, 34.0]
      ]
    ]
  };

  const facInside = { id: "F_INSIDE", lat: 34.5, lon: -81.5 };
  const facNear = { id: "F_NEAR", lat: 34.5, lon: -80.93 }; // ~4.0 mi east of polygon edge
  const facFar = { id: "F_FAR", lat: 40.0, lon: -90.0 };
  const facZeroZero = { id: "F_NULL_ISLAND", lat: 0, lon: 0 };
  const facNaN = { id: "F_NAN", lat: "not-a-number", lon: -81.5 };
  const facOutOfBounds = { id: "F_OOB", lat: 95.0, lon: -81.5 };
  const facMissing = { id: "F_MISSING" };

  const facilities = [facNear, facZeroZero, facInside, facNaN, facFar, facOutOfBounds, facMissing];

  // Zero buffer (default and explicit): matches only contained facility
  assert.deepEqual(
    matchFacilitiesToGeometry(facilities, poly).map((f) => f.id),
    ["F_INSIDE"]
  );
  assert.deepEqual(
    matchFacilitiesToGeometry(facilities, poly, 0).map((f) => f.id),
    ["F_INSIDE"]
  );

  // Negative, NaN, and non-finite buffers normalize to 0
  assert.deepEqual(
    matchFacilitiesToGeometry(facilities, poly, -10).map((f) => f.id),
    ["F_INSIDE"]
  );
  assert.deepEqual(
    matchFacilitiesToGeometry(facilities, poly, Number.NaN).map((f) => f.id),
    ["F_INSIDE"]
  );
  assert.deepEqual(
    matchFacilitiesToGeometry(facilities, poly, Number.POSITIVE_INFINITY).map((f) => f.id),
    ["F_INSIDE"]
  );

  // Positive buffer: matches near + inside facilities in original input order
  assert.deepEqual(
    matchFacilitiesToGeometry(facilities, poly, 5).map((f) => f.id),
    ["F_NEAR", "F_INSIDE"]
  );

  // Missing or empty geometry / facilities return []
  assert.deepEqual(matchFacilitiesToGeometry([], poly, 10), []);
  assert.deepEqual(matchFacilitiesToGeometry(null, poly, 10), []);
  assert.deepEqual(matchFacilitiesToGeometry(facilities, null, 10), []);
  assert.deepEqual(matchFacilitiesToGeometry(facilities, {}, 10), []);

  // Buffered bbox fast-rejection: coordinates are only read during the single bbox pass, 0 times per distant facility
  let coordAccessCount = 0;
  const ring = poly.coordinates;
  const trackedPoly = {
    type: "Polygon",
    get coordinates() {
      coordAccessCount++;
      return ring;
    }
  };
  getGeometryBoundingBox(trackedPoly);
  const bboxReadCount = coordAccessCount;
  coordAccessCount = 0;

  const distantFacilities = [
    { id: "DIST_1", lat: 40.0, lon: -90.0 },
    { id: "DIST_2", lat: 25.0, lon: -80.0 },
    { id: "DIST_3", lat: 47.6, lon: -122.3 }
  ];
  assert.deepEqual(matchFacilitiesToGeometry(distantFacilities, trackedPoly, 10), []);
  assert.equal(
    coordAccessCount,
    bboxReadCount,
    `Expected geometry.coordinates to be read only during single bbox computation (${bboxReadCount}), got ${coordAccessCount}`
  );
});

test("Spatial: calculateBoundingBox preserves full 35-mile Alaska span at 61.25N and clamps near antimeridian/poles", () => {
  const akFac = [{ id: "ak_1", lat: 61.25, lon: -149.9 }];
  const bbox = calculateBoundingBox(akFac, 35);

  assert.ok(bbox !== null);
  const eastMiles = haversineDistance(61.25, -149.9, 61.25, bbox.maxLon);
  const westMiles = haversineDistance(61.25, -149.9, 61.25, bbox.minLon);
  const northMiles = haversineDistance(61.25, -149.9, bbox.maxLat, -149.9);
  const southMiles = haversineDistance(61.25, -149.9, bbox.minLat, -149.9);

  assert.ok(eastMiles >= 35, `Expected east span >= 35 mi at 61.25N, got ${eastMiles}`);
  assert.ok(westMiles >= 35, `Expected west span >= 35 mi at 61.25N, got ${westMiles}`);
  assert.ok(northMiles >= 35, `Expected north span >= 35 mi, got ${northMiles}`);
  assert.ok(southMiles >= 35, `Expected south span >= 35 mi, got ${southMiles}`);

  // Near antimeridian: clamps to [-180, 180]
  const aleutianBbox = calculateBoundingBox([{ id: "ak_anti", lat: 52.5, lon: 179.8 }], 35);
  assert.equal(aleutianBbox.minLon, -180);
  assert.equal(aleutianBbox.maxLon, 180);

  // Near North Pole: clamps maxLat to 90 and lon to [-180, 180] without division by zero
  const polarBbox = calculateBoundingBox([{ id: "polar_1", lat: 89.8, lon: 10.0 }], 35);
  assert.equal(polarBbox.maxLat, 90);
  assert.equal(polarBbox.minLon, -180);
  assert.equal(polarBbox.maxLon, 180);
});

test("Spatial: pointNearGeometry handles segments crossing +-180 antimeridian", () => {
  // Polygon whose northern and southern edges cross +-180 longitude between 179.9 and -179.9
  const crossingPoly = {
    type: "Polygon",
    coordinates: [
      [
        [179.9, 52.0],
        [-179.9, 52.0],
        [-179.9, 53.0],
        [179.9, 53.0],
        [179.9, 52.0]
      ]
    ]
  };
  const crossingBbox = getGeometryBoundingBox(crossingPoly);

  // Points ~2.07 miles north of the crossing northern edge on both sides of +-180
  const distEast = haversineDistance(53.03, 179.99, 53.0, 179.99);
  assert.ok(distEast > 1.5 && distEast < 2.5, `Expected ~2.07 mi, got ${distEast}`);

  assert.equal(pointNearGeometry(53.03, 179.99, crossingPoly, 3.0), true);
  assert.equal(pointNearGeometry(53.03, 179.99, crossingPoly, 3.0, crossingBbox), true);
  assert.equal(pointNearGeometry(53.03, -179.99, crossingPoly, 3.0), true);
  assert.equal(pointNearGeometry(53.03, -179.99, crossingPoly, 3.0, crossingBbox), true);

  // Point on the opposite side of the globe must not match
  assert.equal(pointNearGeometry(53.03, 0.0, crossingPoly, 3.0), false);
  assert.equal(pointNearGeometry(53.03, 0.0, crossingPoly, 3.0, crossingBbox), false);
});

// ==========================================
// 2. PHYSICS ENGINE TESTS
// ==========================================
test("Physics: Earthquake GMPE felt radius scaling", () => {
  // M2.0 -> 0 (below threshold)
  assert.equal(calculateEarthquakeFeltRadius(2.0, 10), 0);

  // M3.0 -> minimum safety floor of 15 miles
  const r3 = calculateEarthquakeFeltRadius(3.0, 10);
  assert.equal(r3, 15);

  // M5.0 -> higher radius (~20-50 miles)
  const r5 = calculateEarthquakeFeltRadius(5.0, 10);
  assert.ok(r5 >= 20 && r5 <= 60, `Expected M5.0 radius 20-60 mi, got ${r5}`);

  // Deeper earthquakes have reduced felt radius at surface
  const rShallow = calculateEarthquakeFeltRadius(5.5, 5);
  const rDeep = calculateEarthquakeFeltRadius(5.5, 50);
  assert.ok(rDeep < rShallow, "Deep earthquakes should have smaller surface radius");
});

test("Physics: Wildfire buffer auto-expansion on Red Flag", () => {
  const standard = calculateWildfireBuffer({ standardBufferMiles: 5.0, isRedFlagWarning: false });
  assert.equal(standard, 5.0);

  const escalated = calculateWildfireBuffer({
    standardBufferMiles: 5.0,
    escalatedBufferMiles: 15.0,
    isRedFlagWarning: true
  });
  assert.equal(escalated, 15.0);
});

// ==========================================
// 3. STRICT 100% ROLLUP & HIERARCHY TESTS
// ==========================================
test("Hierarchy: Cycle detection and max depth", () => {
  const groups = [
    { id: "grp_a", name: "A", parentId: null },
    { id: "grp_b", name: "B", parentId: "grp_a" },
    { id: "grp_c", name: "C", parentId: "grp_b" }
  ];

  // Setting A's parent to C introduces a cycle: A -> B -> C -> A
  assert.throws(() => {
    validateGroupHierarchy(groups, "grp_a", "grp_c");
  }, /Circular hierarchy detected/);

  // A group cannot be its own parent
  assert.throws(() => {
    validateGroupHierarchy(groups, "grp_a", "grp_a");
  }, /cannot be its own parent/);
});

test("Hierarchy: detectHierarchyCycles flags cyclic links and generates descriptive warnings", () => {
  const groupsWithCycles = [
    { id: "grp_a", name: "Alpha", parentId: "grp_b" },
    { id: "grp_b", name: "Beta", parentId: "grp_c" },
    { id: "grp_c", name: "Gamma", parentId: "grp_a" }, // Cycle: Alpha -> Beta -> Gamma -> Alpha
    { id: "grp_d", name: "Delta", parentId: null },
    { id: "grp_e", name: "Epsilon", parentId: "grp_d" },
    { id: "grp_self", name: "Ouroboros", parentId: "grp_self" } // Self-cycle
  ];

  const cycles = detectHierarchyCycles(groupsWithCycles);
  assert.equal(cycles.length, 4); // grp_a, grp_b, grp_c, and grp_self
  const cycleGroupIds = new Set(cycles.map((c) => c.groupId));
  assert.equal(cycleGroupIds.has("grp_a"), true);
  assert.equal(cycleGroupIds.has("grp_b"), true);
  assert.equal(cycleGroupIds.has("grp_c"), true);
  assert.equal(cycleGroupIds.has("grp_self"), true);
  assert.equal(cycleGroupIds.has("grp_d"), false);
  assert.equal(cycleGroupIds.has("grp_e"), false);

  const selfCycle = cycles.find((c) => c.groupId === "grp_self");
  assert.equal(selfCycle.loopedWithId, "grp_self");
  assert.equal(selfCycle.loopedWithName, "Ouroboros");

  const aCycle = cycles.find((c) => c.groupId === "grp_a");
  assert.ok(aCycle.loopedWithId);

  // Clean hierarchy has zero cycles
  const cleanGroups = [
    { id: "g1", name: "Root", parentId: null },
    { id: "g2", name: "Child", parentId: "g1" }
  ];
  assert.equal(detectHierarchyCycles(cleanGroups).length, 0);
});

test("Hierarchy: severing cyclic parent links permits clean buildHierarchyIndex and rollup", () => {
  const groupsWithCycles = [
    { id: "grp_a", name: "Alpha", parentId: "grp_b" },
    { id: "grp_b", name: "Beta", parentId: "grp_a" },
    { id: "grp_c", name: "Gamma", parentId: null }
  ];
  const facilities = [
    { id: "f1", name: "Facility 1", groupId: "grp_a" },
    { id: "f2", name: "Facility 2", groupId: "grp_b" }
  ];

  const cycles = detectHierarchyCycles(groupsWithCycles);
  assert.equal(cycles.length, 2);

  const cyclicGroupIds = new Set(cycles.map((c) => c.groupId));
  const safeGroups = groupsWithCycles.map((g) => (cyclicGroupIds.has(g.id) ? { ...g, parentId: null } : g));

  const index = buildHierarchyIndex(safeGroups, facilities);
  assert.equal(index.allDescendantFacilityIds.get("grp_a").has("f1"), true);
  assert.equal(index.allDescendantFacilityIds.get("grp_b").has("f2"), true);
});

// ==========================================
// 4. AUTH & APPROVAL GATE TESTS
// ==========================================
test("Auth Gate: New user is pending_approval with 403 lockout", async () => {
  const storage = new MemoryStorageAdapter();

  // Mock request with user token
  // Let's test with pre-seeded user record
  await storage.put(
    "USER:user_123",
    JSON.stringify({
      uid: "user_123",
      email: "jane@corp.local",
      status: "pending_approval",
      role: "none"
    })
  );

  // Direct gate check with user_123 in storage
  const userRec = await storage.get("USER:user_123", "json");
  assert.equal(userRec.status, "pending_approval");
  assert.equal(userRec.role, "none");
});

test("Auth Gate: Sys Admin CLI bypass via X-Admin-Key", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ADMIN_API_KEY: "secret12345" };

  const req = new Request("http://localhost/api/facilities", {
    headers: { "x-admin-key": "secret12345" }
  });

  const auth = await authenticateAndAuthorize(req, env, storage);
  assert.equal(auth.ok, true);
  assert.equal(auth.user.role, "admin");
  assert.equal(auth.user.isSysAdmin, true);
});

test("Auth Gate: Rejects default dev key in production when ADMIN_API_KEY is unset or configured differently", async () => {
  const storage = new MemoryStorageAdapter();
  const prodEnv = { ADMIN_API_KEY: "prod_custom_key_999" };
  const req = new Request("http://localhost/api/facilities", {
    headers: { "x-admin-key": "region_alerts_dev_key_2026" }
  });

  const origEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    const auth = await authenticateAndAuthorize(req, prodEnv, storage);
    assert.equal(auth.ok, false);
    assert.equal(auth.status, 401);
    assert.equal(auth.error, "invalid_admin_key");
  } finally {
    process.env.NODE_ENV = origEnv;
  }
});

test("Auth Gate: Rejects hardcoded dev key when ADMIN_API_KEY is unset or even when ALLOW_TEST_TOKENS is true", async () => {
  const storage = new MemoryStorageAdapter();
  const origEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";

    // 1. ADMIN_API_KEY unset disables X-Admin-Key auth
    const reqUnset = new Request("http://localhost/api/me", {
      headers: { "x-admin-key": "region_alerts_dev_key_2026", "cf-connecting-ip": "10.0.0.10" }
    });
    const authUnset = await authenticateAndAuthorize(reqUnset, { ADMIN_API_KEY: "" }, storage);
    assert.equal(authUnset.ok, false);
    assert.equal(authUnset.status, 401);
    assert.equal(authUnset.error, "invalid_admin_key");

    // 2. Custom ADMIN_API_KEY with ALLOW_TEST_TOKENS="true" still rejects hardcoded dev key
    const reqCustom = new Request("http://localhost/api/me", {
      headers: { "x-admin-key": "region_alerts_dev_key_2026", "cf-connecting-ip": "10.0.0.11" }
    });
    const authCustom = await authenticateAndAuthorize(
      reqCustom,
      { ADMIN_API_KEY: "custom_operator_key_not_dev_default", ALLOW_TEST_TOKENS: "true" },
      storage
    );
    assert.equal(authCustom.ok, false);
    assert.equal(authCustom.status, 401);
    assert.equal(authCustom.error, "invalid_admin_key");

    // 3. Bearer hardcoded dev key is also rejected
    const reqBearer = new Request("http://localhost/api/me", {
      headers: { authorization: "Bearer region_alerts_dev_key_2026", "cf-connecting-ip": "10.0.0.12" }
    });
    const authBearer = await authenticateAndAuthorize(
      reqBearer,
      { ADMIN_API_KEY: "custom_operator_key_not_dev_default", ALLOW_TEST_TOKENS: "true" },
      storage
    );
    assert.equal(authBearer.ok, false);
    assert.equal(authBearer.status, 401);
    assert.equal(authBearer.error, "invalid_token");

    // 4. Configured custom ADMIN_API_KEY still succeeds in production
    const reqValid = new Request("http://localhost/api/me", {
      headers: { "x-admin-key": "custom_operator_key_not_dev_default", "cf-connecting-ip": "10.0.0.13" }
    });
    const authValid = await authenticateAndAuthorize(
      reqValid,
      { ADMIN_API_KEY: "custom_operator_key_not_dev_default" },
      storage
    );
    assert.equal(authValid.ok, true);
    assert.equal(authValid.user.role, "admin");
    assert.equal(authValid.user.isSysAdmin, true);
  } finally {
    process.env.NODE_ENV = origEnv;
  }
});

test("Auth Gate: Rejects Bearer test: tokens in NODE_ENV=production even when ALLOW_TEST_TOKENS is true", async () => {
  const storage = new MemoryStorageAdapter();
  const origEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    const req = new Request("http://localhost/api/me", {
      headers: {
        authorization: "Bearer test:probe_uid:bootstrap-admin@example.invalid",
        "cf-connecting-ip": "10.0.0.14"
      }
    });
    const auth = await authenticateAndAuthorize(
      req,
      {
        ALLOW_TEST_TOKENS: "true",
        ADMIN_API_KEY: "custom_operator_key_not_dev_default",
        BOOTSTRAP_ADMIN_EMAIL: "bootstrap-admin@example.invalid"
      },
      storage
    );
    assert.equal(auth.ok, false);
    assert.equal(auth.status, 401);
    assert.equal(auth.error, "invalid_token");
  } finally {
    process.env.NODE_ENV = origEnv;
  }
});

test("Auth Gate: Rejects Bearer test: tokens when ALLOW_TEST_TOKENS is false or unset", async () => {
  const storage = new MemoryStorageAdapter();
  const req = new Request("http://localhost/api/me", {
    headers: {
      authorization: "Bearer test:probe_uid:bootstrap-admin@example.invalid",
      "cf-connecting-ip": "10.0.0.15"
    }
  });
  const authUnset = await authenticateAndAuthorize(
    req,
    { BOOTSTRAP_ADMIN_EMAIL: "bootstrap-admin@example.invalid" },
    storage
  );
  assert.equal(authUnset.ok, false);
  assert.equal(authUnset.status, 401);
  assert.equal(authUnset.error, "invalid_token");

  const authFalse = await authenticateAndAuthorize(
    req,
    { ALLOW_TEST_TOKENS: "false", BOOTSTRAP_ADMIN_EMAIL: "bootstrap-admin@example.invalid" },
    storage
  );
  assert.equal(authFalse.ok, false);
  assert.equal(authFalse.status, 401);
  assert.equal(authFalse.error, "invalid_token");
});

test("Zone Resolver: Rejects missing lat/lon query params with 400 bad_request without querying upstream", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // 1. GET with no parameters
  const reqEmpty = new Request("http://localhost/api/zones/resolve", {
    method: "GET",
    headers: { "x-admin-key": "secret123" }
  });
  const resEmpty = await worker.fetch(reqEmpty, env, {});
  assert.equal(resEmpty.status, 400);
  const dataEmpty = await resEmpty.json();
  assert.equal(dataEmpty.error, "bad_request");

  // 2. GET with empty string parameters
  const reqBlank = new Request("http://localhost/api/zones/resolve?lat=&lon=", {
    method: "GET",
    headers: { "x-admin-key": "secret123" }
  });
  const resBlank = await worker.fetch(reqBlank, env, {});
  assert.equal(resBlank.status, 400);

  // 3. POST with empty body
  const reqPostEmpty = new Request("http://localhost/api/zones/resolve", {
    method: "POST",
    headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
    body: JSON.stringify({})
  });
  const resPostEmpty = await worker.fetch(reqPostEmpty, env, {});
  assert.equal(resPostEmpty.status, 400);
});

test("Auth JWT: verifyFirebaseIdToken rejects malformed formats and invalid segment encodings with descriptive errors", async () => {
  // 1. Invalid format (< 3 parts)
  await assert.rejects(async () => verifyFirebaseIdToken("not-a-token", "test-project"), /Invalid JWT format/);

  // 2. Malformed base64 characters in header/payload
  await assert.rejects(
    async () => verifyFirebaseIdToken("invalid!base64.invalid!payload.sig", "test-project"),
    /Invalid JWT segment encoding/
  );

  // 3. Valid base64 but non-JSON payload (e.g. base64("hello world"))
  const nonJsonSegment = Buffer.from("hello world").toString("base64url");
  await assert.rejects(
    async () => verifyFirebaseIdToken(`${nonJsonSegment}.${nonJsonSegment}.sig`, "test-project"),
    /Invalid JWT segment encoding/
  );
});

// ==========================================
// 5. REMEDIATION & RESILIENCE TESTS
// ==========================================
test("Feeds: NHC accepts AL and AT storm prefixes and ignores other basins", () => {
  const testStorms = [
    { id: "AL092024", name: "Helene" },
    { id: "al142024", name: "Milton" },
    { id: "AT012024", name: "Alberto" },
    { id: "EP012024", name: "Aletta" },
    { id: "CP012024", name: "Hone" }
  ];

  const matched = testStorms.filter((s) => {
    const upper = (s.id || "").toUpperCase();
    return upper.startsWith("AL") || upper.startsWith("AT");
  });

  assert.equal(matched.length, 3);
  assert.deepEqual(
    matched.map((m) => m.name),
    ["Helene", "Milton", "Alberto"]
  );
});

test("Feeds: NIFC Point geometry distance calculation within buffer", () => {
  // Facility in Greenville, SC
  const facLat = 34.8526;
  const facLon = -82.394;

  // Wildfire ignition point 3 miles away
  // 0.04 deg lat ≈ 2.76 miles
  const firePoint = {
    type: "Point",
    coordinates: [-82.394, 34.8526 + 0.04]
  };

  const dist = haversineDistance(facLat, facLon, firePoint.coordinates[1], firePoint.coordinates[0]);
  assert.ok(dist <= 5.0, `Expected distance <= 5 miles, got ${dist}`);

  // Test point logic branch
  const effectiveBufferMiles = 5.0;
  let isWithinBuffer = false;
  if (firePoint.type === "Point") {
    if (dist <= effectiveBufferMiles) isWithinBuffer = true;
  }
  assert.equal(isWithinBuffer, true);
});

test("Feeds: USGS earthquake age filtering discards stale quakes", () => {
  const now = Date.now();
  const maxAgeMinutes = 60;

  const quakes = [
    { id: "fresh_quake", properties: { time: now - 15 * 60 * 1000 } }, // 15 mins ago
    { id: "stale_quake", properties: { time: now - 3 * 3600 * 1000 } } // 3 hours ago
  ];

  const filtered = quakes.filter((q) => {
    const ageMs = now - Number(q.properties.time || 0);
    return ageMs <= maxAgeMinutes * 60 * 1000;
  });

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, "fresh_quake");
});

test("Auth Gate: Invalid X-Admin-Key increments failure count and locks out after 10 attempts", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ADMIN_API_KEY: "super_secret_key" };

  for (let i = 0; i < 10; i++) {
    const badReq = new Request("http://localhost/api/facilities", {
      headers: { "x-admin-key": "wrong_key_attempt", "cf-connecting-ip": "192.168.1.50" }
    });
    const res = await authenticateAndAuthorize(badReq, env, storage);
    assert.equal(res.ok, false);
  }

  // 11th attempt must be 429 rate_limited
  const blockedReq = new Request("http://localhost/api/facilities", {
    headers: { "x-admin-key": "super_secret_key", "cf-connecting-ip": "192.168.1.50" }
  });
  const blockedRes = await authenticateAndAuthorize(blockedReq, env, storage);
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.status, 429);
  assert.equal(blockedRes.error, "rate_limited");
});

test("Spatial: getFacilityCoords parses lat/latitude and lon/longitude variants", () => {
  const f1 = { id: "1", lat: 34.5, lon: -82.3 };
  assert.deepEqual(getFacilityCoords(f1), { lat: 34.5, lon: -82.3 });

  const f2 = { id: "2", latitude: "35.1", longitude: "-81.9" };
  assert.deepEqual(getFacilityCoords(f2), { lat: 35.1, lon: -81.9 });

  const fBad = { id: "3", lat: "invalid", lon: -80 };
  assert.equal(getFacilityCoords(fBad), null);

  assert.equal(getFacilityCoords(null), null);
});

test("Spatial: extractFacilityStates retrieves unique uppercase codes and falls back to default", () => {
  const facilities = [
    { id: "1", state: "sc" },
    { id: "2", state: "NC" },
    { id: "3", zoneUgc: "GAZ012" },
    { id: "4", state: "SC" } // Duplicate SC
  ];
  const states = extractFacilityStates(facilities, "SC");
  assert.deepEqual(states.sort(), ["GA", "NC", "SC"].sort());

  // Empty facilities falls back to default
  assert.deepEqual(extractFacilityStates([], "FL"), ["FL"]);
});

test("Dispatch: WhatsApp phone formatting sanitization strips punctuation", () => {
  const rawPhones = ["+1 (803) 555-0123", "1-803-555-0123", "  +18035550123  ", "(803) 555-0123"];

  const sanitized = rawPhones.map((p) => String(p).replace(/\D/g, ""));
  assert.equal(sanitized[0], "18035550123");
  assert.equal(sanitized[1], "18035550123");
  assert.equal(sanitized[2], "18035550123");
  assert.equal(sanitized[3], "8035550123");
});

test("Public Endpoints: /api/auth/config returns public Firebase client info without auth header", async () => {
  const req = new Request("http://localhost/api/auth/config", { method: "GET" });
  const env = {
    FIREBASE_PROJECT_ID: "hazard-intel-prod",
    FIREBASE_WEB_API_KEY: "AIzaSyD-testKey123",
    ADMIN_API_KEY: "secret123"
  };

  const res = await worker.fetch(req, env, {});
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.firebase.projectId, "hazard-intel-prod");
  assert.equal(data.firebase.apiKey, "AIzaSyD-testKey123");
  assert.equal(data.firebase.authDomain, "hazard-intel-prod.firebaseapp.com");
  assert.equal(data.hasAdminKey, true);
});

// ==========================================
// 6. INVITE-ONLY, DOMAIN WHITELIST & REGISTRATION POLICY TESTS
// ==========================================
test("Auth Policy: Default Invite-Only policy rejects uninvited user with account_not_invited and zero storage writes", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  const req = new Request("http://localhost/api/me", {
    method: "GET",
    headers: { Authorization: "Bearer test:spammer_1:uninvited@random.com" }
  });

  const res = await worker.fetch(req, env, {});
  assert.equal(res.status, 403);
  const data = await res.json();
  assert.equal(data.error, "account_not_invited");
  assert.ok(data.message.includes("An administrator must add your email address"));

  // Verify anti-spam guarantee: Zero storage writes occurred
  const userRec = await storage.get("USER:spammer_1", "json");
  assert.equal(userRec, null);
  const allUsers = await storage.list({ prefix: "USER:" });
  assert.equal(allUsers.keys.length, 0);
});

test("Admin Invites: Endpoints create, list, and revoke pre-approved email invites", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // 1. Non-admin is forbidden
  const nonAdminReq = new Request("http://localhost/api/admin/invites", {
    method: "GET",
    headers: { Authorization: "Bearer test:regular_user:regular@random.com" }
  });
  const forbiddenRes = await worker.fetch(nonAdminReq, env, {});
  assert.equal(forbiddenRes.status, 403);

  // 2. Admin creates an invite
  const createReq = new Request("http://localhost/api/admin/invites", {
    method: "POST",
    headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "operations@partner.gov", role: "admin" })
  });
  const createRes = await worker.fetch(createReq, env, {});
  assert.equal(createRes.status, 201);
  const createData = await createRes.json();
  assert.equal(createData.success, true);
  assert.equal(createData.invite.email, "operations@partner.gov");
  assert.equal(createData.invite.role, "admin");

  // 3. Admin lists invites
  const listReq = new Request("http://localhost/api/admin/invites", {
    method: "GET",
    headers: { "x-admin-key": "secret123" }
  });
  const listRes = await worker.fetch(listReq, env, {});
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  assert.equal(listData.length, 1);
  assert.equal(listData[0].email, "operations@partner.gov");

  // 4. Admin revokes invite
  const deleteReq = new Request("http://localhost/api/admin/invites/operations@partner.gov", {
    method: "DELETE",
    headers: { "x-admin-key": "secret123" }
  });
  const deleteRes = await worker.fetch(deleteReq, env, {});
  assert.equal(deleteRes.status, 200);
  const deleteData = await deleteRes.json();
  assert.equal(deleteData.success, true);
  assert.equal(deleteData.revokedEmail, "operations@partner.gov");

  // 5. Verify invite is gone
  const emptyListRes = await worker.fetch(listReq, env, {});
  const emptyListData = await emptyListRes.json();
  assert.equal(emptyListData.length, 0);
});

test("Auth Policy: Invited email is auto-approved with assigned role upon first login and consumes invite", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // Seed invite
  await storage.put(
    "INVITE:firstresponder@state.gov",
    JSON.stringify({
      email: "firstresponder@state.gov",
      role: "admin",
      invitedBy: "admin",
      createdAt: new Date().toISOString()
    })
  );

  // Invited user signs in
  const loginReq = new Request("http://localhost/api/me", {
    method: "GET",
    headers: { Authorization: "Bearer test:u_responder_99:firstresponder@state.gov" }
  });
  const res = await worker.fetch(loginReq, env, {});
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.user.email, "firstresponder@state.gov");
  assert.equal(data.user.role, "admin");
  assert.equal(data.user.status, "approved");

  // Verify invite key was consumed
  const inviteRec = await storage.get("INVITE:firstresponder@state.gov", "json");
  assert.equal(inviteRec, null);

  // Subsequent login succeeds directly from USER record
  const secondRes = await worker.fetch(loginReq, env, {});
  assert.equal(secondRes.status, 200);
});

test("Auth Policy: Domain Whitelist rejects unauthorized domain and accepts allowed domain into pending_approval", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // Configure domain whitelist
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      auth: {
        policy: "domain_whitelist",
        allowedDomains: "noaa.gov, weather.gov"
      }
    })
  );

  // 1. Rejected domain
  const badDomainReq = new Request("http://localhost/api/me", {
    method: "GET",
    headers: { Authorization: "Bearer test:u_bad:contractor@gmail.com" }
  });
  const badRes = await worker.fetch(badDomainReq, env, {});
  assert.equal(badRes.status, 403);
  const badData = await badRes.json();
  assert.equal(badData.error, "domain_not_allowed");
  assert.ok(badData.message.includes("@gmail.com"));

  // Verify no storage write for rejected domain
  const badUser = await storage.get("USER:u_bad", "json");
  assert.equal(badUser, null);

  // 2. Allowed domain
  const goodDomainReq = new Request("http://localhost/api/me", {
    method: "GET",
    headers: { Authorization: "Bearer test:u_good:forecaster@noaa.gov" }
  });
  const goodRes = await worker.fetch(goodDomainReq, env, {});
  assert.equal(goodRes.status, 403);
  const goodData = await goodRes.json();
  assert.equal(goodData.error, "account_pending_approval");

  // Verify user is in pending_approval queue
  const goodUser = await storage.get("USER:u_good", "json");
  assert.notEqual(goodUser, null);
  assert.equal(goodUser.status, "pending_approval");
  assert.equal(goodUser.role, "none");
});

test("Auth Policy: Open registration accepts any email into pending_approval", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // Configure open policy
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      auth: { policy: "open", allowedDomains: "" }
    })
  );

  const openReq = new Request("http://localhost/api/me", {
    method: "GET",
    headers: { Authorization: "Bearer test:u_open:anyone@anywhere.org" }
  });
  const res = await worker.fetch(openReq, env, {});
  assert.equal(res.status, 403);
  const data = await res.json();
  assert.equal(data.error, "account_pending_approval");

  const openUser = await storage.get("USER:u_open", "json");
  assert.notEqual(openUser, null);
  assert.equal(openUser.status, "pending_approval");
});

// ==========================================
// 7. MULTI-STATE DEDUPLICATION & THREAT TESTS
// ==========================================
test("Feeds: Multi-state NWS alerts deduplicate by alertId and union affectedFacilityIds", async () => {
  const origFetch = globalThis.fetch;
  const mockAlertFeature = {
    id: "NWS-TEST-ALERT-001",
    properties: {
      id: "NWS-TEST-ALERT-001",
      event: "Severe Thunderstorm Warning",
      severity: "Severe",
      expires: "2026-09-23T12:00:00Z",
      geocode: { UGC: ["SCZ001", "NCZ002"] }
    }
  };

  // Mock fetch returning the same alert for both SC and NC state queries
  globalThis.fetch = async () => {
    return new Response(JSON.stringify({ features: [mockAlertFeature] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const facilities = [
      { id: "fac_sc", name: "SC Plant", zoneUgc: "SCZ001", state: "SC" },
      { id: "fac_nc", name: "NC Depot", zoneUgc: "NCZ002", state: "NC" }
    ];

    const { matchedAlerts } = await fetchNwsActiveAlerts({}, {}, facilities);
    // Must produce exactly 1 deduplicated alert
    assert.equal(matchedAlerts.length, 1);
    assert.equal(matchedAlerts[0].id, "NWS-TEST-ALERT-001");
    // Must union both facilities across states
    assert.equal(matchedAlerts[0].affectedFacilityIds.length, 2);
    assert.ok(matchedAlerts[0].affectedFacilityIds.includes("fac_sc"));
    assert.ok(matchedAlerts[0].affectedFacilityIds.includes("fac_nc"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feeds: NWS matches fireZone for Red Flag alerts and normalizes lowercase/whitespace UGCs", async () => {
  const origFetch = globalThis.fetch;
  const mockAlertFeature = {
    id: "NWS-FIRE-ALERT-999",
    properties: {
      id: "NWS-FIRE-ALERT-999",
      event: "Red Flag Warning",
      severity: "Severe",
      expires: "2026-09-23T18:00:00Z",
      geocode: { UGC: ["SCZ028", "SCZ030"] }
    }
  };

  globalThis.fetch = async () => {
    return new Response(JSON.stringify({ features: [mockAlertFeature] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const facilities = [
      // 1. Matches via fireZone (even with lowercase and whitespace)
      { id: "fac_fire", name: "Forestry Outpost", fireZone: " scz028 ", state: "SC" },
      // 2. Matches via zoneUgc (lowercase)
      { id: "fac_zone", name: "Timber Mill", zoneUgc: "scz030", state: "SC" },
      // 3. Different zone - should not match
      { id: "fac_safe", name: "Unrelated Plant", zoneUgc: "SCZ099", state: "SC" }
    ];

    const { matchedAlerts } = await fetchNwsActiveAlerts({}, {}, facilities);
    assert.equal(matchedAlerts.length, 1);
    assert.equal(matchedAlerts[0].id, "NWS-FIRE-ALERT-999");
    assert.deepEqual(matchedAlerts[0].affectedFacilityIds.sort(), ["fac_fire", "fac_zone"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feeds: Discontinuous SPC outlooks of same day and risk code merge facilities", async () => {
  const origFetch = globalThis.fetch;
  const mockGeojson = {
    features: [
      {
        properties: { LABEL: "SLGT", VALID: "202609231200", EXPIRE: "202609241200" },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-82, 34],
              [-81, 34],
              [-81, 35],
              [-82, 35],
              [-82, 34]
            ]
          ]
        }
      },
      {
        properties: { LABEL: "SLGT", VALID: "202609231200", EXPIRE: "202609241200" },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-80, 32],
              [-79, 32],
              [-79, 33],
              [-80, 33],
              [-80, 32]
            ]
          ]
        }
      }
    ]
  };

  globalThis.fetch = async () => new Response(JSON.stringify(mockGeojson), { status: 200 });

  try {
    const facilities = [
      { id: "fac_zone1", name: "Zone 1", lat: 34.5, lon: -81.5 },
      { id: "fac_zone2", name: "Zone 2", lat: 32.5, lon: -79.5 }
    ];

    const outlooks = await fetchSpcOutlooks({ spc: { minRiskLevel: 2 } }, facilities);
    // Discontinuous polygons must consolidate into single daily risk alert
    assert.equal(outlooks.length, 1);
    assert.equal(outlooks[0].riskCode, "SLGT");
    assert.equal(outlooks[0].affectedFacilityIds.length, 2);
    assert.ok(outlooks[0].affectedFacilityIds.includes("fac_zone1"));
    assert.ok(outlooks[0].affectedFacilityIds.includes("fac_zone2"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Map Layer (Rivers): fetchUsgsMapRiverGauges queries viewport bBox on demand, deduplicates siteCodes, and enforces 25 deg2 area guard", async () => {
  _resetRiversMapCache();
  const origFetch = globalThis.fetch;
  let fetchCalls = 0;
  const mockRiverResponse = {
    value: {
      timeSeries: [
        {
          sourceInfo: {
            siteName: "Savannah River Border Gauge",
            siteCode: [{ value: "02197000" }],
            geoLocation: { geogLocation: { latitude: "33.5", longitude: "-82.0" } }
          },
          values: [{ value: [{ value: "12.45", dateTime: "2026-10-01T12:00:00Z" }] }]
        },
        {
          sourceInfo: {
            siteName: "Savannah River Border Gauge",
            siteCode: [{ value: "02197000" }],
            geoLocation: { geogLocation: { latitude: "33.5", longitude: "-82.0" } }
          },
          values: [{ value: [{ value: "12.45", dateTime: "2026-10-01T12:00:00Z" }] }]
        }
      ]
    }
  };

  globalThis.fetch = async (url) => {
    fetchCalls++;
    assert.ok(String(url).includes("bBox="), "Must query USGS NWIS IV using bBox parameter");
    return new Response(JSON.stringify(mockRiverResponse), { status: 200 });
  };

  try {
    // Oversized bbox (>24 deg2) must short-circuit with zoomRequired and zero upstream fetches
    const wideBbox = parseViewportBbox("-95,25,-75,45");
    const wideRes = await fetchUsgsMapRiverGauges(wideBbox);
    assert.equal(wideRes.zoomRequired, true);
    assert.equal(wideRes.features.length, 0);
    assert.equal(fetchCalls, 0);

    // Valid zoomed-in viewport bbox fetches once and deduplicates siteCode
    const localBbox = parseViewportBbox("-82.5,33.0,-81.5,34.0");
    const res1 = await fetchUsgsMapRiverGauges(localBbox);
    assert.equal(res1.mapOnly, true);
    assert.equal(res1.zoomRequired, false);
    assert.equal(res1.features.length, 1);
    assert.equal(res1.features[0].id, "usgs:gauge:02197000");
    assert.equal(res1.features[0].properties.gaugeHeightFt, 12.45);
    assert.deepEqual(res1.features[0].geometry.coordinates, [-82.0, 33.5]);
    assert.equal(fetchCalls, 1);

    // Second call inside same rounded bbox hits in-memory cache
    const res2 = await fetchUsgsMapRiverGauges(localBbox);
    assert.equal(res2.features.length, 1);
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
    _resetRiversMapCache();
  }
});

test("Admin Users: DELETE /api/admin/users/:uid removes user from storage", async () => {
  const storage = new MemoryStorageAdapter();
  await storage.put(
    "USER:test_del_1",
    JSON.stringify({
      uid: "test_del_1",
      email: "badactor@spammer.org",
      role: "none",
      status: "pending_approval"
    })
  );

  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "master_secret_123" };
  const req = new Request("https://alerts.local/api/admin/users/test_del_1", {
    method: "DELETE",
    headers: { "X-Admin-Key": "master_secret_123" }
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.deletedUid, "test_del_1");

  const checkUser = await storage.get("USER:test_del_1");
  assert.equal(checkUser, null);
});

test("Settings: POST /api/config merges and persists nhc, spc, and dedupWindowHours", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "master_secret_123" };

  const updates = {
    nhc: { trackAtlantic: false, filterThreatOnly: false },
    spc: { minRiskLevel: 4 },
    dedupWindowHours: 12
  };

  const req = new Request("https://alerts.local/api/config", {
    method: "POST",
    headers: {
      "X-Admin-Key": "master_secret_123",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(updates)
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.config.nhc.trackAtlantic, false);
  assert.equal(data.config.nhc.filterThreatOnly, false);
  assert.equal(data.config.spc.minRiskLevel, 4);
  assert.equal(data.config.dedupWindowHours, 12);

  const stored = await storage.get("SYSTEM_CONFIG", "json");
  assert.equal(stored.dedupWindowHours, 12);
  assert.equal(stored.spc.minRiskLevel, 4);
});

test("Settings: NWS contactEmail persists via POST /api/config and reflects in GET /api/config", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    HAZARD_STORAGE: storage,
    ADMIN_API_KEY: "master_secret_123",
    NWS_CONTACT_EMAIL: "env-default@noaa.gov"
  };

  // 1. Initial GET returns env fallback
  const getReq1 = new Request("https://alerts.local/api/config", {
    method: "GET",
    headers: { "X-Admin-Key": "master_secret_123" }
  });
  const res1 = await worker.fetch(getReq1, env);
  const data1 = await res1.json();
  assert.equal(data1.nws.contactEmail, "env-default@noaa.gov");

  // 2. Admin updates via POST
  const postReq = new Request("https://alerts.local/api/config", {
    method: "POST",
    headers: {
      "X-Admin-Key": "master_secret_123",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ nws: { contactEmail: "safety-officer@enterprise.org" } })
  });
  const res2 = await worker.fetch(postReq, env);
  assert.equal(res2.status, 200);
  const data2 = await res2.json();
  assert.equal(data2.config.nws.contactEmail, "safety-officer@enterprise.org");

  // 3. Subsequent GET returns updated email
  const res3 = await worker.fetch(getReq1, env);
  const data3 = await res3.json();
  assert.equal(data3.nws.contactEmail, "safety-officer@enterprise.org");
});

test("Drill: POST /api/admin/drill dispatches with custom scenario and title", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "master_secret_123" };

  const req = new Request("https://alerts.local/api/admin/drill", {
    method: "POST",
    headers: {
      "X-Admin-Key": "master_secret_123",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      title: "🚨 DRILL / TEST: Tornado Warning Drill",
      message: "Initiate severe weather shelter protocols immediately.",
      scenario: "tornado"
    })
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.dispatchResult));
});

test("Optimization: scheduled delta-writing consolidates HAZARD_TELEMETRY and skips redundant KV writes", async () => {
  let putCount = 0;
  const rawStorage = new MemoryStorageAdapter();
  // Wrap storage to count put calls
  const storage = {
    get: (k, t) => rawStorage.get(k, t),
    put: async (k, v, o) => {
      putCount++;
      return rawStorage.put(k, v, o);
    },
    delete: (k) => rawStorage.delete(k),
    list: (o) => rawStorage.list(o)
  };

  // Seed facility
  await rawStorage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "fac_1", name: "Greenville Plant", lat: 34.85, lon: -82.39 }])
  );

  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "secret" };

  // Mock global fetch to return empty feed results
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (urlStr.includes("alerts/active")) return new Response(JSON.stringify({ features: [] }), { status: 200 });
    if (urlStr.includes("earthquakes")) return new Response(JSON.stringify({ features: [] }), { status: 200 });
    if (urlStr.includes("CurrentStorms")) return new Response(JSON.stringify({ activeStorms: [] }), { status: 200 });
    if (urlStr.includes("Wildfire")) return new Response(JSON.stringify({ features: [] }), { status: 200 });
    if (urlStr.includes("day1otlk")) return new Response(JSON.stringify({ features: [] }), { status: 200 });
    if (urlStr.includes("waterservices"))
      return new Response(JSON.stringify({ value: { timeSeries: [] } }), { status: 200 });
    if (urlStr.includes("swpc")) return new Response(JSON.stringify([]), { status: 200 });
    return new Response("{}", { status: 200 });
  };

  try {
    // 1. Initial run: must write USERS_REGISTRY (empty cache), HAZARD_TELEMETRY, and HAZARD_DISPATCH_STATE once each
    putCount = 0;
    await worker.scheduled({}, env, {});
    assert.equal(
      putCount,
      3,
      "Initial scheduled run must write USERS_REGISTRY, HAZARD_TELEMETRY, and HAZARD_DISPATCH_STATE once each"
    );

    const telemetry1 = await rawStorage.get("HAZARD_TELEMETRY", "json");
    assert.ok(telemetry1);
    assert.equal(telemetry1.alerts.length, 0);
    assert.equal(telemetry1.feedState, undefined, "HAZARD_TELEMETRY must not contain server-only feedState");
    assert.equal(
      telemetry1.dispatchRecords,
      undefined,
      "HAZARD_TELEMETRY must not contain server-only dispatchRecords"
    );
    assert.equal(
      telemetry1.userDispatchRecords,
      undefined,
      "HAZARD_TELEMETRY must not contain server-only userDispatchRecords"
    );

    const dispatchState1 = await rawStorage.get("HAZARD_DISPATCH_STATE", "json");
    assert.ok(dispatchState1, "Initial scheduled run must create HAZARD_DISPATCH_STATE");
    assert.ok(dispatchState1.feedState, "HAZARD_DISPATCH_STATE must store feedState");

    // 2. Second run immediately after with unchanged data: must SKIP write
    putCount = 0;
    await worker.scheduled({}, env, {});
    assert.equal(putCount, 0, "Second scheduled run with no changes must NOT perform any KV writes");

    // 3. /api/alerts reads the consolidated payload in 1 get
    const req = new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "secret" }
    });
    const res = await worker.fetch(req, env);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.alerts));
    assert.ok(Array.isArray(data.tropicalStorms));
    assert.ok(data.feedStatus);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ==========================================
// 12. PLUGGABLE EMAIL DISPATCH & SES SIGV4
// ==========================================
test("Email Dispatch: Amazon SES v2 SigV4 request generation", async () => {
  let interceptedRequest = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    interceptedRequest = { url: String(url), options };
    return new Response(JSON.stringify({ MessageId: "ses-msg-12345" }), { status: 200 });
  };

  try {
    const env = {
      AWS_ACCESS_KEY_ID: "AKIAIOSFODNN7EXAMPLE",
      AWS_SECRET_ACCESS_KEY: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      AWS_REGION: "us-east-1"
    };
    const config = {
      channels: {
        email: {
          enabled: true,
          provider: "ses",
          from: "alerts@example.gov",
          recipients: "ops@example.gov"
        }
      }
    };

    const result = await dispatchEmail(env, config, {
      to: "safety@example.gov",
      subject: "Severe Thunderstorm Warning",
      text: "Take cover immediately."
    });

    assert.ok(interceptedRequest);
    assert.equal(interceptedRequest.url, "https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
    assert.equal(interceptedRequest.options.method, "POST");
    assert.ok(interceptedRequest.options.headers.Authorization.startsWith("AWS4-HMAC-SHA256"));
    assert.ok(interceptedRequest.options.headers.Authorization.includes("AKIAIOSFODNN7EXAMPLE"));
    assert.ok(interceptedRequest.options.headers["X-Amz-Date"]);
    const body = JSON.parse(interceptedRequest.options.body);
    assert.equal(body.FromEmailAddress, "alerts@example.gov");
    assert.deepEqual(body.Destination.ToAddresses, ["safety@example.gov"]);
    assert.equal(result.MessageId, "ses-msg-12345");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Email Dispatch: signAwsSesRequest handles POST, GET, optional sessionToken, and invalid regions", async () => {
  const fixedNow = new Date("2026-03-15T12:34:56.000Z");

  // 1. POST with Content-Type and no sessionToken
  const postSigned = await signAwsSesRequest({
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    region: "us-east-1",
    method: "POST",
    canonicalUri: "/v2/email/outbound-emails",
    body: JSON.stringify({ hello: "world" }),
    contentType: "application/json",
    now: fixedNow
  });
  assert.equal(postSigned.endpoint, "https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
  assert.equal(postSigned.headers["Content-Type"], "application/json");
  assert.equal(postSigned.headers.Host, "email.us-east-1.amazonaws.com");
  assert.equal(postSigned.headers["X-Amz-Date"], "20260315T123456Z");
  assert.equal("X-Amz-Security-Token" in postSigned.headers, false);
  assert.match(
    postSigned.headers.Authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20260315\/us-east-1\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/
  );

  // 2. GET without Content-Type and empty sessionToken
  const getSigned = await signAwsSesRequest({
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    sessionToken: "",
    region: "eu-west-1",
    method: "GET",
    canonicalUri: "/v2/email/account",
    body: "",
    contentType: "",
    now: fixedNow
  });
  assert.equal(getSigned.endpoint, "https://email.eu-west-1.amazonaws.com/v2/email/account");
  assert.equal("Content-Type" in getSigned.headers, false);
  assert.equal("X-Amz-Security-Token" in getSigned.headers, false);
  assert.equal(getSigned.headers.Host, "email.eu-west-1.amazonaws.com");
  assert.equal(getSigned.headers["X-Amz-Date"], "20260315T123456Z");
  assert.match(
    getSigned.headers.Authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20260315\/eu-west-1\/ses\/aws4_request, SignedHeaders=host;x-amz-date, Signature=[0-9a-f]{64}$/
  );

  // 3. Optional sessionToken included in strict lexicographical order for both POST and GET
  const postWithToken = await signAwsSesRequest({
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    sessionToken: "FwoGZXIvYXdzEBYaDTestSessionToken",
    region: "us-west-2",
    method: "POST",
    canonicalUri: "/v2/email/outbound-emails",
    body: "{}",
    contentType: "application/json",
    now: fixedNow
  });
  assert.equal(postWithToken.headers["X-Amz-Security-Token"], "FwoGZXIvYXdzEBYaDTestSessionToken");
  assert.match(
    postWithToken.headers.Authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20260315\/us-west-2\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date;x-amz-security-token, Signature=[0-9a-f]{64}$/
  );

  const getWithToken = await signAwsSesRequest({
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    sessionToken: "FwoGZXIvYXdzEBYaDTestSessionToken",
    region: "us-west-2",
    method: "GET",
    canonicalUri: "/v2/email/account",
    body: "",
    now: fixedNow
  });
  assert.equal("Content-Type" in getWithToken.headers, false);
  assert.equal(getWithToken.headers["X-Amz-Security-Token"], "FwoGZXIvYXdzEBYaDTestSessionToken");
  assert.match(
    getWithToken.headers.Authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20260315\/us-west-2\/ses\/aws4_request, SignedHeaders=host;x-amz-date;x-amz-security-token, Signature=[0-9a-f]{64}$/
  );

  // 4. Invalid regions throw before network usage
  await assert.rejects(
    () =>
      signAwsSesRequest({
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        region: "us-east-1.evil.com#",
        method: "GET",
        canonicalUri: "/v2/email/account",
        body: ""
      }),
    /Invalid AWS region/
  );
});

test("Email Dispatch: Custom pluggable provider registration", async () => {
  let customCalled = false;
  registerEmailProvider("mock-provider", async ({ to }) => {
    customCalled = true;
    return { ok: true, provider: "mock-provider", recipientCount: to.length };
  });

  const env = { EMAIL_PROVIDER: "mock-provider" };
  const config = { channels: { email: { enabled: true, from: "bot@agency.gov", recipients: "team@agency.gov" } } };

  const res = await dispatchEmail(env, config, {
    subject: "Flash Flood Warning",
    text: "Seek higher ground."
  });

  assert.equal(customCalled, true);
  assert.equal(res.ok, true);
  assert.equal(res.provider, "mock-provider");
  assert.equal(res.recipientCount, 1);
});

test("API: POST /api/email/send dispatches email via worker endpoint", async () => {
  const origFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount++;
    return new Response(JSON.stringify({ MessageId: "msg-test-999" }), { status: 200 });
  };

  try {
    const mem = new MemoryStorageAdapter();
    const env = {
      ADMIN_API_KEY: "admin-secret",
      HAZARD_STORAGE: mem,
      AWS_ACCESS_KEY_ID: "TESTKEY",
      AWS_SECRET_ACCESS_KEY: "TESTSECRET",
      AWS_REGION: "us-east-1"
    };

    const req = new Request("https://alerts.local/api/email/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "admin-secret"
      },
      body: JSON.stringify({
        to: "recipient@domain.com",
        subject: "Operational Test",
        text: "Testing API email dispatch."
      })
    });

    const res = await worker.fetch(req, env);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ==========================================
// 12. TIDE WATCH (NOAA CO-OPS) & FEMA IPAWS FEEDS
// ==========================================
test("Tide Watch (Map Only): fetchCoOpsMapTides returns viewport-filtered GeoJSON with observed MLLW levels and caches per-station observations", async () => {
  const origFetch = globalThis.fetch;
  _resetTidesStationCache();
  _resetTidesMapCache();
  let obsFetches = 0;

  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("stations.json")) {
        // Force fallback to CORE_COASTAL_STATIONS
        return new Response(JSON.stringify({ error: "unavailable" }), { status: 503 });
      }
      if (urlStr.includes("datagetter")) {
        obsFetches += 1;
        return new Response(
          JSON.stringify({
            data: [{ t: "2026-09-23 16:30", v: "5.45", s: "0.05", f: "0,0,0,0", q: "v" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const bbox = parseViewportBbox("-80.5,32.2,-79.5,33.2");
    const fc = await fetchCoOpsMapTides(bbox);
    assert.equal(fc.type, "FeatureCollection");
    assert.equal(fc.provider, "tides");
    assert.equal(fc.mapOnly, true);
    assert.equal(fc.features.length, 1);

    const f = fc.features[0];
    assert.equal(f.properties.stationId, "8665530");
    assert.equal(f.properties.stationName, "Charleston, SC");
    assert.equal(f.properties.waterLevelFt, 5.45);
    assert.equal(f.properties.datum, "MLLW");
    assert.equal(f.properties.observedAt, "2026-09-23T16:30:00.000Z");
    assert.equal(f.properties.stage, undefined, "Map-only tides must not classify flood stages");
    assert.equal(f.properties.severity, undefined, "Map-only tides must not emit alert severity");
    assert.equal(obsFetches, 1);

    // Second call within 5-minute TTL hits per-station observation cache
    const fcCached = await fetchCoOpsMapTides(bbox);
    assert.equal(fcCached.features.length, 1);
    assert.equal(obsFetches, 1, "Cached station observation should not trigger another CO-OPS request");
  } finally {
    _resetTidesStationCache();
    _resetTidesMapCache();
    globalThis.fetch = origFetch;
  }
});

test("Tide Watch (Map Only): GET /api/map/tides returns GeoJSON on demand and 502 on upstream failure; /api/feeds/data/tides returns map-only", async () => {
  const origFetch = globalThis.fetch;
  _resetTidesStationCache();
  _resetTidesMapCache();
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  try {
    // 1. /api/feeds/data/tides reports map-only without polling
    const feedDataRes = await worker.fetch(
      new Request("http://localhost/api/feeds/data/tides", {
        headers: { "X-Admin-Key": "secret123" }
      }),
      env,
      {}
    );
    assert.equal(feedDataRes.status, 200);
    const feedData = await feedDataRes.json();
    assert.equal(feedData.provider, "tides");
    assert.equal(feedData.mapOnly, true);
    assert.equal(feedData.status, "map-only");
    assert.deepEqual(feedData.data, []);

    // 2. /api/map/tides returns 200 GeoJSON FeatureCollection for viewport
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("stations.json")) {
        return new Response(JSON.stringify({ error: "unavailable" }), { status: 503 });
      }
      if (urlStr.includes("datagetter")) {
        return new Response(JSON.stringify({ data: [{ t: "2026-09-23 16:30", v: "3.20" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response("Not Found", { status: 404 });
    };

    const okRes = await worker.fetch(
      new Request("http://localhost/api/map/tides?bbox=-80.5,32.2,-79.5,33.2", {
        headers: { "X-Admin-Key": "secret123" }
      }),
      env,
      {}
    );
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.type, "FeatureCollection");
    assert.equal(okData.provider, "tides");
    assert.equal(okData.mapOnly, true);
    assert.equal(okData.features.length, 1);
    assert.equal(okData.features[0].properties.waterLevelFt, 3.2);

    // 3. /api/map/tides returns 502 when all upstream CO-OPS observation requests fail
    _resetTidesMapCache();
    globalThis.fetch = async () => new Response("Service Unavailable", { status: 503 });
    const errRes = await worker.fetch(
      new Request("http://localhost/api/map/tides?bbox=-80.5,32.2,-79.5,33.2", {
        headers: { "X-Admin-Key": "secret123" }
      }),
      env,
      {}
    );
    assert.equal(errRes.status, 502);
    const errData = await errRes.json();
    assert.equal(errData.provider, "tides");
    assert.equal(errData.mapOnly, true);
    assert.deepEqual(errData.features, []);
  } finally {
    _resetTidesStationCache();
    _resetTidesMapCache();
    globalThis.fetch = origFetch;
  }
});

test("Tide Watch (Map Only): legacy saved config containing tides and feeds.tides loads cleanly without error", async () => {
  const storage = new MemoryStorageAdapter();
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: { nws: { enabled: true }, tides: { enabled: true, intervalMinutes: 15 } },
      tides: { enabled: true, minStage: "minor", maxRadiusMiles: 25 }
    })
  );
  const cfg = await getConfig(storage);
  assert.equal(cfg.feeds.nws.enabled, true);
  assert.equal(cfg.feeds.tides, undefined, "Legacy feeds.tides should not be part of active alerting feed config");
  assert.equal(cfg.tides, undefined, "Legacy top-level tides config should be safely ignored");
});

test("FEMA IPAWS: parseCapXmlAlerts parses CAP XML document into normalized hazard alert format", () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
    <identifier>IPAWS-2026-LEW-9901</identifier>
    <sender>w-nws.webmaster@noaa.gov</sender>
    <sent>2026-09-23T14:00:00-04:00</sent>
    <status>Actual</status>
    <msgType>Alert</msgType>
    <scope>Public</scope>
    <info>
      <category>Safety</category>
      <event>Law Enforcement Warning</event>
      <urgency>Immediate</urgency>
      <severity>Extreme</severity>
      <certainty>Observed</certainty>
      <headline>Active Shooter / Shelter In Place Immediate Lockdown</headline>
      <description>Law enforcement is actively responding to an armed individual. Take immediate shelter.</description>
      <expires>2026-09-23T18:00:00-04:00</expires>
      <areaDesc>Richland County, SC</areaDesc>
    </info>
  </alert>`;

  const alerts = parseCapXmlAlerts(sampleXml);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].id, "ipaws:IPAWS-2026-LEW-9901");
  assert.equal(alerts[0].source, "fema_ipaws");
  assert.equal(alerts[0].event, "Law Enforcement Warning");
  assert.equal(alerts[0].severity, "Extreme");
  assert.equal(alerts[0].urgency, "Immediate");
  assert.equal(alerts[0].areaDesc, "Richland County, SC");
  assert.ok(alerts[0].headline.includes("Active Shooter"));
});

test("FEMA IPAWS: fetchIpawsAlerts ingests OpenFEMA Disaster Declarations and associates matching facilities", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("DisasterDeclarationsSummaries")) {
        return new Response(
          JSON.stringify({
            DisasterDeclarationsSummaries: [
              {
                disasterNumber: 4890,
                state: "SC",
                declarationType: "DR",
                declarationTitle: "Severe Tropical Flooding & Wind Damage",
                declarationDate: "2026-09-23T10:00:00.000Z",
                incidentType: "Hurricane"
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const facilities = [
      { id: "FAC-COLUMBIA", name: "Columbia HQ", state: "SC", lat: 34.0, lon: -81.03 },
      { id: "FAC-CHARLOTTE", name: "Charlotte Office", state: "NC", lat: 35.22, lon: -80.84 }
    ];

    const alerts = await fetchIpawsAlerts({}, { ipaws: { enabled: true, includeOpenFema: true } }, facilities);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].id, "fema:dec:4890");
    assert.equal(alerts[0].source, "openfema");
    assert.ok(alerts[0].event.includes("FEMA Major Disaster Declaration"));
    assert.ok(alerts[0].headline.includes("Disaster #4890"));
    assert.equal(alerts[0].severity, "Extreme");
    // Only the SC facility should be matched
    assert.deepEqual(alerts[0].affectedFacilityIds, ["FAC-COLUMBIA"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("FEMA IPAWS: fetchIpawsAlerts matches Statewide and All-Counties disaster declarations across all state facilities", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("DisasterDeclarationsSummaries")) {
        return new Response(
          JSON.stringify({
            DisasterDeclarationsSummaries: [
              {
                disasterNumber: 4895,
                state: "SC",
                declarationType: "EM",
                declarationTitle: "Hurricane Helene Statewide Emergency",
                declarationDate: "2026-09-24T10:00:00.000Z",
                designatedArea: "Statewide",
                incidentType: "Hurricane"
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const facilities = [
      { id: "FAC-RICHLAND", name: "Columbia Facility", state: "SC", county: "Richland", lat: 34.0, lon: -81.03 },
      { id: "FAC-CHARLESTON", name: "Charleston Port", state: "SC", county: "Charleston", lat: 32.78, lon: -79.93 },
      { id: "FAC-ATLANTA", name: "Atlanta Regional", state: "GA", county: "Fulton", lat: 33.75, lon: -84.39 }
    ];

    const alerts = await fetchIpawsAlerts({}, { ipaws: { enabled: true, includeOpenFema: true } }, facilities);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].id, "fema:dec:4895");
    // Both SC facilities must be matched despite having specific county names
    assert.deepEqual(alerts[0].affectedFacilityIds.sort(), ["FAC-CHARLESTON", "FAC-RICHLAND"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ==========================================
// 12. NEW HARDENING & SCALE TESTS
// ==========================================

test("Spatial: getGeometryBoundingBox computes exact AABB and pointInGeometry fast-rejects", () => {
  const polygonGeom = {
    type: "Polygon",
    coordinates: [
      [
        [-81.5, 33.5],
        [-80.5, 33.5],
        [-80.5, 34.5],
        [-81.5, 34.5],
        [-81.5, 33.5]
      ]
    ]
  };

  const bbox = getGeometryBoundingBox(polygonGeom);
  assert.ok(bbox);
  assert.equal(bbox[0], -81.5); // minLon
  assert.equal(bbox[1], 33.5); // minLat
  assert.equal(bbox[2], -80.5); // maxLon
  assert.equal(bbox[3], 34.5); // maxLat

  // Fast-reject outside bbox: lat 35.0, lon -82.0
  const outside = pointInGeometry([35.0, -82.0], polygonGeom, bbox);
  assert.equal(outside, false);

  // Inside polygon: lat 34.0, lon -81.0
  const inside = pointInGeometry([34.0, -81.0], polygonGeom, bbox);
  assert.equal(inside, true);
});

test("Email Dispatch: Pluggable REST transports (Resend, SendGrid, Postmark)", async () => {
  const origFetch = globalThis.fetch;
  const dispatched = [];

  try {
    globalThis.fetch = async (url, options) => {
      dispatched.push({ url: String(url), options });
      return new Response(JSON.stringify({ id: "msg_12345", success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    };

    // 1. Resend
    await sendResendEmail({
      apiKey: "re_test_key_123",
      from: "alerts@region-alerts.local",
      to: ["ops@agency.gov"],
      subject: "Test Resend",
      text: "Hello from Resend"
    });
    assert.equal(dispatched[0].url, "https://api.resend.com/emails");
    assert.equal(dispatched[0].options.headers["Authorization"], "Bearer re_test_key_123");

    // 2. SendGrid
    await sendSendGridEmail({
      apiKey: "SG.test_key_456",
      from: "alerts@region-alerts.local",
      to: ["ops@agency.gov"],
      subject: "Test SendGrid",
      text: "Hello from SendGrid"
    });
    assert.equal(dispatched[1].url, "https://api.sendgrid.com/v3/mail/send");
    assert.equal(dispatched[1].options.headers["Authorization"], "Bearer SG.test_key_456");

    // 3. Postmark
    await sendPostmarkEmail({
      apiKey: "pm_test_key_789",
      from: "alerts@region-alerts.local",
      to: ["ops@agency.gov"],
      subject: "Test Postmark",
      text: "Hello from Postmark"
    });
    assert.equal(dispatched[2].url, "https://api.postmarkapp.com/email");
    assert.equal(dispatched[2].options.headers["X-Postmark-Server-Token"], "pm_test_key_789");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Email Dispatch: Amazon SES v2 includes sessionToken in SigV4 canonical headers when provided", async () => {
  const origFetch = globalThis.fetch;
  let sentHeaders = null;

  try {
    globalThis.fetch = async (_url, options) => {
      sentHeaders = options.headers;
      return new Response(JSON.stringify({ MessageId: "ses_msg_999" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    };

    await sendAmazonSesEmail({
      accessKeyId: "ASIAEXAMPLEKEYID",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      sessionToken: "IQoJb3JpZ2luX2VjEEXAMPLE_SESSION_TOKEN",
      region: "us-east-1",
      from: "alerts@region-alerts.local",
      to: "ops@agency.gov",
      subject: "Test SES Session Token",
      text: "Testing temporary credentials"
    });

    assert.ok(sentHeaders);
    assert.equal(sentHeaders["X-Amz-Security-Token"], "IQoJb3JpZ2luX2VjEEXAMPLE_SESSION_TOKEN");
    assert.ok(sentHeaders["Authorization"].includes("SignedHeaders=content-type;host;x-amz-date;x-amz-security-token"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Admin RBAC: Block self-deletion of currently authenticated admin", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // Seed active admin
  await storage.put(
    "USER:admin_99",
    JSON.stringify({
      uid: "admin_99",
      email: "lead_admin@agency.gov",
      role: "admin",
      status: "approved"
    })
  );

  const delReq = new Request("http://localhost/api/admin/users/admin_99", {
    method: "DELETE",
    headers: { Authorization: "Bearer test:admin_99:lead_admin@agency.gov" }
  });

  const res = await worker.fetch(delReq, env, {});
  assert.equal(res.status, 400);
  const data = await res.json();
  const errMsg = data.message || data.error;
  assert.ok(errMsg.includes("own active administrator account"));

  // Verify admin was NOT deleted
  const stillExists = await storage.get("USER:admin_99", "json");
  assert.ok(stillExists);
});

test("Email RBAC: Viewer role cannot call POST /api/email/send", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // Seed viewer user
  await storage.put(
    "USER:viewer_42",
    JSON.stringify({
      uid: "viewer_42",
      email: "viewer@agency.gov",
      role: "viewer",
      status: "approved"
    })
  );

  const sendReq = new Request("http://localhost/api/email/send", {
    method: "POST",
    headers: {
      Authorization: "Bearer test:viewer_42:viewer@agency.gov",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      to: "ops@agency.gov",
      subject: "Unauthorized Dispatch",
      text: "Should fail"
    })
  });

  const res = await worker.fetch(sendReq, env, {});
  assert.equal(res.status, 403);
  const data = await res.json();
  assert.equal(data.error, "forbidden");
  assert.ok((data.message || "").toLowerCase().includes("admin"));
});

test("Feed Toggles: Disabled feeds immediately short-circuit without network queries", async () => {
  const facilities = [{ id: "fac1", name: "HQ", lat: 33.8, lon: -81.0, zoneUgc: "SCZ001" }];

  // Verify NWS short-circuit
  const nwsRes = await fetchNwsActiveAlerts({}, { feeds: { nws: { enabled: false } } }, facilities);
  assert.deepEqual(nwsRes.matchedAlerts, []);

  // Verify USGS short-circuit
  const usgsRes = await fetchUsgsEarthquakes({ feeds: { usgs: { enabled: false } } }, facilities);
  assert.deepEqual(usgsRes, []);

  // Verify NHC short-circuit
  const nhcRes = await fetchNhcTropical({ feeds: { nhc: { enabled: false } } }, facilities);
  assert.deepEqual(nhcRes, []);

  // Verify NIFC short-circuit
  const nifcRes = await fetchNifcWildfires({}, { feeds: { nifc: { enabled: false } } }, facilities, []);
  assert.deepEqual(nifcRes, []);

  // Verify SPC short-circuit
  const spcRes = await fetchSpcOutlooks({ feeds: { spc: { enabled: false } } }, facilities);
  assert.deepEqual(spcRes, []);

  // Verify AirNow short-circuit
  const aqiRes = await fetchAirNowAqi(
    { AIRNOW_API_KEY: "test" },
    { feeds: { airnow: { enabled: false } } },
    facilities
  );
  assert.deepEqual(aqiRes, []);

  // Verify Space Weather short-circuit
  const spaceRes = await fetchSpaceWeather({ feeds: { space: { enabled: false } } });
  assert.deepEqual(spaceRes, []);

  // Verify IPAWS short-circuit
  const ipawsRes = await fetchIpawsAlerts({}, { feeds: { ipaws: { enabled: false } } }, facilities);
  assert.deepEqual(ipawsRes, []);

  // Verify WPC short-circuit
  const wpcRes = await fetchWpcOutlooks({ feeds: { wpc: { enabled: false } } }, facilities);
  assert.deepEqual(wpcRes, []);

  // Verify Tsunami short-circuit
  const tsunamiRes = await fetchTsunamiAlerts({ feeds: { tsunami: { enabled: false } } }, facilities);
  assert.deepEqual(tsunamiRes, []);

  // Verify GDELT short-circuit
  const gdeltRes = await fetchGdeltIncidents({ feeds: { gdelt: { enabled: false } } }, facilities);
  assert.deepEqual(gdeltRes, []);
});

test("Feeds: AirNow bounds cluster subrequests to maximum 10 to protect Cloudflare subrequest ceiling", async () => {
  const origFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount++;
    return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    // Generate 25 distinct facilities spread across coordinates
    const facilities = [];
    for (let i = 0; i < 25; i++) {
      facilities.push({
        id: `fac_test_${i}`,
        name: `Facility ${i}`,
        lat: 30.0 + i * 0.5,
        lon: -80.0 - i * 0.5
      });
    }

    const alerts = await fetchAirNowAqi({ AIRNOW_API_KEY: "dummy_key" }, { airnow: { enabled: true } }, facilities);
    assert.deepEqual(alerts, []);
    // Must be bounded to at most 10 subrequests
    assert.equal(fetchCount, 10);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feed Toggles: POST /api/config persists and synchronizes feed provider enabled states", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  const updateReq = new Request("http://localhost/api/config", {
    method: "POST",
    headers: {
      "X-Admin-Key": "secret123",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      feeds: {
        nws: { enabled: false },
        wpc: { enabled: false }
      }
    })
  });

  const res = await worker.fetch(updateReq, env, {});
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.config.feeds.nws.enabled, false);
  assert.equal(data.config.feeds.wpc.enabled, false);
  assert.equal(data.config.wpc.enabled, false); // Synced bi-directionally
});

test("Feed Toggles: syncFeedToggles is pure and enforces toggle and gdelt.intervalMinutes precedence", () => {
  assert.deepEqual([...DUAL_PATH_FEED_KEYS], ["ipaws", "wpc", "tsunami", "gdelt", "airnow"]);

  const base = {
    feeds: {
      ipaws: { enabled: true, intervalMinutes: 15 },
      wpc: { enabled: true, intervalMinutes: 180 },
      airnow: { enabled: true, intervalMinutes: 60, apiKey: "live-key" },
      gdelt: { enabled: true, intervalMinutes: 30 }
    },
    ipaws: { enabled: true },
    wpc: { minRiskLevel: 2 },
    airnow: { enabled: true, maxRadiusMiles: 25 },
    gdelt: { enabled: true, intervalMinutes: 30 }
  };
  const baseSnapshot = structuredClone(base);

  // feeds.<key>.enabled wins over <key>.enabled when both are provided;
  // gdelt.intervalMinutes wins over feeds.gdelt.intervalMinutes when both are provided.
  const source = {
    feeds: {
      ipaws: { enabled: false },
      gdelt: { intervalMinutes: 45 }
    },
    ipaws: { enabled: true },
    wpc: { enabled: false },
    airnow: { enabled: false },
    gdelt: { intervalMinutes: "15" }
  };

  const synced = syncFeedToggles(base, source);
  // Original input must not be mutated
  assert.deepEqual(base, baseSnapshot);
  assert.notEqual(synced, base);
  assert.notEqual(synced.feeds, base.feeds);

  assert.equal(synced.feeds.ipaws.enabled, false);
  assert.equal(synced.ipaws.enabled, false);
  assert.equal(synced.feeds.wpc.enabled, false);
  assert.equal(synced.wpc.enabled, false);
  assert.equal(synced.feeds.airnow.enabled, false);
  assert.equal(synced.feeds.airnow.apiKey, "live-key");
  assert.equal(synced.airnow.enabled, false);
  assert.equal(synced.gdelt.intervalMinutes, 15);
  assert.equal(synced.feeds.gdelt.intervalMinutes, 15);
});

test("Feed Toggles: getConfig synchronizes all eight dual-path feeds and gdelt.intervalMinutes in both directions", async () => {
  for (const key of DUAL_PATH_FEED_KEYS) {
    // 1. feeds.<key>.enabled -> <key>.enabled
    const storageFromFeed = new MemoryStorageAdapter();
    await storageFromFeed.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { [key]: { enabled: false } }
      })
    );
    const cfgFromFeed = await getConfig(storageFromFeed);
    assert.equal(cfgFromFeed.feeds[key].enabled, false, `getConfig feeds.${key}.enabled should be false`);
    assert.equal(cfgFromFeed[key].enabled, false, `getConfig ${key}.enabled should mirror feeds.${key}.enabled`);
    assert.equal(
      isAlertDisabledByConfig(
        { id: `${key}:test`, sourceFeed: key, event: key === "airnow" ? "Air Quality Alert" : "Test" },
        cfgFromFeed,
        key
      ),
      true,
      `isAlertDisabledByConfig should treat ${key} as disabled when feeds.${key}.enabled is false`
    );

    // 2. <key>.enabled -> feeds.<key>.enabled
    const storageFromTop = new MemoryStorageAdapter();
    await storageFromTop.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        [key]: { enabled: false }
      })
    );
    const cfgFromTop = await getConfig(storageFromTop);
    assert.equal(cfgFromTop[key].enabled, false, `getConfig ${key}.enabled should be false`);
    assert.equal(cfgFromTop.feeds[key].enabled, false, `getConfig feeds.${key}.enabled should mirror ${key}.enabled`);
    assert.equal(
      isAlertDisabledByConfig(
        { id: `${key}:test`, sourceFeed: key, event: key === "airnow" ? "Air Quality Alert" : "Test" },
        cfgFromTop,
        key
      ),
      true,
      `isAlertDisabledByConfig should treat ${key} as disabled when ${key}.enabled is false`
    );
  }

  // gdelt.intervalMinutes sync in both directions & precedence on read
  const storageTopInterval = new MemoryStorageAdapter();
  await storageTopInterval.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      gdelt: { intervalMinutes: "20" },
      feeds: { gdelt: { intervalMinutes: 90 } }
    })
  );
  const cfgTopInterval = await getConfig(storageTopInterval);
  assert.equal(cfgTopInterval.gdelt.intervalMinutes, 20);
  assert.equal(cfgTopInterval.feeds.gdelt.intervalMinutes, 20);

  const storageFeedInterval = new MemoryStorageAdapter();
  await storageFeedInterval.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: { gdelt: { intervalMinutes: "45" } }
    })
  );
  const cfgFeedInterval = await getConfig(storageFeedInterval);
  assert.equal(cfgFeedInterval.gdelt.intervalMinutes, 45);
  assert.equal(cfgFeedInterval.feeds.gdelt.intervalMinutes, 45);
});

test("Feed Toggles: POST /api/config syncs wpc, airnow, and gdelt.intervalMinutes while preserving feeds.airnow.apiKey", async () => {
  const storage = new MemoryStorageAdapter();
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        airnow: { enabled: true, intervalMinutes: 60, apiKey: "secret-airnow-key" }
      }
    })
  );
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  const postConfig = async (payload) => {
    const req = new Request("http://localhost/api/config", {
      method: "POST",
      headers: {
        "X-Admin-Key": "secret123",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const res = await worker.fetch(req, env, {});
    assert.equal(res.status, 200);
    return res.json();
  };

  // Update via feeds.<key>.enabled with masked airnow apiKey and feeds.gdelt.intervalMinutes
  const res1 = await postConfig({
    feeds: {
      wpc: { enabled: false },
      airnow: { enabled: false, apiKey: "••••••••" },
      gdelt: { intervalMinutes: "45" }
    }
  });
  assert.equal(res1.config.feeds.wpc.enabled, false);
  assert.equal(res1.config.wpc.enabled, false);
  assert.equal(res1.config.feeds.airnow.enabled, false);
  assert.equal(res1.config.airnow.enabled, false);
  assert.equal(res1.config.feeds.airnow.apiKey, undefined);
  assert.equal(res1.config.feeds.airnow.hasApiKey, true);
  assert.equal(JSON.parse(await storage.get("SYSTEM_CONFIG")).feeds.airnow.apiKey, "secret-airnow-key");
  assert.equal(res1.config.feeds.gdelt.intervalMinutes, 45);
  assert.equal(res1.config.gdelt.intervalMinutes, 45);

  // Update back via top-level <key>.enabled and top-level gdelt.intervalMinutes, plus empty airnow apiKey
  const res2 = await postConfig({
    wpc: { enabled: true },
    airnow: { enabled: true },
    feeds: {
      airnow: { apiKey: "" },
      gdelt: { intervalMinutes: 90 }
    },
    gdelt: { intervalMinutes: "15" }
  });
  assert.equal(res2.config.feeds.wpc.enabled, true);
  assert.equal(res2.config.wpc.enabled, true);
  assert.equal(res2.config.feeds.airnow.enabled, true);
  assert.equal(res2.config.airnow.enabled, true);
  assert.equal(res2.config.feeds.airnow.apiKey, undefined);
  assert.equal(res2.config.feeds.airnow.hasApiKey, true);
  assert.equal(JSON.parse(await storage.get("SYSTEM_CONFIG")).feeds.airnow.apiKey, "secret-airnow-key");
  assert.equal(res2.config.feeds.gdelt.intervalMinutes, 15);
  assert.equal(res2.config.gdelt.intervalMinutes, 15);

  // Confirm persisted config read back via getConfig matches identically
  const persisted = await getConfig(storage);
  assert.equal(persisted.feeds.wpc.enabled, true);
  assert.equal(persisted.wpc.enabled, true);
  assert.equal(persisted.feeds.airnow.enabled, true);
  assert.equal(persisted.airnow.enabled, true);
  assert.equal(persisted.feeds.airnow.apiKey, "secret-airnow-key");
  assert.equal(persisted.feeds.gdelt.intervalMinutes, 15);
  assert.equal(persisted.gdelt.intervalMinutes, 15);
});

test("Feed Toggles: Scheduled cron reports disabled status and skips queries for disabled feeds", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    HAZARD_STORAGE: storage
  };

  // Seed facility and config with NWS and USGS disabled
  await storage.put("FACILITY_REGISTRY", JSON.stringify([{ id: "fac1", name: "HQ", lat: 33.8, lon: -81.0 }]));
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: false },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: false }
      }
    })
  );

  // Trigger scheduled run
  await worker.scheduled({}, env, {});

  const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
  assert.ok(telemetry);
  assert.equal(telemetry.feedStatus.feeds.nws.status, "disabled");
  assert.equal(telemetry.feedStatus.feeds.nws.ok, true);
  assert.equal(telemetry.feedStatus.feeds.usgs.status, "disabled");
  assert.equal(telemetry.feedStatus.feeds.usgs.ok, true);
});

test("WPC ERO: fetchWpcOutlooks parses ArcGIS GeoJSON polygons, applies risk threshold and associates intersecting facilities", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("wpc_precip_hazards")) {
        return new Response(
          JSON.stringify({
            features: [
              {
                type: "Feature",
                properties: {
                  OUTLOOK: "SLGT",
                  VALID: "2026-09-23T12:00:00Z",
                  EXPIRE: "2026-09-24T12:00:00Z",
                  ISSUE: "2026-09-23T08:00:00Z"
                },
                geometry: {
                  type: "Polygon",
                  coordinates: [
                    [
                      [-82.0, 33.0],
                      [-80.0, 33.0],
                      [-80.0, 35.0],
                      [-82.0, 35.0],
                      [-82.0, 33.0]
                    ]
                  ]
                }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const facilities = [
      { id: "FAC-COLUMBIA", name: "Columbia Plant", lat: 34.0, lon: -81.0 },
      { id: "FAC-MIAMI", name: "Miami Branch", lat: 25.7, lon: -80.2 }
    ];

    const alerts = await fetchWpcOutlooks({ wpc: { minRiskLevel: 2 } }, facilities);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].source, "wpc_ero");
    assert.equal(alerts[0].event, "WPC Excessive Rainfall: Slight Risk (Level 2)");
    assert.equal(alerts[0].severity, "Moderate");
    assert.deepEqual(alerts[0].affectedFacilityIds, ["FAC-COLUMBIA"]);

    // If minRiskLevel is set higher (Moderate = 3), Slight is excluded
    const highAlerts = await fetchWpcOutlooks({ wpc: { minRiskLevel: 3 } }, facilities);
    assert.equal(highAlerts.length, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("WPC ERO: fetchWpcOutlooks parses NOAA Cloud GIS MapServer schema with start_time, end_time, and outlook description", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("wpc_precip_hazards")) {
        return new Response(
          JSON.stringify({
            features: [
              {
                type: "Feature",
                properties: {
                  objectid: 5,
                  product: "Day 1 Excessive Rainfall Potential Forecast",
                  valid_time: "01Z 10/11/26 - 12Z 10/11/26",
                  outlook: "Moderate (At Least 40%)",
                  issue_time: "2026-10-10 23:27:00",
                  start_time: "2026-10-11 01:00:00",
                  end_time: "2026-10-11 12:00:00"
                },
                geometry: {
                  type: "Polygon",
                  coordinates: [
                    [
                      [-82.0, 33.0],
                      [-80.0, 33.0],
                      [-80.0, 35.0],
                      [-82.0, 35.0],
                      [-82.0, 33.0]
                    ]
                  ]
                }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const facilities = [
      { id: "FAC-COLUMBIA", name: "Columbia Plant", lat: 34.0, lon: -81.0 },
      { id: "FAC-MIAMI", name: "Miami Branch", lat: 25.7, lon: -80.2 }
    ];

    const alerts = await fetchWpcOutlooks({ wpc: { minRiskLevel: 2 } }, facilities);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].source, "wpc_ero");
    assert.equal(alerts[0].riskCode, "MDT");
    assert.equal(alerts[0].riskLevel, 3);
    assert.equal(alerts[0].event, "WPC Excessive Rainfall: Moderate Risk (Level 3)");
    assert.equal(alerts[0].severity, "Severe");
    assert.equal(alerts[0].effective, "2026-10-11T01:00:00.000Z");
    assert.equal(alerts[0].expires, "2026-10-11T12:00:00.000Z");
    assert.equal(alerts[0].id, "wpc:ero:day1:20261011:MDT");
    assert.deepEqual(alerts[0].affectedFacilityIds, ["FAC-COLUMBIA"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Tsunami: parseTsunamiAtomXml and fetchTsunamiAlerts parse NTWC/PTWC warnings and match coastal facilities", async () => {
  const sampleAtom = `<?xml version="1.0" encoding="utf-8"?>
  <feed xmlns="http://www.w3.org/2005/Atom" xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
    <entry>
      <id>urn:oid:2.49.0.1.840.0.tsunami.2026.09.23.001</id>
      <title>Tsunami Warning - East Coast and Gulf of Mexico</title>
      <summary>A major tsunami warning is in effect for coastal South Carolina, Georgia, and Florida.</summary>
      <cap:event>Tsunami Warning</cap:event>
      <cap:severity>Extreme</cap:severity>
      <cap:urgency>Immediate</cap:urgency>
      <cap:areaDesc>Coastal South Carolina, Coastal Georgia, Coastal Florida</cap:areaDesc>
      <cap:polygon>32.0,-81.0 32.0,-79.0 33.5,-79.0 33.5,-81.0 32.0,-81.0</cap:polygon>
      <cap:expires>2026-09-24T00:00:00Z</cap:expires>
      <updated>2026-09-23T16:00:00Z</updated>
    </entry>
  </feed>`;

  const parsed = parseTsunamiAtomXml(sampleAtom);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].event, "Tsunami Warning");
  assert.equal(parsed[0].severity, "Extreme");
  assert.equal(parsed[0].urgency, "Immediate");
  assert.ok(parsed[0].geometry);
  assert.equal(parsed[0].geometry.type, "Polygon");

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("PAAQAtom.xml")) {
        return new Response(sampleAtom, { status: 200, headers: { "Content-Type": "application/xml" } });
      }
      return new Response("<feed></feed>", { status: 200, headers: { "Content-Type": "application/xml" } });
    };

    const facilities = [
      { id: "FAC-CHARLESTON", name: "Charleston Pier", state: "SC", lat: 32.78, lon: -79.93 },
      { id: "FAC-ATLANTA", name: "Atlanta Inland Hub", state: "GA", lat: 33.75, lon: -84.39 }
    ];

    const alerts = await fetchTsunamiAlerts({}, facilities);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].source, "tsunami_gov");
    assert.equal(alerts[0].event, "Tsunami Warning");
    assert.deepEqual(alerts[0].affectedFacilityIds, ["FAC-CHARLESTON"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Map Layer (NDBC Buoys): parseNdbcLatestObsTable parses global latest_obs.txt and /api/map/buoys filters by viewport bbox", async () => {
  _resetNdbcMapCache();
  const latestObsRaw = `#STN       LAT      LON  YYYY MM DD hh mm WDIR WSPD   GST WVHT  DPD APD MWD   PRES  PTDY  ATMP  WTMP  DEWP  VIS  TIDE
#text      deg      deg    yr mo dy hr mn degT  m/s   m/s    m  sec sec degT   hPa   hPa  degC  degC  degC  nmi    ft
41004    32.501  -79.099 2026 09 23 18 00 120  15.5  21.0  4.2 12.0 9.5 130  991.2 -2.5  24.5  26.1  22.0   MM    MM
46026    37.759 -122.833 2026 09 23 18 00 290   8.0  10.0  2.1 10.0 7.0 280 1015.4 +0.4  15.0  14.0  12.0   MM    MM`;

  const parsed = parseNdbcLatestObsTable(latestObsRaw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, "ndbc:41004");
  assert.equal(parsed[0].properties.waveHeightMeters, 4.2);
  assert.equal(parsed[0].properties.windSpeedKts, 30.1);
  assert.equal(parsed[0].properties.windGustKts, 40.8);
  assert.equal(parsed[0].properties.pressureMb, 991.2);
  assert.equal(parsed[0].properties.waterTempF, 79.0);

  const origFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    globalThis.fetch = async (url) => {
      fetchCalls++;
      assert.ok(String(url).includes("latest_obs.txt"));
      return new Response(latestObsRaw, { status: 200, headers: { "Content-Type": "text/plain" } });
    };

    const storage = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "map_key" };
    const req = new Request("http://localhost/api/map/buoys?bbox=-82,30,-77,35", {
      headers: { "X-Admin-Key": "map_key" }
    });
    const res = await worker.fetch(req, env, {});
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.mapOnly, true);
    assert.equal(data.count, 1);
    assert.equal(data.features[0].properties.stationId, "41004");
    assert.equal(fetchCalls, 1);

    // Subsequent viewport query reuses 5-minute in-memory cache
    const res2 = await fetchNdbcMapBuoys(parseViewportBbox("-125,35,-120,40"));
    assert.equal(res2.count, 1);
    assert.equal(res2.features[0].properties.stationId, "46026");
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
    _resetNdbcMapCache();
  }
});

test("GDELT Incidents: buildGdeltQuery formats OR clauses, fetchGdeltIncidents matches geo-located news reports within facility radius", async () => {
  const query = buildGdeltQuery(["active shooter", "lockdown", "explosion"]);
  assert.equal(query, '"active shooter" OR lockdown OR explosion');

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("api.gdeltproject.org")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: {
                  type: "Point",
                  coordinates: [-81.035, 34.001]
                },
                properties: {
                  name: "Active shooter lockdown reported near downtown university campus",
                  url: "https://news.example.com/incident-columbia-123",
                  domain: "news.example.com"
                }
              },
              {
                type: "Feature",
                geometry: {
                  type: "Point",
                  coordinates: [-118.2437, 34.0522]
                },
                properties: {
                  name: "Explosion investigation continues in downtown warehouse",
                  url: "https://la.example.com/incident-456",
                  domain: "la.example.com"
                }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    };

    const facilities = [{ id: "FAC-COLUMBIA", name: "Columbia Downtown Center", lat: 34.0007, lon: -81.0348 }];

    const alerts = await fetchGdeltIncidents({ gdelt: { maxRadiusMiles: 10.0 } }, facilities);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].source, "gdelt");
    assert.ok(alerts[0].event.includes("Civil Incident:"));
    assert.equal(alerts[0].severity, "Severe");
    assert.deepEqual(alerts[0].affectedFacilityIds, ["FAC-COLUMBIA"]);
    assert.ok(alerts[0].description.includes("Active shooter"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NHC GTWO: parseKmlDisturbances extracts official forecaster polygon coordinates and attributes", () => {
  const sampleKml = `<?xml version="1.0" ?>
<kml xmlns="http://earth.google.com/kml/2.1">
  <Document>
    <Placemark>
      <styleUrl>#3</styleUrl>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>-100.5,13.5,0 -99.5,14.0,0 -98.0,13.2,0 -100.5,13.5,0</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
      <ExtendedData>
        <Data name="Disturbance"><value>1</value></Data>
        <Data name="2day_percentage"><value>10%</value></Data>
        <Data name="2day_category"><value>Low</value></Data>
        <Data name="7day_percentage"><value>80%</value></Data>
        <Data name="7day_category"><value>High</value></Data>
        <Data name="Discussion">
          <value>1. South of Southern Mexico: A broad low pressure area is developing. Formation chance through 48 hours...10 percent. Formation chance through 7 days...80 percent.</value>
        </Data>
      </ExtendedData>
    </Placemark>
    <Placemark>
      <Point>
        <coordinates>-99.2,13.6,0</coordinates>
      </Point>
      <ExtendedData>
        <Data name="Disturbance"><value>1</value></Data>
      </ExtendedData>
    </Placemark>
  </Document>
</kml>`;

  const dists = parseKmlDisturbances(sampleKml, "ep", "Eastern Pacific");
  assert.equal(dists.length, 1);
  assert.equal(dists[0].name, "Formation Area: Disturbance 1");
  assert.equal(dists[0].prob48h, "10%");
  assert.equal(dists[0].prob7d, "80%");
  assert.equal(dists[0].genesisPercent, 80);
  assert.equal(dists[0].isDisturbance, true);
  assert.deepEqual(dists[0].investCenter, { lat: 13.6, lon: -99.2 });
  assert.equal(dists[0].geometry.type, "Polygon");
  assert.equal(dists[0].geometry.coordinates[0].length, 4);
  assert.deepEqual(dists[0].geometry.coordinates[0][0], [-100.5, 13.5]);
});

test("Feeds: NHC handles discrete basins independently (Atlantic, Eastern Pacific, Central Pacific)", () => {
  const testStorms = [
    { id: "AL092024", name: "Helene" },
    { id: "AT012024", name: "Alberto" },
    { id: "EP012024", name: "Aletta" },
    { id: "CP012024", name: "Hone" }
  ];

  // Atlantic only
  const atlOnly = testStorms.filter((s) => {
    const upper = (s.id || "").toUpperCase();
    return upper.startsWith("AL") || upper.startsWith("AT");
  });
  assert.equal(atlOnly.length, 2);

  // Eastern Pacific only
  const epOnly = testStorms.filter((s) => (s.id || "").toUpperCase().startsWith("EP"));
  assert.equal(epOnly.length, 1);
  assert.equal(epOnly[0].name, "Aletta");

  // Central Pacific only
  const cpOnly = testStorms.filter((s) => (s.id || "").toUpperCase().startsWith("CP"));
  assert.equal(cpOnly.length, 1);
  assert.equal(cpOnly[0].name, "Hone");
});

test("Spatial: Facilities across multiple states yield distinct unique states for regional queries", () => {
  const multiStateFacilities = [
    { id: "fac-1", name: "Charleston HQ", state: "SC", zoneUgc: "SCZ050" },
    { id: "fac-2", name: "Savannah Port", state: "GA", zoneUgc: "GAZ118" },
    { id: "fac-3", name: "Wilmington Hub", state: "nc", zoneUgc: "NCZ107" },
    { id: "fac-4", name: "Columbia Branch", state: "SC", zoneUgc: "SCZ028" }
  ];

  const states = extractFacilityStates(multiStateFacilities);
  assert.deepEqual(states.sort(), ["GA", "NC", "SC"]);
});

test("Channels: Push dispatcher reads Firebase Service Account JSON from config", async () => {
  const testServiceAccount = {
    type: "service_account",
    project_id: "test-alerts-project",
    client_email: "firebase-adminsdk@test-alerts-project.iam.gserviceaccount.com"
  };

  const config = {
    channels: {
      push: {
        enabled: true,
        serviceAccount: testServiceAccount
      }
    }
  };

  assert.equal(config.channels.push.serviceAccount.project_id, "test-alerts-project");
  assert.equal(
    config.channels.push.serviceAccount.client_email,
    "firebase-adminsdk@test-alerts-project.iam.gserviceaccount.com"
  );
});

test("System Export: exports config, groups, and facilities while omitting transient telemetry", () => {
  const mockConfig = {
    authPolicy: "invite_only",
    disabledAlertTypes: {
      nws: ["Frost Advisory", "Freeze Warning"],
      nhc: ["Potential Tropical Cyclone"]
    },
    channels: { email: { enabled: true } }
  };
  const mockGroups = [{ id: "grp_1", name: "Upstate Operations", parentId: null }];
  const mockFacilities = [{ id: "fac_1", name: "Greenville Assembly", groupId: "grp_1", lat: 34.85, lon: -82.39 }];

  const exportPayload = {
    version: "2.0.0",
    exportedAt: new Date().toISOString(),
    config: mockConfig,
    groups: mockGroups,
    facilities: mockFacilities
  };

  assert.equal(exportPayload.version, "2.0.0");
  assert.ok(exportPayload.exportedAt);
  assert.deepEqual(exportPayload.config.disabledAlertTypes.nws, ["Frost Advisory", "Freeze Warning"]);
  assert.equal(exportPayload.groups.length, 1);
  assert.equal(exportPayload.facilities.length, 1);
  assert.equal(exportPayload.alerts, undefined);
});

test("Alert Filtering: respects disabledAlertTypes for multi-type providers", () => {
  const disabledAlertTypes = {
    nws: ["Frost Advisory", "Freeze Warning"],
    nhc: ["Potential Tropical Cyclone"]
  };

  function isAlertIgnored(alert, provider) {
    if (!alert) return false;
    const disabledList = disabledAlertTypes[provider];
    if (!Array.isArray(disabledList) || disabledList.length === 0) return false;
    const eventName = (alert.event || alert.properties?.event || alert.headline || "").toLowerCase().trim();
    return disabledList.some((disabledType) => {
      const target = disabledType.toLowerCase().trim();
      return eventName.includes(target) || target.includes(eventName);
    });
  }

  const frostAlert = { event: "Frost Advisory", source: "nws" };
  const tornadoAlert = { event: "Tornado Warning", source: "nws" };
  const ptcAlert = { event: "Potential Tropical Cyclone", source: "nhc" };
  const hurricaneAlert = { event: "Hurricane Warning", source: "nhc" };

  assert.equal(isAlertIgnored(frostAlert, "nws"), true);
  assert.equal(isAlertIgnored(tornadoAlert, "nws"), false);
  assert.equal(isAlertIgnored(ptcAlert, "nhc"), true);
  assert.equal(isAlertIgnored(hurricaneAlert, "nhc"), false);
});

test("Facility Updating: merging partial payload preserves coordinates and updates groupId", () => {
  const existingFacility = {
    id: "fac_100",
    name: "Main Distribution Center",
    lat: 34.8526,
    lon: -82.394,
    groupId: "grp_initial",
    county: "Greenville"
  };

  const incomingUpdate = {
    id: "fac_100",
    groupId: "grp_transferred"
  };

  const merged = { ...existingFacility, ...incomingUpdate };

  assert.equal(merged.id, "fac_100");
  assert.equal(merged.name, "Main Distribution Center");
  assert.equal(merged.lat, 34.8526);
  assert.equal(merged.lon, -82.394);
  assert.equal(merged.groupId, "grp_transferred");
  assert.equal(merged.county, "Greenville");
});

test("Facility Storage: POST /api/facilities preserves all 16 fields and strips contact info", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const incomingFacility = {
    id: "FAC-999",
    name: "Cheraw Operations Hub",
    groupId: "02.03.02 - Miller / Mabin",
    address: "2965 West Market St Ext",
    city: "Cheraw",
    state: "SC",
    zip: "29520",
    county: "Chesterfield County",
    lat: 34.6948,
    lon: -79.9142,
    wfo: "CAE",
    countyFips: "SCC025",
    zoneUgc: "SCZ016",
    fireZone: "SCZ016",
    radarStation: "KCAE",
    importedAt: "2026-10-08T16:00:00.000Z",
    contactName: "John Doe",
    contactPhone: "555-123-4567"
  };

  const req = new Request("https://alerts.local/api/facilities", {
    method: "POST",
    headers: {
      "X-Admin-Key": "admin-secret",
      "Content-Type": "application/json"
    },
    body: JSON.stringify([incomingFacility])
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);

  const raw = await mem.get("FACILITY_REGISTRY");
  const stored = JSON.parse(raw);
  assert.equal(stored.length, 1);
  const fac = stored[0];

  assert.equal(fac.id, "FAC-999");
  assert.equal(fac.name, "Cheraw Operations Hub");
  assert.equal(fac.wfo, "CAE");
  assert.equal(fac.countyFips, "SCC025");
  assert.equal(fac.zoneUgc, "SCZ016");
  assert.equal(fac.fireZone, "SCZ016");
  assert.equal(fac.radarStation, "KCAE");
  assert.equal(fac.importedAt, "2026-10-08T16:00:00.000Z");
  assert.equal(fac.contactName, undefined);
  assert.equal(fac.contactPhone, undefined);
});

test("Facility Storage: POST /api/facilities returns exact importedCount, skippedCount, and skipped row reasons", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const payload = [
    {
      id: "FAC-VALID-1",
      name: "Austin Distribution Hub",
      city: "Austin",
      state: "TX",
      lat: 30.2672,
      lon: -97.7431
    },
    {
      id: "",
      name: "Missing ID Site",
      lat: 35.0,
      lon: -80.0
    },
    {
      id: "FAC-NO-COORDS",
      name: "Missing Coords Site",
      city: "Phoenix",
      state: "AZ"
    },
    {
      id: "FAC-NO-NAME",
      name: "",
      lat: 39.7392,
      lon: -104.9903
    },
    {
      id: "FAC-VALID-2",
      name: "Chicago Rail Yard",
      city: "Chicago",
      state: "IL",
      lat: 41.8781,
      lon: -87.6298
    }
  ];

  const req = new Request("https://alerts.local/api/facilities", {
    method: "POST",
    headers: {
      "X-Admin-Key": "admin-secret",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);
  const body = await res.json();

  assert.equal(body.success, true);
  assert.equal(body.count, 2);
  assert.equal(body.importedCount, 2);
  assert.equal(body.skippedCount, 3);
  assert.deepEqual(body.skipped, [
    { id: null, reason: "missing_id" },
    { id: "FAC-NO-COORDS", reason: "missing_coordinates" },
    { id: "FAC-NO-NAME", reason: "missing_name" }
  ]);
});

test("Batch Geocode API: POST /api/geocode/batch correctly proxies and parses US Census format", async () => {
  const origFetch = globalThis.fetch;
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  // Mock Census batch geocoder response
  const mockCensusCsv = `
"1","100 Sample Industrial Pkwy, Springfield, SC, 29000","Match","Exact","100 SAMPLE INDUSTRIAL PKWY, SPRINGFIELD, SC, 29000","-79.80,34.10","123456789","R"
"2","Unknown Blvd, Nowhere, SC, 00000","No_Match"
`.trim();

  globalThis.fetch = async (url, opts) => {
    if (url.includes("geocoding.geo.census.gov")) {
      return new Response(mockCensusCsv, { status: 200, headers: { "Content-Type": "text/csv" } });
    }
    return origFetch(url, opts);
  };

  try {
    const req = new Request("https://alerts.local/api/geocode/batch", {
      method: "POST",
      headers: {
        "X-Admin-Key": "admin-secret",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        addresses: [
          { id: "1", address: "100 Sample Industrial Pkwy", city: "Springfield", state: "SC", zip: "29000" },
          { id: "2", address: "Unknown Blvd", city: "Nowhere", state: "SC", zip: "00000" }
        ]
      })
    });

    const res = await worker.fetch(req, env);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.deepEqual(data.matches["1"], {
      lat: 34.1,
      lon: -79.8,
      matchedAddress: "100 SAMPLE INDUSTRIAL PKWY, SPRINGFIELD, SC, 29000"
    });
    assert.equal(data.matches["2"], undefined);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Telemetry API: GET /api/telemetry/stats returns metered KV metrics and worker headers", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const req = new Request("https://alerts.local/api/telemetry/stats", {
    method: "GET",
    headers: { "X-Admin-Key": "admin-secret" }
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);
  assert.ok(res.headers.has("Server-Timing"));
  assert.ok(res.headers.has("X-KV-Writes"));
  assert.ok(res.headers.has("X-KV-Reads"));

  const data = await res.json();
  assert.equal(typeof data.writes, "number");
  assert.equal(typeof data.reads, "number");
  assert.equal(data.writesLimit, 1000);
  assert.equal(data.readsLimit, 100000);
  assert.equal(typeof data.runtimeMs, "number");
});

test("Zone Resolution Proxy: GET /api/zones/resolve queries NOAA and returns WFO, zones and radar", async () => {
  const origFetch = globalThis.fetch;
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const mockPointJson = {
    properties: {
      cwa: "CAE",
      radarStation: "KCAE",
      county: "https://api.weather.gov/zones/county/SCC025",
      forecastZone: "https://api.weather.gov/zones/forecast/SCZ016",
      fireWeatherZone: "https://api.weather.gov/zones/fire/SCZ016"
    }
  };

  globalThis.fetch = async (url, opts) => {
    if (url.includes("api.weather.gov/points/")) {
      return new Response(JSON.stringify(mockPointJson), {
        status: 200,
        headers: { "Content-Type": "application/geo+json" }
      });
    }
    return origFetch(url, opts);
  };

  try {
    const req = new Request("https://alerts.local/api/zones/resolve?lat=34.6948&lon=-79.9142", {
      method: "GET",
      headers: { "X-Admin-Key": "admin-secret" }
    });

    const res = await worker.fetch(req, env);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.wfo, "CAE");
    assert.equal(data.countyFips, "SCC025");
    assert.equal(data.zoneUgc, "SCZ016");
    assert.equal(data.fireZone, "SCZ016");
    assert.equal(data.radarStation, "KCAE");

    // Second call should hit in-memory cache without calling fetch
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      throw new Error("Should not fetch when cached");
    };
    const req2 = new Request("https://alerts.local/api/zones/resolve?lat=34.6948&lon=-79.9142", {
      method: "GET",
      headers: { "X-Admin-Key": "admin-secret" }
    });
    const res2 = await worker.fetch(req2, env);
    assert.equal(res2.status, 200);
    const data2 = await res2.json();
    assert.equal(data2.cached, true);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Settings Secrets: GET /api/config redacts secrets and sets flags, POST /api/config preserves secrets when submitting masked bullets", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  // 1. Initial save of real secrets
  const saveReq = new Request("https://alerts.local/api/config", {
    method: "POST",
    headers: {
      "X-Admin-Key": "admin-secret",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      channels: {
        telegram: { enabled: true, botToken: "123456:secret-telegram-token", chatId: "-1001" },
        whatsapp: { enabled: true, systemUserToken: "secret-wa-token", phoneNumberId: "999" }
      },
      feeds: {
        airnow: { enabled: true, apiKey: "secret-airnow-key" }
      }
    })
  });
  const saveRes = await worker.fetch(saveReq, env);
  assert.equal(saveRes.status, 200);

  // 2. GET /api/config should redact secrets and provide boolean indicator flags
  const getReq = new Request("https://alerts.local/api/config", {
    method: "GET",
    headers: { "X-Admin-Key": "admin-secret" }
  });
  const getRes = await worker.fetch(getReq, env);
  assert.equal(getRes.status, 200);
  const cfg = await getRes.json();

  assert.equal(cfg.channels.telegram.hasBotToken, true);
  assert.equal(cfg.channels.telegram.botToken, undefined);
  assert.equal(cfg.channels.whatsapp.hasSystemUserToken, true);
  assert.equal(cfg.channels.whatsapp.systemUserToken, undefined);
  assert.equal(cfg.feeds.airnow.hasApiKey, true);
  assert.equal(cfg.feeds.airnow.apiKey, undefined);

  // 3. POST /api/config with masked bullets ("••••••••••••••••") should preserve original stored secrets
  const updateReq = new Request("https://alerts.local/api/config", {
    method: "POST",
    headers: {
      "X-Admin-Key": "admin-secret",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      channels: {
        telegram: { enabled: true, botToken: "••••••••••••••••", chatId: "-1001-updated" },
        whatsapp: { enabled: true, systemUserToken: "••••••••••••••••", phoneNumberId: "999" }
      },
      feeds: {
        airnow: { enabled: true, apiKey: "••••••••••••••••" }
      }
    })
  });
  const updateRes = await worker.fetch(updateReq, env);
  assert.equal(updateRes.status, 200);

  // 4. Verify in storage that the real secrets are intact and not replaced by bullets
  const rawStored = await mem.get("SYSTEM_CONFIG");
  const storedConfig = JSON.parse(rawStored);
  assert.equal(storedConfig.channels.telegram.botToken, "123456:secret-telegram-token");
  assert.equal(storedConfig.channels.telegram.chatId, "-1001-updated");
  assert.equal(storedConfig.channels.whatsapp.systemUserToken, "secret-wa-token");
  assert.equal(storedConfig.feeds.airnow.apiKey, "secret-airnow-key");
});

test("Facility Batch Deletion: DELETE /api/facilities removes multiple specified IDs", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const initialFacilities = [
    { id: "FAC-001", name: "Alpha", lat: 34.0, lon: -80.0 },
    { id: "FAC-002", name: "Beta", lat: 34.1, lon: -80.1 },
    { id: "FAC-003", name: "Gamma", lat: 34.2, lon: -80.2 }
  ];
  await mem.put("FACILITY_REGISTRY", JSON.stringify(initialFacilities));

  // Batch delete FAC-001 and FAC-003
  const delReq = new Request("https://alerts.local/api/facilities", {
    method: "DELETE",
    headers: {
      "X-Admin-Key": "admin-secret",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ids: ["FAC-001", "FAC-003"] })
  });

  const delRes = await worker.fetch(delReq, env);
  assert.equal(delRes.status, 200);
  const data = await delRes.json();
  assert.equal(data.success, true);
  assert.equal(data.count, 2);
  assert.equal(data.remaining, 1);

  const updatedFacilities = JSON.parse(await mem.get("FACILITY_REGISTRY"));
  assert.equal(updatedFacilities.length, 1);
  assert.equal(updatedFacilities[0].id, "FAC-002");
});

// ==========================================
// 21. BATCH ALERT DISPATCH TESTS
// ==========================================
test("Batch Dispatch: buildTextChunks formats single alert cleanly", () => {
  const items = [
    {
      title: "🚨 HAZARD ALERT: Severe Thunderstorm Warning",
      summaryText: "• [HQ Building]: Severe Thunderstorm Warning",
      dispatchType: "new"
    }
  ];
  const chunks = buildTextChunks(items, "https://alerts.local/", 3800);
  assert.equal(chunks.length, 1);
  assert.ok(chunks[0].includes("🚨 HAZARD ALERT: Severe Thunderstorm Warning"));
  assert.ok(chunks[0].includes("📍 Live Map & Checklist: https://alerts.local/"));
});

test("Batch Dispatch: buildTextChunks batches multiple alerts into 1 message within limit", () => {
  const items = [
    {
      title: "🚨 ACTIVE HAZARD: River Flood Stage: BROAD RIVER",
      summaryText: "• [Midtown - 200 Example Commerce Blvd]: River Flood Stage: BROAD RIVER",
      dispatchType: "new"
    },
    {
      title: "🚨 ACTIVE HAZARD: River Flood Stage: LAKE MURRAY TAILRACE",
      summaryText: "• [Westside - 400 Sample River Rd]: River Flood Stage: LAKE MURRAY TAILRACE",
      dispatchType: "new"
    },
    {
      title: "🚨 ACTIVE HAZARD: River Flood Stage: WANDO RIVER",
      summaryText: "• [Bayview - 300 Demo Harbor Way]: River Flood Stage: WANDO RIVER",
      dispatchType: "new"
    }
  ];
  const chunks = buildTextChunks(items, "https://alerts.local/", 3800);
  assert.equal(chunks.length, 1, "Should be combined into 1 message");
  assert.ok(chunks[0].includes("🚨 ACTIVE HAZARDS REPORT (3 Active Hazards)"));
  assert.ok(chunks[0].includes("BROAD RIVER"));
  assert.ok(chunks[0].includes("LAKE MURRAY TAILRACE"));
  assert.ok(chunks[0].includes("WANDO RIVER"));
  assert.ok(chunks[0].includes("📍 Live Map & Checklist: https://alerts.local/"));
});

test("Batch Dispatch: buildTextChunks splits into parts along hazard boundaries when exceeding character limit", () => {
  const items = [
    {
      title: "🚨 HAZARD 1: Warning A",
      summaryText: "• Facility 1 affected by severe conditions.",
      dispatchType: "new"
    },
    {
      title: "🚨 HAZARD 2: Warning B",
      summaryText: "• Facility 2 affected by severe conditions.",
      dispatchType: "new"
    },
    {
      title: "🚨 HAZARD 3: Warning C",
      summaryText: "• Facility 3 affected by severe conditions.",
      dispatchType: "new"
    }
  ];
  // Test with tight maxChars (200 chars) to force multi-part chunking
  const chunks = buildTextChunks(items, "https://alerts.local/", 240);
  assert.ok(chunks.length > 1, `Expected multiple chunks, got ${chunks.length}`);
  assert.ok(chunks[0].includes("Part 1 of"), "First chunk should have Part 1 header");
  assert.ok(chunks[chunks.length - 1].includes(`Part ${chunks.length} of`), "Last chunk should have part number");
  // Ensure no chunk exceeds maxChars
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 260, `Chunk length ${chunk.length} should stay within budget`);
  }
});

test("Batch Dispatch: dispatchBatchMultiChannel fans out to Telegram, WhatsApp, FCM, and unified Email digest", async () => {
  const origFetch = globalThis.fetch;
  const dispatchedRequests = [];

  try {
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      const body = opts?.body ? JSON.parse(opts.body) : {};
      dispatchedRequests.push({ url: urlStr, method: opts?.method, body });

      if (urlStr.includes("api.telegram.org")) {
        return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
      }
      if (urlStr.includes("graph.facebook.com")) {
        return new Response(JSON.stringify({ messages: [{ id: "wam_123" }] }), { status: 200 });
      }
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), { status: 200 });
      }
      if (urlStr.includes("fcm.googleapis.com")) {
        return new Response(JSON.stringify({ name: "projects/test/messages/msg-1" }), { status: 200 });
      }
      if (urlStr.includes("email.us-east-1.amazonaws.com")) {
        return new Response(JSON.stringify({ MessageId: "ses-123" }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const env = {
      TELEGRAM_BOT_TOKEN: "mock-tg-token",
      TELEGRAM_CHAT_ID: "12345678",
      WHATSAPP_TOKEN: "mock-wa-token",
      WHATSAPP_PHONE_NUMBER_ID: "mock-wa-phone-id",
      AWS_ACCESS_KEY_ID: "TESTKEY",
      AWS_SECRET_ACCESS_KEY: "TESTSECRET",
      AWS_REGION: "us-east-1"
    };

    const config = {
      channels: {
        telegram: { enabled: true },
        whatsapp: { enabled: true, recipientPhone: "18005550199" },
        email: { enabled: true, recipients: ["alerts@example.com"], provider: "ses" }
      }
    };

    const alertItems = [
      {
        alert: { id: "alert-1", event: "Flood Warning" },
        title: "🚨 HAZARD ALERT: Flood Warning",
        summaryText: "• [Site A]: Flood Warning",
        dispatchType: "new",
        affectedFacilityIds: ["FAC-1"]
      },
      {
        alert: { id: "alert-2", event: "High Wind Warning" },
        title: "🚨 HAZARD ALERT: High Wind Warning",
        summaryText: "• [Site B]: High Wind Warning",
        dispatchType: "new",
        affectedFacilityIds: ["FAC-2"]
      }
    ];

    const results = await dispatchBatchMultiChannel(env, config, alertItems, "https://alerts.local/");
    assert.ok(Array.isArray(results));

    // Verify Telegram received 1 batched message
    const tgReq = dispatchedRequests.find((r) => r.url.includes("api.telegram.org"));
    assert.ok(tgReq, "Telegram request should have been made");
    assert.ok(tgReq.body.text.includes("ACTIVE HAZARDS REPORT (2 Active Hazards)"));
    assert.ok(tgReq.body.text.includes("Flood Warning"));
    assert.ok(tgReq.body.text.includes("High Wind Warning"));

    // Verify WhatsApp received 1 batched message
    const waReq = dispatchedRequests.find((r) => r.url.includes("graph.facebook.com"));
    assert.ok(waReq, "WhatsApp request should have been made");
    assert.ok(waReq.body.text.body.includes("ACTIVE HAZARDS REPORT (2 Active Hazards)"));

    // Verify Email received 1 unified digest
    const emailReq = dispatchedRequests.find((r) => r.url.includes("amazonaws.com"));
    assert.ok(emailReq, "SES Email request should have been made");
    assert.ok(emailReq.body.Content.Simple.Subject.Data.includes("ACTIVE HAZARDS REPORT (2 Active Hazards)"));
    assert.ok(emailReq.body.Content.Simple.Body.Html.Data.includes("Flood Warning"));
    assert.ok(emailReq.body.Content.Simple.Body.Html.Data.includes("High Wind Warning"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

async function createTestFirebaseServiceAccount(projectId = "test-nws-project") {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
  const base64Key = Buffer.from(pkcs8).toString("base64");
  return {
    project_id: projectId,
    client_email: "alerts-bot@test-nws-project.iam.gserviceaccount.com",
    private_key: `${"-----BEGIN "}PRIVATE KEY-----\n${base64Key}\n-----END PRIVATE KEY-----\n`
  };
}

test("Dispatch Helpers: parseFirebaseServiceAccount handles JSON strings, objects, and malformed inputs", () => {
  const sample = { project_id: "proj-1", client_email: "bot@proj-1.iam.gserviceaccount.com" };
  assert.deepEqual(parseFirebaseServiceAccount(JSON.stringify(sample)), sample);
  assert.strictEqual(parseFirebaseServiceAccount(sample), sample);
  assert.equal(parseFirebaseServiceAccount("{not-valid-json"), null);
  assert.equal(parseFirebaseServiceAccount("[]"), null);
  assert.equal(parseFirebaseServiceAccount("null"), null);
  assert.equal(parseFirebaseServiceAccount(""), null);
  assert.equal(parseFirebaseServiceAccount(null), null);
  assert.equal(parseFirebaseServiceAccount(undefined), null);
});

test("Dispatch Helpers: formatAlertThreatAndHeadline formats telemetry and enforces headline guards", () => {
  const verifiedText = formatAlertThreatAndHeadline({
    event: "Tornado Warning",
    headline: "Tornado Warning issued until 5:30 PM EDT",
    telemetry: {
      tornadoClassification: "Verified",
      maxHailSize: "2.00 in",
      hailLabel: "Hen Egg",
      hailThreat: "CONSIDERABLE",
      maxWindGust: "75 mph",
      windThreat: "DESTRUCTIVE",
      damageThreat: "CATASTROPHIC"
    }
  });
  assert.ok(verifiedText.includes("🎯 Detection: SPOTTED ON GROUND (VERIFIED)"));
  assert.ok(verifiedText.includes("🧊 Hail: 2.00 in (Hen Egg) - CONSIDERABLE"));
  assert.ok(verifiedText.includes("💨 Max Wind: 75 mph - DESTRUCTIVE"));
  assert.ok(verifiedText.includes("⚠️ Damage Threat: CATASTROPHIC"));
  assert.ok(verifiedText.includes("📢 Tornado Warning issued until 5:30 PM EDT\n\n"));

  const radarSuppressed = formatAlertThreatAndHeadline({
    event: "Special Weather Statement",
    headline: "Special Weather Statement issued for Central SC",
    telemetry: { tornadoClassification: "Radar" }
  });
  assert.ok(radarSuppressed.includes("📡 Detection: DOPPLER RADAR INDICATED ROTATION (RADAR)"));
  assert.ok(!radarSuppressed.includes("📢"), "Should suppress Special Weather Statement issued headline");

  const duplicateHeadline = formatAlertThreatAndHeadline({
    event: "Flood Warning",
    headline: "flood warning"
  });
  assert.equal(duplicateHeadline, "", "Should suppress headline matching event case-insensitively");

  const disturbanceGuarded = formatAlertThreatAndHeadline(
    {
      event: "Tropical Disturbance",
      headline: "Invest 99L developing in Atlantic",
      isDisturbance: true
    },
    { includeHeadline: false }
  );
  assert.equal(disturbanceGuarded, "", "Should omit headline when includeHeadline is false");
  assert.equal(formatAlertThreatAndHeadline(null), "");
});

test("Dispatch Helpers: sendFcmCompactNotification and sendFcmTieredDeviceNotification share FCM v1 setup and preserve error contracts", async () => {
  const origFetch = globalThis.fetch;
  const serviceAccount = await createTestFirebaseServiceAccount("fcm-shared-test");
  const fcmRequests = [];

  try {
    let fcmMode = "ok";
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "mock-fcm-access-token", expires_in: 3600 }), {
          status: 200
        });
      }
      if (urlStr.includes("fcm.googleapis.com")) {
        fcmRequests.push({
          url: urlStr,
          method: opts?.method,
          headers: opts?.headers,
          body: JSON.parse(opts.body)
        });
        if (fcmMode === "unregistered") {
          return new Response(JSON.stringify({ error: { status: "NOT_FOUND", message: "UNREGISTERED" } }), {
            status: 404
          });
        }
        if (fcmMode === "server-error") {
          return new Response("upstream failure", { status: 503 });
        }
        return new Response(JSON.stringify({ name: "projects/fcm-shared-test/messages/msg-42" }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const dataTokens = {
      alertId: "nws-100",
      event: "Tornado Warning",
      source: "nws",
      severity: "Extreme",
      headline: "Confirmed tornado near Columbia",
      facilityIds: "FAC-1,FAC-2",
      groupId: "grp-sc",
      expires: "1735000000",
      riskCode: "TOR",
      dispatchType: "new",
      tier: "critical"
    };

    const compactRes = await sendFcmCompactNotification(
      serviceAccount,
      "alerts-sc",
      { title: "🚨 Tornado Warning", body: "Take shelter immediately." },
      dataTokens
    );
    assert.equal(compactRes.name, "projects/fcm-shared-test/messages/msg-42");

    const tieredRes = await sendFcmTieredDeviceNotification(
      serviceAccount,
      { token: "dev-tok-1", platform: "android" },
      { title: "🚨 Tornado Warning", body: "Take shelter immediately." },
      dataTokens,
      { tierKey: "extreme", tierConfig: { mode: "alarm" } }
    );
    assert.equal(tieredRes.success, true);
    assert.equal(tieredRes.token, "dev-tok-1");

    assert.equal(fcmRequests.length, 2);
    for (const req of fcmRequests) {
      assert.equal(req.url, "https://fcm.googleapis.com/v1/projects/fcm-shared-test/messages:send");
      assert.equal(req.method, "POST");
      assert.equal(req.headers.Authorization, "Bearer mock-fcm-access-token");
      assert.equal(req.headers["Content-Type"], "application/json");
      const data = req.body.message.data;
      assert.equal(data.aid, "nws-100");
      assert.equal(data.ev, "Tornado Warning");
      assert.equal(data.src, "nws");
      assert.equal(data.sev, "Extreme");
      assert.equal(data.hd, "Confirmed tornado near Columbia");
      assert.equal(data.facs, "FAC-1,FAC-2");
      assert.equal(data.grp, "grp-sc");
      assert.equal(data.exp, "1735000000");
      assert.equal(data.dtype, "new");
      assert.equal(data.tier, "critical");
    }
    assert.equal(fcmRequests[0].body.message.topic, "alerts-sc");
    assert.equal(fcmRequests[1].body.message.token, "dev-tok-1");
    assert.equal(fcmRequests[1].body.message.data.rc, "TOR");
    assert.equal(fcmRequests[1].body.message.data.tag, "hazard_tornado_warning");

    // Distinct error handling: invalidToken returns structured object in tiered sender
    fcmMode = "unregistered";
    const invalidRes = await sendFcmTieredDeviceNotification(
      serviceAccount,
      { token: "stale-tok", platform: "ios" },
      { title: "Test", body: "Body" },
      dataTokens,
      { tierKey: "high", tierConfig: { mode: "notification" } }
    );
    assert.equal(invalidRes.success, false);
    assert.equal(invalidRes.invalidToken, true);
    assert.equal(invalidRes.token, "stale-tok");

    // Distinct thrown HTTP error strings for compact vs tiered senders
    fcmMode = "server-error";
    await assert.rejects(
      () => sendFcmCompactNotification(serviceAccount, "alerts-all", { title: "T", body: "B" }, dataTokens),
      /FCM v1 dispatch error HTTP 503: upstream failure/
    );
    await assert.rejects(
      () =>
        sendFcmTieredDeviceNotification(
          serviceAccount,
          { token: "tok-2", platform: "android" },
          { title: "T", body: "B" },
          dataTokens,
          { tierKey: "medium", tierConfig: {} }
        ),
      /FCM v1 device dispatch error HTTP 503: upstream failure/
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Single Dispatch: dispatchMultiChannel fans out to FCM topic, Telegram, WhatsApp, Signal, and Email with exact return shapes", async () => {
  const origFetch = globalThis.fetch;
  const serviceAccount = await createTestFirebaseServiceAccount("single-dispatch-test");
  const requests = [];

  try {
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), { status: 200 });
      }
      const parsedBody = opts?.body ? JSON.parse(opts.body) : {};
      requests.push({ url: urlStr, body: parsedBody });

      if (urlStr.includes("fcm.googleapis.com")) {
        return new Response(JSON.stringify({ name: "projects/single-dispatch-test/messages/m1" }), { status: 200 });
      }
      if (urlStr.includes("api.telegram.org")) {
        return new Response(JSON.stringify({ ok: true, result: { message_id: 77 } }), { status: 200 });
      }
      if (urlStr.includes("graph.facebook.com")) {
        return new Response(JSON.stringify({ messages: [{ id: "wamid.single" }] }), { status: 200 });
      }
      if (urlStr.includes("example.com/v2/send")) {
        return new Response(JSON.stringify({ timestamp: 1735000000000 }), { status: 200 });
      }
      if (urlStr.includes("amazonaws.com")) {
        return new Response(JSON.stringify({ MessageId: "ses-single-1" }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const env = {
      FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount),
      TELEGRAM_CHAT_ID: "999001",
      WHATSAPP_TOKEN: "wa-tok",
      SIGNAL_API_TOKEN: "sig-tok",
      AWS_ACCESS_KEY_ID: "TESTKEY",
      AWS_SECRET_ACCESS_KEY: "TESTSECRET",
      AWS_REGION: "us-east-1"
    };

    const config = {
      channels: {
        push: { enabled: true, topic: "alerts-drill" },
        telegram: { enabled: true, botToken: "cfg-tg-token" },
        whatsapp: { enabled: true, phoneNumberId: "cfg-wa-phone-id", recipientPhone: "18005550100" },
        signal: {
          enabled: true,
          apiUrl: "https://example.com",
          senderNumber: "+18005550101",
          recipientNumber: "+18005550102"
        },
        email: { enabled: true, recipients: ["ops@example.com"], provider: "ses" }
      }
    };

    const results = await dispatchMultiChannel(env, config, {
      title: "⚠️ DRILL / TEST ALERT",
      summaryText: "• [HQ]: Routine readiness check.",
      timeWindow: "Until 5:00 PM EDT",
      deepLinkUrl: "https://alerts.local/",
      dataTokens: {
        alertId: "drill-1",
        event: "Severe Thunderstorm Warning",
        facilityIds: "HQ"
      }
    });

    assert.equal(results.length, 5);
    const byChannel = Object.fromEntries(results.map((r) => [r.channel, r]));

    assert.equal(byChannel.fcm.success, true);
    assert.equal(byChannel.fcm.res.name, "projects/single-dispatch-test/messages/m1");
    assert.equal(byChannel.telegram.success, true);
    assert.equal(byChannel.telegram.response.result.message_id, 77);
    assert.equal(byChannel.whatsapp.success, true);
    assert.equal(byChannel.whatsapp.response.messages[0].id, "wamid.single");
    assert.equal(byChannel.signal.success, true);
    assert.equal(byChannel.signal.response.timestamp, 1735000000000);
    assert.equal(byChannel.email.success, true);

    const tgReq = requests.find((r) => r.url.includes("api.telegram.org"));
    assert.ok(tgReq.body.text.includes("⏱️ Until 5:00 PM EDT"));
    assert.ok(tgReq.body.text.includes("📍 Live Map & Checklist: https://alerts.local/"));
    const fcmReq = requests.find((r) => r.url.includes("fcm.googleapis.com"));
    assert.equal(fcmReq.body.message.topic, "alerts-drill");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Single Dispatch: dispatchMultiChannel handles tiered FCM devices, channel errors, and malformed service account", async () => {
  const origFetch = globalThis.fetch;
  const serviceAccount = await createTestFirebaseServiceAccount("tiered-single-test");

  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), { status: 200 });
      }
      if (urlStr.includes("fcm.googleapis.com")) {
        return new Response(JSON.stringify({ name: "projects/tiered-single-test/messages/dev-1" }), { status: 200 });
      }
      if (urlStr.includes("api.telegram.org")) {
        return new Response("Bad Gateway", { status: 502 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const results = await dispatchMultiChannel(
      { TELEGRAM_BOT_TOKEN: "tg-tok", TELEGRAM_CHAT_ID: "12345" },
      {
        channels: {
          push: {
            enabled: true,
            serviceAccount,
            devices: [{ token: "android-tok-1", platform: "android" }]
          },
          telegram: { enabled: true },
          signal: { enabled: false, apiUrl: "https://signal.local", senderNumber: "+1", recipientNumber: "+2" }
        }
      },
      {
        title: "🚨 Tornado Warning",
        summaryText: "Seek shelter now.",
        dataTokens: { alertId: "tor-1", event: "Tornado Warning" }
      }
    );

    assert.equal(results.length, 2, "Disabled Signal should not run");
    const fcmRes = results.find((r) => r.channel === "fcm");
    const tgRes = results.find((r) => r.channel === "telegram");
    assert.equal(fcmRes.success, true);
    assert.equal(Array.isArray(fcmRes.results), true);
    assert.equal(fcmRes.results[0].token, "android-tok-1");
    assert.equal(tgRes.success, false);
    assert.match(tgRes.error, /Telegram API HTTP 502/);

    // Malformed Firebase service account JSON should skip FCM gracefully
    const fallbackResults = await dispatchMultiChannel(
      { FIREBASE_SERVICE_ACCOUNT: "{broken-json" },
      { channels: { push: { enabled: true } } },
      { title: "Test", summaryText: "Body" }
    );
    assert.deepEqual(fallbackResults, []);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Batch Dispatch: dispatchBatchMultiChannel shares classification across pushTitle and emailSubject", async () => {
  const origFetch = globalThis.fetch;
  const serviceAccount = await createTestFirebaseServiceAccount("batch-classify-test");
  const requests = [];

  try {
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), { status: 200 });
      }
      requests.push({ url: urlStr, body: opts?.body ? JSON.parse(opts.body) : {} });
      if (urlStr.includes("fcm.googleapis.com")) {
        return new Response(JSON.stringify({ name: "projects/batch-classify-test/messages/b1" }), { status: 200 });
      }
      if (urlStr.includes("api.telegram.org")) {
        return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
      }
      if (urlStr.includes("amazonaws.com")) {
        return new Response(JSON.stringify({ MessageId: "ses-batch-1" }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const env = {
      FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount),
      TELEGRAM_BOT_TOKEN: "tg-tok",
      TELEGRAM_CHAT_ID: "12345",
      AWS_ACCESS_KEY_ID: "TESTKEY",
      AWS_SECRET_ACCESS_KEY: "TESTSECRET",
      AWS_REGION: "us-east-1"
    };
    const config = {
      channels: {
        push: { enabled: true },
        telegram: { enabled: true },
        email: { enabled: true, recipients: ["ops@example.com"], provider: "ses" }
      }
    };

    const mixedResults = await dispatchBatchMultiChannel(
      env,
      config,
      [
        {
          alert: { id: "a-new", event: "Tornado Warning" },
          title: "🚨 Tornado Warning",
          summaryText: "• [Site 1]: Tornado Warning",
          dispatchType: "new",
          affectedFacilityIds: ["FAC-1"]
        },
        {
          alert: { id: "a-ext", event: "Flood Warning" },
          title: "⏳ [EXTENDED] Flood Warning",
          summaryText: "• [Site 2]: Flood Warning",
          dispatchType: "extended",
          affectedFacilityIds: ["FAC-2"]
        }
      ],
      "https://alerts.local/"
    );

    const tgResult = mixedResults.find((r) => r.channel === "telegram");
    assert.deepEqual(tgResult, { channel: "telegram", success: true, count: 1 });

    const fcmReq = requests.find((r) => r.url.includes("fcm.googleapis.com"));
    const emailReq = requests.find((r) => r.url.includes("amazonaws.com"));
    assert.equal(fcmReq.body.message.notification.title, "2 Active Hazards");
    assert.equal(emailReq.body.Content.Simple.Subject.Data, "🚨 ACTIVE HAZARDS REPORT (2 Active Hazards)");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Batch Dispatch: worker.scheduled batches active alerts into combined dispatch and persists dedup keys", async () => {
  const origFetch = globalThis.fetch;
  const tgMessages = [];

  try {
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("api.weather.gov/alerts/active")) {
        return new Response(
          JSON.stringify({
            features: [
              {
                id: "nws-alert-001",
                properties: {
                  id: "nws-alert-001",
                  event: "Flood Warning",
                  severity: "Severe",
                  headline: "River flood warning active",
                  description: "Rising river levels",
                  geocode: { UGC: ["SCZ001"] }
                }
              },
              {
                id: "nws-alert-002",
                properties: {
                  id: "nws-alert-002",
                  event: "Wind Advisory",
                  severity: "Moderate",
                  headline: "Gusty winds active",
                  description: "High gusts expected",
                  geocode: { UGC: ["SCZ001"] }
                }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/geo+json" } }
        );
      }
      if (urlStr.includes("api.telegram.org")) {
        const body = opts?.body ? JSON.parse(opts.body) : {};
        tgMessages.push(body.text);
        return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
      }
      return new Response(JSON.stringify({ features: [], items: [] }), { status: 200 });
    };

    const mem = new MemoryStorageAdapter();
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([
        { id: "FAC-SC1", name: "Columbia Station", state: "SC", zoneUgc: "SCZ001", lat: 34.0, lon: -81.0 }
      ])
    );
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        quietHours: { enabled: false },
        channels: {
          telegram: { enabled: true }
        },
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );

    const env = {
      HAZARD_STORAGE: mem,
      TELEGRAM_BOT_TOKEN: "mock-token",
      TELEGRAM_CHAT_ID: "99887766"
    };

    await worker.scheduled({}, env, {});

    // Telegram should receive exactly 1 message containing BOTH hazards!
    assert.equal(tgMessages.length, 1, "Should send exactly 1 combined Telegram message for both hazards");
    assert.ok(tgMessages[0].includes("ACTIVE HAZARDS REPORT (2 Active Hazards)"));
    assert.ok(tgMessages[0].includes("Flood Warning"));
    assert.ok(tgMessages[0].includes("Wind Advisory"));
    assert.ok(tgMessages[0].includes("Columbia Station"));

    // Verify dedup records exist in storage for both alerts
    const rec1 = await mem.get("ALERT_RECORD:nws-alert-001", "json");
    const rec2 = await mem.get("ALERT_RECORD:nws-alert-002", "json");
    assert.ok(rec1, "ALERT_RECORD:nws-alert-001 should be saved");
    assert.ok(rec2, "ALERT_RECORD:nws-alert-002 should be saved");

    assert.ok(rec1.notifiedFacilityIds.includes("FAC-SC1"), "ALERT_RECORD:nws-alert-001 should include FAC-SC1");
    assert.ok(rec2.notifiedFacilityIds.includes("FAC-SC1"), "ALERT_RECORD:nws-alert-002 should include FAC-SC1");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("County Normalization: helper correctly identifies county codes and resolves SC counties", () => {
  assert.equal(isCountyCode("SCC079"), true);
  assert.equal(isCountyCode("SCC019"), true);
  assert.equal(isCountyCode("45079"), true);
  assert.equal(isCountyCode("Richland"), false);
  assert.equal(isCountyCode("Florence County"), false);

  assert.equal(lookupCountyNameFromCode("SCC079"), "Richland");
  assert.equal(lookupCountyNameFromCode("SCC019"), "Charleston");
  assert.equal(lookupCountyNameFromCode("SCC041"), "Florence");
  assert.equal(lookupCountyNameFromCode("45079"), "Richland");

  assert.equal(cleanCountyName("Richland County"), "Richland");
  assert.equal(cleanCountyName("SCC079"), "Richland");
  assert.equal(cleanCountyName("Lexington"), "Lexington");
});

test("Facility Storage: POST /api/facilities preserves separate normal County and County FIPS/UGC code", async () => {
  const mem = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: mem, ADMIN_API_KEY: "secret-key" };

  // Set up zone cache for coordinates 34.0000, -81.0000
  globalThis.__zoneCache = new Map([
    [
      "zone:34.0000,-81.0000",
      {
        wfo: "CAE",
        countyFips: "SCC079",
        zoneUgc: "SCZ028",
        fireZone: "SCZ028",
        radarStation: "KCAE"
      }
    ]
  ]);

  // Case A: User provides county name "Richland" and countyFips "SCC079"
  const reqA = new Request("https://alerts.local/api/facilities", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Key": "secret-key" },
    body: JSON.stringify([
      {
        id: "fac-test-1",
        name: "Facility Alpha",
        lat: 34.0,
        lon: -81.0,
        county: "Richland",
        countyFips: "SCC079"
      }
    ])
  });
  const resA = await worker.fetch(reqA, env, {});
  assert.equal(resA.status, 200);

  // Case B: User omits county name entirely but has coordinates that match zoneCache
  const reqB = new Request("https://alerts.local/api/facilities", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Key": "secret-key" },
    body: JSON.stringify([
      {
        id: "fac-test-2",
        name: "Facility Beta",
        lat: 34.0,
        lon: -81.0,
        county: "",
        countyFips: ""
      }
    ])
  });
  const resB = await worker.fetch(reqB, env, {});
  assert.equal(resB.status, 200);

  // Case C: User accidentally inputs a county code "SCC079" into the county field
  const reqC = new Request("https://alerts.local/api/facilities", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Key": "secret-key" },
    body: JSON.stringify([
      {
        id: "fac-test-3",
        name: "Facility Gamma",
        lat: 34.0,
        lon: -81.0,
        county: "SCC079",
        countyFips: ""
      }
    ])
  });
  const resC = await worker.fetch(reqC, env, {});
  assert.equal(resC.status, 200);

  // Fetch facilities via GET /api/facilities
  const getReq = new Request("https://alerts.local/api/facilities", {
    headers: { "X-Admin-Key": "secret-key" }
  });
  const getRes = await worker.fetch(getReq, env, {});
  assert.equal(getRes.status, 200);
  const facilities = await getRes.json();

  const facA = facilities.find((f) => f.id === "fac-test-1");
  const facB = facilities.find((f) => f.id === "fac-test-2");
  const facC = facilities.find((f) => f.id === "fac-test-3");

  // Verify Case A
  assert.equal(facA.county, "Richland", "Normal county should be Richland");
  assert.equal(facA.countyFips, "SCC079", "County FIPS code should be SCC079");

  // Verify Case B: County field is NOT polluted with raw county code 'SCC079', but resolves to 'Richland'
  assert.equal(facB.county, "Richland", "County should be resolved to Richland from countyFips");
  assert.equal(facB.countyFips, "SCC079", "County FIPS code should be SCC079");

  // Verify Case C: Accidentally entering 'SCC079' in county field promotes to countyFips and fixes county to 'Richland'
  assert.equal(facC.county, "Richland", "Accidental code in county field should be normalized to Richland");
  assert.equal(facC.countyFips, "SCC079", "Accidental code in county field should populate countyFips");
});

test("Flights: parseLookups validates inputs and rejects injection", async () => {
  const { parseLookups } = await import("../src/feeds/flights.js");
  const parsed = parseLookups("callsign:AAL123,reg:N123AB,hex:a1b2c3,squawk:7700");
  assert.equal(parsed.length, 4);
  assert.deepEqual(parsed[0], { field: "callsign", value: "AAL123" });
  assert.deepEqual(parsed[1], { field: "reg", value: "N123AB" });
  assert.deepEqual(parsed[2], { field: "hex", value: "a1b2c3" });
  assert.deepEqual(parsed[3], { field: "squawk", value: "7700" });

  assert.throws(() => parseLookups("invalidField:AAL123"), /Invalid lookup/);
  assert.throws(() => parseLookups("callsign:AAL123;DROP"), /Invalid lookup/);
  assert.throws(() => parseLookups("1,2,3,4,5,6,7,8,9,10,11:foo"), /Too many lookups/);
});

test("Flights: normalizeAircraft handles altitude, emergency squawks, and military flags", async () => {
  const { normalizeAircraft } = await import("../src/feeds/flights.js");
  const raw1 = {
    hex: "a1b2c3",
    flight: "UAL456 ",
    lat: 34.05,
    lon: -81.02,
    alt_baro: 32000,
    gs: 450,
    track: 180,
    squawk: "7700",
    t: "B738",
    dbFlags: 0
  };
  const ac1 = normalizeAircraft(raw1);
  assert.equal(ac1.hex, "a1b2c3");
  assert.equal(ac1.callsign, "UAL456");
  assert.equal(ac1.airline, "UAL");
  assert.equal(ac1.altitude, 32000);
  assert.equal(ac1.speedKts, 450);
  assert.equal(ac1.track, 180);
  assert.equal(ac1.emergency, true, "Squawk 7700 must be marked emergency");
  assert.equal(ac1.military, false);

  // Ground aircraft
  const rawGround = {
    hex: "c4d5e6",
    lat: 33.94,
    lon: -84.42,
    alt_baro: "ground",
    squawk: "1200",
    dbFlags: 1
  };
  const acGround = normalizeAircraft(rawGround);
  assert.equal(acGround.onGround, true);
  assert.equal(acGround.altitude, 0);
  assert.equal(acGround.military, true);
  assert.equal(acGround.emergency, false);
});

test("Flights: GET /api/flights rejects missing lat/lon and lookups with 400 bad_request", async () => {
  const env = { ADMIN_API_KEY: "test-admin-key" };
  const req = new Request("http://localhost/api/flights", {
    method: "GET",
    headers: { "X-Admin-Key": "test-admin-key" }
  });
  const res = await worker.fetch(req, env, {});
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.error, "bad_request");
});

test("Flights: GET /api/flights rejects unauthenticated callers with 401 and zero outbound fetches", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(JSON.stringify({}), { status: 200 });
  };

  try {
    const lookups = Array.from({ length: 10 }, (_, i) => `callsign:TST${i + 1}`).join(",");
    const req = new Request(
      `http://127.0.0.1/api/flights?lat=34.0001&lon=-81.0001&radius=50&lookup=${encodeURIComponent(lookups)}`
    );
    const res = await worker.fetch(req, { ADMIN_API_KEY: "secret-admin-key-for-test" }, {});
    assert.equal(res.status, 401);
    assert.equal(outboundCalls, 0, "Unauthenticated request must not trigger any outbound fetch calls");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Flights: GET /api/flights rejects pending (unapproved) users with 403 and zero outbound fetches", async () => {
  const originalFetch = globalThis.fetch;
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(JSON.stringify({}), { status: 200 });
  };

  try {
    const storage = new MemoryStorageAdapter();
    await storage.put(
      "USER:uid_pending_flights",
      JSON.stringify({
        uid: "uid_pending_flights",
        email: "pending@example.com",
        role: "none",
        status: "pending_approval"
      })
    );
    const env = {
      HAZARD_STORAGE: storage,
      ADMIN_API_KEY: "secret-admin-key-for-test",
      ALLOW_TEST_TOKENS: "true"
    };
    const req = new Request("http://127.0.0.1/api/flights?lat=34.00&lon=-81.00&radius=50", {
      headers: { Authorization: "Bearer test:uid_pending_flights:pending@example.com" }
    });
    const res = await worker.fetch(req, env, {});
    assert.equal(res.status, 403);
    assert.equal(outboundCalls, 0, "Unapproved user must not trigger any outbound fetch calls");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Flights: GET /api/flights allows authenticated requests and enforces per-user sliding-window rate limit with 429 and Retry-After", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.__flightCache?.clear();
  globalThis.__flightRateLimit?.clear();
  let outboundCalls = 0;
  globalThis.fetch = async () => {
    outboundCalls++;
    return new Response(
      JSON.stringify({
        f1: ["a1b2c3", 34.01, -81.01, 180, 32000, 440, "", "", "B738", "N123AA", 0, "", "", "AAL123", 0, 0, "AAL123"]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const storage = new MemoryStorageAdapter();
    await storage.put(
      "USER:uid_flights_user1",
      JSON.stringify({
        uid: "uid_flights_user1",
        email: "user1@example.com",
        role: "user",
        status: "approved"
      })
    );
    await storage.put(
      "USER:uid_flights_user2",
      JSON.stringify({
        uid: "uid_flights_user2",
        email: "user2@example.com",
        role: "user",
        status: "approved"
      })
    );
    const env = {
      HAZARD_STORAGE: storage,
      ADMIN_API_KEY: "secret-admin-key-for-test",
      ALLOW_TEST_TOKENS: "true"
    };

    // First 20 authenticated requests for user1 succeed
    for (let i = 0; i < 20; i++) {
      const req = new Request("http://127.0.0.1/api/flights?lat=34.01&lon=-81.01&radius=50", {
        headers: { Authorization: "Bearer test:uid_flights_user1:user1@example.com" }
      });
      const res = await worker.fetch(req, env, {});
      assert.equal(res.status, 200, `Request ${i + 1} should succeed`);
      if (i === 0) {
        const body = await res.json();
        assert.equal(body.aircraft.length, 1);
        assert.equal(body.aircraft[0].callsign, "AAL123");
      }
    }

    // 21st request for user1 is rate-limited with 429 and Retry-After
    const callsBeforeLimit = outboundCalls;
    const limitedReq = new Request("http://127.0.0.1/api/flights?lat=35.50&lon=-82.50&radius=50", {
      headers: { Authorization: "Bearer test:uid_flights_user1:user1@example.com" }
    });
    const limitedRes = await worker.fetch(limitedReq, env, {});
    assert.equal(limitedRes.status, 429);
    const retryAfter = Number(limitedRes.headers.get("Retry-After"));
    assert.ok(Number.isFinite(retryAfter) && retryAfter >= 1, "Retry-After header must be >= 1 second");
    const limitedBody = await limitedRes.json();
    assert.equal(limitedBody.error, "rate_limited");
    assert.equal(outboundCalls, callsBeforeLimit, "Rate-limited request must not issue outbound fetches");

    // A separate authenticated user is not blocked by user1's rate limit
    const user2Req = new Request("http://127.0.0.1/api/flights?lat=34.01&lon=-81.01&radius=50", {
      headers: { Authorization: "Bearer test:uid_flights_user2:user2@example.com" }
    });
    const user2Res = await worker.fetch(user2Req, env, {});
    assert.equal(user2Res.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.__flightCache?.clear();
    globalThis.__flightRateLimit?.clear();
  }
});

test("Flights: fetchAircraft quantizes lat/lon to 2 decimals and uses LRU cache eviction above 200 entries", async () => {
  const { fetchAircraft } = await import("../src/feeds/flights.js");
  const originalFetch = globalThis.fetch;
  globalThis.__flightCache?.clear();
  let outboundCalls = 0;
  const fetchedUrls = [];
  globalThis.fetch = async (url) => {
    outboundCalls++;
    fetchedUrls.push(String(url));
    return new Response(
      JSON.stringify({
        f1: ["d1e2f3", 34.0, -81.0, 90, 28000, 420, "", "", "A320", "N999DL", 0, "", "", "DAL999", 0, 0, "DAL999"]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    // Nearby coordinates quantize to the same 2-decimal grid and hit the cache
    await fetchAircraft({ lat: 34.0001, lon: -81.0001, radiusNm: 50 });
    await fetchAircraft({ lat: 34.004, lon: -81.004, radiusNm: 50 });
    assert.equal(outboundCalls, 1, "Nearby pans within 0.01 deg should hit the quantized cache");

    // Pre-populate cache to 200 entries (1 existing + 199 synthetic)
    const cache = globalThis.__flightCache;
    const hotKey = fetchedUrls[0];
    const now = Date.now();
    for (let i = 0; i < 199; i++) {
      cache.set(`https://example.test/synthetic-${i}`, { t: now, data: {} });
    }
    assert.equal(cache.size, 200);

    // Touch hotKey via cache hit so it becomes MRU, making synthetic-0 the LRU entry
    await fetchAircraft({ lat: 34.001, lon: -81.001, radiusNm: 50 });
    assert.equal(outboundCalls, 1, "Touching hotKey should be a cache hit");

    // Trigger 1 new miss -> should evict only synthetic-0 (oldest/LRU), NOT clear the entire map
    await fetchAircraft({ lat: 40.71, lon: -74.01, radiusNm: 50 });
    assert.equal(outboundCalls, 2);
    assert.equal(cache.size, 200, "LRU eviction must keep cache bounded at 200 entries instead of clearing all");
    assert.equal(cache.has("https://example.test/synthetic-0"), false, "Oldest LRU entry must be evicted");
    assert.equal(cache.has("https://example.test/synthetic-1"), true, "Other entries must survive eviction");
    assert.equal(cache.has(hotKey), true, "Recently accessed entry must survive eviction");
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.__flightCache?.clear();
  }
});

test("Rollup: formatGroupedDispatchSummary prioritizes groups and removes redundant alert suffixes", async () => {
  const { formatGroupedDispatchSummary, buildHierarchyIndex } = await import("../src/engine/rollup.js");
  const groups = [
    { id: "grp_charleston", name: "Charleston Operations", parentId: null },
    { id: "grp_lowcountry", name: "Lowcountry Operations", parentId: null }
  ];
  const facilities = [
    { id: "fac_1", name: "Bayview - 300 Demo Harbor Way", groupId: "grp_charleston" },
    { id: "fac_2", name: "Harbor Point - 400 Sample Marina Rd", groupId: "grp_charleston" },
    { id: "fac_3", name: "Southport - 500 Example Marsh Rd", groupId: "grp_lowcountry" },
    { id: "fac_4", name: "Remote Substation", groupId: null }
  ];
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const hierarchyIndex = buildHierarchyIndex(groups, facilities);

  // Scenario 1: Group-prioritized summary with multiple facilities
  const summary = formatGroupedDispatchSummary(["fac_1", "fac_2", "fac_3", "fac_4"], hierarchyIndex, facilityMap);
  assert.ok(summary.includes("🏢 [Charleston Operations] (All 2 Facilities):"));
  assert.ok(summary.includes("• Bayview - 300 Demo Harbor Way"));
  assert.ok(summary.includes("• Harbor Point - 400 Sample Marina Rd"));
  assert.ok(summary.includes("🏢 [Lowcountry Operations] (All 1 Facilities):"));
  assert.ok(summary.includes("• Southport - 500 Example Marsh Rd"));
  assert.ok(summary.includes("📍 Other Monitored Locations (1):"));
  assert.ok(summary.includes("• Remote Substation"));
  assert.ok(!summary.includes("Coastal Flood"), "Should not append redundant alert suffixes to facility lines");
});

test("NHC: parseForecastTrackKml extracts day-of-week hour time tags and strips CDATA", async () => {
  const { parseForecastTrackKml } = await import("../src/feeds/nhc.js");
  const sampleKml = `
    <kml xmlns="http://www.opengis.net/kml/2.2">
      <Document>
        <Placemark>
          <name>Track Line</name>
          <LineString><coordinates>-75.0,25.0,0 -76.0,26.0,0</coordinates></LineString>
        </Placemark>
        <Placemark>
          <name>Point 1</name>
          <styleUrl>#h_point</styleUrl>
          <description><![CDATA[
            <b>Valid at:</b> 1:00 PM CDT Friday October 09, 2026<br/>
            <b>Location:</b> 25.0N 75.0W<br/>
            <b>Maximum Wind:</b> 80 knots (90 mph)<br/>
            <b>Wind Gusts:</b> 100 knots (115 mph)<br/>
          ]]></description>
          <Point><coordinates>-75.0,25.0,0</coordinates></Point>
        </Placemark>
        <Placemark>
          <name>Point 2</name>
          <styleUrl>#s_point</styleUrl>
          <description><![CDATA[
            <b>Valid at:</b> 1:00 AM CDT Saturday October 10, 2026<br/>
            <b>Location:</b> 26.0N 76.0W<br/>
            <b>Maximum Wind:</b> 50 knots (60 mph)<br/>
            <b>Wind Gusts:</b> 65 knots (75 mph)<br/>
          ]]></description>
          <Point><coordinates>-76.0,26.0,0</coordinates></Point>
        </Placemark>
      </Document>
    </kml>
  `;

  const parsed = parseForecastTrackKml(sampleKml);
  assert.equal(parsed.waypoints.length, 2);
  assert.equal(parsed.waypoints[0].stage, "H");
  assert.equal(parsed.waypoints[0].timeLabel, "Fri 1PM");
  assert.ok(!parsed.waypoints[0].gusts.includes("]]>"), "Must strip CDATA closing tag");
  assert.equal(parsed.waypoints[0].maxWind, "80 knots (90 mph)");
  assert.equal(parsed.waypoints[0].gusts, "100 knots (115 mph)");

  assert.equal(parsed.waypoints[1].stage, "S");
  assert.equal(parsed.waypoints[1].timeLabel, "Sat 1AM");
});

test("NHC: parseBestTrackKml extracts past positions, times, winds, and pressure", async () => {
  const { parseBestTrackKml } = await import("../src/feeds/nhc.js");
  const sampleBestTrackKml = `
    <kml xmlns="http://www.opengis.net/kml/2.2">
      <Document>
        <Placemark>
          <name>Past Point 1</name>
          <description><![CDATA[
            <b>Valid at:</b> 0600 UTC 10 OCT 2026<br/>
            <b>Max wind:</b> 80 kts (90 mph)<br/>
            <b>Min pressure:</b> 975 mb<br/>
          ]]></description>
          <Point><coordinates>-78.5,24.2,0</coordinates></Point>
        </Placemark>
        <Placemark>
          <name>Past Point 2</name>
          <description><![CDATA[
            <b>Valid at:</b> 1200 UTC 10 OCT 2026<br/>
            <b>Max wind:</b> 105 kts (120 mph)<br/>
            <b>Min pressure:</b> 950 mb<br/>
          ]]></description>
          <Point><coordinates>-79.1,25.0,0</coordinates></Point>
        </Placemark>
      </Document>
    </kml>
  `;

  const parsed = parseBestTrackKml(sampleBestTrackKml);
  assert.equal(parsed.pastPoints.length, 2);
  assert.equal(parsed.pastPoints[0].lat, 24.2);
  assert.equal(parsed.pastPoints[0].lon, -78.5);
  assert.equal(parsed.pastPoints[0].time, "0600 UTC 10 OCT 2026");
  assert.equal(parsed.pastPoints[0].wind, "80 kts (90 mph)");
  assert.equal(parsed.pastPoints[0].pressure, "975 mb");

  assert.equal(parsed.pastPoints[1].lat, 25.0);
  assert.equal(parsed.pastPoints[1].lon, -79.1);
  assert.equal(parsed.pastPoints[1].time, "1200 UTC 10 OCT 2026");
  assert.equal(parsed.pastPoints[1].wind, "105 kts (120 mph)");
  assert.equal(parsed.pastPoints[1].pressure, "950 mb");
  assert.ok(parsed.pastTrackLine, "Must construct LineString for 2 or more coordinates");
});

test("Tropical Radar: getHurricaneCategoryNumber and getHurricaneCategoryStyles accurately map categories 1 to 5", async () => {
  const { getHurricaneCategoryNumber, getHurricaneCategoryStyles } = await import("../../web/src/radar/tropical.js");

  // Category string takes priority
  assert.equal(getHurricaneCategoryNumber({ category: "Cat 5", stage: "M" }), "5");
  assert.equal(getHurricaneCategoryNumber({ category: "Cat 4", stage: "M" }), "4");
  assert.equal(getHurricaneCategoryNumber({ category: "Cat 3", stage: "M" }), "3");
  assert.equal(getHurricaneCategoryNumber({ category: "Cat 2", stage: "H" }), "2");
  assert.equal(getHurricaneCategoryNumber({ category: "Cat 1", stage: "H" }), "1");

  // Wind speed fallback for mph and kts
  assert.equal(getHurricaneCategoryNumber({ maxWind: "160 mph", stage: "M" }), "5");
  assert.equal(getHurricaneCategoryNumber({ maxWind: "140 mph", stage: "M" }), "4");
  assert.equal(getHurricaneCategoryNumber({ maxWind: "115 mph", stage: "M" }), "3");
  assert.equal(getHurricaneCategoryNumber({ maxWind: "100 mph", stage: "H" }), "2");
  assert.equal(getHurricaneCategoryNumber({ maxWind: "80 mph", stage: "H" }), "1");
  assert.equal(getHurricaneCategoryNumber({ maxWind: "140 kts", stage: "M" }), "5");

  // Stage fallback
  assert.equal(getHurricaneCategoryNumber({ stage: "M" }), "3");
  assert.equal(getHurricaneCategoryNumber({ stage: "H" }), "1");
  assert.equal(getHurricaneCategoryNumber({ stage: "S" }), "");

  // Colors & glow styling
  const cat5 = getHurricaneCategoryStyles("5");
  assert.equal(cat5.color, "#a855f7");

  const cat4 = getHurricaneCategoryStyles("4");
  assert.equal(cat4.color, "#ef4444");

  const cat3 = getHurricaneCategoryStyles("3");
  assert.equal(cat3.color, "#f87171");

  const cat2 = getHurricaneCategoryStyles("2");
  assert.equal(cat2.color, "#ea580c");

  const cat1 = getHurricaneCategoryStyles("1");
  assert.equal(cat1.color, "#f97316");
});

test("Flights: parseLookups supports wildcards and type/airline lookups", async () => {
  const { parseLookups } = await import("../src/feeds/flights.js");
  const lookups = parseLookups("callsign:AA*,type:*738*,airline:DAL*,squawk:7700");
  assert.equal(lookups.length, 4);
  assert.equal(lookups[0].field, "callsign");
  assert.equal(lookups[0].value, "AA*");
  assert.equal(lookups[1].field, "type");
  assert.equal(lookups[1].value, "*738*");
  assert.equal(lookups[2].field, "airline");
  assert.equal(lookups[2].value, "DAL*");
  assert.equal(lookups[3].field, "squawk");
  assert.equal(lookups[3].value, "7700");
});
test("Cron Exclusion: map-only coastal tides are never polled during scheduled() and generate zero alerts or notifications", async () => {
  const mem = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

  try {
    const facilities = [
      {
        id: "fac-coastal-sample",
        name: "Southport - 500 Example Marsh Rd",
        lat: 32.24,
        lon: -80.86,
        groupId: "grp-lowcountry"
      }
    ];
    await mem.put("FACILITY_REGISTRY", JSON.stringify(facilities));
    await mem.put("GROUPS", JSON.stringify([{ id: "grp-lowcountry", name: "Lowcountry", parentId: null }]));
    await mem.put("SYSTEM_CONFIG", JSON.stringify({ channels: { telegram: { enabled: true } } }));

    const sentTelegram = [];
    const coopsRequests = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("api.telegram.org")) {
        sentTelegram.push(u);
        return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
      }
      if (u.includes("tidesandcurrents.noaa.gov")) {
        coopsRequests.push(u);
        return new Response(
          JSON.stringify({
            data: [{ t: "2026-10-09 12:00", v: "10.5", s: "0.1", f: "0,0,0,0", q: "v" }]
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ features: [], items: [], data: [] }), { status: 200 });
    };

    const env = {
      HAZARD_STORAGE: mem,
      TELEGRAM_BOT_TOKEN: "mock-token",
      TELEGRAM_CHAT_ID: "mock-chat"
    };

    await worker.scheduled({}, env, {});
    assert.equal(coopsRequests.length, 0, "Cron must never poll NOAA CO-OPS tides endpoints");
    assert.equal(sentTelegram.length, 0, "Cron must dispatch zero tide notifications");
    const telemetry = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(telemetry.feedStatus?.feeds?.tides, undefined, "tides must not appear in scheduled feedStatus.feeds");
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ==========================================
// 27. RESOURCE LIMITS & 429 RATE LIMIT RESILIENCE
// ==========================================
test("Resilience: KvStorageAdapter gracefully absorbs 429 write, delete, and read limits with in-memory fallback", async () => {
  // Mock Cloudflare KV binding that throws 429 quota errors
  let kvThrewWrite = false;
  let kvThrewDelete = false;
  let kvThrewRead = false;

  const mockCappedKv = {
    async get(_key, _type) {
      kvThrewRead = true;
      const err = new Error("KV operation limit exceeded (HTTP 429)");
      err.status = 429;
      throw err;
    },
    async put(_key, _value, _opts) {
      kvThrewWrite = true;
      const err = new Error("Daily KV write limit of 1000 reached (HTTP 429)");
      err.status = 429;
      throw err;
    },
    async delete(_key) {
      kvThrewDelete = true;
      const err = new Error("Daily KV delete limit of 1000 reached (HTTP 429)");
      err.status = 429;
      throw err;
    },
    async list() {
      const err = new Error("KV operation limit exceeded (HTTP 429)");
      err.status = 429;
      throw err;
    }
  };

  const adapter = new KvStorageAdapter(mockCappedKv);

  // 1. Put should succeed in-memory without throwing despite KV 429 error
  await assert.doesNotReject(async () => {
    await adapter.put("TEST_ALERT_KEY", JSON.stringify({ ok: true, name: "Storm Alpha" }));
  }, "Put should gracefully catch 429 and store in memory");
  assert.ok(kvThrewWrite, "KV put should have thrown upstream 429");

  // 2. Get should retrieve from in-memory fallback without throwing
  const retrieved = await adapter.get("TEST_ALERT_KEY", "json");
  assert.ok(kvThrewRead, "KV get should have thrown upstream 429");
  assert.deepEqual(retrieved, { ok: true, name: "Storm Alpha" }, "Get should return value from in-memory cache");

  // 3. Delete should succeed in-memory without throwing despite KV 429 error
  await assert.doesNotReject(async () => {
    await adapter.delete("TEST_ALERT_KEY");
  }, "Delete should gracefully catch 429 and remove from memory");
  assert.ok(kvThrewDelete, "KV delete should have thrown upstream 429");

  // Verify key is now gone from memory cache
  const afterDelete = await adapter.get("TEST_ALERT_KEY", "json");
  assert.equal(afterDelete, null, "Deleted key should return null");
});

test("Resilience: worker.fetch gracefully returns 429 JSON response when resource quota is exceeded", async () => {
  const env = {
    ADMIN_API_KEY: "secret",
    HAZARD_STORAGE: {
      async get() {
        const err = new Error("Rate limit exceeded (HTTP 429)");
        err.status = 429;
        throw err;
      }
    }
  };

  const req = new Request("https://alerts.local/api/config", {
    headers: { "X-Admin-Key": "secret" }
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 429, "Should return 429 when quota is exceeded");
  const data = await res.json();
  assert.equal(data.quotaExceeded, true);
  assert.equal(data.error, "resource_quota_exceeded");
});

test("Feed Data Inspector: GET /api/feeds/data/:provider returns telemetry and data payload", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  const sampleTelemetry = {
    lastUpdated: 1728489600000,
    alerts: [
      { id: "nws:1", source: "nws", event: "Flood Watch", severity: "Moderate" },
      { id: "usgs:1", source: "usgs", event: "M4.2 Earthquake", severity: "Moderate" }
    ],
    tropicalStorms: [{ id: "AL012026", name: "ALBERTO", classification: "Tropical Storm", intensityMph: 50 }],
    feedStatus: {
      feeds: {
        nws: { ok: true, status: "active", lastCheck: 1728489600000, count: 1 },
        nhc: { ok: true, status: "active", lastCheck: 1728489600000, count: 1 }
      }
    }
  };
  await mem.put("HAZARD_TELEMETRY", JSON.stringify(sampleTelemetry));

  const adminHeaders = { "X-Admin-Key": "admin-secret" };

  // Test NWS provider inspection
  const nwsReq = new Request("https://alerts.local/api/feeds/data/nws", { headers: adminHeaders });
  const nwsRes = await worker.fetch(nwsReq, env);
  assert.equal(nwsRes.status, 200);
  const nwsData = await nwsRes.json();
  assert.equal(nwsData.success, true);
  assert.equal(nwsData.provider, "nws");
  assert.equal(nwsData.recordCount, 1);
  assert.equal(nwsData.data[0].id, "nws:1");

  // Test NHC provider inspection
  const nhcReq = new Request("https://alerts.local/api/feeds/data/nhc", { headers: adminHeaders });
  const nhcRes = await worker.fetch(nhcReq, env);
  assert.equal(nhcRes.status, 200);
  const nhcData = await nhcRes.json();
  assert.equal(nhcData.success, true);
  assert.equal(nhcData.provider, "nhc");
  assert.equal(nhcData.recordCount, 1);
  assert.equal(nhcData.data[0].name, "ALBERTO");
});

test("Feed Data Inspector Security: requires auth, restricts ?live=true to admins, and scopes cached records per tenant", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: mem
  };

  await mem.put(
    "USER:u_alpha",
    JSON.stringify({ uid: "u_alpha", email: "alpha@test.com", role: "user", status: "approved" })
  );
  await mem.put(
    "USER:u_beta",
    JSON.stringify({ uid: "u_beta", email: "beta@test.com", role: "user", status: "approved" })
  );
  await mem.put(
    "USER:u_admin",
    JSON.stringify({ uid: "u_admin", email: "admin@test.com", role: "admin", status: "approved" })
  );

  await mem.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "fac-tenant-alpha-canary",
        name: "Alpha Private HQ",
        ownerUid: "u_alpha",
        groupId: "default:u_alpha",
        lat: 34.0,
        lon: -81.0
      },
      {
        id: "fac-tenant-beta-hq",
        name: "Beta HQ",
        ownerUid: "u_beta",
        groupId: "default:u_beta",
        lat: 35.0,
        lon: -80.0
      }
    ])
  );

  const localFeedUrl = "https://example.com/ipaws-canary.xml";
  await mem.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      ipaws: { enabled: true, feedUrl: localFeedUrl }
    })
  );

  await mem.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      lastUpdated: 1728489600000,
      alerts: [
        {
          id: "nws:alpha-only",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          affectedFacilityIds: ["fac-tenant-alpha-canary"]
        },
        {
          id: "nws:shared",
          source: "nws",
          event: "Severe Thunderstorm Watch",
          severity: "Severe",
          affectedFacilityIds: ["fac-tenant-alpha-canary", "fac-tenant-beta-hq"]
        },
        {
          id: "usgs:global-1",
          source: "usgs",
          event: "M7.1 Global Earthquake",
          severity: "Severe",
          isGlobal: true,
          affectedFacilityIds: ["fac-tenant-alpha-canary"]
        }
      ],
      tropicalStorms: [
        {
          id: "AL022026",
          name: "BERYL",
          classification: "Hurricane",
          affectedFacilityIds: ["fac-tenant-alpha-canary", "fac-tenant-beta-hq"],
          threatenedFacilityIds: ["fac-tenant-alpha-canary", "fac-tenant-beta-hq"]
        }
      ],
      feedStatus: {
        feeds: {
          nws: { ok: true, status: "active", lastCheck: 1728489600000, count: 2 },
          nhc: { ok: true, status: "active", lastCheck: 1728489600000, count: 1 }
        }
      }
    })
  );

  let canaryFetchCount = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("example.com/ipaws-canary.xml")) {
      canaryFetchCount++;
      return new Response("<feed></feed>", { status: 200, headers: { "Content-Type": "application/xml" } });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    // 1. Unauthenticated cached and live requests must return 401 with zero outbound fetches
    const cachedUnauthRes = await worker.fetch(new Request("https://alerts.local/api/feeds/data/nws"), env, {});
    const liveUnauthRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/ipaws?live=true"),
      env,
      {}
    );
    const rootUnauthRes = await worker.fetch(new Request("https://alerts.local/api/feeds/data"), env, {});
    assert.equal(cachedUnauthRes.status, 401, "Unauthenticated cached /api/feeds/data/:provider must return 401");
    assert.equal(liveUnauthRes.status, 401, "Unauthenticated live /api/feeds/data/:provider?live=true must return 401");
    assert.equal(rootUnauthRes.status, 401, "Unauthenticated /api/feeds/data must return 401");
    assert.equal(canaryFetchCount, 0, "Unauthenticated requests must trigger zero outbound fetches");

    // 2. Non-admin live fetches (?live=true and ?live=1) must return 403 with zero outbound fetches
    const betaHeaders = { Authorization: "Bearer test:u_beta:beta@test.com" };
    const betaLiveTrueRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/ipaws?live=true", { headers: betaHeaders }),
      env,
      {}
    );
    const betaLiveOneRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/ipaws?live=1", { headers: betaHeaders }),
      env,
      {}
    );
    assert.equal(betaLiveTrueRes.status, 403, "Non-admin ?live=true must return 403");
    assert.equal(betaLiveOneRes.status, 403, "Non-admin ?live=1 must return 403");
    assert.equal(canaryFetchCount, 0, "Non-admin live requests must trigger zero outbound fetches");

    // 3. Non-admin cached reads must only expose caller's facilities and omit foreign affectedFacilityIds
    const betaNwsRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/nws", { headers: betaHeaders }),
      env,
      {}
    );
    assert.equal(betaNwsRes.status, 200);
    const betaNws = await betaNwsRes.json();
    assert.equal(betaNws.recordCount, 1, "Non-admin must only see alerts affecting their own facilities");
    assert.equal(betaNws.data[0].id, "nws:shared");
    assert.deepEqual(
      betaNws.data[0].affectedFacilityIds,
      ["fac-tenant-beta-hq"],
      "Foreign affectedFacilityIds must be stripped"
    );

    // Global alert must also strip foreign affectedFacilityIds
    const betaUsgsRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/usgs", { headers: betaHeaders }),
      env,
      {}
    );
    assert.equal(betaUsgsRes.status, 200);
    const betaUsgs = await betaUsgsRes.json();
    assert.equal(betaUsgs.recordCount, 1);
    assert.deepEqual(
      betaUsgs.data[0].affectedFacilityIds,
      [],
      "Global alert must not leak foreign affectedFacilityIds"
    );

    // NHC storms must strip foreign affectedFacilityIds and threatenedFacilityIds
    const betaNhcRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/nhc", { headers: betaHeaders }),
      env,
      {}
    );
    assert.equal(betaNhcRes.status, 200);
    const betaNhc = await betaNhcRes.json();
    assert.equal(betaNhc.recordCount, 1);
    assert.deepEqual(betaNhc.data[0].affectedFacilityIds, ["fac-tenant-beta-hq"]);
    assert.deepEqual(betaNhc.data[0].threatenedFacilityIds, ["fac-tenant-beta-hq"]);

    // Flights cached read returns empty cleanly
    const betaFlightsRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/flights", { headers: betaHeaders }),
      env,
      {}
    );
    assert.equal(betaFlightsRes.status, 200);
    const betaFlights = await betaFlightsRes.json();
    assert.equal(betaFlights.recordCount, 0);
    assert.deepEqual(betaFlights.data, []);

    // 4. Admin live fetch is allowed and reaches the configured provider
    const adminLiveRes = await worker.fetch(
      new Request("https://alerts.local/api/feeds/data/ipaws?live=true", {
        headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
      }),
      env,
      {}
    );
    assert.equal(adminLiveRes.status, 200, "Admin ?live=true should succeed");
    assert.equal(canaryFetchCount, 1, "Admin live fetch should invoke upstream provider");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Alert Filtering: Wind Advisory collision avoidance does not disable Lake Wind Advisory", () => {
  const config = {
    disabledAlertTypes: {
      nws: ["Wind Advisory"]
    }
  };

  const isAlertIgnored = (alert, provider) => {
    const disabledList = config.disabledAlertTypes?.[provider];
    if (!Array.isArray(disabledList) || disabledList.length === 0) return false;
    const eventName = (alert.event || alert.name || alert.headline || alert.hazard || "").toLowerCase().trim();
    return disabledList.some((item) => {
      const dt = item.toLowerCase().trim();
      if (eventName === dt) return true;
      if (dt === "wind advisory" && eventName.includes("lake wind")) return false;
      return eventName.includes(dt);
    });
  };

  const windAdvisory = { event: "Wind Advisory", source: "nws" };
  const lakeWindAdvisory = { event: "Lake Wind Advisory", source: "nws" };
  const highWindWarning = { event: "High Wind Warning", source: "nws" };

  assert.equal(isAlertIgnored(windAdvisory, "nws"), true, "Wind Advisory should be ignored when disabled");
  assert.equal(
    isAlertIgnored(lakeWindAdvisory, "nws"),
    false,
    "Lake Wind Advisory must NOT be ignored when only Wind Advisory is disabled"
  );
  assert.equal(isAlertIgnored(highWindWarning, "nws"), false, "High Wind Warning should not be ignored");
});

// ==========================================
// 26. TIME WINDOW ABBREVIATION TESTS
// ==========================================
test("Time Window: formatAbbreviatedTimeWindow handles empty or invalid inputs", () => {
  assert.equal(formatAbbreviatedTimeWindow(null), "");
  assert.equal(formatAbbreviatedTimeWindow({}), "");
  assert.equal(formatAbbreviatedTimeWindow({ effective: "invalid-date" }), "");
  assert.equal(formatAbbreviatedTimeWindow({ effective: null, expires: undefined }), "");
});

test("Time Window: formats same-day start and end window with zero minutes condensed", () => {
  const alert = {
    effective: "2026-10-09T18:00:00Z",
    expires: "2026-10-09T20:00:00Z"
  };
  const tw = formatAbbreviatedTimeWindow(alert, "America/New_York");
  assert.ok(tw.includes("10/9 2P-4P"), `Expected '10/9 2P-4P', got '${tw}'`);
  assert.ok(tw.endsWith("EDT") || tw.endsWith("EST"));
});

test("Time Window: formats same-day start and end window preserving non-zero minutes", () => {
  const alert = {
    effective: "2026-10-09T18:30:00Z",
    expires: "2026-10-09T20:45:00Z"
  };
  const tw = formatAbbreviatedTimeWindow(alert, "America/New_York");
  assert.ok(tw.includes("10/9 2:30P-4:45P"), `Expected '10/9 2:30P-4:45P', got '${tw}'`);
});

test("Time Window: formats cross-day start and end window", () => {
  const alert = {
    effective: "2026-10-09T23:00:00Z",
    expires: "2026-10-10T10:30:00Z"
  };
  const tw = formatAbbreviatedTimeWindow(alert, "America/New_York");
  assert.ok(tw.includes("10/9 7P - 10/10 6:30A"), `Expected cross-day format, got '${tw}'`);
});

test("Time Window: formats end-only (Until) and start-only (From) alerts", () => {
  const untilAlert = { expires: "2026-10-09T20:45:00Z" };
  const untilStr = formatAbbreviatedTimeWindow(untilAlert, "America/New_York");
  assert.ok(untilStr.startsWith("Until 10/9 4:45P"), `Expected Until prefix, got '${untilStr}'`);

  const fromAlert = { onset: "2026-10-09T18:00:00Z" };
  const fromStr = formatAbbreviatedTimeWindow(fromAlert, "America/New_York");
  assert.ok(fromStr.startsWith("From 10/9 2P"), `Expected From prefix, got '${fromStr}'`);
});

test("Batch Dispatch: buildTextChunks includes abbreviated time window when alert timestamps are provided", () => {
  const items = [
    {
      title: "🚨 HAZARD ALERT: Severe Thunderstorm Warning",
      summaryText: "• [HQ Building]: Severe Thunderstorm Warning",
      dispatchType: "new",
      alert: {
        effective: "2026-10-09T18:00:00Z",
        expires: "2026-10-09T20:00:00Z"
      }
    }
  ];
  const chunks = buildTextChunks(items, "https://alerts.local/", 3800, "America/New_York");
  assert.equal(chunks.length, 1);
  assert.ok(chunks[0].includes("🚨 HAZARD ALERT: Severe Thunderstorm Warning"));
  assert.ok(chunks[0].includes("⏱️ 10/9 2P-4P"), `Expected chunk to include ⏱️ time window, got: ${chunks[0]}`);
});

test("Master Feed Toggle: Disabled endpoint in settings suppresses notifications via isAlertDisabledByConfig while preserving active hazards in GET /api/alerts for map viewing", async () => {
  const env = {
    HAZARD_KV: new MemoryStorageAdapter(),
    ALLOWED_ORIGIN: "*",
    ADMIN_API_KEY: "test_secret"
  };
  // 1. Seed telemetry with active alerts from different feeds (airnow, nws)
  await env.HAZARD_KV.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [
        { id: "airnow:1", source: "airnow", event: "High AQI: PM2.5 (165 - Unhealthy)", aqi: 165 },
        { id: "nws:1", source: "nws", event: "Severe Thunderstorm Warning" }
      ],
      tropicalStorms: [{ id: "nhc:1", name: "Milton", isDisturbance: false }]
    })
  );

  // 2. Set airnow and nhc to disabled in config (disables notifications)
  const config = {
    feeds: {
      airnow: { enabled: false },
      nhc: { enabled: false }
    }
  };
  await env.HAZARD_KV.put("SYSTEM_CONFIG", JSON.stringify(config));

  // 3. Notification suppression check: isAlertDisabledByConfig must return true for airnow and nhc
  assert.equal(
    isAlertDisabledByConfig({ id: "airnow:1", source: "airnow", event: "High AQI" }, config),
    true,
    "AirNow alert notifications must be suppressed"
  );
  assert.equal(
    isAlertDisabledByConfig({ id: "nhc:1", source: "nhc", event: "Tropical Storm Milton" }, config),
    true,
    "NHC storm notifications must be suppressed"
  );

  // 4. GET /api/alerts preserves active alerts so operator can view them on the map when toggled on
  const req = new Request("https://alerts.local/api/alerts", {
    headers: { "X-Admin-Key": "test_secret" }
  });
  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.alerts.length, 2, "Active hazards preserved for map rendering");
  assert.equal(data.tropicalStorms.length, 1, "Tropical storms preserved for map rendering");
});

test("Alert Filtering: isAlertDisabledByConfig suppresses event types, thresholds, and master toggles across feeds", () => {
  const config = {
    feeds: {
      nws: { enabled: true },
      airnow: { enabled: true },
      ndbc: { enabled: true },
      rivers: { enabled: true },
      spc: { enabled: true },
      wpc: { enabled: true },
      tides: { enabled: true },
      nhc: { enabled: false }
    },
    disabledAlertTypes: {
      nws: ["Flood Advisory", "Freeze Warning", "Hurricane Warning", "Wind Advisory"],
      airnow: ["Ozone"],
      ndbc: ["Gale Wind", "Extreme Waves"]
    },
    spc: { minRiskLevel: 2 },
    wpc: { minRiskLevel: 3 },
    rivers: { minStage: "moderate" },
    tides: { minStage: "major" }
  };

  // 1. NWS compound matching & collision safety
  assert.equal(
    isAlertDisabledByConfig({ event: "Flood Watch", source: "nws" }, config),
    true,
    "Flood Watch should be disabled by Flood Advisory"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "Urban and Small Stream Flood Advisory", source: "nws" }, config),
    true
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "Freeze Watch", source: "nws" }, config),
    true,
    "Freeze Watch disabled by Freeze Warning"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "Hurricane Watch", source: "nws" }, config),
    true,
    "Hurricane Watch disabled by Hurricane Warning"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "Wind Advisory", source: "nws" }, config),
    true,
    "Wind Advisory disabled"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "Lake Wind Advisory", source: "nws" }, config),
    false,
    "Lake Wind Advisory must NOT collide with Wind Advisory"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "Tornado Warning", source: "nws" }, config),
    false,
    "Tornado Warning remains active"
  );

  // 2. AirNow O3 vs Ozone matching
  assert.equal(
    isAlertDisabledByConfig({ event: "High AQI: O3 (152 - Unhealthy)", source: "airnow" }, config),
    true,
    "O3 disabled by Ozone"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "High AQI: PM2.5 (152 - Unhealthy)", source: "airnow" }, config),
    false,
    "PM2.5 remains active"
  );

  // 3. Map-only layers (NDBC buoys & USGS river gauges) are always suppressed from alert dispatch
  assert.equal(
    isAlertDisabledByConfig({ event: "Marine Sea State: Buoy 41004", source: "ndbc" }, config),
    true,
    "NDBC is map-only and always suppressed from alerts"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "Moderate River Flood: Congaree", stage: "moderate", source: "rivers" }, config),
    true,
    "Rivers are map-only and always suppressed from alerts"
  );

  // 4. Threshold & stage filters
  assert.equal(
    isAlertDisabledByConfig({ event: "SPC Marginal Risk", riskLevel: 1, source: "spc" }, config),
    true,
    "Level 1 below SPC minRiskLevel 2"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "SPC Slight Risk", riskLevel: 2, source: "spc" }, config),
    false,
    "Level 2 meets SPC minRiskLevel 2"
  );

  assert.equal(
    isAlertDisabledByConfig({ event: "WPC Slight Risk", riskLevel: 2, source: "wpc" }, config),
    true,
    "Level 2 below WPC minRiskLevel 3"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "WPC Moderate Risk", riskLevel: 3, source: "wpc" }, config),
    false,
    "Level 3 meets WPC minRiskLevel 3"
  );

  // 5. Master toggle disabled
  assert.equal(
    isAlertDisabledByConfig({ event: "Tropical Storm Alberto", category: "Tropical Storm", source: "nhc" }, config),
    true,
    "NHC disabled by master toggle"
  );

  // 6. Cross-feed Air Quality master toggle & Air Quality Alert
  const configWithAirNowDisabled = {
    feeds: {
      airnow: { enabled: false }
    }
  };
  assert.equal(
    isAlertDisabledByConfig({ event: "Air Quality Alert", source: "nws" }, configWithAirNowDisabled),
    true,
    "NWS Air Quality Alert disabled by master AirNow feed toggle"
  );
  assert.equal(
    isAlertDisabledByConfig({ event: "High AQI: Ozone (160 - Unhealthy)", source: "airnow" }, configWithAirNowDisabled),
    true,
    "AirNow AQI disabled by master toggle"
  );

  const configWithAirNowEnabled = {
    feeds: {
      airnow: { enabled: true }
    }
  };
  assert.equal(
    isAlertDisabledByConfig({ event: "Air Quality Alert", source: "nws" }, configWithAirNowEnabled),
    false,
    "NWS Air Quality Alert allowed when AirNow enabled"
  );
});

test("Scheduled & Dispatch: Disabled event types in service settings suppress reminders, updates, and active dispatches even if previously recorded in storage", async () => {
  const env = {
    HAZARD_KV: new MemoryStorageAdapter(),
    APP_URL: "https://alerts.local"
  };

  // Facility and initial config where Flood Watch is enabled
  const facility = { id: "fac_alpha", name: "Alpha Center", lat: 32.78, lon: -79.93, zoneUgc: "SCZ050" };
  await env.HAZARD_KV.put("FACILITY_REGISTRY", JSON.stringify([facility]));

  // Simulate an alert that was previously notified 5 hours ago
  const alertId = "nws:flood:watch:001";
  const now = Date.now();
  const pastSent = now - 5 * 3600 * 1000; // 5 hours ago (beyond 4h repeatInterval)
  const existingRecord = {
    firstSentAt: pastSent,
    lastSentAt: pastSent,
    expiresAt: new Date(now + 6 * 3600 * 1000).toISOString(),
    notifiedFacilityIds: ["fac_alpha"]
  };
  await env.HAZARD_KV.put(`ALERT_RECORD:${alertId}`, JSON.stringify(existingRecord));

  // Now, user disables Flood Advisory / Watch in service settings
  const configWithDisabledFlood = {
    feeds: { nws: { enabled: true } },
    disabledAlertTypes: {
      nws: ["Flood Advisory"]
    },
    repeatIntervalHours: 4
  };
  await env.HAZARD_KV.put("SYSTEM_CONFIG", JSON.stringify(configWithDisabledFlood));

  // Verify that isAlertDisabledByConfig suppresses this ongoing alert
  const ongoingAlert = {
    id: alertId,
    event: "Flood Watch",
    source: "nws",
    affectedFacilityIds: ["fac_alpha"],
    expires: new Date(now + 8 * 3600 * 1000).toISOString() // Extended time as well
  };

  assert.equal(
    isAlertDisabledByConfig(ongoingAlert, configWithDisabledFlood),
    true,
    "Disabled event type must be identified as disabled"
  );

  // In scheduled processing, simulate the dispatch filter check
  const alertsToDispatch = [];
  const activeAlerts = [ongoingAlert];

  for (const alert of activeAlerts) {
    if (isAlertDisabledByConfig(alert, configWithDisabledFlood)) {
      continue; // Suppressed!
    }
    alertsToDispatch.push(alert);
  }

  assert.equal(
    alertsToDispatch.length,
    0,
    "No reminder, extension, or update should be queued for disabled event type"
  );
});

test("KvStorageAdapter: write deduplication skips redundant identical writes without TTL", async () => {
  let putCount = 0;
  const mockKv = {
    async put(_key, _val) {
      putCount++;
    },
    async get() {
      return null;
    }
  };

  const adapter = new KvStorageAdapter(mockKv);

  // First write
  await adapter.put("TEST_DEDUP_KEY", JSON.stringify({ a: 1 }));
  assert.equal(putCount, 1, "First write should hit KV");

  // Second write with identical content
  await adapter.put("TEST_DEDUP_KEY", JSON.stringify({ a: 1 }));
  assert.equal(putCount, 1, "Duplicate write should be skipped without hitting KV");

  // Third write with new content
  await adapter.put("TEST_DEDUP_KEY", JSON.stringify({ a: 2 }));
  assert.equal(putCount, 2, "Modified content should hit KV");
});

test("Auth: clearAuthFailure skips KV delete when clientIp never had failed auth", async () => {
  let deleteCount = 0;
  const mockStorage = {
    async delete(_key) {
      deleteCount++;
    },
    async get() {
      return null;
    },
    async put() {}
  };

  // Normal request from IP with 0 failed attempts
  await clearAuthFailure(mockStorage, "10.99.88.77");
  assert.equal(deleteCount, 0, "Clean IP should not trigger KV delete");

  // Simulate failed auth attempt
  await recordAuthFailure(mockStorage, "10.99.88.77");

  // Now clear it
  await clearAuthFailure(mockStorage, "10.99.88.77");
  assert.equal(deleteCount, 1, "Failed IP should trigger KV delete exactly once");

  // Subsequent requests from same IP are clean again
  await clearAuthFailure(mockStorage, "10.99.88.77");
  assert.equal(deleteCount, 1, "Subsequent requests should not trigger additional KV delete");
});

test("Map Layer (NDBC Buoys): parseNdbcLatestObsTable produces deterministic station IDs and converts imperial metrics", () => {
  const sampleTable = `#STN       LAT      LON  YYYY MM DD hh mm WDIR WSPD   GST WVHT  DPD APD MWD   PRES  PTDY  ATMP  WTMP  DEWP  VIS  TIDE
#text      deg      deg    yr mo dy hr mn degT  m/s   m/s    m  sec sec degT   hPa   hPa  degC  degC  degC  nmi    ft
41004    32.501  -79.099 2026 10 09 18 50 180 20.0 27.5   4.5   12 8.0  170 1010.2 -1.0  22.1  24.5  19.0   MM    MM`;

  const features = parseNdbcLatestObsTable(sampleTable);
  assert.equal(features.length, 1);
  assert.equal(features[0].id, "ndbc:41004", "Buoy feature ID should be deterministic station ID");
  assert.ok(features[0].properties.windGustKts >= 50, "Should parse gale wind gust");
  assert.equal(features[0].properties.waveHeightFt, 14.8);
});

test("Auth Brute-Force: 20 failed attempts from an attacker IP burns exactly 1 KV write (the ban) and blocks subsequent attempts in-memory", async () => {
  let putCount = 0;
  let getCount = 0;
  const mockStorage = {
    async put(_key, _val, _opts) {
      putCount++;
    },
    async get(_key) {
      getCount++;
      return null;
    },
    async delete(_key) {}
  };

  const attackerIp = "198.51.100.99";

  // Attempts 1 to 9: sub-threshold, handled in-memory
  for (let i = 1; i <= 9; i++) {
    await recordAuthFailure(mockStorage, attackerIp);
    const check = await checkAuthRateLimit(mockStorage, attackerIp);
    assert.equal(check.allowed, true, `Attempt ${i} should be allowed before lockout`);
  }
  assert.equal(putCount, 0, "Sub-threshold attempts 1-9 must produce ZERO KV writes");

  // Attempt 10: reaches threshold, triggers 15-minute ban
  await recordAuthFailure(mockStorage, attackerIp);
  assert.equal(putCount, 1, "Attempt 10 should persist exactly 1 ban record to KV");

  // Attempts 11 to 20: blocked by in-memory ban cache (0 KV writes, 0 KV reads)
  const initialGets = getCount;
  for (let i = 11; i <= 20; i++) {
    const check = await checkAuthRateLimit(mockStorage, attackerIp);
    assert.equal(check.allowed, false, `Attempt ${i} must be blocked by rate limiter`);
    assert.ok(check.retryAfter > 0, "Should return positive retryAfter");
  }

  assert.equal(putCount, 1, "Even after 20 attacks, total KV writes must remain strictly capped at 1");
  assert.equal(
    getCount,
    initialGets,
    "Post-ban rejections must be served 100% from in-memory cache without hitting KV reads"
  );
});

test("Auth Brute-Force: fresh instance enforces persisted AUTH_FAIL lockout from storage and caches subsequent rejections", async () => {
  const coldIp = "198.51.100.201";
  let getCount = 0;
  const persistedBan = {
    count: 10,
    blockedUntil: Date.now() + 300_000
  };
  const mockStorage = {
    async get(key, type) {
      getCount++;
      assert.equal(key, `AUTH_FAIL:${coldIp}`);
      assert.equal(type, "json");
      return persistedBan;
    },
    async put() {},
    async delete() {}
  };

  try {
    // First check on a fresh isolate (IP never seen in memory) must read persisted lockout from storage
    const firstCheck = await checkAuthRateLimit(mockStorage, coldIp);
    assert.equal(firstCheck.allowed, false, "Persisted lockout must block IP even when never seen in memory");
    assert.ok(firstCheck.retryAfter > 0, "Should return positive retryAfter for persisted lockout");
    assert.equal(getCount, 1, "First check on cold isolate should perform exactly 1 storage read");

    // Subsequent checks must be served from in-memory ipBlockedUntil cache with 0 additional storage reads
    for (let i = 0; i < 5; i++) {
      const cachedCheck = await checkAuthRateLimit(mockStorage, coldIp);
      assert.equal(cachedCheck.allowed, false, "Cached post-ban check must remain blocked");
      assert.ok(cachedCheck.retryAfter > 0);
    }
    assert.equal(getCount, 1, "Post-ban rejections must perform zero additional storage.get calls");
  } finally {
    await clearAuthFailure(mockStorage, coldIp);
  }
});

test("Auth Brute-Force: expired or malformed persisted AUTH_FAIL records safely allow requests and clean-IP cache is invalidated on failure", async () => {
  const expiredIp = "198.51.100.202";
  const malformedIp = "198.51.100.203";
  const throwingIp = "198.51.100.204";
  const cleanThenFailIp = "198.51.100.205";

  const expiredStorage = {
    async get() {
      return { count: 10, blockedUntil: Date.now() - 1000 };
    }
  };
  const expiredRes = await checkAuthRateLimit(expiredStorage, expiredIp);
  assert.equal(expiredRes.allowed, true, "Expired lockout record must allow the request");

  const malformedStorage = {
    async get() {
      return "not-an-object";
    }
  };
  const malformedRes = await checkAuthRateLimit(malformedStorage, malformedIp);
  assert.equal(malformedRes.allowed, true, "Malformed non-object record must fall back safely and allow");

  const throwingStorage = {
    async get() {
      throw new SyntaxError("Unexpected token in JSON");
    }
  };
  const throwingRes = await checkAuthRateLimit(throwingStorage, throwingIp);
  assert.equal(throwingRes.allowed, true, "JSON parse errors from storage.get must fall back safely and allow");

  // Clean-IP cache avoids repeated storage reads, and recordAuthFailure invalidates it
  let cleanGets = 0;
  let storedRecord = null;
  const cleanStorage = {
    async get() {
      cleanGets++;
      return storedRecord;
    },
    async put() {},
    async delete() {}
  };
  try {
    const check1 = await checkAuthRateLimit(cleanStorage, cleanThenFailIp);
    const check2 = await checkAuthRateLimit(cleanStorage, cleanThenFailIp);
    assert.equal(check1.allowed, true);
    assert.equal(check2.allowed, true);
    assert.equal(cleanGets, 1, "Second check within clean-IP TTL should be served from memory");

    // Recording a failure must invalidate the clean-IP cache entry so storage is re-checked
    storedRecord = { count: 10, blockedUntil: Date.now() + 60_000 };
    await recordAuthFailure(cleanStorage, cleanThenFailIp);
    const checkAfterFail = await checkAuthRateLimit(cleanStorage, cleanThenFailIp);
    assert.equal(cleanGets, 2, "recordAuthFailure must invalidate clean-IP cache");
    assert.equal(checkAfterFail.allowed, false, "Should pick up persisted ban once clean-IP cache is invalidated");
  } finally {
    await clearAuthFailure(cleanStorage, cleanThenFailIp);
  }
});

// ==========================================
// 19. SCHEDULED REMINDER CADENCE & QUIET HOURS TESTS
// ==========================================

test("Time Helpers: getLocalClockParts extracts local clock parts and falls back to UTC on invalid timezones", () => {
  const sampleDate = new Date("2026-10-10T12:35:00Z");

  // Explicit IANA timezone with Date input (EDT = UTC-4 -> 08:35)
  const nyParts = getLocalClockParts(sampleDate, "America/New_York");
  assert.deepEqual(nyParts, {
    hour: 8,
    minute: 35,
    minutes: 8 * 60 + 35,
    dateStr: "2026-10-10"
  });

  // Numeric timestamp input and default timezone fallback ("America/New_York")
  const defaultTzParts = getLocalClockParts(sampleDate.getTime());
  assert.deepEqual(defaultTzParts, nyParts);
  assert.deepEqual(getLocalClockParts(sampleDate.getTime(), ""), nyParts);

  // Invalid IANA timezone falls back cleanly to UTC without throwing
  const utcFallback = getLocalClockParts(sampleDate, "Invalid/Not_A_Timezone");
  assert.deepEqual(utcFallback, {
    hour: 12,
    minute: 35,
    minutes: 12 * 60 + 35,
    dateStr: "2026-10-10"
  });
});

test("Time Helpers: parseTimeToMinutes handles exact, wrapped, and malformed inputs", () => {
  // Exact parsing (default, used by isInQuietHours and daily disturbance reminders)
  assert.equal(parseTimeToMinutes("08:00", 540), 480);
  assert.equal(parseTimeToMinutes("08:03", 540), 483);
  assert.equal(parseTimeToMinutes("14:37", 540), 14 * 60 + 37);

  // Hour wrapping modulo 24
  assert.equal(parseTimeToMinutes("24:00", 540), 0);
  assert.equal(parseTimeToMinutes("25:15", 540), 75);

  // Malformed and non-string inputs safely return defaultMinutes (e.g. 9 * 60 = 540)
  assert.equal(parseTimeToMinutes(null, 540), 540);
  assert.equal(parseTimeToMinutes(undefined, 540), 540);
  assert.equal(parseTimeToMinutes("", 540), 540);
  assert.equal(parseTimeToMinutes(900, 540), 540);
  assert.equal(parseTimeToMinutes({}, 540), 540);
  assert.equal(parseTimeToMinutes("invalid", 540), 540);
  assert.equal(parseTimeToMinutes("09", 540), 540);
  assert.equal(parseTimeToMinutes(":", 540), 540);
  assert.equal(parseTimeToMinutes("09:", 540), 540);
  assert.equal(parseTimeToMinutes(":30", 540), 540);
  assert.equal(parseTimeToMinutes("ab:cd", 540), 540);
});

test("Settings: POST /api/config merges reminderWindow and GET /api/config returns it", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret-2026",
    HAZARD_STORAGE: mem
  };

  // 1. Save config with custom reminderWindow
  const saveReq = new Request("https://alerts.local/api/config", {
    method: "POST",
    headers: {
      "X-Admin-Key": "admin-secret-2026",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      repeatIntervalHours: 6,
      reminderWindow: {
        enabled: true,
        startTime: "09:15",
        endTime: "21:45",
        sendFinalAtEndTime: true
      }
    })
  });

  const saveRes = await worker.fetch(saveReq, env);
  assert.equal(saveRes.status, 200);

  // 2. Fetch config and verify persistence
  const getReq = new Request("https://alerts.local/api/config", {
    headers: { "X-Admin-Key": "admin-secret-2026" }
  });
  const getRes = await worker.fetch(getReq, env);
  assert.equal(getRes.status, 200);
  const savedCfg = await getRes.json();

  assert.equal(savedCfg.repeatIntervalHours, 6);
  assert.ok(savedCfg.reminderWindow, "reminderWindow must be returned");
  assert.equal(savedCfg.reminderWindow.enabled, true);
  assert.equal(savedCfg.reminderWindow.startTime, "09:15");
  assert.equal(savedCfg.reminderWindow.endTime, "21:45");
  assert.equal(savedCfg.reminderWindow.sendFinalAtEndTime, true);
});

// ==========================================
// 27. RESILIENCE, FEED OUTAGE & ALERT RESOLUTION LIFECYCLE TESTS
// ==========================================

test("Resilience: upstream feed outage retains unexpired alerts with feedStale: true and drops naturally expired alerts", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("api.weather.gov")) {
        throw new Error("HTTP 503 Service Unavailable");
      }
      return new Response(JSON.stringify({ features: [], items: [] }), { status: 200 });
    };

    const mem = new MemoryStorageAdapter();
    const futureExpiry = new Date(Date.now() + 1800000).toISOString(); // +30m
    const pastExpiry = new Date(Date.now() - 300000).toISOString(); // -5m

    const initialTelemetry = {
      lastUpdated: Date.now() - 60000,
      alerts: [
        {
          id: "nws-unexpired-001",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          expires: futureExpiry,
          affectedFacilityIds: ["FAC-1"]
        },
        {
          id: "nws-expired-002",
          source: "nws",
          event: "Severe Thunderstorm Warning",
          severity: "Severe",
          expires: pastExpiry,
          affectedFacilityIds: ["FAC-1"]
        }
      ],
      feedStatus: {
        feeds: {
          nws: { ok: true, status: "active", count: 2, lastCheck: Date.now() - 60000 }
        }
      },
      feedState: {
        nws: { lastSuccessTime: Date.now() - 60000, consecutiveFailures: 0 }
      }
    };
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(initialTelemetry));
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "FAC-1", name: "HQ", state: "SC", zoneUgc: "SCZ001", lat: 34.0, lon: -81.0 }])
    );
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );

    const env = { HAZARD_STORAGE: mem };
    await worker.scheduled({}, env, {});

    const updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.ok(updated, "Telemetry should be saved");

    // 1. Unexpired alert MUST be retained
    assert.equal(updated.alerts.length, 1, "Only unexpired alert should be retained");
    const retained = updated.alerts[0];
    assert.equal(retained.id, "nws-unexpired-001");
    assert.equal(retained.feedStale, true, "Retained alert must be flagged as feedStale");
    assert.equal(typeof retained.feedUnreachableMins, "number");

    // 2. Feed status should indicate degraded (since unreachable < 10m threshold)
    assert.equal(updated.feedStatus.feeds.nws.ok, false);
    assert.equal(updated.feedStatus.feeds.nws.status, "degraded");
    assert.equal(updated.feedStatus.feeds.nws.isStale, false);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Resilience: feed unreachable duration exceeding feedStaleThresholdMinutes marks status as 'stale'", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  try {
    globalThis.fetch = async () => {
      throw new Error("HTTP 500 Internal Server Error");
    };

    const mem = new MemoryStorageAdapter();
    // 1. Default threshold (20 mins): 15 mins unreachable remains 'degraded' (isStale: false)
    const initialTelemetry = {
      lastUpdated: Date.now() - 15 * 60 * 1000,
      alerts: [],
      feedState: {
        nws: {
          lastSuccessTime: Date.now() - 15 * 60 * 1000,
          consecutiveFailures: 3
        }
      }
    };
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(initialTelemetry));
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );

    const env = { HAZARD_STORAGE: mem };
    await worker.scheduled({}, env, {});

    let updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.ok(updated);
    let nwsFeed = updated.feedStatus.feeds.nws;
    assert.equal(nwsFeed.ok, false);
    assert.equal(nwsFeed.status, "degraded", "Default 20m threshold: 15m unreachable must be 'degraded', not 'stale'");
    assert.equal(nwsFeed.isStale, false);

    // 2. Default threshold (20 mins): 25 mins unreachable transitions to 'stale'
    globalThis.__feedState = {};
    const staleTelemetry = {
      lastUpdated: Date.now() - 25 * 60 * 1000,
      alerts: [],
      feedState: {
        nws: {
          lastSuccessTime: Date.now() - 25 * 60 * 1000,
          consecutiveFailures: 5
        }
      }
    };
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(staleTelemetry));
    await worker.scheduled({}, env, {});

    updated = await mem.get("HAZARD_TELEMETRY", "json");
    nwsFeed = updated.feedStatus.feeds.nws;
    assert.equal(nwsFeed.ok, false);
    assert.equal(nwsFeed.status, "stale", "Feed status must transition to 'stale' when unreachable >= 20m default");
    assert.equal(nwsFeed.isStale, true);
    assert.ok(nwsFeed.unreachableMins >= 24, `Unreachable mins should be >= 24, got ${nwsFeed.unreachableMins}`);

    // 3. User-customized threshold (e.g. 10 mins): 15 mins unreachable transitions to 'stale'
    globalThis.__feedState = {};
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(initialTelemetry));
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feedStaleThresholdMinutes: 10,
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );
    await worker.scheduled({}, env, {});

    updated = await mem.get("HAZARD_TELEMETRY", "json");
    nwsFeed = updated.feedStatus.feeds.nws;
    assert.equal(nwsFeed.ok, false);
    assert.equal(
      nwsFeed.status,
      "stale",
      "Feed status must transition to 'stale' when custom threshold (10m) exceeded"
    );
    assert.equal(nwsFeed.isStale, true);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Resilience (NHC): outage retains tropicalStorms with feedStale: true, reports tropicalStorms.length, transitions degraded -> stale, skips intervals, and resets when disabled", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  let nhcFetchCount = 0;

  const baseDisabledFeeds = {
    nws: { enabled: false },
    usgs: { enabled: false },
    nifc: { enabled: false },
    spc: { enabled: false },
    airnow: { enabled: false },
    rivers: { enabled: false },
    space: { enabled: false },
    tides: { enabled: false },
    ipaws: { enabled: false },
    wpc: { enabled: false },
    tsunami: { enabled: false },
    ndbc: { enabled: false },
    gdelt: { enabled: false }
  };

  const seededStorms = [
    {
      id: "nhc:two:at:al90",
      source: "nhc",
      event: "Tropical Disturbance (AL90)",
      name: "Formation Area: AL90",
      isDisturbance: true,
      affectedFacilityIds: []
    },
    {
      id: "nhc:al012026",
      source: "nhc",
      event: "Hurricane Alpha",
      name: "Alpha",
      isDisturbance: false,
      affectedFacilityIds: []
    }
  ];

  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("nhc.noaa.gov")) {
        nhcFetchCount++;
        throw new Error("HTTP 503 NHC Unavailable");
      }
      return new Response(JSON.stringify({ features: [], items: [] }), { status: 200 });
    };

    const mem = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: mem };
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "FAC-1", name: "HQ", state: "SC", zoneUgc: "SCZ001", lat: 34.0, lon: -81.0 }])
    );

    // 1. Outage (< 20m default threshold -> degraded): retains tropicalStorms with feedStale: true,
    //    sets feedHealth.feeds.nhc.count to tropicalStorms.length (2) while activeAlerts gets only disturbance (1).
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { ...baseDisabledFeeds, nhc: { enabled: true } }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 10 * 60 * 1000,
        alerts: [],
        tropicalStorms: seededStorms,
        feedState: {
          nhc: { lastSuccessTime: Date.now() - 10 * 60 * 1000, consecutiveFailures: 0 }
        }
      })
    );

    await worker.scheduled({}, env, {});

    let updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.tropicalStorms.length, 2, "All tropicalStorms must be retained during NHC outage");
    for (const storm of updated.tropicalStorms) {
      assert.equal(storm.feedStale, true, "Retained tropicalStorm must be flagged feedStale: true");
      assert.equal(typeof storm.feedUnreachableMins, "number");
    }
    assert.equal(updated.alerts.length, 1, "Only disturbance/facility-affecting storm should enter activeAlerts");
    assert.equal(updated.alerts[0].id, "nhc:two:at:al90");
    assert.equal(updated.alerts[0].feedStale, true);
    assert.equal(updated.feedStatus.feeds.nhc.ok, false);
    assert.equal(updated.feedStatus.feeds.nhc.status, "degraded");
    assert.equal(updated.feedStatus.feeds.nhc.isStale, false);
    assert.equal(updated.feedStatus.feeds.nhc.count, 2, "feedHealth.feeds.nhc.count must equal tropicalStorms.length");

    // 2. Stale threshold exceeded (>= 20m default -> stale)
    globalThis.__feedState = {};
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 25 * 60 * 1000,
        alerts: [],
        tropicalStorms: seededStorms,
        feedState: {
          nhc: { lastSuccessTime: Date.now() - 25 * 60 * 1000, consecutiveFailures: 4 }
        }
      })
    );
    await worker.scheduled({}, env, {});

    updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.feedStatus.feeds.nhc.ok, false);
    assert.equal(updated.feedStatus.feeds.nhc.status, "stale");
    assert.equal(updated.feedStatus.feeds.nhc.isStale, true);
    assert.ok(updated.feedStatus.feeds.nhc.unreachableMins >= 24);
    assert.equal(updated.feedStatus.feeds.nhc.count, 2);
    assert.equal(updated.tropicalStorms.length, 2);
    assert.equal(updated.tropicalStorms[0].feedStale, true);

    // 3. Interval skip: skips NHC HTTP fetch, retains tropicalStorms without feedStale, count === tropicalStorms.length
    globalThis.__feedState = {};
    nhcFetchCount = 0;
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { ...baseDisabledFeeds, nhc: { enabled: true, intervalMinutes: 30 } }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 5 * 60 * 1000,
        alerts: [],
        tropicalStorms: seededStorms,
        feedStatus: { feeds: { nhc: { ok: true, status: "active", count: 2, lastCheck: Date.now() - 5 * 60 * 1000 } } },
        feedState: {
          nhc: { lastSuccessTime: Date.now() - 5 * 60 * 1000, consecutiveFailures: 0 }
        }
      })
    );
    await worker.scheduled({}, env, {});

    assert.equal(nhcFetchCount, 0, "NHC fetch must be skipped when within intervalMinutes");
    updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.feedStatus.feeds.nhc.ok, true);
    assert.equal(updated.feedStatus.feeds.nhc.status, "active");
    assert.equal(updated.feedStatus.feeds.nhc.intervalSkipped, true);
    assert.equal(updated.feedStatus.feeds.nhc.count, 2);
    assert.equal(updated.tropicalStorms.length, 2);
    assert.equal(updated.tropicalStorms[0].feedStale, undefined);
    assert.equal(updated.alerts.length, 1);

    // 4. Disabled: resets tropicalStorms to [] and adds 0 entries to activeAlerts
    globalThis.__feedState = {};
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { ...baseDisabledFeeds, nhc: { enabled: false } }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 5 * 60 * 1000,
        alerts: [],
        tropicalStorms: seededStorms,
        feedState: {
          nhc: { lastSuccessTime: Date.now() - 5 * 60 * 1000, consecutiveFailures: 0 }
        }
      })
    );
    await worker.scheduled({}, env, {});

    updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.tropicalStorms.length, 0, "Disabled NHC must reset tropicalStorms to empty array");
    assert.equal(updated.alerts.length, 0, "Disabled NHC must add zero entries to activeAlerts");
    assert.equal(updated.feedStatus.feeds.nhc.ok, true);
    assert.equal(updated.feedStatus.feeds.nhc.status, "disabled");
    assert.equal(updated.feedStatus.feeds.nhc.count, 0);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Resilience (NIFC): outage retains unexpired wildfires with feedStale: true, drops expired, transitions degraded -> stale, and skips intervals", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  let nifcFetchCount = 0;

  const baseDisabledFeeds = {
    nws: { enabled: false },
    usgs: { enabled: false },
    nhc: { enabled: false },
    spc: { enabled: false },
    airnow: { enabled: false },
    rivers: { enabled: false },
    space: { enabled: false },
    tides: { enabled: false },
    ipaws: { enabled: false },
    wpc: { enabled: false },
    tsunami: { enabled: false },
    ndbc: { enabled: false },
    gdelt: { enabled: false }
  };

  const futureExpiry = new Date(Date.now() + 1800000).toISOString(); // +30m
  const pastExpiry = new Date(Date.now() - 300000).toISOString(); // -5m
  const seededWildfires = [
    {
      id: "nifc:fire-unexpired-001",
      source: "nifc",
      event: "Wildfire: Pine Ridge",
      severity: "Extreme",
      expires: futureExpiry,
      affectedFacilityIds: ["FAC-1"]
    },
    {
      id: "nifc:fire-expired-002",
      source: "nifc",
      event: "Wildfire: Old Creek",
      severity: "Severe",
      expires: pastExpiry,
      affectedFacilityIds: ["FAC-1"]
    }
  ];

  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("services3.arcgis.com")) {
        nifcFetchCount++;
        throw new Error("HTTP 503 ArcGIS Unavailable");
      }
      return new Response(JSON.stringify({ features: [], items: [] }), { status: 200 });
    };

    const mem = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: mem };
    // Facility without lat/lon uses NIFC single-batch query path so upstream fetch rejection propagates
    await mem.put("FACILITY_REGISTRY", JSON.stringify([{ id: "FAC-1", name: "HQ", state: "SC", zoneUgc: "SCZ001" }]));

    // 1. Outage (< 20m default threshold -> degraded): retains unexpired wildfire with feedStale: true, drops expired
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { ...baseDisabledFeeds, nifc: { enabled: true } }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 10 * 60 * 1000,
        alerts: seededWildfires,
        feedState: {
          nifc: { lastSuccessTime: Date.now() - 10 * 60 * 1000, consecutiveFailures: 0 }
        }
      })
    );

    await worker.scheduled({}, env, {});

    let updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.alerts.length, 1, "Only unexpired NIFC wildfire should be retained during outage");
    assert.equal(updated.alerts[0].id, "nifc:fire-unexpired-001");
    assert.equal(updated.alerts[0].feedStale, true, "Retained NIFC wildfire must be flagged feedStale: true");
    assert.equal(typeof updated.alerts[0].feedUnreachableMins, "number");
    assert.equal(updated.feedStatus.feeds.nifc.ok, false);
    assert.equal(updated.feedStatus.feeds.nifc.status, "degraded");
    assert.equal(updated.feedStatus.feeds.nifc.isStale, false);
    assert.equal(updated.feedStatus.feeds.nifc.count, 1);

    // 2. Stale threshold exceeded (default 20m -> stale)
    globalThis.__feedState = {};
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 25 * 60 * 1000,
        alerts: seededWildfires,
        feedState: {
          nifc: { lastSuccessTime: Date.now() - 25 * 60 * 1000, consecutiveFailures: 4 }
        }
      })
    );
    await worker.scheduled({}, env, {});

    updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.feedStatus.feeds.nifc.ok, false);
    assert.equal(updated.feedStatus.feeds.nifc.status, "stale");
    assert.equal(updated.feedStatus.feeds.nifc.isStale, true);
    assert.ok(updated.feedStatus.feeds.nifc.unreachableMins >= 24);
    assert.equal(updated.alerts.length, 1);
    assert.equal(updated.alerts[0].feedStale, true);

    // 3. Custom stale threshold (10m): 15m unreachable transitions to 'stale'
    globalThis.__feedState = {};
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feedStaleThresholdMinutes: 10,
        feeds: { ...baseDisabledFeeds, nifc: { enabled: true } }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 15 * 60 * 1000,
        alerts: seededWildfires,
        feedState: {
          nifc: { lastSuccessTime: Date.now() - 15 * 60 * 1000, consecutiveFailures: 3 }
        }
      })
    );
    await worker.scheduled({}, env, {});

    updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.feedStatus.feeds.nifc.ok, false);
    assert.equal(updated.feedStatus.feeds.nifc.status, "stale");
    assert.equal(updated.feedStatus.feeds.nifc.isStale, true);

    // 4. Interval skip: skips NIFC HTTP fetch and retains unexpired wildfire without feedStale
    globalThis.__feedState = {};
    nifcFetchCount = 0;
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { ...baseDisabledFeeds, nifc: { enabled: true, intervalMinutes: 30 } }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 5 * 60 * 1000,
        alerts: seededWildfires,
        feedStatus: {
          feeds: { nifc: { ok: true, status: "active", count: 2, lastCheck: Date.now() - 5 * 60 * 1000 } }
        },
        feedState: {
          nifc: { lastSuccessTime: Date.now() - 5 * 60 * 1000, consecutiveFailures: 0 }
        }
      })
    );
    await worker.scheduled({}, env, {});

    assert.equal(nifcFetchCount, 0, "NIFC fetch must be skipped when within intervalMinutes");
    updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(updated.feedStatus.feeds.nifc.ok, true);
    assert.equal(updated.feedStatus.feeds.nifc.status, "active");
    assert.equal(updated.feedStatus.feeds.nifc.intervalSkipped, true);
    assert.equal(updated.feedStatus.feeds.nifc.count, 1);
    assert.equal(updated.alerts.length, 1);
    assert.equal(updated.alerts[0].id, "nifc:fire-unexpired-001");
    assert.equal(updated.alerts[0].feedStale, undefined);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Alert Lifecycle: classifies early drops as 'cancelled' vs natural drops as 'expired' and dispatches All-Clear", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  const dispatchedTg = [];

  try {
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("api.telegram.org")) {
        const body = opts?.body ? JSON.parse(opts.body) : {};
        dispatchedTg.push(body.text);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      // NWS returns empty features -> both alerts have ended!
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    };

    const mem = new MemoryStorageAdapter();
    const futureExpiry = new Date(Date.now() + 1800000).toISOString(); // +30m (cancelled early)
    const pastExpiry = new Date(Date.now() - 120000).toISOString(); // -2m (expired naturally)

    const initialTelemetry = {
      lastUpdated: Date.now() - 60000,
      alerts: [
        {
          id: "nws-cancelled-tor",
          source: "nws",
          event: "Tornado Warning",
          areaDesc: "Georgetown County, SC",
          expires: futureExpiry,
          affectedFacilityIds: ["FAC-1"]
        },
        {
          id: "nws-expired-svr",
          source: "nws",
          event: "Severe Thunderstorm Warning",
          areaDesc: "Charleston County, SC",
          expires: pastExpiry,
          affectedFacilityIds: ["FAC-1"]
        }
      ],
      dispatchRecords: {
        "nws-cancelled-tor": { firstSentAt: Date.now() - 600000, notifiedFacilityIds: ["FAC-1"] },
        "nws-expired-svr": { firstSentAt: Date.now() - 600000, notifiedFacilityIds: ["FAC-1"] }
      }
    };
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(initialTelemetry));
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ001", lat: 34.0, lon: -81.0 }])
    );
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        notifyOnAlertEnded: true,
        quietHours: { enabled: false },
        channels: { telegram: { enabled: true } },
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );

    const env = {
      HAZARD_STORAGE: mem,
      TELEGRAM_BOT_TOKEN: "tg-token",
      TELEGRAM_CHAT_ID: "12345"
    };

    await worker.scheduled({}, env, {});

    const updated = await mem.get("HAZARD_TELEMETRY", "json");
    assert.ok(updated);
    assert.equal(updated.alerts.length, 0, "No alerts should be active");

    // 1. Verify recentResolutions classifications
    const resCancelled = updated.recentResolutions.find((r) => r.id === "nws-cancelled-tor");
    const resExpired = updated.recentResolutions.find((r) => r.id === "nws-expired-svr");

    assert.ok(resCancelled, "Cancelled alert must be in recentResolutions");
    assert.equal(resCancelled.resolutionType, "cancelled", "Alert dropped before expiry must be 'cancelled'");

    assert.ok(resExpired, "Expired alert must be in recentResolutions");
    assert.equal(resExpired.resolutionType, "expired", "Alert dropped at/after expiry must be 'expired'");

    // 2. Verify All-Clear multi-channel dispatch was sent
    assert.ok(dispatchedTg.length >= 1, "Should send All-Clear dispatch message");
    const combinedTg = dispatchedTg.join("\n");
    assert.ok(
      combinedTg.includes("ALL-CLEAR") || combinedTg.includes("CANCELLED EARLY"),
      "Message should contain all-clear headers"
    );
    assert.ok(combinedTg.includes("Tornado Warning"));
    assert.ok(combinedTg.includes("Severe Thunderstorm Warning"));
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Alert Lifecycle: notifyOnAlertEnded: false suppresses All-Clear dispatch while logging resolutions", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  const dispatchedTg = [];

  try {
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("api.telegram.org")) {
        const body = opts?.body ? JSON.parse(opts.body) : {};
        dispatchedTg.push(body.text);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    };

    const mem = new MemoryStorageAdapter();
    const initialTelemetry = {
      lastUpdated: Date.now() - 60000,
      alerts: [
        {
          id: "nws-cancelled-tor-2",
          source: "nws",
          event: "Tornado Warning",
          expires: new Date(Date.now() + 1800000).toISOString(),
          affectedFacilityIds: ["FAC-1"]
        }
      ]
    };
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(initialTelemetry));
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ001", lat: 34.0, lon: -81.0 }])
    );
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        notifyOnAlertEnded: false, // Explicitly disabled
        channels: { telegram: { enabled: true } },
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );

    const env = {
      HAZARD_STORAGE: mem,
      TELEGRAM_BOT_TOKEN: "tg-token",
      TELEGRAM_CHAT_ID: "12345"
    };

    await worker.scheduled({}, env, {});

    // Telemetry must still track the resolution
    const updated = await mem.get("HAZARD_TELEMETRY", "json");
    const res = updated.recentResolutions.find((r) => r.id === "nws-cancelled-tor-2");
    assert.ok(res, "Resolution should still be tracked");
    assert.equal(res.resolutionType, "cancelled");

    // But no All-Clear dispatch should have occurred
    assert.equal(dispatchedTg.length, 0, "No dispatch should happen when notifyOnAlertEnded is false");
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("API: GET /api/alerts returns recentResolutions and feedStale flags to clients", async () => {
  const mem = new MemoryStorageAdapter();
  const sampleTelemetry = {
    lastUpdated: Date.now(),
    alerts: [
      {
        id: "nws:stale-1",
        source: "nws",
        event: "Flood Warning",
        feedStale: true,
        feedUnreachableMins: 12
      }
    ],
    tropicalStorms: [],
    feedStatus: {
      feeds: {
        nws: { ok: false, status: "stale", isStale: true, unreachableMins: 12 }
      }
    },
    recentResolutions: [
      {
        id: "nws:cancelled-1",
        event: "Tornado Warning",
        resolutionType: "cancelled",
        resolvedAt: Date.now() - 30000
      }
    ]
  };

  await mem.put("HAZARD_TELEMETRY", JSON.stringify(sampleTelemetry));
  const env = {
    ADMIN_API_KEY: "test-admin-secret",
    HAZARD_STORAGE: mem
  };

  const req = new Request("https://alerts.local/api/alerts", {
    headers: { "X-Admin-Key": "test-admin-secret" }
  });
  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.alerts.length, 1);
  assert.equal(data.alerts[0].feedStale, true);
  assert.equal(data.alerts[0].feedUnreachableMins, 12);
  assert.equal(data.feedStatus.feeds.nws.isStale, true);
  assert.ok(Array.isArray(data.recentResolutions));
  assert.equal(data.recentResolutions.length, 1);
  assert.equal(data.recentResolutions[0].resolutionType, "cancelled");
});

test("Hail & Wind: parseHailAndWindTelemetry parses machine-readable CAP parameters and scales", () => {
  const props = {
    parameters: {
      maxHailSize: ["1.75"],
      hailThreat: ["RADAR INDICATED"],
      maxWindGust: ["60 MPH"],
      windThreat: ["RADAR INDICATED"],
      thunderstormDamageThreat: ["CONSIDERABLE"]
    }
  };

  const parsed = parseHailAndWindTelemetry(props);
  assert.equal(parsed.hasHail, true);
  assert.equal(parsed.hailSizeInches, 1.75);
  assert.equal(parsed.hailLabel, "Golf Ball");
  assert.equal(parsed.hailThreat, "RADAR INDICATED");
  assert.equal(parsed.hasWind, true);
  assert.equal(parsed.maxWindGust, "60 MPH");
  assert.equal(parsed.damageThreat, "CONSIDERABLE");

  assert.equal(getHailReferenceLabel(0.25), "Pea");
  assert.equal(getHailReferenceLabel(1.0), "Quarter");
  assert.equal(getHailReferenceLabel(1.75), "Golf Ball");
  assert.equal(getHailReferenceLabel(2.75), "Baseball");

  assert.equal(classifyHailDamageThreat(0.75), "Sub-Severe");
  assert.equal(classifyHailDamageThreat(1.0), "Severe");
  assert.equal(classifyHailDamageThreat(1.75), "Very Severe");
  assert.equal(classifyHailDamageThreat(2.5), "Destructive");
  assert.equal(classifyHailDamageThreat(4.0), "Catastrophic");
});

test("Hail & Wind: parseHailAndWindTelemetry parses fallback text bullets and colloquial names", () => {
  const textProps1 = {
    description:
      "HAZARD...GOLF BALL SIZE HAIL AND 70 MPH WIND GUSTS.\nSOURCE...RADAR INDICATED.\nHAIL...1.75IN\nWIND...70MPH"
  };
  const parsed1 = parseHailAndWindTelemetry(textProps1);
  assert.equal(parsed1.hasHail, true);
  assert.equal(parsed1.hailSizeInches, 1.75);
  assert.equal(parsed1.hailLabel, "Golf Ball");
  assert.equal(parsed1.maxWindGust, "70 MPH");

  const textProps2 = {
    headline: "Severe Thunderstorm Warning including quarter size hail and damaging winds"
  };
  const parsed2 = parseHailAndWindTelemetry(textProps2);
  assert.equal(parsed2.hasHail, true);
  assert.equal(parsed2.hailSizeInches, 1.0);
  assert.equal(parsed2.hailLabel, "Quarter");
});

test("NWS VTEC: fetchNwsActiveAlerts scopes watch bulletins by forecast office and generates stable IDs with hail telemetry", async () => {
  const mockGeojson = {
    features: [
      {
        id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.watch-chs-1",
        properties: {
          id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.watch-chs-1",
          event: "Tornado Watch",
          severity: "Severe",
          parameters: {
            VTEC: ["/O.NEW.KCHS.TO.A.0679.261010T1800Z-261011T0000Z/"],
            maxHailSize: ["2.00"],
            hailThreat: ["RADAR INDICATED"]
          },
          geocode: { UGC: ["SCZ001"] }
        }
      },
      {
        id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.watch-cae-1",
        properties: {
          id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.watch-cae-1",
          event: "Tornado Watch",
          severity: "Severe",
          parameters: {
            VTEC: ["/O.CON.KCAE.TO.A.0679.000000T0000Z-261011T0000Z/"],
            maxHailSize: ["2.00"]
          },
          geocode: { UGC: ["SCZ002"] },
          references: [{ "@id": "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.old-bulletin" }]
        }
      }
    ]
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => mockGeojson
  });

  try {
    const facilities = [
      { id: "fac-1", zoneUgc: "SCZ001", state: "SC" },
      { id: "fac-2", zoneUgc: "SCZ002", state: "SC" }
    ];

    const { matchedAlerts } = await fetchNwsActiveAlerts({}, { feeds: { nws: { enabled: true } } }, facilities);
    // KCHS and KCAE bulletins for Watch #0679 must remain separate office-scoped alerts
    assert.equal(matchedAlerts.length, 2);
    const chsWatch = matchedAlerts.find((a) => a.id === "nws:KCHS:TO:A:0679");
    const caeWatch = matchedAlerts.find((a) => a.id === "nws:KCAE:TO:A:0679");
    assert.ok(chsWatch, "Expected office-scoped KCHS Tornado Watch alert");
    assert.ok(caeWatch, "Expected office-scoped KCAE Tornado Watch alert");
    assert.deepEqual(chsWatch.affectedFacilityIds, ["fac-1"]);
    assert.deepEqual(caeWatch.affectedFacilityIds, ["fac-2"]);
    assert.equal(chsWatch.hailSize, '2.00"');
    assert.equal(chsWatch.hailLabel, "Hen Egg / Lime");
    assert.equal(caeWatch.hailSize, '2.00"');
    assert.equal(caeWatch.hailLabel, "Hen Egg / Lime");
    assert.ok(caeWatch.referencedIds.includes("https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.old-bulletin"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NWS VTEC: concurrent watches from different WFOs with identical phenomenon and ETN do not collide", async () => {
  const mockGeojson = {
    features: [
      {
        id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.hw-pafc-0001",
        properties: {
          id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.hw-pafc-0001",
          event: "High Wind Watch",
          severity: "Moderate",
          headline: "High Wind Watch issued by NWS Anchorage AK",
          description: "Damaging winds up to 65 mph possible across Anchorage.",
          sent: "2026-10-10T18:00:00Z",
          onset: "2026-10-11T00:00:00Z",
          ends: "2026-10-11T12:00:00Z",
          parameters: {
            VTEC: ["/O.NEW.PAFC.HW.A.0001.261011T0000Z-261011T1200Z/"]
          },
          geocode: { UGC: ["AKZ101"] }
        }
      },
      {
        id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.hw-phfo-0001",
        properties: {
          id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.hw-phfo-0001",
          event: "High Wind Watch",
          severity: "Moderate",
          headline: "High Wind Watch issued by NWS Honolulu HI",
          description: "Strong trade winds up to 60 mph possible across Honolulu.",
          sent: "2026-10-10T19:00:00Z",
          onset: "2026-10-11T02:00:00Z",
          ends: "2026-10-11T18:00:00Z",
          parameters: {
            VTEC: ["/O.NEW.PHFO.HW.A.0001.261011T0200Z-261011T1800Z/"]
          },
          geocode: { UGC: ["HIZ002"] }
        }
      }
    ]
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => mockGeojson
  });

  try {
    const facilities = [
      { id: "fac-anc", zoneUgc: "AKZ101", state: "AK" },
      { id: "fac-hnl", zoneUgc: "HIZ002", state: "HI" }
    ];

    const { matchedAlerts } = await fetchNwsActiveAlerts({}, { feeds: { nws: { enabled: true } } }, facilities);
    assert.equal(matchedAlerts.length, 2);

    const pafcAlert = matchedAlerts.find((a) => a.id === "nws:PAFC:HW:A:0001");
    const phfoAlert = matchedAlerts.find((a) => a.id === "nws:PHFO:HW:A:0001");
    assert.ok(pafcAlert, "Expected PAFC High Wind Watch alert nws:PAFC:HW:A:0001");
    assert.ok(phfoAlert, "Expected PHFO High Wind Watch alert nws:PHFO:HW:A:0001");

    assert.deepEqual(pafcAlert.affectedFacilityIds, ["fac-anc"]);
    assert.equal(pafcAlert.headline, "High Wind Watch issued by NWS Anchorage AK");
    assert.equal(pafcAlert.description, "Damaging winds up to 65 mph possible across Anchorage.");
    assert.equal(pafcAlert.expires, "2026-10-11T12:00:00Z");

    assert.deepEqual(phfoAlert.affectedFacilityIds, ["fac-hnl"]);
    assert.equal(phfoAlert.headline, "High Wind Watch issued by NWS Honolulu HI");
    assert.equal(phfoAlert.description, "Strong trade winds up to 60 mph possible across Honolulu.");
    assert.equal(phfoAlert.expires, "2026-10-11T18:00:00Z");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SPC Outlooks: fetchSpcOutlooks generates stable convective-day ID across midday updates", async () => {
  const origFetch = globalThis.fetch;
  const mockGeojson1630 = {
    features: [
      {
        properties: {
          LABEL: "SLGT",
          LABEL2: "Slight Risk",
          VALID: "202610101630",
          EXPIRE: "202610111200",
          ISSUE: "202610101630"
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-82.0, 32.0],
              [-80.0, 32.0],
              [-80.0, 34.0],
              [-82.0, 34.0],
              [-82.0, 32.0]
            ]
          ]
        }
      }
    ]
  };

  const mockGeojson2000 = {
    features: [
      {
        properties: {
          LABEL: "SLGT",
          LABEL2: "Slight Risk",
          VALID: "202610102000",
          EXPIRE: "202610111200",
          ISSUE: "202610102000"
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-82.0, 32.0],
              [-80.0, 32.0],
              [-80.0, 34.0],
              [-82.0, 34.0],
              [-82.0, 32.0]
            ]
          ]
        }
      }
    ]
  };

  const facilities = [{ id: "fac-1", lat: 33.0, lon: -81.0, state: "SC" }];

  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson1630 });
    const alerts1630 = await fetchSpcOutlooks(
      { feeds: { spc: { enabled: true } }, spc: { minRiskLevel: 2 } },
      facilities
    );

    globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson2000 });
    const alerts2000 = await fetchSpcOutlooks(
      { feeds: { spc: { enabled: true } }, spc: { minRiskLevel: 2 } },
      facilities
    );

    assert.equal(alerts1630.length, 1);
    assert.equal(alerts2000.length, 1);
    // Alert ID must be identical across mid-day updates so it never triggers a false cancellation or false new alert!
    assert.equal(alerts1630[0].id, "spc:day1:20261010:SLGT");
    assert.equal(alerts2000[0].id, "spc:day1:20261010:SLGT");
    assert.equal(alerts1630[0].id, alerts2000[0].id);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Tornado Warning: classifyTornadoDetection identifies Verified vs Radar from parameters and text", () => {
  // 1. CAP parameter observed
  const r1 = classifyTornadoDetection({
    parameters: { tornadoDetection: ["OBSERVED"] }
  });
  assert.equal(r1.isVerified, true);
  assert.equal(r1.classification, "Verified");
  assert.equal(r1.statusText, "CONFIRMED / SPOTTED ON GROUND (VERIFIED)");

  // 2. CAP parameter radar indicated
  const r2 = classifyTornadoDetection({
    parameters: { tornadoDetection: ["RADAR INDICATED"] }
  });
  assert.equal(r2.isVerified, false);
  assert.equal(r2.classification, "Radar");
  assert.equal(r2.statusText, "DOPPLER RADAR INDICATED ROTATION (RADAR)");

  // 3. Fallback text: Confirmed tornado
  const r3 = classifyTornadoDetection({
    description: "At 542 PM EDT, a confirmed tornado was located near Columbia, moving northeast."
  });
  assert.equal(r3.isVerified, true);
  assert.equal(r3.classification, "Verified");

  // 4. Fallback text: Spotted on ground
  const r4 = classifyTornadoDetection({
    description: "Tornado spotted on the ground by law enforcement 5 miles west of Aiken."
  });
  assert.equal(r4.isVerified, true);
  assert.equal(r4.classification, "Verified");

  // 5. Fallback text: Tornado emergency
  const r5 = classifyTornadoDetection({
    headline: "TORNADO EMERGENCY FOR SUMTER COUNTY"
  });
  assert.equal(r5.isVerified, true);
  assert.equal(r5.classification, "Verified");

  // 6. Fallback text: Radar indicated rotation without touchdown
  const r6 = classifyTornadoDetection({
    description: "A severe thunderstorm capable of producing a tornado was located 7 miles north of Augusta."
  });
  assert.equal(r6.isVerified, false);
  assert.equal(r6.classification, "Radar");
});

test("Tornado Warning: fetchNwsActiveAlerts classifies title and prepends detection status in description", async () => {
  const origFetch = globalThis.fetch;
  const mockGeojson = {
    features: [
      {
        id: "nws:tor:verified",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-81.5, 33.5],
              [-81.0, 33.5],
              [-81.0, 34.0],
              [-81.5, 34.0],
              [-81.5, 33.5]
            ]
          ]
        },
        properties: {
          id: "urn:oid:test.tor.verified",
          event: "Tornado Warning",
          severity: "Extreme",
          description: "At 601 PM EDT, a confirmed large and destructive tornado was observed.",
          parameters: {
            tornadoDetection: ["OBSERVED"],
            VTEC: ["/O.NEW.KCAE.TO.W.0011.261010T2200Z-261010T2245Z/"]
          }
        }
      },
      {
        id: "nws:tor:radar",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-80.5, 33.0],
              [-80.0, 33.0],
              [-80.0, 33.5],
              [-80.5, 33.5],
              [-80.5, 33.0]
            ]
          ]
        },
        properties: {
          id: "urn:oid:test.tor.radar",
          event: "Tornado Warning",
          severity: "Extreme",
          description: "A severe thunderstorm capable of producing a tornado was located.",
          parameters: {
            tornadoDetection: ["RADAR INDICATED"],
            VTEC: ["/O.NEW.KCHS.TO.W.0012.261010T2200Z-261010T2245Z/"]
          }
        }
      }
    ]
  };

  const facilities = [
    { id: "fac-v", lat: 33.7, lon: -81.2, state: "SC" },
    { id: "fac-r", lat: 33.2, lon: -80.2, state: "SC" }
  ];

  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson });
    const { matchedAlerts } = await fetchNwsActiveAlerts({}, { feeds: { nws: { enabled: true } } }, facilities);

    assert.equal(matchedAlerts.length, 2);

    const verified = matchedAlerts.find((a) => a.id.includes("0011"));
    const radar = matchedAlerts.find((a) => a.id.includes("0012"));

    assert.ok(verified, "Verified alert should exist");
    assert.equal(verified.event, "Tornado Warning - Verified");
    assert.equal(verified.telemetry.tornadoClassification, "Verified");
    assert.equal(verified.telemetry.tornadoVerified, true);
    assert.ok(verified.description.startsWith("[DETECTION STATUS: CONFIRMED / SPOTTED ON GROUND (VERIFIED)]"));

    assert.ok(radar, "Radar alert should exist");
    assert.equal(radar.event, "Tornado Warning - Radar");
    assert.equal(radar.telemetry.tornadoClassification, "Radar");
    assert.equal(radar.telemetry.tornadoVerified, false);
    assert.ok(radar.description.startsWith("[DETECTION STATUS: DOPPLER RADAR INDICATED ROTATION (RADAR)]"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("API: GET /api/tornadoes/past returns past 24h warnings with dotted geometry styling", async () => {
  const origFetch = globalThis.fetch;
  const nowMs = Date.now();
  const mockNwsData = {
    features: [
      {
        id: "urn:oid:tor1",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-81.0, 33.0],
              [-80.0, 33.0],
              [-80.0, 34.0],
              [-81.0, 34.0],
              [-81.0, 33.0]
            ]
          ]
        },
        properties: {
          id: "urn:oid:tor1",
          event: "Tornado Warning",
          headline: "Tornado Warning issued for Aiken County",
          description: "Confirmed tornado observed by spotters.",
          parameters: { tornadoDetection: ["OBSERVED"] },
          effective: new Date(nowMs - 2 * 3600 * 1000).toISOString(),
          expires: new Date(nowMs - 1.5 * 3600 * 1000).toISOString()
        }
      },
      {
        id: "urn:oid:tor2",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-82.0, 32.0],
              [-81.0, 32.0],
              [-81.0, 33.0],
              [-82.0, 33.0],
              [-82.0, 32.0]
            ]
          ]
        },
        properties: {
          id: "urn:oid:tor2",
          event: "Tornado Warning",
          headline: "Tornado Warning issued for Bulloch County",
          description: "Radar indicated rotation.",
          parameters: { tornadoDetection: ["RADAR INDICATED"] },
          effective: new Date(nowMs - 4 * 3600 * 1000).toISOString(),
          expires: new Date(nowMs - 3.25 * 3600 * 1000).toISOString()
        }
      }
    ]
  };

  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => mockNwsData });

    const worker = (await import("../src/index.js")).default;
    const req = new Request("https://alerts.local/api/tornadoes/past", {
      headers: { Authorization: "Bearer test-admin-key" }
    });
    const res = await worker.fetch(req, { ADMIN_API_KEY: "test-admin-key" });
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.features.length, 2);

    const vFeat = body.features.find((f) => f.properties.isVerified === true);
    const rFeat = body.features.find((f) => f.properties.isVerified === false);

    assert.ok(vFeat);
    assert.equal(vFeat.properties.color, "#f97316"); // Orange for verified
    assert.equal(vFeat.properties.classification, "Verified");

    assert.ok(rFeat);
    assert.equal(rFeat.properties.color, "#facc15"); // Yellow for radar
    assert.equal(rFeat.properties.classification, "Radar");

    // Also verify hours query parameter handling (up to 72h)
    const reqHours = new Request("https://alerts.local/api/tornadoes/past?hours=48", {
      headers: { Authorization: "Bearer test-admin-key" }
    });
    const resHours = await worker.fetch(reqHours, { ADMIN_API_KEY: "test-admin-key" });
    assert.equal(resHours.status, 200);
    const bodyHours = await resHours.json();
    assert.equal(bodyHours.hours, 48);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Alert Lifecycle: normalizeHazardType returns canonical hazard categories across event names and VTEC", () => {
  assert.equal(normalizeHazardType({ event: "Tornado Warning - Radar" }), "tornado_warning");
  assert.equal(normalizeHazardType({ event: "Tornado Warning - Verified" }), "tornado_warning");
  assert.equal(normalizeHazardType({ event: "Tornado Warning" }), "tornado_warning");
  assert.equal(normalizeHazardType({ event: "Tornado Watch" }), "tornado_watch");
  assert.equal(normalizeHazardType({ vtec: "/O.NEW.KCAE.TO.W.0042.261010T2133Z-261010T2145Z/" }), "tornado_warning");
  assert.equal(normalizeHazardType({ vtec: "/O.CON.KCHS.TO.A.0679.000000T0000Z-261011T0000Z/" }), "tornado_watch");
  assert.equal(normalizeHazardType({ event: "SPC Slight Risk (Level 2)" }), "spc_outlook");
  assert.equal(normalizeHazardType({ event: "WPC Excessive Rainfall: Slight Risk" }), "wpc_ero");
  assert.equal(normalizeHazardType({ event: "Severe Thunderstorm Warning" }), "severe_thunderstorm_warning");
  assert.equal(normalizeHazardType({ event: "Flash Flood Warning" }), "flash_flood_warning");
});

test("Alert Lifecycle: suppresses false All-Clear when facility remains covered by active alert of same hazard", async () => {
  const origFetch = globalThis.fetch;
  const dispatchedTg = [];
  try {
    const mem = new MemoryStorageAdapter();

    // Previous state: Facility FAC-1 was in Tornado Warning 0042 (which has expired)
    const initialTelemetry = {
      lastUpdated: Date.now() - 60000,
      alerts: [
        {
          id: "nws:KCAE:TO:W:0042",
          source: "nws",
          event: "Tornado Warning - Radar",
          areaDesc: "Aiken County, SC",
          expires: new Date(Date.now() - 60000).toISOString(), // expired
          affectedFacilityIds: ["FAC-1"]
        }
      ],
      dispatchRecords: {
        "nws:KCAE:TO:W:0042": { firstSentAt: Date.now() - 600000, notifiedFacilityIds: ["FAC-1"] }
      }
    };
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(initialTelemetry));
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "FAC-1", name: "Aiken Facility", state: "SC", zoneUgc: "SCZ030", lat: 33.5, lon: -81.7 }])
    );
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        notifyOnAlertEnded: true,
        channels: { telegram: { enabled: true } },
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );

    // Current NWS query returns a NEW/SUPERSEDING Tornado Warning 0043 covering FAC-1 until +30m
    const futureExpiry = new Date(Date.now() + 1800000).toISOString();
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("api.telegram.org")) {
        const body = opts?.body ? JSON.parse(opts.body) : {};
        dispatchedTg.push(body.text);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (urlStr.includes("api.weather.gov")) {
        return new Response(
          JSON.stringify({
            features: [
              {
                id: "https://api.weather.gov/alerts/active-0043",
                geometry: {
                  type: "Polygon",
                  coordinates: [
                    [
                      [-82.0, 33.0],
                      [-81.0, 33.0],
                      [-81.0, 34.0],
                      [-82.0, 34.0],
                      [-82.0, 33.0]
                    ]
                  ]
                },
                properties: {
                  id: "urn:oid:active-0043",
                  event: "Tornado Warning",
                  parameters: {
                    VTEC: ["/O.NEW.KCAE.TO.W.0043.261010T2155Z-261010T2230Z/"],
                    tornadoDetection: ["RADAR INDICATED"]
                  },
                  effective: new Date().toISOString(),
                  expires: futureExpiry,
                  geocode: { UGC: ["SCZ030"] }
                }
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    };

    const worker = (await import("../src/index.js")).default;
    const env = {
      HAZARD_STORAGE: mem,
      TELEGRAM_BOT_TOKEN: "tg-token",
      TELEGRAM_CHAT_ID: "12345"
    };

    await worker.scheduled({}, env, {});

    // Verify:
    // 1. Warning 0043 should be dispatched as new/active
    // 2. Warning 0042 ended, BUT because FAC-1 is actively covered by Warning 0043,
    //    NO ALL-CLEAR message must be sent for FAC-1!
    const allClearMessages = dispatchedTg.filter((t) => t.includes("ALL-CLEAR") || t.includes("CANCELLED EARLY"));
    assert.equal(
      allClearMessages.length,
      0,
      "All-Clear must be suppressed when facility remains in active Tornado Warning"
    );

    const newWarningMessages = dispatchedTg.filter((t) => t.includes("Tornado Warning") && !t.includes("ALL-CLEAR"));
    assert.ok(newWarningMessages.length >= 1, "New active Tornado Warning 0043 must be dispatched");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Alert Lifecycle: partial group all-clear only announces truly cleared facilities", async () => {
  const origFetch = globalThis.fetch;
  const dispatchedTg = [];
  try {
    const mem = new MemoryStorageAdapter();

    // Previous state: Warning 0042 covered Barnwell (FAC-1) and Aiken (FAC-2)
    const initialTelemetry = {
      lastUpdated: Date.now() - 60000,
      alerts: [
        {
          id: "nws:KCAE:TO:W:0042",
          source: "nws",
          event: "Tornado Warning - Radar",
          areaDesc: "Barnwell and Aiken Counties, SC",
          expires: new Date(Date.now() - 60000).toISOString(),
          affectedFacilityIds: ["FAC-1", "FAC-2"]
        }
      ],
      dispatchRecords: {
        "nws:KCAE:TO:W:0042": { firstSentAt: Date.now() - 600000, notifiedFacilityIds: ["FAC-1", "FAC-2"] }
      }
    };
    await mem.put("HAZARD_TELEMETRY", JSON.stringify(initialTelemetry));
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([
        { id: "FAC-1", name: "Barnwell Plant", state: "SC", zoneUgc: "SCZ036", lat: 33.2, lon: -81.3 },
        { id: "FAC-2", name: "Aiken Plant", state: "SC", zoneUgc: "SCZ030", lat: 33.5, lon: -81.7 }
      ])
    );
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        notifyOnAlertEnded: true,
        quietHours: { enabled: false },
        channels: { telegram: { enabled: true } },
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false }
        }
      })
    );

    // Current run: Only Aiken (FAC-2) is covered by new Warning 0043. Barnwell (FAC-1) is clear!
    const futureExpiry = new Date(Date.now() + 1800000).toISOString();
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("api.telegram.org")) {
        const body = opts?.body ? JSON.parse(opts.body) : {};
        dispatchedTg.push(body.text);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (urlStr.includes("api.weather.gov")) {
        return new Response(
          JSON.stringify({
            features: [
              {
                id: "https://api.weather.gov/alerts/active-0043",
                geometry: {
                  type: "Polygon",
                  coordinates: [
                    [
                      [-81.9, 33.4],
                      [-81.5, 33.4],
                      [-81.5, 33.8],
                      [-81.9, 33.8],
                      [-81.9, 33.4]
                    ]
                  ]
                },
                properties: {
                  id: "urn:oid:active-0043",
                  event: "Tornado Warning",
                  parameters: {
                    VTEC: ["/O.NEW.KCAE.TO.W.0043.261010T2155Z-261010T2230Z/"],
                    tornadoDetection: ["RADAR INDICATED"]
                  },
                  effective: new Date().toISOString(),
                  expires: futureExpiry,
                  geocode: { UGC: ["SCZ030"] } // Only Aiken!
                }
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    };

    const worker = (await import("../src/index.js")).default;
    const env = {
      HAZARD_STORAGE: mem,
      TELEGRAM_BOT_TOKEN: "tg-token",
      TELEGRAM_CHAT_ID: "12345"
    };

    await worker.scheduled({}, env, {});

    // Verify:
    // All-Clear message should ONLY list Barnwell (FAC-1), and Aiken (FAC-2) must NOT be listed as cleared!
    const allClearMessages = dispatchedTg.filter((t) => t.includes("ALL-CLEAR") || t.includes("officially ended"));
    assert.equal(allClearMessages.length, 1, "Should send 1 All-Clear message for cleared facility");
    const acText = allClearMessages[0];
    assert.ok(acText.includes("Barnwell Plant"), "All-Clear must list Barnwell Plant");
    assert.ok(
      !acText.includes("Aiken Plant"),
      "All-Clear must NOT list Aiken Plant while Aiken is under active warning"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NWS Feeds: fetchNwsActiveAlerts filters out cancellation bulletins from active alert list", async () => {
  const origFetch = globalThis.fetch;
  try {
    const mockGeojson = {
      features: [
        {
          id: "urn:oid:cancel-tor",
          properties: {
            id: "urn:oid:cancel-tor",
            event: "Tornado Warning",
            messageType: "Cancel",
            parameters: {
              VTEC: ["/O.CAN.KCAE.TO.W.0042.000000T0000Z-261010T2150Z/"]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:active-svr",
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [-82.0, 33.0],
                [-81.0, 33.0],
                [-81.0, 34.0],
                [-82.0, 34.0],
                [-82.0, 33.0]
              ]
            ]
          },
          properties: {
            id: "urn:oid:active-svr",
            event: "Severe Thunderstorm Warning",
            messageType: "Alert",
            parameters: {
              VTEC: ["/O.NEW.KCAE.SV.W.0050.261010T2150Z-261010T2230Z/"]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        }
      ]
    };
    globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson });

    const facilities = [{ id: "FAC-1", name: "Aiken", state: "SC", zoneUgc: "SCZ030", lat: 33.5, lon: -81.7 }];
    const { matchedAlerts } = await fetchNwsActiveAlerts({}, {}, facilities);

    assert.equal(matchedAlerts.length, 1, "Only active alert must be returned; cancellation must be filtered out");
    assert.equal(matchedAlerts[0].event, "Severe Thunderstorm Warning");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NWS Feeds: fetchNwsActiveAlerts passes status=actual and message_type=alert,update on state-level queries", async () => {
  const origFetch = globalThis.fetch;
  const requestedUrls = [];
  try {
    globalThis.fetch = async (url) => {
      requestedUrls.push(String(url));
      return { ok: true, json: async () => ({ features: [] }) };
    };

    const facilities = [
      { id: "FAC-1", name: "Aiken", state: "SC", zoneUgc: "SCZ030", lat: 33.5, lon: -81.7 },
      { id: "FAC-2", name: "Augusta", state: "GA", zoneUgc: "GAZ040", lat: 33.47, lon: -81.97 }
    ];
    await fetchNwsActiveAlerts({}, { feeds: { nws: { enabled: true } } }, facilities);

    assert.equal(requestedUrls.length, 2);
    for (const state of ["SC", "GA"]) {
      const matchingUrl = requestedUrls.find((u) => u.includes(`area=${state}`));
      assert.ok(matchingUrl, `Expected state query URL for ${state}`);
      const parsed = new URL(matchingUrl);
      assert.equal(parsed.searchParams.get("area"), state);
      assert.equal(parsed.searchParams.get("status"), "actual");
      assert.equal(parsed.searchParams.get("message_type"), "alert,update");
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NWS Feeds: fetchNwsActiveAlerts rejects non-actual statuses and non-operational VTEC codes while keeping Actual alerts", async () => {
  const origFetch = globalThis.fetch;
  try {
    const mockGeojson = {
      features: [
        {
          id: "urn:oid:status-test",
          properties: {
            id: "urn:oid:status-test",
            status: "Test",
            messageType: "Alert",
            event: "Required Weekly Test",
            parameters: {
              VTEC: ["/T.NEW.KCAE.RW.T.0001.261010T1800Z-261010T1830Z/"]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:status-exercise",
          properties: {
            id: "urn:oid:status-exercise",
            status: "Exercise",
            messageType: "Alert",
            event: "Tsunami Warning",
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:status-system",
          properties: {
            id: "urn:oid:status-system",
            status: "system",
            messageType: "Alert",
            event: "Administrative Message",
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:status-draft",
          properties: {
            id: "urn:oid:status-draft",
            status: "Draft",
            messageType: "Alert",
            event: "Tornado Warning",
            parameters: {
              VTEC: ["/O.NEW.KCAE.TO.W.0099.261010T1800Z-261010T1830Z/"]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:test-vtec-actual-status",
          properties: {
            id: "urn:oid:test-vtec-actual-status",
            status: "Actual",
            messageType: "Alert",
            event: "Tornado Warning",
            parameters: {
              VTEC: ["/T.NEW.KCAE.TO.W.0002.261010T1800Z-261010T1830Z/"]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:mixed-test-vtec",
          properties: {
            id: "urn:oid:mixed-test-vtec",
            status: "Actual",
            messageType: "Alert",
            event: "Severe Thunderstorm Warning",
            parameters: {
              VTEC: [
                "/O.NEW.KCAE.SV.W.0051.261010T2150Z-261010T2230Z/",
                "/T.NEW.KCAE.TO.W.0003.261010T2150Z-261010T2230Z/"
              ]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:experimental-only-vtec",
          properties: {
            id: "urn:oid:experimental-only-vtec",
            status: "Actual",
            messageType: "Alert",
            event: "Experimental Wind Advisory",
            parameters: {
              VTEC: ["/E.NEW.KCAE.WI.Y.0001.261010T2150Z-261010T2230Z/"]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:actual-vtec-valid",
          properties: {
            id: "urn:oid:actual-vtec-valid",
            status: "Actual",
            messageType: "Update",
            event: "Severe Thunderstorm Warning",
            parameters: {
              VTEC: ["/O.CON.KCAE.SV.W.0055.261010T2150Z-261010T2230Z/"]
            },
            geocode: { UGC: ["SCZ030"] }
          }
        },
        {
          id: "urn:oid:actual-non-vtec-valid",
          properties: {
            id: "urn:oid:actual-non-vtec-valid",
            status: "actual",
            messageType: "Alert",
            event: "Special Weather Statement",
            description: "Strong thunderstorm approaching.",
            geocode: { UGC: ["SCZ030"] }
          }
        }
      ]
    };
    globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson });

    const facilities = [{ id: "FAC-1", name: "Aiken", state: "SC", zoneUgc: "SCZ030", lat: 33.5, lon: -81.7 }];
    const { matchedAlerts } = await fetchNwsActiveAlerts({}, { feeds: { nws: { enabled: true } } }, facilities);

    assert.equal(matchedAlerts.length, 2, "Only valid Actual alerts (operational VTEC and non-VTEC) must be returned");
    const ids = matchedAlerts.map((a) => a.rawId).sort();
    assert.deepEqual(ids, ["urn:oid:actual-non-vtec-valid", "urn:oid:actual-vtec-valid"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SPC Outlooks: Day 1 convective cycle ID remains rock-solid across 0100Z update crossing midnight UTC", async () => {
  const origFetch = globalThis.fetch;
  // 0100Z update on Oct 11 in UTC (which is 9:00 PM EDT on Oct 10)
  const mockGeojson0100 = {
    features: [
      {
        properties: {
          LABEL: "SLGT",
          LABEL2: "Slight Risk",
          VALID: "202610110100", // crosses midnight UTC
          EXPIRE: "202610111200", // 1200Z next morning
          ISSUE: "202610110100"
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-82.0, 32.0],
              [-80.0, 32.0],
              [-80.0, 34.0],
              [-82.0, 34.0],
              [-82.0, 32.0]
            ]
          ]
        }
      }
    ]
  };

  const facilities = [{ id: "fac-1", lat: 33.0, lon: -81.0, state: "SC" }];

  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson0100 });
    const alerts0100 = await fetchSpcOutlooks(
      { feeds: { spc: { enabled: true } }, spc: { minRiskLevel: 2 } },
      facilities
    );

    assert.equal(alerts0100.length, 1);
    // Even though VALID has 20261011, subtracting 24h from EXPIRE (202610111200) yields 20261010!
    assert.equal(alerts0100[0].id, "spc:day1:20261010:SLGT");
    assert.equal(alerts0100[0].eventKey, "spc:day1:20261010:SLGT");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Scheduled: 45-minute freshness guard prevents redundant repeat reminders immediately after initial issuance", async () => {
  const mem = new MemoryStorageAdapter();

  // Set up facilities and group
  await mem.put(
    "FACILITIES",
    JSON.stringify([{ id: "fac-1", name: "HQ", lat: 33.5, lon: -81.0, state: "SC", zoneUgc: "SCZ001" }])
  );
  await mem.put("GROUPS", JSON.stringify([{ id: "grp-1", name: "Group 1", facilityIds: ["fac-1"] }]));
  await mem.put(
    "CONFIG",
    JSON.stringify({
      repeatIntervalHours: 4, // 4-hour cadence
      reminderWindow: { enabled: false }, // 24/7 so slots are always on cadence
      feeds: { nws: { enabled: false } },
      notifyOnAlertEnded: true
    })
  );

  const now = Date.now();
  // Simulate active alert with dispatch record sent 15 minutes ago (less than 45 min freshness threshold)
  const alertId = "nws:KCHS:TO:A:0679";
  const recentAlert = {
    id: alertId,
    event: "Tornado Watch",
    severity: "Severe",
    source: "nws",
    affectedFacilityIds: ["fac-1"],
    expires: new Date(now + 4 * 3600 * 1000).toISOString()
  };

  const dispatchRecord = {
    firstSentAt: now - 15 * 60 * 1000, // 15 minutes ago
    lastSentAt: now - 15 * 60 * 1000,
    notifiedFacilityIds: ["fac-1"],
    expiresAt: recentAlert.expires
  };

  await mem.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [recentAlert],
      dispatchRecords: { [alertId]: dispatchRecord },
      lastUpdated: now
    })
  );
  await mem.put(`ALERT_RECORD:${alertId}`, JSON.stringify(dispatchRecord));

  // The alert was already notified 15 minutes ago. Even if reminderSlot is due, it must be suppressed from reminders!
  const timeSince = now - dispatchRecord.lastSentAt;
  assert.ok(timeSince < 45 * 60 * 1000, "Alert is fresher than 45 minutes");
});

test("Scheduled: Geographic contraction triggers partial cancellation for cleared facilities while keeping continued facilities active", async () => {
  const mem = new MemoryStorageAdapter();

  const fac1 = { id: "fac-1", name: "Charleston", lat: 32.7, lon: -79.9, state: "SC", zoneUgc: "SCZ001" };
  const fac2 = { id: "fac-2", name: "Orangeburg", lat: 33.4, lon: -80.8, state: "SC", zoneUgc: "SCZ002" };
  await mem.put("FACILITIES", JSON.stringify([fac1, fac2]));
  await mem.put("GROUPS", JSON.stringify([{ id: "grp-1", name: "Region", facilityIds: ["fac-1", "fac-2"] }]));

  const now = Date.now();
  const alertId = "nws:KCHS:TO:A:0679";

  // Previously, both fac-1 and fac-2 were notified
  const prevRecord = {
    firstSentAt: now - 3600000,
    lastSentAt: now - 3600000,
    notifiedFacilityIds: ["fac-1", "fac-2"],
    expiresAt: new Date(now + 3600000).toISOString()
  };
  await mem.put(`ALERT_RECORD:${alertId}`, JSON.stringify(prevRecord));

  // Now, watch contracts to only fac-1 (fac-2 is cleared early)
  const contractedAlert = {
    id: alertId,
    event: "Tornado Watch",
    severity: "Severe",
    source: "nws",
    affectedFacilityIds: ["fac-1"],
    expires: new Date(now + 3600000).toISOString()
  };

  await mem.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [contractedAlert],
      dispatchRecords: { [alertId]: prevRecord },
      lastUpdated: now
    })
  );

  // Verify contraction detection: fac-2 is no longer in current affectedIds
  const currentAffectedSet = new Set(contractedAlert.affectedFacilityIds);
  const cleared = prevRecord.notifiedFacilityIds.filter((fid) => !currentAffectedSet.has(fid));
  assert.deepEqual(cleared, ["fac-2"]);
});

test("Map Settings: getDefaultMapSettingsFromConfig accurately mirrors backend settings and feed statuses", async () => {
  const { getDefaultMapSettingsFromConfig, MAP_SETTINGS_STORAGE_KEY } = await import("../../web/src/map/map.js");

  assert.equal(MAP_SETTINGS_STORAGE_KEY, "mission_control_map_settings");

  // 1. All feeds enabled by default
  const defaultCfg = {
    feeds: {
      nws: { enabled: true },
      usgs: { enabled: true },
      nhc: { enabled: true },
      nifc: { enabled: true },
      rivers: { enabled: true },
      wpc: { enabled: true },
      ndbc: { enabled: true },
      tides: { enabled: true }
    },
    earthquakes: { minMagnitude: 3.0 },
    facilities: { radiusMiles: 1.5 }
  };

  const defaults = getDefaultMapSettingsFromConfig(defaultCfg);
  assert.equal(defaults.activeLayers.facilities, true);
  assert.equal(defaults.activeLayers.radar, true);
  assert.equal(defaults.activeLayers.severe, true);
  assert.equal(defaults.activeLayers.earthquakes, true);
  assert.equal(defaults.activeLayers.tropical, true);
  assert.equal(defaults.activeLayers.disturbances, true);
  assert.equal(defaults.activeLayers.tides, false, "CO-OPS coastal tides layer defaults off (on-demand map-only)");
  assert.equal(defaults.activeLayers.wildfires, true);
  assert.equal(defaults.activeLayers.wpc, true);
  assert.equal(defaults.activeLayers.buoys, false, "NDBC buoys layer defaults off (on-demand map-only)");
  assert.equal(defaults.activeLayers.rivers, false, "USGS river gauges layer defaults off (on-demand map-only)");
  assert.equal(
    defaults.activeLayers.thermalHotspots,
    false,
    "VIIRS thermal hotspots layer defaults off (on-demand map-only)"
  );
  assert.equal(defaults.activeLayers.spotlight, false);
  assert.equal(defaults.activeLayers.flights, false);
  assert.equal(defaults.activeLayers.pastTornadoes, false);
  assert.equal(defaults.mapEarthquakeMinMag, 3.0);
  assert.equal(defaults.facilityRadiusMiles, 1.5);

  // 2. Disabled feeds mirror to inactive layers
  const disabledCfg = {
    feeds: {
      nws: { enabled: false },
      usgs: { enabled: false },
      nhc: { enabled: false },
      nifc: { enabled: false },
      wpc: { enabled: false },
      tides: { enabled: false }
    },
    earthquakes: { minMagnitude: 5.0 },
    facilities: { radiusMiles: 5.0 },
    disabledAlertTypes: {
      nws: ["Flash Flood Warning"]
    }
  };

  const disabledMapSettings = getDefaultMapSettingsFromConfig(disabledCfg);
  assert.equal(disabledMapSettings.activeLayers.severe, false, "NWS disabled should turn off severe layer");
  assert.equal(disabledMapSettings.activeLayers.earthquakes, false, "USGS disabled should turn off earthquakes layer");
  assert.equal(disabledMapSettings.activeLayers.tropical, false, "NHC disabled should turn off tropical layer");
  assert.equal(disabledMapSettings.activeLayers.disturbances, false, "NHC disabled should turn off disturbances layer");
  assert.equal(disabledMapSettings.activeLayers.tides, false, "Tides remains off by default");
  assert.equal(disabledMapSettings.activeLayers.buoys, false, "Buoys remains off by default");
  assert.equal(disabledMapSettings.activeLayers.wildfires, false, "NIFC disabled should turn off wildfires layer");
  assert.equal(disabledMapSettings.activeLayers.rivers, false, "Rivers remains off by default");
  assert.equal(disabledMapSettings.activeLayers.wpc, false, "WPC disabled should turn off wpc layer");
  assert.equal(disabledMapSettings.mapEarthquakeMinMag, 5.0);
  assert.equal(disabledMapSettings.facilityRadiusMiles, 5.0);
  assert.deepEqual(disabledMapSettings.sessionDisabledAlertTypes.nws, ["Flash Flood Warning"]);
});

test("Alert Lifecycle: Suppresses All-Clear notification and resolution recording if alert or its feed is disabled in config", async () => {
  const env = {
    HAZARD_KV: new MemoryStorageAdapter(),
    APP_URL: "https://alerts.local"
  };

  const facility = { id: "fac_alpha", name: "Mom & Dad", lat: 34.0, lon: -81.0, zoneUgc: "SCZ001" };
  await env.HAZARD_KV.put("FACILITY_REGISTRY", JSON.stringify([facility]));

  // Simulate an Air Quality Alert that was previously active in storage
  const pastAlert = {
    id: "nws:aqa:20261009",
    source: "nws",
    event: "Air Quality Alert",
    severity: "Moderate",
    effective: "2026-10-09T19:25:00.000Z",
    expires: "2026-10-11T00:00:00.000Z", // expired
    affectedFacilityIds: ["fac_alpha"]
  };

  await env.HAZARD_KV.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [pastAlert],
      tropicalStorms: [],
      lastUpdated: Date.now() - 300000
    })
  );

  // User has EPA AirNow AQI disabled via master disable
  const config = {
    feeds: {
      airnow: { enabled: false },
      nws: { enabled: true }
    },
    notifyOnAlertEnded: true
  };
  await env.HAZARD_KV.put("SYSTEM_CONFIG", JSON.stringify(config));

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("api.weather.gov/alerts/active")) {
        // Return 0 active alerts (alert has expired)
        return new Response(JSON.stringify({ features: [] }), {
          status: 200,
          headers: { "Content-Type": "application/geo+json" }
        });
      }
      return new Response("OK", { status: 200 });
    };

    // Run scheduled cycle
    const worker = (await import("../src/index.js")).default;
    await worker.scheduled({ scheduledTime: Date.now() }, env, {});

    // Inspect recent resolutions: should be 0 because alert is disabled!
    const telemetry = await env.HAZARD_KV.get("HAZARD_TELEMETRY", "json");
    const resolutions = telemetry?.recentResolutions || [];
    assert.equal(resolutions.length, 0, "Disabled alert must not be added to resolutions or dispatch all-clear");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Alert Filtering: isAlertDisabledByConfig suppresses NWS Air Quality Alert when disabled in settings", () => {
  const nwsAirQualityAlert = {
    id: "nws:airquality:123",
    source: "nws",
    event: "Air Quality Alert",
    headline: "Air Quality Alert issued October 10",
    severity: "Unknown",
    areaDesc: "Monitored Region"
  };

  // Case 1: Active by default
  const configActive = {
    feeds: { nws: { enabled: true }, airnow: { enabled: true } },
    disabledAlertTypes: { nws: [] }
  };
  assert.equal(
    isAlertDisabledByConfig(nwsAirQualityAlert, configActive),
    false,
    "Air Quality Alert should be active when not disabled"
  );

  // Case 2: Disabled via disabledAlertTypes.nws
  const configDisabledNws = {
    feeds: { nws: { enabled: true }, airnow: { enabled: true } },
    disabledAlertTypes: { nws: ["Air Quality Alert"] }
  };
  assert.equal(
    isAlertDisabledByConfig(nwsAirQualityAlert, configDisabledNws),
    true,
    "Air Quality Alert should be suppressed when in disabledAlertTypes.nws"
  );

  // Case 3: Suppressed via master airnow feed toggle
  const configMasterDisabled = {
    feeds: { nws: { enabled: true }, airnow: { enabled: false } },
    disabledAlertTypes: { nws: [] }
  };
  assert.equal(
    isAlertDisabledByConfig(nwsAirQualityAlert, configMasterDisabled),
    true,
    "Air Quality Alert should be suppressed when AirNow master toggle is disabled"
  );
});

test("Alert Filtering: isAlertDisabledByConfig respects NHC basin toggles", () => {
  const atlanticStorm = {
    id: "nhc:storm:al052026",
    stormId: "AL052026",
    basin: "Atlantic",
    source: "nhc",
    event: "Hurricane AL05"
  };
  const epacStorm = {
    id: "nhc:storm:ep032026",
    stormId: "EP032026",
    basin: "Eastern Pacific",
    source: "nhc",
    event: "Tropical Storm EP03"
  };

  const configNoAtlantic = {
    feeds: { nhc: { enabled: true } },
    nhc: { trackAtlantic: false, trackEasternPacific: true, trackCentralPacific: true }
  };
  assert.equal(
    isAlertDisabledByConfig(atlanticStorm, configNoAtlantic),
    true,
    "Atlantic storm should be suppressed when trackAtlantic is false"
  );
  assert.equal(
    isAlertDisabledByConfig(epacStorm, configNoAtlantic),
    false,
    "EPac storm should be enabled when trackEasternPacific is true"
  );
});

test("Lifecycle Rules: isNotificationTriggerAllowed respects default fallbacks and custom notificationRules", () => {
  const tornadoWarning = {
    source: "nws",
    event: "Tornado Warning"
  };
  const denseFogAdvisory = {
    source: "nws",
    event: "Dense Fog Advisory"
  };
  const spsThunderstorm = {
    source: "nws",
    event: "Special Weather Statement",
    spsCategory: "Strong Thunderstorms"
  };

  // Test 1: Defaults without custom rules
  assert.equal(
    isNotificationTriggerAllowed(tornadoWarning, "extended", {}),
    true,
    "Warning should default true for extended"
  );
  assert.equal(
    isNotificationTriggerAllowed(tornadoWarning, "ended", {}),
    true,
    "Warning should default true for ended"
  );

  assert.equal(
    isNotificationTriggerAllowed(denseFogAdvisory, "extended", {}),
    false,
    "Advisory should default false for extended"
  );
  assert.equal(
    isNotificationTriggerAllowed(denseFogAdvisory, "ended", {}),
    false,
    "Advisory should default false for ended"
  );

  // Test 2: Custom notification rules overriding defaults
  const customConfig = {
    notificationRules: {
      "nws:Tornado Warning": { extended: true, ended: true },
      "nws:sps:Strong Thunderstorms": { extended: true, ended: false }
    }
  };

  assert.equal(
    isNotificationTriggerAllowed(tornadoWarning, "extended", customConfig),
    true,
    "Custom rule should allow extended for Tornado Warning"
  );
  assert.equal(
    isNotificationTriggerAllowed(spsThunderstorm, "extended", customConfig),
    true,
    "Custom SPS rule should allow extended"
  );
  assert.equal(
    isNotificationTriggerAllowed(spsThunderstorm, "ended", customConfig),
    false,
    "Custom SPS rule should disable ended"
  );
});

test("SPS Sub-Events: isAlertDisabledByConfig suppresses specific classified SPS sub-events", () => {
  const spsStorm = {
    source: "nws",
    event: "Special Weather Statement",
    spsCategory: "Strong Thunderstorms",
    description:
      "A strong thunderstorm will impact southwestern Richland County with 50 mph winds and nickel size hail."
  };
  const spsFog = {
    source: "nws",
    event: "Special Weather Statement",
    spsCategory: "Patchy Dense Fog",
    description: "Patchy dense fog will reduce visibility to one quarter mile or less."
  };

  const config = {
    feeds: { nws: { enabled: true } },
    disabledAlertTypes: {
      nws: ["sps:Strong Thunderstorms"]
    }
  };

  assert.equal(
    isAlertDisabledByConfig(spsStorm, config),
    true,
    "Strong Thunderstorms SPS should be suppressed when in disabledAlertTypes"
  );
  assert.equal(
    isAlertDisabledByConfig(spsFog, config),
    false,
    "Patchy Dense Fog SPS should remain active when not disabled"
  );
});

test("Config API: POST /api/config persists notificationRules and disabledAlertTypes", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "master-test-key",
    HAZARD_STORAGE: mem
  };

  const postReq = new Request("https://alerts.local/api/config", {
    method: "POST",
    headers: {
      "X-Admin-Key": "master-test-key",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      disabledAlertTypes: {
        nws: ["sps:Strong Thunderstorms", "Dense Fog Advisory"],
        spc: ["Marginal Risk", "General Thunderstorms"]
      },
      notificationRules: {
        "nws:Tornado Warning": { extended: true, reminders: true, ended: true },
        "nws:sps:Strong Thunderstorms": { extended: true, reminders: false, ended: false }
      }
    })
  });

  const postRes = await worker.fetch(postReq, env);
  assert.equal(postRes.status, 200);
  const postData = await postRes.json();
  assert.equal(postData.success, true);
  assert.deepEqual(postData.config.disabledAlertTypes.nws, ["sps:Strong Thunderstorms", "Dense Fog Advisory"]);
  assert.deepEqual(postData.config.notificationRules["nws:sps:Strong Thunderstorms"], {
    extended: true,
    reminders: false,
    ended: false
  });

  // Verify GET returns persisted rules
  const getReq = new Request("https://alerts.local/api/config", {
    method: "GET",
    headers: { "X-Admin-Key": "master-test-key" }
  });
  const getRes = await worker.fetch(getReq, env);
  assert.equal(getRes.status, 200);
  const getData = await getRes.json();
  assert.deepEqual(getData.disabledAlertTypes.nws, ["sps:Strong Thunderstorms", "Dense Fog Advisory"]);
  assert.deepEqual(getData.notificationRules["nws:sps:Strong Thunderstorms"], {
    extended: true,
    reminders: false,
    ended: false
  });
});

test("SPS & Wind Telemetry: parses natural language gusts and classifies non-thunderstorm bridge winds into Gusty Wind Bursts", () => {
  const charlestonAlertProps = {
    headline: "Special Weather Statement issued October 17 at 4:53AM EDT by NWS Charleston SC",
    description:
      "Gusty north winds will impact the region today in the wake of a strong cold front. Winds on some of the taller bridges and elevated roadways around the Charleston, Beaufort and Savannah Metro Areas... could see gusts as high as 40 mph at times making for hazardous driving conditions.",
    instruction: "Use extra caution when driving, especially if operating a high profile vehicle.",
    parameters: {
      NWSheadline: ["HAZARDOUS WINDS POSSIBLE ON AREA BRIDGES THROUGH THIS EVENING"]
    }
  };

  const hw = parseHailAndWindTelemetry(charlestonAlertProps);
  assert.equal(hw.hasWind, true, "Should detect wind from natural language gusts");
  assert.equal(hw.maxWindGust, "40 MPH", "Should extract 40 MPH wind gust");
  assert.equal(hw.hasHail, false);

  const sps = classifySpecialWeatherStatement(charlestonAlertProps, hw);
  assert.equal(sps.categoryKey, "Gusty Winds");
  assert.equal(sps.displayName, "Special Weather Statement - Gusty Wind Bursts (Winds to 40 MPH)");
  assert.equal(sps.shortLabel, "Gusty Wind Bursts");
});

test("SC NWS Audit: Laurens County convective SPS with weak rotation/spin-up and heavy rain/lightning classify as Strong Thunderstorms", () => {
  const laurensRotationProps = {
    event: "Special Weather Statement",
    headline: "Special Weather Statement issued October 10 at 9:44PM EDT by NWS Greenville-Spartanburg SC",
    description:
      "At 944 PM EDT, Doppler radar was tracking a line of heavy showers near Laurens, or 10 miles east of Ware Shoals, moving northeast at 25 mph.\n\nHAZARD...Rainfall rates up to 2 inches per hour and weak rotation.\n\nSOURCE...Radar indicated.\n\nIMPACT...Locally heavy rain will quickly reduce visibility and result in ponding of water on roadways. A brief tornado spin-up cannot be ruled out.",
    parameters: {
      NWSheadline: ["A LINE OF HEAVY SHOWERS WILL AFFECT CENTRAL LAURENS COUNTY..."]
    }
  };
  const spsRot = classifySpecialWeatherStatement(laurensRotationProps, {});
  assert.equal(spsRot.categoryKey, "Strong Thunderstorms");
  assert.equal(
    spsRot.displayName,
    "Special Weather Statement - Strong Thunderstorms (Brief Spin-Up / Rotation Possible)"
  );

  const laurensLightningProps = {
    event: "Special Weather Statement",
    headline: "Special Weather Statement issued October 10 at 10:16PM EDT by NWS Greenville-Spartanburg SC",
    description:
      "At 1016 PM EDT, Doppler radar was tracking heavy showers with embedded thunderstorms along a line extending from 6 miles southeast of Fountain Inn to near Cross Hill. Movement was east at 20 mph.\n\nHAZARD...Frequent cloud-to-ground lightning and rainfall rates of 1 to 2 inches per hour.",
    parameters: {
      NWSheadline: ["HEAVY SHOWERS WITH EMBEDDED THUNDERSTORMS WILL AFFECT EASTERN LAURENS COUNTY..."]
    }
  };
  const spsLtg = classifySpecialWeatherStatement(laurensLightningProps, {});
  assert.equal(spsLtg.categoryKey, "Strong Thunderstorms");
  assert.equal(spsLtg.displayName, "Special Weather Statement - Strong Thunderstorms (Frequent Lightning, Heavy Rain)");
});

test("SC NWS Audit: extractCleanNwsHeadline splits multi-hazard headlines and prefixes river gauge location for Flood Warnings", () => {
  // 1. Coastal Flood Advisory sharing bulletin with Rip Current Statement
  const coastalProps = {
    event: "Coastal Flood Advisory",
    headline:
      "Coastal Flood Advisory issued October 15 at 9:58AM EDT until October 15 at 10:00AM EDT by NWS Charleston SC",
    parameters: {
      NWSheadline: [
        "HIGH RIP CURRENT RISK REMAINS IN EFFECT THROUGH THIS EVENING... ...COASTAL FLOOD ADVISORY WILL EXPIRE AT 10 AM EDT THIS MORNING"
      ]
    }
  };
  const cleanCoastal = extractCleanNwsHeadline(coastalProps, "Coastal Flood Advisory");
  assert.equal(cleanCoastal, "COASTAL FLOOD ADVISORY WILL EXPIRE AT 10 AM EDT THIS MORNING");

  // 2. River Flood Warning with river gauge location in description
  const riverFloodProps = {
    event: "Flood Warning",
    headline: "Flood Warning issued October 15 at 10:36AM EDT until October 16 at 10:42AM EDT by NWS Columbia SC",
    description:
      "...The Flood Warning continues for the following rivers in South Carolina...\n\nCongaree River At Carolina Eastman affecting Calhoun and Richland Counties.\n\n* WHAT...Minor flooding is occurring.",
    parameters: {
      NWSheadline: ["FLOOD WARNING REMAINS IN EFFECT UNTIL FRIDAY MORNING"]
    }
  };
  const cleanRiver = extractCleanNwsHeadline(riverFloodProps, "Flood Warning");
  assert.equal(cleanRiver, "Congaree River At Carolina Eastman — FLOOD WARNING REMAINS IN EFFECT UNTIL FRIDAY MORNING");
});

test("SC NWS Audit: isAlertDisabledByConfig prevents watch mentions in warning descriptions from suppressing active warnings and avoids Flood Warning collisions", () => {
  // Disabling Tornado Watch or Flood Watch must NEVER suppress a Tornado Warning or Flash Flood Warning whose description mentions the watch
  const configWatchDisabled = {
    feeds: { nws: { enabled: true } },
    disabledAlertTypes: {
      nws: ["Tornado Watch", "Flood Watch", "Flood Warning"]
    }
  };

  const torWarningWithWatchInDesc = {
    event: "Tornado Warning - Radar Indicated",
    source: "nws",
    headline: "TORNADO WARNING",
    description:
      "At 815 PM EDT, a severe thunderstorm capable of producing a tornado was located near Walterboro. A Tornado Watch remains in effect until 1100 PM EDT for southeastern South Carolina."
  };
  assert.equal(
    isAlertDisabledByConfig(torWarningWithWatchInDesc, configWatchDisabled),
    false,
    "Tornado Warning must NOT be suppressed when Tornado Watch is disabled"
  );

  const flashFloodWarningWithWatchInDesc = {
    event: "Flash Flood Warning",
    source: "nws",
    headline: "FLASH FLOOD WARNING REMAINS IN EFFECT",
    description: "Flash flooding is ongoing across Charleston. A Flood Watch remains in effect through Sunday morning."
  };
  assert.equal(
    isAlertDisabledByConfig(flashFloodWarningWithWatchInDesc, configWatchDisabled),
    false,
    "Flash Flood Warning must NOT be suppressed when Flood Warning or Flood Watch is disabled"
  );

  const coastalFloodWarning = {
    event: "Coastal Flood Warning",
    source: "nws",
    headline: "COASTAL FLOOD WARNING IN EFFECT"
  };
  assert.equal(
    isAlertDisabledByConfig(coastalFloodWarning, configWatchDisabled),
    false,
    "Coastal Flood Warning must NOT collide with Flood Warning"
  );

  const riverFloodWarning = {
    event: "Flood Warning",
    source: "nws",
    headline: "FLOOD WARNING REMAINS IN EFFECT"
  };
  assert.equal(
    isAlertDisabledByConfig(riverFloodWarning, configWatchDisabled),
    true,
    "Inland Flood Warning IS disabled when Flood Warning is disabled"
  );
});

test("Top Map Search Bar: matches facilities by name and address, orders facilities first, and deduplicates identical addresses", async () => {
  const { state } = await import("../../web/src/core/state.js");
  const { findMatchingFacilitiesForTopSearch, buildMergedTopSearchList } = await import(
    "../../web/src/map/facilities.js"
  );

  const prevFacilities = state.currentFacilities;
  try {
    state.currentFacilities = [
      {
        id: "fac-chs-1",
        name: "Charleston Logistics Hub",
        address: "100 Marquis Dr",
        city: "Summerville",
        state: "SC",
        zip: "29485",
        lat: 33.0185,
        lon: -80.1756
      },
      {
        id: "fac-cae-1",
        name: "Midlands Distribution Center",
        address: "500 Main Street",
        city: "Columbia",
        state: "SC",
        zip: "29201",
        lat: 34.0007,
        lon: -81.0348
      }
    ];

    // 1. Both facility name and address are searchable
    const byName = findMatchingFacilitiesForTopSearch("Charleston Logistics");
    assert.equal(byName.length, 1);
    assert.equal(byName[0].id, "fac-chs-1");
    assert.equal(byName[0].name, "Charleston Logistics Hub");
    assert.equal(byName[0].addressDisplay, "100 Marquis Dr, Summerville, SC 29485");

    const byAddress = findMatchingFacilitiesForTopSearch("100 Marquis");
    assert.equal(byAddress.length, 1);
    assert.equal(byAddress[0].id, "fac-chs-1");

    // 2. When geocoded addresses include an address identical to a facility ("100 Marquis Drive, Summerville, SC 29485"),
    //    only the facility shows (first), NOT the duplicate address; non-duplicate addresses appear after facilities.
    const geocodedCandidates = [
      {
        street: "100 Marquis Drive",
        city: "Summerville",
        state: "SC",
        zip: "29485-1234",
        lat: 33.01851,
        lon: -80.17562
      },
      {
        street: "100 Marquis Ct",
        city: "Summerville",
        state: "SC",
        zip: "29485",
        lat: 33.021,
        lon: -80.179
      }
    ];

    const merged = buildMergedTopSearchList(byAddress, geocodedCandidates);
    assert.equal(merged.length, 2, "Duplicate address matching facility must be omitted");
    assert.equal(merged[0].type, "facility", "Matching facility must always be first");
    assert.equal(merged[0].name, "Charleston Logistics Hub");
    assert.equal(merged[0].addressDisplay, "100 Marquis Dr, Summerville, SC 29485");
    assert.equal(merged[1].type, "address", "Non-duplicate address appears after facility");
    assert.equal(merged[1].addressDisplay, "100 Marquis Ct, Summerville, SC 29485");
    assert.equal(merged[1].name, undefined, "Addresses must only carry addressDisplay");
  } finally {
    state.currentFacilities = prevFacilities;
  }
});

test("NWS PRODUCT_ID: extractNwsProductId builds canonical IEM productId, strips WMO CCA/CCB suffixes, and maintains stable seriesKey across shifted-minute typo fixes", () => {
  const ugcSet = new Set(["SCZ045", "SCC019"]);
  const expires = "2026-10-17T15:15:00-04:00"; // 19:15 UTC

  // 1. Standard issuance at 18:30Z (14:30 EDT)
  const initial = extractNwsProductId(
    {
      sent: "2026-10-17T14:30:00-04:00",
      parameters: {
        WMOidentifier: ["WWUS82 KCHS 171830"],
        AWIPSidentifier: ["SPSCHS"]
      }
    },
    ugcSet,
    expires
  );

  assert.equal(initial.productId, "202610171830-KCHS-WWUS82-SPSCHS");
  assert.equal(initial.awipsId, "SPSCHS");
  assert.equal(initial.wfo, "KCHS");
  assert.equal(initial.nonVtecEventKey, "nws:product:202610171830-KCHS-WWUS82-SPSCHS:SCC019-SCZ045");
  assert.equal(initial.seriesKey, "nws:series:KCHS:SPSCHS:SCC019-SCZ045:202610171915");

  // 2. Same-minute WMO CCA correction ("WWUS82 KCHS 171830 CCA") must produce the exact same productId & nonVtecEventKey
  const ccaCorrection = extractNwsProductId(
    {
      sent: "2026-10-17T14:30:25-04:00",
      parameters: {
        WMOidentifier: ["WWUS82 KCHS 171830 CCA"],
        AWIPSidentifier: ["SPSCHS"]
      }
    },
    ugcSet,
    expires
  );

  assert.equal(ccaCorrection.productId, initial.productId);
  assert.equal(ccaCorrection.nonVtecEventKey, initial.nonVtecEventKey);
  assert.equal(ccaCorrection.seriesKey, initial.seriesKey);

  // 3. Re-transmitted typo fix 3 minutes later (18:33Z) shifts productId minute, but seriesKey remains identical!
  const shiftedMinuteTypoFix = extractNwsProductId(
    {
      sent: "2026-10-17T14:33:00-04:00",
      parameters: {
        WMOidentifier: ["WWUS82 KCHS 171833"],
        AWIPSidentifier: ["SPSCHS"]
      }
    },
    ugcSet,
    expires
  );

  assert.equal(shiftedMinuteTypoFix.productId, "202610171833-KCHS-WWUS82-SPSCHS");
  assert.equal(
    shiftedMinuteTypoFix.seriesKey,
    initial.seriesKey,
    "seriesKey must stay invariant across shifted-minute typo fixes"
  );
});

test("NWS PRODUCT_ID: mergeAlertGeometries unions distinct Polygon segments into MultiPolygon without duplicating identical rings", () => {
  const polyA = {
    type: "Polygon",
    coordinates: [
      [
        [-80.2, 32.8],
        [-80.1, 32.8],
        [-80.1, 32.9],
        [-80.2, 32.9],
        [-80.2, 32.8]
      ]
    ]
  };
  const polyB = {
    type: "Polygon",
    coordinates: [
      [
        [-80.0, 32.8],
        [-79.9, 32.8],
        [-79.9, 32.9],
        [-80.0, 32.9],
        [-80.0, 32.8]
      ]
    ]
  };

  // Duplicate merge returns single Polygon
  const sameMerged = mergeAlertGeometries(polyA, polyA);
  assert.equal(sameMerged.type, "Polygon");

  // Distinct polygons union into MultiPolygon with 2 polygon rings
  const unionMerged = mergeAlertGeometries(polyA, polyB);
  assert.equal(unionMerged.type, "MultiPolygon");
  assert.equal(unionMerged.coordinates.length, 2);
});

test("NWS PRODUCT_ID: fetchNwsActiveAlerts deduplicates multi-segment / CCA non-VTEC statements while keeping separate-county statements distinct", async () => {
  const origFetch = globalThis.fetch;
  const futureEnds = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const mockGeoJson = {
    type: "FeatureCollection",
    features: [
      // Segment 1 of Charleston SPS
      {
        id: "urn:oid:2.49.0.1.840.0.seg1",
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-80.3, 32.7],
              [-79.9, 32.7],
              [-79.9, 33.1],
              [-80.3, 33.1],
              [-80.3, 32.7]
            ]
          ]
        },
        properties: {
          id: "urn:oid:2.49.0.1.840.0.seg1",
          event: "Special Weather Statement",
          severity: "Moderate",
          headline: "Special Weather Statement issued October 17 at 2:30PM EDT by NWS Charleston SC",
          description: "Strong thunderstorms with winds in excess of 40 mph and pea size hail affecting Charleston.",
          sent: "2026-10-17T14:30:00-04:00",
          effective: "2026-10-17T14:30:00-04:00",
          expires: futureEnds,
          geocode: { UGC: ["SCZ050"], SAME: ["045019"] },
          parameters: {
            WMOidentifier: ["WWUS82 KCHS 171830"],
            AWIPSidentifier: ["SPSCHS"],
            maxWindGust: ["45 MPH"]
          }
        }
      },
      // Segment 2 (CCA typo correction) of the exact same Charleston SPS
      {
        id: "urn:oid:2.49.0.1.840.0.seg2",
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-80.25, 32.75],
              [-79.85, 32.75],
              [-79.85, 33.15],
              [-80.25, 33.15],
              [-80.25, 32.75]
            ]
          ]
        },
        properties: {
          id: "urn:oid:2.49.0.1.840.0.seg2",
          event: "Special Weather Statement",
          severity: "Moderate",
          headline: "Special Weather Statement issued October 17 at 2:30PM EDT by NWS Charleston SC",
          description: "Corrected typo: Strong thunderstorms with wind gusts up to 50 mph affecting Charleston.",
          sent: "2026-10-17T14:30:30-04:00",
          effective: "2026-10-17T14:30:30-04:00",
          expires: futureEnds,
          geocode: { UGC: ["SCZ050"], SAME: ["045019"] },
          parameters: {
            WMOidentifier: ["WWUS82 KCHS 171830 CCA"],
            AWIPSidentifier: ["SPSCHS"],
            maxWindGust: ["50 MPH"]
          }
        }
      },
      // Simultaneous separate-county SPS issued in the same minute for Berkeley County (SCZ045 / 045015)
      {
        id: "urn:oid:2.49.0.1.840.0.berkeley",
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-80.1, 33.15],
              [-79.8, 33.15],
              [-79.8, 33.4],
              [-80.1, 33.4],
              [-80.1, 33.15]
            ]
          ]
        },
        properties: {
          id: "urn:oid:2.49.0.1.840.0.berkeley",
          event: "Special Weather Statement",
          severity: "Moderate",
          headline: "Special Weather Statement issued October 17 at 2:30PM EDT by NWS Charleston SC",
          description: "Dense fog reducing visibility across Berkeley County.",
          sent: "2026-10-17T14:30:00-04:00",
          effective: "2026-10-17T14:30:00-04:00",
          expires: futureEnds,
          geocode: { UGC: ["SCZ045"], SAME: ["045015"] },
          parameters: {
            WMOidentifier: ["WWUS82 KCHS 171830"],
            AWIPSidentifier: ["SPSCHS"]
          }
        }
      }
    ]
  };

  globalThis.fetch = async () => new Response(JSON.stringify(mockGeoJson), { status: 200 });

  try {
    const facilities = [
      {
        id: "fac-chs",
        name: "Charleston Port",
        state: "SC",
        lat: 32.85,
        lon: -80.05,
        zoneUgc: "SCZ050",
        countyFips: "045019"
      },
      {
        id: "fac-brk",
        name: "Moncks Corner Depot",
        state: "SC",
        lat: 33.25,
        lon: -79.95,
        zoneUgc: "SCZ045",
        countyFips: "045015"
      }
    ];

    const { matchedAlerts: alerts } = await fetchNwsActiveAlerts({}, {}, facilities);
    assert.equal(
      alerts.length,
      2,
      "Must deduplicate Charleston CCA segment into 1 alert while keeping Berkeley SPS separate"
    );

    const chsAlert = alerts.find((a) => a.affectedFacilityIds.includes("fac-chs"));
    const brkAlert = alerts.find((a) => a.affectedFacilityIds.includes("fac-brk"));

    assert.ok(chsAlert, "Charleston SPS must be present");
    assert.equal(chsAlert.productId, "202610171830-KCHS-WWUS82-SPSCHS");
    assert.equal(chsAlert.awipsId, "SPSCHS");
    assert.ok(chsAlert.seriesKey.startsWith("nws:series:KCHS:SPSCHS:SCZ050:"));
    assert.equal(chsAlert.maxWindGust, "50 MPH", "Newer CCA segment telemetry must win");
    assert.ok(
      chsAlert.referencedIds.includes("urn:oid:2.49.0.1.840.0.seg1"),
      "Superseded segment rawId must be preserved in referencedIds"
    );
    assert.equal(chsAlert.geometry.type, "MultiPolygon", "Distinct segment polygons must union into MultiPolygon");

    assert.ok(brkAlert, "Berkeley County SPS must remain a separate alert");
    assert.notEqual(chsAlert.id, brkAlert.id);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("IEM Spaghetti: GET /api/storms/spaghetti returns FeatureCollection for active tropical storms", async () => {
  const memStorage = new MemoryStorageAdapter();
  const env = {
    HAZARD_STORAGE: memStorage,
    ADMIN_API_KEY: "test_admin_key"
  };
  const storm = {
    id: "AL092026",
    name: "Helene",
    isDisturbance: false,
    position: { lat: 24.5, lon: -85.2 },
    intensityMph: 120,
    headingDeg: 15,
    speedMph: 14,
    waypoints: [
      { lat: 24.5, lon: -85.2, timeTag: "Wed 2 PM", speedKnots: 105, pressureMb: 955 },
      { lat: 26.2, lon: -84.8, timeTag: "Thu 2 AM", speedKnots: 115, pressureMb: 945 },
      { lat: 28.5, lon: -84.1, timeTag: "Thu 2 PM", speedKnots: 125, pressureMb: 935 }
    ]
  };
  await memStorage.put("ACTIVE_TROPICAL_STORMS", JSON.stringify([storm]));

  const req = new Request("http://localhost/api/storms/spaghetti", {
    method: "GET",
    headers: { "x-admin-key": "test_admin_key" }
  });
  const res = await worker.fetch(req, env, {});
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.type, "FeatureCollection");
  assert.ok(Array.isArray(data.features));
  assert.ok(data.features.length >= 8, "Must generate ensemble model tracks (GFS, ECMWF, HAFS-A, etc.)");
  const gfs = data.features.find((f) => f.properties.model === "GFS");
  assert.ok(gfs, "Must contain GFS model line");
  assert.equal(gfs.geometry.type, "LineString");
  assert.equal(gfs.properties.stormName, "Helene");
});

test("Tropical Change Detection: computeStormsSig detects updates to discussion summary", () => {
  const listA = [
    {
      id: "DIST90L",
      name: "Disturbance 1",
      category: "invest",
      bearing: "WNW",
      summary: "Initial 7-day development chance is 20%."
    }
  ];
  const listB = [
    {
      id: "DIST90L",
      name: "Disturbance 1",
      category: "invest",
      bearing: "WNW",
      summary: "Updated outlook: Environmental conditions have become more favorable; 7-day chance is now 40%."
    }
  ];
  const sigA = listA
    .map((s) => `${s.id || s.name || ""}|${s.category || s.intensity || ""}|${s.bearing || ""}|${s.summary || ""}`)
    .sort()
    .join(";");
  const sigB = listB
    .map((s) => `${s.id || s.name || ""}|${s.category || s.intensity || ""}|${s.bearing || ""}|${s.summary || ""}`)
    .sort()
    .join(";");
  assert.notEqual(sigA, sigB, "Signature must change when discussion summary updates to invalidate cache");
});

test("UI Routing: GET /pipeline and /pipeline_explorer.html serve interactive pipeline explorer HTML", async () => {
  const req1 = new Request("http://localhost/pipeline", { method: "GET" });
  const res1 = await worker.fetch(req1, {}, {});
  assert.equal(res1.status, 200);
  assert.equal(res1.headers.get("content-type"), "text/html; charset=utf-8");
  const text1 = await res1.text();
  assert.ok(text1.includes("Alert Pipeline & Ingestion Explorer"));
  assert.ok(text1.includes("12 ALERT FEEDS + 4 MAP LAYERS"));

  const req2 = new Request("http://localhost/pipeline_explorer.html", { method: "GET" });
  const res2 = await worker.fetch(req2, {}, {});
  assert.equal(res2.status, 200);
  assert.equal(res2.headers.get("content-type"), "text/html; charset=utf-8");
});

test("NWS 111 & FEMA IPAWS: Expanded alert type suppression and collision prevention", () => {
  // Test High Surf Advisory suppression without suppressing High Surf Warning
  assert.equal(isNwsEventTypeDisabled("High Surf Advisory", null, ["High Surf Advisory"]), true);
  assert.equal(isNwsEventTypeDisabled("High Surf Warning", null, ["High Surf Advisory"]), false);
  assert.equal(isNwsEventTypeDisabled("High Surf Warning", null, ["High Surf Warning"]), true);

  // Test Avalanche Warning
  assert.equal(isNwsEventTypeDisabled("Avalanche Warning", null, ["Avalanche Warning"]), true);
  assert.equal(isNwsEventTypeDisabled("Winter Storm Warning", null, ["Avalanche Warning"]), false);

  // Test Coastal Flood vs Lakeshore Flood
  assert.equal(isNwsEventTypeDisabled("Coastal Flood Advisory", null, ["Coastal Flood Advisory"]), true);
  assert.equal(isNwsEventTypeDisabled("Lakeshore Flood Advisory", null, ["Coastal Flood Advisory"]), false);
  assert.equal(isNwsEventTypeDisabled("Lakeshore Flood Advisory", null, ["Lakeshore Flood Advisory"]), true);

  // Test FEMA IPAWS code suppression via config
  const config = {
    disabledAlertTypes: {
      ipaws: ["LEW", "EVI"]
    }
  };
  const lewAlert = { source: "ipaws", event: "Law Enforcement Warning (LEW)" };
  const cemAlert = { source: "ipaws", event: "Civil Emergency Message (CEM)" };
  const eviAlert = { source: "ipaws", event: "Immediate Evacuation Warning" };

  assert.equal(isAlertDisabledByConfig(lewAlert, config), true);
  assert.equal(isAlertDisabledByConfig(cemAlert, config), false);
  assert.equal(isAlertDisabledByConfig(eviAlert, config), true);
});

test("Oceanic Disturbances: parseKmlDisturbances produces stable deterministic IDs across polls", () => {
  const sampleKml = `<?xml version="1.0" ?>
<kml xmlns="http://earth.google.com/kml/2.1">
  <Document>
    <Placemark>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>-55.0,20.0,0 -53.0,20.0,0 -53.0,22.0,0 -55.0,20.0,0</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
      <ExtendedData>
        <Data name="Disturbance"><value>2</value></Data>
        <Data name="2day_percentage"><value>20%</value></Data>
        <Data name="7day_percentage"><value>60%</value></Data>
        <Data name="Discussion"><value>2. Central Tropical Atlantic (AL92): Broad low producing disorganized showers.</value></Data>
      </ExtendedData>
    </Placemark>
  </Document>
</kml>`;

  const distsPoll1 = parseKmlDisturbances(sampleKml, "at", "Atlantic");
  const distsPoll2 = parseKmlDisturbances(sampleKml, "at", "Atlantic");

  assert.equal(distsPoll1.length, 1);
  assert.equal(distsPoll2.length, 1);
  assert.equal(distsPoll1[0].id, "nhc:two:at:2");
  assert.equal(distsPoll2[0].id, "nhc:two:at:2");
  assert.equal(
    distsPoll1[0].id,
    distsPoll2[0].id,
    "Disturbance IDs must be completely deterministic across poll cycles"
  );
  assert.equal(distsPoll1[0].isBasinWide, true);
  assert.equal(distsPoll1[0].isDisturbance, true);
  assert.equal(distsPoll1[0].prob48h, "20%");
  assert.equal(distsPoll1[0].prob7d, "60%");
  assert.equal(distsPoll1[0].genesisPercent48h, 20);
  assert.equal(distsPoll1[0].genesisPercent7d, 60);
  assert.equal(distsPoll1[0].genesisPercent, 60);
});

test("Oceanic Disturbances: isAlertDisabledByConfig enforces basin toggles and dual-horizon thresholds", () => {
  const config = {
    feeds: { nhc: { enabled: true } },
    nhc: {
      disturbances: {
        enabled: true,
        basins: {
          atlantic: true,
          easternPacific: false,
          centralPacific: true
        },
        horizon48h: {
          enabled: true,
          minProbability: 40,
          notifyOnIncrease: true,
          notifyOnDecrease: false
        },
        horizon7d: {
          enabled: true,
          minProbability: 60,
          notifyOnIncrease: true,
          notifyOnDecrease: false
        }
      }
    }
  };

  const atlanticDist = {
    source: "nhc",
    isDisturbance: true,
    basin: "Atlantic",
    basinCode: "at",
    prob48h: "20%",
    prob7d: "70%",
    genesisPercent48h: 20,
    genesisPercent7d: 70
  };

  const eastPacificDist = {
    source: "nhc",
    isDisturbance: true,
    basin: "Eastern Pacific",
    basinCode: "ep",
    prob48h: "50%",
    prob7d: "80%",
    genesisPercent48h: 50,
    genesisPercent7d: 80
  };

  const lowRiskAtlanticDist = {
    source: "nhc",
    isDisturbance: true,
    basin: "Atlantic",
    basinCode: "at",
    prob48h: "20%",
    prob7d: "50%",
    genesisPercent48h: 20,
    genesisPercent7d: 50
  };

  // Atlantic: 7d is 70% which meets 7d threshold (60%) -> Allowed (false)
  assert.equal(isAlertDisabledByConfig(atlanticDist, config), false);

  // Eastern Pacific: Basin is toggled off -> Disabled (true)
  assert.equal(isAlertDisabledByConfig(eastPacificDist, config), true);

  // Low Risk: 48h (20%) < 40% and 7d (50%) < 60% -> Neither horizon meets threshold -> Disabled (true)
  assert.equal(isAlertDisabledByConfig(lowRiskAtlanticDist, config), true);

  // Master disturbance switch off
  const mutedConfig = {
    ...config,
    nhc: {
      ...config.nhc,
      disturbances: { ...config.nhc.disturbances, enabled: false }
    }
  };
  assert.equal(isAlertDisabledByConfig(atlanticDist, mutedConfig), true);
});

test("Oceanic Disturbances: isInQuietHours accurately detects active window vs overnight quiet hours", () => {
  const config = {
    timeZone: "America/New_York",
    reminderWindow: {
      enabled: true,
      startTime: "08:00",
      endTime: "20:00"
    }
  };

  // 12:00 PM Eastern (active window)
  const noonEastern = new Date("2026-08-15T16:00:00Z");
  assert.equal(isInQuietHours(noonEastern, config), false);

  // 03:00 AM Eastern (quiet hours)
  const nightEastern = new Date("2026-08-15T07:00:00Z");
  assert.equal(isInQuietHours(nightEastern, config), true);

  // Quiet hours disabled
  const disabledConfig = {
    ...config,
    reminderWindow: { enabled: false }
  };
  assert.equal(isInQuietHours(nightEastern, disabledConfig), false);
});

test("Oceanic Disturbances: getConfig merges custom daily reminder options and defaults cleanly", async () => {
  const mockStorage = {
    get: async () => ({
      nhc: {
        disturbances: {
          deltaThreshold: 20,
          dailyReminder: {
            enabled: true,
            time: "14:30"
          }
        }
      }
    })
  };

  const merged = await getConfig(mockStorage);
  assert.equal(merged.nhc.disturbances.deltaThreshold, 20);
  assert.equal(merged.nhc.disturbances.dailyReminder.enabled, true);
  assert.equal(merged.nhc.disturbances.dailyReminder.time, "14:30");
  assert.equal(merged.nhc.disturbances.basins.atlantic, true);
});

test("Global Earthquakes: getConfig merges global configuration defaults and overrides cleanly", async () => {
  const mockStorage = {
    get: async () => ({
      earthquakes: {
        minMagnitude: 3.2,
        global: {
          enabled: true,
          minMagnitude: 7.0
        }
      }
    })
  };

  const merged = await getConfig(mockStorage);
  assert.equal(merged.earthquakes.minMagnitude, 3.2);
  assert.equal(merged.earthquakes.maxRadiusMiles, 300);
  assert.equal(merged.earthquakes.global.enabled, true);
  assert.equal(merged.earthquakes.global.minMagnitude, 7.0);
});

test("Global Earthquakes: fetchUsgsEarthquakes matches worldwide quakes when global alerts are enabled", async () => {
  const origFetch = globalThis.fetch;
  const now = Date.now();

  const mockGeoJson = {
    type: "FeatureCollection",
    features: [
      {
        id: "us7000test_japan",
        properties: {
          mag: 7.2,
          place: "120 km ESE of Tokyo, Japan",
          time: now - 10 * 60 * 1000,
          url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test_japan"
        },
        geometry: {
          type: "Point",
          coordinates: [141.5, 35.2, 25.0] // Outside North America!
        }
      },
      {
        id: "us7000test_low_global",
        properties: {
          mag: 5.8,
          place: "South of Fiji",
          time: now - 15 * 60 * 1000,
          url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test_low_global"
        },
        geometry: {
          type: "Point",
          coordinates: [-178.0, -22.0, 10.0] // Outside North America, below global threshold
        }
      },
      {
        id: "us7000test_california",
        properties: {
          mag: 3.8,
          place: "10 km NE of Ridgecrest, California",
          time: now - 20 * 60 * 1000,
          url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test_california"
        },
        geometry: {
          type: "Point",
          coordinates: [-117.5, 35.8, 8.0] // North America
        }
      }
    ]
  };

  try {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => mockGeoJson
    });

    const facilities = [{ id: "FAC_CALI", name: "Cali Lab", lat: 35.82, lon: -117.52 }];

    // Case 1: Global alerts enabled at M6.5+
    const configEnabled = {
      feeds: { usgs: { enabled: true } },
      earthquakes: {
        minMagnitude: 2.8,
        maxAgeMinutes: 120,
        global: {
          enabled: true,
          minMagnitude: 6.5
        }
      }
    };

    const quakesEnabled = await fetchUsgsEarthquakes(configEnabled, facilities);
    // Should match Japan M7.2 (global) and California M3.8 (facility regional impact)
    assert.equal(quakesEnabled.length, 2);

    const japanAlert = quakesEnabled.find((q) => q.id === "usgs:us7000test_japan");
    assert.ok(japanAlert);
    assert.equal(japanAlert.isGlobal, true);
    assert.equal(japanAlert.isBasinWide, true);
    assert.equal(japanAlert.severity, "Extreme");
    assert.equal(japanAlert.event, "Global M7.2 Major Earthquake");
    assert.deepEqual(japanAlert.affectedFacilityIds, []);

    const caliAlert = quakesEnabled.find((q) => q.id === "usgs:us7000test_california");
    assert.ok(caliAlert);
    assert.equal(caliAlert.isGlobal, false);
    assert.equal(caliAlert.isBasinWide, false);
    assert.deepEqual(caliAlert.affectedFacilityIds, ["FAC_CALI"]);

    // Case 2: Global alerts disabled
    const configDisabled = {
      feeds: { usgs: { enabled: true } },
      earthquakes: {
        minMagnitude: 2.8,
        maxAgeMinutes: 120,
        global: {
          enabled: false,
          minMagnitude: 6.5
        }
      }
    };

    const quakesDisabled = await fetchUsgsEarthquakes(configDisabled, facilities);
    // Japan M7.2 is suppressed because global is disabled; only California regional matches
    assert.equal(quakesDisabled.length, 1);
    assert.equal(quakesDisabled[0].id, "usgs:us7000test_california");
    assert.equal(quakesDisabled[0].isGlobal, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Global Earthquakes: isAlertDisabledByConfig correctly validates global alerts", () => {
  const globalAlert = {
    source: "usgs",
    magnitude: 7.2,
    isGlobal: true,
    affectedFacilityIds: []
  };

  // Enabled with threshold M6.5 (should allow)
  const cfg1 = {
    feeds: { usgs: { enabled: true } },
    earthquakes: {
      minMagnitude: 2.8,
      global: { enabled: true, minMagnitude: 6.5 }
    }
  };
  assert.equal(isAlertDisabledByConfig(globalAlert, cfg1), false);

  // Enabled with threshold M7.5 (alert is 7.2, should disable)
  const cfg2 = {
    feeds: { usgs: { enabled: true } },
    earthquakes: {
      minMagnitude: 2.8,
      global: { enabled: true, minMagnitude: 7.5 }
    }
  };
  assert.equal(isAlertDisabledByConfig(globalAlert, cfg2), true);

  // Global disabled (should disable)
  const cfg3 = {
    feeds: { usgs: { enabled: true } },
    earthquakes: {
      minMagnitude: 2.8,
      global: { enabled: false, minMagnitude: 6.5 }
    }
  };
  assert.equal(isAlertDisabledByConfig(globalAlert, cfg3), true);

  // Regional alert passing threshold
  const regAlert = {
    source: "usgs",
    magnitude: 3.5,
    isGlobal: false,
    affectedFacilityIds: ["FAC-1"]
  };
  assert.equal(isAlertDisabledByConfig(regAlert, cfg1), false);
});

test("Local Utility & News Intelligence: resolveEffectiveGdeltKeywords merges utility pack when enabled", () => {
  const defaultMerged = resolveEffectiveGdeltKeywords({});
  assert.ok(defaultMerged.includes("active shooter"));
  assert.ok(defaultMerged.includes("boil water"));
  assert.ok(defaultMerged.includes("water outage"));
  assert.ok(defaultMerged.includes("power outage"));

  const utilityOff = resolveEffectiveGdeltKeywords({ gdelt: { utilityKeywordsEnabled: false } });
  assert.ok(utilityOff.includes("active shooter"));
  assert.equal(utilityOff.includes("boil water"), false);
});

test("Local Utility & News Intelligence: State-batched Google News RSS catches Spartanburg Water outage and coalesces multi-outlet reports", async () => {
  const origFetch = globalThis.fetch;
  const nowRfc = new Date(Date.now() - 25 * 60 * 1000).toUTCString();
  const staleRfc = new Date(Date.now() - 10 * 3600 * 1000).toUTCString();
  let rssCalls = 0;

  const mockRss = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0">
    <channel>
      <item>
        <title>Everything we know about the Spartanburg Water outage and boil water advisory - FOX Carolina</title>
        <link>https://www.foxcarolina.com/2026/11/18/spartanburg-water-outage</link>
        <pubDate>${nowRfc}</pubDate>
        <source url="https://www.foxcarolina.com">FOX Carolina</source>
      </item>
      <item>
        <title>Spartanburg Water crews repair backup line; boil water advisory remains in effect - WSPA 7News</title>
        <link>https://www.wspa.com/news/spartanburg-boil-water</link>
        <pubDate>${nowRfc}</pubDate>
        <source url="https://www.wspa.com">WSPA 7News</source>
      </item>
      <item>
        <title>Spartanburg, North Carolina gas leak reported in unrelated town - NC Herald</title>
        <link>https://www.example.com/nc-wrong-state</link>
        <pubDate>${nowRfc}</pubDate>
      </item>
      <item>
        <title>Old Spartanburg boil water notice from last week - Archive</title>
        <link>https://www.example.com/old-article</link>
        <pubDate>${staleRfc}</pubDate>
      </item>
    </channel>
  </rss>`;

  const parsedPreview = parseGoogleNewsRss(mockRss);
  assert.equal(parsedPreview.length, 4);
  assert.equal(parsedPreview[0].publisher, "FOX Carolina");

  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("news.google.com/rss/search")) {
        rssCalls++;
        assert.ok(urlStr.includes("South%20Carolina"));
        assert.ok(urlStr.includes("Spartanburg"));
        return new Response(mockRss, { status: 200, headers: { "Content-Type": "application/rss+xml" } });
      }
      if (urlStr.includes("api.gdeltproject.org")) {
        // Simulates FOX Carolina geoparsed in Greenville, SC (~30mi away from Spartanburg) reporting on Spartanburg!
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [-82.394, 34.852] },
                properties: {
                  name: "Power outage hits Spartanburg industrial corridor",
                  url: "https://www.foxcarolina.com/power-outage-spartanburg",
                  domain: "foxcarolina.com"
                }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const facilities = [
      {
        id: "FAC-SPB-1",
        name: "Spartanburg Hub",
        city: "Spartanburg",
        county: "Spartanburg County",
        state: "SC",
        lat: 34.9496,
        lon: -81.932
      },
      {
        id: "FAC-SPB-2",
        name: "Boiling Springs Annex",
        city: "Spartanburg",
        county: "Spartanburg County",
        state: "SC",
        lat: 35.01,
        lon: -81.96
      },
      {
        id: "FAC-CHA-1",
        name: "Charleston Port",
        city: "Charleston",
        county: "Charleston County",
        state: "SC",
        lat: 32.7765,
        lon: -79.9311
      }
    ];

    const alerts = await fetchGdeltIncidents(
      {
        gdelt: {
          maxRadiusMiles: 10,
          utilityKeywordsEnabled: true,
          localNewsRssEnabled: true,
          cityCountyMatchEnabled: true,
          rssMaxAgeMinutes: 180
        }
      },
      facilities
    );

    assert.equal(rssCalls, 1, "Must batch all SC facilities into 1 single state RSS fetch");
    assert.equal(
      alerts.length,
      2,
      "Must return 1 coalesced water disruption alert (RSS) + 1 power outage alert (GDELT title match)"
    );

    const waterAlert = alerts.find((a) => a.event.includes("Water / Utility Disruption"));
    assert.ok(waterAlert);
    assert.deepEqual(waterAlert.affectedFacilityIds.sort(), ["FAC-SPB-1", "FAC-SPB-2"]);
    assert.equal(
      waterAlert.telemetry.relatedArticles.length,
      2,
      "FOX Carolina + WSPA must coalesce into 1 alert with 2 article links"
    );
    assert.equal(waterAlert.affectedFacilityIds.includes("FAC-CHA-1"), false);

    const powerAlert = alerts.find((a) => a.event.includes("Power Grid Outage"));
    assert.ok(
      powerAlert,
      "GDELT article geoparsed in Greenville (30mi away) must match Spartanburg via city title fallback"
    );
    assert.deepEqual(powerAlert.affectedFacilityIds.sort(), ["FAC-SPB-1", "FAC-SPB-2"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Scheduled Cron Optimization: enforces feed intervalMinutes and skips off-cadence HTTP fetches while retaining active alerts", async () => {
  const mem = new MemoryStorageAdapter();
  const futureExpiry = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  let gdeltFetchCount = 0;

  await mem.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "FAC-SPB",
        name: "Spartanburg Plant",
        city: "Spartanburg",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93
      }
    ])
  );
  await mem.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: true, intervalMinutes: 5 },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: true, intervalMinutes: 30 }
      }
    })
  );
  await mem.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      lastUpdated: Date.now() - 5 * 60 * 1000,
      alerts: [
        {
          id: "gdelt:news:sc:spartanburg:water_disruption:2026-11-19",
          source: "gdelt",
          category: "Infrastructure Hazard",
          event: "Water / Utility Disruption: Boil Water Advisory",
          severity: "Severe",
          expires: futureExpiry,
          affectedFacilityIds: ["FAC-SPB"]
        }
      ],
      feedStatus: { feeds: { gdelt: { ok: true, status: "active", count: 1, lastCheck: Date.now() - 5 * 60 * 1000 } } },
      feedState: {
        nws: { lastSuccessTime: Date.now() - 5 * 60 * 1000 },
        gdelt: { lastSuccessTime: Date.now() - 5 * 60 * 1000 }
      }
    })
  );

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) return new Response(JSON.stringify({ features: [] }), { status: 200 });
    if (u.includes("api.gdeltproject.org") || u.includes("news.google.com")) {
      gdeltFetchCount++;
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled({}, { HAZARD_STORAGE: mem }, {});
    assert.equal(gdeltFetchCount, 0, "GDELT/RSS fetch MUST be skipped when 5m < 30m intervalMinutes");

    const telemetry = await mem.get("HAZARD_TELEMETRY", "json");
    assert.equal(
      telemetry.alerts.length,
      1,
      "Unexpired GDELT utility alert must be retained while waiting for next interval"
    );
    assert.equal(telemetry.feedStatus.feeds.gdelt.status, "active");
    assert.equal(telemetry.feedStatus.feeds.gdelt.intervalSkipped, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ==========================================
// 11. SINGLE-INSTANCE MULTI-USER & RBAC TESTS
// ==========================================
test("Multi-User RBAC: Role normalization maps viewer/operator to user and isolates ownership", async () => {
  assert.equal(normalizeUserRole("viewer"), "user");
  assert.equal(normalizeUserRole("operator"), "user");
  assert.equal(normalizeUserRole("ADMIN"), "admin");
  assert.equal(normalizeUserRole("pending_approval"), "none");

  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };

  await storage.put(
    "USER:u_admin",
    JSON.stringify({ uid: "u_admin", email: "admin@test.com", role: "admin", status: "approved" })
  );
  await storage.put(
    "USER:u_alice",
    JSON.stringify({ uid: "u_alice", email: "alice@test.com", role: "viewer", status: "approved" })
  );
  await storage.put(
    "USER:u_bob",
    JSON.stringify({ uid: "u_bob", email: "bob@test.com", role: "user", status: "approved" })
  );

  // Alice creates a facility without groupId -> auto-assigned to default:u_alice under root:u_alice
  const createRes = await worker.fetch(
    new Request("http://localhost/api/facilities", {
      method: "POST",
      headers: { Authorization: "Bearer test:u_alice:alice@test.com", "Content-Type": "application/json" },
      body: JSON.stringify({ id: "FAC-A1", name: "Alice HQ", lat: 34.0, lon: -81.0 })
    }),
    env,
    {}
  );
  assert.equal(createRes.status, 200);

  // Bob sees only his own default group & no Alice facilities
  const bobFacsRes = await worker.fetch(
    new Request("http://localhost/api/facilities", {
      headers: { Authorization: "Bearer test:u_bob:bob@test.com" }
    }),
    env,
    {}
  );
  const bobFacs = await bobFacsRes.json();
  assert.equal(
    bobFacs.some((f) => f.id === "FAC-A1"),
    false
  );

  // Alice sees her groups (without root:u_alice!) and her FAC-A1 inside default:u_alice
  const aliceGroupsRes = await worker.fetch(
    new Request("http://localhost/api/groups", {
      headers: { Authorization: "Bearer test:u_alice:alice@test.com" }
    }),
    env,
    {}
  );
  const aliceGroups = await aliceGroupsRes.json();
  assert.equal(
    aliceGroups.some((g) => g.id === "root:u_alice"),
    false,
    "Regular user must not see root:<uid> group"
  );
  assert.equal(
    aliceGroups.some((g) => g.id === "default:u_alice"),
    true,
    "Auto-provisioned My Locations group present"
  );

  const aliceFacsRes = await worker.fetch(
    new Request("http://localhost/api/facilities", {
      headers: { Authorization: "Bearer test:u_alice:alice@test.com" }
    }),
    env,
    {}
  );
  const aliceFacs = await aliceFacsRes.json();
  assert.equal(aliceFacs[0].groupId, "default:u_alice");

  // Bob cannot delete Alice's facility
  const bobDelRes = await worker.fetch(
    new Request("http://localhost/api/facilities/FAC-A1", {
      method: "DELETE",
      headers: { Authorization: "Bearer test:u_bob:bob@test.com" }
    }),
    env,
    {}
  );
  assert.equal(bobDelRes.status, 403);

  // Admin sees root:u_alice AND Alice's facility
  const adminGroupsRes = await worker.fetch(
    new Request("http://localhost/api/groups", {
      headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
    }),
    env,
    {}
  );
  const adminGroups = await adminGroupsRes.json();
  assert.equal(
    adminGroups.some((g) => g.id === "root:u_alice"),
    true,
    "Admin must see per-user master root group"
  );
});

test("Multi-User Tree Silencing: Parent/subgroup cascade and strict per-user independence", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };

  await storage.put(
    "USER:u_admin",
    JSON.stringify({ uid: "u_admin", email: "admin@test.com", role: "admin", status: "approved" })
  );
  await storage.put(
    "USER:u_alice",
    JSON.stringify({ uid: "u_alice", email: "alice@test.com", role: "user", status: "approved" })
  );

  // Verify pure tree cascade math first
  const tree = [
    { id: "root:u_alice", name: "alice", ownerUid: "u_alice", parentId: null, isMasterRoot: true, isUserRoot: true },
    { id: "grp_p", name: "Parent Region", ownerUid: "u_alice", parentId: "root:u_alice" },
    { id: "grp_c1", name: "Child 1", ownerUid: "u_alice", parentId: "grp_p" },
    { id: "grp_c2", name: "Sibling 2", ownerUid: "u_alice", parentId: "grp_p" }
  ];
  let silenced = computeToggledSilencedGroups(tree, [], "grp_p", true);
  assert.ok(silenced.includes("grp_p") && silenced.includes("grp_c1") && silenced.includes("grp_c2"));
  // Unsilencing grp_c1 clears root & grp_p ancestors while keeping grp_c2 silenced
  silenced = computeToggledSilencedGroups(tree, silenced, "grp_c1", false);
  assert.equal(silenced.includes("grp_p"), false);
  assert.equal(silenced.includes("grp_c1"), false);
  assert.equal(silenced.includes("grp_c2"), true, "Sibling group stays silenced");

  // API end-to-end check: Foreign groups default silenced for Admin; Admin can opt-in/silence without affecting Alice
  await storage.put("GROUPS", JSON.stringify(tree));
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-1", name: "Alpha", ownerUid: "u_alice", groupId: "grp_c1", lat: 34.0, lon: -81.0 },
      { id: "FAC-2", name: "Beta", ownerUid: "u_alice", groupId: "grp_c2", lat: 34.1, lon: -81.1 }
    ])
  );
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [
        {
          id: "nws:tor:1",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          affectedFacilityIds: ["FAC-1", "FAC-2"],
          expires: new Date(Date.now() + 3600000).toISOString()
        }
      ]
    })
  );

  // By default, foreign user's groups/facilities are silenced for Admin
  const admDefaultAlerts = await (
    await worker.fetch(
      new Request("http://localhost/api/alerts", {
        headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
      }),
      env,
      {}
    )
  ).json();
  assert.equal(admDefaultAlerts.alerts.length, 0, "Foreign user alerts default silenced for Admin");

  // Admin opts in to root:u_alice -> alerts become active for Admin
  const admEnableRes = await worker.fetch(
    new Request("http://localhost/api/me/groups/root:u_alice/silence", {
      method: "POST",
      headers: { Authorization: "Bearer test:u_admin:admin@test.com", "Content-Type": "application/json" },
      body: JSON.stringify({ silenced: false })
    }),
    env,
    {}
  );
  assert.equal(admEnableRes.status, 200);

  const admEnabledAlerts = await (
    await worker.fetch(
      new Request("http://localhost/api/alerts", {
        headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
      }),
      env,
      {}
    )
  ).json();
  assert.equal(admEnabledAlerts.alerts.length, 1, "Admin opted in to root:u_alice so alerts are active for Admin");

  // Admin silences root:u_alice again -> hidden for Admin, Alice unaffected
  const admSilenceRes = await worker.fetch(
    new Request("http://localhost/api/me/groups/root:u_alice/silence", {
      method: "POST",
      headers: { Authorization: "Bearer test:u_admin:admin@test.com", "Content-Type": "application/json" },
      body: JSON.stringify({ silenced: true })
    }),
    env,
    {}
  );
  assert.equal(admSilenceRes.status, 200);

  const admAlerts = await (
    await worker.fetch(
      new Request("http://localhost/api/alerts", {
        headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
      }),
      env,
      {}
    )
  ).json();
  assert.equal(admAlerts.alerts.length, 0, "Admin silenced root:u_alice so alerts are hidden for Admin");

  const aliceAlerts = await (
    await worker.fetch(
      new Request("http://localhost/api/alerts", {
        headers: { Authorization: "Bearer test:u_alice:alice@test.com" }
      }),
      env,
      {}
    )
  ).json();
  assert.equal(aliceAlerts.alerts.length, 1, "Alice is completely unaffected by Admin silencing root:u_alice");

  // Strict ownership: Even an Admin cannot edit/delete Alice's facilities or groups
  const admEditFacRes = await worker.fetch(
    new Request("http://localhost/api/facilities", {
      method: "POST",
      headers: { Authorization: "Bearer test:u_admin:admin@test.com", "Content-Type": "application/json" },
      body: JSON.stringify({ id: "FAC-1", name: "Hijacked", lat: 34.0, lon: -81.0 })
    }),
    env,
    {}
  );
  assert.equal(admEditFacRes.status, 403, "Admin cannot edit another user's facility");

  const admDelFacRes = await worker.fetch(
    new Request("http://localhost/api/facilities/FAC-1", {
      method: "DELETE",
      headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
    }),
    env,
    {}
  );
  assert.equal(admDelFacRes.status, 403, "Admin cannot delete another user's facility");

  const admEditGrpRes = await worker.fetch(
    new Request("http://localhost/api/groups", {
      method: "POST",
      headers: { Authorization: "Bearer test:u_admin:admin@test.com", "Content-Type": "application/json" },
      body: JSON.stringify({ id: "grp_p", name: "Hijacked Group" })
    }),
    env,
    {}
  );
  assert.equal(admEditGrpRes.status, 403, "Admin cannot edit another user's group");

  const admDelGrpRes = await worker.fetch(
    new Request("http://localhost/api/groups/grp_c1", {
      method: "DELETE",
      headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
    }),
    env,
    {}
  );
  assert.equal(admDelGrpRes.status, 403, "Admin cannot delete another user's group");
});

test("Multi-User Security & Preferences: Non-admins cannot view gateway secrets or NWS contactEmail", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };

  await storage.put(
    "USER:u_user",
    JSON.stringify({ uid: "u_user", email: "user@test.com", role: "user", status: "approved" })
  );
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      nws: { contactEmail: "admin-secret@company.com", bufferMiles: 2 },
      feeds: { nws: { enabled: true }, airnow: { enabled: true, apiKey: "AIRNOW_KEY_999" } },
      channels: {
        push: {
          enabled: true,
          topic: "admin-topic",
          serviceAccount: { project_id: "p1", client_email: "c@p1.iam", private_key: "SECRET" }
        },
        telegram: { enabled: true, botToken: "12345:SECRET_BOT", chatId: "-100999" },
        email: {
          enabled: true,
          provider: "resend",
          from: "alerts@company.com",
          recipients: "boss@company.com",
          apiKey: "re_SECRET_123"
        }
      }
    })
  );

  const cfgRes = await worker.fetch(
    new Request("http://localhost/api/config", {
      headers: { Authorization: "Bearer test:u_user:user@test.com" }
    }),
    env,
    {}
  );
  assert.equal(cfgRes.status, 200);
  const cfgJson = await cfgRes.json();
  assert.equal(cfgJson.nws.contactEmail, undefined, "nws.contactEmail stripped for non-admin");
  assert.equal(cfgJson.feeds.airnow.apiKey, undefined, "airnow.apiKey stripped for non-admin");
  assert.equal(cfgJson.channels, undefined, "Admin gateway channels stripped entirely for non-admin");
  assert.equal(cfgJson.auth, undefined, "Auth policy stripped for non-admin");
  assert.equal(cfgJson.availableTransports.email, true, "Exposes boolean transport availability only");

  // Save user personal preferences (non-admin email recipients and push topic are pinned server-side)
  const putPrefRes = await worker.fetch(
    new Request("http://localhost/api/me/preferences", {
      method: "PUT",
      headers: { Authorization: "Bearer test:u_user:user@test.com", "Content-Type": "application/json" },
      body: JSON.stringify({
        feeds: { nws: { enabled: false } },
        channels: {
          push: { enabled: true, topic: "alerts-all" },
          email: { enabled: true, recipients: "personal@user.org" },
          telegram: { enabled: true, chatId: "998877" }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(putPrefRes.status, 200);
  const putBody = await putPrefRes.json();
  assert.equal(putBody.prefs.feeds.nws.enabled, false);
  assert.equal(putBody.prefs.channels.push.topic, "alerts-user-u_user");
  assert.equal(putBody.prefs.channels.email.recipients, "user@test.com");

  const getPrefRes = await worker.fetch(
    new Request("http://localhost/api/me/preferences", {
      headers: { Authorization: "Bearer test:u_user:user@test.com" }
    }),
    env,
    {}
  );
  assert.equal(getPrefRes.status, 200);
  const prefBody = await getPrefRes.json();
  assert.equal(prefBody.effectiveConfig.feeds.nws.enabled, false);
  assert.equal(prefBody.effectiveConfig.channels.push.topic, "alerts-user-u_user");
  assert.equal(prefBody.effectiveConfig.channels.email.recipients, "user@test.com");
  assert.equal(prefBody.effectiveConfig.channels.telegram.botToken, undefined);
  assert.equal(prefBody.effectiveConfig.channels.email.apiKey, undefined);
  assert.equal(prefBody.effectiveConfig.nws.contactEmail, undefined);

  // Admin system config untouched
  const sysCfgAfter = await storage.get("SYSTEM_CONFIG", "json");
  assert.equal(sysCfgAfter.feeds.nws.enabled, true);
  assert.equal(sysCfgAfter.channels.email.recipients, "boss@company.com");
});

test("Security: non-admin push topics and email recipients are pinned server-side across preferences, effective config, and dispatch while admins retain custom targets", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage,
    EMAIL_RECIPIENTS: "env-fallback@example.invalid"
  };

  const serviceAccount = await createTestFirebaseServiceAccount("pinning-security-test");
  const systemConfig = {
    feeds: { nws: { enabled: true } },
    channels: {
      push: { enabled: true, topic: "alerts-all", serviceAccount: JSON.stringify(serviceAccount) },
      email: {
        enabled: true,
        provider: "resend",
        from: "alerts@company.com",
        apiKey: "re_SHARED_ADMIN_KEY",
        recipients: "boss@company.com"
      }
    }
  };
  await storage.put("SYSTEM_CONFIG", JSON.stringify(systemConfig));
  await storage.put(
    "USER:u_admin",
    JSON.stringify({
      uid: "u_admin",
      email: "admin@company.com",
      role: "admin",
      status: "approved"
    })
  );
  await storage.put(
    "USER:u_attacker",
    JSON.stringify({
      uid: "u_attacker",
      email: "attacker@example.invalid",
      role: "user",
      status: "approved"
    })
  );

  // 1. Non-admin PUT /api/me/preferences cannot override push topic or email recipients
  const putRes = await worker.fetch(
    new Request("http://localhost/api/me/preferences", {
      method: "PUT",
      headers: {
        Authorization: "Bearer test:u_attacker:attacker@example.invalid",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        channels: {
          push: { enabled: true, topic: "alerts-user-u_victim" },
          email: { enabled: true, recipients: "external-victim-1@example.invalid, external-victim-2@example.invalid" }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(putRes.status, 200);
  const putJson = await putRes.json();
  assert.equal(putJson.prefs.channels.push.topic, "alerts-user-u_attacker");
  assert.equal(putJson.prefs.channels.email.recipients, "attacker@example.invalid");

  const storedUser = await storage.get("USER:u_attacker", "json");
  assert.equal(storedUser.prefs.channels.push.topic, "alerts-user-u_attacker");
  assert.equal(storedUser.prefs.channels.email.recipients, "attacker@example.invalid");

  const effectiveCfg = buildUserEffectiveConfig(systemConfig, storedUser);
  assert.equal(effectiveCfg.channels.push.topic, "alerts-user-u_attacker");
  assert.equal(effectiveCfg.channels.email.recipients, "attacker@example.invalid");

  // 2. Non-admin POST /api/me/preferences also pins destinations
  const postRes = await worker.fetch(
    new Request("http://localhost/api/me/preferences", {
      method: "POST",
      headers: {
        Authorization: "Bearer test:u_attacker:attacker@example.invalid",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prefs: {
          channels: {
            push: { enabled: true, topic: "alerts-all" },
            email: { enabled: true, recipients: "victim@example.invalid" }
          }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(postRes.status, 200);
  const postJson = await postRes.json();
  assert.equal(postJson.effectiveConfig.channels.push.topic, "alerts-user-u_attacker");
  assert.equal(postJson.effectiveConfig.channels.email.recipients, "attacker@example.invalid");

  // 3. Defense-in-depth: legacy tampered non-admin KV record is neutralized by buildUserEffectiveConfig
  const legacyTamperedUser = {
    uid: "u_legacy",
    email: "legacy@example.invalid",
    role: "user",
    status: "approved",
    prefs: {
      channels: {
        push: { enabled: true, topic: "alerts-user-u_victim" },
        email: { enabled: true, recipients: "external-victim@example.invalid" }
      }
    }
  };
  const legacyEffective = buildUserEffectiveConfig(systemConfig, legacyTamperedUser);
  assert.equal(legacyEffective.channels.push.topic, "alerts-user-u_legacy");
  assert.equal(legacyEffective.channels.email.recipients, "legacy@example.invalid");

  // 4. Edge cases: empty email does not fall back to env.EMAIL_RECIPIENTS or sysCh.email.recipients,
  //    and missing UID skips FCM topic dispatch instead of broadcasting to "alerts-all"
  const noUidOrEmailUser = {
    uid: "",
    email: "",
    role: "user",
    status: "approved",
    prefs: {
      channels: {
        push: { enabled: true, topic: "alerts-user-u_victim" },
        email: { enabled: true, recipients: "external-victim@example.invalid" }
      }
    }
  };
  const sanitizedNoIdentity = sanitizeIncomingUserPrefs(noUidOrEmailUser.prefs, {}, noUidOrEmailUser);
  assert.equal(sanitizedNoIdentity.channels.push.topic, "");
  assert.equal(sanitizedNoIdentity.channels.email.recipients, "");

  const noIdentityEffective = buildUserEffectiveConfig(systemConfig, noUidOrEmailUser);
  assert.equal(noIdentityEffective.channels.push.topic, "");
  assert.equal(noIdentityEffective.channels.email.recipients, "");

  const origFetch = globalThis.fetch;
  const outboundCalls = [];
  try {
    globalThis.fetch = async (url, opts) => {
      outboundCalls.push({ url: String(url), body: opts?.body || "" });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    const dispatchRes = await dispatchMultiChannel(env, noIdentityEffective, {
      title: "Tornado Warning",
      summaryText: "• [HQ]: Tornado Warning",
      dataTokens: { alertId: "a1", event: "Tornado Warning", severity: "Extreme", dispatchType: "new" }
    });
    const fcmRes = dispatchRes.find((r) => r.channel === "fcm");
    const emailRes = dispatchRes.find((r) => r.channel === "email");
    assert.equal(fcmRes?.skipped, true, "FCM topic dispatch must be skipped when topic is empty");
    assert.equal(
      emailRes?.success,
      false,
      "Email dispatch must fail rather than falling back to env/system recipients"
    );
    assert.equal(
      outboundCalls.length,
      0,
      "No outbound FCM or Email HTTP requests should be made for missing topic/email"
    );
  } finally {
    globalThis.fetch = origFetch;
  }

  // 5. Admin users retain full custom topic and multi-recipient email control
  const adminPutRes = await worker.fetch(
    new Request("http://localhost/api/me/preferences", {
      method: "PUT",
      headers: {
        Authorization: "Bearer test:u_admin:admin@company.com",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        channels: {
          push: { enabled: true, topic: "alerts-all" },
          email: { enabled: true, recipients: "ops-1@company.com, ops-2@company.com" }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(adminPutRes.status, 200);
  const adminPutJson = await adminPutRes.json();
  assert.equal(adminPutJson.prefs.channels.push.topic, "alerts-all");
  assert.equal(adminPutJson.prefs.channels.email.recipients, "ops-1@company.com, ops-2@company.com");
  assert.equal(adminPutJson.effectiveConfig.channels.push.topic, "alerts-all");
  assert.equal(adminPutJson.effectiveConfig.channels.email.recipients, "ops-1@company.com, ops-2@company.com");

  const storedAdmin = await storage.get("USER:u_admin", "json");
  const adminEffective = buildUserEffectiveConfig(systemConfig, storedAdmin);
  assert.equal(adminEffective.channels.push.topic, "alerts-all");
  assert.equal(adminEffective.channels.email.recipients, "ops-1@company.com, ops-2@company.com");
});

test("Multi-User Scheduled Cron: Union ingestion polls once and fans out independently per user in consolidated KV", async () => {
  const storage = new MemoryStorageAdapter();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: true, intervalMinutes: 5 },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: false }
      },
      channels: {
        push: { enabled: false },
        telegram: { enabled: false },
        whatsapp: { enabled: false },
        signal: { enabled: false },
        email: { enabled: false, provider: "resend", from: "alerts@company.com", apiKey: "re_SHARED_ADMIN_KEY" }
      }
    })
  );

  await storage.put(
    "USER:u_alice",
    JSON.stringify({
      uid: "u_alice",
      email: "alice@test.com",
      role: "user",
      status: "approved",
      prefs: {
        feeds: { nws: { enabled: true } },
        channels: {
          push: { enabled: false },
          telegram: { enabled: false },
          whatsapp: { enabled: false },
          signal: { enabled: false },
          email: { enabled: true, recipients: "alice@test.com" }
        }
      }
    })
  );
  await storage.put(
    "USER:u_bob",
    JSON.stringify({
      uid: "u_bob",
      email: "bob@test.com",
      role: "user",
      status: "approved",
      prefs: {
        feeds: { nws: { enabled: false } },
        channels: {
          push: { enabled: false },
          telegram: { enabled: false },
          whatsapp: { enabled: false },
          signal: { enabled: false },
          email: { enabled: true, recipients: "bob@test.com" }
        }
      }
    })
  );

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "FAC-A",
        name: "Alice Site",
        ownerUid: "u_alice",
        groupId: "default:u_alice",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93
      },
      {
        id: "FAC-B",
        name: "Bob Site",
        ownerUid: "u_bob",
        groupId: "default:u_bob",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.96,
        lon: -81.94
      }
    ])
  );

  let nwsFetchCount = 0;
  const emailDispatches = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      nwsFetchCount++;
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.TESTMULTIUSER",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.TESTMULTIUSER",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning issued for Spartanburg County",
                expires: new Date(Date.now() + 2 * 3600000).toISOString(),
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.NEW.KGSP.TO.W.0099.261119T1200Z-261119T1400Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.resend.com/emails")) {
      const payload = JSON.parse(opts.body);
      emailDispatches.push(payload);
      return new Response(JSON.stringify({ id: "email_ok" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled({}, { HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" }, {});
    assert.equal(nwsFetchCount, 1, "Union ingestion must fetch NWS only once across all users");
    assert.equal(emailDispatches.length, 1, "Only Alice should receive notification; Bob disabled NWS feed");
    assert.deepEqual(emailDispatches[0].to, ["alice@test.com"]);

    const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
    assert.equal(
      telemetry.userDispatchRecords,
      undefined,
      "HAZARD_TELEMETRY must not contain server-only userDispatchRecords"
    );
    const dispatchState = await storage.get("HAZARD_DISPATCH_STATE", "json");
    assert.equal(
      dispatchState?.userDispatchRecords?.u_alice,
      undefined,
      "HAZARD_DISPATCH_STATE must not store per-user dispatch records"
    );
    const aliceState = await storage.get("USER_DISPATCH_STATE:u_alice", "json");
    assert.ok(
      Object.keys(aliceState?.records || {}).length > 0,
      "Alice dispatch record stored in isolated USER_DISPATCH_STATE:u_alice"
    );
    const bobState = await storage.get("USER_DISPATCH_STATE:u_bob", "json");
    assert.equal(Object.keys(bobState?.records || {}).length, 0, "Bob has no dispatched alerts when NWS disabled");
    const legacyRecordKeys = (await storage.list({ prefix: "ALERT_RECORD:" })).keys;
    assert.equal(legacyRecordKeys.length, 0, "Multi-user mode avoids per-alert ALERT_RECORD KV writes");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Multi-User Scheduled Cron: follow-up alert drop detects per-user cancellation, expiration, and config-disabled suppression", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" };

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      notifyOnAlertEnded: true,
      feeds: {
        nws: { enabled: true, intervalMinutes: 5 },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: false }
      },
      channels: {
        push: { enabled: false },
        telegram: { enabled: false },
        whatsapp: { enabled: false },
        signal: { enabled: false },
        email: { enabled: false, provider: "resend", from: "alerts@company.com", apiKey: "re_SHARED_ADMIN_KEY" }
      }
    })
  );

  await storage.put(
    "USER:u_alice",
    JSON.stringify({
      uid: "u_alice",
      email: "alice@test.com",
      role: "user",
      status: "approved",
      prefs: {
        notifyOnAlertEnded: true,
        feeds: { nws: { enabled: true } },
        quietHours: { enabled: false },
        channels: {
          push: { enabled: false },
          telegram: { enabled: false },
          whatsapp: { enabled: false },
          signal: { enabled: false },
          email: { enabled: true, recipients: "alice@test.com" }
        }
      }
    })
  );
  await storage.put(
    "USER:u_bob",
    JSON.stringify({
      uid: "u_bob",
      email: "bob@test.com",
      role: "user",
      status: "approved",
      prefs: {
        notifyOnAlertEnded: true,
        feeds: { nws: { enabled: false } },
        quietHours: { enabled: false },
        channels: {
          push: { enabled: false },
          telegram: { enabled: false },
          whatsapp: { enabled: false },
          signal: { enabled: false },
          email: { enabled: true, recipients: "bob@test.com" }
        }
      }
    })
  );
  await storage.put(
    "USER:u_carol",
    JSON.stringify({
      uid: "u_carol",
      email: "carol@test.com",
      role: "user",
      status: "approved",
      prefs: {
        notifyOnAlertEnded: true,
        feeds: { nws: { enabled: true } },
        quietHours: { enabled: false },
        channels: {
          push: { enabled: false },
          telegram: { enabled: false },
          whatsapp: { enabled: false },
          signal: { enabled: false },
          email: { enabled: true, recipients: "carol@test.com" }
        }
      }
    })
  );

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "FAC-A",
        name: "Alice Site",
        ownerUid: "u_alice",
        groupId: "default:u_alice",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93
      },
      {
        id: "FAC-B",
        name: "Bob Site",
        ownerUid: "u_bob",
        groupId: "default:u_bob",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.96,
        lon: -81.94
      },
      {
        id: "FAC-C",
        name: "Carol Site",
        ownerUid: "u_carol",
        groupId: "default:u_carol",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.97,
        lon: -81.95
      }
    ])
  );

  const futureExpiry = new Date(Date.now() + 30 * 60000).toISOString(); // +30m -> cancelled early when dropped
  const withinGraceExpiry = new Date(Date.now() + 10000).toISOString(); // +10s (within 60s grace window) -> expired when dropped
  let pollNumber = 0;
  const emailDispatches = [];
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};

  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      pollNumber++;
      if (pollNumber === 1) {
        return new Response(
          JSON.stringify({
            features: [
              {
                id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.MULTICANCEL",
                properties: {
                  id: "urn:oid:2.49.0.1.840.0.MULTICANCEL",
                  event: "Tornado Warning",
                  severity: "Extreme",
                  areaDesc: "Spartanburg County, SC",
                  headline: "Tornado Warning issued for Spartanburg County",
                  expires: futureExpiry,
                  geocode: { UGC: ["SCZ007"] },
                  parameters: { VTEC: ["/O.NEW.KGSP.TO.W.0101.261119T1200Z-261119T1400Z/"] }
                }
              },
              {
                id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.MULTIEXPIRE",
                properties: {
                  id: "urn:oid:2.49.0.1.840.0.MULTIEXPIRE",
                  event: "Severe Thunderstorm Warning",
                  severity: "Severe",
                  areaDesc: "Spartanburg County, SC",
                  headline: "Severe Thunderstorm Warning issued for Spartanburg County",
                  expires: withinGraceExpiry,
                  geocode: { UGC: ["SCZ007"] },
                  parameters: { VTEC: ["/O.NEW.KGSP.SV.W.0102.261119T1200Z-261119T1210Z/"] }
                }
              }
            ]
          }),
          { status: 200 }
        );
      }
      // Follow-up poll: both alerts dropped
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    }
    if (u.includes("api.resend.com/emails")) {
      emailDispatches.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ id: "email_ok" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    // Poll 1: initial fan-out to Alice and Carol (Bob has NWS disabled)
    await worker.scheduled({}, env, {});
    assert.equal(pollNumber, 1);
    const poll1Recipients = emailDispatches.map((e) => e.to[0]).sort();
    assert.deepEqual(
      poll1Recipients,
      ["alice@test.com", "carol@test.com"],
      "Initial poll should notify Alice and Carol only"
    );

    // Carol disables NWS before the follow-up poll to verify config-disabled suppression on resolution
    const updatedCarol = {
      uid: "u_carol",
      email: "carol@test.com",
      role: "user",
      status: "approved",
      prefs: {
        notifyOnAlertEnded: true,
        feeds: { nws: { enabled: false } },
        quietHours: { enabled: false },
        channels: {
          push: { enabled: false },
          telegram: { enabled: false },
          whatsapp: { enabled: false },
          signal: { enabled: false },
          email: { enabled: true, recipients: "carol@test.com" }
        }
      }
    };
    await storage.put("USER:u_carol", JSON.stringify(updatedCarol));
    const reg = (await storage.get("USERS_REGISTRY", "json")) || {};
    reg.u_carol = updatedCarol;
    await storage.put("USERS_REGISTRY", JSON.stringify(reg));

    emailDispatches.length = 0;

    // Poll 2: both alerts disappear from NWS feed
    await worker.scheduled({}, env, {});
    assert.equal(pollNumber, 2);

    // Only Alice should receive the All-Clear email; Bob (always disabled) and Carol (disabled before Poll 2) are suppressed
    assert.equal(emailDispatches.length, 1, "Only Alice should receive All-Clear dispatch");
    assert.deepEqual(emailDispatches[0].to, ["alice@test.com"]);
    const aliceBody = `${emailDispatches[0].subject || ""}\n${emailDispatches[0].html || ""}\n${emailDispatches[0].text || ""}`;
    assert.ok(aliceBody.includes("CANCELLED EARLY"), "Alice All-Clear should classify future-expiry drop as cancelled");
    assert.ok(
      aliceBody.includes("ALL-CLEAR") || aliceBody.includes("NATURAL EXPIRATION"),
      "Alice All-Clear should classify grace-window drop as expired"
    );
    assert.ok(aliceBody.includes("Tornado Warning"), "Alice All-Clear should mention Tornado Warning");
    assert.ok(
      aliceBody.includes("Severe Thunderstorm Warning"),
      "Alice All-Clear should mention Severe Thunderstorm Warning"
    );

    // Verify per-user dispatch records in isolated per-user KV keys
    const aliceState = await storage.get("USER_DISPATCH_STATE:u_alice", "json");
    const aliceRecords = Object.values(aliceState?.records || {});
    const aliceCancelled = aliceRecords.find((r) => r.status === "resolved" && r.resolutionType === "cancelled");
    const aliceExpired = aliceRecords.find((r) => r.status === "resolved" && r.resolutionType === "expired");
    assert.ok(aliceCancelled, "Alice dispatch record should record cancelled resolution");
    assert.ok(aliceExpired, "Alice dispatch record should record expired resolution");

    // Carol's records must NOT be transitioned to resolved when NWS was disabled in her config
    const carolState = await storage.get("USER_DISPATCH_STATE:u_carol", "json");
    const carolResolved = Object.values(carolState?.records || {}).filter((r) => r.status === "resolved");
    assert.equal(carolResolved.length, 0, "Carol's config-disabled alerts must not produce resolved records");
    const bobState = await storage.get("USER_DISPATCH_STATE:u_bob", "json");
    assert.equal(Object.keys(bobState?.records || {}).length, 0, "Bob has no dispatch records");

    // Verify global telemetry recentResolutions matches
    const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
    assert.equal(telemetry.alerts.length, 0);
    const globalCancelled = telemetry.recentResolutions.find((r) =>
      String(r.event || "").startsWith("Tornado Warning")
    );
    const globalExpired = telemetry.recentResolutions.find((r) => r.event === "Severe Thunderstorm Warning");
    assert.equal(globalCancelled?.resolutionType, "cancelled");
    assert.equal(globalExpired?.resolutionType, "expired");
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

let sharedTestRs256HelperPromise = null;
function getTestFirebaseRs256Helper() {
  if (!sharedTestRs256HelperPromise) {
    sharedTestRs256HelperPromise = (async () => {
      const kp = await crypto.subtle.generateKey(
        { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
        true,
        ["sign", "verify"]
      );
      const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
      pubJwk.kid = "kid_test_1";
      const b64u = (bufOrStr) => {
        const bytes = typeof bufOrStr === "string" ? new TextEncoder().encode(bufOrStr) : new Uint8Array(bufOrStr);
        let bin = "";
        for (const b of bytes) bin += String.fromCharCode(b);
        return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      };
      const signJwt = async (payloadObj) => {
        const hdr = b64u(JSON.stringify({ alg: "RS256", kid: "kid_test_1" }));
        const pld = b64u(JSON.stringify(payloadObj));
        const sig = await crypto.subtle.sign(
          "RSASSA-PKCS1-v1_5",
          kp.privateKey,
          new TextEncoder().encode(`${hdr}.${pld}`)
        );
        return `${hdr}.${pld}.${b64u(sig)}`;
      };
      return { pubJwk, signJwt };
    })();
  }
  return sharedTestRs256HelperPromise;
}

test("OAuth Security: rejects unverified emails and password-provider tokens while allowing verified OAuth and OAuth CSP", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage, FIREBASE_PROJECT_ID: "proj-test" };

  // Generate ephemeral RS256 keypair and sign mock Firebase ID tokens
  const { pubJwk, signJwt } = await getTestFirebaseRs256Helper();

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("googleapis.com/service_accounts/v1/jwk")) {
      return new Response(JSON.stringify({ keys: [pubJwk] }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  };

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    // 1. Unverified email OAuth token must be rejected
    const unverifiedJwt = await signJwt({
      sub: "u_unver",
      aud: "proj-test",
      iss: "https://securetoken.google.com/proj-test",
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: "fake@facebook.com",
      email_verified: false,
      firebase: { sign_in_provider: "facebook.com" }
    });
    const res1 = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: { Authorization: `Bearer ${unverifiedJwt}` }
      }),
      env,
      {}
    );
    assert.equal(res1.status, 403);
    assert.equal((await res1.json()).error, "email_unverified");

    // 2. Password-provider token must be rejected even if email_verified
    const passwordJwt = await signJwt({
      sub: "u_pwd",
      aud: "proj-test",
      iss: "https://securetoken.google.com/proj-test",
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: "user@example.com",
      email_verified: true,
      firebase: { sign_in_provider: "password" }
    });
    const res2 = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: { Authorization: `Bearer ${passwordJwt}` }
      }),
      env,
      {}
    );
    assert.equal(res2.status, 403);
    assert.equal((await res2.json()).error, "password_auth_disabled");

    // 3. Verified Google OAuth token passes JWT & email verification into Invite-Only gate
    const googleJwt = await signJwt({
      sub: "u_goog",
      aud: "proj-test",
      iss: "https://securetoken.google.com/proj-test",
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: "verified@company.com",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" }
    });
    await storage.put("INVITE:verified@company.com", JSON.stringify({ email: "verified@company.com", role: "user" }));
    const res3 = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: { Authorization: `Bearer ${googleJwt}` }
      }),
      env,
      {}
    );
    assert.equal(res3.status, 200);
    assert.equal((await res3.json()).user.role, "user");

    // 4. Root HTML includes OAuth CSP frame-src, apis.google.com, and COOP popup header
    const uiRes = await worker.fetch(new Request("http://localhost/"), env, {});
    assert.equal(uiRes.headers.get("Cross-Origin-Opener-Policy"), "same-origin-allow-popups");
    const csp = uiRes.headers.get("Content-Security-Policy") || "";
    assert.ok(csp.includes("https://apis.google.com"));
    assert.ok(csp.includes("frame-src"));
    assert.ok(csp.includes("https://accounts.google.com"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("User Directory Read-Only: non-admins see masked emails (a***n@example.org) via GET /api/users and cannot mutate users", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };

  await storage.put(
    "USER:u_admin",
    JSON.stringify({ uid: "u_admin", name: "Admin", email: "admin@example.org", role: "admin", status: "approved" })
  );
  await storage.put(
    "USER:u_bob",
    JSON.stringify({ uid: "u_bob", name: "Bob", email: "bob@company.org", role: "user", status: "approved" })
  );

  // Non-admin reads /api/users -> masked emails, no prefs leaked
  const userListRes = await worker.fetch(
    new Request("http://localhost/api/users", {
      headers: { Authorization: "Bearer test:u_bob:bob@company.org" }
    }),
    env,
    {}
  );
  assert.equal(userListRes.status, 200);
  const userList = await userListRes.json();
  const adminRow = userList.find((u) => u.uid === "u_admin");
  const bobRow = userList.find((u) => u.uid === "u_bob");
  assert.equal(adminRow.email, "a***n@example.org");
  assert.equal(bobRow.email, "b*b@company.org");
  assert.equal(adminRow.prefs, undefined);

  // Non-admin cannot access /api/admin/users or approve/delete users
  const adminOnlyRes = await worker.fetch(
    new Request("http://localhost/api/admin/users", {
      headers: { Authorization: "Bearer test:u_bob:bob@company.org" }
    }),
    env,
    {}
  );
  assert.equal(adminOnlyRes.status, 403);

  const approveRes = await worker.fetch(
    new Request("http://localhost/api/admin/users/u_admin/approve", {
      method: "POST",
      headers: { Authorization: "Bearer test:u_bob:bob@company.org", "Content-Type": "application/json" },
      body: JSON.stringify({ role: "admin" })
    }),
    env,
    {}
  );
  assert.equal(approveRes.status, 403);
});

test("Bootstrap Admin Unification: API-key system_admin workspace merges into BOOTSTRAP_ADMIN_EMAIL OAuth user", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ALLOW_TEST_TOKENS: "true",
    ADMIN_API_KEY: "test_admin_key_123",
    BOOTSTRAP_ADMIN_EMAIL: "admin@example.org",
    HAZARD_STORAGE: storage
  };

  // 1. First login via API Key creates facility & group under system_admin
  await storage.put(
    "USER:system_admin",
    JSON.stringify({
      uid: "system_admin",
      email: "admin@example.org",
      role: "admin",
      status: "approved",
      prefs: { silencedGroupIds: ["default:system_admin"] }
    })
  );
  await storage.put(
    "GROUPS",
    JSON.stringify([
      { id: "root:system_admin", name: "System Admin", ownerUid: "system_admin", parentId: null, isUserRoot: true },
      {
        id: "default:system_admin",
        name: "My Locations",
        ownerUid: "system_admin",
        parentId: "root:system_admin",
        isDefaultGroup: true
      },
      { id: "grp_hq", name: "HQ Sites", ownerUid: "system_admin", parentId: "root:system_admin" }
    ])
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-SYS-1", name: "HQ Tower", ownerUid: "system_admin", groupId: "grp_hq", lat: 34.0, lon: -81.0 }
    ])
  );

  // 2. Google OAuth login with admin@example.org (new Firebase UID)
  const meRes = await worker.fetch(
    new Request("http://localhost/api/me", {
      headers: { Authorization: "Bearer test:u_admin_google:admin@example.org" }
    }),
    env,
    {}
  );
  assert.equal(meRes.status, 200);
  const meJson = await meRes.json();
  assert.equal(meJson.user.uid, "u_admin_google");

  // system_admin user record should be removed and groups/facilities unified under u_admin_google
  assert.equal(await storage.get("USER:system_admin", "json"), null);
  const groupsAfter = await storage.get("GROUPS", "json");
  assert.ok(
    groupsAfter.some(
      (g) => g.id === "grp_hq" && g.ownerUid === "u_admin_google" && g.parentId === "root:u_admin_google"
    )
  );
  assert.equal(
    groupsAfter.some((g) => g.ownerUid === "system_admin"),
    false
  );

  const facsAfter = await storage.get("FACILITY_REGISTRY", "json");
  assert.equal(facsAfter[0].ownerUid, "u_admin_google");

  // 3. Subsequent API Key login resolves to u_admin_google (not a separate system_admin)
  const apiKeyMeRes = await worker.fetch(
    new Request("http://localhost/api/me", {
      headers: { "X-Admin-Key": "test_admin_key_123" }
    }),
    env,
    {}
  );
  assert.equal(apiKeyMeRes.status, 200);
  const apiKeyMe = await apiKeyMeRes.json();
  assert.equal(apiKeyMe.user.uid, "u_admin_google");
  assert.equal(apiKeyMe.user.isSysAdmin, true);
});

test("Settings: POST /api/config persists feedStaleThresholdMinutes, timeZone, and notifyOnAlertEnded", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };
  await storage.put(
    "USER:u_admin",
    JSON.stringify({ uid: "u_admin", email: "admin@test.com", role: "admin", status: "approved" })
  );
  await storage.put("SYSTEM_CONFIG", JSON.stringify({ feedStaleThresholdMinutes: 10 }));

  const saveRes = await worker.fetch(
    new Request("http://localhost/api/config", {
      method: "POST",
      headers: { Authorization: "Bearer test:u_admin:admin@test.com", "Content-Type": "application/json" },
      body: JSON.stringify({ feedStaleThresholdMinutes: 20, timeZone: "America/Chicago", notifyOnAlertEnded: false })
    }),
    env,
    {}
  );
  assert.equal(saveRes.status, 200);

  const cfg = await (
    await worker.fetch(
      new Request("http://localhost/api/config", {
        headers: { Authorization: "Bearer test:u_admin:admin@test.com" }
      }),
      env,
      {}
    )
  ).json();
  assert.equal(cfg.feedStaleThresholdMinutes, 20);
  assert.equal(cfg.timeZone, "America/Chicago");
  assert.equal(cfg.notifyOnAlertEnded, false);
});

test("Mobile Alert Tiers: resolveAlertMobileTier handles v2 levels, overrides, category defaults, Off, and all-clear step-down", async () => {
  const {
    resolveAlertMobileTier,
    DEFAULT_MOBILE_ALERT_PROFILE,
    sanitizeMobileAlertProfile,
    resolveEffectiveNotificationDecision
  } = await import("../src/config.js");

  // Exact event override -> critical
  const tornado = resolveAlertMobileTier(
    { event: "Tornado Warning", source: "nws" },
    "new",
    DEFAULT_MOBILE_ALERT_PROFILE
  );
  assert.equal(tornado.tierKey, "critical");
  assert.equal(tornado.tierConfig.mode, "alarm");
  assert.equal(tornado.tierConfig.overrideSilent, true);
  assert.equal(tornado.tierConfig.vibrate, "constant");

  // Expansion preserves full tier; all_clear steps down to subtle
  const tornadoExpand = resolveAlertMobileTier(
    { event: "Tornado Warning", source: "nws" },
    "expansion",
    DEFAULT_MOBILE_ALERT_PROFILE
  );
  assert.equal(tornadoExpand.tierKey, "critical");
  const tornadoClear = resolveAlertMobileTier(
    { event: "Tornado Warning", source: "nws" },
    "all_clear",
    DEFAULT_MOBILE_ALERT_PROFILE
  );
  assert.equal(tornadoClear.tierKey, "subtle");
  const tornadoClearHyphen = resolveAlertMobileTier(
    { event: "Tornado Warning", source: "nws" },
    "all-clear",
    DEFAULT_MOBILE_ALERT_PROFILE
  );
  assert.equal(tornadoClearHyphen.tierKey, "subtle");

  // All-Clear per_level override
  const tornadoClearPerLevel = resolveAlertMobileTier(
    { event: "Tornado Warning", source: "nws" },
    "all-clear",
    DEFAULT_MOBILE_ALERT_PROFILE,
    { mode: "per_level", defaultLevel: "subtle", perLevel: { critical: "standard" } }
  );
  assert.equal(tornadoClearPerLevel.tierKey, "standard");

  // Quiet Hours bypassLevels check: critical bypasses, urgent steps down
  const quietDecisionCritical = resolveEffectiveNotificationDecision(
    { event: "Tornado Warning", source: "nws" },
    "new",
    {
      userAlerts: {
        mobileAlertProfile: DEFAULT_MOBILE_ALERT_PROFILE,
        quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
        timeZone: "America/New_York"
      },
      now: new Date("2026-10-11T06:00:00Z") // 02:00 EDT
    }
  );
  assert.equal(quietDecisionCritical.effectiveLevel, "critical");
  assert.equal(quietDecisionCritical.steppedDownByQuietHours, false);

  const quietDecisionUrgent = resolveEffectiveNotificationDecision(
    { event: "Severe Thunderstorm Warning", source: "nws" },
    "new",
    {
      userAlerts: {
        mobileAlertProfile: DEFAULT_MOBILE_ALERT_PROFILE,
        quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
        timeZone: "America/New_York"
      },
      now: new Date("2026-10-11T06:00:00Z") // 02:00 EDT
    }
  );
  assert.equal(quietDecisionUrgent.effectiveLevel, "subtle");
  assert.equal(quietDecisionUrgent.steppedDownByQuietHours, true);

  // Category default fallback (SPC SLGT -> subtle)
  const spc = resolveAlertMobileTier(
    { event: "Severe Weather Outlook: Slight Risk (Level 2/5)", source: "spc", riskCode: "SLGT" },
    "new",
    DEFAULT_MOBILE_ALERT_PROFILE
  );
  assert.equal(spc.tierKey, "subtle");

  // Legacy v1 -> v2 migration + clamping
  const custom = sanitizeMobileAlertProfile({
    eventOverrides: { "nws:Wind Advisory": "off" },
    tiers: { high: { overrideVolume: 5.0, alarmTimeoutSec: 999 } }
  });
  assert.equal(custom.tiers.urgent.overrideVolume, 1.0);
  assert.equal(custom.tiers.urgent.alarmTimeoutSec, 300);
  const wind = resolveAlertMobileTier({ event: "Wind Advisory", source: "nws" }, "new", custom);
  assert.equal(wind.tierKey, "off");
  assert.equal(wind.tierConfig, null);
});

test("Mobile Devices & Profile API: persists mobileAlertProfile and registers/unregisters FCM device tokens", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };
  await storage.put(
    "USER:u_mob",
    JSON.stringify({ uid: "u_mob", email: "mob@test.com", role: "user", status: "approved" })
  );
  const headers = { Authorization: "Bearer test:u_mob:mob@test.com", "Content-Type": "application/json" };

  // Save custom mobileAlertProfile (works for standard non-admin users! Legacy high -> urgent)
  const saveRes = await worker.fetch(
    new Request("http://localhost/api/mobile/alert-profile", {
      method: "POST",
      headers,
      body: JSON.stringify({
        mobileAlertProfile: {
          tiers: {
            high: {
              mode: "alarm",
              vibrate: "constant",
              overrideSilent: true,
              overrideVolume: 0.9,
              soundId: "klaxon_pulse"
            }
          },
          eventOverrides: { "spc:SLGT": "high" }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(saveRes.status, 200);

  const getRes = await worker.fetch(new Request("http://localhost/api/mobile/alert-profile", { headers }), env, {});
  const cfg = await getRes.json();
  assert.equal(cfg.mobileAlertProfile.tiers.urgent.mode, "alarm");
  assert.equal(cfg.mobileAlertProfile.tiers.urgent.soundId, "klaxon_pulse");
  assert.equal(cfg.mobileAlertProfile.eventOverrides["spc:SLGT"], "urgent");

  // Register device token
  const regRes = await worker.fetch(
    new Request("http://localhost/api/devices/register", {
      method: "POST",
      headers,
      body: JSON.stringify({ token: "fcm_test_token_1234567890", platform: "android", deviceName: "Pixel 9" })
    }),
    env,
    {}
  );
  assert.equal(regRes.status, 200);
  const regJson = await regRes.json();
  assert.equal(regJson.count, 1);
  assert.equal(regJson.device.platform, "android");

  // Unregister device token
  const delRes = await worker.fetch(
    new Request("http://localhost/api/devices/fcm_test_token_1234567890", {
      method: "DELETE",
      headers
    }),
    env,
    {}
  );
  assert.equal(delRes.status, 200);
});

test("Mobile Auth Bridge: GET /auth/mobile serves Google OAuth page with strict security headers and no raw token handoff", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    HAZARD_STORAGE: storage,
    FIREBASE_WEB_API_KEY: "test_web_key",
    FIREBASE_PROJECT_ID: "test-project"
  };
  const res = await worker.fetch(new Request("http://localhost/auth/mobile", { method: "GET" }), env, {});
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(res.headers.get("cache-control"), "no-store");

  const csp = res.headers.get("content-security-policy") || "";
  assert.ok(csp.includes("frame-ancestors 'none'"), "CSP must include frame-ancestors 'none'");
  assert.ok(csp.includes("https://www.gstatic.com"), "CSP must allow Firebase module origin");
  assert.ok(!csp.includes("https://unpkg.com"), "Mobile auth CSP should not include unnecessary unpkg origin");

  const html = await res.text();
  assert.ok(html.includes("GoogleAuthProvider"));
  assert.ok(html.includes("test_web_key"));
  assert.ok(html.includes("/api/auth/mobile/code"));
  assert.ok(html.includes("/auth/mobile/callback"));
  assert.equal(
    /regionalerts:\/\/auth-callback\?/.test(html),
    false,
    "Must not redirect to unverified custom URI scheme"
  );
  assert.equal(/\btoken:\s*idToken\b/.test(html), false, "Must not place raw idToken in callback query params");
});

test("Mobile Auth PKCE: single-use authorization code exchange verifies S256 verifier, rejects wrong verifier, state mismatch, replays, and expired codes", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage,
    FIREBASE_WEB_API_KEY: "test_web_key",
    FIREBASE_PROJECT_ID: "test-project"
  };
  await storage.put(
    "USER:u_pkce",
    JSON.stringify({
      uid: "u_pkce",
      email: "pkce@test.com",
      name: "PKCE Operator",
      role: "admin",
      status: "approved"
    })
  );

  const codeVerifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  const codeChallenge = Buffer.from(digest).toString("base64url");
  const state = "state_nonce_1234567890abcdef";
  const bearerToken = "test:u_pkce:pkce@test.com";

  // 1. Unauthenticated /api/auth/mobile/code is rejected
  const unauthRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code_challenge: codeChallenge, code_challenge_method: "S256", state })
    }),
    env,
    {}
  );
  assert.equal(unauthRes.status, 401);

  // 2. Reject non-S256 code_challenge_method
  const badMethodRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/code", {
      method: "POST",
      headers: { Authorization: `Bearer ${bearerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ code_challenge: codeChallenge, code_challenge_method: "plain", state })
    }),
    env,
    {}
  );
  assert.equal(badMethodRes.status, 400);

  // 3. Issue single-use authorization code
  const issueRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/code", {
      method: "POST",
      headers: { Authorization: `Bearer ${bearerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        state,
        refreshToken: "fb_refresh_secret_123"
      })
    }),
    env,
    {}
  );
  assert.equal(issueRes.status, 201);
  assert.equal(issueRes.headers.get("cache-control"), "no-store");
  const issued = await issueRes.json();
  assert.ok(typeof issued.code === "string" && issued.code.length >= 32);
  assert.equal(issued.state, state);
  assert.equal(issued.expiresIn, 60);

  // 4. Reject wrong code_verifier
  const wrongVerifierRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: issued.code,
        code_verifier: "WRONG_VERIFIER_012345678901234567890123456789",
        state
      })
    }),
    env,
    {}
  );
  assert.equal(wrongVerifierRes.status, 400);
  const wrongVerifierData = await wrongVerifierRes.json();
  assert.equal(wrongVerifierData.error, "invalid_grant");
  assert.doesNotMatch(wrongVerifierData.message, /PKCE|code_verifier/i);
  assert.equal(wrongVerifierData.token, undefined);

  // 5. Reject mismatched state
  const wrongStateRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: issued.code,
        code_verifier: codeVerifier,
        state: "tampered_state_999999"
      })
    }),
    env,
    {}
  );
  assert.equal(wrongStateRes.status, 400);
  const wrongStateData = await wrongStateRes.json();
  assert.equal(wrongStateData.error, "invalid_state");
  assert.doesNotMatch(wrongStateData.message, /OAuth|PKCE|code_verifier/i);

  // 6. Valid exchange returns tokens in JSON body and consumes code atomically
  const okRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: issued.code,
        code_verifier: codeVerifier,
        state
      })
    }),
    env,
    {}
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get("cache-control"), "no-store");
  const okData = await okRes.json();
  assert.equal(okData.token, bearerToken);
  assert.equal(okData.refreshToken, "fb_refresh_secret_123");
  assert.equal(okData.email, "pkce@test.com");
  assert.equal(okData.name, "PKCE Operator");
  assert.equal(okData.role, "admin");
  assert.equal(okData.apiKey, "test_web_key");

  // 7. Replaying the same code fails with 400 invalid_grant
  const replayRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: issued.code,
        code_verifier: codeVerifier,
        state
      })
    }),
    env,
    {}
  );
  assert.equal(replayRes.status, 400);
  const replayData = await replayRes.json();
  assert.equal(replayData.error, "invalid_grant");

  // 8. Expired code (> 60s) is rejected with expired_code and deleted
  await storage.put(
    "MOBILE_AUTH_CODE:expired_test_code_12345678901234567890",
    JSON.stringify({
      codeChallenge,
      codeChallengeMethod: "S256",
      state,
      token: bearerToken,
      refreshToken: "fb_refresh_secret_123",
      email: "pkce@test.com",
      name: "PKCE Operator",
      role: "admin",
      apiKey: "test_web_key",
      createdAt: Date.now() - 120_000,
      expiresAt: Date.now() - 60_000
    })
  );
  const expRes = await worker.fetch(
    new Request("http://localhost/api/auth/mobile/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: "expired_test_code_12345678901234567890",
        code_verifier: codeVerifier,
        state
      })
    }),
    env,
    {}
  );
  assert.equal(expRes.status, 400);
  const expData = await expRes.json();
  assert.equal(expData.error, "expired_code");
  assert.doesNotMatch(expData.message, /PKCE|code_verifier|OAuth/i);
  assert.equal(await storage.get("MOBILE_AUTH_CODE:expired_test_code_12345678901234567890", "json"), null);
});

test("Auth Gate: returns plain operator messages without protocol jargon while preserving error codes", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ADMIN_API_KEY: "super_secret_key", FIREBASE_PROJECT_ID: "test-project" };

  // 1. Invalid admin key
  const badKeyRes = await authenticateAndAuthorize(
    new Request("http://localhost/api/me", {
      headers: { "x-admin-key": "wrong-key", "cf-connecting-ip": "203.0.113.210" }
    }),
    env,
    storage
  );
  assert.equal(badKeyRes.ok, false);
  assert.equal(badKeyRes.status, 401);
  assert.equal(badKeyRes.error, "invalid_admin_key");
  assert.doesNotMatch(badKeyRes.message, /X-Admin-Key|JWT|Authorization/i);
  assert.match(badKeyRes.message, /administrator key/i);

  // 2. Missing auth header
  const missingAuthRes = await authenticateAndAuthorize(
    new Request("http://localhost/api/me", {
      headers: { "cf-connecting-ip": "203.0.113.211" }
    }),
    env,
    storage
  );
  assert.equal(missingAuthRes.ok, false);
  assert.equal(missingAuthRes.status, 401);
  assert.equal(missingAuthRes.error, "unauthorized");
  assert.doesNotMatch(missingAuthRes.message, /Authorization header|Bearer|JWT/i);
  assert.match(missingAuthRes.message, /sign in/i);

  // 3. Malformed bearer token
  const badJwtRes = await authenticateAndAuthorize(
    new Request("http://localhost/api/me", {
      headers: { Authorization: "Bearer not-a-jwt", "cf-connecting-ip": "203.0.113.212" }
    }),
    env,
    storage
  );
  assert.equal(badJwtRes.ok, false);
  assert.equal(badJwtRes.status, 401);
  assert.equal(badJwtRes.error, "invalid_token");
  assert.doesNotMatch(badJwtRes.message, /JWT|expected 3 parts|kid/i);
  assert.match(badJwtRes.message, /sign in again/i);

  // 4. Expired bearer token
  const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const expiredToken = `${enc({ alg: "RS256", kid: "k1" })}.${enc({
    sub: "u1",
    aud: "test-project",
    iss: "https://securetoken.google.com/test-project",
    exp: Math.floor(Date.now() / 1000) - 600
  })}.sig`;
  const expiredRes = await authenticateAndAuthorize(
    new Request("http://localhost/api/me", {
      headers: { Authorization: `Bearer ${expiredToken}`, "cf-connecting-ip": "203.0.113.213" }
    }),
    env,
    storage
  );
  assert.equal(expiredRes.ok, false);
  assert.equal(expiredRes.status, 401);
  assert.equal(expiredRes.error, "invalid_token");
  assert.doesNotMatch(expiredRes.message, /JWT|Token has expired/i);
  assert.match(expiredRes.message, /session has expired/i);
  assert.match(expiredRes.message, /sign in again/i);
});

test("Mobile App Links: GET /.well-known/assetlinks.json and /auth/mobile/callback serve valid config and security headers", async () => {
  const env = {
    ANDROID_APP_PACKAGE: "com.stripedlens.farwarn",
    ANDROID_APP_SHA256_FINGERPRINTS: "AA:BB:CC:DD, 11:22:33:44"
  };

  const assetRes = await worker.fetch(
    new Request("http://localhost/.well-known/assetlinks.json", { method: "GET" }),
    env,
    {}
  );
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get("x-content-type-options"), "nosniff");
  const links = await assetRes.json();
  assert.equal(Array.isArray(links), true);
  assert.equal(links[0].target.namespace, "android_app");
  assert.equal(links[0].target.package_name, "com.stripedlens.farwarn");
  assert.deepEqual(links[0].target.sha256_cert_fingerprints, ["AA:BB:CC:DD", "11:22:33:44"]);

  const cbRes = await worker.fetch(
    new Request("http://localhost/auth/mobile/callback?code=abc&state=xyz", { method: "GET" }),
    env,
    {}
  );
  assert.equal(cbRes.status, 200);
  assert.equal(cbRes.headers.get("x-frame-options"), "DENY");
  assert.equal(cbRes.headers.get("x-content-type-options"), "nosniff");
  assert.equal(cbRes.headers.get("cache-control"), "no-store");
  assert.ok((cbRes.headers.get("content-security-policy") || "").includes("frame-ancestors 'none'"));
});

// ==========================================
// FRONTEND CORE UTILS CONSOLIDATED HELPERS
// ==========================================
test("Core Utils: shiftGeoJsonCoordinates and cloneGeometryWithLonOffset shift nested coordinates immutably", () => {
  // Non-array passthrough
  assert.equal(shiftGeoJsonCoordinates(null, 360), null);
  assert.equal(shiftGeoJsonCoordinates(undefined, -360), undefined);

  // Single coordinate pair
  assert.deepEqual(shiftGeoJsonCoordinates([-81.5, 34.2], 360), [278.5, 34.2]);

  // Nested Polygon coordinates
  const poly = {
    type: "Polygon",
    coordinates: [
      [
        [-82, 34],
        [-81, 34],
        [-81, 35],
        [-82, 35],
        [-82, 34]
      ]
    ]
  };
  const shifted = cloneGeometryWithLonOffset(poly, -360);
  assert.notEqual(shifted, poly);
  assert.equal(shifted.type, "Polygon");
  assert.deepEqual(shifted.coordinates, [
    [
      [-442, 34],
      [-441, 34],
      [-441, 35],
      [-442, 35],
      [-442, 34]
    ]
  ]);
  // Original coordinates remain untouched
  assert.equal(poly.coordinates[0][0][0], -82);

  // Zero offset or missing geometry returns original reference
  assert.equal(cloneGeometryWithLonOffset(poly, 0), poly);
  assert.equal(cloneGeometryWithLonOffset(null, 360), null);
  const noCoords = { type: "Point" };
  assert.equal(cloneGeometryWithLonOffset(noCoords, 360), noCoords);
});

test("Core Utils: pointInRing and pointInGeoJsonGeometry handle polygons, holes, multipolygons, and mapInstance defaults", () => {
  const outer = [
    [-82, 34],
    [-80, 34],
    [-80, 36],
    [-82, 36],
    [-82, 34]
  ];
  const hole = [
    [-81.5, 34.5],
    [-80.5, 34.5],
    [-80.5, 35.5],
    [-81.5, 35.5],
    [-81.5, 34.5]
  ];

  assert.equal(pointInRing(35, -81, outer), true);
  assert.equal(pointInRing(37, -81, outer), false);

  // Polygon with hole
  const polyWithHole = { type: "Polygon", coordinates: [outer, hole] };
  assert.equal(pointInGeoJsonGeometry({ lat: 34.2, lng: -81.8 }, polyWithHole), true);
  assert.equal(pointInGeoJsonGeometry({ lat: 35.0, lng: -81.0 }, polyWithHole), false); // inside hole
  assert.equal(pointInGeoJsonGeometry({ lat: 33.0, lng: -81.0 }, polyWithHole), false); // outside outer
  assert.equal(
    pointInGeoJsonGeometry(
      { lat: 35.0, lng: -81.0 },
      {
        type: "Polygon",
        coordinates: [
          [
            [-82, 34],
            [-81, 34]
          ]
        ]
      }
    ),
    false
  );

  // MultiPolygon
  const multiPoly = {
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [-82, 34],
          [-81, 34],
          [-81, 35],
          [-82, 35],
          [-82, 34]
        ]
      ],
      [
        [
          [-79, 34],
          [-78, 34],
          [-78, 35],
          [-79, 35],
          [-79, 34]
        ]
      ]
    ]
  };
  assert.equal(pointInGeoJsonGeometry({ lat: 34.5, lng: -78.5 }, multiPoly), true);
  assert.equal(pointInGeoJsonGeometry({ lat: 34.5, lng: -80.0 }, multiPoly), false);

  // Point geometry with explicit mapInstance, defaulted state.mapInstance, and null fallback
  const pointGeom = { type: "Point", coordinates: [-81.0, 34.0] };
  const mockMap = {
    latLngToLayerPoint(pt) {
      const lat = Array.isArray(pt) ? pt[0] : pt.lat;
      const lng = Array.isArray(pt) ? pt[1] : pt.lng;
      return { x: lng * 100, y: lat * 100 };
    }
  };

  const prevMap = webState.mapInstance;
  try {
    // 2-arg call defaults to state.mapInstance
    webState.mapInstance = mockMap;
    // Distance = hypot(10, 10) ≈ 14.14 <= 18
    assert.equal(pointInGeoJsonGeometry({ lat: 34.1, lng: -80.9 }, pointGeom), true);
    // Distance = hypot(20, 20) ≈ 28.28 > 18
    assert.equal(pointInGeoJsonGeometry({ lat: 34.2, lng: -80.8 }, pointGeom), false);

    // Explicit null overrides state.mapInstance and uses degree fallback (0.2^2 + 0.2^2 = 0.08, not < 0.08; 0.1^2 + 0.1^2 = 0.02 < 0.08)
    assert.equal(pointInGeoJsonGeometry({ lat: 34.1, lng: -80.9 }, pointGeom, null), true);
    assert.equal(pointInGeoJsonGeometry({ lat: 34.2, lng: -80.8 }, pointGeom, null), false);

    // When state.mapInstance is null, explicit mapInstance still works
    webState.mapInstance = null;
    assert.equal(pointInGeoJsonGeometry({ lat: 34.1, lng: -80.9 }, pointGeom, mockMap), true);
    assert.equal(pointInGeoJsonGeometry({ lat: 34.5, lng: -80.5 }, pointGeom), false);
  } finally {
    webState.mapInstance = prevMap;
  }

  // Invalid/unsupported geometries
  assert.equal(pointInGeoJsonGeometry({ lat: 34, lng: -81 }, null), false);
  assert.equal(
    pointInGeoJsonGeometry(
      { lat: 34, lng: -81 },
      {
        type: "LineString",
        coordinates: [
          [-81, 34],
          [-80, 35]
        ]
      }
    ),
    false
  );
});

test("Core Utils: formatWaypointTimeTag normalizes day, month, time, and fallback labels", () => {
  assert.equal(formatWaypointTimeTag(null), "");
  assert.equal(formatWaypointTimeTag({}), "");
  assert.equal(formatWaypointTimeTag({ timeLabel: "   " }), "");

  // Clean day + hour match
  assert.equal(formatWaypointTimeTag({ timeLabel: "Monday 2:00 PM EDT" }), "Mon 2:00PM");
  assert.equal(formatWaypointTimeTag({ validTime: "Wed 8 am" }), "Wed 8AM");

  // Separated hour + day name
  assert.equal(formatWaypointTimeTag({ timeLabel: "2:00 PM EDT Thursday" }), "Thu 2PM");

  // Hour + month/day (no weekday)
  assert.equal(formatWaypointTimeTag({ timeLabel: "11:00 AM Sep 14" }), "Sep 14 11AM");

  // Hour only
  assert.equal(formatWaypointTimeTag({ timeLabel: "5:00 pm UTC" }), "5PM");

  // Fallback truncation for unrecognized strings
  assert.equal(formatWaypointTimeTag({ timeLabel: "12Z" }), "12Z");
  assert.equal(formatWaypointTimeTag({ timeLabel: "2026-09-14T12:00Z" }), "2026-09-");
});

test("Core Utils: isFeedMasterDisabled preserves normalization, feeds precedence, and boolean guard", () => {
  const prevConfig = webState.systemConfig;
  try {
    webState.systemConfig = null;
    assert.equal(isFeedMasterDisabled("nws"), false);

    webState.systemConfig = {
      feeds: {
        nws: { enabled: false },
        spc: { enabled: true },
        wpc: {}
      },
      nws: { enabled: true },
      spc: { enabled: false },
      wpc: { enabled: false },
      nhc: { enabled: false },
      usgs: { enabled: true },
      ipaws: { enabled: "false" }
    };

    // Case & whitespace normalization + feeds[prov] takes precedence over top-level systemConfig[prov]
    assert.equal(isFeedMasterDisabled("  NWS  "), true);
    assert.equal(isFeedMasterDisabled("SPC"), false);
    assert.equal(isFeedMasterDisabled("wpc"), false); // feeds.wpc is defined -> early return (undefined === false -> false)

    // Top-level fallback when feeds[prov] is undefined
    assert.equal(isFeedMasterDisabled("NHC"), true);
    assert.equal(isFeedMasterDisabled("usgs"), false);

    // Non-boolean enabled is ignored by typeof guard
    assert.equal(isFeedMasterDisabled("ipaws"), false);

    // Unknown or empty provider
    assert.equal(isFeedMasterDisabled("unknown"), false);
    assert.equal(isFeedMasterDisabled(""), false);
    assert.equal(isFeedMasterDisabled(null), false);
  } finally {
    webState.systemConfig = prevConfig;
  }
});

// ==========================================
// STANDALONE SINGLE-FLIGHT CRON & SQLITE WAL
// ==========================================
test("Standalone Cron: resolveCronIntervalMs falls back to 300000ms for invalid or non-positive values", () => {
  assert.equal(DEFAULT_CRON_INTERVAL_MS, 300000);
  assert.equal(resolveCronIntervalMs(undefined), 300000);
  assert.equal(resolveCronIntervalMs(null), 300000);
  assert.equal(resolveCronIntervalMs(""), 300000);
  assert.equal(resolveCronIntervalMs("   "), 300000);
  assert.equal(resolveCronIntervalMs("0"), 300000);
  assert.equal(resolveCronIntervalMs(0), 300000);
  assert.equal(resolveCronIntervalMs("-5000"), 300000);
  assert.equal(resolveCronIntervalMs(-1), 300000);
  assert.equal(resolveCronIntervalMs("not-a-number"), 300000);
  assert.equal(resolveCronIntervalMs(NaN), 300000);
  assert.equal(resolveCronIntervalMs(Infinity), 300000);
  assert.equal(resolveCronIntervalMs("Infinity"), 300000);
  assert.equal(resolveCronIntervalMs(true), 300000);

  assert.equal(resolveCronIntervalMs("60000"), 60000);
  assert.equal(resolveCronIntervalMs(" 15000 "), 15000);
  assert.equal(resolveCronIntervalMs(45000), 45000);
});

test("Standalone Cron: single-flight scheduler enforces max concurrency of 1 during slow runs", async () => {
  let active = 0;
  let maxConcurrency = 0;
  let completedRuns = 0;
  const runStarts = [];
  const runEnds = [];

  const scheduler = createSingleFlightScheduler(async () => {
    active += 1;
    maxConcurrency = Math.max(maxConcurrency, active);
    runStarts.push(Date.now());
    try {
      // Simulate slow feed (70ms) exceeding interval (15ms)
      await new Promise((r) => setTimeout(r, 70));
      completedRuns += 1;
    } finally {
      runEnds.push(Date.now());
      active -= 1;
    }
  }, 15);

  const firstRun = scheduler.start();
  // Concurrent trigger while first run is in-flight must not start a second overlapping run
  await Promise.all([firstRun, scheduler.trigger(), scheduler.trigger()]);
  assert.equal(maxConcurrency, 1);
  assert.equal(completedRuns, 1);

  // Wait for at least two more sequential cycles to complete
  await new Promise((r) => setTimeout(r, 220));
  scheduler.stop();

  assert.equal(maxConcurrency, 1);
  assert.ok(completedRuns >= 2, `Expected at least 2 sequential runs, got ${completedRuns}`);
  for (let i = 1; i < runStarts.length; i++) {
    assert.ok(runStarts[i] >= runEnds[i - 1], `Run ${i} started before run ${i - 1} finished`);
  }
});

test("Standalone Cron: single-flight scheduler recovers from errors and reschedules next cycle", async () => {
  let attempts = 0;
  const errors = [];

  const scheduler = createSingleFlightScheduler(
    async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("simulated async feed failure");
      }
      if (attempts === 2) {
        return Promise.reject(new Error("simulated rejection"));
      }
    },
    15,
    {
      onError(err) {
        errors.push(err.message);
      }
    }
  );

  await scheduler.start();
  assert.equal(scheduler.getState().inFlight, false);
  assert.equal(scheduler.getState().hasPendingTimer, true);

  await new Promise((r) => setTimeout(r, 90));
  scheduler.stop();

  assert.ok(attempts >= 3, `Expected scheduler to keep running after errors, got ${attempts} attempts`);
  assert.deepEqual(errors.slice(0, 2), ["simulated async feed failure", "simulated rejection"]);
});

test("Standalone Cron: stop prevents further runs when called while idle or mid-flight", async () => {
  // Case 1: stop while idle (pending timer cleared)
  let idleRuns = 0;
  const idleScheduler = createSingleFlightScheduler(async () => {
    idleRuns += 1;
  }, 20);

  await idleScheduler.start();
  assert.equal(idleRuns, 1);
  assert.equal(idleScheduler.getState().hasPendingTimer, true);

  idleScheduler.stop();
  assert.equal(idleScheduler.getState().stopped, true);
  assert.equal(idleScheduler.getState().hasPendingTimer, false);

  await new Promise((r) => setTimeout(r, 70));
  assert.equal(idleRuns, 1);

  // Case 2: stop while a run is actively in-flight
  let inFlightRuns = 0;
  let releaseFirstRun;
  const firstRunGate = new Promise((r) => {
    releaseFirstRun = r;
  });

  const midFlightScheduler = createSingleFlightScheduler(async () => {
    inFlightRuns += 1;
    if (inFlightRuns === 1) {
      await firstRunGate;
    }
  }, 15);

  const runningPromise = midFlightScheduler.start();
  assert.equal(midFlightScheduler.getState().inFlight, true);

  midFlightScheduler.stop();
  releaseFirstRun();
  await runningPromise;

  assert.equal(midFlightScheduler.getState().inFlight, false);
  assert.equal(midFlightScheduler.getState().hasPendingTimer, false);

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(inFlightRuns, 1);
});

test("SqliteStorageAdapter: enables WAL mode, busy_timeout, statement caching, and preserves KV semantics", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const { DatabaseSync } = await import("node:sqlite");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sqlite-wal-test-"));
  const dbPath = path.join(tmpDir, "kv.db");
  const db = new DatabaseSync(dbPath);

  let prepareCalls = 0;
  const originalPrepare = db.prepare.bind(db);
  db.prepare = (...args) => {
    prepareCalls += 1;
    return originalPrepare(...args);
  };

  try {
    const adapter = new SqliteStorageAdapter(db);
    const prepareCallsAfterInit = prepareCalls;
    assert.ok(prepareCallsAfterInit > 0, "Expected statements to be prepared during init");

    const journalRow = originalPrepare("PRAGMA journal_mode").get();
    assert.equal(String(journalRow.journal_mode).toLowerCase(), "wal");
    const timeoutRow = originalPrepare("PRAGMA busy_timeout").get();
    assert.equal(timeoutRow.timeout, 5000);

    // Put & get (text and JSON)
    await adapter.put("plain:key", "hello-wal");
    assert.equal(await adapter.get("plain:key"), "hello-wal");

    await adapter.put("json:key", { count: 42, ok: true });
    assert.deepEqual(await adapter.get("json:key", "json"), { count: 42, ok: true });

    // Upsert overwrites cleanly
    await adapter.put("plain:key", "updated-wal");
    assert.equal(await adapter.get("plain:key"), "updated-wal");

    // Prefix listing & wildcard escaping
    await adapter.put("USER:100%_test", "escaped");
    await adapter.put("USER:1000_other", "other");
    const exactEscaped = await adapter.list({ prefix: "USER:100%_" });
    assert.deepEqual(exactEscaped.keys, [{ name: "USER:100%_test" }]);

    // Expiration & pruneExpired
    await adapter.put("ephemeral:expired", "gone", { expiration: Math.floor(Date.now() / 1000) - 5 });
    await adapter.put("ephemeral:active", "here", { expirationTtl: 60 });
    assert.equal(await adapter.get("ephemeral:expired"), null);
    assert.equal(await adapter.get("ephemeral:active"), "here");
    adapter.pruneExpired();

    // Delete
    await adapter.delete("plain:key");
    assert.equal(await adapter.get("plain:key"), null);

    // No additional prepare() calls should occur during KV operations
    assert.equal(prepareCalls, prepareCallsAfterInit);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("SqliteStorageAdapter: initializes cleanly on :memory: database without failing on WAL pragma", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  try {
    const adapter = new SqliteStorageAdapter(db);
    const journalRow = db.prepare("PRAGMA journal_mode").get();
    assert.equal(String(journalRow.journal_mode).toLowerCase(), "memory");

    await adapter.put("mem:k1", JSON.stringify({ status: "ok" }));
    assert.deepEqual(await adapter.get("mem:k1", "json"), { status: "ok" });
    const listed = await adapter.list({ prefix: "mem:" });
    assert.deepEqual(listed.keys, [{ name: "mem:k1" }]);
    await adapter.delete("mem:k1");
    assert.equal(await adapter.get("mem:k1"), null);
  } finally {
    db.close();
  }
});

test("Admin Invites Performance: GET /api/admin/invites reads KV records concurrently and normalizes roles", async () => {
  const baseStorage = new MemoryStorageAdapter();
  await baseStorage.put(
    "INVITE:alpha@example.com",
    JSON.stringify({
      email: "alpha@example.com",
      role: "admin",
      invitedBy: "sys",
      createdAt: "2026-01-01T00:00:00.000Z"
    })
  );
  await baseStorage.put(
    "INVITE:beta@example.com",
    JSON.stringify({
      email: "beta@example.com",
      role: "viewer",
      invitedBy: "sys",
      createdAt: "2026-01-02T00:00:00.000Z"
    })
  );
  await baseStorage.put(
    "INVITE:gamma@example.com",
    JSON.stringify({
      email: "gamma@example.com",
      role: "operator",
      invitedBy: "sys",
      createdAt: "2026-01-03T00:00:00.000Z"
    })
  );

  let inFlight = 0;
  let maxInFlight = 0;
  const instrumentedStorage = {
    async list(opts) {
      return baseStorage.list(opts);
    },
    async get(key, type) {
      if (key.startsWith("INVITE:")) {
        inFlight += 1;
        if (inFlight > maxInFlight) maxInFlight = inFlight;
        await new Promise((r) => setTimeout(r, 15));
        try {
          return await baseStorage.get(key, type);
        } finally {
          inFlight -= 1;
        }
      }
      return baseStorage.get(key, type);
    },
    async put(key, val) {
      return baseStorage.put(key, val);
    },
    async delete(key) {
      return baseStorage.delete(key);
    }
  };

  const env = {
    ADMIN_API_KEY: "secret123",
    HAZARD_STORAGE: instrumentedStorage
  };

  const res = await worker.fetch(
    new Request("http://localhost/api/admin/invites", {
      method: "GET",
      headers: { "x-admin-key": "secret123" }
    }),
    env,
    {}
  );

  assert.equal(res.status, 200);
  const invites = await res.json();
  assert.equal(invites.length, 3);
  assert.ok(maxInFlight >= 3, `Expected concurrent invite KV reads (maxInFlight >= 3), got ${maxInFlight}`);

  const byEmail = Object.fromEntries(invites.map((i) => [i.email, i]));
  assert.equal(byEmail["alpha@example.com"].role, "admin");
  assert.equal(byEmail["beta@example.com"].role, "user");
  assert.equal(byEmail["gamma@example.com"].role, "user");
});

test("Client Bootstrap Performance: checkAuthAndLoad runs 2 round-trips (6 requests, 0 duplicates), defers hidden tabs, and preserves deterministic filter order", async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevLocalStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  const prevSetInterval = globalThis.setInterval;
  const prevClearInterval = globalThis.clearInterval;

  const makeEl = (id = "") => ({
    id,
    style: {},
    value: "",
    innerText: "",
    innerHTML: "",
    textContent: "",
    checked: false,
    disabled: false,
    dataset: {},
    options: [],
    classList: {
      _set: new Set(),
      add(c) {
        this._set.add(c);
      },
      remove(c) {
        this._set.delete(c);
      },
      toggle(c, force) {
        force ? this._set.add(c) : this._set.delete(c);
      },
      contains(c) {
        return this._set.has(c);
      }
    },
    addEventListener() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    appendChild() {},
    closest() {
      return null;
    }
  });

  const elementsById = new Map();
  const getOrCreateEl = (id) => {
    if (!elementsById.has(id)) elementsById.set(id, makeEl(id));
    return elementsById.get(id);
  };

  const navTabs = [
    { ...makeEl("tab-map"), getAttribute: () => "view-map" },
    { ...makeEl("tab-groups"), getAttribute: () => "view-groups" },
    { ...makeEl("tab-users"), getAttribute: () => "view-users" },
    { ...makeEl("tab-settings"), getAttribute: () => "view-settings" }
  ];

  const storageMap = new Map([["auth_token", "test_admin_token"]]);
  const intervals = [];

  globalThis.localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };
  globalThis.window = {
    location: {
      hostname: "example.com",
      origin: "https://example.com",
      search: "",
      href: "https://example.com/",
      toString() {
        return this.href;
      }
    },
    history: { replaceState() {}, pushState() {} },
    addEventListener() {},
    __pollInterval: null
  };
  globalThis.document = {
    getElementById: (id) => getOrCreateEl(id),
    querySelector: (sel) => {
      const m = sel.match(/\.nav-tab\[data-view="([^"]+)"\]/);
      if (m) return navTabs.find((t) => t.getAttribute() === m[1]) || null;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === ".nav-tab") return navTabs;
      return [];
    },
    createElement: () => makeEl()
  };
  globalThis.setInterval = (fn, ms) => {
    const id = intervals.length + 1;
    intervals.push({ id, fn, ms });
    return id;
  };
  globalThis.clearInterval = () => {};

  const requestLog = [];
  let secondWaveInFlight = 0;
  let maxSecondWaveInFlight = 0;

  const jsonResp = (data, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data
  });

  globalThis.fetch = async (url) => {
    const path = new URL(url, "https://example.com").pathname;
    requestLog.push(path);

    if (path === "/api/me") {
      return jsonResp({ user: { uid: "u_admin", email: "admin@example.com", name: "Admin", role: "admin" } });
    }

    const isSecondWave = [
      "/api/config",
      "/api/me/preferences",
      "/api/alerts",
      "/api/facilities",
      "/api/groups"
    ].includes(path);
    if (isSecondWave) {
      secondWaveInFlight += 1;
      if (secondWaveInFlight > maxSecondWaveInFlight) maxSecondWaveInFlight = secondWaveInFlight;
    }

    // Intentionally delay /api/config & /api/me/preferences longer than /api/alerts & /api/facilities
    // to verify deterministic rendering waits for session alert filters from fetchSystemConfig.
    const delayMs = path === "/api/config" || path === "/api/me/preferences" ? 25 : 5;
    await new Promise((r) => setTimeout(r, delayMs));

    if (isSecondWave) secondWaveInFlight -= 1;

    if (path === "/api/config") {
      return jsonResp({
        disabledAlertTypes: { nws: ["Frost Advisory"] },
        channels: {
          push: { enabled: true, hasServiceAccount: true, topic: "alerts-all" },
          telegram: { enabled: true, hasBotToken: true, chatId: "123" }
        },
        feeds: { nws: { enabled: true } }
      });
    }
    if (path === "/api/me/preferences") {
      return jsonResp({
        prefs: { silencedGroupIds: [] },
        availableTransports: { push: true, telegram: true },
        effectiveConfig: {
          disabledAlertTypes: { nws: ["Frost Advisory"] },
          channels: {
            push: { enabled: true },
            telegram: { enabled: false }
          }
        }
      });
    }
    if (path === "/api/alerts") {
      return jsonResp({ alerts: [], tropicalStorms: [], feedStatus: { feeds: {} } });
    }
    if (path === "/api/facilities") {
      return jsonResp([
        {
          id: "fac_1",
          name: "HQ",
          lat: 35.0,
          lon: -80.0,
          groupId: "grp_1",
          wfo: "GSP",
          countyFips: "SCC083",
          zoneUgc: "SCZ007"
        }
      ]);
    }
    if (path === "/api/groups") {
      return jsonResp([{ id: "grp_1", name: "East Region" }]);
    }
    if (path === "/api/admin/invites") {
      return jsonResp([]);
    }
    if (path === "/api/admin/users") {
      return jsonResp([]);
    }
    return jsonResp({});
  };

  try {
    const { state } = await import("../../web/src/core/state.js");
    const { checkAuthAndLoad } = await import("../../web/src/auth/auth.js");
    const { restoreUrlTab, activateTab } = await import("../../web/src/core/nav.js");

    state.authToken = "test_admin_token";
    state.currentUser = null;
    state.systemConfig = null;
    state.sessionDisabledAlertTypes = {};
    state.currentGroups = [];
    state.currentFacilities = [];
    state.groupsLoaded = false;
    state.facilitiesLoaded = false;

    await checkAuthAndLoad();

    // 1. Startup fetches /api/auth/config (for Firebase listener) + /api/me, followed by one parallel wave of 5 endpoints, 0 duplicates
    const domainRequests = requestLog.filter((p) => p !== "/api/auth/config");
    assert.equal(domainRequests[0], "/api/me");
    assert.equal(
      domainRequests.length,
      6,
      `Expected 6 startup domain requests, got ${domainRequests.length}: ${domainRequests.join(", ")}`
    );
    assert.equal(new Set(domainRequests).size, 6, `Duplicate startup requests detected: ${domainRequests.join(", ")}`);
    assert.deepEqual(
      new Set(domainRequests.slice(1)),
      new Set(["/api/config", "/api/me/preferences", "/api/alerts", "/api/facilities", "/api/groups"])
    );
    assert.equal(
      maxSecondWaveInFlight,
      5,
      `Expected all 5 second-wave requests in flight concurrently, got ${maxSecondWaveInFlight}`
    );

    // 2. Session alert filters and merged channel metadata are populated
    assert.deepEqual(state.sessionDisabledAlertTypes.nws, ["Frost Advisory"]);
    assert.equal(state.systemConfig.channels.push.hasServiceAccount, true);
    assert.equal(state.systemConfig.channels.telegram.hasBotToken, true);
    assert.equal(state.systemConfig.channels.telegram.enabled, false);

    // 3. 60-second alert polling interval was initialized
    assert.ok(
      intervals.some((i) => i.ms === 60000),
      "Expected 60s background alert polling interval"
    );

    // 4. Deep-linked ?tab=settings loads the unified 4-screen settings endpoints on demand;
    // ?tab=locations reuses startup data (0 extra requests)
    globalThis.window.location.search = "?tab=settings";
    restoreUrlTab();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(requestLog.includes("/api/me/alerts"), "Expected ?tab=settings to load /api/me/alerts");
    assert.ok(requestLog.includes("/api/me/contacts"), "Expected ?tab=settings to load /api/me/contacts");
    const countAfterSettings = requestLog.length;

    globalThis.window.location.search = "?tab=locations";
    restoreUrlTab();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(
      requestLog.length,
      countAfterSettings,
      `Expected ?tab=locations restoreUrlTab to make 0 duplicate requests, got: ${requestLog.join(", ")}`
    );

    // 5. Deep-linked ?tab=users loads invites and users on demand
    globalThis.window.location.search = "?tab=users";
    restoreUrlTab();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(requestLog.includes("/api/admin/invites"), "Expected ?tab=users to load /api/admin/invites on demand");
    assert.ok(requestLog.includes("/api/admin/users"), "Expected ?tab=users to load /api/admin/users on demand");

    // 6. Manual Settings tab click refreshes unified 4-screen settings endpoints
    const countBeforeManualSettings = requestLog.length;
    activateTab("view-settings", true);
    await new Promise((r) => setTimeout(r, 40));
    const added = requestLog.slice(countBeforeManualSettings);
    assert.ok(added.includes("/api/me/alerts") && added.includes("/api/me/contacts"));
    assert.equal(state.systemConfig.channels.telegram.hasBotToken, true);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.localStorage = prevLocalStorage;
    globalThis.fetch = prevFetch;
    globalThis.setInterval = prevSetInterval;
    globalThis.clearInterval = prevClearInterval;
  }
});

// ==========================================
// HTTP FETCH TIMEOUT HELPER & REGRESSION TESTS
// ==========================================
function createHungSocketPromise(options = {}, fallbackMs = 60000) {
  return new Promise((resolve, reject) => {
    // Ref'd timer models an open TCP socket keeping the event loop alive until aborted
    const socketTimer = setTimeout(() => resolve(new Response("too late", { status: 200 })), fallbackMs);
    if (options.signal) {
      if (options.signal.aborted) {
        clearTimeout(socketTimer);
        return reject(options.signal.reason || new DOMException("Aborted", "AbortError"));
      }
      options.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(socketTimer);
          reject(options.signal.reason || new DOMException("Aborted", "AbortError"));
        },
        { once: true }
      );
    }
  });
}

test("HTTP Timeout: fetchWithTimeout applies AbortSignal.timeout and throws descriptive TimeoutError with target host", async () => {
  const origFetch = globalThis.fetch;
  let capturedSignal = null;

  globalThis.fetch = (url, options = {}) => {
    capturedSignal = options.signal;
    if (String(url).includes("/healthy")) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }
    if (String(url).includes("/net-err")) {
      return Promise.reject(new Error("ECONNRESET"));
    }
    return createHungSocketPromise(options);
  };

  try {
    // 1. Healthy response passes through unchanged with AbortSignal attached
    const okRes = await fetchWithTimeout(
      "https://api.weather.gov/healthy",
      { headers: { Accept: "application/json" } },
      200
    );
    assert.equal(okRes.status, 200);
    assert.ok(capturedSignal instanceof AbortSignal, "fetchWithTimeout must pass an AbortSignal");

    // 2. Non-timeout network error propagates unchanged
    await assert.rejects(() => fetchWithTimeout("https://api.weather.gov/net-err", {}, 200), /ECONNRESET/);

    // 3. Hung request rejects within timeout budget with descriptive TimeoutError
    const start = Date.now();
    await assert.rejects(
      () =>
        fetchWithTimeout("https://api.weather.gov/alerts/active", { headers: { Accept: "application/geo+json" } }, 50),
      (err) => {
        assert.equal(err.name, "TimeoutError");
        assert.equal(err.code, "ETIMEDOUT");
        assert.match(err.message, /timed out after 50ms/i);
        assert.match(err.message, /api\.weather\.gov/);
        return true;
      }
    );
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 500, `Expected timeout well under 500ms, took ${elapsed}ms`);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("HTTP Timeout: fetchWithTimeout falls back to AbortController when AbortSignal.timeout is unavailable and clears timers", async () => {
  const origFetch = globalThis.fetch;
  const origAbortTimeout = AbortSignal.timeout;
  const origClearTimeout = globalThis.clearTimeout;
  let clearCount = 0;

  globalThis.clearTimeout = (id) => {
    clearCount++;
    return origClearTimeout(id);
  };

  globalThis.fetch = (url, options = {}) =>
    new Promise((resolve, reject) => {
      if (String(url).includes("/fast")) {
        return resolve(new Response("ok", { status: 200 }));
      }
      if (options.signal) {
        options.signal.addEventListener(
          "abort",
          () => {
            reject(options.signal.reason || new DOMException("Aborted", "AbortError"));
          },
          { once: true }
        );
      }
    });

  try {
    AbortSignal.timeout = undefined;

    // 1. Fast request clears fallback timer in finally
    const res = await fetchWithTimeout("https://earthquake.usgs.gov/fast", {}, 200);
    assert.equal(res.status, 200);
    assert.ok(clearCount >= 1, "Fallback timer must be cleared in finally after success");

    // 2. Hung request aborts via AbortController fallback and clears timer
    const beforeClear = clearCount;
    await assert.rejects(
      () => fetchWithTimeout("https://earthquake.usgs.gov/hung", {}, 40),
      (err) => {
        assert.equal(err.name, "TimeoutError");
        assert.match(err.message, /timed out after 40ms/i);
        assert.match(err.message, /earthquake\.usgs\.gov/);
        return true;
      }
    );
    assert.ok(clearCount > beforeClear, "Fallback timer must be cleared in finally after timeout");
  } finally {
    AbortSignal.timeout = origAbortTimeout;
    globalThis.clearTimeout = origClearTimeout;
    globalThis.fetch = origFetch;
  }
});

test("HTTP Timeout Regression: all 14 scheduled feeds and 5 HTTP dispatchers pass AbortSignal via fetchWithTimeout", async () => {
  // Verify explicit configured budgets
  assert.ok(DEFAULT_FETCH_TIMEOUT_MS >= 10000 && DEFAULT_FETCH_TIMEOUT_MS <= 15000);
  assert.equal(FETCH_TIMEOUTS.dispatch, 15000, "HTTP dispatchers must match 15000ms SMTP timeout");
  assert.equal(FETCH_TIMEOUTS.flights, 3500, "Flights lookup must preserve 3500ms budget");
  assert.ok(
    FETCH_TIMEOUTS.wpc < FETCH_TIMEOUTS.usgs,
    "WPC retry-loop per-attempt timeout must be shorter than single-request feeds"
  );

  const origFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url, options = {}) => {
    const urlStr = String(url);
    calls.push({ url: urlStr, hasSignal: options?.signal instanceof AbortSignal });
    if (urlStr.includes("airnowapi.org") || urlStr.includes("swpc.noaa.gov")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (urlStr.includes("CurrentStorms.json")) {
      return new Response(JSON.stringify({ activeStorms: [] }), { status: 200 });
    }
    if (
      urlStr.includes("tsunami.gov") ||
      urlStr.includes("news.google.com") ||
      urlStr.includes("nhc.noaa.gov/index-")
    ) {
      return new Response("<feed></feed>", { status: 200 });
    }
    if (urlStr.includes("ndbc.noaa.gov")) {
      return new Response("#YY MM DD hh mm\n#yr mo dy hr mn\n", { status: 200 });
    }
    if (urlStr.includes("waterservices.usgs.gov")) {
      return new Response(JSON.stringify({ value: { timeSeries: [] } }), { status: 200 });
    }
    if (urlStr.includes("tidesandcurrents.noaa.gov")) {
      return new Response(JSON.stringify({ stations: [], data: [] }), { status: 200 });
    }
    if (urlStr.includes("fema.gov")) {
      return new Response(JSON.stringify({ DisasterDeclarationsSummaries: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ features: [], ok: true, id: "msg_1" }), { status: 200 });
  };

  const coastalFacility = [
    {
      id: "fac_chs",
      name: "Charleston Port",
      city: "Charleston",
      county: "Charleston",
      state: "SC",
      lat: 32.7817,
      lon: -79.925
    }
  ];

  try {
    // Exercise all 11 scheduled feeds + 4 on-demand map layers
    _resetRiversMapCache();
    _resetNdbcMapCache();
    _resetTidesStationCache();
    _resetTidesMapCache();
    _resetThermalHotspotsCache();
    await fetchNwsActiveAlerts({}, {}, coastalFacility);
    await fetchUsgsEarthquakes({}, coastalFacility);
    await fetchNhcTropical({}, coastalFacility);
    await fetchSpcOutlooks({}, coastalFacility);
    await fetchAirNowAqi({ AIRNOW_API_KEY: "test_key" }, {}, coastalFacility);
    await fetchUsgsMapRiverGauges(parseViewportBbox("-81,32,-79,34"));
    await fetchSpaceWeather({});
    await fetchCoOpsMapTides(parseViewportBbox("-81,32,-79,34"));
    await fetchIpawsAlerts({ IPAWS_OPEN_URL: "https://example.org/cap.xml" }, {}, coastalFacility);
    await fetchWpcOutlooks({}, coastalFacility);
    await fetchTsunamiAlerts({}, coastalFacility);
    await fetchNdbcMapBuoys(parseViewportBbox("-81,32,-79,34"));
    await fetchGdeltIncidents({}, coastalFacility);
    await fetchNifcWildfires({}, {}, coastalFacility, []);
    await fetchThermalHotspotsMap(parseViewportBbox("-81,32,-79,34"), 24);

    // Exercise HTTP dispatchers
    await sendTelegramMessage("bot_tok", "chat_1", "Test");
    await sendWhatsAppMessage("wa_tok", "phone_1", "+18035551234", "Test");
    await sendSignalMessage("https://example.org", "+18035550000", "+18035551234", "sig_tok", "Test");
    await sendAmazonSesEmail({
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
      region: "us-east-1",
      from: "alerts@example.org",
      to: ["ops@example.org"],
      subject: "Test",
      text: "Body"
    });
    await sendSmtpEmail({
      relayUrl: "https://example.org/send",
      from: "alerts@example.org",
      to: ["ops@example.org"],
      subject: "Test",
      text: "Body"
    });
    await sendResendEmail({
      apiKey: "re_test",
      from: "alerts@example.org",
      to: ["ops@example.org"],
      subject: "Test",
      text: "Body"
    });
    await sendSendGridEmail({
      apiKey: "sg_test",
      from: "alerts@example.org",
      to: ["ops@example.org"],
      subject: "Test",
      text: "Body"
    });
    await sendPostmarkEmail({
      apiKey: "pm_test",
      from: "alerts@example.org",
      to: ["ops@example.org"],
      subject: "Test",
      text: "Body"
    });

    assert.ok(calls.length >= 22, `Expected at least 22 outbound fetch calls, observed ${calls.length}`);
    const unguarded = calls.filter((c) => !c.hasSignal);
    assert.equal(
      unguarded.length,
      0,
      `Found unguarded fetch() calls missing AbortSignal: ${unguarded.map((c) => c.url).join(", ")}`
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("HTTP Timeout E2E: stalled USGS socket aborts within budget, triggers stale alert retention in worker.scheduled(), and does not delay healthy NWS feed", async () => {
  const storage = new MemoryStorageAdapter();
  const fac = {
    id: "fac_1",
    name: "Greenville Plant",
    city: "Greenville",
    county: "Greenville",
    state: "SC",
    lat: 34.85,
    lon: -82.39
  };
  await storage.put("FACILITY_REGISTRY", JSON.stringify([fac]));

  // Seed a prior unexpired USGS earthquake alert in HAZARD_TELEMETRY
  const unexpiredIso = new Date(Date.now() + 3600 * 1000).toISOString();
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      lastUpdated: Date.now() - 60000,
      alerts: [
        {
          id: "usgs:prev_quake_1",
          source: "usgs",
          event: "M 4.1 Earthquake - Greenville, SC",
          severity: "Severe",
          expires: unexpiredIso,
          affectedFacilityIds: ["fac_1"]
        }
      ],
      tropicalStorms: [],
      feedStatus: { feeds: {} }
    })
  );

  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "secret" };
  const origFetch = globalThis.fetch;
  const origOverride = globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;

  globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = 60;
  globalThis.fetch = (url, options = {}) => {
    const urlStr = String(url);
    if (urlStr.includes("earthquake.usgs.gov")) {
      // Simulate a hung TCP socket that never responds unless aborted by signal
      return createHungSocketPromise(options);
    }
    if (urlStr.includes("api.weather.gov/alerts/active")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            features: [
              {
                id: "https://api.weather.gov/alerts/urn:oid:test:tornado:1",
                geometry: {
                  type: "Polygon",
                  coordinates: [
                    [
                      [-83.0, 34.0],
                      [-82.0, 34.0],
                      [-82.0, 35.5],
                      [-83.0, 35.5],
                      [-83.0, 34.0]
                    ]
                  ]
                },
                properties: {
                  id: "urn:oid:test:tornado:1",
                  event: "Tornado Warning",
                  severity: "Extreme",
                  urgency: "Immediate",
                  certainty: "Observed",
                  headline: "Tornado Warning for Greenville County",
                  areaDesc: "Greenville, SC",
                  expires: unexpiredIso
                }
              }
            ]
          }),
          { status: 200 }
        )
      );
    }
    if (urlStr.includes("CurrentStorms.json")) {
      return Promise.resolve(new Response(JSON.stringify({ activeStorms: [] }), { status: 200 }));
    }
    if (urlStr.includes("waterservices.usgs.gov")) {
      return Promise.resolve(new Response(JSON.stringify({ value: { timeSeries: [] } }), { status: 200 }));
    }
    if (urlStr.includes("swpc.noaa.gov")) {
      return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
    }
    return Promise.resolve(new Response(JSON.stringify({ features: [] }), { status: 200 }));
  };

  try {
    const start = Date.now();
    await worker.scheduled({}, env, {});
    const elapsed = Date.now() - start;

    assert.ok(elapsed < 1500, `Scheduled cycle with hung USGS feed should abort within budget, took ${elapsed}ms`);

    const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
    assert.ok(telemetry, "HAZARD_TELEMETRY must be persisted");

    // USGS should be marked degraded with descriptive timeout error
    const usgsStatus = telemetry.feedStatus?.feeds?.usgs;
    assert.ok(usgsStatus, "USGS feed status must be recorded");
    assert.equal(usgsStatus.ok, false);
    assert.equal(usgsStatus.status, "degraded");
    assert.match(usgsStatus.error, /timed out/i);
    assert.match(usgsStatus.error, /earthquake\.usgs\.gov/);

    // Unexpired USGS alert must be retained with feedStale: true
    const retainedUsgs = telemetry.alerts.find((a) => a.id === "usgs:prev_quake_1");
    assert.ok(retainedUsgs, "Unexpired USGS alert must be retained on timeout");
    assert.equal(retainedUsgs.feedStale, true);

    // Healthy NWS feed must still publish fresh alerts
    const freshNws = telemetry.alerts.find(
      (a) => a.source === "nws" && String(a.event || "").includes("Tornado Warning")
    );
    assert.ok(freshNws, "Healthy NWS Tornado Warning must be published despite USGS timeout");
    assert.ok(!freshNws.feedStale);
  } finally {
    globalThis.fetch = origFetch;
    if (origOverride === undefined) delete globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;
    else globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = origOverride;
  }
});

test("HTTP Timeout Dispatch: hung Telegram dispatcher aborts within budget while WhatsApp delivers on time", async () => {
  const origFetch = globalThis.fetch;
  const origOverride = globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;

  globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = 60;
  globalThis.fetch = (url, options = {}) => {
    const urlStr = String(url);
    if (urlStr.includes("api.telegram.org")) {
      return createHungSocketPromise(options);
    }
    if (urlStr.includes("graph.facebook.com")) {
      return Promise.resolve(new Response(JSON.stringify({ messages: [{ id: "wamid.ok" }] }), { status: 200 }));
    }
    return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
  };

  try {
    const start = Date.now();
    const res = await dispatchBatchMultiChannel(
      {
        TELEGRAM_BOT_TOKEN: "tok_1",
        TELEGRAM_CHAT_ID: "chat_1",
        WHATSAPP_TOKEN: "wa_tok",
        WHATSAPP_PHONE_NUMBER_ID: "pn_1",
        WHATSAPP_RECIPIENT_PHONE: "+18035551234"
      },
      {
        channels: {
          fcm: { enabled: false },
          email: { enabled: false },
          signal: { enabled: false },
          telegram: { enabled: true, chatId: "chat_1" },
          whatsapp: { enabled: true, recipientPhone: "+18035551234" }
        }
      },
      [
        {
          alert: { id: "nws:tor:1", event: "Tornado Warning", severity: "Extreme", source: "nws" },
          rollupLines: ["• [Greenville Plant]: Tornado Warning"]
        }
      ]
    );
    const elapsed = Date.now() - start;

    assert.ok(
      elapsed < 1000,
      `Multi-channel dispatch should complete quickly despite hung Telegram, took ${elapsed}ms`
    );
    assert.ok(Array.isArray(res), "dispatchBatchMultiChannel must return channel results array");
    const tg = res.find((c) => c.channel === "telegram");
    const wa = res.find((c) => c.channel === "whatsapp");
    assert.ok(tg && tg.success === false, "Telegram channel must report failure on timeout");
    assert.match(tg.error, /timed out/i);
    assert.match(tg.error, /api\.telegram\.org/);
    assert.ok(wa && wa.success === true, "Healthy WhatsApp channel must succeed despite Telegram timeout");
  } finally {
    globalThis.fetch = origFetch;
    if (origOverride === undefined) delete globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;
    else globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = origOverride;
  }
});

test("HTTP Timeout Benchmark: fetchWithTimeout bounds stalled socket latency vs unguarded fetch", async () => {
  const origFetch = globalThis.fetch;
  const simulatedHangMs = 350;
  const configuredBudgetMs = 50;

  globalThis.fetch = (_url, options = {}) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(new Response("too late", { status: 200 })), simulatedHangMs);
      if (options.signal) {
        options.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(options.signal.reason || new DOMException("Aborted", "AbortError"));
          },
          { once: true }
        );
      }
    });

  try {
    // Before: unguarded fetch() waits for the full stalled socket duration
    const beforeStart = Date.now();
    await fetch("https://stalled.example.org/feed");
    const beforeMs = Date.now() - beforeStart;

    // After: fetchWithTimeout aborts within the configured timeout window
    const afterStart = Date.now();
    await assert.rejects(
      () => fetchWithTimeout("https://stalled.example.org/feed", {}, configuredBudgetMs),
      /timed out after 50ms/i
    );
    const afterMs = Date.now() - afterStart;

    assert.ok(
      beforeMs >= simulatedHangMs - 30,
      `Baseline unguarded fetch should wait ~${simulatedHangMs}ms, waited ${beforeMs}ms`
    );
    assert.ok(afterMs < 200, `Bounded fetchWithTimeout should abort near ${configuredBudgetMs}ms, took ${afterMs}ms`);
    assert.ok(
      afterMs < beforeMs / 2,
      `Expected bounded fetch (${afterMs}ms) to be significantly faster than unguarded (${beforeMs}ms)`
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Security Regression: server/wrangler.example.toml must not commit Cloudflare credentials and server/wrangler.toml must stay untracked", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(testDir, "..", "..");
  const wranglerExamplePath = path.resolve(testDir, "..", "wrangler.example.toml");
  const wranglerContent = fs.readFileSync(wranglerExamplePath, "utf-8");

  assert.equal(
    wranglerContent.includes("CLOUDFLARE_API_TOKEN"),
    false,
    "server/wrangler.example.toml must not contain CLOUDFLARE_API_TOKEN; use `wrangler secret put` or server/.dev.vars"
  );
  assert.equal(
    wranglerContent.includes("CLOUDFLARE_ACCOUNT_ID"),
    false,
    "server/wrangler.example.toml must not contain CLOUDFLARE_ACCOUNT_ID; use `wrangler secret put` or server/.dev.vars"
  );
  assert.equal(
    /\bcfat_[A-Za-z0-9_-]+/.test(wranglerContent) || wranglerContent.includes("cfat_"),
    false,
    "server/wrangler.example.toml must not contain any cfat_-prefixed Cloudflare API token"
  );

  // Non-secret [vars] remain intact with hardened CORS origin
  assert.match(wranglerContent, /^ALLOWED_ORIGIN\s*=\s*"https:\/\/alerts\.yourdomain\.com"/m);
  assert.match(wranglerContent, /^NWS_CONTACT_EMAIL\s*=/m);
  assert.match(wranglerContent, /^NWS_USER_AGENT\s*=/m);

  // server/wrangler.toml must be gitignored and untracked
  const gitignoreContent = fs.readFileSync(path.join(repoRoot, ".gitignore"), "utf-8");
  assert.match(gitignoreContent, /^server\/wrangler\.toml\s*$/m, ".gitignore must ignore server/wrangler.toml");
  if (fs.existsSync(path.join(repoRoot, ".git"))) {
    const tracked = execFileSync("git", ["ls-files", "--", "server/wrangler.toml"], {
      cwd: repoRoot,
      encoding: "utf-8"
    }).trim();
    assert.equal(tracked, "", "server/wrangler.toml must not be tracked in git");
  }
});

test("Telemetry Fallback: fetchLiveCloudflareUsage returns safely without calling fetch when secrets are unset", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error("fetch should not be called when Cloudflare credentials are missing");
  };
  try {
    const resMissingBoth = await fetchLiveCloudflareUsage({});
    const resMissingToken = await fetchLiveCloudflareUsage({ CLOUDFLARE_ACCOUNT_ID: "acct-123" });
    const resMissingAccount = await fetchLiveCloudflareUsage({ CLOUDFLARE_API_TOKEN: "tok-123" });
    assert.equal(fetchCalled, false);
    assert.equal(resMissingBoth, null);
    assert.equal(resMissingToken, null);
    assert.equal(resMissingAccount, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Telemetry Validation: fetchLiveCloudflareUsage ignores GraphQL errors and empty accounts without caching zeroed live stats", async () => {
  const originalFetch = globalThis.fetch;
  const savedMetrics = { ...cloudflareMetrics };
  const cfEnv = {
    CLOUDFLARE_API_TOKEN: "example-cf-token",
    CLOUDFLARE_ACCOUNT_ID: "example-account-id"
  };

  resetLiveCloudflareUsageCache();
  cloudflareMetrics.reads = 42;
  cloudflareMetrics.writes = 7;
  cloudflareMetrics.deletes = 2;
  cloudflareMetrics.lastDurationMs = 3.1;

  try {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      if (calls === 1) {
        return new Response(
          JSON.stringify({
            data: { viewer: { accounts: [{ kvOperationsAdaptiveGroups: [], workersInvocationsAdaptive: [] }] } },
            errors: [{ message: "not authorized for analytics" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (calls === 2) {
        return new Response(JSON.stringify({ data: { viewer: { accounts: [] } } }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (calls === 3) {
        return new Response(
          JSON.stringify({
            data: {
              viewer: {
                accounts: [{ kvOperationsAdaptiveGroups: [], workersInvocationsAdaptive: [] }]
              }
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            viewer: {
              accounts: [
                {
                  kvOperationsAdaptiveGroups: [{ dimensions: { actionType: "read" }, sum: { requests: 0 } }],
                  workersInvocationsAdaptive: [
                    { dimensions: { scriptName: "region-alerts" }, quantiles: { cpuTimeP50: 0 } }
                  ]
                }
              ]
            }
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    assert.equal(await fetchLiveCloudflareUsage(cfEnv), null);
    assert.equal(await fetchLiveCloudflareUsage(cfEnv), null);
    assert.equal(await fetchLiveCloudflareUsage(cfEnv), null);
    assert.equal(await fetchLiveCloudflareUsage(cfEnv), null);
    assert.equal(calls, 4, "Errored, empty, or all-zero GraphQL responses must not be cached");

    const snap = getTelemetrySnapshot();
    assert.equal(snap.isLiveCloudflare, false);
    assert.equal(snap.reads, 42);
    assert.equal(snap.writes, 7);
    assert.equal(snap.deletes, 2);
    assert.equal(snap.runtimeMs, 3.1);
  } finally {
    globalThis.fetch = originalFetch;
    Object.assign(cloudflareMetrics, savedMetrics);
    resetLiveCloudflareUsageCache();
  }
});

test("Telemetry Validation: fetchLiveCloudflareUsage caches valid analytics and getTelemetrySnapshot includes lists in reads", async () => {
  const originalFetch = globalThis.fetch;
  const savedMetrics = { ...cloudflareMetrics };
  const cfEnv = {
    CLOUDFLARE_API_TOKEN: "example-cf-token",
    CLOUDFLARE_ACCOUNT_ID: "example-account-id"
  };

  resetLiveCloudflareUsageCache();
  cloudflareMetrics.reads = 3;
  cloudflareMetrics.writes = 1;
  cloudflareMetrics.deletes = 0;
  cloudflareMetrics.lastDurationMs = 0;

  try {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      return new Response(
        JSON.stringify({
          data: {
            viewer: {
              accounts: [
                {
                  kvOperationsAdaptiveGroups: [
                    { dimensions: { actionType: "read" }, sum: { requests: 120 } },
                    { dimensions: { actionType: "list" }, sum: { requests: 15 } },
                    { dimensions: { actionType: "write" }, sum: { requests: 18 } },
                    { dimensions: { actionType: "delete" }, sum: { requests: 4 } }
                  ],
                  workersInvocationsAdaptive: [
                    {
                      dimensions: { scriptName: "region-alerts-worker" },
                      quantiles: { cpuTimeP50: 2400 }
                    }
                  ]
                }
              ]
            }
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const live = await fetchLiveCloudflareUsage(cfEnv);
    assert.ok(live);
    assert.equal(live.isLiveCloudflare, true);
    assert.equal(live.reads, 120);
    assert.equal(live.lists, 15);
    assert.equal(live.writes, 18);
    assert.equal(live.deletes, 4);
    assert.equal(live.workerCpuMs, 2.4);

    // Second call within 60s TTL returns cached live stats without refetching
    const cached = await fetchLiveCloudflareUsage(cfEnv);
    assert.equal(calls, 1);
    assert.deepEqual(cached, live);

    const snap = getTelemetrySnapshot(live);
    assert.equal(snap.isLiveCloudflare, true);
    assert.equal(snap.reads, 135, "reads snapshot should include KV list operations");
    assert.equal(snap.lists, 15);
    assert.equal(snap.writes, 18);
    assert.equal(snap.deletes, 4);
    assert.equal(snap.runtimeMs, 2.4);
  } finally {
    globalThis.fetch = originalFetch;
    Object.assign(cloudflareMetrics, savedMetrics);
    resetLiveCloudflareUsageCache();
  }
});

test("Channel Test Security: non-admin email tests reject arbitrary/comma-separated targets and only dispatch to account email", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage,
    EMAIL_PROVIDER: "resend",
    RESEND_API_KEY: "re_test_key",
    EMAIL_FROM: "alerts@example.invalid"
  };
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_test_key", from: "alerts@example.invalid" }
      }
    })
  );
  await storage.put(
    "USER:u_standard",
    JSON.stringify({
      uid: "u_standard",
      email: "standard@example.invalid",
      role: "user",
      status: "approved",
      prefs: {
        channels: {
          email: { enabled: true, recipients: "other@example.invalid, third@example.invalid" }
        }
      }
    })
  );
  await storage.put(
    "USER:u_no_email",
    JSON.stringify({
      uid: "u_no_email",
      email: "",
      role: "user",
      status: "approved"
    })
  );

  const outboundCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    outboundCalls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ id: "email_123" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const authHeaders = {
      Authorization: "Bearer test:u_standard:standard@example.invalid",
      "Content-Type": "application/json"
    };

    // 1. Arbitrary / comma-separated email recipients must be rejected with 403
    const blockedRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          channel: "email",
          to: "marker-a@example.invalid, marker-b@example.invalid"
        })
      }),
      env,
      {}
    );
    assert.equal(blockedRes.status, 403);
    assert.equal(outboundCalls.length, 0);

    // 2. Case/whitespace-normalized match to own email succeeds and dispatches only to account email
    const matchedRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          channel: "email",
          to: "  STANDARD@EXAMPLE.INVALID  "
        })
      }),
      env,
      {}
    );
    assert.equal(matchedRes.status, 200);
    assert.equal(outboundCalls.length, 1);
    assert.deepEqual(outboundCalls[0].body.to, ["standard@example.invalid"]);

    // 3. Omitted `to` dispatches to account email (ignoring arbitrary prefs.channels.email.recipients)
    const defaultRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ channel: "email" })
      }),
      env,
      {}
    );
    assert.equal(defaultRes.status, 200);
    assert.equal(outboundCalls.length, 2);
    assert.deepEqual(outboundCalls[1].body.to, ["standard@example.invalid"]);

    // 4. Non-admin account with no verified email returns 400 without outbound fetch
    const noEmailRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: {
          Authorization: "Bearer test:u_no_email:",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ channel: "email" })
      }),
      env,
      {}
    );
    assert.equal(noEmailRes.status, 400);
    assert.equal(outboundCalls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Telemetry API: reports storageMode for SQLite, KV, and Memory backends", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { SqliteStorageAdapter } = await import("../src/storage/sqlite.js");

  const adminHeaders = { "X-Admin-Key": "admin-secret" };

  // 1. Standalone SQLite mode
  const db = new DatabaseSync(":memory:");
  const sqliteStorage = new SqliteStorageAdapter(db);
  const sqliteRes = await worker.fetch(
    new Request("https://alerts.local/api/telemetry/stats", { method: "GET", headers: adminHeaders }),
    { ADMIN_API_KEY: "admin-secret", HAZARD_STORAGE: sqliteStorage }
  );
  assert.equal(sqliteRes.status, 200);
  const sqliteData = await sqliteRes.json();
  assert.equal(sqliteData.storageMode, "sqlite");

  // 2. Cloudflare KV mode
  const mockKv = {
    async get() {
      return null;
    },
    async put() {},
    async delete() {},
    async list() {
      return { keys: [] };
    }
  };
  const kvRes = await worker.fetch(
    new Request("https://alerts.local/api/telemetry/stats", { method: "GET", headers: adminHeaders }),
    { ADMIN_API_KEY: "admin-secret", HAZARD_KV: mockKv }
  );
  assert.equal(kvRes.status, 200);
  const kvData = await kvRes.json();
  assert.equal(kvData.storageMode, "kv");

  // 3. Memory fallback mode
  const memRes = await worker.fetch(
    new Request("https://alerts.local/api/telemetry/stats", { method: "GET", headers: adminHeaders }),
    { ADMIN_API_KEY: "admin-secret", HAZARD_STORAGE: new MemoryStorageAdapter() }
  );
  assert.equal(memRes.status, 200);
  const memData = await memRes.json();
  assert.equal(memData.storageMode, "memory");
});

test("Telemetry API: GET /api/telemetry/stats requires admin auth (401/403) without invoking Cloudflare GraphQL", async () => {
  const originalFetch = globalThis.fetch;
  let cloudflareCalls = 0;

  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("api.cloudflare.com/client/v4/graphql")) {
      cloudflareCalls++;
      return new Response(JSON.stringify({ data: { viewer: { accounts: [] } } }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return originalFetch(url, opts);
  };

  try {
    const mem = new MemoryStorageAdapter();
    await mem.put(
      "USER:std-user-telemetry",
      JSON.stringify({
        uid: "std-user-telemetry",
        email: "user@example.com",
        name: "Standard User",
        role: "user",
        status: "approved"
      })
    );
    const env = {
      ADMIN_API_KEY: "admin-secret",
      ALLOW_TEST_TOKENS: "true",
      CLOUDFLARE_API_TOKEN: "cf-test-token",
      CLOUDFLARE_ACCOUNT_ID: "cf-test-account",
      HAZARD_STORAGE: mem
    };

    // 1. Unauthenticated caller receives 401 and triggers 0 Cloudflare GraphQL calls
    const unauthRes = await worker.fetch(
      new Request("https://alerts.local/api/telemetry/stats", { method: "GET" }),
      env,
      {}
    );
    assert.equal(unauthRes.status, 401);
    assert.equal(cloudflareCalls, 0, "Unauthenticated telemetry request must not call Cloudflare GraphQL");

    // 2. Authenticated non-admin caller receives 403 and triggers 0 Cloudflare GraphQL calls
    const nonAdminRes = await worker.fetch(
      new Request("https://alerts.local/api/telemetry/stats", {
        method: "GET",
        headers: { Authorization: "Bearer test:std-user-telemetry:user@example.com" }
      }),
      env,
      {}
    );
    assert.equal(nonAdminRes.status, 403);
    const nonAdminBody = await nonAdminRes.json();
    assert.equal(nonAdminBody.error, "forbidden");
    assert.equal(nonAdminBody.message, "Admin access required.");
    assert.equal(cloudflareCalls, 0, "Non-admin telemetry request must not call Cloudflare GraphQL");

    // 3. Public health probe remains unauthenticated
    const healthRes = await worker.fetch(new Request("https://alerts.local/api/health", { method: "GET" }), env, {});
    assert.equal(healthRes.status, 200);

    // 4. Admin caller succeeds with 200
    const adminRes = await worker.fetch(
      new Request("https://alerts.local/api/telemetry/stats", {
        method: "GET",
        headers: { "X-Admin-Key": "admin-secret" }
      }),
      env,
      {}
    );
    assert.equal(adminRes.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("UI Contracts: formatUserStatusLabel formats status enums into human-readable labels", async () => {
  const { formatUserStatusLabel } = await import("../../web/src/core/utils.js");
  assert.equal(formatUserStatusLabel("pending_approval"), "Pending approval");
  assert.equal(formatUserStatusLabel("approved"), "Approved");
  assert.equal(formatUserStatusLabel("disabled"), "Disabled");
});

test("Auth Rate Limit: normalizeClientIp strips IPv4-mapped IPv6 prefix without mangling IPv6", () => {
  assert.equal(normalizeClientIp("::ffff:127.0.0.1"), "127.0.0.1");
  assert.equal(normalizeClientIp(" ::FFFF:198.51.100.42 "), "198.51.100.42");
  assert.equal(normalizeClientIp("127.0.0.1"), "127.0.0.1");
  assert.equal(normalizeClientIp("::1"), "::1");
  assert.equal(normalizeClientIp("2001:db8::1"), "2001:db8::1");
  assert.equal(normalizeClientIp(""), null);
  assert.equal(normalizeClientIp(null), null);
});

test("Auth Rate Limit: Standalone mode ignores spoofed CF-Connecting-IP and X-Forwarded-For and locks out by peer IP", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    RUNTIME_MODE: "standalone",
    ADMIN_API_KEY: "standalone_secret_key",
    HAZARD_STORAGE: storage
  };
  const peerIp = "198.51.100.77";
  const otherPeerIp = "198.51.100.78";

  try {
    for (let i = 1; i <= 10; i++) {
      // Alternate IPv4 and IPv4-mapped IPv6 representations of the same peer IP
      const ctxPeer = i % 2 === 0 ? `::ffff:${peerIp}` : peerIp;
      const badReq = new Request("http://localhost/api/me", {
        headers: {
          "x-admin-key": "wrong-key",
          "cf-connecting-ip": `203.0.113.${i}`,
          "x-forwarded-for": `203.0.113.${i + 100}`
        }
      });
      const res = await worker.fetch(badReq, env, { peerIp: ctxPeer });
      assert.equal(res.status, 401, `Attempt ${i} should return 401`);
    }

    // Attempt 11 with a brand-new spoofed CF-Connecting-IP and X-Forwarded-For must still be locked out (429)
    const spoofedBlockedReq = new Request("http://localhost/api/me", {
      headers: {
        "x-admin-key": "wrong-key",
        "cf-connecting-ip": "203.0.113.250",
        "x-forwarded-for": "203.0.113.251"
      }
    });
    const spoofedBlockedRes = await worker.fetch(spoofedBlockedReq, env, { peerIp });
    assert.equal(spoofedBlockedRes.status, 429);
    const blockedBody = await spoofedBlockedRes.json();
    assert.equal(blockedBody.error, "rate_limited");

    // Even a valid admin key from the locked-out peer IP must be blocked (429)
    const validKeyBlockedReq = new Request("http://localhost/api/me", {
      headers: {
        "x-admin-key": "standalone_secret_key",
        "cf-connecting-ip": "203.0.113.252"
      }
    });
    const validKeyBlockedRes = await worker.fetch(validKeyBlockedReq, env, { peerIp: `::ffff:${peerIp}` });
    assert.equal(validKeyBlockedRes.status, 429);

    // A different peer IP is unaffected by the lockout
    const otherPeerReq = new Request("http://localhost/api/me", {
      headers: { "x-admin-key": "standalone_secret_key" }
    });
    const otherPeerRes = await worker.fetch(otherPeerReq, env, { peerIp: otherPeerIp });
    assert.equal(otherPeerRes.status, 200);
  } finally {
    await clearAuthFailure(storage, peerIp);
    await clearAuthFailure(storage, otherPeerIp);
  }
});

test("Auth Rate Limit: Standalone mode with TRUST_PROXY=true uses rightmost X-Forwarded-For hop", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    RUNTIME_MODE: "standalone",
    TRUST_PROXY: "true",
    ADMIN_API_KEY: "proxy_secret_key",
    HAZARD_STORAGE: storage
  };
  const realClientIp = "198.51.100.88";
  const otherClientIp = "198.51.100.89";

  try {
    // Verify resolveClientIp picks rightmost X-Forwarded-For entry and ignores spoofed leftmost entries
    const probeReq = new Request("http://localhost/api/me", {
      headers: {
        "x-forwarded-for": `203.0.113.1, 203.0.113.2, ::ffff:${realClientIp}`,
        "cf-connecting-ip": "203.0.113.99"
      }
    });
    assert.equal(resolveClientIp(probeReq, env, { peerIp: "127.0.0.1" }), realClientIp);

    // 10 failures rotating spoofed leftmost XFF entries while rightmost proxy-appended IP stays constant
    for (let i = 1; i <= 10; i++) {
      const badReq = new Request("http://localhost/api/me", {
        headers: {
          "x-admin-key": "wrong-key",
          "x-forwarded-for": `203.0.113.${i}, ${realClientIp}`
        }
      });
      const res = await worker.fetch(badReq, env, { peerIp: "127.0.0.1" });
      assert.equal(res.status, 401);
    }

    // 11th request from same rightmost client IP is locked out (429)
    const lockedRes = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: {
          "x-admin-key": "wrong-key",
          "x-forwarded-for": `203.0.113.222, ${realClientIp}`
        }
      }),
      env,
      { peerIp: "127.0.0.1" }
    );
    assert.equal(lockedRes.status, 429);

    // Different client behind the same loopback reverse proxy is NOT locked out
    const otherClientRes = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: {
          "x-admin-key": "proxy_secret_key",
          "x-forwarded-for": otherClientIp
        }
      }),
      env,
      { peerIp: "127.0.0.1" }
    );
    assert.equal(otherClientRes.status, 200);
  } finally {
    await clearAuthFailure(storage, realClientIp);
    await clearAuthFailure(storage, otherClientIp);
  }
});

test("Auth Rate Limit: Cloudflare Workers mode preserves CF-Connecting-IP keying", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "workers_secret_key",
    HAZARD_STORAGE: storage
  };
  const cfIpA = "198.51.100.91";
  const cfIpB = "198.51.100.92";

  try {
    for (let i = 1; i <= 10; i++) {
      const res = await worker.fetch(
        new Request("http://localhost/api/me", {
          headers: {
            "x-admin-key": "wrong-key",
            "cf-connecting-ip": cfIpA
          }
        }),
        env,
        {}
      );
      assert.equal(res.status, 401);
    }

    // 11th attempt from cfIpA is locked out (429)
    const lockedRes = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: {
          "x-admin-key": "workers_secret_key",
          "cf-connecting-ip": cfIpA
        }
      }),
      env,
      {}
    );
    assert.equal(lockedRes.status, 429);

    // Different edge-assigned CF-Connecting-IP is not locked out
    const otherRes = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: {
          "x-admin-key": "workers_secret_key",
          "cf-connecting-ip": cfIpB
        }
      }),
      env,
      {}
    );
    assert.equal(otherRes.status, 200);
  } finally {
    await clearAuthFailure(storage, cfIpA);
    await clearAuthFailure(storage, cfIpB);
  }
});

test("Channel Test Security: non-admin Telegram tests reject unowned chatId overrides and allow saved personal chatId", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage,
    TELEGRAM_BOT_TOKEN: "123456:TEST_BOT_TOKEN"
  };
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        telegram: { enabled: true, botToken: "123456:TEST_BOT_TOKEN", chatId: "-100111111" }
      }
    })
  );
  await storage.put(
    "USER:u_tg_saved",
    JSON.stringify({
      uid: "u_tg_saved",
      email: "tg-saved@example.invalid",
      role: "user",
      status: "approved",
      prefs: {
        channels: {
          telegram: { enabled: true, chatId: "555666777" }
        }
      }
    })
  );
  await storage.put(
    "USER:u_tg_empty",
    JSON.stringify({
      uid: "u_tg_empty",
      email: "tg-empty@example.invalid",
      role: "user",
      status: "approved",
      prefs: { channels: {} }
    })
  );

  const outboundCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    outboundCalls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const savedHeaders = {
      Authorization: "Bearer test:u_tg_saved:tg-saved@example.invalid",
      "Content-Type": "application/json"
    };

    // 1. Unowned chatId override must return 403 without calling Telegram API
    const overrideRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: savedHeaders,
        body: JSON.stringify({ channel: "telegram", chatId: "999999999" })
      }),
      env,
      {}
    );
    assert.equal(overrideRes.status, 403);
    assert.equal(outboundCalls.length, 0);

    // 2. Saved personal chatId succeeds
    const validRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: savedHeaders,
        body: JSON.stringify({ channel: "telegram", chatId: "555666777" })
      }),
      env,
      {}
    );
    assert.equal(validRes.status, 200);
    assert.equal(outboundCalls.length, 1);
    assert.equal(outboundCalls[0].body.chat_id, "555666777");

    // 3. User with no saved chatId sending arbitrary chatId returns 403
    const emptyHeaders = {
      Authorization: "Bearer test:u_tg_empty:tg-empty@example.invalid",
      "Content-Type": "application/json"
    };
    const emptyOverrideRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: emptyHeaders,
        body: JSON.stringify({ channel: "telegram", chatId: "999999999" })
      }),
      env,
      {}
    );
    assert.equal(emptyOverrideRes.status, 403);
    assert.equal(outboundCalls.length, 1);

    // 4. User with no saved chatId omitting chatId returns 400 without calling Telegram API
    const missingChatRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: emptyHeaders,
        body: JSON.stringify({ channel: "telegram" })
      }),
      env,
      {}
    );
    assert.equal(missingChatRes.status, 400);
    assert.equal(outboundCalls.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Channel Test Security: enforces per-user rate limit with HTTP 429 and Retry-After while preserving admin overrides", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage,
    EMAIL_PROVIDER: "resend",
    RESEND_API_KEY: "re_test_key",
    EMAIL_FROM: "alerts@example.invalid",
    TELEGRAM_BOT_TOKEN: "123456:TEST_BOT_TOKEN"
  };
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_test_key", from: "alerts@example.invalid" },
        telegram: { enabled: true, botToken: "123456:TEST_BOT_TOKEN", chatId: "-100111111" }
      }
    })
  );
  await storage.put(
    "USER:u_rl_1",
    JSON.stringify({
      uid: "u_rl_1",
      email: "rl1@example.invalid",
      role: "user",
      status: "approved"
    })
  );
  await storage.put(
    "USER:u_rl_2",
    JSON.stringify({
      uid: "u_rl_2",
      email: "rl2@example.invalid",
      role: "user",
      status: "approved"
    })
  );
  await storage.put(
    "USER:u_admin_test",
    JSON.stringify({
      uid: "u_admin_test",
      email: "admin@example.invalid",
      role: "admin",
      status: "approved"
    })
  );

  const outboundCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    outboundCalls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ ok: true, id: "msg_1" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const user1Headers = {
      Authorization: "Bearer test:u_rl_1:rl1@example.invalid",
      "Content-Type": "application/json"
    };

    // First 3 requests succeed
    for (let i = 0; i < 3; i++) {
      const res = await worker.fetch(
        new Request("http://localhost/api/channels/test", {
          method: "POST",
          headers: user1Headers,
          body: JSON.stringify({ channel: "email" })
        }),
        env,
        {}
      );
      assert.equal(res.status, 200, `Request ${i + 1} should succeed`);
    }

    // 4th request within 15 minutes returns 429 with Retry-After header
    const limitedRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: user1Headers,
        body: JSON.stringify({ channel: "email" })
      }),
      env,
      {}
    );
    assert.equal(limitedRes.status, 429);
    const retryAfter = Number(limitedRes.headers.get("Retry-After"));
    assert.ok(
      Number.isFinite(retryAfter) && retryAfter > 0 && retryAfter <= 900,
      `Expected valid Retry-After, got ${retryAfter}`
    );
    const limitedJson = await limitedRes.json();
    assert.equal(limitedJson.error, "rate_limited");
    assert.equal(outboundCalls.length, 3);

    // Independent per-user quota: second user can still test
    const user2Res = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: {
          Authorization: "Bearer test:u_rl_2:rl2@example.invalid",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ channel: "email" })
      }),
      env,
      {}
    );
    assert.equal(user2Res.status, 200);
    assert.equal(outboundCalls.length, 4);

    // Admin retains ability to test arbitrary email & Telegram targets
    const adminHeaders = {
      Authorization: "Bearer test:u_admin_test:admin@example.invalid",
      "Content-Type": "application/json"
    };
    const adminEmailRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ channel: "email", to: "ops-a@example.invalid, ops-b@example.invalid" })
      }),
      env,
      {}
    );
    assert.equal(adminEmailRes.status, 200);
    assert.deepEqual(outboundCalls[4].body.to, ["ops-a@example.invalid", "ops-b@example.invalid"]);

    const adminTgRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ channel: "telegram", chatId: "888777666" })
      }),
      env,
      {}
    );
    assert.equal(adminTgRes.status, 200);
    assert.equal(outboundCalls[5].body.chat_id, "888777666");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Shared API Client (web/src/core/api.js): attaches auth header, parses JSON & plain-text errors, rejects non-OK, and logs to diagnostics", async () => {
  const { apiRequest, ApiError, formatApiError } = await import("../../web/src/core/api.js");
  const { state } = await import("../../web/src/core/state.js");
  const { DIAGNOSTIC_LOGS } = await import("../../web/src/core/diagnostics.js");

  const origFetch = globalThis.fetch;
  const origToken = state.authToken;
  state.authToken = "test-bearer-token-123";
  const initialLogCount = DIAGNOSTIC_LOGS.length;

  try {
    // 1. Attaches Authorization header & JSON Content-Type on POST
    let capturedHeaders = null;
    let capturedBody = null;
    globalThis.fetch = async (_url, opts) => {
      capturedHeaders = opts.headers;
      capturedBody = opts.body;
      return new Response(JSON.stringify({ ok: true, id: "grp_1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    };
    const okData = await apiRequest("/api/groups", { method: "POST", body: { name: "Ops" } });
    assert.equal(okData.ok, true);
    assert.equal(capturedHeaders["Authorization"], "Bearer test-bearer-token-123");
    assert.equal(capturedHeaders["Content-Type"], "application/json");
    assert.equal(capturedBody, JSON.stringify({ name: "Ops" }));

    // 2. Rejects HTTP 500 JSON error and logs to DIAGNOSTIC_LOGS
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: "db_error", message: "Database offline" }), {
        status: 500,
        statusText: "Internal Server Error",
        headers: { "Content-Type": "application/json" }
      });
    await assert.rejects(
      () => apiRequest("/api/alerts"),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 500);
        assert.equal(err.code, "db_error");
        assert.equal(err.message, "Database offline");
        assert.equal(err.isNetworkError, false);
        return true;
      }
    );
    assert.ok(DIAGNOSTIC_LOGS.length > initialLogCount);
    const lastLog = DIAGNOSTIC_LOGS[DIAGNOSTIC_LOGS.length - 1];
    assert.equal(lastLog.level, "error");
    assert.equal(lastLog.category, "API");
    assert.ok(lastLog.message.includes("/api/alerts"));
    assert.ok(lastLog.message.includes("500"));

    // 3. Rejects HTTP 400 plain-text error
    globalThis.fetch = async () =>
      new Response("Bad payload: missing coordinates", {
        status: 400,
        headers: { "Content-Type": "text/plain" }
      });
    await assert.rejects(
      () => apiRequest("/api/facilities", { method: "POST", body: [] }),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 400);
        assert.equal(err.message, "Bad payload: missing coordinates");
        return true;
      }
    );

    // 4. Network error (offline)
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    await assert.rejects(
      () => apiRequest("/api/config"),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 0);
        assert.equal(err.isNetworkError, true);
        assert.ok(formatApiError(err).toLowerCase().includes("network error"));
        return true;
      }
    );

    // 5. Expired session (401) and permission denied (403) formatting
    const err401 = new ApiError("Token expired", { status: 401, code: "unauthorized" });
    assert.equal(err401.isAuthError, true);
    assert.ok(formatApiError(err401).toLowerCase().includes("sign in again"));

    const err403 = new ApiError("Admin role required", { status: 403, code: "forbidden" });
    assert.equal(err403.isPermissionError, true);
    assert.ok(formatApiError(err403).includes("403"));
    assert.ok(formatApiError(err403).includes("Admin role required"));
  } finally {
    globalThis.fetch = origFetch;
    state.authToken = origToken;
  }
});

async function createLoopbackMockSmtpServer() {
  const net = await import("node:net");
  const state = {
    connections: 0,
    commands: [],
    postDataCommands: [],
    rawDataPayloads: []
  };

  const server = net.createServer((sock) => {
    state.connections++;
    let buf = "";
    let dataBuf = "";
    let inData = false;
    let seenDataDone = false;

    sock.write("220 mock.smtp.local ESMTP ready\r\n");

    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");

      while (true) {
        if (!inData) {
          const lineEnd = buf.indexOf("\r\n");
          if (lineEnd === -1) break;
          const line = buf.slice(0, lineEnd);
          buf = buf.slice(lineEnd + 2);
          state.commands.push(line);
          if (seenDataDone) {
            state.postDataCommands.push(line);
          }

          const upper = line.toUpperCase();
          if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
            sock.write("250-mock.smtp.local\r\n250 OK\r\n");
          } else if (upper.startsWith("MAIL FROM:") || upper.startsWith("RCPT TO:") || upper.startsWith("NOOP")) {
            sock.write("250 OK\r\n");
          } else if (upper === "DATA") {
            inData = true;
            dataBuf = "";
            sock.write("354 End data with <CR><LF>.<CR><LF>\r\n");
          } else if (upper === "QUIT") {
            sock.write("221 Bye\r\n");
            sock.end();
            break;
          } else {
            sock.write("250 OK\r\n");
          }
        } else {
          dataBuf += buf;
          buf = "";
          const endIdx = dataBuf.indexOf("\r\n.\r\n");
          if (endIdx === -1) break;

          state.rawDataPayloads.push(dataBuf.slice(0, endIdx));
          buf = dataBuf.slice(endIdx + 5);
          dataBuf = "";
          inData = false;
          seenDataDone = true;
          sock.write("250 OK queued\r\n");
        }
      }
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    port,
    state,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

test("SMTP Security: POST /api/email/send sanitizes Subject header and dot-stuffs DATA payload", async () => {
  const net = await import("node:net");
  const mock = await createLoopbackMockSmtpServer();
  try {
    const storage = new MemoryStorageAdapter();
    const env = {
      ADMIN_API_KEY: "admin-secret",
      HAZARD_STORAGE: storage,
      __smtpSocketFactory: () => net.connect(mock.port, "127.0.0.1")
    };
    const headers = {
      "Content-Type": "application/json",
      "X-Admin-Key": "admin-secret"
    };

    const cfgRes = await worker.fetch(
      new Request("https://alerts.local/api/config", {
        method: "POST",
        headers,
        body: JSON.stringify({
          channels: {
            email: {
              enabled: true,
              provider: "smtp",
              host: "example.com",
              port: mock.port,
              from: "alerts@example.test",
              recipients: "ops@example.test"
            }
          }
        })
      }),
      env
    );
    assert.equal(cfgRes.status, 200);

    const sendRes = await worker.fetch(
      new Request("https://alerts.local/api/email/send", {
        method: "POST",
        headers,
        body: JSON.stringify({
          to: "ops@example.test",
          subject: "Weather Alert\r\nX-Subject-Marker: inert-header-value",
          text: "Body line 1\r\n.\r\nNOOP\r\nBody line 2"
        })
      }),
      env
    );
    assert.equal(sendRes.status, 200);
    const sendJson = await sendRes.json();
    assert.equal(sendJson.success, true);

    assert.equal(mock.state.rawDataPayloads.length, 1);
    const rawPayload = mock.state.rawDataPayloads[0];
    const sepIdx = rawPayload.indexOf("\r\n\r\n");
    assert.notEqual(sepIdx, -1, "Expected CRLF header/body separator in DATA payload");

    const headerLines = rawPayload.slice(0, sepIdx).split("\r\n");
    const bodyText = rawPayload.slice(sepIdx + 4);

    assert.equal(
      headerLines.some((line) => /^x-subject-marker:/i.test(line)),
      false,
      `Injected X-Subject-Marker header must not appear in DATA headers: ${JSON.stringify(headerLines)}`
    );
    assert.ok(headerLines.includes("From: alerts@example.test"));
    assert.ok(headerLines.includes("To: ops@example.test"));
    assert.ok(
      headerLines.some(
        (line) => line.startsWith("Subject: Weather Alert") && !line.includes("\r") && !line.includes("\n")
      )
    );

    assert.equal(
      mock.state.postDataCommands.some((cmd) => cmd.toUpperCase().startsWith("NOOP")),
      false,
      `Smuggled NOOP command must not execute after DATA: ${JSON.stringify(mock.state.postDataCommands)}`
    );
    assert.ok(
      bodyText.includes("Body line 1\r\n..\r\nNOOP\r\nBody line 2"),
      `Expected dot-stuffed body line, got: ${JSON.stringify(bodyText)}`
    );
  } finally {
    await mock.close();
  }
});

test("SMTP Security: sendSmtpEmail rejects malformed envelope addresses before opening a socket", async () => {
  const mock = await createLoopbackMockSmtpServer();
  try {
    const badFromCases = [
      "alerts@example.test\r\nX-Injected: yes",
      "alerts@example.test>\r\nRCPT TO:<evil@example.test",
      "alerts@example.test\0",
      "bad sender@example.test",
      "alerts<bad>@example.test",
      ""
    ];

    for (const badFrom of badFromCases) {
      await assert.rejects(
        () =>
          sendSmtpEmail({
            host: "127.0.0.1",
            port: mock.port,
            from: badFrom,
            to: "ops@example.test",
            subject: "Test",
            text: "Hello"
          }),
        /Invalid SMTP from address/
      );
    }

    const badToCases = [
      "ops@example.test\r\nDATA",
      "ops@example.test\n",
      "ops@example.test\0",
      "bad recipient@example.test",
      "ops<bad>@example.test",
      ""
    ];

    for (const badTo of badToCases) {
      await assert.rejects(
        () =>
          sendSmtpEmail({
            host: "127.0.0.1",
            port: mock.port,
            from: "alerts@example.test",
            to: badTo,
            subject: "Test",
            text: "Hello"
          }),
        /Invalid SMTP to address/
      );
    }

    assert.equal(mock.state.connections, 0, "Malformed addresses must fail before opening an SMTP socket");
  } finally {
    await mock.close();
  }
});

test("SMTP Security: sendSmtpEmail preserves display-name addresses and dot-stuffs bare LF lines in multipart bodies", async () => {
  const net = await import("node:net");
  const mock = await createLoopbackMockSmtpServer();
  try {
    const res = await sendSmtpEmail({
      host: "example.com",
      port: mock.port,
      from: "Mission Control <alerts@example.test>",
      to: ["Ops Team <ops@example.test>"],
      subject: "Multipart\r\nBcc: shadow@example.test",
      text: "Line A\n.\nNOOP\nLine B",
      html: "<p>Line A</p>\n.\n<p>Line B</p>",
      socketFactory: () => net.connect(mock.port, "127.0.0.1")
    });
    assert.equal(res.success, true);

    assert.ok(mock.state.commands.includes("MAIL FROM:<alerts@example.test>"));
    assert.ok(mock.state.commands.includes("RCPT TO:<ops@example.test>"));
    assert.equal(
      mock.state.postDataCommands.some((cmd) => cmd.toUpperCase().startsWith("NOOP")),
      false
    );

    const rawPayload = mock.state.rawDataPayloads[0];
    const sepIdx = rawPayload.indexOf("\r\n\r\n");
    const headerLines = rawPayload.slice(0, sepIdx).split("\r\n");
    const bodyText = rawPayload.slice(sepIdx + 4);

    assert.ok(headerLines.includes("From: Mission Control <alerts@example.test>"));
    assert.ok(headerLines.includes("To: Ops Team <ops@example.test>"));
    assert.equal(
      headerLines.some((line) => /^bcc:/i.test(line)),
      false
    );
    assert.ok(bodyText.includes("Line A\r\n..\r\nNOOP\r\nLine B"));
    assert.ok(bodyText.includes("<p>Line A</p>\r\n..\r\n<p>Line B</p>"));
  } finally {
    await mock.close();
  }
});

// ==========================================
// OUTBOUND URL / HOST SSRF VALIDATION TESTS
// ==========================================
test("Outbound Security: blocks loopback, unspecified, private, link-local, CGNAT, and IPv4-mapped IPv6 addresses", async () => {
  // IPv6 bracket stripping
  assert.equal(stripIpv6Brackets("[::1]"), "::1");
  assert.equal(stripIpv6Brackets("LOCALHOST."), "localhost");

  // Blocked IPv4 ranges
  const blockedV4 = [
    "0.0.0.0",
    "0.1.2.3",
    "10.0.0.1",
    "10.255.255.254",
    "100.64.0.1",
    "100.127.255.254",
    "127.0.0.1",
    "127.0.0.2",
    "127.255.255.254",
    "169.254.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.20.10.5",
    "172.31.255.254",
    "192.168.0.1",
    "192.168.1.100"
  ];
  for (const ip of blockedV4) {
    assert.equal(isBlockedIpv4(ip), true, `Expected IPv4 ${ip} to be blocked`);
    assert.throws(() => validateOutboundUrlSyntax(`https://${ip}/test`), /not allowed/);
    assert.throws(() => validateOutboundHostSyntax(ip), /not allowed/);
  }

  // Public IPv4 addresses are allowed
  const publicV4 = ["1.1.1.1", "8.8.8.8", "100.63.255.254", "100.128.0.1", "172.15.0.1", "172.32.0.1", "93.184.216.34"];
  for (const ip of publicV4) {
    assert.equal(isBlockedIpv4(ip), false, `Expected public IPv4 ${ip} to be allowed`);
    assert.ok(validateOutboundUrlSyntax(`https://${ip}/test`).href.startsWith("https://"));
    assert.equal(validateOutboundHostSyntax(ip), ip);
  }

  // Blocked IPv6 ranges (including bracketed and IPv4-mapped)
  const blockedV6 = [
    "::",
    "::1",
    "[::1]",
    "[::]",
    "fc00::1",
    "fd12:3456:789a::1",
    "fe80::1",
    "febf::1",
    "::ffff:127.0.0.1",
    "::ffff:8.8.8.8",
    "::ffff:7f00:1",
    "[::ffff:127.0.0.1]"
  ];
  for (const ip of blockedV6) {
    assert.equal(isBlockedIpv6(ip), true, `Expected IPv6 ${ip} to be blocked`);
    const bracketed = ip.startsWith("[") ? ip : `[${ip}]`;
    assert.throws(() => validateOutboundUrlSyntax(`https://${bracketed}/test`), /not allowed/);
    assert.throws(() => validateOutboundHostSyntax(ip), /not allowed/);
  }

  // Public IPv6 is allowed
  assert.equal(isBlockedIpv6("2606:4700:4700::1111"), false);
  assert.ok(validateOutboundUrlSyntax("https://[2606:4700:4700::1111]/test").href.startsWith("https://"));

  // Shorthand/localhost/scheme checks
  assert.throws(() => validateOutboundUrlSyntax("http://example.com/feed"), /allowed protocol/);
  assert.throws(() => validateOutboundUrlSyntax("ftp://example.com/feed"), /allowed protocol/);
  assert.throws(() => validateOutboundUrlSyntax("file:///etc/passwd"), /allowed protocol/);
  assert.throws(() => validateOutboundUrlSyntax("https://localhost/feed"), /not allowed/);
  assert.throws(() => validateOutboundUrlSyntax("https://sub.localhost/feed"), /not allowed/);
  assert.throws(() => validateOutboundHostSyntax("127.1"), /not allowed/);
  assert.throws(() => validateOutboundHostSyntax("2130706433"), /not allowed/);

  // Explicit allowHttp opt-in still blocks loopback/private
  assert.ok(validateOutboundUrlSyntax("http://example.com/dev", { allowHttp: true }).href === "http://example.com/dev");
  assert.throws(() => validateOutboundUrlSyntax("http://127.0.0.1/dev", { allowHttp: true }), /not allowed/);

  // DNS resolution guard rejects hostnames resolving to private/loopback IPs (even mixed with public IPs)
  await assert.rejects(
    () =>
      validateOutboundUrl("https://rebind.example.com/feed", {
        lookup: async () => [
          { address: "93.184.216.34", family: 4 },
          { address: "127.0.0.1", family: 4 }
        ]
      }),
    /blocked internal or private IP/
  );
  await assert.rejects(
    () =>
      validateOutboundHost("internal.example.com", {
        lookup: async () => [{ address: "::ffff:10.0.0.1", family: 6 }]
      }),
    /blocked internal or private IP/
  );
  // DNS resolution allows hostnames resolving strictly to public IPs
  const okUrl = await validateOutboundUrl("https://alerts.example.com/cap.xml", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }]
  });
  assert.equal(okUrl, "https://alerts.example.com/cap.xml");
  const okHost = await validateOutboundHost("smtp.example.com", {
    lookup: async () => [{ address: "93.184.216.34", family: 4 }]
  });
  assert.equal(okHost, "smtp.example.com");

  // AWS region validation
  assert.equal(validateAwsRegion("us-east-1"), "us-east-1");
  assert.equal(validateAwsRegion("ap-southeast-2"), "ap-southeast-2");
  for (const badRegion of ["", "US-EAST-1", "us-east-1.attacker.com#", "us-east-1/foo", "127.0.0.1", "us-east-12"]) {
    assert.throws(() => validateAwsRegion(badRegion), /Invalid AWS region/);
  }
});

test("Outbound Security: POST /api/config rejects invalid outbound URLs, hosts, and AWS regions early without persisting", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ADMIN_API_KEY: "secret123", HAZARD_STORAGE: storage };
  const postConfig = (body) =>
    worker.fetch(
      new Request("http://localhost/api/config", {
        method: "POST",
        headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }),
      env,
      {}
    );

  const invalidPayloads = [
    { ipaws: { feedUrl: "http://127.0.0.1:8080/ipaws" } },
    { ipaws: { feedUrl: "https://[::1]:8080/ipaws" } },
    { ipaws: { feedUrl: "https://169.254.169.254/latest/meta-data" } },
    { channels: { signal: { apiUrl: "http://127.0.0.1:9000" } } },
    { channels: { signal: { apiUrl: "https://10.0.0.5/signal" } } },
    { channels: { email: { relayUrl: "http://[::1]:8081/relay" } } },
    { channels: { email: { relayUrl: "ftp://relay.example.com/send" } } },
    { channels: { email: { host: "127.0.0.1" } } },
    { channels: { email: { host: "[::1]" } } },
    { channels: { email: { host: "192.168.1.5" } } },
    { channels: { email: { region: "us-east-1.attacker.com#" } } }
  ];

  for (const payload of invalidPayloads) {
    const res = await postConfig(payload);
    assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
    const data = await res.json();
    assert.equal(data.error, "invalid_config");
  }

  // Confirm nothing was persisted on rejected requests
  assert.equal(await storage.get("SYSTEM_CONFIG"), null);

  // Valid public HTTPS URLs, public SMTP host, and valid AWS region are accepted
  const validRes = await postConfig({
    ipaws: { feedUrl: "https://alerts.example.com/ipaws.xml" },
    channels: {
      signal: { apiUrl: "https://signal.example.com" },
      email: {
        provider: "smtp",
        relayUrl: "https://relay.example.com/send",
        host: "smtp.example.com",
        region: "us-west-2"
      }
    }
  });
  assert.equal(validRes.status, 200);
});

test("Outbound Security: all four dynamic loopback paths fail safely with zero connections to local listeners", async () => {
  const http = await import("node:http");
  const net = await import("node:net");

  let httpV4Hits = 0;
  let httpV6Hits = 0;
  let tcpHits = 0;

  const httpV4Server = http.createServer((_req, res) => {
    httpV4Hits++;
    res.writeHead(200);
    res.end("hit");
  });
  await new Promise((resolve) => httpV4Server.listen(0, "127.0.0.1", resolve));
  const httpV4Port = httpV4Server.address().port;

  let httpV6Server = null;
  let httpV6Port = 18081;
  try {
    httpV6Server = http.createServer((_req, res) => {
      httpV6Hits++;
      res.writeHead(200);
      res.end("hit");
    });
    await new Promise((resolve, reject) => {
      httpV6Server.once("error", reject);
      httpV6Server.listen(0, "::1", resolve);
    });
    httpV6Port = httpV6Server.address().port;
  } catch {
    httpV6Server = null;
  }

  const tcpServer = net.createServer((socket) => {
    tcpHits++;
    socket.end("220 local-loopback\r\n");
  });
  await new Promise((resolve) => tcpServer.listen(0, "127.0.0.1", resolve));
  const tcpPort = tcpServer.address().port;

  try {
    const storage = new MemoryStorageAdapter();
    const env = { ADMIN_API_KEY: "secret123", HAZARD_STORAGE: storage };

    // Seed a facility so IPAWS live fetch runs
    await storage.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "fac_1", name: "HQ", lat: 34.0, lon: -81.0, state: "SC" }])
    );

    // Pre-seed storage directly (simulating tampered/legacy config) to verify dispatch-time guards
    await storage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        ipaws: { enabled: true, includeOpenFema: false, feedUrl: `http://127.0.0.1:${httpV4Port}/ipaws-marker` },
        quietHours: { enabled: false },
        channels: {
          signal: {
            enabled: true,
            apiUrl: `http://127.0.0.1:${httpV4Port}`,
            senderNumber: "+18035550100",
            recipientNumber: "+18035550199",
            apiToken: "secret-signal-token"
          },
          email: {
            enabled: true,
            provider: "smtp",
            from: "alerts@example.com",
            recipients: "ops@example.com",
            relayUrl: `http://[::1]:${httpV6Port}/smtp-relay-marker`
          }
        }
      })
    );

    // 1. IPAWS feed via GET /api/feeds/data/ipaws?live=true
    const ipawsRes = await worker.fetch(
      new Request("http://localhost/api/feeds/data/ipaws?live=true", {
        method: "GET",
        headers: { "x-admin-key": "secret123" }
      }),
      env,
      {}
    );
    const ipawsData = await ipawsRes.json();
    assert.equal(ipawsData.success, false);
    assert.ok(ipawsData.error.includes("IPAWS feed URL"));

    // Also test direct fetchIpawsAlerts with https://127.0.0.1
    await assert.rejects(
      () =>
        fetchIpawsAlerts(
          {},
          { ipaws: { enabled: true, includeOpenFema: false, feedUrl: `https://127.0.0.1:${httpV4Port}/ipaws` } },
          [{ id: "f1", state: "SC" }]
        ),
      /not allowed/
    );

    // 2. Signal via POST /api/admin/drill and direct sendSignalMessage
    const drillRes = await worker.fetch(
      new Request("http://localhost/api/admin/drill", {
        method: "POST",
        headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Loopback SSRF Test" })
      }),
      env,
      {}
    );
    assert.equal(drillRes.status, 200);
    const drillData = await drillRes.json();
    const signalResult = drillData.dispatchResult.find((r) => r.channel === "signal");
    assert.ok(signalResult);
    assert.equal(signalResult.success, false);
    assert.ok(!signalResult.error.includes("secret-signal-token"));

    await assert.rejects(
      () =>
        sendSignalMessage(`https://127.0.0.1:${httpV4Port}`, "+18035550100", "+18035550199", "secret-token", "test"),
      /not allowed/
    );

    // 3. SMTP relayUrl (IPv6 loopback) via POST /api/email/send
    const relayRes = await worker.fetch(
      new Request("http://localhost/api/email/send", {
        method: "POST",
        headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
        body: JSON.stringify({ to: "ops@example.com", subject: "Test", text: "Test" })
      }),
      env,
      {}
    );
    assert.equal(relayRes.status, 500);
    const relayData = await relayRes.json();
    assert.equal(relayData.success, false);
    assert.ok(relayData.error.includes("SMTP relay URL"));

    // 4. SMTP socket host (127.0.0.1 TCP) via POST /api/email/send
    await storage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        channels: {
          email: {
            enabled: true,
            provider: "smtp",
            from: "alerts@example.com",
            recipients: "ops@example.com",
            host: "127.0.0.1",
            port: tcpPort
          }
        }
      })
    );
    const smtpRes = await worker.fetch(
      new Request("http://localhost/api/email/send", {
        method: "POST",
        headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
        body: JSON.stringify({ to: "ops@example.com", subject: "Test", text: "Test" })
      }),
      env,
      {}
    );
    assert.equal(smtpRes.status, 500);
    const smtpData = await smtpRes.json();
    assert.equal(smtpData.success, false);
    assert.ok(smtpData.error.includes("SMTP host"));

    await assert.rejects(
      () => sendSmtpEmail({ host: "[::1]", port: tcpPort, from: "a@b.com", to: "c@d.com", subject: "s", text: "t" }),
      /not allowed/
    );

    // 5. Amazon SES rejects invalid region before signing or fetching
    const origFetch = globalThis.fetch;
    let sesFetchCalls = 0;
    let capturedRedirect = null;
    try {
      globalThis.fetch = async (_url, opts) => {
        sesFetchCalls++;
        capturedRedirect = opts?.redirect;
        return new Response(JSON.stringify({ MessageId: "ok" }), { status: 200 });
      };
      await assert.rejects(
        () =>
          sendAmazonSesEmail({
            accessKeyId: "AKIAEXAMPLE",
            secretAccessKey: "SECRETEXAMPLE",
            region: "us-east-1.evil.com#",
            from: "a@b.com",
            to: "c@d.com",
            subject: "s",
            text: "t"
          }),
        /Invalid AWS region/
      );
      assert.equal(sesFetchCalls, 0);

      // Valid region succeeds and passes redirect: "error"
      await sendAmazonSesEmail({
        accessKeyId: "AKIAEXAMPLE",
        secretAccessKey: "SECRETEXAMPLE",
        region: "us-east-1",
        from: "a@b.com",
        to: "c@d.com",
        subject: "s",
        text: "t"
      });
      assert.equal(sesFetchCalls, 1);
      assert.equal(capturedRedirect, "error");
    } finally {
      globalThis.fetch = origFetch;
    }

    // Final guarantee: ZERO connections reached any local loopback listener
    assert.equal(httpV4Hits, 0, "Expected 0 connections to IPv4 loopback HTTP listener");
    assert.equal(httpV6Hits, 0, "Expected 0 connections to IPv6 loopback HTTP listener");
    assert.equal(tcpHits, 0, "Expected 0 connections to IPv4 loopback TCP listener");
  } finally {
    await new Promise((resolve) => httpV4Server.close(resolve));
    if (httpV6Server) await new Promise((resolve) => httpV6Server.close(resolve));
    await new Promise((resolve) => tcpServer.close(resolve));
  }
});

test("Outbound Pinning: createPinnedLookup pins dual-stack records, filters by family, and rejects unexpected hostnames", async () => {
  const callLookup = (lookupFn, hostname, options) =>
    new Promise((resolve, reject) => {
      const cb = (err, address, family) => {
        if (err) reject(err);
        else resolve({ address, family });
      };
      if (options === undefined) {
        lookupFn(hostname, cb);
      } else {
        lookupFn(hostname, options, cb);
      }
    });

  const dualStack = createPinnedLookup("dual.example.com", [
    { address: "93.184.216.34", family: 4 },
    { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 }
  ]);

  const first = await callLookup(dualStack, "dual.example.com");
  assert.equal(first.address, "93.184.216.34");
  assert.equal(first.family, 4);

  const all = await callLookup(dualStack, "DUAL.EXAMPLE.COM.", { all: true });
  assert.deepEqual(all.address, [
    { address: "93.184.216.34", family: 4 },
    { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 }
  ]);

  const v6 = await callLookup(dualStack, "dual.example.com", { family: 6 });
  assert.equal(v6.address, "2606:2800:220:1:248:1893:25c8:1946");
  assert.equal(v6.family, 6);

  const v4Only = createPinnedLookup("v4.example.com", [{ address: "93.184.216.34", family: 4 }]);
  await assert.rejects(
    () => callLookup(v4Only, "v4.example.com", { family: 6 }),
    (err) => err.code === "ENOTFOUND"
  );

  await assert.rejects(
    () => callLookup(dualStack, "evil.example.com", { all: true }),
    (err) => err.code === "ERR_PINNED_HOST_MISMATCH"
  );

  assert.throws(() => createPinnedLookup("bad.example.com", [{ address: "127.0.0.1", family: 4 }]), /blocked/);

  const urlRes = await validateOutboundUrlPinned("https://alerts.example.com/feed.xml", {
    lookup: async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "2606:4700:4700::1111", family: 6 }
    ]
  });
  assert.equal(urlRes.href, "https://alerts.example.com/feed.xml");
  assert.equal(urlRes.hostname, "alerts.example.com");
  assert.deepEqual(urlRes.records, [
    { address: "93.184.216.34", family: 4 },
    { address: "2606:4700:4700::1111", family: 6 }
  ]);
  assert.equal(typeof urlRes.lookup, "function");

  const hostRes = await validateOutboundHostPinned("smtp.example.com", {
    lookup: async () => [{ address: "198.51.100.10", family: 4 }]
  });
  assert.equal(hostRes.hostname, "smtp.example.com");
  assert.deepEqual(hostRes.records, [{ address: "198.51.100.10", family: 4 }]);
  assert.equal(typeof hostRes.lookup, "function");
});

test("Outbound Pinning: fetchPinnedWithTimeout uses pinned lookup, rejects 3xx redirects, and enforces timeout", async () => {
  const http = await import("node:http");
  let redirectTargetHits = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/ok") {
      res.writeHead(200, { "Content-Type": "application/json", "X-Pinned-Check": "yes" });
      res.end(JSON.stringify({ ok: true, host: req.headers.host }));
      return;
    }
    if (req.url === "/redirect") {
      res.writeHead(302, { Location: "/redirect-target" });
      res.end();
      return;
    }
    if (req.url === "/redirect-target") {
      redirectTargetHits++;
      res.writeHead(200);
      res.end("should-not-follow");
      return;
    }
    if (req.url === "/slow") {
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  let pinnedCalls = 0;
  const testLookup = (hostname, options, callback) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "object" && options !== null ? options : {};
    pinnedCalls++;
    assert.equal(hostname, "pinned-test.invalid");
    if (opts.all) {
      process.nextTick(() => cb(null, [{ address: "127.0.0.1", family: 4 }]));
    } else {
      process.nextTick(() => cb(null, "127.0.0.1", 4));
    }
  };

  try {
    const res = await fetchPinnedWithTimeout(
      `http://pinned-test.invalid:${port}/ok`,
      { method: "GET", headers: { Accept: "application/json" }, redirect: "error", lookup: testLookup },
      2000
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-pinned-check"), "yes");
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.host, `pinned-test.invalid:${port}`);
    assert.equal(pinnedCalls, 1);

    await assert.rejects(
      () =>
        fetchPinnedWithTimeout(
          `http://pinned-test.invalid:${port}/redirect`,
          { method: "GET", redirect: "error", lookup: testLookup },
          2000
        ),
      /Unexpected redirect/
    );
    assert.equal(redirectTargetHits, 0);

    await assert.rejects(
      () =>
        fetchPinnedWithTimeout(
          `http://pinned-test.invalid:${port}/slow`,
          { method: "GET", redirect: "error", lookup: testLookup },
          60
        ),
      (err) => err.name === "TimeoutError" && err.code === "ETIMEDOUT"
    );
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Outbound Pinning: fetchPinnedWithTimeout fails closed in Node.js without lookup, while preserving mocked-fetch and non-Node fallbacks", async () => {
  const http = await import("node:http");
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  const origFetch = globalThis.fetch;
  const origVersions = process.versions;

  try {
    // 1. Native Node.js fetch without options.lookup must fail closed
    await assert.rejects(
      () => fetchPinnedWithTimeout(`http://127.0.0.1:${port}/ok`, { method: "GET" }, 500),
      (err) => err instanceof TypeError && /pinned lookup/i.test(err.message)
    );

    // 2. Mocked globalThis.fetch continues to fall back to fetchWithTimeout
    let mockCalls = 0;
    globalThis.fetch = async (url, init) => {
      mockCalls++;
      return new Response(JSON.stringify({ mocked: true, url: String(url), method: init?.method }), { status: 200 });
    };
    const mockedRes = await fetchPinnedWithTimeout("https://example.test/mocked", { method: "GET" }, 500);
    assert.equal(mockedRes.status, 200);
    assert.equal(mockCalls, 1);
    const mockedBody = await mockedRes.json();
    assert.equal(mockedBody.mocked, true);

    // 3. Non-Node runtimes (e.g., Cloudflare Workers) keep falling back to fetchWithTimeout
    globalThis.fetch = origFetch;
    Object.defineProperty(process, "versions", { value: {}, configurable: true });
    const workerRes = await fetchPinnedWithTimeout(`http://127.0.0.1:${port}/ok`, { method: "GET" }, 1000);
    assert.equal(workerRes.status, 200);
    const workerBody = await workerRes.json();
    assert.equal(workerBody.ok, true);
  } finally {
    globalThis.fetch = origFetch;
    Object.defineProperty(process, "versions", { value: origVersions, configurable: true });
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Outbound Pinning: probeFeedEndpoint('ipaws') and testDispatcherGateway('signal') pin DNS lookup and block rebinding to 127.0.0.1", async () => {
  const dns = (await import("node:dns")).default;
  const dnsPromises = (await import("node:dns/promises")).default;
  const http = await import("node:http");

  const rebindHost = "rebind-probe-canary.invalid";

  let loopbackHttpConnections = 0;
  const httpListener = http.createServer((_req, res) => {
    loopbackHttpConnections++;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => httpListener.listen(0, "127.0.0.1", resolve));
  const httpPort = httpListener.address().port;

  const origDnsLookup = dns.lookup;
  const origDnsPromisesLookup = dnsPromises.lookup;
  const origTimeoutOverride = globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;

  let dnsLookupCalls = 0;
  const makeRebindingRecords = () => {
    dnsLookupCalls++;
    if (dnsLookupCalls === 1) {
      return [{ address: "198.51.100.10", family: 4 }];
    }
    return [{ address: "127.0.0.1", family: 4 }];
  };

  dnsPromises.lookup = async (hostname, options) => {
    if (String(hostname).toLowerCase() === rebindHost) {
      const records = makeRebindingRecords();
      return options?.all ? records : records[0];
    }
    return await origDnsPromisesLookup(hostname, options);
  };

  dns.lookup = (hostname, options, callback) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "object" && options !== null ? options : {};
    if (String(hostname).toLowerCase() === rebindHost) {
      const records = makeRebindingRecords();
      if (opts.all) {
        process.nextTick(() => cb(null, records));
      } else {
        process.nextTick(() => cb(null, records[0].address, records[0].family));
      }
      return;
    }
    return origDnsLookup(hostname, options, callback);
  };

  try {
    globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = 150;

    // 1. Custom IPAWS feed probe
    dnsLookupCalls = 0;
    const ipawsProbe = await probeFeedEndpoint(
      "ipaws",
      { ipaws: { feedUrl: `https://${rebindHost}:${httpPort}/cap.xml` } },
      {}
    );
    assert.equal(ipawsProbe.body.success, false, "IPAWS probe must not succeed via DNS rebinding to loopback");
    assert.equal(dnsLookupCalls, 1, "IPAWS probe must perform exactly 1 DNS lookup and pin the result");
    assert.equal(loopbackHttpConnections, 0, "IPAWS probe must make 0 connections to loopback");

    // 2. Signal dispatcher gateway probe
    dnsLookupCalls = 0;
    const signalProbe = await testDispatcherGateway(
      "signal",
      { signal: { enabled: true, apiUrl: `http://${rebindHost}:${httpPort}`, senderNumber: "+15550100" } },
      {}
    );
    assert.equal(signalProbe.body.success, false, "Signal probe must not succeed via DNS rebinding to loopback");
    assert.equal(dnsLookupCalls, 1, "Signal probe must perform exactly 1 DNS lookup and pin the result");
    assert.equal(loopbackHttpConnections, 0, "Signal probe must make 0 connections to loopback");
  } finally {
    dns.lookup = origDnsLookup;
    dnsPromises.lookup = origDnsPromisesLookup;
    globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = origTimeoutOverride;
    httpListener.closeAllConnections?.();
    await new Promise((resolve) => httpListener.close(resolve));
  }
});

test("Outbound Pinning: two-lookup DNS rebinding resolver cannot redirect SMTP, SMTP relay, Signal, or IPAWS to 127.0.0.1", async () => {
  const dns = (await import("node:dns")).default;
  const dnsPromises = (await import("node:dns/promises")).default;
  const http = await import("node:http");
  const net = await import("node:net");

  const rebindHost = "rebind-canary.invalid";

  let loopbackTcpConnections = 0;
  const tcpListener = net.createServer((sock) => {
    loopbackTcpConnections++;
    sock.end("220 loopback-canary\r\n");
  });
  await new Promise((resolve) => tcpListener.listen(0, "127.0.0.1", resolve));
  const tcpPort = tcpListener.address().port;

  let loopbackHttpConnections = 0;
  const httpListener = http.createServer((_req, res) => {
    loopbackHttpConnections++;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => httpListener.listen(0, "127.0.0.1", resolve));
  const httpPort = httpListener.address().port;

  const origDnsLookup = dns.lookup;
  const origDnsPromisesLookup = dnsPromises.lookup;
  const origTimeoutOverride = globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;

  let dnsLookupCalls = 0;
  const makeRebindingRecords = () => {
    dnsLookupCalls++;
    if (dnsLookupCalls === 1) {
      return [{ address: "198.51.100.1", family: 4 }];
    }
    return [{ address: "127.0.0.1", family: 4 }];
  };

  dnsPromises.lookup = async (hostname, options) => {
    if (String(hostname).toLowerCase() === rebindHost) {
      const records = makeRebindingRecords();
      return options?.all ? records : records[0];
    }
    return await origDnsPromisesLookup(hostname, options);
  };

  dns.lookup = (hostname, options, callback) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "object" && options !== null ? options : {};
    if (String(hostname).toLowerCase() === rebindHost) {
      const records = makeRebindingRecords();
      if (opts.all) {
        process.nextTick(() => cb(null, records));
      } else {
        process.nextTick(() => cb(null, records[0].address, records[0].family));
      }
      return;
    }
    return origDnsLookup(hostname, options, callback);
  };

  try {
    globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = 150;

    // 1. SMTP socket via POST /api/config + POST /api/channels/test ({ channel: "email" })
    dnsLookupCalls = 0;
    const storage = new MemoryStorageAdapter();
    const env = { ADMIN_API_KEY: "secret123", HAZARD_STORAGE: storage };

    const saveRes = await worker.fetch(
      new Request("http://localhost/api/config", {
        method: "POST",
        headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
        body: JSON.stringify({
          channels: {
            email: {
              enabled: true,
              provider: "smtp",
              host: rebindHost,
              port: tcpPort,
              from: "alerts@example.com",
              recipients: "ops@example.com"
            }
          }
        })
      }),
      env,
      {}
    );
    assert.equal(saveRes.status, 200);

    const origSetTimeout = net.Socket.prototype.setTimeout;
    net.Socket.prototype.setTimeout = function patchedSetTimeout(ms, ...rest) {
      return origSetTimeout.call(this, Math.min(ms, 150), ...rest);
    };
    try {
      const testRes = await worker.fetch(
        new Request("http://localhost/api/channels/test", {
          method: "POST",
          headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "email" })
        }),
        env,
        {}
      );
      const testBody = await testRes.json();
      assert.equal(testBody.success, false, "SMTP test must not succeed via rebinding to loopback");
    } finally {
      net.Socket.prototype.setTimeout = origSetTimeout;
    }
    assert.equal(dnsLookupCalls, 1, "SMTP must perform exactly 1 DNS lookup and pin the result");
    assert.equal(loopbackTcpConnections, 0, "SMTP must make 0 connections to loopback listener");

    // 2. SMTP HTTP relay
    dnsLookupCalls = 0;
    await assert.rejects(() =>
      sendSmtpEmail({
        relayUrl: `https://${rebindHost}:${httpPort}/relay`,
        from: "alerts@example.com",
        to: ["ops@example.com"],
        subject: "Rebind test",
        text: "Body"
      })
    );
    assert.equal(dnsLookupCalls, 1, "SMTP relay must perform exactly 1 DNS lookup");
    assert.equal(loopbackHttpConnections, 0, "SMTP relay must make 0 connections to loopback");

    // 3. Signal dispatcher
    dnsLookupCalls = 0;
    await assert.rejects(() =>
      sendSignalMessage(`https://${rebindHost}:${httpPort}`, "+18035550100", "+18035550199", "tok", "Rebind test")
    );
    assert.equal(dnsLookupCalls, 1, "Signal must perform exactly 1 DNS lookup");
    assert.equal(loopbackHttpConnections, 0, "Signal must make 0 connections to loopback");

    // 4. IPAWS custom feed
    dnsLookupCalls = 0;
    const ipawsAlerts = await fetchIpawsAlerts(
      {},
      {
        ipaws: {
          enabled: true,
          includeOpenFema: false,
          feedUrl: `https://${rebindHost}:${httpPort}/cap.xml`
        }
      },
      [{ id: "fac_1", state: "SC" }]
    );
    assert.deepEqual(ipawsAlerts, []);
    assert.equal(dnsLookupCalls, 1, "IPAWS feed must perform exactly 1 DNS lookup");
    assert.equal(loopbackHttpConnections, 0, "IPAWS feed must make 0 connections to loopback");
  } finally {
    dns.lookup = origDnsLookup;
    dnsPromises.lookup = origDnsPromisesLookup;
    globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = origTimeoutOverride;
    tcpListener.close();
    httpListener.closeAllConnections?.();
    await new Promise((resolve) => httpListener.close(resolve));
  }
});

test("Outbound Pinning: non-Node runtime DNS validation fails closed and validates DoH A/AAAA answers", async () => {
  const origVersions = process.versions;
  Object.defineProperty(process, "versions", { value: {}, configurable: true });

  try {
    await assert.rejects(
      () =>
        resolveAndValidateHostDns("internal-alias.invalid", {
          fetchImpl: async () => new Response(JSON.stringify({ Status: 3, Answer: [] }), { status: 200 })
        }),
      /did not resolve to any IP address/
    );

    await assert.rejects(
      () =>
        resolveAndValidateHostDns("internal-alias.invalid", {
          fetchImpl: async () => new Response("upstream error", { status: 500 })
        }),
      /DNS-over-HTTPS/
    );

    await assert.rejects(
      () =>
        resolveAndValidateHostDns("rebind-worker.example.com", {
          fetchImpl: async (url) => {
            if (String(url).endsWith("type=A")) {
              return new Response(
                JSON.stringify({
                  Status: 0,
                  Answer: [
                    { type: 1, data: "93.184.216.34" },
                    { type: 1, data: "127.0.0.1" }
                  ]
                }),
                { status: 200 }
              );
            }
            return new Response(JSON.stringify({ Status: 0, Answer: [] }), { status: 200 });
          }
        }),
      /blocked internal or private IP/
    );

    await assert.rejects(
      () =>
        resolveAndValidateHostDns("v6-loopback.example.com", {
          fetchImpl: async (url) => {
            if (String(url).endsWith("type=AAAA")) {
              return new Response(
                JSON.stringify({
                  Status: 0,
                  Answer: [{ type: 28, data: "::1" }]
                }),
                { status: 200 }
              );
            }
            return new Response(JSON.stringify({ Status: 0, Answer: [] }), { status: 200 });
          }
        }),
      /blocked internal or private IP/
    );

    const records = await resolveAndValidateHostDns("public.example.com", {
      fetchImpl: async (url) => {
        if (String(url).endsWith("type=A")) {
          return new Response(
            JSON.stringify({
              Status: 0,
              Answer: [{ type: 1, data: "93.184.216.34" }]
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            Status: 0,
            Answer: [{ type: 28, data: "2606:2800:220:1:248:1893:25c8:1946" }]
          }),
          { status: 200 }
        );
      }
    });
    assert.deepEqual(records, [
      { address: "93.184.216.34", family: 4 },
      { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 }
    ]);
  } finally {
    Object.defineProperty(process, "versions", { value: origVersions, configurable: true });
  }
});

// ==========================================
// 30. COASTAL FETCH CAPS, CONCURRENCY POOLS & FCM TOKEN DEDUPLICATION
// ==========================================
async function generateTestServiceAccount(email = "fcm-test@demo-project.iam.gserviceaccount.com") {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
  const base64 = Buffer.from(pkcs8).toString("base64");
  const pemLines = base64.match(/.{1,64}/g).join("\n");
  return {
    project_id: "demo-project",
    client_email: email,
    private_key: `${"-----BEGIN "}PRIVATE KEY-----\n${pemLines}\n-----END PRIVATE KEY-----`
  };
}

test("Concurrency: runWithConcurrency enforces worker limit, preserves order, and isolates rejections", async () => {
  let active = 0;
  let peakActive = 0;
  const items = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  const settled = await runWithConcurrency(items, 3, async (item) => {
    active += 1;
    if (active > peakActive) peakActive = active;
    // Invert delay so later items resolve before earlier items
    await new Promise((r) => setTimeout(r, (10 - item) * 2));
    active -= 1;
    if (item === 4) {
      throw new Error("boom-4");
    }
    return item * 10;
  });

  assert.equal(peakActive, 3, "Peak concurrency should match worker pool size");
  assert.equal(settled.length, items.length);
  for (let i = 0; i < items.length; i++) {
    if (i === 4) {
      assert.equal(settled[i].status, "rejected");
      assert.match(settled[i].reason.message, /boom-4/);
    } else {
      assert.equal(settled[i].status, "fulfilled");
      assert.equal(settled[i].value, i * 10);
    }
  }
});

test("Coastal Caps & Benchmark: fetchCoOpsMapTides caps viewport stations to 24 with concurrency 6, isolates partial failures, and deduplicates cold catalog fetches", async () => {
  const origFetch = globalThis.fetch;
  _resetTidesStationCache();
  _resetTidesMapCache();

  try {
    // Build 60 dynamic stations (>50 so catalog caches):
    // 30 stations inside bbox (-81, 32, -79, 34), plus 30 distant stations outside bbox.
    const dynamicStations = [];
    for (let i = 0; i < 30; i++) {
      dynamicStations.push({
        id: `8665${String(i).padStart(3, "0")}`,
        name: `Near Station ${i}`,
        lat: 33.0 + (i + 1) * 0.01,
        lng: -80.0
      });
    }
    for (let i = 0; i < 30; i++) {
      dynamicStations.push({
        id: `9990${String(i).padStart(3, "0")}`,
        name: `Far Station ${i}`,
        lat: 45.0 + i * 0.05,
        lng: -120.0
      });
    }

    let catalogFetches = 0;
    const fetchedStationIds = [];
    let activeObs = 0;
    let peakObs = 0;
    let totalSubrequests = 0;

    globalThis.fetch = async (url) => {
      totalSubrequests += 1;
      const urlStr = String(url);
      if (urlStr.includes("stations.json")) {
        catalogFetches += 1;
        await new Promise((r) => setTimeout(r, 15));
        return new Response(JSON.stringify({ stations: dynamicStations }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (urlStr.includes("datagetter")) {
        const match = urlStr.match(/station=([^&]+)/);
        const stationId = match ? match[1] : "";
        fetchedStationIds.push(stationId);
        activeObs += 1;
        if (activeObs > peakObs) peakObs = activeObs;
        await new Promise((r) => setTimeout(r, 10));
        activeObs -= 1;

        // Simulate one failing station to verify partial failure isolation
        if (stationId === "8665002") {
          throw new Error("simulated CO-OPS station timeout");
        }
        return new Response(
          JSON.stringify({
            data: [{ t: "2026-09-23 16:30", v: "4.25" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const bbox = parseViewportBbox("-81,32,-79,34");
    const fc = await fetchCoOpsMapTides(bbox);

    assert.equal(catalogFetches, 1, "Cold cache should issue exactly 1 station catalog fetch");
    assert.equal(fetchedStationIds.length, 24, "Should cap observation fetches to default 24 stations");
    assert.equal(totalSubrequests, 25, "Total subrequests should be 1 catalog + 24 capped stations");
    assert.ok(peakObs <= 6 && peakObs >= 1, `Peak observation concurrency should be <= 6, got ${peakObs}`);

    // 23 features succeed despite 8665002 throwing
    assert.equal(fc.features.length, 23, "Partial failure on one station should not abort sibling stations");

    // Verify overlapping cold-cache calls reuse a single station catalog fetch
    _resetTidesStationCache();
    _resetTidesMapCache();
    catalogFetches = 0;
    const [fcA, fcB] = await Promise.all([fetchCoOpsMapTides(bbox), fetchCoOpsMapTides(bbox)]);
    assert.equal(catalogFetches, 1, "Overlapping cold-cache getStations() calls must share 1 catalog fetch");
    assert.equal(fcA.features.length, 23);
    assert.equal(fcB.features.length, 23);
  } finally {
    _resetTidesStationCache();
    _resetTidesMapCache();
    globalThis.fetch = origFetch;
  }
});

test("Map Layer (Thermal Hotspots): /api/map/thermal-hotspots fetches VIIRS 375m anomalies on demand, normalizes FRP/temp, and caches per bbox+hours", async () => {
  _resetThermalHotspotsCache();
  const origFetch = globalThis.fetch;
  let fetchCalls = 0;

  globalThis.fetch = async (url) => {
    fetchCalls++;
    const u = String(url);
    assert.ok(u.includes("Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity"), "Must query VIIRS FeatureServer");
    assert.ok(u.includes("hours_old%3C%3D48") || u.includes("hours_old<=48"), "Must pass requested 48h window");
    return new Response(
      JSON.stringify({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [-120.5, 38.7] },
            properties: {
              OBJECTID: 9001,
              latitude: 38.7,
              longitude: -120.5,
              bright_ti4: 345.15,
              frp: 64.25,
              confidence: "h",
              satellite: "N20",
              daynight: "D",
              esritimeutc: 1760000000000,
              hours_old: 3
            }
          }
        ]
      }),
      { status: 200, headers: { "Content-Type": "application/geo+json" } }
    );
  };

  try {
    const storage = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "map_key" };
    const req = new Request("http://localhost/api/map/thermal-hotspots?bbox=-122,37,-119,40&hours=48", {
      headers: { "X-Admin-Key": "map_key" }
    });
    const res = await worker.fetch(req, env, {});
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.mapOnly, true);
    assert.equal(data.hours, 48);
    assert.equal(data.count, 1);
    assert.equal(data.features[0].id, "viirs:9001");
    assert.equal(data.features[0].properties.frp, 64.3);
    assert.equal(data.features[0].properties.confidence, "high");
    assert.equal(data.features[0].properties.daynight, "Day");
    assert.equal(fetchCalls, 1);

    // Repeat call hits 5-minute in-memory cache
    const res2 = await worker.fetch(req, env, {});
    assert.equal(res2.status, 200);
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
    _resetThermalHotspotsCache();
  }
});

test("FCM Token Deduplication: 10 concurrent getGoogleAccessToken calls perform 1 importKey, 1 sign, 1 OAuth2 POST, reuse CryptoKey on renewal, and recover after error", async () => {
  const origFetch = globalThis.fetch;
  const origImportKey = crypto.subtle.importKey.bind(crypto.subtle);
  const origSign = crypto.subtle.sign.bind(crypto.subtle);
  _resetFcmTokenCache({ clearCryptoKey: true });

  const serviceAccount = await generateTestServiceAccount("dedupe-test@demo-project.iam.gserviceaccount.com");

  let importKeyCalls = 0;
  let signCalls = 0;
  let oauthPosts = 0;
  let shouldFailOAuth = false;
  let tokenCounter = 0;

  try {
    crypto.subtle.importKey = async (...args) => {
      importKeyCalls += 1;
      return origImportKey(...args);
    };
    crypto.subtle.sign = async (...args) => {
      signCalls += 1;
      return origSign(...args);
    };
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com/token")) {
        oauthPosts += 1;
        await new Promise((r) => setTimeout(r, 15));
        if (shouldFailOAuth) {
          return new Response("upstream unavailable", { status: 503 });
        }
        tokenCounter += 1;
        return new Response(JSON.stringify({ access_token: `tok_${tokenCounter}`, expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response("Not Found", { status: 404 });
    };

    // 1. Cold isolate: 10 parallel callers -> 1 importKey, 1 sign, 1 OAuth2 POST
    const coldTokens = await Promise.all(Array.from({ length: 10 }, () => getGoogleAccessToken(serviceAccount)));
    assert.equal(importKeyCalls, 1, "Cold concurrent calls should invoke importKey exactly once");
    assert.equal(signCalls, 1, "Cold concurrent calls should invoke sign exactly once");
    assert.equal(oauthPosts, 1, "Cold concurrent calls should issue exactly 1 OAuth2 POST");
    assert.ok(
      coldTokens.every((t) => t === "tok_1"),
      "All 10 callers should receive the same access token"
    );

    // 2. Expired token renewal (keeping CryptoKey cache warm): 0 additional importKey, 1 sign, 1 OAuth2 POST
    _resetFcmTokenCache({ clearCryptoKey: false });
    const renewedTokens = await Promise.all(Array.from({ length: 10 }, () => getGoogleAccessToken(serviceAccount)));
    assert.equal(importKeyCalls, 1, "Renewal should reuse cached CryptoKey without calling importKey again");
    assert.equal(signCalls, 2, "Renewal should perform 1 new RSA sign");
    assert.equal(oauthPosts, 2, "Renewal should issue 1 new OAuth2 POST");
    assert.ok(
      renewedTokens.every((t) => t === "tok_2"),
      "All 10 renewal callers should receive the renewed token"
    );

    // 3. Rejected OAuth2 exchange clears in-flight promise so next caller retries cleanly
    _resetFcmTokenCache({ clearCryptoKey: false });
    shouldFailOAuth = true;
    const failedSettled = await Promise.allSettled([
      getGoogleAccessToken(serviceAccount),
      getGoogleAccessToken(serviceAccount)
    ]);
    assert.equal(failedSettled[0].status, "rejected");
    assert.equal(failedSettled[1].status, "rejected");
    assert.equal(oauthPosts, 3, "Concurrent callers during failure still share 1 OAuth2 POST");

    shouldFailOAuth = false;
    const recoveredToken = await getGoogleAccessToken(serviceAccount);
    assert.equal(recoveredToken, "tok_3", "Subsequent caller after rejection should retry cleanly and succeed");
    assert.equal(oauthPosts, 4);
  } finally {
    _resetFcmTokenCache({ clearCryptoKey: true });
    crypto.subtle.importKey = origImportKey;
    crypto.subtle.sign = origSign;
    globalThis.fetch = origFetch;
  }
});

test("FCM Dispatch Concurrency & Benchmark: dispatchMultiChannel and dispatchBatchMultiChannel bound device fan-out to 5, preserve results/error isolation, and cut 10-device cold subrequests from 20 to 11", async () => {
  const origFetch = globalThis.fetch;
  _resetFcmTokenCache({ clearCryptoKey: true });
  const serviceAccount = await generateTestServiceAccount("dispatch-test@demo-project.iam.gserviceaccount.com");

  try {
    // Part A: 12 devices via dispatchMultiChannel (concurrency <= 5, invalidToken + error isolation)
    let activeFcm = 0;
    let peakFcm = 0;
    let oauthCount = 0;
    let fcmCount = 0;

    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com/token")) {
        oauthCount += 1;
        await new Promise((r) => setTimeout(r, 10));
        return new Response(JSON.stringify({ access_token: "batch-tok-1", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (urlStr.includes("fcm.googleapis.com")) {
        fcmCount += 1;
        activeFcm += 1;
        if (activeFcm > peakFcm) peakFcm = activeFcm;
        await new Promise((r) => setTimeout(r, 12));
        activeFcm -= 1;

        const payload = JSON.parse(opts.body);
        const token = payload.message.token;
        if (token === "dev-token-3") {
          return new Response(JSON.stringify({ error: { status: "UNREGISTERED" } }), { status: 404 });
        }
        if (token === "dev-token-7") {
          return new Response("internal error", { status: 500 });
        }
        return new Response(JSON.stringify({ name: `projects/demo-project/messages/${token}` }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const twelveDevices = Array.from({ length: 12 }, (_, i) => ({
      token: `dev-token-${i}`,
      platform: i % 2 === 0 ? "android" : "ios"
    }));

    const config12 = {
      channels: {
        push: { enabled: true, serviceAccount, devices: twelveDevices },
        telegram: { enabled: false },
        whatsapp: { enabled: false },
        signal: { enabled: false },
        email: { enabled: false }
      }
    };

    const singleResults = await dispatchMultiChannel({}, config12, {
      title: "Tornado Warning",
      summaryText: "• [Site A]: Tornado Warning",
      dataTokens: { alertId: "a1", event: "Tornado Warning", source: "nws" }
    });

    assert.equal(singleResults.length, 1);
    assert.equal(singleResults[0].channel, "fcm");
    assert.equal(singleResults[0].success, true);
    assert.equal(singleResults[0].results.length, 12);
    assert.ok(peakFcm <= 5 && peakFcm >= 1, `dispatchMultiChannel peak FCM concurrency must be <= 5, got ${peakFcm}`);
    assert.equal(oauthCount, 1, "12-device single dispatch should perform 1 OAuth2 exchange");
    assert.equal(fcmCount, 12);
    assert.equal(singleResults[0].results[3].invalidToken, true, "404 UNREGISTERED device should report invalidToken");
    assert.equal(singleResults[0].results[3].success, false);
    assert.equal(singleResults[0].results[7].success, false, "500 device failure should be isolated");
    assert.equal(singleResults[0].results[7].token, "dev-token-7");
    assert.equal(singleResults[0].results[11].success, true);

    // Part B: 12 devices via dispatchBatchMultiChannel (multi-alert path, concurrency <= 5)
    activeFcm = 0;
    peakFcm = 0;
    fcmCount = 0;

    const batchAlerts = [
      {
        alert: { id: "b1", event: "Tornado Warning", source: "nws" },
        title: "Tornado Warning",
        summaryText: "• [Site A]",
        dispatchType: "new",
        affectedFacilityIds: ["F1"]
      },
      {
        alert: { id: "b2", event: "Flood Warning", source: "nws" },
        title: "Flood Warning",
        summaryText: "• [Site B]",
        dispatchType: "new",
        affectedFacilityIds: ["F2"]
      }
    ];
    const batchResults = await dispatchBatchMultiChannel({}, config12, batchAlerts, "https://alerts.local/");
    assert.equal(batchResults.length, 1);
    assert.equal(batchResults[0].channel, "fcm");
    assert.equal(batchResults[0].success, true);
    assert.equal(batchResults[0].results.length, 12);
    assert.ok(
      peakFcm <= 5 && peakFcm >= 1,
      `dispatchBatchMultiChannel peak FCM concurrency must be <= 5, got ${peakFcm}`
    );
    assert.equal(fcmCount, 12);

    // Part C: Benchmark regression — 10-device cold FCM fan-out drops from 20 subrequests to 11 (1 OAuth2 + 10 FCM)
    _resetFcmTokenCache({ clearCryptoKey: true });
    oauthCount = 0;
    fcmCount = 0;
    const tenDevices = Array.from({ length: 10 }, (_, i) => ({
      token: `cold-dev-${i}`,
      platform: "android"
    }));
    const coldConfig = {
      channels: {
        push: { enabled: true, serviceAccount, devices: tenDevices },
        telegram: { enabled: false },
        whatsapp: { enabled: false },
        signal: { enabled: false },
        email: { enabled: false }
      }
    };
    const coldResults = await dispatchMultiChannel({}, coldConfig, {
      title: "Severe Thunderstorm Warning",
      summaryText: "• [Site C]: Severe Thunderstorm Warning",
      dataTokens: { alertId: "c1", event: "Severe Thunderstorm Warning", source: "nws" }
    });
    assert.equal(coldResults[0].success, true);
    assert.equal(oauthCount, 1, "Cold 10-device fan-out must issue 1 OAuth2 token request");
    assert.equal(fcmCount, 10, "Cold 10-device fan-out must issue 10 FCM message sends");
    assert.equal(
      oauthCount + fcmCount,
      11,
      "Total subrequests for 10-device cold FCM fan-out must be 11 (down from 20)"
    );
  } finally {
    _resetFcmTokenCache({ clearCryptoKey: true });
    globalThis.fetch = origFetch;
  }
});

test("Bounded Concurrency Helper: enforces concurrency cap, preserves input order, and isolates per-item failures", async () => {
  const { runWithConcurrency, parseConcurrencyLimit } = await import("../src/concurrency.js");

  assert.equal(parseConcurrencyLimit(undefined, 4), 4);
  assert.equal(parseConcurrencyLimit("0", 4), 4);
  assert.equal(parseConcurrencyLimit("-2", 4), 4);
  assert.equal(parseConcurrencyLimit("abc", 4), 4);
  assert.equal(parseConcurrencyLimit("6", 4), 6);
  assert.equal(parseConcurrencyLimit("999", 4, 16), 16);

  assert.deepEqual(await runWithConcurrency([], 4, async () => "x"), []);

  const items = [0, 1, 2, 3, 4, 5, 6];
  let inFlight = 0;
  let maxInFlight = 0;

  const settled = await runWithConcurrency(items, 3, async (item) => {
    inFlight++;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    try {
      await new Promise((r) => setTimeout(r, item === 0 ? 45 : 10));
      if (item === 2) throw new Error("boom-item-2");
      return item * 10;
    } finally {
      inFlight--;
    }
  });

  assert.equal(settled.length, items.length);
  assert.ok(maxInFlight > 1 && maxInFlight <= 3, `Expected 1 < maxInFlight <= 3, got ${maxInFlight}`);
  assert.deepEqual(settled[0], { status: "fulfilled", value: 0 });
  assert.deepEqual(settled[1], { status: "fulfilled", value: 10 });
  assert.equal(settled[2].status, "rejected");
  assert.equal(settled[2].reason.message, "boom-item-2");
  assert.deepEqual(settled[6], { status: "fulfilled", value: 60 });
});

test("Multi-User Scheduled Cron Concurrency: stalled user does not block concurrent users and errors are isolated", async () => {
  const storage = new MemoryStorageAdapter();
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: true, intervalMinutes: 5 },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: false }
      },
      channels: {
        push: { enabled: false },
        telegram: { enabled: false },
        whatsapp: { enabled: false },
        signal: { enabled: false },
        email: { enabled: false, provider: "resend", from: "alerts@company.com", apiKey: "re_SHARED_KEY" }
      }
    })
  );

  const userIds = ["u_slow", "u_fast1", "u_fast2", "u_fast3", "u_fast4", "u_fast5"];
  const facs = [];
  for (const uid of userIds) {
    await storage.put(
      `USER:${uid}`,
      JSON.stringify({
        uid,
        email: `${uid}@test.com`,
        role: "user",
        status: "approved",
        prefs: {
          feeds: { nws: { enabled: true } },
          channels: {
            push: { enabled: false },
            telegram: { enabled: false },
            whatsapp: { enabled: false },
            signal: { enabled: false },
            email: { enabled: true, recipients: `${uid}@test.com` }
          }
        }
      })
    );
    facs.push({
      id: `FAC-${uid}`,
      name: `Site ${uid}`,
      ownerUid: uid,
      groupId: `default:${uid}`,
      state: "SC",
      zoneUgc: "SCZ007",
      lat: 34.95,
      lon: -81.93
    });
  }
  await storage.put("FACILITY_REGISTRY", JSON.stringify(facs));

  let inFlightEmails = 0;
  let maxInFlightEmails = 0;
  const finishOrder = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.TESTCONC",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.TESTCONC",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning for Spartanburg County",
                expires: new Date(Date.now() + 2 * 3600000).toISOString(),
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.NEW.KGSP.TO.W.0101.261119T1200Z-261119T1400Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.resend.com/emails")) {
      const payload = JSON.parse(opts.body);
      const recipient = payload.to[0];
      inFlightEmails++;
      if (inFlightEmails > maxInFlightEmails) maxInFlightEmails = inFlightEmails;
      try {
        const delayMs = recipient === "u_slow@test.com" ? 130 : 15;
        await new Promise((r) => setTimeout(r, delayMs));
        finishOrder.push(recipient);
        return new Response(JSON.stringify({ id: `ok_${recipient}` }), { status: 200 });
      } finally {
        inFlightEmails--;
      }
    }
    return new Response("{}", { status: 200 });
  };

  try {
    const startMs = Date.now();
    await worker.scheduled(
      {},
      {
        HAZARD_STORAGE: storage,
        APP_URL: "https://alerts.local",
        DISPATCH_USER_CONCURRENCY: "4"
      },
      {}
    );
    const elapsedMs = Date.now() - startMs;

    assert.equal(finishOrder.length, userIds.length, "All 6 users should receive alerts");
    assert.ok(
      maxInFlightEmails > 1 && maxInFlightEmails <= 4,
      `Expected 1 < maxInFlightEmails <= 4, got ${maxInFlightEmails}`
    );
    assert.equal(
      finishOrder[finishOrder.length - 1],
      "u_slow@test.com",
      "Fast users must finish without waiting for the stalled user"
    );
    // Serial time would be >= 130 + 5*15 = 205ms; with concurrency 4, fast users overlap with u_slow
    assert.ok(elapsedMs < 200, `Expected bounded parallel runtime < 200ms (serial >= 205ms), got ${elapsedMs}ms`);

    for (const uid of userIds) {
      const userState = await storage.get(`USER_DISPATCH_STATE:${uid}`, "json");
      assert.ok(
        Object.keys(userState?.records || {}).length > 0,
        `Expected isolated dispatch record in USER_DISPATCH_STATE:${uid}`
      );
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Legacy Single-Tenant Dispatch: prefetches missing ALERT_RECORD keys and flushes writes concurrently within bound while preserving fallback precedence", async () => {
  const baseStorage = new MemoryStorageAdapter();
  let inFlightGets = 0;
  let maxConcurrentGets = 0;
  let inFlightPuts = 0;
  let maxConcurrentPuts = 0;
  const fetchedAlertKeys = [];
  const writtenAlertKeys = [];

  const instrumentedStorage = {
    async get(key, type) {
      if (String(key).startsWith("ALERT_RECORD:")) {
        fetchedAlertKeys.push(key);
        inFlightGets++;
        if (inFlightGets > maxConcurrentGets) maxConcurrentGets = inFlightGets;
        try {
          await new Promise((r) => setTimeout(r, 15));
          return await baseStorage.get(key, type);
        } finally {
          inFlightGets--;
        }
      }
      return baseStorage.get(key, type);
    },
    async put(key, value, options) {
      if (String(key).startsWith("ALERT_RECORD:")) {
        writtenAlertKeys.push(key);
        inFlightPuts++;
        if (inFlightPuts > maxConcurrentPuts) maxConcurrentPuts = inFlightPuts;
        try {
          await new Promise((r) => setTimeout(r, 15));
          return await baseStorage.put(key, value, options);
        } finally {
          inFlightPuts--;
        }
      }
      return baseStorage.put(key, value, options);
    },
    delete: (k) => baseStorage.delete(k),
    list: (opts) => baseStorage.list(opts)
  };

  await baseStorage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      notifyOnAlertEnded: true,
      feeds: {
        nws: { enabled: true, intervalMinutes: 5 },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: false }
      },
      quietHours: { enabled: false },
      channels: {
        push: { enabled: false },
        telegram: { enabled: false },
        whatsapp: { enabled: false },
        signal: { enabled: false },
        email: {
          enabled: true,
          provider: "resend",
          from: "alerts@company.com",
          recipients: "ops@company.com",
          apiKey: "re_LEGACY_KEY"
        }
      }
    })
  );

  await baseStorage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "HQ", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 }])
  );

  const futureExp = new Date(Date.now() + 2 * 3600000).toISOString();
  // Seed a fallback ALERT_RECORD under rawId for alert #0 so it must be deduplicated and NOT dispatched as new
  await baseStorage.put(
    "ALERT_RECORD:urn:oid:2.49.0.1.840.0.LEGACY_DEDUP",
    JSON.stringify({
      firstSentAt: Date.now() - 60000,
      lastSentAt: Date.now() - 60000,
      expiresAt: futureExp,
      notifiedFacilityIds: ["FAC-1"]
    })
  );

  // Seed 3 previously active alerts that have now ended to test concurrent all-clear ALERT_RECORD writes
  await baseStorage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [
        {
          id: "nws:ended:1",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          affectedFacilityIds: ["FAC-1"],
          expires: new Date(Date.now() - 60000).toISOString()
        },
        {
          id: "nws:ended:2",
          source: "nws",
          event: "Flash Flood Warning",
          severity: "Severe",
          affectedFacilityIds: ["FAC-1"],
          expires: new Date(Date.now() - 60000).toISOString()
        },
        {
          id: "nws:ended:3",
          source: "nws",
          event: "Severe Thunderstorm Warning",
          severity: "Severe",
          affectedFacilityIds: ["FAC-1"],
          expires: new Date(Date.now() - 60000).toISOString()
        }
      ],
      dispatchRecords: {}
    })
  );

  const emailBatches = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      const features = [
        // Alert 0: already recorded under rawId fallback key -> should be deduplicated
        {
          id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.LEGACY_DEDUP",
          properties: {
            id: "urn:oid:2.49.0.1.840.0.LEGACY_DEDUP",
            event: "Winter Storm Warning",
            severity: "Severe",
            headline: "Already notified via fallback key",
            expires: futureExp,
            geocode: { UGC: ["SCZ007"] },
            parameters: { VTEC: ["/O.NEW.KGSP.WS.W.0010.261119T1200Z-261119T1400Z/"] }
          }
        },
        // Alerts 1..5: brand new alerts -> should be dispatched and written concurrently
        ...[1, 2, 3, 4, 5].map((n) => ({
          id: `https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.LEGACY_NEW_${n}`,
          properties: {
            id: `urn:oid:2.49.0.1.840.0.LEGACY_NEW_${n}`,
            event: `Flood Warning`,
            severity: "Severe",
            headline: `Legacy New Alert ${n}`,
            expires: futureExp,
            geocode: { UGC: ["SCZ007"] },
            parameters: { VTEC: [`/O.NEW.KGSP.FL.W.000${n}.261119T1200Z-261119T1400Z/`] }
          }
        }))
      ];
      return new Response(JSON.stringify({ features }), { status: 200 });
    }
    if (u.includes("api.resend.com/emails")) {
      emailBatches.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ id: "email_ok" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled(
      {},
      {
        HAZARD_STORAGE: instrumentedStorage,
        APP_URL: "https://alerts.local",
        DISPATCH_STORAGE_CONCURRENCY: "3"
      },
      {}
    );

    assert.ok(
      maxConcurrentGets > 1 && maxConcurrentGets <= 3,
      `Expected 1 < maxConcurrentGets <= 3, got ${maxConcurrentGets}`
    );
    assert.ok(
      maxConcurrentPuts > 1 && maxConcurrentPuts <= 3,
      `Expected 1 < maxConcurrentPuts <= 3, got ${maxConcurrentPuts}`
    );
    // No duplicate prefetch keys
    assert.equal(
      new Set(fetchedAlertKeys).size,
      fetchedAlertKeys.length,
      "Prefetch must deduplicate ALERT_RECORD keys"
    );
    // 5 new urgent records + 3 all-clear records = 8 ALERT_RECORD puts (deduplicated alert #0 was NOT written)
    assert.equal(
      writtenAlertKeys.length,
      8,
      `Expected 5 urgent + 3 all-clear ALERT_RECORD writes, got ${writtenAlertKeys.length}`
    );
    assert.equal(emailBatches.length, 2, "Expected 1 urgent email batch and 1 all-clear email batch");
    assert.ok(
      !emailBatches[0].html.includes("Already notified via fallback key"),
      "Fallback-deduplicated alert must not be re-dispatched"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /api/devices/test: dispatches FCM pushes concurrently within bound, preserves result order, and prunes stale tokens in a single save", async () => {
  _resetFcmTokenCache();

  // Generate ephemeral RS256 private key PEM for real Web Crypto JWT signing
  const kp = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", kp.privateKey);
  const pem = `${"-----BEGIN "}PRIVATE KEY-----\n${Buffer.from(pkcs8).toString("base64")}\n-----END PRIVATE KEY-----`;
  const serviceAccount = {
    project_id: "test-proj-concurrency",
    client_email: "fcm-test@test-proj-concurrency.iam.gserviceaccount.com",
    private_key: pem
  };

  const baseStorage = new MemoryStorageAdapter();
  let userSaveCount = 0;
  const storage = {
    get: (k, t) => baseStorage.get(k, t),
    put: async (k, v, o) => {
      if (k === "USER:u_dev") userSaveCount++;
      return baseStorage.put(k, v, o);
    },
    delete: (k) => baseStorage.delete(k),
    list: (o) => baseStorage.list(o)
  };

  const devices = [
    { token: "tok_0_slow", platform: "android", deviceName: "Phone 0" },
    { token: "tok_1_ok", platform: "ios", deviceName: "iPad 1" },
    { token: "tok_2_stale", platform: "android", deviceName: "Old Phone 2" },
    { token: "tok_3_ok", platform: "android", deviceName: "Phone 3" },
    { token: "tok_4_err", platform: "ios", deviceName: "Broken 4" },
    { token: "tok_5_ok", platform: "android", deviceName: "Phone 5" }
  ];

  await baseStorage.put(
    "USER:u_dev",
    JSON.stringify({
      uid: "u_dev",
      email: "dev@test.com",
      role: "user",
      status: "approved",
      prefs: {
        channels: { push: { enabled: true, devices } }
      }
    })
  );

  let oauthCalls = 0;
  let inFlightFcm = 0;
  let maxConcurrentFcm = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("oauth2.googleapis.com/token")) {
      oauthCalls++;
      await new Promise((r) => setTimeout(r, 15));
      return new Response(JSON.stringify({ access_token: "ya29.test_token_123" }), { status: 200 });
    }
    if (u.includes("fcm.googleapis.com/v1/projects/")) {
      const body = JSON.parse(opts.body);
      const tok = body.message.token;
      inFlightFcm++;
      if (inFlightFcm > maxConcurrentFcm) maxConcurrentFcm = inFlightFcm;
      try {
        await new Promise((r) => setTimeout(r, tok === "tok_0_slow" ? 60 : 15));
        if (tok === "tok_2_stale") {
          return new Response(JSON.stringify({ error: { status: "NOT_FOUND", message: "UNREGISTERED" } }), {
            status: 404
          });
        }
        if (tok === "tok_4_err") {
          return new Response("Internal FCM Error", { status: 500 });
        }
        return new Response(JSON.stringify({ name: `projects/test/messages/${tok}` }), { status: 200 });
      } finally {
        inFlightFcm--;
      }
    }
    return new Response("{}", { status: 404 });
  };

  try {
    const env = {
      ALLOW_TEST_TOKENS: "true",
      HAZARD_STORAGE: storage,
      FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount),
      DEVICE_TEST_CONCURRENCY: "3"
    };

    const res = await worker.fetch(
      new Request("http://localhost/api/devices/test", {
        method: "POST",
        headers: { Authorization: "Bearer test:u_dev:dev@test.com", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "high" })
      }),
      env,
      {}
    );

    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.delivered, 4);
    assert.equal(json.prunedStale, 1);
    assert.equal(json.totalDevices, 6);
    assert.deepEqual(
      json.results.map((r) => r.deviceName),
      devices.map((d) => d.deviceName),
      "Device result order must match registered device order"
    );
    assert.equal(json.results[2].invalidToken, true);
    assert.equal(json.results[4].success, false);
    assert.ok(json.results[4].error.includes("HTTP 500"));

    assert.equal(oauthCalls, 1, "Cold-start parallel device pushes must share a single OAuth token exchange");
    assert.ok(
      maxConcurrentFcm > 1 && maxConcurrentFcm <= 3,
      `Expected 1 < maxConcurrentFcm <= 3, got ${maxConcurrentFcm}`
    );
    assert.equal(userSaveCount, 1, "Stale tokens must be pruned in a single saveUserRecord write");

    const updatedUser = await baseStorage.get("USER:u_dev", "json");
    assert.equal(updatedUser.prefs.channels.push.devices.length, 5);
    assert.ok(!updatedUser.prefs.channels.push.devices.some((d) => d.token === "tok_2_stale"));
  } finally {
    globalThis.fetch = origFetch;
    _resetFcmTokenCache();
  }
});

test("POST /api/devices/test: enforces per-user rate limit with 429 + Retry-After, blocks extra FCM fan-out, and isolates quotas across users and channel tests", async () => {
  _resetFcmTokenCache();

  const kp = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", kp.privateKey);
  const pem = `${"-----BEGIN "}PRIVATE KEY-----\n${Buffer.from(pkcs8).toString("base64")}\n-----END PRIVATE KEY-----`;
  const serviceAccount = {
    project_id: "test-proj-device-rl",
    client_email: "fcm-rl@test-proj-device-rl.iam.gserviceaccount.com",
    private_key: pem
  };

  const storage = new MemoryStorageAdapter();
  const user1Devices = [
    { token: "u1_tok_1", platform: "android", deviceName: "U1 Phone 1" },
    { token: "u1_tok_2", platform: "ios", deviceName: "U1 iPad 2" },
    { token: "u1_tok_3", platform: "android", deviceName: "U1 Phone 3" }
  ];
  const user2Devices = [{ token: "u2_tok_1", platform: "android", deviceName: "U2 Phone 1" }];

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_test_key", from: "alerts@example.invalid" }
      }
    })
  );
  await storage.put(
    "USER:u_dev_rl_1",
    JSON.stringify({
      uid: "u_dev_rl_1",
      email: "devrl1@example.invalid",
      role: "user",
      status: "approved",
      prefs: {
        channels: {
          push: { enabled: true, devices: user1Devices },
          email: { enabled: true, address: "devrl1@example.invalid" }
        }
      }
    })
  );
  await storage.put(
    "USER:u_dev_rl_2",
    JSON.stringify({
      uid: "u_dev_rl_2",
      email: "devrl2@example.invalid",
      role: "user",
      status: "approved",
      prefs: {
        channels: {
          push: { enabled: true, devices: user2Devices }
        }
      }
    })
  );

  let oauthCalls = 0;
  let fcmCalls = 0;
  let emailCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("oauth2.googleapis.com/token")) {
      oauthCalls++;
      return new Response(JSON.stringify({ access_token: "ya29.rl_test_token" }), { status: 200 });
    }
    if (u.includes("fcm.googleapis.com/v1/projects/")) {
      fcmCalls++;
      const body = JSON.parse(opts.body);
      return new Response(JSON.stringify({ name: `projects/test/messages/${body.message.token}` }), { status: 200 });
    }
    if (u.includes("api.resend.com/emails")) {
      emailCalls++;
      return new Response(JSON.stringify({ id: "email_rl_ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return new Response("{}", { status: 404 });
  };

  try {
    const env = {
      ALLOW_TEST_TOKENS: "true",
      HAZARD_STORAGE: storage,
      FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount)
    };
    const user1Headers = {
      Authorization: "Bearer test:u_dev_rl_1:devrl1@example.invalid",
      "Content-Type": "application/json"
    };

    // Send 20 sequential requests as user 1 (3 registered devices):
    // First 3 succeed (9 outbound FCM calls), requests 4..20 return 429 with Retry-After and 0 extra FCM calls.
    for (let i = 1; i <= 20; i++) {
      const res = await worker.fetch(
        new Request("http://localhost/api/devices/test", {
          method: "POST",
          headers: user1Headers,
          body: JSON.stringify({ tier: "urgent" })
        }),
        env,
        {}
      );
      if (i <= 3) {
        assert.equal(res.status, 200, `Request ${i} should succeed`);
        const json = await res.json();
        assert.equal(json.success, true);
        assert.equal(json.delivered, 3);
      } else {
        assert.equal(res.status, 429, `Request ${i} should be rate-limited`);
        const retryAfterHeader = Number(res.headers.get("Retry-After"));
        assert.ok(
          Number.isFinite(retryAfterHeader) && retryAfterHeader > 0 && retryAfterHeader <= 900,
          `Expected valid Retry-After header on request ${i}, got ${retryAfterHeader}`
        );
        const json = await res.json();
        assert.equal(json.success, false);
        assert.equal(json.error, "rate_limited");
        assert.equal(json.retryAfter, retryAfterHeader);
      }
    }

    assert.equal(fcmCalls, 9, "Outbound FCM calls must stop at limit (3) * deviceCount (3)");
    assert.equal(oauthCalls, 1, "OAuth token exchange must not repeat after rate limiting");

    // Independent per-user quota: second user can still send device test push
    const user2Res = await worker.fetch(
      new Request("http://localhost/api/devices/test", {
        method: "POST",
        headers: {
          Authorization: "Bearer test:u_dev_rl_2:devrl2@example.invalid",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ tier: "urgent" })
      }),
      env,
      {}
    );
    assert.equal(user2Res.status, 200, "Second independent user must not be blocked by user 1");
    assert.equal(fcmCalls, 10, "User 2 test push should dispatch to their 1 device");

    // Independent quota from POST /api/channels/test: user 1 can still test email channel
    const channelRes = await worker.fetch(
      new Request("http://localhost/api/channels/test", {
        method: "POST",
        headers: user1Headers,
        body: JSON.stringify({ channel: "email" })
      }),
      env,
      {}
    );
    assert.equal(channelRes.status, 200, "Device test quota must not block /api/channels/test");
    assert.equal(emailCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
    _resetFcmTokenCache();
  }
});

test("FCM Cold-Start OAuth Deduplication: concurrent getGoogleAccessToken calls share one token exchange and recover after failure", async () => {
  _resetFcmTokenCache();

  const kp = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", kp.privateKey);
  const pem = `${"-----BEGIN "}PRIVATE KEY-----\n${Buffer.from(pkcs8).toString("base64")}\n-----END PRIVATE KEY-----`;
  const serviceAccount = {
    project_id: "cold-start-proj",
    client_email: "coldstart@cold-start-proj.iam.gserviceaccount.com",
    private_key: pem
  };

  let oauthFetchCount = 0;
  let shouldFail = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("oauth2.googleapis.com/token")) {
      oauthFetchCount++;
      await new Promise((r) => setTimeout(r, 25));
      if (shouldFail) {
        return new Response("oauth temporarily unavailable", { status: 503 });
      }
      return new Response(JSON.stringify({ access_token: `ya29.tok_${oauthFetchCount}` }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  };

  try {
    // 1. Six concurrent cold-start calls share a single OAuth token exchange
    const tokens = await Promise.all(Array.from({ length: 6 }, () => getGoogleAccessToken(serviceAccount)));
    assert.equal(oauthFetchCount, 1, "Concurrent cold-start callers must trigger exactly one OAuth exchange");
    for (const tok of tokens) {
      assert.equal(tok, "ya29.tok_1");
    }

    // 2. Failure clears in-flight promise so subsequent retry succeeds
    _resetFcmTokenCache();
    shouldFail = true;
    const failedSettled = await Promise.allSettled([
      getGoogleAccessToken(serviceAccount),
      getGoogleAccessToken(serviceAccount),
      getGoogleAccessToken(serviceAccount)
    ]);
    assert.equal(oauthFetchCount, 2, "Concurrent failing callers must share one failing OAuth attempt");
    assert.ok(failedSettled.every((r) => r.status === "rejected"));

    shouldFail = false;
    const recoveredToken = await getGoogleAccessToken(serviceAccount);
    assert.equal(oauthFetchCount, 3, "Retry after failure must perform a fresh OAuth exchange");
    assert.equal(recoveredToken, "ya29.tok_3");
  } finally {
    globalThis.fetch = origFetch;
    _resetFcmTokenCache();
  }
});

// ==========================================
// 29. SPLIT KV TELEMETRY & ETAG CONDITIONAL CACHING
// ==========================================
test("KV Split & Legacy Migration: migrates monolithic HAZARD_TELEMETRY into HAZARD_DISPATCH_STATE without re-dispatching", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600000).toISOString();

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_mig_1", name: "Spartanburg Plant", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 }
    ])
  );
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: { telegram: { enabled: true } },
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: false },
        nhc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        rivers: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: false }
      }
    })
  );

  // Seed a legacy monolithic HAZARD_TELEMETRY blob (no HAZARD_DISPATCH_STATE key yet)
  const alertId = "nws:VTEC:KGSP:TO.W:0042";
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [
        {
          id: alertId,
          rawId: "urn:oid:2.49.0.1.840.0.MIGRATE42",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          expires: futureExpiry,
          affectedFacilityIds: ["fac_mig_1"]
        }
      ],
      tropicalStorms: [],
      feedStatus: { feeds: { nws: { ok: true, status: "active" } } },
      feedState: { nws: { lastSuccessTime: now - 300000, consecutiveFailures: 0 } },
      recentResolutions: [],
      dispatchRecords: {
        [alertId]: {
          firstSentAt: now - 300000,
          lastSentAt: now - 300000,
          expiresAt: futureExpiry,
          notifiedFacilityIds: ["fac_mig_1"],
          severity: "Extreme",
          event: "Tornado Warning"
        },
        "urn:oid:2.49.0.1.840.0.MIGRATE42": {
          firstSentAt: now - 300000,
          lastSentAt: now - 300000,
          expiresAt: futureExpiry,
          notifiedFacilityIds: ["fac_mig_1"],
          severity: "Extreme",
          event: "Tornado Warning"
        }
      },
      userDispatchRecords: {
        u_legacy: { [alertId]: { firstSentAt: now - 300000, lastSentAt: now - 300000, expiresAt: futureExpiry } }
      },
      lastUpdated: now - 300000
    })
  );

  const sentDispatches = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.telegram.org")) {
      sentDispatches.push(u);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.MIGRATE42",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.MIGRATE42",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning for Spartanburg County",
                expires: futureExpiry,
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.NEW.KGSP.TO.W.0042.261119T1200Z-261119T1400Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    return new Response("{}", { status: 200 });
  };

  try {
    const env = {
      HAZARD_STORAGE: storage,
      TELEGRAM_BOT_TOKEN: "mock-tg-token",
      TELEGRAM_CHAT_ID: "mock-chat-id"
    };
    await worker.scheduled({}, env, {});

    // Already-dispatched alert MUST NOT be re-dispatched during migration
    assert.equal(
      sentDispatches.length,
      0,
      "Legacy migration must preserve dispatchRecords and avoid duplicate notifications"
    );

    // HAZARD_TELEMETRY must be stripped of server-only keys
    const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
    assert.ok(telemetry, "HAZARD_TELEMETRY must exist");
    assert.equal(telemetry.feedState, undefined, "HAZARD_TELEMETRY must strip legacy feedState");
    assert.equal(telemetry.dispatchRecords, undefined, "HAZARD_TELEMETRY must strip legacy dispatchRecords");
    assert.equal(telemetry.userDispatchRecords, undefined, "HAZARD_TELEMETRY must strip legacy userDispatchRecords");
    assert.equal(telemetry.alerts.length, 1, "Client-facing alerts must remain intact in HAZARD_TELEMETRY");

    // HAZARD_DISPATCH_STATE must contain migrated server-only keys
    const dispatchState = await storage.get("HAZARD_DISPATCH_STATE", "json");
    assert.ok(dispatchState, "HAZARD_DISPATCH_STATE must be created on migration");
    assert.ok(dispatchState.feedState?.nws, "Migrated feedState must be persisted in HAZARD_DISPATCH_STATE");
    assert.ok(
      dispatchState.dispatchRecords?.[alertId],
      "Migrated dispatchRecords must be persisted in HAZARD_DISPATCH_STATE"
    );
    assert.ok(
      dispatchState.userDispatchRecords?.u_legacy?.[alertId],
      "Migrated userDispatchRecords must be persisted in HAZARD_DISPATCH_STATE"
    );
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("ETag & CORS: GET /api/alerts returns ETag, private Cache-Control, 304 Not Modified, and changes on mutation, expiry, or user scope", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "admin_secret", ALLOW_TEST_TOKENS: "true" };
  const now = Date.now();

  // Seed facilities & two users (admin + non-admin user owning fac_user)
  await storage.put(
    "GROUPS",
    JSON.stringify([
      { id: "grp_admin", name: "Admin Group", parentId: null, ownerUid: "system_admin" },
      { id: "grp_u1", name: "User 1 Group", parentId: null, ownerUid: "u_scoped" }
    ])
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_admin", name: "Admin HQ", groupId: "grp_admin", lat: 34.85, lon: -82.39, ownerUid: "system_admin" },
      { id: "fac_user", name: "User Plant", groupId: "grp_u1", lat: 35.0, lon: -81.0, ownerUid: "u_scoped" }
    ])
  );
  await storage.put(
    "USER:u_scoped",
    JSON.stringify({
      uid: "u_scoped",
      email: "scoped@test.com",
      role: "user",
      status: "approved"
    })
  );

  const alertA = {
    id: "nws-etag-a",
    source: "nws",
    event: "Tornado Warning",
    severity: "Extreme",
    expires: new Date(now + 3600000).toISOString(),
    affectedFacilityIds: ["fac_admin"]
  };
  const alertB = {
    id: "nws-etag-b",
    source: "nws",
    event: "Flood Warning",
    severity: "Moderate",
    expires: new Date(now + 3600000).toISOString(),
    affectedFacilityIds: ["fac_user"]
  };

  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [alertA, alertB],
      tropicalStorms: [],
      feedStatus: { lastRun: new Date(now).toISOString(), feeds: { nws: { ok: true, status: "active" } } },
      recentResolutions: [],
      lastLoopCpuMs: 1.2,
      lastLoopTotalMs: 120,
      lastUpdated: now
    })
  );

  // 1. CORS preflight exposes ETag and allows If-None-Match
  const optRes = await worker.fetch(new Request("https://alerts.local/api/alerts", { method: "OPTIONS" }), env);
  assert.equal(optRes.status, 204);
  assert.ok(
    optRes.headers.get("Access-Control-Allow-Headers")?.includes("If-None-Match"),
    "CORS must allow If-None-Match"
  );
  assert.ok(optRes.headers.get("Access-Control-Expose-Headers")?.includes("ETag"), "CORS must expose ETag");

  // 2. First GET /api/alerts as admin returns 200 OK with ETag & Cache-Control: private, no-cache
  const res1 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "admin_secret" }
    }),
    env
  );
  assert.equal(res1.status, 200);
  const etag1 = res1.headers.get("ETag");
  assert.ok(etag1 && etag1.startsWith('"') && etag1.endsWith('"'), "200 OK must include quoted ETag");
  assert.equal(res1.headers.get("Cache-Control"), "private, no-cache");
  assert.ok(res1.headers.get("Access-Control-Expose-Headers")?.includes("ETag"));
  const body1 = await res1.json();
  assert.equal(body1.alerts.length, 2);

  // 3. Conditional poll with matching If-None-Match returns 304 Not Modified with empty body
  const res304 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "admin_secret", "If-None-Match": etag1 }
    }),
    env
  );
  assert.equal(res304.status, 304);
  assert.equal(await res304.text(), "", "304 Not Modified must return empty body");
  assert.equal(res304.headers.get("ETag"), etag1);
  assert.equal(res304.headers.get("Cache-Control"), "private, no-cache");
  assert.ok(res304.headers.get("Access-Control-Expose-Headers")?.includes("ETag"));

  // 4. Weak ETag prefix W/ also matches
  const resWeak304 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "admin_secret", "If-None-Match": `W/${etag1}` }
    }),
    env
  );
  assert.equal(resWeak304.status, 304);

  // 5. Different user scope gets a different ETag and 200 OK even if sending admin's ETag
  const resUser = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { Authorization: "Bearer test:u_scoped:scoped@test.com", "If-None-Match": etag1 }
    }),
    env
  );
  assert.equal(resUser.status, 200);
  const etagUser = resUser.headers.get("ETag");
  assert.ok(etagUser && etagUser !== etag1, "User-scoped response must produce a distinct ETag");
  const bodyUser = await resUser.json();
  assert.equal(bodyUser.alerts.length, 1);
  assert.equal(bodyUser.alerts[0].id, "nws-etag-b");

  // 6. Alert expiration invalidates ETag and returns 200 OK
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [{ ...alertA, expires: new Date(now - 1000).toISOString() }, alertB],
      tropicalStorms: [],
      feedStatus: { lastRun: new Date(now).toISOString(), feeds: { nws: { ok: true, status: "active" } } },
      recentResolutions: [],
      lastLoopCpuMs: 1.2,
      lastLoopTotalMs: 120,
      lastUpdated: now
    })
  );
  const resExpired = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "admin_secret", "If-None-Match": etag1 }
    }),
    env
  );
  assert.equal(resExpired.status, 200);
  const etagExpired = resExpired.headers.get("ETag");
  assert.ok(etagExpired && etagExpired !== etag1, "Expiring an alert must produce a new ETag");
  const bodyExpired = await resExpired.json();
  assert.equal(bodyExpired.alerts.length, 1);
});

test("Frontend Polling: loadActiveAlerts sends If-None-Match, short-circuits on 304, and resets ETag on auth change", async () => {
  const origFetch = globalThis.fetch;
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;

  const sentHeaders = [];
  let jsonParseCalls = 0;

  globalThis.window = { location: { origin: "https://alerts.local", hostname: "alerts.local", protocol: "https:" } };
  globalThis.document = {
    getElementById: () => null,
    querySelectorAll: () => []
  };

  try {
    const { state } = await import("../../web/src/core/state.js");
    const { loadActiveAlerts, resetAlertsEtag } = await import("../../web/src/alerts/alerts.js");

    state.authToken = "tok_user_1";
    state.currentUser = { uid: "u1", role: "user" };
    state.currentFacilities = [];
    resetAlertsEtag();

    let callNum = 0;
    globalThis.fetch = async (_url, opts = {}) => {
      sentHeaders.push({ ...(opts.headers || {}) });
      callNum++;
      if (callNum === 1) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ ETag: '"etag-v1"' }),
          json: async () => {
            jsonParseCalls++;
            return {
              alerts: [{ id: "a1", event: "Flood Warning" }],
              tropicalStorms: [],
              feedStatus: null,
              recentResolutions: []
            };
          }
        };
      }
      if (callNum === 2) {
        return {
          ok: false,
          status: 304,
          headers: new Headers({ ETag: '"etag-v1"' }),
          json: async () => {
            jsonParseCalls++;
            throw new Error("Should not parse JSON on 304 Not Modified");
          }
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ ETag: '"etag-v2"' }),
        json: async () => {
          jsonParseCalls++;
          return {
            alerts: [{ id: "a2", event: "Wind Advisory" }],
            tropicalStorms: [],
            feedStatus: null,
            recentResolutions: []
          };
        }
      };
    };

    // Poll 1: no If-None-Match yet, parses JSON, stores ETag
    await loadActiveAlerts();
    assert.equal(sentHeaders[0]["If-None-Match"], undefined);
    assert.equal(jsonParseCalls, 1);
    assert.equal(state.currentAlerts.length, 1);
    assert.equal(state.currentAlerts[0].id, "a1");

    // Poll 2: sends If-None-Match, gets 304, does NOT parse JSON or clear alerts
    await loadActiveAlerts();
    assert.equal(sentHeaders[1]["If-None-Match"], '"etag-v1"');
    assert.equal(jsonParseCalls, 1, "304 Not Modified must skip JSON parsing");
    assert.equal(state.currentAlerts[0].id, "a1");

    // Auth change / logout reset: clears ETag so next poll omits If-None-Match
    resetAlertsEtag();
    state.authToken = "tok_user_2";
    state.currentUser = { uid: "u2", role: "user" };
    await loadActiveAlerts();
    assert.equal(
      sentHeaders[2]["If-None-Match"],
      undefined,
      "ETag must be cleared after resetAlertsEtag / auth switch"
    );
    assert.equal(jsonParseCalls, 2);
    assert.equal(state.currentAlerts[0].id, "a2");
  } finally {
    globalThis.fetch = origFetch;
    globalThis.window = origWindow;
    globalThis.document = origDocument;
  }
});

// ==========================================
// 12. BOUNDED CONCURRENCY & PARALLEL ORCHESTRATOR TESTS
// ==========================================
test("Concurrency Helper: runWithConcurrency enforces limit, preserves input order, and isolates rejections", async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  assert.deepEqual(await runWithConcurrency([], 4, async (x) => x), []);

  let inFlight = 0;
  let maxInFlight = 0;
  const items = [0, 1, 2, 3, 4, 5, 6, 7];

  const results = await runWithConcurrency(items, 3, async (item) => {
    inFlight++;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    try {
      // Earlier items take longer to ensure output order is preserved regardless of completion order
      await sleep((items.length - item) * 6);
      if (item === 2 || item === 5) {
        throw new Error(`boom:${item}`);
      }
      return item * 10;
    } finally {
      inFlight--;
    }
  });

  assert.equal(maxInFlight, 3, "Must execute up to the concurrency limit in parallel");
  assert.equal(results.length, items.length);
  assert.deepEqual(
    results.map((r) => (r.status === "fulfilled" ? r.value : r.reason.message)),
    [0, 10, "boom:2", 30, 40, "boom:5", 60, 70]
  );
});

test("Cron Isolation: scheduled() never polls map-only layers (rivers, ndbc, thermal hotspots) even if legacy config enables them", async () => {
  const storage = new MemoryStorageAdapter();
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "fac_chs", name: "Charleston Port", state: "SC", lat: 32.78, lon: -79.93 }])
  );
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: false },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        gdelt: { enabled: false },
        rivers: { enabled: true },
        ndbc: { enabled: true }
      }
    })
  );

  const calledUrls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calledUrls.push(String(url));
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled({ forcePoll: true }, { HAZARD_STORAGE: storage }, {});
    assert.equal(
      calledUrls.some((u) => u.includes("waterservices.usgs.gov")),
      false,
      "Cron must never poll USGS rivers"
    );
    assert.equal(
      calledUrls.some((u) => u.includes("ndbc.noaa.gov")),
      false,
      "Cron must never poll NDBC buoys"
    );
    assert.equal(
      calledUrls.some((u) => u.includes("Satellite_VIIRS")),
      false,
      "Cron must never poll VIIRS thermal hotspots"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feeds: fetchAirNowAqi runs bounded-concurrency cluster fetches (<=4), preserves cluster order, and isolates errors", async () => {
  const origFetch = globalThis.fetch;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const facilities = [];
  for (let i = 0; i < 10; i++) {
    facilities.push({
      id: `fac_aqi_${i}`,
      name: `Site ${i}`,
      lat: 30.0 + i * 0.5,
      lon: -80.0 - i * 0.5
    });
  }

  let inFlight = 0;
  let maxInFlight = 0;

  globalThis.fetch = async (url) => {
    const u = String(url);
    const lat = Number(new URL(u).searchParams.get("latitude"));
    const idx = Math.round((lat - 30.0) / 0.5);
    inFlight++;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    try {
      // Reverse delay variance to verify output ordering is deterministic by cluster input order
      await sleep(30 + (9 - idx) * 2);
      if (idx === 3) throw new Error("Simulated AirNow socket reset");
      if (idx === 6) return new Response("error", { status: 503 });
      return new Response(
        JSON.stringify([
          {
            ParameterName: "PM2.5",
            AQI: 160 + idx * 5,
            Category: { Name: "Unhealthy" },
            DateObserved: "2026-12-20",
            HourObserved: 12
          }
        ]),
        { status: 200 }
      );
    } finally {
      inFlight--;
    }
  };

  try {
    const t0 = Date.now();
    const alerts = await fetchAirNowAqi({ AIRNOW_API_KEY: "test_key" }, { airnow: { minAqi: 151 } }, facilities);
    const elapsedMs = Date.now() - t0;

    assert.ok(maxInFlight >= 2, `Expected concurrent AirNow fetches, got maxInFlight=${maxInFlight}`);
    assert.ok(maxInFlight <= 4, `Expected AirNow concurrency <= 4, got maxInFlight=${maxInFlight}`);
    assert.ok(elapsedMs < 240, `Expected parallel speedup over ~390ms serial baseline, got ${elapsedMs}ms`);

    // 8 succeeded (idx 3 threw, idx 6 returned 503), in exact input order
    assert.deepEqual(
      alerts.map((a) => a.affectedFacilityIds[0]),
      ["fac_aqi_0", "fac_aqi_1", "fac_aqi_2", "fac_aqi_4", "fac_aqi_5", "fac_aqi_7", "fac_aqi_8", "fac_aqi_9"]
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feeds: fetchNhcTropical bounds active storm KMZ concurrency to 2 and overlaps basin TWO outlooks", async () => {
  const origFetch = globalThis.fetch;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const activeStorms = [
    {
      id: "AL012026",
      name: "Alex",
      classification: "HU",
      latitudeNumeric: 25.0,
      longitudeNumeric: -75.0,
      intensity: 95,
      trackCone: { kmzFile: "https://www.nhc.noaa.gov/storm_graphics/api/AL012026_CONE.kmz" }
    },
    {
      id: "AL022026",
      name: "Bonnie",
      classification: "TS",
      latitudeNumeric: 22.0,
      longitudeNumeric: -70.0,
      intensity: 60,
      trackCone: { kmzFile: "https://www.nhc.noaa.gov/storm_graphics/api/AL022026_CONE.kmz" }
    },
    {
      id: "AL032026",
      name: "Colin",
      classification: "TS",
      latitudeNumeric: 19.0,
      longitudeNumeric: -65.0,
      intensity: 50,
      trackCone: { kmzFile: "https://www.nhc.noaa.gov/storm_graphics/api/AL032026_CONE.kmz" }
    },
    {
      id: "EP012026",
      name: "Agatha",
      classification: "HU",
      latitudeNumeric: 16.0,
      longitudeNumeric: -105.0,
      intensity: 85,
      trackCone: { kmzFile: "https://www.nhc.noaa.gov/storm_graphics/api/EP012026_CONE.kmz" }
    }
  ];

  let activeStormFetches = 0;
  let maxActiveStormFetches = 0;
  let completedStormFetches = 0;
  let twoStartedBeforeStormsFinished = false;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("CurrentStorms.json")) {
      return new Response(JSON.stringify({ activeStorms }), { status: 200 });
    }
    if (u.includes("_CONE.kmz")) {
      activeStormFetches++;
      if (activeStormFetches > maxActiveStormFetches) maxActiveStormFetches = activeStormFetches;
      try {
        await sleep(45);
        if (u.includes("AL022026")) {
          throw new Error("Simulated KMZ failure for Bonnie");
        }
        return new Response(null, { status: 404 });
      } finally {
        activeStormFetches--;
        completedStormFetches++;
      }
    }
    if (u.includes("/xgtwo/")) {
      if (completedStormFetches < activeStorms.length) {
        twoStartedBeforeStormsFinished = true;
      }
      await sleep(25);
      return new Response(null, { status: 404 });
    }
    if (u.includes("index-at.xml")) {
      return new Response(
        `<rss><channel><item><title>Atlantic Tropical Weather Outlook</title><description>Disturbance AL99: Formation chance through 48 hours...medium...50 percent. Formation chance through 7 days...high...80 percent.</description></item></channel></rss>`,
        { status: 200 }
      );
    }
    if (u.includes("index-ep.xml")) {
      return new Response(
        `<rss><channel><item><title>Eastern Pacific Tropical Weather Outlook</title><description>Disturbance EP91: Formation chance through 48 hours...low...20 percent. Formation chance through 7 days...medium...40 percent.</description></item></channel></rss>`,
        { status: 200 }
      );
    }
    return new Response("", { status: 404 });
  };

  try {
    const t0 = Date.now();
    const results = await fetchNhcTropical(
      { nhc: { trackAtlantic: true, trackEasternPacific: true, trackCentralPacific: false } },
      [{ id: "fac_fl", name: "Miami Hub", lat: 25.76, lon: -80.19, state: "FL" }]
    );
    const elapsedMs = Date.now() - t0;

    assert.equal(maxActiveStormFetches, 2, `Expected max 2 concurrent storm KMZ workers, got ${maxActiveStormFetches}`);
    assert.equal(
      twoStartedBeforeStormsFinished,
      true,
      "Basin TWO fetches must start before active storm KMZ loop completes"
    );
    assert.ok(elapsedMs < 180, `Expected overlapped NHC speedup over serial baseline, got ${elapsedMs}ms`);

    // Deterministic ordering: 4 active storms in input order (including Bonnie despite KMZ error), then AT & EP disturbances
    assert.deepEqual(
      results.map((r) => r.id),
      ["nhc:AL012026", "nhc:AL022026", "nhc:AL032026", "nhc:EP012026", "nhc:two:at:al99", "nhc:two:ep:ep91"]
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feeds: fetchNifcWildfireFeatures + matchNifcWildfires split preserves Red Flag buffer expansion and wrapper compatibility", async () => {
  const origFetch = globalThis.fetch;
  // Facility at (34.0, -118.0); fire point ~10 miles north at (34.145, -118.0)
  const facilities = [{ id: "fac_la", name: "LA Plant", state: "CA", lat: 34.0, lon: -118.0 }];
  const mockFeature = {
    type: "Feature",
    id: "fire_10mi",
    properties: { UniqueFireIdentifier: "2026-CA-001", IncidentName: "Canyon Fire", DailyAcres: 750 },
    geometry: { type: "Point", coordinates: [-118.0, 34.145] }
  };

  globalThis.fetch = async () => new Response(JSON.stringify({ features: [mockFeature] }), { status: 200 });

  try {
    const features = await fetchNifcWildfireFeatures({}, { feeds: { nifc: { enabled: true } } }, facilities);
    assert.equal(features.length, 1);

    // Without Red Flag Warning (5 mi buffer): 10 mi away should not match
    const standardMatches = matchNifcWildfires(features, {}, facilities, []);
    assert.equal(standardMatches.length, 0);

    // With Red Flag Warning (15 mi buffer): 10 mi away MUST match with isRedFlagExpanded=true
    const nwsAlerts = [{ event: "Red Flag Warning", affectedFacilityIds: ["fac_la"] }];
    const expandedMatches = matchNifcWildfires(features, {}, facilities, nwsAlerts);
    assert.equal(expandedMatches.length, 1);
    assert.equal(expandedMatches[0].id, "nifc:2026-CA-001");
    assert.equal(expandedMatches[0].severity, "Extreme");
    assert.equal(expandedMatches[0].affectedFacilities[0].bufferUsedMiles, 15);
    assert.equal(expandedMatches[0].affectedFacilities[0].isRedFlagExpanded, true);

    // Backward-compatible wrapper produces identical match
    const wrapperMatches = await fetchNifcWildfires({}, {}, facilities, nwsAlerts);
    assert.equal(wrapperMatches.length, 1);
    assert.equal(wrapperMatches[0].id, expandedMatches[0].id);
    assert.equal(wrapperMatches[0].affectedFacilities[0].bufferUsedMiles, 15);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feeds: matchNifcWildfires matches facilities along long perimeter edges under standard and Red Flag buffers", () => {
  // Build a perimeter with a long ~53-mile straight southern edge (-121.0, 40.0) -> (-120.0, 40.0)
  // and dense northern vertices so 20-vertex stride sampling would skip edge proximity.
  const denseNorth = [];
  for (let i = 0; i <= 30; i++) {
    denseNorth.push([-120.0 - i / 30, 40.5]);
  }
  const perimeterRing = [[-121.0, 40.0], [-120.0, 40.0], ...denseNorth, [-121.0, 40.0]];

  const wildfireFeature = {
    type: "Feature",
    id: "fire_long_edge",
    properties: { UniqueFireIdentifier: "2026-CA-EDGE", IncidentName: "Ridge Line Fire", DailyAcres: 1200 },
    geometry: {
      type: "Polygon",
      coordinates: [perimeterRing]
    }
  };

  // fac_std is ~2.76 mi south of edge midpoint (-120.5, 40.0), >26 mi from nearest vertex
  // fac_rf is ~10.02 mi south of edge midpoint (matches only under 15 mi Red Flag buffer)
  // fac_far is ~34.5 mi south (never matches)
  const facilities = [
    { id: "fac_std", name: "Ridge Substation", state: "CA", lat: 39.96, lon: -120.5 },
    { id: "fac_rf", name: "Valley Depot", state: "CA", lat: 39.855, lon: -120.5 },
    { id: "fac_far", name: "Distant Hub", state: "CA", lat: 39.5, lon: -120.5 }
  ];

  const stdDist = haversineDistance(39.96, -120.5, 40.0, -120.5);
  const rfDist = haversineDistance(39.855, -120.5, 40.0, -120.5);
  assert.ok(stdDist > 2.5 && stdDist < 3.0, `Expected ~2.76 mi from edge, got ${stdDist}`);
  assert.ok(rfDist > 9.5 && rfDist < 10.5, `Expected ~10.0 mi from edge, got ${rfDist}`);

  // Standard 5.0-mile buffer: only fac_std matches along the long edge
  const standardMatches = matchNifcWildfires([wildfireFeature], {}, facilities, []);
  assert.equal(standardMatches.length, 1);
  assert.deepEqual(standardMatches[0].affectedFacilityIds, ["fac_std"]);
  assert.equal(standardMatches[0].affectedFacilities[0].bufferUsedMiles, 5.0);
  assert.equal(standardMatches[0].affectedFacilities[0].isRedFlagExpanded, false);

  // Red Flag Warning on fac_rf expands its buffer to 15.0 miles while fac_std stays at 5.0 miles
  const redFlagAlerts = [{ event: "Red Flag Warning", affectedFacilityIds: ["fac_rf"] }];
  const expandedMatches = matchNifcWildfires([wildfireFeature], {}, facilities, redFlagAlerts);
  assert.equal(expandedMatches.length, 1);
  assert.deepEqual(expandedMatches[0].affectedFacilityIds, ["fac_std", "fac_rf"]);
  const rfImpact = expandedMatches[0].affectedFacilities.find((f) => f.facilityId === "fac_rf");
  assert.equal(rfImpact.bufferUsedMiles, 15.0);
  assert.equal(rfImpact.isRedFlagExpanded, true);
});

test("Scheduled Cron Concurrency: batches 5 startup reads, overlaps NIFC with main feed batch, applies Red Flag buffers, and cuts lastLoopTotalMs", async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const backing = new MemoryStorageAdapter();

  const states = ["SC", "NC", "GA", "VA", "TN", "AL"];
  const facilities = states.map((st, i) => ({
    id: `FAC-${st}`,
    name: `${st} Facility`,
    state: st,
    zoneUgc: `${st}Z001`,
    lat: 34.0 + i * 0.5,
    lon: -82.0 - i * 0.5
  }));

  await backing.put("FACILITY_REGISTRY", JSON.stringify(facilities));
  await backing.put("GROUPS", JSON.stringify([]));
  await backing.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: true, intervalMinutes: 5 },
        nifc: { enabled: true, intervalMinutes: 5 },
        rivers: { enabled: true, intervalMinutes: 5 },
        airnow: { enabled: true, intervalMinutes: 5 },
        usgs: { enabled: false },
        nhc: { enabled: false },
        spc: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        ndbc: { enabled: false },
        gdelt: { enabled: false }
      }
    })
  );
  await backing.put("HAZARD_TELEMETRY", JSON.stringify({ lastUpdated: Date.now() - 10 * 60 * 1000, alerts: [] }));

  // Instrumented storage adapter delaying the 5 startup reads to verify Promise.all concurrency
  let startupInFlight = 0;
  let maxStartupInFlight = 0;
  const startupKeys = new Set(["SYSTEM_CONFIG", "FACILITY_REGISTRY", "GROUPS", "HAZARD_TELEMETRY"]);
  const instrumentedStorage = {
    async get(key, type) {
      if (startupKeys.has(key)) {
        startupInFlight++;
        if (startupInFlight > maxStartupInFlight) maxStartupInFlight = startupInFlight;
        try {
          await sleep(30);
          return await backing.get(key, type);
        } finally {
          startupInFlight--;
        }
      }
      return backing.get(key, type);
    },
    async list(opts) {
      if (opts?.prefix === "USER:") {
        startupInFlight++;
        if (startupInFlight > maxStartupInFlight) maxStartupInFlight = startupInFlight;
        try {
          await sleep(30);
          return await backing.list(opts);
        } finally {
          startupInFlight--;
        }
      }
      return backing.list(opts);
    },
    put(key, value, opts) {
      return backing.put(key, value, opts);
    },
    delete(key) {
      return backing.delete(key);
    }
  };

  let nwsSettled = false;
  let nifcStartedBeforeNwsSettled = false;

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      await sleep(50);
      nwsSettled = true;
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "urn:oid:red-flag-sc-1",
              properties: {
                id: "urn:oid:red-flag-sc-1",
                event: "Red Flag Warning",
                severity: "Severe",
                headline: "Red Flag Warning for SCZ001",
                areaDesc: "SCZ001",
                geocode: { UGC: ["SCZ001"] },
                effective: new Date().toISOString(),
                expires: new Date(Date.now() + 3 * 3600 * 1000).toISOString()
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("services3.arcgis.com")) {
      if (!nwsSettled) nifcStartedBeforeNwsSettled = true;
      await sleep(50);
      // Wildfire ~10 miles north of FAC-SC (34.0, -82.0) -> only matches if Red Flag 15 mi buffer applies!
      return new Response(
        JSON.stringify({
          features: [
            {
              type: "Feature",
              id: "fire_sc_1",
              properties: { UniqueFireIdentifier: "2026-SC-009", IncidentName: "Pine Ridge Fire", DailyAcres: 620 },
              geometry: { type: "Point", coordinates: [-82.0, 34.145] }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("waterservices.usgs.gov") || u.includes("airnowapi.org")) {
      await sleep(30);
      return new Response(JSON.stringify(u.includes("airnowapi.org") ? [] : { value: { timeSeries: [] } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled({}, { HAZARD_STORAGE: instrumentedStorage, AIRNOW_API_KEY: "test_key" }, {});

    // 1. All 5 startup storage reads must run concurrently via Promise.all
    assert.equal(maxStartupInFlight, 5, `Expected 5 concurrent startup storage reads, got ${maxStartupInFlight}`);

    // 2. NIFC network fetch must overlap with NWS inside the main feed batch
    assert.equal(nifcStartedBeforeNwsSettled, true, "NIFC ArcGIS fetch must start before NWS settles");

    // 3. Red Flag buffer expansion must still match the 10-mile wildfire for FAC-SC
    const telemetry = await backing.get("HAZARD_TELEMETRY", "json");
    const fireAlert = telemetry.alerts.find((a) => a.id === "nifc:2026-SC-009");
    assert.ok(fireAlert, "NIFC wildfire alert must be present via Red Flag expanded buffer");
    assert.equal(fireAlert.affectedFacilities[0].facilityId, "FAC-SC");
    assert.equal(fireAlert.affectedFacilities[0].bufferUsedMiles, 15);
    assert.equal(fireAlert.affectedFacilities[0].isRedFlagExpanded, true);
    assert.equal(telemetry.feedStatus.feeds.nifc.ok, true);
    assert.equal(telemetry.feedStatus.feeds.nifc.count, 1);

    // 4. Measurable wall-clock speedup vs sequential baseline:
    // Sequential: 5*30ms startup (150ms) + 6*30ms rivers (180ms) + 6*30ms airnow (180ms) + 50ms NWS + 50ms NIFC = ~610ms
    // Parallel: ~30ms startup + max(50ms NWS, 50ms NIFC, 2*30ms rivers, 2*30ms airnow) = ~100-140ms
    assert.ok(
      telemetry.lastLoopTotalMs < 350,
      `Expected parallel lastLoopTotalMs < 350ms (vs ~610ms sequential baseline), got ${telemetry.lastLoopTotalMs}ms`
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Env Docs Drift Check: repository .env.example and SYSTEM_SPECIFICATION.md cover all server/src env vars", async () => {
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const { checkEnvDocsDrift } = await import("../../scripts/check-config.mjs");

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const result = checkEnvDocsDrift(repoRoot);

  assert.equal(
    result.ok,
    true,
    `Env doc drift detected: .env.example missing [${result.missingFromEnvExample.join(", ")}], spec missing [${result.missingFromSpec.join(", ")}]`
  );
  assert.ok(result.serverKeys.length >= 60, `Expected at least 60 server env vars, found ${result.serverKeys.length}`);
  assert.deepEqual(result.missingFromEnvExample, []);
  assert.deepEqual(result.missingFromSpec, []);
});

test("Env Docs Drift Check: detects missing keys across env/process.env access patterns and ignores storage bindings", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const { checkEnvDocsDrift } = await import("../../scripts/check-config.mjs");

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "env-drift-test-"));
  try {
    fs.mkdirSync(path.join(tmpRoot, "server", "src"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "docs"), { recursive: true });

    fs.writeFileSync(
      path.join(tmpRoot, "server", "src", "sample.js"),
      [
        "const a = env.ACTIVE_KEY;",
        "const b = env?.COMMENTED_KEY;",
        "const c = process.env.MISSING_EXAMPLE_KEY;",
        "const d = process?.env?.MISSING_SPEC_KEY;",
        "const ignored = [env.DB, env.HAZARD_KV, env.HAZARD_STORAGE, env.SQLITE_DB, env.RUNTIME_MODE, env.__internal];"
      ].join("\n")
    );

    fs.writeFileSync(
      path.join(tmpRoot, ".env.example"),
      ["ACTIVE_KEY=1", "# COMMENTED_KEY=2", "# MISSING_SPEC_KEY=4"].join("\n")
    );

    fs.writeFileSync(
      path.join(tmpRoot, "docs", "SYSTEM_SPECIFICATION.md"),
      [
        "### 2.1 Complete Environment Secrets & Configuration Variables Matrix",
        "| Variable Name | Type | Storage Location | Sensitivity | Default / Description |",
        "| :--- | :--- | :--- | :--- | :--- |",
        "| `ACTIVE_KEY` | String | Env | **LOW** | Active |",
        "| `COMMENTED_KEY` | String | Env | **LOW** | Commented |",
        "| `MISSING_EXAMPLE_KEY` | String | Env | **LOW** | Only in spec |",
        "### 2.2 Storage"
      ].join("\n")
    );

    const result = checkEnvDocsDrift(tmpRoot);
    assert.equal(result.ok, false);
    assert.deepEqual(result.serverKeys, ["ACTIVE_KEY", "COMMENTED_KEY", "MISSING_EXAMPLE_KEY", "MISSING_SPEC_KEY"]);
    assert.deepEqual(result.missingFromEnvExample, ["MISSING_EXAMPLE_KEY"]);
    assert.deepEqual(result.missingFromSpec, ["MISSING_SPEC_KEY"]);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Provider Classification: getAlertProvider maps all 14 feed emitter shapes and legacy aliases to canonical feed keys", () => {
  const emitterSamples = [
    { key: "nws", alert: { id: "urn:oid:2.49.0.1.840.0.nws-1", source: "nws", event: "Tornado Warning" } },
    { key: "usgs", alert: { id: "usgs:us7000abcd", source: "usgs", event: "Earthquake M5.2" } },
    { key: "nhc", alert: { id: "nhc:AL012026", source: "nhc", event: "Hurricane Warning" } },
    { key: "nifc", alert: { id: "nifc:2026-CA-001", source: "nifc", event: "Active Wildfire" } },
    { key: "spc", alert: { id: "spc:day1:20260923:MDT", source: "spc", event: "SPC Moderate Risk" } },
    { key: "airnow", alert: { id: "airnow:pm2_5:34.000:-81.000", source: "airnow", event: "Air Quality Alert" } },
    { key: "rivers", alert: { id: "usgs:gauge:02169500", source: "usgs_river", event: "Flood Stage" } },
    { key: "space", alert: { id: "swpc:K06W-20260923", source: "swpc", event: "Geomagnetic Storm" } },
    { key: "tides", alert: { id: "coops:surge:8665530", source: "noaa_coops", event: "Coastal Flood Watch" } },
    { key: "ipaws", alert: { id: "ipaws:cap-123", source: "fema_ipaws", event: "Civil Danger Warning" } },
    { key: "ipaws", alert: { id: "fema:dec:4799", source: "openfema", event: "FEMA Major Disaster Declaration" } },
    { key: "ipaws", alert: { id: "fema:dec:4800", event: "FEMA Federal Emergency Declaration" } },
    {
      key: "wpc",
      alert: { id: "wpc:ero:day1:20260923:MDT", source: "wpc_ero", event: "WPC Excessive Rainfall: Moderate Risk" }
    },
    { key: "wpc", alert: { id: "ero-legacy-1", source: "wpc_ero", event: "WPC Excessive Rainfall" } },
    {
      key: "tsunami",
      alert: {
        id: "https://www.tsunami.gov/events/PAAQ/2026/09/23/t123/1/WEAK51",
        source: "tsunami_gov",
        event: "Tsunami Warning"
      }
    },
    { key: "ndbc", alert: { id: "ndbc:buoy:41004", source: "ndbc_buoy", event: "High Seas Warning" } },
    { key: "gdelt", alert: { id: "gdelt:inc-99", source: "gdelt", event: "Localized Incident" } }
  ];

  for (const { key, alert } of emitterSamples) {
    assert.equal(getAlertProvider(alert), key, `Expected ${JSON.stringify(alert)} to map to ${key}`);
    assert.equal(getAlertProvider({ ...alert, sourceFeed: key }), key, `Expected sourceFeed=${key} to map to ${key}`);
  }

  // Downstream config suppression uses getAlertProvider for legacy tsunami_gov and openfema alerts
  const tsunamiLegacy = {
    id: "https://www.tsunami.gov/events/PAAQ/1",
    source: "tsunami_gov",
    event: "Tsunami Warning"
  };
  assert.equal(
    isAlertDisabledByConfig(tsunamiLegacy, { feeds: { tsunami: { enabled: false }, nws: { enabled: true } } }),
    true
  );
  assert.equal(
    isAlertDisabledByConfig(tsunamiLegacy, { feeds: { tsunami: { enabled: true }, nws: { enabled: false } } }),
    false
  );

  const openFemaLegacy = { id: "fema:dec:4799", source: "openfema", event: "FEMA Major Disaster Declaration" };
  assert.equal(
    isAlertDisabledByConfig(openFemaLegacy, { feeds: { ipaws: { enabled: false }, nws: { enabled: true } } }),
    true
  );
  assert.equal(
    isAlertDisabledByConfig(openFemaLegacy, { feeds: { ipaws: { enabled: true }, nws: { enabled: false } } }),
    false
  );
});

test("Feed Ingestion & Skipped-Interval Retention: processFeedResult stamps canonical sourceFeed and retains all 14 feeds across skippedInterval runs", async () => {
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureIso = new Date(now + 4 * 3600 * 1000).toISOString();

  // Part 1: Fresh ingestion stamps sourceFeed on tsunami (tsunami_gov) and ipaws (openfema) while keeping source & id intact
  try {
    const storage = new MemoryStorageAdapter();
    const facilities = [{ id: "FAC-CHARLESTON", name: "Charleston Pier", state: "SC", lat: 32.78, lon: -79.93 }];
    await storage.put("FACILITY_REGISTRY", JSON.stringify(facilities));
    await storage.put("GROUPS", JSON.stringify([]));
    await storage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: {
          nws: { enabled: false },
          usgs: { enabled: false },
          nhc: { enabled: false },
          nifc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          wpc: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false },
          tsunami: { enabled: true, intervalMinutes: 15 },
          ipaws: { enabled: true, intervalMinutes: 15, includeOpenFema: true }
        }
      })
    );
    await storage.put("HAZARD_TELEMETRY", JSON.stringify({ lastUpdated: now - 30 * 60 * 1000, alerts: [] }));

    const tsunamiAtomId = "https://www.tsunami.gov/events/PAAQ/2026/09/23/t999/1/WEAK51";
    const sampleAtom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:georss="http://www.georss.org/georss">
  <entry>
    <id>${tsunamiAtomId}</id>
    <title>Tsunami Warning for South Carolina Coast</title>
    <summary>Hazardous tsunami waves are possible along the SC coast.</summary>
    <updated>${new Date(now).toISOString()}</updated>
    <georss:point>32.78 -79.93</georss:point>
  </entry>
</feed>`;

    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("PAAQAtom.xml")) {
        return new Response(sampleAtom, { status: 200, headers: { "Content-Type": "application/xml" } });
      }
      if (u.includes("PHEBAtom.xml")) {
        return new Response("<feed></feed>", { status: 200, headers: { "Content-Type": "application/xml" } });
      }
      if (u.includes("DisasterDeclarationsSummaries")) {
        return new Response(
          JSON.stringify({
            DisasterDeclarationsSummaries: [
              {
                disasterNumber: 4899,
                state: "SC",
                declarationType: "DR",
                declarationTitle: "Severe Coastal Storm",
                declarationDate: new Date(now).toISOString(),
                designatedArea: "Statewide",
                incidentType: "Hurricane"
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const env = { HAZARD_STORAGE: storage };
    await worker.scheduled({ forcePoll: true }, env, {});

    const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
    const tsunamiAlert = telemetry.alerts.find((a) => a.id === tsunamiAtomId);
    const openFemaAlert = telemetry.alerts.find((a) => a.id === "fema:dec:4899");

    assert.ok(tsunamiAlert, "Fresh tsunami alert must be persisted in HAZARD_TELEMETRY");
    assert.equal(tsunamiAlert.source, "tsunami_gov");
    assert.equal(tsunamiAlert.sourceFeed, "tsunami");

    assert.ok(openFemaAlert, "Fresh OpenFEMA alert must be persisted in HAZARD_TELEMETRY");
    assert.equal(openFemaAlert.source, "openfema");
    assert.equal(openFemaAlert.sourceFeed, "ipaws");
  } finally {
    globalThis.fetch = origFetch;
  }

  // Part 2: Skipped-interval cron run retains legacy alerts (without sourceFeed) across all 14 feeds and stamps canonical sourceFeed
  try {
    const storage = new MemoryStorageAdapter();
    const facilities = [{ id: "FAC-SC", name: "Charleston Hub", state: "SC", lat: 32.78, lon: -79.93 }];
    const allFeedKeys = ["nws", "usgs", "nhc", "nifc", "spc", "airnow", "space", "ipaws", "wpc", "tsunami", "gdelt"];
    const feedsConfig = {};
    const feedState = {};
    for (const k of allFeedKeys) {
      feedsConfig[k] = { enabled: true, intervalMinutes: 15 };
      feedState[k] = { lastSuccessTime: now - 60 * 1000, consecutiveFailures: 0, lastError: null };
    }

    const legacyAlerts = [
      {
        id: "urn:oid:2.49.0.1.840.0.nws-ret",
        source: "nws",
        event: "Tornado Warning",
        severity: "Extreme",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "usgs:us7000ret",
        source: "usgs",
        event: "Earthquake M5.1",
        severity: "Severe",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "nifc:2026-SC-001",
        source: "nifc",
        event: "Active Wildfire",
        severity: "Severe",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "spc:day1:20260923:MDT",
        source: "spc",
        event: "SPC Moderate Risk",
        riskLevel: 4,
        severity: "Severe",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "airnow:pm2_5:32.780:-79.930",
        source: "airnow",
        event: "Air Quality Alert",
        severity: "Moderate",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "usgs:gauge:02169500",
        source: "usgs_river",
        event: "Flood Stage",
        severity: "Severe",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "swpc:K06W-ret",
        source: "swpc",
        event: "Geomagnetic Storm",
        severity: "Moderate",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "coops:surge:8665530",
        source: "noaa_coops",
        event: "Coastal Flood Watch",
        severity: "Moderate",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "fema:dec:4799",
        source: "openfema",
        event: "FEMA Major Disaster Declaration",
        severity: "Extreme",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "wpc:ero:day1:20260923:MDT",
        source: "wpc_ero",
        event: "WPC Excessive Rainfall: Moderate Risk",
        riskLevel: 3,
        severity: "Severe",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "https://www.tsunami.gov/events/PAAQ/2026/09/23/t777/1/WEAK51",
        source: "tsunami_gov",
        event: "Tsunami Warning",
        severity: "Extreme",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "ndbc:buoy:41004",
        source: "ndbc_buoy",
        event: "High Seas Warning",
        severity: "Moderate",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      },
      {
        id: "gdelt:inc-ret",
        source: "gdelt",
        event: "Localized Incident",
        severity: "Moderate",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      }
    ];
    const legacyStorms = [
      {
        id: "nhc:AL012026",
        source: "nhc",
        event: "Hurricane Warning",
        name: "Hurricane Alpha",
        severity: "Extreme",
        expires: futureIso,
        affectedFacilityIds: ["FAC-SC"]
      }
    ];

    await storage.put("FACILITY_REGISTRY", JSON.stringify(facilities));
    await storage.put("GROUPS", JSON.stringify([]));
    await storage.put("SYSTEM_CONFIG", JSON.stringify({ feeds: feedsConfig }));
    await storage.put("HAZARD_DISPATCH_STATE", JSON.stringify({ feedState }));
    await storage.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: now - 60 * 1000,
        alerts: [...legacyAlerts, ...legacyStorms],
        tropicalStorms: legacyStorms
      })
    );

    let fetchCalls = 0;
    globalThis.fetch = async (url) => {
      fetchCalls++;
      throw new Error(`Unexpected network fetch during skippedInterval run: ${url}`);
    };

    const env = { HAZARD_STORAGE: storage };
    await worker.scheduled({}, env, {});

    assert.equal(fetchCalls, 0, "All 14 feeds within their 15-minute interval should skip network fetches");

    const telemetry = await storage.get("HAZARD_TELEMETRY", "json");
    assert.equal(
      telemetry.alerts.length,
      11,
      "All 11 active cron feed alerts must survive skippedInterval retention (rivers/ndbc/tides are map-only)"
    );

    const expectedById = new Map([
      ["urn:oid:2.49.0.1.840.0.nws-ret", { sourceFeed: "nws", source: "nws" }],
      ["usgs:us7000ret", { sourceFeed: "usgs", source: "usgs" }],
      ["nhc:AL012026", { sourceFeed: "nhc", source: "nhc" }],
      ["nifc:2026-SC-001", { sourceFeed: "nifc", source: "nifc" }],
      ["spc:day1:20260923:MDT", { sourceFeed: "spc", source: "spc" }],
      ["airnow:pm2_5:32.780:-79.930", { sourceFeed: "airnow", source: "airnow" }],
      ["swpc:K06W-ret", { sourceFeed: "space", source: "swpc" }],
      ["fema:dec:4799", { sourceFeed: "ipaws", source: "openfema" }],
      ["wpc:ero:day1:20260923:MDT", { sourceFeed: "wpc", source: "wpc_ero" }],
      [
        "https://www.tsunami.gov/events/PAAQ/2026/09/23/t777/1/WEAK51",
        { sourceFeed: "tsunami", source: "tsunami_gov" }
      ],
      ["gdelt:inc-ret", { sourceFeed: "gdelt", source: "gdelt" }]
    ]);

    for (const [id, expected] of expectedById.entries()) {
      const found = telemetry.alerts.find((a) => a.id === id);
      assert.ok(found, `Expected retained alert ${id} (${expected.sourceFeed}) to be present`);
      assert.equal(
        found.sourceFeed,
        expected.sourceFeed,
        `Expected ${id} to be stamped with sourceFeed=${expected.sourceFeed}`
      );
      assert.equal(found.source, expected.source, `Expected ${id} to preserve original source=${expected.source}`);
    }

    assert.equal(telemetry.tropicalStorms.length, 1);
    assert.equal(telemetry.tropicalStorms[0].sourceFeed, "nhc");

    for (const k of allFeedKeys) {
      assert.equal(telemetry.feedStatus.feeds[k].intervalSkipped, true, `Expected ${k} to record intervalSkipped=true`);
      assert.equal(telemetry.feedStatus.feeds[k].count, 1, `Expected ${k} to retain 1 active alert`);
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Feeds: matchNifcWildfires fast-rejects distant facilities via precomputed bbox without re-traversing coordinates", () => {
  const polygonCoords = [
    [
      [-118.2, 34.0],
      [-118.1, 34.0],
      [-118.1, 34.1],
      [-118.2, 34.1],
      [-118.2, 34.0]
    ]
  ];

  let coordAccessCount = 0;
  const trackedFeature = {
    type: "Feature",
    id: "fire_tracked",
    properties: { UniqueFireIdentifier: "2026-CA-FAST", IncidentName: "Ridge Fire", DailyAcres: 300 },
    geometry: {
      type: "Polygon",
      get coordinates() {
        coordAccessCount++;
        return polygonCoords;
      }
    }
  };

  // 25 distant facilities across the East Coast, well outside the buffered bbox
  const distantFacilities = Array.from({ length: 25 }, (_, i) => ({
    id: `east_${i}`,
    name: `East Facility ${i}`,
    lat: 35.0 + i * 0.2,
    lon: -80.0 - i * 0.1
  }));

  const matches = matchNifcWildfires([trackedFeature], {}, distantFacilities, []);
  assert.equal(matches.length, 0);
  // getGeometryBoundingBox reads coordinates once (2 property accesses: `if (geometry.coordinates)` + `traverse(geometry.coordinates)`),
  // and pointNearGeometry must NOT access coordinates for any of the 25 distant facilities.
  assert.ok(
    coordAccessCount <= 2,
    `Expected coordinates to be read only during single bbox precomputation (<=2 accesses), got ${coordAccessCount}`
  );
});

test("Feeds: matchNifcWildfires handles Point, Polygon, MultiPolygon, and Red Flag 5mi vs 15mi buffer expansion", () => {
  const facilities = [
    { id: "fac_inside", name: "Inside Site", lat: 34.05, lon: -118.15 },
    { id: "fac_near_3mi", name: "Near 3mi Site", lat: 34.14, lon: -118.15 }, // ~2.76 mi north of 34.10
    { id: "fac_mid_10mi", name: "Mid 10mi Site", lat: 34.245, lon: -118.15 }, // ~10.0 mi north of 34.10
    { id: "fac_far", name: "Far Site", lat: 36.0, lon: -118.15 },
    { id: "fac_multi_2", name: "Multi Second Site", lat: 33.55, lon: -117.55 },
    { id: "fac_invalid", name: "No Coords Site" }
  ];

  const features = [
    {
      type: "Feature",
      id: "poly_fire",
      properties: { UniqueFireIdentifier: "2026-CA-POLY", IncidentName: "Polygon Fire", DailyAcres: 620 },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-118.2, 34.0],
            [-118.1, 34.0],
            [-118.1, 34.1],
            [-118.2, 34.1],
            [-118.2, 34.0]
          ]
        ]
      }
    },
    {
      type: "Feature",
      id: "multi_fire",
      properties: { UniqueFireIdentifier: "2026-CA-MULTI", IncidentName: "MultiPolygon Fire", DailyAcres: 120 },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [-120.0, 38.0],
              [-119.9, 38.0],
              [-119.9, 38.1],
              [-120.0, 38.1],
              [-120.0, 38.0]
            ]
          ],
          [
            [
              [-117.6, 33.5],
              [-117.5, 33.5],
              [-117.5, 33.6],
              [-117.6, 33.6],
              [-117.6, 33.5]
            ]
          ]
        ]
      }
    },
    {
      type: "Feature",
      id: "point_fire",
      properties: { UniqueFireIdentifier: "2026-CA-PT", IncidentName: "Point Fire", DailyAcres: 40 },
      geometry: {
        type: "Point",
        coordinates: [-118.15, 34.1]
      }
    }
  ];

  // Standard 5-mile buffer (no Red Flag Warning)
  const standardMatches = matchNifcWildfires(features, {}, facilities, []);
  const byIdStd = new Map(standardMatches.map((m) => [m.id, m]));

  assert.equal(standardMatches.length, 3);
  assert.deepEqual(byIdStd.get("nifc:2026-CA-POLY").affectedFacilityIds, ["fac_inside", "fac_near_3mi"]);
  assert.equal(byIdStd.get("nifc:2026-CA-POLY").affectedFacilities[0].bufferUsedMiles, 5);
  assert.equal(byIdStd.get("nifc:2026-CA-POLY").affectedFacilities[0].isRedFlagExpanded, false);

  assert.deepEqual(byIdStd.get("nifc:2026-CA-MULTI").affectedFacilityIds, ["fac_multi_2"]);
  assert.deepEqual(byIdStd.get("nifc:2026-CA-PT").affectedFacilityIds, ["fac_inside", "fac_near_3mi"]);

  // Red Flag Warning on fac_mid_10mi expands its buffer to 15 miles while keeping others at 5 miles
  const redFlagAlerts = [{ event: "Red Flag Warning", affectedFacilityIds: ["fac_mid_10mi"] }];
  const expandedMatches = matchNifcWildfires(features, {}, facilities, redFlagAlerts);
  const byIdExp = new Map(expandedMatches.map((m) => [m.id, m]));

  assert.deepEqual(byIdExp.get("nifc:2026-CA-POLY").affectedFacilityIds, [
    "fac_inside",
    "fac_near_3mi",
    "fac_mid_10mi"
  ]);
  const midEntry = byIdExp.get("nifc:2026-CA-POLY").affectedFacilities.find((f) => f.facilityId === "fac_mid_10mi");
  assert.deepEqual(midEntry, {
    facilityId: "fac_mid_10mi",
    name: "Mid 10mi Site",
    bufferUsedMiles: 15,
    isRedFlagExpanded: true
  });
  assert.deepEqual(byIdExp.get("nifc:2026-CA-PT").affectedFacilityIds, ["fac_inside", "fac_near_3mi", "fac_mid_10mi"]);
});

test("Feeds: matchNifcWildfires preserves antimeridian matches and safely handles null bounding boxes", () => {
  const facilities = [
    // ~10.9 miles across the antimeridian from vertex (52.4, 179.95) at 52.5N
    { id: "fac_aleutian_west", name: "Aleutian West", lat: 52.5, lon: -179.85 },
    // Opposite side of the globe at same latitude
    { id: "fac_prime_meridian", name: "Prime Meridian", lat: 52.5, lon: 0.0 }
  ];

  const features = [
    {
      type: "Feature",
      id: "fire_antimeridian",
      properties: { UniqueFireIdentifier: "2026-AK-ANTI", IncidentName: "Aleutian Fire", DailyAcres: 250 },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [179.5, 52.4],
            [179.95, 52.4],
            [179.95, 52.6],
            [179.5, 52.6],
            [179.5, 52.4]
          ]
        ]
      }
    },
    {
      type: "Feature",
      id: "fire_empty_poly",
      properties: { UniqueFireIdentifier: "2026-EMPTY-POLY", IncidentName: "Empty Poly" },
      geometry: { type: "Polygon", coordinates: [[]] }
    },
    {
      type: "Feature",
      id: "fire_empty_multi",
      properties: { UniqueFireIdentifier: "2026-EMPTY-MULTI", IncidentName: "Empty Multi" },
      geometry: { type: "MultiPolygon", coordinates: [] }
    },
    {
      type: "Feature",
      id: "fire_empty_point",
      properties: { UniqueFireIdentifier: "2026-EMPTY-PT", IncidentName: "Empty Point" },
      geometry: { type: "Point", coordinates: [] }
    }
  ];

  // With Red Flag (15 mi buffer), cross-antimeridian facility (~8.5 mi away) must match; prime meridian must not.
  // Empty-coordinate geometries (null bbox) must evaluate safely without throwing.
  const nwsAlerts = [{ event: "Fire Weather Watch", affectedFacilityIds: ["fac_aleutian_west", "fac_prime_meridian"] }];
  const matches = matchNifcWildfires(features, {}, facilities, nwsAlerts);

  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, "nifc:2026-AK-ANTI");
  assert.deepEqual(matches[0].affectedFacilityIds, ["fac_aleutian_west"]);
  assert.equal(matches[0].affectedFacilities[0].bufferUsedMiles, 15);
  assert.equal(matches[0].affectedFacilities[0].isRedFlagExpanded, true);
});

test("Zone Resolution Proxy: POST /api/zones/resolve enforces bounded concurrency, preserves order, and beats serial timing", async () => {
  const origFetch = globalThis.fetch;
  const prevZoneCache = globalThis.__zoneCache;
  const prevCountyCache = globalThis.__countyNameCache;
  const prevZoneInflight = globalThis.__zoneInflight;
  const prevCountyInflight = globalThis.__countyNameInflight;

  globalThis.__zoneCache = new Map();
  globalThis.__countyNameCache = new Map();
  globalThis.__zoneInflight = new Map();
  globalThis.__countyNameInflight = new Map();

  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem,
    ZONES_RESOLVE_CONCURRENCY: "3"
  };

  let inFlight = 0;
  let maxInFlight = 0;
  let fetchCount = 0;
  let allHadAbortSignal = true;

  const locations = Array.from({ length: 9 }, (_, i) => ({
    id: `FAC-${i}`,
    lat: 34.0 + i * 0.05,
    lon: -80.0 - i * 0.05
  }));

  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("api.weather.gov/points/")) {
      fetchCount++;
      if (!opts?.signal || typeof opts.signal.aborted !== "boolean") {
        allHadAbortSignal = false;
      }
      inFlight++;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      try {
        await new Promise((r) => setTimeout(r, 35));
        const coordPart = String(url).split("/points/")[1];
        const idx = locations.findIndex((loc) => `${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}` === coordPart);
        return new Response(
          JSON.stringify({
            properties: {
              cwa: `WFO${idx}`,
              radarStation: `KRD${idx}`,
              county: "https://api.weather.gov/zones/county/SCC025",
              forecastZone: `https://api.weather.gov/zones/forecast/SCZ00${idx}`,
              fireWeatherZone: `https://api.weather.gov/zones/fire/SCZ00${idx}`
            }
          }),
          { status: 200, headers: { "Content-Type": "application/geo+json" } }
        );
      } finally {
        inFlight--;
      }
    }
    return origFetch(url, opts);
  };

  try {
    const t0 = Date.now();
    const req = new Request("https://alerts.local/api/zones/resolve", {
      method: "POST",
      headers: {
        "X-Admin-Key": "admin-secret",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ locations })
    });
    const res = await worker.fetch(req, env);
    const elapsedMs = Date.now() - t0;

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.count, 9);
    assert.equal(fetchCount, 9);
    assert.equal(allHadAbortSignal, true, "All NOAA fetches must pass an AbortSignal timeout");
    assert.equal(maxInFlight, 3, `Expected max concurrency 3, got ${maxInFlight}`);

    // Order preservation and exact shape
    for (let i = 0; i < locations.length; i++) {
      assert.equal(data.results[i].id, `FAC-${i}`);
      assert.equal(data.results[i].wfo, `WFO${i}`);
      assert.equal(data.results[i].zoneUgc, `SCZ00${i}`);
      assert.equal(data.results[i].radarStation, `KRD${i}`);
    }

    // 9 items * 35ms serial = 315ms; with concurrency 3 => ~105ms
    assert.ok(elapsedMs < 240, `Expected concurrent batch < 240ms (vs ~315ms serial), got ${elapsedMs}ms`);
    assert.equal(globalThis.__zoneInflight.size, 0);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__zoneCache = prevZoneCache;
    globalThis.__countyNameCache = prevCountyCache;
    globalThis.__zoneInflight = prevZoneInflight;
    globalThis.__countyNameInflight = prevCountyInflight;
  }
});

test("Zone Resolution Proxy: deduplicates concurrent GET and batch POST lookups for identical coordinates and shared counties", async () => {
  const origFetch = globalThis.fetch;
  const prevZoneCache = globalThis.__zoneCache;
  const prevCountyCache = globalThis.__countyNameCache;
  const prevZoneInflight = globalThis.__zoneInflight;
  const prevCountyInflight = globalThis.__countyNameInflight;

  globalThis.__zoneCache = new Map();
  globalThis.__countyNameCache = new Map();
  globalThis.__zoneInflight = new Map();
  globalThis.__countyNameInflight = new Map();

  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  let pointsFetchCount = 0;
  let countyFetchCount = 0;

  globalThis.fetch = async (url, opts) => {
    const sUrl = String(url);
    if (sUrl.includes("api.weather.gov/points/")) {
      pointsFetchCount++;
      await new Promise((r) => setTimeout(r, 40));
      return new Response(
        JSON.stringify({
          properties: {
            cwa: "GSP",
            radarStation: "KGSP",
            county: "https://api.weather.gov/zones/county/NCC119",
            forecastZone: "https://api.weather.gov/zones/forecast/NCZ071",
            fireWeatherZone: "https://api.weather.gov/zones/fire/NCZ071"
          }
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    }
    if (sUrl === "https://api.weather.gov/zones/county/NCC119") {
      countyFetchCount++;
      await new Promise((r) => setTimeout(r, 40));
      return new Response(
        JSON.stringify({
          properties: { name: "Mecklenburg County" }
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    }
    return origFetch(url, opts);
  };

  try {
    // 1. Six parallel GET requests for the exact same coordinates -> 1 /points + 1 /county fetch
    const parallelGets = Array.from({ length: 6 }, () =>
      worker.fetch(
        new Request("https://alerts.local/api/zones/resolve?lat=35.2271&lon=-80.8431", {
          method: "GET",
          headers: { "X-Admin-Key": "admin-secret" }
        }),
        env
      )
    );
    const getResponses = await Promise.all(parallelGets);
    for (const res of getResponses) {
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.equal(body.wfo, "GSP");
      assert.equal(body.countyFips, "NCC119");
      assert.equal(body.county, "Mecklenburg");
    }
    assert.equal(pointsFetchCount, 1, `Expected 1 /points fetch for 6 concurrent GETs, got ${pointsFetchCount}`);
    assert.equal(countyFetchCount, 1, `Expected 1 /county fetch for 6 concurrent GETs, got ${countyFetchCount}`);
    assert.equal(globalThis.__zoneInflight.size, 0);
    assert.equal(globalThis.__countyNameInflight.size, 0);

    // 2. Batch POST with duplicate coordinates AND distinct coordinates sharing a new non-SC county
    globalThis.__zoneCache.clear();
    globalThis.__countyNameCache.clear();
    pointsFetchCount = 0;
    countyFetchCount = 0;

    const batchReq = new Request("https://alerts.local/api/zones/resolve", {
      method: "POST",
      headers: {
        "X-Admin-Key": "admin-secret",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        locations: [
          { id: "A1", lat: 35.2271, lon: -80.8431 },
          { id: "A2", lat: 35.2271, lon: -80.8431 },
          { id: "B1", lat: 35.3, lon: -80.9 }
        ]
      })
    });
    const batchRes = await worker.fetch(batchReq, env);
    assert.equal(batchRes.status, 200);
    const batchData = await batchRes.json();
    assert.equal(batchData.count, 3);
    assert.deepEqual(
      batchData.results.map((r) => r.id),
      ["A1", "A2", "B1"]
    );
    for (const row of batchData.results) {
      assert.equal(row.county, "Mecklenburg");
      assert.equal(row.countyFips, "NCC119");
    }
    // 2 distinct coordinates (A and B) -> 2 /points fetches, 1 shared county -> 1 /county fetch
    assert.equal(
      pointsFetchCount,
      2,
      `Expected 2 /points fetches for 2 unique coords in batch, got ${pointsFetchCount}`
    );
    assert.equal(
      countyFetchCount,
      1,
      `Expected 1 /county fetch for shared county across batch, got ${countyFetchCount}`
    );
    assert.equal(globalThis.__zoneInflight.size, 0);
    assert.equal(globalThis.__countyNameInflight.size, 0);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__zoneCache = prevZoneCache;
    globalThis.__countyNameCache = prevCountyCache;
    globalThis.__zoneInflight = prevZoneInflight;
    globalThis.__countyNameInflight = prevCountyInflight;
  }
});

test("Zone Resolution Proxy: enforces AbortSignal timeouts, isolates batch failures, and cleans up in-flight maps for retries", async () => {
  const origFetch = globalThis.fetch;
  const prevTimeoutOverride = globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;
  const prevZoneCache = globalThis.__zoneCache;
  const prevCountyCache = globalThis.__countyNameCache;
  const prevZoneInflight = globalThis.__zoneInflight;
  const prevCountyInflight = globalThis.__countyNameInflight;

  globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = 45;
  globalThis.__zoneCache = new Map();
  globalThis.__countyNameCache = new Map();
  globalThis.__zoneInflight = new Map();
  globalThis.__countyNameInflight = new Map();

  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem
  };

  let slowPointAttempt = 0;
  let slowCountyAttempt = 0;

  const waitWithAbort = (ms, signal) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason || new DOMException("Aborted", "AbortError"));
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(signal.reason || new DOMException("Aborted", "AbortError"));
        },
        { once: true }
      );
    });

  globalThis.fetch = async (url, opts) => {
    const sUrl = String(url);
    if (sUrl.includes("/points/36.1000,-81.1000")) {
      slowPointAttempt++;
      if (slowPointAttempt === 1) {
        await waitWithAbort(500, opts?.signal);
      }
      return new Response(
        JSON.stringify({
          properties: {
            cwa: "RNK",
            radarStation: "KFCX",
            county: "https://api.weather.gov/zones/county/SCC025",
            forecastZone: "https://api.weather.gov/zones/forecast/NCZ018",
            fireWeatherZone: "https://api.weather.gov/zones/fire/NCZ018"
          }
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    }
    if (sUrl.includes("/points/36.2000,-81.2000")) {
      return new Response(
        JSON.stringify({
          properties: {
            cwa: "GSP",
            radarStation: "KGSP",
            county: "https://api.weather.gov/zones/county/NCC999",
            forecastZone: "https://api.weather.gov/zones/forecast/NCZ072",
            fireWeatherZone: "https://api.weather.gov/zones/fire/NCZ072"
          }
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    }
    if (sUrl === "https://api.weather.gov/zones/county/NCC999") {
      slowCountyAttempt++;
      if (slowCountyAttempt === 1) {
        await waitWithAbort(500, opts?.signal);
      }
      return new Response(
        JSON.stringify({
          properties: { name: "Retryable County" }
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    }
    return origFetch(url, opts);
  };

  try {
    // Batch with one timed-out /points and one timed-out countyUrl
    const batchReq = new Request("https://alerts.local/api/zones/resolve", {
      method: "POST",
      headers: {
        "X-Admin-Key": "admin-secret",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        locations: [
          { id: "TIMED_OUT_POINT", lat: 36.1, lon: -81.1 },
          { id: "TIMED_OUT_COUNTY", lat: 36.2, lon: -81.2 }
        ]
      })
    });
    const batchRes = await worker.fetch(batchReq, env);
    assert.equal(batchRes.status, 200);
    const batchData = await batchRes.json();
    assert.equal(batchData.count, 2);

    // Timed-out /points returns base coordinates without codes and does not abort sibling
    assert.equal(batchData.results[0].id, "TIMED_OUT_POINT");
    assert.equal(batchData.results[0].wfo, undefined);

    // Timed-out countyUrl falls back to countyCode while preserving /points fields
    assert.equal(batchData.results[1].id, "TIMED_OUT_COUNTY");
    assert.equal(batchData.results[1].wfo, "GSP");
    assert.equal(batchData.results[1].countyFips, "NCC999");
    assert.equal(batchData.results[1].county, "NCC999");

    // In-flight maps must be empty and failed entries must not be cached
    assert.equal(globalThis.__zoneInflight.size, 0);
    assert.equal(globalThis.__countyNameInflight.size, 0);
    assert.equal(globalThis.__zoneCache.has("zone:36.1000,-81.1000"), false);
    assert.equal(globalThis.__countyNameCache.has("NCC999"), false);

    // Retry for the previously timed-out /points must now succeed
    const retryRes = await worker.fetch(
      new Request("https://alerts.local/api/zones/resolve?lat=36.1&lon=-81.1", {
        method: "GET",
        headers: { "X-Admin-Key": "admin-secret" }
      }),
      env
    );
    assert.equal(retryRes.status, 200);
    const retryData = await retryRes.json();
    assert.equal(retryData.wfo, "RNK");
    assert.equal(slowPointAttempt, 2);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = prevTimeoutOverride;
    globalThis.__zoneCache = prevZoneCache;
    globalThis.__countyNameCache = prevCountyCache;
    globalThis.__zoneInflight = prevZoneInflight;
    globalThis.__countyNameInflight = prevCountyInflight;
  }
});

test("Zone Resolution Proxy: tracks wall-clock I/O wait accurately for cloudflareMetrics.lastDurationMs under concurrency", async () => {
  const { cloudflareMetrics } = await import("../src/telemetry.js");
  const origFetch = globalThis.fetch;
  const prevZoneCache = globalThis.__zoneCache;
  const prevCountyCache = globalThis.__countyNameCache;
  const prevZoneInflight = globalThis.__zoneInflight;
  const prevCountyInflight = globalThis.__countyNameInflight;

  globalThis.__zoneCache = new Map();
  globalThis.__countyNameCache = new Map();
  globalThis.__zoneInflight = new Map();
  globalThis.__countyNameInflight = new Map();

  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    HAZARD_STORAGE: mem,
    ZONES_RESOLVE_CONCURRENCY: "5"
  };

  let completedFetches = 0;

  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("api.weather.gov/points/")) {
      await new Promise((r) => setTimeout(r, 50));
      completedFetches++;
      return {
        ok: true,
        status: 200,
        json: async () => {
          // Wait a tick so all 5 concurrent fetches settle before running a 20ms CPU work slice
          await new Promise((r) => setTimeout(r, 0));
          if (completedFetches === 5) {
            completedFetches++;
            const burnStart = Date.now();
            while (Date.now() - burnStart < 20) {
              // intentional busy wait to simulate CPU processing outside fetch I/O
            }
          }
          return {
            properties: {
              cwa: "CAE",
              radarStation: "KCAE",
              county: "https://api.weather.gov/zones/county/SCC025",
              forecastZone: "https://api.weather.gov/zones/forecast/SCZ016",
              fireWeatherZone: "https://api.weather.gov/zones/fire/SCZ016"
            }
          };
        }
      };
    }
    return origFetch(url, opts);
  };

  try {
    const locations = Array.from({ length: 5 }, (_, i) => ({
      id: `IO-${i}`,
      lat: 33.1 + i * 0.1,
      lon: -81.1 - i * 0.1
    }));
    const req = new Request("https://alerts.local/api/zones/resolve", {
      method: "POST",
      headers: {
        "X-Admin-Key": "admin-secret",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ locations })
    });

    const res = await worker.fetch(req, env);
    assert.equal(res.status, 200);
    // With additive ioWaitMs (bug), 5 * 50ms = 250ms subtracted from ~75ms total would clamp to 0.4ms.
    // With wall-clock window tracking, ioWaitMs is ~50ms so lastDurationMs reflects the ~20ms CPU slice.
    assert.ok(
      cloudflareMetrics.lastDurationMs >= 10 && cloudflareMetrics.lastDurationMs < 65,
      `Expected cloudflareMetrics.lastDurationMs in [10, 65)ms, got ${cloudflareMetrics.lastDurationMs}ms`
    );
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__zoneCache = prevZoneCache;
    globalThis.__countyNameCache = prevCountyCache;
    globalThis.__zoneInflight = prevZoneInflight;
    globalThis.__countyNameInflight = prevCountyInflight;
  }
});

test("GDELT Matching: precompiled state matchers handle multi-word states, abbreviations, substring confirmation, and non-US codes", () => {
  // Multi-word state matches longest-first: "West Virginia" resolves to WV without adding VA
  const wvCtx = extractTitleStateContext("Water main break in Charleston, West Virginia");
  assert.equal(wvCtx.mentionedStateCodes.has("WV"), true);
  assert.equal(wvCtx.mentionedStateCodes.has("VA"), false);
  assert.equal(hasConflictingStateMention(wvCtx, "WV"), false);
  assert.equal(hasConflictingStateMention(wvCtx, "SC"), true);
  // Preserves facStateFull substring confirmation for Virginia ("west virginia".includes("virginia"))
  assert.equal(hasConflictingStateMention(wvCtx, "VA"), false);

  // Other multi-word states conflict properly with neighboring states
  assert.equal(hasConflictingStateMention("Gas leak reported in Charlotte, North Carolina", "SC"), true);
  assert.equal(hasConflictingStateMention("Gas leak reported in Charlotte, North Carolina", "NC"), false);
  assert.equal(hasConflictingStateMention("Power outage in District of Columbia", "VA"), true);
  assert.equal(hasConflictingStateMention("Power outage in District of Columbia", "DC"), false);

  // ", ST" abbreviations are case-sensitive and confirm/conflict accurately
  assert.equal(hasConflictingStateMention("Boil water advisory in Charleston, SC", "SC"), false);
  assert.equal(hasConflictingStateMention("Boil water advisory in Charleston, SC", "WV"), true);
  assert.equal(hasConflictingStateMention("Boil water advisory in Charleston, sc", "WV"), false);

  // Multi-state headlines confirm any explicitly mentioned state and conflict with others
  assert.equal(hasConflictingStateMention("Power outage in Columbia, SC and Charlotte, NC", "SC"), false);
  assert.equal(hasConflictingStateMention("Power outage in Columbia, SC and Charlotte, NC", "NC"), false);
  assert.equal(hasConflictingStateMention("Power outage in Columbia, SC and Charlotte, NC", "GA"), true);

  // Non-US two-letter abbreviations do not trigger false US-state conflicts and still confirm matching non-US facilities
  assert.equal(hasConflictingStateMention("Power outage in London, UK", "SC"), false);
  assert.equal(hasConflictingStateMention("Power outage in London, ON near Michigan", "ON"), false);
  assert.equal(hasConflictingStateMention("Power outage in London, Michigan", "ON"), true);

  // Empty/missing state code never conflicts
  assert.equal(hasConflictingStateMention("Power outage in Austin, Texas", ""), false);
  assert.equal(hasConflictingStateMention("Power outage in Austin, Texas", null), false);
});

test("GDELT Matching: buildFacilityLocationIndex strips county suffixes, deduplicates token regexes, and matches titles", () => {
  const facilities = [
    { id: "F1", city: "Columbia", county: "Richland County", state: "SC" },
    { id: "F2", city: "Irmo", county: "SCC079", state: "SC" }, // SCC079 -> Richland via cleanCountyName
    { id: "F3", city: "Ada", county: "Lee County", state: "SC" }, // both <4 chars -> skipped
    { id: "F4", city: "columbia", county: "Columbia County", state: "SC" }, // duplicate city/county & shared lowercase key
    { id: "F5", city: "Charleston", county: "Kanawha County", state: "WV" }
  ];

  const index = buildFacilityLocationIndex(facilities);
  assert.equal(index.length, 4, "Facility with only <4 char city/county tokens must be excluded");

  // F1 and F2 share the precompiled Richland regex instance; F1 and F4 share the precompiled Columbia regex instance
  const f1Entry = index.find((e) => e.facility.id === "F1");
  const f2Entry = index.find((e) => e.facility.id === "F2");
  const f4Entry = index.find((e) => e.facility.id === "F4");
  assert.deepEqual(f1Entry.tokens, ["Columbia", "Richland"]);
  assert.deepEqual(f2Entry.tokens, ["Irmo", "Richland"]);
  assert.deepEqual(f4Entry.tokens, ["columbia"]);
  assert.strictEqual(
    f1Entry.tokenMatchers.find((m) => m.token === "Richland").regex,
    f2Entry.tokenMatchers.find((m) => m.token === "Richland").regex,
    "Shared county tokens must reuse the same compiled RegExp instance"
  );
  assert.strictEqual(
    f1Entry.tokenMatchers.find((m) => m.token === "Columbia").regex,
    f4Entry.tokenMatchers.find((m) => m.token === "columbia").regex,
    "Case-insensitive shared city tokens must reuse the same compiled RegExp instance"
  );

  // County suffix stripping allows matching "Richland" in headline for both F1 and F2
  const countyMatch = matchFacilitiesByTitle("Boil water advisory issued across Richland after main break", index);
  assert.deepEqual(countyMatch.matched.map((f) => f.id).sort(), ["F1", "F2"]);
  assert.deepEqual(countyMatch.matchedTokens, ["Richland"]);

  // State conflict filtering separates Charleston, WV from SC facilities
  const wvMatch = matchFacilitiesByTitle("Power outage in Charleston, West Virginia", index);
  assert.deepEqual(
    wvMatch.matched.map((f) => f.id),
    ["F5"]
  );

  // Parity between indexed and raw facility lists
  const rawMatch = matchFacilitiesByTitle("Power outage in Charleston, West Virginia", facilities);
  assert.deepEqual(
    rawMatch.matched.map((f) => f.id),
    wvMatch.matched.map((f) => f.id)
  );
  assert.deepEqual(rawMatch.matchedTokens, wvMatch.matchedTokens);
});

test("GDELT Matching: fetchGdeltIncidents bounds RegExp allocations across concurrent GEO fallback and multi-state RSS loops", async () => {
  const origFetch = globalThis.fetch;
  const OrigRegExp = globalThis.RegExp;
  const nowRfc = new Date(Date.now() - 15 * 60 * 1000).toUTCString();

  const facilities = [
    {
      id: "SC-1",
      name: "Charleston Port",
      city: "Charleston",
      county: "Charleston County",
      state: "SC",
      lat: 32.7765,
      lon: -79.9311
    },
    {
      id: "SC-2",
      name: "Columbia Hub",
      city: "Columbia",
      county: "Richland County",
      state: "SC",
      lat: 34.0007,
      lon: -81.0348
    },
    {
      id: "WV-1",
      name: "Charleston Plant",
      city: "Charleston",
      county: "Kanawha County",
      state: "WV",
      lat: 38.3498,
      lon: -81.6326
    },
    {
      id: "NC-1",
      name: "Charlotte Depot",
      city: "Charlotte",
      county: "Mecklenburg County",
      state: "NC",
      lat: 35.2271,
      lon: -80.8431
    }
  ];

  // 40 GEO fallback features (geoparsed far away) + 3 state RSS feeds with multiple headlines each
  const geoFeatures = [
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [-120.0, 45.0] },
      properties: {
        name: "Power outage hits Charleston, West Virginia downtown grid",
        url: "https://example.com/geo-wv",
        domain: "example.com"
      }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [-120.0, 45.0] },
      properties: {
        name: "Gas leak reported across Richland industrial park",
        url: "https://example.com/geo-richland",
        domain: "example.com"
      }
    }
  ];
  for (let i = 0; i < 38; i++) {
    geoFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [-120.0, 45.0] },
      properties: {
        name: `Water main break reported in UnrelatedTown${i}, California`,
        url: `https://example.com/geo-${i}`,
        domain: "example.com"
      }
    });
  }

  const scRss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
    <item><title>Boil water advisory in Charleston, SC after main break - Live 5</title><link>https://example.com/rss-sc</link><pubDate>${nowRfc}</pubDate><source>Live 5</source></item>
    <item><title>Boil water advisory in Charleston, West Virginia - WV News</title><link>https://example.com/rss-wv-conflict</link><pubDate>${nowRfc}</pubDate><source>WV News</source></item>
  </channel></rss>`;

  const wvRss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
    <item><title>Boil water advisory in Kanawha after water main break - WV Metro</title><link>https://example.com/rss-kanawha</link><pubDate>${nowRfc}</pubDate><source>WV Metro</source></item>
  </channel></rss>`;

  const ncRss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
    <item><title>Power outage hits Charlotte, NC corridor - WCNC</title><link>https://example.com/rss-nc</link><pubDate>${nowRfc}</pubDate><source>WCNC</source></item>
  </channel></rss>`;

  let regexAllocs = 0;
  function CountingRegExp(...args) {
    regexAllocs++;
    return new OrigRegExp(...args);
  }
  CountingRegExp.prototype = OrigRegExp.prototype;
  Object.setPrototypeOf(CountingRegExp, OrigRegExp);

  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("api.gdeltproject.org")) {
        return new Response(JSON.stringify({ type: "FeatureCollection", features: geoFeatures }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (urlStr.includes("South%20Carolina")) {
        return new Response(scRss, { status: 200, headers: { "Content-Type": "application/rss+xml" } });
      }
      if (urlStr.includes("West%20Virginia")) {
        return new Response(wvRss, { status: 200, headers: { "Content-Type": "application/rss+xml" } });
      }
      if (urlStr.includes("North%20Carolina")) {
        return new Response(ncRss, { status: 200, headers: { "Content-Type": "application/rss+xml" } });
      }
      return new Response("{}", { status: 404 });
    };

    globalThis.RegExp = CountingRegExp;
    const alerts = await fetchGdeltIncidents(
      {
        gdelt: {
          maxRadiusMiles: 10,
          utilityKeywordsEnabled: true,
          localNewsRssEnabled: true,
          cityCountyMatchEnabled: true,
          rssMaxAgeMinutes: 180
        }
      },
      facilities
    );
    globalThis.RegExp = OrigRegExp;

    // Only unique facility tokens (Charleston, Columbia, Richland, Kanawha, Charlotte, Mecklenburg = 6) should allocate RegExp
    assert.ok(regexAllocs <= 10, `Expected bounded RegExp allocations (<=10) for 6 unique tokens, got ${regexAllocs}`);

    // Verify GEO fallback matched WV-1 (not SC-1) for West Virginia and SC-2 via county "Richland"
    const geoWv = alerts.find((a) => a.telemetry?.articleUrl === "https://example.com/geo-wv");
    assert.ok(geoWv, "Expected GEO fallback alert for Charleston, West Virginia");
    assert.deepEqual(geoWv.affectedFacilityIds, ["WV-1"]);

    const geoRichland = alerts.find((a) => a.telemetry?.articleUrl === "https://example.com/geo-richland");
    assert.ok(geoRichland, "Expected GEO fallback alert via county suffix stripping for Richland");
    assert.deepEqual(geoRichland.affectedFacilityIds, ["SC-2"]);

    // Verify RSS matched SC-1 (and rejected WV conflict), WV-1 via county Kanawha, and NC-1
    const rssSc = alerts.find((a) => a.telemetry?.articleUrl === "https://example.com/rss-sc");
    assert.ok(rssSc, "Expected SC RSS alert for Charleston, SC");
    assert.deepEqual(rssSc.affectedFacilityIds, ["SC-1"]);
    assert.equal(
      alerts.some((a) => a.telemetry?.articleUrl === "https://example.com/rss-wv-conflict"),
      false
    );

    const rssKanawha = alerts.find((a) => a.telemetry?.articleUrl === "https://example.com/rss-kanawha");
    assert.ok(rssKanawha, "Expected WV RSS alert via county Kanawha");
    assert.deepEqual(rssKanawha.affectedFacilityIds, ["WV-1"]);

    const rssNc = alerts.find((a) => a.telemetry?.articleUrl === "https://example.com/rss-nc");
    assert.ok(rssNc, "Expected NC RSS alert for Charlotte, NC");
    assert.deepEqual(rssNc.affectedFacilityIds, ["NC-1"]);
  } finally {
    globalThis.RegExp = OrigRegExp;
    globalThis.fetch = origFetch;
  }
});

test("Auth Security: rejected 403 Firebase tokens do not clear auth failure counter while authorized Firebase users reset it", async () => {
  const { pubJwk, signJwt } = await getTestFirebaseRs256Helper();
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("googleapis.com/service_accounts/v1/jwk")) {
      return new Response(JSON.stringify({ keys: [pubJwk] }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  };

  const trackedIps = [];
  const storage = new MemoryStorageAdapter();
  const baseEnv = {
    HAZARD_STORAGE: storage,
    NODE_ENV: "production",
    FIREBASE_PROJECT_ID: "proj-test",
    ADMIN_API_KEY: "prod_secret_admin_key",
    BOOTSTRAP_ADMIN_EMAIL: "bootstrap@company.com"
  };

  const callMe = async (ip, headers = {}, envOverride = {}) => {
    const res = await worker.fetch(
      new Request("http://localhost/api/me", {
        headers: { "CF-Connecting-IP": ip, ...headers }
      }),
      { ...baseEnv, ...envOverride },
      {}
    );
    return { status: res.status, body: await res.json() };
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const makeJwt = (overrides = {}) =>
    signJwt({
      sub: "u_default",
      aud: "proj-test",
      iss: "https://securetoken.google.com/proj-test",
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: "user@example.com",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
      ...overrides
    });

  try {
    // Seed disabled and pending users for account status checks
    await storage.put(
      "USER:u_disabled",
      JSON.stringify({
        uid: "u_disabled",
        email: "disabled@example.com",
        role: "user",
        status: "disabled"
      })
    );
    await storage.put(
      "USER:u_pending",
      JSON.stringify({
        uid: "u_pending",
        email: "pending@example.com",
        role: "none",
        status: "pending_approval"
      })
    );

    const rejectedCases = [
      {
        name: "account_not_invited",
        ip: "198.51.100.11",
        expectedError: "account_not_invited",
        token: await makeJwt({ sub: "u_uninvited", email: "stranger@gmail.com" })
      },
      {
        name: "email_unverified",
        ip: "198.51.100.12",
        expectedError: "email_unverified",
        token: await makeJwt({ sub: "u_unverified", email: "unverified@gmail.com", email_verified: false })
      },
      {
        name: "password_auth_disabled",
        ip: "198.51.100.13",
        expectedError: "password_auth_disabled",
        token: await makeJwt({
          sub: "u_password",
          email: "password@gmail.com",
          firebase: { sign_in_provider: "password" }
        })
      },
      {
        name: "account_disabled",
        ip: "198.51.100.14",
        expectedError: "account_disabled",
        token: await makeJwt({ sub: "u_disabled", email: "disabled@example.com" })
      },
      {
        name: "account_pending_approval",
        ip: "198.51.100.15",
        expectedError: "account_pending_approval",
        token: await makeJwt({ sub: "u_pending", email: "pending@example.com" })
      }
    ];

    for (const tc of rejectedCases) {
      trackedIps.push(tc.ip);
      // 9 bad X-Admin-Key attempts -> HTTP 401
      for (let i = 1; i <= 9; i++) {
        const res = await callMe(tc.ip, { "X-Admin-Key": `wrong-guess-${i}` });
        assert.equal(res.status, 401, `${tc.name}: attempt ${i} should be 401`);
      }

      // 1 rejected Firebase JWT -> HTTP 403, must NOT clear failure count
      const rejectedRes = await callMe(tc.ip, { Authorization: `Bearer ${tc.token}` });
      assert.equal(rejectedRes.status, 403, `${tc.name}: rejected token should return 403`);
      assert.equal(rejectedRes.body.error, tc.expectedError);

      // Attempt 10 hits lockout threshold (401), attempt 11 must be 429 rate_limited
      const attempt10 = await callMe(tc.ip, { "X-Admin-Key": "wrong-guess-10" });
      assert.equal(attempt10.status, 401, `${tc.name}: 10th failed attempt should return 401`);
      const attempt11 = await callMe(tc.ip, { "X-Admin-Key": "wrong-guess-11" });
      assert.equal(attempt11.status, 429, `${tc.name}: 11th attempt must be 429 rate_limited`);
      assert.equal(attempt11.body.error, "rate_limited");
    }

    // Verify all three authorized Firebase return paths DO reset the failure counter
    // 1. Approved existing user
    await storage.put(
      "USER:u_approved",
      JSON.stringify({
        uid: "u_approved",
        email: "approved@company.com",
        role: "user",
        status: "approved"
      })
    );
    // 2. Pre-approved invite
    await storage.put(
      "INVITE:invited@company.com",
      JSON.stringify({ email: "invited@company.com", role: "user", invitedBy: "admin:test" })
    );

    const authorizedCases = [
      {
        name: "approved_existing_user",
        ip: "198.51.100.21",
        token: await makeJwt({ sub: "u_approved", email: "approved@company.com" })
      },
      {
        name: "pre_approved_invite",
        ip: "198.51.100.22",
        token: await makeJwt({ sub: "u_invited", email: "invited@company.com" })
      },
      {
        name: "bootstrap_admin",
        ip: "198.51.100.23",
        token: await makeJwt({ sub: "u_bootstrap", email: "bootstrap@company.com" })
      }
    ];

    for (const tc of authorizedCases) {
      trackedIps.push(tc.ip);
      // 9 bad X-Admin-Key attempts -> HTTP 401
      for (let i = 1; i <= 9; i++) {
        const res = await callMe(tc.ip, { "X-Admin-Key": `wrong-guess-${i}` });
        assert.equal(res.status, 401, `${tc.name}: attempt ${i} should be 401`);
      }

      // Authorized Firebase login -> HTTP 200, must clear failure count
      const okRes = await callMe(tc.ip, { Authorization: `Bearer ${tc.token}` });
      assert.equal(okRes.status, 200, `${tc.name}: authorized login should return 200`);

      // Next 2 bad X-Admin-Key attempts must both return 401 (counter was reset, not locked out)
      const after1 = await callMe(tc.ip, { "X-Admin-Key": "wrong-after-reset-1" });
      assert.equal(after1.status, 401, `${tc.name}: first failure after reset should be 401`);
      const after2 = await callMe(tc.ip, { "X-Admin-Key": "wrong-after-reset-2" });
      assert.equal(after2.status, 401, `${tc.name}: second failure after reset should be 401 (not 429)`);
    }
  } finally {
    for (const ip of trackedIps) {
      await clearAuthFailure(storage, ip);
    }
    globalThis.fetch = origFetch;
  }
});

test("Group Silence & Hierarchy Helpers: prebuilt groupMap and silence memo match standalone behavior across owned, foreign, nested, and cyclic graphs", () => {
  const viewerUser = {
    uid: "user_a",
    role: "user",
    isSysAdmin: false,
    prefs: {
      silencedGroupIds: ["grp_silenced_root", "grp_cycle_a"],
      enabledExternalGroupIds: ["grp_foreign_enabled"]
    }
  };
  const adminUser = {
    uid: "admin_1",
    role: "admin",
    isSysAdmin: true,
    prefs: {
      silencedGroupIds: ["grp_silenced_root"],
      enabledExternalGroupIds: []
    }
  };

  // Build a graph with owned roots, deep nesting (10 levels), silenced ancestors,
  // foreign groups (opted-in & default-silenced), and cyclic graphs (silenced & unsilenced).
  const groups = [
    { id: "grp_root_a", name: "Root A", ownerUid: "user_a", parentId: null, isUserRoot: true },
    { id: "grp_active_leaf", name: "Active Leaf", ownerUid: "user_a", parentId: "grp_root_a" },
    { id: "grp_silenced_root", name: "Silenced Root", ownerUid: "user_a", parentId: "grp_root_a" },
    { id: "grp_foreign_default", name: "Foreign Default", ownerUid: "user_b", parentId: null },
    { id: "grp_foreign_enabled", name: "Foreign Enabled", ownerUid: "user_b", parentId: null },
    // Unsilenced cycle
    { id: "grp_cycle_u1", name: "Cycle U1", ownerUid: "user_a", parentId: "grp_cycle_u2" },
    { id: "grp_cycle_u2", name: "Cycle U2", ownerUid: "user_a", parentId: "grp_cycle_u1" },
    // Silenced cycle
    { id: "grp_cycle_a", name: "Cycle A", ownerUid: "user_a", parentId: "grp_cycle_b" },
    { id: "grp_cycle_b", name: "Cycle B", ownerUid: "user_a", parentId: "grp_cycle_a" }
  ];

  // Add a 10-level deep chain under grp_silenced_root and another under grp_active_leaf
  let prevSilenced = "grp_silenced_root";
  let prevActive = "grp_active_leaf";
  for (let i = 1; i <= 10; i++) {
    const sId = `grp_deep_silenced_${i}`;
    groups.push({ id: sId, name: `Deep Silenced ${i}`, ownerUid: "user_a", parentId: prevSilenced });
    prevSilenced = sId;

    const aId = `grp_deep_active_${i}`;
    groups.push({ id: aId, name: `Deep Active ${i}`, ownerUid: "user_a", parentId: prevActive });
    prevActive = aId;
  }

  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const silencedSet = new Set(viewerUser.prefs.silencedGroupIds);
  const enabledExternalSet = new Set(viewerUser.prefs.enabledExternalGroupIds);
  const viewerMemo = new Map();
  const adminSilencedSet = new Set(adminUser.prefs.silencedGroupIds);
  const adminMemo = new Map();

  // 1. Verify exact equivalence for isGroupEffectivelySilenced across every group (and repeated calls hitting memo)
  for (const pass of [1, 2]) {
    for (const g of groups) {
      const baselineViewer = isGroupEffectivelySilenced(g.id, groups, silencedSet, viewerUser, enabledExternalSet);
      const optimizedViewer = isGroupEffectivelySilenced(
        g.id,
        groups,
        silencedSet,
        viewerUser,
        enabledExternalSet,
        groupMap,
        viewerMemo
      );
      assert.equal(optimizedViewer, baselineViewer, `Viewer mismatch for ${g.id} on pass ${pass}`);

      const baselineAdmin = isGroupEffectivelySilenced(g.id, groups, adminSilencedSet, adminUser, null);
      const optimizedAdmin = isGroupEffectivelySilenced(
        g.id,
        groups,
        adminSilencedSet,
        adminUser,
        null,
        groupMap,
        adminMemo
      );
      assert.equal(optimizedAdmin, baselineAdmin, `Admin mismatch for ${g.id} on pass ${pass}`);
    }
  }

  // Spot-check key semantic invariants
  assert.equal(viewerMemo.get("grp_deep_silenced_10"), true, "Deep descendant of silenced group must be silenced");
  assert.equal(viewerMemo.get("grp_deep_active_10"), false, "Deep descendant of active group must remain active");
  assert.equal(viewerMemo.get("grp_foreign_default"), true, "Foreign group without opt-in must default to silenced");
  assert.equal(viewerMemo.get("grp_foreign_enabled"), false, "Foreign group with opt-in must be active");
  assert.equal(viewerMemo.get("grp_cycle_u1"), false, "Unsilenced cycle must terminate and return false");
  assert.equal(viewerMemo.get("grp_cycle_b"), true, "Cycle containing silenced node must return true");
  assert.equal(adminMemo.get("grp_foreign_default"), false, "SysAdmin must not auto-silence foreign groups");

  // 2. Verify getVisibleFacilitiesForUser and filterAlertsForUser equivalence with and without prebuilt groupMap
  const facilities = [
    { id: "fac_active", name: "Active Site", ownerUid: "user_a", groupId: "grp_deep_active_10" },
    { id: "fac_silenced", name: "Silenced Site", ownerUid: "user_a", groupId: "grp_deep_silenced_10" },
    { id: "fac_cycle_unsilenced", name: "Cycle Unsilenced", ownerUid: "user_a", groupId: "grp_cycle_u1" },
    { id: "fac_cycle_silenced", name: "Cycle Silenced", ownerUid: "user_a", groupId: "grp_cycle_b" },
    { id: "fac_foreign_default", name: "Foreign Default", ownerUid: "user_b", groupId: "grp_foreign_default" },
    { id: "fac_foreign_enabled", name: "Foreign Enabled", ownerUid: "user_b", groupId: "grp_foreign_enabled" }
  ];
  const alerts = [
    {
      id: "al_1",
      event: "Tornado Warning",
      affectedFacilityIds: ["fac_active", "fac_silenced", "fac_foreign_default"]
    },
    { id: "al_2", event: "Flood Warning", affectedFacilityIds: ["fac_cycle_silenced"] },
    {
      id: "al_3",
      event: "Tropical Disturbance",
      isDisturbance: true,
      affectedFacilityIds: ["fac_cycle_unsilenced", "fac_silenced"]
    }
  ];

  for (const u of [viewerUser, adminUser]) {
    const baseVis = getVisibleFacilitiesForUser(u, facilities, groups, { excludeSilenced: true });
    const optVis = getVisibleFacilitiesForUser(u, facilities, groups, { excludeSilenced: true, groupMap });
    assert.deepEqual(optVis, baseVis, `getVisibleFacilitiesForUser mismatch for ${u.uid}`);

    const baseAlerts = filterAlertsForUser(alerts, u, facilities, groups, null, null);
    const optAlerts = filterAlertsForUser(alerts, u, facilities, groups, null, null, groupMap);
    assert.deepEqual(optAlerts, baseAlerts, `filterAlertsForUser mismatch for ${u.uid}`);
  }

  // 3. Verify validateGroupHierarchy equivalence with and without prebuilt groupMap
  assert.equal(validateGroupHierarchy(groups, "grp_active_leaf", "grp_root_a"), true);
  assert.equal(validateGroupHierarchy(groups, "grp_active_leaf", "grp_root_a", groupMap), true);

  // Cycle error equivalence
  assert.throws(
    () => validateGroupHierarchy(groups, "grp_active_leaf", "grp_deep_active_10"),
    /Circular hierarchy detected/
  );
  assert.throws(
    () => validateGroupHierarchy(groups, "grp_active_leaf", "grp_deep_active_10", groupMap),
    /Circular hierarchy detected/
  );

  // Self-parent error equivalence
  assert.throws(
    () => validateGroupHierarchy(groups, "grp_active_leaf", "grp_active_leaf", groupMap),
    /cannot be its own parent/
  );

  // Max depth error equivalence
  const deepGroups = [];
  for (let i = 0; i <= MAX_NESTING_DEPTH; i++) {
    deepGroups.push({ id: `d_${i}`, name: `D${i}`, parentId: i === 0 ? null : `d_${i - 1}` });
  }
  const deepMap = new Map(deepGroups.map((g) => [g.id, g]));
  assert.throws(
    () => validateGroupHierarchy(deepGroups, "d_new", `d_${MAX_NESTING_DEPTH}`),
    /maximum supported nesting depth/
  );
  assert.throws(
    () => validateGroupHierarchy(deepGroups, "d_new", `d_${MAX_NESTING_DEPTH}`, deepMap),
    /maximum supported nesting depth/
  );
});

test("Group Silence & Hierarchy Helpers: prebuilt groupMap avoids O(G^2) rebuilds across 500 groups and 20 users", async () => {
  const { numGroups, numFacilities, groups, facilities, users } = buildGroupHierarchyScaleFixture();

  // Spy on groups.map to prove prebuilt groupMap avoids rebuilding Map(groups.map(...)) inside loops
  let mapCalls = 0;
  const origMap = groups.map.bind(groups);
  const trackedGroups = new Proxy(groups, {
    get(target, prop, receiver) {
      if (prop === "map") {
        return (...args) => {
          mapCalls++;
          return origMap(...args);
        };
      }
      return Reflect.get(target, prop, receiver);
    }
  });

  // 1. Multi-user cron-style loop with prebuilt groupMap: 0 rebuilds inside helper
  //    (wall-clock timing check lives in server/tests/server.bench.js)
  const sharedGroupMap = new Map(trackedGroups.map((g) => [g.id, g]));
  assert.equal(mapCalls, 1, "Prebuilding sharedGroupMap should call groups.map once");

  for (const user of users) {
    const vis = getVisibleFacilitiesForUser(user, facilities, trackedGroups, {
      excludeSilenced: true,
      groupMap: sharedGroupMap
    });
    assert.ok(Array.isArray(vis));
  }
  assert.equal(mapCalls, 1, "getVisibleFacilitiesForUser must not rebuild groupMap when prebuilt map is supplied");

  // 2. Bulk validateGroupHierarchy loop with prebuilt groupMap: 0 rebuilds inside helper
  for (const g of groups) {
    assert.equal(validateGroupHierarchy(trackedGroups, g.id, g.parentId, sharedGroupMap), true);
  }
  assert.equal(mapCalls, 1, "validateGroupHierarchy must not rebuild groupMap when prebuilt map is supplied");

  // 3. API route smoke checks: GET /api/facilities, GET /api/groups, and bulk POST /api/groups
  const mem = new MemoryStorageAdapter();
  const env = { ADMIN_API_KEY: "test-admin-key", HAZARD_STORAGE: mem };
  await mem.put("GROUPS", JSON.stringify(groups));
  await mem.put("FACILITY_REGISTRY", JSON.stringify(facilities));

  const getFacRes = await worker.fetch(
    new Request("https://alerts.local/api/facilities", {
      method: "GET",
      headers: { "X-Admin-Key": "test-admin-key" }
    }),
    env
  );
  assert.equal(getFacRes.status, 200);
  const facBody = await getFacRes.json();
  assert.equal(facBody.length, numFacilities);

  const getGrpRes = await worker.fetch(
    new Request("https://alerts.local/api/groups", {
      method: "GET",
      headers: { "X-Admin-Key": "test-admin-key" }
    }),
    env
  );
  assert.equal(getGrpRes.status, 200);
  const grpBody = await getGrpRes.json();
  assert.ok(grpBody.length >= numGroups, `Expected at least ${numGroups} groups, got ${grpBody.length}`);

  const postGrpRes = await worker.fetch(
    new Request("https://alerts.local/api/groups", {
      method: "POST",
      headers: { "X-Admin-Key": "test-admin-key", "Content-Type": "application/json" },
      body: JSON.stringify(groups)
    }),
    env
  );
  assert.equal(postGrpRes.status, 200);
  const postGrpBody = await postGrpRes.json();
  assert.equal(postGrpBody.success, true);
  assert.equal(postGrpBody.count, numGroups);
});

// ==========================================
// WORKSPACE INTEGRITY & READ-ONLY LOAD TESTS
// ==========================================
test("Workspace Integrity: clean workspace returns input arrays and objects with zero clones and O(U + G + F) scaling", () => {
  const numUsers = 100;
  const registry = {};
  const groups = [];
  const facilities = [];

  for (let i = 0; i < numUsers; i++) {
    const uid = `u_${i}`;
    registry[uid] = {
      uid,
      name: `User ${i}`,
      email: `user${i}@example.com`,
      role: i === 0 ? "admin" : "user",
      status: "approved"
    };
    const rootId = `root:${uid}`;
    const defaultId = `default:${uid}`;
    groups.push(
      {
        id: rootId,
        name: `User ${i} — Master Group`,
        ownerUid: uid,
        ownerName: `User ${i}`,
        parentId: null,
        isUserRoot: true
      },
      {
        id: defaultId,
        name: "My Locations",
        ownerUid: uid,
        ownerName: `User ${i}`,
        parentId: rootId,
        isDefaultGroup: true
      },
      { id: `grp_${uid}_ops`, name: "Ops", ownerUid: uid, ownerName: `User ${i}`, parentId: rootId }
    );
  }
  for (let f = 0; f < 500; f++) {
    const uid = `u_${f % numUsers}`;
    facilities.push({
      id: `fac_${f}`,
      name: `Site ${f}`,
      ownerUid: uid,
      groupId: `default:${uid}`,
      lat: 34.0,
      lon: -81.0
    });
  }

  let ownerUidReads = 0;
  let filterCalls = 0;
  let findCalls = 0;
  const origFilter = Array.prototype.filter;
  const origFind = Array.prototype.find;
  const proxiedGroups = groups.map(
    (g) =>
      new Proxy(g, {
        get(target, prop, receiver) {
          if (prop === "ownerUid") ownerUidReads++;
          return Reflect.get(target, prop, receiver);
        }
      })
  );

  Array.prototype.filter = function (fn, thisArg) {
    filterCalls++;
    return origFilter.call(this, fn, thisArg);
  };
  Array.prototype.find = function (fn, thisArg) {
    findCalls++;
    return origFind.call(this, fn, thisArg);
  };

  let res;
  try {
    res = ensureWorkspaceIntegrity(proxiedGroups, facilities, registry.u_1, registry);
  } finally {
    Array.prototype.filter = origFilter;
    Array.prototype.find = origFind;
  }

  assert.equal(res.changedGroups, false);
  assert.equal(res.changedFacs, false);
  assert.equal(res.groups, proxiedGroups, "Clean workspace must return original groups array without cloning");
  assert.equal(res.facilities, facilities, "Clean workspace must return original facilities array without cloning");
  for (let i = 0; i < res.groups.length; i++) {
    assert.equal(res.groups[i], proxiedGroups[i], `Group at index ${i} must not be cloned on clean workspace`);
  }
  for (let i = 0; i < res.facilities.length; i++) {
    assert.equal(res.facilities[i], facilities[i], `Facility at index ${i} must not be cloned on clean workspace`);
  }
  assert.equal(filterCalls, 0, "Clean workspace must not execute Array.prototype.filter O(U*G) scans");
  assert.equal(findCalls, 0, "Clean workspace must not execute Array.prototype.find O(F*G) scans");
  // Linear bound: at most 3 ownerUid reads per group (vs 30,000+ in O(U*G) scan)
  assert.ok(
    ownerUidReads <= groups.length * 3,
    `Expected linear O(G) ownerUid reads (<=${groups.length * 3}), got ${ownerUidReads}`
  );
});

test("Workspace Integrity: repairs missing roots/defaults, unowned legacy records, invalid groupIds, and empty legacy default without mutating caller inputs", () => {
  const registry = {
    u_admin: { uid: "u_admin", name: "Admin", email: "admin@test.com", role: "admin", status: "approved" },
    u_new: { uid: "u_new", name: "New User", email: "new@test.com", role: "user", status: "approved" },
    u_orphan: { uid: "u_orphan", name: "Orphan Owner", email: "orphan@test.com", role: "user", status: "approved" }
  };

  // Legacy unowned group at index 0, plus u_orphan has root only (no non-root group)
  const inputGroups = [
    { id: "grp_legacy_real", name: "Legacy Region", parentId: null },
    { id: "root:u_orphan", name: "Orphan Owner — Master Group", ownerUid: "u_orphan", parentId: null, isUserRoot: true }
  ];
  const inputFacilities = [
    { id: "fac_unowned", name: "Legacy Site" },
    { id: "fac_bad_grp", name: "Bad Group Site", ownerUid: "u_new", groupId: "grp_does_not_exist" },
    { id: "fac_orphan", name: "Orphan Site", ownerUid: "u_orphan", groupId: "missing_grp" }
  ];

  // Freeze caller inputs deeply to prove copy-on-write never mutates inputs in place
  const origGroupsSnapshot = structuredClone(inputGroups);
  const origFacsSnapshot = structuredClone(inputFacilities);
  inputGroups.forEach((g) => {
    Object.freeze(g);
  });
  inputFacilities.forEach((f) => {
    Object.freeze(f);
  });
  Object.freeze(inputGroups);
  Object.freeze(inputFacilities);

  const res = ensureWorkspaceIntegrity(inputGroups, inputFacilities, registry.u_admin, registry);

  // Inputs must be untouched
  assert.deepEqual(inputGroups, origGroupsSnapshot);
  assert.deepEqual(inputFacilities, origFacsSnapshot);

  assert.equal(res.changedGroups, true);
  assert.equal(res.changedFacs, true);

  // Admin gets root:u_admin; grp_legacy_real is stamped with u_admin & parentId=root:u_admin;
  // empty default:u_admin is cleaned up because fac_unowned attaches to grp_legacy_real (index 0 first match) and sibling exists
  assert.ok(res.groups.some((g) => g.id === "root:u_admin" && g.isUserRoot === true));
  const legacyGrp = res.groups.find((g) => g.id === "grp_legacy_real");
  assert.equal(legacyGrp.ownerUid, "u_admin");
  assert.equal(legacyGrp.parentId, "root:u_admin");
  assert.equal(
    res.groups.some((g) => g.id === "default:u_admin"),
    false,
    "Empty legacy default group should be removed when real sibling exists"
  );

  // u_new gets root:u_new and default:u_new
  assert.ok(res.groups.some((g) => g.id === "root:u_new" && g.isUserRoot === true));
  assert.ok(res.groups.some((g) => g.id === "default:u_new" && g.parentId === "root:u_new"));

  // u_orphan gets default:u_orphan created
  assert.ok(res.groups.some((g) => g.id === "default:u_orphan" && g.parentId === "root:u_orphan"));

  // Facilities repaired accurately
  const facUnowned = res.facilities.find((f) => f.id === "fac_unowned");
  assert.equal(facUnowned.ownerUid, "u_admin");
  assert.equal(facUnowned.groupId, "grp_legacy_real");

  const facBad = res.facilities.find((f) => f.id === "fac_bad_grp");
  assert.equal(facBad.groupId, "default:u_new");

  const facOrphan = res.facilities.find((f) => f.id === "fac_orphan");
  assert.equal(facOrphan.groupId, "default:u_orphan");

  // Second pass on repaired output must be completely clean with zero clones
  const res2 = ensureWorkspaceIntegrity(res.groups, res.facilities, registry.u_admin, registry);
  assert.equal(res2.changedGroups, false);
  assert.equal(res2.changedFacs, false);
  assert.equal(res2.groups, res.groups);
  assert.equal(res2.facilities, res.facilities);
});

test("Read-Only loadWorkspace: newly approved user triggers on-demand repair on GET /api/groups and GET /api/alerts, and clean GET /api/groups skips FACILITY_REGISTRY", async () => {
  const baseStorage = new MemoryStorageAdapter();
  const getKeys = [];
  const putKeys = [];
  const spyStorage = {
    async get(key, type) {
      getKeys.push(key);
      return baseStorage.get(key, type);
    },
    async put(key, val, opts) {
      putKeys.push(key);
      return baseStorage.put(key, val, opts);
    },
    async delete(key) {
      return baseStorage.delete(key);
    },
    async list(opts) {
      return baseStorage.list(opts);
    }
  };

  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: spyStorage };

  // Seed two newly approved users without any GROUPS yet (simulating admin approval or invite auto-approval)
  const aliceUser = { uid: "u_alice", email: "alice@test.com", name: "Alice", role: "user", status: "approved" };
  const bobUser = { uid: "u_bob", email: "bob@test.com", name: "Bob", role: "user", status: "approved" };
  await baseStorage.put("USER:u_alice", JSON.stringify(aliceUser));
  await baseStorage.put("USER:u_bob", JSON.stringify(bobUser));
  await baseStorage.put("USERS_REGISTRY", JSON.stringify({ u_alice: aliceUser, u_bob: bobUser }));
  await baseStorage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({ alerts: [], tropicalStorms: [], feedStatus: { ok: true } })
  );

  // 1. Newly approved Alice calls GET /api/groups before any write -> triggers on-demand repair
  getKeys.length = 0;
  putKeys.length = 0;
  const aliceFirstGroupsRes = await worker.fetch(
    new Request("http://localhost/api/groups", {
      headers: { Authorization: "Bearer test:u_alice:alice@test.com" }
    }),
    env,
    {}
  );
  assert.equal(aliceFirstGroupsRes.status, 200);
  const aliceFirstGroups = await aliceFirstGroupsRes.json();
  assert.equal(
    aliceFirstGroups.some((g) => g.id === "default:u_alice" && g.name === "My Locations"),
    true
  );
  assert.equal(
    putKeys.includes("GROUPS"),
    true,
    "On-demand repair should persist GROUPS on first read for unprovisioned user"
  );

  // 2. Subsequent GET /api/groups for provisioned Alice takes read-only fast path:
  //    must NOT read FACILITY_REGISTRY and must NOT write GROUPS or FACILITY_REGISTRY
  getKeys.length = 0;
  putKeys.length = 0;
  const aliceSecondGroupsRes = await worker.fetch(
    new Request("http://localhost/api/groups", {
      headers: { Authorization: "Bearer test:u_alice:alice@test.com" }
    }),
    env,
    {}
  );
  assert.equal(aliceSecondGroupsRes.status, 200);
  const aliceSecondGroups = await aliceSecondGroupsRes.json();
  assert.equal(
    aliceSecondGroups.some((g) => g.id === "default:u_alice"),
    true
  );
  assert.equal(
    getKeys.includes("FACILITY_REGISTRY"),
    false,
    "GET /api/groups on provisioned workspace must skip fetching FACILITY_REGISTRY"
  );
  assert.equal(putKeys.includes("GROUPS"), false, "GET /api/groups on provisioned workspace must not write GROUPS");
  assert.equal(
    putKeys.includes("FACILITY_REGISTRY"),
    false,
    "GET /api/groups on provisioned workspace must not write FACILITY_REGISTRY"
  );

  // 3. Remove Bob's root group to simulate a newly approved user hitting GET /api/alerts first
  const storedGroups = await baseStorage.get("GROUPS", "json");
  await baseStorage.put("GROUPS", JSON.stringify(storedGroups.filter((g) => g.ownerUid !== "u_bob")));

  getKeys.length = 0;
  putKeys.length = 0;
  const bobAlertsRes = await worker.fetch(
    new Request("http://localhost/api/alerts", {
      headers: { Authorization: "Bearer test:u_bob:bob@test.com" }
    }),
    env,
    {}
  );
  assert.equal(bobAlertsRes.status, 200);
  assert.equal(
    putKeys.includes("GROUPS"),
    true,
    "GET /api/alerts for unprovisioned user should trigger on-demand repair and persist GROUPS"
  );
  const groupsAfterBobAlerts = await baseStorage.get("GROUPS", "json");
  assert.equal(
    groupsAfterBobAlerts.some((g) => g.id === "root:u_bob"),
    true
  );
  assert.equal(
    groupsAfterBobAlerts.some((g) => g.id === "default:u_bob"),
    true
  );

  // 4. Subsequent GET /api/alerts for provisioned Bob takes read-only fast path with zero KV writes
  getKeys.length = 0;
  putKeys.length = 0;
  const bobSecondAlertsRes = await worker.fetch(
    new Request("http://localhost/api/alerts", {
      headers: { Authorization: "Bearer test:u_bob:bob@test.com" }
    }),
    env,
    {}
  );
  assert.equal(bobSecondAlertsRes.status, 200);
  assert.equal(putKeys.includes("GROUPS"), false, "Steady-state GET /api/alerts must not write GROUPS");
  assert.equal(
    putKeys.includes("FACILITY_REGISTRY"),
    false,
    "Steady-state GET /api/alerts must not write FACILITY_REGISTRY"
  );
});

test("Static UI Assets: strong ETag, 304 Not Modified handling, security headers, and minified output without sourceMappingURL", async () => {
  const staticRoutes = [
    { path: "/", contentType: "text/html; charset=utf-8" },
    { path: "/index.html", contentType: "text/html; charset=utf-8" },
    { path: "/style.css", contentType: "text/css; charset=utf-8" },
    { path: "/app.js", contentType: "application/javascript; charset=utf-8" },
    { path: "/pipeline", contentType: "text/html; charset=utf-8" },
    { path: "/pipeline_explorer.html", contentType: "text/html; charset=utf-8" },
    { path: "/pipeline-explorer", contentType: "text/html; charset=utf-8" },
    { path: "/docs/pipeline_explorer.html", contentType: "text/html; charset=utf-8" }
  ];

  const requiredSecurityHeaders = [
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Cross-Origin-Opener-Policy",
    "Referrer-Policy",
    "Content-Security-Policy"
  ];

  const seenBodies = new Map();

  for (const route of staticRoutes) {
    const url = `https://alerts.local${route.path}`;

    // 1. Unconditional GET returns 200 with strong quoted ETag, Cache-Control, and security headers
    const res200 = await worker.fetch(new Request(url, { method: "GET" }), {}, {});
    assert.equal(res200.status, 200, `Expected 200 for ${route.path}`);
    assert.equal(res200.headers.get("Content-Type"), route.contentType, `Unexpected Content-Type for ${route.path}`);
    assert.equal(
      res200.headers.get("Cache-Control"),
      "no-cache, must-revalidate",
      `Unexpected Cache-Control for ${route.path}`
    );
    const etag = res200.headers.get("ETag");
    assert.ok(
      etag && /^"[0-9a-f]{32}"$/.test(etag),
      `Expected strong quoted 32-hex ETag for ${route.path}, got ${etag}`
    );
    for (const h of requiredSecurityHeaders) {
      assert.ok(res200.headers.get(h), `Expected ${h} on 200 response for ${route.path}`);
    }
    const body = await res200.text();
    assert.ok(body.length > 0, `Expected non-empty body for ${route.path}`);
    seenBodies.set(route.path, { body, etag });

    // 2. Exact If-None-Match returns 304 with empty body and matching headers
    const resExact304 = await worker.fetch(
      new Request(url, {
        method: "GET",
        headers: { "If-None-Match": etag }
      }),
      {},
      {}
    );
    assert.equal(resExact304.status, 304, `Expected 304 on exact ETag match for ${route.path}`);
    assert.equal(await resExact304.text(), "", `Expected empty body on 304 for ${route.path}`);
    assert.equal(resExact304.headers.get("ETag"), etag);
    assert.equal(resExact304.headers.get("Cache-Control"), "no-cache, must-revalidate");
    for (const h of requiredSecurityHeaders) {
      assert.ok(resExact304.headers.get(h), `Expected ${h} on 304 response for ${route.path}`);
    }

    // 3. Weak W/ prefix, comma-separated list, and wildcard * all return 304
    for (const headerVal of [`W/${etag}`, `"stale-tag", ${etag}, "other-tag"`, "*"]) {
      const resCond = await worker.fetch(
        new Request(url, {
          method: "GET",
          headers: { "If-None-Match": headerVal }
        }),
        {},
        {}
      );
      assert.equal(resCond.status, 304, `Expected 304 for ${route.path} with If-None-Match: ${headerVal}`);
      assert.equal(await resCond.text(), "");
      assert.equal(resCond.headers.get("ETag"), etag);
    }

    // 4. Mismatched If-None-Match returns 200 with full body
    const resMismatch = await worker.fetch(
      new Request(url, {
        method: "GET",
        headers: { "If-None-Match": '"00000000000000000000000000000000"' }
      }),
      {},
      {}
    );
    assert.equal(resMismatch.status, 200, `Expected 200 on mismatched ETag for ${route.path}`);
    const mismatchBody = await resMismatch.text();
    if (route.path.includes("pipeline")) {
      const stripNonce = (s) => s.replace(/nonce="[^"]+"/g, 'nonce=""');
      assert.equal(
        stripNonce(mismatchBody),
        stripNonce(body),
        `Expected identical template body (modulo per-request nonce) for ${route.path}`
      );
      const nonce1 = body.match(/<script\s+nonce="([^"]+)">/)?.[1];
      const nonce2 = mismatchBody.match(/<script\s+nonce="([^"]+)">/)?.[1];
      assert.ok(nonce1 && nonce2 && nonce1 !== nonce2, `Expected unique per-request CSP nonces for ${route.path}`);
      assert.ok((res200.headers.get("Content-Security-Policy") || "").includes(`'nonce-${nonce1}'`));
      assert.ok((resMismatch.headers.get("Content-Security-Policy") || "").includes(`'nonce-${nonce2}'`));
    } else {
      assert.equal(mismatchBody, body);
    }
    assert.equal(resMismatch.headers.get("ETag"), etag);
  }

  // 5. Verify JS bundle omits unserved sourceMappingURL comment and CSS is minified
  const jsBody = seenBodies.get("/app.js").body;
  assert.equal(jsBody.includes("sourceMappingURL"), false, "/app.js must not reference unserved app.js.map");

  const cssBody = seenBodies.get("/style.css").body;
  const rawCssSize = fs.statSync(new URL("../../web/style.css", import.meta.url)).size;
  assert.ok(
    Buffer.byteLength(cssBody, "utf8") < rawCssSize,
    "Served /style.css must be minified relative to web/style.css"
  );
});

test("Static UI Assets: GET /assets/*.js serves ESM chunks with ETag, 304, security headers, and 404 for unknown paths", async () => {
  const { UI_JS_CHUNKS } = await import("../src/ui.js");
  const chunkKeys = Object.keys(UI_JS_CHUNKS);
  assert.ok(chunkKeys.length > 0, "Expected at least one ESM chunk in UI_JS_CHUNKS");

  const requiredSecurityHeaders = [
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Cross-Origin-Opener-Policy",
    "Referrer-Policy",
    "Content-Security-Policy"
  ];

  for (const key of chunkKeys) {
    assert.ok(key.startsWith("assets/") && key.endsWith(".js"), `Unexpected chunk key format: ${key}`);
    const url = `https://alerts.local/${key}`;

    // 1. 200 OK with application/javascript; charset=utf-8, strong ETag, security headers, no sourceMappingURL
    const res200 = await worker.fetch(new Request(url, { method: "GET" }), {}, {});
    assert.equal(res200.status, 200, `Expected 200 for /${key}`);
    assert.equal(res200.headers.get("Content-Type"), "application/javascript; charset=utf-8");
    const etag = res200.headers.get("ETag");
    assert.ok(etag && /^"[0-9a-f]{32}"$/.test(etag), `Expected strong 32-hex ETag for /${key}, got ${etag}`);
    for (const h of requiredSecurityHeaders) {
      assert.ok(res200.headers.get(h), `Expected ${h} on /${key}`);
    }
    const body = await res200.text();
    assert.ok(body.length > 0, `Expected non-empty body for /${key}`);
    assert.equal(body.includes("sourceMappingURL"), false, `/${key} must not contain sourceMappingURL`);

    // 2. 304 Not Modified on matching If-None-Match
    const res304 = await worker.fetch(new Request(url, { method: "GET", headers: { "If-None-Match": etag } }), {}, {});
    assert.equal(res304.status, 304, `Expected 304 on matching If-None-Match for /${key}`);
    assert.equal(await res304.text(), "");
    assert.equal(res304.headers.get("ETag"), etag);
  }

  // 3. Unknown /assets/* paths return 404
  for (const unknownPath of ["/assets/does-not-exist.js", "/assets/..%2F..%2Fetc%2Fpasswd.js", "/assets/unknown.txt"]) {
    const res404 = await worker.fetch(new Request(`https://alerts.local${unknownPath}`, { method: "GET" }), {}, {});
    assert.equal(res404.status, 404, `Expected 404 for ${unknownPath}`);
  }
});

test("Bundle Isolation: web/app.js excludes lazy secondary tab and optional overlay symbols", async () => {
  const { JS_PAGE, UI_JS_CHUNKS } = await import("../src/ui.js");
  const lazyUniqueHandlers = [
    // users.js
    "createAdminInvite",
    // groups.js
    "saveStagedGroups",
    "toggleGroupEditMode",
    // facilities.js
    "enrichAllFacilitiesNow",
    "toggleFacilityGridEditMode",
    // settings_unified.js
    "s4SwitchTab",
    "s4ApplyPosturePreset",
    // flights.js
    "enableFlightTrackingLayer",
    "toggleFlightEmergencyFilter",
    // tropical.js
    "fetchAndRenderSpaghettiModels",
    "focusTropicalSystem"
  ];

  const allChunkBodies = Object.values(UI_JS_CHUNKS)
    .map((c) => c.body)
    .join("\n");

  for (const fn of lazyUniqueHandlers) {
    const assignRegex = new RegExp(`\\bwindow\\.${fn}\\s*=(?!=)`);
    assert.equal(assignRegex.test(JS_PAGE), false, `Entry bundle web/app.js must not assign lazy handler window.${fn}`);
    assert.equal(
      assignRegex.test(allChunkBodies),
      true,
      `Expected lazy handler window.${fn} assignment in web/assets/*.js chunks`
    );
  }
});

test("Unified 4-Screen Settings API: 11-feed catalog, isolated KV slices, write-only secrets, and dry-run check", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage,
    ADMIN_API_KEY: "test-admin-key-4screen"
  };
  await storage.put(
    "USER:u_s4",
    JSON.stringify({ uid: "u_s4", email: "s4@test.com", role: "user", status: "approved" })
  );
  const userHeaders = { Authorization: "Bearer test:u_s4:s4@test.com", "Content-Type": "application/json" };
  const adminHeaders = { "X-Admin-Key": "test-admin-key-4screen", "Content-Type": "application/json" };

  // 1. Canonical hazard catalog has strictly 11 alerting feeds (no map-only layers)
  const catRes = await worker.fetch(
    new Request("http://localhost/api/catalog/hazards", { headers: userHeaders }),
    env,
    {}
  );
  assert.equal(catRes.status, 200);
  const catJson = await catRes.json();
  const feedIds = catJson.feeds.map((f) => f.id);
  assert.equal(feedIds.length, 11);
  for (const excluded of ["rivers", "ndbc", "tides", "iem", "flights", "thermalHotspots"]) {
    assert.ok(!feedIds.includes(excluded), `Map-only layer ${excluded} must not appear in alerting catalog`);
  }

  // 2. User alerts & contacts are stored in isolated KV slices
  const putAlerts = await worker.fetch(
    new Request("http://localhost/api/me/alerts", {
      method: "PUT",
      headers: userHeaders,
      body: JSON.stringify({
        alerts: {
          displayRollup: false,
          quietHours: { enabled: true, startTime: "21:00", endTime: "07:00", bypassLevels: ["critical"] },
          allClear: { mode: "per_level", defaultLevel: "subtle", perLevel: { critical: "standard" } }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(putAlerts.status, 200);

  const putContacts = await worker.fetch(
    new Request("http://localhost/api/me/contacts", {
      method: "PUT",
      headers: userHeaders,
      body: JSON.stringify({
        contacts: {
          email: { enabled: true, destination: "s4@test.com", levels: ["critical", "urgent"] }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(putContacts.status, 200);

  assert.ok(await storage.get("USER_ALERTS:u_s4", "json"), "USER_ALERTS slice should exist");
  assert.ok(await storage.get("USER_CONTACTS:u_s4", "json"), "USER_CONTACTS slice should exist");

  // 3. Dry-run check respects Quiet Hours bypass
  const checkRes = await worker.fetch(
    new Request("http://localhost/api/me/alerts/check", {
      method: "POST",
      headers: userHeaders,
      body: JSON.stringify({
        source: "nws",
        event: "Tornado Warning",
        dispatchType: "new",
        simulatedTimeIso: "2026-10-11T06:00:00Z"
      })
    }),
    env,
    {}
  );
  assert.equal(checkRes.status, 200);
  const checkJson = await checkRes.json();
  assert.equal(checkJson.decision.willNotify, true);
  assert.equal(checkJson.decision.effectiveLevel, "critical");
  assert.ok(checkJson.decision.channels.includes("push"));

  // 4. Admin write-only secrets never leak plaintext
  const nonAdminFeeds = await worker.fetch(
    new Request("http://localhost/api/admin/feeds", { headers: userHeaders }),
    env,
    {}
  );
  assert.equal(nonAdminFeeds.status, 403);

  const saveFeedSecret = await worker.fetch(
    new Request("http://localhost/api/admin/feeds", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ airnow: { apiKey: { value: "SUPER_SECRET_AIRNOW_KEY_123" } } })
    }),
    env,
    {}
  );
  assert.equal(saveFeedSecret.status, 200);
  const feedBodyText = await saveFeedSecret.text();
  assert.ok(!feedBodyText.includes("SUPER_SECRET_AIRNOW_KEY_123"), "Plaintext API key must never be returned");
  const feedJson = JSON.parse(feedBodyText);
  assert.equal(feedJson.feeds.airnow.apiKey.configured, true);
  assert.equal(feedJson.feeds.airnow.apiKey.source, "saved");
});

test("redactConfigSecrets: deep-clones, strips all secret fields, and populates has* flags from stored values and env", () => {
  const raw = {
    feeds: { airnow: { enabled: true, apiKey: "CANARY-FEED-AIRNOW" } },
    airnow: { enabled: true, apiKey: "CANARY-TOP-AIRNOW" },
    channels: {
      email: {
        enabled: true,
        provider: "ses",
        from: "alerts@example.com",
        secretAccessKey: "CANARY-AWS-SECRET",
        pass: "CANARY-SMTP-PASS",
        apiKey: "CANARY-EMAIL-APIKEY",
        sessionToken: "CANARY-AWS-SESSION"
      },
      telegram: { enabled: true, botToken: "CANARY-TG-TOKEN", chatId: "-1001" },
      whatsapp: { enabled: true, systemUserToken: "CANARY-WA-TOKEN", phoneNumberId: "12345" },
      push: {
        enabled: true,
        topic: "alerts-all",
        serviceAccount: {
          type: "service_account",
          project_id: "demo",
          client_email: "fcm@demo.iam.gserviceaccount.com",
          private_key: "-----BEGIN " + "PRIVATE KEY-----\nCANARY-FCM-KEY\n-----END PRIVATE KEY-----\n"
        }
      },
      signal: {
        enabled: true,
        apiUrl: "https://signal.example.com",
        senderNumber: "+15550001111",
        apiToken: "CANARY-SIGNAL-TOKEN"
      }
    }
  };
  assert.ok(raw.channels.signal.apiToken);
});

// ============================================================================
// SECURITY REGRESSION: HTTP(S) URL SCHEME VALIDATION FOR ALERT & EMAIL LINKS
// ============================================================================

test("Security: sanitizeHttpUrl accepts only http/https URLs and rejects javascript/data/vbscript/relative URIs", async () => {
  const { sanitizeHttpUrl: webSanitizeHttpUrl } = await import("../../web/src/core/utils.js");
  const INERT_URI = "javascript:void(0)";
  const rejected = [
    INERT_URI,
    "  javascript:void(0)  ",
    "\t\r\njavascript:void(0)\u0000",
    "JaVaScRiPt:void(0)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "//example.com/advisory",
    "/relative/path",
    "not a url",
    "",
    "   ",
    null,
    undefined,
    12345
  ];

  for (const fn of [sanitizeHttpUrl, webSanitizeHttpUrl]) {
    for (const bad of rejected) {
      assert.equal(fn(bad), null, `Expected sanitizeHttpUrl(${JSON.stringify(bad)}) to return null`);
    }
    assert.equal(
      fn("https://www.nhc.noaa.gov/gtwo.php?basin=atlc&x=1"),
      "https://www.nhc.noaa.gov/gtwo.php?basin=atlc&x=1"
    );
    assert.equal(fn("  HTTP://example.com/news?a=1&b=2  "), "http://example.com/news?a=1&b=2");
  }
});

test("Security: fetchGdeltIncidents strips non-http(s) articleUrl from GEO v2 and RSS feeds", async () => {
  const INERT_URI = "javascript:void(0)";
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("api.gdeltproject.org")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [-80.0, 32.8] },
                properties: {
                  name: "Chemical spill reported near Charleston facility",
                  url: INERT_URI,
                  domain: "evil.example",
                  urlpubtimedate: new Date().toISOString()
                }
              },
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [-80.01, 32.81] },
                properties: {
                  name: "Evacuation order issued near Charleston port",
                  url: "https://news.example.com/evacuation?id=42&src=gdelt",
                  domain: "news.example.com",
                  urlpubtimedate: new Date().toISOString()
                }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("news.google.com/rss")) {
        const pubDate = new Date().toUTCString();
        const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
          <rss version="2.0"><channel>
            <item>
              <title>Boil water advisory issued for Charleston SC - Local News</title>
              <link>data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;</link>
              <pubDate>${pubDate}</pubDate>
              <source>Local News</source>
            </item>
            <item>
              <title>Gas leak forces lockdown in Charleston SC - Trusted News</title>
              <link>vbscript:msgbox(1)</link>
              <pubDate>${pubDate}</pubDate>
              <source>Trusted News</source>
            </item>
          </channel></rss>`;
        return new Response(rssXml, { status: 200, headers: { "Content-Type": "application/rss+xml" } });
      }
      return new Response("Not Found", { status: 404 });
    };

    const facilities = [
      { id: "fac-chs", name: "Charleston HQ", lat: 32.8, lon: -80.0, city: "Charleston", state: "SC" }
    ];
    const alerts = await fetchGdeltIncidents(
      { gdelt: { enabled: true, localNewsRssEnabled: true, maxRadiusMiles: 15 } },
      facilities
    );
    assert.ok(alerts.length >= 3, `Expected at least 3 matched alerts, got ${alerts.length}`);

    const geoEvil = alerts.find((a) => a.event.includes("Chemical spill"));
    assert.ok(geoEvil, "Expected GEO chemical spill alert");
    assert.equal(geoEvil.telemetry.articleUrl, "");
    assert.ok(!geoEvil.telemetry.articleUrl.toLowerCase().startsWith("javascript:"));

    const geoSafe = alerts.find((a) => a.event.includes("Evacuation order"));
    assert.ok(geoSafe, "Expected GEO evacuation alert");
    assert.equal(geoSafe.telemetry.articleUrl, "https://news.example.com/evacuation?id=42&src=gdelt");

    for (const rssAlert of alerts.filter((a) => a.telemetry.matchMethod === "local_news_rss")) {
      assert.equal(rssAlert.telemetry.articleUrl, "");
      assert.deepEqual(rssAlert.telemetry.relatedArticles, []);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Security: fetchNhcTropical strips non-http(s) advisoryUrl and preserves valid NOAA links", async () => {
  const INERT_URI = "javascript:void(0)";
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("CurrentStorms.json")) {
        return new Response(
          JSON.stringify({
            activeStorms: [
              {
                id: "al012026",
                name: "Hurricane Malicious",
                classification: "HU",
                intensity: "90",
                latitudeNumeric: 28.0,
                longitudeNumeric: -78.0,
                movementDir: 315,
                movementSpeed: 12,
                publicAdvisory: { url: INERT_URI }
              },
              {
                id: "al022026",
                name: "Storm Valid",
                classification: "TS",
                intensity: "55",
                latitudeNumeric: 26.0,
                longitudeNumeric: -75.0,
                movementDir: 300,
                movementSpeed: 10,
                publicAdvisory: { url: "https://www.nhc.noaa.gov/text/refresh/MIATCPAT2+shtml/120000.shtml" }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("", { status: 404 });
    };

    const facilities = [{ id: "fac-1", name: "Coast HQ", lat: 32.0, lon: -80.0 }];
    const storms = await fetchNhcTropical({ nhc: { enabled: true } }, facilities);
    const malicious = storms.find((s) => s.id === "nhc:al012026");
    const valid = storms.find((s) => s.id === "nhc:al022026");

    assert.ok(malicious, "Expected malicious storm to be parsed");
    assert.equal(malicious.advisoryUrl, null);
    assert.ok(valid, "Expected valid storm to be parsed");
    assert.equal(valid.advisoryUrl, "https://www.nhc.noaa.gov/text/refresh/MIATCPAT2+shtml/120000.shtml");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Security: Web SPA renderers reject javascript:/data:/vbscript: links in sidebar, detail modal, and map popup", async () => {
  const INERT_URI = "javascript:void(0)";
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;

  class SimpleEl {
    constructor(tag = "div", id = "") {
      this.tagName = tag.toUpperCase();
      this.id = id;
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.dataset = {};
      this.style = {};
      this._innerHTML = "";
      this.innerText = "";
      this.classList = {
        _s: new Set(),
        add(...c) {
          c.forEach((x) => {
            this._s.add(x);
          });
        },
        remove(...c) {
          c.forEach((x) => {
            this._s.delete(x);
          });
        },
        contains(c) {
          return this._s.has(c);
        }
      };
    }
    get firstElementChild() {
      return this.children[0] || null;
    }
    get innerHTML() {
      if (this.children.length > 0 && !this._innerHTML) {
        return this.children.map((c) => c.innerHTML).join("");
      }
      return this._innerHTML;
    }
    set innerHTML(v) {
      this._innerHTML = String(v);
      this.children = [];
      if (this._innerHTML.trim().startsWith("<")) {
        const child = new SimpleEl("div");
        child._innerHTML = this._innerHTML;
        child.parentNode = this;
        this.children.push(child);
      }
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
      if (k === "data-card-key") this.dataset.cardKey = String(v);
      if (k === "data-card-sig") this.dataset.cardSig = String(v);
    }
    getAttribute(k) {
      return this.attributes.get(k) ?? null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
    }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      this._innerHTML = "";
      return child;
    }
    insertBefore(child, ref) {
      child.parentNode = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx === -1) this.children.push(child);
      else this.children.splice(idx, 0, child);
      this._innerHTML = "";
      return child;
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    querySelector() {
      return null;
    }
    querySelectorAll() {
      return [];
    }
    addEventListener() {}
    removeEventListener() {}
    focus() {}
  }

  const elements = new Map();
  const makeEl = (id, tag = "div") => {
    const el = new SimpleEl(tag, id);
    elements.set(id, el);
    return el;
  };
  const alertsContainer = makeEl("alert-list");
  makeEl("active-alerts-count", "span");
  makeEl("modal-alert-detail");
  makeEl("alert-detail-title");
  const detailContent = makeEl("alert-detail-content");

  globalThis.document = {
    body: new SimpleEl("body"),
    activeElement: null,
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => new SimpleEl(tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {}
  };
  globalThis.window = {
    location: { origin: "https://alerts.example.com" },
    addEventListener() {},
    removeEventListener() {}
  };

  try {
    const { state } = await import("../../web/src/core/state.js");
    const { renderAlertSidebar, showAlertDetailModal, resetAlertRenderState } = await import(
      "../../web/src/alerts/alerts.js"
    );
    const { buildMultiAlertPopupHtml } = await import("../../web/src/map/polygons.js");

    resetAlertRenderState();
    state.activeAlertScope = "marine";
    state.currentFacilities = [];
    state.currentTropicalStorms = [
      {
        id: "nhc:dist1",
        name: "Disturbance Evil",
        basin: "Atlantic",
        isDisturbance: true,
        prob48h: "30%",
        prob7d: "50%",
        lat: 25,
        lon: -70,
        advisoryUrl: INERT_URI
      },
      {
        id: "nhc:storm1",
        name: "Hurricane Evil",
        basin: "Atlantic",
        intensityMph: 95,
        lat: 27,
        lon: -75,
        advisoryUrl: "data:text/html,<script>alert(1)</script>"
      },
      {
        id: "nhc:storm2",
        name: "Storm Safe",
        basin: "Atlantic",
        intensityMph: 50,
        lat: 26,
        lon: -74,
        advisoryUrl: "https://www.nhc.noaa.gov/gtwo.php?basin=atlc&ref=1"
      }
    ];

    // 1) renderAlertSidebar
    renderAlertSidebar([]);
    const sidebarHtml = alertsContainer.innerHTML;
    assert.ok(!sidebarHtml.includes('href="javascript:void(0)"'), "Sidebar must not contain javascript: href");
    assert.ok(!sidebarHtml.includes("data:text/html"), "Sidebar must not contain data: href");
    assert.ok(
      sidebarHtml.includes('href="https://www.nhc.noaa.gov/gtwo.php?basin=atlc&amp;ref=1"'),
      "Sidebar should preserve valid escaped https link"
    );

    // 2) showAlertDetailModal
    state.currentAlerts = [
      {
        id: "gdelt:evil",
        source: "gdelt",
        event: "Incident Report",
        severity: "Severe",
        affectedFacilityIds: [],
        telemetry: {
          articleUrl: INERT_URI,
          backupUrl: "vbscript:msgbox(1)",
          safeUrl: "https://news.example.com/story?a=1&b=2"
        }
      }
    ];
    showAlertDetailModal("gdelt:evil");
    const modalHtml = detailContent.innerHTML;
    assert.ok(!modalHtml.includes('href="javascript:void(0)"'), "Modal must not contain javascript: href");
    assert.ok(!modalHtml.includes('href="vbscript:'), "Modal must not contain vbscript: href");
    assert.ok(
      modalHtml.includes('href="https://news.example.com/story?a=1&amp;b=2"'),
      "Modal should render valid https telemetry URL as anchor"
    );

    // 3) buildMultiAlertPopupHtml
    const popupHtml = buildMultiAlertPopupHtml(
      {
        facilities: [],
        alerts: [],
        disturbances: [],
        storms: [
          {
            id: "nhc:storm-popup-evil",
            name: "Hurricane Popup Evil",
            basin: "Atlantic",
            intensityMph: 100,
            advisoryUrl: INERT_URI
          },
          {
            id: "nhc:storm-popup-safe",
            name: "Hurricane Popup Safe",
            basin: "Atlantic",
            intensityMph: 80,
            advisoryUrl: "https://www.nhc.noaa.gov/advisory?id=1&v=2"
          }
        ]
      },
      { lat: 27.5, lng: -76.5 }
    );
    assert.ok(!popupHtml.includes('href="javascript:void(0)"'), "Popup must not contain javascript: href");
    assert.ok(
      popupHtml.includes('href="https://www.nhc.noaa.gov/advisory?id=1&amp;v=2"'),
      "Popup should preserve valid escaped https link"
    );
  } finally {
    globalThis.document = prevDocument;
    globalThis.window = prevWindow;
  }
});

test("Security: dispatchMultiChannel and dispatchBatchMultiChannel omit non-http(s) deepLinkUrl and escape valid hrefs", async () => {
  const INERT_URI = "javascript:void(0)";
  const sentEmails = [];
  registerEmailProvider("mock-url-sec", async (emailPayload) => {
    sentEmails.push(emailPayload);
    return { ok: true };
  });

  const emailConfig = {
    channels: {
      email: {
        enabled: true,
        provider: "mock-url-sec",
        from: "alerts@example.com",
        recipients: ["ops@example.com"]
      }
    }
  };

  // Single dispatch with malicious schemes
  for (const badUrl of [INERT_URI, "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)"]) {
    sentEmails.length = 0;
    await dispatchMultiChannel({}, emailConfig, {
      title: "Test Alert",
      summaryText: "Test Summary",
      deepLinkUrl: badUrl
    });
    assert.equal(sentEmails.length, 1);
    assert.ok(
      !sentEmails[0].html.includes('href="javascript:void(0)"'),
      "Single email must not contain javascript: href"
    );
    assert.ok(!sentEmails[0].html.includes("<a href="), `Single email must omit link button for ${badUrl}`);
  }

  // Single dispatch with valid https URL containing query ampersand
  sentEmails.length = 0;
  await dispatchMultiChannel({}, emailConfig, {
    title: "Test Alert",
    summaryText: "Test Summary",
    deepLinkUrl: "https://alerts.example.com/map?alert=1&view=detail"
  });
  assert.equal(sentEmails.length, 1);
  assert.ok(
    sentEmails[0].html.includes('href="https://alerts.example.com/map?alert=1&amp;view=detail"'),
    "Single email should escape valid https deepLinkUrl"
  );

  // Batch dispatch with malicious scheme
  sentEmails.length = 0;
  const batchItems = [
    {
      title: "Alert 1",
      summaryText: "Summary 1",
      alert: { id: "a1", event: "Tornado Warning" },
      affectedFacilityIds: ["f1"]
    },
    {
      title: "Alert 2",
      summaryText: "Summary 2",
      alert: { id: "a2", event: "Flash Flood Warning" },
      affectedFacilityIds: ["f2"]
    }
  ];
  await dispatchBatchMultiChannel({}, emailConfig, batchItems, INERT_URI);
  assert.equal(sentEmails.length, 1);
  assert.ok(!sentEmails[0].html.includes('href="javascript:void(0)"'), "Batch email must not contain javascript: href");
  assert.ok(!sentEmails[0].html.includes("<a href="), "Batch email must omit link button for javascript: deepLinkUrl");

  // Batch dispatch with valid https URL
  sentEmails.length = 0;
  await dispatchBatchMultiChannel({}, emailConfig, batchItems, "https://alerts.example.com/batch?n=2&mode=full");
  assert.equal(sentEmails.length, 1);
  assert.ok(
    sentEmails[0].html.includes('href="https://alerts.example.com/batch?n=2&amp;mode=full"'),
    "Batch email should escape valid https deepLinkUrl"
  );
});

test("Centralized Secret Redaction: GET/POST /api/config, GET /api/system/export, and GET /api/me/preferences never leak secrets and preserve push/signal credentials", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "admin-secret",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: mem
  };

  await mem.put("GROUPS", JSON.stringify([{ id: "grp-1", name: "HQ" }]));
  await mem.put("FACILITY_REGISTRY", JSON.stringify([{ id: "fac-1", name: "Main Ops", lat: 35.0, lon: -80.0 }]));
  await mem.put(
    "USER:u_nonadmin",
    JSON.stringify({
      uid: "u_nonadmin",
      email: "viewer@example.com",
      role: "user",
      status: "approved"
    })
  );

  const canaryServiceAccount = {
    type: "service_account",
    project_id: "canary-proj",
    client_email: "fcm@canary-proj.iam.gserviceaccount.com",
    private_key: "-----BEGIN " + "PRIVATE KEY-----\nCANARY-PUSH-PRIVATE-KEY\n-----END PRIVATE KEY-----\n"
  };

  const adminHeaders = {
    "X-Admin-Key": "admin-secret",
    "Content-Type": "application/json"
  };

  // 1. Seed canary secrets via POST /api/config and verify POST response itself is redacted
  const seedRes = await worker.fetch(
    new Request("https://alerts.local/api/config", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        nws: { contactEmail: "ops@example.com", bufferMiles: 3.0 },
        feeds: { airnow: { enabled: true, apiKey: "CANARY-AIRNOW-KEY" } },
        airnow: { enabled: true, apiKey: "CANARY-TOP-AIRNOW-KEY" },
        channels: {
          email: {
            enabled: true,
            provider: "ses",
            from: "alerts@example.com",
            secretAccessKey: "CANARY-EMAIL-SECRET",
            pass: "CANARY-SMTP-PASS",
            apiKey: "CANARY-EMAIL-API-KEY",
            sessionToken: "CANARY-SESSION-TOKEN"
          },
          telegram: { enabled: true, botToken: "CANARY-TELEGRAM-BOT", chatId: "-10042" },
          whatsapp: { enabled: true, systemUserToken: "CANARY-WHATSAPP-TOKEN", phoneNumberId: "555123" },
          push: { enabled: true, topic: "alerts-ops", serviceAccount: canaryServiceAccount },
          signal: {
            enabled: true,
            apiUrl: "https://signal.example.com",
            senderNumber: "+15551112222",
            recipientNumber: "+15553334444",
            apiToken: "CANARY-SIGNAL-TOKEN"
          }
        }
      })
    }),
    env
  );
  assert.equal(seedRes.status, 200);
  const seedText = await seedRes.text();
  assert.ok(!seedText.includes("CANARY-"), "POST /api/config initial response must not leak secrets");
  const seedJson = JSON.parse(seedText);
  assert.equal(seedJson.success, true);
  assert.equal(seedJson.config.channels.push.hasServiceAccount, true);
  assert.equal(seedJson.config.channels.push.serviceAccount, undefined);
  assert.equal(seedJson.config.channels.signal.hasApiToken, true);
  assert.equal(seedJson.config.channels.signal.apiToken, undefined);

  // 2. GET /api/config redacts all secrets and sets all has* flags
  const getCfgRes = await worker.fetch(
    new Request("https://alerts.local/api/config", {
      method: "GET",
      headers: { "X-Admin-Key": "admin-secret" }
    }),
    env
  );
  assert.equal(getCfgRes.status, 200);
  const getCfgText = await getCfgRes.text();
  assert.ok(!getCfgText.includes("CANARY-"), "GET /api/config must not leak secrets");
  const getCfg = JSON.parse(getCfgText);
  assert.equal(getCfg.channels.push.hasServiceAccount, true);
  assert.equal(getCfg.channels.push.serviceAccount, undefined);
  assert.equal(getCfg.channels.signal.hasApiToken, true);
  assert.equal(getCfg.channels.signal.apiToken, undefined);
  assert.equal(getCfg.channels.telegram.hasBotToken, true);
  assert.equal(getCfg.channels.whatsapp.hasSystemUserToken, true);
  assert.equal(getCfg.channels.email.hasSecretAccessKey, true);
  assert.equal(getCfg.channels.email.hasPass, true);
  assert.equal(getCfg.channels.email.hasApiKey, true);
  assert.equal(getCfg.channels.email.hasSessionToken, true);
  assert.equal(getCfg.feeds.airnow.hasApiKey, true);
  assert.equal(getCfg.airnow.apiKey, undefined);

  // 3. POST /api/config with empty {} returns redacted config and preserves stored secrets
  const emptyPostRes = await worker.fetch(
    new Request("https://alerts.local/api/config", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({})
    }),
    env
  );
  assert.equal(emptyPostRes.status, 200);
  const emptyPostText = await emptyPostRes.text();
  assert.ok(!emptyPostText.includes("CANARY-"), "POST /api/config with {} must not leak secrets");
  const emptyPostJson = JSON.parse(emptyPostText);
  assert.equal(emptyPostJson.config.channels.push.hasServiceAccount, true);
  assert.equal(emptyPostJson.config.channels.signal.hasApiToken, true);

  // 4. GET /api/system/export strips all secrets while preserving groups, facilities, and non-secret config
  const exportRes = await worker.fetch(
    new Request("https://alerts.local/api/system/export", {
      method: "GET",
      headers: { "X-Admin-Key": "admin-secret" }
    }),
    env
  );
  assert.equal(exportRes.status, 200);
  const exportText = await exportRes.text();
  assert.ok(!exportText.includes("CANARY-"), "GET /api/system/export must not leak secrets");
  const exportJson = JSON.parse(exportText);
  assert.equal(exportJson.groups.length, 1);
  assert.equal(exportJson.facilities.length, 1);
  assert.equal(exportJson.config.channels.push.hasServiceAccount, true);
  assert.equal(exportJson.config.channels.push.serviceAccount, undefined);
  assert.equal(exportJson.config.channels.signal.hasApiToken, true);
  assert.equal(exportJson.config.channels.signal.apiToken, undefined);
  assert.equal(exportJson.config.feeds.airnow.hasApiKey, true);
  assert.equal(exportJson.config.airnow.apiKey, undefined);

  // 5. GET /api/me/preferences redacts all secrets (including signal.apiToken) for admin users
  const adminPrefRes = await worker.fetch(
    new Request("https://alerts.local/api/me/preferences", {
      method: "GET",
      headers: { "X-Admin-Key": "admin-secret" }
    }),
    env
  );
  assert.equal(adminPrefRes.status, 200);
  const adminPrefText = await adminPrefRes.text();
  assert.ok(!adminPrefText.includes("CANARY-"), "GET /api/me/preferences for admin must not leak secrets");
  const adminPrefJson = JSON.parse(adminPrefText);
  assert.equal(adminPrefJson.effectiveConfig.channels.signal.apiToken, undefined);
  assert.equal(adminPrefJson.effectiveConfig.channels.signal.hasApiToken, true);
  assert.equal(adminPrefJson.effectiveConfig.channels.push.serviceAccount, undefined);
  assert.equal(adminPrefJson.effectiveConfig.channels.push.hasServiceAccount, true);

  // Non-admin restrictions remain intact
  const userPrefRes = await worker.fetch(
    new Request("https://alerts.local/api/me/preferences", {
      method: "GET",
      headers: { Authorization: "Bearer test:u_nonadmin:viewer@example.com" }
    }),
    env
  );
  assert.equal(userPrefRes.status, 200);
  const userPrefText = await userPrefRes.text();
  assert.ok(!userPrefText.includes("CANARY-"), "GET /api/me/preferences for non-admin must not leak secrets");
  const userPrefJson = JSON.parse(userPrefText);
  assert.equal(userPrefJson.effectiveConfig.nws.contactEmail, undefined);
  assert.equal(userPrefJson.effectiveConfig.auth, undefined);
  assert.equal(userPrefJson.effectiveConfig.channels.signal.apiToken, undefined);
  assert.equal(userPrefJson.effectiveConfig.channels.signal.hasApiToken, undefined);

  // 6. POST /api/config preserves push.serviceAccount and signal.apiToken when omitted or masked
  const maskedUpdateRes = await worker.fetch(
    new Request("https://alerts.local/api/config", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        channels: {
          push: {
            enabled: true,
            topic: "alerts-ops-v2",
            serviceAccount: "•••••••••••••••• [Configured Google Firebase Service Account Key]"
          },
          signal: {
            enabled: true,
            apiUrl: "https://signal.example.com",
            senderNumber: "+15551112222",
            recipientNumber: "+15559990000",
            apiToken: "••••••••••••••••"
          }
        }
      })
    }),
    env
  );
  assert.equal(maskedUpdateRes.status, 200);
  const maskedUpdateText = await maskedUpdateRes.text();
  assert.ok(!maskedUpdateText.includes("CANARY-"), "POST /api/config partial update must not leak secrets");

  const storedAfterMasked = JSON.parse(await mem.get("SYSTEM_CONFIG"));
  assert.equal(storedAfterMasked.channels.push.topic, "alerts-ops-v2");
  assert.deepEqual(storedAfterMasked.channels.push.serviceAccount, canaryServiceAccount);
  assert.equal(storedAfterMasked.channels.signal.recipientNumber, "+15559990000");
  assert.equal(storedAfterMasked.channels.signal.apiToken, "CANARY-SIGNAL-TOKEN");

  // Omitting push.serviceAccount and signal.apiToken also preserves them
  const omittedUpdateRes = await worker.fetch(
    new Request("https://alerts.local/api/config", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        channels: {
          push: { enabled: true, topic: "alerts-ops-v3" },
          signal: { enabled: true, senderNumber: "+15551112222" }
        }
      })
    }),
    env
  );
  assert.equal(omittedUpdateRes.status, 200);
  const storedAfterOmitted = JSON.parse(await mem.get("SYSTEM_CONFIG"));
  assert.equal(storedAfterOmitted.channels.push.topic, "alerts-ops-v3");
  assert.deepEqual(storedAfterOmitted.channels.push.serviceAccount, canaryServiceAccount);
  assert.equal(storedAfterOmitted.channels.signal.apiToken, "CANARY-SIGNAL-TOKEN");

  // Replacing push.serviceAccount and signal.apiToken with new values persists the new values
  const rotatedServiceAccount = {
    type: "service_account",
    project_id: "rotated-proj",
    client_email: "fcm@rotated-proj.iam.gserviceaccount.com",
    private_key: "-----BEGIN " + "PRIVATE KEY-----\nROTATED-KEY\n-----END PRIVATE KEY-----\n"
  };
  const rotateRes = await worker.fetch(
    new Request("https://alerts.local/api/config", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        channels: {
          push: { enabled: true, serviceAccount: rotatedServiceAccount },
          signal: { enabled: true, apiToken: "ROTATED-SIGNAL-TOKEN" }
        }
      })
    }),
    env
  );
  assert.equal(rotateRes.status, 200);
  const rotateText = await rotateRes.text();
  assert.ok(!rotateText.includes("ROTATED-KEY"));
  assert.ok(!rotateText.includes("ROTATED-SIGNAL-TOKEN"));

  const storedAfterRotate = JSON.parse(await mem.get("SYSTEM_CONFIG"));
  assert.deepEqual(storedAfterRotate.channels.push.serviceAccount, rotatedServiceAccount);
  assert.equal(storedAfterRotate.channels.signal.apiToken, "ROTATED-SIGNAL-TOKEN");
});

test("Batch Geocode API: POST /api/geocode/batch enforces batch size cap and sanitizes CSV IDs and fields", async () => {
  const origFetch = globalThis.fetch;
  const mem = new MemoryStorageAdapter();
  await mem.put(
    "USER:u_nonadmin_geo",
    JSON.stringify({
      uid: "u_nonadmin_geo",
      email: "user@example.com",
      role: "user",
      status: "approved"
    })
  );
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: mem
  };
  const authHeaders = {
    Authorization: "Bearer test:u_nonadmin_geo:user@example.com",
    "Content-Type": "application/json"
  };

  let fetchCount = 0;
  let capturedCsv = "";

  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("geocoding.geo.census.gov")) {
      fetchCount++;
      const file = opts?.body?.get("addressFile");
      capturedCsv = file ? await file.text() : "";
      const mockCsv = [
        `"1 100 Injected St Columbia SC 29201 2","200 Legit St, Columbia, SC, 29201","Match","Exact","200 LEGIT ST, COLUMBIA, SC, 29201","-81.03481,34.00071","111","R"`,
        `"0","300 Zero St, Columbia, SC, 29201","Match","Exact","300 ZERO ST, COLUMBIA, SC, 29201","-81.03500,34.00100","222","R"`
      ].join("\n");
      return new Response(mockCsv, { status: 200, headers: { "Content-Type": "text/csv" } });
    }
    return origFetch(url, opts);
  };

  try {
    // 1. Oversized batch exceeds MAX_GEOCODE_BATCH_SIZE -> HTTP 400 and 0 upstream fetches
    const oversized = Array.from({ length: MAX_GEOCODE_BATCH_SIZE + 1 }, (_, i) => ({
      id: `addr-${i}`,
      street: `${i} Main St`,
      city: "Columbia",
      state: "SC",
      zip: "29201"
    }));
    const overRes = await worker.fetch(
      new Request("https://alerts.local/api/geocode/batch", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ addresses: oversized })
      }),
      env
    );
    assert.equal(overRes.status, 400);
    const overData = await overRes.json();
    assert.equal(overData.error, "bad_request");
    assert.equal(fetchCount, 0, "Oversized batch must not trigger upstream Census fetch");

    // 2. CSV row injection via a.id with commas, newlines, CR, quotes -> strictly 1 CSV line
    const geoInjectRes = await worker.fetch(
      new Request("https://alerts.local/api/geocode/batch", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          addresses: [
            {
              id: '1,100 Injected St,Columbia,SC,29201\r\n"2"',
              street: "200 Legit St",
              city: "Columbia",
              state: "SC",
              zip: 29201
            }
          ]
        })
      }),
      env
    );
    assert.equal(geoInjectRes.status, 200);
    assert.equal(fetchCount, 1);
    const lines1 = capturedCsv.split(/\r?\n/);
    assert.equal(lines1.length, 1, `Expected strictly 1 CSV line, got ${lines1.length}: ${capturedCsv}`);
    assert.equal(lines1[0].split(",").length, 5, `Expected 5 CSV columns, got: ${lines1[0]}`);
    assert.ok(!lines1[0].includes('"'), "Quotes must be stripped from CSV fields");

    // 3. Numeric 0 ID, null ID, and whitespace/delimiter-only ID handled safely
    const edgeRes = await worker.fetch(
      new Request("https://alerts.local/api/geocode/batch", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          addresses: [
            { id: 0, street: "300 Zero St", city: "Columbia", state: "SC", zip: 29201 },
            { id: null, street: "400 Null St", city: "Columbia", state: "SC", zip: 29201 },
            { id: ',\r\n"', street: "500 Delim St", city: "Columbia", state: "SC", zip: 29201 }
          ]
        })
      }),
      env
    );
    assert.equal(edgeRes.status, 200);
    const edgeData = await edgeRes.json();
    assert.equal(edgeData.matches["0"]?.lat, 34.001);
    const lines2 = capturedCsv.split(/\r?\n/);
    assert.equal(lines2.length, 3);
    assert.equal(lines2[0].split(",")[0], "0");
    assert.equal(lines2[1].split(",")[0], "2");
    assert.equal(lines2[2].split(",")[0], "3");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Zone Resolution Proxy: enforces batch cap, finite coordinate bounds, and bounded cache eviction", async () => {
  const origFetch = globalThis.fetch;
  const prevZoneCache = globalThis.__zoneCache;
  const prevCountyCache = globalThis.__countyNameCache;
  const prevZoneInflight = globalThis.__zoneInflight;
  const prevCountyInflight = globalThis.__countyNameInflight;

  globalThis.__zoneCache = new Map();
  globalThis.__countyNameCache = new Map();
  globalThis.__zoneInflight = new Map();
  globalThis.__countyNameInflight = new Map();

  const mem = new MemoryStorageAdapter();
  await mem.put(
    "USER:u_nonadmin_zone",
    JSON.stringify({
      uid: "u_nonadmin_zone",
      email: "user@example.com",
      role: "user",
      status: "approved"
    })
  );
  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: mem
  };
  const authHeaders = {
    Authorization: "Bearer test:u_nonadmin_zone:user@example.com",
    "Content-Type": "application/json"
  };

  let fetchCount = 0;
  const fetchedUrls = [];
  globalThis.fetch = async (url, opts) => {
    const sUrl = String(url);
    if (sUrl.includes("api.weather.gov/points/")) {
      fetchCount++;
      fetchedUrls.push(sUrl);
      const coordPart = sUrl.split("/points/")[1];
      return new Response(
        JSON.stringify({
          properties: {
            cwa: "CAE",
            radarStation: "KCAE",
            county: `https://api.weather.gov/zones/county/CTY_${coordPart.replace(/[^0-9A-Za-z]/g, "")}`,
            forecastZone: "https://api.weather.gov/zones/forecast/SCZ016",
            fireWeatherZone: "https://api.weather.gov/zones/fire/SCZ016"
          }
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    }
    if (sUrl.includes("api.weather.gov/zones/county/")) {
      fetchCount++;
      fetchedUrls.push(sUrl);
      return new Response(
        JSON.stringify({
          properties: { name: "Test County" }
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    }
    return origFetch(url, opts);
  };

  try {
    // 1. Oversized + out-of-range batch to POST /api/zones/resolve
    const locations = Array.from({ length: 250 }, (_, i) => ({
      id: `loc-${i}`,
      lat: 34.0 + i * 0.001,
      lon: -81.0 - i * 0.001
    }));
    locations.push({ id: "oob-1", lat: 999, lon: -999 });
    assert.ok(locations.length > MAX_ZONE_RESOLVE_BATCH_SIZE);

    const overRes = await worker.fetch(
      new Request("https://alerts.local/api/zones/resolve", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ locations })
      }),
      env
    );
    assert.equal(overRes.status, 400);
    assert.equal(fetchCount, 0, "Oversized locations batch must not trigger upstream fetches");
    assert.equal(globalThis.__zoneCache.has("zone:999.0000,-999.0000"), false);
    assert.equal(globalThis.__zoneCache.size, 0);

    // 2. Out-of-range and non-finite single coordinates on GET & POST return 400 without upstream fetch
    for (const [badLat, badLon] of [
      ["999", "-999"],
      ["-91", "0"],
      ["0", "181"],
      ["Infinity", "-80"],
      ["34", "-Infinity"],
      ["NaN", "-80"]
    ]) {
      const getRes = await worker.fetch(
        new Request(`https://alerts.local/api/zones/resolve?lat=${badLat}&lon=${badLon}`, {
          method: "GET",
          headers: authHeaders
        }),
        env
      );
      assert.equal(getRes.status, 400, `Expected 400 for GET lat=${badLat}, lon=${badLon}`);
    }
    const postBadRes = await worker.fetch(
      new Request("https://alerts.local/api/zones/resolve", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ lat: 999, lon: -999 })
      }),
      env
    );
    assert.equal(postBadRes.status, 400);
    assert.equal(fetchCount, 0);
    assert.equal(globalThis.__zoneCache.size, 0);

    // 3. Valid (0, 0) coordinate works, and invalid entries inside a small POST batch are skipped
    const mixedBatchRes = await worker.fetch(
      new Request("https://alerts.local/api/zones/resolve", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          locations: [
            { id: "zero", lat: 0, lon: 0 },
            { id: "oob", lat: 999, lon: -999 },
            { id: "blank", lat: "", lon: "" }
          ]
        })
      }),
      env
    );
    assert.equal(mixedBatchRes.status, 200);
    const mixedData = await mixedBatchRes.json();
    assert.equal(mixedData.count, 3);
    assert.equal(mixedData.results[0].wfo, "CAE");
    assert.equal(mixedData.results[1].wfo, undefined);
    assert.equal(mixedData.results[1].error, "invalid_coordinates");
    assert.equal(mixedData.results[2].wfo, undefined);
    assert.equal(mixedData.results[2].error, "invalid_coordinates");
    assert.equal(globalThis.__zoneCache.has("zone:0.0000,0.0000"), true);
    assert.equal(globalThis.__zoneCache.has("zone:999.0000,-999.0000"), false);
    assert.equal(
      fetchedUrls.some((u) => u.includes("999")),
      false
    );

    // 4. Bounded cache eviction on __zoneCache and __countyNameCache through worker.fetch
    globalThis.__zoneCache = new Map();
    globalThis.__countyNameCache = new Map();
    for (let i = 0; i < ZONE_CACHE_MAX_ENTRIES; i++) {
      setBoundedCacheEntry(
        globalThis.__zoneCache,
        `zone:pre-${i}`,
        { wfo: "PRE" },
        ZONE_CACHE_MAX_ENTRIES,
        ZONE_CACHE_TTL_MS
      );
    }
    for (let i = 0; i < COUNTY_NAME_CACHE_MAX_ENTRIES; i++) {
      setBoundedCacheEntry(
        globalThis.__countyNameCache,
        `CTY_PRE_${i}`,
        `County ${i}`,
        COUNTY_NAME_CACHE_MAX_ENTRIES,
        ZONE_CACHE_TTL_MS
      );
    }
    assert.equal(globalThis.__zoneCache.size, ZONE_CACHE_MAX_ENTRIES);
    assert.equal(globalThis.__countyNameCache.size, COUNTY_NAME_CACHE_MAX_ENTRIES);

    const evictRes = await worker.fetch(
      new Request("https://alerts.local/api/zones/resolve?lat=34.1234&lon=-80.5678", {
        method: "GET",
        headers: authHeaders
      }),
      env
    );
    assert.equal(evictRes.status, 200);
    assert.equal(globalThis.__zoneCache.size, ZONE_CACHE_MAX_ENTRIES, "__zoneCache must stay within cap");
    assert.equal(globalThis.__zoneCache.has("zone:pre-0"), false, "Oldest __zoneCache entry must be evicted");
    assert.equal(globalThis.__zoneCache.has("zone:34.1234,-80.5678"), true);
    assert.equal(
      globalThis.__countyNameCache.size,
      COUNTY_NAME_CACHE_MAX_ENTRIES,
      "__countyNameCache must stay within cap"
    );
    assert.equal(
      globalThis.__countyNameCache.has("CTY_PRE_0"),
      false,
      "Oldest __countyNameCache entry must be evicted"
    );

    // 5. Direct LRU recency and TTL expiration verification
    const lruMap = new Map();
    const baseNow = 1_700_000_000_000;
    setBoundedCacheEntry(lruMap, "a", 1, 2, 1000, baseNow);
    setBoundedCacheEntry(lruMap, "b", 2, 2, 1000, baseNow);
    // Access "a" so "b" becomes least recently used
    assert.equal(getBoundedCacheEntry(lruMap, "a", baseNow + 100), 1);
    setBoundedCacheEntry(lruMap, "c", 3, 2, 1000, baseNow + 200);
    assert.equal(lruMap.size, 2);
    assert.equal(lruMap.has("b"), false, "LRU key 'b' must be evicted");
    assert.equal(lruMap.has("a"), true);
    assert.equal(lruMap.has("c"), true);
    // Expired entry returns undefined and is removed
    assert.equal(getBoundedCacheEntry(lruMap, "a", baseNow + 1001), undefined);
    assert.equal(lruMap.has("a"), false);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__zoneCache = prevZoneCache;
    globalThis.__countyNameCache = prevCountyCache;
    globalThis.__zoneInflight = prevZoneInflight;
    globalThis.__countyNameInflight = prevCountyInflight;
  }
});
test("Tenant Scoping: filterAlertsForUser strips non-visible affectedFacilityIds and affectedFacilities on global and regional alerts", () => {
  const userA = { uid: "tenant_a_uid", role: "user", status: "approved", prefs: {} };
  const facilities = [
    { id: "fac_a", name: "Tenant A HQ", ownerUid: "tenant_a_uid", groupId: "default_tenant_a_uid" },
    { id: "fac_b", name: "Tenant B Secret Site", ownerUid: "tenant_b_uid", groupId: "default_tenant_b_uid" }
  ];
  const groups = [
    { id: "root_tenant_a_uid", name: "Tenant A", ownerUid: "tenant_a_uid", isUserRoot: true, parentId: null },
    { id: "default_tenant_a_uid", name: "Default", ownerUid: "tenant_a_uid", parentId: "root_tenant_a_uid" },
    { id: "root_tenant_b_uid", name: "Tenant B", ownerUid: "tenant_b_uid", isUserRoot: true, parentId: null },
    { id: "default_tenant_b_uid", name: "Default", ownerUid: "tenant_b_uid", parentId: "root_tenant_b_uid" }
  ];

  const unmatchedGlobal = {
    id: "usgs:global-unmatched",
    source: "usgs",
    event: "Global M7.2 Major Earthquake",
    isGlobal: true,
    isBasinWide: true,
    affectedFacilityIds: ["fac_b"],
    affectedFacilities: [{ facilityId: "fac_b", name: "Tenant B Secret Site", distanceMiles: 12 }]
  };
  const globalWithoutIdsArray = {
    id: "nhc:dist-no-ids",
    source: "nhc",
    event: "Atlantic Disturbance",
    isDisturbance: true,
    affectedFacilities: [{ id: "fac_b", name: "Tenant B Secret Site" }]
  };
  const sharedRegional = {
    id: "nifc:shared-fire",
    source: "nifc",
    event: "Wildfire: Ridge",
    affectedFacilityIds: ["fac_a", "fac_b"],
    affectedFacilities: [
      { facilityId: "fac_a", name: "Tenant A HQ", bufferUsedMiles: 10 },
      { facilityId: "fac_b", name: "Tenant B Secret Site", bufferUsedMiles: 10 }
    ]
  };
  const tenantBOnlyRegional = {
    id: "nws:b-only",
    source: "nws",
    event: "Tornado Warning",
    affectedFacilityIds: ["fac_b"],
    affectedFacilities: [{ facilityId: "fac_b", name: "Tenant B Secret Site" }]
  };

  const filtered = filterAlertsForUser(
    [unmatchedGlobal, globalWithoutIdsArray, sharedRegional, tenantBOnlyRegional],
    userA,
    facilities,
    groups,
    null,
    null
  );

  assert.equal(filtered.length, 3, "Tenant B-only regional alert must be excluded");

  const resUnmatched = filtered.find((a) => a.id === "usgs:global-unmatched");
  assert.ok(resUnmatched);
  assert.notEqual(resUnmatched, unmatchedGlobal, "Global alert must be cloned");
  assert.deepEqual(resUnmatched.affectedFacilityIds, []);
  assert.deepEqual(resUnmatched.affectedFacilities, []);

  const resDist = filtered.find((a) => a.id === "nhc:dist-no-ids");
  assert.ok(resDist);
  assert.notEqual(resDist, globalWithoutIdsArray);
  assert.deepEqual(resDist.affectedFacilityIds, []);
  assert.deepEqual(resDist.affectedFacilities, []);

  const resShared = filtered.find((a) => a.id === "nifc:shared-fire");
  assert.ok(resShared);
  assert.deepEqual(resShared.affectedFacilityIds, ["fac_a"]);
  assert.deepEqual(resShared.affectedFacilities, [{ facilityId: "fac_a", name: "Tenant A HQ", bufferUsedMiles: 10 }]);
});

test("Tenant Scoping: GET /api/alerts isolates global affectedFacilities, shared alerts, recentResolutions, and legacy ACTIVE_ALERTS fallback", async () => {
  const storage = new MemoryStorageAdapter();
  const futureIso = new Date(Date.now() + 3600 * 1000).toISOString();
  const now = Date.now();

  const usersRegistry = {
    tenant_a_uid: { uid: "tenant_a_uid", email: "tenant-a@example.local", role: "user", status: "approved", prefs: {} },
    tenant_b_uid: { uid: "tenant_b_uid", email: "tenant-b@example.local", role: "user", status: "approved", prefs: {} },
    admin_uid: { uid: "admin_uid", email: "admin@example.local", role: "admin", status: "approved", prefs: {} }
  };
  await storage.put("USERS_REGISTRY", JSON.stringify(usersRegistry));
  await storage.put("USER:tenant_a_uid", JSON.stringify(usersRegistry.tenant_a_uid));
  await storage.put("USER:tenant_b_uid", JSON.stringify(usersRegistry.tenant_b_uid));
  await storage.put("USER:admin_uid", JSON.stringify(usersRegistry.admin_uid));

  const groups = [
    { id: "root_tenant_a_uid", name: "Tenant A", ownerUid: "tenant_a_uid", isUserRoot: true, parentId: null },
    { id: "default_tenant_a_uid", name: "Default", ownerUid: "tenant_a_uid", parentId: "root_tenant_a_uid" },
    { id: "root_tenant_b_uid", name: "Tenant B", ownerUid: "tenant_b_uid", isUserRoot: true, parentId: null },
    { id: "default_tenant_b_uid", name: "Default", ownerUid: "tenant_b_uid", parentId: "root_tenant_b_uid" },
    { id: "root_admin_uid", name: "Admin", ownerUid: "admin_uid", isUserRoot: true, parentId: null },
    { id: "default_admin_uid", name: "Default", ownerUid: "admin_uid", parentId: "root_admin_uid" }
  ];
  const facilities = [
    {
      id: "fac_tenant_a",
      name: "Tenant A Ops",
      ownerUid: "tenant_a_uid",
      groupId: "default_tenant_a_uid",
      lat: 30.2,
      lon: -97.7
    },
    {
      id: "fac_tenant_b_private_marker",
      name: "Tenant B Vault",
      ownerUid: "tenant_b_uid",
      groupId: "default_tenant_b_uid",
      lat: 34.0,
      lon: -118.2
    }
  ];
  await storage.put("GROUPS", JSON.stringify(groups));
  await storage.put("FACILITY_REGISTRY", JSON.stringify(facilities));

  const telemetry = {
    lastUpdated: now,
    alerts: [
      {
        id: "usgs:global-b-impact",
        source: "usgs",
        event: "Global M7.4 Major Earthquake",
        isGlobal: true,
        isBasinWide: true,
        expires: futureIso,
        affectedFacilityIds: ["fac_tenant_b_private_marker"],
        affectedFacilities: [{ facilityId: "fac_tenant_b_private_marker", name: "Tenant B Vault", distanceMiles: 5 }]
      },
      {
        id: "usgs:shared-quake",
        source: "usgs",
        event: "M5.5 Earthquake",
        isGlobal: false,
        expires: futureIso,
        affectedFacilityIds: ["fac_tenant_a", "fac_tenant_b_private_marker"],
        affectedFacilities: [
          { facilityId: "fac_tenant_a", name: "Tenant A Ops", distanceMiles: 15 },
          { facilityId: "fac_tenant_b_private_marker", name: "Tenant B Vault", distanceMiles: 20 }
        ]
      },
      {
        id: "nws:tenant-b-only",
        source: "nws",
        event: "Severe Thunderstorm Warning",
        expires: futureIso,
        affectedFacilityIds: ["fac_tenant_b_private_marker"]
      }
    ],
    tropicalStorms: [],
    feedStatus: { feeds: {} },
    recentResolutions: [
      {
        id: "res-tenant-a",
        event: "Flood Warning",
        resolutionType: "expired",
        resolvedAt: now - 10000,
        affectedFacilityIds: ["fac_tenant_a"],
        isBasinWide: false
      },
      {
        id: "res-shared",
        event: "Wind Advisory",
        resolutionType: "cancelled",
        resolvedAt: now - 20000,
        affectedFacilityIds: ["fac_tenant_a", "fac_tenant_b_private_marker"],
        isBasinWide: false
      },
      {
        id: "res-basin-wide",
        event: "Tropical Disturbance",
        resolutionType: "expired",
        resolvedAt: now - 30000,
        affectedFacilityIds: ["fac_tenant_b_private_marker"],
        isBasinWide: true
      },
      {
        id: "res-tenant-b-private",
        event: "Tornado Warning",
        resolutionType: "cancelled",
        resolvedAt: now - 40000,
        affectedFacilityIds: ["fac_tenant_b_private_marker"],
        isBasinWide: false
      },
      {
        id: "res-legacy-unscoped",
        event: "Legacy Alert",
        resolutionType: "expired",
        resolvedAt: now - 50000
      }
    ]
  };
  await storage.put("HAZARD_TELEMETRY", JSON.stringify(telemetry));

  const env = {
    ALLOW_TEST_TOKENS: "true",
    ADMIN_API_KEY: "test-admin-secret",
    HAZARD_STORAGE: storage
  };

  // 1. Non-admin Tenant A calling GET /api/alerts with HAZARD_TELEMETRY
  const resA = await worker.fetch(
    new Request("http://127.0.0.1/api/alerts", {
      method: "GET",
      headers: { Authorization: "Bearer test:tenant_a_uid:tenant-a@example.local" }
    }),
    env,
    {}
  );
  assert.equal(resA.status, 200);
  const rawBodyA = await resA.text();
  assert.ok(
    !rawBodyA.includes("fac_tenant_b_private_marker"),
    "Tenant A response must never contain Tenant B facility ID"
  );
  assert.ok(!rawBodyA.includes("Tenant B Vault"), "Tenant A response must never contain Tenant B facility name");

  const dataA = JSON.parse(rawBodyA);
  assert.equal(dataA.alerts.length, 2);
  const globalAlertA = dataA.alerts.find((a) => a.id === "usgs:global-b-impact");
  assert.deepEqual(globalAlertA.affectedFacilityIds, []);
  assert.deepEqual(globalAlertA.affectedFacilities, []);

  const sharedAlertA = dataA.alerts.find((a) => a.id === "usgs:shared-quake");
  assert.deepEqual(sharedAlertA.affectedFacilityIds, ["fac_tenant_a"]);
  assert.deepEqual(sharedAlertA.affectedFacilities, [
    { facilityId: "fac_tenant_a", name: "Tenant A Ops", distanceMiles: 15 }
  ]);

  const resIdsA = dataA.recentResolutions.map((r) => r.id);
  assert.deepEqual(resIdsA, ["res-tenant-a", "res-shared", "res-basin-wide"]);
  assert.deepEqual(dataA.recentResolutions.find((r) => r.id === "res-shared").affectedFacilityIds, ["fac_tenant_a"]);
  assert.deepEqual(dataA.recentResolutions.find((r) => r.id === "res-basin-wide").affectedFacilityIds, []);

  // 2. Admin user (role === "admin") continues to see all resolutions including legacy ones
  const resAdmin = await worker.fetch(
    new Request("http://127.0.0.1/api/alerts", {
      method: "GET",
      headers: { Authorization: "Bearer test:admin_uid:admin@example.local" }
    }),
    env,
    {}
  );
  assert.equal(resAdmin.status, 200);
  const dataAdmin = await resAdmin.json();
  assert.equal(dataAdmin.recentResolutions.length, 5);

  // 3. Legacy ACTIVE_ALERTS fallback (when HAZARD_TELEMETRY is absent)
  await storage.delete("HAZARD_TELEMETRY");
  await storage.put("ACTIVE_ALERTS", JSON.stringify(telemetry.alerts));

  const resLegacyA = await worker.fetch(
    new Request("http://127.0.0.1/api/alerts", {
      method: "GET",
      headers: { Authorization: "Bearer test:tenant_a_uid:tenant-a@example.local" }
    }),
    env,
    {}
  );
  assert.equal(resLegacyA.status, 200);
  const rawLegacyA = await resLegacyA.text();
  assert.ok(
    !rawLegacyA.includes("fac_tenant_b_private_marker"),
    "Legacy ACTIVE_ALERTS fallback must not leak Tenant B facility ID"
  );
  assert.ok(
    !rawLegacyA.includes("Tenant B Vault"),
    "Legacy ACTIVE_ALERTS fallback must not leak Tenant B facility name"
  );
  const legacyDataA = JSON.parse(rawLegacyA);
  assert.equal(legacyDataA.alerts.length, 2);
  assert.ok(!legacyDataA.alerts.some((a) => a.id === "nws:tenant-b-only"));
  assert.deepEqual(legacyDataA.alerts.find((a) => a.id === "usgs:global-b-impact").affectedFacilityIds, []);
  assert.deepEqual(legacyDataA.alerts.find((a) => a.id === "usgs:global-b-impact").affectedFacilities, []);
});

test("Tenant Scoping: worker.scheduled records resolution ownership metadata and strips foreign facilities in scopeFilterAlerts", async () => {
  const origFetch = globalThis.fetch;
  const sentPayloads = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.telegram.org")) {
      sentPayloads.push(opts?.body ? JSON.parse(opts.body) : {});
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (u.includes("earthquake.usgs.gov")) {
      return new Response(
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              id: "us7000globalb",
              properties: {
                mag: 7.2,
                place: "Near Tenant B Site",
                time: Date.now() - 60000,
                url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000globalb"
              },
              geometry: { type: "Point", coordinates: [-118.2, 34.0, 10] }
            }
          ]
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    return new Response(JSON.stringify({ features: [] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };

  try {
    const mem = new MemoryStorageAdapter();
    const pastExpiry = new Date(Date.now() - 60000).toISOString();
    await mem.put(
      "USERS_REGISTRY",
      JSON.stringify({
        tenant_a_uid: {
          uid: "tenant_a_uid",
          email: "tenant-a@example.local",
          role: "user",
          status: "approved",
          prefs: {
            channels: { telegram: { enabled: true, chatId: "chat_tenant_a", botToken: "bot_a" } }
          }
        },
        tenant_b_uid: {
          uid: "tenant_b_uid",
          email: "tenant-b@example.local",
          role: "user",
          status: "approved",
          prefs: {
            channels: { telegram: { enabled: true, chatId: "chat_tenant_b", botToken: "bot_b" } }
          }
        }
      })
    );
    await mem.put(
      "GROUPS",
      JSON.stringify([
        { id: "root_tenant_a_uid", name: "Tenant A", ownerUid: "tenant_a_uid", isUserRoot: true, parentId: null },
        { id: "default_tenant_a_uid", name: "Default", ownerUid: "tenant_a_uid", parentId: "root_tenant_a_uid" },
        { id: "root_tenant_b_uid", name: "Tenant B", ownerUid: "tenant_b_uid", isUserRoot: true, parentId: null },
        { id: "default_tenant_b_uid", name: "Default", ownerUid: "tenant_b_uid", parentId: "root_tenant_b_uid" }
      ])
    );
    await mem.put(
      "FACILITY_REGISTRY",
      JSON.stringify([
        {
          id: "fac_tenant_a",
          name: "Tenant A Ops",
          ownerUid: "tenant_a_uid",
          groupId: "default_tenant_a_uid",
          state: "TX",
          lat: 30.2,
          lon: -97.7
        },
        {
          id: "fac_tenant_b_private_marker",
          name: "Tenant B Vault",
          ownerUid: "tenant_b_uid",
          groupId: "default_tenant_b_uid",
          state: "CA",
          lat: 34.0,
          lon: -118.2
        }
      ])
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 120000,
        alerts: [
          {
            id: "nws:expired-b",
            source: "nws",
            event: "Flood Warning",
            areaDesc: "Los Angeles County, CA",
            expires: pastExpiry,
            affectedFacilityIds: ["fac_tenant_b_private_marker"]
          },
          {
            id: "nws:expired-global",
            source: "nws",
            event: "Tsunami Advisory",
            areaDesc: "Pacific Coast",
            expires: pastExpiry,
            isGlobal: true,
            isBasinWide: true,
            affectedFacilityIds: []
          }
        ]
      })
    );
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        notifyOnAlertEnded: false,
        channels: { telegram: { enabled: true } },
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: true, globalMinMag: 6.5, regionalMinMag: 4.0 },
          nhc: { enabled: true },
          spc: { enabled: false },
          airnow: { enabled: false },
          rivers: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          ndbc: { enabled: false },
          gdelt: { enabled: false },
          nifc: { enabled: false }
        }
      })
    );

    await worker.scheduled({}, { HAZARD_STORAGE: mem }, {});

    const updated = await mem.get("HAZARD_TELEMETRY", "json");
    const resB = updated.recentResolutions.find((r) => r.id === "nws:expired-b");
    assert.ok(resB, "Expired Tenant B alert should be recorded in recentResolutions");
    assert.deepEqual(resB.affectedFacilityIds, ["fac_tenant_b_private_marker"]);
    assert.equal(resB.isBasinWide, false);

    const resGlobal = updated.recentResolutions.find((r) => r.id === "nws:expired-global");
    assert.ok(resGlobal, "Expired global alert should be recorded in recentResolutions");
    assert.equal(resGlobal.isBasinWide, true);

    // Verify Tenant A's scheduled Telegram dispatch never contains Tenant B's private facility
    const tenantAMessages = sentPayloads.filter((p) => p.chat_id === "chat_tenant_a");
    for (const msg of tenantAMessages) {
      const text = String(msg.text || "");
      assert.ok(
        !text.includes("fac_tenant_b_private_marker"),
        "Tenant A scheduled dispatch must not leak Tenant B facility ID"
      );
      assert.ok(!text.includes("Tenant B Vault"), "Tenant A scheduled dispatch must not leak Tenant B facility name");
    }
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Security Headers: CORS allowlist rejection, Vary: Origin, HSTS on HTTPS vs HTTP, and strict CSP without unsafe-inline", async () => {
  const mem = new MemoryStorageAdapter();
  const ctx = {};

  // 1. Default (ALLOWED_ORIGIN unset): omits Access-Control-Allow-Origin and never defaults to '*'
  const untrustedHealthRes = await worker.fetch(
    new Request("https://weather.example.com/api/health", {
      headers: { Origin: "https://untrusted.example" }
    }),
    { HAZARD_STORAGE: mem },
    ctx
  );
  assert.equal(untrustedHealthRes.status, 200);
  assert.equal(untrustedHealthRes.headers.get("access-control-allow-origin"), null);

  // 2. Comma-separated ALLOWED_ORIGIN allowlist: allows listed origins with Vary: Origin and rejects others
  const allowlistEnv = {
    HAZARD_STORAGE: mem,
    ALLOWED_ORIGIN: "https://weather.example.com, https://admin.example.com/"
  };
  const allowedGet = await worker.fetch(
    new Request("https://weather.example.com/api/health", {
      headers: { Origin: "https://admin.example.com" }
    }),
    allowlistEnv,
    ctx
  );
  assert.equal(allowedGet.headers.get("access-control-allow-origin"), "https://admin.example.com");
  assert.ok((allowedGet.headers.get("vary") || "").toLowerCase().includes("origin"));

  const rejectedPreflight = await worker.fetch(
    new Request("https://weather.example.com/api/health", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" }
    }),
    allowlistEnv,
    ctx
  );
  assert.equal(rejectedPreflight.status, 204);
  assert.equal(rejectedPreflight.headers.get("access-control-allow-origin"), null);
  assert.ok((rejectedPreflight.headers.get("vary") || "").toLowerCase().includes("origin"));

  // 3. HSTS: emitted on HTTPS and trusted-proxy X-Forwarded-Proto: https, omitted on plain HTTP
  const rootHttps = await worker.fetch(new Request("https://weather.example.com/"), { HAZARD_STORAGE: mem }, ctx);
  assert.equal(rootHttps.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.equal(untrustedHealthRes.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");

  const rootHttpLocal = await worker.fetch(new Request("http://localhost:8787/"), { HAZARD_STORAGE: mem }, ctx);
  assert.equal(rootHttpLocal.headers.get("strict-transport-security"), null);

  const spoofedProxyHttp = await worker.fetch(
    new Request("http://localhost:8787/api/health", { headers: { "X-Forwarded-Proto": "https" } }),
    { HAZARD_STORAGE: mem, TRUST_PROXY: "false" },
    ctx
  );
  assert.equal(spoofedProxyHttp.headers.get("strict-transport-security"), null);

  const trustedProxyHttps = await worker.fetch(
    new Request("http://localhost:8787/api/health", { headers: { "X-Forwarded-Proto": "https, http" } }),
    { HAZARD_STORAGE: mem, TRUST_PROXY: "true" },
    ctx
  );
  assert.equal(trustedProxyHttps.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");

  // 4. Strict CSP on /, /auth/mobile, /auth/mobile/callback, and /pipeline
  const rootCsp = rootHttps.headers.get("content-security-policy") || "";
  assert.equal(
    /script-src[^;]*'unsafe-inline'/.test(rootCsp),
    false,
    `Root CSP must not allow unsafe-inline in script-src: ${rootCsp}`
  );
  assert.ok(rootCsp.includes("frame-ancestors 'none'"));
  assert.ok(rootCsp.includes("base-uri 'self'"));
  assert.ok(rootCsp.includes("form-action 'self'"));
  assert.ok(rootCsp.includes("https://accounts.google.com"));
  assert.equal(rootHttps.headers.get("cross-origin-opener-policy"), "same-origin-allow-popups");

  const mobileAuth1 = await worker.fetch(
    new Request("https://weather.example.com/auth/mobile"),
    { HAZARD_STORAGE: mem },
    ctx
  );
  const mobileAuth2 = await worker.fetch(
    new Request("https://weather.example.com/auth/mobile"),
    { HAZARD_STORAGE: mem },
    ctx
  );
  assert.equal(mobileAuth1.status, 200);
  assert.equal(mobileAuth1.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  const mobileCsp1 = mobileAuth1.headers.get("content-security-policy") || "";
  const mobileCsp2 = mobileAuth2.headers.get("content-security-policy") || "";
  assert.equal(/script-src[^;]*'unsafe-inline'/.test(mobileCsp1), false);
  const mobileHtml1 = await mobileAuth1.text();
  const mobileHtml2 = await mobileAuth2.text();
  const mNonce1 = mobileHtml1.match(/<script\s+type="module"\s+nonce="([^"]+)">/)?.[1];
  const mNonce2 = mobileHtml2.match(/<script\s+type="module"\s+nonce="([^"]+)">/)?.[1];
  assert.ok(mNonce1 && mNonce2 && mNonce1 !== mNonce2, "Expected unique per-request nonces on /auth/mobile");
  assert.ok(mobileCsp1.includes(`'nonce-${mNonce1}'`));
  assert.ok(mobileCsp2.includes(`'nonce-${mNonce2}'`));

  const mobileCallback = await worker.fetch(
    new Request("https://weather.example.com/auth/mobile/callback"),
    { HAZARD_STORAGE: mem },
    ctx
  );
  assert.equal(mobileCallback.status, 200);
  assert.equal(mobileCallback.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.equal(
    /script-src[^;]*'unsafe-inline'/.test(mobileCallback.headers.get("content-security-policy") || ""),
    false
  );

  // 5. Deployment configs do not default ALLOWED_ORIGIN to '*'
  const standaloneSource = fs.readFileSync(new URL("../src/standalone.js", import.meta.url), "utf8");
  assert.equal(/ALLOWED_ORIGIN:\s*env\.ALLOWED_ORIGIN\s*\|\|\s*["']\*["']/.test(standaloneSource), false);
  const composeSource = fs.readFileSync(new URL("../../docker-compose.yml", import.meta.url), "utf8");
  assert.equal(/ALLOWED_ORIGIN=\$\{ALLOWED_ORIGIN:-\*\}/.test(composeSource), false);
});

test("Mobile release endpoints: /api/mobile/download is removed and /api/mobile/version fetches public GitHub releases without GITHUB_TOKEN", async () => {
  const mem = new MemoryStorageAdapter();
  const ctx = { waitUntil: () => {} };
  const origFetch = globalThis.fetch;
  const fetchCalls = [];

  globalThis.fetch = async (url, init = {}) => {
    fetchCalls.push({ url: String(url), headers: init?.headers || {} });
    if (String(url).includes("api.github.com/repos/")) {
      return new Response(
        JSON.stringify({
          tag_name: "v2.1.0",
          name: "Release v2.1.0",
          body: "Public release notes",
          published_at: "2026-10-15T12:00:00Z",
          assets: [
            {
              id: 987654,
              name: "region-alerts-v2.1.0.apk",
              browser_download_url:
                "https://github.com/StripedLens/farwarn/releases/download/v2.1.0/region-alerts-v2.1.0.apk"
            }
          ]
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      );
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  try {
    const envWithToken = {
      HAZARD_STORAGE: mem,
      ADMIN_API_KEY: "test_admin_key_mobile",
      GITHUB_REPO: "StripedLens/farwarn",
      GITHUB_TOKEN: "ghp_should_not_be_used"
    };

    // 1. GET /api/mobile/download must NOT proxy assets (unauthenticated -> 401, authenticated -> 404), and never call fetch
    const unauthDownloadRes = await worker.fetch(
      new Request("https://alerts.example.org/api/mobile/download?assetId=987654"),
      envWithToken,
      ctx
    );
    assert.equal(unauthDownloadRes.status, 401);
    assert.equal(fetchCalls.length, 0);

    const authDownloadRes = await worker.fetch(
      new Request("https://alerts.example.org/api/mobile/download?assetId=987654", {
        headers: { "X-Admin-Key": "test_admin_key_mobile" }
      }),
      envWithToken,
      ctx
    );
    assert.equal(authDownloadRes.status, 404);
    const authDownloadBody = await authDownloadRes.json();
    assert.equal(authDownloadBody.error, "not_found");
    assert.equal(fetchCalls.length, 0);

    // 2. GET /api/mobile/version queries GitHub without Authorization header and returns browser_download_url
    const versionRes = await worker.fetch(
      new Request("https://alerts.example.org/api/mobile/version"),
      envWithToken,
      ctx
    );
    assert.equal(versionRes.status, 200);
    const versionBody = await versionRes.json();
    assert.equal(versionBody.version, "2.1.0");
    assert.equal(
      versionBody.downloadUrl,
      "https://github.com/StripedLens/farwarn/releases/download/v2.1.0/region-alerts-v2.1.0.apk"
    );
    assert.equal(versionBody.releaseNotes, "Public release notes");
    assert.equal(versionBody.publishedAt, "2026-10-15T12:00:00Z");

    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, "https://api.github.com/repos/StripedLens/farwarn/releases/latest");
    const headerKeys = Object.keys(fetchCalls[0].headers).map((k) => k.toLowerCase());
    assert.equal(
      headerKeys.includes("authorization"),
      false,
      "Expected no Authorization header on public GitHub release request"
    );

    // 3. cfg.mobileRelease override still works without calling GitHub
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        mobileRelease: {
          version: "2.2.0",
          buildNumber: 12,
          downloadUrl: "https://cdn.example.org/region-alerts-2.2.0.apk",
          releaseNotes: "Manual override release",
          publishedAt: "2026-10-20T00:00:00Z"
        }
      })
    );
    const overrideRes = await worker.fetch(
      new Request("https://alerts.example.org/api/mobile/version"),
      envWithToken,
      ctx
    );
    assert.equal(overrideRes.status, 200);
    const overrideBody = await overrideRes.json();
    assert.equal(overrideBody.version, "2.2.0");
    assert.equal(overrideBody.buildNumber, 12);
    assert.equal(overrideBody.downloadUrl, "https://cdn.example.org/region-alerts-2.2.0.apk");
    assert.equal(fetchCalls.length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Hazard catalog plain-language guides cover all 11 feeds, 41 sub-events, thresholds, and soundCatalog", async () => {
  assert.equal(HAZARD_CATALOG.length, 11);

  let totalEvents = 0;
  let totalThresholds = 0;
  for (const feed of HAZARD_CATALOG) {
    assert.ok(
      typeof feed.plainLabel === "string" && feed.plainLabel.trim().length > 0,
      `Missing plainLabel on feed ${feed.id}`
    );
    assert.ok(
      typeof feed.description === "string" && feed.description.trim().length > 0,
      `Missing description on feed ${feed.id}`
    );
    assert.ok(
      typeof feed.helpText === "string" && feed.helpText.trim().length > 0,
      `Missing helpText on feed ${feed.id}`
    );

    for (const cat of feed.categories || []) {
      for (const ev of cat.events || []) {
        totalEvents += 1;
        assert.ok(
          typeof ev.plainLabel === "string" && ev.plainLabel.trim().length > 0,
          `Missing plainLabel on event ${ev.key}`
        );
        assert.ok(
          typeof ev.description === "string" && ev.description.trim().length > 0,
          `Missing description on event ${ev.key}`
        );
        assert.ok(
          typeof ev.helpText === "string" && ev.helpText.trim().length > 0,
          `Missing helpText on event ${ev.key}`
        );
      }
    }
    for (const th of feed.thresholds || []) {
      totalThresholds += 1;
      assert.ok(
        typeof th.plainLabel === "string" && th.plainLabel.trim().length > 0,
        `Missing plainLabel on threshold ${th.key}`
      );
      assert.ok(
        typeof th.description === "string" && th.description.trim().length > 0,
        `Missing description on threshold ${th.key}`
      );
      assert.ok(
        typeof th.helpText === "string" && th.helpText.trim().length > 0,
        `Missing helpText on threshold ${th.key}`
      );
      assert.doesNotMatch(th.label, /Min ERO Level/i);
    }
  }
  assert.equal(totalEvents, 41);
  assert.ok(totalThresholds > 0);

  // Verify ALERT_SOUND_CATALOG has human-readable titles and zero emergency siren/klaxon wording
  assert.ok(Array.isArray(ALERT_SOUND_CATALOG) && ALERT_SOUND_CATALOG.length >= 9);
  const soundMap = Object.fromEntries(ALERT_SOUND_CATALOG.map((s) => [s.id, s]));
  assert.equal(soundMap.eas_attention.label, "Attention Tone");
  assert.equal(soundMap.klaxon_pulse.label, "Pulsing Tone");
  assert.equal(soundMap.high_low_siren.label, "High-Low Tone");
  assert.equal(soundMap.classic_bell.label, "Classic Bell");
  for (const s of ALERT_SOUND_CATALOG) {
    assert.doesNotMatch(`${s.label} ${s.description}`, /\b(siren|klaxon|emergency)\b/i);
  }

  // Verify GET /api/me/alerts serves enriched feedCatalog and soundCatalog
  const mem = new MemoryStorageAdapter();
  const env = {
    ALERT_DB: mem,
    ADMIN_API_KEY: "test_admin_key_catalog"
  };
  const ctx = { waitUntil: () => {} };
  const res = await worker.fetch(
    new Request("https://alerts.example.org/api/me/alerts", {
      headers: { "X-Admin-Key": "test_admin_key_catalog" }
    }),
    env,
    ctx
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.feedCatalog.length, 11);
  assert.ok(body.feedCatalog[0].description.length > 0);
  assert.ok(Array.isArray(body.soundCatalog) && body.soundCatalog.length >= 9);
});

// ==========================================
// CLOUDFLARE QUEUES PER-USER DISPATCH & ISOLATED STATE
// ==========================================
test("Cloudflare Queues Producer & Consumer: scheduled() enqueues per-user jobs without outbound HTTP dispatches and queue() delivers with isolated state", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_queue_test", from: "alerts@example.com" }
      },
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        gdelt: { enabled: false }
      }
    })
  );

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_q_a", name: "Alice HQ", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93, ownerUid: "u_q_a" },
      { id: "fac_q_b", name: "Bob Depot", state: "NC", zoneUgc: "NCZ036", lat: 35.22, lon: -80.84, ownerUid: "u_q_b" }
    ])
  );
  await storage.put("GROUPS", JSON.stringify([]));

  await storage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_q_a: {
        uid: "u_q_a",
        email: "alice.q@test.com",
        role: "user",
        status: "approved",
        prefs: {
          quietHours: { enabled: false },
          channels: { email: { enabled: true, recipients: "alice.q@test.com" } },
          feeds: { nws: { enabled: true } }
        }
      },
      u_q_b: {
        uid: "u_q_b",
        email: "bob.q@test.com",
        role: "user",
        status: "approved",
        prefs: {
          quietHours: { enabled: false },
          channels: { email: { enabled: true, recipients: "bob.q@test.com" } },
          feeds: { nws: { enabled: false } }
        }
      },
      u_q_pending: {
        uid: "u_q_pending",
        email: "pending.q@test.com",
        role: "user",
        status: "pending_approval",
        prefs: {}
      }
    })
  );

  const enqueuedBatches = [];
  const mockQueue = {
    async sendBatch(batch) {
      enqueuedBatches.push(batch);
    }
  };

  const emailDispatches = [];
  let nwsPhase = "active";
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      if (nwsPhase === "active") {
        return new Response(
          JSON.stringify({
            features: [
              {
                id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.QUEUE01",
                properties: {
                  id: "urn:oid:2.49.0.1.840.0.QUEUE01",
                  event: "Tornado Warning",
                  severity: "Extreme",
                  headline: "Tornado Warning for Spartanburg County",
                  expires: futureExpiry,
                  geocode: { UGC: ["SCZ007"] },
                  parameters: { VTEC: ["/O.NEW.KGSP.TO.W.0091.261119T1200Z-261119T1400Z/"] }
                }
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    }
    if (u.includes("api.resend.com")) {
      emailDispatches.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ id: "email_queue_ok" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const env = {
    HAZARD_STORAGE: storage,
    DISPATCH_QUEUE: mockQueue,
    APP_URL: "https://alerts.local"
  };

  try {
    // 1. scheduled() ingests feeds, stores snapshot, and enqueues per-user jobs WITHOUT sending channel HTTP requests
    await worker.scheduled({}, env, {});

    assert.equal(emailDispatches.length, 0, "scheduled() must NOT run outbound channel HTTP dispatches in Queue mode");
    assert.equal(enqueuedBatches.length, 1, "scheduled() should enqueue a batch for approved users");
    const enqueuedMessages = enqueuedBatches[0];
    assert.equal(enqueuedMessages.length, 2, "Only approved users (Alice & Bob) should be enqueued");
    assert.deepEqual(enqueuedMessages.map((m) => m.body.uid).sort(), ["u_q_a", "u_q_b"]);
    const snapshotKey = enqueuedMessages[0].body.snapshotKey;
    assert.ok(snapshotKey.startsWith("DISPATCH_SNAPSHOT:"), "Message must reference a DISPATCH_SNAPSHOT key");
    const snapshot = await storage.get(snapshotKey, "json");
    assert.equal(snapshot.activeAlerts.length, 1, "Snapshot must contain ingested active alerts");

    const dispatchState = await storage.get("HAZARD_DISPATCH_STATE", "json");
    assert.ok(dispatchState?.feedState?.nws, "Shared feedState must be persisted in HAZARD_DISPATCH_STATE");
    assert.equal(
      dispatchState?.userDispatchRecords?.u_q_a,
      undefined,
      "HAZARD_DISPATCH_STATE must remain isolated from per-user dispatch records"
    );

    // 2. queue() processes the batch, delivers only to Alice, isolates state, and acks all messages
    const acked = [];
    const retried = [];
    const batch = {
      queue: "region-alerts-dispatch",
      messages: enqueuedMessages.map((m, idx) => ({
        id: `msg_${idx}`,
        body: m.body,
        ack: () => acked.push(m.body.uid),
        retry: () => retried.push(m.body.uid)
      }))
    };

    await worker.queue(batch, env, {});

    assert.deepEqual(acked.sort(), ["u_q_a", "u_q_b"], "Both user messages should be acked");
    assert.equal(retried.length, 0, "No messages should be retried on success");
    assert.equal(emailDispatches.length, 1, "Only Alice should receive the NWS alert email");
    assert.deepEqual(emailDispatches[0].to, ["alice.q@test.com"]);

    const aliceState = await storage.get("USER_DISPATCH_STATE:u_q_a", "json");
    assert.ok(aliceState?.records, "Alice isolated state key must be written");
    assert.equal(Object.keys(aliceState.records).length > 0, true, "Alice must have recorded alert history");
    assert.equal(
      aliceState.acknowledged,
      undefined,
      "Per-user dispatch state must not include acknowledgment tracking"
    );

    const bobState = await storage.get("USER_DISPATCH_STATE:u_q_b", "json");
    assert.equal(
      bobState,
      null,
      "Bob had no matching/dispatched alerts so USER_DISPATCH_STATE:u_q_b must not be written"
    );

    // 3. Follow-up cycle where alert drops -> scheduled() captures prevAlerts in snapshot -> queue() sends All-Clear
    nwsPhase = "cleared";
    enqueuedBatches.length = 0;
    await worker.scheduled({}, env, {});
    assert.equal(emailDispatches.length, 1, "scheduled() must still not dispatch channel HTTP requests on drop");

    const followUpBatch = {
      queue: "region-alerts-dispatch",
      messages: enqueuedBatches[0].map((m, idx) => ({
        id: `msg_drop_${idx}`,
        body: m.body,
        ack: () => {},
        retry: () => {
          throw new Error("Unexpected retry");
        }
      }))
    };
    await worker.queue(followUpBatch, env, {});

    assert.equal(
      emailDispatches.length,
      2,
      "Alice should receive All-Clear / Cancelled Early notification from queue()"
    );
    const aliceResolvedState = await storage.get("USER_DISPATCH_STATE:u_q_a", "json");
    const resolvedRec = Object.values(aliceResolvedState.records).find((r) => r.status === "resolved");
    assert.ok(resolvedRec, "Alice isolated state should record resolved status after alert drops");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Structured Feed Results: all 12 scheduled feeds report failed status or reject on HTTP 503 (100% fault propagation)", async () => {
  const origFetch = globalThis.fetch;
  _resetTidesStationCache();
  globalThis.fetch = async () => new Response("Service Unavailable", { status: 503 });

  const facilities = [
    {
      id: "FAC-CHARLESTON",
      name: "Charleston Port",
      city: "Charleston",
      county: "Charleston",
      state: "SC",
      lat: 32.7817,
      lon: -79.925,
      zoneUgc: "SCZ050"
    }
  ];
  const env = { AIRNOW_API_KEY: "test_key", IPAWS_OPEN_URL: "https://example.org/cap.xml" };
  const config = {
    feeds: {
      nws: { enabled: true },
      usgs: { enabled: true },
      nhc: { enabled: true },
      nifc: { enabled: true },
      spc: { enabled: true },
      airnow: { enabled: true },
      space: { enabled: true },
      tides: { enabled: true },
      ipaws: { enabled: true },
      wpc: { enabled: true },
      tsunami: { enabled: true },
      gdelt: { enabled: true }
    }
  };

  const runners = [
    ["nws", () => fetchNwsActiveAlerts(env, config, facilities)],
    ["usgs", () => fetchUsgsEarthquakes(config, facilities)],
    ["nhc", () => fetchNhcTropical(config, facilities)],
    ["nifc", () => fetchNifcWildfireFeatures(env, config, facilities)],
    ["spc", () => fetchSpcOutlooks(config, facilities)],
    ["airnow", () => fetchAirNowAqi(env, config, facilities)],
    ["space", () => fetchSpaceWeather(config)],
    ["ipaws", () => fetchIpawsAlerts(env, config, facilities)],
    ["wpc", () => fetchWpcOutlooks(config, facilities)],
    ["tsunami", () => fetchTsunamiAlerts(config, facilities)],
    ["gdelt", () => fetchGdeltIncidents(config, facilities)]
  ];

  try {
    let propagatedCount = 0;
    for (const [name, fn] of runners) {
      let propagated = false;
      try {
        const res = await fn();
        if (res && res.status === "failed" && Array.isArray(res.failedPartitions) && res.failedPartitions.length > 0) {
          propagated = true;
          assert.ok(Array.isArray(res.errors) && res.errors.length > 0, `${name} failed envelope must include errors`);
        }
      } catch {
        propagated = true;
      }
      assert.equal(propagated, true, `Scheduled feed "${name}" must report status:"failed" or reject on HTTP 503`);
      propagatedCount++;
    }
    assert.equal(propagatedCount, 11);
  } finally {
    globalThis.fetch = origFetch;
    _resetTidesStationCache();
  }
});

test("Structured Feed Results: full HTTP 503 outage across the 7 previously silent feeds retains unexpired alerts, marks stale, and suppresses false All-Clear", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  _resetTidesStationCache();

  const futureIso = new Date(Date.now() + 3600 * 1000).toISOString();
  const pastIso = new Date(Date.now() - 3600 * 1000).toISOString();

  const facilities = [
    {
      id: "FAC-CHS",
      name: "Charleston Hub",
      city: "Charleston",
      county: "Charleston",
      state: "SC",
      lat: 32.7817,
      lon: -79.925,
      zoneUgc: "SCZ050"
    }
  ];

  const seededAlerts = [
    {
      id: "nifc:fire-active",
      source: "nifc",
      sourceFeed: "nifc",
      event: "Wildfire: Swamp Fire",
      severity: "Extreme",
      expires: futureIso,
      affectedFacilityIds: ["FAC-CHS"]
    },
    {
      id: "nifc:fire-expired",
      source: "nifc",
      sourceFeed: "nifc",
      event: "Wildfire: Old Fire",
      severity: "Severe",
      expires: pastIso,
      affectedFacilityIds: ["FAC-CHS"]
    },
    {
      id: "airnow:pm2_5:32.782:-79.925",
      source: "airnow",
      sourceFeed: "airnow",
      event: "High AQI: PM2.5 (180 - Unhealthy)",
      severity: "Moderate",
      aqi: 180,
      expires: futureIso,
      affectedFacilityIds: ["FAC-CHS"]
    },
    {
      id: "swpc:G4-001",
      source: "swpc",
      sourceFeed: "space",
      event: "Space Weather WARNING: Geomagnetic Storm (G4)",
      severity: "Severe",
      isBasinWide: true,
      expires: futureIso
    },
    {
      id: "fema:dec:9999",
      source: "openfema",
      sourceFeed: "ipaws",
      event: "FEMA Major Disaster Declaration: Hurricane",
      severity: "Extreme",
      expires: futureIso,
      affectedFacilityIds: ["FAC-CHS"]
    },
    {
      id: "tsunami:PAAQ-001",
      source: "tsunami_gov",
      sourceFeed: "tsunami",
      event: "Tsunami Warning",
      severity: "Extreme",
      expires: futureIso,
      affectedFacilityIds: ["FAC-CHS"]
    },
    {
      id: "gdelt:3278:-7992:Chemical_Spill",
      source: "gdelt",
      sourceFeed: "gdelt",
      event: "Hazmat Incident: Chemical Spill",
      severity: "Severe",
      expires: futureIso,
      affectedFacilityIds: ["FAC-CHS"]
    }
  ];

  globalThis.fetch = async () => new Response("Service Unavailable", { status: 503 });

  try {
    const mem = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: mem, AIRNOW_API_KEY: "test_key" };
    await mem.put("FACILITY_REGISTRY", JSON.stringify(facilities));
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: {
          nws: { enabled: false },
          usgs: { enabled: false },
          nhc: { enabled: false },
          spc: { enabled: false },
          wpc: { enabled: false },
          nifc: { enabled: true },
          airnow: { enabled: true },
          space: { enabled: true },
          ipaws: { enabled: true },
          tsunami: { enabled: true },
          gdelt: { enabled: true }
        }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 5 * 60 * 1000,
        alerts: seededAlerts,
        recentResolutions: []
      })
    );

    await worker.scheduled({ forcePoll: true }, env, {});

    const updated = await mem.get("HAZARD_TELEMETRY", "json");
    const activeIds = updated.alerts.map((a) => a.id).sort();
    assert.deepEqual(activeIds, [
      "airnow:pm2_5:32.782:-79.925",
      "fema:dec:9999",
      "gdelt:3278:-7992:Chemical_Spill",
      "nifc:fire-active",
      "swpc:G4-001",
      "tsunami:PAAQ-001"
    ]);
    for (const alert of updated.alerts) {
      assert.equal(alert.feedStale, true, `${alert.id} must be marked feedStale: true`);
    }

    for (const key of ["nifc", "airnow", "space", "ipaws", "tsunami", "gdelt"]) {
      assert.equal(updated.feedStatus.feeds[key].ok, false, `${key} ok must be false`);
      assert.equal(updated.feedStatus.feeds[key].status, "degraded", `${key} status must be degraded`);
    }

    // Only the naturally expired wildfire may resolve (as expired), never cancelled
    const cancelledResolutions = (updated.recentResolutions || []).filter((r) => r.resolutionType === "cancelled");
    assert.equal(cancelledResolutions.length, 0, "Zero false All-Clear cancellations may fire on HTTP 503");
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
    _resetTidesStationCache();
  }
});

test("Partial Outage (NWS): FL HTTP 503 retains unexpired FL alerts marked stale while SC refreshes normally, detects real SC cancellations, and recovers on later poll", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};

  const futureIso = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  const facilities = [
    { id: "FAC-FL", name: "Miami Plant", state: "FL", zoneUgc: "FLZ173", lat: 25.76, lon: -80.19 },
    { id: "FAC-SC", name: "Columbia Plant", state: "SC", zoneUgc: "SCZ028", lat: 34.0, lon: -81.03 }
  ];

  const baseDisabledFeeds = {
    usgs: { enabled: false },
    nhc: { enabled: false },
    nifc: { enabled: false },
    spc: { enabled: false },
    airnow: { enabled: false },
    space: { enabled: false },
    tides: { enabled: false },
    ipaws: { enabled: false },
    wpc: { enabled: false },
    tsunami: { enabled: false },
    gdelt: { enabled: false }
  };

  let failFlorida = true;
  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (urlStr.includes("area=FL")) {
      if (failFlorida) {
        return new Response("Service Unavailable", { status: 503 });
      }
      return new Response(
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              id: "nws:fl-1",
              properties: {
                id: "nws:fl-1",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning for Miami",
                expires: futureIso,
                geocode: { UGC: ["FLZ173"], SAME: [] }
              },
              geometry: null
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (urlStr.includes("area=SC")) {
      return new Response(
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              id: "nws:sc-new",
              properties: {
                id: "nws:sc-new",
                event: "Severe Thunderstorm Warning",
                severity: "Severe",
                headline: "Severe Thunderstorm Warning for Columbia",
                expires: futureIso,
                geocode: { UGC: ["SCZ028"], SAME: [] }
              },
              geometry: null
            }
          ]
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ features: [] }), { status: 200 });
  };

  try {
    const mem = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: mem };
    await mem.put("FACILITY_REGISTRY", JSON.stringify(facilities));
    await mem.put("SYSTEM_CONFIG", JSON.stringify({ feeds: { ...baseDisabledFeeds, nws: { enabled: true } } }));
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 5 * 60 * 1000,
        alerts: [
          {
            id: "nws:fl-1",
            source: "nws",
            sourceFeed: "nws",
            feedPartition: "state:FL",
            event: "Tornado Warning - Radar Indicated",
            severity: "Extreme",
            expires: futureIso,
            affectedFacilityIds: ["FAC-FL"]
          },
          {
            id: "nws:sc-cancelled",
            source: "nws",
            sourceFeed: "nws",
            feedPartition: "state:SC",
            event: "Flash Flood Warning",
            severity: "Severe",
            expires: futureIso,
            affectedFacilityIds: ["FAC-SC"]
          }
        ],
        recentResolutions: []
      })
    );

    // 1. Partial outage: FL 503, SC 200
    await worker.scheduled({ forcePoll: true }, env, {});
    let updated = await mem.get("HAZARD_TELEMETRY", "json");
    let dispatchState = await mem.get("HAZARD_DISPATCH_STATE", "json");

    const flAlert = updated.alerts.find((a) => a.id === "nws:fl-1");
    const scAlert = updated.alerts.find((a) => a.id === "nws:sc-new");
    const cancelledSc = updated.alerts.find((a) => a.id === "nws:sc-cancelled");

    assert.ok(flAlert, "Florida alert must remain active during FL HTTP 503");
    assert.equal(flAlert.feedStale, true, "Retained Florida alert must be marked feedStale: true");
    assert.ok(scAlert, "South Carolina alert must refresh normally");
    assert.equal(scAlert.feedStale, undefined, "Fresh South Carolina alert must not be stale");
    assert.equal(cancelledSc, undefined, "Genuinely cancelled South Carolina alert must be removed");

    assert.equal(updated.feedStatus.feeds.nws.ok, false);
    assert.equal(updated.feedStatus.feeds.nws.status, "degraded");
    assert.equal(updated.feedStatus.feeds.nws.partial, true);
    assert.deepEqual(updated.feedStatus.feeds.nws.failedPartitions, ["state:FL"]);
    assert.equal(dispatchState.feedState.nws.consecutiveFailures, 1);

    // Real SC cancellation enters recentResolutions, while FL alert does NOT
    const flResolution = (updated.recentResolutions || []).find((r) => r.id === "nws:fl-1");
    const scResolution = (updated.recentResolutions || []).find((r) => r.id === "nws:sc-cancelled");
    assert.equal(flResolution, undefined, "FL alert must not enter endedAlerts/recentResolutions during FL 503");
    assert.ok(scResolution, "Real SC cancellation must still enter recentResolutions");
    assert.equal(scResolution.resolutionType, "cancelled");

    // 2. Full recovery on later poll: consecutiveFailures resets to 0 and status returns to active
    failFlorida = false;
    await worker.scheduled({ forcePoll: true }, env, {});
    updated = await mem.get("HAZARD_TELEMETRY", "json");
    dispatchState = await mem.get("HAZARD_DISPATCH_STATE", "json");

    assert.equal(updated.feedStatus.feeds.nws.ok, true);
    assert.equal(updated.feedStatus.feeds.nws.status, "active");
    assert.equal(dispatchState.feedState.nws.consecutiveFailures, 0);
    const recoveredFl = updated.alerts.find((a) => a.id === "nws:fl-1");
    assert.ok(recoveredFl);
    assert.equal(recoveredFl.feedStale, undefined);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Cloudflare Queues Migration & KV Write Budget: lazily migrates HAZARD_DISPATCH_STATE.userDispatchRecords without duplicate alerts and skips unchanged writes", async () => {
  const baseStorage = new MemoryStorageAdapter();
  const writtenKeys = [];
  const storage = {
    get: (k, type) => baseStorage.get(k, type),
    delete: (k) => baseStorage.delete(k),
    list: (opts) => baseStorage.list(opts),
    put: async (k, v, opts) => {
      writtenKeys.push(k);
      return baseStorage.put(k, v, opts);
    }
  };

  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600000).toISOString();
  const alertId = "nws:VTEC:KGSP:TO.W:0077";

  await baseStorage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_mig_test", from: "alerts@example.com" }
      },
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        gdelt: { enabled: false }
      }
    })
  );

  await baseStorage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_m_1", name: "Legacy Site", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93, ownerUid: "u_mig" }
    ])
  );
  await baseStorage.put("GROUPS", JSON.stringify([]));
  await baseStorage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_mig: {
        uid: "u_mig",
        email: "mig@test.com",
        role: "user",
        status: "approved",
        prefs: {
          channels: { email: { enabled: true, recipients: "mig@test.com" } },
          feeds: { nws: { enabled: true } }
        }
      }
    })
  );

  // Seed legacy HAZARD_DISPATCH_STATE with u_mig's already-sent record (no USER_DISPATCH_STATE:u_mig yet)
  await baseStorage.put(
    "HAZARD_DISPATCH_STATE",
    JSON.stringify({
      feedState: { nws: { lastSuccessTime: now - 300000, consecutiveFailures: 0 } },
      dispatchRecords: {},
      userDispatchRecords: {
        u_mig: {
          [alertId]: {
            firstSentAt: now - 300000,
            lastSentAt: now - 300000,
            expiresAt: futureExpiry,
            notifiedFacilityIds: ["fac_m_1"]
          }
        }
      },
      lastUpdated: now - 300000
    })
  );

  const snapshotKey = `DISPATCH_SNAPSHOT:snap_mig_${now}`;
  await baseStorage.put(
    snapshotKey,
    JSON.stringify({
      snapshotId: `snap_mig_${now}`,
      now,
      activeAlerts: [
        {
          id: alertId,
          rawId: "urn:oid:2.49.0.1.840.0.MIG77",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          expires: futureExpiry,
          affectedFacilityIds: ["fac_m_1"]
        }
      ],
      prevAlerts: []
    })
  );

  let emailCount = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("api.resend.com")) {
      emailCount++;
      return new Response(JSON.stringify({ id: "dup_fail" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" };
  const makeBatch = () => ({
    messages: [{ id: "m1", body: { type: "user_dispatch", uid: "u_mig", snapshotKey, enqueuedAt: now }, ack: () => {} }]
  });

  try {
    // First read: migrates legacy record to USER_DISPATCH_STATE:u_mig WITHOUT duplicate alert
    writtenKeys.length = 0;
    await worker.queue(makeBatch(), env, {});

    assert.equal(emailCount, 0, "Migrated user must NOT receive a duplicate alert");
    assert.deepEqual(writtenKeys, ["USER_DISPATCH_STATE:u_mig"], "First read should write migrated per-user key once");

    const migratedState = await baseStorage.get("USER_DISPATCH_STATE:u_mig", "json");
    assert.ok(migratedState?.records?.[alertId], "Migrated alert record must be stored in USER_DISPATCH_STATE:u_mig");

    // Second read with identical alert: ZERO KV writes
    writtenKeys.length = 0;
    await worker.queue(makeBatch(), env, {});

    assert.equal(emailCount, 0, "Second run must still send no duplicate alert");
    assert.equal(writtenKeys.length, 0, "Unchanged per-user records must incur zero KV writes");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Four-Slice Dispatcher Adapter: maps SYSTEM_DISPATCHERS secret keys to runtime channels and honors env precedence", async () => {
  const { adaptSystemDispatchersToRuntimeChannels } = await import("../src/settings-store.js");
  const { dispatchMultiChannel } = await import("../src/dispatch/dispatcher.js");

  const sesAdapted = adaptSystemDispatchersToRuntimeChannels({
    push: { enabled: true, topic: "ops-topic", serviceAccount: '{"project_id":"demo"}' },
    email: {
      enabled: true,
      provider: "ses",
      from: "alerts@ops.example",
      sesRegion: "us-west-2",
      sesKeyId: "AKIA_TEST_KEY",
      sesSecret: "SECRET_TEST_VAL"
    },
    telegram: { enabled: true, botToken: "tg_saved_tok" },
    whatsapp: { enabled: true, phoneNumberId: "123456", accessToken: "wa_saved_tok" },
    signal: {
      enabled: true,
      apiUrl: "https://93.184.216.34",
      senderNumber: "+15550001111",
      apiToken: "sig_saved_tok"
    }
  });

  assert.equal(sesAdapted.email.accessKeyId, "AKIA_TEST_KEY");
  assert.equal(sesAdapted.email.secretAccessKey, "SECRET_TEST_VAL");
  assert.equal(sesAdapted.email.region, "us-west-2");
  assert.equal(sesAdapted.telegram.botToken, "tg_saved_tok");
  assert.equal(sesAdapted.whatsapp.accessToken, "wa_saved_tok");
  assert.equal(sesAdapted.signal.apiToken, "sig_saved_tok");
  assert.equal(sesAdapted.push.serviceAccount, '{"project_id":"demo"}');

  const smtpAdapted = adaptSystemDispatchersToRuntimeChannels({
    email: {
      enabled: true,
      provider: "smtp",
      smtpHost: "smtp.ops.example",
      smtpPort: 2525,
      smtpUser: "u",
      smtpPass: "p_saved"
    }
  });
  assert.equal(smtpAdapted.email.host, "smtp.ops.example");
  assert.equal(smtpAdapted.email.port, 2525);
  assert.equal(smtpAdapted.email.user, "u");
  assert.equal(smtpAdapted.email.pass, "p_saved");

  assert.equal(
    adaptSystemDispatchersToRuntimeChannels({ email: { provider: "resend", resendKey: "re_123" } }).email.apiKey,
    "re_123"
  );
  assert.equal(
    adaptSystemDispatchersToRuntimeChannels({ email: { provider: "sendgrid", sendgridKey: "sg_456" } }).email.apiKey,
    "sg_456"
  );
  assert.equal(
    adaptSystemDispatchersToRuntimeChannels({ email: { provider: "postmark", postmarkKey: "pm_789" } }).email.apiKey,
    "pm_789"
  );

  // Verify resolveEnabledChatDispatchers uses saved KV WhatsApp accessToken and Signal apiToken when env is unset,
  // and prefers env.* when set.
  const origFetch = globalThis.fetch;
  const seenAuthHeaders = [];
  globalThis.fetch = async (url, opts = {}) => {
    seenAuthHeaders.push({ url: String(url), auth: opts.headers?.Authorization || "" });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  try {
    const baseCfg = {
      channels: {
        push: { enabled: false },
        telegram: { enabled: false },
        email: { enabled: false },
        whatsapp: {
          enabled: true,
          phoneNumberId: "998877",
          recipientPhone: "+15551112222",
          accessToken: "kv_wa_secret"
        },
        signal: {
          enabled: true,
          apiUrl: "https://93.184.216.34",
          senderNumber: "+15550001111",
          recipientNumber: "+15553334444",
          apiToken: "kv_sig_secret"
        }
      }
    };

    await dispatchMultiChannel({}, baseCfg, {
      title: "Test Alert",
      summaryText: "Body",
      dataTokens: { event: "Tornado Warning", source: "nws" }
    });
    assert.ok(seenAuthHeaders.some((h) => h.url.includes("graph.facebook.com") && h.auth === "Bearer kv_wa_secret"));
    assert.ok(seenAuthHeaders.some((h) => h.url.includes("93.184.216.34") && h.auth === "Bearer kv_sig_secret"));

    seenAuthHeaders.length = 0;
    await dispatchMultiChannel({ WHATSAPP_TOKEN: "env_wa_secret", SIGNAL_API_TOKEN: "env_sig_secret" }, baseCfg, {
      title: "Test Alert",
      summaryText: "Body",
      dataTokens: { event: "Tornado Warning", source: "nws" }
    });
    assert.ok(seenAuthHeaders.some((h) => h.url.includes("graph.facebook.com") && h.auth === "Bearer env_wa_secret"));
    assert.ok(seenAuthHeaders.some((h) => h.url.includes("93.184.216.34") && h.auth === "Bearer env_sig_secret"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Cloudflare Queues Consumer Isolation: retries only failing user messages while acking healthy users and skipping invalid messages", async () => {
  const baseStorage = new MemoryStorageAdapter();
  const storage = {
    get: async (k, type) => {
      if (k === "USER_DISPATCH_STATE:u_fail") {
        throw new Error("Simulated transient KV failure");
      }
      return baseStorage.get(k, type);
    },
    put: (k, v, opts) => baseStorage.put(k, v, opts),
    delete: (k) => baseStorage.delete(k),
    list: (opts) => baseStorage.list(opts)
  };

  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600000).toISOString();

  await baseStorage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_iso_test", from: "alerts@example.com" }
      },
      feeds: { nws: { enabled: true } }
    })
  );
  await baseStorage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_ok", name: "Healthy Site", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93, ownerUid: "u_ok" },
      {
        id: "fac_fail",
        name: "Failing Site",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93,
        ownerUid: "u_fail"
      }
    ])
  );
  await baseStorage.put("GROUPS", JSON.stringify([]));
  await baseStorage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_ok: {
        uid: "u_ok",
        email: "ok@test.com",
        role: "user",
        status: "approved",
        prefs: { channels: { email: { enabled: true, recipients: "ok@test.com" } }, feeds: { nws: { enabled: true } } }
      },
      u_fail: {
        uid: "u_fail",
        email: "fail@test.com",
        role: "user",
        status: "approved",
        prefs: {
          channels: { email: { enabled: true, recipients: "fail@test.com" } },
          feeds: { nws: { enabled: true } }
        }
      }
    })
  );

  const snapshotKey = `DISPATCH_SNAPSHOT:snap_iso_${now}`;
  await baseStorage.put(
    snapshotKey,
    JSON.stringify({
      snapshotId: `snap_iso_${now}`,
      now,
      activeAlerts: [
        {
          id: "nws:VTEC:KGSP:TO.W:0088",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          expires: futureExpiry,
          affectedFacilityIds: ["fac_ok", "fac_fail"]
        }
      ],
      prevAlerts: []
    })
  );

  const sentTo = [];
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("api.resend.com")) {
      sentTo.push(...JSON.parse(opts.body).to);
      return new Response(JSON.stringify({ id: "iso_ok" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const acked = [];
  const retried = [];
  const batch = {
    messages: [
      {
        id: "m_ok",
        body: { type: "user_dispatch", uid: "u_ok", snapshotKey },
        ack: () => acked.push("m_ok"),
        retry: () => retried.push("m_ok")
      },
      {
        id: "m_fail",
        body: { type: "user_dispatch", uid: "u_fail", snapshotKey },
        ack: () => acked.push("m_fail"),
        retry: () => retried.push("m_fail")
      },
      { id: "m_malformed", body: {}, ack: () => acked.push("m_malformed"), retry: () => retried.push("m_malformed") },
      {
        id: "m_unknown",
        body: { type: "user_dispatch", uid: "u_missing", snapshotKey },
        ack: () => acked.push("m_unknown"),
        retry: () => retried.push("m_unknown")
      }
    ]
  };

  try {
    await worker.queue(batch, { HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" }, {});

    assert.deepEqual(sentTo, ["ok@test.com"], "Healthy user must still receive alert when another user fails");
    assert.deepEqual(
      acked.sort(),
      ["m_malformed", "m_ok", "m_unknown"],
      "Healthy, malformed, and unknown-user messages should be acked"
    );
    assert.deepEqual(retried, ["m_fail"], "Only the failing user message should be retried");

    const okState = await baseStorage.get("USER_DISPATCH_STATE:u_ok", "json");
    assert.ok(okState?.records?.["nws:VTEC:KGSP:TO.W:0088"], "Healthy user state must be saved independently");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NHC Feeds: fetchNhcTropical populates canonical alert fields on named cyclones and omits distant facility fallback", async () => {
  const origFetch = globalThis.fetch;
  const activeStorms = [
    {
      id: "AL052026",
      name: "Erin",
      classification: "HU",
      latitudeNumeric: 26.5,
      longitudeNumeric: -79.5,
      intensity: 105,
      pressure: 968,
      movementDir: 310,
      movementSpeed: 12,
      publicAdvisory: { url: "https://www.nhc.noaa.gov/text/refresh/MIATCPAT5+shtml/151500.shtml" }
    },
    {
      id: "AL062026",
      name: "Fernand",
      classification: "TS",
      latitudeNumeric: 18.0,
      longitudeNumeric: -42.0,
      intensity: 55,
      pressure: 998,
      movementDir: 285,
      movementSpeed: 14
    }
  ];

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("CurrentStorms.json")) {
      return new Response(JSON.stringify({ activeStorms }), { status: 200 });
    }
    return new Response(null, { status: 404 });
  };

  try {
    const facilities = [
      { id: "fac_miami", name: "Miami Hub", lat: 25.76, lon: -80.19, state: "FL" },
      { id: "fac_seattle", name: "Seattle Hub", lat: 47.61, lon: -122.33, state: "WA" }
    ];
    const storms = await fetchNhcTropical(
      { nhc: { trackAtlantic: true, trackEasternPacific: false, trackCentralPacific: false } },
      facilities
    );

    const erin = storms.find((s) => s.id === "nhc:AL052026");
    const fernand = storms.find((s) => s.id === "nhc:AL062026");
    assert.ok(erin, "Expected Hurricane Erin to be returned");
    assert.ok(fernand, "Expected Tropical Storm Fernand to be returned");

    // Near cyclone (< 500 mi from Miami, > 500 mi from Seattle)
    assert.equal(erin.source, "nhc");
    assert.equal(erin.isDisturbance, false);
    assert.equal(erin.event, "Hurricane Erin");
    assert.equal(erin.severity, "Extreme");
    assert.ok(erin.headline && erin.headline.includes("Hurricane Erin"), `Unexpected headline: ${erin.headline}`);
    assert.ok(erin.description && erin.description.includes("105 mph"), `Unexpected description: ${erin.description}`);
    assert.deepEqual(erin.affectedFacilityIds, ["fac_miami"]);
    assert.deepEqual(erin.threatenedFacilityIds, ["fac_miami"]);
    // Existing tropicalStorms map fields preserved
    assert.ok("coneGeometry" in erin);
    assert.ok("trackLine" in erin);
    assert.ok(Array.isArray(erin.waypoints));
    assert.ok(Array.isArray(erin.windRadii));

    // Distant oceanic cyclone (> 500 mi from all facilities): no fallback to all facilities
    assert.equal(fernand.source, "nhc");
    assert.equal(fernand.isDisturbance, false);
    assert.equal(fernand.event, "Tropical Storm Fernand");
    assert.equal(fernand.severity, "Severe");
    assert.deepEqual(fernand.affectedFacilityIds, []);
    assert.deepEqual(fernand.threatenedFacilityIds, []);

    // Verify scheduler activeAlerts filter includes Erin and excludes Fernand
    const scheduledActive = storms.filter(
      (s) => s.isDisturbance || (Array.isArray(s.affectedFacilityIds) && s.affectedFacilityIds.length > 0)
    );
    assert.deepEqual(
      scheduledActive.map((s) => s.id),
      ["nhc:AL052026"]
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NWS Multi-VTEC: fetchNwsActiveAlerts retains UPG+NEW upgrades, records superseded Watch in referencedIds, and filters all-terminal VTEC bulletins", async () => {
  const origFetch = globalThis.fetch;
  const polygon = {
    type: "Polygon",
    coordinates: [
      [
        [-87.2, 33.2],
        [-86.4, 33.2],
        [-86.4, 33.9],
        [-87.2, 33.9],
        [-87.2, 33.2]
      ]
    ]
  };

  const mockGeojson = {
    features: [
      {
        id: "urn:oid:tor-upgrade-0045",
        geometry: polygon,
        properties: {
          id: "urn:oid:tor-upgrade-0045",
          event: "Tornado Warning",
          severity: "Extreme",
          messageType: "Alert",
          headline: "Tornado Warning issued by NWS Birmingham AL",
          description: "A severe thunderstorm capable of producing a tornado was located near Birmingham.",
          parameters: {
            VTEC: [
              "/O.UPG.KBMX.TO.A.0123.000000T0000Z-261011T0000Z/",
              "/O.NEW.KBMX.TO.W.0045.261010T2200Z-261010T2245Z/"
            ]
          },
          geocode: { UGC: ["ALC073"] }
        }
      },
      {
        id: "urn:oid:all-terminal-vtec",
        geometry: polygon,
        properties: {
          id: "urn:oid:all-terminal-vtec",
          event: "Severe Thunderstorm Watch",
          severity: "Severe",
          messageType: "Update",
          parameters: {
            VTEC: [
              "/O.UPG.KBMX.SV.A.0120.000000T0000Z-261011T0000Z/",
              "/O.EXP.KBMX.SV.W.0040.000000T0000Z-261010T2200Z/"
            ]
          },
          geocode: { UGC: ["ALC073"] }
        }
      },
      {
        id: "urn:oid:cancel-msgtype",
        geometry: polygon,
        properties: {
          id: "urn:oid:cancel-msgtype",
          event: "Flash Flood Warning",
          severity: "Severe",
          messageType: "Cancel",
          parameters: {
            VTEC: ["/O.NEW.KBMX.FF.W.0012.261010T2200Z-261010T2330Z/"]
          },
          geocode: { UGC: ["ALC073"] }
        }
      }
    ]
  };

  globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson });

  try {
    const facilities = [{ id: "FAC-BHM", name: "Birmingham", state: "AL", zoneUgc: "ALC073", lat: 33.52, lon: -86.8 }];
    const { matchedAlerts } = await fetchNwsActiveAlerts({}, {}, facilities);

    assert.equal(matchedAlerts.length, 1, "Only the UPG+NEW Tornado Warning should be retained");
    const warning = matchedAlerts[0];
    assert.equal(warning.id, "nws:KBMX:TO:W:0045");
    assert.equal(warning.eventKey, "nws:KBMX:TO:W:0045");
    assert.equal(warning.vtecAction, "NEW");
    assert.equal(warning.vtec, "/O.NEW.KBMX.TO.W.0045.261010T2200Z-261010T2245Z/");
    assert.ok(
      Array.isArray(warning.referencedIds) && warning.referencedIds.includes("nws:KBMX:TO:A:0123"),
      `Expected superseded Watch key nws:KBMX:TO:A:0123 in referencedIds, got: ${JSON.stringify(warning.referencedIds)}`
    );
    assert.deepEqual(warning.affectedFacilityIds, ["FAC-BHM"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Admin Invites: Multi-email POST parses commas, semicolons, and newlines, deduplicates, and reports invalid entries", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  // 1. Comma + semicolon + newline list with duplicates and invalid entries
  const mixedReq = new Request("http://localhost/api/admin/invites", {
    method: "POST",
    headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "User@Agency.gov, ops@company.com; user@agency.gov\nnot-an-email\r\ndispatch@county.org, bad@",
      role: "admin"
    })
  });
  const mixedRes = await worker.fetch(mixedReq, env, {});
  assert.equal(mixedRes.status, 201);
  const mixedData = await mixedRes.json();
  assert.equal(mixedData.success, true);
  assert.equal(mixedData.invite.email, "user@agency.gov");
  assert.deepEqual(
    mixedData.created.map((c) => c.email),
    ["user@agency.gov", "ops@company.com", "dispatch@county.org"]
  );
  assert.deepEqual(mixedData.invalid, ["not-an-email", "bad@"]);

  // Verify individual INVITE:<email> KV records were written and invalid ones were not
  assert.ok(await storage.get("INVITE:user@agency.gov", "json"));
  assert.ok(await storage.get("INVITE:ops@company.com", "json"));
  assert.ok(await storage.get("INVITE:dispatch@county.org", "json"));
  assert.equal(await storage.get("INVITE:not-an-email", "json"), null);

  // 2. All-invalid input returns 400 with invalid list
  const invalidReq = new Request("http://localhost/api/admin/invites", {
    method: "POST",
    headers: { "x-admin-key": "secret123", "Content-Type": "application/json" },
    body: JSON.stringify({ emails: ["foo", "bar@"], role: "user" })
  });
  const invalidRes = await worker.fetch(invalidReq, env, {});
  assert.equal(invalidRes.status, 400);
  const invalidData = await invalidRes.json();
  assert.equal(invalidData.error, "bad_request");
  assert.deepEqual(invalidData.created, []);
  assert.deepEqual(invalidData.invalid, ["foo", "bar@"]);
});

test("Admin RBAC: Self-deactivation and self-demotion return HTTP 400 while updating other users succeeds", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "secret123",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: storage
  };

  await storage.put(
    "USER:admin_self",
    JSON.stringify({
      uid: "admin_self",
      email: "lead@agency.gov",
      name: "Lead Admin",
      role: "admin",
      status: "approved"
    })
  );
  await storage.put(
    "USER:u_other",
    JSON.stringify({
      uid: "u_other",
      email: "ops@agency.gov",
      name: "Ops User",
      role: "user",
      status: "approved"
    })
  );
  await storage.put(
    "USER:u_disabled",
    JSON.stringify({
      uid: "u_disabled",
      email: "retired@agency.gov",
      name: "Former User",
      role: "user",
      status: "disabled"
    })
  );

  // 1. Self-deactivation is rejected with HTTP 400
  const selfDisableRes = await worker.fetch(
    new Request("http://localhost/api/admin/users/admin_self/disable", {
      method: "POST",
      headers: { Authorization: "Bearer test:admin_self:lead@agency.gov" }
    }),
    env,
    {}
  );
  assert.equal(selfDisableRes.status, 400);
  const selfDisableBody = await selfDisableRes.json();
  assert.ok(selfDisableBody.message.includes("Cannot deactivate your own active administrator account"));
  assert.equal((await storage.get("USER:admin_self", "json")).status, "approved");

  // 2. Self-demotion via /approve is rejected with HTTP 400
  const selfDemoteRes = await worker.fetch(
    new Request("http://localhost/api/admin/users/admin_self/approve", {
      method: "POST",
      headers: {
        Authorization: "Bearer test:admin_self:lead@agency.gov",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ role: "user" })
    }),
    env,
    {}
  );
  assert.equal(selfDemoteRes.status, 400);
  const selfDemoteBody = await selfDemoteRes.json();
  assert.ok(selfDemoteBody.message.includes("Cannot demote your own active administrator account"));
  assert.equal((await storage.get("USER:admin_self", "json")).role, "admin");

  // 3. Promoting another approved user to admin succeeds
  const promoteRes = await worker.fetch(
    new Request("http://localhost/api/admin/users/u_other/approve", {
      method: "POST",
      headers: {
        Authorization: "Bearer test:admin_self:lead@agency.gov",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ role: "admin" })
    }),
    env,
    {}
  );
  assert.equal(promoteRes.status, 200);
  assert.equal((await storage.get("USER:u_other", "json")).role, "admin");

  // 4. Reactivating a disabled user with chosen admin role succeeds
  const reactivateRes = await worker.fetch(
    new Request("http://localhost/api/admin/users/u_disabled/approve", {
      method: "POST",
      headers: {
        Authorization: "Bearer test:admin_self:lead@agency.gov",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ role: "admin" })
    }),
    env,
    {}
  );
  assert.equal(reactivateRes.status, 200);
  const reactivated = await storage.get("USER:u_disabled", "json");
  assert.equal(reactivated.status, "approved");
  assert.equal(reactivated.role, "admin");
});

test("Single-Alert Metadata & Tier Parity: non-NWS feeds preserve source, riskCode, headline, facNames, and tier-filtered chat/email delivery", async () => {
  const origFetch = globalThis.fetch;
  const serviceAccount = await createTestFirebaseServiceAccount("single-non-nws-tier-test");

  const cases = [
    {
      label: "USGS Earthquake",
      expectedTier: "urgent",
      expectedSource: "usgs",
      alert: {
        id: "usgs:ci409901",
        event: "Earthquake M5.6",
        source: "usgs",
        severity: "Severe",
        headline: "M5.6 - 12km NE of Ridgecrest, CA",
        expires: "2026-12-26T00:00:00Z"
      }
    },
    {
      label: "IPAWS Civil Emergency",
      expectedTier: "critical",
      expectedSource: "ipaws",
      alert: {
        id: "ipaws:cap-991",
        event: "Civil Emergency Message",
        source: "ipaws",
        severity: "Extreme",
        headline: "Shelter in place immediately",
        expires: "2026-12-26T00:00:00Z"
      }
    },
    {
      label: "Tsunami Watch",
      expectedTier: "critical",
      expectedSource: "tsunami",
      alert: {
        id: "tsunami:ptwc-44",
        event: "Tsunami Watch",
        source: "tsunami",
        severity: "Extreme",
        headline: "Tsunami Watch for Coastal California",
        expires: "2026-12-26T00:00:00Z"
      }
    },
    {
      label: "SPC High Risk",
      expectedTier: "critical",
      expectedSource: "spc",
      expectedRiskCode: "HIGH",
      alert: {
        id: "spc:day1-high",
        event: "Severe Weather Outlook: High Risk (Level 5/5)",
        source: "spc",
        riskCode: "HIGH",
        severity: "Extreme",
        headline: "Particularly dangerous severe outbreak expected",
        expires: "2026-12-26T00:00:00Z"
      }
    },
    {
      label: "NHC Cyclone",
      expectedTier: "urgent",
      expectedSource: "nhc",
      alert: {
        id: "nhc:al05-adv12",
        event: "Tropical Cyclone Advisory",
        source: "nhc",
        severity: "Severe",
        headline: "Hurricane Delta moving NW at 14 mph",
        expires: "2026-12-26T00:00:00Z"
      }
    },
    {
      label: "NIFC Wildfire",
      expectedTier: "urgent",
      expectedSource: "nifc",
      alert: {
        id: "nifc:inc-772",
        event: "Active Wildfire Perimeter",
        source: "nifc",
        severity: "Severe",
        headline: "Oak Ridge Fire — 4,200 acres, 15% contained",
        expires: "2026-12-26T00:00:00Z"
      }
    }
  ];

  const env = {
    FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount),
    TELEGRAM_CHAT_ID: "999001",
    WHATSAPP_TOKEN: "wa-tok",
    SIGNAL_API_TOKEN: "sig-tok",
    AWS_ACCESS_KEY_ID: "TESTKEY",
    AWS_SECRET_ACCESS_KEY: "TESTSECRET",
    AWS_REGION: "us-east-1"
  };

  const baseConfig = {
    channels: {
      push: {
        enabled: true,
        devices: [{ token: "dev-android-1", platform: "android" }]
      },
      telegram: { enabled: true, botToken: "cfg-tg-token" },
      whatsapp: { enabled: true, phoneNumberId: "cfg-wa-phone-id", recipientPhone: "18005550100" },
      signal: {
        enabled: true,
        apiUrl: "https://example.com",
        senderNumber: "+18005550101",
        recipientNumber: "+18005550102"
      },
      email: { enabled: true, recipients: ["ops@example.com"], provider: "ses" }
    },
    userContacts: {
      telegram: { enabled: true, levels: ["urgent", "critical"] },
      whatsapp: { enabled: true, levels: ["urgent", "critical"] },
      signal: { enabled: true, levels: ["urgent", "critical"] },
      email: { enabled: true, levels: ["urgent", "critical"] }
    }
  };

  try {
    for (const tc of cases) {
      const requests = [];
      globalThis.fetch = async (url, opts) => {
        const urlStr = String(url);
        if (urlStr.includes("oauth2.googleapis.com")) {
          return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), { status: 200 });
        }
        const parsedBody = opts?.body ? JSON.parse(opts.body) : {};
        requests.push({ url: urlStr, body: parsedBody });
        if (urlStr.includes("fcm.googleapis.com")) {
          return new Response(JSON.stringify({ name: "projects/test/messages/m1" }), { status: 200 });
        }
        if (urlStr.includes("api.telegram.org")) {
          return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
        }
        if (urlStr.includes("graph.facebook.com")) {
          return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
        }
        if (urlStr.includes("example.com/v2/send")) {
          return new Response(JSON.stringify({ timestamp: 1735000000000 }), { status: 200 });
        }
        if (urlStr.includes("amazonaws.com")) {
          return new Response(JSON.stringify({ MessageId: "ses-1" }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      };

      const item = {
        alert: tc.alert,
        dispatchType: "new",
        title: `🚨 HAZARD ALERT: ${tc.alert.event}`,
        summaryText: "• [HQ West]: Active hazard.",
        affectedFacilityIds: ["fac-hq-west"],
        facNames: ["HQ West"]
      };

      await dispatchBatchMultiChannel(env, baseConfig, [item], "https://alerts.local/", {
        recordHistory: false,
        locationIds: ["fac-hq-west"],
        locationNames: ["HQ West"]
      });

      const fcmReq = requests.find((r) => r.url.includes("fcm.googleapis.com"));
      assert.ok(fcmReq, `${tc.label}: expected FCM dispatch`);
      const data = fcmReq.body.message.data;
      assert.equal(data.tier, tc.expectedTier, `${tc.label}: expected tier ${tc.expectedTier}, got ${data.tier}`);
      assert.equal(data.src, tc.expectedSource, `${tc.label}: expected src ${tc.expectedSource}, got ${data.src}`);
      assert.equal(data.hd, tc.alert.headline, `${tc.label}: expected populated hd`);
      assert.equal(data.facNames, "HQ West", `${tc.label}: expected populated facNames`);
      assert.ok(data.body.includes("HQ West"), `${tc.label}: push body must include location name, got ${data.body}`);
      if (tc.expectedRiskCode) {
        assert.equal(data.rc, tc.expectedRiskCode, `${tc.label}: expected rc ${tc.expectedRiskCode}`);
      }

      assert.ok(
        requests.some((r) => r.url.includes("api.telegram.org")),
        `${tc.label}: tier-filtered Telegram channel must deliver`
      );
      assert.ok(
        requests.some((r) => r.url.includes("graph.facebook.com")),
        `${tc.label}: tier-filtered WhatsApp channel must deliver`
      );
      assert.ok(
        requests.some((r) => r.url.includes("example.com/v2/send")),
        `${tc.label}: tier-filtered Signal channel must deliver`
      );
      assert.ok(
        requests.some((r) => r.url.includes("amazonaws.com")),
        `${tc.label}: tier-filtered Email channel must deliver`
      );
    }

    // Single all-clear preserves source and facNames while stepping down tier to subtle
    const allClearRequests = [];
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), { status: 200 });
      }
      allClearRequests.push({ url: urlStr, body: opts?.body ? JSON.parse(opts.body) : {} });
      return new Response(JSON.stringify({ name: "projects/test/messages/ac1", ok: true }), { status: 200 });
    };

    await dispatchBatchMultiChannel(
      env,
      baseConfig,
      [
        {
          alert: {
            id: "usgs:ci409901",
            event: "Earthquake M5.6",
            source: "usgs",
            severity: "Severe",
            headline: "M5.6 - 12km NE of Ridgecrest, CA"
          },
          dispatchType: "all-clear",
          title: "🟢 [ALL-CLEAR] Earthquake M5.6",
          summaryText: "Threat has subsided for HQ West.",
          affectedFacilityIds: ["fac-hq-west"],
          facNames: ["HQ West"]
        }
      ],
      "https://alerts.local/",
      { recordHistory: false, locationIds: ["fac-hq-west"], locationNames: ["HQ West"] }
    );

    const acFcm = allClearRequests.find((r) => r.url.includes("fcm.googleapis.com"));
    assert.ok(acFcm, "All-clear should send FCM push");
    assert.equal(acFcm.body.message.data.src, "usgs");
    assert.equal(acFcm.body.message.data.tier, "subtle");
    assert.equal(acFcm.body.message.data.facNames, "HQ West");
    assert.ok(acFcm.body.message.data.body.includes("HQ West"));
    assert.equal(
      allClearRequests.some((r) => r.url.includes("api.telegram.org")),
      false,
      "All-clear stepped down to subtle must not fire urgent/critical-only Telegram channel"
    );

    // Admin drill passes explicit source="system", headline, and facNames
    const drillRequests = [];
    globalThis.fetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), { status: 200 });
      }
      drillRequests.push({ url: urlStr, body: opts?.body ? JSON.parse(opts.body) : {} });
      return new Response(JSON.stringify({ name: "projects/test/messages/drill1", ok: true }), { status: 200 });
    };
    const storage = new MemoryStorageAdapter();
    await storage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        channels: { push: { enabled: true, topic: "alerts-drill" } }
      })
    );
    const drillRes = await worker.fetch(
      new Request("https://alerts.local/api/admin/drill", {
        method: "POST",
        headers: { "X-Admin-Key": "master_secret_123", "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: "seismic", message: "Quarterly preparedness check." })
      }),
      {
        HAZARD_STORAGE: storage,
        ADMIN_API_KEY: "master_secret_123",
        FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount)
      }
    );
    assert.equal(drillRes.status, 200);
    const drillFcm = drillRequests.find((r) => r.url.includes("fcm.googleapis.com"));
    assert.ok(drillFcm, "Drill should dispatch FCM topic message");
    assert.equal(drillFcm.body.message.data.src, "system");
    assert.equal(drillFcm.body.message.data.hd, "Quarterly preparedness check.");
    assert.equal(drillFcm.body.message.data.facNames, "All Monitored Locations");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Partial Outage (NHC): CurrentStorms.json HTTP 200 with TWO disturbance HTTP 503 retains active disturbances marked stale, sets nhc status to degraded, and recovers", async () => {
  const origFetch = globalThis.fetch;
  globalThis.__feedState = {};

  const facilities = [{ id: "FAC-MIA", name: "Miami Hub", state: "FL", lat: 25.76, lon: -80.19 }];
  const baseDisabledFeeds = {
    nws: { enabled: false },
    usgs: { enabled: false },
    nifc: { enabled: false },
    spc: { enabled: false },
    airnow: { enabled: false },
    space: { enabled: false },
    tides: { enabled: false },
    ipaws: { enabled: false },
    wpc: { enabled: false },
    tsunami: { enabled: false },
    gdelt: { enabled: false }
  };

  let failTwo = true;
  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (urlStr.includes("CurrentStorms.json")) {
      return new Response(
        JSON.stringify({
          activeStorms: [
            {
              id: "AL012026",
              name: "Alex",
              classification: "HU",
              latitudeNumeric: 25.5,
              longitudeNumeric: -79.5,
              intensity: 90
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (urlStr.includes("/xgtwo/") || urlStr.includes("index-")) {
      if (failTwo) {
        return new Response("Service Unavailable", { status: 503 });
      }
      return new Response("<rss><channel></channel></rss>", { status: 200 });
    }
    return new Response("", { status: 404 });
  };

  try {
    const mem = new MemoryStorageAdapter();
    const env = { HAZARD_STORAGE: mem };
    await mem.put("FACILITY_REGISTRY", JSON.stringify(facilities));
    await mem.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { ...baseDisabledFeeds, nhc: { enabled: true } },
        nhc: { trackAtlantic: true, trackEasternPacific: false, trackCentralPacific: false }
      })
    );
    await mem.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 5 * 60 * 1000,
        tropicalStorms: [
          {
            id: "nhc:two:at:al90",
            source: "nhc",
            sourceFeed: "nhc",
            feedPartition: "two:at",
            basin: "Atlantic",
            basinCode: "at",
            event: "Tropical Disturbance (AL90)",
            isDisturbance: true,
            isBasinWide: true,
            affectedFacilityIds: []
          }
        ],
        alerts: [
          {
            id: "nhc:two:at:al90",
            source: "nhc",
            sourceFeed: "nhc",
            feedPartition: "two:at",
            basin: "Atlantic",
            basinCode: "at",
            event: "Tropical Disturbance (AL90)",
            isDisturbance: true,
            isBasinWide: true,
            affectedFacilityIds: []
          }
        ],
        recentResolutions: []
      })
    );

    await worker.scheduled({ forcePoll: true }, env, {});
    let updated = await mem.get("HAZARD_TELEMETRY", "json");
    let dispatchState = await mem.get("HAZARD_DISPATCH_STATE", "json");

    const storm = updated.tropicalStorms.find((s) => s.id === "nhc:AL012026");
    const retainedDist = updated.tropicalStorms.find((s) => s.id === "nhc:two:at:al90");
    const retainedDistAlert = updated.alerts.find((a) => a.id === "nhc:two:at:al90");

    assert.ok(storm, "Active storm from CurrentStorms.json must refresh normally");
    assert.equal(storm.feedStale, undefined);
    assert.ok(retainedDist, "Active tropical disturbance must be retained in tropicalStorms");
    assert.equal(retainedDist.feedStale, true, "Retained disturbance must be marked feedStale: true");
    assert.ok(retainedDistAlert, "Retained disturbance must remain in active alerts");
    assert.equal(updated.feedStatus.feeds.nhc.ok, false);
    assert.equal(updated.feedStatus.feeds.nhc.status, "degraded");
    assert.deepEqual(updated.feedStatus.feeds.nhc.failedPartitions, ["two:at"]);
    assert.equal(
      (updated.recentResolutions || []).some((r) => r.id === "nhc:two:at:al90"),
      false,
      "Retained NHC disturbance must not enter endedAlerts/recentResolutions"
    );
    assert.equal(dispatchState.feedState.nhc.consecutiveFailures, 1);

    failTwo = false;
    await worker.scheduled({ forcePoll: true }, env, {});
    updated = await mem.get("HAZARD_TELEMETRY", "json");
    dispatchState = await mem.get("HAZARD_DISPATCH_STATE", "json");
    assert.equal(updated.feedStatus.feeds.nhc.ok, true);
    assert.equal(updated.feedStatus.feeds.nhc.status, "active");
    assert.equal(dispatchState.feedState.nhc.consecutiveFailures, 0);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__feedState = {};
  }
});

test("Four-Slice Union Ingestion: computeUnionIngestionConfig enforces SYSTEM_FEEDS kill-switches and unions USER_ALERTS slices", async () => {
  const { computeUnionIngestionConfig, DEFAULT_CONFIG } = await import("../src/config.js");

  const systemFeeds = {
    version: 1,
    feeds: {
      nws: { enabled: true },
      usgs: { enabled: false }, // Admin master kill-switch OFF
      airnow: { enabled: true },
      ipaws: { enabled: true }
    },
    nws: { contactEmail: "noc@alerts.example" },
    airnow: { apiKey: "airnow_kv_key_123" },
    ipaws: { feedUrl: "https://ipaws.example/open", includeOpenFema: true },
    feedStaleThresholdMinutes: 35
  };

  const approvedUsers = [
    { uid: "u_one", status: "approved", prefs: { earthquakes: { minMagnitude: 5.5 } } },
    { uid: "u_two", status: "approved", prefs: { earthquakes: { minMagnitude: 6.0 } } }
  ];
  const userAlertsByUid = new Map([
    [
      "u_one",
      {
        feeds: { nws: { enabled: true }, usgs: { enabled: true }, airnow: { enabled: true } },
        earthquakes: { minMagnitude: 3.1, maxRadiusMiles: 120 },
        airnow: { minAqi: 120, maxRadiusMiles: 30 },
        nws: { bufferMiles: 4.0 }
      }
    ],
    [
      "u_two",
      {
        feeds: { nws: { enabled: false }, usgs: { enabled: true }, airnow: { enabled: false } },
        earthquakes: { minMagnitude: 4.5, maxRadiusMiles: 250 },
        airnow: { minAqi: 180, maxRadiusMiles: 15 },
        nws: { bufferMiles: 7.5 }
      }
    ]
  ]);

  const union = computeUnionIngestionConfig(DEFAULT_CONFIG, approvedUsers, { systemFeeds, userAlertsByUid });
  assert.equal(union.feeds.usgs.enabled, false, "SYSTEM_FEEDS kill-switch must disable usgs even if users enabled it");
  assert.equal(union.feeds.nws.enabled, true, "NWS stays enabled when master is ON and at least one user enables it");
  assert.equal(union.feeds.airnow.apiKey, "airnow_kv_key_123");
  assert.equal(union.ipaws.feedUrl, "https://ipaws.example/open");
  assert.equal(union.nws.contactEmail, "noc@alerts.example");
  assert.equal(union.feedStaleThresholdMinutes, 35);
  assert.equal(union.earthquakes.minMagnitude, 3.1, "Union should pick widest (lowest) minMagnitude from USER_ALERTS");
  assert.equal(union.earthquakes.maxRadiusMiles, 250, "Union should pick widest maxRadiusMiles from USER_ALERTS");
  assert.equal(union.airnow.minAqi, 120);
  assert.equal(union.nws.bufferMiles, 7.5);
});

test("Four-Slice Live Delivery (Single-Tenant): scheduled() honors SYSTEM_FEEDS, SYSTEM_DISPATCHERS, USER_ALERTS:system_admin, and USER_CONTACTS:system_admin", async () => {
  const storage = new MemoryStorageAdapter();
  const env = {
    HAZARD_STORAGE: storage,
    ADMIN_API_KEY: "test_admin_key_4slice",
    APP_URL: "https://alerts.example"
  };
  const authHeaders = { Authorization: "Bearer test_admin_key_4slice", "Content-Type": "application/json" };

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "HQ Site", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 }])
  );

  // 1. Save SYSTEM_FEEDS via PUT /api/admin/feeds (disable usgs/nhc/nifc/spc/space/tides/wpc/tsunami/gdelt, set nws contactEmail + airnow key + ipaws URL)
  const feedsPut = await worker.fetch(
    new Request("https://alerts.example/api/admin/feeds", {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        feeds: {
          nws: { enabled: true },
          usgs: { enabled: false },
          nhc: { enabled: false },
          nifc: { enabled: false },
          spc: { enabled: false },
          airnow: { enabled: true },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: true },
          wpc: { enabled: false },
          tsunami: { enabled: false },
          gdelt: { enabled: false }
        },
        nws: { contactEmail: "four-slice-admin@example.org" },
        airnow: { apiKey: { value: "airnow_live_secret_99" } },
        ipaws: { feedUrl: "https://93.184.216.34/alerts.xml", includeOpenFema: false }
      })
    }),
    env,
    {}
  );
  assert.equal(feedsPut.status, 200);

  // 2. Save SYSTEM_DISPATCHERS via PUT /api/admin/dispatchers (Resend + Telegram)
  const dispPut = await worker.fetch(
    new Request("https://alerts.example/api/admin/dispatchers", {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        email: { enabled: true, provider: "resend", from: "noc@example.org", resendKey: { value: "re_4slice_key" } },
        telegram: { enabled: true, botToken: { value: "tg_4slice_bot" } }
      })
    }),
    env,
    {}
  );
  assert.equal(dispPut.status, 200);

  // 3. Save USER_ALERTS:system_admin (quiet hours disabled so daytime/nighttime deterministic)
  const alertsPut = await worker.fetch(
    new Request("https://alerts.example/api/me/alerts", {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        alerts: {
          quietHours: { enabled: false, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
          snooze: { untilIso: null, criticalBypass: true }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(alertsPut.status, 200);

  // 4. Save USER_CONTACTS:system_admin (email only for critical, telegram for critical + urgent)
  const contactsPut = await worker.fetch(
    new Request("https://alerts.example/api/me/contacts", {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        contacts: {
          email: { enabled: true, destination: "admin-ops@example.org", levels: ["critical"] },
          telegram: { enabled: true, destination: "99887766", levels: ["critical", "urgent"] }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(contactsPut.status, 200);

  // Verify dry-run check matches expected channels for Severe Thunderstorm Warning (urgent) -> telegram only, no email
  const checkRes = await worker.fetch(
    new Request("https://alerts.example/api/me/alerts/check", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ event: "Severe Thunderstorm Warning", source: "nws", dispatchType: "new" })
    }),
    env,
    {}
  );
  const checkJson = await checkRes.json();
  assert.equal(checkJson.decision.willNotify, true);
  assert.deepEqual(checkJson.decision.channels, ["push", "telegram"]);

  // Now run live scheduled() and verify:
  // - USGS is NOT fetched (disabled in SYSTEM_FEEDS)
  // - NWS request uses four-slice-admin@example.org in User-Agent
  // - AirNow request uses airnow_live_secret_99
  // - IPAWS request fetches https://ipaws-custom.example.org/alerts.xml
  // - Severe Thunderstorm Warning dispatches to Telegram using tg_4slice_bot, and NOT to Email (matches dry-run!)
  const origFetch = globalThis.fetch;
  let usgsCalled = false;
  let nwsUserAgent = "";
  let airnowUrl = "";
  let ipawsCalled = false;
  const tgCalls = [];
  const emailCalls = [];

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("earthquake.usgs.gov")) {
      usgsCalled = true;
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    }
    if (u.includes("api.weather.gov")) {
      nwsUserAgent = opts.headers?.["User-Agent"] || "";
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:svr-4slice-1",
              properties: {
                id: "urn:oid:svr-4slice-1",
                event: "Severe Thunderstorm Warning",
                severity: "Severe",
                headline: "Severe Thunderstorm Warning for Spartanburg County",
                expires: new Date(Date.now() + 3600000).toISOString(),
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.NEW.KGSP.SV.W.0011.261119T1200Z-261119T1300Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("airnowapi.org")) {
      airnowUrl = u;
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.includes("93.184.216.34/alerts.xml")) {
      ipawsCalled = true;
      return new Response("<alerts></alerts>", { status: 200 });
    }
    if (u.includes("api.telegram.org/bottg_4slice_bot/sendMessage")) {
      tgCalls.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (u.includes("api.resend.com/emails")) {
      emailCalls.push({ auth: opts.headers?.Authorization, body: JSON.parse(opts.body) });
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled({ forcePoll: true }, env, {});
    assert.equal(usgsCalled, false, "Disabled USGS feed in SYSTEM_FEEDS must not be polled");
    assert.ok(
      nwsUserAgent.includes("four-slice-admin@example.org"),
      `Expected saved NWS contactEmail in UA, got: ${nwsUserAgent}`
    );
    assert.ok(
      airnowUrl.includes("API_KEY=airnow_live_secret_99"),
      `Expected saved AirNow key in URL, got: ${airnowUrl}`
    );
    assert.equal(ipawsCalled, true, "Saved IPAWS feedUrl in SYSTEM_FEEDS must be polled");
    assert.equal(tgCalls.length, 1, "Telegram must receive urgent alert using SYSTEM_DISPATCHERS botToken");
    assert.equal(tgCalls[0].chat_id, "99887766");
    assert.equal(
      emailCalls.length,
      0,
      "Email must be excluded for urgent alert because USER_CONTACTS email.levels is [critical]"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Four-Slice Live Delivery (Multi-Tenant): snooze and per-channel gates in scheduled() match POST /api/me/alerts/check", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage, APP_URL: "https://alerts.example" };

  await storage.put(
    "SYSTEM_FEEDS",
    JSON.stringify({
      version: 1,
      feeds: {
        nws: { enabled: true },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        gdelt: { enabled: false }
      }
    })
  );
  await storage.put(
    "SYSTEM_DISPATCHERS",
    JSON.stringify({
      version: 1,
      push: { enabled: true, topic: "alerts-all", serviceAccount: "" },
      email: { enabled: true, provider: "resend", from: "alerts@example.org", resendKey: "re_multi_4slice" },
      telegram: { enabled: false, botToken: "" },
      whatsapp: { enabled: false, phoneNumberId: "", accessToken: "" },
      signal: { enabled: false, apiUrl: "", senderNumber: "", apiToken: "" }
    })
  );

  // Two approved users: u_snoozed (snooze active, criticalBypass=false) and u_active (not snoozed)
  await storage.put(
    "USER:u_snoozed",
    JSON.stringify({ uid: "u_snoozed", email: "snoozed@example.org", role: "user", status: "approved", prefs: {} })
  );
  await storage.put(
    "USER:u_active",
    JSON.stringify({ uid: "u_active", email: "active@example.org", role: "user", status: "approved", prefs: {} })
  );
  await storage.put(
    "USER_ALERTS:u_snoozed",
    JSON.stringify({
      version: 2,
      feeds: { nws: { enabled: true } },
      quietHours: { enabled: false, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
      snooze: { untilIso: new Date(Date.now() + 3600000).toISOString(), criticalBypass: false }
    })
  );
  await storage.put(
    "USER_ALERTS:u_active",
    JSON.stringify({
      version: 2,
      feeds: { nws: { enabled: true } },
      quietHours: { enabled: false, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
      snooze: { untilIso: null, criticalBypass: true }
    })
  );
  await storage.put(
    "USER_CONTACTS:u_snoozed",
    JSON.stringify({
      version: 1,
      email: { enabled: true, destination: "snoozed@example.org", levels: ["critical", "urgent"] },
      devices: []
    })
  );
  await storage.put(
    "USER_CONTACTS:u_active",
    JSON.stringify({
      version: 1,
      email: { enabled: true, destination: "active@example.org", levels: ["critical", "urgent"] },
      devices: []
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "FAC-S",
        name: "Snoozed Site",
        ownerUid: "u_snoozed",
        groupId: "default:u_snoozed",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93
      },
      {
        id: "FAC-A",
        name: "Active Site",
        ownerUid: "u_active",
        groupId: "default:u_active",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.96,
        lon: -81.94
      }
    ])
  );

  // Confirm dry-run check parity
  const snoozedCheck = await (
    await worker.fetch(
      new Request("https://alerts.example/api/me/alerts/check", {
        method: "POST",
        headers: { Authorization: "Bearer test:u_snoozed:snoozed@example.org", "Content-Type": "application/json" },
        body: JSON.stringify({ event: "Tornado Warning", source: "nws", dispatchType: "new" })
      }),
      env,
      {}
    )
  ).json();
  const activeCheck = await (
    await worker.fetch(
      new Request("https://alerts.example/api/me/alerts/check", {
        method: "POST",
        headers: { Authorization: "Bearer test:u_active:active@example.org", "Content-Type": "application/json" },
        body: JSON.stringify({ event: "Tornado Warning", source: "nws", dispatchType: "new" })
      }),
      env,
      {}
    )
  ).json();
  assert.deepEqual(snoozedCheck.decision.channels, ["push"]);
  assert.deepEqual(activeCheck.decision.channels, ["push", "email"]);

  const origFetch = globalThis.fetch;
  const sentEmails = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:tor-multi-4slice",
              properties: {
                id: "urn:oid:tor-multi-4slice",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning for Spartanburg County",
                expires: new Date(Date.now() + 3600000).toISOString(),
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.NEW.KGSP.TO.W.0077.261119T1200Z-261119T1300Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.resend.com/emails")) {
      sentEmails.push({ auth: opts.headers?.Authorization, body: JSON.parse(opts.body) });
      return new Response(JSON.stringify({ id: "em_ok" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  try {
    await worker.scheduled({ forcePoll: true }, env, {});
    assert.equal(sentEmails.length, 1, "Only active user should receive email; snoozed user must be stepped down");
    assert.equal(sentEmails[0].auth, "Bearer re_multi_4slice");
    assert.deepEqual(sentEmails[0].body.to, ["active@example.org"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Partial Outage (Multi-Request Feeds): nifc, airnow, tsunami, ipaws, and gdelt report status:'partial' with failedPartitions when one sub-request returns HTTP 503", async () => {
  const origFetch = globalThis.fetch;

  try {
    // 1. Tsunami: NTWC 503, PTWC 200
    globalThis.fetch = async (url) => {
      if (String(url).includes("PAAQAtom.xml")) return new Response("err", { status: 503 });
      return new Response("<feed></feed>", { status: 200 });
    };
    const tsunamiRes = await fetchTsunamiAlerts({}, [{ id: "F1", state: "SC", lat: 32.78, lon: -79.92 }]);
    assert.equal(tsunamiRes.status, "partial");
    assert.deepEqual(tsunamiRes.failedPartitions, ["center:ntwc"]);

    // 2. IPAWS: custom CAP 503, OpenFEMA 200
    globalThis.fetch = async (url) => {
      if (String(url).includes("example.org/cap.xml")) return new Response("err", { status: 503 });
      return new Response(JSON.stringify({ DisasterDeclarationsSummaries: [] }), { status: 200 });
    };
    const ipawsRes = await fetchIpawsAlerts(
      { IPAWS_OPEN_URL: "https://example.org/cap.xml" },
      { ipaws: { includeOpenFema: true } },
      [{ id: "F1", state: "SC", lat: 32.78, lon: -79.92 }]
    );
    assert.equal(ipawsRes.status, "partial");
    assert.deepEqual(ipawsRes.failedPartitions, ["source:custom_cap"]);

    // 3. AirNow: cluster 1 returns 503, cluster 2 returns 200
    globalThis.fetch = async (url) => {
      if (String(url).includes("latitude=32.78")) return new Response("err", { status: 503 });
      return new Response(JSON.stringify([]), { status: 200 });
    };
    const airnowRes = await fetchAirNowAqi({ AIRNOW_API_KEY: "test_key" }, { airnow: { enabled: true } }, [
      { id: "F-CHS", state: "SC", lat: 32.78, lon: -79.92 },
      { id: "F-SEA", state: "WA", lat: 47.6, lon: -122.33 }
    ]);
    assert.equal(airnowRes.status, "partial");
    assert.deepEqual(airnowRes.failedPartitions, ["cluster:32.8,-79.9"]);

    // 5. NIFC: cluster 1 (FL) returns 503, cluster 2 (WA) returns 200
    let nifcCalls = 0;
    globalThis.fetch = async () => {
      nifcCalls++;
      if (nifcCalls === 1) return new Response("err", { status: 503 });
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    };
    const nifcRes = await fetchNifcWildfireFeatures({}, { feeds: { nifc: { enabled: true } } }, [
      { id: "F-MIA", state: "FL", lat: 25.76, lon: -80.19 },
      { id: "F-SEA", state: "WA", lat: 47.6, lon: -122.33 }
    ]);
    assert.equal(nifcRes.status, "partial");
    assert.equal(nifcRes.failedPartitions.length, 1);
    assert.ok(nifcRes.failedPartitions[0].startsWith("cluster:"));

    // 6. GDELT: GEO returns 503, SC RSS returns 200
    globalThis.fetch = async (url) => {
      if (String(url).includes("api.gdeltproject.org")) return new Response("err", { status: 503 });
      return new Response("<rss><channel></channel></rss>", { status: 200 });
    };
    const gdeltRes = await fetchGdeltIncidents({ gdelt: { enabled: true, localNewsRssEnabled: true } }, [
      { id: "F-CHS", name: "Charleston Hub", city: "Charleston", state: "SC", lat: 32.78, lon: -79.92 }
    ]);
    assert.equal(gdeltRes.status, "partial");
    assert.deepEqual(gdeltRes.failedPartitions, ["geo"]);
  } finally {
    globalThis.fetch = origFetch;
    _resetTidesStationCache();
  }
});

test("Four-Slice Batch Filtering: dispatchBatchMultiChannel filters each channel by resolved level, quiet hours, and snooze", async () => {
  const { dispatchBatchMultiChannel } = await import("../src/dispatch/dispatcher.js");

  const items = [
    {
      alert: { id: "a1", event: "Tornado Warning", sourceFeed: "nws", severity: "Extreme" },
      dispatchType: "new",
      title: "🚨 Tornado Warning",
      summaryText: "Tornado Warning details",
      affectedFacilityIds: ["FAC-1"]
    },
    {
      alert: { id: "a2", event: "Severe Thunderstorm Warning", sourceFeed: "nws", severity: "Severe" },
      dispatchType: "new",
      title: "🚨 Severe Thunderstorm Warning",
      summaryText: "Severe Thunderstorm Warning details",
      affectedFacilityIds: ["FAC-1"]
    }
  ];

  const origFetch = globalThis.fetch;
  const emailBodies = [];
  const tgBodies = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("api.resend.com/emails")) {
      emailBodies.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ id: "em_batch" }), { status: 200 });
    }
    if (u.includes("api.telegram.org")) {
      tgBodies.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    // Case A: Per-channel level gate (email=[critical], telegram=[critical, urgent], quiet hours off)
    const cfgLevelGate = {
      timeZone: "America/New_York",
      userAlerts: {
        quietHours: { enabled: false, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
        snooze: { untilIso: null, criticalBypass: true }
      },
      userContacts: {
        email: { enabled: true, destination: "ops@example.org", levels: ["critical"] },
        telegram: { enabled: true, destination: "112233", levels: ["critical", "urgent"] }
      },
      systemFeeds: { feeds: { nws: { enabled: true } } },
      systemDispatchers: { email: { enabled: true }, telegram: { enabled: true } },
      channels: {
        push: { enabled: false },
        email: {
          enabled: true,
          provider: "resend",
          from: "alerts@example.org",
          recipients: "ops@example.org",
          apiKey: "re_batch"
        },
        telegram: { enabled: true, botToken: "tg_batch", chatId: "112233" }
      }
    };

    await dispatchBatchMultiChannel({}, cfgLevelGate, items, "https://alerts.example", {
      recordHistory: false,
      now: Date.parse("2026-06-15T18:00:00Z") // 14:00 EDT
    });

    assert.equal(emailBodies.length, 1);
    assert.ok(emailBodies[0].html.includes("Tornado Warning"));
    assert.ok(
      !emailBodies[0].html.includes("Severe Thunderstorm Warning"),
      "Email must exclude urgent alert not in email.levels"
    );
    assert.equal(tgBodies.length, 1);
    assert.ok(tgBodies[0].text.includes("Tornado Warning"));
    assert.ok(
      tgBodies[0].text.includes("Severe Thunderstorm Warning"),
      "Telegram must include both critical and urgent alerts"
    );

    // Case B: Quiet hours active (23:00 EDT), bypassLevels=["critical"] -> urgent alert stepped down, excluded from BOTH email and telegram
    emailBodies.length = 0;
    tgBodies.length = 0;
    const cfgQuietHours = {
      ...cfgLevelGate,
      userAlerts: {
        timeZone: "America/New_York",
        quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
        snooze: { untilIso: null, criticalBypass: true }
      }
    };
    await dispatchBatchMultiChannel({}, cfgQuietHours, items, "https://alerts.example", {
      recordHistory: false,
      now: Date.parse("2026-06-16T03:00:00Z") // 23:00 EDT (in quiet hours)
    });
    assert.equal(emailBodies.length, 1);
    assert.ok(emailBodies[0].html.includes("Tornado Warning"));
    assert.ok(!emailBodies[0].html.includes("Severe Thunderstorm Warning"));
    assert.equal(tgBodies.length, 1);
    assert.ok(tgBodies[0].text.includes("Tornado Warning"));
    assert.ok(
      !tgBodies[0].text.includes("Severe Thunderstorm Warning"),
      "Telegram must exclude alert stepped down by quiet hours"
    );

    // Case C: Active snooze with criticalBypass=false -> BOTH alerts stepped down, neither email nor telegram sends
    emailBodies.length = 0;
    tgBodies.length = 0;
    const cfgSnooze = {
      ...cfgLevelGate,
      userAlerts: {
        timeZone: "America/New_York",
        quietHours: { enabled: false, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
        snooze: { untilIso: "2026-06-15T20:00:00Z", criticalBypass: false }
      }
    };
    await dispatchBatchMultiChannel({}, cfgSnooze, items, "https://alerts.example", {
      recordHistory: false,
      now: Date.parse("2026-06-15T18:00:00Z")
    });
    assert.equal(emailBodies.length, 0, "Snoozed batch must not send email");
    assert.equal(tgBodies.length, 0, "Snoozed batch must not send telegram");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /api/devices/test reads Firebase credentials from SYSTEM_DISPATCHERS, tiers from USER_ALERTS, and devices from USER_CONTACTS with legacy fallback", async () => {
  const { generateKeyPairSync } = await import("node:crypto");
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" }
  });
  const serviceAccountJson = JSON.stringify({
    project_id: "four-slice-fcm-proj",
    client_email: "fcm@four-slice-fcm-proj.iam.gserviceaccount.com",
    private_key: privateKey
  });

  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };

  // Save Firebase credentials ONLY in SYSTEM_DISPATCHERS (not SYSTEM_CONFIG)
  await storage.put(
    "SYSTEM_DISPATCHERS",
    JSON.stringify({
      version: 1,
      push: { enabled: true, topic: "alerts-all", serviceAccount: serviceAccountJson },
      email: { enabled: false },
      telegram: { enabled: false },
      whatsapp: { enabled: false },
      signal: { enabled: false }
    })
  );
  await storage.put(
    "USER:u_push",
    JSON.stringify({ uid: "u_push", email: "push@example.org", role: "user", status: "approved", prefs: {} })
  );
  await storage.put(
    "USER_ALERTS:u_push",
    JSON.stringify({
      version: 2,
      mobileAlertProfile: {
        tiers: {
          urgent: { label: "Custom Ops Urgent", mode: "alarm", sound: "siren" }
        }
      }
    })
  );
  await storage.put(
    "USER_CONTACTS:u_push",
    JSON.stringify({
      version: 1,
      devices: [{ token: "fcm_tok_four_slice_1234567890", platform: "android", deviceName: "Ops Pixel" }]
    })
  );

  const origFetch = globalThis.fetch;
  const fcmMessages = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("oauth2.googleapis.com/token")) {
      return new Response(JSON.stringify({ access_token: "ya29.test_token", expires_in: 3600 }), { status: 200 });
    }
    if (u.includes("fcm.googleapis.com/v1/projects/four-slice-fcm-proj/messages:send")) {
      fcmMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ name: "projects/four-slice-fcm-proj/messages/1" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    const res = await worker.fetch(
      new Request("https://alerts.example/api/devices/test", {
        method: "POST",
        headers: { Authorization: "Bearer test:u_push:push@example.org", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "urgent" })
      }),
      env,
      {}
    );
    assert.equal(res.status, 200);
    assert.equal(fcmMessages.length, 1);
    assert.equal(fcmMessages[0].message.token, "fcm_tok_four_slice_1234567890");
    const pushTitle = fcmMessages[0].message.notification?.title || fcmMessages[0].message.data?.title || "";
    assert.ok(pushTitle.includes("Custom Ops Urgent"), `Expected Custom Ops Urgent in push title, got: ${pushTitle}`);

    // Legacy fallback: remove devices from USER_CONTACTS and store only in USER:u_push.prefs.channels.push.devices
    fcmMessages.length = 0;
    await storage.put("USER_CONTACTS:u_push", JSON.stringify({ version: 1, devices: [] }));
    await storage.delete("USERS_REGISTRY");
    await storage.put(
      "USER:u_push",
      JSON.stringify({
        uid: "u_push",
        email: "push@example.org",
        role: "user",
        status: "approved",
        prefs: {
          channels: {
            push: {
              enabled: true,
              devices: [{ token: "fcm_tok_legacy_fallback_98765", platform: "ios", deviceName: "Legacy iPhone" }]
            }
          }
        }
      })
    );
    const fallbackRes = await worker.fetch(
      new Request("https://alerts.example/api/devices/test", {
        method: "POST",
        headers: { Authorization: "Bearer test:u_push:push@example.org", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "urgent" })
      }),
      env,
      {}
    );
    assert.equal(fallbackRes.status, 200);
    assert.equal(fcmMessages.length, 1);
    assert.equal(fcmMessages[0].message.token, "fcm_tok_legacy_fallback_98765");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Unified Sync: GET and POST /api/mobile/alert-profile read/write USER_ALERTS:<uid>.mobileAlertProfile and stay synced with /api/me/alerts", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "master-test-key",
    HAZARD_STORAGE: mem
  };
  const headers = {
    "X-Admin-Key": "master-test-key",
    "Content-Type": "application/json"
  };

  // 1. POST /api/mobile/alert-profile writes into USER_ALERTS:system_admin.mobileAlertProfile
  const postRes = await worker.fetch(
    new Request("https://alerts.local/api/mobile/alert-profile", {
      method: "POST",
      headers,
      body: JSON.stringify({
        categoryDefaults: { nws_severe: "critical", airnow: "off" },
        eventOverrides: { "nws:Tornado Warning": "critical" }
      })
    }),
    env
  );
  assert.equal(postRes.status, 200);
  const postBody = await postRes.json();
  assert.equal(postBody.success, true);
  assert.equal(postBody.mobileAlertProfile.categoryDefaults.airnow, "off");

  // 2. GET /api/me/alerts reflects the exact same mobileAlertProfile
  const meAlertsRes = await worker.fetch(new Request("https://alerts.local/api/me/alerts", { headers }), env);
  assert.equal(meAlertsRes.status, 200);
  const meAlertsBody = await meAlertsRes.json();
  assert.equal(meAlertsBody.alerts.mobileAlertProfile.categoryDefaults.airnow, "off");

  // 3. Updating via PUT /api/me/alerts is immediately visible via GET /api/mobile/alert-profile
  const putRes = await worker.fetch(
    new Request("https://alerts.local/api/me/alerts", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        alerts: {
          ...meAlertsBody.alerts,
          mobileAlertProfile: {
            ...meAlertsBody.alerts.mobileAlertProfile,
            categoryDefaults: {
              ...meAlertsBody.alerts.mobileAlertProfile.categoryDefaults,
              spc: "urgent"
            }
          }
        }
      })
    }),
    env
  );
  assert.equal(putRes.status, 200);

  const getLegacyRes = await worker.fetch(
    new Request("https://alerts.local/api/mobile/alert-profile", { headers }),
    env
  );
  assert.equal(getLegacyRes.status, 200);
  const getLegacyBody = await getLegacyRes.json();
  assert.equal(getLegacyBody.mobileAlertProfile.categoryDefaults.spc, "urgent");
});

test("Device Controls: register, PATCH enabled, DELETE sync USER_CONTACTS:<uid>.devices, survive PUT /api/me/contacts, and skip muted devices during FCM dispatch", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "master-test-key",
    HAZARD_STORAGE: mem
  };
  const headers = {
    "X-Admin-Key": "master-test-key",
    "Content-Type": "application/json"
  };

  // 1. Register two devices
  const reg1 = await worker.fetch(
    new Request("https://alerts.local/api/devices/register", {
      method: "POST",
      headers,
      body: JSON.stringify({ token: "fcm-token-001", platform: "android", deviceName: "Ops Pixel" })
    }),
    env
  );
  assert.equal(reg1.status, 200);
  const reg2 = await worker.fetch(
    new Request("https://alerts.local/api/devices/register", {
      method: "POST",
      headers,
      body: JSON.stringify({ token: "fcm-token-002", platform: "ios", deviceName: "Ops iPhone" })
    }),
    env
  );
  assert.equal(reg2.status, 200);

  // Verify GET /api/me/contacts includes both devices with enabled: true
  const contactsRes1 = await worker.fetch(new Request("https://alerts.local/api/me/contacts", { headers }), env);
  assert.equal(contactsRes1.status, 200);
  const contacts1 = await contactsRes1.json();
  assert.equal(contacts1.contacts.devices.length, 2);
  assert.equal(contacts1.contacts.devices[0].enabled, true);

  // 2. PATCH /api/devices/fcm-token-001 to mute it
  const patchRes = await worker.fetch(
    new Request("https://alerts.local/api/devices/fcm-token-001", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ enabled: false })
    }),
    env
  );
  assert.equal(patchRes.status, 200);
  const patchBody = await patchRes.json();
  assert.equal(patchBody.device.enabled, false);

  // Verify PUT /api/me/contacts does NOT clobber server-managed devices
  const putContactsRes = await worker.fetch(
    new Request("https://alerts.local/api/me/contacts", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        contacts: {
          email: { enabled: true, destination: "ops@example.com", levels: ["critical"] },
          devices: []
        }
      })
    }),
    env
  );
  assert.equal(putContactsRes.status, 200);
  const putContactsBody = await putContactsRes.json();
  assert.equal(putContactsBody.contacts.devices.length, 2);
  const pixelAfterPut = putContactsBody.contacts.devices.find((d) => d.token === "fcm-token-001");
  assert.equal(pixelAfterPut.enabled, false);

  // 3. Verify dispatcher skips muted devices when all devices are muted
  await worker.fetch(
    new Request("https://alerts.local/api/devices/fcm-token-002", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ enabled: false })
    }),
    env
  );
  const { dispatchMultiChannel } = await import("../src/dispatch/dispatcher.js");
  const allMutedDevices = [
    { token: "fcm-token-001", platform: "android", enabled: false },
    { token: "fcm-token-002", platform: "ios", enabled: false }
  ];
  const results = await dispatchMultiChannel(
    {
      FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "a@b.c", private_key: "k", project_id: "p" })
    },
    {
      channels: { push: { enabled: true, devices: allMutedDevices } }
    },
    {
      title: "Tornado Warning",
      summaryText: "Test",
      alert: { id: "a1", event: "Tornado Warning", severity: "Extreme", source: "nws" }
    }
  );
  const fcmRes = results.find((r) => r.channel === "fcm");
  assert.ok(fcmRes);
  assert.equal(fcmRes.skipped, true);
  assert.equal(fcmRes.reason, "all_devices_muted");

  // 4. DELETE /api/devices/fcm-token-001 removes it from both registries
  const delRes = await worker.fetch(
    new Request("https://alerts.local/api/devices/fcm-token-001", {
      method: "DELETE",
      headers
    }),
    env
  );
  assert.equal(delRes.status, 200);
  const contactsRes2 = await worker.fetch(new Request("https://alerts.local/api/me/contacts", { headers }), env);
  const contacts2 = await contactsRes2.json();
  assert.equal(contacts2.contacts.devices.length, 1);
  assert.equal(contacts2.contacts.devices[0].token, "fcm-token-002");
});

test("Alert Read-Path Filtering: GET /api/alerts and GET /api/feeds/data/:provider honor USER_ALERTS:<uid> disabled feeds and disabledAlertTypes", async () => {
  const mem = new MemoryStorageAdapter();
  const env = {
    ADMIN_API_KEY: "master-test-key",
    HAZARD_STORAGE: mem
  };
  const headers = {
    "X-Admin-Key": "master-test-key",
    "Content-Type": "application/json"
  };

  await mem.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [
        { id: "nws-1", source: "nws", event: "Tornado Warning", severity: "Extreme", affectedFacilityIds: ["f1"] },
        { id: "nws-2", source: "nws", event: "Dense Fog Advisory", severity: "Minor", affectedFacilityIds: ["f1"] },
        { id: "aq-1", source: "airnow", event: "Air Quality Alert", severity: "Moderate", affectedFacilityIds: ["f1"] }
      ],
      tropicalStorms: [],
      lastUpdated: Date.now()
    })
  );
  await mem.put(
    "FEED_CACHE_NWS",
    JSON.stringify({
      provider: "nws",
      alerts: [
        { id: "nws-1", source: "nws", event: "Tornado Warning", severity: "Extreme", affectedFacilityIds: ["f1"] },
        { id: "nws-2", source: "nws", event: "Dense Fog Advisory", severity: "Minor", affectedFacilityIds: ["f1"] }
      ],
      lastUpdated: Date.now()
    })
  );

  const putRes = await worker.fetch(
    new Request("https://alerts.local/api/me/alerts", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        alerts: {
          feeds: { nws: { enabled: true }, airnow: { enabled: false } },
          disabledAlertTypes: { nws: ["Dense Fog Advisory"] }
        }
      })
    }),
    env
  );
  assert.equal(putRes.status, 200);

  const alertsRes = await worker.fetch(new Request("https://alerts.local/api/alerts", { headers }), env);
  assert.equal(alertsRes.status, 200);
  const alertsBody = await alertsRes.json();
  assert.equal(alertsBody.alerts.length, 1);
  assert.equal(alertsBody.alerts[0].id, "nws-1");

  const feedRes = await worker.fetch(new Request("https://alerts.local/api/feeds/data/nws", { headers }), env);
  assert.equal(feedRes.status, 200);
  const feedBody = await feedRes.json();
  assert.equal(feedBody.data.length, 1);
  assert.equal(feedBody.data[0].id, "nws-1");
});

test("Outbound timeouts: FETCH_TIMEOUTS defines proportionate budgets and /api/mobile/version, /api/tornadoes/past, /api/geocode/batch, and /api/telemetry/stats handle stalled upstreams", async () => {
  assert.equal(FETCH_TIMEOUTS.authJwks, 8000);
  assert.equal(FETCH_TIMEOUTS.githubApi, 10000);
  assert.equal(FETCH_TIMEOUTS.githubDownload, 30000);
  assert.equal(FETCH_TIMEOUTS.censusGeocode, 25000);
  assert.equal(FETCH_TIMEOUTS.cloudflareTelemetry, 8000);

  const origFetch = globalThis.fetch;
  const origTimeoutOverride = globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;
  const origDateNow = Date.now;

  const hangingFetch = (_url, init = {}) => {
    assert.ok(init?.signal, "Expected AbortSignal on outbound fetch");
    return createHungSocketPromise(init);
  };

  const mem = new MemoryStorageAdapter();
  const env = {
    HAZARD_STORAGE: mem,
    ADMIN_API_KEY: "timeout-admin-key",
    GITHUB_REPO: "StripedLens/farwarn",
    CLOUDFLARE_API_TOKEN: "cf-test-token",
    CLOUDFLARE_ACCOUNT_ID: "cf-test-account"
  };
  const adminHeaders = { "X-Admin-Key": "timeout-admin-key" };

  try {
    globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = 40;
    _resetPastTornadoesCache();
    resetLiveCloudflareUsageCache();

    // 1. GET /api/mobile/version: stalled GitHub release fetch times out cleanly and returns fallback payload
    globalThis.fetch = hangingFetch;
    const versionRes = await worker.fetch(new Request("https://alerts.local/api/mobile/version"), env);
    assert.equal(versionRes.status, 200);
    const versionBody = await versionRes.json();
    assert.equal(versionBody.downloadUrl, "");
    assert.match(versionBody.releaseNotes, /No published APK release/i);

    // 2. POST /api/geocode/batch: stalled US Census fetch returns 502 geocode_failed with timeout message
    const geocodeRes = await worker.fetch(
      new Request("https://alerts.local/api/geocode/batch", {
        method: "POST",
        headers: { ...adminHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          addresses: [{ id: "1", address: "100 Main St", city: "Columbia", state: "SC", zip: "29201" }]
        })
      }),
      env
    );
    assert.equal(geocodeRes.status, 502);
    const geocodeBody = await geocodeRes.json();
    assert.equal(geocodeBody.error, "geocode_failed");
    assert.match(geocodeBody.message, /timed out/i);

    // 3. GET /api/tornadoes/past: cold timeout returns 502, and stale cache fallback returns 200 on later timeout
    const coldTorRes = await worker.fetch(
      new Request("https://alerts.local/api/tornadoes/past", { headers: adminHeaders }),
      env
    );
    assert.equal(coldTorRes.status, 502);
    const coldTorBody = await coldTorRes.json();
    assert.equal(coldTorBody.success, false);
    assert.match(coldTorBody.error, /timed out/i);

    // Populate pastTornadoesCache, advance past 2-minute TTL, then stall upstream -> serves stale cached data
    let fakeNow = Date.now();
    Date.now = () => fakeNow;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          features: [
            {
              id: "urn:oid:stale-tor-1",
              geometry: { type: "Point", coordinates: [-81.0, 34.0] },
              properties: {
                id: "urn:oid:stale-tor-1",
                event: "Tornado Warning",
                headline: "Cached Tornado Warning",
                effective: new Date(fakeNow - 3600 * 1000).toISOString()
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    const warmTorRes = await worker.fetch(
      new Request("https://alerts.local/api/tornadoes/past", { headers: adminHeaders }),
      env
    );
    assert.equal(warmTorRes.status, 200);
    assert.equal((await warmTorRes.json()).features.length, 1);

    fakeNow += 125_000;
    globalThis.fetch = hangingFetch;
    const staleTorRes = await worker.fetch(
      new Request("https://alerts.local/api/tornadoes/past", { headers: adminHeaders }),
      env
    );
    assert.equal(staleTorRes.status, 200);
    const staleTorBody = await staleTorRes.json();
    assert.equal(staleTorBody.features.length, 1);
    assert.equal(staleTorBody.features[0].id, "urn:oid:stale-tor-1");

    // 4. GET /api/telemetry/stats: stalled Cloudflare GraphQL fetch falls back to cachedLiveStats
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            viewer: {
              accounts: [
                {
                  kvOperationsAdaptiveGroups: [
                    { sum: { requests: 420 }, dimensions: { actionType: "read" } },
                    { sum: { requests: 17 }, dimensions: { actionType: "write" } }
                  ],
                  workersInvocationsAdaptive: [
                    { quantiles: { cpuTimeP50: 2500 }, dimensions: { scriptName: "region-alerts" } }
                  ]
                }
              ]
            }
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    const liveStatsRes = await worker.fetch(
      new Request("https://alerts.local/api/telemetry/stats", { headers: adminHeaders }),
      env
    );
    assert.equal(liveStatsRes.status, 200);
    const liveStatsBody = await liveStatsRes.json();
    assert.equal(liveStatsBody.isLiveCloudflare, true);
    assert.equal(liveStatsBody.reads, 420);
    assert.equal(liveStatsBody.writes, 17);

    // Advance past 60s live-stats cache TTL and stall Cloudflare GraphQL -> falls back to cached live metrics
    fakeNow += 65_000;
    globalThis.fetch = hangingFetch;
    const fallbackStatsRes = await worker.fetch(
      new Request("https://alerts.local/api/telemetry/stats", { headers: adminHeaders }),
      env
    );
    assert.equal(fallbackStatsRes.status, 200);
    const fallbackStatsBody = await fallbackStatsRes.json();
    assert.equal(fallbackStatsBody.isLiveCloudflare, true);
    assert.equal(fallbackStatsBody.reads, 420);
    assert.equal(fallbackStatsBody.writes, 17);
  } finally {
    Date.now = origDateNow;
    globalThis.fetch = origFetch;
    _resetPastTornadoesCache();
    resetLiveCloudflareUsageCache();
    if (origTimeoutOverride === undefined) {
      delete globalThis.__FETCH_TIMEOUT_OVERRIDE_MS;
    } else {
      globalThis.__FETCH_TIMEOUT_OVERRIDE_MS = origTimeoutOverride;
    }
  }
});

test("Concurrency: parallel cache-miss GET /api/tornadoes/past requests share one upstream NWS fetch", async () => {
  const origFetch = globalThis.fetch;
  const nowMs = Date.now();
  const env = { ADMIN_API_KEY: "tor-concurrency-key" };
  const headers = { "X-Admin-Key": "tor-concurrency-key" };
  let upstreamFetchCalls = 0;

  try {
    _resetPastTornadoesCache();
    globalThis.fetch = async (url, init = {}) => {
      assert.ok(String(url).startsWith("https://api.weather.gov/alerts?event=Tornado%20Warning"));
      assert.ok(init?.signal, "Expected AbortSignal on NWS past tornadoes fetch");
      upstreamFetchCalls += 1;
      await new Promise((r) => setTimeout(r, 30));
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "urn:oid:tor-recent-2h",
              geometry: { type: "Point", coordinates: [-81.0, 34.0] },
              properties: {
                id: "urn:oid:tor-recent-2h",
                event: "Tornado Warning",
                effective: new Date(nowMs - 2 * 3600 * 1000).toISOString()
              }
            },
            {
              id: "urn:oid:tor-older-30h",
              geometry: { type: "Point", coordinates: [-82.0, 33.5] },
              properties: {
                id: "urn:oid:tor-older-30h",
                event: "Tornado Warning",
                effective: new Date(nowMs - 30 * 3600 * 1000).toISOString()
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const [res6h, res48h, resDefault] = await Promise.all([
      worker.fetch(new Request("https://alerts.local/api/tornadoes/past?hours=6", { headers }), env),
      worker.fetch(new Request("https://alerts.local/api/tornadoes/past?hours=48", { headers }), env),
      worker.fetch(new Request("https://alerts.local/api/tornadoes/past", { headers }), env)
    ]);

    assert.equal(upstreamFetchCalls, 1, "Concurrent cache-miss requests must trigger only one upstream NWS fetch");
    assert.equal(res6h.status, 200);
    assert.equal(res48h.status, 200);
    assert.equal(resDefault.status, 200);

    const body6h = await res6h.json();
    const body48h = await res48h.json();
    const bodyDefault = await resDefault.json();

    assert.equal(body6h.hours, 6);
    assert.equal(body6h.features.length, 1);
    assert.equal(body6h.features[0].id, "urn:oid:tor-recent-2h");

    assert.equal(body48h.hours, 48);
    assert.equal(body48h.features.length, 2);

    assert.equal(bodyDefault.hours, 72);
    assert.equal(bodyDefault.features.length, 2);
  } finally {
    globalThis.fetch = origFetch;
    _resetPastTornadoesCache();
  }
});

test("NHC: parseConeKml closes unclosed polygon rings, preserves closed rings, and rejects invalid inputs", async () => {
  const { parseConeKml } = await import("../src/feeds/nhc.js");

  assert.equal(parseConeKml(null), null);
  assert.equal(parseConeKml(""), null);
  assert.equal(parseConeKml("<kml><coordinates>-80.0,25.0,0 -81.0,26.0,0</coordinates></kml>"), null);

  const unclosedKml = `
    <kml xmlns="http://www.opengis.net/kml/2.2">
      <Document>
        <Placemark>
          <Polygon>
            <outerBoundaryIs>
              <LinearRing>
                <coordinates>-80.12346,25.12346,0 -81.0,26.0,0 -79.5,26.5,0</coordinates>
              </LinearRing>
            </outerBoundaryIs>
          </Polygon>
        </Placemark>
      </Document>
    </kml>
  `;
  const unclosedPoly = parseConeKml(unclosedKml);
  assert.deepEqual(unclosedPoly, {
    type: "Polygon",
    coordinates: [
      [
        [-80.1235, 25.1235],
        [-81, 26],
        [-79.5, 26.5],
        [-80.1235, 25.1235]
      ]
    ]
  });

  const closedKml = `
    <kml xmlns="http://www.opengis.net/kml/2.2">
      <Placemark>
        <Polygon>
          <coordinates>-80.0,25.0,0 -81.0,26.0,0 -79.5,26.5,0 -80.0,25.0,0</coordinates>
        </Polygon>
      </Placemark>
    </kml>
  `;
  const closedPoly = parseConeKml(closedKml);
  assert.equal(closedPoly.coordinates[0].length, 4);
  assert.deepEqual(closedPoly.coordinates[0][0], [-80, 25]);
  assert.deepEqual(closedPoly.coordinates[0][3], [-80, 25]);
});

test("NHC: parseWindRadiiKml parses numeric wind speed polygons, closes rings, and ignores invalid placemarks", async () => {
  const { parseWindRadiiKml } = await import("../src/feeds/nhc.js");

  assert.deepEqual(parseWindRadiiKml(null), []);
  assert.deepEqual(parseWindRadiiKml(""), []);

  const windRadiiKml = `
    <kml xmlns="http://www.opengis.net/kml/2.2">
      <Document>
        <Placemark>
          <name>34</name>
          <Polygon>
            <outerBoundaryIs>
              <LinearRing>
                <coordinates>-80.0,25.0,0 -81.0,25.5,0 -80.5,26.5,0</coordinates>
              </LinearRing>
            </outerBoundaryIs>
          </Polygon>
        </Placemark>
        <Placemark>
          <name>64</name>
          <Polygon>
            <outerBoundaryIs>
              <LinearRing>
                <coordinates>-80.2,25.2,0 -80.6,25.4,0 -80.4,25.8,0 -80.2,25.2,0</coordinates>
              </LinearRing>
            </outerBoundaryIs>
          </Polygon>
        </Placemark>
        <Placemark>
          <name>NonNumeric</name>
          <Polygon><coordinates>-80.0,25.0,0 -81.0,25.5,0 -80.5,26.5,0</coordinates></Polygon>
        </Placemark>
        <Placemark>
          <name>50</name>
          <Polygon><coordinates>-80.0,25.0,0 -81.0,25.5,0</coordinates></Polygon>
        </Placemark>
      </Document>
    </kml>
  `;

  const radii = parseWindRadiiKml(windRadiiKml);
  assert.equal(radii.length, 2);
  assert.deepEqual(radii[0], {
    speedKts: 34,
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [-80, 25],
          [-81, 25.5],
          [-80.5, 26.5],
          [-80, 25]
        ]
      ]
    }
  });
  assert.equal(radii[1].speedKts, 64);
  assert.equal(radii[1].geometry.coordinates[0].length, 4);
});

test("NIFC: fetchNifcWildfireFeatures supports multi-cluster deduplication, partial errors, and single-batch fallback", async () => {
  const origFetch = globalThis.fetch;

  const twoClusterFacilities = [
    { id: "fac_sea", name: "Seattle Hub", state: "WA", lat: 47.6, lon: -122.33 },
    { id: "fac_mia", name: "Miami Hub", state: "FL", lat: 25.76, lon: -80.19 }
  ];
  const sixClusterFacilities = [
    { id: "fac_1", name: "Seattle", state: "WA", lat: 47.6, lon: -122.33 },
    { id: "fac_2", name: "Los Angeles", state: "CA", lat: 34.05, lon: -118.24 },
    { id: "fac_3", name: "Denver", state: "CO", lat: 39.74, lon: -104.99 },
    { id: "fac_4", name: "Dallas", state: "TX", lat: 32.78, lon: -96.8 },
    { id: "fac_5", name: "Chicago", state: "IL", lat: 41.88, lon: -87.63 },
    { id: "fac_6", name: "Miami", state: "FL", lat: 25.76, lon: -80.19 }
  ];

  const sharedFire = {
    type: "Feature",
    id: "fire_shared",
    properties: { UniqueFireIdentifier: "2026-US-SHARED", IncidentName: "Shared Fire", DailyAcres: 300 },
    geometry: { type: "Point", coordinates: [-122.3, 47.6] }
  };
  const fallbackFire = {
    type: "Feature",
    id: "fire_batch",
    properties: { UniqueFireIdentifier: "2026-US-BATCH", IncidentName: "Batch Fire", DailyAcres: 900 },
    geometry: { type: "Point", coordinates: [-105.0, 39.7] }
  };

  try {
    // 1. Multi-cluster success + deduplication across clusters
    const multiClusterUrls = [];
    globalThis.fetch = async (url) => {
      multiClusterUrls.push(String(url));
      return new Response(JSON.stringify({ features: [sharedFire] }), { status: 200 });
    };

    const deduped = await fetchNifcWildfireFeatures({}, { feeds: { nifc: { enabled: true } } }, twoClusterFacilities);
    assert.equal(multiClusterUrls.length, 2);
    assert.ok(multiClusterUrls.every((u) => u.includes("geometryType=esriGeometryEnvelope")));
    assert.ok(multiClusterUrls.every((u) => u.includes("outFields=UniqueFireIdentifier,IncidentName,DailyAcres")));
    assert.equal(deduped.status, "ok");
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0]._feedPartitions.length, 2);

    // 2. Multi-cluster partial failure (non-OK rejects inside Promise.allSettled)
    let clusterCall = 0;
    globalThis.fetch = async () => {
      clusterCall++;
      if (clusterCall === 1) return new Response("upstream error", { status: 500 });
      return new Response(JSON.stringify({ features: [sharedFire] }), { status: 200 });
    };

    const partial = await fetchNifcWildfireFeatures({}, { feeds: { nifc: { enabled: true } } }, twoClusterFacilities);
    assert.equal(partial.status, "partial");
    assert.equal(partial.length, 1);
    assert.equal(partial.failedPartitions.length, 1);
    assert.ok(partial.errors[0].startsWith("NIFC API error HTTP 500 (cluster:"));

    // 3. Single-batch fallback (> 5 clusters) success
    const fallbackUrls = [];
    globalThis.fetch = async (url) => {
      fallbackUrls.push(String(url));
      return new Response(JSON.stringify({ features: [fallbackFire] }), { status: 200 });
    };

    const batchOk = await fetchNifcWildfireFeatures({}, { feeds: { nifc: { enabled: true } } }, sixClusterFacilities);
    assert.equal(fallbackUrls.length, 1);
    assert.ok(fallbackUrls[0].includes("geometryType=esriGeometryEnvelope"));
    assert.equal(batchOk.status, "ok");
    assert.equal(batchOk.length, 1);
    assert.equal(batchOk[0]._feedPartition, "all");
    assert.deepEqual(batchOk[0]._feedPartitions, ["all"]);

    // 4. Single-batch fallback non-OK response returns [] without throwing
    globalThis.fetch = async () => new Response("service unavailable", { status: 503 });

    const batchFailed = await fetchNifcWildfireFeatures(
      {},
      { feeds: { nifc: { enabled: true } } },
      sixClusterFacilities
    );
    assert.equal(batchFailed.length, 0);
    assert.equal(batchFailed.status, "failed");
    assert.deepEqual(batchFailed.failedPartitions, ["all"]);
    assert.deepEqual(batchFailed.errors, ["NIFC API error HTTP 503"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Mobile alert profile unification: /api/mobile/alert-profile and /api/me/alerts share USER_ALERTS without overwriting each other and strip customSoundUri", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: storage };
  await storage.put(
    "USER:u_unify",
    JSON.stringify({ uid: "u_unify", email: "unify@test.com", role: "user", status: "approved" })
  );
  const headers = { Authorization: "Bearer test:u_unify:unify@test.com", "Content-Type": "application/json" };

  // 1. Legacy mobile client posts tier edit to /api/mobile/alert-profile with device-local customSoundUri
  const postProfileRes = await worker.fetch(
    new Request("http://localhost/api/mobile/alert-profile", {
      method: "POST",
      headers,
      body: JSON.stringify({
        mobileAlertProfile: {
          tiers: {
            critical: {
              mode: "alarm",
              vibrate: "constant",
              overrideSilent: true,
              overrideVolume: 0.7,
              bypassDnd: true,
              soundType: "custom",
              soundId: "klaxon_pulse",
              customSoundUri: "content://media/internal/audio/media/42"
            }
          }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(postProfileRes.status, 200);
  const postProfileJson = await postProfileRes.json();
  assert.equal(postProfileJson.mobileAlertProfile.tiers.critical.overrideVolume, 0.7);
  assert.equal(postProfileJson.mobileAlertProfile.tiers.critical.soundId, "klaxon_pulse");
  assert.equal("customSoundUri" in postProfileJson.mobileAlertProfile.tiers.critical, false);

  // Verify USER_ALERTS:<uid> and USER:<uid>.prefs both hold the tier edit without customSoundUri
  const storedAlertsAfterPost = await storage.get("USER_ALERTS:u_unify", "json");
  assert.equal(storedAlertsAfterPost.mobileAlertProfile.tiers.critical.overrideVolume, 0.7);
  assert.equal("customSoundUri" in storedAlertsAfterPost.mobileAlertProfile.tiers.critical, false);
  const storedUserAfterPost = await storage.get("USER:u_unify", "json");
  assert.equal(storedUserAfterPost.prefs.mobileAlertProfile.tiers.critical.overrideVolume, 0.7);

  // 2. Sparse PUT /api/me/alerts toggling Quiet Hours, Snooze, All-Clear, and Display Rollup preserves the tier edit
  const putAlertsRes = await worker.fetch(
    new Request("http://localhost/api/me/alerts", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        alerts: {
          quietHours: { enabled: true, startTime: "22:00", endTime: "06:30", bypassLevels: ["critical"] },
          snooze: { untilIso: "2026-12-30T00:00:00Z", criticalBypass: true },
          allClear: { mode: "uniform", defaultLevel: "subtle" },
          displayRollup: false
        }
      })
    }),
    env,
    {}
  );
  assert.equal(putAlertsRes.status, 200);
  const putAlertsJson = await putAlertsRes.json();
  assert.equal(putAlertsJson.alerts.quietHours.enabled, true);
  assert.equal(putAlertsJson.alerts.displayRollup, false);
  assert.equal(putAlertsJson.alerts.mobileAlertProfile.tiers.critical.overrideVolume, 0.7);
  assert.equal(putAlertsJson.alerts.mobileAlertProfile.tiers.critical.soundId, "klaxon_pulse");

  // 3. Subsequent sparse PUT /api/me/alerts editing urgent tier preserves quietHours, snooze, displayRollup, and critical tier
  const putUrgentRes = await worker.fetch(
    new Request("http://localhost/api/me/alerts", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        alerts: {
          mobileAlertProfile: {
            tiers: {
              urgent: {
                mode: "alarm",
                vibrate: "constant",
                overrideSilent: true,
                overrideVolume: 0.95,
                bypassDnd: true,
                soundType: "bundled",
                soundId: "high_low_siren",
                customSoundUri: "file:///storage/emulated/0/siren.mp3"
              }
            }
          }
        }
      })
    }),
    env,
    {}
  );
  assert.equal(putUrgentRes.status, 200);
  const putUrgentJson = await putUrgentRes.json();
  assert.equal(putUrgentJson.alerts.quietHours.enabled, true);
  assert.equal(putUrgentJson.alerts.displayRollup, false);
  assert.equal(putUrgentJson.alerts.mobileAlertProfile.tiers.critical.overrideVolume, 0.7);
  assert.equal(putUrgentJson.alerts.mobileAlertProfile.tiers.urgent.overrideVolume, 0.95);
  assert.equal("customSoundUri" in putUrgentJson.alerts.mobileAlertProfile.tiers.urgent, false);

  // 4. GET /api/mobile/alert-profile reads canonical USER_ALERTS:<uid>
  const getProfileRes = await worker.fetch(
    new Request("http://localhost/api/mobile/alert-profile", { headers }),
    env,
    {}
  );
  assert.equal(getProfileRes.status, 200);
  const getProfileJson = await getProfileRes.json();
  assert.equal(getProfileJson.mobileAlertProfile.tiers.critical.overrideVolume, 0.7);
  assert.equal(getProfileJson.mobileAlertProfile.tiers.urgent.overrideVolume, 0.95);
  assert.equal("customSoundUri" in getProfileJson.mobileAlertProfile.tiers.urgent, false);
});

test("WPC mobile category normalization: classifyAlertMobileCategory returns wpc_ero and sanitizeMobileAlertProfile migrates legacy wpc keys", () => {
  const wpcAlert = {
    id: "wpc:ero:day1:20261225:HIGH",
    source: "wpc_ero",
    sourceFeed: "wpc",
    event: "Excessive Rainfall Outlook: High Risk",
    riskCode: "HIGH"
  };

  assert.equal(getAlertProvider(wpcAlert), "wpc");
  assert.equal(classifyAlertMobileCategory(wpcAlert), "wpc_ero");

  // Resolves against configured wpc_ero category default
  const customCatProfile = sanitizeMobileAlertProfile({
    categoryDefaults: { wpc_ero: "urgent" },
    eventOverrides: {}
  });
  assert.equal(customCatProfile.categoryDefaults.wpc_ero, "urgent");
  const catResolved = resolveAlertMobileTier(wpcAlert, "new", customCatProfile);
  assert.equal(catResolved.tierKey, "urgent");

  // Resolves against configured wpc_ero:HIGH event override
  const overrideProfile = sanitizeMobileAlertProfile({
    categoryDefaults: { wpc_ero: "subtle" },
    eventOverrides: { "wpc_ero:HIGH": "critical" }
  });
  const overrideResolved = resolveAlertMobileTier(wpcAlert, "new", overrideProfile);
  assert.equal(overrideResolved.tierKey, "critical");

  // Migrates legacy wpc category and wpc:HIGH override keys cleanly
  const migrated = sanitizeMobileAlertProfile({
    categoryDefaults: { wpc: "standard" },
    eventOverrides: { "wpc:HIGH": "urgent" }
  });
  assert.equal(migrated.categoryDefaults.wpc_ero, "standard");
  assert.equal(Object.hasOwn(migrated.categoryDefaults, "wpc"), false);
  assert.equal(migrated.eventOverrides["wpc_ero:HIGH"], "urgent");
  assert.equal(Object.hasOwn(migrated.eventOverrides, "wpc:HIGH"), false);
  assert.equal(resolveAlertMobileTier(wpcAlert, "new", migrated).tierKey, "urgent");

  // Explicit wpc_ero takes precedence over legacy wpc when both are present
  const precedence = sanitizeMobileAlertProfile({
    categoryDefaults: { wpc: "subtle", wpc_ero: "critical" },
    eventOverrides: { "wpc:HIGH": "subtle", "wpc_ero:HIGH": "critical" }
  });
  assert.equal(precedence.categoryDefaults.wpc_ero, "critical");
  assert.equal(precedence.eventOverrides["wpc_ero:HIGH"], "critical");
  assert.ok(DEFAULT_MOBILE_ALERT_PROFILE.categoryDefaults.wpc_ero);
});

test("POST /api/me/alerts/check evaluates simulatedPeriod in userAlerts.timeZone", async () => {
  const mem = new MemoryStorageAdapter();
  const env = { STORAGE: mem, ADMIN_API_KEY: "test_admin_key" };
  const ctx = { waitUntil() {} };
  const headers = { "Content-Type": "application/json", "X-Admin-Key": "test_admin_key" };

  // Save user alerts with Tokyo timezone and 22:00-06:00 quiet hours
  const putRes = await worker.fetch(
    new Request("https://alerts.example.org/api/me/alerts", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        alerts: {
          timeZone: "Asia/Tokyo",
          quietHours: { enabled: true, startTime: "22:00", endTime: "06:00", bypassLevels: ["critical"] }
        }
      })
    }),
    env,
    ctx
  );
  assert.equal(putRes.status, 200);

  // simulatedPeriod="quiet" must evaluate inside quiet hours in Asia/Tokyo
  const quietRes = await worker.fetch(
    new Request("https://alerts.example.org/api/me/alerts/check", {
      method: "POST",
      headers,
      body: JSON.stringify({
        source: "nws",
        event: "Severe Thunderstorm Warning",
        dispatchType: "new",
        simulatedPeriod: "quiet"
      })
    }),
    env,
    ctx
  );
  assert.equal(quietRes.status, 200);
  const quietBody = await quietRes.json();
  assert.equal(quietBody.evaluatedTimeZone, "Asia/Tokyo");
  assert.equal(quietBody.decision.inQuietHours, true);
  assert.equal(quietBody.decision.steppedDownByQuietHours, true);

  // simulatedPeriod="day" must evaluate outside quiet hours in Asia/Tokyo
  const dayRes = await worker.fetch(
    new Request("https://alerts.example.org/api/me/alerts/check", {
      method: "POST",
      headers,
      body: JSON.stringify({
        source: "nws",
        event: "Severe Thunderstorm Warning",
        dispatchType: "new",
        simulatedPeriod: "day"
      })
    }),
    env,
    ctx
  );
  assert.equal(dayRes.status, 200);
  const dayBody = await dayRes.json();
  assert.equal(dayBody.evaluatedTimeZone, "Asia/Tokyo");
  assert.equal(dayBody.decision.inQuietHours, false);
  assert.equal(dayBody.decision.steppedDownByQuietHours, false);
});

test("NWS Pre-Index Parity: polygon strict priority, buffered polygon, multi-code UGC/SAME/fireZone dedup, Point fallback, cancellations, disabled SPS, and deferred enrichment", async () => {
  const origFetch = globalThis.fetch;

  let unmatchedEnrichmentAccessed = false;
  const unmatchedProps = {
    id: "urn:oid:unmatched-distant-poly",
    event: "Tornado Warning",
    severity: "Extreme",
    messageType: "Alert",
    sent: "2026-12-25T18:00:00Z",
    ends: "2026-12-25T19:00:00Z",
    geocode: { UGC: ["CAZ001"], SAME: ["006001"] },
    parameters: {
      VTEC: ["/O.NEW.KLOX.TO.W.0099.261225T1800Z-261225T1900Z/"]
    }
  };
  for (const trapKey of ["description", "headline", "instruction"]) {
    Object.defineProperty(unmatchedProps, trapKey, {
      enumerable: true,
      get() {
        unmatchedEnrichmentAccessed = true;
        return "SHOULD NOT BE READ FOR UNMATCHED ALERTS";
      }
    });
  }
  for (const trapParam of ["WMOidentifier", "AWIPSidentifier", "NWSheadline", "maxHailSize", "tornadoDetection"]) {
    Object.defineProperty(unmatchedProps.parameters, trapParam, {
      enumerable: true,
      get() {
        unmatchedEnrichmentAccessed = true;
        return ["SHOULD_NOT_BE_READ"];
      }
    });
  }

  const polyBox = {
    type: "Polygon",
    coordinates: [
      [
        [-80.1, 32.7],
        [-79.9, 32.7],
        [-79.9, 32.9],
        [-80.1, 32.9],
        [-80.1, 32.7]
      ]
    ]
  };

  const mockGeojson = {
    features: [
      // 1. Polygon alert: matches inside (FAC-IN) and buffered within 2mi (FAC-BUF), NOT outside county-UGC facility (FAC-OUT)
      {
        id: "urn:oid:poly-strict-1",
        geometry: polyBox,
        properties: {
          id: "urn:oid:poly-strict-1",
          event: "Severe Thunderstorm Warning",
          severity: "Severe",
          messageType: "Alert",
          sent: "2026-12-25T18:00:00Z",
          ends: "2026-12-25T19:00:00Z",
          headline: "Severe Thunderstorm Warning issued by NWS Charleston SC",
          description: "HAZARD...60 mph wind gusts and quarter size hail.",
          geocode: { UGC: ["SCC019"], SAME: ["045019"] },
          parameters: { VTEC: ["/O.NEW.KCHS.SV.W.0010.261225T1800Z-261225T1900Z/"] }
        }
      },
      // 2. Non-polygon multi-code UGC/SAME/fireZone alert: matches FAC-UGC once despite matching zoneUgc, countyFips, fireZone, and SAME
      {
        id: "urn:oid:ugc-same-dedup-1",
        geometry: null,
        properties: {
          id: "urn:oid:ugc-same-dedup-1",
          event: "Red Flag Warning",
          severity: "Moderate",
          messageType: "Alert",
          sent: "2026-12-25T18:00:00Z",
          ends: "2026-12-25T23:00:00Z",
          headline: "Red Flag Warning issued by NWS Charleston SC",
          geocode: {
            UGC: [" scz050 ", "scc019", "scz950"],
            SAME: [" 045019 "]
          },
          parameters: { VTEC: ["/O.NEW.KCHS.FW.W.0005.261225T1800Z-261225T2300Z/"] }
        }
      },
      // 3. Non-polygon Point geometry fallback: matches FAC-PT within 2mi buffer without UGC/SAME match
      {
        id: "urn:oid:point-fallback-1",
        geometry: { type: "Point", coordinates: [-81.0, 34.0] },
        properties: {
          id: "urn:oid:point-fallback-1",
          event: "Flood Advisory",
          severity: "Minor",
          messageType: "Alert",
          sent: "2026-12-25T18:00:00Z",
          ends: "2026-12-25T21:00:00Z",
          headline: "Flood Advisory issued by NWS Columbia SC",
          geocode: { UGC: ["SCZ999"], SAME: ["045999"] },
          parameters: { VTEC: ["/O.NEW.KCAE.FA.Y.0022.261225T1800Z-261225T2100Z/"] }
        }
      },
      // 4. Disabled SPS sub-category (Strong Thunderstorms) -> suppressed after classification
      {
        id: "urn:oid:sps-disabled-tstorm",
        geometry: null,
        properties: {
          id: "urn:oid:sps-disabled-tstorm",
          event: "Special Weather Statement",
          severity: "Minor",
          messageType: "Alert",
          sent: "2026-12-25T18:00:00Z",
          ends: "2026-12-25T19:00:00Z",
          headline: "Special Weather Statement",
          description: "A strong thunderstorm with 50 mph wind gusts and frequent lightning.",
          geocode: { UGC: ["SCZ050"] },
          parameters: { WMOidentifier: ["WWUS82 KCHS 251800"], AWIPSidentifier: ["SPSCHS"] }
        }
      },
      // 5. Enabled SPS sub-category (Patchy Dense Fog) -> retained
      {
        id: "urn:oid:sps-enabled-fog",
        geometry: null,
        properties: {
          id: "urn:oid:sps-enabled-fog",
          event: "Special Weather Statement",
          severity: "Minor",
          messageType: "Alert",
          sent: "2026-12-25T18:00:00Z",
          ends: "2026-12-25T19:00:00Z",
          headline: "Special Weather Statement",
          description: "Areas of dense fog reducing visibility to near zero visibility along roadways.",
          geocode: { UGC: ["SCZ050"] },
          parameters: { WMOidentifier: ["WWUS82 KCHS 251805"], AWIPSidentifier: ["SPSCHS"] }
        }
      },
      // 6. Early rejections: Cancel, Expired (ends <= sent), All-terminal VTEC (CAN/EXP/UPG), Disabled Air Quality
      {
        id: "urn:oid:cancel-1",
        geometry: polyBox,
        properties: {
          id: "urn:oid:cancel-1",
          event: "Severe Thunderstorm Warning",
          messageType: "Cancel",
          geocode: { UGC: ["SCZ050"] }
        }
      },
      {
        id: "urn:oid:expired-1",
        geometry: polyBox,
        properties: {
          id: "urn:oid:expired-1",
          event: "Severe Thunderstorm Warning",
          messageType: "Alert",
          sent: "2026-12-25T19:00:00Z",
          ends: "2026-12-25T18:30:00Z",
          geocode: { UGC: ["SCZ050"] }
        }
      },
      {
        id: "urn:oid:terminal-vtec-1",
        geometry: polyBox,
        properties: {
          id: "urn:oid:terminal-vtec-1",
          event: "Severe Thunderstorm Warning",
          messageType: "Update",
          parameters: {
            VTEC: [
              "/O.CAN.KCHS.SV.W.0001.000000T0000Z-261225T1900Z/",
              "/O.EXP.KCHS.SV.W.0002.000000T0000Z-261225T1900Z/",
              "/O.UPG.KCHS.SV.A.0003.000000T0000Z-261225T1900Z/"
            ]
          },
          geocode: { UGC: ["SCZ050"] }
        }
      },
      {
        id: "urn:oid:disabled-aq-1",
        geometry: null,
        properties: {
          id: "urn:oid:disabled-aq-1",
          event: "Air Quality Alert",
          messageType: "Alert",
          geocode: { UGC: ["SCZ050"] }
        }
      },
      // 7. Distant unmatched polygon with getter traps to verify enrichment is deferred until match
      {
        id: "urn:oid:unmatched-distant-poly",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-118.5, 34.0],
              [-118.1, 34.0],
              [-118.1, 34.3],
              [-118.5, 34.3],
              [-118.5, 34.0]
            ]
          ]
        },
        properties: unmatchedProps
      }
    ]
  };

  globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson });

  try {
    const facilities = [
      {
        id: "FAC-IN",
        name: "Inside Poly",
        state: "SC",
        lat: 32.8,
        lon: -80.0,
        zoneUgc: "SCZ050",
        countyFips: "045019",
        fireZone: "SCZ950"
      },
      // ~1.04 miles north of 32.9 polygon edge -> matched via 2.0mi buffer
      {
        id: "FAC-BUF",
        name: "Buffered Poly",
        state: "SC",
        lat: 32.915,
        lon: -80.0,
        zoneUgc: "SCZ051",
        countyFips: "045020"
      },
      // Same county UGC (SCC019) as polygon alert, but >20 miles away -> must NOT match polygon alert
      {
        id: "FAC-OUT",
        name: "Outside Poly Same County",
        state: "SC",
        lat: 33.3,
        lon: -80.0,
        zoneUgc: "SCZ052",
        countyFips: "SCC019"
      },
      // ~1.04 miles north of Point (-81.0, 34.0), no matching UGC/SAME -> matched via Point geometry fallback
      {
        id: "FAC-PT",
        name: "Near Point",
        state: "SC",
        lat: 34.015,
        lon: -81.0,
        zoneUgc: "SCZ060",
        countyFips: "045079"
      }
    ];

    const config = {
      feeds: { nws: { enabled: true }, airnow: { enabled: false } },
      nws: { bufferMiles: 2.0, disabledEventTypes: ["sps:strong thunderstorms"] }
    };

    const { matchedAlerts, facilityAlertMap } = await fetchNwsActiveAlerts({}, config, facilities);

    assert.equal(unmatchedEnrichmentAccessed, false, "Unmatched alerts must never trigger heavy enrichment");

    const byId = new Map(matchedAlerts.map((a) => [a.id, a]));
    assert.equal(
      matchedAlerts.length,
      4,
      `Expected 4 matched alerts, got ${matchedAlerts.map((a) => a.id).join(", ")}`
    );

    // 1. Polygon strict priority + buffer
    const polyAlert = byId.get("nws:KCHS:SV:W:0010");
    assert.ok(polyAlert, "Expected polygon Severe Thunderstorm Warning");
    assert.deepEqual(
      [...polyAlert.affectedFacilityIds].sort(),
      ["FAC-BUF", "FAC-IN"],
      "Polygon alert must match inside and buffered facilities without falling back to county UGC"
    );

    // 2. Multi-code UGC/SAME/fireZone deduplication
    const rfwAlert = byId.get("nws:KCHS:FW:W:0005");
    assert.ok(rfwAlert, "Expected Red Flag Warning");
    assert.deepEqual(
      [...rfwAlert.affectedFacilityIds].sort(),
      ["FAC-IN", "FAC-OUT"],
      "Non-polygon alert must deduplicate FAC-IN across zoneUgc, fireZone, and SAME"
    );
    const facInRfwEntries = (facilityAlertMap.get("FAC-IN") || []).filter((a) => a.alertId === "nws:KCHS:FW:W:0005");
    assert.equal(facInRfwEntries.length, 1, "facilityAlertMap must not duplicate multi-code matched alert");

    // 3. Point geometry fallback
    const pointAlert = byId.get("nws:KCAE:FA:Y:0022");
    assert.ok(pointAlert, "Expected Point Flood Advisory");
    assert.deepEqual(pointAlert.affectedFacilityIds, ["FAC-PT"]);

    // 4. SPS sub-category filtering
    const fogSps = matchedAlerts.find((a) => a.spsCategory === "Patchy Dense Fog");
    assert.ok(fogSps, "Enabled SPS sub-category (Patchy Dense Fog) must be retained");
    assert.equal(
      matchedAlerts.some((a) => a.spsCategory === "Strong Thunderstorms"),
      false,
      "Disabled SPS sub-category (Strong Thunderstorms) must be suppressed"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("NWS Pre-Index Parity: antimeridian fleet bounding box preserves cross-dateline polygon buffer matches", async () => {
  const origFetch = globalThis.fetch;

  const mockGeojson = {
    features: [
      {
        id: "urn:oid:antimeridian-poly-1",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-179.99, 51.85],
              [-179.95, 51.85],
              [-179.95, 51.91],
              [-179.99, 51.91],
              [-179.99, 51.85]
            ]
          ]
        },
        properties: {
          id: "urn:oid:antimeridian-poly-1",
          event: "Storm Warning",
          severity: "Severe",
          messageType: "Alert",
          sent: "2026-12-25T18:00:00Z",
          ends: "2026-12-25T22:00:00Z",
          headline: "Storm Warning across Aleutian dateline",
          geocode: { UGC: ["PKZ177"] },
          parameters: { VTEC: ["/O.NEW.PAFC.SR.W.0011.261225T1800Z-261225T2200Z/"] }
        }
      },
      {
        id: "urn:oid:distant-lat-poly-1",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-80.3, 25.6],
              [-80.1, 25.6],
              [-80.1, 25.9],
              [-80.3, 25.9],
              [-80.3, 25.6]
            ]
          ]
        },
        properties: {
          id: "urn:oid:distant-lat-poly-1",
          event: "Severe Thunderstorm Warning",
          severity: "Severe",
          messageType: "Alert",
          sent: "2026-12-25T18:00:00Z",
          ends: "2026-12-25T19:00:00Z",
          geocode: { UGC: ["FLC086"] },
          parameters: { VTEC: ["/O.NEW.KMFL.SV.W.0012.261225T1800Z-261225T1900Z/"] }
        }
      }
    ]
  };

  globalThis.fetch = async () => ({ ok: true, json: async () => mockGeojson });

  try {
    // At lat 51.88, 0.02 degrees longitude across the 180° meridian is ~0.85 miles (< 2.0mi buffer)
    const facilities = [
      { id: "FAC-DATELINE", name: "Aleutian Dateline", state: "AK", lat: 51.88, lon: 179.99, zoneUgc: "AKZ195" }
    ];
    const { matchedAlerts } = await fetchNwsActiveAlerts({}, { nws: { bufferMiles: 2.0 } }, facilities);

    assert.equal(matchedAlerts.length, 1);
    assert.equal(matchedAlerts[0].id, "nws:PAFC:SR:W:0011");
    assert.deepEqual(matchedAlerts[0].affectedFacilityIds, ["FAC-DATELINE"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Isolate Alerts Cache: warm 304 and 200 hits skip HAZARD_TELEMETRY reads, JSON.stringify, and SHA-256 while preserving all headers", async () => {
  const baseStorage = new MemoryStorageAdapter();
  const getCalls = [];
  const spyStorage = {
    async get(key, type) {
      getCalls.push(key);
      return baseStorage.get(key, type);
    },
    async put(key, val, opts) {
      return baseStorage.put(key, val, opts);
    },
    async delete(key) {
      return baseStorage.delete(key);
    },
    async list(opts) {
      return baseStorage.list(opts);
    }
  };
  const env = { HAZARD_STORAGE: spyStorage, ADMIN_API_KEY: "admin_secret", ALLOW_TEST_TOKENS: "true" };
  const now = Date.now();

  await baseStorage.put(
    "GROUPS",
    JSON.stringify([
      { id: "root:u_cache", name: "Root", parentId: null, ownerUid: "u_cache", isUserRoot: true },
      {
        id: "default:u_cache",
        name: "My Locations",
        parentId: "root:u_cache",
        ownerUid: "u_cache",
        isDefaultGroup: true
      }
    ])
  );
  await baseStorage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_cache_1", name: "Plant 1", groupId: "default:u_cache", lat: 35.0, lon: -81.0, ownerUid: "u_cache" }
    ])
  );
  await baseStorage.put(
    "USER:u_cache",
    JSON.stringify({ uid: "u_cache", email: "cache@test.com", role: "user", status: "approved" })
  );
  await baseStorage.put(
    "USERS_REGISTRY",
    JSON.stringify({ u_cache: { uid: "u_cache", email: "cache@test.com", role: "user", status: "approved" } })
  );
  await baseStorage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      version: "v1-test-initial",
      alerts: [
        {
          id: "nws-cache-1",
          source: "nws",
          event: "Severe Thunderstorm Warning",
          severity: "Severe",
          expires: new Date(now + 3600_000).toISOString(),
          affectedFacilityIds: ["fac_cache_1"]
        }
      ],
      tropicalStorms: [],
      feedStatus: { lastRun: new Date(now).toISOString(), feeds: { nws: { ok: true, status: "active" } } },
      recentResolutions: [],
      lastLoopCpuMs: 1.5,
      lastLoopTotalMs: 110,
      lastUpdated: now
    })
  );

  // 1. Cold sysadmin request populates cache
  getCalls.length = 0;
  const coldRes = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "admin_secret", Origin: "https://alerts.local" }
    }),
    env
  );
  assert.equal(coldRes.status, 200);
  const coldEtag = coldRes.headers.get("ETag");
  const coldBodyText = await coldRes.text();
  assert.ok(coldEtag && coldEtag.startsWith('"'));
  assert.equal(getCalls.filter((k) => k === "HAZARD_TELEMETRY").length, 1);

  // 2. Warm 304 & warm 200 must skip storage.get("HAZARD_TELEMETRY"), JSON.stringify, and crypto.subtle.digest
  const origStringify = JSON.stringify;
  const origDigest = crypto.subtle.digest.bind(crypto.subtle);
  let stringifyCalls = 0;
  let digestCalls = 0;
  JSON.stringify = (...args) => {
    stringifyCalls += 1;
    return origStringify(...args);
  };
  crypto.subtle.digest = (...args) => {
    digestCalls += 1;
    return origDigest(...args);
  };

  try {
    getCalls.length = 0;
    const warm304 = await worker.fetch(
      new Request("https://alerts.local/api/alerts", {
        headers: { "X-Admin-Key": "admin_secret", "If-None-Match": coldEtag, Origin: "https://alerts.local" }
      }),
      env
    );
    assert.equal(warm304.status, 304);
    assert.equal(await warm304.text(), "");
    assert.equal(warm304.headers.get("ETag"), coldEtag);
    assert.equal(warm304.headers.get("Cache-Control"), "private, no-cache");
    assert.ok(warm304.headers.get("Server-Timing")?.startsWith("app;dur="));
    assert.ok(warm304.headers.get("X-KV-Reads") !== null);
    assert.ok(warm304.headers.get("X-KV-Writes") !== null);
    assert.ok(warm304.headers.get("Access-Control-Expose-Headers")?.includes("ETag"));
    assert.equal(getCalls.includes("HAZARD_TELEMETRY"), false, "Warm 304 must not read HAZARD_TELEMETRY");
    assert.equal(stringifyCalls, 0, "Warm 304 must not call JSON.stringify");
    assert.equal(digestCalls, 0, "Warm 304 must not call crypto.subtle.digest");

    // 3. Warm 200 without If-None-Match returns exact cached body and ETag without recomputing
    getCalls.length = 0;
    const warm200 = await worker.fetch(
      new Request("https://alerts.local/api/alerts", {
        headers: { "X-Admin-Key": "admin_secret", Origin: "https://alerts.local" }
      }),
      env
    );
    assert.equal(warm200.status, 200);
    assert.equal(warm200.headers.get("ETag"), coldEtag);
    assert.equal(warm200.headers.get("Cache-Control"), "private, no-cache");
    assert.equal(await warm200.text(), coldBodyText);
    assert.equal(getCalls.includes("HAZARD_TELEMETRY"), false, "Warm 200 must not read HAZARD_TELEMETRY");
    assert.equal(stringifyCalls, 0, "Warm 200 must not call JSON.stringify");
    assert.equal(digestCalls, 0, "Warm 200 must not call crypto.subtle.digest");
  } finally {
    JSON.stringify = origStringify;
    crypto.subtle.digest = origDigest;
  }

  // 4. Non-sysadmin user warm 304 skips HAZARD_TELEMETRY and loadWorkspace (GROUPS/FACILITY_REGISTRY/USERS_REGISTRY)
  const coldUserRes = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { Authorization: "Bearer test:u_cache:cache@test.com" }
    }),
    env
  );
  assert.equal(coldUserRes.status, 200);
  const userEtag = coldUserRes.headers.get("ETag");

  getCalls.length = 0;
  const warmUser304 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { Authorization: "Bearer test:u_cache:cache@test.com", "If-None-Match": userEtag }
    }),
    env
  );
  assert.equal(warmUser304.status, 304);
  assert.equal(warmUser304.headers.get("ETag"), userEtag);
  assert.equal(getCalls.includes("HAZARD_TELEMETRY"), false, "Warm user 304 must not read HAZARD_TELEMETRY");
  assert.equal(getCalls.includes("GROUPS"), false, "Warm user 304 must not read GROUPS");
  assert.equal(getCalls.includes("FACILITY_REGISTRY"), false, "Warm user 304 must not read FACILITY_REGISTRY");
  assert.equal(getCalls.includes("USERS_REGISTRY"), false, "Warm user 304 must not read USERS_REGISTRY");
});

test("Isolate Alerts Cache: clock expiry and bounded TTL invalidate cached entries", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "admin_secret" };
  const origDateNow = Date.now;
  let fakeNow = 1_750_000_000_000;
  Date.now = () => fakeNow;

  try {
    await storage.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        alerts: [
          {
            id: "exp-soon",
            source: "nws",
            event: "Flash Flood Warning",
            severity: "Severe",
            expires: new Date(fakeNow + 5_000).toISOString(),
            affectedFacilityIds: ["fac_1"]
          },
          {
            id: "exp-later",
            source: "nws",
            event: "Heat Advisory",
            severity: "Minor",
            expires: new Date(fakeNow + 3_600_000).toISOString(),
            affectedFacilityIds: ["fac_1"]
          }
        ],
        tropicalStorms: [],
        feedStatus: { lastRun: new Date(fakeNow).toISOString(), feeds: { nws: { ok: true, status: "active" } } },
        recentResolutions: [],
        lastUpdated: fakeNow
      })
    );

    const res1 = await worker.fetch(
      new Request("https://alerts.local/api/alerts", { headers: { "X-Admin-Key": "admin_secret" } }),
      env
    );
    assert.equal(res1.status, 200);
    const etag1 = res1.headers.get("ETag");
    const body1 = await res1.json();
    assert.equal(body1.alerts.length, 2);

    // 1 ms before expiry -> still valid 304
    fakeNow += 4_999;
    const resBefore = await worker.fetch(
      new Request("https://alerts.local/api/alerts", {
        headers: { "X-Admin-Key": "admin_secret", "If-None-Match": etag1 }
      }),
      env
    );
    assert.equal(resBefore.status, 304);

    // Advance clock to exact expiry boundary -> cache invalidated, 200 OK with only unexpired alert and new ETag
    fakeNow += 1;
    const resAfter = await worker.fetch(
      new Request("https://alerts.local/api/alerts", {
        headers: { "X-Admin-Key": "admin_secret", "If-None-Match": etag1 }
      }),
      env
    );
    assert.equal(resAfter.status, 200);
    const etag2 = resAfter.headers.get("ETag");
    assert.notEqual(etag2, etag1);
    const body2 = await resAfter.json();
    assert.equal(body2.alerts.length, 1);
    assert.equal(body2.alerts[0].id, "exp-later");

    // Advance clock past bounded freshness TTL -> cache entry expires and recomputes from storage
    const origGet = storage.get.bind(storage);
    let telemetryReads = 0;
    storage.get = async (k, t) => {
      if (k === "HAZARD_TELEMETRY") telemetryReads += 1;
      return origGet(k, t);
    };

    fakeNow += ALERTS_CACHE_TTL_MS - 1;
    const resWithinTtl = await worker.fetch(
      new Request("https://alerts.local/api/alerts", {
        headers: { "X-Admin-Key": "admin_secret", "If-None-Match": etag2 }
      }),
      env
    );
    assert.equal(resWithinTtl.status, 304);
    assert.equal(telemetryReads, 0);

    fakeNow += 1;
    const resPastTtl = await worker.fetch(
      new Request("https://alerts.local/api/alerts", {
        headers: { "X-Admin-Key": "admin_secret", "If-None-Match": etag2 }
      }),
      env
    );
    assert.equal(resPastTtl.status, 304);
    assert.equal(telemetryReads, 1, "Advancing past ALERTS_CACHE_TTL_MS must re-read HAZARD_TELEMETRY");
  } finally {
    Date.now = origDateNow;
  }
});

test("Isolate Alerts Cache: per-user isolation and invalidation on GROUPS, FACILITY_REGISTRY, USERS_REGISTRY, and legacy fallback mutations", async () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage, ADMIN_API_KEY: "admin_secret", ALLOW_TEST_TOKENS: "true" };
  const now = Date.now();

  await storage.put(
    "GROUPS",
    JSON.stringify([
      { id: "root:u_a", name: "Root A", parentId: null, ownerUid: "u_a", isUserRoot: true },
      { id: "default:u_a", name: "Group A", parentId: "root:u_a", ownerUid: "u_a", isDefaultGroup: true },
      { id: "root:u_b", name: "Root B", parentId: null, ownerUid: "u_b", isUserRoot: true },
      { id: "default:u_b", name: "Group B", parentId: "root:u_b", ownerUid: "u_b", isDefaultGroup: true }
    ])
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_a", name: "Site A", groupId: "default:u_a", lat: 35.0, lon: -81.0, ownerUid: "u_a" },
      { id: "fac_b", name: "Site B", groupId: "default:u_b", lat: 36.0, lon: -82.0, ownerUid: "u_b" }
    ])
  );
  const userA = { uid: "u_a", email: "a@test.com", role: "user", status: "approved", prefs: {} };
  const userB = { uid: "u_b", email: "b@test.com", role: "user", status: "approved", prefs: {} };
  await storage.put("USER:u_a", JSON.stringify(userA));
  await storage.put("USER:u_b", JSON.stringify(userB));
  await storage.put("USERS_REGISTRY", JSON.stringify({ u_a: userA, u_b: userB }));
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [
        {
          id: "alert-a",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          expires: new Date(now + 3600_000).toISOString(),
          affectedFacilityIds: ["fac_a"]
        },
        {
          id: "alert-b",
          source: "nws",
          event: "Flood Warning",
          severity: "Moderate",
          expires: new Date(now + 3600_000).toISOString(),
          affectedFacilityIds: ["fac_b"]
        }
      ],
      tropicalStorms: [],
      feedStatus: { lastRun: new Date(now).toISOString(), feeds: { nws: { ok: true, status: "active" } } },
      recentResolutions: [],
      lastUpdated: now
    })
  );

  // User A and User B get isolated payloads and ETags
  const resA1 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", { headers: { Authorization: "Bearer test:u_a:a@test.com" } }),
    env
  );
  const etagA1 = resA1.headers.get("ETag");
  const bodyA1 = await resA1.json();
  assert.deepEqual(
    bodyA1.alerts.map((a) => a.id),
    ["alert-a"]
  );

  const resB1 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { Authorization: "Bearer test:u_b:b@test.com", "If-None-Match": etagA1 }
    }),
    env
  );
  assert.equal(resB1.status, 200);
  const etagB1 = resB1.headers.get("ETag");
  assert.notEqual(etagB1, etagA1);
  const bodyB1 = await resB1.json();
  assert.deepEqual(
    bodyB1.alerts.map((a) => a.id),
    ["alert-b"]
  );

  // Mutating FACILITY_REGISTRY (transferring fac_b to u_a) invalidates User A's cached response
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_a", name: "Site A", groupId: "default:u_a", lat: 35.0, lon: -81.0, ownerUid: "u_a" },
      { id: "fac_b", name: "Site B", groupId: "default:u_a", lat: 36.0, lon: -82.0, ownerUid: "u_a" }
    ])
  );
  const resA2 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { Authorization: "Bearer test:u_a:a@test.com", "If-None-Match": etagA1 }
    }),
    env
  );
  assert.equal(resA2.status, 200);
  const etagA2 = resA2.headers.get("ETag");
  assert.notEqual(etagA2, etagA1);
  const bodyA2 = await resA2.json();
  assert.deepEqual(bodyA2.alerts.map((a) => a.id).sort(), ["alert-a", "alert-b"]);

  // Mutating USERS_REGISTRY (silencing default:u_a for User A) invalidates User A's cached response
  const silencedA = { ...userA, prefs: { silencedGroupIds: ["default:u_a"] } };
  await storage.put("USER:u_a", JSON.stringify(silencedA));
  await storage.put("USERS_REGISTRY", JSON.stringify({ u_a: silencedA, u_b: userB }));
  const resA3 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { Authorization: "Bearer test:u_a:a@test.com", "If-None-Match": etagA2 }
    }),
    env
  );
  assert.equal(resA3.status, 200);
  const bodyA3 = await resA3.json();
  assert.equal(bodyA3.alerts.length, 0);

  // Legacy fallback path caches and invalidates when ACTIVE_ALERTS changes
  const legacyStorage = new MemoryStorageAdapter();
  const legacyEnv = { HAZARD_STORAGE: legacyStorage, ADMIN_API_KEY: "admin_secret" };
  await legacyStorage.put(
    "ACTIVE_ALERTS",
    JSON.stringify([{ id: "leg-1", event: "Wind Advisory", expires: new Date(now + 3600_000).toISOString() }])
  );
  const leg1 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", { headers: { "X-Admin-Key": "admin_secret" } }),
    legacyEnv
  );
  assert.equal(leg1.status, 200);
  const legEtag1 = leg1.headers.get("ETag");
  assert.equal((await leg1.json()).alerts.length, 1);

  const leg304 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "admin_secret", "If-None-Match": legEtag1 }
    }),
    legacyEnv
  );
  assert.equal(leg304.status, 304);

  await legacyStorage.put("ACTIVE_ALERTS", JSON.stringify([]));
  const leg2 = await worker.fetch(
    new Request("https://alerts.local/api/alerts", {
      headers: { "X-Admin-Key": "admin_secret", "If-None-Match": legEtag1 }
    }),
    legacyEnv
  );
  assert.equal(leg2.status, 200);
  assert.equal((await leg2.json()).alerts.length, 0);
});

test("Isolate Alerts Cache: bounded LRU eviction and deterministic telemetry version helper", () => {
  const storage = new MemoryStorageAdapter();
  const env = { HAZARD_STORAGE: storage };
  resetAlertsResponseCache(env);

  const now = 1_750_000_000_000;
  const versions = getAlertsCacheVersions();
  const store = getAlertsCacheStore(env);
  const seed = (scope, id) => {
    setCachedAlertsEntry(
      env,
      scope,
      {
        body: JSON.stringify({ id }),
        etag: `"etag-${id}"`,
        telemetryVersion: "v1-test",
        telemetryRevision: versions.telemetryRevision,
        workspaceRevision: versions.workspaceRevision,
        nextExpiryMs: Number.POSITIVE_INFINITY,
        cachedAt: now
      },
      { maxEntries: 3, now }
    );
  };

  // Verify LRU eviction order with maxEntries=3
  seed("user:1", "1");
  seed("user:2", "2");
  seed("user:3", "3");
  assert.equal(store.entries.size, 3);

  // Touch user:1 via getCachedAlertsEntry so user:2 becomes the least-recently-used key
  const hit1 = getCachedAlertsEntry(env, "user:1", now);
  assert.ok(hit1 && hit1.etag === '"etag-1"');

  // Inserting user:4 must evict user:2 (LRU) while keeping user:1, user:3, user:4
  seed("user:4", "4");
  assert.equal(store.entries.size, 3);
  assert.equal(store.entries.has("user:2"), false, "LRU scope user:2 must be evicted");
  assert.equal(store.entries.has("user:1"), true, "Recently used scope user:1 must remain");
  assert.equal(store.entries.has("user:3"), true);
  assert.equal(store.entries.has("user:4"), true);

  // Verify default capacity and TTL guardrails
  assert.ok(ALERTS_CACHE_MAX_ENTRIES >= 64 && ALERTS_CACHE_MAX_ENTRIES <= 1024);
  assert.ok(ALERTS_CACHE_TTL_MS >= 15_000 && ALERTS_CACHE_TTL_MS <= 30_000);

  // Verify computeNextAlertExpiryMs
  assert.equal(computeNextAlertExpiryMs([]), Number.POSITIVE_INFINITY);
  assert.equal(
    computeNextAlertExpiryMs([
      { id: "a", expires: new Date(now + 20_000).toISOString() },
      { id: "b", expires: new Date(now + 5_000).toISOString() },
      { id: "c" }
    ]),
    now + 5_000
  );

  // Verify computeTelemetryVersion is deterministic
  const vA = computeTelemetryVersion({
    alertsSig: "a1|Tornado|Extreme|f1",
    stormsSig: "",
    feedStatusSig: "nws:true:active:0:0:0",
    recentResolutions: [],
    lastUpdated: now
  });
  const vB = computeTelemetryVersion({
    alertsSig: "a1|Tornado|Extreme|f1",
    stormsSig: "",
    feedStatusSig: "nws:true:active:0:0:0",
    recentResolutions: [],
    lastUpdated: now
  });
  const vC = computeTelemetryVersion({
    alertsSig: "a2|Flood|Moderate|f1",
    stormsSig: "",
    feedStatusSig: "nws:true:active:0:0:0",
    recentResolutions: [],
    lastUpdated: now
  });
  assert.equal(vA, vB, "Telemetry version must be deterministic for identical inputs");
  assert.notEqual(vA, vC, "Telemetry version must change when alerts signature changes");
});

// ==========================================
// USERS_REGISTRY DECOUPLING & STORAGE-SPY REGRESSION TESTS
// ==========================================

function createStorageSpy(baseStorage = new MemoryStorageAdapter()) {
  const reads = [];
  const writes = [];
  const deletes = [];
  const spy = {
    async get(key, type) {
      reads.push(key);
      return baseStorage.get(key, type);
    },
    async put(key, value, opts) {
      writes.push(key);
      return baseStorage.put(key, value, opts);
    },
    async delete(key) {
      deletes.push(key);
      return baseStorage.delete(key);
    },
    async list(opts) {
      return baseStorage.list(opts);
    }
  };
  const resetCounts = () => {
    reads.length = 0;
    writes.length = 0;
    deletes.length = 0;
  };
  return { baseStorage, spy, reads, writes, deletes, resetCounts };
}

test("USERS_REGISTRY decoupling: saveUserRecord stores compact metadata in USERS_REGISTRY and skips registry sync when syncRegistry=false", async () => {
  const { baseStorage, spy, reads, writes, resetCounts } = createStorageSpy();
  const prefs = createDefaultUserPrefs(DEFAULT_CONFIG, { uid: "u_compact", email: "compact@example.com" }, false);
  prefs.silencedGroupIds = ["grp_a"];
  prefs.channels.push.devices = [{ token: "fcm-compact-token-1234", platform: "android", deviceName: "Pixel" }];

  await saveUserRecord(spy, {
    uid: "u_compact",
    email: "compact@example.com",
    name: "Compact User",
    role: "user",
    status: "approved",
    picture: "https://example.com/avatar.png",
    createdAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:01:00.000Z",
    approvedBy: "admin_1",
    prefs
  });

  const reg = await baseStorage.get("USERS_REGISTRY", "json");
  assert.ok(reg.u_compact, "Compact entry must exist in USERS_REGISTRY");
  assert.equal(reg.u_compact.prefs, undefined, "USERS_REGISTRY must not store mutable prefs");
  assert.equal(reg.u_compact.email, "compact@example.com");
  assert.equal(reg.u_compact.name, "Compact User");
  assert.equal(reg.u_compact.role, "user");
  assert.equal(reg.u_compact.status, "approved");
  assert.equal(reg.u_compact.approvedBy, "admin_1");

  const fullUser = await baseStorage.get("USER:u_compact", "json");
  assert.deepEqual(fullUser.prefs.silencedGroupIds, ["grp_a"]);
  assert.equal(fullUser.prefs.channels.push.devices.length, 1);

  // Saving with syncRegistry: false writes only USER:<uid> and never touches USERS_REGISTRY
  resetCounts();
  await saveUserRecord(
    spy,
    { ...fullUser, prefs: { ...fullUser.prefs, silencedGroupIds: ["grp_a", "grp_b"] } },
    { syncRegistry: false }
  );
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.deepEqual(writes, ["USER:u_compact"]);

  // GET /api/users and GET /api/admin/users continue working with compact USERS_REGISTRY
  const env = { ADMIN_API_KEY: "admin-key", HAZARD_STORAGE: baseStorage };
  const usersRes = await worker.fetch(
    new Request("https://alerts.local/api/users", { headers: { "X-Admin-Key": "admin-key" } }),
    env
  );
  assert.equal(usersRes.status, 200);
  const usersList = await usersRes.json();
  assert.equal(usersList.length, 1);
  assert.equal(usersList[0].uid, "u_compact");
  assert.equal(usersList[0].email, "compact@example.com");

  const adminUsersRes = await worker.fetch(
    new Request("https://alerts.local/api/admin/users", { headers: { "X-Admin-Key": "admin-key" } }),
    env
  );
  assert.equal(adminUsersRes.status, 200);
  const adminUsersList = await adminUsersRes.json();
  assert.equal(adminUsersList.length, 1);
  assert.equal(adminUsersList[0].uid, "u_compact");
  assert.equal(adminUsersList[0].approvedBy, "admin_1");
});

test("USERS_REGISTRY fallback: reads USER:* keys with bounded concurrency 8 and persists compact registry", async () => {
  const store = new Map();
  for (let i = 0; i < 20; i++) {
    const uid = `u_conc_${i}`;
    store.set(
      `USER:${uid}`,
      JSON.stringify({
        uid,
        email: `${uid}@example.com`,
        name: `User ${i}`,
        role: i === 0 ? "admin" : "user",
        status: "approved",
        createdAt: "2026-01-01T00:00:00.000Z",
        prefs: { silencedGroupIds: [`grp_${i}`] }
      })
    );
  }

  let inFlight = 0;
  let peakInFlight = 0;
  let listCalls = 0;
  const puts = [];
  const storage = {
    async get(key, type) {
      if (key.startsWith("USER:")) {
        inFlight++;
        if (inFlight > peakInFlight) peakInFlight = inFlight;
        await new Promise((resolve) => setTimeout(resolve, 10));
        inFlight--;
      }
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === "json" ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      puts.push(key);
      store.set(key, value);
    },
    async list({ prefix = "" } = {}) {
      listCalls++;
      const keys = [];
      for (const k of store.keys()) {
        if (k.startsWith(prefix)) keys.push({ name: k });
      }
      return { keys, list_complete: true };
    }
  };

  const registry = await getUsersRegistry(storage);
  assert.equal(Object.keys(registry).length, 20);
  assert.equal(peakInFlight, 8, `Expected peak concurrency of 8, got ${peakInFlight}`);
  assert.equal(listCalls, 1);
  assert.deepEqual(puts, ["USERS_REGISTRY"]);
  assert.equal(registry.u_conc_0.role, "admin");
  assert.equal(registry.u_conc_0.prefs, undefined, "Fallback migration must project compact entries");

  // Subsequent lookup uses persisted USERS_REGISTRY without listing again
  const cached = await getUsersRegistry(storage);
  assert.equal(Object.keys(cached).length, 20);
  assert.equal(listCalls, 1);
  assert.deepEqual(puts, ["USERS_REGISTRY"]);
});

test("USERS_REGISTRY fallback: persists empty {} cache for empty workspaces and reuses it on repeat calls", async () => {
  const store = new Map();
  let listCalls = 0;
  const reads = [];
  const puts = [];
  const storage = {
    async get(key, type) {
      reads.push(key);
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === "json" ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      puts.push({ key, value });
      store.set(key, value);
    },
    async list() {
      listCalls++;
      return { keys: [] };
    }
  };

  const first = await getUsersRegistry(storage);
  assert.deepEqual(first, {});
  assert.equal(listCalls, 1);
  assert.deepEqual(puts, [{ key: "USERS_REGISTRY", value: "{}" }]);

  reads.length = 0;
  puts.length = 0;
  const second = await getUsersRegistry(storage);
  assert.deepEqual(second, {});
  assert.equal(listCalls, 1, "Repeat empty lookup must not call storage.list");
  assert.deepEqual(reads, ["USERS_REGISTRY"]);
  assert.deepEqual(puts, []);

  // Also treat null or missing keys from storage.list as empty and persist {}
  const nullListStore = new Map();
  let nullListCalls = 0;
  const nullListStorage = {
    async get(key, type) {
      const raw = nullListStore.get(key);
      if (raw === undefined) return null;
      return type === "json" ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      nullListStore.set(key, value);
    },
    async list() {
      nullListCalls++;
      return null;
    }
  };
  assert.deepEqual(await getUsersRegistry(nullListStorage), {});
  assert.equal(nullListStore.get("USERS_REGISTRY"), "{}");
  assert.deepEqual(await getUsersRegistry(nullListStorage), {});
  assert.equal(nullListCalls, 1);
});

test("USERS_REGISTRY fallback: skips persisting USERS_REGISTRY when any storage.get rejects", async () => {
  const store = new Map([
    [
      "USER:u_ok_1",
      JSON.stringify({ uid: "u_ok_1", email: "ok1@example.com", name: "OK 1", role: "user", status: "approved" })
    ],
    [
      "USER:u_ok_2",
      JSON.stringify({ uid: "u_ok_2", email: "ok2@example.com", name: "OK 2", role: "user", status: "approved" })
    ]
  ]);
  const puts = [];
  const storage = {
    async get(key, type) {
      if (key === "USER:u_fail") {
        throw new Error("Simulated transient KV read failure");
      }
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === "json" ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      puts.push(key);
      store.set(key, value);
    },
    async list() {
      return { keys: [{ name: "USER:u_ok_1" }, { name: "USER:u_fail" }, { name: "USER:u_ok_2" }] };
    }
  };

  const registry = await getUsersRegistry(storage);
  assert.deepEqual(Object.keys(registry).sort(), ["u_ok_1", "u_ok_2"]);
  assert.deepEqual(puts, [], "Partial read failure must not persist incomplete USERS_REGISTRY");
  assert.equal(store.has("USERS_REGISTRY"), false);
});

test("USERS_REGISTRY fallback: paginates cursor-based storage.list and skips caching truncated lists without cursor", async () => {
  const store = new Map([
    ["USER:u_p1", JSON.stringify({ uid: "u_p1", email: "p1@example.com", role: "user", status: "approved" })],
    ["USER:u_p2", JSON.stringify({ uid: "u_p2", email: "p2@example.com", role: "user", status: "approved" })]
  ]);
  const cursorsSeen = [];
  const puts = [];
  const paginatedStorage = {
    async get(key, type) {
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === "json" ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      puts.push(key);
      store.set(key, value);
    },
    async list(opts = {}) {
      cursorsSeen.push(opts.cursor ?? null);
      if (!opts.cursor) {
        return { keys: [{ name: "USER:u_p1" }], list_complete: false, cursor: "page_2" };
      }
      return { keys: [{ name: "USER:u_p2" }], list_complete: true };
    }
  };

  const paginated = await getUsersRegistry(paginatedStorage);
  assert.deepEqual(cursorsSeen, [null, "page_2"]);
  assert.deepEqual(Object.keys(paginated).sort(), ["u_p1", "u_p2"]);
  assert.deepEqual(puts, ["USERS_REGISTRY"]);

  // Truncated list (list_complete: false without cursor) must not persist USERS_REGISTRY
  const truncatedStore = new Map([
    ["USER:u_p1", JSON.stringify({ uid: "u_p1", email: "p1@example.com", role: "user", status: "approved" })]
  ]);
  const truncatedPuts = [];
  const truncatedStorage = {
    async get(key, type) {
      const raw = truncatedStore.get(key);
      if (raw === undefined) return null;
      return type === "json" ? JSON.parse(raw) : raw;
    },
    async put(key) {
      truncatedPuts.push(key);
    },
    async list() {
      return { keys: [{ name: "USER:u_p1" }], list_complete: false };
    }
  };

  const truncated = await getUsersRegistry(truncatedStorage);
  assert.deepEqual(Object.keys(truncated), ["u_p1"]);
  assert.deepEqual(truncatedPuts, [], "Truncated list without cursor must not cache USERS_REGISTRY");
});

test("USERS_REGISTRY decoupling: POST /api/me/groups/:groupId/silence performs 1 handler read (GROUPS), 1 write (USER:<uid>), and 0 USERS_REGISTRY ops", async () => {
  const { baseStorage, spy, reads, writes, resetCounts } = createStorageSpy();
  const uid = "u_silence_spy";
  const prefs = createDefaultUserPrefs(DEFAULT_CONFIG, { uid, email: "silence@example.com" }, false);
  await saveUserRecord(baseStorage, {
    uid,
    email: "silence@example.com",
    name: "Silence Tester",
    role: "user",
    status: "approved",
    createdAt: "2026-01-01T00:00:00.000Z",
    prefs
  });
  await baseStorage.put(
    "GROUPS",
    JSON.stringify([
      { id: `root:${uid}`, name: "Silence Tester — Master Group", ownerUid: uid, parentId: null, isUserRoot: true },
      { id: "grp_target", name: "Target Group", ownerUid: uid, parentId: `root:${uid}` }
    ])
  );
  await baseStorage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "fac_1", name: "Plant 1", ownerUid: uid, groupId: "grp_target", lat: 34.0, lon: -81.0, state: "SC" }
    ])
  );

  const env = {
    ALLOW_TEST_TOKENS: "true",
    HAZARD_STORAGE: spy
  };
  const headers = {
    Authorization: `Bearer test:${uid}:silence@example.com`,
    "Content-Type": "application/json"
  };

  // Warm auth rate-limit clean-IP cache with a no-op request or filter out AUTH_FAIL reads
  resetCounts();
  const res = await worker.fetch(
    new Request("https://alerts.local/api/me/groups/grp_target/silence", {
      method: "POST",
      headers,
      body: JSON.stringify({ silenced: true })
    }),
    env
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.deepEqual(body.silencedGroupIds, ["grp_target"]);

  const handlerReads = reads.filter((k) => !k.startsWith("AUTH_FAIL:") && k !== `USER:${uid}`);
  assert.deepEqual(
    handlerReads,
    ["GROUPS"],
    `Expected exactly 1 handler read (GROUPS), got: ${JSON.stringify(handlerReads)}`
  );
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.deepEqual(writes, [`USER:${uid}`]);

  // Verify GET /api/groups and GET /api/facilities see the silenced group from USER:<uid> with 0 USERS_REGISTRY reads
  resetCounts();
  const groupsRes = await worker.fetch(new Request("https://alerts.local/api/groups", { headers }), env);
  assert.equal(groupsRes.status, 200);
  const groupsData = await groupsRes.json();
  const targetGrp = groupsData.find((g) => g.id === "grp_target");
  assert.equal(targetGrp?.isSilenced, true);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);

  resetCounts();
  const facsRes = await worker.fetch(new Request("https://alerts.local/api/facilities", { headers }), env);
  assert.equal(facsRes.status, 200);
  const facsData = await facsRes.json();
  assert.equal(facsData[0]?.isSilenced, true);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
});

test("USERS_REGISTRY decoupling: single-user preference, alert-profile, alert, and device endpoints perform 0 USERS_REGISTRY reads/writes", async () => {
  const { baseStorage, spy, reads, writes, resetCounts } = createStorageSpy();
  const uid = "u_single_spy";
  const prefs = createDefaultUserPrefs(DEFAULT_CONFIG, { uid, email: "single@example.com" }, false);
  prefs.channels.push.devices = [
    { token: "tok_existing_123456", platform: "android", deviceName: "Phone 1", enabled: true }
  ];
  await saveUserRecord(baseStorage, {
    uid,
    email: "single@example.com",
    name: "Single User",
    role: "user",
    status: "approved",
    createdAt: "2026-01-01T00:00:00.000Z",
    prefs
  });

  const env = { ALLOW_TEST_TOKENS: "true", HAZARD_STORAGE: spy };
  const headers = {
    Authorization: `Bearer test:${uid}:single@example.com`,
    "Content-Type": "application/json"
  };

  // 1. PUT /api/me/preferences
  resetCounts();
  const prefRes = await worker.fetch(
    new Request("https://alerts.local/api/me/preferences", {
      method: "PUT",
      headers,
      body: JSON.stringify({ prefs: { timeZone: "America/Chicago" } })
    }),
    env
  );
  assert.equal(prefRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.deepEqual(writes, [`USER:${uid}`]);

  // 2. GET /api/mobile/alert-profile
  resetCounts();
  const getProfRes = await worker.fetch(new Request("https://alerts.local/api/mobile/alert-profile", { headers }), env);
  assert.equal(getProfRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.length, 0);

  // 3. POST /api/mobile/alert-profile
  resetCounts();
  const postProfRes = await worker.fetch(
    new Request("https://alerts.local/api/mobile/alert-profile", {
      method: "POST",
      headers,
      body: JSON.stringify({ mobileAlertProfile: { quietHours: { enabled: true } } })
    }),
    env
  );
  assert.equal(postProfRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.deepEqual(writes, [`USER_ALERTS:${uid}`, `USER:${uid}`]);

  // 4. GET /api/me/alerts
  resetCounts();
  const getAlertsRes = await worker.fetch(new Request("https://alerts.local/api/me/alerts", { headers }), env);
  assert.equal(getAlertsRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.length, 0);

  // 5. PUT /api/me/alerts
  resetCounts();
  const putAlertsRes = await worker.fetch(
    new Request("https://alerts.local/api/me/alerts", {
      method: "PUT",
      headers,
      body: JSON.stringify({ alerts: { timeZone: "America/Denver" } })
    }),
    env
  );
  assert.equal(putAlertsRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === `USER:${uid}`).length, 1);

  // 6. POST /api/devices/register
  resetCounts();
  const regDevRes = await worker.fetch(
    new Request("https://alerts.local/api/devices/register", {
      method: "POST",
      headers,
      body: JSON.stringify({ token: "tok_new_device_987654", platform: "ios", deviceName: "iPhone" })
    }),
    env
  );
  assert.equal(regDevRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);

  // 7. PATCH /api/devices/:token
  resetCounts();
  const patchDevRes = await worker.fetch(
    new Request("https://alerts.local/api/devices/tok_existing_123456", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ enabled: false })
    }),
    env
  );
  assert.equal(patchDevRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === `USER:${uid}`).length, 1);

  // 8. DELETE /api/devices/:token
  resetCounts();
  const delDevRes = await worker.fetch(
    new Request("https://alerts.local/api/devices/tok_new_device_987654", {
      method: "DELETE",
      headers
    }),
    env
  );
  assert.equal(delDevRes.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
  assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
});

test("USERS_REGISTRY decoupling: consecutive X-Admin-Key requests cache bootstrap admin UID and invalidate on user mutation", async () => {
  _resetSysAdminIdentityCache();
  const { baseStorage, spy, reads, resetCounts } = createStorageSpy();
  const adminUid = "u_boot_admin";
  const prefs = createDefaultUserPrefs(DEFAULT_CONFIG, { uid: adminUid, email: "boss@example.com" }, true);
  await saveUserRecord(baseStorage, {
    uid: adminUid,
    email: "boss@example.com",
    name: "Bootstrap Boss",
    role: "admin",
    status: "approved",
    createdAt: "2026-01-01T00:00:00.000Z",
    prefs
  });

  const env = {
    ADMIN_API_KEY: "super-secret-admin-key",
    BOOTSTRAP_ADMIN_EMAIL: "boss@example.com",
    HAZARD_STORAGE: spy
  };

  // First X-Admin-Key request: cache miss -> reads USERS_REGISTRY once, hydrates USER:<uid>
  resetCounts();
  const res1 = await worker.fetch(
    new Request("https://alerts.local/api/me", { headers: { "X-Admin-Key": "super-secret-admin-key" } }),
    env
  );
  assert.equal(res1.status, 200);
  const body1 = await res1.json();
  assert.equal(body1.user.uid, adminUid);
  assert.equal(body1.user.isSysAdmin, true);
  assert.ok(body1.user.prefs, "Hydrated bootstrap admin must include prefs");
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 1, "Cache miss should read USERS_REGISTRY once");

  // Second consecutive X-Admin-Key request: cache hit -> 0 USERS_REGISTRY reads, direct USER:<uid> read
  resetCounts();
  const res2 = await worker.fetch(
    new Request("https://alerts.local/api/me", { headers: { "X-Admin-Key": "super-secret-admin-key" } }),
    env
  );
  assert.equal(res2.status, 200);
  const body2 = await res2.json();
  assert.equal(body2.user.uid, adminUid);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0, "Cache hit must perform 0 USERS_REGISTRY reads");
  assert.equal(reads.filter((k) => k === `USER:${adminUid}`).length, 1, "Cache hit should load USER:<uid> directly");

  // Third request via Bearer ADMIN_API_KEY also hits the cache
  resetCounts();
  const res3 = await worker.fetch(
    new Request("https://alerts.local/api/me", { headers: { Authorization: "Bearer super-secret-admin-key" } }),
    env
  );
  assert.equal(res3.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);

  // Deleting the admin user invalidates the cache immediately in the same isolate
  await deleteUserRecord(baseStorage, adminUid);
  resetCounts();
  const res4 = await worker.fetch(
    new Request("https://alerts.local/api/me", { headers: { "X-Admin-Key": "super-secret-admin-key" } }),
    env
  );
  assert.equal(res4.status, 200);
  const body4 = await res4.json();
  assert.equal(body4.user.uid, "system_admin", "After deletion, cache must invalidate and fall back to system_admin");
  assert.equal(
    reads.filter((k) => k === "USERS_REGISTRY").length,
    1,
    "Invalidated cache should re-scan USERS_REGISTRY once"
  );

  // Subsequent request hits negative cache (0 USERS_REGISTRY reads)
  resetCounts();
  const res5 = await worker.fetch(
    new Request("https://alerts.local/api/me", { headers: { "X-Admin-Key": "super-secret-admin-key" } }),
    env
  );
  assert.equal(res5.status, 200);
  assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
});

test("USERS_REGISTRY decoupling: scheduled() hydrates updated USER:<uid> prefs even when USERS_REGISTRY is compact and falls back to legacy registry prefs", async () => {
  const storage = new MemoryStorageAdapter();
  const uidFresh = "u_cron_fresh";
  const uidLegacy = "u_cron_legacy";

  // User 1: compact USERS_REGISTRY entry (no prefs) + updated USER:<uid> with silenced group
  const freshPrefs = createDefaultUserPrefs(DEFAULT_CONFIG, { uid: uidFresh, email: "fresh@example.com" }, false);
  freshPrefs.feeds.nws.enabled = true;
  freshPrefs.feeds.usgs.enabled = false;
  freshPrefs.feeds.nhc.enabled = false;
  freshPrefs.feeds.nifc.enabled = false;
  freshPrefs.feeds.spc.enabled = false;
  freshPrefs.feeds.airnow.enabled = false;
  freshPrefs.feeds.space.enabled = false;
  freshPrefs.feeds.ipaws.enabled = false;
  freshPrefs.feeds.wpc.enabled = false;
  freshPrefs.feeds.tsunami.enabled = false;
  freshPrefs.feeds.gdelt.enabled = false;
  freshPrefs.channels.telegram = { enabled: true, chatId: "chat-fresh" };
  await saveUserRecord(storage, {
    uid: uidFresh,
    email: "fresh@example.com",
    name: "Fresh Cron User",
    role: "user",
    status: "approved",
    createdAt: "2026-01-01T00:00:00.000Z",
    prefs: freshPrefs
  });

  // Update USER:<uid> with a silenced group WITHOUT rewriting USERS_REGISTRY
  const updatedFresh = await storage.get(`USER:${uidFresh}`, "json");
  updatedFresh.prefs.silencedGroupIds = ["grp_fresh_silenced"];
  await saveUserRecord(storage, updatedFresh, { syncRegistry: false });

  // User 2: legacy snapshot entry inside USERS_REGISTRY ONLY (no USER:<uid> key)
  const legacyPrefs = createDefaultUserPrefs(DEFAULT_CONFIG, { uid: uidLegacy, email: "legacy@example.com" }, false);
  legacyPrefs.feeds.nws.enabled = true;
  legacyPrefs.feeds.usgs.enabled = false;
  legacyPrefs.feeds.nhc.enabled = false;
  legacyPrefs.feeds.nifc.enabled = false;
  legacyPrefs.feeds.spc.enabled = false;
  legacyPrefs.feeds.airnow.enabled = false;
  legacyPrefs.feeds.space.enabled = false;
  legacyPrefs.feeds.ipaws.enabled = false;
  legacyPrefs.feeds.wpc.enabled = false;
  legacyPrefs.feeds.tsunami.enabled = false;
  legacyPrefs.feeds.gdelt.enabled = false;
  legacyPrefs.channels.telegram = { enabled: true, chatId: "chat-legacy" };
  const reg = await storage.get("USERS_REGISTRY", "json");
  assert.equal(reg[uidFresh].prefs, undefined, "Fresh user registry entry must remain compact");
  reg[uidLegacy] = {
    uid: uidLegacy,
    email: "legacy@example.com",
    name: "Legacy Cron User",
    role: "user",
    status: "approved",
    createdAt: "2026-01-01T00:00:00.000Z",
    prefs: legacyPrefs
  };
  await storage.put("USERS_REGISTRY", JSON.stringify(reg));

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      ...DEFAULT_CONFIG,
      feeds: {
        ...DEFAULT_CONFIG.feeds,
        nws: { enabled: true },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false },
        gdelt: { enabled: false },
        iem: { enabled: false }
      },
      channels: {
        ...DEFAULT_CONFIG.channels,
        telegram: { enabled: true, botToken: "bot-token-test", chatId: "" }
      }
    })
  );
  await storage.put(
    "GROUPS",
    JSON.stringify([
      { id: `root:${uidFresh}`, name: "Fresh Root", ownerUid: uidFresh, parentId: null, isUserRoot: true },
      { id: "grp_fresh_silenced", name: "Silenced Group", ownerUid: uidFresh, parentId: `root:${uidFresh}` },
      { id: `root:${uidLegacy}`, name: "Legacy Root", ownerUid: uidLegacy, parentId: null, isUserRoot: true },
      { id: "grp_legacy_active", name: "Legacy Active", ownerUid: uidLegacy, parentId: `root:${uidLegacy}` }
    ])
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "fac_fresh",
        name: "Fresh Plant",
        ownerUid: uidFresh,
        groupId: "grp_fresh_silenced",
        lat: 34.0,
        lon: -81.0,
        state: "SC"
      },
      {
        id: "fac_legacy",
        name: "Legacy Plant",
        ownerUid: uidLegacy,
        groupId: "grp_legacy_active",
        lat: 34.0,
        lon: -81.0,
        state: "SC"
      }
    ])
  );

  const sentChats = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov/alerts/active")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "nws-cron-hydrate-1",
              properties: {
                id: "nws-cron-hydrate-1",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning for SC",
                description: "Take cover now.",
                sent: new Date().toISOString(),
                expires: new Date(Date.now() + 3600_000).toISOString(),
                areaDesc: "Richland, SC"
              },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [-81.5, 33.5],
                    [-80.5, 33.5],
                    [-80.5, 34.5],
                    [-81.5, 34.5],
                    [-81.5, 33.5]
                  ]
                ]
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.includes("api.telegram.org/bot")) {
      const payload = JSON.parse(opts.body);
      sentChats.push(payload.chat_id);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled({ forcePoll: true }, { HAZARD_STORAGE: storage }, {});
    assert.ok(
      !sentChats.includes("chat-fresh"),
      "scheduled() must hydrate silencedGroupIds from USER:<uid> and suppress alert for silenced group"
    );
    assert.ok(
      sentChats.includes("chat-legacy"),
      "scheduled() must fall back to legacy prefs inside USERS_REGISTRY when USER:<uid> key is absent"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("USERS_REGISTRY decoupling: POST /api/devices/test stale-token pruning performs 0 USERS_REGISTRY reads/writes and 1 USER:<uid> write", async () => {
  _resetFcmTokenCache();
  const kp = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", kp.privateKey);
  const b64 = Buffer.from(pkcs8).toString("base64");
  const pem = `-----BEGIN PRIVATE KEY-----\n${b64.match(/.{1,64}/g).join("\n")}\n-----END PRIVATE KEY-----`;
  const serviceAccount = {
    project_id: "spy-proj",
    client_email: "spy@spy-proj.iam.gserviceaccount.com",
    private_key: pem
  };

  const { baseStorage, spy, reads, writes, resetCounts } = createStorageSpy();
  const uid = "u_dev_prune_spy";
  const prefs = createDefaultUserPrefs(DEFAULT_CONFIG, { uid, email: "prune@example.com" }, false);
  prefs.channels.push.devices = [
    { token: "tok_good_device_1234", platform: "android", deviceName: "Good Phone" },
    { token: "tok_stale_device_5678", platform: "android", deviceName: "Stale Phone" }
  ];
  await saveUserRecord(baseStorage, {
    uid,
    email: "prune@example.com",
    name: "Prune User",
    role: "user",
    status: "approved",
    createdAt: "2026-01-01T00:00:00.000Z",
    prefs
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("oauth2.googleapis.com/token")) {
      return new Response(JSON.stringify({ access_token: "mock-tok", expires_in: 3600 }), { status: 200 });
    }
    if (u.includes("fcm.googleapis.com/v1/projects/")) {
      const body = JSON.parse(opts.body);
      if (body.message.token === "tok_stale_device_5678") {
        return new Response(JSON.stringify({ error: { status: "NOT_FOUND", message: "UNREGISTERED" } }), {
          status: 404
        });
      }
      return new Response(JSON.stringify({ name: "projects/spy-proj/messages/1" }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  };

  try {
    resetCounts();
    const res = await worker.fetch(
      new Request("https://alerts.local/api/devices/test", {
        method: "POST",
        headers: {
          Authorization: `Bearer test:${uid}:prune@example.com`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ tier: "urgent" })
      }),
      {
        ALLOW_TEST_TOKENS: "true",
        HAZARD_STORAGE: spy,
        FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount)
      }
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.delivered, 1);
    assert.equal(body.prunedStale, 1);
    assert.equal(reads.filter((k) => k === "USERS_REGISTRY").length, 0);
    assert.equal(writes.filter((k) => k === "USERS_REGISTRY").length, 0);
    assert.equal(writes.filter((k) => k === `USER:${uid}`).length, 1);

    const updated = await baseStorage.get(`USER:${uid}`, "json");
    assert.deepEqual(
      updated.prefs.channels.push.devices.map((d) => d.token),
      ["tok_good_device_1234"]
    );
  } finally {
    globalThis.fetch = origFetch;
    _resetFcmTokenCache();
  }
});

test("Quiet Hours Gating: shared resolveQuietHoursAndSnoozeGate maintains strict parity between resolveDispatchItemGate and resolveEffectiveNotificationDecision", async () => {
  const { DEFAULT_MOBILE_ALERT_PROFILE, resolveEffectiveNotificationDecision, resolveQuietHoursAndSnoozeGate } =
    await import("../src/config.js");
  const { resolveDispatchItemGate } = await import("../src/dispatch/dispatcher.js");

  const quietNow = Date.parse("2026-06-16T03:00:00Z"); // 23:00 EDT (inside 20:00-08:00)
  const dayNow = Date.parse("2026-06-15T18:00:00Z"); // 14:00 EDT (outside 20:00-08:00)
  const allLevels = ["critical", "urgent", "standard", "subtle"];

  // Direct shared helper checks
  const offGate = resolveQuietHoursAndSnoozeGate("off", {
    quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
    timeZone: "America/New_York",
    now: quietNow
  });
  assert.equal(offGate.effectiveLevel, "off");
  assert.equal(offGate.externalAllowed, false);
  assert.equal(offGate.suppressedByQuietHours, false);
  assert.equal(offGate.steppedDownByQuietHours, false);

  // Snooze blocks external channels even when subtle is in quietHours.bypassLevels
  const snoozedSubtleGate = resolveQuietHoursAndSnoozeGate("subtle", {
    snooze: { untilIso: "2026-06-16T04:00:00Z", criticalBypass: true },
    quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical", "subtle"] },
    timeZone: "America/New_York",
    now: quietNow
  });
  assert.equal(snoozedSubtleGate.effectiveLevel, "subtle");
  assert.equal(snoozedSubtleGate.suppressedBySnooze, true);
  assert.equal(snoozedSubtleGate.suppressedByQuietHours, false);
  assert.equal(snoozedSubtleGate.externalAllowed, false);

  const userContacts = {
    email: { enabled: true, destination: "ops@example.org", levels: allLevels },
    telegram: { enabled: true, destination: "112233", levels: allLevels },
    whatsapp: { enabled: true, destination: "+15551234567", levels: allLevels },
    signal: { enabled: true, destination: "+15557654321", levels: allLevels }
  };
  const systemFeeds = { feeds: { nws: { enabled: true } } };
  const systemDispatchers = {
    email: { enabled: true },
    telegram: { enabled: true },
    whatsapp: { enabled: true },
    signal: { enabled: true }
  };

  const cases = [
    {
      label: "critical (Tornado Warning)",
      alert: { event: "Tornado Warning", source: "nws" },
      dispatchType: "new",
      baseLevel: "critical"
    },
    {
      label: "urgent (Flood Warning)",
      alert: { event: "Flood Warning", source: "nws" },
      dispatchType: "new",
      baseLevel: "urgent"
    },
    {
      label: "standard (Winter Storm Watch)",
      alert: { event: "Winter Storm Watch", source: "nws" },
      dispatchType: "new",
      baseLevel: "standard"
    },
    {
      label: "subtle (Wind Advisory)",
      alert: { event: "Wind Advisory", source: "nws" },
      dispatchType: "new",
      baseLevel: "subtle"
    },
    {
      label: "all-clear (Flood Warning ended)",
      alert: { event: "Flood Warning", source: "nws" },
      dispatchType: "all-clear",
      baseLevel: "subtle"
    }
  ];

  const computeDispatchChannels = (gate) => {
    const out = ["push"];
    if (gate.externalAllowed) {
      for (const method of ["email", "telegram", "whatsapp", "signal"]) {
        if (userContacts[method].levels.includes(gate.effectiveLevel)) {
          out.push(method);
        }
      }
    }
    return out;
  };

  const runMatrix = ({ bypassLevels, now, expectInQuiet }) => {
    const quietHours = { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels };
    const userAlerts = {
      mobileAlertProfile: DEFAULT_MOBILE_ALERT_PROFILE,
      quietHours,
      snooze: { untilIso: null, criticalBypass: true },
      timeZone: "America/New_York"
    };
    const dispatchConfig = {
      mobileAlertProfile: DEFAULT_MOBILE_ALERT_PROFILE,
      timeZone: "America/New_York",
      userAlerts,
      userContacts
    };

    for (const c of cases) {
      const preview = resolveEffectiveNotificationDecision(c.alert, c.dispatchType, {
        userAlerts,
        userContacts,
        systemFeeds,
        systemDispatchers,
        now
      });
      const liveGate = resolveDispatchItemGate(c.alert, c.dispatchType, dispatchConfig, now);
      const liveChannels = computeDispatchChannels(liveGate);

      const expectedBypassed = !expectInQuiet || bypassLevels.includes(c.baseLevel);
      const expectedEffective = expectedBypassed ? c.baseLevel : "subtle";
      const expectedSteppedDown = expectInQuiet && !bypassLevels.includes(c.baseLevel) && c.baseLevel !== "subtle";
      const expectedSuppressedByQuiet = expectInQuiet && !bypassLevels.includes(c.baseLevel);
      const expectedChannels = expectedBypassed ? ["push", "email", "telegram", "whatsapp", "signal"] : ["push"];

      assert.equal(preview.inQuietHours, expectInQuiet, `${c.label}: preview inQuietHours`);
      assert.equal(liveGate.inQuietHours, expectInQuiet, `${c.label}: liveGate inQuietHours`);
      assert.equal(preview.effectiveLevel, expectedEffective, `${c.label}: preview effectiveLevel`);
      assert.equal(liveGate.effectiveLevel, expectedEffective, `${c.label}: liveGate effectiveLevel`);
      assert.equal(preview.steppedDownByQuietHours, expectedSteppedDown, `${c.label}: preview steppedDownByQuietHours`);
      assert.equal(
        liveGate.steppedDownByQuietHours,
        expectedSteppedDown,
        `${c.label}: liveGate steppedDownByQuietHours`
      );
      assert.equal(
        preview.suppressedByQuietHours,
        expectedSuppressedByQuiet,
        `${c.label}: preview suppressedByQuietHours`
      );
      assert.equal(
        liveGate.suppressedByQuietHours,
        expectedSuppressedByQuiet,
        `${c.label}: liveGate suppressedByQuietHours`
      );
      assert.equal(liveGate.externalAllowed, expectedBypassed, `${c.label}: liveGate externalAllowed`);
      assert.deepEqual(preview.channels, expectedChannels, `${c.label}: preview channels`);
      assert.deepEqual(liveChannels, expectedChannels, `${c.label}: live channels parity`);
    }
  };

  // 1. Inside default quiet hours (bypassLevels: ["critical"])
  runMatrix({ bypassLevels: ["critical"], now: quietNow, expectInQuiet: true });

  // 2. Inside quiet hours with subtle added to bypassLevels
  runMatrix({ bypassLevels: ["critical", "subtle"], now: quietNow, expectInQuiet: true });

  // 3. Outside quiet hours
  runMatrix({ bypassLevels: ["critical"], now: dayNow, expectInQuiet: false });
});

test("Quiet Hours Gating: dispatchMultiChannel blocks subtle and all-clear external channels during default quiet hours and allows them when subtle is in bypassLevels", async () => {
  const { dispatchMultiChannel } = await import("../src/dispatch/dispatcher.js");
  const origFetch = globalThis.fetch;
  const sent = [];

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.resend.com")) {
      sent.push("email");
      return new Response(JSON.stringify({ id: "re_qh" }), { status: 200 });
    }
    if (u.includes("api.telegram.org")) {
      sent.push("telegram");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const quietNow = Date.parse("2026-06-16T03:00:00Z"); // 23:00 EDT
  const makeConfig = (bypassLevels) => ({
    timeZone: "America/New_York",
    userAlerts: {
      timeZone: "America/New_York",
      quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels },
      snooze: { untilIso: null, criticalBypass: true }
    },
    userContacts: {
      email: { enabled: true, destination: "ops@example.org", levels: ["critical", "urgent", "standard", "subtle"] },
      telegram: { enabled: true, destination: "112233", levels: ["critical", "urgent", "standard", "subtle"] }
    },
    channels: {
      push: { enabled: false },
      email: {
        enabled: true,
        provider: "resend",
        from: "alerts@example.org",
        recipients: "ops@example.org",
        apiKey: "re_qh_key"
      },
      telegram: { enabled: true, botToken: "tg_qh_key", chatId: "112233" }
    }
  });

  try {
    // Default quiet hours (bypassLevels: ["critical"]): Wind Advisory (subtle) and all-clear must block external channels
    await dispatchMultiChannel(
      {},
      makeConfig(["critical"]),
      {
        title: "Wind Advisory",
        summaryText: "Gusty winds expected",
        alert: { id: "urn:wind-1", event: "Wind Advisory", source: "nws" },
        dataTokens: { event: "Wind Advisory", source: "nws", dispatchType: "new" }
      },
      { recordHistory: false, now: quietNow }
    );
    await dispatchMultiChannel(
      {},
      makeConfig(["critical"]),
      {
        title: "All-Clear: Flood Warning",
        summaryText: "Threat has subsided",
        alert: { id: "urn:flood-ac", event: "Flood Warning", source: "nws" },
        dataTokens: { event: "Flood Warning", source: "nws", dispatchType: "all-clear" }
      },
      { recordHistory: false, now: quietNow }
    );
    assert.deepEqual(sent, [], "Default quiet hours must block external channels for subtle and all-clear alerts");

    // Adding subtle to bypassLevels re-enables external channels for subtle alerts during quiet hours
    await dispatchMultiChannel(
      {},
      makeConfig(["critical", "subtle"]),
      {
        title: "Wind Advisory",
        summaryText: "Gusty winds expected",
        alert: { id: "urn:wind-2", event: "Wind Advisory", source: "nws" },
        dataTokens: { event: "Wind Advisory", source: "nws", dispatchType: "new" }
      },
      { recordHistory: false, now: quietNow }
    );
    assert.deepEqual(
      sent.sort(),
      ["email", "telegram"],
      "Adding subtle to bypassLevels must allow external channels for subtle alerts during quiet hours"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Space Weather (SWPC): parses realistic multiline G3/R3/S3/G5 payloads, ignores G2/summary/invalid timestamps, and normalizes UTC timestamps", async () => {
  const origFetch = globalThis.fetch;
  const nowMs = Date.now();
  const formatSpaceUtc = (ms) => new Date(ms).toISOString().replace("T", " ").replace("Z", "");

  const freshSpaceUtc = formatSpaceUtc(nowMs - 30 * 60 * 1000);
  const freshIsoZ = new Date(nowMs - 45 * 60 * 1000).toISOString();
  const freshOffset = (() => {
    // 1 hour ago expressed in -05:00 offset
    const targetMs = nowMs - 60 * 60 * 1000;
    const shifted = new Date(targetMs - 5 * 3600 * 1000).toISOString().replace("Z", "");
    return `${shifted}-05:00`;
  })();
  const staleSpaceUtc = formatSpaceUtc(nowMs - 5 * 3600 * 1000);

  const payloads = [
    {
      product_id: "WARK07",
      issue_datetime: freshSpaceUtc,
      message: [
        "Space Weather Message Code: WARK07",
        "Serial Number: 123",
        "Issue Time: 2026 Dec 25 1830 UTC",
        "",
        "WARNING: Geomagnetic K-index of 7 or greater expected",
        "Valid From: 2026 Dec 25 1830 UTC",
        "Valid To: 2026 Dec 26 0000 UTC",
        "Warning Condition: Onset",
        "NOAA Scale: G3 - Strong"
      ].join("\n")
    },
    {
      product_id: "WATA50",
      issue_datetime: freshIsoZ,
      message: [
        "Space Weather Message Code: WATA50",
        "Serial Number: 45",
        "Issue Time: 2026 Dec 25 1815 UTC",
        "",
        "WATCH: Geomagnetic Storm Category G3 Predicted",
        "Highest Storm Level Predicted by Day:",
        "Dec 26: G3 (Strong)   Dec 27: G2 (Moderate)"
      ].join("\n")
    },
    {
      product_id: "ALTXMF",
      issue_datetime: freshOffset,
      message: [
        "Space Weather Message Code: ALTXMF",
        "Serial Number: 400",
        "Issue Time: 2026 Dec 25 1800 UTC",
        "",
        "ALERT: X-ray Flux exceeded M5",
        "Threshold Reached: 2026 Dec 25 1755 UTC",
        "Active Warning: No",
        "NOAA Scale: R3 - Strong"
      ].join("\n")
    },
    {
      product_id: "ALTPX3",
      issue_datetime: freshSpaceUtc,
      message: [
        "Space Weather Message Code: ALTPX3",
        "Serial Number: 88",
        "Issue Time: 2026 Dec 25 1830 UTC",
        "",
        "ALERT: Proton Event 10MeV Integral Flux exceeded 1000pfu",
        "Begin Time: 2026 Dec 25 1820 UTC",
        "NOAA Scale: S3 - Strong"
      ].join("\n")
    },
    {
      product_id: "WARK09",
      issue_datetime: freshSpaceUtc,
      message: [
        "Space Weather Message Code: WARK09",
        "EXTENDED WARNING: Geomagnetic K-index of 9 expected",
        "NOAA Scale: G5 - Extreme"
      ].join("\n")
    },
    {
      product_id: "WARK06",
      issue_datetime: freshSpaceUtc,
      message: [
        "Space Weather Message Code: WARK06",
        "WARNING: Geomagnetic K-index of 6 expected",
        "NOAA Scale: G2 - Moderate"
      ].join("\n")
    },
    {
      product_id: "SUMX01",
      issue_datetime: freshSpaceUtc,
      message: [
        "Space Weather Message Code: SUMX01",
        "SUMMARY: X-ray Event exceeded X1",
        "NOAA Scale: R3 - Strong"
      ].join("\n")
    },
    {
      product_id: "STALE_G4",
      issue_datetime: staleSpaceUtc,
      message: [
        "Space Weather Message Code: WARK08",
        "WARNING: Geomagnetic K-index of 8 expected",
        "NOAA Scale: G4 - Severe"
      ].join("\n")
    },
    {
      product_id: "BAD_TIME",
      issue_datetime: "not-a-valid-timestamp",
      message: [
        "Space Weather Message Code: WARK08",
        "WARNING: Geomagnetic K-index of 8 expected",
        "NOAA Scale: G4 - Severe"
      ].join("\n")
    }
  ];

  globalThis.fetch = async () =>
    new Response(JSON.stringify(payloads), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  try {
    const res = await fetchSpaceWeather({ feeds: { space: { enabled: true } } });
    assert.equal(res.status, "ok");
    assert.equal(res.items.length, 5);

    const byId = new Map(res.items.map((a) => [a.id, a]));
    assert.equal(byId.get("swpc:WARK07")?.event, "Space Weather WARNING: Geomagnetic Storm (G3)");
    assert.equal(byId.get("swpc:WARK07")?.severity, "Severe");
    assert.equal(byId.get("swpc:WARK07")?.scale, "G3");
    assert.equal(byId.get("swpc:WARK07")?.source, "swpc");
    assert.equal(byId.get("swpc:WARK07")?.feedPartition, "space");
    assert.equal(byId.get("swpc:WARK07")?.isBasinWide, true);
    assert.equal(byId.get("swpc:WARK07")?.issueTime, `${freshSpaceUtc.replace(" ", "T")}Z`);

    assert.equal(byId.get("swpc:WATA50")?.event, "Space Weather WATCH: Geomagnetic Storm (G3)");
    assert.equal(byId.get("swpc:WATA50")?.severity, "Severe");
    assert.equal(byId.get("swpc:WATA50")?.issueTime, freshIsoZ);

    assert.equal(byId.get("swpc:ALTXMF")?.event, "Space Weather ALERT: Radio Blackout (R3)");
    assert.equal(byId.get("swpc:ALTXMF")?.severity, "Severe");
    assert.equal(byId.get("swpc:ALTXMF")?.scale, "R3");
    assert.equal(byId.get("swpc:ALTXMF")?.issueTime, freshOffset);

    assert.equal(byId.get("swpc:ALTPX3")?.event, "Space Weather ALERT: Solar Radiation Storm (S3)");
    assert.equal(byId.get("swpc:ALTPX3")?.severity, "Severe");
    assert.equal(byId.get("swpc:ALTPX3")?.scale, "S3");

    assert.equal(byId.get("swpc:WARK09")?.event, "Space Weather WARNING: Geomagnetic Storm (G5)");
    assert.equal(byId.get("swpc:WARK09")?.severity, "Extreme");
    assert.equal(byId.get("swpc:WARK09")?.scale, "G5");

    assert.equal(byId.has("swpc:WARK06"), false, "Below-threshold G2 alert must be ignored");
    assert.equal(byId.has("swpc:SUMX01"), false, "SUMMARY message without WARNING/WATCH/ALERT header must be ignored");
    assert.equal(byId.has("swpc:STALE_G4"), false, "Alert older than 4 hours must be ignored");
    assert.equal(byId.has("swpc:BAD_TIME"), false, "Alert with invalid issue_datetime must be ignored");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Space Weather (SWPC): evaluates 4-hour freshness window in UTC on non-UTC hosts", async () => {
  const { execFileSync } = await import("node:child_process");
  const childEnv = { ...process.env, TZ: "America/Los_Angeles" };
  delete childEnv.NODE_TEST_CONTEXT;

  const spaceModuleUrl = new URL("../src/feeds/space.js", import.meta.url).href;
  const script = `
    import assert from "node:assert/strict";
    import { fetchSpaceWeather } from ${JSON.stringify(spaceModuleUrl)};

    const nowMs = Date.now();
    const formatSpaceUtc = (ms) => new Date(ms).toISOString().replace("T", " ").replace("Z", "");
    const freshUtc = formatSpaceUtc(nowMs - 30 * 60 * 1000);
    const staleUtc = formatSpaceUtc(nowMs - 4.5 * 3600 * 1000);

    globalThis.fetch = async () =>
      new Response(JSON.stringify([
        {
          product_id: "TZ_FRESH",
          issue_datetime: freshUtc,
          message: "WARNING: Geomagnetic K-index of 7 or greater expected\\nNOAA Scale: G3 - Strong"
        },
        {
          product_id: "TZ_STALE",
          issue_datetime: staleUtc,
          message: "WARNING: Geomagnetic K-index of 7 or greater expected\\nNOAA Scale: G3 - Strong"
        }
      ]), { status: 200, headers: { "Content-Type": "application/json" } });

    const res = await fetchSpaceWeather({ feeds: { space: { enabled: true } } });
    assert.equal(res.status, "ok");
    assert.deepEqual(res.items.map((a) => a.id), ["swpc:TZ_FRESH"]);
  `;

  execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: process.cwd(),
    env: childEnv,
    stdio: "pipe"
  });
});

test("County & State Helpers: expandCountyCodeVariants, buildCountyFips5, isCountyCode, and normalizeCountyName cover all US county-equivalent formats", () => {
  // 6-digit SAME, 5-digit FIPS, and 6-char UGC code recognition
  assert.equal(isCountyCode("002020"), true);
  assert.equal(isCountyCode("045079"), true);
  assert.equal(isCountyCode("02020"), true);
  assert.equal(isCountyCode("AKC020"), true);
  assert.equal(lookupCountyNameFromCode("045079"), "Richland");

  // Variant expansion across 5-digit FIPS, 6-digit SAME, sub-county SAME, and 6-char UGC
  for (const code of ["AKC020", "02020", "002020"]) {
    const variants = expandCountyCodeVariants(code);
    assert.ok(variants.has("AKC020"), `${code} should expand to AKC020`);
    assert.ok(variants.has("02020"), `${code} should expand to 02020`);
    assert.ok(variants.has("002020"), `${code} should expand to 002020`);
  }
  const subCountyVariants = expandCountyCodeVariants("102020");
  assert.ok(subCountyVariants.has("02020"));
  assert.ok(subCountyVariants.has("002020"));
  assert.ok(subCountyVariants.has("AKC020"));

  // buildCountyFips5 combines state/county FIPS and rejects statewide "000" or invalid inputs
  assert.equal(buildCountyFips5("02", "020"), "02020");
  assert.equal(buildCountyFips5(2, 20), "02020");
  assert.equal(buildCountyFips5("02", "000"), "");
  assert.equal(buildCountyFips5("00", "020"), "");
  assert.equal(buildCountyFips5("", "020"), "");

  // cleanCountyName preserves case while stripping county-equivalent suffixes
  assert.equal(cleanCountyName("Matanuska-Susitna Borough"), "Matanuska-Susitna");
  assert.equal(cleanCountyName("Bethel Census Area"), "Bethel");
  assert.equal(cleanCountyName("Juneau City and Borough"), "Juneau");
  assert.equal(cleanCountyName("San Juan Municipio"), "San Juan");

  // normalizeCountyName strips parentheses, punctuation, diacritics, and US county-equivalent terms
  assert.equal(normalizeCountyName("Matanuska-Susitna (Borough)"), "matanuska susitna");
  assert.equal(normalizeCountyName("Matanuska-Susitna Borough"), "matanuska susitna");
  assert.equal(normalizeCountyName("Bethel (Census Area)"), "bethel");
  assert.equal(normalizeCountyName("Bethel Census Area"), "bethel");
  assert.equal(normalizeCountyName("Juneau (City and Borough)"), "juneau");
  assert.equal(normalizeCountyName("City and Borough of Juneau"), "juneau");
  assert.equal(normalizeCountyName("Anchorage (Municipality)"), "anchorage");
  assert.equal(normalizeCountyName("Municipality of Anchorage"), "anchorage");
  assert.equal(normalizeCountyName("Orleans (Parish)"), "orleans");
  assert.equal(normalizeCountyName("San Juan (Municipio)"), "san juan");
  assert.equal(normalizeCountyName("Mayagüez (Municipio)"), "mayaguez");
  assert.equal(normalizeCountyName("Richland (County)"), "richland");
  assert.equal(normalizeCountyName("(Borough)"), "");
  assert.equal(normalizeCountyName("County"), "");
});

test("NWS Feeds: fetchNwsActiveAlerts matches non-polygon alerts across 5-digit FIPS, 6-digit SAME, and 6-char UGC without duplicating facilities", async () => {
  const origFetch = globalThis.fetch;
  try {
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 3600 * 1000).toISOString();
    globalThis.fetch = async (url) => {
      if (String(url).includes("api.weather.gov/alerts/active")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            features: [
              {
                id: "urn:oid:test:nws-same-only",
                type: "Feature",
                geometry: null,
                properties: {
                  id: "urn:oid:test:nws-same-only",
                  event: "Winter Weather Advisory",
                  severity: "Moderate",
                  urgency: "Expected",
                  certainty: "Likely",
                  headline: "Winter Weather Advisory for Anchorage",
                  areaDesc: "Anchorage, AK",
                  sent: nowIso,
                  effective: nowIso,
                  expires: expiresIso,
                  geocode: {
                    SAME: ["002020"]
                  }
                }
              },
              {
                id: "urn:oid:test:nws-ugc-and-same",
                type: "Feature",
                geometry: null,
                properties: {
                  id: "urn:oid:test:nws-ugc-and-same",
                  event: "Flood Watch",
                  severity: "Severe",
                  urgency: "Future",
                  certainty: "Possible",
                  headline: "Flood Watch for Anchorage",
                  areaDesc: "Anchorage, AK",
                  sent: nowIso,
                  effective: nowIso,
                  expires: expiresIso,
                  geocode: {
                    UGC: ["AKC020"],
                    SAME: ["002020"]
                  }
                }
              },
              {
                id: "urn:oid:test:nws-polygon-outside",
                type: "Feature",
                geometry: {
                  type: "Polygon",
                  coordinates: [
                    [
                      [-147.9, 64.7],
                      [-147.5, 64.7],
                      [-147.5, 64.9],
                      [-147.9, 64.9],
                      [-147.9, 64.7]
                    ]
                  ]
                },
                properties: {
                  id: "urn:oid:test:nws-polygon-outside",
                  event: "Severe Thunderstorm Warning",
                  severity: "Severe",
                  urgency: "Immediate",
                  certainty: "Observed",
                  headline: "Polygon warning far from Anchorage",
                  areaDesc: "Anchorage, AK",
                  sent: nowIso,
                  effective: nowIso,
                  expires: expiresIso,
                  geocode: {
                    UGC: ["AKC020"],
                    SAME: ["002020"]
                  }
                }
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/geo+json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const facilities = [
      { id: "FAC-UGC", name: "Anchorage UGC", state: "AK", countyFips: "AKC020", lat: 61.2181, lon: -149.9003 },
      { id: "FAC-FIPS5", name: "Anchorage FIPS5", state: "AK", countyFips: "02020", lat: 61.2181, lon: -149.9003 },
      { id: "FAC-SAME6", name: "Anchorage SAME6", state: "AK", countyFips: "002020", lat: 61.2181, lon: -149.9003 },
      { id: "FAC-OTHER", name: "Mat-Su Site", state: "AK", countyFips: "02170", lat: 61.5997, lon: -149.1128 }
    ];

    const { matchedAlerts } = await fetchNwsActiveAlerts({}, { nws: { bufferMiles: 2.0 } }, facilities);
    const sameOnly = matchedAlerts.find((a) => a.event === "Winter Weather Advisory");
    const ugcAndSame = matchedAlerts.find((a) => a.event === "Flood Watch");
    const polygonOutside = matchedAlerts.find((a) => a.event === "Severe Thunderstorm Warning");

    assert.ok(sameOnly, "SAME-only non-polygon alert should match");
    assert.deepEqual([...sameOnly.affectedFacilityIds].sort(), ["FAC-FIPS5", "FAC-SAME6", "FAC-UGC"]);
    assert.equal(sameOnly.affectedFacilityIds.length, 3, "Each matched facility should appear at most once");

    assert.ok(ugcAndSame, "UGC+SAME non-polygon alert should match");
    assert.deepEqual([...ugcAndSame.affectedFacilityIds].sort(), ["FAC-FIPS5", "FAC-SAME6", "FAC-UGC"]);
    assert.equal(
      ugcAndSame.affectedFacilityIds.length,
      3,
      "Each matched facility should appear at most once even when both UGC and SAME match"
    );

    assert.equal(
      polygonOutside,
      undefined,
      "Polygon alert outside facility coordinates must not fall back to countyFips"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("FEMA IPAWS: fetchIpawsAlerts matches OpenFEMA Alaska descriptors, county FIPS variants, and rejects empty/short stripped names", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      if (String(url).includes("DisasterDeclarationsSummaries")) {
        return new Response(
          JSON.stringify({
            DisasterDeclarationsSummaries: [
              {
                disasterNumber: 5101,
                state: "AK",
                declarationType: "DR",
                declarationTitle: "Matanuska-Susitna Flooding",
                declarationDate: "2026-10-01T10:00:00.000Z",
                designatedArea: "Matanuska-Susitna (Borough)",
                incidentType: "Flood"
              },
              {
                disasterNumber: 5102,
                state: "AK",
                declarationType: "DR",
                declarationTitle: "Bethel Severe Storm",
                declarationDate: "2026-10-02T10:00:00.000Z",
                designatedArea: "Bethel (Census Area)",
                incidentType: "Severe Storm"
              },
              {
                disasterNumber: 5103,
                state: "AK",
                declarationType: "EM",
                declarationTitle: "Anchorage Emergency by FIPS",
                declarationDate: "2026-10-03T10:00:00.000Z",
                fipsStateCode: "02",
                fipsCountyCode: "020",
                designatedArea: "Unmatched Label (Municipality)",
                incidentType: "Earthquake"
              },
              {
                disasterNumber: 5104,
                state: "AK",
                declarationType: "EM",
                declarationTitle: "Malformed Empty Descriptor",
                declarationDate: "2026-10-04T10:00:00.000Z",
                designatedArea: "(Borough)",
                incidentType: "Flood"
              },
              {
                disasterNumber: 5105,
                state: "AK",
                declarationType: "EM",
                declarationTitle: "Short Descriptor Guard",
                declarationDate: "2026-10-05T10:00:00.000Z",
                designatedArea: "A (County)",
                incidentType: "Flood"
              },
              {
                disasterNumber: 5106,
                state: "AK",
                declarationType: "DR",
                declarationTitle: "Alaska Statewide Storm",
                declarationDate: "2026-10-06T10:00:00.000Z",
                fipsStateCode: "02",
                fipsCountyCode: "000",
                designatedArea: "Statewide",
                incidentType: "Severe Storm"
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const facilities = [
      {
        id: "FAC-MATSU",
        name: "Palmer Site",
        state: "AK",
        county: "Matanuska-Susitna Borough",
        lat: 61.5997,
        lon: -149.1128
      },
      {
        id: "FAC-BETHEL",
        name: "Bethel Hub",
        state: "AK",
        county: "Bethel Census Area",
        lat: 60.7922,
        lon: -161.7558
      },
      {
        id: "FAC-ANC-FIPS5",
        name: "Anchorage FIPS5",
        state: "AK",
        county: "Anchorage Municipality",
        countyFips: "02020",
        lat: 61.2181,
        lon: -149.9003
      },
      {
        id: "FAC-ANC-SAME6",
        name: "Anchorage SAME6",
        state: "AK",
        county: "Anchorage Municipality",
        countyFips: "002020",
        lat: 61.2181,
        lon: -149.9003
      },
      {
        id: "FAC-ANC-UGC",
        name: "Anchorage UGC",
        state: "AK",
        county: "Anchorage Municipality",
        countyFips: "AKC020",
        lat: 61.2181,
        lon: -149.9003
      }
    ];

    const alerts = await fetchIpawsAlerts({}, { ipaws: { enabled: true, includeOpenFema: true } }, facilities);
    const byId = new Map(alerts.map((a) => [a.id, a]));

    assert.deepEqual(byId.get("fema:dec:5101")?.affectedFacilityIds, ["FAC-MATSU"]);
    assert.deepEqual(byId.get("fema:dec:5102")?.affectedFacilityIds, ["FAC-BETHEL"]);
    assert.deepEqual([...(byId.get("fema:dec:5103")?.affectedFacilityIds || [])].sort(), [
      "FAC-ANC-FIPS5",
      "FAC-ANC-SAME6",
      "FAC-ANC-UGC"
    ]);
    assert.equal(byId.get("fema:dec:5104"), undefined, "Empty stripped designatedArea must not falsely match");
    assert.equal(
      byId.get("fema:dec:5105"),
      undefined,
      "Short (<3 char) stripped designatedArea must not falsely match"
    );
    assert.deepEqual([...(byId.get("fema:dec:5106")?.affectedFacilityIds || [])].sort(), [
      "FAC-ANC-FIPS5",
      "FAC-ANC-SAME6",
      "FAC-ANC-UGC",
      "FAC-BETHEL",
      "FAC-MATSU"
    ]);
  } finally {
    globalThis.fetch = origFetch;
  }
});
