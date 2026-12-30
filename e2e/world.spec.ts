import { expect, test, type Page } from '@playwright/test';

/**
 * 3D world v2.0: real CC0 GLBs load headless (hero + creatures +
 * structures swap in over primitives, proven via canvas dataset +
 * HUD glb counter), no console errors, hero moves, panels wired to
 * store.world (craft/quests/creatures/credits), day/night screenshots
 * at 360x800 and 720x1600.
 */

function seededSave(): string {
  const state = {
    version: 4, lang: 'tr', xp: 500, elo: 1000, bestStreak: 0,
    answered: 0, correctCount: 0, nemesis: {}, mastery: {},
    bossesDefeated: [], misconceptions: {},
    dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
    chain: {
      rules: {}, insight: 40, bestWave: 0, runs: 0, relics: [],
      chainIndex: 0, decorations: [], chainBest: 0,
      missions: { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
    },
    world: {
      materials: {
        ember: 12, pearl: 12, crystal: 12, iron: 12, rune: 12,
        amber: 12, star: 2,
      },
      creatures: {
        'ember-cub': {
          speciesId: 'ember-cub', capturedAt: 1, stage: 2,
          job: 'gather', lastWorkDate: '',
        },
        'wave-serpent': {
          speciesId: 'wave-serpent', capturedAt: 1, stage: 1,
          job: 'scout', lastWorkDate: '',
        },
      },
      hybrids: [],
      buildings: {
        campfire: { level: 1, builtAt: 1, placement: { x: 0, z: -1, rot: 0 } },
        station: { level: 1, builtAt: 1, placement: { x: 3, z: -2, rot: 0 } },
        house: { level: 2, builtAt: 1, placement: { x: -3, z: -3, rot: 0 } },
      },
      fsrs: {},
      quests: { date: '', list: [] },
      story: { unlockedChapters: ['awakening'] },
      productionCount: 24, lastProductionDate: '', ringsPassed: 80,
      encounters: {
        stolenInsight: 0, stolenTokens: 0, stolenMaterials: {},
        completed: {}, lastAt: {},
      },
      partner: {
        activeId: 'wild-mushnub', charge: 3, bond: 40,
        team: ['wild-blob', 'wild-mushnub'],
        summonedId: null, introduced: ['wild-blob', 'wild-mushnub'],
        faintedId: null,
      },
      economy: {
        tokens: 500, owned: [], mountId: null, hat: false,
        capeColor: null,
      },
    },
  };
  return JSON.stringify({ state, version: 4 });
}

/** v2.2: panels/toggles live behind the single menu button. */
async function openMenu(page: Page): Promise<void> {
  if (await page.getByTestId('world-menu').isVisible().catch(() => false)) return;
  const close = page.getByTestId('world-panel-close');
  if (await close.isVisible().catch(() => false)) await close.click();
  await page.getByTestId('world-menu-btn').click();
  await expect(page.getByTestId('world-menu')).toBeVisible();
}

async function openTab(page: Page, testId: string): Promise<void> {
  await openMenu(page);
  await page.getByTestId(testId).click();
}

async function openWorld(
  page: Page, errors: string[], url = '/',
): Promise<void> {
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.goto(url);
  // Title screen first (v2.3): Continue with a save, else New Game.
  await expect(page.getByTestId('title-screen')).toBeVisible();
  const continueBtn = page.getByTestId('title-continue');
  if (await continueBtn.count()) await continueBtn.click();
  else await page.getByTestId('title-new-game').click();
  // 60s: SwiftShader asset-load variance (v2.6 full-suite flake).
  await expect(page.getByTestId('world-canvas')).toBeVisible({ timeout: 60_000 });
  // Menu button hides while a panel is open (?worldtest=gate opens
  // its panel on a timer) — either state proves the HUD mounted.
  await expect.poll(async () =>
    await page.getByTestId('world-menu-btn').isVisible().catch(() => false)
    || await page.getByTestId('world-panel-close').isVisible()
      .catch(() => false)
    || await page.getByTestId('exam-wave').isVisible().catch(() => false),
  { timeout: 30_000 }).toBe(true);
  const overlayProof = await page.getByTestId('exam-wave').isVisible()
    .catch(() => false)
    || await page.getByTestId('world-panel-close').isVisible()
      .catch(() => false);
  if (!overlayProof) {
    await expect(page.getByTestId('world-power')).toBeVisible();
  }
  // Critical proof: the GLB hero actually swapped in (not primitives).
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="world-canvas"]');
    return canvas instanceof HTMLElement
      && canvas.dataset.heroReady === '1'
      && canvas.dataset.heroModel === 'glb'
      && Number(canvas.dataset.glbModels ?? '0') >= 15;
  }, undefined, { timeout: 60_000 });
}

async function openNotice(page: import('@playwright/test').Page) {
  const drawer = page.getByTestId('notice-drawer');
  if (!(await drawer.evaluate((el) => el.classList.contains('open')))) {
    await page.getByTestId('notice-tab').click();
  }
  await expect(drawer).toHaveClass(/open/);
}

