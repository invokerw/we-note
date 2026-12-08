import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';
import { choose } from './choices.mjs';

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error('Set WENOTE_TEST_ORIGIN to a disposable instance');
let token = '';
async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(`${origin}/api/v1/${path}`, {method,
    headers: {'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body: JSON.stringify(body)});
  assert.ok(r.ok, `${r.status} ${await r.clone().text()}`);
  return r.json();
}
const credentials = {email:`calendar-${randomUUID()}@example.invalid`, password:'journal-calendar-test'};
await api('auth/register', credentials);
token = (await api('auth/login', credentials)).access_token;
const {id} = await api('vaults', {name:'日历测试'});
const other = await api('vaults', {name:'另一个库'});
const endpoint = `vaults/${id}/files`;
const seed = async (path, text) => api(endpoint, {path, content:Buffer.from(text).toString('base64')});
const original = await seed('日记/2026-12-08.md', '已有的日记正文');
await seed('工作/复盘/说明.md', '说明');
const paths = async () => (await api(endpoint)).files.map(file => file.path).sort();
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1360,height:900}, timezoneId:'Asia/Shanghai'});
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date('2026-12-08T04:00:00Z'));
  await page.goto(origin);
  await page.evaluate(t => sessionStorage.setItem('wenote-session',t),token);
  await page.goto(`${origin}/?vault=${id}`);
  const button = name => page.getByRole('button',{name, exact:true});
  const calendar = page.getByRole('region', {name:'日记日历'});
  const day = date => button(`打开 ${date} 日记`);
  const doc = name => page.locator('.document-head h1,.phone-document-head h1').filter({hasText:name});
  await calendar.waitFor();
  assert.equal(await day('2026-12-08').getAttribute('aria-current'), 'date');
  assert.match(await day('2026-12-22').getAttribute('title'), /冬至/);
  for (const colorScheme of ['dark', 'light']) {
    await page.emulateMedia({colorScheme});
    await page.locator(`html[data-color-scheme="${colorScheme}"]`).waitFor();
    const colors = await calendar.evaluate(el => ['[aria-current="date"]', '.journal-date:not([aria-current]):not([data-outside])']
      .map(selector => getComputedStyle(el.querySelector(selector)).backgroundColor));
    assert.notEqual(colors[0], colors[1]);
  }
  const start = await paths();
  await button('上个月').click();
  await button('上个月').click();
  assert.match(await day('2026-10-10').innerText(), /班/);
  await button('下个月').click();
  await button('今天').click();
  assert.deepEqual(await paths(), start);
  await button('隐藏日历').click();
  await page.reload();
  await button('显示日历').click();
  await day('2026-12-08').click();
  await doc('2026-12-08.md').waitFor();
  assert.equal(await (await api(endpoint)).files.find(f => f.path === '日记/2026-12-08.md').current_version_id, original.version_id);
  await button('打开 2026-12 月记').click();
  await doc('2026-12.md').waitFor();
  await button('打开 2026 年记').click();
  await doc('2026.md').waitFor();
  assert.deepEqual(await paths(), [...start, '日记/2026-12.md','日记/2026.md'].sort());
  // Another client moves the visible file while this tab still has its old path in the list.
  const yearNote = (await api(endpoint)).files.find(f => f.path === '日记/2026.md');
  await day('2026-12-08').click();
  await api(`${endpoint}/${yearNote.file_id}`, {path:'归档/2026.md', base_version_id:yearNote.current_version_id}, 'PATCH');
  await button('打开 2026 年记').click();
  await doc('2026.md').waitFor();
  assert.ok((await paths()).includes('日记/2026.md'), '外部移走的文件应当在配置路径重新创建');
  await button('编辑模式').click();
  await button('分屏编辑').click();
  const source = page.getByLabel('笔记源码');
  await source.fill('还没保存的年记');
  await button('打开 2026 年记').click();
  assert.equal(await source.innerText(), '还没保存的年记');
  await day('2026-12-09').click();
  const confirm = page.getByRole('dialog',{name:'放弃编辑'});
  await confirm.getByRole('button',{name:'取消'}).click();
  assert.equal(await source.innerText(), '还没保存的年记');
  assert.ok(!(await paths()).includes('日记/2026-12-09.md'));
  await day('2026-12-09').click();
  await confirm.getByRole('button',{name:'放弃编辑'}).click();
  await doc('2026-12-09.md').waitFor();
  // Win the create race between the lookup and this tab's first write.
  let competing;
  await page.route(`**/api/v1/${endpoint}`, async route => {
    if (!competing && route.request().method() === 'POST' && route.request().postDataJSON()?.path === '日记/2026-12-10.md') {
      competing = await seed('日记/2026-12-10.md', '另一窗口先写入的正文');
    }
    await route.continue();
  });
  await day('2026-12-10').click();
  await doc('2026-12-10.md').waitFor();
  assert.ok(competing);
  assert.equal((await api(endpoint)).files.find(f => f.path === '日记/2026-12-10.md').current_version_id, competing.version_id);
  await page.unroute(`**/api/v1/${endpoint}`);
  await button('打开个人设置').click();
  await button('日历与日记').click();
  const directory = page.getByRole('combobox',{name:'日记目录'});
  await directory.fill('../无效');
  await button('保存目录').click();
  await page.getByText('请输入笔记库内的有效相对目录').waitFor();
  await directory.fill('工作/复盘');
  await page.getByRole('option',{name:'工作/复盘',exact:true}).waitFor();
  await directory.press('Escape');
  assert.ok(await page.getByRole('dialog',{name:'个人设置'}).isVisible());
  await directory.click();
  await page.getByRole('option',{name:'工作/复盘',exact:true}).click();
  await button('保存目录').click();
  await button('关闭个人设置').click();
  await day('2027-01-01').click();
  await doc('2027-01-01.md').waitFor();
  assert.ok((await paths()).includes('工作/复盘/2027-01-01.md'));
  await page.reload();
  await day('2026-12-08').click();
  await doc('2026-12-08.md').waitFor();
  assert.ok((await paths()).includes('工作/复盘/2026-12-08.md'));
  await choose(page.getByLabel('笔记库',{exact:true}), '另一个库');
  await day('2026-12-08').click();
  await doc('2026-12-08.md').waitFor();
  assert.deepEqual((await api(`vaults/${other.id}/files`)).files.map(f => f.path), ['日记/2026-12-08.md']);
  await page.setViewportSize({width:390,height:844});
  await button('返回笔记列表').click();
  await button('打开笔记库目录').click();
  await day('2026-12-09').click();
  await doc('2026-12-09.md').waitFor();
  await button('返回笔记列表').click();
  await button('打开笔记库目录').click();
  await button('打开 2026-12 月记').click();
  await doc('2026-12.md').waitFor();
  console.log('PASS 日历、浅深色、导航、偏好、旧文件、并发创建、草稿、目录、切库与手机目录');
} finally { await browser.close(); }
