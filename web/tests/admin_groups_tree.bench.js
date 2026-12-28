// web/tests/admin_groups_tree.bench.js
// Wall-clock scaling benchmarks for pre-indexed admin group tree rendering and
// facility save diffing in web/src/admin/groups.js. Run serially via `npm run test:bench`.

import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { installAdminGroupsTestGlobals, generateScalingDataset, median } from "./admin_groups_tree.helpers.js";

installAdminGroupsTestGlobals();

const { state } = await import("../src/core/state.js");
const { renderGroupTreeHtml, diffStagedFacilities, toggleGroupLocations } = await import("../src/admin/groups.js");

test("renderGroupTreeHtml scales near-linearly with groups and facilities", async () => {
  state.currentUser = { uid: "u1", isSysAdmin: false };
  const small = generateScalingDataset(100, 400);
  const large = generateScalingDataset(400, 1600); // 4x groups and 4x facilities (16x under quadratic)

  for (const g of large.groups) toggleGroupLocations(g.id); // Open every folder: the most rows to draw

  // Warmup
  renderGroupTreeHtml(small.groups, small.facilities);
  renderGroupTreeHtml(large.groups, large.facilities);

  const smallTimes = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    renderGroupTreeHtml(small.groups, small.facilities);
    smallTimes.push(performance.now() - t0);
  }

  const largeTimes = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    renderGroupTreeHtml(large.groups, large.facilities);
    largeTimes.push(performance.now() - t0);
  }

  const smallMedian = median(smallTimes);
  const largeMedian = median(largeTimes);
  const ratio = largeMedian / Math.max(smallMedian, 0.1);

  // Under O(G^2 + G*F), 4x input scales ~16x; under O(G + F), it scales ~4x.
  assert.ok(
    ratio < 9.0,
    `Expected near-linear scaling for renderGroupTreeHtml (4x input ratio < 9x), got ${ratio.toFixed(2)}x (small=${smallMedian.toFixed(2)}ms, large=${largeMedian.toFixed(2)}ms)`
  );
});

test("diffStagedFacilities scales near-linearly with facility count", () => {
  const makePair = (n) => {
    const current = Array.from({ length: n }, (_, i) => ({
      id: `fac_${i}`,
      name: `Facility ${i}`,
      groupId: `grp_${i % 50}`
    }));
    const staged = current.map((f, i) => (i % 5 === 0 ? { ...f, groupId: `grp_${(i + 1) % 50}` } : { ...f }));
    return { current, staged };
  };

  const small = makePair(500);
  const large = makePair(4000); // 8x input (64x under O(F^2))

  // Warmup
  diffStagedFacilities(small.current, small.staged);
  diffStagedFacilities(large.current, large.staged);

  const smallTimes = [];
  for (let i = 0; i < 9; i++) {
    const t0 = performance.now();
    diffStagedFacilities(small.current, small.staged);
    smallTimes.push(performance.now() - t0);
  }

  const largeTimes = [];
  for (let i = 0; i < 9; i++) {
    const t0 = performance.now();
    diffStagedFacilities(large.current, large.staged);
    largeTimes.push(performance.now() - t0);
  }

  const smallMedian = median(smallTimes);
  const largeMedian = median(largeTimes);
  const ratio = largeMedian / Math.max(smallMedian, 0.01);

  // Under O(F^2), 8x input scales ~64x (and takes >80ms at 4000F); under O(F), it scales ~8x and finishes in a few ms.
  assert.ok(
    largeMedian < 25,
    `Expected diffStagedFacilities(4000F) to complete in < 25ms, got ${largeMedian.toFixed(3)}ms`
  );
  assert.ok(
    ratio < 25,
    `Expected near-linear scaling for diffStagedFacilities (8x input ratio < 25x), got ${ratio.toFixed(2)}x (small=${smallMedian.toFixed(3)}ms, large=${largeMedian.toFixed(3)}ms)`
  );
});
