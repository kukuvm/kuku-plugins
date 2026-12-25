/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.KuKuFolderMappingEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_EXCLUDES = ".git,node_modules,.DS_Store,*.tmp";

  function globToRegExp(glob) {
    var escaped = String(glob || "")
      .trim()
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".");
    return new RegExp("^" + escaped + "$", "i");
  }

  function compileExcludes(raw) {
    return String(raw || "")
      .split(",")
      .map(function (s) { return s.trim(); })
      .filter(Boolean)
      .map(globToRegExp);
  }

  function isExcluded(name, compiled) {
    var n = String(name || "");
    for (var i = 0; i < compiled.length; i += 1) {
      if (compiled[i].test(n)) return true;
    }
    return false;
  }

  function joinChildPath(base, name) {
    var b = String(base || "").trim();
    var c = String(name || "").replace(/^[\\/]+|[\\/]+$/g, "");
    if (!b) return "/" + c;
    var sep = /^[A-Za-z]:/.test(b) || b.indexOf("\\") >= 0 ? "\\" : "/";
    return (b.endsWith("/") || b.endsWith("\\")) ? b + c : b + sep + c;
  }

  function isFileEntry(e) {
    return Boolean(e && e.name && !e.is_dir && e.kind !== "dir" && e.entry_type !== "dir");
  }

  function computeFolderDiffPlan(rule, localEntries, remoteEntries, protectReadonly) {
    var compiled = compileExcludes(rule && rule.excludePatterns !== undefined ? rule.excludePatterns : DEFAULT_EXCLUDES);
    var lMap = {};
    var rMap = {};
    var excludedCount = 0;

    (Array.isArray(localEntries) ? localEntries : []).forEach(function (e) {
      if (!isFileEntry(e)) return;
      if (isExcluded(e.name, compiled)) {
        excludedCount += 1;
        return;
      }
      lMap[e.name] = e;
    });

    (Array.isArray(remoteEntries) ? remoteEntries : []).forEach(function (e) {
      if (!isFileEntry(e)) return;
      if (isExcluded(e.name, compiled)) {
        excludedCount += 1;
        return;
      }
      rMap[e.name] = e;
    });

    var names = Object.keys(Object.assign({}, lMap, rMap)).sort();
    var uploads = [];
    var downloads = [];
    var skippedCount = 0;
    var dir = (rule && rule.direction) || "bidirectional";

    names.forEach(function (name) {
      var l = lMap[name];
      var r = rMap[name];
      var lSize = l ? Number(l.size_bytes || l.size || 0) : -1;
      var rSize = r ? Number(r.size_bytes || r.size || 0) : -1;
      var lMod = l ? Number(l.modified_ms || 0) : 0;
      var rMod = r ? Number(r.modified_ms || 0) : 0;

      if (dir === "readonly_mirror") {
        if (!r) return;
        if (l && protectReadonly !== false && lSize === rSize) {
          skippedCount += 1;
          return;
        }
        if (!l || rMod > lMod || lSize !== rSize) {
          downloads.push({ name: name, remotePath: r.path || joinChildPath(rule.remotePath, name) });
        } else {
          skippedCount += 1;
        }
        return;
      }

      if (dir === "local_to_remote") {
        if (!l) return;
        if (!r || lSize !== rSize || lMod > rMod) {
          uploads.push({ name: name, localPath: l.path || joinChildPath(rule.localPath, name) });
        } else {
          skippedCount += 1;
        }
        return;
      }

      if (dir === "remote_to_local") {
        if (!r) return;
        if (!l || lSize !== rSize || rMod > lMod) {
          downloads.push({ name: name, remotePath: r.path || joinChildPath(rule.remotePath, name) });
        } else {
          skippedCount += 1;
        }
        return;
      }

      // bidirectional
      if (l && !r) {
        uploads.push({ name: name, localPath: l.path || joinChildPath(rule.localPath, name) });
      } else if (r && !l) {
        downloads.push({ name: name, remotePath: r.path || joinChildPath(rule.remotePath, name) });
      } else if (l && r) {
        if (lSize === rSize && Math.abs(lMod - rMod) <= 1000) {
          skippedCount += 1;
        } else if (lMod >= rMod) {
          uploads.push({ name: name, localPath: l.path || joinChildPath(rule.localPath, name) });
        } else {
          downloads.push({ name: name, remotePath: r.path || joinChildPath(rule.remotePath, name) });
        }
      }
    });

    return {
      uploads: uploads,
      downloads: downloads,
      skippedCount: skippedCount,
      excludedCount: excludedCount,
    };
  }

  return {
    DEFAULT_EXCLUDES: DEFAULT_EXCLUDES,
    compileExcludes: compileExcludes,
    isExcluded: isExcluded,
    joinChildPath: joinChildPath,
    computeFolderDiffPlan: computeFolderDiffPlan,
  };
});
