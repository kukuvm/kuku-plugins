/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuHostTotpEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function evaluateTotpPosture(st) {
    if (!st || !st.totpEnabled) return { level: "off", badge: "warn" };
    if (st.totpMode === "password_and_totp") return { level: "strict_2fa", badge: "ok" };
    return { level: "totp_only", badge: "ok" };
  }
  return { evaluateTotpPosture: evaluateTotpPosture };
});
