// server/src/engine/rollup.js
// Ponytail: strict 100% tree rollup with cycle detection. No external graph libraries.

export const MAX_NESTING_DEPTH = 20;

/**
 * Validates that setting parentId on a group does not introduce a cycle or exceed max depth.
 * Throws an Error if invalid.
 */
export function validateGroupHierarchy(groups, groupIdToUpdate, proposedParentId, groupMap = null) {
  if (!proposedParentId) return true;
  if (groupIdToUpdate && groupIdToUpdate === proposedParentId) {
    throw new Error("A group cannot be its own parent.");
  }

  const byId = groupMap || new Map((groups || []).map((g) => [g.id, g]));
  let currentId = proposedParentId;
  let depth = 1;
  const visited = new Set([groupIdToUpdate]);

  while (currentId) {
    if (visited.has(currentId)) {
      throw new Error(`Circular hierarchy detected involving group ID '${currentId}'.`);
    }
    visited.add(currentId);
    depth++;
    if (depth > MAX_NESTING_DEPTH) {
      throw new Error(`Hierarchy exceeds maximum supported nesting depth of ${MAX_NESTING_DEPTH} levels.`);
    }
    const parent = byId.get(currentId);
    currentId = parent ? parent.parentId : null;
  }

  return true;
}

/**
 * Detects any circular parent loops in an existing list of groups.
 * Returns an array of cycle metadata objects: [{ groupId, groupName, loopedWithId, loopedWithName }]
 */
export function detectHierarchyCycles(groups = []) {
  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const cycles = [];
  const reportedGroupIds = new Set();

  for (const g of groups) {
    if (!g.parentId || reportedGroupIds.has(g.id)) continue;
    let currentId = g.parentId;
    const visited = new Set([g.id]);

    while (currentId) {
      if (visited.has(currentId)) {
        cycles.push({
          groupId: g.id,
          groupName: g.name || g.id,
          loopedWithId: currentId,
          loopedWithName: groupMap.get(currentId)?.name || currentId
        });
        reportedGroupIds.add(g.id);
        break;
      }
      visited.add(currentId);
      const parent = groupMap.get(currentId);
      currentId = parent ? parent.parentId : null;
    }
  }

  return cycles;
}

/**
 * Builds a fast lookup structure for groups and their direct/indirect facility descendants.
 */
export function buildHierarchyIndex(groups = [], facilities = []) {
  const groupMap = new Map();
  const childrenMap = new Map(); // parentId -> [childGroupId]
  const facilitiesByGroup = new Map(); // groupId -> [facility]
  const ungroupedFacilities = [];

  for (const g of groups) {
    groupMap.set(g.id, g);
    if (!childrenMap.has(g.id)) childrenMap.set(g.id, []);
    if (g.parentId) {
      if (!childrenMap.has(g.parentId)) childrenMap.set(g.parentId, []);
      childrenMap.get(g.parentId).push(g.id);
    }
  }

  for (const f of facilities) {
    const gid = f.groupId ?? f.group_id ?? null;
    if (gid && groupMap.has(gid)) {
      if (!facilitiesByGroup.has(gid)) facilitiesByGroup.set(gid, []);
      facilitiesByGroup.get(gid).push(f);
    } else {
      ungroupedFacilities.push(f);
    }
  }

  // Precompute all descendant facility IDs for each group (memoized)
  const allDescendantFacilityIds = new Map();

  function getDescendants(groupId, visited = new Set()) {
    if (allDescendantFacilityIds.has(groupId)) {
      return allDescendantFacilityIds.get(groupId);
    }
    if (visited.has(groupId)) return new Set();
    visited.add(groupId);

    const result = new Set();
    // Direct facilities
    for (const f of facilitiesByGroup.get(groupId) || []) {
      result.add(f.id);
    }
    // Child group facilities
    for (const childGid of childrenMap.get(groupId) || []) {
      for (const id of getDescendants(childGid, visited)) {
        result.add(id);
      }
    }
    allDescendantFacilityIds.set(groupId, result);
    return result;
  }

  for (const g of groups) {
    getDescendants(g.id);
  }

  return {
    groupMap,
    childrenMap,
    allDescendantFacilityIds,
    ungroupedFacilities
  };
}

/**
 * Formats affected facilities for a hazard alert into clean, grouped, human-readable lines.
 * Prioritizes grouping by Facility Group, with clear line breaks, indentation, and zero redundant suffix text.
 */
export function formatGroupedDispatchSummary(
  affectedFacilityIds,
  hierarchyIndex,
  facilityMap,
  matchReasonsByFacility = null
) {
  if (!affectedFacilityIds || affectedFacilityIds.length === 0) return "";

  const { groupMap = new Map(), allDescendantFacilityIds = new Map() } = hierarchyIndex || {};
  const formatFacilityLabel = (f) => {
    const base = cleanFacilityName(f.name);
    const reason = matchReasonsByFacility?.[f.id];
    return reason ? `${base} — ${reason}` : base;
  };

  // Group affected facilities by their assigned group
  const facilitiesByGroup = new Map(); // groupId -> [facility]
  const ungrouped = [];

  for (const fid of affectedFacilityIds) {
    const fac = facilityMap?.get(fid) || { id: fid, name: `Facility ${fid}` };
    const gid = fac.groupId ?? fac.group_id ?? null;
    if (gid && groupMap.has(gid)) {
      if (!facilitiesByGroup.has(gid)) facilitiesByGroup.set(gid, []);
      facilitiesByGroup.get(gid).push(fac);
    } else {
      ungrouped.push(fac);
    }
  }

  const sections = [];

  // Format grouped facilities
  for (const [gid, facs] of facilitiesByGroup.entries()) {
    const grp = groupMap.get(gid);
    const grpName = grp?.name || gid;
    const totalInGroup = allDescendantFacilityIds.get(gid)?.size || facs.length;

    // Check if 100% of the group is affected
    if (totalInGroup > 0 && facs.length >= totalInGroup) {
      if (facs.length > 5) {
        sections.push(`🏢 [${grpName}]: All ${facs.length} Facilities Affected`);
      } else {
        const lines = [`🏢 [${grpName}] (All ${facs.length} Facilities):`];
        for (const f of facs) {
          lines.push(`  • ${formatFacilityLabel(f)}`);
        }
        sections.push(lines.join("\n"));
      }
    } else {
      const countLabel =
        totalInGroup > facs.length ? `${facs.length} of ${totalInGroup} facilities` : `${facs.length} facilities`;
      const lines = [`🏢 [${grpName}] (${countLabel}):`];
      for (const f of facs) {
        lines.push(`  • ${formatFacilityLabel(f)}`);
      }
      sections.push(lines.join("\n"));
    }
  }

  // Format ungrouped facilities (if any)
  if (ungrouped.length > 0) {
    if (facilitiesByGroup.size > 0) {
      const lines = [`📍 Other Monitored Locations (${ungrouped.length}):`];
      for (const f of ungrouped) {
        lines.push(`  • ${formatFacilityLabel(f)}`);
      }
      sections.push(lines.join("\n"));
    } else {
      const lines = ungrouped.map((f) => `• ${formatFacilityLabel(f)}`);
      sections.push(lines.join("\n"));
    }
  }

  return sections.join("\n\n");
}

function cleanFacilityName(name) {
  return String(name || "")
    .replace(/^\[|\]$/g, "")
    .trim();
}
