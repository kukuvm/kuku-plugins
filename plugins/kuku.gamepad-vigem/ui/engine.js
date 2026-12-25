/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuGamepadEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function applyDeadzone(val, dz) {
    var v = Number(val || 0);
    var t = Number(dz === undefined ? 0.08 : dz);
    if (Math.abs(v) < t) return 0;
    return Math.round(v * 100) / 100;
  }
  function summarizePads(rawPads) {
    var list = Array.isArray(rawPads) ? rawPads : [];
    var out = [];
    for (var i = 0; i < list.length; i += 1) {
      var gp = list[i];
      if (!gp || !gp.connected) continue;
      var pressed = 0;
      for (var b = 0; b < (gp.buttons || []).length; b += 1) {
        if (gp.buttons[b] && gp.buttons[b].pressed) pressed += 1;
      }
      out.push({
        index: gp.index,
        id: String(gp.id || "Controller"),
        pressedCount: pressed,
        lx: applyDeadzone(gp.axes && gp.axes[0], 0.08),
        ly: applyDeadzone(gp.axes && gp.axes[1], 0.08),
      });
    }
    return out;
  }
  return { applyDeadzone: applyDeadzone, summarizePads: summarizePads };
});
