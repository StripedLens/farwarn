// web/tests/tropical_format.test.js
// Unit tests for the pure tropical disturbance formatting leaf module.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  getTropicalPctColor,
  parseTropicalDisturbanceProbabilities,
  truncateTropicalSummary,
  sanitizeTropicalDomKey
} from "../src/core/tropical_format.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("tropical_format.js is a pure leaf module with zero internal imports", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/core/tropical_format.js"), "utf8");
  assert.equal(/\bimport\s+/.test(source), false, "tropical_format.js must not import any other modules");
});

test("parseTropicalDisturbanceProbabilities parses dual numeric and string probabilities", () => {
  const numeric = parseTropicalDisturbanceProbabilities({
    genesisPercent48h: 30,
    genesisPercent7d: 70
  });
  assert.deepEqual(numeric, {
    p48: 30,
    p7d: 70,
    hasDual: true,
    maxPct: 70,
    severityTier: "high",
    fillColor: "#ef4444",
    strokeColor: "#dc2626",
    pctColor: "#f87171",
    badgeClass: "extreme",
    badgeText: "30% 48H &bull; 70% 7D"
  });

  const fromStrings = parseTropicalDisturbanceProbabilities({
    prob48h: "20%",
    prob7d: "50%"
  });
  assert.deepEqual(fromStrings, {
    p48: 20,
    p7d: 50,
    hasDual: true,
    maxPct: 50,
    severityTier: "med",
    fillColor: "#f97316",
    strokeColor: "#ea580c",
    pctColor: "#fb923c",
    badgeClass: "severe",
    badgeText: "20% 48H &bull; 50% 7D"
  });

  const zeroFortyEight = parseTropicalDisturbanceProbabilities({
    genesisPercent48h: 0,
    genesisPercent7d: 20
  });
  assert.equal(zeroFortyEight.p48, 0);
  assert.equal(zeroFortyEight.hasDual, true);
  assert.equal(zeroFortyEight.badgeText, "0% 48H &bull; 20% 7D");
});

test("parseTropicalDisturbanceProbabilities handles single 7-day probability fallbacks", () => {
  const via7d = parseTropicalDisturbanceProbabilities({ genesisPercent7d: 45 });
  assert.equal(via7d.p48, null);
  assert.equal(via7d.p7d, 45);
  assert.equal(via7d.hasDual, false);
  assert.equal(via7d.maxPct, 45);
  assert.equal(via7d.badgeClass, "severe");
  assert.equal(via7d.badgeText, "45% 7-DAY");

  const viaGenesisPercent = parseTropicalDisturbanceProbabilities({ genesisPercent: 65 });
  assert.equal(viaGenesisPercent.p7d, 65);
  assert.equal(viaGenesisPercent.hasDual, false);
  assert.equal(viaGenesisPercent.severityTier, "high");
  assert.equal(viaGenesisPercent.badgeText, "65% 7-DAY");

  const defaults = parseTropicalDisturbanceProbabilities({});
  assert.equal(defaults.p48, null);
  assert.equal(defaults.p7d, 10);
  assert.equal(defaults.hasDual, false);
  assert.equal(defaults.maxPct, 10);
  assert.equal(defaults.severityTier, "low");
  assert.equal(defaults.badgeClass, "moderate");
  assert.equal(defaults.badgeText, "10% 7-DAY");

  const invalidProb48 = parseTropicalDisturbanceProbabilities({ prob48h: "low", prob7d: "30%" });
  assert.equal(Number.isNaN(invalidProb48.p48), true);
  assert.equal(invalidProb48.hasDual, false);
  assert.equal(invalidProb48.maxPct, 30);
  assert.equal(invalidProb48.badgeText, "30% 7-DAY");
});

