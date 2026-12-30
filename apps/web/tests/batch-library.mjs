import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium, devices } from "playwright-core";

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("set WENOTE_TEST_ORIGIN to a disposable test server");
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.CHROME_PATH,
});
const credentials = {
  email: `batch-${randomUUID()}@example.invalid`,
  password: "batch-acceptance",
};
let token = "";
async function api(path, method = "GET", body) {
  const r = await fetch(`${origin}/api/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
    },
    body: body && JSON.stringify(body),
  });
  assert.ok(r.ok, await r.clone().text());
  return r.json();
}
const mark = '{"wenote":"directory","version":1}';
try {
  await api("auth/register", "POST", credentials);
  const session = await api("auth/login", "POST", credentials);
  token = session.access_token;
  const vault = (await api("vaults", "POST", { name: "文件整理验收" })).id,
    base = `vaults/${vault}`;
  async function write(path, content) {
    return api(base + "/files", "POST", {
      path,
      content: Buffer.from(content).toString("base64"),
    });
  }
  const [one, two] = await Promise.all([
    write("收件箱/A.md", "one"),
    write("收件箱/B.md", "two"),
  ]);
  const meeting = await write("收件箱/会议纪要.md", "meeting");
  const plan = await write("产品/计划.md", "new plan");
  const original = await write("客户/计划.md", "original plan");
  for (const [p, content] of [
    ["收件箱/空夹/.wenote-folder.json", mark],
    ["归档/保留.md", "original"],
    ["当前.md", "draft"],
    ["甲/计划.mind.json", "{}"],
    ["乙/计划.mind.json", "{}"],
  ])
    await write(p, content);
  async function pageFor(device, platform) {
    const context = await browser.newContext({ ...device });
    await context.addInitScript(
      ({ token, platform }) => {
        sessionStorage.setItem("wenote-session", token);
        Object.defineProperty(navigator, "platform", { value: platform });
      },
      { token, platform },
    );
    const p = await context.newPage();
    p.setDefaultTimeout(5500);
    p.on("pageerror", (e) => console.error("pageerror", e.message));
    await p.goto(origin + `/?vault=${vault}`);
    await p.locator(".entry-row .entry").first().waitFor();
    return p;
  }
  const btn = (p, name) => p.getByRole("button", { name, exact: true });
  const row = (p, path) => p.locator(`.entry-row[data-library-path="${path}"]`);
  const tree = (p, path) =>
    path ? p.locator(`.folder-row[data-library-path="${path}"] .folder-name`) : p.locator(".file-tree");
  async function selectRows(page, ...paths) {
    await btn(page, "选择").click();
    await page.getByRole("toolbar", { name: "批量操作" }).waitFor();
    for (const path of paths) await row(page, path).locator(".entry").click();
  }
  const status = (p, s) =>
    p.locator(".batch-toast").getByText(s, { exact: false }).first().waitFor();
  async function undo(p, count) {
    await btn(p, await btn(p, "批量更多操作").isVisible() ? "批量更多操作" : "文件树更多").click();
    await btn(p, `撤销移动 ${count} 项`).click();
  }
  const doc = async () => (await api(base + "/files")).files;
  const p = await pageFor({ viewport: { width: 1440, height: 900 } }, "Win32");
  const noteRow = row(p, "收件箱/A.md"), folderRow = row(p, "收件箱/空夹/");
  for (const item of [noteRow, folderRow]) {
    await item.locator(".entry").hover();
    assert.equal(await item.getByRole("checkbox").count(), 0, "desktop hover keeps the file or folder icon");
    await item.locator(".entry").focus();
    assert.ok(await item.locator(".tree-kind").isVisible());
  }
  await noteRow.locator(".entry").press("Control+a");
  await p.getByText("已选 4 项", { exact: true }).waitFor();
  await noteRow.locator(".entry").press("Escape");
  await btn(p, "选择").click();
  await folderRow.locator(".tree-kind").click();
  await noteRow.locator(".tree-kind").click();
  await p.getByText("已选 2 项", { exact: true }).waitFor();
  for (const item of [noteRow, folderRow]) {
    assert.equal(await item.getAttribute("data-selected"), "true");
    assert.equal(await item.locator(".entry").getAttribute("aria-pressed"), "true");
    assert.ok(await item.locator(".tree-kind").isVisible());
  }
  assert.equal(await p.locator(".entry-row input:checked").count(), 2);
  await p.setViewportSize({ width: 640, height: 820 });
  await noteRow.locator(".entry").hover();
  assert.ok(await noteRow.getByRole("checkbox").isChecked());
  assert.ok(await noteRow.locator(".tree-kind").isVisible());
  await p.setViewportSize({ width: 1440, height: 900 });
  await noteRow.locator(".entry").click();
  await p.getByText("已选 1 项", { exact: true }).waitFor();
  await folderRow.locator(".entry").press("Escape");
  await folderRow.locator(".tree-kind").click();
  assert.equal(await folderRow.locator(".entry").getAttribute("aria-current"), "location");
  await btn(p, "全部笔记").click();
  await selectRows(p, "产品/计划.md", "客户/计划.md", "收件箱/会议纪要.md");
  await btn(p, "移动到…").click();
  const chooser = p.getByRole("dialog");
  await chooser.getByLabel("搜索目标文件夹").fill("客户");
  await btn(chooser, "客户/").click();
  await btn(chooser, "移动到这里").click();
  await btn(chooser, "保留两者").click();
  const toast = p.locator(".batch-toast");
  await toast
    .getByText("已将 2 项移入「客户」，另 1 项已在此处", { exact: true })
    .waitFor();
  assert.equal(
    await p.locator(".batch-bar,.note-list-pane .batch-result").count(),
    0,
  );
  const box = await toast.boundingBox();
  assert.ok(box.x > 720 && box.y > 600);
  assert.equal(
    (await doc()).find((f) => f.file_id === plan.file_id).path,
    "客户/计划 (2).md",
  );
  const listTop = (await p.locator(".list-scroll").boundingBox()).y;
  await toast.hover();
  await p.waitForTimeout(3100);
  assert.equal(await toast.isVisible(), true, "hover pauses the success toast");
  await p.mouse.move(20, 20);
  await toast.waitFor({ state: "hidden", timeout: 5000 });
  assert.equal((await p.locator(".list-scroll").boundingBox()).y, listTop);
  await btn(p, "文件树更多").click();
  await btn(p, "上次文件操作…").click();
  const details = p.getByRole("dialog", { name: "上次文件操作" });
  await details.getByText("已在此处", { exact: true }).waitFor();
  await details.getByText("客户/计划 (2).md", { exact: true }).waitFor();
  await btn(details, "关闭").click();
  // A wholly skipped move leaves the previous two-item move undoable.
  await tree(p, "客户/").click();
  await btn(p, "展开客户").click();
  await selectRows(p, "客户/会议纪要.md");
  await btn(p, "移动到…").click();
  assert.ok(
    await btn(chooser, "移动到这里").isDisabled(),
    "the current folder is unavailable when every item is already there",
  );
  await btn(chooser, "取消").click();
  await row(p, "客户/会议纪要.md").locator(".entry").press("Control+x");
  await tree(p, "客户/").press("Control+v");
  await status(p, "1 项已在此处");
  const search = p.getByLabel("搜索笔记");
  await search.pressSequentially("z");
  await search.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
  assert.equal(await search.inputValue(), "");
  assert.equal(
    (await doc()).find((f) => f.file_id === meeting.file_id).path,
    "客户/会议纪要.md",
  );
  // A failure belongs in the history. Its selection and the preceding undo stay available.
  await p.route("**/entries", (route) =>
    route.fulfill({
      json: {
        results: route
          .request()
          .postDataJSON()
          .items.map((i) => ({ ...i, error: "来源版本已经改变" })),
      },
    }),
  );
  await selectRows(p, "客户/会议纪要.md");
  await btn(p, "移动到…").click();
  await chooser.getByLabel("搜索目标文件夹").fill("收件箱");
  await btn(chooser, "收件箱/").click();
  await btn(chooser, "移动到这里").click();
  await status(p, "1 项移动失败");
  assert.equal(await row(p, "客户/会议纪要.md").locator(".entry").getAttribute("aria-pressed"), "true");
  await btn(p, "批量更多操作").click();
  assert.ok(await btn(p, "撤销移动 2 项").isEnabled());
  await btn(p, "上次文件操作…").click();
  await details.getByText("来源版本已经改变", { exact: true }).waitFor();
  await btn(details, "关闭").click();
  await p.unroute("**/entries");
  await p.reload();
  await btn(p, "文件树更多").click();
  await btn(p, "撤销移动 2 项").click();
  await toast.getByText("已撤销移动 2 项", { exact: true }).waitFor();
  await btn(p, "全部笔记").click();
  const restored = await doc();
  for (const [file, path] of [
    [plan, "产品/计划.md"],
    [meeting, "收件箱/会议纪要.md"],
    [original, "客户/计划.md"],
  ])
    assert.equal(restored.find((f) => f.file_id === file.file_id).path, path);
  await btn(p, "当前.md").click();
  await btn(p, "编辑模式").click();
  await btn(p, "分屏编辑").click();
  await p.getByLabel("笔记源码").fill("不要丢掉的草稿");
  await tree(p, "收件箱/").click();
  await btn(p, "展开收件箱").click();
  await selectRows(p, "收件箱/A.md", "收件箱/B.md", "收件箱/空夹/");
  await p.getByText("已选 3 项", { exact: true }).waitFor();
  await btn(p, "移动到…").click();
  let dialog = p.getByRole("dialog");
  await dialog.getByLabel("搜索目标文件夹").fill("归档");
  await btn(dialog, "归档/").click();
  await btn(dialog, "移动到这里").click();
  await status(p, "已将 3 项移入「归档」");
  assert.equal(await p.getByLabel("笔记源码").innerText(), "不要丢掉的草稿");
  assert.equal(
    (await doc()).find((f) => f.file_id === one.file_id).path,
    "归档/A.md",
  );
  await undo(p, 3);
  await status(p, "已撤销移动 3 项");
  assert.equal(
    (await doc()).find((f) => f.file_id === two.file_id).path,
    "收件箱/B.md",
  );
  // Preserve the draft if a bulk move touches it. Continue only after an explicit save.
  await btn(p, "全部笔记").click();
  await selectRows(p, "当前.md");
  await btn(p, "移动到…").click();
  dialog = p.getByRole("dialog");
  await dialog.getByLabel("搜索目标文件夹").fill("归档");
  await btn(dialog, "归档/").click();
  await btn(dialog, "移动到这里").click();
  await btn(p, "返回选择").click();
  await btn(dialog, "移动到这里").click();
  await btn(p, "保存并继续").click();
  await status(p, "已将 1 项移入「归档」");
  await undo(p, 1);
  await status(p, "已撤销移动 1 项");
  await row(p, "收件箱/A.md").locator(".entry").click();
  await row(p, "收件箱/B.md")
    .locator(".entry")
    .dispatchEvent("click", { ctrlKey: true });
  await p.getByText("已选 1 项", { exact: true }).waitFor();
  assert.equal(await row(p, "收件箱/A.md").getAttribute("data-reading"), "true");
  assert.equal(await row(p, "收件箱/A.md").getAttribute("aria-selected"), "false");
  await row(p, "收件箱/A.md").locator(".entry").dispatchEvent("click", { ctrlKey: true });
  await p.getByText("已选 2 项", { exact: true }).waitFor();
  await row(p, "收件箱/B.md").locator(".entry").click();
  await p.getByText("已选 1 项", { exact: true }).waitFor();
  await row(p, "收件箱/B.md").locator(".entry").dispatchEvent("click", { ctrlKey: true });
  await p.getByText("已选 2 项", { exact: true }).waitFor();
  await row(p, "收件箱/B.md").locator(".entry").press("Control+x");
  await tree(p, "归档/").click();
  await tree(p, "归档/").press("Control+v");
  await status(p, "已将 2 项移入「归档」");
  await tree(p, "归档/").press("Control+z");
  await status(p, "已撤销移动 2 项");
  await btn(p, "全部笔记").click();
  await selectRows(p, "甲/计划.mind.json", "乙/计划.mind.json");
  await btn(p, "移动到…").click();
  dialog = p.getByRole("dialog");
  await btn(dialog, "移动到这里").click();
  await btn(dialog, "保留两者").click();
  await status(p, "已将 2 项移入「我的文件夹」");
  assert.ok((await doc()).some((f) => f.path === "计划 (2).mind.json"));
  await undo(p, 2);
  await status(p, "已撤销移动 2 项");
  // A response dropped after the server commits is reconciled by replaying the same per-item IDs.
  await tree(p, "收件箱/").click();
  await btn(p, "展开收件箱").click();
  await selectRows(p, "收件箱/A.md", "收件箱/空夹/");
  await btn(p, "批量更多操作").click();
  await btn(p, "新建文件夹并移入…").click();
  dialog = p.getByRole("dialog");
  await dialog.getByLabel("文件夹名称").fill("新组合");
  let lost = false;
  await p.route("**/entries", async (r) => {
    if (!lost && r.request().postDataJSON().operation === "move") {
      lost = true;
      await r.fetch();
      await r.abort();
    } else await r.continue();
  });
  await btn(dialog, "创建并移入 2 项").click();
  await status(p, "2 项等待确认");
  await btn(p, "查看原因").click();
  await btn(p, "重试未完成项").click();
  await status(p, "已将 2 项移入「新组合」");
  await write("收件箱/新组合/后来.md", "keep me");
  await undo(p, 2);
  await status(p, "已撤销移动 2 项");
  assert.ok((await doc()).some((f) => f.path === "收件箱/新组合/后来.md"));
  await p.unroute("**/entries");
  // macOS standard paste copies. Option-Command-V moves the original selection.
  const mac = await pageFor(
    { viewport: { width: 1300, height: 820 } },
    "MacIntel",
  );
  await selectRows(mac, "收件箱/A.md");
  await row(mac, "收件箱/A.md").locator(".entry").press("Meta+c");
  await tree(mac, "归档/").click();
  await tree(mac, "归档/").press("Meta+v");
  await status(mac, "已将 1 项复制到「归档」");
  assert.ok(
    (await doc()).some(
      (f) => f.path === "收件箱/A.md" && f.file_id === one.file_id,
    ),
  );
  await btn(mac, "全部笔记").click();
  await tree(mac, "").press("Alt+Meta+v");
  await status(mac, "已将 1 项移入「我的文件夹」");
  assert.equal(
    (await doc()).find((f) => f.file_id === one.file_id).path,
    "A.md",
  );
  await tree(mac, "").press("Meta+z");
  await status(mac, "已撤销移动 1 项");
  // Drag both selected files onto a tree folder, then undo while another process occupies just one original path.
  await row(mac, "收件箱/A.md").locator(".entry").press("Space");
  await row(mac, "收件箱/B.md").locator(".entry").click({ modifiers: ["Meta"] });
  await row(mac, "收件箱/A.md").dragTo(tree(mac, "归档/"));
  await btn(mac.getByRole("dialog"), "保留两者").click();
  await status(mac, "已将 2 项移入「归档」");
  const replacement = await write("收件箱/A.md", "later");
  const listArea = await mac.locator(".list-scroll").boundingBox();
  await mac.mouse.click(
    listArea.x + listArea.width / 2,
    listArea.y + listArea.height - 8,
    { button: "right" },
  );
  await mac.getByRole("menuitem", { name: "撤销移动 2 项" }).click();
  await status(mac, "已还原 1 项，另 1 项原位置已被占用");
  await btn(mac, "查看原因").click();
  await btn(mac.getByRole("dialog"), "重试未完成项").waitFor();
  assert.equal(
    (await doc()).find((f) => f.path === "收件箱/A.md").file_id,
    replacement.file_id,
  );
  const occupant = (await doc()).find((f) => f.file_id === replacement.file_id);
  await api(`${base}/files/${occupant.file_id}`, "DELETE", {
    base_version_id: occupant.current_version_id,
    base_path: occupant.path,
  });
  const retryRequest = mac.waitForRequest(
    (r) => r.url().endsWith("/entries") && r.method() === "POST",
  );
  await btn(mac.getByRole("dialog"), "重试未完成项").click();
  assert.equal((await retryRequest).postDataJSON().items.length, 1);
  await status(mac, "已撤销移动 2 项");
  assert.equal(
    (await doc()).find((f) => f.file_id === one.file_id).path,
    "收件箱/A.md",
  );
  await mac.context().close();
  // A filtered tree only selects hits. Explicit folder selection includes all descendants.
  await p.reload();
  await row(p, "收件箱/B.md").waitFor();
  await p.getByLabel("搜索笔记").fill("收件箱");
  await p.getByLabel("搜索笔记").press("Enter");
  await row(p, "收件箱/").waitFor();
  await btn(p, "选择").click();
  await btn(p, "批量更多操作").click();
  await btn(p, "全选结果").click();
  assert.equal(await p.locator(".folder-row input").count(), 0);
  assert.equal(await p.locator(".entry-row input:checked").count(), await p.locator(".entry-row:not(.folder-row)").count());
  await btn(p, "取消").click();
  await p.getByLabel("搜索笔记").fill("");
  await selectRows(p, "收件箱/");
  const child = row(p, "收件箱/B.md");
  assert.ok(await child.getByRole("checkbox").isDisabled());
  await child.locator(".entry").click();
  await p.getByText("已选 1 项", { exact: true }).waitFor();
  assert.equal(await child.locator(".entry").getAttribute("aria-pressed"), "true");
  await btn(p, "移动到…").click();
  dialog = p.getByRole("dialog");
  assert.ok(
    await dialog.locator('button[title="不能放入自身或子目录"]').count(),
  );
  await btn(dialog, "取消").click();
  await btn(p, "取消").click();
  await p.getByLabel("搜索笔记").fill("");
  await btn(p, "文件树更多").click();
  await btn(p, "切换排序").click();
  const displayed = await p
    .locator('.list-scroll .entry-row[data-library-path^="收件箱/"][aria-level="2"]:not(.folder-row)')
    .evaluateAll((els) => els.map((el) => el.dataset.libraryPath));
  await selectRows(p, displayed[0]);
  await row(p, displayed[2])
    .locator(".entry")
    .click({ modifiers: ["Shift"] });
  await p.getByText("已选 3 项", { exact: true }).waitFor();
  await row(p, displayed[2]).locator(".entry").press("Shift+ArrowUp");
  await p.getByText("已选 2 项", { exact: true }).waitFor();
  await btn(p, "取消").click();
  const area = await p.locator(".list-scroll").boundingBox(),
    last = await p.locator(".file-tree .entry-row").last().boundingBox();
  await p.mouse.move(area.x + 2, last.y + last.height + 9);
  await p.mouse.down();
  await p.mouse.move(last.x + 60, last.y + last.height / 2, { steps: 5 });
  await p.getByText("已选 1 项", { exact: true }).waitFor();
  await p.mouse.up();
  await btn(p, "取消").click();
  await selectRows(p, "收件箱/空夹/", "收件箱/B.md");
  await row(p, "收件箱/B.md").locator(".entry").press("Delete");
  dialog = p.getByRole("dialog");
  await dialog
    .getByText("将 1 个文件和 1 个文件夹移入回收站。文件夹内另有 0 个文件。")
    .waitFor();
  await btn(dialog, "取消").click();
  await row(p, "收件箱/B.md").locator(".entry").press("Delete");
  await btn(p.getByRole("dialog"), "移入回收站").click();
  await status(p, "已移入回收站 2 项");
  // Android long press, iPhone menu, and iPad wide layout all reach the same selection & chooser.
  const longPath =
    "收件箱/客户项目第二阶段需求评审 - Project review minutes and final acceptance checklist for the next delivery milestone.md";
  await write(longPath, "窄屏换行");
  for (const [device, platform, kind] of [
    [devices["Pixel 7"], "Linux armv8l", "android"],
    [devices["iPhone 13"], "iPhone", "ios"],
    [
      { ...devices["iPad Pro 11"], viewport: { width: 1100, height: 850 } },
      "MacIntel",
      "ipad",
    ],
  ]) {
    const m = await pageFor(device, platform),
      first = row(m, "收件箱/A.md").locator(".entry");
    await tree(m, "收件箱/").tap();
    await first.waitFor({ state: "detached" });
    await tree(m, "收件箱/").tap();
    const browsingIcon = await first.locator(".tree-kind").boundingBox();
    if (kind === "android") {
      await first.dispatchEvent("pointerdown", {
        pointerType: "touch",
        button: 0,
        clientX: 55,
        clientY: 90,
      });
      await m.getByText("已选 1 项", { exact: true }).waitFor();
      await first.dispatchEvent("pointerup", { pointerType: "touch" });
    } else {
      if (kind === "ios") {
        await first.dispatchEvent("pointerdown", {
          pointerType: "touch",
          button: 0,
        });
        await m.getByRole("menuitem", { name: "重命名" }).waitFor();
        await first.dispatchEvent("pointerup", { pointerType: "touch" });
        await btn(m, "取消").click();
      }
      await btn(m, "选择").click();
      await m.getByRole("checkbox", { name: "选择 收件箱/A.md", exact: true }).check();
    }
    assert.ok(await m.getByRole("checkbox", { name: "选择 收件箱/A.md", exact: true }).isChecked());
    for (const path of ["收件箱/A.md", "收件箱/新组合/", longPath]) {
      const item = row(m, path);
      const icon = item.locator(".tree-kind");
      assert.ok(await icon.isVisible(), `${kind}: ${path} keeps its type icon during selection`);
      await item.scrollIntoViewIfNeeded();
      const box = await item.locator(".entry-select").boundingBox();
      const image = await icon.boundingBox();
      assert.ok(box.width >= 48 && box.height >= 48, `${kind}: ${path} touch target`);
      assert.ok(box.x + box.width <= image.x, `${kind}: ${path} icon clears the checkbox`);
      assert.ok(await icon.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }));
      assert.ok(await item.evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    const title = row(m, longPath).locator(".tree-name");
    assert.equal(await title.evaluate(el => getComputedStyle(el).whiteSpace), "nowrap");
    assert.equal(await row(m, longPath).locator(".entry").getAttribute("title"), longPath);
    await title.tap();
    await m.getByText("已选 2 项", { exact: true }).waitFor();
    await row(m, longPath).getByRole("checkbox").tap();
    await m.getByText("已选 1 项", { exact: true }).waitFor();
    const folder = row(m, "收件箱/新组合/");
    await folder.locator(".tree-kind").tap();
    await m.getByText("已选 2 项", { exact: true }).waitFor();
    await folder.locator(".entry-select").tap();
    await m.getByText("已选 1 项", { exact: true }).waitFor();
    await btn(m, kind === "ipad" ? "移动到…" : "移动").click();
    await btn(m.getByRole("dialog"), "取消").click();
    await m.getByText("已选 1 项", { exact: true }).waitFor();
    await btn(m, "取消").click();
    assert.equal(await first.locator(".tree-kind").evaluate(el => el.getBoundingClientRect().x), browsingIcon.x);
    assert.equal(await m.locator(".entry-row .entry-select").count(), 0);
    await m.context().close();
  }
  console.log(
    "通过混选、草稿保存、剪贴板、冲突、撤销、重放、空目录及三种触屏入口",
  );
} finally {
  await browser.close();
}
