import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("estimateBppBitrateKbps computes Dynamic Balance QoS v3 bitrate frontier", () => {
  assert.deepEqual(E.CODECS, ["auto", "h264", "hevc", "av1", "vp9"]);
  const kbps = E.estimateBppBitrateKbps(1920, 1080, 60, 0.08);
  assert.ok(kbps >= 8000 && kbps <= 12000);
});
