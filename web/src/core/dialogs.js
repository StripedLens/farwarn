// web/src/core/dialogs.js
// Shared Promise-based accessible modal dialogs (confirm, prompt, read-only copy).

import { showToast } from "./utils.js";
import { openModal, closeModal, updateModalOptions } from "./modal.js";

let activeDialogCleanup = null;

function openSharedDialog(config) {
  const defaultDismiss =
    config.mode === "confirm"
      ? false
      : config.mode === "prompt"
        ? null
        : config.mode === "unsaved"
          ? "stay"
          : undefined;

  if (typeof document === "undefined") {
    return Promise.resolve(defaultDismiss);
  }

  const overlay = document.getElementById("modal-shared-dialog");
  const titleEl = document.getElementById("shared-dialog-title");
  const iconEl = document.getElementById("shared-dialog-icon");
  const messageEl = document.getElementById("shared-dialog-message");
  const formEl = document.getElementById("shared-dialog-form");
  const inputWrap = document.getElementById("shared-dialog-input-wrap");
  const inputEl = document.getElementById("shared-dialog-input");
  const textareaWrap = document.getElementById("shared-dialog-textarea-wrap");
  const textareaEl = document.getElementById("shared-dialog-textarea");
  const errorEl = document.getElementById("shared-dialog-error");
  const actionsEl = document.getElementById("shared-dialog-actions");
  const cancelBtn = document.getElementById("shared-dialog-cancel-btn");
  const secondaryBtn = document.getElementById("shared-dialog-secondary-btn");
  const confirmBtn = document.getElementById("shared-dialog-confirm-btn");
  const closeBtn = document.getElementById("shared-dialog-close-btn");

  if (!overlay || !titleEl || !messageEl || !formEl || !cancelBtn || !confirmBtn) {
    return Promise.resolve(defaultDismiss);
  }

  // Safely dismiss any currently active dialog before opening a new one
  if (typeof activeDialogCleanup === "function") {
    activeDialogCleanup(true);
  }

  return new Promise((resolve) => {
    let settled = false;
    let busy = false;

    const setBusy = (isBusy) => {
      busy = isBusy;
      cancelBtn.disabled = isBusy;
      confirmBtn.disabled = isBusy;
      if (secondaryBtn) secondaryBtn.disabled = isBusy;
      if (closeBtn) closeBtn.disabled = isBusy;
      updateModalOptions(overlay, {
        closeOnEscape: !isBusy,
        closeOnBackdrop: !isBusy
      });
    };

    const finish = (value, { fromModalClose = false, restoreFocus = true } = {}) => {
      if (settled) return;
      settled = true;
      formEl.removeEventListener("submit", onSubmit);
      cancelBtn.removeEventListener("click", onCancel);
      if (secondaryBtn) secondaryBtn.removeEventListener("click", onSecondary);
      if (closeBtn) closeBtn.removeEventListener("click", onCancel);
      if (inputEl) inputEl.removeEventListener("input", onInputChange);
      cancelBtn.disabled = false;
      confirmBtn.disabled = false;
      if (secondaryBtn) secondaryBtn.disabled = false;
      if (closeBtn) closeBtn.disabled = false;
      activeDialogCleanup = null;
      if (!fromModalClose) {
        closeModal(overlay, { invokeOnClose: false, restoreFocus });
      }
      resolve(value);
    };

    const dismissValue = defaultDismiss;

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
      (config.mode === "prompt"
        ? "Enter Value"
        : config.mode === "copy"
          ? "Copy Text"
          : config.mode === "unsaved"
            ? "Unsaved Settings Changes"
            : "Confirm Action");
    messageEl.textContent = config.message || "";
    messageEl.style.display = config.message ? "block" : "none";
    clearError();

    if (iconEl) {
      iconEl.style.display = config.icon === "warning" ? "inline-flex" : "none";
    }

    // Reset mode-specific fields
    if (inputWrap && inputEl) {
      if (config.mode === "prompt") {
        inputWrap.style.display = "block";
        inputEl.value = config.defaultValue ?? "";
        inputEl.placeholder = config.placeholder || "";
        const customInputLabel = typeof config.inputLabel === "string" ? config.inputLabel.trim() : "";
        if (customInputLabel) {
          inputEl.setAttribute?.("aria-label", customInputLabel);
          inputEl.removeAttribute?.("aria-labelledby");
        } else {
          inputEl.removeAttribute?.("aria-label");
          inputEl.setAttribute?.("aria-labelledby", "shared-dialog-title");
        }
      } else {
        inputWrap.style.display = "none";
        inputEl.value = "";
        inputEl.removeAttribute?.("aria-label");
        inputEl.setAttribute?.("aria-labelledby", "shared-dialog-title");
      }
    }

    if (textareaWrap && textareaEl) {
      if (config.mode === "copy") {
        textareaWrap.style.display = "block";
        textareaEl.value = config.text ?? "";
        const customTextareaLabel =
          typeof config.textareaLabel === "string"
            ? config.textareaLabel.trim()
            : typeof config.inputLabel === "string"
              ? config.inputLabel.trim()
              : "";
        if (customTextareaLabel) {
          textareaEl.setAttribute?.("aria-label", customTextareaLabel);
          textareaEl.removeAttribute?.("aria-labelledby");
        } else {
          textareaEl.removeAttribute?.("aria-label");
          textareaEl.setAttribute?.("aria-labelledby", "shared-dialog-title");
        }
      } else {
        textareaWrap.style.display = "none";
        textareaEl.value = "";
        textareaEl.removeAttribute?.("aria-label");
        textareaEl.setAttribute?.("aria-labelledby", "shared-dialog-title");
      }
    }

    // Configure buttons
    cancelBtn.disabled = false;
    confirmBtn.disabled = false;
    if (closeBtn) closeBtn.disabled = false;
    cancelBtn.textContent = config.cancelLabel || (config.mode === "copy" ? "Close" : "Cancel");
    cancelBtn.style.display = "inline-flex";

    if (secondaryBtn) {
      secondaryBtn.disabled = false;
      if (config.secondaryLabel) {
        secondaryBtn.textContent = config.secondaryLabel;
        secondaryBtn.style.display = "inline-flex";
      } else {
        secondaryBtn.style.display = "none";
      }
    }

    if (actionsEl?.classList) {
      if (config.secondaryLabel) {
        actionsEl.classList.add("is-three-way");
      } else {
        actionsEl.classList.remove("is-three-way");
      }
    }

    confirmBtn.classList.remove("btn-primary", "btn-danger");
    if (config.mode === "copy") {
      confirmBtn.classList.add("btn-primary");
      confirmBtn.textContent = config.confirmLabel || "Select & Copy";
    } else {
      confirmBtn.classList.add(config.danger ? "btn-danger" : "btn-primary");
      confirmBtn.textContent = config.confirmLabel || (config.mode === "prompt" ? "Save" : "Confirm");
    }

    const onCancel = () => {
      if (busy) return;
      finish(dismissValue);
    };

    const onSecondary = () => {
      if (busy) return;
      finish("discard", { restoreFocus: false });
    };

    const onInputChange = () => {
      clearError();
    };

    const onSubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      if (config.mode === "unsaved") {
        if (typeof config.onSave === "function") {
          setBusy(true);
          const originalLabel = confirmBtn.textContent;
          confirmBtn.textContent = config.savingLabel || "Saving…";
          try {
            const ok = await config.onSave();
            if (ok) {
              finish("saved", { restoreFocus: false });
            } else {
              confirmBtn.textContent = originalLabel;
              setBusy(false);
              finish("stay");
            }
          } catch (_) {
            confirmBtn.textContent = originalLabel;
            setBusy(false);
            finish("stay");
          }
          return;
        }
        finish("save", { restoreFocus: false });
        return;
      }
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
    if (secondaryBtn) secondaryBtn.addEventListener("click", onSecondary);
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
    inputLabel: opts.inputLabel || "",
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
    textareaLabel: opts.textareaLabel || opts.inputLabel || "",
    confirmLabel: opts.confirmLabel || "Copy Text",
    cancelLabel: opts.cancelLabel || "Close"
  });
}

/**
 * Show an accessible 3-action confirmation dialog when leaving Settings with unsaved changes.
 * Resolves to `"saved"` (when onSave succeeds), `"save"` (if no onSave provided), `"discard"`, or `"stay"`.
 */
export function showUnsavedSettingsDialog({ dirtySections = [], targetLabel = "another tab", onSave = null } = {}) {
  const sectionText = Array.isArray(dirtySections) && dirtySections.length > 0 ? dirtySections.join(", ") : "Settings";
  return openSharedDialog({
    mode: "unsaved",
    icon: "warning",
    title: "Unsaved Settings Changes",
    message: `You have unsaved edits in ${sectionText}. Save your changes before switching to ${targetLabel}, or discard them to continue.`,
    cancelLabel: "Stay in Settings",
    secondaryLabel: "Discard & Leave",
    confirmLabel: "Save & Leave",
    savingLabel: "Saving…",
    onSave
  });
}
