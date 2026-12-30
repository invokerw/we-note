import { contrast } from './contrast.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error('Set WENOTE_TEST_ORIGIN to a disposable server');
let browser, token;
async function api(route, method, body) {
  const response = await fetch(`${origin}/api/v1/${route}`, {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || ''}`, 'Idempotency-Key': randomUUID() },
    body: JSON.stringify(body),
  });
  assert.ok(response.ok, await response.clone().text());
  if (response.status !== 204) return response.json();
}
before(async () => {
  const credentials = {email: `${randomUUID()}@example.invalid`, password: 'library-ui-review'};
  await api('auth/register', 'POST', credentials);
  token = (await api('auth/login', 'POST', credentials)).access_token;
  const vault = (await api('vaults','POST',{name:'设计验收'})).id;
  const files = `vaults/${vault}/files`;
  for (const path of ['示例.md', '旧笔记.md']) {
    const note = await api(files,'POST',{path, content:Buffer.from('# 恢复预览\n\n测试正文').toString('base64')});
    if (path === '旧笔记.md') await api(`${files}/${note.file_id}`, 'DELETE', {base_version_id:note.version_id});
  }
  browser = await chromium.launch({channel:'chrome'});
});
after(async () => browser?.close());
async function open(t, dark = false, width = 1280) {
  const page = await browser.newPage({viewport:{width,height:800}});
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.addInitScript(({token,dark}) => {
    sessionStorage.setItem('wenote-session', token);
    localStorage.setItem('wenote-color-scheme-v1',dark?'dark':'light');
  }, {token,dark});
  await page.goto(origin);
  await button(page,'示例.md').waitFor();
  return page;
}
const button = (page,name) => page.getByRole('button',{name,exact:true});
const color = (locator,key) => locator.evaluate((el,key) => getComputedStyle(el)[key],key);
test('新建笔记与命名弹窗使用相同的主按钮', async t => {
  const page=await open(t);
  const create=button(page,'新建笔记');
  const background=await color(create,'backgroundColor');
  await create.click(); await button(page,'Markdown').click();
  assert.equal(await color(button(page,'创建'),'backgroundColor'),background);
});
test('标签页的搜索与新建和其他笔记视图对齐', async t => {
  const page = await open(t);
  const sidebar = page.getByRole('region', {name: '文件树'});
  const search = sidebar.getByRole('searchbox', {name: '搜索笔记'});
  const create = button(sidebar, '新建笔记');
  const searchBox = await search.boundingBox(), createBox = await create.boundingBox();
  const rail = page.getByRole('navigation', {name: '笔记库导航'});
  for (const name of ['最近', '加星', '标签']) {
    await button(rail, name).click();
    await rail.locator('[aria-current=page]').filter({hasText: name}).waitFor();
    assert.deepEqual(await create.boundingBox(), createBox, `${name}的新建按钮不应上移`);
    assert.deepEqual(await search.boundingBox(), searchBox, `${name}应保留顶部搜索框`);
  }
  await sidebar.getByPlaceholder('筛选标签').waitFor();
  await button(sidebar, '我的分享').waitFor();
});
test('回收站从库名行开始，离开后恢复文件树操作', async t => {
  const page = await open(t, true, 1040);
  const sidebar = page.getByRole('region', {name: '文件树'});
  const search = sidebar.getByRole('searchbox', {name: '搜索笔记'});
  const top = (await search.boundingBox()).y;
  assert.ok(top > (await sidebar.boundingBox()).y, '侧栏顶部应有留白');
  await button(page, '回收站').click();
  await button(sidebar, '旧笔记.md').waitFor();
  const header = sidebar.locator('.tree-header');
  await header.getByText('设计验收', {exact: true}).waitFor();
  assert.equal((await header.boundingBox()).y, top, '库名行应沿用搜索行的顶部留白');
  assert.equal(await sidebar.locator('.list-search, .tree-create, .tree-shortcuts').count(), 0);
  assert.equal(await header.getByRole('button').count(), 0);
  await header.getByRole('combobox').click();
  await page.getByRole('option', {name: '设计验收'}).waitFor();
  await page.keyboard.press('Escape');
  await button(page, '全部笔记').click();
  for (const name of ['新建笔记', '上传笔记', '我的分享', '新建笔记库', '文件树更多']) await button(sidebar, name).waitFor();
  assert.equal((await search.boundingBox()).y, top);
});
test('短窗口窄栏可滚动，回收站和专注模式可达', async t => {
  const page = await open(t, true, 1040);
  await page.setViewportSize({ width: 1040, height: 300 });
  const rail = page.getByRole('navigation', { name: '笔记库导航' });
  assert.ok(await rail.evaluate(el => el.scrollWidth === el.clientWidth && el.scrollHeight > el.clientHeight));
  await button(rail, '回收站').click();
  await button(page, '旧笔记.md').waitFor();
  assert.ok(await rail.evaluate(el => el.scrollTop > 0));
  await button(rail, '专注写作').click();
  await button(page, '退出专注').click();
  await rail.waitFor();
});
test('深色回收站正文和标题可读', async t => {
  const page=await open(t,true);
  await button(page,'回收站').click(); await button(page,'旧笔记.md').click();
  const bg=await color(page.locator('main.workspace'),'backgroundColor');
  for (const element of ['p','h1']) {
    const text=page.locator(`.trash-preview-content .reading ${element}`).first();
    await text.waitFor(); assert.ok(contrast(await color(text,'color'),bg)>=4.5,element);
  }
});
test('手机深色目录和条目右键状态可读', async t => {
  const page=await open(t,true,390);
  const sidebar=page.getByRole('region',{name:'文件树'});
  assert.ok(contrast(await color(sidebar,'color'),await color(sidebar,'backgroundColor'))>=4.5);
  await page.setViewportSize({width:1280,height:800});
  await page.locator('.workspace-rail').waitFor();
  await button(page,'示例.md').click({button:'right'});
  const target=page.locator('.entry-row[data-context]');
  assert.ok(contrast(await color(target,'color'),await color(target,'backgroundColor'))>=4.5);
});
test('手机回收站条目操作从底部打开', async t => {
  const page=await open(t,true,390);
  await button(page,'文件树更多').click(); await button(page,'回收站').click();
  await button(page,'旧笔记.md 的回收站操作').click();
  const sheet=page.getByRole('dialog',{name:'回收站操作'});
  await button(sheet,'恢复').waitFor(); await button(sheet,'取消').click();
  await button(page,'旧笔记.md').waitFor();
});
for (const phone of [false, true]) {
  test(`侧栏建库加号为库名留出空间（${phone ? '手机深色' : '紧凑桌面浅色'}）`, async t => {
    const page = await open(t, phone, phone ? 390 : 1040);
    const sidebar = page.getByRole('region', {name: '文件树'});
    const name = sidebar.getByText('设计验收', {exact: true});
    assert.ok(await name.evaluate(el => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth), '四字库名应完整显示');
    const shortcut = button(sidebar, '新建笔记库');
    assert.equal(await shortcut.innerText(), '');
    assert.ok(await shortcut.locator('svg[data-icon="plus"]').isVisible());
    assert.equal(await shortcut.getAttribute('title'), '新建笔记库');
    const {width, height} = await shortcut.boundingBox();
    assert.equal(width, height, '加号按钮应为方形');
    if (phone) assert.ok(width >= 48, '手机触控区域至少 48 × 48');
  });
}
test('新建库和上传路径使用库内表单', async t => {
  const page = await open(t);
  await button(page, '新建笔记库').click();
  const vaultDialog = page.getByRole('dialog', { name: '新建笔记库' });
  await vaultDialog.getByLabel('笔记库名称').fill('取消建库');
  await button(vaultDialog, '取消').click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, '上传笔记').click();
  await (await chooser).setFiles({name:'上传.md', mimeType:'text/plain', buffer:Buffer.from('验收')});
  const upload = page.getByRole('dialog', { name: '上传笔记' });
  await upload.getByLabel('保存路径').fill('归档/上传.md');
  await button(upload, '上传').click();
  await page.getByRole('heading',{name:'上传.md'}).waitFor();
});
for (const [layout, width, dark] of [['宽屏浅色', 1280, false], ['手机深色', 390, true]]) {
  test(`个人设置的文件选择按钮支持键盘操作和统一样式（${layout}）`, async t => {
    const page = await open(t, dark, width);
    await button(page, '打开个人设置').click();
    const settings = page.getByRole('dialog', { name: '个人设置' });
    let firstStyle;
    for (const [section, label, accept] of [
      ['账户与安全', '更换头像', 'image/png,image/jpeg,image/gif,image/webp'],
      ['编辑与插件', '安装本地插件包', '.zip'],
      ['导出/导入', '选择 ZIP', '.zip,application/zip'],
    ]) {
      await button(settings, section).click();
      const input = settings.getByLabel(label, { exact: true });
      await input.waitFor({ state: 'attached' });
      assert.ok(await input.isHidden(), `${label} 应只显示主题按钮`);
      const trigger = button(settings, label);
      const style = await trigger.evaluate(el => {
        const { backgroundColor, color, borderRadius, height } = getComputedStyle(el);
        return { backgroundColor, color, borderRadius, height };
      });
      firstStyle ??= style;
      assert.deepEqual(style, firstStyle);
      assert.ok(contrast(style.color, style.backgroundColor) >= 4.5, label);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.press('Enter')]);
      assert.equal(await chooser.element().getAttribute('accept'), accept);
      await chooser.setFiles([]);
      assert.equal(await trigger.isEnabled(), true);
      if (label === '选择 ZIP') {
        await page.context().setOffline(true);
        await settings.getByText('连接服务器并登录当前库后可导入。').waitFor();
        assert.ok(await trigger.isDisabled());
        assert.ok(await input.isDisabled());
        await page.context().setOffline(false);
        await settings.getByText('连接服务器并登录当前库后可导入。').waitFor({ state: 'hidden' });
        assert.ok(await trigger.isEnabled());
      }
      if (width === 390) await button(settings, '返回设置分类').click();
    }
  });
}
for (const dark of [false, true]) {
  test(`手机设置详情的返回导航（${dark ? '深色' : '浅色'}）`, async t => {
    const page = await open(t, dark, 390);
    await button(page, '打开个人设置').click();
    const dialog = page.getByRole('dialog', { name: '个人设置', exact: true });
    const back = button(dialog, '返回设置分类');
    const close = button(dialog, '关闭个人设置');
    assert.equal(await back.isVisible(), false);
    const category = button(dialog, '外观');
    await category.click();
    await back.waitFor();
    if (process.env.WENOTE_UI_PREVIEW_DIR) {
      await dialog.screenshot({ path: `${process.env.WENOTE_UI_PREVIEW_DIR}/settings-${dark ? 'dark' : 'light'}.png` });
    }
    const heading = dialog.getByRole('heading', { name: '外观', exact: true });
    assert.equal(await heading.count(), 1);
    assert.ok(await heading.evaluate(el => Boolean(el.closest('header'))), '当前分类应显示在标题栏');
    const [left, middle, right] = await Promise.all([back, heading, close].map(el => el.boundingBox()));
    for (const box of [left, right]) {
      assert.ok(box.width >= 48 && box.height >= 48, '触控区域至少 48 × 48');
      assert.ok(Math.abs(box.y + box.height / 2 - middle.y - middle.height / 2) < 2, '图标与标题垂直居中');
    }
    assert.ok(left.x + left.width <= middle.x && middle.x + middle.width <= right.x);
    assert.ok(Math.abs(left.x + left.width / 2 + right.x + right.width / 2 - 2 * middle.x - middle.width) < 2, '分类标题居中');
    assert.ok(await back.evaluate(el => el === document.activeElement));
    await page.keyboard.press('Enter');
    assert.ok(await category.evaluate(el => el === document.activeElement));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    assert.ok(await category.evaluate(el => el === document.activeElement));
    await page.setViewportSize({ width: 390, height: 400 });
    await button(dialog, '账户与安全').click();
    const headerY = (await back.boundingBox()).y;
    const scrolled = await dialog.locator('.settings-detail').evaluate(el => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    assert.ok(scrolled > 0);
    assert.equal((await back.boundingBox()).y, headerY, '滚动正文时仍可从顶栏返回');
    await close.click();
    assert.equal(await dialog.isVisible(), false);
  });
}
test('库选择和设置内选择支持键盘分层返回', async t => {
  const page = await open(t);
  const vault = page.getByRole('combobox', {name:'笔记库', exact:true});
  assert.equal(await vault.evaluate(el => el.tagName === 'SELECT'), false);
  await button(page, '打开个人设置').click();
  await button(page, '导出/导入').click();
  const scope = page.getByRole('combobox', {name:'导出范围'});
  await scope.click();
  await page.getByRole('listbox').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('listbox').waitFor({state:'hidden'});
  assert.ok(await page.getByRole('dialog', {name:'个人设置'}).isVisible());
});

for (const [width, dark] of [[1280, false], [390, true], [320, false]]) {
  test(`重命名笔记库时保留当前库，取消与失败可重试（${width}）`, async t => {
    const [current] = (await api('vaults')).vaults;
    const other = await api('vaults', 'POST', {name: '其他资料'});
    t.after(async () => {
      if ((await api(`vaults/${current.id}`)).name !== current.name)
        await api(`vaults/${current.id}`, 'PATCH', {name: current.name});
      await api(`vaults/${other.id}`, 'DELETE');
    });
    const page = await open(t, dark, width);
    let attempts = 0;
    const pending = Promise.withResolvers();
    await page.route(`**/api/v1/vaults/${current.id}`, async route => {
      if (route.request().method() !== 'PATCH') return route.continue();
      if (++attempts > 1) {
        await pending.promise;
        return route.continue();
      }
      return route.fulfill({status: 503, json: {error: {message: '暂时无法保存'}}});
    });
    await button(page, '打开个人设置').click();
    await button(page, '笔记库管理').click();
    const rename = button(page, `重命名 ${current.name}`);
    const modal = page.getByRole('dialog', {name: '重命名笔记库'});
    const input = modal.getByLabel('笔记库名称');
    const save = button(modal, '保存');
    await rename.waitFor();
    assert.equal(await page.locator('.vault-manager small').evaluate(el => el.getClientRects().length), 1, '当前库标记不拆行');
    await rename.click();
    assert.equal(await input.inputValue(), current.name);
    await input.fill('   ');
    assert.ok(await save.isDisabled());
    await input.press('Escape');
    await modal.waitFor({state:'hidden'});
    await rename.click();
    assert.equal(attempts, 0);
    const name = '项目与归档资料'.repeat(5) + width;
    await input.fill(` ${name} `);
    await input.press('Enter');
    await modal.getByRole('alert').filter({hasText:'暂时无法保存'}).waitFor();
    assert.equal(await input.inputValue(), ` ${name} `);
    await save.click();
    try {
      assert.ok(await save.isDisabled());
      await page.keyboard.press('Enter');
      await page.keyboard.press('Escape');
      assert.ok(await modal.isVisible(), '提交中不应退出设置或关闭命名窗口');
    } finally { pending.resolve(); }
    await modal.waitFor({state:'hidden'});
    assert.equal(attempts, 2);
    const changed = button(page, `重命名 ${name}`);
    await changed.waitFor();
    assert.ok(await changed.evaluate(el => el.closest('li').scrollWidth <= el.closest('li').clientWidth));
    if (width < 720) assert.ok((await changed.boundingBox()).height >= 48);
    await button(page, '重命名 其他资料').click();
    await input.fill('另一个库');
    await save.click();
    await button(page, '删除 另一个库').waitFor();
    await button(page, '关闭个人设置').click();
    await button(page, '示例.md').waitFor();
    const picker = page.getByRole('combobox', {name:'笔记库', exact:true});
    await picker.click();
    await page.getByRole('option', {name, selected:true}).waitFor();
    await page.getByRole('option', {name:'另一个库'}).waitFor();
    assert.equal((await api(`vaults/${current.id}`)).name, name);
    assert.equal((await api(`vaults/${other.id}`)).name, '另一个库');
  });
}

test('重新读取库列表时侧栏同步另一台设备改过的名称', async t => {
  const other = await api('vaults', 'POST', {name:'同步前'});
  t.after(() => api(`vaults/${other.id}`, 'DELETE'));
  const page = await open(t);
  await api(`vaults/${other.id}`, 'PATCH', {name:'同步后'});
  await button(page, '打开个人设置').click();
  await button(page, '笔记库管理').click();
  await button(page, '重命名 同步后').waitFor();
  await button(page, '关闭个人设置').click();
  await page.getByRole('combobox', {name:'笔记库', exact:true}).click();
  await page.getByRole('option', {name:'同步后'}).waitFor();
});

test('个人设置中建库、取消与确认永久删除', async t => {
  const page = await open(t);
  const settings = page.getByRole('dialog', {name:'个人设置'});
  async function manage() {
    await button(page,'打开个人设置').click();
    await button(settings,'笔记库管理').click();
  }
  await manage();
  await button(settings,'新建笔记库').click();
  const naming = page.getByRole('dialog',{name:'新建笔记库'});
  await naming.getByLabel('笔记库名称').fill('临时资料库');
  await button(naming,'创建').click();
  await naming.waitFor({state:'hidden'});
  await settings.waitFor({state:'hidden'});
  await manage();
  const remove = button(settings,'删除 临时资料库');
  await remove.click();
  const confirm = page.getByRole('dialog',{name:'永久删除'});
  await confirm.getByText(/临时资料库/).waitFor();
  await button(confirm,'取消').click();
  assert.ok((await api('vaults')).vaults.some(v=>v.name==='临时资料库'));
  await remove.click();
  await button(confirm,'永久删除').click();
  await button(page,'示例.md').waitFor();
  assert.ok(!(await api('vaults')).vaults.some(v=>v.name==='临时资料库'));
});

test('删除当前库时可以进入另一台设备刚创建的库', async t => {
  const credentials = {email: `${randomUUID()}@example.invalid`, password:'library-ui-review'};
  await api('auth/register','POST',credentials);
  const access = (await api('auth/login','POST',credentials)).access_token;
  async function create(route, body) {
    const result = await fetch(`${origin}/api/v1/${route}`, {method:'POST', headers:{
      Authorization:`Bearer ${access}`, 'Content-Type':'application/json', 'Idempotency-Key':randomUUID(),
    }, body:JSON.stringify(body)});
    assert.ok(result.ok, await result.clone().text());
    return result.json();
  }
  const first = await create('vaults',{name:'原库'});
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.addInitScript(value => sessionStorage.setItem('wenote-session',value),access);
  await page.goto(`${origin}/?vault=${first.id}`);
  await button(page,'打开个人设置').click();
  const second = await create('vaults',{name:'远端新增'});
  await create(`vaults/${second.id}/files`,{path:'另一台设备.md',content:Buffer.from('from another device').toString('base64')});
  await button(page,'笔记库管理').click();
  await button(page,'删除 原库').click();
  await button(page.getByRole('dialog',{name:'永久删除'}),'永久删除').click();
  await button(page,'另一台设备.md').waitFor({timeout:4000});
});

test('从正文重命名使用同一个文件表单，取消与提交都可用', async t => {
  const page=await open(t);
  await button(page,'示例.md').click();
  for (const confirm of [false,true]) {
    await button(page,'更多操作').click(); await button(page,'重命名').click();
    const dialog=page.getByRole('dialog',{name:'重命名'});
    assert.equal(await dialog.getByLabel('名称').inputValue(),'示例.md');
    await dialog.getByLabel('名称').fill('重命名.md');
    await button(dialog,confirm?'确定':'取消').click();
    await button(page,confirm?'重命名.md':'示例.md').waitFor();
  }
});


for (const sent of [true, false]) {
  test(`注册验证邮件${sent ? '发出后显示状态' : '失败后提示错误'}`, async t => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.route('**/api/v1/auth/registration', route => route.fulfill({json:{registration_mode:'open'}}));
    await page.route('**/api/v1/auth/register', route => route.fulfill({json:{verification_required:true, delivery_status:sent ? 'sent' : 'failed'}}));
    await page.goto(origin);
    await button(page, '创建账户').click();
    await page.getByLabel('邮箱').fill('ui@example.invalid');
    await page.getByLabel('密码').fill('registration-ui');
    await button(page, '注册并登录').click();
    await page.getByRole(sent ? 'status' : 'alert').filter({hasText:sent ? '请查收验证邮件' : '请联系管理员'}).waitFor();
    assert.equal(await page.getByRole(sent ? 'alert' : 'status').count(), 0);
  });
}
