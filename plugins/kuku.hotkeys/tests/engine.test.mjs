import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("normalizeChord and formatChordForPlatform canonicalize modifier order", () => {
  assert.equal(E.normalizeChord(["Shift", "Ctrl", "b"]), "Ctrl+Shift+B");
  assert.equal(E.formatChordForPlatform("Meta+Alt+H", "macos"), "Cmd+Opt+H");
});
