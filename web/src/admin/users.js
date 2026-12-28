// web/src/admin/users.js
// Admin user directory, invites, and role access approvals.

import { state } from "../core/state.js";
import { escapeHtml, showToast, showConfirmDialog, formatUserStatusLabel, setControlBusy } from "../core/utils.js";
import { apiRequest, formatApiError } from "../core/api.js";
import { renderInlineError } from "../core/errorBanner.js";
import { clearFieldError, setFieldError } from "../core/formValidation.js";

const boundUserContainers = new WeakSet();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseInviteEmails(rawInput) {
  const validSet = new Set();
  const invalidSet = new Set();
  const invalid = [];

  for (const part of String(rawInput || "").split(/[,;\r\n]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const normalized = trimmed.toLowerCase();
    if (EMAIL_PATTERN.test(normalized)) {
      validSet.add(normalized);
    } else if (!invalidSet.has(normalized)) {
      invalidSet.add(normalized);
      invalid.push(trimmed);
    }
  }

  return {
    valid: Array.from(validSet),
    invalid
  };
}

function setInviteFeedback(message, variant = "warning", options = {}) {
  const el = document.getElementById("invite-form-feedback");
  const emailInput = document.getElementById("invite-email-input");
  if (!message) {
    clearFieldError(emailInput, { errorId: "invite-form-feedback", hideExternal: false });
    if (el) {
      el.textContent = "";
      el.className = "invite-form-feedback";
      el.style.display = "none";
    }
    return;
  }
  if (el) {
    el.textContent = message;
    el.className = `invite-form-feedback invite-form-feedback-${variant}`;
    el.style.display = "block";
  }
  if (emailInput && (variant === "warning" || variant === "error")) {
    setFieldError(emailInput, message, {
      errorEl: el,
      errorId: "invite-form-feedback",
      preserveContent: true,
      focus: Boolean(options.focus),
      onClear: () => setInviteFeedback("")
    });
  }
}

export function bindInvitesTableDelegation(tbody) {
  if (!tbody || boundUserContainers.has(tbody) || typeof tbody.addEventListener !== "function") return;
  boundUserContainers.add(tbody);
  tbody.addEventListener("click", (e) => {
    const btn = e.target?.closest?.('[data-action="revoke-invite"]');
    if (!btn || !tbody.contains(btn) || btn.disabled) return;
    revokeInvite(btn.dataset.email, btn);
  });
}

async function handleInlineRoleChange(select) {
  if (!select || select.disabled) return;
  const uid = select.dataset?.uid;
  const prevRole = select.dataset?.currentRole || "user";
  const newRole = select.value === "admin" ? "admin" : "user";
  if (!uid || newRole === prevRole) return;

  const targetLabel = select.dataset?.email || uid;
  const roleDisplay = newRole === "admin" ? "Administrator" : "User";
  const confirmed = await showConfirmDialog({
    title: "Change User Role",
    message: `Change ${targetLabel}'s role to ${roleDisplay}?`,
    confirmLabel: newRole === "admin" ? "Promote to Admin" : "Change to User",
    danger: newRole !== "admin"
  });
  if (!confirmed) {
    select.value = prevRole;
    return;
  }

  await approveUser(uid, newRole, {
    triggerEl: select,
    isRoleChange: true,
    previousRole: prevRole
  });
}

export function bindUsersTableDelegation(tbody) {
  if (!tbody || boundUserContainers.has(tbody) || typeof tbody.addEventListener !== "function") return;
  boundUserContainers.add(tbody);
  tbody.addEventListener("click", (e) => {
    const btn = e.target?.closest?.("button[data-action]");
    if (!btn || !tbody.contains(btn) || btn.disabled) return;
    const action = btn.dataset.action;
    const uid = btn.dataset.uid;
    if (action === "approve-user") {
      if (btn.dataset.reactivate === "true") {
        const row = btn.closest?.("tr");
        const roleSelect = row?.querySelector?.("select[data-role-for]");
        const chosenRole = roleSelect?.value || btn.dataset.role || "user";
        approveUser(uid, chosenRole, {
          triggerEl: btn,
          busyLabel: "Reactivating...",
          isReactivate: true
        });
      } else {
        approveUser(uid, btn.dataset.role || "user", {
          triggerEl: btn,
          busyLabel: "Approving..."
        });
      }
    } else if (action === "delete-user") {
      deleteUser(uid, btn);
    } else if (action === "disable-user") {
      disableUser(uid, btn);
    }
  });

  tbody.addEventListener("change", (e) => {
    const select = e.target?.closest?.('select[data-action="change-user-role"]');
    if (!select || !tbody.contains(select) || select.disabled) return;
    handleInlineRoleChange(select);
  });
}

export async function loadAdminInvites() {
  const tbody = document.getElementById("invites-table-body");
  bindInvitesTableDelegation(tbody);
  try {
    const invites = await apiRequest("/api/admin/invites");
    if (!tbody) return;

    if (!Array.isArray(invites) || invites.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-dim);">No pre-approved email invites pending.</td></tr>`;
      return;
    }

    tbody.innerHTML = invites
      .map(
        (inv) => `
      <tr>
        <td data-label="Invited Email"><strong>${escapeHtml(inv.email)}</strong></td>
        <td data-label="Pre-Assigned Role"><span class="role-pill role-${escapeHtml(inv.role)}">${escapeHtml(inv.role)}</span></td>
        <td data-label="Invited By"><span style="color: var(--text-dim);">${escapeHtml(inv.invitedBy || "Admin")}</span></td>
        <td data-label="Date Added"><span style="font-size: var(--font-size-xs); color: var(--text-dim);">${new Date(inv.createdAt).toLocaleDateString()}</span></td>
        <td data-label="Action">
          <button type="button" class="btn-danger" style="padding: 2px 8px; font-size: var(--font-size-xs);" data-action="revoke-invite" data-email="${escapeHtml(inv.email)}">Revoke</button>
        </td>
      </tr>
    `
      )
      .join("");
  } catch (err) {
    console.error("Failed to load invites:", err);
    if (tbody) {
      renderInlineError(tbody, {
        title: "Could not load invites",
        error: err,
        variant: "tableRow",
        colspan: 5,
        onRetry: loadAdminInvites
      });
    }
  }
}

