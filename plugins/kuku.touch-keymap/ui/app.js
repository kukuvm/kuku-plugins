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
    document.getElementById("title").textContent = String(locale || "").toLowerCase().indexOf("zh") === 0 ? "触控虚拟键位映射 (ABI v1.3)" : "Touch Keymap Overlay (ABI v1.3)";
  }
  window.addEventListener("message", function (ev) {
    var m = ev.data;
    if (!m || m.jsonrpc !== "2.0") return;
    if (m.method === "event.theme.tokensChanged") { applyTokens(m.params); return; }
    if (m.method === "event.locale.changed") { applyLocale(m.params && m.params.locale); return; }
    var slot = pending[m.id];
    if (!slot) return;
    delete pending[m.id];
    if (m.error) slot.reject(new Error(m.error.message || "RPC error"));
    else slot.resolve(m.result);
  });
  var op = document.getElementById("opacity");
  var opVal = document.getElementById("opVal");
  op.addEventListener("input", function () { opVal.textContent = op.value + "%"; });
  document.getElementById("saveBtn").addEventListener("click", function () {
    var val = Number(op.value || 75);
    var preset = document.getElementById("preset").value;
    call("config.set", { patch: { default_opacity: val } })
      .then(function () { return call("ext.send", { schema: "ext.plugin.kuku.touch-keymap.preset", payload: { preset: preset, opacity: val } }); })
      .then(function () { document.getElementById("log").textContent = "Applied " + preset + " @ " + val + "%"; })
      .catch(function (e) { document.getElementById("log").textContent = e.message; });
  });
  call("ui.getDesignTokens").then(applyTokens).catch(function () {});
  call("host.info").then(function (info) { applyLocale(info.locale); }).catch(function () {});
  call("config.get").then(function (cfg) {
    if (cfg && cfg.default_opacity) { op.value = String(cfg.default_opacity); opVal.textContent = op.value + "%"; }
  }).catch(function () {});
})();
