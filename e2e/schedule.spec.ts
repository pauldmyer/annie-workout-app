import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../shared/dates';
import { monthLabel, weekLabel } from '../shared/calendar';
import { signInAs, switchTo } from './helpers';

// Studio → Schedule. The browser's day is pinned and the dev server seeds "today's" demo workouts on
// it: today's class "Upper Back, Shoulders & Legs", Maya's "Hotel gym: …" today, and a class two days
// ago. Wed Dec 9 2026, so the week (Sun Dec 6 → Sat Dec 12) has past days and days ahead.
const TODAY = '2026-12-09';
const CLASS = 'Upper Back, Shoulders & Legs';
const phone = () => test.info().project.name === 'iphone';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await signInAs(page, 'annie', { today: TODAY });
});

async function openSchedule(page: Page, view?: 'week' | 'month') {
  await page.getByTestId('studio-tab-schedule').click();
  await expect(page.getByRole('heading', { name: 'Schedule', exact: true })).toBeVisible();
  if (view) await page.getByTestId(`view-${view}`).click();
}
const day = (page: Page, d: string) => page.getByTestId(`day-${d}`);

test('Schedule is the first tab, and all five fit an iPhone SE at 44 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/#/studio');
  await expect(page.getByRole('heading', { name: 'Workouts', exact: true })).toBeVisible(); // still the start page
  const tabs = page.getByRole('navigation', { name: 'Studio' }).locator('.nav-item');
  await expect(tabs).toHaveText(['Schedule', 'Workouts', 'Exercises', 'Clients', 'Settings']);
  for (const tab of await tabs.all()) {
    const box = (await tab.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    await expect(tab).toBeInViewport();
  }
});

test('views: week on a phone, month on a laptop; Today, back and forth; remembered with the filter', async ({ page }) => {
  await openSchedule(page);
  await expect(page.getByTestId(phone() ? 'sched-week' : 'sched-month')).toBeVisible();

  await page.getByTestId('view-week').click();
  await expect(page.getByTestId('cal-title')).toHaveText(weekLabel(TODAY));
  await expect(page.locator('.sched-day')).toHaveCount(7);
  await expect(page.locator('.sched-day').first()).toHaveAttribute('data-testid', 'day-2026-12-06'); // Sunday
  await expect(day(page, TODAY)).toHaveClass(/today/);
  await expect(day(page, '2026-12-07')).toHaveClass(/past/); // dimmed, still shown
  await expect(day(page, '2026-12-07').getByTestId('sched-card')).toContainText('Lower Back, Triceps & Glutes');
  const card = day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS });
  await expect(card.locator('.sched-meta')).toHaveText('Class · 39 min'); // one quiet line; "Taken down" only when it is
  await expect(card).not.toContainText('Taken down');
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText(weekLabel(addDays(TODAY, 7)));
  await page.getByTestId('sched-today').click();
  await expect(page.getByTestId('cal-title')).toHaveText(weekLabel(TODAY));

  // Month: compact cards; tapping a day opens it in the week agenda.
  await page.getByTestId('view-month').click();
  await expect(page.getByTestId('cal-title')).toHaveText(monthLabel(TODAY));
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByTestId('cal-title')).toHaveText('November 2026');
  await page.getByTestId('mday-2026-11-15').getByRole('button', { name: /1 workout/ }).click();
  await expect(page.getByTestId('sched-week')).toBeVisible();
  await expect(day(page, '2026-11-15')).toHaveClass(/focus/);
  await expect(day(page, '2026-11-15').getByTestId('sched-card')).toContainText(CLASS);

  // Filter: the class only, then one client; both remembered on this device with the view.
  await page.getByTestId('sched-today').click();
  await page.getByTestId('filter-class').click();
  await expect(day(page, TODAY).getByTestId('sched-card')).toHaveCount(1);
  await page.getByTestId('filter-client').selectOption({ label: 'Maya Chen' });
  await expect(day(page, TODAY).getByTestId('sched-card')).toHaveText(/Hotel gym/);
  await page.reload();
  await expect(page.getByTestId('sched-week')).toBeVisible();
  await expect(page.getByTestId('filter-client')).toHaveValue('c_maya');
  await expect(day(page, TODAY).getByTestId('sched-card')).toHaveCount(1);
  await page.getByTestId('filter-all').click();
  await expect(day(page, TODAY).getByTestId('sched-card')).toHaveCount(2);
});

test('move to another day from the action sheet (and keyboard): clients see it there', async ({ page }) => {
  await openSchedule(page, 'week');
  await day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS }).click();
  const sheet = page.getByTestId('sched-actions');
  await expect(sheet).toContainText('Class · 39 min');
  await expect(sheet.getByTestId('act-tv')).toHaveAttribute('href', /#\/tv\/pub_/);
  await expect(sheet.getByTestId('act-day')).toHaveAttribute('min', TODAY); // never a day in the past
  await sheet.getByTestId('act-day').fill(addDays(TODAY, 2));
  await sheet.getByTestId('act-move').click();
  await expect(page.getByTestId('toast')).toContainText('Moved');
  await expect(day(page, addDays(TODAY, 2)).getByTestId('sched-card')).toContainText(CLASS);
  await expect(day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS })).toHaveCount(0);

  // The class now sees it as Friday's class, not today's.
  await switchTo(page, 'maya');
  await expect(page.getByTestId('workout-card').first()).toContainText('Next class');
  await expect(page.getByTestId('workout-card').first()).toContainText(CLASS);
});

