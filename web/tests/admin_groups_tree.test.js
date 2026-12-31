// web/tests/admin_groups_tree.test.js
// Unit tests for pre-indexed admin group tree rendering and facility save
// diffing in web/src/admin/groups.js.
// Wall-clock scaling benchmarks live in web/tests/admin_groups_tree.bench.js.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installAdminGroupsTestGlobals } from "./admin_groups_tree.helpers.js";

installAdminGroupsTestGlobals();

const { state } = await import("../src/core/state.js");
const groupsMod = await import("../src/admin/groups.js");
const {
  facilityMatchesGroup,
  renderGroupTreeHtml,
  diffStagedFacilities,
  saveStagedGroups,
  toggleGroupLocations,
  toggleGroupEditMode,
  toggleOtherUsersSection,
  toggleUserRootCollapse,
  resolveHierarchyDropTarget,
  onGroupDragStart,
  onFacilityDragStart,
  onGroupDrop,
  onTouchDragStart,
  onTouchDragMove,
  onTouchDragEnd,
  getValidMoveDestinations,
  resolveDirectHierarchyMove,
  openMoveHierarchyModal,
  closeMoveHierarchyModal,
  submitMoveHierarchyModal
} = groupsMod;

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

// Reads the rendered tree back as [{ kind, id, depth, parent }] in document order
function readTree(html) {
  const rows = [];
  for (const m of html.matchAll(
    /class="group-tree-row"\s+data-group-id="([^"]+)"\s+data-group-depth="(\d+)"|class="facility-in-group-row"\s+data-parent-group-id="([^"]*)"\s+data-facility-depth="(\d+)"[\s\S]*?margin-left: (\d+)px[\s\S]*?class="facility-in-group-id">\(([^)]+)\)/g
  )) {
    if (m[1]) rows.push({ kind: "folder", id: m[1], depth: Number(m[2]) });
    else rows.push({ kind: "location", id: m[6], depth: Number(m[4]), parent: m[3], indentPx: Number(m[5]) });
  }
  return rows;
}
const locationsOf = (html) => readTree(html).filter((r) => r.kind === "location");
const UNGROUPED = "__ungrouped__";

// ---------------------------------------------------------------------------
// 1. Collapsible folders with their locations nested beneath them
// ---------------------------------------------------------------------------
test("folders start collapsed with a count, and expanding one shows only its own locations beneath it", () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  const { groups, facilities } = buildComplexFixture();

  const collapsed = renderGroupTreeHtml(groups, facilities);
  assert.deepEqual(
    locationsOf(collapsed).map((r) => r.id),
    ["fac_master"],
    "only a location that is in no folder shows before anything is expanded"
  );
  assert.ok(
    readTree(collapsed).some((r) => r.id === "grp_multiword"),
    "subfolders stay visible"
  );
  assert.match(
    collapsed,
    /data-group-id="grp_columbia" aria-expanded="false" aria-label="Show locations in [^"]+"><svg/
  );
  assert.ok(collapsed.includes("Disconnected Island Groups"));
  assert.match(collapsed, /Not in a group<\/strong><\/span>\s*<span class="group-tree-count">3 locations/);

  toggleGroupLocations("grp_columbia");
  try {
    const html = renderGroupTreeHtml(groups, facilities);
    const rows = readTree(html);
    const at = rows.findIndex((r) => r.id === "grp_columbia");
    const own = rows.filter((r) => r.parent === "grp_columbia");
    assert.deepEqual(own.map((r) => r.id).sort(), ["fac_prefix_dash", "fac_prefix_exact", "fac_prefix_space"]);
    assert.deepEqual(rows.slice(at + 1, at + 4), own, "locations come directly after their folder");
    for (const row of own) {
      assert.equal(row.depth, rows[at].depth + 1, "one level in, like a subfolder");
      assert.equal(row.indentPx, row.depth * 20);
    }
    assert.equal(rows.find((r) => r.id === "grp_multiword").depth, own[0].depth);
    assert.equal(locationsOf(html).length, own.length + 1, "no other folder opened");
    assert.match(html, /data-group-id="grp_columbia" aria-expanded="true"/);
    assert.ok(!/<div class="group-tree-row"(?:(?!<\/button>|class="facility)[\s\S])*class="facility/.test(html));
  } finally {
    toggleGroupLocations("grp_columbia");
  }
});

