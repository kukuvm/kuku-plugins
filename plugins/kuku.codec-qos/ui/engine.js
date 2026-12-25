/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuCodecQosEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var CODECS = ["auto", "h264", "hevc", "av1", "vp9"];
  var ROUTES = ["auto", "direct_preferred", "relay_only"];
  function estimateBppBitrateKbps(width, height, fps, bpp) {
    var pixels = Math.max(640 * 360, Number(width || 1920) * Number(height || 1080));
    var f = Math.max(15, Math.min(144, Number(fps || 60)));
    var density = Number(bpp || 0.07);
    return Math.round((pixels * f * density) / 1000);
  }
  return { CODECS: CODECS, ROUTES: ROUTES, estimateBppBitrateKbps: estimateBppBitrateKbps };
});
