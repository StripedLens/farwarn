import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_MOBILE_ALERT_PROFILE,
  isNotificationTriggerAllowed,
  resolveAlertMobileTier,
  resolveBaseNwsEventName,
  resolveEffectiveNotificationDecision
} from "../src/config.js";
import { dispatchBatchMultiChannel } from "../src/dispatch/dispatcher.js";

const TORNADO_WARNING_VARIANTS = [
  "Tornado Warning",
  "Tornado Warning - Radar",
  "Tornado Warning - Verified",
  "Tornado Warning - PDS",
  "Tornado Warning - Emergency"
];

test("resolveBaseNwsEventName strips Tornado Warning classification suffixes only", () => {
  assert.equal(resolveBaseNwsEventName("Tornado Warning"), null);
  assert.equal(resolveBaseNwsEventName("Tornado Warning - Radar"), "Tornado Warning");
  assert.equal(resolveBaseNwsEventName("Tornado Warning - Verified"), "Tornado Warning");
  assert.equal(resolveBaseNwsEventName("Tornado Warning - PDS"), "Tornado Warning");
  assert.equal(resolveBaseNwsEventName("Tornado Warning - Emergency"), "Tornado Warning");

  // Mixed case and extra whitespace around the hyphen
  assert.equal(resolveBaseNwsEventName("  tornado warning   -   radar  "), "Tornado Warning");
  assert.equal(resolveBaseNwsEventName("TORNADO WARNING-Verified"), "Tornado Warning");
  assert.equal(resolveBaseNwsEventName("tOrNaDo WaRnInG -  PDS"), "Tornado Warning");

  // Non-suffixed, malformed, or non-Tornado Warning events return null
  assert.equal(resolveBaseNwsEventName("Tornado Warning -"), null);
  assert.equal(resolveBaseNwsEventName("Tornado Warning -   "), null);
  assert.equal(resolveBaseNwsEventName("Tornado Watch - PDS"), null);
  assert.equal(resolveBaseNwsEventName("Tornado Emergency"), null);
  assert.equal(resolveBaseNwsEventName("Severe Thunderstorm Warning - Destructive"), null);
  assert.equal(resolveBaseNwsEventName(""), null);
  assert.equal(resolveBaseNwsEventName(null), null);
});

test("resolveAlertMobileTier resolves all Tornado Warning variants to critical via base nws:Tornado Warning override", () => {
  for (const event of TORNADO_WARNING_VARIANTS) {
    const resolved = resolveAlertMobileTier({ source: "nws", event }, "new", DEFAULT_MOBILE_ALERT_PROFILE);
    assert.equal(resolved.tierKey, "critical", `${event} should resolve to critical`);
    assert.equal(resolved.tierConfig.mode, "alarm", `${event} should use critical alarm mode`);
  }

  // Mixed case and extra whitespace variant
  const mixedCase = resolveAlertMobileTier(
    { source: "nws", event: "  tornado warning   -  verified  " },
    "new",
    DEFAULT_MOBILE_ALERT_PROFILE
  );
  assert.equal(mixedCase.tierKey, "critical");

  // Unprefixed base override fallback when prefixed override is absent
  const unprefixedProfile = {
    ...DEFAULT_MOBILE_ALERT_PROFILE,
    eventOverrides: {
      "Tornado Warning": "critical"
    }
  };
  const unprefixedResolved = resolveAlertMobileTier(
    { source: "nws", event: "Tornado Warning - PDS" },
    "new",
    unprefixedProfile
  );
  assert.equal(unprefixedResolved.tierKey, "critical");
});

test("resolveAlertMobileTier preserves exact-match override precedence over base Tornado Warning fallback", () => {
  const customProfile = {
    ...DEFAULT_MOBILE_ALERT_PROFILE,
    eventOverrides: {
      ...DEFAULT_MOBILE_ALERT_PROFILE.eventOverrides,
      "nws:Tornado Warning": "critical",
      "nws:Tornado Warning - Radar": "urgent"
    }
  };

  const radar = resolveAlertMobileTier({ source: "nws", event: "Tornado Warning - Radar" }, "new", customProfile);
  assert.equal(radar.tierKey, "urgent", "Exact variant override must take precedence over base fallback");

  const verified = resolveAlertMobileTier({ source: "nws", event: "Tornado Warning - Verified" }, "new", customProfile);
  assert.equal(verified.tierKey, "critical", "Other variants still fall back to base nws:Tornado Warning");

  // Exact unprefixed variant override also wins over base prefixed override
  const unprefixedExactProfile = {
    ...DEFAULT_MOBILE_ALERT_PROFILE,
    eventOverrides: {
      "nws:Tornado Warning": "critical",
      "Tornado Warning - Radar": "standard"
    }
  };
  const unprefixedExact = resolveAlertMobileTier(
    { source: "nws", event: "Tornado Warning - Radar" },
    "new",
    unprefixedExactProfile
  );
  assert.equal(unprefixedExact.tierKey, "standard");
});

