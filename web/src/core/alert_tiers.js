// web/src/core/alert_tiers.js
// Single source of truth mapping CAP/NWS severities (extreme, severe, moderate, minor)
// to operational alert tiers (Critical, Urgent, Standard, Notice) across the web console.

export const ALERT_TIER_ORDER = Object.freeze(["critical", "urgent", "standard", "subtle"]);

export const ALERT_TIERS = Object.freeze({
  critical: Object.freeze({
    key: "critical",
    capSeverity: "extreme",
    label: "Critical",
    badge: "CRITICAL",
    cls: "extreme",
    color: "var(--accent-red)",
    settingsCls: "s4-lvl-critical",
    historyCls: "history-severity-extreme"
  }),
  urgent: Object.freeze({
    key: "urgent",
    capSeverity: "severe",
    label: "Urgent",
    badge: "URGENT",
    cls: "severe",
    color: "var(--urgency-high)",
    settingsCls: "s4-lvl-urgent",
    historyCls: "history-severity-severe"
  }),
  standard: Object.freeze({
    key: "standard",
    capSeverity: "moderate",
    label: "Standard",
    badge: "STANDARD",
    cls: "moderate",
    color: "var(--accent-yellow)",
    settingsCls: "s4-lvl-standard",
    historyCls: "history-severity-moderate"
  }),
  subtle: Object.freeze({
    key: "subtle",
    capSeverity: "minor",
    label: "Notice",
    badge: "NOTICE",
    cls: "minor",
    color: "var(--urgency-subtle)",
    settingsCls: "s4-lvl-subtle",
    historyCls: "history-severity-minor"
  })
});

const SEVERITY_TO_TIER_KEY = Object.freeze({
  extreme: "critical",
  critical: "critical",
  severe: "urgent",
  urgent: "urgent",
  moderate: "standard",
  standard: "standard",
  minor: "subtle",
  subtle: "subtle",
  notice: "subtle"
});

/**
 * Resolves a CAP severity or operational tier string to its shared ALERT_TIERS definition.
 * Returns null if the input is empty or unrecognized.
 */
export function resolveAlertTier(severity) {
  const norm = String(severity ?? "")
    .trim()
    .toLowerCase();
  if (!norm) return null;
  const tierKey = SEVERITY_TO_TIER_KEY[norm];
  return tierKey ? ALERT_TIERS[tierKey] : null;
}

/**
 * Returns the operational tier badge and CSS class for alert cards and the detail modal.
 * Preserves legacy default behavior: missing severity defaults to "moderate" (STANDARD),
 * while unknown non-empty severity falls back to NOTICE ("minor").
 */
export function getAlertTierInfo(severity) {
  const resolved = resolveAlertTier(severity || "moderate") || ALERT_TIERS.subtle;
  return {
    tier: resolved.badge,
    cls: resolved.cls,
    label: resolved.label,
    key: resolved.key
  };
}
