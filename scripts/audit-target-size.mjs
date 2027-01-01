#!/usr/bin/env node
// scripts/audit-target-size.mjs
// Live Playwright + axe-core WCAG 2.2 SC 2.5.8 (target-size) regression audit.
// Serves web/ locally with deterministic mock APIs, verifies 0 axe-core `target-size`
// violations across dark desktop views, dark modals, and light desktop views,
// asserts >= 24x24 CSS pixel bounding boxes for all 7 shared control classes,
// and checks that populated search/address inputs do not overlap their clear buttons.

import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildHealthView } from "../server/src/health-page.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const WEB_DIR = path.join(ROOT_DIR, "web");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

const MOCK_GROUPS = [
  { id: "grp-ops", name: "Gulf Operations", parentId: null, color: "#2563eb", alertLevel: "all" },
  { id: "grp-coastal", name: "Coastal Terminals", parentId: "grp-ops", color: "#0ea5e9", alertLevel: "all" }
];

const MOCK_FACILITIES = [
  {
    id: "fac-1",
    name: "Houston Control Hub",
    address: "100 Main St, Houston, TX 77002",
    city: "Houston",
    state: "TX",
    zip: "77002",
    county: "Harris",
    lat: 29.7604,
    lon: -95.3698,
    groupId: "grp-ops",
    wfo: "HGX",
    countyZone: "TXC201",
    forecastZone: "TXZ213"
  },
  {
    id: "fac-2",
    name: "Galveston Marine Pier",
    address: "2500 Seawall Blvd, Galveston, TX 77550",
    city: "Galveston",
    state: "TX",
    zip: "77550",
    county: "Galveston",
    lat: 29.2933,
    lon: -94.7905,
    groupId: "grp-coastal",
    wfo: "HGX",
    countyZone: "TXC167",
    forecastZone: "TXZ438"
  }
];

const MOCK_ALERTS = [
  {
    id: "urn:oid:2.49.0.1.840.0.test-1",
    event: "Severe Thunderstorm Warning",
    severity: "Severe",
    urgency: "Immediate",
    certainty: "Observed",
    areaDesc: "Harris County; Galveston County, TX",
    headline: "Severe Thunderstorm Warning issued for Harris County",
    description: "Damaging wind gusts up to 65 mph and quarter size hail.",
    sent: "2026-12-28T15:00:00Z",
    effective: "2026-12-28T15:00:00Z",
    expires: "2026-12-28T18:00:00Z",
    source: "nws",
    category: "inland",
    affectedFacilities: ["fac-1"],
    matchedZones: ["TXC201", "TXZ213"]
  }
];

const MOCK_CONFIG = {
  quietHours: { enabled: false, startTime: "20:00", endTime: "08:00", bypassLevels: ["critical"] },
  feeds: {
    nws: { enabled: true, pollIntervalMin: 2 },
    nhc: { enabled: true, pollIntervalMin: 5 },
    usgs: { enabled: true, pollIntervalMin: 5 },
    firms: { enabled: false, pollIntervalMin: 15 },
    nifc: { enabled: true, pollIntervalMin: 15 },
    nwps: { enabled: false, pollIntervalMin: 15 },
    coops: { enabled: false, pollIntervalMin: 15 }
  },
  dispatchers: {
    email: { enabled: false },
    slack: { enabled: false },
    teams: { enabled: false },
    webhook: { enabled: false }
  },
  alertCategories: {}
};

/** A Health page with an open and a past problem, one person, and one check with a message. */
function mockHealthPage() {
  const now = Date.now();
  const hour = new Date(now).toISOString().slice(0, 13);
  const totals = {
    checks: 1,
    lead: { 3: 1 },
    leadCount: 1,
    leadMs: 150000,
    maxLeadMs: 150000,
    messages: { wanted: 1, sent: 1, channels: { push: { sent: 1 } } }
  };
  const problem = { subject: "", openedAt: now - 7200000, lastAt: now, detail: "" };
  return buildHealthView({
    now,
    pushReady: true,
    people: [{ uid: "audit-admin", name: "Audit Admin", role: "admin", ways: ["phone"], phones: 1 }],
    log: {
      checks: [{ at: now - 60000, ms: 3000, web: 22, sent: 1 }],
      hours: { [hour]: totals },
      days: { [hour.slice(0, 10)]: totals }
    },
    state: {
      startedAt: now - 86400000,
      lastCheckAt: now - 60000,
      problems: [
        { ...problem, kind: "site_error", count: 5 },
        { ...problem, kind: "check_cut_off", closedAt: now - 3600000 }
      ]
    }
  });
}

