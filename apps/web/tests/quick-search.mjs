import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { checkPullSearch } from "./quick-search-pull.mjs";
import { choose } from "./choices.mjs";

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("Set WENOTE_TEST_ORIGIN to a disposable instance");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const credentials = { email: `${randomUUID()}@example.invalid`, password: "quick-search-example" };
  let token = "";
  async function post(path, body) {
    const r = await fetch(origin + "/api/v1/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body),
    });
    assert.ok(r.ok, await r.clone().text());
    return r.json();
  }
  await post("auth/register", credentials);
  token = (await post("auth/login", credentials)).access_token;
  const { id } = await post("vaults", { name: "快捷验收" });
  const docs = [
    ["财务/预算.md", "本季额度已定。#预算"],
    ["产品/预算评审.md", "#预算表"],
    ["归档/年度预算.md", "上一年数据"],
    ["会议/周会.md", "---\ntags: [预算, 待办]\n---\n下周核对报价。"],
    ["手册/立项.md", "第一处预算。\n\n## 预算审批"],
    ["日记/周五.md", "先核对预算，再提交预算。"],
    ["预算/联系人.txt", "小李负责对接。"],
  ];
  const saved = [];
  for (const [path, text] of docs)
    saved.push(await post(`vaults/${id}/files`, { path, content: Buffer.from(text).toString("base64") }));
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.setDefaultTimeout(6000);
  await page.goto(origin);
  await page.evaluate((t) => sessionStorage.setItem("wenote-session", t), token);
  await page.goto(`${origin}/?vault=${id}&note=${saved[3].file_id}`);
  const button = (scope, name) => scope.getByRole("button", { name, exact: true });
  const list = page.getByRole("region", { name: "笔记列表" });
  const opened = async (name) => {
    await page.locator(".note-heading h1").getByText(name.split(".")[0], { exact: true }).first().waitFor();
    await button(page, "更多操作").waitFor();
    await page.waitForFunction(
      () =>
        !!document.querySelector(
          ".note-workspace .ProseMirror,.note-workspace .reading,.note-workspace .cm-content",
        ),
    );
  };
  await opened("周会.md");
  await button(page, "全部笔记").click();
  await button(list, "周五.md").click();
  await opened("周五.md");
  await button(page, "加星").last().click();
  const middle = list.getByRole("searchbox");
  await middle.fill("周五");
  const palette = page.getByRole("dialog", { name: "快捷搜索" });
  const input = palette.getByRole("combobox");
  const rows = palette.getByRole("option");
  const key = async () => {
    await page.keyboard.press("ControlOrMeta+p");
    await input.waitFor();
  };
  const results = async (expected) => {
    await page.waitForFunction(
      (n) => document.querySelectorAll(".quick-results [role=option]").length === n,
      expected.length,
    );
    assert.deepEqual(
      await rows.evaluateAll((elements) => elements.map((el) => el.dataset.path)),
      expected.map((i) => docs[i][0]),
    );
  };
  await key();
  await results([3]);
  await input.fill("预算");
  await results([0, 1, 2, 3, 4, 5, 6]);
  await palette.getByText(/先核对/).waitFor();
  await button(palette, "只搜内容").click();
  await results([4, 5, 3, 0, 1]);
  await button(palette, "只搜内容").click();
  await input.fill("财务/预算");
  await results([0]);
  assert.deepEqual(await rows.locator("mark").allTextContents(), ["预算", "财务"]);
  await input.fill("#预");
  await rows.filter({ hasText: "预算表" }).waitFor();
  await input.press("Enter");
  assert.equal(await input.inputValue(), "#预算 ");
  await results([3, 0]);
  await input.fill("#预算 #");
  await rows.filter({ hasText: "待办" }).waitFor();
  assert.equal(await rows.count(), 1);
  await input.press("Enter");
  await input.pressSequentially("报价");
  await results([3]);
  await input.press("Enter");
  await opened("周会.md");
  const find = page.getByRole("textbox", { name: "查找内容" });
  await find.waitFor();
  assert.equal(await find.inputValue(), "报价");
  await page.getByText("1/1", { exact: true }).waitFor();
  await key();
  await input.press("Enter");
  await opened("周五.md");
  assert.equal(await middle.inputValue(), "周五");
  await button(page, "更多操作").click();
  await button(page, "快捷搜索").click();
  await input.fill("预算");
  await rows.first().waitFor();
  await input.press("ArrowDown");
  await results([0, 1, 2, 3, 4, 5, 6]);
  assert.equal(await palette.locator("[aria-selected=true]").getAttribute("data-path"), docs[1][0]);
  await input.press("Escape");
  await palette.waitFor({ state: "hidden" });
  await button(list, "列表更多").click();
  await button(page, "快捷搜索").click();
  await input.fill("预算");
  await results([0, 1, 2, 3, 4, 5, 6]);
  await rows.nth(4).click();
  await opened("立项.md");
  await page.getByText("2/2", { exact: true }).waitFor();
  await key();
  await input.fill("无此词");
  await palette.getByText("没有匹配的笔记").waitFor();
  await input.press("Escape");
  await palette.waitFor({ state: "hidden" });
  assert.equal(await find.inputValue(), "预算");
  await find.press("Escape");
  // Enter, arrows and Escape during composition belong to the IME.
  await key();
  await input.fill("预算");
  await results([0, 1, 2, 3, 4, 5, 6]);
  await key();
  assert.deepEqual(await input.evaluate((el) => [el.selectionStart, el.selectionEnd]), [0, 2]);
  await input.dispatchEvent("compositionstart");
  await input.fill("测试中的拼音");
  for (const value of ["ArrowDown", "Enter", "Escape"]) await input.press(value);
  assert.equal(await palette.locator("[aria-selected=true]").getAttribute("data-path"), docs[0][0]);
  await input.dispatchEvent("compositionend");
  await palette.getByText("没有匹配的笔记").waitFor();
  await input.press("Escape");

  // A failed content search must keep fast results. Old requests cannot replace a new query.
  const quickRequest = (url) => url.searchParams.get("view") === "quick";
  await page.route(quickRequest, (route) => route.abort(), { times: 1 });
  await key();
  await input.fill("预算");
  await button(palette, "重试").waitFor();
  await results([0, 1, 2]);
  await button(palette, "重试").click();
  await results([0, 1, 2, 3, 4, 5, 6]);
  async function holdSearch(term) {
    const matches = (url) => quickRequest(url) && url.searchParams.get("q") === term;
    const pause = Promise.withResolvers();
    const done = Promise.withResolvers();
    await page.route(
      matches,
      async (route) => {
        const response = await route.fetch();
        await pause.promise;
        // A cancelled request can no longer receive a response in Chromium.
        await route.fulfill({ response }).catch(() => {});
        done.resolve();
      },
      { times: 1 },
    );
    const started = page.waitForRequest((request) => matches(new URL(request.url())));
    await input.fill(term);
    await started;
    return async () => {
      pause.resolve();
      await done.promise;
    };
  }
  const release = await holdSearch("报价");
  await input.fill("年度预算");
  await results([2]);
  await release();
  await palette.getByText("1 篇笔记", { exact: true }).waitFor();
  await results([2]);
  await input.press("Escape");

  // Draft text stays local until Save. Cancelling a switch preserves the selection and undo stack.
  await button(page, "编辑模式").click();
  await button(page, "分屏编辑").click();
  const source = page.getByRole("textbox", { name: "笔记源码" });
  await source.locator(".cm-line").first().click();
  await source.press("End");
  await page.keyboard.insertText("草稿独有");
  await button(page, "保存").waitFor();
  await source.press("Shift+ArrowLeft");
  await source.press("Shift+ArrowLeft");
  assert.equal(await page.evaluate(() => getSelection().toString()), "独有");
  await key();
  await input.fill("草稿独有");
  await palette.getByText("没有匹配的笔记").waitFor();
  await input.fill("预算");
  await results([0, 1, 2, 3, 4, 5, 6]);
  await input.press("ArrowDown");
  await input.press("Enter");
  const discard = page.getByRole("dialog", { name: "放弃编辑" });
  await button(discard, "取消").click();
  await page.locator("dialog.action-dialog").waitFor({ state: "detached" });
  assert.equal(await input.inputValue(), "预算");
  assert.equal(await palette.locator("[aria-selected=true]").getAttribute("data-path"), docs[1][0]);
  await input.press("Escape");
  await palette.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.classList.contains("cm-content"));
  assert.equal(await page.evaluate(() => getSelection().toString()), "独有");
  await source.press("ControlOrMeta+z");
  await button(page, "已保存").waitFor();
  await source.press(process.platform === "darwin" ? "Meta+Shift+z" : "Control+y");
  await button(page, "保存").click();
  await page.getByText("已保存新版本").waitFor();
  await key();
  await input.fill("草稿独有");
  await results([4]);
  await input.press("Enter");
  await page.getByText("1/1", { exact: true }).waitFor();
  assert.equal(await find.inputValue(), "草稿独有");
  await find.press("Escape");
  assert.equal(await middle.inputValue(), "周五");
  // A raw textarea is a single find field. It must still prefer the heading over earlier prose.
  await button(page, "打开个人设置").click();
  assert.ok(
    await page.evaluate(() =>
      document.activeElement.dispatchEvent(
        new KeyboardEvent("keydown", { key: "p", ctrlKey: true, bubbles: true, cancelable: true }),
      ),
    ),
    "leave the print shortcut alone in settings",
  );
  await button(page, "编辑与插件").click();
  await page.getByRole("radio", { name: "Vditor Markdown", exact: true }).check();
  await button(page, "关闭个人设置").click();
  await button(page, "编辑模式").click();
  await button(page, "分屏编辑").click();
  await page.locator("textarea.vditor-sv").waitFor();
  await key();
  await input.fill("预算审批");
  await results([4]);
  await input.fill("预算");
  await results([0, 1, 2, 3, 4, 5, 6]);
  await rows.nth(4).click();
  await page.getByText("2/2", { exact: true }).waitFor();
  await find.press("Escape");
  // Search only user-facing fields of a collapsed mind map branch.
  const model = {
    nodeData: {
      id: "root",
      topic: "起点",
      children: [
        {
          id: "hidden-style",
          topic: "父节点",
          expanded: false,
          children: [{ id: "child", topic: "折叠子节点", note: "图中线索" }],
        },
      ],
    },
  };
  await post(`vaults/${id}/files`, {
    path: "知识.mind.json",
    content: Buffer.from(JSON.stringify(model)).toString("base64"),
  });
  await page.goto(origin);
  await button(list, "知识.mind.json").waitFor();
  await key();
  await input.fill("hidden-style");
  await palette.getByText("没有匹配的笔记").waitFor();
  await input.fill("图中线索");
  await rows.filter({ hasText: "知识.mind.json" }).click();
  await page.getByText("1/1", { exact: true }).waitFor();
  await page.locator(".native-mind").getByText("图中线索", { exact: true }).first().waitFor();
  await find.press("Escape");
  // Load snippets in pages. A late page must not scroll back to the selected first row.
  const other = await post("vaults", { name: "独立库" });
  await post(`vaults/${other.id}/files`, {
    path: "行程.txt",
    content: Buffer.from("南京出发").toString("base64"),
  });
  const many = [];
  for (let i = 0; i < 25; i++)
    many.push(
      await post(`vaults/${id}/files`, {
        path: `翻页${i}.md`,
        content: Buffer.from(`取样第${i}条`).toString("base64"),
      }),
    );
  await page.goto(origin + "/?vault=" + id);
  await button(list, "翻页1.md").waitFor();
  await key();
  await input.fill("取样");
  const scroll = palette.getByRole("listbox");
  await palette.locator(".quick-excerpt").nth(19).waitFor();
  assert.equal(await rows.count(), 20);
  await scroll.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await palette.locator(".quick-excerpt").nth(24).waitFor();
  assert.ok(await scroll.evaluate((el) => el.scrollTop > 0), "keep scroll position when loading page two");
  await input.fill("翻页");
  await rows.nth(19).waitFor();
  for (let i = 0; i < 21; i++) await input.press("ArrowDown");
  assert.equal(await palette.locator("[aria-selected=true]").getAttribute("data-path"), "翻页21.md");
  const gone = many[21];
  const deletion = await fetch(`${origin}/api/v1/vaults/${id}/files/${gone.file_id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ base_version_id: gone.version_id, base_path: "翻页21.md" }),
  });
  assert.ok(deletion.ok, await deletion.text());
  await input.press("Enter");
  await palette.getByText("笔记已变化，请重新选择").waitFor();
  await input.press("Enter");
  assert.ok(await palette.isVisible());
  await input.press("Escape");
  // A request that finishes after closing the dialog and switching vaults must stay private.
  await key();
  const releasePreviousVault = await holdSearch("报价");
  await input.press("Escape");
  await choose(page.getByRole("combobox", { name: "笔记库", exact: true }), "独立库");
  await button(list, "行程.txt").waitFor();
  await key();
  assert.equal(await input.inputValue(), "");
  assert.equal(await rows.count(), 0);
  await input.fill("报价");
  await releasePreviousVault();
  await palette.getByText("没有匹配的笔记").waitFor();
  assert.equal(await rows.count(), 0);
  assert.deepEqual(errors, []);
  await checkPullSearch(browser, `${origin}/?vault=${id}`, token);
  console.log("快捷搜索排序、补全、筛选、正文定位、回跳、切库隔离和两处菜单通过");
} finally {
  await browser.close();
}
