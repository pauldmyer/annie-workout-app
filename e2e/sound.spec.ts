import { expect, test, type Page } from '@playwright/test';
import { recordCues, signInAs } from './helpers';

// The timer's sound looks after itself (Luke, Dec 21 2026: Annie's phone was silent once, then fine).
// Each test makes this browser behave like an iPhone where it matters: the sound can only be woken
// inside a tap, and the phone can put it to sleep at any time. voice.js is unchanged.

type W = Window & { __ctxs: AudioContext[]; __inTap: boolean };

/** Keep every audio context the app makes, and (like iOS) only let resume() work inside a tap. */
async function phoneLikeAudio(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as W;
    w.__ctxs = [];
    // "Inside a tap" the way iOS means it: while the tap's own handlers run, not the seconds after.
    w.__inTap = false;
    for (const type of ['click', 'keydown', 'pointerup', 'touchend']) {
      window.addEventListener(type, () => { w.__inTap = true; setTimeout(() => { w.__inTap = false; }, 0); }, true);
    }
    const Real = window.AudioContext;
    class Tracked extends Real {
      constructor(o?: AudioContextOptions) { super(o); w.__ctxs.push(this); }
    }
    const resume = Real.prototype.resume;
    Real.prototype.resume = function (this: AudioContext) {
      if (!w.__inTap) return new Promise<void>(() => {}); // not in a tap: nothing happens
      return resume.call(this);
    };
    window.AudioContext = Tracked as typeof AudioContext;
  });
}
const lastCtx = (page: Page) => page.evaluate(() => { const c = (window as unknown as W).__ctxs; return { n: c.length, state: c[c.length - 1]?.state }; });
/** The phone puts the sound to sleep (a call, Siri, an alarm…). */
const phoneSuspends = (page: Page) => page.evaluate(() => { const c = (window as unknown as W).__ctxs; return c[c.length - 1]!.suspend(); });

const openTimer = async (page: Page) => {
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).getByTestId('start').click();
  await expect(page.getByTestId('player')).toBeVisible();
};

test('the phone puts the sound to sleep mid-workout: a bar says so, one tap wakes it, and the voice carries on', async ({ page }) => {
  await phoneLikeAudio(page);
  const rec = await recordCues(page);
  await signInAs(page, 'maya');
  await openTimer(page);
  await page.getByTestId('pl-start').click();
  await expect.poll(rec.cues).toEqual(['startingIn']);
  expect((await lastCtx(page)).state).toBe('running');
  await expect(page.getByTestId('wake-sound')).toHaveCount(0); // never shown while the sound works

  await phoneSuspends(page);
  await expect(page.getByTestId('wake-sound')).toBeVisible();
  await page.getByTestId('wake-sound').click();
  await expect(page.getByTestId('wake-sound')).toHaveCount(0);
  expect((await lastCtx(page)).state).toBe('running');

  // Any other tap on the timer wakes it too (here: Pause, then Resume).
  await phoneSuspends(page);
  await page.getByTestId('toggle').click();
  await expect.poll(async () => (await lastCtx(page)).state).toBe('running');
  await page.getByTestId('toggle').click();
  await expect(page.getByTestId('wake-sound')).toHaveCount(0);
  expect(await rec.spoken()).toBe(0); // never the browser's own voice
});

test('back from another app: fresh sound, and Resume starts it', async ({ page }) => {
  await phoneLikeAudio(page);
  await signInAs(page, 'maya');
  await openTimer(page);
  await page.getByTestId('pl-start').click();
  await expect.poll(async () => (await lastCtx(page)).state).toBe('running');
  const before = (await lastCtx(page)).n;

  // Away (another app, the lock screen, Control Center) and back.
  const visibility = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await visibility(true);
  await visibility(false);
  await expect(page.getByTestId('phase')).toHaveText('Paused');
  await expect.poll(async () => (await lastCtx(page)).n).toBe(before + 1); // a new one, not the old one
  expect(await page.evaluate(() => (window as unknown as W).__ctxs.at(-2)!.state)).toBe('closed');

  await page.getByTestId('toggle').click(); // Resume, a tap: the new sound starts
  await expect.poll(async () => (await lastCtx(page)).state).toBe('running');
  await expect(page.getByTestId('wake-sound')).toHaveCount(0);
});

