/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.KuKuScreenWallEngine = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MAX_WALL_FOLDER_NAME_LENGTH = 32;

  var DEFAULT_WALL_CONFIG = {
    items: [],
    gridPreset: "auto",
    refreshIntervalMs: 3000,
    aspectFit: "contain",
    autoConnectOnline: true,
    folders: [],
    activeFolderId: null,
  };

  var VALID_GRID_PRESETS = { auto: true, "2x2": true, "3x3": true, "4x4": true };
  var VALID_REFRESH_MS = { 1000: true, 3000: true, 5000: true, 0: true };
  var VALID_ASPECT_FITS = { contain: true, cover: true };

  function isPlaceholderTargetId(targetId) {
    return (
      !targetId ||
      targetId === "primary" ||
      targetId === "display-0" ||
      targetId === "default"
    );
  }

  function makeWallItemKey(hostId, targetId) {
    return String(hostId || "") + ":" + String(targetId || "primary");
  }

  function cloneFolder(f) {
    var seen = {};
    var keys = [];
    var rawKeys = Array.isArray(f.itemKeys) ? f.itemKeys : [];
    for (var i = 0; i < rawKeys.length; i += 1) {
      var k = typeof rawKeys[i] === "string" ? rawKeys[i].trim() : "";
      if (k && !seen[k]) {
        seen[k] = true;
        keys.push(k);
      }
    }
    return {
      id: String(f.id || ""),
      name: String(f.name || "").trim().slice(0, MAX_WALL_FOLDER_NAME_LENGTH),
      itemKeys: keys,
    };
  }

  function normalizeWallConfig(raw) {
    if (!raw || typeof raw !== "object") {
      return {
        items: [],
        gridPreset: "auto",
        refreshIntervalMs: 3000,
        aspectFit: "contain",
        autoConnectOnline: true,
        folders: [],
        activeFolderId: null,
      };
    }
    var seenItemKeys = {};
    var items = [];
    var rawItems = Array.isArray(raw.items) ? raw.items : [];
    for (var i = 0; i < rawItems.length; i += 1) {
      var it = rawItems[i];
      if (!it || typeof it !== "object" || typeof it.hostId !== "string" || !it.hostId.trim()) {
        continue;
      }
      var hostId = it.hostId.trim();
      var targetId = typeof it.targetId === "string" && it.targetId.trim() ? it.targetId.trim() : "primary";
      var key = typeof it.key === "string" && it.key.trim() ? it.key.trim() : makeWallItemKey(hostId, targetId);
      if (seenItemKeys[key]) continue;
      seenItemKeys[key] = true;
      items.push({
        key: key,
        hostId: hostId,
        targetId: targetId,
        label: typeof it.label === "string" && it.label.trim() ? it.label.trim() : hostId,
        platform: typeof it.platform === "string" ? it.platform : "",
        nodeKind: typeof it.nodeKind === "string" ? it.nodeKind : undefined,
        savedAddr: typeof it.savedAddr === "string" ? it.savedAddr : null,
        addedAtMs: typeof it.addedAtMs === "number" && isFinite(it.addedAtMs) ? it.addedAtMs : Date.now(),
      });
    }

    var folderSeen = {};
    var folders = [];
    var rawFolders = Array.isArray(raw.folders) ? raw.folders : [];
    for (var j = 0; j < rawFolders.length; j += 1) {
      var rf = rawFolders[j];
      if (!rf || typeof rf !== "object" || typeof rf.id !== "string" || !rf.id.trim()) continue;
      var cleaned = cloneFolder(rf);
      if (!cleaned.name || folderSeen[cleaned.id]) continue;
      folderSeen[cleaned.id] = true;
      cleaned.itemKeys = cleaned.itemKeys.filter(function (k) { return Boolean(seenItemKeys[k]); });
      folders.push(cleaned);
    }

    var activeFolderId =
      typeof raw.activeFolderId === "string" && folderSeen[raw.activeFolderId]
        ? raw.activeFolderId
        : null;

    var gridPreset = VALID_GRID_PRESETS[raw.gridPreset] ? raw.gridPreset : "auto";
    var refreshIntervalMs = VALID_REFRESH_MS[raw.refreshIntervalMs] ? raw.refreshIntervalMs : 3000;
    var aspectFit = VALID_ASPECT_FITS[raw.aspectFit] ? raw.aspectFit : "contain";
    var autoConnectOnline =
      typeof raw.autoConnectOnline === "boolean" ? raw.autoConnectOnline : true;

    return {
      items: items,
      gridPreset: gridPreset,
      refreshIntervalMs: refreshIntervalMs,
      aspectFit: aspectFit,
      autoConnectOnline: autoConnectOnline,
      folders: folders,
      activeFolderId: activeFolderId,
    };
  }

  function detectPlatformKind(platform, nodeKind) {
    var nk = String(nodeKind || "").toLowerCase();
    if (nk === "kuku_vm_instance" || nk === "android_vm") return "vm";
    if (nk === "harmony_device" || nk === "harmony_os_mobile") return "harmony";
    if (nk === "android_device") return "android";
    var p = String(platform || "").toLowerCase();
    if (p.indexOf("win") >= 0) return "windows";
    if (p.indexOf("mac") >= 0 || p.indexOf("darwin") >= 0 || p.indexOf("ios") >= 0) return "macos";
    if (p.indexOf("linux") >= 0) return "linux";
    if (p.indexOf("harmony") >= 0) return "harmony";
    if (p.indexOf("android") >= 0) return "android";
    return "linux";
  }

  function isDeviceOnWall(items, hostId, targetId) {
    var list = Array.isArray(items) ? items : [];
    var normTarget = targetId || "primary";
    for (var i = 0; i < list.length; i += 1) {
      var it = list[i];
      if (it.hostId !== hostId) continue;
      if (it.targetId === normTarget) return true;
      if (isPlaceholderTargetId(it.targetId) || isPlaceholderTargetId(normTarget)) return true;
    }
    return false;
  }

  function toggleWallItem(config, candidate) {
    var base = normalizeWallConfig(config);
    var hostId = candidate.hostId;
    var targetId = candidate.targetId || "primary";
    var matchIdx = -1;
    for (var i = 0; i < base.items.length; i += 1) {
      var it = base.items[i];
      if (it.hostId !== hostId) continue;
      if (it.targetId === targetId || isPlaceholderTargetId(it.targetId) || isPlaceholderTargetId(targetId)) {
        matchIdx = i;
        break;
      }
    }
    if (matchIdx >= 0) {
      var removedKey = base.items[matchIdx].key;
      var nextItems = base.items.slice(0, matchIdx).concat(base.items.slice(matchIdx + 1));
      var nextFolders = base.folders.map(function (f) {
        return {
          id: f.id,
          name: f.name,
          itemKeys: f.itemKeys.filter(function (k) { return k !== removedKey; }),
        };
      });
      return {
        added: false,
        next: Object.assign({}, base, { items: nextItems, folders: nextFolders }),
      };
    }
    var newKey = makeWallItemKey(hostId, targetId);
    var newItem = {
      key: newKey,
      hostId: hostId,
      targetId: targetId,
      label: candidate.label || hostId,
      platform: candidate.platform || "",
      nodeKind: candidate.nodeKind,
      savedAddr: candidate.savedAddr || null,
      addedAtMs: Date.now(),
    };
    return {
      added: true,
      next: Object.assign({}, base, { items: base.items.concat([newItem]) }),
    };
  }

  function removeWallItem(config, key) {
    var base = normalizeWallConfig(config);
    return Object.assign({}, base, {
      items: base.items.filter(function (it) { return it.key !== key; }),
      folders: base.folders.map(function (f) {
        return {
          id: f.id,
          name: f.name,
          itemKeys: f.itemKeys.filter(function (k) { return k !== key; }),
        };
      }),
    });
  }

  function clearAllWallItems(config) {
    var base = normalizeWallConfig(config);
    return Object.assign({}, base, {
      items: [],
      folders: base.folders.map(function (f) {
        return { id: f.id, name: f.name, itemKeys: [] };
      }),
    });
  }

  function clearWallFolder(config, folderId) {
    var base = normalizeWallConfig(config);
    return Object.assign({}, base, {
      folders: base.folders.map(function (f) {
        return f.id === folderId ? { id: f.id, name: f.name, itemKeys: [] } : f;
      }),
    });
  }

  function generateFolderId(existing) {
    var used = {};
    for (var i = 0; i < existing.length; i += 1) used[existing[i].id] = true;
    var n = 1;
    var id = "folder-" + Date.now().toString(36) + "-" + n;
    while (used[id]) {
      n += 1;
      id = "folder-" + Date.now().toString(36) + "-" + n;
    }
    return id;
  }

  function createWallFolder(config, rawName) {
    var base = normalizeWallConfig(config);
    var name = String(rawName || "").trim().slice(0, MAX_WALL_FOLDER_NAME_LENGTH);
    if (!name) return { next: base, folder: null };
    var folder = { id: generateFolderId(base.folders), name: name, itemKeys: [] };
    return {
      folder: folder,
      next: Object.assign({}, base, {
        folders: base.folders.concat([folder]),
        activeFolderId: folder.id,
      }),
    };
  }

  function renameWallFolder(config, folderId, rawName) {
    var base = normalizeWallConfig(config);
    var name = String(rawName || "").trim().slice(0, MAX_WALL_FOLDER_NAME_LENGTH);
    if (!name) return base;
    return Object.assign({}, base, {
      folders: base.folders.map(function (f) {
        return f.id === folderId ? { id: f.id, name: name, itemKeys: f.itemKeys } : f;
      }),
    });
  }

  function deleteWallFolder(config, folderId) {
    var base = normalizeWallConfig(config);
    var nextFolders = base.folders.filter(function (f) { return f.id !== folderId; });
    return Object.assign({}, base, {
      folders: nextFolders,
      activeFolderId: base.activeFolderId === folderId ? null : base.activeFolderId,
    });
  }

  function setActiveWallFolder(config, folderId) {
    var base = normalizeWallConfig(config);
    if (folderId === null) {
      return Object.assign({}, base, { activeFolderId: null });
    }
    var exists = base.folders.some(function (f) { return f.id === folderId; });
    return Object.assign({}, base, { activeFolderId: exists ? folderId : null });
  }

  function pinItemToWallFolder(config, folderId, candidate) {
    var base = normalizeWallConfig(config);
    var folder = null;
    for (var i = 0; i < base.folders.length; i += 1) {
      if (base.folders[i].id === folderId) {
        folder = base.folders[i];
        break;
      }
    }
    if (!folder) return base;
    var hostId = candidate.hostId;
    var targetId = candidate.targetId || "primary";
    var itemKey = makeWallItemKey(hostId, targetId);
    var existing = null;
    for (var j = 0; j < base.items.length; j += 1) {
      var it = base.items[j];
      if (it.hostId === hostId && (it.targetId === targetId || isPlaceholderTargetId(it.targetId) || isPlaceholderTargetId(targetId))) {
        existing = it;
        break;
      }
    }
    var nextItems = base.items;
    if (existing) {
      itemKey = existing.key;
    } else {
      nextItems = base.items.concat([{
        key: itemKey,
        hostId: hostId,
        targetId: targetId,
        label: candidate.label || hostId,
        platform: candidate.platform || "",
        nodeKind: candidate.nodeKind,
        savedAddr: candidate.savedAddr || null,
        addedAtMs: Date.now(),
      }]);
    }
    var nextFolders = base.folders.map(function (f) {
      if (f.id !== folderId) return f;
      if (f.itemKeys.indexOf(itemKey) >= 0) return f;
      return { id: f.id, name: f.name, itemKeys: f.itemKeys.concat([itemKey]) };
    });
    return Object.assign({}, base, { items: nextItems, folders: nextFolders });
  }

  function removeItemFromWallFolder(config, folderId, itemKey) {
    var base = normalizeWallConfig(config);
    return Object.assign({}, base, {
      folders: base.folders.map(function (f) {
        if (f.id !== folderId) return f;
        return {
          id: f.id,
          name: f.name,
          itemKeys: f.itemKeys.filter(function (k) { return k !== itemKey; }),
        };
      }),
    });
  }

  function toggleItemInWallFolder(config, folderId, candidate) {
    var base = normalizeWallConfig(config);
    var folder = null;
    for (var i = 0; i < base.folders.length; i += 1) {
      if (base.folders[i].id === folderId) {
        folder = base.folders[i];
        break;
      }
    }
    if (!folder) return { added: false, next: base };
    var hostId = candidate.hostId;
    var targetId = candidate.targetId || "primary";
    var existingKey = null;
    for (var j = 0; j < base.items.length; j += 1) {
      var it = base.items[j];
      if (it.hostId === hostId && (it.targetId === targetId || isPlaceholderTargetId(it.targetId) || isPlaceholderTargetId(targetId))) {
        existingKey = it.key;
        break;
      }
    }
    if (existingKey && folder.itemKeys.indexOf(existingKey) >= 0) {
      return { added: false, next: removeItemFromWallFolder(base, folderId, existingKey) };
    }
    return { added: true, next: pinItemToWallFolder(base, folderId, candidate) };
  }

  function getVisibleWallItems(config) {
    var base = normalizeWallConfig(config);
    if (!base.activeFolderId) return base.items;
    var folder = null;
    for (var i = 0; i < base.folders.length; i += 1) {
      if (base.folders[i].id === base.activeFolderId) {
        folder = base.folders[i];
        break;
      }
    }
    if (!folder) return base.items;
    var allowed = {};
    for (var j = 0; j < folder.itemKeys.length; j += 1) allowed[folder.itemKeys[j]] = true;
    return base.items.filter(function (it) { return Boolean(allowed[it.key]); });
  }

  function resolveFolderItemCount(config, folderId) {
    var base = normalizeWallConfig(config);
    var folder = null;
    for (var i = 0; i < base.folders.length; i += 1) {
      if (base.folders[i].id === folderId) {
        folder = base.folders[i];
        break;
      }
    }
    if (!folder) return 0;
    var existing = {};
    for (var j = 0; j < base.items.length; j += 1) existing[base.items[j].key] = true;
    var count = 0;
    for (var k = 0; k < folder.itemKeys.length; k += 1) {
      if (existing[folder.itemKeys[k]]) count += 1;
    }
    return count;
  }

  function reconcileConnectedWallTargets(config, hosts) {
    var base = normalizeWallConfig(config);
    if (!Array.isArray(hosts) || hosts.length === 0 || base.items.length === 0) {
      return { changed: false, next: config };
    }
    var hostMap = {};
    for (var i = 0; i < hosts.length; i += 1) {
      if (hosts[i] && hosts[i].connected) hostMap[hosts[i].host_id] = hosts[i];
    }
    var rewrites = {};
    var changed = false;
    var seenKeys = {};
    var nextItems = [];
    for (var j = 0; j < base.items.length; j += 1) {
      var item = base.items[j];
      var h = hostMap[item.hostId];
      var nextItem = item;
      if (h && Array.isArray(h.targets) && h.targets.length > 0 && isPlaceholderTargetId(item.targetId)) {
        var realTarget = h.targets[0];
        var exactExists = h.targets.some(function (t) { return t.id === item.targetId; });
        if (!exactExists && realTarget && realTarget.id && realTarget.id !== item.targetId) {
          var newKey = makeWallItemKey(item.hostId, realTarget.id);
          rewrites[item.key] = newKey;
          changed = true;
          nextItem = Object.assign({}, item, {
            key: newKey,
            targetId: realTarget.id,
            platform: h.host_platform || item.platform,
            nodeKind: realTarget.node_kind || item.nodeKind,
          });
        }
      }
      if (!seenKeys[nextItem.key]) {
        seenKeys[nextItem.key] = true;
        nextItems.push(nextItem);
      } else {
        changed = true;
      }
    }
    if (!changed) return { changed: false, next: config };
    var nextFolders = base.folders.map(function (f) {
      var seenF = {};
      var nextKeys = [];
      for (var m = 0; m < f.itemKeys.length; m += 1) {
        var origKey = f.itemKeys[m];
        var mapped = rewrites[origKey] || origKey;
        if (seenKeys[mapped] && !seenF[mapped]) {
          seenF[mapped] = true;
          nextKeys.push(mapped);
        }
      }
      return { id: f.id, name: f.name, itemKeys: nextKeys };
    });
    return {
      changed: true,
      next: Object.assign({}, base, { items: nextItems, folders: nextFolders }),
    };
  }

  function resolveWallTiles(input) {
    var items = Array.isArray(input.items) ? input.items : [];
    var hosts = Array.isArray(input.hosts) ? input.hosts : [];
    var cloudNodes = Array.isArray(input.cloudNodes) ? input.cloudNodes : [];
    var discovered = Array.isArray(input.discovered) ? input.discovered : [];
    var bookmarks = Array.isArray(input.bookmarks) ? input.bookmarks : [];
    var thumbnails = input.thumbnails || {};
    var connectingSet = {};
    var connList = Array.isArray(input.connectingHostIds) ? input.connectingHostIds : [];
    for (var c = 0; c < connList.length; c += 1) connectingSet[connList[c]] = true;

    var hostMap = {};
    for (var h = 0; h < hosts.length; h += 1) hostMap[hosts[h].host_id] = hosts[h];
    var cloudMap = {};
    for (var n = 0; n < cloudNodes.length; n += 1) cloudMap[cloudNodes[n].device_id] = cloudNodes[n];
    var lanMap = {};
    for (var d = 0; d < discovered.length; d += 1) lanMap[discovered[d].device_id] = discovered[d];
    var bmMap = {};
    for (var b = 0; b < bookmarks.length; b += 1) bmMap[bookmarks[b].host_id] = bookmarks[b];

    return items.map(function (item) {
      var host = hostMap[item.hostId] || null;
      var cloudNode = cloudMap[item.hostId] || null;
      var lanPeer = lanMap[item.hostId] || null;
      var bookmark = bmMap[item.hostId] || null;
      var target = null;
      if (host && host.connected && Array.isArray(host.targets) && host.targets.length > 0) {
        for (var ti = 0; ti < host.targets.length; ti += 1) {
          if (host.targets[ti].id === item.targetId) {
            target = host.targets[ti];
            break;
          }
        }
        if (!target && isPlaceholderTargetId(item.targetId)) {
          target = host.targets[0];
        }
      }

      var nodeKind = (target && target.node_kind) || (cloudNode && cloudNode.node_kind) || item.nodeKind || "";
      var platform = (host && host.host_platform) || (cloudNode && cloudNode.os_platform) || (lanPeer && lanPeer.platform) || item.platform || "";
      var platformKind = detectPlatformKind(platform, nodeKind);
      var isHeadlessServer = nodeKind === "linux_server";
      var res = target && Array.isArray(target.resolution) ? target.resolution : [0, 0];
      var isPortrait = res[0] > 0 && res[1] > res[0];
      var requiresPin = Boolean((cloudNode && cloudNode.requires_pin) || (lanPeer && lanPeer.requires_pin) || (bookmark && bookmark.requires_pin));

      var state = "offline";
      if (connectingSet[item.hostId]) {
        state = "connecting";
      } else if (host && host.connected && target) {
        var st = String(target.status || "").toLowerCase();
        state = st === "stopped" || st === "off" || st === "powered_off" ? "connected_stopped" : "live";
      } else if ((cloudNode && cloudNode.online) || lanPeer) {
        state = "ready_unconnected";
      }

      var displayTitle = (host && host.host_name) || (cloudNode && cloudNode.display_name) || (lanPeer && lanPeer.host_name) || (bookmark && bookmark.name) || item.label || item.hostId;
      var subtitle = target && target.name && target.name !== displayTitle ? target.name : platform || item.hostId;
      var thumbKey = makeWallItemKey(item.hostId, target ? target.id : item.targetId);
      var thumbnailUrl = thumbnails[thumbKey] || thumbnails[item.key] || "";

      return {
        item: item,
        state: state,
        host: host,
        target: target,
        cloudNode: cloudNode,
        lanPeer: lanPeer,
        bookmark: bookmark,
        displayTitle: displayTitle,
        subtitle: subtitle,
        platformKind: platformKind,
        isPortrait: isPortrait,
        isHeadlessServer: isHeadlessServer,
        requiresPin: requiresPin,
        thumbnailUrl: thumbnailUrl,
        batteryPct:
          target && typeof target.battery_pct === "number"
            ? target.battery_pct
            : cloudNode && typeof cloudNode.battery_pct === "number"
              ? cloudNode.battery_pct
              : null,
      };
    });
  }

  function buildWallCandidateDevices(input) {
    var hosts = Array.isArray(input.hosts) ? input.hosts : [];
    var cloudNodes = Array.isArray(input.cloudNodes) ? input.cloudNodes : [];
    var discovered = Array.isArray(input.discovered) ? input.discovered : [];
    var bookmarks = Array.isArray(input.bookmarks) ? input.bookmarks : [];
    var pinnedItems = Array.isArray(input.pinnedItems) ? input.pinnedItems : [];
    var byHost = {};
    var result = [];

    function pushCandidate(c) {
      result.push(Object.assign({}, c, {
        pinned: isDeviceOnWall(pinnedItems, c.hostId, c.targetId),
      }));
    }

    for (var i = 0; i < hosts.length; i += 1) {
      var h = hosts[i];
      if (!h || !h.connected) continue;
      byHost[h.host_id] = true;
      var targets = Array.isArray(h.targets) && h.targets.length > 0 ? h.targets : [{ id: "primary", name: h.host_name, node_kind: undefined }];
      for (var ti = 0; ti < targets.length; ti += 1) {
        var tg = targets[ti];
        pushCandidate({
          key: makeWallItemKey(h.host_id, tg.id),
          hostId: h.host_id,
          targetId: tg.id,
          label: h.host_name || h.host_id,
          subtitle: tg.name && tg.name !== h.host_name ? tg.name : h.host_platform || h.host_id,
          platform: h.host_platform || "",
          platformKind: detectPlatformKind(h.host_platform, tg.node_kind),
          nodeKind: tg.node_kind,
          savedAddr: null,
          online: true,
          connected: true,
        });
      }
    }

    for (var j = 0; j < cloudNodes.length; j += 1) {
      var cn = cloudNodes[j];
      if (!cn || cn.is_self || byHost[cn.device_id]) continue;
      byHost[cn.device_id] = true;
      var firstTg = Array.isArray(cn.targets) && cn.targets[0] ? cn.targets[0] : null;
      var tid = firstTg ? firstTg.id : "primary";
      pushCandidate({
        key: makeWallItemKey(cn.device_id, tid),
        hostId: cn.device_id,
        targetId: tid,
        label: cn.display_name || cn.device_id,
        subtitle: cn.os_platform || cn.device_id,
        platform: cn.os_platform || "",
        platformKind: detectPlatformKind(cn.os_platform, cn.node_kind),
        nodeKind: cn.node_kind,
        savedAddr: null,
        online: Boolean(cn.online),
        connected: false,
      });
    }

    for (var k = 0; k < discovered.length; k += 1) {
      var lp = discovered[k];
      if (!lp || byHost[lp.device_id]) continue;
      byHost[lp.device_id] = true;
      pushCandidate({
        key: makeWallItemKey(lp.device_id, "primary"),
        hostId: lp.device_id,
        targetId: "primary",
        label: lp.host_name || lp.device_id,
        subtitle: lp.addr || lp.platform || lp.device_id,
        platform: lp.platform || "",
        platformKind: detectPlatformKind(lp.platform),
        nodeKind: undefined,
        savedAddr: lp.addr || null,
        online: true,
        connected: false,
      });
    }

    for (var m = 0; m < bookmarks.length; m += 1) {
      var bm = bookmarks[m];
      if (!bm || byHost[bm.host_id]) continue;
      byHost[bm.host_id] = true;
      pushCandidate({
        key: makeWallItemKey(bm.host_id, "primary"),
        hostId: bm.host_id,
        targetId: "primary",
        label: bm.name || bm.host_id,
        subtitle: bm.addr || bm.host_id,
        platform: bm.platform || "",
        platformKind: detectPlatformKind(bm.platform),
        nodeKind: undefined,
        savedAddr: bm.addr || null,
        online: false,
        connected: false,
      });
    }

    result.sort(function (a, b) {
      if (a.connected !== b.connected) return a.connected ? -1 : 1;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return String(a.label).localeCompare(String(b.label));
    });
    return result;
  }

  function computeEffectiveGridColumns(preset, tileCount) {
    if (preset === "2x2") return 2;
    if (preset === "3x3") return 3;
    if (preset === "4x4") return 4;
    if (tileCount <= 1) return 1;
    if (tileCount <= 4) return 2;
    if (tileCount <= 9) return 3;
    return 4;
  }

  function computeSnapshotMaxWidth(cols) {
    if (cols <= 1) return 1024;
    if (cols === 2) return 640;
    if (cols === 3) return 480;
    return 360;
  }

  function runBoundedPool(items, concurrency, worker) {
    var list = Array.isArray(items) ? items : [];
    var limit = Math.max(1, Math.min(concurrency || 4, list.length || 1));
    var cursor = 0;
    function next() {
      if (cursor >= list.length) return Promise.resolve();
      var idx = cursor;
      cursor += 1;
      return Promise.resolve(worker(list[idx], idx)).then(next, next);
    }
    var runners = [];
    for (var i = 0; i < limit; i += 1) runners.push(next());
    return Promise.all(runners).then(function () { return undefined; });
  }

  return {
    MAX_WALL_FOLDER_NAME_LENGTH: MAX_WALL_FOLDER_NAME_LENGTH,
    DEFAULT_WALL_CONFIG: DEFAULT_WALL_CONFIG,
    isPlaceholderTargetId: isPlaceholderTargetId,
    makeWallItemKey: makeWallItemKey,
    normalizeWallConfig: normalizeWallConfig,
    detectPlatformKind: detectPlatformKind,
    isDeviceOnWall: isDeviceOnWall,
    toggleWallItem: toggleWallItem,
    removeWallItem: removeWallItem,
    clearAllWallItems: clearAllWallItems,
    clearWallFolder: clearWallFolder,
    createWallFolder: createWallFolder,
    renameWallFolder: renameWallFolder,
    deleteWallFolder: deleteWallFolder,
    setActiveWallFolder: setActiveWallFolder,
    pinItemToWallFolder: pinItemToWallFolder,
    removeItemFromWallFolder: removeItemFromWallFolder,
    toggleItemInWallFolder: toggleItemInWallFolder,
    getVisibleWallItems: getVisibleWallItems,
    resolveFolderItemCount: resolveFolderItemCount,
    reconcileConnectedWallTargets: reconcileConnectedWallTargets,
    resolveWallTiles: resolveWallTiles,
    buildWallCandidateDevices: buildWallCandidateDevices,
    computeEffectiveGridColumns: computeEffectiveGridColumns,
    computeSnapshotMaxWidth: computeSnapshotMaxWidth,
    runBoundedPool: runBoundedPool,
  };
});
