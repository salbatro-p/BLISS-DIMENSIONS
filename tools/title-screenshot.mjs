import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

/**
 * Visual QA for the v2.3 title flow: title (fresh + with Continue),
 * settings, how-to-play, credits, Arabic title, world loading splash.
 * Run after `npm run build`.
 */
const exe = process.env.HOME
  + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn(
  process.env.HOME + '/workspace/math-universes/node_modules/.bin/vite',
  ['preview', '--port', '4177', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
mkdirSync('qa-screenshots', { recursive: true });

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'],
});
const errors = [];

for (const [name, width, height] of [['360x800', 360, 800], ['720x1600', 720, 1600]]) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${name}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  const shot = async (label) => {
    await page.screenshot({
      path: `qa-screenshots/${label}-${name}.png`, timeout: 60000,
    });
  };

  await page.goto('http://localhost:4177/', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="title-screen"]');
  await page.waitForTimeout(1400); // vista + menu entrance settle
  const continueFresh = await page.getByTestId('title-continue').count();
  console.log(`${name} fresh-save Continue buttons:`, continueFresh);
  await shot('title');

  await page.getByTestId('title-settings').click();
  await page.waitForSelector('[data-testid="settings-panel"]');
  await page.waitForTimeout(450);
  await shot('title-settings');
  await page.getByTestId('title-panel-close').click();

  await page.getByTestId('title-howto').click();
  await page.waitForSelector('[data-testid="howto-panel"]');
  await page.waitForTimeout(450);
  await shot('title-howto');
  await page.getByTestId('title-panel-close').click();

  await page.getByTestId('title-credits').click();
  await page.waitForSelector('[data-testid="title-panel-credits"]');
  await page.waitForTimeout(450);
  await shot('title-credits');
  await page.getByTestId('title-panel-close').click();

  // New Game -> loading splash -> world -> back to title -> Continue.
  await page.getByTestId('title-new-game').click();
  await page.waitForSelector('[data-testid="world-loading"]', { timeout: 20000 })
    .catch(() => {});
  await shot('world-loading');
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="world-canvas"]');
    return c instanceof HTMLElement && c.dataset.heroReady === '1'
      && c.dataset.heroModel === 'glb';
  }, undefined, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const heroModel = await page.evaluate(() =>
    document.querySelector('[data-testid="world-canvas"]')
      ?.getAttribute('data-hero-model'));
  console.log(`${name} hero model after loading:`, heroModel);
  await shot('world-after-loading');
  await page.getByTestId('world-back').click();
  await page.waitForSelector('[data-testid="title-continue"]');
  await page.waitForTimeout(900);
  await shot('title-continue');

  // Arabic title via settings language pick.
  await page.getByTestId('title-settings').click();
  await page.getByTestId('settings-lang-ar').click();
  await page.waitForTimeout(400);
  await shot('title-settings-ar');
  await page.getByTestId('title-panel-close').click();
  await page.waitForTimeout(700);
  await shot('title-ar');

  await context.close();
}
await browser.close();
server.kill('SIGKILL');
console.log('console/page errors:', errors.length ? errors : 'none');
