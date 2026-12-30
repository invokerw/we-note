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

test('两个正文选择框只列出空白和当前模板目录中存在的文件', async t => {
  const vault = await newVault();
  const files = `vaults/${vault}/files`;
  for (const path of ['模板/子目录/会议.MD', '模板/说明.txt', '模板旧/其他.md', '别处/样例.md']) {
    await api(files, {path, content:Buffer.from('我的会议正文').toString('base64')});
  }
  const page = await device(t, vault, {defaults:{day:'day', month:'别处/样例.md'}});
  await settings(page);
  const defaults = combo(page,'默认正文模板');
  assert.deepEqual(await labels(defaults), ['空白','模板/子目录/会议.MD']);
  assert.deepEqual(await labels(defaults,true), ['空白']);
  await button(page,'月记').click();
  assert.deepEqual(await labels(defaults,true), ['空白']);
  await button(page,'日记').click();
  await button(page,'写入默认模板').click();
  await page.getByRole('status').filter({hasText:'写入 3 个'}).waitFor();
  assert.deepEqual(await labels(defaults,true), ['模板/每日记录.md']);
  const expected = ['空白',...['模板/子目录/会议.MD','模板/每日记录.md','模板/月度复盘.md','模板/年度回顾.md'].sort()];
  assert.deepEqual(await labels(defaults), expected);
  await save(page);
  await button(page,'关闭个人设置').click();
  const sample = (await (await api(files)).json()).files.find(file => file.path === '模板/每日记录.md');
  await api(`${files}/${sample.file_id}/content`, {base_version_id:sample.current_version_id, content:Buffer.from('我改过的每日记录').toString('base64')}, 'PUT');
  await button(page,'今日').click();
  const daily = page.getByRole('dialog',{name:'创建笔记'});
  await daily.getByText('正文预览',{exact:true}).click();
  assert.equal(await daily.locator('pre').innerText(),'我改过的每日记录');
  await daily.getByRole('button',{name:'取消'}).click();
  await button(page,'新建笔记').click(); await button(page,'从模板创建').click();
  assert.deepEqual(await labels(combo(page,'正文模板')), expected);
  await choose(combo(page,'正文模板'), '模板/子目录/会议.MD');
  const dialog = page.getByRole('dialog',{name:'创建笔记'});
  await dialog.getByText('正文预览',{exact:true}).click();
  assert.equal(await dialog.locator('pre').innerText(),'我的会议正文');
  await dialog.getByRole('button',{name:'取消'}).click();
  await settings(page,'模板目录'); await choose(combo(page,'模板目录'),'别处');
  await button(page,'日历与日记').click();
  assert.deepEqual(await labels(defaults), ['空白','别处/样例.md']);
  assert.deepEqual(await labels(defaults,true), ['空白']);
});

test('快捷入口仅显示所选周期，旧值回退为今日，手机离线修改后按库同步', async t => {
  const vault = await newVault();
  const desktop = await device(t,vault,{shortcut:'week'});
  await settings(desktop);
  const choice = combo(desktop,'快捷入口');
  assert.deepEqual(await labels(choice,true), ['今日']);
  assert.deepEqual(await labels(choice), ['今日','今月','今年']);
  await Promise.all([
    desktop.waitForResponse(r => r.url().endsWith('/journal-settings') && r.request().method() === 'PATCH' && r.ok()),
    choose(choice, '今月'),
  ]);
  await button(desktop,'关闭个人设置').click();
  const phone = await device(t,vault);
  await phone.setViewportSize({width:390,height:844});
  await button(phone,'文件树更多').click();
  await button(phone,'今月').waitFor();
  assert.deepEqual(await phone.locator('.journal-shortcuts button').allInnerTexts(), ['今月','']);
  await phone.keyboard.press('Escape');
  await settings(phone);
  await phone.context().setOffline(true);
  await choose(combo(phone,'快捷入口'),'今年');
  await button(phone,'关闭个人设置').click();
  await button(phone,'文件树更多').click();
  await button(phone,'今年').waitFor();
  await Promise.all([
    phone.waitForResponse(r => r.url().endsWith('/journal-settings') && r.request().method() === 'PATCH' && r.ok()),
    phone.context().setOffline(false),
  ]);
  await desktop.reload();
  await button(desktop,'今年').waitFor();
  assert.deepEqual(await desktop.locator('.journal-shortcuts button').allInnerTexts(), ['今年','']);
});

