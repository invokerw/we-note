import { checkSearchSettings } from "./assistant-search-settings.mjs";
import {assistantUI} from "./assistant-ui.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const origin = process.env.WENOTE_TEST_ORIGIN;
async function account() {
  const user = {
    email: randomUUID() + "@example.invalid",
    password: randomUUID(),
  };
  async function post(path, body, token) {
    const r = await fetch(`${origin}/api/v1/${path}`, {
      method: "POST",
      body: JSON.stringify(body),
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
    });
    assert(r.ok);
    return r.json();
  }
  await post("auth/register", user);
  const { access_token: token } = await post("auth/login", user);
  const { id } = await post("vaults", { name: "密钥试用" }, token);
  return { token, id };
}
const alice = await account(),
  bob = await account();
const profile = await mkdtemp(join(tmpdir(), "wenote-model-profile-"));
const freshProfile = await mkdtemp(join(tmpdir(), "wenote-fresh-device-"));
const endpoint = "https://model.example.invalid/v1";
const secret = randomUUID();
let context,
  page,
  modelCalls = 0;
const button = (name) => page.getByRole("button", { name, exact: true });
async function restart(user, directory = profile, beforeNavigate) {
  await context?.close();
  context = await chromium.launchPersistentContext(directory, {
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    executablePath: process.env.CHROME_PATH,
  });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.addInitScript(
    (token) => sessionStorage.setItem("wenote-session", token),
    user.token,
  );
  await page.route(endpoint + "/models**", r=>r.fulfill({json:{data:[{id:"test"}]}}));
  await page.route(endpoint + "/chat/completions", async (route) => {
    assert.equal(route.request().headers().authorization, `Bearer ${secret}`);
    modelCalls++;
    const chunk = {
      id: "test",
      model: "test",
      choices: [
        {
          index: 0,
          delta: { role: "assistant", content: "凭据验证成功" },
          finish_reason: "stop",
        },
      ],
    };
    await route.fulfill({
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
    });
  });
  await beforeNavigate?.(page);
  const startupTimeout = 30_000;
  await page.goto(`${origin}/?vault=${user.id}`, {
    waitUntil: "domcontentloaded",
    timeout: startupTimeout,
  });
  await button("展开笔记助手").waitFor({ timeout: startupTimeout });
}
async function settings() {
  await assistantUI(page).settings();
}
async function save() {await assistantUI(page).save();}

try {
  await restart(alice);
  await settings();
  await page.getByLabel("服务地址", { exact: true }).fill(endpoint);

  await page.getByLabel("API Key").fill(secret);
  assert.equal(await page.getByRole("checkbox", {name: "在本机记住密钥"}).count(), 0);
  await save();
  await page.getByRole("button",{name:"选择聊天模型"}).filter({hasText:"test"}).waitFor();
  assert(
    !(
      await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
    ).includes(secret),
  );
  const localCipher = () => page.evaluate(() => {
    const slot = Object.keys(localStorage).find(k => k.startsWith("wenote-assistant-model:"));
    return JSON.parse(localStorage.getItem(slot)).savedKey;
  });
  assert.equal(await localCipher(), undefined);
  await button("收起笔记助手").click();
  await settings();
  assert.equal(await localCipher(), undefined);
  await restart(bob);
  await settings();
  assert.equal(await page.getByLabel("API Key").inputValue(), "");
  await restart(alice);
  await button("展开笔记助手").click();
  await button("授权只读").click();
  await page.getByRole("textbox", {name:"助手消息"}).fill("验证账号密钥");
  await button("发送").click();
  await page.getByText("凭据验证成功", { exact: true }).waitFor();
  assert.equal(modelCalls, 1);
  await settings();
  assert.equal(await page.getByLabel("API Key").inputValue(), secret);
  await page.getByLabel("服务地址", { exact: true }).fill(endpoint + "/other");
  assert.equal(await page.getByLabel("API Key").inputValue(), "");
  await button("取消").click();
  // Hold window.load until the fresh device has opened its restored settings.
  const imageURL = `${origin}/slow-profile-image.png`;
  const releaseImage = Promise.withResolvers();
  try {
    await restart(alice, freshProfile, async (freshPage) => {
      await freshPage.route(imageURL, async (route) => {
        await releaseImage.promise;
        await route.fulfill({ status: 204 });
      });
      await freshPage.addInitScript((url) => {
        document.addEventListener("DOMContentLoaded", () => {
          new Image().src = url;
        }, { once: true });
      }, imageURL);
    });
    await settings();
    assert.equal(await page.getByLabel("服务地址", { exact: true }).inputValue(), endpoint);
    assert.equal(await page.getByLabel("API Key").inputValue(), secret);
    assert.equal(await page.evaluate(() => document.readyState), "interactive");
  } finally {
    releaseImage.resolve();
  }
  assert(
    !(
      await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
    ).includes(secret),
  );
  await button("取消").click();
  await button("选择聊天模型").filter({ hasText: "test" }).waitFor();
  if (await button("授权只读").isVisible()) await button("授权只读").click();
  await page.getByRole("textbox", { name: "助手消息" }).fill("验证账号密钥");
  await button("发送").click();
  await page.getByText("凭据验证成功", { exact: true }).waitFor();
  assert.equal(modelCalls, 2);
  await settings();
  await page.getByLabel("API Key").fill("");
  await save();
  await restart(alice);
  await settings();
  assert.equal(await page.getByLabel("API Key").inputValue(), "");
  await button("取消").click();
  await checkSearchSettings(page, origin, alice.token);
  console.log("通过：搜索模型目录、按需验证和账号保存，移除本机记忆、账号隔离、新设备自动恢复并聊天、跨设备清除密钥");
} finally {
  await context?.close();
  await rm(freshProfile, {recursive: true, force: true});
  await rm(profile, { recursive: true, force: true });
}
