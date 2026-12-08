import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// The builder (Dec 2026 polish): sets fold to one line, remembered on this device.

test('sets are one-line summaries; one opens at a time by default, and the device remembers', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('example-4x2').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Back, Biceps & Legs');

  // Set 1 open (the one being worked on); the others closed, each a one-line summary with thumbnails.
  await expect(page.getByTestId('add-0')).toBeVisible();
  for (const si of [1, 2, 3]) await expect(page.getByTestId(`add-${si}`)).toHaveCount(0);
  await expect(page.getByTestId('set-summary-1')).toHaveText('Circuit 2× · 4 moves · 7:45');
  await expect(page.getByTestId('section-1').locator('.sec-thumbs .thumb')).toHaveCount(4);
  // "How it runs", the timing chip, "Between rounds" and "Then" live inside the open set.
  const set1 = page.getByTestId('section-0');
  for (const id of ['how-0', 'timing-0', 'between-rounds-0', 'between-block']) await expect(set1.getByTestId(id)).toBeVisible();
  await expect(page.getByTestId('between-block')).toHaveCount(1); // the closed sets' "Then" rows are folded away
  await expect(page.getByTestId('total-time')).toHaveText('50:15'); // folding changes nothing about the workout

  // Tap to open; Collapse all / Expand all.
  await page.getByTestId('set-toggle-2').click();
  await expect(page.getByTestId('add-2')).toBeVisible();
  await page.getByTestId('collapse-all').click();
  await expect(page.locator('.sec-card.collapsed')).toHaveCount(4);
  await page.getByTestId('expand-all').click();
  await expect(page.locator('.sec-card.collapsed')).toHaveCount(0);
  await expect(page.getByTestId('between-block')).toHaveCount(3);

  // Remembered on this device: close two, reload, still closed.
  await page.getByTestId('set-toggle-0').click();
  await page.getByTestId('set-toggle-3').click();
  await page.reload();
  await expect(page.getByLabel('Workout title')).toHaveValue('Back, Biceps & Legs');
  await expect(page.getByTestId('add-0')).toHaveCount(0);
  await expect(page.getByTestId('add-1')).toBeVisible();
  await expect(page.getByTestId('add-3')).toHaveCount(0);

  // A new set opens.
  await page.getByTestId('add-section').click();
  await expect(page.getByTestId('add-4')).toBeVisible();
});
