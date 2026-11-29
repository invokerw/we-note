import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { checkLoginLayout } from "./android-login-layout.mjs";

const root = new URL("../../", import.meta.url);
const [entry, storage, desktopStorage, desktop, release] = await Promise.all([
  readFile(new URL("client/ui/entry.js", root), "utf8"),
  readFile(new URL("client/src-tauri/src/storage.rs", root), "utf8"),
  readFile(new URL("client/ui/desktop-storage.js", root), "utf8"),
  readFile(new URL("web/src/desktop.tsx", root), "utf8"),
  readFile(new URL("../../../.github/workflows/release.yml", import.meta.url), "utf8"),
]);

assert.match(entry, /ios-client/, "the native iOS entry must expose its mobile class");
assert.match(storage, /target_os\s*=\s*"ios"/, "iOS must use account storage");
assert.match(desktopStorage, /mobile/, "opened iOS notebooks must carry a mobile binding");
assert.match(desktop, /binding\.mobile/, "the web workspace must honor the mobile binding");
assert.match(release, /tauri ios init/, "release CI must initialize the iOS project");
assert.match(release, /client-ios/, "release CI must upload an iOS artifact");
assert.match(release, /needs: \[client, ios, server\]/, "release CI must publish the iOS artifact");
assert.match(release, /CODE_SIGNING_ALLOWED=NO/, "the current CI package must work without Apple signing secrets");

const { chromium } = await import("playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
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
    const vault = { id: "one", name: "工作笔记" };
    let bound = false;
    window.__opened = 0;
    window.__binding = null;
    window.addEventListener("open-notebook", (event) => {
      window.__opened++;
      window.__binding = event.detail;
    });
    window.__TAURI__ = {
      core: {
        invoke: async (command, args = {}) => {
          switch (command) {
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
                vaults: [vault],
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
              return "/var/mobile/Library/Application Support/WeNote";
            case "choose_storage":
              return "/var/mobile/Library/Application Support/WeNote";
            case "account_vaults":
              return { vaults: [vault] };
            case "sync":
              return { device_id: "ios-device" };
            case "notebook":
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
  console.log("iOS entry, mobile layout, login and automatic notebook opening passed.");
} finally {
  await browser.close();
}
