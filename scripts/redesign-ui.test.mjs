import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';

let server;
let browser;
let baseUrl;

before(async () => {
  server = await createServer({
    configFile: 'vite.config.mjs',
    server: { host: '127.0.0.1', port: 0 },
    logLevel: 'silent',
  });
  await server.listen();
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Vite did not provide a TCP address.');
  baseUrl = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

test('level editor map selects editable waves and gates on desktop and mobile', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(`${baseUrl}/?editor=levels`);
    const inspector = page.locator('.level-editor-inspector');
    await inspector.waitFor();
    const wave = page.locator('.level-editor-preview-wave').nth(2);
    await wave.click();
    assert.equal(await wave.getAttribute('aria-pressed'), 'true');
    assert.match(await inspector.locator('.level-editor-row code').first().innerText(), /legacy-wave-2/);
    const gate = page.locator('.level-editor-preview-gate').nth(1);
    await gate.click();
    assert.equal(await gate.getAttribute('aria-pressed'), 'true');
    assert.match(await inspector.locator('.level-editor-row code').nth(1).innerText(), /legacy-gate-1/);
    await inspector.locator('summary').nth(1).click();
    assert.equal(await inspector.locator('details').nth(1).getAttribute('open'), null);
    await gate.click();
    assert.notEqual(await inspector.locator('details').nth(1).getAttribute('open'), null);
    const waveSelect = inspector.locator('.level-editor-event-select select').first();
    await waveSelect.selectOption('4');
    assert.match(await inspector.locator('.level-editor-row code').first().innerText(), /legacy-wave-4/);
    await inspector.locator('.level-editor-row').first().getByRole('spinbutton').nth(1).fill('5');
    assert.match(await page.locator('.level-editor-preview-wave').nth(4).innerText(), /5× scout/);
    await inspector.getByRole('button', { name: 'HULLÁM HOZZÁADÁSA' }).click();
    assert.match(await inspector.locator('.level-editor-row code').first().innerText(), /^w-/);
    await inspector.locator('.level-editor-row').first().getByRole('button').click();
    assert.equal(await page.locator('.level-editor-preview-wave').count(), 19);
    await page.locator('.level-editor-languages button').filter({ hasText: 'EN' }).click();
    assert.equal(await page.locator('.level-editor-preview-gate').nth(1).getAttribute('aria-pressed'), 'false');
    await page.setViewportSize({ width: 375, height: 812 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    await waveSelect.selectOption('1');
    assert.match(await inspector.locator('.level-editor-row code').first().innerText(), /legacy-wave-1/);
  } finally {
    await context.close();
  }
});

test('short screens keep a started game visible and mobile menus pause it', { timeout: 90000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 } });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    const mission = page.locator('.mission:not(:disabled)').first();
    await mission.scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(() => window.scrollY > 0));
    await mission.click();
    const canvas = page.locator('.game-host canvas');
    await canvas.waitFor({ state: 'visible', timeout: 45000 });
    await page.waitForFunction(() => window.scrollY === 0);

    for (const [width, height] of [[844, 390], [1024, 600], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const canvas = document.querySelector('.game-host canvas');
        if (!canvas) return false;
        const rect = canvas.getBoundingClientRect();
        const host = canvas.parentElement;
        const expectedHeight = Math.min(host.clientHeight, host.clientWidth * 1280 / 720);
        return rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight + 0.1
          && Math.abs(rect.height - expectedHeight) < 0.1
          && Math.abs(rect.width / rect.height - 720 / 1280) < 0.001;
      });
      if (width === 320) {
        const box = await canvas.boundingBox();
        assert.ok(box.width >= 235, `320px viewport canvas width: ${box.width}`);
      }
    }

    await canvas.evaluate(element => {
      element.addEventListener('pointerdown', () => { element.dataset.testPointerDown = 'true'; }, { once: true });
      element.addEventListener('pointermove', event => {
        if (event.buttons === 1) element.dataset.testPointerMove = 'true';
      });
    });
    const canvasBox = await canvas.boundingBox();
    assert.ok(canvasBox);
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.3, canvasBox.y + canvasBox.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.7, canvasBox.y + canvasBox.height * 0.6);
    await page.mouse.up();
    assert.equal(await canvas.getAttribute('data-test-pointer-down'), 'true');
    assert.equal(await canvas.getAttribute('data-test-pointer-move'), 'true');
    await page.keyboard.press('p');
    await page.getByRole('button', { name: 'FOLYTATÁS' }).waitFor();
    await page.keyboard.press('p');
    await page.getByRole('button', { name: 'szünet' }).waitFor();

    const menu = page.getByRole('navigation', { name: 'Mobilmenü' });
    const hangar = menu.getByRole('button', { name: 'HANGÁR' });
    const hangarBox = await hangar.boundingBox();
    assert.ok(hangarBox && hangarBox.width >= 44 && hangarBox.height >= 44);
    await hangar.click();
    assert.equal(await page.locator('.sidebar').getAttribute('data-mobile-menu'), 'hangar');
    assert.equal(await page.locator('.game-hud button[aria-label="FOLYTATÁS"]').count(), 1);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.sidebar').getAttribute('data-mobile-menu'), 'closed');
    assert.equal(await hangar.evaluate(element => document.activeElement === element), true);
    assert.equal(await page.getByRole('button', { name: 'FOLYTATÁS' }).isVisible(), true);
  } finally {
    await context.close();
  }
});

