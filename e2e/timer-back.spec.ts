import { expect, test, type Page } from '@playwright/test';
import { holdClock, LEAD_IN_MS, pastLeadIn, recordCues, signInAs } from './helpers';

// Back (docs/timing-rules.md → Back), like a music player's back button: more than 3 s into an
// exercise it restarts it; in its first 3 s (or a second tap within 3 s) it goes to the previous
// exercise, passing over the rest; during a rest, to the exercise just finished. Paused stays paused.
// The card "Upper Back, Shoulders & Legs": 4 sets × 4 moves, 2× through, 45/15. Kettlebell High Pull
// (0:00), rest, Dumbbell Overhead Press (1:00), …, round 2 of set 1 opens at 4:00.

const FIRST = 'Kettlebell High Pull';
const SECOND = 'Dumbbell Overhead Press';

async function startWorkout(page: Page) {
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await holdClock(page); // exact times below: the timer moves only with runFor
  await page.getByTestId('pl-start').click();
  await pastLeadIn(page);
  await expect(page.getByTestId('move')).toHaveText(FIRST);
}
const progress = (page: Page) => page.locator('.pl-progress span').evaluate((el) => parseFloat((el as HTMLElement).style.width));

test('Back more than 3 s in restarts the exercise from its full length, and says its name again', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await startWorkout(page);
  await page.clock.runFor(10_000); // with beeps (the default), the name follows the lead-in's end tone
  await expect(page.getByTestId('clock')).toHaveText('0:35');
  await expect.poll(rec.cues).toEqual(['startingIn', `start:${FIRST}`]);
  expect(await progress(page)).toBeGreaterThan(0);

  const back = page.getByTestId('back');
  await expect(back).toHaveAccessibleName('Back: restart this exercise');
  await back.click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('clock')).toHaveText('0:45');
  await expect(page.getByTestId('move')).toHaveText(FIRST);
  expect(await progress(page)).toBe(0); // the progress bar follows straight away
  await expect.poll(rec.cues).toEqual(['startingIn', `start:${FIRST}`, `start:${FIRST}`]);
  // From now: the full 45 s, then the rest.
  await page.clock.runFor(44_000);
  await expect(page.getByTestId('clock')).toHaveText('0:01');
  await page.clock.runFor(1_000);
  await expect(page.getByTestId('phase')).toHaveText('Rest');
  expect(await rec.spoken()).toBe(0);
});

test('Back in the first 3 s goes to the previous exercise, passing over the rest; again → the lead-in', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await startWorkout(page);
  const where = await page.getByTestId('where').textContent();
  await page.clock.runFor(60_000 + 1_000); // 1 s into the second exercise
  await expect(page.getByTestId('move')).toHaveText(SECOND);
  const back = page.getByTestId('back');
  await expect(back).toHaveAccessibleName('Back: previous exercise');
  await back.click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('move')).toHaveText(FIRST);
  await expect(page.getByTestId('clock')).toHaveText('0:45');
  await expect(page.getByTestId('where')).toHaveText(where!);
  expect(await progress(page)).toBe(0);
  await expect.poll(async () => (await rec.cues()).at(-1)).toBe(`start:${FIRST}`);

  // A second tap within 3 s: the first exercise has nothing before it but the lead-in.
  await page.clock.runFor(1_000);
  await expect(back).toHaveAccessibleName('Back: start the get-ready countdown again');
  await back.click();
  await expect(page.getByTestId('phase')).toHaveText('Starting in');
  await expect(page.getByTestId('clock')).toHaveText('10');
  await expect(page.getByTestId('where')).toHaveText('Get ready');
  await expect.poll(async () => (await rec.cues()).at(-1)).toBe('startingIn');
  await page.clock.runFor(LEAD_IN_MS);
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('clock')).toHaveText('0:45');
});

test('Back across rounds: "Round 2 of 2" → the last move of round 1, and the line updates at once', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'maya');
  await startWorkout(page);
  await page.clock.runFor(240_000 + 500);
  await expect(page.getByTestId('move')).toHaveText(FIRST);
  await expect(page.getByTestId('where')).toContainText('Round 2 of 2');
  await page.getByTestId('back').click();
  await expect(page.getByTestId('where')).toContainText('Round 1 of 2');
  await expect(page.getByTestId('move')).not.toHaveText(FIRST);
  await expect(page.getByTestId('clock')).toHaveText('0:45');
});

