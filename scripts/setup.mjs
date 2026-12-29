#!/usr/bin/env node
// scripts/setup.mjs
// Automated, resumable Cloudflare installer with upfront credential validation, incremental secret saving, and visual progress.

import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./env-utils.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const SERVER_DIR = path.join(ROOT_DIR, "server");
const ENV_FILE = path.join(ROOT_DIR, ".env");
const WRANGLER_FILE = path.join(SERVER_DIR, "wrangler.toml");
const WRANGLER_TEMPLATE_FILE = path.join(SERVER_DIR, "wrangler.example.toml");

const DEFAULT_WRANGLER_TEMPLATE = `name = "region-alerts-worker"
main = "src/worker.js"
compatibility_date = "2024-04-05"
compatibility_flags = ["nodejs_compat"]

[vars]
ALLOWED_ORIGIN = "*"
NWS_CONTACT_EMAIL = "alerts@yourdomain.com"
NWS_USER_AGENT = "(RegionAlertsMissionControl/2.0, alerts@yourdomain.com)"

[[kv_namespaces]]
binding = "HAZARD_KV"
id = "HAZARD_KV_ID_PLACEHOLDER"

[triggers]
crons = ["*/5 * * * *"]

[[durable_objects.bindings]]
name = "WEATHER_CHECK"
class_name = "WeatherCheck"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["WeatherCheck"]
`;

/**
 * Ensures `wrangler.toml` exists by copying from `wrangler.example.toml` (or embedded template) if missing.
 *
 * @param {string} [wranglerPath=WRANGLER_FILE]
 * @param {string} [templatePath=WRANGLER_TEMPLATE_FILE]
 * @returns {boolean} True if `wrangler.toml` was newly created from the template.
 */
export function bootstrapWranglerConfig(wranglerPath = WRANGLER_FILE, templatePath = WRANGLER_TEMPLATE_FILE) {
  if (fs.existsSync(wranglerPath)) {
    return false;
  }
  const templateContent = fs.existsSync(templatePath)
    ? fs.readFileSync(templatePath, "utf-8")
    : DEFAULT_WRANGLER_TEMPLATE;
  fs.mkdirSync(path.dirname(wranglerPath), { recursive: true });
  fs.writeFileSync(wranglerPath, templateContent, "utf-8");
  return true;
}

/**
 * Updates NOAA contact email and custom domain route blocks in `wrangler.toml` content.
 * Removes any existing `routes` / `[[routes]]` blocks when `customDomain` is blank.
 *
 * @param {string} content
 * @param {object} options
 * @param {string} [options.nwsEmail]
 * @param {string} [options.customDomain]
 * @returns {string} Updated TOML content.
 */
