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

test("port-mapping plugin sends rule_id and auto_start and reads rule_id on edit/toggle/delete (fb_929174db)", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const appSrc = fs.readFileSync(path.join(dir, "..", "ui", "app.js"), "utf8");

  assert.match(appSrc, /var ruleId = r\.rule_id \|\| r\.id;/);
  assert.match(appSrc, /rule_id: ed\.id \|\| undefined,/);
  assert.match(appSrc, /auto_start: ed\.autoStart !== false,/);
  assert.doesNotMatch(appSrc, /portMapping\.toggleRule", \{ ruleId: r\.id,/);
  assert.doesNotMatch(appSrc, /portMapping\.deleteRule", \{ ruleId: r\.id \}/);
});
