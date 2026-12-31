import assert from "node:assert/strict";
import test from "node:test";
import { classifyDispatchOutcomes } from "../src/dispatch/dispatcher.js";
import { queryNotificationHistory } from "../src/dispatch/history.js";
import {
  AIRNOW_RE_ALERT_COOLDOWN_MS,
  evaluateAlertLifecycle,
  getAirNowCategoryRank,
  getSwpcScaleRank,
  getTsunamiTierRank,
  isOfficialBulletinAlert,
  mergeAlertRecords
} from "../src/engine/lifecycle.js";
import worker from "../src/index.js";
import { FEED_ENDPOINTS } from "../src/pipeline-metadata.js";
import { MemoryStorageAdapter } from "../src/storage/memory.js";

const BASE_NOW = Date.parse("2026-10-09T14:00:00.000Z"); // 10:00 AM EDT (outside quiet hours)
const BASE_EXPIRES = "2026-10-09T15:00:00.000Z";
const EXTENDED_EXPIRES = "2026-10-09T15:30:00.000Z"; // +30 min (>= 15 min)

test("isOfficialBulletinAlert: recognizes nws, nhc, tsunami, and tsunami_gov via getAlertProvider", () => {
  assert.equal(isOfficialBulletinAlert({ id: "nws:1", source: "nws", event: "Tornado Warning" }), true);
  assert.equal(isOfficialBulletinAlert({ id: "nhc:1", source: "nhc", event: "Hurricane Warning" }), true);
  assert.equal(isOfficialBulletinAlert({ id: "tsunami:1", source: "tsunami", event: "Tsunami Warning" }), true);
  assert.equal(isOfficialBulletinAlert({ id: "tsunami:2", source: "tsunami_gov", event: "Tsunami Warning" }), true);
  assert.equal(isOfficialBulletinAlert({ id: "tsunami:PHEB-1", event: "Tsunami Advisory" }), true);

  // Non-bulletin / observation / outlook feeds must NOT qualify
  assert.equal(isOfficialBulletinAlert({ id: "tides:1", source: "tides", event: "Coastal Flood" }), false);
  assert.equal(isOfficialBulletinAlert({ id: "usgs:1", source: "usgs", event: "M5.2 Earthquake" }), false);
  assert.equal(isOfficialBulletinAlert({ id: "nifc:1", source: "nifc", event: "Wildfire" }), false);
  assert.equal(isOfficialBulletinAlert({ id: "airnow:1", source: "airnow", event: "Air Quality" }), false);
  assert.equal(isOfficialBulletinAlert({ id: "spc:1", source: "spc", event: "Severe Weather Outlook" }), false);
  assert.equal(isOfficialBulletinAlert(null), false);
});

test("evaluateAlertLifecycle: simultaneous extension and expansion with extended enabled emits both for disjoint facility sets", () => {
  const record = {
    firstSentAt: BASE_NOW - 10 * 60 * 1000,
    lastSentAt: BASE_NOW - 10 * 60 * 1000,
    expiresAt: BASE_EXPIRES,
    notifiedFacilityIds: ["FAC-1"]
  };
  const alert = {
    id: "nws:tor-1",
    source: "nws",
    event: "Tornado Warning",
    expires: EXTENDED_EXPIRES,
    affectedFacilityIds: ["FAC-1", "FAC-2"]
  };

  const result = evaluateAlertLifecycle({
    alert,
    record,
    scopeConfig: {},
    now: BASE_NOW
  });

  assert.equal(result.dispatchItems.length, 2, "Expected both extended and expansion items");

  const extendedItem = result.dispatchItems.find((i) => i.dispatchType === "extended");
  const expansionItem = result.dispatchItems.find((i) => i.dispatchType === "expansion");

  assert.ok(extendedItem, "Expected an extended dispatch item");
  assert.ok(expansionItem, "Expected an expansion dispatch item");
  assert.deepEqual(extendedItem.affectedIds, ["FAC-1"], "extended should target only previously notified facilities");
  assert.deepEqual(extendedItem.newlyAffectedIds, ["FAC-1"]);
  assert.deepEqual(expansionItem.affectedIds, ["FAC-2"], "expansion should target only newly affected facilities");
  assert.deepEqual(expansionItem.newlyAffectedIds, ["FAC-2"]);
  assert.equal(result.endedAlerts.length, 0);
  // Input record must not be mutated
  assert.deepEqual(record.notifiedFacilityIds, ["FAC-1"]);
  assert.equal(record.expiresAt, BASE_EXPIRES);
});

test("evaluateAlertLifecycle: simultaneous extension and expansion with extended disabled suppresses extended but still emits expansion and updates expiresAt", () => {
  const record = {
    firstSentAt: BASE_NOW - 10 * 60 * 1000,
    lastSentAt: BASE_NOW - 10 * 60 * 1000,
    expiresAt: BASE_EXPIRES,
    notifiedFacilityIds: ["FAC-1"]
  };
  const alert = {
    id: "nws:tor-2",
    source: "nws",
    event: "Tornado Warning",
    expires: EXTENDED_EXPIRES,
    affectedFacilityIds: ["FAC-1", "FAC-2"]
  };
  const scopeConfig = {
    notificationRules: {
      "nws:Tornado Warning": { extended: false }
    }
  };

  const result = evaluateAlertLifecycle({
    alert,
    record,
    scopeConfig,
    now: BASE_NOW
  });

  assert.equal(result.dispatchItems.length, 1, "Expected only expansion dispatch when extended is disabled");
  assert.equal(result.dispatchItems[0].dispatchType, "expansion");
  assert.deepEqual(result.dispatchItems[0].affectedIds, ["FAC-2"]);
  assert.deepEqual(result.dispatchItems[0].newlyAffectedIds, ["FAC-2"]);
  assert.equal(result.suppressed.length, 1);
  assert.equal(result.suppressed[0].type, "extended");
  assert.equal(result.suppressed[0].reason, "trigger_disabled");
  assert.ok(result.recordMutation, "Expected explicit recordMutation to advance expiresAt");
  assert.equal(result.recordMutation.expiresAt, EXTENDED_EXPIRES);
});

test("evaluateAlertLifecycle: suppressed extension updates record.expiresAt so next poll does not re-trigger extension logic", () => {
  const initialRecord = {
    firstSentAt: BASE_NOW - 20 * 60 * 1000,
    lastSentAt: BASE_NOW - 20 * 60 * 1000,
    expiresAt: BASE_EXPIRES,
    notifiedFacilityIds: ["FAC-1"]
  };
  const alert = {
    id: "nws:ffw-1",
    source: "nws",
    event: "Flash Flood Warning",
    expires: EXTENDED_EXPIRES,
    affectedFacilityIds: ["FAC-1"]
  };
  const scopeConfig = {
    notificationRules: {
      "nws:Flash Flood Warning": { extended: false }
    }
  };

  // Poll 1: Extension is suppressed, but recordMutation advances expiresAt while preserving lastSentAt
  const poll1 = evaluateAlertLifecycle({
    alert,
    record: initialRecord,
    scopeConfig,
    now: BASE_NOW
  });
  assert.equal(poll1.dispatchItems.length, 0);
  assert.equal(poll1.suppressed.length, 1);
  assert.equal(poll1.suppressed[0].type, "extended");
  assert.ok(poll1.recordMutation, "Suppressed extension must return recordMutation");
  assert.equal(poll1.recordMutation.expiresAt, EXTENDED_EXPIRES);
  assert.equal(poll1.recordMutation.lastSentAt, initialRecord.lastSentAt);

  // Poll 2: Using the persisted mutated record, extension logic does not re-trigger
  const poll2 = evaluateAlertLifecycle({
    alert,
    record: poll1.recordMutation,
    scopeConfig,
    now: BASE_NOW + 5 * 60 * 1000
  });
  assert.equal(poll2.dispatchItems.length, 0);
  assert.equal(poll2.suppressed.length, 0, "Next poll must not re-evaluate suppressed extension");
  assert.equal(poll2.recordMutation, null, "Next poll must not emit redundant record mutation");
});

test("evaluateAlertLifecycle: a tsunami alert that is lowered and raised again notifies again", () => {
  const now = Date.now();
  const alert = (event) => ({
    id: "tsunami:ptwc:1:wehw",
    source: "tsunami_gov",
    event,
    expires: new Date(now + 3600000).toISOString(),
    affectedFacilityIds: ["F1"]
  });
  const run = (event, record) =>
    evaluateAlertLifecycle({
      alert: alert(event),
      record,
      scopeConfig: {},
      scopeActiveHazardsByFac: new Map([["F1", new Set(["tsunami"])]]),
      now,
      recordKey: "r"
    });
  const record = {
    status: "active",
    event: "Tsunami Warning",
    tsunamiTierRank: 3,
    notifiedFacilityIds: ["F1"],
    expiresAt: alert("").expires
  };
  const lowered = run("Tsunami Advisory", record);
  assert.equal(lowered.dispatchItems.length, 0);
  assert.equal(lowered.recordMutation.tsunamiTierRank, 1);
  assert.equal(run("Tsunami Warning", lowered.recordMutation).dispatchItems.length, 1);
});

