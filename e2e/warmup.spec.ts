import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// Annie's warm-up (Paul, Dec 8 2026): first in every new workout, editable in the builder, and her
// default for new workouts in Settings → Admin → Warm-up & stretches. Not on Fridays unless she says so.

test('warm-up: in every new workout, editable there; Settings sets the default, Friday only when on', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('start-4x2').click();
  const row = page.getByTestId('warmup-block');
  await expect(row).toContainText('To start');
  await expect(row).toContainText('Warm-up · 3:40');
  await expect(row).toContainText('8 moves × 0:20 · Break 1:00');

  // This workout only: move High Knees down one.
  await row.click();
  const dialog = page.getByRole('dialog');
  const names = dialog.getByTestId('routine-items').getByLabel('Item name');
  await expect(names.nth(0)).toHaveValue('High Knees');
  await dialog.getByTestId('item-down').first().click();
  await expect(names.nth(0)).toHaveValue('Bodyweight Squat');
  await expect(names.nth(1)).toHaveValue('High Knees');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(row).toContainText('Warm-up · 3:40');
  const fourByTwo = page.url();

  // Settings: no High Knees from now on, and the warm-up on Fridays too.
  await page.goto('/#/studio/settings/admin/routines');
  const wu = page.getByTestId('settings-admin-warmup');
  await expect(wu.getByTestId('warmup-save')).toBeDisabled();
  await wu.getByRole('button', { name: 'Delete High Knees' }).click();
  await expect(wu).toContainText('Warm-up · 3:20');
  await page.getByTestId('warmup-friday').check();
  await wu.getByTestId('warmup-save').click();
  await expect(wu).toContainText('Saved. New workouts start with this.');

  await page.goto('/#/studio');
  await page.getByTestId('template-friday').click();
  await expect(page.getByTestId('warmup-block')).toContainText('Warm-up · 3:20');
  await expect(page.getByTestId('warmup-block')).toContainText('7 moves × 0:20 · Break 1:00');
  await expect(page.getByTestId('closing-block')).toContainText('14 stretches × 0:30');

  // From scratch: the warm-up and the stretches too.
  await page.goto('/#/studio');
  await page.getByTestId('template-blank').click();
  await expect(page.getByTestId('warmup-block')).toContainText('Warm-up · 3:20');
  await expect(page.getByTestId('closing-block')).toContainText('14 stretches × 0:30');

  // The workout built before the change keeps its own warm-up.
  await page.goto(fourByTwo);
  await expect(page.getByTestId('warmup-block')).toContainText('Warm-up · 3:40');
});

test('Friday Circuit: no warm-up by default', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await expect(page.getByTestId('warmup-block')).toContainText('No warm-up');
  await expect(page.getByTestId('closing-block')).toContainText('14 stretches × 0:30');
});
