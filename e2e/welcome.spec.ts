import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// The Christmas welcome (#/welcome, Luke, Dec 14 2026): Annie scans the QR code, the video plays, and
// the "Open your app" button drawn in its last frame becomes a real link to sign-in. These tests
// don't depend on the browser playing the video (Playwright's own Chromium can't play H.264): they
// fire its events instead.

const BUTTON = { left: 250, top: 1400, width: 580, height: 132 }; // in the video's 1080×1920 picture

test('the welcome plays, and its "Open your app" button opens sign-in', async ({ page }) => {
  await page.goto('/#/welcome');
  const video = page.getByTestId('welcome-video');
  await expect(video).toHaveAttribute('src', '/welcome/intro.mp4');
  await expect(video).toHaveAttribute('playsinline', '');
  await expect(page.getByTestId('welcome-play')).toContainText('Tap to play');
  await expect(page.getByTestId('welcome-open')).toHaveCount(0); // not before the end
  // The files are there, and the video is one browsers play (no Range trouble: the service worker leaves it alone).
  const res = await page.request.get('/welcome/intro.mp4', { headers: { Range: 'bytes=0-99' } });
  expect([200, 206]).toContain(res.status());
  expect((await page.request.get('/welcome/poster.jpg')).ok()).toBe(true);

  await page.getByTestId('welcome-play').click();
  await expect(page.getByTestId('welcome-play')).toHaveCount(0);
  await video.evaluate((v: HTMLVideoElement) => { v.pause(); v.dispatchEvent(new Event('ended')); });

  // The live link sits exactly on the button drawn in the video.
  const open = page.getByTestId('welcome-open');
  await expect(open).toHaveAccessibleName('Open your app');
  const frame = (await page.getByTestId('welcome-frame').boundingBox())!;
  const box = (await open.boundingBox())!;
  expect(frame.height / frame.width).toBeCloseTo(16 / 9, 1);
  const s = frame.width / 1080;
  expect(Math.abs(box.x - (frame.x + BUTTON.left * s))).toBeLessThan(2);
  expect(Math.abs(box.y - (frame.y + BUTTON.top * s))).toBeLessThan(2);
  expect(Math.abs(box.width - BUTTON.width * s)).toBeLessThan(2);
  expect(box.height).toBeGreaterThanOrEqual(44); // a full-size tap target
  await expect(page.getByTestId('welcome-again')).toBeVisible();

  await open.click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('Skip goes straight to the button; if the video can’t load, the button shows anyway', async ({ page }) => {
  await page.goto('/#/welcome');
  await page.getByTestId('welcome-play').click();
  // Chromium without H.264 fails here, WebKit plays: either way, Skip or the failure leads to the button.
  const skip = page.getByTestId('welcome-skip');
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.getByTestId('welcome-open')).toBeVisible();

  await page.goto('/#/');
  await page.goto('/#/welcome');
  await page.getByTestId('welcome-video').evaluate((v: HTMLVideoElement) => v.dispatchEvent(new Event('error')));
  const open = page.getByTestId('welcome-open');
  await expect(open).toHaveText('Open your app'); // drawn by the page, since there's no video picture
  await expect(open).toHaveClass(/shown/);
});

test('signed in, the button goes to the app itself', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/welcome');
  await expect(page.getByTestId('welcome-play')).toBeVisible(); // no Studio around it
  await expect(page.locator('.proto-bar')).toHaveCount(0);
  await page.getByTestId('welcome-video').evaluate((v: HTMLVideoElement) => v.dispatchEvent(new Event('ended')));
  await page.getByTestId('welcome-open').click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByTestId('template-4x2')).toBeVisible(); // the Studio's Build page
});
