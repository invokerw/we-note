import test from "node:test";
import assert from "node:assert/strict";
import {
  createWebSearchService,
  createWebSearchTools,
  extractWebSources,
  parseResponsesResult,
  responseEndpoint,
  verifySearchModel,
  WebSearchError,
  webSearchToolNames,
} from "../src/assistant/webSearch.ts";

// Adapter for existing HTTP response fixtures; production injects the platform transport.
async function fixtureReader(url, signal, accept) {
  const response = await fetch(url, { signal, credentials: "omit", headers: { Accept: accept } });
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  return { contentType: response.headers.get("content-type"), body: Buffer.from(await response.arrayBuffer()).toString("base64"), truncated: false };
}

const config = {
  api: "openai-responses",
  baseUrl: "https://example.com/v1",
  model: "chat-model",
  webSearch: true,
  webSearchModel: "search-model",
};

test("build the Responses endpoint from the configured base URL", () => {
  assert.equal(responseEndpoint("https://example.com/v1"), "https://example.com/v1/responses");
  assert.equal(responseEndpoint("https://example.com/v1/responses"), "https://example.com/v1/responses");
});

test("parse Responses text and URL citation annotations", () => {
  assert.deepEqual(
    parseResponsesResult({
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: "OpenAI 提供 Responses API。",
              annotations: [
                {
                  type: "url_citation",
                  title: "Responses API",
                  url: "https://platform.openai.com/docs/overview",
                },
              ],
            },
          ],
        },
      ],
    }),
    {
      text: "OpenAI 提供 Responses API。",
      sources: [
        {
          title: "Responses API",
          url: "https://platform.openai.com/docs/overview",
        },
      ],
    },
  );
});

test("extract fallback web sources from response text", () => {
  assert.deepEqual(
    extractWebSources(
      "OpenAI 文档\nhttps://platform.openai.com/docs/overview\n\n搜索首页\nhttps://openai.com/",
    ),
    [
      {
        title: "OpenAI 文档",
        url: "https://platform.openai.com/docs/overview",
      },
      {
        title: "搜索首页",
        url: "https://openai.com/",
      },
    ],
  );
});

test("disable internal web tools unless the search switch is enabled", () => {
  assert.equal(
    createWebSearchService({ ...config, webSearch: false }, "secret"),
    undefined,
  );
  assert.deepEqual(webSearchToolNames, [
    "web_search",
    "get_search_content",
    "fetch_content",
    "source_check",
  ]);
});