test('world fresh: GLB hero+creatures visible, HUD live, hero moves', async ({ page }) => {
  const errors: string[] = [];
  await openWorld(page, errors);
  await expect(page.getByTestId('world-joystick')).toBeVisible();
  // Minimal always-on HUD: vitals (xp/maxXp + sea 0/28), compass, radar.
  await expect(page.getByTestId('world-power')).toContainText('/31000 XP');
  await expect(page.getByTestId('world-sea-progress')).toContainText('0/28');
  await expect(page.getByTestId('world-compass-strip')).toBeVisible();
  await expect(page.getByTestId('world-radar')).toBeVisible();
  await expect(page.getByTestId('world-weekly')).toHaveCount(0);
  // Everything else lives in the menu sheet.
  await openMenu(page);
  await expect(page.getByTestId('world-clock')).toBeVisible();
  await expect(page.getByTestId('world-weekly')).toBeVisible();
  await expect(page.getByTestId('world-region')).toBeVisible();
  await expect(page.getByTestId('world-objective')).toBeVisible();
  // Player menu is not a debug panel: no fps/drawcalls, no free
  // rain/day-night toggles (dev-only behind ?dev=1).
  await expect(page.getByTestId('world-stats')).toHaveCount(0);
  await expect(page.getByTestId('world-rain')).toHaveCount(0);
  await expect(page.getByTestId('world-daynight')).toHaveCount(0);
  await page.getByTestId('world-menu-close').click();
  await expect(page.getByTestId('world-wrap'))
    .toHaveAttribute('data-sea-gate', 'closed');

  await page.waitForTimeout(2500);
  const canvas = page.getByTestId('world-canvas');
  const shot = await canvas.screenshot({
    path: 'qa-screenshots/world-day-360x800.png',
  });
  expect(shot.length).toBeGreaterThan(20_000);
  expect(new Set(shot).size).toBeGreaterThan(120);

  // Jump button (world-only) + joystick-rim sprint.
  await expect(page.getByTestId('world-jump')).toBeVisible();
  await page.getByTestId('world-jump').click();
  const joy = await page.getByTestId('world-joystick').boundingBox();
  if (joy) {
    await page.mouse.move(joy.x + joy.width / 2, joy.y + joy.height / 2);
    await page.mouse.down();
    await page.mouse.move(joy.x + joy.width / 2, joy.y + 2, { steps: 6 });
    await expect(page.getByTestId('world-joystick'))
      .toHaveAttribute('data-sprint', '1');
    await page.mouse.up();
    await expect(page.getByTestId('world-joystick'))
      .toHaveAttribute('data-sprint', '0');
  }

  const drawCalls = Number(await canvas.getAttribute('data-draw-calls') ?? '999');
  const glb = Number(await canvas.getAttribute('data-glb-models') ?? '0');
  console.log(`drawCalls=${drawCalls} glb=${glb} visible=${await canvas.getAttribute('data-visible-meshes')} tris=${await canvas.getAttribute('data-triangles')} approx=${await canvas.getAttribute('data-render-approx')}`);
  expect(drawCalls).toBeGreaterThan(10);
  expect(drawCalls).toBeLessThanOrEqual(150);
  expect(glb).toBeGreaterThanOrEqual(15);

  await page.keyboard.down('w');
  await page.waitForTimeout(1800);
  await page.keyboard.up('w');
  const shot2 = await canvas.screenshot({
    path: 'qa-screenshots/e2e-world-moved.png',
  });
  expect(shot2.equals(shot)).toBe(false);


  // v2.6: back opens the pause/options tab (quit needs confirm).
  await page.getByTestId('world-back').click();
  await expect(page.getByTestId('world-options')).toBeVisible();
  await expect(page.getByTestId('world-paused')).toBeVisible();
  await page.getByTestId('options-quit').click();
  await page.getByTestId('options-quit-yes').click();
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await expect(page.getByTestId('title-continue')).toBeVisible();
  expect(errors).toEqual([]);
});

