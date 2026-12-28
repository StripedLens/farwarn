// web/src/core/formValidation.js
// Shared dependency-free form validation helper for WCAG 2.2 SC 3.3.1 (Error Identification)
// and SC 3.3.3 (Error Suggestion) with ARIA21 aria-invalid, aria-describedby token merging,
// persistent inline messages, error summaries, and focus management.

import { escapeHtml } from "./utils.js";

let nextErrorIdCounter = 1;
const fieldStateMap = new WeakMap();
const autoClearBoundInputs = new WeakSet();

/**
 * Merge a token into a space-separated aria-describedby attribute value without
 * duplicating or overwriting existing helper IDs.
 */
export function mergeDescribedBy(existing, idToAdd) {
  const token = String(idToAdd || "").trim();
  const tokens = String(existing || "")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (token && !tokens.includes(token)) {
    tokens.push(token);
  }
  return tokens.join(" ");
}

/**
 * Remove a single token from a space-separated aria-describedby attribute value,
 * preserving all unrelated helper IDs.
 */
export function removeDescribedBy(existing, idToRemove) {
  const token = String(idToRemove || "").trim();
  const tokens = String(existing || "")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => Boolean(t) && t !== token);
  return tokens.join(" ");
}

function getManagedErrorId(input, explicitId = "") {
  if (explicitId) return String(explicitId).trim();
  const existingState = fieldStateMap.get(input);
  if (existingState?.errorId) return existingState.errorId;
  const baseId = input?.id ? String(input.id).trim() : `field-${nextErrorIdCounter++}`;
  return `${baseId}-error`;
}

function findOrCreateInlineErrorNode(input, errorId, options = {}) {
  if (options.errorEl) return options.errorEl;
  if (typeof document === "undefined") return null;

  if (typeof document.getElementById === "function") {
    const existingById = document.getElementById(errorId);
    if (existingById) return existingById;
  }

  if (typeof document.createElement !== "function") return null;

  const node = document.createElement(options.tagName || "div");
  node.id = errorId;
  node.className = options.errorClass ? `field-error-text ${options.errorClass}` : "field-error-text";
  if (typeof node.setAttribute === "function") {
    node.setAttribute("data-validation-managed", "true");
    if (options.role) {
      node.setAttribute("role", options.role);
    }
  }

  const anchor = options.insertAfter || input;
  const container = options.container || anchor?.parentElement || null;

  if (anchor && typeof anchor.insertAdjacentElement === "function" && anchor.parentElement) {
    anchor.insertAdjacentElement("afterend", node);
  } else if (container && typeof container.appendChild === "function") {
    container.appendChild(node);
  }

  return node;
}

function bindAutoClear(input) {
  if (!input || autoClearBoundInputs.has(input) || typeof input.addEventListener !== "function") return;
  autoClearBoundInputs.add(input);

  const handleEdit = () => {
    const meta = fieldStateMap.get(input);
    if (!meta || !meta.active) return;
    const onClear = meta.onClear;
    clearFieldError(input);
    if (typeof onClear === "function") {
      onClear(input);
    }
  };

  input.addEventListener("input", handleEdit);
  input.addEventListener("change", handleEdit);
}

/**
 * Mark an input invalid with aria-invalid="true", display a persistent inline error
 * message, merge the error element ID into aria-describedby (preserving existing helper IDs),
 * bind clear-on-edit behavior, and optionally focus the input.
 */
export function setFieldError(input, message, options = {}) {
  if (!input) return null;
  const text = String(message || "").trim();
  if (!text) {
    clearFieldError(input);
    return null;
  }

  const isExternal = Boolean(options.errorEl);
  const errorId = isExternal
    ? options.errorEl.id || getManagedErrorId(input, options.errorId)
    : getManagedErrorId(input, options.errorId);

  if (isExternal && !options.errorEl.id) {
    options.errorEl.id = errorId;
  }

  const errorNode = findOrCreateInlineErrorNode(input, errorId, options);
  if (errorNode && !options.preserveContent) {
    errorNode.textContent = text;
    if (errorNode.style) {
      errorNode.style.display = options.display || "block";
    }
  }

  input.setAttribute?.("aria-invalid", "true");
  input.classList?.add?.("field-invalid");
  if (options.invalidClass) {
    input.classList?.add?.(options.invalidClass);
  }

  if (errorId) {
    const currentDescribedBy = typeof input.getAttribute === "function" ? input.getAttribute("aria-describedby") : "";
    const merged = mergeDescribedBy(currentDescribedBy, errorId);
    if (merged) {
      input.setAttribute?.("aria-describedby", merged);
    }
  }

  fieldStateMap.set(input, {
    active: true,
    errorId,
    errorNode,
    isExternal,
    invalidClass: options.invalidClass || "",
    hideExternal: options.hideExternal !== false,
    onClear: typeof options.onClear === "function" ? options.onClear : null
  });

  if (options.autoClear !== false) {
    bindAutoClear(input);
  }

  if (options.focus) {
    input.focus?.();
  }

  return errorNode;
}

/**
 * Clear invalid state, remove only the validation error ID from aria-describedby
 * (preserving any pre-existing helper IDs), and hide/remove the inline error message.
 */