test("evaluateAlertLifecycle: tsunami_gov suppresses routine expiry extensions, re-notifies on tier upgrades, and marks preliminary narrowing as correction", () => {
  assert.equal(getTsunamiTierRank({ event: "Tsunami Advisory" }), 1);
  assert.equal(getTsunamiTierRank({ event: "Tsunami Watch" }), 2);
  assert.equal(getTsunamiTierRank({ event: "Tsunami Warning" }), 3);
  assert.equal(getTsunamiTierRank({ event: "Tsunami Cancellation" }), null);

  const record = {
    firstSentAt: BASE_NOW - 30 * 60 * 1000,
    lastSentAt: BASE_NOW - 30 * 60 * 1000,
    expiresAt: BASE_EXPIRES,
    event: "Tsunami Watch",
    tsunamiTierRank: 2,
    notifiedFacilityIds: ["FAC-COAST"]
  };
  const tsunamiWatchExtended = {
    id: "tsunami:ntwc:so1437",
    source: "tsunami_gov",
    event: "Tsunami Watch",
    expires: EXTENDED_EXPIRES,
    affectedFacilityIds: ["FAC-COAST"]
  };

  // Routine 30-minute continuation update -> zero dispatches, expiresAt advances silently
  const resExtended = evaluateAlertLifecycle({
    alert: tsunamiWatchExtended,
    record,
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(resExtended.dispatchItems.length, 0, "Routine tsunami expiry extension must not emit [EXTENDED]");
  assert.equal(resExtended.recordMutation?.expiresAt, EXTENDED_EXPIRES);

  // Upgrade from Tsunami Watch (rank 2) to Tsunami Warning (rank 3) -> re-notifies
  const resUpgrade = evaluateAlertLifecycle({
    alert: { ...tsunamiWatchExtended, event: "Tsunami Warning" },
    record,
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(resUpgrade.dispatchItems.length, 1);
  assert.equal(resUpgrade.dispatchItems[0].dispatchType, "new");
  assert.deepEqual(resUpgrade.dispatchItems[0].affectedIds, ["FAC-COAST"]);

  // Preliminary fallback narrowed by official CAP bulletin -> emits correction instead of early cancellation
  const prelimRecord = {
    firstSentAt: BASE_NOW - 5 * 60 * 1000,
    lastSentAt: BASE_NOW - 5 * 60 * 1000,
    expiresAt: BASE_EXPIRES,
    event: "Tsunami Warning",
    tsunamiTierRank: 3,
    isPreliminary: true,
    notifiedFacilityIds: ["FAC-COAST", "FAC-INLAND"]
  };
  const resNarrowed = evaluateAlertLifecycle({
    alert: {
      id: "tsunami:ntwc:so1437",
      source: "tsunami_gov",
      event: "Tsunami Warning",
      expires: BASE_EXPIRES,
      isPreliminary: false,
      affectedFacilityIds: ["FAC-COAST"]
    },
    record: prelimRecord,
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(resNarrowed.dispatchItems.length, 0);
  assert.equal(resNarrowed.endedAlerts.length, 1);
  assert.equal(resNarrowed.endedAlerts[0].resolutionType, "correction");
  assert.equal(resNarrowed.endedAlerts[0].isPreliminaryCorrection, true);
  assert.deepEqual(resNarrowed.endedAlerts[0].affectedFacilityIds, ["FAC-INLAND"]);
  assert.equal(resNarrowed.recordMutation?.isPreliminary, false);
});

test("evaluateAlertLifecycle: simultaneous extension, expansion, and contraction emits all three cleanly", () => {
  const record = {
    firstSentAt: BASE_NOW - 10 * 60 * 1000,
    lastSentAt: BASE_NOW - 10 * 60 * 1000,
    expiresAt: BASE_EXPIRES,
    notifiedFacilityIds: ["FAC-1", "FAC-2"]
  };
  const alert = {
    id: "nws:svr-1",
    source: "nws",
    event: "Severe Thunderstorm Warning",
    expires: EXTENDED_EXPIRES,
    affectedFacilityIds: ["FAC-1", "FAC-3"] // FAC-1 remains, FAC-2 contracted, FAC-3 expanded
  };

  const result = evaluateAlertLifecycle({
    alert,
    record,
    scopeConfig: {},
    scopeActiveHazardsByFac: new Map(),
    now: BASE_NOW
  });

  const extendedItem = result.dispatchItems.find((i) => i.dispatchType === "extended");
  const expansionItem = result.dispatchItems.find((i) => i.dispatchType === "expansion");

  assert.ok(extendedItem);
  assert.ok(expansionItem);
  assert.deepEqual(extendedItem.affectedIds, ["FAC-1"]);
  assert.deepEqual(expansionItem.affectedIds, ["FAC-3"]);
  assert.equal(result.endedAlerts.length, 1);
  assert.equal(result.endedAlerts[0].isPartialCancellation, true);
  assert.deepEqual(result.endedAlerts[0].affectedFacilityIds, ["FAC-2"]);
  assert.deepEqual(result.recordMutation?.notifiedFacilityIds, ["FAC-1", "FAC-3"]);
});

test("evaluateAlertLifecycle: when all previously notified facilities contract and new ones expand during extension, skips empty extended dispatch", () => {
  const record = {
    firstSentAt: BASE_NOW - 10 * 60 * 1000,
    lastSentAt: BASE_NOW - 10 * 60 * 1000,
    expiresAt: BASE_EXPIRES,
    notifiedFacilityIds: ["FAC-1"]
  };
  const alert = {
    id: "nws:svr-shift",
    source: "nws",
    event: "Severe Thunderstorm Warning",
    expires: EXTENDED_EXPIRES,
    affectedFacilityIds: ["FAC-2"]
  };

  const result = evaluateAlertLifecycle({
    alert,
    record,
    scopeConfig: {},
    scopeActiveHazardsByFac: new Map(),
    now: BASE_NOW
  });

  assert.equal(result.dispatchItems.length, 1);
  assert.equal(result.dispatchItems[0].dispatchType, "expansion");
  assert.deepEqual(result.dispatchItems[0].affectedIds, ["FAC-2"]);
  assert.equal(result.endedAlerts.length, 1);
  assert.deepEqual(result.endedAlerts[0].affectedFacilityIds, ["FAC-1"]);
  assert.equal(result.recordMutation?.expiresAt, EXTENDED_EXPIRES);
  assert.deepEqual(result.recordMutation?.notifiedFacilityIds, ["FAC-2"]);
});

test("evaluateAlertLifecycle: preserves new alert, disturbance probability deltas, disturbance quiet hours, and tornado escalation", () => {
  // 1. Brand new alert
  const newRes = evaluateAlertLifecycle({
    alert: {
      id: "nws:new-1",
      source: "nws",
      event: "Tornado Warning",
      expires: BASE_EXPIRES,
      affectedFacilityIds: ["FAC-1"]
    },
    record: null,
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(newRes.dispatchItems.length, 1);
  assert.equal(newRes.dispatchItems[0].dispatchType, "new");

  // 2. Disturbance suppressed during quiet hours (03:00 UTC = 11:00 PM EDT)
  const quietNow = Date.parse("2026-10-09T03:00:00.000Z");
  const distQuietRes = evaluateAlertLifecycle({
    alert: {
      id: "nhc:dist-1",
      source: "nhc",
      isDisturbance: true,
      isBasinWide: true,
      name: "Invest 91L",
      basin: "Atlantic",
      event: "Tropical Disturbance",
      prob48h: 50,
      prob7d: 60,
      affectedFacilityIds: []
    },
    record: null,
    scopeConfig: {
      timeZone: "America/New_York",
      quietHours: { enabled: true, startTime: "20:00", endTime: "08:00" }
    },
    now: quietNow
  });
  assert.equal(distQuietRes.dispatchItems.length, 0);
  assert.equal(distQuietRes.suppressed[0]?.reason, "disturbance_quiet_hours");

  // 3. Disturbance probability increase
  const distIncRes = evaluateAlertLifecycle({
    alert: {
      id: "nhc:dist-1",
      source: "nhc",
      isDisturbance: true,
      isBasinWide: true,
      name: "Invest 91L",
      basin: "Atlantic",
      event: "Tropical Disturbance",
      prob48h: 40,
      prob7d: 60,
      affectedFacilityIds: []
    },
    record: {
      firstSentAt: BASE_NOW - 3600000,
      lastSentAt: BASE_NOW - 3600000,
      prob48h: 20,
      prob7d: 50,
      notifiedFacilityIds: []
    },
    scopeConfig: { timeZone: "America/New_York" },
    now: BASE_NOW
  });
  assert.equal(distIncRes.dispatchItems.length, 1);
  assert.equal(distIncRes.dispatchItems[0].dispatchType, "increased");
  assert.match(distIncRes.dispatchItems[0].deltaNotes, /48h formation likelihood rose from 20% to 40%/);

  // 4. Tornado Radar -> Verified escalation
  const torEscRes = evaluateAlertLifecycle({
    alert: {
      id: "nws:tor-esc",
      source: "nws",
      event: "Tornado Warning",
      expires: EXTENDED_EXPIRES,
      telemetry: { tornadoClassification: "Verified" },
      affectedFacilityIds: ["FAC-1"]
    },
    record: {
      firstSentAt: BASE_NOW - 300000,
      lastSentAt: BASE_NOW - 300000,
      expiresAt: BASE_EXPIRES,
      tornadoClassification: "Radar",
      notifiedFacilityIds: ["FAC-1"]
    },
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(torEscRes.dispatchItems.length, 1);
  assert.equal(torEscRes.dispatchItems[0].dispatchType, "new");
});

test("mergeAlertRecords: merges notifiedFacilityIds union, earliest firstSentAt, latest lastSentAt, and latest expiresAt", () => {
  const merged = mergeAlertRecords(
    {
      firstSentAt: 1000,
      lastSentAt: 2000,
      expiresAt: BASE_EXPIRES,
      notifiedFacilityIds: ["FAC-1"],
      tornadoClassification: "Radar"
    },
    {
      firstSentAt: 1500,
      lastSentAt: 3000,
      expiresAt: EXTENDED_EXPIRES,
      notifiedFacilityIds: ["FAC-2"],
      tornadoClassification: "Verified"
    }
  );

  assert.equal(merged.firstSentAt, 1000);
  assert.equal(merged.lastSentAt, 3000);
  assert.equal(merged.expiresAt, EXTENDED_EXPIRES);
  assert.deepEqual(merged.notifiedFacilityIds, ["FAC-1", "FAC-2"]);
  assert.equal(merged.tornadoClassification, "Verified");
});

test("worker.scheduled: merges ALERT_RECORD once per recordKey on simultaneous extension + expansion and persists suppressed extension expiresAt", async () => {
  const baseStorage = new MemoryStorageAdapter();
  const writtenAlertRecords = [];

  const instrumentedStorage = {
    async get(key, type) {
      return baseStorage.get(key, type);
    },
    async put(key, value, opts) {
      if (String(key).startsWith("ALERT_RECORD:")) {
        writtenAlertRecords.push({ key, value: JSON.parse(value) });
      }
      return baseStorage.put(key, value, opts);
    },
    async delete(key) {
      return baseStorage.delete(key);
    },
    async list(opts) {
      return baseStorage.list(opts);
    }
  };

  await baseStorage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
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
        tsunami: { enabled: false }
      },
      notificationRules: {
        "nws:Tornado Warning": { extended: true },
        "nws:Flash Flood Warning": { extended: false }
      },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );

  await baseStorage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 },
      { id: "FAC-2", name: "Plant Beta", state: "SC", zoneUgc: "SCZ008", lat: 34.85, lon: -82.39 }
    ])
  );

  const nowMs = Date.now();
  const initialExp = new Date(nowMs + 60 * 60 * 1000).toISOString();
  const extendedExp = new Date(nowMs + 90 * 60 * 1000).toISOString();

  // Seed existing records for both alerts (currently only FAC-1 notified, expires at initialExp)
  await baseStorage.put(
    "ALERT_RECORD:nws:KGSP:TO:W:0001",
    JSON.stringify({
      firstSentAt: nowMs - 10 * 60 * 1000,
      lastSentAt: nowMs - 10 * 60 * 1000,
      expiresAt: initialExp,
      notifiedFacilityIds: ["FAC-1"]
    })
  );
  await baseStorage.put(
    "ALERT_RECORD:nws:KGSP:FF:W:0002",
    JSON.stringify({
      firstSentAt: nowMs - 10 * 60 * 1000,
      lastSentAt: nowMs - 10 * 60 * 1000,
      expiresAt: initialExp,
      notifiedFacilityIds: ["FAC-1"]
    })
  );

  const sentTelegramMessages = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            // Alert 1: Tornado Warning extends +30m AND expands to FAC-2 (extended enabled)
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.TOR_BOTH",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.TOR_BOTH",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning extended and expanded",
                expires: extendedExp,
                geocode: { UGC: ["SCZ007", "SCZ008"] },
                parameters: { VTEC: ["/O.EXT.KGSP.TO.W.0001.261009T1200Z-261009T1530Z/"] }
              }
            },
            // Alert 2: Flash Flood Warning extends +30m (extended disabled, no expansion)
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.FFW_SUPPRESSED",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.FFW_SUPPRESSED",
                event: "Flash Flood Warning",
                severity: "Severe",
                headline: "Flash Flood Warning extended only",
                expires: extendedExp,
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.EXT.KGSP.FF.W.0002.261009T1200Z-261009T1530Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  const env = {
    HAZARD_STORAGE: instrumentedStorage,
    TELEGRAM_BOT_TOKEN: "mock-token",
    TELEGRAM_CHAT_ID: "mock-chat"
  };

  try {
    // Poll 1
    await worker.scheduled({}, env, {});

    // Verify Tornado Warning was written ONCE to KV with merged union of notifiedFacilityIds and latest expiresAt
    const torWrites = writtenAlertRecords.filter((w) => w.key === "ALERT_RECORD:nws:KGSP:TO:W:0001");
    assert.equal(torWrites.length, 1, "Simultaneous extension + expansion must merge and write ALERT_RECORD once");
    assert.deepEqual(
      [...torWrites[0].value.notifiedFacilityIds].sort(),
      ["FAC-1", "FAC-2"],
      "Merged ALERT_RECORD must contain union of all notified facilities"
    );
    assert.equal(torWrites[0].value.expiresAt, extendedExp, "Merged ALERT_RECORD must store latest expiresAt");

    // Verify Flash Flood Warning suppressed extension still persisted updated expiresAt without dispatching
    const ffwWrites = writtenAlertRecords.filter((w) => w.key === "ALERT_RECORD:nws:KGSP:FF:W:0002");
    assert.equal(ffwWrites.length, 1, "Suppressed extension must persist updated expiresAt");
    assert.equal(ffwWrites[0].value.expiresAt, extendedExp);

    const allTelegramText = sentTelegramMessages.map((m) => m.text).join("\n");
    assert.match(allTelegramText, /EXTENDED/, "Expected EXTENDED dispatch for Tornado Warning");
    assert.match(
      allTelegramText,
      /EXPANDED WARNING AREA/,
      "Expected EXPANDED WARNING AREA dispatch for Tornado Warning"
    );
    assert.doesNotMatch(allTelegramText, /Flash Flood Warning/, "Suppressed Flash Flood Warning must not dispatch");

    // Poll 2 with identical feed payload -> zero dispatches and zero KV ALERT_RECORD writes
    writtenAlertRecords.length = 0;
    sentTelegramMessages.length = 0;
    await worker.scheduled({}, env, {});

    assert.equal(sentTelegramMessages.length, 0, "Second poll must not re-dispatch");
    assert.equal(writtenAlertRecords.length, 0, "Second poll must not rewrite unchanged ALERT_RECORDs");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("classifyDispatchOutcomes: distinguishes suppressed, delivered (full and partial), and total_failure states", () => {
  const empty = classifyDispatchOutcomes([]);
  assert.equal(empty.state, "suppressed");
  assert.equal(empty.attemptedCount, 0);
  assert.equal(empty.isTotalFailure, false);
  assert.equal(empty.shouldPersist, true);

  const skippedOnly = classifyDispatchOutcomes([
    { channel: "fcm", success: false, skipped: true, reason: "all_devices_muted" },
    { channel: "telegram", success: false, suppressed: true, status: "suppressed" }
  ]);
  assert.equal(skippedOnly.state, "suppressed");
  assert.equal(skippedOnly.attemptedCount, 0);
  assert.equal(skippedOnly.skippedOrSuppressedCount, 2);
  assert.equal(skippedOnly.isTotalFailure, false);
  assert.equal(skippedOnly.shouldPersist, true);

  const allFailed = classifyDispatchOutcomes([
    { channel: "email", success: false, error: "HTTP 503" },
    { channel: "telegram", success: false, error: "HTTP 502" }
  ]);
  assert.equal(allFailed.state, "total_failure");
  assert.equal(allFailed.attemptedCount, 2);
  assert.equal(allFailed.succeededCount, 0);
  assert.equal(allFailed.failedCount, 2);
  assert.deepEqual(allFailed.failedChannels, ["email", "telegram"]);
  assert.equal(allFailed.isTotalFailure, true);
  assert.equal(allFailed.shouldPersist, false);

  const skippedPlusFailed = classifyDispatchOutcomes([
    { channel: "fcm", success: false, skipped: true, reason: "missing_topic" },
    { channel: "email", success: false, error: "HTTP 503" }
  ]);
  assert.equal(skippedPlusFailed.state, "total_failure");
  assert.equal(skippedPlusFailed.attemptedCount, 1);
  assert.equal(skippedPlusFailed.isTotalFailure, true);
  assert.equal(skippedPlusFailed.shouldPersist, false);

  const partialSuccess = classifyDispatchOutcomes([
    { channel: "email", success: false, error: "HTTP 503" },
    { channel: "telegram", success: true }
  ]);
  assert.equal(partialSuccess.state, "delivered");
  assert.equal(partialSuccess.attemptedCount, 2);
  assert.equal(partialSuccess.succeededCount, 1);
  assert.equal(partialSuccess.failedCount, 1);
  assert.equal(partialSuccess.isTotalFailure, false);
  assert.equal(partialSuccess.shouldPersist, true);
});

test("worker.queue: total channel failure on active alert skips dedup write, flushes failed history, and triggers message.retry() until recovery", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600 * 1000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_fail_test", from: "alerts@example.com" }
      },
      feeds: { nws: { enabled: true } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "fac_retry_1",
        name: "Retry Plant",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93,
        ownerUid: "u_retry"
      }
    ])
  );
  await storage.put("GROUPS", JSON.stringify([]));
  await storage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_retry: {
        uid: "u_retry",
        email: "ops@example.com",
        role: "user",
        status: "approved",
        prefs: {
          channels: { email: { enabled: true, recipients: "ops@example.com" } },
          feeds: { nws: { enabled: true } }
        }
      }
    })
  );

  const snapshotKey = "DISPATCH_SNAPSHOT:snap_retry_active";
  await storage.put(
    snapshotKey,
    JSON.stringify({
      snapshotId: "snap_retry_active",
      now,
      activeAlerts: [
        {
          id: "nws:VTEC:KGSP:TO.W:0501",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          headline: "Tornado Warning for Spartanburg",
          expires: futureExpiry,
          affectedFacilityIds: ["fac_retry_1"]
        }
      ],
      prevAlerts: []
    })
  );

  let failUpstream = true;
  let emailAttempts = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("api.resend.com")) {
      emailAttempts++;
      if (failUpstream) {
        return new Response("Upstream Unavailable", { status: 503 });
      }
      return new Response(JSON.stringify({ id: "email_ok_after_retry" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" };

  try {
    // Attempt 1: total failure -> skip dedup write, flush failed history, call retry()
    const acked1 = [];
    const retried1 = [];
    await worker.queue(
      {
        queue: "region-alerts-dispatch",
        messages: [
          {
            id: "msg_active_1",
            body: { type: "user_dispatch", uid: "u_retry", snapshotKey, enqueuedAt: now },
            ack: () => acked1.push("msg_active_1"),
            retry: () => retried1.push("msg_active_1")
          }
        ]
      },
      env,
      {}
    );

    assert.equal(emailAttempts, 1, "Email channel should have been attempted");
    assert.deepEqual(acked1, [], "Message must NOT be acked on total channel failure");
    assert.deepEqual(retried1, ["msg_active_1"], "Message must be retried on total channel failure");

    const stateAfterFail = await storage.get("USER_DISPATCH_STATE:u_retry", "json");
    assert.equal(stateAfterFail, null, "USER_DISPATCH_STATE must NOT be persisted when all channels fail");

    const historyAfterFail = await queryNotificationHistory(storage, { limit: 10 });
    assert.equal(historyAfterFail.items.length, 1, "Failed dispatch attempt must still be flushed to history");
    assert.equal(historyAfterFail.items[0].status, "failed");

    // Attempt 2: upstream recovers -> delivers, persists dedup state, calls ack()
    failUpstream = false;
    const acked2 = [];
    const retried2 = [];
    await worker.queue(
      {
        queue: "region-alerts-dispatch",
        messages: [
          {
            id: "msg_active_1",
            body: { type: "user_dispatch", uid: "u_retry", snapshotKey, enqueuedAt: now },
            ack: () => acked2.push("msg_active_1"),
            retry: () => retried2.push("msg_active_1")
          }
        ]
      },
      env,
      {}
    );

    assert.equal(emailAttempts, 2, "Retry should re-attempt email delivery");
    assert.deepEqual(acked2, ["msg_active_1"], "Message should be acked after delivery succeeds");
    assert.deepEqual(retried2, [], "Message must not retry after delivery succeeds");

    const stateAfterRecovery = await storage.get("USER_DISPATCH_STATE:u_retry", "json");
    assert.ok(
      stateAfterRecovery?.records?.["nws:VTEC:KGSP:TO.W:0501"],
      "Dedup record must be persisted once channel delivery succeeds"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.queue: total channel failure on all-clear persists status resolved before delivery, flushes failed history, and still delivers on retry", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600 * 1000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_ac_test", from: "alerts@example.com" }
      },
      feeds: { nws: { enabled: true } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "fac_ac_1",
        name: "AllClear Plant",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93,
        ownerUid: "u_ac"
      }
    ])
  );
  await storage.put("GROUPS", JSON.stringify([]));
  await storage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_ac: {
        uid: "u_ac",
        email: "ac@example.com",
        role: "user",
        status: "approved",
        prefs: {
          quietHours: { enabled: false },
          channels: { email: { enabled: true, recipients: "ac@example.com" } },
          feeds: { nws: { enabled: true } }
        }
      }
    })
  );

  // Seed prior active alert record for the user
  await storage.put(
    "USER_DISPATCH_STATE:u_ac",
    JSON.stringify({
      records: {
        "nws:VTEC:KGSP:TO.W:0502": {
          firstSentAt: now - 300000,
          lastSentAt: now - 300000,
          expiresAt: futureExpiry,
          notifiedFacilityIds: ["fac_ac_1"]
        }
      },
      lastUpdated: now - 300000
    })
  );

  const snapshotKey = "DISPATCH_SNAPSHOT:snap_retry_allclear";
  await storage.put(
    snapshotKey,
    JSON.stringify({
      snapshotId: "snap_retry_allclear",
      now,
      activeAlerts: [],
      prevAlerts: [
        {
          id: "nws:VTEC:KGSP:TO.W:0502",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          headline: "Tornado Warning for Spartanburg",
          expires: futureExpiry,
          affectedFacilityIds: ["fac_ac_1"]
        }
      ]
    })
  );

  let failUpstream = true;
  let emailAttempts = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("api.resend.com")) {
      emailAttempts++;
      if (failUpstream) {
        return new Response("Upstream Unavailable", { status: 503 });
      }
      return new Response(JSON.stringify({ id: "email_ac_ok" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" };

  try {
    // Attempt 1: all-clear fails -> status: "resolved" MUST already be persisted before delivery, must flush history and call retry()
    const acked1 = [];
    const retried1 = [];
    await worker.queue(
      {
        queue: "region-alerts-dispatch",
        messages: [
          {
            id: "msg_ac_1",
            body: { type: "user_dispatch", uid: "u_ac", snapshotKey, enqueuedAt: now },
            ack: () => acked1.push("msg_ac_1"),
            retry: () => retried1.push("msg_ac_1")
          }
        ]
      },
      env,
      {}
    );

    assert.equal(emailAttempts, 1);
    assert.deepEqual(acked1, [], "All-clear message must NOT be acked on total failure");
    assert.deepEqual(retried1, ["msg_ac_1"], "All-clear message must be retried on total failure");

    const stateAfterFail = await storage.get("USER_DISPATCH_STATE:u_ac", "json");
    assert.equal(
      stateAfterFail?.records?.["nws:VTEC:KGSP:TO.W:0502"]?.status,
      "resolved",
      "status: 'resolved' must already be persisted before all-clear delivery fails"
    );

    const historyAfterFail = await queryNotificationHistory(storage, { limit: 10 });
    assert.equal(historyAfterFail.items.length, 1, "Failed all-clear attempt must be flushed to history");
    assert.equal(historyAfterFail.items[0].status, "failed");

    // Attempt 2: upstream recovers -> delivers all-clear, writes status: "resolved", calls ack()
    failUpstream = false;
    const acked2 = [];
    const retried2 = [];
    await worker.queue(
      {
        queue: "region-alerts-dispatch",
        messages: [
          {
            id: "msg_ac_1",
            body: { type: "user_dispatch", uid: "u_ac", snapshotKey, enqueuedAt: now },
            ack: () => acked2.push("msg_ac_1"),
            retry: () => retried2.push("msg_ac_1")
          }
        ]
      },
      env,
      {}
    );

    assert.equal(emailAttempts, 2);
    assert.deepEqual(acked2, ["msg_ac_1"]);
    assert.deepEqual(retried2, []);

    const stateAfterRecovery = await storage.get("USER_DISPATCH_STATE:u_ac", "json");
    assert.equal(
      stateAfterRecovery?.records?.["nws:VTEC:KGSP:TO.W:0502"]?.status,
      "resolved",
      "status: 'resolved' must be persisted once all-clear succeeds"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.queue: partial channel success persists dedup state, records failed channel in history, and calls message.ack()", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600 * 1000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        email: { enabled: true, provider: "resend", apiKey: "re_partial_test", from: "alerts@example.com" },
        telegram: { enabled: true, botToken: "tg_partial_token" }
      },
      feeds: { nws: { enabled: true } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "fac_part_1",
        name: "Partial Plant",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93,
        ownerUid: "u_part"
      }
    ])
  );
  await storage.put("GROUPS", JSON.stringify([]));
  await storage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_part: {
        uid: "u_part",
        email: "part@example.com",
        role: "user",
        status: "approved",
        prefs: {
          channels: {
            email: { enabled: true, recipients: "part@example.com" },
            telegram: { enabled: true, chatId: "123456" }
          },
          feeds: { nws: { enabled: true } }
        }
      }
    })
  );

  const snapshotKey = "DISPATCH_SNAPSHOT:snap_partial";
  await storage.put(
    snapshotKey,
    JSON.stringify({
      snapshotId: "snap_partial",
      now,
      activeAlerts: [
        {
          id: "nws:VTEC:KGSP:TO.W:0503",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          headline: "Tornado Warning for Partial Test",
          expires: futureExpiry,
          affectedFacilityIds: ["fac_part_1"]
        }
      ],
      prevAlerts: []
    })
  );

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.resend.com")) {
      return new Response("Resend Outage", { status: 503 });
    }
    if (u.includes("api.telegram.org")) {
      return new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" };

  try {
    const acked = [];
    const retried = [];
    await worker.queue(
      {
        queue: "region-alerts-dispatch",
        messages: [
          {
            id: "msg_partial_1",
            body: { type: "user_dispatch", uid: "u_part", snapshotKey, enqueuedAt: now },
            ack: () => acked.push("msg_partial_1"),
            retry: () => retried.push("msg_partial_1")
          }
        ]
      },
      env,
      {}
    );

    assert.deepEqual(acked, ["msg_partial_1"], "Partial success must ack queue message to prevent duplicate noise");
    assert.deepEqual(retried, [], "Partial success must NOT retry");

    const userState = await storage.get("USER_DISPATCH_STATE:u_part", "json");
    assert.ok(userState?.records?.["nws:VTEC:KGSP:TO.W:0503"], "Dedup record must be persisted on partial success");

    const history = await queryNotificationHistory(storage, { limit: 10 });
    assert.equal(history.items.length, 1);
    const channelsByName = new Map(history.items[0].channels.map((c) => [c.channel, c]));
    assert.equal(channelsByName.get("email")?.status, "failed");
    assert.equal(channelsByName.get("telegram")?.status, "sent");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.queue: zero channels attempted (suppressed/unconfigured) persists dedup state and calls message.ack()", async () => {
  const storage = new MemoryStorageAdapter();
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600 * 1000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {},
      feeds: { nws: { enabled: true } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "fac_supp_1",
        name: "Suppressed Plant",
        state: "SC",
        zoneUgc: "SCZ007",
        lat: 34.95,
        lon: -81.93,
        ownerUid: "u_supp"
      }
    ])
  );
  await storage.put("GROUPS", JSON.stringify([]));
  await storage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_supp: {
        uid: "u_supp",
        email: "supp@example.com",
        role: "user",
        status: "approved",
        prefs: {
          channels: {},
          feeds: { nws: { enabled: true } }
        }
      }
    })
  );

  const snapshotKey = "DISPATCH_SNAPSHOT:snap_suppressed";
  await storage.put(
    snapshotKey,
    JSON.stringify({
      snapshotId: "snap_suppressed",
      now,
      activeAlerts: [
        {
          id: "nws:VTEC:KGSP:TO.W:0504",
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          headline: "Tornado Warning Suppressed",
          expires: futureExpiry,
          affectedFacilityIds: ["fac_supp_1"]
        }
      ],
      prevAlerts: []
    })
  );

  const acked = [];
  const retried = [];
  await worker.queue(
    {
      queue: "region-alerts-dispatch",
      messages: [
        {
          id: "msg_supp_1",
          body: { type: "user_dispatch", uid: "u_supp", snapshotKey, enqueuedAt: now },
          ack: () => acked.push("msg_supp_1"),
          retry: () => retried.push("msg_supp_1")
        }
      ]
    },
    { HAZARD_STORAGE: storage, APP_URL: "https://alerts.local" },
    {}
  );

  assert.deepEqual(acked, ["msg_supp_1"], "Suppressed batch with zero channels attempted must ack");
  assert.deepEqual(retried, [], "Suppressed batch must NOT retry");

  const userState = await storage.get("USER_DISPATCH_STATE:u_supp", "json");
  assert.ok(userState?.records?.["nws:VTEC:KGSP:TO.W:0504"], "Suppressed batch must still persist dedup state");
});

