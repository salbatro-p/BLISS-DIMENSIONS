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
  await page.getByTestId('lang-toggle').click();
  await expect(page.locator('.app')).toHaveAttribute('dir', 'rtl');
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
  await page.locator('.mode-grader').click();
  await expect(page.getByTestId('all-valid')).toBeVisible();
  await page.getByTestId('all-valid').click();
  await expect(page.getByTestId('feedback')).toBeVisible();
  await page.screenshot({ path: 'qa-screenshots/e2e-grader.png' });
});