test('mobile navigation and settings remain usable in each language', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    for (const [language, settings, music] of [
      ['HU', 'BEÁLLÍTÁSOK', 'Zene'],
      ['EN', 'SETTINGS', 'Music'],
      ['DE', 'EINSTELLUNGEN', 'Musik'],
    ]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('.brand-row .language-switch').getByRole('button', { name: language }).click();
      const settingsTab = page.locator('.panel-tabs').getByRole('button', { name: settings });
      await settingsTab.click();
      assert.equal(await settingsTab.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.audio-controls').isVisible(), true);
      assert.equal(await page.locator('.ship-schematic').isVisible(), false);
      if (language === 'HU') {
        for (const title of ['JÁTÉKSZABÁLYOK', 'CREDITEK ÉS FORRÁSOK']) {
          await page.getByRole('button', { name: title }).click();
          const dialog = page.locator('.info-dialog[open]');
          assert.equal(await dialog.isVisible(), true);
          await page.keyboard.press('Escape');
          assert.equal(await dialog.count(), 0);
        }
      }
      const hangarTab = page.locator('.panel-tabs button').first();
      await hangarTab.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.ship-schematic').isVisible(), true);
      assert.equal(await page.locator('.audio-controls').isVisible(), false);
      await settingsTab.focus();
      await page.keyboard.press('Enter');
      await page.setViewportSize({ width: 320, height: 568 });
      const buttons = page.locator('.mobile-navigation button');
      assert.equal(await buttons.count(), 4);
      for (const button of await buttons.all()) {
        const box = await button.boundingBox();
        assert.ok(box && box.width >= 44 && box.height >= 44);
        assert.equal(await button.evaluate(element => element.scrollWidth > element.clientWidth), false);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
      await buttons.getByText(settings, { exact: true }).tap();
      assert.equal(await page.locator('.mobile-language-switch .language-switch').isVisible(), true);
      const slider = page.getByRole('slider', { name: music });
      const previous = Number(await slider.inputValue());
      await slider.focus();
      await page.keyboard.press('ArrowRight');
      const current = Number(await slider.inputValue());
      assert.ok(current > previous);
      assert.equal(await page.locator('.audio-controls output').first().textContent(), `${Math.round(current * 100)}%`);
      await page.keyboard.press('ArrowLeft');
      await page.locator('.mobile-menu-header button').tap();
    }
  } finally {
    await context.close();
  }
});

test('default mission and audio preferences survive reload', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.setState(state => ({
        progress: { ...state.progress, campaignProgress: {
          ...state.progress.campaignProgress, difficulties: {
            ...state.progress.campaignProgress.difficulties,
            easy: { rewardClaims: {}, unlockedLevel: 3, completedLevels: [1, 2] },
          },
        } },
      }));
      useGameStore.getState().retrySave();
    });
    await page.locator('.panel-tabs').getByRole('button', { name: 'BEÁLLÍTÁSOK' }).click();
    const music = page.getByRole('slider', { name: 'Zene' });
    const effects = page.getByRole('slider', { name: 'Effektek' });
    await music.fill('0.4');
    await effects.fill('0.6');
    await page.locator('.sound-toggle').click();
    await page.reload();
    await page.locator('.panel-tabs').getByRole('button', { name: 'BEÁLLÍTÁSOK' }).click();
    assert.equal(Number(await music.inputValue()), 0.4);
    assert.equal(Number(await effects.inputValue()), 0.6);
    assert.equal(await page.locator('.sound-toggle').getAttribute('aria-pressed'), 'false');
    await page.locator('.standby-panel .primary').click();
    assert.match(await page.locator('.arena-top').innerText(), /03/);
  } finally {
    await context.close();
  }
});

