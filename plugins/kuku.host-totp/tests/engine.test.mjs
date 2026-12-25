import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("evaluateTotpPosture grades zero-secret host 2FA posture", () => {
  assert.deepEqual(E.evaluateTotpPosture({ totpEnabled: false }), { level: "off", badge: "warn" });
  assert.deepEqual(
    E.evaluateTotpPosture({ totpEnabled: true, totpMode: "password_and_totp" }),
    { level: "strict_2fa", badge: "ok" }
  );
});
