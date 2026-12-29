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
          const current = '1.4.0',
            version = '1.10.0';
          switch (cmd) {
            case 'app_icon':
              window.icon = args.id || window.icon || 'rainbow';
              return { id: window.icon, platform: window.platform, partial: window.iconPartial };
            case 'desktop_update_info':
              return { current, configured: true };
            case 'desktop_update_check':
              if (window.checkError) throw window.checkError;
              if (window.upToDate) return null;
              return { version, notes: '跨版本验收', ready: !!window.cached };
            case 'desktop_update_download':
              window.cached = true;
              return;
            case 'desktop_update_install':
              window.installed = args.version;
              return;
            case 'client_upgrade':
              if (args.origin === 'https://previous.test') {
                return new Promise((resolve) => {
                  window.latePolicy = () => resolve({ current, version: '3.0.0', required: true });
                });
              }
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
              if (window.holdSync)
                await new Promise((resolve) => {
                  window.releaseSync = resolve;
                });
              return { device_id: 'one' };
            case 'account_vaults':
              return { vaults: [{ id: 'one', name: '工作' }] };
            case 'notebook':
              if (args.operation.action === "reading_state")
                return { owner: true, configured: false, verified: true, email: "", version: 0, rules: [] };

              if (args.operation.action === 'library')
                return { '草稿.txt': 'rev', '导图.mind.json': 'map' };
              if (args.operation.action === 'read_bytes') {
                const map = {
                  nodeData: { id: 'root', topic: 'Root', children: [{ id: 'child', topic: 'Review' }] },
                };
                const text = args.operation.path.endsWith('.mind.json') ? JSON.stringify(map) : 'draft';
                return { data: btoa(text), hash: 'rev' };
              }
              if (args.operation.action === 'save') {
                if (window.failSave) throw Error('笔记冲突');
                if (window.holdSave)
                  await new Promise((resolve) => {
                    window.releaseSave = resolve;
                  });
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
  await page.evaluate(() => {
    const origin = document.querySelector('#origin');
    const selected = origin.value;
    origin.value = 'https://previous.test';
    origin.dispatchEvent(new Event('change'));
    origin.value = selected;
    origin.dispatchEvent(new Event('change'));
    window.latePolicy();
  });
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
  await page.evaluate(() => {
    window.required = '1.5.0';
    document.querySelector('#origin').dispatchEvent(new Event('change'));
  });
  await required.getByRole('button', { name: '返回本地笔记' }).click();
  await required.waitFor({ state: 'hidden' });
  assert.match(await editor.innerText(), /保留本地修改/);
  await page.evaluate(() => {
    window.required = null;
    document.querySelector('#origin').dispatchEvent(new Event('change'));
  });
  let panel = await settings();
  await page.evaluate(() => { window.upToDate = true; });
  const check = panel.getByRole('button', { name: '检查更新', exact: true });
  await check.click();
  const overview = panel.getByRole('region', { name: '客户端版本' });
  await overview.getByRole('status').getByText('已是最新版本', { exact: true }).waitFor();
  assert.equal(await overview.getByRole('button', { name: '检查更新', exact: true }).count(), 1);
  assert.match(await overview.innerText(), /1\.4\.0/);
  const toggle = panel.getByRole('switch', { name: '自动下载更新' });
  for (const [width, colorScheme] of [[1100, 'light'], [690, 'dark']]) {
    async function changeSection(name) {
      if (width <= 720) await panel.getByRole('button', {name: '返回设置分类'}).click();
      await panel.getByRole('button', {name, exact: true}).click();
    }
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme });
    await page.waitForFunction(scheme => document.documentElement.dataset.colorScheme === scheme, colorScheme);
    await panel.getByText('自动下载更新', { exact: true }).click();
    assert.equal(await toggle.isChecked(), true);
    if (process.env.WENOTE_UI_PREVIEW_DIR)
      await panel.screenshot({ path: `${process.env.WENOTE_UI_PREVIEW_DIR}/update-${colorScheme}.png`, animations: 'disabled' });
    const row = await toggle.evaluate(el => {
      const label = el.labels[0].getBoundingClientRect();
      const track = el.getBoundingClientRect();
      return { labelRight: label.right, left: track.left, right: track.right, height: track.height,
        radius: parseFloat(getComputedStyle(el).borderRadius) };
    });
    assert.ok(row.labelRight <= row.left && row.radius >= row.height / 2,
      `expected a labelled settings row with a pill-shaped switch on the right, got ${JSON.stringify(row)}`);
    await changeSection('设备与同步');
    const sync = await panel.getByRole('switch', { name: '前台自动同步' }).boundingBox();
    assert.ok(Math.abs(row.right - (sync.x + sync.width)) < 2 && row.height === sync.height);
    const platform = colorScheme === 'light' ? 'windows' : 'macos';
    await page.evaluate(os => { window.platform = os; }, platform);
    await changeSection('外观');
    const icons = panel.getByRole('region', { name: '应用图标' });
    await icons.getByRole('button', { name: '小彩书', pressed: true }).waitFor();
    assert.match(await icons.innerText(), platform === 'windows' ? /快捷方式.*任务栏/ : /访达.*程序坞/);
    await page.evaluate(() => { window.iconPartial = true; });
    await icons.getByRole('button', { name: '小黄书' }).click();
    await icons.getByRole('button', { name: '小黄书', pressed: true }).waitFor();
    await icons.getByRole('alert').filter({hasText: /已保存/}).waitFor();
    assert.ok(await icons.evaluate(node => node.scrollWidth <= node.clientWidth));
    await page.evaluate(() => { window.iconPartial = false; });
    await icons.getByRole('button', { name: '重试' }).click();
    await icons.getByRole('alert').waitFor({state: 'hidden'});
    await icons.getByRole('button', { name: '小黄书', pressed: true }).waitFor();
    await icons.getByRole('button', { name: '恢复默认' }).click();
    await icons.getByRole('button', { name: '小彩书', pressed: true }).waitFor();
    assert.equal(await icons.getByRole('alert').count(), 0);
    await changeSection('客户端更新');
    await toggle.press('Space');
    assert.equal(await toggle.isChecked(), false);
  }
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => { window.upToDate = false; });
  await check.click();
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
  await panel.getByRole('button', { name: '重启并更新' }).click();
  await page.getByRole('button', { name: '返回编辑' }).click();
  assert.equal(await page.evaluate(() => window.installed), undefined);
  panel = await settings();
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
  await page.evaluate(() => {
    window.holdSync = true;
  });
  await panel.getByRole('button', { name: '设备与同步' }).click();
  await panel.getByRole('button', { name: '同步所有笔记库' }).click();
  await page.waitForFunction(() => typeof window.releaseSync === 'function');
  await panel.getByRole('button', { name: '客户端更新' }).click();
  await panel.getByRole('button', { name: '重启并更新' }).click();
  await page.getByRole('button', { name: '保存并更新' }).click();
  await page.waitForFunction(() => window.saved?.includes('保留本地修改'));
  assert.equal(await page.evaluate(() => window.installed), undefined);
  await page.evaluate(() => window.releaseSync());
  await page.waitForFunction(() => window.installed === '1.10.0');
  assert.match(await page.evaluate(() => window.saved), /保留本地修改/);
  await page.evaluate(() => {
    window.installed = undefined;
    window.holdSync = false;
    window.holdSave = true;
  });
  await editor.focus();
  await page.keyboard.insertText('等待保存');
  await editor.press('Control+s');
  await page.waitForFunction(() => typeof window.releaseSave === 'function');
  panel = await settings();
  await panel.getByRole('button', { name: '重启并更新' }).click();
  assert.equal(await page.evaluate(() => window.installed), undefined);
  await page.evaluate(() => window.releaseSave());
  await page.waitForFunction(() => window.installed === '1.10.0', null, { timeout: 5000 });
  await panel.getByRole('button', { name: '关闭个人设置' }).click();
  await page.getByRole('button', { name: '导图.mind.json', exact: true }).click();
  const node = page.locator('.me-tpc').filter({ hasText: 'Review' });
  await node.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '备注', exact: true }).click();
  await page.getByRole('dialog', { name: '备注' }).getByRole('textbox').fill('Keep plugin edit');
  await page.getByRole('button', { name: '确定', exact: true }).click();
  await page.evaluate(() => {
    window.installed = undefined;
  });
  panel = await settings();
  await panel.getByRole('button', { name: '重启并更新' }).click();
  await page.getByText('请先在插件编辑器保存修改，再更新客户端').waitFor();
  assert.equal(await page.evaluate(() => window.installed), undefined);
  console.log(
    'Desktop update: automatic and manual download, 426, late responses, local editing, cancelling, save failure, pending saves and sync, and dirty plugin edits passed',
  );
} finally {
  await browser.close();
}