test("call OpenAI Responses web_search with the current model credential", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push(new Request(url, init));
    return new Response(
      JSON.stringify({
        output_text: "搜索结果摘要",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: "搜索结果摘要",
                annotations: [
                  {
                    type: "url_citation",
                    title: "来源",
                    url: "https://example.com/source",
                  },
                ],
              },
            ],
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  try {
    const service = createWebSearchService(config, "secret", fixtureReader);
    const result = await service.search({ query: "测试搜索" });
    assert.equal(requests[0].url, "https://example.com/v1/responses");
    assert.equal(requests[0].headers.get("Authorization"), "Bearer secret");
    assert.deepEqual(await requests[0].json(), {
      model: "search-model",
      input: "测试搜索",
      tools: [{ type: "web_search" }],
    });
    assert.equal(result.text, "搜索结果摘要");
    assert.deepEqual(result.sources, [
      { title: "来源", url: "https://example.com/source" },
    ]);
    assert.match(result.searchId, /^[0-9a-f-]{36}$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("cache search content and expose internal AgentTools", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ output_text: "缓存结果", output: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  try {
    const service = createWebSearchService(config, "secret", fixtureReader);
    const statuses = [];
    const lines = [];
    const tools = createWebSearchTools(
      service,
      new AbortController().signal,
      (value) => statuses.push(value),
      (line) => lines.push(line),
    );
    assert.deepEqual(tools.map((tool) => tool.name), [
      "web_search",
      "get_search_content",
      "fetch_content",
      "source_check",
    ]);
    const search = await tools[0].execute("call-1", { query: "缓存测试" });
    const payload = JSON.parse(search.content[0].text);
    assert.equal(payload.text, "缓存结果");
    const cached = await tools[1].execute("call-2", {
      search_id: payload.searchId,
    });
    assert.equal(JSON.parse(cached.content[0].text).text, "缓存结果");
    assert.deepEqual(statuses.slice(0, 2), ["正在搜索网络…", "正在读取搜索结果…"]);
    assert.deepEqual(lines[0].sources, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("read text web content and block private addresses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      "<html><head><title>标题</title></head><body><script>ignore()</script><main>正文内容</main></body></html>",
      {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      },
    );
  try {
    const service = createWebSearchService(config, "secret", fixtureReader);
    const content = await service.fetchContent({ url: "https://example.com/article" });
    assert.equal(content.text, "正文内容");
    assert.equal(content.sources[0].title, "标题");
    await assert.rejects(
      service.fetchContent({ url: "http://127.0.0.1/private" }),
      /安全原因/,
    );
    await assert.rejects(
      service.fetchContent({ url: "http://[::1]/private" }),
      /安全原因/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("return stable provider error codes without exposing response bodies", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: { message: "secret provider detail" } }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  try {
    const service = createWebSearchService(config, "secret", fixtureReader);
    await assert.rejects(
      service.search({ query: "权限测试" }),
      (error) =>
        error instanceof WebSearchError &&
        error.code === "SEARCH_AUTH_FAILED" &&
        error.message === "网络搜索请求失败（HTTP 401）" &&
        !error.message.includes("secret provider detail"),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("validate search arguments at the service boundary", async () => {
  const service = createWebSearchService(config, "secret", fixtureReader);
  await assert.rejects(
    service.search({ query: "", domains: ["bad domain"] }),
    (error) =>
      error instanceof WebSearchError && error.code === "SEARCH_INVALID_ARGUMENT",
  );
});

test("fall back to provider sources when direct source reading is blocked", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if ((url instanceof Request ? url.url : String(url)).endsWith("/responses"))
      return new Response(
        JSON.stringify({
          output_text: "交叉核验摘要",
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: "交叉核验摘要",
                  annotations: [
                    {
                      type: "url_citation",
                      title: "搜索来源",
                      url: "https://example.com/search-source",
                    },
                  ],
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    throw new TypeError("CORS blocked");
  };
  try {
    const service = createWebSearchService(config, "secret", fixtureReader);
    const result = await service.checkSource({
      url: "https://example.com/source",
      claim: "需要核验的判断",
    });
    assert.equal(result.text, "交叉核验摘要");
    assert.deepEqual(result.sources, [
      { title: "搜索来源", url: "https://example.com/search-source" },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetch the requested page verbatim and negotiate GitHub API media types", async () => {
  for (const [url, accept] of [
    ["https://github.com/org/project", "*/*"],
    ["https://github.com/topics/markdown", "*/*"],
    ["https://github.com/org/project/releases?page=2", "*/*"],
    ["https://raw.githubusercontent.com/org/project/main/README.md", "*/*"],
    ["https://api.github.com/repos/org/project/readme?ref=dev", "application/vnd.github.raw+json"],
    ["https://api.github.com/repos/org/project/releases/latest", "application/vnd.github+json"],
  ]) {
    const service = createWebSearchService(config, "model-only", async (address, signal, header) => {
      assert.equal(address, url);
      assert.equal(header, accept);
      return { contentType: "text/plain", body: btoa("content"), truncated: false };
    });
    assert.equal((await service.fetchContent({url})).sources[0].url, url);
  }
});

test("preserve ordinary URLs and reject binary responses", async (t) => {
  const url = "https://example.com/org/project/releases";
  t.mock.method(globalThis, "fetch", async (target) => {
    assert.equal(String(target), url);
    return new Response(new Uint8Array([1, 2]), { headers: { "Content-Type": "image/png" } });
  });
  await assert.rejects(createWebSearchService(config, "secret", fixtureReader).fetchContent({ url }), /内容类型暂不支持/);
});

test("read an arbitrary cross-origin article via the platform reader", async () => {
  const url = "https://fdocuments.example/articles/story";
  const bytes = Buffer.from('<title>News &amp; views</title><nav>menu</nav><article><p>First paragraph.</p><p>Second &amp; last.</p></article><footer>unrelated</footer>');
  const reader = async (address, signal) => {
    assert.equal(address, url);
    assert.ok(signal instanceof AbortSignal);
    return { contentType: "text/html; charset=utf-8", body: bytes.toString("base64"), truncated: false };
  };
  const service = createWebSearchService(config, "model-only", reader);
  const result = await service.fetchContent({url});
  assert.equal(result.sources[0].title, "News & views");
  assert.equal(result.text.trim(), "First paragraph.\nSecond & last.");
});

test("decode declared encodings, structured text and empty JavaScript shells", async () => {
  const serviceFor = (contentType, bytes, truncated = false) => createWebSearchService(config, "", async () => ({contentType, body: bytes.toString("base64"), truncated}));
  const input = { url: "https://content.example/feed" };
  const html = Buffer.from('<meta charset="windows-1252"><main>caf\xe9</main>', 'latin1');
  assert.equal((await serviceFor('text/html', html).fetchContent(input)).text, 'café');
  for (const type of ['application/atom+xml', 'application/json', 'text/markdown']) {
    const result = await serviceFor(type, Buffer.from('正文'), true).fetchContent(input);
    assert.equal(result.text, '正文'); assert.equal(result.truncated, true);
  }
  await assert.rejects(serviceFor('text/html', Buffer.from('<div></div><script>render()</script>')).fetchContent(input), /没有可读取的正文/);
});

test("verify an unadvertised model only when its Responses output confirms a successful web search", async (t) => {
  let output = [{ type: "message", content: [{ type: "output_text", text: "OK" }] }];
  const request = t.mock.method(globalThis, "fetch", async (url, init) => {
    const req = new Request(url, init);
    assert.equal(req.url, "https://example.com/v1/responses");
    assert.equal(req.headers.get("Authorization"), "Bearer draft-key");
    assert.equal(req.headers.get("Accept"), "application/json");
    const body = await req.json();
    assert.equal(body.model, "private-alias");
    assert.deepEqual(body.tools, [{ type: "web_search" }]);
    assert.equal(body.tool_choice, "required");
    return Response.json({ output });
  });
  const verify = () => verifySearchModel(config.baseUrl, "draft-key", "private-alias", new AbortController().signal);
  await assert.rejects(verify, /未确认/);
  output = [{ type: "web_search_call", status: "failed" }];
  await assert.rejects(verify, /未确认/);
  output = [{ type: "web_search_call", status: "completed" }];
  await verify();
  assert.equal(request.mock.callCount(), 3);
});

test("native model verification and subsequent searches reach the same Responses gateway over IPC", async (t) => {
  const requests = [];
  const core = {
    Channel: class {},
    async invoke(command, { url, key, body, channel, jsonResponse }) {
      assert.equal(command, "model_stream");
      assert.equal(url, "https://example.com/v1/responses");
      assert.equal(key, "native-key");
      assert.equal(jsonResponse, true);
      requests.push(JSON.parse(body));
      channel.onmessage({ type: "headers", status: 200, content: "application/json" });
      const result = { output: [{ type: "web_search_call", status: "completed" }], output_text: "找到结果" };
      channel.onmessage({ type: "data", bytes: [...new TextEncoder().encode(JSON.stringify(result))] });
      channel.onmessage({ type: "end" });
    },
  };
  const previous = globalThis.window;
  globalThis.window = { __TAURI__: { core } };
  t.after(() => { if (previous) globalThis.window = previous; else delete globalThis.window; });
  t.mock.method(globalThis, "fetch", () => { throw Error("此网关只允许原生直连"); });
  await verifySearchModel(config.baseUrl, "native-key", config.webSearchModel, new AbortController().signal);
  const service = createWebSearchService(config, "native-key", fixtureReader);
  assert.equal((await service.search({ query: "实际搜索" })).text, "找到结果");
  assert.deepEqual(requests.map(body => [body.model, body.tool_choice]), [["search-model", "required"], ["search-model", undefined]]);
});
