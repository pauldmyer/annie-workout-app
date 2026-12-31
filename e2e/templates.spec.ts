import { expect, test } from '@playwright/test';
import { noWarmup, signInAs, switchTo } from './helpers';

// Build: the four template tiles, their examples, and the Friday Circuit's labels end to end.

test('start each template', async ({ page }) => {
  await signInAs(page, 'annie');
  await expect(page.getByTestId('template-4x2')).toContainText('54 min'); // 53:55 with the warm-up
  await expect(page.getByTestId('template-3x3')).toContainText('55 min'); // 54:55 with the warm-up
  await expect(page.getByTestId('template-friday')).toContainText('57 min'); // 57:10 with the warm-up and stretches (Paul, Dec 11 2026)
  await expect(page.getByTestId('template-4x2')).toContainText('3 sets · 4 moves · 2× + core');
  await expect(page.getByTestId('template-3x3')).toContainText('3 sets · 3 moves · 3× + core');
  await expect(page.getByTestId('template-friday')).toContainText('13 stations · 3 rounds');
  await expect(page.getByTestId('template-blank')).toHaveText('CustomYour own sets and timing');

  // A tile with an example asks "example or empty"; Custom has none and starts straight away.
  const open = async (button: string) => {
    await page.goto('/#/studio');
    const [kind, id] = [button.split('-')[0], button.slice(button.indexOf('-') + 1)];
    await page.getByTestId(`template-${id}`).click();
    if (kind !== 'template') await page.getByRole('dialog').getByTestId(button).click();
    await expect(page.getByLabel('Workout title')).toBeVisible();
  };

  await open('start-4x2');
  await expect(page.getByLabel('Workout title')).toHaveValue('4x2');
  await expect(page.locator('.sec-card')).toHaveCount(4);
  await expect(page.getByTestId('add-0')).toContainText('0 of 4 moves');
  await expect(page.getByTestId('how-label-0')).toHaveText('Circuit · 2× through');
  await expect(page.getByTestId('between-block').first()).toContainText('Between sets · 3:45');
  await expect(page.getByTestId('between-block').first()).not.toContainText('Unconfirmed'); // never shown in the app
  // Pending values show only on the dev bar; nothing in the 4x2 is pending now (the plank and stretches: Luke, Dec 8 2026).
  await expect(page.getByTestId('dev-unconfirmed')).toHaveCount(0);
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

  await open('template-blank');
  await expect(page.locator('.sec-card')).toHaveCount(1);
  await expect(page.getByTestId('default-timing')).toHaveText('Work 45s · Rest 15s');

  // Examples: the cards in the templates, noted.
  await open('example-4x2');
  await expect(page.getByTestId('total-time')).toHaveText('53:55');
  await expect(page.locator('.origin')).toHaveText('Started from the 4x2 example');
  await expect(page.locator('main')).not.toContainText('card #01'); // the example's note is for the docs
  await open('example-3x3');
  await expect(page.getByTestId('total-time')).toHaveText('54:55');
  await expect(page.getByTestId('section-3')).not.toContainText('Unconfirmed'); // 3 core moves, like the template
  // The Friday Circuit of Dec 11 2026: the 13 station cards, in order (Paul's photo).
  await open('example-friday');
  await expect(page.getByLabel('Workout title')).toHaveValue('Friday Circuit, Dec 11');
  await expect(page.locator('.origin')).toHaveText('Started from the Friday Circuit example');
  await expect(page.getByTestId('add-0')).toContainText('13 of 13 stations');
  const stations = page.getByTestId('section-0').getByTestId('move-row');
  await expect(stations.first()).toContainText('TRX Tricep Extension');
  await expect(stations.last()).toContainText('Battle Rope or Jump Rope');
  await expect(stations.nth(6)).toContainText('Bike or Run');
  await expect(stations.nth(6).getByTestId('or-pair')).toBeVisible();
  await expect(page.getByTestId('total-time')).toHaveText('57:10');
});

