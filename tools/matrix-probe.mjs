import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

/**
 * v2.2 integration matrix probe: gaps the Playwright world suite does
 * not cover — mode smokes, mastered sea crossing, gate socketing with
 * 8 stones, animation states, live collision, offline play.
 * Run after `npm run build`. Prints PASS/FAIL lines, exit 1 on fail.
 */
const exe = process.env.HOME
  + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn(
  process.env.HOME + '/workspace/math-universes/node_modules/.bin/vite',
  ['preview', '--port', '4175', '--strictPort'],
  { cwd: process.env.HOME + '/workspace/math-universes', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'],
});
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};
const RULE_IDS = ['power', 'sum-multiple', 'sqrt', 'reciprocal', 'sin',
  'cos', 'tan', 'arcsin', 'arctan', 'trig-identity', 'exp', 'a-to-x',
  'ln', 'log-a', 'product', 'quotient', 'chain', 'implicit',
  'limit-sinx', 'limit-e', 'limit-exp', 'lhopital', 'int-power',
  'int-reciprocal', 'int-exp', 'int-sin', 'int-cos', 'int-substitution',
  'int-parts', 'ftc', 'improper-p'];
function save({ mastered = false, owned = [], mountId = null,
  continent = {}, buildings = {} } = {}) {
  const rules = {};
  if (mastered) {
    for (const id of RULE_IDS) {
      rules[id] = {
        scaffold: 3,
        correctSessions: ['2026-12-01', '2026-12-05', '2026-12-10'],
        dueAt: Date.now() + 86400000 * 30, intervalDays: 30,
        casts: 12, correctCasts: 11, lapses: 1,
        mechanics: ['produce', 'near-miss', 'condition'],
        nearMiss: true, condition: true, bestMs: 4000,
      };
    }
  }
  const state = {
    version: 4, lang: 'tr', xp: 500, elo: 1000, bestStreak: 0,
    answered: 0, correctCount: 0, nemesis: {}, mastery: {},
    bossesDefeated: [], misconceptions: {},
    dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
    chain: {
      rules, insight: 40, bestWave: 0, runs: 0, relics: [],
      chainIndex: 0, decorations: [], chainBest: 0,
      missions: { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
    },
    world: {
      materials: { ember: 12, pearl: 12, crystal: 12, iron: 12, rune: 12, amber: 12, star: 2 },
      creatures: {}, hybrids: [], buildings, fsrs: {},
      quests: { date: '', list: [] },
      story: { unlockedChapters: ['awakening'] },
      productionCount: 24, lastProductionDate: '',
      encounters: { stolenInsight: 0, stolenTokens: 0, stolenMaterials: {}, completed: {}, lastAt: {} },
      economy: { tokens: 500, owned, mountId, hat: false, capeColor: null },
      continent: {
        claimedWaves: [], claimedPois: [], blackStones: 0,
        finalWarWon: false, gateOpen: false, visitedRegions: [],
        waypoint: null, ...continent,
      },
    },
  };
  return JSON.stringify({ state, version: 4 });
}
async function newPage(saveJson) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.on('pageerror', (e) => check('pageerror', false, e.message));
  if (saveJson) {
    await page.addInitScript((s) => {
      localStorage.setItem('math-universes-save', s);
    }, saveJson);
  }
  return page;
}
async function openWorld(page, query = '') {
  await page.goto(`http://localhost:4175/${query}`, { waitUntil: 'networkidle' });
  const continueBtn = page.getByTestId('title-continue');
  if (await continueBtn.count()) await continueBtn.click();
  else await page.getByTestId('title-new-game').click();
  await page.waitForSelector('[data-testid="world-canvas"]', { timeout: 20000 });
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="world-canvas"]');
    return c instanceof HTMLElement && c.dataset.heroModel === 'glb'
      && Number(c.dataset.glbModels ?? '0') >= 150;
  }, undefined, { timeout: 60000 });
}
const ds = (page) => page.evaluate(() => ({
  ...document.querySelector('[data-testid="world-canvas"]').dataset,
}));

