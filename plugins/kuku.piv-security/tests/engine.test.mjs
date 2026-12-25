import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("summarizePivState reports supported hardware PIV slots and lock policy", () => {
  const s = E.summarizePivState({ pivSupported: true, pivBound: true }, true);
  assert.equal(s.bound, true);
  assert.equal(s.autoLock, true);
  assert.ok(s.slotsLabel.includes("9A"));
});
