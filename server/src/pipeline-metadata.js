// server/src/pipeline-metadata.js
// Single source-of-truth metadata manifest for hazard pipeline endpoints,
// default thresholds, USGS severity cutoffs, GMPE constants, and active KV keys.
// Imported by runtime server modules and verified against repository documentation
// by server/tests/doc-sync.test.js.

export const GMPE_CONSTANTS = Object.freeze({
  minMagnitudeForRadius: 2.5,
  defaultDepthKm: 10,
  minDepthKm: 1,
  magnitudeCoeff: 0.43,
  depthCoeff: 0.003,
  intercept: 0.75,
  minFloorM3PlusMiles: 15,
  minFloorSubM3Miles: 5,
  maxCapMiles: 500
});

export const USGS_SEVERITY_TIERS = Object.freeze({
  extremeMinMag: 7.0,
  severeMinMag: 5.0,
  moderateMinMag: 4.0
});

export const FEED_ENDPOINTS = Object.freeze({
  usgs: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson",
  nhc: "https://www.nhc.noaa.gov/CurrentStorms.json",
  stormModels: "https://ftp.nhc.noaa.gov/atcf/aid_public/",
  nifcPerimeters:
    "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query",
  spc: "https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson",
  wpc: "https://mapservices.weather.noaa.gov/vector/rest/services/hazards/wpc_precip_hazards/MapServer/0/query?where=1%3D1&outFields=*&f=geojson",
  rivers: "https://api.waterdata.usgs.gov/ogcapi/v1/collections/",
  ndbcLatestObs: "https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt",
  thermalHotspots:
    "https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity/FeatureServer/0/query",
  tidesStations: "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels",
  tidesData: "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter",
  airnow: "https://www.airnowapi.org/aq/observation/latLong/current/",
  space: "https://services.swpc.noaa.gov/products/alerts.json",
  tsunamiNtwc: "https://www.tsunami.gov/events/xml/PAAQAtom.xml",
  tsunamiPtwc: "https://www.tsunami.gov/events/xml/PHEBAtom.xml"
});

export const FEED_DEFAULTS = Object.freeze({
  usgs: Object.freeze({
    minMagnitude: 2.8,
    maxAgeMinutes: 120,
    configMaxRadiusMiles: 300,
    bufferMiles: 0.0,
    globalMinMagnitude: 6.5
  }),
  nhc: Object.freeze({
    innerSafetyRadiusMiles: 200,
    proximityRadiusMiles: 500,
    bufferMiles: 25.0
  }),
  rivers: Object.freeze({
    maxBboxAreaDeg2: 24.0,
    minZoom: 7,
    cacheTtlMs: 180000,
    maxFeatures: 300
  }),
  ndbc: Object.freeze({
    cacheTtlMs: 300000,
    maxFeatures: 300
  }),
  thermalHotspots: Object.freeze({
    defaultHours: 24,
    maxHours: 168,
    cacheTtlMs: 300000,
    maxFeatures: 500
  }),
  airnow: Object.freeze({
    minAqi: 151,
    queryDistanceMiles: 25,
    configMaxRadiusMiles: 25.0,
    clusterPrecisionDecimals: 1,
    maxClustersPerRun: 10,
    apiKeyConfigPath: "config.feeds.airnow.apiKey"
  }),
  tsunami: Object.freeze({
    bufferMiles: 50.0,
    epicenterRadiusMiles: 300
  }),
  tides: Object.freeze({
    cacheTtlMs: 300000,
    maxFeatures: 24,
    datum: "MLLW"
  }),
  spc: Object.freeze({
    minRiskLevel: 2,
    bufferMiles: 5.0,
    outlookDays: "Day 1"
  }),
  wpc: Object.freeze({
    minRiskLevel: 2,
    bufferMiles: 5.0,
    outlookDays: "Day 1"
  }),
  space: Object.freeze({
    maxAlertAgeHours: 4,
    scales: "G3-G5, R3-R5, S3-S5"
  }),
  quietHours: Object.freeze({
    enabled: true,
    startTime: "20:00",
    endTime: "08:00",
    bypassLevels: Object.freeze(["critical"])
  }),
  sqlite: Object.freeze({
    journalMode: "WAL",
    busyTimeoutMs: 5000,
    pruneIntervalMs: 300000,
    pruneBatchSize: 500
  })
});

