import { expect, test } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// Brand touches and empty states (Dec 2026): Annie's triangle mark on sign-in; friendly empty states with
// a small figure; one solid (forest) button per screen; labels and tappable pills look different.

test('sign-in shows Annie’s triangle mark', async ({ page }) => {
  await page.request.post('/api/dev/seed', { data: {} });
  await page.request.post('/api/auth/logout');
  await page.goto('/#/');
  const mark = page.locator('.signin img.annie-mark');
  await expect(mark).toBeVisible();
  await expect(mark).toHaveAttribute('src', '/brand/annie-mark.svg');
  expect(await mark.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
});

test('friendly empty states, each with a small figure: a week with nothing scheduled, offline', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/schedule');
  await page.getByTestId('view-week').click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next week' }).click();
  const empty = page.getByTestId('sched-empty');
  await expect(empty).toContainText('Nothing scheduled this week.');
  await expect(empty.locator('.empty-figure svg')).toBeVisible();

  await switchTo(page, 'maya');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
  await page.goto('/#/settings/offline');
  await expect(page.getByTestId('offline-count')).toHaveText('No workouts saved on this device yet.');
  await expect(page.getByTestId('offline-count').locator('.empty-figure')).toBeVisible();
});

test('one solid main button per Studio screen; information cards and set headers are light', async ({ page }) => {
  await signInAs(page, 'annie');
  const solid = () => page.locator('.btn.primary:visible, .chip-btn:visible, .info-card:visible, .sec-head:visible').evaluateAll((els) =>
    els.filter((el) => getComputedStyle(el).backgroundColor === 'rgb(31, 43, 29)').length);
  expect(await solid()).toBe(0); // Workouts home: Next up is a light card now
  await page.goto('/#/studio/exercises');
  await expect(page.getByTestId('pictures-card')).toBeVisible();
  expect(await solid()).toBe(1); // New move
  await page.goto('/#/studio');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  await expect(page.locator('.sec-head')).toHaveCount(1);
  expect(await solid()).toBe(1); // Preview & send (the set header is sage-soft)
  await page.getByTestId('timing-0').click();
  await page.getByRole('dialog').getByRole('button', { name: '30s' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  // A chosen (tappable) pill is a sage fill with a ring, never the main button's fill.
  expect(await page.getByTestId('timing-0').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgb(31, 43, 29)');
});

test('labels are quiet and status colours mean something', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/clients');
  const status = (who: string) => page.getByTestId('client-row').filter({ hasText: who }).getByTestId('client-status');
  const colors = async (who: string) => status(who).evaluate((el) => getComputedStyle(el).backgroundColor);
  const [joined, invited, expired] = [await colors('Maya Chen'), await colors('Dana Kim'), await colors('Chris Wu')];
  expect(new Set([joined, invited, expired]).size).toBe(3);
  expect(await status('Chris Wu').evaluate((el) => getComputedStyle(el).textTransform)).toBe('none');
});
