import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("normalizeHybridMode and estimateStaticCodingSavingsPct validate kuku-tile settings", () => {
  assert.equal(E.normalizeHybridMode("auto"), "auto");
  assert.equal(E.normalizeHybridMode("off"), "off");
  assert.equal(E.estimateStaticCodingSavingsPct(0.5), 31);
});
