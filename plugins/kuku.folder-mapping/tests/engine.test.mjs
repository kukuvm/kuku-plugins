import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import E from "../ui/engine.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("computeFolderDiffPlan respects exclude globs and bidirectional timestamps", () => {
  const plan = E.computeFolderDiffPlan(
    {
      localPath: "/work",
      remotePath: "/srv/work",
      direction: "bidirectional",
      excludePatterns: ".git,*.tmp",
    },
    [
      { name: "main.rs", size_bytes: 120, modified_ms: 5000 },
      { name: "same.txt", size_bytes: 40, modified_ms: 2000 },
      { name: "cache.tmp", size_bytes: 10, modified_ms: 9000 },
    ],
    [
      { name: "main.rs", size_bytes: 100, modified_ms: 3000 },
      { name: "same.txt", size_bytes: 40, modified_ms: 2000 },
      { name: "remote_only.md", size_bytes: 80, modified_ms: 4000 },
    ],
    true
  );
  assert.deepEqual(plan.uploads.map((u) => u.name), ["main.rs"]);
  assert.deepEqual(plan.downloads.map((d) => d.name), ["remote_only.md"]);
  assert.equal(plan.skippedCount, 1);
  assert.equal(plan.excludedCount, 1);
});

test("computeFolderDiffPlan enforces readonly_mirror direction without uploading", () => {
  const plan = E.computeFolderDiffPlan(
    { localPath: "/local", remotePath: "/remote", direction: "readonly_mirror" },
    [{ name: "local_edit.txt", size_bytes: 99, modified_ms: 9999 }],
    [{ name: "mirror.txt", size_bytes: 55, modified_ms: 1000 }],
    true
  );
  assert.equal(plan.uploads.length, 0);
  assert.deepEqual(plan.downloads.map((d) => d.name), ["mirror.txt"]);
});

test("folder-mapping UI supports headless transferOnly connection via devices.listInventory without desktop session", () => {
  const appJs = fs.readFileSync(path.join(HERE, "../ui/app.js"), "utf8");
  assert.match(appJs, /devices\.listInventory/);
  assert.match(appJs, /ensureTransferHostConnected/);
  assert.match(appJs, /transferOnly:\s*true/);
});
