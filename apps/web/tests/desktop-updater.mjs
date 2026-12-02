import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  page.setDefaultTimeout(5000);
  await page.route('https://native.test/**', (route) =>
    route.fulfill({
      path: fileURLToPath(
        new URL(
          '../../client/dist/' + (new URL(route.request().url()).pathname.slice(1) || 'index.html'),
          import.meta.url,
        ),
      ),
    }),
  );
  await page.addInitScript(() => {
    window.log = [];
    window.__TAURI__ = {
      core: {
        invoke: async (cmd, args = {}) => {
          window.log.push(cmd);
          const current = '1.2.1',
            version = '1.10.0';
          switch (cmd) {
            case 'desktop_update_info':
              return { current, configured: true };
            case 'desktop_update_check':
              if (window.checkError) throw window.checkError;
              return { version, notes: '跨版本验收', ready: !!window.cached };
            case 'desktop_update_download':
              window.cached = true;
              return;
            case 'desktop_update_install':
              window.installed = args.version;
              return;
            case 'client_upgrade':
              return window.required
                ? { current, version: window.required, required: true, url: 'https://manual.test' }
                : { current };
            case 'account_storage_available':
              return true;
            case 'login':
              return {
                owner: 'alice',
                token: 'token',
                refresh: 'refresh',
                expires: new Date(Date.now() + 3600000).toISOString(),
                vaults: [{ id: 'one', name: '工作' }],
              };
            case 'account_location':
              return '/test/笔记';
            case 'sync':
              return { device_id: 'one' };
            case 'account_vaults':
              return { vaults: [{ id: 'one', name: '工作' }] };
            case 'notebook':
              if (args.operation.action === 'library') return { '草稿.txt': 'rev' };
              if (args.operation.action === 'read_bytes') return { data: btoa('draft'), hash: 'rev' };
              if (args.operation.action === 'save') {
                if (window.failSave) throw Error('笔记冲突');
                window.saved = args.operation.text;
                return 'rev2';
              }
              return {};
            default:
              return false;
          }
        },
      },
    };
  });
  await page.goto('https://native.test');
  await page.getByRole('button', { name: '检查更新', exact: true }).first().click();
  const update = page.getByRole('dialog', { name: '客户端更新' });
  await update.getByRole('button', { name: '重启并更新' }).waitFor();
  await update.getByRole('switch', { name: '自动下载更新' }).click();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: '检查更新', exact: true }).first().click();
  assert.equal(await update.getByRole('switch', { name: '自动下载更新' }).isChecked(), false);
  await update.getByRole('button', { name: '下载更新', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.log.includes('desktop_update_download')), false);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    window.required = '2.0.0';
    document.querySelector('#origin').dispatchEvent(new Event('change'));
  });
  const required = page.getByRole('dialog', { name: '需要升级 WeNote' });
  await required
    .getByText(/2\.0\.0/)
    .first()
    .waitFor();
  assert.equal(await required.getByRole('button', { name: '重启并更新' }).count(), 0);
  await required.getByText('https://manual.test', { exact: true }).waitFor();
  await page.evaluate(() => {
    window.required = null;
    document.querySelector('#origin').dispatchEvent(new Event('change'));
  });
  await required.waitFor({ state: 'hidden' });
  await page.getByLabel('邮箱').fill('alice@test.com');
  await page.getByLabel('密码').fill('testpassword');
  await page.locator('#login button.primary').click();
  await page.getByRole('button', { name: '草稿.txt', exact: true }).click();
  const editor = page.locator('.document .cm-content');
  await editor.focus();
  await page.keyboard.insertText('保留本地修改');
  async function settings() {
    await page.getByRole('button', { name: '打开个人设置' }).click();
    const panel = page.getByRole('dialog', { name: '个人设置' });
    await panel.getByRole('button', { name: '客户端更新' }).click();
    return panel;
  }
  let panel = await settings();
  await panel.getByRole('button', { name: '下载更新', exact: true }).click();
  await page.evaluate(() => {
    window.checkError = { message: '清单无效', invalidated: true };
  });
  await panel.getByRole('button', { name: '检查更新', exact: true }).click();
  await panel.getByText('清单无效').waitFor();
  assert.equal(await panel.getByRole('button', { name: '重启并更新' }).count(), 0);
  await page.evaluate(() => {
    window.checkError = undefined;
  });
  await panel.getByRole('button', { name: '检查更新', exact: true }).click();
  await panel.getByRole('button', { name: '重启并更新' }).waitFor();
  await page.evaluate(() => {
    window.failSave = true;
  });
  await panel.getByRole('button', { name: '重启并更新' }).click();
  await page.getByRole('button', { name: '保存并更新' }).click();
  await page
    .getByText(/笔记冲突/)
    .first()
    .waitFor();
  assert.equal(await page.evaluate(() => window.installed), undefined);
  assert.match(await editor.innerText(), /保留本地修改/);
  await page.evaluate(() => {
    window.failSave = false;
  });
  panel = await settings();
  await panel.getByRole('button', { name: '重启并更新' }).click();
  await page.getByRole('button', { name: '保存并更新' }).click();
  await page.waitForFunction(() => window.installed === '1.10.0');
  assert.match(await page.evaluate(() => window.saved), /保留本地修改/);
  console.log(
    'Desktop update: automatic and manual download, 426 minimum, save failure and safe restart passed',
  );
} finally {
  await browser.close();
}
