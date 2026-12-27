import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDesignTokens, syncDesignTokens, generateFlutterTokensDart } from "../../scripts/generate-tokens.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");

function hexToRgb(hex) {
  const clean = hex.replace(/^#/, "");
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test("design tokens: generated web/style.css and client/lib/design_tokens.g.dart are in sync with shared/design-tokens.json", () => {
  const result = syncDesignTokens({ rootDir: ROOT_DIR, check: true });
  assert.equal(result.inSync, true, `Out-of-sync token outputs: ${(result.outOfSync || []).join(", ")}`);
  assert.deepEqual(result.outOfSync, []);
});

test("design tokens: 12/12 shared dark-theme color parity between web CSS vars and Flutter tokens", () => {
  const tokens = loadDesignTokens(ROOT_DIR);
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  const dartTokens = fs.readFileSync(path.join(ROOT_DIR, "client", "lib", "design_tokens.g.dart"), "utf8");

  const sharedPairs = [
    ["bgDark", "--bg-primary"],
    ["surfaceDark", "--bg-surface"],
    ["surfaceCard", "--bg-surface-elevated"],
    ["borderDark", "--bg-border"],
    ["accentBlue", "--accent-blue"],
    ["alertRed", "--accent-red"],
    ["alertOrange", "--accent-orange"],
    ["alertYellow", "--accent-yellow"],
    ["safeGreen", "--accent-green"],
    ["textMain", "--text-main"],
    ["textMuted", "--text-muted"],
    ["textDim", "--text-dim"]
  ];

  for (const [tokenKey, cssVar] of sharedPairs) {
    const entry = tokens.colors.dark[tokenKey];
    assert.ok(entry, `Missing canonical color token ${tokenKey}`);
    const canonicalHex = entry.value.toLowerCase();
    assert.equal(entry.cssVar, cssVar, `Expected cssVar ${cssVar} for ${tokenKey}`);

    const cssRe = new RegExp(`${cssVar}:\\s*(#[0-9a-fA-F]{6});`);
    const cssMatch = styleCss.match(cssRe);
    assert.ok(cssMatch, `Missing CSS variable ${cssVar} in web/style.css`);
    assert.equal(cssMatch[1].toLowerCase(), canonicalHex, `Mismatch for ${cssVar}`);

    const dartHex = `0xFF${canonicalHex.slice(1).toUpperCase()}`;
    const dartRe = new RegExp(`static const Color ${tokenKey} = Color\\(${dartHex}\\);`);
    assert.match(dartTokens, dartRe, `Missing or mismatched Flutter token ${tokenKey} (${dartHex})`);
  }

  assert.equal(dartTokens, generateFlutterTokensDart(tokens));
});

test("design tokens: dark and light themes meet WCAG 2.2 AA (>= 4.5:1) contrast across surfaces, solid buttons, and soft pills", () => {
  const tokens = loadDesignTokens(ROOT_DIR);
  const surfaces = ["bgDark", "surfaceDark", "bgSurfaceCard", "surfaceCard", "bgShade", "bgShadeCard"];
  const textTiers = ["textMain", "textMuted", "textDim", "urgencySubtle"];
  const solidButtons = ["accentBlue", "accentBlueHover", "alertRed", "urgencyHigh", "accentHealthy"];
  const softPillPairs = [
    ["accentBlueSoftFg", "accentBlueSoft"],
    ["accentHealthySoftFg", "accentHealthySoft"],
    ["urgencyExtremeSoftFg", "urgencyExtremeSoft"],
    ["urgencyHighSoftFg", "urgencyHighSoft"],
    ["urgencyMediumSoftFg", "urgencyMediumSoft"],
    ["urgencyLowSoftFg", "urgencyLowSoft"],
    ["urgencySubtleSoftFg", "urgencySubtleSoft"]
  ];

  for (const themeName of ["dark", "light"]) {
    const palette = tokens.colors[themeName];
    assert.ok(palette, `Missing colors.${themeName} in shared/design-tokens.json`);

    for (const fgKey of textTiers) {
      for (const bgKey of surfaces) {
        const ratio = contrastRatio(palette[fgKey].value, palette[bgKey].value);
        assert.ok(
          ratio >= 4.5,
          `[${themeName}] Expected ${fgKey} (${palette[fgKey].value}) on ${bgKey} (${palette[bgKey].value}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
        );
      }
    }

    for (const btnKey of solidButtons) {
      const ratio = contrastRatio("#ffffff", palette[btnKey].value);
      assert.ok(
        ratio >= 4.5,
        `[${themeName}] Expected #ffffff on ${btnKey} (${palette[btnKey].value}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
      );
    }

    for (const [fgKey, bgKey] of softPillPairs) {
      const ratio = contrastRatio(palette[fgKey].value, palette[bgKey].value);
      assert.ok(
        ratio >= 4.5,
        `[${themeName}] Expected ${fgKey} (${palette[fgKey].value}) on ${bgKey} (${palette[bgKey].value}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
      );
    }
  }
});

test("design tokens: web CSS and Flutter Dart emit dual-theme light and dark blocks", () => {
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  const dartTokens = fs.readFileSync(path.join(ROOT_DIR, "client", "lib", "design_tokens.g.dart"), "utf8");

  assert.match(styleCss, /\[data-theme="light"\]\s*\{/);
  assert.match(styleCss, /\[data-theme="dark"\]\s*\{/);
  assert.match(styleCss, /@media\s*\(prefers-color-scheme:\s*light\)\s*\{\s*:root:not\(\[data-theme="dark"\]\)\s*\{/);
  assert.match(dartTokens, /class AppThemeTokens\s*\{/);
  assert.match(dartTokens, /class AppThemeLightTokens\s*\{/);
});

test("web settings HTML & CSS hygiene: zero inline styles in #view-settings, zero undefined CSS vars, and live responsive accordion selector", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "web", "index.html"), "utf8");
  const start = html.indexOf('<div id="view-settings"');
  const end = html.indexOf("</main>", start);
  assert.ok(start !== -1 && end > start, "Could not locate #view-settings block in web/index.html");

  const settingsHtml = html.slice(start, end);
  const inlineStyles = settingsHtml.match(/\sstyle="/g) || [];
  assert.equal(
    inlineStyles.length,
    0,
    `Expected 0 inline style attributes in #view-settings, found ${inlineStyles.length}`
  );

  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  assert.doesNotMatch(
    styleCss,
    /--text-secondary\b/,
    "Undefined CSS variable --text-secondary must not appear in web/style.css"
  );
  assert.doesNotMatch(
    styleCss,
    /\.category-accordion-header\b/,
    "Dead selector .category-accordion-header must not appear in web/style.css"
  );
  assert.match(
    styleCss,
    /#view-settings\s+\.alert-category-header/,
    "Expected live responsive selector #view-settings .alert-category-header"
  );
  assert.doesNotMatch(
    styleCss,
    /#view-settings\s+\[style\*="grid-template-columns"\]/,
    "Inline-style attribute selector should be replaced with semantic grid classes"
  );

  // Ensure every var(--...) referenced in the unified 4-screen settings CSS block is defined in :root
  const rootMatch = styleCss.match(/:root\s*\{([\s\S]*?)\}/);
  assert.ok(rootMatch, "Could not find :root block in web/style.css");
  const definedVars = new Set([...rootMatch[1].matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const settingsCssStart = styleCss.indexOf("UNIFIED 4-SCREEN SETTINGS WORKSPACE (s4-*)");
  assert.ok(settingsCssStart !== -1, "Could not find unified 4-screen settings CSS section");
  const settingsCss = styleCss.slice(settingsCssStart);
  const usedVars = [...settingsCss.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]);
  const undefinedVars = [...new Set(usedVars.filter((v) => !definedVars.has(v)))];
  assert.deepEqual(undefinedVars, [], `Undefined CSS variables in settings CSS: ${undefinedVars.join(", ")}`);
});

test("flutter theme & settings hygiene: theme defines darkTextTheme and settings_screen uses no fontSize below 12", () => {
  const themeDart = fs.readFileSync(path.join(ROOT_DIR, "client", "lib", "theme.dart"), "utf8");
  assert.match(themeDart, /import 'design_tokens\.g\.dart';/);
  assert.match(themeDart, /textTheme:\s*darkTextTheme/);

  const settingsDart = fs.readFileSync(path.join(ROOT_DIR, "client", "lib", "screens", "settings_screen.dart"), "utf8");
  const fontSizeMatches = [...settingsDart.matchAll(/fontSize:\s*([0-9]+(?:\.[0-9]+)?)/g)];
  const sub12 = fontSizeMatches.filter((m) => Number(m[1]) < 12);
  assert.equal(
    sub12.length,
    0,
    `Found sub-12px fontSize declarations in settings_screen.dart: ${sub12.map((m) => m[0]).join(", ")}`
  );
});
