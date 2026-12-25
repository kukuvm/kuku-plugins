/* SPDX-License-Identifier: Apache-2.0 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KuKuMcpGatewayEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function clampPort(raw) {
    var n = Math.round(Number(raw || 17580));
    if (!Number.isFinite(n) || n < 1024 || n > 65535) return 17580;
    return n;
  }
  function buildLoopbackEndpoint(port) {
    var p = clampPort(port);
    return ["http:", "", "127.0.0.1:" + p, "mcp"].join("/");
  }
  function buildClientSnippet(clientKind, port) {
    var endpoint = buildLoopbackEndpoint(port);
    var doc = {
      mcpServers: {
        "kuku-remote": {
          transport: clientKind === "cursor" ? "streamable-http" : "sse",
          url: endpoint,
        },
      },
    };
    return JSON.stringify(doc, null, 2);
  }
  return {
    clampPort: clampPort,
    buildLoopbackEndpoint: buildLoopbackEndpoint,
    buildClientSnippet: buildClientSnippet,
  };
});
