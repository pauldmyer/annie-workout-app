import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// Workouts home: the four templates, their examples, and the Friday Circuit's labels end to end.

test('start each template', async ({ page }) => {
  await signInAs(page, 'annie');
  await expect(page.getByTestId('template-4x2')).toContainText('50 min'); // 50:15
  await expect(page.getByTestId('template-3x3')).toContainText('51 min'); // 51:15
  await expect(page.getByTestId('template-friday')).toContainText('54 min'); // 53:30 with stretches
  await expect(page.getByTestId('example-friday')).toHaveCount(0); // no invented example
  await expect(page.getByTestId('example-blank')).toHaveCount(0);

  const open = async (button: string) => {
    await page.goto('/#/studio');
    await page.getByTestId(button).click();
    await expect(page.getByLabel('Workout title')).toBeVisible();
  };

  await open('start-4x2');
  await expect(page.getByLabel('Workout title')).toHaveValue('4x2');
  await expect(page.locator('.sec-card')).toHaveCount(4);
  await expect(page.getByTestId('add-0')).toContainText('0 of 4 moves');
  await expect(page.getByTestId('how-label-0')).toHaveText('Circuit · 2× through');
  await expect(page.getByTestId('between-block').first()).toContainText('Between sets · 3:45');
  await expect(page.getByTestId('between-block').first()).not.toContainText('Unconfirmed'); // never shown in the app
  // Pending values show only on the dev bar: the closing's plank is still pending Paul, the between-sets block isn't.
  await expect(page.getByTestId('dev-unconfirmed')).toContainText('the plank’s length');
  await expect(page.getByTestId('dev-unconfirmed')).not.toContainText('Between sets');
  await expect(page.locator('main')).not.toContainText(/unconfirmed|pending paul/i);
  await expect(page.getByTestId('closing-block')).toContainText('Plank & stretch · 8:00');

  await open('start-3x3');
  await expect(page.getByTestId('add-0')).toContainText('0 of 3 moves');
  await expect(page.getByTestId('how-label-0')).toHaveText('Circuit · 3× through');
  await page.getByTestId('set-toggle-3').click(); // sets other than the one being worked on start closed
  await expect(page.getByTestId('add-3')).toContainText('0 of 3 moves');
  await expect(page.getByTestId('how-label-3')).toHaveText('Circuit · 2× through');

  await open('start-friday');
  await expect(page.getByLabel('Workout title')).toHaveValue('Friday Circuit');
  await expect(page.locator('.sec-card')).toHaveCount(1);
  await expect(page.getByTestId('how-label-0')).toHaveText('Circuit · 3 rounds');
  await expect(page.getByTestId('add-0')).toContainText('0 of 13 stations');
  await expect(page.getByTestId('timing-0')).toHaveText('1:00/0:15 · 1:00/0:15 · 0:30/0:10 switch');
  await expect(page.getByTestId('between-rounds-0')).toContainText('Between rounds · 3:00');
  await expect(page.getByTestId('closing-block')).toContainText('Stretch · 7:00');
  // Per-round timing is visible and editable.
  await page.getByTestId('timing-0').click();
  const rounds = page.getByTestId('round-list').locator('li');
  await expect(rounds).toHaveCount(3);
  await expect(rounds.nth(2)).toContainText('Round 3 · Lightning round');
  await rounds.nth(2).getByRole('button', { name: 'Work plus 5 seconds' }).click();
  await expect(rounds.nth(2)).toContainText('0:35');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('timing-0')).toHaveText('1:00/0:15 · 1:00/0:15 · 0:35/0:10 switch');

  await open('start-blank');
  await expect(page.locator('.sec-card')).toHaveCount(1);
  await expect(page.getByTestId('default-timing')).toHaveText('Work 45s · Rest 15s');

  // Examples: the cards in the templates, noted.
  await open('example-4x2');
  await expect(page.getByTestId('total-time')).toHaveText('50:15');
  await expect(page.locator('.origin')).toHaveText('Started from the 4x2 example');
  await expect(page.locator('main')).not.toContainText('card #01'); // the example's note is for the docs
  await open('example-3x3');
  await expect(page.getByTestId('total-time')).toHaveText('51:15');
  await expect(page.getByTestId('section-3')).not.toContainText('Unconfirmed'); // 3 core moves, like the template
});

