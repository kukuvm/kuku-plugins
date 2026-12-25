/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuTerminalEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var SHELLS = ["auto", "zsh", "bash", "powershell"];
  function clampFontSize(val) {
    var n = Math.round(Number(val || 13));
    if (!Number.isFinite(n)) return 13;
    return Math.max(10, Math.min(24, n));
  }
  function normalizeShell(raw) {
    return SHELLS.indexOf(raw) >= 0 ? raw : "auto";
  }
  function estimateGrid(widthPx, heightPx, fontSize) {
    var fs = clampFontSize(fontSize);
    var cellW = Math.max(6, Math.round(fs * 0.62));
    var cellH = Math.max(12, Math.round(fs * 1.35));
    return {
      cols: Math.max(40, Math.floor(Number(widthPx || 800) / cellW)),
      rows: Math.max(12, Math.floor(Number(heightPx || 480) / cellH)),
    };
  }
  function collectTerminalTargets(hosts) {
    var out = [];
    (Array.isArray(hosts) ? hosts : []).forEach(function (h) {
      if (!h || !h.connected) return;
      var tg = (h.targets && h.targets[0]) || { id: "0", name: h.host_name };
      out.push({
        hostId: h.host_id,
        targetId: tg.id,
        label: h.host_name + " (" + (h.host_platform || "host") + ")",
      });
    });
    return out;
  }
  return {
    SHELLS: SHELLS,
    clampFontSize: clampFontSize,
    normalizeShell: normalizeShell,
    estimateGrid: estimateGrid,
    collectTerminalTargets: collectTerminalTargets,
  };
});
