import { expect, test } from '@playwright/test';
import { LEAD_IN_MS, noWarmup, recordCues, signInAs } from './helpers';

const openTimer = async (page: import('@playwright/test').Page) => {
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await expect(page.getByTestId('player')).toBeVisible();
};

test('lead-in: "Starting in ten seconds.", a 10 s timer, then the first exercise by name', async ({ page }) => {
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

test('lead-in beeps follow the countdown setting: 3 s → three low, then one high', async ({ page }) => {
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
  await expect(page.getByTestId('countdown-settings')).toHaveText('3s · Beeps'); // the defaults
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('clock')).toHaveText('10'); // "Starting in ten seconds."
  await expect.poll(rec.cues).toEqual(['startingIn']); // audio is running (it starts on real time)
  const tones = () => page.evaluate(() => (window as unknown as { __tones: number[] }).__tones);
  await page.clock.runFor(5_000);
  expect(await tones()).toEqual([]); // no beeps for the first seconds: not the full count from 10
  await page.clock.runFor(4_000); // 2.8 s left of the lead-in
  await expect.poll(async () => (await tones()).filter((f) => f === 880).length).toBe(3);
  expect((await tones()).filter((f) => Math.round(f) === 1319)).toHaveLength(1);
});

test('lead-in with a 5 s countdown: five low beeps, then the high one', async ({ page }) => {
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
  await page.getByTestId('countdown-5').click();
  await page.getByTestId('pl-start').click();
  await expect.poll(rec.cues).toEqual(['startingIn']);
  await page.clock.runFor(9_000);
  const tones = () => page.evaluate(() => (window as unknown as { __tones: number[] }).__tones);
  await expect.poll(async () => (await tones()).filter((f) => f === 880).length).toBe(5);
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
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  await page.getByTestId('preview-publish').click();
  await expect(page.getByTestId('tl-lead')).toContainText('Get ready');
  await expect(page.getByTestId('tl-lead')).toContainText('“Starting in 10 seconds” (not counted)');
  await expect(page.locator('.tl-row.end .tl-at')).toHaveText('53:55'); // 50:15 + the 3:40 warm-up
  // 16 exercises, Cardio, Run or Farmer Carry, Plank and the 8 different stretches (14, with sides) all say their
  // names. So do the warm-up's moves, except the three added Dec 8 2026 whose clips aren't rendered yet
  // (CLIP_PENDING in src/timer/voice-clips.test.ts): once they are, this line goes (toHaveCount(0)).
  await expect(page.getByTestId('voice-summary')).toHaveText('3 moves will say just “Start”.');
  await expect(page.getByTestId('lead-in-missing')).toHaveCount(0);
  await expect(page.locator('.meta-line')).toContainText('35 moves'); // different moves (27 + the 8 warm-up moves), not work intervals
  await expect(page.locator('main, .publish')).not.toContainText(/render-names|docs\/|frozen/);
});

test('dev voice check lists every clip, and the exercises still to render', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/voice-check');
  await expect(page.getByTestId('voice-clips').locator('li')).toHaveCount(135); // 132 rendered + the 3 original recordings
  // The three warm-up moves added Dec 8 2026, until Luke renders them (CLIP_PENDING in src/timer/voice-clips.test.ts).
  const missing = page.getByTestId('voice-missing').locator('strong');
  await expect(missing).toHaveCount(3);
  expect((await missing.allTextContents()).sort()).toEqual(['Cross Body Toe Touch', 'Front Lunge Twist', 'Walk-Outs']);
  await page.getByTestId('voice-clips').locator('li').filter({ hasText: 'Start goblet squat.' }).getByRole('button', { name: 'Re-render' }).click();
  await expect(page.getByTestId('redo-command')).toContainText('render-names.py --only goblet-squat');
});

test('preview: a move with no recorded name gets one plain line, nothing else about the voice', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-blank').click();
  await page.getByTestId('add-0').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Search exercises').fill('Zebra Hop');
  await dialog.getByRole('button', { name: 'Create “Zebra Hop”' }).click();
  await dialog.getByRole('radio', { name: 'Cardio' }).click();
  await dialog.getByRole('button', { name: 'Legs', exact: true }).click();
  await dialog.getByRole('button', { name: 'Add move' }).click();
  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('section-0').getByTestId('move-row')).toContainText('Zebra Hop');
  await noWarmup(page); // its new moves have no clip yet either
  await page.getByTestId('preview-publish').click();
  await expect(page.getByTestId('voice-summary')).toHaveText('1 move will say just “Start”.');
});
