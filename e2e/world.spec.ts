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
      productionCount: 24, lastProductionDate: '',
      encounters: {
        stolenInsight: 0, stolenTokens: 0, stolenMaterials: {},
        completed: {}, lastAt: {},
      },
      economy: {
        tokens: 500, owned: [], mountId: null, hat: false,
        capeColor: null,
      },
    },
  };
  return JSON.stringify({ state, version: 4 });
}

async function openWorld(
  page: Page, errors: string[], url = '/',
): Promise<void> {
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.goto(url);
  await page.locator('.mode-world').click();
  await expect(page.getByTestId('world-canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('world-power')).toBeVisible();
  await expect(page.getByTestId('world-stats')).toBeVisible({ timeout: 10_000 });
  // Critical proof: the GLB hero actually swapped in (not primitives).
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="world-canvas"]');
    return canvas instanceof HTMLElement
      && canvas.dataset.heroModel === 'glb'
      && Number(canvas.dataset.glbModels ?? '0') >= 15;
  }, undefined, { timeout: 30_000 });
}

test('world fresh: GLB hero+creatures visible, HUD live, hero moves', async ({ page }) => {
  const errors: string[] = [];
  await openWorld(page, errors);
  await expect(page.getByTestId('world-clock')).toBeVisible();
  await expect(page.getByTestId('world-joystick')).toBeVisible();
  await expect(page.getByTestId('world-weekly')).toBeVisible();
  // XP = POWER HUD: derived xp/maxXp, sea progress 0/28, region,
  // honest compass, 680m minimap, route-focus objective line.
  await expect(page.getByTestId('world-power')).toContainText('/31000 XP');
  await expect(page.getByTestId('world-sea-progress')).toContainText('0/28');
  await expect(page.getByTestId('world-region')).toBeVisible();
  await expect(page.getByTestId('world-compass-strip')).toBeVisible();
  await expect(page.getByTestId('world-radar')).toBeVisible();
  await expect(page.getByTestId('world-objective')).toBeVisible();
  await expect(page.getByTestId('world-wrap'))
    .toHaveAttribute('data-sea-gate', 'closed');

  await page.waitForTimeout(2500);
  const canvas = page.getByTestId('world-canvas');
  const shot = await canvas.screenshot({
    path: 'qa-screenshots/world-day-360x800.png',
  });
  expect(shot.length).toBeGreaterThan(20_000);
  expect(new Set(shot).size).toBeGreaterThan(120);

  const statsText = await page.getByTestId('world-stats').textContent();
  const drawCalls = Number(/(\d+)dc/.exec(statsText ?? '')?.[1] ?? '999');
  const glb = Number(/(\d+)glb/.exec(statsText ?? '')?.[1] ?? '0');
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

  await page.getByTestId('world-rain').click();
  await page.waitForTimeout(600);
  await page.getByTestId('world-rain').click();

  await page.getByTestId('world-daynight').click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'qa-screenshots/world-night-360x800.png' });
  await page.getByTestId('world-daynight').click();

  await page.locator('.topbar .icon-btn').first().click();
  await expect(page.locator('.mode-chain')).toBeVisible();
  expect(errors).toEqual([]);
});

test('world seeded: buildings, craft, quests, creatures, credits, move', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('math-universes-save', save);
  }, seededSave());
  await openWorld(page, errors);
  await expect(page.getByTestId('world-companions')).toContainText('2');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'qa-screenshots/e2e-world.png' });

  await page.getByTestId('world-build').click();
  await expect(page.getByTestId('world-build-panel')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/world-panel-360x800.png' });
  await page.getByTestId('world-craft-museum').click();
  await expect(page.getByTestId('world-move-museum')).toBeVisible();

  await page.getByTestId('world-move-house').click();
  await expect(page.getByTestId('world-buildbar')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/e2e-world-build.png' });
  await page.getByTestId('world-place').click();
  await expect(page.getByTestId('world-buildbar')).toBeHidden();

  await page.getByTestId('world-tab-quests').click();
  await expect(page.getByTestId('world-quests')).toBeVisible();
  await expect(page.getByTestId('world-expedition-daily')).toBeVisible();
  expect(await page.locator('[data-testid^="world-quest-claim-"]').count())
    .toBe(3);

  await page.getByTestId('world-tab-creatures').click();
  await expect(page.getByTestId('world-creatures')).toBeVisible();
  await page.getByTestId('world-job-ember-cub').click();
  await page.getByTestId('world-collect-work').click();

  // Lesson City: fast travel, banner with mayor, city panel rules.
  await page.getByTestId('world-tab-quests').click();
  await page.getByTestId('world-travel-power-plains').click();
  await expect(page.getByTestId('world-near')).toContainText('Türev Şehri');
  await page.getByTestId('world-near').click();
  await expect(page.getByTestId('world-city-panel')).toBeVisible();
  await expect(page.getByTestId('world-city-panel'))
    .toContainText('Usta Kuvvet');
  await expect(page.getByTestId('world-city-panel'))
    .toContainText('MAT111');
  await page.screenshot({ path: 'qa-screenshots/world-city-360x800.png' });
  await page.getByTestId('world-panel-close').click();

  await page.getByTestId('world-tab-story').click();
  await expect(page.getByTestId('world-story')).toBeVisible();
  await page.getByTestId('world-tab-credits').click();
  await expect(page.getByTestId('world-credits')).toContainText('Quaternius');
  await expect(page.getByTestId('world-credits')).toContainText('Kenney');
  await expect.poll(
    () => page.locator('.world-credits-list li').count(),
    { timeout: 15_000 }).toBe(76);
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
    localStorage.setItem('math-universes-save', save);
  }, seededSave());
  await openWorld(page, errors);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'qa-screenshots/world-day-720x1600.png' });
  await page.getByTestId('world-build').click();
  await expect(page.getByTestId('world-build-panel')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/world-panel-720x1600.png' });
  await page.getByTestId('world-panel-close').click();
  await page.getByTestId('world-daynight').click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'qa-screenshots/world-night-720x1600.png' });
  expect(errors).toEqual([]);
});

