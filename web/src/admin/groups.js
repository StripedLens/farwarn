// web/src/admin/groups.js
// Organization hierarchy, drag-and-drop tree editing, and cycle detection.

import { state } from "../core/state.js";
import {
  escapeHtml,
  facilityMatchesGroup,
  resolveFacilityGroup,
  showConfirmDialog,
  showPromptDialog,
  showToast
} from "../core/utils.js";

export { facilityMatchesGroup, resolveFacilityGroup };

import { renderIconButton } from "../core/a11yControls.js";
import { apiRequest, formatApiError } from "../core/api.js";
import { renderInlineError } from "../core/errorBanner.js";
import { closeMenu, closeModal, openMenu, openModal } from "../core/modal.js";
import { clearFieldError, clearFormErrors, setFieldError } from "../core/formValidation.js";
import { uiIcon } from "../core/hazard_icons.js";

export let isGroupEditMode = false;
export let isGroupDirty = false;
export let stagedGroups = [];
export let stagedFacilities = [];

const TREE_INDENT_STEP_PX = 20;
const TREE_BASE_OFFSET_PX = 14;

let draggedItemType = null;
let draggedItemId = null;
let activeDropResolution = null;
let touchDragData = null;
let otherUsersSectionExpanded = false;
const expandedOtherRootIds = new Set();
// Folders whose own locations are showing. Kept across refreshes and edit mode, not across page loads.
const expandedLocationFolderIds = new Set();
const UNGROUPED_FOLDER_ID = "__ungrouped__";

export function toggleOtherUsersSection() {
  otherUsersSectionExpanded = !otherUsersSectionExpanded;
  renderCurrentGroupTree();
}

export function toggleUserRootCollapse(groupId) {
  if (expandedOtherRootIds.has(groupId)) {
    expandedOtherRootIds.delete(groupId);
  } else {
    expandedOtherRootIds.add(groupId);
  }
  renderCurrentGroupTree();
}

let groupMenuOutsideClickDoc = null;

function ensureGroupMenuOutsideClickListener() {
  if (typeof document === "undefined" || groupMenuOutsideClickDoc === document) return;
  groupMenuOutsideClickDoc = document;
  document.addEventListener("click", (e) => {
    if (!e.target?.closest?.(".group-menu-container")) {
      hideGroupMenus({ restoreFocus: false });
    }
  });
}

export function hideGroupMenus({ restoreFocus = false } = {}) {
  document.querySelectorAll(".group-menu-dropdown").forEach((d) => {
    const wasOpen = d.classList.contains("show");
    d.classList.remove("show");
    d.style.top = "";
    d.style.bottom = "";
    if (wasOpen) {
      closeMenu(d, { restoreFocus, invokeOnClose: false });
    }
  });
  document.querySelectorAll(".group-menu-btn").forEach((btn) => {
    if (typeof btn.setAttribute === "function") {
      btn.setAttribute("aria-expanded", "false");
    }
  });
  document.querySelectorAll(".group-menu-container.menu-active").forEach((el) => {
    el.classList.remove("menu-active");
  });
  document.querySelectorAll(".group-tree-row.menu-active").forEach((el) => {
    el.classList.remove("menu-active");
  });
  document.querySelectorAll(".group-tree-branch.menu-active").forEach((el) => {
    el.classList.remove("menu-active");
  });
}

export function toggleGroupMenu(e, groupId) {
  if (e && typeof e.stopPropagation === "function") e.stopPropagation();
  ensureGroupMenuOutsideClickListener();
  const dropdown = document.getElementById(`group-menu-${groupId}`);
  if (!dropdown) return;
  const triggerBtn =
    e?.target?.closest?.(".group-menu-btn") ||
    e?.currentTarget?.closest?.(".group-menu-btn") ||
    dropdown.closest?.(".group-menu-container")?.querySelector?.(".group-menu-btn") ||
    null;
  const wasShown = dropdown.classList.contains("show");
  hideGroupMenus({ restoreFocus: wasShown });
  if (!wasShown) {
    dropdown.classList.add("show");

    const container = dropdown.closest?.(".group-menu-container");
    const row = dropdown.closest?.(".group-tree-row");
    const branch = dropdown.closest?.(".group-tree-branch");
    if (container) container.classList.add("menu-active");
    if (row) row.classList.add("menu-active");
    if (branch) branch.classList.add("menu-active");

    if (typeof dropdown.getBoundingClientRect === "function") {
      const rect = dropdown.getBoundingClientRect();
      if (rect.bottom > window.innerHeight - 12) {
        dropdown.style.top = "auto";
        dropdown.style.bottom = "calc(100% + 4px)";
      } else {
        dropdown.style.top = "calc(100% + 4px)";
        dropdown.style.bottom = "auto";
      }
    }

    openMenu(dropdown, {
      triggerEl: triggerBtn,
      itemSelector: ".group-menu-item",
      onClose: () => {
        hideGroupMenus({ restoreFocus: false });
      }
    });
  }
}

export async function renameGroupPrompt(groupId, currentName) {
  hideGroupMenus();
  const newName = await showPromptDialog({
    title: "Rename Group",
    message: `Enter a new name for "${currentName}":`,
    defaultValue: currentName,
    placeholder: "Group name",
    confirmLabel: "Rename",
    validate: (val) => {
      if (!val?.trim()) return "Group name cannot be empty.";
      return null;
    }
  });
  if (!newName || newName.trim() === "" || newName.trim() === currentName) return;

  if (isGroupEditMode) {
    const target = stagedGroups.find((g) => g.id === groupId);
    if (target) {
      target.name = newName.trim();
      isGroupDirty = true;
      showToast(`Renamed group to "${newName.trim()}"`, "success");
      renderCurrentGroupTree();
    }
  } else {
    try {
      const g = state.currentGroups.find((item) => item.id === groupId) || {};
      await apiRequest("/api/groups", {
        method: "POST",
        body: { id: groupId, name: newName.trim(), parentId: g.parentId || null }
      });
      showToast(`Renamed group to "${newName.trim()}"`, "success");
      await loadAdminGroups();
    } catch (err) {
      showToast(`Rename failed: ${formatApiError(err)}`, "error");
    }
  }
}

export function toggleGroupLocations(folderId) {
  if (!expandedLocationFolderIds.delete(folderId)) expandedLocationFolderIds.add(folderId);
  renderCurrentGroupTree();
}

export function toggleGroupEditMode() {
  isGroupEditMode = !isGroupEditMode;
  state.isGroupEditMode = isGroupEditMode;
  isGroupDirty = false;
  const card = document.getElementById("groups-management-card");
  const banner = document.getElementById("groups-edit-banner");
  const actions = document.getElementById("group-edit-actions");
  const editBtn = document.getElementById("btn-group-edit-mode");

  if (isGroupEditMode) {
    stagedGroups = JSON.parse(JSON.stringify(state.currentGroups || []));
    stagedFacilities = JSON.parse(JSON.stringify(state.currentFacilities || []));
    if (card) card.classList.add("groups-edit-mode-active");
    if (banner) banner.style.display = "flex";
    if (actions) actions.style.display = "flex";
    if (editBtn) editBtn.style.display = "none";
    showToast("Hierarchy Edit Mode activated. Drag-and-drop or Move buttons enabled.", "info");
  } else {
    clearAllDragState();
    if (card) card.classList.remove("groups-edit-mode-active");
    if (banner) banner.style.display = "none";
    if (actions) actions.style.display = "none";
    if (editBtn) editBtn.style.display = "inline-block";
  }
  renderCurrentGroupTree();
}

export async function cancelGroupEditMode() {
  if (isGroupDirty) {
    const confirmed = await showConfirmDialog({
      title: "Discard Hierarchy Changes",
      message: "Discard all unsaved group hierarchy changes?",
      confirmLabel: "Discard Changes",
      danger: true
    });
    if (!confirmed) return;
  }
  clearAllDragState();
  isGroupEditMode = false;
  state.isGroupEditMode = false;
  isGroupDirty = false;
  const card = document.getElementById("groups-management-card");
  const banner = document.getElementById("groups-edit-banner");
  const actions = document.getElementById("group-edit-actions");
  const editBtn = document.getElementById("btn-group-edit-mode");

  if (card) card.classList.remove("groups-edit-mode-active");
  if (banner) banner.style.display = "none";
  if (actions) actions.style.display = "none";
  if (editBtn) editBtn.style.display = "inline-block";

  renderCurrentGroupTree();
}

export function diffStagedFacilities(currentFacilities = [], staged = []) {
  const currentFacilitiesById = new Map();
  for (const f of currentFacilities || []) {
    if (!currentFacilitiesById.has(f.id)) {
      currentFacilitiesById.set(f.id, f);
    }
  }
  return (staged || []).filter((sf) => {
    const orig = currentFacilitiesById.get(sf.id);
    return orig && (orig.groupId || null) !== (sf.groupId || null);
  });
}