test("parseTropicalDisturbanceProbabilities and getTropicalPctColor enforce exact 39/40/60/61 threshold edges", () => {
  const cases = [
    {
      pct: 39,
      severityTier: "low",
      fillColor: "#eab308",
      strokeColor: "#ca8a04",
      pctColor: "#fde047",
      badgeClass: "moderate"
    },
    {
      pct: 40,
      severityTier: "med",
      fillColor: "#f97316",
      strokeColor: "#ea580c",
      pctColor: "#fb923c",
      badgeClass: "severe"
    },
    {
      pct: 60,
      severityTier: "med",
      fillColor: "#f97316",
      strokeColor: "#ea580c",
      pctColor: "#fb923c",
      badgeClass: "severe"
    },
    {
      pct: 61,
      severityTier: "high",
      fillColor: "#ef4444",
      strokeColor: "#dc2626",
      pctColor: "#f87171",
      badgeClass: "extreme"
    }
  ];

  for (const c of cases) {
    const res = parseTropicalDisturbanceProbabilities({ genesisPercent7d: c.pct });
    assert.equal(res.maxPct, c.pct);
    assert.equal(res.severityTier, c.severityTier, `severityTier for ${c.pct}`);
    assert.equal(res.fillColor, c.fillColor, `fillColor for ${c.pct}`);
    assert.equal(res.strokeColor, c.strokeColor, `strokeColor for ${c.pct}`);
    assert.equal(res.pctColor, c.pctColor, `pctColor for ${c.pct}`);
    assert.equal(res.badgeClass, c.badgeClass, `badgeClass for ${c.pct}`);
    assert.equal(getTropicalPctColor(c.pct), c.pctColor, `getTropicalPctColor(${c.pct})`);
  }

  // Verify maxPct takes p48 when p48 > p7d
  const p48Dominant = parseTropicalDisturbanceProbabilities({ genesisPercent48h: 61, genesisPercent7d: 39 });
  assert.equal(p48Dominant.maxPct, 61);
  assert.equal(p48Dominant.severityTier, "high");
  assert.equal(p48Dominant.badgeClass, "extreme");
});

test("truncateTropicalSummary respects caller fallbacks and 120-char / lastSpace > 75 rules", () => {
  // Caller-supplied fallbacks
  const popupFallback = truncateTropicalSummary("", "NOAA NHC Formation Zone");
  assert.deepEqual(popupFallback, {
    fullText: "NOAA NHC Formation Zone",
    shortText: "NOAA NHC Formation Zone",
    isLong: false
  });

  const sidebarFallback = truncateTropicalSummary(null, "NOAA NHC Formation Area");
  assert.deepEqual(sidebarFallback, {
    fullText: "NOAA NHC Formation Area",
    shortText: "NOAA NHC Formation Area",
    isLong: false
  });

  // Exact 120-character summary is not truncated
  const exact120 = "a".repeat(120);
  assert.deepEqual(truncateTropicalSummary(`  ${exact120}  `, "Fallback"), {
    fullText: exact120,
    shortText: exact120,
    isLong: false
  });

  // Word-boundary truncation when lastSpace > 75 and trailing punctuation stripping
  const withWordBoundary =
    "A broad area of low pressure located several hundred miles east of the Windward Islands, producing disorganized showers, and thunderstorms.";
  const wordRes = truncateTropicalSummary(withWordBoundary, "Fallback");
  assert.equal(wordRes.isLong, true);
  assert.equal(wordRes.fullText, withWordBoundary);
  assert.equal(
    wordRes.shortText,
    "A broad area of low pressure located several hundred miles east of the Windward Islands, producing disorganized…"
  );

  // Boundary case: lastSpace === 75 does NOT cut at lastSpace; uses full 120-char slice
  const spaceAt75 = `${"a".repeat(75)} ${"b".repeat(60)}`;
  const at75Res = truncateTropicalSummary(spaceAt75, "Fallback");
  assert.equal(at75Res.isLong, true);
  assert.equal(at75Res.shortText, `${spaceAt75.slice(0, 120)}…`);

  // Boundary case: lastSpace === 76 cuts at 76
  const spaceAt76 = `${"a".repeat(76)} ${"b".repeat(60)}`;
  const at76Res = truncateTropicalSummary(spaceAt76, "Fallback");
  assert.equal(at76Res.isLong, true);
  assert.equal(at76Res.shortText, `${"a".repeat(76)}…`);

  // No spaces at all: hard-cuts at 120 chars and strips trailing punctuation
  const noSpacesPunct = `${"x".repeat(118)}.,${"y".repeat(20)}`;
  const noSpaceRes = truncateTropicalSummary(noSpacesPunct, "Fallback");
  assert.equal(noSpaceRes.isLong, true);
  assert.equal(noSpaceRes.shortText, `${"x".repeat(118)}…`);
});

test("sanitizeTropicalDomKey strips unsafe characters and supports optional prefix", () => {
  assert.equal(sanitizeTropicalDomKey("nhc-dist_1"), "nhc-dist_1");
  assert.equal(sanitizeTropicalDomKey("AL91: 2026/09 (Invest)"), "AL91__2026_09__Invest_");
  assert.equal(sanitizeTropicalDomKey("dist/1?a=b", "side_"), "side_dist_1_a_b");
  assert.equal(sanitizeTropicalDomKey(0, "side_"), "side_0");
  assert.equal(sanitizeTropicalDomKey(undefined), "");
});
