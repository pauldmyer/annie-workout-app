import { expect, test, type Page } from '@playwright/test';
import { addDays, dayLabel } from '../shared/dates';
import { addMonths, monthLabel, weekLabel, weekStart } from '../shared/calendar';
import { signInAs } from './helpers';

// Past workouts as a list with every date, a date filter, and Week / Month calendars.
//
// Deterministic on any real date: the browser's day is pinned, and the dev server seeds "today's"
// demo workouts on that same day (signInAs → /api/dev/seed { today }). Annie's card workouts are
// fixed history (Oct 2 – Nov 30, 2026), so the pinned day must be in December 2026, where
// "Last month" is November. Default Friday Dec 4; try another with E2E_TODAY=2026-12-10.
const TODAY = process.env.E2E_TODAY ?? '2026-12-04';
const TOMORROW = addDays(TODAY, 1);
const label = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

test.beforeAll(() => {
  expect(TODAY, 'E2E_TODAY must be a day in December 2026 (after the seeded card workouts)').toMatch(/^2026-12-(0[1-9]|[12]\d|30)$/);
});
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await signInAs(page, 'annie', { today: TODAY });
});

/** Click Previous or Next until the calendar shows `title` (at most 12 steps). */
async function goTo(page: Page, title: string, dir: 'Previous' | 'Next') {
  for (let i = 0; i < 12 && (await page.getByTestId('cal-title').textContent()) !== title; i++) await page.getByRole('button', { name: dir }).click();
  await expect(page.getByTestId('cal-title')).toHaveText(title);
}

test('list: every date with its audience, and the date filter', async ({ page }) => {
  await page.getByTestId('past-search').fill('Biceps & Quads 3');
  const row = page.getByTestId('past-row').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' });
  await expect(row.getByTestId('past-dates')).toContainText('Mon, Nov 30 · Class');
  await page.getByTestId('past-search').fill('');
  await page.getByRole('group', { name: 'Date' }).getByRole('button', { name: 'Last month' }).click(); // November 2026
  await expect(page.getByTestId('past-row')).toHaveCount(3);
  await page.getByRole('group', { name: 'Date' }).getByRole('button', { name: 'Custom range' }).click();
  await page.getByTestId('range-from').fill('2026-10-01');
  await page.getByTestId('range-to').fill('2026-10-31');
  await expect(page.getByTestId('past-row')).toHaveCount(2); // #01 (Oct 2) and #02 (~ mid-October)
});

test('week view: Sunday to Saturday, Previous / Today / Next', async ({ page }) => {
  await page.getByTestId('view-week').click();
  const thisWeek = weekLabel(TODAY);
  await expect(page.getByTestId('cal-title')).toHaveText(thisWeek);
  await expect(page.locator('.week-day')).toHaveCount(7);
  await expect(page.locator('.week-day').first()).toHaveAttribute('data-testid', `day-${weekStart(TODAY)}`);
  // Today's class (seeded on the pinned day, not the real one) is on today.
  await expect(page.getByTestId(`day-${TODAY}`).getByTestId('cal-card').filter({ hasText: 'Upper Back, Shoulders & Legs' })).toHaveCount(1);

  await goTo(page, weekLabel('2026-11-30'), 'Previous');
  const mon = page.getByTestId('day-2026-11-30');
  await expect(mon).toContainText('Published for');
  await expect(mon.getByTestId('cal-card')).toContainText('Upper Back, Biceps & Quads 3×3');
  await expect(mon.getByTestId('cal-card')).toContainText('Class · 3x3 · 40 min');
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText('Nov 22 – Nov 28, 2026');
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByTestId('day-2026-11-15').getByTestId('cal-card')).toContainText('Upper Back, Shoulders & Legs');
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText(thisWeek);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText(weekLabel(addDays(TODAY, 7)));
});

test('month view, and Publish again from the calendar', async ({ page }) => {
  await page.getByTestId('view-month').click();
  await expect(page.getByTestId('cal-title')).toHaveText(monthLabel(TODAY));
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText(monthLabel(addMonths(TODAY, -1)));
  const nov15 = page.getByTestId('mday-2026-11-15');
  await expect(nov15.locator('.month-dots i')).toHaveCount(1);
  await nov15.getByRole('button', { name: /1 workout/ }).click(); // a phone shows dots: tapping the day opens its list
  const list = page.getByTestId('day-list');
  await expect(list.getByTestId('cal-card')).toContainText('Upper Back, Shoulders & Legs');
  await list.getByTestId('cal-card').click();

  // The preview offers Edit a copy, Publish again and Run on TV.
  await expect(page.getByTestId('edit-copy')).toBeVisible();
  await expect(page.getByTestId('run-on-tv')).toHaveAttribute('href', /#\/tv\/pub_card-ubsl$/);
  await expect(page.getByTestId('pub-dates')).toContainText('Published for');
  await page.getByTestId('publish-again').click();
  await page.getByTestId('publish-again-confirm').click(); // whole class, tomorrow
  await expect(page.getByRole('heading', { name: 'Published again' })).toBeVisible();

  await page.goto('/#/studio');
  await page.getByTestId('view-week').click();
  await goTo(page, weekLabel(TOMORROW), 'Next'); // tomorrow may start a new week (pinned on a Saturday)
  // Exactly one card tomorrow: the card workout published again (the demo seeds nothing on that day).
  await expect(page.getByTestId(`day-${TOMORROW}`).getByTestId('cal-card')).toHaveCount(1);
  await expect(page.getByTestId(`day-${TOMORROW}`).getByTestId('cal-card')).toContainText('Upper Back, Shoulders & Legs');
  await page.getByTestId('view-list').click();
  await page.getByTestId('past-search').fill('Shoulders & Legs');
  await expect(page.getByTestId('past-row').filter({ hasText: 'published 2×' }).getByTestId('past-dates')).toContainText(`${dayLabel(TOMORROW, TODAY)} · Class`);
  expect(dayLabel(TOMORROW, TODAY)).toBe(`Tomorrow · ${label(TOMORROW)}`);
});
