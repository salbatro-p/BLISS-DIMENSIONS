import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

/**
 * v2.6 UI-grammar visual QA (slice 3): HUD corner clusters +
 * equipped slot, deterministic capture readout + shake sheet,
 * bag/box/pause in Arabic RTL. Run after `npm run build`.
 * District 0 position replicated from terrain.ts buildLayout
 * (mulberry32, WORLD_SEED 20261222) — same seed, same world.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261222 ^ 0x9e3779b9);
const angle = -Math.PI / 2 + (rand() - 0.5) * 0.22;
const dist = 190 + rand() * 60;
const district0 = {
  x: Math.min(Math.cos(angle) * dist, 172),
  z: Math.sin(angle) * dist,
};
console.log('district0', district0);

const exe = process.env.HOME
  + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn(
  process.env.HOME + '/workspace/math-universes/node_modules/.bin/vite',
  ['preview', '--port', '4179', '--strictPort'],
  { cwd: process.env.HOME + '/workspace/math-universes', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
mkdirSync('qa-screenshots', { recursive: true });
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'],
});

function rule(sessions, scaffold = 2) {
  return {
    scaffold, correctSessions: sessions, dueAt: Date.now() + 86400000,
    intervalDays: 3, casts: 6, correctCasts: 5, lapses: 0,
    mechanics: [], nearMiss: false, condition: false,
    bestMs: 4000,
  };
}
function save(lang) {
  const state = {
    version: 4, lang, xp: 240, elo: 1000, bestStreak: 0,
    answered: 0, correctCount: 0, nemesis: {}, mastery: {},
    bossesDefeated: [], misconceptions: {},
    dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
    settings: { minimapHeadingUp: true, hudMode: 'always' },
    player: {
      x: district0.x, z: district0.z + 6, heading: Math.PI,
      started: true, lastScreen: 'world', updatedAt: Date.now(),
    },
    chain: {
      rules: {
        power: rule(['2026-12-22'], 1),
      },
      insight: 40, bestWave: 0, runs: 0, relics: [],
      chainIndex: 0, decorations: [], chainBest: 0,
      missions: { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
    },
    world: {
      materials: { ember: 5, pearl: 3, crystal: 3, iron: 3, rune: 3, amber: 3, star: 1 },
      creatures: {}, hybrids: [], buildings: {}, fsrs: {},
      quests: { date: '', list: [] },
      story: { unlockedChapters: ['awakening'] },
      productionCount: 9, lastProductionDate: '', ringsPassed: 80,
      encounters: { stolenInsight: 0, stolenTokens: 0, stolenMaterials: {}, completed: {}, lastAt: {} },
      economy: { tokens: 260, owned: ['pony'], mountId: 'pony', hat: false, capeColor: null },
      tutorial: { status: 'done', step: 'release', guideId: 'wild-blob' },
      partner: {
        activeId: 'wild-blob', charge: 6, shieldNext: false,
        extraFlashNext: false, bond: 35,
        team: ['wild-blob', 'wild-mushnub'], summonedId: null,
        introduced: ['wild-blob', 'wild-mushnub'], faintedId: null,
      },
    },
  };
  return JSON.stringify({ state, version: 4 });
}

for (const lang of ['tr', 'ar']) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.on('pageerror', (e) => console.log('PAGEERROR', lang, String(e)));
  await page.addInitScript((s) => {
    localStorage.setItem('math-universes-save', s);
  }, save(lang));
  await page.goto('http://localhost:4179/');
  await page.getByTestId('title-screen').waitFor({ timeout: 30000 });
  const cont = page.getByTestId('title-continue');
  if (await cont.count()) await cont.click();
  else await page.getByTestId('title-new-game').click();
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="world-canvas"]');
    return c instanceof HTMLElement && c.dataset.heroReady === '1';
  }, undefined, { timeout: 90000 });
  await page.waitForTimeout(3500);
  const readout = page.getByTestId('capture-readout');
  console.log(lang, 'capture-readout visible:',
    await readout.isVisible().catch(() => false),
    'pct:', await readout.getAttribute('data-pct').catch(() => null));
  await page.screenshot({
    path: `qa-screenshots/v26-hud-equipped-${lang}-360x800.png`,
  });
  if (await readout.isVisible().catch(() => false)) {
    await page.getByTestId('capture-call').click();
    await page.getByTestId('capture-shakes').waitFor({ timeout: 5000 });
    for (let i = 0; i < 3; i++) {
      await page.getByTestId('capture-shake-next').click();
      await page.waitForTimeout(250);
    }
    await page.screenshot({
      path: `qa-screenshots/v26-capture-${lang}-360x800.png`,
    });
    await page.getByTestId('capture-shake-close').click();
  }
  if (lang === 'ar') {
    await page.getByTestId('world-menu-btn').click();
    await page.getByTestId('world-tab-bag').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'qa-screenshots/v26-bag-ar-360x800.png' });
    await page.getByTestId('world-tab-creatures').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'qa-screenshots/v26-box-ar-360x800.png' });
    await page.getByTestId('world-tab-options').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'qa-screenshots/v26-pause-ar-360x800.png' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'qa-screenshots/v26-hud-ar-360x800.png' });
  }
  await page.close();
}
await browser.close();
server.kill();
console.log('shots done');
