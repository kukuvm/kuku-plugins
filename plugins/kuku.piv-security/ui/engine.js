/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuPivSecurityEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var SUPPORTED_SLOTS = ["9A", "9D", "9C", "82", "83"];
  function summarizePivState(hostState, lockOnRemoval) {
    return {
      supported: Boolean(hostState && hostState.pivSupported),
      bound: Boolean(hostState && hostState.pivBound),
      autoLock: lockOnRemoval !== false,
      slotsLabel: SUPPORTED_SLOTS.join(" / "),
    };
  }
  return { SUPPORTED_SLOTS: SUPPORTED_SLOTS, summarizePivState: summarizePivState };
});