test('Back during a rest goes to the exercise just finished, and drops a "+30"', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'maya');
  await startWorkout(page);
  await page.clock.runFor(47_000);
  await expect(page.getByTestId('phase')).toHaveText('Rest');
  await expect(page.getByTestId('back')).toHaveAccessibleName('Back: previous exercise');
  await page.getByTestId('add-rest').click();
  await expect(page.getByTestId('clock')).toHaveText('0:43');
  await page.getByTestId('back').click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('move')).toHaveText(FIRST);
  await expect(page.getByTestId('clock')).toHaveText('0:45');
  await expect(page.getByTestId('add-rest')).toBeDisabled();
  // The rest comes round again at its own 0:15.
  await page.clock.runFor(45_000);
  await expect(page.getByTestId('phase')).toHaveText('Rest');
  await expect(page.getByTestId('clock')).toHaveText('0:15');
});

test('Back while paused moves and stays paused; Resume says the name', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await startWorkout(page);
  await page.clock.runFor(60_000 + 10_000); // 10 s into the second exercise
  await page.getByTestId('toggle').click();
  await expect(page.getByTestId('phase')).toHaveText('Paused');
  const cuesBefore = (await rec.cues()).length;

  await page.getByTestId('back').click(); // restart it
  await expect(page.getByTestId('phase')).toHaveText('Paused');
  await expect(page.getByTestId('move')).toHaveText(SECOND);
  await expect(page.getByTestId('clock')).toHaveText('0:45');
  await page.clock.runFor(20_000);
  await expect(page.getByTestId('clock')).toHaveText('0:45');
  await page.getByTestId('back').click(); // still at its start: the previous exercise
  await expect(page.getByTestId('phase')).toHaveText('Paused');
  await expect(page.getByTestId('move')).toHaveText(FIRST);
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Resume');
  expect((await rec.cues()).length).toBe(cuesBefore); // nothing plays while paused

  await page.getByTestId('toggle').click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect.poll(async () => (await rec.cues()).at(-1)).toBe(`start:${FIRST}`);
  await page.clock.runFor(5_000);
  await expect(page.getByTestId('clock')).toHaveText('0:40');
});

test('cues after Back: nothing from the step left plays late; halfway once for the new run', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await startWorkout(page);
  await page.clock.runFor(22_000); // half a second before this run's "That's halfway"
  await page.getByTestId('back').click();
  await expect(page.getByTestId('clock')).toHaveText('0:45');
  await page.clock.runFor(2_000); // the old midpoint has passed: quiet
  await expect(page.getByTestId('halfway')).toHaveCount(0);
  expect(await rec.cues()).not.toContain('halfway');
  await page.clock.runFor(20_700); // 22.7 s into the new run
  await expect(page.getByTestId('halfway')).toHaveText('Halfway');
  expect((await rec.cues()).filter((c) => c === 'halfway')).toHaveLength(1);

  // Back 1 s before the rest: "Rest." must not play for the run that was left.
  await page.clock.runFor(21_300); // 44 s in
  await page.getByTestId('back').click();
  await page.clock.runFor(3_000);
  await expect(page.getByTestId('phase')).toHaveText('Work');
  expect(await rec.cues()).not.toContain('rest');
  expect((await rec.cues()).filter((c) => c === 'halfway')).toHaveLength(1);
  // Then the new run carries on as normal: its halfway, then "Rest.".
  await page.clock.runFor(43_000);
  await expect(page.getByTestId('phase')).toHaveText('Rest');
  await page.clock.runFor(5_000); // "Rest." follows the end tone (on the audio clock)
  await expect.poll(async () => (await rec.cues()).filter((c) => c === 'halfway').length).toBe(2);
  await expect.poll(rec.cues).toContain('rest');
  expect(await rec.spoken()).toBe(0);
});

