import { expect, test, type Page } from '@playwright/test';
import { noWarmup, signInAs, switchTo } from './helpers';

// A long cue (Annie can write up to 500 characters) must never push the timer's controls off
// the screen: the controls stay put and the middle gives way (scrolls, the cue folds to a few lines).
const LONG_CUE = 'Hold one dumbbell upright at your chest with both hands, elbows tucked in. Sit the hips straight down between the heels until the thighs are parallel, chest tall and knees tracking over the toes, then drive through the whole foot to stand. Breathe in on the way down and out on the way up. Keep the weight in the heels.';

async function controlsOnScreen(page: Page) {
  const vh = page.viewportSize()!.height;
  for (const id of ['back', 'toggle', 'skip', 'add-rest']) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.y + box.height, `${id} bottom`).toBeLessThanOrEqual(vh);
    expect(box.y, `${id} top`).toBeGreaterThanOrEqual(0);
  }
}

test('a long cue never pushes the timer controls off a small phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 600 });
  await page.clock.install();
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByTestId('bank-row').filter({ has: page.locator('strong').getByText('Goblet Squat', { exact: true }) }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByLabel('Coaching cue (one line)').fill(LONG_CUE);
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/#/studio');
  await page.getByTestId('template-3x3').click(); await page.getByTestId('example-3x3').click();
  await noWarmup(page); // so Goblet Squat is first after the lead-in
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();

  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByTestId('start').click();
  await expect(page.getByTestId('pl-start')).toBeInViewport();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('move')).toHaveText('Goblet Squat'); // the lead-in shows the first move and its cue
  await controlsOnScreen(page);
  await page.getByTestId('skip').click(); // work
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.locator('.pl-cue')).toContainText('Hold one dumbbell upright');
  await controlsOnScreen(page);
  // The cue folds to a few lines; a tap shows all of it.
  const cue = page.locator('.pl-cue');
  const folded = (await cue.boundingBox())!.height;
  await cue.click();
  await expect(cue).toHaveAttribute('aria-expanded', 'true');
  expect((await cue.boundingBox())!.height).toBeGreaterThan(folded);
  await controlsOnScreen(page);
});

// "Run on TV" opened on a phone (Luke's iPhone, Dec 7 2026): the TV layout put the clock and the move
// side by side on an upright phone, so the picture, name and "Next" ran off the right edge, and on its
// side the name was cut off by the controls. Upright it now stacks like the phone timer; on its side the
// picture gets its own column beside the name, and everything sizes by the screen's height too.
for (const [label, size] of [['upright', { width: 390, height: 844 }], ['on its side', { width: 844, height: 390 }], ['on its side (4-inch iPhone SE)', { width: 568, height: 320 }]] as const) {
  test(`the class TV timer fits a phone held ${label}`, async ({ page }) => {
    await page.setViewportSize(size);
    await signInAs(page, 'annie');
    await page.goto('/#/studio/schedule');
    await page.getByTestId('view-week').click();
    await page.getByTestId('sched-card').first().click();
    await page.getByTestId('act-tv').click();
    await page.getByTestId('pl-start').click();
    await page.getByTestId('skip').click(); // past the lead-in, into the first work interval
    await expect(page.getByTestId('phase')).toHaveText('Work');
    await controlsOnScreen(page);
    const controlsTop = (await page.getByTestId('toggle').boundingBox())!.y;
    const stageTop = (await page.locator('.pl-stage').boundingBox())!.y;
    for (const sel of ['[data-testid="clock"]', '[data-testid="pl-art"]', '[data-testid="move"]', '.pl-cue', '.pl-next']) {
      const box = (await page.locator(sel).boundingBox())!;
      expect(box.x, `${sel} left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${sel} right`).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height, `${sel} bottom, above the controls`).toBeLessThanOrEqual(controlsTop);
      expect(box.y, `${sel} top, not cut off under the progress bar`).toBeGreaterThanOrEqual(stageTop);
    }
    // On its side the picture sits beside the name, about as tall as on an upright phone (Luke, Dec 7).
    // Small phones (under 740 px wide) put it back above the name instead.
    if (size.width > size.height && size.width >= 740) expect((await page.getByTestId('pl-art').boundingBox())!.height).toBeGreaterThanOrEqual(0.4 * size.height);
  });
}

// Luke, Dec 9 2026: a phone held sideways had to scroll to reach Start. Now the start screen is two
// columns there, and everything (Start included) fits without scrolling, on the phone and the class TV.
for (const [name, size] of [['iPhone SE', { width: 667, height: 375 }], ['iPhone 13', { width: 844, height: 390 }]] as const) {
  test(`the start screen fits a sideways ${name} without scrolling (phone and TV)`, async ({ page }) => {
    await signInAs(page, 'maya');
    const id = await page.getByTestId('workout-card').first().locator('a').first().getAttribute('href').then((h) => h!.split('/').pop()!);
    await page.setViewportSize(size);
    for (const path of [`/#/play/${id}`, `/#/tv/${id}`]) {
      if (path.startsWith('/#/tv/')) await switchTo(page, 'annie');
      await page.goto(path);
      const start = page.getByTestId('pl-start');
      await expect(start).toBeVisible();
      const box = (await start.boundingBox())!;
      expect(box.y + box.height, `${path}: Start's bottom`).toBeLessThanOrEqual(size.height);
      const scrolls = await page.locator('.pl-ready').evaluate((el) => el.scrollHeight > el.clientHeight + 1);
      expect(scrolls, `${path}: the start screen scrolls`).toBe(false);
      await expect(page.getByTestId('countdown-3')).toBeInViewport();
    }
  });
}
