import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error('Set WENOTE_TEST_ORIGIN to a disposable test server');
const browser = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH });
const credentials = { email: `tree-${randomUUID()}@example.invalid`, password: 'workspace-tree-test' };
let token = '';
async function api(path, body) {
  const response = await fetch(`${origin}/api/v1/${path}`, {
    method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
    body: body && JSON.stringify(body),
  });
  assert.ok(response.ok, await response.clone().text());
  return response.json();
}
try {
  await api('auth/register', credentials);
  token = (await api('auth/login', credentials)).access_token;
  const vault = (await api('vaults', { name: '工作笔记' })).id;
  const files = `vaults/${vault}/files`;
  const shortPath = '归档/书.md';
  const versionPath = '归档/资料/中文/阅读/清单/书-v2.md';
  const longPath = `归档/${'年度读书记录'.repeat(6)}-v2.md`;
  const paths = [
    '技术/Android/源码.md', '技术/Android/环境.md', '技术/Linux/源码.md',
    shortPath, versionPath, longPath, '首页.md',
  ];
  for (const path of paths) {
    await api(files, { path, content: Buffer.from('# ' + path).toString('base64') });
  }
  const p = await browser.newPage({ viewport: { width: 1512, height: 900 } });
  const errors = [];
  p.on('pageerror', error => errors.push(String(error)));
  p.setDefaultTimeout(5500);
  await p.addInitScript(token => {
    sessionStorage.setItem('wenote-session', token);
    localStorage.setItem('wenote-workspace-columns', '2');
  }, token);
  await p.goto(`${origin}/?vault=${vault}`);
  const button = (name, parent = p) => parent.getByRole('button', {name, exact: true});
  const row = path => p.locator(`.entry-row[data-library-path="${path}"]`);
  const click = path => row(path).locator('.entry').click();
  const width = async target => (await p.locator(target).boundingBox()).width;
  await row('首页.md').waitFor();
  assert.equal((await p.locator('.workspace').boundingBox()).x, 352, 'legacy layout should open the compact rail and tree');
  assert.equal(await width('.sidebar'), 64);
  assert.equal(await p.getByRole('tree').count(), 1);
  assert.equal(await p.locator('.entry-row small,.layout-options,.entry-more').count(), 0);
  assert.equal((await row('首页.md').boundingBox()).height, 27);
  // CSS ellipses leave textContent intact. Check the width of each rendered part.
  async function checkFullName(path) {
    const name = row(path).locator('.tree-name');
    assert.equal(await name.textContent(), path.split('/').at(-1));
    assert.ok(await name.evaluate(el => [el, ...el.children].every(part =>
      part.clientWidth > 0 && part.scrollWidth <= part.clientWidth)), `${path} should fit without clipping the extension`);
  }
  async function checkNames() {
    await checkFullName(shortPath);
    const long = row(longPath).locator('.tree-name');
    assert.ok(await long.evaluate(el => {
      const [stem, suffix] = el.children;
      return stem.scrollWidth > stem.clientWidth && suffix.textContent === '-v2.md' && suffix.scrollWidth <= suffix.clientWidth;
    }), 'only the stem of a long name should be truncated');
    assert.equal(await row(longPath).locator('.entry').getAttribute('title'), longPath);
  }
  await checkNames();
  await click(shortPath);
  const head = p.locator('.note-heading');
  await head.locator(`h1[title="${shortPath}"]`).waitFor();
  await checkFullName(shortPath);
  await click('技术/Android/源码.md');
  await head.locator('h1[title="技术/Android/源码.md"]').waitFor();
  assert.equal((await head.boundingBox()).height, 44);
  // A folder name toggles the branch and sets the creation target, even for an open ancestor.
  await click('技术/Android/');
  await row('技术/Android/源码.md').waitFor({state:'detached'});
  assert.equal(await row('技术/Android/').getAttribute('aria-expanded'), 'false');
  await row('技术/Android/').locator('.tree-kind').click();
  await row('技术/Android/源码.md').waitFor();
  await button('折叠Linux').click();
  assert.equal(await p.getByRole('tree').getAttribute('data-library-path'), '技术/Android/');
  await click('技术/');
  await row('技术/Android/').waitFor({state:'detached'});
  await button('新建笔记').click();
  await button('Markdown', p.getByRole('dialog')).click();
  assert.equal(await p.getByLabel('新笔记路径').inputValue(), '技术/未命名.md');
  await button('取消', p.getByRole('dialog')).click();
  await head.locator('h1[title="技术/Android/源码.md"]').waitFor();
  await click('技术/');
  await row('技术/Android/源码.md').waitFor();
  assert.equal(await row('技术/Linux/').getAttribute('aria-expanded'), 'false');
  await button('展开Linux').click();
  await click('技术/Android/');
  await row('技术/Android/源码.md').waitFor({state:'detached'});
  await button('定位到 技术/Android/', head).click();
  await row('技术/Android/源码.md').waitFor();
  await button('加星', head).click();
  await row('技术/Android/源码.md').getByLabel('已加星').waitFor();
  await click('首页.md');
  await button('后退', head).click();
  await head.getByText('Android', {exact:true}).waitFor();
  await button('前进', head).click();
  await head.locator('h1[title="首页.md"]').waitFor();
  // Switching the reading target must not implicitly mark it for a later batch.
  await click('技术/Android/源码.md');
  await click('首页.md');
  await row('技术/Android/环境.md').locator('.entry').click({modifiers: ['ControlOrMeta']});
  assert.equal(await row('首页.md').getAttribute('aria-selected'), 'false');
  await button('已选 1 项').waitFor();
  await button('取消').click();
  await button('折叠技术').click();
  await row('技术/').locator('.entry').click({button: 'right'});
  await p.getByRole('menuitem', {name: '选择直接子项'}).click();
  await button('已选 2 项').click();
  assert.deepEqual(await p.locator('.selected-paths li').allTextContents(), ['技术/Android/', '技术/Linux/']);
  await p.keyboard.press('Escape');
  await button('取消').click();
  await button('展开技术').click();
  await button('选择').click();
  await click('技术/Android/环境.md');
  await click('技术/Linux/');
  await button('折叠技术').click();
  await button('已选 2 项').click();
  await p.getByRole('dialog').getByText('技术/Android/环境.md', {exact:true}).waitFor();
  await p.keyboard.press('Escape');
  await button('展开技术').click();
  assert.ok(await row('技术/').locator('input').evaluate(el => el.indeterminate));
  await click('技术/');
  await button('已选 1 项').waitFor();
  assert.ok(await row('技术/Linux/').locator('input').isDisabled());
  await click('技术/');
  await button('已选 2 项').waitFor();
  await button('删除', p.getByRole('toolbar',{name:'批量操作'})).click();
  await p.getByRole('dialog').getByText(/1 个文件和 1 个文件夹.*另有 1 个文件/).waitFor();
  await button('取消', p.getByRole('dialog')).click();
  await button('移动到…').click();
  const dialog = p.getByRole('dialog');
  await dialog.getByLabel('搜索目标文件夹').fill('归档');
  await button('归档/', dialog).click();
  await button('移动到这里', dialog).click();
  await row('归档/Linux/源码.md').waitFor();
  await row('归档/环境.md').waitFor();
  await head.locator('h1[title="首页.md"]').waitFor();
  await button('文件树更多').click();
  await button('撤销移动 2 项').click();
  await row('技术/Linux/源码.md').waitFor();
  await p.getByRole('searchbox').fill('源码');
  await row('技术/Android/环境.md').waitFor({state:'detached'});
  await button('选择').click();
  assert.equal(await p.locator('.entry-row input').count(), 2);
  await button('批量更多操作').click();
  await button('全选结果').click();
  await button('已选 2 项').waitFor();
  await button('取消').click();
  await p.getByRole('searchbox').fill('');
  await button('收起文件树', head).click();
  await p.getByRole('tree').waitFor({state:'hidden'});
  await button('展开文件树', head).click();
  await p.getByRole('tree').waitFor();
  const storedLayout = await p.evaluate(() => localStorage.getItem('wenote-workspace-columns'));
  await p.setViewportSize({width:1024,height:850});
  await button('选择').click();
  await checkFullName(versionPath);
  await button('取消').click();
  await button('更多操作', head).click();
  await button('展开笔记助手').click();
  await p.getByRole('tree').waitFor({state:'hidden'});
  assert.ok(await width('.workspace') >= 480);
  await button('展开文件树',head).click();
  await p.getByRole('tree').waitFor();
  await p.locator('.assistant-panel').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(() => localStorage.getItem('wenote-workspace-columns')), storedLayout);
  await p.setViewportSize({width:820,height:850});
  await button('展开文件树',head).click();
  await p.getByRole('tree').waitFor();
  await p.setViewportSize({width:390,height:844});
  const tabs = p.locator('.phone-tabs');
  await tabs.waitFor();
  assert.equal((await p.locator('.tree-header').boundingBox()).height, 52);
  await checkNames();
  const selectBox = await button('选择').boundingBox(), moreBox = await button('文件树更多').boundingBox();
  assert.ok(selectBox.width >= 48 && moreBox.width >= 48 && moreBox.x - selectBox.x - selectBox.width >= 2);
  assert.deepEqual(await tabs.locator('button').allTextContents(), ['笔记','新建','加星']);
  await button('加星',tabs).click();
  await row('首页.md').waitFor({state:'detached'});
  await button('选择').click();
  await click('技术/Android/源码.md');
  assert.deepEqual(await tabs.locator('button').allTextContents(), ['移动','删除','更多']);
  await button('删除',tabs).click();
  await button('移入回收站',dialog).click();
  await row('技术/Android/源码.md').waitFor({state:'detached'});
  assert.equal((await api(files)).files.length, paths.length - 1);
  await button('笔记',tabs).click();
  await click('技术/Android/环境.md');
  await tabs.waitFor({state:'hidden'});
  await p.setViewportSize({width:320,height:680});
  await button('返回笔记列表').click();
  await tabs.waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('workspace tree, navigation, selection, real move/undo, filtered deletion and phone actions passed');
} finally { await browser.close(); }