test('Friday Circuit: "Round 2 of 3 · Station 5 of 13" in the builder, preview and timer', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('start-friday').click();
  await page.getByTestId('add-0').click();
  const rows = page.getByRole('dialog').getByTestId('pick-row');
  for (let i = 0; i < 13; i++) await rows.nth(i).click();
  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('add-0')).toContainText('13 of 13 stations');
  await expect(page.getByTestId('section-0').getByTestId('move-row').nth(4)).toContainText('Station 5');
  await expect(page.getByTestId('total-time')).toHaveText('53:30');

  await page.getByTestId('preview-publish').click();
  const heads = page.locator('.tl-head');
  await expect(heads.filter({ hasText: 'Circuit · Round 2 of 3' })).toHaveCount(1);
  await expect(heads.filter({ hasText: 'Circuit · Round 3 of 3 · Lightning round' })).toHaveCount(1);
  await expect(page.locator('.tl-row.work').nth(4)).toContainText('Station 5 ·');
  await expect(page.locator('.tl-row').filter({ hasText: 'Switch' }).first()).toContainText('0:15');
  await expect(page.locator('.tl-row.end .tl-at')).toHaveText('53:30');
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Published' })).toBeVisible();
  const tv = (await page.getByRole('link', { name: 'Run on TV' }).getAttribute('href'))!;

  await page.clock.install();
  await page.goto('/' + tv);
  await page.reload();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('where')).toHaveText('Get ready');
  await page.getByTestId('skip').click(); // Skip during the lead-in starts the first station now
  await expect(page.getByTestId('where')).toHaveText('Round 1 of 3 · Station 1 of 13');
  await page.clock.runFor(60_000);
  await expect(page.getByTestId('phase')).toHaveText('Switch');
  await expect(page.getByTestId('where')).toHaveText('Round 1 of 3 · Station 2 of 13 next');
  for (let i = 0; i < 2 * 13 + 4 - 1; i++) await page.getByTestId('skip').click(); // skip ahead to a round-2 station
  await expect(page.getByTestId('where')).toContainText('Round 2 of 3');
});

test('Past workouts: search, publish again, edit a copy', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('see-all-past').click();
  await expect(page.getByRole('heading', { name: 'Past workouts' })).toBeVisible();
  await expect(page.getByTestId('past-row').first()).toBeVisible();
  // Annie's five card workouts, newest first, with approximate dates marked.
  await page.getByTestId('past-search').fill('floor press'); // by exercise: only card #02 has it
  await expect(page.getByTestId('past-row')).toHaveCount(1);
  await expect(page.getByTestId('past-row')).toContainText('Chest, Shoulders & Legs');
  await expect(page.getByTestId('past-row')).toContainText('~ mid-October 2026');
  await page.getByTestId('past-search').fill('');
  await page.getByRole('group', { name: 'Template' }).getByRole('button', { name: '3x3' }).click();
  await expect(page.getByTestId('past-row')).toHaveCount(2); // the 3x3 card and Maya's 3x3 travel workout
  for (const r of await page.getByTestId('past-row').all()) await expect(r).toContainText('3x3');
  await page.getByRole('group', { name: 'Template' }).getByRole('button', { name: 'All' }).click();
  await page.getByTestId('past-search').fill('wood chops'); // by exercise
  await expect(page.getByTestId('past-row').first()).toContainText('Upper Back, Shoulders & Legs');

  await page.getByTestId('past-search').fill('Biceps & Quads');
  const card3x3 = page.getByTestId('past-row').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' });
  await card3x3.click();
  await expect(page.getByRole('heading', { name: 'Upper Back, Biceps & Quads 3×3' })).toBeVisible();
  await page.getByTestId('publish-again').click();
  await expect(page.getByTestId('publish-again-confirm')).toBeDisabled(); // no day preselected
  await page.getByTestId('day-tomorrow').click();
  await expect(page.getByTestId('confirm-line')).toContainText('Whole class will see Upper Back, Biceps & Quads 3×3 on Tomorrow');
  await page.getByTestId('publish-again-confirm').click();
  await expect(page.getByRole('heading', { name: 'Published again' })).toBeVisible();

  await page.getByTestId('see-schedule').click();
  await page.getByTestId('view-week').click();
  await expect(page.locator('[data-testid^="day-"].focus').getByTestId('sched-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' })).toHaveCount(1); // tomorrow
  await page.goto('/#/studio/past');
  await page.getByTestId('past-search').fill('Biceps & Quads');
  await expect(card3x3).toContainText('published 2×');

  await card3x3.click();
  await page.getByTestId('edit-copy').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Upper Back, Biceps & Quads 3×3');
  await expect(page.locator('.origin')).toContainText('Copied from “Upper Back, Biceps & Quads 3×3”');
  await expect(page.locator('.sec-card')).toHaveCount(4);
});

