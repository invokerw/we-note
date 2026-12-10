import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright-core';
import {choose, labels} from './choices.mjs';

const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error('Set WENOTE_TEST_ORIGIN to a disposable instance');
let token = '';
async function post(path, body) {
  const response = await fetch(`${origin}/api/v1/${path}`, {
    method: 'POST', headers: {'Content-Type':'application/json', Authorization:`Bearer ${token}`},
    body: JSON.stringify(body),
  });
  assert.ok(response.ok, await response.clone().text());
  return response.json();
}
const credentials = {email:`${randomUUID()}@example.invalid`, password:'vault-switch-test'};
await post('auth/register', credentials);
token = (await post('auth/login', credentials)).access_token;
const first = await post('vaults', {name:'工作'});
const second = await post('vaults', {name:'旅行'});
for (const [book, path] of [[first, '草稿.txt'], [second, '行程.txt']]) {
  await post(`vaults/${book.id}/files`, {path, content:Buffer.from(path).toString('base64')});
}
const browser = await chromium.launch({channel:process.env.CHROME_PATH ? undefined : 'chrome', executablePath:process.env.CHROME_PATH});
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({viewport:phone ? {width:390,height:844} : {width:1360,height:900}, colorScheme:phone ? 'dark' : 'light'});
    page.setDefaultTimeout(4000);
    await page.clock.install();
    await page.goto(origin);
    await page.evaluate(t => sessionStorage.setItem('wenote-session', t), token);
    await page.goto(`${origin}/?vault=${first.id}`);
    const combo = page.getByRole('combobox', {name:'笔记库',exact:true});
    async function pick(name) {
      if (phone && !await combo.isVisible()) await page.getByRole('button', {name:'打开笔记库目录'}).click();
      await choose(combo, name);
    }
    const target = `**/api/v1/vaults/${second.id}`;
    const status = page.getByRole('status').filter({hasText:'正在打开「旅行」'});
    let targetReads = 0;
    const response = Promise.withResolvers();
    await page.route(target + '/files', async route => {
      targetReads++;
      await response.promise;
      await route.fulfill({status:503, json:{message:'目录暂时不可用'}});
    });
    // A slow exit animation can outlast the loading indicator's 300 ms delay.
    const slowExit = await page.addStyleTag({content: '.ant-select-dropdown[class*="-leave-active"] { animation-duration: 650ms !important; }'});
    await pick('旅行');
    await status.waitFor();
    assert.equal(await combo.getAttribute('aria-expanded'), 'false');
    const box = await status.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(Math.abs(box.x + box.width / 2 - viewport.width / 2) < 30);
    assert.ok(Math.abs(box.y + box.height / 2 - viewport.height / 2) < 30);
    assert.equal(await page.getByRole('button', {name:'新建笔记库', includeHidden:true}).evaluate(button => {
      button.focus();
      return document.activeElement === button;
    }), false, 'previous workspace actions cannot receive focus');
    await page.getByRole('option', {name:'旅行'}).waitFor({state:'hidden'});
    await slowExit.evaluate(style => style.remove());
    response.resolve();
    await page.getByRole('alert').filter({hasText:'目录暂时不可用'}).waitFor();
    await page.getByRole('button', {name:'返回原库'}).click();
    assert.equal(targetReads, 1);
    if (phone && !await combo.isVisible()) await page.getByRole('button', {name:'打开笔记库目录'}).click();
    assert.deepEqual(await labels(combo, true), ['工作']);
    await pick('旅行');
    await page.getByRole('alert').filter({hasText:'目录暂时不可用'}).waitFor();
    await page.unroute(target + '/files');
    const policy = Promise.withResolvers(), body = Promise.withResolvers();
    await page.route(target + '/reading-password', async route => { await policy.promise; await route.continue(); });
    await page.route(target + '/files/*/content', async route => { await body.promise; await route.continue(); });
    // Retrying after spending time reading the error gets its own delay.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
    await page.getByRole('button', {name:'重试',exact:true}).evaluate(button => button.click());
    await page.clock.runFor(299);
    assert.equal(await status.isVisible(), false, 'a retry should not flash a loading indicator');
    await page.clock.runFor(1);
    await status.waitFor();
    await page.clock.resume();
    assert.equal(await page.getByRole('button', {name:'行程.txt', exact:true}).isVisible(), false);
    policy.resolve();
    await status.waitFor({state:'hidden'});
    if (!phone) await page.getByRole('region', {name:'笔记列表'}).getByRole('button', {name:'行程.txt', exact:true}).waitFor();
    body.resolve();
    if (phone && !await combo.isVisible() && !await page.getByRole('button', {name:'打开笔记库目录'}).isVisible()) {
      await page.getByRole('button', {name:'返回笔记列表'}).click();
    }
    await pick('工作');
    await page.close();
  }
  console.log('目录和权限独立延迟、重试与回退、正文延迟及宽窄屏布局通过');
} finally { await browser.close(); }
