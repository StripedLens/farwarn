// server/src/dispatch/signal.js
// Ponytail: Signal REST gateway dispatcher.

import { createHttpError, FETCH_TIMEOUTS, fetchPinnedWithRetry } from "../http.js";
import { validateOutboundUrlPinned } from "../security/outbound.js";

export async function sendSignalMessage(apiUrl, senderNumber, recipientNumber, apiToken, text) {
  const normalizeE164 = (num) => {
    const digits = String(num).replace(/\D/g, "");
    return digits ? `+${digits}` : "";
  };

  const cleanSender = normalizeE164(senderNumber);
  const cleanRecipient = normalizeE164(recipientNumber);

  if (!apiUrl || !cleanSender || !cleanRecipient) {
    return { channel: "signal", skipped: true, reason: "missing_credentials" };
  }

  const { href: safeApiUrl, lookup: pinnedLookup } = await validateOutboundUrlPinned(apiUrl, {
    label: "Signal API URL"
  });
  const cleanBase = safeApiUrl.replace(/\/+$/, "");
  const url = `${cleanBase}/v2/send`;
  const headers = { "Content-Type": "application/json" };
  if (apiToken) headers.Authorization = `Bearer ${apiToken}`;

  const res = await fetchPinnedWithRetry(
    url,
    {
      method: "POST",
      headers,
      redirect: "error",
      lookup: pinnedLookup,
      body: JSON.stringify({
        message: text,
        number: cleanSender,
        recipients: [cleanRecipient]
      })
    },
    FETCH_TIMEOUTS.dispatch
  );

  if (!res.ok) {
    const err = await res.text();
    throw createHttpError(`Signal API HTTP ${res.status}: ${err}`, res.status);
  }

  return { channel: "signal", success: true, response: await res.json() };
}
