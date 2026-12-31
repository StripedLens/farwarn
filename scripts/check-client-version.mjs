#!/usr/bin/env node
// scripts/check-client-version.mjs
// Verifies that client/pubspec.yaml declares valid SemVer X.Y.Z+N syntax and matches
// fallback defaults in client/lib/services/update_service.dart (APP_VERSION / APP_BUILD).
// Root version.json remains intentionally independent (scoped to Web, Worker, and MCP).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUBSPEC_VERSION_LINE_RE = /^version:\s*(.+?)\s*$/m;
const STRICT_PUBSPEC_SEMVER_RE = /^([0-9]+\.[0-9]+\.[0-9]+)\+([0-9]+)$/;
const UPDATE_SERVICE_VERSION_RE =
  /String\.fromEnvironment\(\s*['"]APP_VERSION['"]\s*,\s*defaultValue:\s*['"]([^'"]+)['"]\s*\)/;
const UPDATE_SERVICE_BUILD_RE = /int\.fromEnvironment\(\s*['"]APP_BUILD['"]\s*,\s*defaultValue:\s*([0-9]+)\s*\)/;
const README_BUILD_NAME_RE = /--build-name="([^"]+)"/;
const README_BUILD_NUMBER_RE = /--build-number="([0-9]+)"/;
const README_DART_DEFINE_VERSION_RE = /--dart-define="APP_VERSION=([^"]+)"/;
const README_DART_DEFINE_BUILD_RE = /--dart-define="APP_BUILD=([0-9]+)"/;
const README_FALLBACK_RE = /defaulting to `([^`]+)` and `([0-9]+)` in `client\/lib\/services\/update_service\.dart`/;

/**
 * Parses Android release build flags and UpdateService fallback notes from client/README.md.
 *
 * @param {string} readmeContent
 * @returns {{ buildName: string, buildNumber: number, dartDefineVersion: string, dartDefineBuild: number, fallbackVersion: string, fallbackBuild: number }}
 */
export function parseClientReadmeVersions(readmeContent) {
  const text = String(readmeContent || "");
  const buildNameMatch = text.match(README_BUILD_NAME_RE);
  if (!buildNameMatch) {
    throw new Error('client/README.md is missing Android release example flag --build-name="X.Y.Z".');
  }

  const buildNumberMatch = text.match(README_BUILD_NUMBER_RE);
  if (!buildNumberMatch) {
    throw new Error('client/README.md is missing Android release example flag --build-number="N".');
  }

  const dartDefineVersionMatch = text.match(README_DART_DEFINE_VERSION_RE);
  if (!dartDefineVersionMatch) {
    throw new Error('client/README.md is missing Android release example flag --dart-define="APP_VERSION=X.Y.Z".');
  }

  const dartDefineBuildMatch = text.match(README_DART_DEFINE_BUILD_RE);
  if (!dartDefineBuildMatch) {
    throw new Error('client/README.md is missing Android release example flag --dart-define="APP_BUILD=N".');
  }

  const fallbackMatch = text.match(README_FALLBACK_RE);
  if (!fallbackMatch) {
    throw new Error(
      "client/README.md is missing UpdateService fallback note (`defaulting to `X.Y.Z` and `N` in `client/lib/services/update_service.dart``)."
    );
  }

  return {
    buildName: buildNameMatch[1].trim(),
    buildNumber: Number.parseInt(buildNumberMatch[1], 10),
    dartDefineVersion: dartDefineVersionMatch[1].trim(),
    dartDefineBuild: Number.parseInt(dartDefineBuildMatch[1], 10),
    fallbackVersion: fallbackMatch[1].trim(),
    fallbackBuild: Number.parseInt(fallbackMatch[2], 10)
  };
}

/**
 * Parses and validates `version: X.Y.Z+N` from client/pubspec.yaml content.
 *
 * @param {string} pubspecContent
 * @returns {{ raw: string, version: string, build: number, tag: string }}
 */
export function parsePubspecVersion(pubspecContent) {
  const text = String(pubspecContent || "");
  const lineMatch = text.match(PUBSPEC_VERSION_LINE_RE);
  if (!lineMatch) {
    throw new Error("client/pubspec.yaml is missing a top-level 'version: X.Y.Z+N' declaration.");
  }

  const cleaned = lineMatch[1]
    .replace(/\s+#.*$/, "")
    .replace(/^["']|["']$/g, "")
    .trim();

  const semverMatch = cleaned.match(STRICT_PUBSPEC_SEMVER_RE);
  if (!semverMatch) {
    throw new Error(
      `client/pubspec.yaml has invalid version '${cleaned}'. Expected strict SemVer + build format 'X.Y.Z+N' (for example: 2.0.2+3).`
    );
  }

  const version = semverMatch[1];
  const build = Number.parseInt(semverMatch[2], 10);
  if (!Number.isSafeInteger(build) || build < 1) {
    throw new Error(`client/pubspec.yaml build number must be a positive integer >= 1 (got '${semverMatch[2]}').`);
  }

  return {
    raw: cleaned,
    version,
    build,
    tag: `v${version}`
  };
}

/**
 * Parses APP_VERSION and APP_BUILD fallback defaults from client/lib/services/update_service.dart.
 *
 * @param {string} updateServiceContent
 * @returns {{ version: string, build: number }}
 */
export function parseUpdateServiceFallback(updateServiceContent) {
  const text = String(updateServiceContent || "");
  const versionMatch = text.match(UPDATE_SERVICE_VERSION_RE);
  if (!versionMatch) {
    throw new Error(
      "client/lib/services/update_service.dart is missing String.fromEnvironment('APP_VERSION', defaultValue: '...')."
    );
  }

  const buildMatch = text.match(UPDATE_SERVICE_BUILD_RE);
  if (!buildMatch) {
    throw new Error(
      "client/lib/services/update_service.dart is missing int.fromEnvironment('APP_BUILD', defaultValue: N)."
    );
  }

  const version = versionMatch[1].trim();
  const build = Number.parseInt(buildMatch[1], 10);
  if (!Number.isSafeInteger(build) || build < 1) {
    throw new Error(
      `client/lib/services/update_service.dart APP_BUILD defaultValue must be a positive integer >= 1 (got '${buildMatch[1]}').`
    );
  }

  return { version, build };
}

/**
 * Checks client/pubspec.yaml version syntax and parity with UpdateService fallback defaults
 * and client/README.md release build examples.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {{ ok: boolean, pubspec: { raw: string, version: string, build: number, tag: string } | null, fallback: { version: string, build: number } | null, readme: { buildName: string, buildNumber: number, dartDefineVersion: string, dartDefineBuild: number, fallbackVersion: string, fallbackBuild: number } | null, errors: string[] }}
 */
export function checkClientVersionParity(rootDir = process.cwd()) {
  const errors = [];
  const pubspecPath = path.join(rootDir, "client", "pubspec.yaml");
  const updateServicePath = path.join(rootDir, "client", "lib", "services", "update_service.dart");
  const clientReadmePath = path.join(rootDir, "client", "README.md");

  let pubspec = null;
  let fallback = null;
  let readme = null;

  if (!fs.existsSync(pubspecPath)) {
    errors.push(`Missing required manifest: ${path.relative(rootDir, pubspecPath)}`);
  } else {
    try {
      pubspec = parsePubspecVersion(fs.readFileSync(pubspecPath, "utf8"));
    } catch (err) {
      errors.push(err.message);
    }
  }

  if (!fs.existsSync(updateServicePath)) {
    errors.push(`Missing required Dart source: ${path.relative(rootDir, updateServicePath)}`);
  } else {
    try {
      fallback = parseUpdateServiceFallback(fs.readFileSync(updateServicePath, "utf8"));
    } catch (err) {
      errors.push(err.message);
    }
  }

  if (fs.existsSync(clientReadmePath)) {
    try {
      readme = parseClientReadmeVersions(fs.readFileSync(clientReadmePath, "utf8"));
    } catch (err) {
      errors.push(err.message);
    }
  }

  if (pubspec && fallback) {
    if (fallback.version !== pubspec.version) {
      errors.push(
        `Version drift: client/pubspec.yaml declares version '${pubspec.version}' (${pubspec.raw}), but client/lib/services/update_service.dart APP_VERSION defaultValue is '${fallback.version}'.`
      );
    }
    if (fallback.build !== pubspec.build) {
      errors.push(
        `Build number drift: client/pubspec.yaml declares build '${pubspec.build}' (${pubspec.raw}), but client/lib/services/update_service.dart APP_BUILD defaultValue is '${fallback.build}'.`
      );
    }
  }

  if (pubspec && readme) {
    if (readme.buildName !== pubspec.version) {
      errors.push(
        `README version drift: client/pubspec.yaml declares version '${pubspec.version}', but client/README.md --build-name is '${readme.buildName}'.`
      );
    }
    if (readme.buildNumber !== pubspec.build) {
      errors.push(
        `README build number drift: client/pubspec.yaml declares build '${pubspec.build}', but client/README.md --build-number is '${readme.buildNumber}'.`
      );
    }
    if (readme.dartDefineVersion !== pubspec.version) {
      errors.push(
        `README version drift: client/pubspec.yaml declares version '${pubspec.version}', but client/README.md --dart-define APP_VERSION is '${readme.dartDefineVersion}'.`
      );
    }
    if (readme.dartDefineBuild !== pubspec.build) {
      errors.push(
        `README build number drift: client/pubspec.yaml declares build '${pubspec.build}', but client/README.md --dart-define APP_BUILD is '${readme.dartDefineBuild}'.`
      );
    }
    if (readme.fallbackVersion !== pubspec.version) {
      errors.push(
        `README fallback version drift: client/pubspec.yaml declares version '${pubspec.version}', but client/README.md UpdateService fallback note lists '${readme.fallbackVersion}'.`
      );
    }
    if (readme.fallbackBuild !== pubspec.build) {
      errors.push(
        `README fallback build number drift: client/pubspec.yaml declares build '${pubspec.build}', but client/README.md UpdateService fallback note lists '${readme.fallbackBuild}'.`
      );
    }
  }

  return {
    ok: errors.length === 0,
    pubspec,
    fallback,
    readme,
    errors
  };
}

function main() {
  const result = checkClientVersionParity(process.cwd());
  if (!result.ok) {
    console.error("\x1b[31m✖ Flutter client version parity check failed:\x1b[0m");
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const readmeSuffix = result.readme ? " and client/README.md build examples" : "";
  console.log(
    `\x1b[32m✓ Client version parity passed: client/pubspec.yaml (${result.pubspec.raw}, tag ${result.pubspec.tag}) matches update_service.dart fallbacks (APP_VERSION=${result.fallback.version}, APP_BUILD=${result.fallback.build})${readmeSuffix}.\x1b[0m`
  );
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
