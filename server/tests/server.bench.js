// server/tests/server.bench.js
// Wall-clock microbenchmark for group silence & hierarchy helpers with prebuilt
// groupMap across 500 groups and 20 users. Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import { validateGroupHierarchy } from "../src/engine/rollup.js";
import { getVisibleFacilitiesForUser } from "../src/users.js";
import { buildGroupHierarchyScaleFixture } from "./group_hierarchy.helpers.js";

test("Benchmark: Group Silence & Hierarchy Helpers linear scaling with prebuilt groupMap across 500 groups and 20 users", () => {
  const { groups, facilities, users } = buildGroupHierarchyScaleFixture();
  const sharedGroupMap = new Map(groups.map((g) => [g.id, g]));

  // 1. Multi-user cron-style loop with prebuilt groupMap
  const t0 = performance.now();
  for (const user of users) {
    const vis = getVisibleFacilitiesForUser(user, facilities, groups, {
      excludeSilenced: true,
      groupMap: sharedGroupMap
    });
    assert.ok(Array.isArray(vis));
  }
  const cronElapsedMs = performance.now() - t0;
  assert.ok(cronElapsedMs < 50, `Expected linear multi-user sweep (<50ms), got ${cronElapsedMs.toFixed(2)}ms`);

  // 2. Bulk validateGroupHierarchy loop with prebuilt groupMap
  const t1 = performance.now();
  for (const g of groups) {
    assert.equal(validateGroupHierarchy(groups, g.id, g.parentId, sharedGroupMap), true);
  }
  const validateElapsedMs = performance.now() - t1;
  assert.ok(
    validateElapsedMs < 50,
    `Expected linear bulk hierarchy validation (<50ms), got ${validateElapsedMs.toFixed(2)}ms`
  );

  console.log(
    `[Server Group Hierarchy Benchmark 500G/20U] cronSweep=${cronElapsedMs.toFixed(2)}ms, bulkValidate=${validateElapsedMs.toFixed(2)}ms`
  );
});