test('同一账号库的旧设置迁移到新设备；离线更改重连时只更新改过的字段', async t => {
  const vault = await newVault();
  for (const name of ['每日记录','月度复盘','年度回顾']) {
    await api(`vaults/${vault}/files`,{path:`笔记模板/${name}.md`,content:'YQ=='});
  }
  const desktop = await device(t,vault,{directory:'跨端日记', templateDirectory:'笔记模板', defaults:{month:'month'}});
  await settings(desktop);
  await choose(combo(desktop,'默认正文模板'), '笔记模板/每日记录.md');
  await save(desktop);
  const second = await device(t,vault);
  await settings(second);
  const folder = combo(second,'日记目录');
  await second.waitForFunction(() => document.querySelector('#journal-directory')?.value === '跨端日记');
  assert.deepEqual(await labels(combo(second,'默认正文模板'),true), ['笔记模板/每日记录.md']);
  await button(second,'月记').click();
  assert.deepEqual(await labels(combo(second,'默认正文模板'),true), ['笔记模板/月度复盘.md']);
  await second.context().setOffline(true);
  await folder.fill('手机离线日记');
  await save(second);
  await button(desktop,'年记').click();
  await choose(combo(desktop,'默认正文模板'), '笔记模板/年度回顾.md');
  await Promise.all([
    desktop.waitForResponse(r => r.url().endsWith('/journal-settings') && r.request().method() === 'PATCH' && r.request().postDataJSON().changes.yearTemplate === '笔记模板/年度回顾.md' && r.ok()),
    save(desktop),
  ]);
  await second.context().setOffline(false);
  await second.evaluate(() => window.dispatchEvent(new Event('online')));
  await button(second,'年记').click();
  await second.locator('.journal-template-actions .ant-select-content[title="笔记模板/年度回顾.md"]').waitFor();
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
  await choose(combo(page,'默认正文模板'),prefix+'每日记录.md');
  // The write action must remain accessible even when the loading icon has no exit transition.
  await page.addStyleTag({content: '.journal-template-actions button * { transition: none !important; }'});
  const writeTemplates = button(page,'写入默认模板');
  await writeTemplates.click();
  await page.getByRole('status').filter({hasText:'写入 2 个'}).waitFor();
  await page.locator('.journal-template-actions .ant-select-content[title="工作/模板/每日记录.md"]').waitFor();
  assert.equal(await writeTemplates.count(), 1, await page.locator('.journal-template-actions').ariaSnapshot());
  await writeTemplates.click();
  await page.getByRole('status').filter({hasText:'保留 3 个'}).waitFor();
  const paths = (await (await api(files)).json()).files;
  assert.deepEqual(paths.map(f => f.path).sort(), ['每日记录','月度复盘','年度回顾'].map(n => prefix+n+'.md').sort());
  assert.equal(paths.find(f=>f.file_id === existing.file_id).current_version_id,existing.version_id);
  for (const [name,token] of [['月度复盘','month'],['年度回顾','year']]) {
    const item = paths.find(f=>f.path===prefix+name+'.md');
    assert.ok((await (await api(`${files}/${item.file_id}/content`)).text()).includes(`{{ journalIndex("${token}") }}`));
  }
  await choose(combo(page,'默认正文模板'), prefix+'年度回顾.md'); await save(page);
  await button(page,'模板目录').click(); await choose(combo(page,'模板目录'),'笔记库根目录');
  await button(page,'日历与日记').click(); await button(page,'写入默认模板').click();
  await page.getByRole('status').filter({hasText:'写入 3 个'}).waitFor();
  assert.equal((await (await api(files)).json()).files.length,6);
});

test('右键新建可以在点击的目录或文件所在目录从模板创建', async t => {
  const vault = await newVault();
  await api(`vaults/${vault}/files`,{path:'工作/素材.md',content:'YQ=='});
  await api(`vaults/${vault}/files`,{path:'模板/年度回顾.md',content:Buffer.from('我的年度样例').toString('base64')});
  const page = await device(t,vault);
  const menu = name => page.getByRole('menuitem',{name,exact:true});
  for (const target of ['工作/', '工作/素材.md']) {
    if (target.endsWith('.md')) await page.locator('.file-tree [data-library-path="工作/"] .folder-name').click();
    await page.locator(`[data-library-path="${target}"]`).first().click({button:'right'});
    await menu('新建').hover(); await menu('从模板创建').click();
    const dialog = page.getByRole('dialog',{name:'创建笔记'});
    assert.equal(await dialog.getByLabel('文档路径').inputValue(),'工作/未命名.md');
    if (target.endsWith('/')) await dialog.getByRole('button',{name:'取消'}).click();
    else {
      await choose(combo(page,'正文模板'),'模板/年度回顾.md');
      await dialog.getByRole('button',{name:'创建笔记',exact:true}).click();
      await page.locator('.document-head h1').filter({hasText:'未命名.md'}).waitFor();
    }
  }
});