test('world seeded: buildings, craft, quests, creatures, credits, move', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors);
  await openMenu(page);
  await expect(page.getByTestId('world-companions')).toContainText('2');
  await page.getByTestId('world-menu-close').click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'qa-screenshots/e2e-world.png' });

  await openTab(page, 'world-build');
  await expect(page.getByTestId('world-build-panel')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/world-panel-360x800.png' });
  await page.getByTestId('world-craft-museum').click();
  await expect(page.getByTestId('world-move-museum')).toBeVisible();

  await page.getByTestId('world-move-house').click();
  await expect(page.getByTestId('world-buildbar')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/e2e-world-build.png' });
  await page.getByTestId('world-place').click();
  await expect(page.getByTestId('world-buildbar')).toBeHidden();

  await openTab(page, 'world-tab-quests');
  await expect(page.getByTestId('world-quests')).toBeVisible();
  await expect(page.getByTestId('world-expedition-daily')).toBeVisible();
  expect(await page.locator('[data-testid^="world-quest-claim-"]').count())
    .toBe(3);

  await openTab(page, 'world-tab-creatures');
  await expect(page.getByTestId('world-creatures')).toBeVisible();
  await expect(page.getByTestId('companion-help-note')).toBeVisible();
  await page.getByTestId('world-partner-ember-cub').click();
  await expect(page.getByTestId('active-partner')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/world-companions-360x800.png' });
  await page.getByTestId('world-job-ember-cub').click();
  await page.getByTestId('world-collect-work').click();
  await openTab(page, 'world-tab-codex');
  await expect(page.getByTestId('world-codex')).toBeVisible();
  await expect(page.getByTestId('world-codex')).toContainText('XP');
  await page.screenshot({ path: 'qa-screenshots/world-codex-360x800.png' });

  // Lesson City: fast travel, banner with mayor, city panel rules.
  await openTab(page, 'world-tab-quests');
  await page.getByTestId('world-travel-power-plains').click();
  await expect(page.getByTestId('world-near'))
    .toContainText('Türev Şehri', { timeout: 25_000 });
  await page.getByTestId('world-near').click();
  await expect(page.getByTestId('world-city-panel')).toBeVisible();
  await expect(page.getByTestId('world-city-panel'))
    .toContainText('Usta Kuvvet');
  await expect(page.getByTestId('world-city-panel'))
    .toContainText('MAT111');
  await page.screenshot({ path: 'qa-screenshots/world-city-360x800.png' });
  await page.getByTestId('world-panel-close').click();

  await openTab(page, 'world-tab-story');
  await expect(page.getByTestId('world-story')).toBeVisible();
  await openTab(page, 'world-tab-credits');
  await expect(page.getByTestId('world-credits')).toContainText('Quaternius');
  await expect(page.getByTestId('world-credits')).toContainText('Kenney');
  await expect.poll(
    () => page.locator('.world-credits-list li').count(),
    { timeout: 15_000 }).toBeGreaterThanOrEqual(76);
  // CC-BY attribution for glider + wizard hat is legally required.
  await expect(page.getByTestId('world-credits')).toContainText('CC-BY');
  await expect(page.getByTestId('world-credits'))
    .toContainText('Poly by Google');
  await page.getByTestId('world-panel-close').click();

  expect(errors).toEqual([]);
});

test('world 720x1600: day, panel and night screenshots', async ({ page }) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: 720, height: 1600 });
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors, '/?dev=1');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'qa-screenshots/world-day-720x1600.png' });
  await openTab(page, 'world-build');
  await expect(page.getByTestId('world-build-panel')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/world-panel-720x1600.png' });
  await page.getByTestId('world-panel-close').click();
  await openMenu(page);
  await page.getByTestId('world-daynight').click();
  await page.getByTestId('world-menu-close').click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'qa-screenshots/world-night-720x1600.png' });
  expect(errors).toEqual([]);
});

test('bandit training: parts flash, recitation wins, catalogue pays nothing', async ({ page }) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: 800, height: 360 });
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors);
  await openTab(page, 'world-tab-quests');
  await page.getByTestId('world-encounter-bandit-ambush').click();
  const overlay = page.getByTestId('encounter');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveAttribute('data-encounter-type', 'bandit-ambush');
  // v3.7 lesson flow: teach well with worked example FIRST; nothing
  // flashes and no question until the player presses Skip.
  await expect(page.getByTestId('encounter-teach')).toBeVisible();
  await expect(page.getByTestId('encounter-worked-example'))
    .toBeVisible();
  await expect(page.getByTestId('encounter-flash')).toHaveCount(0);
  await expect(page.getByTestId('encounter-produce')).toHaveCount(0);
  await page.waitForTimeout(2200); // teach never auto-advances
  await expect(page.getByTestId('encounter-teach')).toBeVisible();
  await page.screenshot({
    path: 'qa-screenshots/encounter-teach-800x360.png' });
  await page.getByTestId('encounter-teach-skip').click();
  // Only after Skip: quick answered example before the question.
  await expect(page.getByTestId('encounter-quick-example'))
    .toBeVisible();
  // Collect the flashing parts in order (each flashes then disappears).
  const parts: string[] = [];
  const seenSteps = new Set<string>();
  for (let guard = 0; guard < 80; guard++) {
    if (await page.getByTestId('encounter-produce').isVisible()
      .catch(() => false)) break;
    const part = page.getByTestId('encounter-flash-part');
    if (await part.isVisible().catch(() => false)) {
      const value = await part.getAttribute('data-part-value');
      const index = await part.getAttribute('data-part-index');
      const key = `${index}|${value}|${parts.length}`;
      if (value && index !== null && !seenSteps.has(key)) {
        // First full round defines the answer order.
        if (Number(index) === parts.length) parts.push(value);
        seenSteps.add(key);
      }
    }
    await page.waitForTimeout(180);
  }
  await expect(page.getByTestId('encounter-produce')).toBeVisible({
    timeout: 20_000,
  });
  expect(parts.length).toBeGreaterThanOrEqual(1);
  await page.screenshot({ path: 'qa-screenshots/world-ambush-360x800.png' });
  // Recite: tap bank tiles in the flashed order.
  for (const value of parts) {
    let clicked = false;
    for (let attempt = 0; attempt < 8 && !clicked; attempt++) {
      clicked = await page.evaluate((v) => {
      const tiles = [...document.querySelectorAll<HTMLElement>(
        '[data-testid="encounter-bank-tile"]:not([disabled])')];
      const tile = tiles.find((el) => el.dataset.tileValue === v);
      if (!tile) return false;
      tile.click();
        return true;
      }, value);
      if (!clicked) await page.waitForTimeout(400);
    }
    expect(clicked).toBe(true);
    await page.waitForTimeout(120);
  }
  const tokensBefore = await page.getByTestId('world-tokens').textContent();
  await page.getByTestId('encounter-submit').click();
  await expect(page.getByTestId('encounter-done')).toBeVisible();
  await expect(overlay).toBeHidden({ timeout: 10_000 });
  const tokensAfter = await page.getByTestId('world-tokens').textContent();
  // Catalogue = training (v2.3 farm closure): no token payout.
  expect(tokensAfter).toBe(tokensBefore);
  expect(errors).toEqual([]);
});

