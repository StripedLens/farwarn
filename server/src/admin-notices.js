// server/src/admin-notices.js
// Sends messages about FarWarn itself to its administrators, through whichever ways of being reached each one uses.

import { parseConcurrencyLimit, runWithConcurrency } from "./concurrency.js";
import { buildFourSliceScopeConfig, getAvailableTransports, isAdminUser } from "./config.js";
import { classifyDispatchOutcomes, dispatchMultiChannel } from "./dispatch/dispatcher.js";
import { parseFirebaseServiceAccount } from "./dispatch/fcm.js";
import { markRefused } from "./dispatch/held-alerts.js";
import { appendNotificationHistory } from "./dispatch/history.js";
import { getUserAlerts, getUserContacts, loadRuntimeSystemConfig } from "./settings-store.js";
import { getUsersRegistry, hydrateUserFromStorage } from "./users.js";

function canBeReached(scopeConfig, env) {
  const ch = scopeConfig?.channels || {};
  if (
    (ch.telegram?.enabled === true && env.TELEGRAM_BOT_TOKEN) ||
    (ch.telegram?.botToken && ch.telegram?.chatId) ||
    (ch.telegram?.allowEnvRecipientFallback !== false &&
      ch.telegram?.allowEnvRecipientsFallback !== false &&
      env.TELEGRAM_CHAT_ID)
  ) {
    return true;
  }
  if (
    (ch.email?.enabled === true && ch.email?.recipients) ||
    (ch.email?.allowEnvRecipientsFallback !== false && env.EMAIL_RECIPIENTS)
  ) {
    return true;
  }
  if (
    (ch.whatsapp?.enabled === true && env.WHATSAPP_TOKEN) ||
    env.WHATSAPP_SYSTEM_USER_TOKEN ||
    ch.whatsapp?.systemUserToken ||
    (ch.whatsapp?.accessToken && env.WHATSAPP_PHONE_NUMBER_ID) ||
    (ch.whatsapp?.phoneNumberId && ch.whatsapp?.recipientPhone)
  ) {
    return true;
  }
  if (
    (ch.signal?.enabled === true && env.SIGNAL_API_URL) ||
    (ch.signal?.apiUrl && env.SIGNAL_NUMBER) ||
    (ch.signal?.senderNumber && ch.signal?.recipientNumber) ||
    (ch.signal?.allowEnvRecipientFallback !== false &&
      ch.signal?.allowEnvRecipientsFallback !== false &&
      env.SIGNAL_RECIPIENT)
  ) {
    return true;
  }
  if (ch.push?.enabled !== false) {
    const serviceAccount = parseFirebaseServiceAccount(ch.push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT);
    if (serviceAccount) {
      const devices = Array.isArray(ch.push?.devices) ? ch.push.devices : [];
      if (devices.some((d) => d?.token && d.enabled !== false && !d.notReceiving)) return true;
    }
  }
  return false;
}

/** Marks the phones that stopped receiving, so they aren't counted or used. */
async function withoutRefused(scopeConfig, saved) {
  const push = scopeConfig.channels?.push;
  if (!push?.devices?.length || !saved?.refused) return scopeConfig;
  const devices = await markRefused(push.devices, saved.refused);
  return { ...scopeConfig, channels: { ...scopeConfig.channels, push: { ...push, devices } } };
}

/** Everyone who is approved, or only administrators, with the settings used to send to them. */
async function findPeople(env, storage, { onlyAdministrators = false, phones = null } = {}) {
  const [runtime, registry] = await Promise.all([loadRuntimeSystemConfig(storage, env), getUsersRegistry(storage)]);
  const { systemConfig, systemFeeds, systemDispatchers, adaptedChannels } = runtime;
  const shared = { systemConfig, systemFeeds, systemDispatchers, adaptedChannels };

  const approved = Object.values(registry).filter((u) => u?.status === "approved");
  const limit = parseConcurrencyLimit(env.DISPATCH_USER_CONCURRENCY, 8);
  const results = await runWithConcurrency(approved, limit, async (entry) => {
    const user = await hydrateUserFromStorage(storage, entry);
    if (onlyAdministrators && !isAdminUser(user)) return null;
    const [userAlerts, userContacts] = await Promise.all([
      getUserAlerts(storage, user.uid, user.prefs || systemConfig),
      getUserContacts(storage, user.uid, user, env, systemConfig)
    ]);
    const scopeConfig = buildFourSliceScopeConfig({ ...shared, userAlerts, userContacts, user, isSingleTenant: false });
    return { user, scopeUid: user.uid, scopeConfig: await withoutRefused(scopeConfig, phones?.[user.uid]) };
  });
  const systemContact = async () => {
    const [userAlerts, userContacts] = await Promise.all([
      getUserAlerts(storage, "system_admin", systemConfig),
      getUserContacts(storage, "system_admin", null, env, systemConfig)
    ]);
    const scopeConfig = buildFourSliceScopeConfig({ ...shared, userAlerts, userContacts, isSingleTenant: true });
    return { scopeUid: "system_admin", scopeConfig: await withoutRefused(scopeConfig, phones?.system_admin) };
  };
  return { shared, registry, results, systemContact };
}

