import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';
import { choose, labels } from './choices.mjs';

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error('Set WENOTE_TEST_ORIGIN to a disposable instance');
let token = '';
async function api(path, body) {
  const r = await fetch(`${origin}/api/v1/${path}`, {method:body ? 'POST' : 'GET', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body:JSON.stringify(body)});
  assert.ok(r.ok, `${r.status} ${await r.clone().text()}`);
  return r;
}
const credentials = {email:`template-${randomUUID()}@example.invalid`, password:'journal-template-test'};
await api('auth/register', credentials);
token = (await (await api('auth/login', credentials)).json()).access_token;
const {id} = await (await api('vaults', {name:'模板测试'})).json();
const emptyVault = await (await api('vaults', {name:'空库'})).json();
const endpoint = `vaults/${id}/files`;
async function seed(path, text) { await api(endpoint, {path, content:Buffer.from(text).toString('base64')}); }
async function files() { return (await (await api(endpoint)).json()).files; }
async function read(path) {
  const f = (await files()).find(f => f.path === path);
  assert.ok(f,path);
  return (await api(`${endpoint}/${f.file_id}/content`)).text();
}
const source = '# {{ title }} · {{ date }} {{ weekday }}\n{{ input("主持人") }} 与 {{ input("主持人") }}\n{{ journalLink("day", -1) }}';
await seed('模板/会议.md',source);
await seed('模板/错误.md','第二行有错\n{{ unknowable }}');
await seed('工作/样例/每周.md', '# {{ title }}');
await seed('空目录/.wenote-folder.json', '{"wenote":"directory","version":1}');
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1240,height:820}, timezoneId:'Asia/Shanghai'});
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date('2026-12-08T12:30:00Z'));
  await page.goto(origin);
  await page.evaluate(([session, email, vault]) => {
    sessionStorage.setItem('wenote-session', session);
    const key = `wenote-journal-settings:${JSON.stringify([location.origin, email, vault])}`;
    localStorage.setItem(key, JSON.stringify({directory:'日记', templateDirectory:'旧版/模板', defaults:{month:'year'}}));
  }, [token, credentials.email, id]);
  await page.goto(`${origin}/?vault=${id}`);
  const button = name => page.getByRole('button',{name,exact:true});
  const combo = name => page.getByRole('combobox',{name,exact:true});
  const dialog = page.getByRole('dialog',{name:'创建笔记',exact:true});
  async function journal() { await button('显示日历').click(); await button('打开 2026-12-07 日记').click(); }

  const directory = combo('模板目录');
  const defaultBody = combo('默认正文模板');
  const settings = page.getByRole('dialog', {name:'个人设置', exact:true});
  async function saveJournal() {
    await button('保存日记设置').click();
    await settings.getByText('已保存', {exact:true}).waitFor();
  }
  await button('打开个人设置').click(); await button('模板目录').click();
  assert.deepEqual(await labels(directory, true), ['旧版/模板']);
  assert.deepEqual((await labels(directory)).sort(), ['笔记库根目录','模板','工作','工作/样例','空目录','旧版/模板'].sort());
  await page.evaluate(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (!key.startsWith('wenote-journal-settings:')) return store.call(this, key, value);
      Storage.prototype.setItem = store;
      throw new DOMException('Storage full', 'QuotaExceededError');
    };
  });
  await choose(directory, '空目录');
  await settings.getByRole('alert').filter({hasText:'无法保存设置'}).waitFor();
  assert.deepEqual(await labels(directory, true), ['旧版/模板']);
  await choose(directory, '工作/样例');
  await settings.getByRole('alert').waitFor({state:'hidden'});
  await page.goto(`${origin}/?vault=${emptyVault.id}`);
  await button('打开个人设置').click(); await button('模板目录').click();
  assert.deepEqual(await labels(directory, true), ['模板']);
  assert.deepEqual((await labels(directory)).sort(), ['笔记库根目录','模板'].sort());
  await page.goto(`${origin}/?vault=${id}`);
  await button('新建笔记').click(); await button('从模板创建').click();
  const templateList = await labels(combo('正文模板'));
  assert.ok(templateList.includes('工作/样例/每周.md'));
  assert.ok(!templateList.includes('模板/会议.md'));
  await dialog.getByRole('button', {name:'取消'}).click();

  await button('打开个人设置').click(); await button('日历与日记').click();
  assert.equal(await page.getByLabel('模板目录', {exact:true}).count(), 0);
  await button('月记').click();
  assert.deepEqual(await labels(defaultBody, true), ['空白']);
  await choose(defaultBody, '工作/样例/每周.md');
  await saveJournal();
  await button('模板目录').click();
  assert.deepEqual(await labels(directory, true), ['工作/样例']);
  await choose(directory, '笔记库根目录');
  await button('日历与日记').click(); await button('月记').click();
  await defaultBody.click();
  await settings.getByRole('option', {name:'工作/样例/每周.md', exact:true, selected:true}).waitFor();
  await settings.getByRole('option', {name:'模板/会议.md', exact:true}).waitFor();
  await defaultBody.press('Escape');
  await button('模板目录').click(); await choose(directory, '模板');
  await button('日历与日记').click();
  await button('写入默认模板').click();
  await page.getByRole('status').filter({hasText:'写入 3 个'}).waitFor();
  await choose(defaultBody, '模板/会议.md');
  await button('月记').click(); await choose(defaultBody, '模板/月度复盘.md');
  await button('年记').click(); await choose(defaultBody, '模板/年度回顾.md');
  await saveJournal(); await button('关闭个人设置').click();
  await page.reload(); await journal();
  await dialog.getByLabel('主持人').waitFor();
  assert.equal(await dialog.getByLabel('主持人').count(),1);
  await dialog.getByLabel('主持人').fill('小李');
  await dialog.getByText('正文预览',{exact:true}).click();
  const expected = '# 2026-12-07 · 2026-12-07 星期一\n小李 与 小李\n[[/日记/2026-12-06.md]]';
  assert.equal(await dialog.locator('pre').innerText(),expected);
  await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
  await page.locator('.document-head h1').filter({hasText:'2026-12-07.md'}).waitFor();
  assert.equal(await read('日记/2026-12-07.md'), expected);
  await journal(); assert.equal(await dialog.count(),0);
  const count = (await files()).length;
  const openPeriod = async label => {
    await button('显示日历').click();
    await button(label).click();
  };
  await openPeriod('打开 2026-12 月记'); await dialog.getByText('正文预览',{exact:true}).click();
  assert.equal((await dialog.locator('pre').innerText()).match(/^- \[\[/gm).length,31);
  await choose(combo('正文模板'),'空白'); await dialog.getByRole('button',{name:'取消'}).click();
  await openPeriod('打开 2026-12 月记'); await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
  await page.locator('.document-head h1').filter({hasText:'2026-12.md'}).waitFor();
  assert.match(await read('日记/2026-12.md'), /12-31\.md/);
  await openPeriod('打开 2026 年记'); await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
  await page.locator('.document-head h1').filter({hasText:'2026.md'}).waitFor();
  assert.equal((await read('日记/2026.md')).match(/^- \[\[/gm).length,12);
  assert.equal((await files()).length,count + 2);

  await button('新建笔记').click(); await button('从模板创建').click();
  await choose(combo('正文模板'),'模板/错误.md');
  await dialog.getByRole('alert').filter({hasText:'第 2 行'}).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'创建笔记'}).isDisabled(),true);
  await choose(combo('正文模板'),'模板/会议.md');
  await dialog.getByLabel('主持人').waitFor();
  await dialog.getByLabel('文档路径').fill('会议/产品例会');
  await dialog.getByLabel('文档日期').fill('2026-12-04');
  await dialog.getByLabel('主持人').fill('{{ date }}');
  await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
  await page.locator('.document-head h1').filter({hasText:'产品例会.md'}).waitFor();
  assert.match(await read('会议/产品例会.md'),/产品例会 · 2026-12-04 星期五\n\{\{ date \}\} 与 \{\{ date \}\}/);
  await page.locator('.file-tree [data-library-path="模板/"] .folder-name').click();
  await page.locator('.list-scroll [data-library-path="模板/月度复盘.md"] .entry').click();
  await page.locator('.document-head h1').filter({hasText:'月度复盘.md'}).waitFor();
  assert.ok((await read('模板/月度复盘.md')).includes('{{ journalIndex("month") }}'));
  await button('编辑模式').click(); await button('分屏编辑').click();
  await button('插入变量或函数').click(); await page.getByRole('menuitem',{name:/农历/}).click();
  assert.match(await page.getByLabel('笔记源码').innerText(), /\{\{ lunar \}\}/);
  await button('保存').click();
  const beforeConflict = await read('会议/产品例会.md');
  await button('新建笔记').click(); await button('从模板创建').click();
  await choose(combo('正文模板'),'模板/每日记录.md'); await dialog.getByLabel('一件小事').fill('保留填写');
  await dialog.getByLabel('文档路径').fill('会议/产品例会.md');
  await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
  await dialog.getByRole('alert').filter({hasText:'更换名称'}).waitFor();
  await dialog.getByLabel('文档路径').fill('会议/新会议');
  assert.equal(await dialog.getByLabel('一件小事').inputValue(),'保留填写');
  await dialog.getByRole('button',{name:'取消'}).click();
  assert.equal(await read('会议/产品例会.md'),beforeConflict);
  const templateFile = (await files()).find(f => f.path === '模板/会议.md');
  const moved = await fetch(`${origin}/api/v1/${endpoint}/${templateFile.file_id}`, {method:'PATCH',
    headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`}, body:JSON.stringify({path:'归档/会议.md',base_version_id:templateFile.current_version_id})});
  assert.ok(moved.ok);
  await page.setViewportSize({width:390,height:844}); await page.emulateMedia({colorScheme:'dark'});
  await page.goto(`${origin}/?vault=${id}`);
  await button('打开个人设置').click(); await button('模板目录').click();
  assert.deepEqual(await labels(directory, true), ['模板']);
  assert.ok(await directory.isVisible(), '关闭下拉列表后应留在模板目录设置');
  await button('返回设置分类').click(); await button('模板目录').waitFor();
  await button('关闭个人设置').click();
  await button('文件树更多').click(); await button('今日').click();
  await dialog.getByRole('alert').filter({hasText:'模板/会议.md'}).waitFor();
  assert.ok(await dialog.getByRole('button',{name:'创建笔记',exact:true}).isDisabled());
  await dialog.getByRole('button',{name:'使用空白'}).click();
  const bounds = await dialog.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390 && bounds.y >= 0 && bounds.y + bounds.height <= 844);
  assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await dialog.getByRole('button',{name:'取消'}).click();
  assert.equal((await files()).some(f => f.path === '日记/2026-12-08.md' || f.path === '会议/新会议.md'),false);
  await button('新建').click(); await button('从模板创建').click();
  await choose(combo('正文模板'),'模板/年度回顾.md'); await dialog.getByLabel('文档路径').fill('手机年度回顾');
  await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
  await page.locator('.phone-document-head h1').filter({hasText:'手机年度回顾.md'}).waitFor();
  console.log('PASS 日月年模板与索引、补写日期、首版正文、重名重试、模板移走、编辑器插入及手机深色界面创建');
} finally { await browser.close(); }