test('shop: buy pony + raft with tokens, equip mount, silhouettes gated', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors);
  await expect(page.getByTestId('world-tokens')).toContainText('500');
  await openTab(page, 'world-tab-shop');
  await expect(page.getByTestId('world-shop')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/world-shop-360x800.png' });
  // Galleon is a gated silhouette (level/gates), cannot buy yet.
  await expect(page.getByTestId('world-buy-galleon')).toBeDisabled();
  await page.getByTestId('world-wishlist-galleon').click();
  await expect(page.getByTestId('world-wishlist-galleon'))
    .toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('world-buy-pony').click();
  await expect(page.getByTestId('world-tokens')).toContainText('440');
  await expect(page.getByTestId('world-equip-pony')).toBeVisible();
  await page.getByTestId('world-panel-close').click();
  // Mounted: stamina pill shows, canvas dataset proves the mount.
  await expect(page.getByTestId('world-stamina')).toBeVisible();
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="world-canvas"]');
    return canvas instanceof HTMLElement && canvas.dataset.mounted === 'mount-horse';
  }, undefined, { timeout: 10_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'qa-screenshots/world-mounted-360x800.png' });
  expect(errors).toEqual([]);
});

test('sea gate denial: ship turns back, required power shown', async ({ page }) => {
  const errors: string[] = [];
  // Documented dev/test query: sails at the closed gate; the engine
  // still enforces denial (no bypass, no rewards).
  await openWorld(page, errors, '/?worldtest=sea');
  await expect(page.getByTestId('world-wrap'))
    .toHaveAttribute('data-sea-denied', '1', { timeout: 20_000 });
  await expect(page.getByTestId('world-toast'))
    .toContainText('28', { timeout: 10_000 });
  await page.screenshot({ path: 'qa-screenshots/world-sea-denied-360x800.png' });
  expect(errors).toEqual([]);
});

test('continent exam wave: enemy exercise typed-answer flow', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors, '/?worldtest=exam');
  const wave = page.getByTestId('exam-wave');
  await expect(wave).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('exam-intro')).toBeVisible();
  // Enemy chips carry their GLB asset ids (zombie/predator/...).
  const assets = await page.locator('[data-testid="exam-enemy-chip"]')
    .evaluateAll((els) => els.map(
      (el) => (el as HTMLElement).dataset.asset ?? ''));
  expect(assets.length).toBeGreaterThanOrEqual(8);
  expect(assets.every((a) => a.startsWith('enemy-'))).toBe(true);
  await page.getByTestId('exam-start').click();
  const fight = page.getByTestId('exam-fight');
  await expect(fight).toBeVisible();
  await expect(fight).toHaveAttribute('data-enemy-asset', /^enemy-/);
  await page.screenshot({ path: 'qa-screenshots/world-exam-360x800.png' });
  // Production only: typed answer via keypad/input, no MCQ choices.
  await expect(page.getByTestId('choice')).toHaveCount(0);
  await page.getByTestId('answer-input').fill('999999');
  await page.getByTestId('check-button').click();
  // Immediate exam feedback: next enemy (2/N) appears.
  await expect(fight).toContainText('2/', { timeout: 10_000 });
  expect(errors).toEqual([]);
});

test('gate locked without stones/power, sockets + teaser structure', async ({ page }) => {
  const errors: string[] = [];
  await openWorld(page, errors, '/?worldtest=gate');
  await expect(page.getByTestId('world-gate-panel')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId('world-wrap'))
    .toHaveAttribute('data-black-stones', '0');
  await expect(page.getByTestId('world-wrap'))
    .toHaveAttribute('data-gate-open', '0');
  // Socket button disabled: no power, no stones.
  await expect(page.getByTestId('gate-socket-button')).toBeDisabled();
  await expect(page.locator('.gate-socket')).toHaveCount(8);
  await page.screenshot({ path: 'qa-screenshots/world-gate-360x800.png' });
  await page.getByTestId('world-panel-close').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'qa-screenshots/world-gate-monument-360x800.png' });
  expect(errors).toEqual([]);
});

