import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadDesignTokens,
  syncDesignTokens,
  generateFlutterTokensDart,
  generateWebTokensCss
} from "../../scripts/generate-tokens.mjs";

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
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  const surfaces = ["bgDark", "surfaceDark", "bgSurfaceCard", "surfaceCard", "bgShade", "bgShadeCard"];
  const textTiers = ["textMain", "textMuted", "textDim", "urgencySubtle"];
  const solidButtons = ["accentBlue", "accentBlueHover", "alertRed", "urgencyHigh", "urgencyDegraded", "accentHealthy"];
  const softPillPairs = [
    ["accentBlueSoftFg", "accentBlueSoft"],
    ["accentHealthySoftFg", "accentHealthySoft"],
    ["urgencyExtremeSoftFg", "urgencyExtremeSoft"],
    ["urgencyHighSoftFg", "urgencyHighSoft"],
    ["urgencyMediumSoftFg", "urgencyMediumSoft"],
    ["urgencyLowSoftFg", "urgencyLowSoft"],
    ["urgencySubtleSoftFg", "urgencySubtleSoft"],
    ["levelUrgentSoftFg", "levelUrgentSoft"],
    ["levelStandardSoftFg", "levelStandardSoft"],
    ["levelSubtleSoftFg", "levelSubtleSoft"],
    ["levelOffSoftFg", "levelOffSoft"]
  ];

  for (const themeName of ["dark", "light"]) {
    const palette = tokens.colors[themeName];
    assert.ok(palette, `Missing colors.${themeName} in shared/design-tokens.json`);
    assert.equal(
      palette.textOnAccent?.cssVar,
      "--text-on-accent",
      `[${themeName}] Expected textOnAccent cssVar --text-on-accent`
    );
    assert.equal(
      palette.textOnAccent?.value.toLowerCase(),
      "#ffffff",
      `[${themeName}] Expected textOnAccent value #ffffff`
    );
    assert.equal(
      palette.urgencyDegraded?.cssVar,
      "--urgency-degraded",
      `[${themeName}] Expected urgencyDegraded cssVar --urgency-degraded`
    );

    for (const fgKey of textTiers) {
      for (const bgKey of surfaces) {
        const ratio = contrastRatio(palette[fgKey].value, palette[bgKey].value);
        assert.ok(
          ratio >= 4.5,
          `[${themeName}] Expected ${fgKey} (${palette[fgKey].value}) on ${bgKey} (${palette[bgKey].value}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
        );
      }
    }

    // Dots and borders: WCAG asks 3:1 of anything that isn't text
    for (const fgKey of ["levelUrgent", "levelStandard", "levelSubtle", "levelOff"]) {
      for (const bgKey of surfaces) {
        const ratio = contrastRatio(palette[fgKey].value, palette[bgKey].value);
        assert.ok(ratio >= 3, `[${themeName}] Expected ${fgKey} on ${bgKey} >= 3:1, got ${ratio.toFixed(2)}:1`);
      }
    }

    for (const btnKey of solidButtons) {
      const ratio = contrastRatio(palette.textOnAccent.value, palette[btnKey].value);
      assert.ok(
        ratio >= 4.5,
        `[${themeName}] Expected textOnAccent (${palette.textOnAccent.value}) on ${btnKey} (${palette[btnKey].value}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
      );
    }

    for (const [fgKey, bgKey] of softPillPairs) {
      const ratio = contrastRatio(palette[fgKey].value, palette[bgKey].value);
      assert.ok(
        ratio >= 4.5,
        `[${themeName}] Expected ${fgKey} (${palette[fgKey].value}) on ${bgKey} (${palette[bgKey].value}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
      );
    }

    // Tropical genesis chip percentage tiers must stay >= 4.5:1 on map chip surfaces
    for (const fgKey of ["urgencyMediumSoftFg", "urgencyHighSoftFg", "urgencyExtremeSoftFg"]) {
      const ratio = contrastRatio(palette[fgKey].value, palette.surfaceDark.value);
      assert.ok(
        ratio >= 4.5,
        `[${themeName}] Expected ${fgKey} (${palette[fgKey].value}) on surfaceDark (${palette.surfaceDark.value}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
      );
    }
  }

  // Verify generated --text-on-accent token and primary button rules use --text-on-accent
  assert.match(styleCss, /--text-on-accent:\s*#ffffff;/);
  assert.match(styleCss, /\.s4-btn-primary\s*\{[^}]*color:\s*var\(--text-on-accent\);/);
  assert.match(styleCss, /\.alert-detail-actions\s+\.s4-btn-primary\s*\{[^}]*color:\s*var\(--text-on-accent\);/);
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

test("design tokens: light theme defines every dark color and overlay, and accent text stays readable on light surfaces", () => {
  const { colors } = loadDesignTokens(ROOT_DIR);
  assert.deepEqual(Object.keys(colors.light), Object.keys(colors.dark));
  assert.deepEqual(Object.keys(colors.overlaysLight), Object.keys(colors.overlays));

  const textTokens = Object.keys(colors.light).filter((key) =>
    /^accent.+Light$|^(accentCyan|textBright|textLight|textSecondaryLight)$/.test(key)
  );
  for (const key of textTokens) {
    for (const bgKey of ["bgDark", "surfaceDark", "bgSurfaceCard"]) {
      const ratio = contrastRatio(colors.light[key].value, colors.light[bgKey].value);
      assert.ok(ratio >= 4.5, `[light] ${key} on ${bgKey} must be >= 4.5:1, got ${ratio.toFixed(2)}:1`);
    }
  }
});

test("design tokens: pipeline_explorer.html inherits generated :root tokens and matches between docs/ and web/", () => {
  const docsHtml = fs.readFileSync(path.join(ROOT_DIR, "docs", "pipeline_explorer.html"), "utf8");
  const webHtml = fs.readFileSync(path.join(ROOT_DIR, "web", "pipeline_explorer.html"), "utf8");
  assert.equal(webHtml, docsHtml, "web/pipeline_explorer.html must match docs/pipeline_explorer.html exactly");
  assert.match(
    docsHtml,
    /BEGIN GENERATED DESIGN TOKENS/,
    "docs/pipeline_explorer.html must include generated token block"
  );
  assert.match(docsHtml, /--shadow-lg:/, "docs/pipeline_explorer.html must include generated elevation shadows");
  assert.match(docsHtml, /--z-drawer:/, "docs/pipeline_explorer.html must include generated z-index tokens");
  assert.doesNotMatch(docsHtml, /--bg-dark:\s*#0a0e17/, "Legacy unsynced --bg-dark palette must be removed");
});

test("design tokens: static adoption meets >= 95% CSS color/radius, < 10 JS hex literals, and 0 Flutter widget color literals", async () => {
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  const endMarker = "/* END GENERATED DESIGN TOKENS */";
  const bodyCss = styleCss.slice(styleCss.indexOf(endMarker) + endMarker.length);

  const colorPropRe =
    /(?:^|[;{\s])(color|background|background-color|border-color|border-top-color|border-right-color|border-bottom-color|border-left-color|outline-color|fill|stroke|caret-color|accent-color)\s*:\s*([^;{}]+)/gi;
  let colorVar = 0;
  let colorHard = 0;
  for (const m of bodyCss.matchAll(colorPropRe)) {
    const val = m[2].trim();
    if (/^(none|transparent|inherit|initial|unset|currentColor)$/i.test(val)) continue;
    if (val.includes("var(--")) colorVar += 1;
    else if (
      /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\b(white|black|red|blue|green|orange|yellow|gray|grey|silver|cyan|purple)\b/i.test(
        val
      )
    ) {
      colorHard += 1;
    }
  }
  const colorAdoption = (colorVar / (colorVar + colorHard)) * 100;
  assert.ok(
    colorAdoption >= 95,
    `Expected web/style.css color token adoption >= 95%, got ${colorAdoption.toFixed(1)}%`
  );

  const radiusDecls = [...bodyCss.matchAll(/border-(?:(?:top|bottom)-(?:left|right)-)?radius\s*:\s*([^;]+)/gi)].map(
    (m) => m[1].trim()
  );
  const radiusVar = radiusDecls.filter((v) => v.includes("var(")).length;
  const radiusHard = radiusDecls.filter(
    (v) => !v.includes("var(") && !/^(0|0px|0\s+!important|inherit|initial|unset)$/i.test(v)
  ).length;
  const radiusAdoption = (radiusVar / (radiusVar + radiusHard)) * 100;
  assert.ok(
    radiusAdoption >= 95,
    `Expected web/style.css radius token adoption >= 95%, got ${radiusAdoption.toFixed(1)}%`
  );

  function walk(dir, ext) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full, ext));
      else if (full.endsWith(ext)) out.push(full);
    }
    return out;
  }

  let jsHexCount = 0;
  for (const jsFile of walk(path.join(ROOT_DIR, "web", "src"), ".js")) {
    const txt = fs.readFileSync(jsFile, "utf8");
    const matches = [...txt.matchAll(/(?<!&)(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?)\b/g)]
      .map((m) => m[1])
      .filter((h) => h.toLowerCase() !== "#feed");
    jsHexCount += matches.length;
  }
  assert.ok(jsHexCount < 10, `Expected < 10 hardcoded hex literals in web/src/, found ${jsHexCount}`);

  let dartColorHard = 0;
  let dartRadiusHard = 0;
  for (const dartFile of walk(path.join(ROOT_DIR, "client", "lib"), ".dart")) {
    if (dartFile.endsWith("design_tokens.g.dart")) continue;
    const txt = fs.readFileSync(dartFile, "utf8");
    const cm = (txt.match(/\bColor\(0x[0-9a-fA-F]+\)|\bColors\.[a-zA-Z0-9_]+/g) || []).filter(
      (m) => m !== "Colors.transparent"
    );
    const rm = txt.match(/BorderRadius\.circular\(\s*[0-9.]+/g) || [];
    dartColorHard += cm.length;
    dartRadiusHard += rm.length;
  }
  assert.equal(dartColorHard, 0, `Expected 0 hardcoded widget colors in client/lib/, found ${dartColorHard}`);
  assert.equal(
    dartRadiusHard,
    0,
    `Expected 0 hardcoded BorderRadius.circular values in client/lib/, found ${dartRadiusHard}`
  );

  const { getCssToken, getThemeColor, clearTokenCache } = await import("../src/core/theme-tokens.js");
  clearTokenCache();
  assert.equal(getCssToken("--accent-blue"), "#2563eb");
  assert.equal(getThemeColor("alertRed"), "#dc2626");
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
  const navMatch = indexHtml.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/);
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

test("design tokens: emailed HTML gets literal colors because CSS variables are undefined in mail clients", async () => {
  const { inlineCanonicalCssTokens } = await import("../src/core/theme-tokens.js");
  assert.equal(
    inlineCanonicalCssTokens('<p style="color: var(--accent-blue); background: var(--not-a-token)">x</p>'),
    '<p style="color: #2563eb; background: var(--not-a-token)">x</p>'
  );

  const alertsSrc = fs.readFileSync(path.join(ROOT_DIR, "web", "src", "alerts", "alerts.js"), "utf8");
  assert.match(alertsSrc, /html:\s*inlineCanonicalCssTokens\(htmlBody\)/, "SitRep email must inline its color tokens");
  const template = alertsSrc.slice(
    alertsSrc.indexOf("let htmlBody = `"),
    alertsSrc.indexOf("inlineCanonicalCssTokens(htmlBody)")
  );
  const unresolved = inlineCanonicalCssTokens(template).match(/var\(--[a-z0-9-]+\)/g) || [];
  assert.deepEqual(unresolved, [], "SitRep email uses tokens missing from shared/design-tokens.json");
});

test("design tokens: inline SVGs use canonical CSS var() tokens and zero uninterpolated getCssToken/getThemeColor attributes", () => {
  function walkFiles(dir, ext) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkFiles(full, ext));
      else if (full.endsWith(ext)) out.push(full);
    }
    return out;
  }

  const tokens = loadDesignTokens(ROOT_DIR);
  const generatedCss = generateWebTokensCss(tokens);
  const canonicalCssVars = new Set([...generatedCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));

  const srcFiles = walkFiles(path.join(ROOT_DIR, "web", "src"), ".js");
  const assetFiles = walkFiles(path.join(ROOT_DIR, "web", "assets"), ".js");
  const htmlFiles = [path.join(ROOT_DIR, "web", "index.html"), path.join(ROOT_DIR, "web", "pipeline_explorer.html")];
  const serverUiFile = path.join(ROOT_DIR, "server", "src", "ui.js");

  const uninterpolatedRe = /=(?:getCssToken|getThemeColor)\(/g;
  const uninterpolatedHits = [];
  for (const file of [...srcFiles, ...assetFiles, ...htmlFiles, serverUiFile]) {
    const rel = path.relative(ROOT_DIR, file);
    const content = fs.readFileSync(file, "utf8");
    const matches = content.match(uninterpolatedRe);
    if (matches && matches.length > 0) {
      uninterpolatedHits.push(`${rel} (${matches.length})`);
    }
  }
  assert.deepEqual(
    uninterpolatedHits,
    [],
    `Found uninterpolated =getCssToken(/=getThemeColor( attributes in: ${uninterpolatedHits.join(", ")}`
  );

  // Verify every var(--...) token used in inline SVG or <defs> markup exists in shared/design-tokens.json
  const svgBlockRe = /<(?:svg|defs)\b[\s\S]*?<\/(?:svg|defs)>/gi;
  const cssVarRe = /var\((--[a-z0-9-]+)\)/g;
  const undefinedSvgVars = [];
  let checkedSvgVarCount = 0;

  for (const file of [...srcFiles, ...assetFiles, ...htmlFiles]) {
    const rel = path.relative(ROOT_DIR, file);
    const content = fs.readFileSync(file, "utf8");
    for (const blockMatch of content.matchAll(svgBlockRe)) {
      for (const varMatch of blockMatch[0].matchAll(cssVarRe)) {
        checkedSvgVarCount += 1;
        const varName = varMatch[1];
        if (!canonicalCssVars.has(varName)) {
          undefinedSvgVars.push(`${rel}: ${varName}`);
        }
      }
    }
  }

  assert.ok(checkedSvgVarCount > 0, "Expected at least one var(--...) token inside inline SVG markup");
  assert.deepEqual(
    undefinedSvgVars,
    [],
    `Inline SVG markup references CSS variables missing from shared/design-tokens.json: ${undefinedSvgVars.join(", ")}`
  );

  // Guard the 10 repaired map SVG paint attributes explicitly
  const facilitiesSrc = fs.readFileSync(path.join(ROOT_DIR, "web", "src", "map", "facilities.js"), "utf8");
  assert.match(facilitiesSrc, /fill="var\(--accent-blue\)"\s+stroke="var\(--text-white\)"/);
  assert.match(facilitiesSrc, /<circle\b[^>]*fill="var\(--text-white\)"/);

  const mapSrc = fs.readFileSync(path.join(ROOT_DIR, "web", "src", "map", "map.js"), "utf8");
  assert.match(mapSrc, /stroke="var\(--accent-yellow\)"/);
  assert.match(mapSrc, /stroke="var\(--accent-orange\)"/);
  assert.match(mapSrc, /stroke="var\(--accent-red\)"/);

  const tropicalSrc = fs.readFileSync(path.join(ROOT_DIR, "web", "src", "radar", "tropical.js"), "utf8");
  assert.equal((tropicalSrc.match(/fill="var\(--bg-slate-deep\)"/g) || []).length, 2);
  assert.equal((tropicalSrc.match(/fill="var\(--text-white\)"/g) || []).length, 2);
});

function rgbRelativeLuminance([r, g, b]) {
  const [rl, gl, bl] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

function rgbContrastRatio(rgbA, rgbB) {
  const l1 = rgbRelativeLuminance(rgbA);
  const l2 = rgbRelativeLuminance(rgbB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function buildThemeCssVarMap(tokens, themeName) {
  const map = new Map();
  for (const entry of Object.values(tokens.colors[themeName] || {})) {
    map.set(entry.cssVar, entry.value);
  }
  const overlays = themeName === "light" ? tokens.colors.overlaysLight : tokens.colors.overlays;
  for (const entry of Object.values(overlays || {})) {
    map.set(entry.cssVar, entry.value);
  }
  return map;
}

function resolveCssColorToRgb(rawValue, varMap, backdropRgb) {
  const cleaned = String(rawValue || "")
    .replace(/\s*!important\s*$/i, "")
    .trim();
  if (!cleaned || /^(transparent|none|inherit|initial|unset|currentColor)$/i.test(cleaned)) {
    return null;
  }
  if (/gradient\(|url\(/i.test(cleaned)) {
    return null;
  }

  let resolved = cleaned;
  const varMatch = cleaned.match(/^var\(\s*(--[a-z0-9-]+)(?:\s*,\s*([^)]+))?\s*\)$/i);
  if (varMatch) {
    resolved = varMap.get(varMatch[1]) || (varMatch[2] ? varMatch[2].trim() : "");
  }

  if (/^#[0-9a-f]{6}$/i.test(resolved)) {
    return hexToRgb(resolved);
  }
  if (/^#[0-9a-f]{3}$/i.test(resolved)) {
    const h = resolved.slice(1);
    return hexToRgb(`#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`);
  }
  const rgbaMatch = resolved.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgbaMatch && backdropRgb) {
    const alpha = rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1;
    if (alpha <= 0) return null;
    return [
      Math.round(Number(rgbaMatch[1]) * alpha + backdropRgb[0] * (1 - alpha)),
      Math.round(Number(rgbaMatch[2]) * alpha + backdropRgb[1] * (1 - alpha)),
      Math.round(Number(rgbaMatch[3]) * alpha + backdropRgb[2] * (1 - alpha))
    ];
  }
  return null;
}

function extractCssStyleRules(cssText) {
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  let idx = 0;

  function parseBlock(enclosingMedia = "") {
    while (idx < stripped.length) {
      while (idx < stripped.length && /\s/.test(stripped[idx])) idx += 1;
      if (idx >= stripped.length) break;
      if (stripped[idx] === "}") {
        idx += 1;
        return;
      }

      const headerStart = idx;
      while (idx < stripped.length && stripped[idx] !== "{" && stripped[idx] !== "}" && stripped[idx] !== ";") {
        idx += 1;
      }
      if (idx >= stripped.length) break;
      if (stripped[idx] === ";") {
        idx += 1;
        continue;
      }
      if (stripped[idx] === "}") {
        idx += 1;
        return;
      }

      const header = stripped.slice(headerStart, idx).trim().replace(/\s+/g, " ");
      idx += 1; // skip '{'

      if (header.startsWith("@")) {
        if (/^@(?:keyframes|-webkit-keyframes|font-face)\b/i.test(header)) {
          let depth = 1;
          while (idx < stripped.length && depth > 0) {
            if (stripped[idx] === "{") depth += 1;
            else if (stripped[idx] === "}") depth -= 1;
            idx += 1;
          }
        } else {
          const nextMedia = enclosingMedia ? `${enclosingMedia} ${header}` : header;
          parseBlock(nextMedia);
        }
        continue;
      }

      const bodyStart = idx;
      let depth = 1;
      while (idx < stripped.length && depth > 0) {
        if (stripped[idx] === "{") depth += 1;
        else if (stripped[idx] === "}") depth -= 1;
        idx += 1;
      }
      const body = stripped.slice(bodyStart, idx - 1);
      rules.push({ selector: header, body, media: enclosingMedia });
    }
  }

  parseBlock();
  return rules;
}

test("design tokens: borderControl (--border-control) meets WCAG 2.2 SC 1.4.11 (>= 3.0:1) on interactive surfaces in both themes", () => {
  const tokens = loadDesignTokens(ROOT_DIR);
  const interactiveSurfaces = ["bgDark", "surfaceDark", "bgSurfaceCard", "surfaceCard"];

  for (const themeName of ["dark", "light"]) {
    const palette = tokens.colors[themeName];
    const borderToken = palette?.borderControl;
    assert.ok(borderToken, `[${themeName}] Missing borderControl token in shared/design-tokens.json`);
    assert.equal(borderToken.cssVar, "--border-control");

    for (const surfaceKey of interactiveSurfaces) {
      const ratio = contrastRatio(borderToken.value, palette[surfaceKey].value);
      assert.ok(
        ratio >= 3.0,
        `[${themeName}] Expected borderControl (${borderToken.value}) on ${surfaceKey} (${palette[surfaceKey].value}) >= 3.0:1, got ${ratio.toFixed(2)}:1`
      );
    }
  }

  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  assert.match(
    styleCss,
    /button,\s*\.btn\s*\{[^}]*border:\s*1px solid var\(--border-control\);/,
    "Expected button, .btn to use var(--border-control)"
  );
  assert.match(
    styleCss,
    /input,\s*select,\s*textarea\s*\{[^}]*border:\s*1px solid var\(--border-control\);/,
    "Expected input, select, textarea to use var(--border-control)"
  );
  assert.match(
    styleCss,
    /\.s4-btn-secondary\s*\{[^}]*border:\s*1px solid var\(--border-control\);/,
    "Expected .s4-btn-secondary to use var(--border-control)"
  );
});

test("design tokens: static CSS rule-pairing scanner enforces WCAG 2.2 SC 1.4.3 (>= 4.5:1) across web/style.css and web/pipeline_explorer.html in both themes", () => {
  const tokens = loadDesignTokens(ROOT_DIR);
  const themeMaps = {
    dark: buildThemeCssVarMap(tokens, "dark"),
    light: buildThemeCssVarMap(tokens, "light")
  };
  const themeBackdrops = {
    dark: hexToRgb(tokens.colors.dark.surfaceDark.value),
    light: hexToRgb(tokens.colors.light.surfaceDark.value)
  };

  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  const pipelineHtml = fs.readFileSync(path.join(ROOT_DIR, "web", "pipeline_explorer.html"), "utf8");
  const pipelineCss = [...pipelineHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");

  const sources = [
    { file: "web/style.css", css: styleCss },
    { file: "web/pipeline_explorer.html", css: pipelineCss }
  ];

  let checkedPairs = 0;
  const failures = [];

  for (const { file, css } of sources) {
    for (const rule of extractCssStyleRules(css)) {
      if (/:disabled\b|\.leaflet-disabled\b/.test(rule.selector)) continue;

      let fgVal = null;
      let bgVal = null;
      for (const decl of rule.body.split(";")) {
        const colonIdx = decl.indexOf(":");
        if (colonIdx === -1) continue;
        const prop = decl.slice(0, colonIdx).trim().toLowerCase();
        const val = decl.slice(colonIdx + 1).trim();
        if (prop === "color") fgVal = val;
        if (prop === "background" || prop === "background-color") bgVal = val;
      }
      if (!fgVal || !bgVal) continue;

      const isLightOnly =
        rule.selector.includes('[data-theme="light"]') ||
        rule.selector.includes(':root:not([data-theme="dark"])') ||
        /prefers-color-scheme:\s*light/i.test(rule.media);
      const isDarkOnly = rule.selector.includes('[data-theme="dark"]') && !isLightOnly;
      const themes = isLightOnly ? ["light"] : isDarkOnly ? ["dark"] : ["dark", "light"];

      for (const themeName of themes) {
        const varMap = themeMaps[themeName];
        const backdropRgb = themeBackdrops[themeName];
        const bgRgb = resolveCssColorToRgb(bgVal, varMap, backdropRgb);
        if (!bgRgb) continue;
        const fgRgb = resolveCssColorToRgb(fgVal, varMap, bgRgb);
        if (!fgRgb) continue;

        checkedPairs += 1;
        const ratio = rgbContrastRatio(fgRgb, bgRgb);
        if (ratio < 4.5) {
          failures.push(
            `${file} [${themeName}] ${ratio.toFixed(2)}:1 < 4.5:1 | ${rule.selector} | color: ${fgVal} | background: ${bgVal}`
          );
        }
      }
    }
  }

  assert.ok(checkedPairs >= 50, `Expected static CSS scanner to evaluate >= 50 rule pairs, got ${checkedPairs}`);
  assert.deepEqual(failures, [], `WCAG 2.2 SC 1.4.3 contrast failures:\n${failures.join("\n")}`);
});

test("pipeline explorer: syncs farwarn_theme_mode without hardcoded dark attribute and tokenizes .version-badge", () => {
  const pipelineHtml = fs.readFileSync(path.join(ROOT_DIR, "web", "pipeline_explorer.html"), "utf8");
  assert.doesNotMatch(
    pipelineHtml,
    /<html\b[^>]*data-theme="dark"/i,
    'web/pipeline_explorer.html must not hardcode data-theme="dark" on <html>'
  );
  assert.match(pipelineHtml, /farwarn_theme_mode/, "Expected /pipeline bootstrap script to read farwarn_theme_mode");
  assert.match(
    pipelineHtml,
    /prefers-color-scheme:\s*light/,
    "Expected /pipeline bootstrap script to respect prefers-color-scheme: light"
  );
  assert.match(
    pipelineHtml,
    /addEventListener\("storage"/,
    "Expected /pipeline bootstrap script to listen for cross-tab storage updates"
  );
  assert.match(
    pipelineHtml,
    /\.version-badge\s*\{[^}]*background:\s*var\(--accent-blue-soft\);[^}]*color:\s*var\(--accent-blue-soft-fg\);[^}]*border:\s*1px solid var\(--tint-blue-border\);/,
    "Expected .version-badge to use tokenized soft blue surface/foreground/border variables"
  );
});

test("design tokens: pipeline_explorer.html tokenizes SVG nodes, .version-badge, search strokes, and re-truncates after font load", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "docs", "pipeline_explorer.html"), "utf8");

  // .version-badge uses WCAG AA soft-blue design tokens instead of hardcoded #60a5fa
  const versionBadgeRule = html.match(/\.version-badge\s*\{[\s\S]*?\}/);
  assert.ok(versionBadgeRule, "Missing .version-badge CSS rule");
  assert.match(versionBadgeRule[0], /background:\s*var\(--accent-blue-soft\)/);
  assert.match(versionBadgeRule[0], /color:\s*var\(--accent-blue-soft-fg\)/);
  assert.match(versionBadgeRule[0], /border:\s*1px solid var\(--tint-blue-border\)/);
  assert.doesNotMatch(versionBadgeRule[0], /#60a5fa/i);

  // SVG node CSS rules bind fills and strokes to theme tokens
  assert.match(html, /\.node-rect\s*\{[\s\S]*?fill:\s*var\(--bg-surface\)/);
  assert.match(html, /\.node-title\s*\{[\s\S]*?fill:\s*var\(--text-bright\)/);
  assert.match(html, /\.node-sub\s*\{[\s\S]*?fill:\s*var\(--text-muted\)/);
  assert.match(
    html,
    /\.node-user-badge\s+rect\s*\{[\s\S]*?fill:\s*var\(--tint-cyan\)[\s\S]*?stroke:\s*var\(--accent-cyan\)/
  );
  assert.match(html, /\.node-user-badge\s+text\s*\{[\s\S]*?fill:\s*var\(--accent-cyan\)/);

  // renderGraph() does not set hardcoded dark SVG fills/strokes and tightens titleMaxUser padding
  const renderGraphStart = html.indexOf("function renderGraph()");
  const renderGraphEnd = html.indexOf("function updateTransform()", renderGraphStart);
  assert.ok(renderGraphStart !== -1 && renderGraphEnd > renderGraphStart, "Could not locate renderGraph()");
  const renderGraphBody = html.slice(renderGraphStart, renderGraphEnd);
  assert.doesNotMatch(renderGraphBody, /setAttribute\(\s*"fill"\s*,\s*"(?:#111827|#f8fafc|#94a3b8|#38bdf8|rgba\()/i);
  assert.doesNotMatch(renderGraphBody, /setAttribute\(\s*"stroke"\s*,\s*"#38bdf8"/i);
  assert.match(renderGraphBody, /const titleMaxUser = NODE_WIDTH - BADGE_WIDTH - BADGE_RIGHT_PAD - 28;/);

  // handleSearch() uses CSS custom properties for match/non-match strokes
  const searchStart = html.indexOf("function handleSearch(");
  const searchEnd = html.indexOf("function setLegendOpen(", searchStart);
  assert.ok(searchStart !== -1 && searchEnd > searchStart, "Could not locate handleSearch()");
  const searchBody = html.slice(searchStart, searchEnd);
  assert.match(searchBody, /setAttribute\("stroke",\s*"var\(--accent-cyan\)"\)/);
  assert.match(searchBody, /"var\(--accent-amber\)"/);
  assert.doesNotMatch(searchBody, /#38bdf8|#f59e0b/i);

  // Re-truncates SVG node labels after web fonts finish loading
  assert.match(html, /function\s+retruncateGraphText\s*\(/);
  assert.match(html, /document\.fonts\.ready\.then\(\s*\(\)\s*=>\s*\{[\s\S]*?retruncateGraphText\(\)/);
});

test("design tokens: WCAG 2.2 SC 2.5.8 enforces >= 24px minimum pointer targets, toggle tokens, input clearance, and hit-area guardrails", () => {
  const tokens = loadDesignTokens(ROOT_DIR);
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  const dartTokens = fs.readFileSync(path.join(ROOT_DIR, "client", "lib", "design_tokens.g.dart"), "utf8");

  // 1. Canonical controlSizes tokens in shared/design-tokens.json, CSS, and Flutter Dart
  assert.equal(tokens.controlSizes?.minPointerTarget, 24);
  assert.equal(tokens.controlSizes?.minTouchTarget, 44);
  assert.equal(tokens.controlSizes?.toggleTrackWidth, 44);
  assert.equal(tokens.controlSizes?.toggleTrackHeight, 24);
  assert.equal(tokens.controlSizes?.toggleThumbSize, 18);

  assert.match(styleCss, /--control-min-pointer-target:\s*24px;/);
  assert.match(styleCss, /--control-min-touch-target:\s*44px;/);
  assert.match(styleCss, /--control-toggle-track-width:\s*44px;/);
  assert.match(styleCss, /--control-toggle-track-height:\s*24px;/);
  assert.match(styleCss, /--control-toggle-thumb-size:\s*18px;/);
  assert.match(dartTokens, /static const double minPointerTarget = 24\.0;/);

  const rules = extractCssStyleRules(styleCss);
  const findRule = (selector, mediaPattern = null) =>
    rules.find((r) => r.selector === selector && (mediaPattern ? mediaPattern.test(r.media) : !r.media));

  // 2. .sitrep-split-toggle (#btn-sitrep-menu): Technique C42 min-width/min-height >= 24px, no overlapping pseudo hit area
  const sitrepToggle = findRule(".sitrep-split-toggle");
  assert.ok(sitrepToggle, "Missing .sitrep-split-toggle rule in web/style.css");
  assert.match(sitrepToggle.body, /min-width:\s*var\(--control-min-pointer-target\)/);
  assert.match(sitrepToggle.body, /min-height:\s*var\(--control-min-pointer-target\)/);
  assert.doesNotMatch(
    styleCss,
    /\.sitrep-split-toggle::?(?:before|after)\b/,
    ".sitrep-split-toggle must not add pseudo-element hit areas that overlap adjacent split buttons"
  );

  // 3. .rail-split-action: 24px width/min-width, no overlapping pseudo hit area
  const railAction = findRule(".rail-split-action");
  assert.ok(railAction, "Missing .rail-split-action rule in web/style.css");
  assert.match(railAction.body, /width:\s*var\(--control-min-pointer-target\)/);
  assert.match(railAction.body, /min-width:\s*var\(--control-min-pointer-target\)/);
  assert.match(railAction.body, /min-height:\s*var\(--control-min-pointer-target\)/);
  assert.doesNotMatch(
    styleCss,
    /\.rail-split-action::?(?:before|after)\b/,
    ".rail-split-action must not add pseudo-element hit areas that overlap .rail-split-main"
  );

  // 4. .switch-toggle and .switch-slider consume 44x24px track and 18px thumb tokens + focus-visible ring
  const switchToggle = findRule(".switch-toggle");
  assert.ok(switchToggle, "Missing .switch-toggle rule in web/style.css");
  assert.match(switchToggle.body, /width:\s*var\(--control-toggle-track-width\)/);
  assert.match(switchToggle.body, /height:\s*var\(--control-toggle-track-height\)/);

  const switchThumb = findRule(".switch-slider:before");
  assert.ok(switchThumb, "Missing .switch-slider:before rule in web/style.css");
  assert.match(switchThumb.body, /width:\s*var\(--control-toggle-thumb-size\)/);
  assert.match(switchThumb.body, /height:\s*var\(--control-toggle-thumb-size\)/);

  const switchCheckedThumb = findRule(".switch-toggle input:checked + .switch-slider:before");
  assert.ok(switchCheckedThumb, "Missing checked .switch-slider:before rule in web/style.css");
  assert.match(
    switchCheckedThumb.body,
    /translateX\(calc\(var\(--control-toggle-track-width\)\s*-\s*var\(--control-toggle-thumb-size\)\s*-\s*6px\)\)/
  );

  const switchFocus = findRule(".switch-toggle input:focus-visible + .switch-slider");
  assert.ok(switchFocus, "Missing .switch-toggle input:focus-visible + .switch-slider focus ring");

  // 5. .sidebar-search-clear, desktop .map-top-search-clear, .address-clear-btn, and .group-menu-btn >= 24x24px
  for (const selector of [".sidebar-search-clear", ".map-top-search-clear", ".address-clear-btn"]) {
    const rule = findRule(selector);
    assert.ok(rule, `Missing ${selector} rule in web/style.css`);
    assert.match(rule.body, /width:\s*var\(--control-min-pointer-target\)/);
    assert.match(rule.body, /height:\s*var\(--control-min-pointer-target\)/);
    assert.match(rule.body, /min-width:\s*var\(--control-min-pointer-target\)/);
    assert.match(rule.body, /min-height:\s*var\(--control-min-pointer-target\)/);
  }

  const groupMenuBtn = findRule(".group-menu-btn");
  assert.ok(groupMenuBtn, "Missing .group-menu-btn rule in web/style.css");
  assert.match(groupMenuBtn.body, /min-width:\s*var\(--control-min-pointer-target\)/);
  assert.match(groupMenuBtn.body, /min-height:\s*var\(--control-min-pointer-target\)/);
  assert.match(groupMenuBtn.body, /display:\s*inline-flex/);
  assert.match(groupMenuBtn.body, /align-items:\s*center/);
  assert.match(groupMenuBtn.body, /justify-content:\s*center/);

  // Adjacent input right padding prevents text from overlapping clear buttons
  const sidebarInput = findRule(".sidebar-search-input");
  assert.ok(sidebarInput, "Missing .sidebar-search-input rule");
  const sidebarPadMatch = sidebarInput.body.match(/padding:\s*6px\s+(\d+)px\s+6px\s+30px/);
  assert.ok(
    sidebarPadMatch && Number(sidebarPadMatch[1]) >= 34,
    `Expected .sidebar-search-input right padding >= 34px, got ${sidebarPadMatch?.[0] || "none"}`
  );

  const addressInput = findRule(".address-typeahead-input");
  assert.ok(addressInput, "Missing .address-typeahead-input rule");
  const addressPadMatch = addressInput.body.match(/padding-right:\s*(\d+)px/);
  assert.ok(
    addressPadMatch && Number(addressPadMatch[1]) >= 38,
    `Expected .address-typeahead-input padding-right >= 38px, got ${addressPadMatch?.[0] || "none"}`
  );

  // Mobile 36x36px override preserved
  const mobileClear = findRule(".mobile-map-toolbar .map-top-search-clear", /max-width:\s*768px/);
  assert.ok(mobileClear, "Missing mobile .mobile-map-toolbar .map-top-search-clear override");
  assert.match(mobileClear.body, /width:\s*36px/);
  assert.match(mobileClear.body, /height:\s*36px/);

  // Coarse pointer scaling toward 44px for non-colliding targets
  const coarseGroupBtn = findRule(".group-menu-btn", /pointer:\s*coarse/);
  assert.ok(coarseGroupBtn, "Missing @media (pointer: coarse) scaling for .group-menu-btn");
  assert.match(coarseGroupBtn.body, /min-width:\s*var\(--control-min-touch-target\)/);
  assert.match(coarseGroupBtn.body, /min-height:\s*var\(--control-min-touch-target\)/);
});

test("design tokens: light theme defines shadowsLight parity and removes hardcoded dark CSS leaks", () => {
  const tokens = loadDesignTokens(ROOT_DIR);
  assert.ok(tokens.shadowsLight, "Missing shadowsLight map in shared/design-tokens.json");
  assert.deepEqual(
    Object.keys(tokens.shadowsLight),
    Object.keys(tokens.shadows),
    "shadowsLight must define the exact same keys as shadows"
  );

  const generatedCss = generateWebTokensCss(tokens);
  const lightBlockMatch = generatedCss.match(/\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
  const darkBlockMatch = generatedCss.match(/\[data-theme="dark"\]\s*\{([\s\S]*?)\}/);
  const mediaLightMatch = generatedCss.match(
    /@media\s*\(prefers-color-scheme:\s*light\)\s*\{\s*:root:not\(\[data-theme="dark"\]\)\s*\{([\s\S]*?)\}\s*\}/
  );

  assert.ok(lightBlockMatch, 'Missing [data-theme="light"] block in generated CSS');
  assert.ok(darkBlockMatch, 'Missing [data-theme="dark"] block in generated CSS');
  assert.ok(mediaLightMatch, "Missing @media (prefers-color-scheme: light) block in generated CSS");

  for (const [key, lightVal] of Object.entries(tokens.shadowsLight)) {
    const cssVar = `--shadow-${key.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
    assert.ok(
      lightBlockMatch[1].includes(`${cssVar}: ${lightVal};`),
      `[data-theme="light"] missing ${cssVar}: ${lightVal}`
    );
    assert.ok(
      mediaLightMatch[1].includes(`${cssVar}: ${lightVal};`),
      `@media (prefers-color-scheme: light) missing ${cssVar}: ${lightVal}`
    );
    assert.ok(
      darkBlockMatch[1].includes(`${cssVar}: ${tokens.shadows[key]};`),
      `[data-theme="dark"] missing restored dark ${cssVar}: ${tokens.shadows[key]}`
    );
  }

  const styleCss = fs.readFileSync(path.join(ROOT_DIR, "web", "style.css"), "utf8");
  const styleRules = extractCssStyleRules(styleCss);
  const navScrollCue = styleRules.find((r) => r.selector === ".nav-scroll-cue-right");
  assert.ok(navScrollCue, "Missing .nav-scroll-cue-right rule in web/style.css");
  assert.doesNotMatch(navScrollCue.body, /rgba\(\s*15,\s*23,\s*42/i);
  assert.match(navScrollCue.body, /linear-gradient\(to left,\s*var\(--bg-surface\)\s*40%,\s*transparent\)/);

  const mobileNavDrawer = styleRules.find((r) => r.selector === ".mobile-nav-drawer");
  assert.ok(mobileNavDrawer, "Missing .mobile-nav-drawer rule in web/style.css");
  assert.match(mobileNavDrawer.body, /box-shadow:\s*var\(--shadow-xl\)/);

  const facilityMoveBtn = styleRules.find((r) => r.selector === ".facility-move-btn");
  assert.ok(facilityMoveBtn, "Missing .facility-move-btn rule in web/style.css");
  assert.match(facilityMoveBtn.body, /background:\s*var\(--tint-cyan\)/);
  assert.match(facilityMoveBtn.body, /border:\s*1px solid var\(--tint-cyan-border\)/);

  const dangerOutline = styleRules.find((r) => r.selector === ".btn-danger-outline");
  assert.ok(dangerOutline, "Missing .btn-danger-outline rule in web/style.css");
  assert.match(dangerOutline.body, /border:\s*1px solid var\(--tint-red-border\)/);

  const dangerOutlineHover = styleRules.find((r) => r.selector === ".btn-danger-outline:hover:not(:disabled)");
  assert.ok(dangerOutlineHover, "Missing .btn-danger-outline:hover:not(:disabled) rule in web/style.css");
  assert.match(dangerOutlineHover.body, /background:\s*var\(--tint-red\)/);

  const pipelineHtml = fs.readFileSync(path.join(ROOT_DIR, "web", "pipeline_explorer.html"), "utf8");
  const pipelineCss = [...pipelineHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const pipelineRules = extractCssStyleRules(pipelineCss);

  const skipLink = pipelineRules.find((r) => r.selector === ".skip-link");
  assert.ok(skipLink, "Missing .skip-link rule in web/pipeline_explorer.html");
  assert.match(skipLink.body, /box-shadow:\s*var\(--shadow-md\)/);

  const sidebarBackdrop = pipelineRules.find((r) => r.selector === ".sidebar-backdrop");
  assert.ok(sidebarBackdrop, "Missing .sidebar-backdrop rule in web/pipeline_explorer.html");
  assert.match(sidebarBackdrop.body, /background:\s*var\(--surface-backdrop\)/);

  const drawerClose = pipelineRules.find((r) => r.selector === ".drawer-close");
  assert.ok(drawerClose, "Missing .drawer-close rule in web/pipeline_explorer.html");
  assert.match(drawerClose.body, /background:\s*var\(--bg-surface-elevated\)/);
  assert.doesNotMatch(drawerClose.body, /rgba\(\s*255,\s*255,\s*255/i);

  const mobileUtilitySidebar = pipelineRules.find(
    (r) => r.selector === ".utility-sidebar" && /max-width:\s*900px/.test(r.media)
  );
  assert.ok(mobileUtilitySidebar, "Missing mobile .utility-sidebar rule in web/pipeline_explorer.html");
  assert.match(mobileUtilitySidebar.body, /box-shadow:\s*var\(--shadow-xl\)/);
});
