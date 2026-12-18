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
    const errors = [];
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const waitForAccount = async (target, predicate) => {
      await target.locator('.app').waitFor();
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        const ready = await target.evaluate(async predicate => {
          const { useGameStore } = await import('/src/store.ts');
          return Boolean(new Function('state', `return ${predicate}`)(useGameStore.getState()));
        }, predicate);
        if (ready) return;
        await target.waitForTimeout(100);
      }
      throw new Error(`Account state did not become ready: ${predicate}`);
    };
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
    await page.getByRole('slider', { name: 'Effektek' }).fill('0.25');
    await page.locator('.account-open').click();
    const dialog = page.locator('.account-dialog');
    await dialog.getByRole('button', { name: 'REGISZTRÁCIÓ' }).click();
    await dialog.locator('[name=username]').fill('UiPilot');
    await dialog.locator('[name=email]').fill('ui@example.test');
    await dialog.locator('[name=password]').fill('ui-test-password-123');
    await dialog.locator('button[type=submit]').click();
    await dialog.getByText('UiPilot', { exact: true }).waitFor();
    await waitForAccount(page, 'state.accountName === "UiPilot" && !state.accountBusy && state.language === "hu-HU" && state.audioSettings.musicVolume === 0.4');
    await dialog.getByRole('button', { name: 'BEÁLLÍTÁSOK MENTÉSE A FIÓKBA' }).click();
    await dialog.getByRole('status').waitFor();
    assert.match(await dialog.getByRole('status').innerText(), /mentettük/);
    assert.equal(await page.evaluate(() => localStorage.getItem('zyrion.progress.v1')), guestSave);
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.getState().setLanguage('de-DE');
      useGameStore.getState().setAudioSettings({ enabled: false, musicVolume: 0.9, effectsVolume: 0.9 });
    });
    await page.reload();
    await page.locator('.account-open').getByText('UiPilot').waitFor();
    await waitForAccount(page, 'state.language === "hu-HU" && state.audioSettings.musicVolume === 0.4 && state.audioSettings.effectsVolume === 0.25 && state.audioSettings.enabled');

    const other = await second.newPage();
    await other.goto(baseUrl);
    await other.locator('.app').waitFor();
    await other.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.getState().setLanguage('de-DE');
      useGameStore.getState().setAudioSettings({ enabled: false, musicVolume: 0.05, effectsVolume: 0.1 });
    });
    await other.locator('.account-open').click();
    const otherDialog = other.locator('.account-dialog');
    await otherDialog.locator('[name=username]').fill('UiPilot');
    await otherDialog.locator('[name=password]').fill('ui-test-password-123');
    await otherDialog.locator('button[type=submit]').click();
    await otherDialog.getByText('UiPilot', { exact: true }).waitFor();
    await waitForAccount(other, 'state.accountName === "UiPilot" && !state.accountBusy && state.language === "hu-HU" && state.audioSettings.musicVolume === 0.4 && state.audioSettings.effectsVolume === 0.25 && state.audioSettings.enabled');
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
    assert.equal(await dialog.getByRole('button', { name: 'JÁTÉK A FIÓKKAL' }).isDisabled(), true);
    await waitForAccount(page, 'state.accountName === "UiPilot" && !state.accountBusy');
    assert.equal(await page.evaluate(async () => (await import('/src/store.ts')).useGameStore.getState().progress.credits), 0);
    await dialog.getByRole('button', { name: 'Bezárás' }).click();
    const installGameProbe = async target => target.evaluate(async () => {
      const { Game } = await import('/src/game/Game.ts');
      const init = Game.prototype.init;
      Game.prototype.init = async function () {
        await init.call(this);
        window.accountTestGame = this;
      };
    });
    const finishGame = async (target, won) => {
      await target.waitForFunction(() => window.accountTestGame?.enemySpawner);
      await target.evaluate(async won => {
        const game = window.accountTestGame;
        game.setPaused(true);
        const wave = game.level.waves[0];
        const id = won ? 'boss' : `enemy:${wave.id}:0`;
        game.spawn(won ? 'boss' : wave.kind, 360, 250, id);
        const enemy = game.enemies.find(enemy => game.rewardIds.get(enemy) === id);
        if (!enemy) throw new Error('Test enemy did not spawn.');
        game.removeEnemy(enemy, true);
        game.end(won);
      }, won);
    };
    await installGameProbe(page);
    let disconnected = false;
    let loseAcknowledgement = true;
    await page.route('**/api/local-account.php', async route => {
      if (disconnected) { await route.abort(); return; }
      if (loseAcknowledgement && route.request().postDataJSON().action === 'run_submit') {
        await route.fetch();
        loseAcknowledgement = false;
        disconnected = true;
        await route.abort();
        return;
      }
      await route.continue();
    });
    await page.locator('.standby-panel .primary').click();
    await finishGame(page, false);
    await waitForAccount(page, 'state.pendingRuns.length === 1 && !state.accountBusy && state.accountError');
    const pendingId = await page.evaluate(async () => (await import('/src/store.ts')).useGameStore.getState().pendingRuns[0].id);
    assert.equal(await page.evaluate(() => localStorage.getItem('zyrion.progress.v1')), guestSave);
    await page.reload();
    await waitForAccount(page, 'state.accountName === "UiPilot" && state.pendingRuns.length === 1 && !state.accountBusy');
    const reloaded = await page.evaluate(async () => {
      const state = (await import('/src/store.ts')).useGameStore.getState();
      return { name: state.accountName, pending: state.pendingRuns, error: state.accountError,
        cache: localStorage.getItem('zyrion.account.v1.uipilot') };
    });
    assert.equal(reloaded.pending[0]?.id, pendingId, JSON.stringify({ reloaded, errors }));
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      const { RunRewards, waveRewardId } = await import('/src/game/progression/RunRewards.ts');
      const { levels, getCampaignContentHash } = await import('/src/game/levels.ts');
      const run = { difficulty: 'easy', contentHash: getCampaignContentHash(), levelIds: levels.map(level => level.id) };
      const { CORE_CONFIG } = await import('/src/game/config/config.ts');
      const { RunDefeats } = await import('/src/game/progression/RunDefeats.ts');
      const rewards = new RunRewards(1, useGameStore.getState().progress, run);
      const id = waveRewardId(levels[0].waves[0], 0);
      rewards.award(id, CORE_CONFIG.enemies.profiles[levels[0].waves[0].kind].reward);
      const defeats = new RunDefeats(levels[0]);
      defeats.record(id);
      useGameStore.getState().finish({ won: false, level: 1, score: 100, defeats: defeats.stats() },
        rewards.earnings(), run, rewards.evidence());
    });
    await waitForAccount(page, 'state.pendingRuns.length === 2 && !state.accountBusy');
    await page.locator('.panel-tabs').getByRole('button', { name: 'HANGÁR', exact: true }).click();
    assert.equal(await page.locator('.upgrade button').first().isDisabled(), true);

    await otherDialog.getByRole('button', { name: 'Bezárás' }).click();
    await other.locator('.account-progress button').click();
    await waitForAccount(other, 'state.accountName === "UiPilot" && !state.accountBusy && state.history.length === 1');
    await installGameProbe(other);
    await other.locator('.standby-panel .primary').click();
    await finishGame(other, true);
    await waitForAccount(other, 'state.pendingRuns.length === 0 && !state.accountBusy && state.progress.credits === 160');
    await other.locator('.result-overlay .primary').click();
    await other.locator('.panel-tabs').getByRole('button', { name: 'HANGÁR', exact: true }).click();
    const armor = other.locator('.upgrade').filter({ hasText: 'Páncélzat' }).getByRole('button');
    await armor.click();
    await waitForAccount(other, 'state.progress.armor === 1 && !state.accountBusy && state.progress.credits === 10');
    disconnected = false;
    await page.locator('.account-progress button').click();
    await waitForAccount(page, 'state.pendingRuns.length === 0 && !state.accountBusy && state.accountError === null');
    const synced = await page.evaluate(async () => {
      const state = (await import('/src/store.ts')).useGameStore.getState();
      return { credits: state.progress.credits, armor: state.progress.armor, history: state.history, adjustment: state.accountAdjustment };
    });
    assert.equal(synced.credits, 10);
    assert.equal(synced.armor, 1);
    assert.equal(synced.history.length, 3);
    assert.equal(synced.history.filter(run => run.official).length, 1);
    assert.equal(synced.adjustment.credits, 0);
    assert.equal(synced.adjustment.estimatedCredits, 3);
    assert.equal(await page.evaluate(() => localStorage.getItem('zyrion.progress.v1')), guestSave);
    await page.reload();
    await waitForAccount(page, 'state.accountName === "UiPilot" && !state.accountBusy && state.history.length === 3');
    await page.locator('.account-open').click();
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
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.getState().setLanguage('de-DE');
      useGameStore.getState().setAudioSettings({ enabled: false, musicVolume: 0.2, effectsVolume: 0.3 });
    });
    await page.locator('.account-open').click();
    await dialog.locator('.account-switch').click();
    await dialog.locator('[name=username]').fill('NoSettingsPilot');
    await dialog.locator('[name=email]').fill('no-settings@example.test');
    await dialog.locator('[name=password]').fill('no-settings-password-123');
    await dialog.locator('button[type=submit]').click();
    await waitForAccount(page, 'state.accountName === "NoSettingsPilot" && !state.accountBusy && state.language === "de-DE" && state.audioSettings.musicVolume === 0.2 && !state.audioSettings.enabled');
    await dialog.getByRole('button', { name: 'ABMELDEN', exact: true }).click();
    await dialog.locator('[name=username]').waitFor();
    await page.evaluate(async () => (await import('/src/store.ts')).useGameStore.getState().setLanguage('en-US'));
    await dialog.locator('.account-switch').click();
    await dialog.locator('[name=username]').fill('NoSettingsPilot');
    await dialog.locator('[name=password]').fill('no-settings-password-123');
    await dialog.locator('button[type=submit]').click();
    await waitForAccount(page, 'state.accountName === "NoSettingsPilot" && !state.accountBusy && state.language === "en-US" && state.audioSettings.musicVolume === 0.2 && state.audioSettings.effectsVolume === 0.3 && !state.audioSettings.enabled');
    assert.equal(await page.evaluate(() => localStorage.getItem('zyrion.progress.v1')), guestSave);
    console.log('PASS: automatic account login, saved language/audio restoration, missing-settings fallback, gameplay, offline retry and guest preservation');
  } finally {
    await first.close();
    await second.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