test('region 15 final war overlay reachable, timed production', async ({ page }) => {
  const errors: string[] = [];
  await openWorld(page, errors, '/?worldtest=final');
  const wave = page.getByTestId('exam-wave');
  await expect(wave).toBeVisible({ timeout: 15_000 });
  await expect(wave).toHaveAttribute('data-wave-id', 'final-war-region-15');
  await expect(page.locator('[data-testid="exam-enemy-chip"]'))
    .toHaveCount(15);
  await page.getByTestId('exam-start').click();
  await expect(page.getByTestId('exam-fight')).toBeVisible();
  await expect(page.getByTestId('choice')).toHaveCount(0);
  await page.screenshot({ path: 'qa-screenshots/world-final-war-360x800.png' });
  expect(errors).toEqual([]);
});

test('GTA map: radar, full map, waypoint + fast travel smoke', async ({ page }) => {
  const errors: string[] = [];
  await openWorld(page, errors);
  await expect(page.getByTestId('world-radar')).toBeVisible();
  // v3.4: integrated summon tray, named companions, no repeated
  // generic summon label on the cards.
  await expect(page.getByTestId('summon-tray-title')).toBeVisible();
  const trayText = await page.getByTestId('hud-party').innerText();
  expect(trayText).not.toContain('استدع\n');
  await page.screenshot({ path: 'qa-screenshots/hud-v34-summon-map-360x800.png' });
  await page.screenshot({ path: 'qa-screenshots/map-minimap-360x800.png' });
  // Exact interaction: tap the side circular minimap itself.
  await page.getByTestId('world-open-map').click();
  await expect(page.getByTestId('world-fullmap')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId('world-fullmap-legend')).toBeVisible();
  await expect(page.getByTestId('map-zoom-level')).toHaveText('1.0×');
  await page.screenshot({ path: 'qa-screenshots/map-terrain-full-360x800.png' });
  await page.getByTestId('fullmap-zoom-in').click();
  await page.getByTestId('fullmap-zoom-in').click();
  await expect(page.getByTestId('map-zoom-level')).toHaveText('2.7×');
  await page.getByTestId('fullmap-zoom-slider').fill('100');
  await expect(page.getByTestId('map-zoom-level')).toHaveText('8.0×');
  await page.screenshot({ path: 'qa-screenshots/map-terrain-zoom8-360x800.png' });
  await page.getByTestId('fullmap-zoom-slider').fill('0');
  await expect(page.getByTestId('map-zoom-level')).toHaveText('1.0×');
  // Tap canvas centre-south sets a waypoint.
  const box = await page.getByTestId('world-fullmap-canvas').boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.8);
  }
  await page.screenshot({ path: 'qa-screenshots/world-fullmap-360x800.png' });
  // Fast travel only to visited regions (v2.3): fresh save has
  // visited none of 1-15, so every region button is locked.
  await expect(page.getByTestId('fullmap-travel-1')).toBeDisabled();
  await expect(page.getByTestId('fullmap-travel-15')).toBeDisabled();
  await page.getByTestId('world-fullmap-close').click();
  await expect(page.getByTestId('world-fullmap')).toHaveCount(0);
  // Waypoint active: caption shows its distance (GTA grammar).
  await expect(page.getByTestId('world-radar-caption'))
    .toContainText('📍');
  await page.screenshot({ path: 'qa-screenshots/world-radar-360x800.png' });
  // Tap radar again, back button returns to the game.
  await page.getByTestId('world-open-map').click();
  await expect(page.getByTestId('world-fullmap')).toBeVisible();
  await page.getByTestId('world-fullmap-close').click();
  await expect(page.getByTestId('world-fullmap')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Arabic RTL: text mirrors, controls stay on physical sides', async ({ page }) => {
  const errors: string[] = [];
  await openWorld(page, errors);
  await openMenu(page);
  await page.getByTestId('lang-toggle').click();
  await expect(page.locator('.app-world')).toHaveAttribute('dir', 'rtl');
  // v3.8 plain-language rename: عالم البقاء -> عالم النجاة.
  await expect(page.getByTestId('world-menu')).toContainText('عالم النجاة');
  await page.screenshot({ path: 'qa-screenshots/world-menu-ar-360x800.png' });
  await page.getByTestId('world-menu-close').click();
  await expect(page.getByTestId('world-jump')).toBeVisible();
  await expect(page.getByTestId('world-radar')).toBeVisible();
  // Joystick stays bottom-LEFT in Arabic (controls never mirror).
  const joyBox = await page.getByTestId('world-joystick').boundingBox();
  expect(joyBox).not.toBeNull();
  expect((joyBox?.x ?? 999)).toBeLessThan(60);
  await expect(page.locator('.world-hud-layer')).not.toHaveClass(/hud-hidden/);
  await openNotice(page);
  await expect(page.getByTestId('world-objective-line')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'qa-screenshots/world-hud-ar-360x800.png' });
  // Back to Turkish through the same menu toggle.
  await openMenu(page);
  await page.getByTestId('lang-toggle').click();
  await expect(page.locator('.app-world')).toHaveAttribute('dir', 'ltr');
  expect(errors).toEqual([]);
});

