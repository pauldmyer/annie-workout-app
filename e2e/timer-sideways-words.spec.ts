import { expect, test, type Page } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// Luke's iPhone held sideways (Dec 13 2026): in the 4x2 example, long names ("Lunge-Stance Single-Arm Row",
// "Reverse Lunge + Hammer Curl") with their side note and cue ran off the top and bottom of the move's column:
// the first line under the progress bar, "Next: …" under the controls. Every word of every step must show,
// on the phone timer and the class TV timer, from the lead-in to the last stretch.

/** Everything in the move's column is inside it (nothing clipped at its top or bottom) and above the controls. */
async function wordsFit(page: Page, where: string) {
  const r = await page.evaluate(() => {
    const info = document.querySelector('.player .pl-info:not(.pl-board-wrap)') as HTMLElement | null;
    if (!info) return null;
    const box = info.getBoundingClientRect();
    const controls = document.querySelector('.pl-controls')!.getBoundingClientRect();
    const bad: string[] = [];
    for (const el of Array.from(info.querySelectorAll<HTMLElement>('.pl-label, .pl-move, .pl-side, .pl-cue, .pl-next, [data-testid="pl-art"]'))) {
      const b = el.getBoundingClientRect();
      if (b.height === 0) continue;
      if (b.top < box.top - 1 || b.bottom > box.bottom + 1 || b.bottom > controls.top + 1 || b.top < 0) bad.push(`${el.className || el.dataset.testid}: "${el.textContent?.slice(0, 40)}" ${Math.round(b.top)}–${Math.round(b.bottom)} in ${Math.round(box.top)}–${Math.round(box.bottom)}, controls at ${Math.round(controls.top)}`);
    }
    return { bad };
  });
  if (!r) return;
  expect(r.bad, `${where}: cut off`).toEqual([]);
}

/** iPhones with a Dynamic Island keep about 59 px clear on both sides when held sideways, and 21 px at the
 *  bottom (env(safe-area-inset-*)). Chrome has no notch, so the same padding is put on the timer by hand. */
const NOTCH = '.player { padding-left: 59px !important; padding-right: 59px !important; padding-bottom: 21px !important; }';

async function walk(page: Page, label: string, notch: boolean) {
  if (notch) await page.addStyleTag({ content: NOTCH });
  await page.getByTestId('pl-start').click();
  // The lead-in, then every step to the end (Skip moves on; the 4x2 example has well under 150 steps).
  for (let i = 0; i < 150; i++) {
    const phase = await page.getByTestId('phase').textContent();
    const move = await page.getByTestId('move').textContent().catch(() => '');
    await wordsFit(page, `${label}, step ${i} (${phase}: ${move})`);
    const skip = page.getByTestId('skip');
    if (!(await skip.isVisible()) || (await skip.isDisabled())) break;
    await skip.click();
    if (await page.locator('.player.is-done').count()) break;
  }
}

for (const [name, size, notch] of [['iPhone 15', { width: 852, height: 393 }, true], ['iPhone 15 Pro Max', { width: 932, height: 430 }, true], ['iPhone SE', { width: 667, height: 375 }, false]] as const) {
  test(`every word of the 4x2 example fits a sideways ${name} (phone and class TV)`, async ({ page }) => {
    test.setTimeout(240_000);
    await signInAs(page, 'annie');
    await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
    await page.getByTestId('preview-publish').click();
    await page.getByTestId('day-today').click();
    await page.getByTestId('publish').click();
    await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();

    await switchTo(page, 'maya');
    const card = page.getByTestId('workout-card').filter({ hasText: 'Back, Biceps & Legs' }).first();
    const id = (await card.locator('a').first().getAttribute('href'))!.split('/').pop()!;
    await page.setViewportSize(size);
    await page.goto(`/#/play/${id}`);
    await walk(page, `${name}, phone timer`, notch);

    await switchTo(page, 'annie');
    await page.goto(`/#/tv/${id}`);
    await walk(page, `${name}, class TV`, notch);
  });
}
