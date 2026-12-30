import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { choose, labels } from "./choices.mjs";

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("Set WENOTE_TEST_ORIGIN to a disposable WeNote server");
const credentials = { email: randomUUID() + "@example.invalid", password: "vditor-markdown-test" };
let token = "";
async function api(path, method = "GET", body) {
  const result = await fetch(origin + "/api/v1/" + path, {
    method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  assert.ok(result.ok, await result.clone().text());
  return result;
}
await api("auth/register", "POST", credentials);
token = (await (await api("auth/login", "POST", credentials)).json()).access_token;
const vault = (await (await api("vaults", "POST", { name: "Markdown 编辑器" })).json()).id;
const files = `vaults/${vault}/files`;
const tables = [
  `| 序号 | 项目 | ${"详细说明".repeat(18)} |`,
  "| --- | --- | --- |",
  `| 1 | 客户端 | ${"完成编辑器的功能验证，检查表格内容是否完整。".repeat(4)} |`,
  `| 2 | 标识 | ${"LongIdentifier".repeat(12)} |`,
  `| 3 | 代码 | \`${"long_variable_name_".repeat(10)}\` |`,
  "",
  "| 序号 | 类型 | 开始 | 结束 | 进度 | 状态 | 负责 | 备注 |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  "| 1 | 复核 | 周一 | 周五 | 80% | 正常 | 陈 | 完成后同步 |",
];
const original = [
  "\uFEFF# 编辑练习", "", "**重点**", "", "- [ ] 草稿", "", "## 计划", "", "1. 准备", "   - 材料", "", "> 提醒", "",
  "### 具体安排与注意事项，检查长标题在窄屏上换行后是否仍与预览对齐", "", "#### 资料", "", "##### 备注", "", "###### 附录", "",
  ...tables, "", "```mermaid", "graph LR", "A --> B", "```", "", "末段",
].join("\r\n");
async function create(path, raw) {
  return (await (await api(files, "POST", { path, content: Buffer.from(raw).toString("base64") })).json()).file_id;
}
const id = await create("练习.md", original);
const otherId = await create("另一篇.md", "# 另一篇\n\n正文\n");
const content = async () => Buffer.from(await (await api(`${files}/${id}/content`)).arrayBuffer()).toString();
const browser = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : "chrome", executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1560, height: 894 }, colorScheme: "light" });
  page.setDefaultTimeout(7000);
  // The host checks its assistant catalog independently of the document.
  await page.addInitScript(() => {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");
    localStorage.setItem("wenote-codex-catalog-version", JSON.stringify({ day, version: "0.157.1" }));
  });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(origin).origin) errors.push(r.url());
  });
  page.on("response", r => {
    if (/\/(static|assets|dist)\//.test(r.url()) && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const click = name => button(name).click();
  const mode = async name => { await click("编辑模式"); await click(name); };
  const editorChoice = name => page.getByRole("radio", { name, exact: true });
  async function chooseEditor(name) {
    await click("打开个人设置");
    await click("编辑与插件");
    const group = page.getByRole("radiogroup", { name: "Markdown 编辑器" });
    assert.equal(await group.getByRole("radio").count(), 3);
    assert.equal(await button("Markdown 设置").count(), 1);
    assert.equal(await editorChoice(name).isChecked(), false);
    await editorChoice(name).check();
    assert.equal(await group.getByRole("radio", { checked: true }).count(), 1);
    assert.ok(await editorChoice(name).isChecked());
    await click("关闭个人设置");
  }
  await page.goto(origin);
  await page.getByLabel("邮箱").fill(credentials.email);
  await page.getByLabel("密码").fill(credentials.password);
  await click("登录");
  await click("练习.md");
  await page.locator(".ProseMirror h1").waitFor();
  assert.equal(await page.locator("#vditorLuteScript").count(), 0);
  await page.route("**/lute.min-*.js", route => route.abort(), { times: 1 });
  await chooseEditor("Vditor Markdown");
  await click("打开分屏编辑");
  const source = page.locator("textarea.vditor-sv");
  const preview = page.locator(".split-preview .reading");
  await page.getByLabel("笔记源码").waitFor();
  assert.ok(await source.isVisible(), "分屏左栏应使用 Vditor 的源码模式");
  await click("编辑模式");
  assert.deepEqual(await page.locator(".document-head .popup-list button").allTextContents(), ["所见即所得", "分屏编辑", "预览"]);
  await click("所见即所得");
  const ir = page.locator(".vditor-ir [contenteditable=true]");
  await ir.locator("h1").waitFor();
  assert.equal(await button("编辑模式").locator(".mode-name").innerText(), "所见即所得");
  const toolSelector = name => `.vditor-toolbar__item > button[data-type="${name}"]`;
  const tool = name => page.locator(toolSelector(name));
  const tipDisplay = name => tool(name).evaluate(el => getComputedStyle(el, "::after").display);
  // The label is a pseudo-element. Check its rendered box, including the shortcut and padding.
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send("DOM.getDocument");
  async function pseudoBox(selector, type) {
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
    const { node } = await cdp.send("DOM.describeNode", { nodeId });
    const pseudo = node.pseudoElements?.find(el => el.pseudoType === type);
    assert.ok(pseudo, `${selector}::${type} 应可见`);
    const { model } = await cdp.send("DOM.getBoxModel", { backendNodeId: pseudo.backendNodeId });
    return model;
  }
  async function checkTooltip(name) {
    const [left, top, right, , , bottom] = (await pseudoBox(toolSelector(name), "after")).border;
    const box = await page.locator(".vditor-document").boundingBox();
    assert.ok(top >= box.y && bottom <= box.y + box.height && left >= box.x && right <= box.x + box.width,
      `${name} 提示应完整显示在编辑区内，实际位置 ${left}, ${top}，编辑区左上角 ${box.x}, ${box.y}`);
  }
  for (const name of ["ordered-list", "headings", "picture", "wenote-theme"]) {
    await tool(name).hover();
    await checkTooltip(name);
  }
  await page.mouse.move(1, 1);
  await tool("list").focus();
  await page.keyboard.press("Tab");
  await checkTooltip("ordered-list");
  assert.match(await tool("ordered-list").evaluate(el => getComputedStyle(el, "::after").content), /有序列表 <.+>/);
  await tool("list").hover();
  await checkTooltip("list");
  assert.equal(await tipDisplay("ordered-list"), "none", "鼠标移到相邻按钮时不应叠加焦点提示");
  await page.mouse.move(1, 1);
  await checkTooltip("ordered-list");
  for (const key of ["7", "8"]) {
    await ir.press(`ControlOrMeta+Alt+${key}`);
    assert.ok(await ir.isVisible(), `快捷键 ${key} 应保留当前编辑区`);
  }
  for (const selector of ["strong", "table td", "input[type=checkbox]", "pre code"]) await ir.locator(selector).first().waitFor();
  async function checkTableWidths() {
    const overflow = await ir.evaluate(editor => {
      const right = editor.querySelector("p").getBoundingClientRect().right;
      const excess = el => el.scrollWidth - el.clientWidth;
      return {
        editor: excess(editor),
        tables: Array.from(editor.querySelectorAll("table"), table => Math.max(
          table.getBoundingClientRect().right - right, excess(table), ...Array.from(table.querySelectorAll("th, td"), excess),
        )),
      };
    });
    assert.ok(overflow.editor <= 1, "表格不应撑宽编辑区");
    assert.equal(overflow.tables.length, 2);
    overflow.tables.forEach((px, i) => assert.ok(px <= 1, `所见即所得中第 ${i + 1} 张表格横向溢出 ${px}px`));
  }
  await checkTableWidths();
  const cells = ir.locator("table td");
  await cells.first().click();
  await page.keyboard.press("Tab");
  assert.ok(await cells.nth(1).evaluate(el => el.contains(getSelection().anchorNode)), "表格 Tab 应移动到下一格");
  const task = ir.locator('input[type="checkbox"]');
  await task.click();
  await button("保存").waitFor();
  await task.click();
  await button("已保存").waitFor();
  await ir.press("ControlOrMeta+f");
  const findBar = page.getByRole("search", { name: "笔记内查找" });
  await findBar.getByRole("textbox").fill("末段");
  await findBar.getByText("1/1", { exact: true }).waitFor();
  await findBar.getByRole("textbox").press("Escape");
  await findBar.waitFor({ state: "hidden" });
  await click("更多格式");
  const menu = page.locator(".vditor-toolbar .vditor-hint:visible");
  await menu.waitFor();
  assert.equal(await tipDisplay("more"), "none", "菜单打开时应收起提示");
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  const cornerAlpha = image => image.evaluate(async el => {
    await el.decode();
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.drawImage(el, 0, 0);
    return ctx.getImageData(0, 0, 1, 1).data[3];
  });
  assert.equal(await cornerAlpha(ir.locator("img.diagram")), 0, "内嵌图表应使用透明画布");
  const prose = ir.locator("p").first();
  const leading = el => parseFloat(getComputedStyle(el).lineHeight);
  const normal = await prose.evaluate(leading);
  const editor = page.locator(".markdown-workbench > .document-mode");
  const surface = el => getComputedStyle(el).backgroundColor;
  const paper = await editor.evaluate(surface);
  await click("正文样式");
  await click("书刊");
  assert.equal(await editor.evaluate(surface), paper);
  assert.ok(await prose.evaluate(leading) > normal);
  assert.notEqual(await ir.locator("h1").evaluate(el => getComputedStyle(el).borderInlineStartWidth), "0px");
  await click("取消");
  await mode("分屏编辑");
  await source.waitFor();
  const clean = original.slice(1).replaceAll("\r\n", "\n");
  assert.equal(await source.inputValue(), clean);
  assert.equal(await page.locator(".vditor-lines > div").count(), clean.split("\n").length, "源码行号应随原文显示");
  await preview.locator("h1").filter({ hasText: "编辑练习" }).waitFor();
  await click("正文样式"); await click("开发者");
  assert.equal(await source.evaluate(surface), paper);
  assert.equal(await preview.evaluate(surface), paper);
  assert.notEqual(await preview.locator("h1").evaluate(el => getComputedStyle(el).borderBottomWidth), "0px");
  await click("取消");
  await preview.getByRole("checkbox").click();
  assert.equal(await source.inputValue(), clean.replace("[ ]", "[x]"));
  await preview.getByRole("checkbox", { checked: true }).click();
  await button("已保存").waitFor();
  assert.equal(await source.inputValue(), clean);
  await source.press("ControlOrMeta+f");
  await findBar.getByRole("textbox").fill("末段");
  await findBar.getByText("1/1", { exact: true }).waitFor();
  await findBar.getByRole("textbox").press("Escape");
  const divider = page.getByRole("separator", { name: "调整分屏比例" });
  await divider.press("ArrowRight");
  assert.equal(await divider.getAttribute("aria-valuenow"), "55");
  await divider.press("ArrowLeft");
  await mode("预览");
  await page.locator(".reading img.diagram").first().waitFor();
  assert.equal(await cornerAlpha(page.locator(".reading img.diagram").first()), 0);
  assert.equal(await button("已保存").isDisabled(), true);
  assert.equal(await content(), original);
  const headingTags = ["h1", "h2", "h3", "h4", "h5", "h6"];
  async function textInsets(pane) {
    const viewport = page.viewportSize();
    const insets = {};
    for (const width of [390, 640, 1040, viewport.width]) {
      await page.setViewportSize({ ...viewport, width });
      await page.locator(width <= 720 ? ".layout.android-phone" : ".layout:not(.android-phone)").waitFor();
      const { left, pageInset, labels, firstLines, ...body } = await pane.evaluate((root, tags) => {
        const left = root.closest(".document-mode").getBoundingClientRect().left;
        const offset = el => el.getBoundingClientRect().left - left;
        // Measure the first visible character, including theme padding and list indentation.
        const textStart = selector => {
          const node = Array.from(root.querySelector(selector).childNodes)
            .find(child => child.nodeType === Node.TEXT_NODE && child.data.trim());
          const range = document.createRange();
          const start = node.data.search(/\S/);
          range.setStart(node, start);
          range.setEnd(node, start + 1);
          return offset(range);
        };
        const headings = tags.map(tag => root.querySelector(tag));
        return {
          left, pageInset: parseFloat(getComputedStyle(root.closest(".layout")).getPropertyValue("--reading-inset")),
          titles: tags.map(textStart), paragraph: textStart(":scope > p:last-of-type"),
          labels: headings.map(el => getComputedStyle(el, "::before").content),
          firstLines: headings.map(el => el.getBoundingClientRect().top + parseFloat(getComputedStyle(el).lineHeight) / 2),
          headingSizes: headings.slice(0, 3).map(el => getComputedStyle(el).fontSize),
          font: getComputedStyle(root).fontFamily,
          checkbox: offset(root.querySelector('input[type="checkbox"]')), task: textStart("ul > li"),
          ordered: textStart("ol > li"), nested: textStart("ol ul > li"), quote: textStart("blockquote > p"),
        };
      }, headingTags);
      assert.deepEqual(labels, headingTags.map(tag => pane === ir ? `"${tag.toUpperCase()}"` : "none"),
        `${width}px 下所见即所得显示 H1 至 H6，预览保留原始标题`);
      if (pane === ir) {
        for (const [i, tag] of headingTags.entries()) {
          const [start, top, end, , , bottom] = (await pseudoBox(`.vditor-ir .vditor-reset > ${tag}`, "before")).content;
          assert.ok(top < firstLines[i] && firstLines[i] < bottom, `${width}px 下 ${tag} 标记应跟随标题首行`);
          assert.ok(Math.abs(start - left - pageInset) <= 1,
            `${width}px 下 ${tag} 应保留原预览的 ${pageInset}px 页边距，实际距左边 ${start - left}px`);
          assert.ok(start < end && end + 6 <= left + body.paragraph,
            `${width}px 下 ${tag} 标记和正文应分列并留出间隔，实际间隔 ${left + body.paragraph - end}px`);
        }
      }
      insets[width] = body;
    }
    return insets;
  }
  const readingInsets = await textInsets(page.locator(".mode-read > .vditor-reading"));
  await mode("所见即所得");
  await ir.locator("h1").waitFor();
  assert.deepEqual(await textInsets(ir), readingInsets, "层级标记不应挤动标题文字，标题、正文、列表和引用的起点均应与预览一致");
  await ir.getByText("末段", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("追加");
  const saved = page.waitForResponse(r => r.request().method() === "PUT" && r.url().endsWith(`/${id}/content`));
  await page.keyboard.press("ControlOrMeta+s");
  assert.ok((await saved).ok());
  await button("已保存").waitFor();
  assert.equal(await content(), original + "追加");
  await ir.press("ControlOrMeta+Alt+9");
  await source.waitFor();
  await mode("所见即所得");
  await ir.getByText("末段追加").click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("草稿");
  await button("保存").waitFor();
  const color = () => ir.evaluate(el => getComputedStyle(el).color);
  const light = await color();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => document.documentElement.dataset.colorScheme === "dark");
  assert.notEqual(await color(), light);
  await ir.getByText("末段追加草稿").waitFor();
  const tableSurface = await ir.locator("tbody tr").first().evaluate(el => getComputedStyle(el).backgroundColor);
  assert.notEqual(tableSurface, "rgb(250, 251, 252)", "深色表格应沿用正文底色");
  await page.setViewportSize({ width: 390, height: 844 });
  await checkTableWidths();
  const bar = await page.locator(".vditor-toolbar").boundingBox();
  assert.ok(bar && bar.height <= 108 && bar.width <= 390, "窄屏工具栏最多两行");
  for (const name of ["headings", "ordered-list", "link", "wenote-theme"]) {
    await tool(name).hover();
    await checkTooltip(name);
  }
  await cdp.detach();
  await page.setViewportSize({ width: 320, height: 844 });
  await checkTableWidths();
  await page.setViewportSize({ width: 1560, height: 894 });
  await click("保存");
  await button("已保存").waitFor();
  const blank = await create("空白.md", "");
  await page.goto(`${origin}/?vault=${vault}&note=${blank}`);
  await ir.click();
  await page.keyboard.insertText("新的笔记");
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
  await page.locator('.vditor-toolbar [data-type="bold"]').click();
  await ir.locator("strong").filter({ hasText: "新的笔记" }).waitFor();
  await click("保存");
  await button("已保存").waitFor();
  const savedBlank = Buffer.from(await (await api(`${files}/${blank}/content`)).arrayBuffer()).toString();
  assert.equal(savedBlank.trim(), "**新的笔记**");

  const tabId = await create("缩进.md", "正文\n\n下一段");
  await page.goto(`${origin}/?vault=${vault}&note=${tabId}`);
  await ir.getByText("正文", { exact: true }).evaluate(el => window.getSelection().collapse(el.firstChild, 1));
  await page.keyboard.press("Tab");
  assert.ok(await ir.evaluate(el => document.activeElement === el), "Tab 应保留正文焦点");
  await mode("分屏编辑");
  await source.waitFor();
  const irText = "正    文\n\n下一段";
  assert.equal(await source.inputValue(), irText);
  await source.focus();
  await source.evaluate(el => {
    const start = el.value.indexOf("下一段");
    el.setSelectionRange(start, start);
  });
  await page.keyboard.press("Tab");
  assert.ok(await source.evaluate(el => document.activeElement === el), "Tab 应保留源码焦点");
  assert.equal(await source.inputValue(), "正    文\n\n    下一段");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await source.inputValue(), irText);
  await page.keyboard.press("Tab");
  await page.keyboard.insertText("接着写");
  const indented = "正    文\n\n    接着写下一段";
  assert.equal(await source.inputValue(), indented);
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${tabId}/content`)).arrayBuffer()).toString(), indented);
  await mode("所见即所得");
  await ir.waitFor();

  const paragraphId = await create("段落缩进.md", "");
  const paragraphURL = `${origin}/?vault=${vault}&note=${paragraphId}`;
  await page.goto(paragraphURL);
  await ir.click();
  await page.keyboard.press("Tab");
  await page.keyboard.insertText("开头");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("第二段");
  await ir.getByText("第二段", { exact: true }).evaluate(el => window.getSelection().collapse(el.firstChild, 0));
  await page.keyboard.press("Tab");
  await page.keyboard.insertText("这是");
  const paragraphs = ["\u3000\u3000开头", "\u3000\u3000这是第二段"];
  assert.deepEqual(await ir.locator(":scope > p").allTextContents(), paragraphs, "空笔记和已有段落的首行缩进应保留为正文");
  await mode("分屏编辑");
  await source.waitFor();
  assert.equal(await source.inputValue(), paragraphs.join("\n") + "\n");
  await click("保存");
  await button("已保存").waitFor();
  await mode("所见即所得");
  await page.goto(paragraphURL);
  await ir.locator("p").first().waitFor();
  assert.equal((await ir.locator(":scope > p").allTextContents()).join("\n"), paragraphs.join("\n"));

  const wikiSource = [
    "# 双链测试", "请看 [[旅行清单]]，还有 [[旅行清单|出行准备]]。", "`[[行内代码]]`",
    "```text\n[[代码示例]]\n```", "[普通链接](旅行清单.md)", "末段",
  ].join("\n\n");
  const wikiId = await create("双链.md", wikiSource);
  await create("旅行清单.md", "# 旅行清单\n\n出发\n");
  const wikiURL = `${origin}/?vault=${vault}&note=${wikiId}`;
  const link = name => ir.getByRole("link", { name, exact: true });
  await page.goto(wikiURL);
  await ir.locator("h1").filter({ hasText: "双链测试" }).waitFor();
  assert.equal(await link("旅行清单").count(), 1, "所见即所得应把 [[旅行清单]] 渲染为可打开的双链");
  await link("出行准备").waitFor();
  assert.ok(await link("出行准备").evaluate(el => [el.previousElementSibling, el.nextElementSibling]
    .every(marker => marker.getBoundingClientRect().width === 0)), "未编辑时只显示双链别名");
  assert.equal(await ir.locator("code").getByRole("link").count(), 0);
  for (const text of ["[[行内代码]]", "[[代码示例]]"]) await ir.locator("code").filter({ hasText: text }).first().waitFor();
  await link("旅行清单").click();
  await ir.locator("h1").filter({ hasText: "旅行清单" }).waitFor();
  await click("双链.md");
  await link("出行准备").evaluate(el => window.getSelection().collapse(el.firstChild, 1));
  await page.keyboard.press("ArrowRight");
  await page.keyboard.insertText("前");
  await ir.getByText("末段", { exact: true }).click();
  assert.equal(await link("出行前准备").count(), 1, "修改别名后双链仍然可用");
  await page.keyboard.press("End");
  await page.keyboard.type(" [[");
  await page.keyboard.insertText("旅行清单|新链接");
  await page.keyboard.type("]]");
  await link("新链接").waitFor();
  await page.keyboard.insertText("继续");
  const editedWiki = wikiSource.replace("出行准备", "出行前准备") + " [[旅行清单|新链接]]继续";
  await mode("分屏编辑");
  await source.waitFor();
  assert.equal(await source.inputValue(), editedWiki);
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${wikiId}/content`)).arrayBuffer()).toString(), editedWiki);
  await mode("所见即所得");
  await page.goto(wikiURL);
  await link("出行前准备").focus();
  await page.keyboard.press("Tab");
  assert.ok(await link("新链接").evaluate(el => document.activeElement === el));
  await page.keyboard.press("Enter");
  await ir.locator("h1").filter({ hasText: "旅行清单" }).waitFor();
  await click("双链.md");
  await link("出行前准备").click();
  await ir.locator("h1").filter({ hasText: "旅行清单" }).waitFor();
  await click("双链.md");
  await ir.getByText("普通链接", { exact: true }).click();
  await ir.locator("h1").filter({ hasText: "旅行清单" }).waitFor();

  const moreText = "\n\n下一段".repeat(32);
  const completionId = await create("选择文档.md", "# 选择文档\n\n正文\n\n待补]]后文\n\n`示例`" + moreText);
  await create("资料/旅行指南.md", "# 旅行指南");
  const completionURL = `${origin}/?vault=${vault}&note=${completionId}`;
  const menuWiki = page.getByRole("listbox", { name: "选择笔记" });
  const selectedWiki = menuWiki.getByRole("option", { selected: true });
  await page.goto(completionURL);
  // End can also scroll to the bottom of a long document on macOS.
  await ir.getByText("正文", { exact: true }).evaluate(el => window.getSelection().collapse(el.firstChild, 2));
  await page.keyboard.type("[[");
  await menuWiki.waitFor();
  await menuWiki.getByRole("option", { name: /旅行清单.md/ }).waitFor();
  const firstWiki = await selectedWiki.innerText();
  await page.keyboard.press("ArrowDown");
  assert.notEqual(await selectedWiki.innerText(), firstWiki);
  await page.keyboard.press("ArrowUp");
  assert.equal(await selectedWiki.innerText(), firstWiki);
  await page.keyboard.press("Escape");
  await menuWiki.waitFor({ state: "hidden" });
  await ir.getByText("正文[[", { exact: true }).waitFor();
  await page.keyboard.insertText("旅行清");
  await menuWiki.waitFor();
  assert.equal(await menuWiki.getByRole("option").count(), 1);
  const beforeScroll = await menuWiki.boundingBox();
  await ir.evaluate(el => el.scrollTop = 30);
  await page.waitForFunction(y => document.querySelector('[role="listbox"][aria-label="选择笔记"]')?.getBoundingClientRect().top < y - 20, beforeScroll.y);
  await ir.evaluate(el => el.scrollTop = 500);
  await menuWiki.waitFor({ state: "hidden" });
  await ir.evaluate(el => el.scrollTop = 0);
  await page.keyboard.insertText("单");
  await menuWiki.waitFor();
  await page.keyboard.press("Enter");
  await menuWiki.waitFor({ state: "hidden" });
  await link("旅行清单").waitFor();
  await page.keyboard.insertText("继续");
  await ir.getByText("待补]]后文").evaluate(el => window.getSelection().collapse(el.firstChild, 2));
  await page.keyboard.type("[[");
  await menuWiki.getByRole("option", { name: /旅行指南.md.*资料/ }).click();
  await menuWiki.waitFor({ state: "hidden" });
  await ir.locator("code").filter({ hasText: "示例" }).evaluate(el => window.getSelection().collapse(el.firstChild, 1));
  await page.keyboard.type("[[");
  assert.equal(await menuWiki.count(), 0, "代码内不弹出双链菜单");
  await mode("分屏编辑");
  await source.waitFor();
  const completed = "# 选择文档\n\n正文[[旅行清单]]继续\n\n待补[[资料/旅行指南]]后文\n\n`示[[例`" + moreText;
  assert.equal(await source.inputValue(), completed);
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${completionId}/content`)).arrayBuffer()).toString(), completed);
  await mode("所见即所得");
  await page.goto(completionURL);
  await link("资料/旅行指南").click();
  await ir.locator("h1").filter({ hasText: "旅行指南" }).waitFor();

  const renderText = [
    "# 本地渲染", "行内 $x+y$，保留 `$literal$`。", "$$\ns = v \\times t\n$$",
    "```mermaid\nflowchart LR\nA[渡口] --> B[灯塔]\n```", "```js\nconst count = 42;\n```", "结束",
  ].join("\n\n");
  const renderId = await create("本地渲染.md", renderText);
  const renderURL = `${origin}/?vault=${vault}&note=${renderId}`;
  await page.goto(renderURL);
  await ir.locator("h1").filter({ hasText: "本地渲染" }).waitFor();
  const inline = ir.locator("span.vditor-ir__preview .katex");
  const formula = ir.locator(".katex-display");
  const diagram = ir.locator("img.diagram");
  const keyword = ir.locator(".vditor-ir__preview .md-keyword");
  async function checkRendered() {
    await inline.waitFor();
    await formula.waitFor();
    await diagram.waitFor();
    await page.waitForFunction(() => document.querySelector(".vditor-ir img.diagram")?.naturalWidth > 0);
    assert.equal(await keyword.innerText(), "const");
    assert.equal(await ir.locator(".katex").count(), 2);
    await ir.locator("code").filter({ hasText: "$literal$" }).waitFor();
  }
  await checkRendered();
  await button("已保存").waitFor();
  for (const rendered of [formula, diagram]) {
    assert.equal(await rendered.evaluate(el => getComputedStyle(el.closest(".vditor-ir__preview")).backgroundColor), "rgba(0, 0, 0, 0)");
  }
  const initialDiagram = await diagram.getAttribute("src");
  assert.match(initialDiagram, /^blob:/);
  await ir.press("ControlOrMeta+f");
  await findBar.getByRole("textbox").fill("count");
  await findBar.getByText("1/1", { exact: true }).waitFor();
  await findBar.getByRole("textbox").press("Escape");
  await keyword.click();
  const jsCode = ir.locator("pre.vditor-ir__marker > code.language-js");
  assert.ok(await jsCode.evaluate(el => el.contains(getSelection().anchorNode)));
  assert.ok(await keyword.isHidden(), "编辑代码时不要重复显示高亮副本");
  await jsCode.evaluate(el => getSelection().collapse(el.firstChild, el.firstChild.data.indexOf("42")));
  await page.keyboard.insertText("1");
  await ir.getByText("结束", { exact: true }).click();
  await ir.locator(".md-literal").filter({ hasText: "142" }).waitFor();
  await inline.locator(".mord").first().click();
  const inlineCode = ir.locator('code[data-type="math-inline"]');
  assert.ok(await inlineCode.evaluate(el => el.contains(getSelection().anchorNode)));
  await inlineCode.evaluate(el => getSelection().collapse(el.firstChild, 1));
  await page.keyboard.insertText("^2");
  await ir.getByText("结束", { exact: true }).click();
  await inline.locator(".katex-html").filter({ hasText: "2" }).waitFor();
  await formula.click();
  const mathCode = ir.locator('code[data-type="math-block"]');
  await mathCode.waitFor();
  assert.ok(await mathCode.evaluate(el => el.contains(getSelection().anchorNode)), "点击公式应进入源码编辑");
  await mathCode.evaluate(el => getSelection().collapse(el.firstChild, el.firstChild.length));
  await page.keyboard.insertText(" + 1");
  await ir.getByText("结束", { exact: true }).click();
  await formula.locator(".katex-html").filter({ hasText: "1" }).waitFor();
  assert.equal(await diagram.getAttribute("src"), initialDiagram, "编辑其他段落不应重绘图表");
  await diagram.click();
  const chartCode = ir.locator('pre.vditor-ir__marker > code.language-mermaid');
  assert.ok(await chartCode.evaluate(el => el.contains(getSelection().anchorNode)), "点击图表应进入源码编辑");
  await chartCode.evaluate(el => {
    getSelection().collapse(el.firstChild, el.firstChild.data.indexOf("灯塔"));
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "白色");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  });
  await ir.getByText("结束", { exact: true }).click();
  await checkRendered();
  assert.notEqual(await diagram.getAttribute("src"), initialDiagram, "修改图表后应重绘");
  await mode("分屏编辑");
  await source.waitFor();
  const editedRender = renderText.replace("times t", "times t + 1").replace("灯塔", "白色灯塔")
    .replace("x+y", "x^2+y").replace("42", "142");
  assert.equal(await source.inputValue(), editedRender);
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${renderId}/content`)).arrayBuffer()).toString(), editedRender);
  await mode("所见即所得");
  await page.goto(renderURL);
  await checkRendered();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await ir.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "暗色窄屏的公式、图表和代码不应撑宽正文");
  await page.setViewportSize({ width: 1560, height: 894 });

  async function checkPreviewCenter() {
    const pane = page.locator(".vditor-reading");
    await pane.locator("img.diagram").waitFor();
    const offsets = await pane.evaluate(async root => {
      const image = root.querySelector("img.diagram");
      await image.decode();
      await document.fonts.ready;
      const center = rect => (rect.left + rect.right) / 2;
      const column = root.querySelector("p").getBoundingClientRect();
      // The KaTeX wrapper fills the entire column. Measure the equation itself.
      const equation = document.createRange();
      equation.selectNodeContents(root.querySelector(".katex-display .katex-html"));
      const diagram = image.getBoundingClientRect();
      return {
        formula: center(equation.getBoundingClientRect()) - center(column),
        diagram: center(diagram) - center(column),
        fits: diagram.width > 0 && diagram.width <= column.width + 1,
      };
    });
    assert.ok(Math.abs(offsets.formula) < 1, `块级公式偏离正文中心 ${offsets.formula}px`);
    assert.ok(Math.abs(offsets.diagram) < 1, `Mermaid 图表偏离正文中心 ${offsets.diagram}px`);
    assert.ok(offsets.fits, "图表应适应预览宽度");
  }
  await mode("预览");
  await checkPreviewCenter();
  await page.getByRole("button", { name: "全屏查看 Mermaid 图表" }).click();
  await click("关闭查看器");
  await mode("分屏编辑");
  await divider.press("ArrowLeft");
  await checkPreviewCenter();
  await divider.press("ArrowRight");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.split-editor[data-stacked="true"]').waitFor();
  await checkPreviewCenter();
  await page.setViewportSize({ width: 1560, height: 894 });
  await mode("所见即所得");
  await checkRendered();

  const invalidText = "# 修正示例\n\n不完整 $\\frac{12$\n\n```mermaid\ninvalid\n```\n\n末段";
  const invalidId = await create("修正示例.md", invalidText);
  await page.goto(`${origin}/?vault=${vault}&note=${invalidId}`);
  await ir.locator(".katex-error").waitFor();
  await ir.getByRole("status").filter({ hasText: "无法绘制 Mermaid 图表" }).click();
  await chartCode.evaluate(el => getSelection().setBaseAndExtent(el.firstChild, 0, el.firstChild, 7));
  await page.keyboard.insertText("graph LR\nA --> B");
  await ir.getByText("末段", { exact: true }).click();
  await diagram.waitFor();
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${invalidId}/content`)).arrayBuffer()).toString(),
    invalidText.replace("invalid", "graph LR\nA --> B"));

  await click("另一篇.md");
  await ir.locator("h1").filter({ hasText: "另一篇" }).waitFor();
  await ir.getByText("正文", { exact: true }).click();
  await page.keyboard.press("End");
  const chooser = page.waitForEvent("filechooser");
  await click("插入图片");
  await (await chooser).setFiles({
    name: "图片.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aQAAAABJRU5ErkJggg==", "base64"),
  });
  const imageLoaded = () => page.waitForFunction(() => {
    const img = document.querySelector('.vditor-ir img[alt="图片.png"]');
    return img?.currentSrc.startsWith("blob:") && img.naturalWidth === 1;
  });
  await imageLoaded();
  await click("保存");
  await button("已保存").waitFor();
  const imageSource = Buffer.from(await (await api(`${files}/${otherId}/content`)).arrayBuffer()).toString();
  assert.match(imageSource, /正文[\s\S]*!\[图片\.png\]\(https?:\/\/[^)]+\/assets\//);
  assert.doesNotMatch(imageSource, /blob:|data:image/);
  await mode("分屏编辑");
  await source.waitFor();
  await preview.locator('img[alt="图片.png"]').waitFor();
  await mode("所见即所得");
  await imageLoaded();
  await ir.locator("h1").click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("改");
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${otherId}/content`)).arrayBuffer()).toString(), imageSource.replace("另一篇", "另一篇改"));
  assert.deepEqual(errors, []);
  await mode("分屏编辑");
  const demo = "# 分屏验证\n\n==高亮== [[练习|回到练习]] $x+y$\n\n`[[代码]]`\n\n末尾";
  await source.fill("# 临时笔记\n\n```text\n- [ ] 代码中的示例\n```\n\n- [ ] 实际任务");
  await preview.getByRole("checkbox").click();
  assert.match(await source.inputValue(), /- \[ \] 代码中的示例[\s\S]*- \[x\] 实际任务/);
  await source.fill(demo);
  await preview.locator("mark").getByText("高亮").waitFor();
  await preview.locator(".katex").first().waitFor();
  assert.equal(await preview.locator("code").innerText(), "[[代码]]");
  await source.evaluate(el => el.setSelectionRange(el.value.length - 2, el.value.length));
  await page.locator(".markdown-toolbar").getByRole("button", {name:"加粗", exact:true}).click();
  await preview.locator("strong").filter({hasText:"末尾"}).waitFor();
  const formatted = demo.replace("末尾", "**末尾**");
  assert.equal(await source.inputValue(), formatted);
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${otherId}/content`)).arrayBuffer()).toString(), formatted);
  await page.setViewportSize({width:390, height:844});
  await page.locator('.split-editor[data-stacked="true"]').waitFor();
  assert.ok((await source.boundingBox()).height > 60);
  await page.setViewportSize({width:1560, height:894});
  const long = Array.from({length:80}, (_, n) => `## 段落 ${n}\n\n正文 ${n}`).join("\n\n");
  await source.fill(long);
  await preview.getByText("正文 79", {exact:true}).waitFor();
  // Pasting scrolls the textarea before the deferred preview has a scroll range.
  await page.waitForFunction(() => document.querySelector(".split-preview").scrollTop > 100);
  await page.locator(".split-preview").evaluate(el => el.scrollTop = 0);
  await page.waitForFunction(() => document.querySelector("textarea.vditor-sv").scrollTop === 0);
  await click("同步滚动");
  await source.evaluate(el => el.scrollTop = el.scrollHeight / 2);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.equal(await page.locator(".split-preview").evaluate(el => el.scrollTop), 0);
  await click("同步滚动");
  await page.waitForFunction(() => document.querySelector(".split-preview").scrollTop > 100);
  await source.fill(formatted);
  await button("已保存").waitFor();
  await mode("预览");
  const reading = page.locator(".mode-read > .reading");
  await reading.locator("mark").getByText("高亮").waitFor();
  await reading.locator(".katex").first().waitFor();
  await page.goto(`${origin}/?vault=${vault}&note=${otherId}`);
  await reading.locator("mark").getByText("高亮").waitFor();
  await reading.locator("strong").filter({hasText:"末尾"}).waitFor();
  await click("查找");
  await findBar.getByRole("textbox").fill("高亮");
  await findBar.getByText("1/1", { exact: true }).waitFor();
  await findBar.getByRole("textbox").press("Escape");
  await page.evaluate(key => {
    const setting = "wenote-note-modes-v1";
    const modes = JSON.parse(localStorage.getItem(setting) || "{}");
    localStorage.setItem(setting, JSON.stringify({ ...modes, [key]: "wysiwyg" }));
  }, `${vault}:${id}`);
  await reading.getByRole("link", {name:"回到练习"}).click();
  await ir.getByText("末段追加草稿").waitFor();
  await ir.getByText("末段追加草稿").click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("未保存");
  await chooseEditor("Markdown");
  // The active draft must stay with its editor until it is saved or discarded.
  await ir.getByText("末段追加草稿未保存").waitFor();
  page.once("dialog", dialog => dialog.accept());
  await page.goto(`${origin}/?vault=${vault}&note=${id}`);
  await button("恢复到编辑器").waitFor();
  await click("恢复到编辑器");
  const builtin = page.getByLabel("笔记源码");
  await builtin.waitFor();
  assert.match(await builtin.innerText(), /末段追加草稿未保存/);
  assert.equal(await content(), original + "追加草稿");
  await click("保存");
  await button("已保存").waitFor();
  await click("空白.md");
  await page.locator(".ProseMirror strong").filter({ hasText: "新的笔记" }).waitFor();
  await click("练习.md");
  await page.locator(".ProseMirror").getByText("末段追加草稿").waitFor();
  assert.equal(await content(), original + "追加草稿未保存");
  // A switch with a clean note should reopen it in the corresponding mode.
  await mode("分屏编辑");
  await chooseEditor("Vditor Markdown");
  await source.waitFor();
  await page.reload();
  await source.waitFor();
  await click("打开个人设置");
  await click("编辑与插件");
  assert.ok(await editorChoice("Vditor Markdown").isChecked());
  await click("Markdown 设置");
  const shared = page.getByRole("dialog", { name: "Markdown 设置", exact: true });
  const preferred = shared.getByRole("combobox", { name: "默认打开模式" });
  assert.deepEqual(await labels(preferred), ["所见即所得", "分屏编辑", "预览"]);
  async function saveChoice(combo, option) {
    const response = page.waitForResponse(r => r.url().endsWith("/me/plugin-settings/com.wenote.md") && r.request().method() === "PUT");
    await choose(combo, option);
    assert.equal((await response).status(), 204);
  }
  await saveChoice(preferred, "预览");
  await saveChoice(shared.getByRole("combobox", { name: "正文字号" }), "大");
  await click("关闭 Markdown 设置");
  await click("关闭个人设置");
  const fresh = await create("共用设置.md", "# 共用设置");
  await page.goto(`${origin}/?vault=${vault}&note=${fresh}`);
  await page.locator('.mode-read[data-markdown-font-size="large"] .vditor-reading h1').waitFor();
  await chooseEditor("Markdown");
  await page.locator('.mode-read[data-markdown-font-size="large"] .reading:not(.vditor-reading) h1').waitFor();
  await click("打开个人设置");
  await click("编辑与插件");
  await click("Markdown 设置");
  assert.deepEqual(await labels(preferred, true), ["预览"]);
  await saveChoice(preferred, "可视化编辑");
  await click("关闭 Markdown 设置");
  await editorChoice("Vditor Markdown").check();
  await click("Markdown 设置");
  assert.deepEqual(await labels(preferred, true), ["所见即所得"]);
  await click("关闭 Markdown 设置");
  await click("关闭个人设置");
  await ir.locator("h1").waitFor();
  const prefs = (await (await api("me/plugin-settings")).json()).plugins;
  assert.equal(prefs["com.wenote.md"].defaultMode, "crepe");
  assert.equal(prefs["com.wenote.md"].fontSize, "large");
  assert.equal(prefs["com.wenote.vditor"], undefined);
  assert.deepEqual(errors, []);
  console.log("Vditor Markdown 加载回退、三种模式、工具栏提示、Tab 缩进、公式图表和代码高亮、双链和文档补全、快捷键和旧偏好、编辑与原文、查找、正文样式、图片、草稿恢复、互斥选择和共用设置通过");
} finally { await browser.close(); }
