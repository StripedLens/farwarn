#!/usr/bin/env node
// scripts/generate-tokens.mjs
// Dependency-free Node 22 generator for Web CSS custom properties and Flutter AppTheme token constants.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT_DIR = path.resolve(__dirname, "..");

export const WEB_TOKENS_START = "/* BEGIN GENERATED DESIGN TOKENS — DO NOT EDIT DIRECTLY (run `npm run build:ui`) */";
export const WEB_TOKENS_END = "/* END GENERATED DESIGN TOKENS */";

function normalizeHex(hex) {
  const cleaned = String(hex || "")
    .trim()
    .toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(cleaned)) {
    throw new Error(`Invalid 6-digit hex color token: ${hex}`);
  }
  return cleaned;
}

function toDartColorLiteral(hex) {
  return `Color(0xFF${normalizeHex(hex).slice(1).toUpperCase()})`;
}

function toKebabCase(name) {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase();
}

export function loadDesignTokens(rootDir = DEFAULT_ROOT_DIR) {
  const tokenPath = path.join(rootDir, "shared", "design-tokens.json");
  const raw = fs.readFileSync(tokenPath, "utf8");
  return JSON.parse(raw);
}

export function generateWebTokensCss(tokens) {
  const lines = [WEB_TOKENS_START, ":root {"];

  for (const [, entry] of Object.entries(tokens.colors.dark)) {
    lines.push(`  ${entry.cssVar}: ${normalizeHex(entry.value)};`);
  }

  if (tokens.colors.overlays) {
    for (const [, entry] of Object.entries(tokens.colors.overlays)) {
      lines.push(`  ${entry.cssVar}: ${String(entry.value).trim()};`);
    }
  }

  lines.push(`  --font-mono: ${tokens.typography.fontMono};`);
  lines.push(`  --font-sans: ${tokens.typography.fontSans};`);

  for (const [key, px] of Object.entries(tokens.typography.scale)) {
    lines.push(`  --font-size-${toKebabCase(key)}: ${px}px;`);
  }

  for (const [key, px] of Object.entries(tokens.spacing)) {
    lines.push(`  --space-${toKebabCase(key)}: ${px}px;`);
  }

  for (const [key, px] of Object.entries(tokens.radii)) {
    lines.push(`  --radius-${toKebabCase(key)}: ${px}px;`);
  }

  if (tokens.shadows) {
    for (const [key, value] of Object.entries(tokens.shadows)) {
      lines.push(`  --shadow-${toKebabCase(key)}: ${String(value).trim()};`);
    }
  }

  if (tokens.zIndex) {
    for (const [key, value] of Object.entries(tokens.zIndex)) {
      lines.push(`  --z-${toKebabCase(key)}: ${Number(value)};`);
    }
  }

  for (const [key, px] of Object.entries(tokens.controlSizes)) {
    lines.push(`  --control-${toKebabCase(key)}: ${px}px;`);
  }

  lines.push("}");

  if (tokens.colors.light && Object.keys(tokens.colors.light).length > 0) {
    lines.push("");
    lines.push('[data-theme="light"] {');
    lines.push("  color-scheme: light;");
    for (const [, entry] of Object.entries(tokens.colors.light)) {
      lines.push(`  ${entry.cssVar}: ${normalizeHex(entry.value)};`);
    }
    for (const entry of Object.values(tokens.colors.overlaysLight || {})) {
      lines.push(`  ${entry.cssVar}: ${String(entry.value).trim()};`);
    }
    for (const [key, value] of Object.entries(tokens.shadowsLight || {})) {
      lines.push(`  --shadow-${toKebabCase(key)}: ${String(value).trim()};`);
    }
    lines.push("}");

    lines.push("");
    lines.push('[data-theme="dark"] {');
    lines.push("  color-scheme: dark;");
    for (const [, entry] of Object.entries(tokens.colors.dark)) {
      lines.push(`  ${entry.cssVar}: ${normalizeHex(entry.value)};`);
    }
    for (const [key, value] of Object.entries(tokens.shadows || {})) {
      lines.push(`  --shadow-${toKebabCase(key)}: ${String(value).trim()};`);
    }
    lines.push("}");

    lines.push("");
    lines.push("@media (prefers-color-scheme: light) {");
    lines.push('  :root:not([data-theme="dark"]) {');
    lines.push("    color-scheme: light;");
    for (const [, entry] of Object.entries(tokens.colors.light)) {
      lines.push(`    ${entry.cssVar}: ${normalizeHex(entry.value)};`);
    }
    for (const entry of Object.values(tokens.colors.overlaysLight || {})) {
      lines.push(`    ${entry.cssVar}: ${String(entry.value).trim()};`);
    }
    for (const [key, value] of Object.entries(tokens.shadowsLight || {})) {
      lines.push(`    --shadow-${toKebabCase(key)}: ${String(value).trim()};`);
    }
    lines.push("  }");
    lines.push("}");
  }

  lines.push(WEB_TOKENS_END);
  return lines.join("\n");
}

