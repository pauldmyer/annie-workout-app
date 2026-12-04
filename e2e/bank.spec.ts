import { expect, test } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// Annie maintains her bank in the app; clients get a clear "Watch how" wherever a demo exists.
test('Annie adds a demo link; clients see "Watch how"', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByTestId('bank-row').filter({ has: page.locator('strong').getByText('Goblet Squat', { exact: true }) }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('button', { name: 'Upload a video (coming soon)' })).toBeDisabled();
  await page.getByTestId('demo-link').fill('http://example.com/not-https');
  await expect(page.getByText('Links must start with https://')).toBeVisible();
  await page.getByTestId('demo-link').fill('https://youtu.be/annie-goblet-squat');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toContainText('https://youtu.be/annie-goblet-squat');
  await page.keyboard.press('Escape');

  // A workout with Goblet Squat (the 3x3 example), published to the class for today.
  await page.goto('/#/studio');
  await page.getByTestId('example-3x3').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Published' })).toBeVisible();

  await switchTo(page, 'maya');
  const card = page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' });
  await card.getByRole('link', { name: 'See the moves' }).click();
  const watch = page.getByTestId('watch-how');
  await expect(watch).toHaveCount(1); // only the move that has a link
  await expect(watch).toHaveAttribute('href', 'https://youtu.be/annie-goblet-squat');
  await expect(watch).toHaveAttribute('target', '_blank');
  await expect(watch).toHaveAccessibleName('Watch how to do Goblet Squat (opens the video)');

  // And on the timer, for the move that's on (Goblet Squat is first).
  await page.getByRole('link', { name: /Start ·/ }).click();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('move')).toHaveText('Goblet Squat');
  await expect(page.getByTestId('watch-how')).toHaveAttribute('href', 'https://youtu.be/annie-goblet-squat');
});

test('Pictures: moves without one are listed; Annie reviews each picture', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await expect(page.locator('.banner')).toContainText('6 moves have a picture');
  await page.locator('.banner').click();
  await expect(page.getByRole('heading', { name: 'Pictures', exact: true })).toBeVisible();
  await expect(page.getByTestId('needs-picture')).toContainText('Curtsy Lunge');
  await expect(page.getByTestId('needs-picture')).not.toContainText('Goblet Squat');

  const card = page.getByTestId('review-goblet-squat');
  await card.getByTestId('mine').click();
  await expect(card).toContainText('Approved by Annie');
  const row = page.getByTestId('review-plank-row');
  await row.getByTestId('change').click();
  await row.getByLabel('What should change').fill('Show the knees down version');
  await row.getByLabel('What should change').blur();
  await expect(page.getByText('reviewed').first()).toContainText('2 of 6 reviewed');

  await page.reload(); // saved on the server, not this browser
  await expect(page.getByTestId('review-goblet-squat')).toContainText('Approved by Annie');
  await expect(page.getByTestId('review-plank-row').getByLabel('What should change')).toHaveValue('Show the knees down version');
});
