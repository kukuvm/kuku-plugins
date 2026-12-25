/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.KuKuAppLauncherEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function normalizeOrientation(raw) {
    if (raw === "portrait" || raw === "landscape") return raw;
    return "auto";
  }

  function filterAndSortApps(apps, opts) {
    var list = Array.isArray(apps) ? apps : [];
    var showSystem = Boolean(opts && opts.showSystemApps);
    var q = String((opts && opts.query) || "").trim().toLowerCase();
    return list
      .filter(function (app) {
        if (!app || !app.package_name) return false;
        if (!showSystem && app.is_system) return false;
        if (!q) return true;
        var label = String(app.label || app.name || "").toLowerCase();
        var pkg = String(app.package_name || "").toLowerCase();
        return label.indexOf(q) >= 0 || pkg.indexOf(q) >= 0;
      })
      .sort(function (a, b) {
        var la = String(a.label || a.name || a.package_name);
        var lb = String(b.label || b.name || b.package_name);
        return la.localeCompare(lb);
      });
  }

  function formatApkPreview(preview) {
    if (!preview || typeof preview !== "object") return "";
    var parts = [];
    if (preview.app_label || preview.label) parts.push(String(preview.app_label || preview.label));
    if (preview.package_name) parts.push(String(preview.package_name));
    if (preview.version_name) parts.push("v" + String(preview.version_name));
    return parts.join(" · ");
  }

  function monogramForApp(app) {
    var label = String((app && (app.label || app.name || app.package_name)) || "?").trim();
    return label ? label.slice(0, 1).toUpperCase() : "?";
  }

  return {
    normalizeOrientation: normalizeOrientation,
    filterAndSortApps: filterAndSortApps,
    formatApkPreview: formatApkPreview,
    monogramForApp: monogramForApp,
  };
});
