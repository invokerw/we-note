import assert from "node:assert/strict";
import { choose } from "./choices.mjs";
import { chromium } from "playwright-core";
const origin = process.env.WENOTE_TEST_ORIGIN;
const email = process.env.WENOTE_TEST_EMAIL;
const password = process.env.WENOTE_TEST_PASSWORD;
if (!origin || !email || !password)
  throw Error("Set the disposable server and verified acceptance account");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 850 },
  });
  page.setDefaultTimeout(7000);
  const credentials = { email, password };
  async function api(route, payload, token = "") {
    const response = await fetch(origin + "/api/v1/" + route, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(payload),
    });
    assert(response.ok, await response.clone().text());
    return response.json();
  }
  const token = (await api("auth/login", credentials)).access_token;
  const vault = (
    await api("vaults", { name: "阅读密码验收 " + Date.now() }, token)
  ).id;
  const items = {};
  const protectedMap = await api(`vaults/${vault}/files`, {
    path: "项目/导图.mind.json",
    content: Buffer.from(JSON.stringify({ nodeData: { id: "root", topic: "发布预算" } })).toString("base64"),
  }, token);
  for (const path of ["普通.md", "项目/计划.md", "合同.md"])
    items[path] = await api(
      `vaults/${vault}/files`,
      {
        path,
        content: Buffer.from("# " + path + " 验收正文").toString("base64"),
      },
      token,
    );
  const privateTemplate = await api(`vaults/${vault}/files`, {
    path: "模板/私人.md", content:Buffer.from('# {{ title }}\n{{ input("私密字段") }}').toString('base64'),
  }, token);
  await page.addInitScript(
    (token) => sessionStorage.setItem("wenote-session", token),
    token,
  );
  await page.goto(origin + "/?vault=" + vault);
  const menu = async (path, action) => {
    await page
      .locator(`[data-library-path="${path}"]`)
      .first()
      .click({ button: "right" });
    await page.getByRole("menuitem", { name: action, exact: true }).click();
  };
  const dialog = () => page.getByRole("dialog").last();
  const secret = process.env.WENOTE_TEST_READING_PASSWORD || "Reading-test-2026";
  const renewed = "读🔐本";
  await menu("项目/", "设置阅读密码…");
  await dialog().waitFor();
  if (await dialog().getByLabel("再次输入阅读密码").count()) {
    await dialog().getByLabel("设置阅读密码", { exact: true }).fill("读🔐");
    await dialog().getByLabel("再次输入阅读密码").fill("读🔐");
    await dialog().getByRole("button", { name: "确定", exact: true }).click();
    await dialog().getByText("阅读密码至少需要 3 个字符").waitFor();
    await dialog().getByLabel("设置阅读密码", { exact: true }).fill(secret);
    await dialog().getByLabel("再次输入阅读密码").fill(secret);
  }
  await dialog().getByRole("button", { name: "确定", exact: true }).click();
  await dialog().waitFor({ state: "hidden" });
  await page
    .locator('.folder-row[data-library-path="项目/"] .folder-name')
    .click();
  const folder = page
    .locator(".note-list-pane")
    .getByRole("form", { name: "输入阅读密码解锁文件夹" });
  await folder.getByLabel("请输入阅读密码").fill(secret);
  await folder.getByRole("button", { name: "解锁", exact: true }).click();
  const button = name => page.getByRole("button", { name, exact: true });
  await menu("项目/计划.md", "分享");
  const share = page.getByRole("dialog", {name:"分享 计划.md"});
  const publish = page.getByRole("dialog", {name:"发布分享"});
  await share.getByRole("button", {name:"生成链接"}).click();
  await publish.getByRole("button", {name:"取消"}).click();
  const links = `${origin}/api/v1/share-links`;
  const headers = { Authorization: "Bearer " + token };
  assert.equal((await (await fetch(links, {headers})).json()).filter(link => link.vault_id === vault).length, 0);
  await share.getByRole("button", {name:"生成链接"}).click();
  await publish.getByRole("button", {name:"发布分享"}).click();
  const url = await share.getByLabel("分享链接", {exact:true}).inputValue();
  const guest = await browser.newPage();
  await guest.goto(url);
  await guest.getByRole("heading", {name:"项目/计划.md 验收正文"}).waitFor();
  await guest.close();
  const id = new URL(url).hash.slice("#share=".length).split(".")[0];
  assert.equal((await fetch(`${links}/${id}`, {method:"DELETE", headers})).status, 204);
  await share.getByRole("button", {name:"关闭链接"}).click();
  const rootFolder = dialog().getByRole("button", { name: "我的文件夹", exact: true }).last();
  const exposure = page.getByText("目标位置的这份内容将可以直接阅读。", { exact: true });
  const moved = page.locator(".batch-toast").getByText(/已将 1 项移入/);
  const planID = items["项目/计划.md"].file_id;
  const readPlan = () => fetch(`${origin}/api/v1/vaults/${vault}/files/${planID}/content`, {
    headers: { Authorization: "Bearer " + token },
  });
  await button("选择").click();
  await button("计划.md").click();
  await button("移动到…").click();
  await rootFolder.click();
  await dialog().getByRole("button", { name: "移动到这里", exact: true }).click();
  await moved.or(exposure).first().waitFor();
  assert.equal(await exposure.isVisible(), false, "移到公开目录应直接完成");
  await moved.waitFor();
  const publicPlan = await readPlan();
  assert.equal(publicPlan.status, 200);
  assert.equal(await publicPlan.text(), "# 项目/计划.md 验收正文");
  await button("文件树更多").click();
  await button("撤销移动 1 项").click();
  await page.locator(".batch-toast").getByText(/撤销移动 1 项/).waitFor();
  assert.equal((await readPlan()).status, 423);
  await button("选择").click();
  await button("计划.md").click();
  await button("批量更多操作").click();
  await button("复制到…").click();
  await rootFolder.click();
  await dialog().getByRole("button", { name: "复制到这里", exact: true }).click();
  await exposure.waitFor();
  await button("继续").click();
  await page.locator(".batch-toast").getByText(/已将 1 项复制到/).waitFor();
  await page.locator('.entry-row[data-library-path="项目/计划.md"] .entry').click();
  await page.getByRole("button", { name: "全部笔记", exact: true }).click();
  await menu("合同.md", "设置阅读密码…");
  await dialog().getByRole("button", { name: "确定", exact: true }).click();
  await dialog().waitFor({ state: "hidden" });
  const lockedWindow = await browser.newPage();
  await lockedWindow.addInitScript(t => sessionStorage.setItem('wenote-session', t), token);
  await lockedWindow.goto(`${origin}/?vault=${vault}`);
  await lockedWindow.getByRole('button', {name:'合同.md',exact:true}).waitFor();
  await lockedWindow.keyboard.press('ControlOrMeta+p');
  const quick = lockedWindow.getByRole('dialog', {name:'快捷搜索'});
  const input = quick.getByRole('combobox');
  for (const text of ['发布预算', '合同.md 验收', '#不存在 合同']) {
    await input.fill(text);
    await quick.getByText('没有匹配的笔记').waitFor();
  }
  await input.fill('合同');
  const contract = quick.getByRole('option').filter({hasText:'合同.md'});
  await contract.getByLabel('已锁定').waitFor();
  assert.equal(await contract.locator('.quick-excerpt').count(), 0);
  await input.press('Enter');
  await lockedWindow.getByRole('form', {name:'输入阅读密码解锁笔记'}).waitFor();
  await lockedWindow.close();
  await page.locator('.entry-row[data-library-path="合同.md"]').click({button:"right"});
  assert.ok(await page.getByRole("menuitem", {name:"分享", exact:true}).isDisabled());
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "合同.md", exact: true }).click();
  const file = page
    .locator("main")
    .getByRole("form", { name: "输入阅读密码解锁笔记" });
  await file.getByLabel("请输入阅读密码").fill("wrong");
  await file.getByRole("button", { name: "解锁", exact: true }).click();
  await file.getByText("阅读密码不正确，请重试").waitFor();
  await file.getByRole("button", { name: "取消阅读密码", exact: true }).click();
  await dialog().getByLabel("当前阅读密码").fill(secret);
  await dialog().getByRole("button", { name: "确定", exact: true }).click();
  await page.getByRole("heading", { name: "合同.md 验收正文" }).waitFor();
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await mobile.addInitScript(
    (t) => sessionStorage.setItem("wenote-session", t),
    token,
  );
  await mobile.goto(
    origin + "/?vault=" + vault + "&note=" + items["项目/计划.md"].file_id,
  );
  const mobileFolder = mobile
    .locator(".note-list-pane")
    .getByRole("form", { name: "输入阅读密码解锁文件夹" });
  await mobileFolder.getByLabel("请输入阅读密码").fill(secret);
  await mobileFolder.getByRole("button", { name: "解锁", exact: true }).click();
  await mobile
    .getByRole("heading", { name: "项目/计划.md 验收正文" })
    .waitFor();
  await mobile.getByRole("button", {name:"更多操作", exact:true}).click();
  await mobile.getByRole("button", {name:"在笔记内查找", exact:true}).click();
  const mobileFind = mobile.getByRole("search", {name:"笔记内查找"});
  await mobileFind.getByRole("textbox").fill("验收正文"); await mobileFind.getByText("1/1").waitFor();
  await mobile.reload();
  await mobileFolder.waitFor();
  assert.equal(await mobileFind.count(), 0);
  await mobile.goto(origin + "/?vault=" + vault + "&note=" + protectedMap.file_id);
  await mobileFolder.getByLabel("请输入阅读密码").fill(secret);
  await mobileFolder.getByRole("button", {name:"解锁", exact:true}).click();
  const tools = mobile.getByRole("toolbar", {name:"导图工具栏"});
  await mobile.getByRole("button", {name:"更多操作", exact:true}).click();
  await mobile.getByRole("button", {name:"在笔记内查找", exact:true}).click();
  await mobileFind.getByRole("textbox").fill("预算");
  await mobileFind.getByText("1/1").waitFor();
  await tools.getByRole("button", {name:"主题", exact:true}).click();
  await mobile.getByRole("button", {name:"莓果", exact:true}).click();
  await mobile.reload();
  await mobileFolder.waitFor();
  assert.equal(await tools.count(), 0);
  assert.equal(await mobile.getByRole("complementary", {name:"导图设置"}).count(), 0);
  assert.equal(await mobileFind.count(), 0);
  await mobile.close();
  console.log("手机直达链接先验证文件夹、回到目标笔记、刷新重新上锁通过");
  // Creating from the calendar must authorize the destination before writing into a locked folder.
  await button("打开个人设置").click();
  await button("日历与日记").click();
  await page.getByRole("combobox", {name:"日记目录"}).fill("项目");
  await button("保存日记设置").click();
  await button("关闭个人设置").click();
  await page.reload();
  await button("显示日历").click();
  const journalDay = page.getByRole("dialog", {name:"日记月历"}).locator('[aria-current="date"]');
  const journalDate = (await journalDay.getAttribute("aria-label")).split(" ")[1];
  const journalPath = `项目/${journalDate}.md`;
  let writes = 0;
  page.on("request", req => {
    if (req.method() === "POST" && req.url().endsWith(`/vaults/${vault}/files`) && req.postDataJSON()?.path === journalPath) writes++;
  });
  await journalDay.click();
  const unlock = page.getByRole("dialog", {name:"解锁后继续操作"});
  await unlock.getByRole("button", {name:"取消",exact:true}).click();
  assert.equal(writes, 0);
  await button("今日").click();
  await unlock.getByLabel("当前阅读密码").fill(secret);
  await unlock.getByRole("button", {name:"确定",exact:true}).click();
  const creation = page.getByRole("dialog", {name:"创建笔记"});
  await creation.getByText(journalPath,{exact:false}).waitFor();
  assert.equal(writes, 0, "通过阅读密码后也要等到确认才写入");
  await creation.getByRole("button", {name:"创建笔记", exact:true}).click();
  await page.locator(`.document-head h1[title="${journalPath}"]`).waitFor();
  assert.equal(writes, 1);
  await page.reload();
  await button("今日").click();
  await unlock.getByLabel("当前阅读密码").fill(secret);
  await unlock.getByRole("button", {name:"确定",exact:true}).click();
  await page.locator(`.document-head h1[title="${journalPath}"]`).waitFor();
  assert.equal(writes, 1, "重开已保护的日记应保留原内容和版本");
  await button("全部笔记").click();
  console.log("日历对受保护目录先解锁再创建，取消及已有文件重开均不写入");
  await menu("模板/私人.md", "设置阅读密码…");
  await dialog().getByRole("button", {name:"确定",exact:true}).click();
  await dialog().waitFor({state:"hidden"});
  await page.reload();
  let sourceReads = 0;
  page.on('request', r => { if (r.url().endsWith(`/files/${privateTemplate.file_id}/content`)) sourceReads++; });
  await button('新建笔记').click(); await button('从模板创建').click();
  await choose(creation.getByRole('combobox',{name:'正文模板'}),'模板/私人.md');
  await creation.getByRole('button',{name:'解锁模板'}).waitFor();
  assert.equal(sourceReads, 0);
  assert.equal(await creation.getByLabel('私密字段').count(),0);
  await creation.getByRole('button',{name:'解锁模板'}).click();
  await unlock.getByLabel('当前阅读密码').fill(secret);
  await unlock.getByRole('button',{name:'确定',exact:true}).click();
  await creation.getByLabel('私密字段').waitFor();
  assert.ok(sourceReads > 0);
  await creation.getByText('目标位置的这份内容将可以直接阅读。').waitFor();
  await creation.getByRole('button',{name:'取消',exact:true}).click();
  console.log('受保护的模板经解锁后读取并展开输入字段');
  const inbox = process.env.WENOTE_TEST_MAILBOX;
  if (inbox) {
    const reset = async (next) => {
      await menu("合同.md", "重置阅读密码…");
      await dialog().getByRole("button", { name: "发送重置邮件" }).click();
      await page.getByText("已发送，请查收邮件").waitFor();
      await dialog().getByRole("button", { name: "确定", exact: true }).click();
      const other = await browser.newPage();
      await other.goto(inbox);
      const link = other.getByText(email, { exact: true }).first()
        .locator('xpath=following-sibling::pre[1]/following-sibling::p[1]/a[contains(@href,"#reading-reset=")]');
      const href = await link.getAttribute("href");
      assert.ok(href);
      await other.goto(href);
      await other.getByLabel("设置新的密码").fill("🔐文");
      await other.getByLabel("重复新的密码").fill("🔐文");
      await other.getByRole("button", { name: "确定", exact: true }).click();
      await other.getByText(/阅读密码至少需要 3 个字符/).waitFor();
      await other.getByLabel("设置新的密码").fill(next);
      await other.getByLabel("重复新的密码").fill(next + "x");
      await other.getByRole("button", { name: "确定", exact: true }).click();
      await other.getByText(/两次输入的阅读密码不一致/).waitFor();
      await other.getByLabel("重复新的密码").fill(next);
      await other.getByRole("button", { name: "确定", exact: true }).click();
      await other
        .getByText("阅读密码已重置，请返回 WeNote，用新密码解锁")
        .waitFor();
      await other.reload();
      await other.getByLabel("设置新的密码").fill(next);
      await other.getByLabel("重复新的密码").fill(next);
      await other.getByRole("button", { name: "确定", exact: true }).click();
      await other.getByText(/链接已失效/).waitFor();
      await other.close();
    };
    await reset(renewed);
    await page
      .locator('.folder-row[data-library-path="项目/"] .folder-name')
      .click();
    await folder.getByLabel("请输入阅读密码").fill(secret);
    await folder.getByRole("button", { name: "解锁", exact: true }).click();
    await folder.getByText("阅读密码不正确，请重试").waitFor();
    await folder.getByLabel("请输入阅读密码").fill(renewed);
    await folder.getByRole("button", { name: "解锁", exact: true }).click();
    await page.getByRole("button", { name: "计划.md", exact: true }).waitFor();
    await page.getByRole("button", { name: "全部笔记", exact: true }).click();
    await reset(secret);
    await api("auth/login", credentials);
    console.log(
      "本机 SMTP、未登录浏览器重置、一次性链接、旧密码拒绝与原登录密码通过",
    );
  }
  console.log("文件夹中栏、文件右栏、错密与核密取消通过");
} finally {
  await browser.close();
}
