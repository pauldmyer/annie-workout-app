import { expect, test, type Page } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

const notFound = async (page: Page) => {
  await expect(page.getByRole('heading', { name: 'Workout not found' })).toBeVisible();
  return (await page.locator('main').innerText()).trim();
};

// R1–R3: a client sees the class workout and their own; nothing of anyone else's,
// not on Today, not by a typed-in link, not in the Studio.
test('client isolation', async ({ page }) => {
  await signInAs(page, 'maya');
  const mine = page.getByTestId('workout-card').filter({ hasText: 'Hotel gym' });
  await expect(mine).toBeVisible();
  const href = await mine.getByTestId('start').getAttribute('href');
  const mayaPub = href!.split('/').pop()!;

  await switchTo(page, 'jordan');
  await page.goto('/#/today');
  await expect(page.getByText('Hi, Jordan')).toBeVisible();
  await expect(page.getByTestId('workout-card').first()).toContainText('Upper Back, Shoulders & Legs');
  await expect(page.getByText('Hotel gym')).toHaveCount(0);
  await expect(page.getByText('Just for you')).toHaveCount(0);

  // "Not yours" looks exactly like "doesn't exist".
  await page.goto(`/#/workout/${mayaPub}`);
  const notYours = await notFound(page);
  await page.goto('/#/workout/pub_does_not_exist');
  expect(await notFound(page)).toBe(notYours);
  await page.goto(`/#/play/${mayaPub}`);
  await notFound(page);
  await page.goto(`/#/tv/${mayaPub}`);
  await notFound(page);

  for (const path of ['/#/studio', '/#/studio/exercises', '/#/studio/clients', '/#/studio/w/anything', '/#/studio/w/anything/publish']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'This page isn’t available' })).toBeVisible();
  }
});
