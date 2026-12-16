import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("WENOTE_TEST_ORIGIN is required");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  let token = "";
  async function api(route, method = "GET", body) {
    const response = await fetch(origin + route, {
      method,
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    });
    assert.ok(response.ok, await response.clone().text());
    return response;
  }
  const credentials = {
    email: randomUUID() + "@example.invalid",
    password: "theme-toggle-test",
  };
  await api("/api/v1/auth/register", "POST", credentials);
  token = (await (await api("/api/v1/auth/login", "POST", credentials)).json())
    .access_token;
  const vault = (
    await (await api("/api/v1/vaults", "POST", { name: "主题验收" })).json()
  ).id;
  const route = `/api/v1/vaults/${vault}/files`;
  async function create(path, content) {
    await api(route, "POST", {
      path,
      content: Buffer.from(content).toString("base64"),
    });
  }
  await create(
    "主题.md",
    "# 深浅色验收\n\n正文内容。\n\n`inline`\n\n```js\nconst value = 1;\n```\n",
  );
  await api("/api/v1/me/plugin-settings/com.wenote.md", "PUT", {
    theme: "clean",
    defaultMode: "read",
  });
  await create("计划.mind.json", JSON.stringify({ nodeData: { id: "root", topic: "本周计划" } }));
  const tealFile = JSON.stringify({
    nodeData: { id: "root", topic: "导图配色", children: [
      { id: "auto", topic: "随主题", direction: 1 },
      { id: "custom", topic: "手选色", direction: 1, branchColor: "#6b4766", style: { background: "#f5dfa8", border: "2px solid #ad542a" } },
    ] },
    theme: { name: "青绿", type: "light", palette: ["#137b72", "#40958a"], cssVar: { "--bgcolor": "#f2faf8", "--node-gap-x": "47px" } },
    meta: { wenoteAppearance: { version: 1, preset: "teal" } },
  }, null, 2);
  await create("配色.mind.json", tealFile);
  await create("旧夜色.mind.json", JSON.stringify({
    nodeData: { id: "root", topic: "旧夜色", children: [{ id: "a", topic: "一级", children: [{ id: "b", topic: "普通文字" }] }] },
    theme: { name: "夜色", type: "dark", palette: ["#9aaeff"], cssVar: { "--bgcolor": "#232735" } },
    meta: { wenoteAppearance: { version: 1, background: "#ffffff" } },
  }));

  const page = await browser.newPage({ viewport: { width: 1900, height: 1046 }, timezoneId: "Asia/Shanghai", colorScheme: "light" });
  await page.addInitScript(() => localStorage.setItem("wenote-color-scheme-v1", "dark"));
  page.setDefaultTimeout(12000);
  await page.goto(origin);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("邮箱").fill(credentials.email);
  await page.getByLabel("密码").fill(credentials.password);
  await button("登录").click();

  await button("主题.md").click();
  const reading = page.locator(".document-mode .reading");
  await reading.waitFor();
  const geometry = async () => Promise.all([".sidebar", ".note-list-pane", ".workspace"].map(async (selector) => {
    const box = await page.locator(selector).boundingBox();
    return box && [box.x, box.width];
  }));
  assert.deepEqual(await geometry(), [[0, 202], [202, 313], [515, 1385]]);
  const style = async (selector, property) => page.locator(selector).first().evaluate((el, key) => getComputedStyle(el)[key], property);
  const theme = (name) => page.waitForFunction((value) => document.documentElement.dataset.colorScheme === value && document.documentElement.dataset.mantineColorScheme === value, name);
  const openAppearance = async () => {
    await button("打开个人设置").click();
    await button("外观").click();
  };
  const radio = (name) => page.getByRole("radio", { name, exact: true });
  await openAppearance();
  assert.ok(await radio("深色").isChecked());
  await theme("dark");
  assert.equal(await style(".sidebar", "backgroundColor"), "rgb(21, 28, 39)");
  assert.notEqual(await style(".reading", "backgroundColor"), "rgb(255, 255, 255)");
  await radio("浅色").check();
  await theme("light");
  assert.equal(await style(".sidebar", "backgroundColor"), "rgb(249, 250, 251)");
  assert.equal(await style(".reading", "fontSize"), "14px");
  assert.equal(await style(".reading", "backgroundColor"), "rgb(255, 255, 255)");
  assert.equal(await style(".reading h1", "fontSize"), "24px");
  assert.equal(await style(".document-head", "height"), "75px");
  await page.emulateMedia({ colorScheme: "dark" });
  await theme("light");
  await radio("跟随系统").check();
  await theme("dark");
  await page.emulateMedia({ colorScheme: "light" });
  await theme("light");
  await page.clock.install({ time: new Date("2026-11-25T18:58:00+08:00") });
  await radio("按时间切换").check();
  assert.equal(await page.getByLabel("浅色开始").inputValue(), "07:00");
  const darkStart = page.getByLabel("深色开始");
  await darkStart.fill("07:00");
  await page.getByText("两个开始时间需要不同。", {exact:true}).waitFor();
  await darkStart.fill("18:59");
  await button("关闭个人设置").click();
  await button("编辑模式").click();
  await button("分屏编辑").click();
  const editor = page.getByLabel("笔记源码");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("草稿位置");
  const position = () => page.evaluate(() => [getSelection().anchorNode?.textContent, getSelection().anchorOffset]);
  const cursor = await position();
  await page.clock.fastForward(60000);
  await theme("dark");
  assert.deepEqual(await position(), cursor);
  assert.match(await editor.innerText(), /草稿位置/);
  await button("单栏布局").click();
  await button("退出专注").click();
  assert.match(await editor.innerText(), /草稿位置/);
  await button("保存").click();
  await button("已保存").waitFor();
  await page.reload();
  await openAppearance();
  assert.ok(await radio("按时间切换").isChecked());
  assert.equal(await darkStart.inputValue(), "18:59");
  await page.clock.setSystemTime(new Date("2026-11-26T08:00:00+08:00"));
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await theme("light");
  await button("关闭个人设置").click();
  await button("计划.mind.json").click();
  const map = page.locator(".native-mind .map-container");
  await map.waitFor();
  const lightCanvas = await style(".native-mind .map-container", "backgroundColor");
  const paper = () => style(".native-mind .mind-tools", "backgroundColor");
  assert.equal(lightCanvas, await paper(), "经典导图使用工作区底色");
  await openAppearance();
  await radio("深色").check();
  await button("关闭个人设置").click();
  assert.notEqual(await style(".native-mind .map-container", "backgroundColor"), lightCanvas);
  assert.equal(await style(".native-mind .map-container", "backgroundColor"), "rgb(17, 23, 32)");
  await button("配色.mind.json").click();
  const tools = page.getByRole("toolbar", { name: "导图工具栏" });
  const panel = page.getByRole("complementary", { name: "导图设置" });
  const card = name => panel.getByRole("button", { name, exact: true });
  await page.locator('[data-nodeid="meauto"]').click();
  await tools.getByRole("button", { name: "主题", exact: true }).click();
  await openAppearance();
  await page.emulateMedia({ colorScheme: "light" });
  await radio("跟随系统").check();
  await button("关闭个人设置").click();
  const canvas = () => style(".native-mind .map-container", "backgroundColor");
  const thumbnail = name => card(name).locator("svg.mind-preview-tree").evaluate(el => getComputedStyle(el).backgroundColor);
  const branchStroke = () => style('[data-nodeid="meauto"]', "borderTopColor");
  const colors = async () => [await canvas(), await style('[data-nodeid="meroot"]', "backgroundColor"), await branchStroke()];
  async function checkPresets() {
    const names = ["经典", "靛蓝", "青绿", "莓果", "暖阳", "紫藤"];
    const expected = await paper();
    assert.equal(await canvas(), expected, "旧版导图内置配色跟随工作区");
    const roots = new Set();
    for (const name of names) {
      assert.equal(await thumbnail(name), expected, name + "主题卡片使用应用底色");
      await card(name).click();
      assert.equal(await canvas(), expected, name + "试用时只改变内容配色");
      roots.add(await style('[data-nodeid="meroot"]', "backgroundColor"));
    }
    assert.equal(roots.size, names.length, "各主题保留专属节点配色");
    await panel.getByRole("button", { name: /一键搭配/ }).click();
    assert.equal(await canvas(), expected);
    await panel.getByRole("button", { name: /换一组/ }).click();
    assert.equal(await canvas(), expected);
    await card("取消").click();
    assert.equal(await canvas(), expected);
  }
  await checkPresets();
  const day = await colors();
  assert.equal(day[0], await thumbnail("青绿"));
  await page.emulateMedia({ colorScheme: "dark" });
  await theme("dark");
  await checkPresets();
  const night = await colors();
  for (let i = 0; i < day.length; i++) assert.notEqual(night[i], day[i], "canvas, root and branches must follow the active mode");
  assert.equal(night[0], await thumbnail("青绿"));
  assert.equal(await map.evaluate(el => getComputedStyle(el).getPropertyValue("--node-gap-x").trim()), "47px");
  assert.equal(await style('[data-nodeid="mecustom"]', "backgroundColor"), "rgb(245, 223, 168)");
  assert.equal(await style('[data-nodeid="mecustom"]', "borderTopColor"), "rgb(173, 84, 42)");
  await card("靛蓝").click();
  const trial = await canvas();
  await page.emulateMedia({ colorScheme: "light" });
  await theme("light");
  assert.notEqual(await canvas(), trial);
  assert.equal(await canvas(), await thumbnail("靛蓝"));
  assert.equal(await card("靛蓝").getAttribute("aria-pressed"), "true");
  await card("取消").click();
  assert.deepEqual(await colors(), day);
  assert.ok(await button("已保存").isDisabled());
  assert.ok(await tools.getByRole("button", { name: "撤销", exact: true }).isDisabled());
  assert.ok(await page.locator('[data-nodeid="meauto"]').evaluate(el => el.classList.contains("selected")));
  await page.emulateMedia({ colorScheme: "dark" });
  await theme("dark");
  await card("莓果").click();
  await card("应用").click();
  await page.emulateMedia({ colorScheme: "light" });
  await theme("light");
  assert.equal(await canvas(), await thumbnail("莓果"));
  assert.equal(await canvas(), await paper());
  assert.ok(await button("保存").isEnabled());
  await panel.getByRole("button", { name: "关闭设置" }).click();
  await tools.getByRole("button", { name: "撤销", exact: true }).click();
  assert.ok(await button("已保存").isDisabled());
  assert.deepEqual(await colors(), day);
  await map.click({ button: "right", position: { x: 8, y: 12 } });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "导出当前文件" }).click()]);
  assert.equal(await readFile(await download.path(), "utf8"), tealFile);
  await button("配色.mind.json").click({ button: "right" });
  await page.getByRole("menuitem", { name: "导出为PDF", exact: true }).click();
  const printPreview = page.getByRole("dialog").locator(".map-container");
  await printPreview.waitFor();
  assert.equal(await style(".print-sheet", "backgroundColor"), day[0]);
  assert.equal(await printPreview.evaluate(el => getComputedStyle(el).backgroundColor), day[0]);
  await page.emulateMedia({ colorScheme: "dark" });
  await theme("dark");
  assert.equal(await printPreview.evaluate(el => getComputedStyle(el).backgroundColor), night[0]);
  assert.equal(await style(".print-sheet", "backgroundColor"), night[0]);
  assert.equal(await page.getByRole("dialog").getByRole("toolbar", { name: "导图工具栏" }).count(), 0);
  await page.getByRole("dialog").getByRole("button", {name: "关闭", exact: true}).click();
  await button("旧夜色.mind.json").click();
  await tools.getByRole("button", { name: "主题", exact: true }).click();
  assert.equal(await card("靛蓝").getAttribute("aria-pressed"), "true");
  await page.emulateMedia({ colorScheme: "light" });
  await theme("light");
  assert.equal(await canvas(), "rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  await theme("dark");
  assert.equal(await canvas(), "rgb(255, 255, 255)");
  assert.equal(await style('[data-nodeid="meb"]', "color"), "rgb(20, 20, 20)");
  await card("暖阳").click();
  await card("应用").click();
  assert.equal(await canvas(), "rgb(255, 255, 255)", "手选底色优先于新主题");
  await panel.getByText("背景", { exact: true }).click();
  assert.equal(await card("背景纯色").innerText(), "#ffffff");
  await card("重置画布背景").click();
  assert.equal(await card("背景纯色").innerText(), "随应用外观");
  assert.equal(await canvas(), await paper(), "重置回到当前应用底色");
  assert.equal(await style('[data-nodeid="meb"]', "color"), "rgb(244, 232, 204)", "重置还原暖阳深色文字");
  await card("关闭设置").click();
  const desktopUndo = tools.getByRole("button", { name: "撤销", exact: true });
  await desktopUndo.hover();
  await page.getByRole("tooltip").filter({ hasText: "撤销" }).waitFor();
  await desktopUndo.click();
  assert.equal(await canvas(), "rgb(255, 255, 255)");
  assert.equal(await style('[data-nodeid="meb"]', "color"), "rgb(20, 20, 20)", "撤销一并恢复手选背景的文字对比度");
  await tools.getByRole("button", { name: "重做", exact: true }).click();
  assert.equal(await canvas(), await paper());
  await button("保存").click();
  await button("已保存").waitFor();
  await button("计划.mind.json").click();
  await page.getByText("本周计划", { exact: true }).waitFor();
  await button("旧夜色.mind.json").click();
  await page.locator('[data-nodeid="meb"]').waitFor();
  assert.equal(await canvas(), await paper(), "保存重开仍跟随应用外观");
  await tools.getByRole("button", { name: "主题", exact: true }).click();
  assert.equal(await card("暖阳").getAttribute("aria-pressed"), "true");
  await card("关闭设置").click();
  await button("计划.mind.json").click();
  await page.setViewportSize({ width: 800, height: 800 });
  await button("打开目录").waitFor();
  assert.deepEqual((await geometry()).slice(1), [[0, 240], [240, 560]]);
  await button("打开目录").click();
  await page.getByRole("button", {name:"我的文件夹",exact:true}).click({button:"right"});
  await page.getByRole("menuitem", {name:"新建",exact:true}).focus();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("role")), "menuitem");
  await page.keyboard.press("Escape");
  await button("全部笔记").click();
  assert.equal(await page.locator(".sidebar").isVisible(), false);
  await page.setViewportSize({ width: 390, height: 844 });
  await button("文件夹").click();
  await button("打开个人设置").click();
  await button("外观").click();
  await radio("深色").check();
  await button("关闭个人设置").click();
  await button("笔记").click();
  await button("计划.mind.json").click();
  await map.waitFor();
  assert.equal(await style('.native-mind .map-container', 'backgroundColor'), 'rgb(17, 23, 32)');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  const phone = await browser.newPage({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const tap = name => phone.getByRole("button", { name, exact: true }).tap();
  await phone.goto(origin);
  await phone.getByLabel("邮箱").fill(credentials.email);
  await phone.getByLabel("密码").fill(credentials.password);
  await tap("登录");
  await tap("配色.mind.json");
  await tap("主题");
  await tap("暖阳");
  await tap("应用");
  await tap("关闭设置");
  const undo = phone.getByRole("toolbar", { name: "导图工具栏" }).getByRole("button", { name: "撤销", exact: true });
  // iOS can synthesize mouseenter before a touch click. A hover tooltip can consume the first tap.
  await undo.hover();
  const undoHint = phone.getByRole("tooltip").filter({ hasText: "撤销" });
  await assert.rejects(undoHint.waitFor({ timeout: 1000 }), { name: "TimeoutError" }, "触屏不应弹出拦截首次点按的撤销提示");
  await undo.tap();
  await phone.getByRole("button", { name: "保存", exact: true }).waitFor({state: "hidden"});
  assert.equal(await phone.getByRole("button", {name: "已保存", exact: true}).count(), 0);
  assert.ok(await undo.isDisabled());
  await phone.close();
  console.log("Appearance settings, automatic changes, draft selection, persistence and responsive layout passed.");
} finally {
  await browser.close();
}
