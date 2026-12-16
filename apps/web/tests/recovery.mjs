import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = process.env.WENOTE_TEST_ORIGIN;
let token;
async function post(path, body) {
  const response = await fetch(origin + "/api/v1/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  assert(response.ok, await response.clone().text());
  return response.json();
}
const credentials = {
  email: `${randomUUID()}@test.invalid`,
  password: randomUUID(),
};
await post("auth/register", credentials);
token = (await post("auth/login", credentials)).access_token;
const vault = await post("vaults", { name: "Recovery" });
const note = await post(`vaults/${vault.id}/files`, {
  path: "recovery.txt",
  content: btoa("original"),
});
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.CHROME_PATH,
});
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(
    (t) => sessionStorage.setItem("wenote-session", t),
    token,
  );
  await page.goto(`${origin}/?vault=${vault.id}&note=${note.file_id}`);
  const editor = page.getByRole("textbox", { name: "纯文本正文" });
  await editor.getByText("original", { exact: true }).waitFor();
  await editor.click();
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText("unsaved edits");
  assert.equal(await editor.textContent(), "unsaved edits");
  const guarded = () =>
    page.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    );
  assert(await guarded());
  async function closePrompt() {
    const [dialog] = await Promise.all([
      page.waitForEvent("dialog"), page.close({ runBeforeUnload: true }),
    ]);
    assert.equal(dialog.type(), "beforeunload");
    return dialog;
  }
  await page.evaluate(() => window.addEventListener("beforeunload", event => {
    window.leaveSignal = event.returnValue;
  }, { once: true }));
  await (await closePrompt()).dismiss();
  assert(await page.evaluate(() => window.leaveSignal), "also signal browsers using returnValue");
  assert.equal(await editor.textContent(), "unsaved edits");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("更多操作").click();
  await button("重命名").click();
  await page.getByRole("dialog", {name:"重命名"}).getByRole("button", {name:"取消"}).click();
  assert(await guarded(), "cancelled rename must keep unsaved protection");
  assert.equal(await editor.textContent(), "unsaved edits");
  const second = await page.context().newPage();
  await second.addInitScript(
    (t) => sessionStorage.setItem("wenote-session", t),
    token,
  );
  await second.goto(page.url());
  await second.getByLabel("纯文本正文").waitFor();
  assert.equal(
    await second.getByRole("dialog", { name: "恢复本地草稿" }).count(),
    0,
  );
  await second.getByLabel("纯文本正文").click();
  const unexpected = [];
  second.once("dialog", async d => { unexpected.push(d.type()); await d.accept(); });
  await Promise.all([second.waitForEvent("close"), second.close({ runBeforeUnload: true })]);
  assert.deepEqual(unexpected, [], "an untouched file must close without prompting");
  const update = await fetch(
    `${origin}/api/v1/vaults/${vault.id}/files/${note.file_id}/content`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        base_version_id: note.version_id,
        content: btoa("new remote version"),
      }),
    },
  );
  assert(update.ok, await update.text());
  // A rejected save must leave both the input and its persisted draft usable.
  await button("保存").click();
  await page
    .getByRole("status")
    .filter({ hasText: "文件已有新版本" })
    .waitFor();
  assert.equal(await editor.textContent(), "unsaved edits");
  await (await closePrompt()).dismiss();
  page.once("dialog", d => d.accept());
  await page.reload();
  const recovery = page.getByRole("dialog", { name: "恢复本地草稿" });
  await recovery.getByText("new remote version", { exact: true }).waitFor();
  await recovery.getByText("unsaved edits", { exact: true }).waitFor();
  await recovery.getByRole("button", { name: "恢复到编辑器" }).click();
  await recovery.waitFor({ state: "hidden" });
  await page.waitForFunction(
    () =>
      document.querySelector(".cm-content")?.textContent === "unsaved edits",
  );
  await button("保存").click();
  await button("已保存").waitFor();
  const recordUnexpected = async d => { unexpected.push(d.type()); await d.accept(); };
  page.on("dialog", recordUnexpected);
  await page.reload();
  await editor.waitFor();
  assert.equal(await recovery.count(), 0);
  assert.deepEqual(unexpected, [], "saved files must reload without a prompt");
  page.off("dialog", recordUnexpected);
  await editor.fill("one last unsaved edit");
  const closed = page.waitForEvent("close");
  await (await closePrompt()).accept();
  await closed;
} finally {
  await browser.close();
}