/** Everyone who should hear about a problem. Without approved users, or a reachable administrator, it's the system contact. */
async function findAdministrators(env, storage, phones) {
  const { results, systemContact } = await findPeople(env, storage, { onlyAdministrators: true, phones });
  const reachable = results
    .map((r) => (r.status === "fulfilled" ? r.value : null))
    .filter((target) => target && canBeReached(target.scopeConfig, env));
  return reachable.length > 0 ? reachable : [await systemContact()];
}

/** The ways one person really gets alerts, counting only those they turned on and FarWarn is set up to use. */
function waysToReach(scopeConfig, ready) {
  const ch = scopeConfig?.channels || {};
  const devices = ch.push?.enabled !== false && Array.isArray(ch.push?.devices) ? ch.push.devices : [];
  const on = devices.filter((d) => d?.token && d.enabled !== false);
  const working = on.filter((d) => !d.notReceiving).length;
  const ways = [
    ["phone", ready.push && working > 0],
    ["email", ready.email && ch.email?.enabled === true && ch.email.recipients],
    ["telegram", ready.telegram && ch.telegram?.enabled === true && ch.telegram.chatId],
    ["whatsapp", ready.whatsapp && ch.whatsapp?.enabled === true && ch.whatsapp.recipientPhone],
    ["signal", ready.signal && ch.signal?.enabled === true && ch.signal.recipientNumber]
  ];
  return {
    phones: on.length,
    phonesOff: on.length - working,
    ways: ways.filter(([, works]) => works).map(([way]) => way)
  };
}

/** Who gets alerts and how, for the Health page. Holds no addresses, phone numbers or phone tokens. */
export async function listReach(env, storage, phones = null) {
  const { shared, registry, results, systemContact } = await findPeople(env, storage, { phones });
  const ready = getAvailableTransports({ ...shared.systemConfig, channels: shared.adaptedChannels }, env);
  const key = shared.adaptedChannels?.push?.serviceAccount || env.FIREBASE_SERVICE_ACCOUNT;
  ready.push = Boolean(parseFirebaseServiceAccount(key));
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
  const targets = results.length > 0 ? results.map((r) => r.value) : [await systemContact()];
  return {
    pushReady: ready.push,
    names: Object.fromEntries(Object.values(registry).map((u) => [u.uid, u.name || u.email || "Unnamed person"])),
    people: targets.map(({ user, scopeUid, scopeConfig }) => ({
      uid: scopeUid,
      name: user ? user.name || user.email || "Unnamed person" : "FarWarn administrator",
      role: !user || isAdminUser(user) ? "admin" : "user",
      waiting: phones?.[scopeUid]?.waiting || 0,
      ...waysToReach(scopeConfig, ready)
    }))
  };
}

/**
 * Sends notices to every administrator and adds them to the sending history.
 *
 * @param {Array<{ event: string, title: string, summaryText: string, headline: string }>} notices
 * @param {(uid: string, outcomes: object[], phones: object[]) => void|Promise<void>} [onOutcomes] - Told how each administrator's
 *   messages went, and which phones they have.
 * @param {object} [phones] - What is known about each person's phones (see held-alerts.js).
 * @returns {Promise<boolean[]>} For each notice, false when it reached nobody and should be tried again.
 */
export async function sendAdminNotices(env, storage, notices, onOutcomes = () => {}, phones = null) {
  const targets = await findAdministrators(env, storage, phones);
  const history = [];
  const limit = parseConcurrencyLimit(env.DISPATCH_USER_CONCURRENCY, 4);
  const delivered = [];
  for (const notice of notices) {
    const payload = {
      title: notice.title,
      summaryText: notice.summaryText,
      deepLinkUrl: env.APP_URL || env.ORIGIN || "",
      dataTokens: {
        alertId: `farwarn-notice-${Date.now()}`,
        event: notice.event,
        headline: notice.headline,
        severity: "Moderate",
        source: "system"
      }
    };
    const entries = [];
    const settled = await runWithConcurrency(targets, limit, (target) =>
      dispatchMultiChannel(env, target.scopeConfig, payload, {
        collector: entries,
        dispatchType: "system",
        isEnterpriseWide: true,
        scopeUid: target.scopeUid
      })
    );
    const outcomes = [];
    let hadError = false;
    for (const [i, r] of settled.entries()) {
      if (r.status === "fulfilled") {
        outcomes.push(...r.value);
        await onOutcomes(targets[i].scopeUid, r.value, targets[i].scopeConfig.channels?.push?.devices);
      } else {
        hadError = true;
        console.error("[HEALTH] Notice failed:", r.reason?.message || r.reason);
      }
    }
    const { state, isTotalFailure, succeededCount } = classifyDispatchOutcomes(outcomes);
    delivered.push(!isTotalFailure && state !== "waiting" && !(hadError && succeededCount === 0));
    // One that waits for a phone is tried at every check, so it isn't history yet
    if (state !== "waiting") history.push(...entries);
  }
  if (history.length > 0) await appendNotificationHistory(storage, history);
  return delivered;
}
