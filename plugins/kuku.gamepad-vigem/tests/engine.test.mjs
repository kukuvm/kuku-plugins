import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("applyDeadzone and summarizePads filter noise and summarize active controllers", () => {
  assert.equal(E.applyDeadzone(0.03, 0.08), 0);
  assert.equal(E.applyDeadzone(-0.654, 0.08), -0.65);
  const pads = E.summarizePads([
    null,
    { index: 0, connected: true, id: "Xbox Wireless", buttons: [{ pressed: true }, { pressed: false }], axes: [0.5, -0.02] },
  ]);
  assert.equal(pads.length, 1);
  assert.equal(pads[0].pressedCount, 1);
  assert.equal(pads[0].ly, 0);
});
