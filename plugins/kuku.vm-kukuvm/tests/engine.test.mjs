import test from "node:test";
import assert from "node:assert/strict";
import E from "../ui/engine.js";

test("collectVmInstances filters VM targets and respects showStopped toggle", () => {
  const hosts = [
    {
      host_id: "h1",
      host_name: "Mac Studio",
      targets: [
        { id: "vm-1", name: "Android 14 #1", status: "ready", node_kind: "kuku_vm_instance" },
        { id: "vm-2", name: "Android 14 #2", status: "stopped", node_kind: "kuku_vm_instance" },
      ],
    },
  ];
  assert.equal(E.collectVmInstances(hosts, true).length, 2);
  assert.equal(E.collectVmInstances(hosts, false).length, 1);
});
