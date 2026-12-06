import test from "node:test";
import { EditorState } from "@codemirror/state";
import { formatSelection } from "../src/markdown/format.ts";
import assert from "node:assert/strict";
import {
  markdownThemes,
  normalizeMarkdownTheme,
} from "../src/markdown/themes.ts";
import { markdownToolbarGroups } from "../src/markdown/toolbar.ts";

test("normalizes Markdown themes and keeps the three built-in choices", () => {
  assert.deepEqual(markdownThemes.map(theme => theme.id), ["clean", "paper", "developer"]);
  assert.equal(normalizeMarkdownTheme("paper"), "paper");
  assert.equal(normalizeMarkdownTheme("developer"), "developer");
  assert.equal(normalizeMarkdownTheme("unknown"), "clean");
  assert.equal(normalizeMarkdownTheme(undefined), "clean");
});

test("exposes grouped Markdown toolbar actions", () => {
  assert.deepEqual(markdownToolbarGroups.map(group => group.label), ["文字", "段落", "插入"]);
  const actions = markdownToolbarGroups.flatMap(group => group.actions.map(action => action.id));
  for (const id of ["bold", "italic", "strike", "heading", "quote", "bullet", "ordered", "task", "link", "image", "inline-code", "code-block", "table"]) {
    assert.ok(actions.includes(id), id);
  }
});

test("source heading menu replaces heading levels and restores a paragraph", () => {
  const view = {
    state: EditorState.create({ doc: "## 一\n##### 二", selection: { anchor: 0, head: 11 } }),
    dispatch(spec) { this.state = this.state.update(spec).state; },
    focus() {},
  };
  formatSelection(view, "### ", "", "标题");
  assert.equal(view.state.doc.toString(), "### 一\n### 二");
  formatSelection(view, "", "", "正文");
  assert.equal(view.state.doc.toString(), "一\n二");
});
