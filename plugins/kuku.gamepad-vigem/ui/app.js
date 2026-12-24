(function () {
  var META = {"id": "kuku.gamepad-vigem", "titleZh": "实体手柄透传与虚拟手柄", "titleEn": "Gamepad Passthrough & ViGEm", "descZh": "跨端手柄采集与 Windows ViGEmBus / Linux uinput 虚拟映射", "descEn": "Physical gamepad passthrough to Windows ViGEmBus or Linux uinput", "hasDevices": false, "hasExt": true, "extSchema": "gamepad.action", "schema": [{"key": "target_profile", "type": "select", "scope": "host", "default": "x360", "options": [{"value": "x360", "label": {"zh-CN": "Xbox 360", "en": "Xbox 360"}}, {"value": "ds4", "label": {"zh-CN": "DualShock 4", "en": "DualShock 4"}}], "label": {"zh-CN": "虚拟手柄型号", "en": "Virtual Gamepad Model"}}, {"key": "rumble_enabled", "type": "boolean", "scope": "controller", "default": true, "label": {"zh-CN": "启用震动回传", "en": "Enable Rumble Feedback"}}]};
  var seq = 1;
  var pending = {};
  var isZh = false;

  function call(method, params) {
    var id = seq++;
    return new Promise(function (resolve, reject) {
      pending[id] = { resolve: resolve, reject: reject };
      window.parent.postMessage({ jsonrpc: "2.0", id: id, method: method, params: params || {} }, "*");
    });
  }

  function setLog(txt) {
    var el = document.getElementById("log");
    if (el) el.textContent = String(txt);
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

  function renderConfigForm(cfg) {
    var card = document.getElementById("cfgCard");
    if (!card) return;
    while (card.firstChild) card.removeChild(card.firstChild);
    if (!META.schema || META.schema.length === 0) {
      var empty = document.createElement("pre");
      empty.textContent = isZh
        ? "此模块由宿主原生设置管理，点击下方按钮可同步状态。"
        : "Managed by host native settings. Configuration is synced automatically.";
      card.appendChild(empty);
      return;
    }
    var inputs = {};
    META.schema.forEach(function (field) {
      var row = document.createElement("div");
      row.className = "row";
      var lbl = document.createElement("label");
      var labelObj = field.label || {};
      lbl.textContent = (isZh ? labelObj["zh-CN"] : labelObj.en) || field.key;
      row.appendChild(lbl);
      var val = cfg && cfg[field.key] !== undefined ? cfg[field.key] : field.default;
      var ctrl;
      if (field.type === "boolean") {
        ctrl = document.createElement("input");
        ctrl.type = "checkbox";
        ctrl.checked = Boolean(val);
      } else if (field.type === "select") {
        ctrl = document.createElement("select");
        (field.options || []).forEach(function (opt) {
          var o = document.createElement("option");
          o.value = opt.value;
          o.textContent = (isZh ? (opt.label && opt.label["zh-CN"]) : (opt.label && opt.label.en)) || opt.value;
          ctrl.appendChild(o);
        });
        ctrl.value = String(val !== undefined ? val : "");
      } else if (field.type === "number") {
        ctrl = document.createElement("input");
        ctrl.type = "number";
        if (field.min !== undefined) ctrl.min = String(field.min);
        if (field.max !== undefined) ctrl.max = String(field.max);
        if (field.step !== undefined) ctrl.step = String(field.step);
        ctrl.value = String(val !== undefined ? val : 0);
      } else {
        ctrl = document.createElement("input");
        ctrl.type = field.type === "secret" ? "password" : "text";
        ctrl.value = String(val !== undefined ? val : "");
      }
      inputs[field.key] = { field: field, ctrl: ctrl };
      row.appendChild(ctrl);
      card.appendChild(row);
    });

    var actions = document.createElement("div");
    actions.className = "row";
    var saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "primary";
    saveBtn.textContent = isZh ? "保存配置" : "Save Config";
    saveBtn.addEventListener("click", function () {
      var patch = {};
      Object.keys(inputs).forEach(function (k) {
        var it = inputs[k];
        if (it.field.type === "boolean") patch[k] = Boolean(it.ctrl.checked);
        else if (it.field.type === "number") patch[k] = Number(it.ctrl.value);
        else patch[k] = String(it.ctrl.value);
      });
      call("config.set", { patch: patch }).then(function () {
        setLog(isZh ? "配置已保存。" : "Config saved.");
        return call("ui.toast", { message: isZh ? "已保存" : "Saved" });
      }).catch(function (e) { setLog(e.message); });
    });
    var resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.textContent = isZh ? "恢复默认" : "Reset";
    resetBtn.addEventListener("click", function () {
      call("config.reset").then(function () {
        return call("config.get");
      }).then(function (next) {
        renderConfigForm(next || {});
        setLog(isZh ? "已恢复默认配置。" : "Defaults restored.");
      }).catch(function (e) { setLog(e.message); });
    });
    actions.appendChild(saveBtn);
    actions.appendChild(resetBtn);
    card.appendChild(actions);
  }

  function applyLocale(locale) {
    isZh = String(locale || "").toLowerCase().indexOf("zh") === 0;
    document.getElementById("title").textContent = (isZh ? META.titleZh : META.titleEn) + " (ABI v1.3)";
    document.getElementById("desc").textContent = isZh ? META.descZh : META.descEn;
    var devLbl = document.getElementById("devLabel");
    if (devLbl) devLbl.textContent = isZh ? "目标设备" : "Device";
    var refBtn = document.getElementById("refreshBtn");
    if (refBtn) refBtn.textContent = isZh ? "刷新" : "Refresh";
    var extBtn = document.getElementById("extPingBtn");
    if (extBtn) extBtn.textContent = isZh ? "发送扩展指令" : "Send Action";
    call("config.get").then(function (cfg) { renderConfigForm(cfg || {}); }).catch(function () { renderConfigForm({}); });
  }

  function loadDevices() {
    if (!META.hasDevices) return;
    call("devices.list").then(function (res) {
      var sel = document.getElementById("devSelect");
      if (!sel) return;
      while (sel.firstChild) sel.removeChild(sel.firstChild);
      var hosts = (res && res.hosts) || [];
      if (hosts.length === 0) {
        var empty = document.createElement("option");
        empty.value = "";
        empty.textContent = isZh ? "暂无设备" : "No devices";
        sel.appendChild(empty);
        return;
      }
      hosts.forEach(function (h) {
        var o = document.createElement("option");
        o.value = h.host_id;
        o.textContent = (h.host_name || h.host_id) + (h.online ? "" : " (offline)");
        sel.appendChild(o);
      });
      if (res && res.activeHostId) sel.value = res.activeHostId;
    }).catch(function (e) { setLog(e.message); });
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

  var refBtn = document.getElementById("refreshBtn");
  if (refBtn) refBtn.addEventListener("click", loadDevices);
  var extBtn = document.getElementById("extPingBtn");
  if (extBtn) {
    extBtn.addEventListener("click", function () {
      var sel = document.getElementById("devSelect");
      var hostId = sel ? sel.value : "";
      call("ext.send", {
        schema: "kuku.ext." + META.extSchema + ".v1",
        payload: { plugin_id: META.id, action: "ping", host_id: hostId }
      }).then(function () {
        setLog(isZh ? "扩展指令已发送。" : "Extension action sent.");
      }).catch(function (e) { setLog(e.message); });
    });
  }

  call("ui.getDesignTokens").then(applyTokens).catch(function () {});
  call("host.info").then(function (info) { applyLocale(info && info.locale); }).catch(function () { applyLocale("en"); });
  loadDevices();
})();
