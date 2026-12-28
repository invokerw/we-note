import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = process.env.WENOTE_TEST_ORIGIN;
assert.ok(origin, "WENOTE_TEST_ORIGIN is required");
const account = {
  email: `${randomUUID()}@example.invalid`,
  password: randomUUID(),
};
async function post(path, body, bearer) {
  const response = await fetch(origin + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(bearer && { Authorization: `Bearer ${bearer}` }),
    },
    body: JSON.stringify(body),
  });
  assert.ok(
    response.ok,
    `${path} ${response.status} ${await response.clone().text()}`,
  );
  return response.json();
}
await post("/api/v1/auth/register", account);
const { access_token: session } = await post("/api/v1/auth/login", account);
const home = await post("/api/v1/vaults", { name: "private" }, session);
const job = await post("/api/v1/vaults", { name: "Job" }, session);
await post(
  `/api/v1/vaults/${job.id}/files`,
  {
    path: "Betta/机器人profile.mind.json",
    content: Buffer.from(
      '{"nodeData":{"id":"r","topic":"一"},"theme":{"name":"custom"}}',
    ).toString("base64"),
  },
  session,
);
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.CHROME_PATH,
});
try {
  const context = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await context.addInitScript(
    (t) => sessionStorage.setItem("wenote-session", t),
    session,
  );
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  await page.goto(`${origin}/?vault=${home.id}`);
  const settings = async () => {
    await page
      .getByRole("button", { name: "打开个人设置", exact: true })
      .click();
    await page.getByRole("button", { name: "MCP 连接", exact: true }).click();
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("展开笔记助手").click();
  await button("授权编辑").click();
  await button("授权编辑").waitFor({ state: "hidden" });
  await button("收起笔记助手").click();
  await settings();
  const accounts = page.getByRole("region", { name: "账号连接", exact: true });
  const local = page.getByRole("region", { name: "本机授权", exact: true });
  const assistant = local.getByRole("group", { name: "笔记助手" });
  await button("新建连接").waitFor();
  if (process.env.WENOTE_UI_PREVIEW_DIR)
    await page.screenshot({ path: `${process.env.WENOTE_UI_PREVIEW_DIR}/mcp-assistant.png` });
  await accounts.getByText("尚未创建账号连接").waitFor();
  assert.match(await assistant.innerText(), /当前笔记库.*可编辑.*仅此客户端/s);
  assert.equal(await button("撤销授权").count(), 0);
  await button("查看同步冲突").click();
  await local.getByText("当前笔记库暂无同步冲突").waitFor();
  await button("收起同步冲突").click();
  const title = await page.getByRole("heading", { name: "MCP 连接" }).boundingBox();
  const add = await button("新建连接").boundingBox();
  assert.ok(add.x > title.x + title.width && Math.abs(add.y - title.y) < 10);
  assert.equal(await page.locator('.mcp-settings .ant-btn-primary').count(), 1);
  await button("账号连接说明").click();
  await accounts.getByText(/关闭桌面窗口后/).waitFor();
  await button("账号连接说明").click();
  await button("新建连接").click();
  const create = page.getByRole("dialog", { name: "新建连接", exact: true });
  assert.ok(await create.getByRole("button", { name: "生成连接配置" }).isDisabled());
  await create.getByLabel("允许创建笔记库").check();
  assert.ok(await create.getByRole("button", { name: "生成连接配置" }).isEnabled());
  await page.keyboard.press("Escape");
  await create.waitFor({ state: "hidden" });
  await accounts.getByText("尚未创建账号连接").waitFor();
  assert.equal(
    await button("授权当前笔记库").count(),
    0,
    "one online MCP setup",
  );
  await button("新建连接").click();
  assert.equal(await create.getByLabel("允许创建笔记库").isChecked(), false);
  assert.ok(await create.getByLabel("允许编辑 Job").isDisabled());
  await page.getByRole("checkbox", { name: "授权 Job", exact: true }).check();
  // The server can issue a valid token even if refreshing the list then fails.
  const endpoint = "**/api/v1/me/mcp-connections";
  const failRefresh = (route) => route.request().method() === "GET"
    ? route.fulfill({status: 503, json: {error: {message: "暂时无法刷新连接"}}})
    : route.continue();
  await page.route(endpoint, failRefresh);
  const failedRefresh = page.waitForResponse(r => r.url().endsWith("/me/mcp-connections") && r.status() === 503);
  await page.getByRole("button", { name: "生成连接配置", exact: true }).click();
  await failedRefresh;
  await page.unroute(endpoint, failRefresh);
  const configDialog = page.getByRole("dialog", {name: /含令牌/});
  await configDialog.getByRole("button", {name: "完成"}).click({trial:true});
  await page.mouse.click(10, 10);
  assert.ok(await configDialog.isVisible(), "an outside click must not lose the one-time token");
  await page
    .getByRole("button", { name: "复制 Codex 配置", exact: true })
    .click();
  const config = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(config.includes(`${origin}/mcp`));
  const [, token] = config.match(/Bearer (mcp_[a-zA-Z0-9_-]+)/);
  assert.equal(config.match(/\[mcp_servers\./g).length, 1);
  await button("完成").click();
  await page.getByText(/含令牌，仅本次显示/).waitFor({ state: "hidden" });
  await button("重试").click();
  const row = accounts.getByRole("group", { name: "Codex" });
  await row.getByText("只读", { exact: true }).waitFor();
  assert.equal(await row.getByText("允许建库").count(), 0);
  assert.equal(await button("撤销连接").count(), 0);
  const discover = () =>
    page.evaluate(async (t) => {
      const reply = await window.weNoteMCP.request(
        { jsonrpc: "2.0", id: 1, method: "tools/list" },
        t,
      );
      return reply.result.tools.map((tool) => tool.name);
    }, token);
  assert.ok((await discover()).includes("search_notes"));
  assert.ok(!(await discover()).includes("create_vault"));
  await button("编辑权限").click();
  assert.equal(
    await page.getByLabel("授权 Job", { exact: true }).isChecked(),
    true,
  );
  await page.getByLabel("允许编辑 Job", { exact: true }).check();
  await page.getByLabel("允许创建笔记库", { exact: true }).check();
  const editor = page.getByRole("dialog", { name: "编辑权限" });
  const pending = Promise.withResolvers();
  await page.route(endpoint, async route => {
    await pending.promise;
    await route.fulfill({ status: 500, json: { error: { message: "权限保存失败" } } });
  }, { times: 1 });
  const saving = page.waitForRequest(endpoint);
  await button("保存权限").click();
  await saving;
  await page.keyboard.press("Escape");
  assert.ok(await editor.isVisible(), "keep settings open while saving");
  pending.resolve();
  await editor.getByRole("alert").waitFor();
  assert.ok(await editor.getByLabel("允许编辑 Job").isChecked());
  // A collapsed spinner can still prefix the accessible name until transitionend.
  await editor.getByRole("button").filter({ hasText: /^保存权限$/ }).click();
  await page.getByText("连接权限已更新", { exact: true }).waitFor();
  await row.getByText("允许建库").waitFor();
  await row.getByText("可编辑", { exact: true }).waitFor();
  const more = assistant.getByRole("button", { name: /更多操作/ });
  await more.click();
  const revokeAssistant = page.getByRole("menuitem", { name: "撤销授权" });
  await revokeAssistant.click();
  const confirmAssistant = page.getByRole("dialog", { name: /撤销.*笔记助手/ });
  await confirmAssistant.getByRole("button", { name: "取消" }).click();
  await more.click();
  await revokeAssistant.click();
  await confirmAssistant.getByRole("button", { name: "撤销授权" }).click();
  await local.waitFor({ state: "hidden" });
  await row.getByText("可编辑").waitFor();
  assert.equal((await discover()).length, 16);
  async function call(name, args) {
    const { result } = await post(
      "/mcp",
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      },
      token,
    );
    assert.ok(!result.isError, JSON.stringify(result.structuredContent));
    return result.structuredContent;
  }
  assert.deepEqual(
    (await call("list_vaults", {})).vaults.map((v) => v.vault_id),
    [job.id],
  );
  const note = await call("create_note", {
    vault_id: job.id,
    path: "Betta/周报.md",
    kind: "markdown",
    text: "初稿",
    operation_id: "draft",
  });
  await call("edit_note", {
    vault_id: job.id,
    file_id: note.file_id,
    base_version_id: note.version_id,
    base_path: note.path,
    operation_id: "edit",
    edit: { mode: "append", text: "完成" },
  });
  const { vault_id: target } = await call("create_vault", {
    name: "Betta",
    operation_id: "make",
  });
  assert.ok(page.url().includes(home.id));
  await page.close();
  const result = await call("transfer_entries", {
    source_vault_id: job.id,
    target_vault_id: target,
    paths: ["Betta"],
    mode: "contents",
    operation_id: "move",
  });
  assert.equal(result.source_trashed, true);
  assert.equal(
    (await call("get_operation", { operation_id: "move" })).target_synced,
    true,
  );
  assert.ok(
    (await call("list_entries", { vault_id: target })).entries.some(
      (e) => e.path === "机器人profile.mind.json",
    ),
  );
  const moved = (
    await call("search_notes", { vault_id: target, query: "周报" })
  ).items[0];
  assert.equal(
    (await call("read_note", { vault_id: target, file_id: moved.file_id }))
      .text,
    "初稿完成",
  );
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWsUAAAAASUVORK5CYII=";
  const imported = await call("import_mindmap", {
    vault_id: target,
    path: "图片.mind.json",
    document: {
      nodeData: {
        id: "r",
        topic: "图片",
        image: { url: "images/test.png", width: 32, height: 32 },
      },
    },
    bundle: {
      entries: [{ kind: "asset", path: "images/test.png", data: png }],
    },
    operation_id: "picture",
  });
  const check = await context.newPage();
  await check.goto(
    `${origin}/?vault=${target}&note=${imported.files[0].file_id}`,
  );
  await check.waitForFunction(() =>
    Array.from(document.querySelectorAll(".mind-host img")).some(
      (img) => img.src.startsWith("blob:") && img.naturalWidth === 1,
    ),
  );
  await check.close();
  const narrow = await context.newPage();
  narrow.setDefaultTimeout(6500);
  await narrow.emulateMedia({ colorScheme: "dark" });
  await narrow.setViewportSize({ width: 390, height: 844 });
  await narrow.goto(`${origin}/?vault=${target}`);
  await narrow
    .getByRole("button", { name: "打开个人设置", exact: true })
    .click();
  await narrow.getByRole("button", { name: "MCP 连接", exact: true }).click();
  const smallRow = narrow.getByRole("group", { name: "Codex" });
  await smallRow.getByText("Betta", {exact:true}).waitFor();
  assert.equal(await smallRow.getByText("可编辑", {exact:true}).count(), 2);
  assert.equal(await narrow.getByRole("region", {name:"本机授权"}).count(), 0);
  await narrow.setViewportSize({width:320,height:640});
  const longName = "assistant-".repeat(8);
  await narrow.getByRole("button", {name: "新建连接"}).click();
  const creator = narrow.getByRole("dialog", {name: "新建连接"});
  await creator.getByLabel("连接名称").fill(longName);
  await creator.getByLabel("允许创建笔记库").check();
  await creator.getByRole("button", {name: "生成连接配置"}).click();
  await narrow.getByRole("button", {name: "完成", exact:true}).click();
  const createOnly = narrow.getByRole("group", {name: longName, exact:true});
  await createOnly.getByText("允许建库").waitFor();
  assert.doesNotMatch(await createOnly.innerText(), /可编辑|只读/);
  const menu = smallRow.getByRole("button", { name: /更多操作/ });
  assert.ok(await menu.evaluate(el=>el.offsetWidth >= 48 && el.offsetHeight >= 48));
  assert.ok(await narrow.locator(".settings-detail").evaluate(el=>el.scrollWidth <= el.clientWidth));
  await menu.click();
  const revoke = narrow.getByRole("menuitem", {name: "撤销连接"});
  await revoke.waitFor();
  await narrow.keyboard.press("Escape");
  await revoke.waitFor({state:"hidden"});
  await menu.waitFor();
  for (const [width, colorScheme] of [[390, "light"], [320, "dark"]]) {
    await narrow.setViewportSize({width, height: 660});
    await narrow.emulateMedia({colorScheme});
    await smallRow.getByRole("button", {name: "编辑权限"}).click();
    const edit = narrow.getByRole("dialog", {name: "编辑权限"});
    await edit.getByLabel("连接名称").waitFor();
    await narrow.keyboard.press("Escape");
    await edit.waitFor({state:"hidden"});
    await menu.waitFor();
  }
  await narrow.setViewportSize({ width: 390, height: 844 });
  await smallRow.getByRole("button", { name: "编辑权限", exact: true }).click();
  const aligned = await narrow
    .getByLabel("授权 Job", { exact: true })
    .evaluate((input) => {
      const label = input.closest("label");
      const box = input.parentElement.getBoundingClientRect();
      const caption = label.lastElementChild.getBoundingClientRect();
      return (
        Math.abs((box.top + box.bottom - caption.top - caption.bottom) / 2) < 4
      );
    });
  assert.ok(aligned, "mobile vault checkbox and label share a row");
  await narrow.getByRole("button", { name: "取消", exact: true }).click();
  await menu.click();
  await revoke.click();
  const confirm = narrow.getByRole("dialog", { name: /撤销.*Codex/ });
  await confirm.getByText(/令牌.*失效/).waitFor();
  await narrow.keyboard.press("Escape");
  await confirm.waitFor({state:"hidden"});
  await call("list_vaults", {});
  await menu.click();
  await revoke.click();
  await confirm.getByRole("button", { name: "撤销连接", exact: true }).click();
  await narrow.getByText("连接已撤销", { exact: true }).waitFor();
  await createOnly.getByText("允许建库").waitFor();
  const revoked = await fetch(origin + "/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: "{}",
  });
  assert.equal(revoked.status, 401);
  console.log(
    "Wide and narrow settings, copied configuration, window-independent transfer and revocation passed.",
  );
} finally {
  await browser.close();
}