// Run the built UI and its actual Tauri commands in a disposable native desktop window.
// The extra script lives only in a temporary copy of the desktop assets on the CI runner.
async function checkNativeJournal({origin, email, password, owner, root, token, platform}) {
  const invoke = (command, args) => window.__TAURI__.core.invoke(command, args);
  async function until(check, description) {
    for (let i = 0; i < 160; i++) {
      const result = check();
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    throw Error(description);
  }
  const press = async (name, selector = 'button') => {
    const el = await until(() => Array.from(document.querySelectorAll(selector)).find(el =>
      !el.disabled && el.getClientRects().length && (el.getAttribute('aria-label') === name || el.textContent.trim() === name)), name);
    el.click();
  };
  async function checkOptions(id, expected) {
    const input = document.getElementById(id);
    input.dispatchEvent(new MouseEvent('mousedown', {bubbles:true, button:0}));
    input.click();
    const items = await until(() => {
      const list = document.getElementById(input.getAttribute('aria-controls'));
      return input.getAttribute('aria-expanded') === 'true' && list?.querySelector('[role=option]') && Array.from(list.querySelectorAll('[role=option]'));
    }, '展开 ' + id);
    const names = items.map(el => el.textContent.trim());
    if (JSON.stringify(names) !== JSON.stringify(expected)) throw Error(id + ' 选项 ' + names.join('、'));
    items[0].click();
    await until(() => input.getAttribute('aria-expanded') !== 'true', '收起 ' + id);
  }
  const files = ['空白', ...['示例/每日记录.md','示例/月度复盘.md','示例/年度回顾.md'].sort()];
  let report;
  try {
    await until(() => document.querySelector('#origin')?.value === origin && document.querySelector('#login')?.inert === false, '登录页');
    if (await invoke('account_storage_available')) await invoke('account_location', {owner, path:root, separate:false});
    document.querySelector('#email').value = email;
    document.querySelector('#password').value = password;
    document.querySelector('#login').requestSubmit();
    if (platform === 'linux') {
      await until(() => !document.querySelector('#settings').hidden, '本地同步设置');
      document.querySelector('#root').value = root;
      document.querySelector('#settings').requestSubmit();
      await until(() => localStorage.getItem('last-notebook'), '首次同步');
      await press('打开本地编辑器');
    }
    await press('打开个人设置'); await press('模板目录');
    await until(() => document.querySelector('#journal-template-directory')?.closest('.ant-select')?.textContent.includes('示例'), '模板目录');
    await press('日历与日记');
    await until(() => document.querySelector('#journal-directory')?.value === '跨端', '读取跨端设置');
    await until(() => document.querySelector('.journal-shortcuts')?.textContent.trim() === '今月', '日记单入口');
    await checkOptions('journal-shortcut',['今日','今月','今年']);
    await checkOptions('journal-body-template',['空白']);
    await press('写入默认模板');
    const status = text => until(() => [...document.querySelectorAll('[role=status]')].some(el => el.textContent.includes(text)), text);
    await status('写入 3 个，保留 0 个'); await press('写入默认模板'); await status('写入 0 个，保留 3 个');
    await checkOptions('journal-body-template',files);
    await press('显示日记快捷栏'); await press('关闭个人设置');
    const folder = await until(() => document.querySelector('.folder-row[data-library-path="工作/"] .folder-name'), '文件夹');
    const rect = folder.getBoundingClientRect();
    folder.dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true, button:2, clientX:rect.left+8, clientY:rect.top+8}));
    await press('新建', '[role=menuitem]'); await press('从模板创建', '[role=menuitem]');
    await until(() => Array.from(document.querySelectorAll('dialog input')).some(el => el.value === '工作/未命名.md'), '目标文件夹');
    await checkOptions('create-body-template',files);
    report = '原生验收通过';
  } catch(error) { report = '原生验收失败 ' + String(error).slice(0,90); }
  // Use the disposable account's API to report even if WebView network policy blocks localhost fetch.
  await invoke('account_vaults', {origin, token, create:report});
}

const testNativeDesktop = process.env.WENOTE_TEST_NATIVE_DESKTOP === '1' ||
  (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_WORKFLOW === 'Desktop and web acceptance');
