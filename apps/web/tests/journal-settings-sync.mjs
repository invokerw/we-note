import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {after, test} from 'node:test';
import {chromium} from 'playwright-core';
import {choose, labels} from './choices.mjs';

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error('Set WENOTE_TEST_ORIGIN to a disposable instance');
const credentials = {email:`journal-sync-${randomUUID()}@example.invalid`, password:'journal-settings-test'};
let token = '';
async function api(path, data, method = data ? 'POST' : 'GET') {
  const response = await fetch(`${origin}/api/v1/${path}`, {method, headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body:JSON.stringify(data)});
  assert.ok(response.ok, `${method} ${path} ${response.status}`);
  return response;
}
await api('auth/register', credentials);
token = (await (await api('auth/login', credentials)).json()).access_token;
const browser = await chromium.launch({channel:'chrome'});
after(() => browser.close());
const button = (page, name) => page.getByRole('button', {name,exact:true});
const combo = (page, name) => page.getByRole('combobox', {name,exact:true});
const newVault = async () => (await (await api('vaults', {name:randomUUID()})).json()).id;
async function device(t, vault, legacy) {
  const context = await browser.newContext({viewport:{width:1280,height:840}});
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  await page.goto(origin);
  await page.evaluate(([token, email, vault, legacy]) => {
    sessionStorage.setItem('wenote-session', token);
    if (legacy) localStorage.setItem('wenote-journal-settings:' + JSON.stringify([location.origin,email,vault]), JSON.stringify(legacy));
  }, [token,credentials.email,vault,legacy]);
  await page.goto(`${origin}/?vault=${vault}`);
  return page;
}
async function settings(page, section = '日历与日记') {
  await button(page,'打开个人设置').click();
  await button(page,section).click();
}
async function save(page) {
  await button(page,'保存日记设置').click();
  await page.getByRole('dialog',{name:'个人设置'}).getByText('已保存',{exact:true}).waitFor();
}

test('同一账号库的旧设置迁移到新设备；离线更改重连时只更新改过的字段', async t => {
  const vault = await newVault();
  const desktop = await device(t,vault,{directory:'跨端日记', templateDirectory:'笔记模板', defaults:{month:'month'}});
  await settings(desktop);
  await choose(combo(desktop,'默认正文模板'), '每日记录');
  await save(desktop);
  const second = await device(t,vault);
  await settings(second);
  const folder = combo(second,'日记目录');
  await second.waitForFunction(() => document.querySelector('#journal-directory')?.value === '跨端日记');
  assert.deepEqual(await labels(combo(second,'默认正文模板'),true), ['每日记录']);
  await button(second,'月记').click();
  assert.deepEqual(await labels(combo(second,'默认正文模板'),true), ['月度复盘']);
  await second.context().setOffline(true);
  await folder.fill('手机离线日记');
  await save(second);
  await button(desktop,'年记').click();
  await choose(combo(desktop,'默认正文模板'), '年度回顾');
  await Promise.all([
    desktop.waitForResponse(r => r.url().endsWith('/journal-settings') && r.request().method() === 'PATCH' && r.request().postDataJSON().changes.yearTemplate === 'year' && r.ok()),
    save(desktop),
  ]);
  await second.context().setOffline(false);
  await second.evaluate(() => window.dispatchEvent(new Event('online')));
  await button(second,'年记').click();
  await second.locator('.journal-template-actions .ant-select-content[title="年度回顾"]').waitFor();
  await desktop.reload(); await settings(desktop);
  await desktop.waitForFunction(() => document.querySelector('#journal-directory')?.value === '手机离线日记');
  await button(desktop,'模板目录').click();
  assert.deepEqual(await labels(combo(desktop,'模板目录'),true),['笔记模板']);
});

test('一个按钮在所选目录补齐三个模板，保留版本与未保存的设置', async t => {
  const vault = await newVault();
  const files = `vaults/${vault}/files`;
  const prefix = '工作/模板/';
  const existing = await (await api(files,{path:prefix+'每日记录.md',content:Buffer.from('我改过的 {{ date }}').toString('base64')})).json();
  const page = await device(t,vault);
  await settings(page,'模板目录'); await choose(combo(page,'模板目录'), '工作/模板');
  await button(page,'日历与日记').click(); await button(page,'年记').click();
  await choose(combo(page,'默认正文模板'),'年度回顾');
  await button(page,'写入默认模板').click();
  await page.getByRole('status').filter({hasText:'写入 2 个'}).waitFor();
  assert.deepEqual(await labels(combo(page,'默认正文模板'),true),['年度回顾']);
  const paths = (await (await api(files)).json()).files;
  assert.deepEqual(paths.map(f => f.path).sort(), ['每日记录','月度复盘','年度回顾'].map(n => prefix+n+'.md').sort());
  assert.equal(paths.find(f=>f.file_id === existing.file_id).current_version_id,existing.version_id);
  for (const [name,token] of [['月度复盘','month'],['年度回顾','year']]) {
    const item = paths.find(f=>f.path===prefix+name+'.md');
    assert.ok((await (await api(`${files}/${item.file_id}/content`)).text()).includes(`{{ journalIndex("${token}") }}`));
  }
  await button(page,'写入默认模板').click(); await page.getByRole('status').filter({hasText:'保留 3 个'}).waitFor();
  await choose(combo(page,'默认正文模板'), prefix+'年度回顾.md'); await save(page);
  await button(page,'模板目录').click(); await choose(combo(page,'模板目录'),'笔记库根目录');
  await button(page,'日历与日记').click(); await button(page,'写入默认模板').click();
  await page.getByRole('status').filter({hasText:'写入 3 个'}).waitFor();
  assert.equal((await (await api(files)).json()).files.length,6);
});

test('右键新建可以在点击的目录或文件所在目录从模板创建', async t => {
  const vault = await newVault();
  await api(`vaults/${vault}/files`,{path:'工作/素材.md',content:'YQ=='});
  const page = await device(t,vault);
  const menu = name => page.getByRole('menuitem',{name,exact:true});
  for (const target of ['工作/', '工作/素材.md']) {
    if (target.endsWith('.md')) await page.locator('.folders [data-library-path="工作/"] .folder-name').click();
    await page.locator(`[data-library-path="${target}"]`).first().click({button:'right'});
    await menu('新建').hover(); await menu('从模板创建').click();
    const dialog = page.getByRole('dialog',{name:'创建笔记'});
    assert.equal(await dialog.getByLabel('文档路径').inputValue(),'工作/未命名.md');
    if (target.endsWith('/')) await dialog.getByRole('button',{name:'取消'}).click();
    else {
      await choose(combo(page,'正文模板'),'年度回顾');
      await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
      await page.locator('.document-head h1').filter({hasText:'未命名.md'}).waitFor();
    }
  }
});
