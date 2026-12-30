import assert from "node:assert/strict";
import { contrast } from "./contrast.mjs";
import { devices } from "playwright-core";

// Drive the touch pipeline so native scrolling, click synthesis and pointer handlers participate.
export async function checkPullSearch(browser, url, token) {
  const page = await browser.newPage({
    ...devices["Pixel 7"],
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.addInitScript((session) => {
    sessionStorage.setItem("wenote-session", session);
    window.pulses = 0;
    navigator.vibrate = () => ++window.pulses;
  }, token);
  await page.goto(url);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const list = page.locator(".list-scroll");
  const palette = page.getByRole("dialog", { name: "快捷搜索" });
  const input = palette.getByRole("combobox");
  const hint = (text) => page.getByText(text, { exact: true }).filter({ visible: true });
  const readyHint = async () => {
    const pill = hint("松开搜索");
    await pill.waitFor();
    const [color, background] = await pill.evaluate((el) => {
      const css = getComputedStyle(el);
      return [css.color, css.backgroundColor];
    });
    assert.ok(contrast(color, background) >= 4.5, `松开搜索 contrast: ${color} on ${background}`);
  };
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const start = async (el, offset = 30) => {
    const { x, y, width, height } = await el.boundingBox();
    const point = {
      x: Math.round(x + width * 0.4),
      y: Math.round(y + Math.min(offset, height / 2)),
      id: 1,
    };
    await touch("touchStart", point);
    return (dy, dx = 0) => touch("touchMove", { ...point, y: point.y + dy, x: point.x + dx });
  };
  const finishDrag = async () => {
    await touch("touchEnd");
    // Let the compositor finish the native scroll before starting a distinct touch.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
  };
  const skip = async (el, dy, dx = 0) => {
    const move = await start(el);
    await move(dy, dx);
    await finishDrag();
    assert.ok(!(await palette.isVisible()));
    assert.ok(!(await hint("松开搜索").isVisible()));
  };
  const open = async () => {
    await touch("touchEnd");
    await input.waitFor();
    assert.ok(await input.evaluate((el) => el === document.activeElement), "focus on release");
  };
  const close = async () => {
    await button("关闭快捷搜索").tap();
    await palette.waitFor({ state: "detached" });
  };
  await button("翻页1.md").waitFor();
  const pull = await start(list);
  await pull(32);
  await hint("下拉搜索").waitFor();
  await pull(60);
  await readyHint();
  assert.ok(!(await palette.isVisible()), "wait for release");
  await pull(40);
  await hint("下拉搜索").waitFor();
  await pull(84);
  await open();
  assert.equal(await page.evaluate(() => window.pulses), 1);
  await close();
  await skip(list, 59);
  assert.equal(await page.evaluate(() => window.pulses), 1, "short pulls stay silent");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator('html[data-color-scheme="dark"]').waitFor({ state: "attached" });
  const retract = await start(list);
  await retract(90);
  await readyHint();
  await retract(28);
  await touch("touchEnd");
  assert.ok(!(await palette.isVisible()));
  const cancel = await start(list);
  await cancel(80);
  await readyHint();
  await touch("touchCancel");
  await hint("松开搜索").waitFor({ state: "hidden" });
  assert.ok(!(await palette.isVisible()));
  // An external keyboard may open the dialog while a touch is still in progress.
  const interrupted = await start(list);
  await interrupted(80);
  await readyHint();
  await page.keyboard.press("ControlOrMeta+p");
  await input.waitFor();
  await hint("松开搜索").waitFor({ state: "hidden" });
  await touch("touchEnd");
  await close();
  await hint("松开搜索").waitFor({ state: "hidden" });
  const pulses = await page.evaluate(() => window.pulses);
  await skip(list, 80, 110);
  assert.equal(await page.evaluate(() => window.pulses), pulses, "horizontal pulls stay silent");
  // Scrolling back to the top must require a new gesture.
  await list.evaluate((el) => (el.scrollTop = 36));
  assert.ok((await list.evaluate((el) => el.scrollTop)) > 0);
  await skip(list, 110);
  await button("选择").tap();
  await page.getByRole("toolbar", { name: "批量操作" }).waitFor();
  await skip(list, 100);
  await button("取消").tap();
  await button("知识.mind.json").tap();
  await page.locator(".native-mind").getByText("起点", { exact: true }).first().waitFor();
  const canvas = await start(page.locator(".native-mind"), 190);
  await canvas(100);
  // Hold the finger still before lifting so a fling cannot consume the next tap.
  await page.waitForTimeout(150);
  await finishDrag();
  assert.ok(!(await palette.isVisible()), "the canvas owns its drag");
  await button("返回笔记列表").tap();
  await button("文件树更多").tap();
  await button("回收站").tap();
  await page.getByRole("heading", { name: "回收站", exact: true }).waitFor();
  await skip(list, 100);
  await button("笔记").tap();
  await page.locator('.folder-row[data-library-path="会议/"] .folder-name').tap();
  await button("展开会议").tap();
  await button("周会.md").waitFor();
  const filter = page.getByRole("region", { name: "文件树" }).getByRole("searchbox");
  await filter.fill("周会");
  await button("周会.md").waitFor();
  const folder = await start(list);
  await folder(80);
  await open();
  await input.fill("预算");
  await palette.locator('[data-path="财务/预算.md"]').waitFor();
  await close();
  assert.equal(await filter.inputValue(), "周会");
  assert.equal(await list.getAttribute("data-library-path"), "会议/");
  await button("周会.md").tap();
  const title = button("查看完整文件名");
  await title.waitFor();
  const body = page
    .locator(".note-workspace .ProseMirror,.note-workspace .reading,.note-workspace .cm-content")
    .first();
  await body.waitFor();
  await skip(body, 100);
  const header = await start(title);
  await header(76);
  await open();
  await close();
  await button("更多操作").tap();
  await button("编辑模式").tap();
  await button("分屏编辑").tap();
  const source = page.getByRole("textbox", { name: "笔记源码" });
  await source.locator(".cm-line").first().click();
  await page.keyboard.insertText("下拉前的草稿");
  const draft = await start(title);
  await draft(76);
  await open();
  await close();
  await page.waitForFunction(() => document.activeElement?.classList.contains("cm-content"));
  assert.match(await source.textContent(), /下拉前的草稿/);
  await title.tap();
  assert.equal(await title.getAttribute("aria-expanded"), "true");
  await skip(page.getByRole("dialog", { name: "完整文件名" }), 80);
  assert.deepEqual(errors, []);
  await page.close();

  const ios = await browser.newPage({ ...devices["iPhone 13"], colorScheme: "dark" });
  ios.setDefaultTimeout(4000);
  await ios.addInitScript((session) => sessionStorage.setItem("wenote-session", session), token);
  await ios.goto(url);
  const entries = ios.locator('.file-tree .entry-row[aria-level="1"]:not(.folder-row) .entry');
  await entries.first().evaluate(el => el.scrollIntoView({block: "center"}));
  const first = await entries.first().boundingBox();
  const second = await entries.nth(1).boundingBox();
  const fingers = (row) => [1, 2].map((id) => ({ id, x: 70 * id, y: Math.round(row.y + row.height / 2) }));
  const iosTouch = await ios.context().newCDPSession(ios);
  await iosTouch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(first) });
  await iosTouch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(second) });
  await iosTouch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await ios.getByText("已选 2 项", { exact: true }).waitFor();
  assert.ok(!(await ios.getByRole("dialog", { name: "快捷搜索" }).isVisible()));
  await ios.close();
  console.log("手机下拉搜索、回拉、页面滚动、多选、文件夹跨目录搜索和标题栏通过");
}
