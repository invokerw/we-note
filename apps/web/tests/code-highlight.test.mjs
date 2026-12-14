import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { highlightTree } from "@lezer/highlight";
import { createServer } from "vite";

const server = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
});

try {
  const module = await server.ssrLoadModule("/src/markdown/codeHighlight.ts");
  const commonLanguageDescriptions = module.commonLanguageDescriptions ?? [];
  const { fenceLanguage } = module;

  test("Mermaid fences highlight keywords, arrows, text, numbers and comments", () => {
    const language = fenceLanguage("MeRmAiD title");
    assert.ok(language, "missing Mermaid language");
    const text = 'flowchart LR\n  A["转交"] --> B\n  %% 校对\n  C : 42';
    const tokens = new Map();
    highlightTree(language.parser.parse(text), module.codeTokens,
      (from, to, style) => tokens.set(text.slice(from, to), style));
    for (const [token, style] of [["flowchart", "keyword"], ["LR", "keyword"], ['"转交"', "string"],
      ["-->", "operator"], ["%% 校对", "comment"], ["42", "literal"]]) {
      assert.equal(tokens.get(token), "md-" + style, token);
    }
  });

  test("Mermaid distinguishes relations and messages without changing other languages", () => {
    function operators(language, text) {
      const edges = [];
      highlightTree(fenceLanguage(language).parser.parse(text), module.codeTokens, (from, to, style) => {
        if (style === "md-operator") edges.push(text.slice(from, to));
      });
      return edges;
    }
    assert.deepEqual(operators("mermaid", "NOTEBOOK ||--o{ NOTE : contains\n  A->>B: Request\n  B-->>A: Reply\n  A -.->|完成| C"),
      ["||--o{", "->>", "-->>", "-.->"]);
    assert.deepEqual(operators("ts", "const x = a + b;"), []);
  });

  test("recognizes the selected common code block languages and aliases", () => {
    assert.deepEqual(
      commonLanguageDescriptions.map((description) => description.name),
      ["GraphQL", "Makefile", "SVG", "Patch", "Text"],
    );
    for (const alias of [
      "graphql",
      "gql",
      "makefile",
      "make",
      "svg",
      "patch",
      "text",
      "plaintext",
      "txt",
    ]) {
      assert.ok(fenceLanguage(alias), `missing parser for ${alias}`);
    }
  });
} finally {
  await server.close();
}
