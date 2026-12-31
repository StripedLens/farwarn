// web/tests/icons.test.js
// Unit & regression tests for the shared monochrome SVG icon registry (web/src/core/icons.js)
// and verification that high-visibility web chrome uses monochrome currentColor SVGs
// while plain-text SitRep clipboard exports remain valid plain text.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ICONS, getIconNames, hasIcon, renderIcon } from "../src/core/icons.js";
import { getHazardIconNames, hasHazardIcon, hazardIcon, uiIcon } from "../src/core/hazard_icons.js";

const ROOT = process.cwd();

test("icons registry exports monochrome 24x24 currentColor stroke SVGs with aria-hidden and zero hex colors", () => {
  const names = getIconNames();
  assert.ok(names.length >= 25, `Expected at least 25 registered icons, got ${names.length}`);

  const requiredSlots = [
    "map",
    "mapPin",
    "users",
    "user",
    "clock",
    "settings",
    "search",
    "layers",
    "mail",
    "logOut",
    "monitor",
    "moon",
    "sun",
    "alertTriangle",
    "ban",
    "check",
    "mountain",
    "waves",
    "target",
    "globe",
    "zap",
    "tornado",
    "activity",
    "flame",
    "satellite",
    "cloudRain",
    "plane",
    "radar",
    "cyclone",
    "waypoints",
    "anchor"
  ];

  for (const name of requiredSlots) {
    assert.equal(hasIcon(name), true, `Expected registry to contain icon "${name}"`);
    const svg = renderIcon(name);
    assert.match(svg, /^<svg\b/, `Expected renderIcon("${name}") to return an <svg> element`);
    assert.match(svg, /class="ui-icon"/, `Expected "${name}" to include ui-icon class`);
    assert.match(svg, /viewBox="0 0 24 24"/, `Expected "${name}" to use 24x24 viewBox`);
    assert.match(svg, /fill="none"/, `Expected "${name}" to use fill="none"`);
    assert.match(svg, /stroke="currentColor"/, `Expected "${name}" to inherit currentColor`);
    assert.match(svg, /stroke-width="2"/, `Expected "${name}" to default to stroke-width="2"`);
    assert.match(svg, /aria-hidden="true"/, `Expected decorative "${name}" icon to set aria-hidden="true"`);
    assert.doesNotMatch(
      ICONS[name],
      /#[0-9a-f]{3,8}\b/i,
      `Expected "${name}" SVG body to contain zero hardcoded hex colors`
    );
  }
});

test("renderIcon supports custom size, strokeWidth, className, ariaLabel, and safely returns empty string for unknown names", () => {
  const custom = renderIcon("mapPin", {
    size: 18,
    strokeWidth: 2.2,
    className: "ui-icon custom-pin",
    ariaLabel: "Facility pin"
  });
  assert.match(custom, /width="18" height="18"/);
  assert.match(custom, /stroke-width="2\.2"/);
  assert.match(custom, /class="ui-icon custom-pin"/);
  assert.match(custom, /role="img" aria-label="Facility pin"/);
  assert.doesNotMatch(custom, /aria-hidden="true"/);

  assert.equal(hasIcon("doesNotExist"), false);
  assert.equal(renderIcon("doesNotExist"), "");
  assert.equal(renderIcon(""), "");
});

test("web/index.html theme menu, SitRep email menu item, and scope pills use monochrome SVGs without raw OS emojis", () => {
  const html = fs.readFileSync(path.join(ROOT, "web", "index.html"), "utf8");

  const themeMenu = html.match(/<div id="theme-selector-menu"[\s\S]*?<\/div>/);
  assert.ok(themeMenu, "Expected #theme-selector-menu in web/index.html");
  assert.doesNotMatch(themeMenu[0], /(?:🖥️|🌙|☀️)/u, "Theme menu must not contain raw OS emojis");
  assert.equal((themeMenu[0].match(/class="ui-icon"/g) || []).length, 3, "Theme menu should render 3 ui-icon SVGs");

  const emailItem = html.match(/<button[\s\S]*?id="btn-email-sitrep"[\s\S]*?<\/button>/);
  assert.ok(emailItem, "Expected #btn-email-sitrep in web/index.html");
  assert.doesNotMatch(emailItem[0], /✉️/u, "Email SitRep menu item must not contain raw envelope emoji");
  assert.match(emailItem[0], /class="ui-icon"/, "Email SitRep menu item should render a ui-icon SVG");

  const scopeBar = html.match(/<div class="alert-scope-filter-bar">[\s\S]*?<\/div>/);
  assert.ok(scopeBar, "Expected .alert-scope-filter-bar in web/index.html");
  assert.doesNotMatch(scopeBar[0], /(?:🏔️|🌊)/u, "Scope filter pills must not contain raw OS emojis");
  assert.equal(
    (scopeBar[0].match(/class="ui-icon"/g) || []).length,
    2,
    "Inland & Marine scope pills should render ui-icon SVGs"
  );
});

