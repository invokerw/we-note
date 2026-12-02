// Run against a server with a minimum version that accepts the deployed web build.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.WENOTE_TEST_ORIGIN;
assert.ok(origin, 'Set WENOTE_TEST_ORIGIN to the acceptance server');
const browser = await chromium.launch({channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH});
try {
  const page = await browser.newPage();
  const registration = '**/api/v1/auth/registration';
  let configRequests = 0;
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/v1/config') configRequests++;
  });
  await page.goto(origin);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForLoadState('networkidle');
  assert.equal(configRequests, 0, 'Web login must not probe the upgrade policy');
  const upgrade = page.getByRole('dialog', {name: /发现新版 WeNote|需要升级 WeNote/});
  assert.equal(await upgrade.count(), 0);

  await page.route(registration, route => route.continue({headers: {...route.request().headers(), 'x-wenote-client-version': '0.0.0'}}));
  const rejected = page.waitForResponse(registration);
  await page.reload();
  assert.equal((await rejected).status(), 426);
  await page.getByRole('alert').filter({hasText: '请刷新页面'}).waitFor();
  assert.equal(await upgrade.count(), 0);
  await page.unroute(registration);
  const recovered = page.waitForResponse(registration);
  await page.reload();
  assert.equal((await recovered).status(), 200);
  await page.getByRole('button', {name: '登录', exact: true}).waitFor();
  await page.evaluate(() => {
    sessionStorage.setItem('wenote-session', 'existing-session');
    sessionStorage.setItem('wenote-renewal', JSON.stringify({refresh_token: 'renewal', expires_at: new Date(0).toISOString()}));
  });
  const refresh = '**/api/v1/auth/refresh';
  await page.route(refresh, route => route.continue({headers: {...route.request().headers(), 'x-wenote-client-version': '0.0.0'}}));
  const renewal = page.waitForResponse(refresh);
  await page.reload();
  assert.equal((await renewal).status(), 426);
  await page.waitForLoadState('networkidle');
  assert.equal(await upgrade.count(), 0);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('wenote-session')), 'existing-session');
  console.log('Web login skips upgrade checks, handles stale pages inline, and recovers on refresh');
} finally { await browser.close(); }
