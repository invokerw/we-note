import test from "node:test";
import assert from "node:assert/strict";
import {
  baseModels,
  fetchCatalog,
  withEfforts,
  reasoningPayload,
} from "../src/assistant/catalog.ts";

test("merge capabilities by exact slug, retaining base-only IDs and gateway-specific efforts", () => {
  const base = baseModels({
    data: [
      { id: "a", display_name: "Alpha" },
      { id: "b" },
      { id: "a" },
      { id: "  " },
    ],
  });
  const options = withEfforts(base, {
    models: [
      {
        slug: "a",
        default_reasoning_level: "low",
        supported_reasoning_levels: [
          { effort: "low" },
          { effort: "ultra" },
          { effort: "ultra" },
        ],
      },
      { slug: "other" },
    ],
  });
  assert.deepEqual(options, [
    { id: "a", label: "Alpha", levels: ["low", "ultra"], defaultLevel: "low" },
    { id: "b", label: "b", levels: [] },
  ]);
  assert.deepEqual(withEfforts(base, { data: [] }), base);
});
test("send explicit gateway effort unchanged and omit default on both protocols", () => {
  assert.deepEqual(
    reasoningPayload(
      { reasoning: { summary: "auto" } },
      "openai-responses",
      "ultra",
    ),
    { reasoning: { summary: "auto", effort: "ultra" } },
  );
  assert.deepEqual(reasoningPayload({}, "openai-completions", "max"), {
    reasoning_effort: "max",
  });
  assert.deepEqual(reasoningPayload({}, "openai-responses", ""), {});
});

test("keep explicit web_search support distinct from missing or generic tool metadata", () => {
  const models = baseModels({ data: [
    { id: "custom-alias", supported_tools: [{ type: "web_search" }] },
    { id: "plain", supported_tools: ["function"] },
    { id: "flag", capabilities: { web_search: true } },
    { id: "gpt-search", supports_web_search: false },
    { id: "unknown", supported_parameters: ["tools"] },
    { id: "bare" },
    { id: "bare" },
  ] });
  assert.deepEqual(models.map(({ id, webSearch }) => [id, webSearch]), [
    ["custom-alias", true], ["plain", false], ["flag", true], ["gpt-search", false],
    ["unknown", undefined], ["bare", undefined],
  ]);
});

test("malformed catalog replies show a format error without exposing the provider response", async (t) => {
  t.mock.method(globalThis, "fetch", () => new Response("private provider reply"));
  await assert.rejects(fetchCatalog("https://example.invalid/v1", "", new AbortController().signal), /模型列表格式无效/);
});