export function clearFieldError(input, options = {}) {
  if (!input) return;
  const meta = fieldStateMap.get(input);
  const errorId = options.errorId || meta?.errorId || (input.id ? `${input.id}-error` : "");
  const invalidClass = options.invalidClass || meta?.invalidClass || "";

  input.removeAttribute?.("aria-invalid");
  input.classList?.remove?.("field-invalid");
  if (invalidClass) {
    input.classList?.remove?.(invalidClass);
  }

  if (errorId && typeof input.getAttribute === "function") {
    const currentDescribedBy = input.getAttribute("aria-describedby");
    if (currentDescribedBy) {
      const remaining = removeDescribedBy(currentDescribedBy, errorId);
      if (remaining) {
        input.setAttribute?.("aria-describedby", remaining);
      } else {
        input.removeAttribute?.("aria-describedby");
      }
    }
  }

  let errorNode = meta?.errorNode || null;
  if (!errorNode && errorId && typeof document !== "undefined" && typeof document.getElementById === "function") {
    const candidate = document.getElementById(errorId);
    if (candidate?.getAttribute?.("data-validation-managed") === "true") {
      errorNode = candidate;
    }
  }

  if (errorNode) {
    const isExternal = meta ? meta.isExternal : errorNode.getAttribute?.("data-validation-managed") !== "true";
    if (isExternal) {
      const shouldHideExternal = options.hideExternal ?? meta?.hideExternal ?? true;
      if (shouldHideExternal) {
        errorNode.textContent = "";
        if (errorNode.style) errorNode.style.display = "none";
      }
    } else if (typeof errorNode.remove === "function") {
      errorNode.remove();
    } else {
      errorNode.textContent = "";
      if (errorNode.style) errorNode.style.display = "none";
    }
  }

  if (meta) {
    meta.active = false;
  }
}

/**
 * Clear all field validation errors and any rendered error summaries inside a form or modal container.
 */
export function clearFormErrors(container) {
  if (!container) return;

  if (typeof container.querySelectorAll === "function") {
    const invalidInputs = container.querySelectorAll('[aria-invalid="true"], .field-invalid, .grid-edit-invalid');
    for (const input of invalidInputs) {
      clearFieldError(input);
    }

    const managedNodes = container.querySelectorAll('[data-validation-managed="true"]');
    for (const node of managedNodes) {
      if (typeof node.remove === "function") {
        node.remove();
      } else {
        node.textContent = "";
        if (node.style) node.style.display = "none";
      }
    }

    const summaries = container.querySelectorAll(".form-error-summary");
    for (const summary of summaries) {
      if (summary.getAttribute?.("data-validation-summary") === "true" && typeof summary.remove === "function") {
        summary.remove();
      } else {
        summary.innerHTML = "";
        if (summary.style) summary.style.display = "none";
      }
    }
  }
}

/**
 * Render a persistent role="alert" error summary listing all validation errors with
 * focusable buttons linking directly to each failing control. Passing an empty array clears it.
 */
export function renderErrorSummary(container, errors = [], options = {}) {
  if (!container) return null;

  const normalized = (Array.isArray(errors) ? errors : []).filter((err) => err && String(err.message || "").trim());

  if (normalized.length === 0) {
    container.innerHTML = "";
    if (container.style) container.style.display = "none";
    return null;
  }

  if (typeof document === "undefined" || typeof document.createElement !== "function") {
    return null;
  }

  const title = options.title || "Please fix the following errors:";
  const summary = document.createElement("div");
  summary.className = "form-error-summary";
  summary.setAttribute?.("role", "alert");
  summary.setAttribute?.("data-validation-summary", "true");

  const heading = document.createElement("div");
  heading.className = "form-error-summary-title";
  heading.textContent = title;
  summary.appendChild?.(heading);

  const list = document.createElement("ul");
  list.className = "form-error-summary-list";

  for (const err of normalized) {
    const li = document.createElement("li");
    const targetInput =
      err.input ||
      (err.inputId && typeof document.getElementById === "function" ? document.getElementById(err.inputId) : null);

    if (targetInput && typeof document.createElement === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "form-error-summary-link";
      btn.textContent = String(err.message);
      btn.addEventListener?.("click", (evt) => {
        evt?.preventDefault?.();
        const liveTarget =
          err.inputId && typeof document.getElementById === "function"
            ? document.getElementById(err.inputId) || targetInput
            : targetInput;
        liveTarget?.focus?.();
        liveTarget?.scrollIntoView?.({ block: "nearest" });
      });
      li.appendChild?.(btn);
    } else {
      li.textContent = String(err.message);
    }
    list.appendChild?.(li);
  }

  summary.appendChild?.(list);
  container.innerHTML = "";
  if (container.style) container.style.display = "block";
  container.appendChild?.(summary);
  return summary;
}

/**
 * Helper for template-string rendered inputs (e.g., settings_feeds.js, settings_dispatchers.js)
 * that need ARIA attributes to persist across full-DOM innerHTML re-renders.
 */
export function getFieldErrorAttrs(inputId, message, existingDescribedBy = "") {
  const errorText = String(message || "").trim();
  const errorId = inputId ? `${inputId}-error` : "";
  if (!errorText || !errorId) {
    const trimmed = String(existingDescribedBy || "").trim();
    return trimmed ? `aria-describedby="${escapeHtml(trimmed)}"` : "";
  }
  const describedBy = mergeDescribedBy(existingDescribedBy, errorId);
  return `aria-invalid="true" aria-describedby="${escapeHtml(describedBy)}"`;
}

/**
 * Helper for template-string rendered inline field error nodes.
 */
export function renderFieldErrorHtml(inputId, message) {
  const errorText = String(message || "").trim();
  if (!errorText || !inputId) return "";
  return `<div id="${escapeHtml(`${inputId}-error`)}" class="field-error-text" data-validation-managed="true">${escapeHtml(errorText)}</div>`;
}
