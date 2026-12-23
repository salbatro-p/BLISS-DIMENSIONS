import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

/**
 * v2.6 visual QA: why-card TR/AR (lesson 5.3.3 chain, deep),
 * prove-it check, summon combat HUD (capsule + partner finisher).
 * Run after `npm run build`.
 */
const exe = process.env.HOME
  + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn(
  process.env.HOME + '/workspace/math-universes/node_modules/.bin/vite',
  ['preview', '--port', '4178', '--strictPort'],
  { cwd: process.env.HOME + '/workspace/math-universes', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
mkdirSync('qa-screenshots', { recursive: true });
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'],
});
const errors = [];

function save(lang) {
  const state = {
    version: 4, lang, xp: 120, elo: 1000, bestStreak: 0,
    answered: 0, correctCount: 0, nemesis: {}, mastery: {},
    bossesDefeated: [], misconceptions: {},
    dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
    settings: { minimapHeadingUp: true },
    understanding: {},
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
      tutorial: { status: 'done', step: 'release', guideId: 'wild-blob' },
      ringsPassed: 1, ringsMigrated: true,
      partner: {
        activeId: 'wild-blob', charge: 6,
        shieldNext: false, extraFlashNext: false,
        bond: 35, team: ['wild-blob', 'wild-mushnub'],
        summonedId: null, introduced: ['wild-blob', 'wild-mushnub'],
        faintedId: null,
      },
    },
  };
  return JSON.stringify({ state, version: 4 });
}

async function openSeeded(lang) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => {
    localStorage.setItem('math-universes-save', s);
  }, save(lang));
  await page.goto('http://localhost:4178/', { waitUntil: 'networkidle' });
  return page;
}
const shot = async (page, name) => {
  await page.screenshot({ path: `qa-screenshots/${name}.png` });
  console.log('shot', name);
};

// Why-card TR + AR via Lessons -> 5.3.3
for (const lang of ['tr', 'ar']) {
  const page = await openSeeded(lang);
  await page.waitForTimeout(1500);
  await page.getByTestId('title-modes').click();
  await page.waitForTimeout(800);
  await page.locator('.mode-lessons').click();
  await page.waitForSelector('[data-testid="lessons-screen"]');
  await page.getByTestId('lessons-search').fill('5.3.3');
  await page.waitForTimeout(500);
  await page.getByTestId('lesson-row-5.3.3').click();
  await page.waitForSelector('[data-testid="why-card-5.3.3"]',
    { timeout: 8000 });
  await page.waitForTimeout(700);
  console.log(`why card ${lang}:`,
    await page.getByTestId('why-card-5.3.3').getAttribute('data-tier'),
    'check:',
    await page.getByTestId('understand-check')
      .getAttribute('data-kind').catch(() => 'none'));
  await shot(page, `v26-why-card-${lang}-360x800`);
  // scroll sheet to prove-it check
  await page.evaluate(() => {
    document.querySelector('[data-testid="understand-check"]')
      ?.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(500);
  await shot(page, `v26-prove-it-${lang}-360x800`);
  await page.close();
}

// Summon combat HUD: enter world, summon, partner skill ready
{
  const page = await openSeeded('tr');
  await page.waitForTimeout(1500);
  const cont = page.getByTestId('title-continue');
  if (await cont.count()) await cont.click();
  else await page.getByTestId('title-new-game').click();
  await page.waitForSelector('[data-testid="world-canvas"]',
    { timeout: 20000 });
  await page.waitForTimeout(6000);
  await page.getByTestId('capsule-wild-blob').click();
  await page.waitForTimeout(1200);
  console.log('blob out:',
    await page.getByTestId('capsule-wild-blob').getAttribute('data-out'),
    'charge:', await page.getByTestId('capsule-charge').innerText(),
    'scout report:', await page.getByTestId('scout-report').count());
  await shot(page, 'v26-summon-combat-360x800');
  // switch to mushnub (cost 1)
  await page.getByTestId('capsule-wild-mushnub').click();
  await page.waitForTimeout(1000);
  console.log('mushnub out after switch:',
    await page.getByTestId('capsule-wild-mushnub')
      .getAttribute('data-out'),
    'charge:', await page.getByTestId('capsule-charge').innerText());
  await shot(page, 'v26-summon-switch-360x800');
  await page.close();
}

console.log('page errors:', errors.slice(0, 5));
await browser.close();
server.kill();