export async function saveStagedGroups() {
  const card = document.getElementById("groups-management-card");
  const banner = document.getElementById("groups-edit-banner");
  const actions = document.getElementById("group-edit-actions");
  const editBtn = document.getElementById("btn-group-edit-mode");

  try {
    await apiRequest("/api/groups", {
      method: "POST",
      body: stagedGroups
    });

    const changedFacilities = diffStagedFacilities(state.currentFacilities, stagedFacilities);

    if (changedFacilities.length > 0) {
      await apiRequest("/api/facilities", {
        method: "POST",
        body: changedFacilities
      });
    }

    clearAllDragState();
    isGroupEditMode = false;
    state.isGroupEditMode = false;
    isGroupDirty = false;
    if (card) card.classList.remove("groups-edit-mode-active");
    if (banner) banner.style.display = "none";
    if (actions) actions.style.display = "none";
    if (editBtn) editBtn.style.display = "inline-block";

    showToast("✓ All hierarchy changes saved to database!", "success");
    await loadAdminGroups();
    if (typeof window.loadAdminFacilities === "function") await window.loadAdminFacilities();
    if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
  } catch (err) {
    showToast(`Failed to save changes: ${formatApiError(err)}`, "error");
  }
}

function isGroupMasterNode(g) {
  return Boolean(g && (g.isMasterRoot || g.isUserRoot || String(g.id).startsWith("root:")));
}

function isForeignItemForUser(item, currentUser = state.currentUser) {
  return Boolean(!currentUser?.isSysAdmin && item?.ownerUid && currentUser?.uid && item.ownerUid !== currentUser.uid);
}

function isGroupDescendant(groupsList, checkId, ancestorId) {
  if (!checkId || !ancestorId) return false;
  const visited = new Set();
  let curId = checkId;
  while (curId && !visited.has(curId)) {
    if (curId === ancestorId) return true;
    visited.add(curId);
    const g = groupsList.find((item) => item.id === curId);
    curId = g?.parentId || null;
  }
  return false;
}

function buildAncestorChain(groupsList, groupId) {
  const chain = [];
  const visited = new Set();
  let curId = groupId;
  while (curId && !visited.has(curId)) {
    visited.add(curId);
    const g = groupsList.find((item) => item.id === curId);
    if (!g || isGroupMasterNode(g)) break;
    chain.unshift(g);
    curId = g.parentId || null;
  }
  return chain;
}

export function resolveHierarchyDropTarget({
  draggedType,
  draggedId,
  groupsList = [],
  hoveredRow = null,
  clientX = 0,
  clientY = 0,
  treeLeft = 0,
  indentStep = TREE_INDENT_STEP_PX,
  baseOffset = TREE_BASE_OFFSET_PX,
  currentUser = state.currentUser
} = {}) {
  if (!draggedType || !draggedId) {
    return { valid: false, reason: "no-drag" };
  }

  if (draggedType === "group") {
    const srcGroup = groupsList.find((g) => g.id === draggedId);
    if (!srcGroup || isGroupMasterNode(srcGroup) || isForeignItemForUser(srcGroup, currentUser)) {
      return { valid: false, reason: "readonly" };
    }
  }

  const rootBadge = draggedType === "facility" ? "Unassign Facility" : "Move to Top Level";

  if (!hoveredRow || hoveredRow.type === "root-area" || !hoveredRow.groupId) {
    return {
      valid: true,
      targetParentId: null,
      targetParentName: null,
      depth: 0,
      slot: "below",
      isNestTarget: false,
      badgeText: rootBadge
    };
  }

  if (hoveredRow.isForeign) {
    return { valid: false, reason: "foreign" };
  }

  const ancestors = buildAncestorChain(groupsList, hoveredRow.groupId);
  if (ancestors.length === 0) {
    return {
      valid: true,
      targetParentId: null,
      targetParentName: null,
      depth: 0,
      slot: "below",
      isNestTarget: false,
      badgeText: rootBadge
    };
  }

  const contextDepth = ancestors.length - 1;
  let slot;
  if (hoveredRow.rectHeight > 0) {
    const relY = Math.max(0, Math.min(1, (clientY - hoveredRow.rectTop) / hoveredRow.rectHeight));
    if (hoveredRow.type === "group") {
      slot = relY < 0.25 ? "above" : relY > 0.75 ? "below" : "onto";
    } else {
      slot = relY < 0.5 ? "above" : "below";
    }
  } else {
    slot = hoveredRow.type === "group" ? "onto" : "below";
  }

  const maxDepth = hoveredRow.type === "group" && slot === "above" ? contextDepth : contextDepth + 1;
  const rawDepth = Math.round((clientX - treeLeft - baseOffset) / indentStep);
  let targetDepth = Math.max(0, Math.min(maxDepth, rawDepth));

  let targetParentGroup = targetDepth > 0 ? ancestors[targetDepth - 1] || null : null;
  let targetParentId = targetParentGroup ? targetParentGroup.id : null;

  if (targetParentGroup && isForeignItemForUser(targetParentGroup, currentUser)) {
    return { valid: false, reason: "foreign" };
  }

  if (draggedType === "facility" && targetParentGroup && isGroupMasterNode(targetParentGroup)) {
    targetParentGroup = null;
    targetParentId = null;
    targetDepth = 0;
  }

  if (draggedType === "group") {
    if (targetParentId === draggedId) {
      return { valid: false, reason: "self" };
    }
    if (targetParentId && isGroupDescendant(groupsList, targetParentId, draggedId)) {
      return { valid: false, reason: "cycle" };
    }
  }

  const isNestTarget = Boolean(
    hoveredRow.type === "group" && targetParentGroup && targetParentGroup.id === hoveredRow.groupId
  );

  let badgeText;
  if (!targetParentGroup) {
    badgeText = rootBadge;
  } else if (isNestTarget) {
    badgeText = `Nest under ${targetParentGroup.name}`;
  } else {
    badgeText = `Move under ${targetParentGroup.name}`;
  }

  return {
    valid: true,
    targetParentId,
    targetParentName: targetParentGroup ? targetParentGroup.name : null,
    depth: targetDepth,
    slot,
    isNestTarget,
    badgeText
  };
}

function clearDropVisuals(container = null) {
  const root = container || document;
  if (typeof root?.querySelectorAll === "function") {
    root.querySelectorAll(".group-drop-guide").forEach((el) => {
      el.remove?.();
    });
    root.querySelectorAll(".group-tree-row.drop-target-nest").forEach((el) => {
      el.classList.remove("drop-target-nest");
    });
  }
}

function clearAllDragState(container = null) {
  clearDropVisuals(container);
  if (typeof document?.querySelectorAll === "function") {
    document.querySelectorAll(".dragging").forEach((el) => {
      el.classList.remove("dragging");
    });
  }
  draggedItemType = null;
  draggedItemId = null;
  activeDropResolution = null;
  touchDragData = null;
}

function getHoveredRowContext(targetEl, container) {
  const facRow = targetEl?.closest?.(".facility-in-group-row");
  if (facRow && container?.contains?.(facRow)) {
    const rect =
      typeof facRow.getBoundingClientRect === "function" ? facRow.getBoundingClientRect() : { top: 0, height: 0 };
    return {
      anchorEl: facRow,
      hoveredRow: {
        type: "facility",
        groupId: facRow.dataset?.parentGroupId || null,
        depth: Number(facRow.dataset?.facilityDepth || 0),
        rectTop: rect.top,
        rectHeight: rect.height,
        isForeign: facRow.dataset?.foreign === "true"
      }
    };
  }

  const groupRow = targetEl?.closest?.(".group-tree-row");
  if (groupRow && container?.contains?.(groupRow)) {
    const headerEl = groupRow.firstElementChild || groupRow;
    const rect =
      typeof headerEl.getBoundingClientRect === "function" ? headerEl.getBoundingClientRect() : { top: 0, height: 0 };
    return {
      anchorEl: groupRow,
      hoveredRow: {
        type: "group",
        groupId: groupRow.dataset?.groupId || null,
        depth: Number(groupRow.dataset?.groupDepth || 0),
        rectTop: rect.top,
        rectHeight: rect.height,
        isForeign: groupRow.dataset?.foreign === "true",
        isMaster: groupRow.dataset?.master === "true"
      }
    };
  }

  return {
    anchorEl: null,
    hoveredRow: { type: "root-area", groupId: null, depth: 0, rectTop: 0, rectHeight: 0 }
  };
}