export async function createAdminInvite(e) {
  if (e) e.preventDefault();
  const emailInput = document.getElementById("invite-email-input");
  const roleSelect = document.getElementById("invite-role-select");
  const submitBtn =
    e?.submitter || e?.target?.querySelector?.('button[type="submit"]') || document.getElementById("invite-submit-btn");
  const rawInput = emailInput ? emailInput.value : "";
  const role = roleSelect ? roleSelect.value : "user";
  const { valid, invalid: clientInvalid } = parseInviteEmails(rawInput);

  if (valid.length === 0) {
    const msg =
      clientInvalid.length > 0
        ? `Invalid email address${clientInvalid.length > 1 ? "es" : ""}: ${clientInvalid.join(", ")}. Enter addresses like name@domain.com separated by commas, semicolons, or new lines.`
        : "Please enter at least one valid email address (for example, user@agency.gov).";
    setInviteFeedback(msg, "warning", { focus: true });
    showToast(msg, "warning");
    return;
  }

  const restoreBtn = setControlBusy(submitBtn, "Adding...");
  try {
    const allTokens = [...valid, ...clientInvalid];
    const res = await apiRequest("/api/admin/invites", {
      method: "POST",
      body: { email: rawInput.trim(), emails: allTokens, role }
    });
    const created = Array.isArray(res?.created) ? res.created : res?.invite ? [res.invite] : [];
    const serverInvalid = Array.isArray(res?.invalid) ? res.invalid : clientInvalid;

    if (serverInvalid.length > 0) {
      if (emailInput) emailInput.value = serverInvalid.join(", ");
      const createdSummary =
        created.length > 0 ? `Added ${created.length} invite${created.length === 1 ? "" : "s"}. ` : "";
      const invalidMsg = `${createdSummary}Invalid email${serverInvalid.length === 1 ? "" : "s"} skipped: ${serverInvalid.join(", ")}. Use the format name@domain.com.`;
      setInviteFeedback(invalidMsg, "warning", { focus: true });
      showToast(invalidMsg, "warning");
    } else {
      if (emailInput) emailInput.value = "";
      setInviteFeedback("");
      const successMsg =
        created.length === 1
          ? `Pre-approved invite added for ${created[0].email}.`
          : `Pre-approved ${created.length} email invites.`;
      showToast(successMsg, "success");
    }

    if (created.length > 0) {
      await loadAdminInvites();
    }
  } catch (err) {
    const msg = formatApiError(err, "Unknown error");
    setInviteFeedback(`Failed to add invite: ${msg}`, "error", { focus: true });
    showToast(`Failed to add invite: ${msg}`, "error");
  } finally {
    restoreBtn();
  }
}

