import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

/**
 * Visual QA matrix (v2.2): world hud / menu / city / fullmap / exam /
 * gate / sea at 360x800 and 720x1600, full-page shots of the
 * fullscreen world. Run after `VITE_WORLDTEST=1 npm run build`
 * (worldtest hooks are compiled out of production builds).
 */
const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn(process.env.HOME + '/workspace/math-universes/node_modules/.bin/vite', ['preview', '--port', '4176', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
mkdirSync('qa-screenshots', { recursive: true });

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'],
});
const errors = [];

async function openWorld(page, query = '') {
  await page.goto(`http://localhost:4176/${query}`, { waitUntil: 'networkidle' });
  const continueBtn = page.getByTestId('title-continue');
  if (await continueBtn.count()) await continueBtn.click();
  else await page.getByTestId('title-new-game').click();
  await page.waitForSelector('[data-testid="world-canvas"]', { timeout: 20000 });
  // Wait for the GLB swap wave to settle (sequential loads), so shots
  // show the real dressed world, not primitives mid-swap.
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="world-canvas"]');
    return c instanceof HTMLElement && c.dataset.heroModel === 'glb'
      && Number(c.dataset.glbModels ?? '0') >= 120;
  }, undefined, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(1500);
}

for (const [name, width, height] of [['360x800', 360, 800], ['720x1600', 720, 1600]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  const shot = async (label) => {
    try {
      await page.screenshot({
        path: `qa-screenshots/world-${label}-${name}.png`,
        fullPage: true, timeout: 90000,
      });
    } catch (e) { errors.push(`${name} shot ${label}: ${e.message}`); }
  };

  // HUD: mostly clear world, vitals/compass/radar/joystick/menu only.
  await openWorld(page);
  await page.waitForTimeout(4000); // let entry toasts expire
  await shot('hud');

  // Motion: sprint forward, jump mid-run (mid-air if engine jumps).
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await page.waitForTimeout(900);
  await page.getByTestId('world-jump').click();
  await page.waitForTimeout(280);
  await shot('motion');
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await page.waitForTimeout(600);

  // Menu sheet: status + grid + toggles.
  await page.getByTestId('world-menu-btn').click();
  await page.waitForTimeout(500);
  await shot('menu');

  // City panel via quests fast-travel + contextual chip.
  await page.getByTestId('world-tab-quests').click();
  await page.getByTestId('world-travel-power-plains').click();
  await page.waitForTimeout(1200);
  await shot('city-chip');
  const chip = page.getByTestId('world-near');
  if (await chip.count()) {
    await chip.click();
    await page.waitForTimeout(500);
    await shot('city');
    await page.getByTestId('world-panel-close').click();
  }

  // Full map from the radar tap (GTA contract).
  await page.getByTestId('world-open-map').click();
  await page.waitForTimeout(1400);
  await shot('fullmap');
  await page.getByTestId('world-fullmap-close').click();
  await page.waitForTimeout(400);

  // Exam wave overlay (dev/test hook, answers still required).
  await openWorld(page, '?worldtest=exam');
  await page.waitForSelector('[data-testid="exam-wave"]', { timeout: 15000 });
  await page.waitForTimeout(600);
  await shot('exam');

  // Gate panel + monument view.
  await openWorld(page, '?worldtest=gate');
  await page.waitForSelector('[data-testid="world-gate-panel"]', { timeout: 15000 });
  await page.waitForTimeout(600);
  await shot('gate');
  await page.getByTestId('world-panel-close').click();
  await page.waitForTimeout(1500);
  await shot('gate-view');

  // Sea gate denial toast.
  await openWorld(page, '?worldtest=sea');
  await page.waitForFunction(() => document
    .querySelector('[data-testid="world-wrap"]')?.dataset.seaDenied === '1',
  undefined, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(400);
  await shot('sea');

  await page.close();
}
await browser.close();
server.kill('SIGKILL');
console.log('console/page errors:', errors.length ? errors : 'none');
