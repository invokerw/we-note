import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const server = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});

try {
  const { wikiLinkContext, slashWikiLinkContext, wikiLinkCandidates, wikiLinkText, wikiLinkCompletion } =
    await server.ssrLoadModule("/src/markdown/wikilinkCompletion.ts");

  test("finds the unfinished Wiki Link query after the opening brackets", () => {
    const source = "正文 [[项目/会";
    assert.deepEqual(wikiLinkContext(source, source.length), {
      from: "正文 [[".length,
      query: "项目/会",
    });
    assert.equal(wikiLinkContext("正文 [[已闭合]]", 11), undefined);
    assert.equal(wikiLinkContext("正文 \\[[会", 7), undefined);
    assert.equal(wikiLinkContext("正文 [[会|别名", 10), undefined);
  });

  test("converts a Crepe slash query into a Wiki Link query", () => {
    assert.deepEqual(slashWikiLinkContext("/项目/会", 5), {
      from: 0,
      query: "项目/会",
    });
    assert.deepEqual(slashWikiLinkContext("/", 1), { from: 0, query: "" });
    assert.equal(slashWikiLinkContext("正文/项目", 8), undefined);
  });

  test("matches both a full path and a file name", () => {
    const paths = [
      "项目/会议记录.md",
      "项目/路线.mind.json",
      "读书.md",
      "归档/旧会议记录.txt",
    ];
    assert.deepEqual(wikiLinkCandidates(paths, "路线"), ["项目/路线.mind.json"]);
    assert.deepEqual(wikiLinkCandidates(paths, "会议记录"), [
      "项目/会议记录.md",
      "归档/旧会议记录.txt",
    ]);
    assert.deepEqual(wikiLinkCandidates(paths, "项目/"), [
      "项目/会议记录.md",
      "项目/路线.mind.json",
    ]);
  });

  test("wraps the selected path in a Wiki Link", () => {
    assert.equal(wikiLinkText("项目/会议记录.md"), "[[项目/会议记录.md]]");
  });

  test("offers notebook files and excludes directory entries", () => {
    assert.deepEqual(wikiLinkCandidates(["资料/", "资料/会议.md"], ""), ["资料/会议.md"]);
  });

  test("provides a completion source only for unfinished links in prose", async () => {
    const [{ EditorState }, { CompletionContext }, { markdown, markdownLanguage }] =
      await Promise.all([
        import("@codemirror/state"),
        import("@codemirror/autocomplete"),
        import("@codemirror/lang-markdown"),
      ]);
    const complete = (doc) => {
      const state = EditorState.create({
        doc,
        extensions: [markdown({ base: markdownLanguage })],
      });
      const source = wikiLinkCompletion(() => ["项目/会议记录.md", "读书.md"]);
      return { state, result: source(new CompletionContext(state, state.doc.length, false)) };
    };

    const active = complete("正文 [[会议");
    assert.equal(active.result.from, "正文 [[".length);
    assert.deepEqual(active.result.options.map((item) => item.label), ["项目/会议记录.md"]);
    assert.equal(complete("正文 `[[会议").result, null);
    assert.equal(complete("```md\n[[会议").result, null);

    let current = active.state;
    const view = {
      state: current,
      dispatch(spec) {
        current = current.update(spec).state;
        this.state = current;
      },
    };
    const option = active.result.options[0];
    option.apply(view, option, active.result.from, active.state.doc.length);
    assert.equal(current.doc.toString(), "正文 [[项目/会议记录.md]]");
    assert.equal(current.selection.main.head, current.doc.length);
  });

  test("reuses a close bracket pair already inserted at the cursor", async () => {
    const [{ EditorState }, { CompletionContext }, { markdown, markdownLanguage }] =
      await Promise.all([
        import("@codemirror/state"),
        import("@codemirror/autocomplete"),
        import("@codemirror/lang-markdown"),
      ]);
    const doc = "正文 [[]]";
    const position = "正文 [[".length;
    const state = EditorState.create({
      doc,
      selection: { anchor: position },
      extensions: [markdown({ base: markdownLanguage })],
    });
    const source = wikiLinkCompletion(() => ["项目/会议记录.md"]);
    const result = source(new CompletionContext(state, position, false));
    assert.ok(result);

    let current = state;
    const view = {
      state: current,
      dispatch(spec) {
        current = current.update(spec).state;
        this.state = current;
      },
    };
    const option = result.options[0];
    option.apply(view, option, result.from, result.to);
    assert.equal(current.doc.toString(), "正文 [[项目/会议记录.md]]");
    assert.equal(current.selection.main.head, current.doc.length);
  });
} finally {
  await server.close();
}