export async function revokeInvite(email, triggerEl = null) {
  const confirmed = await showConfirmDialog({
    title: "Revoke Invite",
    message: `Revoke pre-approved access for ${email}?`,
    confirmLabel: "Revoke Invite",
    danger: true
  });
  if (!confirmed) return;
  const restoreBtn = setControlBusy(triggerEl, "Revoking...");
  try {
    await apiRequest(`/api/admin/invites/${encodeURIComponent(email)}`, {
      method: "DELETE"
    });
    showToast(`Revoked invite for ${email}.`, "success");
    await loadAdminInvites();
  } catch (err) {
    const msg = formatApiError(err, "Failed to revoke invite");
    showToast(`Failed to revoke invite: ${msg}`, "error");
  } finally {
    restoreBtn();
  }
}

export async function loadAdminUsers() {
  const tbody = document.getElementById("users-table-body");
  bindUsersTableDelegation(tbody);
  const isAdmin = state.currentUser?.role === "admin";
  const currentUid = state.currentUser?.uid || null;
  try {
    const endpoint = isAdmin ? "/api/admin/users" : "/api/users";
    const users = await apiRequest(endpoint);
    if (!tbody) return;

    if (!Array.isArray(users) || users.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isAdmin ? 4 : 3}" style="text-align: center; color: var(--text-dim);">No users found.</td></tr>`;
      return;
    }

    tbody.innerHTML = users
      .map((u) => {
        const displayRole = u.role === "admin" ? "admin" : u.role === "none" ? "none" : "user";
        const effectiveRole = displayRole === "admin" ? "admin" : "user";
        const isSelf = Boolean(currentUid && u.uid === currentUid);
        const userLabel = u.name || u.email || u.uid || "user";

        let roleCellHtml = `<span class="role-pill role-${escapeHtml(displayRole)}">${escapeHtml(displayRole)}</span>`;
        if (isAdmin && u.status === "approved") {
          if (isSelf) {
            roleCellHtml = `
              <select class="user-role-select" disabled aria-label="Role for ${escapeHtml(userLabel)} (current session protected)">
                <option value="${escapeHtml(effectiveRole)}" selected>${effectiveRole === "admin" ? "Administrator" : "User"}</option>
              </select>`;
          } else {
            roleCellHtml = `
              <select class="user-role-select" data-action="change-user-role" data-uid="${escapeHtml(u.uid)}" data-current-role="${escapeHtml(effectiveRole)}" data-email="${escapeHtml(u.email || userLabel)}" aria-label="Role for ${escapeHtml(userLabel)}">
                <option value="user"${effectiveRole === "user" ? " selected" : ""}>User</option>
                <option value="admin"${effectiveRole === "admin" ? " selected" : ""}>Administrator</option>
              </select>`;
          }
        } else if (isAdmin && u.status === "disabled") {
          roleCellHtml = `
            <select class="user-role-select" data-role-for="${escapeHtml(u.uid)}" aria-label="Reactivation role for ${escapeHtml(userLabel)}">
              <option value="user"${effectiveRole === "user" ? " selected" : ""}>User</option>
              <option value="admin"${effectiveRole === "admin" ? " selected" : ""}>Administrator</option>
            </select>`;
        }

        let actionCellHtml = "";
        if (isAdmin) {
          if (u.status === "pending_approval") {
            actionCellHtml = `
              <button type="button" class="btn-primary" style="padding: 2px 6px; font-size: var(--font-size-xs); margin-right: 4px;" data-action="approve-user" data-uid="${escapeHtml(u.uid)}" data-role="user">Approve User</button>
              <button type="button" class="btn-primary" style="padding: 2px 6px; font-size: var(--font-size-xs); margin-right: 4px;" data-action="approve-user" data-uid="${escapeHtml(u.uid)}" data-role="admin">Approve Admin</button>
              <button type="button" class="btn-danger" style="padding: 2px 6px; font-size: var(--font-size-xs);" data-action="delete-user" data-uid="${escapeHtml(u.uid)}">Reject</button>
            `;
          } else if (u.status === "approved") {
            if (isSelf) {
              actionCellHtml = `
                <div class="self-session-action">
                  <button type="button" class="btn-danger" style="padding: 2px 6px; font-size: var(--font-size-xs);" disabled aria-disabled="true" title="You cannot deactivate your own active session">Deactivate</button>
                  <span class="self-session-note">Current session protected</span>
                </div>
              `;
            } else {
              actionCellHtml = `
                <button type="button" class="btn-danger" style="padding: 2px 6px; font-size: var(--font-size-xs);" data-action="disable-user" data-uid="${escapeHtml(u.uid)}">Deactivate</button>
              `;
            }
          } else if (u.status === "disabled") {
            actionCellHtml = `
              <button type="button" class="btn-primary" style="padding: 2px 6px; font-size: var(--font-size-xs); margin-right: 4px;" data-action="approve-user" data-reactivate="true" data-uid="${escapeHtml(u.uid)}" data-role="${escapeHtml(effectiveRole)}">Reactivate</button>
              <button type="button" class="btn-danger" style="padding: 2px 6px; font-size: var(--font-size-xs);" data-action="delete-user" data-uid="${escapeHtml(u.uid)}">Delete</button>
            `;
          }
        }

        return `
      <tr>
        <td data-label="User / Identity">
          <strong>${escapeHtml(u.name || "Unknown")}</strong>${isSelf ? ' <span class="self-session-badge">You</span>' : ""}<br>
          <span style="color: var(--text-dim);">${escapeHtml(u.email)}</span>
        </td>
        <td data-label="Role">${roleCellHtml}</td>
        <td data-label="Status">
          <span style="color: ${u.status === "approved" ? "var(--accent-green)" : u.status === "pending_approval" ? "var(--accent-yellow)" : "var(--accent-red)"}; font-weight: 600;">
            ${escapeHtml(formatUserStatusLabel(u.status))}
          </span>
        </td>
        ${isAdmin ? `<td data-label="Access Action">${actionCellHtml}</td>` : ""}
      </tr>
    `;
      })
      .join("");
  } catch (err) {
    console.error("Failed to load admin users:", err);
    if (tbody) {
      renderInlineError(tbody, {
        title: "Could not load user directory",
        error: err,
        variant: "tableRow",
        colspan: isAdmin ? 4 : 3,
        onRetry: loadAdminUsers
      });
    }
  }
}

