// server/src/dispatch/whatsapp.js
// Ponytail: Direct fetch to Meta Graph WhatsApp Cloud API.

import { createHttpError, FETCH_TIMEOUTS, fetchWithRetry } from "../http.js";

export async function sendWhatsAppMessage(token, phoneNumberId, recipientPhone, text) {
  if (!token || !phoneNumberId || !recipientPhone) {
    return { channel: "whatsapp", skipped: true, reason: "missing_credentials" };
  }

  const cleanPhone = String(recipientPhone).replace(/\D/g, "");
  if (!cleanPhone) {
    return { channel: "whatsapp", skipped: true, reason: "invalid_phone_number" };
  }

  const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
  const res = await fetchWithRetry(
    url,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: cleanPhone,
        type: "text",
        text: { preview_url: true, body: text }
      })
    },
    FETCH_TIMEOUTS.dispatch
  );

  if (!res.ok) {
    const err = await res.text();
    throw createHttpError(`WhatsApp API HTTP ${res.status}: ${err}`, res.status);
  }

  return { channel: "whatsapp", success: true, response: await res.json() };
}
