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
  await page.evaluate(t => {
    sessionStorage.setItem('wenote-session',t);
    localStorage.setItem('wenote-journal-visible','false'); // Older clients could collapse the inline calendar.
  },token);
  await page.goto(`${origin}/?vault=${id}`);
  const button = name => page.getByRole('button',{name, exact:true});
  const calendar = page.getByRole('region', {name:'日记日历'});
  const popup = page.getByRole('dialog', {name:'日记月历'});
  const show = () => button('显示日历').click();
  const day = date => button(`打开 ${date} 日记`);
  const doc = name => page.locator('.document-head h1,.phone-document-head h1').filter({hasText:name});
  const creation = page.getByRole('dialog',{name:'创建笔记',exact:true});
  async function respondToCreation(path, accept = true) {
    await creation.getByText(path,{exact:false}).waitFor();
    await creation.getByRole('button',{name:accept ? '创建笔记' : '取消',exact:true}).click();
  }
  const shortcut = page.getByRole('combobox',{name:'快捷入口',exact:true});
  async function expectShortcut(label) {
    await calendar.getByRole('button',{name:label,exact:true}).waitFor();
    assert.deepEqual(await calendar.getByRole('button').allInnerTexts(), [label,'']);
    assert.ok(await button('显示日历').isVisible());
  }
  async function selectShortcut(label) {
    await button('打开个人设置').click();
    await button('日历与日记').click();
    await choose(shortcut,label);
    await button('关闭个人设置').click();
    await expectShortcut(label);
  }
  await calendar.waitFor();
  assert.equal(await popup.count(), 0);
  for (const width of [1024, 1360]) {
    await page.setViewportSize({width,height:900});
    await expectShortcut('今日');
    const row = await calendar.getByRole('button').all();
    const boxes = await Promise.all(row.map(b => b.boundingBox()));
    assert.ok(boxes.every((b,i) => b.y === boxes[0].y && (!i || b.x >= boxes[i-1].x + boxes[i-1].width - 1)));
    const bar = await calendar.boundingBox();
    assert.ok(boxes[1].x + boxes[1].width <= bar.x + bar.width + 1);
    assert.ok(await row[0].evaluate(el => el.scrollWidth <= el.clientWidth), '快捷文字应完整显示');
    const treeHeight = (await page.locator('.file-tree').boundingBox()).height;
    await show();
    const panel = await popup.boundingBox();
    assert.ok(panel.width >= 280 && panel.y >= boxes[1].y + boxes[1].height);
    assert.ok(panel.x + panel.width <= (await page.locator('.document-head').boundingBox()).x + 1, '浮层不应盖住正文');
    assert.equal((await page.locator('.file-tree').boundingBox()).height, treeHeight);
    await page.keyboard.press('Escape');
    await popup.waitFor({state:'hidden'});
    assert.equal(await button('显示日历').evaluate(el => document.activeElement === el), true);
  }
  await show();
  await page.getByRole('searchbox').first().click();
  await popup.waitFor({state:'hidden'});
  await show();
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
  await selectShortcut('今月');
  await page.reload();
  await expectShortcut('今月');
  await show();
  await day('2026-12-08').click();
  await doc('2026-12-08.md').waitFor();
  assert.equal(await (await api(endpoint)).files.find(f => f.path === '日记/2026-12-08.md').current_version_id, original.version_id);
  await popup.waitFor({state:'hidden'});
  await show();
  await button('下个月').click();
  await button('今月').click();
  await respondToCreation('日记/2026-12.md', false);
  assert.deepEqual(await paths(), start);
  await doc('2026-12-08.md').waitFor();
  await button('今月').click();
  await respondToCreation('日记/2026-12.md');
  await doc('2026-12.md').waitFor();
  await selectShortcut('今年');
  await button('今年').click();
  await respondToCreation('日记/2026.md');
  await doc('2026.md').waitFor();
  assert.deepEqual(await paths(), [...start, '日记/2026-12.md','日记/2026.md'].sort());
  // Another client moves the visible file while this tab still has its old path in the list.
  const yearNote = (await api(endpoint)).files.find(f => f.path === '日记/2026.md');
  await show(); await day('2026-12-08').click();
  await api(`${endpoint}/${yearNote.file_id}`, {path:'归档/2026.md', base_version_id:yearNote.current_version_id}, 'PATCH');
  await show();
  await button('打开 2026 年记').click();
  await respondToCreation('日记/2026.md');
  await doc('2026.md').waitFor();
  assert.ok((await paths()).includes('日记/2026.md'), '外部移走的文件应当在配置路径重新创建');
  await button('编辑模式').click();
  await button('分屏编辑').click();
  const source = page.getByLabel('笔记源码');
  await source.fill('还没保存的年记');
  await button('今年').click();
  assert.equal(await source.innerText(), '还没保存的年记');
  await show();
  await day('2026-12-09').click();
  await respondToCreation('日记/2026-12-09.md',false);
  assert.equal(await source.innerText(), '还没保存的年记');
  await show();
  await day('2026-12-09').click();
  await respondToCreation('日记/2026-12-09.md');
  const confirm = page.getByRole('dialog',{name:'放弃编辑'});
  await confirm.getByRole('button',{name:'取消'}).click();
  assert.equal(await source.innerText(), '还没保存的年记');
  assert.ok(!(await paths()).includes('日记/2026-12-09.md'));
  await show();
  await day('2026-12-09').click();
  await respondToCreation('日记/2026-12-09.md');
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
  await show();
  await day('2026-12-10').click();
  await respondToCreation('日记/2026-12-10.md');
  await doc('2026-12-10.md').waitFor();
  assert.ok(competing);
  assert.equal((await api(endpoint)).files.find(f => f.path === '日记/2026-12-10.md').current_version_id, competing.version_id);
  await page.unroute(`**/api/v1/${endpoint}`);
  // A newly synced note is already on the server but absent from this tab's list.
  const synced = await seed('日记/2026-12-11.md','另一端刚同步的正文');
  await show(); await day('2026-12-11').click();
  await doc('2026-12-11.md').waitFor();
  assert.equal((await api(endpoint)).files.find(f => f.path === '日记/2026-12-11.md').current_version_id,synced.version_id);
  await button('打开个人设置').click();
  await button('日历与日记').click();
  await choose(shortcut,'今日');
  const directory = page.getByRole('combobox',{name:'日记目录'});
  await directory.fill('../无效');
  await button('保存日记设置').click();
  await page.getByText('请输入笔记库内的有效相对目录').waitFor();
  await directory.fill('工作/复盘');
  await page.getByRole('option',{name:'工作/复盘',exact:true}).waitFor();
  await directory.press('Escape');
  assert.ok(await page.getByRole('dialog',{name:'个人设置'}).isVisible());
  await directory.click();
  await page.getByRole('option',{name:'工作/复盘',exact:true}).click();
  const formatChoice = page.getByRole('combobox',{name:'日期格式'});
  const pattern = page.getByRole('textbox',{name:'自定义格式'});
  await choose(formatChoice,'2026/12/2026-12-08');
  assert.equal(await pattern.inputValue(),'YYYY/MM/YYYY-MM-DD');
  await page.getByText('工作/复盘/2026/12/2026-12-08.md',{exact:true}).waitFor();
  await pattern.fill('../YYYY/MM/DD');
  await button('保存日记设置').click();
  assert.ok(await page.getByRole('alert').last().isVisible());
  await pattern.fill('YYYY/MM/YYYY-MM-DD');
  await button('月记').click();
  await pattern.fill('YYYY年/月记/M月');
  await button('年记').click();
  await pattern.fill('YYYY年/年度总结');
  await button('保存日记设置').click();
  await button('关闭个人设置').click();
  await show();
  await day('2027-01-01').click();
  await respondToCreation('工作/复盘/2027/01/2027-01-01.md');
  await doc('2027-01-01.md').waitFor();
  assert.ok((await paths()).includes('工作/复盘/2027/01/2027-01-01.md'));
  await page.reload();
  await button('今日').click();
  await respondToCreation('工作/复盘/2026/12/2026-12-08.md');
  await doc('2026-12-08.md').waitFor();
  assert.ok((await paths()).includes('工作/复盘/2026/12/2026-12-08.md'));
  await selectShortcut('今月');
  await button('今月').click(); await respondToCreation('工作/复盘/2026年/月记/12月.md');
  await doc('12月.md').waitFor();
  await selectShortcut('今年');
  await button('今年').click(); await respondToCreation('工作/复盘/2026年/年度总结.md');
  await doc('年度总结.md').waitFor();
  await choose(page.getByLabel('笔记库',{exact:true}), '另一个库');
  await button('今日').click();
  await respondToCreation('日记/2026-12-08.md');
  await doc('2026-12-08.md').waitFor();
  assert.deepEqual((await api(`vaults/${other.id}/files`)).files.map(f => f.path), ['日记/2026-12-08.md']);
  // Reload the second vault explicitly, including after changing the visibility preference.
  await page.goto(`${origin}/?vault=${other.id}`);
  await button('打开个人设置').click();
  await button('日历与日记').click();
  await choose(shortcut,'今月');
  const visibility = page.getByRole('switch',{name:'显示日记快捷栏'});
  await visibility.click();
  await button('关闭个人设置').click();
  await page.reload();
  await button('打开个人设置').click();
  assert.equal(await calendar.count(), 0);
  await button('日历与日记').click();
  assert.equal(await visibility.getAttribute('aria-checked'), 'false');
  assert.equal(await shortcut.count(), 0);
  await visibility.click();
  await button('关闭个人设置').click();
  await expectShortcut('今月');
  await page.setViewportSize({width:860,height:780});
  if (!await calendar.isVisible()) await button('展开文件树').click();
  await show();
  await page.keyboard.press('Escape');
  await popup.waitFor({state:'hidden'});
  assert.ok(await button('关闭文件树').isVisible());
  await show();
  await button('下个月').click();
  await button('打开 2027 年记').click();
  await respondToCreation('日记/2027.md');
  await doc('2027.md').waitFor();
  await page.setViewportSize({width:390,height:844});
  await button('返回笔记列表').click();
  await button('文件树更多').click();
  await expectShortcut('今月');
  const toggleBox = await button('显示日历').boundingBox();
  assert.ok(toggleBox.width >= 48 && toggleBox.height >= 48);
  await show();
  const mobileBox = await popup.boundingBox();
  assert.ok(mobileBox.x >= 0 && mobileBox.x + mobileBox.width <= 390 && mobileBox.y >= 0 && mobileBox.y + mobileBox.height <= 844);
  await day('2026-12-09').click();
  await respondToCreation('日记/2026-12-09.md');
  await doc('2026-12-09.md').waitFor();
  await button('返回笔记列表').click();
  await button('文件树更多').click();
  await expectShortcut('今月');
  await show();
  await button('打开 2026-12 月记').click();
  await respondToCreation('日记/2026-12.md');
  await doc('2026-12.md').waitFor();
  await button('返回笔记列表').click();
  await button('文件树更多').click();
  await button('今月').click();
  await doc('2026-12.md').waitFor();
  assert.equal(await page.getByRole('dialog',{name:'文件树更多'}).count(), 0);
  // A tab left open over New Year must use the new local date for all three shortcuts.
  await page.setViewportSize({width:1360,height:900});
  await page.clock.setFixedTime(new Date('2026-12-31T18:30:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  for (const [label, key] of [['今日','2027-01-01'],['今月','2027-01'],['今年','2027']]) {
    await selectShortcut(label);
    await button(label).click();
    if (label !== '今年') await respondToCreation(`日记/${key}.md`);
    await doc(`${key}.md`).waitFor();
  }
  // The installed iOS client still supports webviews without the HTML Popover API.
  await page.addInitScript(() => {
    delete HTMLElement.prototype.hidePopover;
    delete HTMLElement.prototype.showPopover;
  });
  await page.reload();
  await show();
  await day('2027-01-02').click();
  await respondToCreation('日记/2027-01-02.md');
  await doc('2027-01-02.md').waitFor();
  await show(); await button('打开 2027-01 月记').click();
  await doc('2027-01.md').waitFor();
  // Keep an existing custom folder from clients that predate the naming preferences.
  const legacyVault = await api('vaults', {name:'旧版设置测试'});
  await page.evaluate(([email,vault]) => localStorage.setItem(`wenote-journal-folder:${JSON.stringify([location.origin,email,vault])}`,'旧版日记'), [credentials.email,legacyVault.id]);
  await page.goto(`${origin}/?vault=${legacyVault.id}`);
  await button('今日').click();
  await respondToCreation('旧版日记/2027-01-01.md', false);
  assert.ok(!(await api(`vaults/${legacyVault.id}/files`)).files.some(f => f.path.startsWith('旧版日记/')));
  await page.evaluate(([email,vault]) => {
    localStorage.setItem('wenote-journal-shortcuts-visible','false');
    localStorage.setItem(`wenote-journal-settings:${JSON.stringify([location.origin,email,vault])}`,'{');
  },[credentials.email,legacyVault.id]);
  await page.reload();
  await button('打开个人设置').click(); await button('日历与日记').click();
  assert.equal(await visibility.getAttribute('aria-checked'),'false');
  assert.equal(await directory.inputValue(),'旧版日记');
  await button('关闭个人设置').click();
  await page.setViewportSize({width:390,height:844}); await page.reload();
  await button('打开个人设置').click(); await button('日历与日记').click();
  const track = await visibility.boundingBox();
  assert.ok(track.width >= track.height * 1.8, '手机开关应保持横向轨道');
  assert.ok(await page.locator('.journal-settings').evaluate(el => el.scrollWidth <= el.clientWidth));
  console.log('PASS 快捷栏、跨年、日历浮层、浅深色、日月年格式、目录升级、创建确认和取消、并发创建、草稿、平板和手机');
} finally { await browser.close(); }
