import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// The builder (Dec 2026 polish): sets fold to one line, remembered on this device.

test('sets are one-line summaries; one opens at a time by default, and the device remembers', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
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

test('deleting a set, a move or a block item shows "Deleted · Undo" for 8 seconds', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  await expect(page.getByTestId('total-time')).toHaveText('50:15');
  const toast = page.getByTestId('toast');

  // A move: Remove in its sheet, then Undo puts it back in the same place.
  await page.getByTestId('section-0').getByTestId('move-row').nth(1).click();
  await page.getByTestId('move-remove').click();
  await expect(toast).toContainText('Deleted Reverse-Grip Bent-Over Row');
  await expect(page.getByTestId('section-0').getByTestId('move-row')).toHaveCount(3);
  await page.getByTestId('undo').click();
  await expect(toast).toBeHidden();
  await expect(page.getByTestId('section-0').getByTestId('move-row').nth(1)).toContainText('Reverse-Grip Bent-Over Row');
  await expect(page.getByTestId('total-time')).toHaveText('50:15');

  // A set: no "are you sure?", just Undo.
  await page.getByTestId('set-delete-0').click();
  await expect(toast).toContainText('Deleted Set 1');
  await expect(page.locator('.sec-card')).toHaveCount(3);
  await page.getByTestId('undo').click();
  await expect(page.locator('.sec-card')).toHaveCount(4);
  await expect(page.getByTestId('total-time')).toHaveText('50:15');

  // A block item (the closing's first stretch), from inside its sheet.
  await page.getByTestId('closing-block').click();
  const items = page.getByRole('dialog').locator('.item-list li');
  const before = await items.count();
  await items.nth(1).getByTestId('item-delete').click();
  await expect(toast).toContainText('Deleted Child’s Pose');
  await expect(items).toHaveCount(before - 1);
  await page.getByTestId('undo').click();
  await expect(items).toHaveCount(before);
  await expect(items.nth(1).getByLabel('Item name')).toHaveValue('Child’s Pose');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();

  // Gone after 8 seconds; the delete stays.
  await page.getByTestId('section-0').getByTestId('move-row').first().click();
  await page.getByTestId('move-remove').click();
  await expect(toast).toBeVisible();
  await page.clock.runFor(8_100);
  await expect(toast).toBeHidden();
  await expect(page.getByTestId('section-0').getByTestId('move-row')).toHaveCount(3);
});

test('the title gets the full width; "Preview" is a bar at the bottom of a phone, in the header on a laptop', async ({ page }, info) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  const title = page.getByLabel('Workout title');
  await title.fill('Upper Back, Shoulders, Biceps, Quads & a Very Long Core Finisher');
  const box = (await title.boundingBox())!;
  const cta = (await page.getByTestId('preview-publish').boundingBox())!;
  const vp = page.viewportSize()!;
  if (info.project.name === 'iphone') {
    expect(box.height).toBeGreaterThan(40); // wrapped onto a second line, not cut off
    expect(box.width).toBeGreaterThan(vp.width - 100); // everything but the back button
    expect(cta.y + cta.height).toBeGreaterThan(vp.height - 80); // at the bottom, within thumb reach
    expect(cta.y + cta.height).toBeLessThanOrEqual(vp.height);
    await page.evaluate(() => window.scrollBy(0, 2000));
    await page.waitForTimeout(200);
    expect((await page.getByTestId('preview-publish').boundingBox())!.y).toBeCloseTo(cta.y, 0); // sticky
  } else {
    expect(cta.y).toBeLessThan(80); // in the header
  }
  await title.press('Enter'); // Return finishes editing: no line breaks in a title
  await expect(title).toHaveValue('Upper Back, Shoulders, Biceps, Quads & a Very Long Core Finisher');
});

test('laptop: two columns, the sets and the live timeline, which follows every edit', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'a laptop layout');
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  const preview = page.getByTestId('editor-preview');
  await expect(preview).toBeVisible();
  const sets = (await page.getByTestId('section-0').boundingBox())!;
  const side = (await preview.boundingBox())!;
  expect(side.x).toBeGreaterThan(sets.x + sets.width); // beside, not below
  await expect(preview.locator('.tl-row.end .tl-at')).toHaveText('50:15');
  await expect(preview.locator('.tl-row.work .tl-name').first()).toContainText('Curtsy Lunge');
  await page.getByTestId('section-0').getByTestId('move-row').first().click();
  await page.getByTestId('move-remove').click();
  await expect(preview.locator('.tl-row.work .tl-name').first()).toContainText('Reverse-Grip Bent-Over Row');
  await expect(preview.locator('.tl-row.end .tl-at')).toHaveText('48:15');
  await expect(page.getByTestId('total-time')).toHaveText('48:15');
  // Its own scroll: the timeline scrolls inside the column, the page stays put.
  expect(await preview.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
});

test('phone: no side timeline (Preview shows it)', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone', 'a phone layout');
  await signInAs(page, 'annie');
  await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
  await expect(page.getByTestId('editor-preview')).toBeHidden();
});
