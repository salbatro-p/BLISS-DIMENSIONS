import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

/**
 * v2.5 visual QA: companion benefit cards/labels TR+AR, tutorial
 * blob/mushroom staging, title, creatures panel, night.
 * Run after `VITE_WORLDTEST=1 npm run build`.
 */
const exe = process.env.HOME
  + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn(
  process.env.HOME + '/workspace/math-universes/node_modules/.bin/vite',
  ['preview', '--port', '4177', '--strictPort'],
  { cwd: process.env.HOME + '/workspace/math-universes', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
mkdirSync('qa-screenshots', { recursive: true });
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'],
});
const errors = [];

function save({ lang = 'tr', step = 'companion', charge = 3, done = false } = {}) {
  const state = {
    version: 4, lang, xp: 120, elo: 1000, bestStreak: 0,
    answered: 0, correctCount: 0, nemesis: {}, mastery: {},
    bossesDefeated: [], misconceptions: {},
    dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
    settings: { minimapHeadingUp: true },
    chain: {
      rules: {}, insight: 40, bestWave: 0, runs: 0, relics: [],
      chainIndex: 0, decorations: [], chainBest: 0,
      missions: { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
    },
    world: {
      materials: { ember: 3, pearl: 3, crystal: 3, iron: 3, rune: 3, amber: 3, star: 0 },
      creatures: {}, hybrids: [], buildings: {}, fsrs: {},
      quests: { date: '', list: [] },
      story: { unlockedChapters: ['awakening'] },
      productionCount: 4, lastProductionDate: '',
      encounters: { stolenInsight: 0, stolenTokens: 0, stolenMaterials: {}, completed: {}, lastAt: {} },
      economy: { tokens: 120, owned: [], mountId: null, hat: false, capeColor: null },
      continent: {
        claimedWaves: [], claimedPois: [], blackStones: 0,
        finalWarWon: false, gateOpen: false, visitedRegions: [1],
        waypoint: null,
      },
      tutorial: { status: done ? 'done' : 'active', step, guideId: 'wild-blob' },
      ringsPassed: 1,
      partner: {
        activeId: 'wild-blob', charge,
        shieldNext: false, extraFlashNext: false,
        bond: 35, team: ['wild-blob', 'wild-mushnub'],
        summonedId: null, introduced: [],
      },
    },
  };
  return JSON.stringify({ state, version: 4 });
}

async function openSeeded(opts, query = '') {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript((s) => {
    localStorage.setItem('math-universes-save', s);
  }, save(opts));
  await page.goto(`http://localhost:4177/${query}`,
    { waitUntil: 'networkidle' });
  return page;
}
async function enterWorld(page) {
  const cont = page.getByTestId('title-continue');
  if (await cont.count()) await cont.click();
  else await page.getByTestId('title-new-game').click();
  await page.waitForSelector('[data-testid="world-canvas"]',
    { timeout: 20000 });
  await page.waitForTimeout(6000);
}
const shot = async (page, name) => {
  await page.screenshot({ path: `qa-screenshots/${name}.png` });
  console.log('shot', name);
};

// Title TR + AR
for (const lang of ['tr', 'ar']) {
  const page = await openSeeded({ lang });
  await page.waitForTimeout(2500);
  await shot(page, `v25-title-${lang}-360x800`);
  await page.close();
}
// Benefit cards TR + AR (tutorial companion step)
for (const lang of ['tr', 'ar']) {
  const page = await openSeeded({ lang, step: 'companion' });
  await enterWorld(page);
  const cards = await page.getByTestId('companion-benefit-wild-blob').count()
    + await page.getByTestId('companion-benefit-wild-mushnub').count();
  console.log(`benefit cards ${lang}:`, cards);
  await shot(page, `v25-benefit-cards-${lang}-360x800`);
  await page.close();
}
// Blob help label live
{
  const page = await openSeeded({ lang: 'tr', step: 'blob-help' });
  await enterWorld(page);
  await page.getByTestId('tutorial-action').click();
  await page.waitForSelector('[data-testid="companion-help-label"]',
    { timeout: 5000 });
  console.log('blob label:', await page
    .getByTestId('companion-help-label').innerText());
  await shot(page, 'v25-blob-help-label-360x800');
  await page.close();
}
// Mushroom extra-flash label inside encounter
{
  const page = await openSeeded({ lang: 'ar', step: 'mushroom-help' });
  await enterWorld(page);
  await page.getByTestId('tutorial-action').click();
  await page.waitForSelector('[data-testid="encounter-help-label"]',
    { timeout: 8000 });
  console.log('mushroom label:', await page
    .getByTestId('encounter-help-label').innerText());
  await shot(page, 'v25-mushroom-flash-ar-360x800');
  await page.close();
}
// Creatures panel TR (benefit cards + charge note)
{
  const page = await openSeeded({ lang: 'tr', step: 'release', done: true });
  await enterWorld(page);
  await page.getByTestId('world-menu-btn').click();
  await page.getByTestId('world-tab-creatures').click();
  await page.waitForSelector('[data-testid="panel-benefit-wild-blob"]',
    { timeout: 5000 });
  await page.waitForTimeout(1800);
  await shot(page, 'v25-creatures-panel-tr-360x800');
  await page.close();
}
// Capsule bar + summon intro card TR, capsule AR
for (const lang of ['tr', 'ar']) {
  const page = await openSeeded({ lang, step: 'release', charge: 3, done: true });
  await enterWorld(page);
  console.log('capsule charge', lang, await page
    .getByTestId('capsule-charge').innerText());
  await shot(page, `v25-capsule-bar-${lang}-360x800`);
  await page.getByTestId('capsule-wild-blob').click();
  await page.waitForSelector('[data-testid="intro-card"]',
    { timeout: 5000 }).catch(() => console.log('no intro card', lang));
  await page.waitForTimeout(500);
  const out = await page.getByTestId('capsule-wild-blob')
    .getAttribute('data-out');
  console.log('blob out after summon', lang, out);
  await shot(page, `v25-summon-intro-${lang}-360x800`);
  await page.close();
}
// Rings: side-map territory name + full map concentric rings
{
  const page = await openSeeded({ lang: 'tr', step: 'release', done: true });
  await enterWorld(page);
  console.log('radar caption:', await page
    .getByTestId('world-radar-caption').innerText());
  await shot(page, 'v25-rings-world-360x800');
  await page.getByTestId('world-open-map').click();
  await page.waitForSelector('[data-testid="fullmap-territory"]',
    { timeout: 5000 });
  console.log('territory:', await page
    .getByTestId('fullmap-territory').innerText());
  await page.waitForTimeout(800);
  await shot(page, 'v25-rings-fullmap-360x800');
  await page.close();
}
// Night world
{
  const page = await openSeeded({ lang: 'tr', step: 'release', done: true },
    '?worldtest=night');
  await enterWorld(page);
  await page.waitForTimeout(3000);
  const ds = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="world-canvas"]');
    return c instanceof HTMLElement ? { ...c.dataset } : {};
  });
  console.log('night dataset:', JSON.stringify(ds));
  await shot(page, 'v25-night-360x800');
  await page.close();
}
console.log('errors:', JSON.stringify(errors.slice(0, 10)));
await browser.close();
server.kill();
