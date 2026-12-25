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
  var E = globalThis.KuKuPowerControlEngine;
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
    config: { wol_broadcast_addr: "255.255.255.255" },
    pw: {
      hostSupported: false,
      hostWolEnabled: false,
      hostNicSummary: "",
      devices: [],
    },
    busyId: "",
  };
  function t(k) { return (state.messages && state.messages[k]) || k; }

  function syncPw() {
    return callRpc("powerControl.getState", {})
      .then(function (st) {
        if (st && typeof st === "object") state.pw = Object.assign(state.pw, st);
        render();
      })
      .catch(function () {});
  }

  function render() {
    clearEl(appEl);
    var body = el("div", "kp-body");

    if (state.pw.hostSupported) {
      var hCard = el("div", "kp-card");
      var hRow = el("div", "kp-card-row");
      hRow.appendChild(el("div", "kp-title", t("pw.hostWolTitle")));
      hRow.appendChild(
        makeSwitch(Boolean(state.pw.hostWolEnabled), function (next) {
          state.pw.hostWolEnabled = next;
          render();
          callRpc("powerControl.setHostWol", { enabled: next }).then(function () { return syncPw(); });
        })
      );
      hCard.appendChild(hRow);
      if (state.pw.hostNicSummary) {
        hCard.appendChild(el("div", "kp-subtitle", state.pw.hostNicSummary));
      }
      var nicRow = el("div", "kp-topbar-left");
      var inspB = el("button", "kp-btn is-sm", t("pw.inspectNic"));
      inspB.addEventListener("click", function () {
        callRpc("powerControl.inspectHostWol", {}).then(function (r) {
          if (r && r.summary) state.pw.hostNicSummary = r.summary;
          syncPw();
        });
      });
      var applyB = el("button", "kp-btn is-sm", t("pw.applyNic"));
      applyB.addEventListener("click", function () {
        callRpc("powerControl.applyHostWolSetup", {}).then(function () { return syncPw(); });
      });
      nicRow.appendChild(inspB);
      nicRow.appendChild(applyB);
      hCard.appendChild(nicRow);
      body.appendChild(hCard);
    }

    var bCard = el("div", "kp-card");
    var bRow = el("div", "kp-card-row");
    bRow.appendChild(el("span", "", t("pw.broadcastAddr")));
    var bIn = el("input", "kp-input");
    bIn.style.width = "160px";
    bIn.value = state.config.wol_broadcast_addr || "255.255.255.255";
    bIn.addEventListener("change", function (ev) {
      var v = ev.target.value.trim();
      if (!E.isValidIpv4Broadcast(v)) {
        callRpc("ui.toast", { message: t("pw.invalidIp") });
        return;
      }
      state.config.wol_broadcast_addr = v;
      callRpc("config.set", { wol_broadcast_addr: v }).catch(function () {});
    });
    bRow.appendChild(bIn);
    bCard.appendChild(bRow);

    var whRow = el("div", "kp-card-row");
    whRow.appendChild(el("span", "kp-subtitle", t("pw.webhookDesc")));
    var whBtn = el("button", "kp-btn is-sm", t("pw.openWebhookBtn"));
    whBtn.addEventListener("click", function () {
      callRpc("hostControl.openSurface", { target: "trusted:power-webhook" });
    });
    whRow.appendChild(whBtn);
    bCard.appendChild(whRow);
    body.appendChild(bCard);

    var devs = E.filterWakeableDevices(state.pw.devices);
    var dCard = el("div", "kp-card");
    dCard.appendChild(el("strong", "", t("pw.wakeTargets")));
    if (!devs.length) {
      dCard.appendChild(el("div", "kp-subtitle", t("pw.noTargets")));
    } else {
      devs.forEach(function (d) {
        var r = el("div", "kp-card-row");
        var l = el("div", "kp-topbar-left");
        l.appendChild(el("span", "", d.name || d.id));
        l.appendChild(el("span", "kp-badge " + (d.online ? "is-ok" : ""), d.online ? t("pw.online") : t("pw.offline")));
        r.appendChild(l);
        var wb = el("button", "kp-btn is-sm is-primary");
        wb.appendChild(iconSvg("power"));
        wb.appendChild(el("span", "", state.busyId === d.id ? "..." : t("pw.wakeBtn")));
        wb.disabled = state.busyId === d.id;
        wb.addEventListener("click", function () {
          state.busyId = d.id;
          render();
          callRpc("powerControl.wakeDevice", { deviceId: d.id })
            .then(function () {
              state.busyId = "";
              render();
              callRpc("ui.toast", { message: t("pw.wakeSent") });
            })
            .catch(function (err) {
              state.busyId = "";
              render();
              callRpc("ui.toast", { message: String((err && err.message) || err) });
            });
        });
        r.appendChild(wb);
        dCard.appendChild(r);
      });
    }
    body.appendChild(dCard);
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
      var p = pendingRpc[msg.id]; delete pendingRpc[msg.id];
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
      return;
    }
    if (msg.method === "event.theme.tokensChanged" || msg.method === "event.theme.changed") applyTokens(msg.params);
    else if (msg.method === "event.devices.changed") syncPw();
  });

  Promise.all([
    callRpc("ui.getDesignTokens", {}).catch(function () { return null; }),
    callRpc("i18n.getBundle", {}).catch(function () { return null; }),
    callRpc("config.get", {}).catch(function () { return {}; }),
    callRpc("powerControl.getState", {}).catch(function () { return {}; }),
  ]).then(function (res) {
    if (res[0]) applyTokens(res[0]);
    if (res[1] && res[1].messages) state.messages = res[1].messages;
    if (res[2]) state.config = Object.assign(state.config, res[2]);
    if (res[3]) state.pw = Object.assign(state.pw, res[3]);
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
