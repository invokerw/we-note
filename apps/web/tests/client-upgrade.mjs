// Run against a task server with WENOTE_MIN_CLIENT_VERSION and WENOTE_UPGRADE_URL set.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.WENOTE_TEST_ORIGIN;
assert.ok(origin, 'Set WENOTE_TEST_ORIGIN to the acceptance server');
const browser = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  const registration = '**/api/v1/auth/registration';
  const first = page.waitForResponse(registration);
  await page.goto(origin);
  const supported = await first;
  assert.equal(supported.status(), 200);
  assert.match(await supported.request().headerValue('x-wenote-client-version'), /^\d+\.\d+\.\d+$/);
  await page.route(registration, route => route.continue({ headers: { ...route.request().headers(), 'x-wenote-client-version': '0.0.0' } }));
  const rejected = page.waitForResponse(registration);
  await page.reload();
  const response = await rejected;
  assert.equal(response.status(), 426);
  const { error } = await response.json();
  const dialog = page.getByRole('dialog', { name: '需要升级 WeNote' });
  await dialog.waitFor({ timeout: 4000 });
  assert.ok((await dialog.innerText()).includes(error.min_client_version));
  assert.equal(await dialog.getByRole('link', {name: '下载新版客户端'}).getAttribute('href'), error.upgrade_url);
  await page.unroute(registration);
  await dialog.getByRole('button', {name: '刷新网页版'}).click();
  await dialog.waitFor({state: 'hidden'});
  await page.evaluate(() => {
    sessionStorage.setItem('wenote-session', 'existing-session');
    sessionStorage.setItem('wenote-renewal', JSON.stringify({refresh_token: 'renewal', expires_at: new Date(0).toISOString()}));
  });
  await page.route('**/api/v1/auth/refresh', route => route.continue({ headers: { ...route.request().headers(), 'x-wenote-client-version': '0.0.0' } }));
  const refresh = page.waitForResponse('**/api/v1/auth/refresh');
  await page.reload();
  assert.equal((await refresh).status(), 426);
  await dialog.waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('wenote-session')), 'existing-session');
  console.log('Login, upgrade prompt, download, reload and existing-session refresh passed');
} finally {
  await browser.close();
}
