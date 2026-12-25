import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("estimateUplinkKbps computes Opus voice packet budget", () => {
  const mono = E.estimateUplinkKbps(1, 20, true);
  const stereo = E.estimateUplinkKbps(2, 20, true);
  assert.ok(mono >= 30 && mono <= 60);
  assert.ok(stereo > mono);
});
