import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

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
const original = ["\uFEFF# 编辑练习", "", "**重点**", "", "- [ ] 草稿", "", "| 字段 | 值 |", "| --- | --- |", "| 标题 | 示例 |", "", "```mermaid", "graph LR", "A --> B", "```", "", "末段"].join("\r\n");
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
    if (/\/(static|assets)\//.test(r.url()) && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const click = name => button(name).click();
  const mode = async name => { await click("编辑模式"); await click(name); };
  async function toggle(action) {
    await click("打开个人设置");
    await click("编辑与插件");
    const plugin = page.locator(".plugin-entry").filter({ has: button(`${action} Vditor Markdown`) });
    const description = await plugin.innerText();
    assert.match(description, /所见即所得、分屏编辑和预览/);
    assert.doesNotMatch(description, /即时渲染/);
    await click(`${action} Vditor Markdown`);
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
  await toggle("启用");
  await click("打开分屏编辑");
  await page.getByLabel("笔记源码").waitFor();
  await click("编辑模式");
  assert.deepEqual(await page.locator(".document-head .popup-list button").allTextContents(), ["所见即所得", "分屏编辑", "预览"]);
  await click("所见即所得");
  const ir = page.locator(".vditor-ir [contenteditable=true]");
  await ir.locator("h1").waitFor();
  assert.equal(await button("编辑模式").locator(".mode-name").innerText(), "所见即所得");
  for (const key of ["7", "8"]) {
    await ir.press(`ControlOrMeta+Alt+${key}`);
    assert.ok(await ir.isVisible(), `快捷键 ${key} 应保留当前编辑区`);
  }
  for (const selector of ["strong", "table td", "input[type=checkbox]", "pre code"]) await ir.locator(selector).first().waitFor();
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
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await click("主题");
  await click("纸张");
  await click("取消");
  await mode("分屏编辑");
  const source = page.getByLabel("笔记源码");
  await source.waitFor();
  assert.equal((await source.locator(".cm-line").allTextContents()).join("\n"), original.slice(1).replaceAll("\r\n", "\n"));
  await mode("预览");
  await page.locator(".reading img.diagram").first().waitFor();
  assert.equal(await button("已保存").isDisabled(), true);
  assert.equal(await content(), original);
  await mode("所见即所得");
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
  const bar = await page.locator(".vditor-toolbar").boundingBox();
  assert.ok(bar && bar.height <= 108 && bar.width <= 390, "窄屏工具栏最多两行");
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
  await mode("所见即所得");
  await imageLoaded();
  await ir.locator("h1").click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("改");
  await click("保存");
  await button("已保存").waitFor();
  assert.equal(Buffer.from(await (await api(`${files}/${otherId}/content`)).arrayBuffer()).toString(), imageSource.replace("另一篇", "另一篇改"));
  assert.deepEqual(errors, []);
  await page.evaluate(key => {
    const setting = "wenote-vditor-modes-v1";
    const modes = JSON.parse(localStorage.getItem(setting) || "{}");
    localStorage.setItem(setting, JSON.stringify({ ...modes, [key]: "wysiwyg" }));
  }, `${vault}:${id}`);
  await click("练习.md");
  await ir.getByText("末段追加草稿").waitFor();
  await ir.getByText("末段追加草稿").click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("未保存");
  await toggle("禁用");
  // The active draft must stay with its editor until it is saved or discarded.
  await ir.getByText("末段追加草稿未保存").waitFor();
  page.once("dialog", dialog => dialog.accept());
  await page.goto(`${origin}/?vault=${vault}&note=${id}`);
  await button("恢复到编辑器").waitFor();
  await click("恢复到编辑器");
  await source.waitFor();
  assert.match(await source.innerText(), /末段追加草稿未保存/);
  assert.equal(await content(), original + "追加草稿");
  await click("保存");
  await button("已保存").waitFor();
  await click("空白.md");
  await page.locator(".ProseMirror strong").filter({ hasText: "新的笔记" }).waitFor();
  await click("练习.md");
  await page.locator(".ProseMirror").getByText("末段追加草稿").waitFor();
  assert.equal(await content(), original + "追加草稿未保存");
  assert.deepEqual(errors, []);
  console.log("Vditor Markdown 加载回退、三种模式、快捷键和旧偏好、编辑与原文、查找、主题、图片、草稿恢复和插件切换通过");
} finally { await browser.close(); }
