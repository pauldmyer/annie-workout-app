import { expect, test } from '@playwright/test';
import { noClosing, noWarmup, pickRow, signInAs, tapCounter } from './helpers';

// S1: start from an example (card #01 in the 4x2), swap two moves, preview, pick the day, send to the whole class.
// 11 taps (9 before Dec 2026, when tomorrow was preselected; 10 once no day was; 11 since Dec 8, when the 4x2 tile asks
// "example or empty" in a sheet instead of showing both buttons on every card).
test('4x2 example (#01) → swap two → pick a day → publish in 11 taps', async ({ page }) => {
  await signInAs(page, 'annie');
  const t = tapCounter();

  await t.tap(page.getByTestId('template-4x2'));
  await t.tap(page.getByTestId('example-4x2'));
  await expect(page.getByLabel('Workout title')).toHaveValue('Back, Biceps & Legs');
  const set1 = page.getByTestId('section-0');
  await expect(set1.getByTestId('move-row').first()).toContainText('Curtsy Lunge');

  // Swap 1: Curtsy Lunge → Forward Lunge (picker opens on its category, Lunge; single tap swaps).
  await t.tap(set1.getByTestId('move-row').nth(0));
  await t.tap(page.getByTestId('swap'));
  await expect(page.getByRole('dialog', { name: 'Swap Curtsy Lunge' })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('group', { name: 'Category' }).getByRole('button', { name: 'Lunge' })).toHaveClass(/on/);
  await t.tap(pickRow(page, 'Forward Lunge'));
  await expect(set1.getByTestId('move-row').nth(0)).toContainText('Forward Lunge');

  // Swap 2: Curl → Hammer Curl.
  await t.tap(set1.getByTestId('move-row').nth(2));
  await t.tap(page.getByTestId('swap'));
  await t.tap(pickRow(page, 'Hammer Curl'));
  await expect(set1.getByTestId('move-row').nth(2)).toContainText('Hammer Curl');

  await t.tap(page.getByTestId('preview-publish'));
  await expect(page.getByTestId('confirm-line')).toContainText('Whole class will see Back, Biceps & Legs');
  // The timeline is compile() output: the 4x2 runs 53:55 (50:15 + the 3:40 warm-up) and swapping keeps the shape.
  await expect(page.locator('.tl-row.end .tl-at')).toHaveText('53:55');
  await expect(page.locator('.tl-row.work .tl-name').first()).toContainText('High Knees'); // the warm-up first
  await expect(page.locator('.tl-row.work .tl-name').nth(8)).toContainText('Forward Lunge'); // then Set 1

  await expect(page.getByTestId('publish')).toBeDisabled(); // no day yet
  await t.tap(page.getByTestId('day-tomorrow'));
  await t.tap(page.getByTestId('publish'));
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Back, Biceps & Legs');
  await expect(page.getByRole('status')).toContainText('Whole class');
  await expect(page.getByRole('status')).not.toContainText('v1'); // no version numbers for Annie
  expect(t.count).toBe(11);

  // It's on Schedule (tomorrow, the day picked), for the class.
  await page.getByTestId('see-schedule').click();
  await page.getByTestId('view-week').click();
  await expect(page.getByTestId('sched-card').filter({ hasText: 'Back, Biceps & Legs' }).first()).toContainText('Class');
});

// S2: picking several moves adds them in tap order; a chip removes one first.
test('multi-pick adds moves in tap order', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-blank').click();
  await page.getByTestId('add-0').click();
  const dialog = page.getByRole('dialog', { name: 'Add to Set 1' });
  await expect(dialog).toBeVisible();

  // Search covers names, aliases, muscle groups and shorthand.
  const search = dialog.getByLabel('Search exercises');
  await search.fill('rdl');
  await expect(dialog.getByTestId('pick-row').first().locator('strong')).toHaveText('Romanian Deadlift'); // best match first
  await search.fill('hamstrings'); // muscles from Annie's sheet are searchable
  await expect(dialog.getByTestId('pick-row').filter({ hasText: 'Good Morning' })).toHaveCount(1);
  await search.fill('renegade');
  await expect(dialog.getByTestId('pick-row').first()).toContainText('Plank Row');
  await search.fill('zzzz');
  await expect(dialog.getByText('No moves match.')).toBeVisible();
  await search.fill('');

  for (const name of ['Plank Row (Renegade Row)', 'Deadlift', 'Arnold Press']) {
    await pickRow(dialog, name).click();
  }
  const strip = dialog.getByLabel('Selected, in order');
  await expect(strip.locator('.picked-chip')).toHaveText(['1Plank Row (Renegade Row)', '2Deadlift', '3Arnold Press']);

  await strip.getByRole('button', { name: 'Remove Deadlift' }).click();
  await expect(strip.locator('.picked-chip')).toHaveText(['1Plank Row (Renegade Row)', '2Arnold Press']);

  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('add-picked')).toBeHidden();
  const rows = page.getByTestId('section-0').getByTestId('move-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Plank Row (Renegade Row)');
  await expect(rows.nth(1)).toContainText('Arnold Press');
});

