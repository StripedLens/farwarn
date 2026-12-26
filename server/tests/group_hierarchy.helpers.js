// server/tests/group_hierarchy.helpers.js
// Shared 500-group / 20-user / 200-facility fixture for
// server/tests/server.test.js and server/tests/server.bench.js.

export function buildGroupHierarchyScaleFixture({ numUsers = 20, numGroups = 500, numFacilities = 200 } = {}) {
  const groups = [];
  for (let i = 0; i < numGroups; i++) {
    const ownerIdx = i % numUsers;
    const depth = Math.floor(i / numUsers);
    const parentId =
      depth === 0 ? null : depth > 4 ? `grp_${ownerIdx + (depth % 4) * numUsers}` : `grp_${i - numUsers}`;
    groups.push({
      id: `grp_${i}`,
      name: `Group ${i}`,
      ownerUid: `user_${ownerIdx}`,
      parentId,
      isUserRoot: depth === 0
    });
  }

  const facilities = [];
  for (let i = 0; i < numFacilities; i++) {
    const ownerIdx = i % numUsers;
    facilities.push({
      id: `fac_${i}`,
      name: `Facility ${i}`,
      ownerUid: `user_${ownerIdx}`,
      groupId: `grp_${(i * 2) % numGroups}`,
      lat: 33.5,
      lon: -81.0,
      state: "SC"
    });
  }

  const users = [];
  for (let u = 0; u < numUsers; u++) {
    users.push({
      uid: `user_${u}`,
      role: u === 0 ? "admin" : "user",
      isSysAdmin: u === 0,
      prefs: {
        silencedGroupIds: [`grp_${u + numUsers}`],
        enabledExternalGroupIds: [`grp_${(u + 1) % numUsers}`]
      }
    });
  }

  return { numUsers, numGroups, numFacilities, groups, facilities, users };
}