test("worker.scheduled (single-tenant): total channel failure skips ALERT_RECORD and dispatchRecords writes while flushing failed history", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600 * 1000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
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
        tsunami: { enabled: false }
      },
      channels: {
        telegram: { enabled: true, botToken: "tg_fail_token", chatId: "tg_fail_chat" }
      }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-ST-1", name: "Single Tenant Plant", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 }
    ])
  );

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.ST_FAIL",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.ST_FAIL",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Single Tenant Total Failure Test",
                expires: futureExpiry,
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.NEW.KGSP.TO.W.0999.261009T1200Z-261009T1530Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.telegram.org")) {
      return new Response("Telegram Gateway Error", { status: 502 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled({}, { HAZARD_STORAGE: storage }, {});

    const alertRecord = await storage.get("ALERT_RECORD:nws:KGSP:TO:W:0999", "json");
    assert.equal(alertRecord, null, "ALERT_RECORD must NOT be written on total channel failure");

    const dispatchState = await storage.get("HAZARD_DISPATCH_STATE", "json");
    assert.equal(
      dispatchState?.dispatchRecords?.["nws:KGSP:TO:W:0999"],
      undefined,
      "dispatchRecords must NOT record failed alert"
    );

    const history = await queryNotificationHistory(storage, { limit: 10 });
    const alertItems = history.items.filter((i) => i.dispatchType !== "system");
    assert.equal(alertItems.length, 1, "Failed dispatch history must still be flushed in single-tenant scheduled()");
    assert.equal(alertItems[0].status, "failed");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled: simultaneous extension and expansion dispatches disjoint facility sets for EXTENDED and EXPANDED WARNING AREA", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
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
        tsunami: { enabled: false }
      },
      notificationRules: {
        "nws:Tornado Warning": { extended: true }
      },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 },
      { id: "FAC-2", name: "Plant Beta", state: "SC", zoneUgc: "SCZ008", lat: 34.85, lon: -82.39 }
    ])
  );

  const nowMs = Date.now();
  const initialExp = new Date(nowMs + 60 * 60 * 1000).toISOString();
  const extendedExp = new Date(nowMs + 90 * 60 * 1000).toISOString();

  await storage.put(
    "ALERT_RECORD:nws:KGSP:TO:W:0101",
    JSON.stringify({
      firstSentAt: nowMs - 10 * 60 * 1000,
      lastSentAt: nowMs - 10 * 60 * 1000,
      expiresAt: initialExp,
      notifiedFacilityIds: ["FAC-1"]
    })
  );

  const sentTelegramMessages = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.TOR_DISJOINT",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.TOR_DISJOINT",
                event: "Tornado Warning",
                severity: "Extreme",
                headline: "Tornado Warning extended and expanded",
                expires: extendedExp,
                geocode: { UGC: ["SCZ007", "SCZ008"] },
                parameters: { VTEC: ["/O.EXT.KGSP.TO.W.0101.261009T1200Z-261009T1530Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await worker.scheduled(
      {},
      { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" },
      {}
    );

    const fullText = sentTelegramMessages.map((m) => m.text).join("\n");
    const extIdx = fullText.indexOf("[EXTENDED]");
    const expIdx = fullText.indexOf("[EXPANDED WARNING AREA]");
    assert.ok(extIdx >= 0, "Expected [EXTENDED] section in Telegram dispatch");
    assert.ok(expIdx > extIdx, "Expected [EXPANDED WARNING AREA] section after [EXTENDED]");

    const extendedSection = fullText.slice(extIdx, expIdx);
    const expansionSection = fullText.slice(expIdx);

    assert.match(extendedSection, /Plant Alpha/, "EXTENDED notice must include previously notified Plant Alpha");
    assert.doesNotMatch(extendedSection, /Plant Beta/, "EXTENDED notice must NOT include newly expanded Plant Beta");
    assert.match(expansionSection, /Plant Beta/, "EXPANDED WARNING AREA notice must include newly expanded Plant Beta");
    assert.doesNotMatch(
      expansionSection,
      /Plant Alpha/,
      "EXPANDED WARNING AREA notice must NOT duplicate previously notified Plant Alpha"
    );

    const record = await storage.get("ALERT_RECORD:nws:KGSP:TO:W:0101", "json");
    assert.deepEqual([...record.notifiedFacilityIds].sort(), ["FAC-1", "FAC-2"]);
    assert.equal(record.expiresAt, extendedExp);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled: tsunami_gov routine expiry extension updates expiresAt silently without EXTENDED while Watch-to-Warning upgrade re-notifies", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      quietHours: { enabled: false },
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
        tsunami: { enabled: true }
      },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-COAST", name: "Charleston Terminal", state: "SC", zoneUgc: "SCZ050", lat: 32.78, lon: -79.93 }
    ])
  );

  const nowMs = Date.now();
  const initialExp = new Date(nowMs + 60 * 60 * 1000).toISOString();
  const extendedExp = new Date(nowMs + 90 * 60 * 1000).toISOString();

  await storage.put(
    "ALERT_RECORD:tsunami:NTWC-WARN-1",
    JSON.stringify({
      firstSentAt: nowMs - 15 * 60 * 1000,
      lastSentAt: nowMs - 15 * 60 * 1000,
      expiresAt: initialExp,
      event: "Tsunami Warning",
      tsunamiTierRank: 3,
      notifiedFacilityIds: ["FAC-COAST"]
    })
  );
  await storage.put(
    "ALERT_RECORD:tsunami:NTWC-UPGRADE-2",
    JSON.stringify({
      firstSentAt: nowMs - 15 * 60 * 1000,
      lastSentAt: nowMs - 15 * 60 * 1000,
      expiresAt: initialExp,
      event: "Tsunami Watch",
      tsunamiTierRank: 2,
      notifiedFacilityIds: ["FAC-COAST"]
    })
  );

  const paaXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tsunami:NTWC-WARN-1</id>
    <title>Tsunami Warning</title>
    <event>Tsunami Warning</event>
    <severity>Extreme</severity>
    <areaDesc>Coastal South Carolina</areaDesc>
    <summary>Tsunami Warning routine 30-minute continuation for South Carolina coast.</summary>
    <updated>${new Date(nowMs).toISOString()}</updated>
    <expires>${extendedExp}</expires>
  </entry>
  <entry>
    <id>tsunami:NTWC-UPGRADE-2</id>
    <title>Tsunami Warning</title>
    <event>Tsunami Warning</event>
    <severity>Extreme</severity>
    <areaDesc>Coastal South Carolina</areaDesc>
    <summary>Tsunami Watch upgraded to Tsunami Warning for South Carolina coast.</summary>
    <updated>${new Date(nowMs).toISOString()}</updated>
    <expires>${extendedExp}</expires>
  </entry>
