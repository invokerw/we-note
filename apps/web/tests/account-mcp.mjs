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
  await settings();
  const button = (name) => page.getByRole("button", { name, exact: true });
  assert.equal(
    await button("授权当前笔记库").count(),
    0,
    "one online MCP setup",
  );
  await button("新建连接").click();
  await page.getByRole("checkbox", { name: "授权 Job", exact: true }).check();
  await page.getByRole("button", { name: "生成连接配置", exact: true }).click();
  await page
    .getByRole("button", { name: "复制 Codex 配置", exact: true })
    .click();
  const config = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(config.includes(`${origin}/mcp`));
  const [, token] = config.match(/Bearer (mcp_[a-zA-Z0-9_-]+)/);
  assert.equal(config.match(/\[mcp_servers\./g).length, 1);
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
  await button("保存权限").click();
  await page.getByText("连接权限已更新", { exact: true }).waitFor();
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
  await narrow.setViewportSize({ width: 390, height: 844 });
  await narrow.goto(`${origin}/?vault=${target}`);
  await narrow
    .getByRole("button", { name: "打开个人设置", exact: true })
    .click();
  await narrow.getByRole("button", { name: "MCP 连接", exact: true }).click();
  await narrow.getByRole("button", { name: "编辑权限", exact: true }).click();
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
  await narrow.getByRole("button", { name: "撤销连接", exact: true }).click();
  await narrow.getByText("连接已撤销", { exact: true }).waitFor();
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
