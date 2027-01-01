# AGENTS.md — Agent & Local Verification Instructions

This repository is a monorepo containing the Node.js / Cloudflare Workers backend (`server/`), Web Command Center (`web/`), MCP server (`mcp/`), and cross-platform Flutter client (`client/`).

## Prerequisites & Dependency Installation

- **Node.js**: `>= 26.0.0` (pinned in `.node-version`; required for native `node:sqlite`, `node:test`, and Web Crypto).
- **Flutter / Dart (`client/`)**: Pinned Flutter SDK version in `client/.fvmrc` (`3.50.1`, `stable` channel; `client/pubspec.yaml` supports Dart `>= 3.2.0 < 4.0.0`, Flutter `>= 3.16.0`, lockfile floor Flutter `>= 3.47.0` / Dart `>= 3.13.0 < 4.0.0`). Use a direct Flutter installation matching `client/.fvmrc` or optional FVM (`fvm use`).
- **Install development & build dependencies** before linting, formatting, building UI assets, or running verification:
  - **Local development**: `npm install` installs workspace dependencies and automatically sets up Husky pre-commit hooks via the `prepare` script.
  - **CI & clean local parity**: `npm ci` performs a clean, reproducible install from `package-lock.json` across workspaces (including `wrangler` in `server/` for dry-run bundle checks and deployments).
  - **Docker / root-only tooling**: `npm ci --workspaces=false` matches the reproducible Docker build in `Dockerfile` and installs root build/lint tooling (including `esbuild`, which is strictly required by `scripts/sync-ui.mjs`).

```bash
npm install
```

## Build, Verification & Release Commands

Run all commands from the repository root:

