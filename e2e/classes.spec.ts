import { expect, test } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// R7 (Dec 9 2026): Annie runs a 6 am and a 7 am class. On Clients she names them, picks who's in each, and sends
// a workout to one class or both. Clients see only their own classes' workouts.
test('two classes: set them up, send a workout to just one, and only its people see it', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/clients'); // Classes are set up on the Clients page
  await page.getByTestId('jump-classes').click();
  await expect(page.getByTestId('settings-classes')).toBeInViewport();

  // Not set up yet: one class with everyone in it.
  await expect(page.getByTestId('classes-not-set')).toBeVisible();
  const cards = page.getByTestId('class-card');
  await expect(cards).toHaveCount(1);
  await expect(cards.first().getByLabel('Jordan Ellis')).toBeChecked();

  // 6 am: everyone but Jordan. 7 am: just Jordan.
  await cards.first().getByTestId('class-name').fill('6 am class');
  await cards.first().getByTestId('class-time-each').fill('06:00');
  await cards.first().getByLabel('Jordan Ellis').uncheck();
  await page.getByTestId('class-add').click();
  await expect(page.getByTestId('classes-save')).toBeDisabled(); // the new class has no name yet
  await cards.nth(1).getByTestId('class-name').fill('7 am class');
  await cards.nth(1).getByTestId('class-time-each').fill('07:00');
  await cards.nth(1).getByLabel('Jordan Ellis').check();
  await page.getByTestId('classes-save').click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await expect(page.getByTestId('classes-not-set')).toHaveCount(0);
  // Each client shows their classes.
  const row = (name: string) => page.getByTestId('client-row').filter({ hasText: name }).getByTestId('client-classes');
  await expect(row('Jordan Ellis')).toHaveText('7 am class');
  await expect(row('Maya Chen')).toHaveText('6 am class');

  // Send a workout to the 7 am class only, for today.
  await page.goto('/#/studio');
  await page.getByTestId('template-4x2').click();
  await page.getByTestId('example-4x2').click();
  await page.getByLabel('Workout title').fill('Seven Only');
  await page.getByTestId('preview-publish').click();
  const chips = page.getByTestId('class-chip');
  await expect(chips).toHaveText(['6 am class · 6:00 am', '7 am class · 7:00 am']);
  await expect(page.getByTestId('confirm-line')).toContainText('6 am class & 7 am class will see Seven Only');
  await chips.first().click(); // untick 6 am
  await expect(chips.first()).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('day-today').click();
  await expect(page.getByTestId('confirm-line')).toContainText('7 am class will see Seven Only');
  await expect(page.getByTestId('publish')).toContainText('Send to 7 am class');
  await page.getByTestId('publish').click();
  await expect(page.getByRole('status')).toContainText('7 am class');

  // Jordan (7 am) sees it; Maya (6 am) doesn't.
  await switchTo(page, 'jordan');
  await expect(page.getByText('Seven Only').first()).toBeVisible();
  await switchTo(page, 'maya');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
  await expect(page.getByText('Seven Only')).toHaveCount(0);
});
