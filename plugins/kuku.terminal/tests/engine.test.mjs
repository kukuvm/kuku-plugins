import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("clampFontSize, normalizeShell, and estimateGrid compute PTY bounds", () => {
  assert.equal(E.clampFontSize(6), 10);
  assert.equal(E.clampFontSize(30), 24);
  assert.equal(E.normalizeShell("zsh"), "zsh");
  assert.equal(E.normalizeShell("unknown"), "auto");
  const grid = E.estimateGrid(1000, 600, 14);
  assert.ok(grid.cols >= 80 && grid.rows >= 20);
});
