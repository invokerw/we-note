import assert from "node:assert/strict";
import test from "node:test";
import { performance } from "node:perf_hooks";
import { quickQuery, quickResults, quickChoices, snippet, mindFields } from "../src/quickSearch.ts";

const paths = [
  "财务/预算.md",
  "产品/预算评审.md",
  "归档/年度预算.md",
  "会议/周会.md",
  "手册/立项.md",
  "日记/周五.md",
  "预算/联系人.txt",
];
const files = paths.map((path, i) => ({ path, id: String(i), version: "v", locked: false, star: i === 5 }));
const hits = [["预算"], ["预算表"], null, ["预算", "待办"], [], []].flatMap((tags, i) =>
  tags ? [{ path: paths[i], tags, body: true, heading: i === 4 ? "预算审批" : undefined }] : [],
);
const options = { files, recent: ["5", "3"], current: paths[5] };
const result = (input, data = hits, content = false, state = options) =>
  quickResults(state, quickQuery(input), data, content).map((row) => row.file.id);

test("seven notes rank by best hit, then recency/star, never duplicate", () => {
  assert.deepEqual(result("预算"), ["0", "1", "2", "3", "4", "5", "6"]);
  assert.deepEqual(result("预算", hits, true), ["4", "5", "3", "0", "1"]);
  assert.deepEqual(
    result("预算", undefined, false, {
      ...options,
      files: [...files, { ...files[0], id: "7", path: "个人/预算.md" }],
      recent: ["7", "5"],
    }),
    ["7", "0", "1", "2", "3", "4", "5", "6"],
  );
  assert.deepEqual(result("财务/预算", []), ["0"]);
  assert.deepEqual(result("", []), ["3"]);
  assert.deepEqual(result("", [], false, { ...options, recent: [], current: "" }), ["5"]);
  assert.deepEqual(result("预算", null), ["0", "1", "2"]);
  assert.deepEqual(result("#预算 预算", null), []);
});

test("co-occurrence completion, exact tag, escapes and locked results", () => {
  const suggest = (s) => quickChoices(quickQuery(s), hits)?.map((t) => [t.name, t.count]);
  assert.deepEqual(suggest("#预"), [
    ["预算", 2],
    ["预算表", 1],
  ]);
  assert.deepEqual(suggest("tag:#预算 #"), [["待办", 1]]);
  assert.equal(suggest("#预算"), undefined);
  assert.equal(suggest("#未写过 "), undefined);
  assert.deepEqual(result("#预算"), ["3", "0"]);
  assert.deepEqual(result("tag:预算 #待办 报价", [hits[2]]), ["3"]);
  assert.equal(quickQuery("\\#预算").q, "#预算");
  const locked = {
    ...options,
    files: files.filter((f) => f.id !== "3").map((f) => ({ ...f, locked: f.id === "0" })),
  };
  assert.deepEqual(result("#预算 ", hits, false, locked), []);
  assert.deepEqual(result("预算", hits, true, locked), ["4", "5", "1"]);
  assert.deepEqual(result("财务", [], false, locked), []);
  assert.equal(result("预算", hits, false, locked)[0], "0");
});

test("filename extension, natural order, tag-only and path-only matches", () => {
  const names = ["路线2.md", "路线10.md", "路线.mind.json", "路线.md", "路线", "路线/图.md", "路线/"];
  const state = { ...options, files: names.map((path) => ({ id: path, path })), recent: [] };
  assert.deepEqual(result("路线", [], false, state), [
    "路线",
    "路线.md",
    "路线.mind.json",
    "路线2.md",
    "路线10.md",
    "路线/图.md",
  ]);
  assert.deepEqual(result("路线/图", [], false, state), ["路线/图.md"]);
  assert.deepEqual(result("#待办 手册", [{ path: paths[4], tags: ["待办"] }]), ["4"]);
});

test("snippets and mind map only contain user text", () => {
  const mind = {
    nodeData: {
      id: "private-id",
      topic: "root",
      style: { color: "secret" },
      children: [{ topic: "甲", note: "Beta", tags: ["A", { text: "B" }] }],
    },
    summaries: [{ label: "C" }],
    arrows: [{ label: "D" }],
  };
  assert.deepEqual(mindFields(mind), ["root", "甲", "Beta", "A", "B", "C", "D"]);
  assert.equal(
    snippet("前".repeat(40) + "WeNote" + "后".repeat(40), "wenote"),
    "…" + "前".repeat(24) + "WeNote" + "后".repeat(24) + "…",
  );
  assert.equal(snippet("🙂".repeat(30) + "abc", "ABC"), "…" + "🙂".repeat(24) + "abc");
});

test("10,000 loaded paths remain searchable before content arrives", () => {
  const state = {
    ...options,
    files: Array.from({ length: 10000 }, (_, i) => ({ id: String(i), path: `项目/${i} 计划.md` })),
    recent: [],
  };
  const runs = [];
  for (let i = 0; i < 30; i++) {
    const start = performance.now();
    assert.equal(result("计划", null, false, state).length, 10000);
    runs.push(performance.now() - start);
  }
  console.log("10k filename ranking p95 (ms)", runs.sort((a, b) => a - b)[28].toFixed(1));
});
