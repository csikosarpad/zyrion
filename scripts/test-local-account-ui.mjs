import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

if (process.env.VITE_LOCAL_ACCOUNT !== '1' || !process.env.ZYRION_LOCAL_ACCOUNT_PORT) {
  throw new Error('This test requires the isolated local account server.');
}
const server = await createServer({
  configFile: 'vite.config.mjs', server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent',
});
let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Vite did not provide a TCP address.');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const first = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const second = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await first.newPage();
    await page.goto(baseUrl);
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.setState(state => ({ progress: { ...state.progress, credits: 500 } }));
      useGameStore.getState().retrySave();
    });
    const guestSave = await page.evaluate(() => localStorage.getItem('zyrion.progress.v1'));
    assert.ok(guestSave);
    await page.locator('.panel-tabs').getByRole('button', { name: 'BEÁLLÍTÁSOK' }).click();
    await page.getByRole('slider', { name: 'Zene' }).fill('0.4');
    await page.locator('.account-open').click();
    const dialog = page.locator('.account-dialog');
    await dialog.getByRole('button', { name: 'REGISZTRÁCIÓ' }).click();
    await dialog.locator('[name=username]').fill('UiPilot');
    await dialog.locator('[name=email]').fill('ui@example.test');
    await dialog.locator('[name=password]').fill('ui-test-password-123');
    await dialog.locator('button[type=submit]').click();
    await dialog.getByText('UiPilot', { exact: true }).waitFor();
    await dialog.getByRole('button', { name: 'BEÁLLÍTÁSOK MENTÉSE A FIÓKBA' }).click();
    await dialog.getByRole('status').waitFor();
    assert.match(await dialog.getByRole('status').innerText(), /mentettük/);
    assert.equal(await page.evaluate(() => localStorage.getItem('zyrion.progress.v1')), guestSave);
    await page.reload();
    await page.locator('.account-open').getByText('UiPilot').waitFor();

    const other = await second.newPage();
    await other.goto(baseUrl);
    await other.locator('.account-open').click();
    const otherDialog = other.locator('.account-dialog');
    await otherDialog.locator('[name=username]').fill('UiPilot');
    await otherDialog.locator('[name=password]').fill('ui-test-password-123');
    await otherDialog.locator('button[type=submit]').click();
    await otherDialog.getByText('UiPilot', { exact: true }).waitFor();
    await otherDialog.getByRole('button', { name: 'FIÓK BEÁLLÍTÁSAINAK BETÖLTÉSE' }).click();
    await otherDialog.getByRole('status').waitFor();
    await otherDialog.getByRole('button', { name: 'Bezárás' }).click();
    await other.locator('.panel-tabs').getByRole('button', { name: 'BEÁLLÍTÁSOK' }).click();
    assert.equal(Number(await other.getByRole('slider', { name: 'Zene' }).inputValue()), 0.4);
    await other.getByRole('slider', { name: 'Zene' }).fill('0.6');
    await other.locator('.account-open').click();
    await otherDialog.getByRole('button', { name: 'BEÁLLÍTÁSOK MENTÉSE A FIÓKBA' }).click();
    await otherDialog.getByRole('status').waitFor();

    await page.locator('.account-open').click();
    await dialog.getByRole('button', { name: 'BEÁLLÍTÁSOK MENTÉSE A FIÓKBA' }).click();
    assert.match(await dialog.getByRole('alert').innerText(), /másik munkamenetben/);
    assert.equal(await page.evaluate(() => localStorage.getItem('zyrion.progress.v1')), guestSave);
    await dialog.getByRole('button', { name: 'KIJELENTKEZÉS' }).click();
    await dialog.locator('[name=username]').waitFor();
    await page.reload();
    assert.equal(await page.locator('.account-open').innerText(), 'BEJELENTKEZÉS');
    assert.equal(await page.evaluate(() => localStorage.getItem('zyrion.progress.v1')), guestSave);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.getByRole('navigation', { name: 'Mobilmenü' }).getByRole('button', { name: 'HANGÁR' }).click();
    await page.locator('.account-open').click();
    assert.equal(await dialog.isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await dialog.isVisible(), false);
    console.log('PASS: local account UI, settings across browsers, conflict and guest save preservation');
  } finally {
    await first.close();
    await second.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
