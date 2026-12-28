// web/src/core/diagnostics.js
// Client diagnostics logging terminal, error telemetry, and error listeners.

import { APP_VERSION, MAX_DIAGNOSTIC_LOGS } from "../constants.js";
import { escapeHtml, showToast } from "./utils.js";
import { openModal, closeModal } from "./modal.js";

export const DIAGNOSTIC_LOGS = [];
let diagErrorCount = 0;
let currentDiagFilter = "all";

/**
 * Record a diagnostic log entry and output to the diagnostics terminal.
 */
export function logDiagnostic(level, category, message, details = null) {
  const now = new Date();
  const timeStr = now.toTimeString().split(" ")[0];
  const entry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    time: timeStr,
    timestamp: now.toISOString(),
    level: String(level).toLowerCase(),
    category: String(category).toUpperCase(),
    message: String(message),
    details: details ? (typeof details === "object" ? JSON.stringify(details) : String(details)) : null
  };

  DIAGNOSTIC_LOGS.push(entry);
  if (DIAGNOSTIC_LOGS.length > MAX_DIAGNOSTIC_LOGS) {
    DIAGNOSTIC_LOGS.shift();
  }

  if (entry.level === "error") {
    diagErrorCount++;
    if (typeof document !== "undefined") {
      const counterBadge = document.getElementById("diag-error-counter");
      if (counterBadge) {
        counterBadge.style.display = "inline-block";
        counterBadge.textContent = String(diagErrorCount);
      }
    }
  }

  updateDiagnosticCounts();
  appendDiagnosticTerminalRow(entry);
}

export function updateDiagnosticCounts() {
  if (typeof document === "undefined") return;
  const total = DIAGNOSTIC_LOGS.length;
  const errors = DIAGNOSTIC_LOGS.filter((l) => l.level === "error").length;
  const apis = DIAGNOSTIC_LOGS.filter((l) => l.level === "api").length;
  const infos = DIAGNOSTIC_LOGS.filter((l) => l.level === "info").length;

  const elAll = document.getElementById("diag-count-all");
  const elErr = document.getElementById("diag-count-error");
  const elApi = document.getElementById("diag-count-api");
  const elInfo = document.getElementById("diag-count-info");
  if (elAll) elAll.textContent = String(total);
  if (elErr) elErr.textContent = String(errors);
  if (elApi) elApi.textContent = String(apis);
  if (elInfo) elInfo.textContent = String(infos);
}

export function appendDiagnosticTerminalRow(entry) {
  if (typeof document === "undefined") return;
  const terminal = document.getElementById("diagnostics-log-terminal");
  if (!terminal) return;

  if (currentDiagFilter !== "all" && entry.level !== currentDiagFilter) {
    return;
  }

  const row = document.createElement("div");
  row.className = "diag-row";
  row.innerHTML = `
    <span class="diag-time">[${entry.time}]</span>
    <span class="diag-badge diag-badge-${escapeHtml(entry.level)}">${escapeHtml(entry.category)}</span>
    <span class="diag-msg diag-msg-${escapeHtml(entry.level)}">${escapeHtml(entry.message)}${entry.details ? ` <small style="opacity: 0.75;">(${escapeHtml(entry.details)})</small>` : ""}</span>
  `;
  terminal.appendChild(row);
  terminal.scrollTop = terminal.scrollHeight;
}

export function renderAllDiagnosticLogs() {
  const terminal = document.getElementById("diagnostics-log-terminal");
  if (!terminal) return;
  terminal.innerHTML = "";
  updateDiagnosticCounts();

  const filtered =
    currentDiagFilter === "all" ? DIAGNOSTIC_LOGS : DIAGNOSTIC_LOGS.filter((l) => l.level === currentDiagFilter);

  if (filtered.length === 0) {
    terminal.innerHTML = `<div style="color: var(--text-dim); text-align: center; padding: 20px;">No logs recorded in this category.</div>`;
    return;
  }

  filtered.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "diag-row";
    row.innerHTML = `
      <span class="diag-time">[${entry.time}]</span>
      <span class="diag-badge diag-badge-${escapeHtml(entry.level)}">${escapeHtml(entry.category)}</span>
      <span class="diag-msg diag-msg-${escapeHtml(entry.level)}">${escapeHtml(entry.message)}${entry.details ? ` <small style="opacity: 0.75;">(${escapeHtml(entry.details)})</small>` : ""}</span>
    `;
    terminal.appendChild(row);
  });
  terminal.scrollTop = terminal.scrollHeight;
}

export function openDiagnosticsModal() {
  const modal = document.getElementById("modal-diagnostics");
  if (!modal) return;
  openModal(modal);
  if (typeof window !== "undefined" && typeof window.renderDiagnosticsTelemetry === "function") {
    window.renderDiagnosticsTelemetry();
  }
  if (typeof window !== "undefined" && typeof window.fetchTelemetryStats === "function") {
    window.fetchTelemetryStats();
  }
  renderAllDiagnosticLogs();
}

export function closeDiagnosticsModal() {
  closeModal("modal-diagnostics");
}

export function filterDiagLogs(filter, btn) {
  currentDiagFilter = filter;
  document.querySelectorAll("#modal-diagnostics .scope-filter-pill").forEach((b) => {
    b.classList.remove("active");
  });
  if (btn) btn.classList.add("active");
  renderAllDiagnosticLogs();
}

export async function copyDiagnosticsLogs() {
  if (DIAGNOSTIC_LOGS.length === 0) {
    showToast("No diagnostic logs to copy.", "info");
    return;
  }
  const lines = DIAGNOSTIC_LOGS.map(
    (l) =>
      `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.category}] ${l.message}${l.details ? ` (${l.details})` : ""}`
  );
  const text =
    `FarWarn Mission Control Diagnostics Log (v${APP_VERSION})\n` +
    `Generated: ${new Date().toISOString()}\n\n` +
    lines.join("\n");
  try {
    await navigator.clipboard.writeText(text);
    showToast("📋 Diagnostic logs copied to clipboard!", "success");
  } catch (err) {
    showToast(`Could not copy to clipboard: ${err.message}`, "error");
  }
}

export function clearDiagnosticsLogs() {
  DIAGNOSTIC_LOGS.length = 0;
  diagErrorCount = 0;
  const counterBadge = document.getElementById("diag-error-counter");
  if (counterBadge) counterBadge.style.display = "none";
  renderAllDiagnosticLogs();
  showToast("Diagnostics logs cleared.", "info");
}

/**
 * Attach global browser error traps to catch uncaught JS errors and unhandled promise rejections.
 */
export function initDiagnosticsListeners() {
  window.addEventListener("error", (evt) => {
    logDiagnostic(
      "error",
      "SYS",
      `Uncaught: ${evt.message} (${evt.filename ? evt.filename.split("/").pop() : ""}:${evt.lineno || 0})`
    );
  });
  window.addEventListener("unhandledrejection", (evt) => {
    const reason = evt.reason?.message || String(evt.reason);
    logDiagnostic("error", "SYS", `Unhandled Rejection: ${reason}`);
  });
}

export const initDiagnostics = initDiagnosticsListeners;
