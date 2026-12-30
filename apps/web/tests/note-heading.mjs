import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("Set WENOTE_TEST_ORIGIN to a disposable instance");
let token = "";
async function post(path, body) {
  const res = await fetch(`${origin}/api/v1/${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  });
  assert.ok(res.ok, await res.clone().text());
  return res.json();
}
const credentials = { email: `${randomUUID()}@example.invalid`, password: "heading-test-password" };
await post("auth/register", credentials);
token = (await post("auth/login", credentials)).access_token;
const { id } = await post("vaults", { name: "标题栏验收" });
const path = "mermaid测试.md";
const longName = "mermaid测试-文档发布流程与评审记录及历次修订-v3.md";
for (const name of [path, longName]) {
  await post(`vaults/${id}/files`, {
    path: name,
    content: Buffer.from("## 文档发布流程\n\n评审通过后即可发布。").toString("base64"),
  });
}
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 844 },
    hasTouch: true,
    colorScheme: "light",
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name, parent = page) => parent.getByRole("button", { name, exact: true });
  const head = page.locator(".phone-document-head, .document-head");
  const heading = head.locator("h1");
  const more = button("更多操作", head);
  const setMode = async () => {
    await more.tap();
    await button("编辑模式", page.getByRole("dialog")).tap();
  };
  const open = async (name) => {
    await button(name).tap();
    await heading.filter({ hasText: name }).waitFor({ state: "attached" });
  };
  await page.addInitScript((t) => sessionStorage.setItem("wenote-session", t), token);
  await page.goto(`${origin}/?vault=${id}`);
  await open(path);
  await page.locator(".reading").waitFor();
  async function fits() {
    // ResizeObserver notifies React after the viewport changes.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const rect = await head.evaluate((el) => {
      const h = el.querySelector("h1"),
        r = h.getBoundingClientRect();
      const actions = el.querySelector(".phone-document-actions, .head-actions").getBoundingClientRect();
      const clipped = [...h.querySelectorAll("span")].some((s) => s.scrollWidth > s.clientWidth);
      return {
        clipped,
        width: r.width,
        space: actions.left - r.right,
        height: el.clientHeight,
        overflow: el.scrollWidth - el.clientWidth,
      };
    });
    assert.ok(
      !rect.clipped && rect.width >= 110 && rect.space >= -1 && rect.overflow <= 1 && rect.height <= 76,
      `${page.viewportSize().width}px 下短文件名应有完整空间，标题栏保持单行 ${JSON.stringify(rect)}`,
    );
  }
  await fits();
  await setMode();
  await button("可视化编辑").tap();
  await page.locator(".milkdown").waitFor();
  for (const width of [320, 359, 360, 390, 479, 480, 560, 720]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForFunction((w) => document.querySelector(".phone-document-head")?.clientWidth === w, width);
    await button("完成", head).waitFor();
    await fits();
    assert.equal(await button("加星", head).isVisible(), false);
    assert.equal(await button("分享", head).count(), 0);
    assert.equal(await button("笔记信息", head).count(), 0);
    assert.equal(await button("已保存", head).count(), 0);
    assert.equal(await button("展开笔记助手").isVisible(), false);
    for (const target of [more, button("完成", head), button("返回笔记列表")]) {
      const box = await target.boundingBox();
      assert.ok(box.width >= 48 && box.height >= 48 && box.x + box.width <= width);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await more.tap();
  const sheet = page.getByRole("dialog", { name: "更多操作" });
  for (const name of ["加星", "分享", "笔记信息", "展开笔记助手", "在笔记内查找"]) {
    assert.equal(await button(name, sheet).count(), 1, name);
  }
  const starLabel = await button("加星", sheet).locator(".note-menu-label").boundingBox();
  const infoLabel = await button("笔记信息", sheet).locator(".note-menu-label").boundingBox();
  assert.ok(Math.abs(starLabel.x - infoLabel.x) <= 1, `菜单文字左侧不齐 ${starLabel.x} / ${infoLabel.x}`);
  await button("加星", sheet).tap();
  await more.tap();
  await button("取消加星", sheet).waitFor();
  await button("展开笔记助手", sheet).tap();
  await button("收起笔记助手").tap();
  await setMode();
  await button("分屏编辑").tap();
  const source = page.getByLabel("笔记源码");
  await source.fill("保留正文草稿");
  await page.setViewportSize({ width: 320, height: 844 });
  await fits();
  await page.route(
    "**/files/*/content",
    (route) => route.fulfill({ status: 500, json: { error: { message: "连接中断" } } }),
    { times: 1 },
  );
  await button("完成", head).tap();
  await page.getByRole("status").filter({ hasText: "保存失败" }).waitFor();
  assert.equal(await source.innerText(), "保留正文草稿");
  // The split preview already contains the draft while the save is still pending.
  const retry = page.waitForResponse(
    (r) => r.request().method() === "PUT" && new URL(r.url()).pathname.endsWith("/content"),
  );
  await button("重试").tap();
  assert.ok((await retry).ok());
  await button("编辑", head).waitFor();
  await page.locator(".reading").getByText("保留正文草稿").waitFor();
  assert.equal(await button("重试").isVisible(), false);
  await button("返回笔记列表").tap();
  await button("文件树更多").waitFor();
  await open(longName);
  await heading.tap();
  await page.getByRole("dialog").getByText(longName, { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await heading.isVisible(), true);
  assert.equal(await heading.getAttribute("title"), longName);
  assert.ok(await heading.getByText("-v3.md", { exact: true }).isVisible());
  await button("返回笔记列表").tap();
  await open(path);
  await page.locator(".reading").getByText("保留正文草稿").waitFor();
  await more.tap();
  await sheet.waitFor();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator(".document-head").waitFor();
  await sheet.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".phone-document-head").waitFor();
  assert.equal(await sheet.isVisible(), false, "转回竖屏不应重新弹出已关闭的操作面板");
  // On desktop the compact rail and tree occupy 304px. Check the document, not the viewport.
  for (const width of [767, 768]) {
    await page.setViewportSize({ width: width + 304, height: 900 });
    await page.locator(".document-head").waitFor();
    await fits();
    assert.equal((await head.boundingBox()).width, width);
    for (const name of ["已保存", "分享", "笔记信息"])
      assert.equal(await button(name, head).isVisible(), width === 768, name);
  }
  await heading.click();
  await page.locator(".ant-popover").getByText(path, { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".ant-popover").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await button("已保存", head).waitFor();
  await button("分享", head).waitFor();
  await button("展开笔记助手").click();
  await button("分享", head).waitFor({ state: "hidden" });
  await fits();
  await more.click();
  await button("分享", head).waitFor();
  await page.keyboard.press("Escape");
  await button("收起笔记助手").click();
  await button("分享", head).waitFor();
  assert.deepEqual(errors, []);
  console.log("标题、宽度分档、触控收纳、保存重试、加星、助手和分屏通过");
} finally {
  await browser.close();
}
