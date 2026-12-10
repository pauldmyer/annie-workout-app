import { expect, test, type Page } from '@playwright/test';
import { pickRow, signInAs } from './helpers';

// The builder's second pass (Luke, Dec 10 2026), on the iPhone and the laptop alike:
//   favourites and recent moves in the picker · Save as my template · Duplicate set.
// docs/acceptance-tests.md → S22–S24.

const noSideways = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

/** A row on Exercises by Annie's exact name (its star sits beside it). */
const bankItem = (page: Page, name: string) => page.locator('.pick-item').filter({ has: page.getByTestId('bank-row').locator('strong').getByText(name, { exact: true }) });

test('favourites: starred in Exercises or the picker, kept on the server, first in the picker', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByLabel('Search exercises').fill('goblet squat');
  const goblet = bankItem(page, 'Goblet Squat');
  await expect(goblet.getByTestId('fav-star')).toHaveAttribute('aria-pressed', 'false');
  await goblet.getByTestId('fav-star').click();
  await expect(goblet.getByTestId('fav-star')).toHaveAttribute('aria-pressed', 'true');
  // On the server, with the move: a reload (or another device) still has it.
  await expect.poll(async () => ((await (await page.request.get('/api/exercises')).json()) as { id: string; favourite?: boolean }[]).find((e) => e.id === 'goblet-squat')?.favourite).toBe(true);
  await page.reload();
  await page.getByLabel('Search exercises').fill('goblet squat');
  await expect(bankItem(page, 'Goblet Squat').getByTestId('fav-star')).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/#/studio');
  await page.getByTestId('template-blank').click();
  await page.getByTestId('add-0').click();
  const dialog = page.getByRole('dialog', { name: 'Add to Set 1' });
  const favs = dialog.getByTestId('pick-favourites');
  await expect(favs.getByTestId('pick-fav')).toHaveText([/Goblet Squat/]);
  await expect(dialog.locator('.pick-head')).toHaveText(['Favourites', 'Recent', 'All moves']);
  await noSideways(page);

  // Star one in the picker's full list: it joins Favourites (in name order).
  await pickRow(dialog, 'Deadlift').locator('..').getByTestId('fav-star').click();
  await expect(favs.getByTestId('pick-fav').locator('strong')).toHaveText(['Deadlift', 'Goblet Squat']);

  // Multi-pick and tap order as before, across the lists: a pick shows in every list the move is in.
  await favs.getByTestId('pick-fav').filter({ hasText: 'Goblet Squat' }).click();
  await pickRow(dialog, 'Arnold Press').click();
  await favs.getByTestId('pick-fav').filter({ hasText: 'Deadlift' }).click();
  await expect(pickRow(dialog, 'Goblet Squat').locator('.order-dot')).toHaveText('1');
  await expect(favs.getByTestId('pick-fav').filter({ hasText: 'Deadlift' }).locator('.order-dot')).toHaveText('3');
  await expect(dialog.getByLabel('Selected, in order').locator('.picked-chip')).toHaveText(['1Goblet Squat', '2Arnold Press', '3Deadlift']);

  // A search covers everything, in one list.
  await dialog.getByLabel('Search exercises').fill('goblet');
  await expect(dialog.getByTestId('pick-favourites')).toBeHidden();
  await expect(dialog.getByTestId('pick-recent')).toBeHidden();
  await expect(dialog.getByTestId('pick-row').first()).toContainText('Goblet Squat');
  await dialog.getByLabel('Search exercises').fill('');

  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('section-0').getByTestId('move-row').locator('strong')).toHaveText(['Goblet Squat', 'Arnold Press', 'Deadlift']);

  // Un-star: it leaves Favourites.
  await page.getByTestId('add-0').click();
  await page.getByTestId('pick-favourites').locator('.pick-item').filter({ hasText: 'Deadlift' }).getByTestId('fav-star').click();
  await expect(page.getByTestId('pick-favourites').getByTestId('pick-fav').locator('strong')).toHaveText(['Goblet Squat']);
});

test('recent: the moves from her latest workouts, newest first, worked out from her drafts', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-blank').click();
  await page.getByTestId('add-0').click();
  let dialog = page.getByRole('dialog', { name: 'Add to Set 1' });
  // Seeded sent workouts already give her a Recent list (about 12, never her favourites).
  await expect(dialog.getByTestId('pick-recent-row')).toHaveCount(12);
  for (const n of ['Wall Sit', 'Bird Dog', 'Russian Twist']) await pickRow(dialog, n).click();
  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('section-0').getByTestId('move-row')).toHaveCount(3);
  await expect(page.getByTestId('save-status')).toHaveText('saved');

  // The next workout: those three come first, in the order they're in that workout.
  await page.goto('/#/studio');
  await page.getByTestId('template-3x3').click();
  await page.getByTestId('start-3x3').click();
  await page.getByTestId('add-0').click();
  dialog = page.getByRole('dialog', { name: 'Add to Set 1' });
  await expect(dialog.getByTestId('pick-recent-row').locator('strong').first()).toHaveText('Wall Sit');
  await expect(dialog.getByTestId('pick-recent-row').locator('strong').nth(1)).toHaveText('Bird Dog');
  await expect(dialog.getByTestId('pick-recent-row').locator('strong').nth(2)).toHaveText('Russian Twist');
  // Picking from Recent adds it like any other row.
  await dialog.getByTestId('pick-recent-row').first().click();
  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('section-0').getByTestId('move-row')).toHaveText([/Wall Sit/]);
});

