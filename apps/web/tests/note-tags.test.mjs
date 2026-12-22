import test from "node:test";
import assert from "node:assert/strict";
import cases from "../../../testdata/note-tags.json" with { type: "json" };
import { inspect, indexedTags, parseMarkdown, tagSyntax } from "../src/markdown/document.ts";
import { formatMarkdown, defaultMarkdownSaveFormatOptions } from "../src/markdown/saveFormat.ts";

for (const [index, { source, tags }] of cases.entries())
  test("tag extraction " + index, () => assert.deepEqual(inspect(source).tags, tags));

test("spacing keeps compound tags intact", () => {
  const result = formatMarkdown("发布v2 #版本v2。#项目WeNote2", defaultMarkdownSaveFormatOptions);
  assert.match(result.text, /发布 v 2 #版本v2。#项目WeNote2/);
});

test("flat list and combinations use the same canonical keys offline", async () => {
  const { tagList, matchTags, parseSearch, suggestTags } = await import("../src/tags.ts");
  const notes = cases.slice(0, 4).map((c) => c.tags);
  const list = tagList(notes);
  assert.equal(list.length, 5);
  assert.deepEqual(
    list.find((t) => t.name === "项目"),
    { key: "项目", name: "项目", count: 3 },
  );
  assert.deepEqual(
    suggestTags(list, "we").map((t) => t.name),
    ["WeNote"],
  );
  for (const [query, indexes, q] of [
    ["tag:项目", [0, 1, 2], ""],
    ["#WENOTE", [0, 1], ""],
    ["#待办 tag:#官网", [2], ""],
    ["#官网 #待办", [2], ""],
    ["#项目 #待办 #待办 预算  测试", [0, 2], "预算  测试"],
    ["#项目 #未完/", [0, 1, 2], "#未完/"],
    ["#待办 #", [0, 2], ""],
  ]) {
    const parsed = parseSearch(query);
    assert.equal(parsed.q, q);
    assert.deepEqual(
      notes.flatMap((tags, i) => (matchTags(tags, parsed.tags).length ? [i] : [])),
      indexes,
    );
  }
  for (const literal of [
    "#项目/官网",
    "#项目/",
    "tag:#项目/官网",
    "预算 #待办",
    "# 标题",
    "C#",
    "#2026",
    "\\#项目",
    "\\tag:项目",
  ]) {
    const parsed = parseSearch(literal);
    assert.deepEqual(parsed.tags, []);
    assert.equal(parsed.candidate, undefined);
    assert.equal(parsed.q, literal.replace(/^\\/, ""));
  }
});

test("preview keeps underscores and spelling, even if the parser saw emphasis", () => {
  const { source, tags } = cases[8];
  const tree = parseMarkdown(source);
  tagSyntax(source)(tree);
  assert.deepEqual(
    tree.children[0].children.filter((n) => n.type === "link").map((n) => n.children[0].value),
    tags.map((name) => "#" + name),
  );
  assert.equal(
    tree.children[0].children.some((n) => n.type === "emphasis"),
    false,
  );
  assert.equal(indexedTags(cases[11].source)[0], "DEMO");
});