test("with every folder open, each location appears exactly where facilityMatchesGroup puts it", () => {
  const { groups, facilities } = buildComplexFixture();
  const folders = groups.filter((g) => !g.id.startsWith("root:") && !g.isCyclic);
  const toggleAll = () => {
    toggleOtherUsersSection();
    toggleUserRootCollapse("root:u2");
    for (const g of folders) toggleGroupLocations(g.id);
    toggleGroupLocations(UNGROUPED);
  };
  toggleAll();
  try {
    for (const isSysAdmin of [false, true]) {
      state.currentUser = { uid: "u1", isSysAdmin };
      const html = renderGroupTreeHtml(groups, facilities);
      const rows = locationsOf(html);
      for (const g of folders) {
        assert.deepEqual(
          rows.filter((r) => r.parent === g.id).map((r) => r.id),
          facilities
            .filter((f) => facilityMatchesGroup(f, g))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
            .map((f) => f.id),
          g.name
        );
      }
      assert.deepEqual(new Set(rows.map((r) => r.id)), new Set(facilities.map((f) => f.id)), "no location is missing");
      assert.equal(/<svg[^>]*>[\s\S]*?<\/svg> Read-only/.test(html), !isSysAdmin);
    }
  } finally {
    toggleAll();
    state.currentUser = { uid: "u1", isSysAdmin: false };
  }
});

test("another user's workspace shows its own direct locations when expanded", () => {
  state.currentUser = { uid: "u1", isSysAdmin: true };
  const groups = [
    { id: "root:u1", name: "Mine", parentId: null, isMasterRoot: true, ownerUid: "u1" },
    { id: "root:u2", name: "Theirs", parentId: null, isUserRoot: true, ownerUid: "u2" }
  ];
  const facilities = [{ id: "f_theirs", name: "Their Site", groupId: "root:u2", ownerUid: "u2" }];
  toggleOtherUsersSection();
  try {
    assert.equal(locationsOf(renderGroupTreeHtml(groups, facilities)).length, 0);
    toggleUserRootCollapse("root:u2");
    assert.deepEqual(locationsOf(renderGroupTreeHtml(groups, facilities)), [
      { kind: "location", id: "f_theirs", depth: 1, parent: "root:u2", indentPx: 20 }
    ]);
    toggleUserRootCollapse("root:u2");
  } finally {
    toggleOtherUsersSection();
    state.currentUser = { uid: "u1", isSysAdmin: false };
  }
});

