/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuPowerControlEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function normalizeMac(raw) {
    var hex = String(raw || "").replace(/[^0-9a-fA-F]/g, "").toUpperCase();
    if (hex.length !== 12) return null;
    return hex.match(/.{2}/g).join(":");
  }
  function isValidIpv4Broadcast(ip) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(ip || "").trim());
    if (!m) return false;
    return [m[1], m[2], m[3], m[4]].every(function (x) {
      var n = Number(x);
      return n >= 0 && n <= 255;
    });
  }
  function filterWakeableDevices(devices) {
    return (Array.isArray(devices) ? devices : []).filter(function (d) {
      return Boolean(d && d.id && !d.isSelf);
    });
  }
  return {
    normalizeMac: normalizeMac,
    isValidIpv4Broadcast: isValidIpv4Broadcast,
    filterWakeableDevices: filterWakeableDevices,
  };
});
