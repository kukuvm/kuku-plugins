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
  var E = globalThis.KuKuPortMappingEngine;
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
    config: { auto_reconnect: true },
    hostState: { supported: false, allowPortMapping: true },
    pm: {
      devices: [],
      selectedDeviceId: "",
      rules: [],
      ephemeralTunnels: [],
      isWebRuntime: false,
      connectingDevice: false,
      prefillRequest: null,
    },
    editor: null,
    consumedPrefillSig: "",
    probeMsg: "",
  };

  function applyPrefillOnce(st) {
    if (!st || !st.prefillRequest || !st.prefillRequest.targetPort || state.editor) return;
    var sig = (st.prefillRequest.deviceId || "") + ":" + st.prefillRequest.targetPort;
    if (state.consumedPrefillSig === sig) return;
    state.consumedPrefillSig = sig;
    if (st.prefillRequest.deviceId) state.pm.selectedDeviceId = st.prefillRequest.deviceId;
    state.editor = {
      id: null,
      mode: "tcp",
      name: st.prefillRequest.name || ("Port " + st.prefillRequest.targetPort),
      bindIp: "127.0.0.1",
      localPort: String(st.prefillRequest.targetPort),
      targetHost: "127.0.0.1",
      targetPort: String(st.prefillRequest.targetPort),
      enabled: true,
    };
  }

  function t(key, params) {
    var raw = (state.messages && state.messages[key]) || key;
    if (!params) return raw;
    return raw.replace(/\{(\w+)\}/g, function (_, k) {
      return params[k] !== undefined && params[k] !== null ? String(params[k]) : "";
    });
  }

  function syncPm() {
    return callRpc("portMapping.getState", {})
      .then(function (st) {
        if (st && typeof st === "object") {
          state.pm = Object.assign({}, state.pm, st);
          applyPrefillOnce(st);
        }
        render();
      })
      .catch(function () {});
  }

  function renderSettings() {
    var body = el("div", "kp-body");
    var card = el("div", "kp-card");
    var head = el("div", "kp-card-row");
    head.appendChild(el("div", "kp-title", t("pm.title")));
    var openB = el("button", "kp-btn is-sm is-primary", t("pm.openBtn"));
    openB.addEventListener("click", function () {
      callRpc("hostControl.openSurface", { target: "modal:kuku.port-mapping" });
    });
    head.appendChild(openB);
    card.appendChild(head);

    if (state.hostState.supported) {
      var hostRow = el("div", "kp-card-row");
      hostRow.appendChild(el("span", "", t("pm.allowHost")));
      hostRow.appendChild(
        makeSwitch(Boolean(state.hostState.allowPortMapping), function (next) {
          state.hostState.allowPortMapping = next;
          render();
          callRpc("hostControl.setPolicy", { allowPortMapping: next }).catch(function () {});
        })
      );
      card.appendChild(hostRow);
    }

    var autoRow = el("div", "kp-card-row");
    autoRow.appendChild(el("span", "", t("pm.autoReconnect")));
    autoRow.appendChild(
      makeSwitch(state.config.auto_reconnect !== false, function (next) {
        state.config.auto_reconnect = next;
        render();
        callRpc("config.set", { auto_reconnect: next }).catch(function () {});
      })
    );
    card.appendChild(autoRow);
    body.appendChild(card);
    appEl.appendChild(body);
  }

  function statusBadgeClass(st) {
    if (st === "active") return "kp-badge is-ok";
    if (st === "failed") return "kp-badge is-err";
    if (st === "connecting" || st === "degraded") return "kp-badge is-warn";
    return "kp-badge";
  }

  function render() {
    clearEl(appEl);
    if (surface === "settings") {
      renderSettings();
      return;
    }

    var devices = Array.isArray(state.pm.devices) ? state.pm.devices : [];
    var curDevId = state.pm.selectedDeviceId || (devices[0] && devices[0].id) || "";
    var curDev = devices.find(function (d) { return d.id === curDevId; }) || null;

    var top = el("div", "kp-topbar");
    var left = el("div", "kp-topbar-left");
    var dSel = el("select", "kp-select");
    if (!devices.length) {
      dSel.appendChild(el("option", "", t("pm.noDevices")));
    } else {
      devices.forEach(function (d) {
        var tag = d.connected ? " ●" : d.online ? " ○" : "";
        var o = el("option", "", d.name + tag);
        o.value = d.id;
        o.selected = d.id === curDevId;
        dSel.appendChild(o);
      });
    }
    dSel.addEventListener("change", function (ev) {
      callRpc("portMapping.selectDevice", { deviceId: ev.target.value }).then(function () { return syncPm(); });
    });
    left.appendChild(dSel);

    if (curDev && !curDev.connected) {
      var connB = el("button", "kp-btn is-sm is-primary", state.pm.connectingDevice ? t("pm.connecting") : t("pm.connectTunnel"));
      connB.disabled = Boolean(state.pm.connectingDevice);
      connB.addEventListener("click", function () {
        callRpc("portMapping.connectTunnelOnly", { deviceId: curDev.id }).then(function () { return syncPm(); });
      });
      left.appendChild(connB);
    }
    top.appendChild(left);

    var right = el("div", "kp-topbar-right");
    var newB = el("button", "kp-btn is-primary");
    newB.appendChild(iconSvg("plus"));
    newB.appendChild(el("span", "", t("pm.newRule")));
    newB.disabled = !curDevId || Boolean(state.pm.isWebRuntime);
    newB.addEventListener("click", function () {
      state.editor = {
        id: null,
        mode: "tcp",
        name: "Web",
        bindIp: "127.0.0.1",
        localPort: "8080",
        targetHost: "127.0.0.1",
        targetPort: "8080",
        enabled: true,
        autoStart: true,
      };
      render();
    });
    right.appendChild(newB);

    var refB = el("button", "kp-btn");
    refB.appendChild(iconSvg("refresh"));
    refB.addEventListener("click", function () { syncPm(); });
    right.appendChild(refB);
    top.appendChild(right);
    appEl.appendChild(top);

    var body = el("div", "kp-body");
    if (state.pm.isWebRuntime) {
      body.appendChild(el("div", "kp-alert", t("pm.webUnsupported")));
    }
    if (state.probeMsg) {
      body.appendChild(el("div", "kp-badge is-ok", state.probeMsg));
    }

    var eph = Array.isArray(state.pm.ephemeralTunnels) ? state.pm.ephemeralTunnels : [];
    if (eph.length) {
      var eCard = el("div", "kp-card");
      eCard.appendChild(el("strong", "", t("pm.ephemeralTitle")));
      eph.forEach(function (et) {
        var er = el("div", "kp-card-row");
        er.appendChild(
          el("span", "", E.formatAddr(et.bind_ip || "127.0.0.1", et.local_port) + " → " + E.formatAddr(et.target_host, et.target_port))
        );
        var clB = el("button", "kp-btn is-sm is-danger", t("pm.closeBtn"));
        clB.addEventListener("click", function () {
          callRpc("portMapping.closeEphemeral", { tunnelId: et.tunnel_id }).then(function () { return syncPm(); });
        });
        er.appendChild(clB);
        eCard.appendChild(er);
      });
      body.appendChild(eCard);
    }

    var allRules = (Array.isArray(state.pm.rules) ? state.pm.rules : []).filter(function (rv) {
      var r = rv.rule || rv;
      return !curDevId || r.device_id === curDevId;
    });

    if (!allRules.length) {
      body.appendChild(el("div", "kp-empty", t("pm.emptyRules")));
    } else {
      allRules.forEach(function (rv) {
        var r = rv.rule || rv;
        var ruleId = r.rule_id || r.id;
        var st = rv.status || (r.enabled ? "waiting_connection" : "disabled");
        var rc = el("div", "kp-card");
        var headRow = el("div", "kp-card-row");
        var lWrap = el("div", "kp-topbar-left");
        lWrap.appendChild(el("strong", "", r.name || (r.mode === "socks5" ? "SOCKS5" : "TCP")));
        lWrap.appendChild(el("span", "kp-badge", r.mode === "socks5" ? "SOCKS5 -D" : "TCP -L"));
        lWrap.appendChild(el("span", statusBadgeClass(st), st));
        headRow.appendChild(lWrap);

        var rWrap = el("div", "kp-topbar-right");
        rWrap.appendChild(
          makeSwitch(Boolean(r.enabled), function (next) {
            callRpc("portMapping.toggleRule", { ruleId: ruleId, enabled: next }).then(function () { return syncPm(); });
          })
        );
        headRow.appendChild(rWrap);
        rc.appendChild(headRow);

        var listenStr = E.formatAddr(r.bind_ip || "127.0.0.1", r.local_port);
        var targetStr = r.mode === "socks5" ? "Dynamic LAN SOCKS5" : E.formatAddr(r.target_host, r.target_port);
        rc.appendChild(el("pre", "kp-code", listenStr + "  →  " + targetStr));
        if (rv.last_error) {
          rc.appendChild(el("div", "kp-alert is-err", String(rv.last_error)));
        }

        var btnBar = el("div", "kp-topbar-left");
        var cpB = el("button", "kp-btn is-sm");
        cpB.appendChild(iconSvg("copy"));
        cpB.appendChild(el("span", "", listenStr));
        cpB.addEventListener("click", function () {
          callRpc("hostControl.copyText", { text: listenStr }).then(function () {
            callRpc("ui.toast", { message: t("pm.copied") });
          });
        });
        btnBar.appendChild(cpB);

        if (E.isHttpOpenableRule(r) && st === "active") {
          var webB = el("button", "kp-btn is-sm", t("pm.openWeb"));
          webB.addEventListener("click", function () {
            callRpc("portMapping.openLocalHttp", {
              host: r.bind_ip || "127.0.0.1",
              port: r.local_port,
              https: r.target_port === 443 || r.target_port === 8443,
            });
          });
          btnBar.appendChild(webB);
        }

        if (r.mode === "tcp" && curDev && curDev.connected) {
          var prB = el("button", "kp-btn is-sm", t("pm.probeBtn"));
          prB.addEventListener("click", function () {
            callRpc("portMapping.probeTarget", {
              deviceId: r.device_id,
              targetHost: r.target_host,
              targetPort: r.target_port,
            }).then(function (pr) {
              var ok = pr && pr.reachable;
              state.probeMsg = targetStr + ": " + (ok ? "OK (" + (pr.rtt_ms || 0) + " ms)" : (pr && pr.error) || "Unreachable");
              render();
            });
          });
          btnBar.appendChild(prB);
        }

        var edB = el("button", "kp-btn is-sm", t("pm.editBtn"));
        edB.addEventListener("click", function () {
          state.editor = {
            id: ruleId,
            mode: r.mode || "tcp",
            name: r.name || "",
            bindIp: r.bind_ip || "127.0.0.1",
            localPort: String(r.local_port || ""),
            targetHost: r.target_host || "127.0.0.1",
            targetPort: String(r.target_port || "8080"),
            enabled: r.enabled !== false,
            autoStart: r.auto_start !== false,
          };
          render();
        });
        btnBar.appendChild(edB);

        var delB = el("button", "kp-btn is-sm is-danger");
        delB.appendChild(iconSvg("trash"));
        delB.addEventListener("click", function () {
          callRpc("portMapping.deleteRule", { ruleId: ruleId }).then(function () { return syncPm(); });
        });
        btnBar.appendChild(delB);
        rc.appendChild(btnBar);
        body.appendChild(rc);
      });
    }

    appEl.appendChild(body);

    if (state.editor) {
      var ed = state.editor;
      var bd = el("div", "kp-modal-backdrop");
      var md = el("div", "kp-modal");
      md.appendChild(el("div", "kp-title", ed.id ? t("pm.editBtn") : t("pm.newRule")));

      var presetWrap = el("div", "kp-topbar-left");
      E.PORT_PRESETS.forEach(function (pr) {
        var pb = el("button", "kp-btn is-sm", pr.label);
        pb.addEventListener("click", function () {
          ed.mode = pr.mode;
          ed.name = pr.name;
          ed.targetHost = pr.targetHost;
          ed.targetPort = String(pr.targetPort || "");
          ed.localPort = String(pr.localPort);
          render();
        });
        presetWrap.appendChild(pb);
      });
      md.appendChild(presetWrap);

      var gMode = el("div", "kp-grid-2");
      var mSel = el("select", "kp-select");
      [
        { id: "tcp", label: "TCP Forward (-L)" },
        { id: "socks5", label: "Dynamic SOCKS5 (-D)" },
      ].forEach(function (m) {
        var o = el("option", "", m.label);
        o.value = m.id;
        o.selected = ed.mode === m.id;
        mSel.appendChild(o);
      });
      mSel.addEventListener("change", function (ev) { ed.mode = ev.target.value; render(); });
      gMode.appendChild(mSel);

      var nmIn = el("input", "kp-input");
      nmIn.placeholder = t("pm.namePlaceholder");
      nmIn.value = ed.name;
      nmIn.addEventListener("input", function (ev) { ed.name = ev.target.value; });
      gMode.appendChild(nmIn);
      md.appendChild(gMode);

      var gLocal = el("div", "kp-grid-2");
      var bSel = el("select", "kp-select");
      ["127.0.0.1", "0.0.0.0", "::1"].forEach(function (ip) {
        var o = el("option", "", ip);
        o.value = ip;
        o.selected = ed.bindIp === ip;
        bSel.appendChild(o);
      });
      bSel.addEventListener("change", function (ev) { ed.bindIp = ev.target.value; });
      gLocal.appendChild(bSel);

      var lpRow = el("div", "kp-topbar-left");
      var lpIn = el("input", "kp-input");
      lpIn.style.flex = "1";
      lpIn.placeholder = t("pm.localPortPlaceholder");
      lpIn.value = ed.localPort;
      lpIn.addEventListener("input", function (ev) { ed.localPort = ev.target.value; });
      var freeB = el("button", "kp-btn is-sm", t("pm.freePort"));
      freeB.addEventListener("click", function () {
        callRpc("portMapping.pickFreePort", { bindIp: ed.bindIp }).then(function (r) {
          if (r && r.port) { ed.localPort = String(r.port); render(); }
        });
      });
      lpRow.appendChild(lpIn);
      lpRow.appendChild(freeB);
      gLocal.appendChild(lpRow);
      md.appendChild(gLocal);

      if (ed.mode === "tcp") {
        var gTarget = el("div", "kp-grid-2");
        var thIn = el("input", "kp-input");
        thIn.placeholder = "127.0.0.1";
        thIn.value = ed.targetHost;
        thIn.addEventListener("input", function (ev) { ed.targetHost = ev.target.value; });
        gTarget.appendChild(thIn);

        var tpIn = el("input", "kp-input");
        tpIn.placeholder = t("pm.targetPortPlaceholder");
        tpIn.value = ed.targetPort;
        tpIn.addEventListener("input", function (ev) { ed.targetPort = ev.target.value; });
        gTarget.appendChild(tpIn);
        md.appendChild(gTarget);
      }

      var footer = el("div", "kp-topbar-right");
      var canB = el("button", "kp-btn", t("pm.cancel"));
      canB.addEventListener("click", function () { state.editor = null; render(); });
      var savB = el("button", "kp-btn is-primary", t("pm.save"));
      savB.addEventListener("click", function () {
        var v = E.validateRuleDraft(ed);
        if (!v.ok) {
          callRpc("ui.toast", { message: t("pm.invalidField", { field: v.field }) });
          return;
        }
        callRpc("portMapping.upsertRule", {
          rule: {
            rule_id: ed.id || undefined,
            device_id: curDevId,
            name: ed.name.trim() || (v.mode === "socks5" ? "SOCKS5" : "TCP " + v.targetPort),
            mode: v.mode,
            bind_ip: ed.bindIp,
            local_port: v.localPort,
            target_host: v.targetHost,
            target_port: v.targetPort,
            enabled: ed.enabled !== false,
            auto_start: ed.autoStart !== false,
          },
        })
          .then(function () {
            state.editor = null;
            return syncPm();
          })
          .catch(function (err) {
            callRpc("ui.toast", { message: String((err && err.message) || err) });
          });
      });
      footer.appendChild(canB);
      footer.appendChild(savB);
      md.appendChild(footer);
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
      syncPm();
    }
  });

  Promise.all([
    callRpc("ui.getDesignTokens", {}).catch(function () { return null; }),
    callRpc("i18n.getBundle", {}).catch(function () { return null; }),
    callRpc("config.get", {}).catch(function () { return {}; }),
    callRpc("hostControl.getState", {}).catch(function () { return {}; }),
    callRpc("portMapping.getState", {}).catch(function () { return {}; }),
  ]).then(function (res) {
    if (res[0]) applyTokens(res[0]);
    if (res[1] && res[1].messages) state.messages = res[1].messages;
    if (res[2]) state.config = Object.assign(state.config, res[2]);
    if (res[3]) state.hostState = Object.assign(state.hostState, res[3]);
    if (res[4]) {
      state.pm = Object.assign(state.pm, res[4]);
      applyPrefillOnce(res[4]);
    }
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
