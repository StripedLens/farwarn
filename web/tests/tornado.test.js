// web/tests/tornado.test.js
// Live and past tornado data: short copies of real answers (mostly May 6-7, 2024), turned into what the map draws.

import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = { location: { origin: "http://localhost" } };
globalThis.document = { hidden: false, getElementById: () => null, addEventListener() {} };
const saved = new Map();
globalThis.localStorage = {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k)
};

const geo = await import("../src/tornado/geometry.js");
const src = await import("../src/tornado/sources.js");
const { cardHtml, floodZone } = await import("../src/tornado/cards.js");
const { pickShown } = await import("../src/tornado/draw.js");
const { mapPreference, setMapPreference } = await import("../src/tornado/preferences.js");
const { checkHistoryDates, historyTitle, historyWindow } = await import("../src/tornado/tornado.js");
const { flightUsageText, monthlyEstimateText } = await import("../src/radar/flight-usage.js");

const HOUR = 3_600_000;
const square = (lon, lat, size) => ({
  type: "Polygon",
  coordinates: [
    [
      [lon, lat],
      [lon + size, lat],
      [lon + size, lat + size],
      [lon, lat + size],
      [lon, lat]
    ]
  ]
});
const list = (...items) => ({ type: "FeatureCollection", features: items });
const feature = (properties, geometry = square(-96, 36, 0.3)) => ({ type: "Feature", properties, geometry });
const throwsOnErrorPage = (parse) => assert.throws(() => parse({ error: { code: 500 } }), /Unexpected answer/);

test("live warnings show their real threat level, and ended or test ones are left out", () => {
  const now = Date.parse("2027-01-01T18:00:00Z");
  const warning = (parameters, more = {}) =>
    feature({ id: JSON.stringify(parameters), ends: null, expires: "2027-01-01T18:30:00Z", parameters, ...more });
  const items = src.parseWarnings(
    list(
      warning({ tornadoDetection: ["RADAR INDICATED"] }),
      warning({ tornadoDamageThreat: ["CONSIDERABLE"], tornadoDetection: ["OBSERVED"] }),
      warning({ tornadoDamageThreat: ["CATASTROPHIC"] }),
      warning({ over: 1 }, { expires: "2027-01-01T17:59:00Z" }),
      warning({ test: 1 }, { status: "Test" }),
      { ...warning({ shape: 0 }), geometry: null }
    ),
    now
  );
  assert.deepEqual(
    items.map((w) => [w.level, w.confirmed]),
    [
      ["warning", false],
      ["pds", true],
      ["emergency", false]
    ]
  );
  throwsOnErrorPage(src.parseWarnings);
  const watch = feature({ objectid: 246, cap_id: "x", event: "0001", ends: "2027-01-01T12:00:00-08:00" });
  assert.equal(src.parseWatches(list(watch), now)[0].number, 1);
  assert.equal(src.parseWatches(list(watch), now + 3 * HOUR).length, 0);
});

test("reports read quoted remarks and skip other kinds of weather", () => {
  const csv = [
    "VALID,VALID2,LAT,LON,MAG,WFO,TYPECODE,TYPETEXT,CITY,COUNTY,STATE,SOURCE,REMARK,UGC,UGCNAME,QUALIFIER",
    '202405061849,2024/05/06 18:49,44.90,-103.06,None,UNR,T,TORNADO,18 SE Hoover,Butte,SD,Storm Chaser,"On the ground, 5 ""long"" minutes",SDC019,Butte,',
    "202405061907,2024/05/06 19:07,44.96,-103.09,None,UNR,T,FUNNEL CLOUD,Hoover,Butte,SD,Public,None,SDC019,Butte,",
    "202405061920,2024/05/06 19:20,44.96,-103.09,None,UNR,T,TORNADO,Hoover,Butte,SD,Public,None,SDC019,Butte,",
    ""
  ].join("\r\n");
  const reports = src.parseReports(csv);
  assert.equal(reports.length, 2);
  assert.equal(reports[0].issued, Date.UTC(2024, 4, 6, 18, 49));
  assert.equal(reports[0].text, 'On the ground, 5 "long" minutes');
  assert.equal(reports[1].text, "");
  assert.throws(() => src.parseReports("<html>"), /Unexpected answer/);
});