test("isNotificationTriggerAllowed matches base nws:Tornado Warning rules for all variants and keeps exact precedence", () => {
  const baseDisabledConfig = {
    notificationRules: {
      "nws:Tornado Warning": { extended: false, ended: false }
    }
  };

  for (const event of TORNADO_WARNING_VARIANTS) {
    assert.equal(
      isNotificationTriggerAllowed({ source: "nws", event }, "extended", baseDisabledConfig),
      false,
      `${event} should match base nws:Tornado Warning extended=false rule`
    );
    assert.equal(
      isNotificationTriggerAllowed({ source: "nws", event }, "ended", baseDisabledConfig),
      false,
      `${event} should match base nws:Tornado Warning ended=false rule`
    );
  }

  // Exact variant rule overrides base rule; omitted trigger inherits from base rule
  const precedenceConfig = {
    notificationRules: {
      "nws:Tornado Warning": { extended: false, ended: false },
      "nws:Tornado Warning - Radar": { extended: true }
    }
  };
  assert.equal(
    isNotificationTriggerAllowed({ source: "nws", event: "Tornado Warning - Radar" }, "extended", precedenceConfig),
    true,
    "Exact variant rule must override base rule"
  );
  assert.equal(
    isNotificationTriggerAllowed({ source: "nws", event: "Tornado Warning - Radar" }, "ended", precedenceConfig),
    false,
    "Omitted trigger on exact variant rule should fall back to base rule"
  );

  // Fallback defaults remain unchanged when no explicit rule exists
  for (const event of TORNADO_WARNING_VARIANTS) {
    assert.equal(isNotificationTriggerAllowed({ source: "nws", event }, "extended", {}), true);
    assert.equal(isNotificationTriggerAllowed({ source: "nws", event }, "ended", {}), true);
    assert.equal(isNotificationTriggerAllowed({ source: "nws", event }, "ended", { notifyOnAlertEnded: false }), false);
  }
});

test("Quiet hours gating keeps all Tornado Warning variants critical and allows external delivery", async () => {
  // 2026-10-11T06:00:00Z = 02:00 EDT (inside default 20:00-08:00 quiet hours)
  const quietNow = new Date("2026-10-11T06:00:00Z");

  for (const event of TORNADO_WARNING_VARIANTS) {
    const decision = resolveEffectiveNotificationDecision({ source: "nws", event }, "new", {
      userAlerts: {
        mobileAlertProfile: DEFAULT_MOBILE_ALERT_PROFILE,
        quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
        timeZone: "America/New_York"
      },
      userContacts: {
        email: { enabled: true, destination: "ops@example.org", levels: ["critical"] },
        telegram: { enabled: true, destination: "112233", levels: ["critical", "urgent"] }
      },
      systemFeeds: { feeds: { nws: { enabled: true } } },
      systemDispatchers: { email: { enabled: true }, telegram: { enabled: true } },
      now: quietNow
    });

    assert.equal(decision.willNotify, true, `${event} should notify during quiet hours`);
    assert.equal(decision.effectiveLevel, "critical", `${event} should stay critical during quiet hours`);
    assert.equal(decision.steppedDownByQuietHours, false, `${event} should not step down during quiet hours`);
    assert.deepEqual(
      decision.channels,
      ["push", "email", "telegram"],
      `${event} should keep external channels during quiet hours`
    );
  }

  // Verify live dispatcher quiet-hours gating (resolveDispatchItemGate) preserves external delivery for suffixed variants
  const origFetch = globalThis.fetch;
  const emailPayloads = [];
  globalThis.fetch = async (url, opts = {}) => {
    if (String(url).includes("api.resend.com/emails")) {
      emailPayloads.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ id: "em_tor_qh" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };

  try {
    const batchItems = TORNADO_WARNING_VARIANTS.map((event, idx) => ({
      alert: { id: `tor-${idx}`, event, sourceFeed: "nws", severity: "Extreme" },
      dispatchType: "new",
      title: `🚨 ${event}`,
      summaryText: `${event} details`,
      affectedFacilityIds: ["FAC-1"]
    }));

    const cfg = {
      timeZone: "America/New_York",
      userAlerts: {
        mobileAlertProfile: DEFAULT_MOBILE_ALERT_PROFILE,
        quietHours: { enabled: true, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
        snooze: { untilIso: null, criticalBypass: true }
      },
      userContacts: {
        email: { enabled: true, destination: "ops@example.org", levels: ["critical"] }
      },
      systemFeeds: { feeds: { nws: { enabled: true } } },
      systemDispatchers: { email: { enabled: true } },
      channels: {
        push: { enabled: false },
        email: {
          enabled: true,
          provider: "resend",
          from: "alerts@example.org",
          recipients: "ops@example.org",
          apiKey: "re_test_key"
        }
      }
    };

    await dispatchBatchMultiChannel({}, cfg, batchItems, "https://alerts.example", {
      recordHistory: false,
      now: quietNow
    });

    assert.equal(emailPayloads.length, 1, "External email should be dispatched during quiet hours");
    for (const event of TORNADO_WARNING_VARIANTS) {
      assert.ok(
        emailPayloads[0].html.includes(event),
        `Dispatched quiet-hours email should retain display label "${event}"`
      );
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});
