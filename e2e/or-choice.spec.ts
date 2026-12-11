import { expect, test } from '@playwright/test';
import { noWarmup, pastLeadIn, signInAs, switchTo } from './helpers';

// An "or" move (Luke, Dec 11 2026): any two moves from the bank, "Bike or Run". The builder adds it
// from the move's sheet; the client's workout and the timer show both pictures with "or" between them.
test('an "or" choice: added in the builder, both pictures in the timer and on the client\'s workout', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'annie');
  await page.getByTestId('template-blank').click();
  await page.getByLabel('Workout title').fill('Or test');
  await page.getByTestId('add-0').click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Search exercises').fill('goblet squat');
  await d.getByTestId('pick-row').first().click();
  await page.getByTestId('add-picked').click();

  // The move's sheet: Add an "or" choice → pick one move → the row says both, with both pictures.
  const row = page.getByTestId('section-0').getByTestId('move-row').first();
  await row.click();
  await page.getByTestId('add-or').click();
  await expect(page.getByRole('dialog', { name: 'Goblet Squat or…' })).toBeVisible();
  await page.getByRole('dialog').getByLabel('Search exercises').fill('sumo squat');
  await page.getByRole('dialog').getByTestId('pick-row').first().click();
  await expect(row).toContainText('Goblet Squat or Sumo Squat');
  await expect(row.getByTestId('or-pair')).toBeVisible();
  // Change and remove it from the same sheet.
  await row.click();
  await expect(page.getByTestId('change-or')).toContainText('Sumo Squat');
  await page.getByTestId('remove-or').click();
  await page.keyboard.press('Escape');
  await expect(row).not.toContainText(' or ');
  await row.click();
  await page.getByTestId('add-or').click();
  await page.getByRole('dialog').getByLabel('Search exercises').fill('sumo squat');
  await page.getByRole('dialog').getByTestId('pick-row').first().click();
  await expect(row).toContainText('Goblet Squat or Sumo Squat');

  await noWarmup(page);
  await page.getByTestId('preview-publish').click();
  await expect(page.locator('.tl-row.work').first()).toContainText('Goblet Squat or Sumo Squat');
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  const tv = (await page.getByRole('link', { name: 'Run on TV' }).getAttribute('href'))!;

  // The timer: both pictures with "or" between them, like Run or Farmer Carry.
  await page.goto('/' + tv);
  await page.getByTestId('pl-start').click();
  await pastLeadIn(page);
  await expect(page.getByTestId('move')).toHaveText('Goblet Squat or Sumo Squat');
  await expect(page.locator('.pl-art.pair .pose-loop')).toHaveCount(2);
  await expect(page.locator('.pl-or')).toHaveText('or');

  // A client's workout: both pictures, and the second choice's own cue.
  await switchTo(page, 'maya');
  await page.goto('/#/today');
  const card = page.getByTestId('workout-card').filter({ hasText: 'Or test' });
  const id = (await card.getByTestId('start').getAttribute('href'))!.split('/').pop()!;
  await page.goto(`/#/workout/${id}`);
  const move = page.locator('.detail-moves li').first();
  await expect(move).toContainText('Goblet Squat or Sumo Squat');
  await expect(move.getByTestId('or-pair')).toBeVisible();
  await expect(move.getByTestId('or-cue')).toContainText('Or Sumo Squat:');
});