test('bandit ambush: parts flash, then full recitation wins tokens', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('math-universes-save', save);
  }, seededSave());
  await openWorld(page, errors);
  await page.getByTestId('world-tab-quests').click();
  await page.getByTestId('world-encounter-bandit-ambush').click();
  const overlay = page.getByTestId('encounter');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveAttribute('data-encounter-type', 'bandit-ambush');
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
    const clicked = await page.evaluate((v) => {
      const tiles = [...document.querySelectorAll<HTMLElement>(
        '[data-testid="encounter-bank-tile"]:not([disabled])')];
      const tile = tiles.find((el) => el.dataset.tileValue === v);
      if (!tile) return false;
      tile.click();
      return true;
    }, value);
    expect(clicked).toBe(true);
    await page.waitForTimeout(120);
  }
  const tokensBefore = await page.getByTestId('world-tokens').textContent();
  await page.getByTestId('encounter-submit').click();
  await expect(page.getByTestId('encounter-done')).toBeVisible();
  await expect(overlay).toBeHidden({ timeout: 10_000 });
  const tokensAfter = await page.getByTestId('world-tokens').textContent();
  expect(tokensAfter).not.toBe(tokensBefore);
  expect(errors).toEqual([]);
});

test('shop: buy pony + raft with tokens, equip mount, silhouettes gated', async ({ page }) => {
  const errors: string[] = [];
  await page.addInitScript((save) => {
    localStorage.setItem('math-universes-save', save);
  }, seededSave());
  await openWorld(page, errors);
  await expect(page.getByTestId('world-tokens')).toContainText('500');
  await page.getByTestId('world-tab-shop').click();
  await expect(page.getByTestId('world-shop')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/world-shop-360x800.png' });
  // Galleon is a gated silhouette (level/gates), cannot buy yet.
  await expect(page.getByTestId('world-buy-galleon')).toBeDisabled();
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
    localStorage.setItem('math-universes-save', save);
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
  // Exact interaction: tap the side circular minimap itself.
  await page.getByTestId('world-open-map').click();
  await expect(page.getByTestId('world-fullmap')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId('world-fullmap-legend')).toBeVisible();
  await page.getByTestId('fullmap-zoom-in').click();
  // Tap canvas centre-south sets a waypoint.
  const box = await page.getByTestId('world-fullmap-canvas').boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.8);
  }
  await page.screenshot({ path: 'qa-screenshots/world-fullmap-360x800.png' });
  // Region 1 unlocked for fast travel, region 15 locked (fog).
  await expect(page.getByTestId('fullmap-travel-1')).toBeEnabled();
  await expect(page.getByTestId('fullmap-travel-15')).toBeDisabled();
  await page.getByTestId('fullmap-travel-1').click();
  await expect(page.getByTestId('world-fullmap')).toHaveCount(0);
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('world-current-region'))
    .toContainText('1/15');
  await page.screenshot({ path: 'qa-screenshots/world-radar-360x800.png' });
  // Tap radar again, back button returns to the game.
  await page.getByTestId('world-open-map').click();
  await expect(page.getByTestId('world-fullmap')).toBeVisible();
  await page.getByTestId('world-fullmap-close').click();
  await expect(page.getByTestId('world-fullmap')).toHaveCount(0);
  expect(errors).toEqual([]);
});