test('mobile hangar shows current funds and fullscreen follows browser state', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.setState(state => ({ progress: { ...state.progress, credits: 500, xp: 123 } }));
    });
    const nav = page.locator('.mobile-navigation');
    await nav.getByRole('button', { name: 'HANGÁR' }).tap();
    const wallet = page.locator('.mobile-hangar-wallet');
    assert.match(await wallet.innerText(), /500\s+CR/);
    assert.match(await wallet.innerText(), /123\s+XP/);
    await page.locator('.swatch.violet').tap();
    assert.match(await wallet.innerText(), /400\s+CR/);
    await page.locator('.mobile-menu-header button').tap();

    await nav.getByRole('button', { name: 'BEÁLLÍTÁSOK' }).tap();
    await page.locator('.mobile-language-switch').getByRole('button', { name: 'EN' }).tap();
    assert.equal(await page.locator('.mobile-language-switch button[aria-pressed="true"]').innerText(), 'EN');
    await page.locator('.mobile-menu-header button').tap();
    await nav.getByRole('button', { name: 'HANGAR' }).tap();
    assert.match(await wallet.innerText(), /AVAILABLE CREDITS/);
    await page.locator('.mobile-menu-header button').tap();

    const fullscreen = nav.locator('.fullscreen-toggle');
    await fullscreen.tap();
    await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
    await nav.locator('.fullscreen-toggle[aria-pressed="true"]').waitFor();
    await fullscreen.tap();
    await page.waitForFunction(() => document.fullscreenElement === null);
    await nav.locator('.fullscreen-toggle[aria-pressed="false"]').waitFor();

    await page.evaluate(() => {
      let active = null;
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => active });
      document.documentElement.requestFullscreen = async () => {
        active = document.documentElement;
        document.dispatchEvent(new Event('fullscreenchange'));
      };
      document.exitFullscreen = async () => {
        active = null;
        document.dispatchEvent(new Event('fullscreenchange'));
      };
    });
    await fullscreen.tap();
    await nav.locator('.fullscreen-toggle[aria-pressed="true"]').waitFor();
    assert.equal(await fullscreen.innerText(), 'EXIT FULL SCREEN');
    await page.evaluate(() => document.exitFullscreen());
    await nav.locator('.fullscreen-toggle[aria-pressed="false"]').waitFor();
    await page.evaluate(() => {
      document.documentElement.requestFullscreen = async () => { throw new Error('denied'); };
    });
    await fullscreen.tap();
    assert.equal(await page.getByRole('alert').getByText(/Full screen is unavailable/).isVisible(), true);
    await page.locator('.fullscreen-error button').tap();
    assert.equal(await page.locator('.fullscreen-error').count(), 0);
  } finally {
    await context.close();
  }
});

