// server/src/dispatch/telegram.js
// Ponytail: Direct fetch to Telegram Bot API.

import { createHttpError, FETCH_TIMEOUTS, fetchWithRetry } from "../http.js";

export async function sendTelegramMessage(botToken, chatId, text) {
  if (!botToken || !chatId) {
    return { channel: "telegram", skipped: true, reason: "missing_credentials" };
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const res = await fetchWithRetry(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        disable_web_page_preview: false
      })
    },
    FETCH_TIMEOUTS.dispatch
  );

  if (!res.ok) {
    const err = await res.text();
    throw createHttpError(`Telegram API HTTP ${res.status}: ${err}`, res.status);
  }

  return { channel: "telegram", success: true, response: await res.json() };
}
