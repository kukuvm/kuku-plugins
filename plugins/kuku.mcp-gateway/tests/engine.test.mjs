import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("clampPort and buildClientSnippet produce valid loopback MCP JSON", () => {
  assert.equal(E.clampPort(80), 17580);
  assert.equal(E.clampPort(18800), 18800);
  const parsed = JSON.parse(E.buildClientSnippet("cursor", 17580));
  assert.equal(parsed.mcpServers["kuku-remote"].transport, "streamable-http");
  assert.ok(parsed.mcpServers["kuku-remote"].url.endsWith("127.0.0.1:17580/mcp"));
});
