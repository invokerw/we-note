import { choose as chooseOption, labels as choiceLabels } from "./choices.mjs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright-core";
import { checkLoginLayout } from "./android-login-layout.mjs";

// Exercise the bundled Android entry, with native sync and restore replies under test control.
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage({
    ...devices["Pixel 7"],
    viewport: { width: 360, height: 640 },
  });
  page.setDefaultTimeout(6000);
  await page.route("https://android.test/**", route => route.fulfill({
    path: fileURLToPath(new URL("../../client/dist/" +
      (new URL(route.request().url()).pathname.slice(1) || "index.html"), import.meta.url)),
  }));
  await page.addInitScript(() => {
    const books = [{ id: "one", name: "工作笔记" }, { id: "two", name: "读书笔记" }];
    const expires = Date.now() + 3600000;
    window.syncs = [];
    window.createRequests = [];
    window.completedReads = 0;
    const completed = JSON.parse(sessionStorage.getItem("completed-syncs") || "{}");
    const files = {"待整理.md": "revision", "归档/保留.md": "keep"};
    window.addEventListener("open-notebook", e => { window.readingVault = e.detail.vault; });
    const interval = window.setInterval.bind(window);
    window.setInterval = (fn, delay, ...args) => {
      if (delay === 15000) { window.tickSync = fn; return 0; }
      return interval(fn, delay, ...args);
    };
    Object.defineProperty(navigator, "onLine", {get: () => !sessionStorage.getItem("test-offline")});
    window.__TAURI__ = {
      app: { onBackButtonPress: async callback => { window.androidBack = callback; return { unregister: async () => {} }; } },
      core: { invoke: async (command, args = {}) => {
        switch (command) {
          case "app_icon": {
            if (args.id) {
              if (window.rejectIcon) throw new Error("图标切换失败");
              if (window.holdIcon) await new Promise(resolve => { window.finishIcon = resolve; });
              sessionStorage.setItem("native-icon", args.id);
            }
            return {id: sessionStorage.getItem("native-icon") || "rainbow", platform: "android"};
          }
          case "set_mobile_bars": window.barStyle = args; return null;
          case "is_mobile": return true;
          case "is_android": return true;
          case "recent_notebook": return JSON.parse(localStorage.getItem("native-recent"));
          case "mobile_control": {
            if (args.action === "exportDocument") { window.diagramExport = args.payload; return null; }
            if (args.action === "feedbackTimeout") { window.timeoutRequest = args.payload; return {milliseconds: args.payload.duration + 2000}; }
            if (args.action === "updateVaults" && args.payload.ready && window.holdCatalogSave) {
              await new Promise(resolve => { window.releaseCatalogSave = resolve; });
            }
            let session = JSON.parse(sessionStorage.getItem("native-session"));
            if (args.action === "startSession") session = {...args.payload, background: false};
            if (args.action === "updateVaults") {
              Object.assign(session, args.payload);
              if (args.payload.clearSelection) { delete session.vault; delete session.name; }
            }
            if (args.action === "enable" || args.action === "disable") session.background = args.action === "enable";
            if (args.action === "signOut") {
              window.remoteBooks = undefined;
              sessionStorage.removeItem("native-session");
              return session;
            }
            if (session) sessionStorage.setItem("native-session", JSON.stringify(session));
            return session;
          }
          case "login": return {
            token: "access", refresh: "refresh", expires: new Date(expires).toISOString(),
            vaults: args.email.startsWith("empty") ? [] : args.email.startsWith("multi") ? books : books.slice(0, 1),
          };
          case "account_vaults": {
            const cached = JSON.parse(sessionStorage.getItem("native-session")).vaults;
            if (args.remove) {
              window.remoteBooks = (window.remoteBooks || cached).filter(item => item.id !== args.remove);
              return null;
            }
            if (args.rename) {
              const {id, name} = args.rename;
              window.remoteBooks = (window.remoteBooks || cached).map(v => v.id === id ? {...v, name} : v);
              return window.remoteBooks.find(v => v.id === id);
            }
            if (!args.create) return {vaults: (window.remoteBooks || cached).map(item => ({...item, can_delete:true, can_rename:true}))};
            window.createRequests.push(args.create);
            if (window.rejectCreate) {
              await new Promise(resolve => { window.finishCreate = resolve; });
              throw Error("服务器暂时不可用");
            }
            const book = {id: cached.length ? "second" : "new", name: args.create, can_delete:true};
            window.remoteBooks = [...cached, book];
            return book;
          }
          case "sync_android_account": {
            const session = JSON.parse(sessionStorage.getItem("native-session"));
            const vaults = window.remoteBooks || session.vaults || [{id:session.vault, name:session.name}];
            const reports = {}, errors = {};
            for (const book of vaults) {
              window.syncs.push({...args, vault:book.id, root:""});
              if (window.holdSync) await new Promise(resolve => { window.releaseSync = resolve; });
              if (sessionStorage.getItem("fail") || window.failBook === book.id) errors[book.id] = "测试网络中断";
              else {
                completed[book.id] = (completed[book.id] || 0) + 1;
                sessionStorage.setItem("completed-syncs", JSON.stringify(completed));
                reports[book.id] = {uploaded:0, downloaded:1, conflicts:[], device_id:"android"};
              }
            }
            return {vaults, reports, errors};
          }
          case "sync":
            window.syncs.push(args);
            if (window.holdSync) await new Promise(resolve => { window.releaseSync = resolve; });
            if (sessionStorage.getItem("fail")) throw Error("测试网络中断");
            localStorage.setItem("native-recent", JSON.stringify({ vault: args.vault, origin: args.origin }));
            return { uploaded: 0, downloaded: 1, revision: 1, conflicts: [], device_id: "android" };
          case "devices": return {devices: args.remove ? [{id:"android", name:"手机"}] : [{id:"android", name:"手机"}, {id:"other", name:"平板"}]};
          case "notebook": {
            const { action, body, operation } = args.operation;
            if (window.tagNotes && args.vault === "one") {
              const docs = window.tagNotes;
              const path = args.operation.path;
              if (action === "library") return Object.fromEntries(Object.entries(docs).map(([p,d]) => [p,d.hash]));
              if (action === "read") {
                window.tagReads.push(path);
                if (!docs[path]) throw Error("不可读路径");
                return docs[path];
              }
              if (action === "search_notes") {
                window.tagSearchPaths = args.operation.paths;
                return args.operation.paths.filter(p => docs[p].text.includes(args.operation.query));
              }
              if (action === "read_bytes") return {hash:docs[path].hash,data:btoa(unescape(encodeURIComponent(docs[path].text)))};
            }
            if (window.protectedFolder) {
              const offline = window.offlineReadingFile;
              const grant = offline ? "offline_android_test" : "read_android_test";
              const path = offline ? "缓存.md" : "资料/";
              const open = args.readingGrants === grant;
              if (action === "reading_state") return {
                owner: true, configured: true, verified: true, email: "", version: 1,
                rules: [{ id: 1, path, open }],
              };
              if (action === "reading_change" && body.action === "unlock" && body.password === "123")
                return { grant };
              if (action === "reading_sync" && offline) throw Error("服务不可达");
              if (action === "library") {
                if (!open) return {};
                if (!offline) return {"资料/行程.md": "version"};
                await new Promise(resolve => setTimeout(resolve, 100));
                return {"缓存.md": "version"};
              }
              if (action === "save" && offline && open) {
                window.savedMarkdown = args.operation.text;
                return "saved-version";
              }
              if (action === "read_bytes" && offline && open)
                return {data: btoa("# Cached offline\n\n```mermaid\nflowchart LR\n  A --> B\n```"), hash: "version"};
            }
            if (action === "reading_state")
              return { owner: true, configured: false, verified: true, email: "", version: 0, rules: [] };
            if (action === "library") return args.vault === "one" ? {...files} : {};
            if (action === "completed_syncs") {
              window.completedReads++;
              return completed[args.vault] || 0;
            }
            if (action === "change_entries") return args.operation.items.map(({key, source, destination}) => {
              const hash = files[source];
              if (!hash) throw Error(`没有来源文件 ${source}`);
              delete files[source];
              files[destination] = hash;
              return {key, source, destination, versions: {[destination]: hash}, completed_syncs: completed[args.vault] || 0};
            });
            if (operation === "mcpConnections") {
              const vaults = [{vault_id: "new", name: "日记", write: true}];
              return {
                vaults: [...vaults, {vault_id: "read", name: "只读库", write: false}],
                connections: [{id: "demo", name: "Codex", vaults, can_create: false}],
              };
            }
            return operation === "me" ? { email: "one@test.invalid" } : {};
          }
          default: return null;
        }
      }},
    };
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const workspace = button("文件树更多");
  const settings = async () => {
    const dialog = page.getByRole("dialog", {name: "个人设置"});
    await button("打开个人设置").click();
    const category = dialog.getByRole("button", {name: "设备与同步", exact: true});
    await category.waitFor();
    const categoryFrame = await dialog.boundingBox();
    await category.click();
    await dialog.getByRole("button", {name: "同步所有笔记库"}).waitFor();
    assert.deepEqual(await dialog.boundingBox(), categoryFrame,
      "opening Device & Sync must preserve the personal settings dialog bounds");
    assert.equal(await page.locator("main.sync-entry").isVisible(), false);
  };
  async function logout() {
    await page.evaluate(() => window.androidBack());
    await button("账户与安全").click();
    await button("退出登录").click();
  }
  async function login(user) {
    await page.getByLabel("邮箱").fill(user + "@test.invalid");
    await page.getByLabel("密码").fill("test-password");
    await button("登录").click();
  }
  await page.goto("https://android.test/");
  await page.locator("html.android-client").waitFor({state:"attached"});
  const expectBars = (dark, background, followSystem) => page.waitForFunction(
    expected => Object.entries(expected).every(([key, value]) => window.barStyle?.[key] === value),
    {dark, background, followSystem}, {timeout: 3500},
  );
  await page.getByRole("button", {name: "黑夜", exact: true}).click();
  await expectBars(true, 0x121b2b, false);
  await page.getByRole("button", {name: "白昼", exact: true}).click();
  await expectBars(false, 0xfbfdff, false);
  async function signedOut() {
    await button("登录").waitFor();
    assert.equal(await button("打开笔记").isVisible(), false, "signed-out Android must hide cached notebooks");
    await page.locator("#open-editor").evaluate(el => el.click());
    assert.equal(await workspace.isVisible(), false);
    assert.equal(await page.locator("main.sync-entry").isVisible(), true);
  }
  await page.evaluate(() => {
    localStorage.setItem("last-notebook", "old");
    localStorage.setItem("native-recent", JSON.stringify({vault:"old",origin:"http://localhost:8080"}));
  });
  await page.reload();
  await signedOut();
  for (const [width, height] of [[1098, 594], [960, 516], [800, 336], [640, 320], [768, 1024], [320, 568], [360, 640]]) {
    await page.setViewportSize({width, height});
    await checkLoginLayout(page);
  }
  assert.equal(await page.getByRole("heading", {name:"登录 WeNote"}).isVisible(), true);
  const loginBounds = await button("登录").boundingBox();
  assert.ok(loginBounds.y + loginBounds.height <= 640, "login fits a 360 × 640 screen");
  await page.setViewportSize({width: 360, height: 484});
  await page.getByLabel("密码").focus();
  const typingBounds = await button("登录").boundingBox();
  assert.ok(typingBounds.y + typingBounds.height <= 485, "login stays above the keyboard");
  await page.setViewportSize({width: 320, height: 315});
  await page.getByLabel("密码").focus();
  await button("登录").scrollIntoViewIfNeeded();
  const shortBounds = await button("登录").boundingBox();
  assert.ok(shortBounds.y >= 0 && shortBounds.y + shortBounds.height <= 316);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "24px";
    document.querySelector("#status").textContent = "当前无法连接服务器，请检查服务地址后重新登录。";
  });
  await page.locator("#status").scrollIntoViewIfNeeded();
  const messageBounds = await page.locator("#status").boundingBox();
  assert.ok(messageBounds.y >= 0 && messageBounds.y + messageBounds.height <= 316);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => {
    document.documentElement.style.removeProperty("font-size");
    document.querySelector("#status").textContent = "";
  });
  await page.setViewportSize({width: 360, height: 640});
  await page.evaluate(() => { localStorage.setItem("folder:one", "legacy"); sessionStorage.setItem("fail", "1"); });
  await login("one");
  await page.locator("#status").getByText(/测试网络中断/).waitFor();
  assert.equal(await button("同步所有笔记库").isVisible(), false);
  assert.equal(await workspace.isVisible(), false);
  await page.evaluate(() => sessionStorage.removeItem("fail"));
  await button("重试同步").click();
  await workspace.waitFor();
  await expectBars(false, 0xffffff, true);
  await page.emulateMedia({colorScheme: "dark"});
  await expectBars(true, 0x111720, true);
  await page.emulateMedia({colorScheme: "light"});
  await button("打开个人设置").click();
  await button("外观").click();
  const selectedIcon = name => page.getByRole("button", {name, exact: true, pressed: true}).waitFor();
  await selectedIcon("小彩书");
  for (const color of "红橙黄绿青蓝紫彩") {
    await button(`小${color}书`).locator("img").evaluate(image => image.decode());
  }
  assert.ok(await button("恢复默认").isDisabled());
  await page.evaluate(() => { window.holdIcon = true; });
  await button("小蓝书").focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.finishIcon);
  assert.ok(await button("小红书").isDisabled());
  await selectedIcon("小彩书");
  await page.evaluate(() => { window.finishIcon(); window.holdIcon = false; window.rejectIcon = true; });
  await selectedIcon("小蓝书");
  await button("小绿书").click();
  await page.getByRole("alert").filter({hasText: /切换失败/}).waitFor();
  await selectedIcon("小蓝书");
  await page.evaluate(() => { window.rejectIcon = false; });
  await button("关闭个人设置").click();
  await button("打开个人设置").click();
  await button("外观").click();
  await selectedIcon("小蓝书");
  await button("恢复默认").click();
  await selectedIcon("小彩书");
  assert.equal(await page.evaluate(() => sessionStorage.getItem("native-icon")), "rainbow");
  const mode = name => page.getByRole("radio", {name, exact: true});
  await mode("深色").check();
  await expectBars(true, 0x111720, false);
  const grid = page.getByRole("region", {name:"应用图标"});
  assert.ok(await grid.evaluate(node => node.scrollWidth <= node.clientWidth));
  await selectedIcon("小彩书");
  await mode("浅色").check();
  await expectBars(false, 0xffffff, false);
  await mode("按时间切换").check();
  const scheduledDark = await page.evaluate(() => document.documentElement.dataset.colorScheme === "dark");
  await expectBars(scheduledDark, scheduledDark ? 0x111720 : 0xffffff, false);
  await mode("跟随系统").check();
  await button("关闭个人设置").click();
  assert.deepEqual(await page.evaluate(() => window.syncs.map(s => [s.vault, s.root])), [["one",""],["one",""]]);
  await page.reload();
  await workspace.waitFor();
  await page.waitForFunction(() => window.syncs.length === 1);
  await button("打开个人设置").click();
  await button("模板目录").click();
  const templateDirectory = page.getByRole("combobox", {name:"模板目录"});
  await templateDirectory.click();
  await page.getByRole("option", {name:"归档", exact:true}).waitFor();
  await page.evaluate(() => window.androidBack());
  await page.getByRole("listbox").waitFor({state:"hidden"});
  await chooseOption(templateDirectory, "归档");
  await page.getByRole("listbox").waitFor({state:"hidden"});
  await page.evaluate(() => window.androidBack());
  await button("编辑与插件").click();
  await button("Markdown 设置").click();
  await page.getByRole("combobox", {name:"正文字号"}).click();
  await page.getByRole("listbox").waitFor();
  await page.evaluate(() => window.androidBack());
  await page.getByRole("listbox").waitFor({state:"hidden"});
  await page.getByRole("combobox", {name:"正文字号"}).waitFor();
  await button("关闭 Markdown 设置").click();
  await button("关闭个人设置").click();
  // BlueStacks can open the app in a narrow, resizable Android window.
  for (const viewport of [{width: 259, height: 371}, {width: 800, height: 360}]) {
    await page.setViewportSize(viewport);
    await settings();
    const dialog = page.getByRole("dialog", {name: "个人设置"});
    const scope = await dialog.getByText("全部笔记库", {exact: true}).boundingBox();
    const sync = await dialog.getByRole("button", {name: "同步所有笔记库"}).boundingBox();
    assert.ok(scope.x + scope.width <= sync.x || scope.y + scope.height <= sync.y,
      "the sync button must leave the scope label unobscured");
    await page.evaluate(() => window.androidBack());
    await button("设备与同步").waitFor();
    await page.evaluate(() => window.androidBack());
    await workspace.waitFor();
  }
  await page.setViewportSize({width: 360, height: 640});
  await settings();
  await page.emulateMedia({colorScheme: "dark"});
  await expectBars(true, 0x111720, true);
  const detail = page.getByRole("dialog", {name:"个人设置"});
  assert.equal(await detail.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(17, 23, 32)");
  await page.emulateMedia({colorScheme: "light"});
  await expectBars(false, 0xffffff, true);
  assert.equal(await detail.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");
  assert.equal(await detail.getByRole("combobox").count(), 0);
  const automatic = detail.getByRole("switch", {name:"前台自动同步"});
  assert.equal(await automatic.isChecked(), true);
  const syncCount = () => page.evaluate(() => window.syncs.length);
  assert.equal(await syncCount(), 1, "viewing sync status must not add to the startup sync");
  await button("返回设置分类").click();
  await button("设备与同步").click();
  await detail.getByText(/上次同步/).waitFor();
  assert.equal(await syncCount(), 1, "reopening the section displays the last report without syncing");
  await page.evaluate(() => { window.holdSync = true; window.tickSync(); });
  await page.waitForFunction(() => window.releaseSync);
  await page.evaluate(() => window.tickSync());
  assert.equal(await syncCount(), 2, "a slow request outlives a timer tick without overlapping");
  await page.evaluate(() => { window.holdSync = false; window.releaseSync(); });
  await automatic.click();
  await page.evaluate(() => window.tickSync());
  assert.equal(await syncCount(), 2);
  await page.reload();
  await workspace.waitFor();
  await settings();
  assert.equal(await automatic.isChecked(), false, "remember the user's foreground setting");
  assert.equal(await syncCount(), 1, "the foreground switch only controls the interval");
  await button("同步所有笔记库").click();
  await detail.getByText(/上次同步/).waitFor();
  assert.equal(await syncCount(), 2, "manual sync runs once");
  await detail.getByRole("button", {name:"查看已注册设备"}).click();
  const currentDevice = detail.getByRole("listitem").filter({hasText:"手机"});
  await currentDevice.getByText("当前设备", {exact:true}).waitFor();
  assert.equal(await currentDevice.getByText("android", {exact:true}).isVisible(), false);
  const switchBounds = await automatic.boundingBox();
  assert.ok(switchBounds.height <= 26 && switchBounds.width >= 40, "mobile button sizing preserves the switch track");
  if (process.env.WENOTE_SYNC_SCREENSHOTS) {
    await page.setViewportSize({width: 360, height: 780});
    await automatic.click();
    for (const scheme of ["dark", "light"]) {
      await page.emulateMedia({colorScheme: scheme});
      await page.waitForFunction(s => document.documentElement.dataset.colorScheme === s, scheme);
      await detail.locator(".settings-detail").evaluate(el => el.scrollTop = 0);
      await page.screenshot({path: `${process.env.WENOTE_SYNC_SCREENSHOTS}/sync-${scheme}.png`, animations: "disabled"});
    }
    await automatic.click();
    await page.setViewportSize({width:360, height:640});
  }
  await currentDevice.getByText("手机", {exact:true}).click();
  await currentDevice.getByText("android", {exact:true}).waitFor();
  await detail.getByRole("button", {name:"移除"}).click();
  const confirm = page.getByRole("dialog", {name:"移除设备"});
  await confirm.getByRole("button", {name:"取消"}).click();
  await detail.getByRole("button", {name:"移除"}).click();
  await confirm.getByRole("button", {name:"移除设备"}).click();
  await detail.getByText(/平板/).waitFor({state:"hidden"});
  assert.equal(await button("同步所有笔记库").isVisible(), true);
  await logout();
  await signedOut();
  await page.reload();
  await signedOut();
  await login("empty");
  await page.getByLabel("笔记库名称").fill("日记");
  await button("创建第一个笔记库").click();
  await workspace.waitFor();
  await button("打开个人设置").click();
  await button("笔记库管理").click();
  const createBook = page.getByRole("dialog", {name:"个人设置"}).getByRole("button", {name:"新建笔记库", exact:true});
  const naming = page.getByRole("dialog", {name:"新建笔记库"});
  await createBook.click();
  await page.evaluate(() => window.androidBack());
  await naming.waitFor({state:"hidden"});
  await createBook.click();
  const nameInput = naming.getByLabel("笔记库名称");
  const submitBook = naming.getByRole("button", {name:"创建", exact:true});
  await nameInput.fill("旅行笔记");
  // The retry must stay accessible even if the loading icon never emits transitionend.
  await page.addStyleTag({content: ".library-name-dialog button * { transition: none !important; }"});
  await page.evaluate(() => { window.rejectCreate = true; });
  await submitBook.click();
  await page.waitForFunction(() => typeof window.finishCreate === "function");
  assert.equal(await submitBook.getAttribute("aria-busy"), "true");
  assert.equal(await submitBook.isDisabled(), true);
  await page.evaluate(() => { window.rejectCreate = false; window.finishCreate(); });
  await naming.getByRole("alert").filter({hasText:/服务器暂时不可用/}).waitFor();
  assert.equal(await page.evaluate(() => window.readingVault), "new");
  assert.equal(await nameInput.inputValue(), "旅行笔记");
  assert.equal(await submitBook.getAttribute("aria-busy"), "false");
  await submitBook.click();
  await page.waitForFunction(() => window.readingVault === "second");
  assert.deepEqual(await page.evaluate(() => window.createRequests), ["日记", "旅行笔记", "旅行笔记"]);
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("native-session")));
  assert.deepEqual(stored.ready, ["new", "second"]);
  assert.equal(stored.vault, "second");
  await page.reload();
  await page.waitForFunction(() => window.readingVault === "second");
  await workspace.waitFor();
  await chooseOption(page.getByRole("combobox", {name:"切换笔记库"}), "日记");
  await page.waitForFunction(() => window.readingVault === "new");
  await button("打开个人设置").click();
  await button("MCP 连接").click();
  const mcpMore = page.getByRole("group", { name: "Codex" }).getByRole("button", { name: /更多操作/ });
  const revoke = page.getByRole("menuitem", { name: "撤销连接" });
  await mcpMore.click();
  await revoke.waitFor();
  await page.evaluate(() => window.androidBack());
  await revoke.waitFor({ state: "hidden" });
  await mcpMore.click();
  await revoke.click();
  const confirmation = page.getByRole("dialog", { name: /撤销.*Codex/ });
  await confirmation.waitFor();
  await page.evaluate(() => window.androidBack());
  await confirmation.waitFor({ state: "hidden" });
  await button("编辑权限").click();
  await page.getByLabel("授权 日记").waitFor();
  await page.getByLabel("授权 只读库").check();
  assert.ok(await page.getByLabel("允许编辑 只读库").isDisabled());
  await page.evaluate(() => window.androidBack());
  await mcpMore.click({trial:true});
  await button("返回设置分类").click();
  await button("笔记库管理").click();
  const renameBook = button("重命名 日记");
  const rename = page.getByRole("dialog", {name:"重命名笔记库"});
  await renameBook.click();
  await rename.getByLabel("笔记库名称").fill("取消改名");
  await page.evaluate(() => window.androidBack());
  await rename.waitFor({state:"hidden"});
  await renameBook.click();
  // The pending sync took its vault snapshot before the rename.
  await page.evaluate(() => { window.holdSync = true; window.releaseSync = null; window.tickSync(); });
  await page.waitForFunction(() => !!window.releaseSync);
  await rename.getByLabel("笔记库名称").fill("每日记录");
  await rename.getByRole("button", {name:"保存", exact:true}).click();
  const deleteBook = button("删除 每日记录");
  await deleteBook.waitFor();
  await page.evaluate(() => { window.holdSync = false; window.releaseSync(); });
  await page.waitForFunction(() => !document.querySelector("#sync-submit").disabled);
  const updated = await page.evaluate(() => JSON.parse(sessionStorage.getItem("native-session")));
  assert.equal(updated.vault, "new");
  assert.equal(updated.name, "每日记录");
  assert.deepEqual(updated.vaults.map(v => v.name), ["每日记录", "旅行笔记"]);
  await deleteBook.click();
  const deletion = page.getByRole("dialog", {name:"永久删除"});
  await page.evaluate(() => window.androidBack());
  await deletion.waitFor({state:"hidden"});
  await deleteBook.click();
  await deletion.getByRole("button", {name:"永久删除"}).click();
  await page.waitForFunction(() => window.readingVault === "second");
  await workspace.waitFor();
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem("native-session")).ready), ["second"]);
  // A second device created a vault after the local account catalog was last synced.
  await page.evaluate(() => window.remoteBooks.push({id:"remote", name:"远端新增"}));
  await button("打开个人设置").click();
  await button("笔记库管理").click();
  await button("删除 旅行笔记").click();
  await deletion.getByRole("button", {name:"永久删除"}).click();
  await page.waitForFunction(() => window.readingVault === "remote");
  await button("打开个人设置").click();
  await button("笔记库管理").click();
  await button("删除 远端新增").click();
  await deletion.getByRole("button", {name:"永久删除"}).click();
  await button("创建第一个笔记库").waitFor();
  await page.reload();
  await button("创建第一个笔记库").click();
  await workspace.waitFor();
  await settings();
  assert.equal(await automatic.isChecked(), true, "each account starts with its own preference");
  await logout();
  await login("multi");
  await workspace.waitFor();
  assert.deepEqual(await page.evaluate(() => window.syncs.slice(-2).map(s => s.vault)), ["one", "two"]);
  assert.equal(await page.evaluate(() => window.readingVault), "one");
  await button("选择").click();
  await page.getByRole("checkbox", {name: "选择 待整理.md", exact: true}).check();
  const more = button("更多");
  assert.ok(await more.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }), "the bottom action menu must have its own touch target in selection mode");
  await more.click();
  await page.getByRole("dialog", {name:"批量操作"}).getByRole("button", {name:"取消"}).click();
  await button("移动").click();
  const moveTo = page.getByRole("dialog");
  await moveTo.getByLabel("搜索目标文件夹").fill("归档");
  await moveTo.getByRole("button", {name: "归档/", exact: true}).click();
  await moveTo.getByRole("button", {name: "移动到这里"}).click();
  const toast = page.locator(".batch-toast");
  await toast.getByText("已在本机移动 1 项，待同步").waitFor();
  assert.equal(await page.locator(".batch-bar").count(), 0);
  await page.waitForFunction(() => window.timeoutRequest?.duration === 3000);
  await page.waitForTimeout(3200);
  assert.ok(await toast.isVisible(), "honor the Android accessibility timeout");
  await toast.waitFor({state:"hidden", timeout:4000});
  const details = page.getByRole("dialog", {name:"上次文件操作"});
  const banner = details.locator("strong");
  const pending = "待同步";
  async function history() {
    await button("文件树更多").click();
    await button("上次文件操作…").click();
    await details.waitFor();
  }
  await history();
  async function tick() {
    await page.evaluate(() => new Promise(resolve => {
      window.addEventListener("sync-settings-updated", () => resolve(), {once: true});
      window.tickSync();
    }));
  }
  const beforeOffline = await syncCount();
  await page.evaluate(() => { sessionStorage.setItem("test-offline", "1"); window.tickSync(); });
  assert.equal(await syncCount(), beforeOffline);
  assert.ok((await banner.innerText()).endsWith(pending));
  await page.evaluate(() => sessionStorage.removeItem("test-offline"));
  // This notebook fails while the second one succeeds.
  await page.evaluate(() => { window.failBook = "one"; });
  await tick();
  assert.ok((await banner.innerText()).endsWith(pending));
  await page.evaluate(() => { window.failBook = null; });
  await tick();
  await banner.filter({hasText: "已将 1 项移入「归档」，已同步"}).waitFor();
  assert.equal(await toast.count(), 0);
  await button("关闭").click();
  await button("文件树更多").click();
  await button("撤销移动 1 项").click();
  await toast.getByText("已在本机撤销移动 1 项，待同步").waitFor();
  // A delayed notification from the move cannot acknowledge a later undo.
  const reads = await page.evaluate(() => {
    const before = window.completedReads;
    window.dispatchEvent(new CustomEvent("notebook-synced", {detail: "one"}));
    return before;
  });
  await page.waitForFunction(before => window.completedReads > before, reads);
  assert.ok((await toast.innerText()).endsWith(pending));
  await tick();
  await toast.getByText("已撤销移动 1 项，已同步").waitFor();
  const undone = banner.filter({hasText: "已撤销移动 1 项，已同步"});
  await page.evaluate(() => sessionStorage.setItem("test-offline", "1"));
  await page.reload();
  await history();
  await undone.waitFor();
  await button("关闭").click();
  assert.equal(await toast.count(), 0);
  assert.equal(await syncCount(), 0, "a restored receipt can be confirmed offline");
  await page.evaluate(() => sessionStorage.removeItem("test-offline"));
  await workspace.waitFor();
  await page.evaluate(() => { window.holdSync = true; window.tickSync(); });
  await page.waitForFunction(() => typeof window.releaseSync === "function");
  await chooseOption(page.getByRole("combobox", {name:"切换笔记库"}), "读书笔记");
  await page.waitForFunction(() => window.readingVault === "two", null, {timeout:2500});
  await page.evaluate(() => { window.holdSync = false; window.releaseSync(); });
  await page.waitForFunction(() => !document.querySelector("#sync-submit").disabled);
  assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("native-session")).vault), "two");
  await workspace.waitFor();
  assert.equal(await page.evaluate(() => window.readingVault), "two");
  // A remote rename must not write the old selection back after a user switches books.
  await page.evaluate(() => {
    window.remoteBooks = [{id:"one",name:"工作笔记"},{id:"two",name:"阅读笔记"}];
    window.holdCatalogSave = true;
    window.tickSync();
  });
  await page.waitForFunction(() => !!window.releaseCatalogSave);
  await workspace.waitFor();
  await chooseOption(page.getByRole("combobox", {name:"切换笔记库"}), "工作笔记");
  await page.waitForFunction(() => window.readingVault === "one");
  await page.evaluate(() => { window.holdCatalogSave = false; window.releaseCatalogSave(); });
  await page.waitForFunction(() => !document.querySelector("#sync-submit").disabled);
  const afterSwitch = await page.evaluate(() => JSON.parse(sessionStorage.getItem("native-session")));
  assert.equal(afterSwitch.vault, "one", "保存远端改名不能覆盖刚切换的笔记库");
  assert.equal(afterSwitch.vaults.find(v => v.id === "two").name, "阅读笔记");
  await workspace.waitFor();
  await chooseOption(page.getByRole("combobox", {name:"切换笔记库"}), "阅读笔记");
  await page.waitForFunction(() => window.readingVault === "two");
  await page.evaluate(() => {
    window.remoteBooks = [{id:"one",name:"工作笔记"},{id:"two",name:"读书笔记"},{id:"three",name:"新库"}];
    window.failBook = "one";
  });
  await settings();
  await button("同步所有笔记库").click();
  await detail.getByText(/工作笔记.*测试网络中断/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.syncs.slice(-3).map(s => s.vault)), ["one", "two", "three"]);
  assert.equal(await page.evaluate(() => window.readingVault), "two");
  await page.evaluate(() => { window.failBook = null; });
  await button("同步所有笔记库").click();
  await detail.getByText(/3 个笔记库/).waitFor();
  await page.evaluate(() => sessionStorage.setItem("test-offline", "1"));
  await page.reload();
  await workspace.waitFor();
  await chooseOption(page.getByRole("combobox", {name:"切换笔记库"}), "新库");
  await workspace.waitFor();
  assert.equal(await page.evaluate(() => window.readingVault), "three");
  assert.deepEqual(await page.evaluate(() => window.syncs), []);
  await page.evaluate(() => sessionStorage.removeItem("test-offline"));
  await settings();
  await logout();
  await login("multi");
  await workspace.waitFor();
  // Previous APKs stored a native session only for background sync and omitted the background flag.
  await page.evaluate(() => sessionStorage.setItem("native-session", JSON.stringify({
    origin:"http://localhost:8080/", vault:"one", name:"工作笔记", token:"access",
    refresh:"refresh", expires:Date.now()+3600000,
  })));
  await page.evaluate(() => sessionStorage.setItem("test-offline", "1"));
  await page.reload();
  await workspace.waitFor();
  assert.deepEqual(await page.evaluate(() => window.syncs), [], "restore opens the local notebook offline");
  await page.evaluate(() => {
    window.tagReads = [];
    window.tagNotes = {
      "工作/A.md": {hash:"a",text:"下周确认预算。#项目 #WeNote #待办\n#待办"},
      "日记/B.md": {hash:"b",text:"预算已批。#项目 #wenote #官网"},
      "工作/C.md": {hash:"c",text:"---\ntags: [项目, 官网, 待办]\n---\n周五发布"},
      "资料/#项目.md": {hash:"d",text:"#项目组 `#项目` #项目/官网"},
    };
    window.dispatchEvent(new CustomEvent("notebook-synced",{detail:"one"}));
  });
  await button("A.md").waitFor();
  await button("文件树更多").click();
  await button("标签").click();
  await page.locator(".tag-list").getByText("#项目",{exact:true}).click();
  await page.getByText("搜索结果 · 3 篇",{exact:true}).waitFor();
  const tagInput = page.getByRole("searchbox",{name:"搜索笔记"});
  for (const query of ["#官网 #待办", "#待办 #官网", "#项目 #待办 预算"]) {
    await tagInput.fill(query);
    await tagInput.press("Enter");
    await page.getByText("搜索结果 · 1 篇",{exact:true}).waitFor();
    await button(query.endsWith("预算") ? "A.md" : "C.md").waitFor();
  }
  assert.deepEqual(await page.evaluate(() => window.tagSearchPaths.sort()),["工作/A.md","工作/C.md"]);
  assert.equal(await page.evaluate(() => window.tagReads.length),4);
  await button("A.md").click();
  await page.locator(".reading").getByText("#待办",{exact:true}).first().click();
  await page.getByText("搜索结果 · 2 篇",{exact:true}).waitFor();
  await page.evaluate(() => window.androidBack());
  await page.locator(".reading").waitFor();
  await page.evaluate(() => window.androidBack());
  await tagInput.waitFor();
  assert.equal(await tagInput.inputValue(),"#项目 #待办 预算");
  await page.evaluate(() => {
    window.tagNotes["工作/A.md"] = {hash:"new",text:"#已完成"};
    window.dispatchEvent(new CustomEvent("notebook-synced",{detail:"one"}));
  });
  await page.getByText("没有匹配的笔记",{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(() => window.tagReads.slice(4)),["工作/A.md"]);
  await page.evaluate(() => window.androidBack());
  await page.locator(".tag-list").getByText("#已完成").waitFor();
  await page.evaluate(() => window.androidBack());
  // Same saved sources and ranking as Web, with no server or network.
  await page.evaluate(() => {
    window.tagNotes = {
      '财务/预算.md': {hash:'a',text:'本季额度已定。#预算'},
      '产品/预算评审.md': {hash:'b',text:'#预算表'},
      '归档/年度预算.md': {hash:'c',text:'上一年数据'},
      '会议/周会.md': {hash:'d',text:'---\ntags: [预算, 待办]\n---\n下周核对报价。'},
      '手册/立项.md': {hash:'e',text:'## 预算审批'},
      '日记/周五.md': {hash:'f',text:'先核对预算，再提交预算。'},
      '预算/联系人.txt': {hash:'g',text:'小李负责对接。'},
      '地图.mind.json': {hash:'h',text:JSON.stringify({nodeData:{topic:'地图',id:'mystyle',note:'我的备注'}})},
    };
    window.dispatchEvent(new CustomEvent('notebook-synced',{detail:'one'}));
  });
  await button('周会.md').waitFor();
  for (const name of ['周会.md','周五.md']) {
    await button(name).click();
    await page.locator('.reading').waitFor();
    await button('返回笔记列表').click();
  }
  await button('文件树更多').click();
  await button('快捷搜索').click();
  const quick = page.getByRole('dialog',{name:'快捷搜索'});
  const quickInput = quick.getByRole('combobox');
  await quickInput.fill('预算');
  await quick.getByText(/先核对/).waitFor();
  assert.deepEqual(await quick.getByRole('option').evaluateAll(rows=>rows.map(r=>r.dataset.path)),
    ['财务/预算.md','产品/预算评审.md','归档/年度预算.md','会议/周会.md','手册/立项.md','日记/周五.md','预算/联系人.txt']);
  assert.ok((await quick.getByRole('option').first().boundingBox()).height>=48);
  assert.ok((await quick.boundingBox()).width<=360);
  await quickInput.fill('mystyle');
  await quick.getByText('没有匹配的笔记').waitFor();
  await quickInput.fill('我的备注');
  await quick.getByRole('option').filter({hasText:'地图.mind.json'}).waitFor();
  await page.evaluate(()=>window.androidBack());
  await quick.waitFor({state:'hidden'});
  await button('文件树更多').click();
  await button('快捷搜索').click();
  await quickInput.fill('#预算 #待办 报价');
  await quick.getByRole('option').filter({hasText:'周会.md'}).click();
  await page.getByText('1/1',{exact:true}).waitFor();
  await page.evaluate(()=>window.androidBack());
  await button('返回笔记列表').click();
  await page.evaluate(() => {delete window.tagNotes;window.dispatchEvent(new CustomEvent("notebook-synced",{detail:"one"}));});
  await button("待整理.md").waitFor();
  await settings();
  assert.equal(await page.evaluate(() => window.syncs.length), 0);
  await button("返回设置分类").click();
  await button("我的分享").click();
  await detail.getByText(/请联网后使用笔记分享/).waitFor();
  await button("返回设置分类").click();
  await button("设备与同步").click();
  await page.evaluate(() => sessionStorage.removeItem("test-offline"));
  assert.equal(await page.getByRole("switch", {name:"Android 后台同步"}).isChecked(), true);
  await page.getByRole("switch", {name:"Android 后台同步"}).click();
  await page.waitForFunction(() => !JSON.parse(sessionStorage.getItem("native-session")).background);
  await page.reload();
  await workspace.waitFor();
  await settings();
  assert.equal(await page.getByRole("switch", {name:"Android 后台同步"}).isChecked(), false);
  await logout();
  await signedOut();
  assert.equal(await page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith("wenote-batch:")).length), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("origin")), "http://localhost:8080/",
    "the existing notebook and assistant scopes keep their original server string");
  await button("切换服务器").click();
  assert.ok((await choiceLabels(page.getByLabel("已保存的服务器"), true))[0].endsWith("http://localhost:8080"),
    "restoring an existing native session preserves its server after logout");
  await button("使用此服务器").click();
  await login("one");
  await workspace.waitFor();
  assert.equal(await page.evaluate(() => window.syncs.at(-1).origin), "http://localhost:8080/",
    "logging in again must use the exact origin recorded in existing Android sync bindings");
  await button("打开个人设置").tap();
  await button("编辑与插件").tap();
  const vditorChoice = page.getByRole("radio", { name: "Vditor Markdown", exact: true });
  await vditorChoice.tap();
  assert.ok(await vditorChoice.isChecked());
  assert.equal(await page.getByRole("radio", { name: "Markdown", exact: true }).isChecked(), false);
  await button("关闭个人设置").tap();
  await page.evaluate(() => { window.protectedFolder = true; window.dispatchEvent(new Event("focus")); });
  await button("笔记").click();
  const protectedFolder = page.locator('.entry-row[data-library-path="资料/"] .entry');
  await protectedFolder.click();
  const folderGate = page.getByRole("form", {name: "输入阅读密码解锁文件夹"});
  await folderGate.getByLabel("请输入阅读密码").fill("123");
  await folderGate.getByRole("button", {name: "解锁", exact:true}).click();
  await button("行程.md").waitFor();
  await button("选择").click();
  await button("行程.md").click();
  await button("更多").click();
  await button("项目操作…").click();
  await page.getByRole("menuitem", {name:"分享", exact:true}).click();
  const share = page.getByRole("dialog", {name:"分享 行程.md"});
  await share.getByRole("button", {name:"生成链接"}).click();
  const publish = page.getByRole("dialog", {name:"发布分享"});
  await publish.getByRole("button", {name:"取消"}).click();
  await publish.waitFor({state:"detached"});
  await share.locator("button:enabled").filter({hasText:"生成链接"}).waitFor();
  await page.evaluate(() => window.androidBack());
  await share.waitFor({state:"hidden"});
  await page.evaluate(() => window.androidBack());
  await protectedFolder.click();
  await folderGate.waitFor();
  assert.equal(await button("行程.md").isVisible(), false, "system Back must relock the folder");
  // The device still has Wi-Fi when its bound server is unreachable.
  await page.evaluate(() => { window.offlineReadingFile = true; window.dispatchEvent(new Event("focus")); });
  await button("笔记").click();
  await button("缓存.md").click();
  const fileGate = page.getByRole("form", {name: "输入阅读密码解锁笔记"});
  await fileGate.getByRole("button", {name: "取消阅读密码", exact: true}).click();
  const removeReading = page.getByRole("dialog", {name: "取消阅读密码", exact: true});
  await removeReading.getByLabel("当前阅读密码").waitFor();
  await page.evaluate(() => window.androidBack());
  await removeReading.waitFor({state: "hidden"});
  await fileGate.getByLabel("请输入阅读密码").fill("123");
  await fileGate.getByRole("button", {name: "解锁", exact:true}).click();
  await page.getByRole("heading", {name: "Cached offline", exact:true}).waitFor();
  await button("全屏查看 Mermaid 图表").tap();
  const graph = page.getByRole("dialog", { name: "Mermaid 图表查看器" });
  await graph.getByRole("button", { name: "放大" }).tap();
  await graph.getByText("125%", { exact: true }).waitFor();
  for (const name of ["mermaid.svg", "mermaid.png"]) {
    await button("导出 " + name.split(".")[1].toUpperCase()).tap();
    await page.waitForFunction(file => window.diagramExport?.name === file, name);
    const exported = Buffer.from(await page.evaluate(() => window.diagramExport.data), "base64");
    if (name.endsWith("svg")) assert.match(exported.toString(), /<svg/);
    else assert.equal(exported.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
  await page.evaluate(() => window.androidBack());
  await graph.waitFor({ state: "hidden" });
  await button("全屏查看 Mermaid 图表").waitFor();
  await button("更多操作").click();
  await page.getByRole("dialog", {name:"更多操作"}).getByRole("button", {name:"在笔记内查找"}).click();
  const find = page.getByRole("search", {name:"笔记内查找"});
  await find.getByRole("textbox").fill("Cached"); await find.getByText("1/1").waitFor();
  await button("查找全部").click();
  assert.ok((await button("查找全部").boundingBox()).width >= 48);
  await page.evaluate(() => window.androidBack()); await find.waitFor({state:"hidden"});
  await page.getByRole("heading", {name:"Cached offline", exact:true}).waitFor();
  await button("更多操作").click();
  await button("编辑模式").click();
  await page.getByRole("dialog", {name:"编辑模式"}).waitFor();
  await page.evaluate(() => window.androidBack());
  await page.getByRole("dialog", {name:"编辑模式"}).waitFor({state:"hidden"});
  await page.getByRole("dialog", {name:"更多操作"}).waitFor();
  await button("系统分享").waitFor();
  await page.getByRole("dialog", {name:"更多操作"}).getByRole("button", {name:"分享", exact:true}).click();
  const offlineShare = page.getByRole("dialog", {name:"分享 缓存.md"});
  await page.evaluate(() => sessionStorage.setItem("test-offline", "1"));
  await offlineShare.getByRole("button", {name:"生成链接"}).click();
  await publish.getByRole("button", {name:"发布分享"}).click();
  await offlineShare.getByText("请联网后使用笔记分享").waitFor();
  await page.evaluate(() => window.androidBack());
  await offlineShare.waitFor({state:"hidden"});
  await button("编辑").tap();
  await page.locator(".vditor-ir h1").waitFor();
  await button("更多操作").tap();
  await button("编辑模式").tap();
  const modes = page.getByRole("dialog", { name: "编辑模式" });
  assert.deepEqual(await modes.locator("button[aria-pressed]").allTextContents(), ["所见即所得", "分屏编辑", "预览"]);
  assert.equal(await button("所见即所得").getAttribute("aria-pressed"), "true");
  await button("分屏编辑").tap();
  await page.locator('.split-editor[data-stacked="true"] textarea.vditor-sv').waitFor();
  await page.locator(".split-preview .reading h1").filter({hasText:"Cached offline"}).waitFor();
  await button("更多操作").tap();
  await button("编辑模式").tap();
  await button("所见即所得").tap();
  const heading = page.locator(".vditor-ir h1");
  await heading.tap();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" draft");
  await button("更多格式").tap();
  const menu = page.locator('.vditor-toolbar .vditor-hint:visible');
  await menu.waitFor();
  await page.evaluate(() => window.androidBack());
  await menu.waitFor({state: "hidden"});
  await heading.waitFor();
  await button("完成").tap();
  await page.locator(".reading h1").filter({hasText:"Cached offline draft"}).waitFor();
  assert.equal(await page.evaluate(() => window.savedMarkdown), "# Cached offline draft\n\n```mermaid\nflowchart LR\n  A --> B\n```");
  console.log("Android bundled entry passed phone layout, theme, retry, batch move/undo, vault switching, reading protection and restored session.");
} finally {
  await browser.close();
}
