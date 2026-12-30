import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { checkLoginLayout } from "./android-login-layout.mjs";

const root = new URL("../../", import.meta.url);
const [entry, storage, desktopStorage, desktop, iosWorkflow, packageJson, iosConfig, appleProject] = await Promise.all([
  readFile(new URL("client/ui/entry.js", root), "utf8"),
  readFile(new URL("client/src-tauri/src/storage.rs", root), "utf8"),
  readFile(new URL("client/ui/desktop-storage.js", root), "utf8"),
  readFile(new URL("web/src/desktop.tsx", root), "utf8"),
  readFile(new URL("../../../.github/workflows/ios.yml", import.meta.url), "utf8"),
  readFile(new URL("client/package.json", root), "utf8"),
  readFile(new URL("client/src-tauri/tauri.ios.conf.json", root), "utf8"),
  readFile(new URL("client/src-tauri/gen/apple/project.yml", root), "utf8"),
]);

assert.match(entry, /ios-client/, "the native iOS entry must expose its mobile class");
assert.match(storage, /target_os\s*=\s*"ios"/, "iOS must use account storage");
const iosPicker = storage.split('#[cfg(target_os = "ios")]')[1]?.split("#[cfg(")[0];
assert.match(iosPicker, /\.document_dir\(\)/, "iOS must select Documents so storage::bind can keep notebooks separate from app data");
assert.match(desktopStorage, /mobile/, "opened iOS notebooks must carry a mobile binding");
assert.match(desktop, /binding\.mobile/, "the web workspace must honor the mobile binding");
assert.match(iosWorkflow, /npm run ios/, "iOS CI must use the client iOS build script");
assert.match(iosWorkflow, /WeNote-iphone-unsigned\.ipa/, "iOS CI must upload an iPhone IPA");
assert.match(iosWorkflow, /codex\/bugfix-ios-\*/, "iOS CI must run for this task branch");
assert.match(packageJson, /"ios"\s*:\s*"tauri ios build/, "the client must expose an iOS build script");
assert.match(iosConfig, /com\.wenote\.ios/, "iOS must use its own bundle identifier");
assert.match(appleProject, /PRODUCT_BUNDLE_IDENTIFIER: com\.wenote\.ios/, "the committed iOS project must use the iOS identifier");

const { chromium } = await import("playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(8000);
  await page.route("https://ios.test/**", (route) =>
    route.fulfill({
      path: fileURLToPath(
        new URL(
          "../../client/dist/" +
            (new URL(route.request().url()).pathname.slice(1) || "index.html"),
          import.meta.url,
        ),
      ),
    }),
  );
  await page.addInitScript(() => {
    const books = [{ id: "one", name: "工作笔记" }, { id: "two", name: "读书笔记" }];
    let bound = false;
    window.__opened = 0;
    window.pulses = 0;
    window.__binding = null;
    window.addEventListener("open-notebook", (event) => {
      window.__opened++;
      window.__binding = event.detail;
    });
    window.__TAURI__ = {
      core: {
        invoke: async (command, args = {}) => {
          switch (command) {
            case "light_haptic": window.pulses++; return null;
            case "set_mobile_bars": window.barStyle = args; return null;
            case "account_storage_available":
              return true;
            case "is_mobile":
              return true;
            case "is_android":
              return false;
            case "login":
              return {
                owner: "ios-user",
                token: "access",
                refresh: "refresh",
                expires: new Date(Date.now() + 3600000).toISOString(),
                vaults: books,
              };
            case "refresh":
              return {
                access_token: "access",
                refresh_token: "refresh-next",
                expires_at: new Date(Date.now() + 3600000).toISOString(),
              };
            case "account_location":
              if (!args.path && !bound) throw Error("请选择位置");
              if (args.path) bound = true;
              return "/var/mobile/Documents";
            case "choose_storage":
              return "/var/mobile/Documents";
            case "account_vaults":
              if (args.create) {
                const book = {id:"three", name:args.create};
                books.push(book);
                return book;
              }
              return { vaults: books.map(b => b.id === "two" && window.remoteName ? {...b, name:window.remoteName} : b) };
            case "sync":
              return { device_id: "ios-device" };
            case "notebook":
              if (args.operation.action === "library" && args.vault === "two" && window.holdDirectory) {
                await new Promise((resolve, reject) => { window.failDirectory = () => reject(Error("无法读取本地目录")); });
              }
              if (args.operation.action === "catalog" && args.operation.route === "/exports") return [];
              if (args.operation.action === "reading_state")
                return { owner: true, configured: false, verified: true, email: "", version: 0, rules: [] };

              return args.operation?.operation === "me"
                ? { email: "ios-user@test.invalid" }
                : {};
            case "logout":
              return null;
            default:
              return null;
          }
        },
      },
    };
  });
  await page.goto("https://ios.test/");
  await page.locator("html.ios-client").waitFor({ state: "attached" });
  const expectBars = (dark, background, followSystem) => page.waitForFunction(
    expected => Object.entries(expected).every(([key, value]) => window.barStyle?.[key] === value),
    {dark, background, followSystem}, {timeout: 3500},
  );
  await page.getByRole("button", {name: "黑夜", exact: true}).click();
  await expectBars(true, 0x121b2b, false);
  await page.getByRole("button", {name: "白昼", exact: true}).click();
  await expectBars(false, 0xfbfdff, false);
  assert.equal(
    await page.locator("#open-editor").isVisible(),
    false,
    "signed-out iOS must hide the cached editor entry",
  );
  for (const [width, height] of [
    [390, 844],
    [360, 640],
    [800, 336],
    [1098, 594],
  ]) {
    await page.setViewportSize({ width, height });
    await checkLoginLayout(page);
  }
  await page.getByLabel("邮箱").fill("ios-user@test.invalid");
  await page.getByLabel("密码").fill("test-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForFunction(() => window.__opened > 0);
  assert.equal(await page.evaluate(() => window.__binding.mobile), true);
  assert.equal(await page.locator("#login").isVisible(), false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "文件树更多" }).click();
  await page.getByRole("button", { name: "快捷搜索" }).click();
  const quickInput = page.getByRole("combobox", { name: "快捷搜索" });
  await quickInput.focus();
  const size = await quickInput.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  assert.ok(size >= 16, `Avoid iOS focus zoom clipping the quick search controls (${size}px)`);
  await page.getByRole("button", { name: "关闭快捷搜索" }).click();
  const cdp = await page.context().newCDPSession(page);
  const list = await page.locator(".list-scroll").boundingBox();
  const point = { x: 120, y: Math.round(list.y + 25) };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  for (const delta of [65, 35, 90]) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...point, y: point.y + delta }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.equal(await page.evaluate(() => window.pulses), 1, "one native haptic per pull");
  await quickInput.waitFor();
  assert.ok(await quickInput.evaluate((el) => document.activeElement === el));
  await page.getByRole("button", { name: "关闭快捷搜索" }).click();
  const picker = page.locator(".ant-select").filter({ has: page.getByRole("combobox", { name: "切换笔记库" }) });
  await page.evaluate(() => { window.holdDirectory = true; });
  await picker.click();
  await page.getByRole("option", { name: "读书笔记" }).click();
  await page.getByRole("status").filter({hasText:"正在打开「读书笔记」"}).waitFor();
  assert.equal(await page.evaluate(() => window.__binding.vault), "one");
  await page.evaluate(() => { window.holdDirectory = false; window.failDirectory(); });
  await page.getByRole("alert").filter({hasText:"无法读取本地目录"}).waitFor();
  await page.getByRole("button", {name:"重试",exact:true}).click();
  await page.waitForFunction(() => window.__binding.vault === "two");
  await page.getByRole("button", { name: "打开个人设置" }).click();
  const dialog = page.getByRole("dialog", { name: "个人设置" });
  const category = dialog.getByRole("button", { name: "设备与同步", exact: true });
  await category.waitFor();
  const categoryFrame = await dialog.boundingBox();
  await category.click();
  const sync = dialog.getByRole("button", { name: "同步所有笔记库" });
  await sync.waitFor();
  assert.deepEqual(await dialog.boundingBox(), categoryFrame,
    "iOS sync details must preserve the personal settings dialog bounds");
  await page.evaluate(() => {window.remoteName = "阅读记录";});
  await sync.click();
  await dialog.getByText("/var/mobile/Documents", { exact: true }).waitFor();
  await dialog.getByRole("button", { name: "返回设置分类" }).click();
  await category.waitFor();
  await dialog.getByRole("button", {name:"导出/导入"}).click();
  await dialog.getByText("当前笔记库 · 阅读记录").waitFor();
  await dialog.getByRole("button", { name: "关闭个人设置" }).click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "文件树更多" }).waitFor();
  assert.equal(await page.evaluate(() => window.__binding.vault), "two");
  await page.getByRole("button", { name: "打开个人设置" }).click();
  const manager = page.getByRole("dialog", { name: "个人设置" });
  await manager.getByRole("button", { name: "笔记库管理" }).click();
  await manager.getByRole("button", { name: "新建笔记库", exact: true }).click();
  const naming = page.getByRole("dialog", {name:"新建笔记库"});
  await naming.getByLabel("笔记库名称").fill("手机资料库");
  await naming.getByRole("button", {name:"创建", exact:true}).click();
  await page.waitForFunction(() => window.__binding.vault === "three");
  assert.deepEqual(await page.evaluate(() => window.__binding.books.map(b => b.name)), ["工作笔记", "阅读记录", "手机资料库"]);
  console.log("iOS entry, mobile layout, switching notebooks and sync settings passed.");
} finally {
  await browser.close();
}
