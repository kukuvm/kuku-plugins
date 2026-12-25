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
  var E = globalThis.KuKuMcpGatewayEngine;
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
    if (kind === "copy") {
      add("rect", { x: 9, y: 9, width: 13, height: 13, rx: 2 });
      add("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" });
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
    config: { listen_port: 17580 },
    hostState: { supported: false, mcpAllowed: false },
    gateway: {
      supported: false,
      running: false,
      port: 17580,
      http_url: "",
      tool_count: 0,
      allow_agent_operate: false,
      stdio_config_json: "",
      http_config_json: "",
      emergencyPaused: false,
    },
    busy: false,
    clientTab: "stdio",
  };

  function t(k, vars) {
    var raw = (state.messages && state.messages[k]) || k;
    if (!vars) return raw;
    return String(raw).replace(/\{(\w+)\}/g, function (_m, key) {
      return vars[key] !== undefined ? String(vars[key]) : "";
    });
  }

  function updateGateway(patch) {
    state.busy = true;
    render();
    callRpc("hostControl.setMcpGateway", patch)
      .then(function (res) {
        if (res && typeof res === "object") {
          state.gateway = Object.assign({}, state.gateway, res);
        }
      })
      .catch(function (err) {
        callRpc("ui.toast", { message: String(err && err.message ? err.message : err) }).catch(function () {});
      })
      .finally(function () {
        state.busy = false;
        render();
      });
  }

  function resolveSnippet() {
    var gw = state.gateway;
    if (gw.supported) {
      if (state.clientTab === "stdio" && gw.stdio_config_json) {
        return gw.stdio_config_json;
      }
      if (state.clientTab === "http" && gw.http_config_json) {
        return gw.http_config_json;
      }
    }
    var fallbackPort = gw.port || state.config.listen_port || 17580;
    return E.buildClientSnippet(state.clientTab === "http" ? "cursor" : "claude", fallbackPort);
  }

  function render() {
    clearEl(appEl);
    var body = el("div", "kp-body");
    var card = el("div", "kp-card");
    var gw = state.gateway;

    var head = el("div", "kp-card-row");
    head.appendChild(el("div", "kp-title", t("mcp.title")));
    var badgeCls = gw.running ? "kp-badge is-ok" : "kp-badge";
    var badgeLabel = gw.running
      ? t("mcp.runningTools", { count: gw.tool_count || 0 })
      : t("mcp.standby");
    head.appendChild(el("span", badgeCls, badgeLabel));
    card.appendChild(head);
    card.appendChild(el("div", "kp-subtitle", t("mcp.subtitle")));

    if (gw.supported) {
      var runRow = el("div", "kp-card-row");
      var runLeft = el("div", "");
      runLeft.appendChild(el("div", "", t("mcp.enableService")));
      if (gw.http_url) {
        var urlLine = el("div", "kp-subtitle", gw.http_url);
        urlLine.style.fontFamily = "var(--kuku-mono)";
        runLeft.appendChild(urlLine);
      }
      runRow.appendChild(runLeft);
      runRow.appendChild(
        makeSwitch(Boolean(gw.running), function (next) {
          updateGateway({ enabled: next });
        }, state.busy)
      );
      card.appendChild(runRow);

      var opRow = el("div", "kp-card-row");
      opRow.appendChild(el("span", "", t("mcp.allowOperate")));
      opRow.appendChild(
        makeSwitch(Boolean(gw.allow_agent_operate), function (next) {
          updateGateway({ allowOperate: next });
        }, state.busy)
      );
      card.appendChild(opRow);

      var pauseRow = el("div", "kp-card-row");
      pauseRow.appendChild(el("span", "", t("mcp.emergencyPauseLabel")));
      var pauseBtn = el(
        "button",
        "kp-btn is-sm" + (gw.emergencyPaused ? " is-primary" : ""),
        gw.emergencyPaused ? t("mcp.resumeOperateBtn") : t("mcp.pauseOperateBtn")
      );
      pauseBtn.type = "button";
      pauseBtn.disabled = state.busy;
      pauseBtn.addEventListener("click", function () {
        updateGateway({ emergencyPaused: !gw.emergencyPaused });
      });
      pauseRow.appendChild(pauseBtn);
      card.appendChild(pauseRow);
    }

    if (state.hostState.supported) {
      var allowRow = el("div", "kp-card-row");
      allowRow.appendChild(el("span", "", t("mcp.allowHost")));
      allowRow.appendChild(
        makeSwitch(Boolean(state.hostState.mcpAllowed), function (next) {
          state.hostState.mcpAllowed = next;
          render();
          callRpc("hostControl.setPolicy", { mcpAllowed: next }).catch(function () {});
        })
      );
      card.appendChild(allowRow);
    }

    if (!gw.supported) {
      var pRow = el("div", "kp-card-row");
      pRow.appendChild(el("span", "", t("mcp.listenPort")));
      var pIn = el("input", "kp-input");
      pIn.type = "number";
      pIn.style.width = "110px";
      pIn.value = String(E.clampPort(state.config.listen_port));
      pIn.addEventListener("change", function (ev) {
        var p = E.clampPort(ev.target.value);
        state.config.listen_port = p;
        render();
        callRpc("config.set", { listen_port: p }).catch(function () {});
      });
      pRow.appendChild(pIn);
      card.appendChild(pRow);
    }

    var tabRow = el("div", "kp-card-row");
    var tabs = el("div", "kp-topbar-left");
    [
      { id: "stdio", label: "Claude Desktop (Stdio)" },
      { id: "http", label: "Cursor / IDE (HTTP)" },
    ].forEach(function (tb) {
      var b = el("button", "kp-btn is-sm" + (state.clientTab === tb.id ? " is-active" : ""), tb.label);
      b.type = "button";
      b.addEventListener("click", function () {
        state.clientTab = tb.id;
        render();
      });
      tabs.appendChild(b);
    });
    tabRow.appendChild(tabs);

    var snippet = resolveSnippet();
    var cpBtn = el("button", "kp-btn is-sm");
    cpBtn.type = "button";
    cpBtn.appendChild(iconSvg("copy"));
    cpBtn.appendChild(el("span", "", t("mcp.copyConfig")));
    cpBtn.addEventListener("click", function () {
      callRpc("hostControl.copyText", { text: snippet }).then(function () {
        callRpc("ui.toast", { message: t("mcp.copied") });
      });
    });
    tabRow.appendChild(cpBtn);
    card.appendChild(tabRow);

    card.appendChild(el("pre", "kp-code", snippet));
    body.appendChild(card);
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
  });

  Promise.all([
    callRpc("ui.getDesignTokens", {}).catch(function () { return null; }),
    callRpc("i18n.getBundle", {}).catch(function () { return null; }),
    callRpc("config.get", {}).catch(function () { return {}; }),
    callRpc("hostControl.getState", {}).catch(function () { return {}; }),
    callRpc("hostControl.getMcpGateway", {}).catch(function () { return null; }),
  ]).then(function (res) {
    if (res[0]) applyTokens(res[0]);
    if (res[1] && res[1].messages) state.messages = res[1].messages;
    if (res[2]) state.config = Object.assign(state.config, res[2]);
    if (res[3]) state.hostState = Object.assign(state.hostState, res[3]);
    if (res[4]) state.gateway = Object.assign(state.gateway, res[4]);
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
