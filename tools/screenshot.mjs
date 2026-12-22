import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const server = spawn('npx', ['vite', 'preview', '--port', '4173'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
mkdirSync('qa-screenshots', { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const errors = [];
for (const [name, width, height] of [['360x800', 360, 800], ['720x1600', 720, 1600]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await page.goto('http://localhost:4173', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `qa-screenshots/home-${name}.png` });
  // Storm mode
  await page.locator('.mode-storm').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `qa-screenshots/storm-method-${name}.png` });
  const method = page.locator('[data-testid="method-option"]').first();
  if (await method.count()) { await method.click(); await page.waitForTimeout(900); }
  await page.screenshot({ path: `qa-screenshots/storm-${name}.png` });
  const choice = page.locator('.choice').first();
  if (await choice.count()) { await choice.click(); await page.waitForTimeout(500); }
  await page.screenshot({ path: `qa-screenshots/storm-feedback-${name}.png` });
  await page.locator('.icon-btn').first().click();
  await page.waitForTimeout(400);
  // Chain Reaction map + arena
  await page.locator('.mode-chain').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `qa-screenshots/chain-map-${name}.png` });
  await page.getByTestId('chain-start').click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `qa-screenshots/chain-title-${name}.png` });
  await page.getByTestId('game-title').click();
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `qa-screenshots/chain-orbit-${name}.png` });
  await page.locator('.icon-btn').first().click();
  await page.waitForTimeout(400);
  // Grader mode
  await page.locator('.mode-grader').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `qa-screenshots/grader-${name}.png` });
  await page.locator('.icon-btn').first().click();
  await page.waitForTimeout(300);
  // Boss board
  await page.locator('.mode-boss').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `qa-screenshots/boss-${name}.png` });
  await page.locator('.icon-btn').first().click();
  await page.waitForTimeout(400);
  // 3D world HUD (power/sea/compass/minimap) over the live world
  await page.locator('.mode-world').click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `qa-screenshots/world-hud-${name}.png` });
  await page.locator('.icon-btn').first().click();
  await page.waitForTimeout(400);
  // Arabic RTL home
  await page.locator('.lang-btn').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `qa-screenshots/boss-ar-${name}.png` });
  await page.close();
}
await browser.close();
server.kill();
console.log('console/page errors:', errors.length ? errors : 'none');