// ---- A. mode smokes (storm/boss/grader/nemesis/ironman/daily/chain)
{
  const page = await newPage(null);
  await page.goto('http://localhost:4175/', { waitUntil: 'networkidle' });
  await page.getByTestId('title-modes').click(); // title -> training modes
  for (const mode of ['storm', 'boss', 'grader', 'nemesis', 'ironman',
    'daily', 'chain']) {
    await page.locator(`.mode-${mode}`).click();
    await page.waitForTimeout(1100);
    const inMode = await page.locator('.mode-list').count() === 0;
    let extra = '';
    if (mode === 'chain') {
      const start = page.getByTestId('chain-start');
      if (await start.count()) {
        await start.click();
        await page.waitForTimeout(700);
        const title = page.getByTestId('game-title');
        if (await title.count()) await title.click().catch(() => {});
        await page.waitForTimeout(1500);
        await page.waitForSelector('[data-testid="cast-tile"]',
          { timeout: 8000 }).catch(() => {});
        extra = `castTiles=${await page.locator(
          '[data-testid="cast-tile"]').count()} orbit=${await page.locator(
          '[data-testid="chain-orbit-wrap"]').count()}`;
      }
    }
    if (mode === 'storm' || mode === 'daily') {
      extra = `timer=${await page.getByTestId('timer').count()}`
        + ` score=${await page.getByTestId('score').count()}`;
    }
    check(`mode smoke ${mode}`, inMode, extra);
    await page.locator('.topbar .icon-btn').first().click()
      .catch(async () => { await page.goBack(); });
    await page.waitForSelector('.mode-list', { timeout: 8000 })
      .catch(() => {});
  }
  await page.close();
}

// ---- B. animation states + collision (seeded house north of spawn)
{
  const page = await newPage(save({
    buildings: {
      house: { level: 1, builtAt: 1, placement: { x: 0, z: 2, rot: 0 } },
    },
  }));
  await openWorld(page);
  await page.waitForFunction(() => document
    .querySelector('[data-testid="world-canvas"]')?.dataset.physics
    === 'rapier', undefined, { timeout: 30000 }).catch(() => {});
  let d = await ds(page);
  check('anim idle', d.animState === 'idle', d.animState);
  check('physics rapier ready', d.physics === 'rapier', d.physics);
  // Walk north into the house at world (0, 3.4): must be blocked.
  // Poll: SwiftShader frame rate makes fixed sleeps unreliable.
  await page.keyboard.down('w');
  let sawWalk = false;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    d = await ds(page);
    if (d.animState === 'walk') sawWalk = true;
    if (Number(d.heroZ) < 6.2) break;
  }
  check('anim walk', sawWalk, d.animState);
  await page.waitForTimeout(4000);
  d = await ds(page);
  const blockedZ = Number(d.heroZ);
  check('collision blocks house', blockedZ > 4.2 && blockedZ < 7.5,
    `heroZ=${blockedZ} hit=${d.collisionHit}`);
  // Slide: diagonal input moves x while z stays blocked-ish.
  await page.keyboard.down('d');
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(500);
    d = await ds(page);
    if (Math.abs(Number(d.heroX)) > 0.8) break;
  }
  await page.keyboard.up('d');
  await page.keyboard.up('w');
  check('collision slide', Math.abs(Number(d.heroX)) > 0.8,
    `heroX=${d.heroX} heroZ=${d.heroZ}`);
  // Run + jump airborne capture.
  await page.keyboard.down('Shift');
  await page.keyboard.down('s');
  for (let i = 0; i < 24; i++) {
    await page.waitForTimeout(500);
    d = await ds(page);
    if (d.animState === 'run') break;
  }
  check('anim run', d.animState === 'run', `${d.animState} speed=${d.speed}`);
  await page.getByTestId('world-jump').click();
  let airborne = false;
  for (let i = 0; i < 20 && !airborne; i++) {
    await page.waitForTimeout(120);
    d = await ds(page);
    airborne = d.airborne === '1';
  }
  check('anim jump airborne', airborne, `anim=${d.animState}`);
  await page.screenshot({ path: 'qa-screenshots/world-motion-360x800.png' });
  await page.keyboard.up('s');
  await page.keyboard.up('Shift');
  await page.close();
}

