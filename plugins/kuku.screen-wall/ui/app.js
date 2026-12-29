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

  var E = globalThis.KuKuScreenWallEngine;
  var SVG_NS = ["http:", "", "www.w3.org", "2000", "svg"].join("/");

  var nextSeq = 1;
  var pendingRpc = {};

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
    var id = nextSeq++;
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

  var state = {
    locale: "en",
    messages: {},
    config: E.normalizeWallConfig(E.DEFAULT_WALL_CONFIG),
    inventory: {
      hosts: [],
      cloudNodes: [],
      discovered: [],
      bookmarks: [],
      connectingHostIds: [],
      thumbnails: {},
      windowFullscreen: false,
      capabilities: { canOpenTerminal: true, canOpenTransfer: true, canToggleFullscreen: true },
    },
    localThumbs: {},
    knownDhash: {},
    lastSnapAtMs: {},
    refreshingKeys: {},
    sweepActive: false,
    configLoaded: false,
    docHidden: typeof document !== "undefined" ? document.hidden : false,
    prefsOpen: false,
    pickerOpen: false,
    pickerQuery: "",
    folderDialog: null, // { mode: "create" | "rename", draft: string }
    deleteFolderConfirm: false,
    folderAssignItem: null, // tile object
    autoAttempted: {},
    prevAutoConnect: true,
    nowMs: Date.now(),
  };

  var appEl = document.getElementById("app");
  var pollTimer = null;
  var tickTimer = null;

  function t(key, params) {
    var raw = state.messages && typeof state.messages[key] === "string" ? state.messages[key] : key;
    if (!params) return raw;
    return raw.replace(/\{(\w+)\}/g, function (_, k) {
      return params[k] !== undefined && params[k] !== null ? String(params[k]) : "";
    });
  }

  function applyTokens(payload) {
    if (!payload) return;
    if (payload.theme) document.documentElement.dataset.kukuTheme = payload.theme;
    if (payload.dir) document.documentElement.dir = payload.dir;
    if (payload.tokens) {
      var keys = Object.keys(payload.tokens);
      for (var i = 0; i < keys.length; i += 1) {
        var k = keys[i];
        if (k.indexOf("--kuku-") === 0) {
          document.documentElement.style.setProperty(k, String(payload.tokens[k]));
        }
      }
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function iconSvg(kind) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    function add(tag, attrs) {
      var c = document.createElementNS(SVG_NS, tag);
      var ks = Object.keys(attrs);
      for (var i = 0; i < ks.length; i += 1) c.setAttribute(ks[i], String(attrs[ks[i]]));
      svg.appendChild(c);
    }

    if (kind === "refresh") {
      add("path", { d: "M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" });
      add("path", { d: "M3 3v5h5" });
      add("path", { d: "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" });
      add("path", { d: "M16 16h5v5" });
    } else if (kind === "sliders") {
      add("line", { x1: 4, y1: 6, x2: 20, y2: 6 });
      add("line", { x1: 4, y1: 12, x2: 20, y2: 12 });
      add("line", { x1: 4, y1: 18, x2: 20, y2: 18 });
      add("circle", { cx: 9, cy: 6, r: 2, fill: "currentColor" });
      add("circle", { cx: 15, cy: 12, r: 2, fill: "currentColor" });
      add("circle", { cx: 11, cy: 18, r: 2, fill: "currentColor" });
    } else if (kind === "plus") {
      add("line", { x1: 12, y1: 5, x2: 12, y2: 19 });
      add("line", { x1: 5, y1: 12, x2: 19, y2: 12 });
    } else if (kind === "folder") {
      add("path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" });
    } else if (kind === "folder-plus") {
      add("path", { d: "M12 10v6" });
      add("path", { d: "M9 13h6" });
      add("path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" });
    } else if (kind === "pencil") {
      add("path", { d: "M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" });
    } else if (kind === "trash") {
      add("path", { d: "M3 6h18" });
      add("path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" });
      add("path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" });
    } else if (kind === "max") {
      add("polyline", { points: "15 3 21 3 21 9" });
      add("polyline", { points: "9 21 3 21 3 15" });
      add("line", { x1: 21, y1: 3, x2: 14, y2: 10 });
      add("line", { x1: 3, y1: 21, x2: 10, y2: 14 });
    } else if (kind === "min") {
      add("polyline", { points: "4 14 10 14 10 20" });
      add("polyline", { points: "20 10 14 10 14 4" });
      add("line", { x1: 14, y1: 10, x2: 21, y2: 3 });
      add("line", { x1: 3, y1: 21, x2: 10, y2: 14 });
    } else if (kind === "terminal") {
      add("polyline", { points: "4 17 10 11 4 5" });
      add("line", { x1: 12, y1: 19, x2: 20, y2: 19 });
    } else if (kind === "phone") {
      add("rect", { x: 6, y: 2, width: 12, height: 20, rx: 2 });
      add("line", { x1: 12, y1: 18, x2: 12.01, y2: 18 });
    } else if (kind === "files") {
      add("path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" });
      add("polyline", { points: "14 2 14 8 20 8" });
    } else if (kind === "search") {
      add("circle", { cx: 11, cy: 11, r: 8 });
      add("line", { x1: 21, y1: 21, x2: 16.65, y2: 16.65 });
    } else {
      add("rect", { x: 2, y: 3, width: 20, height: 14, rx: 2 });
      add("line", { x1: 8, y1: 21, x2: 16, y2: 21 });
      add("line", { x1: 12, y1: 17, x2: 12, y2: 21 });
    }
    return svg;
  }

  function makeBtn(opts) {
    var btn = el("button", "kw-btn" + (opts.variant ? " is-" + opts.variant : "") + (opts.size ? " is-" + opts.size : "") + (opts.active ? " is-active" : "") + (opts.extraClass ? " " + opts.extraClass : ""));
    btn.type = "button";
    if (opts.disabled) btn.disabled = true;
    if (opts.title) btn.title = opts.title;
    if (opts.ariaLabel) btn.setAttribute("aria-label", opts.ariaLabel);
    if (opts.ariaPressed !== undefined) btn.setAttribute("aria-pressed", String(Boolean(opts.ariaPressed)));
    if (opts.icon) {
      var ic = iconSvg(opts.icon);
      if (opts.spin) ic.classList.add("kw-spin");
      btn.appendChild(ic);
    }
    if (opts.label) btn.appendChild(el("span", "", opts.label));
    if (opts.onClick) btn.addEventListener("click", opts.onClick);
    return btn;
  }

  function persistConfig(nextCfg, renderOpts) {
    state.config = E.normalizeWallConfig(nextCfg);
    callRpc("storage.setJson", { key: "wall_config", value: state.config }).catch(function () {});
    reschedulePolling();
    render(renderOpts);
  }

  function toast(msg) {
    callRpc("ui.toast", { message: msg }).catch(function () {});
  }

  function mergedThumbs() {
    var out = {};
    var hostThumbs = state.inventory.thumbnails || {};
    var hk = Object.keys(hostThumbs);
    for (var i = 0; i < hk.length; i += 1) out[hk[i]] = hostThumbs[hk[i]];
    var lk = Object.keys(state.localThumbs);
    for (var j = 0; j < lk.length; j += 1) out[lk[j]] = state.localThumbs[lk[j]];
    return out;
  }

  function computeTiles() {
    var visibleItems = E.getVisibleWallItems(state.config);
    return E.resolveWallTiles({
      items: visibleItems,
      hosts: state.inventory.hosts,
      cloudNodes: state.inventory.cloudNodes,
      discovered: state.inventory.discovered,
      bookmarks: state.inventory.bookmarks,
      thumbnails: mergedThumbs(),
      connectingHostIds: state.inventory.connectingHostIds,
    });
  }

  function activeFolder() {
    if (!state.config.activeFolderId) return null;
    for (var i = 0; i < state.config.folders.length; i += 1) {
      if (state.config.folders[i].id === state.config.activeFolderId) return state.config.folders[i];
    }
    return null;
  }

  function formatFreshness(tile) {
    if (tile.state === "connecting") return t("wall.stateConnecting");
    if (tile.state === "connected_stopped") return t("wall.stateStopped");
    if (tile.state === "ready_unconnected") return t("wall.stateReady");
    if (tile.state === "offline") return t("wall.stateOffline");
    if (tile.isHeadlessServer) return t("wall.stateHeadless");
    if (tile.host && tile.target) {
      var snapKey = tile.host.host_id + ":" + tile.target.id;
      var ts = state.lastSnapAtMs[snapKey];
      if (!ts) return t("wall.stateLive");
      var secs = Math.max(0, Math.floor((state.nowMs - ts) / 1000));
      if (secs <= 2) return t("wall.updatedJustNow");
      return t("wall.updatedSecsAgo", { secs: secs });
    }
    return t("wall.stateLive");
  }

  function formatTransport(host) {
    var label;
    if (host.transport_kind === "direct_p2p") {
      label = host.is_lan ? t("hosts.pathLanDirect") : t("hosts.pathDirectP2p");
    } else if (host.transport_kind === "self_hosted_relay") {
      label = t("hosts.pathSelfHosted");
    } else {
      label = t("hosts.pathOfficialRelay");
    }
    return host.rtt_ms > 0 ? label + " · " + Math.round(host.rtt_ms) + "ms" : label;
  }

  function preloadImage(dataUrl) {
    return new Promise(function (resolve) {
      if (!dataUrl || typeof Image === "undefined") {
        resolve();
        return;
      }
      var settled = false;
      function done() {
        if (!settled) {
          settled = true;
          resolve();
        }
      }
      var img = new Image();
      img.onload = done;
      img.onerror = done;
      img.src = dataUrl;
      if (typeof img.decode === "function") img.decode().then(done, done);
    });
  }

  function captureSingle(hostId, targetId, maxWidth) {
    var snapKey = hostId + ":" + targetId;
    if (state.refreshingKeys[snapKey]) return Promise.resolve();
    state.refreshingKeys[snapKey] = true;
    renderHeaderOnlyIfNeeded();
    return callRpc("devices.captureThumbnail", {
      hostId: hostId,
      targetId: targetId,
      maxWidth: maxWidth,
      knownDhash: state.knownDhash[snapKey] || null,
    }).then(function (res) {
      if (res && res.dhashHex) state.knownDhash[snapKey] = res.dhashHex;
      if (res && res.unchanged) {
        var ts = Date.now();
        state.lastSnapAtMs[snapKey] = ts;
        state.nowMs = ts;
      } else if (res && res.dataUrl) {
        return preloadImage(res.dataUrl).then(function () {
          var ts2 = Date.now();
          state.localThumbs[snapKey] = res.dataUrl;
          state.lastSnapAtMs[snapKey] = ts2;
          state.nowMs = ts2;
        });
      }
    }).catch(function () {
      // Ignore transient capture timeout/disconnect errors per tick.
    }).then(function () {
      delete state.refreshingKeys[snapKey];
      render();
    });
  }

  function sweepLiveTiles() {
    if (state.sweepActive || state.docHidden) return Promise.resolve();
    var tiles = computeTiles();
    var live = [];
    var seen = {};
    for (var i = 0; i < tiles.length; i += 1) {
      var tl = tiles[i];
      if (tl.state === "live" && !tl.isHeadlessServer && tl.host && tl.target) {
        var k = tl.host.host_id + ":" + tl.target.id;
        if (!seen[k]) {
          seen[k] = true;
          live.push({ hostId: tl.host.host_id, targetId: tl.target.id });
        }
      }
    }
    if (live.length === 0) return Promise.resolve();
    var cols = E.computeEffectiveGridColumns(state.config.gridPreset, tiles.length);
    var widthBudget = E.computeSnapshotMaxWidth(cols);
    state.sweepActive = true;
    return E.runBoundedPool(live, 4, function (entry) {
      return captureSingle(entry.hostId, entry.targetId, widthBudget);
    }).then(function () {
      state.sweepActive = false;
    }, function () {
      state.sweepActive = false;
    });
  }

  function reschedulePolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    var ms = state.config.refreshIntervalMs;
    if (state.configLoaded && ms > 0 && !state.docHidden) {
      pollTimer = setInterval(function () {
        sweepLiveTiles();
      }, ms);
    }
  }

  function maybeAutoConnectOnline() {
    if (state.config.autoConnectOnline && !state.prevAutoConnect) {
      state.autoAttempted = {};
    }
    state.prevAutoConnect = Boolean(state.config.autoConnectOnline);
    if (!state.config.autoConnectOnline) return;
    var tiles = computeTiles();
    for (var i = 0; i < tiles.length; i += 1) {
      var tl = tiles[i];
      if (tl.state === "ready_unconnected" && !tl.requiresPin && !state.autoAttempted[tl.item.hostId]) {
        state.autoAttempted[tl.item.hostId] = true;
        callRpc("devices.connect", {
          hostId: tl.item.hostId,
          targetId: tl.item.targetId,
          label: tl.displayTitle,
          platform: tl.item.platform,
          savedAddr: tl.item.savedAddr,
        }).catch(function () {});
      }
    }
  }

  function refreshInventory() {
    return callRpc("devices.listInventory").then(function (inv) {
      if (!inv) return;
      state.inventory = inv;
      var rec = E.reconcileConnectedWallTargets(state.config, inv.hosts || []);
      if (rec.changed) {
        persistConfig(rec.next);
      } else {
        render();
      }
      maybeAutoConnectOnline();
      if (state.configLoaded && state.config.refreshIntervalMs > 0 && !state.docHidden) {
        sweepLiveTiles();
      }
    }).catch(function () {});
  }

  function reloadStoredConfig() {
    return callRpc("storage.getJson", { key: "wall_config" }).then(function (res) {
      if (res && res.value) {
        state.config = E.normalizeWallConfig(res.value);
        state.prevAutoConnect = Boolean(state.config.autoConnectOnline);
        reschedulePolling();
        render();
        return true;
      }
      return false;
    }).catch(function () {
      return false;
    });
  }

  function loadLocale(loc) {
    return callRpc("i18n.getBundle", { locale: loc || state.locale }).then(function (bundle) {
      if (bundle) {
        state.locale = bundle.activeLocale || bundle.locale || state.locale;
        state.messages = bundle.messages || {};
        render();
      }
    }).catch(function () {});
  }

  function renderHeaderOnlyIfNeeded() {
    render();
  }

  function captureScrollSnapshot() {
    var bodyEl = appEl ? appEl.querySelector(".kw-body") : null;
    var folderListEl = appEl ? appEl.querySelector(".kw-folders-list") : null;
    var dialogBodyEl = appEl ? appEl.querySelector(".kw-dialog-body") : null;
    var searchEl = appEl ? appEl.querySelector('.kw-dialog-body input[type="search"]') : null;
    var searchFocused = Boolean(searchEl && document.activeElement === searchEl);
    var docScrollEl = document.scrollingElement || document.documentElement || document.body;
    return {
      bodyScrollTop: bodyEl ? bodyEl.scrollTop : 0,
      bodyScrollLeft: bodyEl ? bodyEl.scrollLeft : 0,
      folderScrollLeft: folderListEl ? folderListEl.scrollLeft : 0,
      dialogScrollTop: dialogBodyEl ? dialogBodyEl.scrollTop : 0,
      winScrollY: typeof window !== "undefined" ? (window.scrollY || (docScrollEl ? docScrollEl.scrollTop : 0) || 0) : 0,
      searchFocused: searchFocused,
      searchSelStart: searchFocused && typeof searchEl.selectionStart === "number" ? searchEl.selectionStart : null,
      searchSelEnd: searchFocused && typeof searchEl.selectionEnd === "number" ? searchEl.selectionEnd : null,
    };
  }

  function restoreScrollSnapshot(snap, opts) {
    if (!appEl || !snap) return;
    var resetBody = Boolean(opts && opts.resetBodyScroll);
    var apply = function () {
      var nextBody = appEl.querySelector(".kw-body");
      if (nextBody) {
        nextBody.scrollTop = resetBody ? 0 : snap.bodyScrollTop;
        nextBody.scrollLeft = resetBody ? 0 : snap.bodyScrollLeft;
      }
      var nextFolderList = appEl.querySelector(".kw-folders-list");
      if (nextFolderList) {
        nextFolderList.scrollLeft = snap.folderScrollLeft;
      }
      var nextDialogBody = appEl.querySelector(".kw-dialog-body");
      if (nextDialogBody) {
        nextDialogBody.scrollTop = snap.dialogScrollTop;
      }
      if (!resetBody && snap.winScrollY > 0 && typeof window !== "undefined" && typeof window.scrollTo === "function") {
        window.scrollTo(0, snap.winScrollY);
      }
    };
    apply();
    if (snap.searchFocused) {
      var nextSearch = appEl.querySelector('.kw-dialog-body input[type="search"]');
      if (nextSearch && typeof nextSearch.focus === "function") {
        try {
          nextSearch.focus({ preventScroll: true });
          if (snap.searchSelStart !== null && snap.searchSelEnd !== null && typeof nextSearch.setSelectionRange === "function") {
            nextSearch.setSelectionRange(snap.searchSelStart, snap.searchSelEnd);
          }
        } catch (_e) {}
      }
    }
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(apply);
    }
  }

  function render(opts) {
    if (!appEl) return;
    var scrollSnap = captureScrollSnapshot();
    appEl.textContent = "";

    var tiles = computeTiles();
    var folder = activeFolder();
    var cols = E.computeEffectiveGridColumns(state.config.gridPreset, tiles.length);
    var caps = state.inventory.capabilities || {};

    var liveCount = 0;
    var readyTiles = [];
    var offlineCount = 0;
    var amoledLiveTiles = [];
    for (var i = 0; i < tiles.length; i += 1) {
      var tl = tiles[i];
      if (tl.state === "live" || tl.state === "connected_stopped") liveCount += 1;
      else if (tl.state === "ready_unconnected" || tl.state === "connecting") readyTiles.push(tl);
      else offlineCount += 1;
      if (tl.state === "live" && tl.host && tl.target && tl.target.capabilities && tl.target.capabilities.amoled_blackout) {
        amoledLiveTiles.push(tl);
      }
    }
    var isRefreshingAny = Object.keys(state.refreshingKeys).length > 0;

    // Header bar
    var head = el("header", "kw-head");
    var stats = el("div", "kw-stats");
    if (tiles.length > 0) {
      var liveSpan = el("span", "");
      liveSpan.appendChild(el("span", "kw-status-dot" + (liveCount > 0 ? " is-live" : "")));
      liveSpan.appendChild(el("span", "", t("wall.badgeLive", { count: liveCount })));
      stats.appendChild(liveSpan);
      stats.appendChild(el("span", "", t("wall.badgeReady", { count: readyTiles.length })));
      stats.appendChild(el("span", "", t("wall.badgeOffline", { count: offlineCount })));
    }
    if (state.config.autoConnectOnline) {
      var autoSpan = el("span", "", t("desk.wallAutomatic"));
      autoSpan.title = t("wall.autoConnectHint");
      stats.appendChild(autoSpan);
    }
    head.appendChild(stats);

    if (amoledLiveTiles.length > 0) {
      head.appendChild(makeBtn({
        label: t("wall.batchBlackoutBtn"),
        onClick: function () {
          amoledLiveTiles.forEach(function (item) {
            callRpc("devices.controlTarget", { hostId: item.host.host_id, targetId: item.target.id, action: "blackout_on" }).catch(function () {});
          });
        },
      }));
      head.appendChild(makeBtn({
        label: t("wall.batchWakeBtn"),
        onClick: function () {
          amoledLiveTiles.forEach(function (item) {
            callRpc("devices.controlTarget", { hostId: item.host.host_id, targetId: item.target.id, action: "blackout_off" }).catch(function () {});
          });
        },
      }));
    }

    if (tiles.length > 0) {
      head.appendChild(makeBtn({
        variant: "ghost",
        size: "icon",
        icon: "refresh",
        spin: isRefreshingAny,
        ariaLabel: t("wall.refreshNowBtn"),
        title: t("wall.refreshNowBtn"),
        disabled: liveCount === 0 || isRefreshingAny,
        onClick: function () { sweepLiveTiles(); },
      }));
    }

    head.appendChild(makeBtn({
      icon: "sliders",
      label: t("desk.wallPreferences"),
      active: state.prefsOpen,
      onClick: function () {
        state.prefsOpen = !state.prefsOpen;
        render();
      },
    }));

    if (tiles.length > 0) {
      head.appendChild(makeBtn({
        variant: readyTiles.length > 0 ? "" : "primary",
        icon: "plus",
        label: t("desk.wallManage"),
        onClick: function () {
          state.pickerOpen = true;
          render();
        },
      }));
    }

    var unconnectedReady = readyTiles.filter(function (x) { return x.state === "ready_unconnected"; });
    if (unconnectedReady.length > 0) {
      head.appendChild(makeBtn({
        variant: "primary",
        label: t("desk.wallReady", { n: unconnectedReady.length }),
        onClick: function () {
          unconnectedReady.forEach(function (x) {
            callRpc("devices.connect", {
              hostId: x.item.hostId,
              targetId: x.item.targetId,
              label: x.displayTitle,
              platform: x.item.platform,
              savedAddr: x.item.savedAddr,
            }).catch(function () {});
          });
          toast(t("wall.batchConnectedToast", { count: unconnectedReady.length }));
        },
      }));
    }

    if (caps.canToggleFullscreen !== false) {
      var fsOn = Boolean(state.inventory.windowFullscreen);
      head.appendChild(makeBtn({
        icon: fsOn ? "min" : "max",
        active: fsOn,
        ariaPressed: fsOn,
        label: fsOn ? t("wall.exitFullscreenBtn") : t("wall.fullscreenBtn"),
        title: fsOn ? t("wall.exitFullscreenBtn") : t("wall.fullscreenBtn"),
        onClick: function () {
          callRpc("ui.setWindowFullscreen", { toggle: true }).then(function (r) {
            if (r && typeof r.fullscreen === "boolean") {
              state.inventory.windowFullscreen = r.fullscreen;
              render();
            }
          }).catch(function () {});
        },
      }));
    }
    appEl.appendChild(head);

    // Folder strip
    var folderBar = el("nav", "kw-folders");
    folderBar.setAttribute("aria-label", t("wall.folderAll"));
    var fList = el("div", "kw-folders-list");

    var allPill = el("button", "kw-folder-pill" + (folder === null ? " is-active" : ""));
    allPill.type = "button";
    allPill.setAttribute("aria-pressed", String(folder === null));
    allPill.appendChild(el("span", "", t("wall.folderAll")));
    allPill.appendChild(el("span", "kw-folder-count", state.config.items.length));
    allPill.addEventListener("click", function () {
      persistConfig(E.setActiveWallFolder(state.config, null), { resetBodyScroll: true });
    });
    fList.appendChild(allPill);

    state.config.folders.forEach(function (f) {
      var isAct = folder && folder.id === f.id;
      var pill = el("button", "kw-folder-pill" + (isAct ? " is-active" : ""));
      pill.type = "button";
      pill.setAttribute("aria-pressed", String(Boolean(isAct)));
      pill.appendChild(iconSvg("folder"));
      pill.appendChild(el("span", "", f.name));
      pill.appendChild(el("span", "kw-folder-count", E.resolveFolderItemCount(state.config, f.id)));
      pill.addEventListener("click", function () {
        persistConfig(E.setActiveWallFolder(state.config, f.id), { resetBodyScroll: true });
      });
      fList.appendChild(pill);
    });

    var addFolderPill = el("button", "kw-folder-pill is-add");
    addFolderPill.type = "button";
    addFolderPill.appendChild(iconSvg("folder-plus"));
    addFolderPill.appendChild(el("span", "", t("wall.folderCreateBtn")));
    addFolderPill.addEventListener("click", function () {
      state.folderDialog = { mode: "create", draft: "" };
      render();
    });
    fList.appendChild(addFolderPill);
    folderBar.appendChild(fList);

    if (folder) {
      var fActs = el("div", "kw-folder-actions");
      fActs.appendChild(makeBtn({
        variant: "ghost",
        size: "icon",
        icon: "pencil",
        title: t("wall.folderRenameBtn"),
        ariaLabel: t("wall.folderRenameBtn"),
        onClick: function () {
          state.folderDialog = { mode: "rename", draft: folder.name };
          render();
        },
      }));
      fActs.appendChild(makeBtn({
        variant: "ghost",
        size: "icon",
        extraClass: "is-danger",
        icon: "trash",
        title: t("wall.folderDeleteBtn"),
        ariaLabel: t("wall.folderDeleteBtn"),
        onClick: function () {
          state.deleteFolderConfirm = true;
          render();
        },
      }));
      folderBar.appendChild(fActs);
    }
    appEl.appendChild(folderBar);

    // Main body
    var body = el("main", "kw-body");
    if (tiles.length === 0) {
      var empty = el("div", "kw-empty");
      var eIcon = el("div", "kw-empty-icon");
      eIcon.appendChild(iconSvg(folder ? "folder" : "monitor"));
      empty.appendChild(eIcon);
      empty.appendChild(el("h2", "kw-empty-title", folder ? t("wall.folderEmptyTitle") : t("desk.wallEmpty")));
      empty.appendChild(el("p", "kw-empty-desc", folder ? t("wall.folderEmptyDesc") : t("desk.wallEmptyDesc")));
      empty.appendChild(makeBtn({
        variant: "primary",
        icon: "plus",
        label: t("desk.wallAdd"),
        onClick: function () {
          state.pickerOpen = true;
          render();
        },
      }));
      body.appendChild(empty);
    } else {
      var grid = el("div", "kw-grid");
      grid.style.setProperty("--kw-cols", String(cols));
      tiles.forEach(function (tile) {
        grid.appendChild(renderTile(tile, caps, folder));
      });
      body.appendChild(grid);
    }
    appEl.appendChild(body);

    if (state.prefsOpen) appEl.appendChild(renderPrefsPopover());
    if (state.pickerOpen) appEl.appendChild(renderPickerModal(folder));
    if (state.folderDialog) appEl.appendChild(renderFolderDialog());
    if (state.deleteFolderConfirm && folder) appEl.appendChild(renderDeleteFolderDialog(folder));
    if (state.folderAssignItem) appEl.appendChild(renderAssignFolderDialog(state.folderAssignItem));
    restoreScrollSnapshot(scrollSnap, opts);
  }

  function renderTile(tile, caps, folder) {
    var card = el("article", "kw-tile");

    // Tile header
    var thead = el("div", "kw-tile-head");
    var tid = el("div", "kw-tile-id");
    var avatar = el("span", "kw-tile-avatar");
    avatar.appendChild(iconSvg(tile.isHeadlessServer ? "terminal" : tile.platformKind === "android" || tile.platformKind === "harmony" ? "phone" : "monitor"));
    tid.appendChild(avatar);
    var tmeta = el("div", "");
    tmeta.style.minWidth = "0";
    tmeta.appendChild(el("div", "kw-tile-title", tile.displayTitle));
    tmeta.appendChild(el("div", "kw-tile-sub", tile.subtitle));
    tid.appendChild(tmeta);
    thead.appendChild(tid);

    var badges = el("div", "kw-badges");
    if (tile.state === "live" && tile.host) {
      var tone = tile.host.transport_kind === "direct_p2p" ? (tile.host.is_lan ? "tone-lan" : "tone-p2p") : "";
      badges.appendChild(el("span", "kw-pill" + (tone ? " " + tone : ""), formatTransport(tile.host)));
    }
    var stTone = tile.state === "live" ? "tone-live" : tile.state === "ready_unconnected" || tile.state === "connecting" ? "tone-warn" : "";
    badges.appendChild(el("span", "kw-pill" + (stTone ? " " + stTone : ""), formatFreshness(tile)));
    if (tile.state === "ready_unconnected" && tile.requiresPin) {
      badges.appendChild(el("span", "kw-pill tone-p2p", t("hosts.pinNeededBadge")));
    }
    if (tile.batteryPct !== null && tile.batteryPct !== undefined) {
      badges.appendChild(el("span", "kw-pill", t("hosts.batteryBadge", { pct: tile.batteryPct })));
    }
    thead.appendChild(badges);
    card.appendChild(thead);

    // Stage
    var stage = el("div", "kw-stage" + (state.config.aspectFit === "cover" ? " fit-cover" : ""));
    stage.addEventListener("dblclick", function () {
      if (tile.state === "live" && tile.host && tile.target) {
        callRpc("devices.openSession", {
          hostId: tile.host.host_id,
          targetId: tile.target.id,
          mode: tile.isHeadlessServer ? "terminal" : "control",
        }).catch(function () {});
      }
    });

    if (tile.thumbnailUrl && !tile.isHeadlessServer) {
      var img = document.createElement("img");
      img.className = "kw-stage-img";
      img.src = tile.thumbnailUrl;
      img.alt = tile.displayTitle;
      img.draggable = false;
      if (tile.state !== "live") {
        img.style.opacity = "0.24";
        img.style.filter = "grayscale(0.35)";
      }
      stage.appendChild(img);
    }

    if (tile.state === "live" && tile.isHeadlessServer && tile.host && tile.target) {
      var hph = el("div", "kw-stage-placeholder");
      hph.appendChild(iconSvg("terminal"));
      hph.appendChild(el("span", "", t("wall.headlessTileHint")));
      hph.appendChild(makeBtn({
        variant: "primary",
        size: "sm",
        label: t("wall.openTerminalBtn"),
        onClick: function () {
          callRpc("devices.openSession", { hostId: tile.host.host_id, targetId: tile.target.id, mode: "terminal" }).catch(function () {});
        },
      }));
      stage.appendChild(hph);
    } else if (tile.state === "live" && tile.host && tile.target) {
      if (!tile.thumbnailUrl) {
        var wph = el("div", "kw-stage-placeholder");
        wph.appendChild(el("span", "", t("wall.waitingFirstSnap")));
        stage.appendChild(wph);
      }
      var hover = el("div", "kw-stage-hover");
      hover.appendChild(makeBtn({
        variant: "primary",
        size: "sm",
        label: t("wall.openWindowBtn"),
        onClick: function () {
          callRpc("devices.openSession", { hostId: tile.host.host_id, targetId: tile.target.id, mode: "control" }).catch(function () {});
        },
      }));
      hover.appendChild(makeBtn({
        size: "sm",
        label: t("wall.viewOnlyBtn"),
        onClick: function () {
          callRpc("devices.openSession", { hostId: tile.host.host_id, targetId: tile.target.id, mode: "view_only" }).catch(function () {});
        },
      }));
      stage.appendChild(hover);
    } else if (tile.state === "connected_stopped") {
      var sph = el("div", "kw-stage-placeholder");
      sph.appendChild(el("span", "", t("wall.stateStopped")));
      if (tile.host && tile.target && tile.target.capabilities && tile.target.capabilities.vm_lifecycle) {
        sph.appendChild(makeBtn({
          variant: "primary",
          size: "sm",
          label: t("wall.bootVmBtn"),
          onClick: function () {
            callRpc("devices.controlTarget", { hostId: tile.host.host_id, targetId: tile.target.id, action: "start" }).catch(function () {});
          },
        }));
      }
      stage.appendChild(sph);
    } else if (tile.state === "ready_unconnected") {
      var rph = el("div", "kw-stage-placeholder");
      rph.appendChild(el("span", "", tile.requiresPin ? t("wall.connectWithPinHint") : t("wall.standbyTileHint")));
      rph.appendChild(makeBtn({
        variant: "primary",
        size: "sm",
        label: t("wall.connectTileBtn"),
        onClick: function () {
          callRpc("devices.connect", {
            hostId: tile.item.hostId,
            targetId: tile.item.targetId,
            label: tile.displayTitle,
            platform: tile.item.platform,
            savedAddr: tile.item.savedAddr,
          }).catch(function () {});
        },
      }));
      stage.appendChild(rph);
    } else if (tile.state === "connecting") {
      var cph = el("div", "kw-stage-placeholder");
      cph.appendChild(el("span", "", t("wall.stateConnecting")));
      stage.appendChild(cph);
    } else {
      var oph = el("div", "kw-stage-placeholder");
      oph.appendChild(el("span", "", t("wall.offlineTileHint")));
      stage.appendChild(oph);
    }
    card.appendChild(stage);

    // Tile footer actions
    var foot = el("div", "kw-tile-foot");
    var leftActs = el("div", "kw-tile-actions");
    if (tile.state === "live" && tile.host && tile.target) {
      if (!tile.isHeadlessServer) {
        var snapKey = tile.host.host_id + ":" + tile.target.id;
        leftActs.appendChild(makeBtn({
          variant: "ghost",
          size: "icon",
          icon: "refresh",
          spin: Boolean(state.refreshingKeys[snapKey]),
          title: t("wall.refreshTileBtn"),
          ariaLabel: t("wall.refreshTileBtn"),
          onClick: function () {
            var colsNow = E.computeEffectiveGridColumns(state.config.gridPreset, computeTiles().length);
            captureSingle(tile.host.host_id, tile.target.id, E.computeSnapshotMaxWidth(colsNow));
          },
        }));
      }
      if (caps.canOpenTerminal !== false) {
        leftActs.appendChild(makeBtn({
          variant: "ghost",
          size: "icon",
          icon: "terminal",
          title: t("wall.openTerminalBtn"),
          ariaLabel: t("wall.openTerminalBtn"),
          onClick: function () {
            callRpc("devices.openSession", { hostId: tile.host.host_id, targetId: tile.target.id, mode: "terminal" }).catch(function () {});
          },
        }));
      }
      if (caps.canOpenTransfer !== false && tile.target.capabilities && tile.target.capabilities.file_transfer) {
        leftActs.appendChild(makeBtn({
          variant: "ghost",
          size: "icon",
          icon: "files",
          title: t("wall.openTransferBtn"),
          ariaLabel: t("wall.openTransferBtn"),
          onClick: function () {
            callRpc("devices.openSession", { hostId: tile.host.host_id, targetId: tile.target.id, mode: "transfer" }).catch(function () {});
          },
        }));
      }
      if (tile.target.capabilities && tile.target.capabilities.amoled_blackout) {
        leftActs.appendChild(makeBtn({
          variant: "ghost",
          size: "sm",
          label: t("wall.blackoutBtn"),
          onClick: function () {
            callRpc("devices.controlTarget", { hostId: tile.host.host_id, targetId: tile.target.id, action: "blackout_on" }).catch(function () {});
          },
        }));
        leftActs.appendChild(makeBtn({
          variant: "ghost",
          size: "sm",
          label: t("wall.wakeBtn"),
          onClick: function () {
            callRpc("devices.controlTarget", { hostId: tile.host.host_id, targetId: tile.target.id, action: "blackout_off" }).catch(function () {});
          },
        }));
      }
      if (tile.target.capabilities && tile.target.capabilities.vm_lifecycle) {
        leftActs.appendChild(makeBtn({
          variant: "ghost",
          size: "sm",
          label: t("wall.stopVmBtn"),
          onClick: function () {
            callRpc("devices.controlTarget", { hostId: tile.host.host_id, targetId: tile.target.id, action: "stop" }).catch(function () {});
          },
        }));
      }
    }
    foot.appendChild(leftActs);

    var rightActs = el("div", "kw-tile-actions");
    if (state.config.folders.length > 0) {
      rightActs.appendChild(makeBtn({
        variant: "ghost",
        size: "icon",
        icon: "folder",
        title: t("wall.folderAll"),
        ariaLabel: t("wall.folderAll"),
        onClick: function () {
          state.folderAssignItem = tile;
          render();
        },
      }));
    }
    rightActs.appendChild(makeBtn({
      variant: "ghost",
      size: "icon",
      extraClass: "is-danger",
      icon: "trash",
      title: t("wall.removeTileBtn"),
      ariaLabel: t("wall.removeTileBtn"),
      onClick: function () {
        if (folder) {
          persistConfig(E.removeItemFromWallFolder(state.config, folder.id, tile.item.key));
          toast(t("wall.removedFromFolderToast", { name: tile.displayTitle, folder: folder.name }));
        } else {
          persistConfig(E.removeWallItem(state.config, tile.item.key));
          toast(t("wall.removedToast", { name: tile.displayTitle }));
        }
      },
    }));
    foot.appendChild(rightActs);
    card.appendChild(foot);
    return card;
  }

  function renderPrefsPopover() {
    var pop = el("div", "kw-prefs");

    function segRow(labelText, options, current, onPick) {
      var wrap = el("div", "");
      wrap.appendChild(el("span", "kw-pref-label", labelText));
      var seg = el("div", "kw-seg");
      options.forEach(function (opt) {
        var b = el("button", current === opt.value ? "is-active" : "", opt.label);
        b.type = "button";
        b.addEventListener("click", function () { onPick(opt.value); });
        seg.appendChild(b);
      });
      wrap.appendChild(seg);
      return wrap;
    }

    pop.appendChild(segRow(t("desk.wallGrid"), [
      { value: "auto", label: t("wall.layoutAuto") },
      { value: "2x2", label: t("wall.layout2x2") },
      { value: "3x3", label: t("wall.layout3x3") },
      { value: "4x4", label: t("wall.layout4x4") },
    ], state.config.gridPreset, function (v) {
      persistConfig(Object.assign({}, state.config, { gridPreset: v }));
    }));

    pop.appendChild(segRow(t("desk.wallDisplay"), [
      { value: "contain", label: t("wall.fitContain") },
      { value: "cover", label: t("wall.fitCover") },
    ], state.config.aspectFit, function (v) {
      persistConfig(Object.assign({}, state.config, { aspectFit: v }));
    }));

    pop.appendChild(segRow(t("desk.wallInterval"), [
      { value: 1000, label: t("wall.refresh1s") },
      { value: 3000, label: t("wall.refresh3s") },
      { value: 5000, label: t("wall.refresh5s") },
      { value: 0, label: t("wall.refreshPaused") },
    ], state.config.refreshIntervalMs, function (v) {
      persistConfig(Object.assign({}, state.config, { refreshIntervalMs: v }));
    }));

    var autoRow = el("label", "");
    autoRow.style.display = "flex";
    autoRow.style.alignItems = "center";
    autoRow.style.justifyContent = "space-between";
    autoRow.style.gap = "10px";
    autoRow.style.cursor = "pointer";
    autoRow.appendChild(el("span", "", t("desk.wallAuto")));
    var cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = Boolean(state.config.autoConnectOnline);
    cb.addEventListener("change", function () {
      persistConfig(Object.assign({}, state.config, { autoConnectOnline: cb.checked }));
    });
    autoRow.appendChild(cb);
    pop.appendChild(autoRow);

    pop.appendChild(makeBtn({
      variant: "primary",
      size: "sm",
      label: t("wall.pickerDoneBtn"),
      onClick: function () {
        state.prefsOpen = false;
        render();
      },
    }));
    return pop;
  }

  function renderPickerModal(folder) {
    var backdrop = el("div", "kw-backdrop");
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) {
        state.pickerOpen = false;
        render();
      }
    });
    var dlg = el("div", "kw-dialog");
    var head = el("div", "kw-dialog-head");
    head.appendChild(el("h3", "kw-dialog-title", t("desk.wallSelection")));
    head.appendChild(el("p", "kw-dialog-desc", folder ? t("wall.pickerFolderSubtitle", { name: folder.name }) : t("desk.wallEmptyDesc")));
    dlg.appendChild(head);

    var body = el("div", "kw-dialog-body");
    var search = el("input", "kw-input");
    search.type = "search";
    search.placeholder = t("wall.pickerSearchPlaceholder");
    search.value = state.pickerQuery;
    search.addEventListener("input", function () {
      state.pickerQuery = search.value;
      render();
    });
    body.appendChild(search);

    var allCandidates = E.buildWallCandidateDevices({
      hosts: state.inventory.hosts,
      cloudNodes: state.inventory.cloudNodes,
      discovered: state.inventory.discovered,
      bookmarks: state.inventory.bookmarks,
      pinnedItems: state.config.items,
    });
    var q = state.pickerQuery.trim().toLowerCase();
    var filtered = allCandidates.filter(function (c) {
      if (!q) return true;
      return (c.label + " " + c.subtitle + " " + c.hostId).toLowerCase().indexOf(q) >= 0;
    });

    if (filtered.length === 0) {
      body.appendChild(el("div", "kw-empty-desc", t(allCandidates.length === 0 ? "desk.wallEmptySource" : "desk.wallNoSearch")));
    } else {
      filtered.forEach(function (c) {
        var inFolder = false;
        if (folder) {
          for (var i = 0; i < state.config.items.length; i += 1) {
            var it = state.config.items[i];
            if (it.hostId === c.hostId && (it.targetId === c.targetId || E.isPlaceholderTargetId(it.targetId) || E.isPlaceholderTargetId(c.targetId))) {
              inFolder = folder.itemKeys.indexOf(it.key) >= 0;
              break;
            }
          }
        }
        var checked = folder ? inFolder : c.pinned;
        var row = el("label", "kw-picker-row");
        var cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = checked;
        cb.addEventListener("change", function () {
          if (folder) {
            var res = E.toggleItemInWallFolder(state.config, folder.id, c);
            persistConfig(res.next);
            toast(t(res.added ? "wall.addedToFolderToast" : "wall.removedFromFolderToast", { name: c.label, folder: folder.name }));
          } else {
            var res2 = E.toggleWallItem(state.config, c);
            persistConfig(res2.next);
            toast(t(res2.added ? "wall.addedToast" : "wall.removedToast", { name: c.label }));
          }
        });
        row.appendChild(cb);
        var meta = el("div", "kw-picker-meta");
        meta.appendChild(el("div", "kw-tile-title", c.label));
        meta.appendChild(el("div", "kw-tile-sub", c.subtitle));
        row.appendChild(meta);
        row.appendChild(el("span", "kw-pill" + (c.online ? " tone-live" : ""), c.online ? t("proHome.statusOnline") : t("desk.offline")));
        body.appendChild(row);
      });
    }
    dlg.appendChild(body);

    var foot = el("div", "kw-dialog-foot");
    var left = el("div", "kw-tile-actions");
    var onlineUnpinned = allCandidates.filter(function (c) {
      if (!c.online) return false;
      if (!folder) return !c.pinned;
      for (var i = 0; i < state.config.items.length; i += 1) {
        var it = state.config.items[i];
        if (it.hostId === c.hostId && folder.itemKeys.indexOf(it.key) >= 0) return false;
      }
      return true;
    });
    if (onlineUnpinned.length > 0) {
      left.appendChild(makeBtn({
        size: "sm",
        label: t("wall.pickerSelectAllOnline", { count: onlineUnpinned.length }),
        onClick: function () {
          var next = state.config;
          onlineUnpinned.forEach(function (c) {
            next = folder ? E.pinItemToWallFolder(next, folder.id, c) : E.toggleWallItem(next, c).next;
          });
          persistConfig(next);
        },
      }));
    }
    left.appendChild(makeBtn({
      variant: "ghost",
      size: "sm",
      extraClass: "is-danger",
      label: folder ? t("wall.clearFolderBtn") : t("wall.clearAllBtn"),
      onClick: function () {
        persistConfig(folder ? E.clearWallFolder(state.config, folder.id) : E.clearAllWallItems(state.config));
      },
    }));
    foot.appendChild(left);
    foot.appendChild(makeBtn({
      variant: "primary",
      size: "sm",
      label: t("wall.pickerDoneBtn"),
      onClick: function () {
        state.pickerOpen = false;
        render();
      },
    }));
    dlg.appendChild(foot);
    backdrop.appendChild(dlg);
    return backdrop;
  }

  function renderFolderDialog() {
    var mode = state.folderDialog.mode;
    var backdrop = el("div", "kw-backdrop");
    var dlg = el("div", "kw-dialog is-sm");
    var head = el("div", "kw-dialog-head");
    head.appendChild(el("h3", "kw-dialog-title", mode === "create" ? t("wall.folderNewTitle") : t("wall.folderRenameTitle")));
    dlg.appendChild(head);

    var body = el("div", "kw-dialog-body");
    var input = el("input", "kw-input");
    input.type = "text";
    input.maxLength = E.MAX_WALL_FOLDER_NAME_LENGTH;
    input.placeholder = t("wall.folderNamePlaceholder");
    input.value = state.folderDialog.draft;
    input.addEventListener("input", function () { state.folderDialog.draft = input.value; });
    body.appendChild(input);
    dlg.appendChild(body);

    function submit() {
      var trimmed = (state.folderDialog.draft || "").trim();
      if (!trimmed) return;
      if (mode === "create") {
        var res = E.createWallFolder(state.config, trimmed);
        if (res.folder) {
          persistConfig(res.next);
          toast(t("wall.folderCreatedToast", { name: res.folder.name }));
        }
      } else if (state.config.activeFolderId) {
        persistConfig(E.renameWallFolder(state.config, state.config.activeFolderId, trimmed));
        toast(t("wall.folderRenamedToast", { name: trimmed }));
      }
      state.folderDialog = null;
      render();
    }

    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") submit();
      if (ev.key === "Escape") { state.folderDialog = null; render(); }
    });

    var foot = el("div", "kw-dialog-foot");
    foot.style.justifyContent = "flex-end";
    foot.appendChild(makeBtn({
      size: "sm",
      label: t("wall.folderCancelBtn"),
      onClick: function () { state.folderDialog = null; render(); },
    }));
    foot.appendChild(makeBtn({
      variant: "primary",
      size: "sm",
      label: t("wall.folderSaveBtn"),
      onClick: submit,
    }));
    dlg.appendChild(foot);
    backdrop.appendChild(dlg);
    setTimeout(function () { try { input.focus(); } catch (e) {} }, 20);
    return backdrop;
  }

  function renderDeleteFolderDialog(folder) {
    var backdrop = el("div", "kw-backdrop");
    var dlg = el("div", "kw-dialog is-sm");
    var head = el("div", "kw-dialog-head");
    head.appendChild(el("h3", "kw-dialog-title", t("wall.folderDeleteBtn")));
    head.appendChild(el("p", "kw-dialog-desc", t("wall.folderDeleteConfirm", { name: folder.name })));
    dlg.appendChild(head);
    var foot = el("div", "kw-dialog-foot");
    foot.style.justifyContent = "flex-end";
    foot.appendChild(makeBtn({
      size: "sm",
      label: t("wall.folderCancelBtn"),
      onClick: function () { state.deleteFolderConfirm = false; render(); },
    }));
    foot.appendChild(makeBtn({
      variant: "primary",
      size: "sm",
      extraClass: "is-danger",
      label: t("wall.folderDeleteBtn"),
      onClick: function () {
        persistConfig(E.deleteWallFolder(state.config, folder.id));
        state.deleteFolderConfirm = false;
        toast(t("wall.folderDeletedToast", { name: folder.name }));
        render();
      },
    }));
    dlg.appendChild(foot);
    backdrop.appendChild(dlg);
    return backdrop;
  }

  function renderAssignFolderDialog(tile) {
    var backdrop = el("div", "kw-backdrop");
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) { state.folderAssignItem = null; render(); }
    });
    var dlg = el("div", "kw-dialog is-sm");
    var head = el("div", "kw-dialog-head");
    head.appendChild(el("h3", "kw-dialog-title", tile.displayTitle));
    dlg.appendChild(head);
    var body = el("div", "kw-dialog-body");
    state.config.folders.forEach(function (f) {
      var row = el("label", "kw-picker-row");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = f.itemKeys.indexOf(tile.item.key) >= 0;
      cb.addEventListener("change", function () {
        var res = E.toggleItemInWallFolder(state.config, f.id, {
          hostId: tile.item.hostId,
          targetId: tile.item.targetId,
          label: tile.displayTitle,
          platform: tile.item.platform,
          nodeKind: tile.item.nodeKind,
          savedAddr: tile.item.savedAddr,
        });
        persistConfig(res.next);
        toast(t(res.added ? "wall.addedToFolderToast" : "wall.removedFromFolderToast", { name: tile.displayTitle, folder: f.name }));
      });
      row.appendChild(cb);
      row.appendChild(iconSvg("folder"));
      row.appendChild(el("span", "kw-tile-title", f.name));
      body.appendChild(row);
    });
    dlg.appendChild(body);
    var foot = el("div", "kw-dialog-foot");
    foot.style.justifyContent = "flex-end";
    foot.appendChild(makeBtn({
      variant: "primary",
      size: "sm",
      label: t("wall.pickerDoneBtn"),
      onClick: function () { state.folderAssignItem = null; render(); },
    }));
    dlg.appendChild(foot);
    backdrop.appendChild(dlg);
    return backdrop;
  }

  window.addEventListener("message", function (ev) {
    var msg = ev.data;
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;
    if (msg.method === "event.host.ready") {
      markHostReady();
      return;
    }
    if (msg.id === "__boot__") {
      markHostReady();
      return;
    }
    if (msg.method === "event.theme.tokensChanged" || msg.method === "event.theme.changed") { applyTokens(msg.params); return; }
    if (msg.method === "event.locale.changed") { loadLocale(msg.params && msg.params.locale); return; }
    if (msg.method === "event.devices.changed") { refreshInventory(); return; }
    if (msg.method === "event.storage.changed") { reloadStoredConfig(); return; }
    var slot = pendingRpc[msg.id];
    if (!slot) return;
    markHostReady();
    delete pendingRpc[msg.id];
    if (msg.error) slot.reject(new Error(msg.error.message || "RPC error"));
    else slot.resolve(msg.result);
  });

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", function () {
      state.docHidden = document.hidden;
      if (state.docHidden) {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      } else {
        state.nowMs = Date.now();
        reschedulePolling();
        if (state.configLoaded && state.config.refreshIntervalMs > 0) {
          sweepLiveTiles();
        }
      }
    });
    window.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        if (state.prefsOpen || state.pickerOpen || state.folderDialog || state.deleteFolderConfirm || state.folderAssignItem) {
          state.prefsOpen = false;
          state.pickerOpen = false;
          state.folderDialog = null;
          state.deleteFolderConfirm = false;
          state.folderAssignItem = null;
          render();
        }
      }
    });
  }

  Promise.all([
    callRpc("ui.getDesignTokens").then(applyTokens).catch(function () {}),
    callRpc("host.info").then(function (info) {
      if (info && info.locale) state.locale = info.locale;
      return loadLocale(state.locale);
    }).catch(function () {}),
    reloadStoredConfig().then(function (hasStored) {
      if (hasStored) return;
      return callRpc("config.get").then(function (cfg) {
        if (cfg && typeof cfg.refresh_interval_sec === "number" && state.config.refreshIntervalMs === 3000) {
          var ms = cfg.refresh_interval_sec <= 1 ? 1000 : cfg.refresh_interval_sec <= 3 ? 3000 : 5000;
          state.config.refreshIntervalMs = ms;
        }
      }).catch(function () {});
    }),
  ]).then(function () {
    state.configLoaded = true;
    return refreshInventory();
  }).then(function () {
    reschedulePolling();
    if (!tickTimer) {
      tickTimer = setInterval(function () {
        if (!state.docHidden && Object.keys(state.lastSnapAtMs).length > 0) {
          state.nowMs = Date.now();
          render();
        }
      }, 5000);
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
