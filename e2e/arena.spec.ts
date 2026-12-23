import { expect, test } from '@playwright/test';

/** Play one method+solve round: pick a method, then answer somehow. */
async function playRound(page: import('@playwright/test').Page) {
  await expect(page.getByTestId('method-phase')).toBeVisible();
  await page.getByTestId('method-option').first().click();
  await expect(page.getByTestId('problem-card')).toBeVisible({ timeout: 5000 });
  const choices = page.getByTestId('choice');
  if (await choices.count()) {
    // First pick may trigger hint+retry; keep picking until feedback.
    for (let i = 0; i < 4; i++) {
      if (await page.getByTestId('feedback').count()) break;
      const enabled = page.locator('[data-testid="choice"]:not([disabled])');
      if (await enabled.count()) await enabled.first().click();
      await page.waitForTimeout(150);
    }
  } else {
    await page.getByTestId('answer-input').fill('0');
    await page.getByTestId('check-button').click();
    await page.waitForTimeout(200);
    if (await page.getByTestId('hint').count()) {
      await page.getByTestId('answer-input').fill('1');
      await page.getByTestId('check-button').click();
    }
  }
  await expect(page.getByTestId('feedback')).toBeVisible({ timeout: 5000 });
  await page.getByTestId('next-button').click();
}

test('daily session: full 10-question loop with summary', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('title-modes').click();
  await page.locator('.mode-daily').click();
  for (let round = 0; round < 10; round++) {
    await playRound(page);
  }
  await expect(page.getByTestId('daily-end')).toBeVisible();
  await expect(page.getByTestId('score')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/e2e-daily-end.png' });
});

test('arabic RTL: dir flips and no horizontal overflow at 360x800', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('title-settings').click();
  await page.getByTestId('settings-lang-ar').click();
  await page.getByTestId('title-panel-close').click();
  await expect(page.locator('.app')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('title-modes').click();
  await page.locator('.mode-storm').click();
  await expect(page.getByTestId('method-phase')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'qa-screenshots/e2e-arabic-rtl.png' });
});

test('storm timer timeout via clock mocking', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByTestId('title-modes').click();
  await page.locator('.mode-storm').click();
  await expect(page.getByTestId('method-phase')).toBeVisible();
  // Method phase times out after 5s -> solve phase appears.
  await page.clock.fastForward(6000);
  await expect(page.getByTestId('problem-card')).toBeVisible({ timeout: 5000 });
  // Storm deadline (90s) expires -> end screen.
  await page.clock.fastForward(95000);
  await expect(page.getByTestId('storm-end')).toBeVisible({ timeout: 5000 });
});

test('grader: all-steps-valid option exists', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('title-modes').click();
  await page.locator('.mode-grader').click();
  await expect(page.getByTestId('all-valid')).toBeVisible();
  await page.getByTestId('all-valid').click();
  await expect(page.getByTestId('feedback')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/e2e-grader.png' });
});

/**
 * Click that tolerates the element unmounting mid-click (phase transitions
 * replace the whole game screen, e.g. orbit -> draft; in slower CI the node
 * detaches between the loop's existence check and the click, and a default
 * click then retries until the 90s test timeout). Short timeout + swallow:
 * the caller's loop re-checks state and retries or moves on. Assertions
 * after the loop still prove the flow completed.
 */
async function safeClick(locator: import('@playwright/test').Locator) {
  await locator.click({ force: true, timeout: 1500 }).catch(() => undefined);
}

test('chain reaction: map → orbit chain → draft → arena (no MCQ)', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('title-modes').click();
  await page.locator('.mode-chain').click();
  await expect(page.getByTestId('chain-map')).toBeVisible();
  await expect(page.getByTestId('chain-album')).toBeVisible();
  await expect(page.getByTestId('chain-missions')).toBeVisible();
  await page.getByTestId('chain-start').click();
  await expect(page.getByTestId('game-title')).toBeVisible();
  await page.getByTestId('game-title').click();
  await expect(page.getByTestId('chain-orbit')).toBeVisible();
  // Orbit wave: 8 tangent-release passes. Tap repeatedly (timing game);
  // at gate nodes, assemble the cast from tiles (production).
  for (let step = 0; step < 220; step++) {
    if (await page.getByTestId('chain-draft').count()) break;
    if (await page.getByTestId('gate-panel').count()) {
      const tiles = page.getByTestId('cast-tile');
      const n = await tiles.count();
      if (n) await safeClick(tiles.nth(step % n));
    } else {
      await safeClick(page.getByTestId('chain-orbit'));
    }
    await page.waitForTimeout(240);
  }
  await expect(page.getByTestId('chain-draft')).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: 'qa-screenshots/e2e-chain-draft.png' });
  await page.getByTestId('draft-claim').click();
  await expect(page.getByTestId('game-title')).toBeVisible();
  await page.getByTestId('game-title').click();
  await expect(page.getByTestId('chain-arena')).toBeVisible();
  const score = await page.getByTestId('score').textContent();
  expect(Number(score)).toBeGreaterThan(0);
  // Arena cast: worked-example demo first (zero-knowledge path), then tiles.
  const enemy = page.getByTestId('chain-enemy').first();
  await expect(enemy).toBeVisible({ timeout: 15000 });
  await safeClick(enemy);
  await expect(page.getByTestId('cast-panel')).toBeVisible();
  if (await page.getByTestId('worked-demo').count()) {
    await page.getByTestId('demo-done').click();
  }
  for (let tap = 0; tap < 16; tap++) {
    if (!(await page.getByTestId('cast-panel').count())) break;
    const tiles = page.getByTestId('cast-tile');
    const n = await tiles.count();
    if (!n) break;
    await safeClick(tiles.nth(tap % n));
    await page.waitForTimeout(110);
  }
  await expect(page.getByTestId('cast-panel')).toHaveCount(0, { timeout: 5000 });
});

test('chain reaction arabic RTL: map + orbit no overflow', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('title-settings').click();
  await page.getByTestId('settings-lang-ar').click();
  await page.getByTestId('title-panel-close').click();
  await page.getByTestId('title-modes').click();
  await page.locator('.mode-chain').click();
  await expect(page.getByTestId('chain-map')).toBeVisible();
  await page.getByTestId('chain-start').click();
  await page.getByTestId('game-title').click();
  await expect(page.getByTestId('chain-orbit')).toBeVisible();
  await expect(page.getByTestId('orbit-next')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'qa-screenshots/e2e-chain-arabic.png' });
});
