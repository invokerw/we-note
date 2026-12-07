import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("Set WENOTE_TEST_ORIGIN to a disposable WeNote server");
const credentials = { email: randomUUID() + "@example.invalid", password: "markdown-toolbar-test" };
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
const prefs = "me/plugin-settings/com.wenote.md";
await api(prefs, "PUT", { defaultMode: "split", autoFormatOnSave: false, rememberNoteMode: false });
const vault = (await (await api("vaults", "POST", { name: "编辑主题" })).json()).id;
const files = "vaults/" + vault + "/files";
const original = "# 日记\n\n批注\n\n[笔记](https://example.org/)\n";
const file = (await (await api(files, "POST", { path: "日记.md", content: Buffer.from(original).toString("base64") })).json()).file_id;
const browser = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : "chrome", executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 }, colorScheme: "light" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(6000);
  const button = name => page.getByRole("button", { name, exact: true });
  const theme = () => button("主题").click();
  const body = page.locator(".markdown-workbench > .document-mode");
  const source = page.getByRole("textbox", { name: "笔记源码" });
  const mode = async name => { await button("编辑模式").click(); await button(name).click(); };
  const remote = async () => (await (await api("me/plugin-settings")).json()).plugins["com.wenote.md"];
  await page.goto(origin);
  await page.getByLabel("邮箱").fill(credentials.email);
  await page.getByLabel("密码").fill(credentials.password);
  await button("登录").click();
  await button("日记.md").click();
  await source.waitFor();
  await theme();
  assert.equal(await page.locator(".markdown-theme-card").count(), 3);
  await button("纸张").click();
  assert.equal(await body.getAttribute("data-markdown-theme"), "paper");
  const color = () => body.evaluate(el => getComputedStyle(el).backgroundColor);
  assert.equal(await color(), "rgb(252, 247, 238)");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => document.documentElement.dataset.colorScheme === "dark");
  assert.equal(await color(), "rgb(33, 28, 25)");
  await button("取消").click();
  assert.equal(await body.getAttribute("data-markdown-theme"), "clean");
  await theme();
  await button("开发者").click();
  const applied = page.waitForResponse(r => r.url().endsWith(prefs) && r.request().method() === "PUT");
  await button("应用").click();
  await applied;
  assert.equal((await remote()).theme, "developer");
  assert.equal((await remote()).autoFormatOnSave, false);
  assert.equal(await (await api(files + "/" + file + "/content")).text(), original);
  await button("已保存").waitFor();
  await theme();
  for (const [scheme, colors] of [
    ["light", ["rgb(255, 255, 255)", "rgb(252, 247, 238)", "rgb(245, 247, 253)"]],
    ["dark", ["rgb(18, 24, 33)", "rgb(33, 28, 25)", "rgb(17, 26, 44)"]],
  ]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForFunction(s => document.documentElement.dataset.colorScheme === s, scheme);
    assert.deepEqual(await page.locator(".markdown-card-sample").evaluateAll(cards => cards.map(card => getComputedStyle(card).backgroundColor)), colors);
  }
  await button("关闭主题面板").click();
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "主题");

  await source.fill("批注"); await source.press("ControlOrMeta+a");
  await theme(); await button("纸张").click();
  await button("加粗").click(); await button("取消").click();
  assert.equal(await source.innerText(), "**批注**");
  await source.press("ControlOrMeta+z"); assert.equal(await source.innerText(), "批注");
  await source.press(process.platform === "darwin" ? "Meta+Shift+z" : "Control+y");
  assert.equal(await source.innerText(), "**批注**");
  await source.fill("一\n二"); await source.press("ControlOrMeta+a");
  await button("任务列表").click();
  const tasks = body.locator(".reading input[type=checkbox]");
  await tasks.nth(1).waitFor();
  assert.equal(await tasks.count(), 2);
  await source.fill("批注"); await source.press("ControlOrMeta+a");
  await button("链接").click();
  assert.equal(await page.getByLabel("显示文字").inputValue(), "批注");
  await page.getByLabel("链接地址").fill("https://example.org/note");
  await button("插入").click();
  assert.equal(await body.locator(".reading a").getAttribute("href"), "https://example.org/note");

  await source.fill("一\n\n二");
  await mode("可视化编辑");
  const rich = body.locator(".ProseMirror[contenteditable=true]");
  await rich.click(); await rich.press("ControlOrMeta+a"); await button("任务列表").click();
  assert.equal(await rich.locator(".label.unchecked").count(), 2);
  await rich.press("ControlOrMeta+z");
  assert.equal(await rich.locator(".label.unchecked").count(), 0);
  await rich.press("ControlOrMeta+a"); await button("加粗").click();
  assert.match(await rich.locator("strong").first().innerText(), /一/);
  await mode("分屏编辑");
  assert.match(await source.innerText(), /\*\*一\*\*/);
  await source.fill("读书\n\n记录笔记"); await mode("可视化编辑");
  await rich.click(); await rich.press("ControlOrMeta+a"); await button("代码块").click();
  await mode("分屏编辑");
  const code = await source.innerText();
  assert.equal((code.match(/^`{3,}/gm) ?? []).length, 2, code);
  assert.match(code, /读书\n记录笔记/);
  await source.fill("索引"); await source.press("ControlOrMeta+End");
  await button("表格").click(); assert.equal(await body.locator(".reading th").count(), 2);
  await button("保存").click(); await button("已保存").waitFor();
  await mode("预览"); await button("查找").click(); await button("关闭查找").click();
  await button("目录").click(); await page.getByRole("complementary", { name: "笔记信息" }).waitFor();
  await button("笔记信息").click();
  await mode("分屏编辑");
  await page.setViewportSize({ width: 390, height: 844 });
  const bar = page.getByRole("toolbar", { name: "Markdown 编辑工具" });
  await bar.getByRole("button", { name: "斜体", exact: true }).waitFor({ state: "hidden" });
  for (const name of ["加粗", "标题", "任务列表", "更多 Markdown 工具", "主题"]) {
    const rect = await bar.getByRole("button", { name, exact: true }).boundingBox();
    assert.ok(rect && rect.width >= 48 && rect.height >= 48 && rect.x + rect.width <= 391, name);
  }
  await button("更多 Markdown 工具").click();
  await page.getByRole("menuitem", { name: "插入图片", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await theme(); await page.getByRole("dialog", { name: "Markdown 主题" }).waitFor();
  await button("简洁").click();
  assert.equal(await page.getByRole("dialog", { name: "Markdown 主题" }).count(), 0);
  await button("取消").click();
  assert.equal(await body.getAttribute("data-markdown-theme"), "developer");
  await page.setViewportSize({ width: 1800, height: 950 });
  await page.reload(); await button("日记.md").click(); await source.waitFor();
  assert.equal(await body.getAttribute("data-markdown-theme"), "developer");
  await button("打开个人设置").click();
  await button("编辑与插件").click();
  await button("Markdown 设置").click();
  const settings = page.getByRole("dialog", { name: "Markdown 设置", exact: true });
  await settings.getByRole("button", { name: "纸张", exact: true }).click();
  assert.equal(await settings.locator(".theme-preview").getAttribute("data-markdown-theme"), "paper");
  assert.equal((await remote()).theme, "developer");
  await page.route("**/me/plugin-settings/com.wenote.md", route => route.fulfill({ status: 503, body: "{}" }), { times: 1 });
  await settings.getByRole("button", { name: "应用", exact: true }).click();
  await button("关闭 Markdown 设置").click(); await button("关闭个人设置").click();
  assert.equal(await body.getAttribute("data-markdown-theme"), "paper");
  await page.getByText("主题已在本机应用，账号设置同步失败").waitFor();
  const retry = page.waitForResponse(r => r.url().endsWith(prefs) && r.request().method() === "PUT" && r.ok());
  await button("重试").click(); await retry;
  assert.equal((await remote()).theme, "paper");
  assert.deepEqual(errors, []);
  console.log("Paired palettes, selection, rich/source formatting, saved bytes, preferences and mobile controls passed");
} finally {
  await browser.close();
}