function indentBlock(block, indent) {
  if (!indent) return block;
  return block
    .split("\n")
    .map((line) => `${indent}${line}`)
    .join("\n");
}

export function applyWebTokensToStyleCss(styleCssContent, generatedBlock) {
  const startIdx = styleCssContent.indexOf(WEB_TOKENS_START);
  const endIdx = styleCssContent.indexOf(WEB_TOKENS_END);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const lineStart = styleCssContent.lastIndexOf("\n", startIdx) + 1;
    const indent = styleCssContent.slice(lineStart, startIdx).match(/^[ \t]*/)?.[0] || "";
    const indented = indentBlock(generatedBlock, indent);
    return styleCssContent.slice(0, lineStart) + indented + styleCssContent.slice(endIdx + WEB_TOKENS_END.length);
  }

  const rootMatch = styleCssContent.match(/([ \t]*):root\s*\{[\s\S]*?\}/);
  if (!rootMatch || rootMatch.index === undefined) {
    throw new Error("Could not find :root block or generated token markers in stylesheet");
  }

  const indent = rootMatch[1] || "";
  const indented = indentBlock(generatedBlock, indent);
  return (
    styleCssContent.slice(0, rootMatch.index) + indented + styleCssContent.slice(rootMatch.index + rootMatch[0].length)
  );
}

export function generateFlutterTokensDart(tokens) {
  const lines = [
    "// GENERATED CODE - DO NOT MODIFY BY HAND.",
    "// Source: shared/design-tokens.json (run `npm run build:ui` to regenerate).",
    "",
    "import 'dart:ui';",
    "",
    "abstract final class AppThemeTokens {",
    "  // Dark theme color tokens"
  ];

  for (const [name, entry] of Object.entries(tokens.colors.dark)) {
    lines.push(`  static const Color ${name} = ${toDartColorLiteral(entry.value)};`);
  }

  lines.push("");
  lines.push("  // Typography tokens");
  lines.push(`  static const String fontFamily = '${tokens.typography.flutterFontFamily}';`);
  lines.push(`  static const double minFontSize = ${Number(tokens.typography.minFontSizePx).toFixed(1)};`);
  for (const [key, px] of Object.entries(tokens.typography.scale)) {
    const dartName = `fontSize${key[0].toUpperCase()}${key.slice(1)}`;
    lines.push(`  static const double ${dartName} = ${Number(px).toFixed(1)};`);
  }

  lines.push("");
  lines.push("  // Spacing tokens");
  for (const [key, px] of Object.entries(tokens.spacing)) {
    const dartName = `space${key[0].toUpperCase()}${key.slice(1)}`;
    lines.push(`  static const double ${dartName} = ${Number(px).toFixed(1)};`);
  }

  lines.push("");
  lines.push("  // Border radius tokens");
  for (const [key, px] of Object.entries(tokens.radii)) {
    const dartName = `radius${key[0].toUpperCase()}${key.slice(1)}`;
    lines.push(`  static const double ${dartName} = ${Number(px).toFixed(1)};`);
  }

  if (tokens.elevation) {
    lines.push("");
    lines.push("  // Elevation tokens");
    for (const [key, value] of Object.entries(tokens.elevation)) {
      const dartName = `elevation${key[0].toUpperCase()}${key.slice(1)}`;
      lines.push(`  static const double ${dartName} = ${Number(value).toFixed(1)};`);
    }
  }

  if (tokens.zIndex) {
    lines.push("");
    lines.push("  // Z-index layer tokens");
    for (const [key, value] of Object.entries(tokens.zIndex)) {
      const dartName = `z${key[0].toUpperCase()}${key.slice(1)}`;
      lines.push(`  static const int ${dartName} = ${Number(value)};`);
    }
  }

  lines.push("");
  lines.push("  // Control size tokens");
  for (const [key, px] of Object.entries(tokens.controlSizes)) {
    lines.push(`  static const double ${key} = ${Number(px).toFixed(1)};`);
  }

  lines.push("}");

  if (tokens.colors.light && Object.keys(tokens.colors.light).length > 0) {
    lines.push("");
    lines.push("abstract final class AppThemeLightTokens {");
    lines.push("  // Light theme (Daylight Field) color tokens");
    for (const [name, entry] of Object.entries(tokens.colors.light)) {
      lines.push(`  static const Color ${name} = ${toDartColorLiteral(entry.value)};`);
    }
    lines.push("}");
  }

  lines.push("");
  return lines.join("\n");
}

