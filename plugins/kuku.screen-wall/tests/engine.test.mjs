import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("../ui/engine.js");

test("normalizeWallConfig clamps invalid fields and drops orphan folder keys", () => {
  const cfg = E.normalizeWallConfig({
    items: [{ hostId: "h1", targetId: "t1", label: "Mac" }, { hostId: "h1", targetId: "t1", label: "Dup" }],
    gridPreset: "invalid",
    refreshIntervalMs: 99999,
    aspectFit: "stretch",
    folders: [{ id: "f1", name: "  Office  ", itemKeys: ["h1:t1", "h1:t1", "missing:1"] }],
    activeFolderId: "missing",
  });
  assert.equal(cfg.items.length, 1);
  assert.equal(cfg.gridPreset, "auto");
  assert.equal(cfg.refreshIntervalMs, 3000);
  assert.equal(cfg.aspectFit, "contain");
  assert.deepEqual(cfg.folders[0].itemKeys, ["h1:t1"]);
  assert.equal(cfg.activeFolderId, null);
});

test("folder CRUD keeps pinned devices when deleting a folder", () => {
  let cfg = E.normalizeWallConfig(E.DEFAULT_WALL_CONFIG);
  const created = E.createWallFolder(cfg, "Lab Servers");
  assert.ok(created.folder);
  cfg = created.next;
  assert.equal(cfg.activeFolderId, created.folder.id);

  cfg = E.pinItemToWallFolder(cfg, created.folder.id, { hostId: "srv1", targetId: "d0", label: "Srv 1", platform: "linux" });
  assert.equal(cfg.items.length, 1);
  assert.equal(E.resolveFolderItemCount(cfg, created.folder.id), 1);
  assert.equal(E.getVisibleWallItems(cfg).length, 1);

  cfg = E.renameWallFolder(cfg, created.folder.id, "Prod Servers");
  assert.equal(cfg.folders[0].name, "Prod Servers");

  cfg = E.clearWallFolder(cfg, created.folder.id);
  assert.equal(E.resolveFolderItemCount(cfg, created.folder.id), 0);
  assert.equal(cfg.items.length, 1);

  cfg = E.pinItemToWallFolder(cfg, created.folder.id, { hostId: "srv1", targetId: "d0", label: "Srv 1", platform: "linux" });
  cfg = E.deleteWallFolder(cfg, created.folder.id);
  assert.equal(cfg.folders.length, 0);
  assert.equal(cfg.activeFolderId, null);
  assert.equal(cfg.items.length, 1);
});

test("reconcileConnectedWallTargets migrates placeholder targetId and deduplicates folders", () => {
  const cfg = E.normalizeWallConfig({
    items: [
      { key: "h1:primary", hostId: "h1", targetId: "primary", label: "Win" },
      { key: "h1:display-1", hostId: "h1", targetId: "display-1", label: "Win" },
    ],
    folders: [{ id: "f1", name: "Work", itemKeys: ["h1:primary", "h1:display-1"] }],
    activeFolderId: "f1",
  });
  const res = E.reconcileConnectedWallTargets(cfg, [
    { host_id: "h1", host_platform: "windows", connected: true, targets: [{ id: "display-1", name: "Main", node_kind: "desktop" }] },
  ]);
  assert.equal(res.changed, true);
  assert.equal(res.next.items.length, 1);
  assert.equal(res.next.items[0].key, "h1:display-1");
  assert.deepEqual(res.next.folders[0].itemKeys, ["h1:display-1"]);
});

test("resolveWallTiles and buildWallCandidateDevices compute accurate lifecycle states", () => {
  const cfg = E.normalizeWallConfig({
    items: [
      { hostId: "h-live", targetId: "t1", label: "Live" },
      { hostId: "h-stop", targetId: "vm1", label: "VM" },
      { hostId: "h-ready", targetId: "primary", label: "Ready" },
      { hostId: "h-off", targetId: "primary", label: "Off" },
    ],
  });
  const tiles = E.resolveWallTiles({
    items: cfg.items,
    hosts: [
      { host_id: "h-live", host_name: "Mac", host_platform: "macos", connected: true, targets: [{ id: "t1", name: "Built-in", status: "running", resolution: [1920, 1080], node_kind: "desktop" }] },
      { host_id: "h-stop", host_name: "VM Host", host_platform: "macos", connected: true, targets: [{ id: "vm1", name: "Android", status: "stopped", resolution: [1080, 1920], node_kind: "kuku_vm_instance" }] },
    ],
    cloudNodes: [{ device_id: "h-ready", display_name: "Linux Box", os_platform: "linux", node_kind: "linux_server", online: true, requires_pin: true }],
    discovered: [],
    bookmarks: [{ host_id: "h-off", name: "Saved PC", addr: "10.0.0.5:9000", platform: "windows", requires_pin: false }],
    thumbnails: { "h-live:t1": "data:image/jpeg;base64,abc" },
    connectingHostIds: [],
  });
  assert.deepEqual(tiles.map((t) => t.state), ["live", "connected_stopped", "ready_unconnected", "offline"]);
  assert.equal(tiles[0].thumbnailUrl, "data:image/jpeg;base64,abc");
  assert.equal(tiles[2].requiresPin, true);

  const candidates = E.buildWallCandidateDevices({
    hosts: [{ host_id: "h-live", host_name: "Mac", host_platform: "macos", connected: true, targets: [{ id: "t1", name: "Built-in" }] }],
    cloudNodes: [{ device_id: "h-ready", display_name: "Linux", os_platform: "linux", online: true }],
    discovered: [],
    bookmarks: [],
    pinnedItems: cfg.items,
  });
  assert.equal(candidates[0].hostId, "h-live");
  assert.equal(candidates[0].pinned, true);
});

test("computeEffectiveGridColumns and runBoundedPool behave predictably", async () => {
  assert.equal(E.computeEffectiveGridColumns("auto", 1), 1);
  assert.equal(E.computeEffectiveGridColumns("auto", 4), 2);
  assert.equal(E.computeEffectiveGridColumns("auto", 6), 3);
  assert.equal(E.computeEffectiveGridColumns("auto", 12), 4);
  assert.equal(E.computeEffectiveGridColumns("2x2", 12), 2);
  assert.equal(E.computeSnapshotMaxWidth(4), 360);

  let active = 0;
  let peak = 0;
  await E.runBoundedPool([1, 2, 3, 4, 5, 6, 7], 3, async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active -= 1;
  });
  assert.ok(peak <= 3);
});

test("screen-wall render preserves body, folder strip, and dialog scroll positions across auto-refresh (fb_25e69f69)", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const appSrc = fs.readFileSync(path.join(dir, "..", "ui", "app.js"), "utf8");

  assert.match(appSrc, /function captureScrollSnapshot\(\)/);
  assert.match(appSrc, /function restoreScrollSnapshot\(snap, opts\)/);
  assert.match(appSrc, /var scrollSnap = captureScrollSnapshot\(\);[\s\S]*?appEl\.textContent = "";/);
  assert.match(appSrc, /nextBody\.scrollTop = resetBody \? 0 : snap\.bodyScrollTop;/);
  assert.match(appSrc, /nextFolderList\.scrollLeft = snap\.folderScrollLeft;/);
  assert.match(appSrc, /nextDialogBody\.scrollTop = snap\.dialogScrollTop;/);
  assert.match(appSrc, /restoreScrollSnapshot\(scrollSnap, opts\);/);
});