// ---- C. ride state (seeded pony equipped)
{
  const page = await newPage(save({ owned: ['pony'], mountId: 'pony' }));
  await openWorld(page);
  await page.waitForFunction(() => document
    .querySelector('[data-testid="world-canvas"]')?.dataset.mounted
    === 'mount-horse', undefined, { timeout: 20000 }).catch(() => {});
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  const d = await ds(page);
  check('anim ride', d.animState === 'ride' && d.mounted === 'mount-horse',
    `${d.animState}/${d.mounted}`);
  await page.keyboard.up('w');
  await page.close();
}

// ---- D. swim state (sea hook, no ship: channel water before denial)
{
  const page = await newPage(null);
  await openWorld(page, '?worldtest=sea');
  const states = new Set();
  for (let i = 0; i < 60; i++) {
    const d = await ds(page);
    states.add(d.animState);
    if (d.animState === 'swim') break;
    await page.waitForTimeout(250);
  }
  check('anim swim', states.has('swim'), [...states].join(','));
  await page.close();
}

// ---- E. mastered sea crossing (28+ mastered + raft owned)
{
  const page = await newPage(save({ mastered: true, owned: ['raft'] }));
  await openWorld(page, '?worldtest=sea');
  let d = await ds(page);
  check('sea gate open seeded', d.seaGate === 'open', d.seaGate);
  let crossed = false;
  for (let i = 0; i < 170; i++) {
    d = await ds(page);
    if (Number(d.heroX) > 245.5) { crossed = true; break; }
    await page.waitForTimeout(500);
  }
  check('sea crossing to continent', crossed,
    `heroX=${d.heroX} sailing=${d.sailing}`);
  await page.screenshot({ path: 'qa-screenshots/world-sea-crossed-360x800.png' });
  await page.close();
}

// ---- F. gate socket with 8 stones (seeded final-war victory)
{
  const page = await newPage(save({
    mastered: true,
    continent: { blackStones: 8, finalWarWon: true },
  }));
  await openWorld(page, '?worldtest=gate');
  await page.waitForSelector('[data-testid="world-gate-panel"]',
    { timeout: 15000 });
  const btn = page.getByTestId('gate-socket-button');
  check('gate socket enabled with 8 stones', await btn.isEnabled());
  await btn.click();
  await page.waitForTimeout(800);
  const open = await page.getByTestId('world-wrap')
    .getAttribute('data-gate-open');
  check('gate opens after socket', open === '1', `gateOpen=${open}`);
  await page.close();
}

// ---- G. encounters list + non-bandit overlay smoke
{
  const page = await newPage(save({}));
  await openWorld(page);
  await page.getByTestId('world-menu-btn').click();
  await page.getByTestId('world-tab-quests').click();
  const buttons = page.locator('[data-testid^="world-encounter-"]');
  const count = await buttons.count();
  check('encounter types listed', count >= 4, `count=${count}`);
  if (count > 1) {
    await buttons.nth(1).click();
    await page.waitForTimeout(900);
    const visible = await page.getByTestId('encounter').isVisible()
      .catch(() => false);
    const type = await page.getByTestId('encounter')
      .getAttribute('data-encounter-type').catch(() => null);
    check('encounter overlay opens', visible, `type=${type}`);
  }
  await page.close();
}

// ---- H. offline: external requests blocked, world still plays
{
  const page = await newPage(null);
  const external = [];
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('http://localhost:4175')
      || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    external.push(url);
    return route.abort();
  });
  await openWorld(page);
  const before = await ds(page);
  await page.context().setOffline(true);
  await page.keyboard.down('w');
  let after = await ds(page);
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(500);
    after = await ds(page);
    if (Math.abs(Number(after.heroZ) - Number(before.heroZ)) > 1) break;
  }
  await page.keyboard.up('w');
  check('offline play moves hero',
    Math.abs(Number(after.heroZ) - Number(before.heroZ)) > 1,
    `z ${before.heroZ}->${after.heroZ}`);
  check('no external requests', external.length === 0,
    external.slice(0, 3).join(' '));
  await page.context().setOffline(false);
  await page.close();
}

await browser.close();
server.kill('SIGKILL');
console.log(failures ? `MATRIX FAILURES: ${failures}` : 'MATRIX ALL PASS');
process.exit(failures ? 1 : 0);