test('desktop: drag a card to another day, then Undo', async ({ page }) => {
  test.skip(phone(), 'drag and drop is for a mouse; phones use the sheet');
  await openSchedule(page, 'week');
  const card = day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS });
  await card.dragTo(day(page, addDays(TODAY, 1)));
  await expect(page.getByTestId('toast')).toContainText(`Moved “${CLASS}”`);
  await expect(day(page, addDays(TODAY, 1)).getByTestId('sched-card')).toContainText(CLASS);
  await page.getByTestId('undo').click();
  await expect(day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS })).toHaveCount(1);
  await expect(day(page, addDays(TODAY, 1)).getByTestId('sched-card')).toHaveCount(0);
  await page.reload(); // the server agrees
  await expect(day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS })).toHaveCount(1);
  // Past days take no drops and offer no "+ Schedule".
  await expect(day(page, '2026-12-07').getByTestId('sched-add')).toHaveCount(0);
});

test('+ Schedule on an empty day: pick a past workout, the day is filled in, it lands there', async ({ page }) => {
  await openSchedule(page, 'week');
  const sat = addDays(TODAY, 3);
  await day(page, sat).getByTestId('sched-add').click();
  const pick = page.getByTestId('sched-pick');
  await expect(pick).toContainText('Drafts');
  await expect(pick.getByTestId('pick-template-4x2')).toBeVisible();
  await pick.getByTestId('pick-past').filter({ hasText: 'Lower Back, Triceps & Glutes' }).first().click();
  await expect(page.getByTestId('day-pick')).toHaveValue(sat);
  await expect(page.getByTestId('day-pick')).toHaveAttribute('min', TODAY);
  await expect(page.getByTestId('confirm-line')).toContainText('Whole class will see Lower Back, Triceps & Glutes on Sat, Dec 12');
  await page.getByTestId('publish-again-confirm').click();
  await expect(page.getByRole('heading', { name: 'Sent again' })).toBeVisible();
  await page.getByTestId('see-schedule').click();
  await expect(day(page, sat)).toHaveClass(/focus/);
  await expect(day(page, sat).getByTestId('sched-card')).toContainText('Lower Back, Triceps & Glutes');
});

test('+ Schedule a draft: the publish page has the day filled in', async ({ page }) => {
  await page.getByTestId('example-4x2').click(); // a draft with moves
  await expect(page.getByTestId('preview-publish')).toBeVisible();
  await page.goto('/#/studio/schedule'); // the builder has no tab bar
  await page.getByTestId('view-week').click();
  await day(page, addDays(TODAY, 1)).getByTestId('sched-add').click();
  await page.getByTestId('pick-draft').first().click();
  await expect(page.getByTestId('confirm-line')).toContainText('on Tomorrow');
  await expect(page.getByTestId('day-pick')).toHaveValue(addDays(TODAY, 1));
});

test('class days (Settings → Class schedule): a class day with no class workout is flagged, with a shortcut', async ({ page }) => {
  await openSchedule(page, 'week');
  await expect(page.getByTestId('class-flag')).toHaveCount(0); // nothing assumed until set
  await page.getByTestId('studio-tab-settings').click();
  await page.getByTestId('settings-link-admin').click();
  await page.getByTestId('settings-link-class').click();
  await page.getByTestId('class-day-3').click(); // Wed
  await page.getByTestId('class-day-5').click(); // Fri
  await page.getByTestId('class-time').fill('06:15');
  await expect(page.getByTestId('class-day-5')).toHaveAttribute('aria-pressed', 'true');
  await openSchedule(page, 'week');
  await expect(day(page, TODAY)).toContainText('Class · 6:15 am');
  await expect(day(page, TODAY).getByTestId('class-flag')).toHaveCount(0); // today has its class
  const fri = day(page, addDays(TODAY, 2)).getByTestId('class-flag');
  await expect(fri).toHaveText(/Fri: no class workout yet/);
  await fri.getByRole('button', { name: 'Schedule' }).click();
  await expect(page.getByRole('dialog')).toContainText('Schedule for Fri, Dec 11');
  await page.keyboard.press('Escape');
  await page.getByTestId('view-month').click();
  await expect(page.getByTestId(`mday-${addDays(TODAY, 2)}`)).toHaveClass(/missing/);
});

