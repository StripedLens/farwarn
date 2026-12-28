// web/src/core/tropical_format.js
// Pure leaf formatting helpers for NHC tropical disturbances (zero internal imports)

export function getTropicalPctColor(pct) {
  return pct > 60 ? "#f87171" : pct >= 40 ? "#fb923c" : "#fde047";
}

export function getTropicalPctTier(pct) {
  return pct > 60 ? "high" : pct >= 40 ? "med" : "low";
}

export function parseTropicalDisturbanceProbabilities(disturbance = {}) {
  const d = disturbance || {};
  const p48 = d.genesisPercent48h ?? (d.prob48h ? parseInt(String(d.prob48h), 10) : null);
  const p7d = d.genesisPercent7d ?? (d.prob7d ? parseInt(String(d.prob7d), 10) : (d.genesisPercent ?? 10));
  const hasDual = p48 !== null && !Number.isNaN(Number(p48));
  const maxPct = Math.max(hasDual ? p48 : 0, p7d ?? 0);

  const severityTier = maxPct > 60 ? "high" : maxPct >= 40 ? "med" : "low";
  const fillColor = maxPct > 60 ? "#ef4444" : maxPct >= 40 ? "#f97316" : "#eab308";
  const strokeColor = maxPct > 60 ? "#dc2626" : maxPct >= 40 ? "#ea580c" : "#ca8a04";
  const pctColor = getTropicalPctColor(maxPct);
  const badgeClass = maxPct > 60 ? "extreme" : maxPct >= 40 ? "severe" : "moderate";
  const badgeText = hasDual ? `${p48}% 48H &bull; ${p7d}% 7D` : `${p7d}% 7-DAY`;

  return {
    p48,
    p7d,
    hasDual,
    maxPct,
    severityTier,
    fillColor,
    strokeColor,
    pctColor,
    badgeClass,
    badgeText
  };
}

export function truncateTropicalSummary(
  summary,
  fallback = "NOAA NHC Formation Area",
  maxLength = 120,
  minWordBoundary = 75
) {
  const fullText = String(summary || fallback).trim();
  const isLong = fullText.length > maxLength;
  let shortText = fullText;
  if (isLong) {
    const cut = fullText.slice(0, maxLength);
    const lastSpace = cut.lastIndexOf(" ");
    shortText = (lastSpace > minWordBoundary ? cut.slice(0, lastSpace) : cut).replace(/[.,;:\s]+$/, "") + "…";
  }
  return { fullText, shortText, isLong };
}

export function sanitizeTropicalDomKey(rawKey, prefix = "") {
  return `${prefix}${String(rawKey ?? "").replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}