test("surveyed paths keep unrated tornadoes and leave out wind damage", () => {
  const line = {
    type: "LineString",
    coordinates: [
      [-96.5, 36.6],
      [-96.0, 36.8]
    ]
  };
  const path = (efscale) => feature({ globalid: efscale, efscale, starttime: 1715042340000, width: 1700 }, line);
  const items = src.parseSurveyedPaths(list(path("EF4"), path("EFU"), path("UNKNOWN"), path(null), path("TSTM/Wind")));
  assert.deepEqual(
    items.map((p) => p.ef),
    [4, -1, -1, -1]
  );
  assert.equal(items[0].yards, 1700);
});

test("the outlook reads chances and only uses safe colors", () => {
  const area = (label, stroke) => feature({ label, stroke, valid: "202701011630", expire: "202701021200" });
  const items = src.parseOutlook(list(area("0.02", "#1A731D"), area("0.10", "red;x"), area("SIGN", "#000000")), 1);
  assert.deepEqual(
    items.map((o) => [o.chance, o.color]),
    [
      [2, "#1A731D"],
      [10, null]
    ]
  );
  assert.equal(items[0].starts, Date.UTC(2027, 0, 1, 16, 30));
});

test("past warnings: one each, emergencies marked, active ones and other kinds left out", () => {
  const warning = (eventid, more = {}) =>
    feature({
      wfo: "TSA",
      eventid,
      year: 2024,
      phenomena: "TO",
      significance: "W",
      utc_issue: "2024-05-07T02:00:00Z",
      utc_expire: "2024-05-07T03:00:00Z",
      ...more
    });
  const now = Date.parse("2024-05-07T04:00:00Z");
  const items = src.parsePastWarnings(
    list(
      warning(46),
      warning(47),
      warning(47, { status: "CON" }),
      warning(48, { utc_expire: "2024-05-07T04:30:00Z" }),
      warning(49, { phenomena: "SV" })
    ),
    [{ year: 2024, wfo: "TSA", eventid: 47 }],
    now
  );
  assert.deepEqual(
    items.map((w) => [w.id, w.level]),
    [
      ["past-warning-2024-TSA-46", "warning"],
      ["past-warning-2024-TSA-47", "emergency"]
    ]
  );
  throwsOnErrorPage((json) => src.parsePastWarnings(json, []));
  const watch = (TYPE) => feature({ ISSUE: "202405061635", EXPIRE: "202405070003", TYPE, NUM: 187, IS_PDS: true });
  const watches = src.parsePastWatches(list(watch("TOR"), watch("SVR")), now);
  assert.equal(watches.length, 1);
  assert.equal(watches[0].level, "watch", "history doesn't mark PDS");
});

const survey = (points, yards, issued = Date.UTC(2024, 4, 7, 2, 12)) => ({
  kind: "path",
  surveyed: true,
  ef: 4,
  yards,
  issued,
  geometry: { type: "LineString", coordinates: points }
});

test("a listed tornado is dropped only when a surveyed path already shows it", () => {
  const seconds = Date.UTC(2024, 4, 7, 2, 15) / 1000;
  const surveyed = [
    survey(
      [
        [-96.5, 36.6],
        [-96.0, 36.8]
      ],
      1700
    )
  ];
  const row = (lat, lon, late = 0) =>
    src.parseListedTornado([seconds + late, "OK", 4, lat, lon, 36.8, -96, 40, 1700, 33, 2]);
  const left = src.withoutDuplicates(surveyed, [
    row(36.61, -96.49), // the same one
    row(35.0, -96.5), // same time, far away
    row(36.61, -96.49, 3 * 3600) // same place, later
  ]);
  assert.deepEqual(
    left.map((t) => [t.geometry.coordinates[0][1], t.issued / 1000 - seconds]),
    [
      [35.0, 0],
      [36.61, 10800]
    ]
  );
  assert.equal(left[0].surveyed, false);
});

