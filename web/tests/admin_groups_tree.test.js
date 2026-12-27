// web/tests/admin_groups_tree.test.js
// Unit tests for pre-indexed admin group tree rendering and facility save
// diffing in web/src/admin/groups.js.
// Wall-clock scaling benchmarks live in web/tests/admin_groups_tree.bench.js.

import test from "node:test";
import assert from "node:assert/strict";
import { installAdminGroupsTestGlobals } from "./admin_groups_tree.helpers.js";

installAdminGroupsTestGlobals();

const { state } = await import("../src/core/state.js");
const { escapeHtml } = await import("../src/core/utils.js");
const groupsMod = await import("../src/admin/groups.js");
const {
  facilityMatchesGroup,
  renderGroupTreeHtml,
  diffStagedFacilities,
  saveStagedGroups,
  toggleShowGroupFacilities,
  toggleGroupEditMode,
  toggleOtherUsersSection,
  toggleUserRootCollapse,
  resolveHierarchyDropTarget,
  onGroupDragStart,
  onFacilityDragStart,
  onGroupDrop,
  onTouchDragStart,
  onTouchDragMove,
  onTouchDragEnd
} = groupsMod;

// ---------------------------------------------------------------------------
// Reference O(G^2 + G*F) renderer (pre-optimization algorithm) for exact
// byte-for-byte HTML equivalence verification
// ---------------------------------------------------------------------------
function referenceRenderGroupTreeHtml(
  groups,
  facilities = [],
  {
    showGroupFacilities = false,
    isEditMode = false,
    otherUsersSectionExpanded = false,
    expandedOtherRootIds = new Set(),
    currentUser = state.currentUser
  } = {}
) {
  if (!groups || groups.length === 0) return "<span style='color: var(--text-dim);'>No groups created yet.</span>";

  const cyclicGroups = groups.filter((g) => g.isCyclic);
  let warningBanner = "";
  if (cyclicGroups.length > 0) {
    warningBanner = `
      <div style="background: rgba(239, 68, 68, 0.15); border: 1px solid var(--accent-red); border-radius: 6px; padding: 12px; margin-bottom: 16px; color: var(--urgency-extreme-soft-fg);">
        <strong>⚠️ Corrupted Group Hierarchy Detected:</strong> ${cyclicGroups.length} group(s) have circular parent loops. Please delete or reassign them below to restore valid tree hierarchy.
      </div>
    `;
  }

  const visitedRendered = new Set();
  const myUid = currentUser?.uid || null;
  const isGroupMaster = (g) => Boolean(g.isMasterRoot || g.isUserRoot || String(g.id).startsWith("root:"));
  const isGroupForeign = (g) => Boolean(myUid && g.ownerUid && g.ownerUid !== myUid);

  const myGroups = groups.filter((g) => !isGroupForeign(g));
  const otherGroups = groups.filter((g) => isGroupForeign(g));
  const myRoot = myGroups.find(isGroupMaster) || null;
  if (myRoot) visitedRendered.add(myRoot.id);

  let groupRowIndex = 0;

  function renderSubtree(scopeGroups, parentId, indent, { hideOwnRoot = false } = {}) {
    const scopeIdSet = new Set(scopeGroups.map((g) => g.id));
    const children = scopeGroups
      .filter((g) => {
        if (visitedRendered.has(g.id)) return false;
        if (hideOwnRoot && isGroupMaster(g)) return false;
        if (parentId === null) {
          if (hideOwnRoot && myRoot && g.parentId === myRoot.id) return true;
          return !g.parentId || (!scopeIdSet.has(g.parentId) && !g.isCyclic);
        }
        return g.parentId === parentId;
      })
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
        const isForeign = Boolean(!currentUser?.isSysAdmin && isGroupForeign(g));
        const isCollapsibleRoot = Boolean(isMaster && isGroupForeign(g));
        const isRootCollapsed = isCollapsibleRoot && !expandedOtherRootIds.has(g.id);
        const isSilenced = Boolean(g.isSilenced);
        const isInheritedSilence = isSilenced && !g.isDirectlySilenced;

        const cyclicBadge = g.isCyclic
          ? `<span style="background: rgba(239,68,68,0.25); border: 1px solid var(--accent-red); color: var(--urgency-extreme-soft-fg); font-size: var(--font-size-xs); font-weight: 700; padding: 2px 6px; border-radius: 4px; margin-left: 8px;">⚠️ CIRCLE: ${escapeHtml(g.cycleMessage)}</span>`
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
          ? "background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.45); color: var(--accent-amber-light); font-size: var(--font-size-xs); padding: 2px 8px; border-radius: 999px; cursor: pointer; font-weight: 600;"
          : "background: rgba(34, 197, 94, 0.12); border: 1px solid rgba(34, 197, 94, 0.35); color: var(--accent-green-light); font-size: var(--font-size-xs); padding: 2px 8px; border-radius: 999px; cursor: pointer; font-weight: 600;";

        let facilitiesHtml = "";
        if (showGroupFacilities && !isMaster) {
          const facsInGroup = (facilities || [])
            .filter((f) => facilityMatchesGroup(f, g))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

          if (facsInGroup.length > 0) {
            facilitiesHtml = `
            <div style="margin-left: ${(indent + 1) * 20}px; margin-top: 2px; margin-bottom: 4px;">
              ${facsInGroup
                .map((f) => {
                  const isFacForeign = Boolean(
                    !currentUser?.isSysAdmin && f.ownerUid && currentUser?.uid && f.ownerUid !== currentUser.uid
                  );
                  const canDragFac = isEditMode && !isFacForeign;
                  return `
                <div class="facility-in-group-row"
                     data-parent-group-id="${escapeHtml(g.id)}"
                     data-facility-depth="${indent + 1}"${isFacForeign ? ` data-foreign="true"` : ""}
                     draggable="${canDragFac ? "true" : "false"}"${
                       canDragFac
                         ? `
                     data-drag-type="facility"
                     data-drag-id="${escapeHtml(f.id)}"`
                         : ""
                     }>
                  ${canDragFac ? `<span style="cursor: grab; color: var(--accent-amber); font-size: 12px;">⠿</span>` : ""}
                  <span>🏢 ${escapeHtml(f.name)}</span>
                  <span style="color: var(--text-dim); font-size: var(--font-size-xs);">(${escapeHtml(f.id)})</span>
                  ${
                    isFacForeign
                      ? `<span style="font-size: var(--font-size-xs); color: var(--text-dim); margin-left: auto;">🔒 Read-only</span>`
                      : ""
                  }
                </div>
              `;
                })
                .join("")}
            </div>
          `;
          }
        }

        const canDragGroup = isEditMode && !isMaster && !isForeign;
        const canDropGroup = isEditMode && !isForeign;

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
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                ${
                  isCollapsibleRoot
                    ? `<button type="button" data-action="toggle-user-root-collapse" data-group-id="${escapeHtml(g.id)}" style="background: none; border: none; color: var(--accent-cyan); cursor: pointer; font-size: var(--font-size-xs); padding: 0 4px;" title="${isRootCollapsed ? "Expand user groups & locations" : "Collapse user groups & locations"}">${isRootCollapsed ? "▶" : "▼"}</button>`
                    : ""
                }
                ${
                  isMaster
                    ? `<span style="color: var(--accent-cyan); font-size: 13px;">🌐</span>`
                    : isForeign
                      ? `<span style="color: var(--text-dim); font-size: 12px;" title="Read-only (owned by another user)">🔒</span>`
                      : canDragGroup
                        ? `<span style="cursor: grab; color: var(--accent-amber); font-size: 12px;">⠿</span>`
                        : ""
                }
                <span ${isCollapsibleRoot ? `data-action="toggle-user-root-collapse" data-group-id="${escapeHtml(g.id)}" style="cursor: pointer;"` : ""}>${isMaster ? "" : "📁 "}<strong>${escapeHtml(g.name)}</strong></span>
                ${masterBadge}
                ${cyclicBadge}
              </div>

              <div style="display: flex; align-items: center; gap: 8px;">
                <button type="button"
                        style="${silenceBtnStyle}"
                        data-action="toggle-group-silence"
                        data-group-id="${escapeHtml(g.id)}"
                        data-silence-next="${!isSilenced}"
                        title="${escapeHtml(silenceBtnTitle)}">
                  ${isSilenced ? "🔕 Silenced" : "🔔 Active"}
                </button>
                ${
                  isForeign
                    ? `
                  <span style="font-size: var(--font-size-xs); color: var(--text-dim); padding: 2px 6px; border: 1px solid rgba(148,163,184,0.2); border-radius: 4px;" title="Owned by ${escapeHtml(g.ownerName || g.ownerUid)}">Read-only</span>
                `
                    : `
                <div class="group-menu-container" style="position: relative; display: inline-block;">
                  <button type="button" class="group-menu-btn" data-action="toggle-group-menu" data-group-id="${escapeHtml(g.id)}" title="Group Actions">⋮</button>
                  <div id="group-menu-${escapeHtml(g.id)}" class="group-menu-dropdown">
                    <button type="button" class="group-menu-item" data-action="open-add-group-modal" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}">➕ Add Subgroup</button>
                    ${
                      isMaster
                        ? ""
                        : `
                      <button type="button" class="group-menu-item" data-action="open-add-facility-to-group" data-group-id="${escapeHtml(g.id)}">🏢 Add Facility</button>
                      ${g.parentId && !String(g.parentId).startsWith("root:") ? `<button type="button" class="group-menu-item" data-action="move-group-to-root" data-group-id="${escapeHtml(g.id)}">⬆️ Move to Top Level</button>` : ""}
                      <button type="button" class="group-menu-item" data-action="rename-group" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}">✏️ Rename</button>
                      <button type="button" class="group-menu-item danger" data-action="delete-group" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}">🗑️ Delete</button>
                    `
                    }
                  </div>
                </div>
                `
                }
              </div>
            </div>

            ${facilitiesHtml}
          </div>
          ${isRootCollapsed ? "" : renderSubtree(scopeGroups, g.id, indent + 1)}
        </div>
      `;
      })
      .join("");
  }

  const myNonRootCount = myGroups.filter((g) => !isGroupMaster(g)).length;
  const myFacCount = (facilities || []).filter((f) => !myUid || !f.ownerUid || f.ownerUid === myUid).length;
  const myTreeHtml = renderSubtree(myGroups, null, 0, { hideOwnRoot: true });

  let html = `
    <div class="locations-section-my" style="margin-bottom: 12px;">
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; margin-bottom: 8px; border-bottom: 1px solid rgba(56, 189, 248, 0.25);">
        <span style="font-weight: 700; font-size: 13px; color: var(--accent-cyan); letter-spacing: 0.3px;">📍 My Locations</span>
        <span style="font-size: var(--font-size-xs); color: var(--text-dim);">${myNonRootCount} group${myNonRootCount === 1 ? "" : "s"} · ${myFacCount} location${myFacCount === 1 ? "" : "s"}</span>
      </div>
      ${myTreeHtml || `<div style="padding: 8px 10px; color: var(--text-dim); font-size: 12px;">No groups created yet.</div>`}
    </div>
  `;

  if (otherGroups.length > 0) {
    const otherRoots = otherGroups.filter(isGroupMaster);
    const otherUserCount = otherRoots.length || new Set(otherGroups.map((g) => g.ownerUid).filter(Boolean)).size;
    const otherFacCount = (facilities || []).filter((f) => myUid && f.ownerUid && f.ownerUid !== myUid).length;
    const otherTreeHtml = otherUsersSectionExpanded ? renderSubtree(otherGroups, null, 0) : "";

    html += `
      <div class="locations-section-other" style="margin-top: 12px; border-top: 1px solid var(--bg-border); padding-top: 12px;">
        <button type="button"
                data-action="toggle-other-users-section"
                style="width: 100%; display: flex; align-items: center; justify-content: space-between; background: rgba(15, 23, 42, 0.45); border: 1px solid var(--bg-border); border-radius: 6px; padding: 8px 12px; color: var(--text-main); cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 700;">
          <span>${otherUsersSectionExpanded ? "▼" : "▶"} 👥 Other Users</span>
          <span style="font-size: var(--font-size-xs); font-weight: 500; color: var(--text-dim);">${otherUserCount} user${otherUserCount === 1 ? "" : "s"} · ${otherFacCount} location${otherFacCount === 1 ? "" : "s"}</span>
        </button>
        ${otherUsersSectionExpanded ? `<div style="margin-top: 8px;">${otherTreeHtml}</div>` : ""}
      </div>
    `;
  }

  const unrendered = myGroups.filter((g) => !visitedRendered.has(g.id));
  if (unrendered.length > 0) {
    html += `
      <div style="margin-top: 16px; padding-top: 12px; border-top: 1px dashed var(--accent-red);">
        <strong style="color: var(--accent-red-light); font-size: 12px;">⚠️ Disconnected Island Groups (Trapped in Cycle):</strong>
        ${unrendered
          .map(
            (g) => `
          <div style="margin-left: 8px; padding: 4px 0; display: flex; align-items: center; justify-content: space-between;">
            <div>
              📁 <strong>${escapeHtml(g.name)}</strong> <span style="color: var(--text-dim);">(${escapeHtml(g.id)} -> parent: ${escapeHtml(g.parentId)})</span>
              <span style="background: rgba(239,68,68,0.25); border: 1px solid var(--accent-red); color: var(--urgency-extreme-soft-fg); font-size: var(--font-size-xs); font-weight: 700; padding: 2px 6px; border-radius: 4px; margin-left: 8px;">⚠️ ${escapeHtml(g.cycleMessage || "Circular Loop")}</span>
            </div>
            <button type="button" data-action="delete-group" data-group-id="${escapeHtml(g.id)}" data-group-name="${escapeHtml(g.name)}" style="padding: 1px 6px; font-size: var(--font-size-xs); margin-left: 8px;">Delete</button>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  if (showGroupFacilities) {
    const ungroupedFacs = (facilities || [])
      .filter((f) => !groups.some((g) => facilityMatchesGroup(f, g)))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

    if (ungroupedFacs.length > 0) {
      html += `
        <div style="margin-top: 16px; padding-top: 10px; border-top: 1px dashed var(--bg-border);">
          <strong style="color: var(--text-muted); font-size: var(--font-size-xs);">🏢 Ungrouped Facilities (${ungroupedFacs.length}):</strong>
          <div style="margin-left: 8px; margin-top: 4px;">
            ${ungroupedFacs
              .map((f) => {
                const isFacForeign = Boolean(
                  !currentUser?.isSysAdmin && f.ownerUid && currentUser?.uid && f.ownerUid !== currentUser.uid
                );
                const canDragFac = isEditMode && !isFacForeign;
                return `
              <div class="facility-in-group-row"
                   data-parent-group-id=""
                   data-facility-depth="0"${isFacForeign ? ` data-foreign="true"` : ""}
                   draggable="${canDragFac ? "true" : "false"}"${
                     canDragFac
                       ? `
                   data-drag-type="facility"
                   data-drag-id="${escapeHtml(f.id)}"`
                       : ""
                   }>
                ${canDragFac ? `<span style="cursor: grab; color: var(--accent-amber); font-size: 12px;">⠿</span>` : ""}
                <span>🏢 ${escapeHtml(f.name)}</span>
                <span style="color: var(--text-dim); font-size: var(--font-size-xs);">(${escapeHtml(f.id)})</span>
                ${canDragFac ? `<span style="font-size: var(--font-size-xs); color: var(--accent-amber); margin-left: auto;">⠿ Drag into group</span>` : isFacForeign ? `<span style="font-size: var(--font-size-xs); color: var(--text-dim); margin-left: auto;">🔒 Read-only</span>` : ""}
              </div>
            `;
              })
              .join("")}
          </div>
        </div>
      `;
    }
  }

  return warningBanner + html;
}

function buildComplexFixture() {
  const groups = [
    // Own master root + nested hierarchy
    { id: "root:u1", name: "User One Workspace", parentId: null, isMasterRoot: true, ownerUid: "u1" },
    { id: "grp_columbia", name: "02.03.08 - Columbia SC", parentId: "root:u1", ownerUid: "u1" },
    {
      id: "grp_multiword",
      name: "Region 1 - North",
      parentId: "grp_columbia",
      ownerUid: "u1",
      isSilenced: true,
      isDirectlySilenced: true
    },
    {
      id: "grp_hyphen",
      name: "US-East - Ops",
      parentId: "grp_columbia",
      ownerUid: "u1",
      isSilenced: true,
      isDirectlySilenced: false
    },
    { id: "grp_plain", name: "Alpha", parentId: "root:u1", ownerUid: "u1" },
    { id: "grp_dup_prefix", name: "02.03.08 - Backup Site", parentId: "grp_plain", ownerUid: "u1" },
    // Orphan parent outside scope (should appear at top-level because !isCyclic)
    { id: "grp_orphan", name: "Orphan Branch", parentId: "missing_parent", ownerUid: "u1" },
    // Cyclic island (trapped in cycle -> rendered in disconnected islands section)
    { id: "cyc_a", name: "Cycle A", parentId: "cyc_b", isCyclic: true, cycleMessage: "A -> B -> A", ownerUid: "u1" },
    { id: "cyc_b", name: "Cycle B", parentId: "cyc_a", isCyclic: true, cycleMessage: "B -> A -> B", ownerUid: "u1" },
    // Foreign user's workspace
    {
      id: "root:u2",
      name: "User Two Workspace",
      parentId: null,
      isUserRoot: true,
      ownerUid: "u2",
      ownerName: "User Two"
    },
    { id: "grp_u2_west", name: "09.01 - West Ops", parentId: "root:u2", ownerUid: "u2", ownerName: "User Two" }
  ];

  const facilities = [
    // Exact ID match (case-insensitive & padded)
    { id: "fac_id", name: "Zeta Exact ID", groupId: "  GRP_PLAIN  ", ownerUid: "u1" },
    // Exact name match via f.group fallback
    { id: "fac_name", name: "Alpha Exact Name", groupId: "", group: "alpha", ownerUid: "u1" },
    // Dash-prefix exact, space-suffixed, and hyphen-suffixed matches (matches BOTH grp_columbia and grp_dup_prefix)
    { id: "fac_prefix_exact", name: "Columbia Prefix Exact", groupId: "02.03.08", ownerUid: "u1" },
    { id: "fac_prefix_space", name: "Columbia Prefix Space", groupId: "02.03.08 Downtown", ownerUid: "u1" },
    { id: "fac_prefix_dash", name: "Columbia Prefix Dash", groupId: "02.03.08-Annex", ownerUid: "u1" },
    // Multi-word dash-prefix match
    { id: "fac_multi_space", name: "Region 1 East Plant", groupId: "Region 1 East", ownerUid: "u1" },
    { id: "fac_multi_dash", name: "Region 1-South Plant", groupId: "Region 1-South", ownerUid: "u1" },
    // Hyphenated dash-prefix match
    { id: "fac_hyphen_dash", name: "US-East-2 Hub", groupId: "US-East-2", ownerUid: "u1" },
    // fg containing " - " matching group id and non-dash group name
    { id: "fac_fg_dash_id", name: "Dash To Group ID", groupId: "grp_orphan - Annex", ownerUid: "u1" },
    { id: "fac_fg_dash_name", name: "Dash To Plain Name", groupId: "Alpha - Satellite", ownerUid: "u1" },
    // Facility matching master root (must NOT appear in ungroupedFacilities even though master roots don't render facilities)
    { id: "fac_master", name: "Master Root Facility", groupId: "root:u1", ownerUid: "u1" },
    // Foreign facility
    { id: "fac_foreign", name: "Foreign West Site", groupId: "09.01 - West Ops", ownerUid: "u2" },
    // Near-prefix non-match (must be ungrouped)
    { id: "fac_near_miss", name: "Near Prefix Miss", groupId: "02.03.080", ownerUid: "u1" },
    // Truly ungrouped facilities
    { id: "fac_ungrouped_null", name: "Ungrouped Null", groupId: null, ownerUid: "u1" },
    { id: "fac_ungrouped_unknown", name: "Ungrouped Unknown", groupId: "does_not_exist", ownerUid: "u1" }
  ];

  return { groups, facilities };
}

// ---------------------------------------------------------------------------
// 1. Byte-for-byte HTML equivalence tests
// ---------------------------------------------------------------------------
test("renderGroupTreeHtml matches reference byte-for-byte with showGroupFacilities enabled across all matching rules", async () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  const { groups, facilities } = buildComplexFixture();

  await toggleShowGroupFacilities(true);

  // Collapsed Other Users section
  const actualCollapsed = renderGroupTreeHtml(groups, facilities);
  const expectedCollapsed = referenceRenderGroupTreeHtml(groups, facilities, {
    showGroupFacilities: true,
    isEditMode: false,
    otherUsersSectionExpanded: false,
    expandedOtherRootIds: new Set()
  });
  assert.equal(actualCollapsed, expectedCollapsed);

  // Sanity-check key edge cases in rendered HTML
  assert.ok(actualCollapsed.includes("Columbia Prefix Exact"), "dash prefix exact match should render");
  assert.ok(actualCollapsed.includes("Region 1 East Plant"), "multi-word dash prefix space match should render");
  assert.ok(actualCollapsed.includes("US-East-2 Hub"), "hyphenated dash prefix match should render");
  assert.ok(actualCollapsed.includes("Disconnected Island Groups"), "cyclic islands should render");
  assert.ok(
    !actualCollapsed.includes("Master Root Facility"),
    "facility matching master root should not appear in ungrouped or under master root"
  );
  assert.ok(
    actualCollapsed.includes("Ungrouped Facilities (3)"),
    "only truly ungrouped + near-miss facilities should appear in ungrouped"
  );

  // Expand Other Users section (foreign root collapsed, then expanded)
  toggleOtherUsersSection();
  const actualOtherCollapsedRoot = renderGroupTreeHtml(groups, facilities);
  const expectedOtherCollapsedRoot = referenceRenderGroupTreeHtml(groups, facilities, {
    showGroupFacilities: true,
    isEditMode: false,
    otherUsersSectionExpanded: true,
    expandedOtherRootIds: new Set()
  });
  assert.equal(actualOtherCollapsedRoot, expectedOtherCollapsedRoot);

  toggleUserRootCollapse("root:u2");
  const actualOtherExpandedRoot = renderGroupTreeHtml(groups, facilities);
  const expectedOtherExpandedRoot = referenceRenderGroupTreeHtml(groups, facilities, {
    showGroupFacilities: true,
    isEditMode: false,
    otherUsersSectionExpanded: true,
    expandedOtherRootIds: new Set(["root:u2"])
  });
  assert.equal(actualOtherExpandedRoot, expectedOtherExpandedRoot);
  assert.ok(
    actualOtherExpandedRoot.includes("Foreign West Site"),
    "foreign facility should render under expanded foreign root"
  );

  // SysAdmin view
  state.currentUser = { uid: "u1", isSysAdmin: true };
  const actualSysAdmin = renderGroupTreeHtml(groups, facilities);
  const expectedSysAdmin = referenceRenderGroupTreeHtml(groups, facilities, {
    showGroupFacilities: true,
    isEditMode: false,
    otherUsersSectionExpanded: true,
    expandedOtherRootIds: new Set(["root:u2"])
  });
  assert.equal(actualSysAdmin, expectedSysAdmin);

  // Clean up module toggle state
  toggleUserRootCollapse("root:u2");
  toggleOtherUsersSection();
  state.currentUser = { uid: "u1", isSysAdmin: false };
});

test("renderGroupTreeHtml matches reference byte-for-byte with showGroupFacilities disabled and in edit mode", async () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  const { groups, facilities } = buildComplexFixture();

  await toggleShowGroupFacilities(false);
  const actualHidden = renderGroupTreeHtml(groups, facilities);
  const expectedHidden = referenceRenderGroupTreeHtml(groups, facilities, {
    showGroupFacilities: false,
    isEditMode: false
  });
  assert.equal(actualHidden, expectedHidden);

  // Edit mode + showGroupFacilities enabled
  state.currentGroups = groups;
  state.currentFacilities = facilities;
  if (!groupsMod.isGroupEditMode) toggleGroupEditMode();
  await toggleShowGroupFacilities(true);

  const actualEdit = renderGroupTreeHtml(groups, facilities);
  const expectedEdit = referenceRenderGroupTreeHtml(groups, facilities, {
    showGroupFacilities: true,
    isEditMode: true
  });
  assert.equal(actualEdit, expectedEdit);
  assert.ok(actualEdit.includes("Drag into group"), "edit mode should show drag hint on ungrouped facilities");

  // Reset edit mode
  if (groupsMod.isGroupEditMode) toggleGroupEditMode();
});

test("renderGroupTreeHtml handles empty groups and null facilities cleanly", async () => {
  await toggleShowGroupFacilities(true);
  assert.equal(renderGroupTreeHtml([], []), "<span style='color: var(--text-dim);'>No groups created yet.</span>");
  assert.equal(renderGroupTreeHtml(null, null), "<span style='color: var(--text-dim);'>No groups created yet.</span>");
});

// ---------------------------------------------------------------------------
// 2. diffStagedFacilities & saveStagedGroups equivalence tests
// ---------------------------------------------------------------------------
test("diffStagedFacilities matches reference Array.find semantics including duplicate IDs and null normalization", () => {
  const current = [
    { id: "f1", name: "One", groupId: "g1" },
    { id: "f2", name: "Two", groupId: "" },
    { id: "f3", name: "Three", groupId: null },
    { id: "f4", name: "Four (first)", groupId: "g1" },
    { id: "f4", name: "Four (duplicate)", groupId: "g2" }, // must be ignored in favor of first f4
    { id: "f5", name: "Five" } // undefined groupId
  ];

  const staged = [
    { id: "f1", name: "One", groupId: "g2" }, // changed
    { id: "f2", name: "Two", groupId: null }, // "" vs null -> NOT changed
    { id: "f3", name: "Three", groupId: "" }, // null vs "" -> NOT changed
    { id: "f4", name: "Four (first)", groupId: "g2" }, // changed vs first f4 ("g1"), even though duplicate has "g2"
    { id: "f5", name: "Five", groupId: "g3" }, // undefined vs "g3" -> changed
    { id: "f_unknown", name: "Unknown", groupId: "g1" } // not in current -> excluded
  ];

  const reference = staged.filter((sf) => {
    const orig = current.find((f) => f.id === sf.id);
    return orig && (orig.groupId || null) !== (sf.groupId || null);
  });

  const actual = diffStagedFacilities(current, staged);
  assert.deepEqual(actual, reference);
  assert.deepEqual(
    actual.map((f) => f.id),
    ["f1", "f4", "f5"]
  );
});

test("saveStagedGroups posts only changed facilities with identical payload", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, method: options.method, body: options.body ? JSON.parse(options.body) : null });
    if (url.endsWith("/api/groups") && !options.method) {
      return { ok: true, json: async () => state.currentGroups };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };

  try {
    state.authToken = "test-token";
    state.currentGroups = [
      { id: "g1", name: "Group 1", parentId: null },
      { id: "g2", name: "Group 2", parentId: null }
    ];
    state.currentFacilities = [
      { id: "f1", name: "Fac 1", groupId: "g1" },
      { id: "f2", name: "Fac 2", groupId: "g1" },
      { id: "f3", name: "Fac 3", groupId: null }
    ];

    if (!groupsMod.isGroupEditMode) toggleGroupEditMode();
    // Reassign f2 to g2 and f3 to g1; leave f1 unchanged
    groupsMod.stagedFacilities[1].groupId = "g2";
    groupsMod.stagedFacilities[2].groupId = "g1";

    await saveStagedGroups();

    const groupPost = requests.find((r) => r.url.endsWith("/api/groups") && r.method === "POST");
    const facPost = requests.find((r) => r.url.endsWith("/api/facilities") && r.method === "POST");
    assert.ok(groupPost, "should POST groups batch");
    assert.ok(facPost, "should POST changed facilities batch");
    assert.deepEqual(
      facPost.body.map((f) => ({ id: f.id, groupId: f.groupId })),
      [
        { id: "f2", groupId: "g2" },
        { id: "f3", groupId: "g1" }
      ]
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (groupsMod.isGroupEditMode) toggleGroupEditMode();
  }
});

// ---------------------------------------------------------------------------
// 3. Edit-mode drag gating & 2D directional drop resolver tests
// ---------------------------------------------------------------------------
test("outside edit mode, no rows are draggable or show drag handles and onGroupDrop makes zero live writes", async () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  const { groups, facilities } = buildComplexFixture();
  state.currentGroups = JSON.parse(JSON.stringify(groups));
  state.currentFacilities = JSON.parse(JSON.stringify(facilities));
  if (groupsMod.isGroupEditMode) toggleGroupEditMode();
  await toggleShowGroupFacilities(true);

  const viewHtml = renderGroupTreeHtml(state.currentGroups, state.currentFacilities);
  assert.ok(!viewHtml.includes('draggable="true"'), "no group or facility row should be draggable outside edit mode");
  assert.ok(!viewHtml.includes("⠿"), "no drag handles should render outside edit mode");

  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount++;
    return { ok: true, json: async () => ({ ok: true }) };
  };

  try {
    let prevented = false;
    onGroupDragStart({ preventDefault: () => (prevented = true) }, "grp_multiword");
    assert.equal(prevented, true, "onGroupDragStart should prevent drag outside edit mode");

    prevented = false;
    onFacilityDragStart({ preventDefault: () => (prevented = true) }, "fac_id");
    assert.equal(prevented, true, "onFacilityDragStart should prevent drag outside edit mode");

    await onGroupDrop(
      {
        preventDefault: () => {},
        stopPropagation: () => {},
        clientX: 100,
        clientY: 50,
        dataTransfer: { getData: () => JSON.stringify({ type: "group", id: "grp_multiword" }) }
      },
      "grp_plain"
    );
    await onGroupDrop(
      {
        preventDefault: () => {},
        stopPropagation: () => {},
        clientX: 100,
        clientY: 50,
        dataTransfer: { getData: () => JSON.stringify({ type: "facility", id: "fac_id" }) }
      },
      "grp_columbia"
    );

    assert.equal(fetchCount, 0, "drops outside edit mode must not trigger live API requests");
    assert.equal(
      state.currentGroups.find((g) => g.id === "grp_multiword").parentId,
      "grp_columbia",
      "group parentId must remain unchanged outside edit mode"
    );
    assert.equal(
      state.currentFacilities.find((f) => f.id === "fac_id").groupId,
      "  GRP_PLAIN  ",
      "facility groupId must remain unchanged outside edit mode"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("in edit mode, owned groups and facilities are draggable with amber handles while foreign and master rows stay non-draggable", async () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  const { groups, facilities } = buildComplexFixture();
  state.currentGroups = groups;
  state.currentFacilities = facilities;

  await toggleShowGroupFacilities(true);
  if (!groupsMod.isGroupEditMode) toggleGroupEditMode();
  toggleOtherUsersSection();
  toggleUserRootCollapse("root:u2");

  try {
    const editHtml = renderGroupTreeHtml(groups, facilities);
    assert.ok(editHtml.includes('data-drag-type="group"'), "owned groups should be draggable in edit mode");
    assert.ok(editHtml.includes('data-drag-type="facility"'), "owned facilities should be draggable in edit mode");
    assert.ok(editHtml.includes("⠿"), "amber drag handles should render in edit mode");

    // Foreign group and foreign facility must remain non-draggable
    const foreignGroupIdx = editHtml.indexOf('data-group-id="grp_u2_west"');
    assert.ok(foreignGroupIdx !== -1);
    const foreignGroupSnippet = editHtml.slice(foreignGroupIdx, foreignGroupIdx + 350);
    assert.ok(foreignGroupSnippet.includes('draggable="false"'), "foreign group must stay non-draggable in edit mode");
    assert.ok(!foreignGroupSnippet.includes('data-drag-type="group"'), "foreign group must omit data-drag-type");

    const foreignRootIdx = editHtml.indexOf('data-group-id="root:u2"');
    assert.ok(foreignRootIdx !== -1);
    const foreignRootSnippet = editHtml.slice(foreignRootIdx, foreignRootIdx + 350);
    assert.ok(foreignRootSnippet.includes('draggable="false"'), "workspace root must stay non-draggable in edit mode");
  } finally {
    toggleUserRootCollapse("root:u2");
    toggleOtherUsersSection();
    if (groupsMod.isGroupEditMode) toggleGroupEditMode();
  }
});

test("resolveHierarchyDropTarget supports 2D stepping up ancestor levels, top-level/unassign, nesting, and cycle/foreign guards", () => {
  const user = { uid: "u1", isSysAdmin: false };
  const groups = [
    { id: "root:u1", name: "Workspace", parentId: null, isMasterRoot: true, ownerUid: "u1" },
    { id: "g_mw", name: "Midwest Operations", parentId: "root:u1", ownerUid: "u1" },
    { id: "g_il", name: "Illinois Region", parentId: "g_mw", ownerUid: "u1" },
    { id: "g_chi", name: "Chicago Metro", parentId: "g_il", ownerUid: "u1" },
    { id: "g_se", name: "Southeast Operations", parentId: "root:u1", ownerUid: "u1" },
    { id: "g_foreign", name: "Other User Ops", parentId: null, ownerUid: "u2" }
  ];

  // Hovering below a facility inside Illinois Region (depth 2):
  // treeLeft = 100, baseOffset = 14, indentStep = 20 -> depth 0 at x=114, depth 1 at x=134, depth 2 at x=154
  const peoriaRow = { type: "facility", groupId: "g_il", depth: 2, rectTop: 200, rectHeight: 28, isForeign: false };

  // Dragging far left (depth 0) for a group -> Move to Top Level
  const topLevelRes = resolveHierarchyDropTarget({
    draggedType: "group",
    draggedId: "g_chi",
    groupsList: groups,
    hoveredRow: peoriaRow,
    clientX: 112,
    clientY: 222,
    treeLeft: 100,
    currentUser: user
  });
  assert.equal(topLevelRes.valid, true);
  assert.equal(topLevelRes.targetParentId, null);
  assert.equal(topLevelRes.depth, 0);
  assert.equal(topLevelRes.badgeText, "Move to Top Level");

  // Dragging to depth 1 (x=134) -> step up to Midwest Operations
  const ancestorRes = resolveHierarchyDropTarget({
    draggedType: "group",
    draggedId: "g_chi",
    groupsList: groups,
    hoveredRow: peoriaRow,
    clientX: 134,
    clientY: 222,
    treeLeft: 100,
    currentUser: user
  });
  assert.equal(ancestorRes.valid, true);
  assert.equal(ancestorRes.targetParentId, "g_mw");
  assert.equal(ancestorRes.depth, 1);
  assert.equal(ancestorRes.badgeText, "Move under Midwest Operations");

  // Dragging far left (depth 0) for a facility -> Unassign Facility
  const unassignRes = resolveHierarchyDropTarget({
    draggedType: "facility",
    draggedId: "fac_101",
    groupsList: groups,
    hoveredRow: peoriaRow,
    clientX: 110,
    clientY: 222,
    treeLeft: 100,
    currentUser: user
  });
  assert.equal(unassignRes.valid, true);
  assert.equal(unassignRes.targetParentId, null);
  assert.equal(unassignRes.depth, 0);
  assert.equal(unassignRes.badgeText, "Unassign Facility");

  // Dragging right / onto Southeast Operations -> Nest under Southeast Operations at depth 1
  const seRow = { type: "group", groupId: "g_se", depth: 0, rectTop: 240, rectHeight: 32, isForeign: false };
  const nestRes = resolveHierarchyDropTarget({
    draggedType: "group",
    draggedId: "g_chi",
    groupsList: groups,
    hoveredRow: seRow,
    clientX: 180,
    clientY: 256,
    treeLeft: 100,
    currentUser: user
  });
  assert.equal(nestRes.valid, true);
  assert.equal(nestRes.targetParentId, "g_se");
  assert.equal(nestRes.depth, 1);
  assert.equal(nestRes.isNestTarget, true);
  assert.equal(nestRes.badgeText, "Nest under Southeast Operations");

  // Self-drop prevented
  const selfRes = resolveHierarchyDropTarget({
    draggedType: "group",
    draggedId: "g_se",
    groupsList: groups,
    hoveredRow: seRow,
    clientX: 180,
    clientY: 256,
    treeLeft: 100,
    currentUser: user
  });
  assert.equal(selfRes.valid, false);
  assert.equal(selfRes.reason, "self");

  // Descendant cycle prevented (Midwest Operations -> Chicago Metro)
  const chiRow = { type: "group", groupId: "g_chi", depth: 2, rectTop: 180, rectHeight: 32, isForeign: false };
  const cycleRes = resolveHierarchyDropTarget({
    draggedType: "group",
    draggedId: "g_mw",
    groupsList: groups,
    hoveredRow: chiRow,
    clientX: 200,
    clientY: 196,
    treeLeft: 100,
    currentUser: user
  });
  assert.equal(cycleRes.valid, false);
  assert.equal(cycleRes.reason, "cycle");

  // Foreign group prevented
  const foreignRow = { type: "group", groupId: "g_foreign", depth: 0, rectTop: 300, rectHeight: 32, isForeign: true };
  const foreignRes = resolveHierarchyDropTarget({
    draggedType: "group",
    draggedId: "g_chi",
    groupsList: groups,
    hoveredRow: foreignRow,
    clientX: 180,
    clientY: 316,
    treeLeft: 100,
    currentUser: user
  });
  assert.equal(foreignRes.valid, false);
  assert.equal(foreignRes.reason, "foreign");
});

test("desktop and touch drops in edit mode stage hierarchy changes in memory without live API requests", async () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  state.currentGroups = [
    { id: "g_mw", name: "Midwest Operations", parentId: null, ownerUid: "u1" },
    { id: "g_il", name: "Illinois Region", parentId: "g_mw", ownerUid: "u1" },
    { id: "g_se", name: "Southeast Operations", parentId: null, ownerUid: "u1" }
  ];
  state.currentFacilities = [{ id: "f_chi", name: "Chicago Warehouse", groupId: "g_il", ownerUid: "u1" }];

  if (!groupsMod.isGroupEditMode) toggleGroupEditMode();

  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount++;
    return { ok: true, json: async () => ({ ok: true }) };
  };

  try {
    // Desktop drop: nest Illinois Region under Southeast Operations
    await onGroupDrop(
      {
        preventDefault: () => {},
        stopPropagation: () => {},
        clientX: 180,
        clientY: 50,
        dataTransfer: { getData: () => JSON.stringify({ type: "group", id: "g_il" }) }
      },
      "g_se"
    );
    assert.equal(groupsMod.stagedGroups.find((g) => g.id === "g_il").parentId, "g_se");
    assert.equal(groupsMod.isGroupDirty, true);
    assert.equal(fetchCount, 0, "staged desktop drop must not call fetch");

    // Touch drag: unassign facility to root-area (null)
    onTouchDragStart({}, "facility", "f_chi");
    onTouchDragMove({ touches: [{ clientX: 0, clientY: 0 }], preventDefault: () => {} });
    onTouchDragEnd({ changedTouches: [{ clientX: 0, clientY: 0 }] });
    assert.equal(fetchCount, 0, "staged touch drop must not call fetch");
  } finally {
    globalThis.fetch = originalFetch;
    if (groupsMod.isGroupEditMode) toggleGroupEditMode();
  }
});