test('a slow first load: it says the voice is on its way, and speaks when it\'s ready (it doesn\'t give up)', async ({ page }) => {
  const rec = await recordCues(page);
  // The clips the timer needs arrive 5 s late (a slow gym connection, the first time on this phone).
  await page.route((url) => url.pathname.startsWith('/timer/names/') && !url.pathname.endsWith('manifest.json'), async (route) => { await new Promise((r) => setTimeout(r, 5000)); await route.continue(); });
  await signInAs(page, 'maya');
  await openTimer(page);
  await page.getByTestId('pl-start').click();
  await expect(page.getByRole('status').filter({ hasText: 'Getting the voice ready…' })).toBeVisible({ timeout: 4500 });
  await expect.poll(rec.cues, { timeout: 10_000 }).toEqual(['startingIn']); // the opening line, late but not lost
  await expect(page.getByText('Getting the voice ready…')).toHaveCount(0);
  await expect(page.getByText(/Silent Mode/)).toHaveCount(0); // not the wrong hint
  await expect(page.getByTestId('wake-sound')).toHaveCount(0);
});

test('"Report a problem" brings what the sound did on this phone', async ({ page }) => {
  await phoneLikeAudio(page);
  await signInAs(page, 'maya');
  await openTimer(page);
  await page.getByTestId('pl-start').click();
  await expect.poll(async () => (await lastCtx(page)).state).toBe('running');
  await phoneSuspends(page);
  await page.getByTestId('wake-sound').click();
  await expect(page.getByTestId('wake-sound')).toHaveCount(0);

  await page.goto('/#/today');
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('settings-link-app').click();
  await page.getByTestId('settings-report').click();
  await page.getByTestId('problem-note').fill('The timer was quiet');
  await page.getByTestId('problem-save').click();
  const text = page.getByTestId('problem-text');
  await expect(text).toContainText('Sound on this device:');
  await expect(text).toContainText('audio suspended');
  await expect(text).toContainText('tapped "turn the sound back on"');
  // The times are the phone's own (the tests run on Denver time), with the time zone named; not UTC.
  const report = await text.innerText();
  expect(report).toMatch(/now \(\d\d-\d\d \d\d:\d\d:\d\d M[SD]T, this device's time\): audio /);
  expect(report).toMatch(/Time: \d{4}-\d\d-\d\d \d\d:\d\d:\d\d M[SD]T\n/);
  const reported = /Time: \S+ (\d\d:\d\d)/.exec(report)![1]!;
  const logged = /(\d\d):(\d\d):\d\d tapped "turn the sound back on"/.exec(report)!;
  const [hour, minute] = await page.evaluate(() => { const d = new Date(); return [d.getHours(), d.getMinutes()]; });
  const minutesAgo = (hour! * 60 + minute! - (Number(logged[1]) * 60 + Number(logged[2])) + 1440) % 1440;
  expect(minutesAgo).toBeLessThan(5);
  const [h, m] = reported.split(':').map(Number); // the Time line is on the same clock
  expect((hour! * 60 + minute! - (h! * 60 + m!) + 1440) % 1440).toBeLessThan(5);
});

test('an iPhone whose silent switch mutes the voice (before iOS 17) says so before Start', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1' });
    delete (Navigator.prototype as unknown as Record<string, unknown>).audioSession;
  });
  await signInAs(page, 'maya');
  await openTimer(page);
  await expect(page.getByTestId('silent-switch-hint')).toHaveText('Silent Mode mutes the voice on this iPhone: turn it off first.');
});

for (const device of [
  { name: 'a laptop', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', says: "iPhone audio mode doesn't apply (not an iPhone or iPad)" },
  { name: 'an Android phone', userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', says: "iPhone audio mode doesn't apply (not an iPhone or iPad)" },
  { name: 'an older iPhone', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1', says: 'iPhone audio mode not available (silent switch mutes)' },
]) {
  test(`"Report a problem" from ${device.name} says the right thing about the iPhone audio mode`, async ({ page }) => {
    await page.addInitScript((userAgent) => {
      Object.defineProperty(navigator, 'userAgent', { get: () => userAgent });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 }); // else a Mac with touch counts as an iPad
      delete (Navigator.prototype as unknown as Record<string, unknown>).audioSession;
    }, device.userAgent);
    await signInAs(page, 'maya');
    await page.goto('/#/settings/app');
    await page.getByTestId('settings-report').click();
    await page.getByTestId('problem-save').click();
    await expect(page.getByTestId('problem-text')).toContainText(device.says);
  });
}

test('a phone that can play through the silent switch shows no such line', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' });
    Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { type: 'auto' } });
  });
  await signInAs(page, 'maya');
  await openTimer(page);
  await expect(page.getByTestId('pl-start')).toBeVisible();
  await expect(page.getByTestId('silent-switch-hint')).toHaveCount(0);
});
