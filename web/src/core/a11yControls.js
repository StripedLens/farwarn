// web/src/core/a11yControls.js
// Shared accessible UI control builders for toggle switches and icon-only buttons.

import { escapeHtml } from "./utils.js";

function requireAccessibleLabel(label, controlName) {
  if (typeof label !== "string" || label.trim().length === 0) {
    throw new Error(`${controlName} requires a non-empty accessible label`);
  }
  return label.trim();
}

function serializeAttributes(attrs) {
  if (!attrs || typeof attrs !== "object") return "";
  const parts = [];
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (value === true) {
      parts.push(key);
    } else {
      parts.push(`${key}="${escapeHtml(value)}"`);
    }
  }
  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}

/**
 * Renders an accessible `.switch-toggle` checkbox with a required programmatic `aria-label`
 * and `aria-hidden="true"` on the decorative slider track.
 *
 * @param {object} options
 * @param {string} options.label - Required non-empty accessible name for the checkbox.
 * @param {string} [options.id] - Optional DOM id for the `<input type="checkbox">`.
 * @param {boolean} [options.checked=false] - Whether the toggle is initially checked.
 * @param {boolean} [options.disabled=false] - Whether the toggle is disabled.
 * @param {string} [options.title] - Optional tooltip text on the wrapping `<label>`.
 * @param {boolean} [options.stopPropagation=false] - Adds `data-stop-propagation="true"` on the `<label>`.
 * @param {string} [options.className] - Optional additional class names on `<label>`.
 * @param {string} [options.inputClassName] - Optional class names on `<input>`.
 * @param {Record<string, string|number|boolean|null|undefined>} [options.attrs] - Extra attributes on `<input>`.
 * @param {Record<string, string|number|boolean|null|undefined>} [options.labelAttrs] - Extra attributes on `<label>`.
 * @returns {string}
 */
export function renderSwitchToggle(options = {}) {
  const label = requireAccessibleLabel(options.label, "renderSwitchToggle");
  const labelClass = options.className ? `switch-toggle ${options.className}` : "switch-toggle";

  const labelAttrMap = {
    class: labelClass,
    ...(options.stopPropagation ? { "data-stop-propagation": "true" } : {}),
    ...(options.title ? { title: options.title } : {}),
    ...(options.labelAttrs || {})
  };

  const inputAttrMap = {
    type: "checkbox",
    ...(options.id ? { id: options.id } : {}),
    ...(options.inputClassName ? { class: options.inputClassName } : {}),
    "aria-label": label,
    ...(options.checked ? { checked: true } : {}),
    ...(options.disabled ? { disabled: true } : {}),
    ...(options.attrs || {})
  };

  return `<label${serializeAttributes(labelAttrMap)}><input${serializeAttributes(inputAttrMap)}><span class="switch-slider" aria-hidden="true"></span></label>`;
}

/**
 * Renders an accessible icon-only `<button>` with a required `aria-label`, optional `title` tooltip,
 * and `aria-hidden="true"` on the decorative glyph/icon container.
 *
 * @param {object} options
 * @param {string} options.label - Required non-empty accessible name for the button.
 * @param {string} [options.icon] - Plain-text or emoji glyph (HTML-escaped and wrapped in `<span aria-hidden="true">`).
 * @param {string} [options.iconHtml] - Trusted raw SVG/HTML icon markup (wrapped in `<span aria-hidden="true">`).
 * @param {string} [options.iconClassName] - Optional class name for the decorative icon `<span>`.
 * @param {string} [options.iconStyle] - Optional inline style for the decorative icon `<span>`.
 * @param {string} [options.id] - Optional DOM id for the `<button>`.
 * @param {string} [options.type="button"] - Button type attribute.
 * @param {string} [options.className] - Optional class names on `<button>`.
 * @param {string} [options.style] - Optional inline style on `<button>`.
 * @param {string|null} [options.title] - Optional tooltip text; defaults to `label` unless explicitly set to `null`.
 * @param {boolean} [options.disabled=false] - Whether the button is disabled.
 * @param {boolean} [options.stopPropagation=false] - Adds `data-stop-propagation="true"` on `<button>`.
 * @param {Record<string, string|number|boolean|null|undefined>} [options.attrs] - Extra attributes on `<button>`.
 * @returns {string}
 */
export function renderIconButton(options = {}) {
  const label = requireAccessibleLabel(options.label, "renderIconButton");
  const hasIconText = typeof options.icon === "string" && options.icon.length > 0;
  const hasIconHtml = typeof options.iconHtml === "string" && options.iconHtml.length > 0;
  if (!hasIconText && !hasIconHtml) {
    throw new Error("renderIconButton requires a non-empty icon or iconHtml");
  }

  const resolvedTitle = options.title === null ? undefined : (options.title ?? label);

  const buttonAttrMap = {
    type: options.type || "button",
    ...(options.id ? { id: options.id } : {}),
    ...(options.className ? { class: options.className } : {}),
    ...(options.style ? { style: options.style } : {}),
    ...(options.stopPropagation ? { "data-stop-propagation": "true" } : {}),
    ...(resolvedTitle ? { title: resolvedTitle } : {}),
    "aria-label": label,
    ...(options.disabled ? { disabled: true } : {}),
    ...(options.attrs || {})
  };

  const iconAttrMap = {
    ...(options.iconClassName ? { class: options.iconClassName } : {}),
    ...(options.iconStyle ? { style: options.iconStyle } : {}),
    "aria-hidden": "true"
  };

  const innerContent = hasIconHtml ? options.iconHtml : escapeHtml(options.icon);
  const glyphHtml = `<span${serializeAttributes(iconAttrMap)}>${innerContent}</span>`;

  return `<button${serializeAttributes(buttonAttrMap)}>${glyphHtml}</button>`;
}
