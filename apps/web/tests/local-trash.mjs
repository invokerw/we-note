import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { contrast } from "./contrast.mjs";

const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.CHROME_PATH,
});
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const items = [
  { external: false, batch: "07d26311-a976-46d2-8824-e21556f171ea", path: "旧笔记.txt" },
  { external: true, batch: "4df2eed5-4002-46e2-bedf-735e7ae8475b", path: "旧目录/" },
];
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 360, height: 640 } : { width: 1280, height: 800 },
      hasTouch: phone,
    });
    page.setDefaultTimeout(5000);
    await page.route("https://native.test/**", (route) => {
      const path = new URL(route.request().url()).pathname.slice(1) || "index.html";
      return route.fulfill({ path: fileURLToPath(new URL("../../client/dist/" + path, import.meta.url)) });
    });
    await page.addInitScript(
      ({ items, phone }) => {
        localStorage.setItem("wenote-color-scheme-v1", phone ? "dark" : "light");
        window.empties = [];
        window.__TAURI__ = {
          core: {
            invoke: async (command, args) => {
              if (command !== "notebook") return false;
              const { action } = args.operation;
              if (action === "library") return { "保留.md": "revision" };
              if (action === "trash") return structuredClone(items);
              if (action === "read_trash") return btoa("Read only");
              if (action === "empty_trash") {
                window.empties.push(args);
                await new Promise((resolve) => {
                  window.finishEmpty = resolve;
                });
                if (phone && window.empties.length === 1) {
                  items.shift();
                  throw Error("目录正被占用");
                }
                items.length = 0;
              }
              return {};
            },
          },
        };
      },
      { items, phone },
    );
    await page.goto("https://native.test");
    await page.evaluate(
      (mobile) =>
        window.dispatchEvent(
          new CustomEvent("open-notebook", {
            detail: { vault: "current", name: "工作笔记", account: "local", mobile, access: async () => "" },
          }),
        ),
      phone,
    );
    const list = page.locator(".note-list-pane");
    const empty = button(list, "清空回收站");
    const dialog = page.getByRole("dialog", { name: "清空回收站" });
    await button(page, "保留.md").waitFor();
    if (phone) await button(page, "文件树更多").tap();
    await button(page, "回收站").click();
    await button(list, "旧目录").waitFor();
    if (!phone) {
      assert.equal(await list.getByLabel("导入笔记").count(), 0);
      assert.equal(await button(list, "新建笔记").count(), 0);
      await list.getByText("工作笔记", { exact: true }).waitFor();
      await button(list, "旧笔记.txt").click();
      await page.getByText("Read only").waitFor();
    }
    await empty.waitFor();
    if (phone) assert.ok((await empty.boundingBox()).height >= 48);
    const [text, paper] = await empty.evaluate((button) => {
      let surface = button.parentElement;
      while (getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)")
        surface = surface.parentElement;
      return [getComputedStyle(button).color, getComputedStyle(surface).backgroundColor];
    });
    assert.ok(contrast(text, paper) >= 4.5, `${text} on ${paper}`);
    await empty.click();
    assert.match(await dialog.innerText(), /本机/);
    assert.match(await dialog.innerText(), /工作笔记/);
    assert.match(await dialog.innerText(), /2 项/);
    assert.match(await dialog.innerText(), /无法恢复/);
    if (phone) assert.ok((await button(dialog, "清空回收站").boundingBox()).height >= 48);
    await button(dialog, "取消").click();
    assert.equal(await page.evaluate(() => window.empties.length), 0);
    assert.equal(await list.locator(".entry-row").count(), 2);
    if (!phone) assert.ok(await page.getByText("Read only").isVisible());
    let submissions = 0;
    async function confirm(expected) {
      await empty.click();
      assert.ok((await dialog.innerText()).includes(`${expected.length} 项`));
      await button(dialog, "清空回收站").click();
      await page.waitForFunction(() => !!window.finishEmpty);
      assert.equal(await empty.isDisabled(), true);
      const calls = await page.evaluate(() => window.empties);
      assert.equal(calls.length, ++submissions);
      assert.equal(calls.at(-1).vault, "current");
      assert.deepEqual(calls.at(-1).operation.items, expected);
      await page.evaluate(() => {
        window.finishEmpty();
        delete window.finishEmpty;
      });
    }
    await confirm(items);
    if (phone) {
      await list.getByRole("alert").filter({ hasText: "目录正被占用" }).waitFor();
      await button(list, "旧笔记.txt").waitFor({ state: "detached" });
      await button(list, "旧目录").waitFor();
      await confirm(items.slice(1));
    }
    await list.getByText("回收站为空。").waitFor();
    assert.equal(await empty.count(), 0);
    assert.equal(await list.getByRole("alert").count(), 0);
    assert.equal(await page.locator(".trash-document").count(), 0);
    await page.close();
  }
  console.log("安装版回收站在桌面和手机上通过取消、确认、禁止重入、部分失败、重试及空态检查。");
} finally {
  await browser.close();
}
