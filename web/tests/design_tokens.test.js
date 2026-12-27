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

test("design tokens: textDim and textMuted meet WCAG AA 4.5:1 contrast on dark surfaces", () => {
  const dark = loadDesignTokens(ROOT_DIR).colors.dark;
  for (const fgKey of ["textMain", "textMuted", "textDim"]) {
    for (const bgKey of ["bgDark", "surfaceDark", "surfaceCard"]) {
      const ratio = contrastRatio(dark[fgKey].value, dark[bgKey].value);
      assert.ok(
        ratio >= 4.5,
        `Expected ${fgKey} (${dark[fgKey].value}) on ${bgKey} (${dark[bgKey].value}) to have contrast >= 4.5:1, got ${ratio.toFixed(2)}:1`
      );
    }
  }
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

test("brand & iconography standardization: FarWarn tokens, tokenized shield SVGs, version parity, and zero raw nav/toolbar emojis", () => {
  const tokens = loadDesignTokens(ROOT_DIR);
  assert.match(tokens.description, /FarWarn Mission Control/);
  assert.equal(tokens.colors.dark.brandPrimary?.cssVar, "--brand-primary");
  assert.equal(tokens.colors.dark.brandPrimary?.value.toLowerCase(), "#c8102e");
  assert.equal(tokens.colors.dark.brandPrimaryShade?.cssVar, "--brand-primary-shade");
  assert.equal(tokens.colors.dark.brandPrimaryShade?.value.toLowerCase(), "#9e0b22");

  const versionJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "version.json"), "utf8"));
  const expectedBadge = `v${versionJson.version}`;

  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, "web", "index.html"), "utf8");
  const pipelineHtml = fs.readFileSync(path.join(ROOT_DIR, "web", "pipeline_explorer.html"), "utf8");

  // Tokenized shield fills (no hardcoded hex fills on inline shield SVGs)
  assert.match(indexHtml, /fill="var\(--brand-primary\)"/);
  assert.match(indexHtml, /fill="var\(--brand-primary-shade\)"/);
  assert.doesNotMatch(indexHtml, /fill="#C8102E"|fill="#9E0B22"/i);
  assert.match(pipelineHtml, /fill="var\(--brand-primary\)"/);
  assert.match(pipelineHtml, /fill="var\(--brand-primary-shade\)"/);

  // Synchronized version badges on / and /pipeline
  assert.ok(indexHtml.includes(`id="footer-version-badge">${expectedBadge}<`), "web/index.html footer badge mismatch");
  assert.ok(
    pipelineHtml.includes(`id="pipeline-version-badge">${expectedBadge}<`),
    "web/pipeline_explorer.html version badge mismatch"
  );
  assert.doesNotMatch(pipelineHtml, /Mission Control 2\.0/);

  // Zero raw OS emojis in top nav tabs, footer, and pipeline header toolbar
  const navMatch = indexHtml.match(/<nav>([\s\S]*?)<\/nav>/);
  assert.ok(navMatch, "Could not find <nav> in web/index.html");
  assert.doesNotMatch(navMatch[1], /[🗺📍👥📜⚙]/u, "Raw OS emoji found in top nav tabs");
  assert.match(navMatch[1], /stroke="currentColor"/);
  assert.match(navMatch[1], /aria-hidden="true"/);

  const footerMatch = indexHtml.match(/<footer[\s\S]*?<\/footer>/);
  assert.ok(footerMatch, "Could not find <footer> in web/index.html");
  assert.doesNotMatch(footerMatch[0], /🌐/u, "Raw globe emoji found in footer");
  assert.match(footerMatch[0], /FarWarn Mission Control/);

  const pipelineHeader = pipelineHtml.match(/<header>[\s\S]*?<\/header>/);
  assert.ok(pipelineHeader, "Could not find <header> in web/pipeline_explorer.html");
  assert.doesNotMatch(pipelineHeader[0], /[⚡👤🔍]/u, "Raw OS emoji found in pipeline explorer header");

  // Server templates use FarWarn Mission Control consistently
  const settingsTestsJs = fs.readFileSync(path.join(ROOT_DIR, "server", "src", "settings-tests.js"), "utf8");
  assert.doesNotMatch(settingsTestsJs, /Mission Control Alerts/);
  assert.match(settingsTestsJs, /FarWarn Mission Control/);
});
