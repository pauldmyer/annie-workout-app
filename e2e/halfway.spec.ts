import { expect, test } from '@playwright/test';
import { holdClock, pastLeadIn, recordCues, signInAs } from './helpers';

// "That's halfway": once per work interval at exactly half its length, queued through the
// approved voice, shown on screen, never in rests, never replayed after resume.
test('"That\'s halfway" at 22.5 s of a 45 s move, once', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await holdClock(page); // exact times below: the timer moves only with runFor
  await page.getByTestId('pl-start').click();
  await pastLeadIn(page);
  const halfway = page.getByTestId('halfway');
  await expect(page.getByTestId('clock')).toHaveText('0:45');

  await page.clock.runFor(22_300);
  await expect(halfway).toHaveCount(0);
  await page.clock.runFor(400); // 22.7 s
  await expect(halfway).toHaveText('Halfway');
  expect(await rec.assetKeys()).toContain('halfway'); // loaded with the other clips, before Start
  expect((await rec.cues()).filter((c) => c === 'halfway')).toHaveLength(1);
  await page.clock.runFor(3_000);
  await expect(halfway).toHaveCount(0); // brief

  // Pause and resume after the midpoint: no replay.
  await page.getByTestId('toggle').click();
  await page.clock.runFor(10_000);
  await page.getByTestId('toggle').click();
  await page.clock.runFor(23_000); // 25.7 s + 23 s = 48.7 s: 3.7 s into the 15 s rest
  await expect(page.getByTestId('phase')).toHaveText('Rest');
  await page.clock.runFor(7_000); // midpoint of the rest passes
  await expect(halfway).toHaveCount(0);

  const cues = await rec.cues();
  expect(cues.filter((c) => c === 'halfway')).toHaveLength(1);
  expect(cues).toContain('rest'); // straight into "Rest.", no "Time."
  expect(cues.join(' ')).not.toMatch(/\btime\b/);
  expect(await rec.spoken()).toBe(0);
});

test('"Halfway" still shows with the sound off, and nothing is spoken', async ({ page }) => {
  const rec = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await page.getByTestId('sound').click();
  await page.getByTestId('pl-start').click();
  await pastLeadIn(page);
  await page.clock.runFor(22_700);
  await expect(page.getByTestId('halfway')).toHaveText('Halfway');
  expect(await rec.cues()).toEqual([]);
});