export const KV_KEYS = Object.freeze({
  SYSTEM_CONFIG: "SYSTEM_CONFIG",
  GROUPS: "GROUPS",
  FACILITY_REGISTRY: "FACILITY_REGISTRY",
  FACILITY_ZONE_CODES: "FACILITY_ZONE_CODES",
  USERS_REGISTRY: "USERS_REGISTRY",
  USER_PREFIX: "USER:",
  INVITE_PREFIX: "INVITE:",
  AUTH_FAIL_PREFIX: "AUTH_FAIL:",
  CHANNEL_TEST_RL_PREFIX: "CHANNEL_TEST_RL:",
  DEVICE_TEST_RL_PREFIX: "DEVICE_TEST_RL:",
  CONTACT_TEST_RL_PREFIX: "CONTACT_TEST_RL:",
  FEED_TEST_RL_PREFIX: "FEED_TEST_RL:",
  FEED_POLL_RL_PREFIX: "FEED_POLL_RL:",
  DISPATCHER_TEST_RL_PREFIX: "DISPATCHER_TEST_RL:",
  MOBILE_AUTH_CODE_PREFIX: "MOBILE_AUTH_CODE:",
  HAZARD_TELEMETRY: "HAZARD_TELEMETRY",
  HAZARD_DISPATCH_STATE: "HAZARD_DISPATCH_STATE",
  USER_DISPATCH_STATE_PREFIX: "USER_DISPATCH_STATE:",
  DISPATCH_SNAPSHOT_PREFIX: "DISPATCH_SNAPSHOT:",
  NOTIFICATION_HISTORY: "NOTIFICATION_HISTORY",
  SYSTEM_FEEDS: "SYSTEM_FEEDS",
  SYSTEM_DISPATCHERS: "SYSTEM_DISPATCHERS",
  USER_ALERTS_PREFIX: "USER_ALERTS:",
  USER_CONTACTS_PREFIX: "USER_CONTACTS:",
  ALERT_RECORD_PREFIX: "ALERT_RECORD:",
  HEALTH_PREFIX: "HEALTH:",
  MOBILE_RELEASE: "MOBILE_RELEASE",
  STORM_MODELS: "STORM_MODELS"
});

export const ACTIVE_KV_SCHEMA_KEYS = Object.freeze([
  KV_KEYS.SYSTEM_CONFIG,
  KV_KEYS.SYSTEM_FEEDS,
  KV_KEYS.SYSTEM_DISPATCHERS,
  KV_KEYS.GROUPS,
  KV_KEYS.FACILITY_REGISTRY,
  KV_KEYS.FACILITY_ZONE_CODES,
  KV_KEYS.USERS_REGISTRY,
  `${KV_KEYS.USER_PREFIX}<uid>`,
  `${KV_KEYS.USER_ALERTS_PREFIX}<uid>`,
  `${KV_KEYS.USER_CONTACTS_PREFIX}<uid>`,
  `${KV_KEYS.INVITE_PREFIX}<email>`,
  `${KV_KEYS.AUTH_FAIL_PREFIX}<clientIp>`,
  `${KV_KEYS.CHANNEL_TEST_RL_PREFIX}<userKey>`,
  `${KV_KEYS.DEVICE_TEST_RL_PREFIX}<userKey>`,
  `${KV_KEYS.CONTACT_TEST_RL_PREFIX}<userKey>`,
  `${KV_KEYS.FEED_TEST_RL_PREFIX}<userKey>`,
  `${KV_KEYS.FEED_POLL_RL_PREFIX}<userKey>`,
  `${KV_KEYS.DISPATCHER_TEST_RL_PREFIX}<userKey>`,
  `${KV_KEYS.MOBILE_AUTH_CODE_PREFIX}<code>`,
  KV_KEYS.HAZARD_TELEMETRY,
  KV_KEYS.HAZARD_DISPATCH_STATE,
  `${KV_KEYS.USER_DISPATCH_STATE_PREFIX}<uid>`,
  `${KV_KEYS.DISPATCH_SNAPSHOT_PREFIX}<snapshotId>`,
  KV_KEYS.NOTIFICATION_HISTORY,
  `${KV_KEYS.ALERT_RECORD_PREFIX}<alertId>`,
  `${KV_KEYS.HEALTH_PREFIX}<part>`,
  KV_KEYS.MOBILE_RELEASE,
  KV_KEYS.STORM_MODELS
]);