test('HUD keeps boss defenses, secondary controls and labels consistent across languages', { timeout: 30000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    const results = await page.evaluate(async () => {
      const { GameHud } = await import('/src/game/GameHud.ts');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:1000px;top:0;width:720px;height:1280px';
      document.body.append(host);
      let waveActions = 0;
      const hud = new GameHud(host, 0x58e6f2, { bomb() {}, pause() {}, waveDirection() { waveActions++; } });
      const defense = { health: 50, maxHealth: 100, shield: 25, maxShield: 100 };
      const state = {
        score: 999999, defeats: { defeated: 133, total: 133 },
        levelName: { hu: 'Sarkvidéki Front', en: 'Antarctic Front', de: 'Polarfront' },
        primaryWeapon: 'laser', weaponTier: 8, weaponPower: 999.9, secondaryWeapon: 'energyWave',
        secondaryCooldown: 0, waveOrientation: 'leftForward', paused: false, countdown: 150,
        phase: 'waves', won: false, player: defense, boss: null,
      };
      try {
        hud.resize(0.32);
        return ['hu-HU', 'en-US', 'de-DE'].map(language => {
          hud.update(state, language);
          const player = hud.element.querySelector('.hud-player-defense');
          const playerValues = [...player.querySelectorAll('[role=progressbar]')]
            .map(bar => bar.getAttribute('aria-valuenow'));
          const boss = hud.element.querySelector('.hud-boss-defense');
          const hiddenBeforeBoss = boss.hidden;
          hud.update({ ...state, phase: 'boss', boss: defense }, language);
          const bossVisible = !boss.hidden;
          const bars = [...boss.querySelectorAll('[role=progressbar]')];
          const lines = [...hud.element.querySelectorAll('.hud-header-line')];
          const bounds = hud.element.getBoundingClientRect();
          const overlaps = lines.some(line => {
            const rects = [...line.children].map(element => element.getBoundingClientRect());
            return rects.some((rect, index) => rect.left < bounds.left || rect.right > bounds.right
              || (index > 0 && rect.left < rects[index - 1].right));
          });
          const wave = hud.element.querySelector('.hud-control-button:last-child');
          wave.click();
          const waveLabel = wave.getAttribute('aria-label');
          const waveVisible = !wave.hidden;
          hud.update({ ...state, paused: true }, language);
          const pause = hud.element.querySelector('.hud-control-button:first-child');
          const pausedControls = wave.disabled && pause.getAttribute('aria-pressed') === 'true'
            && Boolean(pause.getAttribute('aria-label'));
          hud.update({ ...state, secondaryWeapon: 'bomb', secondaryCooldown: 120 }, language);
          const bomb = hud.element.querySelector('.hud-control-button:nth-child(2)');
          const bombCooling = !bomb.hidden && wave.hidden && bomb.disabled;
          hud.update({ ...state, secondaryWeapon: 'bomb' }, language);
          const bombReady = !bomb.disabled;
          hud.update({ ...state, player: { ...defense, health: -10, shield: 130 } }, language);
          const clampedPlayerValues = [...player.querySelectorAll('[role=progressbar]')]
            .map(bar => bar.getAttribute('aria-valuenow'));
          return {
            language, hiddenBeforeBoss, bossVisible,
            values: bars.map(bar => bar.getAttribute('aria-valuenow')),
            labels: bars.map(bar => bar.getAttribute('aria-label')),
            playerValues, clampedPlayerValues, overlaps, waveLabel, waveVisible,
            pausedControls, bombCooling, bombReady, waveActions,
          };
        });
      } finally {
        hud.destroy();
        host.remove();
      }
    });

    for (const [index, result] of results.entries()) {
      assert.equal(result.hiddenBeforeBoss, true);
      assert.equal(result.bossVisible, true);
      assert.deepEqual(result.values, ['25', '50']);
      assert.deepEqual(result.playerValues, ['25', '50']);
      assert.deepEqual(result.clampedPlayerValues, ['100', '0']);
      assert.ok(result.labels.every(Boolean));
      assert.equal(result.overlaps, false);
      assert.ok(result.waveLabel);
      assert.equal(result.waveVisible, true);
      assert.equal(result.pausedControls, true);
      assert.equal(result.bombCooling, true);
      assert.equal(result.bombReady, true);
      assert.equal(result.waveActions, index + 1);
    }
  } finally {
    await context.close();
  }
});

test('hangar equipment and upgrades persist and stay locked during a run', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    await page.locator('.ship-schematic').waitFor();
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.setState(state => ({ progress: { ...state.progress, credits: 3000 } }));
    });
    const secondary = page.getByRole('group', { name: 'MÁSODLAGOS' });
    await secondary.getByRole('button', { name: /ENERGIAHULLÁM/ }).click();
    assert.equal(await page.locator('.schematic-secondary dd').textContent(), 'ENERGIAHULLÁM · MK.1');
    await page.getByRole('button', { name: 'Energiahullám fejlesztése: 150 CR +' }).click();
    assert.equal(await page.locator('.schematic-secondary dd').textContent(), 'ENERGIAHULLÁM · MK.2');
    assert.equal(await page.locator('.schematic-primary dd').textContent(), 'LÖVEDÉK · MK.1');
    await page.reload();
    assert.equal(await page.locator('.schematic-secondary dd').textContent(), 'ENERGIAHULLÁM · MK.2');
    assert.match(await page.locator('.left-column .wallet').innerText(), /2\s?350 CR/);
    await page.locator('.brand-row .language-switch').getByRole('button', { name: 'DE' }).click();
    assert.equal(await page.locator('.schematic-secondary dd').textContent(), 'ENERGIEWELLE · MK.2');
    await page.reload();
    assert.equal(await page.locator('.schematic-secondary dd').textContent(), 'ENERGIEWELLE · MK.2');
    await page.locator('.mission:not(:disabled)').first().click();
    await page.locator('.game-host canvas').waitFor({ state: 'visible', timeout: 45000 });
    assert.equal(await page.getByRole('group', { name: 'ZWEITWAFFE' })
      .getByRole('button', { name: /ENERGIEWELLE/ }).isDisabled(), true);
  } finally {
    await context.close();
  }
});

