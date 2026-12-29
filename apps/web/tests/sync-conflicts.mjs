// Exercise the bundled native UI. The two-device Rust test covers the real IPC operations' backend.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.CHROME_PATH,
});
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: phone ? 390 : 1280, height: 800 },
    });
    page.setDefaultTimeout(6000);
    await page.route("http://native.test/**", (route) => {
      const path =
        new URL(route.request().url()).pathname.slice(1) || "index.html";
      return route.fulfill({
        path: fileURLToPath(
          new URL("../../client/dist/" + path, import.meta.url),
        ),
      });
    });
    await page.addInitScript((phone) => {
      let pending = true;
      window.__TAURI__ = {
        app: { onBackButtonPress: async (back) => {
          window.pressAndroidBack = back;
          return { unregister() {} };
        } },
        core: {
          invoke: async (command, args) => {
            if (command === "is_android") return phone;
            if (command === "recent_notebook")
              return { vault: "vault", origin: "http://native.test" };
            // A restored native session can outlive the WebView account cache.
            if (phone && command === "mobile_control" && args.action === "restore")
              return { vault: "vault", name: "离线库", origin: "http://native.test", token: "test", generation: "previous-binding" };
            if (command !== "notebook") return null;
            switch (args.operation.action) {
              case "reading_state":
                return {
                  owner: true,
                  configured: false,
                  verified: true,
                  email: "",
                  version: 0,
                  rules: [],
                };
              case "library":
                return {};
              case "conflicts":
                return pending ? { "copy.md": "note.md" } : {};
              case "conflict_preview":
                return {
                  target: "note.md",
                  local: "local copy",
                  remote: "remote copy",
                  remote_hash: "r",
                  local_hash: "l",
                };
              case "resolve_conflict":
                window.submitted = args.operation;
                await new Promise(resolve => { window.finishResolve = resolve; });
                pending = false;
                return null;
              default:
                return {};
            }
          },
        },
      };
    }, phone);
    await page.goto("http://native.test");
    if (!phone) await page.locator("#open-editor").click();
    if (phone) {
      await page.getByRole("button", {name:"打开个人设置", exact:true}).click();
      await page.getByRole("button", {name:"MCP 连接", exact:true}).click();
      await page.getByLabel("允许新建、修改和移入回收站").waitFor();
      await page.getByRole("button", {name:"关闭个人设置", exact:true}).click();
    }
    await page.getByRole("button", { name: "文件树更多", exact: true }).click();
    await page.getByRole("button", { name: "同步冲突", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "同步冲突" });
    await dialog.getByRole("button", { name: "note.md · copy.md" }).click();
    if (phone) {
      const remote = dialog.getByRole("button", { name: "原笔记", exact: true });
      await remote.click();
      assert.ok(await remote.evaluate(button => button.offsetHeight >= 48), "phone comparison buttons need a full touch target");
      assert.equal(await dialog.getByRole("button", { name: "原笔记", exact: true, pressed: true }).count(), 1);
      assert.equal(await dialog.getByRole("button", { name: "本地副本", exact: true, pressed: false }).count(), 1);
      assert(!(await dialog.locator("section[data-side=local]").isVisible()));
    }
    await dialog.getByLabel("合并正文").fill("combined");
    await dialog.getByRole("button", { name: "保存合并结果" }).click();
    await page.waitForFunction(() => typeof window.finishResolve === "function");
    await page.keyboard.press("Escape");
    if (phone) await page.evaluate(() => window.pressAndroidBack());
    assert.equal(await dialog.getByRole("button", { name: "保存合并结果" }).isDisabled(), true);
    await page.evaluate(() => window.finishResolve());
    await dialog.getByText("没有待处理冲突。").waitFor();
    assert.deepEqual(await page.evaluate(() => window.submitted), {
      action: "resolve_conflict",
      copy: "copy.md",
      choice: "merged",
      remote_hash: "r",
      local_hash: "l",
      text: "combined",
    });
    const trigger = page.getByRole("button", { name: "文件树更多", exact: true });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      await page.waitForFunction(scheme => document.documentElement.dataset.colorScheme === scheme, colorScheme);
      const closeButton = dialog.getByRole("button", { name: "关闭", exact: true }).last();
      await closeButton.click({ trial: true });
      await page.waitForFunction(el => getComputedStyle(el).opacity === "1", await dialog.elementHandle());
      const frame = await dialog.evaluate(el => {
        const card = el.querySelector(".ant-modal-container") || el;
        const { borderRadius, borderTopWidth, backgroundColor } = getComputedStyle(card);
        const r = card.getBoundingClientRect();
        return { radius: parseFloat(borderRadius), border: parseFloat(borderTopWidth), backgroundColor,
          width: r.width, onTop: card.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
          centered: Math.abs(r.x + r.width / 2 - innerWidth / 2) < 2 &&
            Math.abs(r.y + r.height / 2 - innerHeight / 2) < 2 };
      });
      if (process.env.WENOTE_UI_PREVIEW_DIR)
        await page.screenshot({ path: `${process.env.WENOTE_UI_PREVIEW_DIR}/conflicts-${phone ? "phone" : "desktop"}-${colorScheme}.png` });
      assert.ok(frame.radius >= 6 && frame.border <= 1 && frame.width >= 320 && frame.centered && frame.onTop,
        `expected a centered, rounded empty-state dialog, got ${JSON.stringify(frame)}`);
      const background = Number(frame.backgroundColor.match(/\d+/)[0]);
      assert.ok(colorScheme === "dark" ? background < 100 : background > 200, frame.backgroundColor);
      if (phone) await page.evaluate(() => window.pressAndroidBack());
      else if (colorScheme === "light") await page.keyboard.press("Escape");
      else await closeButton.click();
      await dialog.waitFor({ state: "hidden" });
      assert.ok(await trigger.evaluate(el => el === document.activeElement), "return focus to the conflict trigger");
      if (colorScheme === "light") {
        await trigger.click();
        await page.getByRole("button", { name: "同步冲突", exact: true }).click();
        await dialog.getByText("没有待处理冲突。").waitFor();
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
