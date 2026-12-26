#!/usr/bin/env node
// scripts/build-ui.mjs
// Microsecond ESBuild bundler compiling web/src/main.js into web/app.js.

import esbuild from "esbuild";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

const BANNER = [
  "// web/app.js",
  "// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).",
  "// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`."
].join("\n");

function toPosixRelative(rootDir, absPath) {
  return path.relative(rootDir, absPath).split(path.sep).join("/");
}

export function listDiskAssetChunks(rootDir = process.cwd()) {
  const assetsDir = path.join(rootDir, "web", "assets");
  if (!fs.existsSync(assetsDir)) return new Map();
  const entries = fs.readdirSync(assetsDir, { withFileTypes: true });
  const result = new Map();
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
    const absPath = path.join(assetsDir, entry.name);
    result.set(`assets/${entry.name}`, fs.readFileSync(absPath, "utf8"));
  }
  return result;
}

export async function bundleWebApp({
  rootDir = process.cwd(),
  esbuild: esbuildMod = esbuild,
  debugSourcemaps = false,
  logLevel = "info"
} = {}) {
  const webDir = path.join(rootDir, "web");
  const entryFile = path.join(webDir, "src", "main.js");
  const outFile = path.join(webDir, "app.js");

  if (!fs.existsSync(entryFile)) {
    return { skipped: true, entryFile, outFile, outputFiles: [], code: null, chunks: new Map() };
  }

  const result = await esbuildMod.build({
    entryPoints: { app: entryFile },
    bundle: true,
    minify: true,
    outdir: webDir,
    format: "esm",
    splitting: true,
    chunkNames: "assets/[name]-[hash]",
    target: ["es2022"],
    sourcemap: debugSourcemaps,
    banner: { js: BANNER },
    logLevel,
    legalComments: "inline",
    write: false
  });

  const resolvedOutFile = path.resolve(outFile);
  const resolvedWebDir = path.resolve(webDir);
  const mainOutput =
    result.outputFiles.find((file) => path.resolve(file.path) === resolvedOutFile) || result.outputFiles[0];
  const code = mainOutput ? (mainOutput.text ?? Buffer.from(mainOutput.contents).toString("utf8")) : "";

  const chunks = new Map();
  for (const file of result.outputFiles) {
    const absPath = path.resolve(file.path);
    if (absPath === resolvedOutFile) continue;
    const relFromWeb = toPosixRelative(resolvedWebDir, absPath);
    if (relFromWeb.startsWith("assets/") && relFromWeb.endsWith(".js")) {
      const text = file.text ?? Buffer.from(file.contents).toString("utf8");
      chunks.set(relFromWeb, text);
    }
  }

  return {
    skipped: false,
    entryFile,
    outFile,
    outputFiles: result.outputFiles,
    code,
    chunks
  };
}

function writeFileWithFallback(filePath, contents) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  try {
    fs.writeFileSync(filePath, contents);
  } catch {
    const tmpPath = path.join(os.tmpdir(), `${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
    try {
      fs.writeFileSync(tmpPath, contents);
      try {
        fs.renameSync(tmpPath, filePath);
      } catch {
        fs.copyFileSync(tmpPath, filePath);
      }
    } finally {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // Ignore cleanup failures for temporary fallback files
      }
    }
  }
}

async function main() {
  const rootDir = process.cwd();
  const isCheck = process.argv.includes("--check");
  const startTime = performance.now();
  const debugSourcemaps = !isCheck && /^(1|true|yes)$/i.test(String(process.env.DEBUG_SOURCEMAPS || "").trim());

  try {
    const bundled = await bundleWebApp({
      rootDir,
      debugSourcemaps,
      logLevel: isCheck ? "warning" : "info"
    });

    if (bundled.skipped) {
      console.log("ℹ️  web/src/main.js does not exist yet. Skipping bundle step.");
      process.exit(0);
    }

    if (isCheck) {
      const drifted = [];
      const currentCode = fs.existsSync(bundled.outFile)
        ? fs.readFileSync(bundled.outFile, "utf8").replace(/\r\n/g, "\n")
        : null;
      const expectedCode = bundled.code.replace(/\r\n/g, "\n");
      if (currentCode !== expectedCode) {
        drifted.push("web/app.js");
      }

      const diskChunks = listDiskAssetChunks(rootDir);
      for (const [relKey, expectedChunk] of bundled.chunks.entries()) {
        const diskChunk = diskChunks.get(relKey);
        if (diskChunk === undefined || diskChunk.replace(/\r\n/g, "\n") !== expectedChunk.replace(/\r\n/g, "\n")) {
          drifted.push(`web/${relKey}`);
        }
      }
      for (const diskKey of diskChunks.keys()) {
        if (!bundled.chunks.has(diskKey)) {
          drifted.push(`web/${diskKey}`);
        }
      }

      if (drifted.length > 0) {
        console.error(`❌ Generated JS bundle is out of sync (${drifted.join(", ")}). Run \`npm run build:ui\`.`);
        process.exit(1);
      }
      console.log("✓ web/app.js and web/assets/ chunks are up to date.");
      return;
    }

    const expectedPaths = new Set();
    for (const file of bundled.outputFiles) {
      const absPath = path.resolve(file.path);
      expectedPaths.add(absPath);
      writeFileWithFallback(absPath, file.contents);
    }

    // Prune stale generated chunk and sourcemap files under web/assets/
    const assetsDir = path.join(rootDir, "web", "assets");
    if (fs.existsSync(assetsDir)) {
      for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        if (!entry.name.endsWith(".js") && !entry.name.endsWith(".js.map")) continue;
        const absPath = path.resolve(assetsDir, entry.name);
        if (!expectedPaths.has(absPath)) {
          try {
            fs.unlinkSync(absPath);
          } catch {
            // Ignore cleanup failures for stale chunk files
          }
        }
      }
    }

    const mapFile = `${bundled.outFile}.map`;
    if (!debugSourcemaps && fs.existsSync(mapFile)) {
      try {
        fs.unlinkSync(mapFile);
      } catch {
        // Ignore cleanup failures for stale local sourcemap files
      }
    }

    const durationMs = (performance.now() - startTime).toFixed(1);
    const sizeKb = (fs.statSync(bundled.outFile).size / 1024).toFixed(1);
    const chunkCount = bundled.chunks.size;
    console.log(
      `✓ Built web/app.js in ${durationMs}ms (${sizeKb} KB, ${chunkCount} lazy chunk${chunkCount === 1 ? "" : "s"}${debugSourcemaps ? ", sourcemaps enabled" : ", minified"})`
    );
  } catch (err) {
    console.error("❌ ESBuild failed:", err.message);
    process.exit(1);
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  await main();
}