test('Save as my template: the structure on Build, a new draft each time, rename, delete with Undo', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click();
  await page.getByTestId('example-4x2').click();
  const totalTime = await page.getByTestId('total-time').textContent();

  await page.getByTestId('editor-menu').click();
  await page.getByTestId('save-as-template').click();
  await expect(page.getByTestId('template-name')).toHaveValue('Back, Biceps & Legs'); // the workout's title
  await page.getByTestId('template-name').fill('Back day');
  await page.getByTestId('template-save').click();
  await expect(page.getByTestId('toast')).toContainText('Saved “Back day” to your templates');

  await page.goto('/#/studio');
  const tile = page.getByTestId('my-template');
  await expect(tile).toHaveCount(1);
  await expect(tile).toContainText('Back day');
  await expect(tile).toContainText('54 min'); // as the built-in tiles say it
  await expect(tile).toContainText('4 sets · 16 moves');
  await noSideways(page);

  // Tapping it starts a new draft, a copy: the same sets and time, named after the template.
  await tile.click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Back day');
  await expect(page.getByTestId('total-time')).toHaveText(totalTime!);
  await expect(page.locator('.origin')).toHaveText('Started from your template “Back day”');
  // Editing that draft never changes the template.
  await page.getByTestId('section-0').getByTestId('move-row').first().click();
  await page.getByTestId('move-remove').click();
  await expect(page.getByTestId('section-0').getByTestId('move-row')).toHaveCount(3);
  await page.goto('/#/studio');
  await expect(tile).toContainText('4 sets · 16 moves');
  await expect(page.getByTestId('draft-row')).toHaveCount(2); // the original and the copy

  // Rename (kept on the server).
  await page.getByTestId('my-template-menu').click();
  await page.getByTestId('my-template-rename').fill('Back & biceps');
  await page.getByTestId('my-template-rename-save').click();
  await expect(tile).toContainText('Back & biceps');
  await page.reload();
  await expect(page.getByTestId('my-template')).toContainText('Back & biceps');

  // Delete, then Undo puts it back; it's in the backup.
  await page.getByTestId('my-template-menu').click();
  await page.getByTestId('my-template-delete').click();
  await expect(page.getByTestId('toast')).toContainText('Deleted “Back & biceps”');
  await expect(page.getByTestId('my-template')).toHaveCount(0);
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('my-template')).toContainText('Back & biceps');
  await expect.poll(async () => ((await (await page.request.get('/api/export')).json()) as { templates: { name: string }[] }).templates.map((t) => t.name)).toEqual(['Back & biceps']);

  // Deleted for good: the drafts made from it stay.
  await page.getByTestId('my-template-menu').click();
  await page.getByTestId('my-template-delete').click();
  await expect(page.getByTestId('no-my-templates')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('my-template')).toHaveCount(0);
  await expect(page.getByTestId('draft-row')).toHaveCount(2);
});

test('Duplicate set: a copy right after it, opened, numbered in order, with Undo; the limits hold', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click();
  await page.getByTestId('example-4x2').click();
  const before = await page.getByTestId('total-time').textContent();
  const names = () => page.locator('.sec-card').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));

  await page.getByTestId('set-menu-0').click();
  await page.getByTestId('set-duplicate').click();
  await expect(page.getByTestId('toast')).toContainText('Duplicated Set 1');
  await expect(page.locator('.sec-card')).toHaveCount(5);
  expect(await names()).toEqual(['Set 1', 'Set 2', 'Set 3', 'Set 4', 'Set 5']);
  // The copy is open, with the same moves.
  const copy = page.getByTestId('section-1');
  await expect(copy.getByTestId('add-1')).toBeVisible();
  await expect(copy.getByTestId('move-row').locator('strong')).toHaveText(await page.getByTestId('section-0').getByTestId('move-row').locator('strong').allTextContents());
  await expect(page.getByTestId('total-time')).not.toHaveText(before!);
  await noSideways(page);

  await page.getByTestId('undo').click();
  await expect(page.locator('.sec-card')).toHaveCount(4);
  expect(await names()).toEqual(['Set 1', 'Set 2', 'Set 3', 'Set 4']);
  await expect(page.getByTestId('total-time')).toHaveText(before!);

  // Delete lives in the same menu, still with Undo.
  await page.getByTestId('set-menu-0').click();
  await page.getByTestId('set-delete').click();
  await expect(page.locator('.sec-card')).toHaveCount(3);
  await page.getByTestId('undo').click();
  await expect(page.locator('.sec-card')).toHaveCount(4);

  // The Friday Circuit has one circuit of stations: it can't be copied.
  await page.goto('/#/studio');
  await page.getByTestId('template-friday').click();
  await page.getByTestId('set-menu-0').click();
  await expect(page.getByTestId('set-duplicate')).toBeDisabled();
  await expect(page.getByTestId('set-duplicate-why')).toHaveText('A workout has one circuit of stations, so this one can’t be copied.');
  await expect(page.getByTestId('set-delete')).toHaveCount(0); // its only set
});
