/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuMicUplinkEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function estimateUplinkKbps(channels, frameMs, fecEnabled) {
    var base = Number(channels) === 2 ? 48 : 28;
    var overhead = Math.round(1000 / Math.max(10, Number(frameMs || 20))) * 0.35;
    var fec = fecEnabled ? 1.18 : 1.0;
    return Math.round((base + overhead) * fec);
  }
  return { estimateUplinkKbps: estimateUplinkKbps };
});
