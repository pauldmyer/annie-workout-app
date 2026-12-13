import { expect, test } from '@playwright/test';
import { pastLeadIn, signInAs } from './helpers';

// Timer on a real snapshot with a fake clock: work → rest → +30 → pause → skip → done.
// The engine is deadline-based, so a single big jump must land on "done" (late-tick catch-up).
test('timer: work → rest → +30 → pause → skip → done', async ({ page }) => {
  // Browser speech must never be used. Spy on it before any app code runs.
  await page.addInitScript(() => {
    (window as unknown as { __spoken: number }).__spoken = 0;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.speak = () => { (window as unknown as { __spoken: number }).__spoken++; };
    }
  });
  await page.clock.install();
  await signInAs(page, 'maya');

  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await expect(page.getByTestId('player')).toBeVisible();
  await expect(page.locator('.pl-first')).toContainText('Kettlebell High Pull');
  await page.getByTestId('pl-start').click();

  // "Get ready": the count from 10 and the first move, before the workout's own time starts.
  await expect(page.getByTestId('clock')).toHaveText('10');
  await expect(page.getByTestId('move')).toHaveText('Kettlebell High Pull');
  await pastLeadIn(page);

  const phase = page.getByTestId('phase');
  const clock = page.getByTestId('clock');
  const move = page.getByTestId('move');
  const addRest = page.getByTestId('add-rest');

  await expect(phase).toHaveText('Work');
  await expect(clock).toHaveText('0:45');
  await expect(move).toHaveText('Kettlebell High Pull');
  await expect(addRest).toBeDisabled(); // +30 only during a rest

  await page.clock.runFor(10_000);
  await expect(clock).toHaveText('0:35');

  // Natural end of work → rest, showing the next move large.
  await page.clock.runFor(35_000);
  await expect(phase).toHaveText('Rest');
  await expect(clock).toHaveText('0:15');
  await expect(move).toHaveText('Dumbbell Overhead Press');
  await expect(page.locator('.pl-label')).toHaveText('Up next — grab your weights');

  // +30 extends the rest.
  await expect(addRest).toBeEnabled();
  await addRest.click();
  await expect(clock).toHaveText('0:45');

  // Pause keeps the remaining time.
  await page.clock.runFor(5_000);
  await expect(clock).toHaveText('0:40');
  await page.getByTestId('toggle').click();
  await expect(phase).toHaveText('Paused');
  await page.clock.runFor(60_000);
  await expect(clock).toHaveText('0:40');
  await page.getByTestId('toggle').click();
  await expect(phase).toHaveText('Rest');

  // Skip starts the next step from now.
  await page.getByTestId('skip').click();
  await expect(phase).toHaveText('Work');
  await expect(move).toHaveText('Dumbbell Overhead Press');
  await expect(clock).toHaveText('0:45');

  // One late jump past the end of the workout catches up and finishes.
  await page.clock.fastForward('01:00:00');
  await expect(page.getByRole('heading', { name: 'All done!' })).toBeVisible();

  expect(await page.evaluate(() => (window as unknown as { __spoken: number }).__spoken)).toBe(0);
});

test('between sets: the line fits what is next, Cardio is a beating heart, "Run or Farmer Carry" shows both', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'annie');
  // The 4x2 example has the 4x2 between-sets block (Rest · Cardio · Rest · Run or Farmer Carry · Break).
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Run on TV' }).click();
  await page.getByTestId('pl-start').click();
  await pastLeadIn(page);
  const phase = page.getByTestId('phase');
  const move = page.getByTestId('move');
  const line = page.getByTestId('up-next-line');
  // Skip to the rest before Cardio (end of set 1).
  for (let i = 0; i < 40; i++) {
    if ((await phase.textContent()) === 'Rest' && (await move.textContent()) === 'Cardio') break;
    await page.getByTestId('skip').click();
  }
  await expect(move).toHaveText('Cardio');
  await expect(line).toHaveText('Up next — get your heart rate up');
  await expect(page.getByTestId('pl-art').getByTestId('heart-art')).toBeVisible();
  await page.getByTestId('skip').click();
  await expect(phase).toHaveText('Between sets');
  await expect(page.getByTestId('pl-art').getByTestId('heart-art')).toBeVisible();
  await page.getByTestId('skip').click();
  await expect(move).toHaveText('Run or Farmer Carry');
  await expect(line).toHaveText('Up next — run, or grab heavy dumbbells');
  await expect(page.getByTestId('pl-art')).toHaveClass(/pair/);
  await expect(page.getByTestId('pl-art').locator('.pose-loop')).toHaveCount(2);
  await expect(page.getByTestId('pl-art')).toContainText('or');
});

// Luke, Dec 13 2026: "Leave this workout?" was the browser's gray box. Now it's the app's own pop-up.
test('leaving mid-workout asks in the app\'s own pop-up: Keep going stays, Leave leaves', async ({ page }) => {
  page.on('dialog', () => { throw new Error('a browser pop-up appeared'); });
  await signInAs(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await page.getByTestId('pl-start').click();
  await page.getByRole('button', { name: 'Close timer' }).click();
  const ask = page.getByRole('dialog', { name: 'Leave this workout?' });
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('Your place won’t be saved.');
  await page.getByTestId('leave-workout-no').click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByTestId('player')).toBeVisible();
  await page.getByRole('button', { name: 'Close timer' }).click();
  await page.getByTestId('leave-workout-yes').click();
  await expect(page.getByTestId('player')).toHaveCount(0);
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
});
