import { expect, test, type Page } from '@playwright/test';
import { holdClock, pastLeadIn, signInAs } from './helpers';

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
