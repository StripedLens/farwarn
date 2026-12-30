// server/src/admin-notices.js
// Sends messages about FarWarn itself to its administrators, through whichever ways of being reached each one uses.

import { parseConcurrencyLimit, runWithConcurrency } from "./concurrency.js";
import { buildFourSliceScopeConfig, isAdminUser } from "./config.js";
import { classifyDispatchOutcomes, dispatchMultiChannel } from "./dispatch/dispatcher.js";
import { parseFirebaseServiceAccount } from "./dispatch/fcm.js";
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
      if (devices.some((d) => d?.token && d.enabled !== false)) return true;
    }
  }
  return false;
}

/** Everyone who should hear about a problem. Without approved users, or a reachable administrator, it's the system contact. */
async function findAdministrators(env, storage) {
  const [runtime, registry] = await Promise.all([loadRuntimeSystemConfig(storage, env), getUsersRegistry(storage)]);
  const { systemConfig, systemFeeds, systemDispatchers, adaptedChannels } = runtime;
  const shared = { systemConfig, systemFeeds, systemDispatchers, adaptedChannels };

  const approved = Object.values(registry).filter((u) => u?.status === "approved");
  const limit = parseConcurrencyLimit(env.DISPATCH_USER_CONCURRENCY, 8);
  const results = await runWithConcurrency(approved, limit, async (entry) => {
    const user = await hydrateUserFromStorage(storage, entry);
    if (!isAdminUser(user)) return null;
    const [userAlerts, userContacts] = await Promise.all([
      getUserAlerts(storage, user.uid, user.prefs || systemConfig),
      getUserContacts(storage, user.uid, user, env, systemConfig)
    ]);
    return {
      scopeUid: user.uid,
      scopeConfig: buildFourSliceScopeConfig({ ...shared, userAlerts, userContacts, user, isSingleTenant: false })
    };
  });
  const reachable = results
    .map((r) => (r.status === "fulfilled" ? r.value : null))
    .filter((target) => target && canBeReached(target.scopeConfig, env));
  if (reachable.length > 0) return reachable;

  const [userAlerts, userContacts] = await Promise.all([
    getUserAlerts(storage, "system_admin", systemConfig),
    getUserContacts(storage, "system_admin", null, env, systemConfig)
  ]);
  return [
    {
      scopeUid: "system_admin",
      scopeConfig: buildFourSliceScopeConfig({ ...shared, userAlerts, userContacts, isSingleTenant: true })
    }
  ];
}

/**
 * Sends notices to every administrator and adds them to the sending history.
 *
 * @param {Array<{ event: string, title: string, summaryText: string, headline: string }>} notices
 * @param {(uid: string, outcomes: object[]) => void} [onOutcomes] - Told how each administrator's messages went.
 * @returns {Promise<boolean[]>} For each notice, false when it reached nobody and should be tried again.
 */
export async function sendAdminNotices(env, storage, notices, onOutcomes = () => {}) {
  const targets = await findAdministrators(env, storage);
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
    const settled = await runWithConcurrency(targets, limit, (target) =>
      dispatchMultiChannel(env, target.scopeConfig, payload, {
        collector: history,
        dispatchType: "system",
        isEnterpriseWide: true,
        scopeUid: target.scopeUid
      })
    );
    const outcomes = [];
    let hadError = false;
    settled.forEach((r, i) => {
      if (r.status === "fulfilled") {
        outcomes.push(...r.value);
        onOutcomes(targets[i].scopeUid, r.value);
      } else {
        hadError = true;
        console.error("[HEALTH] Notice failed:", r.reason?.message || r.reason);
      }
    });
    const { isTotalFailure, succeededCount } = classifyDispatchOutcomes(outcomes);
    delivered.push(!isTotalFailure && !(hadError && succeededCount === 0));
  }
  if (history.length > 0) await appendNotificationHistory(storage, history);
  return delivered;
}