</feed>`;

  const sentTelegramMessages = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("PAAQAtom.xml")) {
      return new Response(paaXml, { status: 200, headers: { "Content-Type": "application/xml" } });
    }
    if (u.includes("PHEBAtom.xml")) {
      return new Response('<?xml version="1.0" encoding="UTF-8"?><feed></feed>', {
        status: 200,
        headers: { "Content-Type": "application/xml" }
      });
    }
    if (u.includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" };

  try {
    await worker.scheduled({}, env, {});

    const fullText = sentTelegramMessages.map((m) => m.text).join("\n");
    assert.doesNotMatch(fullText, /\[EXTENDED\]/, "Routine tsunami expiry extension must not emit [EXTENDED]");
    assert.match(fullText, /Tsunami Warning/, "Watch-to-Warning upgrade must re-notify");
    assert.equal(sentTelegramMessages.length, 1, "Only the upgraded incident should dispatch");

    const warnRec = await storage.get("ALERT_RECORD:tsunami:NTWC-WARN-1", "json");
    assert.equal(warnRec.expiresAt, extendedExp, "Routine tsunami extension must advance expiresAt silently in KV");

    const upgradeRec = await storage.get("ALERT_RECORD:tsunami:NTWC-UPGRADE-2", "json");
    assert.equal(upgradeRec.tsunamiTierRank, 3);
    assert.equal(upgradeRec.expiresAt, extendedExp);

    // Poll 2: identical XML must not re-dispatch
    sentTelegramMessages.length = 0;
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegramMessages.length, 0, "Second poll must not re-dispatch unchanged tsunami bulletins");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled: partial cancellation dispatches CANCELLED EARLY for contracted facilities and persists updated notifiedFacilityIds", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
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
        tsunami: { enabled: false }
      },
      quietHours: { enabled: false },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 },
      { id: "FAC-2", name: "Plant Beta", state: "SC", zoneUgc: "SCZ008", lat: 34.85, lon: -82.39 }
    ])
  );

  const nowMs = Date.now();
  const activeExp = new Date(nowMs + 60 * 60 * 1000).toISOString();

  // Seed existing record with both FAC-1 and FAC-2 previously notified
  await storage.put(
    "ALERT_RECORD:nws:KGSP:SV:W:0202",
    JSON.stringify({
      firstSentAt: nowMs - 10 * 60 * 1000,
      lastSentAt: nowMs - 10 * 60 * 1000,
      expiresAt: activeExp,
      notifiedFacilityIds: ["FAC-1", "FAC-2"]
    })
  );

  const sentTelegramMessages = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.SVR_CONTRACT",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.SVR_CONTRACT",
                event: "Severe Thunderstorm Warning",
                severity: "Severe",
                headline: "Severe Thunderstorm Warning contracted to SCZ007 only",
                expires: activeExp,
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: ["/O.CON.KGSP.SV.W.0202.261009T1200Z-261009T1500Z/"] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" };

  try {
    // Poll 1: FAC-2 contracts out of the polygon while FAC-1 remains active
    await worker.scheduled({}, env, {});

    const fullText = sentTelegramMessages.map((m) => m.text).join("\n");
    assert.match(fullText, /\[CANCELLED EARLY\]/, "Expected CANCELLED EARLY dispatch for contracted facility");
    assert.match(fullText, /Plant Beta/, "CANCELLED EARLY notice must include contracted Plant Beta");
    assert.doesNotMatch(fullText, /Plant Alpha/, "CANCELLED EARLY notice must NOT include still-affected Plant Alpha");

    const updatedRec = await storage.get("ALERT_RECORD:nws:KGSP:SV:W:0202", "json");
    assert.deepEqual(
      updatedRec.notifiedFacilityIds,
      ["FAC-1"],
      "Contraction must persist reduced notifiedFacilityIds in ALERT_RECORD"
    );

    const dispatchState = await storage.get("HAZARD_DISPATCH_STATE", "json");
    assert.deepEqual(
      dispatchState?.dispatchRecords?.["nws:KGSP:SV:W:0202"]?.notifiedFacilityIds,
      ["FAC-1"],
      "Contraction must persist reduced notifiedFacilityIds in HAZARD_DISPATCH_STATE"
    );

    // Poll 2: identical contracted feed must not re-send partial cancellation
    sentTelegramMessages.length = 0;
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegramMessages.length, 0, "Second poll must not re-dispatch partial cancellation");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("evaluateAlertLifecycle: treats status === 'resolved' as a closed episode for facility-scoped and basin-wide alerts", () => {
  const resolvedFacilityRecord = {
    firstSentAt: BASE_NOW - 5 * 3600 * 1000,
    lastSentAt: BASE_NOW - 4 * 3600 * 1000,
    resolvedAt: BASE_NOW - 4 * 3600 * 1000,
    status: "resolved",
    resolutionType: "expired",
    notifiedFacilityIds: ["FAC-1"]
  };
  const facilityRes = evaluateAlertLifecycle({
    alert: {
      id: "airnow:pm2_5:34.950:-81.930",
      source: "airnow",
      event: "High AQI: PM2.5 (165 - Unhealthy)",
      affectedFacilityIds: ["FAC-1"]
    },
    record: resolvedFacilityRecord,
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(facilityRes.dispatchItems.length, 1);
  assert.equal(facilityRes.dispatchItems[0].dispatchType, "new");
  assert.equal(facilityRes.dispatchItems[0].record, null);
  assert.deepEqual(facilityRes.dispatchItems[0].affectedIds, ["FAC-1"]);
  assert.deepEqual(facilityRes.dispatchItems[0].newlyAffectedIds, ["FAC-1"]);
  assert.equal(facilityRes.endedAlerts.length, 0);
  assert.equal(facilityRes.recordMutation, null);

  const resolvedBasinRecord = {
    firstSentAt: BASE_NOW - 5 * 3600 * 1000,
    lastSentAt: BASE_NOW - 60 * 60 * 1000,
    resolvedAt: BASE_NOW - 60 * 60 * 1000,
    status: "resolved",
    resolutionType: "expired",
    notifiedFacilityIds: []
  };
  const basinRes = evaluateAlertLifecycle({
    alert: {
      id: "swpc:WARK07",
      source: "swpc",
      event: "Space Weather Warning: Geomagnetic Storm (G3)",
      isBasinWide: true,
      affectedFacilityIds: []
    },
    record: resolvedBasinRecord,
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(basinRes.dispatchItems.length, 1);
  assert.equal(basinRes.dispatchItems[0].dispatchType, "new");
  assert.equal(basinRes.dispatchItems[0].record, null);
  assert.deepEqual(basinRes.dispatchItems[0].affectedIds, []);
  assert.equal(basinRes.endedAlerts.length, 0);
  assert.equal(basinRes.recordMutation, null);
});

test("evaluateAlertLifecycle: partial re-entry of a resolved multi-facility alert dispatches new for re-entered facility with zero spurious partial cancellations", () => {
  const resolvedRecord = {
    firstSentAt: BASE_NOW - 2 * 3600 * 1000,
    lastSentAt: BASE_NOW - 30 * 60 * 1000,
    resolvedAt: BASE_NOW - 30 * 60 * 1000,
    status: "resolved",
    resolutionType: "cancelled",
    notifiedFacilityIds: ["FAC-1", "FAC-2"]
  };
  const returningAlert = {
    id: "nws:KGSP:SV:W:0202",
    source: "nws",
    event: "Severe Thunderstorm Warning",
    expires: BASE_EXPIRES,
    affectedFacilityIds: ["FAC-1"]
  };

  const result = evaluateAlertLifecycle({
    alert: returningAlert,
    record: resolvedRecord,
    scopeConfig: {},
    scopeActiveHazardsByFac: new Map(),
    now: BASE_NOW
  });

  assert.equal(result.dispatchItems.length, 1);
  assert.equal(result.dispatchItems[0].dispatchType, "new");
  assert.equal(result.dispatchItems[0].record, null);
  assert.deepEqual(result.dispatchItems[0].affectedIds, ["FAC-1"]);
  assert.deepEqual(result.dispatchItems[0].newlyAffectedIds, ["FAC-1"]);
  assert.deepEqual(result.endedAlerts, [], "Partial re-entry of resolved alert must emit zero spurious cancellations");
  assert.equal(result.recordMutation, null);
});

test("worker.scheduled: recurring SWPC WARK07 after All-Clear dispatches fresh alert and resets active record state", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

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
        space: { enabled: true },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false }
      },
      quietHours: { enabled: false },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", lat: 34.95, lon: -81.93 }])
  );

  const issueStr = () => new Date(Date.now() - 5 * 60 * 1000).toISOString().replace("T", " ").slice(0, 19);
  const swpcStormPayload = () => [
    {
      product_id: "WARK07",
      issue_datetime: issueStr(),
      message: "WARNING: Geomagnetic K-index of 7 expected (G3 - Strong Geomagnetic Storm)"
    }
  ];

  let swpcResponse = swpcStormPayload();
  const sentTelegramMessages = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("swpc.noaa.gov")) {
      return new Response(JSON.stringify(swpcResponse), { status: 200 });
    }
    if (u.includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" };

  try {
    // Poll 1: Initial SWPC WARK07 storm alert
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegramMessages.length, 1);
    assert.match(sentTelegramMessages[0].text, /HAZARD ALERT.*Space Weather WARNING/i);
    const rec1 = await storage.get("ALERT_RECORD:swpc:WARK07", "json");
    assert.equal(rec1.status, "active");
    assert.equal(rec1.resolvedAt, null);
    assert.equal(rec1.resolutionType, null);

    // Poll 2: Storm ages out -> All-Clear dispatched and status: "resolved" persisted
    sentTelegramMessages.length = 0;
    swpcResponse = [];
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegramMessages.length, 1);
    assert.match(sentTelegramMessages[0].text, /\[CANCELLED EARLY\]|\[ALL-CLEAR\]/);
    const rec2 = await storage.get("ALERT_RECORD:swpc:WARK07", "json");
    assert.equal(rec2.status, "resolved");
    assert.ok(typeof rec2.resolvedAt === "number" && rec2.resolvedAt > 0);

    // Poll 3: Recurring SWPC WARK07 arrives -> must dispatch fresh alert and reset active record
    sentTelegramMessages.length = 0;
    swpcResponse = swpcStormPayload();
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegramMessages.length, 1, "Recurring SWPC WARK07 after All-Clear must dispatch fresh alert");
    assert.match(sentTelegramMessages[0].text, /HAZARD ALERT.*Space Weather WARNING/i);
    const rec3 = await storage.get("ALERT_RECORD:swpc:WARK07", "json");
    assert.equal(rec3.status, "active");
    assert.equal(rec3.resolvedAt, null);
    assert.equal(rec3.resolutionType, null);
    assert.ok(rec3.firstSentAt >= rec2.resolvedAt, "Reopened episode must record a fresh firstSentAt");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled: recurring AirNow AQI and WPC same-day alerts after All-Clear dispatch fresh notifications", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      feeds: {
        nws: { enabled: false },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: true, minAqi: 150, intervalMinutes: 1 },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: true, intervalMinutes: 1 },
        tsunami: { enabled: false }
      },
      notificationRules: {
        "airnow:High AQI: PM2.5 (185 - Unhealthy)": { ended: true },
        "wpc:WPC Excessive Rainfall: Moderate Risk (Level 3)": { ended: true }
      },
      quietHours: { enabled: false },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "FAC-1",
        name: "Spartanburg Plant",
        city: "Spartanburg",
        county: "Spartanburg",
        state: "SC",
        lat: 34.95,
        lon: -81.93
      }
    ])
  );

  let airnowActive = true;
  let wpcActive = true;
  const sentTelegramMessages = [];
  const wpcOutlook = {
    type: "Feature",
    properties: { outlook: "Moderate", end_time: new Date(Date.now() + 12 * 3600 * 1000).toISOString() },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [-83, 34],
          [-81, 34],
          [-81, 36],
          [-83, 36],
          [-83, 34]
        ]
      ]
    }
  };

  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("airnowapi.org")) {
      const payload = airnowActive
        ? [
            {
              ParameterName: "PM2.5",
              AQI: 185,
              Category: { Name: "Unhealthy" },
              DateObserved: "2026-12-27",
              HourObserved: 12
            }
          ]
        : [];
      return new Response(JSON.stringify(payload), { status: 200 });
    }
    if (u === FEED_ENDPOINTS.wpc) {
      return new Response(JSON.stringify({ features: wpcActive ? [wpcOutlook] : [] }), { status: 200 });
    }
    if (u.includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  const env = {
    HAZARD_STORAGE: storage,
    AIRNOW_API_KEY: "mock-airnow-key",
    TELEGRAM_BOT_TOKEN: "mock-token",
    TELEGRAM_CHAT_ID: "mock-chat"
  };

  try {
    // Poll 1: Initial AirNow + WPC alerts
    await worker.scheduled({}, env, {});
    const poll1Text = sentTelegramMessages.map((m) => m.text).join("\n");
    assert.match(poll1Text, /High AQI: PM2\.5/);
    assert.match(poll1Text, /WPC Excessive Rainfall/);

    // Poll 2: Both alerts clear -> All-Clear dispatched and records marked resolved
    sentTelegramMessages.length = 0;
    airnowActive = false;
    wpcActive = false;
    await worker.scheduled({}, env, {});
    const poll2Text = sentTelegramMessages.map((m) => m.text).join("\n");
    assert.match(poll2Text, /\[CANCELLED EARLY\]|\[ALL-CLEAR\]/);
    const stateAfterClear = await storage.get("HAZARD_DISPATCH_STATE", "json");
    const resolvedEntries = Object.values(stateAfterClear?.dispatchRecords || {}).filter(
      (r) => r.status === "resolved"
    );
    assert.ok(resolvedEntries.length >= 2, "Both AirNow and WPC records must be marked resolved after All-Clear");

    // Advance AirNow resolvedAt past the 3-hour cooldown so the recurring episode is outside cooldown
    const airnowKey = "airnow:pm2_5:34.950:-81.930";
    const pastCooldownAt = Date.now() - AIRNOW_RE_ALERT_COOLDOWN_MS - 60 * 1000;
    if (stateAfterClear?.dispatchRecords?.[airnowKey]) {
      stateAfterClear.dispatchRecords[airnowKey].resolvedAt = pastCooldownAt;
      await storage.put("HAZARD_DISPATCH_STATE", JSON.stringify(stateAfterClear));
      await storage.put(`ALERT_RECORD:${airnowKey}`, JSON.stringify(stateAfterClear.dispatchRecords[airnowKey]));
    }

    // Poll 3: Same-day AirNow (after 3h cooldown) and WPC alerts recur -> both must dispatch fresh alerts
    sentTelegramMessages.length = 0;
    airnowActive = true;
    wpcActive = true;
    await worker.scheduled({}, env, {});
    const poll3Text = sentTelegramMessages.map((m) => m.text).join("\n");
    assert.match(
      poll3Text,
      /HAZARD ALERT.*High AQI: PM2\.5/,
      "Recurring AirNow AQI alert must dispatch after All-Clear"
    );
    assert.match(
      poll3Text,
      /HAZARD ALERT.*WPC Excessive Rainfall/,
      "Recurring same-day WPC alert must dispatch after All-Clear"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled: partial polygon re-entry after All-Clear dispatches new alert only for re-entered facility and skips resolved fallback keys", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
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
        tsunami: { enabled: false }
      },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      },
      quietHours: { enabled: false }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 },
      { id: "FAC-2", name: "Plant Beta", state: "SC", zoneUgc: "SCZ008", lat: 34.85, lon: -82.39 }
    ])
  );

  const nowMs = Date.now();
  const activeExp = new Date(nowMs + 60 * 60 * 1000).toISOString();
  const formatVtecTime = (ms) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return `${String(d.getUTCFullYear()).slice(-2)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}Z`;
  };
  const vtecWindow = `${formatVtecTime(nowMs - 10 * 60 * 1000)}-${formatVtecTime(nowMs + 60 * 60 * 1000)}`;

  // Seed a resolved multi-facility record and a resolved referenced bulletin record
  const resolvedMultiRecord = {
    firstSentAt: nowMs - 2 * 3600 * 1000,
    lastSentAt: nowMs - 30 * 60 * 1000,
    resolvedAt: nowMs - 30 * 60 * 1000,
    status: "resolved",
    resolutionType: "cancelled",
    notifiedFacilityIds: ["FAC-1", "FAC-2"]
  };
  await storage.put("ALERT_RECORD:nws:KGSP:SV:W:0303", JSON.stringify(resolvedMultiRecord));
  await storage.put(
    "HAZARD_DISPATCH_STATE",
    JSON.stringify({
      feedState: {},
      dispatchRecords: {
        "nws:KGSP:SV:W:0303": resolvedMultiRecord,
        "urn:oid:2.49.0.1.840.0.PREV_RESOLVED": {
          firstSentAt: nowMs - 3 * 3600 * 1000,
          lastSentAt: nowMs - 45 * 60 * 1000,
          resolvedAt: nowMs - 45 * 60 * 1000,
          status: "resolved",
          resolutionType: "expired",
          notifiedFacilityIds: ["FAC-2"]
        }
      },
      userDispatchRecords: {},
      lastUpdated: nowMs - 30 * 60 * 1000
    })
  );

  const sentTelegramMessages = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.weather.gov")) {
      return new Response(
        JSON.stringify({
          features: [
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.SVR_REENTRY",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.SVR_REENTRY",
                event: "Severe Thunderstorm Warning",
                severity: "Severe",
                headline: "Severe Thunderstorm Warning re-entering SCZ007",
                expires: activeExp,
                geocode: { UGC: ["SCZ007"] },
                parameters: { VTEC: [`/O.NEW.KGSP.SV.W.0303.${vtecWindow}/`] }
              }
            },
            {
              id: "https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.NEW_REFERENCING_RESOLVED",
              properties: {
                id: "urn:oid:2.49.0.1.840.0.NEW_REFERENCING_RESOLVED",
                event: "Flash Flood Warning",
                severity: "Severe",
                headline: "Flash Flood Warning referencing prior resolved bulletin",
                expires: activeExp,
                geocode: { UGC: ["SCZ008"] },
                references: [{ identifier: "urn:oid:2.49.0.1.840.0.PREV_RESOLVED" }],
                parameters: { VTEC: [`/O.NEW.KGSP.FF.W.0404.${vtecWindow}/`] }
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    if (u.includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" };

  try {
    await worker.scheduled({}, env, {});

    const fullText = sentTelegramMessages.map((m) => m.text).join("\n");
    assert.match(
      fullText,
      /HAZARD ALERT.*Severe Thunderstorm Warning/,
      "Re-entering warning must dispatch as new alert"
    );
    assert.match(fullText, /Plant Alpha/, "Re-entering warning must include Plant Alpha");
    assert.doesNotMatch(
      fullText,
      /\[CANCELLED EARLY\]/,
      "Partial re-entry must NOT emit spurious partial cancellation"
    );
    assert.match(
      fullText,
      /HAZARD ALERT.*Flash Flood Warning/,
      "New alert referencing a resolved record via referencedIds must not be suppressed"
    );

    const reopenedRec = await storage.get("ALERT_RECORD:nws:KGSP:SV:W:0303", "json");
    assert.equal(reopenedRec.status, "active");
    assert.equal(reopenedRec.resolvedAt, null);
    assert.equal(reopenedRec.resolutionType, null);
    assert.deepEqual(
      reopenedRec.notifiedFacilityIds,
      ["FAC-1"],
      "Reopened record must only track currently affected facilities"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.queue: scopeFilterAlerts excludes resolved basin-wide records from multi-tenant All-Clear detection", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const now = Date.now();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", lat: 34.95, lon: -81.93 }])
  );
  await storage.put(
    "USERS_REGISTRY",
    JSON.stringify([
      {
        uid: "u_swpc",
        email: "ops@example.com",
        role: "admin",
        status: "approved",
        prefs: { notifyOnAlertEnded: true }
      }
    ])
  );
  await storage.put(
    "USER_CONTACTS:u_swpc",
    JSON.stringify({
      telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
    })
  );
  await storage.put(
    "USER_DISPATCH_STATE:u_swpc",
    JSON.stringify({
      records: {
        "swpc:WARK07": {
          firstSentAt: now - 3 * 3600 * 1000,
          lastSentAt: now - 30 * 60 * 1000,
          resolvedAt: now - 30 * 60 * 1000,
          status: "resolved",
          resolutionType: "expired",
          notifiedFacilityIds: []
        }
      },
      lastUpdated: now - 30 * 60 * 1000
    })
  );

  const snapshotKey = "DISPATCH_SNAPSHOT:snap_resolved_basin";
  await storage.put(
    snapshotKey,
    JSON.stringify({
      snapshotId: "snap_resolved_basin",
      now,
      activeAlerts: [],
      prevAlerts: [
        {
          id: "swpc:WARK07",
          source: "swpc",
          event: "Space Weather Warning: Geomagnetic Storm (G3)",
          severity: "Severe",
          isBasinWide: true,
          affectedFacilityIds: []
        }
      ]
    })
  );

  const sentTelegramMessages = [];
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("api.telegram.org")) {
      sentTelegramMessages.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegramMessages.length } }), {
        status: 200
      });
    }
    return new Response("{}", { status: 200 });
  };

  let acked = false;
  const env = { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" };

  try {
    await worker.queue(
      {
        messages: [
          {
            body: { uid: "u_swpc", snapshotKey, snapshotId: "snap_resolved_basin", enqueuedAt: now },
            ack: () => {
              acked = true;
            },
            retry: () => {
              throw new Error("Unexpected retry");
            }
          }
        ]
      },
      env,
      {}
    );

    assert.equal(acked, true);
    assert.equal(
      sentTelegramMessages.length,
      0,
      "Already-resolved basin-wide record must not trigger duplicate All-Clear in multi-tenant scopeFilterAlerts"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled: saved alerts and outage state from a removed source disappear without any notice", async () => {
  const origFetch = globalThis.fetch;

  const runCheckWithSavedSource = async (sourceFeed) => {
    const storage = new MemoryStorageAdapter();
    const alertId = `${sourceFeed}:saved-1`;
    const feeds = Object.fromEntries(Object.keys(FEED_ENDPOINTS).map((key) => [key, { enabled: false }]));
    feeds.nws = { enabled: true, intervalMinutes: 1 };
    feeds.usgs = { enabled: true, intervalMinutes: 1 };
    await storage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds,
        quietHours: { enabled: false },
        channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
      })
    );
    await storage.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", lat: 34.95, lon: -81.93 }])
    );
    await storage.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: Date.now() - 5 * 60 * 1000,
        alerts: [
          {
            id: alertId,
            source: sourceFeed,
            sourceFeed,
            event: "Evacuation Warning",
            severity: "Extreme",
            expires: new Date(Date.now() + 3600 * 1000).toISOString(),
            affectedFacilityIds: ["FAC-1"]
          }
        ]
      })
    );
    await storage.put(
      "HAZARD_DISPATCH_STATE",
      JSON.stringify({
        dispatchRecords: {
          [alertId]: { firstSentAt: Date.now() - 600000, status: "active", notifiedFacilityIds: ["FAC-1"] }
        },
        feedState:
          sourceFeed === "usgs"
            ? {}
            : { [sourceFeed]: { consecutiveFailures: 9, firstFailureAt: Date.now() - 86400000, isStale: true } }
      })
    );

    const messages = [];
    globalThis.fetch = async (url, opts) => {
      const u = String(url);
      if (u.includes("api.telegram.org")) {
        messages.push(JSON.parse(opts.body).text);
        return new Response(JSON.stringify({ ok: true, result: { message_id: messages.length } }), { status: 200 });
      }
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    };
    await worker.scheduled({}, { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token" }, {});
    return {
      messages,
      telemetry: await storage.get("HAZARD_TELEMETRY", "json"),
      dispatchState: await storage.get("HAZARD_DISPATCH_STATE", "json")
    };
  };

  try {
    // Control: the same saved alert from a source that still exists does send an all-clear
    const current = await runCheckWithSavedSource("usgs");
    assert.equal(current.messages.length, 1);
    assert.match(current.messages[0], /\[CANCELLED EARLY\]|\[ALL-CLEAR\]/);

    const removed = await runCheckWithSavedSource("retiredsource");
    assert.deepEqual(removed.messages, []);
    assert.deepEqual(removed.telemetry.alerts, []);
    assert.deepEqual(removed.telemetry.recentResolutions || [], []);
    assert.equal(removed.dispatchState?.feedState?.retiredsource, undefined);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Unconditional resolution: notifyOnAlertEnded: false and default AirNow config resolve ended records (including alias keys) in single-tenant and multi-tenant without sending All-Clear", async () => {
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600 * 1000).toISOString();

  const sentTelegram = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.telegram.org")) {
      sentTelegram.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegram.length } }), { status: 200 });
    }
    if (u.includes("airnowapi.org")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    return new Response(JSON.stringify({ features: [] }), { status: 200 });
  };

  try {
    // 1. Single-tenant: notifyOnAlertEnded: false + default AirNow (ended trigger disallowed by default)
    const stStorage = new MemoryStorageAdapter();
    await stStorage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        notifyOnAlertEnded: false,
        quietHours: { enabled: false },
        feeds: {
          nws: { enabled: true },
          airnow: { enabled: true, intervalMinutes: 1 },
          usgs: { enabled: false },
          nhc: { enabled: false },
          nifc: { enabled: false },
          spc: { enabled: false },
          space: { enabled: false },
          tides: { enabled: false },
          ipaws: { enabled: false },
          wpc: { enabled: false },
          tsunami: { enabled: false }
        },
        channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
      })
    );
    await stStorage.put(
      "FACILITY_REGISTRY",
      JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 }])
    );
    await stStorage.put(
      "HAZARD_TELEMETRY",
      JSON.stringify({
        lastUpdated: now - 5 * 60 * 1000,
        alerts: [
          {
            id: "nws:VTEC:KGSP:TO.W:0901",
            rawId: "urn:oid:raw-tor-0901",
            productId: "prod-tor-0901",
            seriesKey: "series-tor-0901",
            source: "nws",
            event: "Tornado Warning",
            severity: "Extreme",
            expires: futureExpiry,
            affectedFacilityIds: ["FAC-1"]
          },
          {
            id: "airnow:pm2_5:34.950:-81.930",
            source: "airnow",
            event: "High AQI: PM2.5 (170 - Unhealthy)",
            aqi: 170,
            aqiRank: 4,
            affectedFacilityIds: ["FAC-1"]
          }
        ]
      })
    );
    const activeNwsRec = {
      firstSentAt: now - 600000,
      lastSentAt: now - 600000,
      status: "active",
      notifiedFacilityIds: ["FAC-1"]
    };
    const activeAirRec = {
      firstSentAt: now - 600000,
      lastSentAt: now - 600000,
      status: "active",
      aqiRank: 4,
      notifiedFacilityIds: ["FAC-1"]
    };
    await stStorage.put("ALERT_RECORD:nws:VTEC:KGSP:TO.W:0901", JSON.stringify(activeNwsRec));
    await stStorage.put("ALERT_RECORD:airnow:pm2_5:34.950:-81.930", JSON.stringify(activeAirRec));
    await stStorage.put(
      "HAZARD_DISPATCH_STATE",
      JSON.stringify({
        dispatchRecords: {
          "nws:VTEC:KGSP:TO.W:0901": activeNwsRec,
          "urn:oid:raw-tor-0901": activeNwsRec,
          "prod-tor-0901": activeNwsRec,
          "series-tor-0901": activeNwsRec,
          "airnow:pm2_5:34.950:-81.930": activeAirRec
        },
        feedState: {}
      })
    );

    await worker.scheduled(
      {},
      {
        HAZARD_STORAGE: stStorage,
        AIRNOW_API_KEY: "mock-key",
        TELEGRAM_BOT_TOKEN: "mock-token",
        TELEGRAM_CHAT_ID: "mock-chat"
      },
      {}
    );

    assert.equal(sentTelegram.length, 0, "No All-Clear must be sent when notifyOnAlertEnded is false");
    const stState = await stStorage.get("HAZARD_DISPATCH_STATE", "json");
    for (const k of [
      "nws:VTEC:KGSP:TO.W:0901",
      "urn:oid:raw-tor-0901",
      "prod-tor-0901",
      "series-tor-0901",
      "airnow:pm2_5:34.950:-81.930"
    ]) {
      assert.equal(stState.dispatchRecords[k]?.status, "resolved", `Single-tenant key ${k} must be resolved`);
      assert.ok(stState.dispatchRecords[k]?.resolvedAt > 0, `Single-tenant key ${k} must have resolvedAt`);
    }
    const kvAir = await stStorage.get("ALERT_RECORD:airnow:pm2_5:34.950:-81.930", "json");
    assert.equal(kvAir?.status, "resolved");
    assert.equal(kvAir?.aqiRank, 4);

    // 2. Multi-tenant (worker.queue): default AirNow config (ended trigger false by default) + notifyOnAlertEnded: false
    const mtStorage = new MemoryStorageAdapter();
    await mtStorage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        feeds: { nws: { enabled: true }, airnow: { enabled: true } },
        channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
      })
    );
    await mtStorage.put(
      "FACILITY_REGISTRY",
      JSON.stringify([
        { id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93, ownerUid: "u_mt" }
      ])
    );
    await mtStorage.put("GROUPS", JSON.stringify([]));
    await mtStorage.put(
      "USERS_REGISTRY",
      JSON.stringify({
        u_mt: {
          uid: "u_mt",
          email: "mt@example.com",
          role: "user",
          status: "approved",
          prefs: {
            notifyOnAlertEnded: false,
            quietHours: { enabled: false },
            feeds: { nws: { enabled: true }, airnow: { enabled: true } },
            channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
          }
        }
      })
    );
    await mtStorage.put(
      "USER_DISPATCH_STATE:u_mt",
      JSON.stringify({
        records: {
          "nws:VTEC:KGSP:TO.W:0902": { firstSentAt: now - 600000, status: "active", notifiedFacilityIds: ["FAC-1"] },
          "airnow:pm2_5:34.950:-81.930": {
            firstSentAt: now - 600000,
            status: "active",
            aqiRank: 4,
            notifiedFacilityIds: ["FAC-1"]
          }
        },
        lastUpdated: now - 600000
      })
    );
    const snapKey = "DISPATCH_SNAPSHOT:snap_mt_resolve";
    await mtStorage.put(
      snapKey,
      JSON.stringify({
        snapshotId: "snap_mt_resolve",
        now,
        activeAlerts: [],
        prevAlerts: [
          {
            id: "nws:VTEC:KGSP:TO.W:0902",
            source: "nws",
            event: "Tornado Warning",
            expires: futureExpiry,
            affectedFacilityIds: ["FAC-1"]
          },
          {
            id: "airnow:pm2_5:34.950:-81.930",
            source: "airnow",
            event: "High AQI: PM2.5 (170 - Unhealthy)",
            aqi: 170,
            aqiRank: 4,
            affectedFacilityIds: ["FAC-1"]
          }
        ]
      })
    );
    let mtAcked = false;
    await worker.queue(
      {
        messages: [
          {
            id: "msg_mt_1",
            body: { type: "user_dispatch", uid: "u_mt", snapshotKey: snapKey, enqueuedAt: now },
            ack: () => {
              mtAcked = true;
            },
            retry: () => {
              throw new Error("Unexpected retry");
            }
          }
        ]
      },
      { HAZARD_STORAGE: mtStorage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" },
      {}
    );
    assert.equal(mtAcked, true);
    assert.equal(sentTelegram.length, 0, "No All-Clear must be sent in multi-tenant when notifyOnAlertEnded is false");
    const mtState = await mtStorage.get("USER_DISPATCH_STATE:u_mt", "json");
    assert.equal(mtState.records["nws:VTEC:KGSP:TO.W:0902"]?.status, "resolved");
    assert.equal(mtState.records["airnow:pm2_5:34.950:-81.930"]?.status, "resolved");

    // 3. Partial cancellation must NOT resolve the parent record
    const pcStorage = new MemoryStorageAdapter();
    await pcStorage.put(
      "SYSTEM_CONFIG",
      JSON.stringify({
        notifyOnAlertEnded: false,
        quietHours: { enabled: false },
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
          tsunami: { enabled: false }
        },
        channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
      })
    );
    await pcStorage.put(
      "FACILITY_REGISTRY",
      JSON.stringify([
        { id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 },
        { id: "FAC-2", name: "Plant Beta", state: "SC", zoneUgc: "SCZ008", lat: 34.85, lon: -82.39 }
      ])
    );
    const parentId = "nws:KGSP:SV:W:0955";
    const parentRec = {
      firstSentAt: now - 600000,
      lastSentAt: now - 600000,
      expiresAt: futureExpiry,
      status: "active",
      notifiedFacilityIds: ["FAC-1", "FAC-2"]
    };
    await pcStorage.put(`ALERT_RECORD:${parentId}`, JSON.stringify(parentRec));
    await pcStorage.put(
      "HAZARD_DISPATCH_STATE",
      JSON.stringify({ dispatchRecords: { [parentId]: parentRec }, feedState: {} })
    );

    const formatVtecTime = (ms) => {
      const d = new Date(ms);
      const pad = (n) => String(n).padStart(2, "0");
      return `${String(d.getUTCFullYear()).slice(-2)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}Z`;
    };
    const vtecWin = `${formatVtecTime(now - 600000)}-${formatVtecTime(now + 2 * 3600 * 1000)}`;
    globalThis.fetch = async (url) => {
      if (String(url).includes("api.weather.gov")) {
        return new Response(
          JSON.stringify({
            features: [
              {
                id: "https://api.weather.gov/alerts/urn:oid:partial-cancel-0955",
                properties: {
                  id: "urn:oid:partial-cancel-0955",
                  event: "Severe Thunderstorm Warning",
                  severity: "Severe",
                  expires: futureExpiry,
                  geocode: { UGC: ["SCZ007"] },
                  parameters: { VTEC: [`/O.CON.KGSP.SV.W.0955.${vtecWin}/`] }
                }
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    };

    await worker.scheduled(
      {},
      { HAZARD_STORAGE: pcStorage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" },
      {}
    );
    const pcParent = await pcStorage.get(`ALERT_RECORD:${parentId}`, "json");
    assert.equal(pcParent?.status, "active", "Partial cancellation must NOT resolve parent record");
    assert.deepEqual(pcParent?.notifiedFacilityIds, ["FAC-1"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("AirNow 3-hour cooldown: suppresses same-category flapping (with no stray All-Clear), alerts immediately on category worsening, and alerts once 3h elapses", async () => {
  assert.equal(getAirNowCategoryRank({ Category: { Number: 5 }, aqi: 180 }), 5);
  assert.equal(getAirNowCategoryRank({ aqi: 165 }), 4);
  assert.equal(getAirNowCategoryRank({ aqi: 210 }), 5);
  assert.equal(getAirNowCategoryRank({ aqi: 305 }), 6);

  const resolvedAt = BASE_NOW - 60 * 60 * 1000; // 1 hour ago (< 3h cooldown)
  const resolvedRecord = {
    firstSentAt: BASE_NOW - 2 * 3600 * 1000,
    lastSentAt: BASE_NOW - 2 * 3600 * 1000,
    resolvedAt,
    status: "resolved",
    resolutionType: "expired",
    aqiRank: 4, // Unhealthy (151-200)
    notifiedFacilityIds: ["FAC-1"]
  };

  // 1. Re-crossing within 3h at the same category (Unhealthy = 4) -> suppressed, keeps resolvedAt intact, sets suppressedByCooldown
  const sameCatRes = evaluateAlertLifecycle({
    alert: {
      id: "airnow:pm2_5:34.950:-81.930",
      source: "airnow",
      event: "High AQI: PM2.5 (175 - Unhealthy)",
      aqi: 175,
      aqiRank: 4,
      affectedFacilityIds: ["FAC-1"]
    },
    record: resolvedRecord,
    scopeConfig: {},
    now: BASE_NOW
  });
  assert.equal(sameCatRes.dispatchItems.length, 0, "Same-category AirNow re-cross within 3h must be suppressed");
  assert.equal(sameCatRes.suppressed.length, 1);
  assert.equal(sameCatRes.suppressed[0].reason, "airnow_cooldown");
  assert.equal(sameCatRes.recordMutation?.status, "resolved");
  assert.equal(
    sameCatRes.recordMutation?.resolvedAt,
    resolvedAt,
    "resolvedAt must stay intact during cooldown suppression"
  );
  assert.equal(sameCatRes.recordMutation?.suppressedByCooldown, true);

  // 2. Worsening category within 3h (Very Unhealthy = 5 > 4) -> alerts immediately
  const escalatedRes = evaluateAlertLifecycle({
    alert: {
      id: "airnow:pm2_5:34.950:-81.930",
      source: "airnow",
      event: "High AQI: PM2.5 (225 - Very Unhealthy)",
      aqi: 225,
      aqiRank: 5,
      affectedFacilityIds: ["FAC-1"]
    },
    record: sameCatRes.recordMutation,
    scopeConfig: {},
    now: BASE_NOW + 10 * 60 * 1000
  });
  assert.equal(escalatedRes.dispatchItems.length, 1, "Worsening AQI category within 3h must alert immediately");
  assert.equal(escalatedRes.dispatchItems[0].dispatchType, "new");

  // 3. Staying above threshold when 3h gap ends -> triggers new alert on that poll
  const afterCooldownRes = evaluateAlertLifecycle({
    alert: {
      id: "airnow:pm2_5:34.950:-81.930",
      source: "airnow",
      event: "High AQI: PM2.5 (165 - Unhealthy)",
      aqi: 165,
      aqiRank: 4,
      affectedFacilityIds: ["FAC-1"]
    },
    record: sameCatRes.recordMutation,
    scopeConfig: {},
    now: resolvedAt + AIRNOW_RE_ALERT_COOLDOWN_MS
  });
  assert.equal(
    afterCooldownRes.dispatchItems.length,
    1,
    "First poll at >= 3h after resolvedAt must dispatch new alert"
  );
  assert.equal(afterCooldownRes.dispatchItems[0].dispatchType, "new");

  // 4. End-to-end: suppressed AirNow occurrence dropping below threshold sends NO stray All-Clear even when ended trigger is enabled
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const sentTelegram = [];
  let airnowPayload = [];

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      notifyOnAlertEnded: true,
      quietHours: { enabled: false },
      notificationRules: {
        "airnow:High AQI: PM2.5 (165 - Unhealthy)": { ended: true }
      },
      feeds: {
        nws: { enabled: false },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: true, minAqi: 150, intervalMinutes: 1 },
        space: { enabled: false },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false }
      },
      channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", lat: 34.95, lon: -81.93 }])
  );

  const now = Date.now();
  const origResolvedAt = now - 30 * 60 * 1000;
  const airnowId = "airnow:pm2_5:34.950:-81.930";
  const initialResolved = {
    firstSentAt: now - 2 * 3600 * 1000,
    lastSentAt: now - 2 * 3600 * 1000,
    resolvedAt: origResolvedAt,
    status: "resolved",
    resolutionType: "expired",
    aqiRank: 4,
    notifiedFacilityIds: ["FAC-1"]
  };
  await storage.put(`ALERT_RECORD:${airnowId}`, JSON.stringify(initialResolved));
  await storage.put(
    "HAZARD_DISPATCH_STATE",
    JSON.stringify({ dispatchRecords: { [airnowId]: initialResolved }, feedState: {} })
  );

  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("airnowapi.org")) {
      return new Response(JSON.stringify(airnowPayload), { status: 200 });
    }
    if (u.includes("api.telegram.org")) {
      sentTelegram.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegram.length } }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    // Poll A: AirNow spikes at same category within 3h -> suppressed, sets suppressedByCooldown: true
    airnowPayload = [{ ParameterName: "PM2.5", AQI: 165, Category: { Number: 4, Name: "Unhealthy" } }];
    await worker.scheduled(
      {},
      {
        HAZARD_STORAGE: storage,
        AIRNOW_API_KEY: "mock-key",
        TELEGRAM_BOT_TOKEN: "mock-token",
        TELEGRAM_CHAT_ID: "mock-chat"
      },
      {}
    );
    assert.equal(sentTelegram.length, 0, "Flapping AirNow spike within 3h must not alert");
    const recAfterSpike = await storage.get(`ALERT_RECORD:${airnowId}`, "json");
    assert.equal(recAfterSpike?.status, "resolved");
    assert.equal(recAfterSpike?.resolvedAt, origResolvedAt);
    assert.equal(recAfterSpike?.suppressedByCooldown, true);

    // Poll B: AirNow drops below threshold -> NO stray All-Clear and resolvedAt stays unchanged
    airnowPayload = [];
    await worker.scheduled(
      {},
      {
        HAZARD_STORAGE: storage,
        AIRNOW_API_KEY: "mock-key",
        TELEGRAM_BOT_TOKEN: "mock-token",
        TELEGRAM_CHAT_ID: "mock-chat"
      },
      {}
    );
    assert.equal(sentTelegram.length, 0, "Suppressed AirNow occurrence dropping must NOT send stray All-Clear");
    const recAfterDrop = await storage.get(`ALERT_RECORD:${airnowId}`, "json");
    assert.equal(recAfterDrop?.resolvedAt, origResolvedAt, "resolvedAt must not be pushed forward by suppressed flap");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("AirNow 3-hour cooldown: an alert nobody was told about does not silence the next one", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const sentTelegram = [];
  let airnowPayload = [];
  const airnowId = "airnow:pm2_5:34.950:-81.930";
  const off = { enabled: false };
  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      quietHours: off,
      feeds: {
        nws: off,
        usgs: off,
        nhc: off,
        nifc: off,
        spc: off,
        airnow: { enabled: true, minAqi: 150, intervalMinutes: 1 },
        space: off,
        tides: off,
        ipaws: off,
        wpc: off,
        tsunami: off
      },
      channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", lat: 34.95, lon: -81.93 }])
  );
  // Active at the last check, with no record of a message
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      alerts: [
        {
          id: airnowId,
          source: "airnow",
          sourceFeed: "airnow",
          event: "High AQI: PM2.5 (165 - Unhealthy)",
          aqi: 165,
          aqiRank: 4,
          affectedFacilityIds: ["FAC-1"]
        }
      ],
      lastUpdated: Date.now() - 5 * 60 * 1000
    })
  );
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("airnowapi.org")) return new Response(JSON.stringify(airnowPayload), { status: 200 });
    if (u.includes("api.telegram.org")) sentTelegram.push(JSON.parse(opts.body));
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
  };
  const env = {
    HAZARD_STORAGE: storage,
    AIRNOW_API_KEY: "mock-key",
    TELEGRAM_BOT_TOKEN: "mock-token",
    TELEGRAM_CHAT_ID: "mock-chat"
  };

  try {
    await worker.scheduled({}, env, {});
    assert.equal(await storage.get(`ALERT_RECORD:${airnowId}`, "json"), null);
    const sentBefore = sentTelegram.length;

    airnowPayload = [{ ParameterName: "PM2.5", AQI: 170, Category: { Number: 4, Name: "Unhealthy" } }];
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegram.length, sentBefore + 1, "The first message must not be held back by the quiet period");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SWPC lifecycle: chained EXTENDED/CONTINUED bulletins update expiresAt silently and notify when G/R/S scale rises", async () => {
  assert.equal(getSwpcScaleRank({ scale: "G3" }), 3);
  assert.equal(getSwpcScaleRank({ scale: "R4" }), 4);
  assert.equal(getSwpcScaleRank({ scaleRank: 5 }), 5);

  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const sentTelegram = [];

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      notifyOnAlertEnded: true,
      quietHours: { enabled: false },
      feeds: {
        nws: { enabled: false },
        usgs: { enabled: false },
        nhc: { enabled: false },
        nifc: { enabled: false },
        spc: { enabled: false },
        airnow: { enabled: false },
        space: { enabled: true },
        tides: { enabled: false },
        ipaws: { enabled: false },
        wpc: { enabled: false },
        tsunami: { enabled: false }
      },
      channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", lat: 34.95, lon: -81.93 }])
  );

  const nowMs = Date.now();
  const fmtIssue = (ms) => new Date(ms).toISOString().replace("T", " ").slice(0, 19);
  const fmtSwpcText = (ms) => {
    const d = new Date(ms);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()} ${months[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCHours())}${pad(d.getUTCMinutes())} UTC`;
  };

  const validFromMs = nowMs - 6 * 3600 * 1000; // Issued 6h ago (>4h), still valid!
  const validTo1Ms = nowMs + 3 * 3600 * 1000;
  const validTo2Ms = nowMs + 9 * 3600 * 1000;
  const validTo3Ms = nowMs + 15 * 3600 * 1000;

  let swpcPayload = [
    {
      product_id: "WARK07",
      issue_datetime: fmtIssue(validFromMs),
      message: [
        "Space Weather Message Code: WARK07",
        "Serial Number: 500",
        "WARNING: Geomagnetic K-index of 7 or greater expected",
        `Valid From: ${fmtSwpcText(validFromMs)}`,
        `Valid To: ${fmtSwpcText(validTo1Ms)}`,
        "NOAA Scale: G3 - Strong"
      ].join("\n")
    }
  ];

  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("swpc.noaa.gov")) {
      return new Response(JSON.stringify(swpcPayload), { status: 200 });
    }
    if (u.includes("api.telegram.org")) {
      sentTelegram.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentTelegram.length } }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const env = { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" };

  try {
    // Poll 1: Initial WARNING issued 6h ago with Valid To in the future -> dispatches once with scaleRank 3
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegram.length, 1);
    assert.match(sentTelegram[0].text, /Space Weather WARNING: Geomagnetic Storm \(G3\)/);
    const rec1 = await storage.get("ALERT_RECORD:swpc:WARK07:500", "json");
    assert.equal(rec1?.status, "active");
    assert.equal(rec1?.scaleRank, 3);
    assert.equal(Date.parse(rec1?.expiresAt), Date.parse(`${new Date(validTo1Ms).toISOString().slice(0, 16)}:00.000Z`));

    // Poll 2: EXTENDED WARNING (serial 501 extending 500, same G3 scale, later Valid To) -> updates expiresAt silently, NO notification
    sentTelegram.length = 0;
    swpcPayload = [
      ...swpcPayload,
      {
        product_id: "WARK07",
        issue_datetime: fmtIssue(nowMs - 10 * 60 * 1000),
        message: [
          "Space Weather Message Code: WARK07",
          "Serial Number: 501",
          "EXTENDED WARNING: Geomagnetic K-index of 7 or greater expected",
          "Extension to Serial Number: 500",
          `Valid From: ${fmtSwpcText(validFromMs)}`,
          `Valid To: ${fmtSwpcText(validTo2Ms)}`,
          "NOAA Scale: G3 - Strong"
        ].join("\n")
      }
    ];
    await worker.scheduled({}, env, {});
    assert.equal(
      sentTelegram.length,
      0,
      "SWPC extension at same scale must update expiresAt silently without notification"
    );
    const rec2 = await storage.get("ALERT_RECORD:swpc:WARK07:501", "json");
    assert.equal(rec2?.status, "active");
    assert.equal(Date.parse(rec2?.expiresAt), Date.parse(`${new Date(validTo2Ms).toISOString().slice(0, 16)}:00.000Z`));

    // Poll 3: CONTINUED WARNING (serial 502 continuing 501, scale rises G3 -> G4) -> emits notification & updates scaleRank to 4
    swpcPayload = [
      {
        product_id: "WARK07",
        issue_datetime: fmtIssue(nowMs - 2 * 60 * 1000),
        message: [
          "Space Weather Message Code: WARK07",
          "Serial Number: 502",
          "CONTINUED WARNING: Geomagnetic K-index of 8 expected",
          "Continuation of Serial Number: 501",
          `Valid From: ${fmtSwpcText(validFromMs)}`,
          `Valid To: ${fmtSwpcText(validTo3Ms)}`,
          "NOAA Scale: G4 - Severe"
        ].join("\n")
      }
    ];
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegram.length, 1, "SWPC scale escalation G3 -> G4 must emit a notification");
    assert.match(sentTelegram[0].text, /Space Weather WARNING: Geomagnetic Storm \(G4\)/);
    const rec3 = await storage.get("ALERT_RECORD:swpc:WARK07:502", "json");
    assert.equal(rec3?.scaleRank, 4);
    assert.equal(rec3?.status, "active");

    // Poll 4: Valid To passes -> bulletin drops and record resolves
    sentTelegram.length = 0;
    swpcPayload = [
      {
        product_id: "WARK07",
        issue_datetime: fmtIssue(nowMs - 2 * 60 * 1000),
        message: [
          "Space Weather Message Code: WARK07",
          "Serial Number: 502",
          "CONTINUED WARNING: Geomagnetic K-index of 8 expected",
          "Continuation of Serial Number: 501",
          `Valid From: ${fmtSwpcText(validFromMs)}`,
          `Valid To: ${fmtSwpcText(nowMs - 60 * 1000)}`,
          "NOAA Scale: G4 - Severe"
        ].join("\n")
      }
    ];
    await worker.scheduled({}, env, {});
    assert.equal(sentTelegram.length, 1, "Expired SWPC warning must send All-Clear when enabled");
    const rec4 = await storage.get("ALERT_RECORD:swpc:WARK07:502", "json");
    assert.equal(rec4?.status, "resolved");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled (single-tenant): All-Clear retryable failure still persists status resolved in ALERT_RECORD and HAZARD_DISPATCH_STATE", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExpiry = new Date(now + 2 * 3600 * 1000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      notifyOnAlertEnded: true,
      quietHours: { enabled: false },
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
        tsunami: { enabled: false }
      },
      channels: {
        email: {
          enabled: true,
          provider: "resend",
          apiKey: "re_st_fail",
          from: "alerts@example.com",
          recipients: "ops@example.com"
        }
      }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([{ id: "FAC-1", name: "Plant Alpha", state: "SC", zoneUgc: "SCZ007", lat: 34.95, lon: -81.93 }])
  );
  const alertId = "nws:VTEC:KGSP:TO.W:0988";
  const activeRec = {
    firstSentAt: now - 300000,
    lastSentAt: now - 300000,
    expiresAt: futureExpiry,
    status: "active",
    notifiedFacilityIds: ["FAC-1"]
  };
  await storage.put(`ALERT_RECORD:${alertId}`, JSON.stringify(activeRec));
  await storage.put(
    "HAZARD_DISPATCH_STATE",
    JSON.stringify({ dispatchRecords: { [alertId]: activeRec }, feedState: {} })
  );
  await storage.put(
    "HAZARD_TELEMETRY",
    JSON.stringify({
      lastUpdated: now - 60000,
      alerts: [
        {
          id: alertId,
          source: "nws",
          event: "Tornado Warning",
          severity: "Extreme",
          expires: futureExpiry,
          affectedFacilityIds: ["FAC-1"]
        }
      ]
    })
  );

  globalThis.fetch = async (url) => {
    if (String(url).includes("api.resend.com")) {
      return new Response("Service Unavailable", { status: 503 });
    }
    return new Response(JSON.stringify({ features: [] }), { status: 200 });
  };

  try {
    await worker.scheduled({}, { HAZARD_STORAGE: storage }, {});
    const kvRec = await storage.get(`ALERT_RECORD:${alertId}`, "json");
    assert.equal(
      kvRec?.status,
      "resolved",
      "Single-tenant ALERT_RECORD must be resolved even when All-Clear delivery fails"
    );
    const state = await storage.get("HAZARD_DISPATCH_STATE", "json");
    assert.equal(
      state?.dispatchRecords?.[alertId]?.status,
      "resolved",
      "HAZARD_DISPATCH_STATE must persist resolved status on All-Clear failure"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.scheduled: Dec 5, 2024 California Tsunami CAP lifecycle (preliminary fallback -> correction narrowing -> routine update -> cancellation)", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      quietHours: { enabled: false },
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
        tsunami: { enabled: true }
      },
      channels: {
        telegram: { enabled: true, botToken: "mock-token", chatId: "mock-chat" }
      }
    })
  );

  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      { id: "FAC-SF-COAST", name: "San Francisco Pier", state: "CA", zoneUgc: "CAZ006", lat: 37.8, lon: -122.42 },
      { id: "FAC-CA-INLAND", name: "Sacramento Inland Hub", state: "CA", zoneUgc: "CAZ017", lat: 38.58, lon: -121.49 }
    ])
  );

  const nowMs = Date.now();
  const t1Sent = new Date(nowMs - 40 * 60 * 1000).toISOString();
  const t1Exp = new Date(nowMs + 80 * 60 * 1000).toISOString();
  const t2Sent = new Date(nowMs - 10 * 60 * 1000).toISOString();
  const t2Exp = new Date(nowMs + 110 * 60 * 1000).toISOString();
  const t3Sent = new Date(nowMs - 1 * 60 * 1000).toISOString();
  const t3Exp = new Date(nowMs + 60 * 60 * 1000).toISOString();

  const capUrl1 = "https://www.tsunami.gov/events/PAAQ/2024/12/05/so1437/1/WEAK51/PAAQCAP.xml";
  const capUrl2 = "https://www.tsunami.gov/events/PAAQ/2024/12/05/so1437/2/WEAK51/PAAQCAP.xml";
  const capUrl3 = "https://www.tsunami.gov/events/PAAQ/2024/12/05/so1437/3/WEAK51/PAAQCAP.xml";

  const entry1 = `
  <entry>
    <id>urn:uuid:dec5-so1437-1</id>
    <title>45 miles SW of Eureka, California</title>
    <updated>${t1Sent}</updated>
    <summary>Category: Warning; Earthquake near Eureka, California.</summary>
    <geo:lat>40.37</geo:lat>
    <geo:long>-125.02</geo:long>
    <link rel="related" type="application/cap+xml" href="${capUrl1}"/>
  </entry>`;

  const entry2 = `
  <entry>
    <id>urn:uuid:dec5-so1437-2</id>
    <title>45 miles SW of Eureka, California</title>
    <updated>${t2Sent}</updated>
    <summary>Category: Warning; Routine update for California and Oregon.</summary>
    <geo:lat>40.37</geo:lat>
    <geo:long>-125.02</geo:long>
    <link rel="related" type="application/cap+xml" href="${capUrl2}"/>
  </entry>`;

  const entry3 = `
  <entry>
    <id>urn:uuid:dec5-so1437-3</id>
    <title>45 miles SW of Eureka, California</title>
    <updated>${t3Sent}</updated>
    <summary>Category: Cancellation; Warning cancelled for California and Oregon.</summary>
    <geo:lat>40.37</geo:lat>
    <geo:long>-125.02</geo:long>
    <link rel="related" type="application/cap+xml" href="${capUrl3}"/>
  </entry>`;

  const cap1 = `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>PAAQ-1-so1437</identifier>
  <sender>ntwc@noaa.gov</sender>
  <sent>${t1Sent}</sent>
  <status>Actual</status>
  <msgType>Alert</msgType>
  <incidents>so1437</incidents>
  <info>
    <event>Tsunami Warning</event>
    <urgency>Immediate</urgency>
    <severity>Extreme</severity>
    <certainty>Observed</certainty>
    <expires>${t1Exp}</expires>
    <headline>Tsunami Warning</headline>
    <area>
      <areaDesc>Coastal California (CAZ006) and Oregon (ORZ021)</areaDesc>
      <geocode><valueName>UGC</valueName><value>CAZ006</value></geocode>
      <geocode><valueName>UGC</valueName><value>ORZ021</value></geocode>
    </area>
  </info>
</alert>`;

  const cap2 = `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>PAAQ-2-so1437</identifier>
  <sender>ntwc@noaa.gov</sender>
  <sent>${t2Sent}</sent>
  <status>Actual</status>
  <msgType>Update</msgType>
  <references>ntwc@noaa.gov,PAAQ-1-so1437,${t1Sent}</references>
  <incidents>so1437</incidents>
  <info>
    <event>Tsunami Warning</event>
    <urgency>Immediate</urgency>
    <severity>Extreme</severity>
    <certainty>Observed</certainty>
    <expires>${t2Exp}</expires>
    <headline>Tsunami Warning</headline>
    <area>
      <areaDesc>Coastal California (CAZ006) and Oregon (ORZ021)</areaDesc>
      <geocode><valueName>UGC</valueName><value>CAZ006</value></geocode>
      <geocode><valueName>UGC</valueName><value>ORZ021</value></geocode>
    </area>
  </info>
</alert>`;

  const cap3 = `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>PAAQ-3-so1437</identifier>
  <sender>ntwc@noaa.gov</sender>
  <sent>${t3Sent}</sent>
  <status>Actual</status>
  <msgType>Update</msgType>
  <references>ntwc@noaa.gov,PAAQ-1-so1437,${t1Sent} ntwc@noaa.gov,PAAQ-2-so1437,${t2Sent}</references>
  <incidents>so1437</incidents>
  <info>
    <event>Tsunami Cancellation</event>
    <urgency>Past</urgency>
    <severity>Minor</severity>
    <certainty>Observed</certainty>
    <expires>${t3Exp}</expires>
    <headline>Tsunami Cancellation</headline>
    <area>
      <areaDesc>Coastal California (CAZ006) and Oregon (ORZ021)</areaDesc>
      <geocode><valueName>UGC</valueName><value>CAZ006</value></geocode>
      <geocode><valueName>UGC</valueName><value>ORZ021</value></geocode>
    </area>
  </info>
</alert>`;

  let phase = 1;
  const sentMessages = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("api.telegram.org")) {
      sentMessages.push(JSON.parse(opts.body).text);
      return new Response(JSON.stringify({ ok: true, result: { message_id: sentMessages.length } }), { status: 200 });
    }
    if (u.includes("PHEBAtom.xml")) {
      return new Response('<?xml version="1.0" encoding="UTF-8"?><feed></feed>', { status: 200 });
    }
    if (u.includes("PAAQAtom.xml")) {
      const entries = phase <= 2 ? entry1 : phase === 3 ? `${entry1}${entry2}` : `${entry1}${entry2}${entry3}`;
      return new Response(
        `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:geo="http://www.w3.org/2003/01/geo/wgs84_pos#"><title>NTWC Tsunami Messages</title>${entries}</feed>`,
        { status: 200 }
      );
    }
    if (u === capUrl1) {
      if (phase === 1) return new Response("Service Unavailable", { status: 503 });
      return new Response(cap1, { status: 200 });
    }
    if (u === capUrl2) return new Response(cap2, { status: 200 });
    if (u === capUrl3) return new Response(cap3, { status: 200 });
    return new Response("", { status: 404 });
  };

  const env = { HAZARD_STORAGE: storage, TELEGRAM_BOT_TOKEN: "mock-token", TELEGRAM_CHAT_ID: "mock-chat" };

  try {
    // Poll 1: CAP 503 -> preliminary coastal fallback notifies both CA facilities
    await worker.scheduled({}, env, {});
    assert.equal(sentMessages.length, 1);
    assert.match(sentMessages[0], /Preliminary:/);
    assert.match(sentMessages[0], /San Francisco Pier/);
    assert.match(sentMessages[0], /Sacramento Inland Hub/);
    const recAfterPoll1 = await storage.get("ALERT_RECORD:tsunami:ntwc:so1437", "json");
    assert.equal(recAfterPoll1?.isPreliminary, true);

    // Poll 2: CAP succeeds with CAZ006 -> Sacramento Inland Hub narrowed out with [CORRECTION], NOT [CANCELLED EARLY]
    phase = 2;
    sentMessages.length = 0;
    await worker.scheduled({}, env, {});
    assert.equal(sentMessages.length, 1);
    assert.match(sentMessages[0], /\[CORRECTION\]/, "Preliminary CAP narrowing must use correction wording");
    assert.doesNotMatch(
      sentMessages[0],
      /\[CANCELLED EARLY\]/,
      "Preliminary CAP narrowing must not use CANCELLED EARLY"
    );
    assert.match(sentMessages[0], /Sacramento Inland Hub/);
    assert.doesNotMatch(sentMessages[0], /San Francisco Pier/);

    // Poll 3: Bulletin 2 (30-min Update with later <expires>) -> zero duplicate or [EXTENDED] notifications
    phase = 3;
    sentMessages.length = 0;
    await worker.scheduled({}, env, {});
    assert.equal(sentMessages.length, 0, "Routine 30-minute tsunami update must not re-notify or emit [EXTENDED]");
    const recAfterPoll3 = await storage.get("ALERT_RECORD:tsunami:ntwc:so1437", "json");
    assert.equal(recAfterPoll3?.expiresAt, t2Exp, "Routine update must advance expiresAt silently");

    // Poll 4: Bulletin 3 (msgType Update, event Tsunami Cancellation alongside bulletins 1 & 2) -> closes open alert
    phase = 4;
    sentMessages.length = 0;
    await worker.scheduled({}, env, {});
    const recAfterPoll4 = await storage.get("ALERT_RECORD:tsunami:ntwc:so1437", "json");
    assert.equal(recAfterPoll4?.status, "resolved", "Tsunami Cancellation must resolve the open ALERT_RECORD");
    assert.equal(sentMessages.length, 1);
    assert.match(sentMessages[0], /San Francisco Pier/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("worker.queue: per-user NWS vs tsunami_gov deduplication respects user config and preserves coverage if NWS ends first", async () => {
  const storage = new MemoryStorageAdapter();
  const origFetch = globalThis.fetch;
  const now = Date.now();
  const futureExp = new Date(now + 2 * 3600 * 1000).toISOString();

  await storage.put(
    "SYSTEM_CONFIG",
    JSON.stringify({
      quietHours: { enabled: false },
      feeds: { nws: { enabled: true }, tsunami: { enabled: true } },
      channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "sys-chat" } }
    })
  );
  await storage.put(
    "FACILITY_REGISTRY",
    JSON.stringify([
      {
        id: "FAC-COAST-BOTH",
        name: "San Francisco Pier",
        state: "CA",
        zoneUgc: "CAZ006",
        lat: 37.8,
        lon: -122.42,
        ownerUid: "u_both"
      },
      {
        id: "FAC-COAST-TSU",
        name: "San Francisco Pier",
        state: "CA",
        zoneUgc: "CAZ006",
        lat: 37.8,
        lon: -122.42,
        ownerUid: "u_no_nws_tsunami"
      }
    ])
  );
  await storage.put("GROUPS", JSON.stringify([]));
  await storage.put(
    "USERS_REGISTRY",
    JSON.stringify({
      u_both: {
        uid: "u_both",
        email: "both@example.com",
        role: "user",
        status: "approved",
        prefs: {
          quietHours: { enabled: false },
          feeds: { nws: { enabled: true }, tsunami: { enabled: true } },
          channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "chat-both" } }
        }
      },
      u_no_nws_tsunami: {
        uid: "u_no_nws_tsunami",
        email: "tsunami-only@example.com",
        role: "user",
        status: "approved",
        prefs: {
          quietHours: { enabled: false },
          feeds: { nws: { enabled: true }, tsunami: { enabled: true } },
          disabledAlertTypes: { nws: ["Tsunami Warning"] },
          channels: { telegram: { enabled: true, botToken: "mock-token", chatId: "chat-tsunami-only" } }
        }
      }
    })
  );

  const nwsTsunamiAlert = {
    id: "nws:VTEC:KMTR:TS.W:0001",
    source: "nws",
    event: "Tsunami Warning",
    severity: "Extreme",
    headline: "NWS Tsunami Warning for San Francisco Coast",
    areaDesc: "San Francisco",
    expires: futureExp,
    affectedFacilityIds: ["FAC-COAST-BOTH", "FAC-COAST-TSU"]
  };
  const govTsunamiAlert = {
    id: "tsunami:ntwc:so1437",
    source: "tsunami_gov",
    event: "Tsunami Warning",
    severity: "Extreme",
    headline: "NTWC Tsunami Warning for Coastal California",
    areaDesc: "Coastal California",
    expires: futureExp,
    affectedFacilityIds: ["FAC-COAST-BOTH", "FAC-COAST-TSU"]
  };

  const sentByChat = { "chat-both": [], "chat-tsunami-only": [] };
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("api.telegram.org")) {
      const payload = JSON.parse(opts.body);
      sentByChat[payload.chat_id] = sentByChat[payload.chat_id] || [];
      sentByChat[payload.chat_id].push(payload.text);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  const runQueueForUsers = async (snapshotKey, snapshotBody) => {
    await storage.put(snapshotKey, JSON.stringify(snapshotBody));
    await worker.queue(
      {
        messages: [
          {
            id: `${snapshotKey}-1`,
            body: { type: "user_dispatch", uid: "u_both", snapshotKey, enqueuedAt: snapshotBody.now },
            ack: () => {},
            retry: () => {
              throw new Error("Unexpected retry for u_both");
            }
          },
          {
            id: `${snapshotKey}-2`,
            body: { type: "user_dispatch", uid: "u_no_nws_tsunami", snapshotKey, enqueuedAt: snapshotBody.now },
            ack: () => {},
            retry: () => {
              throw new Error("Unexpected retry for u_no_nws_tsunami");
            }
          }
        ]
      },
      { HAZARD_STORAGE: storage },
      {}
    );
  };

  try {
    // Poll 1: Both NWS and tsunami_gov active for FAC-COAST
    await runQueueForUsers("DISPATCH_SNAPSHOT:snap_tsunami_dedup_1", {
      snapshotId: "snap_tsunami_dedup_1",
      now,
      activeAlerts: [nwsTsunamiAlert, govTsunamiAlert],
      prevAlerts: []
    });

    assert.equal(sentByChat["chat-both"].length, 1, "User with both feeds enabled must receive only 1 alert");
    assert.match(sentByChat["chat-both"][0], /NWS Tsunami Warning/);
    assert.equal(
      sentByChat["chat-tsunami-only"].length,
      1,
      "User with NWS Tsunami Warning disabled must still receive tsunami_gov alert"
    );
    assert.match(sentByChat["chat-tsunami-only"][0], /NTWC Tsunami Warning/);

    // Poll 2: NWS ends first while tsunami_gov remains active -> u_both must NOT get premature All-Clear,
    // and tsunami_gov takes over coverage seamlessly.
    sentByChat["chat-both"].length = 0;
    sentByChat["chat-tsunami-only"].length = 0;
    await runQueueForUsers("DISPATCH_SNAPSHOT:snap_tsunami_dedup_2", {
      snapshotId: "snap_tsunami_dedup_2",
      now: now + 5 * 60 * 1000,
      activeAlerts: [govTsunamiAlert],
      prevAlerts: [nwsTsunamiAlert, govTsunamiAlert]
    });

    assert.equal(
      sentByChat["chat-both"].some((t) => /ALL-CLEAR|CANCELLED EARLY/.test(t)),
      false,
      "NWS ending while tsunami_gov remains active must not send premature All-Clear"
    );
    assert.equal(sentByChat["chat-both"].length, 1, "tsunami_gov must resume coverage when NWS ends first");
    assert.match(sentByChat["chat-both"][0], /NTWC Tsunami Warning/);
    assert.equal(sentByChat["chat-tsunami-only"].length, 0, "u_no_nws_tsunami already notified by tsunami_gov");

    // Poll 3: tsunami_gov ends -> both users receive All-Clear
    sentByChat["chat-both"].length = 0;
    sentByChat["chat-tsunami-only"].length = 0;
    await runQueueForUsers("DISPATCH_SNAPSHOT:snap_tsunami_dedup_3", {
      snapshotId: "snap_tsunami_dedup_3",
      now: now + 10 * 60 * 1000,
      activeAlerts: [],
      prevAlerts: [govTsunamiAlert]
    });

    assert.equal(sentByChat["chat-both"].length, 1);
    assert.match(sentByChat["chat-both"][0], /CANCELLED EARLY|ALL-CLEAR/);
    assert.equal(sentByChat["chat-tsunami-only"].length, 1);
    assert.match(sentByChat["chat-tsunami-only"][0], /CANCELLED EARLY|ALL-CLEAR/);
  } finally {
    globalThis.fetch = origFetch;
  }
});