function renderDropGuide(container, resolution, anchorEl) {
  if (!container) return;
  if (typeof container.querySelectorAll === "function") {
    container.querySelectorAll(".group-tree-row.drop-target-nest").forEach((el) => {
      el.classList.remove("drop-target-nest");
    });
  }

  if (!resolution?.valid) {
    clearDropVisuals(container);
    return;
  }

  let guide = typeof container.querySelector === "function" ? container.querySelector(".group-drop-guide") : null;
  if (!guide && typeof document?.createElement === "function") {
    guide = document.createElement("div");
    guide.className = "group-drop-guide";
    guide.setAttribute("aria-hidden", "true");
    guide.innerHTML = `<div class="group-drop-guide-track"><span class="group-drop-guide-tick"></span><span class="group-drop-guide-line"></span><span class="group-drop-guide-badge"></span></div>`;
    container.appendChild(guide);
  }
  if (!guide) return;

  const badgeEl = guide.querySelector?.(".group-drop-guide-badge");
  if (badgeEl) badgeEl.textContent = resolution.badgeText;

  const containerRect =
    typeof container.getBoundingClientRect === "function" ? container.getBoundingClientRect() : { top: 0, left: 0 };
  let topPx = Math.max(24, (container.scrollHeight || 40) - 16);
  if (anchorEl) {
    const measureEl =
      anchorEl.classList?.contains("group-tree-row") && anchorEl.firstElementChild
        ? anchorEl.firstElementChild
        : anchorEl;
    const rect = typeof measureEl.getBoundingClientRect === "function" ? measureEl.getBoundingClientRect() : null;
    if (rect) {
      topPx = resolution.slot === "above" ? rect.top - containerRect.top : rect.bottom - containerRect.top;
    }
  }

  const leftPx = TREE_BASE_OFFSET_PX + resolution.depth * TREE_INDENT_STEP_PX;
  guide.style.top = `${Math.max(8, Math.round(topPx))}px`;
  guide.style.left = `${leftPx}px`;

  if (resolution.isNestTarget && anchorEl?.classList?.contains("group-tree-row")) {
    anchorEl.classList.add("drop-target-nest");
  }
}

function applyStagedHierarchyDrop(dragType, dragId, resolution) {
  if (!isGroupEditMode) return false;
  if (!resolution?.valid) {
    if (resolution?.reason === "cycle") {
      showToast("Cannot move a group into its own descendant (would create a circular loop).", "warning");
    } else if (resolution?.reason === "foreign") {
      showToast(
        dragType === "facility"
          ? "Cannot move your facility into another user's group."
          : "Cannot move your group into another user's group.",
        "warning"
      );
    }
    return false;
  }

  if (dragType === "group") {
    const srcGroup = stagedGroups.find((g) => g.id === dragId);
    if (!srcGroup || isGroupMasterNode(srcGroup) || isForeignItemForUser(srcGroup)) return false;
    if ((srcGroup.parentId || null) !== (resolution.targetParentId || null)) {
      srcGroup.parentId = resolution.targetParentId;
      isGroupDirty = true;
      renderCurrentGroupTree();
    }
    return true;
  }

  if (dragType === "facility") {
    const fac = stagedFacilities.find((f) => f.id === dragId);
    if (!fac || isForeignItemForUser(fac)) return false;
    if ((fac.groupId || null) !== (resolution.targetParentId || null)) {
      fac.groupId = resolution.targetParentId;
      isGroupDirty = true;
      // Open the destination so the moved location stays in view
      expandedLocationFolderIds.add(resolution.targetParentId || UNGROUPED_FOLDER_ID);
      renderCurrentGroupTree();
    }
    return true;
  }

  return false;
}

export function onGroupDragStart(e, groupId, rowEl = null) {
  if (!isGroupEditMode) {
    e?.preventDefault?.();
    return;
  }
  const srcGroup = stagedGroups.find((g) => g.id === groupId);
  if (!srcGroup || isGroupMasterNode(srcGroup) || isForeignItemForUser(srcGroup)) {
    e?.preventDefault?.();
    return;
  }
  draggedItemType = "group";
  draggedItemId = groupId;
  activeDropResolution = null;
  if (e?.dataTransfer) {
    e.dataTransfer.setData("text/plain", JSON.stringify({ type: "group", id: groupId }));
    e.dataTransfer.effectAllowed = "move";
  }
  const targetEl = rowEl || e?.currentTarget;
  if (targetEl?.classList) targetEl.classList.add("dragging");
}

export function onFacilityDragStart(e, facilityId, rowEl = null) {
  if (!isGroupEditMode) {
    e?.preventDefault?.();
    return;
  }
  if (e?.stopPropagation) e.stopPropagation();
  const fac = stagedFacilities.find((f) => f.id === facilityId);
  if (!fac || isForeignItemForUser(fac)) {
    e?.preventDefault?.();
    return;
  }
  draggedItemType = "facility";
  draggedItemId = facilityId;
  activeDropResolution = null;
  if (e?.dataTransfer) {
    e.dataTransfer.setData("text/plain", JSON.stringify({ type: "facility", id: facilityId }));
    e.dataTransfer.effectAllowed = "move";
  }
  const targetEl = rowEl || e?.currentTarget;
  if (targetEl?.classList) targetEl.classList.add("dragging");
}

export function onGroupDragOver(e, rowEl = null) {
  if (!isGroupEditMode || !draggedItemType || !draggedItemId) return;
  e?.preventDefault?.();
  if (e?.stopPropagation) e.stopPropagation();
  if (e?.dataTransfer) e.dataTransfer.dropEffect = "move";

  const container = document.getElementById("groups-tree-container");
  if (!container) return;

  const targetEl = rowEl || e?.target;
  const { anchorEl, hoveredRow } = getHoveredRowContext(targetEl, container);
  const containerRect =
    typeof container.getBoundingClientRect === "function" ? container.getBoundingClientRect() : { left: 0 };

  const resolution = resolveHierarchyDropTarget({
    draggedType: draggedItemType,
    draggedId: draggedItemId,
    groupsList: stagedGroups,
    hoveredRow,
    clientX: e?.clientX ?? 0,
    clientY: e?.clientY ?? 0,
    treeLeft: containerRect.left,
    currentUser: state.currentUser
  });

  activeDropResolution = resolution;
  renderDropGuide(container, resolution, anchorEl);
}

export function onGroupDragLeave(e, containerEl = null) {
  if (!isGroupEditMode) return;
  const container = containerEl || document.getElementById("groups-tree-container");
  if (container && (!e?.relatedTarget || !container.contains?.(e.relatedTarget))) {
    clearDropVisuals(container);
    activeDropResolution = null;
  }
}

export async function onGroupDrop(e, targetGroupId = null) {
  e?.preventDefault?.();
  e?.stopPropagation?.();

  const container = document.getElementById("groups-tree-container");
  if (!isGroupEditMode) {
    clearAllDragState(container);
    return;
  }

  let data = null;
  try {
    data = JSON.parse(e?.dataTransfer?.getData?.("text/plain"));
  } catch {
    data = { type: draggedItemType, id: draggedItemId };
  }
  if (!data?.id) {
    clearAllDragState(container);
    return;
  }

  let resolution = activeDropResolution;
  const hasPointerCoords = typeof e?.clientX === "number" && (e.clientX !== 0 || e.clientY !== 0);
  if (!resolution || hasPointerCoords) {
    const containerRect =
      container && typeof container.getBoundingClientRect === "function"
        ? container.getBoundingClientRect()
        : { left: 0 };
    const ctx = container && e?.target ? getHoveredRowContext(e.target, container) : null;
    const hoveredRow =
      ctx && (ctx.hoveredRow.groupId || targetGroupId === null)
        ? ctx.hoveredRow
        : targetGroupId
          ? { type: "group", groupId: targetGroupId, depth: 0, rectTop: 0, rectHeight: 0 }
          : { type: "root-area", groupId: null, depth: 0, rectTop: 0, rectHeight: 0 };

    resolution = resolveHierarchyDropTarget({
      draggedType: data.type,
      draggedId: data.id,
      groupsList: stagedGroups,
      hoveredRow,
      clientX: hasPointerCoords ? e.clientX : containerRect.left + TREE_BASE_OFFSET_PX + TREE_INDENT_STEP_PX * 10,
      clientY: hasPointerCoords ? e.clientY : 0,
      treeLeft: containerRect.left,
      currentUser: state.currentUser
    });
  }

  clearAllDragState(container);
  applyStagedHierarchyDrop(data.type, data.id, resolution);
}

export function onTouchDragStart(e, type, id, rowEl = null) {
  if (!isGroupEditMode) return;
  if (type === "group") {
    const srcGroup = stagedGroups.find((g) => g.id === id);
    if (!srcGroup || isGroupMasterNode(srcGroup) || isForeignItemForUser(srcGroup)) return;
  } else if (type === "facility") {
    const fac = stagedFacilities.find((f) => f.id === id);
    if (!fac || isForeignItemForUser(fac)) return;
  } else {
    return;
  }
  touchDragData = { type, id };
  draggedItemType = type;
  draggedItemId = id;
  activeDropResolution = null;
  const targetEl = rowEl || e?.currentTarget;
  if (targetEl?.classList) targetEl.classList.add("dragging");
}

