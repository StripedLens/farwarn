import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { resolveQuietHoursAndSnoozeGate } from "../src/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(__dirname, "../../shared/quiet-hours-gate-parity.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));

test("shared quiet-hours and snooze gate parity fixture", async (t) => {
  assert.ok(Array.isArray(fixture.cases) && fixture.cases.length > 0, "parity fixture must contain test cases");

  for (const tc of fixture.cases) {
    await t.test(tc.name, () => {
      const actual = resolveQuietHoursAndSnoozeGate(tc.initialLevel, {
        quietHours: tc.quietHours,
        timeZone: tc.timeZone,
        snooze: tc.snooze,
        now: Date.parse(tc.nowIso)
      });

      assert.equal(actual.effectiveLevel, tc.expected.effectiveLevel, `${tc.name}: effectiveLevel`);
      assert.equal(actual.suppressedBySnooze, tc.expected.suppressedBySnooze, `${tc.name}: suppressedBySnooze`);
      assert.equal(
        actual.suppressedByQuietHours,
        tc.expected.suppressedByQuietHours,
        `${tc.name}: suppressedByQuietHours`
      );
      assert.equal(
        actual.steppedDownByQuietHours,
        tc.expected.steppedDownByQuietHours,
        `${tc.name}: steppedDownByQuietHours`
      );
      assert.equal(actual.inQuietHours, tc.expected.inQuietHours, `${tc.name}: inQuietHours`);
    });
  }
});
