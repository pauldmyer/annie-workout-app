import { expect, test } from '@playwright/test';
import { recordCues, signInAs, switchTo } from './helpers';

// Annie's warm-up (Paul, Dec 8 2026): first in every new workout, editable in the builder, and her
// default for new workouts in Settings → Admin → Warm-up & stretches. On Fridays too (Paul, Dec 11 2026),
// unless "Friday Circuits too" is switched off.

test('warm-up: in every new workout, editable there; Settings sets the default, Fridays included', async ({ page }) => {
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

  // Settings: no High Knees from now on (Fridays already have the warm-up).
  await page.goto('/#/studio/settings/admin/routines');
  const wu = page.getByTestId('settings-admin-warmup');
  await expect(wu.getByTestId('warmup-save')).toBeDisabled();
  await wu.getByRole('button', { name: 'Delete High Knees' }).click();
  await expect(wu).toContainText('Warm-up · 3:20');
  await expect(page.getByTestId('warmup-friday')).toBeChecked(); // the default since Dec 11 2026
  await wu.getByTestId('warmup-save').click();
  await expect(wu).toContainText('Saved. New workouts start with this.');

  await page.goto('/#/studio');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('start-friday').click();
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

test('Friday Circuit: the warm-up by default; "Friday Circuits too" off leaves it out', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('start-friday').click();
  await expect(page.getByTestId('warmup-block')).toContainText('Warm-up · 3:40');
  await expect(page.getByTestId('closing-block')).toContainText('14 stretches × 0:30');
  await page.goto('/#/studio/settings/admin/routines');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/settings') && r.request().method() === 'PUT' && r.ok());
  await page.getByTestId('warmup-friday').uncheck(); // saves straight away
  await saved;
  await page.goto('/#/studio');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('start-friday').click();
  await expect(page.getByTestId('warmup-block')).toContainText('No warm-up');
});

test('a workout that opens with the warm-up: "Starting warm-up in ten seconds.", then the first warm-up move', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Back, Biceps & Legs' }).getByTestId('start').click();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('phase')).toHaveText('Starting warm-up in');
  await expect(page.getByTestId('clock')).toHaveAccessibleName(/^Starting warm-up in \d+$/);
  await page.clock.runFor(300);
  expect(await rec.assetKeys()).toEqual(expect.arrayContaining(['startingWarmupIn', 'start:High Knees']));
  await expect.poll(rec.cues).toEqual(['startingWarmupIn']);
  await page.clock.runFor(10_000); // the 10 s count, from the tap
  await expect(page.getByTestId('phase')).toHaveText('Warm-up');
  await expect(page.getByTestId('move')).toHaveText('High Knees');
  await page.clock.runFor(600);
  await expect.poll(rec.cues).toEqual(['startingWarmupIn', 'start:High Knees']);
});
