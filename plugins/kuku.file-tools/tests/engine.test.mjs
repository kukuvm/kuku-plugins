import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("buildBreadcrumbs handles POSIX, local @drives, and remote /@drives paths", () => {
  assert.deepEqual(E.buildBreadcrumbs("/home/kuku/docs", "Drives"), [
    { label: "/", targetPath: "/" },
    { label: "home", targetPath: "/home" },
    { label: "kuku", targetPath: "/home/kuku" },
    { label: "docs", targetPath: "/home/kuku/docs" },
  ]);
  assert.deepEqual(E.buildBreadcrumbs("C:\\Users\\Demo", "Drives"), [
    { label: "Drives", targetPath: "@drives" },
    { label: "C:", targetPath: "C:\\" },
    { label: "Users", targetPath: "C:\\Users" },
    { label: "Demo", targetPath: "C:\\Users\\Demo" },
  ]);
  assert.deepEqual(E.buildBreadcrumbs("/C:/Work", "Drives"), [
    { label: "Drives", targetPath: "/@drives" },
    { label: "C:", targetPath: "/C:" },
    { label: "Work", targetPath: "/C:/Work" },
  ]);
});

test("parentPath and joinPath preserve OS separators", () => {
  assert.equal(E.parentPath("C:\\Users\\Demo"), "C:\\Users");
  assert.equal(E.parentPath("C:\\"), "@drives");
  assert.equal(E.joinPath("C:\\Users", "Notes.txt"), "C:\\Users\\Notes.txt");
  assert.equal(E.joinPath("/var/log", "syslog"), "/var/log/syslog");
});

test("sortEntries keeps directories first and sorts by size or name", () => {
  const sorted = E.sortEntries(
    [
      { name: "b.txt", is_dir: false, size_bytes: 500 },
      { name: "alpha", is_dir: true, size_bytes: 0 },
      { name: "a.apk", is_dir: false, size_bytes: 100 },
    ],
    "size",
    "asc"
  );
  assert.deepEqual(sorted.map((x) => x.name), ["alpha", "a.apk", "b.txt"]);
  assert.equal(E.isApkFile("a.apk"), true);
});

test("formatBytes and summarizeTransfers compute readable stats", () => {
  assert.equal(E.formatBytes(1536), "1.5 KB");
  assert.equal(E.formatSpeed(2097152), "2.0 MB/s");
  assert.deepEqual(
    E.summarizeTransfers([{ status: "running" }, { status: "done" }, { status: "failed" }]),
    { total: 3, active: 1, done: 1, failed: 1 }
  );
});