export const AUTH_POLICY = Object.freeze({
  supportedRoles: Object.freeze(["admin", "user"]),
  defaultRegistrationPolicy: "invite_only",
  registrationPolicies: Object.freeze(["invite_only", "domain_whitelist", "open"]),
  lockoutThresholdAttempts: 10,
  lockoutDurationSeconds: 900,
  disabledSignInProvider: "password",
  disabledSignInErrorCode: "password_auth_disabled"
});

export const SCHEDULED_FEED_CADENCES = Object.freeze({
  nws: 5,
  usgs: 5,
  nhc: 5,
  nifc: 15,
  spc: 15,
  airnow: 60,
  space: 5,
  ipaws: 60,
  wpc: 15,
  tsunami: 5
});

export const MAP_ONLY_PROVIDERS = Object.freeze(["rivers", "ndbc", "tides", "iem", "thermalHotspots"]);

export const SPAGHETTI_TRACK_METADATA = Object.freeze({
  route: "/api/storms/spaghetti",
  models: Object.freeze(["GFS", "HAFS-A", "HAFS-B", "HWRF", "HMON", "UKMET", "CMC", "NAVGEM", "GEFS", "TVCN", "HCCA"]),
  windUnitField: "windMph"
});

export const ALL_CLEAR_PREFIXES = Object.freeze({
  natural: "🟢 [ALL-CLEAR]",
  cancelled: "🟢 [CANCELLED EARLY]"
});

export const NIFC_QUERY_FIELDS = Object.freeze([
  "attr_UniqueFireIdentifier",
  "attr_IncidentName",
  "attr_IncidentSize",
  "poly_GISAcres"
]);

export const ADMIN_NOTICE_DEFAULTS = Object.freeze({
  feedStaleThresholdMinutes: 20,
  nwsOutageCapMinutes: 10,
  partialDataThresholdMinutes: 30,
  intervalClampFormula: "Math.max(limit, feedIntervalMins)",
  fallbackScopeUid: "system_admin",
  dispatchType: "system",
  fcmTier: "standard",
  fcmQuietHoursApply: true,
  externalChannelsBypassQuietHoursAndLevelGating: true
});

export const BANNED_DOC_STRINGS = Object.freeze([
  "all_hour.geojson",
  "noaa-scales.json",
  "ALERT_SENT:",
  "stats:daily:",
  "lastRun:",
  "PUSH_SUBSCRIBERS",
  "groupId: null",
  "45° forward approach threat corridors",
  "K \\ge 5",
  "Day 1–3 flash flood",
  "sqlite3 /app/data/",
  "wrangler kv:key",
  "VIEWER_KEY",
  "Field Viewer",
  "Approve as Viewer",
  "Exponential lockout",
  "Google & Email",
  "Google/Email",
  "shouldRunFeed",
  "realtime2/{STATION_ID}.txt",
  "feeds.rivers.intervalMinutes",
  "✅ [ALL-CLEAR",
  "tds.fema.gov",
  "ATCF Guidance REST API",
  "config.feeds.ndbc.enabled",
  "feedHealth",
  "isReminderSlotDue",
  "L_REM",
  "NOTIF_REM",
  "D_REM",
  "45-Minute Freshness Guard",
  "trigger: 'reminders'",
  "Daily Scheduled Disturbance Reminder",
  "Reminder/All-Clear",
  "`Low`/`Medium`/`High`/`Extreme`",
  "5-tier alert profile",
  "`Off`–`Extreme`",
  "Off–Extreme",
  "Off-Extreme",
  "`Off`, `Low`, `Medium`, `High`, and `Extreme`",
  "mesonet.agron.iastate.edu",
  "ATCF guidance ensemble tracks",
  "conditionalJsonResponse",
  "Node DNS lookup is skipped cleanly",
  "skip Node DNS lookup cleanly",
  "syntax/literal-host checks",
  "theamazingaustin/NWS-Mission-Control-Alerts",
  "view and manage all users' facilities and groups",
  "regionalerts://auth-callback",
  "iOS 13+",
  "fetchCoOpsTides",
  "tides.minStage",
  "tides.surgeThresholdFt",
  "tides.maxRadiusMiles",
  "feeds.tides.enabled",
  "Deduplicates VTEC warnings/watches across offices",
  "Notices use the standard level, and each administrator's quiet hours apply."
]);
