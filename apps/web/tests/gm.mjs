import { choose as chooseOption } from "./choices.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
const root = resolve(import.meta.dirname, "../../.."),
  temp = await mkdtemp(join(tmpdir(), "wenote-gm-test-"));
const previewDir = process.env.WENOTE_GM_PREVIEW_DIR;
const children = [],
  messages = [];
// This test mailbox accepts only local connections and keeps messages in memory.
const mailbox = createServer((socket) => {
  socket.setEncoding("utf8");
  socket.write("220 localhost test mailbox\r\n");
  let pending = "",
    body = null;
  socket.on("data", (chunk) => {
    pending += chunk;
    for (let i; (i = pending.indexOf("\r\n")) !== -1;) {
      const line = pending.slice(0, i);
      pending = pending.slice(i + 2);
      if (body !== null) {
        if (line !== ".") {
          body.push(line);
          continue;
        }
        messages.push(body.join("\n"));
        body = null;
        socket.write("250 accepted\r\n");
        continue;
      }
      if (line === "DATA") {
        body = [];
        socket.write("354 send content\r\n");
      } else if (line === "QUIT") {
        socket.end("221 bye\r\n");
      } else {
        socket.write("250 localhost\r\n");
      }
    }
  });
});
async function listen(s) {
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  return s.address().port;
}
async function start(args = []) {
  const probe = createServer(),
    port = await listen(probe);
  await new Promise((r) => probe.close(r));
  const origin = `http://127.0.0.1:${port}`;
  const child = spawn(
    resolve(process.env.WENOTE_API || join(root, "dist/local/wenote-api")),
    [
      "-addr",
      `127.0.0.1:${port}`,
      "-web-dir",
      join(root, "apps/web/dist"),
      "-public-url",
      origin,
      ...args,
    ],
    {
      cwd: temp,
      stdio: "ignore",
      env: { ...process.env, WENOTE_SETUP_TOKEN: "" },
    },
  );
  children.push(child);
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw Error(`test server exited with code ${child.exitCode}`);
    if (
      await fetch(origin + "/healthz", {signal: AbortSignal.timeout(1000)})
        .then((r) => r.ok)
        .catch(() => false)
    )
      return origin;
    await delay(50);
  }
  throw Error(`test server at ${origin} did not become healthy within 30 seconds`);
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const publicOrigin = "https://notes.example.test:8443";
function mailLink(kind, origin) {
  const match = messages
    .at(-1)
    ?.match(new RegExp(`https?://[^\\s]+/#${kind}=[A-Za-z0-9_-]+`));
  assert.ok(match, `missing ${kind} email`);
  const link = new URL(match[0]);
  assert.equal(link.origin, publicOrigin);
  // Open the verified link on the local instance serving this test site.
  return origin + link.pathname + link.hash;
}
async function api(origin, path, token, method = "GET", body) {
  const headers = { "Idempotency-Key": randomUUID() };
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined && !Buffer.isBuffer(body))
    headers["Content-Type"] = "application/json";
  const response = await fetch(origin + "/api/v1/" + path, {
    method,
    headers,
    body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  return response;
}
async function json(...args) {
  const response = await api(...args);
  assert.ok(response.ok, `API status ${response.status} for ${args[1]}`);
  return response.json();
}
let chrome;
try {
  const port = await listen(mailbox),
    origin = await start();
  chrome = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
  });
  const gm = await chrome.newPage(),
    user = await chrome.newPage();
  for (const page of [gm, user]) page.setDefaultTimeout(7000);
  const owner = "admin@example.test",
    email = "member@example.test",
    ownerPassword = randomUUID(),
    first = randomUUID(),
    next = randomUUID(),
    last = randomUUID();
  await gm.goto(origin + "/gm");
  await gm
    .getByLabel("服务器初始化令牌")
    .fill((await readFile(join(temp, "data/setup.token"), "utf8")).trim());
  await gm.getByLabel("邮箱", { exact: true }).fill(owner);
  await gm.getByLabel("密码", { exact: true }).fill(ownerPassword);
  await button(gm, "创建管理员并登录").click();
  await gm.getByRole("heading", { name: "服务端总览", exact: true }).waitFor();
  await gm.setViewportSize({ width: 390, height: 844 });
  await button(gm, "打开管理导航").click();
  await button(gm, "系统设置").click();
  assert.ok(
    await gm.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "mobile settings overflow",
  );
  for (const width of [390, 1280]) {
    await gm.setViewportSize({ width, height: 840 });
    for (const name of ["端口", "个人回收站保留天数"]) {
      const field = gm.getByRole("spinbutton", { name, exact: true });
      await field.focus();
      if (previewDir) {
        await gm.locator(".ant-form-item").filter({ has: field }).screenshot({
          path: join(previewDir, `gm-number-${name}-${width}.png`),
          animations: "disabled",
        });
      }
      const style = await field.evaluate(el => {
        const inner = getComputedStyle(el);
        const outer = getComputedStyle(el.closest(".ant-input-number"));
        return {
          inside: inner.borderTopWidth,
          outside: outer.borderTopWidth,
          background: inner.backgroundColor,
        };
      });
      const fieldAtWidth = `${name} (${width}px)`;
      assert.equal(style.inside, "0px", `${fieldAtWidth} 内层出现第二道边框`);
      assert.equal(style.background, "rgba(0, 0, 0, 0)", `${fieldAtWidth} 内层应透明`);
      assert.ok(parseFloat(style.outside) > 0, `${fieldAtWidth} 缺少外框`);
      const value = Number(await field.inputValue());
      await field.press("ArrowUp");
      assert.equal(Number(await field.inputValue()), value + 1);
      await field.press("ArrowDown");
      assert.equal(Number(await field.inputValue()), value);
    }
  }
  await gm.getByRole("combobox", { name: "注册模式" }).click();
  await gm.getByText("仅邀请注册", { exact: true }).click();
  await gm.getByText("必须验证邮箱", { exact: true }).check();
  await gm.getByLabel("站点公开地址", { exact: true }).fill(publicOrigin);
  await gm.getByLabel("主机", { exact: true }).fill("127.0.0.1");
  await gm.getByLabel("端口").fill(String(port));
  await gm.getByRole("combobox", { name: "安全方式" }).click();
  await gm.getByText("无加密", { exact: true }).click();
  await gm.getByLabel("发件人地址").fill(owner);
  await button(gm, "保存设置").click();
  await gm.getByText("系统设置已保存", { exact: true }).waitFor();
  assert.equal((await json(origin, "config")).public_url, publicOrigin);
  await button(gm, "发送测试邮件").click();
  const testMail = gm.getByRole("dialog", { name: "发送测试邮件" });
  await testMail.getByLabel("收件人邮箱").fill(owner);
  await button(testMail, "发送").click();
  await gm.getByText("测试邮件已发送", { exact: true }).waitFor();
  assert.equal(messages.length, 1);
  await button(gm, "邀请").click();
  await button(gm, "创建邀请").click();
  await gm
    .getByRole("dialog", { name: "创建邀请" })
    .getByLabel("受邀邮箱")
    .fill(email);
  const creation = gm.waitForResponse(r => r.url().endsWith("/admin/invitations") && r.request().method() === "POST");
  await button(gm.getByRole("dialog"), "发送邀请").click();
  assert.equal((await (await creation).json()).invitation.token, undefined);
  await gm.getByRole("cell", { name: email, exact: true }).waitFor();
  const invited = gm.getByRole("row").filter({ hasText: email });
  const original = mailLink("invite", origin);
  const resend = gm.waitForResponse(r => r.url().endsWith("/resend") && r.request().method() === "POST");
  await invited.getByRole("button", { name: "重发", exact: true }).click();
  await gm.getByText("邮件投递状态 sent", { exact: true }).waitFor();
  assert.equal((await (await resend).json()).invitation.token, undefined);
  const renewed = mailLink("invite", origin);
  assert.notEqual(renewed, original);
  const useInvite = (url) =>
    api(
      origin,
      "auth/invitations/" +
        new URL(url).hash.slice("#invite=".length) +
        "/register",
      "",
      "POST",
      { password: first },
    );
  assert.equal((await useInvite(original)).status, 404);
  const other = "withdrawn@example.test";
  await button(gm, "创建邀请").click();
  await gm
    .getByRole("dialog", { name: "创建邀请" })
    .getByLabel("受邀邮箱")
    .fill(other);
  await button(gm.getByRole("dialog"), "发送邀请").click();
  const withdrawn = gm.getByRole("row").filter({ hasText: other });
  await withdrawn.waitFor();
  const revoked = mailLink("invite", origin);
  await withdrawn.getByRole("button", { name: "撤销", exact: true }).click();
  await withdrawn.getByText("已撤销", { exact: true }).waitFor();
  assert.equal((await useInvite(revoked)).status, 404);
  const messagesBeforeAcceptance = messages.length;
  await user.goto(renewed);
  await user.getByLabel("新密码").fill(first);
  await button(user, "接受邀请").click();
  await user.getByText("账户已创建，可以登录。", { exact: true }).waitFor();
  assert.equal(messages.length, messagesBeforeAcceptance);
  const login = (password, host = origin) =>
    api(host, "auth/login", "", "POST", { email, password });
  const signedIn = await login(first);
  assert.equal(signedIn.status, 200);
  const session = await signedIn.json();
  assert.ok(session.access_token);
  const member = session.access_token;
  assert.equal((await api(origin, "admin/overview", member)).status, 403);
  await user.evaluate(
    (s) => sessionStorage.setItem("wenote-session", s),
    member,
  );
  await user.goto(origin + "/gm");
  await user.getByText("此页面需要管理员权限").waitFor();
  await user.goto(origin + "/#change");
  await user.getByLabel("当前密码").fill(first);
  await user.getByLabel("新密码").fill(next);
  await button(user, "修改密码").click();
  await user.getByText(/密码已修改/).waitFor();
  assert.equal((await api(origin, "me", member)).status, 401);
  await button(gm, "刷新").click();
  await button(gm, "用户").click();
  const row = gm.getByRole("row").filter({ hasText: email });
  await button(row, "更多操作").click();
  await gm.getByRole("menuitem", { name: "重置密码" }).click();
  await gm.getByText("邮件投递状态 sent", { exact: true }).waitFor();
  await user.goto(mailLink("reset", origin));
  await user.getByLabel("新密码").fill(last);
  await button(user, "重置密码").click();
  await user.getByText(/密码已重置/).waitFor();
  assert.equal((await login(next)).status, 401);
  let valid = (await (await login(last)).json()).access_token;
  assert.ok(valid);
  const vault = await json(origin, "vaults", valid, "POST", {
      name: "恢复验收",
    }),
    base = `vaults/${vault.id}`,
    content = "WeNote 备份恢复验收";
  const note = await json(origin, base + "/files", valid, "POST", {
    path: "test.md",
    content: Buffer.from(content).toString("base64"),
  });
  function beginImage(name, mediaType, data) {
    return json(origin, base + "/assets/uploads", valid, "POST", {
      file_id: note.file_id,
      name,
      media_type: mediaType,
      content_size: data.length,
      content_hash: "sha256:" + createHash("sha256").update(data).digest("hex"),
    });
  }
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOmSuJkAAAAASUVORK5CYII=",
    "base64",
  );
  // Leave the uploads pending for the inventory. Completed note images follow the note's lifetime.
  const asset = await beginImage("sample.png", "image/png", bytes);
  assert.equal(new URL(asset.canonical_url).origin, publicOrigin);
  await beginImage("pending.gif", "image/gif", Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"));
  await button(gm, "附件与存储").click();
  const assetRow = (name) => gm.getByRole("row").filter({ hasText: name });
  const sample = assetRow("sample.png");
  await sample.getByRole("checkbox").check();
  const search = gm.getByRole("textbox", { name: "搜索附件名称" });
  await search.fill("pending");
  await assetRow("pending.gif").waitFor();
  assert.equal(await sample.count(), 0);
  assert.equal(await button(gm, "批量移入回收站").isDisabled(), true);
  await search.fill("");
  await gm.getByRole("combobox", { name: "附件类型筛选" }).click();
  await gm.getByTitle("image/png", { exact: true }).click();
  assert.equal(await assetRow("pending.gif").count(), 0);
  await button(gm, "重置筛选").click();
  await sample.getByRole("checkbox").check();
  await assetRow("pending.gif").getByRole("checkbox").check();
  await button(gm, "批量移入回收站").click();
  await gm
    .getByRole("dialog")
    .getByText(/2 个附件/)
    .waitFor();
  await button(gm.getByRole("dialog"), "确认移入").click();
  await sample.waitFor({ state: "hidden" });
  assert.equal(await gm.getByText("回收站", { exact: true }).count(), 0);
  await user.evaluate(
    (s) => sessionStorage.setItem("wenote-session", s),
    valid,
  );
  await user.goto(origin + "/");
  await chooseOption(user.getByLabel("笔记库", { exact: true }), "恢复验收");
  await button(user, "回收站").click();
  for (const name of ["sample.png", "pending.gif"]) {
    const item = user.locator(".note-list-pane .entry-row").filter({ hasText: name });
    await item.getByText(/起可自动清理/).waitFor();
    await item.click({button:"right"});
    await user.getByRole("menuitem",{name:"恢复"}).click();
    await item.waitFor({ state: "hidden" });
  }
  await user.getByText("回收站为空。").waitFor();
  for (const name of ["discard-a.md", "discard-b.md"]) {
    const created = await json(origin, base + "/files", valid, "POST", {
      path: name,
      content: Buffer.from("temporary note").toString("base64"),
    });
    await json(origin, base + "/files/" + created.file_id, valid, "DELETE", {
      base_version_id: created.version_id,
    });
  }
  await button(user, "回收站").click();
  const discard = button(user,"discard-a.md");
  await discard.click({button:"right"});
  await user.getByRole("menuitem",{name:"永久删除"}).click();
  await user.locator(".action-dialog").getByRole("button", {name:"取消", exact:true}).click();
  await discard.waitFor();
  await discard.click({button:"right"});
  await user.getByRole("menuitem",{name:"永久删除"}).click();
  await user.locator(".action-dialog").getByRole("button", {name:"永久删除", exact:true}).click();
  await discard.waitFor({ state: "hidden" });
  await button(user, "清空回收站").click();
  await user.locator(".action-dialog").getByRole("button", {name:"清空回收站", exact:true}).click();
  await user.getByText("回收站为空。").waitFor();
  await button(gm, "刷新").click();
  await sample.waitFor();
  for (let index = 0; index < 10; index++) {
    const data = Buffer.alloc(index === 0 ? 10 * 1024 * 1024 : 16, index);
    await beginImage(`page-${index}.png`, "image/png", data);
  }
  await button(gm, "刷新").click();
  await gm.getByText("共 12 个附件", { exact: true }).waitFor();
  const tableRows = gm.locator("tbody tr[data-row-key]");
  await tableRows.first().getByRole("checkbox").check();
  await gm.locator(".ant-pagination-item-2").click();
  await tableRows.first().getByRole("checkbox").check();
  await button(gm, "批量移入回收站").click();
  await gm
    .getByRole("dialog")
    .getByText(/2 个附件/)
    .waitFor();
  await gm
    .getByRole("dialog")
    .getByRole("button", { name: "取消", exact: true })
    .click();
  await gm.getByRole("combobox", { name: "最小文件大小" }).click();
  await gm.getByTitle("至少 10 MiB", { exact: true }).click();
  await assetRow("page-0.png").waitFor();
  assert.equal(await tableRows.count(), 1);
  assert.equal(await button(gm, "批量移入回收站").isDisabled(), true);
  await button(gm, "操作记录").click();
  await gm.getByRole("cell", { name: "smtp_test", exact: true }).waitFor();
  await button(gm, "存储配置").click();
  const locationRow = (name) =>
    gm.getByRole("row").filter({ has: gm.getByText(name, { exact: true }) });
  async function addLocation(name, dir) {
    await button(gm, "添加存储位置").click();
    const dialog = gm.getByRole("dialog", { name: "添加存储位置" });
    await dialog.getByLabel("位置名称").fill(name);
    await dialog.getByLabel("本地目录").fill(dir);
    await button(dialog, "保存位置").click();
    await locationRow(name).getByText("未使用").waitFor();
  }
  async function selectLocation(scope, name, confirm) {
    const select = gm.getByRole("combobox", { name: scope, exact: true });
    await select.click();
    const list = await select.getAttribute("aria-controls");
    await gm
      .locator(".ant-select-dropdown")
      .filter({ has: gm.locator("#" + list) })
      .getByTitle(name, { exact: true })
      .click();
    await button(gm.getByRole("dialog"), confirm).click();
  }
  await addLocation("笔记磁盘", join(temp, "migrated"));
  await addLocation("备份磁盘", join(temp, "archives"));
  await button(locationRow("笔记磁盘"), "编辑").click();
  const editor = gm.getByRole("dialog", { name: "编辑存储位置" });
  await editor.getByLabel("位置名称").fill("工作室 NAS");
  await button(editor, "保存位置").click();
  await locationRow("工作室 NAS").waitFor();
  await selectLocation("在线内容", "工作室 NAS", "取消");
  await locationRow("工作室 NAS").getByText("未使用").waitFor();
  await selectLocation("在线内容", "工作室 NAS", "确认迁移");
  await locationRow("工作室 NAS")
    .getByText("在线内容", { exact: true })
    .waitFor();
  await selectLocation("备份", "工作室 NAS", "确认切换");
  await locationRow("工作室 NAS").getByText("备份", { exact: true }).waitFor();
  assert.ok(await button(locationRow("工作室 NAS"), "移除").isDisabled());
  await selectLocation("备份", "备份磁盘", "确认切换");
  await locationRow("备份磁盘").getByText("备份", { exact: true }).waitFor();
  await button(gm, "备份").click();
  assert.ok(
    (
      await api(
        origin,
        base + "/assets/" + asset.asset_id + "/complete",
        valid,
        "POST",
        bytes,
      )
    ).ok,
  );
  await button(gm, "立即备份").click();
  await button(gm, "校验").click();
  await gm.getByText("备份校验通过").waitFor();
  const laterNote = await json(origin, base + "/files", valid, "POST", {
    path: "after-backup.md",
    content: Buffer.from("later").toString("base64"),
  });
  await button(gm, "恢复备份").click();
  await button(gm.getByRole("dialog"), "取消").click();
  assert.equal(
    (
      await api(
        origin,
        base + "/files/" + laterNote.file_id + "/content",
        valid,
      )
    ).status,
    200,
  );
  await button(gm, "恢复备份").click();
  await button(gm.getByRole("dialog"), "备份当前数据并恢复").click();
  await button(
    gm.getByRole("dialog", { name: "备份已恢复" }),
    "重新登录",
  ).click();
  assert.equal((await api(origin, "me", valid)).status, 401);
  await gm.getByLabel("邮箱", { exact: true }).fill(owner);
  await gm.getByLabel("密码", { exact: true }).fill(ownerPassword);
  await button(gm, "登录").click();
  await button(gm, "备份").click();
  await gm.getByRole("cell", { name: "恢复前自动备份" }).waitFor();
  valid = (await (await login(last)).json()).access_token;
  assert.ok(valid);
  assert.equal(
    (
      await api(
        origin,
        base + "/files/" + laterNote.file_id + "/content",
        valid,
      )
    ).status,
    404,
  );
  assert.equal(
    await (
      await api(origin, base + "/files/" + note.file_id + "/content", valid)
    ).text(),
    content,
  );
  const downloaded = await fetch(origin + "/assets/" + asset.asset_id, {
    headers: { Authorization: "Bearer " + valid },
  });
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), bytes);
  await button(gm, "用户").click();
  if (previewDir) {
    await button(gm, "总览").click();
    await gm.screenshot({
      path: join(previewDir, "gm-overview.png"),
      animations: "disabled",
    });
    await gm.setViewportSize({ width: 390, height: 844 });
    await gm.reload();
    await gm.getByRole("button", { name: "查看存储详情" }).waitFor();
    assert.equal(await gm.locator("header.gm-bar").count(), 1);
    await gm.screenshot({
      fullPage: true,
      path: join(previewDir, "gm-mobile.png"),
      animations: "disabled",
    });
    await gm.setViewportSize({ width: 1280, height: 840 });
    await button(gm, "用户").click();
  }
  await button(row, "更多操作").click();
  await gm.getByRole("menuitem", { name: "撤销会话" }).click();
  await gm.getByText("会话已撤销", { exact: true }).waitFor();
  assert.equal((await api(origin, "me", valid)).status, 401);
  await row.getByRole("button", { name: "禁用", exact: true }).click();
  await gm.getByRole("dialog").getByLabel("禁用原因").fill("测试停用");
  await button(gm.getByRole("dialog"), "确认禁用").click();
  await button(row, "启用").waitFor();
  assert.equal((await login(last)).status, 403);
  await gm.getByLabel("搜索用户邮箱").fill("member@");
  await button(row, "更多操作").click();
  await gm.getByRole("menuitem", { name: "移入删除状态" }).click();
  const deletion = gm.getByRole("dialog", { name: "删除账户" });
  assert.equal(await button(deletion, "确认移入删除状态").isDisabled(), true);
  await deletion.getByLabel("输入完整邮箱确认").fill(email);
  await button(deletion, "确认移入删除状态").click();
  await row.getByText("旧版已删除", { exact: true }).waitFor();
  await button(row, "还原账户").click();
  await row.getByRole("button", { name: "启用", exact: true }).waitFor();
  assert.equal((await login(last)).status, 403);
  await button(row, "更多操作").click();
  await gm.getByRole("menuitem", { name: "永久删除账户" }).click();
  const purge = gm.getByRole("dialog", { name: "永久删除账户" });
  await purge.getByLabel("输入完整邮箱确认").fill(email);
  await button(purge, "确认永久删除").click();
  await row.waitFor({ state: "hidden" });
  assert.equal((await login(last)).status, 401);
  assert.equal(await gm.getByText("回收站", { exact: true }).count(), 0);
  console.log(
    "GM browser acceptance passed including personal trash, owner restore and permanent account deletion.",
  );
} finally {
  await chrome?.close();
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, "exit");
      child.kill();
      await exit;
    }
  }
  if (mailbox.listening) await new Promise((r) => mailbox.close(r));
  await rm(temp, { recursive: true, force: true });
}
