import { expect, test, type Page } from '@playwright/test';
import { devLogin, holdClock, pastLeadIn, signInAs } from './helpers';

// A paused workout (Annie, Dec 23 2026: "When I pause it the screen shuts down … if not I think I
// have to start over"). The screen stays awake while paused, for up to 15 minutes; and if the phone
// closes the app anyway, reopening the timer picks up at the same place (docs/timing-rules.md →
// "A paused workout").

/** A stand-in for the browser's screen wake lock that records what the timer asks for. */
async function fakeWakeLock(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __wake: string[] };
    w.__wake = [];
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          w.__wake.push('request');
          const listeners: (() => void)[] = [];
          const lock = {
            released: false,
            addEventListener: (_: string, fn: () => void) => listeners.push(fn),
            release: async () => { if (lock.released) return; lock.released = true; w.__wake.push('release'); listeners.forEach((f) => f()); },
          };
          return lock;
        },
      },
    });
  });
  /** Whether the screen is being held awake right now. */
  return async () => page.evaluate(() => {
    const log = (window as unknown as { __wake: string[] }).__wake;
    return log.filter((e) => e === 'request').length > log.filter((e) => e === 'release').length;
  });
}

async function openMayasWorkout(page: Page) {
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await expect(page.getByTestId('pl-start')).toBeVisible();
}

test('the screen stays awake while paused, for 15 minutes, and sleeps after', async ({ page }) => {
  const awake = await fakeWakeLock(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await openMayasWorkout(page);
  await holdClock(page);
  await page.getByTestId('pl-start').click();
  await pastLeadIn(page);
  await expect.poll(awake).toBe(true);

  await page.getByTestId('toggle').click(); // Pause
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  await page.clock.fastForward(60_000);
  expect(await awake()).toBe(true); // a minute's break: the phone doesn't lock
  await page.clock.fastForward(13 * 60_000);
  expect(await awake()).toBe(true);
  await page.clock.fastForward(2 * 60_000); // past 15 minutes: the phone may sleep again
  await expect.poll(awake).toBe(false);

  await page.getByTestId('toggle').click(); // Resume: awake again
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Pause');
  await expect.poll(awake).toBe(true);
});

test('paused, then the app is closed: reopening picks up at the same place', async ({ page }) => {
  await signInAs(page, 'maya');
  await openMayasWorkout(page);
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('phase')).toHaveText('Work', { timeout: 15_000 });
  await page.getByTestId('skip').click(); // into the rest
  await page.getByTestId('skip').click(); // the second exercise
  await page.getByTestId('toggle').click(); // Pause
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  const move = await page.getByTestId('move').first().textContent();
  const where = await page.getByTestId('where').textContent();
  const clock = await page.getByTestId('clock').textContent();

  await page.reload(); // what the iPhone does when it has closed the app in the background
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  await expect(page.getByTestId('move').first()).toHaveText(move!);
  await expect(page.getByTestId('where')).toHaveText(where!);
  await expect(page.getByTestId('clock')).toHaveText(clock!);
  await expect(page.getByRole('status')).toContainText('Picked up where you left off. Tap Resume to continue.');

  await page.getByTestId('toggle').click(); // Resume carries on from there
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Pause');
  await expect(page.getByTestId('move').first()).toHaveText(move!);

  // Closing the timer herself ("Your place won't be saved."): next time starts at the beginning.
  await page.getByRole('button', { name: 'Close timer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await openMayasWorkout(page);
  await expect(page.getByTestId('toggle')).toHaveCount(0);
});

/** Annie on her phone: today's class workout, Run on TV, paused on the second exercise. */
async function pausedOnTv(page: Page) {
  await page.getByTestId('pl-start').click();
  await page.getByTestId('skip').click(); // the lead-in
  await page.getByTestId('skip').click(); // into the rest
  await page.getByTestId('skip').click(); // the second exercise
  await expect(page.getByTestId('move').first()).toHaveText('Dumbbell Overhead Press');
}
test('a Friday Circuit picks up at the same station, without asking again', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('example-friday').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await page.getByTestId('sent-do').click();
  await page.getByTestId('start-station-3').click();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('phase')).not.toHaveText(/^Starting/, { timeout: 15_000 });
  await page.getByTestId('toggle').click(); // Pause
  const move = await page.getByTestId('move').first().textContent();

  await page.reload();
  await expect(page.getByTestId('station-picker')).toHaveCount(0);
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  await expect(page.getByTestId('move').first()).toHaveText(move!);
});

