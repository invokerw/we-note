import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH});
try {
  const page = await browser.newPage({ viewport: {width: 390, height: 844}, colorScheme: 'dark' });
  page.setDefaultTimeout(6000);
  await page.route('https://native.test/**', route => route.fulfill({path: fileURLToPath(new URL(
    '../../client/dist/' + (new URL(route.request().url()).pathname.slice(1) || 'index.html'), import.meta.url))}));
  await page.addInitScript(() => {
    window.__TAURI__ = {core: {invoke: async (command, args) => {
      if (command === 'client_upgrade') {
        if (args.origin === 'https://other.test') throw Error('offline');
        return {version: '1.10.0', current: '1.2.0', url:'https://download.test', required: !!window.requireUpgrade};
      }
      if (command === 'login') { window.requireUpgrade = true; throw Error('upgrade required'); }
      return command === 'account_storage_available';
    }}};
  });
  await page.goto('https://native.test');
  const optional = page.getByRole('dialog', {name:'发现新版 WeNote'});
  assert.match(await optional.innerText(), /1\.10\.0/);
  await optional.getByText('稍后再说').click();
  await page.locator('#email').fill('test@example.org');
  await page.locator('#password').fill('testpassword');
  await page.locator('#login button.primary').click();
  const mandatory = page.getByRole('dialog', {name:'需要升级 WeNote'});
  await mandatory.waitFor();
  await page.keyboard.press('Escape');
  await page.mouse.click(2, 2);
  assert.ok(await mandatory.isVisible());
  assert.equal(await mandatory.getByText('稍后再说').count(), 0);
  assert.match(await mandatory.innerText(), /https:\/\/download.test/);
  await mandatory.getByText('切换服务器').click();
  await page.locator('#server-url').fill('https://other.test');
  await page.getByText('添加并使用').click();
  await mandatory.waitFor({state:'hidden'});
  assert.equal(await page.locator('#origin').inputValue(), 'https://other.test');
  console.log('Native entry: optional upgrade, required upgrade on login rejection, switch to offline server passed');
} finally { await browser.close(); }