test("damage areas must follow a surveyed path and be about as wide as it", () => {
  const path = survey(
    [
      [-96.5, 36.5],
      [-96.0, 36.5]
    ],
    1000
  );
  const per = geo.milesPerDegree(36.5);
  const strip = (lat, milesWide) => {
    const half = milesWide / per.lat / 2;
    return {
      type: "Polygon",
      coordinates: [
        [
          [-96.4, lat - half],
          [-96.1, lat - half],
          [-96.1, lat + half],
          [-96.4, lat + half],
          [-96.4, lat - half]
        ]
      ]
    };
  };
  const area = (id, geometry, efscale = "EF2") => feature({ globalid: id, efscale }, geometry);
  const kept = src.matchDamageAreas(
    list(
      area("fits", strip(36.5, 0.5)),
      area("blanket", strip(36.5, 5)),
      area("elsewhere", strip(37.5, 0.5)),
      area("wind", strip(36.5, 0.5), "TSTM/Wind"),
      area("empty", { type: "Polygon", coordinates: [] })
    ),
    [path]
  );
  assert.deepEqual(
    kept.map((d) => d.id),
    ["damage-fits"]
  );
});

test("past rotation keeps the strongest mark for each place and quarter hour", () => {
  const mark = (ZTIME, MXDV, lon = -97.9) => ({
    SHAPE: `POINT (${lon} 36.95)`,
    WSR_ID: "KICH",
    CELL_ID: "J0",
    ZTIME,
    MXDV
  });
  const items = src.parsePastRotation({
    result: [
      mark("2024-05-06T23:16:04Z", "60"),
      mark("2024-05-06T23:20:04Z", "86"),
      mark("2024-05-06T23:40:04Z", "50"),
      mark("2024-05-06T23:20:04Z", "40", -96.9),
      { SHAPE: "", ZTIME: "x" }
    ]
  });
  assert.deepEqual(items.map((r) => r.mph).sort(), [46, 58, 99]);
  assert.throws(() => src.parsePastRotation({ error: 1 }), /Unexpected answer/);
});