test('Back after the end runs the last exercise again: offline, and "started" is sent only once', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'maya');
  // Every write the timer makes to the server (only the one "started" signal is expected).
  const writes: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/') && r.method() !== 'GET') writes.push(`${r.method()} ${new URL(r.url()).pathname}`); });
  await startWorkout(page);
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatch(/^POST \/api\/publications\/[^/]+\/started$/);
  await page.context().setOffline(true);
  await page.getByTestId('back').click();
  await page.clock.runFor(1_000);
  await page.getByTestId('back').click();
  await expect(page.getByTestId('phase')).toHaveText('Starting in');
  await page.clock.fastForward('01:00:00');
  await expect(page.getByRole('heading', { name: 'All done!' })).toBeVisible();
  await page.getByTestId('back-done').click();
  await expect(page.getByTestId('phase')).not.toHaveText('Paused');
  await expect(page.getByTestId('toggle')).toHaveAccessibleName('Pause');
  await expect(page.getByTestId('clock')).toHaveText('0:45');
  await page.clock.runFor(46_000);
  await expect(page.getByRole('heading', { name: 'All done!' })).toBeVisible();
  expect(writes).toHaveLength(1);
});

test('class TV: ← is Back, and the hint says so', async ({ page }) => {
  // A phone on iOS 17 or later, as real ones are: Playwright's WebKit has no navigator.audioSession, so
  // the timer would take it for an older iPhone and show the Silent Mode line in place of this hint.
  await page.addInitScript(() => { if (!('audioSession' in navigator)) Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { type: 'auto' } }); });
  await page.clock.install();
  await signInAs(page, 'annie');
  await page.goto('/#/studio/schedule');
  await page.getByTestId('view-week').click();
  await page.getByTestId('sched-card').first().click();
  await page.getByTestId('act-tv').click();
  await expect(page.locator('.pl-fine')).toHaveText('Space = pause/resume · ← back · → skip · + add 30 s rest');
  await holdClock(page);
  await page.getByTestId('pl-start').click();
  await page.keyboard.press('ArrowRight'); // skip the lead-in
  await expect(page.getByTestId('phase')).not.toHaveText('Starting in');
  const first = await page.getByTestId('move').textContent();
  const length = await page.getByTestId('clock').textContent();
  await page.clock.runFor(10_000);
  await expect(page.getByTestId('clock')).not.toHaveText(length!);
  await page.keyboard.press('ArrowLeft'); // restart
  await expect(page.getByTestId('clock')).toHaveText(length!);
  await expect(page.getByTestId('move')).toHaveText(first!);
  await page.keyboard.press('ArrowLeft'); // within 3 s: before the first exercise is the lead-in
  await expect(page.getByTestId('phase')).toHaveText('Starting in');
});

// Four controls on the smallest iPhone (320 px), at the normal and the largest text size: each at least
// 44 px, all on screen and side by side in order, and Pause the largest.
for (const size of ['normal', 'largest'] as const) {
  test(`the four controls fit an iPhone SE (320 px), ${size} text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript((s) => localStorage.setItem('text-size', JSON.stringify(s)), size);
    await page.clock.install();
    await signInAs(page, 'maya');
    await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
    await page.getByTestId('pl-start').click();
    await page.getByTestId('skip').click();
    await expect(page.getByTestId('phase')).toHaveText('Work');
    const ids = ['back', 'toggle', 'skip', 'add-rest'];
    const boxes = [];
    for (const id of ids) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.width, `${id} width`).toBeGreaterThanOrEqual(44);
      expect(box.height, `${id} height`).toBeGreaterThanOrEqual(44);
      expect(box.x, `${id} left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${id} right`).toBeLessThanOrEqual(320);
      expect(box.y + box.height, `${id} bottom`).toBeLessThanOrEqual(568);
      // Labels fit their buttons (no text spilling out).
      expect(await page.getByTestId(id).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${id} label fits`).toBe(true);
      boxes.push(box);
    }
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.x, `${ids[i]} after ${ids[i - 1]}`).toBeGreaterThanOrEqual(boxes[i - 1]!.x + boxes[i - 1]!.width);
    const [b, pause, skip, rest] = boxes;
    expect(pause!.width).toBeGreaterThan(Math.max(b!.width, skip!.width, rest!.width));
    expect(pause!.height).toBeGreaterThanOrEqual(Math.max(b!.height, skip!.height, rest!.height));
    await expect(page.getByTestId('back')).toContainText('Back');
  });
}
