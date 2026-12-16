import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { PNG } from "playwright-core/lib/utilsBundle";

// Sample the painted selection. Its DOM rectangle exists even when an opaque line hides it.
async function checkHighlightColors(page, marker, text = marker) {
  await marker.waitFor();
  const box = await marker.boundingBox();
  const x = Math.ceil(box.x), y = Math.ceil(box.y);
  const width = Math.floor(box.x + box.width) - x, height = Math.floor(box.y + box.height) - y;
  // The extra 60px extend past the short task label into the unselected part of the line.
  const image = PNG.sync.read(await page.screenshot({ clip: { x, y, width: width + 60, height }, scale: "css" }));
  const pixel = (col, row) => image.data.readUIntBE(4 * (row * image.width + col), 3);
  const colors = new Map();
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const rgb = pixel(col, row);
      colors.set(rgb, (colors.get(rgb) ?? 0) + 1);
    }
  }
  const [selected] = [...colors].sort((a, b) => b[1] - a[1])[0];
  const rowColor = pixel(image.width - 1, Math.floor(height / 2));
  const rgb = (color) => [color >> 16, (color >> 8) & 255, color & 255];
  const ink = await text.evaluate(el => getComputedStyle(el).color.match(/\d+/g).map(Number));
  function luminance(channels) {
    const [r, g, b] = channels.map(n => n / 255)
      .map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  }
  function contrast(a, b) {
    const [low, high] = [luminance(a), luminance(b)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  }
  assert.ok(contrast(rgb(selected), rgb(rowColor)) >= 1.4,
    `selection #${selected.toString(16)} on row #${rowColor.toString(16)}`);
  assert.ok(contrast(ink, rgb(selected)) >= 4.5, `text ${ink} on selection #${selected.toString(16)}`);
}

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("Set WENOTE_TEST_ORIGIN to a disposable instance");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const credentials = { email: `${randomUUID()}@example.invalid`, password: "note-find-test" };
  let token = "";
  async function post(path, body) {
    const response = await fetch(`${origin}/api/v1/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    assert.ok(response.ok, await response.clone().text());
    return response.json();
  }
  await post("auth/register", credentials);
  token = (await post("auth/login", credentials)).access_token;
  const { id } = await post("vaults", { name: "笔记内查找" });
  const mind = {
    nodeData: {
      id: "root",
      topic: "根预算",
      children: [
        {
          id: "a",
          topic: "甲",
          expanded: false,
          children: [
            { id: "a1", topic: "备注节点", note: "预算，预算", tags: ["标签", { text: "示例标签" }] },
          ],
        },
        { id: "b", topic: "乙", expanded: false, children: [{ id: "b1", topic: "乙预算" }] },
        { id: "c", topic: "丙", expanded: false, children: [{ id: "c1", topic: "无需展开" }] },
      ],
    },
    summaries: [{ id: "sum", label: "阶段标签", parent: "a", start: 0, end: 0 }],
    arrows: [
      {
        id: "arrow",
        label: "关联标签",
        from: "a1",
        to: "b1",
        delta1: { x: 30, y: 20 },
        delta2: { x: -20, y: 0 },
      },
    ],
  };
  const rawMap = JSON.stringify(mind);
  for (const [path, text] of [
    ["示例.md", "预算、预**算**、[预算](https://example.org)"],
    ["待办.md", "# 测试\n- [x] ij\n- [x] aa"],
    ["画布.mind.json", rawMap],
    ["原文.txt", "\uFEFFa.b A.B axb 🙂\r\n" + "正文\r\n".repeat(200) + "末尾 a.b"],
    ["代码.md", "段落预算\n\n```js\nconst 预算 = 预算;\n```"],
    ["笔迹.md", "```wenote-whiteboard\n[]\n```\n"],
  ])
    await post(`vaults/${id}/files`, { path, content: Buffer.from(text).toString("base64") });
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const bar = page.getByRole("search", { name: "笔记内查找" });
  const query = bar.getByRole("textbox");
  const count = (value) => bar.getByText(value, { exact: true }).waitFor();
  async function mode(name) {
    await button("编辑模式").click();
    await button(name).click();
  }
  const markAll = () => button("查找全部").click();
  await page.goto(origin);
  await page.evaluate((t) => sessionStorage.setItem("wenote-session", t), token);
  await page.reload();
  await button("待办.md").click();
  await mode("分屏编辑");
  const source = page.getByRole("textbox", { name: "笔记源码" });
  const lastLine = source.locator(".cm-line").nth(2);
  const selection = page.locator(".source .cm-selectionBackground").last();
  await lastLine.click();
  await source.press("End");
  for (let i = 0; i < 3; i++) await source.press("ArrowLeft");
  for (let i = 0; i < 3; i++) await source.press("Shift+ArrowLeft");
  assert.equal(await page.evaluate(() => getSelection().toString()), "[x]");
  for (const theme of ["简洁", "书刊", "开发者"]) {
    if (theme !== "简洁") {
      await button("正文样式").click();
      await button(theme).click();
      await button("应用").click();
    }
    for (const scheme of ["dark", "light"]) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForFunction(value => document.documentElement.dataset.colorScheme === value, scheme);
      await source.focus();
      await checkHighlightColors(page, selection, lastLine);
      await button("编辑模式").focus();
      await checkHighlightColors(page, selection, lastLine);
    }
  }
  await source.press("ControlOrMeta+f");
  await bar.getByText(/^[12]\/2$/).waitFor();
  assert.equal(await bar.getByRole("status").innerText(), "2/2", "start find at the selected occurrence");
  await lastLine.locator(".note-find-current").waitFor();
  await markAll();
  await source.locator(".cm-line").nth(1).locator(".note-find-hit").waitFor();
  await query.press("Enter");
  await count("1/2");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => document.documentElement.dataset.colorScheme === "dark");
  await checkHighlightColors(page, source.locator(".note-find-current"));
  await query.press("Shift+Enter");
  await count("2/2");
  await query.fill("-");
  await count("1/2");
  await query.fill("[x]");
  await count("1/2");
  await query.press("Enter");
  await count("2/2");
  await query.press("Escape");
  await bar.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => getSelection().toString()), "[x]");
  await checkHighlightColors(page, selection, lastLine);
  await source.press("Space");
  assert.equal(await lastLine.innerText(), "-   aa");
  await source.press("ControlOrMeta+z");
  assert.equal(await lastLine.innerText(), "- [x] aa");
  await button("正文样式").click();
  await button("简洁").click();
  await button("应用").click();
  await page.emulateMedia({ colorScheme: null });
  await button("示例.md").click();
  await mode("预览");
  await button("更多操作").click();
  await button("在笔记内查找").click();
  await query.fill("预算");
  await count("1/3");
  await markAll();
  await page.waitForFunction(() => CSS.highlights.get("note-find-all")?.size === 3);
  await query.press("Shift+Enter");
  await count("3/3");
  await query.press("Enter");
  await count("1/3");
  await mode("分屏编辑");
  await count("1/2");
  await page.locator(".cm-content .note-find-hit").last().waitFor();
  await query.fill("example.org");
  await count("1/1");
  assert.equal(await button("下一处").isDisabled(), true);
  await query.fill("预算");
  await mode("可视化编辑");
  await count("1/3");
  await page.locator(".ProseMirror .note-find-current").first().waitFor();
  await query.press("Escape");
  await bar.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => getSelection().toString()), "预算");
  await button("代码.md").click();
  await mode("可视化编辑");
  const code = page.locator(".milkdown-code-block .cm-content");
  await code.waitFor();
  await page.keyboard.press("Control+f");
  await query.fill("预算");
  await count("1/3");
  await markAll();
  await code.locator(".note-find-hit").first().waitFor();
  await query.press("Enter");
  await count("2/3");
  await code.locator(".note-find-current").waitFor();
  await button("画布.mind.json").click();
  await page.locator('[data-nodeid="meroot"]').waitFor();
  await page.keyboard.press("Control+f");
  await query.fill("预算");
  await count("1/4");
  await markAll();
  for (const node of ["a1", "b1"]) await page.locator(`[data-nodeid="me${node}"]`).waitFor();
  assert.equal(await page.locator('[data-nodeid="mec1"]').count(), 0);
  await page.waitForFunction(() => CSS.highlights.get("note-find-all")?.size === 4);
  assert.equal(await button("已保存").isDisabled(), true);
  async function exportMap() {
    await page
      .locator(".mind-host .map-container")
      .click({ button: "right", position: { x: 8, y: 12 } });
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("menuitem", { name: "导出当前文件" }).click(),
    ]);
    return readFile(await file.path(), "utf8");
  }
  assert.equal(await exportMap(), rawMap);
  const mindTools = page.getByRole("toolbar", { name: "导图工具栏" });
  const settings = page.getByRole("complementary", { name: "导图设置" });
  const themeButton = mindTools.getByRole("button", { name: "主题", exact: true });
  await themeButton.click();
  await settings.getByRole("button", { name: "青绿", exact: true }).click();
  await count("1/4");
  assert.equal(await button("已保存").isDisabled(), true);
  await settings.getByRole("button", { name: "取消", exact: true }).click();
  await settings.getByRole("button", { name: "关闭设置" }).click();
  assert.equal(await exportMap(), rawMap);
  await themeButton.click();
  await settings.getByRole("button", { name: "莓果", exact: true }).click();
  await settings.getByRole("button", { name: "应用", exact: true }).click();
  await settings.getByRole("button", { name: "关闭设置" }).click();
  await count("1/4");
  await page.waitForFunction(() => CSS.highlights.get("note-find-all")?.size === 4);
  const applied = JSON.parse(await exportMap());
  assert.equal(applied.theme.name, "莓果");
  assert.ok(applied.nodeData.children.every((n) => n.expanded === false));
  await mindTools.getByRole("button", { name: "撤销" }).click();
  await button("已保存").waitFor();
  assert.equal(await exportMap(), rawMap);
  await query.press("Enter");
  await count("2/4");
  await markAll();
  await page.locator('[data-nodeid="meb1"]').waitFor({ state: "hidden" });
  await query.fill("标签");
  await count("1/4");
  await markAll();
  await page.waitForFunction(() => CSS.highlights.get("note-find-all")?.size === 4);
  await query.press("Escape");
  await page.locator('[data-nodeid="mea1"]').waitFor({ state: "hidden" });
  const branch = page.locator('[data-nodeid="mea"]');
  await branch.click({ button: "right" });
  await page.getByText("更多节点操作", { exact: true }).click();
  await page.getByRole("menuitem", { name: "聚焦节点" }).click();
  await page.locator('.me-root > [data-nodeid="mea"]').waitFor();
  await page.keyboard.press("Control+f");
  await query.fill("预算");
  await count("1/4");
  await markAll();
  await page.locator('[data-nodeid="meb1"]').waitFor();
  await query.press("Escape");
  await page.locator('.me-root > [data-nodeid="mea"]').waitFor();
  await branch.click({ button: "right" });
  await page.getByText("更多节点操作", { exact: true }).click();
  await page.getByRole("menuitem", { name: "取消聚焦" }).click();
  const root = page.locator('[data-nodeid="meroot"]');
  await root.click({ button: "right" });
  await page.getByRole("menuitem", { name: "改名", exact: true }).click();
  await page.locator("#input-box").fill("新预算");
  await page.locator("#input-box").press("Enter");
  await button("保存").waitFor();
  await page.keyboard.press("Control+f");
  await query.fill("预算");
  await count("1/4");
  await markAll();
  const edited = JSON.parse(await exportMap());
  assert.equal(edited.nodeData.topic, "新预算");
  assert.ok(edited.nodeData.children.every((n) => n.expanded === false));
  await page.locator(".mind-host .map-container").click({ button: "right", position: { x: 8, y: 12 } });
  await page.getByRole("menuitem", { name: "撤销", exact: true }).click();
  await button("已保存").waitFor();
  await button("原文.txt").click();
  await mode("源码");
  await page.getByLabel("纯文本正文").focus();
  await page.keyboard.press("Control+f");
  await query.fill("a.b");
  await count("1/3");
  await markAll();
  await query.press("Shift+Enter");
  await count("3/3");
  await page.locator(".cm-content .note-find-current").getByText("a.b", { exact: true }).waitFor();
  await query.press("Enter");
  await count("1/3");
  await page.waitForFunction(() => document.querySelector(".cm-scroller").scrollTop < 5);
  await page.locator(".cm-scroller").hover();
  await page.mouse.wheel(0, 9000);
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".cm-line")].some(
      (el) => el.textContent.startsWith("末尾") && el.querySelector(".note-find-hit"),
    ),
  );
  await count("1/3");
  await query.fill("🙂");
  await count("1/1");
  await query.fill("没有这个词");
  await count("无匹配");
  await query.fill("");
  assert.equal(await button("查找全部").getAttribute("aria-pressed"), "false");
  await button("笔迹.md").click();
  await bar.waitFor({ state: "hidden" });
  await page.locator(".whiteboard").waitFor();
  await page.keyboard.press("Control+f");
  await count("此画布没有可查找的文字");
  await page.setViewportSize({ width: 360, height: 740 });
  for (const label of ["上一处", "下一处", "查找全部", "关闭查找"]) {
    const box = await button(label).boundingBox();
    assert.ok(box.width >= 48 && box.height >= 48 && box.x + box.width <= 360);
  }
  await button("关闭查找").click();
  const fallback = await browser.newPage();
  fallback.setDefaultTimeout(5500);
  await fallback.addInitScript((t) => {
    Object.defineProperty(CSS, "highlights", { value: undefined });
    sessionStorage.setItem("wenote-session", t);
  }, token);
  await fallback.goto(origin);
  await fallback.getByRole("button", { name: "示例.md", exact: true }).click();
  await fallback.getByRole("button", { name: "编辑模式", exact: true }).click();
  await fallback.getByRole("button", { name: "预览", exact: true }).click();
  const para = fallback.locator(".mode-read .reading p");
  await para.click();
  await para.evaluate((el) => {
    const r = new Range();
    r.setStart(el.firstChild, 0);
    r.setEnd(el.firstChild, 2);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  });
  await fallback.keyboard.press("Control+f");
  const fallbackBar = fallback.getByRole("search", { name: "笔记内查找" });
  await fallbackBar.getByText("1/3").waitFor();
  assert.equal(await fallbackBar.getByRole("textbox").inputValue(), "预算");
  await fallback.getByRole("button", { name: "查找全部" }).click();
  await fallback.waitForFunction(() => document.querySelectorAll(".note-find-rects > i").length >= 3);
  await fallbackBar
    .getByRole("textbox")
    .evaluate((el) =>
      el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter", isComposing: true })),
    );
  await fallbackBar.getByText("1/3").waitFor();
  await fallback.close();
  const handset = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  handset.setDefaultTimeout(5500);
  await handset.addInitScript((t) => sessionStorage.setItem("wenote-session", t), token);
  await handset.goto(origin);
  const tap = (name) => handset.getByRole("button", { name, exact: true }).tap();
  await tap("原文.txt");
  await tap("更多操作");
  await tap("在笔记内查找");
  const phoneFind = handset.getByRole("search", { name: "笔记内查找" });
  await phoneFind.getByRole("textbox").fill("a.b");
  await phoneFind.getByText("1/3").waitFor();
  await handset.evaluate(() => {
    Object.defineProperty(visualViewport, "height", { configurable: true, value: 420 });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await tap("查找全部");
  await tap("上一处");
  await phoneFind.getByText("3/3").waitFor();
  await handset.waitForFunction(() => {
    const hit = Array.from(CSS.highlights.get("note-find-current") || [])[0];
    return hit && hit.getBoundingClientRect().bottom <= visualViewport.height + 1;
  });
  await handset.close();
  assert.deepEqual(errors, []);
  console.log("笔记内查找通过，覆盖模式切换、原位高亮、循环、折叠导图、源码、白板与文件切换。");
} finally {
  await browser.close();
}
