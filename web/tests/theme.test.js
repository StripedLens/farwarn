import test from "node:test";
import assert from "node:assert/strict";
import {
  THEME_STORAGE_KEY,
  getThemeMode,
  getEffectiveTheme,
  setThemeMode,
  initTheme,
  onThemeChange,
  _resetThemeControllerForTests
} from "../src/core/theme.js";
import {
  DARK_DEFAULT_BASEMAP,
  LIGHT_DEFAULT_BASEMAP,
  BASEMAP_PINNED_STORAGE_KEY,
  getDefaultBasemapForTheme,
  getResolvedBasemapName,
  isBasemapManuallyPinned,
  syncBasemapWithTheme
} from "../src/map/map.js";

function createMockEnv({ prefersLight = false, stored = {} } = {}) {
  const storage = new Map(Object.entries(stored));
  const attrs = new Map();
  const mqlListeners = new Set();

  const mockDocumentElement = {
    style: {},
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    removeAttribute(k) {
      attrs.delete(k);
    }
  };

  const mockDocument = {
    documentElement: mockDocumentElement,
    getElementById() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {}
  };

  const mql = {
    matches: prefersLight,
    addEventListener(_type, fn) {
      mqlListeners.add(fn);
    },
    removeEventListener(_type, fn) {
      mqlListeners.delete(fn);
    },
    setMatches(next) {
      this.matches = next;
      for (const fn of mqlListeners) {
        fn({ matches: next });
      }
    }
  };

  const mockLocalStorage = {
    getItem(k) {
      return storage.has(k) ? storage.get(k) : null;
    },
    setItem(k, v) {
      storage.set(k, String(v));
    },
    removeItem(k) {
      storage.delete(k);
    }
  };

  const mockWindow = {
    matchMedia(query) {
      assert.equal(query, "(prefers-color-scheme: light)");
      return mql;
    }
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevLs = globalThis.localStorage;

  globalThis.document = mockDocument;
  globalThis.window = mockWindow;
  globalThis.localStorage = mockLocalStorage;

  return {
    attrs,
    style: mockDocumentElement.style,
    storage,
    mql,
    restore() {
      _resetThemeControllerForTests();
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.localStorage = prevLs;
    }
  };
}

test("theme controller: defaults to system and resolves prefers-color-scheme: light", () => {
  const env = createMockEnv({ prefersLight: true });
  try {
    const resolved = initTheme();
    assert.equal(getThemeMode(), "system");
    assert.equal(resolved, "light");
    assert.equal(getEffectiveTheme(), "light");
    assert.equal(env.attrs.get("data-theme"), undefined);
    assert.equal(env.style.colorScheme, "light");

    // Flip OS preference to dark while in system mode
    let notified = null;
    const unsub = onThemeChange((eff, mode) => {
      notified = { eff, mode };
    });
    env.mql.setMatches(false);
    unsub();

    assert.equal(getEffectiveTheme(), "dark");
    assert.deepEqual(notified, { eff: "dark", mode: "system" });
  } finally {
    env.restore();
  }
});

test("theme controller: setThemeMode persists to localStorage and sets data-theme", () => {
  const env = createMockEnv({ prefersLight: false });
  try {
    initTheme();
    assert.equal(getEffectiveTheme(), "dark");

    setThemeMode("light");
    assert.equal(getThemeMode(), "light");
    assert.equal(getEffectiveTheme(), "light");
    assert.equal(env.storage.get(THEME_STORAGE_KEY), "light");
    assert.equal(env.attrs.get("data-theme"), "light");

    setThemeMode("dark");
    assert.equal(getThemeMode(), "dark");
    assert.equal(getEffectiveTheme(), "dark");
    assert.equal(env.storage.get(THEME_STORAGE_KEY), "dark");
    assert.equal(env.attrs.get("data-theme"), "dark");

    setThemeMode("system");
    assert.equal(getThemeMode(), "system");
    assert.equal(env.storage.get(THEME_STORAGE_KEY), "system");
    assert.equal(env.attrs.get("data-theme"), undefined);
  } finally {
    env.restore();
  }
});

test("map basemap sync: follows effective theme unless manually pinned by user", () => {
  const env = createMockEnv({ prefersLight: false });
  try {
    assert.equal(getDefaultBasemapForTheme("light"), LIGHT_DEFAULT_BASEMAP);
    assert.equal(getDefaultBasemapForTheme("dark"), DARK_DEFAULT_BASEMAP);

    initTheme();
    assert.equal(isBasemapManuallyPinned(), false);
    assert.equal(getResolvedBasemapName("light"), LIGHT_DEFAULT_BASEMAP);
    assert.equal(getResolvedBasemapName("dark"), DARK_DEFAULT_BASEMAP);

    // Theme switch updates resolved basemap when not pinned
    syncBasemapWithTheme("light");
    assert.equal(getResolvedBasemapName("light"), LIGHT_DEFAULT_BASEMAP);
    assert.equal(isBasemapManuallyPinned(), false);

    // Manual pin in localStorage prevents theme switches from overriding the user's basemap
    env.storage.set("preferred_basemap", "🛰️ Satellite Imagery (Esri)");
    env.storage.set(BASEMAP_PINNED_STORAGE_KEY, "true");
    assert.equal(isBasemapManuallyPinned(), true);
    assert.equal(getResolvedBasemapName("dark"), "🛰️ Satellite Imagery (Esri)");
    assert.equal(getResolvedBasemapName("light"), "🛰️ Satellite Imagery (Esri)");

    syncBasemapWithTheme("dark");
    assert.equal(getResolvedBasemapName("dark"), "🛰️ Satellite Imagery (Esri)");
  } finally {
    env.restore();
  }
});
