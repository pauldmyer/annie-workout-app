import { expect, test } from '@playwright/test';
import { noWarmup, pickRow, signInAs, switchTo } from './helpers';

const publishTodayFrom3x3 = async (page: import('@playwright/test').Page, before?: () => Promise<void>) => {
  await page.goto('/#/studio');
  await page.getByTestId('template-3x3').click(); await page.getByTestId('example-3x3').click();
  if (before) await before();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
};

test('See the moves: looping animation, and YouTube plays inline', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByTestId('bank-row').filter({ has: page.locator('strong').getByText('Goblet Squat', { exact: true }) }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
  await page.getByTestId('demo-link').fill('https://youtu.be/AbCdEf12345');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.keyboard.press('Escape');
  await publishTodayFrom3x3(page);

  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByRole('link', { name: 'See the moves' }).click();
  const goblet = page.locator('.detail-moves li').filter({ hasText: 'Goblet Squat' }).first();
  await expect(goblet.getByTestId('move-art').locator('.pose-loop')).toHaveCount(1); // the moving picture
  await expect(goblet.locator('.pose-loop[data-moving]')).toHaveCount(1); // on screen, so it animates
  await goblet.getByTestId('watch-how').click();
  await expect(goblet.getByTestId('yt-embed')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/AbCdEf12345\?/);
  await expect(goblet.getByRole('link', { name: 'Open in YouTube' })).toHaveAttribute('href', 'https://youtu.be/AbCdEf12345');
});

test('turning a move’s animation off hides it in the timer', async ({ page }) => {
  await page.clock.install();
  await signInAs(page, 'annie');
  await publishTodayFrom3x3(page, async () => {
    await noWarmup(page); // so Goblet Squat is first after the lead-in
    await page.getByTestId('section-0').getByTestId('move-row').first().click(); // Goblet Squat
    const sw = page.getByTestId('show-art');
    await expect(sw).toBeChecked(); // on by default: it has a picture
    await sw.uncheck();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('section-0').getByTestId('move-row').first().locator('.pose-loop')).toHaveCount(0);
  });
  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByTestId('start').click();
  await page.getByTestId('pl-start').click();
  const art = page.getByTestId('pl-art');
  await expect(art).toBeVisible(); // the space is kept (other moves have pictures): no layout shift
  await expect(art.locator('.pose-loop')).toHaveCount(0); // lead-in: Goblet Squat is off
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('move')).toHaveText('Goblet Squat');
  await expect(art.locator('.pose-loop')).toHaveCount(0);
  await page.getByTestId('skip').click(); // into the rest: up next is Bent-Over Row, which has a picture
  await expect(page.getByTestId('phase')).toHaveText('Rest');
  await expect(page.getByTestId('move')).toHaveText('Bent-Over Row');
  await expect(art.locator('.pose-loop')).toHaveCount(1);
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(art.locator('.pose-loop')).toHaveCount(1);
});

test('a picture Annie marked “Needs a change” is hidden from clients until it’s redrawn', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/art');
  await page.getByTestId('review-goblet-squat').getByTestId('change').click();
  await expect(page.getByTestId('review-goblet-squat')).toHaveAttribute('data-status', 'changes-requested');
  await publishTodayFrom3x3(page);

  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByRole('link', { name: 'See the moves' }).click();
  await expect(page.locator('.detail-moves li').filter({ hasText: 'Goblet Squat' }).first().getByTestId('move-art')).toHaveCount(0);
  await expect(page.locator('.detail-moves li').filter({ hasText: 'Bent-Over Row' }).first().getByTestId('move-art')).toHaveCount(1); // pending: still shown
});

test('Settings → Admin → Pictures “Approved only”: only approved pictures reach clients', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/art');
  await page.getByTestId('review-goblet-squat').getByTestId('mine').click();
  await expect(page.getByTestId('review-goblet-squat')).toHaveAttribute('data-status', 'approved');
  await page.goto('/#/studio/settings/admin/pictures');
  await page.getByTestId('art-visibility-approved-only').click();
  await expect(page.getByTestId('art-visibility-approved-only')).toHaveAttribute('aria-checked', 'true');
  await page.goto('/#/studio/art');
  await expect(page.getByTestId('art-visibility')).toContainText('only the pictures you marked');
  await publishTodayFrom3x3(page);

  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByRole('link', { name: 'See the moves' }).click();
  await expect(page.locator('.detail-moves li').filter({ hasText: 'Goblet Squat' }).first().getByTestId('move-art')).toHaveCount(1); // approved
  await expect(page.locator('.detail-moves li').filter({ hasText: 'Bent-Over Row' }).first().getByTestId('move-art')).toHaveCount(0); // pending: hidden now
});

test('reduced motion: pictures hold their still frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signInAs(page, 'annie');
  await publishTodayFrom3x3(page);
  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByRole('link', { name: 'See the moves' }).click();
  await expect(page.locator('.detail-moves .pose-loop').first()).toBeVisible();
  await expect(page.locator('.detail-moves .pose-loop[data-moving]')).toHaveCount(0);
});

test('a move with no picture (Windshield Wipers) shows its name and Annie’s cue, and no empty picture', async ({ page }) => {
  const CUE = 'Legs up, rotate side to side under control; bend knees to scale.';
  await page.clock.install();
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByTestId('bank-row').filter({ has: page.locator('strong').getByText('Windshield Wipers', { exact: true }) }).click();
  await expect(page.getByRole('dialog')).toContainText(CUE);
  await expect(page.getByRole('dialog').locator('.pose-loop, .pose-art')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await publishTodayFrom3x3(page, async () => {
    await noWarmup(page); // so Windshield Wipers is first after the lead-in
    await page.getByTestId('section-0').getByTestId('move-row').first().click(); // Goblet Squat → Windshield Wipers
    await page.getByTestId('swap').click();
    await page.getByRole('dialog').getByLabel('Search exercises').fill('Windshield');
    await pickRow(page, 'Windshield Wipers').click();
    await expect(page.getByTestId('section-0').getByTestId('move-row').first()).toContainText('Windshield Wipers');
  });

  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByRole('link', { name: 'See the moves' }).click();
  const row = page.locator('.detail-moves li').filter({ hasText: 'Windshield Wipers' }).first();
  await expect(row).toContainText(CUE);
  await expect(row.getByTestId('move-art')).toHaveCount(0); // the muscle-group monogram instead

  await page.goto('/#/today');
  await page.getByTestId('workout-card').filter({ hasText: 'Upper Back, Biceps & Quads 3×3' }).getByTestId('start').click();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('move')).toHaveText('Windshield Wipers'); // the lead-in: first up
  await expect(page.locator('.pl-cue')).toHaveText(CUE);
  await expect(page.getByTestId('pl-art').locator('.pose-loop')).toHaveCount(0); // space kept, nothing drawn
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('phase')).toHaveText('Work');
  await expect(page.getByTestId('move')).toHaveText('Windshield Wipers');
  await expect(page.locator('.pl-cue')).toHaveText(CUE);
  await expect(page.getByTestId('pl-art').locator('.pose-loop')).toHaveCount(0);
});
