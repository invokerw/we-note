import { choose as chooseOption, labels as choiceLabels } from "./choices.mjs";
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const official = 'https://note.home.ergou.vip:2333';
const legacy = 'http://localhost:8080';
const custom = 'https://qa.test:9443';
const browser = await chromium.launch({channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH});
try {
  for (const platform of ['desktop', 'linux', 'android', 'ios']) {
    const page = await browser.newPage({viewport: {width: platform === 'desktop' ? 1120 : 360, height: 640}});
    await page.route('https://client.test/**', route => route.fulfill({path: fileURLToPath(new URL(
      '../../client/dist/' + (new URL(route.request().url()).pathname.slice(1) || 'index.html'), import.meta.url))}));
    await page.addInitScript(platform => {
      window.__TAURI__ = {core: {invoke: async (cmd, args) => {
        if (cmd === 'account_storage_available') return platform === 'desktop' || platform === 'ios';
        if (cmd === 'is_android') return platform === 'android';
        if (cmd === 'is_mobile') return platform === 'android' || platform === 'ios';
        if (cmd === 'login') {
          sessionStorage.setItem('attempt', args.origin);
          if (!sessionStorage.getItem('allowLogin')) throw Error('测试登录失败');
          return {owner:'qa', token:'token', refresh:'refresh', expires:new Date(Date.now()+3600000).toISOString(),
            vaults:platform === 'linux' ? [{id:'one',name:'原库名'}] : []};
        }
        if (cmd === 'sync') return {uploaded:0, downloaded:0, revision:1, conflicts:[], device_id:'linux'};
        if (cmd === 'account_vaults') return {vaults:[{id:'one',name:'远端改名'}]};
        if (cmd === 'account_location') throw Error('请先选择存储位置');
        return null;
      }}};
    }, platform);
    const button = name => page.getByRole('button', {name, exact:true});
    const toggle = button('切换服务器');
    const choices = page.getByLabel('已保存的服务器');
    await page.goto('https://client.test/');
    assert.equal(await page.locator('#origin').inputValue(), official, platform + ' uses the release server on first launch');
    await toggle.click();
    if (platform === 'ios') {
      assert.ok(await choices.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16), 'iPhone 选择框聚焦时应保持页面缩放');
      const frame = await page.getByRole('dialog').boundingBox();
      const field = await choices.locator('xpath=ancestor::*[contains(@class,"wenote-choice")][1]').boundingBox();
      assert.ok(field.x + field.width <= frame.x + frame.width, '长服务器地址须在弹窗范围内截断');
    }
    assert.equal((await choiceLabels(choices)).length, 1);
    assert.equal(await button('删除').isDisabled(), true);
    await button('关闭').click();
    await page.evaluate(value => localStorage.setItem('origin', value + '/'), legacy);
    await page.reload();
    await toggle.click();
    assert.ok((await choiceLabels(choices, true))[0].includes(legacy));
    await button('关闭').click();
    await page.getByLabel('密码').fill('for-legacy-only');
    await toggle.click();
    for (const address of [custom + '/', custom]) {
      await page.getByLabel('服务地址').fill(address);
      await page.getByLabel('名称（选填）').fill('测试服');
      await button('添加并使用').click();
      assert.equal(await page.getByLabel('密码').inputValue(), '');
      assert.match(await page.locator('#server-summary').innerText(), /测试服.*qa\.test:9443/s);
      await toggle.click();
    }
    assert.equal((await choiceLabels(choices)).length, 3);
    await page.getByLabel('服务地址').fill('https://qa.test/path');
    await button('添加并使用').click();
    assert.equal(await page.getByRole('dialog').isVisible(), true);
    assert.equal((await choiceLabels(choices)).length, 3);
    await button('关闭').click();
    async function login() {
      await page.getByLabel('邮箱').fill('qa@example.invalid');
      await page.getByLabel('密码').fill('qa-only');
      await button('登录').click();
      await page.waitForFunction(origin => sessionStorage.getItem('attempt') === origin, custom);
    }
    await login();
    await page.getByText(/测试登录失败/).waitFor();
    await page.reload();
    await toggle.click();
    assert.ok((await choiceLabels(choices, true))[0].includes(legacy));
    await chooseOption(choices, /qa\.test:9443/);
    await button('使用此服务器').click();
    await page.evaluate(() => sessionStorage.setItem('allowLogin', '1'));
    await login();
    await page.waitForFunction(origin => localStorage.getItem('origin') === origin, custom);
    if (platform === 'linux') {
      await page.locator('#root').fill('/notes');
      await page.locator('#sync-submit').click();
      await page.locator('#status').filter({hasText:'上次同步'}).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('vault-name:one')), '远端改名');
      assert.deepEqual(await choiceLabels(page.getByRole('combobox',{name:'笔记库'}),true), ['远端改名']);
    }
    await page.reload();
    // Desktop and iOS restore the stored account. Return to the login page via logout.
    if (platform === 'desktop' || platform === 'ios') await page.locator('#mac-logout').click();
    await toggle.click();
    assert.ok((await choiceLabels(choices, true))[0].includes(custom));
    await button('删除').click();
    assert.equal((await choiceLabels(choices)).length, 2);
    await button('关闭').click();
    await page.reload();
    assert.equal(await page.locator('#origin').inputValue(), official);
    await page.close();
  }
} finally {
  await browser.close();
}
