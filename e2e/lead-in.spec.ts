import { expect, test } from '@playwright/test';
import { LEAD_IN_MS, recordCues, signInAs } from './helpers';

const openTimer = async (page: import('@playwright/test').Page) => {
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await expect(page.getByTestId('player')).toBeVisible();
};

test('lead-in: "Starting in.", the count from 10, then the first exercise by name', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await openTimer(page);
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('phase')).toHaveText('Starting in');
  await expect(page.getByTestId('where')).toHaveText('Get ready');
  await page.clock.runFor(300);
  expect(await rec.assetKeys()).toEqual(expect.arrayContaining(['startingIn', 'start:Kettlebell High Pull', 'start:Dumbbell Overhead Press', 'halfway']));
  await expect.poll(rec.cues).toEqual(['startingIn']);
  await page.clock.runFor(LEAD_IN_MS);
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('clock')).toHaveText('0:45'); // the lead-in is not part of the workout's time
  await page.clock.runFor(600); // with beeps (the default), the name follows the end tone
  await expect.poll(rec.cues).toEqual(['startingIn', 'start:Kettlebell High Pull']);
  // Each exercise says its name, after a rest too.
  await page.clock.runFor(45_000 + 15_000);
  await expect.poll(rec.cues).toEqual(['startingIn', 'start:Kettlebell High Pull', 'halfway', 'rest', 'start:Dumbbell Overhead Press']);

  // Resume does not replay the lead-in…
  await page.getByTestId('toggle').click();
  await page.getByTestId('toggle').click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  // …but "Start again" does.
  await page.clock.fastForward('01:00:00');
  await expect(page.getByRole('heading', { name: 'All done!' })).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('phase')).toHaveText('Starting in');
  expect(await rec.spoken()).toBe(0);
});

test('lead-in in Beeps mode: ten pips and the end tone, even with a 3 s countdown', async ({ page }) => {
  const rec = await recordCues(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __tones: number[] };
    w.__tones = [];
    const proto = window.AudioContext.prototype;
    const make = proto.createOscillator;
    proto.createOscillator = function (this: AudioContext) { const o = make.call(this); const start = o.start.bind(o); o.start = (when?: number) => { w.__tones.push(o.frequency.value); start(when); }; return o; };
  });
  await page.clock.install();
  await signInAs(page, 'maya');
  await openTimer(page);
  await page.getByTestId('style-beeps').click();
  await expect(page.getByTestId('countdown-settings')).toHaveText('3s · Beeps');
  await page.getByTestId('pl-start').click();
  // Audio starts on real time; on a phone it's ready long before the count begins 1.5 s in.
  await expect.poll(rec.cues).toEqual(['startingIn']);
  await page.clock.runFor(2_000); // into the count
  const tones = () => page.evaluate(() => (window as unknown as { __tones: number[] }).__tones);
  await expect.poll(async () => (await tones()).filter((f) => f === 880).length).toBe(10);
  expect((await tones()).filter((f) => f === 880)).toHaveLength(10);
  expect((await tones()).filter((f) => Math.round(f) === 1319)).toHaveLength(1);
});

test('Skip during the lead-in starts the first exercise now', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'maya');
  await openTimer(page);
  await page.getByTestId('pl-start').click();
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('clock')).toHaveText('0:45');
});

test('preview: "Get ready" is listed first and not counted', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('example-4x2').click();
  await page.getByTestId('preview-publish').click();
  await expect(page.getByTestId('tl-lead')).toContainText('Get ready');
  await expect(page.getByTestId('tl-lead')).toContainText('(not counted)');
  await expect(page.locator('.tl-row.end .tl-at')).toHaveText('51:00');
  // 16 exercises + Cardio, Run or Farmer Carry and Plank say their names; the 14 stretches wait for theirs.
  await expect(page.getByTestId('voice-summary')).toContainText('19 of 33 moves say their own name');
  await expect(page.getByTestId('voice-summary')).toContainText('Stretch 1, Stretch 2');
  await expect(page.getByTestId('voice-summary')).not.toContainText('Cardio');
  await expect(page.getByTestId('lead-in-missing')).toHaveCount(0);
});

test('dev voice check lists every clip, and no exercise is missing one', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/voice-check');
  await expect(page.getByTestId('voice-clips').locator('li')).toHaveCount(127); // 124 rendered + the 3 original recordings
  await expect(page.getByText('Every exercise in the bank says its name.')).toBeVisible();
  await page.getByTestId('voice-clips').locator('li').filter({ hasText: 'Start goblet squat.' }).getByRole('button', { name: 'Re-render' }).click();
  await expect(page.getByTestId('redo-command')).toContainText('render-names.py --only goblet-squat');
});