test('Friday Circuit: "Round 2 of 3 · Station 5 of 13" in the builder, preview and timer', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('start-friday').click();
  await page.getByTestId('add-0').click();
  const rows = page.getByRole('dialog').getByTestId('pick-row');
  for (let i = 0; i < 13; i++) await rows.nth(i).click();
  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('add-0')).toContainText('13 of 13 stations');
  await expect(page.getByTestId('section-0').getByTestId('move-row').nth(4)).toContainText('Station 5');
  const nameAt = async (i: number) => (await page.getByTestId('section-0').getByTestId('move-row').nth(i).locator('strong').textContent())!;
  const [fifth, sixth] = [await nameAt(4), await nameAt(5)];
  await expect(page.getByTestId('total-time')).toHaveText('57:10'); // the warm-up opens it too (Paul, Dec 11 2026)
  await expect(page.getByTestId('warmup-block')).toContainText('Warm-up');
  // She can still take it off (or edit it), as on any workout. The rest of this test is about the stations.
  await noWarmup(page);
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
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  const tv = (await page.getByRole('link', { name: 'Run on TV' }).getAttribute('href'))!;
  // Print station signs, straight from the "Sent" screen.
  await page.getByTestId('sent-print-signs').click();
  await expect(page.getByRole('heading', { name: 'Station signs' })).toBeVisible();
  await expect(page.getByTestId('sign')).toHaveCount(13);

  await page.clock.install();
  await page.goto('/' + tv);
  await page.reload();
  // The class TV: everyone is at a different station, so it shows them all, and no single move.
  await expect(page.locator('.pl-first')).toContainText('everyone starts at their own station');
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('where')).toHaveText('Get ready');
  await expect(page.getByTestId('station-board').locator('li')).toHaveCount(13);
  await expect(page.locator('.pl-label')).toHaveText('Go to your starting station');
  await page.getByTestId('skip').click(); // Skip during the lead-in starts the first station now
  await expect(page.getByTestId('where')).toHaveText('Round 1 of 3');
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('station-board').locator('li').nth(4).locator('.pl-station-n')).toHaveText('5');
  await expect(page.getByTestId('station-board').locator('li').nth(4).locator('.pl-station-name')).toHaveText(fifth);
  await expect(page.getByTestId('move')).toHaveCount(0);
  await page.clock.runFor(60_000);
  await expect(page.getByTestId('phase')).toHaveText('Switch');
  await expect(page.getByTestId('switch-screen')).toContainText('Next station');
  for (let i = 0; i < 2 * 13 + 4 - 1; i++) await page.getByTestId('skip').click(); // skip ahead to a round-2 station
  await expect(page.getByTestId('where')).toContainText('Round 2 of 3');
  await expect(page.getByTestId('switch-screen')).toBeVisible(); // a switch in round 2
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('station-board')).toBeVisible();

  // Printable signs: one per station, in order.
  const id = tv.split('/').pop()!;
  await page.goto(`/#/studio/signs/${id}`);
  await expect(page.getByTestId('sign')).toHaveCount(13);
  await expect(page.getByTestId('sign').nth(4)).toHaveAccessibleName(`Station 5: ${fifth}`);
  await expect(page.getByTestId('sign').nth(12)).toContainText('Next: station 1');
  // Printed: every sign starts at the very top of its page. On an iPhone the app's room for the status bar
  // (the safe-area inset) pushed page 1 lower than the rest (Luke, Dec 8 2026). Simulated here at 47 px.
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-top', '47px'));
  await page.emulateMedia({ media: 'print' });
  expect(await page.locator('.app').evaluate((el) => getComputedStyle(el).paddingTop)).toBe('0px');
  expect(await page.getByTestId('sign').first().evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY))).toBe(0);
  expect(await page.locator('.app').evaluate((el) => getComputedStyle(el, '::before').display)).toBe('none'); // no status-bar strip
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => document.documentElement.style.removeProperty('--safe-top'));

  // A client's phone: pick where you start; the timer follows you round (5, 6, … 13, 1 …).
  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Friday Circuit' }).getByTestId('start').click();
  await expect(page.getByTestId('station-picker')).toBeVisible();
  await page.getByTestId('start-station-5').click();
  await expect(page.locator('.pl-first')).toContainText(`station 5: ${fifth}`);
  await page.getByTestId('pl-start').click();
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('where')).toHaveText('Round 1 of 3 · Station 5 of 13');
  await expect(page.getByTestId('move')).toHaveText(fifth);
  await page.getByTestId('skip').click(); // the switch: up next is station 6
  await expect(page.getByTestId('move')).toHaveText(sixth);
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('where')).toHaveText('Round 1 of 3 · Station 6 of 13');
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
  await expect(page.getByRole('heading', { name: 'Sent again' })).toBeVisible();

  await page.getByTestId('see-schedule').click();
  await page.getByTestId('view-week').click();
  await expect(page.locator('[data-testid^="day-"].focus').getByTestId('sched-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' })).toHaveCount(1); // tomorrow
  await page.goto('/#/studio/past');
  await page.getByTestId('past-search').fill('Biceps & Quads');
  await expect(card3x3).toContainText('sent 2×');

  await card3x3.click();
  await page.getByTestId('edit-copy').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Upper Back, Biceps & Quads 3×3');
  await expect(page.locator('.origin')).toContainText('Copied from “Upper Back, Biceps & Quads 3×3”');
  await expect(page.locator('.sec-card')).toHaveCount(4);
});

