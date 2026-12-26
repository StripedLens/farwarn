// web/src/core/dialogs.js
// Shared Promise-based accessible modal dialogs (confirm, prompt, read-only copy).

import { showToast } from "./utils.js";
import { openModal, closeModal } from "./modal.js";

let activeDialogCleanup = null;

function openSharedDialog(config) {
  if (typeof document === "undefined") {
    return Promise.resolve(config.mode === "confirm" ? false : config.mode === "prompt" ? null : undefined);
  }

  const overlay = document.getElementById("modal-shared-dialog");
  const titleEl = document.getElementById("shared-dialog-title");
  const messageEl = document.getElementById("shared-dialog-message");
  const formEl = document.getElementById("shared-dialog-form");
  const inputWrap = document.getElementById("shared-dialog-input-wrap");
  const inputEl = document.getElementById("shared-dialog-input");
  const textareaWrap = document.getElementById("shared-dialog-textarea-wrap");
  const textareaEl = document.getElementById("shared-dialog-textarea");
  const errorEl = document.getElementById("shared-dialog-error");
  const cancelBtn = document.getElementById("shared-dialog-cancel-btn");
  const confirmBtn = document.getElementById("shared-dialog-confirm-btn");
  const closeBtn = document.getElementById("shared-dialog-close-btn");

  if (!overlay || !titleEl || !messageEl || !formEl || !cancelBtn || !confirmBtn) {
    return Promise.resolve(config.mode === "confirm" ? false : config.mode === "prompt" ? null : undefined);
  }

  // Safely dismiss any currently active dialog before opening a new one
  if (typeof activeDialogCleanup === "function") {
    activeDialogCleanup(true);
  }

  return new Promise((resolve) => {
    let settled = false;

    const finish = (value, { fromModalClose = false } = {}) => {
      if (settled) return;
      settled = true;
      formEl.removeEventListener("submit", onSubmit);
      cancelBtn.removeEventListener("click", onCancel);
      if (closeBtn) closeBtn.removeEventListener("click", onCancel);
      if (inputEl) inputEl.removeEventListener("input", onInputChange);
      activeDialogCleanup = null;
      if (!fromModalClose) {
        closeModal(overlay, { invokeOnClose: false });
      }
      resolve(value);
    };

    const dismissValue = config.mode === "confirm" ? false : config.mode === "prompt" ? null : undefined;

    activeDialogCleanup = () => finish(dismissValue);

    const clearError = () => {
      if (errorEl) {
        errorEl.textContent = "";
        errorEl.style.display = "none";
      }
    };

    const showError = (msg) => {
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.style.display = "block";
      }
    };

    // Populate modal content
    titleEl.textContent =
      config.title ||
      (config.mode === "prompt" ? "Enter Value" : config.mode === "copy" ? "Copy Text" : "Confirm Action");
    messageEl.textContent = config.message || "";
    messageEl.style.display = config.message ? "block" : "none";
    clearError();

    // Reset mode-specific fields
    if (inputWrap && inputEl) {
      if (config.mode === "prompt") {
        inputWrap.style.display = "block";
        inputEl.value = config.defaultValue ?? "";
        inputEl.placeholder = config.placeholder || "";
      } else {
        inputWrap.style.display = "none";
        inputEl.value = "";
      }
    }

    if (textareaWrap && textareaEl) {
      if (config.mode === "copy") {
        textareaWrap.style.display = "block";
        textareaEl.value = config.text ?? "";
      } else {
        textareaWrap.style.display = "none";
        textareaEl.value = "";
      }
    }

    // Configure buttons
    cancelBtn.textContent = config.cancelLabel || (config.mode === "copy" ? "Close" : "Cancel");
    cancelBtn.style.display = "inline-flex";

    confirmBtn.classList.remove("btn-primary", "btn-danger");
    if (config.mode === "copy") {
      confirmBtn.classList.add("btn-primary");
      confirmBtn.textContent = config.confirmLabel || "Select & Copy";
    } else {
      confirmBtn.classList.add(config.danger ? "btn-danger" : "btn-primary");
      confirmBtn.textContent = config.confirmLabel || (config.mode === "prompt" ? "Save" : "Confirm");
    }

    const onCancel = () => finish(dismissValue);

    const onInputChange = () => {
      clearError();
    };

    const onSubmit = async (e) => {
      e.preventDefault();
      if (config.mode === "confirm") {
        finish(true);
        return;
      }
      if (config.mode === "prompt") {
        const rawVal = inputEl ? inputEl.value : "";
        if (typeof config.validate === "function") {
          const errMsg = config.validate(rawVal);
          if (errMsg) {
            showError(errMsg);
            if (inputEl) inputEl.focus();
            return;
          }
        }
        finish(rawVal);
        return;
      }
      if (config.mode === "copy") {
        if (textareaEl) {
          textareaEl.focus();
          textareaEl.select();
          try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
              await navigator.clipboard.writeText(textareaEl.value);
              showToast("Copied to clipboard!", "success");
              finish(undefined);
              return;
            }
          } catch (_) {}
          try {
            const copied = document.execCommand("copy");
            if (copied) {
              showToast("Copied to clipboard!", "success");
              finish(undefined);
              return;
            }
          } catch (_) {}
          showError("Press Ctrl+C (or Cmd+C) to copy the selected text.");
        }
      }
    };

    formEl.addEventListener("submit", onSubmit);
    cancelBtn.addEventListener("click", onCancel);
    if (closeBtn) closeBtn.addEventListener("click", onCancel);
    if (inputEl) inputEl.addEventListener("input", onInputChange);

    const initialFocus =
      config.mode === "prompt" && inputEl ? inputEl : config.mode === "copy" && textareaEl ? textareaEl : cancelBtn;

    openModal(overlay, {
      closeOnEscape: true,
      closeOnBackdrop: true,
      alwaysOnTop: true,
      initialFocus,
      onClose: () => finish(dismissValue, { fromModalClose: true })
    });

    // Select prefilled text for prompt/copy dialogs
    if (config.mode === "prompt" && inputEl && typeof inputEl.select === "function") {
      inputEl.select();
    } else if (config.mode === "copy" && textareaEl && typeof textareaEl.select === "function") {
      textareaEl.select();
    }
  });
}

