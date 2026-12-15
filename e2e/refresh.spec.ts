import { expect, test, type Browser, type Page } from '@playwright/test';
import { devLogin, signInAs } from './helpers';

// Refresh on Today (clients) and Schedule (trainers) (Luke, Dec 14 2026): a workout sent while the
// screen was open shows up after one tap, without closing the app.

async function annieElsewhere(browser: Browser, size: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport: size, baseURL: test.info().project.use.baseURL });
  const page = await ctx.newPage();
  await devLogin(page, 'annie'); // without resetting the demo
  return page;
}

/** Annie sends the example Friday Circuit to the class for today. */
async function sendFriday(annie: Page) {
  await annie.goto('/#/studio');
  await annie.getByTestId('template-friday').click();
  await annie.getByRole('dialog').getByTestId('example-friday').click();
  await annie.getByTestId('preview-publish').click();
  await annie.getByTestId('day-today').click();
  await annie.getByTestId('publish').click();
  await expect(annie.getByRole('link', { name: 'Run on TV' })).toBeVisible();
}

test('a client taps Refresh on Today and sees a workout sent while it was open', async ({ page, browser }) => {
  await signInAs(page, 'maya');
  const cards = page.getByTestId('workout-card').filter({ hasText: 'Friday Circuit' });
  const before = await cards.count();
  const annie = await annieElsewhere(browser, { width: 1280, height: 800 });
  await sendFriday(annie);
  await annie.context().close();

  await expect(cards).toHaveCount(before); // not until Refresh
  await page.getByTestId('refresh').click();
  await expect(page.getByTestId('refresh')).toContainText('Up to date');
  await expect(cards).toHaveCount(before + 1);
});

test('a trainer taps Refresh on Schedule and sees a workout sent from another device', async ({ page, browser }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/schedule');
  await page.getByTestId('view-week').click();
  const items = page.getByText(/Friday Circuit/);
  const before = await items.count();
  const other = await annieElsewhere(browser, page.viewportSize()!);
  await sendFriday(other);
  await other.context().close();

  await expect(items).toHaveCount(before);
  await page.getByTestId('refresh').click();
  await expect(page.getByTestId('refresh')).toContainText('Up to date');
  await expect(items).toHaveCount(before + 1);
});
