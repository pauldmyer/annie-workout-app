import { expect, test, type Page } from '@playwright/test';
import { LEAD_IN_MS, signInAs, switchTo } from './helpers';

// Dark mode (Dec 2026): Light by default (Luke, Dec 8 2026); Settings → Display → Appearance can choose
// Dark or Match device settings on this device. The status bar strip and the browser's theme-color follow; the timer
// keeps its own colors. (Contrast in both themes: e2e/a11y.spec.ts.)

const bg = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);
const themeColor = (page: Page) => page.locator('meta[name="theme-color"]').getAttribute('content');

test('Dark: every main screen is dark; the timer keeps its look', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', '"dark"'));
  await signInAs(page, 'annie');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await themeColor(page)).toBe('#0b110a');
  expect(await bg(page, 'body')).toBe('rgb(18, 26, 17)');
  expect(await page.locator('.app').evaluate((el) => getComputedStyle(el, '::before').backgroundColor)).toBe('rgb(11, 17, 10)'); // status bar strip
  for (const path of ['/#/studio', '/#/studio/schedule', '/#/studio/exercises', '/#/studio/clients', '/#/studio/settings']) {
    await page.goto(path);
    await expect(page.locator('.page').first()).toBeVisible();
    expect(await bg(page, '.studio-nav')).toBe('rgb(26, 36, 24)'); // dark surfaces, not white
    expect(await page.locator('h1').first().evaluate((el) => getComputedStyle(el).color)).toBe('rgb(232, 239, 228)'); // light text
  }
  await page.goto('/#/studio');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  expect(await bg(page, '.sec-card')).toBe('rgb(26, 36, 24)');
  expect(await bg(page, '.thumb.art')).toBe('rgb(34, 48, 31)'); // pictures sit on a dark tile, drawn light
  // The main button: a light sage fill with dark text.
  const cta = page.getByTestId('preview-publish');
  expect(await cta.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(['rgb(207, 226, 198)', 'rgb(20, 32, 18)']);

  // A client's Today, and the timer: the timer's forest work field and pale rest field, as in light mode.
  await page.clock.install();
  await switchTo(page, 'maya');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
  expect(await bg(page, '[data-testid="workout-card"]')).not.toBe('rgb(255, 255, 255)');
  await page.getByTestId('start').first().click();
  await expect.poll(() => bg(page, '.player')).toBe('rgb(31, 43, 29)');
  await page.getByTestId('pl-start').click();
  await page.clock.runFor(LEAD_IN_MS + 46_000);
  await expect(page.getByTestId('phase')).toHaveText('Rest');
  await expect.poll(() => bg(page, '.player')).toBe('rgb(217, 230, 211)'); // after its short fade
  expect(await page.getByTestId('move').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(31, 43, 29)');
});

test('Settings → Display → Appearance: Light (the default, even on a phone in dark mode), Dark or Match device settings', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await signInAs(page, 'maya');
  await page.goto('/#/settings/display');
  await expect(page.getByTestId('settings-theme-light')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await themeColor(page)).toBe('#1f2b1d');
  await page.getByTestId('settings-theme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark'); // kept on this device
  await page.getByTestId('settings-theme-light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByTestId('settings-theme-auto').click(); // Match device settings
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' }); // the phone switches at sunrise: Automatic follows, no reload
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByTestId('settings-theme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('settings-link-display')).toContainText('Dark · Large text');
});