test('hangar orders unlocked primary weapons by campaign progression and preserves their tiers', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    await page.locator('.ship-schematic').waitFor();
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.setState(state => ({
        progress: {
          ...state.progress,
          primaryWeapon: 'kinetic',
          ownedWeapons: ['plasma', 'kinetic'],
          weaponTiers: { ...state.progress.weaponTiers, kinetic: 2 },
          campaignProgress: {
            ...state.progress.campaignProgress,
            difficulties: {
              ...state.progress.campaignProgress.difficulties,
              easy: { ...state.progress.campaignProgress.difficulties.easy, unlockedLevel: 2 },
            },
          },
        },
      }));
    });
    const primary = page.getByRole('group', { name: 'FŐFEGYVER' });
    const readWeapons = () => primary.locator('button').evaluateAll(buttons => buttons.map(button => ({
      name: button.querySelector('span:not(.weapon-power)').textContent,
      tier: button.querySelector('small').textContent,
      selected: button.getAttribute('aria-pressed'),
    })));
    assert.deepEqual(await readWeapons(), [
      { name: 'LÖVEDÉK', tier: 'MK.3', selected: 'true' },
      { name: 'PLAZMA', tier: 'MK.1', selected: 'false' },
    ]);
    await primary.getByRole('button', { name: /PLAZMA/ }).click();
    assert.equal(await page.locator('.schematic-primary dd').textContent(), 'PLAZMA · MK.1');
    await page.evaluate(async () => {
      const { useGameStore } = await import('/src/store.ts');
      useGameStore.setState(state => ({
        progress: {
          ...state.progress,
          ownedWeapons: [...state.progress.ownedWeapons, 'laser'],
          campaignProgress: {
            ...state.progress.campaignProgress,
            difficulties: {
              ...state.progress.campaignProgress.difficulties,
              easy: { ...state.progress.campaignProgress.difficulties.easy, unlockedLevel: 3 },
            },
          },
        },
      }));
    });
    assert.deepEqual(await readWeapons(), [
      { name: 'LÖVEDÉK', tier: 'MK.3', selected: 'false' },
      { name: 'PLAZMA', tier: 'MK.1', selected: 'true' },
      { name: 'LÉZER', tier: 'MK.1', selected: 'false' },
    ]);
  } finally {
    await context.close();
  }
});

test('pending rewards do not change panel or canvas geometry as amounts grow', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(baseUrl);
    await page.locator('.mission:not(:disabled)').first().click();
    await page.locator('.game-host canvas').waitFor({ state: 'visible', timeout: 45000 });
    await page.keyboard.press('p');
    await page.getByRole('button', { name: 'FOLYTATÁS' }).waitFor();

    for (const language of ['HU', 'EN', 'DE']) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('.brand-row .language-switch').getByRole('button', { name: language }).click();
      for (const [width, height] of [[1440, 900], [320, 568]]) {
        await page.setViewportSize({ width, height });
        if (width === 320) await page.locator('.mobile-navigation button').first().click();
        const measurements = await page.evaluate(() => {
          const wallet = document.querySelector('.wallet');
          const header = document.querySelector('.arena-top');
          const canvas = document.querySelector('.game-host canvas');
          const amounts = document.querySelectorAll('.pending-amounts');
          return ['+0 CR · +0 XP', '+1 000 CR · +1 000 XP',
            '+9 007 199 254 740 991 CR · +9 007 199 254 740 991 XP'].map(value => {
            amounts.forEach(element => { element.textContent = value; });
            const rect = canvas.getBoundingClientRect();
            return [wallet.getBoundingClientRect().height, header.getBoundingClientRect().height,
              rect.top, rect.width, rect.height];
          });
        });
        assert.deepEqual(measurements[1], measurements[0], `${language} ${width}px: moderate rewards`);
        assert.deepEqual(measurements[2], measurements[0], `${language} ${width}px: large rewards`);
        if (width === 320) await page.keyboard.press('Escape');
      }
    }
  } finally {
    await context.close();
  }
});
