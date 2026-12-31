import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_MOBILE_ALERT_PROFILE } from "../src/config.js";
import {
  buildAndroidChannelId,
  sanitizeAndroidChannels,
  sendFcmTieredDeviceNotification
} from "../src/dispatch/fcm.js";
import worker from "../src/index.js";
import { testUserContactMethod } from "../src/settings-tests.js";

let cachedAccount;
async function getTestServiceAccount() {
  if (cachedAccount) return cachedAccount;
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const key = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  const label = "PRIVATE KEY";
  cachedAccount = {
    project_id: "channel-sync-test",
    client_email: "test@channel-sync-test.iam.gserviceaccount.com",
    private_key: `-----BEGIN ${label}-----\n${key.match(/.{1,64}/g).join("\n")}\n-----END ${label}-----\n`
  };
  return cachedAccount;
}

test("buildAndroidChannelId emits exact 7-field Flutter-parity IDs across every tier and mode", () => {
  const tiers = ["subtle", "standard", "urgent", "critical"];
  const modes = ["silent", "notification", "alarm"];

  // Exact defaults parity with Flutter MobileAlertProfile.defaults()
  assert.equal(
    buildAndroidChannelId("subtle", DEFAULT_MOBILE_ALERT_PROFILE.tiers.subtle),
    "tier_subtle_silent_none_0_none_0_0"
  );
  assert.equal(
    buildAndroidChannelId("standard", DEFAULT_MOBILE_ALERT_PROFILE.tiers.standard),
    "tier_standard_notification_double_ping_0_once_0_0"
  );
  assert.equal(
    buildAndroidChannelId("urgent", DEFAULT_MOBILE_ALERT_PROFILE.tiers.urgent),
    "tier_urgent_notification_urgent_triad_0_once_1_1"
  );
  assert.equal(
    buildAndroidChannelId("critical", DEFAULT_MOBILE_ALERT_PROFILE.tiers.critical),
    "tier_critical_alarm_eas_attention_0_constant_1_1"
  );

  // Full tier x mode matrix with no special-case override for subtle or silent
  for (const tier of tiers) {
    for (const mode of modes) {
      assert.equal(
        buildAndroidChannelId(tier, {
          mode,
          soundType: "bundled",
          soundId: "double_ping",
          vibrate: "once",
          overrideSilent: false,
          bypassDnd: false
        }),
        `tier_${tier}_${mode}_double_ping_0_once_0_0`
      );
      assert.equal(
        buildAndroidChannelId(tier, {
          mode,
          soundType: "system",
          soundId: "ignored_for_system",
          vibrate: "constant",
          overrideSilent: true,
          bypassDnd: true
        }),
        `tier_${tier}_${mode}_system_0_constant_1_1`
      );
      assert.equal(
        buildAndroidChannelId(tier, {
          mode,
          soundType: "none",
          vibrate: "none",
          overrideSilent: false,
          bypassDnd: true
        }),
        `tier_${tier}_${mode}_none_0_none_0_1`
      );
      assert.equal(
        buildAndroidChannelId(tier, {
          mode,
          soundType: "custom",
          vibrate: "once",
          overrideSilent: true,
          bypassDnd: false
        }),
        `tier_${tier}_${mode}_custom_0_once_1_0`
      );
    }
  }

  // Legacy tier aliases normalize identically
  assert.equal(
    buildAndroidChannelId("low", DEFAULT_MOBILE_ALERT_PROFILE.tiers.subtle),
    "tier_subtle_silent_none_0_none_0_0"
  );
  assert.equal(
    buildAndroidChannelId("medium", DEFAULT_MOBILE_ALERT_PROFILE.tiers.standard),
    "tier_standard_notification_double_ping_0_once_0_0"
  );
  assert.equal(
    buildAndroidChannelId("high", DEFAULT_MOBILE_ALERT_PROFILE.tiers.urgent),
    "tier_urgent_notification_urgent_triad_0_once_1_1"
  );
  assert.equal(
    buildAndroidChannelId("extreme", DEFAULT_MOBILE_ALERT_PROFILE.tiers.critical),
    "tier_critical_alarm_eas_attention_0_constant_1_1"
  );
});

