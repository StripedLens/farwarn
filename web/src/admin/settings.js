// web/src/admin/settings.js
// System configuration fetch, auth access policy, backup export modal, and emergency drills.

import { DROPDOWN_ALERT_CONFIG } from "../constants.js";
import { state } from "../core/state.js";
import { escapeHtml, showToast, showConfirmDialog } from "../core/utils.js";
import { apiRequest, formatApiError } from "../core/api.js";
import { openModal, closeModal } from "../core/modal.js";
import { uiIcon } from "../core/hazard_icons.js";

function initSessionAlertTypes(cfg) {
  state.sessionDisabledAlertTypes = JSON.parse(JSON.stringify(cfg?.disabledAlertTypes || {}));

  // Reconcile threshold dropdown providers
  const spcVal = cfg?.spc?.minRiskLevel !== undefined ? cfg.spc.minRiskLevel : 2;
  if (!state.sessionDisabledAlertTypes.spc && DROPDOWN_ALERT_CONFIG.spc) {
    state.sessionDisabledAlertTypes.spc = DROPDOWN_ALERT_CONFIG.spc.orderedTiers
      .filter((t) => t.level < Number(spcVal))
      .map((t) => t.key);
  }

  const wpcVal = cfg?.wpc?.minRiskLevel !== undefined ? cfg.wpc.minRiskLevel : 2;
  if (!state.sessionDisabledAlertTypes.wpc && DROPDOWN_ALERT_CONFIG.wpc) {
    state.sessionDisabledAlertTypes.wpc = DROPDOWN_ALERT_CONFIG.wpc.orderedTiers
      .filter((t) => t.level < Number(wpcVal))
      .map((t) => t.key);
  }
}

function mergeEffectiveConfig(sysCfg, effectiveConfig) {
  const base = sysCfg || {};
  if (!effectiveConfig) return sysCfg;
  return {
    ...base,
    ...effectiveConfig,
    channels: {
      push: { ...(base.channels?.push || {}), ...(effectiveConfig.channels?.push || {}) },
      telegram: { ...(base.channels?.telegram || {}), ...(effectiveConfig.channels?.telegram || {}) },
      whatsapp: { ...(base.channels?.whatsapp || {}), ...(effectiveConfig.channels?.whatsapp || {}) },
      signal: { ...(base.channels?.signal || {}), ...(effectiveConfig.channels?.signal || {}) },
      email: { ...(base.channels?.email || {}), ...(effectiveConfig.channels?.email || {}) }
    }
  };
}

export async function fetchSystemConfig() {
  try {
    const [sysCfgInit, prefData] = await Promise.all([
      apiRequest("/api/config").catch(() => null),
      apiRequest("/api/me/preferences").catch(() => null)
    ]);
    let sysCfg = sysCfgInit;
    if (prefData) {
      state.currentUserPrefs = prefData.prefs || null;
      state.availableTransports = prefData.availableTransports || {};
      if (prefData.effectiveConfig) {
        sysCfg = mergeEffectiveConfig(sysCfg, prefData.effectiveConfig);
      }
    }
    if (sysCfg) {
      state.systemConfig = sysCfg;
      initSessionAlertTypes(state.systemConfig);
      if (typeof window.hasUserStoredMapSettings === "function" && !window.hasUserStoredMapSettings()) {
        if (typeof window.loadAndApplyMapSettings === "function") {
          window.loadAndApplyMapSettings();
        }
      }
      if (typeof window.syncAllMapFilterCheckboxes === "function") window.syncAllMapFilterCheckboxes();
      if (typeof window.updateMapAlertFilterCountBadge === "function") window.updateMapAlertFilterCountBadge();
    }
  } catch (err) {
    console.warn("Could not fetch system configuration:", err.message);
  }
}

// --- DATA BACKUP & EXPORT ---
export async function exportAllSystemData() {
  const label = document.getElementById("export-status-label");
  try {
    if (label) label.innerHTML = `${uiIcon("clock", 13)} Generating comprehensive system export...`;
    const data = await apiRequest("/api/system/export");
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `region-alerts-system-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (label) {
      const exportSummary = `Exported successfully (${data.facilities?.length || 0} facilities, ${data.groups?.length || 0} groups).`;
      label.textContent = exportSummary;
      label.innerHTML = `${uiIcon("checkCircle", 13)} ${escapeHtml(exportSummary)}`;
      setTimeout(() => {
        label.textContent =
          "Instant JSON download containing all environment variables, group hierarchies, and facility registries.";
      }, 5000);
    }
    showToast("System configuration exported successfully!", "success");
  } catch (err) {
    const msg = formatApiError(err);
    if (label) label.innerHTML = `${uiIcon("xCircle", 13)} Export failed: ${escapeHtml(msg)}`;
    showToast(`Export failed: ${msg}`, "error");
  }
}

export function openExportSettingsModal() {
  openModal("modal-export-settings");
}

export function closeExportSettingsModal() {
  closeModal("modal-export-settings");
}

// --- EMERGENCY DRILLS ---
export async function triggerEmergencyDrill() {
  const scenario = "custom";
  // emoji-guard-allow: outbound drill notification payload
  const title = "⚠️ DRILL / TEST ALERT: Facility Emergency Preparedness";
  const message = "Scheduled Multi-Hazard Emergency Readiness Drill";

  const confirmed = await showConfirmDialog({
    title: "Dispatch Emergency Drill",
    message: `This will send '${title}' across all enabled notification channels. Proceed?`,
    confirmLabel: "Dispatch Drill",
    danger: true
  });
  if (!confirmed) {
    return;
  }

  try {
    const data = await apiRequest("/api/admin/drill", {
      method: "POST",
      body: { title, message, scenario }
    });
    showToast("Emergency drill dispatched successfully!", "success");
    console.log("Drill results:", data);
  } catch (err) {
    const msg = formatApiError(err, "Drill dispatch failed");
    showToast(`Drill dispatch failed: ${msg}`, "error");
  }
}

// --- AUTH ACCESS POLICY ---
export async function loadAuthPolicyConfig({ reuseExisting = false } = {}) {
  try {
    let cfg;
    if (reuseExisting && state.systemConfig) {
      cfg = state.systemConfig;
    } else {
      cfg = await apiRequest("/api/config");
      if (!cfg) return;
    }
    const policyEl = document.getElementById("cfg-auth-policy");
    const domainsEl = document.getElementById("cfg-auth-domains");
    if (policyEl) policyEl.value = cfg.auth?.policy || "invite_only";
    if (domainsEl) domainsEl.value = cfg.auth?.allowedDomains || "";
    toggleDomainFieldVisibility();
  } catch (err) {
    console.warn("Failed to load auth policy config:", err);
  }
}

export async function saveAuthPolicyFromDirectory() {
  const policy = document.getElementById("cfg-auth-policy")?.value || "invite_only";
  const allowedDomains = document.getElementById("cfg-auth-domains")?.value?.trim() || "";
  try {
    await apiRequest("/api/config", {
      method: "POST",
      body: { auth: { policy, allowedDomains } }
    });
    showToast("Access Gate policy updated successfully!", "success");
  } catch (err) {
    showToast(`Error saving policy: ${formatApiError(err, "Failed to update access policy.")}`, "error");
  }
}

export function toggleDomainFieldVisibility() {
  const policy = document.getElementById("cfg-auth-policy")?.value;
  const wrapper = document.getElementById("cfg-auth-domains-wrapper");
  if (wrapper) {
    wrapper.style.display = policy === "domain_whitelist" ? "block" : "none";
  }
}
