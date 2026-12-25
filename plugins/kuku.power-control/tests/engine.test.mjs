import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("normalizeMac and isValidIpv4Broadcast validate LAN WoL inputs", () => {
  assert.equal(E.normalizeMac("aa-bb-cc-11-22-33"), "AA:BB:CC:11:22:33");
  assert.equal(E.normalizeMac("invalid"), null);
  assert.equal(E.isValidIpv4Broadcast("192.168.1.255"), true);
  assert.equal(E.isValidIpv4Broadcast("999.1.1.1"), false);
});