test('no day is preselected: the button waits for one, then repeats it (weekends included)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-04T09:00:00')); // a Friday morning
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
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

test('Build: template tiles first, then Copy last class, In progress (drafts) and Reuse a past workout', async ({ page }) => {
  await signInAs(page, 'annie');
  await expect(page.getByTestId('next-up')).toHaveCount(0); // what's next lives in Schedule
  await expect(page.getByTestId('home-drafts')).toHaveCount(0); // no drafts: no empty section
  const order = ['home-templates', 'copy-last-class', 'home-reuse'];
  const tops = await Promise.all(order.map(async (id) => (await page.getByTestId(id).boundingBox())!.y));
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);

  // A tile with an example asks which way to start.
  await page.getByTestId('template-4x2').click();
  const sheet = page.getByRole('dialog', { name: '4x2' });
  await expect(sheet.getByTestId('example-4x2')).toContainText('Start with an example');
  await expect(sheet.getByTestId('example-4x2')).toContainText('Back, Biceps & Legs');
  await expect(sheet.getByTestId('start-4x2')).toContainText('Start empty');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  // Copy last class: an editable copy of the latest class workout, in the builder.
  await expect(page.getByTestId('copy-last-class')).toContainText('Upper Back, Shoulders & Legs');
  await page.getByTestId('copy-last-class').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Upper Back, Shoulders & Legs');
  await page.goto('/#/studio');

  // In progress: between the tiles and Reuse, with how filled-in it is and when it was edited.
  const drafts = page.getByTestId('home-drafts');
  await expect(drafts).toContainText('In progress');
  const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  expect(await y('home-drafts')).toBeGreaterThan(await y('home-templates'));
  expect(await y('home-drafts')).toBeLessThan(await y('home-reuse'));
  await expect(page.getByTestId('draft-row')).toHaveCount(1);
  await expect(page.getByTestId('draft-progress')).toHaveText(/(\d+ of \d+ sets filled|Every set filled) · Edited just now/);

  // ⋯ renames, and deleting asks first.
  await page.getByTestId('draft-menu').click();
  await page.getByTestId('draft-rename').fill('Legs again');
  await page.getByTestId('draft-rename-save').click();
  await expect(page.getByTestId('draft-row')).toContainText('Legs again');
  await page.getByTestId('draft-menu').click();
  await page.getByTestId('draft-delete').click();
  await expect(page.getByRole('dialog', { name: 'Delete this draft?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByTestId('draft-row')).toHaveCount(1);
  await page.getByTestId('draft-menu').click();
  await page.getByTestId('draft-delete').click();
  await page.getByTestId('draft-delete-confirm').click();
  await expect(page.getByTestId('home-drafts')).toHaveCount(0);

  // Reuse: the three latest, searchable; "Use again" opens an editable copy in the builder.
  await expect(page.getByTestId('recent-row')).toHaveCount(3);
  await expect(page.getByTestId('recent-row').first()).toContainText('Today');
  await page.getByTestId('reuse-search').fill('floor press');
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
  await expect(page.getByTestId('recent-row')).toContainText('Chest, Shoulders & Legs');
  await page.getByTestId('reuse-search').fill('zzz');
  await expect(page.getByTestId('home-reuse')).toContainText('No past workouts match.');
  await page.getByTestId('reuse-search').fill('floor press');
  await page.getByTestId('use-again').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Chest, Shoulders & Legs');
  await expect(page.locator('.origin')).toContainText('Copied from');
});