function resolveExternalModule(name) {
  const searchRoots = [
    ROOT_DIR,
    process.env.PW_A11Y_PREFIX || "/tmp/pw-a11y",
    ...(process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter).filter(Boolean) : [])
  ];
  for (const base of searchRoots) {
    try {
      const req = createRequire(path.join(base, "package.json"));
      return req.resolve(name);
    } catch {
      // Try next candidate root
    }
  }
  throw new Error(
    `Unable to resolve "${name}". Install playwright and axe-core (e.g. npm install --prefix /tmp/pw-a11y playwright@1.66.1 axe-core@4.14.1).`
  );
}

function createMockServer() {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = reqUrl.pathname;

    if (pathname.startsWith("/api/")) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      if (pathname === "/api/auth/config") {
        res.end(JSON.stringify({ authRequired: false, oauthEnabled: false }));
        return;
      }
      if (pathname === "/api/me") {
        res.end(
          JSON.stringify({
            authenticated: true,
            user: { id: "audit-admin", email: "audit@farwarn.local", name: "Audit Admin", role: "admin" }
          })
        );
        return;
      }
      if (pathname === "/api/alerts") {
        res.end(JSON.stringify({ alerts: MOCK_ALERTS, updatedAt: "2026-12-28T15:05:00Z", feeds: {} }));
        return;
      }
      if (pathname === "/api/facilities") {
        res.end(JSON.stringify(MOCK_FACILITIES));
        return;
      }
      if (pathname === "/api/groups") {
        res.end(JSON.stringify(MOCK_GROUPS));
        return;
      }
      if (pathname === "/api/users") {
        res.end(
          JSON.stringify({
            users: [{ id: "audit-admin", email: "audit@farwarn.local", name: "Audit Admin", role: "admin" }]
          })
        );
        return;
      }
      if (pathname === "/api/settings" || pathname === "/api/config") {
        res.end(JSON.stringify({ config: MOCK_CONFIG, ...MOCK_CONFIG }));
        return;
      }
      if (pathname === "/api/history" || pathname === "/api/notifications/history") {
        res.end(JSON.stringify({ items: [], total: 0, page: 1, pageSize: 25 }));
        return;
      }
      if (pathname === "/api/admin/health") {
        res.end(JSON.stringify(mockHealthPage()));
        return;
      }
      if (pathname === "/api/feeds/status" || pathname === "/api/diagnostics") {
        res.end(JSON.stringify({ ok: true, feeds: { nws: { status: "ok", count: 1 } } }));
        return;
      }
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const safePath = path.normalize(path.join(WEB_DIR, relPath));
    if (!safePath.startsWith(WEB_DIR) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
      res.statusCode = 404;
      res.end("Not Found");
      return;
    }

    const ext = path.extname(safePath).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    fs.createReadStream(safePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function runAxeTargetSize(page, axeSource, stateName) {
  await page.evaluate((src) => {
    if (!window.axe) {
      // biome-ignore lint/security/noGlobalEval: Injecting local axe-core bundle into headless audit page
      window.eval(src);
    }
  }, axeSource);

  const results = await page.evaluate(async () => {
    return window.axe.run(document, {
      runOnly: { type: "rule", values: ["target-size"] }
    });
  });

  const violations = (results.violations || []).flatMap((v) =>
    (v.nodes || []).map((node) => ({
      state: stateName,
      target: node.target.join(" "),
      summary: node.failureSummary || v.help
    }))
  );
  return violations;
}

async function measureSelector(page, selector, { minWidth = 24, minHeight = 24 } = {}) {
  return page.evaluate(
    ({ sel, minW, minH }) => {
      const els = [...document.querySelectorAll(sel)];
      const visible = els
        .map((el) => {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const isVisible =
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            Number(style.opacity) > 0 &&
            rect.width > 0 &&
            rect.height > 0;
          return {
            id: el.id || "",
            className: el.className,
            width: Number(rect.width.toFixed(2)),
            height: Number(rect.height.toFixed(2)),
            isVisible,
            ok: rect.width >= minW && rect.height >= minH
          };
        })
        .filter((item) => item.isVisible);
      return { total: els.length, visibleCount: visible.length, items: visible };
    },
    { sel: selector, minW: minWidth, minH: minHeight }
  );
}

async function main() {
  const playwrightPath = resolveExternalModule("playwright");
  const axeCorePath = resolveExternalModule("axe-core/axe.min.js");
  const axeSource = fs.readFileSync(axeCorePath, "utf8");
  const playwrightMod = await import(pathToFileURL(playwrightPath).href);
  const chromium = playwrightMod.chromium || playwrightMod.default?.chromium;

  const screenshotDir = process.env.TARGET_SIZE_SCREENSHOT_DIR || "";
  if (screenshotDir) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const { server, url } = await createMockServer();
  const launchOpts = {
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"]
  };
  if (process.env.CHROMIUM_EXECUTABLE_PATH) {
    launchOpts.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
  }

  const browser = await chromium.launch(launchOpts);
  const allViolations = [];
  const boxFailures = [];
  const overlapFailures = [];
  const measuredSummary = {};

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    // The mock server accepts anything, and signing in shows the administrator tabs
    await context.addInitScript(() => localStorage.setItem("auth_token", "audit"));
    const page = await context.newPage();
    page.setDefaultTimeout(10000);

    // Block external tile & weather hosts so headless runs are deterministic and fast
    await page.route("**/*", (route) => {
      const reqUrl = route.request().url();
      if (
        /tile|arcgisonline|openstreetmap|cartocdn|weather\.gov|nhc\.noaa\.gov|openfreemap|ncep\.noaa|usgs\.gov|firms\.modaps/i.test(
          reqUrl
        )
      ) {
        return route.abort();
      }
      return route.continue();
    });

    const capture = async (name) => {
      if (screenshotDir) {
        await page.screenshot({ path: path.join(screenshotDir, `${name}.png`), fullPage: false });
      }
    };

    const auditState = async (name) => {
      const violations = await runAxeTargetSize(page, axeSource, name);
      allViolations.push(...violations);
      return violations.length;
    };

    const recordBoxCheck = async (label, selector, opts = { minWidth: 24, minHeight: 24 }) => {
      const res = await measureSelector(page, selector, opts);
      measuredSummary[label] = res;
      if (res.visibleCount === 0) {
        boxFailures.push(`${label} (${selector}): 0 visible elements found to measure`);
        return;
      }
      for (const item of res.items) {
        if (!item.ok) {
          boxFailures.push(
            `${label} (${selector}${item.id ? `#${item.id}` : ""}): ${item.width}x${item.height}px < ${opts.minWidth}x${opts.minHeight}px`
          );
        }
      }
    };

    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("farwarn_theme_mode", "dark");
    });
    await page.waitForTimeout(800);

    // Ensure login/lockout overlays are hidden if auth init raced, and that the page behind them is usable again
    await page.evaluate(() => {
      for (const el of document.querySelectorAll("header, main, footer")) el.inert = false;
      for (const id of ["login-screen", "lockout-screen"]) {
        const el = document.getElementById(id);
        if (el) el.style.display = "none";
      }
    });

    // 1. Dark desktop view: Map + Alerts sidebar with populated search & expanded map top search
    await page.evaluate(() => {
      const sidebarInput = document.getElementById("alert-search-input");
      const sidebarClear = document.getElementById("alert-search-clear");
      if (sidebarInput) {
        sidebarInput.value = "Severe Thunderstorm Warning Harris County Facility Alpha";
        sidebarInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (sidebarClear) sidebarClear.style.display = "inline-flex";

      const mapSearchWrap = document.querySelector(".map-top-search-wrapper");
      const mapSearchInput = document.querySelector(".map-top-search-input");
      if (mapSearchWrap) mapSearchWrap.classList.add("expanded");
      if (mapSearchInput) {
        mapSearchInput.value = "100 Main St Houston TX 77002 Control Hub";
      }
    });
    await page.waitForTimeout(250);
    await auditState("dark-map-alerts");
    await recordBoxCheck("sitrep-split-toggle", ".sitrep-split-toggle");
    await recordBoxCheck("sidebar-search-clear", ".sidebar-search-clear");
    await recordBoxCheck("map-top-search-clear", ".map-top-search-clear");
    await recordBoxCheck("switch-toggle-dock", ".switch-toggle", { minWidth: 44, minHeight: 24 });

    // Check input text clearance for sidebar search and map top search
    const searchClearance = await page.evaluate(() => {
      const checks = [];
      const sidebarInput = document.querySelector(".sidebar-search-input");
      const sidebarClear = document.querySelector(".sidebar-search-clear");
      if (sidebarInput && sidebarClear) {
        const inRect = sidebarInput.getBoundingClientRect();
        const clrRect = sidebarClear.getBoundingClientRect();
        const padRight = Number.parseFloat(getComputedStyle(sidebarInput).paddingRight);
        const textRightEdge = inRect.right - padRight;
        checks.push({
          name: "sidebar-search-input",
          ok: textRightEdge <= clrRect.left,
          detail: `textRightEdge=${textRightEdge.toFixed(1)}, clearLeft=${clrRect.left.toFixed(1)}, paddingRight=${padRight}`
        });
      }
      const mapInput = document.querySelector(".map-top-search-input");
      const mapClear = document.querySelector(".map-top-search-clear");
      if (mapInput && mapClear) {
        const inRect = mapInput.getBoundingClientRect();
        const clrRect = mapClear.getBoundingClientRect();
        checks.push({
          name: "map-top-search-input",
          ok: inRect.right <= clrRect.left + 0.5,
          detail: `inputRight=${inRect.right.toFixed(1)}, clearLeft=${clrRect.left.toFixed(1)}`
        });
      }
      return checks;
    });
    for (const c of searchClearance) {
      if (!c.ok) overlapFailures.push(`${c.name} overlaps clear button (${c.detail})`);
    }
    await capture("01-dark-map-alerts");

    // 2. Dark desktop view: Map Rail mode (.rail-split-action) via real dock toggle button
    await page.click("#btn-toggle-layer-dock");
    await page.waitForTimeout(300);
    await auditState("dark-map-rail");
    await recordBoxCheck("rail-split-action", ".rail-split-action", { minWidth: 24, minHeight: 24 });
    await capture("02-dark-map-rail");

    // 3. Dark desktop view: Groups & Facilities (.group-menu-btn)
    await page.click('button.nav-tab[data-view="view-groups"]');
    await page.waitForTimeout(500);
    await auditState("dark-groups");
    await recordBoxCheck("group-menu-btn", ".group-menu-btn");
    await capture("03-dark-groups");

    // 4. Dark desktop view: Users
    await page.click('button.nav-tab[data-view="view-users"]');
    await page.waitForTimeout(300);
    await auditState("dark-users");

    // 5. Dark desktop view: History
    await page.click('button.nav-tab[data-view="view-history"]');
    await page.waitForTimeout(300);
    await auditState("dark-history");

    // Dark desktop view: Health, with every expandable part open
    await page.click('button.nav-tab[data-view="view-health"]');
    await page.waitForSelector(".health-range");
    await page.evaluate(() => {
      for (const el of document.querySelectorAll("#health-content details")) el.open = true;
    });
    await auditState("dark-health");
    await recordBoxCheck("health-range", ".health-range");
    await capture("08-dark-health");

    // 6. Dark desktop view: Settings -> Alerts
    await page.click('button.nav-tab[data-view="view-settings"]');
    await page.waitForTimeout(500);
    await auditState("dark-settings-alerts");

    // 7. Dark desktop view: Settings -> Dispatchers -> Email & messaging gateways (with .switch-toggle rows)
    await page.evaluate(() => {
      const dispBtn = [...document.querySelectorAll("#view-settings button")].find((b) =>
        /Dispatchers/i.test(b.textContent || "")
      );
      if (dispBtn) dispBtn.click();
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const gwBtn = [...document.querySelectorAll("#view-settings button")].find((b) =>
        /Email & messaging gateways/i.test(b.textContent || "")
      );
      if (gwBtn) gwBtn.click();
    });
    await page.waitForTimeout(400);
    await auditState("dark-settings-dispatchers");
    await recordBoxCheck("switch-toggle-settings", ".switch-toggle", { minWidth: 44, minHeight: 24 });
    await capture("04-dark-settings");

    // 8. Dark modal 1: Facility modal with populated address input (.address-clear-btn)
    await page.evaluate(() => {
      const modal = document.getElementById("modal-facility");
      if (modal) {
        modal.style.display = "flex";
        const addrInput = document.getElementById("fac-address");
        const addrClear = document.getElementById("fac-address-clear-btn");
        if (addrInput) addrInput.value = "100 Main Street Suite 4200, Houston, TX 77002";
        if (addrClear) addrClear.style.display = "flex";
      }
    });
    await page.waitForTimeout(200);
    await auditState("dark-modal-facility");
    await recordBoxCheck("address-clear-btn", ".address-clear-btn");

    const addrClearance = await page.evaluate(() => {
      const addrInput = document.querySelector(".address-typeahead-input");
      const addrClear = document.querySelector(".address-clear-btn");
      if (!addrInput || !addrClear) return null;
      const inRect = addrInput.getBoundingClientRect();
      const clrRect = addrClear.getBoundingClientRect();
      const padRight = Number.parseFloat(getComputedStyle(addrInput).paddingRight);
      const textRightEdge = inRect.right - padRight;
      return {
        ok: textRightEdge <= clrRect.left,
        detail: `textRightEdge=${textRightEdge.toFixed(1)}, clearLeft=${clrRect.left.toFixed(1)}, paddingRight=${padRight}`
      };
    });
    if (addrClearance && !addrClearance.ok) {
      overlapFailures.push(`address-typeahead-input overlaps clear button (${addrClearance.detail})`);
    }
    await capture("05-dark-modal-facility");
    await page.evaluate(() => {
      const modal = document.getElementById("modal-facility");
      if (modal) modal.style.display = "none";
    });

    // 9. Dark modal 2: SitRep modal
    await page.evaluate(() => {
      const modal = document.getElementById("modal-sitrep");
      if (modal) modal.style.display = "flex";
    });
    await page.waitForTimeout(150);
    await auditState("dark-modal-sitrep");
    await page.evaluate(() => {
      const modal = document.getElementById("modal-sitrep");
      if (modal) modal.style.display = "none";
    });

    // 10. Dark modal 3: Feed Diagnostics modal
    await page.evaluate(() => {
      const modal = document.getElementById("modal-feed-diagnostics");
      if (modal) modal.style.display = "flex";
    });
    await page.waitForTimeout(150);
    await auditState("dark-modal-feed-diagnostics");
    await page.evaluate(() => {
      const modal = document.getElementById("modal-feed-diagnostics");
      if (modal) modal.style.display = "none";
    });

    // 11. Light desktop view 1: Map + Alerts
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "light");
      localStorage.setItem("farwarn_theme_mode", "light");
    });
    await page.click('button.nav-tab[data-view="view-map"]');
    await page.waitForTimeout(350);
    await auditState("light-map-alerts");
    await capture("06-light-map-alerts");

    // 12. Light desktop view 2: Settings
    await page.click('button.nav-tab[data-view="view-settings"]');
    await page.waitForTimeout(350);
    await auditState("light-settings");
    await capture("07-light-settings");
  } finally {
    await browser.close();
    server.close();
  }

  console.log("Target-size audit bounding-box summary:");
  for (const [label, data] of Object.entries(measuredSummary)) {
    const sample = data.items[0];
    console.log(
      `  - ${label}: ${data.visibleCount} visible (sample: ${sample ? `${sample.width}x${sample.height}px` : "none"})`
    );
  }

  let failed = false;
  if (allViolations.length > 0) {
    failed = true;
    console.error(`\n✖ axe-core target-size violations (${allViolations.length}):`);
    for (const v of allViolations) {
      console.error(`  - [${v.state}] ${v.target}: ${v.summary.replace(/\s+/g, " ")}`);
    }
  }
  if (boxFailures.length > 0) {
    failed = true;
    console.error(`\n✖ Bounding-box failures (${boxFailures.length}):`);
    for (const f of boxFailures) console.error(`  - ${f}`);
  }
  if (overlapFailures.length > 0) {
    failed = true;
    console.error(`\n✖ Input clear-button overlap failures (${overlapFailures.length}):`);
    for (const f of overlapFailures) console.error(`  - ${f}`);
  }

  if (failed) {
    process.exit(1);
  }

  console.log(
    "\n✓ WCAG 2.2 SC 2.5.8 target-size audit passed: 0 axe-core violations across 13 views/modals, all 8 control classes >= 24x24px, and 0 input overlaps."
  );
}

main().catch((err) => {
  console.error("✖ Target-size audit crashed:", err);
  process.exit(1);
});
