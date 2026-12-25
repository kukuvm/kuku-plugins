/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.KuKuFileToolsEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function isVirtualDrivesRoot(p) {
    return p === "@drives" || p === "/@drives";
  }

  function formatBytes(bytes) {
    var n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    if (n < 1024) return Math.round(n) + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB";
    return (n / 1073741824).toFixed(2) + " GB";
  }

  function formatSpeed(bps) {
    var n = Number(bps);
    if (!Number.isFinite(n) || n <= 0) return "";
    return formatBytes(n) + "/s";
  }

  function buildBreadcrumbs(currentPath, drivesLabel) {
    var raw = String(currentPath || "").trim();
    var dLabel = drivesLabel || "Drives";
    if (!raw) return [{ label: "/", targetPath: "/" }];

    if (raw === "/@drives" || /^\/[A-Za-z]:(?:\/|$)/.test(raw)) {
      var rItems = [{ label: dLabel, targetPath: "/@drives" }];
      if (raw !== "/@drives") {
        var rParts = raw.slice(1).split("/").filter(Boolean);
        for (var i = 0; i < rParts.length; i += 1) {
          rItems.push({
            label: rParts[i],
            targetPath: "/" + rParts.slice(0, i + 1).join("/"),
          });
        }
      }
      return rItems;
    }

    if (raw === "@drives" || /^[A-Za-z]:(?:[\\/]|$)/.test(raw)) {
      var lItems = [{ label: dLabel, targetPath: "@drives" }];
      if (raw !== "@drives") {
        var drive = raw.slice(0, 2);
        lItems.push({ label: drive, targetPath: drive + "\\" });
        var rest = raw.slice(2).split(/[\\/]+/).filter(Boolean);
        for (var j = 0; j < rest.length; j += 1) {
          lItems.push({
            label: rest[j],
            targetPath: drive + "\\" + rest.slice(0, j + 1).join("\\"),
          });
        }
      }
      return lItems;
    }

    var pItems = [{ label: "/", targetPath: "/" }];
    var pParts = raw.split("/").filter(Boolean);
    for (var k = 0; k < pParts.length; k += 1) {
      pItems.push({
        label: pParts[k],
        targetPath: "/" + pParts.slice(0, k + 1).join("/"),
      });
    }
    return pItems;
  }

  function parentPath(currentPath) {
    var crumbs = buildBreadcrumbs(currentPath, "Drives");
    if (crumbs.length <= 1) return crumbs[0].targetPath;
    return crumbs[crumbs.length - 2].targetPath;
  }

  function joinPath(dirPath, name) {
    var base = String(dirPath || "").trim();
    var cleanName = String(name || "").replace(/^[\\/]+|[\\/]+$/g, "");
    if (!cleanName) return base || "/";
    if (base === "@drives") return cleanName;
    if (base === "/@drives") return "/" + cleanName;
    var isWin = /^[A-Za-z]:/.test(base) || base.indexOf("\\") >= 0;
    var sep = isWin ? "\\" : "/";
    if (!base) return "/" + cleanName;
    if (base.endsWith("/") || base.endsWith("\\")) return base + cleanName;
    return base + sep + cleanName;
  }

  function isEntryDir(entry) {
    return Boolean(entry && (entry.is_dir || entry.kind === "dir" || entry.entry_type === "dir"));
  }

  function filterEntries(entries, query) {
    var list = Array.isArray(entries) ? entries : [];
    var q = String(query || "").trim().toLowerCase();
    if (!q) return list.slice();
    return list.filter(function (e) {
      return String((e && e.name) || "").toLowerCase().indexOf(q) >= 0;
    });
  }

  function sortEntries(entries, sortBy, sortDir) {
    var list = Array.isArray(entries) ? entries.slice() : [];
    var field = sortBy || "name";
    var mul = sortDir === "desc" ? -1 : 1;
    list.sort(function (a, b) {
      var aDir = isEntryDir(a) ? 1 : 0;
      var bDir = isEntryDir(b) ? 1 : 0;
      if (aDir !== bDir) return bDir - aDir;
      if (field === "size") {
        var diffS = (Number(a.size_bytes || a.size || 0) - Number(b.size_bytes || b.size || 0)) * mul;
        if (diffS !== 0) return diffS;
      } else if (field === "modified") {
        var diffM = (Number(a.modified_ms || 0) - Number(b.modified_ms || 0)) * mul;
        if (diffM !== 0) return diffM;
      }
      return String(a.name || "").localeCompare(String(b.name || "")) * mul;
    });
    return list;
  }

  function isApkFile(name) {
    return /\.apk$/i.test(String(name || "").trim());
  }

  function summarizeTransfers(jobs) {
    var list = Array.isArray(jobs) ? jobs : [];
    var active = 0;
    var done = 0;
    var failed = 0;
    for (var i = 0; i < list.length; i += 1) {
      var st = list[i] && list[i].status;
      if (st === "done" || st === "completed") done += 1;
      else if (st === "failed" || st === "error") failed += 1;
      else active += 1;
    }
    return { total: list.length, active: active, done: done, failed: failed };
  }

  return {
    isVirtualDrivesRoot: isVirtualDrivesRoot,
    formatBytes: formatBytes,
    formatSpeed: formatSpeed,
    buildBreadcrumbs: buildBreadcrumbs,
    parentPath: parentPath,
    joinPath: joinPath,
    isEntryDir: isEntryDir,
    filterEntries: filterEntries,
    sortEntries: sortEntries,
    isApkFile: isApkFile,
    summarizeTransfers: summarizeTransfers,
  };
});