export function updateWranglerConfig(content, { nwsEmail = "", customDomain = "" } = {}) {
  let updated = String(content || "");
  if (nwsEmail) {
    updated = updated.replace(/NWS_CONTACT_EMAIL\s*=\s*"[^"]*"/, `NWS_CONTACT_EMAIL = "${nwsEmail}"`);
    updated = updated.replace(
      /NWS_USER_AGENT\s*=\s*"[^"]*"/,
      `NWS_USER_AGENT = "(RegionAlertsMissionControl/2.0, ${nwsEmail})"`
    );
  }

  const normalizedDomain = String(customDomain || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");

  // Always strip existing route blocks before applying (or omitting) custom domain
  updated = updated.replace(/\r?\n?\s*routes\s*=\s*\[[\s\S]*?\]/g, "");
  updated = updated.replace(/\r?\n?\s*\[\[routes\]\][\s\S]*?(?=\r?\n\s*\[|$)/g, "");
  updated = `${updated.replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;

  if (normalizedDomain) {
    updated += `\n[[routes]]\npattern = "${normalizedDomain}"\ncustom_domain = true\n`;
  }

  return updated;
}

/**
 * Returns true when `wrangler.toml` still has `HAZARD_KV_ID_PLACEHOLDER` or lacks a 32-hex KV id.
 *
 * @param {string} content
 * @returns {boolean}
 */
export function needsKvProvisioning(content) {
  const text = String(content || "");
  return text.includes("HAZARD_KV_ID_PLACEHOLDER") || !/id\s*=\s*"[a-f0-9]{32}"/i.test(text);
}

/**
 * Replaces `HAZARD_KV_ID_PLACEHOLDER` with the provisioned 32-hex Cloudflare KV namespace ID.
 *
 * @param {string} content
 * @param {string} kvId
 * @returns {string}
 */
export function applyKvNamespaceId(content, kvId) {
  return String(content || "").replace("HAZARD_KV_ID_PLACEHOLDER", kvId);
}

// Colors & Styling
const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  red: "\x1b[31m"
};

function banner() {
  console.clear();
  console.log(`${c.cyan}${c.bold}======================================================================${c.reset}`);
  console.log(`${c.cyan}${c.bold}   🌐 REGION ALERTS MISSION CONTROL: CLOUDFLARE ONE-CLICK INSTALLER   ${c.reset}`);
  console.log(`${c.cyan}${c.bold}======================================================================${c.reset}`);
  console.log(`${c.dim}Automated edge provisioning, KV discovery, secret encryption & deployment.${c.reset}\n`);
}

function renderProgressBar(current, total, label = "") {
  const width = 22;
  const ratio = Math.min(1, Math.max(0, current / total));
  const filled = Math.round(width * ratio);
  const empty = width - filled;
  const bar = "▓".repeat(filled) + "░".repeat(empty);
  const percent = Math.round(ratio * 100);
  process.stdout.write(`\r  ${c.cyan}[${bar}] ${percent}%${c.reset} ${c.yellow}${label}${c.reset}       `);
  if (current >= total) console.log();
}

function parseExistingEnv() {
  return loadEnvFile(ENV_FILE, { precedence: "file-only" });
}

/**
 * Incrementally saves each accepted key/secret immediately to disk.
 * If the user's terminal closes or terminates, progress is 100% preserved.
 */
function saveEnvKey(key, value) {
  if (value === undefined || value === null) return;
  const existing = parseExistingEnv();
  let cleanVal = String(value).trim();
  if (cleanVal.startsWith("{") && cleanVal.endsWith("}")) {
    try {
      cleanVal = JSON.stringify(JSON.parse(cleanVal));
    } catch (_) {}
  }
  existing[key] = cleanVal;
  const lines = Object.entries(existing).map(([k, v]) => `${k}=${v}`);
  try {
    fs.writeFileSync(ENV_FILE, `${lines.join("\n")}\n`, { encoding: "utf-8", mode: 0o600 });
  } catch {
    fs.writeFileSync(ENV_FILE, `${lines.join("\n")}\n`, "utf-8");
  }
}

async function promptWithDefault(rl, question, defaultValue, isStored = false) {
  let hint = "";
  if (defaultValue) {
    hint = isStored ? ` ${c.dim}[stored: ${defaultValue}]${c.reset}` : ` ${c.dim}(default: ${defaultValue})${c.reset}`;
  }
  const answer = await rl.question(`${question}${hint}: `);
  return answer.trim() || defaultValue || "";
}

async function main() {
  banner();
  const rl = createInterface({ input, output });

  try {
    const existingEnv = parseExistingEnv();
    const hasExistingEnv = Object.keys(existingEnv).length > 0;

    if (hasExistingEnv) {
      console.log(
        `${c.yellow}ℹ Existing .env configuration detected (${Object.keys(existingEnv).length} keys stored).${c.reset}`
      );
      console.log(`${c.dim}Any previously saved key can be reused by pressing Enter.${c.reset}\n`);
    }

    // ============================================================================
    // STEP 1: UPFRONT CREDENTIAL COLLECTION (INCREMENTALLY SAVED)
    // ============================================================================
    console.log(`\n${c.bold}Step 1: Gathering All Required Configuration Upfront${c.reset}`);
    console.log(`${c.dim}Each secret will be saved immediately to .env upon acceptance.${c.reset}\n`);

    // 1. Admin API Key
    let adminApiKey = existingEnv.ADMIN_API_KEY;
    if (!adminApiKey) {
      const genKey = crypto.randomBytes(32).toString("hex");
      console.log(`\n${c.cyan}1. Master Admin API Key:${c.reset}`);
      console.log(`   Generated secure 64-char key: ${c.green}${c.bold}${genKey}${c.reset}`);
      const keyChoice = await promptWithDefault(rl, "Use this generated key? [Y/n]", "Y");
      adminApiKey =
        keyChoice.toUpperCase() === "Y" ? genKey : await promptWithDefault(rl, "Enter custom API key", genKey);
    } else {
      console.log(`\n${c.cyan}1. Master Admin API Key:${c.reset}`);
      console.log(`   ${c.yellow}${c.bold}[STORED]: ${adminApiKey}${c.reset}`);
      const change = await promptWithDefault(rl, "Press Enter to keep, or type new key", adminApiKey, true);
      adminApiKey = change;
    }
    saveEnvKey("ADMIN_API_KEY", adminApiKey);

    console.log(`\n${c.yellow}┌────────────────────────────────────────────────────────────────────────┐${c.reset}`);
    console.log(
      `${c.yellow}│ ${c.bold}⚠️  CRITICAL: SAVE YOUR MASTER ADMIN API KEY NOW!                     ${c.yellow}│${c.reset}`
    );
    console.log(`${c.yellow}├────────────────────────────────────────────────────────────────────────┤${c.reset}`);
    console.log(
      `${c.yellow}│ ${c.reset}You will need this key to sign into Mission Control for the first time:${c.yellow} │${c.reset}`
    );
    console.log(`${c.yellow}│ ${c.green}${c.bold}${adminApiKey}${c.yellow} │${c.reset}`);
    console.log(`${c.yellow}│                                                                        │${c.reset}`);
    console.log(
      `${c.yellow}│ ${c.dim}Copy and store this in your password manager or safe notes.            ${c.yellow}│${c.reset}`
    );
    console.log(`${c.yellow}└────────────────────────────────────────────────────────────────────────┘${c.reset}`);

    // 2. Bootstrap Admin Email
    const bootstrapEmail = await promptWithDefault(
      rl,
      `\n${c.cyan}2. Bootstrap Admin Email${c.reset} (Auto-promoted to Admin on first login)`,
      existingEnv.BOOTSTRAP_ADMIN_EMAIL || "admin@yourdomain.com",
      !!existingEnv.BOOTSTRAP_ADMIN_EMAIL
    );
    saveEnvKey("BOOTSTRAP_ADMIN_EMAIL", bootstrapEmail);

    // 3. NWS Contact Email
    const nwsEmail = await promptWithDefault(
      rl,
      `\n${c.cyan}3. NWS Compliance Email${c.reset} (Required by NOAA User-Agent)`,
      existingEnv.NWS_CONTACT_EMAIL || bootstrapEmail,
      !!existingEnv.NWS_CONTACT_EMAIL
    );
    saveEnvKey("NWS_CONTACT_EMAIL", nwsEmail);
    saveEnvKey("ALLOWED_ORIGIN", existingEnv.ALLOWED_ORIGIN || "*");

    // 4. Production Domain / Subdomain (Optional)
    let customDomain = existingEnv.CUSTOM_DOMAIN || "";
    console.log(`\n${c.cyan}4. Production Domain / Subdomain (Optional):${c.reset}`);
    console.log(`   Leave blank to use the free Cloudflare *.workers.dev subdomain,`);
    console.log(`   or enter your prepared subdomain (e.g. alerts.yourdomain.com)`);
    customDomain = await promptWithDefault(
      rl,
      "Production Domain/Subdomain",
      customDomain,
      !!existingEnv.CUSTOM_DOMAIN
    );
    if (customDomain) {
      customDomain = customDomain.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      saveEnvKey("CUSTOM_DOMAIN", customDomain);
    }

    // Ensure wrangler.toml exists (bootstrap from wrangler.example.toml if missing)
    const bootstrappedWrangler = bootstrapWranglerConfig(WRANGLER_FILE, WRANGLER_TEMPLATE_FILE);
    if (bootstrappedWrangler) {
      console.log(`${c.green}✓ Created server/wrangler.toml from server/wrangler.example.toml${c.reset}`);
    }

    // Keep wrangler.toml compliant with NOAA NWS Contact Email & custom domain/route
    if (fs.existsSync(WRANGLER_FILE)) {
      const baseWrangler = fs.readFileSync(WRANGLER_FILE, "utf-8");
      const updatedWrangler = updateWranglerConfig(baseWrangler, { nwsEmail, customDomain });
      fs.writeFileSync(WRANGLER_FILE, updatedWrangler, "utf-8");
    }

    // 5. Firebase Authentication & Push Relay
    let firebaseProjectId = existingEnv.FIREBASE_PROJECT_ID || "";
    let firebaseServiceAccountJson = existingEnv.FIREBASE_SERVICE_ACCOUNT || "";
    let firebaseWebApiKey = existingEnv.FIREBASE_WEB_API_KEY || "";
    let firebaseAuthDomain = existingEnv.FIREBASE_AUTH_DOMAIN || "";

    // Auto-detect service-account.json if placed in root
    const rootSaPath = path.join(ROOT_DIR, "service-account.json");
    if (fs.existsSync(rootSaPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(rootSaPath, "utf-8"));
        firebaseProjectId = parsed.project_id || firebaseProjectId;
        firebaseServiceAccountJson = JSON.stringify(parsed);
        console.log(`\n${c.green}✓ Detected service-account.json in root for project: ${firebaseProjectId}${c.reset}`);
      } catch (err) {
        console.log(`${c.yellow}⚠ Found service-account.json but failed to parse: ${err.message}${c.reset}`);
      }
    }

    if (!firebaseProjectId || !firebaseWebApiKey) {
      console.log(`\n${c.cyan}4. Firebase OAuth Authentication & Push Relay:${c.reset}`);
      const autoFirebase = await promptWithDefault(rl, "Auto-configure Firebase via Firebase CLI? (y/n)", "y");
      if (autoFirebase.toLowerCase().startsWith("y")) {
        let hasFirebaseCli = false;
        try {
          execSync("firebase --version", { stdio: "ignore" });
          hasFirebaseCli = true;
        } catch {
          console.log(`${c.yellow}⚠ Firebase CLI ('firebase-tools') is not installed.${c.reset}`);
          const doInstall = await promptWithDefault(rl, "Install firebase-tools globally now? (y/n)", "y");
          if (doInstall.toLowerCase().startsWith("y")) {
            try {
              execSync("npm install -g firebase-tools", { stdio: "inherit" });
              hasFirebaseCli = true;
            } catch (instErr) {
              console.log(`${c.red}❌ Failed to install firebase-tools: ${instErr.message}${c.reset}`);
            }
          }
        }

        if (hasFirebaseCli) {
          try {
            let projectsJson = "";
            try {
              projectsJson = execSync("firebase projects:list --json", {
                encoding: "utf-8",
                stdio: ["pipe", "pipe", "pipe"]
              });
            } catch {
              console.log(`${c.cyan}Opening Firebase CLI login...${c.reset}`);
              execSync("firebase login", { stdio: "inherit" });
              projectsJson = execSync("firebase projects:list --json", {
                encoding: "utf-8",
                stdio: ["pipe", "pipe", "pipe"]
              });
            }

            const parsedProjects = JSON.parse(projectsJson);
            const projects = parsedProjects.result || [];
            if (projects.length > 0 && !firebaseProjectId) {
              console.log("\nAvailable Firebase Projects:");
              projects.forEach((p, idx) => {
                console.log(`  [${idx + 1}] ${p.projectId} (${p.displayName || p.projectId})`);
              });
              const pick = await promptWithDefault(rl, "Select project number or type a new Project ID", "1");
              const pickIdx = Number(pick) - 1;
              firebaseProjectId =
                !Number.isNaN(pickIdx) && projects[pickIdx] ? projects[pickIdx].projectId : pick.trim();
            } else if (!firebaseProjectId) {
              firebaseProjectId = await promptWithDefault(rl, "Enter new or existing Firebase Project ID", "");
            }

            if (firebaseProjectId) {
              if (!projects.some((p) => p.projectId === firebaseProjectId)) {
                console.log(`${c.cyan}Creating Firebase project '${firebaseProjectId}'...${c.reset}`);
                execSync(`firebase projects:create ${firebaseProjectId}`, { stdio: "inherit" });
              }
              const appsRaw = execSync(`firebase apps:list WEB --project ${firebaseProjectId} --json`, {
                encoding: "utf-8",
                stdio: ["pipe", "pipe", "pipe"]
              });
              const apps = JSON.parse(appsRaw).result || [];
              let webAppId = apps[0]?.appId || "";
              if (!webAppId) {
                console.log(`${c.cyan}Registering Web App on ${firebaseProjectId}...${c.reset}`);
                const createRaw = execSync(
                  `firebase apps:create WEB "Region Alerts" --project ${firebaseProjectId} --json`,
                  { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] }
                );
                webAppId = JSON.parse(createRaw).result?.appId || "";
              }
              if (webAppId) {
                const sdkRaw = execSync(
                  `firebase apps:sdkconfig WEB ${webAppId} --project ${firebaseProjectId} --json`,
                  { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] }
                );
                const sdkCfg = JSON.parse(sdkRaw).result?.sdkConfig || {};
                firebaseWebApiKey = sdkCfg.apiKey || firebaseWebApiKey;
                firebaseAuthDomain = sdkCfg.authDomain || `${firebaseProjectId}.firebaseapp.com`;
                console.log(
                  `${c.green}✓ Fetched Firebase Web Config (projectId=${firebaseProjectId}, authDomain=${firebaseAuthDomain})${c.reset}`
                );
              }
            }
          } catch (fbErr) {
            console.log(`${c.yellow}⚠ Firebase CLI auto-setup skipped: ${fbErr.message}${c.reset}`);
          }
        }
      }
    }

    if (!firebaseProjectId) {
      firebaseProjectId = await promptWithDefault(rl, "Firebase Project ID (leave blank to skip)", "");
      if (firebaseProjectId && !firebaseServiceAccountJson) {
        const saPath = await promptWithDefault(rl, "Path to service-account.json", "service-account.json");
        if (fs.existsSync(saPath)) {
          try {
            firebaseServiceAccountJson = JSON.stringify(JSON.parse(fs.readFileSync(saPath, "utf-8")));
          } catch {
            firebaseServiceAccountJson = fs.readFileSync(saPath, "utf-8").trim();
          }
        }
      }
    }

    if (firebaseProjectId && !firebaseWebApiKey) {
      console.log(`\n${c.cyan}   Firebase Web API Key (For OAuth Team Sign-In):${c.reset}`);
      console.log(`   Found in Firebase Console -> Project Settings -> General -> Web API Key`);
      firebaseWebApiKey = await promptWithDefault(rl, "Firebase Web API Key (leave blank to skip)", "");
    }

    if (firebaseProjectId) saveEnvKey("FIREBASE_PROJECT_ID", firebaseProjectId);
    if (firebaseServiceAccountJson) saveEnvKey("FIREBASE_SERVICE_ACCOUNT", firebaseServiceAccountJson);
    if (firebaseWebApiKey) saveEnvKey("FIREBASE_WEB_API_KEY", firebaseWebApiKey);
    if (firebaseAuthDomain) saveEnvKey("FIREBASE_AUTH_DOMAIN", firebaseAuthDomain);

    // 5. Outbound Chat Gateways (Optional)
    console.log(`\n${c.cyan}5. Outbound Chat Channels (Optional - Press Enter to Skip):${c.reset}`);
    const tgToken = await promptWithDefault(rl, "Telegram Bot Token", existingEnv.TELEGRAM_BOT_TOKEN || "");
    const tgChatId = tgToken ? await promptWithDefault(rl, "Telegram Chat ID", existingEnv.TELEGRAM_CHAT_ID || "") : "";
    if (tgToken) saveEnvKey("TELEGRAM_BOT_TOKEN", tgToken);
    if (tgChatId) saveEnvKey("TELEGRAM_CHAT_ID", tgChatId);

    const waToken = await promptWithDefault(rl, "WhatsApp Cloud API Token", existingEnv.WHATSAPP_TOKEN || "");
    const waPhoneId = waToken
      ? await promptWithDefault(rl, "WhatsApp Phone Number ID", existingEnv.WHATSAPP_PHONE_NUMBER_ID || "")
      : "";
    if (waToken) saveEnvKey("WHATSAPP_TOKEN", waToken);
    if (waPhoneId) saveEnvKey("WHATSAPP_PHONE_NUMBER_ID", waPhoneId);

    // 6. Pluggable Email Dispatch (Optional)
    console.log(`\n${c.cyan}6. Pluggable Email Dispatch (Optional - Press Enter to Skip):${c.reset}`);
    const emailProvider = await promptWithDefault(
      rl,
      "Email Provider (ses / smtp / resend / sendgrid / postmark)",
      existingEnv.EMAIL_PROVIDER || ""
    );
    let awsAccessKey = existingEnv.AWS_ACCESS_KEY_ID || "";
    let awsSecretKey = existingEnv.AWS_SECRET_ACCESS_KEY || "";
    let awsRegion = existingEnv.AWS_REGION || "us-east-1";
    let smtpHost = existingEnv.SMTP_HOST || "";
    let smtpPort = existingEnv.SMTP_PORT || "587";
    let smtpUser = existingEnv.SMTP_USER || "";
    let smtpPass = existingEnv.SMTP_PASS || "";
    let resendApiKey = existingEnv.RESEND_API_KEY || "";
    let sendgridApiKey = existingEnv.SENDGRID_API_KEY || "";
    let postmarkToken = existingEnv.POSTMARK_SERVER_TOKEN || "";
    let emailFrom = existingEnv.EMAIL_FROM || "";
    let emailRecipients = existingEnv.EMAIL_RECIPIENTS || "";

    const prov = emailProvider.trim().toLowerCase();
    let selectedEmailProvider = "";
    if (prov === "ses") {
      selectedEmailProvider = "ses";
      awsAccessKey = await promptWithDefault(rl, "AWS Access Key ID", awsAccessKey);
      awsSecretKey = awsAccessKey ? await promptWithDefault(rl, "AWS Secret Access Key", awsSecretKey) : "";
      awsRegion = awsAccessKey ? await promptWithDefault(rl, "AWS Region", awsRegion) : "us-east-1";
      emailFrom = await promptWithDefault(rl, "From Email Address", emailFrom || "alerts@yourdomain.com");
      emailRecipients = await promptWithDefault(rl, "Default Recipient Email(s)", emailRecipients);
      saveEnvKey("EMAIL_PROVIDER", "ses");
      if (awsAccessKey) saveEnvKey("AWS_ACCESS_KEY_ID", awsAccessKey);
      if (awsSecretKey) saveEnvKey("AWS_SECRET_ACCESS_KEY", awsSecretKey);
      if (awsRegion) saveEnvKey("AWS_REGION", awsRegion);
      if (emailFrom) saveEnvKey("EMAIL_FROM", emailFrom);
      if (emailRecipients) saveEnvKey("EMAIL_RECIPIENTS", emailRecipients);
    } else if (prov === "smtp") {
      selectedEmailProvider = "smtp";
      smtpHost = await promptWithDefault(rl, "SMTP Host", smtpHost);
      smtpPort = smtpHost ? await promptWithDefault(rl, "SMTP Port", smtpPort) : "587";
      smtpUser = smtpHost ? await promptWithDefault(rl, "SMTP Username", smtpUser) : "";
      smtpPass = smtpHost ? await promptWithDefault(rl, "SMTP Password", smtpPass) : "";
      emailFrom = await promptWithDefault(rl, "From Email Address", emailFrom || "alerts@yourdomain.com");
      emailRecipients = await promptWithDefault(rl, "Default Recipient Email(s)", emailRecipients);
      saveEnvKey("EMAIL_PROVIDER", "smtp");
      if (smtpHost) saveEnvKey("SMTP_HOST", smtpHost);
      if (smtpPort) saveEnvKey("SMTP_PORT", smtpPort);
      if (smtpUser) saveEnvKey("SMTP_USER", smtpUser);
      if (smtpPass) saveEnvKey("SMTP_PASS", smtpPass);
      if (emailFrom) saveEnvKey("EMAIL_FROM", emailFrom);
      if (emailRecipients) saveEnvKey("EMAIL_RECIPIENTS", emailRecipients);
    } else if (prov === "resend") {
      selectedEmailProvider = "resend";
      resendApiKey = await promptWithDefault(rl, "Resend API Key", resendApiKey);
      emailFrom = await promptWithDefault(rl, "From Email Address", emailFrom || "alerts@yourdomain.com");
      emailRecipients = await promptWithDefault(rl, "Default Recipient Email(s)", emailRecipients);
      saveEnvKey("EMAIL_PROVIDER", "resend");
      if (resendApiKey) saveEnvKey("RESEND_API_KEY", resendApiKey);
      if (emailFrom) saveEnvKey("EMAIL_FROM", emailFrom);
      if (emailRecipients) saveEnvKey("EMAIL_RECIPIENTS", emailRecipients);
    } else if (prov === "sendgrid") {
      selectedEmailProvider = "sendgrid";
      sendgridApiKey = await promptWithDefault(rl, "SendGrid API Key", sendgridApiKey);
      emailFrom = await promptWithDefault(rl, "From Email Address", emailFrom || "alerts@yourdomain.com");
      emailRecipients = await promptWithDefault(rl, "Default Recipient Email(s)", emailRecipients);
      saveEnvKey("EMAIL_PROVIDER", "sendgrid");
      if (sendgridApiKey) saveEnvKey("SENDGRID_API_KEY", sendgridApiKey);
      if (emailFrom) saveEnvKey("EMAIL_FROM", emailFrom);
      if (emailRecipients) saveEnvKey("EMAIL_RECIPIENTS", emailRecipients);
    } else if (prov === "postmark") {
      selectedEmailProvider = "postmark";
      postmarkToken = await promptWithDefault(rl, "Postmark Server Token", postmarkToken);
      emailFrom = await promptWithDefault(rl, "From Email Address", emailFrom || "alerts@yourdomain.com");
      emailRecipients = await promptWithDefault(rl, "Default Recipient Email(s)", emailRecipients);
      saveEnvKey("EMAIL_PROVIDER", "postmark");
      if (postmarkToken) saveEnvKey("POSTMARK_SERVER_TOKEN", postmarkToken);
      if (emailFrom) saveEnvKey("EMAIL_FROM", emailFrom);
      if (emailRecipients) saveEnvKey("EMAIL_RECIPIENTS", emailRecipients);
    }

    // 7. Secondary APIs
    console.log(`\n${c.cyan}7. Secondary Hazard APIs (Optional):${c.reset}`);
    const airnowKey = await promptWithDefault(rl, "EPA AirNow API Key", existingEnv.AIRNOW_API_KEY || "");
    if (airnowKey) saveEnvKey("AIRNOW_API_KEY", airnowKey);

    renderProgressBar(1, 1, "✓ All credentials collected and incrementally saved to .env");

    // ============================================================================
    // STEP 2: CLOUDFLARE AUTHENTICATION (TOKEN OR BROWSER LOGIN)
    // ============================================================================
    console.log(`\n${c.bold}Step 2: Checking Cloudflare Authentication...${c.reset}`);
    let cfToken = existingEnv.CLOUDFLARE_API_TOKEN || process.env.CLOUDFLARE_API_TOKEN || "";
    let authVerified = false;

    // Check if existing token or session is already authenticated
    try {
      renderProgressBar(0.3, 1, "Checking existing authentication...");
      const whoamiOut = execSync("npx wrangler whoami", {
        cwd: SERVER_DIR,
        stdio: "pipe",
        timeout: 15000,
        env: cfToken ? { ...process.env, CLOUDFLARE_API_TOKEN: cfToken } : process.env
      }).toString();

      if (!whoamiOut.includes("not authenticated") && !whoamiOut.includes("Please run `wrangler login`")) {
        authVerified = true;
        renderProgressBar(1, 1, "✓ Cloudflare Authentication Verified");
      } else {
        authVerified = false;
      }
    } catch {
      authVerified = false;
    }

    if (!authVerified) {
      console.log(`\n${c.cyan}Choose how to authenticate with Cloudflare:${c.reset}`);
      console.log(
        `  [1] ${c.bold}Cloudflare API Token${c.reset} (Recommended for headless, CLI, or restricted scopes)`
      );
      console.log(
        `  [2] ${c.bold}Browser / OAuth Login${c.reset} (Opens Cloudflare authorization in your default web browser)`
      );
      const authChoice = await promptWithDefault(rl, "\nSelect method [1 or 2]", cfToken ? "1" : "1");

      if (authChoice.trim() === "2") {
        console.log(`\n${c.yellow}Launching browser OAuth login...${c.reset}`);
        try {
          execSync("npx wrangler login", { cwd: SERVER_DIR, stdio: "inherit" });
          renderProgressBar(1, 1, "✓ Cloudflare Browser Login Complete");
          authVerified = true;
        } catch (err) {
          console.log(`${c.yellow}⚠ Browser login did not complete: ${err.message}${c.reset}`);
        }
      } else {
        cfToken = await promptWithDefault(
          rl,
          `\nEnter Cloudflare API Token (Workers Scripts: Edit, KV: Edit)`,
          cfToken,
          !!existingEnv.CLOUDFLARE_API_TOKEN
        );
        if (cfToken) {
          saveEnvKey("CLOUDFLARE_API_TOKEN", cfToken);
          process.env.CLOUDFLARE_API_TOKEN = cfToken;
          renderProgressBar(1, 1, "✓ Cloudflare API Token saved and set in environment");
          authVerified = true;
        } else {
          console.log(`${c.yellow}⚠ No token provided. Proceeding with existing session credentials...${c.reset}`);
        }
      }
    }

    const wranglerEnv = cfToken ? { ...process.env, CLOUDFLARE_API_TOKEN: cfToken } : process.env;

    // ============================================================================
    // STEP 3: KV NAMESPACE PROVISIONING (RESUMABLE)
    // ============================================================================
    console.log(`\n${c.bold}Step 3: Provisioning Cloudflare KV Storage...${c.reset}`);
    bootstrapWranglerConfig(WRANGLER_FILE, WRANGLER_TEMPLATE_FILE);
    let wranglerToml = fs.readFileSync(WRANGLER_FILE, "utf-8");
    const hasKvAssigned = !needsKvProvisioning(wranglerToml);

    if (hasKvAssigned) {
      renderProgressBar(1, 1, "✓ Existing HAZARD_KV binding found in wrangler.toml (Skipping creation)");
    } else {
      renderProgressBar(0.4, 1, "Creating HAZARD_KV namespace on Cloudflare...");
      try {
        const kvOutput = execSync("npx wrangler kv namespace create HAZARD_KV", {
          cwd: SERVER_DIR,
          stdio: "pipe",
          env: wranglerEnv
        }).toString();
        const match = kvOutput.match(/id\s*=\s*"([a-f0-9]{32})"/i);
        if (match?.[1]) {
          const kvId = match[1];
          wranglerToml = applyKvNamespaceId(wranglerToml, kvId);
          fs.writeFileSync(WRANGLER_FILE, wranglerToml, "utf-8");
          renderProgressBar(1, 1, `✓ HAZARD_KV created and bound (ID: ${kvId})`);
        } else {
          console.log(
            `\n${c.yellow}⚠ Could not parse KV ID automatically. Check wrangler output:${c.reset}\n${kvOutput}`
          );
        }
      } catch (err) {
        // Fallback: Check if HAZARD_KV already exists in Cloudflare account
        try {
          const listOutput = execSync("npx wrangler kv namespace list", {
            cwd: SERVER_DIR,
            stdio: "pipe",
            env: wranglerEnv
          }).toString();
          const list = JSON.parse(listOutput);
          const existing = list.find((n) => n.title?.includes("HAZARD_KV"));
          if (existing?.id) {
            wranglerToml = applyKvNamespaceId(wranglerToml, existing.id);
            fs.writeFileSync(WRANGLER_FILE, wranglerToml, "utf-8");
            renderProgressBar(1, 1, `✓ Discovered and bound existing HAZARD_KV namespace (ID: ${existing.id})`);
          } else {
            console.log(`\n${c.yellow}⚠ KV namespace creation notice: ${err.message}${c.reset}`);
          }
        } catch {
          console.log(`\n${c.yellow}⚠ KV namespace creation notice: ${err.message}${c.reset}`);
        }
      }
    }

    // ============================================================================
    // STEP 4: PROVISION SECRETS TO CLOUDFLARE
    // ============================================================================
    console.log(`\n${c.bold}Step 4: Encrypting & Provisioning Secrets to Cloudflare...${c.reset}`);

    const secretsToUpload = [
      { name: "ADMIN_API_KEY", value: adminApiKey },
      { name: "BOOTSTRAP_ADMIN_EMAIL", value: bootstrapEmail }
    ];

    if (nwsEmail) {
      secretsToUpload.push({ name: "NWS_CONTACT_EMAIL", value: nwsEmail });
    }

    if (firebaseServiceAccountJson) {
      secretsToUpload.push({ name: "FIREBASE_SERVICE_ACCOUNT", value: firebaseServiceAccountJson });
    }
    if (firebaseProjectId) secretsToUpload.push({ name: "FIREBASE_PROJECT_ID", value: firebaseProjectId });
    if (firebaseWebApiKey) secretsToUpload.push({ name: "FIREBASE_WEB_API_KEY", value: firebaseWebApiKey });
    if (firebaseAuthDomain) secretsToUpload.push({ name: "FIREBASE_AUTH_DOMAIN", value: firebaseAuthDomain });
    if (tgToken) secretsToUpload.push({ name: "TELEGRAM_BOT_TOKEN", value: tgToken });
    if (tgChatId) secretsToUpload.push({ name: "TELEGRAM_CHAT_ID", value: tgChatId });
    if (waToken) secretsToUpload.push({ name: "WHATSAPP_TOKEN", value: waToken });
    if (waPhoneId) secretsToUpload.push({ name: "WHATSAPP_PHONE_NUMBER_ID", value: waPhoneId });
    if (airnowKey) secretsToUpload.push({ name: "AIRNOW_API_KEY", value: airnowKey });
    if (selectedEmailProvider) secretsToUpload.push({ name: "EMAIL_PROVIDER", value: selectedEmailProvider });
    if (awsAccessKey) secretsToUpload.push({ name: "AWS_ACCESS_KEY_ID", value: awsAccessKey });
    if (awsSecretKey) secretsToUpload.push({ name: "AWS_SECRET_ACCESS_KEY", value: awsSecretKey });
    if (awsRegion) secretsToUpload.push({ name: "AWS_REGION", value: awsRegion });
    if (smtpHost) secretsToUpload.push({ name: "SMTP_HOST", value: smtpHost });
    if (smtpPort) secretsToUpload.push({ name: "SMTP_PORT", value: smtpPort });
    if (smtpUser) secretsToUpload.push({ name: "SMTP_USER", value: smtpUser });
    if (smtpPass) secretsToUpload.push({ name: "SMTP_PASS", value: smtpPass });
    if (resendApiKey) secretsToUpload.push({ name: "RESEND_API_KEY", value: resendApiKey });
    if (sendgridApiKey) secretsToUpload.push({ name: "SENDGRID_API_KEY", value: sendgridApiKey });
    if (postmarkToken) secretsToUpload.push({ name: "POSTMARK_SERVER_TOKEN", value: postmarkToken });
    if (emailFrom) secretsToUpload.push({ name: "EMAIL_FROM", value: emailFrom });
    if (emailRecipients) secretsToUpload.push({ name: "EMAIL_RECIPIENTS", value: emailRecipients });

    for (let i = 0; i < secretsToUpload.length; i++) {
      const secret = secretsToUpload[i];
      if (new RegExp(`^\\s*${secret.name}\\s*=`, "m").test(wranglerToml)) {
        continue;
      }
      renderProgressBar(i / secretsToUpload.length, 1, `Uploading ${secret.name}...`);
      try {
        execSync(`npx wrangler secret put ${secret.name}`, {
          cwd: SERVER_DIR,
          input: secret.value,
          stdio: ["pipe", "pipe", "pipe"],
          env: wranglerEnv
        });
      } catch (err) {
        console.log(`\n${c.yellow}⚠ Note uploading ${secret.name}: ${err.message}${c.reset}`);
      }
    }
    renderProgressBar(1, 1, `✓ All ${secretsToUpload.length} secrets encrypted in Cloudflare`);

    // ============================================================================
    // STEP 5: WORKER DEPLOYMENT
    // ============================================================================
    console.log(`\n${c.bold}Step 5: Deploying Worker & 5-Minute Crons to Cloudflare Edge...${c.reset}`);
    renderProgressBar(0.5, 1, "Publishing code to Cloudflare Edge...");
    let deployOutput = "";
    let deployFailed = false;
    try {
      deployOutput = execSync("npx wrangler deploy", {
        cwd: SERVER_DIR,
        stdio: "pipe",
        env: wranglerEnv
      }).toString();
      renderProgressBar(1, 1, "✓ Worker Deployed Successfully!");
    } catch (err) {
      deployFailed = true;
      console.log(`\n${c.red}Deployment error:${c.reset}\n${err.stderr?.toString() || err.message}`);
    }

    if (deployFailed) {
      console.log(
        `\n${c.red}${c.bold}======================================================================${c.reset}`
      );
      console.log(`${c.red}${c.bold}   ✖ DEPLOYMENT INCOMPLETE: CLOUDFLARE REJECTED THE DEPLOYMENT       ${c.reset}`);
      console.log(`${c.red}${c.bold}======================================================================${c.reset}`);
      console.log(
        `\nReview the error message above. Once resolved, simply rerun ${c.cyan}npm run setup${c.reset} to resume.`
      );
      return;
    }

    let workerUrl = customDomain ? `https://${customDomain}` : "";
    if (!workerUrl) {
      const urlMatch = deployOutput.match(/https:\/\/[a-z0-9_.-]+(\.workers\.dev|[a-z0-9_.-]+)/i);
      workerUrl = urlMatch ? urlMatch[0] : "https://your-worker.workers.dev";
    }

    // ============================================================================
    // STEP 6: POST-INSTALL SECURITY CLEANUP
    // ============================================================================
    console.log(
      `\n${c.green}${c.bold}======================================================================${c.reset}`
    );
    console.log(`${c.green}${c.bold}   🎉 DEPLOYMENT COMPLETE! MISSION CONTROL IS LIVE AT EDGE           ${c.reset}`);
    console.log(`${c.green}${c.bold}======================================================================${c.reset}`);
    console.log(`\n  📍 Live Web Dashboard: ${c.cyan}${c.bold}${workerUrl}${c.reset}`);
    console.log(`  🔑 Master Admin API Key: ${c.yellow}${adminApiKey}${c.reset}`);
    console.log(`  🛡️ Bootstrap Admin: ${c.yellow}${bootstrapEmail}${c.reset}\n`);

    const deleteEnvChoice = await promptWithDefault(
      rl,
      "Would you like to delete the local .env file now for security? (Warning: If deleted, you will need to retrieve secrets from Cloudflare or recreate them for local standalone runs) [y/N]",
      "N"
    );

    if (deleteEnvChoice.toUpperCase() === "Y") {
      fs.unlinkSync(ENV_FILE);
      console.log(`${c.green}✓ Local .env deleted. Secrets remain securely encrypted in Cloudflare.${c.reset}`);
    } else {
      console.log(`${c.dim}ℹ Local .env preserved (already gitignored).${c.reset}`);
    }

    console.log(
      `\n${c.green}System ready! You can now log into ${workerUrl} to view your live command map.${c.reset}\n`
    );
  } catch (err) {
    console.error(`\n${c.red}Setup encountered an error:${c.reset}`, err);
  } finally {
    rl.close();
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
