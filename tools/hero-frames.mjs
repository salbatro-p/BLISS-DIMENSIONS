import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn(process.env.HOME + '/workspace/math-universes/node_modules/.bin/vite',
  ['preview', '--port', '4178', '--strictPort'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ executablePath: exe,
  args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:4178/', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="title-screen"]');
await page.waitForTimeout(1500);
const t0 = Date.now();
await page.getByTestId('title-new-game').click();
for (const [label, wait] of [['0s',0],['05s',500],['1s',500],['2s',1000],['3s',1000]]) {
  if (wait) await page.waitForTimeout(wait);
  const state = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="world-canvas"]');
    return { loading: !!document.querySelector('[data-testid="world-loading"]'),
      heroReady: c?.getAttribute('data-hero-ready') ?? null,
      heroModel: c?.getAttribute('data-hero-model') ?? null,
      glb: c?.getAttribute('data-glb-models') ?? null,
      draw: c?.getAttribute('data-draw-calls') ?? null };
  });
  console.log(label, ((Date.now()-t0)/1000).toFixed(1)+'s', JSON.stringify(state));
  await page.screenshot({ path: `qa-screenshots/hero-frame-${label}-360x800.png` });
}
console.log('errors', errors.length ? errors : 'none');
await browser.close(); server.kill('SIGKILL');