test('phone touch: tap menu, jump, radar opens full map', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    hasTouch: true, isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  await openWorld(page, errors);
  await page.getByTestId('world-jump').tap();
  await page.getByTestId('world-menu-btn').tap();
  await expect(page.getByTestId('world-menu')).toBeVisible();
  await page.getByTestId('world-menu-close').tap();
  await page.getByTestId('world-open-map').tap();
  await expect(page.getByTestId('world-fullmap')).toBeVisible();
  await page.getByTestId('world-fullmap-close').tap();
  await expect(page.getByTestId('world-fullmap')).toHaveCount(0);
  await page.screenshot({ path: 'qa-screenshots/world-touch-360x800.png' });
  expect(errors).toEqual([]);
  await context.close();
});

test('tutorial: fresh player guided, skippable, objective line live', async ({ page }) => {
  const errors: string[] = [];
  await openWorld(page, errors);
  const card = page.getByTestId('tutorial-card');
  // v3.1: writing waits in the side drawer; tab flashes, centre clear.
  await expect(page.getByTestId('notice-tab'))
    .toHaveAttribute('data-unread', '1', { timeout: 15_000 });
  await expect(card).toBeHidden();
  await expect(page.getByTestId('hud-exp')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/hud-v33-closed-360x800.png' });
  await openNotice(page);
  const drawerBox = await page.getByTestId('notice-drawer').boundingBox();
  expect(drawerBox).not.toBeNull();
  expect(drawerBox!.x).toBeGreaterThan(60); // side, never centre-cover
  expect(drawerBox!.width).toBeLessThanOrEqual(318);
  await expect(card).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: 'qa-screenshots/hud-notice-open-360x800.png' });
  await page.setViewportSize({ width: 800, height: 360 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'qa-screenshots/hud-v33-open-800x360.png' });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(600);
  await expect(card).toHaveAttribute('data-step', 'move');
  await openNotice(page);
  await expect(page.getByTestId('world-objective-line')).toBeVisible();
  // Visible encounter-site markers exist in world (rings+pillars+icons).
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="world-canvas"]');
    return canvas instanceof HTMLElement
      && Number(canvas.dataset.siteMarkers ?? '0') > 20;
  }, undefined, { timeout: 15_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'qa-screenshots/tutorial-move-360x800.png' });
  // Walk north to the ring: beat advances to look-gate.
  await page.keyboard.down('w');
  // Headless game time runs slower than real time: hold until the
  // hero actually reaches the ring (dataset is the ground truth).
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="world-canvas"]');
    return canvas instanceof HTMLElement
      && Math.abs(Number(canvas.dataset.heroZ ?? '9')) < 3.2;
  }, undefined, { timeout: 30_000 }).catch(() => undefined);
  await page.keyboard.up('w');
  await expect(card).toHaveAttribute('data-step', 'look-gate', {
    timeout: 10_000,
  });
  await page.screenshot({ path: 'qa-screenshots/tutorial-look-360x800.png' });
  await page.getByTestId('tutorial-action').click();
  await expect(card).toHaveAttribute('data-step', 'companion');
  await page.getByTestId('tutorial-action').click();
  await expect(card).toHaveAttribute('data-step', 'produce');
  await page.screenshot({ path: 'qa-screenshots/tutorial-produce-360x800.png' });
  // Skippable, persisted: card gone, objective becomes next site.
  await page.getByTestId('tutorial-skip').click();
  await expect(card).toHaveCount(0);
  await openNotice(page);
  await expect(page.getByTestId('world-objective-line')).toBeVisible();
  expect(errors).toEqual([]);
});

test('challenge telegraph: figure visible before overlay, then chase', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors, '/?worldtest=challenge');
  // Returning player: no forced tutorial.
  await expect(page.getByTestId('tutorial-card')).toHaveCount(0);
  await page.evaluate(() => {
    (window as unknown as Record<string, () => void>)
      .__muStartChallenge?.();
  });
  const banner = page.getByTestId('challenge-banner');
  await openNotice(page);
  await expect(banner).toBeVisible({ timeout: 15_000 });
  await expect(banner).toHaveAttribute('data-kind', 'bandit-chase');
  // Telegraph may elapse while the drawer opens headless.
  await expect(banner).toHaveAttribute('data-phase', /telegraph|active/);
  // No overlay during the telegraph: the event is seen in-world.
  await expect(page.getByTestId('encounter')).toHaveCount(0);
  await page.screenshot({ path: 'qa-screenshots/challenge-telegraph-360x800.png' });
  await expect(banner).toHaveAttribute('data-phase', 'active', {
    timeout: 10_000,
  });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="world-canvas"]');
    return canvas instanceof HTMLElement
      && canvas.dataset.challengeMarker === '1';
  }, undefined, { timeout: 10_000 });
  await page.screenshot({ path: 'qa-screenshots/challenge-chase-360x800.png' });
  expect(errors).toEqual([]);
});

