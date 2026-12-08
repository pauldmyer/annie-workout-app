import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// Past workouts (Studio → Workouts) as a list with every date and a date filter.
//
// Deterministic on any real date: the browser's day is pinned, and the dev server seeds "today's"
// demo workouts on that same day (signInAs → /api/dev/seed { today }). Annie's card workouts are
// fixed history (Oct 2 – Nov 30, 2026), so the pinned day must be in December 2026, where
// "Last month" is November. Default Friday Dec 4; try another with E2E_TODAY=2026-12-10.
const TODAY = process.env.E2E_TODAY ?? '2026-12-04';

test.beforeAll(() => {
  expect(TODAY, 'E2E_TODAY must be a day in December 2026 (after the seeded card workouts)').toMatch(/^2026-12-(0[1-9]|[12]\d|30)$/);
});
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await signInAs(page, 'annie', { today: TODAY });
  await page.getByTestId('see-all-past').click();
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

// The week and month calendars moved to Studio → Schedule: e2e/schedule.spec.ts.
