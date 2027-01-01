// web/src/radar/flight-usage.js
// Plain wording for the flight source, its refresh rate and how long its free requests last.

export const FLIGHT_SOURCE_NAMES = Object.freeze({ adsblol: "adsb.lol", flyitaly: "FlyItalyADSB" });
export const FLYITALY_MONTHLY_REQUESTS = 300_000;

/** Hours one viewer can watch flights with this many requests. */
export function viewingHours(requests, refreshSeconds) {
  return (Math.max(0, requests) * refreshSeconds) / 3600;
}

const hoursText = (hours) => (hours >= 10 ? Math.round(hours).toLocaleString("en-US") : hours.toFixed(1));

/** "12,000 of 300,000 requests used this month. About 1,200 viewing hours left at 15 seconds." */
export function flightUsageText(usage, refreshSeconds) {
  if (!usage) return "";
  const when = usage.period === "month" ? "this month" : "today";
  const n = (v) => Number(v).toLocaleString("en-US");
  const left = hoursText(viewingHours(usage.remaining, refreshSeconds));
  return `${n(usage.used)} of ${n(usage.limit)} requests used ${when}. About ${left} viewing hours left at ${refreshSeconds} seconds.`;
}

/** How long FlyItalyADSB's free month lasts at a refresh rate, before anything is used. */
export function monthlyEstimateText(refreshSeconds) {
  return `${refreshSeconds} seconds: about ${hoursText(viewingHours(FLYITALY_MONTHLY_REQUESTS, refreshSeconds))} viewing hours a month`;
}