test('no day is preselected: the button waits for one, then repeats it (weekends included)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-04T09:00:00')); // a Friday morning
  await signInAs(page, 'annie');
  await page.getByTestId('example-4x2').click();
  await page.getByTestId('preview-publish').click();
  for (const id of ['day-today', 'day-tomorrow']) await expect(page.getByTestId(id)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('day-pick')).toHaveValue('');
  await expect(page.getByTestId('pick-day')).toHaveText('Pick a day');
  await expect(page.getByTestId('publish')).toBeDisabled();
  await expect(page.getByTestId('confirm-line')).toContainText('on the day you pick');
  await page.getByTestId('day-tomorrow').click();
  await expect(page.getByTestId('day-tomorrow')).toHaveText('Tomorrow · Sat, Dec 5');
  await expect(page.getByTestId('confirm-line')).toContainText('on Tomorrow · Sat, Dec 5');
  await expect(page.getByTestId('pick-day')).toHaveCount(0);
  await expect(page.getByTestId('publish')).toBeEnabled();
  await expect(page.getByTestId('publish')).toContainText('Sat, Dec 5');
  await page.getByTestId('day-today').click();
  await expect(page.getByTestId('confirm-line')).toContainText('on Today · Fri, Dec 4');
  await expect(page.getByTestId('publish')).toContainText('Fri, Dec 4');
  // The sentence that states everything is the largest, boldest text by the button.
  const size = await page.getByTestId('confirm-line').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(17);
});

test('Workouts home: Next up, then drafts, reuse a past workout, and templates, in that order', async ({ page }) => {
  await signInAs(page, 'annie');
  const order = ['next-up', 'home-drafts', 'home-reuse', 'home-templates'];
  const tops = await Promise.all(order.map(async (id) => (await page.getByTestId(id).boundingBox())!.y));
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);

  // No drafts yet: a friendly empty state that starts from last week's class.
  await expect(page.getByTestId('draft-row')).toHaveCount(0);
  await expect(page.getByTestId('drafts-empty')).toContainText('No drafts yet.');
  await expect(page.getByTestId('drafts-empty')).toContainText('Start from last week’s class?');

  // Reuse: the three most recent, each with "Use again" (straight to sending it again), then all of them.
  await expect(page.getByTestId('recent-row')).toHaveCount(3);
  await expect(page.getByTestId('recent-row').first()).toContainText('Today');
  // Templates: an example first where one exists; the blank one comes last as "Start from scratch".
  await expect(page.getByTestId('example-4x2')).toHaveText('Start with an example');
  await expect(page.getByTestId('start-4x2')).toHaveText('Start empty');
  await expect(page.getByTestId('start-friday')).toHaveText('Start empty');
  await expect(page.getByTestId('template-blank')).toHaveCount(0);
  await expect(page.getByTestId('start-blank')).toHaveText('Start from scratch');
  expect((await page.getByTestId('start-blank').boundingBox())!.y).toBeGreaterThan((await page.getByTestId('template-friday').boundingBox())!.y);

  // A draft: "Pick up where you left off" at the top; deleting one asks first.
  await page.getByTestId('drafts-empty-copy').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Upper Back, Shoulders & Legs');
  await page.goto('/#/studio');
  await expect(page.getByTestId('home-drafts')).toContainText('Pick up where you left off');
  await expect(page.getByTestId('draft-row')).toHaveCount(1);
  await page.getByTestId('draft-delete').click();
  await expect(page.getByRole('dialog', { name: 'Delete this draft?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByTestId('draft-row')).toHaveCount(1);
  await page.getByTestId('draft-delete').click();
  await page.getByTestId('draft-delete-confirm').click();
  await expect(page.getByTestId('draft-row')).toHaveCount(0);
  await expect(page.getByTestId('drafts-empty')).toBeVisible();

  await page.getByTestId('recent-row').first().getByTestId('use-again').click();
  await expect(page.getByTestId('publish-again-confirm')).toBeVisible();
});