export async function approveUser(uid, role, triggerOrOptions = null) {
  const opts =
    triggerOrOptions && typeof triggerOrOptions === "object" && !("tagName" in triggerOrOptions)
      ? triggerOrOptions
      : { triggerEl: triggerOrOptions };
  const triggerEl = opts.triggerEl || null;
  const busyLabel = opts.busyLabel || (opts.isReactivate ? "Reactivating..." : "Approving...");
  const restoreControl = setControlBusy(triggerEl, busyLabel);
  try {
    await apiRequest(`/api/admin/users/${encodeURIComponent(uid)}/approve`, {
      method: "POST",
      body: { role }
    });
    const toastMsg = opts.isRoleChange
      ? `Updated user role to ${role === "admin" ? "Administrator" : "User"}.`
      : opts.isReactivate
        ? `User reactivated as ${role === "admin" ? "Administrator" : "User"}.`
        : `User approved as ${role}`;
    showToast(toastMsg, "success");
    await loadAdminUsers();
  } catch (err) {
    if (opts.isRoleChange && triggerEl && opts.previousRole) {
      triggerEl.value = opts.previousRole;
    }
    const actionVerb = opts.isRoleChange ? "update user role" : opts.isReactivate ? "reactivate user" : "approve user";
    showToast(`Failed to ${actionVerb}: ${formatApiError(err)}`, "error");
  } finally {
    restoreControl();
  }
}

export async function disableUser(uid, triggerEl = null) {
  const confirmed = await showConfirmDialog({
    title: "Deactivate Account",
    message: "Are you sure you want to deactivate this account?",
    confirmLabel: "Deactivate",
    danger: true
  });
  if (!confirmed) return;
  const restoreBtn = setControlBusy(triggerEl, "Deactivating...");
  try {
    await apiRequest(`/api/admin/users/${encodeURIComponent(uid)}/disable`, {
      method: "POST"
    });
    showToast("User account deactivated.", "success");
    await loadAdminUsers();
  } catch (err) {
    showToast(`Failed to deactivate user: ${formatApiError(err)}`, "error");
  } finally {
    restoreBtn();
  }
}

export async function deleteUser(uid, triggerEl = null) {
  const confirmed = await showConfirmDialog({
    title: "Delete User Account",
    message: "Are you sure you want to permanently delete this user account?",
    confirmLabel: "Delete Account",
    danger: true
  });
  if (!confirmed) return;
  const isReject = String(triggerEl?.textContent || "")
    .trim()
    .toLowerCase()
    .startsWith("reject");
  const restoreBtn = setControlBusy(triggerEl, isReject ? "Rejecting..." : "Deleting...");
  try {
    await apiRequest(`/api/admin/users/${encodeURIComponent(uid)}`, {
      method: "DELETE"
    });
    showToast("User account deleted.", "success");
    await loadAdminUsers();
  } catch (err) {
    const msg = formatApiError(err, "Failed to delete user account");
    showToast(`Failed to delete user: ${msg}`, "error");
  } finally {
    restoreBtn();
  }
}

if (typeof window !== "undefined") {
  window.createAdminInvite = createAdminInvite;
}
