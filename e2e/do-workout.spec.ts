import { expect, test, type Locator } from '@playwright/test';
import { signInAs } from './helpers';

// Trainers take the class too (Luke, Dec 14 2026): "Do this workout" runs the phone timer for them,
// with the station picker on a Friday Circuit, like a client. And that picker's pictures must be
// readable: the timer draws figures light for its dark field, so their tiles there are dark too.

/** Relative luminance of a CSS color, blended over the forest timer field when it's see-through. */
async function luminance(el: Locator, prop: 'backgroundColor' | 'art') {
  return el.evaluate((node, prop) => {
    const css = prop === 'art' ? getComputedStyle(node).getPropertyValue('--art-near').trim() : getComputedStyle(node).backgroundColor;
    const probe = document.createElement('span'); probe.style.color = css; document.body.appendChild(probe);
    const m = getComputedStyle(probe).color.match(/[\d.]+/g)!.map(Number); probe.remove();
    const [r, g, b, a = 1] = m; const under = [31, 43, 29]; // --forest, the timer's work field
    const mix = [r, g, b].map((c, i) => c * a + under[i]! * (1 - a));
    const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * lin(mix[0]!) + 0.7152 * lin(mix[1]!) + 0.0722 * lin(mix[2]!);
  }, prop);
}

test('a trainer does a Friday Circuit on their own device: the station picker, with readable pictures', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('example-friday').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();

  await page.getByTestId('sent-do').click();
  await expect(page.getByTestId('station-picker')).toBeVisible();
  await expect(page.getByTestId('station-solo-hint')).toHaveText('On your own? Start at 1.');

  // Every picture tile: light figure on a dark tile (contrast at least 3:1), as on the TV's board.
  const thumbs = page.getByTestId('station-picker').getByTestId('move-art');
  expect(await thumbs.count()).toBeGreaterThan(10);
  for (const t of await thumbs.all()) {
    const tile = await luminance(t, 'backgroundColor'), figure = await luminance(t, 'art');
    expect((figure + 0.05) / (tile + 0.05)).toBeGreaterThanOrEqual(3);
  }

  await page.getByTestId('start-station-1').click();
  await expect(page.locator('.pl-first')).toContainText('station 1:');
  // Closing the timer goes back to the Studio, not a client's Today.
  await page.getByRole('button', { name: 'Close timer' }).click(); // before Start: no "Leave this workout?" question
  await expect(page).toHaveURL(/#\/studio/);
});

test('"Do this workout" is in Schedule and on a past workout too', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/schedule');
  await page.getByTestId('sched-card').filter({ hasText: 'Upper Back, Shoulders & Legs' }).first().click();
  const doIt = page.getByTestId('act-do');
  await expect(doIt).toHaveText('Do this workout');
  await doIt.click();
  await expect(page.getByTestId('pl-start')).toBeVisible(); // the usual Ready screen: not a station circuit
  await expect(page.locator('.pl-first')).toContainText('Kettlebell High Pull');

  await page.goto('/#/studio/past');
  await page.getByTestId('past-row').first().click();
  await expect(page.getByTestId('past-do')).toHaveAttribute('href', /^#\/play\/pub_/);
});
