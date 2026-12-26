# Web Command Center (`web/`)

The Web Command Center is authored as **39 native ES modules** under [`src/`](src/) and compiled via `esbuild` with ESM code splitting (`format: "esm"`, `splitting: true`, `chunkNames: "assets/[name]-[hash]"`) into [`app.js`](app.js) plus 12 lazy JavaScript chunks under [`assets/`](assets/).

> **Do NOT edit `web/app.js`, `web/assets/`, or `server/src/ui.js` directly.**  
> All three are auto-generated build artifacts and will be overwritten on the next build.

## Edit & Build Workflow

1. **Edit source files** in [`src/`](src/) (or [`index.html`](index.html) / [`style.css`](style.css)).
2. **Rebuild & inline into the backend:**
   ```bash
   npm run build:ui
   ```
   This runs [`scripts/build-ui.mjs`](../scripts/build-ui.mjs) (bundles and minifies `web/src/main.js` with `format: "esm"`, `splitting: true`, and `chunkNames: "assets/[name]-[hash]"` → `web/app.js` plus 12 lazy chunks in `web/assets/` with a generated-file warning banner; sourcemaps are opt-in via `DEBUG_SOURCEMAPS=1|true|yes`, and stale `web/app.js.map` / `web/assets/*.js.map` files are removed when disabled) and [`scripts/sync-ui.mjs`](../scripts/sync-ui.mjs) (minifies `web/style.css` via `esbuild.transform` and inlines `web/` assets, the 12 `web/assets/` chunks via `UI_JS_CHUNKS`, and `docs/pipeline_explorer.html` along with 4 SHA-256 `*_ETAG` constants into [`server/src/ui.js`](../server/src/ui.js) as 9 exports).
3. **Run tests & audits:**
   ```bash
   npm test          # Server, doc-sync, and all 27 Node-native web/tests/ suites (40 Node.js suites total)
   npm run verify    # Full UI sync, handler/DOM-ID audits, doc audits, and tests
   ```

## Shared Primitives to Reuse

Before writing new UI or API code, reuse the shared primitives in `src/core/` and `src/auth/`:

- **HTTP & error handling:** [`src/core/api.js`](src/core/api.js) (`apiRequest`, `ApiError`, `formatApiError`) and [`src/core/errorBanner.js`](src/core/errorBanner.js) (`renderInlineError`, `clearInlineError`).
- **Dialogs & modals:** [`src/core/dialogs.js`](src/core/dialogs.js) (`showConfirmDialog`, `showPromptDialog`, `showCopyTextDialog`) and [`src/core/modal.js`](src/core/modal.js) (`openModal`, `closeModal`, `#modal-import-progress` helpers).
- **Polling & geocoding:** [`src/core/polling.js`](src/core/polling.js) (`createManagedInterval`) and [`src/core/geocoder.js`](src/core/geocoder.js).
- **Delegated DOM events:** Use `data-click-action`, `data-change-action`, `data-input-action`, `data-submit-action`, `data-focus-action`, or `data-keydown-action` attributes wired through `initDomEventDelegation()` ([`src/core/delegation.js`](src/core/delegation.js), initialized in [`src/main.js`](src/main.js) `L292-L298`). Export action handlers from their domain module and register them on `window.*` (or via lazy module dispatchers in [`src/core/lazy.js`](src/core/lazy.js)).

## Full Architecture Guide

See [**`docs/FRONTEND_ARCHITECTURE.md`**](../docs/FRONTEND_ARCHITECTURE.md) for the complete 39-module reference, `bootstrapApp()` lifecycle, `auth/interceptor.js` 401 refresh contract, `O(F)` spatial hash grid clustering, keyed sidebar reconciliation, mobile layer sheet/flyouts, and [`tests/`](tests/) documentation.
