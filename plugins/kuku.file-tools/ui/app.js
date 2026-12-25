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
  var E = globalThis.KuKuFileToolsEngine;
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
    config: { auto_open_target_dir: false },
    hostState: { supported: false, filesystemScope: "full_filesystem" },
    ws: {
      activeHostId: null,
      activeTargetId: null,
      targets: [],
      jobs: [],
      allFilesAccessGranted: true,
      isAndroidControllerOnly: false,
      rememberedLocalDir: "",
      rememberedRemoteDir: "",
    },
    localPath: "",
    localEntries: [],
    localQuery: "",
    localSelected: {},
    localLoading: false,
    localError: "",
    remotePath: "",
    remoteEntries: [],
    remoteQuery: "",
    remoteSelected: {},
    remoteLoading: false,
    remoteError: "",
    sortBy: "name",
    queueOpen: false,
    mkdirModal: null, // { side: "local" | "remote", name: "" }
  };

  function t(key, params) {
    var raw = (state.messages && state.messages[key]) || key;
    if (!params) return raw;
    return raw.replace(/\{(\w+)\}/g, function (_, k) {
      return params[k] !== undefined && params[k] !== null ? String(params[k]) : "";
    });
  }

  function loadLocal(targetPath) {
    state.localLoading = true;
    state.localError = "";
    render();
    return callRpc("fs.listLocal", { path: targetPath || null })
      .then(function (res) {
        state.localPath = (res && res.current_path) || targetPath || "/";
        state.localEntries = (res && res.entries) || [];
        state.localSelected = {};
        state.localLoading = false;
        callRpc("fs.rememberDir", { side: "local", path: state.localPath }).catch(function () {});
        render();
      })
      .catch(function (err) {
        state.localLoading = false;
        state.localError = String((err && err.message) || err);
        render();
      });
  }

  function loadRemote(targetPath) {
    var hid = state.ws.activeHostId;
    var tid = state.ws.activeTargetId;
    if (!hid || !tid) {
      state.remoteEntries = [];
      state.remotePath = "";
      render();
      return Promise.resolve();
    }
    state.remoteLoading = true;
    state.remoteError = "";
    render();
    return callRpc("fs.listRemote", { hostId: hid, targetId: tid, path: targetPath || null })
      .then(function (res) {
        state.remotePath = (res && res.current_path) || targetPath || "/";
        state.remoteEntries = (res && res.entries) || [];
        state.remoteSelected = {};
        state.remoteLoading = false;
        callRpc("fs.rememberDir", {
          side: "remote",
          targetKey: hid + ":" + tid,
          path: state.remotePath,
        }).catch(function () {});
        render();
      })
      .catch(function (err) {
        state.remoteLoading = false;
        state.remoteError = String((err && err.message) || err);
        render();
      });
  }

  function syncWorkspaceState(reloadRemoteOnTargetChange) {
    var prevKey = (state.ws.activeHostId || "") + ":" + (state.ws.activeTargetId || "");
    return callRpc("fs.getWorkspaceState", {})
      .then(function (ws) {
        if (ws && typeof ws === "object") {
          state.ws = Object.assign({}, state.ws, ws);
        }
        var nextKey = (state.ws.activeHostId || "") + ":" + (state.ws.activeTargetId || "");
        if (reloadRemoteOnTargetChange && nextKey !== prevKey && state.ws.activeHostId && state.ws.activeTargetId) {
          return loadRemote(state.ws.rememberedRemoteDir || null);
        }
        render();
      })
      .catch(function () {});
  }

  function enqueuePushSelected() {
    var hid = state.ws.activeHostId;
    var tid = state.ws.activeTargetId;
    if (!hid || !tid || E.isVirtualDrivesRoot(state.remotePath)) return;
    var names = Object.keys(state.localSelected).filter(function (k) { return state.localSelected[k]; });
    if (!names.length) return;
    var items = [];
    for (var i = 0; i < state.localEntries.length; i += 1) {
      var ent = state.localEntries[i];
      if (state.localSelected[ent.name]) {
        items.push({
          direction: "push",
          hostId: hid,
          targetId: tid,
          localPath: ent.path || E.joinPath(state.localPath, ent.name),
          remoteDir: state.remotePath || "/",
          fileName: ent.name,
          sizeBytes: ent.size_bytes || ent.size || 0,
          isDir: E.isEntryDir(ent),
        });
      }
    }
    if (!items.length) return;
    state.queueOpen = true;
    callRpc("fs.enqueueTransfers", { items: items })
      .then(function () { return syncWorkspaceState(false); })
      .catch(function (err) {
        callRpc("ui.toast", { message: String((err && err.message) || err) });
      });
  }

  function enqueuePullSelected() {
    var hid = state.ws.activeHostId;
    var tid = state.ws.activeTargetId;
    if (!hid || !tid || E.isVirtualDrivesRoot(state.localPath)) return;
    var items = [];
    for (var i = 0; i < state.remoteEntries.length; i += 1) {
      var ent = state.remoteEntries[i];
      if (state.remoteSelected[ent.name]) {
        items.push({
          direction: "pull",
          hostId: hid,
          targetId: tid,
          remotePath: ent.path || E.joinPath(state.remotePath, ent.name),
          localDir: state.localPath || "/",
          fileName: ent.name,
          sizeBytes: ent.size_bytes || ent.size || 0,
          isDir: E.isEntryDir(ent),
        });
      }
    }
    if (!items.length) return;
    state.queueOpen = true;
    callRpc("fs.enqueueTransfers", { items: items })
      .then(function () { return syncWorkspaceState(false); })
      .catch(function (err) {
        callRpc("ui.toast", { message: String((err && err.message) || err) });
      });
  }

  function deleteSelected(side) {
    var isRemote = side === "remote";
    var entries = isRemote ? state.remoteEntries : state.localEntries;
    var sel = isRemote ? state.remoteSelected : state.localSelected;
    var base = isRemote ? state.remotePath : state.localPath;
    var targets = entries.filter(function (e) { return Boolean(sel[e.name]); });
    if (!targets.length) return;
    var chain = Promise.resolve();
    targets.forEach(function (ent) {
      var full = ent.path || E.joinPath(base, ent.name);
      chain = chain.then(function () {
        if (isRemote) {
          return callRpc("fs.deleteRemote", {
            hostId: state.ws.activeHostId,
            targetId: state.ws.activeTargetId,
            path: full,
          });
        }
        return callRpc("fs.deleteLocal", { path: full });
      });
    });
    chain
      .then(function () { return isRemote ? loadRemote(state.remotePath) : loadLocal(state.localPath); })
      .catch(function (err) { callRpc("ui.toast", { message: String((err && err.message) || err) }); });
  }

  function renderSettingsSurface() {
    var body = el("div", "kp-body");
    var card = el("div", "kp-card");
    var head = el("div", "kp-card-row");
    head.appendChild(el("div", "kp-title", t("ft.scopeLabel")));
    var openBtn = el("button", "kp-btn is-sm is-primary", t("ft.openWorkspace"));
    openBtn.addEventListener("click", function () {
      callRpc("hostControl.openSurface", { target: "workspace:kuku.file-tools" });
    });
    head.appendChild(openBtn);
    card.appendChild(head);

    var scopes = [
      { id: "full_filesystem", label: t("ft.scopeFull") },
      { id: "user_home", label: t("ft.scopeHome") },
      { id: "sandbox_shared", label: t("ft.scopeSandbox") },
    ];
    var btnRow = el("div", "kp-topbar-left");
    scopes.forEach(function (sc) {
      var b = el(
        "button",
        "kp-btn is-sm" + (state.hostState.filesystemScope === sc.id ? " is-active" : ""),
        sc.label
      );
      b.addEventListener("click", function () {
        state.hostState.filesystemScope = sc.id;
        render();
        callRpc("hostControl.setPolicy", { filesystemScope: sc.id }).catch(function () {});
      });
      btnRow.appendChild(b);
    });
    card.appendChild(btnRow);

    var autoRow = el("div", "kp-card-row");
    autoRow.appendChild(el("span", "", t("ft.autoOpenDir")));
    autoRow.appendChild(
      makeSwitch(Boolean(state.config.auto_open_target_dir), function (next) {
        state.config.auto_open_target_dir = next;
        render();
        callRpc("config.set", { auto_open_target_dir: next }).catch(function () {});
      })
    );
    card.appendChild(autoRow);
    body.appendChild(card);
    appEl.appendChild(body);
  }

  function renderPane(side) {
    var isRemote = side === "remote";
    var pane = el("div", "kp-pane");
    var head = el("div", "kp-pane-head");
    var left = el("div", "kp-topbar-left");
    left.appendChild(iconSvg("folder"));
    left.appendChild(el("strong", "", isRemote ? t("ft.remoteTitle") : t("ft.localTitle")));
    head.appendChild(left);

    var actions = el("div", "kp-topbar-right");
    var upBtn = el("button", "kp-btn is-sm", "↑");
    upBtn.title = t("ft.upDir");
    upBtn.disabled = isRemote ? !state.remotePath : !state.localPath;
    upBtn.addEventListener("click", function () {
      if (isRemote) loadRemote(E.parentPath(state.remotePath));
      else loadLocal(E.parentPath(state.localPath));
    });
    actions.appendChild(upBtn);

    var mkdirBtn = el("button", "kp-btn is-sm");
    mkdirBtn.appendChild(iconSvg("plus"));
    mkdirBtn.appendChild(el("span", "", t("ft.newFolder")));
    mkdirBtn.disabled = isRemote && (!state.ws.activeHostId || E.isVirtualDrivesRoot(state.remotePath));
    mkdirBtn.addEventListener("click", function () {
      state.mkdirModal = { side: side, name: "" };
      render();
    });
    actions.appendChild(mkdirBtn);

    var selMap = isRemote ? state.remoteSelected : state.localSelected;
    var selCount = Object.keys(selMap).filter(function (k) { return selMap[k]; }).length;

    var xferBtn = el("button", "kp-btn is-sm is-primary");
    xferBtn.appendChild(iconSvg(isRemote ? "download" : "upload"));
    xferBtn.appendChild(
      el("span", "", (isRemote ? t("ft.pullBtn") : t("ft.pushBtn")) + (selCount ? " (" + selCount + ")" : ""))
    );
    xferBtn.disabled = !selCount || !state.ws.activeHostId || !state.ws.activeTargetId;
    xferBtn.addEventListener("click", function () {
      if (isRemote) enqueuePullSelected();
      else enqueuePushSelected();
    });
    actions.appendChild(xferBtn);

    var delBtn = el("button", "kp-btn is-sm is-danger");
    delBtn.appendChild(iconSvg("trash"));
    delBtn.disabled = !selCount;
    delBtn.addEventListener("click", function () { deleteSelected(side); });
    actions.appendChild(delBtn);

    head.appendChild(actions);
    pane.appendChild(head);

    var filterBar = el("div", "kp-crumbs");
    var searchIn = el("input", "kp-input");
    searchIn.style.height = "25px";
    searchIn.style.width = "140px";
    searchIn.placeholder = t("ft.filterPlaceholder");
    searchIn.value = isRemote ? state.remoteQuery : state.localQuery;
    searchIn.addEventListener("input", function (ev) {
      if (isRemote) state.remoteQuery = ev.target.value;
      else state.localQuery = ev.target.value;
      render();
    });
    filterBar.appendChild(searchIn);

    var curPath = isRemote ? state.remotePath : state.localPath;
    if (curPath) {
      var crumbs = E.buildBreadcrumbs(curPath, t("ft.drives"));
      crumbs.forEach(function (c, idx) {
        if (idx > 0) filterBar.appendChild(el("span", "kp-subtitle", "/"));
        var cb = el("button", "kp-crumb" + (idx === crumbs.length - 1 ? " is-last" : ""), c.label);
        cb.addEventListener("click", function () {
          if (isRemote) loadRemote(c.targetPath);
          else loadLocal(c.targetPath);
        });
        filterBar.appendChild(cb);
      });
    }
    pane.appendChild(filterBar);

    var scroll = el("div", "kp-pane-scroll");
    scroll.addEventListener("dragover", function (ev) { ev.preventDefault(); });
    scroll.addEventListener("drop", function (ev) {
      ev.preventDefault();
      var raw = ev.dataTransfer && ev.dataTransfer.getData("application/x-kuku-entry");
      if (!raw) return;
      try {
        var payload = JSON.parse(raw);
        if (payload.side === "local" && isRemote && state.ws.activeHostId && state.ws.activeTargetId) {
          callRpc("fs.enqueueTransfers", {
            items: [{
              direction: "push",
              hostId: state.ws.activeHostId,
              targetId: state.ws.activeTargetId,
              localPath: payload.path,
              remoteDir: state.remotePath || "/",
              fileName: payload.name,
              sizeBytes: payload.size || 0,
              isDir: Boolean(payload.isDir),
            }],
          }).then(function () { state.queueOpen = true; syncWorkspaceState(false); });
        } else if (payload.side === "remote" && !isRemote && state.ws.activeHostId && state.ws.activeTargetId) {
          callRpc("fs.enqueueTransfers", {
            items: [{
              direction: "pull",
              hostId: state.ws.activeHostId,
              targetId: state.ws.activeTargetId,
              remotePath: payload.path,
              localDir: state.localPath || "/",
              fileName: payload.name,
              sizeBytes: payload.size || 0,
              isDir: Boolean(payload.isDir),
            }],
          }).then(function () { state.queueOpen = true; syncWorkspaceState(false); });
        }
      } catch (_e) {}
    });

    if (isRemote && !state.ws.activeHostId) {
      scroll.appendChild(el("div", "kp-empty", t("ft.selectDeviceHint")));
      pane.appendChild(scroll);
      return pane;
    }

    var errStr = isRemote ? state.remoteError : state.localError;
    if (errStr) {
      var al = el("div", "kp-alert is-err");
      al.style.margin = "10px";
      al.appendChild(el("span", "", errStr));
      scroll.appendChild(al);
    }

    var rawList = isRemote ? state.remoteEntries : state.localEntries;
    var filtered = E.sortEntries(
      E.filterEntries(rawList, isRemote ? state.remoteQuery : state.localQuery),
      state.sortBy,
      "asc"
    );

    if (!filtered.length) {
      scroll.appendChild(
        el("div", "kp-empty", (isRemote ? state.remoteLoading : state.localLoading) ? t("ft.loading") : t("ft.emptyDir"))
      );
    } else {
      filtered.forEach(function (ent) {
        var isDir = E.isEntryDir(ent);
        var checked = Boolean(selMap[ent.name]);
        var row = el("div", "kp-table-row" + (checked ? " is-selected" : ""));
        row.draggable = true;
        row.addEventListener("dragstart", function (ev) {
          if (!ev.dataTransfer) return;
          ev.dataTransfer.setData(
            "application/x-kuku-entry",
            JSON.stringify({
              side: side,
              name: ent.name,
              path: ent.path || E.joinPath(curPath, ent.name),
              size: ent.size_bytes || ent.size || 0,
              isDir: isDir,
            })
          );
        });
        row.addEventListener("click", function () {
          selMap[ent.name] = !selMap[ent.name];
          render();
        });
        row.addEventListener("dblclick", function () {
          if (isDir) {
            var nextP = ent.path || E.joinPath(curPath, ent.name);
            if (isRemote) loadRemote(nextP);
            else loadLocal(nextP);
          }
        });

        var nameWrap = el("div", "kp-row-name");
        nameWrap.appendChild(iconSvg(isDir ? "folder" : "file"));
        nameWrap.appendChild(el("span", "", ent.name));
        if (!isRemote && !isDir && E.isApkFile(ent.name) && state.ws.activeHostId) {
          var apkBadge = el("button", "kp-btn is-sm", t("ft.installApk"));
          apkBadge.addEventListener("click", function (ev) {
            ev.stopPropagation();
            callRpc("hostControl.openSurface", {
              target: "workspace:kuku.app-launcher",
              apkPath: ent.path || E.joinPath(curPath, ent.name),
            });
          });
          nameWrap.appendChild(apkBadge);
        }
        row.appendChild(nameWrap);
        row.appendChild(el("span", "kp-row-meta", isDir ? t("ft.folderTag") : E.formatBytes(ent.size_bytes || ent.size || 0)));
        scroll.appendChild(row);
      });
    }

    pane.appendChild(scroll);
    return pane;
  }

  function render() {
    clearEl(appEl);
    if (surface === "settings") {
      renderSettingsSurface();
      return;
    }

    var top = el("div", "kp-topbar");
    var left = el("div", "kp-topbar-left");
    var sel = el("select", "kp-select");
    var targets = Array.isArray(state.ws.targets) ? state.ws.targets : [];
    var phOpt = el("option", "", targets.length ? t("ft.chooseTarget") : t("ft.noDevices"));
    phOpt.value = "";
    sel.appendChild(phOpt);
    var curVal = state.ws.activeHostId
      ? state.ws.activeHostId + "::" + (state.ws.activeTargetId || "")
      : "";
    targets.forEach(function (tg) {
      var val = tg.hostId + "::" + (tg.targetId || "") + (tg.isCloud ? "::cloud" : "");
      var o = el("option", "", tg.label || tg.hostId);
      o.value = val;
      if (tg.hostId === state.ws.activeHostId && (!tg.targetId || tg.targetId === state.ws.activeTargetId)) {
        o.selected = true;
      }
      sel.appendChild(o);
    });
    if (!sel.value && curVal) sel.value = curVal;
    sel.addEventListener("change", function (ev) {
      var parts = String(ev.target.value || "").split("::");
      if (!parts[0]) return;
      callRpc("fs.selectTarget", {
        hostId: parts[0],
        targetId: parts[1] || undefined,
        isCloud: parts[2] === "cloud",
      }).then(function () {
        return syncWorkspaceState(true);
      });
    });
    left.appendChild(sel);

    var sortSel = el("select", "kp-select");
    [
      { id: "name", label: t("ft.sortName") },
      { id: "size", label: t("ft.sortSize") },
      { id: "modified", label: t("ft.sortModified") },
    ].forEach(function (s) {
      var o = el("option", "", s.label);
      o.value = s.id;
      o.selected = state.sortBy === s.id;
      sortSel.appendChild(o);
    });
    sortSel.addEventListener("change", function (ev) {
      state.sortBy = ev.target.value;
      render();
    });
    left.appendChild(sortSel);
    top.appendChild(left);

    var right = el("div", "kp-topbar-right");
    var upPick = el("button", "kp-btn");
    upPick.appendChild(iconSvg("upload"));
    upPick.appendChild(el("span", "", t("ft.uploadFiles")));
    upPick.disabled = !state.ws.activeHostId || !state.ws.activeTargetId;
    upPick.addEventListener("click", function () {
      callRpc("fs.pickUploadFiles", {
        hostId: state.ws.activeHostId,
        targetId: state.ws.activeTargetId,
        remoteDir: state.remotePath || "/",
      }).then(function () {
        state.queueOpen = true;
        syncWorkspaceState(false);
      });
    });
    right.appendChild(upPick);

    var qSum = E.summarizeTransfers(state.ws.jobs);
    var qBtn = el(
      "button",
      "kp-btn" + (state.queueOpen ? " is-active" : ""),
      t("ft.queueBtn", { active: qSum.active, total: qSum.total })
    );
    qBtn.addEventListener("click", function () {
      state.queueOpen = !state.queueOpen;
      render();
    });
    right.appendChild(qBtn);

    var refBtn = el("button", "kp-btn");
    refBtn.appendChild(iconSvg("refresh"));
    refBtn.addEventListener("click", function () {
      loadLocal(state.localPath || null);
      if (state.ws.activeHostId) loadRemote(state.remotePath || null);
      syncWorkspaceState(false);
    });
    right.appendChild(refBtn);
    top.appendChild(right);
    appEl.appendChild(top);

    if (state.ws.allFilesAccessGranted === false && !state.ws.isAndroidControllerOnly) {
      var permBar = el("div", "kp-alert");
      permBar.style.margin = "8px 12px 0";
      var permRow = el("div", "kp-card-row");
      permRow.appendChild(el("span", "", t("ft.androidPermHint")));
      var grantBtn = el("button", "kp-btn is-sm is-primary", t("ft.grantPerm"));
      grantBtn.addEventListener("click", function () {
        callRpc("fs.requestAllFilesPermission", {}).then(function () { syncWorkspaceState(false); });
      });
      permRow.appendChild(grantBtn);
      permBar.appendChild(permRow);
      appEl.appendChild(permBar);
    }

    var split = el("div", "kp-split");
    split.appendChild(renderPane("local"));
    split.appendChild(renderPane("remote"));
    appEl.appendChild(split);

    if (state.queueOpen) {
      var qCard = el("div", "kp-card");
      qCard.style.margin = "0 12px 10px";
      qCard.style.maxHeight = "180px";
      qCard.style.overflowY = "auto";
      var qHead = el("div", "kp-card-row");
      qHead.appendChild(el("strong", "", t("ft.queueTitle")));
      var clrBtn = el("button", "kp-btn is-sm", t("ft.clearFinished"));
      clrBtn.addEventListener("click", function () {
        callRpc("fs.clearFinishedTransfers", {}).then(function () { syncWorkspaceState(false); });
      });
      qHead.appendChild(clrBtn);
      qCard.appendChild(qHead);

      var jobs = Array.isArray(state.ws.jobs) ? state.ws.jobs : [];
      if (!jobs.length) {
        qCard.appendChild(el("div", "kp-subtitle", t("ft.queueEmpty")));
      } else {
        jobs.slice(0, 20).forEach(function (jb) {
          var item = el("div", "kp-field");
          var r = el("div", "kp-card-row");
          var dirArrow = jb.direction === "pull" || jb.direction === "download" ? "← " : "→ ";
          r.appendChild(el("span", "", dirArrow + (jb.fileName || jb.id)));
          var spd = E.formatSpeed(jb.speedBps);
          r.appendChild(
            el("span", "kp-row-meta", (jb.status || "queued") + (spd ? " · " + spd : ""))
          );
          item.appendChild(r);
          var prog = el("div", "kp-progress");
          var bar = el("div", "kp-progress-bar");
          var rawPct = jb.progressPct !== undefined ? jb.progressPct : jb.percent;
          var pct = Math.max(0, Math.min(100, Number(rawPct || (jb.status === "done" ? 100 : 0))));
          bar.style.width = pct + "%";
          prog.appendChild(bar);
          item.appendChild(prog);
          qCard.appendChild(item);
        });
      }
      appEl.appendChild(qCard);
    }

    if (state.mkdirModal) {
      var bd = el("div", "kp-modal-backdrop");
      var md = el("div", "kp-modal");
      md.appendChild(el("div", "kp-title", t("ft.newFolder")));
      var inp = el("input", "kp-input");
      inp.placeholder = t("ft.folderNamePlaceholder");
      inp.value = state.mkdirModal.name;
      inp.addEventListener("input", function (ev) { state.mkdirModal.name = ev.target.value; });
      md.appendChild(inp);
      var mActions = el("div", "kp-topbar-right");
      var cancelB = el("button", "kp-btn", t("ft.cancel"));
      cancelB.addEventListener("click", function () { state.mkdirModal = null; render(); });
      var okB = el("button", "kp-btn is-primary", t("ft.create"));
      okB.addEventListener("click", function () {
        var nm = String(state.mkdirModal.name || "").trim();
        if (!nm) return;
        var isRem = state.mkdirModal.side === "remote";
        state.mkdirModal = null;
        if (isRem) {
          callRpc("fs.createRemoteDir", {
            hostId: state.ws.activeHostId,
            targetId: state.ws.activeTargetId,
            path: E.joinPath(state.remotePath || "/", nm),
          }).then(function () { loadRemote(state.remotePath); });
        } else {
          callRpc("fs.createLocalDir", {
            path: E.joinPath(state.localPath || "/", nm),
          }).then(function () { loadLocal(state.localPath); });
        }
      });
      mActions.appendChild(cancelB);
      mActions.appendChild(okB);
      md.appendChild(mActions);
      bd.appendChild(md);
      appEl.appendChild(bd);
    }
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
    } else if (msg.method === "event.devices.changed" || msg.method === "event.workspace.changed") {
      syncWorkspaceState(true);
    } else if (
      msg.method === "event.fs.nativeDrop" &&
      msg.params &&
      (!msg.params.kind || msg.params.kind === "drop") &&
      Array.isArray(msg.params.paths) &&
      msg.params.paths.length > 0
    ) {
      if (state.ws.activeHostId && state.ws.activeTargetId && !E.isVirtualDrivesRoot(state.remotePath)) {
        var dropped = msg.params.paths.map(function (pStr) {
          var segs = String(pStr).split(/[\\/]+/).filter(Boolean);
          return {
            direction: "push",
            hostId: state.ws.activeHostId,
            targetId: state.ws.activeTargetId,
            localPath: pStr,
            remoteDir: state.remotePath || "/",
            fileName: segs[segs.length - 1] || "file",
          };
        });
        callRpc("fs.enqueueTransfers", { items: dropped }).then(function () {
          state.queueOpen = true;
          syncWorkspaceState(false);
        });
      }
    }
  });

  Promise.all([
    callRpc("ui.getDesignTokens", {}).catch(function () { return null; }),
    callRpc("i18n.getBundle", {}).catch(function () { return null; }),
    callRpc("config.get", {}).catch(function () { return {}; }),
    callRpc("hostControl.getState", {}).catch(function () { return {}; }),
    callRpc("fs.getWorkspaceState", {}).catch(function () { return {}; }),
  ]).then(function (res) {
    if (res[0]) applyTokens(res[0]);
    if (res[1] && res[1].messages) state.messages = res[1].messages;
    if (res[2]) state.config = Object.assign(state.config, res[2]);
    if (res[3]) state.hostState = Object.assign(state.hostState, res[3]);
    if (res[4]) state.ws = Object.assign(state.ws, res[4]);
    render();
    if (surface !== "settings") {
      loadLocal(state.ws.rememberedLocalDir || null);
      if (state.ws.activeHostId && state.ws.activeTargetId) {
        loadRemote(state.ws.rememberedRemoteDir || null);
      }
    }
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
