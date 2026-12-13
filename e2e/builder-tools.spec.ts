import { expect, test, type Page } from '@playwright/test';
import { pickRow, signInAs } from './helpers';

// The builder's second pass (Luke, Dec 10 2026), on the iPhone and the laptop alike:
//   favorites and recent moves in the picker · Save as template (builder, past workout, Schedule).
// docs/acceptance-tests.md → S22–S24.

const noSideways = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

/** A row on Exercises by Annie's exact name (its star sits beside it). */
const bankItem = (page: Page, name: string) => page.locator('.pick-item').filter({ has: page.getByTestId('bank-row').locator('strong').getByText(name, { exact: true }) });

test('favorites: starred in Exercises or the picker, kept on the server, first in the picker', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByLabel('Search exercises').fill('goblet squat');
  const goblet = bankItem(page, 'Goblet Squat');
  await expect(goblet.getByTestId('fav-star')).toHaveAttribute('aria-pressed', 'false');
  await goblet.getByTestId('fav-star').click();
  await expect(goblet.getByTestId('fav-star')).toHaveAttribute('aria-pressed', 'true');
  // On the server, with the move: a reload (or another device) still has it.
  await expect.poll(async () => ((await (await page.request.get('/api/exercises')).json()) as { id: string; favorite?: boolean }[]).find((e) => e.id === 'goblet-squat')?.favorite).toBe(true);
  await page.reload();
  await page.getByLabel('Search exercises').fill('goblet squat');
  await expect(bankItem(page, 'Goblet Squat').getByTestId('fav-star')).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/#/studio');
  await page.getByTestId('template-blank').click();
  await page.getByTestId('add-0').click();
  const dialog = page.getByRole('dialog', { name: 'Add to Set 1' });
  const favs = dialog.getByTestId('pick-favorites');
  await expect(favs.getByTestId('pick-fav')).toHaveText([/Goblet Squat/]);
  await expect(dialog.locator('.pick-head')).toHaveText(['Favorites', 'Recent', 'All moves']);
  await noSideways(page);

  // Star one in the picker's full list: it joins Favorites (in name order).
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
  await expect(dialog.getByTestId('pick-favorites')).toBeHidden();
  await expect(dialog.getByTestId('pick-recent')).toBeHidden();
  await expect(dialog.getByTestId('pick-row').first()).toContainText('Goblet Squat');
  await dialog.getByLabel('Search exercises').fill('');

  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('section-0').getByTestId('move-row').locator('strong')).toHaveText(['Goblet Squat', 'Arnold Press', 'Deadlift']);

  // Un-star: it leaves Favorites.
  await page.getByTestId('add-0').click();
  await page.getByTestId('pick-favorites').locator('.pick-item').filter({ hasText: 'Deadlift' }).getByTestId('fav-star').click();
  await expect(page.getByTestId('pick-favorites').getByTestId('pick-fav').locator('strong')).toHaveText(['Goblet Squat']);
});

