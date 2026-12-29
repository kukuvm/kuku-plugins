/* SPDX-License-Identifier: Apache-2.0 */
(function () {
  "use strict";
  (function stampSurfaceAttr() {
    try {
      var q = new URLSearchParams((window.location && window.location.search) || "");
      var surfMode = q.get("surface") || "workspace";
      var th = q.get("theme");
      if (document.documentElement) {
        document.documentElement.dataset.kukuSurface = surfMode;
        if (th === "dark" || th === "light") {
          document.documentElement.dataset.kukuTheme = th;
        }
      }
    } catch (_e) {}
  })();
  var E = globalThis.KuKuFolderMappingEngine;
  var SVG_NS = ["http:", "", "www.w3.org", "2000", "svg"].join("/");
  var nextRpcId = 1;
  var pendingRpc = {};

  function getSurfaceMode() {
    try {
      var q = new URLSearchParams(window.location.search || "");
      var s = q.get("surface");
      if (s === "settings" || s === "modal" || s === "workspace" || s === "toolbar") return s;
    } catch (_e) {}
    return "workspace";
  }

  var hostReady = false;
  var bootTimer = null;
  var bootQueue = [];
  var lastReportedError = "";
  var reportedErrorCount = 0;
  var SLOW_RPC_METHODS = {
    "devices.connect": 45000,
    "fs.pickUploadFiles": 60000,
    "fs.pushFile": 60000,
    "fs.pullFile": 60000,
    "fs.listRemote": 60000,
    "apps.pickApk": 60000,
    "apps.installApk": 60000,
    "portMapping.probeTarget": 60000,
    "virtualDisplay.launch": 60000,
    "powerControl.applyHostWolSetup": 60000,
  };

  function reportPluginError(raw) {
    try {
      var message = String((raw && (raw.message || raw)) || "Unhandled plugin error").slice(0, 400);
      if (!message || message === lastReportedError || reportedErrorCount >= 5) return;
      lastReportedError = message;
      reportedErrorCount += 1;
      window.parent.postMessage({ jsonrpc: "2.0", method: "plugin.error", params: { message: message } }, "*");
    } catch (_e) {}
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("error", function (ev) {
      reportPluginError((ev && (ev.error || ev.message)) || "Script error");
    });
    window.addEventListener("unhandledrejection", function (ev) {
      reportPluginError((ev && ev.reason) || "Unhandled promise rejection");
    });
  }

  function markHostReady() {
    if (hostReady) return;
    hostReady = true;
    if (bootTimer) {
      clearInterval(bootTimer);
      bootTimer = null;
    }
    var queued = bootQueue.splice(0, bootQueue.length);
    for (var qi = 0; qi < queued.length; qi += 1) {
      var item = queued[qi];
      if (item && pendingRpc[item.id]) {
        try { window.parent.postMessage(item.reqMsg, "*"); } catch (_e) {}
      }
    }
  }

  function ensureBootHandshake() {
    if (hostReady || bootTimer) return;
    var ping = function () {
      if (hostReady) {
        if (bootTimer) { clearInterval(bootTimer); bootTimer = null; }
        return;
      }
      try {
        window.parent.postMessage({ jsonrpc: "2.0", id: "__boot__", method: "host.info", params: {} }, "*");
      } catch (_e) {}
    };
    ping();
    bootTimer = setInterval(ping, 150);
  }

  function callRpc(method, params) {
    var id = nextRpcId++;
    var reqMsg = { jsonrpc: "2.0", id: id, method: method, params: params || {} };
    var timeoutMs = SLOW_RPC_METHODS[method] || 15000;
    return new Promise(function (resolve, reject) {
      var timeoutTimer = setTimeout(function () {
        if (pendingRpc[id]) {
          delete pendingRpc[id];
          reject(new Error("rpc timeout: " + method));
        }
      }, timeoutMs);
      pendingRpc[id] = {
        reqMsg: reqMsg,
        resolve: function (val) {
          clearTimeout(timeoutTimer);
          resolve(val);
        },
        reject: function (err) {
          clearTimeout(timeoutTimer);
          reject(err);
        },
      };
      if (hostReady) {
        try { window.parent.postMessage(reqMsg, "*"); } catch (_e) {}
      } else {
        bootQueue.push({ id: id, reqMsg: reqMsg });
        ensureBootHandshake();
      }
    });
  }

  function applyTokens(payload) {
    if (!payload) return;
    if (payload.theme) document.documentElement.dataset.kukuTheme = payload.theme;
    if (payload.dir) document.documentElement.dir = payload.dir;
    if (payload.tokens) {
      var ks = Object.keys(payload.tokens);
      for (var i = 0; i < ks.length; i += 1) {
        if (ks[i].indexOf("--kuku-") === 0) {
          document.documentElement.style.setProperty(ks[i], String(payload.tokens[ks[i]]));
        }
      }
    }
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearEl(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function iconSvg(kind) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "15");
    svg.setAttribute("height", "15");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    function add(tag, attrs) {
      var c = document.createElementNS(SVG_NS, tag);
      var ks = Object.keys(attrs);
      for (var i = 0; i < ks.length; i += 1) c.setAttribute(ks[i], String(attrs[ks[i]]));
      svg.appendChild(c);
    }
    if (kind === "folder") {
      add("path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" });
    } else if (kind === "file") {
      add("path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" });
      add("polyline", { points: "14 2 14 8 20 8" });
    } else if (kind === "refresh") {
      add("path", { d: "M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" });
      add("path", { d: "M3 3v5h5" });
      add("path", { d: "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" });
      add("path", { d: "M16 16h5v5" });
    } else if (kind === "plus") {
      add("line", { x1: 12, y1: 5, x2: 12, y2: 19 });
      add("line", { x1: 5, y1: 12, x2: 19, y2: 12 });
    } else if (kind === "trash") {
      add("path", { d: "M3 6h18" });
      add("path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" });
      add("path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" });
    } else if (kind === "upload") {
      add("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" });
      add("polyline", { points: "17 8 12 3 7 8" });
      add("line", { x1: 12, y1: 3, x2: 12, y2: 15 });
    } else if (kind === "download") {
      add("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" });
      add("polyline", { points: "7 10 12 15 17 10" });
      add("line", { x1: 12, y1: 15, x2: 12, y2: 3 });
    } else if (kind === "play") {
      add("polygon", { points: "6 3 20 12 6 21 6 3" });
    } else if (kind === "copy") {
      add("rect", { x: 9, y: 9, width: 13, height: 13, rx: 2 });
      add("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" });
    } else if (kind === "shield") {
      add("path", { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" });
    } else if (kind === "terminal") {
      add("polyline", { points: "4 17 10 11 4 5" });
      add("line", { x1: 12, y1: 19, x2: 20, y2: 19 });
    } else if (kind === "power") {
      add("path", { d: "M18.36 6.64a9 9 0 1 1-12.73 0" });
      add("line", { x1: 12, y1: 2, x2: 12, y2: 12 });
    } else {
      add("rect", { x: 2, y: 3, width: 20, height: 14, rx: 2 });
      add("line", { x1: 8, y1: 21, x2: 16, y2: 21 });
      add("line", { x1: 12, y1: 17, x2: 12, y2: 21 });
    }
    return svg;
  }

  function makeSwitch(checked, onToggle, disabled) {
    var btn = el("button", "kp-switch" + (checked ? " is-on" : ""));
    btn.type = "button";
    btn.setAttribute("role", "switch");
    btn.setAttribute("aria-checked", checked ? "true" : "false");
    btn.disabled = Boolean(disabled);
    btn.addEventListener("click", function () {
      if (!btn.disabled) onToggle(!checked);
    });
    return btn;
  }

  var surface = getSurfaceMode();
  var appEl = document.getElementById("app");
  if (surface === "settings") appEl.classList.add("is-settings");

  var state = {
    messages: {},
    config: {
      default_direction: "bidirectional",
      default_excludes: E.DEFAULT_EXCLUDES,
      readonly_guard: true,
    },
    hosts: [],
    inventory: { cloudNodes: [], discovered: [], bookmarks: [] },
    rules: [],
    draft: {
      hostId: "",
      name: "",
      localPath: "",
      remotePath: "",
      direction: "bidirectional",
      excludePatterns: E.DEFAULT_EXCLUDES,
    },
    previews: {},
    busyRuleId: null,
  };

  function t(key, params) {
    var raw = (state.messages && state.messages[key]) || key;
    if (!params) return raw;
    return raw.replace(/\{(\w+)\}/g, function (_, k) {
      return params[k] !== undefined && params[k] !== null ? String(params[k]) : "";
    });
  }

  function saveRules(next) {
    state.rules = next;
    render();
    return callRpc("storage.setJson", { key: "folder_mapping_rules", value: next }).catch(function () {});
  }

  function listSelectableDevices() {
    var out = [];
    var seen = {};
    (state.hosts || []).forEach(function (h) {
      if (!h || !h.connected || !h.targets || !h.targets.length || seen[h.host_id]) return;
      seen[h.host_id] = true;
      out.push({
        host_id: h.host_id,
        host_name: h.host_name || h.host_id,
        host_platform: h.host_platform || "",
        target_id: h.targets[0].id,
        connected: true,
        addr: h.addr || "",
      });
    });
    var inv = state.inventory || {};
    (inv.cloudNodes || []).forEach(function (n) {
      if (!n || !n.device_id || !n.online || seen[n.device_id]) return;
      seen[n.device_id] = true;
      out.push({
        host_id: n.device_id,
        host_name: n.display_name || n.device_id,
        host_platform: n.os_platform || "",
        target_id: (n.targets && n.targets[0] && n.targets[0].id) || "",
        connected: false,
        addr: (n.lan_addrs && n.lan_addrs[0]) || "",
      });
    });
    (inv.discovered || []).forEach(function (p) {
      var id = p && p.beacon && p.beacon.host_id;
      if (!id || seen[id]) return;
      seen[id] = true;
      out.push({
        host_id: id,
        host_name: (p.beacon && p.beacon.host_name) || id,
        host_platform: (p.beacon && p.beacon.os_platform) || "lan",
        target_id: "",
        connected: false,
        addr: p.addr || "",
      });
    });
    (inv.bookmarks || []).forEach(function (b) {
      if (!b || !b.host_id || !b.addr || seen[b.host_id]) return;
      seen[b.host_id] = true;
      out.push({
        host_id: b.host_id,
        host_name: b.host_name || b.host_id,
        host_platform: b.host_platform || "",
        target_id: "",
        connected: false,
        addr: b.addr || "",
      });
    });
    return out;
  }

  function resolveHostTarget(hostId) {
    var all = listSelectableDevices();
    return all.find(function (h) { return h.host_id === hostId; }) || all[0] || null;
  }

  function ensureTransferHostConnected(host) {
    if (host.connected && host.target_id) {
      return Promise.resolve({ hostId: host.host_id, targetId: host.target_id });
    }
    return callRpc("devices.connect", {
      hostId: host.host_id,
      targetId: host.target_id || undefined,
      label: host.host_name,
      platform: host.host_platform,
      savedAddr: host.addr || null,
      transferOnly: true,
    }).then(function (res) {
      var connectedHostId = (res && res.hostId) || host.host_id;
      var connectedTargetId = (res && res.targetId) || host.target_id || "";
      if (connectedTargetId) {
        return { hostId: connectedHostId, targetId: connectedTargetId };
      }
      return callRpc("devices.list", {}).then(function (d) {
        state.hosts = (d && d.hosts) || [];
        var fresh = state.hosts.find(function (h) { return h.host_id === connectedHostId && h.connected && h.targets && h.targets.length > 0; });
        if (!fresh) throw new Error(t("fm.noConnectedHost"));
        return { hostId: fresh.host_id, targetId: fresh.targets[0].id };
      });
    });
  }

  function previewRule(rule) {
    var host = resolveHostTarget(rule.hostId);
    if (!host) {
      callRpc("ui.toast", { message: t("fm.noConnectedHost") });
      return;
    }
    state.busyRuleId = rule.id;
    render();
    ensureTransferHostConnected(host)
      .then(function (conn) {
        return Promise.all([
          callRpc("fs.listLocal", { path: rule.localPath }),
          callRpc("fs.listRemote", { hostId: conn.hostId, targetId: conn.targetId, path: rule.remotePath }),
        ]);
      })
      .then(function (res) {
        state.previews[rule.id] = E.computeFolderDiffPlan(
          rule,
          (res[0] && res[0].entries) || [],
          (res[1] && res[1].entries) || [],
          state.config.readonly_guard !== false
        );
        state.busyRuleId = null;
        render();
      })
      .catch(function (err) {
        state.busyRuleId = null;
        render();
        callRpc("ui.toast", { message: String((err && err.message) || err) });
      });
  }

  function syncRuleNow(rule) {
    var host = resolveHostTarget(rule.hostId);
    if (!host) {
      callRpc("ui.toast", { message: t("fm.noConnectedHost") });
      return;
    }
    state.busyRuleId = rule.id;
    render();
    ensureTransferHostConnected(host)
      .then(function (conn) {
        return Promise.all([
          callRpc("fs.listLocal", { path: rule.localPath }),
          callRpc("fs.listRemote", { hostId: conn.hostId, targetId: conn.targetId, path: rule.remotePath }),
        ]).then(function (res) {
          var plan = E.computeFolderDiffPlan(
            rule,
            (res[0] && res[0].entries) || [],
            (res[1] && res[1].entries) || [],
            state.config.readonly_guard !== false
          );
          state.previews[rule.id] = plan;
          var chain = Promise.resolve();
          plan.uploads.forEach(function (u) {
            chain = chain.then(function () {
              return callRpc("fs.pushFile", {
                hostId: conn.hostId,
                targetId: conn.targetId,
                localPath: u.localPath,
                remoteDir: rule.remotePath,
              });
            });
          });
          plan.downloads.forEach(function (d) {
            chain = chain.then(function () {
              return callRpc("fs.pullFile", {
                hostId: conn.hostId,
                targetId: conn.targetId,
                remotePath: d.remotePath,
                localDir: rule.localPath,
              });
            });
          });
          return chain.then(function () {
            var summary = "↑" + plan.uploads.length + " ↓" + plan.downloads.length + " =" + plan.skippedCount;
            var nextRules = state.rules.map(function (r) {
              return r.id === rule.id ? Object.assign({}, r, { lastSyncSummary: summary, lastSyncAtMs: Date.now() }) : r;
            });
            state.busyRuleId = null;
            saveRules(nextRules);
            callRpc("ui.toast", { message: t("fm.syncDone", { summary: summary }) });
          });
        });
      })
      .catch(function (err) {
        state.busyRuleId = null;
        render();
        callRpc("ui.toast", { message: String((err && err.message) || err) });
      });
  }

  function renderSettings() {
    var body = el("div", "kp-body");
    var card = el("div", "kp-card");
    var head = el("div", "kp-card-row");
    head.appendChild(el("span", "kp-badge", t("fm.ruleCount", { count: state.rules.length })));
    var openB = el("button", "kp-btn is-sm is-primary", t("fm.openBtn"));
    openB.addEventListener("click", function () {
      callRpc("hostControl.openSurface", { target: "modal:kuku.folder-mapping" });
    });
    head.appendChild(openB);
    card.appendChild(head);
    var guardRow = el("div", "kp-card-row");
    guardRow.appendChild(el("span", "", t("fm.readonlyGuard")));
    guardRow.appendChild(
      makeSwitch(state.config.readonly_guard !== false, function (next) {
        state.config.readonly_guard = next;
        render();
        callRpc("config.set", { readonly_guard: next }).catch(function () {});
      })
    );
    card.appendChild(guardRow);
    body.appendChild(card);
    appEl.appendChild(body);
  }

  function dirLabel(d) {
    if (d === "local_to_remote") return t("fm.dirPush");
    if (d === "remote_to_local") return t("fm.dirPull");
    if (d === "readonly_mirror") return t("fm.dirReadonly");
    return t("fm.dirBidir");
  }

  function render() {
    clearEl(appEl);
    if (surface === "settings") {
      renderSettings();
      return;
    }

    var selectable = listSelectableDevices();
    if (!state.draft.hostId && selectable[0]) state.draft.hostId = selectable[0].host_id;

    var body = el("div", "kp-body");
    var form = el("div", "kp-card");
    form.appendChild(el("div", "kp-title", t("fm.addRuleTitle")));

    var g1 = el("div", "kp-grid-2");
    var hSel = el("select", "kp-select");
    if (!selectable.length) {
      hSel.appendChild(el("option", "", t("fm.noConnectedHost")));
    } else {
      selectable.forEach(function (h) {
        var suffix = h.connected ? "" : " · ⚡";
        var o = el("option", "", h.host_name + (h.host_platform ? " (" + h.host_platform + ")" : "") + suffix);
        o.value = h.host_id;
        o.selected = state.draft.hostId === h.host_id;
        hSel.appendChild(o);
      });
    }
    hSel.addEventListener("change", function (ev) { state.draft.hostId = ev.target.value; });
    g1.appendChild(hSel);

    var dSel = el("select", "kp-select");
    ["bidirectional", "local_to_remote", "remote_to_local", "readonly_mirror"].forEach(function (d) {
      var o = el("option", "", dirLabel(d));
      o.value = d;
      o.selected = state.draft.direction === d;
      dSel.appendChild(o);
    });
    dSel.addEventListener("change", function (ev) { state.draft.direction = ev.target.value; });
    g1.appendChild(dSel);
    form.appendChild(g1);

    var g2 = el("div", "kp-grid-2");
    var locRow = el("div", "kp-topbar-left");
    var locIn = el("input", "kp-input");
    locIn.style.flex = "1";
    locIn.placeholder = t("fm.localPathPlaceholder");
    locIn.value = state.draft.localPath;
    locIn.addEventListener("input", function (ev) { state.draft.localPath = ev.target.value; });
    var locBtn = el("button", "kp-btn is-sm", t("fm.resolveBtn"));
    locBtn.addEventListener("click", function () {
      callRpc("fs.listLocal", { path: state.draft.localPath.trim() || null }).then(function (r) {
        if (r && r.current_path) { state.draft.localPath = r.current_path; render(); }
      });
    });
    locRow.appendChild(locIn);
    locRow.appendChild(locBtn);
    g2.appendChild(locRow);

    var remRow = el("div", "kp-topbar-left");
    var remIn = el("input", "kp-input");
    remIn.style.flex = "1";
    remIn.placeholder = t("fm.remotePathPlaceholder");
    remIn.value = state.draft.remotePath;
    remIn.addEventListener("input", function (ev) { state.draft.remotePath = ev.target.value; });
    var remBtn = el("button", "kp-btn is-sm", t("fm.resolveBtn"));
    remBtn.addEventListener("click", function () {
      var h = resolveHostTarget(state.draft.hostId);
      if (!h) return;
      callRpc("fs.listRemote", { hostId: h.host_id, targetId: h.targets[0].id, path: state.draft.remotePath.trim() || null }).then(function (r) {
        if (r && r.current_path) { state.draft.remotePath = r.current_path; render(); }
      });
    });
    remRow.appendChild(remIn);
    remRow.appendChild(remBtn);
    g2.appendChild(remRow);
    form.appendChild(g2);

    var g3 = el("div", "kp-grid-2");
    var nmIn = el("input", "kp-input");
    nmIn.placeholder = t("fm.ruleNamePlaceholder");
    nmIn.value = state.draft.name;
    nmIn.addEventListener("input", function (ev) { state.draft.name = ev.target.value; });
    g3.appendChild(nmIn);

    var exIn = el("input", "kp-input");
    exIn.placeholder = E.DEFAULT_EXCLUDES;
    exIn.value = state.draft.excludePatterns;
    exIn.addEventListener("input", function (ev) { state.draft.excludePatterns = ev.target.value; });
    g3.appendChild(exIn);
    form.appendChild(g3);

    var addBtn = el("button", "kp-btn is-primary");
    addBtn.style.alignSelf = "flex-start";
    addBtn.appendChild(iconSvg("plus"));
    addBtn.appendChild(el("span", "", t("fm.addBtn")));
    addBtn.addEventListener("click", function () {
      var lp = state.draft.localPath.trim();
      var rp = state.draft.remotePath.trim();
      if (!lp || !rp) {
        callRpc("ui.toast", { message: t("fm.pathsRequired") });
        return;
      }
      var rule = {
        id: "fm_" + Date.now().toString(36),
        hostId: state.draft.hostId,
        name: state.draft.name.trim() || lp.split(/[\\/]+/).filter(Boolean).pop() || "Sync",
        localPath: lp,
        remotePath: rp,
        direction: state.draft.direction,
        excludePatterns: state.draft.excludePatterns.trim() || E.DEFAULT_EXCLUDES,
        enabled: true,
      };
      state.draft.name = "";
      saveRules([rule].concat(state.rules));
    });
    form.appendChild(addBtn);
    body.appendChild(form);

    if (!state.rules.length) {
      body.appendChild(el("div", "kp-empty", t("fm.emptyRules")));
    } else {
      state.rules.forEach(function (rule) {
        var rc = el("div", "kp-card");
        var topRow = el("div", "kp-card-row");
        var leftWrap = el("div", "kp-topbar-left");
        leftWrap.appendChild(el("strong", "", rule.name));
        leftWrap.appendChild(el("span", "kp-badge", dirLabel(rule.direction)));
        if (rule.lastSyncSummary) leftWrap.appendChild(el("span", "kp-badge is-ok", rule.lastSyncSummary));
        topRow.appendChild(leftWrap);

        var actRow = el("div", "kp-topbar-right");
        var busy = state.busyRuleId === rule.id;
        var prevB = el("button", "kp-btn is-sm", t("fm.previewBtn"));
        prevB.disabled = busy;
        prevB.addEventListener("click", function () { previewRule(rule); });
        actRow.appendChild(prevB);

        var syncB = el("button", "kp-btn is-sm is-primary", busy ? t("fm.syncing") : t("fm.syncNow"));
        syncB.disabled = busy || rule.enabled === false;
        syncB.addEventListener("click", function () { syncRuleNow(rule); });
        actRow.appendChild(syncB);

        var delB = el("button", "kp-btn is-sm is-danger");
        delB.appendChild(iconSvg("trash"));
        delB.addEventListener("click", function () {
          saveRules(state.rules.filter(function (x) { return x.id !== rule.id; }));
        });
        actRow.appendChild(delB);
        topRow.appendChild(actRow);
        rc.appendChild(topRow);

        rc.appendChild(el("pre", "kp-code", rule.localPath + "  ⇄  " + rule.remotePath));
        var plan = state.previews[rule.id];
        if (plan) {
          rc.appendChild(
            el(
              "div",
              "kp-subtitle",
              t("fm.planSummary", {
                up: plan.uploads.length,
                down: plan.downloads.length,
                skip: plan.skippedCount,
                excl: plan.excludedCount,
              })
            )
          );
        }
        body.appendChild(rc);
      });
    }

    appEl.appendChild(body);
  }

  window.addEventListener("message", function (ev) {
    var msg = ev.data;
    if (!msg || msg.jsonrpc !== "2.0") return;
    if (msg.method === "event.host.ready") {
      markHostReady();
      return;
    }
    if (msg.id === "__boot__") {
      markHostReady();
      return;
    }
    if (msg.id !== undefined && msg.id !== null && pendingRpc[msg.id]) {
      markHostReady();
      var p = pendingRpc[msg.id];
      delete pendingRpc[msg.id];
      if (msg.error) p.reject(new Error(msg.error.message || "RPC error"));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === "event.theme.tokensChanged" || msg.method === "event.theme.changed") applyTokens(msg.params);
    else if (msg.method === "event.locale.changed") {
      callRpc("i18n.getBundle", { locale: msg.params && msg.params.locale }).then(function (b) {
        if (b && b.messages) state.messages = b.messages;
        render();
      });
    } else if (msg.method === "event.devices.changed") {
      Promise.all([
        callRpc("devices.list", {}).catch(function () { return {}; }),
        callRpc("devices.listInventory", {}).catch(function () { return {}; }),
      ]).then(function (pair) {
        state.hosts = (pair[0] && pair[0].hosts) || [];
        if (pair[1]) state.inventory = pair[1];
        render();
      });
    }
  });

  Promise.all([
    callRpc("ui.getDesignTokens", {}).catch(function () { return null; }),
    callRpc("i18n.getBundle", {}).catch(function () { return null; }),
    callRpc("config.get", {}).catch(function () { return {}; }),
    callRpc("devices.list", {}).catch(function () { return {}; }),
    callRpc("storage.getJson", { key: "folder_mapping_rules" }).catch(function () { return null; }),
    callRpc("hostControl.getState", {}).catch(function () { return {}; }),
    callRpc("devices.listInventory", {}).catch(function () { return {}; }),
  ]).then(function (res) {
    if (res[0]) applyTokens(res[0]);
    if (res[1] && res[1].messages) state.messages = res[1].messages;
    if (res[2]) {
      state.config = Object.assign(state.config, res[2]);
      state.draft.direction = state.config.default_direction || "bidirectional";
      state.draft.excludePatterns = state.config.default_excludes || E.DEFAULT_EXCLUDES;
    }
    if (res[3] && res[3].hosts) state.hosts = res[3].hosts;
    if (res[4] && Array.isArray(res[4].value)) state.rules = res[4].value;
    if (res[5] && res[5].folderMappingDeviceId) state.draft.hostId = res[5].folderMappingDeviceId;
    if (res[6]) state.inventory = res[6];
    render();
  });

  (function initSurfaceLifecycle() {
    try {
      var qs = (window.location && window.location.search) ? String(window.location.search) : "";
      var isSettings = qs.indexOf("surface=settings") >= 0;
      if (isSettings && document.documentElement) {
        document.documentElement.dataset.kukuSurface = "settings";
      }
      var readySent = false;
      var lastH = 0;
      var report = function () {
        var rootNode = document.getElementById("app") || document.body;
        if (!rootNode) return;
        if (!readySent && rootNode.childNodes && rootNode.childNodes.length > 0) {
          readySent = true;
          try {
            window.parent.postMessage({ jsonrpc: "2.0", id: "ready", method: "ui.ready", params: {} }, "*");
          } catch (_e) {}
        }
        if (isSettings) {
          var h = Math.ceil(rootNode.scrollHeight || rootNode.offsetHeight || 0);
          if (h > 40 && Math.abs(h - lastH) >= 2) {
            lastH = h;
            try {
              window.parent.postMessage(
                { jsonrpc: "2.0", method: "ui.reportHeight", params: { height: h + 4 } },
                "*"
              );
            } catch (_e) {}
          }
        }
      };
      if (typeof ResizeObserver === "function") {
        var ro = new ResizeObserver(report);
        var target = document.getElementById("app") || document.body;
        if (target) ro.observe(target);
      }
      if (typeof MutationObserver === "function" && document.body) {
        var mo = new MutationObserver(report);
        mo.observe(document.body, { childList: true, subtree: true, attributes: true });
      }
      setTimeout(report, 20);
      setTimeout(report, 140);
    } catch (_err) {}
  })();
})();
