import { expect, type Page } from '@playwright/test';

// Who a test acts as. Every spec signs in through here, so the specs don't care how
// signing in works (prototype "View as" bar today, the dev-only login helper later).
export type Who = 'annie' | 'maya' | 'jordan';

const CLIENT_IDS: Record<Exclude<Who, 'annie'>, string> = { maya: 'c_maya', jordan: 'c_jordan' };

/** Dev-only API (mounted by `npm run dev` / the Playwright server, never in production). */
async function devLogin(page: Page, who: Who) {
  let userId: string;
  if (who === 'annie') {
    const users = (await (await page.request.get('/api/dev/users')).json()) as { id: string; role: string }[];
    userId = users.find((u) => u.role === 'trainer')!.id;
  } else userId = CLIENT_IDS[who];
  const r = await page.request.post('/api/dev/login', { data: { userId } });
  expect(r.ok()).toBe(true);
}

/** Fresh demo data, signed in as `who`, landing on their home screen. */
export async function signInAs(page: Page, who: Who) {
  expect((await page.request.post('/api/dev/seed', { data: {} })).ok()).toBe(true);
  await devLogin(page, who);
  if (who === 'annie') {
    await page.goto('/#/studio');
    await expect(page.getByRole('heading', { name: 'Workouts' })).toBeVisible();
    return;
  }
  await page.goto('/#/today');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
}

/** Switch to another person in the same browser (replaces the session cookie). */
export async function switchTo(page: Page, who: Who) {
  await devLogin(page, who);
  await page.goto('/#/today');
  await page.reload();
}

/** The last email the dev server "sent" to `to` (printed to the terminal, never sent). */
export async function lastEmail(page: Page, to: string) {
  const sent = (await (await page.request.get('/api/dev/outbox')).json()) as { to: string; text: string }[];
  return [...sent].reverse().find((e) => e.to === to)!;
}

/** Counts real taps so the "copy, swap two, publish in 9 taps" claim stays honest. */
export function tapCounter() {
  let n = 0;
  return {
    async tap(locator: ReturnType<Page['locator']>) {
      n++;
      await locator.click();
    },
    get count() { return n; },
  };
}

/** A picker row by Annie's exact move name. */
export function pickRow(scope: Page | ReturnType<Page['locator']>, name: string) {
  const page = 'page' in scope ? scope.page() : scope;
  return scope.getByTestId('pick-row').filter({ has: page.locator('strong').getByText(name, { exact: true }) });
}