/**
 * Show an accessible dark confirmation dialog.
 * Resolves to `true` when confirmed, `false` when canceled or dismissed.
 */
export function showConfirmDialog(options = {}) {
  const opts = typeof options === "string" ? { message: options } : options;
  return openSharedDialog({
    mode: "confirm",
    title: opts.title || "Confirm Action",
    message: opts.message || "",
    confirmLabel: opts.confirmLabel || "Confirm",
    cancelLabel: opts.cancelLabel || "Cancel",
    danger: Boolean(opts.danger)
  });
}

/**
 * Show an accessible dark input prompt dialog with optional inline validation.
 * Resolves to the entered string on submit, or `null` when canceled or dismissed.
 */
export function showPromptDialog(options = {}) {
  const opts = typeof options === "string" ? { message: options } : options;
  return openSharedDialog({
    mode: "prompt",
    title: opts.title || "Enter Value",
    message: opts.message || "",
    defaultValue: opts.defaultValue ?? "",
    placeholder: opts.placeholder || "",
    confirmLabel: opts.confirmLabel || "Save",
    cancelLabel: opts.cancelLabel || "Cancel",
    validate: opts.validate || null
  });
}

/**
 * Show a read-only selectable text modal as an accessible clipboard fallback.
 */
export function showCopyTextDialog(options = {}) {
  const opts = typeof options === "string" ? { text: options } : options;
  return openSharedDialog({
    mode: "copy",
    title: opts.title || "Copy Text",
    message: opts.message || "Clipboard access was blocked by the browser. Select and copy the text below:",
    text: opts.text ?? "",
    confirmLabel: opts.confirmLabel || "Copy Text",
    cancelLabel: opts.cancelLabel || "Close"
  });
}