// Annie runs her class with Run on TV, from her phone (Dec 23 2026: this is where she lost her place).
test('Run on TV: closed while paused, it picks up at the same place, and a joined phone stays in step', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signInAs(page, 'annie');
  // A client joins the class on her own phone.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: test.info().project.use.baseURL });
  const maya = await ctx.newPage();
  await devLogin(maya, 'maya');
  await maya.goto('/#/today');
  await maya.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).first().getByTestId('start').click();
  await maya.getByTestId('live-join').click();
  const pubId = /#\/play\/([^/?]+)/.exec(maya.url())![1]!;

  await page.goto(`/#/tv/${pubId}`);
  await pausedOnTv(page);
  // The worst case: the pause never reaches the server, because the phone closed the app.
  let lost = 0;
  await page.route(`**/api/live/${pubId}`, (r) => { lost++; return r.abort(); });
  await page.getByTestId('toggle').click();
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  const where = await page.getByTestId('where').textContent();
  const clock = await page.getByTestId('clock').textContent();
  await page.waitForTimeout(3_000); // meanwhile Maya's phone, which never heard the pause, runs on

  expect(lost).toBeGreaterThan(0);
  await expect(maya.getByTestId('phase')).not.toHaveText('Paused');
  await page.reload();
  await page.unroute(`**/api/live/${pubId}`);
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  await expect(page.getByTestId('move').first()).toHaveText('Dumbbell Overhead Press');
  await expect(page.getByTestId('where')).toHaveText(where!);
  await expect(page.getByTestId('clock')).toHaveText(clock!);
  await expect(page.getByTestId('from-start')).toBeInViewport();

  await page.getByTestId('toggle').click(); // Resume
  await expect(page.getByTestId('from-start')).toHaveCount(0);
  const left = async (p: Page) => { const [m, s] = (await p.getByTestId('clock').textContent())!.split(':').map(Number); return m! * 60 + s!; };
  await expect.poll(async () => Math.abs((await left(maya)) - (await left(page))), { timeout: 10_000 }).toBeLessThanOrEqual(1);
  await expect(maya.getByTestId('move').first()).toHaveText('Dumbbell Overhead Press');
  await page.getByTestId('toggle').click(); // and it still follows
  await expect(maya.getByTestId('phase')).toHaveText('Paused', { timeout: 8_000 });
  await ctx.close();
});

test('Run on TV: the next class can start from the beginning instead', async ({ page }) => {
  await signInAs(page, 'annie');
  const pubs = await page.evaluate(async () => (await (await fetch('/api/publications')).json()) as { id: string; snapshot: { title: string }; audience: { type: string } }[]);
  const id = pubs.find((p) => p.snapshot.title === 'Upper Back, Shoulders & Legs' && p.audience.type === 'class')!.id;
  await page.goto(`/#/tv/${id}`);
  await pausedOnTv(page);
  await page.getByTestId('toggle').click();
  await page.reload();
  await page.getByTestId('from-start').click();
  await page.getByTestId('start-over-no').click(); // a slip: the place is still there
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  await page.getByTestId('from-start').click();
  await page.getByTestId('start-over-yes').click();
  await expect(page.getByTestId('pl-start')).toBeVisible();
  await page.reload(); // and it stays forgotten
  await expect(page.getByTestId('pl-start')).toBeVisible();
});

test('Run on TV: a Friday Circuit comes back on its station board, also on a phone held sideways', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('example-friday').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await page.goto((await page.getByRole('link', { name: 'Run on TV' }).getAttribute('href'))!);
  await page.getByTestId('pl-start').click();
  for (let i = 0; i < 20; i++) {
    if (await page.getByTestId('station-board').isVisible() && (await page.getByTestId('phase').textContent()) === 'Work') break;
    await page.getByTestId('skip').click();
  }
  await page.getByTestId('toggle').click();
  const where = await page.getByTestId('where').textContent();
  await page.setViewportSize({ width: 667, height: 375 });
  await page.reload();
  await expect(page.getByTestId('station-board')).toBeVisible();
  await expect(page.getByTestId('where')).toHaveText(where!);
  // The extra line fits: Resume and the way back to the beginning are both on screen, nothing scrolls.
  await expect(page.getByTestId('toggle')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('from-start')).toBeInViewport({ ratio: 1 });
});