test('系统 WebView 中的日记同步、模板文件选项和右键目标目录', {skip:!testNativeDesktop}, async t => {
  const {cp,mkdir,mkdtemp,readFile,rm,writeFile} = await import('node:fs/promises');
  const {join,relative,resolve,sep} = await import('node:path');
  const {execFileSync,spawn} = await import('node:child_process');
  const {createHash} = await import('node:crypto');
  const {setTimeout:delay} = await import('node:timers/promises');
  await mkdir(resolve('dist'),{recursive:true});
  const temp = await mkdtemp(join(resolve('dist'),'native-journal-'));
  t.after(() => rm(temp,{force:true,recursive:true,maxRetries:5,retryDelay:200}));
  const root=join(temp,'notes'),dist=join(temp,'frontend'); await mkdir(root);
  const creds={email:`native-${randomUUID()}@example.invalid`,password:randomUUID()};
  await api('auth/register',creds);
  const user=await (await api('auth/login',creds)).json();
  async function fixture(path, method='GET', body) {
    const response=await fetch(origin+'/api/v1/'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.access_token},body:JSON.stringify(body)});
    assert.ok(response.ok,`${method} ${path}: ${response.status}`); return response.json();
  }
  const book=await fixture('vaults','POST',{name:'原生客户端'});
  const base=`vaults/${book.id}`;
  await fixture(base+'/journal-settings','PATCH',{changes:{templateDirectory:'示例',directory:'跨端',visible:true,shortcut:'month'}});
  await fixture(base+'/files','POST',{path:'工作/目录测试.md',content:'YQ=='});
  await cp(resolve('apps/client/dist'),dist,{recursive:true});
  const owner=createHash('sha256').update(origin+'\0'+user.user.id).digest('hex');
  const args={origin,...creds,owner,root,token:user.access_token,platform:process.platform};
  await writeFile(join(dist,'journal-test.js'),`localStorage.setItem('origin',${JSON.stringify(origin)});\nwindow.addEventListener('load',()=>(${checkNativeJournal.toString()})(${JSON.stringify(args)}));`);
  const index=join(dist,'index.html');
  await writeFile(index,(await readFile(index,'utf8')).replace('<head>','<head><script src="./journal-test.js"></script>'));
  const identifier = 'com.wenote.journal.qa'+randomUUID().replaceAll('-','');
  const env={...process.env,TAURI_CONFIG:JSON.stringify({identifier,plugins:{'wenote-local-test':false},build:{frontendDist:relative(resolve('apps/client/src-tauri'),dist).split(sep).join('/')}})};
  execFileSync('cargo',['build','--locked','-p','wenote-desktop','--bin','wenote-desktop'],{env,stdio:'inherit'});
  let binary=resolve(process.env.CARGO_TARGET_DIR || 'target','debug',process.platform==='win32'?'wenote-desktop.exe':'wenote-desktop');
  if (process.platform === 'darwin') {
    // WKWebView uses the main bundle identity. A bare Cargo binary can reopen another test's session.
    const bundle = join(temp, 'JournalTest.app', 'Contents');
    const executable = join(bundle,'MacOS',identifier);
    await mkdir(join(bundle,'MacOS'), {recursive:true});
    await cp(binary,executable);
    await writeFile(join(bundle,'Info.plist'), `<plist version="1.0"><dict>
      <key>CFBundleIdentifier</key><string>${identifier}</string>
      <key>CFBundleExecutable</key><string>${identifier}</string>
      <key>CFBundlePackageType</key><string>APPL</string>
    </dict></plist>`);
    binary = executable;
  }
  const linux=process.platform==='linux';
  const app=spawn(linux?'xvfb-run':binary,linux?['-a',binary]:[],{env:{...env,WEBVIEW2_USER_DATA_FOLDER:join(temp,'webview')},stdio:'inherit',detached:linux});
  let launchError;app.on('error',error=>{ launchError=error; });
  try {
    for (let i=0;i<150;i++) {
      if(launchError) throw launchError;
      assert.equal(app.exitCode,null,'原生程序提前退出');
      const {vaults}=await fixture('vaults');
      const result=vaults.find(v=>v.name.startsWith('原生验收'));
      if(result) {
        assert.equal(result.name,'原生验收通过');
        const synced = await fixture(base+'/journal-settings');
        assert.equal(synced.visible,false);
        assert.equal(synced.shortcut,'day');
        return;
      }
      await delay(600);
    }
    assert.fail('未收到原生客户端的验收结果');
  } finally {
    if(app.pid && app.exitCode===null) {
      if(linux) process.kill(-app.pid,'SIGTERM'); else app.kill();
    }
  }
});