export function syncDesignTokens({ rootDir = DEFAULT_ROOT_DIR, check = false } = {}) {
  const tokens = loadDesignTokens(rootDir);
  const stylePath = path.join(rootDir, "web", "style.css");
  const docsPipelinePath = path.join(rootDir, "docs", "pipeline_explorer.html");
  const webPipelinePath = path.join(rootDir, "web", "pipeline_explorer.html");
  const dartPath = path.join(rootDir, "client", "lib", "design_tokens.g.dart");

  const expectedCssBlock = generateWebTokensCss(tokens);

  const currentCss = fs.readFileSync(stylePath, "utf8");
  const expectedCss = applyWebTokensToStyleCss(currentCss, expectedCssBlock);
  const cssInSync = currentCss === expectedCss;

  const hasTokenTarget = (content) =>
    content.includes(WEB_TOKENS_START) || /([ \t]*):root\s*\{[\s\S]*?\}/.test(content);

  const hasDocsPipeline = fs.existsSync(docsPipelinePath);
  const currentDocsPipeline = hasDocsPipeline ? fs.readFileSync(docsPipelinePath, "utf8") : "";
  const canSyncDocsPipeline = hasDocsPipeline && hasTokenTarget(currentDocsPipeline);
  const expectedDocsPipeline = canSyncDocsPipeline
    ? applyWebTokensToStyleCss(currentDocsPipeline, expectedCssBlock)
    : currentDocsPipeline;
  const docsPipelineInSync = !canSyncDocsPipeline || currentDocsPipeline === expectedDocsPipeline;

  const hasWebPipeline = fs.existsSync(webPipelinePath);
  const currentWebPipeline = hasWebPipeline ? fs.readFileSync(webPipelinePath, "utf8") : "";
  const canSyncWebPipeline = hasWebPipeline && hasTokenTarget(currentWebPipeline);
  const expectedWebPipeline = canSyncWebPipeline
    ? applyWebTokensToStyleCss(currentWebPipeline, expectedCssBlock)
    : currentWebPipeline;
  const webPipelineInSync = !canSyncWebPipeline || currentWebPipeline === expectedWebPipeline;

  const expectedDart = generateFlutterTokensDart(tokens);
  const currentDart = fs.existsSync(dartPath) ? fs.readFileSync(dartPath, "utf8") : "";
  const dartInSync = currentDart === expectedDart;

  if (check) {
    const outOfSync = [];
    if (!cssInSync) outOfSync.push("web/style.css");
    if (!docsPipelineInSync) outOfSync.push("docs/pipeline_explorer.html");
    if (!webPipelineInSync) outOfSync.push("web/pipeline_explorer.html");
    if (!dartInSync) outOfSync.push("client/lib/design_tokens.g.dart");
    return { inSync: outOfSync.length === 0, outOfSync };
  }

  if (!cssInSync) {
    fs.writeFileSync(stylePath, expectedCss, "utf8");
  }
  if (hasDocsPipeline && !docsPipelineInSync) {
    fs.writeFileSync(docsPipelinePath, expectedDocsPipeline, "utf8");
  }
  if (hasWebPipeline && !webPipelineInSync) {
    fs.writeFileSync(webPipelinePath, expectedWebPipeline, "utf8");
  }
  if (!dartInSync) {
    fs.mkdirSync(path.dirname(dartPath), { recursive: true });
    fs.writeFileSync(dartPath, expectedDart, "utf8");
  }

  return {
    inSync: true,
    updatedCss: !cssInSync,
    updatedDocsPipeline: hasDocsPipeline && !docsPipelineInSync,
    updatedWebPipeline: hasWebPipeline && !webPipelineInSync,
    updatedDart: !dartInSync
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const isCheck = process.argv.includes("--check");
  const result = syncDesignTokens({ check: isCheck });
  if (isCheck) {
    if (!result.inSync) {
      console.error(`❌ Design tokens out of sync: ${result.outOfSync.join(", ")}. Run \`npm run build:ui\`.`);
      process.exit(1);
    }
    console.log(
      "✓ Design tokens in web/style.css, pipeline_explorer.html, and client/lib/design_tokens.g.dart match shared/design-tokens.json."
    );
  } else {
    console.log(
      "✓ Generated design tokens for web/style.css, pipeline_explorer.html, and client/lib/design_tokens.g.dart"
    );
  }
}
