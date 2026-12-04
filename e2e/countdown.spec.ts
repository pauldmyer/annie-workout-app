import { expect, test } from '@playwright/test';
import { pastLeadIn, signInAs } from './helpers';

// Countdown length (10/5/3) and style (spoken count or beeps): the client can change both
// mid-workout, the timer keeps running, and the choice is remembered on this device.
test('change the countdown to 3 s beeps mid-workout', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __tones: number[]; __spoken: number };
    w.__tones = [];
    w.__spoken = 0;
    const proto = (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext).prototype;
    const make = proto.createOscillator;
    proto.createOscillator = function (this: AudioContext) {
      const o = make.call(this);
      const start = o.start.bind(o);
      o.start = (when?: number) => { w.__tones.push(o.frequency.value); start(when); };
      return o;
    };
    if ('speechSynthesis' in window) window.speechSynthesis.speak = () => { w.__spoken++; };
  });
  await page.clock.install();
  await signInAs(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();

  // Default: a 3-second spoken count (shared/template-defaults.ts, pending Paul).
  const pill = page.getByTestId('countdown-settings');
  await expect(pill).toHaveText('3s · Count');
  await expect(page.getByTestId('countdown-3')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('style-voice')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('pl-start').click();
  await pastLeadIn(page);
  await page.clock.runFor(10_000);
  await expect(page.getByTestId('clock')).toHaveText('0:35');

  await pill.click();
  const sheet = page.getByRole('dialog', { name: 'Countdown' });
  await sheet.getByTestId('countdown-5').click();
  await sheet.getByTestId('countdown-3').click();
  await sheet.getByTestId('style-beeps').click();
  await expect(sheet.getByTestId('countdown-3')).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByTestId('style-beeps')).toHaveAttribute('aria-checked', 'true');
  await page.clock.runFor(5_000); // still running behind the sheet
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('clock')).toHaveText('0:30');
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(pill).toHaveText('3s · Beeps');

  // Into the last 3 seconds: 3 low pips (880 Hz) then the high end tone (~1319 Hz) are scheduled.
  await page.clock.runFor(27_500);
  const tones = await page.evaluate(() => (window as unknown as { __tones: number[] }).__tones);
  expect(tones.filter((f) => f === 880)).toHaveLength(3);
  expect(tones.filter((f) => Math.round(f) === 1319)).toHaveLength(1);

  // Remembered on this device (the reload lands back on this timer's Ready screen).
  await page.reload();
  await expect(page.locator('.pl-first')).toContainText('Kettlebell High Pull');
  await expect(page.getByTestId('countdown-settings')).toHaveText('3s · Beeps');
  await expect(page.getByTestId('countdown-3')).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => (window as unknown as { __spoken: number }).__spoken)).toBe(0);
});
