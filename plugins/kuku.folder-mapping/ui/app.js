(function () {
  var nextId = 1;
  var pending = {};
  var devices = [];

  function call(method, params) {
    var id = nextId++;
    return new Promise(function (resolve, reject) {
      pending[id] = { resolve: resolve, reject: reject };
      window.parent.postMessage(
        { jsonrpc: "2.0", id: id, method: method, params: params || {} },
        "*"
      );
    });
  }

  function applyTokens(params) {
    if (!params) return;
    if (params.theme) document.documentElement.dataset.kukuTheme = params.theme;
    if (params.dir) document.documentElement.dir = params.dir;
    if (params.tokens) {
      Object.keys(params.tokens).forEach(function (k) {
        if (k.indexOf("--kuku-") === 0) {
          document.documentElement.style.setProperty(k, String(params.tokens[k]));
        }
      });
    }
  }

  function applyLocale(locale) {
    var isZh = String(locale || "").toLowerCase().indexOf("zh") === 0;
    document.getElementById("title").textContent = isZh
      ? "文件夹映射与同步 (ABI v1.3)"
      : "Folder Mapping (ABI v1.3)";
  }

  window.addEventListener("message", function (ev) {
    var msg = ev.data;
    if (!msg || msg.jsonrpc !== "2.0") return;
    if (msg.method === "event.theme.tokensChanged") {
      applyTokens(msg.params);
      return;
    }
    if (msg.method === "event.locale.changed") {
      applyLocale(msg.params && msg.params.locale);
      return;
    }
    if (msg.method === "event.devices.changed") {
      refreshDevices();
      return;
    }
    var slot = pending[msg.id];
    if (!slot) return;
    delete pending[msg.id];
    if (msg.error) slot.reject(new Error(msg.error.message || "RPC error"));
    else slot.resolve(msg.result);
  });

  function setLog(text) {
    document.getElementById("log").textContent = text;
  }

  function refreshDevices() {
    call("devices.list").then(function (res) {
      devices = res && Array.isArray(res.hosts) ? res.hosts : [];
      var sel = document.getElementById("device");
      sel.textContent = "";
      if (devices.length === 0) {
        var optEmpty = document.createElement("option");
        optEmpty.value = "";
        optEmpty.textContent = "No connected devices";
        sel.appendChild(optEmpty);
        return;
      }
      devices.forEach(function (h) {
        var targetId = h.targets && h.targets[0] ? h.targets[0].id : "display-0";
        var opt = document.createElement("option");
        opt.value = h.host_id + "::" + targetId;
        opt.textContent = h.host_name;
        sel.appendChild(opt);
      });
    }).catch(function (err) {
      setLog("devices.list error: " + err.message);
    });
  }

  function selectedTarget() {
    var raw = document.getElementById("device").value || "";
    var parts = raw.split("::");
    return { hostId: parts[0] || "", targetId: parts[1] || "display-0" };
  }

  function diffFiles(localEntries, remoteEntries, direction) {
    var loc = {};
    var rem = {};
    (localEntries || []).forEach(function (e) { if (!e.is_dir) loc[e.name] = e; });
    (remoteEntries || []).forEach(function (e) { if (!e.is_dir) rem[e.name] = e; });
    var up = [];
    var down = [];
    var canUp = direction === "bidirectional" || direction === "local_to_remote";
    var canDown = direction === "bidirectional" || direction === "remote_to_local" || direction === "readonly_mirror";
    var keys = Object.keys(Object.assign({}, loc, rem)).sort();
    keys.forEach(function (k) {
      var l = loc[k];
      var r = rem[k];
      if (l && !r && canUp) up.push(l);
      else if (!l && r && canDown) down.push(r);
      else if (l && r) {
        if (l.modified_ms > r.modified_ms + 1000 && canUp) up.push(l);
        else if (r.modified_ms > l.modified_ms + 1000 && canDown) down.push(r);
      }
    });
    return { up: up, down: down };
  }

  function runPreviewOrSync(execute) {
    var t = selectedTarget();
    var localPath = document.getElementById("localPath").value.trim();
    var remotePath = document.getElementById("remotePath").value.trim();
    var direction = document.getElementById("direction").value;
    if (!t.hostId || !localPath || !remotePath) {
      setLog("Select a device and enter local/remote paths.");
      return;
    }
    Promise.all([
      call("fs.listLocal", { path: localPath }),
      call("fs.listRemote", { hostId: t.hostId, targetId: t.targetId, path: remotePath })
    ]).then(function (pair) {
      var plan = diffFiles(pair[0].entries, pair[1].entries, direction);
      if (!execute) {
        setLog(
          "Diff preview\n" +
          "Upload (" + plan.up.length + "): " + plan.up.map(function (f) { return f.name; }).join(", ") + "\n" +
          "Download (" + plan.down.length + "): " + plan.down.map(function (f) { return f.name; }).join(", ")
        );
        return;
      }
      var tasks = [];
      plan.up.forEach(function (f) {
        tasks.push(call("fs.pushFile", { hostId: t.hostId, targetId: t.targetId, localPath: f.path, remoteDir: remotePath }));
      });
      plan.down.forEach(function (f) {
        tasks.push(call("fs.pullFile", { hostId: t.hostId, targetId: t.targetId, remotePath: f.path, localDir: localPath }));
      });
      return Promise.all(tasks).then(function () {
        var msg = "Synced +" + plan.up.length + " / -" + plan.down.length;
        setLog(msg);
        return call("ui.toast", { message: msg });
      });
    }).catch(function (err) {
      setLog("Error: " + err.message);
    });
  }

  document.getElementById("previewBtn").addEventListener("click", function () { runPreviewOrSync(false); });
  document.getElementById("syncBtn").addEventListener("click", function () { runPreviewOrSync(true); });
  document.getElementById("saveBtn").addEventListener("click", function () {
    call("config.set", {
      patch: {
        default_direction: document.getElementById("direction").value
      }
    }).then(function () {
      return call("ui.toast", { message: "Saved plugin config" });
    }).then(function () {
      setLog("Saved default_direction.");
    }).catch(function (err) {
      setLog("Save error: " + err.message);
    });
  });

  call("ui.getDesignTokens").then(applyTokens).catch(function () {});

  Promise.all([call("host.info"), call("config.get")]).then(function (pair) {
    var info = pair[0] || {};
    var cfg = pair[1] || {};
    applyLocale(info.locale);
    document.getElementById("status").textContent =
      "ABI v" + (info.abi_version || "?") + " | Host " + (info.app_version || "?") + " (" + (info.platform || "?") + ")";
    if (cfg.default_direction) {
      document.getElementById("direction").value = cfg.default_direction;
    }
    refreshDevices();
  }).catch(function (err) {
    document.getElementById("status").textContent = "Bridge error: " + err.message;
  });
})();
