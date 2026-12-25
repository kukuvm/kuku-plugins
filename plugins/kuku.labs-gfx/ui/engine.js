/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuLabsGfxEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function normalizeHybridMode(raw) {
    return raw === "off" ? "off" : "auto";
  }
  function estimateStaticCodingSavingsPct(staticTileRatio) {
    var r = Math.max(0, Math.min(1, Number(staticTileRatio || 0.75)));
    return Math.round(r * 62);
  }
  return {
    normalizeHybridMode: normalizeHybridMode,
    estimateStaticCodingSavingsPct: estimateStaticCodingSavingsPct,
  };
});