// S4: one workout mixes section types; the total and the timeline follow compile().
test('mixed section types update the total live', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-blank').click();
  await noWarmup(page); await noClosing(page); // the sets only

  const addTwo = async (si: number, names: string[]) => {
    await page.getByTestId(`add-${si}`).click();
    for (const n of names) await pickRow(page, n).click();
    await page.getByTestId('add-picked').click();
    await expect(page.getByTestId(`section-${si}`).getByTestId('move-row')).toHaveCount(names.length);
  };
  await addTwo(0, ['Deadlift', 'Curl']);
  await page.getByTestId('add-section').click(); // a new set opens
  await addTwo(1, ['Push-Up', 'Bird Dog']);

  // Two circuits, 2× through: (4×45 + 3×15) + 15 + (4×45 + 3×15) = 7:45
  const totalTime = page.getByTestId('total-time');
  await expect(totalTime).toHaveText('7:45');

  // "How it runs": one control per set, stated as a sentence.
  await expect(page.getByTestId('how-label-0')).toHaveText('Circuit · 2× through');
  await expect(page.getByTestId('how-sentence-0')).toHaveText('Goes through these 2 moves 2 times (A B A B).');
  const how = async (si: number, kind: 'circuit' | 'straight' | 'once') => {
    await page.getByTestId(`how-${si}`).click();
    await page.getByTestId(`how-${kind}`).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  };
  await how(0, 'straight');
  await expect(page.getByTestId('how-label-0')).toHaveText('Straight sets · 2× each');
  await expect(page.getByTestId('how-sentence-0')).toHaveText('Does each move 2 times in a row before the next (A A B B).');
  await expect(totalTime).toHaveText('7:45'); // same intervals, different order
  await how(1, 'once');
  await expect(page.getByTestId('how-label-1')).toHaveText('One pass');
  // (4×45 + 3×15) + 15 + (2×45 + 15) = 5:45
  await expect(totalTime).toHaveText('5:45');

  await page.getByTestId('preview-publish').click();
  const work = page.locator('.tl-row.work .tl-name');
  await expect(work).toHaveText(['Deadlift', 'Deadlift', 'Curl', 'Curl', 'Push-Up', 'Bird Dog']);
  await expect(page.locator('.tl-row.end .tl-at')).toHaveText('5:45');
});

test('words: Preview & send, "Send to class" or "Send to <first name>", "27 moves", and no doubled muscle', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  await expect(page.getByTestId('preview-publish')).toHaveText('Preview & send');
  await expect(page.getByTestId('move-count')).toHaveText('35 moves'); // 27 + the 8 warm-up moves
  await page.getByTestId('preview-publish').click();
  await expect(page.getByText('Preview & send', { exact: true })).toBeVisible();
  await page.getByTestId('day-tomorrow').click();
  await expect(page.getByTestId('publish')).toHaveText(/^Send to class · /);
  await page.getByRole('radio', { name: /One person/ }).click();
  await page.getByTestId('person-select').selectOption({ label: 'Maya Chen' });
  await expect(page.getByTestId('publish')).toHaveText(/^Send to Maya · /);
  await expect(page.locator('main, .publish')).not.toContainText(/publish/i);

  await page.goto('/#/studio/exercises');
  const curl = page.getByTestId('bank-row').filter({ has: page.locator('strong', { hasText: /^Curl$/ }) });
  await expect(curl).toContainText('Biceps · Dumbbells');
  await expect(curl).not.toContainText('Biceps · Biceps');
});
