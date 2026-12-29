import { choose as chooseOption, labels } from "./choices.mjs";
// Run against a disposable emulator with the debug APK installed.
import { fileURLToPath } from "node:url";
import { pack } from "../plugin-sdk/pack.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { _android } from "playwright-core";
import { checkDensityChange, checkLoginLayout } from "./android-login-layout.mjs";
const pkg = "com.wenote.desktop",
  origin = process.env.WENOTE_TEST_ORIGIN;
const serial = process.env.ANDROID_SERIAL;
assert.match(
  serial || "",
  /^emulator-\d+$/,
  "Select the disposable test emulator with ANDROID_SERIAL",
);
const adb = (...args) =>
  execFileSync("adb", ["-s", serial, ...args], {
    encoding: "utf8",
    timeout: 30000,
  });
const devices = await _android.devices({
  omitDriverInstall: true,
  port: Number(process.env.ANDROID_ADB_SERVER_PORT || 5037),
});
const device = devices.find((d) => d.serial() === serial);
assert.ok(device);
const port = "tcp:" + new URL(origin).port;
let cdp;
async function launch({ selectTestServer = false } = {}) {
  adb("shell", "am", "start", "-W", "-n", pkg + "/.MainActivity");
  const socketName =
    "webview_devtools_remote_" + adb("shell", "pidof", pkg).trim();
  // A new WebView exposes its socket before Chromium creates the page target.
  const forward = adb("forward", "tcp:0", "localabstract:" + socketName).trim();
  try {
    for (let i = 0; i < 100; i++) {
      const targets = await fetch(`http://127.0.0.1:${forward}/json/list`, {
        signal: AbortSignal.timeout(1000),
      })
        .then((r) => r.json())
        .catch(() => []);
      if (
        targets.some(
          (t) => t.type === "page" && t.url.includes("tauri.localhost"),
        )
      )
        break;
      if (i === 99) throw Error("Android WebView page did not load");
      await delay(150);
    }
  } finally {
    adb("forward", "--remove", "tcp:" + forward);
  }
  const page = await (
    await device.webView({ socketName }, { timeout: 60000 })
  ).page();
  cdp = await page.context().newCDPSession(page);
  page.setDefaultTimeout(20000);
  if (selectTestServer) {
    // Check the installed login layout against the disposable service's version policy.
    // An optional upgrade from a public server can otherwise cover the form mid-test.
    await page.evaluate(service => localStorage.setItem("origin", service), origin);
    await page.reload();
    await page.waitForFunction(service => document.querySelector("#origin")?.value === service &&
      document.querySelector("#login")?.inert === false, origin);
  }
  return page;
}
let token = "";
async function api(path, method = "GET", body) {
  const r = await fetch(origin + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  assert.ok(r.ok, await r.clone().text());
  return r;
}
try {
  const email = randomUUID() + "@example.invalid",
    password = "phase-three-android";
  await api("/api/v1/auth/register", "POST", { email, password });
  token = (
    await (await api("/api/v1/auth/login", "POST", { email, password })).json()
  ).access_token;
  const vault = await (
    await api("/api/v1/vaults", "POST", { name: "Android 验收" })
  ).json();
  const base = `/api/v1/vaults/${vault.id}`;
  const note = await (
    await api(base + "/files", "POST", {
      path: "原稿.md",
      content: Buffer.from("第一版").toString("base64"),
    })
  ).json();
  const logName = `mobile-${randomUUID().slice(0, 8)}.log`;
  await api(base + "/files", "POST", {
    path: "双链验收.md",
    content: Buffer.from("分屏\n\n可视化").toString("base64"),
  });
  await api(base + "/files", "POST", {
    path: logName,
    content: Buffer.from("离线日志").toString("base64"),
  });
  await api(base + "/files", "POST", {
    path: "插件.txt",
    content: Buffer.from("WN1\n离线插件").toString("base64"),
  });
  for (let i = 1; i <= 6; i++) {
    await api(base + "/files", "POST", {
      path: `资料/会议记录-${i}.md`,
      content: Buffer.from("讨论记录").toString("base64"),
    });
  }
  // CI emulators expose a hardware keyboard. Exercise the phone IME as well.
  adb("shell", "settings", "put", "secure", "show_ime_with_hard_keyboard", "1");
  adb("reverse", port, port);
  let page = await launch({ selectTestServer: true });
  console.log("Android login page loaded");
  await checkDensityChange(page, adb);
  await checkLoginLayout(page);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const loginHeight = await page.evaluate(() => visualViewport.height);
  const passwordField = page.getByLabel("密码");
  await tap(passwordField);
  await page.waitForFunction(height => visualViewport.height < height - 60, loginHeight);
  await passwordField.scrollIntoViewIfNeeded();
  const passwordBox = await passwordField.boundingBox();
  assert.ok(passwordBox.y >= 0 && passwordBox.y + passwordBox.height <= await page.evaluate(() => innerHeight + 1));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  adb("shell", "input", "keyevent", "KEYCODE_BACK");
  await page.waitForFunction(height => visualViewport.height >= height - 4, loginHeight);
  await page.getByRole("button", { name: "切换服务器", exact: true }).click();
  await page.getByLabel("服务地址").fill(origin);
  await page.getByRole("button", { name: "添加并使用", exact: true }).click();
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await button("登录").click();
  await button("文件树更多").waitFor();
  execFileSync("python3", [fileURLToPath(new URL("./android-assistant-header.py", import.meta.url))], { stdio: "inherit" });
  const second = await (await api("/api/v1/vaults", "POST", { name: "读书笔记" })).json();
  const journalSettings = `/api/v1/vaults/${second.id}/journal-settings`;
  await api(journalSettings, 'PATCH', {changes:{directory:'桌面日记', templateDirectory:'我的模板', monthTemplate:'month'}});
  await api(`/api/v1/vaults/${second.id}/files`, "POST", {
    path: "读书摘录.md", content: Buffer.from("第二个笔记库").toString("base64"),
  });
  async function switchBook(name) {
    await tap(page.locator(".ant-select").filter({has: page.getByRole("combobox", {name: "切换笔记库"})}));
    await tap(page.getByRole("option", { name, exact: true }));
  }
  await switchBook("读书笔记");
  await button("读书摘录.md").waitFor();
  assert.equal(await button("原稿.md").count(), 0);
  adb("shell", "am", "force-stop", pkg);
  page = await launch();
  await button("读书摘录.md").waitFor();
  await button('打开个人设置').click();
  await button('日历与日记').click();
  const directory = page.getByRole('combobox',{name:'日记目录'});
  await page.waitForFunction(() => document.querySelector('#journal-directory')?.value === '桌面日记');
  await button('月记').click();
  const defaultBody = page.getByRole('combobox',{name:'默认正文模板'});
  assert.deepEqual(await labels(defaultBody), ['空白']);
  await tap(button('写入默认模板'));
  await page.getByRole('status').filter({hasText:'我的模板 · 写入 3 个'}).waitFor();
  await tap(button('写入默认模板'));
  await page.getByRole('status').filter({hasText:'保留 3 个'}).waitFor();
  assert.deepEqual(await labels(defaultBody), ['空白', ...['每日记录','月度复盘','年度回顾'].map(name=>`我的模板/${name}.md`).sort()]);
  assert.deepEqual(await labels(defaultBody,true), ['我的模板/月度复盘.md']);
  await chooseOption(defaultBody,'我的模板/月度复盘.md');
  await directory.fill('APK 日记');
  await button('保存日记设置').click();
  await page.getByRole('dialog',{name:'个人设置'}).getByText('已保存',{exact:true}).waitFor();
  let current;
  for (let attempt = 0; attempt < 30; attempt++) {
    current = await (await api(journalSettings)).json();
    if (current.directory === 'APK 日记' && current.monthTemplate === '我的模板/月度复盘.md') break;
    await delay(150);
  }
  assert.equal(current.directory, 'APK 日记');
  assert.equal(current.monthTemplate, '我的模板/月度复盘.md');
  await button('关闭个人设置').click();
  console.log('Installed APK read desktop journal settings on cold restart, wrote three templates and synced a changed default');
  await switchBook("Android 验收");
  await button("原稿.md").waitFor();
  assert.equal(await button("读书摘录.md").count(), 0);
  console.log("Installed APK passed Ant Design notebook switching, file isolation and cold restart");
  await button("双链验收.md").click();
  await editMarkdownSource();
  const source = page.getByLabel("笔记源码");
  await page.keyboard.press("End");
  await page.keyboard.insertText("[[");
  const meeting = page.getByRole("option", {name: /会议记录-1\.md/});
  await meeting.waitFor();
  await page.keyboard.insertText("会议记录-1");
  await tap(meeting);
  assert.match(await source.innerText(), /\[\[资料\/会议记录-1\.md\]\]/);
  await button("更多操作").click();
  await button("编辑模式").click();
  await button("可视化编辑").click();
  const paragraph = page.locator(".milkdown .ProseMirror > p").last();
  await tap(paragraph);
  await page.keyboard.press("End");
  await page.keyboard.insertText("[[");
  const original = page.getByRole("option", {name: /原稿\.md/});
  await original.waitFor();
  await page.keyboard.insertText("原稿");
  await tap(original);
  assert.match(await paragraph.innerText(), /\[\[原稿\.md\]\]/);
  // The phone IME is open and “完成” also needs space in the header.
  const phoneTitle = page.locator(".phone-document-head h1");
  const titleLayout = await phoneTitle.evaluate((title) => {
    const rect = title.getBoundingClientRect();
    const actions = title.parentElement.querySelector(".phone-document-actions");
    return {
      text: title.textContent,
      clipped: [title, ...title.querySelectorAll("span")].some((part) => part.scrollWidth > part.clientWidth + 1),
      overlaps: rect.right > actions.getBoundingClientRect().left + 1,
      width: rect.width,
    };
  });
  assert.equal(titleLayout.text, "双链验收.md");
  assert(titleLayout.width > 0 && !titleLayout.clipped && !titleLayout.overlaps, JSON.stringify(titleLayout));
  await button("完成").click();
  const reading = page.locator(".reading");
  await reading.getByRole("link", {name: "原稿.md"}).click();
  await reading.getByText("第一版", {exact: true}).waitFor();
  await button("返回笔记列表").click();
  await button("双链验收.md").click();
  await reading.getByRole("link", {name: "原稿.md"}).waitFor();
  await reading.getByRole("link", {name: "资料/会议记录-1.md"}).click();
  await reading.getByText("讨论记录", {exact: true}).waitFor();
  await button("返回笔记列表").click();
  console.log("Installed APK passed [[ touch selection in split and visual editors, save, reopen and follow");
  await button("打开个人设置").click();
  await button("设备与同步").click();
  await page.getByRole("switch", {name:"Android 后台同步"}).click();
  await page.waitForFunction(
    () =>
      document.querySelector("#background").checked &&
      document.querySelector("#vault").disabled,
  );
  console.log("Initial sync and scheduling passed");
  adb("reverse", "--remove", port);
  adb("shell", "am", "force-stop", pkg);
  page = await launch();
  async function tap(locator) {
    await locator.click({ trial: true });
    const rect = await locator.boundingBox();
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      ],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  const systemBack = () => adb("shell", "input", "keyevent", "KEYCODE_BACK");
  const dialog = page.getByRole("dialog");
  const item = (name) => page.getByRole("menuitem", { name, exact: true });
  await button("文件树更多").waitFor();
  async function fileActions(name) {
    await tap(button("选择"));
    await tap(button(name));
    await tap(button("更多"));
    await tap(button("项目操作…"));
  }
  const target = await button("选择").boundingBox();
  assert(target.width >= 48 && target.height >= 48);
  const scroll = page.locator(".list-scroll");
  const list = await scroll.boundingBox();
  const start = { x: list.x + 40, y: list.y + list.height - 24 };
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [start],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: start.x, y: start.y - 100 }],
  });
  await delay(600);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  assert(
    await scroll.evaluate((el) => el.scrollTop > 0),
    "Dragging scrolls the list",
  );
  assert.equal(await dialog.isVisible(), false);
  await button("笔记").click();
  await page.getByRole("tree", { name: "笔记和文件夹" }).waitFor();
  await tap(button("新建"));
  await button("Markdown").waitFor();
  await button("思维导图").waitFor();
  await button("上传文件").waitFor();
  await button("上传文件夹").waitFor();
  await button("新建文件夹").waitFor();
  systemBack();
  await tap(button("折叠资料"));
  await button("会议记录-1.md").waitFor({state: "hidden"});
  await tap(button("展开资料"));
  await button("会议记录-1.md").waitFor();
  await tap(button("笔记"));
  await fileActions("原稿.md");
  await tap(item("新建"));
  await item("Markdown").waitFor();
  await item("新建文件夹").waitFor();
  systemBack();
  await item("复制").waitFor();
  systemBack();
  await dialog.waitFor({ state: "hidden" });
  const row = button("原稿.md");
  await row.waitFor();
  await row.scrollIntoViewIfNeeded();
  await fileActions("原稿.md");
  await item("复制").waitFor();
  const bounds = await dialog.boundingBox();
  assert(
    Math.abs(
      bounds.y + bounds.height - (await page.evaluate(() => innerHeight)),
    ) < 2,
    "Actions sit at the bottom edge",
  );
  await item("复制").click();

  await dialog.getByRole("button", { name: "确定", exact: true }).click();
  await button("原稿 副本.md").waitFor();
  await fileActions("原稿 副本.md");
  await item("重命名").click();
  await dialog.getByLabel("名称").fill("临时.md");
  await dialog.getByRole("button", { name: "确定", exact: true }).click();
  await fileActions("临时.md");
  await item("导出为PDF").click();
  await dialog.getByText("第一版", { exact: true }).waitFor();
  await dialog.getByRole("button", { name: "打印 / 保存为 PDF" }).click();
  let printing = false;
  for (let i = 0; i < 30; i++) {
    if (
      /mCurrentFocus=Window\{[^\n]*printspooler/i.test(
        adb("shell", "dumpsys", "window"),
      )
    ) {
      printing = true;
      break;
    }
    await delay(150);
  }
  assert(printing, "Android system print dialog");
  adb("shell", "input", "keyevent", "4");
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await fileActions("临时.md");
  await item("删除").click();
  await dialog.getByRole("button", { name: "确认删除" }).click();
  await button("临时.md").waitFor({ state: "detached" });

  console.log(
    "Android file actions, offline copy/rename/delete and native print passed",
  );
  await button("原稿.md").click();
  await tap(button("更多操作"));
  await tap(button("编辑模式"));
  await button("可视化编辑").waitFor();
  await button("分屏编辑").waitFor();
  systemBack();
  await dialog.getByRole("heading", {name: "更多操作"}).waitFor();
  systemBack();
  await dialog.waitFor({ state: "hidden" });
  await button("返回笔记列表").waitFor();
  async function editMarkdownSource() {
    await tap(button("更多操作"));
    await tap(button("编辑模式"));
    await tap(button("分屏编辑"));
    await tap(page.getByLabel("笔记源码").locator(".cm-line").first());
  }
  const readingHeight = await page.evaluate(() => visualViewport.height);
  await editMarkdownSource();
  try {
    await page.waitForFunction((h) => visualViewport.height < h - 80, readingHeight);
  } catch (error) {
    console.error("Keyboard viewport", readingHeight, await page.evaluate(() => ({
      visible: visualViewport.height, layout: innerHeight, focus: document.activeElement?.getAttribute("aria-label"),
    })), adb("shell", "dumpsys", "input_method").match(/mInputShown=\w+/)?.[0]);
    throw error;
  }
  // Select through CodeMirror so the WebView replaces the original line instead of prepending.
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("手机离线编辑");
  assert.equal(await page.getByLabel("笔记源码").innerText(), "手机离线编辑");
  systemBack();
  await page.waitForFunction((h) => visualViewport.height >= h - 4, readingHeight);
  await button("完成").waitFor();
  await tap(button("返回笔记列表"));
  await tap(button("原稿.md"));
  assert.equal(await page.getByLabel("笔记源码").innerText(), "手机离线编辑");
  await tap(button("完成"));
  await page.getByText("已保存到本地目录").waitFor();
  console.log("Offline restart and save passed");
  const pickLocal = async (p) => {
    if (await button("返回笔记列表").isVisible())
      await tap(button("返回笔记列表"));
    await button(p).click();
    await page.locator(".phone-document-head").getByRole("heading", { name: p, exact: true }).waitFor();
  };
  async function openSettings(section) {
    if (await button("关闭个人设置").isVisible()) await button("关闭个人设置").click();
    if (await button("返回笔记列表").isVisible()) await tap(button("返回笔记列表"));
    await button("打开个人设置").click();
    await button(section).click();
  }
  if (await button('返回笔记列表').isVisible()) await tap(button('返回笔记列表'));
  await tap(button('打开个人设置'));
  await tap(button('MCP 连接'));
  await page.getByLabel('允许新建、修改和移入回收站').check();
  await button('授权当前笔记库').click();
  const credential = await page.getByLabel('连接令牌（仅此次显示）').inputValue();
  const result = await page.evaluate(async token => {
    const call = async (name, args) => {
      const {result} = await window.weNoteMCP.request({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}},token);
      if (result.isError) throw Error(JSON.stringify(result.structuredContent));
      return result.structuredContent;
    };
    const base = note => ({file_id:note.file_id,base_path:note.path,base_version_id:note.version_id,operation_id:crypto.randomUUID()});
    const note = await call('create_note',{path:'手机验收.mind.json',kind:'mindmap',root_topic:'根',operation_id:crypto.randomUUID()});
    const edited = await call('edit_mindmap',{...base(note),operations:[{op:'add_node',parent_id:note.root_node_id,topic:'离线节点'}]});
    const {nodes} = await call('read_mindmap_nodes',{file_id:note.file_id,query:'离线节点'});
    const deleted = await call('delete_note',base(edited));
    return {topic:nodes[0]?.topic,trashed:deleted.trashed};
  },credential);
  assert.deepEqual(result,{topic:'离线节点',trashed:true});
  await page.getByRole('group', {name:'本机助手'}).getByRole('button', {name:/更多操作/}).click();
  await page.getByRole('menuitem', {name:'撤销连接'}).click();
  await page.getByRole('dialog', {name:/撤销.*本机助手/}).getByRole('button', {name:'撤销连接'}).click();
  await button('关闭个人设置').click();
  console.log('Android MCP created, edited, queried and trashed an offline mind map');
  await pickLocal(logName);
  await tap(button("编辑"));
  const plain = page.getByRole("textbox", { name: "纯文本正文" });
  await plain.fill("周五验收");
  await tap(button("完成"));
  await pickLocal("原稿.md");
  await pickLocal(logName);
  await page.locator(".document-mode > pre").filter({ hasText: "周五验收" }).waitFor();
  await tap(button("更多操作"));
  await button("下载原文件").click();
  let picker = false;
  for (let i = 0; i < 30; i++) {
    picker = /mCurrentFocus=Window\{[^\n]*documentsui/i.test(
      adb("shell", "dumpsys", "window"),
    );
    if (picker) break;
    await delay(200);
  }
  assert.ok(picker, "Android document export picker opened");
  const hierarchy = "/data/local/tmp/wenote-export-picker.xml";
  adb("shell", "uiautomator", "dump", hierarchy);
  const layout = adb("shell", "cat", hierarchy);
  const save = layout.match(
    /<node\b[^>]*resource-id="[^"]*:(?:id\/button_save|id\/button1)"[^>]*>/,
  )?.[0];
  assert.ok(save, "Document picker has a Save button");
  const [, left, top, right, bottom] = save
    .match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    .map(Number);
  adb(
    "shell",
    "input",
    "tap",
    String(Math.floor((left + right) / 2)),
    String(Math.floor((top + bottom) / 2)),
  );
  let exported = "";
  for (let i = 0; i < 25; i++) {
    const file = adb(
      "shell",
      "find",
      "/storage/emulated/0/Download",
      "-name",
      logName,
    ).trim();
    if (file) {
      exported = adb("shell", "cat", file);
      if (exported.includes("周五验收")) break;
    }
    await delay(200);
  }
  if (!exported) console.error("Files in emulator Downloads", adb("shell", "ls", "-1", "/storage/emulated/0/Download"));
  assert.equal(exported, "周五验收", `Expected original file ${logName} in Downloads`);
  await openSettings("编辑与插件");
  const sample = await pack(
    fileURLToPath(new URL("../plugin-sdk/example", import.meta.url)),
  );
  await page.getByLabel("安装本地插件包").evaluate((input, b64) => {
    const dt = new DataTransfer();
    dt.items.add(
      new File(
        [Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))],
        "example.zip",
        { type: "application/zip" },
      ),
    );
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, Buffer.from(sample).toString("base64"));
  await button("授权并安装").click();
  await button("关闭个人设置").click();
  await pickLocal("插件.txt");
  assert.equal(await page.getByLabel("插件文档").inputValue(), "离线插件");
  await page.getByLabel("插件文档").fill("离线保存成功");
  await button("保存").click();
  await button("保存").waitFor({ state: "hidden" });
  await pickLocal("原稿.md");
  await pickLocal("插件.txt");
  assert.equal(await page.getByLabel("插件文档").inputValue(), "离线保存成功");
  await pickLocal("原稿.md");
  console.log(
    "Android offline text, document picker and installed WASM codec passed",
  );
  await button("更多操作").click();
  await button("系统分享").click();
  for (let i = 0; i < 20; i++) {
    if (
      /mCurrentFocus=Window\{[^\n]*ChooserActivity/.test(
        adb("shell", "dumpsys", "window"),
      )
    )
      break;
    if (i === 19) throw Error("System sharesheet did not open");
    await delay(150);
  }
  adb("shell", "input", "keyevent", "KEYCODE_BACK");
  await openSettings("设备与同步");
  await api(base + "/files/" + note.file_id + "/content", "PUT", {
    base_version_id: note.version_id,
    content: Buffer.from("网页同时编辑").toString("base64"),
  });
  adb("reverse", port, port);
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  const added = await (await api("/api/v1/vaults", "POST", {name:"后台新增库"})).json();
  const backgroundFile = `后台-${randomUUID()}.md`;
  await api(`/api/v1/vaults/${added.id}/files`, "POST", {
    path:backgroundFile, content:Buffer.from("后台任务下载").toString("base64"),
  });
  adb("shell", "cmd", "jobscheduler", "run", "-f", pkg, "103");
  // A conflict copy becomes an independent file on the next scan.
  for (let i = 0; i < 60; i++) {
    const content = adb(
      "shell",
      "run-as",
      pkg,
      "find",
      ".",
      "-name",
      "*conflict*",
    );
    const downloaded = adb("shell", "run-as", pkg, "find", ".", "-name", backgroundFile);
    if (content.includes("conflict") && downloaded.includes(added.id)) break;
    if (i === 59)
      throw Error("Background sync did not preserve an offline conflict copy");
    await delay(500);
  }
  adb("shell", "am", "start", "-n", pkg + "/.MainActivity");
  await button("同步所有笔记库").click();
  let conflict;
  for (let i = 0; i < 40 && !conflict; i++) {
    const files = await (await api(base + "/files")).json();
    conflict = files.files.find((f) => f.path.includes("conflict"));
    if (!conflict) await delay(250);
  }
  assert.ok(conflict);
  assert.equal(
    await (await api(base + "/files/" + conflict.file_id + "/content")).text(),
    "手机离线编辑",
  );
  assert.equal(
    await (await api(base + "/files/" + note.file_id + "/content")).text(),
    "网页同时编辑",
  );
  await button("关闭个人设置").click();
  // Background sync replaced the original while its old editor was still mounted.
  await pickLocal("双链验收.md");
  await pickLocal("原稿.md");
  const syncedReading = page.locator(".reading");
  await syncedReading.getByText("网页同时编辑", {exact: true}).waitFor();
  await editMarkdownSource();
  const image = await page.getByLabel("笔记源码").evaluate(async (el) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1536;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 65536)
      crypto.getRandomValues(pixels.data.subarray(i, i + 65536));
    for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = 255;
    ctx.putImageData(pixels, 0, 0);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const file = new File([png], "手机图片.png", { type: "image/png" });
    const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const data = new DataTransfer();
    data.items.add(file);
    el.dispatchEvent(new ClipboardEvent("paste", {
      clipboardData: data, bubbles: true, cancelable: true,
    }));
    return { name: file.name, size: file.size,
      hash: "sha256:" + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("") };
  });
  assert.ok(image.size > (4 << 20), "PNG exercises multipart upload");
  await page.waitForFunction(
    name => document.querySelector(".cm-content")?.textContent.includes(`![${name}](`),
    image.name, { timeout: 90000 },
  );
  const assets = await (await api(base + "/assets")).json();
  const uploaded = assets.find(a => a.name === image.name);
  assert.equal(uploaded?.content_size, image.size);
  assert.equal(uploaded.content_hash, image.hash);
  await button("完成").click();
  await syncedReading.getByRole("img", {name: image.name}).waitFor();
  await openSettings("导出/导入");
  await chooseOption(page.getByLabel("图片链接"), "离线便携（使用包内图片）");
  await button("创建导出").click();
  const portableRow = page.locator(".row").filter({ hasText: "离线便携" });
  await portableRow.getByRole("button", { name: "下载 ZIP" }).click();
  await page.getByText(/已保存到 .*\.zip/).waitFor();
  await openSettings("账户与安全");
  await button("退出登录").click();
  await button("登录").waitFor();
  assert.equal(await button("打开笔记").isVisible(), false);
  await page.evaluate(() => localStorage.clear());
  adb("reverse", "--remove", port);
  adb("shell", "am", "force-stop", pkg);
  page = await launch({ selectTestServer: true });
  await button("登录").waitFor();
  assert.equal(await button("打开笔记").isVisible(), false);
  assert.equal(await button(conflict.path).isVisible(), false);
  adb("reverse", port, port);
  await page.getByRole("button", { name: "切换服务器", exact: true }).click();
  await page.getByLabel("服务地址").fill(origin);
  await page.getByRole("button", { name: "添加并使用", exact: true }).click();
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await button("登录").click();
  await button(conflict.path).waitFor();
  // A signed-in foreground session survives process death and loss of the WebView cache.
  await page.evaluate(() => localStorage.clear());
  adb("reverse", "--remove", port);
  adb("shell", "am", "force-stop", pkg);
  page = await launch();
  await button(conflict.path).click();
  await page.locator(".reading").getByText("手机离线编辑").waitFor();
  await tap(button("返回笔记列表"));
  await tap(button("文件树更多"));
  await tap(button("同步冲突"));
  const conflicts = page.getByRole("dialog", {name:"同步冲突"});
  await conflicts.getByRole("button", {name:`原稿.md · ${conflict.path}`}).click();
  await conflicts.getByRole("button", {name:"本地副本",exact:true}).click();
  assert.match(await conflicts.locator("section[data-side=local]").innerText(), /手机离线编辑/);
  await conflicts.getByRole("button", {name:"原笔记",exact:true}).click();
  await conflicts.getByRole("button", {name:"保留原笔记"}).click();
  await conflicts.getByText("没有待处理冲突。").waitFor();
  console.log(
    "Android emulator passed offline restart, system share, scheduled sync, conflict recovery, multipart image upload and portable ZIP download.",
  );
} finally {
  if (adb("reverse", "--list").includes(port + " "))
    adb("reverse", "--remove", port);
  await Promise.all(devices.map((d) => d.close()));
}
