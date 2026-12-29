import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
  page.setDefaultTimeout(5000);
  await page.route('https://native.test/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    return route.fulfill({ path: fileURLToPath(new URL('../../client/dist/' + path, import.meta.url)) });
  });
  await page.addInitScript(() => {
    const files = {
      'draft.txt': 'original',
      'note.md': '# Saved',
      'map.mind.json': JSON.stringify({ nodeData: { id: 'root', topic: 'Root', children: [{ id: 'leaf', topic: 'Leaf' }] } }),
    };
    let closeListener;
    window.closedWindows = 0;
    window.closeRequests = [];
    window.requestClose = async () => {
      let prevented = false;
      await closeListener?.({ preventDefault() { prevented = true; } });
      if (!prevented) window.closedWindows++;
    };
    window.__TAURI__ = {
      window: { getCurrentWindow: () => ({
        onCloseRequested: async listener => {
          closeListener = listener;
          return () => { closeListener = undefined; };
        },
      }) },
      core: { invoke: async (command, args) => {
        if (command !== 'notebook') return false;
        const { action, path, text } = args.operation;
        if (action === 'library') return Object.fromEntries(Object.keys(files).map(p => [p, 'revision']));
        if (action === 'read_bytes') return { data: btoa(String.fromCharCode(...new TextEncoder().encode(files[path]))), hash: 'revision' };
        if (action === 'save_bytes') {
          assertLocalSave(args.operation);
          return 'saved';
        }
        if (action === 'save') {
          if (window.failSave) throw Error('写入失败');
          files[path] = text;
          return 'saved';
        }
        return {};
      } },
    };
    function assertLocalSave(operation) {
      if (operation.base !== 'revision') throw Error('Unexpected local revision');
      files[operation.path] = new TextDecoder().decode(Uint8Array.from(atob(operation.data), c => c.charCodeAt(0)));
    }
  });
  await page.goto('https://native.test');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('open-notebook', {
    detail: { vault: 'close', account: 'local', access: async () => '' },
  })));
  const button = name => page.getByRole('button', { name, exact: true });
  const close = () => page.evaluate(() => { window.closeRequests.push(window.requestClose()); });
  const count = () => page.evaluate(async () => {
    await Promise.all(window.closeRequests);
    return window.closedWindows;
  });
  const dialog = page.getByRole('dialog', { name: '放弃编辑' });
  await button('draft.txt').click();
  const editor = page.getByRole('textbox', { name: '纯文本正文' });
  await editor.fill('unsaved unsaved');
  await page.keyboard.press('Control+f');
  const find = page.getByRole('search', {name:'笔记内查找'});
  await find.getByRole('textbox').fill('unsaved'); await find.getByText('1/2').waitFor();
  await button('查找全部').click(); await button('下一处').click();
  await find.getByText('2/2').waitFor(); await button('关闭查找').click();
  assert.equal(await page.evaluate(() => getSelection().toString()), 'unsaved');
  await editor.fill('unsaved');
  await close();
  await dialog.getByText('放弃尚未保存的编辑？').waitFor();
  await close();
  assert.equal(await dialog.count(), 1);
  await dialog.getByRole('button', { name: '取消' }).click();
  assert.equal(await count(), 0);
  assert.equal(await editor.innerText(), 'unsaved');

  await page.evaluate(() => { window.failSave = true; });
  await button('保存').click();
  await page.getByText(/写入失败/).waitFor();
  await close();
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await count(), 0);
  await editor.fill('original');
  await button('已存本机').waitFor();
  await close();
  await page.waitForFunction(() => window.closedWindows === 1);
  await editor.fill('saved');
  await page.evaluate(() => { window.failSave = false; });
  await button('保存').click();
  await button('已存本机').waitFor();
  await close();
  await page.waitForFunction(() => window.closedWindows === 2);

  await button('note.md').click();
  await button('编辑模式').click();
  await button('分屏编辑').click();
  const source = page.getByLabel('笔记源码');
  await source.fill('# Markdown draft ');
  await page.keyboard.insertText('[[');
  const target = page.getByRole('option', {name: /map\.mind\.json/});
  await target.waitFor();
  await page.keyboard.insertText('map');
  await target.click();
  await close();
  await dialog.getByRole('button', { name: '取消' }).click();
  assert.equal(await source.innerText(), '# Markdown draft [[map.mind.json]]');
  console.log('Desktop client picked a local file with [[ and kept the link in its draft');
  await button('map.mind.json').click();
  await dialog.waitFor();
  await close();
  assert.equal(await dialog.count(), 1);
  await dialog.getByRole('button', { name: '放弃编辑' }).click();
  assert.equal(await count(), 2, 'confirming a file switch must only switch the file');
  const tools = page.getByRole('toolbar', {name:'导图工具栏'});
  const settings = page.getByRole('complementary', {name:'导图设置'});
  await tools.getByRole('button', {name:'主题', exact:true}).click();
  await settings.getByRole('button', {name:'暖阳', exact:true}).click();
  assert.equal(await button('已保存').isDisabled(), true);
  await settings.getByRole('button', {name:'应用', exact:true}).click();
  await button('关闭设置').click();
  await button('note.md').click();
  await dialog.getByRole('button', {name:'取消'}).click();
  await page.context().setOffline(true);
  await button('保存').click();
  await button('已保存').waitFor();
  await button('note.md').click();
  await button('map.mind.json').click();
  await tools.getByRole('button', {name:'主题', exact:true}).click();
  assert.equal(await settings.getByRole('button', {name:'暖阳', exact:true}).getAttribute('aria-pressed'), 'true');
  await button('关闭设置').click();
  await page.context().setOffline(false);
  await page.locator('.me-tpc').filter({ hasText: 'Leaf' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '备注', exact: true }).click();
  await page.getByRole('dialog', { name: '备注' }).getByRole('textbox').fill('draft remark');
  await button('确定').click();
  await close();
  await dialog.getByRole('button', { name: '放弃编辑' }).click();
  await page.waitForFunction(() => window.closedWindows === 3);
} finally {
  await browser.close();
}
