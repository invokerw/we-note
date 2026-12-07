import assert from "node:assert/strict";
import test from "node:test";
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
  const module = await server.ssrLoadModule("/src/markdown/codeHighlight.ts");
  const commonLanguageDescriptions = module.commonLanguageDescriptions ?? [];
  const { fenceLanguage } = module;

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
