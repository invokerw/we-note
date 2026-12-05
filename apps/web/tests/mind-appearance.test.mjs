import test from "node:test";
import assert from "node:assert/strict";
import { changeMap } from "../src/mcp/content.ts";
import { readMindMap } from "../src/plugins/mindFile.ts";
import { appearance, copyNodeLooks, markerGroups, setBorder, toggleMarker } from "../src/plugins/mindAppearance.ts";

function fixture() {
  return {
    nodeData: {
      id: "root", topic: "评审", children: [
        { id: "branch", topic: "准备", children: [
          { id: "item", topic: "评审", icons: ["★"], style: { border: "2px solid #b53349" } },
        ] },
        { id: "other", topic: "上线" },
      ],
    },
    meta: {
      otherPlugin: { version: 3 },
      wenoteAppearance: {
        version: 1, preset: "teal", futureSetting: { enabled: true },
        byNode: {
          branch: { markers: ["flag-red"] },
          item: { markers: ["priority-1", "progress-50"], futureNodeSetting: "keep" },
          other: { markers: ["flag-blue"] },
        },
      },
    },
    extra: ["数据往返"],
  };
}

const edit = (doc, ...operations) => readMindMap(changeMap(JSON.stringify(doc), operations).text);

test("deleting a subtree also removes its node appearance and preserves other extensions", () => {
  const before = fixture();
  const after = edit(before, { op: "delete_node", node_id: "branch", subtree: true });
  assert.deepEqual(after.meta.wenoteAppearance.byNode, {
    other: before.meta.wenoteAppearance.byNode.other,
  });
  assert.deepEqual(after.meta.otherPlugin, before.meta.otherPlugin);
  assert.deepEqual(after.meta.wenoteAppearance.futureSetting, before.meta.wenoteAppearance.futureSetting);
  assert.deepEqual(after.extra, before.extra);
});

test("moving and renaming a decorated node retain its styles, legacy icons and markers", () => {
  const before = fixture();
  const after = edit(before,
    { op: "move_node", node_id: "item", parent_id: "other" },
    { op: "update_node", node_id: "item", topic: "二次评审" },
  );
  assert.deepEqual(after.meta, before.meta);
  assert.deepEqual(after.nodeData.children[1].children[0], {
    ...before.nodeData.children[0].children[0], topic: "二次评审",
  });
});

test("mixed selections replace only the exclusive group and toggle shared markers together", () => {
  const map = appearance(fixture()), ids = ["branch", "item"];
  const priority = markerGroups.find(g => g.id === "priority");
  const flags = markerGroups.find(g => g.id === "flag");
  toggleMarker(map, ids, priority, "priority-2");
  toggleMarker(map, ids, flags, "flag-red");
  assert.deepEqual(map.byNode.branch.markers, ["flag-red", "priority-2"]);
  assert.deepEqual(map.byNode.item.markers, ["progress-50", "priority-2", "flag-red"]);
  toggleMarker(map, ids, flags, "flag-red");
  assert.deepEqual(map.byNode.branch.markers, ["priority-2"]);
  assert.deepEqual(map.byNode.item.markers, ["progress-50", "priority-2"]);
});

test("copied descendants get independent marker records and border resets preserve native styles", () => {
  const doc = fixture(), map = appearance(doc), branch = doc.nodeData.children[0];
  copyNodeLooks(map, branch, { id: "new", children: [{ id: "new-child" }] });
  map.byNode["new-child"].markers.pop();
  assert.deepEqual(map.byNode.item.markers, ["priority-1", "progress-50"]);
  const node = branch.children[0], original = structuredClone(node.style);
  setBorder(node, map.byNode.item, "width", 4);
  assert.equal(node.style.border, "4px solid #b53349");
  setBorder(node, map.byNode.item, "style", "dashed");
  setBorder(node, map.byNode.item, "width", undefined);
  assert.equal(node.style.border, "2px dashed #b53349");
  setBorder(node, map.byNode.item, "style", undefined);
  assert.deepEqual(node.style, original);
});
