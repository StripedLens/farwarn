// server/src/feeds/schedule.js
// When a source, or part of one, should be fetched again.

/** Checks run every 5 minutes, but not to the second. */
const LEEWAY_MS = 30_000;
const CHECK_MS = 5 * 60_000;

/** Minutes past the hour at which each 15-minute source starts, so they don't all land on the same check. */
export const START_MINUTES = Object.freeze({ nifc: 0, nhcOutlooks: 5, spc: 10, wpc: 10 });

/** Never waits longer than `everyMinutes`. With a start minute, it may go sooner once, to settle into its own turn. */
export function isDue(lastTime, everyMinutes, startMinute = null, now = Date.now()) {
  const since = now - Number(lastTime || 0);
  if (since >= everyMinutes * 60_000 - LEEWAY_MS) return true;
  if (startMinute === null || since < CHECK_MS - LEEWAY_MS) return false;
  const turn = (time) => Math.floor((time / 60_000 - startMinute) / everyMinutes);
  return turn(now) > turn(Number(lastTime));
}