test('v2.6 UI grammar: tab shell, bag, box, build, pause, HUD clusters', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors);
  // Corner clusters: party/hotbar + equipped + currency adjunct.
  await expect(page.getByTestId('hud-party')).toBeVisible();
  await expect(page.getByTestId('capsule-bar')).toBeVisible();
  await expect(page.getByTestId('hud-currency')).toBeVisible();
  await expect(page.getByTestId('world-tokens')).toContainText('500');
  await page.screenshot({ path: 'qa-screenshots/v26-hud-tr-360x800.png' });
  // Persistent tab shell: lateral movement without a corridor.
  await openMenu(page);
  await expect(page.getByTestId('sheet-tabs')).toBeVisible();
  await expect(page.getByTestId('world-paused')).toBeVisible();
  await page.getByTestId('world-tab-bag').click();
  await expect(page.getByTestId('world-bag')).toBeVisible();
  await expect(page.getByTestId('bag-grid')).toBeVisible();
  await expect(page.getByTestId('bag-hero')).toBeVisible();
  await expect(page.getByTestId('bag-detail')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/v26-bag-tr-360x800.png' });
  // Direct tab jump bag -> creatures box (no back-out).
  await page.getByTestId('world-tab-creatures').click();
  await expect(page.getByTestId('box-panes')).toBeVisible();
  await expect(page.getByTestId('box-grid')).toBeVisible();
  await expect(page.getByTestId('box-detail')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/v26-box-tr-360x800.png' });
  await page.getByTestId('world-build').click();
  await expect(page.getByTestId('build-detail')).toBeVisible();
  await expect(page.getByTestId('base-workers')).toBeVisible();
  await page.getByTestId('build-cat-work').click();
  await expect(page.getByTestId('world-move-house')).toHaveCount(0);
  await page.screenshot({ path: 'qa-screenshots/v26-build-tr-360x800.png' });
  await page.getByTestId('world-tab-options').click();
  await expect(page.getByTestId('world-options')).toBeVisible();
  await page.getByTestId('options-hud-always').click();
  await page.screenshot({ path: 'qa-screenshots/v26-pause-tr-360x800.png' });
  // v3.8 one-layer-per-press: first Esc leaves the options panel
  // back to the menu (HUD still hidden under it), second Esc
  // closes the menu and the game/HUD resume.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('world-panel')).toHaveCount(0);
  await expect(page.getByTestId('world-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('world-menu')).toHaveCount(0);
  await expect(page.getByTestId('hud-party')).toBeVisible();
  await expect(page.getByTestId('summon-tray-title')).toBeVisible();
  // Full map: pin filters + jump buttons.
  await page.getByTestId('world-open-map').click();
  await expect(page.getByTestId('map-filters')).toBeVisible();
  await page.getByTestId('map-filter-enemies').click();
  await page.getByTestId('map-jump-hero').click();
  await page.screenshot({ path: 'qa-screenshots/v26-map-tr-360x800.png' });
  await page.getByTestId('world-fullmap-close').click();
  expect(errors).toEqual([]);
});

test('v3.8 landscape widths: no horizontal overflow', async ({ page }) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: 640, height: 360 });
  await openWorld(page, errors);
  for (const width of [640, 768, 820]) {
    await page.setViewportSize({ width, height: Math.round(width * 0.5625) });
    await page.waitForTimeout(350);
    const measure = async () => page.evaluate(() => {
      const drawer = document.querySelector('[data-testid="notice-drawer"]');
      const r = drawer?.getBoundingClientRect();
      return {
        scrollOverflow: document.documentElement.scrollWidth
          - document.documentElement.clientWidth,
        drawerLeft: r?.left ?? -1,
        drawerRight: r?.right ?? 99999,
        width: window.innerWidth,
      };
    });
    // Closed drawer must not be parked off-screen.
    let m = await measure();
    expect(m.scrollOverflow).toBeLessThanOrEqual(1);
    expect(m.drawerLeft).toBeGreaterThanOrEqual(0);
    expect(m.drawerRight).toBeLessThanOrEqual(width);
    // Open drawer fully inside, clear of the back-gesture edge.
    await page.getByTestId('notice-tab').click();
    await expect(page.getByTestId('notice-drawer')).toHaveClass(/open/);
    await page.waitForTimeout(350);
    m = await measure();
    expect(m.drawerLeft).toBeGreaterThanOrEqual(0);
    expect(width - m.drawerRight).toBeGreaterThanOrEqual(48);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('notice-drawer')).not.toHaveClass(/open/);
    // Full map grid must not push past the viewport either.
    await page.getByTestId('world-open-map').click();
    await expect(page.getByTestId('world-fullmap')).toBeVisible();
    const mapOverflow = await page.evaluate(() => {
      const w = window.innerWidth;
      let worst = 0;
      document.querySelectorAll('[data-testid="world-fullmap"] *')
        .forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width && r.height) {
            worst = Math.max(worst, r.right - w, -r.left);
          }
        });
      return worst;
    });
    expect(mapOverflow).toBeLessThanOrEqual(1);
    await page.getByTestId('world-fullmap-close').click();
    await expect(page.getByTestId('world-fullmap')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('v3.7 landscape: summon combat + collapsible tray + large map', async ({ page }) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: 800, height: 360 });
  await page.addInitScript((save) => {
    localStorage.setItem('bliss-dimensions-save', save);
  }, seededSave());
  await openWorld(page, errors);
  // v3.6: entry cover fades once landscape is stable (no flash).
  await expect(page.getByTestId('world-entry-cover')).toHaveCount(0,
    { timeout: 5000 });
  // v3.8: quest tab clear of the phone back-gesture edge (>=48px),
  // and Escape/back closes ONE layer per press.
  const tabBox = await page.getByTestId('notice-tab').boundingBox();
  expect(tabBox).not.toBeNull();
  expect(800 - (tabBox!.x + tabBox!.width)).toBeGreaterThanOrEqual(48);
  await page.getByTestId('notice-tab').click();
  await expect(page.getByTestId('notice-drawer'))
    .toHaveClass(/open/);
  await page.waitForTimeout(450);
  const drawerBox2 = await page.getByTestId('notice-drawer').boundingBox();
  expect(drawerBox2).not.toBeNull();
  expect(800 - (drawerBox2!.x + drawerBox2!.width))
    .toBeGreaterThanOrEqual(48);
  await page.screenshot({
    path: 'qa-screenshots/hud-v38-quest-inset-800x360.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('notice-drawer'))
    .not.toHaveClass(/open/);
  await expect(page.getByTestId('hud-party')).toBeVisible();
  // v3.6 owner suggestion: only the title shows at the bottom first.
  await expect(page.getByTestId('summon-tray-title')).toBeVisible();
  await expect(page.getByTestId('hud-party'))
    .toHaveAttribute('data-open', '0');
  const collapsed = await page.getByTestId('hud-party').boundingBox();
  expect(collapsed!.y).toBeGreaterThan(360 - 60);
  await page.screenshot({
    path: 'qa-screenshots/hud-v36-collapsed-800x360.png' });
  // Tap the title: companions rise smoothly into the tray.
  await page.getByTestId('summon-tray-title').click();
  await expect(page.getByTestId('hud-party'))
    .toHaveAttribute('data-open', '1');
  await expect.poll(async () => {
    const b = await page.getByTestId('hud-party').boundingBox();
    return b ? Math.abs((b.y + b.height) - 360) : 999;
  }, { timeout: 25000 }).toBeLessThanOrEqual(1);
  const tray = await page.getByTestId('hud-party').boundingBox();
  expect(tray).not.toBeNull();
  // Flush with the bottom edge, centred — not floating above buttons.
  expect(Math.abs((tray!.y + tray!.height) - 360)).toBeLessThanOrEqual(1);
  expect(Math.abs((tray!.x + tray!.width / 2) - 400)).toBeLessThanOrEqual(2);
  // Partner skill seated inside the tray frame, not an oval above it.
  const skill = await page.getByTestId('hud-equipped').boundingBox();
  expect(skill).not.toBeNull();
  expect(skill!.x).toBeGreaterThanOrEqual(tray!.x);
  expect(skill!.x + skill!.width).toBeLessThanOrEqual(tray!.x + tray!.width + 1);
  expect(skill!.y).toBeGreaterThanOrEqual(tray!.y - 1);
  // Thumbs: joystick bottom-left, actions bottom-right, tray between.
  const joy = await page.getByTestId('world-joystick').boundingBox();
  const jump = await page.getByTestId('world-jump').boundingBox();
  expect(joy!.x + joy!.width).toBeLessThanOrEqual(tray!.x + 4);
  expect(jump!.x).toBeGreaterThanOrEqual(tray!.x + tray!.width - 4);
  await page.screenshot({ path: 'qa-screenshots/hud-v36-landscape-800x360.png' });
  // v3.7: summoned starter shows real combat stat in the tray.
  await page.getByTestId('capsule-wild-blob').click();
  await expect(page.getByTestId('companion-combat-stat')).toBeVisible();
  await expect(page.getByTestId('companion-combat-stat'))
    .toContainText('⚔️');
  await expect(page.getByTestId('summon-acquire-note')).toBeVisible();
  await expect(page.getByTestId('summon-acquire-note'))
    .toContainText('%15');
  await page.screenshot({
    path: 'qa-screenshots/hud-v37-summon-combat-800x360.png' });
  // v3.6: landscape full map is LARGE (fills the height), side rail.
  await page.getByTestId('world-open-map').click();
  await expect(page.getByTestId('world-fullmap')).toBeVisible();
  const mapBox = await page.getByTestId('world-fullmap-canvas')
    .boundingBox();
  expect(mapBox!.height).toBeGreaterThanOrEqual(330);
  expect(mapBox!.width).toBeGreaterThanOrEqual(330);
  await page.screenshot({
    path: 'qa-screenshots/map-v36-landscape-800x360.png' });
  await page.getByTestId('world-fullmap-close').click();
  await expect(page.getByTestId('world-fullmap')).toHaveCount(0);
  // Temporary developer stages: bypass a ring as if done, no exam.
  await page.getByTestId('dev-stages-btn').click();
  await expect(page.getByTestId('dev-stages-panel')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/dev-stages-800x360.png' });
  await page.getByTestId('dev-stage-ring-3').click();
  await expect(page.getByTestId('dev-stages-panel')).toHaveCount(0);
  await page.setViewportSize({ width: 915, height: 412 });
  await page.waitForTimeout(800);
  const tray2 = await page.getByTestId('hud-party').boundingBox();
  expect(Math.abs((tray2!.y + tray2!.height) - 412)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'qa-screenshots/hud-v35-landscape-915x412.png' });
  expect(errors).toEqual([]);
});
