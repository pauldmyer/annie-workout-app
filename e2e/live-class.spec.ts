import { expect, test, type Browser, type Page } from '@playwright/test';
import { devLogin, signInAs } from './helpers';

// Join live class (Luke, Dec 14 2026): phones follow the class TV. The TV is a trainer's "Run on TV";
// a client taps "Join live class" on the Start screen and their phone waits, starts with the TV, and
// follows every Pause, Skip and Back. Someone arriving late joins where the class is. These run on the
// real clock (the phone reads the TV's presses about once a second), so waits allow a few seconds.

const SYNC = { timeout: 8000 };

/** A second person in their own browser (the TV, or a late client), signed in without resetting the demo. */
async function another(browser: Browser, who: 'annie' | 'jordan', size: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport: size, baseURL: test.info().project.use.baseURL });
  const page = await ctx.newPage();
  await devLogin(page, who); // before the app first loads, so it opens signed in
  return page;
}

/** Seconds left on a timer screen ("0:42" → 42). */
const secondsLeft = async (page: Page) => {
  const [m, s] = (await page.getByTestId('clock').textContent())!.split(':').map(Number);
  return s === undefined ? m! : m! * 60 + s;
};

test('a phone joins the live class: waits, starts with the TV, follows Pause, Skip and Back; a latecomer lands in step', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await signInAs(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).first().getByRole('link', { name: /Start/ }).first().click();
  await expect(page.getByTestId('pl-start')).toBeVisible();
  const pubId = /#\/play\/([^/?]+)/.exec(page.url())![1]!;

  // Maya joins before the class starts: her phone waits, silent, with no Start button.
  await page.getByTestId('live-join').click();
  await expect(page.getByTestId('live-waiting')).toContainText('Waiting for the class to start');
  await expect(page.getByTestId('pl-start')).toHaveCount(0);
  await expect(page.getByTestId('sound')).toHaveAttribute('aria-pressed', 'false');

  // Annie runs the class TV and starts it.
  const tv = await another(browser, 'annie', { width: 1280, height: 720 });
  await tv.goto(`/#/tv/${pubId}`);
  await expect(tv.getByTestId('live-lead-hint')).toBeVisible();
  await tv.getByTestId('pl-start').click();

  // Maya's phone starts too, and shows the bar instead of buttons.
  await expect(page.getByTestId('phase')).toHaveText('Starting in', SYNC);
  await expect(page.getByTestId('live-bar')).toContainText('Following the class TV');
  await expect(page.getByTestId('toggle')).toHaveCount(0);

  // Pause on the TV: the phone pauses.
  await tv.getByTestId('toggle').click();
  await expect(page.getByTestId('phase')).toHaveText('Paused', SYNC);
  await expect(page.getByTestId('live-bar')).toContainText('The class is paused');
  // Resume, then Skip the lead-in: the phone is on the first exercise, on the same second as the TV.
  await tv.getByTestId('toggle').click();
  await tv.getByTestId('skip').click();
  await expect(page.getByTestId('move')).toHaveText('Kettlebell High Pull', SYNC);
  await expect(page.getByTestId('phase')).toHaveText('Work');
  expect(Math.abs((await secondsLeft(page)) - (await secondsLeft(tv)))).toBeLessThanOrEqual(1);

  // Skip twice more (the rest, then to Dumbbell Overhead Press), then Back: both on the first exercise again.
  await tv.getByTestId('skip').click();
  await tv.getByTestId('skip').click();
  await expect(page.getByTestId('move')).toHaveText('Dumbbell Overhead Press', SYNC);
  await tv.getByTestId('back').click();
  await expect(page.getByTestId('move')).toHaveText('Kettlebell High Pull', SYNC);

  // Jordan arrives late and joins: he lands on the same exercise and second.
  const late = await another(browser, 'jordan', page.viewportSize()!);
  await late.goto(`/#/play/${pubId}`);
  await late.getByTestId('live-join').click();
  await expect(late.getByTestId('move')).toHaveText('Kettlebell High Pull', SYNC);
  expect(Math.abs((await secondsLeft(late)) - (await secondsLeft(tv)))).toBeLessThanOrEqual(1);
  await late.context().close();
  await tv.context().close();
});

test('"Start on my own instead" goes back to a normal timer; Join shows only for today’s class workouts', async ({ page }) => {
  await signInAs(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).first().getByRole('link', { name: /Start/ }).first().click();
  await page.getByTestId('live-join').click();
  await page.getByTestId('live-own').click();
  await expect(page.getByTestId('pl-start')).toBeVisible();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('toggle')).toBeVisible(); // her own buttons
  await expect(page.getByTestId('live-bar')).toHaveCount(0);

  // Maya's own "Hotel gym" workout (just for her, not a class): no Join.
  await page.goto('/#/today');
  await page.getByTestId('workout-card').filter({ hasText: 'Hotel gym' }).first().getByRole('link', { name: /Start/ }).first().click();
  await expect(page.getByTestId('pl-start')).toBeVisible();
  await expect(page.getByTestId('live-join')).toHaveCount(0);
});

test('Friday Circuit: a latecomer picks the station they’re at once, joins, and follows the class from there', async ({ page, browser }) => {
  test.setTimeout(120_000);
  // Annie sends a Friday Circuit for today and runs it on the TV, then skips to the 2nd station.
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('example-friday').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  const tvHref = (await page.getByRole('link', { name: 'Run on TV' }).getAttribute('href'))!;
  const pubId = tvHref.split('/').pop()!;
  await page.goto(tvHref);
  await page.getByTestId('pl-start').click();
  // Skip the lead-in and the warm-up to station 1, then its switch → station 2.
  for (let i = 0; i < 20; i++) {
    if (await page.getByTestId('station-board').isVisible() && (await page.getByTestId('phase').textContent()) === 'Work') break;
    await page.getByTestId('skip').click();
  }
  await expect(page.getByTestId('station-board')).toBeVisible();
  await page.getByTestId('skip').click();
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('where')).toContainText('Round 1 of 3');

  // A client at class, standing at station 5 right now.
  const maya = await another(browser, 'jordan', { width: 390, height: 844 }); // a client at class
  await maya.goto(`/#/play/${pubId}`);
  const fifth = (await maya.getByTestId('start-station-5').locator('.station-name').textContent())!;
  // She picks her station once, then joins: no second "which station?" (Luke, Dec 14 2026).
  await maya.getByTestId('start-station-5').click();
  // The Ready screen names her station's move, not the warm-up's first move (Luke, Dec 15 2026).
  await expect(maya.locator('.pl-first')).toContainText(`station 5: ${fifth}`);
  await maya.getByTestId('live-join').click();
  await expect(maya.getByTestId('move')).toHaveText(fifth, SYNC);
  await expect(maya.getByTestId('station-picker')).toHaveCount(0);
  await expect(maya.getByTestId('live-bar')).toBeVisible();
  await maya.context().close();
});