| Command | Purpose |
| :--- | :--- |
| `npm run verify` | Runs the full local verification pipeline (`scripts/verify.mjs`): Biome strict lint & format checks (`npm run lint`, `npm run format:check`), non-mutating UI sync check (`scripts/sync-ui.mjs --check`, covering `web/assets/*.js` and `server/src/ui-fonts.js`), handler, DOM ID, accessibility label (`scripts/audit-a11y-labels.mjs`), CSS, outbound-fetch, and GitHub Actions workflow timeout (`scripts/audit-workflow-timeouts.mjs`) audits, API docs audit (`npm run audit:api-docs`), env docs parity check (`npm run check:env-docs`), Flutter client version parity check (`npm run check:client-version`), repository hygiene & secret scan (`npm run lint:secrets`) plus Step 5b ruleset template validation (`validateRulesetTemplates`), all Node.js test suites (`scripts/run-tests.mjs`), and optional local `graft` rebuild if installed (skipped cleanly when `graft` is absent). |
| `npm run lint` | Runs Biome linter in strict mode (`biome lint --error-on-warnings`) across `server/src/`, `server/tests/`, `web/src/`, `web/tests/`, `scripts/`, and `mcp/` (excluding generated `web/app.js`, `web/assets/`, `server/src/ui.js`, and `server/src/ui-fonts.js`). |
| `npm run format:check` | Runs Biome formatter check (`biome format`) in strict mode; exits non-zero on formatting drift. |
| `npm run lint:secrets` | Runs `scripts/scan-secrets.mjs` to scan tracked/staged files for plaintext credentials and forbidden artifacts (`*.tmp`, `client/android/local.properties`, `server/wrangler.toml`, `.env`, `.dev.vars`, keystores, etc.). |
| `npm test` | Runs all discovered Node.js test suites (`server/tests/` and `web/tests/`) via `scripts/run-tests.mjs`. |
| `npm run build:ui` | Runs `scripts/sync-ui.mjs`: regenerates design tokens (`web/style.css` token block and `client/lib/design_tokens.g.dart`), bundles `web/src/main.js` -> `web/app.js` plus lazy ESM chunks in `web/assets/*.js`, syncs `docs/pipeline_explorer.html` -> `web/pipeline_explorer.html`, minifies `web/style.css` with `esbuild`, and writes `server/src/ui.js` (and `server/src/ui-fonts.js`) with SHA-256 ETags. Exits non-zero without modifying `server/src/ui.js` if `esbuild` is missing or bundling/minification fails. |
| `npm run check:ui` | Runs `scripts/sync-ui.mjs --check`: verifies in non-mutating mode that all generated UI outputs (`web/style.css`, `client/lib/design_tokens.g.dart`, `web/app.js`, `web/assets/*.js`, `web/pipeline_explorer.html`, `server/src/ui.js`, and `server/src/ui-fonts.js`) are in sync without modifying disk files. |
| `npm run check:client-version` | Runs `scripts/check-client-version.mjs`: verifies `client/pubspec.yaml` declares valid `X.Y.Z+N` syntax and matches `APP_VERSION` / `APP_BUILD` fallback defaults in `client/lib/services/update_service.dart` (it does not compare against `version.json`; `npm run version:bump` keeps both in step). |
| `node scripts/audit-target-size.mjs` | Runs the live Playwright + axe-core WCAG 2.2 SC 2.5.8 (`target-size`) regression audit across dark desktop views, dark modals, and light desktop views, verifying all 7 shared control classes render >= 24x24px without input text overlap. |
| `node scripts/verify.mjs --validate-rulesets` | Validates all checked-in `.github/rulesets/*.json` templates (JSON syntax, required fields `name`, `target`, `enforcement`, `conditions`, `rules`, and unique ruleset names). |
| `node scripts/verify.mjs --check-ruleset-drift` | Runs a read-only GitHub API drift check comparing `.github/rulesets/*.json` templates against live ruleset details (`target`, `enforcement`, `conditions.ref_name`, and `rules`), printing `gh api` remediation commands on drift (supports `--warn-only` for non-blocking local audits). |
| `npm run version:bump` | Runs `scripts/bump-version.mjs` to increment `version.json`, update version references (`web/index.html`, `web/app.js`, `web/src/constants.js`, `docs/pipeline_explorer.html`), set the matching Flutter version with the next build number (`client/pubspec.yaml`, `client/lib/services/update_service.dart`), and run `scripts/sync-ui.mjs`. Exits non-zero if UI sync fails. Commit the resulting changes before releasing. |
| `npx --workspace server wrangler deploy --dry-run --config wrangler.example.toml` | Validates the Cloudflare Worker bundle locally without credentials. |
| `npm run deploy` | Local Worker deployment (`scripts/deploy.mjs`). Verifies `server/wrangler.toml` exists, requires a **clean git working tree**, runs `npm run verify`, and then invokes `npx wrangler deploy`. Does **not** bump version files. |
| `npm --workspace server run deploy` | Runs `server/package.json`'s `predeploy` hook (`npm test`) before executing `wrangler deploy`. |

### Pre-Commit Guardrails (Husky)

On `git commit`, `.husky/pre-commit` automatically runs:
1. `lint-staged` — runs Biome strict lint and format checks on staged JavaScript/ESM files and runs `dart format --output=none --set-exit-if-changed` on staged Dart files under `client/lib/` and `client/test/` (excluding generated `client/lib/design_tokens.g.dart` so Node-only contributors running `npm run build:ui` do not need a local Dart SDK).
2. `node scripts/scan-secrets.mjs --staged` — scans staged paths and diffs and rejects plaintext credentials (such as `CLOUDFLARE_API_TOKEN` assignments, `cfat_` tokens, API keys, and private keys), `*.tmp` files, `client/android/local.properties`, and other forbidden local artifacts.

## Secrets & Local Configuration

- Never commit plaintext credentials or `server/wrangler.toml`.
- For Cloudflare Workers production secrets, use `wrangler secret put <SECRET_NAME>`.
- For standalone Node.js / Docker configuration, use gitignored `.env` (bootstrapped from `.env.example`).

## Generated Files

- Do **not** edit generated outputs directly: `web/style.css` (generated design tokens block), `client/lib/design_tokens.g.dart`, `web/app.js`, `web/assets/*.js` (lazy ESM chunks under `web/assets/`), `web/pipeline_explorer.html`, `server/src/ui.js`, and `server/src/ui-fonts.js`. Edit source files under `shared/design-tokens.json`, `web/src/`, `web/index.html`, `web/style.css` (non-token styles), or `docs/pipeline_explorer.html` and regenerate with `npm run build:ui`.
- `web/app.js`, `web/assets/`, `server/src/ui.js`, and `server/src/ui-fonts.js` are excluded from Biome in `biome.json`.