test("renderGroupTreeHtml handles empty groups and null facilities cleanly", () => {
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
  toggleGroupLocations("grp_plain");

  const viewHtml = renderGroupTreeHtml(state.currentGroups, state.currentFacilities);
  assert.ok(viewHtml.includes("facility-in-group-row"));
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

  if (!groupsMod.isGroupEditMode) toggleGroupEditMode();
  toggleOtherUsersSection();
  toggleUserRootCollapse("root:u2");

  try {
    const editHtml = renderGroupTreeHtml(groups, facilities);
    assert.ok(editHtml.includes('data-drag-type="group"'), "owned groups should be draggable in edit mode");
    assert.ok(editHtml.includes('data-drag-type="facility"'), "owned facilities should be draggable in edit mode");
    assert.ok(editHtml.includes("⠿"), "amber drag handles should render in edit mode");
    assert.ok(editHtml.includes("Drag into a group"), "edit mode should hint how to file ungrouped locations");
    assert.match(editHtml, /data-group-id="grp_plain" aria-expanded="true"/, "open folders stay open in edit mode");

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

    // Desktop drop: a location moved into a closed folder stays in view because the folder opens
    await onGroupDrop(
      {
        preventDefault: () => {},
        stopPropagation: () => {},
        clientX: 180,
        clientY: 50,
        dataTransfer: { getData: () => JSON.stringify({ type: "facility", id: "f_chi" }) }
      },
      "g_mw"
    );
    assert.equal(groupsMod.stagedFacilities[0].groupId, "g_mw");
    assert.deepEqual(
      locationsOf(renderGroupTreeHtml(groupsMod.stagedGroups, groupsMod.stagedFacilities)).map((r) => r.parent),
      ["g_mw"]
    );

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

// ---------------------------------------------------------------------------
// 4. WCAG 2.5.7 / 2.1.1 single-pointer & keyboard Move dialog tests
// ---------------------------------------------------------------------------
test("Move to Group menu item and facility Move buttons render only in edit mode for owned editable items", () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  const { groups, facilities } = buildComplexFixture();
  state.currentGroups = groups;
  state.currentFacilities = facilities;

  // Note: grp_plain is already expanded from earlier edit-mode test; expand grp_columbia and ungrouped
  toggleGroupLocations("grp_columbia");
  toggleGroupLocations(UNGROUPED);
  toggleOtherUsersSection();
  toggleUserRootCollapse("root:u2");

  try {
    if (groupsMod.isGroupEditMode) toggleGroupEditMode();
    const viewHtml = renderGroupTreeHtml(groups, facilities);
    assert.ok(!viewHtml.includes("facility-move-btn"), "facility Move buttons must not render outside edit mode");
    assert.ok(!viewHtml.includes("Move to Group"), "Move to Group menu action must not render outside edit mode");

    toggleGroupEditMode();
    const editHtml = renderGroupTreeHtml(groups, facilities);
    assert.ok(
      editHtml.includes('data-action="open-move-hierarchy-modal" data-move-type="group" data-move-id="grp_plain"'),
      "owned non-master groups should expose Move to Group in edit mode"
    );
    assert.ok(
      editHtml.includes(
        'class="facility-move-btn" data-action="open-move-hierarchy-modal" data-move-type="facility" data-move-id="fac_prefix_exact"'
      ),
      "owned grouped facilities should expose a Move button in edit mode"
    );
    assert.ok(
      editHtml.includes(
        'class="facility-move-btn" data-action="open-move-hierarchy-modal" data-move-type="facility" data-move-id="fac_ungrouped_null"'
      ),
      "owned ungrouped facilities should expose a Move button in edit mode"
    );
    assert.ok(
      !editHtml.includes('data-move-type="facility" data-move-id="fac_foreign"'),
      "foreign facilities must not expose a Move button"
    );
    assert.ok(
      !editHtml.includes('data-move-type="group" data-move-id="grp_u2_west"'),
      "foreign groups must not expose Move to Group"
    );
    assert.ok(
      !editHtml.includes('data-move-type="group" data-move-id="root:u1"'),
      "master root must not expose Move to Group"
    );
  } finally {
    if (groupsMod.isGroupEditMode) toggleGroupEditMode();
    toggleUserRootCollapse("root:u2");
    toggleOtherUsersSection();
    toggleGroupLocations(UNGROUPED);
    toggleGroupLocations("grp_columbia");
  }
});

test("getValidMoveDestinations and resolveDirectHierarchyMove exclude foreign, master, self, and descendant targets", () => {
  const user = { uid: "u1", isSysAdmin: false };
  const groups = [
    { id: "root:u1", name: "Workspace", parentId: null, isMasterRoot: true, ownerUid: "u1" },
    { id: "g_mw", name: "Midwest Operations", parentId: "root:u1", ownerUid: "u1" },
    { id: "g_il", name: "Illinois Region", parentId: "g_mw", ownerUid: "u1" },
    { id: "g_chi", name: "Chicago Metro", parentId: "g_il", ownerUid: "u1" },
    { id: "g_se", name: "Southeast Operations", parentId: "root:u1", ownerUid: "u1" },
    { id: "g_foreign", name: "Other User Ops", parentId: null, ownerUid: "u2" }
  ];
  const facilities = [
    { id: "f_chi", name: "Chicago Warehouse", groupId: "g_chi", ownerUid: "u1" },
    { id: "f_foreign", name: "Foreign Depot", groupId: "g_foreign", ownerUid: "u2" }
  ];

  // Moving Midwest Operations: excludes self (g_mw), descendants (g_il, g_chi), master root, and foreign
  const groupDests = getValidMoveDestinations("group", "g_mw", groups, user);
  assert.deepEqual(
    groupDests.map((d) => d.id),
    ["", "g_se"]
  );
  assert.match(groupDests[0].label, /Top Level/);

  // Moving a facility: includes Ungrouped + all owned non-master groups with hierarchical paths, excludes foreign/master
  const facDests = getValidMoveDestinations("facility", "f_chi", groups, user);
  assert.deepEqual(
    facDests.map((d) => d.id),
    ["", "g_mw", "g_il", "g_chi", "g_se"]
  );
  assert.match(facDests[0].label, /Ungrouped/);
  assert.equal(facDests[2].label, "Midwest Operations / Illinois Region");
  assert.equal(facDests[3].label, "Midwest Operations / Illinois Region / Chicago Metro");

  // Direct resolver guards
  assert.deepEqual(
    {
      valid: resolveDirectHierarchyMove("group", "g_mw", "g_mw", groups, facilities, user).valid,
      reason: resolveDirectHierarchyMove("group", "g_mw", "g_mw", groups, facilities, user).reason
    },
    { valid: false, reason: "self" }
  );
  assert.equal(resolveDirectHierarchyMove("group", "g_mw", "g_chi", groups, facilities, user).reason, "cycle");
  assert.equal(resolveDirectHierarchyMove("group", "g_se", "g_foreign", groups, facilities, user).reason, "foreign");
  assert.equal(
    resolveDirectHierarchyMove("facility", "f_chi", "g_foreign", groups, facilities, user).reason,
    "foreign"
  );
  assert.equal(
    resolveDirectHierarchyMove("facility", "f_foreign", "g_se", groups, facilities, user).reason,
    "readonly"
  );
  assert.equal(resolveDirectHierarchyMove("group", "g_chi", null, groups, facilities, user).targetParentId, null);
  assert.equal(
    resolveDirectHierarchyMove("facility", "f_chi", "g_se", groups, facilities, user).targetParentId,
    "g_se"
  );
});

test("openMoveHierarchyModal and submitMoveHierarchyModal stage group and facility moves without API calls and restore focus", () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  state.currentGroups = [
    { id: "root:u1", name: "Workspace", parentId: null, isMasterRoot: true, ownerUid: "u1" },
    { id: "g_mw", name: "Midwest Operations", parentId: "root:u1", ownerUid: "u1" },
    { id: "g_il", name: "Illinois Region", parentId: "g_mw", ownerUid: "u1" },
    { id: "g_se", name: "Southeast Operations", parentId: "root:u1", ownerUid: "u1" }
  ];
  state.currentFacilities = [{ id: "f_chi", name: "Chicago Warehouse", groupId: "g_il", ownerUid: "u1" }];

  // Minimal mock modal DOM elements for modal.js + groups.js
  const mockElements = new Map();
  const makeEl = (id) => {
    let focused = false;
    const attrs = new Map();
    const el = {
      id,
      value: "",
      textContent: "",
      innerHTML: "",
      style: { display: id.startsWith("modal-") ? "none" : "" },
      dataset: {},
      classList: {
        _set: new Set(),
        add(c) {
          this._set.add(c);
        },
        remove(c) {
          this._set.delete(c);
        },
        contains(c) {
          return this._set.has(c);
        }
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      contains() {
        return false;
      },
      querySelectorAll() {
        return [];
      },
      querySelector() {
        return null;
      },
      focus() {
        focused = true;
        globalThis.document.activeElement = el;
      },
      wasFocused() {
        return focused;
      }
    };
    mockElements.set(id, el);
    return el;
  };

  makeEl("modal-move-hierarchy");
  makeEl("move-hierarchy-modal-title");
  makeEl("move-hierarchy-item-summary");
  const typeInput = makeEl("move-hierarchy-item-type");
  const idInput = makeEl("move-hierarchy-item-id");
  const selectEl = makeEl("move-hierarchy-destination-select");
  const triggerBtn = makeEl("trigger-move-btn");

  const origGetById = globalThis.document.getElementById;
  const origContains = globalThis.document.contains;
  const origAddEventListener = globalThis.document.addEventListener;
  globalThis.document.getElementById = (id) => mockElements.get(id) || null;
  globalThis.document.contains = (node) => Boolean(node && mockElements.has(node.id));
  globalThis.document.addEventListener = () => {};

  if (!groupsMod.isGroupEditMode) toggleGroupEditMode();

  try {
    // 1. Open modal for group g_il, cancel via closeMoveHierarchyModal -> focus restored to triggerBtn
    triggerBtn.focus();
    const opened = openMoveHierarchyModal("group", "g_il", { triggerEl: triggerBtn });
    assert.equal(opened, true);
    assert.equal(typeInput.value, "group");
    assert.equal(idInput.value, "g_il");
    assert.equal(selectEl.value, "g_mw");
    assert.equal(globalThis.document.activeElement, selectEl, "select should receive initial focus");

    closeMoveHierarchyModal();
    assert.equal(globalThis.document.activeElement, triggerBtn, "closing modal must restore focus to opener button");

    // 2. Open modal for group g_il and move to g_se
    openMoveHierarchyModal("group", "g_il", { triggerEl: triggerBtn });
    selectEl.value = "g_se";
    const groupApplied = submitMoveHierarchyModal({ preventDefault() {} });
    assert.equal(groupApplied, true);
    assert.equal(groupsMod.stagedGroups.find((g) => g.id === "g_il").parentId, "g_se");
    assert.equal(groupsMod.isGroupDirty, true);

    // 3. Open modal for facility f_chi and move back to Ungrouped ("")
    openMoveHierarchyModal("facility", "f_chi", { triggerEl: triggerBtn });
    selectEl.value = "";
    const facApplied = submitMoveHierarchyModal({ preventDefault() {} });
    assert.equal(facApplied, true);
    assert.equal(groupsMod.stagedFacilities.find((f) => f.id === "f_chi").groupId, null);
  } finally {
    if (groupsMod.isGroupEditMode) toggleGroupEditMode();
    globalThis.document.getElementById = origGetById;
    globalThis.document.contains = origContains;
    globalThis.document.addEventListener = origAddEventListener;
  }
});

// ---------------------------------------------------------------------------
// 5. Pipeline Explorer WCAG 2.5.7 / 2.1.1 pan, zoom, and keyboard checks
// ---------------------------------------------------------------------------
test("docs/pipeline_explorer.html and web/pipeline_explorer.html stay identical and expose single-pointer & keyboard pan/zoom controls", () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(__dirname, "..", "..");
  const docsHtml = fs.readFileSync(path.join(repoRoot, "docs", "pipeline_explorer.html"), "utf8");
  const webHtml = fs.readFileSync(path.join(repoRoot, "web", "pipeline_explorer.html"), "utf8");

  assert.equal(webHtml, docsHtml, "web/pipeline_explorer.html must stay identical to docs/pipeline_explorer.html");

  for (const id of [
    "btn-pan-left",
    "btn-pan-up",
    "btn-pan-down",
    "btn-pan-right",
    "btn-zoom-out",
    "btn-zoom-in",
    "btn-toolbar-reset-zoom",
    "btn-reset-zoom"
  ]) {
    assert.ok(docsHtml.includes(`id="${id}"`), `pipeline explorer must render #${id}`);
  }

  assert.match(docsHtml, /id="btn-pan-left"[^>]*aria-label="Pan canvas left"/);
  assert.match(docsHtml, /id="btn-pan-up"[^>]*aria-label="Pan canvas up"/);
  assert.match(docsHtml, /id="btn-pan-down"[^>]*aria-label="Pan canvas down"/);
  assert.match(docsHtml, /id="btn-pan-right"[^>]*aria-label="Pan canvas right"/);
  assert.match(docsHtml, /id="btn-zoom-in"[^>]*aria-label="Zoom in"/);
  assert.match(docsHtml, /id="btn-zoom-out"[^>]*aria-label="Zoom out"/);
  assert.match(docsHtml, /id="btn-toolbar-reset-zoom"[^>]*aria-label="Reset canvas view"/);

  assert.match(
    docsHtml,
    /<main id="viewport-container"[^>]*tabindex="0"[^>]*aria-label="[^"]+"/,
    "#viewport-container must be focusable with tabindex=0 and an accessible label"
  );
  assert.ok(docsHtml.includes(".btn-control:focus-visible"), "controls must define visible :focus-visible styles");
  assert.ok(
    docsHtml.includes("#viewport-container:focus-visible"),
    "#viewport-container must define visible :focus-visible styles"
  );
  assert.ok(docsHtml.includes("function isTextInputTarget("), "keyboard handler must guard against text input focus");
  for (const keyToken of [
    '"ArrowLeft"',
    '"ArrowRight"',
    '"ArrowUp"',
    '"ArrowDown"',
    '"+"',
    '"="',
    '"-"',
    '"_"',
    '"0"'
  ]) {
    assert.ok(docsHtml.includes(keyToken), `keyboard handler must handle ${keyToken}`);
  }
});