test("sanitizeAndroidChannels validates tier keys and rejects invalid channel IDs", () => {
  assert.equal(sanitizeAndroidChannels(null), null);
  assert.equal(sanitizeAndroidChannels([]), null);
  assert.equal(sanitizeAndroidChannels({}), null);
  assert.deepEqual(
    sanitizeAndroidChannels({
      subtle: "tier_subtle_silent_none_0_none_0_0",
      standard: " tier_standard_notification_custom_a1b2c3d4_once_0_0 ",
      urgent: "invalid channel with spaces",
      critical: "",
      extra: "tier_extra_ignored"
    }),
    {
      subtle: "tier_subtle_silent_none_0_none_0_0",
      standard: "tier_standard_notification_custom_a1b2c3d4_once_0_0"
    }
  );
});

test("sendFcmTieredDeviceNotification prefers device.androidChannels[tierKey] and falls back to 7-field buildAndroidChannelId", async (t) => {
  const sa = await getTestServiceAccount();
  const sent = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("oauth2.googleapis.com")) {
      return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 });
    }
    sent.push(JSON.parse(init.body).message);
    return new Response(JSON.stringify({ name: "projects/channel-sync-test/messages/1" }), { status: 200 });
  };
  t.after(() => {
    globalThis.fetch = origFetch;
  });

  // 1. Device with reported androidChannels (e.g., custom sound URI hash)
  const customUrgentChannel = "tier_urgent_notification_custom_deadbeef_once_1_1";
  await sendFcmTieredDeviceNotification(
    sa,
    {
      token: "android-tok-custom-1234567890",
      platform: "android",
      androidChannels: {
        subtle: "tier_subtle_silent_none_0_none_0_0",
        standard: "tier_standard_notification_double_ping_0_once_0_0",
        urgent: customUrgentChannel,
        critical: "tier_critical_alarm_eas_attention_0_constant_1_1"
      }
    },
    { title: "Severe Thunderstorm Warning", body: "Take shelter" },
    { alertId: "a1", event: "Severe Thunderstorm Warning", source: "nws" },
    { tierKey: "urgent", tierConfig: DEFAULT_MOBILE_ALERT_PROFILE.tiers.urgent }
  );
  assert.equal(sent[0].android.notification.channel_id, customUrgentChannel);
  assert.ok(sent[0].notification, "Android Notification mode keeps hybrid notification + data payload");

  // 2. Older 2.131.0 device without androidChannels falls back to 7-field buildAndroidChannelId
  await sendFcmTieredDeviceNotification(
    sa,
    { token: "android-tok-legacy-1234567890", platform: "android" },
    { title: "Winter Weather Advisory", body: "Snow expected" },
    { alertId: "a2", event: "Winter Weather Advisory", source: "nws" },
    { tierKey: "standard", tierConfig: DEFAULT_MOBILE_ALERT_PROFILE.tiers.standard }
  );
  assert.equal(sent[1].android.notification.channel_id, "tier_standard_notification_double_ping_0_once_0_0");

  // 3. Android Alarm mode stays high-priority data-only
  await sendFcmTieredDeviceNotification(
    sa,
    {
      token: "android-tok-alarm-1234567890",
      platform: "android",
      androidChannels: { critical: "tier_critical_alarm_eas_attention_0_constant_1_1" }
    },
    { title: "Tornado Warning", body: "Seek shelter immediately" },
    { alertId: "a3", event: "Tornado Warning", source: "nws" },
    { tierKey: "critical", tierConfig: DEFAULT_MOBILE_ALERT_PROFILE.tiers.critical }
  );
  assert.equal(sent[2].notification, undefined);
  assert.equal(sent[2].android.priority, "HIGH");
});

