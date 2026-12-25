/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuHotkeysEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var ORDER = { Ctrl: 1, Alt: 2, Shift: 3, Meta: 4 };
  function normalizeChord(parts) {
    var list = (Array.isArray(parts) ? parts : String(parts || "").split("+"))
      .map(function (s) { return String(s || "").trim(); })
      .filter(Boolean);
    var mods = [];
    var keys = [];
    list.forEach(function (k) {
      if (ORDER[k]) {
        if (mods.indexOf(k) < 0) mods.push(k);
      } else {
        keys.push(k.length === 1 ? k.toUpperCase() : k);
      }
    });
    mods.sort(function (a, b) { return ORDER[a] - ORDER[b]; });
    return mods.concat(keys.slice(0, 1)).join("+");
  }
  function formatChordForPlatform(chord, platform) {
    var isMac = /mac|darwin/i.test(String(platform || ""));
    if (!isMac) return String(chord || "");
    return String(chord || "")
      .replace(/\bMeta\b/g, "Cmd")
      .replace(/\bAlt\b/g, "Opt");
  }
  return { normalizeChord: normalizeChord, formatChordForPlatform: formatChordForPlatform };
});
