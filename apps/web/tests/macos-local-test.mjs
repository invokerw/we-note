import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { choose } from "./choices.mjs";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:18947";
const official = "https://note.home.ergou.vip:2333";
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.route("https://client.test/**", route => {
    const file = new URL(route.request().url()).pathname.slice(1) || "index.html";
    return route.fulfill({path: fileURLToPath(new URL("../../client/dist/" + file, import.meta.url))});
  });
  await page.addInitScript(({origin, official}) => {
    window.calls = [];
    window.keysOpened = 0;
    window.aesCalls = [];
    for (const operation of ["generateKey", "encrypt", "decrypt"]) {
      const original = SubtleCrypto.prototype[operation];
      SubtleCrypto.prototype[operation] = function (algorithm, ...args) {
        if (algorithm?.name === "AES-GCM") window.aesCalls.push(operation);
        return original.call(this, algorithm, ...args);
      };
    }
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (name, ...rest) => {
      if (name === "wenote-model-credentials") window.keysOpened++;
      return open(name, ...rest);
    };
    const releaseAccount = {
      origin: official, owner: "release", email: "release@example.invalid",
      credential: {iv: [1], data: [2]},
    };
    if (!localStorage.getItem("mac-active-account")) {
      localStorage.setItem("mac-active-account", JSON.stringify(releaseAccount));
      localStorage.setItem("mac-library:release", JSON.stringify({ready:[], finished:[], vaults:[], root:"/release/notebooks"}));
      localStorage.setItem("origin", official);
    }
    const vaults = [{id: "test-book", name: "测试库"}];
    const contents = JSON.parse(localStorage.getItem('test-notebook-files') || '{}');
    const localTemplate = '模板/离线日记.md';
    const templateBody = '# {{ date }} {{ weekday }}\n{{ journalLink("month", 0) }}';
    window.moveLocalFile = (from, to) => {
      contents[to] = contents[from];
      delete contents[from];
      localStorage.setItem('test-notebook-files', JSON.stringify(contents));
    };
    async function invoke(command, args = {}) {
      window.calls.push([command, args]);
      switch (command) {
        case "macos_local_test_origin": return origin;
        case "account_storage_available": return true;
        case "login": return {
          owner: "tester", token: "access-test-secret", refresh: "refresh-test-secret",
          expires: new Date(0).toISOString(), vaults,
        };
        case "refresh": return {
          access_token: "rotated-access-secret", refresh_token: "rotated-refresh-secret",
          expires_at: new Date(Date.now() + 3600000).toISOString(),
        };
        case "account_location": return "/test-environment/notebooks/" + args.owner;
        case "account_vaults": return {vaults};
        case "sync": return {device_id:"test-device"};
        case "notebook":
          if (args.operation.action === 'journal_settings') {
            const key = 'test-remote-journal:' + args.vault;
            const {seed, changes} = args.operation.patch || {};
            const merged = {...seed, ...JSON.parse(localStorage.getItem(key) || '{}'), ...changes};
            if (args.operation.patch) localStorage.setItem(key, JSON.stringify(merged));
            return merged;
          }
          if (args.operation.action === "library") return {"测试笔记.md":"hash", [localTemplate]:"template-hash",
            ...Object.fromEntries(Object.keys(contents).map(path => [path, "local-hash"]))};
          if (args.operation.action === "save_bytes") {
            const {path, data, base} = args.operation;
            if (base === null && Object.hasOwn(contents, path)) throw Error("文件已存在");
            contents[path] = data;
            localStorage.setItem('test-notebook-files', JSON.stringify(contents));
            return "local-hash";
          }
          if (args.operation.action === "read_bytes") return {data: args.operation.path === localTemplate ? btoa(String.fromCharCode(...new TextEncoder().encode(templateBody))) : contents[args.operation.path] || "", hash:"local-hash"};
          if (args.operation.action === "reading_state") return {owner:true, verified:true, rules:[]};
          if (args.operation.action === "completed_syncs") return 0;
          return {};
        default: return null;
      }
    }
    window.__TAURI__ = {core: {invoke}};
  }, {origin, official});
  await page.goto("https://client.test/");
  await page.waitForFunction(() => !document.querySelector("#login").inert);
  const button = name => page.getByRole("button", {name, exact:true});
  assert.equal(await page.locator("#origin").inputValue(), origin, "first launch must select the isolated server even with v1.4 preferences");
  assert.equal(await button("切换服务器").isVisible(), false);
  const login = async () => {
    await page.getByLabel("邮箱").fill("tester@example.invalid");
    await page.getByLabel("密码").fill("login-test-secret");
    await button("登录").click();
    await button("测试笔记.md").waitFor();
  };
  const calls = command => page.evaluate(name => window.calls.filter(([cmd]) => cmd === name).map(([,args]) => args), command);
  const checkIsolation = async () => {
    assert.deepEqual(await page.evaluate(() => window.aesCalls), []);
    assert.equal(await page.evaluate(() => window.keysOpened), 0, "no credential database access, including swallowed failures");
    const persistedSecret = await page.evaluate(() => {
      const values = [...Object.values(localStorage), ...Object.values(sessionStorage)];
      return values.some(value => value.includes("-secret"));
    });
    assert.equal(persistedSecret, false);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("mac-active-account")).owner), "release");
    assert.equal(await page.evaluate(() => localStorage.getItem("origin")), official);
    assert.equal(await page.evaluate(() => "credential" in JSON.parse(localStorage.getItem("mac-local-test-account"))), false);
    assert.equal((await calls("choose_storage")).length, 0);
    assert.ok((await calls("notebook")).every(args => !args.operation.token || args.sessionOrigin === origin), "editor account commands must use the test server");
    const args = await page.evaluate(() => window.calls.map(([,args]) => args));
    assert.ok(args.every(call => !call.origin || call.origin === origin));
    assert.ok(args.every(call => call.owner !== "release"));
  };
  await login();
  assert.deepEqual((await calls("refresh")).map(args => args.token), ["refresh-test-secret"]);
  assert.equal((await calls("sync"))[0].token, "rotated-access-secret");
  await checkIsolation();
  await button("打开个人设置").click();
  await button("日历与日记").click();
  await page.getByRole("textbox", {name:"自定义格式"}).fill("YYYY/MM/YYYY-MM-DD");
  await page.getByRole("combobox", {name:"日记目录"}).fill("验收/日记");
  await choose(page.getByRole("combobox", {name:"默认正文模板"}), "模板/离线日记.md");
  await button("保存日记设置").click();
  await button("关闭个人设置").click();
  // A prior experimental build may have left ciphertext even within the test profile.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("mac-local-test-account"));
    localStorage.setItem("mac-local-test-account", JSON.stringify({...saved, credential:{iv:[3],data:[4]}}));
  });
  for (const offline of [true, false]) {
    await page.context().setOffline(offline);
    await page.reload();
    await button("测试笔记.md").waitFor();
    if (offline) {
      await button("显示日历").click();
      const popup = page.getByRole("dialog", {name:"日记月历"});
      const today = popup.locator('[aria-current="date"]');
      const key = (await today.getAttribute("aria-label")).split(" ")[1];
      const period = key.slice(0, 7), year = key.slice(0, 4);
      const path = `验收/日记/${year}/${key.slice(5,7)}/${key}.md`;
      const monthPath = `验收/日记/${period}.md`, yearPath = `验收/日记/${year}.md`;
      const creation = page.getByRole("dialog", {name:"创建笔记"});
      await today.click();
      await creation.getByText(path,{exact:false}).waitFor();
      await creation.getByRole("button",{name:"取消",exact:true}).click();
      assert.equal((await calls("notebook")).filter(call => call.operation.action === "save_bytes").length, 0);
      async function selectShortcut(label) {
        await button("打开个人设置").click();
        await button("日历与日记").click();
        await choose(page.getByRole("combobox", {name:"快捷入口"}), label);
        await button("关闭个人设置").click();
        assert.deepEqual(await page.locator(".journal-shortcuts button").allInnerTexts(), [label, ""]);
      }
      for (const [label, target] of [["今日", path], ["今月", monthPath], ["今年", yearPath]]) {
        if (label !== "今日") await selectShortcut(label);
        await button(label).click();
        await creation.getByText(target,{exact:false}).waitFor();
        await creation.getByRole("button",{name:"创建笔记",exact:true}).click();
        await page.locator(`.document-head h1[title="${target}"]`).waitFor();
      }
      await selectShortcut("今日");
      await button("今日").click();
      await page.locator(`.document-head h1[title="${path}"]`).waitFor();
      const files = await page.evaluate(() => JSON.parse(localStorage.getItem('test-notebook-files')));
      const offlineBody = Buffer.from(files[path], 'base64').toString('utf8');
      assert.ok(offlineBody.startsWith('# ' + key + ' 星期'));
      assert.ok(offlineBody.endsWith('[[/' + monthPath + ']]'));
      assert.deepEqual(Object.keys(files).sort(), [path, monthPath, yearPath].sort());
      const writes = (await calls("notebook")).filter(call => call.operation.action === "save_bytes");
      assert.equal(writes.length, 3);
      assert.ok(writes.every(call => call.operation.base === null && call.vault === 'test-book'));
      await page.evaluate(path => window.moveLocalFile(path, '归档/旧日记.md'), path);
      await button("今日").click();
      await creation.getByText(path,{exact:false}).waitFor();
      await creation.getByRole("button",{name:"创建笔记",exact:true}).click();
      await page.waitForFunction(p => Object.hasOwn(JSON.parse(localStorage.getItem('test-notebook-files')), p), path);
      assert.equal((await calls('notebook')).filter(call => call.operation.action === 'save_bytes').length, 4);
    }
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await button("打开个人设置").click();
    await button("重新登录").waitFor();
    assert.equal((await calls("refresh")).length, 0);
    assert.equal((await calls("sync")).length, 0);
    await checkIsolation();
  }
  await button("重新登录").click();
  await login();
  assert.equal((await calls("sync")).length, 1);
  await checkIsolation();
  await page.evaluate(otherOrigin => {
    const account = JSON.parse(localStorage.getItem("mac-local-test-account"));
    localStorage.setItem("mac-local-test-account", JSON.stringify({...account, origin: otherOrigin}));
  }, official);
  await page.reload();
  await page.waitForFunction(() => !document.querySelector("#login").inert);
  assert.ok(await button("登录").isVisible());
  assert.equal(await page.evaluate(() => localStorage.getItem("mac-local-test-account")), null);
  assert.equal((await calls("account_location")).length, 0);
  assert.equal((await calls("refresh")).length, 0);
  console.log("PASS isolated server, v1.4 profile, in-memory rotation, offline journal creation and reopening, online restart, relogin");
} finally {
  await browser.close();
}
