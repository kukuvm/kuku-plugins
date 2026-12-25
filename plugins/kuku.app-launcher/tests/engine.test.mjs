import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("filterAndSortApps filters system packages and matches search query", () => {
  const apps = [
    { package_name: "com.android.settings", label: "Settings", is_system: true },
    { package_name: "org.mozilla.firefox", label: "Firefox", is_system: false },
    { package_name: "com.valvesoftware.steamlink", label: "Steam Link", is_system: false },
  ];
  assert.deepEqual(
    E.filterAndSortApps(apps, { showSystemApps: false, query: "" }).map((a) => a.label),
    ["Firefox", "Steam Link"]
  );
  assert.deepEqual(
    E.filterAndSortApps(apps, { showSystemApps: true, query: "set" }).map((a) => a.label),
    ["Settings"]
  );
});

test("formatApkPreview and normalizeOrientation handle edge cases", () => {
  assert.equal(
    E.formatApkPreview({ app_label: "Demo", package_name: "io.kuku.demo", version_name: "2.1.0" }),
    "Demo · io.kuku.demo · v2.1.0"
  );
  assert.equal(E.normalizeOrientation("landscape"), "landscape");
  assert.equal(E.normalizeOrientation("bogus"), "auto");
  assert.equal(E.monogramForApp({ label: "telegram" }), "T");
});
