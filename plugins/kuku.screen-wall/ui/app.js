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
    document.getElementById("title").textContent = String(locale || "").toLowerCase().indexOf("zh") === 0 ? "多机屏幕墙 (ABI v1.3)" : "Multi-Screen Wall (ABI v1.3)";
  }
  window.addEventListener("message", function (ev) {
    var m = ev.data;
    if (!m || m.jsonrpc !== "2.0") return;
    if (m.method === "event.theme.tokensChanged") { applyTokens(m.params); return; }
    if (m.method === "event.locale.changed") { applyLocale(m.params && m.params.locale); return; }
    if (m.method === "event.devices.changed") { refresh(); return; }
    var slot = pending[m.id];
    if (!slot) return;
    delete pending[m.id];
    if (m.error) slot.reject(new Error(m.error.message || "RPC error"));
    else slot.resolve(m.result);
  });
  function refresh() {
    call("devices.list").then(function (res) {
      var grid = document.getElementById("grid");
      grid.textContent = "";
      var hosts = (res && res.hosts) || [];
      if (hosts.length === 0) {
        var empty = document.createElement("div");
        empty.className = "meta";
        empty.textContent = "No connected devices.";
        grid.appendChild(empty);
        return;
      }
      hosts.forEach(function (h) {
        var tile = document.createElement("div");
        tile.className = "tile";
        var name = document.createElement("strong");
        name.textContent = h.host_name || h.host_id;
        var meta = document.createElement("div");
        meta.className = "meta";
        meta.textContent = (h.host_platform || "host") + " · " + (h.online ? "Online" : "Offline");
        var btn = document.createElement("button");
        btn.className = "primary";
        btn.type = "button";
        btn.textContent = "Pin / Focus";
        btn.addEventListener("click", function () {
          call("ext.send", { schema: "ext.plugin.kuku.screen-wall.focus", payload: { hostId: h.host_id } }).catch(function () {});
        });
        tile.appendChild(name);
        tile.appendChild(meta);
        tile.appendChild(btn);
        grid.appendChild(tile);
      });
    }).catch(function () {});
  }
  document.getElementById("saveBtn").addEventListener("click", function () {
    call("config.set", { patch: { refresh_interval_sec: Number(document.getElementById("interval").value || 3) } }).then(function () {
      return call("ui.toast", { message: "Saved wall refresh interval" });
    }).catch(function () {});
  });
  document.getElementById("refreshBtn").addEventListener("click", refresh);
  call("ui.getDesignTokens").then(applyTokens).catch(function () {});
  call("host.info").then(function (info) { applyLocale(info.locale); }).catch(function () {});
  call("config.get").then(function (cfg) { if (cfg && cfg.refresh_interval_sec) document.getElementById("interval").value = cfg.refresh_interval_sec; }).catch(function () {});
  refresh();
})();
