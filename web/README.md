# Web Command Center (`web/`)

The Web Command Center is authored as **59 native ES modules** under [`src/`](src/) and compiled via `esbuild` with ESM code splitting (`format: "esm"`, `splitting: true`, `chunkNames: "assets/[name]-[hash]"`) into [`app.js`](app.js) plus 20 lazy JavaScript chunks under [`assets/`](assets/).

> **Do NOT edit `web/app.js`, `web/assets/`, `web/pipeline_explorer.html`, `client/lib/design_tokens.g.dart`, `server/src/ui.js`, `server/src/ui-fonts.js`, or the generated design-token block in `web/style.css` directly.**  
> All are auto-generated build artifacts and will be overwritten on the next build. Edit [`shared/design-tokens.json`](../shared/design-tokens.json) for design tokens.

## Edit & Build Workflow

1. **Edit source files** in [`src/`](src/), [`shared/design-tokens.json`](../shared/design-tokens.json) (design tokens), [`index.html`](index.html), [`style.css`](style.css) (non-token rules outside the `/* BEGIN GENERATED DESIGN TOKENS ... */` block), or [`docs/pipeline_explorer.html`](../docs/pipeline_explorer.html).
2. **Rebuild & inline into the backend:**
   ```bash
   npm run build:ui
   ```
   This runs [`scripts/sync-ui.mjs`](../scripts/sync-ui.mjs), which executes:
   - [`scripts/generate-tokens.mjs`](../scripts/generate-tokens.mjs) — regenerates the CSS custom-property token block in [`web/style.css`](style.css) and [`client/lib/design_tokens.g.dart`](../client/lib/design_tokens.g.dart) from [`shared/design-tokens.json`](../shared/design-tokens.json).
   - [`scripts/build-ui.mjs`](../scripts/build-ui.mjs) — bundles and minifies `web/src/main.js` (`format: "esm"`, `splitting: true`, `chunkNames: "assets/[name]-[hash]"`, `target: ["es2022"]`) → `web/app.js` plus 20 lazy chunks in `web/assets/` with a generated-file warning banner (sourcemaps are opt-in via `DEBUG_SOURCEMAPS=1|true|yes`, and stale `web/app.js.map` / `web/assets/*.js.map` files are removed when disabled).
   - `minifyHtml()`, `collectStaticModulePreloads()` / `injectModulePreloads()`, & `esbuild.transform` — minifies [`web/index.html`](index.html) (preserving `<script>`, `<style>`, `<pre>`, and `<textarea>` verbatim), walks static ESM imports from `web/app.js` (skipping dynamic `import()` calls) to inject `<link rel="modulepreload">` tags before `</head>` in `HTML_PAGE`, minifies [`web/style.css`](style.css), syncs [`docs/pipeline_explorer.html`](../docs/pipeline_explorer.html) → [`web/pipeline_explorer.html`](pipeline_explorer.html), and inlines all assets, the 20 `web/assets/` chunks via `UI_JS_CHUNKS`, and 4 SHA-256 `*_ETAG` constants into [`server/src/ui.js`](../server/src/ui.js) (9 exports) plus `web/fonts/*.woff2` into [`server/src/ui-fonts.js`](../server/src/ui-fonts.js).
3. **Run tests & audits:**
   ```bash
   npm test          # Runs scripts/run-tests.mjs across 24 server/tests/ and all 38 Node-native web/tests/ suites (62 Node.js suites total)
   npm run verify    # Biome lint/format, non-mutating sync-ui.mjs --check, handler/DOM-ID/a11y-label/CSS/outbound-fetch/workflow-timeout/API-doc/env-doc/client-version/hygiene/ruleset audits, and scripts/run-tests.mjs
   ```

## Shared Primitives to Reuse

Before writing new UI or API code, reuse the shared primitives in `src/core/` and `src/auth/`:

- **HTTP & error handling:** [`src/core/api.js`](src/core/api.js) (`apiRequest`, `ApiError`, `formatApiError`), [`src/core/errorBanner.js`](src/core/errorBanner.js) (`renderInlineError`), and [`src/core/formValidation.js`](src/core/formValidation.js) (`setFieldError`, `clearFieldError`, `clearFormErrors`, `renderErrorSummary`).
- **Dialogs & modals:** [`src/core/dialogs.js`](src/core/dialogs.js) (`showConfirmDialog`, `showPromptDialog`, `showCopyTextDialog`) and [`src/core/modal.js`](src/core/modal.js) (`openModal`, `closeModal`, `#modal-import-progress` helpers).
- **Polling & geocoding:** [`src/core/polling.js`](src/core/polling.js) (`createManagedInterval`) and [`src/core/geocoder.js`](src/core/geocoder.js).
- **Delegated DOM events:** Use `data-click-action`, `data-change-action`, `data-input-action`, `data-submit-action`, `data-focus-action`, or `data-keydown-action` attributes wired through `initDomEventDelegation()` ([`src/core/delegation.js`](src/core/delegation.js), initialized first inside `bootstrapApp()` in [`src/main.js`](src/main.js)). Export action handlers from their domain module and register them on `window.*` (or via lazy module dispatchers in [`src/core/lazy.js`](src/core/lazy.js)).

## Full Architecture Guide

See [**`docs/FRONTEND_ARCHITECTURE.md`**](../docs/FRONTEND_ARCHITECTURE.md) for the complete 41-module reference, `bootstrapApp()` lifecycle, `auth/interceptor.js` 401 refresh contract, design-token codegen, CSP allowlists, `O(F)` spatial hash grid clustering, keyed sidebar reconciliation, mobile layer sheet/flyouts, and [`tests/`](tests/) documentation.
