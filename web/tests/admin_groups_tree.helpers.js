// web/tests/admin_groups_tree.helpers.js
// Shared browser globals and scaling dataset helpers for
// web/tests/admin_groups_tree.test.js and web/tests/admin_groups_tree.bench.js.

export function installAdminGroupsTestGlobals() {
  globalThis.window = {
    location: { origin: "http://localhost:8787", hostname: "localhost" },
    innerWidth: 1280
  };

  globalThis.document = {
    getElementById() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    }
  };

  globalThis.localStorage = {
    _map: new Map(),
    getItem(k) {
      return this._map.get(k) ?? null;
    },
    setItem(k, v) {
      this._map.set(k, String(v));
    },
    removeItem(k) {
      this._map.delete(k);
    }
  };
}

export function generateScalingDataset(numGroups, numFacilities) {
  const groups = [{ id: "root:u1", name: "My Root", parentId: null, isMasterRoot: true, ownerUid: "u1" }];
  for (let i = 0; i < numGroups; i++) {
    const parentId = i < 10 ? "root:u1" : `grp_${Math.floor((i - 10) / 4)}`;
    const code = `${String(Math.floor(i / 25)).padStart(2, "0")}.${String(i % 25).padStart(2, "0")}`;
    groups.push({
      id: `grp_${i}`,
      name: i % 3 === 0 ? `${code} - Region ${i}` : `Group ${i}`,
      parentId,
      ownerUid: "u1"
    });
  }
  const facilities = [];
  for (let i = 0; i < numFacilities; i++) {
    let groupId;
    if (i % 10 === 0) {
      groupId = null;
    } else if (i % 4 === 0) {
      const gi = i % numGroups;
      const code = `${String(Math.floor(gi / 25)).padStart(2, "0")}.${String(gi % 25).padStart(2, "0")}`;
      groupId = gi % 3 === 0 ? `${code} West` : `grp_${gi}`;
    } else {
      groupId = `grp_${i % numGroups}`;
    }
    facilities.push({
      id: `fac_${i}`,
      name: `Facility ${String(i).padStart(4, "0")}`,
      groupId,
      ownerUid: "u1"
    });
  }
  return { groups, facilities };
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}
