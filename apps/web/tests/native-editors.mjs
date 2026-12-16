import { choose as chooseOption, labels as choiceLabels } from "./choices.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const root = resolve(import.meta.dirname, "../../..");
const temp = await mkdtemp(join(tmpdir(), "wenote-native-test-"));
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const addr = "127.0.0.1:" + probe.address().port;
await new Promise((r) => probe.close(r));
const origin = "http://" + addr;
const server = spawn(
  join(root, "dist/local/wenote-api"),
  ["-addr", addr, "-web-dir", join(root, "apps/web/dist")],
  {
    cwd: temp,
    stdio: "ignore",
  },
);

let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const email = randomUUID() + "@example.invalid",
    password = "browser-editors";
  let token = "";
  async function api(path, body) {
    const r = await fetch(origin + "/api/v1" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    });
    assert.ok(r.ok, await r.clone().text());
    return r;
  }
  for (
    let i = 0;
    i < 100 &&
    !(await fetch(origin + "/healthz")
      .then((r) => r.ok)
      .catch(() => false));
    i++
  )
    await delay(50);
  const signup = await browser.newPage();
  await signup.goto(origin);
  await signup.getByRole("button", { name: "创建账户", exact: true }).click();
  await signup.getByLabel("邮箱").fill(email);
  await signup.getByLabel("密码").fill(password);
  const [login] = await Promise.all([
    signup.waitForResponse(origin + "/api/v1/auth/login"),
    signup.getByRole("button", { name: "注册并登录" }).click(),
  ]);
  assert.equal(login.status(), 200);
  token = (await login.json()).access_token;
  await signup.getByRole("heading", { name: "创建你的第一个笔记库" }).waitFor();
  await signup.close();
  await fetch(origin + "/api/v1/me/plugin-settings/com.wenote.md", {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ autoFormatOnSave: false, defaultMode: "live" }),
  });
  const { id } = await (await api("/vaults", { name: "原生编辑验收" })).json();
  const folder = "/vaults/" + id + "/files";
  const source =
    "---\r\nowner: WeNote # 元数据\r\n---\r\n##  章节\r\n\r\n\r\n编辑段落\r\n\r\n_tail_\r\n";
  const create = async (path, raw) =>
    (
      await api(folder, { path, content: Buffer.from(raw).toString("base64") })
    ).json();
  const md = await create("笔记.md", source);
  const map = await create(
    "路线.mind.json",
    JSON.stringify({
      nodeData: {
        id: "root",
        topic: "产品路线",
        children: [{ id: "study", topic: "调研", icons: ["★"], style: { border: "2px solid #b53349" } }],
      },
      meta: { otherEditor: { version: 2 } },
      futureFormat: { retain: true },
    }),
  );
  const typed = await create("手写双链.md", "参考资料");
  const keyboardNote = await create("双链交互.md", "分屏起点\n\n可视起点");
  await create("链接索引.md", "# 项目索引\n\n[[笔记|会议记录]] 和 [路线图](路线.mind.json)\n\n`[[代码示例]]`\n\n```txt\n[[代码示例]]\n```\n");
  for (let i = 1; i <= 16; i++) await create(`资料/参考${i}.md`, "");
  await create("普通.json", "{}");
  await create("引用.md", "[首页][home]\n\n[home]: /home");
  const readingSource = [
    "# 关于城市散步的读书手记",
    "这周重读《街道的美学》。把书里谈到的观察方法记下来，周末带着这些问题，再走一次熟悉的街区。",
    "## 从一条街开始",
    "选一段每天路过的街道，慢一点走。先记下看到的细节，再写自己的判断。",
    "> 同一条路，早晨和傍晚往往像两个地方。",
    "## 下次散步时",
    "1. 1 个主题：街边的声音。\n2. 2 个问题：先看看人们在哪个街口停下来聊天，再记下他们选择从哪里过马路，回家后对照清单整理沿途的观察。",
    "- 在街口停五分钟，看看人们在哪里停留。\n- 用 `街区观察` 标记当天的笔记。",
  ].join("\n\n");
  const readingNote = await create("读书手记.md", readingSource);
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(String(e));
    console.error(e.message);
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(origin);
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await button("登录").click();
  await button("读书手记.md").click();
  await page.locator(".mode-crepe .milkdown").waitFor();
  await button("编辑模式").click();
  const modeNames = await page.locator(".popup-list button").allTextContents();
  await button("可视化编辑").click();
  await (await import("./crepe-appearance.mjs")).verifyAppearance(page);
  await page.getByRole("toolbar", { name: "Markdown 编辑工具" }).getByRole("button", { name: "插入图片" }).waitFor();
  assert.deepEqual(modeNames, ["分屏编辑", "可视化编辑", "预览"]);
  await page.locator(".mode-crepe .ProseMirror > p").last().click();
  await page.keyboard.insertText("周日再读。");
  assert.equal(await saveFile(readingNote), readingSource + "\n\n周日再读。");
  await page.evaluate(({ vault, file }) => {
    const key = "wenote-note-modes-v1";
    const modes = JSON.parse(localStorage.getItem(key) || "{}");
    modes[vault + ":" + file] = "map";
    localStorage.setItem(key, JSON.stringify(modes));
  }, { vault: id, file: md.file_id });
  await button("笔记.md").click();
  await page.locator(".mode-read .reading h2").waitFor();
  await button("编辑模式").click();
  await button("可视化编辑").click();
  const para = page
    .locator(".milkdown .ProseMirror p")
    .filter({ hasText: "编辑段落" });
  await para.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("完成");
  async function saveFile(file, save = () => button("保存").click()) {
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("/" + file.file_id + "/content") &&
        r.request().method() === "PUT",
    );
    await save();
    assert.ok((await response).ok());
    return (await api(folder + "/" + file.file_id + "/content")).text();
  }
  assert.equal(await saveFile(md), source.replace("编辑段落", "编辑段落完成"));
  await button("编辑模式").click();
  await button("分屏编辑").click();
  await button("插入图片").waitFor();
  assert.match(await page.getByLabel("笔记源码").innerText(), /编辑段落完成/);
  await button("编辑模式").click();
  await button("预览").click();
  await page.locator(".reading h2").waitFor();
  await button("路线.mind.json").click();
  const infoButton = button("笔记信息");
  const infoPanel = page.getByRole("complementary", {name: "笔记信息"});
  async function verifyDock(content, stacked = false) {
    await infoButton.click();
    await infoPanel.waitFor();
    // Backlinks can arrive between frames and change the height of the phone panel.
    const [box, info] = await content.evaluate((el) => [el, el.closest(".document").querySelector(".metadata-panel")]
      .map(element => element.getBoundingClientRect().toJSON()));
    assert.ok(stacked ? Math.abs(box.y + box.height - info.y) <= 1 : Math.abs(box.x + box.width - info.x) <= 1,
      `panel overlaps content: ${JSON.stringify({box, info})}`);
    assert.equal(await infoPanel.getByRole("button", {name: /关闭/}).count(), 0);
  }
  const mapCanvas = page.locator(".mind-host .map-container");
  await verifyDock(mapCanvas);
  await infoPanel.getByRole("button", {name:"链接索引.md"}).click();
  await verifyDock(page.locator(".mode-crepe"));
  const richBody = page.locator(".mode-crepe .ProseMirror");
  await richBody.getByText("项目索引", { exact: true }).waitFor();
  const alias = richBody.getByRole("link", { name: "会议记录", exact: true });
  assert.equal(await alias.count(), 1, "a saved Wiki Link must render with its alias in the visual editor");
  assert.equal(await alias.getAttribute("href"), "#wenote-link=" + encodeURIComponent("笔记"));
  const syntaxWidths = await richBody.locator(":scope > p").first().locator('[aria-hidden="true"]').evaluateAll(nodes =>
    nodes.map(el => el.getBoundingClientRect().width));
  assert.deepEqual(syntaxWidths, [0, 0], "the Wiki Link target and brackets must take no visible space");
  assert.equal(await richBody.getByRole("link", { name: "代码示例" }).count(), 0);
  await alias.click();
  await page.locator(".mode-read .reading").getByText("编辑段落完成", { exact: true }).waitFor();
  await infoButton.click();
  await infoPanel.getByRole("button", { name: "链接索引.md" }).click();
  await verifyDock(page.locator(".mode-crepe"));
  const outgoing = infoPanel.getByRole("region", { name: "本文链接" });
  if (process.env.WENOTE_INFO_PREVIEW) await page.locator(".document").screenshot({path:process.env.WENOTE_INFO_PREVIEW});
  await outgoing.getByRole("button", { name:"笔记.md" }).click();
  await infoButton.click();
  await infoPanel.getByRole("button", {name:"链接索引.md"}).click();
  await button("编辑模式").click();
  await button("预览").click();
  await page.locator(".reading").getByRole("link", {name:"路线图"}).click();
  await verifyDock(mapCanvas);
  await infoButton.click();
  await button("手写双链.md").click();
  await button("编辑模式").click();
  await button("分屏编辑").click();
  const sourceEditor = page.locator(".mode-split .source .cm-content");
  await sourceEditor.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" [[笔");
  await page.getByRole("option", { name: /笔记\.md/ }).waitFor();
  if (process.env.WENOTE_WIKILINK_PREVIEW)
    await page.locator(".cm-tooltip-autocomplete").screenshot({ path: process.env.WENOTE_WIKILINK_PREVIEW });
  await page.keyboard.press("Tab");
  await page.keyboard.insertText(" [[手");
  const secondSuggestion = page.getByRole("option", { name: /手写双链\.md/ });
  await secondSuggestion.waitFor();
  await secondSuggestion.click();
  assert.match(await sourceEditor.innerText(), /\[\[笔记\.md\]\]/);
  assert.match(await sourceEditor.innerText(), /\[\[手写双链\.md\]\]/);
  assert.equal(await saveFile(typed), "参考资料 [[笔记.md]] [[手写双链.md]]");
  await button("编辑模式").click();
  await button("可视化编辑").click();
  const typedParagraph = page.locator(".milkdown .ProseMirror > p").first();
  await button("笔记.md").click();
  await infoButton.click();
  await infoPanel.getByRole("button", { name: "手写双链.md" }).waitFor();
  await infoPanel.getByRole("button", { name: "手写双链.md" }).click();
  await typedParagraph.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" [[链");
  await page.getByRole("option", { name: /链接索引\.md/ }).waitFor();
  assert.equal(await page.getByRole("option", { selected: true }).locator("span").innerText(), "链接索引.md",
    await page.getByRole("listbox", { name: "选择笔记" }).innerText());
  await page.keyboard.press("Tab");
  assert.deepEqual(await typedParagraph.getByRole("link").allTextContents(), ["笔记.md", "手写双链.md", "链接索引.md"], await typedParagraph.textContent());
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  assert.equal(await page.getByRole("listbox", { name: "选择笔记" }).count(), 0,
    "moving the caret into a completed link must leave its source editable");
  await page.keyboard.insertText("X");
  assert.match(await typedParagraph.getByRole("link").last().textContent(), /X/);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("End");
  await page.keyboard.insertText("补充");
  assert.match(await saveFile(typed), /\[\[笔记\.md\]\] \[\[手写双链\.md\]\] \[\[链接索引\.md\]\]补充/);
  await typedParagraph.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("/");
  const slashMenu = page.locator(".milkdown-slash-menu[data-show=\"true\"]");
  await slashMenu.getByText("笔记链接", { exact: true }).waitFor();
  await slashMenu.getByText("笔记链接", { exact: true }).click();
  const slashWikiMenu = page.getByRole("listbox", { name: "选择笔记" });
  await slashWikiMenu.waitFor();
  const selectedSlashPath = () =>
    page.locator(".crepe-wiki-link-menu button[aria-selected=\"true\"] span").innerText();
  const firstSlashPath = await selectedSlashPath();
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction((previous) => {
    const selected = document.querySelector(
      '.crepe-wiki-link-menu button[aria-selected="true"] span',
    );
    return selected?.textContent !== previous;
  }, firstSlashPath);
  const secondSlashPath = await selectedSlashPath();
  assert.notEqual(secondSlashPath, firstSlashPath);
  await page.keyboard.press("ArrowUp");
  await page.waitForFunction((expected) => {
    const selected = document.querySelector(
      '.crepe-wiki-link-menu button[aria-selected="true"] span',
    );
    return selected?.textContent === expected;
  }, firstSlashPath);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const slashParagraph = page.locator(".milkdown .ProseMirror > p").last();
  assert.equal(await slashParagraph.getByRole("link").innerText(), secondSlashPath);
  assert.ok((await saveFile(typed)).includes(`[[${secondSlashPath}]]`));
  await button("双链交互.md").click();
  await button("编辑模式").click();
  await button("分屏编辑").click();
  const keyboardSource = page.locator(".mode-split .source .cm-content");
  await keyboardSource.click();
  await page.keyboard.press("End");
  await page.keyboard.press("[");
  await page.keyboard.press("[");
  const keyboardSuggestion = page.getByRole("option", { name: /笔记\.md/ });
  await keyboardSuggestion.waitFor();
  await keyboardSuggestion.click();
  assert.match(await keyboardSource.innerText(), /可视起点\[\[笔记\.md\]\]$/);
  assert.equal(await saveFile(keyboardNote), "分屏起点\n\n可视起点[[笔记.md]]");
  await button("编辑模式").click();
  await button("可视化编辑").click();
  const keyboardParagraph = page
    .locator(".milkdown .ProseMirror > p")
    .filter({ hasText: "可视起点" });
  await keyboardParagraph.click();
  await page.keyboard.press("End");
  await page.keyboard.press("[");
  await page.keyboard.press("[");
  await page.keyboard.insertText("md");
  const wikiMenu = page.getByRole("listbox", { name: "选择笔记" });
  await wikiMenu.waitFor();
  const selectedWikiPath = () =>
    page.locator(".crepe-wiki-link-menu button[aria-selected=\"true\"] span").innerText();
  const firstWikiPath = await selectedWikiPath();
  await wikiMenu.getByRole("option").first().focus();
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction((previous) => {
    const selected = document.querySelector(
      '.crepe-wiki-link-menu button[aria-selected="true"] span',
    );
    return selected?.textContent !== previous;
  }, firstWikiPath);
  const secondWikiPath = await selectedWikiPath();
  assert.notEqual(secondWikiPath, firstWikiPath);
  const selected = wikiMenu.getByRole("option", { selected: true });
  assert.equal(await selected.evaluate(el => el === document.activeElement), true,
    "when the listbox has focus, its focus ring must follow keyboard selection");
  const firstOption = wikiMenu.getByRole("option").first();
  await firstOption.hover();
  const background = (el) => getComputedStyle(el).backgroundColor;
  for (const scheme of ["light", "dark"]) {
    await page.evaluate(value => document.documentElement.dataset.colorScheme = value, scheme);
    const fill = await selected.evaluate(background);
    assert.notEqual(fill, "rgba(0, 0, 0, 0)", `${scheme} keyboard selection needs a visible background`);
    assert.notEqual(fill, await firstOption.evaluate(background), `${scheme} hover must differ from selection`);
    assert.notEqual(fill, await wikiMenu.evaluate(background));
  }
  await page.evaluate(() => document.documentElement.dataset.colorScheme = "light");
  await page.keyboard.press("ArrowUp");
  await page.waitForFunction((expected) => {
    const selected = document.querySelector(
      '.crepe-wiki-link-menu button[aria-selected="true"] span',
    );
    return selected?.textContent === expected;
  }, firstWikiPath);
  assert.equal(await selectedWikiPath(), firstWikiPath);
  await page.keyboard.press("ArrowUp");
  assert.equal(await wikiMenu.getByRole("option").last().getAttribute("aria-selected"), "true");
  assert.ok(await selected.evaluate(el => {
    const list = el.parentElement.getBoundingClientRect(), row = el.getBoundingClientRect();
    return row.top >= list.top && row.bottom <= list.bottom && row.bottom <= window.innerHeight;
  }), "the last candidate must be visible when ArrowUp wraps the selection");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction((expected) => {
    const selected = document.querySelector(
      '.crepe-wiki-link-menu button[aria-selected="true"] span',
    );
    return selected?.textContent === expected;
  }, secondWikiPath);
  await page.keyboard.press("Enter");
  assert.equal(await keyboardParagraph.getByRole("link").last().innerText(), secondWikiPath);
  await page.keyboard.insertText("，另见 ");
  await page.keyboard.press("[");
  await page.keyboard.press("[");
  await page.keyboard.insertText("链接索引|索引页");
  await page.keyboard.press("]");
  assert.equal(await keyboardParagraph.getByRole("link", { name: "索引页" }).count(), 0);
  await page.keyboard.press("]");
  await page.keyboard.insertText("。");
  await keyboardParagraph.getByRole("link", { name: "索引页" }).waitFor();
  const keyboardSaved = await saveFile(keyboardNote);
  assert.equal(keyboardSaved, `分屏起点\n\n可视起点[[笔记.md]][[${secondWikiPath}]]，另见 [[链接索引|索引页]]。`);
  const wideWikiViewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".phone-document-head").waitFor();
  await keyboardParagraph.click({ position: { x: 1, y: 4 } });
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(" [[");
  await wikiMenu.waitFor();
  await page.keyboard.press("ArrowUp");
  const lastCandidate = wikiMenu.getByRole("option").last();
  assert.equal(await lastCandidate.getAttribute("aria-selected"), "true");
  const box = await lastCandidate.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 844);
  await page.keyboard.press("Escape");
  await wikiMenu.waitFor({ state: "hidden" });
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  await page.setViewportSize(wideWikiViewport);
  await button("路线.mind.json").click();
  const branch = page.locator(".me-tpc").filter({ hasText: "调研" });
  const surface = page.locator(".mind-host .map-container");
  const menuItem = (name) => page.getByRole("menuitem", { name, exact: true });
  async function canvasAction(name) {
    await surface.click({ button: "right", position: { x: 12, y: 14 } });
    await menuItem(name).click();
  }
  async function nodeAction(name) {
    await branch.click({ button: "right" });
    await menuItem(name).click();
  }
  async function checkCanvasBounds() {
    const edges = await surface.evaluate((el) => {
      const doc = el.closest(".document");
      const area = doc.getBoundingClientRect();
      const heading = doc.querySelector(":scope > header").getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return [box.left - area.left, box.top - heading.bottom, area.right - box.right, area.bottom - box.bottom];
    });
    assert.ok(edges.every((gap) => Math.abs(gap) <= 1), `canvas edge gaps: ${edges}`);
  }
  await branch.waitFor();
  await checkCanvasBounds();
  assert.equal(await page.locator(".plugin-document .toolbar:visible").count(), 0);
  await branch.click({ button: "right" });
  await menuItem("备注").waitFor();
  if (process.env.WENOTE_MIND_PREVIEW) await page.locator(".document").screenshot({ path: process.env.WENOTE_MIND_PREVIEW });
  await page.keyboard.press("Escape");
  await menuItem("备注").waitFor({ state: "hidden" });
  await nodeAction("备注");
  await page.getByRole("dialog", { name: "备注" }).getByRole("textbox").fill("下周访谈");
  await checkCanvasBounds();
  await button("确定").click();
  const saveMap = () => saveFile(map, () => page.locator(".document-head .head-actions").getByRole("button", { name: "保存", exact: true }).click());
  const saved = JSON.parse(await saveMap());
  assert.equal(saved.nodeData.children[0].note, "下周访谈");
  await button("普通.json").click();
  assert.equal(await page.locator(".native-mind").count(), 0);
  await button("路线.mind.json").click();
  await nodeAction("备注");
  assert.equal(await page.getByRole("dialog").getByRole("textbox").inputValue(), "下周访谈");
  await button("取消").click();
  await nodeAction("子主题");
  const input = page.locator("#input-box");
  if (await input.count()) {
    await input.fill("访谈");
    await input.press("Enter");
  }
  await canvasAction("撤销");
  await canvasAction("重做");
  await nodeAction("关系箭头");
  await chooseOption(page.getByRole("dialog").getByRole("combobox"), "产品路线");
  await button("确定").click();
  const toolbar = page.getByRole("toolbar", { name: "导图工具栏" });
  const settings = page.getByRole("complementary", { name: "导图设置" });
  const closeSettings = () => settings.getByRole("button", { name: "关闭设置" }).click();
  await canvasAction("选择布局…");
  await chooseOption(settings.getByRole("combobox", {name:"连线样式"}), "直线");
  const endpointGap = await branch.evaluate(el => {
    const wrapper = el.closest(".me-wrapper");
    const path = wrapper.querySelector(".subLines path");
    const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
    const child = wrapper.querySelector(".me-children .me-tpc").getBoundingClientRect();
    return Math.min(Math.abs(end.x - child.left), Math.abs(end.x - child.right));
  });
  assert.ok(endpointGap <= 1, "sub-branch must meet its child, gap " + endpointGap);
  await settings.getByRole("button", { name: "组织结构图" }).click();
  const gap = settings.getByRole("spinbutton", { name: "水平间距", exact: true });
  await gap.fill("42");
  await gap.press("Enter");
  await page.waitForFunction(() => document.querySelector(".map-container").style.getPropertyValue("--main-gap-x") === "42px");
  await closeSettings();
  await canvasAction("选择主题…");
  await settings.getByRole("button", { name: "青绿", exact: true }).click();
  await settings.getByRole("button", { name: "应用", exact: true }).click();
  await closeSettings();
  await nodeAction("节点样式…");
  await chooseOption(settings.getByRole("combobox", {name:"形状"}), "胶囊");
  await closeSettings();
  assert.equal(await branch.getAttribute("data-mind-shape"), "pill");
  assert.equal(await branch.evaluate(el => getComputedStyle(el).borderTopColor), "rgb(181, 51, 73)");
  await nodeAction("添加图标…");
  for (const label of ["优先级 1", "进度 50%", "优先级 2"])
    await settings.getByRole("button", { name: label, exact: true }).click();
  await closeSettings();
  await toolbar.getByRole("button", { name: "撤销" }).click();
  const expanded = JSON.parse(await saveMap());
  assert.equal(expanded.arrows.length, 1);
  assert.equal(expanded.theme.name, "青绿");
  assert.equal(expanded.direction, 3);
  assert.equal(expanded.meta.wenoteAppearance.gapX, 42);
  assert.deepEqual(expanded.futureFormat, { retain: true });
  assert.deepEqual(expanded.meta.otherEditor, {version: 2});
  assert.deepEqual(expanded.nodeData.children[0].icons, ["★"]);
  assert.deepEqual(expanded.meta.wenoteAppearance.byNode.study.markers, ["priority-1", "progress-50"]);
  assert.equal(expanded.nodeData.children[0].children.length, 1);
  await branch.click();
  const clipboard = await branch.evaluateHandle(el => {
    const data = new DataTransfer();
    el.dispatchEvent(new ClipboardEvent("copy", {bubbles: true, clipboardData: data}));
    return data;
  });
  const rootTopic = page.locator('[data-nodeid="meroot"]');
  await rootTopic.click();
  await rootTopic.evaluate((el, data) => el.dispatchEvent(new ClipboardEvent("paste", {bubbles: true, clipboardData: data})), clipboard);
  await page.waitForFunction(() => document.querySelectorAll('.me-tpc [aria-label="优先级 1"]').length === 2);
  await toolbar.getByRole("button", {name:"撤销"}).click();
  await page.waitForFunction(() => document.querySelectorAll('.me-tpc [aria-label="优先级 1"]').length === 1);
  const [download] = await Promise.all([page.waitForEvent("download"), canvasAction("导出当前文件")]);
  assert.equal(download.suggestedFilename(), "路线.mind.json");
  const desktopViewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".phone-document-head").waitFor();
  await button("更多操作").click();
  await verifyDock(mapCanvas, true);
  await button("更多操作").click();
  await infoButton.click();
  await checkCanvasBounds();
  for (const name of ["撤销", "子主题", "更多", "主题"]) {
    const rect = await toolbar.getByRole("button", { name, exact: true }).boundingBox();
    assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= 390, name);
  }
  await toolbar.getByRole("button", { name: "主题", exact: true }).click();
  await settings.getByRole("tab", { name: "主题", selected: true }).waitFor();
  await settings.getByRole("tab", { name: "布局" }).click();
  await gap.fill("160");
  await gap.hover();
  for (const focused of [true, false]) {
    if (!focused) await gap.blur();
    const fits = await gap.evaluate(async (input) => {
      const control = input.closest(".mind-pixels");
      const animations = control.getAnimations({ subtree: true });
      await Promise.allSettled(animations.map((animation) => animation.finished));
      const style = getComputedStyle(input);
      const context = document.createElement("canvas").getContext("2d");
      context.font = style.font;
      const width = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return width >= context.measureText(input.value).width && input.value === "160";
    });
    assert.ok(fits, `the three-digit spacing must be visible in the narrow drawer (focused=${focused})`);
  }
  await gap.fill("42");
  await gap.press("Enter");
  await closeSettings();
  await page.setViewportSize(desktopViewport);
  await page
    .locator('.entry-row[data-library-path="路线.mind.json"]')
    .click({ button: "right" });
  const item = (name) => page.getByRole("menuitem", { name, exact: true });
  await item("新建").hover();
  await item("思维导图").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("名称").fill("第二张");
  await dialog.getByRole("button", { name: "创建", exact: true }).click();
  await page.locator(".me-tpc").filter({ hasText: "第二张" }).waitFor();
  await button("第二张.mind.json").waitFor();
  await button("引用.md").click();
  await button("打开分屏编辑").click();
  assert.match(await page.getByLabel("笔记源码").innerText(), /\[home\]: \/home/);
  await button("打开个人设置").click();
  await button("编辑与插件").click();
  await button("Markdown 设置").click();
  assert.deepEqual(await choiceLabels(page.getByLabel("默认打开模式")), modeNames);
  if (process.argv.includes("--android")) {
    await (
      await import("./native-android.mjs")
    ).verifyAndroid(origin, email, password);
    for (let i=0;i<50;i++) {
      const remote=await (await api(folder+'/'+map.file_id+'/content')).json();
      if (remote.nodeData.children[0].note==='手机草稿') break;
      assert.ok(i < 49,'Android map sync timed out'); await delay(200);
    }
    assert.match(await (await api(folder+'/'+md.file_id+'/content')).text(),/手机/);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Markdown modes, Wiki Link completion, native diagram save/reopen and JSON dispatch passed",
  );
} finally {
  await browser?.close();
  server.kill();
  if (server.exitCode === null) await once(server, "exit");
  await rm(temp, { recursive: true, force: true });
}
