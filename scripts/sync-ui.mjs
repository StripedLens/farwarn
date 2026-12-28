// scripts/sync-ui.mjs
// Ponytail: Automated zero-overhead compiler inlining web/ assets into server/src/ui.js.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as generateTokens from "./generate-tokens.mjs";

const PROTECTED_HTML_BLOCK_RE = /<(script|style|pre|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const HTML_TOKEN_RE = /<!--(?!\[if\b)[\s\S]*?-->|<[^>]+(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+/g;
const STATIC_ESM_IMPORT_RE =
  /(?:^|[;\n])\s*(?:import\s*(?:["']([^"']+)["']|(?!\()[^;"'\n]+?\bfrom\s*["']([^"']+)["'])|export\s*(?:\*|\{[^}]*\})\s*from\s*["']([^"']+)["'])/g;

/**
 * Extracts all static ES module chunk imports reachable from the entry bundle
 * (ignoring dynamic `import(...)` calls) and returns deterministically sorted
 * root-relative `/assets/*.js` hrefs.
 *
 * @param {string} entryJs
 * @param {Map<string, string>} jsChunksMap
 * @returns {string[]}
 */
export function collectStaticModulePreloads(entryJs, jsChunksMap) {
  if (!entryJs || !(jsChunksMap instanceof Map) || jsChunksMap.size === 0) {
    return [];
  }

  const visited = new Set();
  const queue = [{ code: String(entryJs), baseDir: "" }];

  while (queue.length > 0) {
    const { code, baseDir } = queue.shift();
    for (const match of code.matchAll(STATIC_ESM_IMPORT_RE)) {
      const specifier = match[1] || match[2] || match[3];
      if (!specifier || !specifier.startsWith(".")) continue;
      const resolved = path.posix.normalize(baseDir ? path.posix.join(baseDir, specifier) : specifier);
      if (!resolved.startsWith("assets/") || !resolved.endsWith(".js")) continue;
      if (!jsChunksMap.has(resolved) || visited.has(resolved)) continue;
      visited.add(resolved);
      queue.push({ code: String(jsChunksMap.get(resolved) || ""), baseDir: path.posix.dirname(resolved) });
    }
  }

  return [...visited].sort().map((key) => `/${key}`);
}

/**
 * Injects `<link rel="modulepreload" href="...">` tags right before `</head>`.
 *
 * @param {string} html
 * @param {string[]} preloadHrefs
 * @returns {string}
 */
export function injectModulePreloads(html, preloadHrefs) {
  if (!html || !Array.isArray(preloadHrefs) || preloadHrefs.length === 0) {
    return html;
  }
  const tags = preloadHrefs.map((href) => `<link rel="modulepreload" href="${href}">`).join("");
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${tags}</head>`);
  }
  return `${tags}${html}`;
}

/**
 * Minifies active HTML safely without external dependencies:
 * - Normalizes CRLF/CR line endings to LF.
 * - Preserves <script>, <style>, <pre>, and <textarea> blocks verbatim.
 * - Strips HTML comments outside protected blocks.
 * - Preserves all tag attribute values verbatim while collapsing inter-tag
 *   whitespace and normalizing multi-line text-node indentation.
 *
 * @param {string} rawHtml
 * @returns {string}
 */
export function minifyHtml(rawHtml) {
  const normalized = String(rawHtml || "").replace(/\r\n?/g, "\n");
  const protectedBlocks = [];

  const withPlaceholders = normalized.replace(PROTECTED_HTML_BLOCK_RE, (match) => {
    const idx = protectedBlocks.length;
    protectedBlocks.push(match);
    return `\u0000HTML_PROTECTED_BLOCK_${idx}\u0000`;
  });

  const minified = withPlaceholders
    .replace(HTML_TOKEN_RE, (token) => {
      if (token.startsWith("<!--")) {
        return "";
      }
      if (token.startsWith("<")) {
        return token;
      }
      if (/^\s*$/.test(token)) {
        return token.includes("\n") ? "" : " ";
      }
      let out = token.replace(/[ \t]*\n[ \t]*/g, " ").replace(/[ \t]{2,}/g, " ");
      if (/^\s*\n/.test(token)) {
        out = out.trimStart();
      }
      if (/\n\s*$/.test(token)) {
        out = out.trimEnd();
      }
      return out;
    })
    .trim();

  // biome-ignore lint/suspicious/noControlCharactersInRegex: NUL sentinel delimits protected HTML blocks during minification
  return minified.replace(/\u0000HTML_PROTECTED_BLOCK_(\d+)\u0000/g, (_, idx) => protectedBlocks[Number(idx)]);
}

async function main() {
  const ROOT_DIR = process.cwd();
  const WEB_DIR = path.join(ROOT_DIR, "web");
  const SERVER_DIR = path.join(ROOT_DIR, "server");
  const UI_JS_FILE = path.join(SERVER_DIR, "src", "ui.js");
  const UI_FONTS_JS_FILE = path.join(SERVER_DIR, "src", "ui-fonts.js");
  const isCheck = process.argv.includes("--check");
  const driftedFiles = [];

  const buildScript = path.join(ROOT_DIR, "scripts", "build-ui.mjs");
  const srcEntry = path.join(WEB_DIR, "src", "main.js");
  const htmlPath = path.join(WEB_DIR, "index.html");
  const cssPath = path.join(WEB_DIR, "style.css");
  const jsPath = path.join(WEB_DIR, "app.js");
  const pipelineDocsPath = path.join(ROOT_DIR, "docs", "pipeline_explorer.html");
  const pipelineWebPath = path.join(WEB_DIR, "pipeline_explorer.html");
  const tokensPath = path.join(ROOT_DIR, "shared", "design-tokens.json");

  let expectedRawCss = null;
  if (fs.existsSync(tokensPath)) {
    if (isCheck) {
      const tokenResult = generateTokens.syncDesignTokens({ rootDir: ROOT_DIR, check: true });
      if (tokenResult && !tokenResult.inSync) {
        for (const relPath of tokenResult.outOfSync || []) {
          driftedFiles.push(relPath);
        }
        if (
          fs.existsSync(cssPath) &&
          typeof generateTokens.loadDesignTokens === "function" &&
          typeof generateTokens.generateWebTokensCss === "function" &&
          typeof generateTokens.applyWebTokensToStyleCss === "function"
        ) {
          const tokens = generateTokens.loadDesignTokens(ROOT_DIR);
          const currentCss = fs.readFileSync(cssPath, "utf-8");
          expectedRawCss = generateTokens.applyWebTokensToStyleCss(
            currentCss,
            generateTokens.generateWebTokensCss(tokens)
          );
        }
      }
    } else {
      generateTokens.syncDesignTokens({ rootDir: ROOT_DIR });
    }
  }

  let esbuild;
  try {
    const mod = await import("esbuild");
    esbuild = mod.default || mod;
  } catch (err) {
    console.error(
      '❌ Required build dependency "esbuild" is unavailable. Run `npm ci --workspaces=false` (or `npm install`) before syncing UI assets.'
    );
    if (err?.message) {
      console.error(`   Details: ${err.message}`);
    }
    process.exit(1);
  }

  let expectedJs = null;
  let expectedChunks = null;
  if (fs.existsSync(srcEntry) && fs.existsSync(buildScript)) {
    if (isCheck) {
      try {
        const buildMod = await import(pathToFileURL(buildScript).href);
        if (typeof buildMod.bundleWebApp === "function") {
          const bundled = await buildMod.bundleWebApp({
            rootDir: ROOT_DIR,
            esbuild,
            debugSourcemaps: false,
            logLevel: "warning"
          });
          if (!bundled.skipped) {
            expectedJs = bundled.code;
            expectedChunks = bundled.chunks || new Map();
            const currentJs = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, "utf-8").replace(/\r\n/g, "\n") : null;
            if (currentJs !== expectedJs.replace(/\r\n/g, "\n")) {
              driftedFiles.push("web/app.js");
            }
            const diskChunks =
              typeof buildMod.listDiskAssetChunks === "function" ? buildMod.listDiskAssetChunks(ROOT_DIR) : new Map();
            for (const [relKey, chunkCode] of expectedChunks.entries()) {
              const diskChunk = diskChunks.get(relKey);
              if (diskChunk === undefined || diskChunk.replace(/\r\n/g, "\n") !== chunkCode.replace(/\r\n/g, "\n")) {
                driftedFiles.push(`web/${relKey}`);
              }
            }
            for (const diskKey of diskChunks.keys()) {
              if (!expectedChunks.has(diskKey)) {
                driftedFiles.push(`web/${diskKey}`);
              }
            }
          }
        } else {
          const { execSync } = await import("node:child_process");
          execSync("node scripts/build-ui.mjs --check", { cwd: ROOT_DIR, stdio: "inherit" });
        }
      } catch (err) {
        console.error("❌ Failed to compile web/src:", err.message);
        process.exit(1);
      }
    } else {
      const { execSync } = await import("node:child_process");
      try {
        execSync("node scripts/build-ui.mjs", { cwd: ROOT_DIR, stdio: "inherit" });
      } catch (err) {
        console.error("❌ Failed to compile web/src:", err.message);
        process.exit(1);
      }
    }
  }

  if (!fs.existsSync(htmlPath) || !fs.existsSync(cssPath) || (expectedJs === null && !fs.existsSync(jsPath))) {
    console.error("❌ Missing required web asset files in web/ directory.");
    process.exit(1);
  }

  const rawHtml = minifyHtml(fs.readFileSync(htmlPath, "utf-8"));
  const rawCss = expectedRawCss !== null ? expectedRawCss : fs.readFileSync(cssPath, "utf-8");
  let css;
  try {
    const transformed = await esbuild.transform(rawCss, {
      loader: "css",
      minify: true
    });
    css = transformed.code;
  } catch (err) {
    console.error(
      `❌ Failed to minify web/style.css with esbuild (ensure dependencies are installed via \`npm ci --workspaces=false\`): ${err?.message || err}`
    );
    process.exit(1);
  }
  const js = expectedJs !== null ? expectedJs : fs.readFileSync(jsPath, "utf-8");

  function readAssetChunksFromDisk() {
    const assetsDir = path.join(WEB_DIR, "assets");
    const result = new Map();
    if (!fs.existsSync(assetsDir)) return result;
    for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
      const absPath = path.join(assetsDir, entry.name);
      result.set(`assets/${entry.name}`, fs.readFileSync(absPath, "utf-8"));
    }
    return result;
  }

  const jsChunksMap = expectedChunks !== null ? expectedChunks : readAssetChunksFromDisk();
  const modulePreloadHrefs = collectStaticModulePreloads(js, jsChunksMap);
  const html = injectModulePreloads(rawHtml, modulePreloadHrefs);

  function readFontAssetsFromDisk() {
    const fontsDir = path.join(WEB_DIR, "fonts");
    const result = new Map();
    if (!fs.existsSync(fontsDir)) return result;
    for (const entry of fs.readdirSync(fontsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".woff2")) continue;
      const absPath = path.join(fontsDir, entry.name);
      result.set(`fonts/${entry.name}`, fs.readFileSync(absPath));
    }
    return result;
  }

  const fontAssetsMap = readFontAssetsFromDisk();

  let pipelineHtml = "";
  if (fs.existsSync(pipelineDocsPath)) {
    pipelineHtml = fs.readFileSync(pipelineDocsPath, "utf-8").replace(/\r\n/g, "\n");
    if (isCheck) {
      const currentPipelineHtml = fs.existsSync(pipelineWebPath)
        ? fs.readFileSync(pipelineWebPath, "utf-8").replace(/\r\n/g, "\n")
        : null;
      if (currentPipelineHtml !== pipelineHtml) {
        driftedFiles.push("web/pipeline_explorer.html");
      }
    } else {
      fs.writeFileSync(pipelineWebPath, pipelineHtml, "utf-8");
    }
  } else if (fs.existsSync(pipelineWebPath)) {
    pipelineHtml = fs.readFileSync(pipelineWebPath, "utf-8").replace(/\r\n/g, "\n");
  }

  function computeStrongEtag(data) {
    const digest = createHash("sha256").update(data).digest("hex").slice(0, 32);
    return `"${digest}"`;
  }

  const htmlEtag = computeStrongEtag(html);
  const cssEtag = computeStrongEtag(css);
  const jsEtag = computeStrongEtag(js);
  const pipelineEtag = computeStrongEtag(pipelineHtml);

  const uiJsChunksObj = {};
  for (const key of [...jsChunksMap.keys()].sort()) {
    const body = jsChunksMap.get(key);
    uiJsChunksObj[key] = {
      body,
      etag: computeStrongEtag(body)
    };
  }

  const uiFontAssetsObj = {};
  for (const key of [...fontAssetsMap.keys()].sort()) {
    const buf = fontAssetsMap.get(key);
    uiFontAssetsObj[key] = {
      bodyBase64: buf.toString("base64"),
      etag: computeStrongEtag(buf)
    };
  }

  const banner = `// server/src/ui.js\n// Auto-synchronized from web/ and docs/ by scripts/sync-ui.mjs.\n// Do NOT edit directly; update source files and run npm run build:ui.\n\n`;

  const content = [
    banner,
    `export const HTML_PAGE_ETAG = ${JSON.stringify(htmlEtag)};\n`,
    `export const CSS_PAGE_ETAG = ${JSON.stringify(cssEtag)};\n`,
    `export const JS_PAGE_ETAG = ${JSON.stringify(jsEtag)};\n`,
    `export const PIPELINE_EXPLORER_PAGE_ETAG = ${JSON.stringify(pipelineEtag)};\n\n`,
    `export const HTML_PAGE = ${JSON.stringify(html)};\n\n`,
    `export const CSS_PAGE = ${JSON.stringify(css)};\n\n`,
    `export const JS_PAGE = ${JSON.stringify(js)};\n\n`,
    `export const UI_JS_CHUNKS = ${JSON.stringify(uiJsChunksObj)};\n\n`,
    `export const PIPELINE_EXPLORER_PAGE = ${JSON.stringify(pipelineHtml)};\n`
  ].join("");

  const fontsBanner = `// server/src/ui-fonts.js\n// Auto-synchronized from web/fonts/ by scripts/sync-ui.mjs.\n// Do NOT edit directly; update web/fonts/ and run npm run build:ui.\n\n`;
  const fontsContent = `${fontsBanner}export default ${JSON.stringify(uiFontAssetsObj)};\n`;
  const hasFontAssets = fontAssetsMap.size > 0;

  if (isCheck) {
    const currentUiJs = fs.existsSync(UI_JS_FILE) ? fs.readFileSync(UI_JS_FILE, "utf-8").replace(/\r\n/g, "\n") : null;
    if (currentUiJs !== content.replace(/\r\n/g, "\n")) {
      driftedFiles.push("server/src/ui.js");
    }

    if (hasFontAssets || fs.existsSync(UI_FONTS_JS_FILE)) {
      const currentFontsJs = fs.existsSync(UI_FONTS_JS_FILE)
        ? fs.readFileSync(UI_FONTS_JS_FILE, "utf-8").replace(/\r\n/g, "\n")
        : null;
      if (currentFontsJs !== fontsContent.replace(/\r\n/g, "\n")) {
        driftedFiles.push("server/src/ui-fonts.js");
      }
    }

    if (driftedFiles.length > 0) {
      console.error("❌ Generated UI files are out of sync:");
      for (const relPath of driftedFiles) {
        console.error(`  - ${relPath}`);
      }
      console.error("Run `npm run build:ui` and commit the updated files.");
      process.exit(1);
    }

    console.log("✓ All generated UI files are in sync.");
  } else {
    fs.writeFileSync(UI_JS_FILE, content, "utf-8");
    if (hasFontAssets || fs.existsSync(UI_FONTS_JS_FILE)) {
      fs.writeFileSync(UI_FONTS_JS_FILE, fontsContent, "utf-8");
    }
    console.log(`✓ Synchronized web/ into server/src/ui.js (${(content.length / 1024).toFixed(1)} KB)`);
  }
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMainModule) {
  await main();
}
