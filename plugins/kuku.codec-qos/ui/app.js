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
    if (p.dir) document.documentElement.dir = p.dir;
    if (p.tokens) {
      Object.keys(p.tokens).forEach(function (k) {
        if (k.indexOf("--kuku-") === 0) document.documentElement.style.setProperty(k, String(p.tokens[k]));
      });
    }
  }

  function applyLocale(locale) {
    var zh = String(locale || "").toLowerCase().indexOf("zh") === 0;
    document.getElementById("title").textContent = zh ? "编解码与码率调优 (ABI v1.3)" : "Codec & Bitrate Tuning (ABI v1.3)";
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

  function refresh() {
    Promise.all([call("network.getStats"), call("network.getPolicy"), call("media.getQos")]).then(function (arr) {
      var st = arr[0] || {};
      var np = arr[1] || {};
      var qos = arr[2] || {};
      document.getElementById("stats").textContent =
        "Transport: " + (st.transportKind || "unknown") + " | RTT: " + (st.rttMs || 0) + " ms | FPS: " + (st.fps || 0);
      if (qos.preferred_codec) document.getElementById("codec").value = qos.preferred_codec;
      if (qos.profile) document.getElementById("profile").value = qos.profile;
      if (qos.target_fps) document.getElementById("fps").value = qos.target_fps;
      if (qos.max_bitrate_kbps) document.getElementById("bitrate").value = qos.max_bitrate_kbps;
      if (qos.data_compression) document.getElementById("comp").value = qos.data_compression;
      if (np.route_mode) document.getElementById("route").value = np.route_mode;
    }).catch(function (e) { document.getElementById("log").textContent = e.message; });
  }

  document.getElementById("applyBtn").addEventListener("click", function () {
    Promise.all([
      call("network.setPolicy", { route_mode: document.getElementById("route").value }),
      call("media.setQos", {
        preferred_codec: document.getElementById("codec").value,
        profile: document.getElementById("profile").value,
        target_fps: Number(document.getElementById("fps").value || 60),
        max_bitrate_kbps: Number(document.getElementById("bitrate").value || 12000),
        data_compression: document.getElementById("comp").value
      })
    ]).then(function (res) {
      document.getElementById("log").textContent = JSON.stringify(res, null, 2);
      return call("ui.toast", { message: "QoS policy updated" });
    }).catch(function (e) { document.getElementById("log").textContent = e.message; });
  });

  call("ui.getDesignTokens").then(applyTokens).catch(function () {});
  call("host.info").then(function (info) { applyLocale(info.locale); }).catch(function () {});
  refresh();
})();