export function onTouchDragMove(e) {
  if (!touchDragData || !isGroupEditMode) return;
  const touch = e?.touches ? e.touches[0] : null;
  if (!touch) return;
  e?.preventDefault?.();

  const container = document.getElementById("groups-tree-container");
  if (!container) return;

  const hitEl =
    typeof document?.elementFromPoint === "function" ? document.elementFromPoint(touch.clientX, touch.clientY) : null;
  const { anchorEl, hoveredRow } = getHoveredRowContext(hitEl, container);
  const containerRect =
    typeof container.getBoundingClientRect === "function" ? container.getBoundingClientRect() : { left: 0 };

  const resolution = resolveHierarchyDropTarget({
    draggedType: touchDragData.type,
    draggedId: touchDragData.id,
    groupsList: stagedGroups,
    hoveredRow,
    clientX: touch.clientX,
    clientY: touch.clientY,
    treeLeft: containerRect.left,
    currentUser: state.currentUser
  });

  activeDropResolution = resolution;
  renderDropGuide(container, resolution, anchorEl);
}

export function onTouchDragEnd(e) {
  const container = document.getElementById("groups-tree-container");
  if (!touchDragData || !isGroupEditMode) {
    clearAllDragState(container);
    return;
  }

  const dragData = touchDragData;
  const touch = e?.changedTouches ? e.changedTouches[0] : null;
  let resolution = activeDropResolution;

  if (touch && container) {
    const hitEl =
      typeof document?.elementFromPoint === "function" ? document.elementFromPoint(touch.clientX, touch.clientY) : null;
    const { hoveredRow } = getHoveredRowContext(hitEl, container);
    const containerRect =
      typeof container.getBoundingClientRect === "function" ? container.getBoundingClientRect() : { left: 0 };
    resolution = resolveHierarchyDropTarget({
      draggedType: dragData.type,
      draggedId: dragData.id,
      groupsList: stagedGroups,
      hoveredRow,
      clientX: touch.clientX,
      clientY: touch.clientY,
      treeLeft: containerRect.left,
      currentUser: state.currentUser
    });
  }

  clearAllDragState(container);
  if (resolution) {
    applyStagedHierarchyDrop(dragData.type, dragData.id, resolution);
  }
}

export function openAddFacilityToGroup(groupId) {
  hideGroupMenus({ restoreFocus: false });
  if (typeof window.openAddFacilityModal === "function") {
    window.openAddFacilityModal(groupId);
  }
}

export async function loadAdminGroups({ reuseExisting = false } = {}) {
  const container = document.getElementById("groups-tree-container");
  try {
    if (!reuseExisting || !state.groupsLoaded) {
      const groups = await apiRequest("/api/groups");
      state.currentGroups = Array.isArray(groups) ? groups : [];
      state.groupsLoaded = true;
    }
    renderCurrentGroupTree();

    if (typeof window.populateGroupSelect === "function") {
      window.populateGroupSelect("fac-group");
    }
  } catch (err) {
    console.error("Failed to load admin groups:", err);
    if (container) {
      renderInlineError(container, {
        title: "Could not load hierarchy groups",
        error: err,
        variant: "block",
        onRetry: loadAdminGroups
      });
    }
  }
}

const boundGroupTreeContainers = new WeakSet();

export function bindGroupTreeDelegation(container) {
  if (!container || boundGroupTreeContainers.has(container) || typeof container.addEventListener !== "function") return;
  boundGroupTreeContainers.add(container);

  container.addEventListener("click", (e) => {
    const el = e.target?.closest?.("[data-action]");
    if (!el || !container.contains(el)) return;
    const action = el.dataset.action;
    const groupId = el.dataset.groupId;
    const groupName = el.dataset.groupName;

    if (action === "toggle-user-root-collapse") {
      toggleUserRootCollapse(groupId);
    } else if (action === "toggle-group-locations") {
      toggleGroupLocations(groupId);
    } else if (action === "toggle-group-silence") {
      toggleGroupSilence(groupId, el.dataset.silenceNext === "true");
    } else if (action === "toggle-group-menu") {
      toggleGroupMenu(e, groupId);
    } else if (action === "open-add-group-modal") {
      openAddGroupModal(groupId, groupName);
    } else if (action === "open-add-facility-to-group") {
      openAddFacilityToGroup(groupId);
    } else if (action === "open-move-hierarchy-modal") {
      openMoveHierarchyModal(el.dataset.moveType, el.dataset.moveId, { triggerEl: el });
    } else if (action === "move-group-to-root") {
      moveGroupToRoot(groupId);
    } else if (action === "rename-group") {
      renameGroupPrompt(groupId, groupName);
    } else if (action === "delete-group") {
      deleteGroupPrompt(groupId, groupName);
    } else if (action === "toggle-other-users-section") {
      toggleOtherUsersSection();
    }
  });

  container.addEventListener("dragstart", (e) => {
    if (!isGroupEditMode) {
      e.preventDefault();
      return;
    }
    const el = e.target?.closest?.("[data-drag-type]");
    if (!el || !container.contains(el)) return;
    const dragType = el.dataset.dragType;
    const dragId = el.dataset.dragId;
    if (dragType === "facility") {
      onFacilityDragStart(e, dragId, el);
    } else if (dragType === "group") {
      onGroupDragStart(e, dragId, el);
    }
  });

  container.addEventListener("dragover", (e) => {
    if (!isGroupEditMode) return;
    onGroupDragOver(e, e.target);
  });

  container.addEventListener("dragleave", (e) => {
    if (!isGroupEditMode) return;
    onGroupDragLeave(e, container);
  });

  container.addEventListener("dragend", () => {
    clearAllDragState(container);
  });

  container.addEventListener("drop", async (e) => {
    if (!isGroupEditMode) return;
    const row = e.target?.closest?.("[data-drop-group-id]");
    await onGroupDrop(e, row && container.contains(row) ? row.dataset.dropGroupId : null);
  });

  container.addEventListener(
    "touchstart",
    (e) => {
      if (!isGroupEditMode) return;
      const el = e.target?.closest?.("[data-drag-type]");
      if (!el || !container.contains(el)) return;
      onTouchDragStart(e, el.dataset.dragType, el.dataset.dragId, el);
    },
    { passive: true }
  );

  container.addEventListener(
    "touchmove",
    (e) => {
      if (!isGroupEditMode || !touchDragData) return;
      onTouchDragMove(e);
    },
    { passive: false }
  );

  container.addEventListener("touchend", (e) => {
    if (!isGroupEditMode || !touchDragData) return;
    onTouchDragEnd(e);
  });

  container.addEventListener("touchcancel", () => {
    clearAllDragState(container);
  });
}

export function renderCurrentGroupTree() {
  const container = document.getElementById("groups-tree-container");
  if (!container) return;
  bindGroupTreeDelegation(container);
  const groups = isGroupEditMode ? stagedGroups : state.currentGroups;
  const facilities = isGroupEditMode ? stagedFacilities : state.currentFacilities;

  const focusedToggle = container.contains?.(document.activeElement)
    ? document.activeElement.closest?.("button[data-action][aria-expanded]")
    : null;

  container.innerHTML = `
    <div style="font-family: var(--font-mono); font-size: 13px; line-height: 1.8;">
      ${renderGroupTreeHtml(groups, facilities)}
    </div>
  `;

  // Redrawing replaces the button that was pressed; keep keyboard focus on its successor
  if (focusedToggle) {
    const { action, groupId } = focusedToggle.dataset;
    Array.from(container.querySelectorAll(`button[data-action="${action}"]`))
      .find((btn) => btn.dataset.groupId === groupId)
      ?.focus();
  }
}

