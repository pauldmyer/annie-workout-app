import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// Past workouts as a list with every date, a date filter, and Week / Month calendars.
// The browser's day is fixed to Friday Dec 4 2026 (week: Sun Nov 29 – Sat Dec 5).
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-04T10:00:00'));
  await signInAs(page, 'annie');
});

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
  await expect(page.getByTestId('cal-title')).toHaveText('Nov 29 – Dec 5, 2026');
  const mon = page.getByTestId('day-2026-11-30');
  await expect(mon).toContainText('Published for');
  await expect(mon.getByTestId('cal-card')).toContainText('Upper Back, Biceps & Quads 3×3');
  await expect(mon.getByTestId('cal-card')).toContainText('Class · 3x3 · 40 min');
  await expect(page.locator('.week-day')).toHaveCount(7);
  await expect(page.locator('.week-day').first()).toHaveAttribute('data-testid', 'day-2026-11-29');
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText('Nov 22 – Nov 28, 2026');
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByTestId('day-2026-11-15').getByTestId('cal-card')).toContainText('Upper Back, Shoulders & Legs');
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText('Nov 29 – Dec 5, 2026');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText('Dec 6 – Dec 12, 2026');
});

test('month view, and Publish again from the calendar', async ({ page }) => {
  await page.getByTestId('view-month').click();
  await expect(page.getByTestId('cal-title')).toHaveText('December 2026');
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText('November 2026');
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
  await page.getByTestId('publish-again-confirm').click(); // whole class, tomorrow (Sat Dec 5)
  await expect(page.getByRole('heading', { name: 'Published again' })).toBeVisible();

  await page.goto('/#/studio');
  await page.getByTestId('view-week').click();
  await expect(page.getByTestId('day-2026-12-05').getByTestId('cal-card')).toContainText('Upper Back, Shoulders & Legs');
  await page.getByTestId('view-list').click();
  await page.getByTestId('past-search').fill('Shoulders & Legs');
  await expect(page.getByTestId('past-row').filter({ hasText: 'published 2×' }).getByTestId('past-dates')).toContainText('Tomorrow · Sat, Dec 5 · Class');
});
