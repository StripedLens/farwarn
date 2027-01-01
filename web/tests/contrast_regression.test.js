import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");
const STYLE_CSS_PATH = path.join(ROOT_DIR, "web", "style.css");

function findChromiumBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.CHROMIUM_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean);

  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }

  const playwrightCacheDirs = [path.join(os.homedir(), ".cache", "ms-playwright"), "/opt/ms-playwright"];
  for (const cacheDir of playwrightCacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    try {
      const entries = fs.readdirSync(cacheDir).filter((name) => name.startsWith("chromium-"));
      for (const entry of entries) {
        const chromeBin = path.join(cacheDir, entry, "chrome-linux", "chrome");
        if (fs.existsSync(chromeBin)) return chromeBin;
      }
    } catch {
      // Ignore unreadable cache directory
    }
  }

  return null;
}

function buildContrastHarnessHtml() {
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <title>FarWarn WCAG 2.2 AA Contrast Regression Harness</title>
  <link rel="stylesheet" href="/style.css" />
  <style>
    body {
      margin: 0;
      padding: 24px;
      background: var(--bg-primary);
      color: var(--text-main);
      font-family: var(--font-sans);
    }
    .harness-section {
      background: var(--bg-surface);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-lg);
      padding: 16px;
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
    .harness-genesis-stage {
      position: relative;
      width: 240px;
      height: 110px;
      background: var(--bg-surface);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
    }
    .harness-genesis-stage .noaa-genesis-badge.center-badge {
      position: relative;
      left: auto;
      top: auto;
      transform: none;
      margin: 12px;
    }
  </style>
</head>
<body>
  <section id="view-settings" class="harness-section">
    <button type="button" class="s4-btn-primary" data-contrast-check="settings-save-alerts">Save Alerts</button>
    <button type="button" class="s4-btn-primary" data-contrast-check="settings-save-feeds">Save Feed Endpoints</button>
    <button type="button" class="s4-btn-primary" data-contrast-check="settings-save-dispatchers">Save Dispatchers</button>
    <button type="button" class="s4-btn-primary" data-contrast-check="settings-save-key">Save Key</button>
    <button type="button" class="s4-btn-secondary" data-contrast-check="settings-secondary">Customize 4 Levels</button>
    <button type="button" class="btn-secondary" data-contrast-check="legacy-btn-secondary">Cancel</button>
  </section>

  <section id="alert-detail-modal" class="harness-section">
    <div class="alert-detail-actions">
      <button type="button" class="s4-btn-primary" data-contrast-check="alert-detail-primary">View on Map</button>
      <button type="button" class="s4-btn-secondary" data-contrast-check="alert-detail-secondary">Copy SitRep</button>
    </div>
    <div class="alert-card moderate" style="min-width: 260px;">
      <a href="https://www.nhc.noaa.gov/" class="s4-btn-secondary" style="font-size: var(--font-size-xs); padding: 2px 6px; text-decoration: none;" data-contrast-check="nhc-disturbance-link">View on NOAA NHC &#8599;</a>
    </div>
    <div class="alert-card extreme" style="min-width: 260px;">
      <a href="https://www.nhc.noaa.gov/" class="s4-btn-secondary" style="font-size: var(--font-size-xs); padding: 2px 6px; text-decoration: none;" data-contrast-check="nhc-storm-link">View on NOAA NHC &#8599;</a>
    </div>
    <div class="alert-card severe" style="min-width: 260px;">
      <a href="https://www.nhc.noaa.gov/" class="btn-secondary" style="font-size: var(--font-size-xs); padding: 2px 6px; text-decoration: none;" data-contrast-check="legacy-anchor-btn-secondary">Legacy Secondary Link</a>
    </div>
  </section>

  <section id="view-map" class="harness-section">
    <div class="harness-genesis-stage">
      <div class="noaa-genesis-badge center-badge low">
        <div class="genesis-badge-title">INVEST 91L</div>
        <div class="genesis-stack-row">
          <span class="genesis-pct genesis-tier-low" data-contrast-check="genesis-pct-low">20%</span>
          <span class="genesis-period">48H</span>
        </div>
        <div class="genesis-stack-row">
          <span class="genesis-pct genesis-tier-med" data-contrast-check="genesis-pct-med">50%</span>
          <span class="genesis-period">7D</span>
        </div>
        <div class="genesis-stack-row">
          <span class="genesis-pct genesis-tier-high" data-contrast-check="genesis-pct-high">80%</span>
          <span class="genesis-period">7-DAY</span>
        </div>
      </div>
    </div>

    <span class="panel-badge" data-contrast-check="panel-badge-default">75%</span>
    <span class="panel-badge radar-ts-badge" data-contrast-check="panel-badge-radar-ts">LIVE 19:30Z</span>
    <span
      class="panel-badge"
      id="map-alert-filter-count-badge"
      style="background: var(--accent-healthy-soft); color: var(--accent-healthy-soft-fg); border-color: var(--tint-green-border);"
      data-contrast-check="map-filter-all-active"
    >All Active</span>
    <span
      class="panel-badge"
      id="map-alert-filter-count-badge-disabled"
      style="background: var(--urgency-high-soft); color: var(--urgency-high-soft-fg); border-color: var(--tint-orange-border);"
      data-contrast-check="map-filter-disabled"
    >3 Disabled</span>

    <div class="facility-cluster-badge degraded" data-contrast-check="facility-cluster-degraded">7</div>
  </section>

  <section id="view-groups-contrast" class="harness-section">
    <div class="page-header">
      <h1 class="page-title" data-contrast-check="locations-page-title">Locations &amp; Monitored Facilities</h1>
      <p class="page-subtitle" data-contrast-check="locations-page-subtitle">Manage alert groups and monitored facility zone codes</p>
    </div>
    <button type="button" class="zone-summary-trigger" data-contrast-check="zone-summary-trigger">WFO CAE · 5 codes ▾</button>
    <div class="zone-codes-popover" style="position: static;">
      <div class="zone-popover-header">
        <span class="zone-popover-title" data-contrast-check="zone-popover-title">NWS Codes · Columbia Logistics HQ</span>
      </div>
      <div class="zone-popover-list">
        <div class="zone-popover-row">
          <span class="zone-popover-row-info">
            <span class="zone-popover-label" data-contrast-check="zone-popover-label">WFO:</span>
            <span class="zone-popover-code" data-contrast-check="zone-popover-code">CAE</span>
          </span>
        </div>
      </div>
    </div>
  </section>
</body>
</html>`;
}

async function launchCdpSession(chromeBin, url) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "farwarn-contrast-"));
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      url
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let stderrBuf = "";
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out waiting for headless Chrome DevTools URL. stderr: ${stderrBuf}`));
    }, 15000);

    proc.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });

    proc.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Chrome exited early with code ${code}. stderr: ${stderrBuf}`));
    });
  });

  // Discover page target WebSocket URL
  const debugOrigin = wsUrl.replace(/^ws:/, "http:").replace(/\/devtools\/browser\/.*$/, "");
  let pageWsUrl = null;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const res = await fetch(`${debugOrigin}/json/list`);
    const targets = await res.json();
    const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (page) {
      pageWsUrl = page.webSocketDebuggerUrl;
      break;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!pageWsUrl) {
    proc.kill("SIGKILL");
    throw new Error("Could not find page target in headless Chrome");
  }

  const ws = new WebSocket(pageWsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", () => resolve(), { once: true });
    ws.addEventListener("error", (err) => reject(err), { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });

  function send(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send("Runtime.enable");
  await send("Page.enable");

  // Wait for stylesheet to load
  for (let i = 0; i < 40; i += 1) {
    const ready = await send("Runtime.evaluate", {
      expression: "document.readyState === 'complete' && document.styleSheets.length > 0",
      returnByValue: true
    });
    if (ready?.result?.value === true) break;
    await new Promise((r) => setTimeout(r, 50));
  }

  return {
    send,
    async close() {
      try {
        ws.close();
      } catch {
        // Ignore close errors
      }
      proc.kill("SIGKILL");
      await new Promise((r) => setTimeout(r, 100));
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  };
}

const EVALUATE_CONTRAST_SCRIPT = `(themeName) => {
  document.documentElement.setAttribute("data-theme", themeName);
  // Force style recalculation
  void document.body.offsetHeight;

  function parseRgba(str) {
    const m = String(str || "").match(/rgba?\\(\\s*(\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)(?:\\s*[,/]\\s*(\\d+(?:\\.\\d+)?))?\\s*\\)/i);
    if (!m) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] === undefined ? 1 : Number(m[4])
    };
  }

  function compositeOver(fg, bg) {
    const alpha = fg.a + bg.a * (1 - fg.a);
    if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / alpha,
      g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / alpha,
      b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / alpha,
      a: alpha
    };
  }

  function effectiveBackground(el) {
    const layers = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const bg = parseRgba(getComputedStyle(cur).backgroundColor);
      if (bg.a > 0) {
        layers.push(bg);
        if (bg.a >= 0.999) break;
      }
      cur = cur.parentElement;
    }
    const base = themeName === "light" ? { r: 255, g: 255, b: 255, a: 1 } : { r: 10, g: 13, b: 20, a: 1 };
    let acc = base;
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      acc = compositeOver(layers[i], acc);
    }
    return acc;
  }

  function relLum(rgb) {
    const chan = [rgb.r, rgb.g, rgb.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
  }

  function contrastRatio(fg, bg) {
    const l1 = relLum(fg);
    const l2 = relLum(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  const results = [];
  for (const el of document.querySelectorAll("[data-contrast-check]")) {
    const cs = getComputedStyle(el);
    const fgRaw = parseRgba(cs.color);
    const bg = effectiveBackground(el);
    const fg = fgRaw.a < 1 ? compositeOver(fgRaw, bg) : fgRaw;
    const ratio = contrastRatio(fg, bg);
    results.push({
      id: el.getAttribute("data-contrast-check"),
      text: el.textContent.trim(),
      color: cs.color,
      background: cs.backgroundColor,
      ratio: Number(ratio.toFixed(2))
    });
  }
  return results;
}`;

test("browser contrast regression: Settings buttons, NHC links, tropical genesis chips, filter badges, and degraded cluster badges meet WCAG 2.2 AA (>= 4.5:1) in light and dark themes", async (t) => {
  const chromeBin = findChromiumBinary();
  if (!chromeBin) {
    t.skip("Headless Chrome/Chromium binary not available in this environment");
    return;
  }

  const styleCss = fs.readFileSync(STYLE_CSS_PATH, "utf8");
  const harnessHtml = buildContrastHarnessHtml();

  const server = http.createServer((req, res) => {
    if (req.url === "/style.css") {
      res.writeHead(200, { "Content-Type": "text/css; charset=utf-8" });
      res.end(styleCss);
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(harnessHtml);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;

  let session = null;
  try {
    session = await launchCdpSession(chromeBin, baseUrl);

    for (const theme of ["light", "dark"]) {
      const evalRes = await session.send("Runtime.evaluate", {
        expression: `(${EVALUATE_CONTRAST_SCRIPT})(${JSON.stringify(theme)})`,
        returnByValue: true
      });
      const items = evalRes?.result?.value;
      assert.ok(Array.isArray(items) && items.length >= 14, `[${theme}] Expected >= 14 contrast-checked elements`);

      const failures = items.filter((item) => item.ratio < 4.5);
      assert.deepEqual(
        failures,
        [],
        `[${theme}] WCAG 2.2 AA (< 4.5:1) contrast failures:\n${failures
          .map((f) => `  - ${f.id} ("${f.text}"): ${f.ratio}:1 (color=${f.color}, bg=${f.background})`)
          .join("\n")}`
      );
    }
  } finally {
    if (session) await session.close();
    server.close();
  }
});
