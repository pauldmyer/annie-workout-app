import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// The Christmas welcome (#/welcome, Luke, Dec 14 2026): the video plays, and the "Open your app" button
// drawn in its last frame becomes a real link to the app. Since Dec 23 2026 it's for trainers only, opened
// from Settings → Admin → Welcome video, and Annie's old QR code opens the app for anyone else. These tests
// don't depend on the browser playing the video (Playwright's own Chromium can't play H.264): they
// fire its events instead.

const BUTTON = { left: 250, top: 1400, width: 580, height: 132 }; // in the video's 1080×1920 picture

test('the welcome plays, and its "Open your app" button opens the app', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/welcome');
  const video = page.getByTestId('xmas-video');
  await expect(video).toHaveAttribute('src', '/welcome/intro.mp4');
  await expect(video).toHaveAttribute('playsinline', '');
  await expect(page.getByTestId('xmas-play')).toContainText('Tap to play');
  // The play triangle sits optically centered: a little right of its box's center, not twice that (Luke, Dec 15 2026).
  const off = await page.locator('.xmas-play-disc').evaluate((disc) => {
    const d = disc.getBoundingClientRect(), t = disc.querySelector('path')!.getBoundingClientRect();
    return { x: t.x + t.width / 2 - (d.x + d.width / 2), y: t.y + t.height / 2 - (d.y + d.height / 2) };
  });
  expect(off.x).toBeGreaterThan(1);
  expect(off.x).toBeLessThan(4);
  expect(Math.abs(off.y)).toBeLessThan(1);
  await expect(page.getByTestId('xmas-open')).toHaveCount(0); // not before the end
  // The files are there, and the video is one browsers play (no Range trouble: the service worker leaves it alone).
  const res = await page.request.get('/welcome/intro.mp4', { headers: { Range: 'bytes=0-99' } });
  expect([200, 206]).toContain(res.status());
  expect((await page.request.get('/welcome/poster.jpg')).ok()).toBe(true);

  // A seamless start (Luke, Dec 16 2026): the poster (the video's first frame) stays on top until the
  // video is really playing, so there's never a dark gap; the play button fades out, then goes.
  const cover = page.locator('.xmas-cover');
  await expect(cover).toHaveAttribute('src', '/welcome/poster.jpg');
  await expect(cover).not.toHaveClass(/off/);
  await page.getByTestId('xmas-play').click();
  await video.evaluate((v: HTMLVideoElement) => v.dispatchEvent(new Event('playing')));
  await expect(cover).toHaveClass(/off/);
  await expect(page.getByTestId('xmas-play')).toHaveCount(0);
  await video.evaluate((v: HTMLVideoElement) => { v.pause(); v.dispatchEvent(new Event('ended')); });

  // The live link sits exactly on the button drawn in the video.
  const open = page.getByTestId('xmas-open');
  await expect(open).toHaveAccessibleName('Open your app');
  const frame = (await page.getByTestId('xmas-frame').boundingBox())!;
  const box = (await open.boundingBox())!;
  expect(frame.height / frame.width).toBeCloseTo(16 / 9, 1);
  const s = frame.width / 1080;
  expect(Math.abs(box.x - (frame.x + BUTTON.left * s))).toBeLessThan(2);
  expect(Math.abs(box.y - (frame.y + BUTTON.top * s))).toBeLessThan(2);
  expect(Math.abs(box.width - BUTTON.width * s)).toBeLessThan(2);
  expect(box.height).toBeGreaterThanOrEqual(44); // a full-size tap target
  await expect(page.getByTestId('xmas-again')).toBeVisible();

  await open.click();
  await expect(page.getByTestId('template-4x2')).toBeVisible(); // the Studio's Build page
});

