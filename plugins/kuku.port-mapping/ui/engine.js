/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.KuKuPortMappingEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var PORT_PRESETS = [
    { tag: "web", label: "Web (8080)", mode: "tcp", name: "Web", targetHost: "127.0.0.1", targetPort: 8080, localPort: 8080 },
    { tag: "vite", label: "Vite (5173)", mode: "tcp", name: "Vite Dev", targetHost: "127.0.0.1", targetPort: 5173, localPort: 5173 },
    { tag: "ssh", label: "SSH (22)", mode: "tcp", name: "SSH", targetHost: "127.0.0.1", targetPort: 22, localPort: 2222 },
    { tag: "postgres", label: "Postgres (5432)", mode: "tcp", name: "PostgreSQL", targetHost: "127.0.0.1", targetPort: 5432, localPort: 5432 },
    { tag: "mysql", label: "MySQL (3306)", mode: "tcp", name: "MySQL", targetHost: "127.0.0.1", targetPort: 3306, localPort: 3306 },
    { tag: "redis", label: "Redis (6379)", mode: "tcp", name: "Redis", targetHost: "127.0.0.1", targetPort: 6379, localPort: 6379 },
    { tag: "rdp", label: "RDP (3389)", mode: "tcp", name: "RDP", targetHost: "127.0.0.1", targetPort: 3389, localPort: 13389 },
    { tag: "ollama", label: "Ollama (11434)", mode: "tcp", name: "Ollama", targetHost: "127.0.0.1", targetPort: 11434, localPort: 11434 },
    { tag: "socks5", label: "SOCKS5 (10808)", mode: "socks5", name: "SOCKS5 Proxy", targetHost: "127.0.0.1", targetPort: 0, localPort: 10808 },
  ];

  var HTTP_PORTS = { 80: 1, 443: 1, 3000: 1, 3001: 1, 4173: 1, 5000: 1, 5173: 1, 8000: 1, 8080: 1, 8081: 1, 8443: 1, 8888: 1, 9000: 1, 11434: 1 };

  function parsePort(raw) {
    var clean = String(raw === undefined || raw === null ? "" : raw).trim();
    if (!/^[0-9]+$/.test(clean)) return null;
    var num = Number(clean);
    if (!Number.isInteger(num) || num < 1 || num > 65535) return null;
    return num;
  }

  function isValidTargetHost(raw) {
    var h = String(raw || "").trim();
    if (!h || h.length > 253 || /\s/.test(h)) return false;
    if (h === "localhost") return true;
    var v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (v4) {
      return [v4[1], v4[2], v4[3], v4[4]].every(function (p) {
        var n = Number(p);
        return n >= 0 && n <= 255;
      });
    }
    var bareV6 = h.startsWith("[") && h.endsWith("]") ? h.slice(1, -1) : h;
    if (bareV6.indexOf(":") >= 0) {
      return /^[0-9a-fA-F:]+$/.test(bareV6) && bareV6.length >= 2;
    }
    return /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.?$/.test(h);
  }

  function formatAddr(host, port) {
    var clean = host || "127.0.0.1";
    var wrapped = clean.indexOf(":") >= 0 && !clean.startsWith("[") ? "[" + clean + "]" : clean;
    return wrapped + ":" + port;
  }

  function isHttpOpenableRule(rule) {
    if (!rule || rule.mode !== "tcp") return false;
    return Boolean(HTTP_PORTS[rule.local_port] || HTTP_PORTS[rule.target_port]);
  }

  function validateRuleDraft(draft) {
    var lp = parsePort(draft && draft.localPort);
    if (!lp) return { ok: false, field: "localPort" };
    var mode = draft && draft.mode === "socks5" ? "socks5" : "tcp";
    if (mode === "tcp") {
      if (!isValidTargetHost(draft && draft.targetHost)) return { ok: false, field: "targetHost" };
      var tp = parsePort(draft && draft.targetPort);
      if (!tp) return { ok: false, field: "targetPort" };
      return { ok: true, mode: "tcp", localPort: lp, targetHost: String(draft.targetHost).trim(), targetPort: tp };
    }
    return { ok: true, mode: "socks5", localPort: lp, targetHost: "127.0.0.1", targetPort: 0 };
  }

  return {
    PORT_PRESETS: PORT_PRESETS,
    parsePort: parsePort,
    isValidTargetHost: isValidTargetHost,
    formatAddr: formatAddr,
    isHttpOpenableRule: isHttpOpenableRule,
    validateRuleDraft: validateRuleDraft,
  };
});