export function renderGroupTreeHtml(groups, facilities = []) {
  if (!groups || groups.length === 0) return `<span style='color: var(--text-dim);'>No groups created yet.</span>`;

  const cyclicGroups = groups.filter((g) => g.isCyclic);
  let warningBanner = "";
  if (cyclicGroups.length > 0) {
    warningBanner = `
      <div style="background: rgba(239, 68, 68, 0.15); border: 1px solid var(--accent-red); border-radius: 6px; padding: 12px; margin-bottom: 16px; color: var(--urgency-extreme-soft-fg);">
        <strong>${uiIcon("alert", 13)} Corrupted Group Hierarchy Detected:</strong> ${cyclicGroups.length} group(s) have circular parent loops. Please delete or reassign them below to restore valid tree hierarchy.
      </div>
    `;
  }

  const visitedRendered = new Set();
  const myUid = state.currentUser?.uid || null;
  const isGroupMaster = (g) => Boolean(g.isMasterRoot || g.isUserRoot || String(g.id).startsWith("root:"));
  const isGroupForeign = (g) => Boolean(myUid && g.ownerUid && g.ownerUid !== myUid);

  const myGroups = groups.filter((g) => !isGroupForeign(g));
  const otherGroups = groups.filter((g) => isGroupForeign(g));
  const myRoot = myGroups.find(isGroupMaster) || null;
  if (myRoot) visitedRendered.add(myRoot.id);

  let groupRowIndex = 0;

  function addGroupToMap(map, key, group) {
    if (!key) return;
    let list = map.get(key);
    if (!list) {
      list = [];
      map.set(key, list);
    }
    list.push(group);
  }

  function buildScopeIndex(scopeGroups, { hideOwnRoot = false } = {}) {
    const scopeIdSet = new Set();
    for (const g of scopeGroups) {
      scopeIdSet.add(g.id);
    }
    const topLevel = [];
    const childrenByParentId = new Map();
    for (const g of scopeGroups) {
      const isTopLevel =
        !(hideOwnRoot && isGroupMaster(g)) &&
        ((hideOwnRoot && myRoot && g.parentId === myRoot.id) ||
          !g.parentId ||
          (!scopeIdSet.has(g.parentId) && !g.isCyclic));
      if (isTopLevel) {
        topLevel.push(g);
      }
      if (g.parentId !== null && g.parentId !== undefined) {
        let siblings = childrenByParentId.get(g.parentId);
        if (!siblings) {
          siblings = [];
          childrenByParentId.set(g.parentId, siblings);
        }
        siblings.push(g);
      }
    }
    return { scopeIdSet, topLevel, childrenByParentId };
  }

  function buildFacilityGroupIndex(allGroups, allFacilities) {
    const groupsById = new Map();
    const groupsByName = new Map();
    const groupsByDashPrefix = new Map();

    for (const g of allGroups) {
      if (!g) continue;
      const gid = String(g.id || "")
        .trim()
        .toLowerCase();
      const gname = String(g.name || "")
        .trim()
        .toLowerCase();
      if (gid) addGroupToMap(groupsById, gid, g);
      if (gname) addGroupToMap(groupsByName, gname, g);
      if (gname.includes(" - ")) {
        const prefix = gname.split(" - ")[0].trim();
        if (prefix) addGroupToMap(groupsByDashPrefix, prefix, g);
      }
    }

    const facilitiesByGroupId = new Map();
    const ungroupedFacilities = [];
    const hasDashPrefixes = groupsByDashPrefix.size > 0;

    for (const f of allFacilities || []) {
      const fg = f
        ? String(f.groupId || f.group || "")
            .trim()
            .toLowerCase()
        : "";
      if (!fg) {
        ungroupedFacilities.push(f);
        continue;
      }

      const matchedGroupIds = new Set();
      const recordMatches = (candidateGroups) => {
        if (!candidateGroups) return;
        for (const g of candidateGroups) {
          if (matchedGroupIds.has(g.id)) continue;
          matchedGroupIds.add(g.id);
          let list = facilitiesByGroupId.get(g.id);
          if (!list) {
            list = [];
            facilitiesByGroupId.set(g.id, list);
          }
          list.push(f);
        }
      };

      recordMatches(groupsById.get(fg));
      recordMatches(groupsByName.get(fg));

      if (hasDashPrefixes) {
        recordMatches(groupsByDashPrefix.get(fg));
        for (let i = 1; i < fg.length; i++) {
          const ch = fg[i];
          if (ch === " " || ch === "-") {
            recordMatches(groupsByDashPrefix.get(fg.slice(0, i)));
          }
        }
      }

      if (fg.includes(" - ")) {
        const fgPrefix = fg.split(" - ")[0].trim();
        recordMatches(groupsById.get(fgPrefix));
        recordMatches(groupsByName.get(fgPrefix));
        if (hasDashPrefixes) {
          recordMatches(groupsByDashPrefix.get(fgPrefix));
        }
      }

      if (matchedGroupIds.size === 0) {
        ungroupedFacilities.push(f);
      }
    }

    return { facilitiesByGroupId, ungroupedFacilities };
  }

  const facilityIndex = buildFacilityGroupIndex(groups, facilities);
  const locationCountLabel = (count) => `${count} location${count === 1 ? "" : "s"}`;
  const sortByName = (list) =>
    [...(list || [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  function renderFolderToggle({ action, folderId, expanded, label }) {
    return `<button type="button" class="group-tree-toggle" data-action="${action}" data-group-id="${escapeHtml(folderId)}" aria-expanded="${expanded}" aria-label="${expanded ? "Hide" : "Show"} ${escapeHtml(label)}">${expanded ? uiIcon("chevronDown", 12) : uiIcon("chevronRight", 12)}</button>`;
  }

  /** One row per location, at the same indent as a subfolder of the same parent. */
  function renderLocationRows(list, parentGroupId, depth) {
    return sortByName(list)
      .map((f) => {
        const isFacForeign = isForeignItemForUser(f);
        const canDragFac = isGroupEditMode && !isFacForeign;
        const dragAttrs = canDragFac ? ` data-drag-type="facility" data-drag-id="${escapeHtml(f.id)}"` : "";
        return `
        <div class="facility-in-group-row"
             data-parent-group-id="${escapeHtml(parentGroupId)}"
             data-facility-depth="${depth}"${isFacForeign ? ` data-foreign="true"` : ""}
             style="margin-left: ${depth * TREE_INDENT_STEP_PX}px;"
             draggable="${canDragFac}"${dragAttrs}>
          <span class="group-tree-toggle-spacer" aria-hidden="true"></span>
          ${canDragFac ? `<span class="group-tree-drag-handle" aria-hidden="true">⠿</span>` : ""}
          <span>${uiIcon("building", 13)} ${escapeHtml(f.name)}</span>
          <span class="facility-in-group-id">(${escapeHtml(f.id)})</span>
          ${
            canDragFac
              ? `<button type="button" class="facility-move-btn" data-action="open-move-hierarchy-modal" data-move-type="facility" data-move-id="${escapeHtml(f.id)}" aria-label="Move ${escapeHtml(f.name)} to another group" title="Move ${escapeHtml(f.name)} to another group">Move</button>`
              : ""
          }
          ${isFacForeign ? `<span class="facility-in-group-note">${uiIcon("lock", 11)} Read-only</span>` : ""}
        </div>`;
      })
      .join("");
  }

  function renderSubtree(scopeIndex, parentId, indent) {
    const rawChildren = parentId === null ? scopeIndex.topLevel : scopeIndex.childrenByParentId.get(parentId) || [];
    const children = rawChildren
      .filter((g) => !visitedRendered.has(g.id))
      .sort((a, b) => {
        if (isGroupMaster(a) !== isGroupMaster(b)) return isGroupMaster(a) ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      });

    return children
      .map((g) => {
        visitedRendered.add(g.id);
        const isEven = groupRowIndex % 2 === 0;
        groupRowIndex++;
        const branchClass = isEven ? "even" : "odd";
        const isMaster = isGroupMaster(g);
        const isForeign = Boolean(!state.currentUser?.isSysAdmin && isGroupForeign(g));
        const isCollapsibleRoot = Boolean(isMaster && isGroupForeign(g));
        const isRootCollapsed = isCollapsibleRoot && !expandedOtherRootIds.has(g.id);
        const isSilenced = Boolean(g.isSilenced);
        const isInheritedSilence = isSilenced && !g.isDirectlySilenced;

        const cyclicBadge = g.isCyclic
          ? `<span style="background: rgba(239,68,68,0.25); border: 1px solid var(--accent-red); color: var(--urgency-extreme-soft-fg); font-size: var(--font-size-xs); font-weight: 700; padding: 2px 6px; border-radius: 4px; margin-left: 8px;">${uiIcon("alert", 11)} CIRCLE: ${escapeHtml(g.cycleMessage)}</span>`
          : "";
        const masterBadge = isMaster
          ? `<span style="background: rgba(56,189,248,0.16); border: 1px solid rgba(56,189,248,0.35); color: var(--accent-cyan-light); font-size: var(--font-size-xs); font-weight: 700; padding: 1px 6px; border-radius: 4px;">Workspace root</span>`
          : "";
        const silenceBtnTitle = isSilenced
          ? isInheritedSilence
            ? "Silenced via parent group for you only — click to unsilence this group"
            : "Silenced for your map & alerts — click to un-silence"
          : "Active on your map & alerts — click to silence for you only";
        const silenceBtnStyle = isSilenced
          ? `background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.45); color: var(--accent-amber-light); font-size: var(--font-size-xs); padding: 2px 8px; border-radius: 999px; cursor: pointer; font-weight: 600;`
          : `background: rgba(34, 197, 94, 0.12); border: 1px solid rgba(34, 197, 94, 0.35); color: var(--accent-green-light); font-size: var(--font-size-xs); padding: 2px 8px; border-radius: 999px; cursor: pointer; font-weight: 600;`;

        // Another user's workspace root already has its own arrow, which reveals everything inside it
        const ownLocations = isMaster && !isCollapsibleRoot ? [] : facilityIndex.facilitiesByGroupId.get(g.id) || [];
        const hasLocationToggle = ownLocations.length > 0 && !isCollapsibleRoot;
        const showLocations = isCollapsibleRoot ? !isRootCollapsed : expandedLocationFolderIds.has(g.id);
        const nameToggleAction = isCollapsibleRoot
          ? "toggle-user-root-collapse"
          : hasLocationToggle
            ? "toggle-group-locations"
            : "";

        const canDragGroup = isGroupEditMode && !isMaster && !isForeign;
        const canDropGroup = isGroupEditMode && !isForeign;

        return `
        <div class="group-tree-branch ${branchClass}" style="margin-bottom: 4px; border-radius: 6px;">
          <div class="group-tree-row"
               data-group-id="${escapeHtml(g.id)}"
               data-group-depth="${indent}"${isForeign ? ` data-foreign="true"` : ""}${isMaster ? ` data-master="true"` : ""}
               style="margin-left: ${indent * 20}px; padding: 5px 8px; border-radius: 6px; position: relative; ${isSilenced ? "opacity: 0.72;" : ""}"
               draggable="${canDragGroup ? "true" : "false"}"${
                 canDragGroup
                   ? `
               data-drag-type="group"
               data-drag-id="${escapeHtml(g.id)}"`
                   : ""
               }${
                 canDropGroup
                   ? `
               data-drop-group-id="${escapeHtml(g.id)}"`
                   : ""
               }>
            <div class="group-tree-row-header">
              <div class="group-tree-row-title">
                ${
                  nameToggleAction
                    ? renderFolderToggle({
                        action: nameToggleAction,
                        folderId: g.id,
                        expanded: showLocations,
                        label: isCollapsibleRoot ? `groups and locations of ${g.name}` : `locations in ${g.name}`
                      })
                    : `<span class="group-tree-toggle-spacer" aria-hidden="true"></span>`
                }
                ${
                  isMaster
                    ? `<span style="color: var(--accent-cyan); font-size: 13px;">${uiIcon("globe", 13)}</span>`
                    : isForeign
                      ? `<span style="color: var(--text-dim); font-size: 12px;" title="Read-only (owned by another user)">${uiIcon("lock", 12)}</span>`
                      : canDragGroup
                        ? `<span style="cursor: grab; color: var(--accent-amber); font-size: 12px;">⠿</span>`
                        : ""
                }
                <span ${nameToggleAction ? `data-action="${nameToggleAction}" data-group-id="${escapeHtml(g.id)}" style="cursor: pointer;"` : ""}>${isMaster ? "" : `${uiIcon("folder", 13)} `}<strong>${escapeHtml(g.name)}</strong></span>
                ${ownLocations.length > 0 ? `<span class="group-tree-count">${locationCountLabel(ownLocations.length)}</span>` : ""}
                ${masterBadge}
                ${cyclicBadge}
              </div>

              <div style="display: flex; align-items: center; gap: 8px;">
                <button type="button"
                        style="white-space: nowrap; ${silenceBtnStyle}"
                        data-action="toggle-group-silence"
                        data-group-id="${escapeHtml(g.id)}"
                        data-silence-next="${!isSilenced}"
                        title="${escapeHtml(silenceBtnTitle)}">
                  ${isSilenced ? `${uiIcon("bellOff", 12)} Silenced` : `${uiIcon("bell", 12)} Active`}
                </button>
                ${
                  isForeign
                    ? `
                  <span style="font-size: var(--font-size-xs); color: var(--text-dim); padding: 2px 6px; border: 1px solid rgba(148,163,184,0.2); border-radius: 4px;" title="Owned by ${escapeHtml(g.ownerName || g.ownerUid)}">Read-only</span>
                `
                    : `
                <div class="group-menu-container" style="position: relative; display: inline-block;">
                  ${renderIconButton({
                    label: `Group actions for ${g.name}`,
                    title: "Group Actions",
                    className: "group-menu-btn",
                    icon: "⋮",
                    attrs: {
                      "data-action": "toggle-group-menu",
                      "data-group-id": g.id,
                      "aria-haspopup": "menu",
                      "aria-expanded": "false",
                      "aria-controls": `group-menu-${g.id}`
                    }
                  })}
                  <div id="group-menu-${escapeHtml(g.id)}" class="group-menu-dropdown" role="menu">
                    <button type="button" class="group-menu-item" role="menuitem" data-action="open-add-group-modal" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}">${uiIcon("plus", 12)} Add Subgroup</button>
                    ${
                      isMaster
                        ? ""
                        : `
                      <button type="button" class="group-menu-item" role="menuitem" data-action="open-add-facility-to-group" data-group-id="${escapeHtml(g.id)}">${uiIcon("building", 12)} Add Facility</button>
                      ${
                        isGroupEditMode
                          ? `<button type="button" class="group-menu-item" role="menuitem" data-action="open-move-hierarchy-modal" data-move-type="group" data-move-id="${escapeHtml(g.id)}" aria-label="Move ${escapeHtml(g.name)} to another group">${uiIcon("arrowLeftRight", 12)} Move to Group</button>`
                          : ""
                      }
                      ${g.parentId && !String(g.parentId).startsWith("root:") ? `<button type="button" class="group-menu-item" role="menuitem" data-action="move-group-to-root" data-group-id="${escapeHtml(g.id)}">${uiIcon("arrowUp", 12)} Move to Top Level</button>` : ""}
                      <button type="button" class="group-menu-item" role="menuitem" data-action="rename-group" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}">${uiIcon("edit", 12)} Rename</button>
                      <button type="button" class="group-menu-item danger" role="menuitem" data-action="delete-group" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}">${uiIcon("trash", 12)} Delete</button>
                    `
                    }
                  </div>
                </div>
                `
                }
              </div>
            </div>
          </div>
          ${showLocations ? renderLocationRows(ownLocations, g.id, indent + 1) : ""}
          ${isRootCollapsed ? "" : renderSubtree(scopeIndex, g.id, indent + 1)}
        </div>
      `;
      })
      .join("");
  }

  const myNonRootCount = myGroups.filter((g) => !isGroupMaster(g)).length;
  const myFacCount = (facilities || []).filter((f) => !myUid || !f.ownerUid || f.ownerUid === myUid).length;
  const myScopeIndex = buildScopeIndex(myGroups, { hideOwnRoot: true });
  const myTreeHtml = renderSubtree(myScopeIndex, null, 0);

  // Locations in the workspace itself rather than a folder sit at the top level, beside the folders
  const workspaceLocations = myRoot ? facilityIndex.facilitiesByGroupId.get(myRoot.id) || [] : [];
  const myTopLevelHtml = myTreeHtml + renderLocationRows(workspaceLocations, "", 0);

  let html = `
    <div class="locations-section-my" style="margin-bottom: 12px;">
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; margin-bottom: 8px; border-bottom: 1px solid rgba(56, 189, 248, 0.25);">
        <span style="font-weight: 700; font-size: 13px; color: var(--accent-cyan); letter-spacing: 0.3px;">${uiIcon("mapPin", 13)} My Locations</span>
        <span style="font-size: var(--font-size-xs); color: var(--text-dim);">${myNonRootCount} group${myNonRootCount === 1 ? "" : "s"} · ${locationCountLabel(myFacCount)}</span>
      </div>
      ${myTopLevelHtml || `<div style="padding: 8px 10px; color: var(--text-dim); font-size: 12px;">No groups created yet.</div>`}
    </div>
  `;

  if (otherGroups.length > 0) {
    const otherRoots = otherGroups.filter(isGroupMaster);
    const otherUserCount = otherRoots.length || new Set(otherGroups.map((g) => g.ownerUid).filter(Boolean)).size;
    const otherFacCount = (facilities || []).filter((f) => myUid && f.ownerUid && f.ownerUid !== myUid).length;
    const otherTreeHtml = otherUsersSectionExpanded
      ? renderSubtree(buildScopeIndex(otherGroups, { hideOwnRoot: false }), null, 0)
      : "";

    html += `
      <div class="locations-section-other" style="margin-top: 12px; border-top: 1px solid var(--bg-border); padding-top: 12px;">
        <button type="button"
                data-action="toggle-other-users-section"
                aria-expanded="${otherUsersSectionExpanded}"
                style="width: 100%; display: flex; align-items: center; justify-content: space-between; background: rgba(15, 23, 42, 0.45); border: 1px solid var(--bg-border); border-radius: 6px; padding: 8px 12px; color: var(--text-main); cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 700;">
          <span>${otherUsersSectionExpanded ? uiIcon("chevronDown", 12) : uiIcon("chevronRight", 12)} ${uiIcon("users", 13)} Other Users</span>
          <span style="font-size: var(--font-size-xs); font-weight: 500; color: var(--text-dim);">${otherUserCount} user${otherUserCount === 1 ? "" : "s"} · ${locationCountLabel(otherFacCount)}</span>
        </button>
        ${otherUsersSectionExpanded ? `<div style="margin-top: 8px;">${otherTreeHtml}</div>` : ""}
      </div>
    `;
  }

  const unrendered = myGroups.filter((g) => !visitedRendered.has(g.id));
  if (unrendered.length > 0) {
    html += `
      <div style="margin-top: 16px; padding-top: 12px; border-top: 1px dashed var(--accent-red);">
        <strong style="color: var(--accent-red-light); font-size: 12px;">${uiIcon("alert", 12)} Disconnected Island Groups (Trapped in Cycle):</strong>
        ${unrendered
          .map(
            (g) => `
          <div style="margin-left: 8px; padding: 4px 0; display: flex; align-items: center; justify-content: space-between;">
            <div>
              ${uiIcon("folder", 12)} <strong>${escapeHtml(g.name)}</strong> <span style="color: var(--text-dim);">(${escapeHtml(g.id)} -> parent: ${escapeHtml(g.parentId)})</span>
              <span style="background: rgba(239,68,68,0.25); border: 1px solid var(--accent-red); color: var(--urgency-extreme-soft-fg); font-size: var(--font-size-xs); font-weight: 700; padding: 2px 6px; border-radius: 4px; margin-left: 8px;">${uiIcon("alert", 11)} ${escapeHtml(g.cycleMessage || "Circular Loop")}</span>
            </div>
            <button type="button" data-action="delete-group" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}" style="padding: 1px 6px; font-size: var(--font-size-xs); margin-left: 8px;">Delete</button>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  const ungrouped = facilityIndex.ungroupedFacilities;
  if (ungrouped.length > 0) {
    const expanded = expandedLocationFolderIds.has(UNGROUPED_FOLDER_ID);
    html += `
      <div class="locations-section-ungrouped">
        <div class="group-tree-row">
          <div class="group-tree-row-header">
            <div class="group-tree-row-title">
              ${renderFolderToggle({
                action: "toggle-group-locations",
                folderId: UNGROUPED_FOLDER_ID,
                expanded,
                label: "locations that are not in a group"
              })}
              <span data-action="toggle-group-locations" data-group-id="${UNGROUPED_FOLDER_ID}" style="cursor: pointer;"><strong>Not in a group</strong></span>
              <span class="group-tree-count">${locationCountLabel(ungrouped.length)}</span>
            </div>
            ${isGroupEditMode ? `<span class="facility-in-group-note">Drag into a group or use Move</span>` : ""}
          </div>
        </div>
        ${expanded ? renderLocationRows(ungrouped, "", 1) : ""}
      </div>
    `;
  }

  return warningBanner + html;
}

export function openAddGroupModal(parentId = null, parentName = null) {
  const modal = document.getElementById("modal-add-group");
  const parentIdInput = document.getElementById("add-group-parent-id");
  const parentBanner = document.getElementById("add-group-parent-banner");
  const parentNameEl = document.getElementById("add-group-parent-name");
  const titleEl = document.getElementById("add-group-modal-title");
  const nameInput = document.getElementById("add-group-name-input");
  if (!modal) return;

  if (parentIdInput) parentIdInput.value = parentId || "";
  if (parentId && parentName) {
    if (titleEl) titleEl.innerHTML = `${uiIcon("plus", 16)} Add Subgroup`;
    if (parentBanner) parentBanner.style.display = "block";
    if (parentNameEl) parentNameEl.textContent = parentName;
  } else {
    if (titleEl) titleEl.innerHTML = `${uiIcon("plus", 16)} Add Group`;
    if (parentBanner) parentBanner.style.display = "none";
  }

  if (nameInput) {
    nameInput.value = "";
  }
  clearFormErrors(document.getElementById("form-add-group"));
  openModal(modal, {
    initialFocus: nameInput,
    onClose: () => {
      clearFormErrors(document.getElementById("form-add-group"));
    }
  });
}

export function closeAddGroupModal() {
  clearFormErrors(document.getElementById("form-add-group"));
  closeModal("modal-add-group");
}

export function getValidMoveDestinations(itemType, itemId, groupsList = stagedGroups, currentUser = state.currentUser) {
  const destinations = [
    {
      id: "",
      label: itemType === "group" ? "Top Level (No Parent Group)" : "Ungrouped (Not in a group)",
      depth: 0
    }
  ];

  const allGroups = Array.isArray(groupsList) ? groupsList : [];
  const eligible = allGroups.filter((g) => {
    if (!g?.id) return false;
    if (isGroupMasterNode(g)) return false;
    if (g.isCyclic) return false;
    if (isForeignItemForUser(g, currentUser)) return false;
    if (itemType === "group") {
      if (g.id === itemId) return false;
      if (isGroupDescendant(allGroups, g.id, itemId)) return false;
    }
    return true;
  });

  const eligibleIdSet = new Set(eligible.map((g) => g.id));
  const childrenByParent = new Map();
  const roots = [];

  for (const g of eligible) {
    if (!g.parentId || !eligibleIdSet.has(g.parentId)) {
      roots.push(g);
    } else {
      let siblings = childrenByParent.get(g.parentId);
      if (!siblings) {
        siblings = [];
        childrenByParent.set(g.parentId, siblings);
      }
      siblings.push(g);
    }
  }

  const sortAlpha = (list) =>
    [...list].sort((a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
    );
  const visited = new Set();

  function visit(list, depth, pathPrefix) {
    for (const g of sortAlpha(list)) {
      if (visited.has(g.id)) continue;
      visited.add(g.id);
      const label = pathPrefix ? `${pathPrefix} / ${g.name}` : g.name;
      destinations.push({ id: g.id, label, depth });
      const children = childrenByParent.get(g.id);
      if (children && children.length > 0) {
        visit(children, depth + 1, label);
      }
    }
  }

  visit(roots, 0, "");
  return destinations;
}

export function resolveDirectHierarchyMove(
  itemType,
  itemId,
  targetParentId,
  groupsList = stagedGroups,
  facilitiesList = stagedFacilities,
  currentUser = state.currentUser
) {
  if (!itemType || !itemId) {
    return { valid: false, reason: "no-item" };
  }

  const allGroups = Array.isArray(groupsList) ? groupsList : [];
  const allFacilities = Array.isArray(facilitiesList) ? facilitiesList : [];

  if (itemType === "group") {
    const srcGroup = allGroups.find((g) => g.id === itemId);
    if (!srcGroup || isGroupMasterNode(srcGroup) || isForeignItemForUser(srcGroup, currentUser)) {
      return { valid: false, reason: "readonly" };
    }
  } else if (itemType === "facility") {
    const fac = allFacilities.find((f) => f.id === itemId);
    if (!fac || isForeignItemForUser(fac, currentUser)) {
      return { valid: false, reason: "readonly" };
    }
  } else {
    return { valid: false, reason: "invalid-type" };
  }

  const normalizedTargetId = targetParentId ? String(targetParentId) : null;
  if (!normalizedTargetId) {
    return {
      valid: true,
      targetParentId: null,
      targetParentName: null,
      depth: 0,
      slot: "below",
      isNestTarget: false
    };
  }

  const targetGroup = allGroups.find((g) => g.id === normalizedTargetId);
  if (!targetGroup || isGroupMasterNode(targetGroup)) {
    return { valid: false, reason: "invalid-target" };
  }
  if (isForeignItemForUser(targetGroup, currentUser)) {
    return { valid: false, reason: "foreign" };
  }
  if (itemType === "group") {
    if (normalizedTargetId === itemId) {
      return { valid: false, reason: "self" };
    }
    if (isGroupDescendant(allGroups, normalizedTargetId, itemId)) {
      return { valid: false, reason: "cycle" };
    }
  }

  return {
    valid: true,
    targetParentId: targetGroup.id,
    targetParentName: targetGroup.name,
    depth: 1,
    slot: "onto",
    isNestTarget: true
  };
}

export function openMoveHierarchyModal(itemType, itemId, { triggerEl = null } = {}) {
  if (!isGroupEditMode) return false;
  if (itemType !== "group" && itemType !== "facility") return false;

  const modal = document.getElementById("modal-move-hierarchy");
  const titleEl = document.getElementById("move-hierarchy-modal-title");
  const summaryEl = document.getElementById("move-hierarchy-item-summary");
  const typeInput = document.getElementById("move-hierarchy-item-type");
  const idInput = document.getElementById("move-hierarchy-item-id");
  const selectEl = document.getElementById("move-hierarchy-destination-select");
  if (!modal || !selectEl) return false;

  let itemName = "";
  let currentDestinationId = "";

  if (itemType === "group") {
    const srcGroup = stagedGroups.find((g) => g.id === itemId);
    if (!srcGroup || isGroupMasterNode(srcGroup) || isForeignItemForUser(srcGroup)) return false;
    itemName = srcGroup.name || srcGroup.id;
    currentDestinationId =
      srcGroup.parentId && !String(srcGroup.parentId).startsWith("root:") ? String(srcGroup.parentId) : "";
  } else {
    const fac = stagedFacilities.find((f) => f.id === itemId);
    if (!fac || isForeignItemForUser(fac)) return false;
    itemName = fac.name || fac.id;
    const directMatch = stagedGroups.find(
      (g) => g.id === fac.groupId && !isGroupMasterNode(g) && !isForeignItemForUser(g)
    );
    const matchedGroup =
      directMatch ||
      stagedGroups.find((g) => !isGroupMasterNode(g) && !isForeignItemForUser(g) && facilityMatchesGroup(fac, g));
    currentDestinationId = matchedGroup ? matchedGroup.id : "";
  }

  // If triggered from inside a group dropdown menu, close menus and focus the visible menu button
  // so modal.js restores focus to a visible control when the modal is dismissed.
  const menuBtn = triggerEl?.closest?.(".group-menu-container")?.querySelector?.(".group-menu-btn") || null;
  hideGroupMenus();
  if (menuBtn && typeof menuBtn.focus === "function") {
    menuBtn.focus();
  } else if (triggerEl && typeof triggerEl.focus === "function") {
    triggerEl.focus();
  }

  const destinations = getValidMoveDestinations(itemType, itemId, stagedGroups, state.currentUser);
  const validDestIds = new Set(destinations.map((d) => d.id));
  const selectedId = validDestIds.has(currentDestinationId) ? currentDestinationId : "";

  if (typeInput) typeInput.value = itemType;
  if (idInput) idInput.value = itemId;
  if (titleEl) {
    titleEl.textContent = itemType === "group" ? "Move Group" : "Move Location";
  }
  if (summaryEl) {
    summaryEl.textContent = itemType === "group" ? `Moving group: ${itemName}` : `Moving location: ${itemName}`;
  }

  selectEl.innerHTML = destinations
    .map(
      (dest) =>
        `<option value="${escapeHtml(dest.id)}"${dest.id === selectedId ? " selected" : ""}>${escapeHtml(dest.label)}</option>`
    )
    .join("");
  selectEl.value = selectedId;

  openModal(modal, { initialFocus: selectEl });
  return true;
}

export function closeMoveHierarchyModal() {
  return closeModal("modal-move-hierarchy");
}

function focusMovedTreeItem(itemType, itemId) {
  const container = document.getElementById("groups-tree-container");
  if (!container || typeof container.querySelectorAll !== "function") return;

  if (itemType === "facility") {
    const btn = Array.from(
      container.querySelectorAll('button[data-action="open-move-hierarchy-modal"][data-move-type="facility"]')
    ).find((el) => el.dataset?.moveId === itemId);
    btn?.focus?.();
  } else if (itemType === "group") {
    const btn = Array.from(container.querySelectorAll('button[data-action="toggle-group-menu"]')).find(
      (el) => el.dataset?.groupId === itemId
    );
    btn?.focus?.();
  }
}

export function submitMoveHierarchyModal(e) {
  if (e) e.preventDefault();
  if (!isGroupEditMode) {
    closeMoveHierarchyModal();
    return false;
  }

  const typeInput = document.getElementById("move-hierarchy-item-type");
  const idInput = document.getElementById("move-hierarchy-item-id");
  const selectEl = document.getElementById("move-hierarchy-destination-select");

  const itemType = typeInput?.value || "";
  const itemId = idInput?.value || "";
  const targetParentId = selectEl?.value || null;

  const itemName =
    itemType === "group"
      ? stagedGroups.find((g) => g.id === itemId)?.name || itemId
      : stagedFacilities.find((f) => f.id === itemId)?.name || itemId;

  const prevParentId =
    itemType === "group"
      ? stagedGroups.find((g) => g.id === itemId)?.parentId || null
      : stagedFacilities.find((f) => f.id === itemId)?.groupId || null;

  const resolution = resolveDirectHierarchyMove(
    itemType,
    itemId,
    targetParentId,
    stagedGroups,
    stagedFacilities,
    state.currentUser
  );

  const applied = applyStagedHierarchyDrop(itemType, itemId, resolution);
  closeMoveHierarchyModal();

  if (applied) {
    const changed = (prevParentId || null) !== (resolution.targetParentId || null);
    if (changed) {
      const destLabel = resolution.targetParentName || (itemType === "group" ? "Top Level" : "Ungrouped");
      showToast(`Staged move of "${itemName}" to ${destLabel}. Click Save Changes to apply.`, "success");
      focusMovedTreeItem(itemType, itemId);
    }
  }
  return applied;
}

export async function submitAddGroupModal(e) {
  if (e) e.preventDefault();
  const nameInput = document.getElementById("add-group-name-input");
  const parentIdInput = document.getElementById("add-group-parent-id");
  const name = (nameInput?.value || "").trim();
  const parentId = parentIdInput?.value || null;
  if (!name) {
    setFieldError(
      nameInput,
      "Enter a group name (for example, Upstate Region or Coastal Ops). Names cannot be blank or spaces only.",
      { focus: true }
    );
    return;
  }
  clearFieldError(nameInput);

  const id = `grp_${Math.random().toString(36).substring(2, 8)}`;
  try {
    await apiRequest("/api/groups", {
      method: "POST",
      body: { id, name, parentId }
    });
    closeAddGroupModal();
    showToast(`Group "${name}" created successfully`, "success");
    await loadAdminGroups();
  } catch (err) {
    const errMsg = `Failed to create group: ${formatApiError(err)}`;
    setFieldError(nameInput, errMsg, { focus: true });
    showToast(errMsg, "error");
  }
}

export async function moveGroupToRoot(groupId) {
  const groupsList = isGroupEditMode ? stagedGroups : state.currentGroups;
  const g = groupsList.find((item) => item.id === groupId);
  if (!g) return;
  if (isGroupEditMode) {
    g.parentId = null;
    isGroupDirty = true;
    renderCurrentGroupTree();
  } else {
    try {
      await apiRequest("/api/groups", {
        method: "POST",
        body: { id: g.id, name: g.name, parentId: null }
      });
      await loadAdminGroups();
    } catch (err) {
      showToast(`Failed to move group: ${formatApiError(err)}`, "error");
      return;
    }
  }
  showToast(`Moved "${g.name}" to Root level`, "success");
}

export async function toggleGroupSilence(groupId, silenced) {
  try {
    const data =
      (await apiRequest(`/api/me/groups/${encodeURIComponent(groupId)}/silence`, {
        method: "POST",
        body: { silenced: Boolean(silenced) }
      })) || {};
    if (state.currentUser?.prefs) {
      state.currentUser.prefs.silencedGroupIds = data.silencedGroupIds || [];
      state.currentUser.prefs.enabledExternalGroupIds = data.enabledExternalGroupIds || [];
    }
    showToast(silenced ? "Group silenced for your account only" : "Group alerts & map pins active", "success");
    await loadAdminGroups();
    if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
    if (typeof window.loadAdminFacilities === "function") await window.loadAdminFacilities();
    if (typeof window.loadActiveAlerts === "function") await window.loadActiveAlerts();
  } catch (err) {
    showToast(`Failed to toggle silence: ${formatApiError(err, "Failed to update group silence state")}`, "error");
  }
}

export async function deleteGroupPrompt(groupId, groupName) {
  const nonRootGroups = (state.currentGroups || []).filter((g) => !g.isMasterRoot && !String(g.id).startsWith("root:"));
  if (nonRootGroups.length <= 1) {
    showToast("Cannot delete the last remaining group — every location must belong to a group.", "warning");
    return;
  }
  const ok = await showConfirmDialog({
    title: "Delete Group",
    message: `Delete group "${groupName}"? Facilities and child groups will automatically reassign to its parent or workspace default group.`,
    confirmLabel: "Delete Group",
    danger: true
  });
  if (!ok) return;

  try {
    await apiRequest(`/api/groups/${encodeURIComponent(groupId)}`, {
      method: "DELETE"
    });
  } catch (err) {
    showToast(formatApiError(err, "Failed to delete group"), "error");
    return;
  }
  showToast(`Deleted group "${groupName}".`, "success");
  await loadAdminGroups();
  if (typeof window.loadFacilitiesOnMap === "function") await window.loadFacilitiesOnMap();
  if (typeof window.loadAdminFacilities === "function") await window.loadAdminFacilities();
}

if (typeof window !== "undefined") {
  window.toggleGroupEditMode = toggleGroupEditMode;
  window.cancelGroupEditMode = cancelGroupEditMode;
  window.saveStagedGroups = saveStagedGroups;
  window.loadAdminGroups = loadAdminGroups;
  window.openAddGroupModal = openAddGroupModal;
  window.closeAddGroupModal = closeAddGroupModal;
  window.submitAddGroupModal = submitAddGroupModal;
  window.openMoveHierarchyModal = openMoveHierarchyModal;
  window.closeMoveHierarchyModal = closeMoveHierarchyModal;
  window.submitMoveHierarchyModal = submitMoveHierarchyModal;
  window.renderCurrentGroupTree = renderCurrentGroupTree;
}
