import assert from "node:assert/strict";
import { streamItem } from "./assistant-design.mjs";
import { assistantUI } from "./assistant-ui.mjs";

export async function checkSearchSettings(page, origin, token) {
  const settings = `${origin}/api/v1/me/assistant-settings`;
  const headers = { Authorization: `Bearer ${token}` };
  const endpoint = "https://search-catalog.example.invalid/v1";
  const old = { api: "openai-responses", baseUrl: endpoint, model: "chat", webSearch: true, webSearchModel: "legacy-alias" };
  assert((await page.request.put(settings, { headers, data: { model: old, key: "old-key" } })).ok());
  const saved = async () => (await (await page.request.get(settings, { headers })).json()).model;
  const probes = [], reads = [], searches = [];
  const slow = Promise.withResolvers();
  const started = Promise.withResolvers();
  let denied = true;
  await page.route("https://search-catalog.example.invalid/**", async (route) => {
    const req = route.request();
    const auth = req.headers().authorization;
    const url = new URL(req.url());
    if (req.method() === "GET") {
      reads.push([url.pathname, auth]);
      if (auth === "Bearer retry-key" && denied) return route.fulfill({ status: 401 });
      const data = auth === "Bearer old-key" ? [{ id: "old-listed", supports_web_search: true }]
        : url.pathname.startsWith("/second/") ? []
        : [{ id: "announced", supported_tools: ["web_search"] }, { id: "chat", supports_web_search: false },
           { id: "unconfirmed" }, { id: "private-alias" }, { id: "slow" }];
      return route.fulfill({ json: { data } });
    }
    const body = req.postDataJSON();
    if (body.stream) {
      assert.equal(body.model, "chat");
      const answered = body.input.some(item => item.type === "function_call_output");
      const item = answered
        ? { type: "message", id: "msg", role: "assistant", content: [{ type: "output_text", text: "已使用设置的搜索模型。", annotations: [] }] }
        : { type: "function_call", id: "fc_search", call_id: "call_search", name: "web_search", arguments: JSON.stringify({ query: "验收搜索" }) };
      return route.fulfill({ contentType: "text/event-stream", body: streamItem(item) });
    }
    if (!body.tool_choice) {
      searches.push([body.model, auth, body.input]);
      return route.fulfill({ json: { output_text: "测试结果" } });
    }
    probes.push([body.model, auth, body.tool_choice]);
    if (body.model === "slow") { started.resolve(); await slow.promise; }
    return route.fulfill({ json: { output: body.model === "unconfirmed" ? [] : [{ type: "web_search_call", status: "completed" }] } });
  });
  const ui = assistantUI(page);
  const picker = page.getByRole("combobox", { name: /搜索模型/ });
  const option = (name) => page.getByRole("option", { name });
  const key = page.getByLabel("API Key");
  const dialog = page.getByRole("dialog", { name: "模型设置" });
  const save = page.getByRole("button", { name: "保存模型设置" });
  try {
    await page.reload();
    await ui.settings();
    assert.equal(await page.getByText("在本机记住密钥", { exact: true }).count(), 0);
    await picker.click();
    await option(/old-listed/).waitFor();
    await picker.press("Escape");
    await dialog.getByTitle("legacy-alias", { exact: true }).waitFor();
    await ui.save();
    assert.equal((await saved()).webSearchModel, "legacy-alias");

    await ui.settings();
    await key.fill("retry-key");
    await picker.click();
    await page.getByRole("alert").filter({ hasText: /API Key/ }).waitFor();
    assert.equal(await option(/old-listed/).count(), 0);
    await option(/使用当前聊天模型/).click();
    await picker.click();
    await picker.press("Escape");
    await page.getByRole("alert").filter({ hasText: /API Key/ }).waitFor();
    denied = false;
    await page.getByRole("button", { name: /重试/ }).click();
    await picker.click();
    await option(/announced/).waitFor();
    assert.equal(await option(/^chat$/).count(), 0);
    assert.equal(probes.length, 0);
    await option(/announced/).click();
    await picker.click();
    await option(/unconfirmed/).click();
    await page.getByRole("alert").filter({ hasText: /未确认/ }).waitFor();
    await dialog.getByTitle("announced", { exact: true }).waitFor();
    await picker.click();
    await option(/private-alias/).click();
    await ui.save();
    assert.equal((await saved()).webSearchModel, "private-alias");
    assert.deepEqual(probes, [["unconfirmed", "Bearer retry-key", "required"], ["private-alias", "Bearer retry-key", "required"]]);

    const grant = page.getByRole("button", { name: "授权只读", exact: true });
    if (await grant.isVisible()) await grant.click();
    await page.getByRole("textbox", { name: "助手消息" }).fill("请搜索网络");
    await page.getByRole("button", { name: "发送", exact: true }).click();
    await page.getByText("已使用设置的搜索模型。", { exact: true }).waitFor();
    assert.deepEqual(searches, [["private-alias", "Bearer retry-key", "验收搜索"]]);

    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 390, height: 780 });
    await ui.settings();
    await dialog.getByTitle("private-alias", { exact: true }).waitFor();
    await picker.click();
    await option(/slow/).waitFor();
    await page.locator('html[data-color-scheme="dark"]').waitFor();
    const bounds = await option(/slow/).boundingBox();
    assert(bounds.x >= 0 && bounds.x + bounds.width <= 390);
    await page.evaluate(() => window.dispatchEvent(new Event("wenote-choice-back", { cancelable: true })));
    await option(/slow/).waitFor({ state: "hidden" });
    assert(await dialog.isVisible());
    await picker.click();
    await option(/slow/).click();
    await started.promise;
    assert(await save.isDisabled());
    await page.getByLabel("服务地址", { exact: true }).fill("https://search-catalog.example.invalid/second");
    assert.equal(await key.inputValue(), "");
    slow.resolve();
    await picker.click();
    await dialog.getByText(/没有可选的搜索模型/).waitFor();
    assert.equal(await option(/private-alias|slow/).count(), 0);
    await option(/使用当前聊天模型/).click();
    await ui.save();
    assert.equal((await saved()).webSearchModel, undefined);
    assert(reads.some(([path, auth]) => path === "/second/models" && !auth));

    await ui.settings();
    const enable = page.getByRole("checkbox", { name: /启用网络搜索/ });
    await enable.uncheck();
    await ui.protocol("OpenAI Chat Completions");
    await enable.check();
    await ui.save();
    assert.equal((await saved()).api, "openai-responses");
  } finally {
    slow.resolve();
    await page.unroute("https://search-catalog.example.invalid/**");
  }
}