test("Iowa State is asked one request at a time, with more tries", async () => {
  const origFetch = globalThis.fetch;
  let open = 0;
  let most = 0;
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(url);
    most = Math.max(most, ++open);
    await new Promise((r) => setTimeout(r, 5));
    open--;
    if (asked.length === 1) return new Response("", { status: 503 });
    return new Response(JSON.stringify(list()));
  };
  try {
    const answers = await Promise.all([
      src.loadPastWatches(0, HOUR),
      src.loadPastWarnings(0, HOUR),
      src.loadPastWatches(HOUR, 2 * HOUR)
    ]);
    assert.deepEqual(answers, [[], [], []]);
    assert.equal(most, 1);
    assert.equal(asked[0], asked[1], "the failed one is tried again");
    assert.ok(asked.every((url) => url.startsWith("https://iem.weather.im/")));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("distances, directions and path width are right", () => {
  const miles = geo.distanceMiles([-97, 35], [-96, 35]);
  assert.ok(Math.abs(miles - 56.7) < 0.3, `got ${miles}`);
  assert.equal(Math.round(geo.directionDegrees([-97, 35], [-96, 35])), 90);
  assert.equal(geo.compassName(geo.directionDegrees([-97, 35], [-96.2, 35.65])), "northeast");
  const outline = geo.pathOutline(
    [
      [-97, 35],
      [-96, 35]
    ],
    1760
  );
  const [, south, , north] = geo.boundsOf(outline);
  assert.ok(Math.abs((north - south) * 69.05 - 1) < 0.01, "1,760 yards is a mile across");
  const ring = square(-97, 35, 1).coordinates[0];
  assert.ok(Math.abs(geo.ringArea(ring) - 69.05 * 56.66) < 30);
  assert.ok(
    Math.abs(
      geo.insideLength(
        [
          [-98, 35.5],
          [-95, 35.5]
        ],
        ring
      ) - 56.3
    ) < 1
  );
});

test("only what's in view is drawn, strongest first, up to the limit", () => {
  const path = (id, ef, lon) => ({
    kind: "path",
    id,
    ef,
    geometry: {
      type: "LineString",
      coordinates: [
        [lon, 35],
        [lon + 0.1, 35]
      ]
    }
  });
  const items = [path("a", 0, -97), path("b", 4, -97), path("far", 5, -80), path("c", 2, -97)];
  const { shown, hidden } = pickShown(items, [-98, 34, -96, 36], 2);
  assert.deepEqual(
    shown.map((i) => i.id),
    ["b", "c"]
  );
  assert.equal(hidden, 1);
});

test("history dates: whole local days, 31 at most, from 1950 on, never in the future", () => {
  const now = new Date(2026, 5, 15, 12).getTime();
  const check = (from, to) => checkHistoryDates(from, to, now);
  assert.equal(check("2024-05-01", "2024-05-31"), "");
  assert.equal(check("2024-05-01", "2024-06-01"), "Choose 31 days or fewer.");
  assert.equal(check("2024-03-01", "2024-03-31"), "", "a clock change doesn't add a day");
  assert.match(check("2024-05-07", "2024-05-06"), /before/);
  assert.match(check("2026-06-15", "2026-06-16"), /future/);
  assert.match(check("1949-12-31", "1950-01-02"), /1950/);
  assert.match(check("", "2024-05-06"), /both dates/);

  const custom = { range: "custom", from: "2024-05-06", to: "2024-05-07" };
  const { start, end } = historyWindow(custom, now);
  assert.equal(start, new Date(2024, 4, 6).getTime());
  assert.equal(end, new Date(2024, 4, 8).getTime());
  assert.match(historyTitle(custom, now), /^May 6\s*–\s*7, 2024$/u);
  assert.deepEqual(historyWindow({ range: 12 }, now), { start: now - 12 * HOUR, end: now });
});

test("cards use plain words, keep their warnings, and escape outside text", () => {
  const path = cardHtml({ ...survey([[-96, 36]], 1700), miles: 41, injuries: 33, deaths: 2, text: "<img onerror=x>" });
  assert.match(path, /Tornado path, EF4/);
  assert.match(path, /1,700 yards/);
  assert.doesNotMatch(path, /<img/);
  assert.match(cardHtml({ ...survey([[-96, 36]], 50), surveyed: false }), /straight line/);

  const storm = { kind: "storm", level: 1, tornado: 7, hail: 50, wind: 20, mph: 35, toward: 48, hailInches: 1 };
  assert.match(cardHtml(storm), /Computer estimate from radar, not a warning\./);
  assert.match(cardHtml(storm), /northeast at 35 mph/);

  const warning = { kind: "warning", issued: 1, expires: 2 };
  assert.match(cardHtml({ ...warning, level: "warning", past: true }), /<h3>Past tornado warning<\/h3>/);
  assert.match(cardHtml({ ...warning, level: "emergency", past: true }), /<h3>Past tornado emergency<\/h3>/);
  assert.match(cardHtml({ ...warning, level: "pds" }), /<h3>PDS tornado warning<\/h3>/);

  const zone = (FLD_ZONE, ZONE_SUBTY) => floodZone({ FLD_ZONE, ZONE_SUBTY }).title;
  assert.equal(zone("AE", "FLOODWAY"), "Floodway");
  assert.equal(zone("AE", null), "High flood risk");
  assert.equal(zone("X", "0.2 PCT ANNUAL CHANCE FLOOD HAZARD"), "Moderate flood risk");
  assert.equal(zone("X", "AREA OF MINIMAL FLOOD HAZARD"), "Low flood risk");
  assert.match(cardHtml(floodZone({ FLD_ZONE: "AE" })), /Not for insurance decisions/);
});

test("saved map choices fall back to the defaults when they aren't valid", () => {
  assert.equal(mapPreference("stormStrength"), "rotating");
  setMapPreference("stormStrength", "strong");
  assert.equal(mapPreference("stormStrength"), "strong");
  saved.set("map_history_hours", "9999");
  assert.equal(mapPreference("historyHours"), 24);
});

test("flight estimates match the plan's table", () => {
  assert.deepEqual(
    [10, 15, 30, 60].map((s) => monthlyEstimateText(s).match(/about ([\d,]+)/)[1]),
    ["833", "1,250", "2,500", "5,000"]
  );
  assert.equal(
    flightUsageText({ used: 10, limit: 500, remaining: 490, period: "day" }, 30),
    "10 of 500 requests used today. About 4.1 viewing hours left at 30 seconds."
  );
  assert.equal(flightUsageText(null, 30), "");
});
