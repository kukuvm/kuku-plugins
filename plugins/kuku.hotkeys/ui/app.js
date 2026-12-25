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
  var E = globalThis.KuKuHotkeysEngine;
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
    recording: false,
    busy: false,
    bossKey: {
      supported: true,
      platform: "desktop",
      enabled: false,
      shortcut: "Ctrl+Alt+B",
      registered: false,
      muteAudio: true,
      hideTray: false,
      errorCode: null,
    },
  };

  function t(k, vars) {
    var raw = (state.messages && state.messages[k]) || k;
    if (!vars) return raw;
    return String(raw).replace(/\{(\w+)\}/g, function (_m, key) {
      return vars[key] !== undefined ? String(vars[key]) : "";
    });
  }

  function stopRecording() {
    if (!state.recording) return;
    state.recording = false;
    callRpc("hostControl.setBossKeyRecording", { recording: false }).catch(function () {});
    render();
  }

  function startRecording() {
    if (state.recording) {
      stopRecording();
      return;
    }
    state.recording = true;
    callRpc("hostControl.setBossKeyRecording", { recording: true }).catch(function () {});
    render();
  }

  function saveBossKeyPatch(patch) {
    state.busy = true;
    state.bossKey = Object.assign({}, state.bossKey, patch);
    render();
    callRpc("hostControl.setBossKey", patch)
      .then(function (res) {
        if (res && typeof res === "object") {
          state.bossKey = Object.assign({}, state.bossKey, res);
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

  window.addEventListener(
    "keydown",
    function (ev) {
      if (!state.recording) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();

      if (
        ev.code === "ControlLeft" ||
        ev.code === "ControlRight" ||
        ev.code === "AltLeft" ||
        ev.code === "AltRight" ||
        ev.code === "ShiftLeft" ||
        ev.code === "ShiftRight" ||
        ev.code === "MetaLeft" ||
        ev.code === "MetaRight" ||
        ev.code === "OSLeft" ||
        ev.code === "OSRight" ||
        ev.code === "CapsLock" ||
        ev.code === "NumLock"
      ) {
        return;
      }

      if (!ev.ctrlKey && !ev.altKey && !ev.shiftKey && !ev.metaKey && ev.key === "Escape") {
        stopRecording();
        return;
      }

      var mods = [];
      var onMac = /mac|darwin/i.test(String(state.bossKey.platform || ""));
      if (ev.ctrlKey) mods.push("Ctrl");
      if (ev.altKey) mods.push("Alt");
      if (ev.shiftKey) mods.push("Shift");
      if (ev.metaKey) mods.push(onMac ? "Cmd" : "Win");
      if (mods.length === 0) {
        callRpc("ui.toast", { message: t("hk.errNeedModifier") }).catch(function () {});
        return;
      }

      var mainKey = "";
      if (/^Key[A-Z]$/.test(ev.code)) {
        mainKey = ev.code.slice(3);
      } else if (/^Digit[0-9]$/.test(ev.code)) {
        mainKey = ev.code.slice(5);
      } else if (/^F([1-9]|1[0-2])$/.test(ev.code)) {
        mainKey = ev.code;
      } else if (
        [
          "Space",
          "Tab",
          "Escape",
          "Backquote",
          "Minus",
          "Equal",
          "BracketLeft",
          "BracketRight",
          "Backslash",
          "Semicolon",
          "Quote",
          "Comma",
          "Period",
          "Slash",
        ].indexOf(ev.code) >= 0
      ) {
        mainKey = ev.code;
      } else if (/^[a-zA-Z0-9]$/.test(ev.key)) {
        mainKey = ev.key.toUpperCase();
      } else {
        callRpc("ui.toast", { message: t("hk.errUnsupportedKey") }).catch(function () {});
        return;
      }

      var nextShortcut = mods.concat([mainKey]).join("+");
      state.recording = false;
      callRpc("hostControl.setBossKeyRecording", { recording: false }).catch(function () {});
      saveBossKeyPatch({ enabled: true, shortcut: nextShortcut });
    },
    true
  );

  function render() {
    clearEl(appEl);
    var body = el("div", "kp-body");
    var card = el("div", "kp-card");
    var bk = state.bossKey;
    var formatted = E.formatChordForPlatform(bk.shortcut || "Ctrl+Alt+B", bk.platform);

    var head = el("div", "kp-card-row");
    head.appendChild(el("div", "kp-title", t("hk.title")));
    var badgeCls = "kp-badge";
    var badgeText = t("hk.statusOff") + " · " + formatted;
    if (bk.enabled) {
      if (bk.registered) {
        badgeCls = "kp-badge is-ok";
        badgeText = t("hk.statusActive") + " · " + formatted;
      } else if (bk.errorCode === "hotkey_conflict") {
        badgeCls = "kp-badge is-err";
        badgeText = t("hk.statusConflict");
      } else {
        badgeCls = "kp-badge is-warn";
        badgeText = formatted;
      }
    }
    head.appendChild(el("span", badgeCls, badgeText));
    card.appendChild(head);
    card.appendChild(el("div", "kp-subtitle", t("hk.desc")));

    if (bk.supported !== false) {
      var enableRow = el("div", "kp-card-row");
      enableRow.appendChild(el("span", "", t("hk.enableBossKey")));
      enableRow.appendChild(
        makeSwitch(Boolean(bk.enabled), function (next) {
          saveBossKeyPatch({ enabled: next });
        }, state.busy)
      );
      card.appendChild(enableRow);

      var recRow = el("div", "kp-card-row");
      var recLeft = el("div", "");
      recLeft.appendChild(el("div", "", t("hk.shortcutLabel")));
      recLeft.appendChild(
        el("div", "kp-subtitle", state.recording ? t("hk.recordingHint") : t("hk.recordIdleHint"))
      );
      recRow.appendChild(recLeft);

      var recRight = el("div", "kp-topbar-right");
      var recBtn = el(
        "button",
        "kp-btn is-sm" + (state.recording ? " is-primary" : ""),
        state.recording ? t("hk.recordingBtn") : formatted
      );
      recBtn.type = "button";
      recBtn.style.fontFamily = "var(--kuku-mono)";
      recBtn.style.minWidth = "132px";
      recBtn.addEventListener("click", function () {
        recBtn.focus();
        startRecording();
      });
      recRight.appendChild(recBtn);

      var testBtn = el("button", "kp-btn is-sm", t("hk.testBtn"));
      testBtn.type = "button";
      testBtn.disabled = !bk.enabled || state.busy;
      testBtn.addEventListener("click", function () {
        callRpc("hostControl.triggerBossKey", {}).catch(function () {});
      });
      recRight.appendChild(testBtn);
      recRow.appendChild(recRight);
      card.appendChild(recRow);

      if (bk.enabled && !bk.registered && bk.errorCode) {
        var errText =
          bk.errorCode === "hotkey_conflict"
            ? t("hk.errConflict")
            : t("hk.errGeneric") + " (" + bk.errorCode + ")";
        card.appendChild(el("div", "kp-badge is-err", errText));
      }

      var muteRow = el("div", "kp-card-row");
      muteRow.appendChild(el("span", "", t("hk.muteAudio")));
      muteRow.appendChild(
        makeSwitch(Boolean(bk.muteAudio), function (next) {
          saveBossKeyPatch({ muteAudio: next });
        }, state.busy)
      );
      card.appendChild(muteRow);

      var trayRow = el("div", "kp-card-row");
      trayRow.appendChild(el("span", "", t("hk.hideTray")));
      trayRow.appendChild(
        makeSwitch(Boolean(bk.hideTray), function (next) {
          saveBossKeyPatch({ hideTray: next });
        }, state.busy)
      );
      card.appendChild(trayRow);
    }

    var footerRow = el("div", "kp-card-row");
    var openB = el("button", "kp-btn is-sm is-primary", t("hk.openShortcutsBtn"));
    openB.type = "button";
    openB.addEventListener("click", function () {
      callRpc("hostControl.openSurface", { target: "settings:shortcuts" }).catch(function () {});
    });
    footerRow.appendChild(openB);
    card.appendChild(footerRow);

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
    callRpc("hostControl.getBossKey", {}).catch(function () { return null; }),
  ]).then(function (res) {
    if (res[0]) applyTokens(res[0]);
    if (res[1] && res[1].messages) state.messages = res[1].messages;
    if (res[2]) state.bossKey = Object.assign(state.bossKey, res[2]);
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