## Local Verification Commands (CI Parity)

Before pushing changes or opening a pull request, run the exact verification commands executed by the three jobs in `.github/workflows/ci.yml` (`server-and-web`, `flutter-client`, and `docker-build`):

### 1. Server & Web (`server-and-web`, Node 26)

```bash
# Install dependencies cleanly (npm ci --workspaces=false also works for Docker parity)
npm ci

# Run the full verification suite executed directly by the `server-and-web` CI job
# (Biome lint/format, `scripts/sync-ui.mjs --check` including `web/assets/*.js` and `server/src/ui-fonts.js`,
# DOM/handler/a11y-labels (`audit-a11y-labels.mjs`)/CSS/outbound-fetch/workflow-timeout/API-docs/env-docs/client-version audits,
# `npm run lint:secrets`, Step 5b `validateRulesetTemplates`, and all Node.js test suites via `npm test`)
npm run verify

# Validate the Cloudflare Worker bundle without credentials
npx --workspace server wrangler deploy --dry-run --config wrangler.example.toml

# Run the live Playwright + axe-core WCAG 2.2 SC 2.5.8 target-size audit
npm install --no-save --prefix /tmp/pw-a11y playwright@1.66.1 axe-core@4.14.1
/tmp/pw-a11y/node_modules/.bin/playwright install chromium
PW_A11Y_PREFIX=/tmp/pw-a11y node scripts/audit-target-size.mjs
```

For fast targeted iteration during development, you can also run `npm run check:ui` (non-mutating UI sync check covering `web/style.css`, `client/lib/design_tokens.g.dart`, `web/app.js`, `web/assets/*.js`, `web/pipeline_explorer.html`, `server/src/ui.js`, and `server/src/ui-fonts.js`) or `npm test` individually before running `npm run verify`.

### 2. Flutter Client (`flutter-client`, `client/`)

Match the pinned Flutter SDK version in `client/.fvmrc` (used by CI and Android releases via `.github/actions/setup-flutter`; works with either a direct Flutter install or optional FVM):

```bash
cd client

# Verify local Flutter SDK matches client/.fvmrc
flutter --version

# Fetch Dart/Flutter dependencies
flutter pub get

# Check canonical Dart formatting (must exit 0; run `dart format lib test` to auto-format)
dart format --output=none --set-exit-if-changed lib test

# Run strict static analysis (must exit 0 with zero issues)
flutter analyze

# Run all Flutter unit and widget tests
flutter test
```

### 3. Docker Image Build (`docker-build`)

For local builds, run:

```bash
docker build -t nws-mission-control-alerts:ci .
```

In CI, the `docker-build` job in `.github/workflows/ci.yml` builds the same `nws-mission-control-alerts:ci` image using Docker Buildx with GitHub Actions layer caching (`cache-from: type=gha`, exporting `cache-to: type=gha,mode=max` on pushes to `main`).

The `docker-build` CI job also starts the built image and verifies `GET /api/health` responds with HTTP 200.

### Guidelines

- `flutter analyze` fails on analyzer **errors**, **warnings**, and **info** diagnostics (strict parity with CI).
- Do not disable lint rules in `client/analysis_options.yaml`, suppress analyzer warnings, or mask non-zero exit codes from `flutter analyze` or `flutter test`.
- `flutter test` runs the full unit and widget test suite in `client/test/`.

## Security & Governance Workflows

- **Main Branch Ruleset (`.github/rulesets/protect-main.json`)**: Protects `~DEFAULT_BRANCH` (`main`) with `bypass_actors: []`, `deletion`, `non_fast_forward`, and `required_status_checks` (`strict_required_status_checks_policy: false`) requiring all five unconditional GitHub Actions checks pinned to `integration_id: 15368`: `Server & Web (Node 26)`, `Flutter Client`, `Docker Image Build`, `Gitleaks Secret Scan`, and `Block Git PR Media & Verify Repo Hygiene`. The `pull_request` rule is intentionally omitted so the solo maintainer can keep `bypass_actors: []` while landing local fast-forward releases; to land a change locally, place the final merge commit on the pull request's branch, wait for all five checks to pass on that exact commit SHA, and fast-forward `main` to that commit (GitHub then marks the PR as merged). In an emergency, disable `enforcement` via GitHub **Settings → Rules → Rulesets** or `gh api --method PUT repos/StripedLens/farwarn/rulesets/<RULESET_ID>` (setting `enforcement` to `"disabled"`), noting that `.github/workflows/ruleset-drift-check.yml` will fail/alert until restored to `active` via Settings or `gh api --method PUT repos/StripedLens/farwarn/rulesets/<RULESET_ID> --input .github/rulesets/protect-main.json`.
- **Secret Scanning (`.github/workflows/secret-scan.yml`)**: Runs on every pull request, push to `main`, and manual `workflow_dispatch`. Executes pinned Gitleaks `v8.30.1` (SHA-256 verified) with `.gitleaks.toml` across full git history (`fetch-depth: 0`) and then runs `npm run lint:secrets` (`scripts/scan-secrets.mjs`).
- **Dependency Updates (`.github/dependabot.yml`)**: Schedules weekly grouped minor and patch update PRs for `github-actions` (`github-actions-minor-and-patch`), `docker` (`docker-minor-and-patch`), `npm` (`npm-minor-and-patch`), `pub` (`pub-minor-and-patch`), and `gradle` (`gradle-minor-and-patch`).
- **Code Ownership (`.github/CODEOWNERS`)**: Assigns `@theamazingaustin` as code owner on changes to `/.github/workflows/`, `/.gitleaks.toml`, `/.github/CODEOWNERS`, `/.github/rulesets/`, `/.github/dependabot.yml`, `/.husky/`, `/.gitignore`, `/.dockerignore`, `/biome.json`, `/client/analysis_options.yaml`, `/package.json`, and core verification/audit scripts under `/scripts/`. Because `.github/rulesets/protect-main.json` intentionally omits the `pull_request` rule, `.github/CODEOWNERS` remains advisory rather than merge-blocking on GitHub.

## Key Guardrails

- **Generated UI files**: Do **not** edit `web/style.css` (generated design tokens block), `client/lib/design_tokens.g.dart`, `web/app.js`, `web/assets/*.js`, `web/pipeline_explorer.html`, `server/src/ui.js`, or `server/src/ui-fonts.js` directly. Edit source files under `shared/design-tokens.json`, `web/src/`, `web/index.html`, `web/style.css` (non-token styles), or `docs/pipeline_explorer.html`, then run `npm run build:ui` and commit the regenerated outputs.
- **Strict checks**: Do not disable lint rules in `biome.json` or `client/analysis_options.yaml`, suppress analyzer warnings, or skip tests to make CI pass. Run `npm run verify` locally (which matches the `server-and-web` CI job, including Biome checks and `npm run lint:secrets`).
- **Workflows**: Keep `.github/workflows/ci.yml` free of top-level `paths` filters so all three status checks (`server-and-web`, `flutter-client`, and `docker-build`) always report on pull requests, and ensure every job in `.github/workflows/*.yml` declares an explicit integer `timeout-minutes` value (<= 60 minutes, enforced by `scripts/audit-workflow-timeouts.mjs` via `npm run verify`).
- **Android releases & version ownership**: `.github/workflows/release-android-apk.yml` triggers automated releases only on SemVer tags (`vX.Y.Z`) matching `client/pubspec.yaml` (`X.Y.Z+N`), defaults manual `workflow_dispatch` runs to `draft: true` (optional `prerelease`), and enforces both `dart format --output=none --set-exit-if-changed lib test` and `scripts/check-client-version.mjs` (`npm run check:client-version`) in its `verify` job before signing APKs. `npm run version:bump` updates `version.json`, `client/pubspec.yaml`, and the `client/lib/services/update_service.dart` fallbacks together; for an app-only release, edit the last two together. Verify with `npm run check:client-version` (or `npm run verify`).
