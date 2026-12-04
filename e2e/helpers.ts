import { expect, type Page } from '@playwright/test';

// Who a test acts as. Every spec signs in through here, so the specs don't care how
// signing in works (prototype "View as" bar today, the dev-only login helper later).
export type Who = 'annie' | 'maya' | 'jordan';

const CLIENT_IDS: Record<Exclude<Who, 'annie'>, string> = { maya: 'c_maya', jordan: 'c_jordan' };

/** Fresh seed data, signed in as `who`, landing on their home screen. */
export async function signInAs(page: Page, who: Who) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/#/');
  if (who === 'annie') {
    await page.goto('/#/studio');
    await expect(page.getByRole('heading', { name: 'Workouts' })).toBeVisible();
    return;
  }
  await page.getByRole('region', { name: 'Prototype controls' }).locator('select').selectOption(CLIENT_IDS[who]);
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
}

/** Switch to another person in the same browser (prototype only needs the bar). */
export async function switchTo(page: Page, who: Who) {
  const select = page.getByRole('region', { name: 'Prototype controls' }).locator('select');
  await select.selectOption(who === 'annie' ? 'trainer' : CLIENT_IDS[who]);
}

/** Counts real taps so the "copy, swap two, publish in 9 taps" claim stays honest. */
export function tapCounter() {
  let n = 0;
  return {
    async tap(locator: ReturnType<Page['locator']>) {
      n++;
      await locator.click();
    },
    get count() { return n; },
  };
}

/** A picker row by Annie's exact move name. */
export function pickRow(scope: Page | ReturnType<Page['locator']>, name: string) {
  const page = 'page' in scope ? scope.page() : scope;
  return scope.getByTestId('pick-row').filter({ has: page.locator('strong').getByText(name, { exact: true }) });
}
