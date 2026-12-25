import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("parsePort and isValidTargetHost validate TCP and IPv6 endpoints", () => {
  assert.equal(E.parsePort("8080"), 8080);
  assert.equal(E.parsePort("0"), null);
  assert.equal(E.parsePort("70000"), null);
  assert.equal(E.isValidTargetHost("127.0.0.1"), true);
  assert.equal(E.isValidTargetHost("[::1]"), true);
  assert.equal(E.isValidTargetHost("db.internal.local"), true);
  assert.equal(E.isValidTargetHost("bad host"), false);
});

test("validateRuleDraft and formatAddr support TCP and SOCKS5 modes", () => {
  assert.equal(E.formatAddr("::1", 8080), "[::1]:8080");
  assert.deepEqual(
    E.validateRuleDraft({ mode: "socks5", localPort: "10808" }),
    { ok: true, mode: "socks5", localPort: 10808, targetHost: "127.0.0.1", targetPort: 0 }
  );
  assert.equal(E.isHttpOpenableRule({ mode: "tcp", local_port: 5173, target_port: 5173 }), true);
  assert.equal(E.isHttpOpenableRule({ mode: "socks5", local_port: 10808, target_port: 0 }), false);
});