test("MAP_LAYERS, user menu Sign Out, feed status bar, and Pipeline Explorer USER badge use monochrome SVGs without raw emojis", async () => {
  const { MAP_LAYERS } = await import("../src/map/map.js");
  for (const [key, def] of Object.entries(MAP_LAYERS)) {
    assert.equal(
      hasIcon(def.icon),
      true,
      `MAP_LAYERS.${key}.icon ("${def.icon}") should reference a registered SVG icon`
    );
    assert.doesNotMatch(
      def.name,
      /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
      `MAP_LAYERS.${key}.name should not embed raw OS emojis`
    );
  }

  const authSource = fs.readFileSync(path.join(ROOT, "web", "src", "auth", "auth.js"), "utf8");
  const signOutMatch = authSource.match(/class="btn-user-logout"[\s\S]*?<\/button>/);
  assert.ok(signOutMatch, "Expected .btn-user-logout in web/src/auth/auth.js");
  assert.doesNotMatch(signOutMatch[0], /🚪/u, "Sign Out button must not contain raw door emoji");
  assert.match(signOutMatch[0], /renderIcon\("logOut"/, "Sign Out button should render logOut SVG icon");

  const alertsSource = fs.readFileSync(path.join(ROOT, "web", "src", "alerts", "alerts.js"), "utf8");
  const statusSection = alertsSource.match(
    /export function renderStaleFeedStatus[\s\S]*?export function showFeedDiagnosticsModal/
  );
  assert.ok(statusSection, "Expected renderStaleFeedStatus/renderFeedStatusBar in web/src/alerts/alerts.js");
  assert.doesNotMatch(statusSection[0], /(?:⚠️|⛔)/u, "Feed status bar must not contain raw warning/ban emojis");

  const pipelineHtml = fs.readFileSync(path.join(ROOT, "docs", "pipeline_explorer.html"), "utf8");
  assert.doesNotMatch(
    pipelineHtml,
    /"👤 USER"/u,
    "Pipeline Explorer SVG node badges must not stamp raw emoji USER string"
  );
  assert.match(
    pipelineHtml,
    /bIcon\.setAttribute\("stroke", "currentColor"\)/,
    "Pipeline Explorer node badge should draw monochrome currentColor SVG user icon"
  );
});

test("hazard_icons registry exports monochrome 24x24 2px-stroke currentColor SVGs for UI chrome, map, admin, and pipeline roles", () => {
  const names = getHazardIconNames();
  assert.ok(names.length >= 50, `Expected at least 50 icons in hazard_icons registry, got ${names.length}`);

  const requiredRoles = [
    "checkCircle",
    "xCircle",
    "info",
    "alert",
    "refresh",
    "bell",
    "clock",
    "lock",
    "ban",
    "save",
    "trash",
    "edit",
    "plus",
    "folder",
    "building",
    "chevronRight",
    "chevronDown",
    "x",
    "menu",
    "download",
    "upload",
    "clipboard",
    "shield",
    "mail",
    "plane",
    "hurricane",
    "radar",
    "mapPin"
  ];

  for (const name of requiredRoles) {
    assert.equal(hasHazardIcon(name), true, `Expected hazard_icons to contain "${name}"`);
    const svg = uiIcon(name, 16);
    assert.match(svg, /^<svg\b/, `Expected uiIcon("${name}") to return an <svg>`);
    assert.match(svg, /viewBox="0 0 24 24"/, `Expected "${name}" to use 24x24 viewBox`);
    assert.match(svg, /width="16" height="16"/, `Expected "${name}" to honor requested size`);
    assert.match(svg, /stroke="currentColor"/, `Expected "${name}" to inherit currentColor`);
    assert.match(svg, /stroke-width="2"/, `Expected "${name}" to use 2px stroke`);
    assert.match(svg, /aria-hidden="true"/, `Expected decorative "${name}" to set aria-hidden="true"`);
    assert.doesNotMatch(svg, /#[0-9a-f]{3,8}\b/i, `Expected "${name}" to contain zero hardcoded hex colors`);
  }

  assert.equal(hasHazardIcon("nonexistentRole"), false);
  const fallback = hazardIcon("nonexistentRole", 14);
  assert.match(fallback, /<svg[^>]*width="14" height="14"/, "Unknown hazard icon should fall back to default SVG");
});
