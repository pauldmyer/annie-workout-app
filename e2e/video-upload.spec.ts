import { expect, test } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// Annie adds her own form video from her phone (local storage driver in dev/tests).
test('upload a form video; clients see "Annie’s form video" first', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByTestId('bank-row').filter({ has: page.locator('strong').getByText('Goblet Squat', { exact: true }) }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
  const panel = page.getByTestId('video-upload');
  await expect(panel.getByTestId('video-usage')).toContainText('of 1 GB used');
  await expect(panel).toContainText('Or paste a YouTube link (unlisted works) — it doesn’t use storage.');
  await expect(panel).toContainText('Settings → Camera → Formats → Most Compatible');

  // A type it can't take: a clear message, nothing uploaded.
  await panel.getByTestId('video-file').setInputFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: Buffer.alloc(2000, 1) });
  await expect(panel.getByTestId('upload-error')).toContainText('Only MP4 or MOV');

  // A small test video (an iPhone .mov is video/quicktime; this one is .mp4).
  await panel.getByTestId('video-file').setInputFiles({ name: 'goblet.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(150_000, 7) });
  await expect(panel.getByTestId('current-video')).toHaveAttribute('src', /\/api\/dev\/files\/videos\/goblet-squat\/[A-Za-z0-9_-]{22}\.mp4$/);
  await expect(panel.getByTestId('video-usage')).toContainText('1 MB of 1 GB used');
  await expect(panel.getByRole('button', { name: 'Remove' })).toBeVisible();
  await expect(panel.locator('label').filter({ hasText: 'Replace video' })).toBeVisible();
  // Remove asks first, in the app's own pop-up (Luke, Dec 13 2026); Cancel and Escape keep the video and the exercise open.
  page.on('dialog', () => { throw new Error('a browser pop-up appeared'); });
  await panel.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('dialog', { name: 'Remove your video?' })).toBeVisible();
  await page.getByTestId('remove-video-confirm-no').click();
  await panel.getByRole('button', { name: 'Remove' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Remove your video?' })).toHaveCount(0);
  await expect(panel.getByTestId('current-video')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.keyboard.press('Escape');

  // It stays on the exercise for every future workout: publish one and look as a client.
  await page.goto('/#/studio');
  await page.getByTestId('template-3x3').click(); await page.getByTestId('example-3x3').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByRole('link', { name: 'See the moves' }).click();
  const goblet = page.locator('.detail-moves li').filter({ hasText: 'Goblet Squat' }).first();
  const video = goblet.getByTestId('annie-video');
  await expect(video).toContainText('Annie’s form video');
  // Plays inline where the browser can (controls, playsinline, metadata only), else "Open video".
  const inline = video.locator('video');
  if (await inline.count()) {
    await expect(inline).toHaveAttribute('preload', 'metadata');
    await expect(inline).toHaveAttribute('playsinline', '');
    await expect(inline).toHaveAttribute('controls', '');
  } else {
    await expect(video.getByTestId('open-video')).toHaveAttribute('href', /goblet-squat/);
  }
  // It comes first, before any other demo.
  await expect(goblet.locator('.move-media > *').first()).toHaveAttribute('data-testid', 'annie-video');
});

test('cancel an upload, and the move sheet offers "Edit exercise"', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-3x3').click(); await page.getByTestId('example-3x3').click();
  await page.getByTestId('section-0').getByTestId('move-row').first().click();
  await page.getByTestId('edit-exercise').click();
  const panel = page.getByTestId('video-upload');
  await expect(panel).toBeVisible();
  await page.route('**/api/dev/files/upload/**', () => { /* hold the upload open */ });
  await panel.getByTestId('video-file').setInputFiles({ name: 'big.mov', mimeType: 'video/quicktime', buffer: Buffer.alloc(200_000, 3) });
  await expect(panel.getByTestId('upload-progress')).toBeVisible();
  await panel.getByRole('button', { name: 'Cancel' }).click();
  await expect(panel.getByTestId('upload-progress')).toHaveCount(0);
  await expect(panel.locator('label').filter({ hasText: 'Add your form video' })).toBeVisible();
});
