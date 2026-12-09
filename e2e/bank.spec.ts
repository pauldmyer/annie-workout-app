import { expect, test } from '@playwright/test';
import { noWarmup, signInAs, switchTo } from './helpers';

// Annie maintains her bank in the app; clients get a clear "Watch how" wherever a demo exists.
test('Annie adds a demo link; clients see "Watch how"', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByTestId('bank-row').filter({ has: page.locator('strong').getByText('Goblet Squat', { exact: true }) }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByTestId('video-upload').locator('label').filter({ hasText: 'Add your form video' })).toBeVisible();
  await page.getByTestId('demo-link').fill('http://example.com/not-https');
  await expect(page.getByText('Links must start with https://')).toBeVisible();
  await page.getByTestId('demo-link').fill('https://vimeo.com/123456789');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toContainText('https://vimeo.com/123456789');
  await page.keyboard.press('Escape');

  // A workout with Goblet Squat (the 3x3 example), published to the class for today.
  await page.goto('/#/studio');
  await page.getByTestId('template-3x3').click(); await page.getByTestId('example-3x3').click();
  await noWarmup(page); // so Goblet Squat is first after the lead-in
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();

  await switchTo(page, 'maya');
  const card = page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' });
  await card.getByRole('link', { name: 'See the moves' }).click();
  const watch = page.getByTestId('watch-how');
  await expect(watch).toHaveCount(1); // only the move that has a link
  await expect(watch).toHaveAttribute('href', 'https://vimeo.com/123456789');
  await expect(watch).toHaveAttribute('target', '_blank');
  await expect(watch).toHaveAccessibleName('Watch how to do Goblet Squat (opens the video)');

  // And on the timer, for the move that's on (Goblet Squat is first).
  await page.getByRole('link', { name: /Start ·/ }).click();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('move')).toHaveText('Goblet Squat');
  await expect(page.getByTestId('watch-how')).toHaveAttribute('href', 'https://vimeo.com/123456789');
});

test('Pictures: moves without one are listed; Annie reviews each picture', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await expect(page.getByTestId('pictures-card')).not.toContainText('still need'); // every move in her bank has one (Dec 8 2026)
  // A move she adds has no picture yet.
  await page.getByRole('button', { name: 'New move' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Name (what you call it)').fill('Zebra Hop');
  await form.getByRole('radio', { name: 'Cardio' }).click();
  await form.getByRole('button', { name: 'Legs', exact: true }).click();
  await form.getByLabel('Coaching cue (one line)').fill('Hop side to side over a line.');
  await form.getByRole('button', { name: 'Add move' }).click();
  await expect(page.getByTestId('pictures-card')).toContainText(/\d+ moves have a picture · 1 still need one/);
  await page.getByTestId('pictures-card').click();
  await expect(page.getByRole('heading', { name: 'Pictures', exact: true })).toBeVisible();
  await expect(page.getByTestId('needs-picture')).toContainText('Zebra Hop'); // no picture yet: listed, with its monogram
  await expect(page.getByTestId('needs-picture')).not.toContainText('Goblet Squat');

  await expect(page.getByTestId('art-visibility')).toContainText('except the ones you marked');

  const card = page.getByTestId('review-goblet-squat');
  await expect(card.getByTestId('review-state')).toHaveText('Waiting for your review');
  await card.getByTestId('mine').click();
  await expect(card.getByTestId('review-state')).toHaveText('Approved: that’s your version');
  const row = page.getByTestId('review-plank-row');
  await row.getByTestId('change').click();
  await row.getByLabel('What should change?').fill('Show the knees down version');
  await row.getByLabel('What should change?').blur();
  await expect(page.getByTestId('review-counts')).toContainText(/1 approved · \d+ waiting · 1 to change/);

  await page.reload(); // saved on the server, not this browser
  await expect(page.getByTestId('review-goblet-squat').getByTestId('review-state')).toHaveText('Approved: that’s your version');
  await expect(page.getByTestId('review-plank-row')).toHaveAttribute('data-status', 'changes-requested');
  await expect(page.getByTestId('review-plank-row').getByLabel('What should change?')).toHaveValue('Show the knees down version');
});
