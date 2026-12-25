/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuVmProviderEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function isVmTarget(tg, hostName) {
    if (!tg) return false;
    if (tg.node_kind === "kuku_vm_instance") return true;
    if (tg.capabilities && tg.capabilities.vm_lifecycle) return true;
    return /kukuvm|emulator|mumu|ldplayer|avd/i.test(String(hostName || ""));
  }
  function collectVmInstances(hosts, showStopped) {
    var out = [];
    (Array.isArray(hosts) ? hosts : []).forEach(function (h) {
      (Array.isArray(h.targets) ? h.targets : []).forEach(function (tg) {
        if (!isVmTarget(tg, h.host_name)) return;
        var running = tg.status === "ready" || tg.status === "online" || tg.status === "running";
        if (!showStopped && !running) return;
        out.push({
          hostId: h.host_id,
          hostName: h.host_name,
          targetId: tg.id,
          name: tg.name || tg.id,
          status: tg.status || "stopped",
          running: running,
        });
      });
    });
    return out;
  }
  return { isVmTarget: isVmTarget, collectVmInstances: collectVmInstances };
});
