// server/src/dispatch/held-alerts.js
// Which phones have stopped receiving, and the alerts waiting for one to come back. Held alerts that are still active
// go out normally once a phone works, because they were never recorded as sent. Those that ended meanwhile are listed
// in one quiet catch-up message.

import { isAlertDisabledByConfig } from "../config.js";
import { formatAbbreviatedTimeWindow } from "../engine/time.js";

const HOUR = 3_600_000;
/** A refused phone is tried again this often, in case the refusal was wrong. */
const TRY_AGAIN_MS = 24 * HOUR;
/** The same as the sending history. */
const KEEP_MS = 7 * 24 * HOUR;
const MAX_HELD = 200;
const MAX_NAMED = 5;
const MAX_BODY = 300;
const SEVERITIES = ["Extreme", "Severe", "Moderate", "Minor"];

export const WAITING_REASON = "Waiting for a phone";

/** Identifies a phone without keeping its token. */
export async function phoneMark(token) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(token)));
  return Array.from(new Uint8Array(hash).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * @param {object} [saved] - What was kept from the last check.
 * @returns {{ refused: Record<string, number>, held: Record<string, object>, hadPhone: boolean }}
 */
export function phoneState(saved) {
  return {
    refused: { ...saved?.refused },
    held: { ...saved?.held },
    hadPhone: Boolean(saved?.hadPhone)
  };
}

/** Whether Google refused this phone and it hasn't registered again since. */
function refusedAt(refused, mark, device) {
  const at = refused?.[mark] || 0;
  return at && (Date.parse(device?.updatedAt || "") || 0) <= at ? at : 0;
}

/** Adds `notReceiving: true` to phones that were refused. */
export async function markRefused(devices, refused) {
  return Promise.all(
    (devices || []).map(async (device) =>
      device?.token && refusedAt(refused, await phoneMark(device.token), device)
        ? { ...device, notReceiving: true }
        : device
    )
  );
}

/** The phones to use now: refused ones are marked, except once a day, when they are tried again. */
export async function choosePhones(state, devices, now) {
  const marks = new Map();
  const chosen = [];
  for (const device of (devices || []).filter((d) => d?.token)) {
    const mark = await phoneMark(device.token);
    marks.set(device.token, mark);
    const at = refusedAt(state.refused, mark, device);
    chosen.push(at && now - at < TRY_AGAIN_MS ? { ...device, notReceiving: true } : device);
  }
  if (chosen.length > 0 && !state.hadPhone) {
    // Someone's first phone has nothing to catch up on. Alerts that are still active go out anyway.
    state.held = {};
    state.hadPhone = true;
  }
  const known = new Set(marks.values());
  for (const mark of Object.keys(state.refused)) if (!known.has(mark)) delete state.refused[mark];
  return { devices: chosen, marks };
}

/** Remembers which phones Google refused, and which work again. */
export function noteRefusals(state, outcomes, marks, now) {
  for (const result of (outcomes || []).flatMap((o) => (o?.channel === "fcm" && o.results) || [])) {
    const mark = marks.get(result.token);
    if (!mark) continue;
    if (result.success) delete state.refused[mark];
    else if (result.unregistered) state.refused[mark] = now;
  }
}

/** True when nothing got through and the person has no phone that could have received it. */
export function hasNoPhone(outcomes) {
  const pushes = (outcomes || []).filter((o) => o?.channel === "fcm");
  if (pushes.length === 0 || (outcomes || []).some((o) => o?.success)) return false;
  return pushes.every((o) => o.waiting || (o.results?.length > 0 && o.results.every((r) => r.unregistered)));
}

/** Holds alerts that couldn't be sent, and returns the ones that weren't held already. */
export function holdAlerts(state, items, facilityMap, now) {
  const added = [];
  for (const { alert, affectedFacilityIds = [], dispatchType } of items) {
    if (!alert?.id) continue;
    const ended = dispatchType === "all-clear";
    const before = state.held[alert.id];
    if (!before) added.push(alert.id);
    state.held[alert.id] = {
      event: alert.event || "Alert",
      severity: alert.severity || "",
      start: alert.effective || alert.onset || alert.sent || new Date(now).toISOString(),
      facilityIds: affectedFacilityIds.slice(0, 50),
      places: affectedFacilityIds
        .map((id) => facilityMap.get(id)?.name || "")
        .filter(Boolean)
        .slice(0, 2),
      placeCount: affectedFacilityIds.length,
      heldAt: before?.heldAt || now,
      endedAt: ended ? now : before?.endedAt || null
    };
  }
  const ids = Object.keys(state.held);
  if (ids.length > MAX_HELD) {
    ids.sort((a, b) => state.held[b].heldAt - state.held[a].heldAt);
    for (const id of ids.slice(MAX_HELD)) delete state.held[id];
  }
  return added;
}

/** Forgets held alerts that have now been sent. */
export function releaseAlerts(state, items) {
  for (const { alert } of items) delete state.held[alert?.id];
}

/** Notes which held alerts have ended, and drops those that no longer matter to this person. */
export function settleHeld(state, activeAlerts, scopeConfig, facilityMap, now) {
  const active = new Map(activeAlerts.map((alert) => [alert.id, alert]));
  for (const [id, held] of Object.entries(state.held)) {
    const alert = active.get(id);
    const removedPlaces = held.facilityIds.length > 0 && !held.facilityIds.some((fid) => facilityMap.has(fid));
    if (
      removedPlaces ||
      now - (held.endedAt || held.heldAt) > KEEP_MS ||
      (alert && isAlertDisabledByConfig(alert, scopeConfig))
    ) {
      delete state.held[id];
      continue;
    }
    if (alert) {
      held.endedAt = null;
      continue;
    }
    if (held.endedAt) continue;
    // A new bulletin for the same hazard and place continues the old one
    const continued = activeAlerts.some(
      (a) => a.event === held.event && (a.affectedFacilityIds || []).some((fid) => held.facilityIds.includes(fid))
    );
    if (continued) delete state.held[id];
    else held.endedAt = now;
  }
}

const endedOnes = (state) => Object.entries(state.held).filter(([, h]) => h.endedAt);

/** The catch-up message, or null when nothing was missed. */
export function catchUpMessage(state, timeZone) {
  const ended = endedOnes(state);
  if (ended.length === 0) return null;
  const rank = ({ severity }) => (SEVERITIES.indexOf(severity) + SEVERITIES.length + 1) % (SEVERITIES.length + 1);
  const list = ended.map(([, held]) => held).sort((a, b) => rank(a) - rank(b) || b.endedAt - a.endedAt);
  const describe = (held) => {
    const more = held.placeCount - held.places.length;
    const where = held.places.join(", ") + (held.places.length > 0 && more > 0 ? ` +${more} more` : "");
    const when = formatAbbreviatedTimeWindow({ effective: held.start, expires: held.endedAt }, timeZone);
    return `${held.event} (${[where, when].filter(Boolean).join(", ")})`;
  };
  let named = Math.min(MAX_NAMED, list.length);
  const write = () => {
    const rest = list.length - named;
    return list.slice(0, named).map(describe).join("; ") + (rest > 0 ? `; and ${rest} more` : "");
  };
  let body = write();
  while (body.length > MAX_BODY && named > 1) {
    named--;
    body = write();
  }
  return {
    title: `${list.length === 1 ? "1 alert" : `${list.length} alerts`} ended while your phone was disconnected`,
    body: body.slice(0, MAX_BODY),
    count: list.length,
    facilityIds: Array.from(new Set(list.flatMap((h) => h.facilityIds)))
  };
}

export function clearCaughtUp(state) {
  for (const [id] of endedOnes(state)) delete state.held[id];
}

/** What the website shows: refused phones, and how many alerts are waiting. */
export function phoneSummary(state) {
  return { refused: state.refused, waiting: Object.keys(state.held).length };
}