test("POST /api/devices/register stores androidChannels and preserves previous.androidChannels when omitted", async () => {
  const kv = new Map();
  const user = {
    uid: "u-chan",
    email: "chan@example.com",
    role: "user",
    status: "approved",
    prefs: { channels: { push: { enabled: true } } }
  };
  kv.set("USERS_REGISTRY", JSON.stringify({ "u-chan": user }));
  kv.set("USER:u-chan", JSON.stringify(user));
  kv.set("SYSTEM_CONFIG", JSON.stringify({ channels: { push: { enabled: true } } }));

  const env = {
    APP_URL: "https://test.local",
    ALLOW_TEST_TOKENS: "true",
    HAZARD_KV: {
      async get(key, type) {
        const val = kv.get(key);
        return val === undefined ? null : type === "json" ? JSON.parse(val) : val;
      },
      async put(key, val) {
        kv.set(key, String(val));
      },
      async delete(key) {
        kv.delete(key);
      },
      async list({ prefix = "" } = {}) {
        return { keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) };
      }
    }
  };

  const register = async (body) => {
    const res = await worker.fetch(
      new Request("https://test.local/api/devices/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer test:u-chan:chan@example.com"
        },
        body: JSON.stringify(body)
      }),
      env
    );
    assert.equal(res.status, 200);
    return res.json();
  };

  const token = "fcm-device-token-android-1234567890";
  const initialChannels = {
    subtle: "tier_subtle_silent_none_0_none_0_0",
    standard: "tier_standard_notification_custom_1234abcd_once_0_0",
    urgent: "tier_urgent_notification_urgent_triad_0_once_1_1",
    critical: "tier_critical_alarm_eas_attention_0_constant_1_1"
  };

  // New client registers with androidChannels
  const first = await register({
    token,
    platform: "android",
    deviceName: "Pixel 9",
    androidChannels: initialChannels
  });
  assert.deepEqual(first.device.androidChannels, initialChannels);

  // Older client (e.g., 2.131.0) re-registers without androidChannels: previous map is preserved
  const second = await register({
    token,
    platform: "android",
    deviceName: "Pixel 9"
  });
  assert.deepEqual(second.device.androidChannels, initialChannels);

  // New client updates androidChannels after rotating a channel
  const rotatedChannels = {
    ...initialChannels,
    standard: "tier_standard_notification_custom_5678ef90_once_0_1"
  };
  const third = await register({
    token,
    platform: "android",
    deviceName: "Pixel 9",
    androidChannels: rotatedChannels
  });
  assert.deepEqual(third.device.androidChannels, rotatedChannels);
});

test("testUserContactMethod push resolves user's actual standard tier config instead of legacy nws_standard", async (t) => {
  const sa = await getTestServiceAccount();
  const sent = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("oauth2.googleapis.com")) {
      return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 });
    }
    sent.push(JSON.parse(init.body).message);
    return new Response(JSON.stringify({ name: "projects/channel-sync-test/messages/test-1" }), { status: 200 });
  };
  t.after(() => {
    globalThis.fetch = origFetch;
  });

  const userAlerts = {
    mobileAlertProfile: {
      ...DEFAULT_MOBILE_ALERT_PROFILE,
      tiers: {
        ...DEFAULT_MOBILE_ALERT_PROFILE.tiers,
        standard: {
          ...DEFAULT_MOBILE_ALERT_PROFILE.tiers.standard,
          soundType: "system",
          vibrate: "constant",
          bypassDnd: true
        }
      }
    }
  };

  const res = await testUserContactMethod("push", {
    env: { FIREBASE_SERVICE_ACCOUNT: JSON.stringify(sa) },
    contacts: {
      devices: [
        { token: "tok-no-map-1234567890", platform: "android", enabled: true },
        {
          token: "tok-with-map-1234567890",
          platform: "android",
          enabled: true,
          androidChannels: {
            standard: "tier_standard_notification_custom_cafebabe_constant_0_1"
          }
        }
      ]
    },
    userAlerts
  });

  assert.equal(res.httpStatus, 200);
  assert.equal(sent.length, 2);
  assert.equal(sent[0].android.notification.channel_id, "tier_standard_notification_system_0_constant_0_1");
  assert.equal(sent[1].android.notification.channel_id, "tier_standard_notification_custom_cafebabe_constant_0_1");
});
