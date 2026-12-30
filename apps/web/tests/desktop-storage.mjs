import { choose as chooseOption, labels as choiceLabels } from "./choices.mjs";
// Drive the production bundle with deterministic native dialog and sync replies.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
  page.setDefaultTimeout(8000);
  await page.clock.install();
  await page.route("https://storage.test/**", (route) =>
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
    Object.defineProperty(navigator, "platform", {value: "MacIntel"});
    Object.defineProperty(navigator, "maxTouchPoints", {value: 0});
    const books = {
      alice: [
        { id: "one", name: "工作", can_rename:true },
        { id: "two", name: "生活" },
      ],
      bob: [],
    };
    Object.defineProperty(navigator, "onLine", {get: () => !sessionStorage.getItem("offline")});
    const interval = window.setInterval.bind(window);
    window.setInterval = (callback, delay, ...args) => {
      if (delay === 15000) { window.tickSync = callback; return 0; }
      return interval(callback, delay, ...args);
    };
    window.addEventListener("open-notebook", e => {
      if (e.detail.owner === "alice") window.aliceSaved = e.detail.onSaved;
    });
    window.log = [];
    let who;
    let shared = [];
    window.__TAURI__ = {
      core: {
        invoke: async (command, args = {}) => {
          window.log.push([command, args]);
          switch (command) {
            case "account_storage_available":
              return true;
            case "login":
              who = args.email.split("@")[0];
              return {
                owner: who,
                token: "session",
                refresh: "renewal",
                expires: new Date(Date.now() + 3600000).toISOString(),
                vaults: books[who],
              };
            case "refresh":
              if (sessionStorage.getItem("holdRefresh")) {
                await new Promise(resolve => { window.releaseRefresh = resolve; });
              }
              if (sessionStorage.getItem("offline")) throw Error("连接被拒绝");
              who = JSON.parse(
                localStorage.getItem("mac-active-account"),
              ).owner;
              return {
                access_token: "session",
                refresh_token: "next",
                expires_at: new Date(Date.now() + 3600000).toISOString(),
              };
            case "cleanup_platform": return {os:"macos",uninstall:false};
            case "cleanup_account": return {owner:who, cloud:{vaults:books[who],deleted:["retired","changed"]}};
            case "cleanup_paused": return [];
            case "cleanup_has_copy": return false;
            case "cleanup_preview": return {stamp:"device",accounts:["bob@test.invalid"],copies:[
              {name:"已删除的旧库",vault:"retired",key:"copy",stamp:"seen",risks:[],bytes:2048,external:true,path:"/notes/old",account:"Bob",owner:"bob",paused:!!window.copyPaused},
              {name:"有草稿的库",vault:"changed",key:"draft",stamp:"dirty",risks:["未同步 · 草稿.md"],bytes:123,external:true,path:"/notes/edits",account:"Bob",owner:"bob"}]};
            case "cleanup_finish_uninstall":
              document.querySelector("dialog.local-cleanup")?.close();
              return;
            case "cleanup_reset": return;
            case "cleanup_export": return "已导出到所选目录";
            case "cleanup_remove": window.copyPaused=true;return {removed:["copy"],errors:[]};
            case "choose_storage":
              if (!sessionStorage.getItem("picked")) {
                sessionStorage.setItem("picked", "yes");
                return null;
              }
              return "C:\\Users\\测试\\Documents";
            case "account_location": {
              const key = `location:${args.owner}`;
              if (args.path && !args.separate)
                throw Error("所选文件夹已有文件");
              if (args.separate)
                localStorage.setItem(key, `\\\\?\\${args.path}\\${args.owner}`);
              if (!localStorage.getItem(key)) throw Error("请选择位置");
              return localStorage.getItem(key);
            }
            case "account_vaults":
              if (args.rename) {
                const {id, name} = args.rename;
                books[who] = books[who].map(v => v.id === id ? {...v, name} : v);
                return books[who].find(v => v.id === id);
              }
              if (args.create) {
                const v = { id: books[who].length ? `added-${books[who].length}` : "three", name: args.create, can_delete:true };
                books[who].push(v);
                return v;
              }
              if (args.remove) {
                if (window.rejectDelete) throw Error("删除请求失败");
                books[who] = books[who].filter(book => book.id !== args.remove);
                return null;
              }
              return { vaults: books[who] };
            case "sync":
              if (window.failNewSync && args.vault === "added-1") throw Error("测试网络中断");
              if (window.holdUpload && args.vault === "one") {
                window.holdUpload = false;
                await new Promise(resolve => { window.releaseUpload = resolve; });
              }
              if (args.vault === "two" && !sessionStorage.getItem("failed")) {
                sessionStorage.setItem("failed", "yes");
                throw Error("网络中断");
              }
              return { device_id: "local" };
            case "set_file_undo": window.fileUndoCount = args.count; return null;
            case "notebook":
              if (args.operation.action === "create_note_link") {
                const {path, days, token_hash, key} = args.operation;
                if (args.sessionOrigin !== "http://localhost:18473" || args.owner !== "alice" || args.operation.token !== "session" || !key || !/^[0-9a-f]{64}$/.test(token_hash)) throw Error("incorrect share request");
                const link = {id:"link_" + "a".repeat(32), vault_id:args.vault, title:path, expires:days ? Math.floor(Date.now()/1000) + days*86400 : 0};
                shared = [link];
                return link;
              }
              if (args.operation.action === "list_note_links") return shared;
              if (args.operation.action === "revoke_note_link") {
                shared = shared.filter(link => link.id !== args.operation.id);
                return null;
              }
              if (args.operation.action === "export_bytes") {
                if (window.exportError) throw Error("磁盘空间不足");
                return `C:\\Users\\测试\\Downloads\\${args.operation.name}`;
              }
              if (args.operation.action === "save") {
                if (window.rejectSave) throw Error("未写入磁盘");
                return "saved";
              }
              if (args.operation.action === "completed_syncs") return 0;
              if (args.operation.action === "change_entries") return args.operation.items.map(i => ({...i, versions:{[i.destination]:"new"}}));
              if (args.operation.action === "reading_state")
                return { owner: true, configured: false, verified: true, email: "", version: 0, rules: [] };

              if (args.operation.action === "library" && args.vault === "one") return {"草稿.txt": "rev"};
              if (args.operation.action === "read_bytes") return {data: btoa("draft"), hash: "rev"};
              return args.operation.operation === "me"
                ? { email: `${who}@test.com` }
                : {};
            default:
              return null;
          }
        },
      },
    };
  });
  await page.goto("https://storage.test");
  async function login(user) {
    await page.getByRole("heading", { name: "登录 WeNote" }).waitFor();
    await page.getByLabel("邮箱").fill(`${user}@test.com`);
    await page.getByLabel("密码").fill("testpassword");
    await page.getByRole("button", { name: "登录", exact: true }).click();
  }
  async function choose(cancelFirst = false) {
    await page.getByRole("heading", { name: "选择笔记库存储位置" }).waitFor();
    await page.getByRole("button", { name: "选择文件夹…" }).click();
    if (cancelFirst) {
      assert.equal(await page.locator("#storage-setup").isVisible(), true);
      await page.getByRole("button", {name:"选择文件夹…"}).click();
    }
    await page.getByText("在所选位置新建专用文件夹").click();
  }
  async function logout() {
    await page
      .getByRole("button", { name: "打开个人设置", exact: true })
      .click();
    await page.getByRole("button", { name: /退出(登录|账户|账号)/ }).click();
  }
  const oldServer = "http://localhost:18473";
  await page.getByRole("button", {name: "切换服务器"}).click();
  await page.getByLabel("服务地址").fill(oldServer);
  await page.getByRole("button", {name: "添加并使用"}).click();
  await login("alice");
  await choose(true);
  await page
    .locator("#status")
    .filter({ hasText: "生活：Error: 网络中断" })
    .waitFor();
  assert.equal(await page.locator("#storage-description").innerText(), String.raw`C:\Users\测试\Documents\alice`);
  // Restore a previous window receipt and route the native Edit action according to focus.
  await page.evaluate(origin => {
    const scope = JSON.stringify([origin, "alice", "one"]);
    const move = {op:"move", dir:"", steps:[{key:"prior", source:"旧/草稿.txt", destination:"草稿.txt", status:"done", expected:{}, receipt:{versions:{"草稿.txt":"rev"}}}]};
    sessionStorage.setItem("wenote-last-move:" + scope, JSON.stringify(move));
  }, oldServer);
  await page.getByText("重试未完成的笔记库").click();
  const select = page.getByRole("combobox", {name:"切换笔记库", exact:true});
  const files = page.locator(".list-scroll");
  const draftRow = files.locator('.entry-row[data-library-path="草稿.txt"]');
  const draftButton = draftRow.getByRole("button", { name: "草稿.txt", exact: true });
  await draftButton.waitFor();
  assert.equal(await page.getByRole("navigation", { name: "笔记库导航" }).getByRole("button", { name: "新建笔记库", exact: true }).count(), 0,
    "the desktop workspace must not expose the removed library shortcut");
  const sidebar = page.getByRole("navigation", { name: "笔记库导航" });
  for (const viewport of [{ width: 1040, height: 780 }, { width: 1024, height: 780 }, page.viewportSize()]) {
    await page.setViewportSize(viewport);
    const [content, visible] = await sidebar.evaluate(nav => [nav.scrollWidth, nav.clientWidth]);
    assert.equal(content, visible, `${viewport.width}px 窗口中的侧栏应能完整显示`);
  }
  await draftButton.hover();
  assert.equal(await draftRow.getByRole("checkbox").count(), 0);
  assert.ok(await draftRow.locator(".tree-kind").isVisible());
  await draftButton.press("Space");
  assert.equal(await draftButton.getAttribute("aria-pressed"), "true");
  assert.ok(await draftRow.getByRole("checkbox").isChecked());
  assert.ok(await draftRow.locator(".tree-kind").isVisible());
  await draftRow.click({button:"right"});
  await page.getByRole("menuitem", {name:"分享", exact:true}).click();
  const share = page.getByRole("dialog", {name:"分享 草稿.txt"});
  await share.getByRole("button", {name:"生成链接"}).click();
  assert.match(await share.getByLabel("分享链接", {exact:true}).inputValue(), /^http:\/\/localhost:18473\/#share=link_a{32}\.[\w-]{43}$/);
  await share.getByRole("button", {name:"关闭链接"}).click();
  await draftButton.press("Escape");
  await files.focus();
  await page.waitForFunction(() => window.fileUndoCount === 1);
  await page.getByLabel("搜索笔记").focus();
  await page.waitForFunction(() => window.fileUndoCount === null);
  await page.evaluate(() => window.dispatchEvent(new Event("wenote-file-undo")));
  assert.equal(await page.evaluate(() => window.log.filter(([,args]) => args.operation?.action === "change_entries").length),0);
  await files.focus();
  await page.waitForFunction(() => window.fileUndoCount === 1);
  await page.evaluate(() => {window.dispatchEvent(new Event("wenote-file-undo")); window.dispatchEvent(new Event("wenote-file-undo"));});
  await page.locator(".batch-toast").getByText("已在本机撤销移动 1 项，待同步").waitFor();
  assert.equal(await page.evaluate(() => window.log.filter(([,args]) => args.operation?.action === "change_entries").length),1);
  await page.getByRole("button", {name: "草稿.txt", exact: true}).click();
  async function downloadOriginal() {
    await page.getByRole("button", { name: "更多操作", exact: true }).click();
    await page.getByRole("button", { name: "下载原文件", exact: true }).click();
  }
  const savedPath = page.getByRole("status").filter({
    hasText: String.raw`已保存到 C:\Users\测试\Downloads\草稿.txt`,
  });
  await downloadOriginal();
  await savedPath.waitFor();
  await page.clock.fastForward(2000);
  await downloadOriginal();
  await page.clock.fastForward(1500);
  assert.ok(await savedPath.isVisible(), "a second export to the same path gets its full display time");
  await page.clock.fastForward(1600);
  await savedPath.waitFor({ state: "hidden", timeout: 1500 });

  await downloadOriginal();
  await savedPath.waitFor();
  await page.evaluate(() => { window.exportError = true; });
  await downloadOriginal();
  const exportError = page.getByRole("status").filter({ hasText: "磁盘空间不足" });
  await exportError.waitFor();
  await page.clock.fastForward(4000);
  assert.ok(await exportError.isVisible(), "an earlier save timer must leave a later error visible");
  const editor = page.locator(".document .cm-content");
  await editor.focus();
  await page.keyboard.insertText("保留这次编辑");
  await page.getByRole("button", {name:"打开个人设置"}).click();
  const dialog = page.getByRole("dialog", {name:"个人设置"});
  await dialog.getByRole("button", {name:"笔记库管理"}).click();
  const rename = page.getByRole("dialog", {name:"重命名笔记库"});
  await dialog.getByRole("button", {name:"重命名 工作"}).click();
  assert.equal(await dialog.getByRole("button", {name:"重命名 生活"}).count(), 0);
  await rename.getByLabel("笔记库名称").fill("工作资料");
  await rename.getByRole("button", {name:"保存", exact:true}).click();
  await dialog.getByRole("button", {name:"重命名 工作资料"}).waitFor();
  const library = await page.evaluate(() => JSON.parse(localStorage.getItem("mac-library:alice")));
  assert.equal(library.vaults.find(v => v.id === "one").name, "工作资料");
  assert.equal(library.last, "one");
  await dialog.getByRole("button", {name:"我的分享"}).click();
  await dialog.getByRole("heading", {name:"工作资料"}).waitFor();
  await dialog.getByText("草稿.txt", {exact:true}).waitFor();
  await dialog.getByRole("button", {name:"停止分享"}).click();
  await page.locator(".action-dialog").getByRole("button", {name:"停止分享"}).click();
  await dialog.getByText("暂无有效分享").waitFor();
  await dialog.getByRole("button", {name:"设备与同步"}).click();
  await dialog.getByRole("button", {name:"同步所有笔记库"}).waitFor();
  await dialog.getByText(String.raw`C:\Users\测试\Documents\alice`, {exact:true}).waitFor();
  const auto = dialog.getByRole("switch", {name:"前台自动同步"});
  assert.equal(await auto.isChecked(), true);
  assert.equal(await page.evaluate(() => window.log.filter(([cmd]) => cmd === "sync").length), 3,
    "viewing settings preserves the two initial sync attempts and one retry");
  await dialog.getByRole("button", {name:"同步所有笔记库"}).click();
  await auto.click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("mac-library:alice")).auto), false);
  await dialog.getByRole("button", {name:"关闭个人设置"}).click();
  assert.match(await editor.innerText(), /保留这次编辑/);
  await page.getByRole("button", {name:"分享", exact:true}).click();
  await share.getByRole("button", {name:"分享已保存版本"}).waitFor();
  await share.getByRole("button", {name:"取消"}).click();
  await page.getByRole("button", {name:"打开个人设置"}).click();
  await dialog.getByRole("button", {name:"笔记库管理"}).click();
  const settingsCreateBook = dialog.getByRole("button", {name:"新建笔记库", exact:true});
  assert.equal(await settingsCreateBook.innerText(), "新建笔记库");
  const naming = page.getByRole("dialog", {name:"新建笔记库"});
  await settingsCreateBook.press("Enter");
  await naming.getByLabel("笔记库名称").fill("保留旧草稿");
  await naming.getByRole("button", {name:"创建", exact:true}).click();
  await page.locator(".action-dialog").getByRole("button", {name:"取消"}).click();
  await naming.waitFor({state:"hidden"});
  await dialog.getByRole("button", {name:"关闭个人设置"}).click();
  assert.match(await editor.innerText(), /保留这次编辑/);
  assert.equal(await page.evaluate(() => window.log.filter(([cmd, args]) => cmd === "account_vaults" && args.create).length), 0);
  await chooseOption(select, "生活");
  const confirm = page.locator(".action-dialog");
  await confirm.getByRole("button", {name: "取消"}).click();
  await confirm.waitFor({state: "hidden"});
  assert.match(await editor.innerText(), /保留这次编辑/);
  assert.deepEqual(await choiceLabels(select, true), ["工作资料"]);
  await chooseOption(select, "生活");
  await confirm.getByRole("button", {name: "放弃编辑"}).click();
  await page.waitForFunction(() => !document.querySelector(".document .cm-content"));
  assert.deepEqual(
    await page.evaluate(() =>
      window.log
        .filter(([cmd]) => cmd === "sync")
        .map(([, args]) => args.vault),
    ),
    ["one", "two", "two", "one", "two"],
  );
  // Drive real saves with the periodic timer disabled so it cannot hide a lost upload.
  await chooseOption(select, "工作资料");
  await draftButton.click();
  const syncCalls = () => page.evaluate(() => window.log.filter(([cmd]) => cmd === "sync").map(([, args]) => args.vault));
  const baseline = (await syncCalls()).length;
  async function saveText(text) {
    await editor.fill(text);
    await page.getByRole("button", {name: "保存", exact: true}).click();
    await page.getByRole("button", {name: "已存本机", exact: true}).waitFor();
  }
  async function toggleAuto() {
    await page.getByRole("button", {name:"打开个人设置"}).click();
    await dialog.getByRole("button", {name:"设备与同步"}).click();
    await auto.click();
    await dialog.getByRole("button", {name:"关闭个人设置"}).click();
  }
  await saveText("manual only");
  await page.clock.fastForward(1500);
  assert.equal((await syncCalls()).length, baseline);
  await toggleAuto();
  await page.evaluate(() => { window.rejectSave = true; });
  await editor.fill("retry draft");
  await page.getByRole("button", {name:"保存", exact:true}).click();
  await page.getByText(/未写入磁盘/).waitFor();
  await page.clock.fastForward(1500);
  assert.equal((await syncCalls()).length, baseline);
  await page.evaluate(() => { window.rejectSave = false; window.holdUpload = true; });
  await saveText("first");
  await saveText("second");
  await page.clock.fastForward(1000);
  assert.deepEqual((await syncCalls()).slice(baseline), ["one"], "two saves promptly sync only the edited vault once");
  await saveText("during upload");
  await page.clock.fastForward(1000);
  assert.equal((await syncCalls()).length, baseline + 1);
  await page.evaluate(() => window.releaseUpload());
  await page.clock.fastForward(1000);
  await page.waitForFunction(n => window.log.filter(([cmd]) => cmd === "sync").length === n, baseline + 2);
  await page.evaluate(() => sessionStorage.setItem("offline", "1"));
  await saveText("offline changes");
  await page.clock.fastForward(1000);
  assert.equal((await syncCalls()).length, baseline + 2);
  await page.evaluate(() => { sessionStorage.removeItem("offline"); window.dispatchEvent(new Event("online")); });
  await page.waitForFunction(n => window.log.filter(([cmd]) => cmd === "sync").length === n, baseline + 4);
  await page.evaluate(() => { window.holdUpload = true; window.releaseUpload = undefined; });
  await saveText("save before periodic pull");
  await page.clock.fastForward(1000);
  await page.waitForFunction(() => !!window.releaseUpload);
  await page.evaluate(() => { window.tickSync(); window.tickSync(); window.releaseUpload(); });
  await page.waitForFunction(n => window.log.filter(([cmd]) => cmd === "sync").length === n, baseline + 7);
  assert.deepEqual((await syncCalls()).slice(-3), ["one", "one", "two"], "a queued periodic pass also pulls other vaults");
  await toggleAuto();
  await chooseOption(select, "生活");
  await page.evaluate(() => sessionStorage.setItem("offline", "1"));
  await page.reload();
  await select.waitFor();
  assert.equal((await choiceLabels(select, true))[0], "生活");
  assert.equal(await page.evaluate(() => window.log.some(([cmd]) => cmd === "sync")), false);
  const button = name => page.getByRole("button", {name, exact: true});
  await button("打开个人设置").click();
  const settings = page.getByRole("dialog", {name: "个人设置"});
  await settings.getByText(oldServer, {exact: true}).waitFor();
  await settings.getByText(/连接被拒绝/).waitFor();
  await button("退出登录").waitFor();
  assert.equal(await button("修改密码").isVisible(), false);
  await page.evaluate(() => {
    sessionStorage.removeItem("offline");
    sessionStorage.setItem("holdRefresh", "1");
  });
  await button("重新连接").click();
  await settings.getByRole("status").filter({hasText: "正在连接"}).waitFor();
  await page.waitForFunction(() => !!window.releaseRefresh);
  await page.evaluate(() => { sessionStorage.removeItem("holdRefresh"); window.releaseRefresh(); });
  await button("修改密码").waitFor();
  assert.equal(await button("重新连接").isVisible(), false);
  // A failed refresh must still allow a return to the login/server selector.
  await page.evaluate(() => sessionStorage.setItem("offline", "1"));
  await page.reload();
  await button("打开个人设置").click();
  await settings.getByText(/连接被拒绝/).waitFor();
  await button("退出登录").click();
  await button("切换服务器").click();
  await chooseOption(page.getByLabel("已保存的服务器"), /WeNote 默认服务器/);
  await button("使用此服务器").click();
  await page.evaluate(() => sessionStorage.removeItem("offline"));
  await login("alice");
  await select.waitFor();
  assert.equal((await choiceLabels(select, true))[0], "生活");
  assert.equal(
    await page.evaluate(
      () => window.log.filter(([cmd]) => cmd === "choose_storage").length,
    ),
    0,
  );
  await logout();
  assert.equal(await page.locator("#open-editor").isVisible(), false);
  await login("bob");
  await choose();
  const locationLabel = page.locator(".empty-library form p");
  const persistedRoot = () => page.evaluate(() => JSON.parse(localStorage.getItem("mac-library:bob")).root);
  assert.equal(await locationLabel.innerText(), "笔记库存储位置\n" + String.raw`C:\Users\测试\Documents\bob`);
  assert.equal(await persistedRoot(), String.raw`\\?\C:\Users\测试\Documents\bob`);
  for (const [root, display] of [
    [String.raw`\\?\Volume{example}\笔记`, String.raw`\\?\Volume{example}\笔记`],
    ["/Users/test/笔记", "/Users/test/笔记"],
    [String.raw`D:\dir`, String.raw`D:\dir`],
    [String.raw`\\?\UNC\server\share\笔记`, String.raw`\\server\share\笔记`],
  ]) {
    await button("退出账号").click();
    await page.evaluate(path => localStorage.setItem("location:bob", path), root);
    await login("bob");
    assert.equal(await locationLabel.innerText(), "笔记库存储位置\n" + display);
    assert.equal(await persistedRoot(), root);
  }
  await page.getByRole("button", { name: "创建第一个笔记库" }).click();
  await select.waitFor();
  assert.deepEqual(await choiceLabels(select), [
    "我的笔记",
  ]);
  const beforeStaleSave = (await syncCalls()).length;
  await page.evaluate(() => window.aliceSaved("three"));
  await page.clock.fastForward(1000);
  assert.equal((await syncCalls()).length, beforeStaleSave, "a late save from Alice must not sync Bob's vault");
  await page.setViewportSize({width:860, height:800});
  await button("打开个人设置").click();
  await dialog.getByRole("button", {name:"笔记库管理"}).click();
  const createBook = dialog.getByRole("button", {name:"新建笔记库", exact:true});
  await createBook.click();
  assert.ok(await naming.getByRole("button", {name:"创建", exact:true}).isDisabled());
  await naming.getByLabel("笔记库名称").fill("  桌面新库  ");
  await page.evaluate(() => {window.failNewSync = true;});
  await naming.getByRole("button", {name:"创建", exact:true}).dblclick();
  await naming.getByRole("alert").filter({hasText:/已创建/}).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("mac-library:bob")).last), "three");
  await page.evaluate(() => {window.failNewSync = false;});
  await naming.getByRole("button", {name:"重试打开"}).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("mac-library:bob")).last === "added-1");
  await page.setViewportSize({width:1280, height:800});
  assert.deepEqual(await choiceLabels(select), ["我的笔记", "桌面新库"]);
  assert.equal(await page.evaluate(() => window.log.filter(([cmd, args]) => cmd === "account_vaults" && args.create === "桌面新库").length), 1);
  await chooseOption(select, "我的笔记");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("mac-library:bob")).last === "three");
  await select.click();
  await page.getByRole("option", {name:"我的笔记", exact:true, selected:true}).waitFor();
  await select.press("Escape");
  await button("打开个人设置").click();
  await button("笔记库管理").click();
  await dialog.getByRole("button", {name:"清理本机副本",exact:true}).click();
  const cleanup = page.getByRole("dialog", {name:"清理本机副本",exact:true});
  assert.ok(await cleanup.getByLabel("已删除的旧库").isChecked());
  assert.equal(await cleanup.getByLabel("有草稿的库").isChecked(),false);
  await cleanup.getByText("1 项本机变更或保留文件").click();await cleanup.getByText("未同步 · 草稿.md").waitFor();
  await cleanup.getByRole("button",{name:"先导出"}).last().click();await cleanup.getByRole("status").filter({hasText:"已导出"}).waitFor();
  await cleanup.getByRole("button",{name:"删除本机副本",exact:true}).click();
  await cleanup.getByRole("button",{name:"返回检查"}).click();
  assert.equal(await page.evaluate(()=>!!window.copyPaused),false);
  await cleanup.getByRole("button",{name:"删除本机副本",exact:true}).click();
  await cleanup.getByRole("button",{name:"确认删除本机副本"}).click();
  await cleanup.getByRole("status").filter({hasText:"已清理 1"}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.log.find(([cmd])=>cmd==="cleanup_remove")[1]),{owner:"bob",items:[{key:"copy",stamp:"seen"}]});
  await cleanup.getByRole("button",{name:"关闭",exact:true}).click();
  const secondary = button("删除 桌面新库");
  await secondary.click();
  const deletion = page.getByRole("dialog", {name:"永久删除"});
  await deletion.getByText(/桌面新库/).waitFor();
  await deletion.getByRole("button", {name:"取消"}).click();
  await page.evaluate(() => {window.rejectDelete = true;});
  await secondary.click();
  await deletion.getByRole("button", {name:"永久删除"}).click();
  await dialog.getByRole("alert").filter({hasText:/删除请求失败/}).waitFor();
  await page.evaluate(() => {window.rejectDelete = false;});
  await secondary.click();
  await deletion.getByRole("button", {name:"永久删除"}).click();
  await secondary.waitFor({state:"hidden"});
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("mac-library:bob")).last), "three");
  await button("删除 我的笔记").click();
  await deletion.getByRole("button", {name:"永久删除"}).click();
  await button("创建第一个笔记库").waitFor();
  await button("创建第一个笔记库").click();
  await select.waitFor();
  assert.deepEqual(await choiceLabels(select), ["我的笔记"]);
  // Native uninstallation uses the same review while leaving the user's decision explicit.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("wenote-cleanup", {detail:{mode:"uninstall"}})));
  const uninstall = page.getByRole("dialog", {name:"卸载 WeNote", exact:true});
  const wipe = uninstall.getByRole("checkbox", {name:"同时清除本机所有个人数据"});
  assert.equal(await wipe.isChecked(), false);
  await uninstall.getByRole("button", {name:"卸载 WeNote", exact:true}).click();
  await uninstall.getByRole("button", {name:"返回检查"}).click();
  assert.equal(await wipe.isChecked(), false);
  await uninstall.getByRole("button", {name:"卸载 WeNote",exact:true}).click();
  await uninstall.getByRole("button", {name:"确认卸载"}).click();
  assert.deepEqual(await page.evaluate(() => window.log.filter(([cmd]) => ["cleanup_reset","cleanup_finish_uninstall"].includes(cmd))), [["cleanup_finish_uninstall",{confirmed:true}]]);
  console.log(
    "PASS desktop setup, retry, automatic editor, vault switching, restore, relogin and empty second account",
  );
} finally {
  await browser.close();
}
