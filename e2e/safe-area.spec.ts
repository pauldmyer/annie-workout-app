import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers';

// The Home Screen app on an iPhone runs under a dark status bar (index.html: black-translucent), so every
// screen must start below it. Browsers here have no notch, so this sets the app's --safe-top to an
// iPhone 13's 47 px, as env(safe-area-inset-top) would, and checks nothing starts underneath.
const INSET = 47;
async function iphoneNotch(page: Page) {
  // The dev-only "View as" bar is hidden, as in the real app, so it can't push things down for us.
  await page.addStyleTag({ content: `:root { --safe-top: ${INSET}px !important; } .proto-bar { display: none !important; }` });
}
/** The dark strip behind the status bar is there, and the screen's first thing starts below it. */
async function startsBelowStatusBar(page: Page, first: string) {
  await iphoneNotch(page);
  const strip = await page.locator('.app').evaluate((el) => {
    const s = getComputedStyle(el, '::before');
    return { height: s.height, position: s.position, background: s.backgroundColor };
  });
  expect(strip).toEqual({ height: `${INSET}px`, position: 'fixed', background: 'rgb(31, 43, 29)' });
  const top = (await page.locator(first).first().boundingBox())!.y;
  expect(top, `${first} starts below the status bar`).toBeGreaterThanOrEqual(INSET);
}

test('client screens start below the iPhone status bar: Today, the workout, the timer, sign-in', async ({ page }) => {
  await signInAs(page, 'maya');
  await startsBelowStatusBar(page, '.client-head');

  await page.getByRole('link', { name: 'See the moves' }).first().click();
  await startsBelowStatusBar(page, '.client-head');

  await page.goto('/#/today');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await startsBelowStatusBar(page, '.pl-top');

  await page.goto('/#/today');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByTestId('email')).toBeVisible();
  await startsBelowStatusBar(page, '.signin');
});

test('Studio screens and sheets start below the iPhone status bar', async ({ page }) => {
  await signInAs(page, 'annie');
  await startsBelowStatusBar(page, '.page');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click(); // the builder (the old "Published → Edit" link moved to Schedule)
  await startsBelowStatusBar(page, '.editor-bar');
  await page.getByTestId('move-row').first().click();
  await expect(page.locator('.sheet')).toBeVisible();
  expect((await page.locator('.sheet').boundingBox())!.y).toBeGreaterThanOrEqual(INSET);
  await page.goto('/#/studio/schedule');
  await startsBelowStatusBar(page, '.page');
});
