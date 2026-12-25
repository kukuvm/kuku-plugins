/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuTouchKeymapEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var CONTROL_KINDS = [
    "key_button", "joystick_wasd", "dpad", "mouse_button",
    "macro_combo", "wheel_pad", "swipe_look", "modifier_latch"
  ];
  var SHARE_PREFIX = ["kuku-keymap:", "", "v1", ""].join("/");
  function clampOpacity(val) {
    var n = Math.round(Number(val || 75) / 5) * 5;
    if (!Number.isFinite(n)) return 75;
    return Math.max(15, Math.min(100, n));
  }
  function isValidShareCode(raw) {
    var s = String(raw || "").trim();
    return s.indexOf(SHARE_PREFIX) === 0 && s.length > SHARE_PREFIX.length + 4;
  }
  return {
    CONTROL_KINDS: CONTROL_KINDS,
    SHARE_PREFIX: SHARE_PREFIX,
    clampOpacity: clampOpacity,
    isValidShareCode: isValidShareCode,
  };
});