test('recent: the moves from her latest workouts, newest first, worked out from her drafts', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-blank').click();
  await page.getByTestId('add-0').click();
  let dialog = page.getByRole('dialog', { name: 'Add to Set 1' });
  // Seeded sent workouts already give her a Recent list (about 12, never her favorites).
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

/** The shared naming sheet: check the default name, name it, save, and see where it went. */
async function nameAndSave(page: Page, defaultName: string, name: string) {
  await expect(page.getByTestId('template-name')).toHaveValue(defaultName); // the workout's title
  // Typed a letter at a time: every letter stays in the box (the sheet used to take the focus back).
  await page.getByTestId('template-name').fill('');
  await page.getByTestId('template-name').pressSequentially(name, { delay: 10 });
  await expect(page.getByTestId('template-name')).toHaveValue(name);
  await expect(page.getByTestId('template-name')).toBeFocused();
  await page.getByTestId('template-save').click();
  await expect(page.getByTestId('template-saved')).toHaveText(/Saved\. Find it on Build → Your templates\./);
}

test('Save as template from the builder: on Build, a new draft each time, rename, delete with Undo', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click();
  await page.getByTestId('example-4x2').click();
  const totalTime = await page.getByTestId('total-time').textContent();

  // A visible button in the summary strip, beside Work/Rest (no ⋯ to find it behind).
  await expect(page.getByTestId('save-as-template')).toBeVisible();
  await page.getByTestId('save-as-template').click();
  await nameAndSave(page, 'Back, Biceps & Legs', 'Back day');
  await page.getByTestId('open-build').click();
  await expect(page.getByRole('heading', { name: 'Build a workout' })).toBeVisible();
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

test('Save as template from a past workout', async ({ page }) => {
  await signInAs(page, 'annie');
  const row = page.getByTestId('recent-row').first();
  const title = (await row.locator('.row-title').textContent())!;
  await row.locator('a').click();
  await page.getByTestId('save-as-template').click();
  await nameAndSave(page, title, 'From the past');
  await page.getByTestId('open-build').click();
  await expect(page.getByTestId('my-template')).toHaveText([/From the past/]);
  // A copy of what was sent: starting from it gives the same sets.
  await page.getByTestId('my-template').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('From the past');
  await expect(page.locator('.sec-card').first()).toBeVisible();
});

test('Save as template from a Schedule entry', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/schedule');
  await page.getByTestId('view-week').click();
  const card = page.getByTestId('sched-card').first();
  const title = (await card.locator('strong').first().textContent())!.trim();
  await card.click();
  await page.getByTestId('act-save-template').click();
  await nameAndSave(page, title, 'From the schedule');
  await noSideways(page);
  await page.getByTestId('open-build').click();
  await expect(page.getByTestId('my-template')).toHaveText([/From the schedule/]);
});

// Luke, Dec 11 2026 (iPhone): tapping Swap / Change or X in a move's sheet pulled up the keyboard.
test('the phone keyboard stays down: the picker doesn\'t jump into search, and closing a sheet never refocuses a text box', async ({ page, isMobile }) => {
  await signInAs(page, 'annie');
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  expect(touch).toBe(!!isMobile);
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('example-friday').click();
  const row = page.getByTestId('section-0').getByTestId('move-row').nth(3);
  await row.click();
  await page.getByTestId('swap').click();
  const search = page.getByRole('dialog').getByLabel('Search exercises');
  await expect(search).toBeVisible();
  await expect(search).not.toBeFocused();
  await page.keyboard.press('Escape');
  // Add exercises: a laptop goes straight to search; a phone waits for a tap on the box.
  await page.getByTestId('add-0').click();
  await expect(search).toBeVisible();
  if (touch) await expect(search).not.toBeFocused(); else await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  // An iPhone doesn't move the cursor onto a tapped button: the title keeps it while the sheet opens (dispatchEvent, no focus).
  const title = page.getByLabel('Workout title');
  await title.focus();
  await row.dispatchEvent('click');
  await expect(page.getByTestId('swap')).toBeVisible();
  await page.getByTestId('swap').dispatchEvent('click');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).dispatchEvent('click');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  if (touch) await expect(title).not.toBeFocused(); else await expect(title).toBeFocused();
});

// Luke, Dec 11 2026: in the Friday example, stations 8–13 stood still (the list's limit of 8 moving pictures).
test('every station picture moves in a 13-station circuit with "or" pairs', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('example-friday').click();
  const rows = page.getByTestId('section-0').getByTestId('move-row');
  await expect(rows).toHaveCount(13);
  for (let i = 0; i < 13; i++) {
    await rows.nth(i).scrollIntoViewIfNeeded();
    await expect(rows.nth(i).locator('.pose-loop[data-moving]').first(), `station ${i + 1}`).toBeVisible();
  }
  await rows.nth(12).scrollIntoViewIfNeeded();
  await expect(rows.nth(12).locator('.pose-loop[data-moving]')).toHaveCount(2); // Battle Rope or Jump Rope: both move
});