test('tapping the video pauses it, with a play button and a bar; playing on hides both', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/welcome');
  const video = page.getByTestId('xmas-video');
  // Play without depending on the browser's H.264: the page only needs play() to succeed.
  await video.evaluate((v: HTMLVideoElement) => { v.play = () => Promise.resolve(); v.pause = () => {}; });
  await page.getByTestId('xmas-play').click();
  await video.evaluate((v: HTMLVideoElement) => v.dispatchEvent(new Event('playing')));
  // Never tapped: no pause button and no bar.
  await expect(page.getByTestId('xmas-play')).toHaveCount(0);
  await expect(page.getByTestId('xmas-scrub')).toHaveCount(0);

  await page.getByTestId('xmas-pause').click();
  const playBtn = page.getByRole('button', { name: 'Play', exact: true });
  await expect(playBtn).toBeVisible();
  await expect(page.getByTestId('xmas-play')).not.toContainText('Tap to play');
  await expect(page.getByTestId('xmas-scrub')).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Where you are in the video' })).toBeVisible();
  await expect(page.getByTestId('xmas-skip')).toBeVisible(); // still there while paused

  await playBtn.click();
  await expect(page.getByTestId('xmas-scrub')).toHaveCount(0);
  await expect(page.getByTestId('xmas-play')).toHaveCount(0);
  await expect(page.getByTestId('xmas-pause')).toBeAttached(); // playing again: a tap pauses again
});

test('in the closing card a tap no longer pauses, and the button opens the app before the video ends', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/welcome');
  const video = page.getByTestId('xmas-video');
  // Play without depending on the browser's H.264, and say where the video is ourselves.
  await video.evaluate((v: HTMLVideoElement) => {
    let t = 0;
    v.play = () => Promise.resolve();
    v.pause = () => {};
    Object.defineProperty(v, 'currentTime', { get: () => t, set: (x: number) => { t = x; } });
    (window as unknown as { goTo: (x: number) => void }).goTo = (x) => { t = x; v.dispatchEvent(new Event('timeupdate')); };
  });
  const goTo = (t: number) => page.evaluate((x) => (window as unknown as { goTo: (x: number) => void }).goTo(x), t);
  await page.getByTestId('xmas-play').click();
  await video.evaluate((v: HTMLVideoElement) => v.dispatchEvent(new Event('playing')));

  await goTo(60);
  await expect(page.getByTestId('xmas-pause')).toBeAttached(); // mid-video, a tap still pauses
  await goTo(123); // "Merry Christmas, Mom"
  await expect(page.getByTestId('xmas-pause')).toHaveCount(0);
  await expect(page.getByTestId('xmas-open')).toHaveCount(0); // the button isn't drawn yet
  await goTo(127); // the button is up, the video still playing
  await expect(page.getByTestId('xmas-open')).toBeVisible();
  await expect(page.getByTestId('xmas-play')).toHaveCount(0);
  await page.getByTestId('xmas-open').click();
  await expect(page).not.toHaveURL(/welcome/);
});

test('Skip goes straight to the button; if the video can’t load, the button shows anyway', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/welcome');
  await page.getByTestId('xmas-play').click();
  // Chromium without H.264 fails here, WebKit plays: either way, Skip or the failure leads to the button.
  const skip = page.getByTestId('xmas-skip');
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.getByTestId('xmas-open')).toBeVisible();

  await page.goto('/#/');
  await page.goto('/#/welcome');
  await page.getByTestId('xmas-video').evaluate((v: HTMLVideoElement) => v.dispatchEvent(new Event('error')));
  const open = page.getByTestId('xmas-open');
  await expect(open).toHaveText('Open your app'); // drawn by the page, since there's no video picture
  await expect(open).toHaveClass(/shown/);
});

test('it lives in Settings → Admin; × goes back there', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/settings/admin');
  await page.getByTestId('admin-list').getByText('Welcome video').click();
  await page.getByTestId('open-welcome-video').click();
  await expect(page.getByTestId('xmas-play')).toBeVisible(); // full screen: no Studio around it
  await expect(page.locator('.proto-bar')).toHaveCount(0);
  await page.getByTestId('xmas-close').click();
  await expect(page.getByTestId('open-welcome-video')).toBeVisible();
});

test('its old address (the QR code) opens sign-in when signed out', async ({ page }) => {
  await page.goto('/#/welcome');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByTestId('xmas')).toHaveCount(0);
  await expect(page).not.toHaveURL(/welcome/);
});

test('its old address opens Today for a client', async ({ page }) => {
  await signInAs(page, 'maya');
  await page.goto('/#/welcome');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
  await expect(page.getByTestId('xmas')).toHaveCount(0);
});
