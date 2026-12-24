(function () {
  var seq = 1;
  var pending = {};
  function call(method, params) {
    var id = seq++;
    return new Promise(function (resolve, reject) {
      pending[id] = { resolve: resolve, reject: reject };
      window.parent.postMessage({ jsonrpc: "2.0", id: id, method: method, params: params || {} }, "*");
    });
  }
  function applyTokens(p) {
    if (!p) return;
    if (p.theme) document.documentElement.dataset.kukuTheme = p.theme;
    if (p.tokens) Object.keys(p.tokens).forEach(function (k) { if (k.indexOf("--kuku-") === 0) document.documentElement.style.setProperty(k, String(p.tokens[k])); });
  }
  function applyLocale(locale) {
    document.getElementById("title").textContent = String(locale || "").toLowerCase().indexOf("zh") === 0 ? "远程电源与唤醒 (ABI v1.3)" : "Remote Power & WoL (ABI v1.3)";
  }
  window.addEventListener("message", function (ev) {
    var m = ev.data;
    if (!m || m.jsonrpc !== "2.0") return;
    if (m.method === "event.theme.tokensChanged") { applyTokens(m.params); return; }
    if (m.method === "event.locale.changed") { applyLocale(m.params && m.params.locale); return; }
    if (m.method === "event.devices.changed") { loadDevices(); return; }
    var slot = pending[m.id];
    if (!slot) return;
    delete pending[m.id];
    if (m.error) slot.reject(new Error(m.error.message || "RPC error"));
    else slot.resolve(m.result);
  });
  function loadDevices() {
    call("devices.list").then(function (res) {
      var sel = document.getElementById("device");
      sel.textContent = "";
      ((res && res.hosts) || []).forEach(function (h) {
        var opt = document.createElement("option");
        opt.value = h.host_id;
        opt.textContent = h.host_name || h.host_id;
        sel.appendChild(opt);
      });
    }).catch(function () {});
  }
  function sendPower(action) {
    var hostId = document.getElementById("device").value || "";
    var broadcast = document.getElementById("broadcast").value.trim() || "255.255.255.255";
    call("ext.send", { schema: "ext.plugin.kuku.power-control." + action, payload: { hostId: hostId, broadcast: broadcast } })
      .then(function () { document.getElementById("log").textContent = "Dispatched: " + action; return call("ui.toast", { message: "Power action: " + action }); })
      .catch(function (e) { document.getElementById("log").textContent = e.message; });
  }
  document.getElementById("saveBtn").addEventListener("click", function () {
    call("config.set", { patch: { wol_broadcast_addr: document.getElementById("broadcast").value.trim() || "255.255.255.255" } })
      .then(function () { document.getElementById("log").textContent = "Broadcast saved."; }).catch(function (e) { document.getElementById("log").textContent = e.message; });
  });
  document.getElementById("wakeBtn").addEventListener("click", function () { sendPower("wake"); });
  document.getElementById("rebootBtn").addEventListener("click", function () { sendPower("reboot"); });
  document.getElementById("shutdownBtn").addEventListener("click", function () { sendPower("shutdown"); });
  call("ui.getDesignTokens").then(applyTokens).catch(function () {});
  call("host.info").then(function (info) { applyLocale(info.locale); }).catch(function () {});
  call("config.get").then(function (cfg) { document.getElementById("broadcast").value = (cfg && cfg.wol_broadcast_addr) || "255.255.255.255"; }).catch(function () {});
  loadDevices();
})();
