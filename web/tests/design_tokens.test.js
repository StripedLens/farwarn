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

test("design tokens: textDim and textMuted meet WCAG AA 4.5:1 contrast on all 6 dark surfaces", () => {
  const dark = loadDesignTokens(ROOT_DIR).colors.dark;
  const darkSurfaces = ["bgDark", "surfaceDark", "bgSurfaceCard", "surfaceCard", "bgShade", "bgShadeCard"];
  for (const fgKey of ["textMain", "textMuted", "textDim"]) {
    for (const bgKey of darkSurfaces) {
      const ratio = contrastRatio(dark[fgKey].value, dark[bgKey].value);
      assert.ok(
        ratio >= 4.5,
        `Expected ${fgKey} (${dark[fgKey].value}) on ${bgKey} (${dark[bgKey].value}) to have contrast >= 4.5:1, got ${ratio.toFixed(2)}:1`
      );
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
  assert.equal(getCssToken("--accent-blue"), "#3b82f6");
  assert.equal(getThemeColor("alertRed"), "#ef4444");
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
