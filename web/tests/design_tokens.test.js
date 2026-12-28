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