test('unpublish asks first and says whether anyone has started it; edit as a new workout', async ({ page }) => {
  await openSchedule(page, 'week');
  await day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS }).click();
  await expect(page.getByTestId('act-unpublish')).toHaveText('Take it down');
  await page.getByTestId('act-unpublish').click();
  await expect(page.getByTestId('runs-note')).toHaveText('Nobody has started it yet.');
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page.keyboard.press('Escape');

  // Someone starts it (the timer tells the server once), then Annie looks again.
  const pubId = (await day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS }).getAttribute('data-pub'))!;
  expect((await page.request.post(`/api/publications/${pubId}/started`, { data: {} })).ok()).toBe(true);
  await page.reload();
  await day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS }).click();
  await page.getByTestId('act-unpublish').click();
  await expect(page.getByTestId('runs-note')).toContainText('1 person has already started it');
  await page.getByTestId('unpublish-yes').click();
  await expect(day(page, TODAY).getByTestId('sched-card').filter({ hasText: CLASS })).toContainText('Taken down');

  await day(page, TODAY).getByTestId('sched-card').filter({ hasText: 'Hotel gym' }).click();
  await page.getByTestId('act-edit').click();
  await expect(page.getByTestId('preview-publish')).toBeVisible(); // the builder, on a new copy
});

test('Workouts home: a "Next up" card links to Schedule; the recent past workouts stay below it', async ({ page }) => {
  await page.goto('/#/studio');
  const next = page.getByTestId('next-up');
  await expect(next).toContainText(CLASS);
  await expect(next).toContainText('Today');
  await expect(page.locator('.pub-row')).toHaveCount(0); // the upcoming list moved to Schedule
  await expect(page.getByTestId('recent-row').first()).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Schedule', exact: true })).toBeVisible();
  await expect(day(page, TODAY)).toHaveClass(/focus/);
});

test('clients see "This week" only when Settings says so, and only their own', async ({ page }) => {
  // A class workout later this week, and one for Jordan (not Maya).
  const pubs = (await (await page.request.get('/api/publications')).json()) as { id: string; date: string; snapshot: { title: string } }[];
  const lbtg = pubs.find((p) => p.snapshot.title === 'Lower Back, Triceps & Glutes' && p.date === addDays(TODAY, -2))!;
  for (const [audience, date, key] of [[{ type: 'class' }, addDays(TODAY, 2), 'wk-1'], [{ type: 'person', clientId: 'c_jordan' }, addDays(TODAY, 1), 'wk-2']] as const) {
    expect((await page.request.post(`/api/publications/${lbtg.id}/republish`, { data: { audience, date, idempotencyKey: key } })).ok()).toBe(true);
  }
  await switchTo(page, 'maya');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
  await expect(page.getByTestId('this-week')).toHaveCount(0); // off: exactly as before

  await switchTo(page, 'annie');
  await page.goto('/#/studio/settings/admin/upcoming');
  await page.getByTestId('see-upcoming-this-week').click();
  await expect(page.getByTestId('see-upcoming-this-week')).toHaveAttribute('aria-checked', 'true');
  await switchTo(page, 'maya');
  const week = page.getByTestId('this-week');
  await expect(week).toContainText('Lower Back, Triceps & Glutes');
  await expect(week).toContainText('Fri, Dec 11 · Class');
  await expect(week.locator('li')).toHaveCount(1); // not Jordan's
});

test('a client’s saved offline copy follows the move (same workout, new day)', async ({ page, browser }) => {
  const savedDate = (id: string) => page.evaluate((key) => new Promise<string | undefined>((resolve) => {
    const req = indexedDB.open('annie-offline');
    req.onsuccess = () => { const g = req.result.transaction('kv').objectStore('kv').get(key); g.onsuccess = () => resolve(g.result?.date); };
  }), `pub:${id}`);
  const pubId = (await (await page.request.get('/api/publications')).json() as { id: string; date: string; snapshot: { title: string } }[])
    .find((p) => p.snapshot.title === CLASS && p.date === TODAY)!.id;
  // Maya's phone: she opens it, which saves it on her device.
  await switchTo(page, 'maya');
  await page.goto(`/#/workout/${pubId}`);
  await expect.poll(() => savedDate(pubId)).toBe(TODAY);

  // Annie, on her own device, moves it to tomorrow.
  const studio = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const annie = await studio.newPage();
  await annie.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  const trainer = ((await (await annie.request.get('/api/dev/users')).json()) as { id: string; role: string }[]).find((u) => u.role === 'trainer')!;
  await annie.request.post('/api/dev/login', { data: { userId: trainer.id } });
  expect((await annie.request.post(`/api/publications/${pubId}/move`, { data: { date: addDays(TODAY, 1), today: TODAY, idempotencyKey: 'offline-follow' } })).ok()).toBe(true);
  await studio.close();

  // Maya's app loads Today once online: her saved copy now says tomorrow (one copy, not two).
  await page.goto('/#/today');
  await page.reload();
  await expect(page.getByTestId('workout-card').first()).toContainText('Next class');
  await expect.poll(() => savedDate(pubId)).toBe(addDays(TODAY, 1));
});
